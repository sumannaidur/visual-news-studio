// Measured sample clock and explicit semantic actions. Geometry and meaning remain project authored.
export function resolveBeats(spec,timeline,shots,scope=null){
 const fail=m=>{throw Error('beats: '+m)},id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
 const {sample_rate:rate,sample_count:count}=timeline.audio,cast=spec?.cast;
 if(!Number.isSafeInteger(rate)||rate<=0||!Number.isSafeInteger(count)||count<=0||spec?.schema!=='video-creator.beats'||spec.version!==1||!Array.isArray(spec.beats)||!spec.beats.length||spec.beats.length>512||!cast||typeof cast!=='object'||Array.isArray(cast)||Object.keys(cast).length>32)fail('invalid schedule');
 for(const [k,c] of Object.entries(cast))if(!id(k)||!['person','object','environment'].includes(c?.kind)||typeof c.module!=='string'||!c.module.startsWith('visual/cast/')||typeof c.export!=='string'||!(/^[a-f0-9]{64}$/).test(c.sha256??''))fail('invalid cast '+k);
 if(scope&&(!Number.isSafeInteger(scope.start)||!Number.isSafeInteger(scope.end)||scope.start<0||scope.end<=scope.start||scope.end>count||
    shots.length!==1||(shots[0].start.sample??Math.round(shots[0].start.seconds*rate))!==scope.start||(shots[0].end.sample??Math.round(shots[0].end.seconds*rate))!==scope.end))fail('invalid isolated beat scope');
 const phrases=timeline.records.filter(r=>r.kind==='phrase'),seen=new Set(),actions=new Set();let cursor=scope?.start??0;
 const rows=spec.beats.map(row=>{
  if(!row||!id(row.id)||seen.has(row.id)||!id(row.shot))fail('invalid beat');seen.add(row.id);
  const span=row.span??{};
  if(Object.hasOwn(span,'phrase_index')&&(!Number.isInteger(span.phrase_index)||Object.hasOwn(span,'start_sample')||Object.hasOwn(span,'end_sample')))fail('ambiguous or invalid phrase span');
  const p=Number.isInteger(span.phrase_index)?phrases[span.phrase_index]:null;
  if(Number.isInteger(span.phrase_index)&&!p)fail('unknown phrase');
  const a=p?p.start:span.start_sample,z=p?p.end:span.end_sample;
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(z)||a!==cursor||z<=a||z>count)fail('gaps or overlaps in measured beats');
  const s=shots.find(s=>s.id===row.shot);
  if(!s||a<(s.start.sample??Math.round(s.start.seconds*rate))||z>(s.end.sample??Math.round(s.end.seconds*rate)))fail('beat crosses shot');
  const subjects=x=>Array.isArray(x)&&x.length>0&&new Set(x).size===x.length&&x.every(k=>Object.hasOwn(cast,k));
  if(!Array.isArray(row.claims)||row.claims.some(c=>!id(c)))fail('claim list required');
  if(row.kind==='action'){
   if(!Array.isArray(row.actions)||!row.actions.length||row.actions.length>16)fail('missing actions');
   for(const x of row.actions){
    if(!id(x?.id)||actions.has(x.id)||!['walk','carry','relocate','transfer','conversation','reach','seat-transition','state'].includes(x.verb)||!subjects(x.subjects))fail('invalid action in '+row.id+'/'+String(x?.id??'<missing>')+'; expected unique id, verb walk|carry|relocate|transfer|conversation|reach|seat-transition|state, and subjects naming declared cast IDs');
    actions.add(x.id);
    if(x.verb==='state'){
     if(!Array.isArray(x.effects)||!x.effects.length||x.effects.some(e=>!e||!x.subjects.includes(e.entity)))fail('state effects need named subjects');
     for(const e of x.effects)if(!Object.hasOwn(e,'pose')&&(!e.properties||typeof e.properties!=='object'||Array.isArray(e.properties)||!Object.keys(e.properties).length))fail('state effect requires actual target pose or nonempty properties: '+x.id+' / '+e.entity+'; property/from/to descriptors are not executable');
     for(const e of x.effects)if(e.responses!==undefined&&(!Array.isArray(e.responses)||e.responses.some(r=>!r||!x.subjects.includes(r.entity))))fail('causal responses need named subjects');
     if(x.window!==undefined){
      const w=x.window;
      if(!w||!Number.isSafeInteger(w.start_sample)||!Number.isSafeInteger(w.end_sample)||w.start_sample<a||w.end_sample>z||w.end_sample<=w.start_sample)fail('state action window outside beat');
     }
     if(x.after!==undefined&&(!Array.isArray(x.after)||x.after.length>16||new Set(x.after).size!==x.after.length||x.after.some(k=>!id(k)||k===x.id)))fail('invalid state dependencies');
    }
    else if(!p||!x.subjects.some(k=>cast[k].kind==='person'))fail('human action needs measured phrase and person');
   }
  }else{
   if(row.kind!=='hold')fail('beat '+row.id+' needs kind action or hold');
   if(!['establishing','evidence-read','data-compare','continuity','explanation'].includes(row.hold?.type))fail('beat '+row.id+' typed hold needs hold.type: establishing, evidence-read, data-compare, continuity or explanation');
   if(!subjects(row.hold.subjects))fail('beat '+row.id+' typed hold needs subjects naming declared cast');
  }
  cursor=z;return {...row,start:a/rate,end:z/rate,phraseIndex:p?span.phrase_index:null};
 });
 if(cursor!==(scope?.end??count))fail(scope?'beats do not cover isolated shot':'beats do not cover narration');
 const stateWindows=new Map();
 for(const row of rows)for(const x of row.actions??[])if(x.verb==='state')stateWindows.set(x.id,{start:x.window?x.window.start_sample/rate:row.start,end:x.window?x.window.end_sample/rate:row.end,shot:row.shot,after:x.after??[]});
 // Cross-group dependencies are checked on the common narration clock before native compilation.
 for(const [key,w] of stateWindows)for(const dep of w.after){
  const prior=stateWindows.get(dep);
  if(!prior||prior.end>w.start+1e-9)fail('state dependency not completed before '+key);
 }
 return {cast,rows,rate,count};
}

