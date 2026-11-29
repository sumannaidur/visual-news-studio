// P042.1B: real Paper backend, controlled before/after material treatment and a changing water line.
// Synthetic conceptual cross-section, not sourced coastal data or a production quality claim.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {backend} from '../styles/paper-explainer/backend.mjs';

const width=540,height=960;
const timeline={audio:{sample_rate:1000,sample_count:4000},records:[
  {kind:'phrase',start:0,end:4000,label:'Conceptual cross-section.'}]};
const captions={schema:'video-creator.captions',version:1,visible:false,cues:[]};
const topicSource=`(()=>{
  const A=paperKit.art, {sym,f}=paperShotArt;
  const W=540,H=960,vb='0 0 540 960';
  const detail=paperTopicOptions.detail;
  const p=A.profileBands({id:'section-material',detail,
    surface:[[0,420],[65,411],[120,432],[182,477],[239,547],[310,632],[390,698],[465,735],[540,748]],
    bands:[{color:'#c9ad7b',thickness:[35,29,34,24,20,16,14,12,10],material:'grain'},
      {color:'#92705a',thickness:[64,70,90,78,65,50,48,48,44],material:'lamina'},
      {color:'#54483e',thickness:600,material:'plain'}]});
  const plants=[26,86,137].map((x,i)=>{
    const [,y]=p.at(x);
    return '<g transform="translate('+f(x)+' '+f(y)+')" stroke="#455b40" stroke-width="3" stroke-linecap="round" fill="none">'+
      '<path d="M0 0Q-3 -18 -15 -28M0 0Q5 -25 1 -39M0 0Q8 -18 18 -25"/></g>';
  }).join('');
  const rocks=[200,254,302].map((x,i)=>{
    const [,y]=p.at(x);
    return '<path d="M'+f(x-11)+' '+f(y-5)+'q-1 -10 7 -16q10 -4 17 6l4 13Z" fill="#716556" stroke="#4b453d" stroke-width="1.5"/>';
  }).join('');
  const sky=A.sky(W,H,{id:'profile-sky',top:'#42677a',bottom:'#eee1c2'})+
    '<path d="M0 336Q75 293 152 327T308 351T540 328V430H0Z" fill="#a7b7b2" opacity=".52"/>'+
    '<path d="M0 363Q95 342 186 374T374 380T540 368V425H0Z" fill="#819b9b" opacity=".68"/>';
  globalThis.paperTopic={
    stageLayout:'final',presentation:{mode:'full-bleed'},
    shots:[{id:'section',scene:'section',start:0}],
    css:'.piece-art {filter:none}',
    symbols:()=>sym('profile-back',vb,sky)+sym('profile-ground',vb,p.render()+plants+rocks),
    build(ctx){
      const water=t=>{
        const q=Math.max(0,Math.min(1,(t-.5)/3)), y=480+140*q*q*(3-2*q);
        return '<rect y="'+f(y)+'" width="540" height="'+f(H-y)+'" fill="#287b91"/>'+
          '<rect y="'+f(y)+'" width="540" height="4" fill="#a8dfd9"/>'+
          [24,50,82,116].map((d,i)=>'<path d="M0 '+f(y+d)+'Q135 '+f(y+d-4)+' 270 '+f(y+d)+'T540 '+f(y+d)+'" stroke="#90c7c5" stroke-opacity=".38" stroke-width="2" fill="none"/>').join('');
      };
      return {scenes:{section:{objects:[
        ctx.P('sky','profile-back',50,50,100,2,{plate:'exact',flat:true}),
        ctx.dynamic('water',vb,water,50,50,100,2,{plate:'exact',flat:true}),
        ctx.P('terrain','profile-ground',50,50,100,2,{plate:'exact',flat:true})
      ]}}};
    }
  };
})();`;
const out=process.argv[2]||process.env.VC_PROFILE_ARTIFACTS;
if(out)await mkdir(out); // fresh path only, do not overwrite previous diagnostic evidence
const hashes={};
const capture=async(session,t,name)=>{
  assert.deepEqual((await session.inspect(t)).findings,[]);
  assert.deepEqual((await session.seek(t)).outside,[]);
  const png=await session.capture({format:'png',scale:1});
  hashes[name]=createHash('sha256').update(png).digest('hex');
  if(out)await writeFile(join(out,name+'.png'),png,{flag:'wx'});
  return png;
};
const rgb=png=>{
  const result=spawnSync('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-i','pipe:0','-frames:v','1','-threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png,maxBuffer:width*height*3+65536});
  assert.equal(result.status,0,String(result.stderr));
  assert.equal(result.stdout.length,width*height*3);
  return result.stdout;
};
const sample=(pixels,x,y)=>Array.from(pixels.subarray((y*width+x)*3,(y*width+x)*3+3));
const dist=(a,b)=>a.reduce((s,v,i)=>s+Math.abs(v-b[i]),0);
const frames={};
for(const detail of [0,2]){
  const session=await backend.open({width,height,locale:'en-IN'});
  try{
    await session.install({timeline,topicSource,captions,topicOptions:{detail}});
    const prefix=detail?'crafted':'flat';
    frames[prefix]=rgb(await capture(session,.5,prefix+'-high'));
    if(detail){
      frames.mid=rgb(await capture(session,2,'crafted-mid'));
      frames.low=rgb(await capture(session,3.5,'crafted-low'));
      frames.repeat=rgb(await capture(session,.5,'crafted-high-repeat'));
    }
  }finally{await session.close();}
}
// Independent rendered-pixel evidence: the water withdraws from a point above the seabed;
// the stationary land above the water is unchanged between times. Compare broad color
// differences rather than compressed PNG bytes or an unstable exact raster equality.
const points=[[490,555],[490,600],[490,665],[60,480]];
const samples=Object.fromEntries(Object.entries(frames).map(([k,v])=>[k,points.map(([x,y])=>sample(v,x,y))]));
assert.ok(dist(samples.crafted[0],samples.low[0])>80,'upper water sample must become exposed sky');
assert.ok(dist(samples.crafted[1],samples.low[1])>80,'second water sample must become exposed sky');
assert.ok(dist(samples.crafted[2],samples.low[2])<16,'lower water sample remains submerged');
assert.ok(dist(samples.crafted[3],samples.low[3])<16,'land sample remains stationary');
assert.ok(samples.repeat.every((v,i)=>dist(v,samples.crafted[i])<16),'out-of-order seek preserves sampled states');
let changed=0;
for(let i=0;i<frames.flat.length;i+=3){
  if(Math.abs(frames.flat[i]-frames.crafted[i])+Math.abs(frames.flat[i+1]-frames.crafted[i+1])+Math.abs(frames.flat[i+2]-frames.crafted[i+2])>24)changed++;
}
assert.ok(changed>1000,'material detail must change visible pixels');
const evidence={width,height,times:{high:.5,mid:2,low:3.5},hashes,points,samples,detailChangedPixels:changed,scope:'synthetic still-frame diagnostic; no motion/audio or artistic acceptance'};
if(out)await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log('Paper profile browser comparison: passed',JSON.stringify(evidence));
