import assert from 'node:assert/strict';
import {validateGroups,groupAt,mergeSceneSoundEvents,verifyReinstall,boundaryViews,compileProjectWorld} from '../styles/adaptive-hybrid/backend.mjs';
const h='a'.repeat(64), g=(style,id)=>({style,shots:[id],topic:'visual/'+id+'.js',sha256:h});
const doc={schema:'video-creator.hybrid',version:1,groups:[g('paper-explainer','one'),g('documentary','two'),g('tech-explainer','three')]};
const plan={style:'adaptive-hybrid',shots:doc.groups.map(g=>({id:g.shots[0],style:g.style}))};
const mutations=[d=>({...d,version:2}),d=>({...d,groups:[]}),d=>({...d,groups:[...d.groups,d.groups[0]]}),d=>({...d,groups:[g('adaptive-hybrid','one')]}),d=>({...d,groups:[{...d.groups[0],sha256:'x'}]}),d=>({...d,groups:[{...d.groups[0],shots:['one','one']}]}),d=>({...d,groups:[g('paper-explainer','one'),g('paper-explainer','two')]}),d=>({...d,groups:[{...d.groups[0],assets:{manifest:'x.json',sha256:h}}]}),d=>({...d,groups:[...d.groups].reverse()}),d=>({...d,groups:d.groups.slice(0,2)}),d=>({...d,groups:[g('flat-science','one'),...d.groups.slice(1)]})];

assert.equal(validateGroups(doc,plan).length,3);
for(const mutate of mutations)assert.throws(()=>validateGroups(mutate(doc),plan),/Adaptive Hybrid/);
const groups=[{start:0},{start:2},{start:4}];
for(const [t,i] of [[0,0],[-.02,0],[1.999,0],[2,1],[4,2],[6,2]])assert.equal(groupAt(groups,t),i);
console.log('Adaptive Hybrid routing: 18/18 cases passed');

const clock={sample_rate:1000,sample_count:6000};
const intervals=[{start:0,end:2},{start:2,end:4},{start:4,end:6}];
const event=(id,sample)=>({id,sample,action:'contact',material:'wood',position:[12,34]});
const a=event('a',1000),b=event('b',2000),c=event('c',2000),d=event('d',4500);
const evidence=[{sceneSoundEvents:[c,a]},{sceneSoundEvents:[b]},{sceneSoundEvents:[d]}];
const merged=mergeSceneSoundEvents(evidence,intervals,clock);
assert.deepEqual(merged.map(e=>e.id),['a','b','c','d']);
assert.deepEqual(merged.map(e=>e.sample),[1000,2000,2000,4500]);
merged[0].position[0]=99;assert.equal(a.position[0],12);
assert.deepEqual(mergeSceneSoundEvents([{}, {}, {}],intervals,clock),[]);
const invalid=[
 [{sceneSoundEvents:[a]},{sceneSoundEvents:[{...b,id:'a'}]},{}],
 [{},{sceneSoundEvents:[event('early',1999)]},{}],
 [{},{sceneSoundEvents:[event('late',4001)]},{}],
 [{},{},{sceneSoundEvents:[event('end',6000)]}],
 [{sceneSoundEvents:[event('fraction',1.5)]},{},{}],
 [{sceneSoundEvents:[{...a,position:[Infinity,0]}]},{},{}],
 [{sceneSoundEvents:[{...a,material:''}]},{},{}],
 [{sceneSoundEvents:Array.from({length:33},(_,i)=>event('x'+i,i))},{sceneSoundEvents:Array.from({length:32},(_,i)=>event('y'+i,2000+i))},{}]
];
for(const rows of invalid)assert.throws(()=>mergeSceneSoundEvents(rows,intervals,clock),/Adaptive Hybrid/);
assert.throws(()=>mergeSceneSoundEvents(evidence,intervals,{...clock,sample_rate:0}),/sound clock/);
const installed={shots:[{id:'one',start:0,end:2}],beatCoverage:{rows:[{id:'beat'}]},sceneSoundEvents:[a],constructionActions:[{verb:'reach'}]};
verifyReinstall(installed,JSON.parse(JSON.stringify(installed)));
for(const key of Object.keys(installed))assert.throws(()=>verifyReinstall(installed,{...installed,[key]:null}),new RegExp('changed '+key));
console.log('Hybrid contact clock, boundary ordering, mixer budget and reinstall evidence regressions passed.');

const cutGroups=[{style:'paper-explainer',start:0,end:2},{style:'flat-science',start:2,end:2.0004},{style:'paper-explainer',start:2.0004,end:4}];
const cuts=boundaryViews(cutGroups);
assert.equal(cuts.length,2);
for(const [i,cut] of cuts.entries()){
 assert.equal(groupAt(cutGroups,cut.before),i);
 assert.equal(groupAt(cutGroups,cut.after),i+1);
 assert.ok(cut.before<cut.at&&cut.after>cut.at);
}
assert.throws(()=>boundaryViews([{start:0,end:1},{start:2,end:3}]),/boundary clock/);
console.log('TP2-C actual hybrid boundary key times stay inside their native groups');

const worldDoc={schema:'video-creator.project-world',version:1,assets:[{export:'rail'}],materials:{steel:{color:'#787878'}},environment:{width:720},world:{entities:[{id:'rail',asset:'rail',pose:[10,10,0,1],properties:{heat:{kind:'number',value:0}}}]}};
const wp={duration:6,shots:[],cues:{}},wd={production:{beats:{rows:[{kind:'action',start:1,end:3,actions:[{id:'heat',verb:'state',effects:[{entity:'rail',properties:{heat:100}}]}]}]}}};
const compiled=compileProjectWorld(worldDoc,wp,wd,{audio:{sample_rate:1000}});
assert.deepEqual(compiled.actions,['heat']);
assert.deepEqual(compiled.spec.entities[0].properties.heat.keys,[[0,0],[1,0,'hold'],[3,100,'smooth']]);
assert.throws(()=>compileProjectWorld({...worldDoc,world:{...worldDoc.world,actions:[]}},wp,wd,{audio:{sample_rate:1000}}),/measured state beats/);
assert.throws(()=>validateGroups({...doc,sharedWorld:{path:'world.json',sha256:h}}),/at least two/);
assert.equal(validateGroups({...doc,sharedWorld:{path:'world.json',sha256:h},groups:doc.groups.map(x=>({...x,sharedWorld:true}))}).length,3);
console.log('R01 shared world absolute state and participation checks passed');
