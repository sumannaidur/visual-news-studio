// RC.21 independent review records: the producing session cannot approve its own film, an accept must be consistent
// with the ratings and defects, comprehension is graded against the packet's answer key, and status follows the packet.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, rm, writeFile, readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validatePlannedArtworkReview,shortFormDirection, collectVisualReferences, ARTISTIC_RUBRIC, CRITERIA, recordReview, artisticStatus, INDEPENDENT, PACKET_SCHEMA, REVIEW_SCHEMA, validateCleanPreview, validateEvaluation, validateArtisticAcceptance, validateInspectionMethods, reviewHandoff, verifyPreviewAdmission,semanticWindows,validateSemanticReview,rubricSummary,sealFirstPass,validateFirstPass,validateIntegrityReview} from '../lib/review-packet.mjs';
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
  const p={schema:PACKET_SCHEMA,version:1,policy:INDEPENDENT,producerVerdict:null,status:'awaiting-independent-review',artisticRubric:ARTISTIC_RUBRIC,preview:{evidenceSha256:'a'.repeat(64),videoSha256:'b'.repeat(64)},files:[{path:'frames/one.png',sha256:'c'.repeat(64)}]};
  const raw=JSON.stringify(p);await writeFile(join(dir,path),raw);
  const manifest={review_policy:INDEPENDENT,preview_admission_policy:'review-before-capture-v1'};
  const r={schema:'video-creator.independent-review-record',version:1,packet:{path,sha256:sha(raw)},preview:p.preview,reviewer:{kind:'independent-session'},status:'revise',verdict:'revise',watched:{visual:'partial',audio:'unavailable',observations:[{file:p.files[0].path,sha256:p.files[0].sha256,observation:'The view shows the actual surroundings.'}]},defects:[],criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:4}]))};
  const put=()=>writeFile(join(dir,'visual/independent-review.json'),JSON.stringify(r)),check=()=>verifyPreviewAdmission({project:dir,packetFile:path,manifest});
  r.criteria.environment.rating=2;await put();await assert.rejects(check(),/materially deficient or missing visual ratings: environment/);
  r.criteria.environment.rating=4;r.criteria['sound-and-narration'].rating=2;await put();assert.equal((await check()).status,'reviewed-candidate');
 }finally{await rm(dir,{recursive:true,force:true});}
});

await ok('portrait short-form review uses existing contextual and final dispatch',async()=>{
 assert.equal(shortFormDirection({output:[540,960],duration:180}),true);
 assert.equal(shortFormDirection({output:[540,960],duration:180.01}),false);
 assert.equal(shortFormDirection({output:[960,540],duration:40}),false);
 const p={shortFormReview:true,files:[],preview:{video:'preview.mp4'}};
 const h=reviewHandoff(p,'visual/review-packet/packet.json',{compact:true});
 assert.match(h.contextualPass.instruction,/immediate truthful hook/);
 assert.match(h.finalPass.instruction,/natural sound closure/);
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
});


