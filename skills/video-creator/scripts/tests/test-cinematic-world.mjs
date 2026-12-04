// RC.21 Cinematic World, Node-only checks: physics, geography, API card, registry and hybrid routing.
// Physics and geography are checked against independent closed-form values; nothing here judges pictures.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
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
console.log(`${passed} passed, 0 failed, 0 skipped`);
