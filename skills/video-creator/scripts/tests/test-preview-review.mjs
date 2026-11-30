// P042.5A contract tests. Synthetic evidence deliberately does not establish playback or artistic quality.
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {verifyPreviewReview,requireProductionPreview} from '../lib/preview-review.mjs';
import {hashFile,preflightBinding,parseArgs} from '../render.mjs';
const project=await mkdtemp(join(tmpdir(),'vc-preview-review-'));
try{
 const put=async(name,doc)=>{const p=join(project,name);await writeFile(p,JSON.stringify(doc));return hashFile(p);};
 const shots=[{id:'one',start:0,end:2},{id:'two',start:2,end:4}];
 const expected={inputs:{topic:{sha256:'a'.repeat(64)}},settings:{width:1080,height:1920,scale:1,fps:30,quality:95},browser:'Chrome/test',duration:4,shots};
 expected.preflight={binding:preflightBinding(expected)};
 await writeFile(join(project,'preview.mp4'),'synthetic bytes, not video');
 const videoSha=await hashFile(join(project,'preview.mp4'));
 const preview={...expected,settings:{...expected.settings,scale:.5},output:[540,960],frames:120,shotsSeen:['one','two'],
  validation:{status:'passed'},failures:[],media:{decodeErrors:null,bytes:26,sha256:videoSha,video:{codec_name:'h264',nb_read_frames:'120',width:540,height:960,r_frame_rate:'30/1'},audio:{codec_name:'aac'}}};
 preview.media.bytes=Buffer.byteLength('synthetic bytes, not video');
 const review={schema:'video-creator.preview-review',version:1,status:'passed',method:'continuous-playback',reviewer:'fixture',summary:'synthetic declaration',
  placeholders:[],audioReview:'unreviewed',video:{path:'preview.mp4',sha256:videoSha},
  shots:shots.map(s=>({id:s.id,status:'passed',visibleAction:'observed action',meaning:'relationship',observation:'review note'})),
  joins:[{from:'one',to:'two',status:'passed',observation:'cut review'}]};
 const verify=async(p=preview,r=review,mutate=x=>x)=>{
  const evidenceSha=await put('evidence.json',p);
  await put('review.json',mutate({...r,evidence:{path:'evidence.json',sha256:evidenceSha}}));
  return verifyPreviewReview({project,reviewFile:'review.json',expected,bindingFor:preflightBinding,hashFile});
 };
 assert.equal((await verify()).status,'declared-passed');
 await assert.rejects(verify({...preview,window:{frames:[0,120]}}),/complete passed/);
 await assert.rejects(verify({...preview,settings:{...preview.settings,scale:1}}),/complete passed/);
 await assert.rejects(verify({...preview,inputs:{topic:{sha256:'b'.repeat(64)}}}),/stale/);
 await assert.rejects(verify({...preview,shotsSeen:['one']}),/every current shot/);
 await assert.rejects(verify({...preview,frames:119}),/media evidence/);
 await assert.rejects(verify(preview,{...review,placeholders:['two']}),/no placeholders/);
 await assert.rejects(verify(preview,{...review,method:'contact-sheet'}),/whole-sequence/);
 await assert.rejects(verify(preview,{...review,shots:review.shots.slice(0,1)}),/each shot/);
 await assert.rejects(verify(preview,{...review,joins:[]}),/adjacent shot/);
 await assert.rejects(verify(preview,{...review,video:{...review.video,path:'../preview.mp4'}}),/inside project/);
 await assert.rejects(verify(preview,review,r=>({...r,evidence:{...r.evidence,sha256:'c'.repeat(64)}})),/hash mismatch/);
 await writeFile(join(project,'preview.mp4'),'changed bytes');
 await assert.rejects(verify(),/video hash or size/);
 await put('project.json',{production_policy:'preview-review-v1'});
 await assert.rejects(requireProductionPreview({project,scale:1}),/production requires/);
 await assert.rejects(requireProductionPreview({project,scale:.5}),/production requires --plan and --preflight/);
 await assert.rejects(requireProductionPreview({project,scale:.5,plan:'plan.json'}),/production requires --plan and --preflight/);
 await assert.rejects(requireProductionPreview({project,scale:.5,preflight:'preflight.json'}),/production requires --plan and --preflight/);
 await assert.rejects(requireProductionPreview({project,scale:1,plan:'plan.json',preflight:'preflight.json'}),/production requires --preview-review/);
 await requireProductionPreview({project,scale:1,plan:'plan.json','preview-review':'review.json',preflight:'preflight.json'});
 await requireProductionPreview({project,scale:.5,plan:'plan.json',preflight:'preflight.json'});
 await requireProductionPreview({project,scale:1,'keys-only':true});
 await requireProductionPreview({project,scale:1,window:[0,1]});
 await put('project.json',{});
 await requireProductionPreview({project,scale:1});
 console.log('Preview review contract and production routing: 23/23 passed');
}finally{await rm(project,{recursive:true,force:true});}
