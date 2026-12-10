// RC.20 native API card and topic lint (Node only; no browser, no rendering).
//
//   node scripts/native-api.mjs <style>                 print the actual installed API of a native style
//   node scripts/native-api.mjs <style> --json          the same as JSON
//   node scripts/native-api.mjs <style> --check <topic.js> [--check <more.js>]
//                                                       report kit/global/ctx members a topic uses that do not exist
//
// Why: RC.18 production repeatedly failed after authoring many scenes against
// remembered or guessed native APIs. Read the actual API card before authoring,
// and lint each topic file before the first preflight. Exit 1 when a check finds
// unknown members, 2 on usage errors. The lint is a static name check, not a proof
// that a scene renders or explains anything.
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import vm from 'node:vm';
import {authoringContract,checkAuthoring} from './lib/authoring-contract.mjs';
import {createSceneCraft} from './lib/scene-craft.mjs';
import {createSpatialProjection} from './lib/spatial-projection.mjs';

const here=dirname(fileURLToPath(import.meta.url)),styles=join(here,'styles');
const SHOT_CORE=['shared/presentation.js','shared/texture.js','shared/motion.js','tech-explainer/engine.js','tech-explainer/view.js','paper-explainer/kit.js','paper-explainer/construction.js'];
export const STYLES={
 'paper-explainer':{files:['shared/presentation.js','shared/texture.js','shared/motion.js','paper-explainer/engine.js','paper-explainer/view.js','paper-explainer/kit.js','paper-explainer/construction.js'],topic:'paperTopic',engine:'paper-explainer/engine.js'},
 'tech-explainer':{files:[...SHOT_CORE,'tech-explainer/kit.js'],topic:'techTopic',engine:'tech-explainer/engine.js'},
 'flat-science':{files:[...SHOT_CORE,'flat-science/kit.js'],topic:'flatScienceTopic',engine:'tech-explainer/engine.js'},
 'data-storytelling':{files:[...SHOT_CORE,'data-storytelling/kit.js'],topic:'dataStoryTopic',engine:'tech-explainer/engine.js'},
 'documentary':{files:[...SHOT_CORE,'documentary/kit.js'],topic:'documentaryTopic',engine:'tech-explainer/engine.js'},
 'whiteboard':{files:[...SHOT_CORE,'whiteboard/kit.js'],topic:'whiteboardTopic',engine:'tech-explainer/engine.js'},
 'kinetic-typography':{files:[...SHOT_CORE,'kinetic-typography/kit.js'],topic:'kineticTopic',engine:'tech-explainer/engine.js'},
 'x-ray-explainer':{files:[...SHOT_CORE,'x-ray-explainer/kit.js'],topic:'xrayTopic',engine:'tech-explainer/engine.js'},
 '3d-explainer':{files:[...SHOT_CORE,'3d-explainer/kit.js'],topic:'threeDTopic',engine:'tech-explainer/engine.js'},
 'cinematic-world':{files:[...SHOT_CORE,'cinematic-world/kit.js'],topic:'worldTopic',engine:'tech-explainer/engine.js'}
};

