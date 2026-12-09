// Focused bounded capture integration using the existing non-browser test backend.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {capturePositions,captureStorageEstimate,importCheckpoint} from '../render.mjs';
import {localGroupScope,localReuseRanges} from '../lib/scene-dependencies.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const work=await mkdtemp(join(tmpdir(),'vc-batch-'));
const sha=b=>createHash('sha256').update(b).digest('hex');
try {
  const rate=24000, count=rate*2, pcm=Buffer.alloc(count*2), head=Buffer.alloc(44);
  for(let i=rate/2;i<count;i++) pcm.writeInt16LE(Math.round(4000*Math.sin(2*Math.PI*220*i/rate)),2*i);
  head.write('RIFF',0);head.writeUInt32LE(36+pcm.length,4);head.write('WAVEfmt ',8);
  head.writeUInt32LE(16,16);head.writeUInt16LE(1,20);head.writeUInt16LE(1,22);
  head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*2,28);head.writeUInt16LE(2,32);head.writeUInt16LE(16,34);
  head.write('data',36);head.writeUInt32LE(pcm.length,40);
  const wav=Buffer.concat([head,pcm]);
  await writeFile(join(work,'audio.wav'),wav);
  await writeFile(join(work,'topic.js'),'export default {};');
  await writeFile(join(work,'timeline.json'),JSON.stringify({version:1,unit:'sample',locale:'en-IN',
    audio:{path:'audio.wav',sha256:sha(wav),sample_rate:rate,sample_count:count},
    records:[{kind:'phrase',label:'Test',start:12000,end:count}]}));
  const out=join(work,'out');
  const base=[join(here,'../render.mjs'),'--project',work,'--topic','topic.js','--timeline','timeline.json',
    '--out',out,'--backend',join(here,'fixtures/solid-backend.mjs'),'--width','320','--height','180','--fps','5'];
  const run=(extra=[])=>spawnSync(process.execPath,[...base,...extra],{encoding:'utf8',windowsHide:true,timeout:120000});
  const batch=async n=>{
    const result=run(['--batch-frames',String(n)]);
    assert.equal(result.status,0,result.stderr);
    return JSON.parse(result.stdout.trim());
  };
  const first=await batch(3);
  assert.equal(first.status,'partial');assert.equal(first.rendered,3);assert.equal(first.remainingFrames,7);
  assert.equal(existsSync(join(out,'video.mp4')),false);
  const frame=join(out,'frames','000000.jpg'), original=sha(await readFile(frame));
  const paused=run(['--batch-frames','3','--min-free-memory-mib','1073741824']);
  assert.equal(paused.status,76,paused.stderr);
  const pause=JSON.parse(await readFile(join(out,'resource-pause.json'),'utf8'));
  assert.equal(pause.status,'paused');
  assert.equal(pause.resources.pause.phase,'before-browser');
  assert.equal(sha(await readFile(frame)),original);
  assert.equal(existsSync(join(out,'render.lock')),false);
  const second=await batch(3);
  assert.equal(second.reused,3);assert.equal(second.rendered,3);assert.equal(second.remainingFrames,4);
  assert.equal(second.configHash,first.configHash);
  assert.equal(sha(await readFile(frame)),original);
  const third=await batch(10);
  assert.equal(third.status,'frames-ready');assert.equal(third.rendered,4);assert.equal(third.verifiedFrames,10);
  assert.equal(existsSync(join(out,'video.mp4')),false);
  const done=await batch(3);
  assert.equal(done.rendered,0);assert.equal(done.reused,10);
  const final=run();
  assert.equal(final.status,0,final.stderr+'\n'+(await readFile(join(out,'video-evidence.json'),'utf8').catch(()=>'')));
  const evidence=JSON.parse(await readFile(join(out,'video-evidence.json'),'utf8'));
  assert.equal(evidence.checkpoint.reused,10);assert.equal(evidence.checkpoint.rendered,0);
  assert.ok(evidence.resources.samples>0 && evidence.resources.peakRendererRssBytes>0);
  assert.ok(evidence.performance.captureCalls>0 && evidence.performance.encodeSeconds>0);
  assert.deepEqual(evidence.failures,[]);
  assert.equal(Number(evidence.media.video.nb_read_frames),10);
  assert.ok(Math.abs(Number(evidence.media.video.duration)-2)<=.03,JSON.stringify(evidence.media));
  assert.ok(Math.abs(Number(evidence.media.audio.duration)-2)<=.03,JSON.stringify(evidence.media));
  assert.ok(Math.abs(evidence.media.speechOnset.sourceWav-.5)<=.03,JSON.stringify(evidence.media.speechOnset));
  assert.ok(Math.abs(evidence.media.speechOnset.mp4-.5)<=.03,JSON.stringify(evidence.media.speechOnset));
  assert.equal(evidence.checkpoint.configHash,first.configHash);
  assert.equal(sha(await readFile(frame)),original);
  for(const extra of [['--batch-frames','0'],['--batch-frames','2','--window','0:1'],['--batch-frames','2','--clean-frames']]){
    assert.equal(run(extra).status,2);
  }
  // O08 scope refuses global changes and groups without exact source identity.
  const settings={style:'adaptive-hybrid',scale:.5,fps:10},project=join(work,'visual','project');
  const g=[{style:'paper-explainer',shots:['s0'],start:0,end:1,assetsSha256:null,topicSha256:sha('a')},
           {style:'tech-explainer',shots:['s1'],start:1,end:2,assetsSha256:null,topicSha256:sha('b')}];
  const inputs={topic:{path:join(project,'visual/hybrid.json'),sha256:sha('manifest')},
    'backend:0':{path:join(project,'visual/a.js'),sha256:sha('a')},
    'backend:1':{path:join(project,'visual/b.js'),sha256:sha('b')},
    'scene-input-0001':{path:join(project,'research/claims.json'),sha256:sha('claims')},
    renderer:{path:join(work,'renderer.mjs'),sha256:sha('runtime')}};
  const scope={inputs,settings,browser:'fixture',plan:{duration:2,shots:['s0','s1']},groups:g,
    topicPaths:[inputs['backend:0'].path,inputs['backend:1'].path],execution:{captions:'same'},platform:'fixture',project};
  const before=localGroupScope(scope),changedGroup=g.map((v,i)=>i===1?{...v,topicSha256:sha('repair')}:v);
  const after=localGroupScope({...scope,groups:changedGroup,inputs:{...inputs,'backend:1':{...inputs['backend:1'],sha256:sha('repair')}}});
  assert.deepEqual(localReuseRanges(before,after,10,20),[{group:0,from:2,to:8,probes:[2,4,7]}]);
  for(const change of [{execution:{captions:'changed'}},{browser:'other'},{platform:'other'},
      {inputs:{...inputs,renderer:{...inputs.renderer,sha256:sha('other runtime')}}},
      {inputs:{...inputs,'scene-input-0001':{...inputs['scene-input-0001'],sha256:sha('other claims')}}}]){
    assert.deepEqual(localReuseRanges(before,localGroupScope({...scope,...change}),10,20),[]);
  }
  // Real checkpoint bytes: independent current comparison callbacks must
  // refuse mismatched frames, failed probes and absent state pins.
  const oldDir=join(work,'local-fixture'),newDir=join(work,'local-dest');
  await mkdir(oldDir);await mkdir(newDir);
  const oldManifest={version:1,configHash:sha('old'),frames:20,settings,browser:'fixture',inputs,localReuse:before};
  const newManifest={...oldManifest,configHash:sha('new'),inputs:{...inputs,'backend:1':{...inputs['backend:1'],sha256:sha('repair')}},localReuse:after};
  await writeFile(join(oldDir,'manifest.json'),JSON.stringify(oldManifest));
  const jpeg=await readFile(frame),stateHash=sha('state');
  const entries=Array.from({length:20},(_,i)=>({i,bytes:jpeg.length,sha256:sha(jpeg),visualStateSha256:stateHash}));
  for(const e of entries)await writeFile(join(oldDir,String(e.i).padStart(6,'0')+'.jpg'),jpeg);
  await writeFile(join(oldDir,'frames.jsonl'),entries.map(e=>JSON.stringify(e)).join('\n')+'\n');
  const localCP=()=>({todo:Array.from({length:20},(_,i)=>i),valid:new Map()});
  const runLocal=(local,checkpoint=localCP())=>importCheckpoint({source:oldDir,dest:newDir,manifest:newManifest,checkpoint,total:20,local});
  assert.equal((await runLocal(null)).imported,0);
  const blocked=await runLocal({probe:async()=>false,verify:async()=>true});assert.equal(blocked.imported,0);assert.equal(blocked.probeRejected,1);
  const cp=localCP(),part=await runLocal({probe:async()=>true,verify:async i=>i!==3},cp);
  assert.equal(part.imported,5);assert.equal(part.stateRejected,1);assert.deepEqual([...cp.valid.keys()],[2,4,5,6,7]);
  assert.equal(sha(await readFile(join(oldDir,'000002.jpg'))),sha(jpeg));
  assert.equal(run(['--local-reuse']).status,2);
  const deliveryCopy=join(work,'delivery-copy');
  const reusedDelivery=run(['--out',deliveryCopy,'--reuse-from',out]);
  assert.equal(reusedDelivery.status,0,reusedDelivery.stderr);
  const copiedDelivery=JSON.parse(await readFile(join(deliveryCopy,'video-evidence.json'),'utf8'));
  assert.equal(copiedDelivery.checkpoint.transfer.imported,10);
  assert.equal(copiedDelivery.checkpoint.rendered,0);
  assert.equal(copiedDelivery.media.video.width,320);
  assert.equal(sha(await readFile(join(deliveryCopy,'frames','000000.jpg'))),original);
  // A transfer obeys the same absolute-position batch limit as capture.
  const bounded=join(work,'bounded-transfer');
  const limited=run(['--out',bounded,'--reuse-from',out,'--batch-frames','2']);
  assert.equal(limited.status,0,limited.stderr);
  const report=JSON.parse(limited.stdout.trim());
  assert.equal(report.imported,2);assert.equal(report.rendered,0);
  assert.equal(report.positionsHandled,2);assert.equal(report.remainingFrames,8);
  assert.equal((await readdir(join(bounded,'frames'))).filter(x=>x.endsWith('.jpg')).length,2);
  const resumed=run(['--out',bounded,'--reuse-from',out,'--batch-frames','3']);
  assert.equal(resumed.status,0,resumed.stderr);
  const next=JSON.parse(resumed.stdout.trim());
  assert.equal(next.imported,3);assert.equal(next.rendered,0);assert.equal(next.remainingFrames,5);
  // Corrupt a source frame: only the selected window may be repaired/captured.
  const saved=await readFile(join(out,'frames','000005.jpg'));
  await writeFile(join(out,'frames','000005.jpg'),'bad frame');
  const mixed=run(['--out',bounded,'--reuse-from',out,'--batch-frames','2']);
  assert.equal(mixed.status,0,mixed.stderr);
  const mix=JSON.parse(mixed.stdout.trim());
  assert.equal(mix.imported,1);assert.equal(mix.rendered,1);assert.equal(mix.positionsHandled,2);assert.equal(mix.remainingFrames,3);
  await writeFile(join(out,'frames','000005.jpg'),saved);
  // Bad log length is never admitted, even with correct hash.
  const logFile=join(deliveryCopy,'frames','frames.jsonl');
  const logRows=(await readFile(logFile,'utf8')).trim().split('\n').map(JSON.parse);
  logRows.find(e=>e.i===0).bytes++;
  await writeFile(logFile,logRows.map(e=>JSON.stringify(e)+'\n').join(''));
  const repaired=run(['--out',deliveryCopy,'--batch-frames','1']);
  assert.equal(repaired.status,0,repaired.stderr);
  assert.equal(JSON.parse(repaired.stdout.trim()).rendered,1);
  // P08.9.5: a preview window can be explicitly refreshed without discarding
  // outside frames; source changes must still invalidate the whole checkpoint.
  const preview=join(work,'preview');
  const previewRun=(extra=[])=>run(['--out',preview,'--scale','0.5',...extra]);
  const initial=previewRun();
  assert.equal(initial.status,0,initial.stderr);
  const frameDir=join(preview,'frames');
  const outside=join(frameDir,'000009.jpg'), outsideHash=sha(await readFile(outside));
  const refresh=previewRun(['--window','0.4:1.0','--refresh-window','--name','repair.mp4']);
  assert.equal(refresh.status,0,refresh.stderr);
  const repair=JSON.parse(await readFile(join(preview,'repair-evidence.json'),'utf8'));
  assert.equal(repair.checkpoint.refreshed,3);
  assert.equal(repair.checkpoint.rendered,3);
  assert.equal(repair.checkpoint.invalidated,0);
  assert.equal(sha(await readFile(outside)),outsideHash);
  const only=previewRun(['--window','0.4:1.0','--refresh-window','--window-frames-only','--name','no-encode.mp4']);
  assert.equal(only.status,0,only.stderr);
  const windowResult=JSON.parse(only.stdout.trim());
  assert.equal(windowResult.status,'frames-ready');assert.equal(windowResult.rendered,3);
  assert.equal(existsSync(join(preview,'no-encode.mp4')),false);
  const assembled=previewRun();
  assert.equal(assembled.status,0,assembled.stderr);
  const assembledEvidence=JSON.parse(await readFile(join(preview,'video-evidence.json'),'utf8'));
  assert.equal(assembledEvidence.checkpoint.reused,10);
  assert.equal(assembledEvidence.checkpoint.rendered,0);
  // TP2-B: transfer exact verified preview checkpoint to an independent output.
  // A bounded prototype contains only its captured subset; exact import can
  // reuse it and fill the rest without changing the original diagnostic.
  const partial=join(work,'prototype'),partialRun=run(['--out',partial,'--scale','0.5','--window','0.4:1.0']);
  assert.equal(partialRun.status,0,partialRun.stderr);
  const partialDest=join(work,'prototype-preview');
  const filled=run(['--out',partialDest,'--scale','0.5','--reuse-from',partial]);
  assert.equal(filled.status,0,filled.stderr);
  const pe=JSON.parse(await readFile(join(partialDest,'video-evidence.json'),'utf8'));
  assert.equal(pe.checkpoint.transfer.imported,3);assert.equal(pe.checkpoint.rendered,7);
  assert.equal((await readdir(join(partial,'frames'))).filter(x=>x.endsWith('.jpg')).length,3);
  const transferred=join(work,'transferred');
  const copyRun=()=>run(['--out',transferred,'--scale','0.5','--reuse-from',preview]);
  const copied=copyRun();
  assert.equal(copied.status,0,copied.stderr);
  const copiedEvidence=JSON.parse(await readFile(join(transferred,'video-evidence.json'),'utf8'));
  assert.equal(copiedEvidence.checkpoint.transfer.imported,10);
  assert.equal(copiedEvidence.checkpoint.rendered,0);
  assert.equal(sha(await readFile(join(transferred,'frames','000009.jpg'))),outsideHash);
  assert.equal(sha(await readFile(outside)),outsideHash);
  assert.deepEqual(capturePositions([1,3],[0,3,4],2),[0,1]);
  assert.deepEqual(capturePositions([],[4],1),[4]);
  assert.equal(captureStorageEstimate({todo:[0,1],primary:[1],clean:[0],estimate:100}),64*2**20+300);
  await writeFile(join(work,'topic.js'),'export default {}; // changed source');
  const refusedReuse=run(['--out',join(work,'changed-transfer'),'--scale','0.5','--reuse-from',preview,'--batch-frames','2']);
  assert.equal(refusedReuse.status,0,refusedReuse.stderr);
  const refusedReport=JSON.parse(refusedReuse.stdout.trim());
  assert.equal(refusedReport.reused,0);assert.equal(refusedReport.rendered,2);
  const changed=previewRun(['--window','0.4:1.0','--refresh-window','--name','changed.mp4']);
  assert.equal(changed.status,0,changed.stderr);
  const changedEvidence=JSON.parse(await readFile(join(preview,'changed-evidence.json'),'utf8'));
  assert.equal(changedEvidence.checkpoint.invalidated,10);
  assert.equal(changedEvidence.checkpoint.refreshed,0);
  assert.equal(existsSync(outside),false);
  const rebuild=previewRun();
  assert.equal(rebuild.status,0,rebuild.stderr);
  const rebuilt=JSON.parse(await readFile(join(preview,'video-evidence.json'),'utf8'));
  assert.equal(rebuilt.checkpoint.reused,3);
  assert.equal(rebuilt.checkpoint.rendered,7);
  for(const flags of [['--refresh-window'],['--refresh-window','--window','0:1','--scale','1']]){
    assert.equal(previewRun(flags).status,2);
  }
  const cleanupOut=join(work,'cleanup');
  const prepared=run(['--out',cleanupOut,'--batch-frames','10']);assert.equal(prepared.status,0,prepared.stderr);
  await writeFile(join(cleanupOut,'frames','keep.txt'),'unrelated');
  const cleaned=run(['--out',cleanupOut,'--clean-frames','--encode-threads','2']);assert.equal(cleaned.status,0,cleaned.stderr);
  const cleanEvidence=JSON.parse(await readFile(join(cleanupOut,'video-evidence.json'),'utf8'));
  assert.equal(cleanEvidence.performance.encoderThreads,2);assert.ok(cleanEvidence.checkpoint.cleanup.bytes>0);
  assert.deepEqual(await readdir(join(cleanupOut,'frames')),['keep.txt']);
  assert.equal(run(['--encode-threads','0']).status,2);
  console.log('PASS bounded batches, unchanged frame hashes, final reuse, focused refresh, source invalidation and option rejection');
} finally {await rm(work,{recursive:true,force:true});}
