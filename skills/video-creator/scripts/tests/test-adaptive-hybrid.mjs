import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {validateGroups,groupAt} from '../styles/adaptive-hybrid/backend.mjs';
const h='a'.repeat(64), g=(style,id)=>({style,shots:[id],topic:'visual/'+id+'.js',sha256:h});
const doc={schema:'video-creator.hybrid',version:1,groups:[g('paper-explainer','one'),g('documentary','two'),g('tech-explainer','three')]};
const plan={style:'adaptive-hybrid',shots:doc.groups.map(g=>({id:g.shots[0],style:g.style}))};
const mutations=[d=>({...d,version:2}),d=>({...d,groups:[]}),d=>({...d,groups:[...d.groups,d.groups[0]]}),d=>({...d,groups:[g('adaptive-hybrid','one')]}),d=>({...d,groups:[{...d.groups[0],sha256:'x'}]}),d=>({...d,groups:[{...d.groups[0],shots:['one','one']}]}),d=>({...d,groups:[g('paper-explainer','one'),g('paper-explainer','two')]}),d=>({...d,groups:[{...d.groups[0],assets:{manifest:'x.json',sha256:h}}]}),d=>({...d,groups:[...d.groups].reverse()}),d=>({...d,groups:d.groups.slice(0,2)}),d=>({...d,groups:[g('flat-science','one'),...d.groups.slice(1)]})];

assert.equal(validateGroups(doc,plan).length,3);
for(const mutate of mutations)assert.throws(()=>validateGroups(mutate(doc),plan),/Adaptive Hybrid/);
const groups=[{start:0},{start:2},{start:4}];
for(const [t,i] of [[0,0],[-.02,0],[1.999,0],[2,1],[4,2],[6,2]])assert.equal(groupAt(groups,t),i);
console.log('Adaptive Hybrid routing: 18/18 cases passed');


 // Fixture contract: persistent tokens, exact endpoint assignments and unmatched travellers.
 // This is authored geometry, not rendered-pixel or economic validation.
 const fixture=await readFile(new URL('./fixtures/parametric-scarcity-topic.js',import.meta.url),'utf8');
 const sandbox={techShotArt:{sym:(id,vb,markup)=>markup},techKit:{css:''}};
 vm.runInNewContext(fixture,sandbox);
 const tracks=new Map(),used=[];
 const topic=sandbox.techTopic;
 const scene=topic.build({safe:{left:6,right:94,top:7,bottom:90},P:(id,art,x,y,width,layer,extra)=>({id,art,x,y,width,layer,...extra}),
   plate:(id,art,layer,mode)=>({id,art,layer,mode}),motion:{key:(t,v,e)=>[t,v,e],track:(id,k)=>tracks.set(id,k)},
   cue:id=>{used.push(id);return 8.462916666666667;},shot:()=>({end:13.4})});
 const objects=scene.scenes['seat-scarcity'].objects;
 const seats=objects.filter(o=>/^seat-\d+$/.test(o.id)),tokens=objects.filter(o=>/^traveller-token-\d+$/.test(o.id));
 assert.equal(seats.length,4);assert.equal(tokens.length,6);assert.equal(tracks.size,6);
 assert.equal(used.join(','),'scarcity-start');
 for(const label of objects.filter(o=>o.label)){
   assert.ok(label.y>=17&&label.y<=78);
   assert.ok(label.x-label.width/2>=6&&label.x+label.width/2<=94);
 }
 for(const [i,t] of tokens.entries()){
   const keys=tracks.get(t.id),first=keys[0][1],last=keys.at(-1)[1];
   assert.ok(keys.every((k,j)=>!j||k[0]>keys[j-1][0]));
   assert.equal(first[4],1);assert.ok(keys.every(k=>k[1][4]===1));
   assert.ok(Math.abs(t.x+100*last[0]-(i<4?seats[i].x:t.x))<1e-8);
   assert.ok(Math.abs(t.y+100*last[1]-(i<4?seats[i].y:t.y))<1e-8);
 }
 console.log('Scarcity fixture: six persistent travellers, four assigned seats and two waiting');
