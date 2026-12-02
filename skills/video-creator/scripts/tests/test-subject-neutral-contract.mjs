import assert from 'node:assert/strict';
import {resolveBeats} from '../lib/beat-contract.mjs';
import {verifyClaims} from '../lib/claim-contract.mjs';
import {assembleSources} from '../lib/assemble-sources.mjs';
const h='a'.repeat(64),clock={audio:{sample_rate:1000,sample_count:2000},records:[{kind:'phrase',start:0,end:1000,label:'test'}]},shots=[{id:'one',start:{seconds:0},end:{seconds:2}}];
const cast={unit:{kind:'object',module:'visual/cast/unit.js',export:'unit',sha256:h}};
const action={id:'b1',shot:'one',span:{phrase_index:0},kind:'action',claims:[],actions:[{id:'a1',verb:'state',subjects:['unit'],effects:[{entity:'unit',pose:[1,2,0,1]}]}]};
const hold={id:'b2',shot:'one',span:{start_sample:1000,end_sample:2000},kind:'hold',hold:{type:'explanation',subjects:['unit']},claims:[]};
const spec={schema:'video-creator.beats',version:1,cast,beats:[action,hold]};
assert.equal(resolveBeats(spec,clock,shots).rows[1].end,2);
assert.throws(()=>resolveBeats({...spec,beats:[action]},clock,shots),/cover narration/);
assert.throws(()=>resolveBeats({...spec,beats:[action,{...hold,span:{start_sample:900,end_sample:2000}}]},clock,shots),/gaps or overlaps/);
assert.throws(()=>resolveBeats({...spec,beats:[{...action,actions:[{...action.actions[0],verb:'walk'}]},hold]},clock,shots),/human action needs/);
assert.throws(()=>resolveBeats({...spec,beats:[action,{...hold,hold:{type:'anything',subjects:['unit']}}]},clock,shots),/typed hold/);
const source={url:'https://example.org/report/one',title:'Test',accessed:'2026-01-01',excerpt:'A stored exact passage.',snapshot:{kind:'text',path:'research/snapshots/s.txt',sha256:h}};
const doc={schema:'video-creator.claims',version:1,claims:[{id:'c1',text:'Test',status:'verified',sources:[source]}]};
assert.equal(verifyClaims(doc,()=> 'A stored exact passage. More.')[0].matchingSources,1);
assert.throws(()=>verifyClaims(doc,()=> 'different'),/excerpt absent/);
assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[{...source,url:'https://example.org/'}]}]},()=>source.excerpt),/generic or invalid/);
assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[]}]},()=>''),/no source/);
const result=assembleSources({schema:'video-creator.scene-source',version:1,assets:[{path:'x',export:'unit',sha256:h}],topic:{path:'topic',sha256:h}},s=>s.path==='x'?'export function unit(){return 7}':'globalThis.test=vcSceneAssets.unit()');
assert.ok(result.output.includes('function unit()'));assert.equal(result.pins.length,2);
console.log('Subject-neutral contracts passed');

// Coverage must be transactional and must match timing and actual action IDs.
import {bindSceneContext} from '../styles/shared/scene-context.mjs';
import {requireBeatExecution} from '../lib/production-contract.mjs';
const resolved=resolveBeats(spec,clock,shots);
const ctx={duration:2,shots:[{id:'one'}],cue:()=>0,shot:()=>({start:0,end:2})};
let noChange=true;
bindSceneContext(ctx,clock,{production:{beats:resolved}},{
 createSceneWorld:()=>({at:t=>({pose:()=>[noChange?0:t,0,0,1],properties:()=>({})}),soundEvents:()=>[]}),
 compileSceneActions:s=>({spec:s})
});
const args={cast:{unit:{kind:'object'}},worldSpec:{entities:[]}};
assert.throws(()=>ctx.beats.compile(args),/no measured state change/);
assert.deepEqual(ctx.beatCoverage().rows,[]);
noChange=false;
ctx.beats.compile(args);
const installed={beatCoverage:ctx.beatCoverage()};
requireBeatExecution({beats:resolved},installed);
for(const patch of [{start:.1},{kind:'hold'},{actions:['other']}]){
 const rows=installed.beatCoverage.rows.map((x,i)=>i?x:{...x,...patch});
 assert.throws(()=>requireBeatExecution({beats:resolved},{beatCoverage:{rows}}),/entire beat schedule/);
}
assert.throws(()=>ctx.beats.compile(args),/compile once/);
assert.throws(()=>resolveBeats({...spec,beats:[{...action,span:{phrase_index:0,start_sample:0,end_sample:1000}},hold]},clock,shots),/ambiguous/);
const personCast={person:{kind:'person',module:'visual/cast/person.js',export:'person',sha256:h}};
const reachSpec={...spec,cast:personCast,beats:[{...action,actions:[{id:'touch',verb:'reach',subjects:['person']}]},{...hold,hold:{type:'continuity',subjects:['person']}}]};
const reachBeats=resolveBeats(reachSpec,clock,shots);
const rc={duration:2,shots:[{id:'one'}],cue:()=>0,shot:()=>({start:0,end:2})};
bindSceneContext(rc,clock,{production:{beats:reachBeats}},{});
assert.throws(()=>rc.beats.compile({cast:{person:{kind:'person'}},params:{touch:{}}}),/actor outside cast/);
assert.deepEqual(rc.beatCoverage().rows,[]);
console.log('Transactional coverage, exact schedule matching and reach admission regressions passed');

import {verifyVisualIntent} from '../lib/beat-contract.mjs';
import {verifyActionReview} from '../lib/preview-review.mjs';
const planned=[{...shots[0],visual_intent:{mode:'action',subject:'Named moving subject',reason:'Explain physical change',before:'Object initially rests',change:'Object moves across surface',after:'Object reaches new location'}}];
const intended={...resolved,rows:resolved.rows.map(x=>x.kind==='hold'?{...x,hold:{...x.hold,reason:'Read the resulting position'}}:x)};
assert.equal(verifyVisualIntent(intended,planned),true);
assert.throws(()=>verifyVisualIntent({...intended,rows:[{...intended.rows[1],start:0}]},planned),/all holds/);
assert.throws(()=>verifyVisualIntent(intended,planned,{shots:[{shot:'one',checks:[{id:'motion',frames:[30,45]}]}]},30),/fit a measured action beat/);
const board={pages:[{rows:[{samples:[{frame:1},{frame:15},{frame:29}]}]}]};
const samples=[{frame:1,phase:'before',observation:'Object at initial location'},{frame:15,phase:'during',observation:'Object crossing the surface'},{frame:29,phase:'after',observation:'Object at final location'}];
assert.equal(verifyActionReview([{beat:'b1',status:'passed',samples}],intended,board,30).actions,1);
assert.throws(()=>verifyActionReview([{beat:'b1',status:'passed',samples:samples.map(x=>({...x,observation:'Repeated generic observation'}))}],intended,board,30),/distinct observed/);

const comparison=[{...shots[0],visual_intent:{mode:'comparison',subject:'Two relative sizes',reason:'Compare the two actual sizes',hold_reason:'Both sizes remain visible together'}}];
const onlyHold={...intended,rows:[{...intended.rows[1],start:0}]};
assert.equal(verifyVisualIntent(onlyHold,comparison,{shots:[{shot:'one',checks:[{id:'ratio',kind:'ratio',frames:[15]}]}]},30),true);
assert.throws(()=>verifyVisualIntent(onlyHold,comparison,{shots:[{shot:'one',checks:[{id:'travel',kind:'travel',frames:[0,10,20]}]}]},30),/cannot be declared static/);
