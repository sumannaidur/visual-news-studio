// Source-only tests; real Paper rig; no assets, models or rendering.
import assert from 'node:assert/strict';
import {createSceneCraft} from '../lib/scene-craft.mjs';
globalThis.paperShotArt={f:x=>Math.round(x*1000)/1000,rnd:()=>.5,blob:()=>'',sym:()=>''};
await import('../styles/shared/motion.js');
{
 const {layerView,frameView,quadruped:walk}=globalThis.vcChoreography;
 const limb={height:102,upper:44,lower:51,pastern:23,angle:.45};
 for(let d=0;d<=100;d++){
  for(const direction of [-1,1]){
   const pose=walk(d,{length:84,lift:12,span:128,rise:2,direction,fore:limb,hind:limb});
   assert.ok(pose.reachable);
   for(const {joint,ankle,end} of pose.legs){
    assert.ok(Math.abs(Math.hypot(ankle[0]-end[0],ankle[1]-end[1])-23)<1e-7);
    assert.ok(Math.abs(Math.hypot(ankle[0]-joint[0],ankle[1]-joint[1])-51)<1e-7);
   }
  }
 }
 const far=layerView([20,8],{depth:4,haze:.2,light:[1,-2]});
 assert.deepEqual(far.offset,[-5,-2]);
 assert.ok(far.contrast<1 && far.cast===-.5);
 assert.throws(()=>layerView([0,0],{depth:0}),/invalid layer/);
 assert.throws(()=>layerView([0,0],{light:[1,0]}),/invalid layer/);
 const boxes=[[-20,0,50,60],[60,20,180,70]];
 const safe=[10,20,110,120];
 const view=frameView(boxes,safe,{bias:[0,1]});
 assert.equal(view.scale,.5);
 assert.deepEqual(view.offset,[20,85]);
 assert.throws(()=>frameView([],safe),/framing/);
 assert.throws(()=>frameView(boxes,safe,{bias:[0,2]}),/framing/);
}
{
 const {quadruped,contactShadow}=globalThis.vcChoreography;
 const options={length:100,lift:14,span:134,rise:3,origin:32,ground:210,
   fore:{height:104,upper:52,lower:61},hind:{height:100,upper:53,lower:58}};
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 for(const direction of [-1,1]){
  let prev;
  for(let d=0;d<=200;d++){
   const pose=quadruped(d,{...options,direction});
   assert.ok(pose.reachable);
   close(pose.shoulder[0]-pose.hip[0],direction*options.span);
   assert.ok(pose.legs.filter(l=>l.foot.planted).length>=2);
   for(const [i,leg] of pose.legs.entries()){
    const spec=leg.front?options.fore:options.hind;
    close(distance(leg.root,leg.joint),spec.upper);
    close(distance(leg.joint,leg.end),spec.lower);
    close(leg.root[1],leg.front?pose.shoulder[1]:pose.hip[1]);
    const shadow=contactShadow(leg.end,{ground:210,falloff:8,cast:-.5});
    if(leg.foot.planted){
     close(leg.end[1],210);
     assert.deepEqual(shadow,{center:leg.end,opacity:1});
     if(prev?.legs[i].foot.planted)close(leg.end[0],prev.legs[i].end[0]);
    }else if(leg.end[1]<210){
     assert.ok(shadow.opacity<1 && shadow.center[0]<leg.end[0]);
    }
   }
   prev=pose;
  }
 }
 assert.equal(quadruped(0,{...options,fore:{...options.fore,height:200}}).reachable,false);
 assert.throws(()=>quadruped(0,{...options,stance:.4}),/invalid walk/);
 assert.throws(()=>contactShadow([0,1],{falloff:4}),/invalid shadow/);
 assert.deepEqual(contactShadow([2,-4],{falloff:4,cast:.5}),{center:[4,0],opacity:.25});
}
{
 const stride=globalThis.vcChoreography.stride;
 for(const direction of [-1,1]){
  const options={length:100,lift:16,ground:240,origin:25,direction};
  for(const distance of [0,10,30,59]){
   const foot=stride(distance,options);
   assert.ok(foot.planted);
   assert.deepEqual(foot.world,[25+direction*30,240]);
   assert.equal(foot.local[0]+25+direction*distance,foot.world[0]);
  }
  assert.equal(stride(80,options).world[1],224);
  assert.equal(stride(100,options).world[0],25+direction*130);
  assert.ok(!stride(30,{...options,offset:.5}).planted);
  assert.deepEqual(stride(-100,options).local,stride(0,options).local);
  assert.throws(()=>stride(0,{...options,stance:1}),/invalid stride/);
 }
}
await import('../styles/paper-explainer/kit.js');
const C=createSceneCraft(),rig=globalThis.paperKit.art.characterRig({height:100});
const neutral={pelvis:{offset:[50,40]},'left-thigh':{angle:-12},'left-shin':{angle:24},'left-foot':{angle:-12},'left-forearm':{angle:25},'right-forearm':{angle:-25}};
const foot=rig.evaluate(neutral).anchor('left-foot','sole');
const perf=C.performance({rig,duration:2,keys:[[0,neutral],[2,{...neutral,torso:{angle:4},'right-forearm':{angle:-45}}]],contacts:[{side:'left',limb:'leg',target:foot,angle:0,bend:1,from:0,to:2,support:true}],balance:{footHalfWidth:20},limits:{torso:[-10,10]}});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7);
near(perf.at(1).pose.torso.angle,2);
near(perf.at(1).pose['right-forearm'].angle,-35);
assert.ok(perf.at(1).contacts.every(c=>c.reachable&&c.error<1e-7));
assert.equal(perf.at(1).balanceError,0);
assert.deepEqual(perf.at(1).pose,perf.at(1).pose);
const audit=perf.audit(30);assert.ok(audit.passed,JSON.stringify(audit));
assert.equal(C.performance({rig,duration:2,keys:[[0,neutral],[2,neutral]],limits:{'left-forearm':[0,10]}}).audit(4).passed,false);
const hand=rig.evaluate(neutral).anchor('right-hand','grip');
const reach=C.performance({rig,duration:2,keys:[[0,neutral],[2,neutral]],contacts:[{side:'right',limb:'arm',target:hand,angle:-25,bend:-1,from:.2,to:1.8,enter:.2,exit:.2}]});
assert.equal(reach.at(0).contacts.length,0);near(reach.at(.3).contacts[0].weight,.5);near(reach.at(1).contacts[0].weight,1);assert.equal(reach.at(2).contacts.length,0);
assert.ok(reach.audit(30).passed);
const bad=C.performance({rig,duration:2,keys:[[0,neutral],[2,neutral]],contacts:[{side:'right',limb:'arm',target:[1000,1000],angle:0,from:0,to:2}]});
assert.equal(bad.audit(4).passed,false);
assert.throws(()=>C.performance({rig,duration:2,keys:[[0,neutral],[2,neutral]],contacts:[{side:'left',limb:'arm',target:hand,angle:0,from:.5,to:1,enter:0}]}),/ramps/);
const field=C.atmosphere({seed:42,count:20,width:100,height:50,velocity:[-4,3],haze:1});
const rows=field.at(8);assert.equal(rows.length,20);assert.deepEqual(rows,field.at(8));assert.notDeepEqual(rows,field.at(0));
assert.ok(rows.every(p=>p.x>=0&&p.x<100&&p.y>=0&&p.y<50&&p.opacity>=0&&p.opacity<=.5));near(field.transmission(1),Math.exp(-1));
assert.throws(()=>C.atmosphere({count:513,width:1,height:1}),/atmosphere/);
const fall=C.gravity({height:5,acceleration:10,duration:3});
near(fall.at(.5).height,3.75);near(fall.events[0].at,1);near(fall.events[0].speed,10);
assert.deepEqual(fall.at(1),{height:0,velocity:0,supported:true});assert.equal(fall.at(3).supported,true);
const bounce=C.gravity({height:5,acceleration:10,restitution:.5,duration:3,stopSpeed:.5});
near(bounce.at(1).velocity,5);near(bounce.at(1.5).height,1.25);assert.ok(bounce.events.length>1);
for(let i=0;i<=300;i++)assert.ok(bounce.at(i/100).height>=0);
assert.equal(C.gravity({height:0,duration:1}).events.length,0);
assert.equal(C.contactGeometry([1,0,3,4],[0,4,5,6]).supported,true);
assert.equal(C.contactGeometry([1,0,3,5],[0,4,5,6]).overlap,true);
assert.equal(C.contactGeometry([6,0,8,4],[0,4,5,6]).supported,false);
assert.deepEqual(C.spatial({source:[3,4],listener:[0,0],referenceDistance:1,panWidth:6}),{pan:.5,distance:5});
assert.deepEqual(C.ambiencePositions({start:2,end:6,keys:3,sourceAt:t=>[t-4,0],listenerAt:()=>[0,0],panWidth:2}),[[0,-1,2],[2,0,1],[4,1,2]]);
const rule={a:{action:'impact',material:'authored',file:'assets/contact.wav',gain_db:-30}};
const args={events:[{id:'a',sample:20,action:'impact',material:'authored',position:[3,4]},{id:'b',sample:30,action:'other',material:'other'}],sampleRate:100,sampleCount:100,sourceSha256:'a'.repeat(64),rules:rule,listenerAt:()=>[0,0],panWidth:6};
const layout=C.foleyLayout(args);assert.equal(layout.foley.events[0].distance,5);assert.equal(layout.foley.events[0].pan,.5);assert.equal(layout.foley.events[0].sample,20);assert.deepEqual(layout.omitted,['b']);
assert.throws(()=>C.foleyLayout({...args,rules:{a:{...rule.a,material:'wrong'}}}),/mismatch/);
assert.throws(()=>C.foleyLayout({...args,rules:{...rule,c:rule.a}}),/unmatched/);
console.log('Scene craft: rig contact, atmosphere, plane impacts, support and spatial audio passed.');

