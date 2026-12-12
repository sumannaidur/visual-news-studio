// Deterministic scene state for authored 2D/2.5D artwork. Not a physics or art generator.
// Self-contained named export: compatible with assemble-topic.mjs.
export function createSceneWorld(spec,clock){
 const fail=m=>{throw Error('scene-world: '+m)};
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const id=v=>typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v);
 const point=v=>Array.isArray(v)&&v.length===2&&v.every(finite);
 const pose=v=>Array.isArray(v)&&v.length===4&&v.every(finite)&&v[3]>0;
 const duration=clock?.duration;
 if(!finite(duration)||duration<=0||duration>600||spec?.version!==1)fail('invalid duration or version');
 const time=v=>{
  let t;
  if(finite(v))t=v;
  else if(v&&typeof v.cue==='string'&&typeof clock.cue==='function'){
   if(v.offset_ms!==undefined&&!finite(v.offset_ms))fail('invalid cue offset');
   t=clock.cue(v.cue)+(v.offset_ms??0)/1000;
  }else if(v&&typeof v.shot==='string'&&['start','end'].includes(v.edge)&&typeof clock.shot==='function'){
   if(v.offset_ms!==undefined&&!finite(v.offset_ms))fail('invalid shot offset');
   t=clock.shot(v.shot)[v.edge]+(v.offset_ms??0)/1000;
  }else fail('time must be seconds, resolved cue or shot boundary');
  if(!finite(t)||t< -1e-8||t>duration+1e-8)fail('time outside scene duration');
  return Math.max(0,Math.min(duration,t));
 };
 const list=(v,max,where)=>{if(!Array.isArray(v)||v.length>max)fail('invalid '+where);return v};
 const nodes=new Map();
 const rotate=(p,a,s)=>{const r=a*Math.PI/180,c=Math.cos(r),d=Math.sin(r);return [s*(p[0]*c-p[1]*d),s*(p[0]*d+p[1]*c)]};
 const worldPoint=(p,v)=>{const r=rotate(p,v[2],v[3]);return [v[0]+r[0],v[1]+r[1]]};
 const len=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const tracks=(rows,label)=>{
  if(!list(rows,512,label).length)fail('empty '+label);
  const out=rows.map(k=>{if(!Array.isArray(k)||k.length<2||k.length>3||!pose(k[1])||!['linear','smooth','hold'].includes(k[2]??'smooth'))fail('invalid pose key '+label);return [time(k[0]),k[1].slice(),k[2]??'smooth']});
  if(out[0][0]!==0||out.some((k,i)=>i&&k[0]<=out[i-1][0]))fail('pose keys must start at zero and increase: '+label);
  return out;
 };
 const interp=(rows,t,left=false)=>{
  let i=rows.findIndex(k=>left?k[0]>=t:k[0]>t);
  if(i<0)return rows.at(-1)[1].slice();
  if(i===0)return rows[0][1].slice();
  const a=rows[i-1],b=rows[i];let q=(t-a[0])/(b[0]-a[0]);
  q=b[2]==='hold'?0:b[2]==='smooth'?q*q*(3-2*q):q;
  return a[1].map((v,j)=>v+(b[1][j]-v)*q);
 };
 // Typed persistent state is independent of the camera and draw order.
 const propertyTracks=(raw,label)=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length>32)fail('invalid state channels '+label);
  const out=Object.create(null);
  for(const [name,s] of Object.entries(raw)){
   if(!id(name)||!s||!['number','boolean','enum'].includes(s.kind))fail('invalid state channel '+label+'/'+name);
   const valid=v=>s.kind==='number'?finite(v):s.kind==='boolean'?typeof v==='boolean':typeof v==='string'&&v.length>0&&v.length<=80;
   const keys=list(s.keys,512,'state keys').map(k=>{
    if(!Array.isArray(k)||k.length<2||k.length>3||!valid(k[1]))fail('invalid state value '+label+'/'+name);
    const ease=k[2]??(s.kind==='number'?'smooth':'hold');
    if(!['smooth','linear','hold'].includes(ease)||(s.kind!=='number'&&ease!=='hold'))fail('invalid state interpolation '+label+'/'+name);
    return [time(k[0]),k[1],ease];
   });
   if(!keys.length||keys[0][0]!==0||keys.some((k,i)=>i&&k[0]<=keys[i-1][0]))fail('state keys must start at zero and increase: '+label+'/'+name);
   out[name]={kind:s.kind,keys};
  }
  return out;
 };
 const propertyAt=({kind,keys},t,left=false)=>{
  const i=keys.findIndex(k=>left?k[0]>=t:k[0]>t);
  if(i<0)return keys.at(-1)[1];
  if(i===0)return keys[0][1];
  const a=keys[i-1],b=keys[i];
  if(kind!=='number'||b[2]==='hold')return a[1];
  let q=(t-a[0])/(b[0]-a[0]);if(b[2]==='smooth')q=q*q*(3-2*q);
  const v=a[1]*(1-q)+b[1]*q;if(!finite(v))fail('nonfinite state value');return v;
 };
 const bindingAt=(rows,t,left)=>{
  let lo=0,hi=rows.length;
  while(lo<hi){const m=(lo+hi)>>1;if(left?rows[m].from<t:rows[m].from<=t)lo=m+1;else hi=m}
  const b=rows[lo-1];return b&&(left?t<=b.to:t<b.to||(t===duration&&b.to===duration))?b:null;
 };
 for(const e of list(spec.entities,128,'entities')){
  if(!e||!id(e.id)||nodes.has(e.id)||!id(e.asset)||!finite(e.depth??0))fail('invalid or duplicate entity');
  const anchors=Object.create(null);
  for(const [k,p] of Object.entries(e.anchors??{})){if(!id(k)||!point(p))fail('invalid local anchor '+e.id);anchors[k]=p.slice()}
  const bindings=list(e.bindings??[],128,'bindings').map(r=>{
   if(!r||!id(r.target)||!id(r.own)||!id(r.anchor))fail('invalid attachment '+e.id);
   const from=time(r.from),to=time(r.to);
   if(to<=from)fail('empty attachment '+e.id);
   if(r.rigid!==undefined&&typeof r.rigid!=='boolean')fail('invalid rigid attachment '+e.id);
   return {from,to,target:r.target,own:r.own,anchor:r.anchor,rigid:r.rigid===true};
  });
  if(bindings.some((r,i)=>i&&r.from<bindings[i-1].to))fail('overlapping attachments '+e.id);
  if(e.parent!==undefined&&(!id(e.parent)||e.parent===e.id))fail('invalid parent '+e.id);
  if(e.parent!==undefined&&bindings.length)fail('parented entities cannot use world-space attachment bindings: '+e.id);
  // Optional authored painter depth over the same absolute clock as pose and state.
  // It is not inferred from the vertical screen coordinate or the camera.
  const depthTrack=e.depthKeys===undefined?null:propertyTracks({depth:{kind:'number',keys:e.depthKeys}},e.id).depth;
  if(depthTrack&&e.depth!==undefined&&e.depth!==depthTrack.keys[0][1])fail('initial depth disagrees with depth keys '+e.id);
  nodes.set(e.id,{id:e.id,asset:e.asset,parent:e.parent??null,depth:depthTrack?depthTrack.keys[0][1]:(e.depth??0),depthTrack,anchors,keys:tracks(e.keys,e.id),bindings,properties:propertyTracks(e.properties??{},e.id),speaker:e.speaker??null});
 }
 if(!nodes.size)fail('no entities');
 // Static hierarchy uses local poses; existing unparented entities retain world-space semantics.
 for(const n of nodes.values()){
  const seen=new Set([n.id]);let parent=n.parent;
  while(parent!==null){
   if(!nodes.has(parent))fail('unknown parent '+parent+' for '+n.id);
   if(seen.has(parent))fail('parent dependency cycle '+n.id);
   seen.add(parent);parent=nodes.get(parent).parent;
  }
 }
 function anchorExists(entity,name){return nodes.has(entity)&&Object.hasOwn(nodes.get(entity).anchors,name)}
 for(const n of nodes.values())for(const r of n.bindings)if(!anchorExists(n.id,r.own)||!anchorExists(r.target,r.anchor))fail('unknown attachment anchor '+n.id);
 const declaredOrder=[...nodes.values()];
 const renderOrder=declaredOrder.slice().sort((a,b)=>a.depth-b.depth);
 const changingDepth=declaredOrder.some(n=>n.depthTrack!==null);
 const contacts=list(spec.contacts??[],256,'contacts').map(c=>{
  if(!c||!id(c.id)||!anchorExists(c.a?.[0],c.a?.[1])||!anchorExists(c.b?.[0],c.b?.[1])||c.a[0]===c.b[0]||!finite(c.tolerance)||c.tolerance<0)fail('invalid contact');
  const from=time(c.from),to=time(c.to);if(to<from)fail('contact ends before start');
  return {id:c.id,a:c.a.slice(),b:c.b.slice(),from,to,tolerance:c.tolerance};
 });
 if(new Set(contacts.map(c=>c.id)).size!==contacts.length)fail('duplicate contact id');
 const turns=list(clock.turns??[],1024,'speaker turns').map(w=>{
  if(!w||!id(w.speaker)||!finite(w.start)||!finite(w.end)||w.start<0||w.end<=w.start||w.end>duration+1e-8)fail('invalid speaker turn');
  return {speaker:w.speaker,start:w.start,end:w.end};
 });
 if(turns.some((w,i)=>i&&w.start<turns[i-1].end))fail('overlapping foreground speaker turns');
 for(const n of nodes.values())if(n.speaker!==null&&!turns.some(w=>w.speaker===n.speaker))fail('entity speaker absent from measured turns: '+n.id);
 const events=list(spec.events??[],64,'sound events').map(e=>{
  if(!e||!id(e.id)||typeof e.action!=='string'||!e.action.trim()||typeof e.material!=='string'||!e.material.trim())fail('invalid event');
  if(e.entity!==undefined&&!anchorExists(e.entity,e.anchor))fail('unknown event anchor');
  return {id:e.id,t:time(e.at),action:e.action,material:e.material,entity:e.entity??null,anchor:e.anchor??null};
 }).sort((a,b)=>a.t-b.t);
 if(new Set(events.map(e=>e.id)).size!==events.length)fail('duplicate event id');
 // Evaluate from absolute time, no previous-frame state. Bind translation to an independently authored
 // target anchor; rotation/scale stay authored. A child can be reparented at a handover.
 function state(t,left=false){
  if(!finite(t)||t<0||t>duration)fail('invalid evaluation time');
  const poses=Object.create(null);
  const visiting=new Set();
  function solve(k){
   if(Object.hasOwn(poses,k))return poses[k];
   if(visiting.has(k))fail('attachment dependency cycle at '+t+' ('+k+')');
   visiting.add(k);
   const n=nodes.get(k),v=interp(n.keys,t,left),r=bindingAt(n.bindings,t,left);
   if(n.parent!==null){
    const parent=solve(n.parent),p=worldPoint(v.slice(0,2),parent);
    v[0]=p[0];v[1]=p[1];v[2]+=parent[2];v[3]*=parent[3];
   }
   if(r){
    const target=solve(r.target),q=worldPoint(nodes.get(r.target).anchors[r.anchor],target);
    if(r.rigid){v[2]+=target[2];v[3]*=target[3];}
    const local=rotate(n.anchors[r.own],v[2],v[3]);v[0]=q[0]-local[0];v[1]=q[1]-local[1];
   }
   if(!pose(v))fail('nonfinite evaluated pose '+k);
   visiting.delete(k);poses[k]=v;return v;
  }
  for(const k of nodes.keys())solve(k);
  const properties=entity=>{
   if(!nodes.has(entity))fail('unknown entity '+entity);
   return Object.fromEntries(Object.entries(nodes.get(entity).properties).map(([name,s])=>[name,propertyAt(s,t,left)]));
  };
  const anchor=(entity,name)=>{if(!anchorExists(entity,name))fail('unknown anchor '+entity+'/'+name);return worldPoint(nodes.get(entity).anchors[name],poses[entity])};
  return {t,properties,pose:entity=>{if(!nodes.has(entity))fail('unknown entity '+entity);return poses[entity].slice()},anchor,
   speaking:speaker=>turns.some(w=>w.speaker===speaker&&w.start<=t&&t<w.end),
   entities:()=>{
    const rows=(changingDepth?declaredOrder:renderOrder).map(n=>({id:n.id,asset:n.asset,
     depth:n.depthTrack?propertyAt(n.depthTrack,t,left):n.depth,speaker:n.speaker,pose:poses[n.id].slice(),properties:properties(n.id),
     speaking:n.speaker!==null&&turns.some(w=>w.speaker===n.speaker&&w.start<=t&&t<w.end)}));
    // Stable sort keeps declaration order on ties, including reverse seeks.
    return changingDepth?rows.sort((a,b)=>a.depth-b.depth):rows;
   }};

 }
 // A switch cannot teleport an object. Only declared projected geometry is checked, not pixels.
 const switches=[...new Set([...nodes.values()].flatMap(n=>n.bindings.flatMap(b=>[b.from,b.to])).filter(t=>t>0&&t<duration))].sort((a,b)=>a-b);
 const tolerance=spec.switchTolerance??0.5;if(!finite(tolerance)||tolerance<0)fail('invalid switch tolerance');
 // Check both sides of each attachment boundary, including active cycles.
 state(0);state(duration);
 for(const t of switches){
  const a=state(t,true),b=state(t);
  for(const k of nodes.keys()){
   const x=a.pose(k),y=b.pose(k),n=nodes.get(k);
   if(len(x,y)>tolerance)fail('attachment jump '+k+' at '+t);
   if(n.bindings.some(r=>r.rigid&&(r.from===t||r.to===t))&&(Math.abs(((x[2]-y[2])%360+540)%360-180)>1e-6||Math.abs(x[3]-y[3])>1e-6))fail('rigid attachment orientation or scale jump '+k+' at '+t);
  }
 }
 const keyTimes=[...new Set([...nodes.values()].flatMap(n=>n.keys.map(k=>k[0])))];
 const leftTimes=new Set([...switches,...keyTimes].filter(t=>t>0));
 function audit(fps=30){
  if(!Number.isInteger(fps)||fps<1||fps>60)fail('audit fps outside 1..60');
  const rows=contacts.map(c=>({id:c.id,maxError:0,samples:0,tolerance:c.tolerance}));
  const times=new Set([0,duration,...switches,...keyTimes,...contacts.flatMap(c=>[c.from,c.to])]);
  for(let i=0;i<Math.ceil(duration*fps);i++)times.add(i/fps);
  for(const t of [...times].sort((a,b)=>a-b)){
   const states=[state(t)];
   if(leftTimes.has(t))states.push(state(t,true));
   contacts.forEach((c,i)=>{
    if(t<c.from||t>c.to)return;
    for(const [j,s] of states.entries()){
     if(j&&t<=c.from)continue;
     const err=len(s.anchor(...c.a),s.anchor(...c.b));rows[i].samples++;rows[i].maxError=Math.max(rows[i].maxError,err);
    }
   });
  }
  return {status:rows.every(r=>r.samples&&r.maxError<=r.tolerance)?'passed':'failed',fps,samples:times.size,contacts:rows,limitation:'sampled authored 2D anchors and one-sided pose boundaries only; inspect actual contours, occlusion and contact in rendered motion'};
 }
 function soundEvents(rate){if(!Number.isSafeInteger(rate)||rate<=0)fail('invalid sample rate');return events.map(e=>({id:e.id,sample:Math.round(e.t*rate),action:e.action,material:e.material,...(e.entity?{position:state(e.t).anchor(e.entity,e.anchor)}:{})}))}
 return {duration,at:state,audit,soundEvents};
}
