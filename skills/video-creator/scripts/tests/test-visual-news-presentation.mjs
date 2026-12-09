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
  // Real browser shaping, exact Unicode text, bounded font fitting and seek
  // stability. These fixtures test layout, not native-language fluency.
  const fit=await page.evaluate(`(()=>{
    document.documentElement.removeAttribute('data-presentation');document.documentElement.removeAttribute('data-vc-theme');
    document.head.innerHTML='';document.body.innerHTML=${JSON.stringify(html)};${source}
    document.documentElement.style.setProperty('--caption-max-lines','1');
    const o=${JSON.stringify(base)},p=vcPresentation.install({...o,topic:{presentation:{mode:'full-bleed',captions:{layout:'fit',minScale:.8}}}});
    const f=document.querySelector('footer');
    f.lang='kn-IN';
    const texts=['ಕನ್ನಡ  ವಿಜ್ಞಾನ','हिंदी विज्ञान','తెలుగు విజ్ఞానం','தமிழ் அறிவியல்','Energy  and motion'];
    const rows=texts.map((text,i)=>{
      const cue={id:10+i,start:0,end:3,text};p.render(.5,cue);
      const size=getComputedStyle(f).fontSize,exact=f.textContent===text;
      p.setup();p.render(1,cue);return {exact,stable:size===getComputedStyle(f).fontSize,status:f.dataset.layoutFit};
    });
    // Find a boundary case in this host's actual font, not a guessed width.
    let shrunk=false;
    for(let n=4;n<=30;n++){
      p.render(.6,{id:30+n,start:0,end:3,text:'W'.repeat(n)});
      const size=parseFloat(getComputedStyle(f).fontSize);
      if(f.dataset.layoutFit==='passed'&&size<47.99&&size>=38.39){shrunk=true;break;}
    }
    const impossible={id:99,start:0,end:3,text:'W'.repeat(120)};p.render(.6,impossible);
    const rejected=f.dataset.layoutFit==='failed',min=parseFloat(getComputedStyle(f).fontSize);
    const findings=[],box=e=>e.getBoundingClientRect(),inside=(r,b)=>r.left>=b.left-1&&r.right<=b.right+1&&r.top>=b.top-1&&r.bottom<=b.bottom+1;
    vcPresentation.inspectCaption({footer:f,current:impossible,shown:()=>true,add:(type,id,evidence)=>findings.push({type,evidence}),safe:box(document.querySelector('[data-safe]')),inside,rect:r=>({x:r.x,y:r.y,w:r.width,h:r.height})});
    return {rows,shrunk,rejected,min,findings};
  })()`);
  assert.ok(fit.rows.every(r=>r.exact&&r.stable),JSON.stringify(fit.rows));
  assert.ok(fit.shrunk&&fit.rejected&&fit.min>=38.39&&fit.findings.some(x=>x.type==='caption-layout'),JSON.stringify(fit));
  console.log('P07 exact multilingual text, stable bounded fit and overflow refusal passed.');
  const legacy=await page.evaluate(`(()=>{document.documentElement.removeAttribute('data-presentation');document.documentElement.removeAttribute('data-vc-theme');document.head.innerHTML='';document.body.innerHTML=${JSON.stringify(html)};${source}
    const o=${JSON.stringify(base)},a=vcPresentation.install({...o,topic:{presentation:{mode:'full-bleed'}}});return {theme:a.summary.theme??null,root:document.documentElement.dataset.vcTheme??null};})()`);
  assert.deepEqual(legacy,{theme:null,root:null});
  console.log('Visual News shared presentation: nine stylesheets and legacy isolation passed.');
}finally{await page.close();}
