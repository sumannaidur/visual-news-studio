// P0.10 comparison scene, not production subject art. Same action and speech as baseline.
// All geometry is constructed using the parameterized prototype.
globalThis.paperTopic={
  presentation:{mode:'full-bleed'},stageLayout:'final',
  shots:[{id:'transfer',scene:'transfer'}],
  css:'.piece-art{filter:none}',
  build(ctx){
    const P=globalThis.paperConstruction;
    const actor=P.person({height:390,build:1,face:.99,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',hairstyle:'swept',yaw:globalThis.paperTopicOptions?.yaw??0});
    const prop=P.boxProp({width:94,height:64,wood:'#c9985c',edge:'#895b39',gripAngle:70});
    // Synthetic timing fixture: six explicit, resolved speech anchors.
    const anchors=Object.fromEntries(['reach','grasp','lift','travel','place','release'].map(id=>[id,id]));
    const supports={from:P.workSurface({x:275,y:382,width:142,ground:518,wood:'#a57e57',frame:'#5a6a66'}),to:P.workSurface({x:430,y:362,width:142,ground:518,wood:'#a57e57',frame:'#5a6a66'})};
    const action=P.compileAction(ctx,{verb:'transfer',shot:'transfer',anchors,params:{actor,prop,root:[420,337],ground:522,from:[355,350],to:[485,330],clearance:8,supports,occludeHands:true,load:globalThis.paperTopicOptions?.load??0}});
    const room=P.interior({width:900,height:600,floorY:440,wall:'#d7d8ce',floor:'#a39f92',trim:'#65796e',window:{x:580,y:65,w:245,h:175},lightingId:'workroom'});
    const benches=supports.from.draw()+supports.to.draw();
    // Scene-specific workshop architecture and material detail, constructed here.
    const details=`<g>
      <path d="M163 0H173V440H163Z" fill="#a7b0a3"/><path d="M174 0H178V440H174Z" fill="#edf0e4"/>
      <path d="M190 113H554V120H190Z" fill="#868b79" opacity=".65"/>
      <rect x="204" y="135" width="154" height="116" rx="2" fill="#b6aa91" stroke="#827866" stroke-width="2"/>
      <path d="M210 142H352V245H210Z" fill="#c8bba0"/>
      <g fill="#807868" opacity=".65">${Array.from({length:8},(_,j)=>Array.from({length:11},(_,i)=>'<circle cx="'+(216+i*13)+'" cy="'+(149+j*13)+'" r="1.4"/>').join('')).join('')}</g>
      <g stroke-linecap="round" stroke-linejoin="round">
        <path d="M235 163V209" stroke="#59666a" stroke-width="6"/><path d="M225 158L232 164L242 163L248 153L247 173L235 179L225 173Z" fill="#68777a" stroke="#485458"/>
        <path d="M275 171V225" stroke="#a76d43" stroke-width="8"/><path d="M258 166L287 166L293 176L258 176Z" fill="#687377" stroke="#485458"/>
        <path d="M321 161L326 208" stroke="#526468" stroke-width="4"/><path d="M325 203L333 230" stroke="#a86f44" stroke-width="9"/>
      </g>
      <path d="M65 93H151L163 101H65Z" fill="#8b9a8c"/><rect x="65" y="101" width="98" height="8" fill="#63796e"/>
      <rect x="77" y="54" width="30" height="39" rx="3" fill="#b6b1a1"/><path d="M80 61H104M80 66H104" stroke="#899184"/>
      <rect x="115" y="64" width="30" height="29" rx="2" fill="#c2a576"/>
      <path d="M60 260H183L198 250H75Z" fill="#a1ab9d"/><rect x="60" y="260" width="123" height="164" rx="2" fill="#8c9d91"/>
      <path d="M183 260L198 250V414L183 424Z" fill="#718479"/>
      <g fill="#9dac9d" stroke="#65786e" stroke-width="1.5"><rect x="67" y="267" width="108" height="46"/><rect x="67" y="318" width="108" height="46"/><rect x="67" y="369" width="108" height="46"/></g>
      <g stroke="#53675f" stroke-width="4" stroke-linecap="round"><path d="M110 278H132M110 329H132M110 380H132"/></g>
      <path d="M577 248H834V259H577Z" fill="#718579"/><path d="M580 249L825 249L840 243H594Z" fill="#d6ded0"/>
      <path d="M727 259L831 259L755 440L615 440Z" fill="#fff0cf" opacity=".13"/>
      <path d="M627 440L755 440L690 595L510 595Z" fill="#fff0cf" opacity=".13"/>
      <path d="M592 335H839V341H592Z" fill="#8d9586" opacity=".7"/>
      <rect x="750" y="371" width="64" height="69" rx="2" fill="#89938a"/><path d="M750 371L762 362H825L814 371Z" fill="#a8b2a5"/><path d="M814 371L825 362V431L814 440Z" fill="#65766d"/>
    </g>`;
    const shadows='<ellipse cx="420" cy="522" rx="95" ry="13" fill="#43564f" opacity=".18"/><ellipse cx="354" cy="508" rx="80" ry="9" fill="#43564f" opacity=".13"/><ellipse cx="495" cy="508" rx="80" ry="9" fill="#43564f" opacity=".13"/>';
    const background=room+details+shadows+benches;
    const draw=t=>background+action.draw(t);
    globalThis.constructionBenchmark={draw,action,background,viewBox:'110 70 720 480'};
    const t=Object.fromEntries(Object.keys(anchors).map(k=>[k,ctx.cue(k)]));
    const cameras={transfer:[[0,[0,0,1],'smooth'],[t.grasp,[-.065,-.035,1.19],'smooth'],[t.lift,[-.065,-.035,1.23],'smooth'],[t.travel,[.055,-.035,1.23],'smooth'],[t.place,[.055,-.015,1.19],'smooth'],[t.release,[0,0,1],'smooth']]};
    return {cameras,scenes:{transfer:{objects:[ctx.dynamic('world','110 70 720 480',draw,50,50,100,2,{plate:'exact',flat:true})]}}};
  }
};
