// Two authored set layouts using shared reusable component geometry.
// These are environment/object compositions, not complete films or character templates.
export function craftSet(art,{kind='workshop',width=720,height=1160}={}){
 if(!['workshop','tea-stall'].includes(kind))throw Error('unsupported set');
 const W=width,H=height,S=W/720,base=art(kind,{id:'set',width:W,height:H}),entities=[],drawers=Object.create(null);
 const add=(id,k,x,y,scale=1,depth=1,variant='round',binding=null)=>{
  const shape=art(k,{id,variant}),z=scale*S;
  const e={id,asset:id,depth,anchors:shape.anchors,keys:[[0,[x*W,y*H,0,z]]]};
  if(binding)e.bindings=[{from:0,to:binding.duration,target:binding.target,own:binding.own,anchor:binding.anchor}];
  entities.push(e);drawers[id]=({t})=>k==='wheel'?art(k,{id,variant,phase:t*.45}).body:shape.body;return e;
 };
 // Physical placements use independently authored local support coordinates.
 // The enclosing topic binds duration in worldSpec; all fixtures are static for this set.
 const contacts=[];
 const support=(child,target,own,anchor)=>{
  const c=entities.find(e=>e.id===child),p=entities.find(e=>e.id===target);
  const a=c.anchors[own],b=p.anchors[anchor],v=c.keys[0][1],q=p.keys[0][1];
  if(!a||!b)throw Error('unknown support anchor');
  v[0]=q[0]+b[0]*q[3]-a[0]*v[3];v[1]=q[1]+b[1]*q[3]-a[1]*v[3];
  contacts.push({id:child+'-support',a:[child,own],b:[target,anchor],tolerance:.01});
 };
 if(kind==='workshop'){
  add('rack','shelf',.26,.62,1.2,1);
  add('rack-tall','jar',0,0,.46,2,'tall');support('rack-tall','rack','bottom','topLeft');
  add('rack-round','jar',0,0,.48,2);support('rack-round','rack','bottom','topRight');
  add('rack-bowl','jar',0,0,.45,2,'bowl');support('rack-bowl','rack','bottom','middleLeft');
  add('rack-small','jar',0,0,.43,2,'round');support('rack-small','rack','bottom','middleRight');
  add('kiln','kiln',.78,.64,.85,1);
  add('bench','bench',.30,.68,1.03,3);
  add('bench-bowl','jar',0,0,.66,4,'bowl');support('bench-bowl','bench','bottom','left');
  add('bench-jar','jar',0,0,.72,4);support('bench-jar','bench','bottom','right');
  add('wheel','wheel',.66,.87,1.1,5);
  add('workpiece','jar',0,0,.83,6,'tall');support('workpiece','wheel','bottom','top');
  add('clay-sack','sack',.13,.88,.85,5);
 }else{
  add('rack','shelf',.24,.64,1.05,1);
  add('stock-cup-a','cup',0,0,.62,2,'empty');support('stock-cup-a','rack','bottom','topLeft');
  add('stock-cup-b','cup',0,0,.62,2,'empty');support('stock-cup-b','rack','bottom','topRight');
  add('storage','jar',0,0,.54,2,'tall');support('storage','rack','bottom','middleLeft');
  add('counter','bench',.55,.68,1.45,3);
  add('stove','stove',0,0,.95,4,'lit');support('stove','counter','bottom','left');
  add('kettle','kettle',0,0,.95,5);support('kettle','stove','bottom','top');
  add('tea-cup','cup',0,0,.91,5);support('tea-cup','counter','bottom','right');
  add('supplies','sack',.19,.89,.83,5);
 }
 return {entities,drawers,background:()=>base.body,worldSpec:duration=>({version:1,entities,contacts:contacts.map(c=>({...c,from:0,to:duration})),events:[]})};
}
