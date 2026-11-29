// P043.2: closer opening, material cues and a visible collection outcome.
// Fixed tank cutaway sector shows qualitative accumulation after water arrives; not a real inspection window or measured fill rate.
// The highlighted pipe core is a conceptual cutaway, not measured hydraulic flow.
// Illustrative geometry, not a construction plan or a hydraulic simulation.
(()=>{
 const A=paperKit.art,{f,sym}=paperShotArt,W=540,H=960,vb='0 0 540 960';
 const camera=A.cameraPath({cx:270,horizon:295,focal:595,near:.2,interpolation:'continuous',
   keys:[{t:0,x:4.5,z:-1.4,eyeHeight:3.6},{t:2,x:3.6,z:.65,eyeHeight:3.35},{t:4,x:2.7,z:2.5,eyeHeight:3.05}],
   target:t=>{const q=Math.max(0,Math.min(1,t/4));return [.15+1.42*q*q*(3-2*q),6.1];}});
 const renderWorld=t=>{
   const pose=camera.poseAt(t);
   // Larger establishing view, settling to the proven final framing.
   const q=Math.max(0,Math.min(1,t/4)),g=A.worldCamera({cx:270,horizon:295,focal:595+82*(1-q)*(1-q),near:.2,...pose});
   const face=(p,c,extra='')=>'<path d="'+g.face(p)+'" fill="'+c+'" '+extra+'/>';
   const line=(p,c,width)=>'<path d="M'+p.map(v=>{const q=g.project(...v);return f(q.x)+' '+f(q.y);}).join('L')+'" stroke="'+c+'" stroke-width="'+f(width)+'" fill="none" stroke-linejoin="round" stroke-linecap="round"/>';
   const front=(x0,x1,h0,h1,c,z=5.98)=>face([[x0,z,h0],[x1,z,h0],[x1,z,h1],[x0,z,h1]],c);
   const ground=(p,c)=>'<path d="'+g.polygon(p)+'" fill="'+c+'"/>';
   const circle=(x,z,r,h)=>Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return [x+r*Math.cos(a),z+r*Math.sin(a),h];});
   // A distant silhouette and ground plane. All contact-bearing objects below use world projection.
   let s='<rect width="540" height="295" fill="#91a6a8"/><path d="M0 0H540V95Q440 116 351 78T180 96T0 70Z" fill="#728b94"/><path d="M0 108Q90 78 181 119T360 106T540 125V170Q440 153 350 175T170 156T0 186Z" fill="#a5b7b7"/><rect y="295" width="540" height="665" fill="#9a9b87"/>';
   s+='<path d="M0 240Q60 203 120 239T240 230T360 251T540 226V295H0Z" fill="#9baea9"/>'+
      '<path d="M0 268Q72 240 144 267T288 259T432 273T540 257V295H0Z" fill="#768d86"/>';
   s+=ground([[-3.6,4.2],[3.0,4.2],[3,11],[-3.6,11]],'#b4b1a0');
   for(let j=0;j<7;j++)for(let i=0;i<6;i++){
     const x=-3.55+i*1.08,z=4.25+j*.93;
     s+=ground([[x+.025,z+.025],[x+1.03,z+.025],[x+1.03,z+.88],[x+.025,z+.88]],
       ['#a7aa9c','#b5b4a5','#aeb1a1'][(i*7+j*5)%3]);
   }
   // Subtle wet patches on the paving, projected on the same ground plane.
   for(const [px,pz,rx,rz] of [[-.65,4.65,.47,.18],[1.08,4.9,.38,.21],[2.15,4.65,.35,.13]]){
     const patch=(k)=>Array.from({length:16},(_,i)=>{const a=i*Math.PI/8;return [px+rx*k*Math.cos(a),pz+rz*k*Math.sin(a)];});
     s+=ground(patch(1),'#7d9392')+ground(patch(.73),'#a2b6b3');
   }
   // Contact and cast shadows all on the same receiving plane. The tank stands in front of the wall.
   s+=g.shadow(-.95,7.1,{radius:1.2,height:1.8,direction:[-.7,.8],lengthPerHeight:.48,opacity:.26});
   s+=g.shadow(1.65,5.95,{radius:.57,height:1.55,direction:[-.7,.8],lengthPerHeight:.48,opacity:.32});
   // Side wall, front wall, front plinth, door and recessed window.
   s+=face([[.8,6,0],[.8,9,0],[.8,9,3.48],[.8,6,3.12]],'#ad8d65');
   s+=front(-2.8,.8,0,3.12,'#e4cc9f',6);
   s+=front(-2.8,.8,0,.16,'#82786b');
   // Restrained masonry base with individual joints and a projecting plinth.
   for(let i=0;i<10;i++){
     const x=-2.79+i*.36;
     s+=front(x+.018,x+.342,.025,.133,i%3===0?'#a89981':'#b5a58d',5.992);
   }
   s+=face([[-2.83,5.90,.17],[.83,5.90,.17],[.83,6,.20],[-2.83,6,.20]],'#c3af90');
   s+=front(-2.36,-1.44,.16,2.02,'#6d5742');
   s+=front(-2.28,-1.52,.19,1.93,'#927051',5.96);
   for(const x of [-2.12,-1.87,-1.64])s+=line([[x,5.95,.23],[x,5.95,1.9]],'#b39468',1.5);
   s+=front(-2.42,-1.38,1.98,2.09,'#b69b77',5.94);
   s+=front(-2.34,-2.29,.23,1.91,'#c4a576',5.94);
   s+=line([[-1.68,5.92,1.03],[-1.60,5.92,1.03]],'#d6c295',2.4);
   s+=front(-1.06,.27,1.18,2.22,'#a78963');
   s+=front(-.96,.17,1.28,2.12,'#536c6b',5.95);
   s+=front(-.91,.12,1.77,2.07,'#a8c0b7',5.94);
   s+=front(-.43,-.36,1.25,2.15,'#d9c39b',5.92);
   s+=front(-.99,.20,1.66,1.73,'#d9c39b',5.91);
   s+=face([[-1.1,5.83,1.16],[.31,5.83,1.16],[.31,6,1.19],[-1.1,6,1.19]],'#c7ab7f');
   // Roof is one sloped plane, with ribs following its slope. The front gutter shares its lower edge.
   const roofH=z=>3.16+.12*(z-5.82);
   s+=face([[-3.03,5.82,roofH(5.82)],[1.03,5.82,roofH(5.82)],[1.03,9.2,roofH(9.2)],[-3.03,9.2,roofH(9.2)]],'#755b54');
   for(let i=0;i<13;i++){const x=-3.02+i*.31;s+=face([[x,5.82,roofH(5.82)],[x+.055,5.82,roofH(5.82)],[x+.055,9.2,roofH(9.2)],[x,9.2,roofH(9.2)]],'#c58b63');}
   s+=face([[-3.03,5.82,3.06],[1.03,5.82,3.06],[1.03,5.82,3.16],[-3.03,5.82,3.16]],'#665b4a');
   // Roof runoff follows the slope toward the shared gutter.
   for(let i=0;i<11;i++){
     const x=-2.88+i*.36,phase=(t*.95+i*.273)%1;
     const z=9.12-phase*3.28,z1=Math.max(5.84,z-.40);
     s+=line([[x,z,roofH(z)+.012],[x+.022,z1,roofH(z1)+.012]],'#8dc5cb',1.3);
   }
   // Gutter and tank share one route, so the visible collection cannot start before arrival.
   const tx=1.65,tz=5.95,r=.54,th=1.53;
   const pipe=[[-2.98,5.79,3.11],[.91,5.79,3.08],[.91,5.79,1.75],[tx,5.79,1.75],[tx,tz,th+.045]];
   const lengths=[0];for(let i=1;i<pipe.length;i++)lengths.push(lengths[i-1]+Math.hypot(...pipe[i].map((v,k)=>v-pipe[i-1][k])));
   const total=lengths[lengths.length-1],travel=Math.max(0,t-.15)*2.45,wet=Math.min(total,travel);
   const arrived=Math.max(0,(travel-total)/2.45),fill=.24+.76*Math.min(1,arrived/1.05);
   // Cylindrical collection tank: world-space facets, ring bands and lid, ordered by depth.
   const rim=circle(tx,tz,r,0),faces=[];
   for(let i=0;i<rim.length;i++){
     const a=rim[i],b=rim[(i+1)%rim.length],mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2;
     const norm=[(mx-tx)/r,(mz-tz)/r];
     const lighting=Math.max(0,(-.65*norm[0]-.75*norm[1]+1)/2);
     faces.push({a,b,i,depth:g.depth(mx,mz),c:A.mix('#3c666a','#8caaa0',lighting)});
   }
   faces.sort((a,b)=>b.depth-a.depth);
   for(const {a,b,c,i} of faces){
     const strip=(h0,h1,col)=>face([[a[0],a[1],h0],[b[0],b[1],h0],[b[0],b[1],h1],[a[0],a[1],h1]],col);
     s+=strip(.06,th,c);
     // Fixed world-facing cutaway, not a camera-facing billboard.
     if(i>=16&&i<=21){
       s+=strip(.21,1.33,'#284c55');
       s+=strip(.24,fill,A.mix('#277b94','#70b9c2',i%3*.13));
       if(fill>.25)s+=strip(Math.max(.24,fill-.028),fill,'#c6e8df');
       s+=strip(.18,.23,'#b3c2b7')+strip(1.30,1.35,'#b3c2b7');
       if(i===16||i===21){
         const edge=i===16?a:b;
         s+=line([[edge[0],edge[1],.20],[edge[0],edge[1],1.35]],'#c3d1c4',2.2);
       }
     }
     for(const h of [.12,.68,1.35])if(!(h===.68&&i>=16&&i<=21))s+=strip(h,h+.045,A.mix(c,'#243e40',.36));
   }
   s+=face(circle(tx,tz,r,th),'#b0bdb0');
   s+=face(circle(tx,tz,r*.82,th+.025),'#748f89');
   s+=face(circle(tx,tz,.17,th+.045),'#415d5c');
   // Gutter and downpipe connect to the actual tank lid; one world-space route, rendered after the wall and tank.
   const sw=g.project(tx,tz,th).scale*.075;
   s+=line(pipe,'#455c59',sw+3)+line(pipe,'#8fa7a0',sw);
   s+=line([[.91,5.79,2.61],[.91,5.79,2.56]],'#526e67',sw+3);
   // Conceptual pipe cutaway: a continuous stream and moving highlights along world distance.
   const sample=d=>{let i=1;while(i<lengths.length-1&&d>lengths[i])i++;const q=(d-lengths[i-1])/(lengths[i]-lengths[i-1]);return pipe[i-1].map((v,k)=>v+(pipe[i][k]-v)*q);};
   const between=(a,b)=>[sample(a),...pipe.slice(1).filter((_,i)=>lengths[i+1]>a&&lengths[i+1]<b),sample(b)];
   if(wet>0){
     s+=line(between(0,wet),'#237d9a',sw*.72);
     for(let d=travel%.52;d<=wet;d+=.52)if(d>0)s+=line(between(Math.max(0,d-.17),d),'#c2e8e4',Math.max(1.1,sw*.22));
   }
   // Tank outlet is below the lid, on its camera-facing side; the outlet remains attached in world coordinates.
   s+=line([[tx+.44,tz-.30,.35],[tx+.62,tz-.43,.35],[tx+.62,tz-.43,.23]],'#7c6b46',g.project(tx,tz,.35).scale*.075);
   // A low planter on the right behind the collection tank is an intentional setting detail.
   // It is painted as a far object before the tank would be required for overlap, so keep it spatially separate.
   const planterX=2.83,planterZ=7.55;
   const pot='<path d="M-.31 -.36H.31L.23 0H-.23Z" fill="#9e7152"/><path d="M-.34 -.37H.34V-.29H-.34Z" fill="#c59a70"/>'+
     '<path d="M0 -.36Q-.3 -.72 -.16 -.92Q.08 -.77 0 -.36M0 -.36Q.25 -.78 .4 -.69Q.35 -.48 0 -.36M0 -.36Q-.14 -.82 .06 -1Q.24 -.72 0 -.36" fill="#617b50"/>';
   // This small plant is not a hero; placement remains grounded and outside the tank silhouette at authored views.
   s+=g.upright(planterX,planterZ,pot);
   // Restrained foreground rainfall: atmospheric, not world-contact geometry.
   for(let i=0;i<42;i++){
     const x=((i*137.57+19*t)%568)-14,y=((i*97.31+410*t)%990)-15;
     s+='<path d="M'+f(x)+' '+f(y)+'l-3 14" stroke="#dcebe7" stroke-opacity=".40" stroke-width="1.35" stroke-linecap="round"/>';
   }
   // Label the schematic treatment, not a claimed real tank design.
   s+='<text x="30" y="72" font-family="sans-serif" font-size="14" font-weight="600" letter-spacing="1.5" fill="#eff5ec">SCHEMATIC CUTAWAY</text>';
   return s;
 };
 globalThis.paperTopic={stageLayout:'final',presentation:{mode:'full-bleed'},shots:[{id:'courtyard',scene:'courtyard',start:0}],
   css:'.piece-art {filter:none}',build(ctx){return {scenes:{courtyard:{objects:[ctx.dynamic('world',vb,renderWorld,50,50,100,2,{plate:'exact',flat:true})]}}};}};
})();
