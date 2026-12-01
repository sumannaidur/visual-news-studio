// Authentic historical context only: not pricing data or occupancy evidence.
(() => {
 const {sym}=globalThis.techShotArt,K=globalThis.docKit;
 globalThis.documentaryTopic={
  presentation:{mode:'full-bleed',theme:'visual-news'},
  shots:[{id:'cabin',scene:'cabin-photo'}],
  css:K.css+'\n.piece-art{filter:none}',
  symbols(){
   const a=K.asset('cabin-context');
   if(a.meta.authenticity!=='authentic'||a.meta.evidence!==true||!a.meta.claimIds.includes('cabin-context-2016'))throw Error('reviewed cabin context required');
   return sym('cabin-bg','0 0 900 600','<rect width="900" height="600" fill="#101923"/>')
    +sym('cabin-original','0 0 3264 1840',K.art.photo('cabin-context',3264,1840,{fit:'meet'}));
  },
  build(ctx){
   const {P,plate,motion}=ctx,{key,track}=motion;
   const start=ctx.cue('cabin-start'),end=ctx.shot('cabin').end;
   const safe=ctx.safe;
   const objects=[plate('cabin-backdrop','cabin-bg',0,'exact'),
    P('cabin-photo','cabin-original',50,43,76,2,{flat:true,required:true,docAsset:'cabin-context'}),
    P('cabin-credit',null,50,safe.bottom-8,Math.min(82,safe.right-safe.left-6),4,{label:'Finnair A350, 2016 · SeppVei / CC0',labelStyle:'provenance'})];
   track('cabin-photo',[key(start,[0,0,0,1,1]),key(end,[0,0,0,1.025,1],'smooth')]);
   return {scenes:{'cabin-photo':{objects}},cameras:{cabin:[key(start,[0,0,1]),key(end,[0,0,1])]}};
  }
 };
})();
