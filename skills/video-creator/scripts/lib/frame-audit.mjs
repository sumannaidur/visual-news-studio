// RC.20 pixel-grounded review audit. Measures decoded preview pixels at the exact
// storyboard sample frames and reports conditions that a declared review must
// resolve or repair. It never judges artistic quality or meaning; it only finds
// measurable contradictions and defect candidates:
//   - sparse-composition: most of the stage area carries no visual information;
//   - blank-frame: a sampled stage area is (nearly) uniform;
//   - static action: a declared action beat or action-mode speech window whose
//     sampled frames do not change, so "distinct observed states" cannot be true.
// The audit is deterministic for one decoder and is re-derived by the verifier
// before a full-scale render, so an edited or invented audit is rejected.
import {spawn,spawnSync} from 'node:child_process';

export const FRAME_AUDIT_SCHEMA='video-creator.preview-frame-audit';
export const FRAME_AUDIT_VERSION=1;
// Named, documented constants (see references/quality-review.md#pixel-grounded-review).
export const THRESHOLDS=Object.freeze({
 grid:8,                 // 8x8 tiles over the 96x96 stage sample
 flatTileStd:2.5,        // gray-level standard deviation below which a tile is empty
 sparseFraction:.6,      // window median empty-tile share that needs a resolution
 blankFraction:.985,     // a sample this empty is a blank frame candidate
 staticMeanDiff:.6,      // mean absolute gray difference treated as "unchanged"
 staticChangedShare:.004,// share of pixels changing by more than 12 levels
 maxSparseShare:.4       // justified sparse windows may cover at most this share of the film
});
export const REGION='central 68% of frame height starting 8% from top (excludes title bar and caption band), 96x96 gray';
const W=96,H=96,SIZE=W*H;

function tileStats(frame){
 const g=THRESHOLDS.grid,tw=W/g,th=H/g;let empty=0;
 for(let ty=0;ty<g;ty++)for(let tx=0;tx<g;tx++){
  let s=0,s2=0,n=0;
  for(let y=ty*th;y<(ty+1)*th;y++)for(let x=tx*tw;x<(tx+1)*tw;x++){const v=frame[y*W+x];s+=v;s2+=v*v;n++;}
  const mean=s/n,std=Math.sqrt(Math.max(0,s2/n-mean*mean));
  if(std<THRESHOLDS.flatTileStd)empty++;
 }
 return empty/(g*g);
}
function difference(a,b){
 let sum=0,changed=0;
 for(let i=0;i<SIZE;i++){const d=Math.abs(a[i]-b[i]);sum+=d;if(d>12)changed++;}
 return {meanDiff:sum/SIZE,changedShare:changed/SIZE};
}
const unchanged=d=>d.meanDiff<THRESHOLDS.staticMeanDiff&&d.changedShare<THRESHOLDS.staticChangedShare;
const round=v=>Math.round(v*1e4)/1e4;

