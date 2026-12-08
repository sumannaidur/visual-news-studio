// Adaptive Hybrid: dispatch existing native backends over one absolute narration clock.
// One live Chromium session; cuts between groups. No segmented audio, frame concatenation or fake styles.
import {readFile,realpath,stat} from 'node:fs/promises';
import {dirname,resolve,relative,isAbsolute,sep,extname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {findChrome} from '../../lib/chrome.mjs';
import {checkCueUse} from '../../lib/resolved-plan.mjs';
import {verifyAssets} from '../documentary/backend.mjs';
import {assembleSources} from '../../lib/assemble-sources.mjs';
import {compileSceneActions} from '../../lib/scene-actions.mjs';
import {createSceneWorld} from '../../lib/scene-world.mjs';
const here=dirname(fileURLToPath(import.meta.url));
export const NATIVE=['paper-explainer','whiteboard','flat-science','tech-explainer','data-storytelling','kinetic-typography','x-ray-explainer','documentary','3d-explainer','cinematic-world'];
const fail=m=>{throw Object.assign(new Error('Adaptive Hybrid: '+m),{code:'hybrid-invalid'});};
const hash=b=>createHash('sha256').update(b).digest('hex');
const pin=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const inside=(root,path)=>{const r=relative(root,path);return !!r&&!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);};
export function validateGroups(doc,plan){
  if(doc?.schema!=='video-creator.hybrid' || doc.version!==1 || !Array.isArray(doc.groups) || !doc.groups.length || doc.groups.length>64)fail('manifest needs 1..64 ordered groups');
  if(doc.sharedWorld!==undefined&&(!doc.sharedWorld||typeof doc.sharedWorld.path!=='string'||!pin(doc.sharedWorld.sha256)))fail('shared world needs pinned project manifest');
  const seen=new Set(),ids=[];
  for(const [i,g] of doc.groups.entries()){
    if(!g||!NATIVE.includes(g.style)||!Array.isArray(g.shots)||!g.shots.length||typeof g.topic!=='string'||!pin(g.sha256)||g.shots.some(s=>typeof s!=='string'||!/^[a-z][a-z0-9-]*$/.test(s)||seen.has(s)))fail('invalid group '+i);
    if(g.sharedWorld!==undefined&&typeof g.sharedWorld!=='boolean')fail('invalid shared world participation');
    if(g.sharedWorld&&(!doc.sharedWorld||['3d-explainer','cinematic-world'].includes(g.style)))fail('shared projected world requires pinned manifest and 2D native group');
    for(const id of g.shots){if(seen.has(id))fail('duplicate shot '+id);seen.add(id);ids.push(id);}
    if(i&&doc.groups[i-1].style===g.style)fail('merge adjacent groups of the same style');
    if(g.assets!==undefined&&(g.style!=='documentary'||typeof g.assets?.manifest!=='string'||!pin(g.assets.sha256)))fail('assets require documentary and pinned manifest');
  }
  if(doc.sharedWorld&&doc.groups.filter(g=>g.sharedWorld).length<2)fail('shared world needs at least two participating groups');
  if(plan){
    if(plan.style!=='adaptive-hybrid'||!Array.isArray(plan.shots)||JSON.stringify(ids)!==JSON.stringify(plan.shots.map(s=>s.id)))fail('groups must cover adaptive-hybrid plan shots in exact order');
    for(const g of doc.groups)for(const id of g.shots)if(plan.shots.find(s=>s.id===id)?.style!==g.style)fail('group style differs from resolved plan: '+id);
  }
  return doc.groups;
}
// Build one absolute-clock projected world from authored initial geometry and measured
// state actions. No interpolation of independent native worlds or fabricated physics.
export function compileProjectWorld(doc,plan,narrationData,timeline){
 if(doc?.schema!=='video-creator.project-world'||doc.version!==1||!Array.isArray(doc.assets)||!doc.assets.length||
    !Array.isArray(doc.world?.entities)||!doc.world.entities.length)fail('invalid project world manifest');
 for(const key of ['materials','environment']){
  const value=doc[key];
  if(!value||typeof value!=='object'||Array.isArray(value))fail('project world needs authored '+key);
 }
 if(doc.world.actions!==undefined||doc.world.events!==undefined)fail('project world uses measured state beats; local Foley stays native');
 const ids=new Set(doc.world.entities.map(e=>e.id)),factories=new Set(doc.assets.map(a=>a.export));
 if(doc.world.entities.some(e=>!factories.has(e.asset)))fail('shared entity needs pinned authored factory');
 const rate=timeline.audio.sample_rate;
 if(!Number.isSafeInteger(rate)||rate<=0||!Number.isFinite(plan.duration))fail('invalid project world clock');
 const actions=[];
 for(const beat of narrationData?.production?.beats?.rows??[]){
  if(beat.kind!=='action')continue;
  for(const a of beat.actions.filter(a=>a.verb==='state')){
   const effects=a.effects.filter(e=>ids.has(e.entity));
   if(a.effects.some(e=>!ids.has(e.entity)&&(e.responses??[]).some(r=>ids.has(r.entity)))||
      effects.some(e=>(e.responses??[]).some(r=>!ids.has(r.entity))))fail('shared causal response crosses unshared entity '+a.id);
   if(effects.length)actions.push({id:a.id,start:a.window?a.window.start_sample/rate:beat.start,end:a.window?a.window.end_sample/rate:beat.end,effects,after:a.after??[]});
  }
 }
 const included=new Set(actions.map(a=>a.id));
 // The full production beat contract already validates dependencies; only shared writes are compiled here.
 const clock={duration:plan.duration,cue:id=>{const c=plan.cues?.[id];if(!c)fail('unknown shared cue '+id);return c.seconds;},
  shot:id=>{const s=plan.shots.find(s=>s.id===id);if(!s)fail('unknown shared shot '+id);return {start:s.start.seconds,end:s.end.seconds};},
  turns:(narrationData?.turns??[]).map(w=>({...w,start:w.start/rate,end:w.end/rate}))};
 const compiled=compileSceneActions({...doc.world,version:1,actions:actions.map(a=>({...a,after:a.after.filter(id=>included.has(id))}))},clock).spec;
 // World keys may contain global cue/shot anchors; use full clock at admission and
 // normalize explicit world anchor references for native groups with sliced plans.
 function absolute(v){
  if(typeof v==='number')return v;
  if(v&&typeof v.cue==='string')return clock.cue(v.cue)+(v.offset_ms??0)/1000;
  if(v&&typeof v.shot==='string'&&['start','end'].includes(v.edge))return clock.shot(v.shot)[v.edge]+(v.offset_ms??0)/1000;
  fail('invalid project world time reference');
 }
 const spec={...compiled,entities:compiled.entities.map(e=>({...e,keys:e.keys.map(k=>[absolute(k[0]),...k.slice(1)]),
  bindings:(e.bindings??[]).map(r=>({...r,from:absolute(r.from),to:absolute(r.to)}))})),
  contacts:(compiled.contacts??[]).map(r=>({...r,from:absolute(r.from),to:absolute(r.to)}))};
 createSceneWorld(spec,clock);
 return {spec,materials:doc.materials,environment:doc.environment,entities:[...ids],actions:actions.map(a=>a.id)};
}
 // Sample just inside each side of a native cut, never on an ambiguous boundary.
