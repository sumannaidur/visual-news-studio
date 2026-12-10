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


// RC.30.26: real isolated CLI, synthetic pinned project, generated tone and original SVG.
{
 const {mkdtemp,mkdir,writeFile,readFile,realpath,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join,dirname}=await import('node:path');
 const {fileURLToPath}=await import('node:url');
 const {createHash}=await import('node:crypto');
 const {spawnSync}=await import('node:child_process');
 const {assembleSources}=await import('../lib/assemble-sources.mjs');
 const {loadRenderPlan}=await import('../lib/resolved-plan.mjs');
 const {verifyIsolatedReceipt}=await import('../lib/native-evidence.mjs');
 const {productionInputs}=await import('../lib/production-contract.mjs');
 const root=await realpath(await mkdtemp(join(tmpdir(),'vc-rc3026-isolated-')));
 const sha=x=>createHash('sha256').update(x).digest('hex');
 const put=async(p,x)=>{
   const f=join(root,p),bytes=Buffer.isBuffer(x)?x:Buffer.from(typeof x==='string'?x:JSON.stringify(x));
   await mkdir(dirname(f),{recursive:true});await writeFile(f,bytes);return {path:p,sha256:sha(bytes)};
 };
 try{
  const rate=24000,count=3*rate,pcm=Buffer.alloc(count*2),head=Buffer.alloc(44);
  for(let i=rate/2;i<rate*2.7;i++)pcm.writeInt16LE(Math.round(4000*Math.sin(2*Math.PI*220*i/rate)),2*i);
  head.write('RIFF',0);head.writeUInt32LE(36+pcm.length,4);head.write('WAVEfmt ',8);
  head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);head.writeUInt32LE(rate,24);
  head.writeUInt32LE(rate*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);head.write('data',36);head.writeUInt32LE(pcm.length,40);
  const audio=await put('narration/narration.wav',Buffer.concat([head,pcm]));
  const tl={version:1,unit:'sample',locale:'en-IN',audio:{...audio,sample_rate:rate,sample_count:count},records:[{kind:'phrase',label:'Synthetic specimen changes width.',start:rate/2,end:Math.round(2.7*rate)}]};
  const tlPin=await put('narration/timeline.json',tl);
  const resolved={schema:'video-creator.creative-plan',version:1,style:'flat-science',assets:[{id:'specimen',description:'Original synthetic rectangle'}],
   shots:[{id:'shot-one',start:{sample:0},end:{sample:count},objects:[{id:'part',asset:'specimen'}],
    direction:{assets:['specimen']},visual_intent:{mode:'action',subject:'The original specimen rectangle',reason:'Observe the measured width change',before:'The original width is fully visible',change:'The specimen narrows progressively',after:'The final narrower specimen remains visible'},cues:[],camera:[]}],
   resolution:{timeline_sha256:tlPin.sha256,audio_sha256:audio.sha256,sample_rate:rate,sample_count:count,timing_status:'unreviewed'}};
  const rp=await put('plan/resolved-plan.json',resolved);
  const ledger={scene_contract:'subject-neutral-v1',production_policy:'preview-review-v3',isolated_development_policy:'isolated-first-v2',
    release_hardening_policy:'rc3026-v1',state_artwork_policy:'state-artwork-v1',plan_implementation_policy:'planned-artwork-v1',
    config:{effective:{fps:10}},stages:{narration:{state:'completed',outputs:[tlPin]},'creative-plan':{state:'completed',outputs:[rp]},'visual-production':{state:'running'}}};
  await put('project.json',ledger);
  await put('research/claims.json',{schema:'video-creator.claims',version:1,claims:[]});
  const module='visual/cast/part.js',source="export function partCast(){return {kind:'object',draw:()=>'<rect x=\"5\" y=\"5\" width=\"90\" height=\"90\" fill=\"#ffb238\"/>'}}";
  const cp=await put(module,source),cast={part:{kind:'object',module,export:'partCast',sha256:cp.sha256}};
  const raw='visual/prototypes/shot-one/topic.src.js',topic='visual/prototypes/shot-one/assembled.js',manifest='visual/prototypes/shot-one/assembly.json',beats='visual/prototypes/shot-one/beats.json';
  const good="globalThis.flatScienceTopic={shots:[{id:'shot-one',scene:'scene-one'}],symbols(){return globalThis.techShotArt.sym('shape','0 0 100 100',vcSceneAssets.partCast().draw())},build(ctx){const part=ctx.P('part','shape',50,44,50,2,{flat:true});const {world}=ctx.beats.compile({cast:{part:vcSceneAssets.partCast()},worldSpec:{entities:[ctx.motion.worldEntity(part,{asset:'specimen',properties:{width:1}})]}});ctx.motion.bindPiece(part,world,{properties:{width:'scale-x'}});return {scenes:{'scene-one':{objects:[part]}}};}};";
  async function assembly(body){
   const tp=await put(raw,body),m={schema:'video-creator.scene-source',version:1,assets:[{path:module,export:'partCast',sha256:cp.sha256}],topic:tp};
   await put(manifest,m);await put(topic,assembleSources(m,e=>e.path===module?source:body).output);
  }
  await assembly(good);
  const beatDoc={schema:'video-creator.beats',version:1,cast,assemblies:[{topic,manifest}],beats:[{id:'change',shot:'shot-one',span:{start_sample:0,end_sample:count},kind:'action',claims:[],actions:[{id:'narrow',verb:'state',subjects:['part'],effects:[{entity:'part',properties:{width:.5},easing:'linear'}]}]}]};
  await put(beats,beatDoc);
  const cli=fileURLToPath(new URL('../render.mjs',import.meta.url)),out='visual/prototypes/shot-one/capture';
  const invoke=(dest,flags=[])=>spawnSync(process.execPath,[cli,'--project',root,'--topic',topic,'--timeline',tlPin.path,'--plan',rp.path,'--style','flat-science','--isolated-shot','shot-one','--prototype-beats',beats,'--window','0:3','--out',dest,'--width','540','--height','960','--scale','.5','--fps','10','--no-captions','--locale','en-IN','--encode-threads','1',...flags],{encoding:'utf8',timeout:120000,windowsHide:true});
  const probe=invoke('visual/prototypes/shot-one/probe',['--validate-only']);
  assert.equal(probe.status,0,probe.stderr);
  const report=JSON.parse(await readFile(join(root,'visual/prototypes/shot-one/probe/validation.json'),'utf8'));
  assert.ok(report.boundArtworkProbe.subjects.some(x=>x.id==='part'&&x.visible>0));
  const run=invoke(out);
  assert.equal(run.status,0,run.stderr);
  const ev=JSON.parse(await readFile(join(root,out,'video-evidence.json'),'utf8'));
  assert.equal(ev.boundArtworkSamples.subjects.find(x=>x.id==='part').visible,30);
  assert.equal(Number(ev.media.video.nb_read_frames),30);
  assert.equal(ev.decodedSamples.samples,3);
  const receiptPath='visual/isolated-prototype.json',receiptBytes=await readFile(join(root,receiptPath)),r=JSON.parse(receiptBytes);
  assert.equal(r.video.sha256,sha(await readFile(join(root,r.video.path))));
  const fullPlan=await loadRenderPlan({planFile:join(root,rp.path),project:root,timelineFile:join(root,tlPin.path),timeline:tl});
  await assert.rejects(verifyIsolatedReceipt({root,plan:fullPlan,manifest:ledger,cast}),/isolated-inspection/);
  // Test-only declaration exercises hash/subject admission, not artistic review.
  await put('visual/isolated-inspection.json',{schema:'video-creator.isolated-inspection',version:1,status:'declared-inspected',receiptSha256:sha(receiptBytes),videoSha256:r.video.sha256,evidenceSha256:r.evidence.sha256,shot:r.shot,method:'agent-sampled-frames',subjects:[{id:'part',visible:true,observation:'Synthetic regression fixture with measured native rectangle geometry.'}],progression:'Synthetic test checks the measured width change.',openingValue:'Synthetic fixture shows the original specimen.',defects:[]});
  const admitted=await verifyIsolatedReceipt({root,plan:fullPlan,manifest:ledger,cast});
  assert.ok(admitted.inspection);
  await put('plan/beats.json',beatDoc);
  await assert.rejects(productionInputs({args:{project:root,topic:join(root,topic),fps:10},timeline:tl,plan:fullPlan,backend}),/cast or sheet path/);
  for(const [index,body,expected] of [
    [1,good.replace("const part=ctx.P('part','shape',50,44,50,2,{flat:true});","const part=ctx.P('rect',{x:0,y:0,width:540,height:960});"),/P\(id, symbolIdOrNull/],
    [2,good.replace("objects:[part]","objects:[part],update(){}"),/unsupported root\/update/],
    [3,good.replace("properties:{width:'scale-x'}","units:[1080,1920],properties:{width:'scale-x'}"),/units differ/]
  ]){
   await assembly(body);
   const result=invoke('visual/prototypes/shot-one/bad-'+index,['--validate-only']);
   assert.notEqual(result.status,0);assert.match(result.stderr,expected);
  }
  console.log('RC.30.26 isolated CLI: real geometry probe, 30-frame encoded capture, receipt and inspection admission, full-source pose gate, malformed P and units refusals passed.');
 }finally{await rm(root,{recursive:true,force:true});}
}


