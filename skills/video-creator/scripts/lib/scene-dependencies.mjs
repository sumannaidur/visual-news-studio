// Read-only dependency identity inventory. No permission to reuse frames across configurations.
import {createHash} from 'node:crypto';
import {relative,sep} from 'node:path';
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


// O08: a distinct optional, conservative checkpoint scope for isolated SVG
// groups. Ordinary sceneDependencies remains diagnostic-only.
export function localGroupScope({inputs,settings,browser,plan,groups,topicPaths,execution,platform,project}){
 if(settings.style!=='adaptive-hybrid'||!(settings.scale>0&&settings.scale<1)||
    !Array.isArray(groups)||!groups.length||!Array.isArray(topicPaths)||groups.length!==topicPaths.length||
    !plan||!execution||!platform||typeof project!=='string')return null;
 const topics=new Set(topicPaths),files={};
 if(topics.size!==groups.length||groups.some((g,i)=>!Object.values(inputs).some(v=>v.path===topicPaths[i]&&v.sha256===g.topicSha256)))return null;
 // Only inline assembled topics and visual-only production evidence may vary.
 // The actual full install payload includes the complete beats/cast, timeline,
 // captions and plan, so a change in shared state is never a local exception.
 for(const [key,v] of Object.entries(inputs)){
  if(!pin(v.sha256)||typeof v.path!=='string')return null;
  const path=relative(project,v.path).split(sep).join('/');
  if(key==='topic'||key.startsWith('backend:')&&topics.has(v.path))continue;
  if(key.startsWith('scene-input-')&&path.startsWith('visual/'))continue;
  const identity=key.startsWith('scene-input-')?path:key;
  if(files[identity]&&files[identity]!==v.sha256)return null;
  files[identity]=v.sha256;
 }
 const topology=groups.map(g=>({style:g.style,shots:g.shots,start:g.start,end:g.end,assetsSha256:g.assetsSha256}));
 if(groups.some((g,i)=>!pin(g.topicSha256)||!Number.isFinite(g.start)||!Number.isFinite(g.end)||
    g.end<=g.start||(i?g.start!==groups[i-1].end:g.start!==0)||
    !Array.isArray(g.shots)||!g.shots.length)||groups.at(-1).end!==plan.duration)return null;
 // The backend consumes JSON strings: preserve their exact property ordering, too.
 const globalSha256=hash(canonical({files,settings,browser,planJson:JSON.stringify(plan),topology,executionJson:JSON.stringify(execution),platform}));
 return {schema:'video-creator.local-group-checkpoint',version:1,globalSha256,
  groups:groups.map((g,i)=>({...topology[i],topicSha256:g.topicSha256,
    eligible:['paper-explainer','tech-explainer'].includes(g.style)&&g.assetsSha256===null}))};
}
export function localReuseRanges(old,current,fps,total){
 if(old?.schema!=='video-creator.local-group-checkpoint'||current?.schema!==old.schema||
    old.version!==1||current.version!==1||!pin(old.globalSha256)||old.globalSha256!==current.globalSha256||
    !Array.isArray(old.groups)||!Array.isArray(current.groups)||old.groups.length!==current.groups.length||
    !Number.isSafeInteger(fps)||fps<=0||!Number.isSafeInteger(total)||total<=0)return [];
 const ranges=[];
 for(const [i,g] of current.groups.entries()){
  if(!g.eligible||!old.groups[i]?.eligible||!pin(g.topicSha256)||
     JSON.stringify(canonical(old.groups[i]))!==JSON.stringify(canonical(g)))continue;
  // Always recapture the native cut edges. Require room for three distinct
  // current raster probes; never transfer a small or ambiguous range.
  const from=Math.max(0,Math.ceil(g.start*fps-1e-8)+2),to=Math.min(total,Math.ceil(g.end*fps-1e-8)-2);
  if(to-from<3)continue;
  ranges.push({group:i,from,to,probes:[from,Math.floor((from+to-1)/2),to-1]});
 }
 return ranges;
}
