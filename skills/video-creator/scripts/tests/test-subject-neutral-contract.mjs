import assert from 'node:assert/strict';
import {resolveBeats,visualStyleRoutes} from '../lib/beat-contract.mjs';
import {verifyClaims,sourceFieldFindings,sourceAuthoringContract} from '../lib/claim-contract.mjs';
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
assert.equal(sourceAuthoringContract.excerpt_max_utf16,500);
const malformedSource={...source,accessed:'2026-12-10T12:00:00+05:30',excerpt:'x'.repeat(501),snapshot:{...source.snapshot,kind:'txt'}};
assert.deepEqual(sourceFieldFindings(malformedSource,'claims[0].sources[0]').map(x=>x.path),['claims[0].sources[0].accessed','claims[0].sources[0].excerpt','claims[0].sources[0].snapshot.kind']);
assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[malformedSource]}]},()=>''),/claims\[0\]\.sources\[0\]\.accessed.*length 501.*snapshot\.kind/);
assert.throws(()=>verifyClaims(doc,()=>source.excerpt,{sourceIdentityRequired:true}),/exact Source URL/);
assert.equal(verifyClaims(doc,()=> 'Source URL: '+source.url+'\n'+source.excerpt,{sourceIdentityRequired:true})[0].matchingSources,1);
for(const url of ['https://atmosphere.copernicus.eu/air-quality','https://www.thehindu.com/sci-tech/energy-and-environment/'])
 assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[{...source,url}]}]},()=>source.excerpt),/generic source landing page/);
