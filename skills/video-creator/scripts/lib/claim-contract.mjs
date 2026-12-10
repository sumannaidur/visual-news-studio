// Offline source traceability. Matching a passage does not prove a claim is true.
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const inside=(root,p)=>{const q=relative(root,p);return !!q&&!isAbsolute(q)&&q!=='..'&&!q.startsWith('..'+sep)};
const hash=b=>createHash('sha256').update(b).digest('hex');
// One shared source-field contract for the authoring handoff and canonical validator.
export const sourceAuthoringContract=Object.freeze({
 title:'nonempty string',accessed:'YYYY-MM-DD (actual access date; no time component)',
 excerpt:'nonempty verbatim string; at most 500 UTF-16 code units; retain supporting context',
 excerpt_max_utf16:500,snapshot_kind:'text',snapshot_prefix:'research/snapshots/',
 sha256:'64 lowercase hexadecimal digits; prepare/complete-research fills only missing pins',
 source_identity:'For release-hardening projects retain Source URL: <exact article URL> in the first 12 lines of verified snapshots.'
});
export function sourceFieldFindings(s,path){
 const c=sourceAuthoringContract,out=[],add=(field,message)=>out.push({path:path+'.'+field,message});
 if(typeof s?.title!=='string'||!s.title.trim())add('title',c.title);
 if(typeof s?.accessed!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s.accessed))add('accessed',c.accessed);
 if(typeof s?.excerpt!=='string'||!s.excerpt.trim())add('excerpt',c.excerpt);
 else if(s.excerpt.length>c.excerpt_max_utf16)add('excerpt','length '+s.excerpt.length+' exceeds '+c.excerpt_max_utf16+' UTF-16 code units; select a shorter exact passage retaining the claimed fact and qualifiers');
 if(s?.snapshot?.kind!==c.snapshot_kind)add('snapshot.kind','must equal '+c.snapshot_kind);
 if(typeof s?.snapshot?.path!=='string'||!s.snapshot.path.startsWith(c.snapshot_prefix))add('snapshot.path','must start with '+c.snapshot_prefix);
 if(typeof s?.snapshot?.sha256!=='string'||!/^[a-f0-9]{64}$/.test(s.snapshot.sha256))add('snapshot.sha256',c.sha256);
 return out;
}
function checkSourceFields(doc){
 const findings=(doc?.claims??[]).flatMap((c,i)=>Array.isArray(c?.sources)?c.sources.flatMap((s,j)=>sourceFieldFindings(s,'claims['+i+'].sources['+j+']')):[]);
 if(findings.length)throw Error('claims: accessed excerpt and snapshot required: '+findings.map(x=>x.path+': '+x.message).join(' | '));
}
export function verifyClaims(doc,load,{contextRequired=false,comparisonRequired=false,sourceIdentityRequired=false}={}){
 const fail=m=>{throw Error('claims: '+m)},norm=s=>s.normalize('NFC').replace(/\s+/gu,' ').trim();
 if(doc?.schema!=='video-creator.claims'||doc.version!==1||!Array.isArray(doc.claims)||doc.claims.length>256)fail('invalid ledger');
 checkSourceFields(doc);
 const seen=new Set();
 const reports=[],failures=[];
 for(const [index,c] of doc.claims.entries())try{
  if(!c||typeof c.id!=='string'||!(/^[a-z][a-z0-9-]{0,63}$/).test(c.id)||seen.has(c.id)||typeof c.text!=='string'||!c.text.trim()||!['verified','uncertain','owner-supplied','contradicted'].includes(c.status)||!Array.isArray(c.sources)||c.sources.length>16)fail('invalid claim');
  seen.add(c.id);
  for(const s of c.sources){
   // Conservative heuristic, not a source credibility judgement.
   const u=typeof s.url==='string'&&s.url.match(/^https?:\/\/([a-z0-9.-]+)(?::\d+)?(\/[^?#\s]*)?(?:\?([^#\s]*))?(?:#[^\s]*)?$/i);
   if(!u||!u[2]||u[2]==='/'||/(?:^|\/)(?:search|results|tag|category)(?:\/|$)/i.test(u[2])||/(?:^|&)(?:q|query|search)=/i.test(u[3]??''))fail('generic or invalid source URL');
   const host=u[1].toLowerCase(),page=u[2].replace(/\/$/,'');
   // Reject known section/landing routes observed in the failed RC.30.19 trial.
   // Specific article URLs on the same hosts remain admissible; this is not online authentication.
   if((/(^|\.)pib\.gov\.in$/.test(host)&&/\/PressReleasePage\.aspx$/i.test(page)&&!/(?:^|&)PRID=\d+(?:&|$)/i.test(u[3]??''))||
      (/(^|\.)indianexpress\.com$/.test(host)&&/^\/section(?:\/[^/]+)*$/i.test(page))||
      (/(^|\.)ddnews\.gov\.in$/.test(host)&&/^\/(?:[a-z]{2}\/)?(?:national|international|india|news)$/i.test(page))||
      (/(^|\.)atmosphere\.copernicus\.eu$/.test(host)&&/^\/(?:air-quality|news|publications|about-us)$/i.test(page))||
      (/(^|\.)thehindu\.com$/.test(host)&&/^\/(?:sci-tech|news|business|opinion)(?:\/[a-z-]+){0,2}$/i.test(page)))fail('generic source landing page; retain the exact article URL');
   // Conservative context safeguard, not a sentence parser or entailment test.
   // Short complete statements and numeric/table evidence remain possible.
   const excerpt=norm(s.excerpt);
   if(c.status==='verified'&&Array.from(excerpt).length<32&&!/[.!?।॥。！？]$/u.test(excerpt)&&!/\p{N}/u.test(excerpt))
    fail('short contextless excerpt for '+c.id+'; retain the supporting statement or relevant table context');
   const text=load(s.snapshot);if(typeof text!=='string'||!norm(text).includes(norm(s.excerpt)))fail('excerpt absent from snapshot');
   // Explicit source identity in a retained text must not contradict its ledger URL.
   // Legacy plain text remains admissible; this is not authentication or entailment.
   const header=text.split(/\r?\n/).slice(0,12).map(line=>line.match(/^\s*(?:source(?:\s+url)?|url)\s*:\s*(https?:\/\/\S+)\s*$/i)).find(Boolean);
   if(sourceIdentityRequired&&c.status==='verified'&&!header)fail('verified source needs exact Source URL: <article URL> header in retained source text for '+c.id+'; copy actual passage, not an authored summary');
   if(header){
    const identity=x=>{const u=new URL(x);u.hash='';return u.href.replace(/\/$/,'')};
    if(identity(header[1])!==identity(s.url))fail('snapshot source URL differs from ledger URL for '+c.id+'; retain the actual cited article, not a mixed summary');
   }
  }
  if(c.status==='verified'&&!c.sources.length)fail('verified claim has no source');
  const context=(contextRequired||comparisonRequired)&&c.status==='verified'?verifyContext(c,fail,norm,comparisonRequired):null;
  const event=verifyEvent(c,fail);
  reports.push({id:c.id,status:c.status,matchingSources:c.sources.length,...(context?{context}:{}),...(event?{event}:{})});
 }catch(error){failures.push('claim['+index+'] '+error.message);}
 if(failures.length)fail(failures.join(' | '));
 return reports;
}

// Structured source-context declarations are checked for internal consistency,
// not independently authenticated or interpreted as a natural-language entailment test.
function verifyContext(c,fail,norm,comparisonRequired=false){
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
  if(comparisonRequired){
   const numbers=s=>norm(s).match(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu)??[];
   const selected=new Set(numbers(excerpt));
   if(numbers(q.source_value).some(n=>!selected.has(n)))fail('claim '+c.id+' source value is only a fragment of another numeric token');
   // A signed decimal in the source cannot support its opposite sign.
   // Require explicit signed token boundaries for plain signed numeric values.
   const signed=s=>norm(s).replace(/\u2212/gu,'-').match(/[-+]?\p{Nd}+(?:[.,]\p{Nd}+)*/gu)??[];
   const value=norm(q.source_value).replace(/\u2212/gu,'-');
   if(/^[-+]?\p{Nd}+(?:[.,]\p{Nd}+)*%?$/u.test(value)&&!signed(excerpt).includes(value.replace(/%$/u,'')))fail('claim '+c.id+' signed numeric source token differs');
  }
  if(r.kind==='direct'&&norm(q.value)!==norm(q.source_value))fail('claim '+c.id+' direct quantity differs from source value; use a documented derivation if warranted');
  const key=JSON.stringify([q.metric,q.population,q.period,q.value,q.unit]);
  if(seen.has(key))fail('duplicate quantity context '+c.id);seen.add(key);
 }
 // Numeric tokens in claim text must be accounted for by the reviewed quantities.
 // Dates, identifiers, unit exponents and numbers written in words still require editorial review.
 const tokens=s=>norm(s).match(/\p{Nd}+(?:[.,]\p{Nd}+)*/gu)??[];
 const relations=(comparisonRequired||r.relationships!==undefined)?verifyRelationships(c,fail,norm,comparisonRequired):[];
 const covered=new Set([...r.quantities.flatMap(q=>[...tokens(q.value),...tokens(q.period),...tokens(q.unit),...tokens(q.population),...tokens(q.denominator)]),...relations.flatMap(x=>tokens(x.result??''))]);
 if(tokens(c.text).some(v=>!covered.has(v)))fail('claim '+c.id+' has an undeclared numeric token; document its quantity/context');
 return {kind:r.kind,quantityCount:r.quantities.length,...(comparisonRequired||r.relationships!==undefined?{relationships:relations}:{}),scope:'declared context consistency only'};
}

// A relationship is a declared editorial operation, not language understanding.
// Limit arithmetic to explicitly supported same-unit operands. Cross-population
// or cross-period comparisons need an explicit limited interpretation; no
// computed ratio of unrelated metrics is admitted as a like-for-like result.
function verifyRelationships(c,fail,norm,required){
 const r=c.context, qs=r.quantities, rs=r.relationships??[];
 const bad=m=>fail('claim '+c.id+' relationship: '+m);
 const note=v=>typeof v==='string'&&v.trim().length>0&&v.length<=2000;
 if(!Array.isArray(rs)||rs.length>32)bad('relationships must be an array of at most 32 entries');
 if(required&&qs.length>1&&!rs.length)bad('declare how multiple quantities relate, including independent context if no calculation is intended');
 const same=(a,b)=>norm(a).toLowerCase()===norm(b).toLowerCase();
 const unknown=v=>/^(?:unknown|not known|unspecified|not available|n\/?a)$/i.test(norm(v));
 // Explicit decimal representations only; no expression evaluation or unit guessing.
 const numeric=(s,unit)=>{
   if(typeof s!=='string')bad('numeric result must be a string');
   const v=norm(s),u=norm(unit);
   const raw=u==='%'&&v.endsWith('%')?v.slice(0,-1).trim():v;
   if(!/^-?\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(Number(raw))||Math.abs(Number(raw))>1e12)bad('arithmetic requires plain decimal values in declared units');
   return Number(raw);
 };
 const covered=new Set(),seen=new Set();
 const out=rs.map(x=>{
   if(!x||!['independent','contrast','trend','difference','ratio','percent-change'].includes(x.kind)||!Array.isArray(x.quantities)||x.quantities.length!==2||
      x.quantities.some(i=>!Number.isInteger(i)||i<0||i>=qs.length)||x.quantities[0]===x.quantities[1]||!note(x.interpretation))bad('need two distinct quantity indices, supported kind and interpretation');
   const [i,j]=x.quantities,[a,b]=[qs[i],qs[j]],key=JSON.stringify([x.kind,i,j]);
   if(seen.has(key))bad('duplicate relationship');seen.add(key);covered.add(i);covered.add(j);
   const differences=['metric','population','period','unit','denominator'].filter(k=>!same(a[k],b[k]));
   const calculation=['difference','ratio','percent-change'].includes(x.kind);
   if(x.kind==='independent'||x.kind==='contrast'){
      if(x.result!==undefined||x.unit!==undefined||x.precision!==undefined)bad('independent or contrast quantities cannot declare a computed result');
      return {kind:x.kind,quantities:x.quantities,differences};
   }
   // A time trend may vary period, but not the measurement definition.
   // A same-population percent change may compare different periods.
   const allowed=x.kind==='trend'||x.kind==='percent-change'?['period']:[];
   if(differences.some(k=>!allowed.includes(k))||['metric','population','period','unit','denominator'].some(k=>unknown(a[k])||unknown(b[k])))bad('incompatible or unknown metric, population, period, unit or denominator; use a qualified contrast without arithmetic or obtain compatible evidence');
   if(!calculation){
      if(x.result!==undefined||x.unit!==undefined||x.precision!==undefined)bad('trend has no computed result; use a calculation kind if needed');
      return {kind:x.kind,quantities:x.quantities,differences};
   }
   if(r.kind!=='derived'||!same(a.value,a.source_value)||!same(b.value,b.source_value))bad('calculation needs a derived claim and directly sourced operands; declare conversions separately');
   if(!note(x.result)||!note(x.unit)||!Number.isInteger(x.precision)||x.precision<0||x.precision>8)bad('calculation needs result, unit and decimal precision 0..8');
   const unit=x.kind==='ratio'?'ratio':x.kind==='percent-change'?'%':a.unit==='%'?'percentage points':a.unit;
   if(!same(x.unit,unit))bad('incorrect result unit; subtracting percentages yields percentage points');
   const av=numeric(a.value,a.unit),bv=numeric(b.value,b.unit);
   if(x.kind!=='difference'&&bv===0)bad('zero baseline');
   const expected=x.kind==='difference'?av-bv:x.kind==='ratio'?av/bv:(av-bv)/bv*100;
   if(!Number.isFinite(expected)||Math.abs(expected)>1e12)bad('result out of supported numeric range');
   const value=numeric(x.result,x.unit),rounded=Number(expected.toFixed(x.precision));
   if(Math.abs(value-rounded)>Math.max(1e-10,Math.abs(rounded)*Number.EPSILON*4))bad('arithmetic mismatch: expected '+rounded+' '+unit);
   return {kind:x.kind,quantities:x.quantities,differences,result:x.result,unit:x.unit,precision:x.precision};
 });
 if(required&&qs.length>1&&covered.size!==qs.length)bad('every declared quantity must participate in a relationship (independent is allowed for unrelated context)');
 return out;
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

// P02: declarations and byte integrity, not proof of source truth, image rights,
 // visual inspection, or artistic realism. Reference images remain research outputs;
 // only the small manifest is a renderer snapshot input.
const groundingModes=['reconstruction','illustrative','evidence-led','abstract'];
const groundedText=s=>typeof s==='string'&&s.trim().length>=12&&s.length<=2000;
const referenceId=s=>typeof s==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(s);
function visualFail(m){throw Error('visual grounding: '+m);}
function imageHeader(b,p){
 if(/\.png$/i.test(p))return b.length>=33&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&b.toString('ascii',12,16)==='IHDR';
 if(/\.jpe?g$/i.test(p))return b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255;
 if(/\.webp$/i.test(p))return b.length>=16&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP';
 return false;
}
export async function loadVisualGrounding(root,project,ledger,pin,pinned){
 if(project.visual_grounding_policy===undefined)return null;
 if(project.visual_grounding_policy!=='reference-grounding-v1')visualFail('unknown policy');
 const g=ledger.visual_grounding;
 if(!g||!groundingModes.includes(g.mode)||!groundedText(g.subject)||!groundedText(g.limits))
  visualFail('research/claims.json requires visual_grounding {mode,subject,limits}; choose an honest treatment and document visual uncertainty');
 const rel='research/visual-references.json',refs=[];
 let present=true;try{await stat(resolve(root,rel));}catch(e){if(e.code!=='ENOENT')throw e;present=false;}
 if(present){
  const mf=await pin(rel);
  if(mf.path!==resolve(root,rel))visualFail('reference manifest must not be linked');
  pinned.push({path:rel,sha256:mf.sha256});
  const rows=JSON.parse(mf.bytes.toString('utf8'));
  if(!Array.isArray(rows)||!rows.length||rows.length>32)visualFail('reference manifest must contain 1–32 references');
  const ids=new Set(),files=new Set();let bytes=0;
  for(const r of rows){
   if(!r||!referenceId(r.id)||ids.has(r.id)||!groundedText(r.notes)||
      typeof r.title!=='string'||!r.title.trim()||typeof r.license!=='string'||!r.license.trim()||
      !['direct','context'].includes(r.relation))visualFail('unique reference id, title, source, rights, observed notes and direct/context relation required');
   let url;try{url=new URL(r.url);}catch{visualFail('invalid reference URL '+r.id);}
   if(!['https:','http:'].includes(url.protocol)||url.username||url.password||url.pathname==='/')visualFail('specific reference URL required '+r.id);
   ids.add(r.id);
   if(r.file!==undefined&&r.file!==null){
    const p=r.file;
    if(typeof p!=='string'||!/^research\/visual-references\/[a-zA-Z0-9._/-]+\.(?:png|jpe?g|webp)$/i.test(p)||
       p.split('/').some(x=>!x||x==='.'||x==='..')||files.has(p)||!(/^[a-f0-9]{64}$/).test(r.sha256??''))
     visualFail('unique project-local image path and SHA-256 required '+r.id);
    const expected=resolve(root,p),f=await realpath(expected);
    if(f!==expected||!inside(resolve(root,'research/visual-references'),f))visualFail('linked or escaped reference image '+r.id);
    const st=await stat(f);
    if(!st.isFile()||st.size<1||st.size>4*1024*1024)visualFail('reference image exceeds 4 MiB or is invalid '+r.id);
    bytes+=st.size;if(bytes>64*1024*1024)visualFail('reference image budget exceeds 64 MiB');
    const b=await readFile(f);
    if(b.length!==st.size||hash(b)!==r.sha256)visualFail('stale reference image hash '+r.id);
    if(!imageHeader(b,p))visualFail('invalid reference image header '+r.id);
    files.add(p);pinned.push({path:p,sha256:r.sha256});
   }else if(r.sha256!==undefined)visualFail('reference hash requires retained image '+r.id);
   refs.push({id:r.id,relation:r.relation,retained:!!r.file,...(r.file?{file:r.file,sha256:r.sha256}:{})});
  }
 }
 if(g.mode==='reconstruction'&&!refs.some(r=>r.relation==='direct'&&r.retained))
  visualFail('reconstruction requires a retained direct reference of the actual subject or setting; acquire one or choose a truthful illustrative/evidence-led treatment');
 if(project.stages?.research?.state==='completed'){
  const outputs=new Map(project.stages.research.outputs.map(x=>[x.path,x.sha256]));
  for(const row of pinned)if(outputs.get(row.path)!==row.sha256)visualFail('research output is missing or stale '+row.path);
 }
 return {mode:g.mode,subject:g.subject,limits:g.limits,references:refs,scope:'declared visual treatment and reference byte traceability only; actual appearance, source relevance and rights require inspection'};
}
export function validateShotGrounding(plan,grounding){
 if(!grounding)return;
 const refs=new Map(grounding.references.map(r=>[r.id,r]));
 if(!Array.isArray(plan?.shots)||!plan.shots.length)visualFail('creative plan needs shots');
 for(const shot of plan.shots){
  const g=shot?.direction?.grounding;
  if(!g||!groundingModes.includes(g.mode)||!groundedText(g.limits)||!Array.isArray(g.references)||
     new Set(g.references).size!==g.references.length||g.references.some(id=>!refs.has(id)))
   visualFail('shot '+shot?.id+' requires direction.grounding {mode,references,limits} with current research reference IDs');
  if(g.mode==='reconstruction'&&(grounding.mode!=='reconstruction'||!g.references.some(id=>refs.get(id).relation==='direct'&&refs.get(id).retained)))
   visualFail('shot '+shot.id+' cannot claim a reconstruction without a retained direct reference and matching research treatment');
 }
}

/** Reuse the same file admission at research completion and rendering. */
export async function loadResearchClaims(root,pin){
 const pinned=[],snapshots=new Map(),paths=new Map();
 const ledgerFile=await pin('research/claims.json');
 pinned.push({path:'research/claims.json',sha256:ledgerFile.sha256});
 const ledger=JSON.parse(ledgerFile.bytes.toString('utf8'));
 let project={};try{project=JSON.parse(await readFile(resolve(root,'project.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
 const comparisonRequired=project.claim_review_policy==='context-v2';
 const contextRequired=comparisonRequired||project.claim_review_policy==='context-v1';
 if(!Array.isArray(ledger?.claims)||ledger.claims.length>256)throw Error('claims: invalid ledger');
 checkSourceFields(ledger);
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
 const claims=verifyClaims(ledger,s=>snapshots.get(s.path),{contextRequired,comparisonRequired,sourceIdentityRequired:project.release_hardening_policy==='rc3026-v1'});
 const visualGrounding=await loadVisualGrounding(root,project,ledger,pin,pinned);
 return {claims,pins:pinned,ledger,...(visualGrounding?{visualGrounding}:{})};
}

/** CLI uses the same bounded input contract as production, without a renderer. */
export async function verifyResearch(project,planPath=null){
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
 if(planPath&&result.visualGrounding)validateShotGrounding(JSON.parse((await pin(planPath)).bytes.toString('utf8')),result.visualGrounding);
 return {schema:'video-creator.research-evidence',version:1,passed:true,failures:[],scope:'offline source traceability only; semantic support and factual accuracy require actual source review',claims:result.claims,pins:result.pins,...(result.visualGrounding?{visualGrounding:result.visualGrounding}:{})};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(![3,4].includes(process.argv.length))throw Error('Usage: node claim-contract.mjs <project> [project-relative creative-plan.json]');
  console.log(JSON.stringify(process.argv[2]==='--source-contract'?sourceAuthoringContract:await verifyResearch(process.argv[2],process.argv[3]),null,2));
 }catch(e){console.error(e.message);process.exitCode=1;}
}