// O07 conservative exact decoded comparison and explicit provisional adoption.
import {unchangedRepairShots,mergeRepairObservations,repairSyncArgs} from '../lib/review-packet.mjs';
await ok('O07 timestamp preservation supports legacy and modern FFmpeg',async()=>{
 assert.deepEqual(repairSyncArgs('  -vsync              video sync method\n'),['-vsync','0']);
 assert.deepEqual(repairSyncArgs('  -vsync              deprecated\n  -fps_mode[:stream_specifier]  set framerate mode\n'),['-fps_mode','passthrough']);
 assert.deepEqual(repairSyncArgs('  -fps_mode     set framerate mode\n'),['-fps_mode','passthrough']);
 assert.throws(()=>repairSyncArgs('unrecognized option'),/no supported timestamp-preserving/);
});
await ok('O07 unchanged neighborhoods exclude changed scene and both neighbors',async()=>{
 const shots=Array.from({length:5},(_,i)=>({shot:'s'+i,start:i,end:i+1}));
 const a={header:'rgb24-clock',frames:Array.from({length:30},(_,i)=>'frame-'+i)};
 const b=structuredClone(a);b.frames[14]='changed';
 assert.deepEqual(unchangedRepairShots(shots,6,a,b,a,a),['s0','s4']);
 assert.deepEqual(unchangedRepairShots(shots,6,a,a,a,b),['s0','s4']);
 assert.deepEqual(unchangedRepairShots(shots,6,a,{...a,header:'different'},a,a),[]);
 assert.deepEqual(unchangedRepairShots(shots,6,a,{...a,frames:a.frames.slice(1)},a,a),[]);
});
await ok('O07 same reviewer adopts eligible provisional observations only',async()=>{
 const hash='a'.repeat(64),reviewer={kind:'independent-session',name:'reviewer'};
 const prior={reviewer,shotReview:[{shot:'s0',status:'passed',objects:[{id:'wall',observation:'Original note unchanged.'}]}],
  semanticReview:[{window:1,status:'explained',observation:'Original semantic note unchanged.'}],
  defects:[{where:'s1',severity:'major',description:'Missing supporting beam'}]};
 const scope={status:'provisional-repair-review-available',reviewer,priorRecord:'snapshot.json',priorRecordSha256:hash,reuseShots:['s0'],reuseWindows:[1]};
 const p={narration:[{shot:'s0'},{shot:'s1'}],files:[{path:'frames/current.png',role:'frame',sha256:hash}]};
 const r={verdict:'revise',reviewer,watched:{visual:'partial',blindObservations:[],observations:[{file:'frames/current.png',sha256:hash,observation:'A dark horizontal beam spans the two columns.'}]},
  criteria:{composition:{rating:4,notes:'Current view clearly exposes beam.'}},defects:[],
  shotReview:[{shot:'s1',status:'passed'}],semanticReview:[{window:2,status:'explained'}],
  repairReview:{priorRecord:'snapshot.json',priorRecordSha256:hash,shots:['s0'],windows:[1],findings:[
   {index:0,status:'resolved',file:'frames/current.png',sha256:hash,observation:'A dark horizontal beam spans the two columns.'}]}};
 const merged=mergeRepairObservations(r,scope,prior,p);
 assert.deepEqual(merged.shotReview,[prior.shotReview[0],r.shotReview[0]]);
 assert.deepEqual(merged.semanticReview,[prior.semanticReview[0],r.semanticReview[0]]);
 assert.deepEqual(merged.criteria,r.criteria);assert.deepEqual(merged.watched,r.watched);
 for(const change of [{verdict:'accept'},{reviewer:{...reviewer,name:'other'}},{firstPass:{}},{finalReview:{}},
  {repairReview:{...r.repairReview,shots:['s1']}},{repairReview:{...r.repairReview,findings:[]}},
  {repairReview:{...r.repairReview,findings:[{...r.repairReview.findings[0],status:'retained'}]}}])
  assert.throws(()=>mergeRepairObservations({...r,...change},scope,prior,p),/repair|finding/);
});


