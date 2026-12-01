// Bounded native Paper diagnostic. Not a seven-stage production or artistic approval.
import {backend} from '../styles/paper-explainer/backend.mjs';
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
const out=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('usage: node capture-transfer.mjs <new benchmark directory prepared by run_transfer.py>');
const hash=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const clockPath=join(out,'timeline.json'),timeline=await json(clockPath),audio=join(out,'narration.wav');
if(await hash(audio)!==timeline.audio.sha256)throw Error('narration hash mismatch');
const {sample_rate:rate,sample_count:count}=timeline.audio,duration=count/rate;
if(!(duration>0&&duration<=30))throw Error('bounded benchmark duration must be 0..30 seconds');
const rows=timeline.records.filter(r=>r.kind==='phrase');
const discussion=process.argv.includes('--discussion');
const shot=discussion?'discussion':'transfer',object=discussion?'discussion-world':'world';
const names=discussion?['discussion-start','adviser-start','companion-start','discussion-end']:['reach','grasp','lift','travel','place','release'];
if(rows.length!==(discussion?3:6))throw Error('unexpected number of measured utterances');
const cues=Object.fromEntries(names.map((id,i)=>{const sample=discussion&&i===3?count:rows[i].start;return [id,{id,shot,object,action:id,sample,seconds:sample/rate,timing_source:'measured-utterance-boundary'}]}));
const plan={schema:'video-creator.render-plan',version:1,duration,sample_rate:rate,sample_count:count,shots:[{id:shot,start:{seconds:0,sample:0},end:{seconds:duration,sample:count},cues:names,camera:[]}],cues};
await writeFile(join(out,'diagnostic-plan.json'),JSON.stringify(plan,null,2));
const angled=process.argv.includes('--angled');
const refined=angled||process.argv.includes('--refined');
const braced=process.argv.includes('--braced');
if(braced&&!angled)throw Error('--braced requires --angled');
const expressive=process.argv.includes('--expressive');
if(expressive&&!discussion)throw Error('--expressive requires discussion');
const topicOptions={yaw:angled?25:0,load:braced?1:0};
if(expressive){
 const activity=await json(join(out,'vocal-activity.json'));
 if(activity.schema!=='video-creator.vocal-activity'||activity.version!==1||activity.audioSha256!==timeline.audio.sha256||
  activity.tracks?.length!==rows.length||activity.tracks.some((v,i)=>v.speaker!==rows[i].speaker||v.startSample!==rows[i].start||v.endSample!==rows[i].end||v.sampleRate!==rate))throw Error('vocal activity does not match narration');
 topicOptions.expressive=true;topicOptions.vocalActivity=activity.tracks;
}
const fixture=discussion?'parametric-discussion-topic.js':refined?'parametric-transfer-refined-topic.js':'parametric-transfer-topic.js';
const topicSource=await readFile(new URL('../tests/fixtures/'+fixture,import.meta.url),'utf8');
const fps=discussion||refined?30:12,width=discussion||refined?1080:720,height=discussion||refined?720:480,frames=Math.ceil(duration*fps),dir=join(out,'frames');
await mkdir(dir);
const session=await backend.open({width,height,locale:'en-IN'});
let installed;
try{
  installed=await session.install({timeline,topicSource,topicOptions,plan,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  if(installed.constructionActions?.length!==1||installed.constructionActions[0].verb!==(discussion?'conversation':'transfer'))throw Error('missing native construction evidence');
  if(names.some(id=>!installed.planCuesUsed.includes(id)))throw Error('unused speech cue');
  let first;
  for(let i=0;i<frames;i++){
    const t=i/fps,state=await session.seek(t);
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
const evidence={...installed,scope:'native-diagnostic-not-production',settings:{fps,width,height,fixture,topicOptions:{yaw:topicOptions.yaw,load:topicOptions.load,expressive}},frames,failures:[],media:{sha256:await hash(video),video:v,audio:a},inputs:{timeline:{sha256:await hash(clockPath)},audio:{sha256:await hash(audio)},topic:{sha256:createHash('sha256').update(topicSource).digest('hex')},...(expressive?{vocalActivity:{sha256:await hash(join(out,'vocal-activity.json'))}}:{})},repeatability:{sameFrame:true}};
await writeFile(join(out,'preview-evidence.json'),JSON.stringify(evidence,null,2)+'\n');
await rm(dir,{recursive:true});
console.log('Native Paper diagnostic: '+frames+' frames, '+duration.toFixed(3)+' s, decoded and cue-linked.');
