// Focused bounded capture integration using the existing non-browser test backend.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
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
  assert.equal(final.status,0,final.stderr);
  const evidence=JSON.parse(await readFile(join(out,'video-evidence.json'),'utf8'));
  assert.equal(evidence.checkpoint.reused,10);assert.equal(evidence.checkpoint.rendered,0);
  assert.deepEqual(evidence.failures,[]);
  assert.equal(evidence.checkpoint.configHash,first.configHash);
  assert.equal(sha(await readFile(frame)),original);
  for(const extra of [['--batch-frames','0'],['--batch-frames','2','--window','0:1'],['--batch-frames','2','--clean-frames']]){
    assert.equal(run(extra).status,2);
  }
  console.log('PASS bounded batches, unchanged frame hashes, final reuse and option rejection');
} finally {await rm(work,{recursive:true,force:true});}