assert.throws(()=>verifyClaims(doc,()=> 'different'),/excerpt absent/);
assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[{...source,url:'https://example.org/'}]}]},()=>source.excerpt),/generic or invalid/);
assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[]}]},()=>''),/no source/);
// The exact fragment shape that escaped earlier research verification.
const fragment={...source,excerpt:'The object’s weight is'};
assert.throws(()=>verifyClaims({...doc,claims:[{...doc.claims[0],sources:[fragment]}]},()=>fragment.excerpt),/short contextless excerpt/);
for(const excerpt of ['A short complete fact.','Density: 1000 kg/m³','ಒತ್ತಡ ಹೆಚ್ಚಾಗುತ್ತದೆ.']){
 assert.equal(verifyClaims({...doc,claims:[{...doc.claims[0],sources:[{...source,excerpt}]}]},()=>excerpt).length,1);
}
// Synthetic statistical regression: matching a snapshot elsewhere is not sufficient.
const statistical={...source,excerpt:'Employability rate for surveyed graduates: 71.5%.',};
const quantity={metric:'employability rate',population:'surveyed graduates',period:'survey period unknown',unit:'%',denominator:'surveyed graduates',value:'71.5%',source_value:'71.5%',source_index:0};
const contextual={...doc,claims:[{id:'c1',text:'Surveyed graduates had an employability rate of 71.5%.',status:'verified',sources:[statistical],context:{kind:'direct',support:'The excerpt reports employability rate, not employment.',qualifications:'Survey population only; not a job-placement rate.',quantities:[quantity]}}]};
const checked=x=>verifyClaims(x,()=>statistical.excerpt+' A different measure was 54.81%.',{contextRequired:true});
assert.equal(checked(contextual)[0].context.quantityCount,1);
const altered=(text,q)=>({...contextual,claims:[{...contextual.claims[0],text,context:{...contextual.claims[0].context,quantities:[q]}}]});
assert.throws(()=>checked(altered('The rate was 54.81%.',{...quantity,value:'54.81%',source_value:'54.81%'})),/absent from selected excerpt/);
assert.throws(()=>checked(altered('The rate was 80%.',{...quantity,value:'80%'})),/differs from source/);
assert.throws(()=>checked(altered('71.5% scored above 60%.',quantity)),/undeclared numeric token/);
assert.throws(()=>checked(altered('Rate 71.5%.',{...quantity,denominator:''})),/incomplete quantity context/);
// P07.4: comparisons use declared source quantities, not incidental numeric matches.
const relSource={...source,excerpt:'Annual graduates: 1500000. Net workforce additions: 125000.'};
const q1={metric:'annual graduate count',population:'all engineering disciplines',period:'2025',unit:'people',denominator:'not applicable',value:'1500000',source_value:'1500000',source_index:0};
const q2={...q1,metric:'net workforce additions',population:'technology sector',value:'125000',source_value:'125000'};
const relationshipDoc=(quantities,relationships,text='Two different measures.',kind='derived')=>({...doc,claims:[{...doc.claims[0],text,sources:[relSource],context:{kind,support:'Actual selected source values.',qualifications:'Different measures require explicit interpretation.',derivation:'Declared comparison operation.',quantities,relationships}}]});
const relationCheck=d=>verifyClaims(d,()=>relSource.excerpt,{contextRequired:true,comparisonRequired:true});
const ratio={kind:'ratio',quantities:[0,1],interpretation:'Claimed ratio of competing applicants to jobs.',result:'12',unit:'ratio',precision:0};
assert.throws(()=>relationCheck(relationshipDoc([q1,q2],[ratio],'12 applicants per job.')),/incompatible/);
assert.throws(()=>relationCheck(relationshipDoc([q1,q2],[])),/multiple quantities/);
assert.equal(relationCheck(relationshipDoc([q1,q2],[{kind:'contrast',quantities:[0,1],interpretation:'Separate totals; not applicants per vacancy.'}]))[0].context.relationships[0].differences.length,2);
const comparable={...q2,metric:q1.metric,population:q1.population};
assert.equal(relationCheck(relationshipDoc([q1,comparable],[ratio],'12 times.'))[0].context.relationships[0].result,'12');
assert.throws(()=>relationCheck(relationshipDoc([q1,comparable],[{...ratio,result:'11'}],'11 times.')),/arithmetic mismatch/);
assert.throws(()=>relationCheck(relationshipDoc([q1,comparable],[{...ratio,unit:'people'}])),/incorrect result unit/);
assert.throws(()=>relationCheck(relationshipDoc([{...q1,value:'500000',source_value:'500000'}],[],'500000 people.','direct')),/fragment of another numeric token/);
assert.throws(()=>relationCheck(relationshipDoc([q1,{...comparable,denominator:'unknown'}],[ratio])),/incompatible or unknown/);
const percentSource={...source,excerpt:'Rate: 40%. Earlier rate: 20%. Zero baseline: 0%.'};
const pa={...q1,metric:'survey rate',population:'survey population',unit:'%',denominator:'survey respondents',value:'40%',source_value:'40%'};
const pb={...pa,value:'20%',source_value:'20%'};
const pdoc=(quantities,relation,text)=>{const d=relationshipDoc(quantities,[relation],text);d.claims[0].sources=[percentSource];return d;};
const pc=d=>verifyClaims(d,()=>percentSource.excerpt,{comparisonRequired:true});
const diff={kind:'difference',quantities:[0,1],interpretation:'Difference in comparable rates.',result:'20',unit:'percentage points',precision:0};
assert.equal(pc(pdoc([pa,pb],diff,'20 percentage points.'))[0].context.relationships[0].result,'20');
assert.throws(()=>pc(pdoc([pa,pb],{...diff,unit:'%'},'20%.')),/incorrect result unit/);
const change={...diff,kind:'percent-change',result:'100%',unit:'%'};
assert.equal(pc(pdoc([pa,{...pb,period:'2024'}],change,'100% relative increase.'))[0].context.relationships[0].result,'100%');
assert.throws(()=>pc(pdoc([pa,{...pb,value:'0%',source_value:'0%'}],change,'100%.')),/zero baseline/);
assert.throws(()=>relationCheck(relationshipDoc([q1,q2,{...q1,period:'2024'}],[{kind:'contrast',quantities:[0,1],interpretation:'Different measures.'}])),/every declared quantity/);
// Older context-v1 documents remain valid without relationship declarations.
assert.equal(verifyClaims(relationshipDoc([q1,q2],undefined),()=>relSource.excerpt,{contextRequired:true}).length,1);
console.log('P07.4 declared comparison compatibility, arithmetic and numeric-fragment regressions passed');
const result=assembleSources({schema:'video-creator.scene-source',version:1,assets:[{path:'x',export:'unit',sha256:h}],topic:{path:'topic',sha256:h}},s=>s.path==='x'?'export function unit(){return 7}':'globalThis.test=vcSceneAssets.unit()');
assert.ok(result.output.includes('function unit()'));assert.equal(result.pins.length,2);
assert.throws(()=>assembleSources({schema:'video-creator.scene-source',version:1,assets:[{path:'x',export:'unit',sha256:h}],topic:{path:'topic',sha256:h}},s=>s.path==='x'?'export function unit(){return 7}':'function unit(){return 9}'),/duplicate topic factory/);
console.log('Subject-neutral contracts passed');

