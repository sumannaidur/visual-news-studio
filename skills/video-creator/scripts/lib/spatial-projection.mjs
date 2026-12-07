// Shared camera-space geometry for independently authored planar surfaces. Not a mesh renderer.
// Self-contained export for assemble-topic.mjs; no DOM, GPU, artwork or dependencies.
export function createSpatialProjection(config){
 const fail=m=>{throw Error('spatial-projection: '+m)};
 const finite=v=>typeof v==='number'&&Number.isFinite(v);
 const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite)&&v.every(x=>Math.abs(x)<=1e9);
 const requireVec=(v,label)=>{if(!vec(v))fail('invalid '+label);return v.slice()};
 const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k);
 const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const length=a=>Math.hypot(...a);
 const unit=(a,label)=>{const n=length(a);if(!finite(n)||n<1e-9)fail('degenerate '+label);return mul(a,1/n)};
 const {width,height,near=0.05,mode='perspective',fov=50,orthoHeight=10}=config??{};
 if(!finite(width)||!finite(height)||width<=0||height<=0||width>16384||height>16384||!finite(near)||near<1e-6||near>1e8||!['perspective','orthographic'].includes(mode))fail('invalid viewport or projection');
 if(!finite(fov)||fov<=1||fov>=175||!finite(orthoHeight)||orthoHeight<=0||orthoHeight>1e9)fail('invalid lens');
 const eye=requireVec(config.eye,'eye'),target=requireVec(config.target,'target'),up=requireVec(config.up??[0,1,0],'up');
 const forward=unit(sub(target,eye),'view direction'),right=unit(cross(up,forward),'camera right'),vertical=unit(cross(forward,right),'camera up');
 const focal=height/(2*Math.tan(fov*Math.PI/360)),orthoScale=height/orthoHeight;
 const light=unit(requireVec(config.light??[-1,2,-1],'direction to light'),'light');
 const ambient=config.ambient??0.35;
 if(!finite(ambient)||ambient<0||ambient>1)fail('ambient must be 0..1');
 // Optional colored key/fill lighting; directional shadow still follows the key.
 const lighting=config.lighting??null;
 const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 const rgb=v=>[1,3,5].map(i=>parseInt(v.slice(i,i+2),16)/255);
 let lamps=null;
 if(lighting!==null){
  if(!lighting||!color(lighting.ambientColor??'#ffffff')||!color(lighting.keyColor??'#ffffff')||!finite(lighting.keyIntensity??1)|| (lighting.keyIntensity??1)<0||(lighting.keyIntensity??1)>2||!Array.isArray(lighting.fills??[])||(lighting.fills??[]).length>3)fail('invalid colored lighting');
  lamps=[{direction:light,color:rgb(lighting.keyColor??'#ffffff'),intensity:lighting.keyIntensity??1}];
  for(const f of lighting.fills??[]){
   if(!f||!color(f.color)||!finite(f.intensity)||f.intensity<0||f.intensity>1)fail('invalid fill light');
   lamps.push({direction:unit(requireVec(f.direction,'fill direction'),'fill direction'),color:rgb(f.color),intensity:f.intensity});
  }
 }
 const ambientRGB=lighting===null?null:rgb(lighting.ambientColor??'#ffffff');
 function illumination(normal){
  if(lamps===null)return null;
  return ambientRGB.map((v,i)=>Math.min(1,v*ambient+(1-ambient)*lamps.reduce((sum,l)=>sum+l.color[i]*l.intensity*Math.max(0,dot(normal,l.direction)),0)));
 }
 const camera=p=>{const q=sub(requireVec(p,'world point'),eye);return [dot(q,right),dot(q,vertical),dot(q,forward)]};
 function screen(p){
  const k=mode==='perspective'?focal/p[2]:orthoScale;
  const x=width/2+p[0]*k,y=height/2-p[1]*k;
  if(!finite(x)||!finite(y))fail('nonfinite projected point');
  return {x,y,depth:p[2],scale:k};
 }
 function project(p){const q=camera(p);return q[2]<near?null:screen(q)}
 function clip(points){
  const out=[];
  for(let i=0;i<points.length;i++){
   const a=points[i],b=points[(i+1)%points.length],ai=a[2]>=near,bi=b[2]>=near;
   if(ai)out.push(a.slice());
   if(ai!==bi){
    const t=(near-a[2])/(b[2]-a[2]);
    if(t>0&&t<1)out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,near]);
   }
  }
  return out;
 }
 function polygon(points,{cull=false}={}){
  if(!Array.isArray(points)||points.length<3||points.length>64||typeof cull!=='boolean')fail('invalid face');
  const ps=points.map(p=>requireVec(p,'face vertex')),origin=ps[0];
  const extent=Math.max(...ps.map(p=>length(sub(p,origin))));
  let n=[0,0,0];for(let i=1;i<ps.length-1;i++)n=add(n,cross(sub(ps[i],origin),sub(ps[i+1],origin)));
  const normal=unit(n,'face normal');
  if(ps.some(p=>Math.abs(dot(normal,sub(p,origin)))>Math.max(1e-8,extent*1e-7)))fail('nonplanar face');
  // Convex ordered surfaces only: every other point must be inside each edge.
  for(let i=0;i<ps.length;i++){
   const a=ps[i],edge=sub(ps[(i+1)%ps.length],a);
   if(length(edge)<1e-9||ps.some(p=>dot(cross(edge,sub(p,a)),normal)<-Math.max(1e-8,extent*extent*1e-8)))fail('nonconvex or degenerate face');
  }
  const front=dot(normal,mode==='perspective'?sub(eye,origin):mul(forward,-1))>0;
  if(cull&&!front)return null;
  const projected=clip(ps.map(camera)).map(screen);
  if(projected.length<3)return null;
  const area=projected.reduce((sum,p,i)=>{const q=projected[(i+1)%projected.length];return sum+p.x*q.y-q.x*p.y},0);
  if(Math.abs(area)<1e-8)return null;
  const depths=projected.map(p=>p.depth),xs=projected.map(p=>p.x),ys=projected.map(p=>p.y);
  return {points:projected.map(p=>[p.x,p.y]),front,normal,shade:ambient+(1-ambient)*Math.max(0,Math.min(1,dot(normal,light))),...(lamps===null?{}:{illumination:illumination(normal)}),depth:depths.reduce((a,x)=>a+x,0)/depths.length,nearDepth:Math.min(...depths),farDepth:Math.max(...depths),bounds:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]};
 }
 function orderFaces(faces){
  if(!Array.isArray(faces)||faces.length>256)fail('invalid face collection');
  const ids=new Set(),rows=[];
  for(const f of faces){
   if(!f||typeof f.id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(f.id)||ids.has(f.id))fail('invalid or duplicate face id');
   ids.add(f.id);
   const p=polygon(f.points,{cull:f.cull??false});
   if(p)rows.push({id:f.id,...p});
  }
  rows.sort((a,b)=>b.depth-a.depth||(a.id<b.id?-1:a.id>b.id?1:0));
  const ambiguous=[];
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
   const a=rows[i],b=rows[j],x=a.bounds,y=b.bounds;
   if(x[0]<y[2]&&y[0]<x[2]&&x[1]<y[3]&&y[1]<x[3]&&a.nearDepth<=b.farDepth+1e-8&&b.nearDepth<=a.farDepth+1e-8)ambiguous.push([a.id,b.id]);
  }
  return {faces:rows,ambiguous,limitation:'Average-depth painter order; overlapping depth ranges require authored occlusion or a native depth-buffer renderer.'};
 }
 function shadow(point,plane={point:[0,0,0],normal:[0,1,0]}){
  const p=requireVec(point,'shadow point'),o=requireVec(plane.point,'plane point'),n=unit(requireVec(plane.normal,'plane normal'),'plane normal');
  const ray=mul(light,-1),d=dot(ray,n);
  if(Math.abs(d)<1e-9)return null;
  const t=dot(sub(o,p),n)/d;
  if(t< -1e-9)return null;
  const result=add(p,mul(ray,Math.max(0,t)));
  if(!result.every(finite))fail('nonfinite shadow intersection');
  return result;
 }
 // Project independent local landmarks in one world and camera. The returned
 // points are the same geometry the caller should use to draw the actual scene.
 // Contacts and dimension ratios are caller-authored, not inferred from pixels.
 function projectAssembly({parts,contacts=[],ratios=[]}={}){
  if(!Array.isArray(parts)||!parts.length||parts.length>64||!Array.isArray(contacts)||contacts.length>256||!Array.isArray(ratios)||ratios.length>128)fail('invalid assembly');
  const validId=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(x);
  const world=Object.create(null),screenPoints=Object.create(null);
  for(const part of parts){
   if(!validId(part?.id)||Object.hasOwn(world,part.id)||!part.points||typeof part.points!=='object'||Array.isArray(part.points))fail('invalid assembly part');
   const origin=requireVec(part.origin??[0,0,0],'part origin'),yaw=part.yaw??0;
   if(!finite(yaw)||Math.abs(yaw)>360000)fail('invalid part yaw');
   const entries=Object.entries(part.points);
   if(!entries.length||entries.length>256)fail('invalid landmark count');
   const c=Math.cos(yaw*Math.PI/180),s=Math.sin(yaw*Math.PI/180);
   const wp=Object.create(null),sp=Object.create(null);
   for(const [id,value] of entries){
    if(!validId(id))fail('invalid landmark id');
    const [x,y,z]=requireVec(value,'local landmark');
    const point=add(origin,[c*x+s*z,y,-s*x+c*z]);
    wp[id]=point;sp[id]=project(point);
   }
   world[part.id]=wp;screenPoints[part.id]=sp;
  }
  const get=ref=>{
   if(!Array.isArray(ref)||ref.length!==2||!validId(ref[0])||!validId(ref[1])||!Object.hasOwn(world,ref[0])||!Object.hasOwn(world[ref[0]],ref[1]))fail('unknown assembly landmark');
   return world[ref[0]][ref[1]];
  };
  const span=pair=>{
   if(!Array.isArray(pair)||pair.length!==2)fail('invalid dimension span');
   return length(sub(get(pair[0]),get(pair[1])));
  };
  const checks=[];
  for(const check of contacts){
   if(!validId(check?.id)||!finite(check.tolerance)||check.tolerance<0||!Array.isArray(check.a)||!Array.isArray(check.b)||check.a[0]===check.b[0])fail('invalid independent contact check');
   const distance=length(sub(get(check.a),get(check.b)));
   checks.push({id:check.id,kind:'contact',distance,tolerance:check.tolerance,passed:distance<=check.tolerance+1e-9});
  }
  for(const check of ratios){
   if(!validId(check?.id)||!finite(check.min)||!finite(check.max)||check.min<=0||check.max<check.min)fail('invalid ratio check');
   const a=span(check.a),b=span(check.b);
   if(a<=1e-9||b<=1e-9)fail('degenerate dimension span');
   const ratio=a/b;
   checks.push({id:check.id,kind:'ratio',ratio,min:check.min,max:check.max,passed:ratio>=check.min-1e-9&&ratio<=check.max+1e-9});
  }
  if(new Set(checks.map(x=>x.id)).size!==checks.length)fail('duplicate assembly check');
  return {world,screen:screenPoints,checks,passed:checks.every(x=>x.passed)};
 }
 return {project,polygon,orderFaces,shadow,projectAssembly};
}
