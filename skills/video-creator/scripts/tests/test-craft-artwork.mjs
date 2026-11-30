// Source/geometry regression for original component and layout functions. No pixel approval.
import assert from 'node:assert/strict';
import {craftArtwork} from '../../references/visual-library/craft-artwork.mjs';
import {craftSet} from '../../references/visual-library/craft-set.mjs';
import {createSceneWorld} from '../lib/scene-world.mjs';
import {paperSceneBuild} from '../../references/visual-library/paper-scene.mjs';
for(const kind of ['jar','bench','shelf','wheel','kiln','kettle','cup','stove','sack','workshop','tea-stall']){
 const a=craftArtwork(kind,{id:'sample'});
 assert.ok(a.body.length>100&&!/NaN|Infinity|undefined/.test(a.body));
 assert.deepEqual(a,craftArtwork(kind,{id:'sample'}));
 assert.ok(Object.values(a.anchors).every(p=>p.length===2&&p.every(Number.isFinite)));
}
assert.notEqual(craftArtwork('jar',{variant:'round'}).body,craftArtwork('jar',{variant:'tall'}).body);
assert.notEqual(craftArtwork('wheel',{phase:0}).body,craftArtwork('wheel',{phase:.12}).body);
assert.throws(()=>craftArtwork('unknown'),/unknown component/);
assert.throws(()=>craftArtwork('jar',{id:'"bad'}),/namespace/);
globalThis.paperKit={motion:()=>({planCamera:()=>[[0,[0,0,1],'linear']]})};
for(const kind of ['workshop','tea-stall']){
 const set=craftSet(craftArtwork,{kind});
 const w=createSceneWorld(set.worldSpec(4),{duration:4});
 const audit=w.audit(30);
 assert.equal(audit.status,'passed');
 assert.ok(audit.contacts.length>=5);
 const ctx={stage:{ratio:720/1160},plan:{shots:[{id:'wide',start:{seconds:0},end:{seconds:4},camera:[]}]},dynamic:(id,viewBox,draw,x,y,width,layer,extra)=>({id,viewBox,draw,x,y,width,layer,...extra})};
 const built=paperSceneBuild(ctx,w,{background:set.background,drawers:set.drawers,shots:{wide:{entities:set.entities.map(e=>e.id)}}});
 const svg=built.scenes['world-wide'].objects[0].draw(2);
 assert.ok(svg.length<65536&&!/NaN|Infinity|undefined/.test(svg));
 const ids=[...svg.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(ids.length,new Set(ids).size);
 for(const m of svg.matchAll(/url\(#([^)]+)\)/g))assert.ok(ids.includes(m[1]));
 assert.equal(svg,built.scenes['world-wide'].objects[0].draw(2));
 console.log(kind+': '+set.entities.length+' assets, '+audit.contacts.length+' support relationships, '+svg.length+' SVG characters');
}
console.log('Craft artwork and two set compositions passed source/anchor assertions. No native pixel review.');
