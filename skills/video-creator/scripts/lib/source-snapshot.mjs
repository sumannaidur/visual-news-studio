// Preserve exact declared rendering inputs, including bounded project pose-sheet PNGs; not a runnable installation.
import {createHash} from 'node:crypto';
import {lstat, mkdir, mkdtemp, readFile, readdir, realpath, rename, writeFile, rm} from 'node:fs/promises';
import {dirname, extname, join, relative, resolve, sep, isAbsolute} from 'node:path';
const hash=b=>createHash('sha256').update(b).digest('hex');
const MAX_FILE=4*1024*1024, MAX_PNG=16*1024*1024, MAX_TOTAL=160*1024*1024;
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
const allowed=new Set(['.js','.mjs','.cjs','.css','.html','.json','.svg','.txt','.md']);
const within=(base,p)=>{const r=relative(base,p);return r!==''&&!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);};
async function ordinary(path, directory=false){
  const st=await lstat(path);
  if(st.isSymbolicLink() || (directory?!st.isDirectory():!st.isFile()||st.nlink!==1))
    throw new Error('unsafe snapshot path: '+path);
  if(await realpath(path)!==resolve(path)) throw new Error('noncanonical snapshot path: '+path);
  return st;
}
async function exact(path, expected){
  const st=await ordinary(path);
  const png=extname(path).toLowerCase()==='.png';
  if(st.size>(png?MAX_PNG:MAX_FILE)) throw new Error('source snapshot file exceeds bound: '+path);
  const data=await readFile(path);
  if(data.length!==st.size||hash(data)!==expected) throw new Error('source snapshot hash mismatch: '+path);
  if(png&&(data.length<33||!data.subarray(0,8).equals(pngSignature)||data.readUInt32BE(8)!==13||data.toString('ascii',12,16)!=='IHDR'||!data.readUInt32BE(16)||!data.readUInt32BE(20)||data.readUInt32BE(16)>8192||data.readUInt32BE(20)>8192))throw new Error('invalid snapshot PNG: '+path);
  return data;
}
export async function preserveSources({out,inputs,packageRoot,project}){
  const rows=[], copies=new Map(), verifiedInputs=new Map();
  let total=0;
  for(const [key,pin] of Object.entries(inputs).sort(([a],[b])=>a<b?-1:a>b?1:0)){
    if(key==='audio') continue; // audio remains a retained project dependency
    const path=resolve(pin.path);
    const ext=extname(path).toLowerCase();
    const posePng=ext==='.png'&&/^scene-input-\d+$/.test(key)&&within(resolve(project,'visual/pose-sheets'),path);
    if(!allowed.has(ext)&&!posePng) throw new Error('unsupported snapshot source: '+key);
    const scope=within(packageRoot,path)?'package':within(project,path)?'project':'external';
    const rel=scope==='external'?hash(Buffer.from(key))+extname(path):relative(scope==='package'?packageRoot:project,path).split(sep).join('/');
    const target=scope+'/'+rel;
    const cached=verifiedInputs.get(path);
    if(cached&&cached.sha256!==pin.sha256)throw new Error('conflicting source snapshot pin: '+path);
    const data=cached?cached.data:await exact(path,pin.sha256);
    if(!cached)verifiedInputs.set(path,{sha256:pin.sha256,data});
    if(copies.has(target)&&hash(copies.get(target))!==pin.sha256) throw new Error('snapshot target collision');
    if(!copies.has(target)){total+=data.length;copies.set(target,data);}
    if(total>MAX_TOTAL||rows.length>=2048) throw new Error('source snapshot exceeds bound');
    rows.push({key,scope,path:target,sha256:pin.sha256,bytes:data.length});
  }
  const manifest={schema:'video-creator.render-source-snapshot',version:1,inputs:rows,bytes:total};
  const raw=Buffer.from(JSON.stringify(manifest,null,2)+'\n');
  const digest=hash(raw);
  const parent=join(out,'source-snapshots');
  const dest=join(parent,digest);
  // Check the real destination and temporary paths before any snapshot writes.
  if(process.platform==='win32'){
    const pending=join(parent,'.pending-XXXXXX');
    for(const path of [join(dest,'manifest.json'),join(pending,'manifest.json'),
      ...[...copies.keys()].flatMap(name=>[join(dest,...name.split('/')),join(pending,...name.split('/'))])]){
      if(path.length>240)throw Error('Windows portable snapshot path budget exceeded ('+path.length+' > 240): '+path+'; use a shorter real workspace or source name');
    }
  }
  await mkdir(parent,{recursive:true}); await ordinary(parent,true);
  async function verify(){
    await ordinary(dest,true);
    await exact(join(dest,'manifest.json'),digest);
    const seen=new Map();
    for(const row of rows){
      if(seen.has(row.path)){if(seen.get(row.path)!==row.sha256)throw Error('conflicting snapshot target pin');continue;}
      await exact(join(dest,...row.path.split('/')),row.sha256);seen.set(row.path,row.sha256);
    }
  }
  try{await lstat(dest);await verify();}
  catch(e){
    // Only create on absence of the root, never repair an existing snapshot.
    if(e.code!=='ENOENT') throw e;
    try{await lstat(dest);throw new Error('existing source snapshot incomplete');}
    catch(err){if(err.code!=='ENOENT')throw err;}
    const stage=await mkdtemp(join(parent,'.pending-'));
    try{
      for(const [name,data] of copies){
        const file=join(stage,...name.split('/'));
        await mkdir(dirname(file),{recursive:true});await writeFile(file,data,{flag:'wx'});
      }
      await writeFile(join(stage,'manifest.json'),raw,{flag:'wx'});
      // Cooperative renderer lock covers this output directory.
      await rename(stage,dest);
      await verify();
    } finally {await rm(stage,{recursive:true,force:true});}
  }
  return {path:'source-snapshots/'+digest+'/manifest.json',sha256:digest,files:rows.length,bytes:total};
}
