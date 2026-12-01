// Synthetic human-action benchmark, not production subject art.
// All geometry is constructed using the parameterized prototype.
globalThis.paperTopic={
  presentation:{mode:'full-bleed'},stageLayout:'final',
  shots:[{id:'transfer',scene:'transfer',start:0}],
  css:'.piece-art{filter:none}',
  build(ctx){
    const P=globalThis.paperConstruction;
    const actor=P.person({height:390,build:1,face:.99,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',hairstyle:'swept'});
    const prop=P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39'});
    // Synthetic timing fixture: six explicit, resolved speech anchors.
    const times=Object.fromEntries(['reach','grasp','lift','travel','place','release'].map(id=>[id,ctx.cue(id)]));
    const action=P.transfer({actor,prop,root:[420,352],ground:522,from:[355,350],to:[485,305],clearance:15,times});
    const room=P.interior({width:900,height:600,floorY:440,wall:'#dce1d4',floor:'#b5b7a9',trim:'#778d85',window:{x:580,y:65,w:245,h:175}});
    const benches='<g stroke="#505f60" stroke-width="2" stroke-linejoin="round"><path d="M290 382h125l12 -9H302Z" fill="#ba9570"/><path d="M290 382h125v13H290Z" fill="#9b7758"/><path d="M300 395h12v110h-12ZM393 395h12v110h-12Z" fill="#7e8277"/><path d="M435 337h120l12 -9H447Z" fill="#ba9570"/><path d="M435 337h120v13H435Z" fill="#9b7758"/><path d="M445 350h12v155h-12ZM533 350h12v155h-12Z" fill="#7e8277"/></g>';
    const details='<g fill="#83958a"><rect x="65" y="89" width="126" height="12" rx="2"/><rect x="78" y="48" width="22" height="41" rx="3" fill="#aeb7a1"/><rect x="112" y="60" width="29" height="29" rx="2" fill="#cbb386"/><rect x="148" y="38" width="21" height="51" rx="2" fill="#78958f"/><rect x="77" y="187" width="119" height="191" rx="4" fill="#a5b2a4"/><path d="M84 255h104M84 320h104" stroke="#778b80" stroke-width="3"/><circle cx="137" cy="240" r="3" fill="#465d57"/><circle cx="137" cy="305" r="3" fill="#465d57"/><circle cx="137" cy="365" r="3" fill="#465d57"/></g>';
    const shadows='<ellipse cx="420" cy="522" rx="95" ry="13" fill="#43564f" opacity=".18"/><ellipse cx="354" cy="508" rx="80" ry="9" fill="#43564f" opacity=".13"/><ellipse cx="495" cy="508" rx="80" ry="9" fill="#43564f" opacity=".13"/>';
    const draw=t=>room+details+shadows+benches+action.draw(t);
    globalThis.constructionBenchmark={draw,action,viewBox:'0 0 900 600'};
    return {scenes:{transfer:{objects:[ctx.dynamic('world','0 0 900 600',draw,50,50,100,2,{plate:'exact',flat:true})]}}};
  }
};