// O07 actual decoded-media integration fixture (technical only, not an artistic review).
import {repairScope} from '../lib/review-packet.mjs';
import {spawnSync} from 'node:child_process';
await ok('O07 actual decoded preview changes restrict reuse and preserve immutable provenance',async()=>{
 const root=await mkdtemp(join(tmpdir(),'vc-o07-repair-'));
 const hash=b=>createHash('sha256').update(b).digest('hex');
 const fileHash=async p=>hash(await readFile(join(root,p)));
 const put=async(p,v)=>{await mkdir(join(root,...p.split('/').slice(0,-1)),{recursive:true});await writeFile(join(root,p),JSON.stringify(v,null,2)+'\n');return fileHash(p);};
 const ff=(args,input)=>{const r=spawnSync('ffmpeg',['-nostdin','-v','error',...args],{input,encoding:'utf8',maxBuffer:1024*1024});assert.equal(r.status,0,r.stderr);};
 try{
  const manifest={review_policy:INDEPENDENT,review_integrity_policy:'sealed-first-pass-v1',plan_implementation_policy:'planned-artwork-v1',
   inspection_method_policy:'explicit-v1',stages:{'visual-production':{state:'running'}}};
  await put('project.json',manifest);
  const shots=Array.from({length:5},(_,i)=>({id:'s'+i,start:i,end:i+1}));
  const phrases=shots.map((s,i)=>({start:s.start,end:s.end,text:'Fixture phrase '+i}));
  const narration=shots.map((s,i)=>({shot:s.id,start:s.start,end:s.end,narration:phrases[i].text}));
  const directions=shots.map(s=>({shot:s.id,start:s.start,end:s.end,objects:[{id:'panel',asset:'panel',description:'Test panel'}]}));
  const artwork=directions.map(s=>({shot:s.shot,objects:s.objects.map(o=>({id:o.id,asset:o.asset}))}));
  const notes=['The crimson rectangle occupies the upper corner.','A golden panel sits above the dark base.',
    'Blue rectangular material extends between dark borders.','Green pigment fills the central rectangular patch.',
    'Violet bands surround the pale rectangular strip.'];
  async function fixture(name,changed){
   const dir='visual/'+name;await mkdir(join(root,dir),{recursive:true});
   const video=dir+'/video.mp4',raw=Buffer.alloc(30*32*32*3);
   for(let i=0;i<30;i++)for(let y=0;y<32;y++)for(let x=0;x<32;x++){
    const k=((i*32+y)*32+x)*3,inside=x>=4&&x<28&&y>=4&&y<28;
    raw[k]=inside?45+Math.floor(i/6)*28:16;raw[k+1]=inside?(changed&&i===14?220:70):16;raw[k+2]=inside?150:16;
   }
   ff(['-f','rawvideo','-pix_fmt','rgb24','-s','32x32','-r','6','-i','pipe:0','-f','lavfi','-i','anullsrc=r=16000:cl=mono','-t','5','-c:v','libx264','-pix_fmt','yuv444p','-qp','0','-g','1','-threads','1','-c:a','aac',join(root,video)],raw);
   const vsha=await fileHash(video),evidence=dir+'/video-evidence.json';
   const ev={settings:{captions:'off',scale:.5,fps:6},inputs:{topic:{sha256:hash(name)}},browser:'fixture',output:[32,32],frames:30,duration:5,
    media:{sha256:vsha},failures:[],shots,phrases,actionBeats:[],implementationPolicy:'planned-artwork-v1',plannedDirections:directions,plannedArtwork:artwork};
   const esha=await put(evidence,ev),files=[],moments=[],pages=[];
   for(let i=0;i<5;i++){
    const frame='frame-'+i+'.png',page='board-'+i+'.png';
    ff(['-i',join(root,video),'-vf','select=eq(n\\,'+(i*6+2)+')','-frames:v','1','-threads','1',join(root,dir,frame)]);
    ff(['-i',join(root,video),'-vf','select=eq(n\\,'+(i*6+1)+')+eq(n\\,'+(i*6+2)+')+eq(n\\,'+(i*6+4)+'),tile=3x1','-frames:v','1','-threads','1',join(root,dir,page)]);
    files.push({path:frame,role:'frame',sha256:await fileHash(dir+'/'+frame)});
    moments.push({kind:'shot',label:'s'+i,t:i+2/6,file:frame});
    pages.push({file:page,sha256:await fileHash(dir+'/'+page),rows:[{start:i,end:i+1,phrase:i+1,text:phrases[i].text,samples:[1,2,4].map(j=>({frame:i*6+j}))}]});
   }
   const board={schema:'video-creator.preview-storyboard',version:1,videoSha256:vsha,evidenceSha256:esha,pages,actionPages:[]};
   const boardPath=dir+'/storyboard.json',bsha=await put(boardPath,board);
   const preview={video,videoSha256:vsha,evidence,evidenceSha256:esha,duration:5,storyboard:{path:boardPath,sha256:bsha}};
   const packet={schema:PACKET_SCHEMA,version:1,policy:INDEPENDENT,producerVerdict:null,status:'awaiting-independent-review',
    evaluationPolicy:'clean-first-v1',integrityPolicy:'sealed-first-pass-v1',implementationPolicy:'planned-artwork-v1',
    preview,blind:{video,videoSha256:vsha,evidence,evidenceSha256:esha,questions:[]},narration,plannedDirections:directions,plannedArtwork:artwork,
    references:[],moments,files,semanticWindows:semanticWindows(ev,board),artisticRubric:ARTISTIC_RUBRIC};
   const packetFile=dir+'/packet.json',packetSha256=await put(packetFile,packet);
   return {packet,packetFile,packetSha256};
  }
  const old=await fixture('old',false),current=await fixture('current',true);
  const reviewer={kind:'independent-session',name:'fixture',context:'Synthetic regression fixture, no real artistic verdict.'};
  const reviewFor=(f,ids)=>({schema:REVIEW_SCHEMA,version:1,packet:{sha256:f.packetSha256},reviewer,verdict:'revise',
   criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:4,notes:'Technical fixture only'}])),
   watched:{visual:'partial',audio:'unavailable',inspection:{visual:'sampled-frames',audio:'unavailable',scope:'Synthetic fixture frame observations only'},blindObservations:[],
    observations:[{file:'frame-2.png',sha256:f.packet.files[2].sha256,observation:notes[2]}]},
   defects:[],shotReview:ids.map(i=>({shot:'s'+i,status:'passed',frame:'frame-'+i+'.png',sha256:f.packet.files[i].sha256,
    subjectEnvironment:notes[i],meaning:notes[i],compositionContinuity:notes[i],
    objects:[{id:'panel',status:'present',file:'frame-'+i+'.png',sha256:f.packet.files[i].sha256,seconds:i+2/6,observation:notes[i]}]})),
   semanticReview:ids.map(i=>({window:i+1,status:'explained',frames:[i*6+2],observation:notes[i],meaning:'Fixture visual relationship '+i}))});
  const prior=reviewFor(old,[0,1,3,4]);prior.defects=[{where:'s2',severity:'major',description:'Missing central panel'}];
  await put('prior-review.json',prior);
  const saved=await recordReview({project:root,packetFile:old.packetFile,reviewFile:'prior-review.json'});
  const recordSha=await fileHash('visual/independent-review.json'),priorRecord='visual/review-records/'+recordSha+'.json';
  const args={project:root,packetFile:current.packetFile,priorRecord},scope=(await repairScope(args)).result;
  assert.equal(scope.status,'provisional-repair-review-available',scope.reason);assert.deepEqual(scope.reuseShots,['s0','s4']);assert.deepEqual(scope.reuseWindows,[1,5]);
  const fresh=reviewFor(current,[1,2,3]);fresh.repairReview={priorRecord,priorRecordSha256:recordSha,shots:['s0','s4'],windows:[1,5],
   findings:[{index:0,status:'resolved',file:'frame-2.png',sha256:current.packet.files[2].sha256,observation:notes[2]}]};
  await put('fresh-review.json',fresh);
  const merged=await recordReview({project:root,packetFile:current.packetFile,reviewFile:'fresh-review.json'});
  assert.deepEqual(merged.shotReview.map(s=>s.shot),shots.map(s=>s.id));assert.equal(merged.semanticReview.length,5);
  assert.equal(merged.status,'revise');assert.equal(merged.comprehension,null);assert.equal(merged.repairReview.priorRecordSha256,recordSha);
  assert.equal(await fileHash(priorRecord),recordSha);assert.equal(saved.verdict,'revise');
  await assert.rejects(repairScope(args),/latest immutable/);
 }finally{await rm(root,{recursive:true,force:true});}
});
