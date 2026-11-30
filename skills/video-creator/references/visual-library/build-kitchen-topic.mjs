import {writeFileSync} from 'node:fs';
import {kitchenScene} from './kitchen-scene.mjs';
const [out]=process.argv.slice(2);
if(!out)throw Error('Usage: node build-kitchen-topic.mjs <new-topic.js>');
function install(factory){
 const names=['establish','pressure','temperature','outcome'];
 const K=globalThis.paperKit;
 globalThis.paperTopic={stageLayout:'final',css:K.css+' .piece-art { filter:none; } footer.story-caption { height:230px; min-height:230px; max-height:230px; box-sizing:border-box; }',
  // For the supplied reference narration only. A new production must use its actual resolved plan and cues.
  shots:names.map((id,i)=>({id,scene:'sc-'+id,start:[0,5.6,12.1,18.375][i],accent:'#527a70'})),
  build(ctx){const W=720,H=W/ctx.stage.ratio,scale=Math.min(W/720,H/1160),x=(W-720*scale)/2,y=(H-1160*scale)/2;
   const scenes=Object.fromEntries(names.map(id=>{const shot=ctx.shot(id);return ['sc-'+id,{objects:[ctx.dynamic('scene-'+id,'0 0 '+W+' '+H,t=>{const a=factory({shot:id,progress:(t-shot.start)/(shot.end-shot.start)});return '<rect width="'+W+'" height="'+H+'" fill="#e8dbc0"/>'+a.defs+'<g transform="translate('+x+' '+y+') scale('+scale+')">'+a.body+'</g>';},50,50,100,0,{plate:'exact',flat:true})]}];}));
   return {scenes,cameras:{},checks:{keyframes:[['kitchen',1.7],['pressure',8.4],['cutaway',15.3],['serving',20.5]]}};
  }};
}
writeFileSync(out,'// Scene-first visual study using existing Paper renderer.\n('+install.toString()+')('+kitchenScene.toString()+');\n',{flag:'wx',encoding:'utf8'});
