// Bounded decoded-media checks; local records do not prove human perception.
import {readFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
const sha=b=>createHash('sha256').update(b).digest('hex');
const fail=m=>{throw Error('native evidence: '+m)};
const SIZE=96*96*3,validHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
export function nonuniformRgb(bytes){
 if(bytes.length!==SIZE)fail('invalid decoded RGB sample');
 for(let i=3;i<bytes.length;i+=3)if(bytes[i]!==bytes[0]||bytes[i+1]!==bytes[1]||bytes[i+2]!==bytes[2])return true;
 return false;
}
// Detect actual supported flags, not version strings: vendor builds vary.
export function sampleSyncArgs(help){
 if(/^[ \t]*-fps_mode(?=\[|[:\s=]|$)/m.test(help))return ['-fps_mode','passthrough'];
 if(/^[ \t]*-vsync(?=\[|[:\s=]|$)/m.test(help))return ['-vsync','0'];
 fail('FFmpeg does not advertise fps_mode or vsync; exact selected-frame decoding requires passthrough support');
}
let cachedSampleSync;
function ffmpegSampleSync(){
 if(cachedSampleSync)return cachedSampleSync;
 const probe=spawnSync('ffmpeg',['-hide_banner','-h','full'],{encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024,windowsHide:true});
 if(probe.status!==0)fail('could not inspect FFmpeg capabilities: '+String(probe.error??probe.stderr??'').slice(0,300));
 cachedSampleSync=sampleSyncArgs((probe.stdout??'')+'\n'+(probe.stderr??''));
 return cachedSampleSync;
}
export function inspectPixels(file,{videoFrames=null}={}){
 let filter='scale=96:96:flags=area,format=rgb24',n=1;
 if(videoFrames!==null){
  if(!Number.isSafeInteger(videoFrames)||videoFrames<1||videoFrames>721)fail('invalid bounded window frame count');
  const picks=[...new Set([0,Math.floor((videoFrames-1)/2),videoFrames-1])];n=picks.length;
  filter="select='"+picks.map(i=>'eq(n,'+i+')').join('+')+"',crop=iw:ih*0.68:0:ih*0.08,"+filter;
 }
 const r=spawnSync('ffmpeg',['-nostdin','-v','error','-i',file,'-an','-vf',filter,...(videoFrames===null?[]:ffmpegSampleSync()),'-frames:v',String(n),'-f','rawvideo','-pix_fmt','rgb24','-threads','1','pipe:1'],{timeout:60000,maxBuffer:SIZE*n+65536,windowsHide:true});
 if(r.status!==0||r.stdout?.length!==SIZE*n)fail('could not decode actual samples: '+String(r.stderr??r.error??'').slice(0,300));
 for(let i=0;i<n;i++)if(!nonuniformRgb(r.stdout.subarray(i*SIZE,(i+1)*SIZE)))fail('uniform/blank decoded sample '+(i+1));
 const result={samples:n,uniform:false};
 if(videoFrames!==null){
  // Diagnostic only: changing captions or background can also change pixels.
  // Compare a central crop; do not use arbitrary motion quotas for static evidence.
  const first=r.stdout.subarray(0,SIZE);
  result.sampleChanges=[];
  for(let j=1;j<n;j++){
   let different=0,total=0;
   for(let i=0;i<SIZE;i+=3){
    const d=Math.max(...[0,1,2].map(k=>Math.abs(first[i+k]-r.stdout[j*SIZE+i+k])));
    if(d>=12)different++;
    total++;
   }
   result.sampleChanges.push(different/total);
  }
 }
 return result;
}
export async function localArtifact(root,prefix,p,expected,max=64*1024*1024){
 if(typeof p!=='string'||!p.startsWith(prefix)||p.includes('\\')||isAbsolute(p)||p.split('/').some(x=>!x||x==='.'||x==='..'))fail('invalid artifact path under '+prefix);
 const path=resolve(root,p),q=relative(root,path);
 if(!q||q==='..'||q.startsWith('..'+sep)||isAbsolute(q)||await realpath(path)!==path)fail('linked or escaped artifact');
 const s=await stat(path);if(!s.isFile()||s.size<1||s.size>max)fail('invalid artifact size '+p);
 const bytes=await readFile(path),hash=sha(bytes);
 if(expected!==undefined&&(!validHash(expected)||hash!==expected))fail('stale artifact '+p);
 return {path,bytes,sha256:hash};
}
export function scheduleIdentity(spec){
 const cast=Object.fromEntries(Object.entries(spec.cast).map(([k,c])=>[k,{kind:c.kind,module:c.module,export:c.export,sha256:c.sha256}]));
 return sha(JSON.stringify({schema:spec.schema,version:spec.version,cast,beats:spec.beats,assemblies:spec.assemblies}));
}
export function checkCapture(ev,{shot,planSha,timelineSha,topicSha,isolated=false,fps}){
 const w=ev?.window,span=w?.frames,n=span?.[1]-span?.[0];
 if(!Array.isArray(ev?.failures)||ev.failures.length||ev.media?.decodeErrors!==null||ev.media?.video?.codec_name!=='h264'||
    !validHash(ev.media?.sha256)||!(ev.settings?.scale>0&&ev.settings.scale<1)||ev.settings.fps!==fps||
    !Array.isArray(span)||span.length!==2||!span.every(Number.isSafeInteger)||span[0]<0||!(n>0&&n<=12*fps+1)||
    Number(ev.media.video.nb_read_frames)!==n||ev.media.video.width!==ev.output?.[0]||ev.media.video.height!==ev.output?.[1]||
    ev.plan?.sha256!==planSha||ev.inputs?.timeline?.sha256!==timelineSha||topicSha&&ev.inputs?.topic?.sha256!==topicSha||
    !ev.shotsSeen?.includes(shot)||ev.validation?.status!=='passed'||(isolated?ev.isolatedPrototype?.shot!==shot:ev.nativeSubjectCapture?.shot!==shot))
  fail('missing current bounded successful native capture');
 return n;
}
export async function verifyIsolatedReceipt({root,plan,manifest,cast}){
 let receipt;try{receipt=await localArtifact(root,'visual/','visual/isolated-prototype.json');}catch(e){fail('missing actual isolated prototype receipt; run authoring.py prototype first: '+e.message);}
 const r=JSON.parse(receipt.bytes);
 if(r.schema!=='video-creator.isolated-receipt'||r.version!==1||r.status!=='captured-not-reviewed'||!validHash(r.evidence?.sha256)||!validHash(r.video?.sha256))fail('run authoring.py prototype on an actual isolated shot first');
 const e=await localArtifact(root,'visual/prototypes/',r.evidence.path,r.evidence.sha256),ev=JSON.parse(e.bytes);
 const v=await localArtifact(root,'visual/prototypes/',r.video.path,r.video.sha256);
 const shot=plan.shots.find(s=>s.id===r.shot);
 if(!shot||ev.media?.sha256!==v.sha256)fail('stale isolated capture');
 const n=checkCapture(ev,{shot:r.shot,planSha:plan.source.sha256,timelineSha:plan.source.timeline_sha256,isolated:true,fps:manifest.config.effective.fps});
 if(ev.settings.style!==(shot.style??r.style)||r.style!==ev.settings.style)fail('isolated native style changed');
 const hashes=new Set(Object.values(ev.inputs??{}).map(x=>x.sha256));
 if(!Object.values(cast).some(c=>hashes.has(c.sha256)))fail('full film must reuse actual isolated cast source; recapture changed prototype');
 const pixels=inspectPixels(v.path,{videoFrames:n});
 let inspection=null;
 if(manifest.isolated_development_policy==='isolated-first-v2'){
  inspection=await localArtifact(root,'visual/','visual/isolated-inspection.json');
  const q=JSON.parse(inspection.bytes),subjects=ev.plannedArtwork?.find(x=>x.shot===r.shot)?.objects?.map(o=>o.id)??[];
  verifyIsolatedInspection(q,r,receipt.sha256,subjects);
 }
 // Video remains a retained, reverified project dependency, not a duplicated source snapshot input.
 return {receipt,e,...(inspection?{inspection}:{})};
}
export function verifyIsolatedInspection(q,r,receiptSha,subjects){
 if(q?.schema!=='video-creator.isolated-inspection'||q.version!==1||q.status!=='declared-inspected'||
    q.receiptSha256!==receiptSha||q.videoSha256!==r.video.sha256||q.evidenceSha256!==r.evidence.sha256||q.shot!==r.shot||
    !['agent-video-view','human-video-view','agent-sampled-frames','human-sampled-frames'].includes(q.method)||
    !Array.isArray(q.defects)||q.defects.length||!Array.isArray(q.subjects)||!subjects.length)
  fail('inspect the current actual isolated clip and record its exact receipt/video/evidence hashes; never invent a pass');
 if(q.subjects.some(x=>!x||typeof x.id!=='string'))fail('isolated inspection subject IDs must be explicit');
 const ids=new Set(q.subjects.map(x=>x.id));
 if(ids.size!==q.subjects.length||ids.size!==subjects.length||subjects.some(id=>!ids.has(id))||
    q.subjects.some(x=>typeof x.observation!=='string'||x.observation.trim().length<20||x.visible!==true)||
    typeof q.progression!=='string'||q.progression.trim().length<20||
    typeof q.openingValue!=='string'||q.openingValue.trim().length<20)
  fail('isolated inspection must identify each planned visible subject, actual progression and opening value');
 return true;
}
export async function verifySpatialEvidence({root,id,c,plan,manifest,spec,topicSha,backend,usedShots,pixelCache=new Set()}){
 const r=c.nativeEvidence;
 if(!r||typeof r.shot!=='string'||!usedShots.includes(r.shot)||![r.evidence,r.video,r.inspection].every(x=>validHash(x?.sha256)))fail('missing current native spatial evidence for '+id+'; capture actual scene with --native-evidence-shot');
 const e=await localArtifact(root,'visual/native-evidence/',r.evidence.path,r.evidence.sha256),ev=JSON.parse(e.bytes);
 const v=await localArtifact(root,'visual/native-evidence/',r.video.path,r.video.sha256);
 const review=await localArtifact(root,'visual/native-evidence/',r.inspection.path,r.inspection.sha256),rv=JSON.parse(review.bytes);
 const n=checkCapture(ev,{shot:r.shot,planSha:plan.source.sha256,timelineSha:plan.source.timeline_sha256,topicSha,fps:manifest.config.effective.fps});
 if(ev.nativeSubjectCapture.scheduleSha256!==scheduleIdentity(spec)||!ev.nativeSubjectCapture.subjects?.includes(id)||
    ev.media.sha256!==v.sha256||ev.settings.style!==backend.name||
    !ev.plannedArtwork?.find(x=>x.shot===r.shot)?.objects?.some(o=>o.id===id&&o.carrier==='spatial-object'))fail('spatial capture not tied to current planned subject '+id);
 for(const f of backend.sources){const key='backend:'+f.split(/[\\/]/).at(-1);if(ev.inputs?.[key]?.sha256!==sha(await readFile(f)))fail('spatial capture runtime changed');}
 if(rv.status!=='declared-inspected'||rv.videoSha256!==v.sha256||rv.subject!==id||!['agent-video-view','human-video-view','agent-image-view','human-image-view'].includes(rv.method)||
    !Array.isArray(rv.defects)||rv.defects.length||typeof rv.observation!=='string'||rv.observation.trim().length<20)
  fail('inspect actual current native scene and record subject-specific findings '+id);
 if(!pixelCache.has(v.sha256)){inspectPixels(v.path,{videoFrames:n});pixelCache.add(v.sha256);}
 return {e,review};
}
