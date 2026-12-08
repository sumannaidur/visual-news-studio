import assert from 'node:assert/strict';
import {backend as paper} from '../styles/paper-explainer/backend.mjs';
import {backend as tech} from '../styles/tech-explainer/backend.mjs';
import {loadSceneRuntime} from '../styles/shared/scene-runtime.mjs';
const runtime=await loadSceneRuntime();
assert.equal(runtime.metadata.sources.length,6);
const timeline={audio:{sample_rate:1000,sample_count:2000},records:[{kind:'phrase',start:0,end:2000,label:'test',source:'manual'}]};
const plan={schema:'video-creator.render-plan',version:1,duration:2,sample_rate:1000,sample_count:2000,shots:[{id:'one',start:{seconds:0,sample:0},end:{seconds:2,sample:2000},cues:[],camera:[]}],cues:{}};
for(const [backend,name] of [[paper,'paperTopic'],[tech,'techTopic']]){
 const session=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const topicSource=`globalThis.${name}={presentation:{mode:'full-bleed'},stageLayout:'final',shots:[{id:'one',scene:'world-one'}],build(ctx){
    const result=ctx.scene.actions({version:1,entities:[{id:'unit',asset:'unit',pose:[100,100,0,1],speaker:'speaker'}],actions:[{id:'move',start:0,end:2,effects:[{entity:'unit',pose:[200,100,0,1]}]}]});
    const world=ctx.scene.world(result.spec);
    if(world.at(1).pose('unit')[0]!==150||!world.at(1).speaking('speaker')||ctx.narration.phrases[0].end!==2)throw Error('native clock mismatch');
    if(ctx.sceneBuild)return ctx.sceneBuild(world,{width:900,shots:{one:{entities:['unit']}},background:()=>'<rect width="900" height="600" fill="#dce1d4"/>',drawers:{unit:()=>'<circle r="20" fill="#314942"/>'}});
    return {scenes:{'world-one':{objects:[ctx.P('unit',null,50,50,40,2,{label:'Test',labelStyle:'plain'})]}}};
  }};`;
  const out=await session.install({timeline,plan,topicSource,narrationData:{turns:[{speaker:'speaker',start:0,end:2000}],tracks:[]},captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  assert.equal(out.sceneRuntime.sources.length,6);
  await session.seek(1);
  console.log(backend.name+' native scene context passed');
 }finally{await session.close();}
}

for(const [backend,name] of [[paper,'paperTopic'],[tech,'techTopic']]){
 const session=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const topicSource=`globalThis.${name}={presentation:{mode:'full-bleed'},stageLayout:'final',shots:[{id:'one',scene:'world-one'}],build(ctx){
   const b=ctx.author({width:900});
   try{b.subject('invalid',{position:[1,2],draw:()=>'<circle r="1"/>'});throw Error('missing position rejection');}catch(e){if(!e.message.includes('named position'))throw e;}
   return b.subject('unit',{position:{x:450,y:300},properties:{active:true},draw:()=>'<circle r="50" fill="#314942"/>'})
    .environment(()=>'<rect width="900" height="600" fill="#dce1d4"/>')
    .view('one',{subjects:['unit']}).build();
  }};`;
  await session.install({timeline,plan,topicSource,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  await session.seek(1);
  const png=await session.capture({format:'png',scale:1});
  assert.ok(png.length>100);
  console.log(backend.name+' R02 named subject and view native capture passed');
 }finally{await session.close();}
}
