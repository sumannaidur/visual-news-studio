// Synthetic performance fixture. Distinct walk and seated shots; not continuous
// walk-to-sit choreography, not artwork to copy into new productions.
globalThis.paperTopic={
 presentation:{mode:'full-bleed'},stageLayout:'final',
 shots:[{id:'walk',scene:'walk'},{id:'talk',scene:'talk'}],
 css:'.piece-art{filter:none}',
 build(ctx){
  const P=globalThis.paperConstruction;
  const actor=P.person({height:390,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',hairstyle:'swept',yaw:25,refined:true});
  const walker=P.person({height:390,skin:'#b98059',hair:'#293334',shirt:'#567f77',trousers:'#3d505c',shoes:'#313c3e',hairstyle:'swept',view:'profile',facing:1,refined:true});
  const other=P.person({height:365,build:.9,face:1.1,skin:'#d2a17e',hair:'#533c32',shirt:'#826569',trousers:'#5c574a',shoes:'#333333',hairstyle:'cropped',yaw:-25,refined:true});
  const room=P.interior({width:900,height:600,floorY:440,wall:'#dce1d4',floor:'#b5b7a9',trim:'#778d85',window:{x:580,y:65,w:245,h:175},lightingId:'performance-room'});
  const walk=P.compileAction(ctx,{verb:'walk',shot:'walk',anchors:{start:'walk-start',end:'walk-end'},params:{actor:walker,origin:[260,522],distance:150,steps:4}});
  const chairs=[P.chair({x:300,seatY:400,ground:522,width:100,backHeight:95,wood:'#b18459',frame:'#5a6a66'}),P.chair({x:570,seatY:400,ground:522,width:100,backHeight:95,wood:'#b18459',frame:'#5a6a66'})];
  const people=[{id:'one',actor,seat:P.seated({actor,...chairs[0],stance:1.05})},{id:'two',actor:other,seat:P.seated({actor:other,...chairs[1],stance:1.05})}];
  const talk=P.compileAction(ctx,{verb:'conversation',shot:'talk',anchors:{start:'talk-start',end:'talk-end'},params:{people,turns:[{speaker:'one',start:ctx.cue('first-turn'),end:ctx.cue('second-turn')},{speaker:'two',start:ctx.cue('second-turn'),end:ctx.cue('talk-end')}]}});
  const walkDraw=t=>room+walk.draw(t);
  const talkDraw=t=>room+chairs.map(x=>x.back).join('')+talk.draw(t)+chairs.map(x=>x.front).join('');
  globalThis.performanceBenchmark={walk,talk,walkDraw,talkDraw};
  return {scenes:{walk:{objects:[ctx.dynamic('walking','0 0 900 600',walkDraw,50,50,100,2,{plate:'exact',flat:true})]},talk:{objects:[ctx.dynamic('conversation','0 0 900 600',talkDraw,50,50,100,2,{plate:'exact',flat:true})]}}};
 }
};
