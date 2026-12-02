// Test-only authored artwork for visual evidence; never included in production.
globalThis.paperTopic={
 presentation:{mode:'full-bleed'},stageLayout:'final',shots:[{id:'carry',scene:'carry'}],
 css:'.piece-art{filter:none}',
 build(ctx){
   const rig=paperKit.art.characterRig({height:390});
   const d=rig.dimensions;
   const line=(length,width,fill)=>'<path d="M0 0V'+length+'" stroke="'+fill+'" stroke-width="'+width+'" stroke-linecap="round"/>';
   const draw=(pose,expression={},handsOnly=false)=>{
     const k=rig.evaluate(pose),skin='#bd845f',blue='#476f86',dark='#37485b';
     if(handsOnly)return ['right','left'].map(s=>k.group(s+'-hand','<rect x="-8" y="0" width="16" height="'+d.hand+'" rx="7" fill="'+skin+'"/>')).join('');
     let a='';
     for(const s of ['right','left']){
       a+=k.group(s+'-thigh',line(d.thigh,30,dark))+k.group(s+'-shin',line(d.shin,25,dark));
       a+=k.group(s+'-foot','<path d="M-12 0H10Q22 0 22 '+d.ankle+'H-15Z" fill="#23313c"/>');
     }
     a+=k.group('torso','<path d="M-31 0L-46 -82Q-30 -'+d.torso+' 0 -'+d.torso+'Q30 -'+d.torso+' 46 -82L31 0Z" fill="'+blue+'"/>');
     a+=k.group('head','<ellipse cx="0" cy="-'+d.head*.48+'" rx="26" ry="'+d.head*.51+'" fill="'+skin+'"/><path d="M-25 -35Q-33 -69 5 -58Q31 -53 25 -33Q4 -48 -25 -35" fill="#313237"/><circle cx="9" cy="-29" r="2.4" fill="#242b2d"/>');
     for(const s of ['right','left'])a+=k.group(s+'-upper-arm',line(d.upperArm,24,blue))+k.group(s+'-forearm',line(d.forearm,18,skin));
     return a;
   };
   const actor={rig,view:'front',facing:1,draw:(p,e)=>draw(p,e)+draw(p,e,true),body:draw,hands:(p,e)=>draw(p,e,true)};
   const prop={width:70,height:54,gripAngle:20,grips:[[-35,0],[35,0]],draw:([x,y])=>'<g transform="translate('+x+' '+y+')"><rect x="-35" y="-27" width="70" height="54" rx="3" fill="#d3a36d" stroke="#896643" stroke-width="2"/><path d="M-35 -13H35M-10 -27V27" stroke="#a68050" stroke-width="3"/></g>'};
   const moving=globalThis.paperTopicOptions?.relocate===true;
   const params={actor,prop,origin:[260,522],distance:150,steps:4,facing:'camera',offset:[0,-35],...(moving?{from:[260,343],to:[410,343],supports:{from:{span:[215,305],supportY:370},to:{span:[365,455],supportY:370}}}:{})};
   const compiled=ctx.beats.compile({cast:{worker:{kind:'person',actor},package:{kind:'object',prop}},params:{'carry-action':params}});
   const action=compiled.performances['carry-action'];
   const room='<rect width="900" height="600" fill="#e2e4dc"/><rect y="425" width="900" height="175" fill="#c7cac1"/><path d="M0 522H900" stroke="#939a95" stroke-width="2"/><rect x="570" y="75" width="235" height="240" fill="#8ea8b3" stroke="#eef2eb" stroke-width="14"/><path d="M687 82V308M577 196H798" stroke="#eef2eb" stroke-width="8"/><rect x="65" y="115" width="110" height="300" rx="5" fill="#b6b6a5"/><path d="M65 224H175M65 320H175" stroke="#888c80" stroke-width="5"/>';
   return {scenes:{carry:{objects:[ctx.dynamic('carry-world','0 0 900 600',t=>room+(moving?[215,365].map(x=>'<g transform="translate('+x+' 370)"><path d="M8 0V152M82 0V152" stroke="#6d6252" stroke-width="8"/><rect x="0" y="0" width="90" height="8" rx="2" fill="#8e775a"/></g>').join(''):'')+action.draw(t),50,50,100,2,{plate:'exact',flat:true})]}}};
 }
};