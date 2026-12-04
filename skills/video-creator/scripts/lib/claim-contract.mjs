// Offline source traceability. Matching a passage does not prove a claim is true.
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const inside=(root,p)=>{const q=relative(root,p);return !!q&&!isAbsolute(q)&&q!=='..'&&!q.startsWith('..'+sep)};
const hash=b=>createHash('sha256').update(b).digest('hex');
export function verifyClaims(doc,load,{contextRequired=false}={}){
 const fail=m=>{throw Error('claims: '+m)},norm=s=>s.normalize('NFC').replace(/\s+/gu,' ').trim();
 if(doc?.schema!=='video-creator.claims'||doc.version!==1||!Array.isArray(doc.claims)||doc.claims.length>256)fail('invalid ledger');
 const seen=new Set();
 return doc.claims.map(c=>{
  if(!c||typeof c.id!=='string'||!(/^[a-z][a-z0-9-]{0,63}$/).test(c.id)||seen.has(c.id)||typeof c.text!=='string'||!c.text.trim()||!['verified','uncertain','owner-supplied','contradicted'].includes(c.status)||!Array.isArray(c.sources)||c.sources.length>16)fail('invalid claim');
  seen.add(c.id);
  for(const s of c.sources){
   // Conservative heuristic, not a source credibility judgement.
   const u=typeof s.url==='string'&&s.url.match(/^https?:\/\/([a-z0-9.-]+)(?::\d+)?(\/[^?#\s]*)?(?:\?([^#\s]*))?(?:#[^\s]*)?$/i);
   if(!u||!u[2]||u[2]==='/'||/(?:^|\/)(?:search|results|tag|category)(?:\/|$)/i.test(u[2])||/(?:^|&)(?:q|query|search)=/i.test(u[3]??''))fail('generic or invalid source URL');
   if(typeof s.title!=='string'||!s.title.trim()||typeof s.accessed!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.accessed)||typeof s.excerpt!=='string'||!s.excerpt.trim()||s.excerpt.length>500||s.snapshot?.kind!=='text'||typeof s.snapshot.path!=='string'||!s.snapshot.path.startsWith('research/snapshots/')||!(/^[a-f0-9]{64}$/).test(s.snapshot.sha256??''))fail('accessed excerpt and snapshot required');
   // Conservative context safeguard, not a sentence parser or entailment test.
   // Short complete statements and numeric/table evidence remain possible.
   const excerpt=norm(s.excerpt);
   if(c.status==='verified'&&Array.from(excerpt).length<32&&!/[.!?।॥。！？]$/u.test(excerpt)&&!/\p{N}/u.test(excerpt))
    fail('short contextless excerpt for '+c.id+'; retain the supporting statement or relevant table context');
   const text=load(s.snapshot);if(typeof text!=='string'||!norm(text).includes(norm(s.excerpt)))fail('excerpt absent from snapshot');
  }
  if(c.status==='verified'&&!c.sources.length)fail('verified claim has no source');
  const context=contextRequired&&c.status==='verified'?verifyContext(c,fail,norm):null;
  const event=verifyEvent(c,fail);
  return {id:c.id,status:c.status,matchingSources:c.sources.length,...(context?{context}:{}),...(event?{event}:{})};
 });
}

// Structured source-context declarations are checked for internal consistency,
// not independently authenticated or interpreted as a natural-language entailment test.
function verifyContext(c,fail,norm){
 const r=c.context, note=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2000;
 if(!r||!['direct','derived'].includes(r.kind)||!note(r.support)||!note(r.qualifications)||
    !Array.isArray(r.quantities)||r.quantities.length>32)fail('claim '+c.id+' needs context kind, support, qualifications and quantities');
 if(r.kind==='derived'&&!note(r.derivation))fail('derived claim '+c.id+' needs derivation');
 const seen=new Set();
 for(const q of r.quantities){
  if(!q||!note(q.metric)||!note(q.population)||!note(q.period)||!note(q.unit)||!note(q.denominator)||
     !note(q.value)||!note(q.source_value)||!Number.isInteger(q.source_index)||!c.sources[q.source_index])fail('claim '+c.id+' has incomplete quantity context');
  const excerpt=norm(c.sources[q.source_index].excerpt);
  if(!excerpt.includes(norm(q.source_value)))fail('claim '+c.id+' quantity source value absent from selected excerpt');
  if(r.kind==='direct'&&norm(q.value)!==norm(q.source_value))fail('claim '+c.id+' direct quantity differs from source value; use a documented derivation if warranted');
  const key=JSON.stringify([q.metric,q.population,q.period,q.value,q.unit]);
  if(seen.has(key))fail('duplicate quantity context '+c.id);seen.add(key);
 }
 // Numeric tokens in claim text must be accounted for by the reviewed quantities.
 // Dates, identifiers, unit exponents and numbers written in words still require editorial review.
 const tokens=s=>norm(s).match(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu)??[];
 const covered=new Set(r.quantities.flatMap(q=>[...tokens(q.value),...tokens(q.period),...tokens(q.unit),...tokens(q.population),...tokens(q.denominator)]));
 if(tokens(c.text).some(v=>!covered.has(v)))fail('claim '+c.id+' has an undeclared numeric token; document its quantity/context');
 return {kind:r.kind,quantityCount:r.quantities.length,scope:'declared context consistency only'};
}

// RC.21 event status. A claim about a dated event carries event:{status, date}. Scheduled, planned and predicted are
// statements about intent; confirmed-completed needs a cited source published on or after the event date that the
// researcher marks confirms_outcome (a source dated after the event is not itself proof that it happened).
export const EVENT_STATUSES=['scheduled','planned','predicted','confirmed-completed','unconfirmed','cancelled','postponed'];
function verifyEvent(c,fail){
 if(c.event===undefined)return null;
 const e=c.event,day=/^\d{4}-\d{2}-\d{2}$/;
 if(!e||typeof e!=='object'||!EVENT_STATUSES.includes(e.status)||typeof e.date!=='string'||!day.test(e.date))fail('event for '+c.id+' needs status ('+EVENT_STATUSES.join(', ')+') and date YYYY-MM-DD');
 for(const s of c.sources)if(s.published!==undefined&&(typeof s.published!=='string'||!day.test(s.published)))fail('source published date must be YYYY-MM-DD for '+c.id);
 if(e.status==='confirmed-completed'){
  const confirming=c.sources.filter(s=>s.confirms_outcome===true&&typeof s.published==='string'&&s.published>=e.date);
  if(!confirming.length)fail('event '+c.id+' is marked confirmed-completed without a source published on or after '+e.date+' that confirms the outcome (confirms_outcome:true); keep it scheduled or unconfirmed');
  return {status:e.status,date:e.date,confirmedBy:confirming.length};
 }
 if(c.sources.some(s=>s.confirms_outcome===true))fail('event '+c.id+': a source confirms the outcome but the event is '+e.status+'; update the status');
 const latest=c.sources.map(s=>s.accessed).filter(Boolean).sort().at(-1);
 return {status:e.status,date:e.date,...(latest&&latest>e.date&&['scheduled','planned','predicted'].includes(e.status)?{outcomePending:true}:{})};
}

/** Reuse the same file admission at research completion and rendering. */
export async function loadResearchClaims(root,pin){
 const pinned=[],snapshots=new Map(),paths=new Map();
 const ledgerFile=await pin('research/claims.json');
 pinned.push({path:'research/claims.json',sha256:ledgerFile.sha256});
 const ledger=JSON.parse(ledgerFile.bytes.toString('utf8'));
 let project={};try{project=JSON.parse(await readFile(resolve(root,'project.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const contextRequired=project.claim_review_policy==='context-v1';
 if(!Array.isArray(ledger?.claims)||ledger.claims.length>256)throw Error('claims: invalid ledger');
 for(const c of ledger.claims){
  if(!Array.isArray(c?.sources)||c.sources.length>16)throw Error('claims: invalid sources');
  for(const s of c.sources){
   const key=s?.snapshot?.path,expected=s?.snapshot?.sha256;
   if(typeof key!=='string'||!key.startsWith('research/snapshots/')||!(/^[a-f0-9]{64}$/).test(expected??''))throw Error('claims: invalid snapshot pin');
   if(paths.has(key)){if(paths.get(key)!==expected)throw Error('claims: conflicting snapshot hash '+key);continue;}
   const v=await pin(key,expected);
   if(!inside(resolve(root,'research/snapshots'),v.path))throw Error('claims: snapshot path escape');
   paths.set(key,expected);snapshots.set(key,v.bytes.toString('utf8'));pinned.push({path:key,sha256:v.sha256});
  }
 }
 return {claims:verifyClaims(ledger,s=>snapshots.get(s.path),{contextRequired}),pins:pinned};
}

/** CLI uses the same bounded input contract as production, without a renderer. */
export async function verifyResearch(project){
 const root=await realpath(project);let total=0;
 async function pin(p,expected){
  if(typeof p!=='string'||!p||isAbsolute(p))throw Error('claims: relative path required');
  const f=await realpath(resolve(root,p)),st=await stat(f);
  if(!inside(root,f)||!st.isFile()||st.size>4*1024*1024)throw Error('claims: invalid project file '+p);
  total+=st.size;if(total>128*1024*1024)throw Error('claims: input budget exceeded');
  const bytes=await readFile(f),sha256=hash(bytes);
  if(expected!==undefined&&sha256!==expected)throw Error('claims: stale hash '+p);
  return {bytes,sha256,path:f};
 }
 const result=await loadResearchClaims(root,pin);
 return {schema:'video-creator.research-evidence',version:1,passed:true,failures:[],scope:'offline source traceability only; semantic support and factual accuracy require actual source review',...result};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.length!==3)throw Error('Usage: node claim-contract.mjs <project>');
  console.log(JSON.stringify(await verifyResearch(process.argv[2]),null,2));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
