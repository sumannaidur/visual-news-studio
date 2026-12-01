import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {backend} from '../styles/paper-explainer/backend.mjs';
// Numeric checks execute the real bundled rig and construction code.
globalThis.paperShotArt={f:x=>Math.round(x*1000)/1000,rnd:()=>.5,blob:()=>'',sym:()=>''};
await import('../styles/shared/motion.js');
await import('../styles/paper-explainer/kit.js');
await import('../styles/paper-explainer/construction.js');
const P=globalThis.paperConstruction;
const actor=P.person({height:390,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e'});
const other=P.person({height:350,build:.85,face:1.15,skin:'#d2a17e',hair:'#533c32',shirt:'#826569',trousers:'#5c574a',shoes:'#333333',hairstyle:'cropped'});
assert.notEqual(actor.draw({}),other.draw({}));
const prop=P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39'});
const times={reach:.3,grasp:1.2,lift:2.2,travel:3.7,place:4.6,release:5.5};
const supports={from:P.workSurface({x:270,y:382,width:132,ground:518,wood:'#a57e57',frame:'#5a6a66'}),to:P.workSurface({x:430,y:337,width:138,ground:518,wood:'#a57e57',frame:'#5a6a66'})};
const action=P.transfer({actor,prop,root:[420,337],ground:522,from:[343,350],to:[497,305],clearance:15,times,supports});
assert.deepEqual(action.at(0).position,[343,350]);
assert.deepEqual(action.at(2.2).position,[343,290]);
assert.deepEqual(action.at(6).position,[497,305]);
assert.equal(action.at(1).attached,false);
assert.equal(action.at(3).attached,true);
assert.equal(action.at(5).attached,false);
for(let i=0;i<=240;i++){
  const s=action.at(i/40),p=actor.rig.evaluate(s.pose);
  assert.ok(action.draw(i/40).includes('<path'));
  assert.ok(s.expression.grip>=0&&s.expression.grip<=1);
  if(s.attached)for(const c of s.contacts)assert.ok(c.error<.01);
  for(const side of ['left','right']){
    assert.ok(Math.abs(p.anchor(side+'-foot','sole')[1]-522)<.01);
    const a=p.point(side+'-upper-arm',[0,0]),b=p.anchor(side+'-upper-arm','elbow'),c=p.anchor(side+'-forearm','wrist');
    assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[1]-b[1])-actor.rig.dimensions.upperArm)<.01);
    assert.ok(Math.abs(Math.hypot(b[0]-c[0],b[1]-c[1])-actor.rig.dimensions.forearm)<.01);
  }
}
assert.notEqual(actor.draw({}, {gaze:-1}),actor.draw({}, {gaze:1}));
assert.notEqual(actor.hands({}, {grip:0}),actor.hands({}, {grip:1}));
assert.throws(()=>P.transfer({actor,prop,root:[420,337],ground:522,from:[343,351],to:[497,305],clearance:15,times,supports}),/endpoint must rest/);
const first=action.draw(3);action.draw(0);assert.equal(action.draw(3),first);
assert.notEqual(action.draw(0),first);
assert.throws(()=>P.transfer({actor,prop,root:[420,337],ground:522,from:[343,350],to:[497,305],clearance:15,times:{...times,grasp:3}}),/ordered action/);
console.log('Parametric construction: 241 sampled poses, fixed limb lengths, planted feet, reachable two-hand contact');
if(process.argv.includes('--browser')){
 const topicSource=await readFile(new URL('./fixtures/parametric-transfer-topic.js',import.meta.url),'utf8');
 const timeline={audio:{sample_rate:1000,sample_count:6000},records:[{kind:'phrase',start:0,end:6000,label:'Synthetic transfer benchmark.'}]};
 const cues=Object.fromEntries(Object.entries(times).map(([id,seconds])=>[id,{id,shot:'transfer',object:'world',action:id,seconds,sample:Math.round(seconds*1000),timing_source:'synthetic'}]));
 const plan={schema:'video-creator.render-plan',version:1,duration:6,sample_rate:1000,sample_count:6000,shots:[{id:'transfer',start:{seconds:0,sample:0},end:{seconds:6,sample:6000},cues:Object.keys(cues),camera:[]}],cues};
 const session=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const result=await session.install({timeline,topicSource,plan,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  assert.deepEqual(new Set(result.planCuesUsed),new Set(Object.keys(cues)));
  const capture=async t=>{await session.seek(t);return session.capture({format:'png',scale:1});};
  const a=await capture(0),b=await capture(3),c=await capture(5.8);
  const i=process.argv.indexOf('--out');
  if(i>=0){const dir=process.argv[i+1];if(!dir)throw Error('--out needs a directory');await mkdir(dir,{recursive:true});for(const t of [0,1.2,2.2,3,4.6,5.8])await writeFile(dir+'/'+t.toFixed(1)+'.png',await capture(t));}
  assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);assert.deepEqual(await capture(0),a);
  console.log('Native Paper benchmark capture and repeat seek passed');
 }finally{await session.close();}
}
