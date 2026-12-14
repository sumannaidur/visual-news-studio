import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {preserveSources} from '../lib/source-snapshot.mjs';
import {VENDOR} from '../styles/cinematic-world/backend.mjs';
import {fileURLToPath} from 'node:url';
const hash=b=>createHash('sha256').update(b).digest('hex');
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'vc-source-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const packageRoot=join(root,'package'),project=join(root,'project'),out=join(project,'render');
 await mkdir(packageRoot);await mkdir(out,{recursive:true});
 const path=join(packageRoot,'renderer.mjs');await writeFile(path,'source');
 const inputs={renderer:{path,sha256:hash('source')},audio:{path:'not copied',sha256:'unused'}};
 return {out,inputs,packageRoot,project};
}
test('preserves exact bytes and reuses snapshot',async t=>{
 const f=await fixture(t),a=await preserveSources(f);
 const doc=JSON.parse(await readFile(join(f.out,a.path),'utf8'));
 assert.equal(doc.inputs.length,1);
 assert.equal(await readFile(join(f.out,a.path,'..',doc.inputs[0].path),'utf8'),'source');
 assert.deepEqual(await preserveSources(f),a);
});
test('changed input refuses original pin',async t=>{
 const f=await fixture(t);await writeFile(f.inputs.renderer.path,'changed');
 await assert.rejects(preserveSources(f),/hash mismatch/);
});
test('existing corrupt snapshot is not replaced',async t=>{
 const f=await fixture(t),a=await preserveSources(f);
 const p=join(f.out,a.path,'..','package','renderer.mjs');
 await writeFile(p,'corrupt');
 await assert.rejects(preserveSources(f),/hash mismatch/);
 assert.equal(await readFile(p,'utf8'),'corrupt');
});
test('unsupported binary refuses',async t=>{
 const f=await fixture(t),p=join(f.project,'asset.png');await writeFile(p,'image');
 f.inputs.asset={path:p,sha256:hash('image')};
 await assert.rejects(preserveSources(f),/unsupported/);
});
test('changed configuration preserves earlier snapshot',async t=>{
 const f=await fixture(t),a=await preserveSources(f);
 await writeFile(f.inputs.renderer.path,'new');
 f.inputs.renderer.sha256=hash('new');
 const b=await preserveSources(f);
 assert.notEqual(a.sha256,b.sha256);
 assert.equal(await readFile(join(f.out,a.path,'..','package','renderer.mjs'),'utf8'),'source');
});

test('pinned project pose-sheet PNG is preserved byte for byte',async t=>{
 const f=await fixture(t),dir=join(f.project,'visual','pose-sheets','cast');await mkdir(dir,{recursive:true});
 const p=join(dir,'sheet.png'),data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=','base64');await writeFile(p,data);
 f.inputs['scene-input-0014']={path:p,sha256:hash(data)};
 const a=await preserveSources(f),doc=JSON.parse(await readFile(join(f.out,a.path),'utf8')),row=doc.inputs.find(x=>x.key==='scene-input-0014');
 assert.equal(row.sha256,hash(data));assert.deepEqual(await readFile(join(f.out,a.path,'..',row.path)),data);assert.deepEqual(await preserveSources(f),a);
 await writeFile(p,'not png');f.inputs['scene-input-0014'].sha256=hash('not png');await assert.rejects(preserveSources(f),/invalid snapshot PNG/);
});

// A real production backend declares CommonJS source, not just synthetic .js fixtures.
test('preserves actual Cinematic World vendor sources and refuses a stale pin',async t=>{
 const f=await fixture(t),packageRoot=fileURLToPath(new URL('../../',import.meta.url));
 const inputs={};
 for(const [i,path] of Object.values(VENDOR).entries()){
  const data=await readFile(path);inputs['backend:'+i+':'+path.split(/[\\/]/).pop()]={path,sha256:hash(data)};
 }
 const options={...f,packageRoot,inputs};
 const result=await preserveSources(options),doc=JSON.parse(await readFile(join(f.out,result.path),'utf8'));
 assert.equal(doc.inputs.length,2);
 assert.ok(doc.inputs.some(row=>row.path.endsWith('/three-r170.cjs')));
 for(const row of doc.inputs){
  assert.equal(row.scope,'package');
  assert.equal(row.sha256,inputs[row.key].sha256);
  assert.deepEqual(await readFile(join(f.out,result.path,'..',row.path)),await readFile(inputs[row.key].path));
 }
 assert.deepEqual(await preserveSources(options),result);
 const key=Object.keys(inputs).find(k=>k.endsWith('.cjs'));
 inputs[key].sha256='0'.repeat(64);
 await assert.rejects(preserveSources(options),/hash mismatch/);
});

test('VQ07 repeated source roles retain separate pins but one identical snapshot file',async t=>{
 const f=await fixture(t);
 f.inputs.alias={...f.inputs.renderer};
 const a=await preserveSources(f),doc=JSON.parse(await readFile(join(f.out,a.path),'utf8'));
 assert.equal(doc.inputs.length,2);
 assert.equal(doc.inputs[0].path,doc.inputs[1].path);
 assert.equal(doc.bytes,Buffer.byteLength('source'));
 assert.deepEqual(await preserveSources(f),a);
 f.inputs.renderer.sha256=hash('different');
 await assert.rejects(preserveSources(f),/conflicting source snapshot pin/);
});
