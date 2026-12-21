// Shared motion primitives (P022.2). Browser script, evaluated before a shot engine; optional and additive.
//
// 1. Extra easing curves, merged into each engine's curve table. Existing curve names (linear, out, in, smooth) are
//    unchanged, so legacy topics render identically. Every curve maps 0 → 0 and 1 → 1 exactly, so keys still land on
//    their values (speech-cue timing and data values are preserved at key times).
//      inOut      cubic ease-in-out (natural acceleration and braking)
//      outQuart   fast start, long soft landing (launches, camera arrivals)
//      anticipate dips backwards (about 10%) before moving (wind-up)
//      overshoot  passes the target (about 10%) and returns (lively arrivals; never for data marks)
//      settle     damped spring: overshoots, then rings down to rest (follow-through, impacts)
//      hold       stays at the previous value until the key time (stepped or held poses)
// 2. Key builders for the engines' track format [t, [x, y, rot, scale, opacity], curve] (or any value arrays):
//      arrive(t, from, to, dur, {anticipate, curve})  optional wind-up, then a move into place
//      follow(keys, {lag, curve})     secondary motion: the same keys delayed by `lag`, landing with `curve`
//      stepped(keys, fps)             holds poses between samples at `fps` (cut-paper "on twos" feel); same end values
//      stagger(items, start, gap, fn) coordinated sequence: calls fn(item, t, i) at start + i*gap; returns the times
//      jitter(seed, i, amp)           deterministic small offset (hand-placed paper); pure function of its inputs
//      sample(keys, t)                the value of a key list at t (for composing builders)
// Deterministic: everything is a pure function of its arguments; no clocks or random state.
(() => {
  const clamp = v => Math.max(0, Math.min(1, v));
  const S1 = 1.70158, S2 = S1 * 1.525;
  const ease = {
    inOut: p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2,
    outQuart: p => 1 - (1 - p) ** 4,
    anticipate: p => (S1 + 1) * p ** 3 - S1 * p ** 2,
    overshoot: p => 1 + (S1 + 1) * (p - 1) ** 3 + S1 * (p - 1) ** 2,
    settle: p => p >= 1 ? 1 : 1 - Math.exp(-6.5 * p) * Math.cos(2.6 * Math.PI * p) * (1 - p),
    hold: p => p >= 1 ? 1 : 0,
  };
  const base = {linear: p => p, out: p => 1 - (1 - p) ** 3, in: p => p ** 3, smooth: p => p * p * (3 - 2 * p)};
  const curve = name => ease[name] ?? base[name] ?? (() => { throw new Error('vcMotion: unknown curve ' + name); })();
  const sample = (keys, t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
      const [a, va] = keys[i - 1], [b, vb, c = 'smooth'] = keys[i];
      const p = curve(c)(clamp((t - a) / (b - a)));
      return va.map((x, k) => x + (vb[k] - x) * p);
    }
    return keys.at(-1)[1];
  };
  const r3 = v => Math.round(v * 1e6) / 1e6;
  // Wind-up then move. `anticipate` is the fraction of the move taken backwards first (0 = none) over `windup` seconds.
  const arrive = (t, from, to, dur, {anticipate = 0, windup = .18, curve: c = 'settle'} = {}) => {
    if (!anticipate) return [[t, from, 'smooth'], [t + dur, to, c]];
    const back = from.map((x, k) => x - (to[k] - x) * anticipate);
    return [[t, from, 'smooth'], [t + windup, back, 'inOut'], [t + windup + dur, to, c]];
  };
  const follow = (keys, {lag = .08, curve: c} = {}) => keys.map(([t, v, k], i) => [r3(t + lag), v, i && c ? c : k]);
  // Stepped timing: one held pose per 1/fps between the first and last key; the last key is kept exactly.
  const stepped = (keys, fps = 12) => {
    const t0 = keys[0][0], t1 = keys.at(-1)[0], dt = 1 / fps, out = [[t0, keys[0][1], 'smooth']];
    for (let t = t0 + dt; t < t1 - 1e-9; t += dt) out.push([r3(t), sample(keys, t), 'hold']);
    out.push([t1, keys.at(-1)[1], 'hold']);
    return out;
  };
  const stagger = (items, start, gap, fn) => items.map((it, i) => { const t = r3(start + i * gap); fn?.(it, t, i); return t; });
  const jitter = (seed, i, amp = 1) => { const x = Math.sin((seed * 31 + i) * 127.1 + 311.7) * 43758.5453; return (x - Math.floor(x) - .5) * 2 * amp; };
  globalThis.vcMotion = {ease, sample, arrive, follow, stepped, stagger, jitter, version: 1};
})();

