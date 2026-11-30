import assert from 'node:assert/strict';
import {sceneStudy} from './p002-2-composition-study.mjs';
const a=sceneStudy('baseline'),b=sceneStudy('directed');
assert.deepEqual(a.geometry,b.geometry);
assert.deepEqual(Object.keys(a.parts),Object.keys(b.parts));
assert.notEqual(a.markup,b.markup);
for(const [mode,v] of [['baseline',a],['directed',b]]){
 assert.equal(v.markup,sceneStudy(mode).markup);
 assert.ok(v.markup.length<20000);
 const ids=[...v.markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 assert.ok([...v.markup.matchAll(/url\(#([^)]+)\)/g)].every(m=>ids.includes(m[1])));
 assert.ok(!/<(?:image|script|filter)\b/.test(v.markup));
}
assert.throws(()=>sceneStudy('unknown'),/invalid/);
console.log('P002.2 composition specimen source checks passed (not visual validation)');
