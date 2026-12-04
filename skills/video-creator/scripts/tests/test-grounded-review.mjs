// RC.20 grounded preview review contract. Synthetic declarations exercise the verifier only;
// they do not establish viewing, meaning or artistic quality.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyPreviewReview,speechReviewWindows,isGroundedObservation,verifyGroundedNotes,verifyFrameAuditResolution} from '../lib/preview-review.mjs';
import {hashFile,preflightBinding} from '../render.mjs';

// 1. Observation grounding: RC.18 families and narration copies fail; specific descriptions pass.
for(const [v,c] of [['Early state of the spacecraft at 3.2 seconds.',''],['Observed opening initial state at frame 23 in action-001.png',''],
 ['Spacecraft visible, caption legible, state progressed.','spacecraft'],['The regulator releases steam when pressure rises','the regulator releases steam when pressure rises']])
 assert.equal(isGroundedObservation(v,c),false,v);
for(const [v,c] of [['At frame 23 the left solar panel crosses the blue limb; its right edge remains inside the circular outline.','spacecraft swings past Earth'],
 ['The regulator weight lifts and a white steam plume rises from the vent.','the regulator releases steam when pressure rises'],['ಉಪಗ್ರಹದ ಎಡ ಸೌರಫಲಕ ಭೂಮಿಯ ಅಂಚನ್ನು ದಾಟುತ್ತದೆ','']])
 assert.equal(isGroundedObservation(v,c),true,v);
// A slot-filled sentence skeleton reused across many samples is rejected even with real nouns.
const templated=Array.from({length:8},(_,i)=>({text:`The red handle sits left of the ${['pot','lid','valve','burner','flame','vent','weight','gasket'][i]} near frame ${i*10}`,context:['pot','lid','valve','burner','flame','vent','weight','gasket'][i],where:'w'+i,sample:true}));
assert.throws(()=>verifyGroundedNotes(templated),/templated review/);
assert.equal(verifyGroundedNotes(templated.slice(0,3)).notes,3);

// 2. Pixel contradictions are fatal regardless of the notes.
const row=(start,end,phrase,text)=>({start,end,phrase,text,samples:[.05,.5,.95].map(u=>{const t=start+(end-start)*u,frame=Math.floor(t*30);return {requestedSeconds:t,frame,frameSeconds:frame/30};})});
const actionBoard={pages:[{rows:[row(0,2,1,'a'),row(2,4,2,'b')]}],actionPages:[{rows:[{beat:'lift',start:.5,end:1.5,samples:[{frame:16},{frame:30},{frame:44}]}]}]};
const baseAudit={schema:'video-creator.preview-frame-audit',version:1,status:'advisory-only',windows:[{window:1,static:false,emptyFraction:.2},{window:2,static:false,emptyFraction:.3}],
 actions:[{beat:'lift',static:false}],findings:[],sparseShare:0};
assert.equal(verifyFrameAuditResolution(baseAudit,{resolutions:[]},{board:actionBoard}).status,'declared-resolved');
assert.throws(()=>verifyFrameAuditResolution({...baseAudit,actions:[{beat:'lift',static:true}]},{resolutions:[]},{board:actionBoard}),/action beat lift/);
assert.throws(()=>verifyFrameAuditResolution({...baseAudit,actions:[{beat:'other',static:false}]},{resolutions:[]},{board:actionBoard}),/does not match the storyboard/);
assert.throws(()=>verifyFrameAuditResolution({...baseAudit,windows:[{window:1,static:true},{window:2,static:false}]},{resolutions:[]},{board:actionBoard,speechReview:{windows:[{mode:'action'},{mode:'evidence'}]}}),/declared as action/);
assert.equal(verifyFrameAuditResolution({...baseAudit,windows:[{window:1,static:true},{window:2,static:false}]},{resolutions:[]},{board:actionBoard,speechReview:{windows:[{mode:'evidence'},{mode:'action'}]}}).status,'declared-resolved');
assert.throws(()=>verifyFrameAuditResolution({...baseAudit,sparseShare:.5},{resolutions:[]},{board:actionBoard}),/sparse compositions cover 50%/);
const finding={id:'sparse-001',kind:'sparse-composition',windows:[1],start:0,end:2,emptyFraction:.7};
assert.throws(()=>verifyFrameAuditResolution({...baseAudit,findings:[finding]},{resolutions:[]},{board:actionBoard}),/ordered intentional resolution/);
assert.throws(()=>verifyFrameAuditResolution({...baseAudit,findings:[finding]},{resolutions:[{finding:'sparse-001',disposition:'repaired',observation:'x'}]},{board:actionBoard}),/ordered intentional resolution/);

