// P042.5A: integrity and coverage of a declared preview review, not an automatic artistic judge.
import {realpath,stat,readFile,mkdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {resolve,relative,isAbsolute,sep,join,dirname} from 'node:path';
import {FRAME_AUDIT_SCHEMA,FRAME_AUDIT_VERSION,THRESHOLDS,sameAudit,decodeFrames,measureStoryboard,passthroughArgs} from './frame-audit.mjs';
import {verifyPreviewAdmission} from './review-packet.mjs';
const fail=message=>{throw Object.assign(new Error(message),{code:'preview-review-invalid'});};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const note=v=>typeof v==='string'&&v.trim().length>0&&v.length<=4000;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Visual News review is an evidence-completeness contract, not an aesthetic classifier.
const specific=v=>note(v)&&v.trim().length>=12&&!/^(?:pass(?:ed)?|good|ok(?:ay)?|great|done|verified|n\/?a|none|looks good|looks great|all good|no issues|placeholder|todo)[.!\s]*$/i.test(v.trim());
const normalized=v=>String(v).trim().toLowerCase().replace(/\s+/g,' ');
const boilerplate=v=>/^(?:all (?:shots|scenes|transitions|checks) (?:look good|are correct|passed)|(?:the )?(?:shot|scene|transition|animation|visuals?) (?:is|are) (?:good|correct|fine|clear|appropriate|well done)|no (?:visual |material )?(?:defects|problems|issues)(?: found| observed)?)[.!\s]*$/i.test(String(v).trim());
// Reject observed metadata-derived review templates; this is not a perception detector.
const metadataTemplate=v=>/^(?:early|mid(?:dle)?|late)\s+phrase\b.*\b(?:geometry and caption|updated state and label)\b/i.test(String(v).trim())||
 /^(?:early|mid(?:dle)?|late)\s+phrase\s+\S+\s+in\s+.+?:\s*subject geometry and caption\b/i.test(String(v).trim())||
 /^(?:before|during|after)\s+\S+\s*\(frame\s+\d+\):\s*(?:active transition and callout visible at mid-beat|initial state|final state)/i.test(String(v).trim());

// The following are observed RC.18 producer templates, not pixel observations.
// Specific nouns and timestamps do not turn a state label into evidence.
const rc18Template=v=>/^(?:early state of|progressed state of|stable framing of|retained legibility of)\s+.+\s+at\s+\d+(?:\.\d+)?s[.!\s]*$/i.test(String(v).trim())||
 /^observed\s+.+\s+(?:initial state|active progression|completed state)\s+at frame\s+\d+\s+in\s+[^\s]+\.png[.!\s]*$/i.test(String(v).trim())||
 /^in\s+.+\(\s*\d+(?:\.\d+)?s\s*[-–]\s*\d+(?:\.\d+)?s\s*\),.+remains legible and purposeful on screen while narration advances[.!\s]*$/i.test(String(v).trim())||
 /^phrase\s+(?:\d+|pause)\s*\([^)]*\)\s*(?:pairs spoken context|holds .+ clearly above lower .+ captions).*audio listening unreviewed[.!\s]*$/i.test(String(v).trim())||
 /^intentional hold on .+ so viewer can read the comparison\/schematic during phrase (?:\d+|pause)[.!\s]*$/i.test(String(v).trim());

const concrete=v=>specific(v)&&!boilerplate(v)&&!metadataTemplate(v)&&!rc18Template(v);
const uniqueNotes=rows=>new Set(rows.map(normalized)).size===rows.length;
// Public helper for focused regression tests. A passing result is only a text check.
export function isConcreteObservation(value){return concrete(value);}

// Check declared observations, not their actual truth or visual quality.
export function verifySceneObservations(review,shots){
 const rows=review.shots,joins=review.joins;
 if(!concrete(review.summary)||!rows.every(s=>['visibleAction','meaning','observation'].every(k=>concrete(s[k])))||
    !joins.every(j=>concrete(j.observation)))fail('subject-neutral review needs specific observed shot, join and summary notes');
 if(!uniqueNotes(rows.map(s=>s.observation))||!uniqueNotes(joins.map(j=>j.observation)))
    fail('repeated shot or join observations; inspect each actual passage or cut');
 if(!uniqueNotes(review.editorial.shots.map(s=>s.progression)))fail('repeated editorial progression observations; inspect each actual shot');
 return {status:'declared-specific',shots:shots.length,joins:joins.length};
}

// Bind the declared samples to the actual capture clock. This does not
// verify PNG pixels or whether a reviewer looked at them.
export function verifyStoryboardClock(board,windows,fps,count){
 if(board?.version!==1||board.status!=='captured-not-reviewed'||board.fps!==fps||board.frames!==count||
    !Number.isSafeInteger(count)||count<=0||!Number.isFinite(fps)||fps<=0)fail('storyboard frame clock mismatch');
 const rows=board.pages.flatMap(p=>p.rows??[]);
 if(rows.length!==windows.length)fail('storyboard frame clock mismatch');
 for(let i=0;i<windows.length;i++){
  const w=windows[i],row=rows[i],samples=row.samples;
  if(!Array.isArray(samples)||samples.length!==3)fail('storyboard sample clock mismatch');
  for(let j=0;j<3;j++){
   const s=samples[j],t=w.start+(w.end-w.start)*[.05,.5,.95][j],x=t*fps;
   // Allow tiny floating-point differences at an exact integer boundary
   // between the Python capture and JS verifier, not arbitrary frame drift.
   const lo=Math.max(0,Math.min(count-1,Math.floor(x-1e-8))),hi=Math.max(0,Math.min(count-1,Math.floor(x+1e-8)));
   if(!Number.isFinite(s?.requestedSeconds)||Math.abs(s.requestedSeconds-t)>1e-7||
      !Number.isSafeInteger(s.frame)||s.frame<lo||s.frame>hi||
      !Number.isFinite(s.frameSeconds)||Math.abs(s.frameSeconds-s.frame/fps)>1e-7)
    fail('storyboard sample clock mismatch at window '+(i+1));
  }
  if(row.distinctFrames!==new Set(samples.map(s=>s.frame)).size)fail('storyboard distinct frame count mismatch');
 }
 return {status:'declared-clock-matched',windows:rows.length};
}

