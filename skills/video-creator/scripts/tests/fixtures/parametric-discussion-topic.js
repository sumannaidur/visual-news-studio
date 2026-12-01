// Fictional travel-planning discussion: distinct cast and three measured voice turns.
// Diagnostic artwork only, not a price quote or production lip-sync scene.
globalThis.paperTopic={
 presentation:{mode:'full-bleed'},stageLayout:'final',
 shots:[{id:'discussion',scene:'discussion'}],css:'.piece-art{filter:none}',
 build(ctx){
  const P=globalThis.paperConstruction;
  const cast=[
   {id:'traveller',x:220,yaw:25,skin:'#b98059',hair:'#293334',shirt:'#426b78',trousers:'#4a5059',height:365,hairstyle:'swept'},
   {id:'adviser',x:450,yaw:0,skin:'#d2a17e',hair:'#513d34',shirt:'#826569',trousers:'#4d5559',height:365,hairstyle:'cropped'},
   {id:'companion',x:680,yaw:-25,skin:'#95684d',hair:'#293334',shirt:'#52796e',trousers:'#50505c',height:365,hairstyle:'short'}
  ];
  const chairs=cast.map(p=>P.chair({x:p.x,seatY:400,ground:522,width:105,backHeight:95,wood:'#9ba6a4',frame:'#576b74'}));
  const expressive=globalThis.paperTopicOptions?.expressive===true;
  const activity=globalThis.paperTopicOptions?.vocalActivity??[];
  const people=cast.map((p,i)=>{const actor=P.person({height:p.height,skin:p.skin,hair:p.hair,shirt:p.shirt,trousers:p.trousers,shoes:'#333b41',hairstyle:p.hairstyle,yaw:p.yaw,proportions:expressive?{thigh:.15}:{}});const envelope=activity.filter(v=>v.speaker===p.id).map(P.vocalEnvelope);if(expressive&&!envelope.length)throw Error('missing measured vocal activity');return {id:p.id,actor,seat:P.seated({actor,...chairs[i],stance:expressive?1.05:1.7}),...(expressive?{vocalActivity:t=>Math.max(0,...envelope.map(fn=>fn(t)))}:{})};});
  const start=ctx.cue('discussion-start'),second=ctx.cue('adviser-start'),third=ctx.cue('companion-start'),end=ctx.cue('discussion-end');
  const action=P.compileAction(ctx,{verb:'conversation',shot:'discussion',anchors:{start:'discussion-start',end:'discussion-end'},params:{people,turns:[
    {speaker:'traveller',addressee:'adviser',start,end:second},
    {speaker:'adviser',addressee:'traveller',start:second,end:third},
    {speaker:'companion',addressee:'adviser',start:third,end}
  ]}});
  const room=P.interior({width:900,height:600,floorY:440,wall:'#d9e0df',floor:'#b1b5b5',trim:'#7e9297',window:{x:602,y:53,w:240,h:145,sky:'#b6d9e4'},lightingId:'travel-room'});
  const decor='<g><rect x="68" y="57" width="320" height="118" rx="6" fill="#344e60"/><rect x="79" y="68" width="298" height="96" rx="3" fill="#e6eceb"/><path d="M104 115 Q190 79 348 127" fill="none" stroke="#769ba7" stroke-width="2" stroke-dasharray="6 5"/><circle cx="104" cy="115" r="5" fill="#416c7b"/><circle cx="348" cy="127" r="5" fill="#416c7b"/><path d="M212 101 l21 8 12 -4 5 2 -12 8 -5 17 -4 1 1 -15 -19 3 -3 6 -4 -1 3 -10 -10 -6 3 -3 12 4 9 -3Z" fill="#3e677a"/><rect x="410" y="65" width="148" height="104" rx="4" fill="#f3f3ec" stroke="#9aa8a8" stroke-width="2"/><rect x="410" y="65" width="148" height="20" rx="3" fill="#557787"/><g fill="#b0bec0">'+Array.from({length:21},(_,i)=>'<rect x="'+(420+i%7*19)+'" y="'+(94+Math.floor(i/7)*21)+'" width="14" height="14" rx="2"/>').join('')+'</g><rect x="496" y="115" width="14" height="14" rx="2" fill="#c48f66"/><rect x="439" y="136" width="14" height="14" rx="2" fill="#6c9a8d"/><path d="M62 212H550" stroke="#adb9b8" stroke-width="2"/><rect x="766" y="330" width="60" height="110" rx="2" fill="#a2afb1"/><rect x="759" y="324" width="74" height="10" rx="2" fill="#7c9499"/><g stroke="#66887e" stroke-width="4" fill="#8daa91"><path d="M796 324V266"/><path d="M796 293Q765 261 763 281Q777 310 796 293Z"/><path d="M796 280Q820 250 828 270Q815 291 796 280Z"/></g></g>';
  const furniture=chairs.map(c=>c.back).join('');
  const fronts=chairs.map(c=>c.front).join('');
  const draw=t=>room+decor+furniture+action.draw(t)+fronts;
  globalThis.discussionBenchmark={action,draw};
  // Wide view establishes all participants. Restrained emphasis follows the
  // actual turn boundaries; no fake prices, mouth timing, or route geography.
  const cameras={discussion:[[start,[0,0,1],'smooth'],[second*.6,[-.10,0,1.12],'smooth'],[second,[0,0,1.08],'smooth'],[second+(third-second)*.55,[0,-.03,1.14],'smooth'],[third,[.04,0,1.08],'smooth'],[third+(end-third)*.55,[.10,0,1.12],'smooth'],[end,[0,0,1],'smooth']]};
  return {cameras,scenes:{discussion:{objects:[ctx.dynamic('discussion-world','0 0 900 600',draw,50,50,100,2,{plate:'exact',flat:true})]}}};
 }
};
