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


// Actual native installation of only a later scene, not dummy scenes for the rest of the film.
import {isolatePrototypePlan} from '../lib/resolved-plan.mjs';
import {resolveBeats} from '../lib/beat-contract.mjs';
import {requireBeatExecution} from '../lib/production-contract.mjs';
const laterClock={audio:{sample_rate:1000,sample_count:4000},records:[
 {kind:'phrase',start:0,end:2000,label:'Earlier narration',source:'manual'},
 {kind:'phrase',start:2000,end:4000,label:'Later narration',source:'manual'}]};
const fullPlan={schema:'video-creator.render-plan',version:1,duration:4,sample_rate:1000,sample_count:4000,
 shots:[{id:'earlier',start:{sample:0,seconds:0},end:{sample:2000,seconds:2},cues:[],camera:[]},
 {id:'later',start:{sample:2000,seconds:2},end:{sample:4000,seconds:4},cues:[],camera:[]}],cues:{}};
const laterPlan=isolatePrototypePlan(fullPlan,'later',[2,4],30);
const beats=resolveBeats({schema:'video-creator.beats',version:1,
 cast:{unit:{kind:'object',module:'visual/cast/unit.js',export:'unit',sha256:'a'.repeat(64)}},
 beats:[{id:'hold',shot:'later',span:{phrase_index:1},kind:'hold',claims:[],hold:{type:'explanation',subjects:['unit']}}]},
 laterClock,laterPlan.shots,{start:2000,end:4000});
for(const [backend,name,art] of [[paper,'paperTopic','paperShotArt'],[tech,'techTopic','techShotArt']]){
 const session=await backend.open({width:540,height:960,locale:'en-IN'});
 try{
  const topicSource='globalThis.'+name+'={presentation:{mode:"full-bleed"},shots:[{id:"later",scene:"world"}],symbols(){return globalThis.'+art+'.sym("unit-art","0 0 100 100",\'<rect width="100" height="100" fill="#426782"/>\');},build(ctx){ctx.beats.compile({cast:{unit:{kind:"object"}}});return {scenes:{world:{objects:[ctx.P("unit","unit-art",50,42,30,2,{flat:true})]}}};}};';
  const installed=await session.install({timeline:laterClock,plan:laterPlan,topicSource,narrationData:{production:{beats}},
    captions:{schema:'video-creator.captions',version:1,visible:true,locale:'en-IN',max_lines:2,cues:[{id:'late',start:2,end:4,text:'Later narration'}]}});
  requireBeatExecution({beats},installed);
  assert.equal(installed.duration,4);
  assert.deepEqual(installed.shots.map(s=>[s.id,s.start,s.end]),[['later',2,4]]);
  const state=await session.seek(3);
  assert.equal(state.shot,'later');assert.equal(state.captionId,1);
  const png=await session.capture({format:'png',scale:.5});assert.ok(png.length>100);
  assert.equal((await session.inspect(3)).shot,'later');
 }finally{await session.close();}
}
console.log('O04 real Paper and Tech isolated later-shot install and capture passed');

// O06: actual browser drawing from the same original geometry and solved rig.
for(const [backend,name] of [[paper,'paperTopic'],[tech,'techTopic']]){
 const session=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const topicSource='globalThis.'+name+"={presentation:{mode:'full-bleed'},shots:[{id:'one',scene:'geometry'}],build(ctx){\n   const craft=ctx.scene.craft(),A=globalThis.paperKit.art,rig=A.characterRig({height:160});\n   const faces=craft.profileSolid({id:'part',profile:[[-1,-1],[1,-1],[1,1],[-1,1]],stations:[{y:0},{y:2,scale:.65}],color:'#8b9eaa'});\n   const projection=ctx.scene.projection({width:900,height:600,eye:[4,4,-6],target:[0,1,0]});\n   function draw(t){\n    const move=craft.rigidPlacement({axis:[0,1,0],angle:15+t*35});\n    const result=craft.projectedSet({projection,faces:move.surfaces(faces)});\n    const pose=rig.evaluate({pelvis:{offset:[200,300]},'right-upper-arm':{angle:-15},'right-forearm':{angle:20+t*35}});\n    const limb=A.rigLimb(pose,{side:'right',limb:'arm',widths:[18,14,9],fill:'#a9774e',stroke:'#583f2c',strokeWidth:2});\n    return '<rect width=\"900\" height=\"600\" fill=\"#e3ddd2\"/>'+result.svg+limb.svg;\n   }\n   const obj=ctx.dynamic?ctx.dynamic('geometry-art','0 0 900 600',draw,50,50,100,2,{flat:true}):\n      ctx.performancePlate('geometry-art','0 0 900 600',{at:t=>({t}),draw});\n   return {scenes:{geometry:{objects:[obj]}}};\n  }};";
  await session.install({timeline,plan,topicSource,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  await session.seek(.2);const first=await session.capture({format:'png',scale:.5});
  await session.seek(1.4);const second=await session.capture({format:'png',scale:.5});
  await session.seek(.2);const repeat=await session.capture({format:'png',scale:.5});
  assert.ok(first.length>100&&second.length>100);
  assert.notDeepEqual(first,second);
  assert.deepEqual(first,repeat);
 }finally{await session.close();}
}
console.log('O06 real Paper and Tech original geometry and rig contour capture passed');