// Coverage must be transactional and must match timing and actual action IDs.
import {bindSceneContext} from '../styles/shared/scene-context.mjs';
import {requireBeatExecution,requiredPersonCases,visualClaimContext} from '../lib/production-contract.mjs';
assert.deepEqual(requiredPersonCases('a',[{kind:'hold'}]),[]);
assert.deepEqual(requiredPersonCases('a',[{actions:[{verb:'conversation',subjects:['a']}]}]),['talk']);
assert.deepEqual(requiredPersonCases('a',[{actions:[{verb:'walk',subjects:['a']},{verb:'reach',subjects:['a']},{verb:'carry',subjects:['b']}]}]),['walk-contact','walk-passing','reach-low']);
assert.deepEqual(requiredPersonCases('a',[{actions:[{verb:'seat-transition',subjects:['a']}]}]),['stand','sit']);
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

import {compileSceneActions} from '../lib/scene-actions.mjs';
import {createSceneWorld} from '../lib/scene-world.mjs';
const continuityClock={audio:{sample_rate:1000,sample_count:4000},records:[]};
const continuityRows=[
 {id:'earlier',shot:'first',kind:'action',start:0,end:1,actions:[{id:'change',verb:'state',subjects:['unit'],effects:[{entity:'unit',pose:[80,70,30,2],properties:{width:.5,active:true,mode:'changed'}}]}]},
 {id:'hold',shot:'second',kind:'hold',start:1,end:2,hold:{type:'continuity',subjects:['unit']}},
 {id:'later',shot:'third',kind:'action',start:2,end:4,actions:[{id:'restore',verb:'state',subjects:['unit'],effects:[{entity:'unit',properties:{width:1},easing:'linear'}]}]}
];
const initial={entities:[{id:'unit',asset:'unit',pose:[20,30,0,1],properties:{width:{kind:'number',value:1},active:{kind:'boolean',value:false},mode:{kind:'enum',value:'initial'}}}]};
function group(shot,worldSpec=initial){
 const ctx={duration:4,shots:[{id:shot}],cue:()=>0,shot:()=>({start:0,end:4})};
 bindSceneContext(ctx,continuityClock,{production:{beats:{cast,rows:continuityRows}}},{createSceneWorld,compileSceneActions});
 return ctx.beats.compile({cast:{unit:{kind:'object'}},worldSpec});
}
const held=group('second');
assert.deepEqual(held.world.at(1.5).properties('unit'),{width:.5,active:true,mode:'changed'});
assert.deepEqual(held.world.at(1.5).pose('unit'),[20,30,0,1]);
assert.deepEqual(held.soundEvents,[]);
assert.equal(held.rows.length,1);assert.equal(held.rows[0].kind,'hold');
const restored=group('third');
assert.equal(restored.world.at(2).properties('unit').width,.5);
assert.equal(restored.world.at(3).properties('unit').width,.75);
assert.equal(restored.world.at(4).properties('unit').width,1);
assert.equal(initial.entities[0].properties.width.value,1);
const incompatible=structuredClone(initial);incompatible.entities[0].properties.width={kind:'boolean',value:false};
assert.throws(()=>group('second',incompatible),/incompatible persistent property/);
console.log('Measured properties persist across native groups without copying projected geometry or contact audio.');

 // Actual declared beat windows carry the research meaning, not just claim IDs.
 const scopeLedger={claims:[...contextual.claims,{id:'c2',text:'An uncertain report.',status:'uncertain',sources:[],event:{status:'unconfirmed',date:'2025-01-01'}}]};
 const scoped=visualClaimContext(scopeLedger,[{id:'b1',shot:'one',start:0,end:1,claims:['c1','c1']},{id:'b2',shot:'one',start:1,end:2,claims:['c2']},{id:'b3',shot:'two',start:2,end:3,claims:[]}]);
 assert.equal(scoped.claims.length,2);
 assert.equal(scoped.claims[0].quantities[0].population,quantity.population);
 assert.equal(scoped.claims[0].quantities[0].period,quantity.period);
 assert.equal(scoped.claims[0].quantities[0].denominator,quantity.denominator);
 assert.equal(scoped.claims[0].qualifications,contextual.claims[0].context.qualifications);
 assert.equal(scoped.claims[0].sources[0].url,statistical.url);
 assert.equal(scoped.claims[1].event.status,'unconfirmed');
 assert.deepEqual(scoped.windows,[{beat:'b1',shot:'one',start:0,end:1,claims:['c1']},{beat:'b2',shot:'one',start:1,end:2,claims:['c2']}]);
 assert.throws(()=>visualClaimContext(scopeLedger,[{claims:['missing']}]),/unknown or contradicted/);
 console.log('P08.5 source scope follows declared measured visual windows');

