// P042.5A contract tests. Synthetic evidence deliberately does not establish playback or artistic quality.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm,mkdir,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PROTOTYPE_INSPECTION,prototypeTarget,buildPrototypeInspection,writePrototypeTemplate,verifyPrototype,verifyPreviewReview,requireProductionPreview,verifyEditorialReview,verifyMotionReview,speechReviewWindows,verifySpeechReview,verifySceneObservations,verifyStoryboardClock,isConcreteObservation} from '../lib/preview-review.mjs';
import {hashFile,preflightBinding,parseArgs} from '../render.mjs';
const editorialShots=[{id:'one',start:0,end:2},{id:'two',start:2,end:4}];
const editorial={version:1,status:'passed',opening:{status:'passed',samples:[{seconds:0,observation:'Synthetic observation of opening subject'},{seconds:1.8,observation:'Synthetic observation of opening change'}],audienceQuestion:'Synthetic audience question',stakes:'Synthetic opening stakes',visualRead:'Synthetic focal subject hierarchy',spokenHook:'Synthetic narration timing description'},shots:editorialShots.map(s=>({id:s.id,status:'passed',subject:'Synthetic principal subject',composition:'Synthetic readable composition',progression:'Synthetic change and comparison',accuracy:'Synthetic claim and caveat comparison'})),payoff:{status:'passed',seconds:3.5,observation:'Synthetic answer to opening question'}};
const mutations=[
 ['missing review',()=>null],
 ['failed status',e=>({...e,status:'failed'})],
 ['missing opening',e=>({...e,opening:undefined})],
 ['late opening sample',e=>({...e,opening:{...e.opening,samples:[{seconds:.9,observation:'Synthetic late starting sample'},e.opening.samples[1]]}})],
 ['outside opening',e=>({...e,opening:{...e.opening,samples:[e.opening.samples[0],{seconds:2,observation:'Synthetic out of shot sample'}]}})],
 ['duplicate times',e=>({...e,opening:{...e.opening,samples:[e.opening.samples[0],e.opening.samples[0]]}})],
 ['missing opening evidence',e=>({...e,opening:{...e.opening,visualRead:''}})],
 ['generic note',e=>({...e,opening:{...e.opening,visualRead:'looks good!!!'}})],
 ['missing shot',e=>({...e,shots:e.shots.slice(0,1)})],
 ['reordered shots',e=>({...e,shots:[...e.shots].reverse()})],
 ['failed shot',e=>({...e,shots:[{...e.shots[0],status:'unreviewed'},e.shots[1]]})],
 ['missing progression',e=>({...e,shots:[{...e.shots[0],progression:null},e.shots[1]]})],
 ['missing payoff',e=>({...e,payoff:null})],
 ['out of shot payoff',e=>({...e,payoff:{...e.payoff,seconds:1.9}})]
];

