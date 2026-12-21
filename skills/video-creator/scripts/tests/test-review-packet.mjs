// RC.21 independent review records: the producing session cannot approve its own film, an accept must be consistent
// with the ratings and defects, comprehension is graded against the packet's answer key, and status follows the packet.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile, readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateActionEvidence,buildPacket,REPAIR_POLICY,materialRepairFindings,compareRepairSnapshots,captureRepairSnapshot,verifyRepairHistory,SUBMISSION_POLICY,RESPONSE_POLICY,reviewResponseTemplates,finalResponseTemplate,preserveReviewerSubmission,verifyReviewerSubmission,packetMoments,validatePlannedArtworkReview,shortFormDirection, collectVisualReferences, ARTISTIC_RUBRIC, CRITERIA, recordReview, artisticStatus, INDEPENDENT, PACKET_SCHEMA, REVIEW_SCHEMA, validateCleanPreview, validateEvaluation, validateArtisticAcceptance, validateInspectionMethods, reviewHandoff, verifyPreviewAdmission,semanticWindows,validateSemanticReview,rubricSummary,sealFirstPass,validateFirstPass,validateIntegrityReview} from '../lib/review-packet.mjs';
import {requireProductionPreview} from '../lib/preview-review.mjs';

const root = await mkdtemp(join(tmpdir(), 'vc-review-')), sha = b => createHash('sha256').update(b).digest('hex');
let passed = 0; const ok = async (name, fn) => { await fn(); passed++; console.log('PASS ' + name); };
try {
  await mkdir(join(root, 'visual/review-packet'), {recursive: true});
  await writeFile(join(root, 'visual/review-packet/answer-key.json'), JSON.stringify({key: ['b', 'a']}));
  const packet = JSON.stringify({schema: PACKET_SCHEMA, version: 1, policy: INDEPENDENT, producerVerdict: null, status: 'awaiting-independent-review',
    preview: {videoSha256: 'v'.repeat(64)}, files: [{path: 'answer-key.json', role: 'answer-key', sha256: 'x'}]});
  await writeFile(join(root, 'visual/review-packet/packet.json'), packet);
  const base = (over = {}) => ({schema: REVIEW_SCHEMA, version: 1, packet: {sha256: sha(packet)}, reviewer: {kind: 'independent-session', name: 'fresh session', context: 'watched the packet clips and frames without the production chat'},
    criteria: Object.fromEntries(CRITERIA.map(c => [c, {rating: 4, notes: 'seen in clips'}])), defects: [], verdict: 'accept', comprehension: {answers: ['b', 'c']}, ...over});
  const record = async r => { await writeFile(join(root, 'review.json'), JSON.stringify(r)); return recordReview({project: root, packetFile: 'visual/review-packet/packet.json', reviewFile: 'review.json'}); };
  await ok('no review yet means candidate, not accepted', async () => assert.equal((await artisticStatus(root)).status, 'candidate'));
  await ok('the producing session cannot review its own film', async () => assert.rejects(record(base({reviewer: {kind: 'producer', name: 'me', context: 'I made this film myself'}})), /cannot review its own film/));
  await ok('a review for another packet is refused', async () => assert.rejects(record(base({packet: {sha256: '0'.repeat(64)}})), /not for this packet/));
  await ok('accept with a blocker defect is refused', async () => assert.rejects(record(base({defects: [{severity: 'blocker', where: 'shot pass 30 s', description: 'frame is black'}]})), /inconsistent/));
  await ok('accept with a criterion below 3 is refused', async () => { const r = base(); r.criteria.lighting.rating = 2; await assert.rejects(record(r), /inconsistent/); });
  await ok('every criterion needs a rating and notes', async () => { const r = base(); delete r.criteria.animation; await assert.rejects(record(r), /animation/); });
  await ok('revise is recorded with defects and graded comprehension', async () => {
    const rec = await record(base({verdict: 'revise', defects: [{severity: 'major', where: 'pass', description: 'dark'}]}));
    assert.equal(rec.status, 'revise'); assert.deepEqual(rec.comprehension, {correct: 1, total: 2}); assert.match(rec.limitations, /cannot verify/);
  });
  await ok('a consistent accept becomes accepted for this packet only', async () => {
    await record(base()); assert.equal((await artisticStatus(root, sha(packet))).status, 'accepted');
    assert.equal((await artisticStatus(root, 'f'.repeat(64))).status, 'candidate');
  });
} finally { await rm(root, {recursive: true, force: true}); }
const ev={inputs:{topic:{sha256:'t'},captions:{sha256:'c'}},settings:{captions:'artifact',scale:.5},browser:'b',duration:2,frames:60,shots:[]};
const clean={...ev,inputs:{topic:{sha256:'t'}},settings:{captions:'off',scale:.5},media:{sha256:'v'},failures:[]};
await ok('clean preview must match native source and clock',async()=>{
 validateCleanPreview(ev,clean,'v');
 assert.throws(()=>validateCleanPreview(ev,{...clean,settings:ev.settings},'v'),/no-captions/);
 assert.throws(()=>validateCleanPreview(ev,{...clean,inputs:{topic:{sha256:'different'}}},'v'),/does not match/);
});
await ok('paired clean preview binds the same captured source and encoded clock',async()=>{
 const h='a'.repeat(64),v='b'.repeat(64),e='c'.repeat(64),src={...ev,output:[540,960],settings:{...ev.settings,fps:30},media:{sha256:h},checkpoint:{configHash:h},cleanCapture:{method:'same-frame-overlay-v1',videoSha256:v,evidenceSha256:e,frames:60}};
 const companion={schema:'video-creator.clean-preview',version:1,method:'same-frame-overlay-v1',sourceVideoSha256:h,sourceConfigHash:h,frames:60,duration:2,failures:[],media:{sha256:v,audio:null,video:{codec_name:'h264',pix_fmt:'yuv420p',nb_read_frames:'60',r_frame_rate:'30/1',width:540,height:960}}};
 validateCleanPreview(src,companion,v,e);
 assert.throws(()=>validateCleanPreview(src,companion,v,h),/paired clean preview/);
 assert.throws(()=>validateCleanPreview(src,{...companion,frames:59},v,e),/paired clean preview/);
 assert.throws(()=>validateCleanPreview(src,{...companion,sourceConfigHash:v},v,e),/paired clean preview/);
});
await ok('accept cannot omit playback, listening or actual clip observations',async()=>{
 const p={files:[{path:'clips/opening.mp4',sha256:'x'}],clips:[{file:'clips/opening.mp4'}],blind:{questions:[{question:1}]}};
 const r={verdict:'accept',watched:{visual:'continuous-playback',audio:'listened',visualStory:'The object moves into the opening.',audioNotes:'The narrator is clear at the opening.',blindObservations:[{question:1,observation:'An object enters a narrow opening.'}],observations:[{file:'clips/opening.mp4',sha256:'x',observation:'The object enters from the left.'}]}};
 validateEvaluation(p,r);
 assert.throws(()=>validateEvaluation(p,{...r,watched:null}),/explicit viewing/);
 assert.throws(()=>validateEvaluation(p,{...r,watched:{...r.watched,audio:'unavailable'}}),/accept needs/);
 assert.throws(()=>validateEvaluation(p,{...r,watched:{...r.watched,observations:[]}}),/accept needs/);
});
await ok('material defects and missing observed shot or final delivery block acceptance',async()=>{
 const p={narration:[{shot:'s1'}],moments:[{kind:'shot',label:'s1',file:'frame.png'}],files:[{path:'frame.png',sha256:'x'}]};
 const r={verdict:'accept',defects:[],shotReview:[{shot:'s1',status:'passed',frame:'frame.png',sha256:'x',subjectEnvironment:'Subject inside its working environment.',meaning:'Visible relationship explains the result.',compositionContinuity:'Same subject remains in the frame.'}],actionReview:[],finalReview:{video:'audio/final.mp4',videoSha256:'a'.repeat(64),visual:'continuous-playback',audio:'listened',visualNotes:'Actual full resolution inspected.',audioNotes:'Music and narration inspected.'}};
 validateArtisticAcceptance(p,r);
 assert.throws(()=>validateArtisticAcceptance(p,{...r,defects:[{severity:'major'}]}),/major or blocker/);
 assert.throws(()=>validateArtisticAcceptance(p,{...r,shotReview:[]}),/review every shot/);
 assert.throws(()=>validateArtisticAcceptance(p,{...r,finalReview:null}),/final mixed video/);
});
console.log(`${passed} passed, 0 failed, 0 skipped`);

