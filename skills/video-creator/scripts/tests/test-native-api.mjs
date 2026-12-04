// RC.20 native API card and static topic lint. Name checks only; not rendering proof.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadApi,checkTopic,STYLES} from '../native-api.mjs';

const here=dirname(fileURLToPath(import.meta.url));
// Every native style loads without stubbed-DOM errors and exposes its kit and ctx.
const kits={'paper-explainer':'paperKit','tech-explainer':'techKit','flat-science':'fsKit','data-storytelling':'dataKit','documentary':'docKit','whiteboard':'wbKit','kinetic-typography':'kineticKit','x-ray-explainer':'xrayKit','3d-explainer':'k3d','cinematic-world':'vcWorld'};
for(const style of Object.keys(STYLES)){
 const api=await loadApi(style);
 assert.deepEqual(api.loadErrors,[],style);
 assert.ok(api.globals[kits[style]],style+' kit global');
 for(const k of ['cue','shot','scene','beats','narration','aspect','safe'])assert.ok(api.ctx.includes(k),style+' ctx.'+k);
 assert.ok(api.globals.vcTexture.members.within,style+' shared containment helper');
}
// Existing fixtures produce no false positives.
for(const [style,file] of [['flat-science','fs-topic.js'],['tech-explainer','rich-tech-topic.js'],['x-ray-explainer','xr-topic.js'],['data-storytelling','ds-topic.js'],
 ['documentary','dc-topic.js'],['whiteboard','wb-topic.js'],['kinetic-typography','kt-topic.js'],['paper-explainer','rich-paper-topic.js'],['paper-explainer','detail-paper-topic.js']]){
 const api=await loadApi(style);
 assert.deepEqual(checkTopic(api,await readFile(join(here,'fixtures',file),'utf8'),file),[],file);
}
// Guessed names are reported with nearby real names.
const api=await loadApi('flat-science');
const bad=`(() => {
  const {f, sym, blobb} = globalThis.techShotArt;
  const {art, HUES: H} = globalThis.fsKit;
  const x = art.organc(1,2) + art.organic(1,2);
  globalThis.flatScienceTopic = {build(ctx){ return ctx.cue('a') + ctx.cues('b'); }};
  const y = globalThis.fsKitt;
})();`;
const problems=checkTopic(api,bad,'bad.js'),names=problems.map(p=>p.name).sort();
assert.deepEqual(names,['art.organc','ctx.cues','globalThis.fsKitt','globalThis.techShotArt.blobb']);
assert.ok(problems.find(p=>p.name==='art.organc').suggestions.includes('organic'));
assert.ok(problems.find(p=>p.name==='ctx.cues').suggestions.includes('cue'));
// A defaulted destructure of an optional member is not an error.
assert.deepEqual(checkTopic(api,'const {missing = 1} = globalThis.fsKit;','ok.js'),[]);
console.log('native API card and topic lint: '+Object.keys(STYLES).length+' styles loaded, 9 fixtures clean, guessed names reported');
// Shared containment helper: detail is clipped by the host body's own shape.
{
 const sandbox={};sandbox.globalThis=sandbox;
 const vm=await import('node:vm');vm.createContext(sandbox);
 vm.runInContext(await readFile(join(here,'..','styles','shared','texture.js'),'utf8'),sandbox);
 const out=sandbox.vcTexture.within('planet-clip','<circle cx="50" cy="50" r="40"/>','<rect x="0" y="40" width="100" height="8"/>',{outline:'<circle cx="50" cy="50" r="40" fill="none" stroke="#000"/>'});
 assert.match(out,/^<clipPath id="planet-clip"><circle cx="50" cy="50" r="40"\/><\/clipPath><g clip-path="url\(#planet-clip\)" data-vc-within="planet-clip"><rect/);
 assert.match(out,/stroke="#000"\/>$/);
 assert.throws(()=>sandbox.vcTexture.within('bad id','<circle r="1"/>',''),/SVG id/);
 assert.throws(()=>sandbox.vcTexture.within('ok','<g><circle r="1"/></g>',''),/one circle/);
 console.log('shared contour containment helper: clipped markup and input validation checked');
}
