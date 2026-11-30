// No models or browser: verify executable state and native adapter interface, not artwork quality.
import assert from 'node:assert/strict';
import {createSceneWorld} from '../lib/scene-world.mjs';
import {paperSceneBuild} from '../../references/visual-library/paper-scene.mjs';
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
