// Numeric geometry only. No finished assets or render.
import assert from 'node:assert/strict';
import {createSpatialProjection} from '../lib/spatial-projection.mjs';
const base={width:800,height:600,eye:[0,0,0],target:[0,0,1],fov:90,near:1,light:[0,1,-1],ambient:.2};
const p=createSpatialProjection(base);
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
approx(p.project([0,0,2]).x,400);approx(p.project([0,0,2]).y,300);
approx(p.project([1,1,2]).x,550);approx(p.project([1,1,2]).y,150);
approx(p.project([1,0,4]).scale,p.project([1,0,2]).scale/2);
assert.equal(p.project([0,0,.5]),null);
assert.equal(p.project([0,0,-1]),null);
const o=createSpatialProjection({...base,mode:'orthographic',orthoHeight:6});
approx(o.project([1,1,2]).x,o.project([1,1,8]).x);
approx(o.project([1,1,2]).y,200);
const translated=createSpatialProjection({...base,eye:[10,3,4],target:[10,3,5]});
approx(translated.project([11,4,6]).x,p.project([1,1,2]).x);
approx(translated.project([11,4,6]).y,p.project([1,1,2]).y);
const face=z=>[[-1,-1,z],[-1,1,z],[1,1,z],[1,-1,z]];
const a=p.polygon(face(4),{cull:true});
assert.equal(a.front,true);approx(a.normal[2],-1);approx(a.shade,.2+.8/Math.sqrt(2));
assert.equal(p.polygon(face(4).reverse(),{cull:true}),null);
assert.equal(p.polygon(face(.5)),null);
const clipped=p.polygon([[-1,-1,.5],[-1,1,.5],[1,1,2],[1,-1,2]]);
assert.equal(clipped.points.length,4);approx(clipped.nearDepth,1);approx(clipped.farDepth,2);
assert.ok(clipped.points.flat().every(Number.isFinite));
const order=p.orderFaces([{id:'near',points:face(2)},{id:'far',points:face(5)}]);
assert.deepEqual(order.faces.map(f=>f.id),['far','near']);assert.deepEqual(order.ambiguous,[]);
const overlap=p.orderFaces([{id:'a',points:face(4)},{id:'b',points:face(4)}]);
assert.deepEqual(overlap.ambiguous,[['a','b']]);
assert.deepEqual(p.shadow([2,3,4]),[2,0,7]);
assert.equal(p.shadow([2,-1,4]),null);
assert.equal(createSpatialProjection({...base,light:[1,0,0]}).shadow([0,2,0]),null);
assert.throws(()=>createSpatialProjection({...base,target:[0,1,0]}),/degenerate/);
assert.throws(()=>createSpatialProjection({...base,near:0}),/viewport/);
assert.throws(()=>p.polygon([[0,0,2],[1,0,2],[2,0,2]]),/degenerate/);
assert.throws(()=>p.polygon([[0,0,2],[1,0,2],[1,1,3],[0,1,2]]),/nonplanar/);
assert.throws(()=>p.polygon([[0,0,2],[2,0,2],[1,.5,2],[2,2,2],[0,2,2]]),/nonconvex/);
assert.throws(()=>p.orderFaces([{id:'a',points:face(2)},{id:'a',points:face(3)}]),/duplicate/);
assert.throws(()=>p.project([Infinity,0,2]),/invalid/);
console.log('Spatial projection, clipping, light, shadows and conservative depth ordering passed.');

 // Generic supported body moving in depth: no production artwork or topic-specific generator.
 const assembly=z=>({parts:[
  {id:'base',origin:[0,0,z],points:{left:[-1,0,0],right:[1,0,0]}},
  {id:'body',origin:[0,0,z],points:{leftFoot:[-1,0,0],rightFoot:[1,0,0],leftEdge:[-1.5,1,0],rightEdge:[1.5,1,0]}}
 ],contacts:[{id:'left-contact',a:['base','left'],b:['body','leftFoot'],tolerance:.01},{id:'right-contact',a:['base','right'],b:['body','rightFoot'],tolerance:.01}],
 ratios:[{id:'body-width',a:[['body','leftEdge'],['body','rightEdge']],b:[['base','left'],['base','right']],min:1.4,max:1.6}]});
 const nearBody=p.projectAssembly(assembly(4)),farBody=p.projectAssembly(assembly(8));
 assert.equal(nearBody.passed,true);assert.equal(farBody.passed,true);
 approx(nearBody.screen.base.left.x,nearBody.screen.body.leftFoot.x);
 approx(farBody.screen.base.right.x,farBody.screen.body.rightFoot.x);
 const width=a=>a.screen.body.rightEdge.x-a.screen.body.leftEdge.x;
 approx(width(nearBody),2*width(farBody));
 const floating=assembly(4);floating.parts[1].origin[1]=.2;
 assert.equal(p.projectAssembly(floating).passed,false);
 const miniature=assembly(4);miniature.parts[1].points.leftEdge[0]=-.4;miniature.parts[1].points.rightEdge[0]=.4;
 assert.equal(p.projectAssembly(miniature).checks.find(x=>x.id==='body-width').passed,false);
 const rotated=assembly(4);rotated.parts.forEach(x=>x.yaw=90);
 assert.equal(p.projectAssembly(rotated).passed,true);
 const invalid=assembly(4);invalid.contacts[0].a=['base','missing'];
 assert.throws(()=>p.projectAssembly(invalid),/unknown assembly landmark/);
 console.log('Shared-camera assembly scale, depth, support and malformed geometry checks passed.');

{
 const {createPhysicalWorld}=await import('../lib/physical-world.mjs');
 const mesh=createPhysicalWorld({objects:[
 {id:'body',vertices:[[-1,0,0],[1,0,0],[1,2,0],[-1,2,0]],faces:[{indices:[0,1,2,3],color:'#6699cc',cull:false}]},
 {id:'part',parent:'body',origin:[1,0,0],vertices:[[0,0,0],[1,0,0],[1,1,0]],faces:[{indices:[0,1,2],color:'#aa7733',cull:false}]}
 ]},createSpatialProjection);
 const a={width:640,height:480,eye:[0,2,-8],target:[0,1,0]};
 const b={...a,eye:[6,2,-6]};
 assert.notEqual(mesh.svg(a),mesh.svg(b));
 assert.deepEqual(mesh.frame(a).landmarks,mesh.frame(b).landmarks);
 const moved=mesh.frame(a,{body:{origin:[2,0,0],yaw:90}});
 assert.ok(Math.abs(moved.landmarks.part[0][0]-2)<1e-8);
 assert.ok(Math.abs(moved.landmarks.part[0][2]+1)<1e-8);
 assert.throws(()=>mesh.frame(a,{missing:{}}),/unknown dynamic object/);
 console.log('Physical world camera continuity and attached geometry passed.');
}
