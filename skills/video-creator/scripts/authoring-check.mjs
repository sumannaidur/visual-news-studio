// Read-only beat admission on the exact completed narration and resolved plan.
// The existing native renderer still checks actual source, state and geometry.
import {readFile,realpath} from 'node:fs/promises';
import {resolve,relative,isAbsolute} from 'node:path';
import {createHash} from 'node:crypto';
import {resolveBeats,verifyVisualIntent} from './lib/beat-contract.mjs';
const [projectArg,beatsArg,shotId]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex');
try{
 const root=await realpath(projectArg);
 async function read(name,expected){
  if(typeof name!=='string'||isAbsolute(name))throw Error('relative project path required');
  const path=await realpath(resolve(root,name)),rel=relative(root,path);
  if(!rel||rel.startsWith('..')||isAbsolute(rel))throw Error('project path escape');
  const bytes=await readFile(path);
  if(expected&&sha(bytes)!==expected)throw Error('stale registered output '+name);
  return JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 }
 const project=await read('project.json');
 async function registered(stage,suffix){
  const s=project.stages[stage],rows=s.outputs.filter(x=>x.path.endsWith(suffix));
  if(s.state!=='completed'||rows.length!==1)throw Error('missing verified '+stage+' output');
  return read(rows[0].path,rows[0].sha256);
 }
 const timeline=await registered('narration','.timeline.json'),plan=await registered('creative-plan','resolved-plan.json');
 const spec=await read(beatsArg);
 const shots=shotId?plan.shots.filter(s=>s.id===shotId):plan.shots;
 if(shotId&&shots.length!==1)throw Error('unknown isolated shot');
 const scope=shotId?{start:shots[0].start.sample,end:shots[0].end.sample}:null;
 const beats=resolveBeats(spec,timeline,shots,scope);
 verifyVisualIntent(beats,shots,null,project.config?.effective?.fps??30);
 // Actual action geometry and pose checks remain the renderer's job.
 console.log(JSON.stringify({passed:true,beats:beats.rows.length,cast:Object.keys(beats.cast),
  scope:shotId?'isolated schedule only':'full schedule only',limitation:'No geometry, native rendering, semantic or artistic acceptance.'},null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
