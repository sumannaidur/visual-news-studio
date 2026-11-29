// P042.2A: a schematic transport route, real Paper browser frames. No physical flow-rate claims.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {backend} from '../styles/paper-explainer/backend.mjs';
const width=540,height=960;
const timeline={audio:{sample_rate:1000,sample_count:5000},records:[{kind:'phrase',start:0,end:5000,label:'Schematic transport.'}]};
const captions={schema:'video-creator.captions',version:1,visible:false,cues:[]};
const topicSource=`(()=>{
 const {sym,f}=paperShotArt,A=paperKit.art,vb='0 0 540 960';
 const r=A.flowPath([[90,300],[300,300],[300,650],[450,650]]);
 const background='<rect width="540" height="960" fill="#e8ddc5"/>'+
   '<rect x="35" y="125" width="470" height="710" rx="18" fill="#bca98a"/>'+
   '<rect x="42" y="132" width="456" height="696" rx="15" fill="#f0e6ce"/>'+
   '<path d="'+r.d+'" stroke="#9b7f5c" stroke-width="80" stroke-linejoin="round" stroke-linecap="round" fill="none"/>'+
   '<path d="'+r.d+'" stroke="#365464" stroke-width="62" stroke-linejoin="round" stroke-linecap="round" fill="none"/>'+
   '<path d="'+r.d+'" stroke="#587e88" stroke-width="45" stroke-linejoin="round" stroke-linecap="round" fill="none"/>'+
   '<path d="M56 262H124V338H56ZM416 612H484V688H416Z" fill="#a6b4af" stroke="#354d54" stroke-width="4"/>'+
   '<circle cx="90" cy="300" r="21" fill="#587e88"/><circle cx="450" cy="650" r="21" fill="#587e88"/>';
 globalThis.paperTopic={stageLayout:'final',presentation:{mode:'full-bleed'},shots:[{id:'route',scene:'route',start:0}],
   css:'.piece-art {filter:none}',symbols:()=>sym('route-base',vb,background),
   build(ctx){
     const draw=t=>r.train(t,{start:.5,speed:200,spacing:100,count:2}).map(p=>
       '<g transform="translate('+f(p.x)+' '+f(p.y)+') rotate('+f(p.angle)+')"><path d="M-11 -7H2V-14L17 0L2 14V7H-11Z" fill="#ffd18a"/></g>').join('');
     return {scenes:{route:{objects:[ctx.P('conduit','route-base',50,50,100,2,{plate:'exact',flat:true}),
       ctx.dynamic('transport',vb,draw,50,50,100,2,{plate:'exact',flat:true})]}}};
   }};
})();`;
const out=process.argv[2]||process.env.VC_FLOW_ARTIFACTS;
if(out)await mkdir(out);
const hashes={},samples={};
const session=await backend.open({width,height,locale:'en-IN'});
const points=[[190,300],[300,390],[300,590],[400,650],[70,500]];
try{
 await session.install({timeline,topicSource,captions});
 for(const [name,t] of [['before',.25],['entry',1],['turn',2],['downstream',3],['exit',4.95],['entry-repeat',1]]){
   assert.deepEqual((await session.inspect(t)).findings,[]);
   assert.deepEqual((await session.seek(t)).outside,[]);
   const png=await session.capture({format:'png',scale:1});
   hashes[name]=createHash('sha256').update(png).digest('hex');
   if(out)await writeFile(join(out,name+'.png'),png,{flag:'wx'});
   const result=spawnSync('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-i','pipe:0','-frames:v','1','-threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png,maxBuffer:width*height*3+65536});
   assert.equal(result.status,0,String(result.stderr));assert.equal(result.stdout.length,width*height*3);
   samples[name]=points.map(([x,y])=>Array.from(result.stdout.subarray((y*width+x)*3,(y*width+x)*3+3)));
 }
}finally{await session.close();}
const dist=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0);
assert.ok(dist(samples.entry[0],samples.before[0])>100,'marker reaches horizontal leg');
assert.ok(dist(samples.turn[1],samples.before[1])>100,'marker reaches vertical leg');
assert.ok(dist(samples.downstream[2],samples.before[2])>100,'marker reaches downstream leg');
assert.ok(samples.exit.every((p,i)=>dist(p,samples.before[i])<16),'markers exit without accumulation');
assert.ok(samples['entry-repeat'].every((p,i)=>dist(p,samples.entry[i])<16),'repeat sample stable');
assert.ok(Object.values(samples).every(p=>dist(p[4],samples.before[4])<16),'static background remains unchanged');
const evidence={width,height,hashes,points,samples,scope:'synthetic sampled-frame transport test, not continuous motion or physical simulation'};
if(out)await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log('Paper transport browser comparison: passed');
