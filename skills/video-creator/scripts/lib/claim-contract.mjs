// Offline source traceability. Matching a passage does not prove a claim is true.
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
   const text=load(s.snapshot);if(typeof text!=='string'||!norm(text).includes(norm(s.excerpt)))fail('excerpt absent from snapshot');
  }
  if(c.status==='verified'&&!c.sources.length)fail('verified claim has no source');
  return {id:c.id,status:c.status,matchingSources:c.sources.length};
 });
}
