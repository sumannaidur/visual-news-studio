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
  return 15;
}
console.log('action-check cases passed:',await selfTest(validateActionSpec,runActionChecks));