// Speech-led choreography: generic numerical state, not artwork or a physics engine.
// All inputs are absolute seconds from measured speech; seeks are stateless.
(() => {
  const bad = s => { throw new Error('vcChoreography: '+s); };
  const finite = x => typeof x === 'number' && Number.isFinite(x);
  const vec = v => Array.isArray(v) && v.length>0 && v.every(finite);
  const mix = (a,b,u) => a+(b-a)*u;
  const point = v => vec(v)&&v.length===2;
  const phase = (t,start,end,easing='smooth') => {
    if (![t,start,end].every(finite)||end<=start) bad('invalid time window');
    const u=Math.max(0,Math.min(1,(t-start)/(end-start)));
    if(easing==='linear')return u;
    if(easing==='smooth')return u*u*(3-2*u);
    bad('use linear or smooth for bounded state');
  };
  // Independent numeric channels from common phase: no oscillating dependent parts.
  const state = (t,start,end,from,to,easing='smooth') => {
    if(!vec(from)||!vec(to)||from.length!==to.length)bad('invalid state vectors');
    const u=phase(t,start,end,easing);
    return from.map((v,i)=>mix(v,to[i],u));
  };
  // Stable identity and cumulative inventory/accounting; event times must be ordered.
  const ledger = (initial,events,t) => {
    if(!finite(initial)||!finite(t)||!Array.isArray(events)||events.length>1024)bad('invalid ledger');
    let value=initial,last=-Infinity;const applied=[];
    for(const e of events){
      if(!finite(e?.at)||!finite(e?.delta)||e.at<last)bad('invalid ledger event');
      last=e.at;
      if(t>=e.at){value+=e.delta;applied.push(e.id??applied.length);}
    }
    return {value,applied};
  };
  // Route distance, not independent x/y interpolation across corners.
  const route = points => {
    if(!Array.isArray(points)||points.length<2||points.length>256||!points.every(point))bad('invalid route');
    const p=points.map(v=>v.slice()),lengths=[0];
    for(let i=1;i<p.length;i++){
      const d=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
      if(d<=0)bad('duplicate adjacent route points');
      lengths.push(lengths[i-1]+d);
    }
    const length=lengths.at(-1);
    return {length,at(u){
      if(!finite(u))bad('invalid route progress');
      const d=Math.max(0,Math.min(1,u))*length;
      let i=1;while(i<p.length-1&&d>=lengths[i])i++;
      const q=(d-lengths[i-1])/(lengths[i]-lengths[i-1]),a=p[i-1],b=p[i];
      return {x:mix(a[0],b[0],q),y:mix(a[1],b[1],q),angle:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI};
    }};
  };
  // Two rigid limb links; infeasible contact is explicit, never silently stretched.
  const joint = (root,target,upper,lower,bend=1) => {
    if(!point(root)||!point(target)||!finite(upper)||!finite(lower)||upper<=0||lower<=0||![1,-1].includes(bend))bad('invalid limb');
    const dx=target[0]-root[0],dy=target[1]-root[1],d=Math.hypot(dx,dy);
    if(d<1e-9||d>upper+lower+1e-8||d<Math.abs(upper-lower)-1e-8)return {reachable:false};
    const a=(upper*upper-lower*lower+d*d)/(2*d),h=Math.sqrt(Math.max(0,upper*upper-a*a))*bend;
    return {reachable:true,joint:[root[0]+a*dx/d-h*dy/d,root[1]+a*dy/d+h*dx/d],end:target.slice()};
  };
  // Compile a shared state function into existing [seconds,vector,curve] tracks.
  // Linear interpolation between actual samples; explicit boundary keys preserve events.
  const tracks = (start,end,at,{fps=15,boundaries=[]}={}) => {
    if(!finite(start)||!finite(end)||end<=start||typeof at!=='function'||!finite(fps)||fps<1||fps>30||
       (end-start)*fps>18000||!Array.isArray(boundaries)||boundaries.length>1024||
       !boundaries.every(t=>finite(t)&&t>=start&&t<=end))bad('invalid track sampling');
    const times=[start,end,...boundaries];
    for(let i=1;i<(end-start)*fps;i++)times.push(start+i/fps);
    times.sort((a,b)=>a-b);
    const keys=[];let size;
    for(const t of times){
      if(keys.length&&t===keys.at(-1)[0])continue;
      const v=at(t);
      if(!vec(v)||(size!==undefined&&size!==v.length))bad('invalid sampled vector');
      size=v.length;keys.push([t,v.slice(),'linear']);
    }
    return keys;
  };
  // Level ground, side view, positive Y down. Drive all limbs from the
  // same distance in world units, including when the actor eases or stops.
  const stride = (distance,{length,lift,offset=0,stance=.6,origin=0,ground=0,direction=1}={}) => {
    if(![distance,length,lift,offset,stance,origin,ground].every(finite)||
       length<=0||lift<0||stance<=0||stance>=1||![1,-1].includes(direction))
      bad('invalid stride');
    const cycle=distance/length+offset, step=Math.floor(cycle), u=cycle-step;
    const planted=u<stance, swing=planted?0:(u-stance)/(1-stance);
    const travel=swing*swing*(3-2*swing);
    const x=origin+direction*length*(step-offset+stance/2+travel);
    const y=ground-lift*16*swing*swing*(1-swing)*(1-swing);
    return {planted,phase:u,world:[x,y],local:[x-origin-direction*distance,y-ground]};
  };
  // Level side view. Each girdle rises over the supporting foot at mid-stance.
  const quadruped = (distance,{length,lift,span,fore,hind,rise=0,lead=.25,
      stance=.6,origin=0,ground=0,direction=1}={}) => {
    if(![span,rise,lead,origin,ground,stance].every(finite)||span<=0||rise<0||
       lead<=0||lead>=.5||stance<.5||stance>=1)bad('invalid walk');
    const legs=[];
    for(const front of [false,true]){
      const {height,upper,lower,pastern=0,angle=0}=(front?fore:hind)||{};
      if(!finite(pastern)||pastern<0||!finite(angle)||Math.abs(angle)>=Math.PI/2)
        bad('invalid distal limb');
      if(!finite(height)||height<=rise)bad('invalid walk height');
      const anchor=origin+direction*(front?1:-1)*span/2;
      const offset=front?0:lead;
      for(const far of [false,true]){
        const foot=stride(distance,{length,lift,offset:offset+(far ? .5 : 0),stance,
          origin:anchor,ground,direction});
        const wave=Math.cos(4*Math.PI*(foot.phase-stance/2));
        const root=[anchor+direction*distance,ground-height-rise*wave];
        // Optional third link from wrist/hock to contact. Angle from vertical, positive forward.
        const tilt=angle*Math.cos(Math.PI*foot.phase)**2;
        const ankle=[foot.world[0]-direction*pastern*Math.sin(tilt),foot.world[1]-pastern*Math.cos(tilt)];
        const pose=joint(root,ankle,upper,lower,front?direction:-direction);
        legs.push({front,far,root,foot,...pose,ankle,...(pose.reachable?{end:foot.world.slice()}:{})});
      }
    }
    return {legs,hip:legs[0].root,shoulder:legs[2].root,reachable:legs.every(l=>l.reachable)};
  };
  // Side-view contact patch. Cast is signed horizontal displacement per unit of height.
  const contactShadow = (position,{ground=0,cast=0,falloff}={}) => {
    if(!point(position)||![ground,cast,falloff].every(finite)||falloff<=0||
       position[1]>ground)bad('invalid shadow');
    const height=ground-position[1];
    return {center:[position[0]+height*cast,ground],opacity:1/(1+height/falloff)**2};
  };
  // Parallel planes. The subject is at depth 1; nearer planes move faster.
  const layerView = (pan,{depth=1,haze=0,light=[0,-1]}={}) => {
    if(!point(pan)||!finite(depth)||depth<=0||!finite(haze)||haze<0||
       !point(light)||light[1]>=0)bad('invalid layer');
    return {offset:pan.map(v=>-v/depth),contrast:Math.exp(-haze*Math.max(0,depth-1)),
      cast:light[0]/light[1]};
  };
  // Fit all named evidence into a safe rectangle, optionally giving the subject lead room.
  // Bounds are [left,top,right,bottom]. Apply the returned scale, then screen translation.
  const frameView = (bounds,safe,{bias=[.5,.5],maxScale=1}={}) => {
    const rect=v=>vec(v)&&v.length===4&&v[2]>v[0]&&v[3]>v[1];
    if(!Array.isArray(bounds)||!bounds.length||!bounds.every(rect)||!rect(safe)||
       !point(bias)||bias.some(v=>v<0||v>1)||!finite(maxScale)||maxScale<=0)bad('invalid framing');
    const low=[0,1].map(i=>Math.min(...bounds.map(b=>b[i])));
    const size=low.map((v,i)=>Math.max(...bounds.map(b=>b[i+2]))-v);
    const room=low.map((_,i)=>safe[i+2]-safe[i]);
    const scale=Math.min(maxScale,...size.map((v,i)=>room[i]/v));
    return {scale,offset:low.map((v,i)=>safe[i]+bias[i]*(room[i]-scale*size[i])-scale*v)};
  };
  globalThis.vcChoreography={version:1,phase,state,ledger,route,joint,tracks,stride,quadruped,contactShadow,layerView,frameView};
})();
