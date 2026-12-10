// RC.20 native API card and static topic lint. Name checks only; not rendering proof.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadApi,checkTopic,STYLES} from '../native-api.mjs';

const here=dirname(fileURLToPath(import.meta.url));
// Every native style loads without stubbed-DOM errors and exposes its kit and ctx.
const kits={'paper-explainer':'paperKit','tech-explainer':'techKit','flat-science':'fsKit','data-storytelling':'dataKit','documentary':'docKit','whiteboard':'wbKit','kinetic-typography':'kineticKit','x-ray-explainer':'xrayKit','3d-explainer':'k3d','cinematic-world':'vcWorld'};
for(const style of Object.keys(STYLES)){
 const api=await loadApi(style);
 assert.deepEqual(api.loadErrors,[],style);
 assert.ok(api.globals[kits[style]],style+' kit global');
 for(const k of ['cue','shot','scene','beats','narration','aspect','safe'])assert.ok(api.ctx.includes(k),style+' ctx.'+k);
 assert.ok(api.globals.vcTexture.members.within,style+' shared containment helper');
 assert.ok(api.shared.craft.members.profileSolid&&api.shared.craft.members.rigidPlacement,style+' shared geometry helpers');
 if(['paper-explainer','tech-explainer'].includes(style))assert.ok(api.globals.paperKit.members.art.members.rigLimb,style+' rig limb helper');
}
// Existing fixtures produce no false positives.
for(const [style,file] of [['flat-science','fs-topic.js'],['tech-explainer','rich-tech-topic.js'],['x-ray-explainer','xr-topic.js'],['data-storytelling','ds-topic.js'],
 ['documentary','dc-topic.js'],['whiteboard','wb-topic.js'],['kinetic-typography','kt-topic.js'],['paper-explainer','rich-paper-topic.js'],['paper-explainer','detail-paper-topic.js']]){
 const api=await loadApi(style);
 assert.deepEqual(checkTopic(api,await readFile(join(here,'fixtures',file),'utf8'),file),[],file);
}
// Guessed names are reported with nearby real names.
const api=await loadApi('flat-science');
const bad=`(() => {
  const {f, sym, blobb} = globalThis.techShotArt;
  const {art, HUES: H} = globalThis.fsKit;
  const x = art.organc(1,2) + art.organic(1,2);
  globalThis.flatScienceTopic = {build(ctx){ return ctx.cue('a') + ctx.cues('b'); }};
  const y = globalThis.fsKitt;
})();`;
const problems=checkTopic(api,bad,'bad.js'),names=problems.map(p=>p.name).sort();
assert.deepEqual(names,['art.organc','ctx.cues','globalThis.fsKitt','globalThis.techShotArt.blobb']);
assert.ok(problems.find(p=>p.name==='art.organc').suggestions.includes('organic'));
assert.ok(problems.find(p=>p.name==='ctx.cues').suggestions.includes('cue'));
// A defaulted destructure of an optional member is not an error.
assert.deepEqual(checkTopic(api,'const {missing = 1} = globalThis.fsKit;','ok.js'),[]);
assert.ok(checkTopic(api,"function build(ctx){const {P}=ctx;return P('rect',{x:0,y:0});}").some(x=>x.name==='P'&&x.reason.includes('not an SVG')));
console.log('native API card and topic lint: '+Object.keys(STYLES).length+' styles loaded, 9 fixtures clean, guessed names reported');
// Shared containment helper: detail is clipped by the host body's own shape.
{
 const sandbox={};sandbox.globalThis=sandbox;
 const vm=await import('node:vm');vm.createContext(sandbox);
 vm.runInContext(await readFile(join(here,'..','styles','shared','texture.js'),'utf8'),sandbox);
 const out=sandbox.vcTexture.within('planet-clip','<circle cx="50" cy="50" r="40"/>','<rect x="0" y="40" width="100" height="8"/>',{outline:'<circle cx="50" cy="50" r="40" fill="none" stroke="#000"/>'});
 assert.match(out,/^<clipPath id="planet-clip"><circle cx="50" cy="50" r="40"\/><\/clipPath><g clip-path="url\(#planet-clip\)" data-vc-within="planet-clip"><rect/);
 assert.match(out,/stroke="#000"\/>$/);
 assert.throws(()=>sandbox.vcTexture.within('bad id','<circle r="1"/>',''),/SVG id/);
 assert.throws(()=>sandbox.vcTexture.within('ok','<g><circle r="1"/></g>',''),/one circle/);
 console.log('shared contour containment helper: clipped markup and input validation checked');
}

 // P04: exercise real chart helpers without a browser.
 {
   const g = {techShotArt:{f:n=>n.toFixed(1)}}; g.globalThis=g;
   const vm = await import('node:vm');
   vm.runInNewContext(await readFile(join(here,'../styles/data-storytelling/kit.js'),'utf8'),g,{timeout:2000});
   const A=g.dataKit.art, box={x:0,y:0,w:100,h:100};
   const zero=[{label:'zero',value:0}];
   assert.doesNotMatch(A.barChart({...box,data:zero}),/NaN|Infinity|undefined/);
   assert.doesNotMatch(A.circles({x:0,y:100,rMax:30,data:zero}),/NaN|Infinity/);
   assert.doesNotMatch(A.lineChart({...box,points:[[0,0],[1,0]]}),/NaN|Infinity/);
   for(const opts of [{points:[[1,2],[1,3]]},{points:[[0,1],[1,2]],xDomain:[1,0]},{points:[[0,1],[1,2]],xDomain:[0,.5]},{points:[[0,1],[1,2]],yDomain:[2,2]}])
     assert.throws(()=>A.lineChart({...box,...opts}),/domain/);
   const bars=A.hbars({x:0,y:0,w:100,rowH:20,data:zero});
   for(const step of [0,-1,NaN,Infinity,.001]) assert.throws(()=>bars.axis(100,step),/step|axis/);
   assert.doesNotMatch(bars.axis(100,25),/NaN|Infinity/);
   let keys;
   g.dataKit.motion({motion:{key:(t,v,e)=>[t,v,e],stroke:(id,k)=>{keys=k;}}}).change('bar',2,1,.3,1);
   assert.equal(JSON.stringify(keys),JSON.stringify([[2,[1],null],[3,[.3],'out']]));
   console.log('P04 chart domain, bounded axis and descending motion checks passed');
 }

