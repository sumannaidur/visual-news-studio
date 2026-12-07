// Shared native authoring contract. Runs the existing pure scene validators without a browser.
import {compileSceneActions} from './scene-actions.mjs';
import {createSceneWorld} from './scene-world.mjs';

export const authoringContract=Object.freeze({
 schema:'video-creator.native-authoring',version:1,
 clock:{duration:'positive seconds, <=600',cues:'id -> seconds',shots:'id -> {start,end}',turns:'optional measured speaker turns'},
 actions:{version:1,entities:'[{id,asset,pose:[x,y,rotation,scale],properties?,anchors?,parent?,bindings?}]',
  actions:'[{id,start,end,after?,effects:[{entity,pose?,properties?,easing?,waypoints?}]}]',
  waypoint:'{at,pose:[x,y,rotation,scale],easing?}',time:'seconds or {cue,offset_ms?} or {shot,edge,offset_ms?}'},
 world:{version:1,entities:'[{id,asset,keys:[[seconds,pose,easing?]],properties?,anchors?,parent?,bindings?}]'},
 note:'Shared state and action contract; authored geometry, camera, visual output and backend-specific APIs still require native preflight.'
});
const fail=m=>{throw Error('authoring-contract: '+m)};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const finite=v=>typeof v==='number'&&Number.isFinite(v);
export function checkAuthoring(doc){
 if(!obj(doc)||doc.schema!=='video-creator.authoring-probe'||doc.version!==1||!['actions','world'].includes(doc.kind))fail('expected authoring-probe v1 with kind actions or world');
 const c=doc.clock;
 if(!obj(c)||!finite(c.duration)||c.duration<=0||c.duration>600)fail('invalid duration');
 const cues=c.cues??{},shots=c.shots??{};
 if(!obj(cues)||!obj(shots))fail('cues and shots must be objects');
 for(const [id,t] of Object.entries(cues))if(!id||!finite(t)||t<0||t>c.duration)fail('invalid cue '+id);
 for(const [id,s] of Object.entries(shots))if(!id||!obj(s)||!finite(s.start)||!finite(s.end)||s.start<0||s.end>c.duration||s.end<=s.start)fail('invalid shot '+id);
 const clock={duration:c.duration,turns:c.turns??[],
  cue:id=>{if(!Object.hasOwn(cues,id))fail('unknown cue '+id);return cues[id]},
  shot:id=>{if(!Object.hasOwn(shots,id))fail('unknown shot '+id);return shots[id]}};
 const compiled=doc.kind==='actions'?compileSceneActions(doc.spec,clock):null;
 const world=createSceneWorld(compiled?.spec??doc.spec,clock);
 // Evaluate both endpoints and optional bounded sample points; actual contacts use the native audit.
 const samples=doc.samples??[];
 if(!Array.isArray(samples)||samples.length>64||samples.some(t=>!finite(t)||t<0||t>c.duration))fail('invalid sample times');
 const times=[...new Set([0,...samples,c.duration])].sort((a,b)=>a-b);
 return {schema:'video-creator.authoring-probe-result',version:1,passed:true,kind:doc.kind,
  actions:compiled?.actions??null,samples:times.map(t=>({t,entities:world.at(t).entities()})),
  limitation:'Native state compiler and sampled numeric geometry only; no pixel, contact audit, timing provenance or artistic approval.'};
}
