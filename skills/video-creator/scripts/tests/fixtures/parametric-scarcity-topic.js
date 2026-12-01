// Illustrative quantities, not observed booking data or an airline pricing model.
(() => {
 const {sym}=globalThis.techShotArt;
 globalThis.techTopic={
  presentation:{mode:'full-bleed',theme:'visual-news'},
  shots:[{id:'scarcity',scene:'seat-scarcity'}],css:globalThis.techKit.css+'\n.piece-art{filter:none}',
  symbols(){
   const person='<circle cx="30" cy="16" r="11" fill="#35677d"/><path d="M13 58V43Q13 30 30 30Q47 30 47 43V58H40V86H32V59H28V86H20V58Z" fill="#35677d"/>';
   const seat='<rect x="8" y="8" width="64" height="61" rx="12" fill="#d4e1e4" stroke="#486878" stroke-width="3"/><rect x="4" y="48" width="72" height="29" rx="8" fill="#a4bbc1" stroke="#486878" stroke-width="3"/><path d="M14 77V92M66 77V92" stroke="#486878" stroke-width="5"/>';
   return sym('scarcity-bg','0 0 900 600','<rect width="900" height="600" fill="#f0f4f3"/><rect x="60" y="70" width="780" height="450" rx="24" fill="#ffffff" stroke="#c8d7d9" stroke-width="2"/><path d="M105 318H795" stroke="#d1dfe0" stroke-width="2" stroke-dasharray="8 7"/>')
      +sym('scarcity-person','0 0 60 92',person)+sym('scarcity-seat','0 0 80 100',seat);
  },
  build(ctx){
   const {P,plate,motion}=ctx,{key,track}=motion;
   const start=ctx.cue('scarcity-start'),end=ctx.shot('scarcity').end,moveEnd=start+(end-start)*.64;
   const safe=ctx.safe??{left:6,right:94,top:7,bottom:90};
   const labelWidth=Math.min(64,safe.right-safe.left-8);
   const objects=[plate('scarcity-board','scarcity-bg',0,'exact'),
    P('scarcity-label',null,50,safe.top+11,labelWidth,4,{label:'Example: 4 seats',labelStyle:'plain'}),
    P('scarcity-wait-label',null,50,safe.bottom-12,labelWidth,4,{label:'6 travellers, 2 left waiting',labelStyle:'plain'})];
   const seats=[29,43,57,71],people=[20,32,44,56,68,80];
   seats.forEach((x,i)=>objects.push(P('seat-'+i,'scarcity-seat',x,39,8.5,2,{flat:true})));
   people.forEach((x,i)=>{
    const id='traveller-token-'+i;objects.push(P(id,'scarcity-person',x,66,5.3,3,{flat:true}));
    const dx=i<4?(seats[i]-x)/100:0,dy=i<4?-.27:0;
    track(id,[key(start,[0,0,0,1,1]),key(start+(end-start)*.12,[0,0,0,1,1]),key(moveEnd,[dx,dy,0,1,1],'smooth'),key(end,[dx,dy,0,1,1])]);
   });
   return {scenes:{'seat-scarcity':{objects}},cameras:{scarcity:[key(start,[0,0,1]),key(end,[0,0,1])]}};
  }
 };
})();