export function verifyEditorialReview(editorial,shots){
  const e=editorial, opening=e?.opening,payoff=e?.payoff;
  if(e?.version!==1||e.status!=='passed'||opening?.status!=='passed'||payoff?.status!=='passed'||!Array.isArray(shots)||!shots.length)
    fail('Visual News requires passed editorial opening, shot and payoff review');
  const first=shots[0],last=shots.at(-1),span=Math.min(3,first.end-first.start);
  if(!Number.isFinite(span)||span<=0||!Number.isFinite(first.start)||!Number.isFinite(last.start)||!Number.isFinite(last.end))fail('invalid editorial shot timing');
  const samples=opening.samples;
  if(!Array.isArray(samples)||samples.length<2||samples.length>8||samples.some((s,i)=>!Number.isFinite(s?.seconds)||s.seconds<first.start||s.seconds>=first.start+span||(i>0&&s.seconds<=samples[i-1].seconds)||!concrete(s.observation))||samples[0].seconds>first.start+span/3||samples.at(-1).seconds<first.start+2*span/3)
    fail('Visual News opening requires ordered observed samples spanning the first three seconds or shorter first shot');
  if(!['audienceQuestion','stakes','visualRead','spokenHook'].every(k=>concrete(opening[k])))
    fail('Visual News opening needs specific audience, stakes, composition and narration observations');
  if(!Array.isArray(e.shots)||e.shots.length!==shots.length||e.shots.some((s,i)=>s?.id!==shots[i].id||s.status!=='passed'||!['subject','composition','progression','accuracy'].every(k=>concrete(s[k]))))
    fail('Visual News editorial review requires ordered passed subject, composition, progression and accuracy observations for every shot');
  if(!Number.isFinite(payoff.seconds)||payoff.seconds<last.start||payoff.seconds>=last.end||!concrete(payoff.observation))
    fail('Visual News payoff requires an observed timestamp in the last shot');
  return {version:1,status:'declared-passed',openingSamples:samples.length,shots:e.shots.length};
}
// Validate declared review coverage, not the artistic merit of movement.
export function verifyMotionReview(audit,reviews,videoSha,duration){
  const a=audit;
  if(a?.schema!=='video-creator.preview-motion-audit'||a.version!==1||a.status!=='advisory-only'||
     a.videoSha256!==videoSha||a.sampleRate!==5||!Number.isFinite(duration)||duration<=0||
     !Number.isSafeInteger(a.comparisonCount)||a.comparisonCount<1||
     Math.abs((a.comparisonCount+1)/5-duration)>0.41||
     !Number.isFinite(a.lowChangeFraction)||a.lowChangeFraction<0||a.lowChangeFraction>1||
     !Array.isArray(a.reviewIntervals))fail('motion audit is missing, invalid or stale');
  const intervals=a.reviewIntervals;
  if(intervals.some((v,i)=>!Number.isFinite(v?.start)||!Number.isFinite(v?.end)||
     v.start<0||v.end>Math.min(duration+0.2,a.comparisonCount/5+0.001)||
     v.end-v.start<1.499||(i>0&&v.start<intervals[i-1].end)))
    fail('motion audit intervals are invalid');
  if(!Array.isArray(reviews)||reviews.length!==intervals.length||
     reviews.some((v,i)=>v?.start!==intervals[i].start||v.end!==intervals[i].end||
        !['meaningful-action','justified-hold'].includes(v.disposition)||!concrete(v.observation)))
    fail('every motion interval needs an ordered resolved observation or justified hold');
  return {status:'declared-reviewed',intervals:intervals.length};
}
// Review windows derive from actual speech records, not agent-selected highlights.
// A window is a review unit, not a prescribed edit or shot length.
export function speechReviewWindows(phrases,duration){
  if(!Array.isArray(phrases)||!phrases.length||!Number.isFinite(duration)||duration<=0)fail('speech review needs current narration phrases');
  const windows=[];let cursor=0;
  const push=(start,end,phrase,text)=>{
    if(end-start<=1e-9)return;
    const n=Math.ceil((end-start)/4);
    for(let i=0;i<n;i++)windows.push({start:start+(end-start)*i/n,end:i===n-1?end:start+(end-start)*(i+1)/n,phrase,text});
  };
  for(let i=0;i<phrases.length;i++){
    const p=phrases[i];
    if(!Number.isFinite(p?.start)||!Number.isFinite(p?.end)||p.start<cursor-1e-8||p.end<=p.start||p.end>duration+1e-8||!note(p.text))fail('invalid current narration phrases');
    push(cursor,p.start,null,'');
    push(p.start,p.end,i+1,p.text);
    cursor=p.end;
  }
  push(cursor,duration,null,'');
  return windows;
}
export function verifySpeechReview(review,phrases,duration){
  const windows=speechReviewWindows(phrases,duration);
  if(review?.version!==1||review.status!=='passed'||!Array.isArray(review.windows)||review.windows.length!==windows.length)
    fail('speech review requires every current narration and pause window');
  const alignmentText=new Map();
  for(let i=0;i<windows.length;i++){
    const w=windows[i],r=review.windows[i];
    if(!r||r.phrase!==w.phrase||r.text!==w.text||!Number.isFinite(r.start)||!Number.isFinite(r.end)||
       Math.abs(r.start-w.start)>1e-7||Math.abs(r.end-w.end)>1e-7||r.status!=='passed'||
       !['action','comparison','evidence','continuity'].includes(r.mode)||
       !['subject','source','alignment'].every(k=>concrete(r[k])))
      fail('speech review window '+(i+1)+' is missing, unresolved or mismatched');
    // Reject the observed templated self-review, not a semantic evaluator.
    if(w.phrase!==null&&/caption\s+and\s+visual\s+state\s+in\s+.+?\s+aligns?\s+with\s+(?:the\s+)?measured\s+narration\s+window/i.test(r.alignment))
      fail('speech review window '+(i+1)+' has generic alignment boilerplate; inspect the spoken proposition and actual frames');
    if(w.phrase!==null){
      const k=normalized(r.alignment),text=normalized(w.text);
      if(/^phrase\s+\d+\b.*\baligns? with\b.*\bstate\b/i.test(r.alignment.trim()))fail('speech review window '+(i+1)+' has metadata-derived alignment template');
      if(alignmentText.has(k)&&alignmentText.get(k)!==text)fail('speech review window '+(i+1)+' repeats alignment for a different spoken proposition');
      alignmentText.set(k,text);
    }
    const samples=r.samples,span=w.end-w.start;
    if(!Array.isArray(samples)||samples.length<2||samples.length>8||
       samples.some((s,j)=>!Number.isFinite(s?.seconds)||s.seconds<w.start-1e-8||s.seconds>=w.end||
         (j&&s.seconds<=samples[j-1].seconds)||!concrete(s.observation))||
       samples[0].seconds>w.start+span/3||samples.at(-1).seconds<w.start+2*span/3)
      fail('speech review window '+(i+1)+' needs observed early and late states');
    if(r.mode==='action'&&new Set(samples.map(s=>normalized(s.observation))).size<2)
      fail('speech action window '+(i+1)+' needs distinct observed states');
    if(r.mode!=='action'&&!concrete(r.holdReason))fail('speech review window '+(i+1)+' needs a justified comparison, evidence or continuity hold');
  }
  return {version:1,status:'declared-reviewed',windows:windows.length,phrases:phrases.length};
}
export function verifyActionReview(review,beats,board,fps){
 const actions=beats.rows.filter(b=>b.kind==='action'),actionRows=board.actionPages?.flatMap(p=>p.rows??[]);
 const fallback=new Set(board.pages.flatMap(p=>p.rows.flatMap(r=>r.samples.map(s=>s.frame))));
 if(actionRows&&actionRows.length!==actions.length)fail('action storyboard count mismatch');
 if(!Array.isArray(review)||review.length!==actions.length)fail('one action review per measured action beat required');
 for(let i=0;i<actions.length;i++){
  const a=actions[i],r=review[i],s=r?.samples,row=actionRows?.[i];
  if(actionRows&&(row?.beat!==a.id||row.start!==a.start||row.end!==a.end||!Array.isArray(row.samples)||row.samples.length!==3))fail('action storyboard timing mismatch');
  const frames=row?new Set(row.samples.map(x=>x.frame)):fallback;
  if(r?.beat!==a.id||r.status!=='passed'||!Array.isArray(s)||s.length!==3||
   s.some((x,j)=>x.phase!==['before','during','after'][j]||!Number.isSafeInteger(x.frame)||!frames.has(x.frame)||!concrete(x.observation)||x.frame/fps<a.start-1/fps-1e-7||x.frame/fps>a.end+1e-7||(j&&x.frame<=s[j-1].frame))||
   new Set(s.map(x=>x.observation.trim().toLowerCase())).size!==3)
   fail('action beat '+a.id+' needs three distinct observed decoded frames (before/during/after)');
  if(s[0].frame/fps>a.start+(a.end-a.start)/3||s[2].frame/fps<a.start+2*(a.end-a.start)/3)fail('action samples must span beat '+a.id);
 }
 return {status:'declared-reviewed',actions:actions.length};
}
// ---------------------------------------------------------------------------
// RC.20 grounded review (projects initialised with review_grounding
// "frame-audit-v1"). Two generic mechanisms replace template-by-template
// whack-a-mole:
//  1. An observation must say something the metadata does not: after removing
//     stop words, review boilerplate, numbers, file names and the words of its
//     own narration/shot/beat context it needs at least three content words,
//     including one that is not in the narration; and no observation skeleton
//     (context words and numbers abstracted) may be reused across many samples.
//  2. Pixel contradictions are fatal: the decoded-frame audit is re-derived from
//     the reviewed preview, every measured finding needs an individual
//     resolution, and an action whose sampled frames do not change cannot be
//     declared as three distinct observed states.
// Neither mechanism can prove that a reviewer looked or that a film is good.
export const GROUNDING='frame-audit-v1';
const STOP=new Set('a an the and or but nor of to in on at by for from with without into onto over under above below between behind beside across through toward towards as is are was were be been being it its this that these those there here then than so such very also just only not no yes do does did has have had can could will would should may might must which who whom whose what when where while each every both all any some same other another more most less least one two three four five six seven eight nine ten first second third its their they them we our you your he she his her i me my'.split(' '));
const VOCAB=new Set(('early mid middle late initial final progressed progress progression completed complete completion state states visible visibly show shows shown showing frame frames shot shots scene scenes phrase phrases pause paused window windows caption captions subtitle subtitles label labels labelled legible legibility clear clearly readable stable framing framed retained remains remain remaining observed observe observation observations sample samples png jpg sheet action actions beat beats sec secs second seconds ms time timestamp timing during before after start starts end ends active narration narrator spoken speech audio listening unreviewed reviewed review synthetic placeholder correct correctly good fine appropriate appropriately purposeful screen onscreen viewer viewers hold holds held intentional intentionally aligned aligns align alignment matches match matching consistent present presents appears appear displayed display still updated update change changes changed subject subjects geometry composition context comparison schematic diagram element elements object objects content visual visuals view image picture opening ending payoff continuity evidence progress pairs pair paired clip storyboard preview playback reviewer note notes item items looks look looking seen see sees properly well overall correctly accurate accurately readable remains depicted depicts depicting illustrated illustrates illustration on off').split(' '));
const words=v=>String(v).toLowerCase().normalize('NFKC').match(/[\p{L}\p{M}\p{N}]+/gu)??[];
const contentWords=(v,context)=>{
 const ctx=new Set(words(context));
 const all=words(v).filter(w=>!STOP.has(w)&&!VOCAB.has(w)&&!/^\d/.test(w)&&!/^\d+(?:\.\d+)?s$/.test(w)&&w.length>1);
 return {content:new Set(all),novel:new Set(all.filter(w=>!ctx.has(w)))};
};
export function isGroundedObservation(value,context=''){
 if(!concrete(value))return false;
 const {content,novel}=contentWords(value,context);
 return content.size>=3&&novel.size>=1;
}
const skeleton=(v,context)=>{const ctx=new Set(words(context));return words(v).map(w=>/^\d/.test(w)?'#':ctx.has(w)?'@':w).join(' ');};
export function verifyGroundedNotes(entries){
 for(const e of entries)if(!isGroundedObservation(e.text,e.context))
  fail(e.where+' restates metadata instead of describing what is visible; name the actual drawn parts, positions, contacts or changes seen in the decoded frame');
 const counts=new Map();
 for(const e of entries.filter(e=>e.sample)){const k=skeleton(e.text,e.context);counts.set(k,(counts.get(k)??0)+1);}
 const limit=Math.max(3,Math.ceil(entries.filter(e=>e.sample).length*.15));
 for(const [k,n] of counts)if(n>limit)fail('templated review: '+n+' sample observations share one sentence skeleton ("'+k.slice(0,80)+'"); inspect and describe each frame');
 return {notes:entries.length};
}
function groundedEntries(r,shots,phrases){
 const out=[],add=(text,context,where,sample=false)=>out.push({text,context,where,sample});
 const ids=v=>String(v??'').replace(/[-_.]+/g,' ');
 // A shot's context is its id plus every phrase spoken while it is on screen.
 const spoken=id=>{const s=shots.find(x=>x.id===id);return s?(phrases??[]).filter(p=>p.end>s.start&&p.start<s.end).map(p=>p.text).join(' '):'';};
 const shotContext=id=>ids(id)+' '+spoken(id);
 r.shots.forEach(s=>['visibleAction','observation'].forEach(k=>add(s[k],shotContext(s.id),'shot '+s.id+' '+k)));
 r.joins.forEach(j=>add(j.observation,shotContext(j.from)+' '+shotContext(j.to),'join '+j.from+'->'+j.to));
 r.editorial?.opening?.samples?.forEach((x,i)=>add(x.observation,shotContext(shots[0]?.id),'opening sample '+(i+1),true));
 if(r.editorial?.payoff)add(r.editorial.payoff.observation,shotContext(shots.at(-1)?.id),'payoff');
 (r.actionReview??[]).forEach(a=>a.samples?.forEach(x=>add(x.observation,ids(a.beat),'action '+a.beat+' '+x.phase,true)));
 (r.speechReview?.windows??[]).forEach((w,i)=>{
  const context=(w.text??'')+' '+(phrases?.[w.phrase-1]?.text??'');
  w.samples?.forEach((x,j)=>add(x.observation,context,'speech window '+(i+1)+' sample '+(j+1),true));
 });
 (r.motionAudit?.reviews??[]).forEach((m,i)=>add(m.observation,'','motion interval '+(i+1)));
 (r.frameAudit?.resolutions??[]).forEach(x=>add(x.observation,'','frame audit '+x.finding));
 return out;
}
export function verifyFrameAuditResolution(audit,review,{board,speechReview}={}){
 const rows=board.pages.flatMap(p=>p.rows??[]),actionRows=(board.actionPages??[]).flatMap(p=>p.rows??[]);
 if(audit?.schema!==FRAME_AUDIT_SCHEMA||audit.version!==FRAME_AUDIT_VERSION||audit.status!=='advisory-only'||!Array.isArray(audit.windows)||!Array.isArray(audit.actions)||!Array.isArray(audit.findings)||
    audit.windows.length!==rows.length||audit.actions.length!==actionRows.length||audit.actions.some((a,i)=>a.beat!==actionRows[i].beat))
  fail('frame audit is missing, invalid or does not match the storyboard; run scripts/preview-frame-audit.mjs');
 for(const a of audit.actions)if(a.static)
  fail('action beat '+a.beat+': the decoded before/during/after frames do not change in the stage area, so distinct observed states cannot be declared; repair the visible action and rerender');
 (speechReview?.windows??[]).forEach((w,i)=>{if(w.mode==='action'&&audit.windows[i]?.static)
  fail('speech window '+(i+1)+' is declared as action but its decoded samples do not change; repair the action or declare and justify a hold');});
 if(!(audit.sparseShare<=THRESHOLDS.maxSparseShare))
  fail('sparse compositions cover '+Math.round(audit.sparseShare*100)+'% of the film; build the environment and subject at readable scale instead of justifying empty frames');
 const res=review?.resolutions;
 if(!Array.isArray(res)||res.length!==audit.findings.length||audit.findings.some((f,i)=>res[i]?.finding!==f.id||res[i].disposition!=='intentional'))
  fail('every frame audit finding needs an ordered intentional resolution; repair the frame and rerender when it is not deliberate');
 if(new Set(res.map(x=>normalized(x.observation))).size!==res.length)fail('repeated frame audit resolutions; justify each finding from its own frames');
 return {status:'declared-resolved',findings:audit.findings.length,staticActions:0,sparseShare:audit.sparseShare};
}

