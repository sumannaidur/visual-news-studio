// Bounded, reusable scene craft. No finished art, media, DOM or dependencies.
// Self-contained named export for assemble-topic.mjs.
export function createSceneCraft(){
 const fail=m=>{throw Error('scene-craft: '+m)};
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const bounded=(v,a,b)=>finite(v)&&v>=a&&v<=b;
 const point=v=>Array.isArray(v)&&v.length===2&&v.every(x=>bounded(x,-1e8,1e8));
 const id=v=>typeof v==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(v);
 const list=(v,max,label)=>{if(!Array.isArray(v)||v.length>max)fail('invalid '+label);return v};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const smooth=u=>u*u*(3-2*u),mix=(a,b,u)=>a*(1-u)+b*u;
 const copy=v=>JSON.parse(JSON.stringify(v));
 // Blend authored rig poses, then apply independently authored contact constraints.
 function performance({rig,duration,keys,contacts=[],limits={},balance=null,tolerance=.05,acting=null,speech=null}={}){
  if(!rig||!Array.isArray(rig.joints)||typeof rig.evaluate!=='function'||typeof rig.contact!=='function'||!bounded(duration,.001,300)||!bounded(tolerance,0,10))fail('invalid performance rig or clock');
  if(acting!==null&&typeof acting?.at!=='function')fail('invalid acting evaluator');
  if(speech!==null&&typeof speech?.at!=='function')fail('invalid speech evaluator');
  const joints=rig.joints;
  function normalize(p){
   rig.evaluate(p);
   const out={};
   for(const j of joints){
    const q=p[j]??{},angle=q.angle??0;
    if(!bounded(angle,-7200,7200))fail('invalid authored angle');
    out[j]={angle,...(j==='pelvis'?{offset:(q.offset??[0,0]).slice(),scale:q.scale??1}:{})};
    if(j==='pelvis'&&(!point(out[j].offset)||!bounded(out[j].scale,.01,100)))fail('invalid pelvis placement');
   }
   return out;
  }
  const poses=list(keys,512,'pose keys').map(k=>{
   if(!Array.isArray(k)||k.length!==2||!bounded(k[0],0,duration))fail('invalid pose key');
   return [k[0],normalize(k[1])];
  });
  if(poses.length<2||poses[0][0]!==0||poses.at(-1)[0]!==duration||poses.some((k,i)=>i&&k[0]<=poses[i-1][0]))fail('pose keys must span clock and strictly increase');
  const rules=Object.entries(limits).map(([j,v])=>{
   if(!joints.includes(j)||!Array.isArray(v)||v.length!==2||!v.every(finite)||v[0]>v[1])fail('invalid joint limit');
   return [j,v.slice()];
  });
  const holds=list(contacts,128,'contacts').map(c=>{
   if(!c||!['left','right'].includes(c.side)||!['arm','leg'].includes(c.limb)||!bounded(c.from,0,duration)||!bounded(c.to,0,duration)||c.to<=c.from||(!point(c.target)&&typeof c.target!=='function')||(!finite(c.angle)&&typeof c.angle!=='function')||![-1,1].includes(c.bend??1))fail('invalid contact interval');
   const span=c.to-c.from,enter=c.enter??(c.from===0?0:Math.min(.2,span/3)),exit=c.exit??(c.to===duration?0:Math.min(.2,span/3));
   if(!bounded(enter,0,span)||!bounded(exit,0,span)||enter+exit>span||(c.from>0&&enter===0)||(c.to<duration&&exit===0))fail('contact ramps must avoid interior snaps');
   return {...c,target:Array.isArray(c.target)?c.target.slice():c.target,enter,exit,bend:c.bend??1,support:c.support===true};
  }).sort((a,b)=>a.from-b.from);
  for(let i=0;i<holds.length;i++)for(let j=i+1;j<holds.length;j++)if(holds[i].side===holds[j].side&&holds[i].limb===holds[j].limb&&holds[j].from<holds[i].to)fail('overlapping limb contacts');
  if(balance!==null&&(!balance||!bounded(balance.footHalfWidth,0,1e5)||!bounded(balance.margin??0,0,1e5)))fail('invalid balance proxy');
  function at(t){
   if(!bounded(t,0,duration))fail('performance time outside clock');
   const i=poses.findIndex(k=>k[0]>t);let pose;
   if(i<0)pose=copy(poses.at(-1)[1]);
   else{
    const a=poses[i-1],b=poses[i],q=smooth((t-a[0])/(b[0]-a[0]));
    pose=Object.fromEntries(joints.map(j=>[j,{angle:mix(a[1][j].angle,b[1][j].angle,q),...(j==='pelvis'?{offset:a[1][j].offset.map((v,k)=>mix(v,b[1][j].offset[k],q)),scale:mix(a[1][j].scale,b[1][j].scale,q)}:{})}]));
   }
   // Apply authored upper-body gesture offsets before IK, never after contact solving.
   // Facial channels stay with the current evaluated pose; speech owns timed mouth motion.
   let expression=null;
   if(acting!==null){
    const state=acting.at(t,copy(pose));
    if(!state||!state.pose||!state.face||typeof state.face!=='object'||Array.isArray(state.face))fail('invalid evaluated acting state');
    pose=normalize(state.pose);
    expression={...state.face};
   }
   if(speech!==null){
    const face=speech.at(t,expression??{});
    if(!face||typeof face!=='object'||Array.isArray(face))fail('invalid evaluated speech state');
    expression={...face};
   }
   if(expression!==null&&Object.values(expression).some(v=>typeof v==='number'&&!finite(v)))fail('invalid evaluated expression');
   const results=[];
   for(const c of holds){
    if(t<c.from||t>c.to)continue;
    const w=Math.min(c.enter?smooth(clamp((t-c.from)/c.enter,0,1)):1,c.exit?smooth(clamp((c.to-t)/c.exit,0,1)):1);
    if(w<=0)continue;
    const target=typeof c.target==='function'?c.target(t):c.target;
    if(!point(target))fail('invalid evaluated contact target');
    const angle=typeof c.angle==='function'?c.angle(t):c.angle;
    if(!finite(angle))fail('invalid evaluated contact angle');
    const solved=rig.contact(pose,{side:c.side,limb:c.limb,target,angle,bend:c.bend,weight:w});
    pose=solved.pose;
    results.push({side:c.side,limb:c.limb,weight:w,reachable:solved.reachable,error:solved.error,targetError:solved.targetError,support:c.support&&c.limb==='leg',target:target.slice()});
   }
   const evaluated=rig.evaluate(pose);
   const violations=rules.filter(([j,v])=>(pose[j]?.angle??0)<v[0]-1e-8||(pose[j]?.angle??0)>v[1]+1e-8).map(([j])=>j);
   const supports=results.filter(x=>x.support&&x.weight>=1-1e-8&&x.reachable&&x.targetError<=tolerance);
   let balanceError=null;
   if(balance&&supports.length){
    const xs=supports.map(s=>s.target[0]),lo=Math.min(...xs)-balance.footHalfWidth,hi=Math.max(...xs)+balance.footHalfWidth;
    const x=evaluated.anchor('pelvis','centre')[0];balanceError=Math.max(0,lo-x,x-hi);
   }
   return {pose,...(expression===null?{}:{expression}),contacts:results,violations,balanceError,passed:!violations.length&&results.every(c=>c.reachable&&c.error<=tolerance&&(c.weight<1-1e-8||c.targetError<=tolerance))&&(balanceError===null||balanceError<=(balance.margin??0))};
  }
  function audit(fps=30){
   if(!Number.isInteger(fps)||fps<1||fps>60)fail('invalid performance audit rate');
   const times=new Set([0,duration,...poses.map(k=>k[0]),...holds.flatMap(c=>[c.from,c.from+c.enter,c.to-c.exit,c.to])]);
   for(let i=0;i<Math.ceil(duration*fps);i++)times.add(i/fps);
   let failed=0,maxContactError=0,maxBalanceError=0,balanceSamples=0;const first=[];
   for(const t of [...times].sort((a,b)=>a-b)){
    const s=at(t);
    if(!s.passed){failed++;if(first.length<12)first.push({t,violations:s.violations,contacts:s.contacts,balanceError:s.balanceError})}
    for(const c of s.contacts)maxContactError=Math.max(maxContactError,c.error);
    if(s.balanceError!==null){balanceSamples++;maxBalanceError=Math.max(maxBalanceError,s.balanceError)}
   }
   return {passed:failed===0,samples:times.size,failed,maxContactError,maxBalanceError,balanceSamples,first,scope:'sampled planar authored rig state; not anatomical or dynamic balance certification'};
  }
  return {at,audit};
 }
 // Numeric atmospheric field; caller draws scene-appropriate material and contours.
 function atmosphere({seed=1,count=0,width,height,velocity=[0,0],size=[.2,1],opacity=[.1,.5],depth=[0,1],haze=0}={}){
  if(!Number.isSafeInteger(seed)||!Number.isInteger(count)||count<0||count>512||!bounded(width,.001,1e6)||!bounded(height,.001,1e6)||!point(velocity)||!bounded(haze,0,20))fail('invalid atmosphere');
  for(const [range,lo,hi] of [[size,.001,1e4],[opacity,0,1],[depth,0,1]])if(!Array.isArray(range)||range.length!==2||!range.every(v=>bounded(v,lo,hi))||range[0]>range[1])fail('invalid atmosphere range');
  let state=seed>>>0;
  const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296};
  const range=r=>mix(r[0],r[1],rand()),wrap=(v,max)=>((v%max)+max)%max;
  const particles=Array.from({length:count},(_,i)=>({id:i,x:rand()*width,y:rand()*height,depth:range(depth),size:range(size),opacity:range(opacity)}));
  const transmission=d=>{if(!bounded(d,0,1))fail('invalid haze depth');return Math.exp(-haze*d)};
  return {transmission,at(t){
   if(!bounded(t,0,600))fail('invalid atmosphere time');
   return particles.map(p=>({...p,x:wrap(p.x+velocity[0]*t*(.4+.6*(1-p.depth)),width),y:wrap(p.y+velocity[1]*t*(.4+.6*(1-p.depth)),height),opacity:p.opacity*transmission(p.depth)}));
  }};
 }
 // Analytical vertical point motion and impacts against one stationary plane.
 function gravity({height,velocity=0,acceleration=9.81,restitution=0,stopSpeed=.05,duration}={}){
  if(!bounded(height,0,1e6)||!bounded(velocity,-1e5,1e5)||!bounded(acceleration,.001,1e5)||!bounded(restitution,0,.95)||!bounded(stopSpeed,.0001,1e4)||!bounded(duration,.001,300))fail('invalid gravity parameters');
  let start=0,y=height,v=velocity,rest=y===0&&v===0;const arcs=[],events=[];
  while(!rest&&start<duration){
   const disc=Math.sqrt(v*v+2*acceleration*y);
   const dt=v>=0?(v+disc)/acceleration:(y===0?0:2*y/(disc-v));
   if(!finite(dt)||dt<0)fail('invalid impact time');
   const hit=start+dt;
   arcs.push({start,end:Math.min(hit,duration),y,v});
   if(hit>duration)break;
   const incoming=Math.max(0,disc),outgoing=incoming*restitution;
   events.push({at:hit,kind:'impact',speed:incoming});
   if(events.length>64)fail('impact budget exceeded');
   start=hit;y=0;v=outgoing;if(outgoing<stopSpeed)rest=true;
  }
  function at(t){
   if(!bounded(t,0,duration))fail('gravity time outside clock');
   const impact=events.find(e=>e.at===t);
   if(impact){const speed=impact.speed*restitution;return {height:0,velocity:speed<stopSpeed?0:speed,supported:speed<stopSpeed}}
   const a=arcs.findLast(a=>a.start<=t&&t<=a.end);
   if(!a)return {height:0,velocity:0,supported:true};
   const u=t-a.start;return {height:Math.max(0,a.y+a.v*u-.5*acceleration*u*u),velocity:a.v-acceleration*u,supported:false};
  }
  return {at,events:events.map(e=>({...e})),scope:'vertical point against one plane; no general collisions or rigid-body physics'};
 }
 function contactGeometry(a,b,{tolerance=.01}={}){
  const valid=v=>Array.isArray(v)&&v.length===4&&v.every(finite)&&v[0]<v[2]&&v[1]<v[3];
  if(!valid(a)||!valid(b)||!bounded(tolerance,0,1e5))fail('invalid contact bounds');
  const x=Math.min(a[2],b[2])-Math.max(a[0],b[0]),y=Math.min(a[3],b[3])-Math.max(a[1],b[1]);
  return {overlap:x>tolerance&&y>tolerance,overlapWidth:Math.max(0,x),overlapHeight:Math.max(0,y),supported:a[0]>=b[0]-tolerance&&a[2]<=b[2]+tolerance&&Math.abs(a[3]-b[1])<=tolerance,verticalGap:b[1]-a[3]};
 }
 // Positions compatible with existing equal-power pan and inverse-distance mixer.
 function spatial({source,listener,referenceDistance=1,panWidth=1}={}){
  if(!point(source)||!point(listener)||!bounded(referenceDistance,.001,1e8)||!bounded(panWidth,.001,1e8))fail('invalid listening geometry');
  const dx=source[0]-listener[0],dy=source[1]-listener[1];
  return {pan:clamp(dx/panWidth,-1,1),distance:clamp(Math.hypot(dx,dy)/referenceDistance,1,100)};
 }
 function ambiencePositions({start,end,sourceAt,listenerAt,referenceDistance=1,panWidth=1,keys=8}={}){
  if(!bounded(start,0,600)||!bounded(end,0,600)||end<=start||typeof sourceAt!=='function'||typeof listenerAt!=='function'||!Number.isInteger(keys)||keys<2||keys>32)fail('invalid ambience window');
  return Array.from({length:keys},(_,i)=>{const local=(end-start)*i/(keys-1),t=start+local,p=spatial({source:sourceAt(t),listener:listenerAt(t),referenceDistance,panWidth});return [local,p.pan,p.distance]});
 }
 function foleyLayout({events,sampleRate,sampleCount,sourceSha256,rules,listenerAt,referenceDistance=1,panWidth=1}={}){
  if(!Number.isSafeInteger(sampleRate)||!bounded(sampleRate,1,192000)||!Number.isSafeInteger(sampleCount)||sampleCount<=0||typeof sourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(sourceSha256)||typeof listenerAt!=='function'||!rules||typeof rules!=='object'||Array.isArray(rules))fail('invalid Foley layout clock');
  const seen=new Set(),used=new Set(),rows=[],omitted=[];
  for(const e of list(events,64,'Foley events')){
   if(!e||!id(e.id)||seen.has(e.id)||!Number.isSafeInteger(e.sample)||e.sample<0||e.sample>=sampleCount||typeof e.action!=='string'||!e.action.trim()||typeof e.material!=='string'||!e.material.trim())fail('invalid Foley event');
   seen.add(e.id);
   if(!Object.hasOwn(rules,e.id)){omitted.push(e.id);continue}
   const rule=rules[e.id];
   if(!rule||rule.action!==e.action||rule.material!==e.material||typeof rule.file!=='string'||!rule.file.trim()||!bounded(rule.gain_db,-80,0)||!point(e.position))fail('Foley rule or position mismatch');
   const p=spatial({source:e.position,listener:listenerAt(e.sample/sampleRate),referenceDistance,panWidth});
   rows.push({id:e.id,sample:e.sample,action:e.action,material:e.material,file:rule.file,gain_db:rule.gain_db,...p});used.add(e.id);
  }
  if(Object.keys(rules).some(k=>!used.has(k)))fail('unmatched Foley rule');
  rows.sort((a,b)=>a.sample-b.sample||(a.id<b.id?-1:a.id>b.id?1:0));
  return {foley:{schema:'video-creator.foley',version:1,sample_rate:sampleRate,source_sha256:sourceSha256,events:rows},omitted,scope:'authored spatial layout only; verify source bytes, rendered event and listening'};
 }
 // Render authored convex surfaces with a single actual projection and light.
 // All geometry is supplied by the project; no built-in room or scenery.
 function projectedSet({projection,faces,shadows=[],air=null,details=[]}={}){
  if(typeof projection?.orderFaces!=='function'||typeof projection?.shadow!=='function')fail('projected set needs projection');
  const validColor=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const rows=list(faces,256,'set faces'),ids=new Map();
  for(const x of rows){if(!id(x?.id)||ids.has(x.id)||!validColor(x.color))fail('invalid set face');ids.set(x.id,x)}
  const result=projection.orderFaces(rows);
  const n=x=>Number(x.toFixed(3)),points=ps=>ps.map(p=>p.map(n).join(',')).join(' ');
  const shade=(color,s)=>'#'+[1,3,5].map((i,j)=>Math.round(parseInt(color.slice(i,i+2),16)*clamp(Array.isArray(s)?s[j]:s,0,1)).toString(16).padStart(2,'0')).join('');
  // Optional authored atmospheric perspective in the projection's world units.
  // Use the same transmission for a receiver and its shadow, so shadows fade
  // into the same air color rather than remaining dark on a distant surface.
  if(air!==null&&(!air||!validColor(air.color)||!bounded(air.density,0,20)||!bounded(air.start??0,0,1e9)))fail('invalid projected atmosphere');
  function inAir(color,depth){
   if(air===null||air.density===0)return color;
   if(!finite(depth)||depth<0)fail('invalid projected atmosphere depth');
   const transmission=Math.exp(-air.density*Math.max(0,depth-(air.start??0)));
   return '#'+[1,3,5].map(i=>Math.round(mix(parseInt(air.color.slice(i,i+2),16),parseInt(color.slice(i,i+2),16),transmission)).toString(16).padStart(2,'0')).join('');
  }
  // A finite receiving surface cannot cast a shadow into empty space.
  function clipToReceiver(subject,face){
  const area=ps=>ps.reduce((s,p,i)=>{const q=ps[(i+1)%ps.length];return s+p[0]*q[1]-q[0]*p[1]},0);
  const winding=Math.sign(area(face));
  if(!winding)return [];
  let poly=subject;
  for(let i=0;i<face.length&&poly.length;i++){
   const a=face[i],b=face[(i+1)%face.length];
   const side=p=>winding*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]));
   const next=[];
   for(let j=0;j<poly.length;j++){
    const p=poly[j],q=poly[(j+1)%poly.length],dp=side(p),dq=side(q);
    if(dp>=0)next.push(p);
    if((dp>=0)!==(dq>=0)){
     const t=dp/(dp-dq);
     next.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);
    }
   }
   poly=next;
  }
  return poly.length>=3&&Math.abs(area(poly))>1e-8?poly:[];
 }
  const visibleFaces=new Map(result.faces.map(f=>[f.id,f]));
  // Surface artwork is authored in world coordinates, not screen-space stickers.
  // Keep it within its receiver and in the receiver's painter-order group.
  const detailMap=new Map();
  for(const d of list(details,128,'set details')){
   const face=ids.get(d?.receiver);
   if(!face||!validColor(d.color)||!bounded(d.opacity??1,0,1)||
      !Array.isArray(d.points)||d.points.length<3||d.points.length>64||
      !d.points.every(p=>Array.isArray(p)&&p.length===3&&p.every(v=>bounded(v,-1e9,1e9)))||
      typeof projection.polygon!=='function')fail('invalid set detail');
   // Receiver geometry has already been validated by orderFaces. Compute its
   // plane even when culled, so invalid off-plane art cannot hide out of view.
   const origin=face.points[0],sub=(a,b)=>a.map((v,i)=>v-b[i]);
   let normal=[0,0,0];
   for(let i=1;i<face.points.length-1;i++){
    const a=sub(face.points[i],origin),b=sub(face.points[i+1],origin);
    normal[0]+=a[1]*b[2]-a[2]*b[1];
    normal[1]+=a[2]*b[0]-a[0]*b[2];
    normal[2]+=a[0]*b[1]-a[1]*b[0];
   }
   const length=Math.hypot(...normal),extent=Math.max(...face.points.map(p=>Math.hypot(...sub(p,origin))));
   if(!finite(length)||length<1e-9)fail('invalid detail receiver plane');
   const unit=normal.map(x=>x/length),tol=Math.max(1e-8,extent*1e-7);
   if(d.points.some(p=>Math.abs(sub(p,origin).reduce((v,x,i)=>v+x*unit[i],0))>tol))fail('set detail must lie in receiver plane');
   const mark=projection.polygon(d.points,{cull:false}),receiver=visibleFaces.get(d.receiver);
   if(!mark||!receiver||d.opacity===0)continue;
   const clipped=clipToReceiver(mark.points,receiver.points);
   if(!clipped.length)continue;
   const arr=detailMap.get(d.receiver)??[];
   arr.push('<polygon points="'+points(clipped)+'" fill="'+inAir(shade(d.color,receiver.illumination??receiver.shade),receiver.depth)+'" opacity="'+n(d.opacity??1)+'"/>');
   detailMap.set(d.receiver,arr);
  }
  const shadowMap=new Map();
  for(const s of list(shadows,64,'set shadows')){
   if(!ids.has(s.receiver)||!Array.isArray(s.points)||s.points.length<3||s.points.length>64||!bounded(s.opacity??.2,0,.8)||(s.color!==undefined&&!validColor(s.color)))fail('invalid set shadow');
   const projected=s.points.map(p=>projection.shadow(p,s.plane)).map(p=>p&&projection.project(p));
   if(projected.some(p=>!p))continue;
   const receiver=visibleFaces.get(s.receiver);
   if(!receiver)continue;
   const clipped=clipToReceiver(projected.map(p=>[p.x,p.y]),receiver.points);
   if(!clipped.length)continue;
   const arr=shadowMap.get(s.receiver)??[];
   arr.push('<polygon points="'+points(clipped)+'" fill="'+inAir(s.color??'#111111',receiver.depth)+'" opacity="'+n(s.opacity??.2)+'"/>');shadowMap.set(s.receiver,arr);
  }
  const svg=result.faces.map(x=>'<polygon points="'+points(x.points)+'" fill="'+inAir(shade(ids.get(x.id).color,x.illumination??x.shade),x.depth)+'"/>'+ (detailMap.get(x.id)??[]).join('')+(shadowMap.get(x.id)??[]).join('')).join('');
  return {svg,faces:result.faces,ambiguous:result.ambiguous};
 }
 // Construct closed rectangular volumes in world units with outward winding.
 // Each element is authored; repetition is explicit and bounded, not scenery inference.
 // A dimensioned wall/panel with one real rectangular aperture, represented as
 // separate solids for projected SVG scenes. No opaque back plate.
 function openingPanel({id:name,origin,size,opening,color,colors,yaw=0}={}){
  const xyz=v=>Array.isArray(v)&&v.length===3&&v.every(x=>bounded(x,-1e6,1e6));
  if(!id(name)||name.length>46||!xyz(origin)||!xyz(size)||!size.every(x=>x>0)||
    !Array.isArray(opening)||opening.length!==4||!opening.every(finite)||!bounded(yaw,-36000,36000))fail('invalid opening panel');
  const [w,h,d]=size,[x,y,ow,oh]=opening;
  if(x<0||y<0||ow<=0||oh<=0||x+ow>w||y+oh>h)fail('opening outside panel');
  const a=yaw*Math.PI/180,C=Math.cos(a),S=Math.sin(a);
  const boxes=[];
  for(const [key,px,py,pw,ph] of [['bottom',0,0,w,y],['top',0,y+oh,w,h-y-oh],['left',0,y,x,oh],['right',x+ow,y,w-x-ow,oh]]){
   if(pw<=0||ph<=0)continue;
   boxes.push({id:name+'-'+key,origin:[origin[0]+px*C,origin[1]+py,origin[2]-px*S],size:[pw,ph,d],color,colors,yaw});
  }
  if(!boxes.length)fail('opening removes entire panel');
  return environmentGeometry({boxes});
 }
 function environmentGeometry({boxes=[],arrays=[]}={}){
  const xyz=v=>Array.isArray(v)&&v.length===3&&v.every(x=>bounded(x,-1e6,1e6));
  const hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
  const faces=[],used=new Set();
  function box(b,offset=[0,0,0],suffix=''){
   if(!b||!id(b.id)||!xyz(b.origin)||!xyz(b.size)||!b.size.every(x=>x>0)||!hex(b.color)||!bounded(b.yaw??0,-36000,36000))fail('invalid environment box');
   if(b.colors!==undefined&&(!b.colors||typeof b.colors!=='object'||Array.isArray(b.colors)||Object.entries(b.colors).some(([k,v])=>!['bottom','top','front','back','left','right'].includes(k)||!hex(v))))fail('invalid environment face colors');
   const a=(b.yaw??0)*Math.PI/180,C=Math.cos(a),S=Math.sin(a);
   const vertex=(x,y,z)=>[b.origin[0]+offset[0]+C*x+S*z,b.origin[1]+offset[1]+y,b.origin[2]+offset[2]-S*x+C*z];
   const [x,y,z]=b.size;
   const pts=[vertex(0,0,0),vertex(x,0,0),vertex(x,y,0),vertex(0,y,0),vertex(0,0,z),vertex(x,0,z),vertex(x,y,z),vertex(0,y,z)];
   const sides={bottom:[0,1,5,4],top:[3,7,6,2],front:[0,3,2,1],back:[4,5,6,7],left:[0,4,7,3],right:[1,2,6,5]};
   for(const [side,indices] of Object.entries(sides)){
    const name=b.id+suffix+'-'+side;
    if(!id(name)||used.has(name)||faces.length>=256)fail('environment face budget or duplicate id');
    used.add(name);faces.push({id:name,points:indices.map(i=>pts[i].slice()),color:b.colors?.[side]??b.color,cull:true});
   }
  }
  for(const b of list(boxes,42,'environment boxes'))box(b);
  for(const a of list(arrays,42,'environment arrays')){
   if(!a||!Number.isInteger(a.count)||a.count<1||a.count>42||!xyz(a.step)||(a.count>1&&Math.hypot(...a.step)<1e-9))fail('invalid environment array');
   for(let i=0;i<a.count;i++)box(a.box,a.step.map(v=>v*i),'-'+i);
  }
  return faces;
 }
 // Deterministic bounded material marks in receiver-local coordinates.
 // Authored physical dimensions, grain direction and palette; no random per-frame changes.
 function materialDetail({receiver,origin,u,v,size,kind='grain',count=48,seed=1,colors,opacity=.24}={}){
  const xyz=a=>Array.isArray(a)&&a.length===3&&a.every(x=>bounded(x,-1e6,1e6));
  if(!id(receiver)||!xyz(origin)||!xyz(u)||!xyz(v)||!Array.isArray(size)||size.length!==2||!size.every(x=>bounded(x,1e-5,1e5))||!['grain','speckle','brushed'].includes(kind)||!Number.isInteger(count)||count<1||count>128||!Number.isSafeInteger(seed)||!Array.isArray(colors)||!colors.length||colors.length>8||!colors.every(x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x))||!bounded(opacity,0,1))fail('invalid material detail');
  const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  if(Math.hypot(...normal)<1e-9)fail('degenerate material basis');
  let state=seed>>>0;
  const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296};
  const [w,h]=size,details=[];
  for(let i=0;i<count;i++){
   const dx=w*(kind==='speckle'?.008+rand()*.025:kind==='brushed'?.12+rand()*.45:.035+rand()*.22);
   const dy=h*(kind==='speckle'?.008+rand()*.025:kind==='brushed'?.001+rand()*.003:.003+rand()*.012);
   const x=rand()*(w-dx),y=rand()*(h-dy);
   const mark=[[x,y+dy/2],[x+dx*.2,y],[x+dx,y+dy/2],[x+dx*.8,y+dy]];
   const points=mark.map(([a,b])=>origin.map((o,k)=>o+a*u[k]+b*v[k]));
   if(!points.every(xyz))fail('material detail outside coordinate bounds');
   details.push({receiver,points,color:colors[Math.floor(rand()*colors.length)],opacity:opacity*(.45+.55*rand())});
  }
  return details;
 }
 // Original 2D artwork primitives. All landmarks, proportions and surfaces
 // come from the current project's author; no subject-specific silhouettes.
 const xy=p=>p.map(n=>String(Object.is(n,-0)?0:n)).join(' ');
 const samePoint=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])<1e-9;
 const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
 const add=(a,b)=>[a[0]+b[0],a[1]+b[1]];
 const mul=(a,s)=>[a[0]*s,a[1]*s];
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
 const unit=a=>{const n=Math.hypot(...a);if(n<1e-9)fail('degenerate direction');return mul(a,1/n)};
 const outline=(points,closed=true)=>'M '+xy(points[0])+points.slice(1).map(p=>' L '+xy(p)).join('')+(closed?' Z':'');
 function contourPath({knots,closed=true,tension=.65}={}){
  if(typeof closed!=='boolean'||!bounded(tension,0,1)||!Array.isArray(knots)||knots.length<(closed?3:2)||knots.length>128)
   fail('invalid contour knots or tension');
  const rows=knots.map(k=>Array.isArray(k)?{point:k,corner:false}:k);
  if(rows.some(k=>!k||!point(k.point)||(k.corner!==undefined&&typeof k.corner!=='boolean')))fail('invalid contour landmark');
  const n=rows.length,p=rows.map(k=>k.point.slice());
  for(let i=1;i<n;i++)if(samePoint(p[i-1],p[i]))fail('duplicate adjacent contour landmarks');
  if(closed&&samePoint(p[0],p[n-1]))fail('repeat-free closed contour required');
  // Smooth knot tangent is the sum of adjacent unit directions. Handles
  // are proportional to this segment, not the previous segment's length.
  const tangent=i=>{
   if(rows[i].corner)return null;
   const prev=i?i-1:closed?n-1:null,next=i+1<n?i+1:closed?0:null;
   if(prev===null)return unit(sub(p[next],p[i]));
   if(next===null)return unit(sub(p[i],p[prev]));
   const t=add(unit(sub(p[i],p[prev])),unit(sub(p[next],p[i])));
   return Math.hypot(...t)>1e-8?unit(t):null;
  };
  const tangents=p.map((_,i)=>tangent(i));
  let d='M '+xy(p[0]);
  for(let i=0;i<(closed?n:n-1);i++){
   const j=(i+1)%n,a=p[i],b=p[j],length=Math.hypot(...sub(b,a));
   if(!tension||(!tangents[i]&&!tangents[j])){d+=' L '+xy(b);continue;}
   const h=length*tension/3,from=tangents[i]?add(a,mul(tangents[i],h)):a,
    to=tangents[j]?add(b,mul(tangents[j],-h)):b;
   d+=' C '+xy(from)+' '+xy(to)+' '+xy(b);
  }
  return d+(closed?' Z':'');
 }

 // An authored planar centreline with independently authored left/right
 // half widths. Bounded miter joins make tapered parts and roads reusable
 // without automatic anatomy, physics or a stock shape. Positive normal
 // is (-dy,dx) in the supplied coordinate system.
 // Sample two fixed-width contact lines and their supports from one moving centreline.
 function pairedPath({centers,spacing,overhang=0}={}){
  if(!bounded(spacing,1e-6,1e6)||!bounded(overhang,0,5e5))fail('invalid paired path spacing');
  const half=spacing/2;
  const {left,right}=ribbonPath({stations:list(centers,128,'centers').map(point=>({point,left:half,right:half})),miterLimit:1});
  const supports=left.map((a,i)=>{
   const extra=mul(sub(a,right[i]),overhang/spacing);
   return [add(a,extra),sub(right[i],extra)];
  });
  if(!supports.flat().every(point))fail('support outside coordinate bounds');
  return {left,right,supports};
 }

 function ribbonPath({stations,miterLimit=2}={}){
  if(!Array.isArray(stations)||stations.length<2||stations.length>128||!bounded(miterLimit,1,4)||
   stations.some(s=>!s||!point(s.point)||!bounded(s.left,0,1e6)||!bounded(s.right,0,1e6)||s.left+s.right<=0))
   fail('invalid ribbon stations or widths');
  const centers=stations.map(s=>s.point.slice()),segments=[];
  for(let i=1;i<centers.length;i++)segments.push(unit(sub(centers[i],centers[i-1])));
  const normal=d=>[-d[1],d[0]],left=[],right=[];
  for(const [i,s] of stations.entries()){
   let n=normal(segments[Math.min(i,segments.length-1)]),factor=1;
   if(i>0&&i<stations.length-1){
    const a=normal(segments[i-1]),b=normal(segments[i]),sum=add(a,b);
    if(Math.hypot(...sum)<1e-6)fail('ribbon reverses direction; split at the reversal');
    n=unit(sum);const dot=n[0]*b[0]+n[1]*b[1];
    factor=Math.min(miterLimit,1/Math.max(dot,1e-9));
   }
   left.push(add(s.point,mul(n,s.left*factor)));
   right.push(add(s.point,mul(n,-s.right*factor)));
  }
  if(![...left,...right].every(point))fail('ribbon outside coordinate bounds');
  return {path:outline([...left,...right.slice().reverse()]),left,right};
 }

 // Shared monotone-x profile stations give terrain strata, cut sections
 // and layered silhouettes a common boundary. Both curves use identical
 // x controls and corresponding y interpolation, so ordered edges cannot
 // cross between stations. This is a stage-plane band, not a terrain mesh.
 function profileBand({stations,smooth=true}={}){
  if(typeof smooth!=='boolean'||!Array.isArray(stations)||stations.length<2||stations.length>128||
   stations.some((s,i)=>!Array.isArray(s)||s.length!==3||!s.every(x=>bounded(x,-1e8,1e8))||
    s[1]>s[2]||(i&&s[0]<=stations[i-1][0]))||!stations.some(s=>s[1]<s[2]))
   fail('invalid ordered profile stations');
  const edge=(rows,k)=>{
   let d='';for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],dx=(b[0]-a[0])/3;
    d+=smooth?' C '+xy([a[0]+dx,a[k]])+' '+xy([b[0]-dx,b[k]])+' '+xy([b[0],b[k]]):' L '+xy([b[0],b[k]]);
   }return d;
  };
  const a=stations[0],b=stations.at(-1),top='M '+xy([a[0],a[1]])+edge(stations,1),
   bottom='M '+xy([a[0],a[2]])+edge(stations,2),
   path=top+' L '+xy([b[0],b[2]])+edge(stations.slice().reverse(),2)+' Z';
  return {path,top,bottom};
 }

 // Seeded, bounded material strokes clipped to the actual authored
 // polygon, including concave receivers. Split each candidate at edge
 // intersections and retain only intervals inside the even-odd region.
 // Output a combined path and independent segments; style is authored.
 function surfaceStrokes({polygon,count=32,seed=1,length,angle=0,spread=20}={}){
  if(!Array.isArray(polygon)||polygon.length<3||polygon.length>128||!polygon.every(point)||
   polygon.some((p,i)=>samePoint(p,polygon[(i+1)%polygon.length]))||
   !Number.isInteger(count)||count<1||count>128||!Number.isSafeInteger(seed)||
   !Array.isArray(length)||length.length!==2||!length.every(x=>bounded(x,1e-5,1e6))||length[0]>length[1]||
   !bounded(angle,-36000,36000)||!bounded(spread,0,180))fail('invalid surface stroke region or options');
  const xs=polygon.map(p=>p[0]),ys=polygon.map(p=>p[1]),lo=[Math.min(...xs),Math.min(...ys)],hi=[Math.max(...xs),Math.max(...ys)];
  const area=polygon.reduce((a,p,i)=>a+cross(sub(p,lo),sub(polygon[(i+1)%polygon.length],lo)),0);
  if(Math.abs(area)<1e-8)fail('degenerate surface region');
  const inside=p=>{
   let yes=false;for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[i],b=polygon[j];
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])yes=!yes;
   }return yes;
  };
  let state=seed>>>0;const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296};
  const segments=[];
  for(let i=0;i<count;i++){
   const center=[mix(lo[0],hi[0],rand()),mix(lo[1],hi[1],rand())],
    theta=(angle+(rand()*2-1)*spread)*Math.PI/180,len=mix(length[0],length[1],rand()),
    v=[Math.cos(theta)*len,Math.sin(theta)*len],start=add(center,mul(v,-.5)),cuts=[0,1];
   for(let j=0;j<polygon.length;j++){
    const a=polygon[j],e=sub(polygon[(j+1)%polygon.length],a),den=cross(v,e);
    if(Math.abs(den)<1e-12)continue;
    const q=sub(a,start),t=cross(q,e)/den,u=cross(q,v)/den;
    if(t>0&&t<1&&u>=0&&u<=1)cuts.push(t);
   }
   cuts.sort((a,b)=>a-b);
   for(let j=1;j<cuts.length;j++){
    const a=cuts[j-1],b=cuts[j];
    if(b-a<1e-9||!inside(add(start,mul(v,(a+b)/2))))continue;
    // Numerical roundoff at the edge is bounded by the original receiver.
    const ends=[add(start,mul(v,a)),add(start,mul(v,b))];
    if(!ends.every(point))fail('surface stroke outside coordinate bounds');
    segments.push(ends);
   }
  }
  return {path:segments.map(s=>outline(s,false)).join(' '),segments};
 }
 // Generate actual eased camera keys from the authored moving focus point.
 // Coordinates are stage-normalized, matching both native shot engines.
 function followCamera({start,end,focus,width,height,zoom=1.1,samples=8,limit=.2,bounds=null,margin=.04,curve='smooth',frame=null,aim=null}={}){
  if(!finite(start)||!finite(end)||end<=start||typeof focus!=='function'||!bounded(width,1,16384)||!bounded(height,1,16384)||!bounded(zoom,1,4)||!Number.isInteger(samples)||samples<2||samples>64||!bounded(limit,0,.5)||(bounds!==null&&typeof bounds!=='function')||!bounded(margin,0,.45)||!['smooth','linear'].includes(curve))fail('invalid camera follow');
  const composed=frame!==null||aim!==null;
  const region=frame??[margin,margin,1-margin,1-margin];
  if(composed&&(!bounds||!Array.isArray(region)||region.length!==4||!region.every(v=>bounded(v,0,1))||region[0]>=region[2]||region[1]>=region[3]))fail('invalid camera framing region');
  const target=aim??[(region[0]+region[2])/2,(region[1]+region[3])/2];
  if(composed&&(!point(target)||target[0]<region[0]||target[0]>region[2]||target[1]<region[1]||target[1]>region[3]))fail('invalid camera aim');
  return Array.from({length:samples},(_,i)=>{
   const t=mix(start,end,i/(samples-1)),p=focus(t);
   if(!point(p))fail('invalid camera focus');
   const desired=[p[0]/width-.5,p[1]/height-.5];
   const edge=z=>Math.min(limit,(1-1/z)/2);
   if(bounds===null)return [t,[...desired.map(v=>clamp(v,-edge(zoom),edge(zoom))),zoom],curve];
   // Project-authored [left,top,right,bottom] region, in the same stage plane.
   // Choose the tightest allowed zoom with enough room for every bound.
   const b=bounds(t);
   if(!Array.isArray(b)||b.length!==4||!b.every(finite)||b[0]>=b[2]||b[1]>=b[3])fail('invalid camera subject bounds');
   const lo=[b[0]/width-.5,b[1]/height-.5],hi=[b[2]/width-.5,b[3]/height-.5];
   if(composed){
    // Solve all affine pan constraints in inverse zoom k = 1/z.
    // The feasible interval need not include k=1 for an asymmetric frame.
    let kLo=1/zoom,kHi=1;
    const axes=[0,1].map(j=>({
     lower:[[-limit,0],[-.5,.5],[hi[j],.5-region[j+2]]],
     upper:[[limit,0],[.5,-.5],[lo[j],.5-region[j]]]
    }));
    for(const {lower,upper} of axes)for(const [a,b] of lower)for(const [c,d] of upper){
     const slope=b-d,rhs=c-a;
     if(Math.abs(slope)<1e-12){if(rhs< -1e-12)fail('camera subject bounds cannot fit requested framing')}
     else if(slope>0)kHi=Math.min(kHi,rhs/slope);
     else kLo=Math.max(kLo,rhs/slope);
    }
    if(kLo>kHi+1e-10)fail('camera subject bounds cannot fit requested framing');
    const k=clamp(kLo,1/zoom,1),z=1/k;
    const pan=axes.map(({lower,upper},j)=>{
     const a=Math.max(...lower.map(([v,m])=>v+m*k)),b=Math.min(...upper.map(([v,m])=>v+m*k));
     if(a>b+1e-9)fail('camera subject bounds cannot fit requested framing');
     return a>b?(a+b)/2:clamp(desired[j]-(target[j]-.5)*k,a,b);
    });
    return [t,[...pan,z],curve];
   }
   function window(z){
    const e=edge(z),half=(.5-margin)/z;
    return lo.map((v,j)=>[Math.max(-e,hi[j]-half),Math.min(e,v+half)]);
   }
   const fits=w=>w.every(([a,b])=>a<=b);
   if(!fits(window(1)))fail('camera subject bounds cannot fit within requested margin and stage');
   let z=zoom;
   if(!fits(window(z))){
    let a=1,b=z;
    for(let k=0;k<28;k++){const mid=(a+b)/2;if(fits(window(mid)))a=mid;else b=mid}
    z=a;
   }
   return [t,[...window(z).map(([a,b],j)=>clamp(desired[j],a,b)),z],curve];
  });
 }
 // Refine a native camera trajectory against actual frame-clock bounds.
 function directedCamera({fps=30,maxSamples=64,...options}={}){
  if(!Number.isInteger(maxSamples)||maxSamples<2||maxSamples>64||typeof options.bounds!=='function')fail('invalid directed camera budget or bounds');
  const samples=options.samples??4;
  if(!Number.isInteger(samples)||samples<2||samples>maxSamples)fail('invalid directed camera sample count');
  const m=options.margin??.04,frame=options.frame??[m,m,1-m,1-m];
  let n=samples;
  for(;;){
   const keys=followCamera({...options,samples:n,curve:'linear'});
   const audit=auditCamera({keys,width:options.width,height:options.height,bounds:options.bounds,frame,fps});
   if(audit.passed||n===maxSamples)return {keys,audit,converged:audit.passed};
   n=Math.min(maxSamples,2*n-1);
  }
 }
 // Compose a single native 2D view around authored subject and context bounds.
 // Uses the existing pan/zoom solver; no automatic camera direction or new viewpoint.
 function composeView({width,height,subject,context=[],focus=null,frame=[.06,.06,.94,.86],aim=null,zoom=3,limit=.4,minSubjectHeight=0,minSubjectWidth=0,minSubjectArea=0,requireFocal=false}={}){
  const rect=b=>Array.isArray(b)&&b.length===4&&b.every(v=>bounded(v,-1e8,1e8))&&b[0]<b[2]&&b[1]<b[3];
  if(!rect(subject)||!Array.isArray(context)||context.length>16||!context.every(rect)||![minSubjectHeight,minSubjectWidth,minSubjectArea].every(v=>bounded(v,0,1))||typeof requireFocal!=='boolean')fail('invalid composition bounds');
  const all=[subject,...context],bounds=[Math.min(...all.map(b=>b[0])),Math.min(...all.map(b=>b[1])),Math.max(...all.map(b=>b[2])),Math.max(...all.map(b=>b[3]))];
  const centre=focus??[(subject[0]+subject[2])/2,(subject[1]+subject[3])/2];
  const [,pose]=followCamera({start:0,end:1,focus:()=>centre,bounds:()=>bounds,width,height,zoom,limit,frame,aim,samples:2})[0];
  const [cx,cy,z]=pose;
  const map=b=>[.5+(b[0]/width-.5-cx)*z,.5+(b[1]/height-.5-cy)*z,.5+(b[2]/width-.5-cx)*z,.5+(b[3]/height-.5-cy)*z];
  const projectedSubject=map(subject),projectedContext=context.map(map);
  const subjectHeight=projectedSubject[3]-projectedSubject[1],subjectWidth=projectedSubject[2]-projectedSubject[0],subjectArea=subjectWidth*subjectHeight;
  const meetsRequestedHeight=subjectHeight+1e-9>=minSubjectHeight,meetsRequestedWidth=subjectWidth+1e-9>=minSubjectWidth,meetsRequestedArea=subjectArea+1e-9>=minSubjectArea;
  if(requireFocal&&!(meetsRequestedHeight&&meetsRequestedWidth&&meetsRequestedArea))fail('composition cannot meet authored focal size with required context');
  return {pose,subject:projectedSubject,context:projectedContext,subjectHeight,subjectWidth,subjectArea,meetsRequestedHeight,meetsRequestedWidth,meetsRequestedArea,scope:'authored stage-plane bounds only; not visible-pixel or perspective proof'};
 }
 // Generate project-authored planar details in shared world coordinates.
 // Useful for architectural seams, rails, material marks, structural bays.
 // u/v are authored basis vectors (world units), not screen-space decoration.
 function surfacePattern({receiver,origin,u,v,marks,columns=1,rows=1,step=[1,1]}={}){
  const xyz=p=>Array.isArray(p)&&p.length===3&&p.every(x=>bounded(x,-1e6,1e6));
  if(!id(receiver)||!xyz(origin)||!xyz(u)||!xyz(v)||!Array.isArray(step)||step.length!==2||!step.every(x=>bounded(x,1e-6,1e5))||
     !Number.isInteger(columns)||!Number.isInteger(rows)||columns<1||rows<1||columns*rows>128)fail('invalid surface pattern basis');
  const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  if(Math.hypot(...cross)<1e-9)fail('degenerate surface pattern basis');
  if(!Array.isArray(marks)||!marks.length||marks.length*columns*rows>128)fail('surface pattern detail budget');
  for(const mark of marks){
   if(!mark||!Array.isArray(mark.points)||mark.points.length<3||mark.points.length>64||!mark.points.every(point)||
      typeof mark.color!=='string'||!/^#[0-9a-f]{6}$/i.test(mark.color)||!bounded(mark.opacity??1,0,1))fail('invalid surface pattern mark');
   // Require an ordered convex nondegenerate polygon (the receiver clipper assumes convex marks).
   let sign=0;
   for(let i=0;i<mark.points.length;i++){
    const a=mark.points[i],b=mark.points[(i+1)%mark.points.length],c=mark.points[(i+2)%mark.points.length];
    const turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
    if(Math.abs(turn)<1e-9)fail('degenerate surface pattern polygon');
    if(sign&&Math.sign(turn)!==sign)fail('nonconvex surface pattern polygon');sign=Math.sign(turn);
   }
  }
  const out=[];
  for(let j=0;j<rows;j++)for(let i=0;i<columns;i++)for(const mark of marks){
   const points=mark.points.map(([a,b])=>origin.map((o,k)=>o+(a+i*step[0])*u[k]+(b+j*step[1])*v[k]));
   if(!points.every(xyz))fail('surface pattern outside coordinate bounds');
   out.push({receiver,points,color:mark.color,opacity:mark.opacity??1});
  }
  return out;
 }
 // Solve multiple authored framing jobs in one persistent scene. No automatic
 // selection of subject, scale or camera position; each view declares its own.
 function composeSequence({width,height,views}={}){
  if(!Array.isArray(views)||!views.length||views.length>32)fail('invalid composition sequence');
  const seen=new Set();
  return views.map(view=>{
   if(!view||!id(view.id)||seen.has(view.id)||!['establish','action','detail','comparison','evidence','result'].includes(view.role))fail('invalid composition view');
   seen.add(view.id);
   const {id:identifier,role,...spec}=view;
   if(Object.hasOwn(spec,'width')||Object.hasOwn(spec,'height'))fail('composition sequence uses shared stage dimensions');
   const result=composeView({width,height,...spec});
   return {id:identifier,role,...result};
  });
 }
 // Authored moving contact target, shared by rig IK and actual prop artwork.
 // Position and angle are evaluated on the same absolute clock; no guessed phases.
 function contactPath({keys,anchor=[0,0]}={}){
  if(!point(anchor)||!Array.isArray(keys)||keys.length<2||keys.length>128)fail('invalid contact path');
  const rows=keys.map(k=>{
   if(!Array.isArray(k)||k.length!==2||!bounded(k[0],0,600)||!Array.isArray(k[1])||k[1].length!==3||!point(k[1].slice(0,2))||!bounded(k[1][2],-7200,7200))fail('invalid contact path key');
   return [k[0],k[1].slice()];
  });
  if(rows.some((k,i)=>i&&k[0]<=rows[i-1][0]))fail('contact path keys must increase');
  const local=anchor.slice();
  function at(t){
   if(!bounded(t,rows[0][0],rows.at(-1)[0]))fail('contact path outside authored interval');
   const i=rows.findIndex(k=>k[0]>t);
   const pose=i<0?rows.at(-1)[1].slice():rows[i-1][1].map((x,j)=>mix(x,rows[i][1][j],smooth((t-rows[i-1][0])/(rows[i][0]-rows[i-1][0]))));
   const a=pose[2]*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
   return {pose,anchor:[pose[0]+local[0]*c-local[1]*s,pose[1]+local[0]*s+local[1]*c]};
  }
  return {at,target:t=>at(t).anchor,scope:'authored planar prop motion and rigid anchor; not collision or force simulation'};
 }
 // Audit the interpolated native camera trajectory, not just its authored keys.
 // Native camera accepts linear/smooth; callers retain responsibility for
 // actual drawing bounds, transition motion and rendered visual inspection.
 function auditCamera({keys,width,height,bounds,frame=[0,0,1,1],fps=30}={}){
  if(!bounded(width,1,16384)||!bounded(height,1,16384)||typeof bounds!=='function'||!Number.isInteger(fps)||fps<1||fps>60||
     !Array.isArray(frame)||frame.length!==4||!frame.every(x=>bounded(x,0,1))||frame[0]>=frame[2]||frame[1]>=frame[3]||
     !Array.isArray(keys)||keys.length<2||keys.length>128)fail('invalid camera audit');
  const rows=keys.map(k=>{
   if(!Array.isArray(k)||k.length<2||k.length>3||!bounded(k[0],0,600)||!Array.isArray(k[1])||k[1].length!==3||
      !k[1].every(finite)||!bounded(k[1][2],1,4)||!['linear','smooth'].includes(k[2]??'smooth'))fail('invalid camera audit key');
   const [x,y,z]=k[1],edge=(1-1/z)/2;
   if(Math.abs(x)>edge+1e-8||Math.abs(y)>edge+1e-8)fail('camera key exposes stage edge');
   return [k[0],k[1].slice(),k[2]??'smooth'];
  });
  if(rows.some((r,i)=>i&&r[0]<=rows[i-1][0]))fail('camera audit keys must increase');
  const start=rows[0][0],end=rows.at(-1)[0],times=new Set(rows.map(r=>r[0]));
  for(let i=Math.ceil(start*fps);i/fps<end;i++)times.add(i/fps);
  let failed=0,maxOverflow=0;const first=[];
  for(const t of [...times].sort((a,b)=>a-b)){
   const i=rows.findIndex(r=>r[0]>t);
   const pose=i<0?rows.at(-1)[1]:rows[i-1][1].map((v,j)=>{
    const q=(t-rows[i-1][0])/(rows[i][0]-rows[i-1][0]);
    return mix(v,rows[i][1][j],rows[i][2]==='smooth'?smooth(q):q);
   });
   const [x,y,z]=pose,b=bounds(t);
   if(!Array.isArray(b)||b.length!==4||!b.every(finite)||b[0]>=b[2]||b[1]>=b[3])fail('invalid camera audit bounds');
   const projected=[.5+(b[0]/width-.5-x)*z,.5+(b[1]/height-.5-y)*z,.5+(b[2]/width-.5-x)*z,.5+(b[3]/height-.5-y)*z];
   const edge=(1-1/z)/2,overflow=Math.max(0,frame[0]-projected[0],frame[1]-projected[1],projected[2]-frame[2],projected[3]-frame[3],Math.abs(x)-edge,Math.abs(y)-edge);
   maxOverflow=Math.max(maxOverflow,overflow);
   if(overflow>1e-8){failed++;if(first.length<12)first.push({t,pose:pose.slice(),projected,overflow});}
  }
  return {passed:failed===0,samples:times.size,failed,maxOverflow,first,scope:'sampled authored stage-plane camera interpolation; not rendered pixels'};
 }
 return {performance,atmosphere,gravity,contactGeometry,spatial,ambiencePositions,foleyLayout,projectedSet,environmentGeometry,openingPanel,materialDetail,contourPath,ribbonPath,pairedPath,profileBand,surfaceStrokes,followCamera,directedCamera,composeView,surfacePattern,composeSequence,contactPath,auditCamera};
}
