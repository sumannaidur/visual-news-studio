// Self-contained native topic adapter; no external source files or assets.
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sceneStudy} from './p002-2-composition-study.mjs';
function nativeTopic(scene,mode){
 const {sym}=globalThis.paperShotArt,K=globalThis.paperKit;
 const fit=ctx=>{const W=660,H=W/ctx.stage.ratio,s=Math.min(1,H/882);return {W,H,s,x:(W-660*s)/2,y:(H-882*s)/2,vb:'0 0 '+W+' '+H};};
 globalThis.paperTopic={stageLayout:"final",shots:[{id:"coast",scene:"sc-coast",start:0,accent:"#427361"}],css:K.css+" .piece-art { filter:none; }",symbols(ctx){const g=fit(ctx);return sym("p22-coast-art",g.vb,'<rect width="'+g.W+'" height="'+g.H+'" fill="#d4c8b5"/><g transform="translate('+g.x+' '+g.y+') scale('+g.s+')">'+scene.markup+'</g>');},build(){return {scenes:{"sc-coast":{objects:[arguments[0].plate("p22-coast-set","p22-coast-art",0,"exact")]}},cameras:{},checks:{keyframes:[["study",1.5]]}};}};
}
const [target,mode]=process.argv.slice(2);
if(!target||!mode||process.argv.length!==4)throw Error('Usage: node build-p002-2-topic.mjs <new-topic.js> baseline|directed');
const study=sceneStudy(mode);
const source='// P002.2 supplied original composition specimen '+mode+'\n('+nativeTopic.toString()+')('+JSON.stringify(study)+','+JSON.stringify(mode)+');\n';
writeFileSync(target,source,{encoding:'utf8',flag:'wx'});
console.log(JSON.stringify({mode,geometry:study.geometry,sha256:createHash('sha256').update(source).digest('hex')}));
