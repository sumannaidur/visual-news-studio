// Read-only dependency identity inventory. No permission to reuse frames across configurations.
import {createHash} from 'node:crypto';
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function canonical(v){
 if(Array.isArray(v))return v.map(canonical);
 if(v!==null&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
 if(v===undefined||typeof v==='number'&&!Number.isFinite(v))throw Error('non-JSON dependency value');
 return v;
}
const pin=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export function sceneDependencies({inputs,settings,browser,plan,hybridGroups}){
 if(!inputs||typeof inputs!=='object'||!settings||!browser||!Array.isArray(plan?.shots)||!plan.shots.length)throw Error('missing dependency inputs');
 const files=Object.fromEntries(Object.entries(inputs).map(([k,v])=>{if(!pin(v?.sha256))throw Error('invalid dependency hash '+k);return [k,v.sha256]}));
 const global=hash(canonical({files,settings,browser,plan}));
 const groups=hybridGroups??[];
 if(!Array.isArray(groups))throw Error('invalid hybrid dependency groups');
 const shots=plan.shots.map((shot,i)=>{
  const matches=groups.filter(g=>g.shots?.includes(shot.id));
  if(matches.length>1)throw Error('ambiguous native group '+shot.id);
  const g=matches[0];
  if(g&&(!pin(g.topicSha256)||g.assetsSha256!==null&&!pin(g.assetsSha256)))throw Error('invalid native group pins');
  const neighborhood=plan.shots.slice(Math.max(0,i-1),i+2);
  const local=hash(canonical({shot,neighborhood,group:g??null,cues:Object.fromEntries(Object.entries(plan.cues??{}).filter(([,c])=>neighborhood.some(s=>s.id===c.shot)))}));
  return {id:shot.id,startSample:shot.start.sample,endSample:shot.end.sample,
   localDiagnosticSha256:local,conservativeSha256:hash([global,local]),reuseAcrossRevision:false};
 });
 return {schema:'video-creator.scene-dependencies',version:1,globalSha256:global,shots,
  limitation:'All current input hashes, settings, browser and plan remain global dependencies. Local identities are diagnostic only; arbitrary JS, persistent state, fonts and transitions are not isolated. Never authorize cross-revision frame reuse from this inventory.'};
}