const visualCraft=createSceneCraft();
const projection={orderFaces:faces=>({faces:faces.map(f=>({id:f.id,points:[[0,0],[100,0],[100,100]],shade:.5})),ambiguous:[]}),shadow:p=>p,project:p=>({x:p[0],y:p[1]})};
const set=visualCraft.projectedSet({projection,faces:[{id:'floor',color:'#a0a0a0',points:[[0,0,0],[1,0,0],[1,1,0]]}],shadows:[{receiver:'floor',points:[[0,0,0],[1,0,0],[1,1,0]],opacity:.2}]});
assert.ok(set.svg.includes('#505050'));assert.ok(set.svg.includes('opacity="0.2"'));
const camera=visualCraft.followCamera({start:0,end:2,focus:t=>[300+200*t,300],width:900,height:600,zoom:1.3});
assert.equal(camera.length,8);assert.ok(camera[0][1][0]<camera.at(-1)[1][0]);


 // Regression: real projected output clips shadows against both windings of a finite receiver.
 for(const reverse of [false,true]){
  const face=[[0,0],[10,0],[10,10],[0,10]];
  if(reverse)face.reverse();
  const boundedProjection={orderFaces:()=>({faces:[{id:'floor',points:face,shade:1}],ambiguous:[]}),shadow:p=>p,project:p=>({x:p[0],y:p[1]})};
  const options={projection:boundedProjection,faces:[{id:'floor',color:'#a0a0a0',points:[[0,0,0],[10,0,0],[10,10,0],[0,10,0]]}]};
  const partial=visualCraft.projectedSet({...options,shadows:[{receiver:'floor',points:[[-5,2,0],[5,2,0],[5,8,0],[-5,8,0]],opacity:.3}]});
  const match=partial.svg.match(/<polygon points="([^"]+)" fill="#111111"/);
  assert.ok(match,'partially visible shadow should remain');
  const xy=match[1].split(' ').map(p=>p.split(',').map(Number));
  assert.equal(xy.length,4);
  assert.ok(xy.every(([x,y])=>x>=0&&x<=5&&y>=2&&y<=8));
  for(const points of [[[12,2,0],[14,2,0],[14,8,0],[12,8,0]],[[-1,2,0],[0,2,0],[0,8,0],[-1,8,0]]]){
   const outside=visualCraft.projectedSet({...options,shadows:[{receiver:'floor',points}]});
   assert.ok(!outside.svg.includes('fill="#111111"'),'off-receiver shadow must not appear');
  }
 }

 // Real projected depth controls both material contrast and shadow color.
 import {createSpatialProjection} from '../lib/spatial-projection.mjs';
 const fogProjection=createSpatialProjection({width:800,height:600,eye:[0,0,0],target:[0,0,1],mode:'orthographic',orthoHeight:8,ambient:1,light:[0,0,-1]});
 const panel=(id,x,z)=>({id,color:'#202020',points:[[x,-1,z],[x,1,z],[x+1,1,z],[x+1,-1,z]]});
 const fogFaces=[panel('near',-2,2),panel('far',1,6)];
 const fogShadows=[{receiver:'far',points:[[1.2,-.8,5],[1.2,.8,5],[1.8,.8,5],[1.8,-.8,5]],plane:{point:[0,0,6],normal:[0,0,1]},opacity:.4}];
 const fogOptions={projection:fogProjection,faces:fogFaces,shadows:fogShadows};
 const clear=visualCraft.projectedSet(fogOptions);
 assert.equal(visualCraft.projectedSet({...fogOptions,air:{color:'#e0e0e0',density:0}}).svg,clear.svg);
 const fog=visualCraft.projectedSet({...fogOptions,air:{color:'#e0e0e0',density:.25,start:2}});
 const colors=[...fog.svg.matchAll(/fill="(#[0-9a-f]{6})"/g)].map(m=>m[1]);
 assert.deepEqual(colors,['#999999','#949494','#202020']);
 assert.ok(fog.svg.includes('opacity="0.4"'));
 assert.deepEqual(fog.faces,clear.faces);
 assert.equal(visualCraft.projectedSet({...fogOptions,air:{color:'#e0e0e0',density:.25,start:2}}).svg,fog.svg);
 assert.throws(()=>visualCraft.projectedSet({...fogOptions,air:{color:'#fff',density:.1}}),/projected atmosphere/);
 assert.throws(()=>visualCraft.projectedSet({...fogOptions,air:{color:'#e0e0e0',density:-1}}),/projected atmosphere/);
 console.log('Atmospheric perspective uses actual projected depth and consistent receiver/shadow attenuation.');

 // Real camera projection of authored planar surface details. These are
 // abstract rectangles, not subject artwork or a visual-quality benchmark.
 const detailFace={id:'surface',color:'#202020',points:[[-2,-2,6],[-2,2,6],[2,2,6],[2,-2,6]]};
 const detail={receiver:'surface',color:'#a0a0a0',points:[[-3,-1,6],[-3,1,6],[0,1,6],[0,-1,6]]};
 const nearFace={id:'near-surface',color:'#303030',points:[[-1,-1,3],[-1,1,3],[1,1,3],[1,-1,3]]};
 const detailOpts={projection:fogProjection,faces:[detailFace,nearFace],details:[detail]};
 const detailed=visualCraft.projectedSet(detailOpts);
 assert.deepEqual(detailed,visualCraft.projectedSet(detailOpts));
 const polygons=[...detailed.svg.matchAll(/<polygon points="([^"]+)" fill="(#[0-9a-f]{6})"[^>]*\/>/g)];
 assert.deepEqual(polygons.map(m=>m[2]),['#202020','#a0a0a0','#303030']);
 const receiverBounds=detailed.faces.find(f=>f.id==='surface').bounds;
 const detailPoints=polygons[1][1].split(' ').map(p=>p.split(',').map(Number));
 assert.ok(detailPoints.length>=3);
 assert.ok(detailPoints.every(([x,y])=>x>=receiverBounds[0]-1e-3&&x<=receiverBounds[2]+1e-3&&y>=receiverBounds[1]-1e-3&&y<=receiverBounds[3]+1e-3));
 assert.ok(detailPoints.some(([x])=>Math.abs(x-receiverBounds[0])<1e-3));
 const otherCamera=createSpatialProjection({width:800,height:600,eye:[2,1,0],target:[0,0,6],mode:'perspective',ambient:1,light:[0,0,-1]});
 const changed=visualCraft.projectedSet({...detailOpts,projection:otherCamera});
 assert.notEqual(changed.svg,detailed.svg);
 const shadedProjection=createSpatialProjection({width:800,height:600,eye:[0,0,0],target:[0,0,1],mode:'orthographic',orthoHeight:8,ambient:.5,light:[0,0,1]});
 assert.ok(visualCraft.projectedSet({...detailOpts,projection:shadedProjection}).svg.includes('fill="#505050"'));
 const fogDetail=visualCraft.projectedSet({...detailOpts,air:{color:'#e0e0e0',density:.25,start:2}});
 assert.ok(!fogDetail.svg.includes('fill="#a0a0a0"'));
 const shadowed=visualCraft.projectedSet({...detailOpts,shadows:[{receiver:'surface',points:[[-1,-1,5],[-1,1,5],[1,1,5],[1,-1,5]],plane:{point:[0,0,6],normal:[0,0,1]}}]});
 assert.ok(shadowed.svg.indexOf('fill="#111111"')>shadowed.svg.indexOf('fill="#a0a0a0"'));
 assert.ok(shadowed.svg.indexOf('fill="#111111"')<shadowed.svg.indexOf('fill="#303030"'));
 const empty=visualCraft.projectedSet({...detailOpts,details:[]}).svg;
 assert.equal(visualCraft.projectedSet({...detailOpts,details:[{...detail,points:detail.points.map(([x,y,z])=>[x-20,y,z])}]}).svg,empty);
 assert.equal(visualCraft.projectedSet({...detailOpts,details:[{...detail,opacity:0}]}).svg,empty);
 const back={...detailFace,points:detailFace.points.slice().reverse(),cull:true};
 assert.equal(visualCraft.projectedSet({...detailOpts,faces:[back,nearFace]}).svg,visualCraft.projectedSet({...detailOpts,faces:[nearFace],details:[]}).svg);
 for(const invalid of [{...detail,receiver:'missing'},{...detail,color:'url(#bad)'},{...detail,opacity:1.1},{...detail,points:detail.points.map(([x,y,z])=>[x,y,z+.1])}]){
  assert.throws(()=>visualCraft.projectedSet({...detailOpts,details:[invalid]}),/set detail/);
 }
 assert.throws(()=>visualCraft.projectedSet({...detailOpts,details:Array.from({length:129},()=>detail)}),/set details/);
 console.log('Projected surface details: receiver clipping, view change, light, atmosphere, shadow order, hidden face and malformed input checks passed.');

 // Native camera transform: scale(z) translate(-cx*W,-cy*H), around stage centre.
 const frameOptions={start:0,end:2,width:900,height:600,focus:t=>[350+t*100,300],bounds:t=>[250-t*50,150,450+t*100,450],zoom:3,margin:.05,samples:5,curve:'linear'};
 const framed=visualCraft.followCamera(frameOptions);
 assert.equal(framed.length,5);
 assert.ok(framed[0][1][2]>framed.at(-1)[1][2]);
 for(const [t,[cx,cy,z],curve] of framed){
   assert.equal(curve,'linear');
   const [l,top,r,b]=frameOptions.bounds(t),W=900,H=600;
   for(const x of [l,r])assert.ok(.5+(x/W-.5-cx)*z>=.05-1e-8&&.5+(x/W-.5-cx)*z<=.95+1e-8);
   for(const y of [top,b])assert.ok(.5+(y/H-.5-cy)*z>=.05-1e-8&&.5+(y/H-.5-cy)*z<=.95+1e-8);
   assert.ok(Math.abs(cx)<=(1-1/z)/2+1e-9&&Math.abs(cy)<=(1-1/z)/2+1e-9);
 }
 assert.deepEqual(visualCraft.followCamera(frameOptions),framed);
 assert.throws(()=>visualCraft.followCamera({...frameOptions,bounds:()=>[-20,10,500,400]}),/cannot fit/);
 assert.throws(()=>visualCraft.followCamera({...frameOptions,bounds:()=>[500,0,100,100]}),/invalid camera subject bounds/);
 assert.throws(()=>visualCraft.followCamera({...frameOptions,curve:'overshoot'}),/invalid camera follow/);
 console.log('Camera subject bounds, zoom adaptation, stage coverage and deterministic keyframes passed.');

 // Compose the important moving action in a declared caption-safe rectangle.
 const composedOpts={start:0,end:1,width:1000,height:1000,focus:t=>[600+t*30,500],bounds:t=>[520+t*30,420,680+t*30,580],zoom:2.5,limit:.4,samples:5,frame:[.08,.08,.92,.7],aim:[.65,.35],curve:'linear'};
 const composed=visualCraft.followCamera(composedOpts);
 for(const [t,[cx,cy,z]] of composed){
   const [l,top,r,b]=composedOpts.bounds(t);
   const sx=x=>.5+(x/1000-.5-cx)*z,sy=y=>.5+(y/1000-.5-cy)*z;
   assert.ok(sx(l)>=.08-1e-8&&sx(r)<=.92+1e-8&&sy(top)>=.08-1e-8&&sy(b)<=.7+1e-8);
   near(sx(composedOpts.focus(t)[0]),.65);
   near(sy(500),.35);
   assert.ok(Math.abs(cx)<=Math.min(.4,(1-1/z)/2)+1e-9&&Math.abs(cy)<=Math.min(.4,(1-1/z)/2)+1e-9);
 }
 assert.deepEqual(composed,visualCraft.followCamera(composedOpts));
 // At zoom 1 this subject is outside the requested frame; a feasible zoomed
 // view exists. Do not reject solely because the unzoomed image cannot fit.
 const offside={...composedOpts,focus:()=>[750,500],bounds:()=>[700,450,800,550],frame:[.15,.15,.7,.85],aim:[.55,.5],zoom:3};
 assert.ok(visualCraft.followCamera(offside).every(([,pose])=>pose[2]>1));
 // Large subject forces zoom reduction to respect the asymmetric caption band.
 const wide={...composedOpts,bounds:()=>[300,250,700,650],focus:()=>[500,450],aim:[.5,.4]};
 assert.ok(visualCraft.followCamera(wide).every(([,pose])=>pose[2]<2.5));
 for(const extra of [{frame:[.9,.1,.2,.8]},{aim:[.5,.95]},{bounds:null}]){
  assert.throws(()=>visualCraft.followCamera({...composedOpts,...extra}),/invalid camera/);
 }
 assert.throws(()=>visualCraft.followCamera({...composedOpts,bounds:()=>[0,0,100,100]}),/cannot fit/);
 console.log('Asymmetric camera framing, composition aim, feasible zoom interval, impossible bounds and deterministic keys passed.');

 // Same 2D set, different authored framing jobs. No stock artwork.
 const cv={width:1000,height:1000,subject:[460,420,540,580],frame:[.08,.08,.92,.78],aim:[.5,.43],zoom:3,limit:.4,minSubjectHeight:.35};
 const close=visualCraft.composeView(cv);
 assert.ok(close.meetsRequestedHeight);
 near(close.subjectHeight,.48);
 const contextView=visualCraft.composeView({...cv,context:[[180,230,820,650]]});
 assert.ok(contextView.pose[2]<close.pose[2]);
 assert.equal(contextView.meetsRequestedHeight,false);
 for(const b of [contextView.subject,...contextView.context]){
   assert.ok(b[0]>=.08-1e-8&&b[1]>=.08-1e-8&&b[2]<=.92+1e-8&&b[3]<=.78+1e-8);
 }
 assert.deepEqual(visualCraft.composeView(cv),close);
 assert.throws(()=>visualCraft.composeView({...cv,context:[[500,0,100,100]]}),/invalid composition bounds/);
 assert.throws(()=>visualCraft.composeView({...cv,minSubjectHeight:2}),/invalid composition bounds/);
 assert.throws(()=>visualCraft.composeView({...cv,context:[[0,0,1000,1000]]}),/cannot fit/);
 console.log('Authored stationary framing: focal size, context containment, impossible framing and deterministic view passed.');

 // Actual native face/gesture and speech evaluators on the same clock as contact IK.
 const acting=globalThis.paperKit.art.characterPerformance({
  tracks:{gazeX:[[0,0],[1,.6],[2,0]],smile:[[0,0],[1,-.4],[2,.2]]},
  gestures:{torso:[[0,0],[1,3],[2,0]]},
  blinks:[{t:.5,close:.05,hold:.02,open:.1}]
 });
 const baseOpts={rig,duration:2,keys:[[0,neutral],[2,neutral]],contacts:[{side:'left',limb:'leg',target:foot,angle:0,bend:1,from:0,to:2,support:true}],balance:{footHalfWidth:20}};
 const acted=C.performance({...baseOpts,acting});
 near(acted.at(1).expression.gazeX,.6);near(acted.at(1).expression.smile,-.4);
 near(acted.at(1).pose.torso.angle,3);near(acted.at(.56).expression.lidLeft,1);
 assert.ok(acted.at(1).contacts.every(c=>c.reachable&&c.targetError<1e-7));
 assert.ok(acted.audit(30).passed);
 assert.deepEqual(acted.at(1),acted.at(1));
 assert.equal(Object.hasOwn(C.performance(baseOpts).at(1),'expression'),false);
 const speech=globalThis.paperKit.art.speechPerformance({timeline:{version:1,unit:'sample',audio:{sample_rate:1000,sample_count:2000},records:[{kind:'phoneme',label:'a',start:800,end:1200,source:'native_model'}]}});
 const voiced=C.performance({...baseOpts,acting,speech});
 assert.ok(voiced.at(1).expression.mouthOpen>.8);
 near(voiced.at(1).expression.gazeX,.6);
 near(voiced.at(.5).expression.mouthOpen,0);
 assert.throws(()=>C.performance({...baseOpts,acting:{}}),/acting evaluator/);
 assert.throws(()=>C.performance({...baseOpts,acting:{at:()=>({})}}).at(1),/acting state/);
 console.log('Combined acting, timed speech, preserved foot contact and deterministic pose passed.');

// TP2-C: shared physical surface coordinates and distinct framing jobs.
{
 const craft=createSceneCraft();
 const opts={receiver:'floor',origin:[0,0,6],u:[1,0,0],v:[0,1,0],columns:3,rows:2,step:[2,3],
  marks:[{points:[[0,0],[.1,0],[.1,1],[0,1]],color:'#999999'}]};
 const details=craft.surfacePattern(opts);
 assert.equal(details.length,6);
 assert.deepEqual(details[0].points[0],[0,0,6]);
 assert.deepEqual(details[5].points[0],[4,3,6]);
 assert.deepEqual(details,craft.surfacePattern(opts));
 assert.throws(()=>craft.surfacePattern({...opts,v:[2,0,0]}),/degenerate/);
 assert.throws(()=>craft.surfacePattern({...opts,columns:100,rows:2}),/budget|basis/);
 assert.throws(()=>craft.surfacePattern({...opts,marks:[{...opts.marks[0],points:[[0,0],[1,0],[.3,.3],[1,1],[0,1]]}]}),/nonconvex/);
 const subject=[460,420,540,580],frame=[.08,.08,.92,.78];
 const views=craft.composeSequence({width:1000,height:1000,views:[
  {id:'establish',role:'establish',subject,context:[[180,230,820,650]],frame},
  {id:'detail',role:'detail',subject,frame,minSubjectHeight:.35}]});
 assert.ok(views[1].subjectHeight>views[0].subjectHeight);
 assert.ok(views[1].meetsRequestedHeight);
 assert.throws(()=>craft.composeSequence({width:1000,height:1000,views:[{id:'bad',role:'unknown',subject}]}),/invalid composition view/);
 console.log('TP2-C shared world surface patterns and distinct authored framing jobs passed');
}

// TP2-C.4/C.5: one prop path drives the artwork and actual rig contact.
{
 const craft=createSceneCraft();
 const hand=rig.evaluate(neutral).anchor('right-hand','grip');
 const path=craft.contactPath({keys:[[0,[hand[0],hand[1],0]],[2,[hand[0]+1,hand[1],0]]]});
 near(path.at(1).anchor[0],hand[0]+.5);
 const moving=craft.performance({rig,duration:2,keys:[[0,neutral],[2,neutral]],
  contacts:[{side:'right',limb:'arm',target:path.target,angle:t=>-25+path.at(t).pose[2],bend:-1,from:0,to:2}]});
 assert.ok(moving.at(1).contacts[0].targetError<1e-6);
 assert.deepEqual(path.at(1),path.at(1));
 assert.throws(()=>path.at(-1),/outside/);
 const rotated=craft.contactPath({anchor:[2,0],keys:[[0,[0,0,0]],[2,[0,0,180]]]});
 near(rotated.at(1).anchor[0],0);near(rotated.at(1).anchor[1],2);
 const keys=[[0,[0,0,1],'linear'],[1,[0,0,1],'linear']];
 const safe=craft.auditCamera({keys,width:100,height:100,bounds:()=>[20,20,80,80],frame:[.1,.1,.9,.9],fps:10});
 assert.ok(safe.passed);
 const excursion=craft.auditCamera({keys,width:100,height:100,bounds:t=>[20+70*Math.sin(Math.PI*t),20,40+70*Math.sin(Math.PI*t),40],frame:[.1,.1,.9,.9],fps:10});
 assert.ok(!excursion.passed&&excursion.first.some(r=>r.t>0&&r.t<1));
 console.log('TP2-C moving prop contact and intermediate camera framing audit passed');
}

// P01.2–P01.4 structural checks: generated geometry, material coordinates and light response.
{
 const craft=createSceneCraft();
 const box={id:'beam',origin:[-1,-1,4],size:[2,2,1],color:'#808080'};
 const faces=craft.environmentGeometry({boxes:[box],arrays:[{box:{...box,id:'post'},count:2,step:[3,0,0]}]});
 assert.equal(faces.length,18);
 assert.equal(new Set(faces.map(f=>f.id)).size,18);
 assert.deepEqual(faces.find(f=>f.id==='post-1-front').points[0],[2,-1,4]);
 const camera={width:800,height:600,eye:[0,0,0],target:[0,0,1],ambient:.2,light:[0,0,-1]};
 const projection=createSpatialProjection(camera);
 assert.deepEqual(projection.polygon(faces.find(f=>f.id==='beam-front').points).normal,[0,0,-1]);
 assert.ok(craft.projectedSet({projection,faces}).svg.includes('<polygon'));
 assert.throws(()=>craft.environmentGeometry({boxes:[box,box]}),/duplicate/);
 assert.throws(()=>craft.environmentGeometry({boxes:[{...box,size:[0,1,1]}]}),/invalid environment/);
 const opts={receiver:'beam-front',origin:[-1,-1,4],u:[1,0,0],v:[0,1,0],size:[2,2],colors:['#303030','#aaaaaa'],count:24,seed:12};
 const details=craft.materialDetail(opts);
 assert.equal(details.length,24);
 assert.deepEqual(details,craft.materialDetail(opts));
 assert.notDeepEqual(details,craft.materialDetail({...opts,seed:13}));
 assert.ok(details.every(d=>d.points.every(([x,y,z])=>x>=-1&&x<=1&&y>=-1&&y<=1&&z===4)));
 assert.throws(()=>craft.materialDetail({...opts,count:129}),/invalid material/);
 const face=faces.find(f=>f.id==='beam-front');
 const plain=craft.projectedSet({projection,faces:[face],details});
 const lit=createSpatialProjection({...camera,lighting:{keyColor:'#ff8040',ambientColor:'#ffffff'}});
 const colored=craft.projectedSet({projection:lit,faces:[face],details});
 assert.notEqual(colored.svg,plain.svg);
 assert.ok(colored.svg.includes('fill="#804d33"'));
 const filled=createSpatialProjection({...camera,lighting:{keyColor:'#ff8040',fills:[{direction:[0,0,-1],color:'#0040ff',intensity:.5}]}});
 assert.notEqual(craft.projectedSet({projection:filled,faces:[face],details}).svg,colored.svg);
 const tinted=craft.projectedSet({projection,faces:[face],shadows:[{receiver:face.id,points:[[-.5,-.5,3],[-.5,.5,3],[.5,.5,3],[.5,-.5,3]],plane:{point:[0,0,4],normal:[0,0,1]},color:'#18283c'}]});
 assert.ok(tinted.svg.includes('#18283c'));
 assert.throws(()=>createSpatialProjection({...camera,lighting:{keyColor:'red'}}),/invalid colored lighting/);
 console.log('P01.2–P01.4 authored environment volumes, deterministic material marks and colored lighting passed.');
}

{
 const craft=createSceneCraft(),opts={start:0,end:2,width:1000,height:1000,focus:t=>[500+120*Math.sin(Math.PI*t/2),500],bounds:t=>[440+120*Math.sin(Math.PI*t/2),440,560+120*Math.sin(Math.PI*t/2),560],frame:[.2,.2,.8,.8],zoom:2.5,samples:2,maxSamples:32,fps:30};
 const path=craft.directedCamera(opts);
 assert.ok(path.converged&&path.audit.passed);
 assert.deepEqual(path,craft.directedCamera(opts));
 const failed=craft.directedCamera({...opts,frame:[.44,.44,.56,.56],zoom:1,maxSamples:2,focus:()=>[500,500],bounds:t=>[440+120*Math.sin(Math.PI*t/2),440,560+120*Math.sin(Math.PI*t/2),560]});
 assert.equal(failed.converged,false);
 console.log('P01.5 bounded camera refinement reports unsatisfied intermediate framing.');
}

{
 const panel=C.openingPanel({id:'window-wall',origin:[0,0,0],size:[6,3,.2],opening:[1,.8,2,1.5],color:'#b9b2a6'});
 assert.equal(panel.length,24);
 assert.ok(panel.every(f=>f.points.every(p=>p.every(Number.isFinite))));
 const top=panel.find(f=>f.id==='window-wall-top-front');
 assert.ok(top.points.every(p=>p[1]>=2.3-1e-8));
 const door=C.openingPanel({id:'door-wall',origin:[10,0,5],size:[6,3,.2],opening:[1,0,2,2],color:'#b9b2a6',yaw:90});
 assert.equal(door.length,18);
 assert.throws(()=>C.openingPanel({id:'bad',origin:[0,0,0],size:[6,3,.2],opening:[5,0,2,2],color:'#b9b2a6'}),/outside panel/);
 console.log('P03 projected panels preserve actual apertures and oriented geometry.');
}

{
 const craft=createSceneCraft(),opts={width:1000,height:1000,subject:[400,400,600,600],frame:[.1,.1,.9,.9],zoom:2,minSubjectWidth:.35,minSubjectHeight:.35,minSubjectArea:.12,requireFocal:true};
 const view=craft.composeView(opts);
 assert.ok(view.meetsRequestedWidth&&view.meetsRequestedHeight&&view.meetsRequestedArea);
 assert.ok(Math.abs(view.subjectArea-view.subjectWidth*view.subjectHeight)<1e-9);
 assert.throws(()=>craft.composeView({...opts,minSubjectWidth:.7}),/cannot meet authored focal size/);
 const advisory=craft.composeView({...opts,minSubjectWidth:.7,requireFocal:false});
 assert.equal(advisory.meetsRequestedWidth,false);
 assert.throws(()=>craft.composeView({...opts,minSubjectArea:2}),/invalid composition bounds/);
 console.log('P06 authored focal width, height and area objectives passed.');
}

{
 // VQ04: authored organic and mechanical contours, variable-width parts,
 // shared profile boundaries and receiver-clipped detail. No bundled art.
 const craft=createSceneCraft();
 const knots=[{point:[0,0],corner:true},[10,0],[14,8],{point:[0,10],corner:true}];
 const d=craft.contourPath({knots});
 assert.match(d,/^M 0 0 /);assert.match(d,/ C /);assert.match(d,/ Z$/);
 assert.equal(craft.contourPath({knots:[{point:[0,0],corner:true},{point:[5,0],corner:true}],closed:false}),'M 0 0 L 5 0');
 assert.equal(d,craft.contourPath({knots}));
 assert.throws(()=>craft.contourPath({knots:[[0,0],[0,0],[1,2]]}),/duplicate/);
 for(const bend of [0,1,3,5]){
  const centers=[[0,0],[bend,10],[0,20]];
  const {left,right,supports}=craft.pairedPath({centers,spacing:4,overhang:1});
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  for(const [i,[a,b]] of supports.entries()){
   assert.ok(Math.abs(distance(left[i],right[i])-4)<1e-8);
   assert.ok(Math.abs(distance(a,b)-6)<1e-8);
   assert.ok(Math.abs(distance(a,left[i])-1)<1e-8);
   assert.ok(Math.abs(distance(b,right[i])-1)<1e-8);
  }
  assert.ok(distance(left[1],[bend-2,10])<1e-8);
 }
 assert.throws(()=>craft.pairedPath({centers:[],spacing:0}),/spacing/);
 const ribbon=craft.ribbonPath({stations:[{point:[0,0],left:2,right:3},{point:[10,0],left:1,right:2}]});
 assert.deepEqual(ribbon.left,[[0,2],[10,1]]);assert.deepEqual(ribbon.right,[[0,-3],[10,-2]]);
 const turn=craft.ribbonPath({stations:[{point:[0,0],left:2,right:2},{point:[10,0],left:2,right:2},{point:[10,10],left:2,right:2}]});
 near(turn.left[1][0],8);near(turn.left[1][1],2);
 assert.throws(()=>craft.ribbonPath({stations:[{point:[0,0],left:1,right:1},{point:[1,0],left:1,right:1},{point:[0,0],left:1,right:1}]}),/reverses/);
 const top=craft.profileBand({stations:[[0,10,15],[30,6,11],[60,12,18]]});
 const bottom=craft.profileBand({stations:[[0,15,40],[30,11,40],[60,18,40]]});
 assert.equal(top.bottom,bottom.top);
 assert.match(top.path,/ Z$/);
 assert.equal(craft.profileBand({stations:[[0,0,3],[6,2,5]],smooth:false}).path,'M 0 0 L 6 2 L 6 5 L 0 3 Z');
 assert.throws(()=>craft.profileBand({stations:[[0,2,1],[2,0,1]]}),/ordered profile/);
 // Concave L-shaped receiver: no mark may cross the missing top-right area.
 const polygon=[[0,0],[100,0],[100,30],[30,30],[30,100],[0,100]];
 const options={polygon,count:128,seed:42,length:[20,80],angle:0,spread:80};
 const strokes=craft.surfaceStrokes(options);
 assert.ok(strokes.segments.length>0);
 assert.deepEqual(strokes,craft.surfaceStrokes(options));
 assert.notDeepEqual(strokes,craft.surfaceStrokes({...options,seed:43}));
 for(const [a,b] of strokes.segments)for(let i=1;i<20;i++){
  const t=i/20,x=a[0]*(1-t)+b[0]*t,y=a[1]*(1-t)+b[1]*t;
  assert.ok(x>=-1e-7&&x<=100+1e-7&&y>=-1e-7&&y<=100+1e-7&&(x<=30+1e-7||y<=30+1e-7));
 }
 assert.throws(()=>craft.surfaceStrokes({...options,count:129}),/invalid surface/);
 console.log('VQ04 authored contours, tapered ribbons, shared bands and clipped detail passed.');
}
