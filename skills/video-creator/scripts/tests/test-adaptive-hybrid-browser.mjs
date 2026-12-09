// Native smoke test: three actual backends on a shared clock. Synthetic shapes only.
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {prepareHybrid} from '../styles/adaptive-hybrid/backend.mjs';
import {localGroupScope,localReuseRanges} from '../lib/scene-dependencies.mjs';
import {importCheckpoint} from '../render.mjs';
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
 for(let i=0;i<styles.length;i++){
   const id=shots[i].id,topic='topic-'+i+'.js';
   const src=`globalThis.${globals[i]}={presentation:{mode:'full-bleed',theme:'visual-news'},shots:[{id:'${id}',scene:'one'}],symbols(){return globalThis.${art[i]}.sym('shape','0 0 100 100','<rect width="100" height="100" fill="${colors[i]}"/>');},build(ctx){return {scenes:{one:{objects:[ctx.P('subject','shape',50,42,32,2,{flat:true})]}}};}};`;
   await writeFile(join(project,topic),src);groups.push({style:styles[i],shots:[id],topic,sha256:sha(src)});
 }
 const manifest=JSON.stringify({schema:'video-creator.hybrid',version:1,groups});
 const topic=join(project,'hybrid.json');await writeFile(topic,manifest);
 const backend=await prepareHybrid({project,topic,plan:'synthetic.json','no-captions':true});
 const timeline={audio:{sample_rate:1000,sample_count:6000},records:[{kind:'phrase',start:0,end:6000,label:'Synthetic geometry only.'}]};
 const plan={style:'adaptive-hybrid',duration:6,shots,cues:{}};
 session=await backend.open({width:540,height:960,locale:'en-IN'});
 const options={timeline,topicSource:manifest,plan,presentation:'full-bleed',captions:{schema:'video-creator.captions',version:1,visible:true,locale:'en-IN',max_lines:2,cues:shots.map((_,i)=>({id:'cap-'+i,start:i*2+.1,end:i*2+1.8,text:'Test caption'}))}};
 await assert.rejects(session.capture({format:'png',scale:1}),/install before seeking or capturing/);
 const installed=await session.install(options);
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
 // O08 real browser checkpoint transfer. Only the independently installed
 // first group remains eligible when the middle native topic changes.
 const settings={style:'adaptive-hybrid',width:540,height:960,scale:.5,fps:5,quality:95};
 const total=30,from=join(project,'old-frames'),dest=join(project,'new-frames');
 await mkdir(from);await mkdir(dest);
 const spec={format:'jpeg',quality:95,scale:.5};
 async function scopeFor(b,installed,topicText){
   const inputs={topic:{path:topic,sha256:sha(topicText)}};
   for(const [i,path] of b.sources.entries())inputs['backend:'+i]={path,sha256:sha(await readFile(path))};
   return {version:1,configHash:sha(topicText),settings,browser:session.version,frames:total,inputs,
     localReuse:localGroupScope({inputs,settings,browser:session.version,plan,groups:installed.hybridGroups,topicPaths:b.localTopicPaths,
       execution:{timeline,captions:options.captions,presentation:options.presentation},platform:process.platform+':'+process.arch,project})};
 }
 session=await backend.open({width:540,height:960,locale:'en-IN'});
 const initial=await session.install(options),old=await scopeFor(backend,initial,manifest),rows=[];
 for(let i=0;i<10;i++){
   const s=await session.seek(i/settings.fps),state=await session.visualState(),jpeg=await session.capture(spec);
   assert.equal(typeof state,'string','self-contained fixture must expose a state');
   assert.equal(await session.visualState(),state,'capturing must not alter SVG state');
   await writeFile(join(from,String(i).padStart(6,'0')+'.jpg'),jpeg);
   rows.push({i,sha256:sha(jpeg),bytes:jpeg.length,shot:s.shot,caption:s.captionId,transition:s.transition,visualStateSha256:sha(state)});
 }
 await session.seek(2);const oldMiddle=await session.capture({format:'png',scale:1});
 await writeFile(join(from,'manifest.json'),JSON.stringify(old));
 await writeFile(join(from,'frames.jsonl'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
 await session.close();
 const middle=join(project,groups[1].topic),changedText=(await readFile(middle,'utf8')).replace(colors[1],'#bb5533');
 await writeFile(middle,changedText);
 const changedGroups=groups.map((g,i)=>i===1?{...g,sha256:sha(changedText)}:g);
 const changedManifest=JSON.stringify({schema:'video-creator.hybrid',version:1,groups:changedGroups});
 await writeFile(topic,changedManifest);
 const newer=await prepareHybrid({project,topic,plan:'synthetic.json','no-captions':true});
 session=await newer.open({width:540,height:960,locale:'en-IN'});
 const currentInstall=await session.install({...options,topicSource:changedManifest}),current=await scopeFor(newer,currentInstall,changedManifest);
 assert.deepEqual(localReuseRanges(old.localReuse,current.localReuse,5,total),[{group:0,from:2,to:8,probes:[2,4,7]}]);
 const checkpoint={todo:Array.from({length:total},(_,i)=>i),valid:new Map()};
 const verify=async(i,e)=>{
   const s=await session.seek(i/settings.fps),state=await session.visualState();
   return typeof state==='string'&&sha(state)===e.visualStateSha256&&s.shot===e.shot&&s.captionId===e.caption&&s.transition===e.transition&&s.outside.length===0;
 };
 const report=await importCheckpoint({source:from,dest,manifest:current,checkpoint,total,
   local:{verify,probe:async(i,e,bytes)=>await verify(i,e)&&sha(await session.capture(spec))===sha(bytes)}});
 assert.equal(report.imported,6,JSON.stringify(report));assert.deepEqual(report.groups,[0]);
 assert.deepEqual([...checkpoint.valid.keys()],[2,3,4,5,6,7]);
 for(const i of checkpoint.valid.keys()){
   await session.seek(i/settings.fps);
   assert.deepEqual(await session.capture(spec),await readFile(join(dest,String(i).padStart(6,'0')+'.jpg')),'copied JPEG must equal fresh actual capture');
 }
 assert.equal(await session.seek(2).then(s=>s.shot),'shot-1');
 assert.notDeepEqual(await session.capture({format:'png',scale:1}),oldMiddle,'changed group must contain fresh artwork');
 await session.close();
 console.log('O08 actual isolated group transfer and fresh byte comparison passed');
 console.log('Three native styles on one absolute timeline; failed switches and installation cannot reuse stale sessions: passed');
}finally{if(session)await session.close();await rm(project,{recursive:true,force:true});}
