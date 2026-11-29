// P042.3A: real packaged backend, one 4-second 12fps silent cinematic diagnostic.
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,writeFile,rm,copyFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {backend} from '../styles/paper-explainer/backend.mjs';
const width=540,height=960,fps=12,count=48;
const timeline={audio:{sample_rate:1000,sample_count:4000},records:[{kind:'phrase',start:0,end:4000,label:'Courtyard.'}]};
const captions={schema:'video-creator.captions',version:1,visible:false,cues:[]};
const topicSource=await readFile(new URL('./fixtures/cinematic-courtyard-topic.js',import.meta.url),'utf8');
const out=process.argv[2]||process.env.VC_COURTYARD_ARTIFACTS;
if(out)await mkdir(out);
const scratch=await mkdtemp(join(tmpdir(),'vc-courtyard-'));
const run=(cmd,args,opts={})=>{const p=spawnSync(cmd,args,{maxBuffer:width*height*3+65536,...opts});assert.equal(p.status,0,String(p.stderr||p.error));return p.stdout;};
const rgb=png=>run('ffmpeg',['-v','error','-threads','1','-f','image2pipe','-i','pipe:0','-frames:v','1','-threads','1','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{input:png});
const delta=(a,b)=>{assert.equal(a.length,width*height*3);assert.equal(a.length,b.length);let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/a.length;};
const hashes={},selected={};
const pin=(name,png)=>{hashes[name]=createHash('sha256').update(png).digest('hex');selected[name]=png;};
try{
 const session=await backend.open({width,height,locale:'en-IN'});
 try{
   await session.install({timeline,topicSource,captions});
   for(let i=0;i<count;i++){
     const t=i/fps;
     assert.deepEqual((await session.inspect(t)).findings,[],'frame '+i);
     assert.deepEqual((await session.seek(t)).outside,[],'frame '+i);
     const png=await session.capture({format:'png',scale:1});
     await writeFile(join(scratch,'frame-'+String(i).padStart(3,'0')+'.png'),png,{flag:'wx'});
     if(i===0)pin('wide',png);if(i===24)pin('mid',png);if(i===47)pin('close',png);
   }
   await session.seek(0);pin('wide-repeat',await session.capture({format:'png',scale:1}));
 }finally{await session.close();}
 const wide=rgb(selected.wide),close=rgb(selected.close),repeat=rgb(selected['wide-repeat']);
 const viewpointDelta=delta(wide,close),repeatDelta=delta(wide,repeat);
 assert.ok(viewpointDelta>5,'camera movement must visibly change the scene');
 assert.ok(repeatDelta<3,'returning to the initial view must remain visually stable');
 const video=join(scratch,'courtyard.mp4');
 run('ffmpeg',['-v','error','-y','-framerate',String(fps),'-i',join(scratch,'frame-%03d.png'),'-frames:v',String(count),'-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-movflags','+faststart',video]);
 const media=JSON.parse(run('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,nb_frames,r_frame_rate','-of','json',video]).toString()).streams[0];
 assert.equal(media.width,width);assert.equal(media.height,height);assert.equal(Number(media.nb_frames),count);assert.equal(media.r_frame_rate,'12/1');
 run('ffmpeg',['-v','error','-xerror','-i',video,'-f','null','-']);
 const evidence={width,height,fps,count,hashes,viewpointDelta,repeatDelta,videoSha256:createHash('sha256').update(await readFile(video)).digest('hex'),scope:'synthetic silent diagnostic; sampled geometry and visual change, not artistic acceptance'};
 if(out){for(const [name,png] of Object.entries(selected))await writeFile(join(out,name+'.png'),png,{flag:'wx'});await copyFile(video,join(out,'courtyard.mp4'));await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});}
 console.log('Paper cinematic courtyard: passed',JSON.stringify(evidence));
}finally{await rm(scratch,{recursive:true,force:true});}
