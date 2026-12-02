// Shared exact topic assembly; caller verifies local source bytes and bounds.
export function assembleSources(manifest,read){
 const fail=m=>{throw Error('scene-source: '+m)};
 if(manifest?.schema!=='video-creator.scene-source'||manifest.version!==1||!Array.isArray(manifest.assets)||manifest.assets.length>32||!manifest.topic)fail('invalid manifest');
 const ids=new Set(),entries=[],pins=[];
 function pinned(spec){if(!spec||!(/^[a-f0-9]{64}$/).test(spec.sha256??''))fail('source SHA-256 required');const text=read(spec);if(typeof text!=='string')fail('missing source');pins.push({path:spec.path,sha256:spec.sha256});return text}
 for(const spec of manifest.assets){
  const name=spec.export;
  if(typeof name!=='string'||!(/^[A-Za-z_$][A-Za-z0-9_$]*$/).test(name)||ids.has(name))fail('unique factory export name required');ids.add(name);
  let source=pinned(spec),declaration='export function '+name+'(';
  if(source.split(declaration).length!==2)fail('asset must declare one exported function '+name);
  entries.push(JSON.stringify(name)+':(()=>{\n'+source.replace(declaration,'function '+name+'(')+'\nreturn '+name+';\n})()');
 }
 const topic=pinned(manifest.topic);
 const output='// Original editable scene source assembly. Inputs: '+JSON.stringify(pins).replace(/\u2028|\u2029/g,' ')+'\n(()=>{\nconst vcSceneAssets=Object.freeze({'+entries.join(',\n')+'});\n'+topic+'\n})();\n';
 return {output,pins};
}
