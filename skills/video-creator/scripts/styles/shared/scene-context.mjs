// Self-contained browser binding. No filesystem, network or invented timing.
export function bindSceneContext(ctx,timeline,narrationData,api){
 const fail=m=>{throw Error('scene-context: '+m)};
 const rate=timeline.audio.sample_rate;
 const turns=(narrationData?.turns??[]).map(w=>Object.freeze({...w,start:w.start/rate,end:w.end/rate}));
 const records=kind=>timeline.records.filter(r=>r.kind===kind).map(r=>Object.freeze({text:r.label,start:Number.isInteger(r.start)?r.start/rate:null,end:Number.isInteger(r.end)?r.end/rate:null,source:r.source??null,segment:r.segment??null}));
 const tracks=new Map();
 if(narrationData?.tracks?.length){
  const envelope=globalThis.paperConstruction?.vocalEnvelope;
  // Native hosts that expose the shared construction runtime can use measured envelopes.
  if(envelope)for(const row of narrationData.tracks){const a=tracks.get(row.speaker)??[];a.push(envelope(row));tracks.set(row.speaker,a);}
 }
 ctx.narration=Object.freeze({phrases:Object.freeze(records('phrase')),words:Object.freeze(records('word')),turns:Object.freeze(turns),
  vocal:speaker=>tracks.has(speaker)?t=>Math.max(0,...tracks.get(speaker).map(fn=>fn(t))):null,
  vocalStatus:tracks.size?'audio-envelope-only':narrationData?.tracks?.length?'unsupported-by-style':'not-provided'});
 const beatData=narrationData?.production?.beats,coverage=[];
 const strict=beatData?.stateBindingPolicy==='state-artwork-v1';
 const artwork=new Map(),planStrict=ctx.plan?.implementationPolicy==='planned-artwork-v1';
 const registerArtwork=(shot,entry)=>{if(artwork.has(shot))fail('duplicate artwork adapter '+shot);artwork.set(shot,entry)};
 // Native carrier membership, not a proof of appearance, visibility or semantic accuracy.
 if(planStrict)ctx.verifyPlannedArtwork=(scenes,shotScene,native=()=>null)=>{
  return ctx.plan.shots.map(shot=>{
   const scene=shotScene(shot.id),objects=scenes[scene]?.objects;
   if(!Array.isArray(objects))fail('planned artwork shot missing '+shot.id);
   const entry=artwork.get(shot.id),adapted=entry&&entry.scene===scene&&objects.includes(entry.object)?entry:null;
   const rows=shot.objects.map(o=>{
    const carriers=[];
    if(adapted?.names.has(o.id))carriers.push('world-entity');
    if(objects.some(x=>x.id===o.id&&(x.art||x.label||x.dynamic)&&(!adapted||x!==adapted.object)))carriers.push('native-piece');
    if(native(shot.id,o.id))carriers.push('spatial-object');
    if(carriers.length!==1)fail((carriers.length?'ambiguous':'missing')+' planned artwork carrier '+shot.id+'/'+o.id);
    return {id:o.id,asset:o.asset,carrier:carriers[0]};
   });
   return {shot:shot.id,objects:rows};
  });
 };
 ctx.beatCoverage=()=>({rows:coverage.slice(),scope:strict?'compiled state and sampled artwork-channel response; not pixel visibility, physical simulation or meaning':'generated state only; no proof of pixels or meaning'});
 // Counterfactual sampling changes just one channel at a fixed absolute time.
 // It catches a drawer that ignores one property while another animates.
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const alternate=(s,entity,key,value)=>{
  const properties=id=>id===entity&&key!=='@pose'?{...s.properties(id),[key]:value}:s.properties(id);
  const pose=id=>id===entity&&key==='@pose'?value.slice():s.pose(id);
  return {...s,properties,pose,entities:()=>s.entities().map(e=>e.id===entity?{...e,pose:pose(entity),properties:properties(entity)}:e)};
 };
 if(strict)ctx.verifyStateArtwork=(scenes,resolveNative=()=>null,shotScene=id=>id)=>{
  const world=ctx.compiledBeatWorld?.(),checks=beatData.rows.filter(b=>b.kind==='action'&&ctx.shots.some(s=>s.id===b.shot));
  for(const b of checks){
   const audited=[];
   for(const a of b.actions.filter(a=>a.verb==='state')){
    if(!world)fail('state artwork requires compiled world '+a.id);
    const start=a.window?a.window.start_sample/rate:b.start,end=a.window?a.window.end_sample/rate:b.end;
    const times=Array.from({length:5},(_,i)=>start+(end-start)*i/4),states=times.map(t=>world.at(t));
    const targets=new Map();
    function add(entity,key){const keys=targets.get(entity)??new Set();keys.add(key);targets.set(entity,keys);}
    for(const e of a.effects){
     if(Object.hasOwn(e,'pose'))add(e.entity,'@pose');
     for(const key of Object.keys(e.properties??{}))add(e.entity,key);
     for(const r of e.responses??[])add(r.entity,r.property);
    }
    let changed=0;
    for(const [entity,keys] of targets)for(const key of keys){
     const values=states.map(s=>key==='@pose'?s.pose(entity):s.properties(entity)[key]);
     if(values.some(v=>v===undefined))fail('missing compiled state channel '+a.id+'/'+entity+'/'+key);
     if(values.every(v=>same(v,values[0])))continue;
     changed++;
     const entry=artwork.get(b.shot),scene=ctx.shots.find(s=>s.id===b.shot).id;
     // The shared adapter's exact dynamic object must actually belong to the returned scene.
     const adapted=entry&&entry.scene===shotScene(b.shot)&&entry.names.has(entity)&&scenes[entry.scene]?.objects.includes(entry.object)?entry:null;
     const native=resolveNative(scene,entity,world);
     if(adapted&&native)fail('ambiguous state artwork binding '+a.id+'/'+entity);
     const signature=adapted?(s,t)=>adapted.signature(entity,s,t):native;
     if(typeof signature!=='function')fail('unbound state artwork '+a.id+'/'+entity+'/'+key);
     let responds=false;
     for(let i=0;i<states.length&&!responds;i++){
      const j=values.findIndex(v=>!same(v,values[i]));if(j<0)continue;
      const before=signature(states[i],times[i]),after=signature(alternate(states[i],entity,key,values[j]),times[i]);
      if(before!==null&&after!==null&&!same(before,after))responds=true;
     }
     if(!responds)fail('state channel does not change bound artwork '+a.id+'/'+entity+'/'+key);
    }
    if(!changed)fail('no sampled changing artwork channel '+a.id);
    audited.push(a.id);
   }
   const row=coverage.find(r=>r.id===b.id);
   if(audited.length){if(!row)fail('state artwork audited before compile');row.stateArtwork=audited;}
  }
 };
 // Appearance is explicitly authored and independent of the native kit.
 // Never recolor authored data/photographs/captions by default. The artist
 // opts into palette roles for their own surfaces and other drawing marks.
 const appearanceCache=new Map();
 ctx.appearance=shotId=>{
  if(appearanceCache.has(shotId))return appearanceCache.get(shotId);
  const shot=ctx.plan?.shots?.find(s=>s.id===shotId);
  if(!shot)fail('unknown appearance shot '+shotId);
  const spec=shot.art_direction;
  if(!spec)return null;
  const palette=Object.freeze({...spec.palette});
  const color=role=>{
   if(role==='none')return 'none';
   if(typeof role!=='string'||!Object.hasOwn(palette,role)||!/^#[0-9a-fA-F]{6}$/.test(palette[role]))
    fail('unknown artistic palette role '+role);
   return palette[role];
  };
  const paint=(fillRole,{stroke=null,width=1}={})=>{
   if(typeof width!=='number'||!Number.isFinite(width)||width<0||width>1000)fail('invalid authored stroke width');
   return 'fill="'+color(fillRole)+'"'+(stroke===null?'':' stroke="'+color(stroke)+'" stroke-width="'+width+'"');
  };
  const result=Object.freeze({treatment:spec.treatment,edges:spec.edges??null,surface:spec.surface??null,palette,color,paint});
  appearanceCache.set(shotId,result);return result;
 };
 const clock={duration:ctx.duration,cue:ctx.cue,shot:ctx.shot,turns};
 ctx.scene=Object.freeze({world:spec=>api.createSceneWorld(spec,clock),actions:spec=>api.compileSceneActions(spec,clock),projection:api.createSpatialProjection,craft:api.createSceneCraft});
 if(typeof ctx.dynamic==='function'||typeof ctx.performancePlate==='function')ctx.sceneBuild=(world,config)=>{
  const scoped=beatData?.rows.filter(b=>ctx.shots.some(s=>s.id===b.shot))??[];
  // Only the shared world adapter has this drawing contract. Custom native artwork retains existing checks.
  if(world===ctx.compiledBeatWorld?.()&&scoped.length){
   const requirements=Object.create(null);
   for(const b of scoped){
    const ids=b.kind==='hold'?b.hold.subjects:b.actions.filter(a=>a.verb==='state').flatMap(a=>a.subjects);
    const known=new Set(world.at(b.start).entities().map(e=>e.id));
    const required=ids.filter(id=>known.has(id));
    requirements[b.shot]=[...new Set([...(requirements[b.shot]??[]),...required])];
   }
   // Include causal response recipients, not only the direct effect writer.
   if(strict)for(const b of scoped)for(const a of b.actions??[])if(a.verb==='state')for(const e of a.effects)for(const r of e.responses??[])
    requirements[b.shot]=[...new Set([...(requirements[b.shot]??[]),r.entity])];
   return api.paperSceneBuild(ctx,world,{...config,requiredSubjects:requirements,
    ...((strict||planStrict)?{registerStateArtwork:registerArtwork}:{})});
  }
  return api.paperSceneBuild(ctx,world,planStrict?{...config,registerStateArtwork:registerArtwork}:config);
 };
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
 const ranges={walk:['start','end'],carry:['start','end'],relocate:['start','grasp','lift','arrive','place','end'],'seat-transition':['start','change','end'],conversation:['start','end'],transfer:['reach','grasp','lift','travel','place','release'],reach:['start','contact','release','end']};
 ctx.beats=Object.freeze({
  compile({cast,params={},worldSpec=null}={}){
   if(!beatData||coverage.length||!cast)fail('measured production schedule and project cast required; compile once');
   const shots=new Set(ctx.shots.map(s=>s.id)),rows=beatData.rows.filter(b=>shots.has(b.shot)),stateActions=[],performances=Object.create(null),events=[],pending=[],measurements=[];
   if(!rows.length)fail('no group beats');
   for(const b of rows){
    const ids=b.kind==='hold'?b.hold.subjects:b.actions.flatMap(a=>a.subjects);
    for(const id of ids)if(!Object.hasOwn(cast,id)||cast[id]?.kind!==beatData.cast[id]?.kind)fail('missing project cast '+id);
    if(b.kind==='hold'){pending.push({id:b.id,status:'executed',kind:'hold',type:b.hold.type,start:b.start,end:b.end});continue;}
    for(const a of b.actions){
     if(a.verb==='state'){
      stateActions.push({id:a.id,start:a.window?a.window.start_sample/rate:b.start,end:a.window?a.window.end_sample/rate:b.end,effects:a.effects,after:a.after??[]});continue
     }
     let p=params[a.id];if(!p)fail('missing verb parameters '+a.id);
     const owns=actor=>!!actor&&a.subjects.some(id=>cast[id]?.kind==='person'&&(cast[id]?.actor===actor||cast[id]?.cases?.some(c=>c.actor===actor)));
     if(a.verb==='conversation'){
      if(!Array.isArray(p.people)||!p.people.length||!p.people.every(person=>person&&owns(person.actor)))fail('conversation actor outside cast');
      p={...p,people:p.people.map(person=>({...person,...(!person.speech&&!person.vocalActivity&&ctx.narration.vocal(person.id)?{vocalActivity:ctx.narration.vocal(person.id)}:{})}))};
     }else if(!owns(p.actor))fail('actor outside cast');
     if(['transfer','carry','relocate'].includes(a.verb)&&(!p.prop||!a.subjects.some(id=>cast[id]?.kind==='object'&&(cast[id]?.prop===p.prop||cast[id]===p.prop))))fail('prop outside cast');
     const action=ctx.beats.perform({verb:a.verb,shot:b.shot,span:{phrase_index:b.phraseIndex},at:a.at,params:p},report=>measurements.push(report));
     performances[a.id]=action;
     for(const [i,e] of action.events.entries()){
      const material=a.materials?.[e.kind];if(!material)continue;
      const st=action.at(e.at),position=e.kind==='footstep'?st.feet[e.side].sole:st.position,sample=Math.round(e.at*rate);
      if(!Array.isArray(position)||position.length!==2||!position.every(Number.isFinite))fail('invalid contact position');
      if(!Number.isSafeInteger(sample)||sample<0||sample>timeline.audio.sample_count)fail('contact outside narration');
      if(sample<timeline.audio.sample_count)events.push({id:a.id+'-'+i,sample,action:e.kind,material,position});
     }
    }
    pending.push({id:b.id,status:'executed',kind:'action',start:b.start,end:b.end,actions:b.actions.map(a=>a.id)});
   }
   let world=null;
   if(stateActions.length||worldSpec!==null){
    if(!worldSpec||!Array.isArray(worldSpec.entities))fail('state beats need initial world');
    // A native style group may use a different projected plane. Carry only the
    // last measured values of explicitly declared properties of the same cast
    // entity; never carry screen coordinates, attachment geometry or sound events.
    const first=Math.min(...rows.map(b=>b.start)),entities=worldSpec.entities.map(e=>({
     ...e,properties:Object.fromEntries(Object.entries(e.properties??{}).map(([key,value])=>[key,{...value}]))
    }));
    const byId=new Map(entities.map(e=>[e.id,e]));
    for(const prior of beatData.rows.filter(b=>!shots.has(b.shot)&&b.kind==='action'&&b.end<=first).sort((a,b)=>a.end-b.end)){
     for(const action of prior.actions.filter(a=>a.verb==='state').sort((a,b)=>(a.window?.end_sample??Math.round(prior.end*rate))-(b.window?.end_sample??Math.round(prior.end*rate))))for(const effect of action.effects){
      const entity=byId.get(effect.entity);
      const ownsEntity=entity&&Object.hasOwn(cast,effect.entity)&&cast[effect.entity]?.kind===beatData.cast[effect.entity]?.kind;
      for(const [name,value] of Object.entries(ownsEntity?(effect.properties??{}):{})){
       if(!Object.hasOwn(entity.properties,name))continue;
       const channel=entity.properties[name];
       const valid=channel.kind==='number'?typeof value==='number'&&Number.isFinite(value):channel.kind==='boolean'?typeof value==='boolean':channel.kind==='enum'&&typeof value==='string'&&value.length>0&&value.length<=80;
       if(!valid)fail('incompatible persistent property '+effect.entity+'/'+name);
       channel.value=value;
      }
      for(const r of effect.responses??[]){
       const target=byId.get(r.entity),channel=target?.properties?.[r.property];
       if(!channel||!Object.hasOwn(cast,r.entity)||cast[r.entity]?.kind!==beatData.cast[r.entity]?.kind)continue;
       const value=effect.properties?.[r.driver]*r.factor+r.offset;
       if(channel.kind!=='number'||!Number.isFinite(value))fail('incompatible persistent causal response '+r.entity+'/'+r.property);
       channel.value=value;
      }
     }
    }
    // Prior-group dependencies were resolved on the absolute beat clock by admission.
    const local=new Set(stateActions.map(a=>a.id));
    world=ctx.scene.world(ctx.scene.actions({...worldSpec,entities,version:1,actions:stateActions.map(a=>({...a,after:a.after.filter(id=>local.has(id))}))}).spec);
    for(const a of stateActions){const x=world.at(a.start),y=world.at(a.end);if(!a.effects.some(e=>JSON.stringify(x.pose(e.entity))!==JSON.stringify(y.pose(e.entity))||JSON.stringify(x.properties(e.entity))!==JSON.stringify(y.properties(e.entity))))fail('no measured state change '+a.id);}
    events.push(...world.soundEvents(rate));
   }
   if(events.some(e=>!Number.isSafeInteger(e.sample)||e.sample<0||e.sample>timeline.audio.sample_count))fail('sound outside narration');
   if(events.length>64||new Set(events.map(e=>e.id)).size!==events.length)fail('sound event budget or duplicate');
   const soundEvents=events.filter(e=>e.sample<timeline.audio.sample_count).sort((a,b)=>a.sample-b.sample||a.id.localeCompare(b.id));
   // Publish successful coverage only after every action and world check completes.
   for(const report of measurements)ctx.recordConstructionAction?.(report);
   coverage.push(...pending);
   // Consumers can bind the exact compiled world, not an independent imitation.
   ctx.compiledBeatWorld=()=>world;
   ctx.sceneSoundEvents=()=>soundEvents.map(e=>({...e,...(e.position?{position:e.position.slice()}: {})}));
   return {world,performances,rows:coverage.slice(),soundEvents:ctx.sceneSoundEvents()};
  },
  perform(spec,record=null){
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
   return perform(record?{...ctx,recordConstructionAction:record}:ctx,{verb:spec.verb,shot:spec.shot,params:spec.params,times,anchors:Object.fromEntries(keys.map((k,i)=>[k,pins[i]])),phraseIndex:span});
  }
 });
}
