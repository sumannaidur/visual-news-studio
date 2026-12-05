import assert from 'node:assert/strict';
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
