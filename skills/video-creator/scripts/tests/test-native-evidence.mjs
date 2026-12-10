import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {nonuniformRgb,inspectPixels,checkCapture,scheduleIdentity,verifyIsolatedReceipt,verifyIsolatedInspection,sampleSyncArgs} from '../lib/native-evidence.mjs';
// Simulate both advertised option surfaces and prefer the modern flag if both
// exist. A mention in a description must not count as a supported flag.
assert.deepEqual(sampleSyncArgs('-vsync <>  deprecated, use -fps_mode\n-fps_mode[:<stream_spec>]  set framerate mode'),['-fps_mode','passthrough']);
assert.deepEqual(sampleSyncArgs('  -vsync  video sync method\n'),['-vsync','0']);
assert.deepEqual(sampleSyncArgs('-fps_mode[:stream_spec]  video sync mode'),['-fps_mode','passthrough']);
assert.throws(()=>sampleSyncArgs('description: use -fps_mode or -vsync'),/does not advertise/);
const flat=Buffer.alloc(96*96*3,44);
assert.equal(nonuniformRgb(flat),false);flat[10]=45;assert.equal(nonuniformRgb(flat),true);
const dir=await mkdtemp(join(tmpdir(),'vc-native-evidence-'));
try{
 const png=join(dir,'blank.png'),good=join(dir,'actual.png');
 for(const [file,filter] of [[png,'color=c=0x05202c:s=200x120'],[good,'testsrc2=s=200x120']]){
  const r=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i',filter,'-frames:v','1','-threads','1',file],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
 }
 assert.throws(()=>inspectPixels(png),/uniform\/blank/);
 assert.deepEqual(inspectPixels(good),{samples:1,uniform:false});
 // Exercise the actual video-sample path (the prior tests covered only PNG).
 const video=join(dir,'clip.mp4');
 const made=spawnSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=s=200x120:r=10','-frames:v','10','-c:v','libx264','-pix_fmt','yuv420p','-threads','1',video],{encoding:'utf8'});
 assert.equal(made.status,0,made.stderr);
 const samples=inspectPixels(video,{videoFrames:10});
 assert.equal(samples.samples,3);assert.equal(samples.sampleChanges.length,2);
 assert.ok(samples.sampleChanges.some(x=>x>0),'selected actual video frames should differ');
 const h='a'.repeat(64),r={shot:'one',video:{sha256:h},evidence:{sha256:h}};
 const q={schema:'video-creator.isolated-inspection',version:1,status:'declared-inspected',receiptSha256:h,videoSha256:h,evidenceSha256:h,shot:'one',method:'agent-sampled-frames',subjects:[{id:'bridge',visible:true,observation:'The drawn subject is visible in the sampled frames.'}],progression:'Observed change is described in concrete terms.',openingValue:'Actual opening establishes the relevant subject.',defects:[]};
 assert.equal(verifyIsolatedInspection(q,r,h,['bridge']),true);
 assert.throws(()=>verifyIsolatedInspection({...q,subjects:[]},r,h,['bridge']),/planned visible subject/);
 assert.throws(()=>verifyIsolatedInspection({...q,videoSha256:'b'.repeat(64)},r,h,['bridge']),/current actual isolated clip/);
 const base={schema:'video-creator.beats',version:1,cast:{unit:{kind:'object',module:'visual/cast/unit.js',export:'unit',sha256:'a'.repeat(64)}},beats:[],assemblies:[]};
 const a=scheduleIdentity(base);base.cast.unit.nativeEvidence={inspection:'new'};assert.equal(scheduleIdentity(base),a);
 base.cast.unit.sha256='b'.repeat(64);assert.notEqual(scheduleIdentity(base),a);
 assert.throws(()=>checkCapture({failures:[]},{shot:'one',fps:30}),/missing current/);
 await assert.rejects(verifyIsolatedReceipt({root:dir,plan:{},manifest:{},cast:{}}),/isolated prototype receipt/);
 console.log('native evidence: blank decoded sample rejected, content accepted, schedule pinned, missing capture refused');
}finally{await rm(dir,{recursive:true,force:true});}
