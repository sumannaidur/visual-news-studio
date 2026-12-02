// Actor-agnostic motion. All recognisable subject appearance belongs to the project.
// Uses the existing Paper rig; no new dependencies or mutable frame history.
(() => {
  const A=globalThis.paperKit.art,C=globalThis.vcChoreography;
  const fail=m=>{throw Error('paperConstruction: '+m)};
  const f=x=>Number(x.toFixed(3));
  const actorContract=(actor,layered=false)=>{
    if(!actor||!actor.rig||typeof actor.rig.evaluate!=='function'||typeof actor.rig.contact!=='function'||typeof actor.draw!=='function'||(layered&&(typeof actor.body!=='function'||typeof actor.hands!=='function')))fail('project actor must supply rig, draw and required contact layers');
  };
  // Two-handed supported transfer: explicit cue times, support/hand checks,
  // one prop state and the rig's oriented grip IK. No visibility animation.
  const transfer=({actor,prop,root,ground,from,to,clearance,times,supports=null,occludeHands=false,load=0}={})=>{
    actorContract(actor,true);
    if(!prop||typeof prop.draw!=='function'||!Number.isFinite(prop.width)||prop.width<=0||!Number.isFinite(prop.height)||prop.height<=0||!Array.isArray(prop.grips)||prop.grips.length!==2||prop.grips.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))||!Number.isFinite(prop.gripAngle??0)||Math.abs(prop.gripAngle??0)>90)fail('project prop must supply dimensions, grip anchors, angle and draw');
    if(!Number.isFinite(load)||load<0||load>1)fail('load performance must be 0..1');
    const {reach,grasp,lift,travel,place,release}=times;
    if(![reach,grasp,lift,travel,place,release].every(Number.isFinite)||!(reach<grasp&&grasp<lift&&lift<travel&&travel<place&&place<release))fail('ordered action windows required');
    if(!Array.isArray(root)||!Array.isArray(from)||!Array.isArray(to)||![...root,...from,...to,ground,clearance].every(Number.isFinite)||clearance<=0)fail('invalid staging');
    if(supports){
      for(const [surface,pos] of [[supports.from,from],[supports.to,to]]){
        if(!surface||!Array.isArray(surface.span)||surface.span.length!==2||!surface.span.every(Number.isFinite)||
          !Number.isFinite(surface.supportY)||!Number.isFinite(prop.height)||!Number.isFinite(prop.width)||
          Math.abs(pos[1]+prop.height/2-surface.supportY)>.01||pos[0]-prop.width/2<surface.span[0]||pos[0]+prop.width/2>surface.span[1])
          fail('prop endpoint must rest entirely on declared support plane');
      }
    }
    const rig=actor.rig,d=rig.dimensions,top=Math.min(from[1],to[1])-clearance;
    const at=t=>{
      const pos=t<grasp?from.slice():t<lift?C.state(t,grasp,lift,from,[from[0],top]):t<travel?C.state(t,lift,travel,[from[0],top],[to[0],top]):t<place?C.state(t,travel,place,[to[0],top],to):to.slice();
      if(supports)for(const s of [supports.from,supports.to]){
        const overlap=pos[0]+prop.width/2>s.span[0]+.01&&pos[0]-prop.width/2<s.span[1]-.01;
        if(overlap&&pos[1]+prop.height/2>s.supportY+.01)fail('prop penetrates support plane at '+t);
      }
      const weight=t<grasp?C.phase(t,reach,grasp):t<=place?1:1-C.phase(t,place,release);
      // Authored weight cue: brace before lifting, extend the legs during the lift,
      // lower again at placement, then recover. Not a mass or force simulation.
      const brace=t<grasp?C.phase(t,reach,grasp):t<lift?1-.70*C.phase(t,grasp,lift):t<travel?.30:t<place?.30+.50*C.phase(t,travel,place):.8*(1-C.phase(t,place,release));
      const dip=d.thigh*.10*load*brace;
      let pose={pelvis:{offset:[root[0]+.40*(pos[0]-root[0])*weight,root[1]+dip]},torso:{angle:(.05+.035*load*brace)*(pos[0]-root[0])*weight},'left-upper-arm':{angle:-12},'right-upper-arm':{angle:12},'left-forearm':{angle:65},'right-forearm':{angle:-65}};
      const contacts=[];
      for(const [side,s] of [['right',-1],['left',1]]){
        const foot=rig.contact(pose,{side,limb:'leg',target:[root[0]+s*d.hip*1.18,ground],angle:0,bend:s});
        if(!foot.reachable||foot.targetError>.01)fail('unreachable foot support');
        pose=foot.pose;
        const g=prop.grips[s===-1?0:1],target=[pos[0]+g[0],pos[1]+g[1]];
        const hand=rig.contact(pose,{side,limb:'arm',target,angle:(prop.gripAngle??0)*s,bend:s,weight});
        if(!hand.reachable||hand.error>.01)fail('unreachable grip at '+t);
        pose=hand.pose;contacts.push({side,target,actual:hand.endpoint,error:hand.targetError});
      }
      const gaze=Math.max(-1,Math.min(1,(pos[0]-root[0])/65))*weight;
      pose.head={angle:-pose.torso.angle*.60+gaze*8};
      const grip=t<grasp?C.phase(t,reach,grasp):t<=place?1:1-C.phase(t,place,release);
      const effort=Math.min(1,weight*(.35+.45*Math.sin(Math.PI*C.phase(t,grasp,lift)))+.2*load*brace);
      return {pose,position:pos,contacts,attached:t>=grasp&&t<=place,weight,brace:load*brace,pelvisDip:dip,expression:{gaze,effort,blink:0,grip},footY:ground};
    };
    return {at,events:[{at:grasp,kind:'grasp'},{at:place,kind:'set-down'}],draw:t=>{
      const s=at(t),body=actor.body(s.pose,s.expression),hands=actor.hands(s.pose,s.expression),box=prop.draw(s.position);
      if(!occludeHands)return body+box+hands;
      // Keep the free hand and its forearm in the same depth layer. A grip
      // can wrap over the near rim only locally at its actual contact.
      // A nested SVG viewport clips the overlay without shared clip IDs.
      let rim='';
      const gripHalf=Math.min(prop.width*.16,d.hand*.32),rimHalfH=d.hand*.65;
      for(const c of s.contacts){
        const [x,y]=c.target;
        const distance=Math.hypot(c.actual[0]-x,c.actual[1]-y);
        const wrap=Math.max(0,1-distance/(d.hand*.32))*s.expression.grip;
        if(wrap<=0)continue;
        const l=x-gripHalf,top=y-rimHalfH,w=gripHalf*2,h=rimHalfH*2;
        rim+='<svg x="'+f(l)+'" y="'+f(top)+'" width="'+f(w)+'" height="'+f(h)+'" viewBox="'+[l,top,w,h].map(f).join(' ')+'" overflow="hidden" opacity="'+f(wrap)+'">'+hands+'</svg>';
      }
      return body+hands+box+rim;
    }};
  };

  // Finite, speech-anchored level-ground gait. This is near-front illustrative
  // lateral travel, not a profile/3D locomotion renderer.
  const walk=({actor,origin,distance,start,end,steps=4,facing='profile'}={})=>{
    actorContract(actor);
    if(!['profile','camera'].includes(facing)||facing==='profile'&&(actor.view!=='profile'||actor.facing!==Math.sign(distance)))fail('lateral walk requires project-authored profile in travel direction; explicitly select camera for illustrative frontal gait');
    if(!actor?.rig||!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||
      ![distance,start,end].every(Number.isFinite)||distance===0||start<0||end<=start||
      !Number.isInteger(steps)||steps<2||steps>24||steps%2)fail('invalid walk interval or distance');
    const span=end-start,cycles=steps/2,period=span/(cycles+.5),finish=cycles*period;
    const brake=period*.32,settle=span-finish-brake/2;
    const gait=A.walkCycle(actor.rig,{origin,direction:Math.sign(distance),stride:Math.abs(distance)/cycles,period,
      heightRatio:facing==='profile'?.975:.91,...(facing==='profile'?{bob:actor.rig.dimensions.thigh*.012,lift:actor.rig.dimensions.thigh*.14}:{}),armSwing:facing==='profile'?20:14,stop:{at:finish,duration:brake,settle}});
    const at=t=>{
      if(!Number.isFinite(t))fail('invalid walk time');
      const s=gait.at(Math.max(0,Math.min(span,t-start)));
      const expression={gaze:Math.sign(distance)*.65,effort:.12,grip:0};
      return {...s,expression};
    };
    // Contact event times derived from gait cycle, excluding initial planted feet.
    const events=[];
    for(let i=1;i<=steps;i++){
      const local=i*period/2;
      // The final contact occurs during braking: invert the existing time warp.
      const begin=finish-brake/2;
      const wall=local<=begin?local:begin+brake*(1-Math.sqrt(Math.max(0,1-2*(local-begin)/brake)));
      events.push({at:start+wall,kind:'footstep',side:i%2?'right':'left'});
    }
    return {at,events,draw:t=>{const s=at(t);return actor.draw(s.pose,s.expression)}};
  };
  // Carry an already-held object during an authored level-ground walk.
  // Feet come from the existing deterministic gait; both oriented hand targets
  // follow the same prop position, not separate hand animation tracks.
  const carry=({actor,prop,offset=[0,-35],load=.3,...gaitParams}={})=>{
    actorContract(actor,true);
    if(!prop||typeof prop.draw!=='function'||!Number.isFinite(prop.width)||prop.width<=0||
      !Number.isFinite(prop.height)||prop.height<=0||!Array.isArray(prop.grips)||prop.grips.length!==2||
      prop.grips.some(g=>!Array.isArray(g)||g.length!==2||!g.every(Number.isFinite))||
      !Number.isFinite(prop.gripAngle??0)||Math.abs(prop.gripAngle??0)>90||
      !Array.isArray(offset)||offset.length!==2||!offset.every(Number.isFinite)||
      !Number.isFinite(load)||load<0||load>1)fail('invalid carry prop or grip staging');
    const gait=walk({actor,...gaitParams}),rig=actor.rig;
    const at=t=>{
      const state=gait.at(t);
      let pose={...state.pose};
      const root=rig.evaluate(pose).anchor('pelvis','centre');
      const position=[root[0]+offset[0],root[1]+offset[1]];
      if(position[1]+prop.height/2>gaitParams.origin[1])fail('carried object intersects ground');
      const contacts=[];
      for(const [i,side,sign] of [[0,'right',-1],[1,'left',1]]){
        const g=prop.grips[i],target=[position[0]+g[0],position[1]+g[1]];
        const hand=rig.contact(pose,{side,limb:'arm',target,angle:(prop.gripAngle??0)*sign,bend:sign});
        if(!hand.reachable||hand.targetError>.01)fail('unreachable carry grip at '+t);
        pose=hand.pose;contacts.push({side,target,actual:hand.endpoint,error:hand.targetError});
      }
      return {...state,pose,position,contacts,attached:true,expression:{...state.expression,grip:1,effort:.15+.55*load}};
    };
    return {at,events:gait.events.map(e=>({...e})),draw:t=>{
      const s=at(t);
      return actor.body(s.pose,s.expression)+prop.draw(s.position)+actor.hands(s.pose,s.expression);
    }};
  };
  // Continuous supported relocation. One persistent prop, one gait, and
  // stationary endpoint poses taken from that exact gait. No pose resets at joins.
  const relocate=({actor,prop,from,to,supports,times,offset=[0,-35],load=.3,...gaitParams}={})=>{
    const {start,grasp,lift,arrive,place,end}=times??{};
    const phaseTimes=[start,grasp,lift,arrive,place,end];
    if(!phaseTimes.every(Number.isFinite)||phaseTimes.some((v,i)=>i&&v<=phaseTimes[i-1]))fail('ordered relocation phases required');
    const walkParams={actor,...gaitParams,start:lift,end:arrive};
    const gait=walk(walkParams),held=carry({...walkParams,prop,offset,load}),rig=actor.rig;
    const beginning=held.at(lift),ending=held.at(arrive);
    const sides=[[0,'right',-1],[1,'left',1]];
    for(const [surface,pos,endpoint] of [[supports?.from,from,beginning],[supports?.to,to,ending]]){
      if(!Array.isArray(pos)||pos.length!==2||!pos.every(Number.isFinite)||!surface||!Array.isArray(surface.span)||surface.span.length!==2||!surface.span.every(Number.isFinite)||!Number.isFinite(surface.supportY)||
        Math.abs(pos[1]+prop.height/2-surface.supportY)>.01||pos[0]-prop.width/2<surface.span[0]||pos[0]+prop.width/2>surface.span[1]||endpoint.position[1]>=pos[1])
        fail('relocation requires reachable raised carry position and supported endpoints');
      if(!Object.values(endpoint.feet).every(foot=>foot.planted&&Math.abs(foot.sole[1]-gaitParams.origin[1])<.01))fail('relocation needs stationary double support at joins');
    }
    const at=t=>{
      if(!Number.isFinite(t))fail('invalid relocation time');
      let s;
      if(t>=lift&&t<=arrive)s=held.at(t);
      else {
        const before=t<lift,base=gait.at(before?lift:arrive),endpoint=before?beginning:ending;
        const pos=before?(t<=grasp?from.slice():C.state(t,grasp,lift,from,beginning.position)):(t<=place?C.state(t,arrive,place,ending.position,to):to.slice());
        const weight=before?C.phase(t,start,grasp):1-C.phase(t,place,end);
        let pose=base.pose;const contacts=[];
        for(const [i,side,sign] of sides){
          const g=prop.grips[i],target=[pos[0]+g[0],pos[1]+g[1]];
          const hand=rig.contact(pose,{side,limb:'arm',target,angle:(prop.gripAngle??0)*sign,bend:sign,weight});
          if(!hand.reachable||hand.error>.01)fail('unreachable relocation grip at '+t);
          pose=hand.pose;contacts.push({side,target,actual:hand.endpoint,error:hand.targetError});
        }
        s={...base,speed:0,pose,position:pos,contacts,attached:t>=grasp&&t<=place,
           expression:{...endpoint.expression,grip:weight,effort:endpoint.expression.effort*weight}};
      }
      for(const surface of [supports.from,supports.to]){
        const overlap=s.position[0]+prop.width/2>surface.span[0]+.01&&s.position[0]-prop.width/2<surface.span[1]-.01;
        if(overlap&&s.position[1]+prop.height/2>surface.supportY+.01)fail('relocation penetrates support plane at '+t);
      }
      return s;
    };
    return {at,events:[{at:grasp,kind:'grasp'},...held.events,{at:place,kind:'set-down'}],draw:t=>{
      const s=at(t);return actor.body(s.pose,s.expression)+prop.draw(s.position)+actor.hands(s.pose,s.expression);
    }};
  };
  // One-hand reach, hold and return. Preserve the authored standing or seated
  // base pose, including feet and support; change only the selected arm.
  const reach=({actor,basePose,side,target,angle,bend=side==='left'?1:-1,times}={})=>{
    actorContract(actor);
    const {start,contact,release,end}=times??{};
    if(!basePose||typeof basePose!=='object'||Array.isArray(basePose)||!['left','right'].includes(side)||!Array.isArray(target)||target.length!==2||!target.every(Number.isFinite)||!Number.isFinite(angle)||![1,-1].includes(bend)||![start,contact,release,end].every(Number.isFinite)||!(start<contact&&contact<release&&release<end))fail('invalid reach staging or phases');
    const at=t=>{
      if(!Number.isFinite(t))fail('invalid reach time');
      const weight=t<contact?C.phase(t,start,contact):t<=release?1:1-C.phase(t,release,end);
      const hand=actor.rig.contact(basePose,{side,limb:'arm',target,angle,bend,weight});
      if(!hand.reachable||hand.error>.01)fail('unreachable reach contact at '+t);
      return {pose:hand.pose,position:hand.endpoint,targetError:hand.targetError,weight,expression:{grip:0,effort:weight*.2}};
    };
    return {at,events:[{at:contact,kind:'touch'}],draw:t=>{const s=at(t);return actor.draw(s.pose,s.expression)}};
  };

  // Front-view seated pose on a real authored support plane. The knees are
  // spread in this projected view; no unsupported profile/foreshortening claims.
  const seated=({actor,x,seatY,ground,seatWidth,stance=1.7}={})=>{
    actorContract(actor);
    if(!actor?.rig||![x,seatY,ground,seatWidth].every(Number.isFinite)||seatWidth<=0||ground<=seatY)fail('invalid seat support');
    const rig=actor.rig,d=rig.dimensions,hip=d.hip*1.4;
    if(!Number.isFinite(stance)||stance<.8||stance>2.2)fail('invalid seated stance');
    if(seatWidth<hip*2||ground-seatY<d.shin*.65||ground-seatY>(d.thigh+d.shin)*.92)fail('seat outside supported geometry');
    let pose={pelvis:{offset:[x,seatY-17]},'left-upper-arm':{angle:-12},'right-upper-arm':{angle:12},'left-forearm':{angle:48},'right-forearm':{angle:-48}};
    for(const [side,s] of [['right',-1],['left',1]]){
      const foot=rig.contact(pose,{side,limb:'leg',target:[x+s*d.hip*stance,ground],angle:0,bend:s});
      if(!foot.reachable||foot.targetError>.01)fail('seated feet unreachable');
      pose=foot.pose;
    }
    return {pose,support:{x,seatY,ground,seatWidth}};
  };
  // Lower to an authored seat or rise from it, keeping both feet on the
  // exact same support targets. The endpoint is the existing seated pose.
  const seatTransition=({actor,seat,direction='sit',times}={})=>{
    actorContract(actor);
    const {start,change,end}=times??{};
    if(!['sit','stand'].includes(direction)||![start,change,end].every(Number.isFinite)||!(start<change&&change<end)||!seat?.pose||!seat?.support)fail('invalid seated transition');
    const rig=actor.rig,d=rig.dimensions,base=seat.pose,support=seat.support,root=rig.evaluate(base).anchor('pelvis','centre');
    const targets=['right','left'].map(side=>({side,sign:side==='right'?-1:1,point:rig.evaluate(base).anchor(side+'-foot','sole')}));
    if(![support.x,support.seatY,support.ground,support.seatWidth].every(Number.isFinite)||root[0]!==support.x||targets.some(x=>Math.abs(x.point[1]-support.ground)>.01))fail('seat and feet must match authored support');
    const leg=d.thigh+d.shin,standY=support.ground-d.ankle-leg*.95;
    if(root[1]<=standY||root[1]-standY>leg*.7)fail('seat height outside supported transition');
    const at=t=>{
      if(!Number.isFinite(t))fail('invalid seat transition time');
      const q=direction==='sit'?C.phase(t,start,change):1-C.phase(t,change,end);
      const transient=Math.sin(Math.PI*q);
      let pose={...base,pelvis:{offset:[root[0],standY+(root[1]-standY)*q]},torso:{angle:(base.torso?.angle??0)*q+12*transient}};
      for(const {side,sign,point} of targets){
        const foot=rig.contact(pose,{side,limb:'leg',target:point,angle:0,bend:sign});
        if(!foot.reachable||foot.targetError>.01)fail('unreachable seat transition foot');
        pose=foot.pose;
        for(const [joint,rest] of [['upper-arm',-sign*6],['forearm',sign*12]]){
          const id=side+'-'+joint;
          pose[id]={angle:rest*(1-q)+(base[id]?.angle??0)*q-sign*8*transient};
        }
      }
      return {pose,position:[support.x,support.seatY],seated:q===1,progress:q,root:pose.pelvis.offset,expression:{gaze:0,grip:0,effort:.1+.25*transient}};
    };
    return {at,events:[{at:change,kind:direction==='sit'?'seat-contact':'seat-release'}],draw:t=>{const s=at(t);return actor.draw(s.pose,s.expression)}};
  };
  // Two to six separately generated identities retain their seats during authored
  // turns. Only actual timed phoneme curves may drive mouth animation.
  const conversation=({people,turns,start,end}={})=>{
    if(!Array.isArray(people)||people.length<2||people.length>6||!Array.isArray(turns)||!turns.length||
      ![start,end].every(Number.isFinite)||start<0||end<=start)fail('invalid conversation');
    const ids=new Set(people.map(p=>p.id));
    if(ids.size!==people.length||people.some(p=>typeof p.id!=='string'||!p.id||!p.actor?.rig||!p.seat?.pose||!p.seat?.support||
      (p.speech!==undefined&&typeof p.speech.at!=='function')||(p.vocalActivity!==undefined&&typeof p.vocalActivity!=='function')))fail('invalid conversation cast');
    if(new Set(people.map(p=>p.seat.support.x)).size!==people.length)fail('conversation seats must have distinct horizontal positions');
    const byId=new Map(people.map(p=>[p.id,p]));
    let prev=start;
    for(const w of turns){
      if(!ids.has(w.speaker)||(people.length>2&&(!ids.has(w.addressee)||w.addressee===w.speaker))||(w.addressee!==undefined&&(!ids.has(w.addressee)||w.addressee===w.speaker))||![w.start,w.end].every(Number.isFinite)||w.start<prev||w.end<=w.start||w.end>end)fail('invalid conversation turn');
      prev=w.end;
    }
    const at=t=>{
      if(!Number.isFinite(t))fail('invalid conversation time');
      const turn=turns.find(w=>t>=w.start&&t<w.end),latest=[...turns].reverse().find(w=>w.start<=t)??turns[0];
      const look=(p,w)=>{const other=p.id===w.speaker?(byId.get(w.addressee)??people.find(q=>q.id!==p.id)):byId.get(w.speaker);return Math.sign(other.seat.support.x-p.seat.support.x)*.8;};
      return people.map((p,i)=>{
        const active=turn?.speaker===p.id,target=look(p,latest),index=turns.indexOf(latest),previous=index>0?look(p,turns[index-1]):target;
        const gaze=previous+(target-previous)*C.phase(t,latest.start,latest.start+Math.min(.25,(latest.end-latest.start)*.25));
        const u=active?(t-turn.start)/(turn.end-turn.start):0,gesture=active?Math.sin(Math.PI*u)**2:0;
        const pose={...p.seat.pose,head:{angle:gaze*(3+2*gesture)},torso:{angle:gaze*2*gesture}};
        // One modest explanatory gesture directed toward the listener.
        const side=target>0?'left':'right',sign=target>0?1:-1;
        pose[side+'-upper-arm']={angle:-sign*(12+26*gesture)};
        pose[side+'-forearm']={angle:sign*(48+12*gesture)};
        const speech=active&&p.speech?p.speech.at(t):{};
        const jaw=active&&!p.speech&&p.vocalActivity?p.vocalActivity(t):0;
        if(!Number.isFinite(jaw)||jaw<0||jaw>1)fail('invalid measured vocal activity');
        const expression={gaze,effort:active?.15:0,grip:0,mouthOpen:speech.mouthOpen??jaw,mouthRound:speech.mouthRound??0,mouthWide:speech.mouthWide??0};
        return {id:p.id,active,pose,expression,lipSync:active&&p.speech?'timed-approximate':active&&p.vocalActivity?'audio-envelope-only':'not-animated'};
      });
    };
    return {at,events:[],draw:t=>at(t).map((s,i)=>people[i].actor.draw(s.pose,s.expression)).join('')};
  };
  // Executable checks over generated state, not authored review notes.
  // These do not prove visibility, occlusion, semantic alignment or aesthetics.
  const measureAction=(verb,action,params,times)=>{
    const boundaries=Object.values(times),start=boundaries[0],end=boundaries.at(-1);
    const n=Math.ceil((end-start)*12);
    if(!Number.isFinite(n)||n<1||n>3600)fail('action measurement exceeds 300 second bound');
    const samples=[...new Set([...boundaries,...Array.from({length:n+1},(_,i)=>start+(end-start)*i/n),
      ...(verb==='conversation'?params.turns.flatMap(w=>[w.start,(w.start+w.end)/2,w.end]):[])])].sort((a,b)=>a-b);
    const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
    const report={verb,start,end,samples:samples.length,status:'passed',scope:'generated-state-only',metrics:{}};
    const m=report.metrics,initial=action.at(start),final=action.at(end);
    if(verb==='transfer'){
      m.displacement=dist(initial.position,final.position);m.maxGripError=0;m.attachedSamples=0;m.liftHeight=0;m.minElbowDropRatio=1;
      for(const t of samples){
        const s=action.at(t);
        m.liftHeight=Math.max(m.liftHeight,initial.position[1]-s.position[1]);
        if(s.attached){m.attachedSamples++;for(const c of s.contacts)m.maxGripError=Math.max(m.maxGripError,c.error);
          const k=params.actor.rig.evaluate(s.pose),length=params.actor.rig.dimensions.upperArm;
          for(const side of ['left','right'])m.minElbowDropRatio=Math.min(m.minElbowDropRatio,(k.anchor(side+'-upper-arm','elbow')[1]-k.point(side+'-upper-arm',[0,0])[1])/length);
        }
      }
      if(m.displacement<=.01||m.liftHeight<=.01||!m.attachedSamples||m.maxGripError>.01||
        dist(initial.position,params.from)>.01||dist(final.position,params.to)>.01)fail('transfer state measurement failed');
    }else if(verb==='walk'||verb==='carry'){
      m.displacement=final.root[0]-initial.root[0];m.maxPlantedDrift=0;m.maxGroundError=0;m.contactEvents=action.events.length;
      if(verb==='carry'){m.maxGripError=0;m.propDisplacement=final.position[0]-initial.position[0];}
      let prev=null;
      for(const t of samples){
        const s=action.at(t);
        if(verb==='carry')for(const c of s.contacts)m.maxGripError=Math.max(m.maxGripError,c.error);
        for(const side of ['left','right']){
          const foot=s.feet[side];
          if(!foot.reachable)fail('walk measurement unreachable foot');
          if(foot.planted){
            m.maxGroundError=Math.max(m.maxGroundError,Math.abs(foot.sole[1]-params.origin[1]));
            if(prev?.feet[side].planted && t-prev.t<.10)m.maxPlantedDrift=Math.max(m.maxPlantedDrift,dist(foot.sole,prev.feet[side].sole));
          }
        }
        prev={...s,t};
      }
      if(Math.abs(m.displacement-params.distance)>.01||Math.abs(final.speed)>.01||m.maxGroundError>.01||m.maxPlantedDrift>.01)
        fail('walk state measurement failed');
      if(verb==='carry'&&(m.maxGripError>.01||Math.abs(m.propDisplacement-params.distance)>.01))fail('carry state measurement failed');
    }else if(verb==='relocate'){
      m.displacement=final.root[0]-initial.root[0];m.maxGripError=0;m.maxGroundError=0;m.maxPlantedDrift=0;m.liftHeight=0;
      let prev=null;
      for(const t of samples){
        const s=action.at(t);
        m.liftHeight=Math.max(m.liftHeight,Math.min(params.from[1],params.to[1])-s.position[1]);
        if(s.attached)for(const c of s.contacts)m.maxGripError=Math.max(m.maxGripError,c.error);
        for(const side of ['left','right']){
          const foot=s.feet[side];
          if(!foot.reachable)fail('unreachable relocation foot');
          if(foot.planted){
            m.maxGroundError=Math.max(m.maxGroundError,Math.abs(foot.sole[1]-params.origin[1]));
            if(prev?.feet[side].planted&&t-prev.t<.10)m.maxPlantedDrift=Math.max(m.maxPlantedDrift,dist(foot.sole,prev.feet[side].sole));
          }
        }
        prev={...s,t};
      }
      if(dist(initial.position,params.from)>.01||dist(final.position,params.to)>.01||Math.abs(m.displacement-params.distance)>.01||m.maxGripError>.01||m.maxGroundError>.01||m.maxPlantedDrift>.01||m.liftHeight<=0)fail('relocation state measurement failed');
    }else if(verb==='reach'){
      m.travel=0;m.maxContactError=0;m.maxFootDrift=0;
      const rig=params.actor.rig,base=rig.evaluate(params.basePose);
      for(const t of samples){
        const s=action.at(t),k=rig.evaluate(s.pose);
        m.travel=Math.max(m.travel,dist(initial.position,s.position));
        if(s.weight===1)m.maxContactError=Math.max(m.maxContactError,s.targetError);
        for(const side of ['left','right'])m.maxFootDrift=Math.max(m.maxFootDrift,dist(base.anchor(side+'-foot','sole'),k.anchor(side+'-foot','sole')));
      }
      if(m.travel<=.01||m.maxContactError>.01||m.maxFootDrift>.01||dist(initial.position,final.position)>.01)fail('reach state measurement failed');
    }else if(verb==='seat-transition'){
      m.heightChange=Math.abs(final.root[1]-initial.root[1]);m.maxFootDrift=0;
      const rig=params.actor.rig,base=rig.evaluate(params.seat.pose);
      for(const t of samples){
        const k=rig.evaluate(action.at(t).pose);
        for(const side of ['left','right'])m.maxFootDrift=Math.max(m.maxFootDrift,dist(base.anchor(side+'-foot','sole'),k.anchor(side+'-foot','sole')));
      }
      const seatedAtEnd=(params.direction??'sit')==='sit';
      if(m.heightChange<=.01||m.maxFootDrift>.01||initial.seated===final.seated||final.seated!==seatedAtEnd)fail('seat transition state measurement failed');
    }else if(verb==='conversation'){
      m.cast=params.people.length;m.turns=params.turns.length;m.maxFootError=0;m.gesturingTurns=0;m.timedSpeakerSamples=0;m.audioEnvelopeSamples=0;
      for(const t of samples){
        const states=action.at(t);
        if(states.filter(s=>s.active).length>1)fail('overlapping speaker state');
        for(const [i,s] of states.entries()){
          if(!s.active&&s.expression.mouthOpen!==0)fail('inactive speaker mouth movement');
          if(s.lipSync==='timed-approximate')m.timedSpeakerSamples++;
          if(s.lipSync==='audio-envelope-only')m.audioEnvelopeSamples++;
          const p=params.people[i],k=p.actor.rig.evaluate(s.pose);
          for(const side of ['left','right'])m.maxFootError=Math.max(m.maxFootError,Math.abs(k.anchor(side+'-foot','sole')[1]-p.seat.support.ground));
        }
      }
      for(const w of params.turns){
        const a=action.at(w.start).find(s=>s.id===w.speaker),b=action.at((w.start+w.end)/2).find(s=>s.id===w.speaker);
        const delta=Math.max(...['left-upper-arm','right-upper-arm'].map(k=>Math.abs(a.pose[k].angle-b.pose[k].angle)));
        if(delta>.01)m.gesturingTurns++;
      }
      if(m.maxFootError>.01||m.gesturingTurns!==m.turns)fail('conversation state measurement failed');
    }else fail('unknown action measurement');
    return report;
  };
  // Small explicit dispatcher: resolved cue IDs, never invented speech times.
  // One action per invocation. Multi-action composition is not yet a scene graph.
  const compileAction=(ctx,spec)=>{
    if(!ctx||typeof ctx.cue!=='function'||typeof ctx.shot!=='function'||!spec||
       typeof spec.shot!=='string'||!spec.anchors||!spec.params)fail('action needs resolved shot and cue IDs');
    const shot=ctx.shot(spec.shot), keys={transfer:['reach','grasp','lift','travel','place','release'],walk:['start','end'],carry:['start','end'],relocate:['start','grasp','lift','arrive','place','end'],'seat-transition':['start','change','end'],conversation:['start','end'],reach:['start','contact','release','end']}[spec.verb];
    if(!keys||!shot||!Number.isFinite(shot.start)||!Number.isFinite(shot.end))fail('unsupported action or shot');
    if(Object.keys(spec.anchors).length!==keys.length)fail('action anchor count mismatch');
    const times={};
    for(const k of keys){
      const id=spec.anchors[k];
      if(typeof id!=='string'||!id)fail('action anchor must be a resolved cue ID');
      if(ctx.plan?.cues&&ctx.plan.cues[id]?.shot!==spec.shot)fail('action cue belongs to another shot');
      const v=ctx.cue(id);
      if(!Number.isFinite(v)||v<shot.start||v>shot.end)fail('action anchor outside shot');
      times[k]=v;
    }
    if(keys.some((k,i)=>i&&times[k]<=times[keys[i-1]]))fail('action anchors must be increasing');
    return perform(ctx,{...spec,times});
  };
  // Direct resolved-time path: beat compiler supplies measured/derived phase provenance.
  const perform=(ctx,spec)=>{
    const shot=ctx.shot(spec.shot), keys={transfer:['reach','grasp','lift','travel','place','release'],walk:['start','end'],carry:['start','end'],relocate:['start','grasp','lift','arrive','place','end'],'seat-transition':['start','change','end'],conversation:['start','end'],reach:['start','contact','release','end']}[spec.verb],times=spec.times;
    if(!keys||!times||!spec.params||keys.some((k,i)=>!Number.isFinite(times[k])||times[k]<shot.start-1e-9||times[k]>shot.end+1e-9||(i&&times[k]<=times[keys[i-1]])))fail('invalid resolved action times');
    const {params}=spec;
    const action=spec.verb==='transfer'?transfer({...params,times}):spec.verb==='walk'?walk({...params,...times}):spec.verb==='carry'?carry({...params,...times}):spec.verb==='relocate'?relocate({...params,times}):spec.verb==='seat-transition'?seatTransition({...params,times}):spec.verb==='reach'?reach({...params,times}):conversation({...params,...times});
    const measurement=measureAction(spec.verb,action,params,times);
    const events=action.events.map(e=>({...e}));
    if(events.some(e=>!Number.isFinite(e.at)||e.at<measurement.start||e.at>measurement.end))fail('contact event outside action window');
    ctx.recordConstructionAction?.({...measurement,shot:spec.shot,anchors:{...spec.anchors},...(Number.isInteger(spec.phraseIndex)?{phraseIndex:spec.phraseIndex}:{}),events});
    return {...action,measurement};
  };
  // A measured PCM-derived amplitude envelope, not a phoneme/viseme track.
  const vocalEnvelope=({sampleRate,hop,startSample,endSample,values}={})=>{
    if(!Number.isInteger(sampleRate)||sampleRate<8000||sampleRate>192000||!Number.isInteger(hop)||hop<1||
      hop/sampleRate<.01||hop/sampleRate>.05||!Number.isInteger(startSample)||!Number.isInteger(endSample)||startSample<0||
      endSample<=startSample||!Array.isArray(values)||values.length!==Math.ceil((endSample-startSample)/hop)||
      values.length>15000||values.some(v=>!Number.isFinite(v)||v<0||v>1))fail('invalid vocal envelope');
    const v=values.slice();
    return t=>{
      if(!Number.isFinite(t))fail('invalid vocal time');
      const n=t*sampleRate-startSample;
      if(n<0||n>=endSample-startSample)return 0;
      const x=n/hop-.5,i=Math.floor(x),u=x-i;
      return (v[i]??0)*(1-u)+(v[i+1]??0)*u;
    };
  };
  globalThis.paperConstruction={version:2,vocalEnvelope,transfer,walk,carry,relocate,reach,seated,seatTransition,conversation,compileAction,perform};
})();
