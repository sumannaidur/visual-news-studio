// Bounded native mixed-style diagnostic. Not a seven-stage production or artistic approval.
import {prepareHybrid} from '../styles/adaptive-hybrid/backend.mjs';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
const out=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('usage: node capture-hybrid.mjs <new benchmark directory prepared by run_hybrid.py>');
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const clockPath=join(out,'timeline.json'),timeline=await json(clockPath),audio=join(out,'narration.wav');
if(await hash(audio)!==timeline.audio.sha256)throw Error('narration hash mismatch');
const {sample_rate:rate,sample_count:count}=timeline.audio,duration=count/rate;
if(!(duration>0&&duration<=30))throw Error('bounded benchmark duration must be 0..30 seconds');
const rows=timeline.records.filter(r=>r.kind==='phrase');
const cabin=process.argv.includes('--cabin');
if(rows.length!==(cabin?5:4))throw Error('unexpected number of diagnostic utterances');
const cabinCut=cabin?rows[4].start/rate:duration;
const cut=rows[3].start/rate;
const bounds=[0,rows[1].start,rows[2].start,rows[3].start];
const names=['discussion-start','adviser-start','companion-start','discussion-end','scarcity-start'];
const cues=Object.fromEntries(names.map((id,i)=>{
 const sample=i===4?bounds[3]:bounds[i],shot=i===4?'scarcity':'discussion';
 return [id,{id,shot,object:i===4?'scarcity-board':'discussion-world',action:id,sample,seconds:sample/rate,timing_source:'measured-utterance-boundary'}];
}));
const shots=[{id:'discussion',style:'paper-explainer',start:{seconds:0,sample:0},end:{seconds:cut,sample:bounds[3]},cues:names.slice(0,4),camera:[]},
 {id:'scarcity',style:'tech-explainer',start:{seconds:cut,sample:bounds[3]},end:{seconds:duration,sample:count},cues:names.slice(4),camera:[]}];
if(cabin){
 const sample=rows[4].start;
 names.push('cabin-start');
 cues['cabin-start']={id:'cabin-start',shot:'cabin',object:'cabin-photo',action:'cabin-start',sample,seconds:cabinCut,timing_source:'measured-utterance-boundary'};
 shots[1].end={seconds:cabinCut,sample};
 // Its cue list was copied before the new documentary cue was appended.
 shots.push({id:'cabin',style:'documentary',start:{seconds:cabinCut,sample},end:{seconds:duration,sample:count},cues:['cabin-start'],camera:[]});
}
const plan={schema:'video-creator.render-plan',version:1,style:'adaptive-hybrid',duration,sample_rate:rate,sample_count:count,shots,cues};
await writeFile(join(out,'diagnostic-plan.json'),JSON.stringify(plan,null,2));
const activity=await json(join(out,'vocal-activity.json'));
if(activity.schema!=='video-creator.vocal-activity'||activity.version!==1||activity.audioSha256!==timeline.audio.sha256||
 activity.tracks?.length!==rows.length||activity.tracks.some((v,i)=>v.speaker!==rows[i].speaker||v.startSample!==rows[i].start||v.endSample!==rows[i].end||v.sampleRate!==rate))throw Error('vocal activity does not match narration');