assert.equal(verifyEditorialReview(editorial,editorialShots).status,'declared-passed');
for(const [name,mutate] of mutations)assert.throws(()=>verifyEditorialReview(mutate(editorial),editorialShots),/Visual News/,name);
const motionAudit={schema:'video-creator.preview-motion-audit',version:1,status:'advisory-only',videoSha256:'a'.repeat(64),sampleRate:5,comparisonCount:19,lowChangeFraction:.5,reviewIntervals:[{start:.2,end:2}]};
const motionRows=[{start:.2,end:2,disposition:'justified-hold',observation:'Synthetic readable evidence remains visible'}];
assert.equal(verifyMotionReview(motionAudit,motionRows,'a'.repeat(64),4).intervals,1);
assert.throws(()=>verifyMotionReview(motionAudit,[],'a'.repeat(64),4),/every motion interval/);
assert.throws(()=>verifyMotionReview(motionAudit,motionRows,'b'.repeat(64),4),/stale/);
assert.throws(()=>verifyMotionReview(motionAudit,[{...motionRows[0],disposition:'unreviewed'}],'a'.repeat(64),4),/every motion interval/);
assert.throws(()=>verifyMotionReview({...motionAudit,reviewIntervals:[{start:2,end:5}]},motionRows,'a'.repeat(64),4),/intervals are invalid/);
assert.throws(()=>verifyMotionReview(motionAudit,[{...motionRows[0],observation:'looks good'}],'a'.repeat(64),4),/every motion interval/);
assert.equal(verifyMotionReview({...motionAudit,reviewIntervals:[]},[],'a'.repeat(64),4).intervals,0);
const phrases=[{start:.2,end:1.2,text:'First phrase'},{start:1.5,end:3.8,text:'Second phrase'}];
const windows=speechReviewWindows(phrases,4);
assert.equal(windows.length,5);
const speech={version:1,status:'passed',windows:windows.map(w=>({...w,status:'passed',mode:w.phrase?'action':'continuity',subject:'Synthetic identifiable subject',source:'Synthetic native source track',alignment:'Synthetic timestamped alignment for '+(w.text||'pause'),holdReason:'Synthetic relevant pause continuity',samples:[{seconds:w.start+(w.end-w.start)*.1,observation:'Synthetic initial visible state'},{seconds:w.start+(w.end-w.start)*.9,observation:'Synthetic resulting visible state'}]}))};
assert.equal(verifySpeechReview(speech,phrases,4).windows,5);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map(w=>w.phrase?{...w,alignment:'Phrase 1 in rail aligns with rail state at this time.'}:w)},phrases,4),/metadata-derived alignment/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,samples:w.samples.map((s,j)=>({...s,observation:j?'Late phrase 1 updated state and label clear.':'Early phrase 1 geometry and caption legible.'}))}:w)},phrases,4),/observed early and late/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,samples:w.samples.map((s,j)=>({...s,observation:j?'Late phrase 1 in rail: subject geometry and caption visible.':"Early phrase 1 in rail: subject geometry and caption 'rail' legible."}))}:w)},phrases,4),/observed early and late/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map(w=>w.phrase?{...w,alignment:'Same declared alignment for every phrase'}:w)},phrases,4),/different spoken proposition/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,samples:w.samples.map((s,j)=>({...s,observation:j?' SAME visible state here ':'same  visible state here'}))}:w)},phrases,4),/distinct observed states/);
const sceneNotes={summary:'Synthetic film with two distinct observed passages',shots:editorialShots.map((s,i)=>({visibleAction:'Synthetic action at shot '+i,meaning:'Synthetic meaning at shot '+i,observation:'Synthetic observation of shot '+i})),joins:[{observation:'Synthetic cut from first state to second'}],editorial:{...editorial,shots:editorial.shots.map((s,i)=>({...s,progression:'Synthetic progression at shot '+i}))}};
assert.equal(verifySceneObservations(sceneNotes,editorialShots).status,'declared-specific');
assert.throws(()=>verifySceneObservations({...sceneNotes,summary:'All shots look good'},editorialShots),/specific observed/);
assert.throws(()=>verifySceneObservations({...sceneNotes,shots:sceneNotes.shots.map(s=>({...s,observation:'The scene is correct'}))},editorialShots),/specific observed/);
assert.throws(()=>verifySceneObservations({...sceneNotes,shots:sceneNotes.shots.map(s=>({...s,observation:'Same generic detailed observation'}))},editorialShots),/repeated shot/);
assert.throws(()=>verifySceneObservations({...sceneNotes,editorial},editorialShots),/repeated editorial progression/);
// Short windows may legitimately refer to the same encoded frame.
const clockWindows=[{start:.001,end:.02},{start:.02,end:1}];
const boardRows=clockWindows.map(w=>{const samples=[.05,.5,.95].map(u=>{const t=w.start+(w.end-w.start)*u,frame=Math.floor(t*30);return {requestedSeconds:t,frame,frameSeconds:frame/30}});return {...w,samples,distinctFrames:new Set(samples.map(s=>s.frame)).size}});
const board={version:1,status:'captured-not-reviewed',fps:30,frames:30,pages:[{rows:boardRows}]};
assert.equal(verifyStoryboardClock(board,clockWindows,30,30).windows,2);
assert.equal(boardRows[0].distinctFrames,1);
assert.throws(()=>verifyStoryboardClock({...board,frames:29},clockWindows,30,30),/frame clock/);
for(const mutation of [b=>b.pages[0].rows[1].samples[1].frame++,b=>b.pages[0].rows[1].samples[1].requestedSeconds+=.1,b=>b.pages[0].rows[1].samples[1].frameSeconds+=.1,b=>b.pages[0].rows[0].distinctFrames=3]){
 const b=structuredClone(board);mutation(b);
 assert.throws(()=>verifyStoryboardClock(b,clockWindows,30,30),/storyboard (sample clock|distinct frame count)/);
}
// Exact families from the RC.18 failed production review, with anonymized subject names.
for(const value of [
 'Early state of the probe in opening at 1.234s',
 'Progressed state of the probe in opening at 3.456s',
 'Stable framing of the comparison at 2.1s',
 'Retained legibility of the comparison at 3.2s',
 'Observed opening initial state at frame 23 in action-001.png',
 'Observed opening active progression at frame 50 in action-001.png',
 'Observed opening completed state at frame 75 in action-001.png',
 'In opening (0.2s-2.0s), the probe remains legible and purposeful on screen while narration advances.',
 'Phrase 2 (1.00s-2.00s) pairs spoken context "example" with the probe; audio listening unreviewed.',
 'Phrase pause (1.00s-2.00s) holds the diagram clearly above lower Kannada captions; audio listening unreviewed.',
 'Intentional hold on the probe so viewer can read the comparison/schematic during phrase 2.'
]) assert.equal(isConcreteObservation(value),false,value);
assert.equal(isConcreteObservation('At frame 23 the left solar panel crosses the blue limb; its right edge remains inside the circular outline.'),true);
assert.throws(()=>verifyMotionReview(motionAudit,[{...motionRows[0],observation:'In opening (0.2s-2.0s), the probe remains legible and purposeful on screen while narration advances.'}],'a'.repeat(64),4),/every motion interval/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,alignment:'Phrase 2 (1.00s-2.00s) pairs spoken context "example" with the probe; audio listening unreviewed.'}:w)},phrases,4),/missing, unresolved or mismatched/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,samples:w.samples.map((s,j)=>({...s,observation:j?'Progressed state of the probe in opening at 1.0s':'Early state of the probe in opening at 0.3s'}))}:w)},phrases,4),/observed early and late/);
console.log('P6 declared review specificity and storyboard clock regression checks passed.');
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map(w=>w.phrase?{...w,alignment:'Caption and visual state in open align with measured narration window.'}:w)},phrases,4),/generic alignment boilerplate/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.slice(1)},phrases,4),/every current narration/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,text:'Different speech'}:w)},phrases,4),/mismatched/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===1?{...w,samples:w.samples.map(s=>({...s,observation:'Identical generic visible state'}))}:w)},phrases,4),/distinct observed states/);
assert.throws(()=>verifySpeechReview({...speech,windows:speech.windows.map((w,i)=>i===0?{...w,holdReason:''}:w)},phrases,4),/justified/);
assert.equal(speechReviewWindows([{start:0,end:9,text:'Long phrase'}],9).length,3);
const project=await mkdtemp(join(tmpdir(),'vc-preview-review-'));
try{
 const put=async(name,doc)=>{const p=join(project,name);await writeFile(p,JSON.stringify(doc));return hashFile(p);};
 const shots=[{id:'one',start:0,end:2},{id:'two',start:2,end:4}];
 const expected={inputs:{topic:{sha256:'a'.repeat(64)}},settings:{width:1080,height:1920,scale:1,fps:30,quality:95},browser:'Chrome/test',duration:4,shots,phrases};
 expected.preflight={binding:preflightBinding(expected)};
 await writeFile(join(project,'preview.mp4'),'synthetic bytes, not video');
 const videoSha=await hashFile(join(project,'preview.mp4'));
 const preview={...expected,settings:{...expected.settings,scale:.5},output:[540,960],frames:120,shotsSeen:['one','two'],
  validation:{status:'passed'},failures:[],media:{decodeErrors:null,bytes:26,sha256:videoSha,video:{codec_name:'h264',nb_read_frames:'120',width:540,height:960,r_frame_rate:'30/1'},audio:{codec_name:'aac'}}};
 preview.media.bytes=Buffer.byteLength('synthetic bytes, not video');
 const review={schema:'video-creator.preview-review',version:1,status:'passed',method:'continuous-playback',reviewer:'fixture',summary:'synthetic declaration',
  placeholders:[],audioReview:'unreviewed',video:{path:'preview.mp4',sha256:videoSha},
  shots:shots.map(s=>({id:s.id,status:'passed',visibleAction:'observed action',meaning:'relationship',observation:'review note'})),
  joins:[{from:'one',to:'two',status:'passed',observation:'cut review'}]};
 const verify=async(p=preview,r=review,mutate=x=>x)=>{
  const evidenceSha=await put('evidence.json',p);
  await put('review.json',mutate({...r,evidence:{path:'evidence.json',sha256:evidenceSha}}));
  return verifyPreviewReview({project,reviewFile:'review.json',expected,bindingFor:preflightBinding,hashFile});
 };
 assert.equal((await verify()).status,'declared-passed');
 await assert.rejects(verify({...preview,window:{frames:[0,120]}}),/complete passed/);
 await assert.rejects(verify({...preview,settings:{...preview.settings,scale:1}}),/complete passed/);
 await assert.rejects(verify({...preview,inputs:{topic:{sha256:'b'.repeat(64)}}}),/stale/);
 await assert.rejects(verify({...preview,shotsSeen:['one']}),/every current shot/);
 await assert.rejects(verify({...preview,frames:119}),/media evidence/);
 await assert.rejects(verify(preview,{...review,placeholders:['two']}),/no placeholders/);
 await assert.rejects(verify(preview,{...review,method:'contact-sheet'}),/whole-sequence/);
 await assert.rejects(verify(preview,{...review,shots:review.shots.slice(0,1)}),/each shot/);
 await assert.rejects(verify(preview,{...review,joins:[]}),/adjacent shot/);
 await assert.rejects(verify(preview,{...review,video:{...review.video,path:'../preview.mp4'}}),/inside project/);
 await assert.rejects(verify(preview,review,r=>({...r,evidence:{...r.evidence,sha256:'c'.repeat(64)}})),/hash mismatch/);
 expected.presentation={theme:'visual-news'};
 const themed={...preview,presentation:{theme:'visual-news'}};
 await assert.rejects(verify(themed,review),/requires passed editorial/);
 await assert.rejects(verify(preview,{...review,editorial}),/theme evidence mismatch/);
 assert.equal((await verify(themed,{...review,editorial})).editorial.status,'declared-passed');
 delete expected.presentation;
 await put('project.json',{production_policy:'preview-review-v2'});
 await assert.rejects(verify(),/pinned motion audit/);
 const actualAudit={...motionAudit,videoSha256:videoSha};
 const auditSha=await put('motion.json',actualAudit);
 const withMotion={...review,motionAudit:{path:'motion.json',sha256:auditSha,reviews:motionRows}};
 assert.equal((await verify(preview,withMotion)).motionReview.status,'declared-reviewed');
 await assert.rejects(verify(preview,{...withMotion,motionAudit:{...withMotion.motionAudit,reviews:[]}}),/every motion interval/);
 await put('project.json',{production_policy:'preview-review-v3'});
 await assert.rejects(verify(preview,withMotion),/speech review requires every/);
 assert.equal((await verify(preview,{...withMotion,speechReview:speech})).speechReview.windows,5);
 await assert.rejects(verify({...preview,phrases:[]},{...withMotion,speechReview:speech}),/matching preview narration/);
 await put('project.json',{production_policy:'preview-review-v2'});
 await put('motion.json',{...actualAudit,lowChangeFraction:.6});
 await assert.rejects(verify(preview,withMotion),/motion audit hash mismatch/);
 await put('project.json',{});
 await writeFile(join(project,'preview.mp4'),'changed bytes');
 await assert.rejects(verify(),/video hash or size/);
 await put('project.json',{production_policy:'preview-review-v1'});
 await assert.rejects(requireProductionPreview({project,scale:1}),/production requires/);
 await assert.rejects(requireProductionPreview({project,scale:.5}),/production requires --plan and --preflight/);
 await assert.rejects(requireProductionPreview({project,scale:.5,plan:'plan.json'}),/production requires --plan and --preflight/);
 await assert.rejects(requireProductionPreview({project,scale:.5,preflight:'preflight.json'}),/production requires --plan and --preflight/);
 await assert.rejects(requireProductionPreview({project,scale:1,plan:'plan.json',preflight:'preflight.json'}),/production requires --preview-review/);
 await requireProductionPreview({project,scale:1,plan:'plan.json','preview-review':'review.json',preflight:'preflight.json'});
 await requireProductionPreview({project,scale:.5,plan:'plan.json',preflight:'preflight.json'});
 await requireProductionPreview({project,scale:1,'keys-only':true});
 await requireProductionPreview({project,scale:1,window:[0,1]});
 const digest=x=>createHash('sha256').update(x).digest('hex');
 const cfg={effective:{locale:'en-IN'},source:{locale:'request'},capabilities:{ready:true}};
 const raw=JSON.stringify(cfg),hash=digest(raw),rel='inputs/config-'+hash+'.json';
 await mkdir(join(project,'inputs'),{recursive:true});
 await writeFile(join(project,rel),raw);await writeFile(join(project,'inputs/topic.txt'),'fixture');
 const strict={initialization_policy:'checked-config-v1',production_policy:'preview-review-v3',
   config:{effective:cfg.effective,source:cfg.source,file:rel,sha256:hash},
   capabilities:{ready:true,report:cfg.capabilities,path:rel,sha256:hash},
   topic:{path:'inputs/topic.txt',sha256:digest('fixture')}};
 await put('project.json',strict);
 await requireProductionPreview({project,scale:1,'keys-only':true});
 await writeFile(join(project,rel),raw+' ');
 await assert.rejects(requireProductionPreview({project,scale:1,'keys-only':true}),/initialization evidence changed/);
 await writeFile(join(project,rel),raw);
 await put('project.json',{...strict,config:{...strict.config,effective:{locale:'hi-IN'}}});
 await assert.rejects(requireProductionPreview({project,scale:1,'keys-only':true}),/ledger mirror differs/);
 await put('project.json',{});
 await requireProductionPreview({project,scale:1});
 console.log('Preview review contract and production routing: 23 legacy checks plus 18 Visual News checks passed');
}finally{await rm(project,{recursive:true,force:true});}

