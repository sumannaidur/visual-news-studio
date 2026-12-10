// Candidate production admission, using the same inputs for preflight and render.
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {assembleSources} from './assemble-sources.mjs';
import {resolveBeats,verifyVisualIntent,visualStyleRoutes} from './beat-contract.mjs';
import {loadResearchClaims,validateShotGrounding} from './claim-contract.mjs';
import {inspectPixels,verifyIsolatedReceipt,verifySpatialEvidence,scheduleIdentity} from './native-evidence.mjs';
const pkg=fileURLToPath(new URL('../..',import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex'),inside=(root,p)=>{const q=relative(root,p);return !!q&&!isAbsolute(q)&&q!=='..'&&!q.startsWith('..'+sep)};
const fail=m=>{throw Error('subject-neutral production: '+m)};
export const productionSources=['production-contract.mjs','assemble-sources.mjs','beat-contract.mjs','claim-contract.mjs','native-evidence.mjs'].map(x=>fileURLToPath(new URL(x,import.meta.url)));
// All captured cases still need source, geometry, hash and inspection checks.
// Only the minimum required person cases vary with the actual measured actions.
export function requiredPersonCases(id,rows){
 const required=new Set();
 const byVerb={walk:['walk-contact','walk-passing'],carry:['walk-contact','walk-passing','carry-waist'],
  relocate:['walk-contact','walk-passing','reach-low','carry-waist'],transfer:['reach-low','carry-waist'],
  reach:['reach-low'],'seat-transition':['stand','sit'],conversation:['talk']};
 for(const b of rows)for(const a of b.actions??[])if(a.subjects.includes(id))
  for(const c of byVerb[a.verb]??[])required.add(c);
 return [...required];
}
// Carry source scope to the actual measured visual windows, not a new plan
// schema. Only declared claim references are covered; no semantic certification.
export function visualClaimContext(ledger,rows){
 const byId=new Map(ledger.claims.map(c=>[c.id,c]));
 const ids=[...new Set(rows.flatMap(b=>b.claims))];
 return {
  scope:'Declared beat references and source context only; inspect actual narration, labels and rendered relationships.',
  claims:ids.map(id=>{
   const c=byId.get(id);
   if(!c||c.status==='contradicted')fail('unknown or contradicted visual claim '+id);
   const context=c.context;
   return {id,status:c.status,text:c.text,
    ...(context?{qualifications:context.qualifications,quantities:context.quantities?.map(q=>({metric:q.metric,population:q.population,period:q.period,unit:q.unit,denominator:q.denominator,value:q.value})),relationships:context.relationships?.map(x=>({kind:x.kind,quantities:x.quantities,interpretation:x.interpretation,result:x.result,unit:x.unit}))}:{}),
    ...(c.event?{event:c.event}:{}),
    sources:c.sources.map(s=>({title:s.title,url:s.url,published:s.published,accessed:s.accessed}))};
  }),
  windows:rows.filter(b=>b.claims.length).map(b=>({beat:b.id,shot:b.shot,start:b.start,end:b.end,claims:[...new Set(b.claims)]}))
 };
}
// Join actual measured segment/phrase windows to declared script and visual
// claim IDs. Missing overlaps are diagnostics, not semantic entailment.
export function narrationClaimLinks(script,timeline,rows,ledger){
 const rate=timeline.audio.sample_rate,count=timeline.audio.sample_count;
 const segments=timeline.segments,known=new Set(ledger.claims.filter(c=>c.status!=='contradicted').map(c=>c.id));
 if(!Number.isSafeInteger(rate)||rate<=0||!Number.isSafeInteger(count)||count<=0||
    !Array.isArray(script.segments)||!Array.isArray(segments)||segments.length!==script.segments.length)fail('claim trace segment clock mismatch');
 let previous=0;const windows=[],findings=[];
 for(const [i,s] of script.segments.entries()){
  const t=segments[i],a=t.offset_samples,b=a+t.sample_count;
  if(s.id!==t.id||!Number.isSafeInteger(a)||!Number.isSafeInteger(t.sample_count)||a<previous||b<=a||b>count)fail('claim trace segment clock mismatch');
  previous=b;
  const text=String(s.text).trim().replace(/\s+/gu,' '),offset=t.text_offset?.speech;
  if(!Number.isSafeInteger(offset)||offset<0||Array.from(timeline.text.speech).slice(offset,offset+Array.from(text).length).join('')!==text)fail('claim trace spoken text mismatch '+s.id);
  const refs=s.claims??[];
  if(!Array.isArray(refs)||refs.some(c=>!known.has(c)))fail('claim trace unknown script claim '+s.id);
  const phrases=timeline.records.filter(r=>r.kind==='phrase'&&r.segment===s.id);
  if(!phrases.length||phrases.some(r=>!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.end)||r.start<a||r.end>b||r.end<=r.start||!['native_model','forced_alignment','manual'].includes(r.source)))fail('claim trace missing measured phrases '+s.id);
  const links=rows.filter(r=>phrases.some(q=>r.start<q.end/rate&&r.end>q.start/rate));
  const visual=[...new Set(links.flatMap(r=>r.claims))];
  const missing=[...new Set(refs)].filter(c=>!visual.includes(c));
  if(missing.length)findings.push({segment:s.id,kind:'spoken-claim-without-overlapping-visual-reference',claims:missing});
  windows.push({segment:s.id,startSample:a,endSample:b,claims:[...new Set(refs)],phrases:phrases.map(q=>{
   const matches=rows.filter(r=>r.start<q.end/rate&&r.end>q.start/rate);
   const ids=[...new Set(matches.flatMap(r=>r.claims))];
   const spoken=refs.filter(c=>ids.includes(c));
   const boundaries=[q.start,q.end,...matches.flatMap(r=>[Math.max(q.start,Math.round(r.start*rate)),Math.min(q.end,Math.round(r.end*rate))])].sort((a,b)=>a-b);
   let linkedSamples=0;
   for(let j=1;j<boundaries.length;j++){
    const lo=boundaries[j-1],hi=boundaries[j];
    if(hi>lo&&matches.some(r=>r.start*rate<=lo+1e-6&&r.end*rate>=hi-1e-6&&r.claims.some(c=>refs.includes(c))))linkedSamples+=hi-lo;
   }
   return {startSample:q.start,endSample:q.end,text:q.label,visualBeats:matches.map(r=>r.id),visualClaims:ids,overlappingSegmentClaims:[...new Set(spoken)],linkedSamples,totalSamples:q.end-q.start};
  }),visualBeats:links.map(r=>r.id),visualClaims:visual});
 }
 const phrases=windows.flatMap(w=>w.phrases.map(q=>({...q,segment:w.segment,segmentClaims:w.claims})));
 const claimPhrases=phrases.filter(q=>q.segmentClaims.length);
 return {sampleRate:rate,windows,findings,phraseCoverage:{total:claimPhrases.length,withOverlap:claimPhrases.filter(q=>q.linkedSamples>0).length,fullyLinked:claimPhrases.filter(q=>q.linkedSamples===q.totalSamples).length,linkedSamples:claimPhrases.reduce((n,q)=>n+q.linkedSamples,0),totalSamples:claimPhrases.reduce((n,q)=>n+q.totalSamples,0),unlinked:claimPhrases.filter(q=>q.linkedSamples<q.totalSamples).map(q=>({segment:q.segment,startSample:q.startSample,endSample:q.endSample,linkedSamples:q.linkedSamples}))},scope:'declared claim overlap on measured speech clock; script claims are segment-level, not phrase entailment or pixel inspection'};
}
export async function productionInputs({args,timeline,plan,backend}){
 const root=await realpath(args.project),sources={};let manifest;
 try{manifest=JSON.parse(await readFile(resolve(root,'project.json'),'utf8'))}catch(e){if(e.code==='ENOENT')return {sources};throw e}
 if(manifest.scene_contract===undefined)return {sources};
 if(manifest.scene_contract!=='subject-neutral-v1'||manifest.production_policy!=='preview-review-v3'||!plan)fail('unsupported contract or missing plan');
 if(backend.name==='3d-explainer'||backend.name==='adaptive-hybrid'&&plan.shots.some(s=>s.style==='3d-explainer'))fail('3D beat integration is not qualified; do not substitute style silently');
 let n=0,total=0;
 async function pin(p,expected,max=4*1024*1024){
  if(typeof p!=='string'||!p||isAbsolute(p))fail('relative path required');
  const f=await realpath(resolve(root,p)),st=await stat(f);
  if(!inside(root,f)||!st.isFile()||st.size>max)fail('invalid project file '+p);
  total+=st.size;if(total>128*1024*1024)fail('inspection input budget exceeded');
  const bytes=await readFile(f),sha256=hash(bytes);
  if(expected!==undefined&&sha256!==expected)fail('stale hash '+p);
  sources['scene-input-'+String(++n).padStart(4,'0')]={path:f,sha256};
  return {bytes,sha256,path:f};
 }
 const json=async(p,expected)=>JSON.parse((await pin(p,expected)).bytes);
 const isolated=args.isolatedScope??null;
 if(isolated&&(!plan.hybridRange||plan.shots.length!==1||plan.shots[0].id!==isolated.shot))fail('invalid isolated prototype scope');
 const spec=await json(isolated?relative(root,args['prototype-beats']).split(sep).join('/'):'plan/beats.json'),
       beats=resolveBeats(spec,timeline,plan.shots,isolated?{start:isolated.startSample,end:isolated.endSample}:null);
 if(manifest.state_artwork_policy!==undefined){
  if(manifest.state_artwork_policy!=='state-artwork-v1')fail('unsupported state artwork policy');
  beats.stateBindingPolicy=manifest.state_artwork_policy;
 }
 const geometry=args['action-checks']?JSON.parse(await readFile(args['action-checks'],'utf8')):null;
 verifyVisualIntent(beats,plan.shots,geometry,Number(args.fps??manifest.config?.effective?.fps??30));
 const {claims,ledger,visualGrounding}=await loadResearchClaims(root,pin),statuses=new Map(claims.map(c=>[c.id,c.status]));
 if(manifest.visual_grounding_policy!==undefined){
  if(manifest.stages?.research?.state!=='completed')fail('complete verified research before native rendering');
  validateShotGrounding(plan,visualGrounding);
 }
 for(const row of beats.rows)for(const id of row.claims)if(!['verified','uncertain','owner-supplied'].includes(statuses.get(id)))fail('unknown or contradicted beat claim '+id);
 const groups=backend.name==='adaptive-hybrid'?(await json(relative(root,await realpath(args.topic)))).groups.map(g=>({topic:g.topic,shots:g.shots,assets:g.assets})): [{topic:relative(root,await realpath(args.topic)).split(sep).join('/'),shots:plan.shots.map(s=>s.id),assets:args.options?.assets}];
 if(!Array.isArray(spec.assemblies)||spec.assemblies.length!==groups.length)fail('one assembly per native group required');
 for(const g of groups){
  const row=spec.assemblies.find(a=>a.topic===g.topic);if(!row)fail('missing assembly '+g.topic);
  const assembly=await json(row.manifest),cache=new Map();
  if(!Array.isArray(assembly.assets)||assembly.assets.length>32||!assembly.topic)fail('invalid assembly');
  for(const x of [...assembly.assets,assembly.topic]){const v=await pin(x.path,x.sha256,262144);cache.set(x.path,v.bytes.toString('utf8'))}
  if(assembleSources(assembly,x=>cache.get(x.path)).output!==(await pin(g.topic,undefined,2*1024*1024)).bytes.toString('utf8'))fail('topic not exact assembly of current sources');
  const ids=new Set(beats.rows.filter(x=>g.shots.includes(x.shot)).flatMap(x=>x.kind==='hold'?x.hold.subjects:x.actions.flatMap(a=>a.subjects)));
  for(const id of ids){const c=beats.cast[id];if(!assembly.assets.some(a=>a.path===c.module&&a.sha256===c.sha256&&a.export===c.export))fail('cast absent from assembled topic '+id);}
  if(g.assets?.manifest){const a=await json(relative(root,resolve(root,g.assets.manifest)),g.assets.sha256);for(const asset of a.assets??[])for(const id of asset.claimIds??[])if(statuses.get(id)!=='verified')fail('evidence claim is not verified '+id);}
 }
 const nativeCapture=args['native-evidence-shot']??null,pixelCache=new Set();
 const currentNative=manifest.native_evidence_policy==='capture-v1';
 const used=(b,id)=>(b.kind==='hold'?b.hold.subjects:b.actions.flatMap(a=>a.subjects)).includes(id);
 const useSpatial=(id,c)=>currentNative&&backend.name==='cinematic-world'&&c.kind!=='person'&&beats.rows.some(b=>used(b,id));
 if(nativeCapture&&(!currentNative||backend.name!=='cinematic-world'||isolated||!args.window||args.scale>=1))fail('native subject capture is a bounded Cinematic World diagnostic only');
 if(!isolated&&['isolated-first-v1','isolated-first-v2'].includes(manifest.isolated_development_policy)){
  const proof=await verifyIsolatedReceipt({root,plan,manifest,cast:beats.cast});
  for(const item of Object.values(proof))sources['scene-input-'+String(++n).padStart(4,'0')]={path:item.path,sha256:item.sha256};
 }
 const nativeSubjectCapture=nativeCapture?{shot:nativeCapture,scheduleSha256:scheduleIdentity(spec),subjects:Object.entries(beats.cast).filter(([id,c])=>useSpatial(id,c)&&plan.shots.find(s=>s.id===nativeCapture)?.objects?.some(o=>o.id===id)&&beats.rows.some(b=>b.shot===nativeCapture&&used(b,id))).map(([id])=>id)}:null;
 if(nativeSubjectCapture&&(!nativeSubjectCapture.subjects.length||!plan.shots.some(s=>s.id===nativeCapture&&args.window[0]>=s.start.seconds-1e-8&&args.window[1]<=s.end.seconds+1e-8)))fail('native evidence window must stay inside selected shot with actual planned spatial subjects');
 if(!isolated){
  const missing=Object.entries(beats.cast).filter(([id,c])=>!useSpatial(id,c)).flatMap(([id,c])=>['sheet','inspection'].filter(k=>typeof c[k]!=='string'||!c[k].startsWith('visual/pose-sheets/')).map(k=>id+'.'+k));
  if(missing.length)fail('cast or sheet path / inspection missing: '+missing.join(', ')+'; isolated prototype first, then subject-appropriate actual state or pose samples');
 }
 for(const [id,c] of Object.entries(beats.cast)){
  const source=await pin(c.module,c.sha256,262144);
  if(!inside(resolve(root,'visual/cast'),source.path))fail('cast path '+id);
  // Early visual diagnostics need actual authored cast and state binding, not a completed pose package.
  // Ordinary window, preflight and full-film admission still require every existing pose check.
  if(isolated)continue;
  if(useSpatial(id,c)){
   if(nativeCapture)continue;
   const usedShots=[...new Set(beats.rows.filter(b=>used(b,id)).map(b=>b.shot))];
   const proof=await verifySpatialEvidence({root,id,c,plan,manifest,spec,topicSha:hash(await readFile(args.topic)),backend,usedShots,pixelCache});
   for(const item of Object.values(proof))sources['scene-input-'+String(++n).padStart(4,'0')]={path:item.path,sha256:item.sha256};
   continue;
  }
  if(typeof c.sheet!=='string'||!c.sheet.startsWith('visual/pose-sheets/'))fail('cast or sheet path '+id);
  const ev=await json(c.sheet),dir=dirname(c.sheet);
  if(ev.schema!=='video-creator.pose-sheet-evidence'||ev.version!==1||ev.status!=='captured-not-reviewed'||ev.kind!==c.kind||ev.source?.path!==c.module||ev.source?.export!==c.export||ev.source?.sha256!==c.sha256||!Array.isArray(ev.frames)||!ev.frames.length||ev.frames.length>12||!Array.isArray(ev.missing))fail('missing/stale pose cases '+id);
  if(manifest.pose_case_policy==='action-relevant-v1'){
   if(c.kind==='person'){
    const required=requiredPersonCases(id,beats.rows),captured=new Set(ev.frames.map(f=>f.id));
    if(required.some(k=>!captured.has(k)))fail('missing action-relevant pose cases '+id+': '+required.filter(k=>!captured.has(k)).join(', '));
   }else if(ev.missing.length)fail('missing object/environment cases '+id);
  }else if(ev.missing.length)fail('missing/stale pose cases '+id);
  if(!/^[a-f0-9]{64}$/.test(ev.sheet?.sha256??'')||ev.sheet.file!=='sheet.png')fail('missing sheet pin');
  const sheet=await pin(dir+'/'+ev.sheet.file,ev.sheet.sha256,16*1024*1024),review=await json(c.inspection);
  if(review.status!=='declared-inspected'||review.sheetSha256!==sheet.sha256||review.sourceSha256!==c.sha256||!Array.isArray(review.defects)||review.defects.length||!['agent-image-view','human-image-view'].includes(review.method))fail('current declared inspection required '+id);
  const cases=new Set(ev.frames.map(f=>f.id));if(cases.size!==ev.frames.length||!Array.isArray(review.cases)||review.cases.length!==cases.size||review.cases.some(x=>!cases.delete(x))||cases.size)fail('case mismatch');
  for(const f of ev.frames){if(!/^[a-z][a-z0-9-]{0,63}$/.test(f.id)||f.file!==f.id+'.png'||!(/^[a-f0-9]{64}$/).test(f.sha256??''))fail('invalid frame pin');const image=await pin(dir+'/'+f.file,f.sha256,8*1024*1024);if(currentNative){if(image.bytes.length<33||image.bytes.readUInt32BE(16)!==480||image.bytes.readUInt32BE(20)!==540)fail('pose sample must have actual native capture dimensions '+id);inspectPixels(image.path)}}
  if(currentNative){
   if(ev.id!==id||ev.capture?.method!=='native-pose-sheet-v1'||typeof ev.manifestPath!=='string'||!(/^[a-f0-9]{64}$/).test(ev.manifestSha256??''))fail('use actual pose-sheet.mjs capture for '+id);
   const m=await json(ev.manifestPath,ev.manifestSha256);
   if(m.id!==id||m.path!==c.module||m.export!==c.export||m.sha256!==c.sha256)fail('pose capture manifest differs from cast '+id);
   inspectPixels(sheet.path);
   const {backend:paper}=await import('../styles/paper-explainer/backend.mjs');
   const required=new Set([...paper.sources,resolve(pkg,'scripts/lib/pose-sheet-contract.mjs'),resolve(pkg,'scripts/pose-sheet.mjs'),resolve(pkg,'scripts/lib/native-evidence.mjs')].map(f=>relative(pkg,f).split(sep).join('/')));
   const actual=new Set((ev.runtimePins??[]).map(p=>p.path.split('\\').join('/')));
   if(required.size!==actual.size||[...required].some(p=>!actual.has(p)))fail('incomplete actual pose capture runtime pins '+id);
  }
  if(!Array.isArray(ev.runtimePins)||!ev.runtimePins.length||ev.runtimePins.length>64)fail('missing runtime pins');
  for(const p of ev.runtimePins){const f=await realpath(resolve(pkg,p.path));if(!inside(pkg,f)||hash(await readFile(f))!==p.sha256)fail('pose runtime changed; recapture '+id);}
 }
 const visual=visualClaimContext(ledger,beats.rows);
 const styles=['paper-explainer','tech-explainer','flat-science','data-storytelling','documentary','whiteboard','kinetic-typography','x-ray-explainer','cinematic-world'];
 // These are supported candidate names, not a host readiness probe; actual admission still uses the installed backend.
 visual.styleRoutes=visualStyleRoutes(beats,plan.shots,{available:styles,selected:backend.name==='adaptive-hybrid'?'adaptive-hybrid':backend.name});
 const scriptPin=manifest.stages?.script?.outputs?.find(o=>o.path==='script/script.json');
 if(!isolated&&scriptPin&&manifest.stages.script.state==='completed'){
  const script=await json(scriptPin.path,scriptPin.sha256);
  if(Array.isArray(timeline.segments))visual.narrationLinks=narrationClaimLinks(script,timeline,beats.rows,ledger);
 }
 return {sources,beats,claims,strictNativeAuthoring:manifest.release_hardening_policy==='rc3026-v1',visualClaimContext:visual,...(nativeSubjectCapture?{nativeSubjectCapture}:{}),...(plan.implementationPolicy?{plannedArtwork:plan.shots.map(s=>({shot:s.id,objects:s.objects}))}:{})};
}
export function requirePlannedArtwork(production,installed){
 const expected=production.plannedArtwork;
 if(!expected)return;
 const rows=installed.plannedArtwork;
 if(!Array.isArray(rows)||rows.length!==expected.length||rows.some((r,i)=>r?.shot!==expected[i].shot||
    !Array.isArray(r.objects)||r.objects.length!==expected[i].objects.length||r.objects.some((o,j)=>
      o?.id!==expected[i].objects[j].id||o.asset!==expected[i].objects[j].asset||!['world-entity','native-piece','spatial-object'].includes(o.carrier))))
   fail('native topic did not bind all planned artwork objects in their shots');
}
export function requireBeatExecution(production,installed){
 requirePlannedArtwork(production,installed);
 if(!production.beats)return;
 const expected=production.beats.rows,rows=installed.beatCoverage?.rows;
 if(!Array.isArray(rows)||rows.length!==expected.length||rows.some((x,i)=>{
  const b=expected[i];
  return !x||x.id!==b.id||x.status!=='executed'||x.kind!==b.kind||x.start!==b.start||x.end!==b.end||
   (b.kind==='hold'?x.type!==b.hold.type:JSON.stringify(x.actions)!==JSON.stringify(b.actions.map(a=>a.id)));
 }))fail('native topic did not compile entire beat schedule');
 if(production.beats.stateBindingPolicy==='state-artwork-v1')for(const [i,b] of expected.entries()){
  const ids=(b.actions??[]).filter(a=>a.verb==='state').map(a=>a.id);
  if(ids.length&&JSON.stringify(rows[i].stateArtwork)!==JSON.stringify(ids))fail('native topic did not verify bound state artwork '+b.id);
 }
}
