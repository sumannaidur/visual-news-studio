import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {backend} from '../styles/paper-explainer/backend.mjs';
const timeline={audio:{sample_rate:1000,sample_count:8000},records:[{kind:'phrase',start:0,end:8000,label:'Lift the package, carry it across the room and set it down.',source:'manual'}]};
const plan={schema:'video-creator.render-plan',version:1,duration:8,sample_rate:1000,sample_count:8000,shots:[{id:'carry',start:{seconds:0,sample:0},end:{seconds:8,sample:8000},cues:[],camera:[]}],cues:{}};
const production={beats:{cast:{worker:{kind:'person'},package:{kind:'object'}},rows:[{id:'move-beat',shot:'carry',kind:'action',start:0,end:8,phraseIndex:0,actions:[{id:'carry-action',verb:'relocate',subjects:['worker','package'],materials:{grasp:'cardboard',footstep:'wood','set-down':'wood'}}]}]}};
const topicSource=await readFile(new URL('./fixtures/carry-demonstration-topic.js',import.meta.url),'utf8');
const s=await backend.open({width:900,height:600,locale:'en-IN'});
try{
 const installed=await s.install({timeline,plan,topicSource,topicOptions:{relocate:true},narrationData:{production},captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
 assert.equal(installed.beatCoverage.rows[0].kind,'action');
 assert.equal(installed.constructionActions[0].verb,'relocate');
 assert.equal(installed.sceneSoundEvents.length,6);
 assert.ok(installed.constructionActions[0].metrics.maxGripError<.01);
 const frames=[],output=process.argv[2];
 if(output)await mkdir(output,{recursive:true});
 for(let i=0;i<192;i++){
   await s.seek(i/24);
   const b=await s.capture({format:'png',scale:1});
   if([0,48,96,144,191].includes(i))frames.push(b);
   if(output)await writeFile(join(output,'frame-'+String(i).padStart(4,'0')+'.png'),b);
 }
 for(let i=1;i<frames.length;i++)assert.notDeepEqual(frames[i-1],frames[i]);
 await s.seek(0);assert.deepEqual(await s.capture({format:'png',scale:1}),frames[0]);
 console.log('Actual 192-frame continuous relocation rendered with measured contact events.');
}finally{await s.close();}