async function productionPolicy(project){
  try{return JSON.parse(await readFile(resolve(project,'project.json'),'utf8')).production_policy;}
  catch(e){if(e.code==='ENOENT')return undefined;throw e;}
}
// Check the same pinned bytes before native rendering, including diagnostics.
export async function verifyInitializationBinding(project,manifest){
  if(manifest.initialization_policy===undefined)return;
  if(manifest.initialization_policy!=='checked-config-v1')fail('unknown production initialization policy');
  const root=await realpath(project),c=manifest.config,k=manifest.capabilities;
  if(!sha(c?.sha256)||c.file!=='inputs/config-'+c.sha256+'.json'||k?.path!==c.file||k.sha256!==c.sha256||k.ready!==true)
    fail('production initialization configuration pin missing or inconsistent');
  const readPinned=async (path,digest)=>{
    const target=resolve(root,path);
    let raw;
    try{if(await realpath(target)!==target)fail('linked initialization evidence');raw=await readFile(target);}
    catch(e){fail('missing or linked production initialization evidence: '+path);}
    if(createHash('sha256').update(raw).digest('hex')!==digest)fail('production initialization evidence changed: '+path);
    return raw;
  };
  const doc=JSON.parse(await readPinned(c.file,c.sha256));
  if(!isDeepStrictEqual(doc.effective,c.effective)||!isDeepStrictEqual(doc.source,c.source)||
    !isDeepStrictEqual(doc.capabilities,k.report)||doc.capabilities?.ready!==true)
    fail('production initialization ledger mirror differs from checked evidence');
  if(manifest.topic?.path!=='inputs/topic.txt'||!sha(manifest.topic.sha256))fail('missing pinned production topic');
  await readPinned(manifest.topic.path,manifest.topic.sha256);
}
export const PROTOTYPE_INSPECTION='decoded-representative-v1';
const prototypeFields=['subject','environment','actionOrEvidence','composition'];
const prototypeNote=v=>note(v)&&!boilerplate(v)&&!metadataTemplate(v)&&!rc18Template(v)&&
 !/^(?:pass(?:ed)?|good|ok(?:ay)?|great|done|verified|n\/?a|none|looks good|looks great|all good|no issues|placeholder|todo)[.!\s]*$/i.test(v.trim());
