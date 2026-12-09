// RC.21 Cinematic World, Node-only checks: physics, geography, API card, registry and hybrid routing.
// Physics and geography are checked against independent closed-form values; nothing here judges pictures.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const S = fileURLToPath(new URL('..', import.meta.url));
let passed = 0; const ok = (name, fn) => { fn(); passed++; console.log('PASS ' + name); };
const g = {console, Math, JSON, Date, Object, Array, Number, String, Error, Map, Set, Float32Array, Uint8Array, Uint8ClampedArray, Symbol, Proxy, Reflect, WeakMap, Promise};
g.globalThis = g; vm.createContext(g);
vm.runInContext(await readFile(join(S, 'styles/cinematic-world/kit.js'), 'utf8'), g);
const W = g.vcWorld, PH = W.physics, close = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);

ok('kit loads without three.js and registers the shot style', () => { assert.equal(typeof W.create, 'function'); assert.equal(typeof g.vcShotStyle.frame, 'function'); assert.equal(W.THREE, null); });
ok('hyperbolic flyby: eccentricity and turn angle match closed form', () => {
  const mu = PH.MU.earth, rp = 9599, vInf = 9, f = PH.flyby({mu, rp, vInf, inDir: 0, sense: 1});
  const e = 1 + rp * vInf * vInf / mu; close(f.e, e, 1e-9, 'e'); close(f.delta, 2 * Math.asin(1 / e), 1e-9, 'delta');
  close(f.periapsisSpeed, Math.sqrt(vInf * vInf + 2 * mu / rp), 1e-6, 'vis-viva at periapsis');
});
ok('flyby conserves speed relative to the planet (gravity turns, it does not add speed in that frame)', () => {
  const f = PH.flyby({mu: PH.MU.earth, rp: 9599, vInf: 9, inDir: 0, sense: 1});
  close(Math.hypot(...f.vInVec), Math.hypot(...f.vOutVec), 1e-9, '|vIn| = |vOut|');
  const far = f.state(3600 * 40), near = f.state(0);
  close(Math.hypot(...near.pos), 9599, 1e-3, 'periapsis distance'); assert.ok(Math.hypot(...far.vel) < 9.3 && Math.hypot(...far.vel) > 9, 'asymptotic speed');
});
ok('flyby refuses a vector where it expects an angle', () => assert.throws(() => PH.flyby({rp: 9599, vInf: 9, inDir: [1, 0, 0]}), /angle in radians/));
ok('subsolar point: June solstice and a December date', () => {
  const j = W.geo.subsolar('2026-06-21T12:00:00Z'); close(j.lat, 23.44, .05, 'solstice latitude'); close(j.lon, 0, 1, 'noon UTC longitude');
  const d = W.geo.subsolar('2026-12-03T20:14:00Z'); close(d.lat, -22.2, .2, 'Dec 3 latitude'); close(d.lon, -126, 1, 'Dec 3 longitude');
});
ok('boiling point falls with pressure', () => { close(W.physics.water.boilingPointC(101.325), 100, .6, 'sea level'); assert.ok(W.physics.water.boilingPointC(70) < 92); assert.ok(W.physics.water.boilingPointC(200) > 115); });