// TP2-B: actual native compiler probes and conservative scene dependency inventory.
{
 const {checkAuthoring}=await import('../lib/authoring-contract.mjs');
 const doc={schema:'video-creator.authoring-probe',version:1,kind:'actions',clock:{duration:2,cues:{move:1}},
  spec:{version:1,entities:[{id:'object',asset:'art',pose:[0,0,0,1]}],
    actions:[{id:'move',start:0,end:{cue:'move'},effects:[{entity:'object',pose:[10,0,0,1]}]}]},samples:[.5]};
 const result=checkAuthoring(doc);
 assert.equal(result.samples[1].entities[0].pose[0],5);
 assert.throws(()=>checkAuthoring({...doc,spec:{...doc.spec,entities:[{id:'object',asset:'art',keys:[[0,[0,0,0,1]]]}]}}),/initial entity/);
 assert.throws(()=>checkAuthoring({...doc,clock:{duration:2,cues:{}}}),/unknown cue/);
 const {sceneDependencies}=await import('../lib/scene-dependencies.mjs');
 const shots=[{id:'a',start:{sample:0},end:{sample:10}},{id:'b',start:{sample:10},end:{sample:20}}];
 const args={inputs:{topic:{path:'/a/topic.js',sha256:'a'.repeat(64)}},settings:{fps:30},browser:'test-browser',plan:{shots,cues:{}}};
 const first=sceneDependencies(args), relocated=sceneDependencies({...args,inputs:{topic:{path:'/b/topic.js',sha256:'a'.repeat(64)}}});
 assert.deepEqual(first,relocated);
 const revised=sceneDependencies({...args,inputs:{topic:{sha256:'b'.repeat(64)}}});
 assert.equal(first.shots[0].localDiagnosticSha256,revised.shots[0].localDiagnosticSha256);
 assert.notEqual(first.shots[0].conservativeSha256,revised.shots[0].conservativeSha256);
 assert.ok(revised.shots.every(s=>s.reuseAcrossRevision===false));
 assert.throws(()=>sceneDependencies({...args,inputs:{topic:{sha256:'bad'}}}),/invalid dependency hash/);
 console.log('TP2-B native probes and conservative dependency identities passed');
}

{
 const api=await loadApi('paper-explainer');
 assert.ok(api.shared.craft.members.environmentGeometry);
 assert.ok(api.shared.craft.members.directedCamera);
 assert.ok(api.shared.projection.members.projectAssembly);
 const bad='const craft = ctx.scene.craft(); craft.directedCamra({}); ctx.scene.craft().materialDetial({});';
 assert.deepEqual(checkTopic(api,bad).map(p=>p.name).sort(),['craft.directedCamra','ctx.scene.craft().materialDetial']);
 assert.deepEqual(checkTopic(api,'const craft = ctx.scene.craft(); craft.directedCamera({});'),[]);
 const {checkAuthoring}=await import('../lib/authoring-contract.mjs');
 const doc={schema:'video-creator.authoring-probe',version:1,kind:'actions',clock:{duration:4},actionSamples:true,entities:['moving'],auditFps:10,spec:{version:1,entities:[
  {id:'moving',asset:'art',pose:[0,0,0,1],anchors:{tip:[0,0]}},
  {id:'fixed',asset:'art',pose:[0,0,0,1],anchors:{tip:[0,0]}}
 ],actions:[{id:'move',start:1,end:3,effects:[{entity:'moving',pose:[10,0,0,1]}]}],contacts:[{id:'touch',a:['moving','tip'],b:['fixed','tip'],from:0,to:4,tolerance:0}]}};
 const report=checkAuthoring(doc);
 assert.deepEqual(report.samples.map(s=>s.t),[0,1,2,3,4]);
 assert.ok(report.samples.every(s=>s.entities.length===1&&s.entities[0].id==='moving'));
 assert.equal(report.passed,false);
 assert.equal(report.contactAudit.status,'failed');
 assert.throws(()=>checkAuthoring({...doc,entities:['absent']}),/invalid probe entity filter/);
 console.log('P03 runtime-derived shared API checks and compact action/contact probes passed');
}

 // RC.30.21: both failed-project entry shapes must fail before browser capture.
 {
  const {probeTopicEntry}=await import('../native-api.mjs');
  for(const style of ['flat-science','data-storytelling']){
   let context;const a=await loadApi(style,c=>{context=c});
   const g='globalThis.'+a.topicGlobal;
   assert.ok(probeTopicEntry(a,g+' = function(ctx){return {};}',context).length);
   assert.ok(probeTopicEntry(a,g+' = {shots:[],build(ctx){return {};}};',context).length);
   assert.ok(probeTopicEntry(a,g+' = {shots:[{id:"one",scene:"one"}]};',context).length);
   assert.deepEqual(probeTopicEntry(a,g+' = {shots:[{id:"one",scene:"one"}],build(ctx){return {scenes:{}};}};',context),[]);
  }
 }