// A permissive DOM stub: kits only define functions at load time; anything they
// touch eagerly returns another stub instead of throwing.
function stub(){
 const fn=function(){return proxy;};
 const proxy=new Proxy(fn,{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k==='length'?0:proxy,set:()=>true,apply:()=>proxy,construct:()=>proxy,has:()=>true});
 return proxy;
}
const params=f=>{
 const s=Function.prototype.toString.call(f).trim();
 const single=s.match(/^(?:async\s+)?([A-Za-z_$][\w$]*)\s*=>/);
 if(single)return single[1];
 const open=s.indexOf('(');
 if(open<0)return '';
 let depth=0,i=open;
 for(;i<s.length;i++){if(s[i]==='(')depth++;else if(s[i]===')'&&--depth===0)break;}
 return s.slice(open+1,i).replace(/\s+/g,' ').trim();
};
function describe(value,depth=0){
 if(typeof value==='function')return {type:'function',params:params(value)};
 if(Array.isArray(value))return {type:'array',length:value.length,...(value.length&&value.every(v=>typeof v==='string')&&value.length<=24?{values:value}:{})};
 if(value&&typeof value==='object'){
  if(depth>=2)return {type:'object',keys:Object.keys(value).sort()};
  return {type:'object',members:Object.fromEntries(Object.keys(value).sort().map(k=>[k,describe(value[k],depth+1)]))};
 }
 return {type:typeof value};
}
// Keys of the engine's ctx object: the literal plus later ctx.x= assignments, and the
// shared scene-context bindings (ctx.scene, ctx.beats, ctx.narration ...).
export function ctxKeys(engineSource,contextSource){
 const keys=new Set(),start=engineSource.search(/const ctx\s*=\s*\{/);
 if(start>=0){
  let i=engineSource.indexOf('{',start),depth=0,token='',top=[];
  for(;i<engineSource.length;i++){
   const c=engineSource[i];
   if('{(['.includes(c)){depth++;if(depth===1)continue;}
   if('})]'.includes(c)){depth--;if(depth===0)break;}
   if(depth===1)token+=c;
  }
  for(const part of token.split(','))top.push(part.split(':')[0].trim());
  top.filter(k=>/^[A-Za-z_$][\w$]*$/.test(k)).forEach(k=>keys.add(k));
 }
 for(const src of [engineSource,contextSource])for(const m of src.matchAll(/\bctx\.([A-Za-z_$][\w$]*)\s*=(?!=)/g))keys.add(m[1]);
 return [...keys].sort();
}
export async function loadApi(style, onLoaded=null){
 const spec=STYLES[style];
 if(!spec)throw Object.assign(new Error('unknown style '+style+'; styles: '+Object.keys(STYLES).join(', ')),{usage:true});
 const sandbox={console:{log(){},warn(){},error(){}},Math,JSON,Object,Array,Number,String,Boolean,Map,Set,WeakMap,Symbol,Error,TypeError,RangeError,Proxy,Reflect,Promise,Date,RegExp,Uint8Array,Float32Array,Float64Array,
  document:stub(),window:undefined,getComputedStyle:stub(),requestAnimationFrame:()=>0,innerWidth:1080,innerHeight:1920,devicePixelRatio:1,CSS:stub(),DOMMatrix:stub(),Image:stub(),performance:{now:()=>0}};
 sandbox.globalThis=sandbox;sandbox.window=sandbox;sandbox.self=sandbox;
 vm.createContext(sandbox);
 const before=new Set(Object.keys(sandbox)),errors=[];
 for(const file of spec.files){
  try{vm.runInContext(await readFile(join(styles,file),'utf8'),sandbox,{filename:file,timeout:5000});}
  catch(e){errors.push(file+': '+e.message);}
  // The Tech shot core aliases its art helpers for the shared actor kit at install time.
  if(file==='tech-explainer/engine.js')sandbox.paperShotArt=sandbox.techShotArt;
 }
 const globals={};
 for(const k of Object.keys(sandbox))if(!before.has(k))globals[k]=describe(sandbox[k]);
 const engine=await readFile(join(styles,spec.engine),'utf8'),context=await readFile(join(styles,'shared/scene-context.mjs'),'utf8');
 if(onLoaded)onLoaded(sandbox);
 const shared={craft:describe(createSceneCraft()),projection:describe(createSpatialProjection({width:100,height:100,eye:[0,0,0],target:[0,0,1]}))};
 return {schema:'video-creator.native-api',version:1,style,topicGlobal:spec.topic,files:spec.files,globals,shared,ctx:ctxKeys(engine,context),loadErrors:errors,
  stateAuthoring:{initialEntity:{id:'actual-cast-id',asset:'actual-planned-asset',pose:[50,52,0,1],properties:{expanded:{kind:'boolean',value:false}}},compile:'ctx.beats.compile({cast,worldSpec:{entities:[...]}})',...(spec.engine==='tech-explainer/engine.js'?{placement:'ctx.motion.worldEntity(piece,{asset,units:[100,100],properties:{expanded:false}})',binding:'ctx.motion.bindPiece(piece,world,{drawProperties:[...],draw: props => factory.draw(props)})',coordinateWarning:'Initial pose uses absolute scene-plane coordinates, not factory SVG viewBox or relative offsets. Derive it from P() placement.',camera:'ctx.motion.cameraKey(t,{xPercent:0,yPercent:-10,zoom:1.04,curve:"inOut"}); raw key(t,[cx,cy,zoom]) uses stage fractions, not percent or pixels',composition:'ctx.art.group(originalSvg,{x,y,scale,rotate,opacity}) composes original layered local artwork; ctx.P places the finished symbol in the scene'}:{})},
  note:'Actual names loaded from installed sources. Signatures are parameter lists only; read source for semantics and probe actual build with authoring.py prototype --probe-only.'};
}

const distance=(a,b)=>{const d=Array.from({length:a.length+1},(_,i)=>[i,...Array(b.length).fill(0)]);for(let j=1;j<=b.length;j++)d[0][j]=j;
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length];};
const suggest=(name,options)=>options.map(o=>[o,distance(name.toLowerCase(),o.toLowerCase())]).filter(([,d])=>d<=Math.max(2,Math.floor(name.length/3))).sort((a,b)=>a[1]-b[1]).slice(0,3).map(([o])=>o);
const membersOf=d=>d?.type==='object'?(d.members?Object.keys(d.members):d.keys??[]):null;
const childOf=(d,k)=>d?.members?.[k];