const inspected={visual:'continuous-playback',audio:'listened',inspection:{visual:'continuous-video',audio:'audio-playback',scope:'Entire sequence with audible soundtrack.'}};
validateInspectionMethods({verdict:'accept',watched:inspected,finalReview:inspected});
assert.throws(()=>validateInspectionMethods({verdict:'accept',watched:{...inspected,inspection:{...inspected.inspection,visual:'sampled-frames'}},finalReview:inspected}),/contradicts/);
validateInspectionMethods({verdict:'revise',watched:{visual:'partial',audio:'unavailable',inspection:{visual:'sampled-frames',audio:'measurements-only',scope:'One decoded frame per second; no listening.'}}});
console.log('P07.5 inspection declaration consistency passed');

await ok('review handoff separates blind and contextual evidence without answer key',async()=>{
 const p={blind:{sequence:'blind/sequence.mp4'},preview:{video:'visual/preview/video.mp4'},files:[
  {path:'blind/START.md',role:'blind-instructions'},{path:'blind/image-001.png',role:'blind-frame'},
  {path:'private/answer-key.json',role:'answer-key'},{path:'frames/01-shot.png',role:'frame'},
  {path:'comprehension.json',role:'comprehension'}]};
 const h=reviewHandoff(p,'visual/review-packet/packet.json');
 assert.deepEqual(h.firstPass.paths,['visual/review-packet/blind']);
 assert.ok(h.contextualPass.paths.includes('visual/review-packet/frames/01-shot.png'));
 assert.ok(h.contextualPass.paths.includes('visual/preview/video.mp4'));
 assert.ok(!h.contextualPass.paths.some(x=>x.includes('private/')||x.includes('answer-key')));
 const compact=reviewHandoff(p,'visual/review-packet/packet.json',{compact:true});
 assert.equal(compact.contextualPass.artifactIndex,'visual/review-packet/packet.json');
 assert.ok(!compact.contextualPass.paths.includes('visual/review-packet/frames/01-shot.png'));
 assert.equal(reviewHandoff({...p,blind:null},'packet.json').firstPass,null);
 assert.match(h.finalPass.instruction,/before recording acceptance/);
 assert.match(h.unavailable,/retain candidate/);
});

