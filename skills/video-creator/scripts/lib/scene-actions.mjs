// Compile authored actions into scene-world v1. No art, inferred timing or physics.
// Self-contained export for assemble-topic.mjs.
export function compileSceneActions(spec,clock){
 const fail=m=>{throw Error('scene-actions: '+m)};
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const id=v=>typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v);
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const list=(v,max,label)=>{if(!Array.isArray(v)||v.length>max)fail('invalid '+label);return v};
 const pose=v=>Array.isArray(v)&&v.length===4&&v.every(finite)&&v[3]>0;
 const valid=(kind,v)=>kind==='number'?finite(v):kind==='boolean'?typeof v==='boolean':kind==='enum'&&typeof v==='string'&&v.length>0&&v.length<=80;
 const duration=clock?.duration;
 if(spec?.version!==1||!finite(duration)||duration<=0||duration>600)fail('invalid version or clock');
 const actions=new Map(),entities=new Map(),channels=new Map(),responses=[];
 function time(v,allowAction=false){
  let t;
  if(finite(v))t=v;
  else if(obj(v)){
   const offset=v.offset_ms??0;
   if(!finite(offset))fail('invalid time offset');
   if(typeof v.cue==='string'&&typeof clock.cue==='function')t=clock.cue(v.cue);
   else if(typeof v.shot==='string'&&['start','end'].includes(v.edge)&&typeof clock.shot==='function')t=clock.shot(v.shot)?.[v.edge];
   else if(allowAction&&id(v.action)&&['start','end'].includes(v.edge)&&actions.has(v.action))t=actions.get(v.action)[v.edge];
   else fail('unknown time reference');
   if(!finite(t))fail('unresolved time reference');
   t+=offset/1000;
  }else fail('invalid time reference');
  if(!finite(t)||t<0||t>duration)fail('time outside scene duration');
  return t;
 }
 for(const e of list(spec.entities,128,'entities')){
  if(!obj(e)||!id(e.id)||!id(e.asset)||entities.has(e.id)||!pose(e.pose)||Object.hasOwn(e,'keys'))fail('invalid initial entity '+String(e?.id??'<missing>')+'; expected {id,asset,pose:[absoluteX,absoluteY,rotationDegrees,positiveScale],properties:{name:{kind,value}}}; no keys in initial entity');
  const properties=e.properties??{};
  if(!obj(properties)||Object.keys(properties).length>32)fail('invalid properties '+e.id);
  const tracks=Object.create(null);
  for(const [name,p] of Object.entries(properties)){
   if(!id(name)||!obj(p)||!valid(p.kind,p.value)||Object.hasOwn(p,'keys'))fail('invalid initial property '+e.id+'/'+name+'; expected {kind:number|boolean|enum,value:matching primitive}; no animation keys in initial property');
   tracks[name]={kind:p.kind,keys:[[0,p.value]]};
  }
  const {pose:initial,properties:unused,bindings,...rest}=e;
  entities.set(e.id,{...rest,keys:[[0,initial.slice()]],properties:tracks,bindings:list(bindings??[],128,'bindings')});
  channels.set(e.id,new Map());
 }
 if(!entities.size)fail('no entities');
 for(const a of list(spec.actions,256,'actions')){
  if(!obj(a)||!id(a.id)||actions.has(a.id))fail('invalid action id');
  const start=time(a.start),end=time(a.end);
  if(end<=start)fail('nonpositive action duration '+a.id);
  const after=list(a.after??[],64,'dependencies');
  if(after.some(x=>!id(x))||new Set(after).size!==after.length)fail('invalid dependencies '+a.id);
  const effects=list(a.effects,128,'effects');
  if(!effects.length)fail('empty action '+a.id);
  actions.set(a.id,{id:a.id,start,end,after:after.slice(),effects});
 }
 // A declared initial world can support a genuine static comparison or continuation.
 const ordered=[...actions.values()].sort((a,b)=>a.start-b.start||a.end-b.end||(a.id<b.id?-1:a.id>b.id?1:0));
 function write(a,entity,channel,value,ease,waypoints=[]){
  const table=channels.get(entity),writes=table.get(channel)??[];
  if(writes.some(w=>a.start<w.end&&w.start<a.end))fail('overlapping action writes '+entity+'/'+channel);
  writes.push({start:a.start,end:a.end,value,ease,waypoints});table.set(channel,writes);
 }
 for(const a of ordered){
  for(const dep of a.after)if(!actions.has(dep)||actions.get(dep).end>a.start)fail('dependency not completed before '+a.id);
  for(const effect of a.effects){
   if(!obj(effect)||!entities.has(effect.entity))fail('unknown effect entity '+a.id);
   const e=entities.get(effect.entity),ease=effect.easing??'smooth';
   if(!['smooth','linear'].includes(ease))fail('invalid action easing '+a.id);
   const props=effect.properties??{};
   // Affine numeric responses are compiled from the same driver trajectory, not an independent reveal.
   // Every mapping explicitly declares its physical relationship and initial consistency.
   if(effect.responses!==undefined){
    if(!Object.hasOwn(effect,'pose')&&!Object.keys(props).length)fail('responses require a driver write '+a.id);
    for(const r of list(effect.responses,16,'causal responses')){
     if(!obj(r)||!Object.hasOwn(props,r.driver)||e.properties[r.driver]?.kind!=='number'||!entities.has(r.entity)||entities.get(r.entity).properties[r.property]?.kind!=='number'||!finite(r.factor)||!finite(r.offset))fail('invalid causal response '+a.id);
     if(r.entity===e.id&&r.property===r.driver)fail('self causal response '+a.id);
     const value=props[r.driver]*r.factor+r.offset;
     if(!finite(value))fail('nonfinite causal response '+a.id);
     write(a,r.entity,r.property,value,ease);
     responses.push({action:a.id,start:a.start,source:e.id,driver:r.driver,target:r.entity,property:r.property,factor:r.factor,offset:r.offset});
    }
   }
   if(!obj(props)||(!Object.hasOwn(effect,'pose')&&!Object.keys(props).length))fail('empty effect '+a.id);
   if(Object.hasOwn(effect,'waypoints')&&!Object.hasOwn(effect,'pose'))fail('waypoints require an explicit final pose '+a.id);
   if(Object.hasOwn(effect,'pose')){
    if(!pose(effect.pose))fail('invalid target pose '+a.id);
    const points=list(effect.waypoints??[],32,'pose waypoints').map(p=>{
     if(!obj(p)||!pose(p.pose)||!['smooth','linear'].includes(p.easing??ease))fail('invalid waypoint '+a.id);
     const t=time(p.at,true);
     if(!(a.start<t&&t<a.end))fail('waypoint outside action interior '+a.id);
     return [t,p.pose.slice(),p.easing??ease];
    });
    if(points.some((p,i)=>i&&p[0]<=points[i-1][0]))fail('waypoints must increase '+a.id);
    write(a,e.id,'@pose',effect.pose.slice(),ease,points);
   }
   for(const [name,value] of Object.entries(props)){
    if(!Object.hasOwn(e.properties,name)||!valid(e.properties[name].kind,value))fail('invalid target property '+e.id+'/'+name);
    write(a,e.id,name,value,e.properties[name].kind==='number'?ease:'hold');
   }
  }
 }
 for(const [entity,table] of channels){
  const e=entities.get(entity);
  for(const [name,writes] of table){
   const keys=name==='@pose'?e.keys:e.properties[name].keys;
   for(const w of writes.sort((a,b)=>a.start-b.start)){
    const last=keys.at(-1);
    // Explicit unchanged start key holds the preceding state across idle gaps.
    if(w.start>last[0])keys.push([w.start,Array.isArray(last[1])?last[1].slice():last[1],'hold']);
    keys.push(...w.waypoints,[w.end,w.value,w.ease]);
    if(keys.length>512)fail('compiled track exceeds 512 keys');
   }
  }
 }
 // Verify the dependent start state matches the driver mapping before interpolation.
 // With identical easing and affine endpoints the relationship holds throughout the action.
 for(const r of responses){
  const at=(entity,name,t)=>{
   const keys=entities.get(entity).properties[name].keys;
   const i=keys.findIndex(k=>k[0]>t);
   if(i<0)return keys.at(-1)[1];
   const x=keys[i-1],y=keys[i],q=(t-x[0])/(y[0]-x[0]);
   return y[2]==='hold'?x[1]:x[1]+(y[1]-x[1])*(y[2]==='smooth'?q*q*(3-2*q):q);
  };
  const expected=at(r.source,r.driver,r.start)*r.factor+r.offset,actual=at(r.target,r.property,r.start);
  if(!finite(expected)||Math.abs(expected-actual)>1e-8*Math.max(1,Math.abs(expected),Math.abs(actual)))fail('causal response initial state mismatch '+r.action);
 }
 const interval=row=>({...row,from:time(row.from,true),to:time(row.to,true)});
 const worldEntities=[...entities.values()].map(e=>({...e,bindings:e.bindings.map(interval)}));
 const contacts=list(spec.contacts??[],256,'contacts').map(interval);
 const events=list(spec.events??[],64,'events').map(e=>({...e,at:time(e.at,true)}));
 return {spec:{version:1,entities:worldEntities,contacts,events,...(spec.switchTolerance===undefined?{}:{switchTolerance:spec.switchTolerance})},actions:ordered.map(({effects,...a})=>a)};
}
