import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {characterArtwork} from './p002-4a-character-artwork.mjs';
function nativeTopic(factory,options){
 const {sym}=globalThis.paperShotArt,K=globalThis.paperKit;
 const character=factory(K.art,options);
 globalThis.paperTopic={stageLayout:"final",shots:[{id:"subject-study",scene:"sc-study",start:0,accent:"#427361"}],css:K.css+" .piece-art { filter:none; }",
 symbols(ctx){const W=660,H=W/ctx.stage.ratio,s=Math.min(1,H/882),x=(W-660*s)/2,y=(H-882*s)/2;
 const art='<rect width="'+W+'" height="'+H+'" fill="#eee7d8"/><g transform="translate('+x+' '+y+') scale('+s+')"><path d="M0 780H660V882H0Z" fill="#c4baa8"/><ellipse cx="330" cy="780" rx="104" ry="8" fill="#8b8477" opacity=".25"/>'+character.draw(options.pose)+'</g>';
 return sym("p24-study-art","0 0 "+W+" "+H,art);},
 build(ctx){return {scenes:{"sc-study":{objects:[ctx.plate("p24-study","p24-study-art",0,"exact")]}},cameras:{},checks:{keyframes:[["study",1.5]]}};}};
}
const [target,identity,pose,mode]=process.argv.slice(2);
if(!target||!['cook','maker'].includes(identity)||!['rest','gesture'].includes(pose)||!['finished','neutral'].includes(mode)||process.argv.length!==6)throw Error('Usage: node build-p002-4a-topic.mjs <new-topic.js> cook|maker rest|gesture finished|neutral');
const source='// P002.4A candidate artwork diagnostic\n('+nativeTopic.toString()+')('+characterArtwork.toString()+','+JSON.stringify({identity,pose,mode})+');\n';
writeFileSync(target,source,{encoding:'utf8',flag:'wx'});
console.log(JSON.stringify({identity,pose,mode,sha256:createHash('sha256').update(source).digest('hex')}));
