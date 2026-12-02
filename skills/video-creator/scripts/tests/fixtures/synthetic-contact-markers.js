// Test-only geometric markers for rig/action regressions. Never loaded by a backend.
// These are not usable illustrated people, rooms, furniture or production props.
(() => {
 const A=globalThis.paperKit.art;
 const path=(d,stroke='#273640')=>'<path d="'+d+'" stroke="'+stroke+'" stroke-width="2" fill="none"/>';
 const point=p=>p.join(' ');
 const positive=v=>{if(!Number.isFinite(v)||v<=0)throw Error('invalid synthetic dimension');return v;};
 function person({height=390,build=1,yaw=0,view='front',facing=1,skin='#334455',shirt='#445566'}={}){
  if(!Number.isFinite(yaw)||Math.abs(yaw)>45)throw Error('yaw must be -45..45 degrees');
  const breadth=view==='profile'?.22:Math.cos(yaw*Math.PI/180);
  const rig=A.characterRig({height,proportions:{shoulder:.13*build*breadth,hip:.075*build*breadth}});
  const body=(pose,expr={})=>{
   const p=rig.evaluate(pose),root=p.anchor('pelvis','centre'),a=p.anchor('torso','neck');
   let out=path('M'+point(root)+'L'+point(a),shirt);
   for(const side of ['left','right']){
    for(const [u,l,k,z] of [['upper-arm','forearm','elbow','wrist'],['thigh','shin','knee','ankle']]){
     const x=p.point(side+'-'+u,[0,0]),y=p.anchor(side+'-'+u,k),q=p.anchor(side+'-'+l,z);
     out+=path('M'+point(x)+'L'+point(y)+'L'+point(q),skin);
    }
    const sole=p.anchor(side+'-foot','sole');out+=path('M'+point(sole)+'h8');
   }
   return out+p.group('head',path('M0 0l'+(5+yaw+(expr.gaze??0)*5)+' -10l5 5',shirt));
  };
  const hands=(pose,expr={})=>{const p=rig.evaluate(pose);return ['left','right'].map(side=>p.group(side+'-hand',path('M0 0v'+rig.dimensions.hand*.5+'h'+(2+3*(expr.grip??0)),skin))).join('')};
  return {rig,view,facing,body,hands,draw:(pose,expr={})=>body(pose,expr)+hands(pose,expr)};
 }
 function boxProp({width,height,gripAngle=0}){
  positive(width);positive(height);if(!Number.isFinite(gripAngle)||Math.abs(gripAngle)>90)throw Error('invalid grip angle');
  return {width,height,gripAngle,grips:[[-width/2,0],[width/2,0]],draw:([x,y])=>path('M'+(x-width/2)+' '+(y-height/2)+'h'+width+'v'+height+'h'+(-width)+'Z')};
 }
 function workSurface({x,y,width}){return {supportY:y,span:[x,x+width],draw:()=>path('M'+x+' '+y+'h'+width)}}
 function chair({x,seatY,ground,width}){return {x,seatY,ground,seatWidth:width,back:path('M'+(x-width/2)+' '+seatY+'h'+width),front:''}}
 function interior({width,height,floorY}){return '<rect width="'+width+'" height="'+height+'" fill="#e8e9e6"/>'+path('M0 '+floorY+'h'+width)}
 globalThis.vcSyntheticSubjects={person,boxProp,workSurface,chair,interior};
})();
