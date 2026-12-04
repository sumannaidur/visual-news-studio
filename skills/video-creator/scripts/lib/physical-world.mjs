// Reusable camera-space physical scene geometry. Project-authored meshes only.
// CPU planar renderer: conservative painter ordering, not a depth buffer.
export function createPhysicalWorld(spec,projector){
 const fail=m=>{throw Error('physical-world: '+m)};
 const vec=p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite);
 const id=p=>typeof p==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(p);
 const objects=spec?.objects;
 if(typeof projector!=='function'||!Array.isArray(objects)||!objects.length||objects.length>64)fail('invalid world');
 const byId=new Map();let count=0;
 for(const o of objects){
  if(!id(o.id)||byId.has(o.id)||!Array.isArray(o.vertices)||o.vertices.length>1024||!o.vertices.every(vec)||!Array.isArray(o.faces))fail('invalid object');
  if(!vec(o.origin??[0,0,0])||!Number.isFinite(o.yaw??0))fail('invalid pose');
  for(const f of o.faces){
   if(!Array.isArray(f.indices)||f.indices.length<3||f.indices.length>64||!f.indices.every(i=>Number.isInteger(i)&&i>=0&&i<o.vertices.length)||!/^#[0-9a-f]{6}$/i.test(f.color))fail('invalid face');
   if(++count>256)fail('face budget exceeded');
  }
  byId.set(o.id,structured(o));
 }
 function structured(o){return JSON.parse(JSON.stringify(o))}
 const add=(a,b)=>a.map((v,i)=>v+b[i]);
 const rotate=(p,yaw)=>{const r=yaw*Math.PI/180,c=Math.cos(r),s=Math.sin(r);return [c*p[0]+s*p[2],p[1],-s*p[0]+c*p[2]]};
 function frame(camera,poses={}){
  const projection=projector(camera),resolved=new Map(),active=new Set();
  function pose(key){
   if(resolved.has(key))return resolved.get(key);
   const o=byId.get(key);if(!o||active.has(key))fail('unknown parent or cycle');
   active.add(key);
   const p=poses[key]??{},origin=p.origin??o.origin??[0,0,0],yaw=p.yaw??o.yaw??0;
   if(!vec(origin)||!Number.isFinite(yaw))fail('invalid dynamic pose');
   const parent=o.parent?pose(o.parent):null;
   const value=parent?{origin:add(parent.origin,rotate(origin,parent.yaw)),yaw:parent.yaw+yaw}:{origin,yaw};
   active.delete(key);resolved.set(key,value);return value;
  }
  for(const key of Object.keys(poses))if(!byId.has(key))fail('unknown dynamic object');
  const faces=[],colors=new Map(),landmarks={};
  for(const [key,o] of byId){
   const p=pose(key),vertices=o.vertices.map(v=>add(p.origin,rotate(v,p.yaw)));
   landmarks[key]=vertices;
   o.faces.forEach((f,i)=>{const fid=key+'_'+i;faces.push({id:fid,points:f.indices.map(j=>vertices[j]),cull:f.cull??true});colors.set(fid,f.color)});
  }
  const result=projection.orderFaces(faces);
  const shaded=result.faces.map(f=>{const color=colors.get(f.id);const rgb=[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*f.shade).toString(16).padStart(2,'0'));return {...f,color:'#'+rgb.join('')}});
  return {...result,faces:shaded,landmarks};
 }
 function svg(camera,poses={}){
  const f=frame(camera,poses);
  return f.faces.map(p=>'<polygon points="'+p.points.map(q=>q.map(x=>x.toFixed(3)).join(',')).join(' ')+'" fill="'+p.color+'"/>').join('');
 }
 return {frame,svg};
}