await ok('P08.9.7B.2 full capture waits for current provisional findings; diagnostics and legacy are unchanged',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'vc-admission-'));
 try{
  const path='visual/review-packet/packet.json', record='visual/independent-review.json';
  await mkdir(join(dir,'visual/review-packet'),{recursive:true});
  const p={schema:PACKET_SCHEMA,version:1,policy:INDEPENDENT,producerVerdict:null,status:'awaiting-independent-review',
    preview:{evidenceSha256:'a'.repeat(64),videoSha256:'b'.repeat(64)},files:[{path:'frames/one.png',sha256:'c'.repeat(64)}]};
  const raw=JSON.stringify(p);
  await writeFile(join(dir,path),raw);
  const manifest={production_policy:'preview-review-v3',review_policy:INDEPENDENT,preview_admission_policy:'review-before-capture-v1'};
  await writeFile(join(dir,'project.json'),JSON.stringify(manifest));
  const a={project:dir,scale:1,plan:'plan.json',preflight:'preflight.json','review-packet':path};
  const check=(extra={})=>verifyPreviewAdmission({project:dir,packetFile:path,manifest,...extra});
  await assert.rejects(requireProductionPreview(a),/current independent preview findings required/);
  await requireProductionPreview({...a,scale:.5,'review-packet':undefined});
  await requireProductionPreview({...a,'keys-only':true});
  assert.equal(await check({manifest:{review_policy:INDEPENDENT}}),null);
  await assert.rejects(check({manifest:{...manifest,config:{effective:{realistic_environments:true}}},
    unavailableReason:'Host has no independent review capability.'}),/independent preview inspection/);
  await assert.rejects(check({unavailableReason:'pending'}),/current independent/);
  assert.equal((await check({unavailableReason:'Host has no independent review capability.'})).status,'review-unavailable-candidate');
  const r={schema:'video-creator.independent-review-record',version:1,packet:{path,sha256:sha(raw)},preview:p.preview,
    reviewer:{kind:'independent-session'},status:'revise',verdict:'revise',
    watched:{visual:'partial',audio:'unavailable',observations:[{file:p.files[0].path,sha256:p.files[0].sha256,observation:'The subject occupies the visible working area.'}]},defects:[]};
  const put=async value=>writeFile(join(dir,record),JSON.stringify(value));
  await put({...r,defects:[{severity:'major',where:'first shot',description:'Critical object obscured'}]});
  await assert.rejects(check(),/unresolved major or blocker/);
  await assert.rejects(check({unavailableReason:'Host could not continue review.'}),/cannot override/);
  await put({...r,packet:{path,sha256:'f'.repeat(64)}});
  await assert.rejects(check(),/not for the current packet/);
  await put({...r,watched:{...r.watched,observations:[]}});
  await assert.rejects(check(),/actual observed preview/);
  await put({...r,reviewer:{kind:'producer'}});
  await assert.rejects(check(),/invalid recorded/);
  await put({...r,defects:[{severity:'minor',where:'first shot',description:'Small nonessential detail'}]});
  const accepted=await check();
  assert.equal(accepted.status,'reviewed-candidate');
  assert.equal(accepted.minorDefects,1);
  assert.equal(accepted.recordSha256,sha(await readFile(join(dir,record))));
  assert.equal(accepted.recordPath,'visual/review-records/'+accepted.recordSha256+'.json');
  const immutable=await readFile(join(dir,accepted.recordPath));
  await put({...r,defects:[]});
  assert.deepEqual(await readFile(join(dir,accepted.recordPath)),immutable);
  const refreshed=await check();
  assert.notEqual(refreshed.recordSha256,accepted.recordSha256);
  await requireProductionPreview(a);
  await writeFile(join(dir,path),JSON.stringify({...p,changed:true}));
  await assert.rejects(requireProductionPreview(a),/not for the current packet/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

await ok('TP2-C semantic window evidence and common rubric',async()=>{
 const ev={duration:2,frames:60,phrases:[{start:0,end:2,text:'The valve releases pressure.'}]};
 const board={pages:[{rows:[{start:0,end:2,phrase:1,text:'The valve releases pressure.',samples:[{frame:0},{frame:30},{frame:59}]}]}]};
 // Derive actual phrase indexing from the canonical speech clock, not a second implementation.
 const {speechReviewWindows}=await import('../lib/preview-review.mjs');
 const w=speechReviewWindows(ev.phrases,ev.duration)[0];
 Object.assign(board.pages[0].rows[0],{phrase:w.phrase,text:w.text,start:w.start,end:w.end});
 const p={semanticWindows:semanticWindows(ev,board)};
 const row={window:1,status:'explained',frames:[0,30,59],observation:'A brass spindle rises above the circular seat and a white plume exits the narrow gap.',meaning:'The opened passage lets the trapped vapor escape.'};
 assert.equal(validateSemanticReview(p,{verdict:'accept',semanticReview:[row]}).complete,true);
 assert.throws(()=>validateSemanticReview(p,{verdict:'accept',semanticReview:[{...row,frames:[60]}]}),/storyboard samples/);
 assert.throws(()=>validateSemanticReview(p,{verdict:'accept',semanticReview:[{...row,status:'missing'}]}),/unresolved semantic/);
 assert.throws(()=>validateSemanticReview(p,{verdict:'accept',semanticReview:[]}),/every semantic/);
 assert.equal(validateSemanticReview(p,{verdict:'revise'}).complete,false);
 const ratings=Object.fromEntries(CRITERIA.map(c=>[c,{rating:4,notes:'fixture'}]));
 const review={criteria:ratings,defects:[],verdict:'accept',watched:{visual:'continuous-playback',audio:'listened'},finalReview:{visual:'continuous-playback',audio:'listened'}};
 assert.equal(rubricSummary(review).scoreOutOf10,8);
 assert.equal(rubricSummary(review).qualificationCandidate,true);
 assert.equal(rubricSummary({...review,watched:{visual:'partial',audio:'unavailable'}}).qualificationCandidate,false);
 assert.equal(rubricSummary({...review,defects:[{severity:'major'}]}).qualificationCandidate,false);
 console.log('TP2-C semantic evidence coverage and common rating conversion passed');
});

await ok('P05 sealed first pass refuses changed responses and incomplete blind evidence',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vc-first-pass-'));
 try{
  await mkdir(join(root,'packet','blind'),{recursive:true});
  const img=Buffer.from('fixture image bytes'),video=Buffer.from('fixture video bytes');
  await writeFile(join(root,'packet','blind','image.png'),img);
  await writeFile(join(root,'packet','blind','sequence.mp4'),video);
  const p={integrityPolicy:'sealed-first-pass-v1',blind:{questions:[{question:1,frame:'blind/image.png'}]},files:[{path:'blind/image.png',role:'blind-frame',sha256:sha(img)},{path:'blind/sequence.mp4',role:'blind-sequence',sha256:sha(video)}]};
  const raw=JSON.stringify(p);await writeFile(join(root,'packet','packet.json'),raw);
  const f={schema:'video-creator.blind-first-pass',version:1,packetSha256:sha(raw),reviewer:{kind:'owner',name:'reader'},method:'sampled-frames',contextSeen:false,story:'A brass valve lifts from a circular seat.',observations:[{question:1,sha256:sha(img),observation:'A narrow brass spindle rises above a circular seat.'}]};
  const seal=async v=>{await writeFile(join(root,'first.json'),JSON.stringify(v));return sealFirstPass({project:root,packetFile:'packet/packet.json',firstPassFile:'first.json'});};
  const pin=await seal(f);assert.equal(pin.packetSha256,sha(raw));
  assert.equal((await seal(f)).sha256,pin.sha256);
  await assert.rejects(seal({...f,story:'A steel wheel turns inside a rectangular housing.'}),/already sealed/);
  assert.throws(()=>validateFirstPass(p,{...f,contextSeen:true}),/blind inspection/);
  assert.throws(()=>validateFirstPass(p,{...f,observations:[]}),/every anonymous/);
  const review={verdict:'revise',reviewer:f.reviewer,watched:{blindObservations:f.observations}};
  validateIntegrityReview(p,review,f);
  assert.throws(()=>validateIntegrityReview(p,{...review,verdict:'accept'},f),/continuous blind playback/);
  assert.throws(()=>validateIntegrityReview(p,{...review,watched:{blindObservations:[{question:1,observation:'Different response'}]}},f),/changed/);
 }finally{await rm(root,{recursive:true,force:true});}
});

await ok('existing visual references auto-discovered, same basenames retained, stale hashes refused',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'vc-refs-'));
 try{
  const out=join(dir,'packet'),pin=async()=>{};
  assert.deepEqual(await collectVisualReferences(dir,out,null,pin),[]);
  for(const name of ['research/a','research/b'])await mkdir(join(dir,name),{recursive:true});
  await writeFile(join(dir,'research/a/view.jpg'),'first');await writeFile(join(dir,'research/b/view.jpg'),'second');
  const rows=['a','b'].map((n,j)=>({title:n,url:'https://example.com/'+n,license:'reference only',file:'research/'+n+'/view.jpg',sha256:sha(j?'second':'first'),notes:'actual scene context'}));
  const mf=join(dir,'research/visual-references.json');await writeFile(mf,JSON.stringify(rows));
  const pins=[];const refs=await collectVisualReferences(dir,out,null,async(p,role)=>pins.push({p,role}));
  assert.equal(refs.length,2);assert.equal(pins.length,2);assert.notEqual(refs[0].file,refs[1].file);
  assert.equal(await readFile(join(out,refs[0].file),'utf8'),'first');assert.equal(await readFile(join(out,refs[1].file),'utf8'),'second');
  assert.deepEqual(await collectVisualReferences(dir,out,'research/visual-references.json',pin),refs);
  rows[0].sha256='0'.repeat(64);await writeFile(mf,JSON.stringify(rows));
  await assert.rejects(collectVisualReferences(dir,out,null,pin),/visual reference hash mismatch/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
await ok('rubric-bearing provisional review cannot clear capture with deficient visual ratings',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'vc-rubric-admission-'));
 try{
  const path='visual/review-packet/packet.json';await mkdir(join(dir,'visual/review-packet'),{recursive:true});
  const p={schema:PACKET_SCHEMA,version:1,policy:INDEPENDENT,producerVerdict:null,status:'awaiting-independent-review',artisticRubric:ARTISTIC_RUBRIC,semanticWindows:[{window:1,frames:[1,2,3],phrase:1,text:'The journey begins.'}],preview:{evidenceSha256:'a'.repeat(64),videoSha256:'b'.repeat(64)},files:[{path:'frames/one.png',sha256:'c'.repeat(64)}]};
  const raw=JSON.stringify(p);await writeFile(join(dir,path),raw);
  const manifest={review_policy:INDEPENDENT,preview_admission_policy:'review-before-capture-v1'};
  const r={schema:'video-creator.independent-review-record',version:1,packet:{path,sha256:sha(raw)},preview:p.preview,reviewer:{kind:'independent-session'},status:'revise',verdict:'revise',watched:{visual:'partial',audio:'unavailable',observations:[{file:p.files[0].path,sha256:p.files[0].sha256,observation:'The view shows the actual surroundings.'}]},defects:[],criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:4}]))};
  const put=()=>writeFile(join(dir,'visual/independent-review.json'),JSON.stringify(r)),check=()=>verifyPreviewAdmission({project:dir,packetFile:path,manifest});
  r.criteria.environment.rating=2;await put();await assert.rejects(check(),/materially deficient or missing visual ratings: environment/);
  r.criteria.environment.rating=4;r.criteria['sound-and-narration'].rating=2;
  await put();await assert.rejects(check(),/resolve every semantic/);
  for(const status of ['missing','partial','unreviewed','explained']){
   r.semanticReview=[{window:1,frames:[2],status,observation:'The animal steps onto the shore next to a marker.',meaning:'The shore marks the start of its journey.'}];
   await put();
   const findings=materialRepairFindings(r,p);
   assert.equal(findings.length,['missing','partial'].includes(status)?1:0);
   if(status!=='explained')await assert.rejects(check(),/resolve every semantic/);
  }
  assert.equal((await check()).status,'reviewed-candidate');
 }finally{await rm(dir,{recursive:true,force:true});}
});

