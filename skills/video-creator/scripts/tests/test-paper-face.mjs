// P042.4A: rendered abstract expression-channel markers; no lip-sync or natural acting claim.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {backend} from '../styles/paper-explainer/backend.mjs';
const width=540,height=960;
const timeline={audio:{sample_rate:1000,sample_count:4000},records:[{kind:'phrase',start:0,end:4000,label:'Synthetic face performance.'}]};
const captions={schema:'video-creator.captions',version:1,visible:false,cues:[]};
const topicSource=`(()=>{
  const A=paperKit.art,{f}=paperShotArt,vb='0 0 540 960';
  const actor={body:'',headAt(face){
    // Abstract channel probes, not a face or a reusable illustrated subject.
    return '<rect x="126" y="56" width="80" height="88" fill="#465b67"/>'+
      '<circle cx="'+(154+12*face.gazeX)+'" cy="'+(85+8*face.gazeY)+'" r="9" fill="#ebbd55" opacity="'+(1-face.lidLeft)+'"/>'+
      '<rect x="149" y="108" width="'+(25+9*face.smile)+'" height="'+(5+20*face.mouthOpen)+'" fill="#e7e5cf"/>';
  }};
  const perf=A.characterPerformance({tracks:{
    gazeX:[[0,0],[1,1],[3,0]],gazeY:[[0,0],[1,-1],[3,0]],
    browLeft:[[0,0],[1,1],[3,0]],smile:[[0,0],[1,-.5],[3,1]],
    mouthOpen:[[0,0],[1,.2],[3,.6]]},
    blinks:[{t:1.5,close:.08,hold:.10,open:.12}],
    gestures:{head:[[0,0],[1,-12],[3,5]]}});
  globalThis.paperTopic={stageLayout:'final',presentation:{mode:'full-bleed'},
    shots:[{id:'face',scene:'face',start:0}],css:'.piece-art {filter:none}',
    build(ctx){
      const draw=t=>{
        const p=perf.at(t),angle=p.pose.head.angle;
        return '<rect width="540" height="960" fill="#d8cbb0"/>'+
          '<g transform="translate(-120 100) scale(2.5)">'+actor.body+
          '<g transform="rotate('+f(angle)+' 156 168)">'+actor.headAt(p.face,{id:'review-face'})+'</g></g>';
      };
      return {scenes:{face:{objects:[ctx.dynamic('performer',vb,draw,50,50,100,2,{plate:'exact',flat:true})]}}};
    }};
})();`;
const out=process.argv[2]||process.env.VC_FACE_ARTIFACTS;
if(out)await mkdir(out);
const hashes={},frames={};
const session=await backend.open({width,height,locale:'en-IN'});
try{
 await session.install({timeline,topicSource,captions});
 for(const [name,t] of [['neutral',0],['look',1],['blink',1.64],['smile',3],['neutral-repeat',0]]){
   assert.deepEqual((await session.inspect(t)).findings,[]);
   assert.deepEqual((await session.seek(t)).outside,[]);
   const png=await session.capture({format:'png',scale:1});
   hashes[name]=createHash('sha256').update(png).digest('hex');
   if(out)await writeFile(join(out,name+'.png'),png,{flag:'wx'});
   const r=spawnSync('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-i','pipe:0','-frames:v','1','-threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png,maxBuffer:width*height*3+65536});
   assert.equal(r.status,0,String(r.stderr));assert.equal(r.stdout.length,width*height*3);
   frames[name]=r.stdout;
 }
}finally{await session.close();}
const difference=(a,b)=>{let n=0;for(let y=220;y<465;y++)for(let x=160;x<425;x++){const i=(y*width+x)*3;if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>35)n++;}return n;};
const changes={look:difference(frames.neutral,frames.look),blink:difference(frames.look,frames.blink),smile:difference(frames.neutral,frames.smile),repeat:difference(frames.neutral,frames['neutral-repeat'])};
assert.ok(changes.look>100&&changes.blink>100&&changes.smile>100,'visible face changes');
assert.ok(changes.repeat<100,'repeat sampled face stable');
const evidence={width,height,hashes,changes,scope:'synthetic expression-channel marker samples; no acting or lip-sync acceptance'};
if(out)await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log('Paper expressive head browser comparison: passed');
