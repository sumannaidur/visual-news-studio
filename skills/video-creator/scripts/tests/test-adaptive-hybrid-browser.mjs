// Native smoke test: three actual backends on a shared clock. Synthetic shapes only.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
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
 const installed=await session.install({timeline,topicSource:manifest,plan,presentation:'full-bleed',captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
 assert.deepEqual(installed.shots.map(s=>s.style),styles);assert.equal(installed.duration,6);
 const capture=async(t,id)=>{const state=await session.seek(t);assert.equal(state.shot,id);assert.equal(state.transition,null);assert.deepEqual(state.outside,[]);return session.capture({format:'png',scale:1});};
 const a=await capture(1,'shot-0'),b=await capture(2,'shot-1'),c=await capture(4,'shot-2');
 assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);
 assert.deepEqual(await capture(1,'shot-0'),a);
 for(const [t,id] of [[.2,'shot-0'],[3,'shot-1'],[5,'shot-2']]){const r=await session.inspect(t);assert.equal(r.shot,id);assert.deepEqual(r.findings,[]);}
 console.log('Three native styles on one absolute timeline: passed');
}finally{if(session)await session.close();await rm(project,{recursive:true,force:true});}