// RC.30.28: the actual camera regression was a percent value used as a
// fractional translation. Measure planned foreground SVGs, including
// non-world-bound subjects, after camera transforms. No new style template.
{
 const planned={...plan,implementationPolicy:'planned-artwork-v1',shots:plan.shots.map(shot=>({...shot,objects:[{id:'part',asset:'shape'},{id:'reference',asset:'ref'}]}))};
 const base=topicSource.replace("return {scenes:{'scene-one'","return {cameras:{'shot-one':CAMERA},scenes:{'scene-one'").replace("symbols(){const {sym}=globalThis.techShotArt;","symbols(){const {sym,group}=globalThis.techShotArt;").replace("'<rect width=\"100\" height=\"100\" fill=\"#ffb238\"/>'","group('<rect width=\"90\" height=\"90\" fill=\"#ffb238\"/>',{x:5,y:5})");
 assert.notEqual(base,topicSource);
 const variants=[
  {keys:"[ctx.motion.key(0,[0,0,1]),ctx.motion.key(1,[0,-10,1.04])]",loss:true},
  {keys:"[ctx.motion.cameraKey(0),ctx.motion.cameraKey(1,{yPercent:-10,zoom:1.04})]",loss:false}
 ];
 for(const v of variants){
  const browser=await backend.open({width:540,height:960,locale:'en-IN'});
  try{
   await browser.install({...opts,plan:planned,topicSource:base.replace('CAMERA',v.keys),narrationData:{production:{strictNativeAuthoring:true}}});
   const first=await browser.inspect(0),later=await browser.inspect(1.5);
   assert.equal(first.plannedForeground.length,2);assert.ok(first.plannedForeground.every(r=>r.visibleArea>0),JSON.stringify(first.plannedForeground));
   assert.equal(later.findings.some(r=>r.object==='camera-subject-loss'),v.loss,JSON.stringify(later));
   if(!v.loss)assert.ok(later.plannedForeground.some(r=>r.visibleArea>0));
  }finally{await browser.close();}
 }
 console.log('RC.30.28: real browser camera subject loss detected; percent camera helper keeps original artwork visible.');
}
