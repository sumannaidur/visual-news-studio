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

// Experimental native-group revision identity. Locality is limited to separately
// installed native topics. All shared inputs remain global.
export function revisionDependencies({inputs,settings,browser,groups,routes,localKeys=[],total,paired}){
 if(settings?.style!=='adaptive-hybrid'||!Array.isArray(groups)||!Array.isArray(routes)||groups.length!==routes.length||groups.length<2||
 !Number.isSafeInteger(total)||total<=0||!Number.isInteger(settings.fps)||settings.fps<=0)return null;
 if(routes.some(g=>g.assets!==null||!['paper-explainer','flat-science','tech-explainer','whiteboard','data-storytelling','kinetic-typography','x-ray-explainer'].includes(g.style)))return null;
 const topicPaths=new Set(routes.map(g=>g.topic));if(topicPaths.size!==routes.length)return null;
 const locals=new Set(localKeys);
 const files=Object.fromEntries(Object.entries(inputs).filter(([k,v])=>k!=='topic'&&!locals.has(k)&&!(k.startsWith('backend:')&&topicPaths.has(v.path))));
 if(Object.values(files).some(v=>!pin(v.sha256)))return null;
 const topology=groups.map((g,i)=>({style:g.style,shots:g.shots,start:g.start,end:g.end,topic:routes[i].topic,sharedWorld:routes[i].sharedWorld,assets:routes[i].assets}));
 if(groups.some((g,i)=>g.style!==routes[i].style||JSON.stringify(g.shots)!==JSON.stringify(routes[i].shots)||g.topicSha256!==routes[i].sha256||
 !pin(g.topicSha256)||!Number.isFinite(g.start)||!Number.isFinite(g.end)||g.end<=g.start||(i?g.start!==groups[i-1].end:g.start!==0)))return null;
 if(Math.ceil(groups.at(-1).end*settings.fps)!==total)return null;
 const globalSha256=hash(canonical({files,settings,browser,topology,total,paired:Boolean(paired)}));
 const bounds=groups.map(g=>{let n=Math.max(0,Math.floor(g.start*settings.fps));while(n/settings.fps<g.start)n++;while(n>0&&(n-1)/settings.fps>=g.start)n--;return n;});
 return {schema:'video-creator.isolated-group-cache',version:1,globalSha256,groups:groups.map((g,i)=>({index:i,from:bounds[i],to:bounds[i+1]??total,sha256:hash([globalSha256,i,g.topicSha256]),shots:g.shots})),
 limitation:'Experimental opt-in preview reuse for deterministic self-contained native groups; arbitrary JS isolation and pixel equivalence are not proved.'};
}
export function reusableRevisionGroups(old,current){
 if(old?.schema!=='video-creator.isolated-group-cache'||current?.schema!==old.schema||old.version!==1||current.version!==1||!pin(old.globalSha256)||old.globalSha256!==current.globalSha256||!Array.isArray(old.groups)||!Array.isArray(current.groups)||old.groups.length!==current.groups.length)return [];
 return current.groups.filter((g,i)=>{const p=old.groups[i];return g.index===i&&p?.index===i&&g.from===p.from&&g.to===p.to&&g.to>g.from&&pin(g.sha256)&&g.sha256===p.sha256&&JSON.stringify(g.shots)===JSON.stringify(p.shots);});
}
