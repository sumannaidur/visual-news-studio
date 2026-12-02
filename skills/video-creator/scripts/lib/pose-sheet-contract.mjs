// Validate project-owned pose/state samples and build diagnostic SVG cells.
export function poseCells(cast, width=480,height=540){
 const fail=m=>{throw Error('pose-sheet: '+m)};
 const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,63}$/.test(v);
 const point=v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
 const required=['stand','walk-contact','walk-passing','reach-low','carry-waist','sit','point','talk'];
 if(!cast||!['person','object','environment'].includes(cast.kind)||!Array.isArray(cast.cases)||!cast.cases.length||cast.cases.length>12)fail('cast kind and 1..12 cases required');
 const seen=new Set();
 const cells=cast.cases.map(c=>{
  if(!c||!id(c.id)||seen.has(c.id)||!Array.isArray(c.viewBox)||c.viewBox.length!==4||!c.viewBox.every(Number.isFinite)||c.viewBox[2]<=0||c.viewBox[3]<=0)fail('unique case id and numeric viewBox required');
  seen.add(c.id);
  let draw,metrics={};
  if(cast.kind==='person'){
   const actor=c.actor??cast.actor;
   if(!actor||typeof actor.draw!=='function'||typeof actor.rig?.evaluate!=='function'||!c.pose||typeof c.pose!=='object')fail('person case needs actual project actor, rig and pose');
   const p=actor.rig.evaluate(c.pose),d=actor.rig.dimensions;
   if(!d||!['upperArm','forearm','thigh','shin'].every(k=>Number.isFinite(d[k])&&d[k]>0))fail('invalid rig dimensions');
   const scale=Math.hypot(...p.matrix('pelvis').slice(0,2));
   const dist=(a,b)=>{if(!point(a)||!point(b))fail('invalid joint anchor');return Math.hypot(a[0]-b[0],a[1]-b[1])};
   let max=0;const elbows={};
   for(const side of ['left','right']){
    const upper=p.point(side+'-upper-arm',[0,0]),elbow=p.anchor(side+'-upper-arm','elbow');
    elbows[side]=(elbow[1]-upper[1])/(d.upperArm*scale);
    for(const [joint,anchor,length] of [['upper-arm','elbow','upperArm'],['forearm','wrist','forearm'],['thigh','knee','thigh'],['shin','ankle','shin']]){
     max=Math.max(max,Math.abs(dist(p.point(side+'-'+joint,[0,0]),p.anchor(side+'-'+joint,anchor))-d[length]*scale));
    }
   }
   if(!Number.isFinite(max)||max>.01)fail('limb-length mismatch in '+c.id);
   metrics={maxLimbLengthError:max,elbowDropRatio:elbows,view:actor.view??'unspecified'};
   if(c.groundY!==undefined){if(!Number.isFinite(c.groundY)||!Array.isArray(c.planted)||!c.planted.length||new Set(c.planted).size!==c.planted.length||c.planted.some(s=>!['left','right'].includes(s)))fail('declared ground needs planted foot sides');metrics.maxGroundError=Math.max(...c.planted.map(s=>Math.abs(p.anchor(s+'-foot','sole')[1]-c.groundY)));}
   if(c.id==='carry-waist')metrics.raisedElbow=Object.values(elbows).some(v=>v<0);
   if(c.id.startsWith('walk-'))metrics.profileView=actor.view==='profile';
   draw=()=>actor.draw(c.pose,c.expression??{});
  }else{
   if(typeof cast.draw!=='function'||!Object.hasOwn(c,'state'))fail('object/environment needs its project draw(state) and explicit states');
   draw=()=>cast.draw(c.state);
  }
  const first=draw(),second=draw();
  if(typeof first!=='string'||!first.trim()||first!==second||first.length>54000||/NaN|Infinity/.test(first))fail('invalid or nondeterministic case artwork '+c.id);
  // Each sample uses the same local viewBox contract as the project artwork.
  const svg='<rect width="'+width+'" height="'+height+'" fill="#f2f0ea"/><svg x="12" y="12" width="'+(width-24)+'" height="'+(height-60)+'" viewBox="'+c.viewBox.join(' ')+'" preserveAspectRatio="xMidYMid meet" overflow="hidden">'+first+'</svg><text x="18" y="'+(height-18)+'" font-size="20" fill="#25313a">'+c.id+'</text>';
  return {id:c.id,svg,metrics};
 });
 return {kind:cast.kind,cells,missing:cast.kind==='person'?required.filter(k=>!seen.has(k)):[],scope:'captured geometry diagnostics; not anatomical, visual or editorial approval'};
}
