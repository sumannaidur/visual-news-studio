// Original authored Paper assets. Local coordinates and anchors are in projected artwork units.
// No external media, global dependencies or filters. One unique namespace per visible instance.
export function craftArtwork(kind,{id=kind,variant='round',width=720,height=1160,phase=0}={}){
 const fail=m=>{throw Error('craft-artwork: '+m)};
 if(typeof id!=='string'||!(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/).test(id))fail('invalid namespace');
 if(!Number.isFinite(phase)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)fail('invalid geometry');
 const f=n=>String(+n.toFixed(3)), P=n=>id+'-'+n;
 const grad=(n,stops,x1='0%',y1='0%',x2='100%',y2='0%')=>'<linearGradient id="'+P(n)+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'">'+stops.map(([o,c])=>'<stop offset="'+o+'%" stop-color="'+c+'"/>').join('')+'</linearGradient>';
 const radial=(n,stops)=>'<radialGradient id="'+P(n)+'" cx="32%" cy="25%" r="85%">'+stops.map(([o,c])=>'<stop offset="'+o+'%" stop-color="'+c+'"/>').join('')+'</radialGradient>';
 const paint=n=>'url(#'+P(n)+')';
 const defs=s=>'<defs>'+s+'</defs>';
 const group=(x,y,s)=>'<g transform="translate('+f(x)+' '+f(y)+')">'+s+'</g>';
 const path=(d,fill,stroke='none',sw=1)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linejoin="round" stroke-linecap="round"/>';
 const line=(d,stroke,sw=1,opacity=1)=>'<path d="'+d+'" fill="none" stroke="'+stroke+'" stroke-width="'+sw+'" stroke-linecap="round" opacity="'+opacity+'"/>';
 const ell=(x,y,rx,ry,fill,extra='')=>'<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(rx)+'" ry="'+f(ry)+'" fill="'+fill+'" '+extra+'/>';
 const rect=(x,y,w,h,fill,extra='')=>'<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" fill="'+fill+'" '+extra+'/>';
 const wood=()=>grad('wood',[[0,'#96704b'],[25,'#d6ae79'],[58,'#b58b56'],[100,'#79523b']]);
 const clay=()=>grad('clay',[[0,'#783f31'],[16,'#ac5f43'],[38,'#e0a16b'],[65,'#b86b48'],[100,'#6e392e']]);
 const metal=()=>grad('steel',[[0,'#56646a'],[17,'#a0acae'],[34,'#e2e5dd'],[48,'#b5c3c4'],[70,'#76888b'],[88,'#d2dbd9'],[100,'#536469']]);
 const out=(body,anchors,bounds)=>({kind,body,anchors,bounds});
 if(kind==='jar'){
  const forms={round:{rim:-108,neck:20,r:59,d:'M-20 -108 L-23 -87 C-48 -82 -63 -56 -59 -34 C-56 -16 -43 -4 -26 0 L26 0 C43 -4 56 -16 59 -34 C63 -56 48 -82 23 -87 L20 -108 Z'},tall:{rim:-128,neck:23,r:44,d:'M-23 -128 L-20 -105 C-41 -96 -48 -70 -43 -31 Q-40 -9 -25 0 L25 0 Q40 -9 43 -31 C48 -70 41 -96 20 -105 L23 -128 Z'},bowl:{rim:-55,neck:61,r:63,d:'M-61 -55 Q-58 -18 -24 0 H24 Q58 -18 61 -55Z'}};
  const a=forms[variant];if(!a)fail('unknown vessel profile');
  let body=defs(clay()+grad('rim',[[0,'#773b2c'],[45,'#ecb48a'],[100,'#a25941']]))+path(a.d,paint('clay'),'#663c31',1.3);
  body+=ell(0,a.rim,a.neck,6,paint('rim'),'stroke="#753f31" stroke-width="1.3"')+ell(0,a.rim-.5,a.neck*.79,3.6,'#432a25');
  if(variant!=='bowl')body+=line('M-'+f(a.r*.86)+' -37 Q0 -24 '+f(a.r*.86)+' -37','#edd1a3',1.6,.73)+line('M-'+f(a.r*.88)+' -43 Q0 -29 '+f(a.r*.88)+' -43','#793f33',1,.55)+line('M-'+f(a.r*.63)+' -63 Q-'+f(a.r*.85)+' -43 -'+f(a.r*.65)+' -22','#f2c193',3,.44);
  else body+=line('M-51 -42 Q0 -28 51 -42','#efd4ac',1.5,.66);
  return out(body,{bottom:[0,0],rim:[0,a.rim],grip:[a.r*.78,-30]},[-a.r-3,a.rim-8,a.r+3,1]);
 }
 if(kind==='bench'||kind==='shelf'){
  let body=defs(wood()+grad('edge',[[0,'#b89565'],[60,'#835e41'],[100,'#503f32']]));
  if(kind==='bench'){
   body+=path('M-118 6 L-108 164 L-90 164 L-86 6 M91 5 L100 164 L118 164 L123 5',paint('wood'),'#604834',1.6);
   body+=path('M-99 119 L107 119 L107 133 L-98 133Z','#866345','#604834')+path('M-133 -4 L-100 -29 L137 -29 L111 -4Z','#dbb782','#886545',1.4)+path('M-133 -4 H111 V15 H-133Z',paint('edge'),'#604834',1.2)+path('M111 -4 L137 -29 V-10 L111 15Z','#74533d','#604834');
   for(let i=0;i<5;i++)body+=line('M'+(-109+i*42)+' -5 l25 -19','#ad8255',.85,.7);
   body+=line('M-125 3 H100','#efcf9c',1,.65)+line('M-122 9 H101','#5e4534',.9,.7);
   return out(body,{top:[0,-13],left:[-72,-13],right:[72,-13],floor:[0,164]},[-134,-30,138,165]);
  }
  body+=path('M-115 -221 H-101 V0 H-115Z M101 -221 H115 V0 H101Z',paint('wood'),'#594333',1.2);
  for(const y of [-172,-91,-10]){
   body+=path('M-112 '+y+' l18 -13 H127 l-15 13Z','#c9a16e','#7b583c')+rect(-112,y,224,11,paint('edge'))+line('M-104 '+(y+2)+' H105','#f0c58a',1,.5);
  }
  body+=path('M-107 -221 H110 V-211 H-107Z','#7d583e');
  return out(body,{floor:[0,0],topLeft:[-64,-180],topRight:[57,-180],middleLeft:[-64,-99],middleRight:[57,-99],bottomLeft:[-64,-18],bottomRight:[57,-18]},[-116,-222,128,1]);
 }
 if(kind==='wheel'){
  let body=defs(wood()+grad('disk',[[0,'#c6ad83'],[30,'#a58b66'],[100,'#6f5842']]));
  body+=ell(0,-5,88,14,'#6b5140','opacity=".2"')+path('M-37 -73 L-49 -7 Q0 6 49 -7 L37 -73Z',paint('wood'),'#604633',1.5)+ell(0,-74,116,28,'#554231')+path('M-116 -87 Q0 -54 116 -87 V-74 Q0 -37 -116 -74Z','#75543b','#513e30',1.6)+ell(0,-87,116,27,paint('disk'),'stroke="#594735" stroke-width="1.3"')+ell(0,-87,25,7,'#bca57b','stroke="#725d46" stroke-width="1"');
  for(let i=0;i<12;i++){const a=(phase+i/12)*Math.PI*2;body+=ell(Math.cos(a)*92,-87+Math.sin(a)*20,3,1.3,'#594936','opacity=".78"')}
  body+=line('M-104 -83 Q-54 -60 44 -66','#e6cb9d',1.6,.5);
  return out(body,{floor:[0,0],top:[0,-87],rim:[111,-87]},[-117,-115,117,10]);
 }
 if(kind==='kiln'){
  let body=defs(radial('brick',[[0,'#cc9a69'],[38,'#ae7851'],[100,'#714d3a']])+radial('inside',[[0,'#e7a158'],[48,'#9a4b32'],[100,'#2d2423']]));
  body+=path('M-110 0 L-106 -53 C-105 -107 -62 -150 0 -150 C62 -150 104 -104 107 -52 L112 0Z',paint('brick'),'#644634',1.5);
  for(let i=0;i<6;i++){const y=-12-i*20;const half=Math.sqrt(Math.max(0,110*110-(y+38)*(y+38)*.72));body+=line('M'+f(-half*.91)+' '+y+' Q0 '+(y+12)+' '+f(half*.91)+' '+y,'#684936',1,.43);for(let j=-2;j<=2;j++){const x=j*33+(i%2?15:0);if(Math.abs(x)<half*.84)body+=line('M'+x+' '+(y-12)+' l-2 12','#684936',.9,.37)}}
  body+=path('M-45 0 V-44 Q-45 -87 0 -87 Q45 -87 45 -44 V0Z','#4d362b','#5d3d2e',2)+path('M-32 0 V-42 Q-32 -70 0 -70 Q32 -70 32 -42 V0Z',paint('inside'))+path('M-32 -14 H32 V-7 H-32Z','#614131')+line('M-96 -43 C-98 -94 -57 -135 -15 -139','#e6b789',3,.52);
  return out(body,{floor:[0,0],opening:[0,-38],hearth:[0,-14],vent:[0,-150]},[-113,-152,113,1]);
 }
 if(kind==='kettle'){
  let body=defs(metal()+grad('lid',[[0,'#62716e'],[42,'#dfe5de'],[100,'#788d8d']]));
  body+=path('M-36 -78 C-52 -112 -29 -132 4 -132 C37 -132 53 -110 44 -78', 'none','#524036',10)+line('M-35 -88 C-38 -113 -19 -124 3 -124 Q29 -123 35 -95','#ac8360',2.7,.85);
  body+=path('M-45 -52 C-68 -48 -72 -67 -89 -80 L-95 -76 C-79 -53 -75 -25 -45 -22Z',paint('steel'),'#5b6665',1.5)+path('M-42 -74 Q-58 -49 -54 -24 Q-51 -4 -35 0 H35 Q51 -4 54 -24 Q58 -49 42 -74Z',paint('steel'),'#566361',1.5);
  body+=ell(0,-74,43,9,paint('lid'),'stroke="#65716b" stroke-width="1.2"')+path('M-11 -83 V-91 Q0 -98 11 -91 V-83Z','#534b3c','#3c3f36')+line('M-43 -56 Q-53 -34 -42 -16','#eff1dc',3,.75)+line('M-31 -4 H32','#586e70',1.4,.8);
  return out(body,{bottom:[0,0],handle:[3,-130],spout:[-94,-77]},[-97,-139,56,1]);
 }
 if(kind==='cup'){
  let body=defs(grad('cup',[[0,'#9c9f90'],[30,'#f4e8ca'],[65,'#dfd2b4'],[100,'#aead9b']]));
  body+=path('M18 -39 C47 -48 50 -13 25 -12 L20 -18 C39 -18 39 -36 22 -32Z',paint('cup'),'#948c74',1.4)+path('M-26 -48 L-21 -8 Q-18 0 -11 0 H11 Q18 0 21 -8 L26 -48Z',paint('cup'),'#948c74',1.1)+ell(0,-48,26,7,'#e9dcc3','stroke="#948c74" stroke-width="1"')+ell(0,-47,21,4.7,variant==='empty'?'#b7af98':'#9b6138')+line('M-21 -38 L-17 -13','#fffae4',2,.75);
  return out(body,{bottom:[0,0],handle:[34,-29],rim:[0,-48]},[-27,-56,47,1]);
 }
 if(kind==='stove'){
  let body=defs(metal());
  body+=path('M-64 -13 L-55 -45 H55 L64 -13Z','#536360','#354743',1.3)+path('M-64 -13 H64 V0 H-64Z',paint('steel'),'#465453',1.3)+ell(0,-38,37,9,'#1f302e','stroke="#9ca7a1" stroke-width="1.5"')+ell(0,-38,24,5,'#65726b')+path('M-34 -42 l-11 -3 M34 -42 l11 -3 M0 -44 v-6','none','#394441',4);
  if(variant==='lit')for(let i=0;i<7;i++){const x=-24+i*8;body+=path('M'+(x-3)+' -37 q-3 -9 3 -18 q7 12 3 18Z',i%2?'#f9bc57':'#84b9d5')}
  body+=ell(44,-6,7,4,'#283d3c');
  return out(body,{bottom:[0,0],top:[0,-44],knob:[44,-6]},[-65,-56,65,1]);
 }
 if(kind==='sack'){
  let body=defs(radial('cloth',[[0,'#e3c398'],[60,'#ae8b60'],[100,'#816746']]));
  body+=path('M-20 -88 Q0 -92 20 -88 L15 -75 Q38 -53 42 -14 Q41 0 24 0 H-24 Q-41 0 -42 -14 Q-38 -54 -15 -75Z',paint('cloth'),'#775d43',1.3)+line('M-16 -76 Q0 -71 16 -76','#69503a',3)+line('M-23 -58 Q-35 -37 -26 -14 M20 -62 Q33 -34 26 -11','#f0d7a9',1.7,.45);
  for(let i=0;i<9;i++)body+=line('M-'+(25-i*3)+' -'+(22+i*4)+' l24 2','#735e46',.6,.23);
  return out(body,{bottom:[0,0],tie:[0,-76]},[-43,-93,43,1]);
 }
 if(kind==='workshop'||kind==='tea-stall'){
  const tea=kind==='tea-stall',W=width,H=height,wall=H*.53;
  let body=defs(grad('wall',[[0,tea?'#e2cbb0':'#e7c99d'],[55,tea?'#c2bda0':'#b99060'],[100,'#8b6d50']],'0%','0%','100%','100%')+grad('ground',[[0,'#a68b69'],[42,'#cbb08a'],[100,'#8b6e50']],'0%','0%','0%','100%')+grad('sun',[[0,'#f5e2a7'],[100,'#bfceab']],'0%','0%','0%','100%'));
  body+=rect(0,0,W,H,paint('wall'))+rect(0,wall,W,H-wall,paint('ground'));
  // open side gives spatial context; layered foliage behind structure
  const wx=W*.64,wy=H*.13,ww=W*.29,wh=H*.32;
  body+=rect(wx-8,wy-8,ww+16,wh+16,'#806045')+rect(wx,wy,ww,wh,paint('sun'));
  body+=path('M'+f(wx)+' '+f(wy+wh*.65)+' Q'+f(wx+ww*.3)+' '+f(wy+wh*.25)+' '+f(wx+ww*.6)+' '+f(wy+wh*.63)+' Q'+f(wx+ww*.83)+' '+f(wy+wh*.34)+' '+f(wx+ww)+' '+f(wy+wh*.56)+' V'+f(wy+wh)+' H'+f(wx)+'Z','#889a73');
  body+=path('M'+f(wx)+' '+f(wy+wh*.8)+' Q'+f(wx+ww*.38)+' '+f(wy+wh*.54)+' '+f(wx+ww*.7)+' '+f(wy+wh*.82)+' L'+f(wx+ww)+' '+f(wy+wh*.62)+' V'+f(wy+wh)+' H'+f(wx)+'Z','#627b59');
  body+=rect(wx-10,wy+wh,ww+20,8,'#bd9462')+rect(wx+ww*.5-3,wy,6,wh,'#a88459');
  body+=path('M0 0 H'+W+' V'+f(H*.075)+' L0 '+f(H*.115)+'Z','#6e4e36')+path('M0 '+f(H*.067)+' L'+W+' '+f(H*.035)+' V'+f(H*.06)+' L0 '+f(H*.09)+'Z','#ba9161');
  for(let i=0;i<5;i++){const x=W*i/4;body+=path('M'+f(x-7)+' 0 L'+f(x+38)+' 0 L'+f(x+22)+' '+f(H*.09)+' L'+f(x-19)+' '+f(H*.11)+'Z','#795639')}
  body+=rect(W*.04,H*.07,13,H*.49,'#846143')+rect(W*.04+2,H*.07,3,H*.48,'#c69a67');
  body+=rect(0,wall-12,W,12,'#91704c');
  // perspective floor joints, restrained worn marks and a soft local light patch
  for(let i=-3;i<=5;i++)body+=line('M'+f(W*.54+i*W*.09)+' '+f(wall)+' L'+f(W*.54+i*W*.42)+' '+f(H),'#846b53',1.3,.27);
  for(const p of [.12,.3,.56,.88])body+=line('M0 '+f(wall+(H-wall)*p)+' H'+W,'#856e53',1,.24);
  body+=path('M'+f(wx+10)+' '+f(wy+wh)+' L'+f(wx+ww-5)+' '+f(wy+wh)+' L'+f(W*.98)+' '+f(H*.83)+' L'+f(W*.34)+' '+f(H*.83)+'Z','#f4d89d') .replace('/>',' opacity=".14"/>');
  for(let i=0;i<26;i++){const x=((i*97+41)%701)/701*W,y=wall+((i*53+19)%311)/311*(H-wall);body+=line('M'+f(x)+' '+f(y)+' l'+(4+i%9)+' -1','#645742',.75,.19)}
  if(tea){body+=path('M0 '+f(H*.11)+' H'+f(W*.6)+' L'+f(W*.56)+' '+f(H*.18)+' H0Z','#58756c');for(let i=0;i<5;i++)body+=rect(i*W*.12,H*.11,W*.055,H*.06,'#d9c8a6');body+=line('M'+f(W*.11)+' '+f(H*.25)+' H'+f(W*.49),'#684e39',4);for(let i=0;i<4;i++){const x=W*(.13+i*.1);body+=line('M'+f(x)+' '+f(H*.25)+' v20','#725b40',1.7)+ell(x,H*.25+27,7,12,'#adb8ad','stroke="#63726b" stroke-width="1"')}}
  else {body+=rect(W*.11,H*.18,W*.4,H*.022,'#856447');for(let i=0;i<4;i++){const x=W*(.15+i*.096);body+=line('M'+f(x)+' '+f(H*.202)+' v34','#5d503b',2.8)+path('M'+f(x-9)+' '+f(H*.202+33)+' q9 -9 18 0 l-3 8 h-12Z','#ad8c5b','#68543c')}}
  return out(body,{floor:[W*.5,H*.88],rearFloor:[W*.5,wall]},[0,0,W,H]);
 }
 fail('unknown component '+kind);
}
