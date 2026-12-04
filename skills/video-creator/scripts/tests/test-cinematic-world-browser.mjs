// RC.21 Cinematic World in a real browser (CPU WebGL): one subject built once, different viewpoints really differ,
// reference extents are checked, decorative mechanisms are reported, render time is measured.
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const S = fileURLToPath(new URL('..', import.meta.url)), out = await mkdtemp(join(tmpdir(), 'vc-world-'));
let passed = 0; const ok = (name, fn) => { fn(); passed++; console.log('PASS ' + name); };
try {
  const r = spawnSync(process.execPath, [join(S, 'world-proof.mjs'), '--topic', join(S, 'tests/fixtures/world-mini.js'), '--text', 'the cart rolls forward|seen from above it keeps rolling',
    '--seconds', '6', '--out', out, '--times', '1,2.2,4.5', '--width', '480', '--height', '270'], {encoding: 'utf8', timeout: 300000});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const proof = JSON.parse(await readFile(join(out, 'proof.json'), 'utf8')), facts = proof.world.facts, hash = async f => createHash('sha256').update(await readFile(join(out, f))).digest('hex');
  ok('three frames rendered with per-frame timing', () => { assert.equal(proof.frames.length, 3); assert.ok(proof.frames.every(f => f.ms > 0)); assert.ok(proof.installMs > 0); });
  const [a, b, c] = await Promise.all(proof.frames.map(f => hash(f.file)));
  ok('subject moves inside one view (model-driven position changes pixels)', () => assert.notEqual(a, b));
  ok('the second view is a genuinely different picture', () => { assert.notEqual(b, c); assert.deepEqual(facts.views.map(v => v.size), ['medium', 'wide']); });
  ok('subject identity: built once, placements share geometry, reference extent checked', () => {
    const cart = facts.identity.cart; assert.equal(cart.sharedGeometry, true); assert.equal(cart.reference.ok, true); assert.equal(cart.placements.length, 1);
  });
  ok('mechanism check passes the model-driven visual and flags the clock-only one', () => {
    assert.deepEqual(proof.world.mechanisms.map(m => m.status), ['passed', 'failed']);
    assert.equal(proof.world.mechanisms[1].findings[0].problem, 'decorative');
  });
  const sc = spawnSync(process.execPath, [join(S, 'world-proof.mjs'), '--topic', join(S, 'tests/fixtures/world-mini.js'), '--text', 'the cart rolls forward|seen from above it keeps rolling',
    '--seconds', '6', '--out', join(out, 'scout'), '--scout', 'front@1', '--az', '0,90', '--el', '20', '--width', '320', '--height', '180'], {encoding: 'utf8', timeout: 300000});
  ok('camera scouting renders one timed frame per angle', () => { assert.equal(sc.status, 0, sc.stdout + sc.stderr); assert.match(sc.stdout, /2 frame\(s\)/); });
  const bad = join(out, 'bad-anchor.js');
  await writeFile(bad, (await readFile(join(S, 'tests/fixtures/world-mini.js'), 'utf8')).replace("W.film(world, {labels: {}})", "W.film(world, {labels: {tag: {view: 'front', text: 'x', anchor: {at: 'not-in-set'}}}})"));
  const ba = spawnSync(process.execPath, [join(S, 'world-proof.mjs'), '--topic', bad, '--text', 'a|b', '--seconds', '4', '--out', join(out, 'bad'), '--times', '1', '--width', '320', '--height', '180'], {encoding: 'utf8', timeout: 300000});
  ok('a label anchored to an object outside its view\'s set fails at install', () => { assert.notEqual(ba.status, 0); assert.match(ba.stdout + ba.stderr, /no object not-in-set in set lab/); });
} finally { await rm(out, {recursive: true, force: true}); }
console.log(`${passed} passed, 0 failed, 0 skipped`);
