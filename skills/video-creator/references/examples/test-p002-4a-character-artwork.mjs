import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {characterArtwork} from './p002-4a-character-artwork.mjs';
// Match test-paper-world.mjs: kit.js expects Paper's shared formatter before loading.
// No browser or DOM is needed for these rig/source assertions.
const sandbox={paperShotArt:{f:n=>String(Number(n.toFixed(4)))}};
runInNewContext(readFileSync(new URL('../../scripts/styles/paper-explainer/kit.js',import.meta.url),'utf8'),sandbox);
const art=sandbox.paperKit.art;
for(const identity of ['cook','maker']){
 const a=characterArtwork(art,{identity}),b=characterArtwork(art,{identity,mode:'neutral'});
 for(const name of ['rest','gesture']){
  const pose=a.pose(name),p=a.actor.evaluate(pose),f=a.draw(name),n=b.draw(name);
  assert.equal(f,a.draw(name));
  assert.ok(!/NaN|Infinity|undefined/.test(f));
  assert.equal(f.replace(/#[a-f0-9]{6}/gi,'#COLOR'),n.replace(/#[a-f0-9]{6}/gi,'#COLOR'));
  for(const side of ['left','right']){
   assert.ok(Math.abs(p.anchor(side+'-foot','sole')[1]-a.ground)<1e-6);
   const u=p.point(side+'-upper-arm',[0,0]),e=p.anchor(side+'-upper-arm','elbow'),w=p.anchor(side+'-forearm','wrist');
   assert.ok(Math.abs(Math.hypot(e[0]-u[0],e[1]-u[1])-a.dimensions.upperArm)<1e-6);
   assert.ok(Math.abs(Math.hypot(w[0]-e[0],w[1]-e[1])-a.dimensions.forearm)<1e-6);
  }
 }
}
assert.notEqual(characterArtwork(art,{identity:'cook'}).draw('rest'),characterArtwork(art,{identity:'maker'}).draw('rest'));
assert.throws(()=>characterArtwork(art,{mode:'unknown'}),/unknown/);
console.log('P002.4A rig and artwork source checks passed; actual silhouette and contacts need native review');
