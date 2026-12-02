import assert from 'node:assert/strict';
import {waitForPageTarget} from '../lib/chrome.mjs';

const target = 'ws://127.0.0.1:9222/devtools/page/test';
const response = payload => ({ok:true,json:async()=>payload});
function harness(overrides={}) {
  let time=0;
  return {readPort:async()=> '9222\n/devtools/browser/test',checkAlive:()=>{},deadline:1000,
    now:()=>time,pause:async ms=>{time+=ms;},...overrides};
}
let attempts=0, reads=0;
assert.equal(await waitForPageTarget(harness({
  readPort:async()=>++reads===1?'':'9222',
  request:async(url,{signal})=>{
    assert.equal(url,'http://127.0.0.1:9222/json/list');
    assert.ok(signal instanceof AbortSignal);
    switch(++attempts){
      case 1: throw new DOMException('cold startup','TimeoutError');
      case 2: return {ok:false,status:503};
      case 3: return response([]);
      default: return response([{type:'page',webSocketDebuggerUrl:target}]);
    }
  }
})),target);
assert.equal(attempts,4);
assert.equal(reads,5);
await assert.rejects(waitForPageTarget(harness({deadline:250,request:async()=>response([])})),/initial page target not ready/);
await assert.rejects(waitForPageTarget(harness({deadline:200,readPort:async()=>''})),/DevToolsActivePort not discovered/);
await assert.rejects(waitForPageTarget(harness({deadline:200,request:async()=>response([{type:'page',webSocketDebuggerUrl:'ws://example.com:9222/page'}])})),/invalid local DevTools target/);
let checks=0;
await assert.rejects(waitForPageTarget(harness({checkAlive:()=>{if(++checks===2)throw Error('browser exited');},request:async()=>response([])})),/browser exited/);
console.log('DevTools readiness, retry, timeout, local-only target and early-exit regressions passed.');
