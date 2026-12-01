// Native Flat Science engine deformation regression: synthetic geometry only, never production artwork.
import assert from 'node:assert/strict';
import {backend} from '../styles/flat-science/backend.mjs';
import {runActionChecks} from '../lib/action-checks.mjs';
const timeline={audio:{sample_rate:1000,sample_count:3000},records:[{kind:'phrase',start:0,end:3000,label:'Synthetic check.'}]};
const plan={duration:3,shots:[{id:'shot-one',start:{seconds:0},end:{seconds:3},cues:['compress'],camera:[]}],cues:{compress:{id:'compress',shot:'shot-one',seconds:0}}};
const spec={schema:'video-creator.action-checks',version:1,shots:[{shot:'shot-one',reviewOnly:[],checks:[{id:'crush',kind:'compression',cue:'compress',subject:'part',reference:'reference',meaning:'Directional synthetic shortening',frames:[0,30,60],axis:'width',fractions:[1,.75,.5],tolerance:.02,transverseTolerance:.05}]}]};
const topicSource=`globalThis.flatScienceTopic={
  shots:[{id:'shot-one',scene:'scene-one'}],
  symbols(){const {sym}=globalThis.techShotArt;return sym('shape','0 0 100 100','<rect width="100" height="100" fill="#ffb238"/>')+sym('ref','0 0 100 100','<rect width="100" height="100" fill="#2479b5"/>');},
  build(ctx){const t=ctx.cue('compress'), {key,deform}=ctx.motion;
    deform('part',[key(t,[1,1],'linear'),key(t+1,[.75,1],'linear'),key(t+2,[.5,1],'linear')]);
    return {scenes:{'scene-one':{objects:[ctx.P('part','shape',30,44,18,2,{flat:true}),ctx.P('reference','ref',70,44,24,2,{flat:true})]}}};
  }};`;
const opts={timeline,plan,topicSource,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}};
const s=await backend.open({width:540,height:960,locale:'en-IN'});
try{
  const installed=await s.install(opts);
  assert.ok(installed.planCuesUsed.includes('compress'));
  const report=await runActionChecks(spec,plan,30,s);
  assert.equal(report.status,'passed',JSON.stringify(report));
  const capture=async t=>{await s.seek(t);return s.capture({format:'png',scale:1});};
  const a=await capture(0),b=await capture(2);
  assert.notDeepEqual(a,b);assert.deepEqual(await capture(0),a);
  assert.equal((await runActionChecks(spec,plan,30,s)).status,'passed');
}finally{await s.close();}
for(const [replacement,pattern] of [
  ["deform('part',[key(t,[1,1],'linear'),key(t+1,[.75,1],'linear'),key(t+2,[.5,1],'linear')]);","static"],
  ["deform('part',[key(t,[1,1],'linear'),key(t+1,[.75,.75],'linear'),key(t+2,[.5,.5],'linear')]);","uniform"],
  ["deform('part',[key(t,[1,1],'linear'),key(t+1,[0,1],'linear')]);","invalid"]
]){
  const b=await backend.open({width:540,height:960,locale:'en-IN'});
  try{
    const src=topicSource.replace("deform('part',[key(t,[1,1],'linear'),key(t+1,[.75,1],'linear'),key(t+2,[.5,1],'linear')]);",pattern==='static'?'':replacement);
    if(pattern==='invalid')await assert.rejects(b.install({...opts,topicSource:src}),/deform part/);
    else {await b.install({...opts,topicSource:src});assert.equal((await runActionChecks(spec,plan,30,b)).status,'failed');}
  }finally{await b.close();}
}
console.log('Directional deformation native browser cases passed.');
