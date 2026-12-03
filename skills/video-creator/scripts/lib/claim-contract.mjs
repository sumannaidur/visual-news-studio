// Offline source traceability. Matching a passage does not prove a claim is true.
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const inside=(root,p)=>{const q=relative(root,p);return !!q&&!isAbsolute(q)&&q!=='..'&&!q.startsWith('..'+sep)};
const hash=b=>createHash('sha256').update(b).digest('hex');
export function verifyClaims(doc,load){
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
  return {id:c.id,status:c.status,matchingSources:c.sources.length};
 });
}

/** Reuse the same file admission at research completion and rendering. */
export async function loadResearchClaims(root,pin){
 const pinned=[],snapshots=new Map(),paths=new Map();
 const ledgerFile=await pin('research/claims.json');
 pinned.push({path:'research/claims.json',sha256:ledgerFile.sha256});
 const ledger=JSON.parse(ledgerFile.bytes.toString('utf8'));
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
 return {claims:verifyClaims(ledger,s=>snapshots.get(s.path)),pins:pinned};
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
