// Numerical regression only; no finished assets.
import assert from 'node:assert/strict';
import {compileSceneActions} from '../lib/scene-actions.mjs';
import {createSceneWorld} from '../lib/scene-world.mjs';
const clock={duration:8,cue:id=>({start:1,join:3,finish:6})[id],shot:()=>({start:3,end:8})};
const scene={version:1,entities:[
 {id:'unit',asset:'unit',pose:[0,0,0,1],anchors:{p:[0,0]},properties:{value:{kind:'number',value:0},active:{kind:'boolean',value:false},mode:{kind:'enum',value:'idle'}}},
 {id:'support',asset:'support',pose:[20,0,0,1],anchors:{p:[0,0]}}
],actions:[
 {id:'next',start:{cue:'join'},end:{cue:'finish'},after:['first'],effects:[{entity:'unit',pose:[20,0,0,1],properties:{mode:'done'}}]},
 {id:'first',start:{cue:'start'},end:{cue:'join'},effects:[{entity:'unit',pose:[10,0,0,1],properties:{active:true},easing:'linear'}]},
 {id:'parallel',start:2,end:4,effects:[{entity:'unit',properties:{value:8},easing:'linear'}]}
],contacts:[{id:'rest',a:['unit','p'],b:['support','p'],from:{action:'next',edge:'end'},to:{shot:'last',edge:'end'},tolerance:0}],
events:[{id:'end',at:{action:'next',edge:'end'},action:'contact',material:'authored',entity:'unit',anchor:'p'}]};
const compiled=compileSceneActions(scene,clock),world=createSceneWorld(compiled.spec,clock);
assert.deepEqual(compiled.actions.map(x=>x.id),['first','parallel','next']);
assert.deepEqual(world.at(.5).pose('unit'),[0,0,0,1]);
assert.deepEqual(world.at(2).pose('unit'),[5,0,0,1]);
assert.deepEqual(world.at(3).pose('unit'),[10,0,0,1]);
assert.deepEqual(world.at(4.5).pose('unit'),[15,0,0,1]);
assert.deepEqual(world.at(8).pose('unit'),[20,0,0,1]);
const near=world.at(2.99).properties('unit');
assert.ok(Math.abs(near.value-3.96)<1e-9);
assert.equal(near.active,false);
assert.equal(near.mode,'idle');
assert.deepEqual(world.at(3).properties('unit'),{value:4,active:true,mode:'idle'});
assert.equal(world.at(5).properties('unit').mode,'idle');
assert.deepEqual(world.at(8).properties('unit'),{value:8,active:true,mode:'done'});
assert.deepEqual(world.at(2).pose('unit'),[5,0,0,1]);
assert.equal(world.audit().status,'passed');
assert.deepEqual(world.soundEvents(24000),[{id:'end',sample:144000,action:'contact',material:'authored',position:[20,0]}]);
const clone=v=>JSON.parse(JSON.stringify(v));
const idle=clone(scene);idle.actions[0].start=5;
const iw=createSceneWorld(compileSceneActions(idle,clock).spec,clock);
assert.deepEqual(iw.at(4.9).pose('unit'),[10,0,0,1]);
assert.deepEqual(iw.at(5.5).pose('unit'),[15,0,0,1]);
for(const [edit,pattern] of [
 [s=>{s.actions[0].start=2},/dependency/],
 [s=>{s.actions[0].after=['missing']},/dependency/],
 [s=>{s.actions[0].after=['next']},/dependency/],
 [s=>{s.actions[2].effects[0].pose=[0,0,0,1]},/overlapping/],
 [s=>{s.actions[2].effects[0].properties.value='invalid'},/property/],
 [s=>{s.actions[0].effects[0].entity='missing'},/entity/],
 [s=>{s.actions[0].end=9},/duration/],
 [s=>{s.actions[0].start={cue:'missing'}},/unresolved/],
 [s=>{s.events[0].at={action:'missing',edge:'end'}},/reference/],
 [s=>{s.actions[1].effects.push({entity:'unit',pose:[2,0,0,1]})},/overlapping/]
]){const v=clone(scene);edit(v);assert.throws(()=>compileSceneActions(v,clock),pattern);}
const bound=clone(scene);
bound.entities[0].bindings=[{from:{action:'next',edge:'end'},to:8,target:'support',own:'p',anchor:'p'}];
assert.deepEqual(createSceneWorld(compileSceneActions(bound,clock).spec,clock).at(7).pose('unit'),[20,0,0,1]);
const curved=clone(scene);
curved.actions[1].effects[0].waypoints=[{at:2,pose:[4,-6,15,1],easing:'linear'}];
const pathWorld=createSceneWorld(compileSceneActions(curved,clock).spec,clock);
assert.deepEqual(pathWorld.at(2).pose('unit'),[4,-6,15,1]);
assert.deepEqual(pathWorld.at(3).pose('unit'),[10,0,0,1]);
assert.deepEqual(pathWorld.at(1.5).pose('unit'),[2,-3,7.5,1]);
assert.equal(pathWorld.audit().status,'passed');
for(const at of [1,3,9]){const bad=clone(curved);bad.actions[1].effects[0].waypoints[0].at=at;assert.throws(()=>compileSceneActions(bad,clock),/waypoint|outside/);}
console.log('Action sequence, concurrent channels, idle holds, authored intermediate poses, dependency validation and scene-world integration passed.');

{
 const causal={version:1,entities:[
  {id:'input',asset:'input',pose:[0,0,0,1],properties:{value:{kind:'number',value:2}}},
  {id:'output',asset:'output',pose:[0,0,0,1],properties:{value:{kind:'number',value:5}}}
 ],actions:[{id:'drive',start:1,end:3,effects:[{entity:'input',properties:{value:6},responses:[{driver:'value',entity:'output',property:'value',factor:2,offset:1}]}]}]};
 const world=createSceneWorld(compileSceneActions(causal,{duration:4}).spec,{duration:4});
 for(const time of [0,1,1.2,2,2.9,3,4])assert.ok(Math.abs(world.at(time).properties('output').value-(2*world.at(time).properties('input').value+1))<1e-9);
 const bad=structuredClone(causal);bad.entities[1].properties.value.value=4;
 assert.throws(()=>compileSceneActions(bad,{duration:4}),/initial state mismatch/);
 const conflicting=structuredClone(causal);conflicting.actions[0].effects.push({entity:'output',properties:{value:9}});
 assert.throws(()=>compileSceneActions(conflicting,{duration:4}),/overlapping/);
 console.log('P02 synchronized affine causal state response passed.');
}
