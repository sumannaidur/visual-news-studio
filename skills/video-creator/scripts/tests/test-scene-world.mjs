// No models or browser: verify executable state and native adapter interface, not artwork quality.
import assert from 'node:assert/strict';
import {createSceneWorld} from '../lib/scene-world.mjs';
import {paperSceneBuild} from '../styles/paper-explainer/scene-adapter.mjs';
const clock={duration:4,cue:id=>({pickup:1,place:3})[id],shot:id=>({start:0,end:4}),turns:[{speaker:'potter',start:1,end:2}]};
const spec={version:1,entities:[
 {id:'bench',asset:'bench',anchors:{top:[0,0]},keys:[[0,[100,200,0,1]]]},
 {id:'shelf',asset:'shelf',anchors:{top:[0,0]},keys:[[0,[300,150,0,1]]]},
 {id:'hand',asset:'actor',speaker:'potter',anchors:{grip:[0,0]},keys:[[0,[100,170,0,1]],[{cue:'pickup'},[100,170,0,1]],[{cue:'place'},[300,120,0,1]],[4,[350,120,0,1]]]},
 {id:'pot',asset:'pot',depth:2,anchors:{bottom:[0,30],grip:[0,0]},keys:[[0,[100,170,0,1]],[{cue:'pickup'},[100,170,0,1]],[{cue:'place'},[300,120,0,1]]],
  bindings:[{from:0,to:{cue:'pickup'},target:'bench',own:'bottom',anchor:'top'},{from:{cue:'pickup'},to:{cue:'place'},target:'hand',own:'grip',anchor:'grip'},{from:{cue:'place'},to:4,target:'shelf',own:'bottom',anchor:'top'}]}
],contacts:[{id:'hold',a:['pot','grip'],b:['hand','grip'],from:1,to:3,tolerance:.001},{id:'rest',a:['pot','bottom'],b:['shelf','top'],from:3,to:4,tolerance:.001}],
events:[{id:'place',at:{cue:'place'},action:'set down',material:'clay on wood',entity:'pot',anchor:'bottom'}]};
const w=createSceneWorld(spec,clock);
assert.deepEqual(w.at(0).anchor('pot','bottom'),[100,200]);
assert.deepEqual(w.at(2).pose('pot'),[200,145,0,1]);
assert.deepEqual(w.at(3.5).anchor('pot','bottom'),[300,150]);
assert.equal(w.at(1.5).speaking('potter'),true);
assert.equal(w.at(2.5).speaking('potter'),false);
assert.deepEqual(w.at(2).pose('pot'),w.at(2).pose('pot'));
assert.equal(w.audit(30).status,'passed');
assert.deepEqual(w.soundEvents(24000),[{id:'place',sample:72000,action:'set down',material:'clay on wood',position:[300,150]}]);
const bad=structuredClone(spec);bad.entities[1].keys[0][1][0]+=20;
assert.throws(()=>createSceneWorld(bad,clock),/attachment jump/);
const contact=structuredClone(spec);contact.contacts[0].b=['shelf','top'];
assert.equal(createSceneWorld(contact,clock).audit().status,'failed');
const cycle=structuredClone(spec);cycle.entities[0].bindings=[{from:0,to:4,target:'pot',own:'top',anchor:'bottom'}];
assert.throws(()=>createSceneWorld(cycle,clock),/cycle/);
const missing=structuredClone(spec);missing.entities[3].bindings[0].anchor='missing';
assert.throws(()=>createSceneWorld(missing,clock),/unknown attachment anchor/);
globalThis.paperKit={motion:()=>({planCamera:(_id,views)=>[[0,views[0]??[0,0,1],'linear']]})};
const ctx={stage:{ratio:.6},plan:{shots:[{id:'demo',start:{seconds:0},end:{seconds:4}}]},dynamic:(id,viewBox,draw,x,y,width,layer,extra)=>({id,viewBox,draw,x,y,width,layer,...extra})};
const cfg={shots:{demo:{entities:['bench','shelf','hand','pot'],camera:[]}},background:()=>'<rect width="720" height="1200" fill="#f4e8ce"/>',drawers:Object.fromEntries(['bench','shelf','actor','pot'].map(k=>[k,()=>'<path d="M0 0L1 0L1 1Z"/>']))};
const o=paperSceneBuild(ctx,w,cfg).scenes['world-demo'].objects[0];
assert.equal(o.plate,'exact');
assert.match(o.draw(2),/translate\(200 145\)/);
assert.equal(o.draw(2),o.draw(2));
console.log('Scene state, handover, contacts, speech windows, Foley timing and Paper adapter passed (structural only).');

 // Reusable state tracks; no scene artwork or topic-specific outputs.
 const s={version:1,entities:[{id:'a',asset:'unit',keys:[[0,[0,0,0,1]]],properties:{
  amount:{kind:'number',keys:[[0,0],[1,10,'linear'],[3,30,'hold']]},
  enabled:{kind:'boolean',keys:[[0,false],[1,true],[3,false]]},
  mode:{kind:'enum',keys:[[0,'idle'],[2,'active']]}
 }}]};
 const sw=createSceneWorld(s,{duration:4});
 assert.deepEqual(sw.at(.5).properties('a'),{amount:5,enabled:false,mode:'idle'});
 assert.deepEqual(sw.at(1).properties('a'),{amount:10,enabled:true,mode:'idle'});
 assert.deepEqual(sw.at(2.9).properties('a'),{amount:10,enabled:true,mode:'active'});
 assert.deepEqual(sw.at(3).properties('a'),{amount:30,enabled:false,mode:'active'});
 assert.deepEqual(sw.at(4).entities()[0].properties,sw.at(3).properties('a'));
 const mutated=sw.at(1).properties('a');mutated.amount=999;
 assert.equal(sw.at(1).properties('a').amount,10);
 assert.deepEqual(sw.at(.5).properties('a'),{amount:5,enabled:false,mode:'idle'});
 assert.throws(()=>sw.at(0).properties('missing'),/unknown entity/);
 for(const channel of [{kind:'boolean',keys:[[0,false],[1,true,'linear']]},{kind:'number',keys:[[0,'bad']]},{kind:'enum',keys:[[1,'idle']]},{kind:'number',keys:[[0,0],[0,1]]}]){
  const bad=structuredClone(s);bad.entities[0].properties.amount=channel;
  assert.throws(()=>createSceneWorld(bad,{duration:4}),/state/);
 }
 const reciprocal={version:1,entities:[
  {id:'a',asset:'unit',anchors:{p:[0,0]},keys:[[0,[0,0,0,1]]],bindings:[{from:0,to:2,target:'b',own:'p',anchor:'p'}]},
  {id:'b',asset:'unit',anchors:{p:[0,0]},keys:[[0,[0,0,0,1]]],bindings:[{from:2,to:4,target:'a',own:'p',anchor:'p'}]}
 ]};
 const rw=createSceneWorld(reciprocal,{duration:4});
 for(const t of [0,1,2,3,4])assert.deepEqual(rw.at(t).pose('a'),rw.at(t).pose('b'));
 const overlap=structuredClone(reciprocal);overlap.entities[1].bindings[0].from=1;
 assert.throws(()=>createSceneWorld(overlap,{duration:4}),/cycle/);
 const jump=structuredClone(reciprocal);jump.entities[0].keys.push([2,[20,0,0,1],'hold']);
 assert.throws(()=>createSceneWorld(jump,{duration:4}),/attachment jump/);
 const narrow={version:1,entities:[
  {id:'a',asset:'unit',anchors:{p:[0,0]},keys:[[0,[0,0,0,1]],[.499,[5,0,0,1],'hold'],[.5,[0,0,0,1],'hold']]},
  {id:'b',asset:'unit',anchors:{p:[0,0]},keys:[[0,[0,0,0,1]]]}
 ],contacts:[{id:'test',a:['a','p'],b:['b','p'],from:0,to:1,tolerance:.01}]};
 assert.equal(createSceneWorld(narrow,{duration:1}).audit(1).status,'failed');
 const two={...ctx,plan:{shots:[{id:'first',start:{seconds:0},end:{seconds:2}},{id:'second',start:{seconds:2},end:{seconds:4}}]}};
 const adapted=paperSceneBuild(two,sw,{shots:{first:{entities:['a']},second:{entities:['a']}},background:()=>'<rect/>',drawers:{unit:({entity})=>'<g data-value="'+entity.properties.amount+'"/>'}});
 assert.match(adapted.scenes['world-first'].objects[0].draw(1.9),/data-value="10"/);
 assert.match(adapted.scenes['world-second'].objects[0].draw(2.1),/data-value="10"/);
 assert.match(adapted.scenes['world-second'].objects[0].draw(3.1),/data-value="30"/);
 console.log('Persistent state channels, time-local handovers and exact-key contact sampling passed.');

