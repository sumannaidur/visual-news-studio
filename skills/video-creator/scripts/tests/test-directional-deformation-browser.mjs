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

 // State and actual visible deformation must use the same world, with deterministic seeking.
const production={beats:{cast:{part:{kind:'object'}},rows:[{id:'beat',shot:'shot-one',kind:'action',start:0,end:2,actions:[{id:'compress-action',verb:'state',subjects:['part'],effects:[{entity:'part',properties:{width:.5},easing:'linear'}]}]},{id:'rest',shot:'shot-one',kind:'hold',start:2,end:3,hold:{type:'comparison',subjects:['part']}}]}};
const worldSource=topicSource.replace("const t=ctx.cue('compress'), {key,deform}=ctx.motion;\n    deform('part',[key(t,[1,1],'linear'),key(t+1,[.75,1],'linear'),key(t+2,[.5,1],'linear')]);",`ctx.cue('compress');
    const {world}=ctx.beats.compile({cast:{part:{kind:'object'}},worldSpec:{entities:[{id:'part',asset:'shape',pose:[30,44,0,1],properties:{width:{kind:'number',value:1}}}]}});
    ctx.motion.bindWorld('part',world,{properties:{width:'scale-x'}});`);
assert.notEqual(worldSource,topicSource);
let finalWorldWidth;
const direct=await backend.open({width:540,height:960,locale:'en-IN'});
try{
 const config={...opts,topicSource:worldSource,narrationData:{production}};
 const installed=await direct.install(config);
 const measured=await direct.inspect(1);
 assert.ok(measured.boundArtwork.find(r=>r.id==='part')?.visibleArea>0,JSON.stringify(measured.boundArtwork));
 assert.equal(installed.beatCoverage.rows[0].kind,'action');
 assert.equal((await runActionChecks(spec,plan,30,direct)).status,'passed');
 const take=async t=>{await direct.seek(t);return direct.capture({format:'png',scale:1});};
 const first=await take(0),mid=await take(1),last=await take(2);
 assert.notDeepEqual(first,mid);assert.notDeepEqual(mid,last);assert.deepEqual(await take(0),first);
 finalWorldWidth=(await direct.measureAction(2,['part'])).objects.part.w;
}finally{await direct.close();}
for(const [src,message] of [
 [worldSource.replace("ctx.motion.bindWorld('part',world,{properties:{width:'scale-x'}});",""),/must drive exactly one/],
 [worldSource.replace("{properties:{width:'scale-x'}}","{}"),/property is not mapped/],
 [worldSource.replace("ctx.motion.bindWorld('part',world,{properties:{width:'scale-x'}});","ctx.motion.bindWorld('part',world,{properties:{width:'scale-x'}});ctx.motion.track('part',[ctx.motion.key(0,[0,0,0,1,1])]);"),/competing motion/]
]){
 const bad=await backend.open({width:540,height:960,locale:'en-IN'});
 try{await assert.rejects(bad.install({...opts,topicSource:src,narrationData:{production}}),message);}finally{await bad.close();}
}
console.log('Compiled scene-world drives actual SVG deformation; disconnected and conflicting bindings rejected.');

 // Actual authored path changes from the same measured world, without a scale track.
const contour=worldSource.replace("{properties:{width:'scale-x'}}",`{drawProperties:['width'],draw:({width})=>'<path fill="#ffb238" d="M0 0 H'+(width*100)+' Q'+(width*100+8)+' 50 '+(width*100)+' 100 H0 Z"/>'}`);
const curved=await backend.open({width:540,height:960,locale:'en-IN'});
try{
 const config={...opts,topicSource:contour,narrationData:{production}};
 await curved.install(config);
 const take=async t=>{await curved.seek(t);return curved.capture({format:'png',scale:1});};
 const a=await take(0),b=await take(1),c=await take(2);
 assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);assert.deepEqual(await take(0),a);
 const boxes=[];for(const t of [0,1,2])boxes.push((await curved.measureAction(t,['part','reference'])).objects.part);
 assert.ok(boxes.every(b=>Number.isFinite(b.w)&&b.w>0));
 assert.ok(boxes[0].w>boxes[1].w&&boxes[1].w>boxes[2].w,JSON.stringify(boxes));
 assert.ok(Math.abs(boxes[0].h-boxes[2].h)<1);
}finally{await curved.close();}
for(const [src,message] of [
 [contour.replace("draw:({width})=>","draw:()=>").replaceAll("(width*100)","100").replaceAll("(width*100+8)","108"),/contour properties do not change/],
 [contour.replace('<path fill="#ffb238"','<foreignObject fill="#ffb238"'),/unsupported contour SVG element|invalid contour SVG/]
]){
 const bad=await backend.open({width:540,height:960,locale:'en-IN'});
 try{await assert.rejects(bad.install({...opts,topicSource:src,narrationData:{production}}),message);}finally{await bad.close();}
}
console.log('Authored state-driven contour, captured pixels and bounds passed; disconnected drawer rejected.');

// A new native group has only a hold: the prior measured property must still
// reach the actual authored SVG, rather than resetting to the original width.
const latePlan={...plan,shots:[{...plan.shots[0],start:{seconds:2},cues:[]}],cues:{},hybridRange:{start:2,end:3}};
const lateProduction={beats:{...production.beats,rows:production.beats.rows.map((row,i)=>i===0?{...row,shot:'prior-style'}:row)}};
const late=await backend.open({width:540,height:960,locale:'en-IN'});
try{
 const lateSource=worldSource.replace("ctx.cue('compress');",'');
 const installed=await late.install({...opts,plan:latePlan,topicSource:lateSource,narrationData:{production:lateProduction}});
 assert.equal(installed.beatCoverage.rows.length,1);
 assert.equal(installed.beatCoverage.rows[0].kind,'hold');
 const width=(await late.measureAction(2.5,['part'])).objects.part.w;
 assert.ok(Math.abs(width-finalWorldWidth)<.5,JSON.stringify({width,finalWorldWidth}));
 await late.seek(2.5);
 const frame=await late.capture({format:'png',scale:1});
 assert.ok(frame.length>100);
}finally{await late.close();}
console.log('Native hold-only scene preserves the preceding measured deformation in actual rendered geometry.');

// Bridge defect class: real local artwork at a valid placement versus geometry
// entirely outside the declared SVG viewBox. The helper derives absolute pose.
const positioned=worldSource.replace("{id:'part',asset:'shape',pose:[30,44,0,1],properties:{width:{kind:'number',value:1}}}","ctx.motion.worldEntity(ctx.P('part','shape',30,44,18,2),{asset:'shape',properties:{width:1}})");
const helper=await backend.open({width:540,height:960,locale:'en-IN'});
try{
 await helper.install({...opts,topicSource:positioned,narrationData:{production}});
 assert.ok((await helper.inspect(1)).boundArtwork.find(r=>r.id==='part')?.visibleArea>0);
}finally{await helper.close();}
const shifted=contour.replace("M0 0 H","M0 710 H").replace(" 50 "," 760 ").replace(" 100 H0 Z"," 810 H0 Z");
const outside=await backend.open({width:540,height:960,locale:'en-IN'});
try{
 await outside.install({...opts,topicSource:shifted,narrationData:{production}});
 const row=(await outside.inspect(1)).boundArtwork.find(r=>r.id==='part');
 assert.equal(row.visibleArea,0,JSON.stringify(row));
 assert.ok(row.artBounds[1]>=row.viewBox[1]+row.viewBox[3]);
}finally{await outside.close();}
console.log('RC.30.25: actual placement-derived geometry and off-viewBox contour measured.');
