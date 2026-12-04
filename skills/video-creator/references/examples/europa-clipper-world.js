// RC.21 Cinematic World demonstration: "Why did NASA's Europa Clipper come back to Earth?"
// One physical world, one spacecraft built once from NASA's published dimensions, filmed from real viewpoints.
// Sets: near-Earth space (km, true Earth radius, sunlight from the actual subsolar point at closest approach),
// the heliocentric route (AU, schematic circular orbits), the Earth-frame / Sun-frame flyby model (km, illustrative
// approach speed), the Jupiter system (km) and Europa's interior (km, layer thicknesses are published estimates).
(() => {
  const W = globalThis.vcWorld, {part, mat, fx, cam, physics: PH, D2R} = W;

  // ---------------------------------------------------------------- reference-backed subject (metres)
  // Sources: JPL Europa Clipper press kit and quick facts; NASA "Meet Europa Clipper" (retrieved 2026-12-04).
  const REF = {
    span: 30.5, arrayLength: 14.2, arrayHeight: 4.1, panelsPerArray: 5, hga: 3.0, propulsion: {length: 3.0, diameter: 1.5},
    bus: {width: 3.0, height: 4.7, depth: 4.0}, magBoom: 8.5, radarPole: 17.6, vhfPerArray: 4,
    references: [
      {title: 'JPL press kit: Europa Clipper spacecraft', url: 'https://jpl.nasa.gov/press-kits/europa-clipper/mission/spacecraft', facts: '30.5 m arrays tip to tip; 3 m HGA; 8.5 m magnetometer boom; radar antennas extend from the arrays'},
      {title: 'JPL quick facts', url: 'https://www.jpl.nasa.gov/press-kits/europa-clipper/quick-facts/', facts: 'bus 3 x 4.7 x 4 m; arrays 14.2 x 4.1 m each; radar pairs span 17.6 m'},
      {title: 'NASA: propulsion module', url: 'https://europa.nasa.gov/spacecraft', facts: 'aluminium cylinder 3 m long, 1.5 m wide'},
      {title: 'NASA: boom and radar deployment', url: 'https://www.nasa.gov/?p=758317', facts: 'four HF antennas form two 17.6 m poles crosswise to the arrays; eight rectangular VHF antennas'},
    ],
    approximations: 'Panel count per wing (5), VHF antenna placement, vault and radiator layout, and blanket colours are approximated from public artist concepts; dimensions above are published values.',
  };
  function buildClipper() {
    const g = part.group(), foil = mat.mli('silver'), gold = mat.mli('gold'), black = mat.mli('black'), white = mat.paint('#eceae4', {rough: .5}), alu = mat.aluminum(), cells = mat.solar({cells: [8, 6]}), back = mat.paint('#d8dadc', {rough: .7});
    // Local frame: +Z forward (HGA boresight; array cells face +Z), +Y up (magnetometer boom), +X along the left wing.
    const L = REF.propulsion.length, R = REF.propulsion.diameter / 2;
    g.add(part.cyl(R, R, L, foil, [0, 0, 0], [90, 0, 0], 40));                              // propulsion module (axis along Z)
    g.add(part.boxFaces(REF.bus.width * .74, 1.5, 1.6, [gold, gold, white, gold, gold, black], [0, 0, L / 2 + .55]));   // electronics vault deck
    g.add(part.box(.06, 1.3, 1.4, white, [REF.bus.width * .37 + .03, 0, L / 2 + .55]));       // radiator panels
    g.add(part.box(.06, 1.3, 1.4, white, [-REF.bus.width * .37 - .03, 0, L / 2 + .55]));
    g.add(part.cyl(.18, .28, .5, alu, [0, 0, L / 2 + 1.55], [90, 0, 0], 20));                // HGA mast
    const hga = part.dish(REF.hga, .42, white, [0, 0, L / 2 + 1.8], [90, 0, 0], 64); g.add(hga); // 3 m high-gain antenna, opening +Z
    g.add(part.cyl(.06, .06, .9, alu, [0, 0, L / 2 + 2.25], [90, 0, 0], 10));                // feed support
    g.add(part.cyl(.13, .02, .22, alu, [0, 0, L / 2 + 2.68], [90, 0, 0], 12));               // feed
    g.add(part.cyl(R * 1.02, R * .8, .45, black, [0, 0, -L / 2 - .2], [90, 0, 0], 32));        // aft structure
    for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * Math.PI; g.add(part.lathe([[0, 0], [.09, 0], [.05, .14], [.11, .34]], mat.metal('#8a8f95', .3), [Math.cos(a) * .55, Math.sin(a) * .55, -L / 2 - .45], [-90, 0, 0], 16)); }
    // Solar arrays: 14.2 m x 4.1 m per wing, five panels, roots 1.05 m from the centreline (30.5 m tip to tip).
    const root = (REF.span - 2 * REF.arrayLength) / 2, pw = (REF.arrayLength - .4) / REF.panelsPerArray;
    for (const side of [1, -1]) {
      const wing = part.group();
      g.add(part.rod([side * R, 0, 0], [side * (root + .1), 0, 0], .07, alu));
      for (let i = 0; i < REF.panelsPerArray; i++) {
        const x = side * (root + .2 + i * pw + pw / 2);
        wing.add(part.boxFaces(pw - .08, REF.arrayHeight, .06, [back, back, back, back, cells, back], [x, 0, 0]));
      }
      wing.add(part.box(REF.arrayLength, .08, .1, alu, [side * (root + REF.arrayLength / 2), REF.arrayHeight / 2 + .04, 0]));
      wing.add(part.box(REF.arrayLength, .08, .1, alu, [side * (root + REF.arrayLength / 2), -REF.arrayHeight / 2 - .04, 0]));
      // REASON radar: an HF pole crosswise to each wing (17.6 m), and four VHF panel antennas per wing
      const px = side * (root + REF.arrayLength * .55);
      wing.add(part.rod([px, -REF.radarPole / 2, -.12], [px, REF.radarPole / 2, -.12], .035, mat.paint('#cfd2d6')));
      for (let k = 0; k < REF.vhfPerArray; k++) { const vx = side * (root + 1.6 + k * 3.1); wing.add(part.box(2.4, .32, .05, mat.paint('#e6e2d8'), [vx, (k % 2 ? 1 : -1) * (REF.arrayHeight / 2 + .35), -.12])); }
      g.add(wing);
    }
    // Magnetometer boom: 8.5 m along +Y with three sensors.
    g.add(part.rod([0, R * .9, .2], [0, R + REF.magBoom, .2], .045, mat.paint('#d4d0c8')));
    for (const f of [.45, .72, 1]) g.add(part.cyl(.09, .09, .22, mat.paint('#3a3a3a'), [0, R + REF.magBoom * f, .2], [0, 0, 0], 12));
    // Two forward-facing instrument housings on the vault deck (illustrative).
    g.add(part.box(.4, .3, .5, black, [.7, .6, L / 2 + 1.35])); g.add(part.cyl(.12, .12, .3, black, [-.7, .55, L / 2 + 1.45], [90, 0, 0], 16));
    return g;
  }

  // ---------------------------------------------------------------- geometry facts used by several sets
  // Closest approach 3:14 p.m. EST (20:14 UTC) on 3 Dec 2026, 3,228 km altitude, over the Atlantic west of Africa (NASA).
  const ALT = 3228, RE = W.PLANET.earth.radius, RP = RE + ALT;
  const dir = (lat, lon) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.sin(lat * D2R), -Math.cos(lat * D2R) * Math.sin(lon * D2R)];
  // Subsolar point at 20:14 UTC on 3 Dec: declination about -22.2°, longitude about -121° (solar ephemeris approximation).
  const SUB = dir(-22.2, -121), SUN_DIR = SUB.map(v => -v);
  const PERI = dir(2, 5);                       // sub-spacecraft point near closest approach (approximate)
  // Flyby model (illustrative approach speed; the true v-infinity is not published here). Trailing-side pass.
  const VINF = 9, VE = 29.78, FLY = PH.flyby({rp: RP, vInf: VINF, inDir: Math.PI / 2, sense: -1});
  const sunIn = [VE + FLY.vInVec[0], FLY.vInVec[1]], sunOut = [VE + FLY.vOutVec[0], FLY.vOutVec[1]];
  const SPEED_IN = Math.hypot(...sunIn), SPEED_OUT = Math.hypot(...sunOut);

  globalThis.worldTopic = {
    presentation: {mode: 'full-bleed', captions: {position: 'lower', emphasis: 'word'}},
    shots: [
      {id: 'arrival', scene: 'arrival', phrases: [0, 0], accent: '#ffd166'},
      {id: 'scale', scene: 'scale', phrases: [1, 1], accent: '#ffd166'},
      {id: 'why', scene: 'why', phrases: [2, 2], accent: '#7cc6ff', transition: {type: 'dip'}},
      {id: 'route', scene: 'route', phrases: [3, 3], accent: '#ff8f6b', transition: {type: 'dip'}},
      {id: 'pass', scene: 'pass', phrases: [4, 4], accent: '#ffd166', transition: {type: 'dip'}},
      {id: 'earthframe', scene: 'earthframe', phrases: [5, 5], accent: '#7cc6ff'},
      {id: 'sunframe', scene: 'sunframe', phrases: [6, 8], accent: '#ffd166', transition: {type: 'dip'}},
      {id: 'jupiter', scene: 'jupiter', phrases: [9, 9], accent: '#e8b07a', transition: {type: 'dip'}},
      {id: 'europa', scene: 'europa', phrases: [10, 10], accent: '#9fd3ff'},
      {id: 'interior', scene: 'interior', start: {phrase: 10, offset: 3.1}, accent: '#9fd3ff', transition: {type: 'dip'}},
      {id: 'payoff', scene: 'payoff', start: {phrase: 11, offset: -.3}, phrases: [11, 11], accent: '#ffd166'},
    ],
    css: W.css,
    symbols: () => '',
    build(ctx) {
      const world = W.create(ctx), T = W.THREE, ph = ctx.phrases, S = id => ctx.shot(id);
      const at = (i, f = 0) => ph[i].start + (ph[i].end - ph[i].start) * f;        // a moment inside spoken phrase i
      const span = (id, t) => W.clamp((t - S(id).start) / (S(id).end - S(id).start));
      world.subject('clipper', buildClipper, {units: 'm', dimensions: REF, references: REF.references, approximations: REF.approximations});

      // ---------- near-Earth space: true scale (km), sun from the real subsolar point; the spacecraft rides the same
      // flyby hyperbola as the mechanism, embedded in 3D with periapsis over the evening Atlantic (incoming from the day side).
      const near = world.set('near-earth', {units: 'km', env: W.env.space({sunDir: SUN_DIR, intensity: 3.6, fill: .05, starCount: 5000})});
      near.add('earth', W.assets.earth({size: 4096}), {update: (t, o) => { const c = o.getObjectByName('clouds'); if (c) c.rotation.y = t * .0012; }});
      const sunD = 1.5e6, sunObj = W.assets.sun({radius: sunD * Math.tan(.2665 * D2R), glow: 14}); near.add('sun', sunObj, {pos: SUB.map(v => v * sunD)});
      const e1 = new T.Vector3(...PERI).normalize(), sv = new T.Vector3(...SUB), e2 = sv.clone().sub(e1.clone().multiplyScalar(sv.dot(e1))).normalize();
      const P0 = FLY.periapsis, R0a = Math.atan2(P0[1], P0[0]);     // rotate the model plane so its periapsis lies on e1
      const embed = xy => { const r = PH.v2.rot(xy, -R0a); return e1.clone().multiplyScalar(r[0]).add(e2.clone().multiplyScalar(r[1])); };   // +: incoming from the day side (checked: dot with the Sun direction 0.89)
      const tauNear = t => t < S('pass').start ? -5400 + 900 * (t / S('pass').start) : t < S('payoff').start ? -240 + 480 * span('pass', t) : 5400 + 2400 * span('payoff', t);
      const craftW = t => embed(FLY.state(tauNear(t)).pos), velW = t => embed(FLY.state(tauNear(t)).vel).normalize();
      // attitude: cells (+Z) to the Sun, boom (+Y) roughly along the velocity
      const attQ = t => { const z = sv.clone().normalize(), y0 = velW(t), y = y0.sub(z.clone().multiplyScalar(y0.dot(z))).normalize(), x = new T.Vector3().crossVectors(y, z);
        return new T.Euler().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z)); };
      near.place('clipper', {scale: .001, pos: t => craftW(t).toArray(), rot: t => { const e = attQ(t); return [e.x / D2R, e.y / D2R, e.z / D2R]; }});
      // camera helpers in km around the spacecraft (radius ~0.0153 km)
      const rc = .0153, nadir = t => craftW(t).clone().normalize().negate();
      const camLook = (t, back, side, up, aim = 0) => { const c = craftW(t), n = nadir(t), v = velW(t), sd = new T.Vector3().crossVectors(v, n).normalize();
        const pos = c.clone().add(v.clone().multiplyScalar(-back * rc)).add(sd.multiplyScalar(side * rc)).add(n.clone().multiplyScalar(-up * rc));
        return {pos, target: c.clone().add(n.clone().multiplyScalar(aim * rc)), up: n.clone().negate()}; };
      // ---------- heliocentric route (1 unit = 1 AU; circular orbits; planet positions from mean longitudes)
      const sol = world.set('solar', {units: 'AU', env: W.env.space({sunDir: [0, -1, 0], intensity: 1.2, fill: .25, starCount: 3500})});
      sol.add('sun', W.assets.sun({radius: .06, glow: 9}));
      for (const [b, c] of [['earth', '#6fb7ff'], ['mars', '#ff8f6b'], ['jupiter', '#e8b07a']]) sol.add('orbit-' + b, fx.ring(PH.AU[b], {tube: .004 * PH.AU[b], color: c, opacity: .55}));
      const pos = (body, date) => { const l = PH.longitude(body, date) * D2R, r = PH.AU[body]; return [r * Math.cos(l), 0, -r * Math.sin(l)]; };
      const E24 = pos('earth', '2024-10-14'), M25 = pos('mars', '2025-03-01'), E26 = pos('earth', '2026-12-03'), J30 = pos('jupiter', '2030-04-11');
      // schematic route: prograde polar interpolation between the four events (not the flown trajectory)
      const polar = p => [Math.hypot(p[0], p[2]), Math.atan2(-p[2], p[0])];
      const legs = [[E24, M25, 0], [M25, E26, 1], [E26, J30, 2]], route = [];
      for (const [a, b, extra] of legs) {
        // prograde sweep (no extra revolutions); leg 1 Earth->Mars 109°, leg 2 Mars->Earth ~300°, leg 3 Earth->Jupiter ~162°
        const [ra, ta] = polar(a), [rb, tb0] = polar(b); let tb = tb0; while (tb <= ta) tb += 2 * Math.PI;
        for (let i = 0; i <= 90; i++) { const u = i / 90, th = W.lerp(ta, tb, u), r = W.lerp(ra, rb, u) + (extra === 1 ? .35 * Math.sin(Math.PI * u) : 0) + (extra === 2 ? .9 * Math.sin(Math.PI * u) : 0);
          route.push([r * Math.cos(th), 0, -r * Math.sin(th)]); }
      }
      const path = fx.path(route, {radius: .016, color: '#ffd166'}); sol.add('route', path, {update: t => path.userData.reveal(t < S('jupiter').start ? W.smooth(span('route', t) * 1.15) * (2 / 3) : 2 / 3 + W.smooth(span('jupiter', t) * 1.2) / 3)});
      sol.add('route-craft', fx.marker('#ffffff', 14), {pos: t => { const u = t < S('jupiter').start ? W.smooth(span('route', t) * 1.15) * (2 / 3) : 2 / 3 + W.smooth(span('jupiter', t) * 1.2) / 3; return path.userData.curve.getPointAt(Math.min(1, u)).toArray(); }});
      const mk = {};
      for (const [id, p, c] of [['m-earth24', E24, '#6fb7ff'], ['m-mars', M25, '#ff8f6b'], ['m-earth26', E26, '#6fb7ff'], ['m-jupiter', J30, '#e8b07a']]) { mk[id] = fx.marker(c, 20); sol.add(id, mk[id], {pos: p}); }

      // ---------- flyby model in Earth's frame and the Sun's frame (km, illustrative v-infinity)
      const fly = world.set('flyby', {units: 'km', env: W.env.space({sunDir: [0, -.35, -1], intensity: 3, fill: .08, starCount: 2500})});
      fly.add('fearth', W.assets.earth({size: 2048}), {rot: [90, 0, 0]});
      const H = 3600 * 2.4;                                     // ±2.4 hours of the encounter shown
      const tauOf = (id, t) => (span(id, t) * 2 - 1) * H;
      const M = world.mechanism({
        vars: {
          tau: {kind: 'driver', fn: s => s.t < S('sunframe').start ? tauOf('earthframe', s.t) : tauOf('sunframe', Math.min(s.t, at(7, .55)))},
          state: {kind: 'model', fn: s => FLY.state(s.tau)},                          // hyperbolic Kepler motion
          rel: {kind: 'derived', fn: s => s.state.vel},                               // velocity relative to Earth
          vEarth: {kind: 'model', fn: () => [VE, 0]},                                 // Earth's orbital velocity
          earthPos: {kind: 'derived', fn: s => s.t < S('sunframe').start ? [0, 0] : [s.vEarth[0] * s.tau * .05, 0]},  // Sun frame: Earth moves (scaled 1:20 so the path stays on screen)
          craft: {kind: 'derived', fn: s => [s.state.pos[0] + s.earthPos[0], s.state.pos[1]]},
          sun: {kind: 'derived', fn: s => [s.vEarth[0] + s.rel[0], s.vEarth[1] + s.rel[1]]},  // velocity relative to the Sun
          speedSun: {kind: 'derived', fn: s => Math.hypot(...s.sun)},
        },
        visual: ['craft', 'rel', 'sun', 'earthPos'],
      });
      const XZ = ([x, y], h = 0) => [x, h, -y];                // model plane (x, y) -> world (x, 0, -y): overhead view
      const hyper = []; for (let i = -60; i <= 60; i++) hyper.push(XZ(FLY.state(i / 60 * H).pos));
      const hpath = fx.path(hyper, {radius: 260, color: '#7cc6ff'}); fly.add('hyperbola', hpath, {visible: t => t < S('sunframe').start, update: t => hpath.userData.reveal(span('earthframe', t) * 1.02)});
      fly.place('clipper', {id: 'fclipper', scale: 160, pos: t => XZ(M.at(t).craft, 400), rot: t => { const v = M.at(t).rel; return [0, Math.atan2(v[0], -v[1]) / D2R * 0 + 90 - Math.atan2(v[1], v[0]) / D2R, 0]; }});
      const arrowRel = fx.arrow({color: '#7cc6ff', radius: 230, head: 3.4}); fly.add('a-rel', arrowRel, {update: t => { const s = M.at(t); arrowRel.userData.set(XZ(s.craft, 800), XZ(s.rel.map(v => v * 1300)), 230); }, visible: t => t < S('sunframe').start});
      // asymptote reference arrows: same length in and out (Earth frame)
      const aIn = fx.arrow({color: '#9fb4c8', radius: 170, head: 3.6, opacity: .9}), aOut = fx.arrow({color: '#7cc6ff', radius: 170, head: 3.6});
      const inBase = FLY.state(-H * .55).pos, outBase = FLY.state(H * .55).pos;     // asymptote speeds drawn where the path leaves the frame
      fly.add('a-in', aIn, {update: () => aIn.userData.set(XZ(v2sub(inBase, FLY.vInVec.map(v => v * 1300)), 600), XZ(FLY.vInVec.map(v => v * 1300)), 170), visible: t => t > at(5, .15) && t < S('sunframe').start});
      fly.add('a-out', aOut, {update: () => aOut.userData.set(XZ(outBase, 600), XZ(FLY.vOutVec.map(v => v * 1300)), 170), visible: t => t > at(5, .55) && t < S('sunframe').start});
      function v2sub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
      // Sun frame: Earth's own velocity, then the vector sum (tail-to-tip) drawn from the same model values
      fly.add('fearth-move', new T.Group(), {update: t => { const e = fly.get('fearth'); const s = M.at(t); e.position.set(...XZ(s.earthPos)); }});
      const K = 1000, O = [-26000, 0];                            // vector diagram origin (model plane) and scale km per km/s
      const vE = fx.arrow({color: '#ffd166', radius: 260, head: 3.2}), vIn = fx.arrow({color: '#9fb4c8', radius: 200, head: 3.4, opacity: .85}), vOut = fx.arrow({color: '#7cc6ff', radius: 230, head: 3.4});
      const sIn = fx.arrow({color: '#c9d3dd', radius: 150, head: 3.6, opacity: .7}), sOut = fx.arrow({color: '#9cff8a', radius: 260, head: 3.2});
      const tipE = [O[0] + VE * K, O[1] + 34000];
      const o = [O[0], O[1] + 34000];
      fly.add('v-earth', vE, {update: () => vE.userData.set(XZ(o, 900), XZ([VE * K, 0]), 260), visible: t => t > at(6, .3)});
      fly.add('v-in', vIn, {update: () => vIn.userData.set(XZ(tipE, 900), XZ(FLY.vInVec.map(v => v * K)), 200), visible: t => t > at(7, .05)});
      fly.add('v-out', vOut, {update: () => vOut.userData.set(XZ(tipE, 950), XZ(FLY.vOutVec.map(v => v * K)), 230), visible: t => t > at(7, .3)});
      fly.add('s-in', sIn, {update: () => sIn.userData.set(XZ(o, 860), XZ(sunIn.map(v => v * K)), 150), visible: t => t > at(7, .15)});
      fly.add('s-out', sOut, {update: () => sOut.userData.set(XZ(o, 980), XZ(sunOut.map(v => v * K)), 260), visible: t => t > at(7, .45)});

      // ---------- Jupiter system (km): Europa at its true orbital distance, Jupiter at true size
      const EURd = new T.Vector3(.82, .03, .57).normalize(), EUR = EURd.clone().multiplyScalar(671100), side = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), EURd).normalize();
      const jov = world.set('jovian', {units: 'km', env: W.env.space({sunDir: EURd.clone().multiplyScalar(-1).add(side.clone().multiplyScalar(-.55)).add(new T.Vector3(0, -.12, 0)).normalize().toArray(), intensity: 2.6, fill: .03, starCount: 4500})});
      jov.add('jupiter', W.assets.jupiter(), {rot: t => [3, 40 + t * .25, 0]});
      jov.add('europa', W.assets.europa(), {pos: EUR.toArray(), rot: [0, 210, 0]});
      const jc = t => EUR.clone().add(EURd.clone().multiplyScalar(5200 - 1500 * span('europa', t))).add(side.clone().multiplyScalar(1700)).add(new T.Vector3(0, 900, 0));
      jov.place('clipper', {id: 'jclipper', scale: .001, pos: t => jc(t).toArray(), rot: [0, -60, 0]});
      // ---------- Europa's interior (km): cutaway with published layer estimates
      const inn = world.set('interior', {units: 'km', env: W.env.space({sunDir: [-1, -.3, -.6], intensity: 3, fill: .18, starCount: 2500})});
      const R0 = W.PLANET.europa.radius;
      inn.add('cut', W.assets.cutaway({wedge: 90, rotate: -20, layers: [
        {radius: R0, color: '#e7e1d4', surface: new T.MeshStandardMaterial({map: W.assets.europa().material.map, roughness: .85, side: T.DoubleSide})},
        {radius: R0 - 25, color: '#2f6fb1'},          // liquid-water ocean beneath an ice shell of ~15–25 km (estimate)
        {radius: R0 - 125, color: '#8a6b4f'},         // rocky interior (ocean ~60–150 km deep, estimate)
        {radius: 600, color: '#8d8f93'},              // metallic core (inferred; size uncertain)
      ]}), {rot: [0, 0, 0]});

      // ---------- shots: what each camera films
      // Earth behind the spacecraft: camera on the far side (sunward on approach), aiming past the craft at Earth.
      const behind = (t, back, up, side, aim) => { const c = craftW(t), toE = c.clone().negate().normalize(), u0 = new T.Vector3(0, 1, 0), sd = new T.Vector3().crossVectors(toE, u0).normalize(), u = new T.Vector3().crossVectors(sd, toE).normalize();
        return {pos: c.clone().add(toE.clone().multiplyScalar(-back * rc)).add(u.clone().multiplyScalar(up * rc)).add(sd.multiplyScalar(side * rc)), target: c.clone().add(toE.clone().multiplyScalar(aim * rc)), up: u}; };
      world.view('arrival', {set: 'near-earth', shadowSubject: 'clipper', exposure: 1.0, camera: t => { const p = W.smooth(span('arrival', t)); return {...behind(t, 8 - 2.5 * p, 2.6 - .6 * p, .9 - 1.4 * p, 24), fov: 40}; }});
      world.view('scale', {set: 'near-earth', shadowSubject: 'clipper', exposure: 1.0, camera: t => { const p = W.smooth(span('scale', t)), c = craftW(t), z = sv.clone().normalize(), a = (-55 + 80 * p) * D2R;
        const y = velW(t), x = new T.Vector3().crossVectors(y, z), dir = z.clone().multiplyScalar(Math.cos(a)).add(x.multiplyScalar(Math.sin(a))).add(y.clone().multiplyScalar(.35)).normalize();
        return {pos: c.clone().add(dir.multiplyScalar(2.6 * rc)), target: c.clone(), fov: 42, up: y.clone()}; }});
      world.view('why', {set: 'near-earth', exposure: 1.05, camera: t => { const p = span('why', t), c = craftW(t), toE = c.clone().negate().normalize(), s0 = new T.Vector3().crossVectors(toE, new T.Vector3(0, 1, 0)).normalize();
        const pos = c.clone().add(toE.clone().multiplyScalar(-(14 + 40 * p) * rc)).add(s0.multiplyScalar(4 * rc)).add(new T.Vector3(0, (3 + 6 * p) * rc, 0));
        return {pos, target: c.clone().add(toE.clone().multiplyScalar(60 * rc)), fov: 38, up: new T.Vector3(0, 1, 0)}; }});
      world.view('pass', {set: 'near-earth', shadowSubject: 'clipper', exposure: 1.0, starExposure: .3, camera: cam.orbit({subject: 'clipper', size: ['medium-wide', 'medium'], az: [112, 128], el: [33, 37], fov: 40, around: 'world', offset: [0, -.05]})});
      world.view('payoff', {set: 'near-earth', shadowSubject: 'clipper', exposure: 1.0, camera: t => { const p = W.smooth(span('payoff', t)); return {...behind(t, 6 + 6 * p, 2 + .5 * p, -1.2, 30), fov: 40}; }});
      world.view('route', {set: 'solar', exposure: 1.2, starExposure: .5, camera: cam.path({fov: 36, pos: p => [.15, 8.6 + p * 1.4, 2.6 + p * .5], target: () => [.15, 0, .1]})});
      world.view('earthframe', {set: 'flyby', exposure: 1.15, starExposure: .45, camera: cam.path({fov: 36, pos: () => [-4500, 176000, -1500], target: () => [-4500, 0, -1500], up: [0, 0, -1]})});
      world.view('sunframe', {set: 'flyby', exposure: 1.15, starExposure: .45, hide: ['a-in', 'a-out', 'hyperbola'], camera: cam.path({fov: 36, pos: () => [0, 182000, -12000], target: () => [0, 0, -12000], up: [0, 0, -1]})});
      world.view('jupiter', {set: 'solar', exposure: 1.2, starExposure: .5, camera: cam.path({fov: 36, pos: p => [-.6, W.lerp(10, 26, W.smooth(p)), W.lerp(3, 6, W.smooth(p))], target: p => [W.lerp(.15, -1.2, W.smooth(p)), 0, W.lerp(.1, -.8, W.smooth(p))]})});
      world.view('europa', {set: 'jovian', shadowSubject: 'jclipper', exposure: 1.15, camera: t => { const c = jc(t), toE = EUR.clone().sub(c).normalize(), u = new T.Vector3(0, 1, 0), sd = new T.Vector3().crossVectors(toE, u).normalize();
        const p = W.smooth(span('europa', t)); return {pos: c.clone().add(toE.clone().multiplyScalar(-(7 - 2 * p) * .0153)).add(new T.Vector3(0, 1.8 * .0153, 0)).add(sd.multiplyScalar(-1.2 * .0153)), target: c.clone().add(toE.clone().multiplyScalar(60 * .0153)).add(sd.clone().multiplyScalar(14 * .0153)), fov: 44, up: u}; }});
      world.view('interior', {set: 'interior', exposure: 1.1, camera: cam.orbit({subject: 'cut', size: ['medium-wide', 'medium'], az: [-80, -55], el: [18, 12], fov: 34, around: 'world', offset: [0, .12]})});
      world.view('payoff', {set: 'near-earth', shadowSubject: 'clipper', exposure: 1.0, camera: t => { const p = W.smooth(span('payoff', t)); return {...behind(t, 6 + 6 * p, 2 + .5 * p, -1.2, 30), fov: 40}; }});
      world.view('route', {set: 'solar', camera: cam.path({fov: 36, pos: p => [0, 4.2 + p * 1.2, 2.2 + p * .6], target: () => [0, 0, -.2]}), exposure: 1.2, starExposure: .55});
      world.view('earthframe', {set: 'flyby', camera: cam.path({fov: 36, pos: () => [-6000, 108000, 3000], target: () => [-6000, 0, 3000], up: [0, 0, -1]}), exposure: 1.15, starExposure: .5});
      world.view('sunframe', {set: 'flyby', camera: cam.path({fov: 36, pos: () => [-8000, 118000, -8000], target: () => [-8000, 0, -8000], up: [0, 0, -1]}), exposure: 1.15, starExposure: .5, hide: ['a-in', 'a-out', 'hyperbola']});
      world.view('jupiter', {set: 'jovian', camera: cam.track({subject: 'jclipper', offset: [-18, 6, -46], look: [40, -4, 260], fov: 46}), shadowSubject: 'jclipper', exposure: 1.2});
      world.view('europa', {set: 'interior', camera: cam.orbit({subject: 'cut', size: ['medium-wide', 'medium'], az: [30, 8], el: [16, 10], fov: 34, around: 'world', offset: [0, .1]}), exposure: 1.1});

      const ph2 = (i, f) => at(i, f);
      return W.film(world, {
        labels: {
          'l-span': {view: 'scale', text: '30.5 m tip to tip', style: 'badge', x: 50, y: 14, w: 46, on: ph2(1, .2)},
          'l-hga': {view: 'scale', text: '3 m high-gain antenna', style: 'note', x: 50, y: 20, w: 50, on: ph2(1, .55)},
          'l-route': {view: 'route', text: 'Schematic route · not the flown path', style: 'note', x: 50, y: 7, w: 70, on: S('route').start + .2},
          'l-e24': {view: 'route', text: 'Launch · Oct 2024', style: 'note', anchor: {at: 'm-earth24', offset: [0, 2.6]}, on: ph2(3, 0)},
          'l-mars': {view: 'route', text: 'Mars · Mar 2025', style: 'note', anchor: {at: 'm-mars', offset: [0, -2.6]}, on: ph2(3, .25)},
          'l-e26': {view: 'route', text: 'Earth · Dec 2026', style: 'note', anchor: {at: 'm-earth26', offset: [0, -2.6]}, on: ph2(3, .7)},
          'l-jup': {view: 'jupiter', text: 'Jupiter · arrival April 2030', style: 'spec', accent: '#e8b07a', anchor: {at: 'jupiter', offset: [0, -2.8]}, on: ph2(9, .45)},
          'l-alt': {view: 'pass', text: '3,228 km above the Atlantic · 3 Dec 2026', style: 'spec', x: 50, y: 9, w: 82, on: ph2(4, .3)},
          'l-ef': {view: 'earthframe', text: 'Seen from Earth', style: 'title', x: 50, y: 8, w: 70, on: S('earthframe').start + .2},
          'l-same': {view: 'earthframe', text: `${VINF} km/s in · ${VINF} km/s out · turned ${FLY.deltaDeg.toFixed(0)}°`, style: 'spec', x: 50, y: 14.5, w: 86, on: ph2(5, .6)},
          'l-big': {view: 'earthframe', text: 'spacecraft enlarged', style: 'note', anchor: {at: 'fclipper', offset: [0, 4]}, on: S('earthframe').start + .4},
          'l-sf': {view: 'sunframe', text: 'Seen from the Sun', style: 'title', x: 50, y: 8, w: 70, on: S('sunframe').start + .2},
          'l-ve': {view: 'sunframe', text: "Earth's orbit 29.8 km/s", style: 'note', anchor: {at: () => XZ([o[0] + VE * K * .5, o[1]], 1000), offset: [0, -2.4]}, on: ph2(6, .35)},
          'l-in': {view: 'sunframe', text: `before ${SPEED_IN.toFixed(1)} km/s`, style: 'note', anchor: {at: () => XZ([o[0] + sunIn[0] * K, o[1] + sunIn[1] * K], 1000), offset: [-2, -2.4]}, on: ph2(7, .2)},
          'l-out': {view: 'sunframe', text: `after ${SPEED_OUT.toFixed(1)} km/s`, style: 'badge', accent: '#9cff8a', anchor: {at: () => XZ([o[0] + sunOut[0] * K, o[1] + sunOut[1] * K], 1000), offset: [-6, 2.6]}, on: ph2(7, .5)},
          'l-model': {view: 'sunframe', text: 'Illustrative model · approach speed assumed', style: 'note', x: 50, y: 66, w: 80, on: ph2(7, .55)},
          'l-noprop': {view: 'sunframe', text: 'The boost comes from gravity, not propellant', style: 'spec', x: 50, y: 71, w: 88, on: ph2(8, .1)},
          'l-2030': {view: 'europa', text: 'Europa · Jupiter system', style: 'spec', x: 50, y: 9, w: 66, on: S('europa').start + .3},
          'l-ice': {view: 'interior', text: 'Ice shell ~15–25 km', style: 'note', x: 50, y: 9, w: 56, on: S('interior').start + .2},
          'l-ocean': {view: 'interior', text: 'Ocean ~60–150 km deep (estimate)', style: 'spec', accent: '#2f6fb1', x: 50, y: 14.5, w: 82, on: S('interior').start + .6},
          'l-rock': {view: 'interior', text: 'Rock · metal core (inferred)', style: 'note', x: 50, y: 20, w: 60, on: S('interior').start + 1.1},
        },
        keyframes: [['arrival', at(0, .5)], ['scale', at(1, .6)], ['route', at(3, .8)], ['pass', at(4, .5)], ['earthframe', at(5, .7)], ['sunframe', at(7, .8)], ['jupiter', at(9, .6)], ['europa', at(10, .2)], ['interior', at(10, .8)]],
      });
    },
  };
})();
