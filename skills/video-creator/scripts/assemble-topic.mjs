// Assemble original self-contained scene factory modules and a native topic script.
// No execution during assembly, no imports/dependencies in the resulting browser script.
import {readFileSync,writeFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute,dirname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {assembleSources} from './lib/assemble-sources.mjs';
const fail=m=>{throw Error('scene-source: '+m)};
const sha=b=>createHash('sha256').update(b).digest('hex');
const inside=(base,p)=>{const rel=relative(base,p);return rel!==''&&!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep)};
const [projectArg,manifestArg,outArg]=process.argv.slice(2);
if(process.argv.length!==5)fail('Usage: node scripts/assemble-topic.mjs <project> <manifest.json> <new-topic.js> (paths relative to project)');
const project=realpathSync(projectArg),pkg=realpathSync(resolve(dirname(fileURLToPath(import.meta.url)),'..'));
if(project===pkg||inside(pkg,project))fail('project must be outside the installed skill');
function local(rel){if(typeof rel!=='string'||!rel||isAbsolute(rel))fail('expected a project-relative source path');const p=realpathSync(resolve(project,rel));if(!inside(project,p)||!statSync(p).isFile())fail('source must be a project-local file');return p}
function read(rel,max){const p=local(rel);if(statSync(p).size>max)fail('source exceeds size limit: '+rel);return readFileSync(p)}
const manifest=JSON.parse(read(manifestArg,65536).toString('utf8'));
if(manifest.schema!=='video-creator.scene-source'||manifest.version!==1||!Array.isArray(manifest.assets)||manifest.assets.length>32||!manifest.topic)fail('invalid manifest');
let total=0;
const {output,pins}=assembleSources(manifest,spec=>{const bytes=read(spec.path,262144);if(sha(bytes)!==spec.sha256)fail('source hash mismatch: '+spec.path);total+=bytes.length;if(total>1048576)fail('total source exceeds 1 MiB');return bytes.toString('utf8')});
new Script(output,{filename:'assembled-topic.js'}); // syntax check only
if(!outArg||isAbsolute(outArg))fail('output must be project relative');
const out=resolve(project,outArg),parent=realpathSync(dirname(out));
if(!inside(project,out)||!(parent===project||inside(project,parent)))fail('output must be inside project');
writeFileSync(resolve(parent,out.split(sep).at(-1)),output,{encoding:'utf8',flag:'wx'});
console.log(JSON.stringify({assets:manifest.assets.length,inputs:pins,sha256:sha(output),output:relative(project,out)}));