await ok('portrait short-form review uses existing contextual and final dispatch',async()=>{
 assert.equal(shortFormDirection({output:[540,960],duration:180}),true);
 assert.equal(shortFormDirection({output:[540,960],duration:180.01}),false);
 assert.equal(shortFormDirection({output:[960,540],duration:40}),false);
 const p={shortFormReview:true,files:[],preview:{video:'preview.mp4'},diagnostics:{similarStaging:[{start:2,end:9}]}};
 assert.match(reviewHandoff(p,'packet.json',{compact:true}).contextualPass.instruction,/2–9 s/);
 const h=reviewHandoff(p,'visual/review-packet/packet.json',{compact:true});
 assert.match(h.contextualPass.instruction,/immediate truthful hook/);
 assert.match(h.finalPass.instruction,/natural sound closure/);
 assert.match(h.contextualPass.instruction,/weakest observed passage by timestamp/);
 assert.match(h.finalPass.instruction,/repeated information/);
 const moments=packetMoments({duration:2,frames:60,settings:{fps:30},shots:[]});
 assert.equal(moments.find(m=>m.label==='first frame').t,0);
 const last=moments.find(m=>m.label==='last frame').t;
 assert.ok(last<=59/30&&last>58/30);
 assert.ok(moments.some(m=>m.label==='closing image'));
 const tiny=packetMoments({duration:1/30,frames:1,settings:{fps:30}});
 assert.ok(tiny.every(m=>m.t===0));
 assert.doesNotMatch(reviewHandoff({...p,shortFormReview:false},'packet.json').contextualPass.instruction,/immediate truthful hook/);
});

