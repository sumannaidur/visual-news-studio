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
 ctx.beatCoverage=()=>({rows:coverage.slice(),scope:'generated state only; no proof of pixels or meaning'});
 const clock={duration:ctx.duration,cue:ctx.cue,shot:ctx.shot,turns};
 const shared=narrationData?.projectWorld;
 let sharedRegistry=null,sharedUsed=false;
 const deepFreeze=v=>{if(v&&typeof v==='object'){for(const x of Object.values(v))deepFreeze(x);Object.freeze(v);}return v;};
 function projectWorld(){
  if(!shared)fail('no pinned project world in this native group');
  if(!sharedRegistry){
   const world=api.createSceneWorld(shared.spec,clock);
   sharedRegistry=Object.freeze({world,materials:deepFreeze(shared.materials),environment:deepFreeze(shared.environment),sha256:shared.sha256});
  }
  sharedUsed=true;return sharedRegistry;
 }
 if(shared)ctx.projectWorldEvidence=()=>({sha256:shared.sha256,used:sharedUsed});
 ctx.scene=Object.freeze({world:spec=>api.createSceneWorld(spec,clock),actions:spec=>api.compileSceneActions(spec,clock),projection:api.createSpatialProjection,craft:api.createSceneCraft,projectWorld});
 // Common projected-scene authoring, compiled into the existing measured state and native adapter.
 ctx.author=({width=720,sharedWorld=false}={})=>{
  if(!ctx.plan||!Number.isFinite(width)||width<=0)fail('author requires resolved plan and positive width');
  const entities=[],drawers=Object.create(null),shots=Object.create(null),cast=Object.create(null),params=Object.create(null);
  let backdrop=null,front=null,built=false;
  const pending=()=>{if(built)fail('author builder already compiled');};
  const name=id=>{if(typeof id!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id))fail('invalid author ID '+id);return id;};
  const pose=(v={})=>{
   if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['x','y','rotation','scale'].includes(k)))fail('named position requires x,y,rotation,scale');
   const {x=0,y=0,rotation=0,scale=1}=v;
   if(![x,y,rotation,scale].every(Number.isFinite)||scale<=0)fail('invalid named position/rotation/scale');return [x,y,rotation,scale];
  };
  const builder={
   subject(id,{asset=id,position={},properties={},draw,kind='object',actor,prop,cases,parent,anchors,bindings,depth,speaker}={}){
    pending();name(id);name(asset);if(Object.hasOwn(cast,id)||typeof draw!=='function')fail('duplicate subject or missing artwork '+id);
    if(!['object','person'].includes(kind))fail('invalid subject kind '+id);
    if(Object.hasOwn(drawers,asset)&&drawers[asset]!==draw)fail('conflicting asset drawer '+asset);
    if(!properties||typeof properties!=='object'||Array.isArray(properties))fail('properties must be named scalar values');
    const typed=Object.fromEntries(Object.entries(properties).map(([key,value])=>{
     name(key);const type=typeof value,kind=type==='string'?'enum':type;
     if(!['number','boolean','enum'].includes(kind)||(kind==='number'&&!Number.isFinite(value))||(kind==='enum'&&(!value||value.length>80)))fail('invalid initial property '+id+'/'+key);
     return [key,{kind,value}];
    }));
    entities.push({id,asset,pose:pose(position),properties:typed,...(parent===undefined?{}:{parent}),...(anchors===undefined?{}:{anchors}),...(bindings===undefined?{}:{bindings}),...(depth===undefined?{}:{depth}),...(speaker===undefined?{}:{speaker})});
    drawers[asset]=draw;cast[id]={kind,...(actor===undefined?{}:{actor}),...(prop===undefined?{}:{prop}),...(cases===undefined?{}:{cases})};return builder;
   },
   environment(draw,foreground){pending();if(typeof draw!=='function'||(foreground!==undefined&&typeof foreground!=='function'))fail('environment needs authored draw functions');backdrop=draw;front=foreground;return builder;},
   view(id,{subjects,camera=[],background,foreground,scene}={}){
    pending();const shot=ctx.plan.shots.find(s=>s.id===id);
    if(!shot||Object.hasOwn(shots,id)||!Array.isArray(subjects)||new Set(subjects).size!==subjects.length)fail('invalid or duplicate authored shot '+id);
    if(!Array.isArray(camera)||camera.length!==(shot.camera??[]).length)fail('one named camera view per planned moment '+id);
    const keys=camera.map((v,i)=>{
     if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['x','y','zoom','ease'].includes(k)))fail('named camera view required '+id);
     const {x=0,y=0,zoom=1,ease='smooth'}=v;
     if(![x,y,zoom].every(Number.isFinite)||zoom<1||zoom>4||Math.abs(x)>(1-1/zoom)/2+1e-8||Math.abs(y)>(1-1/zoom)/2+1e-8||!['linear','smooth'].includes(ease))fail('invalid camera framing '+id+' moment '+i);
     return [shot.camera[i].seconds,[x,y,zoom],ease];
    });
    if(!keys.length||keys[0][0]>shot.start.seconds+1e-9)keys.unshift([shot.start.seconds,keys[0]?.[1].slice()??[0,0,1],'smooth']);
    shots[id]={entities:subjects.slice(),cameraKeys:keys,...(background===undefined?{}:{background}),...(foreground===undefined?{}:{foreground}),...(scene===undefined?{}:{scene})};return builder;
   },
   action(id,parameters){pending();name(id);if(Object.hasOwn(params,id)||!parameters||typeof parameters!=='object'||Array.isArray(parameters))fail('invalid or duplicate action parameters '+id);params[id]=parameters;return builder;},
   build(){
    pending();built=true;if(!backdrop)fail('authored environment missing');
    const shared=sharedWorld?ctx.scene.projectWorld():null;
    if(shared){
     const known=new Map(shared.world.at(0).entities().map(e=>[e.id,e.asset]));
     for(const e of entities)if(known.get(e.id)!==e.asset)fail('subject does not match shared world '+e.id);
    }
    for(const shot of ctx.plan.shots){
     const v=shots[shot.id];if(!v)fail('missing authored shot '+shot.id);
     for(const id of v.entities)if(!Object.hasOwn(cast,id))fail('unknown authored subject '+id+' in '+shot.id);
    }
    if(!beatData&&Object.keys(params).length)fail('action parameters need measured production beats');
    if(beatData){
     const localIds=new Set(ctx.shots.map(s=>s.id));
     const human=new Set(beatData.rows.filter(b=>localIds.has(b.shot)&&b.kind==='action').flatMap(b=>b.actions.filter(a=>a.verb!=='state').map(a=>a.id)));
     for(const id of Object.keys(params))if(!human.has(id))fail('unknown or non-performance action parameters '+id);
    }
    const world=beatData?ctx.beats.compile({cast,params,...(sharedWorld?{sharedWorld:true}:{worldSpec:{entities}})}).world:shared?.world??ctx.scene.world(ctx.scene.actions({version:1,entities,actions:[]}).spec);
    return ctx.sceneBuild(world,{width,shots,drawers,background:backdrop,...(front?{foreground:front}:{})});
   }
  };return Object.freeze(builder);
 };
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
   return api.paperSceneBuild(ctx,world,{...config,requiredSubjects:requirements});
  }
  return api.paperSceneBuild(ctx,world,config);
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
  compile({cast,params={},worldSpec=null,sharedWorld=false}={}){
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
   if(sharedWorld){
    if(worldSpec!==null)fail('shared world and local worldSpec are mutually exclusive');
    world=projectWorld().world;
    const known=new Set(world.at(0).entities().map(e=>e.id));
    for(const a of stateActions){
     if(!shared.actions.includes(a.id)||a.effects.some(e=>!known.has(e.entity)))fail('state action not owned by project world '+a.id);
     const x=world.at(a.start),y=world.at(a.end);
     if(!a.effects.some(e=>JSON.stringify(x.pose(e.entity))!==JSON.stringify(y.pose(e.entity))||JSON.stringify(x.properties(e.entity))!==JSON.stringify(y.properties(e.entity))))fail('no measured shared state change '+a.id);
    }
    // Shared projected world has no global Foley events; group-local human events remain above.
   }else if(stateActions.length||worldSpec!==null){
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
