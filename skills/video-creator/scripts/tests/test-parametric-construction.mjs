import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {backend} from '../styles/paper-explainer/backend.mjs';
// Numeric checks execute the real bundled rig and construction code.
globalThis.paperShotArt={f:x=>Math.round(x*1000)/1000,rnd:()=>.5,blob:()=>'',sym:()=>''};
await import('../styles/shared/motion.js');
await import('../styles/paper-explainer/kit.js');
await import('../styles/paper-explainer/construction.js');
await import('./fixtures/synthetic-contact-markers.js');
const P={...globalThis.paperConstruction,...globalThis.vcSyntheticSubjects};
for(const key of ['person','interior','workSurface','boxProp','chair'])assert.equal(globalThis.paperConstruction[key],undefined);
const actor=P.person({height:390,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e'});
const other=P.person({height:350,build:.85,face:1.15,skin:'#d2a17e',hair:'#533c32',shirt:'#826569',trousers:'#5c574a',shoes:'#333333',hairstyle:'cropped'});
assert.notEqual(actor.draw({}),other.draw({}));
const prop=P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39'});
const times={reach:.3,grasp:1.2,lift:2.2,travel:3.7,place:4.6,release:5.5};
const supports={from:P.workSurface({x:270,y:382,width:132,ground:518,wood:'#a57e57',frame:'#5a6a66'}),to:P.workSurface({x:430,y:337,width:138,ground:518,wood:'#a57e57',frame:'#5a6a66'})};
const action=P.transfer({actor,prop,root:[420,337],ground:522,from:[343,350],to:[497,305],clearance:15,times,supports});
assert.deepEqual(action.at(0).position,[343,350]);
assert.deepEqual(action.at(2.2).position,[343,290]);
assert.deepEqual(action.at(6).position,[497,305]);
assert.equal(action.at(1).attached,false);
assert.equal(action.at(3).attached,true);
assert.equal(action.at(5).attached,false);
for(let i=0;i<=240;i++){
  const s=action.at(i/40),p=actor.rig.evaluate(s.pose);
  assert.ok(action.draw(i/40).includes('<path'));
  assert.ok(s.expression.grip>=0&&s.expression.grip<=1);
  if(s.attached)for(const c of s.contacts)assert.ok(c.error<.01);
  for(const side of ['left','right']){
    assert.ok(Math.abs(p.anchor(side+'-foot','sole')[1]-522)<.01);
    const a=p.point(side+'-upper-arm',[0,0]),b=p.anchor(side+'-upper-arm','elbow'),c=p.anchor(side+'-forearm','wrist');
    assert.ok(Math.abs(Math.hypot(a[0]-b[0],a[1]-b[1])-actor.rig.dimensions.upperArm)<.01);
    assert.ok(Math.abs(Math.hypot(b[0]-c[0],b[1]-c[1])-actor.rig.dimensions.forearm)<.01);
  }
}
assert.notEqual(actor.draw({}, {gaze:-1}),actor.draw({}, {gaze:1}));
assert.notEqual(actor.hands({}, {grip:0}),actor.hands({}, {grip:1}));
assert.throws(()=>P.transfer({actor,prop,root:[420,337],ground:522,from:[343,351],to:[497,305],clearance:15,times,supports}),/endpoint must rest/);
const first=action.draw(3);action.draw(0);assert.equal(action.draw(3),first);
assert.notEqual(action.draw(0),first);
assert.throws(()=>P.transfer({actor,prop,root:[420,337],ground:522,from:[343,350],to:[497,305],clearance:15,times:{...times,grasp:3}}),/ordered action/);
console.log('Parametric construction: 241 sampled poses, fixed limb lengths, planted feet, reachable two-hand contact');
// Synthetic rig only; verify a nearby authored hand target and a stationary support.
const reachBase=action.at(times.grasp).pose;
const changed={...reachBase,'left-upper-arm':{angle:reachBase['left-upper-arm'].angle+5}};
const goal=actor.rig.evaluate(changed),goalMatrix=goal.matrix('left-hand');
const reachTimes={start:0,contact:1,release:2,end:3};
const reachParams={actor,basePose:reachBase,side:'left',target:goal.anchor('left-hand','grip'),angle:Math.atan2(goalMatrix[1],goalMatrix[0])*180/Math.PI};
const reaching=P.perform({shot:()=>({start:0,end:3})},{verb:'reach',shot:'test',times:reachTimes,params:reachParams});
assert.ok(reaching.measurement.metrics.travel>.01);
assert.ok(reaching.measurement.metrics.maxContactError<.01);
assert.ok(reaching.measurement.metrics.maxFootDrift<.01);
assert.deepEqual(reaching.at(0).pose,reachBase);
assert.deepEqual(reaching.at(3).pose,reachBase);
assert.equal(reaching.events[0].kind,'touch');
assert.throws(()=>P.reach({...reachParams,target:[100000,100000],times:reachTimes}).at(1),/unreachable reach/);

const sideGrip=P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39',gripAngle:70});
assert.throws(()=>P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39',gripAngle:91}),/invalid grip angle/);
const transferCtx={shot:()=>({start:0,end:6}),cue:id=>times[id],plan:{cues:Object.fromEntries(Object.keys(times).map(id=>[id,{shot:'transfer'}]))}};
const anchors=Object.fromEntries(Object.keys(times).map(id=>[id,id]));
const revised=P.compileAction(transferCtx,{verb:'transfer',shot:'transfer',anchors,params:{actor,prop:sideGrip,root:[420,337],ground:522,from:[355,350],to:[485,330],clearance:8,supports:{from:P.workSurface({x:275,y:382,width:142,ground:518,wood:'#a57e57',frame:'#5a6a66'}),to:P.workSurface({x:430,y:362,width:142,ground:518,wood:'#a57e57',frame:'#5a6a66'})}}});
assert.ok(revised.measurement.metrics.minElbowDropRatio>.30);
assert.equal(revised.measurement.metrics.liftHeight,28);
for(let i=0;i<=180;i++){
 const t=i/30,s=revised.at(t);
 assert.ok(revised.draw(t).includes('<path'));
 if(s.attached)for(const g of s.contacts)assert.ok(g.error<.01);
}
console.log('Waist-level transfer: side-grip pose and support clearance verified at 30 fps');

const angledPeople=[-25,25].map(yaw=>P.person({height:390,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',yaw}));
assert.notEqual(angledPeople[0].draw({}),angledPeople[1].draw({}));
assert.ok(angledPeople[0].rig.dimensions.shoulder<actor.rig.dimensions.shoulder);
assert.throws(()=>P.person({height:390,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',yaw:46}),/yaw must/);
for(const model of angledPeople){
 const a=P.transfer({actor:model,prop:sideGrip,root:[420,337],ground:522,from:[355,350],to:[485,330],clearance:8,times,occludeHands:true});
 assert.ok(!a.draw(0).includes('overflow="hidden"'));
 assert.ok(a.draw(3).includes('overflow="hidden"'));
 for(let i=0;i<=180;i++){
  const t=i/30,s=a.at(t);
  assert.ok(!/NaN|Infinity/.test(a.draw(t)));
  if(s.attached)for(const g of s.contacts)assert.ok(g.error<.01);
 }
}
console.log('Oblique character: mirrored facing, projected breadth, side grips and layered contact');

for(const model of angledPeople){
 const args={actor:model,prop:sideGrip,root:[420,337],ground:522,from:[355,350],to:[485,330],clearance:8,times,occludeHands:true};
 const a=P.transfer({...args,load:1});
 assert.equal(a.at(0).pelvisDip,0);
 assert.ok(a.at(times.grasp).pelvisDip>8);
 assert.ok(a.at(times.lift).pelvisDip<a.at(times.grasp).pelvisDip);
 assert.ok(a.at(times.place).pelvisDip>a.at(times.travel).pelvisDip);
 assert.equal(a.at(times.release).pelvisDip,0);
 assert.throws(()=>P.transfer({...args,load:1.01}),/load performance/);
 for(let i=0;i<=180;i++){
   const t=i/30,s=a.at(t),k=model.rig.evaluate(s.pose);
   assert.ok(!/NaN|Infinity/.test(a.draw(t)));
   for(const side of ['left','right'])assert.ok(Math.abs(k.anchor(side+'-foot','sole')[1]-522)<.01);
   if(s.attached)for(const g of s.contacts)assert.ok(g.error<.01);
 }
}
console.log('Loaded transfer: brace, extend, lower and recover with fixed foot supports');




const walkAnchors={departure:.2,arrival:4.2};
const ctx={shot:id=>({id,start:0,end:6}),cue:id=>walkAnchors[id],plan:{cues:{departure:{shot:'walk'},arrival:{shot:'walk'}}}};
const walkSpec={verb:'walk',shot:'walk',anchors:{start:'departure',end:'arrival'},params:{actor,origin:[260,522],distance:150,steps:4,facing:'camera'}};
const walking=P.compileAction(ctx,walkSpec);
assert.ok(Math.abs(walking.at(5).root[0]-410)<.01);
assert.equal(walking.at(5).speed,0);
assert.equal(walking.events.length,4);
assert.equal(walking.measurement.scope,'generated-state-only');
assert.ok(walking.measurement.metrics.maxPlantedDrift<.01);
assert.ok(Math.abs(walking.measurement.metrics.displacement-150)<.01);
assert.deepEqual(walking.at(5),walking.at(6));
for(let i=0;i<=160;i++){
 const t=.2+i/40,s=walking.at(t);
 assert.ok(walking.draw(t).includes('<path'));
 for(const foot of Object.values(s.feet)){
  assert.ok(foot.reachable);
  if(foot.planted)assert.ok(Math.abs(foot.sole[1]-522)<.01);
 }
}
for(const e of walking.events)assert.ok(walking.at(e.at+1e-7).feet[e.side].planted);
assert.throws(()=>P.compileAction(ctx,{...walkSpec,shot:'wrong'}),/another shot/);
assert.throws(()=>P.compileAction(ctx,{...walkSpec,anchors:{start:'arrival',end:'departure'}}),/increasing/);
assert.throws(()=>P.compileAction(ctx,{...walkSpec,verb:'invented'}),/unsupported action/);
const chairs=[P.chair({x:300,seatY:400,ground:522,width:100,backHeight:95,wood:'#b18459',frame:'#5a6a66'}),P.chair({x:570,seatY:400,ground:522,width:100,backHeight:95,wood:'#b18459',frame:'#5a6a66'})];
const seated=[P.seated({actor,...chairs[0]}),P.seated({actor:other,...chairs[1]})];
const speech=globalThis.paperKit.art.speechPerformance({timeline:{version:1,unit:'sample',audio:{sample_rate:1000,sample_count:4000},records:[{kind:'phoneme',start:300,end:700,label:'a',source:'manual'},{kind:'pause',start:700,end:900}]}});
const people=[{id:'one',actor,seat:seated[0],speech},{id:'two',actor:other,seat:seated[1]}];
const turns=[{speaker:'one',start:0,end:2},{speaker:'two',start:2,end:4}];
const talk=P.conversation({people,turns,start:0,end:4});
assert.ok(talk.at(.5)[0].expression.mouthOpen>0);
assert.equal(talk.at(.8)[0].expression.mouthOpen,0);
assert.equal(talk.at(.5)[1].expression.mouthOpen,0);
assert.equal(talk.at(3)[0].expression.mouthOpen,0);
assert.equal(talk.at(3)[1].lipSync,'not-animated');
assert.throws(()=>P.conversation({people,turns:[...turns,{speaker:'one',start:3,end:4}],start:0,end:4}),/turn/);
for(let i=0;i<=160;i++){
 const t=i/40,states=talk.at(t);
 assert.ok(talk.draw(t).includes('<path'));
 assert.ok(states.filter(s=>s.active).length<=1);
 for(const [j,s] of states.entries()){
   const k=people[j].actor.rig.evaluate(s.pose);
   for(const side of ['left','right'])assert.ok(Math.abs(k.anchor(side+'-foot','sole')[1]-522)<.01);
 }
}
assert.notEqual(talk.draw(.5),talk.draw(3));
assert.equal(talk.draw(.5),talk.draw(.5));
console.log('Resolved gait and seated conversation: 161 samples each, contact events and timed speaker isolation');

const groupPeople=[220,450,680].map((x,i)=>{
 const model=P.person({height:365,skin:['#b98059','#d2a17e','#95684d'][i],hair:'#293334',shirt:['#567f77','#826569','#4e607e'][i],trousers:'#3d505c',shoes:'#313c3e',yaw:[25,0,-25][i]});
 return {id:'p'+i,actor:model,seat:P.seated({actor:model,x,seatY:400,ground:522,seatWidth:105})};
});
const groupTurns=[{speaker:'p0',addressee:'p1',start:0,end:2},{speaker:'p1',addressee:'p2',start:2,end:4},{speaker:'p2',addressee:'p0',start:4,end:6}];
const group=P.compileAction({shot:()=>({start:0,end:6}),cue:id=>id==='s'?0:6,plan:{cues:{s:{shot:'group'},e:{shot:'group'}}}},
 {verb:'conversation',shot:'group',anchors:{start:'s',end:'e'},params:{people:groupPeople,turns:groupTurns}});
assert.equal(group.measurement.metrics.cast,3);
assert.equal(group.measurement.metrics.gesturingTurns,3);
assert.equal(group.measurement.metrics.timedSpeakerSamples,0);
assert.throws(()=>P.conversation({people:groupPeople,turns:[{speaker:'p0',start:0,end:2}],start:0,end:6}),/invalid conversation turn/);
assert.throws(()=>P.conversation({people:groupPeople,turns:[{speaker:'p0',addressee:'p0',start:0,end:2}],start:0,end:6}),/invalid conversation turn/);
for(let i=0;i<=180;i++){
 const t=i/30,s=group.at(t);
 assert.ok(!/NaN|Infinity/.test(group.draw(t)));
 assert.equal(s.filter(x=>x.active).length,t<6?1:0);
 assert.ok(s.every(x=>x.expression.mouthOpen===0));
}
console.log('Three-person directed conversation: distinct speakers, listener focus and persistent seat support');

const envelope=P.vocalEnvelope({sampleRate:1000*24,hop:480,startSample:0,endSample:1440,values:[0,.8,0]});
assert.equal(envelope(.03),.8);
assert.equal(envelope(-.01),0);
assert.equal(envelope(.06),0);
assert.throws(()=>P.vocalEnvelope({sampleRate:24000,hop:480,startSample:0,endSample:1440,values:[1,2,0]}),/invalid vocal envelope/);
const vocalGroup=P.conversation({people:groupPeople.map(p=>({...p,vocalActivity:()=>.6})),turns:groupTurns,start:0,end:6});
for(let i=0;i<=180;i++){
 const t=i/30,s=vocalGroup.at(t);
 assert.ok(s.every(p=>p.expression.mouthOpen===(p.active?.6:0)));
 assert.ok(s.every(p=>p.lipSync===(p.active?'audio-envelope-only':'not-animated')));
}



const profile=P.person({height:390,view:'profile',facing:1});
const sideWalk=P.walk({actor:profile,origin:[260,522],distance:150,start:.2,end:4.2});
assert.ok(sideWalk.at(1.6).root[1]<walking.at(1.6).root[1]);
assert.throws(()=>P.walk({actor,origin:[260,522],distance:150,start:.2,end:4.2}),/requires project-authored profile/);
assert.throws(()=>P.walk({actor:profile,origin:[260,522],distance:-150,start:.2,end:4.2}),/requires project-authored profile/);
if(process.argv.includes('--browser')){
 const markerSource=await readFile(new URL('./fixtures/synthetic-contact-markers.js',import.meta.url),'utf8');
 const topicSource=markerSource+'\n'+await readFile(new URL('./fixtures/parametric-transfer-topic.js',import.meta.url),'utf8');
 const timeline={audio:{sample_rate:1000,sample_count:6000},records:[{kind:'phrase',start:0,end:6000,label:'Synthetic transfer benchmark.'}]};
 const cues=Object.fromEntries(Object.entries(times).map(([id,seconds])=>[id,{id,shot:'transfer',object:'world',action:id,seconds,sample:Math.round(seconds*1000),timing_source:'synthetic'}]));
 const plan={schema:'video-creator.render-plan',version:1,duration:6,sample_rate:1000,sample_count:6000,shots:[{id:'transfer',start:{seconds:0,sample:0},end:{seconds:6,sample:6000},cues:Object.keys(cues),camera:[]}],cues};
 const session=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const result=await session.install({timeline,topicSource,plan,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  assert.deepEqual(new Set(result.planCuesUsed),new Set(Object.keys(cues)));
  assert.equal(result.constructionActions.length,1);
  assert.equal(result.constructionActions[0].verb,'transfer');
  assert.deepEqual(result.constructionActions[0].events,[{at:1.2,kind:'grasp'},{at:4.6,kind:'set-down'}]);
  assert.ok(result.constructionActions[0].metrics.liftHeight>0);
  const capture=async t=>{await session.seek(t);return session.capture({format:'png',scale:1});};
  const a=await capture(0),b=await capture(3),c=await capture(5.8);
  const i=process.argv.indexOf('--out');
  if(i>=0){const dir=process.argv[i+1];if(!dir)throw Error('--out needs a directory');await mkdir(dir,{recursive:true});for(const t of [0,1.2,2.2,3,4.6,5.8])await writeFile(dir+'/'+t.toFixed(1)+'.png',await capture(t));}
  assert.notDeepEqual(a,b);assert.notDeepEqual(b,c);assert.deepEqual(await capture(0),a);
  console.log('Native Paper benchmark capture and repeat seek passed');
 }finally{await session.close();}
 const performanceSource=markerSource+'\n'+await readFile(new URL('./fixtures/parametric-performance-topic.js',import.meta.url),'utf8');
 const clock={'walk-start':.2,'walk-end':4.2,'talk-start':5,'first-turn':5.2,'second-turn':7.2,'talk-end':9.8};
 const performanceTimeline={audio:{sample_rate:1000,sample_count:10000},records:[{kind:'phrase',start:0,end:5000,label:'Synthetic walking benchmark.'},{kind:'phrase',start:5000,end:10000,label:'Synthetic seated conversation.'}]};
 const pcues=Object.fromEntries(Object.entries(clock).map(([id,seconds])=>[id,{id,shot:id.startsWith('walk-')?'walk':'talk',object:id.startsWith('walk-')?'walking':'conversation',action:id,seconds,sample:Math.round(seconds*1000),timing_source:'synthetic'}]));
 const pplan={schema:'video-creator.render-plan',version:1,duration:10,sample_rate:1000,sample_count:10000,shots:[{id:'walk',start:{seconds:0,sample:0},end:{seconds:5,sample:5000},cues:['walk-start','walk-end'],camera:[]},{id:'talk',start:{seconds:5,sample:5000},end:{seconds:10,sample:10000},cues:['talk-start','first-turn','second-turn','talk-end'],camera:[]}],cues:pcues};
 const ps=await backend.open({width:900,height:600,locale:'en-IN'});
 try{
  const installed=await ps.install({timeline:performanceTimeline,topicSource:performanceSource,plan:pplan,captions:{schema:'video-creator.captions',version:1,visible:false,cues:[]}});
  assert.deepEqual(new Set(installed.planCuesUsed),new Set(Object.keys(pcues)));
  assert.deepEqual(installed.constructionActions.map(x=>x.verb),['walk','conversation']);
  assert.equal(installed.constructionActions[1].metrics.gesturingTurns,2);
  assert.equal(installed.constructionActions[0].events.length,4);
  assert.deepEqual(installed.constructionActions[1].events,[]);
  const capture=async t=>{await ps.seek(t);return ps.capture({format:'png',scale:1});};
  const samples=[.2,1.6,4.2,6.2,8.3],frames=[];
  for(const t of samples)frames.push(await capture(t));
  assert.notDeepEqual(frames[0],frames[1]);assert.notDeepEqual(frames[1],frames[2]);assert.notDeepEqual(frames[3],frames[4]);
  assert.deepEqual(await capture(.2),frames[0]);
  const i=process.argv.indexOf('--out');
  if(i>=0)for(let j=0;j<samples.length;j++)await writeFile(process.argv[i+1]+'/performance-'+samples[j].toFixed(1)+'.png',frames[j]);
  console.log('Native Paper performance benchmark capture and repeat seek passed');
 }finally{await ps.close();}
}

// Carrying: the authored prop follows both oriented grips during the real gait.
const carryParams={actor,prop:P.boxProp({width:70,height:54,gripAngle:20}),origin:[260,522],distance:150,steps:4,facing:'camera',offset:[0,-35]};
const carried=P.perform({shot:()=>({start:0,end:4})},{verb:'carry',shot:'carry',times:{start:0,end:4},params:carryParams});
assert.equal(carried.events.length,4);
assert.ok(carried.measurement.metrics.maxGripError<.01);
assert.ok(Math.abs(carried.measurement.metrics.propDisplacement-150)<.01);
for(let i=0;i<=120;i++){
 const s=carried.at(i/30),k=actor.rig.evaluate(s.pose);
 for(const c of s.contacts)assert.ok(Math.hypot(...k.anchor(c.side+'-hand','grip').map((v,j)=>v-c.target[j]))<.01);
 for(const side of ['left','right'])assert.ok(Math.hypot(...k.anchor(side+'-foot','sole').map((v,j)=>v-s.feet[side].sole[j]))<.01);
 assert.ok(!/NaN|Infinity/.test(carried.draw(i/30)));
}
assert.throws(()=>P.carry({...carryParams,offset:[0,-1000],start:0,end:4}).at(2),/unreachable carry grip/);
console.log('Carrying: 121 poses, both grips, displacement and gait preserved.');

const relocationTimes={start:0,grasp:1,lift:2,arrive:6,place:7,end:8};
const relocationParams={...carryParams,from:[260,343],to:[410,343],supports:{from:{span:[215,305],supportY:370},to:{span:[365,455],supportY:370}}};
const relocation=P.perform({shot:()=>({start:0,end:8})},{verb:'relocate',shot:'relocate',times:relocationTimes,params:relocationParams});
assert.deepEqual(relocation.at(0).position,relocationParams.from);
assert.deepEqual(relocation.at(8).position,relocationParams.to);
assert.deepEqual(relocation.events.map(e=>e.kind),['grasp','footstep','footstep','footstep','footstep','set-down']);
assert.ok(relocation.measurement.metrics.maxGripError<.01);
assert.ok(relocation.measurement.metrics.liftHeight>0);
for(let i=0;i<=240;i++){
 const s=relocation.at(i/30),k=actor.rig.evaluate(s.pose);
 if(s.attached)for(const c of s.contacts)assert.ok(Math.hypot(...k.anchor(c.side+'-hand','grip').map((v,j)=>v-c.target[j]))<.01);
 assert.ok(!/NaN|Infinity/.test(relocation.draw(i/30)));
}
for(const t of [1,2,6,7]){
 const a=relocation.at(t-1e-6),b=relocation.at(t+1e-6);
 assert.ok(Math.hypot(...a.position.map((x,i)=>x-b.position[i]))<.01);
 for(const side of ['left','right'])for(const [part,anchor] of [['hand','grip'],['foot','sole']]){
  const x=actor.rig.evaluate(a.pose).anchor(side+'-'+part,anchor),y=actor.rig.evaluate(b.pose).anchor(side+'-'+part,anchor);
  assert.ok(Math.hypot(...x.map((v,i)=>v-y[i]))<.01,'discontinuity '+t+'/'+side+'/'+part);
 }
}
assert.throws(()=>P.relocate({...relocationParams,to:[410,350],times:relocationTimes}),/supported endpoints/);
console.log('Relocation: 241 poses, persistent prop and continuous phase joins.');

const seat=P.seated({actor,x:340,seatY:400,ground:522,seatWidth:110});
const stimes={start:0,change:1.5,end:3};
for(const direction of ['sit','stand']){
 const move=P.perform({shot:()=>({start:0,end:3})},{verb:'seat-transition',shot:'seat',times:stimes,params:{actor,seat,direction}});
 assert.ok(move.measurement.metrics.heightChange>0);
 assert.ok(move.measurement.metrics.maxFootDrift<.01);
 assert.equal(move.at(3).seated,direction==='sit');
 assert.equal(move.events[0].kind,direction==='sit'?'seat-contact':'seat-release');
 for(let i=0;i<=90;i++)assert.ok(!/NaN|Infinity/.test(move.draw(i/30)));
}
console.log('Seated transitions: constant planted feet, actual vertical movement and seat contact.');
