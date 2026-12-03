import {validateActionSpec,runActionChecks} from '../lib/action-checks.mjs';
async function selfTest(validateActionSpec,runActionChecks) {
  const assert = (v,m) => {if(!v) throw Error(m)};
  const clone = x => JSON.parse(JSON.stringify(x));
  const plan={shots:[{id:"s",start:{seconds:0},end:{seconds:3},cues:["c"]}],cues:{c:{seconds:0}}};
  const spec={schema:"video-creator.action-checks",version:1,shots:[{shot:"s",reviewOnly:[],checks:[{id:"move",kind:"travel",cue:"c",subject:"body",reference:"ground",meaning:"Move body along reference",frames:[0,30,60],points:[[0,0],[.3,0],[.6,0]],tolerance:.01}]}]};
  const session = (mode) => ({measureAction:async(t)=>{let z=mode==="camera"?1+t:1;let shift=mode==="camera"?100*t:0;let x=mode==="static"||mode==="grow"?0:t*30;let w=mode==="grow"?10+5*t:10;return {shot:"s",transition:mode==="transition"?"cut":null,objects:{body:mode==="missing"?null:{x:shift+z*(50+x-w/2),y:shift+z*(50-w/2),w:w*z,h:w*z},ground:{x:shift,y:shift,w:100*z,h:100*z}}}}});
  for(const mode of ["move","camera"])assert((await runActionChecks(spec,plan,30,session(mode))).status==="passed","expected pass "+mode);
  for(const mode of ["static","grow","missing","transition"])assert((await runActionChecks(spec,plan,30,session(mode))).status==="failed","expected fail "+mode);
  assert((await runActionChecks(spec,plan,30,{})).status==="unsupported","unsupported backend");
  for(const mutate of [s=>s.shots[0].checks[0].frames=[0,30,90],s=>s.shots[0].checks[0].points=[[0,0],[0,0],[0,0]],s=>s.shots[0].checks[0].reference="body",s=>delete s.shots[0].checks[0].cue,s=>s.shots[0].checks[0].tolerance=.5,s=>s.shots=[]]){
    const d=clone(spec);mutate(d);let failed=false;try{validateActionSpec(d,plan,30)}catch{failed=true}assert(failed,"invalid spec accepted");
  }
  const ratio=clone(spec);ratio.shots[0].checks=[{id:"scale",kind:"ratio",cue:"c",subject:"body",reference:"ground",meaning:"Compare proportional diameters",frames:[30],axis:"width",expected:.1,tolerance:.01}];
  assert((await runActionChecks(ratio,plan,30,session("move"))).status==="passed","ratio pass");
  ratio.shots[0].checks[0].expected=.25;
  assert((await runActionChecks(ratio,plan,30,session("move"))).status==="failed","ratio fail");
  const crush=clone(spec);crush.shots[0].checks=[{id:"crush",kind:"compression",cue:"c",subject:"body",reference:"ground",meaning:"Progressive directional compression",frames:[0,30,60],axis:"width",fractions:[1,.75,.5],tolerance:.02,transverseTolerance:.05}];
  const deformSession=mode=>({measureAction:async(t)=>{
    const z=mode==="zoom"?1+t:1, f=1-.25*t;
    const w=mode==="static"?10:mode==="precrushed"?5:mode==="reverse"?(t===2?8:10-4*t):mode==="wrong-axis"?10:10*f;
    const h=mode==="uniform"||mode==="wrong-axis"?10*f:10;
    const rw=mode==="ref-change"?100*(1+.1*t):100;
    return {shot:"s",transition:null,objects:{body:{x:20,y:20,w:w*z,h:h*z,aligned:mode!=="rotate"},ground:{x:0,y:0,w:rw*z,h:100*z,aligned:true}}};
  }});
  for(const mode of ["crush","zoom"])assert((await runActionChecks(crush,plan,30,deformSession(mode))).status==="passed","compression expected pass "+mode);
  for(const mode of ["static","precrushed","reverse","wrong-axis","uniform","rotate","ref-change"])assert((await runActionChecks(crush,plan,30,deformSession(mode))).status==="failed","compression expected fail "+mode);
  for(const mutate of [c=>c.fractions=[1,1,.5],c=>c.fractions=[1,.6,.8],c=>c.fractions=[1,.9,.85],c=>c.transverseTolerance=.2,c=>c.frames=[0,60],c=>c.tolerance=.2]){
    const d=clone(crush);mutate(d.shots[0].checks[0]);let failed=false;try{validateActionSpec(d,plan,30)}catch{failed=true}assert(failed,"invalid compression accepted");
  }
  const contact=clone(spec);
  contact.shots[0].checks=[{id:"support",kind:"contact",cue:"c",subject:"body",reference:"ground",meaning:"Retained opposing support faces",frames:[30,60],subjectEdge:"bottom",tolerance:.01,minOverlap:.8}];
  const contactSession=mode=>({measureAction:async(t)=>{
    const z=mode==="camera"?1+t:1, shift=mode==="camera"?20*t:0;
    const box=(x,y,w,h,aligned=true)=>({x:shift+z*x,y:shift+z*y,w:z*w,h:z*h,aligned});
    const y=mode==="gap"?88:mode==="penetration"?92:90;
    return {shot:"s",transition:null,objects:{body:box(mode==="disjoint"?120:40,y,10,10,mode!=="rotate"),ground:box(0,100,100,10)}};
  }});
  for(const mode of ["contact","camera"])assert((await runActionChecks(contact,plan,30,contactSession(mode))).status==="passed","contact expected pass "+mode);
  for(const mode of ["gap","penetration","disjoint","rotate"])assert((await runActionChecks(contact,plan,30,contactSession(mode))).status==="failed","contact expected fail "+mode);
  for(const mutate of [c=>c.subjectEdge="center",c=>c.tolerance=.1,c=>c.minOverlap=0,c=>c.minOverlap=1.1]){
    const d=clone(contact);mutate(d.shots[0].checks[0]);let failed=false;try{validateActionSpec(d,plan,30)}catch{failed=true}assert(failed,"invalid contact accepted");
  }
  for(const edge of ["top","left","right"]){
    const d=clone(contact);d.shots[0].checks[0].subjectEdge=edge;
    const pos={top:[40,110],left:[100,100],right:[-10,100]}[edge];
    const m={measureAction:async()=>({shot:"s",transition:null,objects:{body:{x:pos[0],y:pos[1],w:10,h:10,aligned:true},ground:{x:0,y:100,w:100,h:10,aligned:true}}})};
    assert((await runActionChecks(d,plan,30,m)).status==="passed","opposing edge "+edge);
  }
  return 43;
}
console.log('action-check cases passed:',await selfTest(validateActionSpec,runActionChecks));