await ok('P05 planned object review requires decoded in-shot evidence and complete artwork before capture',async()=>{
 const hash='a'.repeat(64);
 const p={implementationPolicy:'planned-artwork-v1',plannedDirections:[{shot:'one',start:0,end:2,objects:[{id:'wall',asset:'building',description:'Masonry facade'},{id:'wheel',asset:'tire',description:'Rubber wheel'}]}],
   preview:{video:'preview.mp4',videoSha256:hash},moments:[{file:'frames/one.png',t:1}],files:[{path:'frames/one.png',sha256:hash}]};
 const r={verdict:'revise',shotReview:[{shot:'one',status:'passed',subjectEnvironment:'Two named elements in the same scene.',meaning:'The parts demonstrate their relationship.',compositionContinuity:'The close view retains both parts.',objects:[
  {id:'wall',status:'present',file:'frames/one.png',sha256:hash,seconds:1,observation:'Cream bricks surround two recessed rectangular openings.'},
  {id:'wheel',status:'present',file:'frames/one.png',sha256:hash,seconds:1,observation:'Dark tread surrounds a silver hub and six radial spokes.'}
 ]}]};
 assert.equal(validatePlannedArtworkReview(p,r,{complete:true}).present,2);
 const bad=structuredClone(r);bad.shotReview[0].objects.pop();
 assert.equal(validatePlannedArtworkReview(p,bad).status,'incomplete');
 assert.throws(()=>validatePlannedArtworkReview(p,bad,{complete:true}),/unresolved planned artwork/);
 for(const change of [{seconds:2},{sha256:'b'.repeat(64)},{observation:'Looks good'},{file:'other.png'}]){
  const b=structuredClone(r);Object.assign(b.shotReview[0].objects[0],change);
  assert.throws(()=>validatePlannedArtworkReview(p,b),/actual in-shot preview evidence/);
 }
 const missing=structuredClone(r);missing.shotReview[0].objects[0].status='missing';
 assert.throws(()=>validatePlannedArtworkReview(p,missing,{complete:true}),/unresolved planned artwork/);
 const watched=structuredClone(r);Object.assign(watched.shotReview[0].objects[0],{file:'preview.mp4',seconds:.5});
 assert.throws(()=>validatePlannedArtworkReview(p,watched),/actual in-shot/);
 watched.watched={visual:'continuous-playback',inspection:{visual:'continuous-video'}};
 assert.equal(validatePlannedArtworkReview(p,watched,{complete:true}).present,2);
 assert.equal(validatePlannedArtworkReview({},r),null);
 p.plannedDirections[0].direction={viewpoint:'Rear three-quarter view'};
 const view=reviewResponseTemplates({...p,narration:[{shot:'one'}]},hash).contextual.shotReview[0];
 assert.equal(view.viewpointMatch,null);
 assert.throws(()=>validatePlannedArtworkReview(p,r,{complete:true}),/planned viewpoint/);
 r.shotReview[0].viewpointMatch=false;
 assert.throws(()=>validatePlannedArtworkReview(p,r,{complete:true}),/planned viewpoint/);
 assert.equal(materialRepairFindings(r,p)[0].shot,'one');
 r.shotReview[0].viewpointMatch=true;
 assert.equal(validatePlannedArtworkReview(p,r,{complete:true}).present,2);
 p.realisticEnvironments=true;
 assert.equal(reviewResponseTemplates({...p,narration:[{shot:'one'}]},hash).contextual.shotReview[0].realismMatch,null);
 assert.throws(()=>validatePlannedArtworkReview(p,r,{complete:true}),/realistic environment/);
 r.shotReview[0].realismMatch=false;
 assert.throws(()=>validatePlannedArtworkReview(p,r,{complete:true}),/realistic environment/);
 assert.equal(materialRepairFindings(r,p)[0].shot,'one');
 r.shotReview[0].realismMatch=true;
 assert.equal(validatePlannedArtworkReview(p,r,{complete:true}).present,2);
});

await ok('VQ01 first reviewer response survives a refused capture and status-only retry',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vc-original-review-'));
 try{
  const packetPath='visual/review-packet/packet.json';
  await mkdir(join(root,'visual/review-packet'),{recursive:true});
  const p={schema:PACKET_SCHEMA,version:1,policy:INDEPENDENT,producerVerdict:null,status:'awaiting-independent-review',
    submissionPolicy:SUBMISSION_POLICY,preview:{evidenceSha256:'a'.repeat(64),videoSha256:'b'.repeat(64)},
    files:[{path:'frames/one.png',sha256:'c'.repeat(64)}]};
  const packet=JSON.stringify(p);await writeFile(join(root,packetPath),packet);
  const manifest={review_policy:INDEPENDENT,preview_admission_policy:'review-before-capture-v1',review_submission_policy:SUBMISSION_POLICY};
  await writeFile(join(root,'project.json'),JSON.stringify(manifest));
  const r={schema:REVIEW_SCHEMA,version:1,packet:{sha256:sha(packet)},
    reviewer:{kind:'independent-session',name:'reviewer',context:'Viewed actual supplied preview media'},
    verdict:'revise',criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:4,notes:'Observed actual media'}])),
    defects:[{severity:'major',where:'open',description:'Unresolved illustration'}],
    watched:{visual:'partial',audio:'unavailable',observations:[{file:p.files[0].path,sha256:p.files[0].sha256,observation:'The focal object is hidden behind the foreground shape.'}]},
    shotReview:[{shot:'open',status:'revise'}]};
  const input=async value=>{await writeFile(join(root,'review.json'),JSON.stringify(value));return recordReview({project:root,packetFile:packetPath,reviewFile:'review.json'});};
  const raw=Buffer.from(JSON.stringify(r));
  const receipt=await preserveReviewerSubmission(root,p,raw,r);
  assert.equal(receipt.sha256,sha(raw));
  const rec=await input(r);
  const check=()=>verifyPreviewAdmission({project:root,packetFile:packetPath,manifest});
  await assert.rejects(check(),/unresolved major/);
  const changed={...r,defects:[],shotReview:[{shot:'open',status:'passed'}]};
  await assert.rejects(input(changed),/original reviewer submission differs/);
  assert.deepEqual(await readFile(join(root,receipt.path)),raw);
  const forged={...rec,defects:[]};
  await writeFile(join(root,'visual/independent-review.json'),JSON.stringify(forged));
  await assert.rejects(check(),/judgments differ/);
  await rm(join(root,'visual/independent-review.json'));
  await assert.rejects(verifyPreviewAdmission({project:root,packetFile:packetPath,manifest,unavailableReason:'Reviewer no longer available'}),/cannot erase/);
  await assert.rejects(preserveReviewerSubmission(root,p,Buffer.from(JSON.stringify({...changed,packet:{sha256:'f'.repeat(64)}})),{...changed,packet:{sha256:'f'.repeat(64)}}),/original reviewer submission differs/);
  const fresh={...p,preview:{...p.preview,videoSha256:'d'.repeat(64)}};
  const clean={...r,defects:[],shotReview:[{shot:'open',status:'passed'}]};
  const cleanReceipt=await preserveReviewerSubmission(root,fresh,Buffer.from(JSON.stringify(clean)),clean);
  assert.notEqual(cleanReceipt.path,receipt.path);
  const final={...clean,verdict:'accept',finalReview:{video:'audio/final.mp4',videoSha256:'e'.repeat(64)}};
  await assert.rejects(preserveReviewerSubmission(root,fresh,Buffer.from(JSON.stringify({...final,shotReview:[{shot:'open',status:'revise'}]})),{...final,shotReview:[{shot:'open',status:'revise'}]}),/retain the original/);
  const finalReceipt=await preserveReviewerSubmission(root,fresh,Buffer.from(JSON.stringify(final)),final);
  assert.equal(finalReceipt.phase,'final');
  // The observed Antigravity failure had no major defect in the list: the
  // unresolved shot status itself was the admission blocker.
  const exact={...p,implementationPolicy:'planned-artwork-v1',preview:{...p.preview,videoSha256:'f'.repeat(64)},
    moments:[{file:'frames/one.png',t:1}],plannedDirections:[{shot:'open',start:0,end:2,objects:[{id:'wheel',asset:'tire',description:'Rubber wheel'}]}]};
  const exactBytes=JSON.stringify(exact);
  await writeFile(join(root,packetPath),exactBytes);
  const statusOnly={...r,packet:{sha256:sha(exactBytes)},defects:[],shotReview:[{shot:'open',status:'revise',
    subjectEnvironment:'The visible vehicle occupies the foreground area.',meaning:'The view communicates the vehicle moving toward the site.',
    compositionContinuity:'The camera keeps the wheel and road in view.',objects:[{id:'wheel',status:'present',file:'frames/one.png',sha256:'c'.repeat(64),seconds:1,observation:'Dark tread surrounds a silver hub and six radial spokes.'}]}]};
  await input(statusOnly);
  await assert.rejects(check(),/unresolved planned artwork or direction open/);
  const flip=structuredClone(statusOnly);flip.shotReview[0].status='passed';
  await assert.rejects(input(flip),/original reviewer submission differs/);
  const statusRecord=JSON.parse(await readFile(join(root,'visual/independent-review.json')));
  assert.equal(statusRecord.shotReview[0].status,'revise');
  await assert.rejects(preserveReviewerSubmission(root,p,Buffer.from(JSON.stringify({...r,finalReview:final.finalReview})),{...r,finalReview:final.finalReview}),/known material/);
 }finally{await rm(root,{recursive:true,force:true});}
});

