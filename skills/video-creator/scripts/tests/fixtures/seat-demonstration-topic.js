// Test-only authored artwork for visual evidence; never included in production.
globalThis.seatDemoTopic={
 presentation:{mode:'full-bleed'},stageLayout:'final',shots:[{id:'seat',scene:'seat'}],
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

   const seat=paperConstruction.seated({actor,x:450,seatY:400,ground:522,seatWidth:110});
   const compiled=ctx.beats.compile({cast:{worker:{kind:'person',actor}},params:{
     lower:{actor,seat,direction:'sit'},rise:{actor,seat,direction:'stand'}
   }});
   const lower=compiled.performances.lower,rise=compiled.performances.rise;
   const action={at:t=>t<3?lower.at(t):rise.at(t),draw:t=>t<3?lower.draw(t):rise.draw(t)};
   const projected=ctx.scene.projection({width:900,height:600,eye:[0,3,-7],target:[0,1,3],light:[-1,2,-1],ambient:.55});
   const set=ctx.scene.craft().projectedSet({projection:projected,air:{color:'#e4e9e2',density:.035,start:4},faces:[
     {id:'floor',color:'#a7b0ac',points:[[-10,0,-2],[-10,0,12],[10,0,12],[10,0,-2]]},
     {id:'wall',color:'#d4dfd9',points:[[-10,0,12],[-10,7,12],[10,7,12],[10,0,12]]},
     {id:'side',color:'#99aca8',points:[[-10,0,-2],[-10,7,-2],[-10,7,12],[-10,0,12]]}
   ]});
   const room='<rect width="900" height="600" fill="#e4e9e2"/>'+set.svg+
     '<rect x="580" y="64" width="210" height="222" fill="#acc6d2" stroke="#f0f3ef" stroke-width="12"/><path d="M685 70V280M586 175H784" stroke="#f0f3ef" stroke-width="7"/>'+
     '<ellipse cx="450" cy="523" rx="88" ry="13" fill="#465348" opacity=".2"/><g stroke="#706655" stroke-width="10" fill="none"><path d="M400 400V522M500 400V522M400 400V315M500 400V315"/></g><rect x="394" y="315" width="112" height="63" rx="6" fill="#9b896b"/><rect x="395" y="400" width="110" height="12" rx="2" fill="#806c50"/>';
   const camera=ctx.scene.craft().followCamera({start:0,end:6,focus:t=>[450,action.at(t).root[1]-40],width:900,height:600,zoom:1.18,samples:12,bounds:()=>[300,70,600,540],margin:.04,curve:'linear'});
   const objects=[ctx.performancePlate?ctx.performancePlate('seat-world','0 0 900 600',action,{background:room}):ctx.dynamic('seat-world','0 0 900 600',t=>room+action.draw(t),50,50,100,2,{plate:'exact',flat:true})];
   return {scenes:{seat:{objects}},cameras:{seat:camera}};
 }
};
globalThis.paperTopic=globalThis.techTopic=globalThis.seatDemoTopic;
