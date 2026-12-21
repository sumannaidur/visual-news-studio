// RC.21 independent review architecture (projects with review_policy "independent-v1").
//
// Separates four things that earlier releases mixed together:
//   1. production (the agent builds and renders);
//   2. automated technical verification (preflight, frame audit diagnostics, packet integrity) — code, no opinions;
//   3. independent artistic evaluation — a reviewer who did NOT produce the film looks at a compact packet;
//   4. owner publication approval (unchanged: publish/upload still need the owner's explicit approval).
//
// The producer never writes an artistic verdict. A full-scale render proceeds with a verified packet and, for projects
// pinned to review-before-capture-v1, current provisional findings or an explicit unavailable-review limitation. It is a REVIEW
// CANDIDATE; it becomes "accepted" only when an owner or independent-session review is recorded against that exact
// packet. Reviewer identity and independence are declared, not verifiable by code; the record says so.
import {createHash, randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {createReadStream} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {copyFile, mkdir, readFile, readdir, realpath, stat, writeFile} from 'node:fs/promises';
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {auditPreviewFrames,decodeFrames,THRESHOLDS} from './frame-audit.mjs';
import {speechReviewWindows,isGroundedObservation,verifyGroundedNotes} from './preview-review.mjs';

export const INDEPENDENT = 'independent-v1';
export const SUBMISSION_POLICY = 'preserved-judgments-v1';
export const RESPONSE_POLICY = 'concise-evidence-v1';
export const REPAIR_POLICY = 'source-and-samples-v1';
const concise=p=>p?.responsePolicy===RESPONSE_POLICY;
const nonblank=v=>typeof v==='string'&&v.trim().length>0;
const reviewNote=(p,v)=>nonblank(v)&&(concise(p)||v.trim().length>=12);
const observedNote=(p,v,context='')=>concise(p)?nonblank(v):isGroundedObservation(v,context);
export const PACKET_SCHEMA = 'video-creator.review-packet', REVIEW_SCHEMA = 'video-creator.independent-review';
export const CRITERIA = ['recognizability', 'environment', 'physical-correctness', 'scientific-correctness', 'cinematography', 'composition',
  'lighting', 'materials', 'animation', 'storytelling', 'continuity', 'sound-and-narration'];
export const REVIEWER_KINDS = ['owner', 'independent-session', 'external'];
const fail = m => { throw Object.assign(new Error('review packet: ' + m), {code: 'review-packet'}); };
const sha = b => createHash('sha256').update(b).digest('hex');
const isSha = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const inside = (root, p) => { const r = relative(root, p); return r !== '' && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
const rel = (root, p) => relative(root, p).split(sep).join('/');
const ff = args => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-nostdin', ...args], {encoding: 'utf8'}); if (r.status!==0) fail('ffmpeg: ' + String(r.stderr??r.error??'unknown failure').slice(-300)); };
async function hashFile(p) {
  const digest=createHash('sha256');
  for await(const chunk of createReadStream(p,{highWaterMark:65536}))digest.update(chunk);
  return digest.digest('hex');
}
async function preserveReview(root,bytes){
  const digest=sha(bytes), name='visual/review-records/'+digest+'.json';
  const target=resolve(root,name), folder=dirname(target);
  await mkdir(folder,{recursive:true});
  if(!inside(root,await realpath(folder)))fail('review archive escapes project');
  try{await writeFile(target,bytes,{flag:'wx'});}
  catch(e){if(e.code!=='EEXIST')throw e;}
  const actual=await projectFile(root,name);
  if(await hashFile(actual)!==digest)fail('immutable review snapshot changed');
  return {recordPath:name,recordSha256:digest};
}
async function projectFile(root, p) {
  if (typeof p !== 'string' || !p) fail('path required');
  const f = await realpath(resolve(root, p)).catch(() => fail('missing ' + p));
  if (!inside(root, f) || !(await stat(f)).isFile()) fail('must be a project file: ' + p);
  return f;
}

// A local receipt preserves what was submitted, not who authored it. Key by
// actual preview bytes, not packet salt/path, so rebuilding a packet cannot
// silently erase the first review. No claim of filesystem access isolation.
function submissionPath(p,phase,finalSha=null){
  if(!isSha(p.preview?.videoSha256)||!['preview','final'].includes(phase)||
    (phase==='final'&&!isSha(finalSha)))fail('invalid reviewer submission media identity');
  return 'visual/reviewer-submissions/'+p.preview.videoSha256+'/'+
    (phase==='preview'?'preview':'final-'+finalSha)+'.json';
}
async function readSubmission(root,p,phase,finalSha=null){
  const path=submissionPath(p,phase,finalSha);
  const bytes=await readFile(await projectFile(root,path));
  return {path,sha256:sha(bytes),review:JSON.parse(bytes.toString('utf8'))};
}
const previewFields=['watched','shotReview','actionReview','semanticReview','comprehension','firstPass'];
const samePreview=(a,b)=>a.reviewer?.kind===b.reviewer?.kind&&a.reviewer?.name===b.reviewer?.name&&
  previewFields.every(k=>isDeepStrictEqual(a[k]??(k==='semanticReview'?[]:null),b[k]??(k==='semanticReview'?[]:null)));
export async function preserveReviewerSubmission(root,p,raw,r){
  const phase=r.finalReview?'final':'preview';
  if(phase==='preview'&&r.verdict!=='revise')fail('provisional reviewer response must use revise; final acceptance requires final media');
  const path=submissionPath(p,phase,r.finalReview?.videoSha256);
  const abs=resolve(root,path);
  if(phase==='final'){
    const prior=await readSubmission(root,p,'preview');
    if(prior.review.packet?.sha256!==r.packet?.sha256||!samePreview(prior.review,r))
      fail('final response must retain the original provisional observations and statuses');
    if(prior.review.defects?.some(d=>['major','blocker'].includes(d.severity)))
      fail('known material preview findings require repaired source and new reviewed preview media');
    if(p.artisticRubric&&CRITERIA.some(c=>c!=='sound-and-narration'&&(!Number.isInteger(prior.review.criteria?.[c]?.rating)||prior.review.criteria[c].rating<3||prior.review.criteria[c].rating>5)))
      fail('materially deficient preview ratings require repaired source and reviewed preview media');
    validatePlannedArtworkReview(p,prior.review,{complete:true});
  }
  await mkdir(dirname(abs),{recursive:true});
  if(!inside(root,await realpath(dirname(abs))))fail('reviewer submission folder escapes project');
  try{await writeFile(abs,raw,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
  const retained=await readSubmission(root,p,phase,r.finalReview?.videoSha256);
  if(!isDeepStrictEqual(retained.review,r))
    fail('original reviewer submission differs; do not edit reviewer judgments or rebuild the same preview to clear findings. Repair source and review new preview media.');
  return {policy:SUBMISSION_POLICY,phase,path:retained.path,sha256:retained.sha256};
}
export async function verifyReviewerSubmission(root,p,r,phase){
  if(r.submission?.policy!==SUBMISSION_POLICY||r.submission.phase!==phase)
    fail('preserved original reviewer submission required');
  const retained=await readSubmission(root,p,phase,r.finalReview?.videoSha256);
  const original=retained.review;
  if(r.submission.path!==retained.path||r.submission.sha256!==retained.sha256||
    original.packet?.sha256!==r.packet?.sha256||
    !isDeepStrictEqual(original.reviewer,r.reviewer)||original.verdict!==r.verdict||
    !isDeepStrictEqual(original.criteria,r.criteria)||!isDeepStrictEqual(original.defects,r.defects)||
    !samePreview(original,{...r,comprehension:original.comprehension})||
    !isDeepStrictEqual(original.finalReview??null,r.finalReview??null))
    fail('recorded judgments differ from preserved reviewer submission');
  return retained;
}

// VQ06: bind known material findings to source identity and actual decoded
// clean full-frame RGB samples. This is a local no-change detector, not an artistic
// verdict or proof that any changed pixel resolves the finding.
function repairSources(root,ev){
 const rows=Object.entries(ev.inputs??{}).filter(([k,v])=>
  ['topic','plan','timeline','audio'].includes(k)||
  (k.startsWith('backend:')&&typeof v?.path==='string'&&inside(root,resolve(root,v.path))));
 const sources=Object.fromEntries(rows.map(([k,v])=>[k,v?.sha256]));
 if(!isSha(sources.topic)||!isSha(sources.plan)||Object.values(sources).some(v=>!isSha(v)))
  fail('repair evidence requires actual production input pins');
 return sources;
}
export async function captureRepairSnapshot(root,ev,cleanFile){
 const fps=ev.settings?.fps,count=ev.frames;
 if(!Number.isFinite(fps)||fps<=0||!Number.isSafeInteger(count)||count<1||
   !Array.isArray(ev.shots)||!ev.shots.length||ev.shots.length>512)fail('repair samples require actual shot clock');
 const rows=ev.shots.map(s=>{
  const a=Math.max(0,Math.ceil(s.start*fps-1e-8)),b=Math.min(count,Math.ceil(s.end*fps-1e-8));
  if(typeof s.id!=='string'||!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||b<=a)fail('invalid repair sample shot '+s.id);
  return {shot:s.id,frames:[a,Math.floor((a+b-1)/2),b-1]};
 });
 if(new Set(rows.map(r=>r.shot)).size!==rows.length)fail('duplicate repair sample shot');
 const decoded=await decodeFrames(cleanFile,rows.flatMap(r=>r.frames),{fullFrame:true,format:'rgb24'});
 return {policy:REPAIR_POLICY,sources:repairSources(root,ev),
  shots:rows.map(r=>({...r,samples:r.frames.map(i=>Buffer.from(decoded.get(i)).toString('base64'))}))};
}
function validateRepairSnapshot(s){
 if(s?.policy!==REPAIR_POLICY||!isSha(s.sources?.topic)||!isSha(s.sources?.plan)||
  Object.values(s.sources).some(v=>!isSha(v))||!Array.isArray(s.shots)||!s.shots.length||s.shots.length>512||
  new Set(s.shots.map(r=>r.shot)).size!==s.shots.length||
  s.shots.some(r=>typeof r.shot!=='string'||!Array.isArray(r.frames)||r.frames.length!==3||
    r.frames.some(i=>!Number.isSafeInteger(i)||i<0)||!Array.isArray(r.samples)||r.samples.length!==3||
    r.samples.some(x=>typeof x!=='string'||x.length!==36864||Buffer.from(x,'base64').length!==27648)))
  fail('invalid preserved repair samples');
 return s;
}
export function materialRepairFindings(r,p){
 const ids=new Set((p.plannedDirections??[]).map(s=>s.shot)),findings=[];
 const add=(where,description,shot=null,visual=true)=>findings.push({where:String(where),description:String(description),shot,visual});
 for(const d of Array.isArray(r.defects)?r.defects:[]){
  if(!['major','blocker'].includes(d?.severity))continue;
  const where=String(d.where??'unspecified'),shot=ids.has(where)?where:null;
  // Only explicitly audio-scoped findings may proceed without stage-pixel
  // changes. Ambiguous findings still need fresh independent review.
  const audio=/^(?:audio|sound|narration|sound-and-narration)$/i.test(where.trim());
  add(where,d.description??'Material defect',shot,!audio);
 }
 for(const s of Array.isArray(r.shotReview)?r.shotReview:[]){
  if(!ids.has(s?.shot))continue;
  if(s.realismMatch===false)
   add(s.shot+'/realism',s.subjectEnvironment||'Environment lacks realism',s.shot);
  if(s.viewpointMatch===false)
   add(s.shot+'/viewpoint',s.compositionContinuity||'Planned viewpoint missing',s.shot);
  else if(['revise','failed','missing','partial'].includes(s.status))
   add(s.shot,s.meaning??s.subjectEnvironment??'Unresolved shot direction',s.shot);
  for(const o of Array.isArray(s.objects)?s.objects:[])if(['missing','partial'].includes(o?.status))
   add(s.shot+'/'+o.id,o.observation??'Unresolved planned object',s.shot);
 }
 for(const action of Array.isArray(r.actionReview)?r.actionReview:[]){
  if(['revise','missing','failed','partial'].includes(action?.status))
   add(action.label,action.observation||'Unresolved action state');
 }
 for(const w of Array.isArray(r.semanticReview)?r.semanticReview:[]){
  if(['partial','missing'].includes(w?.status))
   add('window '+w.window,w.meaning||w.observation||'Unresolved visual explanation');
 }
 for(const [name,v] of Object.entries(r.criteria??{}))
  if(name!=='sound-and-narration'&&Number.isInteger(v?.rating)&&v.rating<3)
   add(name,v.notes??'Materially deficient visual rating');
 return findings;
}
function sampleChanged(a,b){
 const x=Buffer.from(a,'base64'),y=Buffer.from(b,'base64');let sum=0,changed=0;
 for(let i=0;i<x.length;i++){const d=Math.abs(x[i]-y[i]);sum+=d;if(d>12)changed++;}
 return sum/x.length>=THRESHOLDS.staticMeanDiff||changed/x.length>=THRESHOLDS.staticChangedShare;
}
export function compareRepairSnapshots(prior,current,findings){
 validateRepairSnapshot(prior);validateRepairSnapshot(current);
 const changedSources=[...new Set([...Object.keys(prior.sources),...Object.keys(current.sources)])]
  .filter(k=>prior.sources[k]!==current.sources[k]).sort();
 if(!changedSources.length)fail('known material findings require changed production source, not a new encoding, packet or review');
 const before=new Map(prior.shots.map(s=>[s.shot,s])),after=new Map(current.shots.map(s=>[s.shot,s]));
 const changedShots=current.shots.filter(s=>before.has(s.shot)&&s.samples.some((v,i)=>sampleChanged(v,before.get(s.shot).samples[i]))).map(s=>s.shot);
 const removed=prior.shots.filter(s=>!after.has(s.shot)).map(s=>s.shot);
 const added=current.shots.filter(s=>!before.has(s.shot)).map(s=>s.shot);
 const structural=changedSources.includes('plan')&&(removed.length>0||added.length>0);
 for(const f of findings){
  if(!f.visual)continue;
  if(f.shot&&after.has(f.shot)){
   if(!changedShots.includes(f.shot))fail('known visual finding has no observed stage-sample change in shot '+f.shot+'; repair actual source and inspect the affected interval');
  }else if(f.shot&&removed.includes(f.shot)){
   if(!structural)fail('removed defect shot requires a revised plan');
  }else if(!changedShots.length&&!structural)
   fail('known visual findings require changed decoded stage samples or a revised shot structure, not cosmetic metadata');
 }
 return {changedSources,changedShots,removed,added,limitation:'Sampled 96×96 clean RGB changes only; not proof of improvement, fine detail, in-between action or safe cross-revision frame reuse.'};
}
async function currentRepairSnapshot(root,p,pf){
 const pin=p.repairEvidence;
 if(p.repairPolicy!==REPAIR_POLICY||!isSha(pin?.sha256)||pin.path!=='private/repair-samples.json'||
  !p.files?.some(f=>f.path===pin.path&&f.sha256===pin.sha256&&f.role==='repair-samples'))
  fail('current source-and-samples repair evidence required');
 const file=await projectFile(root,resolve(dirname(pf),pin.path)),raw=await readFile(file);
 if(!inside(dirname(pf),file)||sha(raw)!==pin.sha256)fail('repair sample evidence changed');
 const snapshot=validateRepairSnapshot(JSON.parse(raw.toString('utf8')));
 const eb=await readFile(await projectFile(root,p.preview.evidence));
 if(sha(eb)!==p.preview.evidenceSha256||!isDeepStrictEqual(snapshot.sources,repairSources(root,JSON.parse(eb.toString('utf8')))))
  fail('repair samples do not bind current production sources');
 return snapshot;
}
async function preserveRepairContext(root,p,pf,receipt,r){
 const snapshot=await currentRepairSnapshot(root,p,pf);
 const findings=materialRepairFindings(r,{plannedDirections:snapshot.shots.map(s=>({shot:s.shot}))});
 const path=dirname(receipt.path)+'/repair-context.json',abs=resolve(root,path);
 const context={policy:REPAIR_POLICY,packetSha256:r.packet.sha256,reviewSha256:receipt.sha256,snapshot,findings};
 const raw=Buffer.from(JSON.stringify(context)+'\n');
 try{await writeFile(abs,raw,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
 if(await hashFile(await projectFile(root,path))!==sha(raw))fail('preserved repair context differs');
 return {path,sha256:sha(raw)};
}
export async function verifyRepairHistory(root,p,pf){
 const current=await currentRepairSnapshot(root,p,pf),history=[];
 const folder=resolve(root,'visual/reviewer-submissions');
 let dirs;try{dirs=await readdir(folder,{withFileTypes:true});}catch(e){if(e.code==='ENOENT')return history;throw e;}
 for(const d of dirs.sort((a,b)=>a.name.localeCompare(b.name))){
  if(!isSha(d.name)||d.name===p.preview.videoSha256)continue;
  if(!d.isDirectory())fail('invalid reviewer history directory');
  const base='visual/reviewer-submissions/'+d.name+'/',rp=base+'preview.json',cp=base+'repair-context.json';
  let raw;try{raw=await readFile(await projectFile(root,rp));}catch(e){fail('missing preserved prior reviewer response '+d.name);}
  const r=JSON.parse(raw.toString('utf8')),cf=await projectFile(root,cp),cb=await readFile(cf),c=JSON.parse(cb.toString('utf8'));
  if(c.policy!==REPAIR_POLICY||c.packetSha256!==r.packet?.sha256||c.reviewSha256!==sha(raw)||!Array.isArray(c.findings))
   fail('prior repair context does not match preserved review '+d.name);
  validateRepairSnapshot(c.snapshot);
  const findings=materialRepairFindings(r,{plannedDirections:c.snapshot.shots.map(s=>({shot:s.shot}))});
  if(!isDeepStrictEqual(c.findings,findings))fail('prior material findings differ from original reviewer response');
  if(!findings.length)continue;
  const compared=compareRepairSnapshots(c.snapshot,current,findings);
  history.push({previewSha256:d.name,review:{path:rp,sha256:sha(raw)},context:{path:cp,sha256:sha(cb)},findings:c.findings,...compared});
 }
 return history;
}

// Collect existing visual evidence for the contextual packet, not the blind pass.
export async function collectVisualReferences(root, dir, references, pin) {
  if (!references) {
    try { await stat(join(root,'research','visual-references.json')); }
    catch(e) { if(e.code==='ENOENT')return []; throw e; }
    references='research/visual-references.json';
  }
  const rf=await projectFile(root,references), list=JSON.parse(await readFile(rf,'utf8'));
  if(!Array.isArray(list)||!list.length)fail('references must be a non-empty array');
  const refs=[];
  for(const [index,r] of list.entries()){
    if(!r?.title||!/^https?:\/\//.test(r.url??'')||!r.license)fail('each reference needs title, url and license');
    let file=null;
    if(r.file){
      const src=await projectFile(root,r.file);
      const digest=await hashFile(src);
      if(r.sha256!==undefined&&(!isSha(r.sha256)||r.sha256!==digest))fail('visual reference hash mismatch: '+r.file);
      const dst=join(dir,'references',String(index+1).padStart(3,'0')+'-'+basename(src));
      await mkdir(dirname(dst),{recursive:true});await copyFile(src,dst);
      if(await hashFile(dst)!==digest)fail('visual reference changed during copy: '+r.file);
      await pin(dst,'reference');file=rel(dir,dst);
    }else if(r.sha256!==undefined)fail('visual reference hash requires a file');
    refs.push({title:r.title,url:r.url,license:r.license,notes:r.notes??null,file,...(r.id?{id:r.id}:{}),...(r.relation?{relation:r.relation}:{})});
  }
  return refs;
}

// Moments a reviewer must see: opening, every shot (middle), every cut (just after), action beats (before/during/after),
// ending. Times come from the preview evidence (actual rendered shots and beats), not from the plan's intentions.
export function packetMoments(ev) {
  const d = ev.duration, shots = ev.shots ?? [], out = [];
  const fps=ev.settings?.fps, frames=ev.frames;
  const hasClock=Number.isFinite(fps)&&fps>0&&Number.isSafeInteger(frames)&&frames>0;
  // Seek just before the final frame's PTS (never round past it).
  const last=hasClock?Math.max(0, Math.floor((frames-1)*1e6/fps)/1e6):Math.max(0,d-.05);
  const add = (t, kind, label) => { t = Math.min(Math.max(0, t), last); out.push({t: Math.floor(t*1e6)/1e6, kind, label}); };
  add(0, 'opening', 'first frame'); add(Math.min(2.5, d / 4), 'opening', 'hook');
  for (const s of shots) add((s.start + s.end) / 2, 'shot', s.id);
  for (const s of shots.slice(1)) add(s.start + .35, 'transition', 'into ' + s.id);
  for (const b of ev.actionBeats ?? []) for (const [f, ph] of [[.08, 'before'], [.5, 'during'], [.92, 'after']]) add(b.start + (b.end - b.start) * f, 'mechanism', `${b.id} ${ph}`);
  add(d - .6, 'ending', 'closing image'); add(last, 'ending', hasClock?'last frame':'near end');
  return out.sort((a, b) => a.t - b.t);
}
export function shotLines(ev) {
  const ph = ev.phrases ?? [];
  return (ev.shots ?? []).map(s => ({shot: s.id, start: s.start, end: s.end, narration: ph.filter(p => p.end > s.start && p.start < s.end).map(p => p.text).join(' ')}));
}

// Index actual storyboard samples for the measured spoken propositions. No
// extra captures, no producer-generated observations, no invented timing.
export function semanticWindows(ev,board){
 const expected=speechReviewWindows(ev.phrases??[],ev.duration);
 const rows=board?.pages?.flatMap(p=>p.rows??[])??[];
 if(rows.length!==expected.length)fail('semantic review storyboard window count mismatch');
 return expected.map((w,i)=>{
  const r=rows[i];
  if(!Number.isFinite(r.start)||!Number.isFinite(r.end)||Math.abs(r.start-w.start)>1e-7||Math.abs(r.end-w.end)>1e-7||
     r.phrase!==w.phrase||r.text!==w.text||!Array.isArray(r.samples)||r.samples.length!==3||
     r.samples.some(s=>!Number.isSafeInteger(s.frame)||s.frame<0||s.frame>=ev.frames))fail('semantic review storyboard clock mismatch at '+(i+1));
  return {window:i+1,start:w.start,end:w.end,phrase:w.phrase,text:w.text,frames:r.samples.map(s=>s.frame)};
 });
}
export const ARTISTIC_RUBRIC=Object.freeze({
 version:1,scale:{1:'Absent or fundamentally wrong',2:'Materially deficient',3:'Functional but ordinary or inconsistent',4:'Strong, coherent and convincing for the requested treatment',5:'Exceptional, precise and sustained'},
 criteria:{
  recognizability:'Actual subject, defining structure and identity',
  environment:'Relevant setting, scale, support and spatial relationships',
  'physical-correctness':'Believable constraints, contact, motion or truthful schematic limits',
  'scientific-correctness':'Accurate meaning, quantities, evidence and scope',
  cinematography:'Motivated viewpoint, camera and visual progression',
  composition:'Readable focal hierarchy, spacing and caption clearance',
  lighting:'Coherent, useful illumination or intentional graphic treatment',
  materials:'Recognizable surfaces and intentional visual finish appropriate to style',
  animation:'Purposeful, readable state changes and convincing motion where required',
  storytelling:'Engaging question, causal explanation and earned payoff',
  continuity:'Identity, state, spatial and explanatory coherence across edits',
  'sound-and-narration':'Natural intelligible narration and appropriate, balanced sound'
 },target:8,maxSpread:.5
});
export function rubricSummary(r){
 const ratings=CRITERIA.map(c=>r.criteria?.[c]?.rating);
 if(ratings.some(x=>!Number.isInteger(x)||x<1||x>5))fail('invalid rubric ratings');
 const score=ratings.reduce((a,b)=>a+b,0)*2/ratings.length;
 const complete=r.watched?.visual==='continuous-playback'&&r.watched?.audio==='listened'&&
  r.finalReview?.visual==='continuous-playback'&&r.finalReview?.audio==='listened';
 const material=(r.defects??[]).some(d=>['major','blocker'].includes(d.severity));
 return {version:1,scoreOutOf10:Math.round(score*1000)/1000,lowestRating:Math.min(...ratings),
  targetMet:score>=ARTISTIC_RUBRIC.target,completeDeclaredInspection:complete,
  qualificationCandidate:complete&&!material&&Math.min(...ratings)>=3&&score>=ARTISTIC_RUBRIC.target&&r.verdict==='accept',
  limitation:'Equal-weight conversion of declared human/independent ratings; not automated perception or proof of reviewer independence'};
}
// Compare installed carrier membership and the approved plan copied into
// render evidence. This is traceability, not a finding that pixels match.
function verifyImplementationPacket(p,ev,manifest){
 if((manifest.config?.effective?.realistic_environments===true)!==(p.realisticEnvironments===true))
   fail('environment requirement differs from project');
 if(manifest.config?.effective?.realistic_environments && !manifest.plan_implementation_policy)
   fail('realistic environments require planned artwork review');
 if(manifest.plan_implementation_policy===undefined)return;
 if(manifest.plan_implementation_policy!=='planned-artwork-v1'||p.implementationPolicy!==manifest.plan_implementation_policy||ev.implementationPolicy!==p.implementationPolicy||
    !Array.isArray(p.plannedDirections)||!p.plannedDirections.length||
    !Array.isArray(p.plannedArtwork)||p.plannedArtwork.length!==p.plannedDirections.length||
    JSON.stringify(p.plannedDirections)!==JSON.stringify(ev.plannedDirections)||
    JSON.stringify(p.plannedArtwork)!==JSON.stringify(ev.plannedArtwork))fail('plan implementation packet differs from pinned render evidence');
 for(const [i,d] of p.plannedDirections.entries()){
  const native=p.plannedArtwork[i];
  if(!Array.isArray(d.objects)||!d.objects.length||native?.shot!==d.shot||!Array.isArray(native.objects)||native.objects.length!==d.objects.length||
     native.objects.some((o,j)=>o.id!==d.objects[j].id||o.asset!==d.objects[j].asset))fail('incomplete planned artwork membership '+d.shot);
 }
}
// Reuse shotReview. A partial revise may record missing elements; it cannot
// clear full capture. A frame or actual pinned preview timestamp is required.
export function validatePlannedArtworkReview(p,r,{complete=r.verdict==='accept'}={}){
 if(p.implementationPolicy===undefined)return null;
 if(p.implementationPolicy!=='planned-artwork-v1'||!Array.isArray(p.plannedDirections)||!p.plannedDirections.length)fail('missing current plan implementation evidence');
 const shots=r.shotReview??[],expected=p.plannedDirections,seenShots=new Set(),entries=[];let total=0,present=0;
 if(!Array.isArray(shots)||shots.length>expected.length)fail('invalid planned shot review');
 for(const d of expected)total+=d.objects.length;
 for(const s of shots){
  const d=expected.find(x=>x.shot===s?.shot);
  if(!d||seenShots.has(s.shot))fail('unknown or duplicate planned shot review');
  seenShots.add(s.shot);
  const rows=s.objects??[];
  if(!Array.isArray(rows)||rows.length>d.objects.length)fail('invalid planned object observations '+s.shot);
  const ids=new Set();
  for(const row of rows){
   const object=d.objects.find(o=>o.id===row?.id);
   if(!object||ids.has(row.id)||!['present','partial','missing','unreviewed'].includes(row.status))fail('unknown or duplicate planned object review '+s.shot);
   ids.add(row.id);
   if(row.status==='unreviewed')continue;
   const fromVideo=row.file===p.preview.video&&row.sha256===p.preview.videoSha256&&
     ['continuous-playback','partial'].includes(r.watched?.visual)&&
     ['continuous-video','partial-video'].includes(r.watched?.inspection?.visual);
   const fromFrame=p.moments.some(m=>m.file===row.file&&Math.abs(m.t-row.seconds)<1e-7)&&
     p.files.some(f=>f.path===row.file&&f.sha256===row.sha256);
   const context=(object.id+' '+(object.description??'')).replace(/[-_]/g,' ');
   if(!Number.isFinite(row.seconds)||row.seconds<d.start-1e-8||row.seconds>=d.end||
      !isSha(row.sha256)||!(fromVideo||fromFrame)||!observedNote(p,row.observation,context))
     fail('planned object observation requires actual in-shot preview evidence '+s.shot+'/'+row.id);
   entries.push({text:row.observation,context,where:s.shot+'/'+row.id,sample:true});
   if(row.status==='present')present++;
  }
  if(complete){
   if(p.realisticEnvironments && s.realismMatch!==true)
    fail('confirm realistic environment or repair the shot '+s.shot);
   if(d.direction?.viewpoint && s.viewpointMatch!==true)
    fail('confirm the planned viewpoint or repair the shot '+s.shot);
   if(s.status!=='passed'||ids.size!==d.objects.length||rows.some(o=>o.status!=='present')||
     !['subjectEnvironment','meaning','compositionContinuity'].every(k=>reviewNote(p,s[k])))
    fail('unresolved planned artwork or direction '+s.shot);
  }
 }
 if(entries.length&&!concise(p))verifyGroundedNotes(entries);
 if(complete&&(seenShots.size!==expected.length||present!==total))fail('review all planned artwork before capture or acceptance');
 return {status:present===total&&seenShots.size===expected.length?'declared-complete':'incomplete',present,total,
  scope:'declared visual observations bound to preview evidence, not automatic recognition'};
}
export function validateSemanticReview(p,r){
 if(!p.semanticWindows)return null;
 const rows=r.semanticReview;
 // Partial review may omit uninspected windows. Acceptance requires all.
 if(rows===undefined&&r.verdict!=='accept')return {reviewed:0,total:p.semanticWindows.length,complete:false};
 if(!Array.isArray(rows)||rows.length>p.semanticWindows.length)fail('invalid semantic review rows');
 const seen=new Set(),notes=new Set(),explanations=new Map();
 for(const row of rows){
  const w=p.semanticWindows.find(x=>x.window===row?.window);
  if(!w||seen.has(row.window)||!['explained','partial','missing','unreviewed'].includes(row.status))fail('invalid or duplicate semantic review window');
  seen.add(row.window);
  if(row.status==='unreviewed'){if(r.verdict==='accept')fail('unreviewed semantic window');continue;}
  if(!Array.isArray(row.frames)||!row.frames.length||row.frames.some(f=>!w.frames.includes(f))||
     new Set(row.frames).size!==row.frames.length||!observedNote(p,row.observation,w.text??'')||
     !reviewNote(p,row.meaning))fail('semantic observation needs actual storyboard samples and specific visible relationship');
  const note=row.observation.trim().toLowerCase().replace(/\s+/g,' ');
  if(!concise(p)&&notes.has(note)&&w.phrase!==null)fail('repeated semantic observation; inspect the particular spoken proposition');
  if(concise(p)&&w.phrase!=null&&row.status==='explained'){
   const normalize=v=>v.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu,' ').trim();
   const pair=JSON.stringify([normalize(note),normalize(row.meaning)]);
   const words=normalize(w.text??'');
   if(words&&explanations.has(pair)&&explanations.get(pair)!==words)
    fail('copied explanation across different spoken passages; describe the new evidence or why the hold matters');
   if(words)explanations.set(pair,words);
  }
  notes.add(note);
  if(r.verdict==='accept'&&row.status!=='explained')fail('unresolved semantic window '+row.window);
 }
 if(r.verdict==='accept'&&seen.size!==p.semanticWindows.length)fail('accept requires every semantic window');
 return {reviewed:rows.filter(x=>x.status!=='unreviewed').length,total:p.semanticWindows.length,
  complete:rows.length===p.semanticWindows.length&&rows.every(x=>x.status==='explained')};
}

// ---------------------------------------------------------------------------------------------- build
export function shortFormDirection(ev) {
  const [w,h]=ev.output??[];
  return Number.isFinite(w)&&Number.isFinite(h)&&w>0&&h>w&&Number.isFinite(ev.duration)&&ev.duration>0&&ev.duration<=180;
}
const SHORT_FORM_REVIEW='For portrait short-form, inspect the actual first frame and immediate truthful hook, useful early information, meaningful progression through every passage, actual final answer and readable ending, phone-feed overlay risks, optional integrated owner branding, and natural sound closure. In the existing storytelling notes identify the weakest observed passage by timestamp, what new understanding the viewer gets or fails to get there, and a concrete repair if needed. Treat material idle filler, repeated information, misleading hooks, logo-only delay, empty payoff or truncated ending as defects. Prefer a brief earned topic-relevant follow invitation after value when appropriate; never force a CTA, loop, arbitrary cut frequency or artificial suspense. Honor explicit artistic/format requests. Do not predict retention.';

export async function buildPacket({project, evidence, video, storyboard = null, out = 'visual/review-packet', hero = null, references = null, seed = null, cleanEvidence = null, cleanVideo = null}) {
  const root = await realpath(project), evFile = await projectFile(root, evidence), vidFile = await projectFile(root, video);
  const started=performance.now(),evBytes=await readFile(evFile),ev=JSON.parse(evBytes.toString('utf8')),evSha=sha(evBytes),vSha=await hashFile(vidFile);
  const work={reusedMomentExtractions:0,extractedMomentFrames:0};
  if (ev.media?.sha256 !== vSha) fail('preview video does not match its evidence');
  if (!(ev.settings?.scale > 0 && ev.settings.scale < 1) || ev.window !== undefined || ev.failures?.length) fail('packet needs a complete lower-scale preview render');
  const manifest=JSON.parse(await readFile(join(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
  if(manifest.review_integrity_policy==='sealed-first-pass-v1'&&!storyboard)
    fail('supply --storyboard for measured visual explanations before building a sealed review packet');
  if(manifest.visual_grounding_policy==='reference-grounding-v1'){
    if(references&&references!=='research/visual-references.json')fail('use the pinned research visual reference manifest, not an alternate');
    const research=manifest.stages?.research;
    if(research?.state!=='completed')fail('complete verified research before review packet');
    const pins=new Map(research.outputs.map(x=>[x.path,x.sha256]));
    const name='research/visual-references.json';
    if(pins.has(name)){
      if(await hashFile(await projectFile(root,name))!==pins.get(name))fail('stale research visual reference manifest');
      for(const r of JSON.parse(await readFile(resolve(root,name),'utf8')))if(r.file&&
        (pins.get(r.file)!==r.sha256||await hashFile(await projectFile(root,r.file))!==r.sha256))fail('stale research visual reference '+r.id);
    }else{
      try{await stat(resolve(root,name));fail('unregistered research visual reference manifest');}catch(e){if(e.code!=='ENOENT')throw e;}
    }
  }
  const cleanFirst=manifest.review_evidence_policy==='clean-first-v1';
  const sealed=cleanFirst&&manifest.review_integrity_policy==='sealed-first-pass-v1';
  let clean=null;
  if(cleanFirst){
    if(!cleanEvidence&&!cleanVideo){if(ev.cleanCapture){cleanEvidence=ev.cleanCapture.evidence;cleanVideo=ev.cleanCapture.video;}else if(ev.settings?.captions==='off'){cleanEvidence=evidence;cleanVideo=video;}}
    const ce=await projectFile(root,cleanEvidence),cv=await projectFile(root,cleanVideo);
    const cleanBytes=ce===evFile?evBytes:await readFile(ce),e=JSON.parse(cleanBytes.toString('utf8'));
    const cleanSha=cv===vidFile?vSha:await hashFile(cv),cleanEvidenceSha=ce===evFile?evSha:sha(cleanBytes);
    validateCleanPreview(ev,e,cleanSha,cleanEvidenceSha);
    clean={evidence:rel(root,ce),evidenceSha256:cleanEvidenceSha,video:rel(root,cv),videoSha256:cleanSha};
  }
  const dir = resolve(root, out); if (!inside(root, dir)) fail('packet folder must be inside the project');
  await mkdir(join(dir, 'frames'), {recursive: true}); await mkdir(join(dir, 'clips'), {recursive: true});
  if(cleanFirst)await mkdir(join(dir,'blind'),{recursive:true});
  const files = [], pin = async (p, role) => files.push({path: rel(dir, p), role, sha256: await hashFile(p)});
  const moments = packetMoments(ev);
  // Multiple review roles may point to exactly the same seek in the same
  // input. Keep separate files/roles, but extract the pixels only once.
  const extracted=new Map();
  const extract=async (video,t,dst,role)=>{
    const key=JSON.stringify([video,t]),previous=extracted.get(key);
    if(previous){await copyFile(previous,dst);work.reusedMomentExtractions++;}
    else{ff(['-ss',String(t),'-i',video,'-frames:v','1',dst]);extracted.set(key,dst);work.extractedMomentFrames++;}
    await pin(dst,role);
  };
  for (const [i, m] of moments.entries()) { const f = join(dir, 'frames', `${String(i + 1).padStart(2, '0')}-${m.kind}.png`); await extract(vidFile,m.t,f,'frame'); m.file = rel(dir, f); }
  // short playable clips: opening, each action beat, each cut, ending (re-encoded small so they open anywhere)
  const clip = async (a, b, name) => { const f = join(dir, 'clips', name); ff(['-ss', String(Math.max(0, a)), '-t', String(Math.max(.5, b - a)), '-i', vidFile, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '96k', f]); await pin(f, 'clip'); return rel(dir, f); };
  const clips = [{label: 'opening', file: await clip(0, Math.min(6, ev.duration), 'opening.mp4')}];
  for (const b of ev.actionBeats ?? []) clips.push({label: 'mechanism ' + b.id, file: await clip(b.start - .5, b.end + .5, `beat-${b.id}.mp4`)});
  for (const s of (ev.shots ?? []).slice(1)) clips.push({label: 'cut into ' + s.id, file: await clip(s.start - 1.2, s.start + 1.6, `cut-${s.id}.mp4`)});
  clips.push({label: 'ending', file: await clip(ev.duration - 5, ev.duration, 'ending.mp4')});
  const overview = join(dir, 'overview.png'); ff(['-i', vidFile, '-vf', 'fps=1/2,scale=216:-2,tile=6x6', '-frames:v', '1', overview]); await pin(overview, 'overview');
  // hero views and scouting frames from scripts/world-proof.mjs (optional but expected for Cinematic World)
  const heroViews = [];
  if (hero) { const hdir = resolve(root, hero), proof = JSON.parse(await readFile(join(hdir, 'proof.json'), 'utf8'));
    for (const v of proof.hero?.views ?? []) { const src = join(hdir, v.file), dst = join(dir, 'hero', basename(v.file)); await mkdir(dirname(dst), {recursive: true}); await copyFile(src, dst); await pin(dst, 'hero'); heroViews.push({name: v.name, file: rel(dir, dst)}); }
    if (!heroViews.length) fail('hero folder has no hero views; run world-proof.mjs --hero subject@view@t'); }
  // reference images and sources (research/visual-references.json: [{title, url, license, file?, notes}])
  const refs = await collectVisualReferences(root,dir,references,pin);
  // technical diagnostics from the decoded preview (advisory for composition; unchanged actions are listed as defects)
  let audit = null, board = null, semantic = null;
  if (storyboard) { const sb = await projectFile(root, storyboard), raw = await readFile(sb); board = {path: rel(root, sb), sha256: sha(raw)};
    const boardDoc=JSON.parse(raw.toString('utf8'));
    audit = await auditPreviewFrames({video: vidFile, videoSha256: vSha, board: boardDoc, boardSha256: sha(raw)});
    if(cleanFirst)semantic=semanticWindows(ev,boardDoc);
    const af = join(dir, 'frame-audit.json'); await writeFile(af, JSON.stringify(audit, null, 2) + '\n'); await pin(af, 'diagnostic'); }
  // blind comprehension sheet: shot frames in shuffled order; options are the narration lines; the key is a separate file
  const lines = shotLines(ev), shotFrames = moments.filter(m => m.kind === 'shot'), salt = seed ?? randomBytes(8).toString('hex');
  let s = parseInt(sha(salt).slice(0, 8), 16); const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  const order = shotFrames.map((m, i) => [rnd(), i]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  const questions = order.map((i, q) => ({question: q + 1, frame: shotFrames[i].file})), key = order.map(i => lines.findIndex(l => l.shot === shotFrames[i].label));
  // Clean frames use anonymous names, no time, shot IDs, narration, options or key.
  // Original artwork labels remain; this is not a text-free reconstruction.
  let blind=null;
  if(cleanFirst){
    const cleanFile=await projectFile(root,clean.video);
    const items=[];
    for(const [i,q] of questions.entries()){
      const f=join(dir,'blind','image-'+String(i+1).padStart(3,'0')+'.png');
      await extract(cleanFile,shotFrames[order[i]].t,f,'blind-frame');items.push({question:q.question,frame:rel(dir,f)});
    }
    const silent=join(dir,'blind','sequence.mp4');
    ff(['-i',cleanFile,'-map','0:v:0','-c:v','copy','-an','-sn','-dn','-map_metadata','-1',silent]);await pin(silent,'blind-sequence');
    const instructions=join(dir,'blind','START.md');
    await writeFile(instructions,'# Visual-only first pass\nView sequence.mp4 and the anonymous images before seeing the contextual packet. Describe the central question, progression, result and each image in your own words. Record uncertainty; do not infer unseen action. Keep this first-pass response before receiving the contextual review. Scene labels remain. Do not open the parent packet.\n');
    await pin(instructions,'blind-instructions');
    blind={...clean,sequence:rel(dir,silent),questions:items};
    for(const [i,q] of questions.entries())q.frame=items[i].frame;
  }
  const comp = {instructions: cleanFirst?'After preserving your visual-only observations, match each clean frame to the narration line. Do not read the key.':'For each frame, pick the narration line (option number) it illustrates, using the image only. Do not open answer-key.json.', options: lines.map((l, i) => ({option: i, line: l.narration})), questions};
  const cf = join(dir, 'comprehension.json'), kf = cleanFirst?join(dir,'private','answer-key.json'):join(dir, 'answer-key.json');
  if(cleanFirst)await mkdir(dirname(kf),{recursive:true});
  await writeFile(cf, JSON.stringify(comp, null, 2) + '\n'); await writeFile(kf, JSON.stringify({salt, key}, null, 2) + '\n'); await pin(cf, 'comprehension'); await pin(kf, 'answer-key');
  const packet = {schema: PACKET_SCHEMA, version: 1, status: 'awaiting-independent-review', producerVerdict: null, policy: INDEPENDENT,
    preview: {evidence: rel(root, evFile), evidenceSha256: evSha, video: rel(root, vidFile), videoSha256: vSha, binding: ev.preflight?.binding ?? null, duration: ev.duration, storyboard: board},
    criteria: CRITERIA, moments, clips, heroViews, references: refs, narration: lines,
    ...(shortFormDirection(ev)?{shortFormReview:true}:{}),
    ...(semantic?{semanticWindows:semantic,artisticRubric:ARTISTIC_RUBRIC}:{}),
    ...(ev.visualClaimContext?{visualClaimContext:ev.visualClaimContext}:{}),
    ...(manifest.config?.effective?.realistic_environments?{realisticEnvironments:true}:{}),
    plannedDirections: ev.plannedDirections ?? [], // authored intent only; compare after viewing the actual media
    ...(manifest.plan_implementation_policy?{implementationPolicy:ev.implementationPolicy,plannedArtwork:ev.plannedArtwork}:{}),
    diagnostics: audit ? {similarStaging:audit.similarStaging,staticActions: audit.actions.filter(a => a.static).map(a => a.beat), advisories: audit.findings.map(f => ({id: f.id, kind: f.kind, ...(f.kind === 'blank-frame' ? {seconds: f.seconds} : {start: f.start, end: f.end})})), sparseShare: audit.sparseShare} : null,
    ...(blind?{evaluationPolicy:'clean-first-v1',blind}:{}),
    ...(sealed?{integrityPolicy:'sealed-first-pass-v1'}:{}),
    ...(manifest.review_submission_policy===SUBMISSION_POLICY?{submissionPolicy:SUBMISSION_POLICY}:{}),
    ...(manifest.review_response_policy===RESPONSE_POLICY?{responsePolicy:RESPONSE_POLICY}:{}),
    files, limitations: 'Frames and clips are from the lower-scale preview. The answer key is a local file: the comprehension sheet detects careless or invented answers, it cannot prove independence. Reviewer identity is declared by whoever records the review.'};
  verifyImplementationPacket(packet,ev,manifest);
  if(manifest.review_repair_policy===REPAIR_POLICY){
    if(!clean)fail('repair evidence requires clean visual preview');
    const snapshot=await captureRepairSnapshot(root,ev,await projectFile(root,clean.video));
    const sf=join(dir,'private','repair-samples.json');
    await mkdir(dirname(sf),{recursive:true});
    await writeFile(sf,JSON.stringify(snapshot)+'\n');await pin(sf,'repair-samples');
    packet.repairPolicy=REPAIR_POLICY;packet.repairEvidence=files.at(-1);
    // Check before dispatch: don't pay a reviewer to reapprove unchanged art.
    packet.repairHistory=await verifyRepairHistory(root,packet,join(dir,'packet.json'));
  }
  const packetBytes=JSON.stringify(packet,null,2)+'\n';
  await writeFile(join(dir, 'packet.json'),packetBytes);
  await writeFile(join(dir, 'REVIEW.md'), reviewSheet(packet));
  if(concise(packet)){
    const templates=reviewResponseTemplates(packet,sha(packetBytes));
    if(templates.blind)await writeFile(join(dir,'blind','response-template.json'),JSON.stringify(templates.blind,null,2)+'\n');
    await writeFile(join(dir,'response-template.json'),JSON.stringify(templates.contextual,null,2)+'\n');
  }
  return {packet, path: rel(root, join(dir, 'packet.json')),work:{...work,elapsedSeconds:Math.round((performance.now()-started)/10)/100,scope:'This packet build only; excludes renderer, reviewer and host credit usage.'}};
}

// Mechanical metadata only. Null means no human/model judgment supplied.
// The template is outside the packet hash to avoid a circular digest. It
// carries no key, scores, observations, clearance or inspection declaration.
export function reviewResponseTemplates(p,packetSha256,first=null,firstReceipt=null){
  const fileSha=path=>p.files.find(f=>f.path===path)?.sha256??null;
  const blind=p.blind?{schema:'video-creator.blind-first-pass',version:1,packetSha256,
    reviewer:{kind:null,name:null},method:null,contextSeen:null,story:null,
    observations:p.blind.questions.map(q=>({question:q.question,sha256:fileSha(q.frame),observation:null}))}:null;
  const moment=(kind,label)=>p.moments.find(m=>m.kind===kind&&m.label===label);
  const frameFields=m=>({frame:m?.file??null,sha256:fileSha(m?.file)});
  const contextual={schema:REVIEW_SCHEMA,version:1,packet:{sha256:packetSha256},
    reviewer:{kind:first?.reviewer.kind??null,name:first?.reviewer.name??null,context:null},
    watched:{visual:null,audio:null,inspection:{visual:null,audio:null,scope:null},visualStory:null,audioNotes:null,
      blindObservations:first?first.observations.map(o=>({question:o.question,observation:o.observation})):(p.blind?.questions??[]).map(q=>({question:q.question,observation:null})),
      observations:(p.clips??[]).map(c=>({file:c.file,sha256:fileSha(c.file),observation:null}))},
    ...(p.integrityPolicy?{firstPass:firstReceipt?{path:firstReceipt.path,sha256:firstReceipt.sha256}:null}:{}),
    criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:null,notes:null}])),defects:null,verdict:null,
    comprehension:{answers:(p.blind?.questions??[]).map(()=>null)},
    shotReview:(p.narration??[]).map(s=>({shot:s.shot,...frameFields(moment('shot',s.shot)),status:null,subjectEnvironment:null,meaning:null,compositionContinuity:null,
      ...(p.realisticEnvironments?{realismMatch:null}:{}),
      ...(p.implementationPolicy&&p.plannedDirections.find(d=>d.shot===s.shot)?.direction?.viewpoint?{viewpointMatch:null}:{}),
      ...(p.implementationPolicy?{objects:(p.plannedDirections.find(d=>d.shot===s.shot)?.objects??[]).map(o=>({id:o.id,status:null,file:null,sha256:null,seconds:null,observation:null}))}:{})})),
    actionReview:p.moments.filter(m=>m.kind==='mechanism').map(m=>({label:m.label,...frameFields(m),status:null,observation:null})),
    ...(p.semanticWindows?{semanticReview:p.semanticWindows.map(w=>({window:w.window,status:null,frames:[],observation:null,meaning:null}))}:{})};
  return {blind,contextual};
}

// Optional final-response template: carry the actual original preview
// judgments verbatim, fill only the completed sound-stage media identity.
// The reviewer, not code, supplies the final ratings, defects and verdict.
export async function finalResponseTemplate({project,packetFile,video}){
  const root=await realpath(project),pf=await projectFile(root,packetFile),raw=await readFile(pf),p=JSON.parse(raw);
  if(!concise(p)||p.submissionPolicy!==SUBMISSION_POLICY)fail('final template requires concise preserved review policy');
  const prior=await readSubmission(root,p,'preview');
  if(prior.review.packet?.sha256!==sha(raw))fail('original provisional response is for another packet');
  const vf=await projectFile(root,video),videoPath=rel(root,vf),videoSha256=await hashFile(vf);
  const manifest=JSON.parse(await readFile(join(root,'project.json'),'utf8'));
  const sound=manifest.stages?.sound;
  if(sound?.state!=='completed'||!sound.outputs.some(o=>o.path===videoPath&&o.sha256===videoSha256))
    fail('final template needs completed sound-stage video');
  return {...prior.review,criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:null,notes:null}])),defects:null,verdict:null,
    finalReview:{video:videoPath,videoSha256,visual:null,audio:null,inspection:{visual:null,audio:null,scope:null},visualNotes:null,audioNotes:null}};
}

// Read-only dispatch instructions, not reviewer invocation or a review verdict.
export function reviewHandoff(p, packetPath, {compact=false}={}) {
  const folder = packetPath.replace(/\\/g, '/').split('/').slice(0,-1).join('/');
  const file = name => folder ? folder+'/'+name : name;
  return {
    status:'review-required-for-artistic-acceptance',
    firstPass:p.blind?{paths:[file('blind')],...(concise(p)?{responseTemplate:file('blind/response-template.json')}:{}),instruction:'Use an authorized fresh reviewer context. Inspect silent sequence and anonymous images; preserve the actual response before contextual access.',...(p.integrityPolicy?{seal:'Run review-packet.mjs seal-first-pass with the actual reviewer response before contextual handoff; give reviewer packet SHA-256 and anonymous image hashes only.'}:{})}:null,
    contextualPass:{paths:[file('packet.json'),file('REVIEW.md'),...(concise(p)?[file('response-template.json')]:[]),...(compact?[]:p.files.filter(f=>f.role!=='answer-key'&&!f.path.startsWith('private/')&&f.role!=='blind-instructions').map(f=>file(f.path))),p.preview.video],instruction:'After the first pass, inspect actual preview, clips and retained visual references. Compare recognizable subject, location, functional surroundings, scale, material and camera with the requested treatment and source evidence; generic substitutes for promised real-world scenes are major defects. Compare authored appearance intent where present with actual contours, materials, palette roles and continuity across native groups; do not judge by the backend name or infer artistic quality from a palette match. Return observed defects and limitations. No answer key or producer verdict.'+stagingPrompt(p)+(p.shortFormReview?' '+SHORT_FORM_REVIEW:'')+(p.implementationPolicy?' For each planned viewpoint set viewpointMatch to true or false. Describe the actual angle in compositionContinuity. Treat a substituted viewpoint as a revision even if every prop appears. Compare every planned object and artistic direction with the actual shot, recording object-specific evidence in shotReview.objects before capture. See REVIEW.md.':'')+(concise(p)?' Copy response-template.json to a new reviewer-owned response; after sealing it includes the verbatim blind observations and receipt. Fill judgments only after inspecting media, cite the actual chosen object samples, Cover every semantic window and every before/during/after action frame before capture. Describe actual contact, displacement and outcome. Camera motion alone cannot prove an action. Use unreviewed only for incomplete reports. Concise specific notes are valid. Do not submit the blank template.':''),...(compact?{artifactIndex:file('packet.json'),artifactCount:p.files.filter(f=>f.role!=='answer-key'&&!f.path.startsWith('private/')&&f.role!=='blind-instructions').length,indexInstruction:'Use packet files, moments and clips as the full contextual index; inspect all required actual artifacts, exclude private/ and answer-key. Compact navigation does not reduce review coverage.'}:{})},
    finalPass:{instruction:'After sound completion give the same separate reviewer the actual final mixed video and hash; obtain its response before recording acceptance and canonical QA.'+(concise(p)?' Optional final-template command copies preserved preview findings and pins the completed video; the reviewer supplies final judgments.':'')+(p.shortFormReview?' '+SHORT_FORM_REVIEW:'')},
    unavailable:'Use producer critique for repairs only; retain candidate and state the actual host capability, permission or resource limitation. No automatic dispatch or proof of independence.'
  };
}

function stagingPrompt(p){
 const spans=p.diagnostics?.similarStaging??[];
 if(!spans.length)return '';
 return ' Similar sampled compositions at '+spans.map(s=>s.start+'–'+s.end+' s').join(', ')+
  '. Inspect playback across those phrases. In existing semanticReview notes identify what changes or why a hold helps. Ripples, blinking, labels and camera drift alone cannot explain a new event. Mark absent or incomplete evidence missing or partial. A sustained shot can pass when the action or evidence carries the story.';
}

function reviewSheet(p) {
  const L = ['# Independent review packet', '', `Status: **${p.status}**. The producer has given no verdict. Review only what is in this folder.`, '',
    ...(p.blind?['## First pass — visual only','','Send ONLY the blind/ directory to a fresh reviewer. Preserve their independent observations before sending the contextual packet files. Do not send private/ or packet.json (which contains context) in the first pass. The second pass uses the actual preview playback with narration; inspect each required action clip and compare the actual world with planned directions. Audio here is preview narration, not final mixed delivery.','']:[]),
    '## What to look at', '', 'Autonomous producers: for review-before-capture-v1 projects, obtain and record independent contextual preview findings before full-scale capture. Repair material findings and obtain a current review before capture. Request final mixed review before QA. If delegation is unavailable report the concrete limitation; no extra user request is needed.', '', '- `overview.png`: one frame every 2 s.', '- `hero/`: the principal subject from six viewpoints (if present), and `references/` with sources.',
    '- `frames/`: opening, every shot, every cut, every mechanism (before/during/after) and the ending.', '- `clips/`: playable opening, mechanism, cut and ending clips (with sound).',
    '- `comprehension.json`: match each frame to its narration line using the picture only (do not open `answer-key.json`).', '',
    ...(p.diagnostics?.similarStaging?.length?['## Check progression',stagingPrompt(p).trim(),'']:[]),
    '## Narration by shot', '', ...p.narration.map(l => `- **${l.shot}** (${l.start.toFixed(1)}–${l.end.toFixed(1)} s): ${l.narration}`), '',
    '## Compare planned directions after viewing', '', 'The following is producer intent, not a description of the rendered frames. Compare the actual subject, environment, action, camera, continuity and sound with this plan; report missing essential elements as defects. Do not infer that a planned detail is visible.', '',
    ...(p.realisticEnvironments?['For each shot set realismMatch to true or false. Describe actual scale, materials, lighting and contact in subjectEnvironment. Mark generic illustrations false.']:[]),
    ...(p.plannedDirections ?? []).map(s => '- **'+s.shot+'**: '+JSON.stringify(s.direction)+(s.art_direction?' | Authored appearance intent: '+JSON.stringify(s.art_direction):'')), '',
    ...(p.implementationPolicy?['## Planned artwork and actual shot evidence','','Use the existing shotReview rows before full-scale capture as well as final acceptance. Compare all action/environment/composition/viewpoint/lighting/performance/continuity/technique directions in the existing subjectEnvironment, meaning and compositionContinuity notes. For planned viewpoints set viewpointMatch to true only if the camera and subject orientation deliver the approved view. A frontal pose pasted on a side or rear body needs false and revision. Compare sound in final playback. For every listed object add shotReview.objects entries {id,status,file,sha256,seconds,observation}. Status present, partial, missing or unreviewed. Cite an existing packet frame and its exact moment time, or the pinned preview video and an in-shot timestamp actually watched. Describe what you see, not the plan or the object name. Missing or materially different artwork requires repair; incomplete observations cannot clear capture. The carrier mapping is structural only.',
      ...p.plannedDirections.map(s=>'- **'+s.shot+'**: '+JSON.stringify(s.objects)), '']:[]),
    ...(p.visualClaimContext?['## Source scope in actual visual windows','','Read visualClaimContext in packet.json during the contextual pass only. Compare actual labels, geometry and spoken claims with the referenced metric, population, period, denominator, uncertainty and event status. Source attribution is not a substitute for scope. Unreferenced claims and semantic accuracy still require inspection.','']:[]),
    ...(p.semanticWindows?['## Spoken propositions and visual evidence','','Use the original pinned storyboard and packet semanticWindows. For every measured window inspect its actual sampled frames, state what is visible and whether it conveys the spoken proposition. Record semanticReview rows {window,status,frames,observation,meaning}; status explained/partial/missing/unreviewed. Partial inspection is not acceptance. No additional rendered artifacts required.','']:[]),
    ...(p.repairHistory?.length?['## Prior material findings — contextual pass only','','Recheck these preserved findings in the current actual media; changed source or sampled pixels are not proof of correction. Record remaining defects in the normal review fields. No extra report.',
      ...p.repairHistory.flatMap(h=>h.findings.map(f=>'- '+f.where+': '+f.description)), '']:[]),
    '## Reference-grounded visual quality', '', 'Compare actual carrier frames to retained reference images and notes where identity or realism matters. Name distinguishing landmarks, functional surroundings, subject proportions, depth, material/light and view. Do not certify exact appearance from generic context images or missing references. A generic schematic masquerading as a promised real-world scene, materially deficient subject construction or absent essential surroundings is a major defect even if preflight and captions pass. Judge the requested style, not universal photorealism. A visual rating below 3 blocks full-scale capture for rubric-bearing packets.', '',
    ...(p.shortFormReview?['## Short-form opening and ending','',SHORT_FORM_REVIEW,'Use existing opening and ending clips and actual final mixed playback; do not infer closure from the plan.','']:[]),
    '## Criteria (rate 1–5, with notes from what you saw)', '', ...p.criteria.map(c => '- '+c+(p.artisticRubric?': '+p.artisticRubric.criteria[c]:'')), '',
    ...(p.artisticRubric?['Rating anchors: '+Object.entries(p.artisticRubric.scale).map(([k,v])=>k+' = '+v).join('; ')+'.','Qualification target 8/10, not a replacement for existing acceptance or human approval.']:[]),
    '## Technical diagnostics (measured, not artistic)', '', p.diagnostics ? `- Unchanged action beats: ${p.diagnostics.staticActions.join(', ') || 'none'}\n- Advisory composition findings: ${p.diagnostics.advisories.length} (sparse frames can be deliberate)` : '- none recorded', '',
    '## Recording the review', '', 'Write a review JSON (schema `video-creator.independent-review`, see references/quality-review.md) and record it with',
    '`node scripts/review-packet.mjs record --project <dir> --packet <packet.json> --review <review.json>`.', '', `Limitations: ${p.limitations}`, ''];
  return L.join('\n');
}

// Compare all non-caption input hashes and geometry settings. Caption removal
// must be a native render, not a crop, blur or a different creative topic.
export function validateCleanPreview(ev,clean,videoSha,evidenceSha=null){
  if(clean.schema==='video-creator.clean-preview'){
    const pin=ev.cleanCapture,v=clean.media?.video;
    if(ev.window!==undefined||ev.batch!==undefined||ev.failures?.length||clean.version!==1||clean.method!=='same-frame-overlay-v1'||pin?.method!==clean.method||!isSha(videoSha)||!isSha(evidenceSha)||pin.videoSha256!==videoSha||pin.evidenceSha256!==evidenceSha||clean.media?.sha256!==videoSha||clean.sourceVideoSha256!==ev.media?.sha256||clean.sourceConfigHash!==ev.checkpoint?.configHash||!isSha(clean.sourceConfigHash)||ev.settings?.captions!=='artifact'||!(ev.settings.scale>0&&ev.settings.scale<1)||clean.frames!==ev.frames||pin.frames!==ev.frames||clean.duration!==ev.duration||clean.failures?.length!==0||clean.media?.audio!==null||v?.codec_name!=='h264'||v?.pix_fmt!=='yuv420p'||Number(v?.nb_read_frames)!==ev.frames||v?.r_frame_rate!==ev.settings.fps+'/1'||v?.width!==ev.output?.[0]||v?.height!==ev.output?.[1])fail('paired clean preview does not match source render and media pins');
    return;
  }
  if(clean.settings?.captions!=='off'||clean.media?.sha256!==videoSha||clean.failures?.length||clean.window!==undefined||clean.batch!==undefined)fail('clean preview must be a complete native --no-captions render');
  const normalized=e=>JSON.stringify(Object.entries(e.inputs??{}).filter(([k])=>!['captions','captions-loader'].includes(k)).map(([k,v])=>[k,v.sha256]).sort(([a],[b])=>a.localeCompare(b)));
  const settings=e=>JSON.stringify(Object.entries(e.settings??{}).filter(([k])=>!['captions'].includes(k)).sort(([a],[b])=>a.localeCompare(b)));
  if(!ev.inputs?.topic||normalized(ev)!==normalized(clean)||settings(ev)!==settings(clean)||ev.browser!==clean.browser||
    ev.duration!==clean.duration||ev.frames!==clean.frames||JSON.stringify(ev.shots)!==JSON.stringify(clean.shots))fail('clean preview does not match original render inputs, settings and shots');
}
async function verifyCleanEvidence(root,p,ev){
 if(p.evaluationPolicy!=='clean-first-v1'||!p.blind)fail('clean-first packet required');
 const ce=await projectFile(root,p.blind.evidence),cv=await projectFile(root,p.blind.video);
 if(await hashFile(ce)!==p.blind.evidenceSha256||await hashFile(cv)!==p.blind.videoSha256)fail('clean preview changed');
 validateCleanPreview(ev,JSON.parse(await readFile(ce,'utf8')),p.blind.videoSha256,p.blind.evidenceSha256);
}
// Structured declaration, not proof that a reviewer actually perceived media.
// Preserve an actual first-pass response before contextual review. This is local
// evidence sequencing, not a trusted timestamp, access-control boundary or identity proof.
export function validateFirstPass(p,f){
 if(f?.schema!=='video-creator.blind-first-pass'||f.version!==1||!REVIEWER_KINDS.includes(f.reviewer?.kind)||
    typeof f.reviewer.name!=='string'||!f.reviewer.name.trim()||!isSha(f.packetSha256)||
    !['continuous-video','sampled-frames','partial-video'].includes(f.method)||
    f.contextSeen!==false||!observedNote(p,f.story))fail('first pass needs declared blind inspection and original observations');
 if(!Array.isArray(f.observations)||f.observations.length!==p.blind.questions.length)fail('first pass must cover every anonymous image');
 const seen=new Set();
 for(const o of f.observations){
  const item=p.blind.questions.find(q=>q.question===o.question);
  if(!item||seen.has(o.question)||!p.files.some(x=>x.path===item.frame&&x.sha256===o.sha256&&x.role==='blind-frame')||!observedNote(p,o.observation))fail('first pass observation must bind actual anonymous image');
  seen.add(o.question);
 }
 if(!concise(p))verifyGroundedNotes(f.observations.map(o=>({text:o.observation,context:'',where:'blind image '+o.question,sample:true})));
 return f;
}
export async function sealFirstPass({project,packetFile,firstPassFile}){
 const root=await realpath(project),pf=await projectFile(root,packetFile),raw=await readFile(pf),p=JSON.parse(raw);
 if(p.integrityPolicy!=='sealed-first-pass-v1'||!p.blind)fail('packet does not use sealed first pass');
 const f=JSON.parse(await readFile(await projectFile(root,firstPassFile),'utf8'));
 if(f.packetSha256!==sha(raw))fail('first pass packet mismatch');
 validateFirstPass(p,f);
 for(const item of p.files.filter(x=>x.role==='blind-frame'||x.role==='blind-sequence')){
  const path=await projectFile(root,resolve(dirname(pf),item.path));
  if(!inside(dirname(pf),path)||await hashFile(path)!==item.sha256)fail('blind artifact changed');
 }
 const bytes=Buffer.from(JSON.stringify(f,null,2)+'\n');
 const target='visual/first-pass/'+sha(raw)+'.json',abs=resolve(root,target);
 await mkdir(dirname(abs),{recursive:true});
 if(!inside(root,await realpath(dirname(abs))))fail('first pass folder escapes project');
 try{await writeFile(abs,bytes,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
 if(await hashFile(await projectFile(root,target))!==sha(bytes))fail('first pass already sealed; rebuild packet for a new independent attempt');
 const receipt={path:target,sha256:sha(bytes),packetSha256:sha(raw),scope:'local preserved declaration; no identity or access-order attestation'};
 if(concise(p)){
  const template=reviewResponseTemplates(p,sha(raw),f,receipt).contextual;
  await writeFile(join(dirname(pf),'response-template.json'),JSON.stringify(template,null,2)+'\n');
 }
 return receipt;
}
export function validateIntegrityReview(p,r,first){
 validateFirstPass(p,first);
 if(first.reviewer.kind!==r.reviewer.kind||first.reviewer.name!==r.reviewer.name)fail('first pass reviewer mismatch');
 if(JSON.stringify(first.observations.map(o=>[o.question,o.observation]))!==JSON.stringify(r.watched.blindObservations.map(o=>[o.question,o.observation])))fail('first pass observations were changed');
 if(r.verdict!=='accept')return;
 if(first.method!=='continuous-video')fail('accept requires continuous blind playback');
 if(!p.semanticWindows?.length)fail('accept requires measured semantic storyboard windows');
 const entries=[
  ...r.watched.observations.map(o=>({text:o.observation,context:'',where:o.file,sample:true})),
  ...r.shotReview.flatMap((o,i)=>['subjectEnvironment','meaning','compositionContinuity'].map(key=>({text:o[key],context:p.narration[i].narration??'',where:o.shot+' '+key,sample:true}))),
  ...r.actionReview.map(o=>({text:o.observation,context:'',where:o.label,sample:true})),
  ...r.semanticReview.map(o=>({text:o.observation,context:p.semanticWindows.find(w=>w.window===o.window)?.text??'',where:'semantic '+o.window,sample:true}))
 ];
 if(!concise(p))verifyGroundedNotes(entries);
 if(p.diagnostics?.staticActions?.length)fail('static required action prevents acceptance');
 if(rubricSummary(r).scoreOutOf10<8)fail('accept requires rubric target 8/10');
}
export function validateInspectionMethods(r){
 const visual={'continuous-playback':'continuous-video','partial':'sampled-frames','unavailable':'unavailable'};
 const audio={'listened':'audio-playback','partial':'partial-listening','unavailable':'unavailable'};
 for(const [label,row] of [['preview',r.watched],['final',r.finalReview]]){
   if(!row&&label==='final'&&r.verdict==='revise')continue;
   if(!row||!Object.hasOwn(visual,row.visual)||!Object.hasOwn(audio,row.audio))fail(label+' inspection status required');
   const methods=row.inspection;
   if(!methods||!(methods.visual===visual[row.visual]||(row.visual==='partial'&&methods.visual==='partial-video'))||
      !(methods.audio===audio[row.audio]||(row.audio==='unavailable'&&methods.audio==='measurements-only')))fail(label+' inspection method contradicts declared status');
   if(typeof methods.scope!=='string'||methods.scope.trim().length<12)fail(label+' inspection needs specific coverage and limitations');
 }
}
export function validateEvaluation(p,r){
 const failNote=v=>!reviewNote(p,v);
 const w=r.watched;
 if(!w||!['continuous-playback','partial','unavailable'].includes(w.visual)||!['listened','partial','unavailable'].includes(w.audio)||!Array.isArray(w.observations)||!Array.isArray(w.blindObservations))fail('explicit viewing and listening evidence required');
 if(w.observations.some(o=>!p.files.some(f=>f.path===o.file&&f.sha256===o.sha256)||failNote(o.observation)))fail('observation needs actual packet artifact hash and specific notes');
 if(w.blindObservations.some(o=>!p.blind.questions.some(q=>q.question===o.question)||failNote(o.observation)))fail('blind observation needs valid question and specific notes');
 if(r.verdict==='accept'&&(w.visual!=='continuous-playback'||w.audio!=='listened'||failNote(w.visualStory)||failNote(w.audioNotes)||
   !p.blind.questions.every(q=>w.blindObservations.some(o=>o.question===q.question))||
   !p.clips.every(c=>w.observations.some(o=>o.file===c.file))))fail('accept needs full viewing, listening, first-pass observations and all clip observations');
 return w;
}

// ---------------------------------------------------------------------------------------------- verify (render gate)
// Provisional visual findings are not final artistic acceptance. Read-only
// sequencing check, run before browser startup and again at the packet gate.
export async function verifyPreviewAdmission({project, packetFile, manifest, unavailableReason = null}) {
  const policy = manifest.preview_admission_policy;
  if (policy === undefined) {
    if (unavailableReason !== null) fail('--review-unavailable applies only to review-before-capture-v1 projects');
    return null;
  }
  if (policy !== 'review-before-capture-v1' || manifest.review_policy !== INDEPENDENT)
    fail('unsupported preview admission policy');
  const root = await realpath(project);
  const pf = await projectFile(root, packetFile);
  const raw = await readFile(pf);
  const p = JSON.parse(raw.toString('utf8'));
  const packetSha = sha(raw);
  if (p?.schema !== PACKET_SCHEMA || p.version !== 1 || p.policy !== INDEPENDENT ||
      p.producerVerdict !== null || p.status !== 'awaiting-independent-review' || !p.preview)
    fail('preview admission requires the actual independent review packet');
  if(manifest.review_integrity_policy==='sealed-first-pass-v1'&&(!p.preview.storyboard||!p.semanticWindows?.length))
    fail('sealed review requires a storyboard and measured semantic windows');
  if(manifest.plan_implementation_policy!==undefined){
    const evFile=await projectFile(root,p.preview.evidence);
    const evBytes=await readFile(evFile);
    if(sha(evBytes)!==p.preview.evidenceSha256)fail('stale plan implementation render evidence');
    verifyImplementationPacket(p,JSON.parse(evBytes.toString('utf8')),manifest);
  }
  const requireSubmission=manifest.review_submission_policy===SUBMISSION_POLICY;
  if(requireSubmission&&p.submissionPolicy!==SUBMISSION_POLICY)fail('current reviewer-submission packet required');
  if(manifest.review_response_policy===RESPONSE_POLICY&&!concise(p))fail('current concise review packet required');
  const repairHistory=manifest.review_repair_policy===REPAIR_POLICY?await verifyRepairHistory(root,p,pf):null;
  if(repairHistory&&!isDeepStrictEqual(repairHistory,p.repairHistory))fail('current packet does not include preserved repair history');
  const recordPath = 'visual/independent-review.json';
  let bytes;
  try { bytes = await readFile(resolve(root, recordPath)); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    if(manifest.config?.effective?.realistic_environments)
      fail('realistic environments require independent preview inspection before full capture');
    if(repairHistory?.length)fail('known material findings require current independent reinspection; unavailable review cannot erase prior defects');
    if(requireSubmission){
      const receipt=resolve(root,submissionPath(p,'preview'));
      const present=await stat(receipt).then(()=>true,e=>{if(e.code==='ENOENT')return false;throw e;});
      if(present)fail('preserved reviewer submission exists; unavailable review cannot erase known findings');
    }
    if (typeof unavailableReason !== 'string' || unavailableReason.trim().length < 12 || unavailableReason.length > 2000)
      fail('current independent preview findings required before full-scale capture; record the provisional review or state the concrete reviewer-unavailability limitation with --review-unavailable');
    return {policy, status:'review-unavailable-candidate', packetSha256:packetSha,
      ...(repairHistory?{repairHistory}:{}),reason:unavailableReason.trim(), limitation:'Declared host limitation only; no independent preview clearance or artistic acceptance.'};
  }
  if (unavailableReason !== null) fail('--review-unavailable cannot override existing review findings; obtain current provisional findings');
  const rf = await projectFile(root, recordPath);
  if (await hashFile(rf) !== sha(bytes)) fail('preview review record changed while reading');
  const r = JSON.parse(bytes.toString('utf8'));
  if (r?.schema !== 'video-creator.independent-review-record' || r.version !== 1 ||
      r.packet?.sha256 !== packetSha || r.packet?.path !== rel(root,pf) ||
      r.preview?.evidenceSha256 !== p.preview.evidenceSha256 ||
      r.preview?.videoSha256 !== p.preview.videoSha256)
    fail('recorded preview findings are not for the current packet; review the corrected preview before full-scale capture');
  if (!REVIEWER_KINDS.includes(r.reviewer?.kind) ||
      !['accepted','revise'].includes(r.status) ||
      !['accept','revise'].includes(r.verdict) ||
      (r.status === 'accepted') !== (r.verdict === 'accept') ||
      !Array.isArray(r.defects) ||
      r.defects.some(d=>!['blocker','major','minor'].includes(d?.severity)||!d.where||!d.description))
    fail('invalid recorded preview findings');
  if(requireSubmission)await verifyReviewerSubmission(root,p,r,'preview');
  if (r.defects.some(d=>['blocker','major'].includes(d.severity)))
    fail('unresolved major or blocker preview findings; repair source, regenerate preview and obtain current independent findings before full-scale capture');
  if (p.artisticRubric) {
    const deficient=CRITERIA.filter(c=>c!=='sound-and-narration'&&
      (!Number.isInteger(r.criteria?.[c]?.rating)||r.criteria[c].rating<3||r.criteria[c].rating>5));
    if(deficient.length)fail('materially deficient or missing visual ratings: '+deficient.join(', ')+'; repair source and obtain current independent findings before full-scale capture');
  }
  if (!['partial','continuous-playback'].includes(r.watched?.visual) ||
      !Array.isArray(r.watched?.observations) || !r.watched.observations.length ||
      r.watched.observations.some(o=>!p.files?.some(f=>f.path===o.file&&f.sha256===o.sha256) ||
        !reviewNote(p,o.observation)))
    fail('provisional findings need actual observed preview artifacts; unavailable visual inspection is not clearance');
  validatePlannedArtworkReview(p,r,{complete:true});
  // A reviewer may file a partial report to trigger repairs. Never use it
  // to clear a render when its visual explanations are missing or incomplete.
  if(p.semanticWindows && !validateSemanticReview(p,r).complete)
    fail('resolve every semantic window before full-scale capture; inspect unreviewed samples and repair partial or missing visual explanations');
  if(p.implementationPolicy && p.moments?.some(m=>m.kind==='mechanism'))
    validateActionEvidence(p,r);
  const snapshot=await preserveReview(root,bytes);
  return {policy,status:'reviewed-candidate',packetSha256:packetSha,
    ...snapshot,...(requireSubmission?{submission:r.submission}:{}),...(repairHistory?{repairHistory}:{}),reviewer:r.reviewer.kind,
    minorDefects:r.defects.length,visual:r.watched.visual,audio:r.watched.audio,
    limitation:'Declared provisional findings only; no final artistic acceptance or proof of playback.'};
}

export async function verifyPacket({project, packetFile, expected, bindingFor, recomputeFrameAudit = null, unavailableReason = null}) {
  const root = await realpath(project), pf = await projectFile(root, packetFile), raw = await readFile(pf), p = JSON.parse(raw.toString('utf8')), dir = dirname(pf);
  if (p?.schema !== PACKET_SCHEMA || p.version !== 1 || p.policy !== INDEPENDENT || p.producerVerdict !== null || p.status !== 'awaiting-independent-review') fail('not an unreviewed independent-v1 packet');
  if (!Array.isArray(p.files) || !p.files.length) fail('packet lists no files');
  for (const f of p.files) { const abs = resolve(dir, f.path); if (!inside(dir, abs)) fail('packet file escapes the packet'); if (await hashFile(abs).catch(() => '') !== f.sha256) fail('packet file changed: ' + f.path); }
  const evFile = await projectFile(root, p.preview.evidence), evBytes = await readFile(evFile);
  if (sha(evBytes) !== p.preview.evidenceSha256) fail('preview evidence changed since the packet was built');
  const ev = JSON.parse(evBytes.toString('utf8'));
  const vid = await projectFile(root, p.preview.video);
  if (await hashFile(vid) !== p.preview.videoSha256 || ev.media?.sha256 !== p.preview.videoSha256) fail('preview video changed since the packet was built');
  if (!expected.preflight?.binding || ev.preflight?.binding !== expected.preflight.binding || bindingFor(ev) !== expected.preflight.binding) fail('packet preview was rendered from a different topic, plan, narration or configuration');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same((ev.shots ?? []).map(s => [s.id, s.start, s.end]), (expected.shots ?? []).map(s => [s.id, s.start, s.end]))) fail('packet preview does not cover the current shots');
  const manifest=JSON.parse(await readFile(join(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
  if(manifest.review_evidence_policy==='clean-first-v1')await verifyCleanEvidence(root,p,ev);
  verifyImplementationPacket(p,ev,manifest);
  if(manifest.plan_implementation_policy!==undefined&&(!same(ev.plannedArtwork,expected.plannedArtwork)||!same(ev.plannedDirections,expected.plannedDirections)))
    fail('current native scene or plan artwork differs from reviewed preview');
  const admission = await verifyPreviewAdmission({project:root,packetFile:pf,manifest,unavailableReason});
  if (admission && admission.packetSha256 !== sha(raw)) fail('packet changed during preview admission');
  // Required action that does not move is a contradiction, whatever anyone writes: re-derived from pixels.
  let staticActions = p.diagnostics?.staticActions ?? [];
  if (recomputeFrameAudit && p.preview.storyboard) {
    const sbFile = await projectFile(root, p.preview.storyboard.path), raw = await readFile(sbFile);
    if (sha(raw) !== p.preview.storyboard.sha256) fail('storyboard changed since the packet was built');
    const board=JSON.parse(raw.toString('utf8'));
    if(manifest.review_integrity_policy==='sealed-first-pass-v1'&&!isDeepStrictEqual(p.semanticWindows,semanticWindows(ev,board)))
      fail('semantic windows differ from the pinned storyboard');
    const fresh = await recomputeFrameAudit({video: vid, videoSha256: p.preview.videoSha256, board, boardSha256: p.preview.storyboard.sha256});
    staticActions = fresh.actions.filter(a => a.static).map(a => a.beat);
  }
  if (staticActions.length) fail('required action does not change on screen in beat(s) ' + staticActions.join(', ') + '; repair the animation, re-render the preview and rebuild the packet');
  return {schema: PACKET_SCHEMA, status: 'candidate-packet', artisticReview: 'candidate', packetPath: rel(root, pf), packetSha256: sha(raw),
    evidencePath: p.preview.evidence, evidenceSha256: p.preview.evidenceSha256, videoPath: p.preview.video, videoSha256: p.preview.videoSha256, binding: expected.preflight.binding,
    advisories: p.diagnostics?.advisories?.length ?? 0, ...(admission?{admission}:{})};
}

// ---------------------------------------------------------------------------------------------- record (outside reviewer)
export function validateActionEvidence(p,r){
 const actionMoments=p.moments.filter(m=>m.kind==='mechanism');
 const actions=r.actionReview;
 if(!Array.isArray(actions)||actions.length!==actionMoments.length)fail('review each actual action state');
 for(const [i,m] of actionMoments.entries()){
  const a=actions[i];
  if(a?.label!==m.label||a.frame!==m.file||a.status!=='passed'||!reviewNote(p,a.observation)||!p.files.some(f=>f.path===m.file&&f.sha256===a.sha256))fail('unresolved actual action state '+m.label);
 }
 const groups=new Map();
 for(const a of actions){const id=a.label.replace(/ (before|during|after)$/,'');if(!groups.has(id))groups.set(id,[]);groups.get(id).push(a.observation.trim().toLowerCase().replace(/\s+/g," "));}
 for(const obs of groups.values())if(obs.length!==3||new Set(obs).size!==3)fail('action states need distinct observations');
}
export function validateArtisticAcceptance(p,r){
 if(r.verdict!=='accept')return;
 if(r.defects.some(d=>['major','blocker'].includes(d.severity)))fail('unresolved major or blocker defect prevents acceptance');
 const notes=v=>reviewNote(p,v);
 const rows=r.shotReview;
 if(!Array.isArray(rows)||rows.length!==p.narration.length)fail('review every shot against actual visible content');
 for(const [i,s] of p.narration.entries()){
  const row=rows[i],frame=p.moments.find(m=>m.kind==='shot'&&m.label===s.shot);
  if(row?.shot!==s.shot||row.status!=='passed'||row.frame!==frame?.file||!p.files.some(f=>f.path===row.frame&&f.sha256===row.sha256)||
    !['subjectEnvironment','meaning','compositionContinuity'].every(k=>notes(row[k])))fail('missing or unresolved observed shot review '+s.shot);
 }
 validateActionEvidence(p,r);
 const final=r.finalReview;
 if(!final||final.visual!=='continuous-playback'||final.audio!=='listened'||!notes(final.visualNotes)||!notes(final.audioNotes)||!isSha(final.videoSha256)||typeof final.video!=='string')fail('accept needs actual final mixed video viewing and listening');
}
export async function recordReview({project, packetFile, reviewFile, out = 'visual/independent-review.json'}) {
  const root = await realpath(project), pf = await projectFile(root, packetFile), praw = await readFile(pf), p = JSON.parse(praw.toString('utf8')), dir = dirname(pf);
  const reviewerBytes=await readFile(await projectFile(root,reviewFile));
  const r = JSON.parse(reviewerBytes.toString('utf8'));
  const submissionManifest=JSON.parse(await readFile(join(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
  const requireSubmission=submissionManifest.review_submission_policy===SUBMISSION_POLICY;
  if(requireSubmission&&p.submissionPolicy!==SUBMISSION_POLICY)fail('current reviewer-submission packet required');
  if(submissionManifest.review_response_policy===RESPONSE_POLICY&&!concise(p))fail('current concise review packet required');
  if (r?.schema !== REVIEW_SCHEMA || r.version !== 1) fail('review must use schema ' + REVIEW_SCHEMA);
  if (r.packet?.sha256 !== sha(praw)) fail('review is not for this packet (packet.sha256 mismatch)');
  if (!REVIEWER_KINDS.includes(r.reviewer?.kind)) fail('reviewer.kind must be one of ' + REVIEWER_KINDS.join(', ') + ' (the producing session cannot review its own film)');
  if (typeof r.reviewer.name !== 'string' || !r.reviewer.name.trim() || typeof r.reviewer.context !== 'string' || r.reviewer.context.trim().length < 12) fail('reviewer needs a name and a context describing how the review was done');
  // Preserve the submitted response before substantive validators run. A
  // rejection is not permission to edit a reviewer verdict or observation.
  if(requireSubmission&&r.finalReview){
    const canonical=await projectFile(root,r.finalReview.video);
    if(r.finalReview.video!==rel(root,canonical))fail('review final video must use its ledger-relative path');
    if(await hashFile(canonical)!==r.finalReview.videoSha256||
      submissionManifest.stages?.sound?.state!=='completed'||
      !submissionManifest.stages.sound.outputs.some(o=>o.path===r.finalReview.video&&o.sha256===r.finalReview.videoSha256))
      fail('review final video must bind the completed sound-stage video');
  }
  const repairHistory=submissionManifest.review_repair_policy===REPAIR_POLICY?await verifyRepairHistory(root,p,pf):null;
  if(repairHistory&&!isDeepStrictEqual(repairHistory,p.repairHistory))fail('current packet does not include preserved repair history');
  const submission=requireSubmission?await preserveReviewerSubmission(root,p,reviewerBytes,r):null;
  if(repairHistory&&submission?.phase==='preview')await preserveRepairContext(root,p,pf,submission,r);
  for (const c of CRITERIA) { const a = r.criteria?.[c]; if (!a || !Number.isInteger(a.rating) || a.rating < 1 || a.rating > 5 || typeof a.notes !== 'string' || !a.notes.trim()) fail('criterion ' + c + ' needs an integer rating 1–5 and notes'); }
  if (!Array.isArray(r.defects) || r.defects.some(d => !['blocker', 'major', 'minor'].includes(d?.severity) || !d.where || !d.description)) fail('defects must list where, severity (blocker/major/minor) and description');
  if (!['accept', 'revise'].includes(r.verdict)) fail('verdict must be accept or revise');
  if (r.verdict === 'accept' && (r.defects.some(d => d.severity === 'blocker') || CRITERIA.some(c => r.criteria[c].rating < 3))) fail('accept is inconsistent with a blocker defect or a criterion rated below 3');
  if(p.evaluationPolicy==='clean-first-v1'){
    for(const f of p.files){const abs=resolve(dir,f.path);if(!inside(dir,abs)||await hashFile(abs).catch(()=>'')!==f.sha256)fail('review artifact changed: '+f.path);}
    const ev=JSON.parse(await readFile(await projectFile(root,p.preview.evidence),'utf8'));
    await verifyCleanEvidence(root,p,ev);
    if(await hashFile(await projectFile(root,p.preview.evidence))!==p.preview.evidenceSha256||await hashFile(await projectFile(root,p.preview.video))!==p.preview.videoSha256)fail('original preview changed');
    validateEvaluation(p,r);
    const inspectionManifest=JSON.parse(await readFile(join(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
    if(inspectionManifest.inspection_method_policy==='explicit-v1')validateInspectionMethods(r);
    validateArtisticAcceptance(p,r);
    verifyImplementationPacket(p,ev,inspectionManifest);
    validatePlannedArtworkReview(p,r);
    validateSemanticReview(p,r);
    if(inspectionManifest.review_integrity_policy==='sealed-first-pass-v1'&&p.integrityPolicy!=='sealed-first-pass-v1')fail('sealed first pass packet required');
    if(p.integrityPolicy==='sealed-first-pass-v1'){
      if(r.firstPass){
        const path='visual/first-pass/'+sha(praw)+'.json';
        if(r.firstPass.path!==path)fail('first pass path mismatch');
        const bytes=await readFile(await projectFile(root,path));
        if(sha(bytes)!==r.firstPass.sha256)fail('sealed first pass changed');
        const first=JSON.parse(bytes);
        if(first.packetSha256!==sha(praw))fail('first pass packet mismatch');
        validateIntegrityReview(p,r,first);
      }else if(r.verdict==='accept')fail('accept requires sealed first pass');
    }
    if(r.verdict==='accept'){
      const final=await projectFile(root,r.finalReview.video);
      if(await hashFile(final)!==r.finalReview.videoSha256)fail('final mixed video changed');
      const manifest=JSON.parse(await readFile(join(root,'project.json'),'utf8'));
      if(manifest.stages?.sound?.state!=='completed'||!manifest.stages.sound.outputs.some(o=>o.path===rel(root,final)&&o.sha256===r.finalReview.videoSha256))fail('final review must bind the completed sound-stage video');
      // Store the exact validated ledger-relative path, not the caller's spelling.
      r.finalReview={...r.finalReview,video:rel(root,final)};
    }
  }
  const keyFile = p.files.find(f => f.role === 'answer-key'), key = keyFile ? JSON.parse(await readFile(join(dir, keyFile.path), 'utf8')).key : [];
  const answers = r.comprehension?.answers;
  if (key.length && (!Array.isArray(answers) || answers.length !== key.length)) fail('comprehension answers must cover every question');
  const correct = key.filter((k, i) => answers[i] === k).length;
  if(p.integrityPolicy==='sealed-first-pass-v1'&&r.verdict==='accept'&&(!key.length||correct/key.length<.8))fail('accept requires at least 80% comprehension matches');
  const record = {schema: 'video-creator.independent-review-record', version: 1, recorded: new Date().toISOString(), packet: {path: rel(root, pf), sha256: sha(praw)},
    ...(p.evaluationPolicy?{evaluationPolicy:p.evaluationPolicy}:{}),
    ...(concise(p)?{responsePolicy:RESPONSE_POLICY}:{}),
    ...(p.integrityPolicy?{integrityPolicy:p.integrityPolicy,firstPass:r.firstPass??null}:{}),
    preview: p.preview, reviewer: r.reviewer, watched: r.watched ?? null, verdict: r.verdict, status: r.verdict === 'accept' ? 'accepted' : 'revise',
    ...(submission?{submission}:{}),
    criteria: r.criteria, defects: r.defects, ...(p.semanticWindows?{semanticReview:r.semanticReview??[],semanticCoverage:validateSemanticReview(p,r),rubric:rubricSummary(r)}:{}), ...((p.evaluationPolicy||submission)?{shotReview:r.shotReview??null,actionReview:r.actionReview??null,finalReview:r.finalReview??null}:{}), comprehension: key.length ? {correct, total: key.length} : null,
    limitations: 'Reviewer identity and independence are declared by the person or session that recorded this review; code cannot verify them. Owner publication approval remains separate.'};
  const of = resolve(root, out); if (!inside(root, of)) fail('record must be inside the project');
  const encoded=Buffer.from(JSON.stringify(record,null,2)+'\n');
  await mkdir(dirname(of), {recursive: true});
  if(!inside(root,await realpath(dirname(of))))fail('review record folder escapes project');
  if(submission)await verifyReviewerSubmission(root,p,record,submission.phase);
  await preserveReview(root,encoded);
  const temp=of+'.'+randomBytes(8).toString('hex')+'.tmp';
  const {rename,unlink}=await import('node:fs/promises');
  try{await writeFile(temp,encoded,{flag:'wx'});await rename(temp,of);}
  finally{await unlink(temp).catch(e=>{if(e.code!=='ENOENT')throw e;});}
  return record;
}

// Current artistic status of a project for QA and publication reports.
export async function artisticStatus(project, packetSha256 = null) {
  try { const r = JSON.parse(await readFile(resolve(project, 'visual/independent-review.json'), 'utf8'));
    if (packetSha256 && r.packet?.sha256 !== packetSha256) return {status: 'candidate', reason: 'recorded review is for a different packet'};
    const manifest=JSON.parse(await readFile(resolve(project,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
    if(manifest.review_submission_policy===SUBMISSION_POLICY){
      const root=await realpath(project),raw=await readFile(await projectFile(root,r.packet.path)),p=JSON.parse(raw);
      if(sha(raw)!==r.packet.sha256||p.submissionPolicy!==SUBMISSION_POLICY)fail('review packet changed');
      await verifyReviewerSubmission(root,p,r,r.finalReview?'final':'preview');
      if((r.status==='accepted')!==(r.verdict==='accept')||(r.status==='accepted'&&!r.finalReview))fail('final reviewer response required');
    }
    return {status: r.status, reviewer: r.reviewer?.kind, verdict: r.verdict}; }
  catch { return {status: 'candidate', reason: 'no independent review recorded'}; }
}
