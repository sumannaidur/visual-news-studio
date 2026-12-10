// Shared exact topic assembly; caller verifies local source bytes and bounds.
export function assembleSources(manifest,read){
 const fail=m=>{throw Error('scene-source: '+m)};
 if(manifest?.schema!=='video-creator.scene-source'||manifest.version!==1||!Array.isArray(manifest.assets)||manifest.assets.length>32||!manifest.topic)fail('invalid manifest');
 const ids=new Set(),entries=[],pins=[],modules=new Map();
 for(const spec of manifest.assets){
  const name=spec?.export;
  if(typeof name!=='string'||!(/^[A-Za-z_$][A-Za-z0-9_$]*$/).test(name)||ids.has(name))fail('unique factory export name required');
  ids.add(name);modules.set(name,spec);
 }
 for(const [name,spec] of modules){
  const deps=spec.dependsOn??[];
  if(!Array.isArray(deps)||new Set(deps).size!==deps.length||deps.some(dep=>!modules.has(dep)||dep===name))fail('invalid factory dependencies '+name);
 }
 const ordered=[],visiting=new Set(),done=new Set();
 function visit(name){
  if(done.has(name))return;
  if(visiting.has(name))fail('factory dependency cycle '+name);
  visiting.add(name);
  for(const dep of modules.get(name).dependsOn??[])visit(dep);
  visiting.delete(name);done.add(name);ordered.push(modules.get(name));
 }
 for(const name of modules.keys())visit(name);
 ids.clear();
 function pinned(spec){if(!spec||!(/^[a-f0-9]{64}$/).test(spec.sha256??''))fail('source SHA-256 required');const text=read(spec);if(typeof text!=='string')fail('missing source '+spec.path);pins.push({path:spec.path,sha256:spec.sha256});return text}
 for(const spec of ordered){
  const name=spec.export;
  if(typeof name!=='string'||!(/^[A-Za-z_$][A-Za-z0-9_$]*$/).test(name)||ids.has(name))fail('unique factory export name required');ids.add(name);
  let source=pinned(spec),declaration='export function '+name+'(';
  if(source.split(declaration).length!==2)fail('asset must declare one exported function '+name);
  const deps=spec.dependsOn??[];
  // Dependency names are passed as lexical bindings; no implicit global registry.
  entries.push('vcSceneAssets['+JSON.stringify(name)+']=('+deps.join(',')+')=>{\n'+source.replace(declaration,'function '+name+'(')+'\nreturn '+name+';\n};\nvcSceneAssets['+JSON.stringify(name)+']=vcSceneAssets['+JSON.stringify(name)+']('+deps.map(dep=>'vcSceneAssets['+JSON.stringify(dep)+']').join(',')+');');
 }
 const topic=pinned(manifest.topic);
 // Assembly exports are lexical registry entries, not top-level functions.
 // Refuse accidental duplicate declarations in the
 // common authored function form; this is deliberately not a complete JS parser.
 for(const name of modules.keys()){
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  if(new RegExp('\\bfunction\\s+'+escaped+'\\s*\\(').test(topic))
   fail('duplicate topic factory '+name+'; use vcSceneAssets.'+name+'(ctx) from the pinned module, not a second definition');
 }
 const output='// Original editable scene source assembly. Inputs: '+JSON.stringify(pins).replace(/\u2028|\u2029/g,' ')+'\n(()=>{\nconst vcSceneAssets=Object.create(null);\n'+entries.join('\n')+'\nObject.freeze(vcSceneAssets);\n'+topic+'\n})();\n';
 return {output,pins};
}
