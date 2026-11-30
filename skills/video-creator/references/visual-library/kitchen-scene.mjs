// Original editable scene artwork. All coordinates refer to a 720 x 1160 design space.
// Fixed-view stylized reconstruction; not a generic character or fluid simulation.
export function kitchenScene({shot='establish',progress=0}={}){
 const t=Math.max(0,Math.min(1,progress)), wave=Math.sin(t*Math.PI*4), ease=x=>x*x*(3-2*x);
 const p=(d,f,s='none',w=1)=>`<path d="${d}" fill="${f}" stroke="${s}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
 const r=(x,y,w,h,f,rx=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`;
 const e=(x,y,a,b,f)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"/>`;
 const g=(x,y,s,body)=>`<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
 const ink='#3b4946', teal='#527a70', dark='#30574f', cream='#f5dfb8', clay='#bd765b', skin='#c88c64', shade='#a6664e', lit='#e4af83';
 const defs=`<defs><linearGradient id="ks-wall" x2="0" y2="1"><stop stop-color="#f7e7c8"/><stop offset="1" stop-color="#cdbb9a"/></linearGradient><linearGradient id="ks-steel"><stop stop-color="#647b7d"/><stop offset=".22" stop-color="#ced7cf"/><stop offset=".48" stop-color="#f3eee0"/><stop offset=".74" stop-color="#a4b2ae"/><stop offset="1" stop-color="#587477"/></linearGradient><linearGradient id="ks-glass" x2="0" y2="1"><stop stop-color="#dce6c8"/><stop offset="1" stop-color="#94b9a5"/></linearGradient><linearGradient id="ks-apron"><stop stop-color="#e1b66a"/><stop offset="1" stop-color="#bd8249"/></linearGradient><linearGradient id="ks-water" x2="0" y2="1"><stop stop-color="#8bb4ac"/><stop offset="1" stop-color="#487f83"/></linearGradient></defs>`;
 function jar(x,y,s,body){return g(x,y,s,e(0,46,26,6,'#856c52')+p('M-23 8Q-25 0 -17 -3H17Q25 0 23 8V42Q0 54 -23 42Z',body)+p('M-17 8V39','none','#f8e5bb',3)+r(-23,-7,46,9,'#855d44',3)+r(-12,19,24,12,'#eee1b9',2));}
 function leaves(x,y,s){return g(x,y,s,p('M0 64Q-5 27 -5 0M0 64Q18 34 35 16M0 64Q-27 38 -36 18','none','#486f55',3)+p('M-5 34Q-36 24 -22 0Q3 8 -5 34ZM7 46Q9 14 37 11Q36 37 7 46ZM-10 47Q-42 51 -48 22Q-21 22 -10 47Z','#78936a')+p('M-25 59H26L19 99Q0 108 -19 99Z',clay)+e(0,60,26,6,'#82624c'));}
 function kitchen(){let a=r(0,0,720,1160,'url(#ks-wall)')+r(0,875,720,285,'#b6a78b');
 a+=p('M0 870H720V1160H0Z','#c9b99d');for(let i=-3;i<8;i++)a+=p(`M${360+i*86} 870L${360+i*210} 1160`,'none','#a99b83',2);for(const y of [910,976,1060,1156])a+=p(`M0 ${y}H720`,'none','#a99b83',2);
 a+=r(0,458,720,220,'#d8d4b9');for(let y=458;y<678;y+=55){a+=p(`M0 ${y}H720`,'none','#adaf9a',1.6);for(let x=(y%110===18?0:-42);x<720;x+=85)a+=p(`M${x} ${y}v55`,'none','#b4b4a0',1.5);}
 a+=r(47,77,264,319,'#8d7860',7)+r(58,88,242,291,'url(#ks-glass)',4)+p('M58 266Q110 205 168 257T300 222V379H58Z','#8ca58a')+p('M58 321Q132 268 195 311T300 290V379H58Z','#648772')+e(114,148,25,25,'#f9df9d')+r(170,88,10,291,'#ab9674')+r(58,225,242,9,'#ab9674')+p('M50 88H310V102H50Z','#b99c75')+p('M48 379H309L321 395H39Z','#9b7e5e');
 a+=p('M33 91Q72 111 94 103L85 228Q60 250 34 232Z','#e8be8e')+p('M255 102Q278 111 316 89L316 236Q289 250 263 231Z','#e8be8e')+p('M34 116L49 225M71 110L65 233M304 107L295 231','none','#c89772',3);
 a+=r(346,72,346,220,'#886e53',5)+r(352,78,334,205,'#c4a47c',3);for(let x=360;x<680;x+=110){a+=r(x,88,101,184,'#d8bf96',3)+r(x+7,95,87,170,'#c6aa80',3)+p(`M${x+15} 104v150`,'none','#e6cfaa',2)+r(x+84,166,5,30,ink,2);}
 a+=p('M350 326H688L708 342H329Z','#86664e')+r(337,342,370,9,'#b08b61');a+=jar(389,287,.76,'#b78a57')+jar(442,286,.78,'#a9a27b')+jar(498,285,.8,'#c68e6b')+g(568,306,.8,e(0,0,30,9,'#e1d3a9')+p('M-29 0Q0 45 29 0Z','#e2ce9e')+p('M-22 8Q0 30 22 8','none','#ae9167',2))+leaves(650,243,.72);
 a+=p('M372 390H677','none','#80674d',5);for(let i=0;i<3;i++){let x=430+i*75;a+=p(`M${x} 389v24M${x} 412v45`,'none','#6f7772',4)+e(x,466,12,19,i===1?'#a99373':'#8b9a93');}
 return a;}
 function counter(){let a=p('M286 666L720 616V710L320 758L263 720Z','#a89575')+p('M286 666L720 616V684L320 731L263 700Z','#e5d1a7')+p('M320 731L720 684V1008L320 1048Z',dark)+p('M263 700L320 731V1048L263 1001Z','#42645b');for(let i=0;i<3;i++){let x=334+i*130,y=745-i*15;a+=p(`M${x} ${y}l111 -13v258l-111 12Z`,teal)+p(`M${x+9} ${y+12}l92 -11v231l-92 10Z`,'#60877a')+p(`M${x+93} ${y+85}v38`,'none','#dfc6a0',5);}a+=p('M320 1048L720 1008V1025L320 1065Z','#24463f');return a;}
 function vessel(closed,section=false){let a=e(0,115,146,16,'#61706b');a+=p('M-121 -18H-162Q-179 -18 -179 0V13H-124Z',ink)+p('M121 -18H177Q191 -15 191 -3V12H121Z',ink)+p('M-121 -29Q-133 0 -122 73Q-116 109 0 115Q116 109 122 73Q133 0 121 -29Z','url(#ks-steel)',ink,3)+p('M-110 6Q-119 59 -98 86Q-62 102 -33 103','none','#f3ecda',5)+p('M86 -4Q105 47 93 82','none','#718b86',6)+p('M-103 89Q0 113 103 89','none','#657b7b',3);
 if(section){a+=p('M-103 -24V66Q-96 95 0 100Q96 95 103 66V-24Z','#f1dbb3')+p('M-103 39Q-55 31 0 39T103 39V66Q96 95 0 100Q-96 95 -103 66Z','url(#ks-water)');for(let i=0;i<9;i++){let x=-80+i*20,y=48+12*Math.sin(i*2);a+=p(`M${x-7} ${y-5}l12 -4 8 9 -5 9 -14 -3Z`,i%2?'#c58842':'#7f9959');}for(let i=0;i<10;i++){let z=(t*1.6+i*.113)%1,x=-82+(i*37)%164,y=79-z*35;a+=e(x,y,3+z*5,3+z*5,'#f6edce');}for(let i=0;i<3;i++){let z=(t*.9+i*.31)%1,x=-60+i*60+8*Math.sin(z*5),y=34-z*47;a+=`<g opacity="${(1-z)*.45}">`+p(`M${x} ${y}q-9 -7 0 -16`,'none','#fff4dc',5)+'</g>';}a+=p('M-103 -24V66Q-96 95 0 100Q96 95 103 66V-24','none','#7a8982',6);}
 else a+=e(0,-29,122,28,'#667d7b')+e(0,-27,113,22,closed?'#bbc7bd':'#c49553');
 if(closed){a+=p('M-128 -30Q-100 -61 0 -67Q100 -61 128 -30L125 -17Q0 11 -125 -17Z','url(#ks-steel)',ink,2.6)+p('M-124 -18Q0 4 124 -18','none','#405957',7)+p('M-89 -46Q-25 -65 50 -49','none','#f7f0d8',4)+r(-6,-91,12,27,'#687d78',2)+p('M-15 -96Q0 -106 15 -96L18 -83Q0 -76 -18 -83Z',ink)+r(64,-68,10,12,'#b6654f',4)+p('M78 -36L153 -48Q170 -49 182 -41L183 -31L111 -16Z',ink)+p('M125 -37L172 -42','none','#778c83',3);if(section)a+=p('M-102 -25Q0 -12 102 -25','none','#bd7954',4);}
 return a;}
 function stove(){return p('M-157 -10L126 -32L169 -8L-124 19Z','#7c8882',ink,2)+p('M-124 19L169 -8V30L-124 55Z','#465d59')+p('M-157 -10L-124 19V55L-157 26Z','#304c48')+e(115,15,17,10,'#273e3b')+p('M104 16l16 -5','none','#d4c9aa',3)+e(0,-10,124,24,'#354d49');}
 function steam(x,y,amount=1){let s='';for(let i=0;i<4;i++){let z=(t*.9+i*.23)%1,xx=x+(i-1.5)*26+12*Math.sin(z*5+i),yy=y-z*126;s+=`<g opacity="${(1-z)*.60*amount}">`+p(`M${xx} ${yy}q-21 -16 -7 -33t-3 -29`,'none','#fff4dc',8+z*7)+'</g>';}return s;}
 function person(serving=false){const hand=[392+wave*8,566+wave*4],el=[289,620];let a=e(171,1090,112,18,'#a6987d');
 a+=p('M128 733Q151 726 190 750L194 1036L157 1050L125 1028Z','#536c65')+p('M175 741Q208 728 247 750L239 1039L202 1049L188 1019Z','#425d58')+p('M130 1026Q144 1032 158 1027L168 1061L194 1072Q203 1080 194 1087H121Q115 1069 130 1026Z','#4f4238')+p('M205 1030Q219 1037 238 1031L247 1060L273 1072Q280 1080 270 1087H193Q190 1071 205 1030Z','#4f4238');
 a+=p('M112 469Q157 431 212 449Q252 474 259 531L234 686Q233 744 255 817Q187 853 105 819L119 693Q92 602 95 548Q94 490 112 469Z','#9c5549')+p('M118 486Q105 544 122 611L143 690L132 812L105 819L119 693Q91 602 95 548Q94 505 118 486Z','#7e453f')+p('M164 476L181 507L214 470L233 491L216 536L228 677L248 814Q190 844 133 821L148 683L142 532Z','url(#ks-apron)')+p('M147 533Q185 550 220 536M148 694Q185 707 231 686','none','#f0d098',4)+p('M169 722Q196 735 222 722L226 767Q197 788 171 766Z','#c89758')+p('M162 505L165 521M204 505L211 523','none','#a97343',4);
 a+=p('M149 420L197 418L205 468Q187 488 159 468Z',skin)+p('M179 430L197 418L205 468L188 477Z',shade);
 a+=p('M120 357Q118 314 163 301Q211 293 231 328L237 362L246 380Q251 387 240 392L234 394L235 405Q233 431 208 438Q171 449 144 421L126 392Z',skin)+p('M205 315Q231 329 235 359L246 380Q251 387 240 392L234 394L235 405Q233 431 208 438Q194 442 185 438Q215 421 212 399L215 365Z',shade)+p('M136 339Q155 312 179 318Q151 337 150 371L144 397Q133 375 136 339Z',lit)+p('M126 394Q106 371 113 337Q120 302 162 294Q192 285 217 304Q238 317 237 345Q223 331 209 325Q187 349 149 350L143 393Z','#302c31')+p('M113 351Q92 347 82 366Q74 389 91 406Q108 418 126 401Z','#302c31')+p('M122 333Q138 307 166 308M158 306Q194 294 216 314','none','#69504b',4)+p('M143 385Q131 376 131 390Q136 407 147 402Z',skin)+p('M137 389Q144 387 143 398','none',shade,2)+e(143,404,5,7,'#e7ba68')+p('M211 355Q223 350 230 356','none','#473730',3)+p('M211 366Q221 360 229 366Q221 373 211 366Z','#f6e5cb')+e(224,366,3.2,4,ink)+p('M222 405Q229 408 235 403','none','#87483d',2.5);
 a+=p('M213 488Q239 477 257 500Q273 524 277 564L251 586L222 563L204 521Z','#a66050')+p('M251 574Q268 566 280 581L'+el[0]+' '+(el[1]-14)+'Q326 '+(hand[1]-24)+' '+hand[0]+' '+(hand[1]-9)+'L'+hand[0]+' '+(hand[1]+9)+'Q330 '+(hand[1]+12)+' '+el[0]+' '+(el[1]+11)+'Q270 664 260 643L235 592Z',skin)+p('M252 593Q275 640 289 645Q331 632 '+(hand[0]-7)+' '+(hand[1]+2),'none',shade,5);
 a+=p(`M${hand[0]-5} ${hand[1]-10}q10 -10 20 -3l12 8q5 5 -1 8l-11 -2q8 9 1 11l-10 -5q-8 3 -15 -6Z`,lit,shade,1.4)+p(`M${hand[0]+8} ${hand[1]-2}l10 7m-11 0l9 6`,'none',shade,1.5);
 // Held spoon crosses the palm, not the wrist. Outcome shows a separate serving bowl, not opening a hot cooker.
 const hx=hand[0]+14,hy=hand[1]+3,tx=serving?520+wave*12:489+wave*12,ty=serving?648:584;
 a+=p(`M${hx} ${hy}L${tx} ${ty}`,'none','#805c3c',9)+p(`M${hx} ${hy-2}L${tx} ${ty-2}`,'none','#c2a071',3)+e(tx,ty,18,8,'#a47a4f')+p(`M${hx-8} ${hy-8}q9 -4 15 3l5 5q-2 7 -8 4l-9 -5Z`,skin,shade,1);
 return a;}
 function bowl(x,y,s){let a=e(0,35,105,11,'#9b8969')+p('M-91 -7Q-82 51 0 55Q82 51 91 -7Z','#d7b98c',ink,2)+e(0,-7,91,23,'#eee0b2')+e(0,-8,79,15,'#b88a4c');for(let i=0;i<15;i++){let a0=i*2.4,rr=12+(i%4)*16;a+=p(`M${Math.cos(a0)*rr-7} ${Math.sin(a0)*rr*.18-9}l10 -4 7 6 -4 8 -13 -2Z`,i%3===0?'#b86d47':i%3===1?'#8a9d52':'#e4b864');}a+=p('M-62 31Q0 50 62 30','none','#b38b60',3);return g(x,y,s,a);}
 const label=(x,y,text,size=27)=>`<text x="${x}" y="${y}" font-family="Noto Sans Kannada, Noto Sans, Arial, sans-serif" font-size="${size}" font-weight="700" fill="${ink}" text-anchor="middle">${text}</text>`;
 let body=kitchen()+counter();
 if(shot==='establish'||shot==='outcome'){
  body+=shot==='establish'?g(505,685,.82,stove())+g(505,603,.73,vessel(false))+steam(505,583):p('M399 648L587 627L636 659L437 683Z','#b58d62')+bowl(513,657,.82);
  body+=g(644,635,.43,jar(0,0,1,'#b5a269'))+person(shot==='outcome');body+=p('M620 783l66 -7 -5 94 -61 7Z','#dbc298')+p('M628 794l48 -5M628 804l48 -5M630 862l42 -5','none','#af8c70',3);
  if(shot==='outcome')body+=steam(525,632,.38);
  body+=g(44,970,.78,leaves(0,0,1));
 }else if(shot==='pressure'||shot==='temperature'){
  // Same kitchen, a close explanatory view. A cutaway is an illustrative graphic, not an appliance operation.
  body=r(0,0,720,1160,'#ece0c6')+g(-340,-240,1.95,kitchen()+counter());
  body+=p('M0 265H720V1047H0Z','#e9dcc1')+p('M0 265H720M0 1047H720','none','#c0ad8d',3);
  body+=g(360,817,1.35,stove())+g(360,646,1.75,vessel(true,shot==='temperature'));
  if(shot==='pressure'){body+=steam(360,457,.38)+label(360,345,'ಒತ್ತಡ',40)+label(360,395,'≈ 15 psi',32)+label(360,435,'ಗಾಳಿಯ ಒತ್ತಡಕ್ಕಿಂತ ಹೆಚ್ಚು',21);}
  else {body+=label(360,325,'ಉದಾಹರಣೆ',24)+label(179,380,'100°C',37)+label(179,417,'1 atm',22)+label(542,380,'≈ 121°C',37)+label(542,417,'+15 psi',22)+p('M258 379H435','none',teal,5)+p('M435 379l-18 -10v20Z',teal)+label(360,1002,'ಒಳಭಾಗದ ವಿವರಣಾತ್ಮಕ ಚಿತ್ರ',23);}
 }else throw Error('unknown kitchen shot');
 return {defs,body,viewBox:'0 0 720 1160'};
}
