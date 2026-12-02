import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {backend as paper} from '../styles/paper-explainer/backend.mjs';
import {backend as tech} from '../styles/tech-explainer/backend.mjs';
const timeline=process.argv[3]?JSON.parse(await readFile(process.argv[3],'utf8')):{audio:{sample_rate:1000,sample_count:6000},records:[{kind:'phrase',start:0,end:3000,label:'Sit down.',source:'manual'},{kind:'phrase',start:3000,end:6000,label:'Stand up.',source:'manual'}]};
assert.equal(timeline.audio.sample_count/timeline.audio.sample_rate,6);
const plan={schema:'video-creator.render-plan',version:1,duration:6,sample_rate:timeline.audio.sample_rate,sample_count:timeline.audio.sample_count,shots:[{id:'seat',start:{seconds:0,sample:0},end:{seconds:6,sample:timeline.audio.sample_count},cues:[],camera:[]}],cues:{}};
const production={beats:{cast:{worker:{kind:'person'}},rows:[{id:'lower-beat',shot:'seat',kind:'action',start:0,end:3,phraseIndex:0,actions:[{id:'lower',verb:'seat-transition',subjects:['worker'],materials:{'seat-contact':'wood'}}]},{id:'rise-beat',shot:'seat',kind:'action',start:3,end:6,phraseIndex:1,actions:[{id:'rise',verb:'seat-transition',subjects:['worker'],materials:{'seat-release':'cloth'}}]}]}};
const topicSource=await readFile(new URL('./fixtures/seat-demonstration-topic.js',import.meta.url),'utf8');
for(const renderer of [paper,tech]){
 const s=await renderer.open({width:900,height:600,locale:'en-IN'});
 try{
   const installed=await s.install({timeline,plan,topicSource,narrationData:{production},captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
   assert.equal(installed.beatCoverage.rows.length,2);
   assert.deepEqual(installed.constructionActions.map(a=>a.verb),['seat-transition','seat-transition']);
   assert.equal(installed.sceneSoundEvents.length,2);
   assert.ok(installed.constructionActions.every(a=>a.metrics.maxFootDrift<.01));
   const frames=[],out=process.argv[2]?join(process.argv[2],renderer.name):null;
   if(out)await mkdir(out,{recursive:true});
   for(let i=0;i<144;i++){
     const state=await s.seek(i/24);
     const [cx,cy,z]=state.camera;
     assert.ok(z>=1&&z<=1.18+1e-8);
     for(const x of [300,600])assert.ok(.5+(x/900-.5-cx)*z>=.04-1e-6&&.5+(x/900-.5-cx)*z<=.96+1e-6);
     for(const y of [70,540])assert.ok(.5+(y/600-.5-cy)*z>=.04-1e-6&&.5+(y/600-.5-cy)*z<=.96+1e-6);
     const frame=await s.capture({format:'png',scale:1});
     if([0,36,72,108,143].includes(i))frames.push(frame);
     if(out)await writeFile(join(out,'frame-'+String(i).padStart(4,'0')+'.png'),frame);
   }
   assert.notDeepEqual(frames[0],frames[1]);assert.notDeepEqual(frames[2],frames[4]);
   await s.seek(0);assert.deepEqual(await s.capture({format:'png',scale:1}),frames[0]);
   if(out)await writeFile(join(out,'native-evidence.json'),JSON.stringify({scope:'native-render-test-only',duration:installed.duration,shots:installed.shots,beatCoverage:installed.beatCoverage,constructionActions:installed.constructionActions,sceneSoundEvents:installed.sceneSoundEvents,frames:144,fps:24},null,2)+'\n');
   console.log(renderer.name+' rendered 144 seated transition frames.');
 }finally{await s.close();}
}
