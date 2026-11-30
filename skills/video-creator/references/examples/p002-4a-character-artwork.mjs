// Original editable candidate artwork. Fixed shallow frontal projection, not a general anatomy model.
export function characterArtwork(art,{identity="cook",mode="finished"}={}){
 if(!["cook","maker"].includes(identity)||!["finished","neutral"].includes(mode))throw Error("unknown character variant");
 const actor=art.characterRig({height:600,proportions:{torso:.285,neck:.035,head:.15,shoulder:.115,hip:.066,upperArm:.155,forearm:.14,hand:.064,thigh:.22,shin:.22,foot:.082,ankle:.044}});
 const d=actor.dimensions,neutral=mode==="neutral",alternate=identity==="maker";
 const palette=alternate?{skin:"#a97551",skinLight:"#c59169",skinShade:"#87563d",hair:"#302a2c",hairLight:"#5c4943",shirt:"#658d83",shirtLight:"#91b0a0",shirtShade:"#3c665e",pants:"#535967",pantsLight:"#78808c",shoe:"#483c38",ink:"#42342e",eye:"#f4e6d2",mouth:"#8c4f46"}:{skin:"#cc956e",skinLight:"#e6b48a",skinShade:"#a66d51",hair:"#332b32",hairLight:"#66504c",shirt:"#bc6c4e",shirtLight:"#e0a17a",shirtShade:"#934a3b",pants:"#536e79",pantsLight:"#83a1a3",shoe:"#443c37",ink:"#523831",eye:"#f9ecda",mouth:"#a65c53"};
 const grey={skin:"#b4b6b2",skinLight:"#d2d3cf",skinShade:"#8c908d",hair:"#686e71",hairLight:"#909598",shirt:"#a0a5a7",shirtLight:"#c1c6c7",shirtShade:"#777e81",pants:"#848b90",pantsLight:"#adb2b4",shoe:"#63696b",ink:"#454b4c",eye:"#eeeeea",mouth:"#777879"};
 const c=k=>(neutral?grey:palette)[k];
 const p=(path,fill)=>'<path d="'+path+'" fill="'+c(fill)+'"/>';
 const l=(path,stroke,w=1.8)=>'<path d="'+path+'" fill="none" stroke="'+c(stroke)+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
 const e=(x,y,rx,ry,k)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+c(k)+'"/>';
 const group=(s,scaleX,scaleY=scaleX)=>'<g transform="scale('+scaleX+' '+scaleY+')">'+s+'</g>';
 const U=d.upperArm,F=d.forearm,T=d.thigh,S=d.shin,H=d.hand,A=d.ankle,W=d.foot,B=d.torso,N=d.neck,head=d.head;
 // The reference paths use local joint origins; lengths are adapted only at construction time.
 const headArt=(expression)=>{
   let face=alternate?
    p("M-36 -49C-43 -73 -27 -93 0 -92C26 -92 39 -75 36 -48L31 -23Q26 -6 8 -1Q-9 4 -25 -11Q-39 -23 -36 -49Z","skin"):
    p("M-35 -48C-41 -71 -28 -91 -1 -93C25 -95 40 -73 36 -47L31 -23Q24 -5 7 0Q-9 2 -23 -10Q-38 -25 -35 -48Z","skin");
   face+=p("M17 -87Q36 -75 36 -48L31 -23Q24 -5 7 0Q20 -15 22 -30L25 -53Z","skinShade")+p("M-29 -64Q-20 -79 -3 -76Q-19 -64 -22 -46L-26 -30Q-32 -42 -29 -64Z","skinLight");
   face+=p("M-34 -46Q-46 -50 -42 -35Q-39 -24 -32 -29Z","skin")+l("M-39 -40Q-34 -41 -35 -33","skinShade",1.5);
   face+=p("M35 -47Q43 -48 40 -36Q38 -27 32 -29Z","skinShade");
   if(alternate){
     face+=p("M-41 -46Q-50 -70 -33 -84Q-29 -99 -10 -94Q8 -105 24 -94Q44 -91 43 -69L35 -45L28 -65Q9 -62 -7 -76Q-21 -60 -34 -61Z","hair");
     face+=l("M-31 -80Q-14 -94 0 -86M5 -88Q23 -95 34 -81","hairLight",3);
   }else{
     face+=p("M-36 -55Q-50 -76 -27 -92Q-5 -106 21 -94Q41 -85 43 -63L35 -43L28 -67Q13 -69 4 -80Q-15 -60 -34 -60Z","hair");
     face+=p("M-40 -53Q-51 -42 -49 -23Q-48 -8 -61 -3Q-39 1 -32 -18L-32 -48Z","hair");
     face+=l("M-32 -80Q-13 -98 5 -88M8 -86Q27 -84 35 -71M-43 -43Q-43 -24 -52 -13","hairLight",2.7);
   }
   face+=l("M-26 -55Q-18 -59 -10 -55M7 -55Q15 -59 24 -54","hair",2.6);
   face+=p("M-26 -46Q-18 -52 -10 -46Q-18 -40 -26 -46Z M7 -46Q16 -52 24 -45Q16 -39 7 -46Z","eye");
   face+=e(-17,-46,2.9,3.7,"ink")+e(17,-46,2.9,3.7,"ink");
   face+=l("M2 -46Q0 -38 -3 -31Q1 -28 6 -31","skinShade",2);
   face+=expression==="attentive"?l("M-9 -18Q2 -12 13 -20","mouth",2.3):l("M-9 -18Q2 -16 12 -19","mouth",2.1);
   face+=l("M-8 -8Q2 -5 11 -9","skinShade",1.3);
   return group(face,head/92);
 };
 function upper(near){
  const shape="M-19 -12C-30 0 -28 20 -23 39L-15 92Q0 103 15 92L22 41C27 15 23 -7 12 -13Q-2 -19 -19 -12Z";
  return group(p(shape,near?"shirt":"shirtShade")+p("M-18 -9Q-27 19 -15 63L-8 88L-15 92L-23 39Q-30 8 -18 -9Z",near?"shirtShade":"shirt")+l("M-9 75Q1 82 12 77","shirtLight",2),U/93);
 }
 function fore(near){
  return group(p("M-16 -9Q0 -17 16 -9C21 6 15 34 12 49L10 84Q0 90 -10 84L-13 49C-20 19 -21 3 -16 -9Z",near?"skin":"skinShade")+p("M-15 -4Q-21 16 -12 51L-9 80L-4 84L-7 44Q-12 18 -8 -8Z",near?"skinShade":"skin")+l("M8 12Q11 29 7 44","skinLight",2),F/84);
 }
 function hand(side){
  // Palm and four visible finger ends plus thumb are one authored silhouette. Grip is local (0,H/2).
  const body=p("M-9 -5L9 -5Q13 1 13 8L18 14Q21 19 17 22Q15 23 10 19L11 29Q11 35 7 36Q4 37 3 31L2 37Q0 41 -3 37L-4 31Q-6 39 -9 35L-10 28Q-14 33 -16 28L-16 18Q-15 9 -10 4Z","skin")+p("M-9 -3L-8 12Q-12 18 -11 27L-7 32L-10 28Q-14 33 -16 28L-16 18Q-15 9 -10 4Z","skinShade")+l("M-5 17L-4 29M2 17L3 29M8 18L8 27M8 10Q3 8 -1 11","skinShade",1.3);
  return group(body,(side==="left"?1:-1)*H/38,H/38);
 }
 function leg(near,lower){
  const length=lower?S:T,shape=lower?"M-20 -8Q0 -17 20 -8C27 10 18 44 14 67L11 132Q0 138 -12 132L-16 77Q-23 37 -20 -8Z":"M-28 -11Q0 -24 27 -11C31 19 23 58 19 84L20 132Q0 144 -20 132L-23 85Q-34 32 -28 -11Z";
  return group(p(shape,near?"pants":"pantsLight")+p(lower?"M-20 -8Q-23 37 -16 77L-12 132L-5 135L-8 70Q-17 21 -13 -10Z":"M-28 -11Q-34 32 -23 85L-20 132L-9 136L-12 81Q-20 28 -16 -15Z","pants")+l(lower?"M9 24Q13 48 7 70M-9 120Q1 116 9 121":"M10 12Q19 46 11 74M-15 112Q0 105 13 111","pantsLight",2.3),length/132);
 }
 function shoe(side){
  const sign=side==="left"?1:-1;
  return group(p("M-13 -7L11 -7Q18 2 26 7L45 12Q51 16 49 24H-17Q-21 12 -13 -7Z","shoe")+p("M-17 20H49V24H-17Z","ink")+l("M4 4Q17 10 34 12","pantsLight",2),sign*W/49,A/24);
 }
 function build(expression){
  const parts={pelvis:group(p("M-46 -15Q0 -26 46 -15L52 28Q0 42 -52 28Z","pants"),d.hip/40),torso:group(p("M-69 -151Q-52 -172 -24 -170L-13 -153Q0 -143 13 -153L24 -170Q52 -173 69 -151C72 -123 58 -93 54 -62L63 -3Q0 18 -63 -3L-54 -62Q-74 -117 -69 -151Z","shirt")+p("M35 -165Q57 -166 69 -151C72 -123 58 -93 54 -62L63 -3L44 4L35 -60Q51 -112 35 -165Z","shirtShade")+p("M-28 -170L-13 -153Q0 -143 13 -153L28 -170L22 -143Q0 -128 -22 -143Z","shirtLight")+l("M-48 -120Q-35 -85 -44 -53M-29 -21Q0 -10 30 -20M41 -92Q34 -78 42 -62","shirtLight",2.5),d.shoulder/69,B/170),
    neck:group(p("M-15 3L-15 -24Q0 -32 15 -24L15 3Q0 9 -15 3Z","skin")+p("M6 -25L15 -24V3L6 5Z","skinShade"),N/24),
    head:headArt(expression)};
  for(const side of ["right","left"]){const near=side==="left";parts[side+"-upper-arm"]=upper(near);parts[side+"-forearm"]=fore(near);parts[side+"-hand"]=hand(side);parts[side+"-thigh"]=leg(near,false);parts[side+"-shin"]=leg(near,true);parts[side+"-foot"]=shoe(side);}
  return parts;
 }
 const order=["right-thigh","right-shin","right-foot","left-thigh","left-shin","left-foot","pelvis","right-upper-arm","right-forearm","right-hand","neck","torso","head","left-upper-arm","left-forearm","left-hand"];
 const ground=780,root=[330,ground-d.thigh-d.shin-d.ankle];
 function pose(name){
  if(!["rest","gesture"].includes(name))throw Error("unknown pose");
  return {pelvis:{offset:root.slice()},"right-upper-arm":{angle:12},"right-forearm":{angle:-5},"right-hand":{angle:-7},"left-upper-arm":{angle:name==="rest"?-12:-35},"left-forearm":{angle:name==="rest"?5:-85},"left-hand":{angle:name==="rest"?7:10}};
 }
 return {actor,dimensions:{...d},order,ground,pose,parts:build,draw(name){return actor.draw(pose(name),build(name==="gesture"?"attentive":"rest"),order)}};
}