{
 const project=await mkdtemp(join(tmpdir(),'vc-prototype-'));
 try{
  await mkdir(join(project,'visual','prototype'),{recursive:true});
  const clip='visual/prototype/video.mp4',ef='visual/prototype/video-evidence.json',rf='visual/prototype-review.json';
  // Synthetic bytes only: tests evidence binding and refusal, not decoding or quality.
  await writeFile(join(project,clip),'synthetic clip fixture');
  const videoSha=await hashFile(join(project,clip)),pin='a'.repeat(64);
  const settings={style:'paper-explainer',width:1080,height:1920,fps:30,scale:1,quality:90,captions:'artifact'};
  const inputs={topic:{sha256:pin},plan:{sha256:pin},captions:{sha256:pin},'captions-loader':{sha256:pin}};
  const plan={source:{sha256:pin},shots:[{id:'one',start:{seconds:0},end:{seconds:4}}]};
  const production={beats:{rows:[{id:'action',shot:'one',kind:'action',start:.5,end:2.5}]}};
  const ev={settings:{...settings,scale:.5},inputs,plan:plan.source,frames:120,output:[540,960],
   window:{frames:[0,90],start:0,duration:3},shotsSeen:['one'],failures:[],
   media:{sha256:videoSha,decodeErrors:null,video:{codec_name:'h264',width:540,height:960,nb_read_frames:'90'}}};
  await writeFile(join(project,ef),JSON.stringify(ev));
  const r={schema:'video-creator.prototype-review',version:1,verdict:'proceed',reviewer:'producer-critique',
   selectionReason:'Most demanding interaction between the lever and the support.',shot:'one',beat:'action',
   evidence:{path:ef,sha256:await hashFile(join(project,ef))},video:{path:clip,sha256:videoSha},defects:[],
   samples:[{frame:0,observation:'The copper lever rests against a pale stop.'},{frame:45,observation:'The lever turns around the dark pin.'},{frame:89,observation:'The opposite end reaches the lower support.'}],
   observations:{subject:'The copper lever has a visible pivot.',environment:'A rectangular base supports the dark pin.',actionOrEvidence:'The moving end travels toward the lower stop.',composition:'The support and moving end remain inside the shot.'}};
  const save=doc=>writeFile(join(project,rf),JSON.stringify(doc));
  const opts={project,manifest:{prototype_policy:'window-first-v1'},args:{},plan,production,inputs,settings,hashFile};
  await assert.rejects(()=>verifyPrototype(opts),/missing or linked prototype/);
  assert.equal(await verifyPrototype({...opts,args:{window:[0,3]}}),null);
  await save(r);
  assert.equal((await verifyPrototype(opts)).status,'declared-prototype-proceed');
  assert.equal((await verifyPrototype({...opts,settings:{...settings,scale:.5}})).shot,'one');
  const clean={...inputs};delete clean.captions;delete clean['captions-loader'];
  assert.equal((await verifyPrototype({...opts,settings:{...settings,captions:'off'},inputs:clean})).shot,'one');
  await assert.rejects(()=>verifyPrototype({...opts,inputs:{...inputs,topic:{sha256:'b'.repeat(64)}}}),/source, plan or configuration changed/);
  for(const [change,pattern] of [
   [{verdict:'revise'},/material defects/],[{defects:[{severity:'major',description:'The lever misses the actual support.'}]},/material defects/],
   [{beat:'wrong'},/representative measured action/],[{samples:r.samples.slice(0,1)},/sampled observations/],
   [{observations:{...r.observations,subject:'looks good'}},/concrete subject/],
   [{video:{...r.video,sha256:'b'.repeat(64)}},/stale prototype/]
  ]){await save({...r,...change});await assert.rejects(()=>verifyPrototype(opts),pattern);}
  await save(r);await writeFile(join(project,clip),'changed clip');await assert.rejects(()=>verifyPrototype(opts),/stale prototype/);
  console.log('P08 bounded prototype binding, stale source and unresolved defect refusal passed.');
 }finally{await rm(project,{recursive:true,force:true});}
}