await ok('VQ02 concise multilingual notes are evidence-bound without lexical padding',async()=>{
 const h='a'.repeat(64), p={responsePolicy:RESPONSE_POLICY,
  implementationPolicy:'planned-artwork-v1',plannedDirections:[{shot:'one',start:0,end:2,objects:[{id:'wheel',asset:'tire',description:'Rubber wheel'}]}],
  preview:{video:'preview.mp4',videoSha256:h},moments:[{file:'frames/one.png',t:1}],files:[{path:'frames/one.png',sha256:h}],
  semanticWindows:[{window:1,phrase:1,text:'Wheel turns',frames:[0,30,59]},{window:2,phrase:2,text:'Wheel turns',frames:[60,90,119]}]};
 const r={verdict:'revise',shotReview:[{shot:'one',status:'passed',subjectEnvironment:'Wheel on road.',meaning:'Turns.',compositionContinuity:'Same view.',
  objects:[{id:'wheel',status:'present',file:'frames/one.png',sha256:h,seconds:1,observation:'ಚಕ್ರ ತಿರುಗುತ್ತದೆ'}]}]};
 assert.equal(validatePlannedArtworkReview(p,r,{complete:true}).present,1);
 assert.throws(()=>validatePlannedArtworkReview({...p,responsePolicy:undefined},r,{complete:true}),/planned object observation/);
 const wrong=structuredClone(r);wrong.shotReview[0].objects[0].sha256='b'.repeat(64);
 assert.throws(()=>validatePlannedArtworkReview(p,wrong,{complete:true}),/actual in-shot/);
 const blank=structuredClone(r);blank.shotReview[0].objects[0].observation=' ';
 assert.throws(()=>validatePlannedArtworkReview(p,blank,{complete:true}),/actual in-shot/);
 const sem={verdict:'accept',semanticReview:[{window:1,status:'explained',frames:[30],observation:'Wheel turns',meaning:'Rotation'},{window:2,status:'explained',frames:[90],observation:'Wheel turns',meaning:'Rotation'}]};
 assert.equal(validateSemanticReview(p,sem).complete,true);
 const changed=structuredClone(p);changed.semanticWindows[1].text='The axle stops.';
 const copied=structuredClone(sem);copied.semanticReview[1].meaning='ROTATION!';
 assert.throws(()=>validateSemanticReview(changed,copied),/copied explanation/);
 copied.semanticReview[1].meaning='The rim coasts as the axle stops.';
 assert.equal(validateSemanticReview(changed,copied).complete,true);
 const bad=structuredClone(sem);bad.semanticReview[1].frames=[30];
 assert.throws(()=>validateSemanticReview(p,bad),/storyboard samples/);
 const missing=structuredClone(sem);missing.semanticReview[1].status='missing';
 assert.throws(()=>validateSemanticReview(p,missing),/unresolved semantic/);
});