// Select original decoded frame indices before scaling and pipe transfer.
// Keep the fallback for dense/long expressions (including Windows argv limits).
// Both paths keep the same crop, scale, pixel format and original frame clock.
export function sampleSelection(wanted,{selective=true}={}){
 const ids=[...new Set(wanted)].sort((a,b)=>a-b);
 if(ids.some(i=>!Number.isSafeInteger(i)||i<0))throw Error('invalid frame sample index');
 if(!selective||!ids.length||ids.length===ids.at(-1)+1)return {ids,filter:null};
 const runs=[];
 for(const i of ids){
  const r=runs.at(-1);
  if(r&&i===r[1]+1)r[1]=i;else runs.push([i,i]);
 }
 // A flat sum of 100+ terms can exhaust FFmpeg's expression parser even
 // below the Windows command-line limit. Keep the expression tree shallow.
 const terms=runs.map(([a,b])=>a===b?'eq(n,'+a+')':'between(n,'+a+','+b+')');
 function sum(lo,hi){
  if(hi-lo===1)return terms[lo];
  const mid=Math.floor((lo+hi)/2);
  return '('+sum(lo,mid)+'+'+sum(mid,hi)+')';
 }
 const expression=sum(0,terms.length);
 return {ids,filter:expression.length<=12000?"select='"+expression+"'":null};
}
// Modern FFmpeg uses fps_mode. Older Linux builds still require vsync.
const clockOptions=new Map();
export function passthroughArgs(ffmpeg='ffmpeg'){
 if(!clockOptions.has(ffmpeg)){
  const probe=spawnSync(ffmpeg,['-hide_banner','-h','full'],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,timeout:15000});
  if(probe.status!==0)throw Error('unable to inspect FFmpeg timing options: '+(probe.error?.message??probe.status));
  const help=probe.stdout+probe.stderr;
  if(help.includes('-fps_mode'))clockOptions.set(ffmpeg,['-fps_mode','passthrough']);
  else if(help.includes('-vsync'))clockOptions.set(ffmpeg,['-vsync','0']);
  else throw Error('FFmpeg needs fps_mode or vsync for exact sampling');
 }
 return clockOptions.get(ffmpeg);
}
export async function decodeFrames(video,wanted,{ffmpeg='ffmpeg',fullFrame=false,format='gray',selective=true}={}){
 if(!['gray','rgb24'].includes(format)||typeof fullFrame!=='boolean')throw Error('unsupported frame sample format');
 const bytes=SIZE*(format==='rgb24'?3:1);
 const selection=sampleSelection(wanted,{selective}),ids=selection.ids,need=new Set(ids),frames=new Map();
 if(!need.size)return frames;
 const last=ids.at(-1);
 const filter=(selection.filter?selection.filter+',':'')+(fullFrame?'':'crop=iw:ih*0.68:0:ih*0.08,')+'scale=96:96:flags=area,format='+format;
 const args=['-nostdin','-v','error','-i',video,'-an','-vf',filter,...passthroughArgs(ffmpeg),
  ...(selection.filter?['-frames:v',String(ids.length)]:[]),'-f','rawvideo','-pix_fmt',format,'-threads','1','pipe:1'];
 await new Promise((resolve,reject)=>{
  const proc=spawn(ffmpeg,args,{stdio:['ignore','pipe','pipe'],windowsHide:true});
  let index=0,pending=Buffer.alloc(0),err='',done=false;
  proc.stderr.on('data',d=>{err=(err+d).slice(-2000);});
  proc.stdout.on('data',chunk=>{
   if(done)return;
   pending=pending.length?Buffer.concat([pending,chunk]):chunk;
   while(pending.length>=bytes){
    const original=selection.filter?ids[index]:index;
    if(need.has(original))frames.set(original,Uint8Array.from(pending.subarray(0,bytes)));
    pending=pending.subarray(bytes);index++;
    if(!selection.filter&&index>last){done=true;proc.kill();break;}
   }
  });
  proc.on('error',reject);
  proc.on('close',code=>{
   if(done||code===0)resolve();else reject(new Error('frame audit decode failed: '+err.trim()));
  });
 });
 const missing=[...need].filter(i=>!frames.has(i));
 if(missing.length)throw new Error('frame audit could not decode sampled frames: '+missing.slice(0,5).join(', '));
 return frames;
}

// Look beyond frame-to-frame motion. Compare with a fixed anchor so that
// cumulative movement can end a run. A small actor, camera drift or a quiet
// evidence hold can all be legitimate. These are reviewer cues only.
export function similarStaging(ids,frames,fps){
 if(!Number.isFinite(fps)||fps<=0)return [];
 const spans=[];
 let first,last,count=0;
 function flush(){
  if(count>=4 && last-first>=5*fps)
   spans.push({start:round(first/fps),end:round(last/fps),samples:count});
 }
 for(const id of [...new Set(ids)].sort((a,b)=>a-b)){
  if(count){
   const delta=difference(frames.get(first),frames.get(id));
   if(id-last>2.1*fps || delta.meanDiff>15 || delta.changedShare>.30){
    flush();
    count=0;
   }
  }
  if(!count)first=id;
  last=id;
  count++;
 }
 flush();
 return spans;
}

