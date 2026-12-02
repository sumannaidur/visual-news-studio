// Adapt an authored 2D scene to the existing Paper dynamic plate and resolved camera API.
// Does not replace the renderer, invent artwork, or pretend to consume unused cues.
export function paperSceneBuild(ctx,world,config){
 const fail=m=>{throw Error('paper-scene: '+m)};
 if(!ctx.plan||!ctx.stage||typeof ctx.dynamic!=='function'||typeof config?.background!=='function'||!config.drawers)fail('resolved plan, final stage and authored artwork required');
 const W=config.width??720,H=W/ctx.stage.ratio;
 if(!Number.isFinite(W)||W<=0||!Number.isFinite(H)||H<=0)fail('invalid scene size');
 const f=n=>String(Number(n.toFixed(4)));
 const scenes={},cameras={},keys=[];
 for(const shot of ctx.plan.shots){
  const view=config.shots?.[shot.id];
  if(!view||!Array.isArray(view.entities)||new Set(view.entities).size!==view.entities.length)fail('missing or duplicate shot entities '+shot.id);
  const names=new Set(view.entities);
  const camera=globalThis.paperKit.motion(ctx).planCamera(shot.id,view.camera??[]);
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
  scenes[sceneId]={objects:[ctx.dynamic(id,'0 0 '+f(W)+' '+f(H),draw,50,50,100,2,{plate:'exact',flat:true})]};
  keys.push([shot.id,(shot.start.seconds+shot.end.seconds)/2]);
 }
 return {scenes,cameras,checks:{keyframes:keys}};
}