await ok('VQ02 templates provide factual metadata without inventing judgments or exposing the key',async()=>{
 const h='a'.repeat(64),p={responsePolicy:RESPONSE_POLICY,submissionPolicy:SUBMISSION_POLICY,integrityPolicy:'sealed-first-pass-v1',
  preview:{video:'preview.mp4',videoSha256:h},blind:{questions:[{question:1,frame:'blind/image-001.png'}]},
  files:[{path:'blind/image-001.png',role:'blind-frame',sha256:h},{path:'frames/one.png',sha256:h},{path:'clips/one.mp4',sha256:h},{path:'private/answer-key.json',role:'answer-key',sha256:h}],
  moments:[{kind:'shot',label:'one',file:'frames/one.png',t:1}],narration:[{shot:'one',narration:'A wheel rotates.'}],clips:[{file:'clips/one.mp4'}],
  semanticWindows:[{window:1,frames:[0,30,59]}]};
 const t=reviewResponseTemplates(p,h);
 assert.equal(t.blind.observations[0].sha256,h);
 assert.equal(t.contextual.shotReview[0].sha256,h);
 assert.equal(t.contextual.watched.observations[0].sha256,h);
 assert.equal(t.contextual.criteria.environment.rating,null);
 assert.equal(t.contextual.verdict,null);assert.equal(t.contextual.defects,null);
 assert.equal(t.contextual.shotReview[0].status,null);
 assert.deepEqual(t.contextual.comprehension.answers,[null]);
 assert.doesNotMatch(JSON.stringify(t.blind),/wheel|narration|answer-key|clips/);
 assert.throws(()=>validateFirstPass(p,t.blind),/original observations/);
 const f={...t.blind,reviewer:{kind:'independent-session',name:'reviewer'},method:'sampled-frames',contextSeen:false,story:'Wheel turns.',observations:[{question:1,sha256:h,observation:'A wheel.'}]};
 validateFirstPass(p,f);
 const sealed=reviewResponseTemplates(p,h,f,{path:'visual/first-pass/'+h+'.json',sha256:h}).contextual;
 assert.deepEqual(sealed.watched.blindObservations,[{question:1,observation:'A wheel.'}]);
 assert.equal(sealed.firstPass.sha256,h);
 assert.equal(sealed.reviewer.name,'reviewer');
 assert.equal(sealed.watched.visual,null);
 assert.equal(sealed.verdict,null);
 const handoff=reviewHandoff(p,'visual/review-packet/packet.json',{compact:true});
 assert.equal(handoff.firstPass.responseTemplate,'visual/review-packet/blind/response-template.json');
 assert.ok(handoff.contextualPass.paths.includes('visual/review-packet/response-template.json'));
 assert.ok(!handoff.contextualPass.paths.some(x=>x.includes('answer-key')));
 const dir=await mkdtemp(join(tmpdir(),'vc-final-template-'));
 try{
  await mkdir(join(dir,'visual'),{recursive:true});
  const raw=JSON.stringify(p), packetPath='visual/packet.json';await writeFile(join(dir,packetPath),raw);
  const prior={...sealed,packet:{sha256:sha(raw)},verdict:'revise',defects:[],criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:4,notes:'Observed'}]))};
  await preserveReviewerSubmission(dir,p,Buffer.from(JSON.stringify(prior)),prior);
  const video='visual/final.mp4',media=Buffer.from('test bytes');await writeFile(join(dir,video),media);
  await writeFile(join(dir,'project.json'),JSON.stringify({stages:{sound:{state:'completed',outputs:[{path:video,sha256:sha(media)}]}}}));
  const final=await finalResponseTemplate({project:dir,packetFile:packetPath,video});
  assert.deepEqual(final.watched,prior.watched);assert.deepEqual(final.shotReview,prior.shotReview);
  assert.equal(final.finalReview.videoSha256,sha(media));assert.equal(final.finalReview.audio,null);
  assert.equal(final.criteria.environment.rating,null);assert.equal(final.verdict,null);
  await writeFile(join(dir,video),'changed bytes');
  await assert.rejects(finalResponseTemplate({project:dir,packetFile:packetPath,video}),/completed sound-stage/);
 }finally{await rm(dir,{recursive:true,force:true});}
});

await ok('VQ06 source and stage samples must both change for a known scoped visual finding',async()=>{
 const h='a'.repeat(64),v=n=>Buffer.alloc(96*96*3,n).toString('base64'),
 row=(shot,n)=>({shot,frames:[0,1,2],samples:[v(n),v(n),v(n)]});
 const prior={policy:REPAIR_POLICY,sources:{topic:h,plan:h},shots:[row('open',20),row('close',30)]};
 const changed={...prior,sources:{...prior.sources,topic:'b'.repeat(64)},shots:[row('open',20),row('close',90)]};
 const p={plannedDirections:[{shot:'open'},{shot:'close'}],artisticRubric:{}};
 const f=materialRepairFindings({defects:[],shotReview:[{shot:'open',status:'revise'}]},p);
 assert.equal(f[0].shot,'open');
 assert.throws(()=>compareRepairSnapshots(prior,prior,f),/changed production source/);
 assert.throws(()=>compareRepairSnapshots(prior,changed,f),/no observed stage-sample change in shot open/);
 const small={...changed,shots:[row('open',20),row('close',30)]};
 assert.throws(()=>compareRepairSnapshots(prior,small,f),/no observed stage-sample change/);
 const fixed={...changed,shots:[row('open',90),row('close',30)]};
 assert.deepEqual(compareRepairSnapshots(prior,fixed,f).changedShots,['open']);
 const audio=materialRepairFindings({defects:[{where:'audio',description:'Clipped narration',severity:'major'}]},p);
 assert.equal(audio[0].visual,false);
 assert.deepEqual(compareRepairSnapshots(prior,{...prior,sources:{...prior.sources,audio:'c'.repeat(64)}},audio).changedShots,[]);
 const noShot={...prior,sources:{...prior.sources,plan:'d'.repeat(64)},shots:[row('replacement',40),row('close',30)]};
 assert.deepEqual(compareRepairSnapshots(prior,noShot,f).removed,['open']);
 assert.equal(materialRepairFindings({defects:[{where:'open',severity:'minor',description:'Small blemish'}]},p).length,0);
});