const projectPath=(root,path)=>relative(root,path).split(sep).join('/');

// A diagnostic window may overlap a cut or several action beats. Select a
// real planned interval and sample only its own frames, never a neighboring
// scene. The author chooses the demanding scene by choosing the window.
export function prototypeTarget(plan,production,window,fps){
 const span=window?.frames;
 if(!Array.isArray(span)||span.length!==2||!span.every(Number.isSafeInteger)||span[1]<=span[0]||
    !Number.isFinite(fps)||fps<=0||!Array.isArray(plan?.shots))return null;
 const actions=(production?.beats?.rows??[]).filter(b=>b.kind==='action'),rows=[];
 const frameAt=t=>Math.ceil(t*fps-1e-8);
 for(const s of plan.shots){
  const a=s.start?.seconds,b=s.end?.seconds;
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)continue;
  const beats=actions.length?actions.filter(x=>x.shot===s.id):[null];
  for(const beat of beats){
   if(beat&&(!Number.isFinite(beat.start)||!Number.isFinite(beat.end)||beat.end<=beat.start))continue;
   const lo=Math.max(a,beat?.start??a),hi=Math.min(b,beat?.end??b);
   const first=Math.max(span[0],frameAt(lo)),last=Math.min(span[1],frameAt(hi));
   if(last<=first)continue;
   const start=span[0]/fps,end=span[1]/fps;
   if(beat&&(Math.min(end,beat.end)-Math.max(start,beat.start)<Math.min(beat.end-beat.start,2)-1/fps-1e-8||
     beat.end-beat.start<=12&&(start>beat.start+1/fps||end<beat.end-1/fps)))continue;
   rows.push({shot:s.id,beat:beat?.id??null,frames:[first,last],coverage:(last-first)/Math.max(1,frameAt(hi)-frameAt(lo))});
  }
 }
 rows.sort((a,b)=>b.coverage-a.coverage||(b.frames[1]-b.frames[0])-(a.frames[1]-a.frames[0]));
 const target=rows[0];if(!target)return null;
 const [first,last]=target.frames;
 return {shot:target.shot,beat:target.beat,frames:target.frames,
   samples:[...new Set([first,Math.floor((first+last-1)/2),last-1])]};
}

