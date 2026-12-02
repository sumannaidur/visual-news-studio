// Native scene runtime; the packaged modules remain the sole implementation.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const entries=[
 ['../../lib/scene-world.mjs','createSceneWorld'],
 ['../../lib/scene-actions.mjs','compileSceneActions'],
 ['../../lib/spatial-projection.mjs','createSpatialProjection'],
 ['../../lib/scene-craft.mjs','createSceneCraft'],
 ['../paper-explainer/scene-adapter.mjs','paperSceneBuild'],
 ['./scene-context.mjs','bindSceneContext']
];
export const sceneRuntimeSources=[fileURLToPath(import.meta.url),...entries.map(([p])=>fileURLToPath(new URL(p,import.meta.url)))];
export async function loadSceneRuntime(){
 const modules=[],sources=[];
 for(const [path,name] of entries){
  const raw=await readFile(new URL(path,import.meta.url)),source=raw.toString('utf8'),token='export function '+name+'(';
  if(raw.length>262144||source.split(token).length!==2)throw Error('invalid native scene module '+path);
  modules.push(source.replace(token,'function '+name+'('));
  sources.push({module:name,sha256:createHash('sha256').update(raw).digest('hex')});
 }
 const metadata={version:1,sources};
 return {metadata,script:'const vcSceneRuntime=(()=>{\n'+modules.join('\n')+'\nreturn {bind:(ctx,timeline,data)=>bindSceneContext(ctx,timeline,data,{createSceneWorld,compileSceneActions,createSpatialProjection,createSceneCraft,paperSceneBuild}), metadata:'+JSON.stringify(metadata)+'};})();'};
}