// Pure measurement over decoded frames, separated for tests and re-derivation.
export function measureStoryboard(board,frames){
 const rows=board.pages.flatMap(p=>p.rows??[]),actionRows=(board.actionPages??[]).flatMap(p=>p.rows??[]);
 const get=i=>{const f=frames.get(i);if(!f)throw new Error('missing decoded frame '+i);return f;};
 const empties=new Map();
 const emptyOf=i=>{if(!empties.has(i))empties.set(i,tileStats(get(i)));return empties.get(i);};
 const windows=rows.map((row,i)=>{
  const ids=row.samples.map(s=>s.frame),e=ids.map(emptyOf),sorted=[...e].sort((a,b)=>a-b);
  const distinct=new Set(ids).size;
  const d=difference(get(ids[0]),get(ids[2])),mid=difference(get(ids[0]),get(ids[1]));
  return {window:i+1,start:row.start,end:row.end,phrase:row.phrase??null,frames:ids,emptyFraction:round(sorted[1]),maxEmptyFraction:round(sorted[2]),
   change:{meanDiff:round(Math.max(d.meanDiff,mid.meanDiff)),changedShare:round(Math.max(d.changedShare,mid.changedShare))},
   static:distinct>=2&&unchanged(d)&&unchanged(mid)};
 });
 const actions=actionRows.map(row=>{
  const [a,b,c]=row.samples.map(s=>get(s.frame));
  const ab=difference(a,b),bc=difference(b,c),ac=difference(a,c);
  const strongest=[ab,bc,ac].reduce((m,d)=>d.meanDiff>m.meanDiff?d:m);
  return {beat:row.beat,start:row.start,end:row.end,frames:row.samples.map(s=>s.frame),change:{meanDiff:round(strongest.meanDiff),changedShare:round(strongest.changedShare)},
   static:unchanged(ab)&&unchanged(bc)&&unchanged(ac)};
 });
 const findings=[];
 let run=null;
 const close=()=>{if(run){findings.push({id:'sparse-'+String(findings.filter(f=>f.kind==='sparse-composition').length+1).padStart(3,'0'),kind:'sparse-composition',
  windows:run.windows,start:run.start,end:run.end,emptyFraction:round(run.max),opening:run.windows[0]===1,ending:run.windows.at(-1)===windows.length});run=null;}};
 for(const w of windows){
  if(w.emptyFraction>=THRESHOLDS.sparseFraction){
   if(run&&run.windows.at(-1)===w.window-1){run.windows.push(w.window);run.end=w.end;run.max=Math.max(run.max,w.emptyFraction);}
   else{close();run={windows:[w.window],start:w.start,end:w.end,max:w.emptyFraction};}
  }else close();
 }
 close();
 const blank=new Set();
 for(const w of windows)w.frames.forEach(f=>{if(emptyOf(f)>=THRESHOLDS.blankFraction&&!blank.has(f)){blank.add(f);
  findings.push({id:'blank-'+String([...blank].length).padStart(3,'0'),kind:'blank-frame',frame:f,seconds:round(f/board.fps),window:w.window,emptyFraction:round(emptyOf(f))});}});
 for(const row of actions)for(const frame of row.frames){
  if(emptyOf(frame)>=THRESHOLDS.blankFraction&&!blank.has(frame)){
   blank.add(frame);
   findings.push({id:'blank-'+String(blank.size).padStart(3,'0'),kind:'blank-frame',frame,seconds:round(frame/board.fps),beat:row.beat,emptyFraction:round(emptyOf(frame))});
  }
 }
 const sparseSeconds=findings.filter(f=>f.kind==='sparse-composition').reduce((s,f)=>s+(f.end-f.start),0);
 const total=rows.length?rows.at(-1).end-rows[0].start:0;
 return {windows,actions,findings,similarStaging:similarStaging(windows.flatMap(w=>w.frames),frames,board.fps),sparseShare:total>0?round(sparseSeconds/total):0};
}

export async function auditPreviewFrames({video,videoSha256,board,boardSha256,ffmpeg}){
 if(board?.schema!=='video-creator.preview-storyboard'||board.videoSha256!==videoSha256)throw new Error('frame audit requires the storyboard of this exact preview video');
 const ids=[...board.pages.flatMap(p=>p.rows??[]),...(board.actionPages??[]).flatMap(p=>p.rows??[])].flatMap(r=>r.samples.map(s=>s.frame));
 const frames=await decodeFrames(video,ids,{ffmpeg});
 const m=measureStoryboard(board,frames);
 return {schema:FRAME_AUDIT_SCHEMA,version:FRAME_AUDIT_VERSION,status:'advisory-only',videoSha256,storyboardSha256:boardSha256,fps:board.fps,
  region:REGION,thresholds:THRESHOLDS,...m,
  limitations:'Measured pixels only. Detects near-empty stage areas, blank frames and unchanged sampled action states. It cannot establish meaning, accuracy, recognisable subjects or artistic quality; those still need direct inspection.'};
}

// Compare a pinned audit with a fresh re-derivation. Decoding is deterministic for one
// decoder build; only measured values are compared with a tiny tolerance.
export function sameAudit(pinned,fresh){
 const key=a=>JSON.stringify({w:a.windows.map(w=>[w.window,w.frames,w.static,w.emptyFraction>=THRESHOLDS.sparseFraction]),
  a:a.actions.map(x=>[x.beat,x.frames,x.static]),f:a.findings.map(f=>[f.id,f.kind,f.windows??f.frame])});
 if(key(pinned)!==key(fresh))return false;
 const close=(x,y)=>Math.abs(x-y)<=.02;
 return pinned.windows.every((w,i)=>close(w.emptyFraction,fresh.windows[i].emptyFraction))&&close(pinned.sparseShare,fresh.sparseShare);
}
