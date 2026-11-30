// P002.1 bounded native port, not a general SVG importer.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const pins={
  "airport": [
    "05610b4182ee11a5ae712d213fc26905327a2631f78246ba72c4fdb9ca013ef1",
    660,
    882
  ],
  "aircraft": [
    "a01f35cf3513cbe4365c89cc4b693185a0440c7613502a9244179b585ee2b80e",
    650,
    330
  ],
  "truck": [
    "0e33013966153fa6ffd0f156d19b50c551f094ff056cf4d5b0a60337a744ab8a",
    232,
    112
  ],
  "cost-fuel": [
    "94cd0170e686db765faeb4111f9679cf2b00b7252f5b806e32fb88164879f813",
    306,
    105
  ],
  "cost-crew": [
    "5f6e8624a17da531c6f4ee5bfd6d90ba2f0f6bcafe3a1fdc483554b93362b81d",
    306,
    105
  ],
  "cost-maint": [
    "1e1aee93527a4d5474ea54dcea4a2d89a31e1181d40463c2d56c25048cf19c30",
    306,
    105
  ],
  "cost-fees": [
    "bc4013d871599e5b9d8678e02f8d9cd843818b0026f73e29bad891328ac80d37",
    306,
    105
  ]
};
function unpack(svg,name,w,h){
 const m=svg.match(/^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/);
 if(!m||!m[1].includes('viewBox="0 0 '+w+' '+h+'"'))throw Error("unexpected SVG: "+name);
 const prefix="p21-"+name+"-", ids=[...m[2].matchAll(/\bid="([A-Za-z][A-Za-z0-9_-]*)"/g)].map(x=>x[1]);
 if(new Set(ids).size!==ids.length)throw Error("duplicate IDs");
 return m[2].replace(/\bid="([A-Za-z][A-Za-z0-9_-]*)"/g,(_,id)=>'id="'+prefix+id+'"').replace(/url\(#([A-Za-z][A-Za-z0-9_-]*)\)/g,(_,id)=>{if(!ids.includes(id))throw Error("unknown paint");return "url(#"+prefix+id+")";});
}
function stateAt(t){
 if(!Number.isFinite(t))throw Error("invalid time");
 const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 t=Math.max(0,Math.min(8,t));const x=-235+274*ease(t/2);
 // Cards use separate fixed slots; reveal opacity rather than sliding through one another.
 const cards=["fuel","crew","maint","fees"].map((name,i)=>({name,x:14+(i%2)*327,y:690+Math.floor(i/2)*94,opacity:ease((t-3.1-i*.68)/.65)}));
 return {truck:{x,y:580},hose:{progress:ease((t-2)/1.1),start:[x+130,652],end:[342,530]},cards};
}
function topicFactory(assets,stateAt){
 const {sym}=globalThis.paperShotArt,K=globalThis.paperKit;
 const wrap=(body,x,y,s=1)=>'<g transform="translate('+x+' '+y+') scale('+s+')">'+body+'</g>';
 const size=ctx=>{const W=660,H=W/ctx.stage.ratio,s=Math.min(1,H/882);return {W,H,s,x:(W-660*s)/2,y:(H-882*s)/2,vb:'0 0 '+W+' '+H};};
 const scene=(g,body)=>wrap(body,g.x,g.y,g.s);
 const still=g=>'<rect width="'+g.W+'" height="'+g.H+'" fill="#cbd2c2"/>'+scene(g,assets.airport+wrap(assets.aircraft,-2,315));
 const moving=(g,t)=>{
  const s=stateAt(t);let art=wrap(assets.truck,s.truck.x,s.truck.y);
  if(s.hose.progress>0){
   const [x,y]=s.hose.start,[ex,ey]=s.hose.end;
   const d='M'+x+' '+y+' C185 672 250 643 305 559 Q325 534 '+ex+' '+ey;
   const dash=' pathLength="1" stroke-dasharray="'+s.hose.progress+' 1" stroke-linecap="round" fill="none"';
   art+='<path d="'+d+'" stroke="#3d5351" stroke-width="7"'+dash+'/><path d="'+d+'" stroke="#92a29a" stroke-width="2"'+dash+'/>';
  }
  for(const c of s.cards)if(c.opacity>0)art+='<g opacity="'+c.opacity+'">'+wrap(assets["cost-"+c.name],c.x,c.y,.84)+'</g>';
  return scene(g,art);
 };
 globalThis.paperTopic={
  stageLayout:'final',shots:[{id:'refuel',scene:'sc-refuel',start:0,accent:'#427361'}],
  css:K.css+' .piece-art { filter: none; }',
  symbols(ctx){const g=size(ctx);return sym('p21-airport-set',g.vb,still(g));},
  build(ctx){const g=size(ctx);return {scenes:{'sc-refuel':{objects:[ctx.plate('p21-static-set','p21-airport-set',0,'exact'),ctx.dynamic('p21-moving-set',g.vb,t=>moving(g,t),50,50,100,3,{plate:'exact',flat:true})]}},cameras:{},checks:{keyframes:[['establish',.5],['connected',3.2],['result',7.5]]}};}
 };
}
const sha=b=>createHash('sha256').update(b).digest('hex');
const [dir,target]=process.argv.slice(2);
if(!dir||!target||process.argv.length!==4)throw Error('Usage: node build-p002-1-topic.mjs <extracted-original-preview-folder> <new-project-local-topic.js>');
const assets={},hashes={};
for(const [name,[expected,w,h]] of Object.entries(pins)){
 const bytes=readFileSync(join(resolve(dir),name+'.svg')),actual=sha(bytes);
 if(actual!==expected)throw Error('Original SVG hash mismatch: '+name);
 hashes[name+'.svg']=actual;assets[name]=unpack(bytes.toString('utf8'),name,w,h);
}
const source='// P002.1 native port; original SVG SHA-256: '+JSON.stringify(hashes)+'\n('+topicFactory.toString()+')('+JSON.stringify(assets)+','+stateAt.toString()+');\n';
writeFileSync(resolve(target),source,{encoding:'utf8',flag:'wx'});
console.log(JSON.stringify({status:'topic-written',target:resolve(target),sha256:sha(source),sourceAssets:hashes}));