// Extract three full-composition PNGs from the actual encoded window in one
// FFmpeg invocation, not from authoring geometry or a second browser render.
export async function buildPrototypeInspection({project,out,video,evidence,plan,production,hashFile}){
 const target=prototypeTarget(plan,production,evidence.window,evidence.settings.fps);
 if(!target)return null; // other bounded diagnostics still work
 const root=await realpath(project),dir=resolve(out,'prototype-inspection');
 const rel=projectPath(root,dir);
 if(!rel||rel==='..'||rel.startsWith('../')||isAbsolute(rel))fail('prototype inspection must stay inside project');
 await mkdir(dir,{recursive:true});
 if(await realpath(dir)!==dir)fail('linked prototype inspection directory');
 const local=target.samples.map(f=>f-evidence.window.frames[0]);
 const select=local.map(i=>'eq(n\\,'+i+')').join('+');
 const proc=spawnSync('ffmpeg',['-nostdin','-v','error','-y','-i',video,'-an','-vf','select='+select,
   ...passthroughArgs(),'-frames:v',String(local.length),'-threads','1',join(dir,'sample-%02d.png')],{encoding:'utf8',windowsHide:true});
 if(proc.status!==0)fail('cannot extract prototype inspection samples: '+(proc.stderr??proc.error?.message??'').slice(-1500));
 const samples=[];
 for(const [i,frame] of target.samples.entries()){
  const file=join(dir,'sample-'+String(i+1).padStart(2,'0')+'.png');
  samples.push({frame,seconds:frame/evidence.settings.fps,file:projectPath(root,file),sha256:await hashFile(file)});
 }
 // Reuse existing pixel measurements as advisories only. The central crop
 // may miss meaningful off-centre detail; neither change nor density is art.
 const gray=await decodeFrames(video,local),three=[local[0],local[Math.floor(local.length/2)],local.at(-1)];
 const row={start:target.frames[0]/evidence.settings.fps,end:target.frames[1]/evidence.settings.fps,
   phrase:null,samples:three.map(frame=>({frame}))};
 const board={fps:evidence.settings.fps,pages:[{rows:[row]}],actionPages:target.beat?[{rows:[{...row,beat:target.beat}]}]:[]};
 const m=measureStoryboard(board,gray);
 return {policy:PROTOTYPE_INSPECTION,videoSha256:evidence.media.sha256,shot:target.shot,beat:target.beat,
  frames:target.frames,samples,advisories:{emptyFraction:m.windows[0].emptyFraction,
   sparse:m.windows[0].emptyFraction>=THRESHOLDS.sparseFraction,
   blankSampleFrames:m.findings.filter(f=>f.kind==='blank-frame').map(f=>f.frame+evidence.window.frames[0]),
   staticAction:target.beat?m.actions[0].static:null,
   scope:'Advisory central-stage sampled pixels only; inspect complete PNGs and motion. Sparseness and change do not establish artistic quality.'}};
}

export async function writePrototypeTemplate({project,out,evidenceFile,video,evidence,hashFile}){
 const root=await realpath(project),i=evidence.prototypeInspection;
 if(!i)return;
 const template={schema:'video-creator.prototype-review',version:1,verdict:null,reviewer:null,selectionReason:null,
  shot:i.shot,beat:i.beat,evidence:{path:projectPath(root,evidenceFile),sha256:await hashFile(evidenceFile)},
  video:{path:projectPath(root,video),sha256:evidence.media.sha256},
  samples:i.samples.map(({frame,file,sha256})=>({frame,file,sha256,observation:null})),
  observations:Object.fromEntries(prototypeFields.map(k=>[k,{status:null,observation:null}])),defects:null};
 await writeFile(join(out,'prototype-inspection','review-template.json'),JSON.stringify(template,null,2)+'\n');
}

