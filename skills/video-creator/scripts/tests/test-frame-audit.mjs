// RC.20 pixel-grounded review audit on actual encoded frames (Node + FFmpeg).
// Measurement only: proves the audit sees empty stages and unchanged actions, not artistic quality.
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {auditPreviewFrames,measureStoryboard,similarStaging,sameAudit,THRESHOLDS,decodeFrames,sampleSelection} from '../lib/frame-audit.mjs';

const dir=await mkdtemp(join(tmpdir(),'vc-frame-audit-'));
try{
 const video=join(dir,'preview.mp4'),fps=30;
 // 0-2 s: a plain pale stage (empty composition, unchanged); 2-4 s: a detailed moving test pattern.
 const made=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','color=c=0xf4efe4:s=180x320:r=30:d=2','-f','lavfi','-i','testsrc2=s=180x320:r=30:d=2',
  '-filter_complex','[0:v][1:v]concat=n=2:v=1:a=0,format=yuv420p[v]','-map','[v]','-c:v','libx264','-preset','veryfast','-crf','18',video],{encoding:'utf8'});
 assert.equal(made.status,0,made.stderr);
 const bytes=await readFile(video),videoSha=createHash('sha256').update(bytes).digest('hex');
 const row=(start,end,phrase)=>({start,end,phrase,text:phrase?'phrase '+phrase:'',samples:[.05,.5,.95].map(u=>{const f=Math.floor((start+(end-start)*u)*fps);return {requestedSeconds:start+(end-start)*u,frame:f,frameSeconds:f/fps};}),distinctFrames:3});
 const board={schema:'video-creator.preview-storyboard',version:1,status:'captured-not-reviewed',videoSha256:videoSha,evidenceSha256:'e'.repeat(64),fps,frames:120,windows:2,
  pages:[{file:'sheet-001.png',sha256:'1'.repeat(64),rows:[row(0,2,1),row(2,4,2)]}],
  actionPages:[{file:'action-001.png',sha256:'2'.repeat(64),rows:[{beat:'lift-static',start:.2,end:1.8,samples:[6,30,52].map(f=>({frame:f,frameSeconds:f/fps}))},
   {beat:'turn-moving',start:2.2,end:3.8,samples:[68,90,112].map(f=>({frame:f,frameSeconds:f/fps}))}]}]};
 // More than 100 noncontiguous terms in a real FFmpeg select expression.
 const longVideo=join(dir,'long.mp4');
 const fixture=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=96x96:r=30:d=10','-c:v','libx264','-threads','1',longVideo],{encoding:'utf8'});
 assert.equal(fixture.status,0,fixture.stderr);
 const many=Array.from({length:135},(_,i)=>i*2);
 assert.deepEqual(await decodeFrames(longVideo,many),await decodeFrames(longVideo,many,{selective:false}));
 const wanted=[119,0,60,1,2,60,117];
 for(const opts of [{},{fullFrame:true,format:'rgb24'}]){
  const selected=await decodeFrames(video,wanted,opts),baseline=await decodeFrames(video,wanted,{...opts,selective:false});
  assert.deepEqual(selected,baseline,'selected original frame pixels must match sequential transfer');
 }
 assert.deepEqual(sampleSelection(wanted).ids,[0,1,2,60,117,119]);
 assert.match(sampleSelection(wanted).filter,/between\(n,0,2\)/);
 assert.equal(sampleSelection([0,1,2]).filter,null);
 assert.equal(sampleSelection(Array.from({length:3000},(_,i)=>i*2)).filter,null);
 assert.throws(()=>sampleSelection([-1]),/invalid frame/);
 await assert.rejects(decodeFrames(video,[120]),/could not decode/);
 const audit=await auditPreviewFrames({video,videoSha256:videoSha,board,boardSha256:'b'.repeat(64)});
 assert.equal(audit.schema,'video-creator.preview-frame-audit');
 assert.equal(audit.windows.length,2);
 assert.ok(audit.windows[0].emptyFraction>=THRESHOLDS.sparseFraction,'empty first window measured');
 assert.ok(audit.windows[1].emptyFraction<THRESHOLDS.sparseFraction,'detailed second window measured');
 assert.equal(audit.windows[0].static,true);
 assert.equal(audit.windows[1].static,false);
 assert.deepEqual(audit.actions.map(a=>[a.beat,a.static]),[['lift-static',true],['turn-moving',false]]);
 const kinds=audit.findings.map(f=>f.kind);
 assert.ok(kinds.includes('sparse-composition'));
 assert.ok(kinds.includes('blank-frame'));
 const sparse=audit.findings.find(f=>f.kind==='sparse-composition');
 assert.deepEqual(sparse.windows,[1]);
 assert.equal(sparse.opening,true);
 assert.equal(audit.sparseShare,.5);
 // Deterministic re-derivation matches; an edited audit does not.
 const again=await auditPreviewFrames({video,videoSha256:videoSha,board,boardSha256:'b'.repeat(64)});
 assert.ok(sameAudit(audit,again));
 assert.equal(sameAudit({...audit,actions:audit.actions.map(a=>({...a,static:false}))},again),false);
 assert.equal(sameAudit({...audit,findings:[]},again),false);
 // A storyboard of another video is refused.
 await assert.rejects(auditPreviewFrames({video,videoSha256:'0'.repeat(64),board,boardSha256:'b'.repeat(64)}),/exact preview video/);
 // Pure measurement on synthetic frames: a uniform frame is blank, noise is not.
 const flat=new Uint8Array(96*96).fill(200),noise=Uint8Array.from({length:96*96},(_,i)=>(i*7919)%251);
 const m=measureStoryboard({fps:30,pages:[{rows:[{start:0,end:1,samples:[{frame:0},{frame:1},{frame:2}]}]}],actionPages:[]},new Map([[0,flat],[1,flat],[2,noise]]));
 assert.equal(m.windows[0].emptyFraction,1);
 assert.equal(m.windows[0].static,false);
 console.log('frame audit: empty stage, blank frame, unchanged and moving actions measured from encoded pixels; re-derivation enforced');
}finally{await rm(dir,{recursive:true,force:true});}

{
 const flat=new Uint8Array(96*96).fill(200),noise=Uint8Array.from({length:96*96},(_,i)=>(i*7919)%251);
 const result=measureStoryboard({fps:30,pages:[{rows:[{start:0,end:1,samples:[{frame:0},{frame:1},{frame:2}]}]}],actionPages:[{rows:[{beat:'hidden-blank',start:0,end:1,samples:[{frame:0},{frame:3},{frame:2}]}]}]},new Map([[0,noise],[1,noise],[2,noise],[3,flat]]));
 assert.ok(result.findings.some(f=>f.kind==='blank-frame'&&f.frame===3&&f.beat==='hidden-blank'));
}

{
 const frames=new Map();
 for(let t=0;t<=11;t++){
  const pixels=new Uint8Array(96*96).fill(t<6?60:180);
  pixels.fill(25,0,100*t); // small movement over the same composition
  frames.set(t*30,pixels);
 }
 const ids=[...frames.keys()];
 assert.deepEqual(similarStaging(ids,frames,30),[{start:0,end:5,samples:6},{start:6,end:11,samples:6}]);
 assert.deepEqual(similarStaging([0,0,30,120,150],frames,30),[]);
 assert.deepEqual(similarStaging([],frames,30),[]);
}
