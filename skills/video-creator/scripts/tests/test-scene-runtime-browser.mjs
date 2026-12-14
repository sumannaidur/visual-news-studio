import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {backend as paper} from '../styles/paper-explainer/backend.mjs';
import {backend as tech} from '../styles/tech-explainer/backend.mjs';
import {loadSceneRuntime} from '../styles/shared/scene-runtime.mjs';
const runtime=await loadSceneRuntime();
assert.equal(runtime.metadata.sources.length,6);
const timeline={audio:{sample_rate:1000,sample_count:2000},records:[{kind:'phrase',start:0,end:2000,label:'test',source:'manual'}]};
const plan={schema:'video-creator.render-plan',version:1,duration:2,sample_rate:1000,sample_count:2000,shots:[{id:'one',start:{seconds:0,sample:0},end:{seconds:2,sample:2000},cues:[],camera:[],art_direction:{treatment:'Editorial illustration',palette:{ground:'#36a864',road:'#ca8634',subject:'#7d349a',ink:'#363636'}}}],cues:{}};
for(const [backend,name] of [[paper,'paperTopic'],[tech,'techTopic']]){
 const session=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const topicSource=`globalThis.${name}={presentation:{mode:'full-bleed'},stageLayout:'final',shots:[{id:'one',scene:'world-one'}],build(ctx){
    const result=ctx.scene.actions({version:1,entities:[{id:'unit',asset:'unit',pose:[100,100,0,1],speaker:'speaker'},{id:'front-back',asset:'moving',pose:[450,300,0,1],depthKeys:[[0,-1],[2,1,'linear']]},{id:'fixed',asset:'fixed',pose:[450,300,0,1],depth:0}],actions:[{id:'move',start:0,end:2,effects:[{entity:'unit',pose:[200,100,0,1]}]}]});
    const world=ctx.scene.world(result.spec);
    const craft=ctx.scene.craft(),band=craft.profileBand({stations:[[0,40,100],[80,30,110],[180,45,100]]}),ribbon=craft.ribbonPath({stations:[{point:[220,70],left:12,right:12},{point:[360,70],left:18,right:18}]}),contour=craft.contourPath({knots:[[550,40],[650,40],[650,100],[550,100]]});
    const strokes=craft.surfaceStrokes({polygon:[[700,40],[820,40],[820,110],[700,110]],count:24,seed:2,length:[15,50]});
    const appearance=ctx.appearance('one');
    if(appearance.treatment!=='Editorial illustration'||appearance.color('ink')!=='#363636'||!Object.isFrozen(appearance.palette))throw Error('appearance did not preserve art direction');
    let refused=false;try{appearance.color('not-a-role')}catch{refused=true}if(!refused)throw Error('unknown palette role accepted');
    const art='<rect width="900" height="600" fill="#dce1d4"/><path d="'+band.path+'" '+appearance.paint('ground')+'/><path d="'+ribbon.path+'" '+appearance.paint('road')+'/><path d="'+contour+'" '+appearance.paint('subject')+'/><path d="'+strokes.path+'" '+appearance.paint('none',{stroke:'ink',width:1})+'/>';
    if(world.at(1).pose('unit')[0]!==150||!world.at(1).speaking('speaker')||ctx.narration.phrases[0].end!==2)throw Error('native clock mismatch');
    if(ctx.sceneBuild)return ctx.sceneBuild(world,{width:900,shots:{one:{entities:['unit','front-back','fixed']}},background:()=>art,drawers:{unit:()=>'<circle r="20" fill="#314942"/>',moving:()=>'<rect x="-80" y="-80" width="160" height="160" fill="#ee2211"/>',fixed:()=>'<rect x="-60" y="-60" width="120" height="120" fill="#1122ee"/>'}});
    return {scenes:{'world-one':{objects:[ctx.P('unit',null,50,50,40,2,{label:'Test',labelStyle:'plain'})]}}};
  }};`;
  const out=await session.install({timeline,plan,topicSource,narrationData:{turns:[{speaker:'speaker',start:0,end:2000}],tracks:[]},captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  assert.equal(out.sceneRuntime.sources.length,6);
  // Real rendered PNG, not just an SVG string or a state declaration.
  async function centerPixel(t,x=450,y=300){
    await session.seek(t);
    const png=await session.capture({format:'png',scale:1});
    const decoded=spawnSync('ffmpeg',['-v','error','-f','image2pipe','-i','pipe:0','-frames:v','1','-vf','format=rgb24,crop=1:1:'+x+':'+y,'-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png});
    assert.equal(decoded.status,0,String(decoded.stderr??decoded.error));
    assert.equal(decoded.stdout.length,3);
    return [...decoded.stdout];
  }
  const behind=await centerPixel(.25),front=await centerPixel(1.75);
  assert.ok(behind[2]>behind[0]+80,backend.name+' moving subject must be behind: '+behind);
  assert.ok(front[0]>front[2]+80,backend.name+' moving subject must be in front: '+front);
  assert.deepEqual(await centerPixel(.25),behind);
  const green=await centerPixel(.25,50,65),orange=await centerPixel(.25,290,70),purple=await centerPixel(.25,600,70);
  assert.ok(green[1]>green[0]+60&&green[1]>green[2]+40,backend.name+' authored profile band: '+green);
  assert.ok(orange[0]>orange[1]+40&&orange[1]>orange[2]+40,backend.name+' tapered ribbon: '+orange);
  assert.ok(purple[2]>purple[1]+60&&purple[0]>purple[1]+40,backend.name+' authored contour: '+purple);
  console.log(backend.name+' native scene context and actual rendered depth crossover passed');
 }finally{await session.close();}
}
