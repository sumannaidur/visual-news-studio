import assert from 'node:assert/strict';
import {launch} from '../lib/chrome.mjs';
import {measureActionDOM,runActionChecks} from '../lib/action-checks.mjs';

// Synthetic geometry fixture only; no reusable subject artwork.
const page=await launch({width:500,height:500,browserArgs:['--disable-gpu']});
try {
  const html='<svg width="0" height="0" style="position:absolute"><defs><symbol id="small" viewBox="0 0 10 10"><rect width="10" height="10" fill="orange"/></symbol><symbol id="large" viewBox="0 0 100 100"><rect width="100" height="100" fill="blue"/></symbol></defs></svg><main class="story-stage" style="position:fixed;inset:0"><div id="camera" style="position:absolute;inset:0;transform-origin:0 0"><div id="ground" class="piece" style="position:absolute;left:50px;top:50px"><svg class="piece-art" width="100" height="100" viewBox="0 0 100 100"><use href="#large"/></svg></div><div id="body" class="piece" style="position:absolute;left:95px;top:95px"><svg class="piece-art" width="10" height="10" viewBox="0 0 10 10"><use href="#small"/></svg></div></div></main>';
  await page.evaluate('document.body.innerHTML='+JSON.stringify(html));
  const plan={shots:[{id:'s',start:{seconds:0},end:{seconds:3},cues:['c']}],cues:{c:{seconds:0}}};
  const spec={schema:'video-creator.action-checks',version:1,shots:[{shot:'s',reviewOnly:[],checks:[{id:'move',kind:'travel',cue:'c',subject:'body',reference:'ground',meaning:'Relative geometric translation',frames:[0,30,60],points:[[0,0],[.3,0],[.6,0]],tolerance:.01}]}]};
  const measure=(t,ids,mode)=>page.evaluate('(()=>{ const b=document.getElementById("body"),camera=document.getElementById("camera"); b.className="piece"; b.style.opacity="1"; b.style.clipPath="none"; b.style.left=' + JSON.stringify((95+(mode==='move'||mode==='camera'?30*t:0))+'px') + '; camera.style.transform=' + JSON.stringify(mode==='camera'?'translate(5px,10px) scale('+(1+t*.2)+')':'none') + '; if('+JSON.stringify(mode)+'==="hidden")b.style.opacity="0"; if('+JSON.stringify(mode)+'==="plate")b.className="piece plate"; if('+JSON.stringify(mode)+'==="clipped")b.style.clipPath="inset(10%)"; return {shot:"s",transition:null,objects:('+measureActionDOM+')('+JSON.stringify(ids)+')};})()');
  for(const mode of ['move','camera','static','hidden','plate','clipped']){
    const result=await runActionChecks(spec,plan,30,{measureAction:(t,ids)=>measure(t,ids,mode)});
    assert.equal(result.status,['move','camera'].includes(mode)?'passed':'failed',mode+': '+JSON.stringify(result));
  }
  const contact={schema:'video-creator.action-checks',version:1,shots:[{shot:'s',reviewOnly:[],checks:[{id:'support',kind:'contact',cue:'c',subject:'body',reference:'ground',meaning:'Opposing projected art surfaces',frames:[30,60],subjectEdge:'bottom',tolerance:.01,minOverlap:.8}]}]};
  for(const mode of ['contact','gap','penetration','disjoint','zoom','rotate']){
    const measureContact=(t,ids)=>page.evaluate('(()=>{const b=document.getElementById("body"),cam=document.getElementById("camera");b.className="piece";b.style.opacity="1";b.style.clipPath="none";b.style.left='+JSON.stringify(mode==='disjoint'?'160px':'95px')+';b.style.top='+JSON.stringify(mode==='gap'?'38px':mode==='penetration'?'42px':'40px')+';b.style.transform='+JSON.stringify(mode==='rotate'?'rotate(10deg)':'none')+';cam.style.transform='+JSON.stringify(mode==='zoom'?'translate(5px,10px) scale('+(1+t*.2)+')':'none')+';return {shot:"s",transition:null,objects:('+measureActionDOM+')('+JSON.stringify(ids)+')};})()');
    const result=await runActionChecks(contact,plan,30,{measureAction:measureContact});
    assert.equal(result.status,['contact','zoom'].includes(mode)?'passed':'failed',mode+': '+JSON.stringify(result));
  }
  console.log('Twelve action geometry browser fixture cases passed.');
} finally {await page.close();}