export function boundaryViews(groups){
  const rows=[];
  for(let i=1;i<groups.length;i++){
    const a=groups[i-1],b=groups[i];
    if(!Number.isFinite(a.start)||!Number.isFinite(a.end)||!Number.isFinite(b.start)||!Number.isFinite(b.end)||a.end<=a.start||b.end<=b.start||Math.abs(a.end-b.start)>1e-8)fail('invalid boundary clock');
    const dt=Math.min(.001,(a.end-a.start)/4,(b.end-b.start)/4);
    rows.push({from:a.style,to:b.style,at:b.start,before:b.start-dt,after:b.start+dt,
      beforeKey:'hybrid-cut-'+i+'-before',afterKey:'hybrid-cut-'+i+'-after'});
  }
  return rows;
}
export function groupAt(groups,t){
  if(!Number.isFinite(t)||!groups.length)fail('invalid seek');
  let i=groups.findLastIndex(g=>g.start<=t);
  return Math.max(0,i);
}
// Merge contact evidence on the same absolute sample clock as the existing Foley mixer.
// Do not renumber, offset, silently truncate or invent contact positions across style cuts.
export function mergeSceneSoundEvents(results,groups,audio){
  const rate=audio?.sample_rate,count=audio?.sample_count;
  if(!Number.isSafeInteger(rate)||rate<=0||!Number.isSafeInteger(count)||count<=0||results.length!==groups.length)fail('invalid hybrid sound clock');
  const rows=[],ids=new Set();
  for(const [i,result] of results.entries()){
    const events=result.sceneSoundEvents??[],g=groups[i];
    if(!Array.isArray(events)||!Number.isFinite(g.start)||!Number.isFinite(g.end)||g.end<=g.start)fail('invalid native contact evidence');
    const start=Math.round(g.start*rate),end=Math.round(g.end*rate);
    for(const e of events){
      if(!e||typeof e.id!=='string'||!e.id.trim()||ids.has(e.id))fail('duplicate or invalid hybrid contact id');
      if(!Number.isSafeInteger(e.sample)||e.sample<0||e.sample>=count||e.sample<start||e.sample>end)fail('contact outside native group or narration clock: '+e.id);
      if(typeof e.action!=='string'||!e.action.trim()||typeof e.material!=='string'||!e.material.trim())fail('invalid hybrid contact material: '+e.id);
      if(e.position!==undefined&&(!Array.isArray(e.position)||e.position.length!==2||!e.position.every(Number.isFinite)))fail('invalid hybrid contact position: '+e.id);
      ids.add(e.id);
      rows.push({...e,...(e.position?{position:e.position.slice()}: {})});
      if(rows.length>64)fail('combined Foley exceeds existing 64-event mixer limit');
    }
  }
  return rows.sort((a,b)=>a.sample-b.sample||a.id.localeCompare(b.id));
}