import {narrationClaimLinks} from '../lib/production-contract.mjs';
const traceScript={segments:[{id:'s1',text:'Measured rate.',claims:['c1']},{id:'s2',text:'Uncertain report.',claims:['c2']}]};
const traceTimeline={audio:{sample_rate:1000,sample_count:2000},text:{speech:'Measured rate. Uncertain report.'},segments:[{id:'s1',offset_samples:0,sample_count:1000,text_offset:{speech:0}},{id:'s2',offset_samples:1000,sample_count:1000,text_offset:{speech:15}}],records:[{kind:'phrase',segment:'s1',start:100,end:900,label:'Measured rate.',source:'native_model'},{kind:'phrase',segment:'s2',start:1100,end:1900,label:'Uncertain report.',source:'native_model'}]};
const traceRows=[{id:'b1',start:0,end:1,claims:['c1']},{id:'b2',start:1,end:2,claims:[]}];
const traced=narrationClaimLinks(traceScript,traceTimeline,traceRows,scopeLedger);
assert.equal(traced.windows[0].visualBeats[0],'b1');assert.equal(traced.findings[0].segment,'s2');
assert.throws(()=>narrationClaimLinks({...traceScript,segments:[{...traceScript.segments[0],text:'Wrong.'},traceScript.segments[1]]},traceTimeline,traceRows,scopeLedger),/spoken text mismatch/);
const negative={...statistical,excerpt:'The measured change was -12%.'};
const signDoc={...contextual,claims:[{...contextual.claims[0],text:'The change was 12%.',sources:[negative],context:{...contextual.claims[0].context,quantities:[{...quantity,value:'12%',source_value:'12%'}]}}]};
assert.throws(()=>verifyClaims(signDoc,()=>negative.excerpt,{comparisonRequired:true}),/signed numeric/);
console.log('TP2-D measured claim links and signed numerical evidence passed');

// Sentence punctuation is not part of a decimal token; retain explicit sign checks.
assert.equal(relationCheck(relationshipDoc([q1,comparable],[ratio],'12 times.'))[0].context.relationships[0].result,'12');
const minusSource={...negative,excerpt:'The measured change was −12%.'};
const minusDoc={...signDoc,claims:[{...signDoc.claims[0],text:'The change was −12%.',sources:[minusSource],context:{...signDoc.claims[0].context,quantities:[{...quantity,value:'−12%',source_value:'−12%'}]}}]};
assert.equal(verifyClaims(minusDoc,()=>minusSource.excerpt,{comparisonRequired:true})[0].context.quantityCount,1);
assert.throws(()=>verifyClaims({...signDoc,claims:[{...signDoc.claims[0],sources:[minusSource]}]},()=>minusSource.excerpt,{comparisonRequired:true}),/signed numeric/);
console.log('TP2-D signed numerical sentence punctuation regressions passed');

