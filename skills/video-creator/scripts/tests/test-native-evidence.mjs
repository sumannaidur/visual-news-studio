import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {nonuniformRgb,inspectPixels,checkCapture,scheduleIdentity,verifyIsolatedReceipt} from '../lib/native-evidence.mjs';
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
 const base={schema:'video-creator.beats',version:1,cast:{unit:{kind:'object',module:'visual/cast/unit.js',export:'unit',sha256:'a'.repeat(64)}},beats:[],assemblies:[]};
 const a=scheduleIdentity(base);base.cast.unit.nativeEvidence={inspection:'new'};assert.equal(scheduleIdentity(base),a);
 base.cast.unit.sha256='b'.repeat(64);assert.notEqual(scheduleIdentity(base),a);
 assert.throws(()=>checkCapture({failures:[]},{shot:'one',fps:30}),/missing current/);
 await assert.rejects(verifyIsolatedReceipt({root:dir,plan:{},manifest:{},cast:{}}),/isolated prototype receipt/);
 console.log('native evidence: blank decoded sample rejected, content accepted, schedule pinned, missing capture refused');
}finally{await rm(dir,{recursive:true,force:true});}
