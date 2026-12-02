// Synthetic human-action benchmark, not production subject art.
// All geometry is constructed using the parameterized prototype.
globalThis.paperTopic={
  presentation:{mode:'full-bleed'},stageLayout:'final',
  shots:[{id:'transfer',scene:'transfer'}],
  css:'.piece-art{filter:none}',
  build(ctx){
    const P={...globalThis.paperConstruction,...globalThis.vcSyntheticSubjects};
    const actor=P.person({height:390,build:1,face:.99,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',hairstyle:'swept'});
    const prop=P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39'});
    // Synthetic timing fixture: six explicit, resolved speech anchors.
    const anchors=Object.fromEntries(['reach','grasp','lift','travel','place','release'].map(id=>[id,id]));
    const supports={from:P.workSurface({x:270,y:382,width:132,ground:518,wood:'#a57e57',frame:'#5a6a66'}),to:P.workSurface({x:430,y:337,width:138,ground:518,wood:'#a57e57',frame:'#5a6a66'})};
    const action=P.compileAction(ctx,{verb:'transfer',shot:'transfer',anchors,params:{actor,prop,root:[420,337],ground:522,from:[343,350],to:[497,305],clearance:15,supports}});
    const room=P.interior({width:900,height:600,floorY:440,wall:'#dce1d4',floor:'#b5b7a9',trim:'#778d85',window:{x:580,y:65,w:245,h:175},lightingId:'workroom'});
    const benches=supports.from.draw()+supports.to.draw();
    const details='<g fill="#83958a"><rect x="65" y="89" width="126" height="12" rx="2"/><rect x="78" y="48" width="22" height="41" rx="3" fill="#aeb7a1"/><rect x="112" y="60" width="29" height="29" rx="2" fill="#cbb386"/><rect x="148" y="38" width="21" height="51" rx="2" fill="#78958f"/><rect x="77" y="187" width="119" height="191" rx="4" fill="#a5b2a4"/><path d="M84 255h104M84 320h104" stroke="#778b80" stroke-width="3"/><circle cx="137" cy="240" r="3" fill="#465d57"/><circle cx="137" cy="305" r="3" fill="#465d57"/><circle cx="137" cy="365" r="3" fill="#465d57"/></g>';
    const shadows='<ellipse cx="420" cy="522" rx="95" ry="13" fill="#43564f" opacity=".18"/><ellipse cx="354" cy="508" rx="80" ry="9" fill="#43564f" opacity=".13"/><ellipse cx="495" cy="508" rx="80" ry="9" fill="#43564f" opacity=".13"/>';
    const background=room+details+shadows+benches;
    const draw=t=>background+action.draw(t);
    globalThis.constructionBenchmark={draw,action,background,viewBox:'110 70 720 480'};
    return {scenes:{transfer:{objects:[ctx.dynamic('world','110 70 720 480',draw,50,50,100,2,{plate:'exact',flat:true})]}}};
  }
};