const unicodeScript={segments:[{...traceScript.segments[0],text:'𐐀 Measured rate.'},traceScript.segments[1]]};
const unicodeTimeline={...traceTimeline,text:{speech:'𐐀 Measured rate. Uncertain report.'},segments:[traceTimeline.segments[0],{...traceTimeline.segments[1],text_offset:{speech:17}}]};
assert.equal(narrationClaimLinks(unicodeScript,unicodeTimeline,traceRows,scopeLedger).windows.length,2);

{
 const first={...action,actions:[
  {...action.actions[0],window:{start_sample:0,end_sample:400}},
  {...action.actions[0],id:'a2',window:{start_sample:400,end_sample:1000},after:['a1'],effects:[{entity:'unit',pose:[3,2,0,1]}]}
 ]};
 const schedule=resolveBeats({...spec,beats:[first,hold]},clock,shots);
 const cx={duration:2,shots:[{id:'one'}],cue:()=>0,shot:()=>({start:0,end:2})};
 bindSceneContext(cx,clock,{production:{beats:schedule}},{createSceneWorld,compileSceneActions});
 const built=cx.beats.compile({cast:{unit:{kind:'object'}},worldSpec:{entities:[{id:'unit',asset:'unit',pose:[0,0,0,1]}]}});
 assert.deepEqual(built.world.at(.4).pose('unit'),[1,2,0,1]);
 assert.deepEqual(built.world.at(1).pose('unit'),[3,2,0,1]);
 const bad=structuredClone(first);bad.actions[1].window.start_sample=300;
 assert.throws(()=>resolveBeats({...spec,beats:[bad,hold]},clock,shots),/dependency not completed/);
 const outside=structuredClone(first);outside.actions[1].window.end_sample=1001;
 assert.throws(()=>resolveBeats({...spec,beats:[outside,hold]},clock,shots),/window outside beat/);
 console.log('P02 measured serial state choreography passed.');
}

{
 const routes=visualStyleRoutes({rows:[{shot:'e',kind:'hold',hold:{type:'evidence-read'}},{shot:'m',kind:'action',actions:[{verb:'state'}]},{shot:'c',kind:'hold',hold:{type:'continuity'}}]},[
  {id:'e',visual_intent:{mode:'evidence'}},{id:'m',visual_intent:{mode:'action'}},{id:'c',visual_intent:{mode:'continuity'}}
 ],{available:['paper-explainer','documentary','tech-explainer']});
 assert.deepEqual(routes.groups,[{style:'documentary',shots:['e']},{style:'tech-explainer',shots:['m','c']}]);
 const fixed=visualStyleRoutes({rows:[]},[{id:'e',visual_intent:{mode:'evidence'}}],{available:['paper-explainer','documentary'],selected:'paper-explainer'});
 assert.equal(fixed.rows[0].recommended,'paper-explainer');
 assert.throws(()=>visualStyleRoutes({rows:[]},[{id:'e',visual_intent:{visual_job:'imaginary'}}],{available:['paper-explainer']}),/unknown visual job/);
 assert.equal(traced.phraseCoverage.total,2);
 assert.equal(traced.phraseCoverage.fullyLinked,1);
 assert.equal(traced.phraseCoverage.linkedSamples,800);
 assert.equal(traced.phraseCoverage.totalSamples,1600);
 const partial=narrationClaimLinks(traceScript,traceTimeline,[{id:'part',start:.2,end:.5,claims:['c1']}],scopeLedger);
 assert.equal(partial.phraseCoverage.linkedSamples,300);
 console.log('P02 visual-job routing and measured phrase overlap diagnostics passed.');
}