// P01.1: persistent nested authored geometry, independent of seek order and camera.
{
 const hierarchy={version:1,entities:[
  {id:'detail',asset:'detail',parent:'assembly',anchors:{tip:[1,0]},keys:[[0,[2,0,15,.5]]]},
  {id:'assembly',asset:'assembly',parent:'carrier',keys:[[0,[3,0,0,1]]]},
  {id:'carrier',asset:'carrier',keys:[[0,[10,20,90,2]],[2,[20,20,90,2],'linear']]}
 ]};
 const hw=createSceneWorld(hierarchy,{duration:2});
 const near=(a,b)=>a.forEach((v,i)=>assert.ok(Math.abs(v-b[i])<1e-8));
 near(hw.at(1).pose('detail'),[15,30,105,1]);
 near(hw.at(1).anchor('detail','tip'),[15+Math.cos(105*Math.PI/180),30+Math.sin(105*Math.PI/180)]);
 near(hw.at(2).pose('detail'),[20,30,105,1]);
 near(hw.at(0).pose('detail'),[10,30,105,1]);
 near(hw.at(1).entities().find(e=>e.id==='detail').pose,[15,30,105,1]);
 const missing=structuredClone(hierarchy);missing.entities[0].parent='unknown';
 assert.throws(()=>createSceneWorld(missing,{duration:2}),/unknown parent/);
 const cycle=structuredClone(hierarchy);cycle.entities[2].parent='detail';
 assert.throws(()=>createSceneWorld(cycle,{duration:2}),/parent dependency cycle/);
 const conflict=structuredClone(hierarchy);conflict.entities[0].bindings=[{from:0,to:2,target:'carrier',own:'tip',anchor:'tip'}];
 assert.throws(()=>createSceneWorld(conflict,{duration:2}),/parented entities cannot/);
 console.log('P01.1 nested scene hierarchy and invalid dependency rejection passed.');
}

