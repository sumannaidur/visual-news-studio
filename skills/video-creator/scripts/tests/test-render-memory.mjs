import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hashFile } from '../render.mjs';

const dir=await mkdtemp(join(tmpdir(),'vc-stream-hash-'));
try {
  for (const size of [0,1,65535,65536,65537,3*1024*1024+17]) {
    const bytes=Buffer.alloc(size);
    for(let i=0;i<size;i++) bytes[i]=(i*17+Math.floor(i/65536))%256;
    const file=join(dir,'fixture.bin');
    await writeFile(file,bytes);
    assert.equal(await hashFile(file),createHash('sha256').update(bytes).digest('hex'));
  }
  await assert.rejects(hashFile(join(dir,'absent.bin')));
  console.log('PASS streaming SHA-256 matches buffered digest across chunk boundaries; missing file rejected');
} finally {await rm(dir,{recursive:true,force:true});}