{
 const causalCast={driver:{...cast.unit},target:{...cast.unit}};
 const rows=[{id:'first',shot:'first',kind:'action',start:0,end:1,actions:[{id:'drive',verb:'state',subjects:['driver','target'],effects:[{entity:'driver',properties:{value:4},responses:[{driver:'value',entity:'target',property:'value',factor:2,offset:1}]}]}]},{id:'second',shot:'second',kind:'hold',start:1,end:2,hold:{type:'continuity',subjects:['target']}}];
 const ctx={duration:2,shots:[{id:'second'}],cue:()=>0,shot:()=>({start:1,end:2})};
 bindSceneContext(ctx,{audio:{sample_rate:1000,sample_count:2000},records:[]},{production:{beats:{cast:causalCast,rows}}},{createSceneWorld,compileSceneActions});
 const result=ctx.beats.compile({cast:{target:{kind:'object'}},worldSpec:{entities:[{id:'target',asset:'unit',pose:[0,0,0,1],properties:{value:{kind:'number',value:1}}}]}});
 assert.equal(result.world.at(1).properties('target').value,9);
 console.log('P02 causal state carries across views without requiring the original driver to remain in view.');
}

{
 // The actual shared SVG adapter and real state compiler: no synthetic renderer
 // score. The object identity is the one the engine will install.
 const {paperSceneBuild}=await import('../styles/paper-explainer/scene-adapter.mjs');
 const strictCast={unit:{kind:'object'},receiver:{kind:'object'}};
 const rows=[{id:'move',shot:'one',kind:'action',start:0,end:1,actions:[{id:'change',verb:'state',subjects:['unit','receiver'],effects:[
   {entity:'unit',properties:{width:4,height:3},responses:[{driver:'width',entity:'receiver',property:'width',factor:2,offset:0}]}
 ]}]}];
 function build(drawer,receiver,mode='normal'){
  const cx={duration:1,shots:[{id:'one'}],plan:{implementationPolicy:'planned-artwork-v1',shots:[{id:'one',start:{seconds:0},end:{seconds:1},camera:[],objects:[{id:'unit',asset:'unit-asset'},{id:'receiver',asset:'receiver-asset'}]}]},
   aspect:1,cue:()=>0,shot:()=>({start:0,end:1}),dynamic:(id,viewBox,draw)=>({id,dynamic:{viewBox,draw}})};
  const schedule={rows,cast:strictCast,stateBindingPolicy:'state-artwork-v1'};
  bindSceneContext(cx,{audio:{sample_rate:1000,sample_count:1000},records:[]},{production:{beats:schedule}},
   {createSceneWorld,compileSceneActions,paperSceneBuild});
  const {world}=cx.beats.compile({cast:strictCast,worldSpec:{entities:[
   {id:'unit',asset:'unit',pose:[0,0,0,1],properties:{width:{kind:'number',value:1},height:{kind:'number',value:1}}},
   {id:'receiver',asset:'receiver',pose:[10,0,0,1],properties:{width:{kind:'number',value:2}}}
  ]}});
  if(mode==='unbound')return {cx,built:{scenes:{one:{objects:[]}}},schedule};
  const built=cx.sceneBuild(world,{width:100,background:()=>'<rect width="100" height="100"/>',
   drawers:{unit:drawer,receiver},shots:{one:{scene:'one',entities:['unit','receiver'],cameraKeys:[[0,[0,0,1],'smooth']]}}});
  if(mode==='discard')built.scenes.one.objects=[];
  return {cx,built,schedule};
 }
 const correct=({entity:e})=>'<rect width="'+e.properties.width+'" height="'+e.properties.height+'"/>';
 const causal=({entity:e})=>'<rect width="'+e.properties.width+'" height="1"/>';
 for(const mode of ['unbound','discard']){
  const {cx,built}=build(correct,causal,mode);
  assert.throws(()=>cx.verifyStateArtwork(built.scenes),/unbound state artwork/);
  assert.throws(()=>cx.verifyPlannedArtwork(built.scenes,id=>id),/missing planned artwork carrier/);
 }
 {
  const {cx,built}=build(({entity:e})=>'<rect width="'+e.properties.width+'" height="1"/>',causal);
  assert.throws(()=>cx.verifyStateArtwork(built.scenes),/height/);
 }
 {
  const {cx,built}=build(correct,()=>'<rect width="2" height="1"/>');
  assert.throws(()=>cx.verifyStateArtwork(built.scenes),/receiver\/width/);
 }
 {
  const {cx,built,schedule}=build(correct,causal);
  assert.throws(()=>requireBeatExecution({beats:schedule},{beatCoverage:cx.beatCoverage()}),/did not verify/);
  cx.verifyStateArtwork(built.scenes);
  const plannedArtwork=cx.verifyPlannedArtwork(built.scenes,id=>id);
  assert.deepEqual(plannedArtwork[0].objects.map(o=>o.carrier),['world-entity','world-entity']);
  const production={beats:schedule,plannedArtwork:cx.plan.shots.map(s=>({shot:s.id,objects:s.objects}))};
  assert.throws(()=>requireBeatExecution(production,{beatCoverage:cx.beatCoverage()}),/planned artwork/);
  requireBeatExecution(production,{beatCoverage:cx.beatCoverage(),plannedArtwork});
  assert.throws(()=>cx.verifyPlannedArtwork(built.scenes,()=> 'wrong'),/shot missing/);
  assert.match(built.scenes.one.objects[0].dynamic.draw(1),/width="4" height="3"/);
  assert.match(built.scenes.one.objects[0].dynamic.draw(1),/width="8" height="1"/);
 }
 console.log('P04 compiled state artwork responds per channel, including causal receivers; unbound or discarded artwork is refused.');
}


