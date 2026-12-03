// P042.5A: integrity and coverage of a declared preview review, not an automatic artistic judge.
import {realpath,stat,readFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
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
async function productionPolicy(project){
  try{return JSON.parse(await readFile(resolve(project,'project.json'),'utf8')).production_policy;}
  catch(e){if(e.code==='ENOENT')return undefined;throw e;}
}
// Production intent is persisted at project initialization; legacy projects and
// window/keyframe/validation diagnostics keep their old behavior.
export async function requireProductionPreview(args){
  let manifest;
  try{manifest=JSON.parse(await readFile(resolve(args.project,'project.json'),'utf8'));}
  catch(e){if(e.code==='ENOENT')return;throw e;}
  if(manifest.production_policy!==undefined&&!['preview-review-v1','preview-review-v2','preview-review-v3'].includes(manifest.production_policy))fail('unknown production review policy');
  if(['preview-review-v1','preview-review-v2','preview-review-v3'].includes(manifest.production_policy)&&!args.window&&!args['keys-only']&&!args['validate-only']){
    if(!args.plan||!args.preflight)fail('production requires --plan and --preflight before complete sequence rendering');
    if((args.style==='flat-science'||manifest.config?.effective?.style==='flat-science')&&!args['action-checks'])fail('experimental Flat Science production requires --action-checks and matching geometry preflight');
    if(args.scale===1&&!args['preview-review'])fail('production requires --preview-review before full-scale rendering');
  }
}
export async function verifyPreviewReview({project,reviewFile,expected,bindingFor,hashFile,production}){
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
  const candidate=JSON.parse(await readFile(resolve(root,'project.json'),'utf8').catch(e=>{if(e.code==='ENOENT')return '{}';throw e})).scene_contract==='subject-neutral-v1';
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
  let actionReview=null;
  if(candidate){
    if(!sha(r.storyboard?.sha256))fail('current decoded storyboard required');
    const {doc:board,path:boardPath}=await json(r.storyboard.path);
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
  return {schema:r.schema,version:r.version,status:'declared-passed',...(actionReview?{actionReview}:{}),...(editorial?{editorial}:{}),...(motionReview?{motionReview}:{}),...(speechReview?{speechReview}:{}),method:r.method,reviewer:r.reviewer,
    audioReview:r.audioReview,reviewPath:relative(root,reviewPath).split(sep).join('/'),
    evidencePath:relative(root,evPath).split(sep).join('/'),videoPath:relative(root,v.path).split(sep).join('/'),
    reviewSha256:await hashFile(reviewPath),evidenceSha256:r.evidence.sha256,
    videoSha256:r.video.sha256,binding:expected.preflight.binding,shots:rows.length,joins:joins.length};
}
