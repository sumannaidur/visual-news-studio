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
import {createReadStream} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {copyFile, mkdir, readFile, realpath, stat, writeFile} from 'node:fs/promises';
import {basename, dirname, isAbsolute, join, relative, resolve, sep} from 'node:path';
import {auditPreviewFrames,decodedFrameHashes} from './frame-audit.mjs';
import {speechReviewWindows,isGroundedObservation,verifyGroundedNotes} from './preview-review.mjs';

export const INDEPENDENT = 'independent-v1';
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

// Moments a reviewer must see: opening, every shot (middle), every cut (just after), action beats (before/during/after),
// ending. Times come from the preview evidence (actual rendered shots and beats), not from the plan's intentions.
export function packetMoments(ev) {
  const d = ev.duration, shots = ev.shots ?? [], out = [], add = (t, kind, label) => { t = Math.min(Math.max(0, t), d - .05); out.push({t: +t.toFixed(3), kind, label}); };
  add(.4, 'opening', 'first second'); add(Math.min(2.5, d / 4), 'opening', 'hook');
  for (const s of shots) add((s.start + s.end) / 2, 'shot', s.id);
  for (const s of shots.slice(1)) add(s.start + .35, 'transition', 'into ' + s.id);
  for (const b of ev.actionBeats ?? []) for (const [f, ph] of [[.08, 'before'], [.5, 'during'], [.92, 'after']]) add(b.start + (b.end - b.start) * f, 'mechanism', `${b.id} ${ph}`);
  add(d - .6, 'ending', 'last frame');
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
export function rubricSummary(r,canonical=false){
 const ratings=CRITERIA.map(c=>r.criteria?.[c]?.rating);
 if(ratings.some(x=>!(canonical&&x===null)&&(!Number.isInteger(x)||x<1||x>5)))fail('invalid rubric ratings');
 const assessed=ratings.filter(x=>x!==null), allRated=assessed.length===ratings.length;
 const score=allRated?assessed.reduce((a,b)=>a+b,0)*2/ratings.length:null;
 const complete=r.watched?.visual==='continuous-playback'&&r.watched?.audio==='listened'&&
  r.finalReview?.visual==='continuous-playback'&&r.finalReview?.audio==='listened';
 const material=(r.defects??[]).some(d=>['major','blocker'].includes(d.severity));
 return {version:1,scoreOutOf10:score===null?null:Math.round(score*1000)/1000,lowestRating:allRated?Math.min(...ratings):null,
  ...(canonical?{assessedCriteria:assessed.length,totalCriteria:ratings.length,assessedOnlyScore:assessed.length?Math.round(2000*assessed.reduce((a,b)=>a+b,0)/assessed.length)/1000:null}:{}),
  targetMet:score===null?null:score>=ARTISTIC_RUBRIC.target,completeDeclaredInspection:complete,
  qualificationCandidate:allRated&&complete&&!material&&Math.min(...ratings)>=3&&score>=ARTISTIC_RUBRIC.target&&r.verdict==='accept',
  limitation:'Equal-weight conversion of declared human/independent ratings; not automated perception or proof of reviewer independence'};
}
export function validateSemanticReview(p,r){
 if(!p.semanticWindows)return null;
 const rows=r.semanticReview;
 // Partial review may omit uninspected windows. Acceptance requires all.
 if(rows===undefined&&r.verdict!=='accept')return {reviewed:0,total:p.semanticWindows.length,complete:false};
 if(!Array.isArray(rows)||rows.length>p.semanticWindows.length)fail('invalid semantic review rows');
 const seen=new Set(),notes=new Set();
 for(const row of rows){
  const w=p.semanticWindows.find(x=>x.window===row?.window);
  if(!w||seen.has(row.window)||!['explained','partial','missing','unreviewed'].includes(row.status))fail('invalid or duplicate semantic review window');
  seen.add(row.window);
  if(row.status==='unreviewed'){if(r.verdict==='accept')fail('unreviewed semantic window');continue;}
  if(!Array.isArray(row.frames)||!row.frames.length||row.frames.some(f=>!w.frames.includes(f))||
     new Set(row.frames).size!==row.frames.length||!isGroundedObservation(row.observation,w.text??'')||
     typeof row.meaning!=='string'||row.meaning.trim().length<12)fail('semantic observation needs actual storyboard samples and specific visible relationship');
  const note=row.observation.trim().toLowerCase().replace(/\s+/g,' ');
  if(notes.has(note)&&w.phrase!==null)fail('repeated semantic observation; inspect the particular spoken proposition');
  notes.add(note);
  if(r.verdict==='accept'&&row.status!=='explained')fail('unresolved semantic window '+row.window);
 }
 if(r.verdict==='accept'&&seen.size!==p.semanticWindows.length)fail('accept requires every semantic window');
 return {reviewed:rows.filter(x=>x.status!=='unreviewed').length,total:p.semanticWindows.length,
  complete:rows.length===p.semanticWindows.length&&rows.every(x=>x.status==='explained')};
}

// ---------------------------------------------------------------------------------------------- build
export async function buildPacket({project, evidence, video, storyboard = null, out = 'visual/review-packet', hero = null, references = null, seed = null, cleanEvidence = null, cleanVideo = null}) {
  const root = await realpath(project), evFile = await projectFile(root, evidence), vidFile = await projectFile(root, video);
  const ev = JSON.parse(await readFile(evFile, 'utf8')), evSha = await hashFile(evFile), vSha = await hashFile(vidFile);
  if (ev.media?.sha256 !== vSha) fail('preview video does not match its evidence');
  if (!(ev.settings?.scale > 0 && ev.settings.scale < 1) || ev.window !== undefined || ev.failures?.length) fail('packet needs a complete lower-scale preview render');
  const manifest=JSON.parse(await readFile(join(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
  const cleanFirst=manifest.review_evidence_policy==='clean-first-v1';
  const sealed=cleanFirst&&manifest.review_integrity_policy==='sealed-first-pass-v1';
  let clean=null;
  if(cleanFirst){
    if(!cleanEvidence&&!cleanVideo){if(ev.cleanCapture){cleanEvidence=ev.cleanCapture.evidence;cleanVideo=ev.cleanCapture.video;}else if(ev.settings?.captions==='off'){cleanEvidence=evidence;cleanVideo=video;}}
    const ce=await projectFile(root,cleanEvidence),cv=await projectFile(root,cleanVideo),e=JSON.parse(await readFile(ce,'utf8'));
    validateCleanPreview(ev,e,await hashFile(cv),await hashFile(ce));
    clean={evidence:rel(root,ce),evidenceSha256:await hashFile(ce),video:rel(root,cv),videoSha256:await hashFile(cv)};
  }
  const dir = resolve(root, out); if (!inside(root, dir)) fail('packet folder must be inside the project');
  await mkdir(join(dir, 'frames'), {recursive: true}); await mkdir(join(dir, 'clips'), {recursive: true});
  if(cleanFirst)await mkdir(join(dir,'blind'),{recursive:true});
  const files = [], pin = async (p, role) => files.push({path: rel(dir, p), role, sha256: await hashFile(p)});
  const moments = packetMoments(ev);
  for (const [i, m] of moments.entries()) { const f = join(dir, 'frames', `${String(i + 1).padStart(2, '0')}-${m.kind}.png`); ff(['-ss', String(m.t), '-i', vidFile, '-frames:v', '1', f]); m.file = rel(dir, f); await pin(f, 'frame'); }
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
  const refs = [];
  if (references) { const rf = await projectFile(root, references), list = JSON.parse(await readFile(rf, 'utf8'));
    if (!Array.isArray(list) || !list.length) fail('references must be a non-empty array');
    for (const r of list) { if (!r?.title || !/^https?:\/\//.test(r.url ?? '') || !r.license) fail('each reference needs title, url and license');
      let file = null; if (r.file) { const src = await projectFile(root, r.file), dst = join(dir, 'references', basename(src)); await mkdir(dirname(dst), {recursive: true}); await copyFile(src, dst); await pin(dst, 'reference'); file = rel(dir, dst); }
      refs.push({title: r.title, url: r.url, license: r.license, notes: r.notes ?? null, file}); } }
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
      ff(['-ss',String(shotFrames[order[i]].t),'-i',cleanFile,'-frames:v','1',f]);
      await pin(f,'blind-frame');items.push({question:q.question,frame:rel(dir,f)});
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
    ...(semantic?{semanticWindows:semantic,artisticRubric:ARTISTIC_RUBRIC}:{}),
    ...(ev.visualClaimContext?{visualClaimContext:ev.visualClaimContext}:{}),
    plannedDirections: ev.plannedDirections ?? [], // authored intent only; compare after viewing the actual media
    diagnostics: audit ? {staticActions: audit.actions.filter(a => a.static).map(a => a.beat), advisories: audit.findings.map(f => ({id: f.id, kind: f.kind, ...(f.kind === 'blank-frame' ? {seconds: f.seconds} : {start: f.start, end: f.end})})), sparseShare: audit.sparseShare} : null,
    ...(blind?{evaluationPolicy:'clean-first-v1',blind}:{}),
    ...(sealed?{integrityPolicy:'sealed-first-pass-v1'}:{}),
    ...(manifest.review_response_policy==='canonical-response-v1'?{responsePolicy:'canonical-response-v1'}:{}),
    files, limitations: 'Frames and clips are from the lower-scale preview. The answer key is a local file: the comprehension sheet detects careless or invented answers, it cannot prove independence. Reviewer identity is declared by whoever records the review.'};
  await writeFile(join(dir, 'packet.json'), JSON.stringify(packet, null, 2) + '\n');
  await writeFile(join(dir, 'REVIEW.md'), reviewSheet(packet));
  return {packet, path: rel(root, join(dir, 'packet.json'))};
}

// Read-only dispatch instructions, not reviewer invocation or a review verdict.
// Canonical IDs and blank fields only: never generate a reviewer's judgments.
export function canonicalAnswers(comp,answers){
 if(!Array.isArray(comp?.questions)||!Array.isArray(comp?.options)||!Array.isArray(answers))fail('canonical comprehension questions, options and answers required');
 const ids=new Set(comp.questions.map(q=>q.question)),options=new Set(comp.options.map(o=>o.option)),seen=new Map();
 if(ids.size!==comp.questions.length||options.size!==comp.options.length||[...ids,...options].some(x=>!Number.isSafeInteger(x)))fail('invalid comprehension IDs');
 for(const a of answers){
  if(!a||!ids.has(a.question)||seen.has(a.question)||!(a.option===null||options.has(a.option)))fail('invalid, duplicate or unknown comprehension question/option');
  seen.set(a.question,a.option);
 }
 if(seen.size!==ids.size)fail('comprehension must explicitly cover every question; use null for unassessed');
 return comp.questions.map(q=>seen.get(q.question));
}
export function validateCanonicalRatings(r){
 for(const c of CRITERIA){
  const a=r.criteria?.[c];
  if(!a||typeof a.notes!=='string'||!a.notes.trim()||!(a.rating===null||Number.isInteger(a.rating)&&a.rating>=1&&a.rating<=5))fail('criterion '+c+' needs rating 1–5 or null and notes');
  if(r.verdict==='accept'&&a.rating===null)fail('accept cannot contain unassessed criteria');
 }
 const audio=r.watched?.audio==='listened'&&r.finalReview?.audio==='listened';
 if(!audio&&r.criteria['sound-and-narration'].rating!==null)fail('unlistened audio must have null rating');
 if(r.watched?.visual==='unavailable'&&CRITERIA.some(c=>c!=='sound-and-narration'&&r.criteria[c].rating!==null))fail('unavailable visual inspection must have null visual ratings');
 if(r.watched?.visual!=='continuous-playback'&&r.criteria.animation.rating!==null)fail('animation without continuous playback must have null rating');
}
export async function responseTemplate({project,packetFile,phase}){
 const root=await realpath(project),pf=await projectFile(root,packetFile),raw=await readFile(pf),p=JSON.parse(raw);
 if(p.responsePolicy!=='canonical-response-v1')fail('canonical response packet required');
 const reviewer={kind:null,name:'',context:''};
 if(phase==='blind')return {schema:'video-creator.blind-first-pass',version:1,packetSha256:sha(raw),reviewer:{kind:null,name:''},method:null,contextSeen:null,story:'',observations:p.blind.questions.map(q=>({question:q.question,sha256:p.files.find(f=>f.path===q.frame&&f.role==='blind-frame').sha256,observation:''}))};
 if(phase!=='contextual')fail('phase must be blind or contextual');
 const cf=p.files.find(f=>f.role==='comprehension'),cp=await projectFile(root,resolve(dirname(pf),cf.path));
 if(!inside(dirname(pf),cp)||await hashFile(cp)!==cf.sha256)fail('comprehension artifact changed');
 const comp=JSON.parse(await readFile(cp,'utf8'));
 const frameRow=m=>({frame:m.file,sha256:p.files.find(f=>f.path===m.file).sha256});
 return {schema:REVIEW_SCHEMA,version:1,packet:{sha256:sha(raw)},reviewer,verdict:null,firstPass:null,
  criteria:Object.fromEntries(CRITERIA.map(c=>[c,{rating:null,notes:''}])),defects:[],
  watched:{visual:null,audio:null,inspection:{visual:null,audio:null,scope:''},visualStory:'',audioNotes:'',blindObservations:p.blind.questions.map(q=>({question:q.question,observation:''})),observations:p.clips.map(c=>({file:c.file,sha256:p.files.find(f=>f.path===c.file).sha256,observation:''}))},
  comprehension:{answers:comp.questions.map(q=>({question:q.question,option:null}))},
  shotReview:p.narration.map(s=>({shot:s.shot,...frameRow(p.moments.find(m=>m.kind==='shot'&&m.label===s.shot)),status:null,subjectEnvironment:'',meaning:'',compositionContinuity:''})),
  actionReview:p.moments.filter(m=>m.kind==='mechanism').map(m=>({label:m.label,...frameRow(m),status:null,observation:''})),
  semanticReview:(p.semanticWindows??[]).map(w=>({window:w.window,status:'unreviewed',frames:[],observation:'',meaning:''})),finalReview:null};
}
export function reviewHandoff(p, packetPath, {compact=false}={}) {
  const folder = packetPath.replace(/\\/g, '/').split('/').slice(0,-1).join('/');
  const file = name => folder ? folder+'/'+name : name;
  return {
    status:'review-required-for-artistic-acceptance',
    ...(p.responsePolicy?{responseTemplates:'Generate reviewer-owned blank JSON using review-packet.mjs template --project P --packet PACKET --phase blind|contextual. Send only the blind template before contextual access. Null is unassessed; never guess or convert answers.'}:{}),
    firstPass:p.blind?{paths:[file('blind')],instruction:'Use an authorized fresh reviewer context. Inspect silent sequence and anonymous images; preserve the actual response before contextual access.',...(p.integrityPolicy?{seal:'Run review-packet.mjs seal-first-pass with the actual reviewer response before contextual handoff; give reviewer packet SHA-256 and anonymous image hashes only.'}:{})}:null,
    contextualPass:{paths:[file('packet.json'),file('REVIEW.md'),...(compact?[]:p.files.filter(f=>f.role!=='answer-key'&&!f.path.startsWith('private/')&&f.role!=='blind-instructions').map(f=>file(f.path))),p.preview.video],instruction:'After the first pass, inspect actual preview and clips, compare against original request and planned directions, return observed defects and limitations. No answer key or producer verdict.',...(compact?{artifactIndex:file('packet.json'),artifactCount:p.files.filter(f=>f.role!=='answer-key'&&!f.path.startsWith('private/')&&f.role!=='blind-instructions').length,indexInstruction:'Use packet files, moments and clips as the full contextual index; inspect all required actual artifacts, exclude private/ and answer-key. Compact navigation does not reduce review coverage.'}:{})},
    finalPass:{instruction:'After sound completion give the same separate reviewer the actual final mixed video and hash; obtain its response before recording acceptance and canonical QA.'},
    unavailable:'Use producer critique for repairs only; retain candidate and state the actual host capability, permission or resource limitation. No automatic dispatch or proof of independence.'
  };
}

function reviewSheet(p) {
  const L = ['# Independent review packet', '', `Status: **${p.status}**. The producer has given no verdict. Review only what is in this folder.`, '',
    ...(p.blind?['## First pass — visual only','','Send ONLY the blind/ directory to a fresh reviewer. Preserve their independent observations before sending the contextual packet files. Do not send private/ or packet.json (which contains context) in the first pass. The second pass uses the actual preview playback with narration; inspect each required action clip and compare the actual world with planned directions. Audio here is preview narration, not final mixed delivery.','']:[]),
    '## What to look at', '', 'Autonomous producers: for review-before-capture-v1 projects, obtain and record independent contextual preview findings before full-scale capture. Repair material findings and obtain a current review before capture. Request final mixed review before QA. If delegation is unavailable report the concrete limitation; no extra user request is needed.', '', '- `overview.png`: one frame every 2 s.', '- `hero/`: the principal subject from six viewpoints (if present), and `references/` with sources.',
    '- `frames/`: opening, every shot, every cut, every mechanism (before/during/after) and the ending.', '- `clips/`: playable opening, mechanism, cut and ending clips (with sound).',
    '- `comprehension.json`: match each frame to its narration line using the picture only (do not open `answer-key.json`).', '',
    '## Narration by shot', '', ...p.narration.map(l => `- **${l.shot}** (${l.start.toFixed(1)}–${l.end.toFixed(1)} s): ${l.narration}`), '',
    '## Compare planned directions after viewing', '', 'The following is producer intent, not a description of the rendered frames. Compare the actual subject, environment, action, camera, continuity and sound with this plan; report missing essential elements as defects. Do not infer that a planned detail is visible.', '',
    ...(p.plannedDirections ?? []).map(s => '- **'+s.shot+'**: '+JSON.stringify(s.direction)), '',
    ...(p.visualClaimContext?['## Source scope in actual visual windows','','Read visualClaimContext in packet.json during the contextual pass only. Compare actual labels, geometry and spoken claims with the referenced metric, population, period, denominator, uncertainty and event status. Source attribution is not a substitute for scope. Unreferenced claims and semantic accuracy still require inspection.','']:[]),
    ...(p.semanticWindows?['## Spoken propositions and visual evidence','','Use the original pinned storyboard and packet semanticWindows. For every measured window inspect its actual sampled frames, state what is visible and whether it conveys the spoken proposition. Record semanticReview rows {window,status,frames,observation,meaning}; status explained/partial/missing/unreviewed. Partial inspection is not acceptance. No additional rendered artifacts required.','']:[]),
    ...(p.responsePolicy?['Use canonical response templates. Answer with {question,option}; option is an integer ID or null, never a text-to-index guess. Unassessed criteria use null with explanation. Unlistened audio and animation without continuous playback must not receive numeric ratings.']:[]),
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
    f.contextSeen!==false||typeof f.story!=='string'||!isGroundedObservation(f.story))fail('first pass needs declared blind inspection and original observations');
 if(!Array.isArray(f.observations)||f.observations.length!==p.blind.questions.length)fail('first pass must cover every anonymous image');
 const seen=new Set();
 for(const o of f.observations){
  const item=p.blind.questions.find(q=>q.question===o.question);
  if(!item||seen.has(o.question)||!p.files.some(x=>x.path===item.frame&&x.sha256===o.sha256&&x.role==='blind-frame')||!isGroundedObservation(o.observation))fail('first pass observation must bind actual anonymous image');
  seen.add(o.question);
 }
 verifyGroundedNotes(f.observations.map(o=>({text:o.observation,context:'',where:'blind image '+o.question,sample:true})));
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
 return {path:target,sha256:sha(bytes),packetSha256:sha(raw),scope:'local preserved declaration; no identity or access-order attestation'};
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
 verifyGroundedNotes(entries);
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
 const failNote=v=>typeof v!=='string'||v.trim().length<12;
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
  const recordPath = 'visual/independent-review.json';
  let bytes;
  try { bytes = await readFile(resolve(root, recordPath)); }
  catch (e) {
    if (e.code !== 'ENOENT') throw e;
    if (typeof unavailableReason !== 'string' || unavailableReason.trim().length < 12 || unavailableReason.length > 2000)
      fail('current independent preview findings required before full-scale capture; record the provisional review or state the concrete reviewer-unavailability limitation with --review-unavailable');
    return {policy, status:'review-unavailable-candidate', packetSha256:packetSha,
      reason:unavailableReason.trim(), limitation:'Declared host limitation only; no independent preview clearance or artistic acceptance.'};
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
  if (r.defects.some(d=>['blocker','major'].includes(d.severity)))
    fail('unresolved major or blocker preview findings; repair source, regenerate preview and obtain current independent findings before full-scale capture');
  if (!['partial','continuous-playback'].includes(r.watched?.visual) ||
      !Array.isArray(r.watched?.observations) || !r.watched.observations.length ||
      r.watched.observations.some(o=>!p.files?.some(f=>f.path===o.file&&f.sha256===o.sha256) ||
        typeof o.observation !== 'string' || o.observation.trim().length<12))
    fail('provisional findings need actual observed preview artifacts; unavailable visual inspection is not clearance');
  const snapshot=await preserveReview(root,bytes);
  return {policy,status:'reviewed-candidate',packetSha256:packetSha,
    ...snapshot,reviewer:r.reviewer.kind,
    minorDefects:r.defects.length,visual:r.watched.visual,audio:r.watched.audio,
    limitation:'Declared provisional findings only; no final artistic acceptance or proof of playback.'};
}

export async function verifyPacket({project, packetFile, expected, bindingFor, recomputeFrameAudit = null, unavailableReason = null}) {
  const root = await realpath(project), pf = await projectFile(root, packetFile), raw = await readFile(pf), p = JSON.parse(raw.toString('utf8')), dir = dirname(pf);
  if (p?.schema !== PACKET_SCHEMA || p.version !== 1 || p.policy !== INDEPENDENT || p.producerVerdict !== null || p.status !== 'awaiting-independent-review') fail('not an unreviewed independent-v1 packet');
  if (!Array.isArray(p.files) || !p.files.length) fail('packet lists no files');
  for (const f of p.files) { const abs = resolve(dir, f.path); if (!inside(dir, abs)) fail('packet file escapes the packet'); if (await hashFile(abs).catch(() => '') !== f.sha256) fail('packet file changed: ' + f.path); }
  const evFile = await projectFile(root, p.preview.evidence), ev = JSON.parse(await readFile(evFile, 'utf8'));
  if (await hashFile(evFile) !== p.preview.evidenceSha256) fail('preview evidence changed since the packet was built');
  const vid = await projectFile(root, p.preview.video);
  if (await hashFile(vid) !== p.preview.videoSha256 || ev.media?.sha256 !== p.preview.videoSha256) fail('preview video changed since the packet was built');
  if (!expected.preflight?.binding || ev.preflight?.binding !== expected.preflight.binding || bindingFor(ev) !== expected.preflight.binding) fail('packet preview was rendered from a different topic, plan, narration or configuration');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (!same((ev.shots ?? []).map(s => [s.id, s.start, s.end]), (expected.shots ?? []).map(s => [s.id, s.start, s.end]))) fail('packet preview does not cover the current shots');
  const manifest=JSON.parse(await readFile(join(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e;}));
  if(manifest.review_evidence_policy==='clean-first-v1')await verifyCleanEvidence(root,p,ev);
  const admission = await verifyPreviewAdmission({project:root,packetFile:pf,manifest,unavailableReason});
  if (admission && admission.packetSha256 !== sha(raw)) fail('packet changed during preview admission');
  // Required action that does not move is a contradiction, whatever anyone writes: re-derived from pixels.
  let staticActions = p.diagnostics?.staticActions ?? [];
  if (recomputeFrameAudit && p.preview.storyboard) {
    const sbFile = await projectFile(root, p.preview.storyboard.path), raw = await readFile(sbFile);
    if (sha(raw) !== p.preview.storyboard.sha256) fail('storyboard changed since the packet was built');
    const fresh = await recomputeFrameAudit({video: vid, videoSha256: p.preview.videoSha256, board: JSON.parse(raw.toString('utf8')), boardSha256: p.preview.storyboard.sha256});
    staticActions = fresh.actions.filter(a => a.static).map(a => a.beat);
  }
  if (staticActions.length) fail('required action does not change on screen in beat(s) ' + staticActions.join(', ') + '; repair the animation, re-render the preview and rebuild the packet');
  return {schema: PACKET_SCHEMA, status: 'candidate-packet', artisticReview: 'candidate', packetPath: rel(root, pf), packetSha256: sha(raw),
    evidencePath: p.preview.evidence, evidenceSha256: p.preview.evidenceSha256, videoPath: p.preview.video, videoSha256: p.preview.videoSha256, binding: expected.preflight.binding,
    advisories: p.diagnostics?.advisories?.length ?? 0, ...(admission?{admission}:{})};
}

// ---------------------------------------------------------------------------------------------- record (outside reviewer)
export function validateArtisticAcceptance(p,r){
 if(r.verdict!=='accept')return;
 if(r.defects.some(d=>['major','blocker'].includes(d.severity)))fail('unresolved major or blocker defect prevents acceptance');
 const notes=v=>typeof v==='string'&&v.trim().length>=12;
 const rows=r.shotReview;
 if(!Array.isArray(rows)||rows.length!==p.narration.length)fail('review every shot against actual visible content');
 for(const [i,s] of p.narration.entries()){
  const row=rows[i],frame=p.moments.find(m=>m.kind==='shot'&&m.label===s.shot);
  if(row?.shot!==s.shot||row.status!=='passed'||row.frame!==frame?.file||!p.files.some(f=>f.path===row.frame&&f.sha256===row.sha256)||
    !['subjectEnvironment','meaning','compositionContinuity'].every(k=>notes(row[k])))fail('missing or unresolved observed shot review '+s.shot);
 }
 const actionMoments=p.moments.filter(m=>m.kind==='mechanism');
 const actions=r.actionReview;
 if(!Array.isArray(actions)||actions.length!==actionMoments.length)fail('review each actual action state');
 for(const [i,m] of actionMoments.entries()){
  const a=actions[i];
  if(a?.label!==m.label||a.frame!==m.file||a.status!=='passed'||!notes(a.observation)||!p.files.some(f=>f.path===m.file&&f.sha256===a.sha256))fail('unresolved actual action state '+m.label);
 }
 const groups=new Map();
 for(const a of actions){const id=a.label.replace(/ (before|during|after)$/,'');if(!groups.has(id))groups.set(id,[]);groups.get(id).push(a.observation.trim());}
 for(const obs of groups.values())if(obs.length!==3||new Set(obs).size!==3)fail('action states need distinct observations');
 const final=r.finalReview;
 if(!final||final.visual!=='continuous-playback'||final.audio!=='listened'||!notes(final.visualNotes)||!notes(final.audioNotes)||!isSha(final.videoSha256)||typeof final.video!=='string')fail('accept needs actual final mixed video viewing and listening');
}
export async function recordReview({project, packetFile, reviewFile, out = 'visual/independent-review.json'}) {
  const root = await realpath(project), pf = await projectFile(root, packetFile), praw = await readFile(pf), p = JSON.parse(praw.toString('utf8')), dir = dirname(pf);
  const reviewBytes=await readFile(await projectFile(root,reviewFile));
  const r=JSON.parse(reviewBytes.toString('utf8'));
  const canonical=p.responsePolicy==='canonical-response-v1';
  if (r?.schema !== REVIEW_SCHEMA || r.version !== 1) fail('review must use schema ' + REVIEW_SCHEMA);
  if (r.packet?.sha256 !== sha(praw)) fail('review is not for this packet (packet.sha256 mismatch)');
  if (!REVIEWER_KINDS.includes(r.reviewer?.kind)) fail('reviewer.kind must be one of ' + REVIEWER_KINDS.join(', ') + ' (the producing session cannot review its own film)');
  if (typeof r.reviewer.name !== 'string' || !r.reviewer.name.trim() || typeof r.reviewer.context !== 'string' || r.reviewer.context.trim().length < 12) fail('reviewer needs a name and a context describing how the review was done');
  if(canonical)validateCanonicalRatings(r);
  else for (const c of CRITERIA) { const a = r.criteria?.[c]; if (!a || !Number.isInteger(a.rating) || a.rating < 1 || a.rating > 5 || typeof a.notes !== 'string' || !a.notes.trim()) fail('criterion ' + c + ' needs an integer rating 1–5 and notes'); }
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
    validateSemanticReview(p,r);
    if(inspectionManifest.review_response_policy==='canonical-response-v1'&&!canonical)fail('canonical response packet required');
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
    }
  }
  const keyFile = p.files.find(f => f.role === 'answer-key'), key = keyFile ? JSON.parse(await readFile(join(dir, keyFile.path), 'utf8')).key : [];
  let answers = r.comprehension?.answers;
  if(canonical){
    const cf=p.files.find(f=>f.role==='comprehension');
    if(!cf)fail('missing comprehension artifact');
    const cp=await projectFile(root,resolve(dir,cf.path));
    if(!inside(dir,cp)||await hashFile(cp)!==cf.sha256)fail('comprehension artifact changed');
    answers=canonicalAnswers(JSON.parse(await readFile(cp,'utf8')),answers);
    if(r.verdict==='accept'&&answers.includes(null))fail('accept requires assessed comprehension answers');
  }
  if (key.length && (!Array.isArray(answers) || answers.length !== key.length)) fail('comprehension answers must cover every question');
  const correct = key.filter((k, i) => answers[i] === k).length;
  if(p.integrityPolicy==='sealed-first-pass-v1'&&r.verdict==='accept'&&(!key.length||correct/key.length<.8))fail('accept requires at least 80% comprehension matches');
  const response=canonical?await preserveReview(root,reviewBytes):null;
  const record = {schema: 'video-creator.independent-review-record', version: 1, recorded: new Date().toISOString(), packet: {path: rel(root, pf), sha256: sha(praw)},
    ...(p.evaluationPolicy?{evaluationPolicy:p.evaluationPolicy}:{}),
    ...(p.integrityPolicy?{integrityPolicy:p.integrityPolicy,firstPass:r.firstPass??null}:{}),
    ...(canonical?{responsePolicy:p.responsePolicy,originalResponse:response}:{}),
    preview: p.preview, reviewer: r.reviewer, watched: r.watched ?? null, verdict: r.verdict, status: r.verdict === 'accept' ? 'accepted' : 'revise',
    criteria: r.criteria, defects: r.defects, ...(p.semanticWindows?{semanticReview:r.semanticReview??[],semanticCoverage:validateSemanticReview(p,r),rubric:rubricSummary(r,canonical)}:{}), ...(p.evaluationPolicy?{shotReview:r.shotReview??null,actionReview:r.actionReview??null,finalReview:r.finalReview??null}:{}), comprehension: key.length ? {correct, total: key.length,...(canonical?{assessed:answers.filter(a=>a!==null).length,answers:r.comprehension.answers}:{})} : null,
    limitations: 'Reviewer identity and independence are declared by the person or session that recorded this review; code cannot verify them. Owner publication approval remains separate.'};
  const of = resolve(root, out); if (!inside(root, of)) fail('record must be inside the project');
  const encoded=Buffer.from(JSON.stringify(record,null,2)+'\n');
  await mkdir(dirname(of), {recursive: true});
  if(!inside(root,await realpath(dirname(of))))fail('review record folder escapes project');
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
    return {status: r.status, reviewer: r.reviewer?.kind, verdict: r.verdict}; }
  catch { return {status: 'candidate', reason: 'no independent review recorded'}; }
}

// R04.2: historical findings are pointers, not new observations. Compare complete
// decoded captioned and clean frame sequences on the exact measured clock.
export function regressionScope({previous,current,oldFrames,newFrames,oldClean,newClean,history,fps}){
 const all=current.semanticWindows??[];
 if(!Number.isInteger(fps)||fps<1||!Array.isArray(oldFrames)||!Array.isArray(newFrames)||!Array.isArray(oldClean)||!Array.isArray(newClean)||
 !newFrames.length||[oldFrames,oldClean,newClean].some(x=>x.length!==newFrames.length)||[oldFrames,newFrames,oldClean,newClean].some(a=>a.some(x=>!isSha(x))))fail('regression needs complete aligned decoded frame hashes');
 const changed=[];
 for(let i=0;i<newFrames.length;i++)if(oldFrames[i]!==newFrames[i]||oldClean[i]!==newClean[i])changed.push(i);
 const affected=new Set();
 const shots=current.narration??[];
 // Inspect changed shots plus both neighboring shots; timing changes fall back
 // before this function is called. A frame exactly at the cut belongs to next shot.
 for(const i of changed){
  const s=shots.findIndex(x=>x.start<=i/fps&&i/fps<x.end);
  if(s<0){for(const x of shots)affected.add(x.shot);break;}
  for(let j=Math.max(0,s-1);j<=Math.min(shots.length-1,s+1);j++)affected.add(shots[j].shot);
 }
 const rows=[],retained=[];
 for(const w of all){
  const prior=previous.semanticWindows?.find(x=>x.window===w.window);
  const observed=history.semanticReview?.find(x=>x.window===w.window);
  const near=shots.some(s=>affected.has(s.shot)&&w.start<s.end&&w.end>s.start);
  // Require identical entire window and unchanged contextual proposition.
  // Never inherit partial, missing or unreviewed historical findings.
  const eligible=!near&&JSON.stringify(prior)===JSON.stringify(w)&&observed?.status==='explained'&&Array.isArray(observed.frames)&&observed.frames.length&&observed.frames.every(i=>w.frames.includes(i));
  if(eligible){validateSemanticReview({semanticWindows:[w]},{verdict:'revise',semanticReview:[observed]});retained.push({window:w.window,sourceWindow:w.window,observation:observed});}
  else rows.push(w.window);
 }
 return {changedFrames:changed.length,totalFrames:newFrames.length,affectedShots:[...affected],reviewWindows:rows,retained};
}
async function regressionPacket(root,path){
 const pf=await projectFile(root,path),raw=await readFile(pf),p=JSON.parse(raw),dir=dirname(pf);
 if(p.schema!==PACKET_SCHEMA||p.version!==1||p.responsePolicy!=='canonical-response-v1'||p.evaluationPolicy!=='clean-first-v1'||!p.semanticWindows?.length)fail('regression requires canonical clean-first packets with semantic windows');
 for(const f of p.files){const abs=await projectFile(root,resolve(dir,f.path));if(!inside(dir,abs)||await hashFile(abs)!==f.sha256)fail('regression packet artifact changed '+f.path);}
 const ef=await projectFile(root,p.preview.evidence),vf=await projectFile(root,p.preview.video),ev=JSON.parse(await readFile(ef,'utf8'));
 if(await hashFile(ef)!==p.preview.evidenceSha256||await hashFile(vf)!==p.preview.videoSha256||ev.media?.sha256!==p.preview.videoSha256||ev.failures?.length||ev.window!==undefined||ev.batch!==undefined)fail('regression preview changed or incomplete');
 await verifyCleanEvidence(root,p,ev);
 if(!p.preview.storyboard)fail('regression requires pinned storyboard');
 const sb=await projectFile(root,p.preview.storyboard.path);
 if(await hashFile(sb)!==p.preview.storyboard.sha256)fail('regression storyboard changed');
 return {p,ev,pf,sha256:sha(raw),video:vf,clean:await projectFile(root,p.blind.video)};
}
export async function buildRegression({project,previousPacket,packetFile,previousReview,out='visual/regression-review'}){
 const root=await realpath(project),old=await regressionPacket(root,previousPacket),now=await regressionPacket(root,packetFile);
 if(old.sha256===now.sha256)fail('regression needs distinct packet revisions');
 const rf=await projectFile(root,previousReview),bytes=await readFile(rf),history=JSON.parse(bytes);
 const historySha=sha(bytes);
 if(rel(root,rf)!=='visual/review-records/'+historySha+'.json'||history.schema!=='video-creator.independent-review-record'||history.responsePolicy!=='canonical-response-v1'||history.packet?.sha256!==old.sha256||history.packet?.path!==rel(root,old.pf)||history.preview?.videoSha256!==old.p.preview.videoSha256||history.preview?.evidenceSha256!==old.p.preview.evidenceSha256||!REVIEWER_KINDS.includes(history.reviewer?.kind))fail('regression needs immutable previous independent review record');
 const original=history.originalResponse,originalFile=await projectFile(root,original?.recordPath);
 if(original.recordPath!=='visual/review-records/'+original.recordSha256+'.json'||await hashFile(originalFile)!==original.recordSha256)fail('historical reviewer response changed');
 const response=JSON.parse(await readFile(originalFile,'utf8'));
 if(response.packet?.sha256!==old.sha256||JSON.stringify(response.semanticReview??[])!==JSON.stringify(history.semanticReview??[])||JSON.stringify(response.defects)!==JSON.stringify(history.defects)||JSON.stringify(response.reviewer)!==JSON.stringify(history.reviewer))fail('historical reviewer response mismatch');
 validateSemanticReview(old.p,{verdict:'revise',semanticReview:history.semanticReview});
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 // No historical reuse across changed narration, source scope, plan intent, clock
 // or visual dimensions. These conditions deliberately favor complete review.
 const compatible=old.ev.frames===now.ev.frames&&old.ev.duration===now.ev.duration&&old.ev.settings?.fps===now.ev.settings?.fps&&same(old.ev.output,now.ev.output)&&same(old.p.narration,now.p.narration)&&same(old.p.plannedDirections,now.p.plannedDirections)&&same(old.p.visualClaimContext,now.p.visualClaimContext)&&same(old.p.semanticWindows,now.p.semanticWindows)&&isSha(old.ev.inputs?.audio?.sha256)&&old.ev.inputs.audio.sha256===now.ev.inputs?.audio?.sha256&&isSha(old.ev.inputs?.plan?.sha256)&&old.ev.inputs.plan.sha256===now.ev.inputs?.plan?.sha256;
 let scope={changedFrames:null,totalFrames:now.ev.frames,affectedShots:now.p.narration.map(s=>s.shot),reviewWindows:now.p.semanticWindows.map(w=>w.window),retained:[]};
 if(compatible){
  const options={expectedFrames:now.ev.frames,fps:now.ev.settings.fps};
  // Sequential decode keeps memory bounded and avoids four concurrent FFmpeg processes.
  const oldFrames=await decodedFrameHashes(old.video,options),newFrames=await decodedFrameHashes(now.video,options),oldClean=await decodedFrameHashes(old.clean,options),newClean=await decodedFrameHashes(now.clean,options);
  scope=regressionScope({previous:old.p,current:now.p,oldFrames,newFrames,oldClean,newClean,history,fps:options.fps});
 }
 const doc={schema:'video-creator.regression-review-packet',version:1,status:'repair-inspection-only',admission:false,previous:{packet:rel(root,old.pf),sha256:old.sha256,review:rel(root,rf),reviewSha256:historySha},current:{packet:rel(root,now.pf),sha256:now.sha256},compatible,...scope,previousDefects:history.defects,
  windows:now.p.semanticWindows.filter(w=>scope.reviewWindows.includes(w.window)),storyboard:now.p.preview.storyboard,
  clips:now.p.clips.map(c=>({...c,path:rel(root,resolve(dirname(now.pf),c.file))})),
  limitation:'Historical observations remain historical. Review affected windows and prior defects directly, including transitions. No current blind pass, artistic ratings, acceptance or full-scale capture clearance is created.'};
 const dir=resolve(root,out);if(!inside(root,dir))fail('regression output must be project-local');
 await mkdir(dir,{recursive:true});if(!inside(root,await realpath(dir)))fail('regression output escapes project');
 const encoded=Buffer.from(JSON.stringify(doc,null,2)+'\n'),digest=sha(encoded),file=join(dir,digest+'.json');
 try{await writeFile(file,encoded,{flag:'wx'});}catch(e){if(e.code!=='EEXIST')throw e;}
 if(await hashFile(file)!==digest)fail('regression packet archive changed');
 return {path:rel(root,file),sha256:digest,compatible,changedFrames:scope.changedFrames,totalFrames:scope.totalFrames,reviewWindows:scope.reviewWindows,retainedWindows:scope.retained.map(x=>x.window),admission:false,template:{schema:'video-creator.regression-review-response',version:1,packetSha256:digest,reviewer:{kind:null,name:'',context:''},semanticReview:scope.reviewWindows.map(window=>({window,status:'unreviewed',frames:[],observation:'',meaning:''})),priorDefects:history.defects.map((_,index)=>({index,status:null,observation:''})),newDefects:[]}};
}
export async function recordRegression({project,packetFile,reviewFile}){
 const root=await realpath(project),pf=await projectFile(root,packetFile),raw=await readFile(pf),p=JSON.parse(raw),digest=sha(raw);
 if(p.schema!=='video-creator.regression-review-packet'||p.version!==1||p.admission!==false||basename(pf)!==digest+'.json')fail('invalid regression packet');
 // Re-derive scope from exact historical artifacts, not producer-edited lists.
 const derived=await buildRegression({project:root,previousPacket:p.previous.packet,packetFile:p.current.packet,previousReview:p.previous.review,out:rel(root,dirname(pf))});
 if(derived.sha256!==digest)fail('regression packet scope changed');
 const bytes=await readFile(await projectFile(root,reviewFile)),r=JSON.parse(bytes);
 if(r.schema!=='video-creator.regression-review-response'||r.version!==1||r.packetSha256!==digest||!REVIEWER_KINDS.includes(r.reviewer?.kind)||!r.reviewer.name?.trim()||typeof r.reviewer.context!=='string'||r.reviewer.context.trim().length<12)fail('regression needs independent reviewer declaration');
 if(!Array.isArray(r.semanticReview)||r.semanticReview.length!==p.reviewWindows.length||!Array.isArray(r.priorDefects)||r.priorDefects.length!==p.previousDefects.length||!Array.isArray(r.newDefects))fail('regression must explicitly cover target windows and prior defects');
 validateSemanticReview({semanticWindows:p.windows},{verdict:'revise',semanticReview:r.semanticReview});
 const seen=new Set();
 for(const x of r.priorDefects){if(!Number.isInteger(x.index)||x.index<0||x.index>=p.previousDefects.length||seen.has(x.index)||!['resolved','unresolved','unassessed'].includes(x.status)||typeof x.observation!=='string'||x.observation.trim().length<12)fail('invalid prior defect disposition');seen.add(x.index);}
 if(r.newDefects.some(x=>!['minor','major','blocker'].includes(x?.severity)||!x.where||!x.description))fail('invalid new regression defect');
 const original=await preserveReview(root,bytes);
 const record={schema:'video-creator.regression-review-record',version:1,status:'repair-inspection-only',admission:false,packet:{path:rel(root,pf),sha256:digest},originalResponse:original,reviewer:r.reviewer,historicalWindows:p.retained.map(x=>x.window),freshWindows:r.semanticReview.filter(x=>x.status!=='unreviewed').map(x=>x.window),semanticReview:r.semanticReview,priorDefects:r.priorDefects,newDefects:r.newDefects,limitation:'Not a current independent artistic review or capture admission record.'};
 const pin=await preserveReview(root,Buffer.from(JSON.stringify(record,null,2)+'\n'));
 return {...record,...pin};
}
