// Resolve actual narration evidence and optional amplitude sidecar, then pin both into render inputs.
import {readFile,realpath,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
export const narrationDataSource=fileURLToPath(import.meta.url);
const hash=b=>createHash('sha256').update(b).digest('hex');
const fail=m=>{throw Error('narration-data: '+m)};
export async function loadNarrationData({args,timeline}){
 const root=await realpath(args.project),sources={};
 const local=async p=>{const x=await realpath(resolve(root,p)),rel=relative(root,x);if(!rel||rel==='..'||rel.startsWith('..'+sep)||isAbsolute(rel))fail('path outside project');return x;};
 const read=async (p,key)=>{
  const file=await local(p);
  if((await stat(file)).size>8*1024*1024)fail('oversized '+key);
  const raw=await readFile(file);sources[key]={path:file,sha256:hash(raw)};
  return JSON.parse(raw.toString('utf8'));
 };
 const ep=resolve(root,'narration/narration-evidence.json'),vp=resolve(root,'visual/vocal-activity.json');
 if(!existsSync(ep)){if(existsSync(vp))fail('vocal data without narration evidence');return {data:null,sources};}
 const e=await read(ep,'narration-evidence'),c=e.combined,a=timeline.audio,rate=a.sample_rate,count=a.sample_count;
 if(e.stage!=='narration'||e.passed!==true||e.integrity!==true||!c||c.sha256!==a.sha256||c.run_id!==timeline.run_id||await local(c.timeline)!==await realpath(args.timeline)||await local(c.wav)!==await local(a.path))fail('stale or unsuccessful narration evidence');
 const turns=e.speaker_turns??[];
 if(!Array.isArray(turns)||turns.length>1024)fail('invalid speaker turns');
 if(turns.length){
  if(e.speaker_turn_sample_rate!==rate||turns.length!==timeline.segments?.length||turns.length!==e.segments?.length)fail('speaker clock mismatch');
  let last=0;
  for(let i=0;i<turns.length;i++){
   const w=turns[i],seg=timeline.segments[i],report=e.segments[i],route=e.speakers?.[w.speaker];
   if(!route||typeof w.speaker!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(w.speaker)||w.segment!==seg.id||w.segment!==report.id||w.speaker!==report.speaker||!['provider','voice','locale'].every(k=>typeof route[k]==='string'&&route[k]&&route[k]===w[k]&&route[k]===report[k])||!Number.isSafeInteger(w.start)||!Number.isSafeInteger(w.end)||w.start<last||w.end<=w.start||w.end>count||w.start!==seg.offset_samples||w.end-w.start!==seg.sample_count||report.sha256!==seg.audio.sha256||report.run_id!==seg.run_id)fail('speaker turn mismatch');
   last=w.end;
  }
 }
 let tracks=[];
 if(existsSync(vp)){
  const v=await read(vp,'vocal-activity'),timelineHash=hash(await readFile(args.timeline));
  if(v.schema!=='video-creator.vocal-activity'||v.version!==1||v.audioSha256!==a.sha256||v.timelineSha256!==timelineHash||v.narrationEvidenceSha256!==sources['narration-evidence'].sha256||v.runId!==timeline.run_id||!Array.isArray(v.tracks)||!turns.length||v.tracks.length!==turns.length)fail('stale vocal activity');
  tracks=v.tracks;
  for(let i=0;i<tracks.length;i++){
   const t=tracks[i],w=turns[i];
   if(t.speaker!==w.speaker||t.segment!==w.segment||t.startSample!==w.start||t.endSample!==w.end||t.sampleRate!==rate||!Number.isSafeInteger(t.hop)||t.hop/rate<.01||t.hop/rate>.05||!Array.isArray(t.values)||t.values.length!==Math.ceil((w.end-w.start)/t.hop)||t.values.length>15000||t.values.some(v=>!Number.isFinite(v)||v<0||v>1))fail('vocal track mismatch');
  }
 }
 return {data:{turns,tracks},sources};
}