{
 const project=await mkdtemp(join(tmpdir(),'vc-inspected-prototype-'));
 try{
  const out=join(project,'visual','prototype');await mkdir(out,{recursive:true});
  const clip=join(out,'video.mp4'),ef=join(out,'video-evidence.json'),rf=join(project,'visual','prototype-review.json');
  // Actual encoded diagnostic fixture: no native artwork qualification claim.
  const proc=spawnSync('ffmpeg',['-nostdin','-v','error','-y','-f','lavfi','-i','testsrc2=size=96x160:rate=10:duration=4',
   '-c:v','libx264','-pix_fmt','yuv420p',clip],{encoding:'utf8'});
  assert.equal(proc.status,0,proc.stderr);
  const pin='a'.repeat(64),videoSha=await hashFile(clip);
  const settings={style:'paper-explainer',width:192,height:320,fps:10,scale:1,quality:90,captions:'artifact'};
  const inputs={topic:{sha256:pin},plan:{sha256:pin}};
  const plan={source:{sha256:pin},shots:[{id:'neighbor',start:{seconds:0},end:{seconds:1}},
   {id:'representative',start:{seconds:1},end:{seconds:3}},{id:'after',start:{seconds:3},end:{seconds:4}}]};
  const production={beats:{rows:[{id:'work',shot:'representative',kind:'action',start:1.2,end:2.8}]}};
  const window={frames:[0,40],start:0,duration:4};
  assert.deepEqual(prototypeTarget(plan,production,window,10),{shot:'representative',beat:'work',frames:[12,28],samples:[12,19,27]});
  assert.equal(prototypeTarget(plan,production,{frames:[0,10]},10),null);
  assert.equal(prototypeTarget(plan,{beats:{rows:[]}},window,10).shot,'representative');
  const ev={settings:{...settings,scale:.5},inputs,plan:plan.source,frames:40,output:[96,160],window,
   shotsSeen:['neighbor','representative','after'],failures:[],media:{sha256:videoSha,decodeErrors:null,
   video:{codec_name:'h264',width:96,height:160,nb_read_frames:'40'}}};
  ev.prototypeInspection=await buildPrototypeInspection({project,out,video:clip,evidence:ev,plan,production,hashFile});
  assert.equal(ev.prototypeInspection.advisories.staticAction,false);
  assert.deepEqual(ev.prototypeInspection.samples.map(s=>s.frame),[12,19,27]);
  for(const s of ev.prototypeInspection.samples)assert.equal(await hashFile(join(project,s.file)),s.sha256);
  assert.equal(new Set(ev.prototypeInspection.samples.map(s=>s.sha256)).size,3);
  await writeFile(ef,JSON.stringify(ev));
  await writePrototypeTemplate({project,out,evidenceFile:ef,video:clip,evidence:ev,hashFile});
  const r=JSON.parse(await readFile(join(out,'prototype-inspection','review-template.json')));
  assert.equal(r.verdict,null);assert.equal(r.observations.subject.status,null);assert.equal(r.samples[0].observation,null);
  const opts={project,manifest:{prototype_policy:'window-first-v1',prototype_inspection_policy:PROTOTYPE_INSPECTION},args:{},plan,production,inputs,settings,hashFile};
  await writeFile(rf,JSON.stringify(r));await assert.rejects(()=>verifyPrototype(opts),/material defects/);
  Object.assign(r,{verdict:'proceed',reviewer:'producer-critique',selectionReason:'Exercise the measured action.',defects:[]});
  r.samples.forEach((s,i)=>s.observation=['Blocks at left.','Blocks change position.','Blocks at right.'][i]);
  for(const [k,o] of Object.entries(r.observations)){o.status='sufficient';o.observation='Fixture '+k;}
  await writeFile(rf,JSON.stringify(r));
  const result=await verifyPrototype(opts);
  assert.equal(result.inspection.policy,PROTOTYPE_INSPECTION);
  assert.equal(result.inspection.samples.length,3);
  const bad=structuredClone(r);bad.observations.environment.status='material-defect';
  await writeFile(rf,JSON.stringify(bad));await assert.rejects(()=>verifyPrototype(opts),/repair material deficiencies/);
  const wrong=structuredClone(r);wrong.samples[0].frame=0;
  await writeFile(rf,JSON.stringify(wrong));await assert.rejects(()=>verifyPrototype(opts),/selected interval/);
  await writeFile(rf,JSON.stringify(r));
  await writeFile(join(project,r.samples[0].file),'replaced sample');
  await assert.rejects(()=>verifyPrototype(opts),/sample missing, changed/);
  console.log('VQ03 actual encoded sample extraction, shot/action boundaries, blank template and deficiency refusal passed.');
 }finally{await rm(project,{recursive:true,force:true});}
}
