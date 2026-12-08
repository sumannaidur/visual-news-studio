// Native smoke test: three actual backends on a shared clock. Synthetic shapes only.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {prepareHybrid} from '../styles/adaptive-hybrid/backend.mjs';
const project=await mkdtemp(join(tmpdir(),'vc-hybrid-'));
const sha=s=>createHash('sha256').update(s).digest('hex');
let session;
try{
 const styles=['paper-explainer','tech-explainer','documentary'];
 const globals=['paperTopic','techTopic','documentaryTopic'];
 const art=['paperShotArt','techShotArt','techShotArt'];
 const colors=['#d89034','#2e7ccc','#299c80'];
 const shots=styles.map((style,i)=>({id:'shot-'+i,style,start:{seconds:i*2},end:{seconds:(i+1)*2},cues:[],camera:[]}));
 const groups=[];
 const factory='export function shape(color){return \'<rect width="100" height="100" fill="\'+color+\'"/>\';}';
 await writeFile(join(project,'shape.js'),factory);
 const world=JSON.stringify({schema:'video-creator.project-world',version:1,assets:[{path:'shape.js',sha256:sha(factory),export:'shape'}],materials:{color:colors[0]},environment:{width:540},world:{entities:[{id:'subject',asset:'shape',pose:[100,100,0,1],properties:{progress:{kind:'number',value:0}}}]}});
 await writeFile(join(project,'world.json'),world);
 for(let i=0;i<styles.length;i++){
   const id=shots[i].id,topic='topic-'+i+'.js';
   const src=`globalThis.${globals[i]}={presentation:{mode:'full-bleed',theme:'visual-news'},shots:[{id:'${id}',scene:'one'}],symbols(){return globalThis.${art[i]}.sym('shape','0 0 100 100',vcProjectAssets.shape('${colors[i]}'));},build(ctx){const shared=ctx.scene.projectWorld();if(shared.world.at(3).properties('subject').progress!==0||shared.environment.width!==540)throw Error('shared world clock mismatch');return {scenes:{one:{objects:[ctx.P('subject','shape',50,42,32,2,{flat:true})]}}};}};`;
   await writeFile(join(project,topic),src);groups.push({style:styles[i],shots:[id],topic,sha256:sha(src),sharedWorld:true});
 }
 const manifest=JSON.stringify({schema:'video-creator.hybrid',version:1,groups,sharedWorld:{path:'world.json',sha256:sha(world)}});
 const topic=join(project,'hybrid.json');await writeFile(topic,manifest);
 const backend=await prepareHybrid({project,topic,plan:'synthetic.json','no-captions':true});
 const timeline={audio:{sample_rate:1000,sample_count:6000},records:[{kind:'phrase',start:0,end:6000,label:'Synthetic geometry only.'}]};
 const plan={style:'adaptive-hybrid',duration:6,shots,cues:{}};
 session=await backend.open({width:540,height:960,locale:'en-IN'});
 const options={timeline,topicSource:manifest,plan,presentation:'full-bleed',captions:{schema:'video-creator.captions',version:1,visible:true,locale:'en-IN',max_lines:2,cues:shots.map((_,i)=>({id:'cap-'+i,start:i*2+.1,end:i*2+1.8,text:'Test caption'}))}};
 await assert.rejects(session.capture({format:'png',scale:1}),/install before seeking or capturing/);
 const installed=await session.install(options);
 assert.deepEqual(installed.projectWorld.groups.map(g=>g.used),[true,true,true]);
 assert.deepEqual(installed.shots.map(s=>s.style),styles);assert.equal(installed.duration,6);
 const capture=async(t,id)=>{const state=await session.seek(t);assert.equal(state.shot,id);assert.equal(state.transition,null);assert.deepEqual(state.outside,[]);return session.capture({format:'png',scale:1});};
 const a=await capture(1,'shot-0'),b=await capture(2,'shot-1'),c=await capture(4,'shot-2');
 assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);
 assert.deepEqual(await capture(1,'shot-0'),a);
 for(const [t,id] of [[1,'shot-0'],[3,'shot-1'],[5,'shot-2']]){
   const before=await capture(t,id),clean=await session.captureClean({format:'png',scale:1},before);
   assert.notDeepEqual(clean,before,'caption overlay must disappear');
   assert.deepEqual(await session.capture({format:'png',scale:1}),before,'caption overlay must be restored without seek');
 }
 const hidden=await capture(0,'shot-0');
 assert.deepEqual(await session.captureClean({format:'png',scale:1},hidden),hidden,'already hidden overlay reuses capture');
 for(const [t,id] of [[.2,'shot-0'],[3,'shot-1'],[5,'shot-2']]){const r=await session.inspect(t);assert.equal(r.shot,id);assert.deepEqual(r.findings,[]);}
 // A failed style activation must never be returned as an installed renderer.
 await session.seek(1);
 const changed=join(project,groups[1].topic);
 const bytes=await readFile(changed);
 await writeFile(changed,Buffer.concat([bytes,Buffer.from('\n// changed after validation')]));
 await assert.rejects(session.seek(2),/topic changed after validation/);
 await writeFile(changed,bytes);
 await assert.rejects(session.seek(2),/session closed/);
 await assert.rejects(session.capture({format:'png',scale:1}),/session closed/);
 await session.close();
 await session.close();
 // A failed first install also closes the already opened browser and blocks reuse.
 session=await backend.open({width:540,height:960,locale:'en-IN'});
 await assert.rejects(session.install({...options,topicSource:manifest+' '}),/hybrid manifest changed/);
 await assert.rejects(session.install(options),/session closed/);
 await assert.rejects(session.inspect(1),/session closed/);
 // Bounded native equivalence fixture after a local source revision.
 await session.close();session=null;
 const revisedSource=(await readFile(join(project,groups[1].topic),'utf8')).replace(colors[1],'#9b3520');
 await writeFile(join(project,groups[1].topic),revisedSource);
 groups[1].sha256=sha(revisedSource);
 const revised=JSON.stringify({schema:'video-creator.hybrid',version:1,groups,sharedWorld:{path:'world.json',sha256:sha(world)}});
 await writeFile(topic,revised);
 const revisedBackend=await prepareHybrid({project,topic,plan:'synthetic.json','no-captions':true});
 session=await revisedBackend.open({width:540,height:960,locale:'en-IN'});
 await session.install({...options,topicSource:revised});
 assert.deepEqual(await capture(1,'shot-0'),a);
 assert.notDeepEqual(await capture(2,'shot-1'),b);
 assert.deepEqual(await capture(4,'shot-2'),c);
 console.log('Three native styles on one absolute timeline; local revision and failed switches: passed');
}finally{if(session)await session.close();await rm(project,{recursive:true,force:true});}
