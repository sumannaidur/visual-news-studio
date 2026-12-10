// Cinematic World kit (RC.21). Browser script loaded on the shared shot core; three.js (vendored r170) arrives in the
// backend prelude and is used lazily. Purpose: build a subject once, place it in a physical world with one coordinate
// system and unit, light it with one sun, and film it with real perspective cameras from genuinely different viewpoints.
//
//  W.create(ctx)                          the production world for one topic
//  world.subject(id, build, meta)         build a subject ONCE; every placement shares its geometry and materials
//  world.set(id, {units, env})            a physical region (near-Earth space in km, a kitchen in m, a schematic
//                                         heliocentric frame); one THREE.Scene, one sun/lighting setup
//  set.place(subjectId, {pos,rot,scale})  put the shared subject in a set (values or functions of t)
//  set.add(id, object3D, {...})           environment objects (planets, ground, room, overlays)
//  world.view(viewId, {set, camera, ...}) what one shot films: a set, a camera rig, exposure, visible ids
//  W.cam.*                                shot grammar: frame/orbit/track/dolly/pov/ots/path, sizes and angles
//  W.mechanism({...})                     cause → effect state; visuals must read model state, not the clock
//  W.physics.*                            flyby (patched conic), circular-orbit longitudes, thermal stress, boiling point
//  W.assets.*, W.mat.*, W.part.*, W.fx.*  planets (Earth from Natural Earth coastlines), materials, parts, overlays
//
// Every transform is a pure function of time, so frames are deterministic and checkpointable. Nothing here judges
// whether a film is good; it makes the physical world the thing that is drawn.
(() => {
  const fail = m => { throw new Error('vcWorld: ' + m); };
  const TH = () => globalThis.THREE ?? fail('three.js runtime is not loaded (cinematic-world prelude missing)');
  const D2R = Math.PI / 180, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, p) => a + (b - a) * p;
  const smooth = p => { p = clamp(p); return p * p * (3 - 2 * p); };
  const isFn = f => typeof f === 'function';
  const val = (v, t) => isFn(v) ? v(t) : v;

  // ---------------------------------------------------------------- deterministic noise
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // Value noise on a 256-entry permutation lattice (fast, deterministic, seam-free when sampled on a sphere).
  const PERM = new Uint8Array(512), LAT = new Float32Array(256);
  { const r = rng(1337), p = Array.from({length: 256}, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; for (let i = 0; i < 256; i++) LAT[i] = r(); }
  function noise3(x, y, z) {
    const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z), X = fx & 255, Y = fy & 255, Z = fz & 255;
    const xf = x - fx, yf = y - fy, zf = z - fz, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
    const x1 = LAT[PERM[AA]] + (LAT[PERM[BA]] - LAT[PERM[AA]]) * u, x2 = LAT[PERM[AB]] + (LAT[PERM[BB]] - LAT[PERM[AB]]) * u;
    const x3 = LAT[PERM[AA + 1]] + (LAT[PERM[BA + 1]] - LAT[PERM[AA + 1]]) * u, x4 = LAT[PERM[AB + 1]] + (LAT[PERM[BB + 1]] - LAT[PERM[AB + 1]]) * u;
    const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v; return y1 + (y2 - y1) * w;
  }
  const fbm3 = (x, y, z, oct = 5, lac = 2.03, gain = .5) => { let a = .5, f = 1, s = 0, n = 0; for (let i = 0; i < oct; i++) { s += a * noise3(x * f, y * f, z * f); n += a; a *= gain; f *= lac; } return s / n; };
  const noise = {rng, noise3, fbm3};

  // ---------------------------------------------------------------- canvas textures (equirectangular, seam-free noise)
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const hex = c => { const v = parseInt(c.replace('#', ''), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const mixc = (a, b, p) => [lerp(a[0], b[0], p), lerp(a[1], b[1], p), lerp(a[2], b[2], p)];
  // fn(x, y, z, lat, lon) -> [r, g, b] or [r, g, b, a]; sampled on the unit sphere so there are no seams or pole pinch.
  function sphereTexture(w, h, fn, {alpha = false} = {}) {
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) {
      const lat = Math.PI / 2 - (j + .5) / h * Math.PI, cl = Math.cos(lat), y = Math.sin(lat);
      for (let i = 0; i < w; i++) {
        const lon = (i + .5) / w * 2 * Math.PI - Math.PI, x = cl * Math.cos(lon), z = -cl * Math.sin(lon);
        const r = fn(x, y, z, lat, lon), k = (j * w + i) * 4;
        d[k] = r[0]; d[k + 1] = r[1]; d[k + 2] = r[2]; d[k + 3] = alpha ? r[3] : 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const texOf = (c, {srgb = true, repeat = null} = {}) => {
    const T = TH(), t = new T.CanvasTexture(c);
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 4;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
    return t;
  };
  // Height canvas -> tangent-space normal map (Sobel).
  function normalFrom(hc, strength = 2) {
    const w = hc.width, h = hc.height, src = hc.getContext('2d').getImageData(0, 0, w, h).data, c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    const H = (i, j) => src[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = (H(i + 1, j) - H(i - 1, j)) * strength, dy = (H(i, j + 1) - H(i, j - 1)) * strength, l = Math.hypot(dx, dy, 1), k = (j * w + i) * 4;
      d[k] = (-dx / l * .5 + .5) * 255; d[k + 1] = (dy / l * .5 + .5) * 255; d[k + 2] = (1 / l * .5 + .5) * 255; d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function planarNoise(w, h, scale, seed = 1, oct = 4) {
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      // tileable: sample a torus in 4D folded into 3D noise
      const a = i / w * 2 * Math.PI, b = j / h * 2 * Math.PI, v = fbm3(Math.cos(a) * scale + seed, Math.sin(a) * scale + Math.cos(b) * scale, Math.sin(b) * scale + seed * 2, oct) * 255, k = (j * w + i) * 4;
      d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  // ---------------------------------------------------------------- Natural Earth land (TopoJSON decode, no library)
  function landRings() {
    const topo = globalThis.vcWorldData?.land ?? fail('Natural Earth land data is not loaded');
    const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
    const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
    const arc = i => i >= 0 ? arcs[i] : arcs[~i].slice().reverse();
    const ring = idx => idx.flatMap((i, k) => { const a = arc(i); return k ? a.slice(1) : a; });
    const out = [];
    const geom = g => { if (g.type === 'Polygon') g.arcs.forEach(r => out.push(ring(r))); else if (g.type === 'MultiPolygon') g.arcs.forEach(p => p.forEach(r => out.push(ring(r)))); else if (g.type === 'GeometryCollection') g.geometries.forEach(geom); };
    geom(topo.objects.land);
    return out;
  }
  function landMask(w, h) {
    const c = canvas(w, h), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
    const X = lon => (lon + 180) / 360 * w, Y = lat => (90 - lat) / 180 * h;
    g.beginPath();
    for (const r of landRings()) {
      // rings that cross the antimeridian are drawn twice, shifted, so both halves fill
      for (const shift of [0, -360, 360]) {
        r.forEach(([lon, lat], i) => { const x = X(lon + shift), y = Y(lat); i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.closePath();
      }
    }
    // Antarctica's ring runs along the south edge; close it to the pole
    g.fill('evenodd');
    g.fillRect(0, Y(-85), w, h);
    return c;
  }

  // ---------------------------------------------------------------- materials
  const cache = new Map(), once = (k, f) => cache.has(k) ? cache.get(k) : (cache.set(k, f()), cache.get(k));
  const mat = {
    paint: (color = '#e8e6e1', {rough = .55, metal = 0} = {}) => new (TH().MeshStandardMaterial)({color, roughness: rough, metalness: metal}),
    metal: (color = '#b9bec4', rough = .35) => {if(!(typeof color==='string'||typeof color==='number'||color?.isColor)||!Number.isFinite(rough)||rough<0||rough>1)fail('mat.metal(color,roughness) requires a color and numeric roughness 0..1');return new (TH().MeshStandardMaterial)({color,roughness:rough,metalness:1});},
    steel: () => mat.metal('#9aa3ab', .4),
    aluminum: () => mat.metal('#c9cdd2', .3),
    plastic: (color = '#222', rough = .45) => mat.paint(color, {rough}),
    rubber: (color = '#1a1a1a') => mat.paint(color, {rough: .9}),
    ceramic: (color = '#f2f0ea') => mat.paint(color, {rough: .25}),
    glass: (color = '#cfe6ee', opacity = .28) => new (TH().MeshPhysicalMaterial)({color, roughness: .05, metalness: 0, transmission: 0, transparent: true, opacity, depthWrite: false}),
    emissive: (color = '#fff', intensity = 1.5) => new (TH().MeshStandardMaterial)({color: '#000', emissive: color, emissiveIntensity: intensity}),
    basic: (color, opts = {}) => new (TH().MeshBasicMaterial)({color, ...opts}),
    // Multi-layer insulation: crinkled foil (procedural normal map), gold/silver/black-kapton tints.
    mli: (tint = 'gold') => {
      const T = TH(), n = once('mli-normal', () => texOf(normalFrom(planarNoise(256, 256, 6, 3, 5), 6), {srgb: false, repeat: [3, 3]}));
      const color = {gold: '#c8a24a', silver: '#d9dde2', black: '#2b2a28', bronze: '#a87b3d'}[tint] ?? tint;
      // Crinkled foil scatters sunlight broadly: partly metallic, moderately rough, strong micro-normals.
      return new T.MeshStandardMaterial({color, metalness: tint === 'black' ? .15 : .6, roughness: tint === 'black' ? .62 : .42, normalMap: n, normalScale: new T.Vector2(1.1, 1.1)});
    },
    // Photovoltaic panel: dark blue cells separated by fine silver gaps (procedural map), glassy.
    solar: ({cells = [10, 6]} = {}) => {
      const T = TH(), key = 'solar' + cells;
      const map = once(key, () => { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = '#a7adb5'; g.fillRect(0, 0, 512, 512);
        const [nx, ny] = cells, cw = 512 / nx, ch = 512 / ny, r = rng(7);
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const v = 26 + r() * 10; g.fillStyle = `rgb(${v * .55},${v * .7},${v * 2.2})`; g.fillRect(i * cw + 2.5, j * ch + 2.5, cw - 5, ch - 5);
          g.strokeStyle = '#3b4a7a55'; g.lineWidth = 1; for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(i * cw + 2.5, j * ch + k * ch / 4); g.lineTo(i * cw + cw - 2.5, j * ch + k * ch / 4); g.stroke(); } }
        return texOf(c); });
      return new T.MeshStandardMaterial({map, metalness: .55, roughness: .22});
    },
    // A canvas-painted material (labels on a box, a dial, a printed panel).
    painted: (w, h, paint, {rough = .5, metal = 0} = {}) => { const c = canvas(w, h); paint(c.getContext('2d'), w, h); return new (TH().MeshStandardMaterial)({map: texOf(c), roughness: rough, metalness: metal}); },
    concrete: () => { const T = TH(), map = once('concrete', () => texOf(planarNoise(256, 256, 9, 11, 5), {repeat: [4, 4]})); return new T.MeshStandardMaterial({color: '#b7b2a8', map, roughness: .95}); },
    wood: (color = '#8a5a34') => { const T = TH(), map = once('wood' + color, () => { const c = canvas(256, 256), g = c.getContext('2d'), base = hex(color), img = g.createImageData(256, 256);
      for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const v = .75 + .25 * Math.sin((j / 256 * 30 + fbm3(i / 40, j / 200, 3) * 8)), k = (j * 256 + i) * 4; img.data[k] = base[0] * v; img.data[k + 1] = base[1] * v; img.data[k + 2] = base[2] * v; img.data[k + 3] = 255; }
      g.putImageData(img, 0, 0); return texOf(c, {repeat: [1, 1]}); }); return new T.MeshStandardMaterial({map, roughness: .7}); },
    tile: (color = '#e9e4da', grout = '#b9b2a6', n = 8) => { const T = TH(); return new T.MeshStandardMaterial({map: once('tile' + color + n, () => { const c = canvas(512, 512), g = c.getContext('2d'); g.fillStyle = grout; g.fillRect(0, 0, 512, 512); g.fillStyle = color; const s = 512 / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); return texOf(c); }), roughness: .3}); },
    gravel: () => { const T = TH(), map = once('gravel', () => { const c = canvas(512, 512), g = c.getContext('2d'), r = rng(19); g.fillStyle = '#6c665e'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2600; i++) { const v = 70 + r() * 90; g.fillStyle = `rgb(${v},${v * .97},${v * .92})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 3 + r() * 6, 2 + r() * 5, r() * 3, 0, 7); g.fill(); } return texOf(c, {repeat: [6, 6]}); });
      return new T.MeshStandardMaterial({map, roughness: 1}); },
  };

  // ---------------------------------------------------------------- parts (metres in a subject's local frame)
  const positive=(name,values)=>{if(values.some(v=>!Number.isFinite(v)||v<=0))fail(name+' requires positive finite positional dimensions; see actual native API');};
  const part = {
    group: (...kids) => { const g = new (TH().Group)(); if(kids.some(k=>!k?.isObject3D))fail('part.group expects spread Three.js Object3D children, not an array or descriptor');kids.forEach(k=>g.add(k)); return g; },
    mesh: (geo, m, at = [0, 0, 0], rot = [0, 0, 0]) => { const T = TH(), o = new T.Mesh(geo, m); o.position.set(...at); o.rotation.set(...rot.map(r => r * D2R)); o.castShadow = o.receiveShadow = true; return o; },
    box: (w, h, d, m, at, rot) => {positive('part.box(w,h,d,material,position,rotation)',[w,h,d]);return part.mesh(new (TH().BoxGeometry)(w,h,d),m,at,rot);},
    cyl: (rTop, rBot, h, m, at, rot, seg = 32, open = false) => {if(![rTop,rBot].every(v=>Number.isFinite(v)&&v>=0)||rTop+rBot<=0)fail('part.cyl requires numeric radii, height, material, position, rotation');positive('part.cyl',[h]);return part.mesh(new (TH().CylinderGeometry)(rTop,rBot,h,seg,1,open),m,at,rot);},
    sphere: (r, m, at, seg = 32) => {positive('part.sphere(radius,material,position)',[r]);return part.mesh(new (TH().SphereGeometry)(r,seg,Math.max(8,seg>>1)),m,at);},
    torus: (r, tube, m, at, rot, seg = 48) => part.mesh(new (TH().TorusGeometry)(r, tube, 12, seg), m, at, rot),
    // Profile [[radius, y], ...] revolved about Y (pots, nozzles, dishes, wheels).
    lathe: (profile, m, at, rot, seg = 48) => part.mesh(new (TH().LatheGeometry)(profile.map(([r, y]) => new (TH().Vector2)(r, y)), seg), m, at, rot),
    // Paraboloid dish of diameter d and depth k, opening toward +Y.
    dish: (d, depth, m, at, rot, seg = 48) => { const pts = []; for (let i = 0; i <= 16; i++) { const r = d / 2 * i / 16; pts.push([r, depth * (r / (d / 2)) ** 2]); } const g = part.lathe(pts, m, at, rot, seg); g.material.side = TH().DoubleSide; g.castShadow = false; return g; },
    // 2D profile [[x, y], ...] extruded along +Z by `length` (rails, beams, brackets).
    extrude: (profile, length, m, at, rot, bevel = 0) => { const T = TH(), s = new T.Shape(profile.map(([x, y]) => new T.Vector2(x, y))); const g = new T.ExtrudeGeometry(s, {depth: length, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2}); return part.mesh(g, m, at, rot); },
    // Thin rod between two points.
    rod: (a, b, r, m, seg = 10) => { const T = TH(), A = new T.Vector3(...a), B = new T.Vector3(...b), L = A.distanceTo(B), o = part.cyl(r, r, L, m, [0, 0, 0], [0, 0, 0], seg);
      o.position.copy(A.clone().add(B).multiplyScalar(.5)); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return o; },
    // Flat panel array: `count` panels of w×h laid along +X from the origin with gaps, on a thin frame.
    panelRow: ({count, w, h, gap = .08, thick = .05, face, back, frame}) => { const g = part.group();
      for (let i = 0; i < count; i++) { const x = i * (w + gap) + w / 2; g.add(part.box(w, thick, h, [frame ?? back, frame ?? back, face, back, frame ?? back, frame ?? back].map(x => x), [x, 0, 0])); }
      return g; },
  };
  // BoxGeometry accepts a material per face: [+x, -x, +y, -y, +z, -z]
  const boxFaces = (w, h, d, faces, at, rot) => part.mesh(new (TH().BoxGeometry)(w, h, d), faces, at, rot);
  part.boxFaces = boxFaces;

  // ---------------------------------------------------------------- dimension-driven construction
  // Local coordinates in metres (Y up), no scene/subject defaults. These are
  // generic physical parts, not models of an actual location or structural analysis.
  const sizeOK=v=>Number.isFinite(v)&&v>=.001&&v<=10000;
  const vecOK=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>Number.isFinite(x)&&Math.abs(x)<=100000);
  const materialOK=m=>m?.isMaterial===true;
  const named=(o,n)=>{o.name=n;return o;};
  function wall({width,height,depth,openings=[],material,frameMaterial=null,frameWidth=.06,infillMaterial=null,infillDepth=.02}={}){
    if(![width,height,depth].every(sizeOK)||!materialOK(material)||!Array.isArray(openings)||openings.length>24||
       (frameMaterial!==null&&(!materialOK(frameMaterial)||!sizeOK(frameWidth)))||
       (infillMaterial!==null&&(!materialOK(infillMaterial)||!sizeOK(infillDepth)||infillDepth>depth)))fail('invalid wall construction');
    const holes=openings.map((r,i)=>{
      if(!vecOK(r,4)||r[0]<0||r[1]<0||!sizeOK(r[2])||!sizeOK(r[3])||r[0]+r[2]>width||r[1]+r[3]>height||
         frameMaterial&&Math.min(r[2],r[3])<=2*frameWidth)fail('opening outside wall or too small for frame '+i);
      return {x:r[0],y:r[1],w:r[2],h:r[3]};
    });
    for(let i=0;i<holes.length;i++)for(let j=0;j<i;j++){
      const a=holes[i],b=holes[j];
      if(a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h)fail('overlapping wall openings');
    }
    // Bands partition actual masonry: a hole has no hidden opaque box behind it.
    const cuts=[...new Set([0,height,...holes.flatMap(r=>[r.y,r.y+r.h])])].sort((a,b)=>a-b),solids=[];
    for(let k=0;k<cuts.length-1;k++){
      const y=cuts[k],h=cuts[k+1]-y,mid=y+h/2;
      const active=holes.filter(r=>r.y<mid&&mid<r.y+r.h).sort((a,b)=>a.x-b.x);
      let x=0;
      for(const r of [...active,{x:width,w:0}]){
        if(r.x-x>1e-9)solids.push([x,y,r.x-x,h]);
        x=r.x+r.w;
      }
    }
    if(solids.length>192)fail('wall solid-part budget exceeded');
    const g=part.group(),add=(label,x,y,w,h,d,m,z=0)=>g.add(named(part.box(w,h,d,m,[x+w/2-width/2,y+h/2,z]),label));
    for(const [i,r] of solids.entries())add('wall-solid-'+i,...r,depth,material);
    for(const [i,{x,y,w,h}] of holes.entries()){
      const f=frameMaterial?frameWidth:0;
      if(frameMaterial){
        add('opening-'+i+'-left',x,y,f,h,depth,frameMaterial);
        add('opening-'+i+'-right',x+w-f,y,f,h,depth,frameMaterial);
        add('opening-'+i+'-bottom',x+f,y,w-2*f,f,depth,frameMaterial);
        add('opening-'+i+'-top',x+f,y+h-f,w-2*f,f,depth,frameMaterial);
      }
      if(infillMaterial)add('opening-'+i+'-infill',x+f,y+f,w-2*f,h-2*f,infillDepth,infillMaterial);
    }
    return g;
  }
  // Open column-and-beam skeleton. Axis coordinates are authored, not guessed.
  function frame({x,z,levels,column,beam,material}={}){
    const axis=a=>Array.isArray(a)&&a.length>=2&&a.length<=9&&a.every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=10000&&(!i||v>a[i-1]));
    if(!axis(x)||!axis(z)||!axis(levels)||levels[0]!==0||!vecOK(column,2)||!vecOK(beam,2)||
      ![...column,...beam].every(sizeOK)||!materialOK(material))fail('invalid structural frame dimensions');
    const [cw,cd]=column,[bw,bh]=beam;
    if(x.slice(1).some((v,i)=>v-x[i]<=cw)||z.slice(1).some((v,i)=>v-z[i]<=cd)||
      levels.slice(1).some((v,i)=>v-levels[i]<=bh)||bw>Math.min(cw,cd))fail('frame members exceed authored clearances');
    const count=(levels.length-1)*(x.length*z.length+(x.length-1)*z.length+x.length*(z.length-1));
    if(count>256)fail('structural frame part budget exceeded');
    const g=part.group();
    for(let k=1;k<levels.length;k++){
      const top=levels[k],base=levels[k-1],h=top-base;
      for(let i=0;i<x.length;i++)for(let j=0;j<z.length;j++)g.add(named(part.box(cw,h,cd,material,[x[i],base+h/2,z[j]]),'column-'+k+'-'+i+'-'+j));
      for(let i=1;i<x.length;i++)for(let j=0;j<z.length;j++)g.add(named(part.box(x[i]-x[i-1]-cw,bh,bw,material,[(x[i]+x[i-1])/2,top-bh/2,z[j]]),'beam-x-'+k+'-'+i+'-'+j));
      for(let j=1;j<z.length;j++)for(let i=0;i<x.length;i++)g.add(named(part.box(bw,bh,z[j]-z[j-1]-cd,material,[x[i],top-bh/2,(z[j]+z[j-1])/2]),'beam-z-'+k+'-'+i+'-'+j));
    }
    return g;
  }
  // Straight strip between authored XZ endpoints. Top is at y; positive lateral
  // offset is to local +X (perpendicular to travel). Use several explicit strips
  // for road, shoulder, pavement, curb or markings. Curves/junction joins are authored.
  function strip({from,to,width,depth,y=0,offset=0,material}={}){
    if(!vecOK(from,2)||!vecOK(to,2)||![width,depth].every(sizeOK)||!Number.isFinite(y)||!Number.isFinite(offset)||
       Math.abs(y)>100000||Math.abs(offset)>100000||!materialOK(material))fail('invalid surface strip');
    const dx=to[0]-from[0],dz=to[1]-from[1],length=Math.hypot(dx,dz);
    if(!sizeOK(length))fail('invalid strip length');
    return part.box(width,depth,length,material,[(from[0]+to[0])/2+offset*dz/length,y-depth/2,(from[1]+to[1])/2-offset*dx/length],[0,Math.atan2(dx,dz)/D2R,0]);
  }
  // Separate wheel assemblies preserve actual rolling axes, rims and hubs.
  // The caller supplies axle positions and animates each wheel pivot, not the whole vehicle.
  function wheel({radius,width,hubRadius,tireMaterial,rimMaterial,hubMaterial=rimMaterial}={}){
    if(![radius,width,hubRadius].every(sizeOK)||hubRadius>=radius||![tireMaterial,rimMaterial,hubMaterial].every(materialOK))fail('invalid wheel dimensions/materials');
    const pivot=part.group();
    pivot.add(named(part.cyl(radius,radius,width,tireMaterial,[0,0,0],[0,0,90],32),'tire'));
    const rr=(radius+hubRadius)*.5;
    for(const side of [-1,1]){
      pivot.add(named(part.cyl(rr,rr,width*.08,rimMaterial,[side*width*.50,0,0],[0,0,90],32),'rim-'+side));
      pivot.add(named(part.cyl(hubRadius,hubRadius,width*.12,hubMaterial,[side*width*.55,0,0],[0,0,90],24),'hub-'+side));
    }
    return pivot;
  }
  // Bounded baked surface detail. The caller authors the palette and repeat
  // relative to physical dimensions. Reuse one texture/material per surface family.
  function surface({kind,color,seed=1,repeat=[1,1]}={}){
    const kinds={plaster:[5,.84,.12],concrete:[10,.94,.28],asphalt:[20,1,.42]};
    if(!Object.hasOwn(kinds,kind)||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||
       !Number.isSafeInteger(seed)||Math.abs(seed)>100000||!vecOK(repeat,2)||repeat.some(v=>v<.25||v>64))fail('invalid constructed surface');
    const [scale,rough,strength]=kinds[kind],T=TH();
    // One cached tile pair per kind/seed/repeat, bounded to prevent unbounded
    // browser textures when a caller generates unique parameters per frame.
    const key='construct-surface:'+JSON.stringify([kind,seed,repeat]);
    if(!cache.has(key)&&[...cache.keys()].filter(k=>k.startsWith('construct-surface:')).length>=24)fail('constructed surface texture budget exceeded');
    const maps=once(key,()=>{
      const h=planarNoise(256,256,scale,seed,4),base=canvas(256,256),g=base.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,256,256);g.globalAlpha=strength;g.drawImage(h,0,0);
      return {map:texOf(base,{repeat}),normalMap:texOf(normalFrom(h,2),{srgb:false,repeat})};
    });
    return new T.MeshStandardMaterial({color,roughness:rough,...maps,normalScale:new T.Vector2(strength,strength)});
  }
  const construct={wall,frame,strip,wheel,surface};

  // ---------------------------------------------------------------- planets and environments
  const PLANET = {
    earth: {radius: 6371}, moon: {radius: 1737.4}, mars: {radius: 3389.5}, jupiter: {radius: 69911, oblate: .935}, europa: {radius: 1560.8}, sun: {radius: 695700},
  };
  function earthMaterials(size = 4096) {
    return once('earth' + size, () => {
      const T = TH(), w = size, h = size / 2, mask = landMask(w, h), mg = mask.getContext('2d').getImageData(0, 0, w, h).data;
      const small = 1024, sh = 512;
      const biome = sphereTexture(small, sh, (x, y, z, lat) => {
        const n = fbm3(x * 3 + 7, y * 3, z * 3, 5), m = fbm3(x * 9, y * 9 + 3, z * 9, 4), L = Math.abs(lat) / D2R;
        const arid = clamp(1 - Math.abs(L - 24) / 13) * clamp((n - .38) * 3);
        let c = mixc(hex('#3d5a2c'), hex('#5f6e3a'), m);            // vegetated
        c = mixc(c, hex('#b49565'), arid);                           // subtropical drylands
        c = mixc(c, hex('#6b6656'), clamp((L - 55) / 12) * .7);      // boreal / tundra
        return c;
      });
      const col = canvas(w, h), g = col.getContext('2d');
      g.drawImage(biome, 0, 0, w, h);
      const img = g.getImageData(0, 0, w, h), d = img.data, rough = new Uint8ClampedArray(w * h * 4);
      for (let j = 0; j < h; j++) {
        const lat = 90 - (j + .5) / h * 180;
        for (let i = 0; i < w; i++) {
          const k = (j * w + i) * 4, land = mg[k] > 127, lon = (i + .5) / w * 360 - 180;
          // Ice sheets only where Natural Earth has land (Antarctica, Greenland); sea ice is a patchy fringe, not a disc.
          const cl = Math.cos(lat * D2R), px = cl * Math.cos(lon * D2R), py = Math.sin(lat * D2R), pz = cl * Math.sin(lon * D2R), nz = fbm3(px * 9 + 3, py * 9, pz * 9, 4);
          const sheet = land && (lat < -60 || (lat > 59 && lon > -73 && lon < -12)), sea = !land && ((lat < -63 && nz > .5 + (lat + 72) * .06) || (lat > 79 && nz > .45 - (lat - 79) * .05));
          const ice = sheet || sea;
          if (!land) { const deep = .5 + .5 * Math.cos(lat * D2R); d[k] = 9 + 6 * deep; d[k + 1] = 30 + 22 * deep; d[k + 2] = 66 + 40 * deep; }
          if (ice) { const sh = (sea ? 205 : 222) + 30 * nz; d[k] = sh; d[k + 1] = sh + 5; d[k + 2] = sh + 11; }
          const r = land || ice ? 225 : 70; rough[k] = rough[k + 1] = rough[k + 2] = r; rough[k + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      const rc = canvas(w, h); rc.getContext('2d').putImageData(new ImageData(rough, w, h), 0, 0);
      const clouds = sphereTexture(2048, 1024, (x, y, z, lat) => {
        const warp = fbm3(x * 2, y * 2, z * 2, 3) * 2, v = fbm3(x * 4 + warp, y * 7 + warp, z * 4, 6);
        const band = .55 + .25 * Math.cos(lat * 3) + .15 * Math.cos(lat * 6.5);
        const a = clamp((v - .54 + (1 - band) * .12) * 4.2) * 235; return [255, 255, 255, a];
      }, {alpha: true});
      return {surface: new T.MeshStandardMaterial({map: texOf(col), roughnessMap: texOf(rc, {srgb: false}), roughness: 1, metalness: 0}),
        clouds: new T.MeshStandardMaterial({map: texOf(clouds), transparent: true, depthWrite: false, roughness: 1})};
    });
  }
  // Fresnel limb: thin bright rim only on the lit side, additive. Physically motivated, not a measurement.
  function atmosphere(radius, color = '#7fb2ff', strength = 1.15) {
    const T = TH();
    const m = new T.ShaderMaterial({transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
      uniforms: {uColor: {value: new T.Color(color)}, uSun: {value: new T.Vector3(1, 0, 0)}, uStrength: {value: strength}},
      vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uColor; uniform vec3 uSun; uniform float uStrength; varying vec3 vN; varying vec3 vW;
        void main(){ vec3 V = normalize(cameraPosition - vW); float rim = pow(clamp(1.0 - abs(dot(vN, V)), 0., 1.), 3.2);
          float lit = smoothstep(-0.25, 0.45, dot(-vN, uSun)); float a = rim * lit * uStrength; gl_FragColor = vec4(uColor * a, a); }`});
    const o = new T.Mesh(new T.SphereGeometry(radius * 1.028, 96, 48), m);
    o.userData.atmosphere = m;
    return o;
  }
  function jupiterMaterial() {
    return once('jupiter', () => new (TH().MeshStandardMaterial)({roughness: .9, map: texOf(sphereTexture(2048, 1024, (x, y, z, lat) => {
      const warp = (fbm3(x * 3, y * 18, z * 3, 5) - .5) * .09, L = Math.sin(lat) + warp;
      const bands = [[-1, '#d9cbb3'], [-.62, '#b99c7d'], [-.42, '#e7dcc6'], [-.28, '#b08257'], [-.12, '#f0e7d4'], [.02, '#c69a6c'], [.18, '#ece2cf'], [.34, '#a7764f'], [.5, '#e3d6bd'], [.7, '#b79f84'], [1, '#d6cab4']];
      let c = hex(bands[0][1]);
      for (let i = 1; i < bands.length; i++) if (L <= bands[i][0]) { const p = smooth((L - bands[i - 1][0]) / (bands[i][0] - bands[i - 1][0])); c = mixc(hex(bands[i - 1][1]), hex(bands[i][1]), p); break; }
      const turb = fbm3(x * 12, y * 40, z * 12, 4); c = mixc(c, mixc(c, [255, 250, 240], .5), clamp((turb - .55) * 3));
      // Great Red Spot (illustrative position): an oval near 22°S
      const lon = Math.atan2(-z, x), dl = (lat / D2R + 22) / 5.5, dn = ((lon / D2R - 40 + 540) % 360 - 180) / 11, e = dl * dl + dn * dn;
      if (e < 1) c = mixc(c, hex('#b4553a'), smooth((1 - e) * 2.2) * .85);
      return c;
    }))}));
  }
  function europaMaterial() {
    return once('europa', () => {
      // Icy plains with brownish lineae: fragments of great-circle arcs (masked by noise so they start and stop), varied
      // widths, double-ridge darkening, and mottled chaos terrain. Illustrative texture, not a Europa map.
      const r = rng(41), arcs = Array.from({length: 70}, () => { const a = r() * 2 * Math.PI, b = Math.acos(2 * r() - 1); return {n: [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], w: .0018 + r() * r() * .0075, s: r() * 50, k: .25 + r() * .55}; });
      const map = sphereTexture(2048, 1024, (x, y, z) => {
        const base = fbm3(x * 5, y * 5, z * 5, 5), fine = fbm3(x * 40, y * 40, z * 40, 3);
        let c = mixc(hex('#c9bfae'), hex('#eee9df'), base * .8 + fine * .2);
        c = mixc(c, hex('#a9876a'), clamp((fbm3(x * 2.2 + 9, y * 2.2, z * 2.2, 4) - .57) * 3.2) * .5);      // chaos terrain
        for (const k of arcs) { const d = Math.abs(x * k.n[0] + y * k.n[1] + z * k.n[2]); if (d > k.w * 1.6) continue;
          const on = noise3(x * 3 + k.s, y * 3, z * 3 + k.s); if (on < 1 - k.k) continue;
          const core = 1 - d / (k.w * 1.6); c = mixc(c, hex('#8d6247'), .62 * smooth(core) * clamp((on - (1 - k.k)) * 6)); }
        return c;
      });
      return new (TH().MeshStandardMaterial)({map: texOf(map), roughness: .85});
    });
  }
  function marsMaterial() {
    return once('mars', () => new (TH().MeshStandardMaterial)({roughness: .95, map: texOf(sphereTexture(1024, 512, (x, y, z, lat) => {
      const n = fbm3(x * 3, y * 3, z * 3, 5); let c = mixc(hex('#8e3f22'), hex('#c8784a'), n);
      c = mixc(c, hex('#5b2a1a'), clamp((fbm3(x * 2 + 4, y * 2, z * 2, 4) - .56) * 3) * .7);
      if (lat / D2R > 78) c = mixc(c, [240, 238, 235], .9); return c; }))}));
  }
  const assets = {
    // Earth at true radius in the chosen unit (km by default) with clouds and limb; textures from Natural Earth coastlines.
    earth: ({radius = PLANET.earth.radius, size = 4096, clouds = true} = {}) => {
      const T = TH(), m = earthMaterials(size), g = new T.Group();
      const ground = new T.Mesh(new T.SphereGeometry(radius, 160, 80), m.surface); ground.receiveShadow = true; g.add(ground);
      if (clouds) { const c = new T.Mesh(new T.SphereGeometry(radius * 1.006, 128, 64), m.clouds); c.name = 'clouds'; g.add(c); }
      const atm = atmosphere(radius); g.add(atm); g.userData.atmosphere = atm.userData.atmosphere;
      g.userData.radius = radius * 1.03; g.userData.kind = 'earth';
      return g;
    },
    jupiter: ({radius = PLANET.jupiter.radius} = {}) => { const T = TH(), o = new T.Mesh(new T.SphereGeometry(radius, 128, 64), jupiterMaterial()); o.scale.y = PLANET.jupiter.oblate; o.userData.radius = radius; return o; },
    europa: ({radius = PLANET.europa.radius} = {}) => { const T = TH(), o = new T.Mesh(new T.SphereGeometry(radius, 128, 64), europaMaterial()); o.userData.radius = radius; return o; },
    mars: ({radius = PLANET.mars.radius} = {}) => { const T = TH(), g = new T.Group(); g.add(new T.Mesh(new T.SphereGeometry(radius, 96, 48), marsMaterial())); g.add(atmosphere(radius, '#e0a47a', .5)); g.userData.radius = radius; return g; },
    // A sun disc with a soft glow sprite; size in the set's unit.
    sun: ({radius = 1, glow = 6, color = '#fff3d6'} = {}) => {
      const T = TH(), g = new T.Group(); g.add(new T.Mesh(new T.SphereGeometry(radius, 48, 24), new T.MeshBasicMaterial({color})));
      const c = canvas(256, 256), x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      gr.addColorStop(0, '#fff8e8ff'); gr.addColorStop(.2, '#ffe2a8aa'); gr.addColorStop(.5, '#ffb45a33'); gr.addColorStop(1, '#ff900000'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
      const s = new T.Sprite(new T.SpriteMaterial({map: texOf(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true})); s.scale.set(radius * glow, radius * glow, 1); g.add(s);
      g.userData.radius = radius; return g;
    },
    // The Sun at its true angular size (0.533°) seen from `distance` along `toward` (direction FROM the scene TO the Sun).
    sunAt: ({toward, distance = 1.5e6, glow = 14}) => { const n = Math.hypot(...toward), r = distance * Math.tan(.2665 * D2R), o = assets.sun({radius: r, glow}); o.position.set(...toward.map(v => v / n * distance)); o.userData.fixed = true; return o; },
    // Background stars on a far sphere; brightness follows the view's exposure (bright subjects hide faint stars).
    stars: ({count = 4500, radius = 1e9, seed = 5} = {}) => {
      const T = TH(), r = rng(seed), pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) { const a = r() * 2 * Math.PI, b = Math.acos(2 * r() - 1), m = Math.pow(r(), 3.2), tint = r();
        pos.set([radius * Math.sin(b) * Math.cos(a), radius * Math.cos(b), radius * Math.sin(b) * Math.sin(a)], i * 3);
        const c = tint < .15 ? [1, .82, .66] : tint > .85 ? [.72, .82, 1] : [1, 1, 1]; col.set(c.map(v => v * (.25 + .75 * m)), i * 3); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      const p = new T.Points(g, new T.PointsMaterial({size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false}));
      p.frustumCulled = false; p.renderOrder = -10; p.userData.stars = true; return p;
    },
    // Layered interior cutaway: concentric layers with a removed wedge and flat cut faces (Europa, Earth, a fruit, a pipe).
    cutaway: ({layers, wedge = 100, rotate = 0, seg = 96}) => {
      const T = TH(), g = new T.Group(), open = wedge * D2R, start = rotate * D2R;
      layers.forEach((L, i) => {
        const m = L.material ?? mat.paint(L.color, {rough: .8}); m.side = T.DoubleSide;
        const shell = new T.Mesh(new T.SphereGeometry(L.radius, seg, seg >> 1, start + open, 2 * Math.PI - open), L.surface ?? m); shell.castShadow = shell.receiveShadow = true; g.add(shell);
        const inner = layers[i + 1]?.radius ?? 0;
        for (const a of [start, start + open]) {   // the two flat cut faces of this layer (a half-annulus each)
          const face = new T.Mesh(new T.RingGeometry(inner, L.radius, seg, 1, 0, Math.PI), mat.paint(L.color, {rough: .75}));
          face.material.side = T.DoubleSide; face.rotation.set(0, -a + Math.PI / 2, Math.PI / 2); g.add(face);
        }
      });
      g.userData.radius = layers[0].radius; return g;
    },
  };
  const env = {
    // One sun (directional), very low fill, stars; exposure-aware. sunDir points FROM the sun TO the scene.
    space: ({sunDir = [-1, -.1, -.35], sunColor = '#fff6ea', intensity = 3.2, fill = .03, stars = true, starCount = 4500} = {}) => ({kind: 'space', sunDir, sunColor, intensity, fill, stars, starCount, background: '#000000'}),
    interior: ({key = [-.6, -1, -.5], keyColor = '#fff1df', intensity = 2.4, fill = .55, sky = '#dfe7ef', ground = '#7a6a58', background = '#1c1a18'} = {}) => ({kind: 'interior', sunDir: key, sunColor: keyColor, intensity, fill, sky, ground, background}),
    outdoor: ({sunDir = [-.5, -.8, -.3], sunColor = '#fff3df', intensity = 3, fill = .7, sky = '#a9c6e8', horizon = '#e8eef2', ground = '#6f6a5c', fog = [.0006]} = {}) => ({kind: 'outdoor', sunDir, sunColor, intensity, fill, sky, horizon, ground, fog, background: sky}),
    studio: ({background = '#0d1117', key = [-.4, -1, -.6], intensity = 2.6, fill = .5} = {}) => ({kind: 'studio', sunDir: key, sunColor: '#ffffff', intensity, fill, sky: '#c8d3e0', ground: '#2a2622', background}),
  };

  // ---------------------------------------------------------------- geography and sunlight (Earth-fixed frame of W.assets.earth)
  // Unit vector for latitude/longitude in the Earth asset's own frame (matches its Natural Earth texture mapping).
  const geo = {
    dir: (lat, lon) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R)],
    // Sub-solar point for a UTC instant (NOAA low-precision solar position: ~0.1° declination, ~1 min equation of time).
    subsolar(iso) {
      const t = Date.parse(iso); if (!Number.isFinite(t)) fail('subsolar needs an ISO UTC time');
      const d = new Date(t), start = Date.UTC(d.getUTCFullYear(), 0, 1), doy = (t - start) / 864e5, hour = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
      const g = 2 * Math.PI / 365 * (doy + (hour - 12) / 24);
      const eqt = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
      const decl = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
      let lon = -15 * (hour - 12 + eqt / 60); lon = ((lon + 540) % 360) - 180;
      return {lat: decl / D2R, lon};
    },
    // Direction the sunlight travels (from the Sun toward Earth) at a UTC instant: pass to W.env.space({sunDir}).
    sunDir(iso) { const s = geo.subsolar(iso); return geo.dir(s.lat, s.lon).map(v => -v); },
    // Angle (degrees) between a surface point and the sub-solar point: < 90 day side, > 90 night side.
    solarAngle(lat, lon, iso) { const s = geo.subsolar(iso), a = geo.dir(lat, lon), b = geo.dir(s.lat, s.lon); return Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)) / D2R; },
  };

  // ---------------------------------------------------------------- physics (explicit simplified models; units stated)
  const v2 = {add: (a, b) => [a[0] + b[0], a[1] + b[1]], sub: (a, b) => [a[0] - b[0], a[1] - b[1]], mul: (a, k) => [a[0] * k, a[1] * k], len: a => Math.hypot(a[0], a[1]),
    rot: (a, r) => [a[0] * Math.cos(r) - a[1] * Math.sin(r), a[0] * Math.sin(r) + a[1] * Math.cos(r)], dot: (a, b) => a[0] * b[0] + a[1] * b[1], ang: a => Math.atan2(a[1], a[0])};
  const physics = {
    v2,
    MU: {earth: 398600.4418, sun: 1.32712440018e11, mars: 42828.37, jupiter: 126686534},   // km^3/s^2
    // Patched-conic planetary flyby in the planet frame (planar). rp: periapsis radius (km); vInf: hyperbolic excess
    // speed (km/s); inDir: direction of travel far before the encounter (radians); sense +1 turns counter-clockwise,
    // -1 clockwise. Returns the hyperbola, the turn angle delta = 2 asin(1/e) and state(tSec) about periapsis time:
    // {pos [km], vel [km/s]} from the hyperbolic Kepler equation e sinh F - F = n t. Speeds far before and after are
    // equal (vInf): in the planet frame only the direction changes.
    flyby({mu = physics.MU.earth, rp, vInf, inDir = 0, sense = 1}) {
      if (!(rp > 0 && vInf > 0) || ![1, -1].includes(sense) || !Number.isFinite(inDir)) fail('flyby needs rp > 0, vInf > 0, sense ±1 and inDir as an angle in radians');
      const a = mu / (vInf * vInf), e = 1 + rp * vInf * vInf / mu, k = Math.sqrt(e * e - 1), b = a * k, n = Math.sqrt(mu / a ** 3), delta = 2 * Math.asin(1 / e);
      const dIn = [1, sense * k], dOut = [-1, sense * k], R = inDir - Math.atan2(dIn[1], dIn[0]);
      const unit = d => v2.mul(d, 1 / v2.len(d));
      const solve = M => { let F = Math.asinh(M / e); for (let i = 0; i < 50; i++) { const f = e * Math.sinh(F) - F - M, d = e * Math.cosh(F) - 1; F -= f / d; if (Math.abs(f) < 1e-12) break; } return F; };
      const state = tSec => {
        const F = solve(n * tSec), ch = Math.cosh(F), sh = Math.sinh(F), q = Math.sqrt(mu / a) / (e * ch - 1);
        const p = [a * (e - ch), sense * b * sh], v = [-q * sh, sense * q * k * ch];
        return {pos: v2.rot(p, R), vel: v2.rot(v, R), r: a * (e * ch - 1), speed: v2.len(v), F};
      };
      return {a, e, b, rp, vInf, mu, delta, deltaDeg: delta / D2R, state, vInVec: v2.mul(v2.rot(unit(dIn), R), vInf), vOutVec: v2.mul(v2.rot(unit(dOut), R), vInf),
        periapsis: v2.rot([rp, 0], R), periapsisSpeed: Math.sqrt(vInf * vInf + 2 * mu / rp)};
    },
    // Embed a planar model (x, y) in 3D: x along `xAxis`, y along the component of `towards` perpendicular to xAxis.
    // Use it to put a flyby hyperbola, a lever or a pipe cross-section into the world with a chosen orientation.
    // `rotate` (radians) first rotates the model so a chosen model direction (e.g. the periapsis) lies on xAxis.
    plane({xAxis, towards, origin = [0, 0, 0], rotate = 0, flip = false}) {
      const n = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, X = n(xAxis), d = X[0] * towards[0] + X[1] * towards[1] + X[2] * towards[2];
      const Y = n(towards.map((v, i) => v - d * X[i])).map(v => flip ? -v : v);
      const map = xy => { const r = v2.rot(xy, -rotate); return [origin[0] + X[0] * r[0] + Y[0] * r[1], origin[1] + X[1] * r[0] + Y[1] * r[1], origin[2] + X[2] * r[0] + Y[2] * r[1]]; };
      return {X, Y, point: map, vector: xy => { const r = v2.rot(xy, -rotate); return [X[0] * r[0] + Y[0] * r[1], X[1] * r[0] + Y[1] * r[1], X[2] * r[0] + Y[2] * r[1]]; }};
    },
    // Mean heliocentric longitude (degrees) on circular orbits from J2000 mean elements; schematic positions only.
    longitude(body, isoDate) {
      const L = {mercury: [252.25084, 4.09233445], venus: [181.97973, 1.60213034], earth: [100.46435, .98560910], mars: [355.45332, .52403304], jupiter: [34.40438, .08308676], saturn: [49.94432, .03346063]}[body] ?? fail('unknown body ' + body);
      const days = (Date.parse(isoDate) - Date.parse('2000-01-01T12:00:00Z')) / 864e5; return ((L[0] + L[1] * days) % 360 + 360) % 360;
    },
    AU: {mercury: .387, venus: .723, earth: 1, mars: 1.524, jupiter: 5.203, saturn: 9.537},
    // Linear thermal expansion and the stress in a fully restrained member (rail, pipe): sigma = E * alpha * dT.
    thermal: {free: ({alpha, length, dT}) => alpha * length * dT, restrainedStress: ({E, alpha, dT}) => E * alpha * dT},
    // Saturation temperature of water (°C) at absolute pressure kPa (Antoine, 99–374 °C range constants).
    water: {boilingPointC: kPa => { const mmHg = kPa * 7.50062; return 1810.94 / (8.14019 - Math.log10(mmHg)) - 244.485; }},
  };

  // ---------------------------------------------------------------- mechanism: cause → effect with dependency tracing
  // vars: ordered {name: {fn: s => value, kind: 'driver'|'model'|'derived'}}. `t` is always available.
  // visual: names that drive drawn geometry. check() fails a visual whose dependency closure reaches no model variable:
  // that is a decorative, clock-driven change (the RC.20 "arrow grows with progress" defect).
  function mechanism({vars, visual = []}) {
    const names = Object.keys(vars ?? fail('mechanism needs vars'));
    for (const n of names) { const v = vars[n]; if (!v || !isFn(v.fn)) fail(`mechanism var ${n} needs fn`); if (!['driver', 'model', 'derived'].includes(v.kind ?? 'derived')) fail(`mechanism var ${n}: kind must be driver, model or derived`); }
    for (const v of visual) if (!names.includes(v)) fail(`visual ${v} is not a mechanism var`);
    const reads = Object.fromEntries(names.map(n => [n, new Set()])), memo = new Map();
    const at = t => {
      const key = Math.round(t * 1e6); if (memo.has(key)) return memo.get(key);
      const s = {t}; let cur = null;
      const proxy = new Proxy(s, {get(o, k) { if (cur && typeof k === 'string') { if (k !== 't' && !(k in o)) fail(`mechanism var ${cur} reads ${k} before it is defined`); reads[cur].add(k); } return o[k]; }});
      for (const n of names) { cur = n; s[n] = vars[n].fn(proxy); }
      cur = null; if (memo.size > 4096) memo.clear(); memo.set(key, s); return s;
    };
    const closure = n => { const seen = new Set(), stack = [n]; while (stack.length) { const x = stack.pop(); for (const d of reads[x] ?? []) if (!seen.has(d)) { seen.add(d); stack.push(d); } } return seen; };
    const check = (samples = [0]) => {
      samples.forEach(at);
      const findings = [];
      for (const v of visual) {
        const c = closure(v), models = [...c, v].filter(n => vars[n]?.kind === 'model');
        if (!models.length) findings.push({visual: v, problem: 'decorative', reads: [...c].sort(), reason: `${v} changes only with the clock (${[...c].join(', ') || 't'}); derive it from a model variable`});
      }
      return {status: findings.length ? 'failed' : 'passed', findings, graph: Object.fromEntries(names.map(n => [n, {kind: vars[n].kind ?? 'derived', reads: [...reads[n]].sort()}]))};
    };
    return {at, check, names, vars};
  }

  // ---------------------------------------------------------------- overlays in world space (perspective-correct)
  const fx = {
    // Arrow from a base point along a vector (both functions of t allowed); length and direction follow the data.
    arrow: ({color = '#ffd166', radius = .02, head = 4, opacity = 1} = {}) => {
      const T = TH(), g = new T.Group(), m = new T.MeshBasicMaterial({color, transparent: opacity < 1, opacity, depthTest: true});
      const shaft = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 16), m), tip = new T.Mesh(new T.ConeGeometry(1, 1, 20), m);
      g.add(shaft, tip); g.userData.arrow = {shaft, tip, radius, head};
      g.userData.set = (base, vec, r = radius) => {
        const V = new T.Vector3(...vec), L = V.length(), hl = Math.min(L * .45, r * head * 2.6), dir = L > 1e-9 ? V.clone().normalize() : new T.Vector3(1, 0, 0);
        g.position.set(...base); g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
        shaft.scale.set(r, Math.max(1e-6, L - hl), r); shaft.position.set(0, (L - hl) / 2, 0);
        tip.scale.set(r * head * 1.1, Math.max(1e-6, hl), r * head * 1.1); tip.position.set(0, L - hl / 2, 0); g.visible = L > 1e-9;
      };
      return g;
    },
    // Smooth tube through points (trajectories, orbits, pipes); `upto` (0..1) reveals the first part.
    path: (points, {radius = .01, color = '#5ad1ff', opacity = 1, closed = false, segments = 400, emissive = true} = {}) => {
      const T = TH(), curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), closed, 'centripetal');
      const geo = new T.TubeGeometry(curve, segments, radius, 10, closed), m = emissive ? new T.MeshBasicMaterial({color, transparent: opacity < 1, opacity}) : mat.paint(color);
      const o = new T.Mesh(geo, m); o.userData.curve = curve; const count = geo.index.count;
      o.userData.reveal = p => geo.setDrawRange(0, Math.floor(clamp(p) * count / 6) * 6); return o;
    },
    ring: (radius, {tube = .004, color = '#8aa4c2', opacity = .7} = {}) => { const T = TH(), o = new T.Mesh(new T.TorusGeometry(radius, tube, 8, 256), new T.MeshBasicMaterial({color, transparent: true, opacity})); o.rotation.x = Math.PI / 2; return o; },
    // Billboard dot that keeps a constant on-screen size (markers for bodies in schematic views).
    marker: (color = '#fff', px = 18) => { const T = TH(), c = canvas(64, 64), x = c.getContext('2d'); x.fillStyle = color; x.beginPath(); x.arc(32, 32, 26, 0, 7); x.fill(); x.lineWidth = 4; x.strokeStyle = '#ffffffcc'; x.stroke();
      const s = new T.Sprite(new T.SpriteMaterial({map: texOf(c), sizeAttenuation: false, depthTest: false, transparent: true})); s.scale.set(px / 1000, px / 1000, 1); s.renderOrder = 5; return s; },
    // Deterministic particle plume (steam, exhaust, dust): emitter + direction; each particle's state is a function of t.
    plume: ({count = 120, color = '#ffffff', size = .05, life = 1.6, speed = .5, spread = .25, seed = 3, opacity = .5} = {}) => {
      const T = TH(), r = rng(seed), seeds = Array.from({length: count}, () => [r(), r(), r(), r()]);
      const c = canvas(64, 64), x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#ffffffff'); gr.addColorStop(1, '#ffffff00'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
      const geo = new T.BufferGeometry(), pos = new Float32Array(count * 3), al = new Float32Array(count); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      const pts = new T.Points(geo, new T.PointsMaterial({map: texOf(c), size, color, transparent: true, opacity, depthWrite: false})); pts.frustumCulled = false;
      // rate(t) in 0..1 scales emission; dir [x,y,z]
      pts.userData.update = (t, rate = 1, dir = [0, 1, 0]) => {
        for (let i = 0; i < count; i++) { const [a, b, c2, d] = seeds[i], age = ((t / life + a) % 1), on = d < rate;
          const sp = speed * (.6 + .8 * b), wob = Math.sin((t + a * 9) * 3) * spread * age;
          pos.set(on ? [dir[0] * sp * age * life + (c2 - .5) * spread * age + wob, dir[1] * sp * age * life, dir[2] * sp * age * life + (b - .5) * spread * age] : [0, -1e6, 0], i * 3); }
        geo.attributes.position.needsUpdate = true;
      };
      return pts;
    },
  };

  // ---------------------------------------------------------------- camera grammar
  // Sizes: fraction of frame HEIGHT the subject's bounding diameter fills. Angles relative to the subject's own frame:
  // az 0 = front (+Z local), 90 = its left side (+X), 180 = rear; el + above, - below.
  const SIZE = {'extreme-close': 1.6, close: .85, medium: .5, 'medium-wide': .32, wide: .18, establishing: .07};
  const ANGLE = {front: [0, 6], 'three-quarter': [38, 14], side: [90, 4], rear: [180, 8], high: [30, 42], low: [25, -24], overhead: [0, 88], below: [0, -80]};
  const shotSize = s => typeof s === 'number' ? s : SIZE[s] ?? fail('unknown shot size ' + s);
  // Fit the corners of authored world-space bounds into an asymmetric screen
  // rectangle. Solve perspective inequalities at actual depth, not an
  // orthographic bounding sphere or a fixed zoom. Rectangle uses top-left 0..1.
  function fitBounds(points,{az=0,el=8,fov=35,frame=[.06,.06,.94,.86],aspect,padding=1.04}={}){
    const T=TH(),valid=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
    if(!Array.isArray(points)||points.length<2||points.length>128||!points.every(p=>vecOK(p,3))||
       !valid(az,-36000,36000)||!valid(el,-89,89)||!valid(fov,10,100)||!valid(aspect,.2,5)||!valid(padding,1,2)||
       !Array.isArray(frame)||frame.length!==4||!frame.every(v=>valid(v,0,1))||frame[2]-frame[0]<.05||frame[3]-frame[1]<.05)
      fail('invalid perspective fit bounds or framing rectangle');
    const vectors=points.map(p=>new T.Vector3(...p)),box=new T.Box3().setFromPoints(vectors),center=box.getCenter(new T.Vector3());
    const dir=new T.Vector3(Math.sin(az*D2R)*Math.cos(el*D2R),Math.sin(el*D2R),Math.cos(az*D2R)*Math.cos(el*D2R));
    const right=new T.Vector3().crossVectors(dir.clone().negate(),new T.Vector3(0,1,0)).normalize(),up=new T.Vector3().crossVectors(dir,right).normalize();
    const L=frame[0]*2-1,R=frame[2]*2-1,B=1-frame[3]*2,A=1-frame[1]*2,cx=(L+R)/2,cy=(B+A)/2;
    const vy=Math.tan(fov*D2R/2),hx=vy*aspect;
    let d=1e-4;
    for(const q0 of vectors){
      const q=q0.clone().sub(center),x=q.dot(right),y=q.dot(up),z=q.dot(dir);
      d=Math.max(d,z+1e-4,(-x-L*hx*z)/((cx-L)*hx),(x+R*hx*z)/((R-cx)*hx),
         (-y-B*vy*z)/((cy-B)*vy),(y+A*vy*z)/((A-cy)*vy));
    }
    d*=padding;
    const target=center.clone().addScaledVector(right,-cx*d*hx).addScaledVector(up,-cy*d*vy);
    return {pos:target.clone().addScaledVector(dir,d),target,up,fov,dist:d};
  }
  const cam = {
    SIZE, ANGLE,fitBounds,
    // Actual geometry-aware framing of up to 16 placements. An authored
    // angle pair gives a smooth move while keeping the selected bounds inside.
    fit: ({subjects,frame=[.06,.06,.94,.86],az=0,el=8,fov=35,padding=1.04}={})=>{
      const angle=(a,min,max)=>Number.isFinite(a)&&a>=min&&a<=max||Array.isArray(a)&&a.length===2&&a.every(v=>Number.isFinite(v)&&v>=min&&v<=max);
      if(!Array.isArray(subjects)||!subjects.length||subjects.length>16||subjects.some(s=>typeof s!=='string'||!s)||new Set(subjects).size!==subjects.length||
         !angle(az,-36000,36000)||!angle(el,-89,89)||!Number.isFinite(fov)||fov<10||fov>100||!Number.isFinite(padding)||padding<1||padding>2||
         !Array.isArray(frame)||frame.length!==4||!frame.every(v=>Number.isFinite(v)&&v>=0&&v<=1)||frame[2]-frame[0]<.05||frame[3]-frame[1]<.05)fail('invalid multi-object camera fit');
      return {kind:'fit',subjects:subjects.slice(),frame:frame.slice(),az,el,fov,padding};
    },
    // Static framing of a subject. offset: [x, y] shifts the subject on screen (fractions of half-frame), e.g. [0, .25] lowers it.
    frame: ({subject, size = 'medium', angle, az = 0, el = 8, fov = 35, offset = [0, 0], roll = 0, around} = {}) => ({kind: 'frame', subject, size, az: angle ? ANGLE[angle][0] : az, el: angle ? ANGLE[angle][1] : el, fov, offset, roll, around}),
    // Moves across the shot: any of az, el, size, offset, fov as [from, to] (eased).
    orbit: o => ({...cam.frame(o), kind: 'move', ...o, az: o.az ?? (o.angle ? ANGLE[o.angle][0] : 0), el: o.el ?? (o.angle ? ANGLE[o.angle][1] : 8)}),
    dolly: ({subject, size = ['wide', 'medium'], ...o}) => cam.orbit({subject, size, ...o}),
    // Follow a moving subject from a fixed offset in ITS frame (behind/beside), looking slightly ahead.
    track: ({subject, offset = [0, .35, -3], look = [0, 0, 4], fov = 40}) => ({kind: 'track', subject, offset, look, fov}),   // offsets in subject radii
    // Point of view: eye at a subject (or point), looking at another subject (or point).
    pov: ({from, to, fov = 50, eye = [0, 0, 0]}) => ({kind: 'pov', from, to, fov, eye}),
    // Over-the-shoulder: behind `over`, offset to one side, looking at `at`.
    ots: ({over, at, side = 1, fov = 40, back = 1.6, height = .35}) => ({kind: 'ots', over, at, side, fov, back, height}),
    // Foreground subject against a background body (planet, building, horizon): the camera sits `back` subject radii on
    // the far side of the subject from the background, raised by `up` and shifted by `side` radii, aiming `aim` radii past
    // the subject toward the background. Values may be [from, to] across the shot. Keeps both readable in one frame.
    compose: ({subject, background, back = 7, up = 2, side = 0, aim = 24, fov = 40}) => ({kind: 'compose', subject, background, back, up, side, aim, fov}),
    // Explicit world-space path: positions and targets as functions of p (0..1 over the shot) or of t.
    path: ({pos, target, fov = 40, up = [0, 1, 0]}) => ({kind: 'path', pos, target, fov, up}),
  };

  // ---------------------------------------------------------------- image-based lighting (what metals and glass reflect)
  // A small equirectangular painting of the set's surroundings, prefiltered once with PMREM: in space a hard sun disc and
  // faint fill; outdoors sky over ground; indoors a warm room with a bright window. Reflections stay consistent with the
  // set's one sun direction.
  function environmentMap(e, sunDir) {
    const T = TH(), w = 512, h = 256, c = canvas(w, h), g = c.getContext('2d');
    const toUV = d => { const v = new T.Vector3(...d).normalize(); return [(Math.atan2(-v.z, v.x) / (2 * Math.PI) + .5) * w, (Math.acos(clamp(v.y, -1, 1)) / Math.PI) * h]; };
    const sun = toUV(sunDir.clone().negate().toArray());
    if (e.kind === 'space') {
      g.fillStyle = '#020306'; g.fillRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#05070c'); gr.addColorStop(.62, '#0a0f18'); gr.addColorStop(1, '#13233d'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else if (e.kind === 'outdoor') {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, e.sky); gr.addColorStop(.49, e.horizon ?? '#e8eef2'); gr.addColorStop(.51, e.ground); gr.addColorStop(1, '#2b2924'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    } else {
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f3efe8'); gr.addColorStop(.5, e.sky ?? '#d9d2c6'); gr.addColorStop(.52, e.ground ?? '#6d5f50'); gr.addColorStop(1, '#2a241e'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#fffaf0'; g.fillRect(w * .18, h * .22, w * .14, h * .2); g.fillRect(w * .62, h * .18, w * .08, h * .3);
    }
    const r = e.kind === 'space' ? 10 : 22, sg = g.createRadialGradient(sun[0], sun[1], 0, sun[0], sun[1], r * 3);
    sg.addColorStop(0, '#ffffff'); sg.addColorStop(.33, '#fff4dc'); sg.addColorStop(1, '#fff4dc00'); g.fillStyle = sg; g.fillRect(sun[0] - r * 3, sun[1] - r * 3, r * 6, r * 6);
    const tex = texOf(c); tex.mapping = T.EquirectangularReflectionMapping;
    const pm = new T.PMREMGenerator(ensureRenderer(64, 64)), out = pm.fromEquirectangular(tex).texture; pm.dispose(); tex.dispose();
    return out;
  }

  // ---------------------------------------------------------------- the world
  let renderer = null, glCanvas = null, active = null;
  function ensureRenderer(W, H) {
    const T = TH();
    if (!renderer) {
      glCanvas = document.createElement('canvas'); glCanvas.className = 'vcw-canvas';
      renderer = new T.WebGLRenderer({canvas: glCanvas, antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true, powerPreference: 'low-power'});
      renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.localClippingEnabled = true;
    }
    if (glCanvas.width !== W || glCanvas.height !== H) renderer.setSize(W, H, false);
    return renderer;
  }

  function create(ctx, {defaultFov = 35} = {}) {
    const T = TH(), subjects = new Map(), sets = new Map(), views = new Map(), anchors = [], mechanisms = [], updates = [];
    const shotOf = id => ctx.shot(id);
    const world = {
      ctx, T,
      // Build once. meta: {units:'m', dimensions:{...}, references:[{title,url,license}], forward:[0,0,1]}
      subject(id, build, meta = {}) {
        if (subjects.has(id)) fail(`subject ${id} already built; reuse it instead of rebuilding`);
        const root = build(); if (!root?.isObject3D) fail(`subject ${id} build must return a THREE.Object3D`);
        const box = new T.Box3().setFromObject(root), sphere = box.getBoundingSphere(new T.Sphere());
        const geos = new Set(), mats = new Set();
        root.traverse(o => { if (o.geometry) geos.add(o.geometry.uuid); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m.uuid)); });
        const s = {id, root, meta, radius: sphere.radius, center: sphere.center.clone(), size: box.getSize(new T.Vector3()).toArray(), geos, mats, placements: []};
        // Reference check: built overall extent vs the published extent (meta.extent [x, y, z] in the subject's units).
        if (meta.extent) {
          if (!Array.isArray(meta.extent) || meta.extent.length !== 3) fail(`subject ${id}: extent must be [x, y, z]`);
          const tol = meta.tolerance ?? .05;
          s.reference = {expected: meta.extent, built: s.size.map(v => +v.toFixed(3)), tolerance: tol,
            ok: meta.extent.every((e, i) => e === null || Math.abs(s.size[i] - e) <= tol * Math.max(e, 1e-9))};
          if (!s.reference.ok && meta.strict !== false) fail(`subject ${id}: built extent ${s.reference.built.join(' x ')} differs from reference ${meta.extent.join(' x ')} by more than ${tol * 100}%`);
        }
        if (!meta.references?.length) s.warnings = ['no reference sources recorded for this subject'];
        subjects.set(id, s); return s;
      },
      set(id, {units = 'm', env: e = env.space(), scale = 1, practicals = []} = {}) {
        if (sets.has(id)) return sets.get(id);
        if(!Array.isArray(practicals)||practicals.length>4||new Set(practicals.map(l=>l?.id)).size!==practicals.length||
           practicals.some(l=>!l||typeof l.id!=='string'||!l.id||!vecOK(l.position,3)||typeof l.color!=='string'||!/^#[0-9a-f]{6}$/i.test(l.color)||
             !Number.isFinite(l.intensity)||l.intensity<0||l.intensity>10000||!Number.isFinite(l.distance)||l.distance<=0||l.distance>10000))
          fail('invalid practical lights: at most four authored point sources');
        const scene = new T.Scene(), s = {id, units, env: e, scene, objects: new Map(), anim: [], practicals: new Map()};
        // These authored local point sources add illumination, not extra shadow
        // maps. Model the actual fixture separately; no automatic prop is added.
        for(const spec of practicals){
          const light=new T.PointLight(spec.color,spec.intensity,spec.distance,2);
          light.position.set(...spec.position);light.castShadow=false;scene.add(light);
          s.practicals.set(spec.id,light);
        }
        scene.background = new T.Color(e.background ?? '#000');
        if (e.fog && e.kind === 'outdoor') scene.fog = new T.FogExp2(e.horizon ?? e.background, e.fog[0]);
        const sun = new T.DirectionalLight(e.sunColor, e.intensity), dir = new T.Vector3(...e.sunDir).normalize();
        sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0002; sun.shadow.normalBias = 0;
        scene.add(sun, sun.target); s.sun = sun; s.sunDir = dir;
        if (e.kind === 'space') scene.add(new T.AmbientLight('#8fa6c8', e.fill));
        else scene.add(new T.HemisphereLight(e.sky ?? '#c8d3e0', e.ground ?? '#2a2622', e.fill));
        if (e.stars) { const st = assets.stars({count: e.starCount}); scene.add(st); s.stars = st; }
        scene.environment = environmentMap(e, dir); scene.environmentIntensity = e.kind === 'space' ? .55 : .8;
        // place a shared subject (clone shares geometry/material: same identity everywhere)
        s.place = (subjectId, {pos = [0, 0, 0], rot = [0, 0, 0], scale: k = 1, id: pid = subjectId, castShadow = true} = {}) => {
          const sub = subjects.get(subjectId) ?? fail(`unknown subject ${subjectId}; build it with world.subject first`);
          const o = sub.root.clone(); o.userData.subject = subjectId; o.traverse(x => { if (x.isMesh) { x.castShadow = castShadow; x.receiveShadow = true; } });
          scene.add(o); sub.placements.push({set: id, id: pid}); return s.add(pid, o, {pos, rot, scale: k, attached: true});
        };
        // pos/rot/scale are applied only when given (values or functions of t); otherwise the object keeps its own.
        s.add = (oid, o, {pos, rot, scale: k, visible = true, update = null, attached = false} = {}) => {
          if (s.objects.has(oid)) fail(`object ${oid} already in set ${id}`);
          if (!attached) scene.add(o);
          const rec = {id: oid, o, pos, rot, scale: k, visible, update}; s.objects.set(oid, rec); s.anim.push(rec); return rec;
        };
        s.get = oid => s.objects.get(oid)?.o ?? fail(`no object ${oid} in set ${id}`);
        // Explicit numeric channels on actual mesh/group transforms, in world
        // units and degrees. Use compiled properties, not independent time keys.
        s.bindState=(oid,{entity=oid,properties}={})=>{
          const rec=s.objects.get(oid),compiled=ctx.compiledBeatWorld?.();
          if(!rec||rec.stateBinding||!compiled||typeof entity!=='string'||!properties||typeof properties!=='object'||Array.isArray(properties)||
             !Object.keys(properties).length||Object.keys(properties).length>32)fail('invalid compiled spatial state binding '+oid);
          const channels=new Set(),bindings=[];
          for(const [key,spec] of Object.entries(properties)){
            if(!spec||typeof spec!=='object'||!(/^(position|rotation|scale)\.[xyz]$/.test(spec.channel??'')||spec.channel==='material.emissiveIntensity')||!Number.isFinite(spec.factor??1)||(spec.factor??1)===0||!Number.isFinite(spec.offset??0))fail('invalid spatial state channel '+key);
            const nodes=[];
            if(spec.part===undefined)nodes.push(rec.o);else rec.o.traverse(o=>{if(o.name===spec.part)nodes.push(o);});
            if(nodes.length!==1)fail('spatial state part must identify exactly one object '+key);
            const target=nodes[0],token=target.uuid+'/'+spec.channel;
            let mesh=false;target.traverse(o=>{if(o.isMesh)mesh=true;});
            if(!mesh||channels.has(token))fail('spatial state requires unique drawable transform '+key);
            channels.add(token);
            const [kind,axis]=spec.channel.split('.');
            if(kind==='material'){
              if(!target.isMesh||Array.isArray(target.material)||!target.material?.emissive?.isColor||!Number.isFinite(target.material.emissiveIntensity))fail('emissive binding requires one named mesh with emissive material '+key);
              if(!target.userData.vcStateMaterial){target.material=target.material.clone();target.userData.vcStateMaterial=true;}
            }
            bindings.push({key,target,kind,axis,factor:spec.factor??1,offset:spec.offset??0});
          }
          const values=state=>{
            const p=state.properties(entity);
            return bindings.map(b=>{
              const v=p[b.key];
              if(!Number.isFinite(v))fail('spatial state needs numeric property '+entity+'/'+b.key);
              const x=v*b.factor+b.offset;
              if(!Number.isFinite(x)||b.kind==='scale'&&x<=0||b.kind==='material'&&x<0)fail('invalid spatial state transform '+b.key);
              return b.kind==='rotation'?x*D2R:x;
            });
          };
          const write=vs=>bindings.forEach((b,i)=>{b.target[b.kind][b.axis]=vs[i];});
          rec.stateBinding={compiled,entity,apply:t=>write(values(compiled.at(t))),signature:state=>{
            const previous=bindings.map(b=>b.target[b.kind][b.axis]);
            try{write(values(state));return bindings.map(b=>b.target[b.kind][b.axis]);}
            finally{write(previous);}
          }};
          rec.stateBinding.apply(0);
          return rec;
        };
        s.apply = t => {
          for (const r of s.anim) {
            if (r.pos !== undefined) r.o.position.set(...val(r.pos, t));
            if (r.rot !== undefined) r.o.rotation.set(...val(r.rot, t).map(a => a * D2R));
            if (r.scale !== undefined) { const k = val(r.scale, t); typeof k === 'number' ? r.o.scale.setScalar(k) : r.o.scale.set(...k); }
            r.o.visible = !!val(r.visible, t);
            r.update?.(t, r.o);
            r.stateBinding?.apply(t);
          }
          s.sun.position.copy(s.sunDir).multiplyScalar(-1e6); s.sun.target.position.set(0, 0, 0);
        };
        sets.set(id, s); return s;
      },
      // A shot's camera, set and exposure. overlays: ids visible only in this view; hide: ids hidden in this view.
      view(id, {set, camera, exposure = 1, shadowSubject = null, shadowSubjects = null, only = null, hide = [], onFrame = null, near = null, far = null, starExposure = null} = {}) {
        if (!sets.has(set)) fail(`view ${id}: unknown set ${set}`);
        if(shadowSubjects!==null&&(shadowSubject!==null||!Array.isArray(shadowSubjects)||!shadowSubjects.length||shadowSubjects.length>16||
          new Set(shadowSubjects).size!==shadowSubjects.length||shadowSubjects.some(s=>!sets.get(set).objects.has(s))))fail('invalid multi-object shadow subjects');
        if(camera?.kind==='fit'&&camera.subjects.some(s=>!sets.get(set).objects.has(s)||hide.includes(s)||only&&!only.includes(s)))fail('camera fit subject absent or excluded from view');
        // A view's id is its shot id (and the shot's scene id): timing for camera moves comes from that shot.
        const shotTimes = () => { try { const s = ctx.shot(id); return {start: s.start, end: s.end}; } catch { return null; } };
        views.set(id, {id, set, camera, exposure, shadowSubject, shadowSubjects, only, hide, onFrame, near, far, starExposure, shotTimes}); return id;
      },
      // DOM label (a shot-core piece id) that follows a world point: at = object id in the view's set, or [x,y,z] / fn(t).
      // Anchors are checked when declared, so a label pointing at an object of another set fails at install, not mid-render.
      anchor(labelId, {view, at, offset = [0, 0], up = 0}) {
        const v = views.get(view) ?? fail(`label ${labelId}: unknown view ${view}`);
        if (typeof at === 'string' && !sets.get(v.set)?.objects.has(at)) fail(`label ${labelId}: no object ${at} in set ${v.set} (view ${view}); anchor to an object of that set`);
        anchors.push({labelId, view, at, offset, up}); },
      mechanism(spec) { const m = mechanism(spec); mechanisms.push(m); return m; },
      // World position of an object (or subject placement) at time t.
      worldPos(setId, oid, t) { const s = sets.get(setId); s.apply(t); s.scene.updateMatrixWorld(true); return s.get(oid).getWorldPosition(new T.Vector3()); },
      sets, views, subjects,
      identity() { return Object.fromEntries([...subjects.values()].map(s => [s.id, {geometries: s.geos.size, materials: s.mats.size, fingerprint: [...s.geos].sort().join('|').length + ':' + s.geos.size,
        radius: +s.radius.toFixed(4), size: s.size.map(v => +v.toFixed(4)), placements: s.placements, sharedGeometry: placementsShare(s), reference: s.reference ?? null, references: s.meta.references ?? [], warnings: s.warnings ?? []}])); },
      checkMechanisms(times) { return mechanisms.map(m => m.check(times)); },
    };
    // Every placement of a subject must render the subject's own geometry (clones share geometry objects).
    const placementsShare = sub => sub.placements.every(pl => { const o = sets.get(pl.set)?.objects.get(pl.id)?.o; if (!o) return false; let ok = true; o.traverse(x => { if (x.geometry && !sub.geos.has(x.geometry.uuid)) ok = false; }); return ok; });
    // camera solve -------------------------------------------------------------------------------------------------
    const subjectFrame = (set, sid, t) => {
      set.scene.updateMatrixWorld(true);
      const rec = set.objects.get(sid) ?? fail(`camera subject ${sid} is not in set ${set.id}`), o = rec.o;
      const box = new T.Box3().setFromObject(o), sph = box.getBoundingSphere(new T.Sphere());
      const radius = o.userData.radius ? o.userData.radius * o.getWorldScale(new T.Vector3()).x : sph.radius;
      const center = o.userData.radius ? o.getWorldPosition(new T.Vector3()) : sph.center;
      const q = o.getWorldQuaternion(new T.Quaternion());
      return {center, radius, forward: new T.Vector3(0, 0, 1).applyQuaternion(q), up: new T.Vector3(0, 1, 0).applyQuaternion(q), left: new T.Vector3(1, 0, 0).applyQuaternion(q)};
    };
    const boundsPoints=(set,ids)=>{
      const points=[];
      for(const id of ids){
        const rec=set.objects.get(id)??fail('framing object not found '+id);
        const box=new T.Box3().setFromObject(rec.o);
        if(box.isEmpty())fail('empty framing bounds '+id);
        for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])points.push([x,y,z]);
      }
      return points;
    };
    // Apply absolute state once. Camera and shadow queries must not reapply
    // state after the view's visibility mask and authored onFrame update.
    const prepareView=(view,t)=>{
      const set=sets.get(view.set);set.apply(t);
      view.onFrame?.(t,set,world);
      for(const [oid,rec] of set.objects){
        if(view.only&&!view.only.includes(oid)&&!rec.o.userData.stars||view.hide.includes(oid))rec.o.visible=false;
      }
      set.scene.updateMatrixWorld(true);
      return set;
    };
    const solveCamera = (view, t, aspect) => {
      const c = view.camera, set = sets.get(view.set);
      const s0 = view.shotTimes(), p = s0 ? smooth((t - s0.start) / Math.max(1e-6, s0.end - s0.start)) : 0;
      if (isFn(c)) return c(t, {p, set, subjectFrame: sid => subjectFrame(set, sid, t)});
      if(c.kind==='fit'){
        const v=x=>Array.isArray(x)?lerp(x[0],x[1],p):x;
        return fitBounds(boundsPoints(set,c.subjects),{az:v(c.az),el:v(c.el),fov:c.fov,frame:c.frame,aspect,padding:c.padding});
      }
      if (c.kind === 'frame' || c.kind === 'move') {
        const f = subjectFrame(set, c.subject, t), mv = c.kind === 'move';
        const az = (mv ? (Array.isArray(c.az) ? lerp(c.az[0], c.az[1], p) : c.az) : c.az) * D2R, el = (mv ? (Array.isArray(c.el) ? lerp(c.el[0], c.el[1], p) : c.el) : c.el) * D2R;
        const sz = mv && Array.isArray(c.size) ? lerp(shotSize(c.size[0]), shotSize(c.size[1]), p) : shotSize(c.size);
        const fov = (mv && Array.isArray(c.fov) ? lerp(c.fov[0], c.fov[1], p) : c.fov) ?? defaultFov, vf = fov * D2R / 2, hf = Math.atan(Math.tan(vf) * aspect);
        const dist = f.radius / (sz * Math.tan(Math.min(vf, hf)));   // size = fraction of the narrower frame dimension
        // direction in the subject frame (or world frame when `around` is 'world')
        const F = c.around === 'world' ? new T.Vector3(0, 0, 1) : f.forward, U = c.around === 'world' ? new T.Vector3(0, 1, 0) : f.up, L = c.around === 'world' ? new T.Vector3(1, 0, 0) : f.left;
        const dir = F.clone().multiplyScalar(Math.cos(el) * Math.cos(az)).add(L.clone().multiplyScalar(Math.cos(el) * Math.sin(az))).add(U.clone().multiplyScalar(Math.sin(el)));
        const off = mv && Array.isArray(c.offset?.[0]) ? [lerp(c.offset[0][0], c.offset[1][0], p), lerp(c.offset[0][1], c.offset[1][1], p)] : (c.offset ?? [0, 0]);
        const pos = f.center.clone().add(dir.multiplyScalar(dist));
        // screen offset: move the target so the subject sits off-centre
        const right = new T.Vector3().crossVectors(f.center.clone().sub(pos).normalize(), U).normalize(), camUp = new T.Vector3().crossVectors(right, f.center.clone().sub(pos).normalize()).normalize();
        const target = f.center.clone().add(right.multiplyScalar(-off[0] * dist * Math.tan(vf) * aspect)).add(camUp.multiplyScalar(off[1] * dist * Math.tan(vf)));
        return {pos, target, fov, up: Math.abs(el) > 80 * D2R ? F.clone() : U.clone(), roll: c.roll ?? 0, dist};
      }
      if (c.kind === 'compose') {
        const f = subjectFrame(set, c.subject, t), bg = Array.isArray(c.background) ? new T.Vector3(...c.background) : subjectFrame(set, c.background, t).center;
        const L2 = v => Array.isArray(v) ? lerp(v[0], v[1], p) : v, toB = bg.clone().sub(f.center).normalize();
        const ref = Math.abs(toB.y) > .95 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0), sd = new T.Vector3().crossVectors(toB, ref).normalize(), u = new T.Vector3().crossVectors(sd, toB).normalize();
        const pos = f.center.clone().add(toB.clone().multiplyScalar(-L2(c.back) * f.radius)).add(u.clone().multiplyScalar(L2(c.up) * f.radius)).add(sd.multiplyScalar(L2(c.side) * f.radius));
        return {pos, target: f.center.clone().add(toB.clone().multiplyScalar(L2(c.aim) * f.radius)), fov: L2(c.fov), up: u};
      }
      if (c.kind === 'track') {
        // offsets are in subject radii (scale-free): [0, .4, -3] = three radii behind, slightly above
        const f = subjectFrame(set, c.subject, t), o = new T.Vector3(...c.offset).multiplyScalar(f.radius), l = new T.Vector3(...c.look).multiplyScalar(f.radius);
        const toW = v => f.left.clone().multiplyScalar(v.x).add(f.up.clone().multiplyScalar(v.y)).add(f.forward.clone().multiplyScalar(v.z));
        return {pos: f.center.clone().add(toW(o)), target: f.center.clone().add(toW(l)), fov: c.fov, up: f.up.clone()};
      }
      if (c.kind === 'pov' || c.kind === 'ots') {
        const P = x => Array.isArray(x) ? new T.Vector3(...x) : isFn(x) ? new T.Vector3(...x(t)) : subjectFrame(set, x, t).center;
        if (c.kind === 'pov') return {pos: P(c.from).add(new T.Vector3(...c.eye)), target: P(c.to), fov: c.fov, up: new T.Vector3(0, 1, 0)};
        const a = subjectFrame(set, c.over, t), b = P(c.at), d = b.clone().sub(a.center).normalize(), side = new T.Vector3().crossVectors(d, new T.Vector3(0, 1, 0)).normalize();
        return {pos: a.center.clone().add(d.clone().multiplyScalar(-a.radius * c.back)).add(side.multiplyScalar(a.radius * .9 * c.side)).add(new T.Vector3(0, a.radius * c.height, 0)), target: b, fov: c.fov, up: new T.Vector3(0, 1, 0)};
      }
      if (c.kind === 'path') return {pos: new T.Vector3(...val(c.pos, p)), target: new T.Vector3(...val(c.target, p)), fov: c.fov, up: new T.Vector3(...c.up)};
      fail('unknown camera kind ' + c.kind);
    };
    const camera = new T.PerspectiveCamera(defaultFov, 9 / 16, .01, 1e10);
    const applyCamera = (sol, aspect, view) => {
      camera.fov = sol.fov; camera.aspect = aspect; camera.position.copy(sol.pos); camera.up.copy(sol.up ?? new T.Vector3(0, 1, 0)); camera.lookAt(sol.target);
      if (sol.roll) camera.rotateZ(sol.roll * D2R);
      const d = camera.position.distanceTo(sol.target);
      camera.near = view.near ?? Math.max(1e-4, d * 1e-4); camera.far = view.far ?? 1e10; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    };
    // per-frame render ------------------------------------------------------------------------------------------------
    world.render = ({t, scene: viewId, tr, k, stage, W, H}) => {
      const view = views.get(viewId); if (!view) return;
      const set = sets.get(view.set), r = ensureRenderer(W, H);
      if (glCanvas.parentNode !== stage) stage.prepend(glCanvas);
      prepareView(view,t);
      const aspect = W / H, sol = solveCamera(view, t, aspect);
      applyCamera(sol, aspect, view);
      // exposure: tone-mapping exposure; stars dim when a lit body fills the frame (as a real camera would)
      const ex = val(view.exposure, t); r.toneMappingExposure = ex;
      if (set.stars) set.stars.material.opacity = clamp(val(view.starExposure ?? (ex < .9 ? .35 : .85), t));
      // atmosphere shaders need the sun direction in world space
      set.scene.traverse(o => { if (o.userData.atmosphere?.uniforms) o.userData.atmosphere.uniforms.uSun.value.copy(set.sunDir); });
      // shadows: fit the sun's shadow camera around one subject (spacecraft panels shading the bus, a cooker on a hob)
      if (view.shadowSubject||view.shadowSubjects) {
        const f=view.shadowSubjects?new T.Box3().setFromPoints(boundsPoints(set,view.shadowSubjects).map(p=>new T.Vector3(...p))).getBoundingSphere(new T.Sphere()):subjectFrame(set,view.shadowSubject,t);
        const sc = set.sun.shadow.camera, R = Math.max(1e-4,f.radius * 1.2);
        set.sun.position.copy(f.center).add(set.sunDir.clone().multiplyScalar(-R * 4)); set.sun.target.position.copy(f.center); set.sun.target.updateMatrixWorld();
        Object.assign(sc, {left: -R, right: R, top: R, bottom: -R, near: R * .5, far: R * 8}); sc.updateProjectionMatrix(); set.sun.castShadow = true;
        set.sun.shadow.normalBias = R * .004; set.sun.shadow.bias = -.0002;   // biases scale with the subject, not the set unit
      } else set.sun.castShadow = false;
      // Floating origin: render with the camera at the origin so GPU float32 world positions stay precise even for a
      // 30 m spacecraft 9,600 km from Earth's centre (shadows and reflections use world positions).
      const origin = camera.position.clone();
      set.scene.position.copy(origin).negate(); camera.position.set(0, 0, 0); camera.updateMatrixWorld(true);
      if (view.shadowSubject||view.shadowSubjects) set.sun.target.updateMatrixWorld();
      r.render(set.scene, camera);
      set.scene.position.set(0, 0, 0); camera.position.copy(origin); camera.updateMatrixWorld(true);
      // a transition dims through black on both sides of the cut ("dip")
      // labels follow world anchors (projected), as % of the stage
      for (const a of anchors.filter(x => x.view === viewId)) {
        const el = document.getElementById(a.labelId); if (!el) continue;
        const P = typeof a.at === 'string' ? set.get(a.at).getWorldPosition(new T.Vector3()) : new T.Vector3(...val(a.at, t));
        if (a.up) P.add(camera.up.clone().multiplyScalar(a.up));
        const s = P.clone().project(camera), x = (s.x * .5 + .5) * 100 + a.offset[0], y = (1 - (s.y * .5 + .5)) * 100 + a.offset[1];
        el.style.left = x.toFixed(3) + '%'; el.style.top = y.toFixed(3) + '%';
        if (s.z > 1) el.style.opacity = '0';
      }
      active = {viewId, camera: {pos: camera.position.toArray(), fov: camera.fov}};
    };
    // Project a world point in a view at time t (tests, label placement, review packet facts).
    world.project = (viewId, point, t, W = 1080, H = 1920) => {
      const view = views.get(viewId), set = prepareView(view,t);
      applyCamera(solveCamera(view, t, W / H), W / H, view);
      const P = Array.isArray(point) ? new T.Vector3(...point) : set.get(point).getWorldPosition(new T.Vector3());
      const s = P.clone().project(camera); return {x: (s.x * .5 + .5) * W, y: (1 - (s.y * .5 + .5)) * H, z: s.z, camera: camera.position.toArray()};
    };
    world.cameraAt = (viewId, t, aspect = 9 / 16) => { const v = views.get(viewId); prepareView(v,t); const sol = solveCamera(v, t, aspect); return {pos: sol.pos.toArray(), target: sol.target.toArray(), fov: sol.fov}; };
    // Use actual current camera projection and world bounds. This reports
    // clipping and scale proxies, not occlusion, pixel contrast or aesthetics.
    world.framingAt=(viewId,ids,t,aspect=9/16)=>{
      const view=views.get(viewId),set=prepareView(view,t);
      applyCamera(solveCamera(view,t,aspect),aspect,view);
      return ids.map(id=>{
        const p=boundsPoints(set,[id]).map(v=>new T.Vector3(...v).project(camera));
        const x=p.map(q=>q.x*.5+.5),y=p.map(q=>.5-q.y*.5);
        return {id,bounds:[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)],
          depthClipped:p.some(q=>!Number.isFinite(q.z)||q.z<-1||q.z>1),visible:set.get(id).visible};
      });
    };
    // Facts for preflight/review: which subjects each view films, from where, and whether the identity is shared.
    world.plannedArtwork=(shot,id)=>{
      const view=views.get(shot);
      if(!view||view.hide.includes(id)||view.only&&!view.only.includes(id))return false;
      const rec=sets.get(view.set).objects.get(id);
      if(!rec||rec.visible===false)return false;
      let drawable=false;rec.o.traverse(o=>{if(o.isMesh||o.isLine||o.isPoints||o.isSprite)drawable=true;});
      return drawable;
    };
    world.stateArtwork=(shot,entity,compiled)=>{
      const view=views.get(shot);
      if(!view)return null;
      const set=sets.get(view.set);
      const matches=[...set.objects.values()].filter(r=>r.stateBinding?.compiled===compiled&&r.stateBinding.entity===entity);
      if(!matches.length)return null;
      if(matches.length!==1)fail('ambiguous spatial state binding '+shot+'/'+entity);
      const r=matches[0];
      if(view.onFrame||view.hide.includes(r.id)||view.only&&!view.only.includes(r.id)||r.visible!==true)fail('spatial state binding must belong to an unhidden view without competing view update '+shot+'/'+entity);
      return state=>r.stateBinding.signature(state);
    };
    world.facts = () => ({identity: world.identity(), views: [...views.values()].map(v => ({id: v.id, set: v.set, camera: typeof v.camera === 'function' ? 'custom' : v.camera.kind, subject: typeof v.camera === 'function' ? null : v.camera.subject ?? v.camera.over ?? null, angle: v.camera.angle ?? null, size: v.camera.size ?? null,...(v.camera.kind==='fit'?{fit:{subjects:v.camera.subjects,frame:v.camera.frame}}:{}),...(v.shadowSubjects?{shadowSubjects:v.shadowSubjects}:{})})),
      sets: [...sets.values()].map(s => ({id: s.id, units: s.units, env: s.env.kind, objects: [...s.objects.keys()],...(s.practicals.size?{practicals:[...s.practicals.keys()]}:{})}))});
    globalThis.vcWorldActive = world;   // the shot core's frame hook (registered at kit load) draws this world
    return world;
  }

  // Shot-core glue: DOM proxies/labels for subjects (so preflight's visibility and safe-area checks see 3D content),
  // still stage cameras, and visibility motion. Returns the engine's build() result.
  function film(world, {labels = {}, proxies = [], keyframes = []} = {}) {
    const ctx = world.ctx, {P, motion} = ctx, {key, show, showHide} = motion, scenes = {}, cameras = {};
    for (const v of world.views.values()) { scenes[v.id] = {objects: []}; cameras[v.id] = [key(ctx.shot(v.id).start, [0, 0, 1])]; }
    for (const [id, l] of Object.entries(labels)) {
      const v = l.view ?? fail(`label ${id} needs a view`);
      scenes[v].objects.push(P(id, null, l.x ?? 50, l.y ?? 12, l.w ?? 60, 5, {label: l.text, labelStyle: l.style ?? 'spec', ...(l.accent ? {accent: l.accent} : {})}));
      if (l.anchor) world.anchor(id, {view: v, ...l.anchor});
      const on = typeof l.on === 'string' ? motion.speechCue(l.on, id) : l.on ?? ctx.shot(l.shot ?? v).start + .3;
      l.off === undefined ? show(id, on, [0, .01, 0, 1, 0], .35) : showHide(id, on, [0, .01, 0, 1, 0], typeof l.off === 'string' ? motion.speechCue(l.off, id) : l.off, .3);
    }
    for (const p of proxies) {
      scenes[p.view].objects.push(P(p.id, null, p.x ?? 50, p.y ?? 50, p.w ?? 30, p.h ?? 20, {required: true}));
      const on = typeof p.on === 'string' ? motion.speechCue(p.on, p.id) : p.on ?? ctx.shot(p.shot ?? p.view).start;
      show(p.id, on, [0, 0, 0, 1, 0], .01);
    }
    return {scenes, cameras, checks: {keyframes}, world: world.facts()};
  }

  const css = `
    .piece-label { font:650 34px/1.35 "Nirmala UI","Segoe UI",sans-serif; color:#f2f5f8; text-shadow:0 2px 10px #000c }
    .label-title .piece-label { font-size:52px; font-weight:780 }
    .label-spec .piece-label { font-size:30px; padding:6px 16px; border-left:5px solid var(--label-accent,#7cc6ff); background:#0a0f16b8; text-shadow:none; border-radius:0 8px 8px 0 }
    .label-badge .piece-label { font-size:28px; padding:6px 18px; border-radius:999px; color:#0b1118; background:var(--label-accent,#ffd166); text-shadow:none }
    .label-note .piece-label { font-size:24px; font-weight:560; color:#d5dde6; padding:4px 12px; background:#0a0f1699; border-radius:6px; text-shadow:none }
  `;

  // Hook into the shot core at load time (the engine reads style hooks before the topic builds): frame() draws the
  // active world after DOM objects update; `dip` dims through black across a cut.
  globalThis.vcShotStyle = {labelStyles: ['title', 'spec', 'badge', 'note'], frame: args => globalThis.vcWorldActive?.render(args),
    stateArtwork: (shot,entity,compiled)=>globalThis.vcWorldActive?.stateArtwork(shot,entity,compiled),
    plannedArtwork: (shot,id)=>globalThis.vcWorldActive?.plannedArtwork(shot,id),
    setup: stg => { const o = document.createElement('div'); o.className = 'vcw-dim'; stg.append(o); return {dim: o}; },
    transitions: {dip: {defaults: {lead: .35, tail: .35}, needsSymbol: false, render: ({tr, k, overlays}) => { if (overlays?.dim) overlays.dim.style.opacity = tr ? String((k * .96).toFixed(3)) : '0'; }}}};
  globalThis.vcWorld = {create, film, cam, mechanism, physics, geo, assets, env, mat, part, construct, fx, noise, PLANET, css, D2R, clamp, lerp, smooth,
    get THREE() { return globalThis.THREE ?? null; }, version: 'rc21.1'};
})();
