import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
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
    const result=ctx.scene.actions({version:1,entities:[{id:'unit',asset:'unit',pose:[100,100,0,1],speaker:'speaker'},{id:'front-back',asset:'moving',pose:[450,300,0,1],depthKeys:[[0,-1],[2,1,'linear']]},{id:'fixed',asset:'fixed',pose:[450,300,0,1],depth:0}],actions:[{id:'move',start:0,end:2,effects:[{entity:'unit',pose:[200,100,0,1]}]}]});
    const world=ctx.scene.world(result.spec);
    if(world.at(1).pose('unit')[0]!==150||!world.at(1).speaking('speaker')||ctx.narration.phrases[0].end!==2)throw Error('native clock mismatch');
    if(ctx.sceneBuild)return ctx.sceneBuild(world,{width:900,shots:{one:{entities:['unit','front-back','fixed']}},background:()=>'<rect width="900" height="600" fill="#dce1d4"/>',drawers:{unit:()=>'<circle r="20" fill="#314942"/>',moving:()=>'<rect x="-80" y="-80" width="160" height="160" fill="#ee2211"/>',fixed:()=>'<rect x="-60" y="-60" width="120" height="120" fill="#1122ee"/>'}});
    return {scenes:{'world-one':{objects:[ctx.P('unit',null,50,50,40,2,{label:'Test',labelStyle:'plain'})]}}};
  }};`;
  const out=await session.install({timeline,plan,topicSource,narrationData:{turns:[{speaker:'speaker',start:0,end:2000}],tracks:[]},captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  assert.equal(out.sceneRuntime.sources.length,6);
  // Real rendered PNG, not just an SVG string or a state declaration.
  async function centerPixel(t){
    await session.seek(t);
    const png=await session.capture({format:'png',scale:1});
    const decoded=spawnSync('ffmpeg',['-v','error','-f','image2pipe','-i','pipe:0','-frames:v','1','-vf','format=rgb24,crop=1:1:450:300','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png});
    assert.equal(decoded.status,0,String(decoded.stderr??decoded.error));
    assert.equal(decoded.stdout.length,3);
    return [...decoded.stdout];
  }
  const behind=await centerPixel(.25),front=await centerPixel(1.75);
  assert.ok(behind[2]>behind[0]+80,backend.name+' moving subject must be behind: '+behind);
  assert.ok(front[0]>front[2]+80,backend.name+' moving subject must be in front: '+front);
  assert.deepEqual(await centerPixel(.25),behind);
  console.log(backend.name+' native scene context and actual rendered depth crossover passed');
 }finally{await session.close();}
}