// P08: early, bounded, actual-media checkpoint. Not an independent artistic
// acceptance or proof that someone inspected the clip. The current renderer
// still installs all declared shots; this gate precedes complete frame capture.
export async function verifyPrototype({project,manifest,args,plan,production,inputs,settings,hashFile}){
  const policy=manifest.prototype_policy;
  if(policy===undefined)return null;
  if(policy!=='window-first-v1')fail('unknown prototype policy');
  const inspected=manifest.prototype_inspection_policy===PROTOTYPE_INSPECTION;
  if(manifest.prototype_inspection_policy!==undefined&&!inspected)fail('unknown prototype inspection policy');
  if(args.window||args['keys-only']||args['validate-only'])return null;
  const root=await realpath(project);
  const file=async p=>{
    if(typeof p!=='string'||!p||p.includes('\\')||p.split('/').some(s=>!s||s==='.'||s==='..')||isAbsolute(p))fail('prototype needs project-relative artifact paths');
    const target=resolve(root,p),q=relative(root,target);
    if(!q||isAbsolute(q)||q==='..'||q.startsWith('..'+sep))fail('prototype artifact outside project');
    try{if(await realpath(target)!==target||!(await stat(target)).isFile())fail('prototype artifact linked or not a file');}
    catch(e){fail('missing or linked prototype artifact '+p);}
    return target;
  };
  const path='visual/prototype-review.json',rf=await file(path),bytes=await readFile(rf);
  const r=JSON.parse(bytes.toString('utf8'));
  if(r?.schema!=='video-creator.prototype-review'||r.version!==1||r.verdict!=='proceed'||
     !['producer-critique','independent-critique'].includes(r.reviewer)||!(inspected?prototypeNote(r.selectionReason):concrete(r.selectionReason))||
     !Array.isArray(r.defects)||r.defects.some(d=>d?.severity!=='minor'||!(inspected?prototypeNote(d.description):concrete(d.description))))
    fail('prototype requires specific inspected findings and no unresolved material defects');
  if(!sha(r.evidence?.sha256)||!sha(r.video?.sha256)||r.evidence.path===r.video.path)fail('missing prototype media pins');
  const ef=await file(r.evidence.path),vf=await file(r.video.path),raw=await readFile(ef);
  if(createHash('sha256').update(raw).digest('hex')!==r.evidence.sha256||await hashFile(vf)!==r.video.sha256)
    fail('stale prototype evidence or video');
  const ev=JSON.parse(raw.toString('utf8')),w=ev.window,fps=settings.fps,span=w?.frames;
  if(!(ev.settings?.scale>0&&ev.settings.scale<1)||ev.media?.sha256!==r.video.sha256||
     !Array.isArray(ev.failures)||ev.failures.length||ev.media.decodeErrors!==null||
     ev.media.video?.codec_name!=='h264'||!Array.isArray(span)||span.length!==2||
     !span.every(Number.isSafeInteger)||span[0]<0||span[1]<=span[0]||
     !Number.isFinite(fps)||fps<=0||!Number.isSafeInteger(ev.frames)||span[1]>ev.frames||
     span[1]-span[0]!==Number(ev.media.video.nb_read_frames)||
     Math.abs(w.start-span[0]/fps)>1e-8||Math.abs(w.duration-(span[1]-span[0])/fps)>1e-8||
     !Number.isFinite(w.start)||!Number.isFinite(w.duration)||w.duration<=0||w.duration>12+1/fps||
     ev.media.video.width!==ev.output?.[0]||ev.media.video.height!==ev.output?.[1]||
     !Array.isArray(ev.shotsSeen)||!ev.shotsSeen.includes(r.shot))fail('prototype requires a decoded lower-scale rendered window of at most 12 seconds');
  // Normalized configuration equality; separate clean-only companion may
  // omit caption inputs, but a clean prototype cannot authorize a captioned film.
  const clean=settings.captions==='off'&&ev.settings.captions==='artifact';
  const normSettings=s=>({...s,scale:null,quality:null,...(clean?{captions:'off'}:{})});
  const pins=o=>Object.fromEntries(Object.entries(o??{}).filter(([k])=>!clean||!['captions','captions-loader'].includes(k)).map(([k,v])=>[k,v.sha256]));
  if(!isDeepStrictEqual(normSettings(settings),normSettings(ev.settings))||!isDeepStrictEqual(pins(inputs),pins(ev.inputs))||
     ev.plan?.sha256!==plan?.source?.sha256)fail('prototype source, plan or configuration changed; inspect a current bounded window');
  const shot=plan.shots.find(s=>s.id===r.shot),start=w.start,end=start+w.duration;
  if(!shot||!(Math.min(end,shot.end.seconds)>Math.max(start,shot.start.seconds)))fail('prototype window must contain selected planned shot');
  const actions=(production.beats?.rows??[]).filter(b=>b.kind==='action');
  if(actions.length){
    const b=actions.find(b=>b.id===r.beat&&b.shot===r.shot);
    if(!b||Math.min(end,b.end)-Math.max(start,b.start)<Math.min(b.end-b.start,Math.min(2,12))-1/fps-1e-8)
      fail('prototype must exercise a representative measured action beat in the selected shot');
    if(b.end-b.start<=12&& (start>b.start+1/fps||end<b.end-1/fps))fail('prototype must cover the selected measured action from before to result');
  }else if(r.beat!==null)fail('static prototype must use beat:null');
  if(inspected){
    const target=prototypeTarget(plan,production,w,fps),i=ev.prototypeInspection;
    if(!target||i?.policy!==PROTOTYPE_INSPECTION||i.videoSha256!==r.video.sha256||
      i.shot!==target.shot||i.beat!==target.beat||r.shot!==target.shot||r.beat!==target.beat||
      !isDeepStrictEqual(i.frames,target.frames)||!Array.isArray(i.samples)||
      i.samples.length!==target.samples.length||!Array.isArray(r.samples)||r.samples.length!==target.samples.length)
      fail('prototype inspection must bind the representative shot/action and its decoded sample frames');
    const samples=[];
    for(const [index,frame] of target.samples.entries()){
      const actual=i.samples[index],reviewed=r.samples[index];
      const expected=projectPath(root,join(dirname(vf),'prototype-inspection','sample-'+String(index+1).padStart(2,'0')+'.png'));
      if(actual?.frame!==frame||actual.seconds!==frame/fps||actual.file!==expected||!sha(actual.sha256)||
        reviewed?.frame!==frame||reviewed.file!==actual.file||reviewed.sha256!==actual.sha256||
        !prototypeNote(reviewed.observation)||await hashFile(await file(actual.file))!==actual.sha256)
        fail('prototype inspection sample missing, changed or not actually bound to the selected interval');
      samples.push({frame,file:actual.file,sha256:actual.sha256});
    }
    if(!prototypeFields.every(k=>r.observations?.[k]?.status==='sufficient'&&prototypeNote(r.observations[k].observation)))
      fail('prototype subject, environment, action/evidence and composition must be inspected and sufficient; repair material deficiencies before expansion');
    return {policy,status:'declared-prototype-proceed',shot:r.shot,beat:r.beat,window:w,
      record:{path,sha256:createHash('sha256').update(bytes).digest('hex')},evidence:r.evidence,video:r.video,
      inspection:{policy:PROTOTYPE_INSPECTION,samples},limitation:'Current decoded samples and declared critique only; not independent acceptance, proof of viewing or whole-film quality.'};
  }
  // Each observation describes decoded media at an absolute frame time.
  // Require early/intermediate/late actual samples, or every frame for a
  // genuinely shorter clip. No synthetic observations or automatic scores.
  const n=span[1]-span[0],count=Math.min(3,n),samples=r.samples;
  if(!Array.isArray(samples)||samples.length!==count||!uniqueNotes(samples.map(s=>s?.observation))||
    samples.some((s,i)=>!Number.isSafeInteger(s?.frame)||s.frame<span[0]||s.frame>=span[1]||!concrete(s.observation)||
      (i&&s.frame<=samples[i-1].frame)))fail('prototype requires distinct concrete sampled observations on the actual window frame clock');
  if(samples[0].frame>span[0]+Math.floor(n/4)||samples.at(-1).frame<span[1]-1-Math.floor(n/4)||
     count===3&&(samples[1].frame<span[0]+Math.floor(n/4)||samples[1].frame>span[1]-1-Math.floor(n/4)))
    fail('prototype samples must cover early, intermediate and late window states');
  if(!['subject','environment','actionOrEvidence','composition'].every(k=>concrete(r.observations?.[k]))||
    !uniqueNotes(Object.values(r.observations)))fail('prototype requires separate concrete subject, environment, action/evidence and composition observations');
  return {policy,status:'declared-prototype-proceed',shot:r.shot,beat:r.beat,window:w,record:{path,sha256:createHash('sha256').update(bytes).digest('hex')},evidence:r.evidence,video:r.video,
    limitation:'Current bounded media and declared critique only; not independent acceptance, proof of viewing or whole-film quality.'};
}

