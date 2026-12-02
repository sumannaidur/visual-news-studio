import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {backend} from '../styles/paper-explainer/backend.mjs';
const timeline={audio:{sample_rate:1000,sample_count:4000},records:[{kind:'phrase',start:0,end:4000,label:'Carry the package across the room.',source:'manual'}]};
const plan={schema:'video-creator.render-plan',version:1,duration:4,sample_rate:1000,sample_count:4000,shots:[{id:'carry',start:{seconds:0,sample:0},end:{seconds:4,sample:4000},cues:[],camera:[]}],cues:{}};
const production={beats:{cast:{worker:{kind:'person'},package:{kind:'object'}},rows:[{id:'carry-beat',shot:'carry',kind:'action',start:0,end:4,phraseIndex:0,actions:[{id:'carry-action',verb:'carry',subjects:['worker','package'],materials:{footstep:'wood'}}]}]}};
const topicSource=await readFile(new URL('./fixtures/carry-demonstration-topic.js',import.meta.url),'utf8');
const s=await backend.open({width:900,height:600,locale:'en-IN'});
try{
 const installed=await s.install({timeline,plan,topicSource,narrationData:{production},captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
 assert.equal(installed.beatCoverage.rows[0].kind,'action');
 assert.equal(installed.constructionActions[0].verb,'carry');
 assert.equal(installed.sceneSoundEvents.length,4);
 assert.ok(installed.constructionActions[0].metrics.maxGripError<.01);
 const frames=[];
 const output=process.argv[2];
 if(output)await mkdir(output,{recursive:true});
 // Bounded actual rendered sequence; no GPU, model or production artwork.
 for(let i=0;i<96;i++){
   await s.seek(i/24);
   const b=await s.capture({format:'png',scale:1});
   if(i===0||i===48||i===95)frames.push(b);
   if(output)await writeFile(join(output,'frame-'+String(i).padStart(4,'0')+'.png'),b);
 }
 assert.notDeepEqual(frames[0],frames[1]);assert.notDeepEqual(frames[1],frames[2]);
 await s.seek(0);assert.deepEqual(await s.capture({format:'png',scale:1}),frames[0]);
 console.log('Actual 96-frame Paper carry demonstration rendered; deterministic capture and contacts passed.');
}finally{await s.close();}
