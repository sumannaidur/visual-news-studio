// Adapt an authored 2D scene to the existing Paper dynamic plate and resolved camera API.
// Does not replace the renderer, invent artwork, or pretend to consume unused cues.
export function paperSceneBuild(ctx,world,config){
 const fail=m=>{throw Error('paper-scene: '+m)};
 const paper=typeof ctx.dynamic==='function',tech=typeof ctx.performancePlate==='function';
 const ratio=ctx.stage?.ratio??(typeof ctx.aspect==='number'?ctx.aspect:null);
 if(!ctx.plan||(!paper&&!tech)||!ratio||typeof config?.background!=='function'||!config.drawers)fail('resolved plan, stage aspect and authored artwork required');
 const W=config.width??720,H=W/ratio;
 if(!Number.isFinite(W)||W<=0||!Number.isFinite(H)||H<=0)fail('invalid scene size');
 const f=n=>String(Number(n.toFixed(4)));
 const scenes={},cameras={},keys=[];
 for(const shot of ctx.plan.shots){
  const view=config.shots?.[shot.id];
  if(!view||!Array.isArray(view.entities)||new Set(view.entities).size!==view.entities.length)fail('missing or duplicate shot entities '+shot.id);
  const names=new Set(view.entities);
  const required=config.requiredSubjects?.[shot.id]??[];
  if(required.some(id=>!names.has(id)))fail('required beat subject absent from shot '+shot.id+': '+required.filter(id=>!names.has(id)).join(', '));
  if(!names.size&&required.length)fail('empty required world shot '+shot.id);
  let camera;
  if(view.cameraKeys!==undefined){
   const ks=view.cameraKeys;
   if(!Array.isArray(ks)||!ks.length||ks.length>128||ks.some((k,i)=>!Array.isArray(k)||k.length!==3||!Number.isFinite(k[0])||k[0]<shot.start.seconds-1e-8||k[0]>shot.end.seconds+1e-8||(i&&k[0]<=ks[i-1][0])||!Array.isArray(k[1])||k[1].length!==3||!k[1].every(Number.isFinite)||k[1][2]<1||k[1][2]>4||Math.abs(k[1][0])>(1-1/k[1][2])/2+1e-8||Math.abs(k[1][1])>(1-1/k[1][2])/2+1e-8||!['linear','smooth'].includes(k[2])))fail('invalid explicit camera keys');
   if(Math.abs(ks[0][0]-shot.start.seconds)>1e-8)fail('explicit camera must start at shot start');
   camera=ks.map(k=>[k[0],k[1].slice(),k[2]]);
  }else if(paper)camera=globalThis.paperKit.motion(ctx).planCamera(shot.id,view.camera??[]);
  else{
   const moments=shot.camera??[],views=view.camera??[];
   if(!Array.isArray(views)||views.length!==moments.length)fail('one view per planned camera moment required');
   camera=moments.map((m,i)=>[m.seconds,views[i].slice(0,3),views[i][3]??'smooth']);
   if(!camera.length||camera[0][0]>shot.start.seconds+1e-9)camera.unshift([shot.start.seconds,camera[0]?.[1]??[0,0,1],'smooth']);
  }
  cameras[shot.id]=camera;
  const draw=t=>{
   const s=world.at(Math.min(world.duration,Math.max(0,t)));
   const entities=s.entities().filter(e=>names.has(e.id));
   if(entities.length!==names.size)fail('unknown entity in shot '+shot.id);
   let svg=config.background({shot:shot.id,t,state:s,width:W,height:H});
   if(typeof svg!=='string'||!svg.trim())fail('authored backdrop missing');
   for(const e of entities){
    const render=config.drawers[e.asset];if(typeof render!=='function')fail('missing authored asset '+e.asset);
    const body=render({entity:e,state:s,t,shot:shot.id,width:W,height:H});
    if(typeof body!=='string'||!body.trim())fail('empty asset '+e.asset);
    // Detect markup-only placeholders on the shared SVG path, not the meaning or visibility of geometry.
    if(required.includes(e.id)&&!/<(?:path|rect|circle|ellipse|polygon|polyline|line|image|use|text)\b/i.test(body.replace(/<!--[\s\S]*?-->/g,'')))fail('required subject has no drawable SVG element '+e.id);
    const [x,y,a,z]=e.pose;
    svg+='<g transform="translate('+f(x)+' '+f(y)+') rotate('+f(a)+') scale('+f(z)+')">'+body+'</g>';
   }
   if(config.foreground){const front=config.foreground({shot:shot.id,t,state:s,width:W,height:H});if(typeof front!=='string')fail('invalid foreground');svg+=front}
   if(svg.length>65536)fail('dynamic plate exceeds native 64 KiB; split authored scene into native layers');
   return svg;
  };
  const id='world-'+shot.id;
  // Draw at the actual framed stage aspect, and use one coherent layer for interacting subjects.
  const sceneId=view.scene??id;
  if(Object.hasOwn(scenes,sceneId))fail('duplicate scene '+sceneId);
  const viewBox='0 0 '+f(W)+' '+f(H);
  const object=paper?ctx.dynamic(id,viewBox,draw,50,50,100,2,{plate:'exact',flat:true}):ctx.performancePlate(id,viewBox,{at:t=>world.at(Math.min(world.duration,Math.max(0,t))),draw});
  scenes[sceneId]={objects:[object]};
  keys.push([shot.id,(shot.start.seconds+shot.end.seconds)/2]);
 }
 return {scenes,cameras,checks:{keyframes:keys}};
}