const paper=await readFile(new URL('../tests/fixtures/parametric-discussion-topic.js',import.meta.url),'utf8');
const tech=await readFile(new URL('../tests/fixtures/parametric-scarcity-topic.js',import.meta.url),'utf8');
// Inline measured options into the project-local, hash-pinned diagnostic topic;
// the normal hybrid manifest and production options contract stay unchanged.
const paperSource='globalThis.paperTopicOptions='+JSON.stringify({expressive:true,vocalActivity:activity.tracks.slice(0,3)})+';\n'+paper+'\n;globalThis.paperTopic.presentation={...globalThis.paperTopic.presentation,theme:"visual-news"};\n';
const groups=[];
for(const [style,id,source] of [['paper-explainer','discussion',paperSource],['tech-explainer','scarcity',tech]]){
 const topic=id+'.js';await writeFile(join(out,topic),source);
 groups.push({style,shots:[id],topic,sha256:createHash('sha256').update(source).digest('hex')});
}
if(cabin){
 const source=await readFile(new URL('../tests/fixtures/parametric-cabin-topic.js',import.meta.url),'utf8');
 await writeFile(join(out,'cabin.js'),source);
 groups.push({style:'documentary',shots:['cabin'],topic:'cabin.js',sha256:createHash('sha256').update(source).digest('hex'),assets:{manifest:'evidence/assets-manifest.json',sha256:await hash(join(out,'evidence/assets-manifest.json'))}});
}
const topicSource=JSON.stringify({schema:'video-creator.hybrid',version:1,groups},null,2);
const topic=join(out,'hybrid.json');await writeFile(topic,topicSource);
const backend=await prepareHybrid({project:out,topic,plan:join(out,'diagnostic-plan.json'),'no-captions':true});
const fps=30,width=1080,height=720,frames=Math.ceil(duration*fps),dir=join(out,'frames');
await mkdir(dir);
const session=await backend.open({width,height,locale:'en-IN'});
let installed;
try{
  installed=await session.install({timeline,topicSource,plan,presentation:'full-bleed',captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  if(installed.constructionActions?.length!==1||installed.constructionActions[0].verb!=='conversation'||installed.constructionActions[0].metrics?.cast!==3||!(installed.constructionActions[0].metrics?.audioEnvelopeSamples>0))throw Error('missing native expressive three-character construction evidence');
  const expectedStyles=cabin?'paper-explainer,tech-explainer,documentary':'paper-explainer,tech-explainer';
  if(installed.hybridGroups?.length!==(cabin?3:2)||installed.shots.map(x=>x.style).join(',')!==expectedStyles)throw Error('missing expected native styles');
  if(cabin&&installed.hybridGroups[2].assetsSha256!==groups[2].assets.sha256)throw Error('missing pinned documentary evidence');
  if(names.some(id=>!installed.planCuesUsed.includes(id)))throw Error('unused speech cue');
  let first;
  for(let i=0;i<frames;i++){
    const t=i/fps,state=await session.seek(t);
    if(state.shot!==(t<cut?'discussion':t<cabinCut?'scarcity':'cabin'))throw Error('style cut clock mismatch '+t);
    if(state.outside.length)throw Error('frame outside bounds '+t+': '+state.outside.join(','));
    const jpg=await session.capture({format:'jpeg',quality:88,scale:1});
    if(i===0)first=jpg;
    await writeFile(join(dir,String(i).padStart(6,'0')+'.jpg'),jpg);
  }
  await session.seek(0);
  const repeat=await session.capture({format:'jpeg',quality:88,scale:1});
  if(!first.equals(repeat))throw Error('native repeat seek differs');
  for(const t of names.map(id=>cues[id].seconds)){
    const findings=(await session.inspect(Math.min(t,(frames-1)/fps))).findings;
    if(findings.length)throw Error('native inspection: '+JSON.stringify(findings));
  }
}finally{await session.close();}
function run(exe,args){const r=spawnSync(exe,args,{encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});if(r.status!==0)throw Error(exe+': '+(r.error??r.stderr));return r.stdout}
const video=join(out,'preview.mp4');
run('ffmpeg',['-nostdin','-v','error','-framerate',String(fps),'-i',join(dir,'%06d.jpg'),'-i',audio,'-map','0:v','-map','1:a','-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-c:a','aac','-ar','48000','-af','apad','-t',String(frames/fps),'-movflags','+faststart',video]);
const probe=JSON.parse(run('ffprobe',['-v','error','-show_streams','-of','json',video]));
const v=probe.streams.find(s=>s.codec_type==='video'),a=probe.streams.find(s=>s.codec_type==='audio');
if(v?.codec_name!=='h264'||a?.codec_name!=='aac'||Number(v.nb_frames)!==frames||v.width!==width||v.height!==height)throw Error('encoded benchmark stream mismatch');
run('ffmpeg',['-nostdin','-v','error','-xerror','-i',video,'-f','null','-']);
const evidence={...installed,scope:'native-diagnostic-not-production',settings:{fps,width,height,variant:cabin?'hybrid-discussion-scarcity-cabin':'hybrid-discussion-scarcity'},frames,failures:[],media:{sha256:await hash(video),video:v,audio:a},inputs:{timeline:{sha256:await hash(clockPath)},audio:{sha256:await hash(audio)},topic:{sha256:createHash('sha256').update(topicSource).digest('hex')},vocalActivity:{sha256:await hash(join(out,'vocal-activity.json'))}},repeatability:{sameFrame:true}};
await writeFile(join(out,'preview-evidence.json'),JSON.stringify(evidence,null,2)+'\n');
await rm(dir,{recursive:true});
console.log('Native hybrid diagnostic: '+frames+' frames, '+duration.toFixed(3)+' s, decoded and cue-linked.');