/** Check declared semantic coverage; not an aesthetic or factual classifier. */
export function verifyVisualIntent(beats,shots,geometry=null,fps=30){
 const fail=m=>{throw Error('visual intent: '+m)};
 const note=x=>typeof x==='string'&&x.trim().length>=12&&x.length<=2000;
 for(const s of shots){
  const v=s.visual_intent,rows=beats.rows.filter(b=>b.shot===s.id);
  if(!v||!['action','comparison','evidence','continuity'].includes(v.mode)||!note(v.subject)||!note(v.reason))fail('shot '+s.id+' requires concrete visual_intent');
  if(v.mode==='action'){
   if(!['before','change','after'].every(k=>note(v[k]))||new Set([v.before,v.change,v.after].map(x=>x.trim())).size!==3)fail('action shot needs distinct before/change/after: '+s.id);
   if(!rows.some(b=>b.kind==='action'))fail('action shot '+s.id+' cannot be all holds');
  }else if(!note(v.hold_reason))fail('static shot requires specific hold reason');
  if(rows.some(b=>b.kind==='hold'&&!note(b.hold?.reason)))fail('each hold needs an interval-specific reason');
 }
 if(geometry){
  if(!Number.isFinite(fps)||fps<=0||!Array.isArray(geometry.shots))fail('invalid native geometry clock');
  for(const s of geometry.shots){
   const shot=shots.find(x=>x.id===s.shot);
   if(!shot)fail('geometry shot missing');
   for(const c of s.checks??[]){
    // A ratio or retained contact may be meaningful in a static/hold beat.
    // Travel and compression must be actions.
    if(c.kind==='ratio'||c.kind==='contact')continue;
    if(shot.visual_intent.mode!=='action')fail('native action check '+c.id+' cannot be declared static');
    if(!Array.isArray(c.frames)||c.frames.length<2||c.frames.some(x=>!Number.isSafeInteger(x)))fail('action check needs measured frames');
    if(!beats.rows.some(b=>b.shot===s.shot&&b.kind==='action'&&b.start<=c.frames[0]/fps+1e-7&&b.end>=c.frames.at(-1)/fps-1e-7))fail('native action check '+c.id+' must fit a measured action beat');
   }
  }
 }
 return true;
}

// Route from authored visual jobs, not narration keywords. Keep an explicit style choice authoritative.
// Scores are transparent preferences, not claims of renderer quality or topic understanding.
export function visualStyleRoutes(beats,shots,{available,selected=null}={}){
 const fail=m=>{throw Error('visual style routing: '+m)};
 const native=['paper-explainer','tech-explainer','flat-science','data-storytelling','documentary','whiteboard','kinetic-typography','x-ray-explainer','cinematic-world'];
 if(!Array.isArray(available)||!available.length||available.some(s=>!native.includes(s))||new Set(available).size!==available.length)fail('available qualified native styles required');
 if(selected!==null&&selected!=='auto'&&selected!=='adaptive-hybrid'&&!available.includes(selected))fail('explicit style unavailable');
 const rows=shots.map(s=>{
  const bs=beats.rows.filter(b=>b.shot===s.id),actions=bs.flatMap(b=>b.actions??[]),holds=bs.filter(b=>b.kind==='hold').map(b=>b.hold.type);
  const mode=s.visual_intent?.mode;
  const human=actions.some(a=>a.verb!=='state');
  const job=s.visual_intent?.visual_job??(mode==='evidence'||holds.includes('evidence-read')?'evidence':mode==='comparison'||holds.includes('data-compare')?'comparison':human?'human-action':mode==='action'?'mechanism':'continuity');
  const ranked={
   evidence:['documentary','paper-explainer','tech-explainer'],
   comparison:['data-storytelling','flat-science','tech-explainer','paper-explainer'],
   'human-action':['paper-explainer','cinematic-world','tech-explainer'],
   mechanism:['tech-explainer','flat-science','paper-explainer','cinematic-world'],
   interior:['x-ray-explainer','tech-explainer','flat-science'],
   spatial:['cinematic-world','paper-explainer','tech-explainer'],
   concept:['flat-science','whiteboard','paper-explainer'],
   typography:['kinetic-typography','paper-explainer'],
   continuity:['paper-explainer','tech-explainer','cinematic-world']
  }[job];
  if(!ranked)fail('unknown visual job '+job);
  const candidates=[...ranked.filter(x=>available.includes(x)),...available.filter(x=>!ranked.includes(x))];
  const explicit=selected&&selected!=='auto'&&selected!=='adaptive-hybrid'?selected:null;
  return {shot:s.id,job,candidates,recommended:explicit??candidates[0],actual:s.style??explicit??null};
 });
 // Continuity preference: retain a suitable preceding carrier for a continuity shot.
 for(let i=1;i<rows.length;i++)if(rows[i].job==='continuity'&&(!selected||['auto','adaptive-hybrid'].includes(selected)))rows[i].recommended=rows[i-1].recommended;
 const groups=[];
 for(const row of rows){const last=groups.at(-1);if(last?.style===row.recommended)last.shots.push(row.shot);else groups.push({style:row.recommended,shots:[row.shot]});}
 return {rows,groups,scope:'advisory visual-job routing; preserve explicit selection and review actual subject, evidence, style capability and cut continuity'};
}