// Static name check of a topic source against the loaded API.
export function checkTopic(api,source,file='topic.js'){
 const problems=[],aliases=new Map();
 const code=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:\\])\/\/.*$/gm,'$1');
 const line=i=>code.slice(0,i).split('\n').length;
 const ownGlobals=new Set([api.topicGlobal,api.topicGlobal+'Options','techTopicOptions','paperTopicOptions']);
 for(const m of code.matchAll(/globalThis\.([A-Za-z_$][\w$]*)/g)){
  const g=m[1],after=code.slice(m.index+m[0].length).match(/^\s*(\?\?)?=(?!=)/);
  if(api.globals[g]||ownGlobals.has(g)||after)continue;
  problems.push({file,line:line(m.index),name:'globalThis.'+g,reason:'not defined by the '+api.style+' runtime',suggestions:suggest(g,Object.keys(api.globals))});
 }
 // const {a, b: c, d = 1} = <path>
 const resolvePath=expr=>{
  const parts=expr.split('.').map(s=>s.trim());
  let d;
  if(parts[0]==='globalThis'){d=api.globals[parts[1]];parts.splice(0,2);}
  else if(aliases.has(parts[0])){d=aliases.get(parts[0]);parts.shift();}
  else return undefined;
  for(const p of parts){if(!d)return null;d=childOf(d,p);}
  return d??null;
 };
 for(const m of code.matchAll(/(?:const|let|var)\s*\{([^{}=]*(?:=[^{},]*)?(?:,[^{}=]*(?:=[^{},]*)?)*)\}\s*=\s*([A-Za-z_$][\w$.]*)/g)){
  const d=resolvePath(m[2]);
  if(d===undefined)continue;
  const keys=membersOf(d);
  if(!keys){problems.push({file,line:line(m.index),name:m[2],reason:'destructures an unknown object'});continue;}
  for(const raw of m[1].split(',')){
   const part=raw.trim();if(!part||part.startsWith('...'))continue;
   const [keyPart,defaultPart]=part.split('='),[key,alias]=keyPart.split(':').map(s=>s.trim());
   if(!keys.includes(key)){if(defaultPart===undefined)problems.push({file,line:line(m.index),name:m[2]+'.'+key,reason:'no such member',suggestions:suggest(key,keys)});continue;}
   aliases.set(alias||key,childOf(d,key));
  }
 }
 for(const m of code.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(globalThis\.[A-Za-z_$][\w$.]*)\s*[;,\n]/g)){const d=resolvePath(m[2]);if(d)aliases.set(m[1],d);}
 // Resolve simple factory-return aliases to actual shared runtime members.
 for(const m of code.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*ctx\.scene\.(craft|projection)\s*\(/g)){
  const d=api.shared?.[m[2]];if(d)aliases.set(m[1],d);
 }
 for(const m of code.matchAll(/\bctx\.scene\.craft\(\s*\)\.([A-Za-z_$][\w$]*)/g)){
  const keys=membersOf(api.shared?.craft);if(keys&&!keys.includes(m[1]))problems.push({file,line:line(m.index),name:'ctx.scene.craft().'+m[1],reason:'no such member',suggestions:suggest(m[1],keys)});
 }
 for(const [alias,d] of aliases){
  const keys=membersOf(d);if(!keys)continue;
  const re=new RegExp('(?<![\\w$.])'+alias.replace(/\$/g,'\\$')+'\\.([A-Za-z_$][\\w$]*)','g');
  for(const m of code.matchAll(re)){
   const after=code.slice(m.index+m[0].length).match(/^\s*=(?!=)/);
   if(!keys.includes(m[1])&&!after)problems.push({file,line:line(m.index),name:alias+'.'+m[1],reason:'no such member',suggestions:suggest(m[1],keys)});
  }
 }
 for(const m of code.matchAll(/(?<![\w$.])ctx\.([A-Za-z_$][\w$]*)/g)){
  const after=code.slice(m.index+m[0].length).match(/^\s*=(?!=)/);
  if(!api.ctx.includes(m[1])&&!after)problems.push({file,line:line(m.index),name:'ctx.'+m[1],reason:'not provided by the '+api.style+' scene context',suggestions:suggest(m[1],api.ctx)});
 }
 // Detect common incorrect SVG-constructor calls, not arbitrary JS types.
 if(/\bctx\.P\b|\{\s*[^}]*\bP\b[^}]*\}\s*=\s*ctx\b/.test(code)){
  for(const m of code.matchAll(/(?:\bctx\.P|(?<![\w$.])P)\s*\(\s*(['"])[^'"\n]+\1\s*,\s*\{/g))
   problems.push({file,line:line(m.index),name:'P',reason:'P(id, symbolIdOrNull, xPercent, yPercent, widthPercent, layer, extra) is a scene descriptor, not an SVG element constructor. Use SVG symbols then register P() in scene.objects.'});
 }
 const seen=new Set();
 return problems.filter(p=>{const k=p.file+p.line+p.name;if(seen.has(k))return false;seen.add(k);return true;});
}

export function checkTopicEntry(api,source,file='topic.js'){
 const problems=[];
 try{new vm.Script(source,{filename:file});}
 catch(e){problems.push({file,line:1,name:'topic syntax',reason:e.message});return problems;}
 const code=source.replace(/\/\*[\s\S]*?\*\//g,'').replace(/(^|[^:\\])\/\/.*$/gm,'$1');
 const name=api.topicGlobal;
 const entry=new RegExp('(?:globalThis|window)\\s*(?:\\.\\s*'+name+'\\b|\\[\\s*[\\x27\\x22]'+name+'[\\x27\\x22]\\s*\\])\\s*=(?!=)');
 const match=entry.exec(code);
 if(!match)problems.push({file,line:1,name:'globalThis.'+name,reason:'assembled native entry must assign the installed topic global; a descriptor/export is not a native topic'});
 else if(/^\s*(?:async\s+)?(?:function\b|\([^)]*\)\s*=>|[\w$]+\s*=>)/.test(code.slice(match.index+match[0].length)))problems.push({file,line:1,name:'globalThis.'+name,reason:'native topic must be an object with shots array and build(ctx), not a function'});
 return problems;
}

// Local declaration probe in the same native kit context as the API inventory.
// Not a sandbox security boundary, rendering proof or artistic approval.
export function probeTopicEntry(api,source,sandbox,file='topic.js'){
 const problems=checkTopicEntry(api,source,file);
 if(problems.length)return problems;
 try{
  const name=JSON.stringify(api.topicGlobal);
  if(api.style==='cinematic-world'&&!sandbox.THREE)sandbox.THREE=stub();
  vm.runInContext('delete globalThis['+name+'];\n'+source,sandbox,{filename:file,timeout:2000});
  const result=vm.runInContext('(()=>{const t=globalThis['+name+'];return {object:!!t&&typeof t==="object"&&!Array.isArray(t),shots:Array.isArray(t?.shots)&&t.shots.length>0&&t.shots.every(s=>s&&typeof s.id==="string"&&typeof s.scene==="string"),build:typeof t?.build==="function",symbols:t?.symbols===undefined||typeof t.symbols==="function"}})()',sandbox,{timeout:1000});
  for(const [key,ok] of Object.entries(result))if(!ok)problems.push({file,line:1,name:'topic.'+key,reason:'native entry requires an object, nonempty shots [{id,scene}], build(ctx), and optional symbols(ctx)'});
 }catch(e){problems.push({file,line:1,name:'topic entry probe',reason:e.message+'; defer DOM-dependent work to build(ctx) or inspect actual native API'});}
 return problems;
}
function card(api){
 const lines=[`# Native API — ${api.style}`,'',`Topic global: globalThis.${api.topicGlobal}`,'',`ctx: ${api.ctx.join(', ')}`,''];
 const walk=(name,d,indent)=>{
  if(d.type==='function'){lines.push(`${indent}${name}(${d.params})`);return;}
  if(d.type==='object'&&d.members){lines.push(`${indent}${name}: {`);for(const [k,v] of Object.entries(d.members))walk(k,v,indent+'  ');lines.push(`${indent}}`);return;}
  if(d.type==='object')lines.push(`${indent}${name}: {${(d.keys??[]).join(', ')}}`);
  else if(d.values)lines.push(`${indent}${name}: [${d.values.join(', ')}]`);
  else lines.push(`${indent}${name}: ${d.type}`);
 };
 for(const [k,v] of Object.entries(api.globals))walk('globalThis.'+k,v,'');
 for(const [k,v] of Object.entries(api.shared??{}))walk('ctx.scene.'+k+'(...)',v,'');
 if(api.loadErrors.length)lines.push('','Load warnings (stubbed DOM):',...api.loadErrors.map(e=>'- '+e));
 if(api.stateAuthoring?.camera)lines.push('','Native camera: '+api.stateAuthoring.camera,'Original artwork composition: '+api.stateAuthoring.composition);
 lines.push('',api.note);
 return lines.join('\n');
}

export async function main(argv){
 if(argv[0]==='--shared'&&argv.length===1){console.log(JSON.stringify(authoringContract,null,2));return 0;}
 if(argv[0]==='--probe'&&argv.length===2){const result=checkAuthoring(JSON.parse(await readFile(argv[1],'utf8')));console.log(JSON.stringify(result,null,2));return result.passed?0:1;}
 const style=argv[0],checks=[];let json=false,focus=null,entry=false;
 for(let i=1;i<argv.length;i++){if(argv[i]==='--json')json=true;else if(argv[i]==='--entry')entry=true;else if(argv[i]==='--focus'&&argv[i+1])focus=argv[++i];else if(argv[i]==='--check'&&argv[i+1])checks.push(argv[++i]);else throw Object.assign(new Error('unknown argument '+argv[i]),{usage:true});}
 if(!style)throw Object.assign(new Error('usage: native-api.mjs <style> [--json] [--focus path] [--check topic.js ...]'),{usage:true});
 const api=await loadApi(style);
 if(focus!==null){
  if(checks.length)throw Object.assign(new Error('--focus cannot be combined with --check'),{usage:true});
  const parts=focus.split('.');let value=api.shared?.[parts[0]]??api.globals[parts[0]];
  for(const part of parts.slice(1))value=value?.members?.[part];
  if(!value)throw Object.assign(new Error('unknown API focus '+focus),{usage:true});
  console.log(JSON.stringify({style,path:focus,api:value},null,2));return 0;
 }
 if(!checks.length){console.log(json?JSON.stringify(api,null,2):card(api));return 0;}
 const problems=[];
 for(const f of checks){const source=await readFile(f,'utf8');problems.push(...checkTopic(api,source,f));if(entry){let context;await loadApi(style,c=>{context=c});problems.push(...probeTopicEntry(api,source,context,f));}}
 if(json)console.log(JSON.stringify({style,checked:checks,problems},null,2));
 else if(!problems.length)console.log(`native API check passed for ${checks.length} file(s) against ${style} (static names only; still run preflight).`);
 else for(const p of problems)console.log(`${p.file}:${p.line} ${p.name}: ${p.reason}${p.suggestions?.length?` (did you mean ${p.suggestions.join(', ')}?)`:''}`);
 return problems.length?1:0;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{process.exit(await main(process.argv.slice(2)));}
 catch(e){console.error((e.usage?'Usage error: ':'')+e.message);process.exit(e.usage?2:1);}
}