// A native group may be reinstalled when the viewer seeks backwards. Its
// generated state and sound evidence must not drift from the initial install.
export function verifyReinstall(previous,current){
  for(const key of ['shots','beatCoverage','sceneSoundEvents','constructionActions','projectWorld']){
    if(JSON.stringify(previous[key]??null)!==JSON.stringify(current[key]??null))fail('native reinstall changed '+key);
  }
}

const native=async id=>(await import(pathToFileURL(join(here,'..',id,'backend.mjs')).href)).backend;
export const backend={
  name:'adaptive-hybrid',sources:[fileURLToPath(import.meta.url)],
  requirements:[{name:'chromium-browser',required:true,purpose:'sequential native style rendering'}],
  probe({chrome}={}){try{return {ok:true,browser:findChrome(chrome)}}catch(e){return {ok:false,reason:e.message}}},
  open(){fail('load through render/preflight with a hybrid manifest');}
};
export async function prepareHybrid(args){
  if(!args.plan||args.backend||args.options!==undefined||(!args.captions&&!args['no-captions']))fail('requires --plan and explicit --captions or --no-captions; options belong to manifest');
  const root=await realpath(args.project);
  const file=await realpath(args.topic);if(!inside(root,file))fail('manifest must be project-local');
  const raw=await readFile(file);if(raw.length>256*1024)fail('manifest exceeds 256 KiB');
  const doc=JSON.parse(raw.toString('utf8')), rows=validateGroups(doc), sources=[fileURLToPath(import.meta.url)];
  async function input(p,sha,extensions){
    if(isAbsolute(p)||!inside(root,resolve(root,p)))fail('input must be project-relative: '+p);
    const f=await realpath(resolve(root,p));if(!inside(root,f)||!extensions.includes(extname(f).toLowerCase()))fail('input outside project or wrong extension: '+p);
    if((await stat(f)).size>4*1024*1024||hash(await readFile(f))!==sha)fail('input size/hash mismatch: '+p);
    return f;
  }
  let shared=null;
  if(doc.sharedWorld){
   const path=await input(doc.sharedWorld.path,doc.sharedWorld.sha256,['.json']);
   const manifest=JSON.parse(await readFile(path,'utf8')),files=new Map();
   if(manifest?.schema!=='video-creator.project-world'||manifest.version!==1||!Array.isArray(manifest.assets)||!manifest.assets.length||manifest.assets.length>32)fail('invalid project world manifest');
   sources.push(path,fileURLToPath(new URL('../../lib/assemble-sources.mjs',import.meta.url)));
   for(const a of manifest.assets){
    if(!a||typeof a.path!=='string'||!pin(a.sha256))fail('invalid shared factory pin');
    const f=await input(a.path,a.sha256,['.js','.mjs']);files.set(a.path,{path:f,sha256:a.sha256});sources.push(f);
   }
   // Validate dependency graph and exact source assembly before opening Chromium.
   const loadFactories=async()=>{
    if(hash(await readFile(path))!==doc.sharedWorld.sha256)fail('shared world changed after validation');
    const values=new Map();
    for(const [name,f] of files){const bytes=await readFile(f.path);if(hash(bytes)!==f.sha256)fail('shared factory changed after validation: '+name);values.set(name,bytes.toString('utf8'));}
    return values;
   };
   const wrap=(values,topicSource,topicPin)=>assembleSources({schema:'video-creator.scene-source',version:1,assets:manifest.assets,topic:{path:'__native_topic__',sha256:topicPin}},
    s=>s.path==='__native_topic__'?'const vcProjectAssets=vcSceneAssets;\n'+topicSource:values.get(s.path)).output;
   wrap(await loadFactories(),'','0'.repeat(64));
   shared={manifest,loadFactories,wrap,sha256:doc.sharedWorld.sha256};
  }
  const prepared=[];
  for(const g of rows){
    const b=await native(g.style);const topic=await input(g.topic,g.sha256,['.js','.mjs']);let assets=null;
    if(g.assets){const manifest=await input(g.assets.manifest,g.assets.sha256,['.json']);assets={manifest,sha256:g.assets.sha256,evidence:true};await verifyAssets(assets);sources.push(manifest);}
    sources.push(topic,...b.sources);
    prepared.push({...g,b,topic,assets});
  }
  const checks=[...new Set(prepared.flatMap(g=>g.b.preflight.checks))];
  return {...backend,sources:[...new Set(sources)],plans:['video-creator.render-plan/1'],captions:['video-creator.captions/1'],
    revisionGroups:prepared.map(g=>({style:g.style,shots:g.shots,topic:g.topic,sha256:g.sha256,sharedWorld:g.sharedWorld===true,assets:g.assets?.sha256??null})),
    settings:{deviceScaleFactor:1,hybrid:'absolute-clock-cut-v1'},preflight:{checks},hasFlatScience:prepared.some(g=>g.style==='flat-science'),
    async open(openArgs){
      let active=0,session=await prepared[0].b.open(openArgs),version=session.version,groups=[],installArgs=null,results=[],closed=false,installed=false,ready=false,description=null,projectWorld=null;
      const cueIds=new Set();
      async function close(){
        installed=false;
        if(session){const s=session;session=null;await s.close();}
      }
      async function abort(error){
        closed=true;ready=false;
        try{await close();}catch(cleanup){throw new AggregateError([error,cleanup],'Adaptive Hybrid: operation and cleanup failed');}
        throw error;
      }
      function requireReady(){
        if(closed)fail('session closed');
        if(!ready||!session||!installed)fail('install before seeking or capturing');
        return session;
      }
      async function activate(i){
        if(closed)fail('session closed');
        if(session&&active===i&&installed)return session;
        try{
        if(session&&(active!==i||installed))await close();
        const g=groups[i];
        if(!session)session=await g.b.open(openArgs);
        if(session.version!==version)fail('native browser versions differ');
        const plan={...installArgs.plan,shots:g.planShots,cues:g.cues,hybridRange:{start:g.start,end:g.end}};
        const buf=await readFile(g.topic);if(hash(buf)!==g.sha256)fail('topic changed after validation: '+g.topic);
        const topicSource=g.sharedWorld?shared.wrap(await shared.loadFactories(),buf.toString('utf8'),g.sha256):buf.toString('utf8');
        const narrationData=g.sharedWorld?{...installArgs.narrationData,projectWorld}:installArgs.narrationData;
        const out=await session.install({...installArgs,plan,topicSource,narrationData,topicOptions:g.assets?{assets:g.assets}:undefined,presentation:'full-bleed'});
        if(g.sharedWorld&&(!out.projectWorld?.used||out.projectWorld.sha256!==shared.sha256))fail('participating group did not consume project world: '+g.style);
        if(out.presentation?.mode!=='full-bleed')fail('every group must use full-bleed');
        if(i&&out.presentation?.theme!==results[0]?.presentation?.theme)fail('native groups need consistent theme');
        if(i&&out.presentation.hook)fail('opening hook belongs only in first group');
        if(!i&&out.presentation.hook?.until>g.end)fail('opening hook crosses style boundary');
        if(JSON.stringify(out.shots.map(s=>[s.id,s.start,s.end]))!==JSON.stringify(g.planShots.map(s=>[s.id,s.start.seconds,s.end.seconds])))fail('native group timing differs from plan');
        checkCueUse(plan,out.planCuesUsed);
        if(results[i])verifyReinstall(results[i],out);
        const nextDescription=!i?await session.describe():null;
        results[i]=out;
        if(!i)description=nextDescription;
        active=i;installed=true;
        return session;
        }catch(error){return abort(error);}
      }
      const route=async t=>{requireReady();return activate(groupAt(groups,t));};
      return {version,close:async()=>{closed=true;ready=false;await close();},
        async install(a){
          if(closed)fail('session closed');
          if(installArgs)fail('one install per composite session');
          try{
          if(hash(Buffer.from(a.topicSource,'utf8'))!==hash(raw))fail('hybrid manifest changed after validation');
          installArgs=a;validateGroups(doc,a.plan);
          if(shared)projectWorld={...compileProjectWorld(shared.manifest,a.plan,a.narrationData,a.timeline),sha256:shared.sha256};
          if(a.presentation!=='full-bleed'||!a.captions)fail('hybrid requires resolved full-bleed configuration and explicit caption contract');
          groups=prepared.map(g=>{
            const planShots=g.shots.map(id=>a.plan.shots.find(s=>s.id===id));
            const start=planShots[0].start.seconds,end=planShots.at(-1).end.seconds;
            const cues=Object.fromEntries(Object.entries(a.plan.cues).filter(([,c])=>g.shots.includes(c.shot)));
            return {...g,planShots,start,end,cues};
          });
          for(const g of groups.slice(1))if(a.captions.cues.some(c=>c.start<g.start-1e-9&&c.end>g.start+1e-9))fail('style boundary cuts through a visible caption; move shot boundary or rebuild caption grouping');
          for(let i=0;i<groups.length;i++)await activate(i);
          const allCues=results.flatMap(r=>r.cues??[]);
          for(const [i,r] of results.entries())for(const c of r.cues??[]){if(c.at+.6>=groups[i].end&&i<groups.length-1)fail('visibility cue too near cross-style cut: '+c.id);if(cueIds.has(c.id)&&results.slice(0,i).some(v=>v.cues?.some(x=>x.id===c.id)))fail('cue target IDs must not repeat across style groups: '+c.id);cueIds.add(c.id);}
          const keys=[],composition={};
          for(const [i,r] of results.entries()){
            const g=groups[i],named=new Set();
            for(const [name,t] of r.checks?.keyframes??[]){
              if(t<g.start||t>=g.end&&i<groups.length-1)continue;
              if(t>g.end)continue;
              const key='g'+(i+1)+'-'+name;keys.push([key,t]);named.add(name);
              if(r.composition?.[name])composition[key]=r.composition[name];
            }
            if(Object.keys(r.composition??{}).some(n=>!named.has(n)))fail('composition keyframe outside its native group');
            for(const s of r.shots)keys.push(['g'+(i+1)+'-coverage-'+s.id,(s.start+s.end)/2]);
          }
          const cuts=boundaryViews(groups);
          // Real captured review keys on both sides of every style change.
          for(const cut of cuts)keys.push([cut.beforeKey,cut.before],[cut.afterKey,cut.after]);
          keys.sort((a,b)=>a[1]-b[1]);if(new Set(keys.map(k=>k[0])).size!==keys.length)fail('duplicate hybrid keyframe name');
          const first=results[0],last=groups.at(-1);
          const soundEvents=mergeSceneSoundEvents(results,groups,a.timeline.audio);
          await activate(0);
          ready=true;
          return {duration:a.plan.duration,shots:results.flatMap((r,i)=>r.shots.map(s=>({...s,style:groups[i].style}))),captions:first.captions,phrases:first.phrases,cues:allCues,
            checks:{keyframes:keys,repeatAt:(groups[0].start+groups[0].end)/2},planCuesUsed:results.flatMap(r=>r.planCuesUsed??[]),composition,
            sceneRuntime:{groups:results.map(r=>r.sceneRuntime??null)},
            ...(projectWorld?{projectWorld:{sha256:projectWorld.sha256,entities:projectWorld.entities,actions:projectWorld.actions,groups:results.map(r=>r.projectWorld??null),scope:'shared authored projected geometry and state; not pixel or artistic proof'}}:{}),
            ...(results.some(r=>r.constructionActions?.length)?{constructionActions:results.flatMap(r=>r.constructionActions??[])}:{}),
            beatCoverage:{rows:results.flatMap(r=>r.beatCoverage?.rows??[]),scope:'generated state only'},sceneSoundEvents:soundEvents,presentation:{...first.presentation},hybridGroups:groups.map(g=>({style:g.style,shots:g.shots,start:g.start,end:g.end,topicSha256:g.sha256,assetsSha256:g.assets?.sha256??null})),hybridDuration:last.end,hybridCuts:cuts};
          }catch(error){if(closed)throw error;return abort(error);}
        },
        describe:async()=>{requireReady();return description;},
        async seek(t){const s=await route(t),v=await s.seek(t);return {...v,opacity:{...Object.fromEntries([...cueIds].map(id=>[id,0])),...v.opacity}};},
        async inspect(t){return (await route(t)).inspect(t);},
        async measureAction(t,ids){const s=await route(t);if(typeof s.measureAction!=='function')fail('action measurement only on Flat Science');return s.measureAction(t,ids);},
        async inspectDom(w,h){return requireReady().inspectDom(w,h);},
        async inspectComposition(spec){return requireReady().inspectComposition(spec);},
        async capture(spec){return requireReady().capture(spec);},
        async captureClean(spec,original=null){const s=requireReady();if(typeof s.captureClean!=='function')fail('native group does not support paired clean capture');return s.captureClean(spec,original);}
      };
    }
  };
}