// P01.6 rigid attachment preserves target-relative orientation and uniform scale.
{
 const rs={version:1,entities:[
  {id:'arm',asset:'arm',anchors:{tip:[1,0]},keys:[[0,[0,0,0,1]],[2,[0,0,90,2],'linear']]},
  {id:'tool',asset:'tool',anchors:{grip:[0,0]},keys:[[0,[1,0,15,.5]]],bindings:[{from:0,to:2,target:'arm',own:'grip',anchor:'tip',rigid:true}]}
 ]};
 const rw=createSceneWorld(rs,{duration:2});
 assert.ok(Math.abs(rw.at(2).pose('tool')[0])<1e-8);
 assert.ok(Math.abs(rw.at(2).pose('tool')[1]-2)<1e-8);
 assert.deepEqual(rw.at(2).pose('tool').slice(2),[105,1]);
 assert.deepEqual(rw.at(1).anchor('tool','grip'),rw.at(1).anchor('arm','tip'));
 assert.deepEqual(rw.at(0).pose('tool'),[1,0,15,.5]);
}
// P01.7 same world and artwork on the Tech performance plate interface.
{
 const tech={plan:ctx.plan,aspect:.6,performancePlate:(id,viewBox,performance)=>({id,viewBox,performance})};
 const cameraKeys=[[0,[0,0,1],'linear'],[4,[0,0,1],'linear']];
 const config={...cfg,shots:{demo:{...cfg.shots.demo,cameraKeys}}};
 const p=paperSceneBuild(ctx,w,config),q=paperSceneBuild(tech,w,config);
 assert.deepEqual(p.cameras,q.cameras);
 assert.equal(q.scenes['world-demo'].objects[0].performance.draw(2),p.scenes['world-demo'].objects[0].draw(2));
 assert.deepEqual(q.scenes['world-demo'].objects[0].performance.at(2).pose('pot'),w.at(2).pose('pot'));
 assert.throws(()=>paperSceneBuild(tech,w,{...config,shots:{demo:{...config.shots.demo,cameraKeys:[[1,[0,0,1],'linear']]}}}),/shot start/);
 console.log('P01.6–P01.7 rigid attachment and shared native plate adapter passed.');
}

{
 const required={...cfg,requiredSubjects:{demo:['pot']}};
 const scene=paperSceneBuild(ctx,w,required);
 assert.match(scene.scenes['world-demo'].objects[0].draw(2),/<path/);
 assert.throws(()=>paperSceneBuild(ctx,w,{...required,shots:{demo:{entities:['bench']}}}),/required beat subject absent/);
 const placeholder=paperSceneBuild(ctx,w,{...required,drawers:{...cfg.drawers,pot:()=>'<g><!-- <path/> --></g>'}});
 assert.throws(()=>placeholder.scenes['world-demo'].objects[0].draw(2),/no drawable SVG/);
 console.log('P02 shared world adapter checks required subject draw markup.');
}