// Production intent is persisted at project initialization; legacy projects and
// window/keyframe/validation diagnostics keep their old behavior.
export async function requireProductionPreview(args){
  let manifest;
  try{manifest=JSON.parse(await readFile(resolve(args.project,'project.json'),'utf8'));}
  catch(e){if(e.code==='ENOENT')return;throw e;}
  await verifyInitializationBinding(args.project,manifest);
  if(manifest.production_policy!==undefined&&!['preview-review-v1','preview-review-v2','preview-review-v3'].includes(manifest.production_policy))fail('unknown production review policy');
  if(['preview-review-v1','preview-review-v2','preview-review-v3'].includes(manifest.production_policy)&&!args.window&&!args['keys-only']&&!args['validate-only']){
    if(!args.plan||!args.preflight)fail('production requires --plan and --preflight before complete sequence rendering');
    if((args.style==='flat-science'||manifest.config?.effective?.style==='flat-science')&&!args['action-checks'])fail('experimental Flat Science production requires --action-checks and matching geometry preflight');
    if(manifest.review_policy==='independent-v1'){
      // RC.21: no producer-authored review; a full-scale candidate needs a verified independent review packet.
      if(args.scale===1&&!args['review-packet'])fail('independent-v1 production requires --review-packet (scripts/review-packet.mjs build) before full-scale rendering');
      if(args['preview-review'])fail('independent-v1 projects do not take a producer-authored --preview-review; build a review packet instead');
      if(args.scale===1)await verifyPreviewAdmission({project:args.project,packetFile:args['review-packet'],manifest,unavailableReason:args['review-unavailable']??null});
    }else if(args.scale===1&&!args['preview-review'])fail('production requires --preview-review before full-scale rendering');
  }
}
export async function verifyPreviewReview({project,reviewFile,expected,bindingFor,hashFile,production,recomputeFrameAudit}){
  const root=await realpath(project);
  const inside=path=>{const r=relative(root,path);return r!==''&&!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);};
  const file=async p=>{
    if(typeof p!=='string'||!p||p.includes('\0'))fail('invalid artifact path');
    const candidate=resolve(root,p);
    if(!inside(candidate))fail('artifact must be inside project');
    let real,info;
    try{real=await realpath(candidate);info=await stat(real);}catch{fail('review artifact is missing: '+p);}
    if(!inside(real)||!info.isFile())fail('review artifact must be a project file');
    return {path:real,size:info.size};
  };
  const json=async p=>{
    const f=await file(p);
    if(f.size>16*2**20)fail('review JSON exceeds 16 MiB');
    try{return {doc:JSON.parse(await readFile(f.path,'utf8')),path:f.path};}
    catch{fail('invalid review JSON: '+p);}
  };
  const {doc:r,path:reviewPath}=await json(reviewFile);
  const manifest=JSON.parse(await readFile(resolve(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e}));
  const candidate=manifest.scene_contract==='subject-neutral-v1',grounded=manifest.review_grounding===GROUNDING;
  if(manifest.review_grounding!==undefined&&!grounded)fail('unknown review grounding policy');
  if(grounded&&!candidate)fail('grounded review requires the subject-neutral storyboard contract');
  if(!r||r.schema!=='video-creator.preview-review'||r.version!==1||r.status!=='passed'||
    !(r.method==='continuous-playback'||candidate&&r.method==='storyboard-frames')||!note(r.reviewer)||!note(r.summary)||
    !Array.isArray(r.placeholders)||r.placeholders.length||
    !['reviewed','unreviewed'].includes(r.audioReview))fail('review must declare passed whole-sequence playback, reviewer, summary, audio status and no placeholders');
  if(!expected.preflight?.binding||!sha(expected.preflight.binding))fail('final render requires passed matching preflight');
  if(!sha(r.evidence?.sha256)||!sha(r.video?.sha256))fail('review must pin preview evidence and media hashes');
  const {doc:p,path:evPath}=await json(r.evidence.path);
  if(await hashFile(evPath)!==r.evidence.sha256)fail('preview evidence hash mismatch');
  if(!p||p.window!==undefined||p.batch!==undefined||!Array.isArray(p.failures)||p.failures.length||
    p.validation?.status!=='passed'||p.preflight?.binding!==expected.preflight.binding||
    typeof p.settings?.scale!=='number'||!(p.settings.scale>0&&p.settings.scale<1)||
    p.browser!==expected.browser||!p.inputs||!same(p.output,[expected.settings.width*p.settings.scale,expected.settings.height*p.settings.scale]))fail('preview must be a complete passed lower-resolution render with matching preflight and browser');
  if(bindingFor(p)!==expected.preflight.binding)fail('preview source or configuration is stale');
  const shots=expected.shots;
  if(!Array.isArray(shots)||!shots.length||!Array.isArray(p.shots)||
    !same(p.shots.map(s=>[s.id,s.start,s.end]),shots.map(s=>[s.id,s.start,s.end]))||
    !Array.isArray(p.shotsSeen)||p.shotsSeen.length!==shots.length||
    !shots.every(s=>p.shotsSeen.includes(s.id)))fail('preview must cover every current shot');
  const total=Math.ceil(expected.duration*expected.settings.fps);
  if(!Number.isSafeInteger(total)||total<=0||p.frames!==total||
    p.media?.decodeErrors!==null||p.media?.video?.codec_name!=='h264'||p.media?.audio?.codec_name!=='aac'||
    Number(p.media?.video?.nb_read_frames)!==total||p.media?.video?.width!==p.output[0]||p.media?.video?.height!==p.output[1]||
    p.media?.video?.r_frame_rate!==expected.settings.fps+'/1'||p.media?.sha256!==r.video.sha256)
    fail('preview media evidence is incomplete or not bound to reviewed video');
  const v=await file(r.video.path);
  if(v.size!==p.media.bytes||await hashFile(v.path)!==r.video.sha256)fail('reviewed preview video hash or size mismatch');
  let actionReview=null,board=null,boardPath=null;
  if(candidate){
    if(!sha(r.storyboard?.sha256))fail('current decoded storyboard required');
    ({doc:board,path:boardPath}=await json(r.storyboard.path));
    if(await hashFile(boardPath)!==r.storyboard.sha256||board.schema!=='video-creator.preview-storyboard'||board.videoSha256!==r.video.sha256||board.evidenceSha256!==r.evidence.sha256||!Array.isArray(board.pages)||!board.pages.length)fail('stale storyboard');
    const windows=speechReviewWindows(expected.phrases,expected.duration),actual=board.pages.flatMap(p=>p.rows??[]);
    if(actual.length!==windows.length||board.windows!==windows.length||actual.some((x,i)=>!Number.isFinite(x.start)||!Number.isFinite(x.end)||Math.abs(x.start-windows[i].start)>1e-7||Math.abs(x.end-windows[i].end)>1e-7||x.text!==windows[i].text||x.phrase!==windows[i].phrase||!Array.isArray(x.samples)||x.samples.length!==3))fail('storyboard windows mismatch');
    verifyStoryboardClock(board,windows,expected.settings.fps,total);
    for(const page of board.pages){if(!/^sheet-\d{3}\.png$/.test(page.file)||!sha(page.sha256))fail('invalid page pin');const img=await file(resolve(boardPath,'..',page.file));if(await hashFile(img.path)!==page.sha256)fail('storyboard page changed');}
    if(!Array.isArray(r.storyboard.verdicts)||r.storyboard.verdicts.length!==actual.length||r.storyboard.verdicts.some((v,i)=>v.window!==i+1||v.verdict!=='pass'))fail('unresolved storyboard defect or incomplete inspection');
    if(production?.beats){
      if(!Array.isArray(board.actionPages))fail('decoded action storyboard required; regenerate storyboard');
      for(const page of board.actionPages){if(!/^action-\d{3}\.png$/.test(page.file)||!sha(page.sha256))fail('invalid action page pin');const img=await file(resolve(boardPath,'..',page.file));if(await hashFile(img.path)!==page.sha256)fail('action storyboard page changed');}
      actionReview=verifyActionReview(r.actionReview,production.beats,board,expected.settings.fps);
    }
  }
  const policy=await productionPolicy(project);
  let motionReview=null;
  if(['preview-review-v2','preview-review-v3'].includes(policy)||r.motionAudit!==undefined){
    if(!sha(r.motionAudit?.sha256))fail('production requires a pinned motion audit');
    const {doc:audit,path:auditPath}=await json(r.motionAudit.path);
    if(await hashFile(auditPath)!==r.motionAudit.sha256)fail('motion audit hash mismatch');
    if(candidate){
      const holds=r.motionAudit.reviews?.filter(x=>x.disposition==='justified-hold')??[];
      const normalized=holds.map(x=>String(x.observation).trim().toLowerCase().replace(/\s+/g,' '));
      if(new Set(normalized).size!==normalized.length)fail('repeated generic hold observations; inspect each actual interval');
    }
    motionReview={...verifyMotionReview(audit,r.motionAudit.reviews,r.video.sha256,expected.duration),
      path:relative(root,auditPath).split(sep).join('/'),sha256:r.motionAudit.sha256};
  }
  let speechReview=null;
  if(policy==='preview-review-v3'||r.speechReview!==undefined){
    if(!same(p.phrases,expected.phrases))fail('speech review requires matching preview narration phrases');
    speechReview=verifySpeechReview(r.speechReview,expected.phrases,expected.duration);
  }
  const rows=r.shots,joins=r.joins;
  if(!Array.isArray(rows)||rows.length!==shots.length||rows.some((s,i)=>s?.id!==shots[i].id||s.status!=='passed'||
      !note(s.visibleAction)||!note(s.meaning)||!note(s.observation)))
    fail('each shot needs a passed visible action, meaning and observation in sequence order');
  if(!Array.isArray(joins)||joins.length!==shots.length-1||joins.some((j,i)=>j?.from!==shots[i].id||
      j.to!==shots[i+1].id||j.status!=='passed'||!note(j.observation)))
    fail('each adjacent shot pair needs a passed continuity observation in sequence order');
  const theme=expected.presentation?.theme;
  if(theme==='visual-news'&&p.presentation?.theme!==theme)fail('Visual News preview theme evidence mismatch');
  const editorial=theme==='visual-news'||candidate?verifyEditorialReview(r.editorial,shots):null;
  if(candidate)verifySceneObservations(r,shots);
  let frameAudit=null;
  if(grounded){
    if(!sha(r.frameAudit?.sha256))fail('grounded review requires a pinned frame audit; run scripts/preview-frame-audit.mjs on the reviewed preview');
    const {doc:audit,path:auditPath}=await json(r.frameAudit.path);
    if(await hashFile(auditPath)!==r.frameAudit.sha256)fail('frame audit hash mismatch');
    if(audit.videoSha256!==r.video.sha256||audit.storyboardSha256!==r.storyboard.sha256)fail('frame audit is stale for the reviewed preview or storyboard');
    if(typeof recomputeFrameAudit!=='function')fail('grounded review requires frame audit re-derivation');
    const fresh=await recomputeFrameAudit({video:v.path,videoSha256:r.video.sha256,board,boardSha256:r.storyboard.sha256});
    if(!sameAudit(audit,fresh))fail('frame audit does not match a re-derivation from the reviewed preview pixels');
    frameAudit={...verifyFrameAuditResolution(audit,r.frameAudit,{board,speechReview:r.speechReview}),
      path:relative(root,auditPath).split(sep).join('/'),sha256:r.frameAudit.sha256};
    verifyGroundedNotes(groundedEntries(r,shots,expected.phrases));
  }
  return {schema:r.schema,version:r.version,status:'declared-passed',...(actionReview?{actionReview}:{}),...(frameAudit?{frameAudit}:{}),...(editorial?{editorial}:{}),...(motionReview?{motionReview}:{}),...(speechReview?{speechReview}:{}),method:r.method,reviewer:r.reviewer,
    audioReview:r.audioReview,reviewPath:relative(root,reviewPath).split(sep).join('/'),
    evidencePath:relative(root,evPath).split(sep).join('/'),videoPath:relative(root,v.path).split(sep).join('/'),
    reviewSha256:await hashFile(reviewPath),evidenceSha256:r.evidence.sha256,
    videoSha256:r.video.sha256,binding:expected.preflight.binding,shots:rows.length,joins:joins.length};
}
