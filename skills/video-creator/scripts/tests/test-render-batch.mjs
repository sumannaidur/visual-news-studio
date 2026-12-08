// Focused bounded capture integration using the existing non-browser test backend.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {capturePositions,captureStorageEstimate,importRevisionGroups} from '../render.mjs';
import {revisionDependencies,reusableRevisionGroups} from '../lib/scene-dependencies.mjs';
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
  const deliveryCopy=join(work,'delivery-copy');
  const reusedDelivery=run(['--out',deliveryCopy,'--reuse-from',out]);
  assert.equal(reusedDelivery.status,0,reusedDelivery.stderr);
  const copiedDelivery=JSON.parse(await readFile(join(deliveryCopy,'video-evidence.json'),'utf8'));
  assert.equal(copiedDelivery.checkpoint.transfer.imported,10);
  assert.equal(copiedDelivery.checkpoint.rendered,0);
  assert.equal(copiedDelivery.media.video.width,320);
  assert.equal(sha(await readFile(join(deliveryCopy,'frames','000000.jpg'))),original);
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
  const settings={style:'adaptive-hybrid',fps:5,scale:.5},browser='fixture',a='a'.repeat(64),z='b'.repeat(64),c='c'.repeat(64);
  const routes=[{style:'paper-explainer',shots:['one'],topic:'/one.js',sha256:a,sharedWorld:false,assets:null},{style:'tech-explainer',shots:['two'],topic:'/two.js',sha256:z,sharedWorld:false,assets:null}];
  const make=(second=z,global=a)=>revisionDependencies({inputs:{topic:{path:'/hybrid.json',sha256:second},runtime:{path:'/runtime',sha256:global},'backend:one':{path:'/one.js',sha256:a},'backend:two':{path:'/two.js',sha256:second}},settings,browser,groups:routes.map((g,i)=>({...g,start:i,end:i+1,topicSha256:i?second:a})),routes:routes.map((g,i)=>({...g,sha256:i?second:a})),total:10,paired:true});
  const old=make(),current=make(c);
  assert.deepEqual(reusableRevisionGroups(old,current).map(g=>g.index),[0]);
  assert.deepEqual(reusableRevisionGroups(old,make(c,z)),[]);
  const source=join(work,'revision-source'),dest=join(work,'revision-dest'),cleanSource=join(work,'revision-clean-source'),cleanDest=join(work,'revision-clean-dest');
  const jpeg=await readFile(frame);
  for(const [path,kind] of [[source,'captioned'],[cleanSource,'clean']]){
   await mkdir(path);
   await writeFile(join(path,'manifest.json'),JSON.stringify({version:1,frames:10,captureKind:kind,revisionDependencies:old}));
   const rows=[];
   for(let i=0;i<10;i++){await writeFile(join(path,String(i).padStart(6,'0')+'.jpg'),jpeg);rows.push({i,sha256:sha(jpeg),bytes:jpeg.length,shot:i<5?'one':'two'});}
   await writeFile(join(path,'frames.jsonl'),rows.map(e=>JSON.stringify(e)+'\n').join(''));
  }
  await mkdir(dest);await mkdir(cleanDest);
  const pair=(source,dest,captureKind)=>({source,dest,manifest:{captureKind,revisionDependencies:current},checkpoint:{valid:new Map(),todo:Array.from({length:10},(_,i)=>i)}});
  const pairs=[pair(source,dest,'captioned'),pair(cleanSource,cleanDest,'clean')];
  await writeFile(join(cleanSource,'000002.jpg'),Buffer.from('corrupt'));
  assert.equal((await importRevisionGroups({pairs,total:10})).imported,0);
  assert.equal(pairs[0].checkpoint.todo.length,10);
  await writeFile(join(cleanSource,'000002.jpg'),jpeg);
  const transferredGroups=await importRevisionGroups({pairs,total:10});
  assert.deepEqual(transferredGroups.groups,[0]);assert.equal(transferredGroups.imported,5);assert.equal(transferredGroups.cleanImported,5);
  assert.deepEqual(pairs[0].checkpoint.todo,[5,6,7,8,9]);assert.equal(sha(await readFile(join(dest,'000004.jpg'))),sha(jpeg));
  console.log('PASS bounded batches, unchanged frame hashes, final reuse, focused refresh, source invalidation and option rejection');
} finally {await rm(work,{recursive:true,force:true});}
