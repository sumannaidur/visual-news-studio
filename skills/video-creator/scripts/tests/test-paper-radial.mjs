// P042.2B: actual Paper backend, synthetic radial transformation, sampled pixels.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {backend} from '../styles/paper-explainer/backend.mjs';
const width=540,height=960;
const timeline={audio:{sample_rate:1000,sample_count:4000},records:[{kind:'phrase',start:0,end:4000,label:'Conceptual shape change.'}]};
const captions={schema:'video-creator.captions',version:1,visible:false,cues:[]};
const topicSource=`(()=>{
  const {sym,f}=paperShotArt,A=paperKit.art,vb='0 0 540 960',cx=270,cy=475;
  // Illustrative radial keys, not a physical model.
  const radii=(a,b)=>Array.from({length:96},(_,i)=>{
    const q=i*Math.PI/48;
    return a*b/Math.hypot(b*Math.cos(q),a*Math.sin(q));
  });
  const shape=A.radialMorph({center:[cx,cy],keys:[{t:.5,radii:radii(190,105)},{t:3.5,radii:radii(105,190)}]});
  const background='<rect width="540" height="960" fill="#e9dfc9"/>'+
    '<rect x="33" y="188" width="474" height="574" rx="16" fill="#c7b89e"/>'+
    '<rect x="39" y="194" width="462" height="562" rx="13" fill="#f5ebd6"/>'+
    '<path d="M55 475H485M270 250V700" stroke="#8a9c99" stroke-width="2" stroke-dasharray="7 8" fill="none"/>';
  globalThis.paperTopic={stageLayout:'final',presentation:{mode:'full-bleed'},shots:[{id:'deform',scene:'deform',start:0}],
    css:'.piece-art {filter:none}',symbols:()=>sym('shape-back',vb,background),
    build(ctx){
      const draw=t=>{
        const s=shape.at(t);
        return '<path d="'+s.d+'" fill="#5799a4" stroke="#345e69" stroke-width="4" stroke-linejoin="round"/>'+
          '<circle cx="270" cy="475" r="65" fill="#bca476" stroke="#8b795b" stroke-width="3"/>'+
          [0,24,48,72].map(i=>{const [x,y]=s.point(i);return '<circle cx="'+f(x)+'" cy="'+f(y)+'" r="7" fill="#e5ad50" stroke="#704e2d" stroke-width="2"/>';}).join('');
      };
      return {scenes:{deform:{objects:[ctx.P('base','shape-back',50,50,100,2,{plate:'exact',flat:true}),
        ctx.dynamic('contour',vb,draw,50,50,100,2,{plate:'exact',flat:true})]}}};
    }};
})();`;
const out=process.argv[2]||process.env.VC_RADIAL_ARTIFACTS;
if(out)await mkdir(out);
const hashes={},samples={};
const points=[[440,475],[270,305],[460,475],[417,475],[375,475],[270,475],[65,265]];
const session=await backend.open({width,height,locale:'en-IN'});
try{
 await session.install({timeline,topicSource,captions});
 for(const [name,t] of [['initial',.5],['middle',2],['final',3.5],['initial-repeat',.5]]){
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
assert.ok(dist(samples.initial[0],samples.final[0])>100,'horizontal contour withdraws');
assert.ok(dist(samples.initial[1],samples.final[1])>100,'vertical contour expands');
const gold=p=>p[0]>180&&p[1]>110&&p[1]<205&&p[2]<120;
assert.ok(gold(samples.initial[2]),'initial anchor on contour');
assert.ok(gold(samples.middle[3]),'intermediate anchor on contour');
assert.ok(gold(samples.final[4]),'final anchor on contour');
assert.ok(Object.values(samples).every(p=>dist(p[5],samples.initial[5])<16&&dist(p[6],samples.initial[6])<16),'static center and background stable');
assert.ok(samples['initial-repeat'].every((p,i)=>dist(p,samples.initial[i])<16),'repeat sampled state stable');
const evidence={width,height,hashes,points,samples,scope:'synthetic sampled-frame radial deformation; no physical simulation or artistic acceptance'};
if(out)await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log('Paper radial transformation browser comparison: passed');