{
 const family={entities:['bench','pot'],background:()=>'<rect fill="#123456" width="720" height="1200"/>'};
 const config={...cfg,families:{workshop:family},shots:{demo:{family:'workshop',camera:[]}}};
 const built=paperSceneBuild(ctx,w,config);
 assert.match(built.scenes['world-demo'].objects[0].draw(2),/#123456/);
 assert.throws(()=>paperSceneBuild(ctx,w,{...config,shots:{demo:{family:'absent'}}}),/unknown scene family/);
 assert.throws(()=>paperSceneBuild(ctx,w,{...config,shots:{demo:{family:'workshop',entities:['absent']}}}),/unknown entity absent in shot demo/);
 assert.throws(()=>paperSceneBuild(ctx,w,{...config,drawers:{bench:cfg.drawers.bench}}),/missing authored asset pot in shot demo/);
 const broken=paperSceneBuild(ctx,w,{...config,drawers:{...cfg.drawers,pot:()=>{throw Error('bad contour')}}});
 assert.throws(()=>broken.scenes['world-demo'].objects[0].draw(2),/shot demo entity pot asset pot at 2s: bad contour/);
 assert.throws(()=>paperSceneBuild(ctx,w,{...config,families:{workshop:{...family,cameraKeys:[]}}}),/invalid scene family/);
}
{
 const {assembleSources}=await import('../lib/assemble-sources.mjs');
 const {runInNewContext}=await import('node:vm');
 const hash='a'.repeat(64),manifest={schema:'video-creator.scene-source',version:1,assets:[
  {export:'combined',path:'combined',sha256:hash,dependsOn:['part']},
  {export:'part',path:'part',sha256:hash}
 ],topic:{path:'topic',sha256:hash}};
 const source={combined:'export function combined(){return part()+1}',part:'export function part(){return 4}',topic:'globalThis.answer=vcSceneAssets.combined();'};
 const read=s=>source[s.path],result=assembleSources(manifest,read),scope={};
 runInNewContext(result.output,scope);
 assert.equal(scope.answer,5);
 assert.equal(result.output,assembleSources(manifest,read).output);
 const cycle=structuredClone(manifest);cycle.assets[1].dependsOn=['combined'];
 assert.throws(()=>assembleSources(cycle,read),/dependency cycle/);
 const missing=structuredClone(manifest);missing.assets[0].dependsOn=['absent'];
 assert.throws(()=>assembleSources(missing,read),/invalid factory dependencies/);
}

 // P05: painter order follows authored depth, without changing physical pose
 // or contact state, and both native world adapters consume the same order.
{
 const {compileSceneActions}=await import('../lib/scene-actions.mjs');
 const spec={version:1,entities:[
  {id:'moving',asset:'moving',pose:[360,600,0,1],depth:-1,depthKeys:[[0,-1],[{cue:'pickup'},1,'linear'],[3,-1,'hold']]},
  {id:'fixed',asset:'fixed',pose:[360,600,0,1],depth:0}
 ],actions:[]};
 const clock={duration:4,cue:id=>id==='pickup'?1:NaN};
 const world=createSceneWorld(compileSceneActions(spec,clock).spec,clock);
 const order=t=>world.at(t).entities().map(e=>e.id);
 assert.deepEqual(order(0),['moving','fixed']);
 assert.deepEqual(order(.5),['moving','fixed']); // stable equal-depth tie
 assert.deepEqual(order(1),['fixed','moving']);
 assert.deepEqual(order(2.99),['fixed','moving']);
 assert.deepEqual(order(3),['moving','fixed']);
 assert.deepEqual(order(1),['fixed','moving']); // reverse seek
 assert.deepEqual(world.at(1).pose('moving'),world.at(0).pose('moving'));
 assert.equal(world.at(.75).entities().find(e=>e.id==='moving').depth,.5);
 const config={width:720,shots:{demo:{entities:['moving','fixed'],camera:[]}},background:()=>'<rect fill="#ffffff"/>',
   drawers:{moving:()=>'<rect fill="#aa0000"/>',fixed:()=>'<rect fill="#0000aa"/>'}};
 const paper=paperSceneBuild(ctx,world,config).scenes['world-demo'].objects[0].draw;
 const techCtx={aspect:.6,plan:ctx.plan,performancePlate:(id,viewBox,performance)=>({id,viewBox,performance})};
 const tech=paperSceneBuild(techCtx,world,config).scenes['world-demo'].objects[0].performance.draw;
 for(const draw of [paper,tech]){
  assert.ok(draw(0).indexOf('#aa0000')<draw(0).indexOf('#0000aa'));
  assert.ok(draw(1).indexOf('#0000aa')<draw(1).indexOf('#aa0000'));
  assert.equal(draw(0),draw(3));
 }
 for(const keys of [[],[[1,0]],[[0,-1],[0,1]],[[0,-1],[1,Infinity]],[[0,-1],[1,1,'bounce']]]){
  const bad=structuredClone(spec);bad.entities[0].depthKeys=keys;
  assert.throws(()=>createSceneWorld(compileSceneActions(bad,clock).spec,clock),/state/);
 }
 const bad=structuredClone(spec);bad.entities[0].depth=5;
 assert.throws(()=>createSceneWorld(compileSceneActions(bad,clock).spec,clock),/initial depth/);
 console.log('P05 authored depth crossover, legacy static depth, reverse seeks and shared native draw order passed');
}
