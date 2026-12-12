import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {openRenderHost,seekRenderHost,captureWithoutCaption} from '../lib/chrome.mjs';

const opts={width:540,height:960,browserArgs:['--disable-gpu'],hostUrl:'file:///host.html',renderFunction:'renderPaperScene',label:'Test'};
function mock({ready=[true],navigation={},evalError=null}={}) {
  const calls=[];let closes=0,attempts=0;
  const page={call:async(method,args)=>{calls.push([method,args]);return navigation;},
    evaluate:async expression=>{calls.push(expression);attempts++;if(evalError)throw evalError;return ready[Math.min(attempts-1,ready.length-1)];},
    close:async()=>{closes++;}};
  return {page,calls,launch:async args=>{assert.deepEqual(args,{chrome:undefined,width:540,height:960,browserArgs:['--disable-gpu']});return page;},closes:()=>closes,attempts:()=>attempts};
}
const ok=mock({ready:[null,true]});
assert.equal(await openRenderHost(opts,async p=>{assert.equal(p,ok.page);return 'session';},ok.launch,async()=>{}),'session');
assert.equal(ok.attempts(),2);assert.equal(ok.closes(),0);
assert.deepEqual(ok.calls[0],['Page.navigate',{url:opts.hostUrl}]);
const bad=mock();
await assert.rejects(openRenderHost(opts,async()=>{throw Error('missing source');},bad.launch),/missing source/);
assert.equal(bad.closes(),1);
const blocked=mock({evalError:Object.assign(Error('remote asset'),{code:'network-blocked'})});
await assert.rejects(openRenderHost(opts,async()=>{},blocked.launch,async()=>{}),/remote asset/);
assert.equal(blocked.closes(),1);assert.equal(blocked.attempts(),1);
const missing=mock({ready:[null]});
await assert.rejects(openRenderHost(opts,async()=>{},missing.launch,async()=>{}),/host page did not load/);
assert.equal(missing.closes(),1);assert.equal(missing.attempts(),50);
const nav=mock({navigation:{errorText:'ERR_FILE_NOT_FOUND'}});
await assert.rejects(openRenderHost(opts,async()=>{},nav.launch),/ERR_FILE_NOT_FOUND/);
assert.equal(nav.closes(),1);assert.equal(nav.attempts(),0);
const paper=seekRenderHost(x=>x,'paperShots',1.5),tech=seekRenderHost(x=>x,'techShots',1.5);
assert.equal(paper.replaceAll('paperShots','techShots'),tech);
assert.ok(tech.includes('techShots.renderAt(1.5)'));
assert.throws(()=>seekRenderHost(x=>x,'techShots',NaN),/invalid native frame seek/);
assert.throws(()=>seekRenderHost(x=>x,'unknown',1),/invalid native frame seek/);
console.log('Shared native host lifecycle, error cleanup and frame diagnostics passed.');

const calls=[];const evalMock=async s=>{calls.push(s);return calls.length===1?{value:'1',priority:''}:true;};
await assert.rejects(captureWithoutCaption(evalMock,async()=>{throw Error('capture failed');}),/capture failed/);
assert.equal(calls.length,2);assert.ok(calls[1].includes('prior.value'));
const existing=Buffer.from('frame');assert.equal(await captureWithoutCaption(async()=>({hidden:true}),async()=>{throw Error('unexpected capture');},existing),existing);
console.log('PASS clean overlay restoration on capture failure and hidden frame reuse');

 // Exercise the actual scripts in HTML order with a minimal DOM. Both native
 // entry points retain their behavior, and every host pins the shared source.
const sharedView = new URL('../styles/shared/scene-view.js', import.meta.url);
const sceneStyles = ['paper-explainer','tech-explainer','data-storytelling','documentary','flat-science',
  'kinetic-typography','whiteboard','x-ray-explainer','3d-explainer','cinematic-world'];
function node(name) {
  return {localName:name, attributes:{}, children:[], style:{}, dataset:{},
    setAttribute(k,v){this.attributes[k]=String(v);}, getAttribute(k){return this.attributes[k];},
    append(...items){this.children.push(...items);}, replaceChildren(){this.children=[];}};
}
for (const style of sceneStyles) {
  const host = new URL('../styles/'+style+'/host.html', import.meta.url);
  const {backend} = await import(new URL('../styles/'+style+'/backend.mjs', import.meta.url));
  assert.ok(backend.sources.includes(fileURLToPath(sharedView)), style+' must hash the shared view');
  const stage=node('div'), heading=node('h1'), footer=node('footer'), debug=node('aside'), symbol=node('symbol');
  symbol.setAttribute('viewBox','0 0 20 20');
  const document={documentElement:{},createElement:node,createElementNS:(_,name)=>node(name),
    querySelector:s=>({'.story-stage':stage,'h1':heading,'footer':footer,'.debug':debug})[s],
    getElementById:id=>id==='shape'?symbol:null};
  const ctx=vm.createContext({document,location:{search:'?debug=1'},URLSearchParams});
  const sources=[...readFileSync(host,'utf8').matchAll(/<script src="([^"]+)"><\/script>/g)];
  for (const m of sources) vm.runInContext(readFileSync(new URL(m[1],host),'utf8'),ctx);
  const paper=style==='paper-explainer';
  const scenes=paper?ctx.paperScenes:ctx.techScenes;
  const render=paper?ctx.renderPaperScene:ctx.renderTechScene;
  assert.equal(typeof render,'function',style+' entry point');
  scenes.example={locale:'en-IN',heading:'Heading',narrationCaption:'Caption',beat:'action',
    objects:[{id:'one',art:'shape',position:{x:20,y:50,width:15},layer:2,label:'Subject'},
      {id:'two',art:'shape',dynamic:{viewBox:'0 0 99 99'},position:{x:80,y:50,width:15},layer:1}],
    relationships:[{id:'route',from:'one',to:'two',meaning:'moves toward',inset:10}],
    cues:[{object:'one',when:'start',action:'show'}]};
  render('example');
  assert.equal(stage.children.length,3);
  assert.equal(stage.children[0].children[0].children[0].textContent,'moves toward');
  assert.equal(stage.children[1].children[0].children[0].attributes.href,'#shape');
  assert.equal(stage.children[1].children[1].textContent,'Subject');
  assert.equal(stage.children[2].children[0].attributes.viewBox,paper?'0 0 99 99':'0 0 20 20');
  assert.equal(stage.children[2].children[0].children.length,paper?0:1);
  assert.equal(heading.textContent,'Heading');
  assert.equal(footer.textContent,'Caption');
  assert.equal(debug.textContent,'example · action');
  assert.equal(document.documentElement.lang,'en-IN');
  assert.throws(()=>render('missing'),/Unknown scene/);
  scenes.example.objects[1].id='one';
  assert.throws(()=>render('example'),/unique stable IDs/);
}
console.log('PASS shared scene view, all ten hosts, dynamic Paper behavior and source fingerprints');
