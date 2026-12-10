// Render actual project-local cast modules through the native Paper backend.
// Usage: node scripts/pose-sheet.mjs <project> <manifest.json>
import {readFile,mkdir,writeFile,realpath,stat} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {Script} from 'node:vm';
import {backend} from './styles/paper-explainer/backend.mjs';
import {inspectPixels} from './lib/native-evidence.mjs';
const fail=m=>{throw Error('pose-sheet: '+m)};
const sha=b=>createHash('sha256').update(b).digest('hex');
const here=dirname(fileURLToPath(import.meta.url)),pkg=await realpath(resolve(here,'..'));
const inside=(base,p)=>{const q=relative(base,p);return !!q&&!isAbsolute(q)&&q!=='..'&&!q.startsWith('..'+sep)};
if(process.argv.length!==4)fail('Usage: node scripts/pose-sheet.mjs <project> <manifest.json>');
const project=await realpath(process.argv[2]);
if(project===pkg||inside(pkg,project))fail('project must be outside the skill');
async function local(p,base=project,max=262144){
 if(typeof p!=='string'||!p||isAbsolute(p))fail('expected project-relative path');
 const actual=await realpath(resolve(project,p)),s=await stat(actual);
 if(!inside(base,actual)||!s.isFile()||s.size>max)fail('invalid local source '+p);
 const bytes=await readFile(actual);return {actual,bytes,sha256:sha(bytes)};
}
const manifest=await local(process.argv[3],project,65536),spec=JSON.parse(manifest.bytes);
if(spec.schema!=='video-creator.pose-sheet'||spec.version!==1||typeof spec.id!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(spec.id)||typeof spec.export!=='string'||!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(spec.export)||!/^[a-f0-9]{64}$/.test(spec.sha256??''))fail('invalid manifest');
const castDir=await realpath(join(project,'visual','cast'));
if(!inside(project,castDir))fail('cast outside project');
const source=await local(spec.path,castDir);
if(source.sha256!==spec.sha256)fail('cast SHA-256 mismatch');
const token='export function '+spec.export+'(',raw=source.bytes.toString('utf8');
if(raw.split(token).length!==2)fail('one named factory export required');
const helperPath=join(here,'lib','pose-sheet-contract.mjs'),helper=await readFile(helperPath);
const sourcePaths=[...new Set([...backend.sources,helperPath,join(here,'lib','native-evidence.mjs'),fileURLToPath(import.meta.url)])];
const runtimePins=await Promise.all(sourcePaths.map(async p=>({path:relative(pkg,p),sha256:sha(await readFile(p))})));
const width=480,height=540,maxCases=12;
const topicSource='(()=>{\n'+raw.replace(token,'function '+spec.export+'(')+'\n'+helper.toString('utf8').replace('export function poseCells(','function poseCells(')+'\n'+
 'globalThis.paperTopic={stageLayout:"final",presentation:{mode:"full-bleed"},shots:[{id:"review",scene:"review",start:0}],css:".piece-art{filter:none}",build(ctx){const report=poseCells('+spec.export+'(ctx),'+width+','+height+');globalThis.vcPoseSheetReport={kind:report.kind,missing:report.missing,scope:report.scope,cases:report.cells.map(({id,metrics})=>({id,metrics}))};return {scenes:{review:{objects:[ctx.dynamic("review-plate","0 0 '+width+' '+height+'",t=>report.cells[Math.min(report.cells.length-1,Math.floor(t))].svg,50,50,100,2,{plate:"exact",flat:true})]}},checks:{repeatAt:0}}}};})();';
new Script(topicSource);
const timeline={audio:{sample_rate:1000,sample_count:maxCases*1000},records:[{kind:'phrase',start:0,end:maxCases*1000,label:'Pose sheet diagnostic; no narration'}]};
const captions={schema:'video-creator.captions',version:1,visible:false,cues:[]};
// Output stays inside the current project and cannot overwrite an existing review.
const parent=join(project,'visual','pose-sheets');await mkdir(parent,{recursive:true});
if(!inside(project,await realpath(parent)))fail('review path escapes project');
const out=join(parent,spec.id);await mkdir(out);
const session=await backend.open({width,height,locale:'en-IN'});
let review,frames=[];
try{
 const installed=await session.install({timeline,topicSource,captions});
 review=installed.poseSheetReport;
 if(!review||!Array.isArray(review.cases)||!review.cases.length||review.cases.length>maxCases)fail('native diagnostic report missing');
 for(const [i,row] of review.cases.entries()){
  const state=await session.seek(i+.5);
  if(state.outside?.length)fail('sample outside stage '+row.id);
  const png=await session.capture({format:'png',scale:1}),name=row.id+'.png';
  await writeFile(join(out,name),png,{flag:'wx'});inspectPixels(join(out,name));frames.push({...row,file:name,sha256:sha(png)});
 }
}finally{await session.close()}
const cols=Math.min(3,frames.length);
const inputs=frames.flatMap(f=>['-i',join(out,f.file)]);
const layout=frames.map((_,i)=>(i%cols)*width+'_'+Math.floor(i/cols)*height).join('|');
const sheet=join(out,'sheet.png');
const ff=spawnSync('ffmpeg',['-v','error','-threads','1',...inputs,...(frames.length===1?[]:['-filter_complex_threads','1','-filter_complex',frames.map((_,i)=>'['+i+':v]').join('')+'xstack=inputs='+frames.length+':layout='+layout+':fill=white']),'-frames:v','1','-threads','1','-n',sheet],{encoding:'utf8',windowsHide:true});
if(ff.status!==0)fail('contact sheet composition failed: '+(ff.stderr??ff.error?.message??'unknown'));
if(sha(await readFile(source.actual))!==source.sha256)fail('cast changed during capture');
for(const pin of runtimePins)if(sha(await readFile(resolve(pkg,pin.path)))!==pin.sha256)fail('runtime changed during capture');
inspectPixels(sheet);
const evidence={schema:'video-creator.pose-sheet-evidence',version:1,status:'captured-not-reviewed',id:spec.id,kind:review.kind,source:{path:spec.path,sha256:source.sha256,export:spec.export},manifestPath:relative(project,manifest.actual).split(sep).join('/'),manifestSha256:manifest.sha256,capture:{method:'native-pose-sheet-v1'},runtimePins,missing:review.missing,frames,sheet:{file:'sheet.png',sha256:sha(await readFile(sheet))},scope:review.scope};
await writeFile(join(out,'evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:evidence.status,path:relative(project,out),missing:evidence.missing,cases:frames.length}));