// O04: selected absolute shot can be authored before unrelated artwork exists.
import {isolatePrototypePlan,checkCueUse} from '../lib/resolved-plan.mjs';
import {validateTiming} from '../lib/prerender.mjs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {productionInputs} from '../lib/production-contract.mjs';
{
const fullScopePlan={duration:4,shots:[
 {id:'first',start:{sample:0,seconds:0},end:{sample:2000,seconds:2}},
 {id:'later',start:{sample:2000,seconds:2},end:{sample:4000,seconds:4}}],
 cues:{earlier:{shot:'first'},later:{shot:'later'}}};
const laterPlan=isolatePrototypePlan(fullScopePlan,'later',[2,4],30);
assert.deepEqual(laterPlan.shots.map(s=>s.id),['later']);
assert.equal(laterPlan.duration,4);
assert.deepEqual(Object.keys(laterPlan.cues),['later']);
assert.equal(fullScopePlan.shots.length,2);
checkCueUse(laterPlan,['later']);
assert.throws(()=>checkCueUse(laterPlan,['earlier']),{code:'unknown-cue',message:/not in the resolved plan: earlier/});
assert.throws(()=>isolatePrototypePlan(fullScopePlan,'later',[1.99,3],30),/inside selected shot/);
assert.throws(()=>isolatePrototypePlan(fullScopePlan,'absent',[2,3],30),/unknown shot/);
const laterClock={audio:{sample_rate:1000,sample_count:4000},records:[]};
const laterHold={...hold,shot:'later',span:{start_sample:2000,end_sample:4000}};
const laterSpec={...spec,beats:[laterHold]};
const isolatedBeats=resolveBeats(laterSpec,laterClock,laterPlan.shots,{start:2000,end:4000});
assert.equal(isolatedBeats.rows[0].start,2);assert.equal(isolatedBeats.rows[0].end,4);
assert.throws(()=>resolveBeats(laterSpec,laterClock,laterPlan.shots),/gaps or overlaps/);
assert.throws(()=>resolveBeats({...laterSpec,cast:{}},laterClock,laterPlan.shots,{start:2000,end:4000}),/typed hold/);
assert.throws(()=>resolveBeats({...laterSpec,beats:[{...laterHold,span:{start_sample:2000,end_sample:3900}}]},laterClock,laterPlan.shots,{start:2000,end:4000}),/cover isolated shot/);
const partial={duration:4,shots:[{id:'later',start:2,end:4}]};
assert.equal(validateTiming(partial,{start:2,end:4}).length,0);
assert.equal(validateTiming(partial).length,1);
console.log('O04 isolated shot clock, missing cast and complete-film separation passed');


// Real selected-source admission, without unrelated artwork or any pose sheets.
{
 const project=await mkdtemp(join(tmpdir(),'vc-isolated-admission-'));
 const digest=s=>createHash('sha256').update(s).digest('hex');
 const put=async(name,value)=>{const f=join(project,name);await mkdir(dirname(f),{recursive:true});await writeFile(f,typeof value==='string'?value:JSON.stringify(value));return f;};
 try{
  await put('project.json',{scene_contract:'subject-neutral-v1',production_policy:'preview-review-v3'});
  await put('research/claims.json',{schema:'video-creator.claims',version:1,claims:[]});
  const module='visual/cast/unit.js',src='export function unit(){return 7}',topic='visual/prototypes/later/topic.js',
    rawTopic='visual/prototypes/later/topic.src.js',body='globalThis.example=vcSceneAssets.unit()';
  await put(module,src);await put(rawTopic,body);
  const assembly={schema:'video-creator.scene-source',version:1,assets:[{path:module,export:'unit',sha256:digest(src)}],topic:{path:rawTopic,sha256:digest(body)}};
  const manifest='visual/prototypes/later/assembly.json';
  await put(manifest,assembly);
  const assembled=assembleSources(assembly,entry=>entry.path===module?src:entry.path===rawTopic?body:undefined).output;
  const topicPath=await put(topic,assembled);
  const plan={...laterPlan,shots:[{...laterPlan.shots[0],visual_intent:{mode:'continuity',subject:'The visible specimen on a support',reason:'Show the retained specimen at this interval',hold_reason:'The specimen is static for the explanation'}}]};
  // Existing typed hold validation requires an interval-specific rationale.
  const beatDoc={...laterSpec,cast:{unit:{kind:'object',module,export:'unit',sha256:digest(src)}},assemblies:[{topic,manifest}],
    beats:[{...laterHold,hold:{...laterHold.hold,reason:'Read the stable specimen during explanation'}}]};
  const beatPath=await put('visual/prototypes/later/beats.json',beatDoc);
  const args={project,topic:topicPath,'prototype-beats':beatPath,isolatedScope:{shot:'later',startSample:2000,endSample:4000}};
  const load=()=>productionInputs({args,timeline:laterClock,plan,backend:{name:'paper-explainer'}});
  const admitted=await load();
  assert.equal(admitted.beats.rows[0].start,2);
  assert.ok(Object.values(admitted.sources).some(x=>x.path===join(project,module)));
  assert.ok(!Object.values(admitted.sources).some(x=>x.path.includes('pose-sheets')));
  await put(module,src+' // changed');
  await assert.rejects(load,/stale hash/);
 }finally{await rm(project,{recursive:true,force:true});}
}
console.log('O04 selected assembly admission without other scenes or pose files, stale source refusal passed');
}

 // RC.30.21: mismatched source identity and non-executable state descriptors.
 assert.throws(()=>verifyClaims(doc,()=> 'Source URL: https://example.org/other\n'+source.excerpt),/snapshot source URL differs/);
 {
  const descriptor={...action,actions:[{...action.actions[0],effects:[{entity:'unit',property:'visibility',from:'initial',to:'active'}]}]};
  // Exercise canonical validator through the existing fixture rather than relying on descriptor text.
  const clock={audio:{sample_rate:1000,sample_count:1000},records:[{kind:'phrase',start:0,end:1000}]};
  const spec={schema:'video-creator.beats',version:1,cast:{unit:{kind:'object',module:'visual/cast/unit.js',export:'unit',sha256:'a'.repeat(64)}},beats:[descriptor]};
  assert.throws(()=>resolveBeats(spec,clock,[{id:'one',start:{sample:0},end:{sample:1000}}]),/target pose or nonempty properties/);
 }
