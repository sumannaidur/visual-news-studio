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
 const families=config.families??{};
 if(!families||typeof families!=='object'||Array.isArray(families)||Object.keys(families).length>64)fail('invalid scene families');
 for(const [name,family] of Object.entries(families)){
  if(!family||!Array.isArray(family.entities)||new Set(family.entities).size!==family.entities.length||family.camera!==undefined||family.cameraKeys!==undefined||family.scene!==undefined||family.family!==undefined)fail('invalid scene family '+name);
  for(const key of ['background','foreground'])if(family[key]!==undefined&&typeof family[key]!=='function')fail('invalid family '+key+' '+name);
 }
 const known=new Map(world.at(0).entities().map(e=>[e.id,e.asset]));
 for(const shot of ctx.plan.shots){
  const authored=config.shots?.[shot.id];
  if(authored?.family!==undefined&&!Object.hasOwn(families,authored.family))fail('unknown scene family '+authored.family+' in '+shot.id);
  const family=authored?.family===undefined?{}:families[authored.family];
  const view=authored?{...family,...authored}:null;
  if(!view||!Array.isArray(view.entities)||new Set(view.entities).size!==view.entities.length)fail('missing or duplicate shot entities '+shot.id);
  const names=new Set(view.entities);
  for(const id of names){
   if(!known.has(id))fail('unknown entity '+id+' in shot '+shot.id);
   if(typeof config.drawers[known.get(id)]!=='function')fail('missing authored asset '+known.get(id)+' in shot '+shot.id);
  }
  const background=view.background??config.background,foreground=view.foreground??config.foreground;
  if(typeof background!=='function'||(foreground!==undefined&&typeof foreground!=='function'))fail('invalid shot backdrop or foreground '+shot.id);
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
  // The same entity renderer is used in live frames and isolated state probes.
  const renderEntity=(e,s,t)=>{
   const render=config.drawers[e.asset];if(typeof render!=='function')fail('missing authored asset '+e.asset);
   let body;
   try{body=render({entity:e,state:s,t,shot:shot.id,width:W,height:H});}
   catch(error){throw new Error('paper-scene: draw failed in shot '+shot.id+' entity '+e.id+' asset '+e.asset+' at '+f(t)+'s: '+error.message,{cause:error});}
   if(typeof body!=='string'||!body.trim())fail('empty asset '+e.asset+' in shot '+shot.id+' entity '+e.id+' at '+f(t)+'s');
   if(required.includes(e.id)&&!/<(?:path|rect|circle|ellipse|polygon|polyline|line|image|use|text)\b/i.test(body.replace(/<!--[\s\S]*?-->/g,'')))fail('required subject has no drawable SVG element '+e.id);
   const [x,y,a,z]=e.pose;
   return '<g transform="translate('+f(x)+' '+f(y)+') rotate('+f(a)+') scale('+f(z)+')">'+body+'</g>';
  };
  const draw=t=>{
   const s=world.at(Math.min(world.duration,Math.max(0,t)));
   const entities=s.entities().filter(e=>names.has(e.id));
   if(entities.length!==names.size)fail('unknown entity in shot '+shot.id);
   let svg=background({shot:shot.id,t,state:s,width:W,height:H});
   if(typeof svg!=='string'||!svg.trim())fail('authored backdrop missing');
   for(const e of entities)svg+=renderEntity(e,s,t);
   if(foreground){const front=foreground({shot:shot.id,t,state:s,width:W,height:H});if(typeof front!=='string')fail('invalid foreground');svg+=front}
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
  config.registerStateArtwork?.(shot.id,{scene:sceneId,object,names,
   signature:(entity,s,t)=>{
    const e=s.entities().find(e=>e.id===entity);
    if(!e)return null;
    // Ignore comment-only and text-only changes; cannot establish true pixel visibility.
    const body=renderEntity(e,s,t).replace(/<!--[\s\S]*?-->/g,'').replace(/<text\b[^>]*>[\s\S]*?<\/text\s*>|<text\b[^>]*\/>/gi,'').replace(/>\s+</g,'><').trim();
    return /<(?:path|rect|circle|ellipse|polygon|polyline|line|image|use)\b/i.test(body)?body:null;
   }});
  keys.push([shot.id,(shot.start.seconds+shot.end.seconds)/2]);
 }
 return {scenes,cameras,checks:{keyframes:keys}};
}