await ok('VQ06 actual decoded RGB evidence and preserved repair history survive new packet and unavailable-review attempt',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vc-repair-history-'));
 try{
  const dir=join(root,'visual','packet');await mkdir(join(dir,'private'),{recursive:true});
  const h='a'.repeat(64),manifest={review_policy:INDEPENDENT,preview_admission_policy:'review-before-capture-v1',review_submission_policy:SUBMISSION_POLICY,review_repair_policy:REPAIR_POLICY};
  await writeFile(join(root,'project.json'),JSON.stringify(manifest));
  function media(path,color){
   const x=spawnSync('ffmpeg',['-nostdin','-v','error','-y','-f','lavfi','-i','color=c='+color+':s=96x96:r=5:d=2','-c:v','libx264','-pix_fmt','yuv420p',path],{encoding:'utf8'});
   assert.equal(x.status,0,x.stderr);
  }
  const before=join(root,'visual','before.mp4'),after=join(root,'visual','after.mp4');media(before,'red');media(after,'blue');
  const ev={settings:{fps:5},frames:10,shots:[{id:'open',start:0,end:2}],inputs:{topic:{sha256:h},plan:{sha256:h}}};
  const makePacket=async (video,ev,previewSha)=>{
   const evPath='visual/preview-evidence.json',evRaw=JSON.stringify(ev);
   await writeFile(join(root,evPath),evRaw);
   const snap=await captureRepairSnapshot(root,ev,video);
   assert.deepEqual(snap.shots[0].frames,[0,4,9]);
   assert.equal(Buffer.from(snap.shots[0].samples[0],'base64').length,96*96*3);
   const sb=JSON.stringify(snap),pin={path:'private/repair-samples.json',role:'repair-samples',sha256:sha(sb)};
   await writeFile(join(dir,pin.path),sb);
   const p={schema:PACKET_SCHEMA,version:1,policy:INDEPENDENT,producerVerdict:null,status:'awaiting-independent-review',
    submissionPolicy:SUBMISSION_POLICY,repairPolicy:REPAIR_POLICY,repairEvidence:pin,
    preview:{evidence:evPath,evidenceSha256:sha(evRaw),videoSha256:previewSha},
    files:[pin,{path:'frames/one.png',sha256:h}],plannedDirections:[{shot:'open'}]};
   const pf=join(dir,'packet.json');
   p.repairHistory=await verifyRepairHistory(root,p,pf);
   const raw=JSON.stringify(p);await writeFile(pf,raw);
   return {p,pf,raw,snap};
  };
  const first=await makePacket(before,ev,'b'.repeat(64));
  const r={schema:REVIEW_SCHEMA,version:1,packet:{sha256:sha(first.raw)},
   reviewer:{kind:'independent-session',name:'reviewer',context:'Viewed actual supplied preview media'},verdict:'revise',
   criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:4,notes:'Observed actual media'}])),
   defects:[{severity:'major',where:'open',description:'Incorrect red surface'}],
   watched:{visual:'partial',audio:'unavailable',observations:[{file:'frames/one.png',sha256:h,observation:'Red surface.'}]}};
  const input='visual/response.json';await writeFile(join(root,input),JSON.stringify(r));
  await recordReview({project:root,packetFile:first.pf,reviewFile:input});
  const baseline='visual/reviewer-submissions/'+'b'.repeat(64)+'/repair-context.json';
  const retained=JSON.parse(await readFile(join(root,baseline),'utf8'));
  assert.equal(retained.findings[0].where,'open');
  await assert.rejects(makePacket(after,ev,'c'.repeat(64)),/changed production source/);
  const changed={...ev,inputs:{...ev.inputs,topic:{sha256:'d'.repeat(64)}}};
  await assert.rejects(makePacket(before,changed,'c'.repeat(64)),/no observed stage-sample change/);
  const fresh=await makePacket(after,changed,'c'.repeat(64));
  assert.deepEqual(fresh.p.repairHistory[0].changedShots,['open']);
  await rm(join(root,'visual/independent-review.json'));
  await assert.rejects(verifyPreviewAdmission({project:root,packetFile:fresh.pf,manifest,unavailableReason:'Reviewer unavailable now'}),/cannot erase prior defects/);
  await writeFile(join(root,baseline),JSON.stringify({...retained,findings:[]}));
  await assert.rejects(verifyRepairHistory(root,fresh.p,fresh.pf),/differ from original reviewer response/);
 }finally{await rm(root,{recursive:true,force:true});}
});

await ok('VQ07 identical review moments share extraction without dropping evidence roles',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vc-packet-reuse-'));
 try{
  const dir=join(root,'visual');await mkdir(dir);
  const video=join(dir,'preview.mp4');
  const made=spawnSync('ffmpeg',['-v','error','-nostdin','-y','-f','lavfi','-i','testsrc2=s=96x160:r=10:d=2','-c:v','libx264','-pix_fmt','yuv420p',video],{encoding:'utf8'});
  assert.equal(made.status,0,made.stderr);
  const evidence={settings:{scale:.5,fps:10},duration:2,frames:20,failures:[],
   media:{sha256:sha(await readFile(video))},shots:[{id:'first',start:0,end:1},{id:'last',start:1,end:2}],
   phrases:[{start:0,end:1,text:'First'},{start:1,end:2,text:'Second'}]};
  const ep=join(dir,'preview-evidence.json');await writeFile(ep,JSON.stringify(evidence));
  const result=await buildPacket({project:root,evidence:ep,video,seed:'reuse-fixture'});
  const p=result.packet,folder=join(root,'visual','review-packet');
  assert.equal(result.work.extractedMomentFrames+result.work.reusedMomentExtractions,p.moments.length);
  assert.ok(result.work.reusedMomentExtractions>=1);
  const same=p.moments.filter(m=>m.t===.5);
  assert.equal(same.length,2);assert.notEqual(same[0].file,same[1].file);
  assert.deepEqual(await readFile(join(folder,same[0].file)),await readFile(join(folder,same[1].file)));
  for(const pin of p.files)assert.equal(sha(await readFile(join(folder,pin.path))),pin.sha256);
 }finally{await rm(root,{recursive:true,force:true});}
});

await ok('provisional actions require distinct pinned evidence before capture',async()=>{
 const moments=['before','during','after'].map((state,i)=>({kind:'mechanism',label:'lift '+state,file:i+'.png'}));
 const files=moments.map((m,i)=>({path:m.file,sha256:String(i).repeat(64)}));
 const p={moments,files};
 const r={actionReview:moments.map((m,i)=>({label:m.label,frame:m.file,sha256:files[i].sha256,status:'passed',
  observation:['The box rests on the floor','Hands lift the box','The box rests on the shelf'][i]}))};
 validateActionEvidence(p,r);
 assert.throws(()=>validateActionEvidence(p,{}),/review each/);
 const last=r.actionReview[2];
 last.status='revise';
 assert.throws(()=>validateActionEvidence(p,r),/unresolved actual/);
 assert.equal(materialRepairFindings(r,p)[0].where,'lift after');
 last.status='passed';
 last.observation='  HANDS   lift the box ';
 assert.throws(()=>validateActionEvidence(p,r),/distinct/);
});