const card = spawnSync(process.execPath, [join(S, 'native-api.mjs'), 'cinematic-world', '--check', join(S, 'tests/fixtures/world-mini.js')], {encoding: 'utf8'});
ok('native API card lists the style and the fixture topic uses only real members', () => assert.equal(card.status, 0, card.stdout + card.stderr));
const reg = JSON.parse(await readFile(join(S, 'styles/registry.json'), 'utf8'));
ok('registry entry is honest about validation', () => { assert.ok(reg['cinematic-world']); assert.match(reg['cinematic-world'].validation, /no full narrated production/); });
const {NATIVE} = await import(new URL('../styles/adaptive-hybrid/backend.mjs', import.meta.url));
ok('Adaptive Hybrid can route shots to Cinematic World', () => assert.ok(NATIVE.includes('cinematic-world')));
const {backend} = await import(new URL('../styles/cinematic-world/backend.mjs', import.meta.url));
ok('backend pins three.js and Natural Earth in its sources and uses CPU WebGL', () => {
  assert.ok(backend.sources.some(s => s.endsWith('three-r170.cjs')) && backend.sources.some(s => s.endsWith('natural-earth-land-50m.topo.json')));
  assert.ok(backend.settings.browserArgs.includes('--use-angle=swiftshader'));
});
// Exercise the new construction API with the actual pinned Three runtime.
const require=createRequire(import.meta.url);
g.THREE=require(join(S,'styles/cinematic-world/vendor/three-r170.cjs'));
const T=g.THREE, C=W.construct, m=W.mat.paint('#a3a39a');
ok('wall geometry has a real aperture and authored extent',()=>{
 const wall=C.wall({width:6,height:3,depth:.3,openings:[[1,.8,2,1.5]],material:m});
 wall.updateMatrixWorld(true);
 const cast=(x,y)=>new T.Raycaster(new T.Vector3(x,y,4),new T.Vector3(0,0,-1)).intersectObject(wall,true);
 assert.equal(cast(-1,1.5).length,0);
 assert.ok(cast(2,1.5).length>0);
 const size=new T.Box3().setFromObject(wall).getSize(new T.Vector3());
 close(size.x,6,1e-6,'wall width');close(size.y,3,1e-6,'wall height');close(size.z,.3,1e-6,'wall depth');
 assert.throws(()=>C.wall({width:6,height:3,depth:.3,openings:[[0,0,3,2],[1,1,2,1]],material:m}),/overlapping/);
 assert.throws(()=>C.wall({width:6,height:3,depth:.3,openings:[[5,0,2,1]],material:m}),/outside/);
 const framed=C.wall({width:6,height:3,depth:.3,openings:[[1,.8,2,1.5]],material:m,frameMaterial:m,infillMaterial:m});
 assert.ok(framed.getObjectByName('opening-0-infill'));
});
ok('column and beam frame retains open bays and measured extent',()=>{
 const f=C.frame({x:[-2,2],z:[-1,1],levels:[0,3,6],column:[.3,.3],beam:[.2,.35],material:m});
 assert.equal(f.children.length,16);
 assert.ok(f.getObjectByName('beam-z-2-0-1'));
 close(new T.Box3().setFromObject(f).max.y,6,1e-6,'height');
 assert.throws(()=>C.frame({x:[0,1],z:[0,1],levels:[0,.2],column:[.3,.3],beam:[.2,.35],material:m}),/clearances/);
});
ok('strip orientation and physical surface height are preserved',()=>{
 const s=C.strip({from:[0,0],to:[8,0],width:2,depth:.2,y:.3,offset:1,material:m});
 const b=new T.Box3().setFromObject(s);close(b.max.y,.3,1e-6,'top');close(b.max.x,8,1e-6,'end');close(b.min.z,-2,1e-6,'lateral edge');
 assert.throws(()=>C.strip({from:[0,0],to:[0,0],width:2,depth:.2,material:m}),/length/);
});
ok('wheel contains separate visible rim and hub parts about rolling axis',()=>{
 const wheel=C.wheel({radius:.35,width:.2,hubRadius:.09,tireMaterial:m,rimMaterial:m});
 assert.equal(wheel.children.length,5);assert.ok(wheel.getObjectByName('hub-1'));
 const b=new T.Box3().setFromObject(wheel);close(b.max.y,.35,1e-6,'radius');
 assert.throws(()=>C.wheel({radius:.35,width:.2,hubRadius:.4,tireMaterial:m,rimMaterial:m}),/wheel dimensions/);
});
ok('native API describes reusable construction members',()=>{
 const r=spawnSync(process.execPath,[join(S,'native-api.mjs'),'cinematic-world'],{encoding:'utf8'});
 assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/construct/);assert.match(r.stdout,/openingPanel/);
});
ok('perspective fit preserves asymmetric composition at multiple aspect ratios and angles',()=>{
 const points=[[-3,0,-1],[3,0,-1],[-3,3,-1],[3,3,-1],[-3,0,1],[3,0,1],[-3,3,1],[3,3,1]];
 const frame=[.12,.09,.87,.68];
 for(const aspect of [9/16,16/9,1])for(const az of [0,40,90]){
  const sol=W.cam.fitBounds(points,{aspect,az,el:18,frame});
  const camera=new T.PerspectiveCamera(sol.fov,aspect,.00001,1e6);
  camera.position.copy(sol.pos);camera.up.copy(sol.up);camera.lookAt(sol.target);camera.updateMatrixWorld(true);
  for(const v of points){
   const p=new T.Vector3(...v).project(camera),x=p.x*.5+.5,y=.5-p.y*.5;
   assert.ok(x>=frame[0]-1e-8&&x<=frame[2]+1e-8&&y>=frame[1]-1e-8&&y<=frame[3]+1e-8,JSON.stringify({aspect,az,x,y}));
  }
 }
 assert.throws(()=>W.cam.fit({subjects:['one','one']}),/invalid multi-object/);
 assert.throws(()=>W.cam.fitBounds(points,{aspect:0}),/invalid perspective/);
 assert.throws(()=>W.cam.fit({subjects:['one'],frame:[.5,.5,.5,.6]}),/invalid multi-object/);
});
console.log(`${passed} passed, 0 failed, 0 skipped`);