// 3. Full verifier path for a grounded subject-neutral project.
const project=await mkdtemp(join(tmpdir(),'vc-grounded-review-'));
try{
 const put=async(name,doc)=>{const p=join(project,name);await writeFile(p,typeof doc==='string'?doc:JSON.stringify(doc));return hashFile(p);};
 await mkdir(join(project,'board'));
 const shots=[{id:'cooker-kitchen',start:0,end:2},{id:'regulator-cutaway',start:2,end:4}];
 const phrases=[{start:.2,end:1.2,text:'Steam builds inside the sealed cooker'},{start:1.5,end:3.8,text:'The regulator lifts and releases steam'}];
 const expected={inputs:{topic:{sha256:'a'.repeat(64)}},settings:{width:1080,height:1920,scale:1,fps:30,quality:95},browser:'Chrome/test',duration:4,shots,phrases};
 expected.preflight={binding:preflightBinding(expected)};
 await put('preview.mp4','synthetic bytes, not video');
 const videoSha=await hashFile(join(project,'preview.mp4'));
 const preview={...expected,settings:{...expected.settings,scale:.5},output:[540,960],frames:120,shotsSeen:shots.map(s=>s.id),validation:{status:'passed'},failures:[],
  media:{decodeErrors:null,bytes:Buffer.byteLength('synthetic bytes, not video'),sha256:videoSha,video:{codec_name:'h264',nb_read_frames:'120',width:540,height:960,r_frame_rate:'30/1'},audio:{codec_name:'aac'}}};
 const evidenceSha=await put('evidence.json',preview);
 const windows=speechReviewWindows(phrases,4);
 const pageSha=await put('board/sheet-001.png','synthetic page bytes');
 const rows=windows.map(w=>{const r=row(w.start,w.end,w.phrase,w.text);return {...r,distinctFrames:new Set(r.samples.map(s=>s.frame)).size};});
 const board={schema:'video-creator.preview-storyboard',version:1,status:'captured-not-reviewed',videoSha256:videoSha,evidenceSha256:evidenceSha,fps:30,frames:120,windows:rows.length,pages:[{file:'sheet-001.png',sha256:pageSha,rows}]};
 const boardSha=await put('board/storyboard.json',board);
 const audit={schema:'video-creator.preview-frame-audit',version:1,status:'advisory-only',videoSha256:videoSha,storyboardSha256:boardSha,fps:30,
  windows:rows.map((r,i)=>({window:i+1,frames:r.samples.map(s=>s.frame),static:i===0,emptyFraction:i===0?.7:.25})),actions:[],
  findings:[{id:'sparse-001',kind:'sparse-composition',windows:[1],start:0,end:rows[0].end,emptyFraction:.7,opening:true,ending:false}],sparseShare:.05};
 const auditSha=await put('frame-audit.json',audit);
 const motionAudit={schema:'video-creator.preview-motion-audit',version:1,status:'advisory-only',videoSha256:videoSha,sampleRate:5,comparisonCount:19,lowChangeFraction:.1,reviewIntervals:[]};
 const motionSha=await put('motion.json',motionAudit);
 const look=['Blue enamel cooker body sits on the left burner with a black handle pointing right','Pressure gauge needle rests at zero beside a closed brass whistle',
  'Cutaway wall shows bubbles rising from the base water layer toward the lid gasket','Brass weight tilts upward and a thin white plume escapes from the vent stem',
  'Kitchen tiles darken slightly while the plume widens above the cooker lid','Final frame keeps the open vent and settled weight centred above the burner flame',
  'Orange flame ring glows under the cooker base while the counter edge frames the bottom','Steel lid locks under both side lugs with the gasket edge drawn in grey',
  'Gauge needle has swung to the green band while two bubbles burst under the lid','Weight drops back onto the stem and the steam plume thins into wisps'];
 let k=0;const next=()=>look[k++%look.length]+' '+k;
 const speech={version:1,status:'passed',windows:windows.map((w,i)=>({...w,status:'passed',mode:i===0?'continuity':'evidence',subject:'Pressure cooker body and regulator weight',source:'Paper kitchen hero plate',
  alignment:'Drawn state matches spoken proposition: '+(w.text||'pause '+i),holdReason:'Viewer reads the gauge and vent position before the cutaway '+i,
  samples:[{seconds:w.start+(w.end-w.start)*.1,observation:next()},{seconds:w.start+(w.end-w.start)*.9,observation:next()}]}))};
 const editorial={version:1,status:'passed',opening:{status:'passed',samples:[{seconds:.1,observation:'Blue enamel cooker on a lit burner fills the lower half of the kitchen frame'},{seconds:1.5,observation:'Gauge needle climbs from zero while a faint shimmer rises at the vent stem'}],
  audienceQuestion:'Why does sealed water cook rice faster than an open pot',stakes:'Everyday cooking time and fuel cost in a home kitchen',visualRead:'Cooker silhouette, burner flame and gauge read first at phone size',spokenHook:'First phrase lands as the gauge needle begins moving'},
  shots:shots.map((s,i)=>({id:s.id,status:'passed',subject:'Cooker body with regulator weight '+i,composition:'Cooker centred with burner flame below and tiles behind '+i,progression:'Gauge needle advances toward the green band '+i,accuracy:'Pressure rise described without exact kilopascal values '+i})),
  payoff:{status:'passed',seconds:3.6,observation:'Weight resettles on the vent stem while the gauge needle eases back toward zero'}};
 const review={schema:'video-creator.preview-review',version:1,status:'passed',method:'storyboard-frames',reviewer:'fixture critic',summary:'Kitchen hero view then regulator cutaway with gauge, plume and weight changes',
  placeholders:[],audioReview:'unreviewed',video:{path:'preview.mp4',sha256:videoSha},evidence:{path:'evidence.json',sha256:evidenceSha},
  storyboard:{path:'board/storyboard.json',sha256:boardSha,verdicts:rows.map((_,i)=>({window:i+1,verdict:'pass'}))},
  motionAudit:{path:'motion.json',sha256:motionSha,reviews:[]},speechReview:speech,editorial,
  shots:[{id:shots[0].id,status:'passed',visibleAction:'Burner flame ignites under the blue cooker base',meaning:'Heat input begins',observation:'Flame ring appears under the cooker and the gauge needle starts to climb'},
   {id:shots[1].id,status:'passed',visibleAction:'Brass weight lifts off the vent stem in cutaway',meaning:'Pressure limit reached',observation:'Cutaway wall opens and the weight rises above a white plume'}],
  joins:[{from:shots[0].id,to:shots[1].id,status:'passed',observation:'Same blue cooker body slides into the cutaway with handle still pointing right'}],
  frameAudit:{path:'frame-audit.json',sha256:auditSha,resolutions:[{finding:'sparse-001',disposition:'intentional',observation:'Opening fades up from warm tile wall before the cooker enters from the right edge'}]}};
 await put('project.json',{scene_contract:'subject-neutral-v1',production_policy:'preview-review-v3',review_grounding:'frame-audit-v1'});
 const same=async()=>structuredClone(audit);
 const verify=async(r=review,recompute=same)=>{await put('review.json',r);return verifyPreviewReview({project,reviewFile:'review.json',expected,bindingFor:preflightBinding,hashFile,recomputeFrameAudit:recompute});};
 const ok=await verify();
 assert.equal(ok.frameAudit.status,'declared-resolved');
 assert.equal(ok.frameAudit.sha256,auditSha);
 await assert.rejects(verify({...review,frameAudit:undefined}),/pinned frame audit/);
 await assert.rejects(verify(review,null),/re-derivation/);
 await assert.rejects(verify(review,async()=>({...structuredClone(audit),findings:[]})),/does not match a re-derivation/);
 await assert.rejects(verify({...review,frameAudit:{...review.frameAudit,resolutions:[]}}),/ordered intentional resolution/);
 await assert.rejects(verify({...review,speechReview:{...speech,windows:speech.windows.map((w,i)=>i===0?{...w,mode:'action'}:w)}}),/declared as action/);
 await assert.rejects(verify({...review,speechReview:{...speech,windows:speech.windows.map((w,i)=>i===2?{...w,samples:[{...w.samples[0],observation:'Early state of the cooker at 1.6 seconds'},w.samples[1]]}:w)}}),/restates metadata/);
 await assert.rejects(verify({...review,shots:[{...review.shots[0],observation:'Shot shows steam builds inside the sealed cooker clearly'},review.shots[1]]}),/restates metadata/);
 // The policy is opt-in per project; an unknown value is refused, and absent keeps the pinned RC.19 behaviour.
 await put('project.json',{scene_contract:'subject-neutral-v1',production_policy:'preview-review-v3',review_grounding:'something-else'});
 await assert.rejects(verify(),/unknown review grounding/);
 await put('project.json',{scene_contract:'subject-neutral-v1',production_policy:'preview-review-v3'});
 assert.equal((await verify({...review,frameAudit:undefined})).frameAudit,undefined);
 console.log('grounded review: notes grounding, skeleton templates, pixel contradictions, re-derivation and resolutions enforced (12 contract checks)');
}finally{await rm(project,{recursive:true,force:true});}
