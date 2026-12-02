// Measured sample clock and explicit semantic actions. Geometry and meaning remain project authored.
export function resolveBeats(spec,timeline,shots){
 const fail=m=>{throw Error('beats: '+m)},id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
 const {sample_rate:rate,sample_count:count}=timeline.audio,cast=spec?.cast;
 if(!Number.isSafeInteger(rate)||rate<=0||!Number.isSafeInteger(count)||count<=0||spec?.schema!=='video-creator.beats'||spec.version!==1||!Array.isArray(spec.beats)||!spec.beats.length||spec.beats.length>512||!cast||typeof cast!=='object'||Array.isArray(cast)||Object.keys(cast).length>32)fail('invalid schedule');
 for(const [k,c] of Object.entries(cast))if(!id(k)||!['person','object','environment'].includes(c?.kind)||typeof c.module!=='string'||!c.module.startsWith('visual/cast/')||typeof c.export!=='string'||!(/^[a-f0-9]{64}$/).test(c.sha256??''))fail('invalid cast '+k);
 const phrases=timeline.records.filter(r=>r.kind==='phrase'),seen=new Set(),actions=new Set();let cursor=0;
 const rows=spec.beats.map(row=>{
  if(!row||!id(row.id)||seen.has(row.id)||!id(row.shot))fail('invalid beat');seen.add(row.id);
  const span=row.span??{};
  if(Object.hasOwn(span,'phrase_index')&&(!Number.isInteger(span.phrase_index)||Object.hasOwn(span,'start_sample')||Object.hasOwn(span,'end_sample')))fail('ambiguous or invalid phrase span');
  const p=Number.isInteger(span.phrase_index)?phrases[span.phrase_index]:null;
  if(Number.isInteger(span.phrase_index)&&!p)fail('unknown phrase');
  const a=p?p.start:span.start_sample,z=p?p.end:span.end_sample;
  if(!Number.isSafeInteger(a)||!Number.isSafeInteger(z)||a!==cursor||z<=a||z>count)fail('gaps or overlaps in measured beats');
  const s=shots.find(s=>s.id===row.shot);
  if(!s||a/rate<s.start.seconds-1e-8||z/rate>s.end.seconds+1e-8)fail('beat crosses shot');
  const subjects=x=>Array.isArray(x)&&x.length>0&&new Set(x).size===x.length&&x.every(k=>Object.hasOwn(cast,k));
  if(!Array.isArray(row.claims)||row.claims.some(c=>!id(c)))fail('claim list required');
  if(row.kind==='action'){
   if(!Array.isArray(row.actions)||!row.actions.length||row.actions.length>16)fail('missing actions');
   for(const x of row.actions){
    if(!id(x?.id)||actions.has(x.id)||!['walk','transfer','conversation','reach','state'].includes(x.verb)||!subjects(x.subjects))fail('invalid action');
    actions.add(x.id);
    if(x.verb==='state'){if(!Array.isArray(x.effects)||!x.effects.length||x.effects.some(e=>!e||!x.subjects.includes(e.entity)))fail('state effects need named subjects')}
    else if(!p||!x.subjects.some(k=>cast[k].kind==='person'))fail('human action needs measured phrase and person');
   }
  }else if(row.kind!=='hold'||!['establishing','evidence-read','data-compare','continuity','explanation'].includes(row.hold?.type)||!subjects(row.hold.subjects))fail('typed hold needs subjects');
  cursor=z;return {...row,start:a/rate,end:z/rate,phraseIndex:p?span.phrase_index:null};
 });
 if(cursor!==count)fail('beats do not cover narration');
 return {cast,rows,rate,count};
}
