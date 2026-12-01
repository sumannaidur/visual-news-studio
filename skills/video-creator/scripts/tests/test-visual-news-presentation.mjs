// Shared editorial theme regression against the nine existing style sheets; synthetic text only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {launch} from '../lib/chrome.mjs';
const read=p=>readFile(new URL(p,import.meta.url),'utf8');
const source=await read('../styles/shared/presentation.js');
const styles=['paper-explainer/story.css','tech-explainer/tech.css','whiteboard/board.css','flat-science/science.css','data-storytelling/data.css','kinetic-typography/type.css','x-ray-explainer/xray.css','documentary/doc.css','3d-explainer/stage3d.css'];
const page=await launch({width:540,height:960,browserArgs:['--disable-gpu']});
try{
  const caption={id:1,start:0,end:3,text:'A short example',words:[{from:0,to:1,at:0},{from:2,to:7,at:.5},{from:8,to:15,at:1}]};
  const base={captions:[caption],shots:[{id:'one',start:0,end:3}],duration:3,locale:'en-IN',preferred:'full-bleed'};
  const html='<main class="story-frame"><div class="story-safe" data-safe><section class="story-body"><div class="story-stage"></div></section><footer class="story-caption"></footer></div></main>';
  for(const file of styles){
    const css=await read('../styles/'+file);
    const result=await page.evaluate(`(()=>{document.documentElement.removeAttribute('data-presentation');document.documentElement.removeAttribute('data-vc-theme');document.documentElement.style.setProperty('--vc-font','sans-serif');document.head.innerHTML='';document.body.innerHTML=${JSON.stringify(html)};const st=document.createElement('style');st.textContent=${JSON.stringify(css)};document.head.append(st);${source}
      const o=${JSON.stringify(base)},t={presentation:{mode:'full-bleed',theme:'visual-news',hook:{text:'A short headline',highlight:'short',until:2}}};
      const p=vcPresentation.install({...o,topic:t});p.render(.6,o.captions[0]);
      const f=document.querySelector('footer'),line=f.querySelector('.ct'),word=f.querySelector('.is-active'),hook=document.querySelector('.vc-hook-text');
      const dims=()=>{const r=line.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
      const before=dims(),a={theme:p.summary.theme,root:document.documentElement.dataset.vcTheme,caption:getComputedStyle(line).color,active:getComputedStyle(word).color,hook:getComputedStyle(hook).color,bg:getComputedStyle(line).backgroundColor};
      p.render(1.2,o.captions[0]);a.stable=JSON.stringify(before)===JSON.stringify(dims());p.render(2.5,o.captions[0]);a.hookHidden=document.querySelector('.vc-hook').style.visibility==='hidden';
      let invalid=0;
      for(const presentation of [{mode:'full-bleed',theme:'invalid'},{mode:'framed',theme:'visual-news'}])try{vcPresentation.install({...o,preferred:null,topic:{presentation}})}catch{invalid++}
      a.invalid=invalid;return a;})()`);
    assert.equal(result.theme,'visual-news',file);assert.equal(result.root,'visual-news',file);
    assert.equal(result.caption,'rgb(244, 243, 237)',file);assert.equal(result.active,'rgb(255, 207, 90)',file);
    assert.equal(result.hook,'rgb(244, 243, 237)',file);assert.ok(result.bg.startsWith('rgba(11, 20, 34,'),file);
    assert.ok(result.stable&&result.hookHidden&&result.invalid===2,file+': '+JSON.stringify(result));
    console.log('Theme CSS: '+file+' passed');
  }
  const legacy=await page.evaluate(`(()=>{document.documentElement.removeAttribute('data-presentation');document.documentElement.removeAttribute('data-vc-theme');document.head.innerHTML='';document.body.innerHTML=${JSON.stringify(html)};${source}
    const o=${JSON.stringify(base)},a=vcPresentation.install({...o,topic:{presentation:{mode:'full-bleed'}}});return {theme:a.summary.theme??null,root:document.documentElement.dataset.vcTheme??null};})()`);
  assert.deepEqual(legacy,{theme:null,root:null});
  console.log('Visual News shared presentation: nine stylesheets and legacy isolation passed.');
}finally{await page.close();}
