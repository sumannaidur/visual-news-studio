// P002.2 static original diagnostic artwork, not a production scene template.
export function sceneStudy(mode){
 if(!["baseline","directed"].includes(mode))throw Error("invalid scene treatment");
 const rich=mode==="directed";
 const p=rich?{sky:"#718a91",sky2:"#f1c79b",far:"#a1b4b1",mid:"#668d89",water:"#426f78",water2:"#779b9b",land:"#55665a",rock:"#59635c",rocklight:"#859084",tower:"#efe0ba",towerSide:"#c2b49a",roof:"#a44738",roofSide:"#783b36",glass:"#ffe5a0",trim:"#3c484a",front:"#344e4c",light:"#ffe6b0"}:{sky:"#b6d1d5",sky2:"#b6d1d5",far:"#8ca89b",mid:"#8ca89b",water:"#659da8",water2:"#659da8",land:"#8ca07d",rock:"#8b9186",rocklight:"#8b9186",tower:"#e9ddc3",towerSide:"#e9ddc3",roof:"#b45442",roofSide:"#b45442",glass:"#edd79b",trim:"#66716c",front:"#788b76",light:"#edd79b"};
 const q=(d,fill,extra="")=>'<path d="'+d+'" fill="'+fill+'" '+extra+'/>';
 const line=(d,stroke,width,opacity=1)=>q(d,"none",'stroke="'+stroke+'" stroke-width="'+width+'" stroke-linecap="round" stroke-opacity="'+opacity+'"');
 const rect=(x,y,w,h,fill,extra="")=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" '+extra+'/>';
 const ellipse=(cx,cy,rx,ry,fill,extra="")=>'<ellipse cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'" '+extra+'/>';
 const defs='<defs><linearGradient id="p22-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+p.sky+'"/><stop offset="1" stop-color="'+p.sky2+'"/></linearGradient><linearGradient id="p22-water" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+p.water2+'"/><stop offset="1" stop-color="'+p.water+'"/></linearGradient><linearGradient id="p22-beam"><stop stop-color="#ffe5a0" stop-opacity=".32"/><stop offset="1" stop-color="#ffe5a0" stop-opacity="0"/></linearGradient><clipPath id="p22-rock"><path d="M0 610L112 540L231 556L300 502L438 524L502 596L605 635L660 743V882H0Z"/></clipPath></defs>';
 let background=rect(0,0,660,882,"url(#p22-sky)")+
 ellipse(114,163,rich?49:49,49,rich?"#f9d9ac":"#f4dfac")+
 q("M0 370Q68 318 137 345T263 327Q343 292 421 345T660 323V510H0Z",p.far)+
 q("M0 425Q94 382 183 410T320 390Q410 360 484 409T660 389V528H0Z",p.mid)+
 rect(0,448,660,434,"url(#p22-water)");
 // A common horizon, island silhouette, lighthouse, dwelling and pier in both treatments.
 if(rich){
  background+=rect(0,431,660,30,"#f3d4b1",'opacity=".15"');
  for(let i=0;i<13;i++){const y=463+i*25,x=(i*137)%380; background+=line("M"+x+" "+y+"q48 -4 96 0t96 0","#d5e0c9",1.2+i*.10,.19+i*.012);}
 }
 const island="M0 610L112 540L231 556L300 502L438 524L502 596L605 635L660 743V882H0Z";
 let setting=q(island,p.rock)+q("M0 611L112 540L231 556L300 502L438 524L502 596L442 580L312 548L228 594L102 578L0 653Z",p.land);
 if(rich){
  setting+=q("M0 653L102 578L228 594L312 548L442 580L502 596L605 635L554 685L432 625L301 609L170 672L0 729Z",p.rocklight);
  setting+=q("M0 729L170 672L301 609L432 625L554 685L605 635L660 743V882H0Z","#414e4c");
  setting+='<g clip-path="url(#p22-rock)">'+Array.from({length:27},(_,i)=>{let x=(i*83)%660,y=580+(i*71)%310;return line("M"+x+" "+y+"l"+(12+i%17)+" -7 13 2","#d8d1ad",1,.15)}).join("")+'</g>';
  setting+=q("M254 530Q333 541 442 578L493 600L421 616L282 552Z","#293c3e",'opacity=".28"');
 }
 // Tower side elevation: fixed silhouette and component positions.
 const tower="M287 518L305 249H384L408 518Q353 538 287 518Z";
 let hero=q(tower,p.tower)+q("M353 249H384L408 518Q378 530 353 527Z",p.towerSide);
 hero+=q("M296 387L301 336H392L396 387Z",p.roof)+q("M353 336H392L396 387H353Z",p.roofSide);
 hero+=q("M291 245L301 225H390L400 245L393 255H299Z",p.trim);
 hero+=rect(311,175,72,51,p.glass)+rect(363,175,20,51,rich?"#dfb86d":p.glass);
 hero+=q("M299 176L347 129L397 176Z",p.roof)+q("M347 129L397 176H361Z",p.roofSide);
 hero+=rect(341,116,9,16,p.trim)+ellipse(345.5,114,7,5,p.trim);
 for(const x of [311,335,359,382])hero+=rect(x,175,3,51,p.trim);
 hero+=rect(309,221,78,6,p.trim);
 hero+=q("M333 524V480Q347 464 361 480V524Z",p.trim);
 hero+=q("M322 292Q333 280 343 292V313H322Z",p.trim)+q("M354 428Q364 416 374 428V448H354Z",p.trim);
 if(rich){
  hero+=line("M307 257L291 513","#fff6d7",3,.75)+line("M304 250L390 250","#e3dfc9",2,.6);
  hero+=line("M300 391L392 391","#f4cba0",2,.45);
  for(const y of [272,320,402,461,500])hero+=line("M"+(309-(y-249)*.065)+" "+y+"Q349 "+(y+5)+" "+(382+(y-249)*.08)+" "+y,"#9b8770",1,.28);
  hero+=q("M314 179L327 179L313 215L311 215Z","#fff4d5",'opacity=".55"');
 }
 // Keeper's house behind the lighthouse on the right; fixed shape.
 let house=q("M414 424L493 414L536 446V556L414 548Z",p.towerSide)+q("M414 424L493 414V556L414 548Z",p.tower)+q("M400 424L460 365L515 381L549 445L493 432Z",p.roof)+q("M460 365L515 381L549 445L493 432Z",p.roofSide)+rect(482,375,12,32,p.trim)+rect(431,461,23,29,p.trim)+rect(464,457,18,29,p.trim)+q("M500 555V504H521V555Z",p.trim);
 if(rich){house+=line("M408 423L459 373L492 431","#e3a77b",2,.7)+line("M422 545L490 553","#8a7f6d",2,.6);for(let i=0;i<5;i++)house+=line("M418 "+(445+i*19)+"L490 "+(451+i*19),"#9f927d",1,.35);}
 // Pier geometry touches the island; piling bottoms enter the water.
 let pier=q("M94 590L210 632L178 657L64 613Z",rich?"#9d8161":"#ad9272")+q("M64 613L178 657V668L64 624Z",rich?"#5d5146":"#ad9272");
 for(const [x,y] of [[76,621],[118,637],[167,657]])pier+=q("M"+x+" "+y+"h8v47h-8Z",p.trim);
 if(rich)for(let i=0;i<6;i++)pier+=line("M"+(79+i*17)+" "+(605+i*6)+"l30 -23","#6c5546",1.8,.6);
 // Foreground framing, deliberately kept below the focal lantern and house.
 let foreground=q("M0 790Q57 737 119 776L164 882H0Z",p.front)+q("M660 776Q618 749 573 790L537 882H660Z",p.front);
 if(rich){for(let i=0;i<9;i++){const x=13+i*11,y=844+(i%3)*8;foreground+=line("M"+x+" "+y+"q-5 -27 -17 -48","#869277",3,.7)+line("M"+x+" "+y+"q12 -20 18 -34","#71816b",2,.7);}
 foreground+=q("M386 180L660 126V251L386 222Z","url(#p22-beam)");}
 const parts={background,setting,house,hero,pier,foreground};
 return {parts,markup:defs+Object.entries(parts).map(([id,s])=>'<g data-part="'+id+'">'+s+'</g>').join(""),geometry:{viewBox:[0,0,660,882],tower:[287,129,408,538],lantern:[311,175,383,226],house:[400,365,549,556],island,waterline:448,pier:[64,590,210,715]}};
}
