// V4 construction prototype. Parameterized original geometry, not finished artwork.
// Uses the existing Paper rig; no new dependencies or mutable frame history.
(() => {
  const A=globalThis.paperKit.art,C=globalThis.vcChoreography;
  const fail=m=>{throw Error('paperConstruction: '+m)};
  const f=x=>Number(x.toFixed(3)), pt=p=>p.map(f).join(' ');
  const color=x=>{if(typeof x!=='string'||!/^#[0-9a-f]{6}$/i.test(x))fail('expected hex paint');return x};
  const positive=x=>{if(!Number.isFinite(x)||x<=0)fail('expected positive dimension');return x};
  const path=(d,fill,stroke='none',sw=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linejoin="round" stroke-linecap="round"/>';
  const ellipse=(x,y,rx,ry,fill)=>'<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(rx)+'" ry="'+f(ry)+'" fill="'+fill+'"/>';
  const rect=(x,y,w,h,fill,rx=0)=>'<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" rx="'+f(rx)+'" fill="'+fill+'"/>';
  const line=(a,b,stroke,sw=1)=>path('M'+pt(a)+'L'+pt(b),'none',stroke,sw);
  const outline='#39434a';
  // Front/near-front illustrative adults only. Identity, anatomy and clothes
  // are authored through parameters; all paths are generated for this actor.
  const person=({height=360,build=1,face=1,skin,hair,shirt,trousers,shoes,hairstyle='short',proportions={},yaw=0,view='front',facing=1,refined=false}={})=>{
    positive(height);if(!(build>=.75&&build<=1.35&&face>=.8&&face<=1.2))fail('build or face outside supported range');
    [skin,hair,shirt,trousers,shoes].forEach(color);
    if(!['short','swept','cropped'].includes(hairstyle))fail('unsupported hair');
    // Fixed oblique projection. Joint contact remains in the projected plane.
    if(!Number.isFinite(yaw)||Math.abs(yaw)>45)fail('yaw must be -45..45 degrees');
    if(!['front','profile'].includes(view)||![-1,1].includes(facing)||typeof refined!=='boolean'||view==='profile'&&yaw!==0)fail('invalid character view');
    const profile=view==='profile';
    if(profile)yaw=90*facing;
    const turn=Math.sin(yaw*Math.PI/180),breadth=profile?.22:Math.cos(yaw*Math.PI/180),near=turn>=0?'right':'left';
    const original={shoulder:.13*build,hip:.075*build,...proportions};
    const rig=A.characterRig({height,proportions:{...original,shoulder:original.shoulder*breadth,hip:original.hip*breadth}}),d=rig.dimensions;
    const parts={},w=profile?height*original.shoulder*.63:d.shoulder*1.12,h=d.torso,hip=profile?height*original.hip*.82:d.hip*1.4,head=d.head,r=head*.35*face;
    const shade=A.mix(skin,'#4a3026',.25),clothShade=A.mix(shirt,'#283740',.21),pantsShade=A.mix(trousers,'#19232e',.25);
    const taper=(l,a,b,fill)=>path('M'+(-a)+' -4 Q'+(-a*1.2)+' '+l*.35+' '+(-b)+' '+l+' Q0 '+(l+b*.46)+' '+b+' '+l+' Q'+a*1.1+' '+l*.38+' '+a+' -4 Q0 '+(-a*.4)+' '+(-a)+' -4Z',fill,outline,1.25);
    parts.pelvis=path('M'+(-hip)+' -9 Q0 -15 '+hip+' -9 L'+hip*.92+' 17 Q0 23 '+(-hip*.92)+' 17Z',trousers,outline,1.4);
    parts.torso=path('M'+(-w)+' '+(-h*.84)+' Q'+(-w*.65)+' '+(-h)+' -12 '+(-h)+' Q0 '+(-h*.91)+' 12 '+(-h)+' Q'+w*.65+' '+(-h)+' '+w+' '+(-h*.84)+' L'+hip+' -3 Q0 9 '+(-hip)+' -3Z',shirt,outline,1.7)+path('M'+w*.82+' '+(-h*.78)+' L'+hip*.93+' -4 L'+hip*.6+' -4Z',clothShade)+path('M-12 '+(-h)+' L0 '+(-h*.79)+' L12 '+(-h),'none',clothShade,2)+line([0,-h*.78],[0,-9],clothShade,1.1)+rect(w*.21,-h*.65,w*.28,h*.17,clothShade,2)+line([w*.22,-h*.65],[w*.49,-h*.65],outline,.7);
    if(yaw!==0){
      const dir=Math.sign(turn),seam=w*turn*.78,nx=seam*.32,back=-dir,waist=hip*.9;
      parts.torso=path('M'+(-w)+' '+(-h*.85)+' Q'+(-w*.68)+' '+(-h*1.01)+' '+(nx-12)+' '+(-h)+' L'+(nx+12)+' '+(-h)+' Q'+w*.75+' '+(-h*.97)+' '+w+' '+(-h*.83)+' L'+waist+' -4 Q'+seam+' 8 '+(-waist)+' -4Z',shirt,outline,1.5)
        +path('M'+back*w+' '+(-h*.85)+' Q'+back*w*.72+' '+(-h*.98)+' '+(nx+back*8)+' '+(-h)+' L'+(seam+back*w*.03)+' '+(-h*.70)+' L'+(seam*.5+back*hip*.35)+' -4 L'+back*waist+' -4Z',clothShade)
        +path('M'+(nx-12)+' '+(-h)+' L'+seam+' '+(-h*.77)+' L'+(nx+12)+' '+(-h),'none',A.mix(shirt,'#203239',.38),1.8)
        +path('M'+seam+' '+(-h*.77)+' Q'+seam*.9+' '+(-h*.42)+' '+seam*.55+' -4','none',clothShade,1.2);
      const px=seam+dir*w*.12;
      parts.torso+=path('M'+px+' '+(-h*.66)+' l'+dir*w*.30+' -2 v'+h*.16+' l'+(-dir*w*.28)+' 3Z',A.mix(shirt,'#283740',.12),clothShade,1);
      for(const u of [.48,.75])parts.torso+=line([back*w*.76,-h*u],[back*w*.48,-h*u+5],A.mix(shirt,'#283740',.17),1);
    }
    parts.neck=rect(-head*.13,-d.neck-5,head*.26,d.neck+9,skin,3);
    const cy=-head*.51;
    parts.head=ellipse(-r*.94,cy,head*.074,head*.115,shade)+ellipse(r*.94,cy,head*.074,head*.115,skin)+path('M'+(-r)+' '+(-head*.63)+' Q'+(-r)+' '+(-head*1.04)+' 0 '+(-head)+' Q'+r+' '+(-head*1.03)+' '+r+' '+(-head*.63)+' L'+r*.88+' '+(-head*.29)+' Q'+r*.62+' -2 0 0 Q'+(-r*.65)+' -2 '+(-r*.88)+' '+(-head*.29)+'Z',skin,outline,1.1)+path('M'+r*.88+' '+(-head*.61)+' L'+r*.88+' '+(-head*.29)+' Q'+r*.62+' -2 0 0 L'+r*.42+' '+(-head*.16)+'Z',shade);
    parts.head+=path(hairstyle==='cropped'?'M'+(-r)+' '+(-head*.7)+' Q'+(-r)+' '+(-head*1.08)+' 0 '+(-head*1.04)+' Q'+r+' '+(-head*1.07)+' '+r+' '+(-head*.7)+' Q0 '+(-head*.85)+' '+(-r)+' '+(-head*.7)+'Z':'M'+(-r)+' '+(-head*.58)+' Q'+(-r*1.12)+' '+(-head*1.08)+' 0 '+(-head*1.04)+' Q'+r*1.17+' '+(-head*1.07)+' '+r+' '+(-head*.61)+' L'+r*.78+' '+(-head*.78)+' Q'+(hairstyle==='swept'?r*.55:0)+' '+(-head*.66)+' '+(-r*.61)+' '+(-head*.85)+'Z',hair);
    const headBase=parts.head;
    const faceAt=({gaze=0,effort=0,blink=0,mouthOpen=0,mouthRound=0,mouthWide=0}={})=>{
      if(![gaze,effort,blink,mouthOpen,mouthRound,mouthWide].every(Number.isFinite)||Math.abs(gaze)>1||[effort,blink,mouthOpen,mouthRound,mouthWide].some(v=>v<0||v>1))fail('face channel out of range');
      if(profile){
        const ey=-head*.52,mx=r*.52,my=-head*.23;
        let o=path('M'+(-r*.89)+' '+(-head*.58)+' Q'+(-r*1.1)+' '+(-head*.99)+' '+(-r*.1)+' '+(-head)+' Q'+r*.80+' '+(-head*1.02)+' '+r*.82+' '+(-head*.69)+' L'+r*.74+' '+(-head*.53)+' L'+r*1.13+' '+(-head*.39)+' L'+r*.69+' '+(-head*.34)+' L'+r*.73+' '+(-head*.25)+' Q'+r*.63+' '+(-head*.07)+' '+r*.23+' 0 Q'+(-r*.72)+' '+(-head*.05)+' '+(-r*.88)+' '+(-head*.31)+'Z',skin,outline,1.2)
          +path('M'+(-r*.91)+' '+(-head*.54)+' Q'+(-r*1.16)+' '+(-head*1.12)+' 0 '+(-head*1.04)+' Q'+r*.94+' '+(-head*1.04)+' '+r*.84+' '+(-head*.68)+' Q'+r*.31+' '+(-head*.86)+' '+(-r*.24)+' '+(-head*.70)+' L'+(-r*.36)+' '+(-head*.47)+'Z',hair)
          +ellipse(-r*.34,-head*.43,head*.073,head*.102,shade)
          +path('M'+r*.21+' '+(ey-head*.09)+' Q'+r*.42+' '+(ey-head*.12)+' '+r*.65+' '+(ey-head*.06),'none',hair,1.2);
        o+=blink>.85?line([r*.24,ey],[r*.61,ey],shade,1.2):ellipse(r*.43,ey,r*.18,head*.038*(1-blink),'#f7eee1')+ellipse(r*.49,ey,r*.075,head*.035*(1-blink),'#30363a');
        o+=mouthOpen>.025?ellipse(mx,my,r*.16,head*.085*mouthOpen,'#583b35'):line([mx-r*.12,my],[mx+r*.12,my],shade,1.1);
        return '<g transform="scale('+facing+' 1)">'+o+'</g>';
      }
      if(yaw!==0){
        const dir=Math.sign(turn),q=Math.abs(turn),nose=r*(.81+q*.25),jaw=r*.36*q,ey=-head*.49;
        let o=ellipse(-r*.92,-head*.48,head*.074,head*.12,shade)
          +path('M'+(-r*.95)+' '+(-head*.64)+' Q'+(-r*1.08)+' '+(-head*1.03)+' '+(-r*.10)+' '+(-head)+' Q'+r*.87+' '+(-head*1.02)+' '+r*.90+' '+(-head*.67)+' L'+r*.80+' '+(-head*.53)+' L'+nose+' '+(-head*.37)+' L'+r*.70+' '+(-head*.34)+' L'+r*.64+' '+(-head*.23)+' Q'+r*.52+' -2 '+jaw+' 0 Q'+(-r*.72)+' -2 '+(-r*.88)+' '+(-head*.31)+'Z',skin,outline,1.15)
          +path('M'+(-r*.91)+' '+(-head*.63)+' Q'+(-r*.72)+' '+(-head*.43)+' '+(-r*.53)+' '+(-head*.30)+' Q'+(-r*.17)+' '+(-head*.07)+' '+jaw+' 0 Q'+(-r*.72)+' -2 '+(-r*.88)+' '+(-head*.31)+'Z',A.mix(skin,'#4a3026',.18))
          +path('M'+(-r*.98)+' '+(-head*.57)+' Q'+(-r*1.18)+' '+(-head*1.08)+' '+(-r*.12)+' '+(-head*1.04)+' Q'+r*1.08+' '+(-head*1.08)+' '+r*.94+' '+(-head*.65)+' L'+r*.71+' '+(-head*.78)+' Q'+(hairstyle==='swept'?r*.24:0)+' '+(-head*.72)+' '+(-r*.55)+' '+(-head*.85)+' L'+(-r*.72)+' '+(-head*.57)+'Z',hair);
        o+=path('M'+(-r*.65)+' '+(-head*.89)+' Q'+r*.13+' '+(-head*1.02)+' '+r*.66+' '+(-head*.87),'none',A.mix(hair,'#ffffff',.17),hairstyle==='cropped'?1:1.6);
        for(const [x,wid] of [[-r*.16,r*.20],[r*.58,r*(.15-.10*q)]]){
          const y=ey+effort*head*.022,brow=y-head*.105;
          o+=path('M'+(x-wid)+' '+(brow+effort*2)+' Q'+x+' '+(brow-2)+' '+(x+wid)+' '+brow,'none',hair,1.25);
          if(blink>.85)o+=line([x-wid,y],[x+wid,y],shade,1.2);
          else{const ry=head*.038*(1-blink)*(1-.2*effort);o+=ellipse(x,y,wid,ry,'#f7eee1')+ellipse(x+wid*.25*dir*gaze,y,wid*.46,ry*.92,'#30363a');}
        }
        o+=path('M'+r*.42+' '+(-head*.51)+' L'+nose+' '+(-head*.37)+' L'+r*.47+' '+(-head*.34),'none',shade,1.35);
        const mx=r*.43,my=-head*.23;
        o+=mouthOpen>.025?ellipse(mx,my,r*(.20+.08*mouthWide-.07*mouthRound),head*.10*mouthOpen,'#583b35'):path('M'+(mx-r*.24)+' '+my+' Q'+mx+' '+(my+head*(.026-.055*effort))+' '+(mx+r*.23)+' '+my,'none','#75453b',1.4);
        o+=path('M'+(-r*.95)+' '+(-head*.53)+' Q'+(-r*.76)+' '+(-head*.52)+' '+(-r*.86)+' '+(-head*.40),'none',shade,1.2);
        return '<g transform="scale('+dir+' 1)">'+o+'</g>';
      }
      let out=headBase;
      for(const sign of [-1,1]){
        const x=sign*r*.45,y=-head*.49+effort*head*.025,brow=-head*.58;
        out+=path('M'+(x-r*.19)+' '+(brow-sign*effort*head*.035)+' Q'+x+' '+(brow-head*.045)+' '+(x+r*.19)+' '+(brow+sign*effort*head*.035),'none',hair,1.35);
        if(blink>.85)out+=line([x-r*.16,y],[x+r*.16,y],shade,1.4);
        else {const ry=head*.042*(1-blink)*(1-.2*effort);out+=ellipse(x,y,r*.17,ry,'#f7eee1')+ellipse(x+gaze*r*.065,y,r*.068,ry*.86,'#30363a');}
      }
      out+=path('M'+gaze*r*.08+' '+(-head*.49)+' L'+(r*.1+gaze*r*.08)+' '+(-head*.34)+' L'+(-r*.08+gaze*r*.08)+' '+(-head*.32),'none',shade,1.3);
      const y=-head*.22;
      if(mouthOpen>.025)return out+ellipse(0,y,r*(.22+.12*mouthWide-.08*mouthRound),head*.10*mouthOpen,'#583b35');
      return out+path('M'+(-r*.29)+' '+y+' Q0 '+(y+head*(.035-.055*effort))+' '+r*.29+' '+y,'none','#75453b',1.4);
    };
    parts.head=faceAt();
    for(const side of ['left','right']){
      const s=side==='left'?1:-1;
      parts[side+'-upper-arm']=taper(d.upperArm,w*.27,w*.19,shirt)+line([-w*.2,d.upperArm*.45],[-w*.14,d.upperArm*.82],clothShade,1.4);
      parts[side+'-forearm']=taper(d.forearm,w*.18,w*.13,skin)+path('M'+(-w*.19)+' 0 L'+w*.19+' 0 L'+w*.16+' '+d.forearm*.22+' L'+(-w*.16)+' '+d.forearm*.22+'Z',shirt,outline,1);
      const a=d.hand*.27,b=d.hand;
      parts[side+'-hand']=path('M'+(-a)+' 0 Q'+(-a*1.25)+' '+b*.23+' '+(-a)+' '+b*.72+' Q'+(-a*.6)+' '+b+' '+a*.55+' '+b*.91+' L'+a+' '+b*.47+' Q'+a*1.65+' '+b*.3+' '+a+' '+b*.18+' L'+a*.65+' 0Z',skin,outline,1)+line([-a*.28,b*.54],[a*.45,b*.56],shade,.8)+line([-a*.28,b*.72],[a*.35,b*.73],shade,.8);
      parts[side+'-thigh']=taper(d.thigh,hip*.55,hip*.4,trousers);
      parts[side+'-shin']=taper(d.shin,hip*.4,hip*.29,pantsShade)+line([hip*.13,10],[hip*.16,d.shin*.82],trousers,2);
      const fw=d.foot,footDir=profile?facing:s;
      parts[side+'-foot']=path('M'+(-footDir*fw*.37)+' -3 L'+footDir*fw*.44+' -3 Q'+footDir*fw*.83+' '+d.ankle*.4+' '+footDir*fw+' '+d.ankle*.72+' L'+footDir*fw+' '+d.ankle+' L'+(-footDir*fw*.37)+' '+d.ankle+'Z',shoes,outline,1.5)+line([-footDir*fw*.32,d.ankle-2],[footDir*fw*.96,d.ankle-2],'#aab0a7',1.5);
    }
    // Continuous tailored contours tied to fixed-length bones.
    const contour=(points,widths,fill)=>A.limbContour(points,{widths,fill,stroke:outline,strokeWidth:1.15});
    const lerp=(p,q,u)=>p.map((v,i)=>v+(q[i]-v)*u);
    const drawBody=(pose,expression={})=>{
      const k=rig.evaluate(pose),scale=Math.hypot(...k.matrix('pelvis').slice(0,2));
      const widths=xs=>xs.map(v=>v*scale);
      let out='';
      const order=yaw===0?['right','left']:[near==='right'?'left':'right',near];
      for(const side of order){
        const a=k.point(side+'-thigh',[0,0]),b=k.anchor(side+'-thigh','knee'),z=k.anchor(side+'-shin','ankle');
        out+=contour([a,b,z],widths([hip*1.08,hip*.77,hip*.56]),side===order[0]?pantsShade:trousers);
        out+=path('M'+pt(lerp(a,b,.30))+' Q'+pt(b)+' '+pt(lerp(b,z,.78)),'none',side===order[0]?trousers:pantsShade,1.4*scale);
        out+=k.group(side+'-foot',parts[side+'-foot']);
      }
      const core=()=>['pelvis','neck','torso'].map(id=>k.group(id,parts[id])).join('');
      if(yaw===0)out+=core();
      for(const side of order){
        if(yaw!==0&&side===near)out+=core();
        const a=k.point(side+'-upper-arm',[0,0]),b=k.anchor(side+'-upper-arm','elbow'),z=k.anchor(side+'-forearm','wrist'),c=lerp(b,z,.22);
        const sleeve=profile||refined,paint=yaw!==0&&side!==near?clothShade:shirt;
        out+=k.group(side+'-forearm',taper(d.forearm,sleeve?d.upperArm*.115:w*.18,sleeve?d.upperArm*.085:w*.13,skin));
        if(sleeve)out+=ellipse(a[0],a[1],d.upperArm*.18*scale,d.upperArm*.17*scale,paint);
        out+=contour([a,b,c],widths(sleeve?[d.upperArm*.32,d.upperArm*.235,d.upperArm*.22]:[w*.53,w*.39,w*.32]),paint);
        const n=[-(z[1]-b[1])/Math.hypot(z[0]-b[0],z[1]-b[1]),(z[0]-b[0])/Math.hypot(z[0]-b[0],z[1]-b[1])],cw=(profile||refined?d.upperArm*.11:w*.16)*scale;
        out+=line([c[0]-n[0]*cw,c[1]-n[1]*cw],[c[0]+n[0]*cw,c[1]+n[1]*cw],clothShade,2*scale);
      }
      return out+k.group('head',faceAt(expression));
    };
    const drawHands=(pose,{grip=0}={})=>{
      if(!Number.isFinite(grip)||grip<0||grip>1)fail('grip outside range');
      const k=rig.evaluate(pose),a=d.hand*.27,b=d.hand;
      return ['right','left'].map(side=>{
        const s=side==='right'?1:-1,end=b*(.94-.19*grip);
        const palm=path('M'+(-a)+' 0 Q'+(-a*1.10)+' '+b*.25+' '+(-a*.96)+' '+end*.78+' Q'+(-a*.7)+' '+end+' '+a*.52+' '+end+' L'+a*.89+' '+b*.51+' Q'+a*(1.7-.3*grip)+' '+b*.32+' '+a*.95+' '+b*.18+' L'+a*.65+' 0Z',skin,outline,1);
        return k.group(side+'-hand','<g transform="scale('+s+' 1)">'+palm+line([-a*.3,b*.50],[a*.5,b*.53],shade,.85)+line([-a*.22,end*.83],[a*.42,end*.86],shade,.8)+'</g>');
      }).join('');
    };
    return {rig,view,facing,body:drawBody,hands:drawHands,draw:(pose,expression={})=>drawBody(pose,expression)+drawHands(pose,expression)};
  };

  // A perspective interior shell; all content, equipment and layout supplied by caller.
  const interior=({width,height,floorY,vanishing=[width*.52,height*.32],wall,floor,trim,window=null,lightingId=null}={})=>{
    [width,height,floorY].forEach(positive);[wall,floor,trim].forEach(color);
    if(floorY>=height||!Array.isArray(vanishing)||vanishing.length!==2||!vanishing.every(Number.isFinite))fail('invalid room');
    const [vx,vy]=vanishing;
    if(vy>=floorY||vy<0)fail('vanishing point must be above floor');
    if(lightingId!==null&&(typeof lightingId!=='string'||!/^[a-z][a-z0-9-]{0,47}$/.test(lightingId)))fail('invalid lighting ID');
    const lit=lightingId;
    let out=lit?'<defs><linearGradient id="'+lit+'-wall" x1="0" y1="0" x2="1" y2=".7"><stop stop-color="'+A.mix(wall,'#364b54',.16)+'"/><stop offset=".72" stop-color="'+A.mix(wall,'#fff5dc',.18)+'"/><stop offset="1" stop-color="'+wall+'"/></linearGradient><linearGradient id="'+lit+'-floor" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+A.mix(floor,'#374449',.23)+'"/><stop offset="1" stop-color="'+A.mix(floor,'#fff0d5',.13)+'"/></linearGradient></defs>':'';
    out+=rect(0,0,width,height,lit?'url(#'+lit+'-wall)':wall)+rect(0,floorY,width,height-floorY,lit?'url(#'+lit+'-floor)':floor)+rect(0,floorY-9,width,9,trim);
    out+=path('M0 0 L'+width*.17+' 0 L'+width*.17+' '+floorY+' L0 '+(floorY+height*.08)+'Z',A.mix(wall,'#253744',.12));
    for(let i=-2;i<=8;i++){const x=width*i/6,xx=vx+(x-vx)*(floorY-vy)/(height-vy);out+=line([xx,floorY],[x,height],A.mix(floor,'#3c4d4e',.15),1.3);}
    for(const u of [.21,.52,.86])out+=line([0,floorY+(height-floorY)*u],[width,floorY+(height-floorY)*u],A.mix(floor,'#3c4d4e',.14),1.2);
    if(window){const {x,y,w,h,sky='#a4c8ce'}=window;[x,y,w,h].forEach(positive);color(sky);if(x+w>width||y+h>=floorY)fail('window outside wall');if(lit)out+='<g opacity=".16">'+path('M'+x+' '+floorY+' L'+(x+w)+' '+floorY+' L'+(x+w-width*.16)+' '+height+' L'+(x-width*.36)+' '+height+'Z','#fff4d5')+'</g>';out+=rect(x-12,y-12,w+24,h+24,A.mix(trim,'#283b40',.22),2)+rect(x-8,y-8,w+16,h+16,trim,2)+rect(x,y,w,h,sky)+path('M'+x+' '+(y+h*.7)+' Q'+(x+w*.34)+' '+(y+h*.31)+' '+(x+w*.62)+' '+(y+h*.63)+' L'+(x+w)+' '+(y+h*.45)+' V'+(y+h)+' H'+x+'Z','#91a995')+line([x+w/2,y],[x+w/2,y+h],trim,5)+line([x,y+h*.5],[x+w,y+h*.5],trim,5)+rect(x-12,y+h,w+24,9,trim,1);}
    return out;
  };
  // Supported working surface: near face, top and far legs share one projection.
  // y is the actual front support plane; ground is the near foot contact line.
  const workSurface=({x,y,width,depth=14,ground,wood,frame}={})=>{
    [width,depth].forEach(positive);[wood,frame].forEach(color);
    if(![x,y,ground].every(Number.isFinite)||ground-y<25||depth>width*.4)fail('invalid support surface');
    const thick=10,leg=Math.max(5,width*.065),inset=width*.09,farGround=ground-depth*.65;
    const far=A.mix(frame,'#26343b',.24),edge=A.mix(wood,'#493c34',.30);
    let out='<g opacity=".16">'+ellipse(x+width*.5,ground,width*.53,depth*.48,A.mix(frame,'#273438',.36))+'</g>';
    for(const xx of [x+inset+depth,x+width-inset+depth-leg])out+=rect(xx,y-depth+thick,leg,farGround-y+depth-thick,far,1);
    out+=rect(x+inset,ground-37,width-2*inset,5,far,1);
    for(const xx of [x+inset,x+width-inset-leg])out+=rect(xx,y+thick,leg,ground-y-thick,frame,1)+rect(xx+leg*.65,y+thick,leg*.35,ground-y-thick,far);
    out+=path('M'+x+' '+y+' l'+depth+' '+(-depth*.65)+' h'+width+' l'+(-depth)+' '+(depth*.65)+'Z',A.mix(wood,'#fff1d3',.21),edge,1.25)+rect(x,y,width,thick,wood,1)+path('M'+(x+width)+' '+y+' l'+depth+' '+(-depth*.65)+' v'+thick+' l'+(-depth)+' '+(depth*.65)+'Z',edge);
    for(const u of [.28,.62])out+=line([x+depth*u,y-depth*.65*u],[x+width+depth*u,y-depth*.65*u],A.mix(wood,'#8c6a48',.24),.8);
    return {draw:()=>out,supportY:y,span:[x,x+width]};
  };
  const boxProp=({width,height,wood,edge,gripAngle=0}={})=>{
    [width,height].forEach(positive);[wood,edge].forEach(color);if(!Number.isFinite(gripAngle)||Math.abs(gripAngle)>90)fail('invalid grip angle');const w=width/2,h=height/2;
    return {width,height,gripAngle,grips:[[-w,0],[w,0]],draw:([x,y])=>'<g transform="translate('+pt([x,y])+')">'+rect(-w,-h,width,height,wood,2)+path('M'+(-w)+' '+(-h)+' L'+(-w+9)+' '+(-h-8)+' H'+(w+9)+' L'+w+' '+(-h)+'Z',A.mix(wood,'#ffffff',.22),edge,1.3)+path('M'+w+' '+(-h)+' L'+(w+9)+' '+(-h-8)+' V'+(h-8)+' L'+w+' '+h+'Z',A.mix(wood,'#263239',.23),edge,1.2)+rect(-w,-h,width,5,edge)+rect(-w,h-5,width,5,edge)+line([-w+7,0],[w-7,0],edge,1.2)+line([-w+5,-h+4],[-w+5,h-4],edge,2)+line([w-5,-h+4],[w-5,h-4],edge,2)+'</g>'};
  };
  // Two-handed supported transfer: explicit cue times, support/hand checks,
  // one prop state and the rig's oriented grip IK. No visibility animation.
  const transfer=({actor,prop,root,ground,from,to,clearance,times,supports=null,occludeHands=false,load=0}={})=>{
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
  const walk=({actor,origin,distance,start,end,steps=4}={})=>{
    if(!actor?.rig||!Array.isArray(origin)||origin.length!==2||!origin.every(Number.isFinite)||
      ![distance,start,end].every(Number.isFinite)||distance===0||start<0||end<=start||
      !Number.isInteger(steps)||steps<2||steps>24||steps%2)fail('invalid walk interval or distance');
    if(actor.view==='profile'&&actor.facing!==Math.sign(distance))fail('profile must face travel direction');
    const span=end-start,cycles=steps/2,period=span/(cycles+.5),finish=cycles*period;
    const brake=period*.32,settle=span-finish-brake/2;
    const gait=A.walkCycle(actor.rig,{origin,direction:Math.sign(distance),stride:Math.abs(distance)/cycles,period,
      heightRatio:actor.view==='profile'?.975:.91, ...(actor.view==='profile'?{bob:actor.rig.dimensions.thigh*.012,lift:actor.rig.dimensions.thigh*.14}:{}),armSwing:actor.view==='profile'?20:14,stop:{at:finish,duration:brake,settle}});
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
  // Front-view chair generator, with separate back and front seat layers.
  const chair=({x,seatY,ground,width,backHeight,wood,frame}={})=>{
    if(![x,seatY,ground,width,backHeight].every(Number.isFinite)||width<=0||backHeight<=0||ground-seatY<25)fail('invalid chair geometry');
    [wood,frame].forEach(color);
    const l=x-width/2,r=x+width/2,thick=8,leg=Math.max(4,width*.07);
    const dark=A.mix(frame,'#26343b',.27);
    const back=rect(l+leg,seatY-backHeight,leg,ground-seatY+backHeight,dark,1)+rect(r-2*leg,seatY-backHeight,leg,ground-seatY+backHeight,dark,1)+
      rect(l,seatY-backHeight,width,backHeight*.55,wood,5)+rect(l,seatY-3,width,thick,wood,2);
    const front=rect(l+leg,seatY+thick-3,leg,ground-seatY-thick+3,frame,1)+rect(r-2*leg,seatY+thick-3,leg,ground-seatY-thick+3,frame,1);
    return {x,seatY,ground,seatWidth:width,back,front};
  };
  // Front-view seated pose on a real authored support plane. The knees are
  // spread in this projected view; no unsupported profile/foreshortening claims.
  const seated=({actor,x,seatY,ground,seatWidth,stance=1.7}={})=>{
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
    }else if(verb==='walk'){
      m.displacement=final.root[0]-initial.root[0];m.maxPlantedDrift=0;m.maxGroundError=0;m.contactEvents=action.events.length;
      let prev=null;
      for(const t of samples){
        const s=action.at(t);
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
    const shot=ctx.shot(spec.shot), keys={transfer:['reach','grasp','lift','travel','place','release'],walk:['start','end'],conversation:['start','end']}[spec.verb];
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
    const shot=ctx.shot(spec.shot), keys={transfer:['reach','grasp','lift','travel','place','release'],walk:['start','end'],conversation:['start','end']}[spec.verb],times=spec.times;
    if(!keys||!times||!spec.params||keys.some((k,i)=>!Number.isFinite(times[k])||times[k]<shot.start-1e-9||times[k]>shot.end+1e-9||(i&&times[k]<=times[keys[i-1]])))fail('invalid resolved action times');
    const {params}=spec;
    const action=spec.verb==='transfer'?transfer({...params,times}):spec.verb==='walk'?walk({...params,...times}):conversation({...params,...times});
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
  globalThis.paperConstruction={version:1,vocalEnvelope,person,interior,workSurface,boxProp,transfer,walk,chair,seated,conversation,compileAction,perform};
})();
