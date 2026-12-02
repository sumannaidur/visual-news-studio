// Self-contained browser binding. No filesystem, network or invented timing.
export function bindSceneContext(ctx,timeline,narrationData,api){
 const fail=m=>{throw Error('scene-context: '+m)};
 const rate=timeline.audio.sample_rate;
 const turns=(narrationData?.turns??[]).map(w=>Object.freeze({...w,start:w.start/rate,end:w.end/rate}));
 const records=kind=>timeline.records.filter(r=>r.kind===kind).map(r=>Object.freeze({text:r.label,start:Number.isInteger(r.start)?r.start/rate:null,end:Number.isInteger(r.end)?r.end/rate:null,source:r.source??null,segment:r.segment??null}));
 const tracks=new Map();
 if(narrationData?.tracks?.length){
  const envelope=globalThis.paperConstruction?.vocalEnvelope;
  // Other native styles have timing data but do not yet draw articulated characters.
  if(envelope)for(const row of narrationData.tracks){const a=tracks.get(row.speaker)??[];a.push(envelope(row));tracks.set(row.speaker,a);}
 }
 ctx.narration=Object.freeze({phrases:Object.freeze(records('phrase')),words:Object.freeze(records('word')),turns:Object.freeze(turns),
  vocal:speaker=>tracks.has(speaker)?t=>Math.max(0,...tracks.get(speaker).map(fn=>fn(t))):null,
  vocalStatus:tracks.size?'audio-envelope-only':narrationData?.tracks?.length?'unsupported-by-style':'not-provided'});
 const clock={duration:ctx.duration,cue:ctx.cue,shot:ctx.shot,turns};
 ctx.scene=Object.freeze({world:spec=>api.createSceneWorld(spec,clock),actions:spec=>api.compileSceneActions(spec,clock),projection:api.createSpatialProjection,craft:api.createSceneCraft});
 if(typeof ctx.dynamic==='function')ctx.sceneBuild=(world,config)=>api.paperSceneBuild(ctx,world,config);
 // First beat path uses measured phrase/word records, or existing resolved cues.
 // Semantic author supplies the verb and parameters; no visibility cue is registered.
 const anchor=(ref,edge)=>{
  if(typeof ref==='string')return {seconds:ctx.cue(ref),source:'resolved-plan-cue'};
  if(!ref||typeof ref!=='object')fail('action anchor must be a cue or measured record');
  const which=ref.edge??edge;
  if(!['start','end'].includes(which))fail('invalid anchor edge');
  let row;
  if(Number.isInteger(ref.phrase_index))row=ctx.narration.phrases[ref.phrase_index];
  else if(typeof ref.word==='string'){
   const norm=t=>String(t).trim().replace(/^\p{P}+|\p{P}+$/gu,'');
   const matches=ctx.narration.words.filter(w=>norm(w.text)===norm(ref.word)&&(ref.segment===undefined||ref.segment===w.segment));
   if(ref.occurrence!==undefined){if(!Number.isInteger(ref.occurrence)||ref.occurrence<1)fail('invalid word occurrence');row=matches[ref.occurrence-1];}
   else {if(matches.length!==1)fail('word anchor missing or ambiguous');row=matches[0];}
  }else fail('unknown measured anchor');
  if(!row||!Number.isFinite(row[which])||!row.source)fail('unmapped timing; use a measured phrase or cue');
  return {seconds:row[which],source:row.source};
 };
 const ranges={walk:['start','end'],conversation:['start','end'],transfer:['reach','grasp','lift','travel','place','release']};
 ctx.beats=Object.freeze({
  perform(spec){
   const perform=globalThis.paperConstruction?.perform;
   if(typeof perform!=='function'||!ranges[spec?.verb])fail('human verb unsupported by this native style');
   const keys=ranges[spec.verb],shot=ctx.shot(spec.shot);
   if(!spec.span||!Number.isInteger(spec.span.phrase_index))fail('explicit narration phrase required');
   const span=spec.span.phrase_index,a=anchor({phrase_index:span},'start'),z=anchor({phrase_index:span},'end');
   if(a.seconds<shot.start-1e-9||z.seconds>shot.end+1e-9||z.seconds<=a.seconds)fail('phrase outside action shot');
   const explicit=spec.at??{};
   if(Object.keys(explicit).some(k=>!keys.includes(k)))fail('unknown verb phase');
   const pins=keys.map((k,i)=>Object.hasOwn(explicit,k)?anchor(explicit[k],i===keys.length-1?'end':'start'):null);
   if(!pins[0])pins[0]=a;if(!pins.at(-1))pins[keys.length-1]=z;
   for(let i=0;i<pins.length;){
    if(!pins[i])fail('missing outer phase');
    let j=i+1;while(j<pins.length&&!pins[j])j++;
    if(j===pins.length)break;
    if(pins[j].seconds<=pins[i].seconds)fail('non-increasing phase anchors');
    for(let k=i+1;k<j;k++)pins[k]={seconds:pins[i].seconds+(pins[j].seconds-pins[i].seconds)*(k-i)/(j-i),source:'derived-phase'};
    i=j;
   }
   if(pins[0].seconds<a.seconds-1e-9||pins.at(-1).seconds>z.seconds+1e-9)fail('action phases outside spoken phrase');
   const times=Object.fromEntries(keys.map((k,i)=>[k,pins[i].seconds]));
   return perform(ctx,{verb:spec.verb,shot:spec.shot,params:spec.params,times,anchors:Object.fromEntries(keys.map((k,i)=>[k,pins[i]])),phraseIndex:span});
  }
 });
}
