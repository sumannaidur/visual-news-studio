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
  // Actual CPU-WebGL proof of the new authored construction methods, separate
  // from the cart mechanism fixture. It is a synthetic test, not a location reconstruction.
  const authored=join(out,'construction.js');
  await writeFile(authored,`(()=>{
    const W=globalThis.vcWorld,C=W.construct,{mat,part,cam}=W;
    globalThis.worldTopic={presentation:{mode:'full-bleed'},shots:[{id:'front',scene:'front',phrases:[0,0],transition:{type:'dip'}},{id:'high',scene:'high',phrases:[1,1]}],css:W.css,symbols:()=>'',build(ctx){
      const w=W.create(ctx);
      for(const f of [()=>part.box({w:1,h:1,d:1}),()=>mat.metal({color:'#333'}),()=>part.group([part.box(1,1,1,mat.paint('#333'))])]){let rejected=false;try{f()}catch(e){rejected=true}if(!rejected)throw Error('invalid native arguments accepted');}
      w.subject('sample',()=>{
        const wall=C.wall({width:5,height:3,depth:.25,openings:[[.6,.8,1.3,1.5],[3,.8,1.3,1.5]],material:C.surface({kind:'plaster',color:'#b7ad96'}),frameMaterial:mat.paint('#5a493b'),infillMaterial:mat.glass()});
        const g=part.group(wall);
        const frame=C.frame({x:[-2.25,2.25],z:[.4,2.4],levels:[0,3],column:[.22,.22],beam:[.18,.25],material:C.surface({kind:'concrete',color:'#a39e92'})});
        g.add(frame);
        return g;
      },{units:'m',references:[{title:'synthetic geometry fixture',facts:'authored panel dimensions'}]});
      const set=w.set('site',{env:W.env.studio({}),practicals:[{id:'lamp',position:[-2,3,3],color:'#ffc894',intensity:30,distance:12}]});set.place('sample',{id:'sample'});
      if(set.practicals.get('lamp').intensity!==30||set.practicals.get('lamp').castShadow)throw Error('incorrect practical light');
      // Synthetic absolute state for this browser fixture; actual production uses
      // the compiled measured beat world via ctx.compiledBeatWorld().
      const state={at:t=>({properties:()=>({angle:t*10})})};
      ctx.compiledBeatWorld=()=>state;
      set.bindState('sample',{entity:'sample',properties:{angle:{channel:'rotation.y'}}});
      set.apply(1);
      if(Math.abs(set.get('sample').rotation.y-10*Math.PI/180)>1e-9)throw Error('spatial binding did not apply actual rotation');
      set.apply(0);
      if(Math.abs(set.get('sample').rotation.y)>1e-9)throw Error('spatial binding seek was not deterministic');
      const lampMesh=part.box(.3,.3,.3,mat.emissive('#ffbe55',0));
      set.add('emissive-probe',lampMesh);
      const oldMaterial=lampMesh.material;
      const emission={at:t=>({properties:()=>({intensity:t*2})})};
      ctx.compiledBeatWorld=()=>emission;
      set.bindState('emissive-probe',{properties:{intensity:{channel:'material.emissiveIntensity'}}});
      set.apply(1);if(lampMesh.material===oldMaterial||lampMesh.material.emissiveIntensity!==2)throw Error('emissive binding failed');
      set.apply(0);if(lampMesh.material.emissiveIntensity!==0)throw Error('emissive seek not deterministic');
      ctx.compiledBeatWorld=()=>state;
      set.add('paving',C.strip({from:[-4,3],to:[4,3],width:3,depth:.15,material:C.surface({kind:'asphalt',color:'#686967'})}));
      const frame=[.08,.08,.92,.82];
      set.add('hidden-part',part.box(1,1,1,mat.paint('#ff0000'),[0,1,0]));
      w.view('front',{set:'site',camera:cam.fit({subjects:['sample','paving'],frame,az:[25,40],el:16}),shadowSubjects:['sample','paving'],hide:['hidden-part']});
      w.view('high',{set:'site',camera:cam.frame({subject:'sample',size:'wide',az:70,el:28}),shadowSubject:'sample'});
      for(const t of [0,.5,1]){
        for(const r of w.framingAt('front',['sample','paving'],t,9/16)){
          if(!r.visible||r.depthClipped||r.bounds[0]<frame[0]-1e-6||r.bounds[1]<frame[1]-1e-6||r.bounds[2]>frame[2]+1e-6||r.bounds[3]>frame[3]+1e-6)throw Error('perspective framing missed '+r.id);
        }
        if(set.get('hidden-part').visible)throw Error('camera query restored hidden object');
      }
      set.apply(0);
      if(!w.plannedArtwork('front','sample')||w.plannedArtwork('front','nonexistent'))throw Error('incorrect planned artwork membership');
      const signature=w.stateArtwork('front','sample',state);
      if(!signature||signature(state.at(1))[0]===signature(state.at(0))[0])throw Error('spatial state artwork did not respond');
      if(Math.abs(set.get('sample').rotation.y)>1e-9)throw Error('spatial probe changed live state');
      return W.film(w,{labels:{}});
    }};
  })();`);
  const built=spawnSync(process.execPath,[join(S,'world-proof.mjs'),'--topic',authored,'--text','wall with openings|connected view','--seconds','4','--out',join(out,'construction'),'--times','1,3','--width','360','--height','640'],{encoding:'utf8',timeout:300000});
  ok('dimensioned wall, frame and baked materials render in actual CPU WebGL',()=>{
    assert.equal(built.status,0,built.stdout+built.stderr);
  });
  const constructed=JSON.parse(await readFile(join(out,'construction/proof.json'),'utf8'));
  ok('constructed subject retains shared geometry across connected views',()=>{
    assert.equal(constructed.frames.length,2);
    assert.equal(constructed.world.facts.identity.sample.sharedGeometry,true);
    assert.equal(constructed.world.facts.views[0].camera,'fit');
    assert.deepEqual(constructed.world.facts.views[0].shadowSubjects,['sample','paving']);
    assert.deepEqual(constructed.world.facts.sets[0].practicals,['lamp']);
  });
  const bad = join(out, 'bad-anchor.js');
  await writeFile(bad, (await readFile(join(S, 'tests/fixtures/world-mini.js'), 'utf8')).replace("W.film(world, {labels: {}})", "W.film(world, {labels: {tag: {view: 'front', text: 'x', anchor: {at: 'not-in-set'}}}})"));
  const ba = spawnSync(process.execPath, [join(S, 'world-proof.mjs'), '--topic', bad, '--text', 'a|b', '--seconds', '4', '--out', join(out, 'bad'), '--times', '1', '--width', '320', '--height', '180'], {encoding: 'utf8', timeout: 300000});
  ok('a label anchored to an object outside its view\'s set fails at install', () => { assert.notEqual(ba.status, 0); assert.match(ba.stdout + ba.stderr, /no object not-in-set in set lab/); });
} finally { await rm(out, {recursive: true, force: true}); }
console.log(`${passed} passed, 0 failed, 0 skipped`);
