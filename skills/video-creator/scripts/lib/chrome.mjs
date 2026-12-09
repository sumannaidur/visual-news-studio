// Headless Chromium driver over the DevTools protocol (Node 22+ built-in WebSocket; no dependencies).
// Ported from the tested experiments/E05/render.mjs launcher (same flags, isolated temporary profile, device scale 1).
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const CANDIDATES = [process.env.VC_CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];

export function findChrome(explicit) {
  const found = [explicit, ...CANDIDATES].find(path => path && existsSync(path));
  if (!found) throw Object.assign(new Error('No Chromium-family browser found; pass --chrome or set VC_CHROME'), {stage: 'render', code: 'missing-browser'});
  return found;
}

// Network isolation (P026.2): rendered pages may load only local content. Every page request passes through the DevTools
// Fetch domain: file:, data:, blob: and about: continue, anything else is failed before it leaves the browser and recorded.
// The next evaluate() then throws [network-blocked], so a render or preflight that needed a remote asset fails explicitly
// instead of rendering without it. Host-name resolution is also disabled (second layer, also covering non-HTTP schemes).
// The DevTools connection itself is made by Node to 127.0.0.1 and is not affected.
export const LOCAL_SCHEMES = /^(file|data|blob|about):/i;
const redactUrl = url => { try { const u = new URL(url); return `${u.protocol}//${u.host}${u.pathname}`; } catch { return String(url).split('?')[0]; } };

// DevToolsActivePort can appear before the HTTP server or initial page is ready.
// One bounded deadline covers both port discovery and transient endpoint failures.
export async function waitForPageTarget({readPort, checkAlive, deadline, request = fetch, now = () => performance.now(), pause = delay}) {
  let reason = 'DevToolsActivePort not discovered';
  while (now() < deadline) {
    checkAlive();
    const raw = await readPort();
    const port = Number(String(raw).split('\n')[0].trim());
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      const remaining = Math.floor(deadline - now());
      if (remaining <= 0) break;
      try {
        const response = await request(`http://127.0.0.1:${port}/json/list`, {signal: AbortSignal.timeout(Math.min(5000, remaining))});
        if (!response.ok) throw Error('HTTP ' + response.status);
        const targets = await response.json();
        const target = Array.isArray(targets) && targets.find(t => t?.type === 'page' && typeof t.webSocketDebuggerUrl === 'string');
        if (target) {
          const url = new URL(target.webSocketDebuggerUrl);
          if (url.protocol !== 'ws:' || url.hostname !== '127.0.0.1' || Number(url.port) !== port || url.username || url.password) throw Error('invalid local DevTools target');
          checkAlive();
          if (now() < deadline) return url.href;
        }
        reason = 'initial page target not ready';
      } catch (error) { reason = 'DevTools endpoint not ready: ' + (error.name || 'Error') + ': ' + error.message; }
    }
    const remaining = deadline - now();
    if (remaining > 0) await pause(Math.min(100, remaining));
  }
  checkAlive();
  throw Error(reason);
}

export async function launch({chrome, width, height, browserArgs = []}) {
  const executable = findChrome(chrome);
  const profile = await mkdtemp(join(tmpdir(), 'vc-chrome-'));
  const browser = spawn(executable, ['--headless', '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + profile,
    '--host-resolver-rules=MAP * ~NOTFOUND', ...browserArgs, 'about:blank'], {windowsHide: true, stdio: ['ignore', 'ignore', 'pipe']});
  let ws, spawnError, exited = false, exitInfo = null, stderrTail = '';
  // Drain stderr throughout the session; retain only a bounded startup diagnostic.
  browser.stderr.setEncoding('utf8');
  browser.stderr.on('data', chunk => { stderrTail = (stderrTail + chunk).slice(-4096); });
  browser.on('error', error => { spawnError = error; });
  browser.once('exit', (code, signal) => { exited = true; exitInfo = {code, signal}; });
  const startupError = reason => Object.assign(new Error(
    'Chrome DevTools did not start: ' + reason +
    (exitInfo ? ' (exit ' + JSON.stringify(exitInfo) + ')' : '') +
    (stderrTail.trim() ? '\nChromium stderr (tail):\n' + stderrTail.trim() : '\nNo Chromium stderr captured.')
  ), {code: 'browser-startup'});
  let closing;
  const close = () => closing ??= (async () => {
    ws?.close();
    if (!exited && !spawnError) {
      // Register the listener before requesting termination. Bound the wait;
      // do not claim that Chrome's descendant processes have all exited.
      const stopped = new Promise(resolve => {
        const timer = setTimeout(done, 2000);
        function done() { clearTimeout(timer); browser.off('exit', done); browser.off('error', done); resolve(); }
        browser.once('exit', done); browser.once('error', done);
      });
      browser.kill();
      await stopped;
    }
    browser.stderr.destroy();
    await rm(profile, {recursive: true, force: true}).catch(() => {});
  })();
  try {
    const deadline = performance.now() + 60000;
    const checkAlive = () => {
      if (spawnError) throw startupError(spawnError.message);
      if (exited) throw startupError('browser exited before DevTools connection');
    };
    let target;
    try {
      target = await waitForPageTarget({
        readPort: () => readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => ''),
        checkAlive, deadline
      });
      checkAlive();
      const remaining = Math.floor(deadline - performance.now());
      if (remaining <= 0) throw Error('WebSocket connection deadline elapsed');
      ws = new WebSocket(target);
      await once(ws, 'open', {signal: AbortSignal.timeout(remaining)});
    } catch (error) {
      if (error.code === 'browser-startup') throw error;
      throw startupError(error.message);
    }
    let id = 0;
    // Each DevTools call is bounded (12 s by default). A caller may pass a longer explicit bound for one-time work such as
    // building a Cinematic World (procedural planet textures, three.js setup); per-frame calls keep the default.
    const call = (method, params = {}, timeoutMs = 12000) => new Promise((resolve, reject) => {
      const request = ++id;
      const timer = setTimeout(() => { ws.removeEventListener('message', receive); reject(new Error(method + ' timed out')); }, timeoutMs);
      function receive(event) {
        const message = JSON.parse(event.data);
        if (message.id !== request) return;
        clearTimeout(timer);
        ws.removeEventListener('message', receive);
        message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
      }
      ws.addEventListener('message', receive);
      ws.send(JSON.stringify({id: request, method, params}));
    });
    const version = (await call('Browser.getVersion')).product;
    const blocked = [];
    ws.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.method !== 'Fetch.requestPaused') return;
      const {requestId, request} = message.params;
      const allow = LOCAL_SCHEMES.test(request.url);
      if (!allow) blocked.push(redactUrl(request.url));
      ws.send(JSON.stringify({id: ++id, method: allow ? 'Fetch.continueRequest' : 'Fetch.failRequest', params: allow ? {requestId} : {requestId, errorReason: 'BlockedByClient'}}));
    });
    await call('Fetch.enable', {patterns: [{urlPattern: '*'}]});
    await call('DOM.enable'); await call('CSS.enable'); await call('Page.enable');
    await call('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
    const evaluate = async (expression, timeoutMs = 12000) => {
      const reply = await call('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true}, timeoutMs);
      if (blocked.length) throw Object.assign(new Error(`[network-blocked] the rendered page requested non-local resources, which are not allowed: ${[...new Set(blocked)].slice(0, 5).join(', ')}`), {code: 'network-blocked'});
      if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || 'Browser evaluation failed');
      return reply.result.value;
    };
    return {call, evaluate, version, close, blocked};
  } catch (error) { await close(); throw error; }
}

// Both native SVG hosts share browser ownership, readiness and frame diagnostics.
// A failed host or source preparation must not leak the browser on a small machine.
export async function openRenderHost({chrome, width, height, browserArgs, hostUrl, renderFunction, label}, prepare, launchPage = launch, pause = delay) {
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(renderFunction)) throw Error('invalid render function');
  const page = await launchPage({chrome, width, height, browserArgs});
  try {
    const navigation = await page.call('Page.navigate', {url: hostUrl});
    if (navigation?.errorText) throw Error(label + ' host navigation failed: ' + navigation.errorText);
    let ready;
    for (let tries = 0; tries < 50 && !ready; tries++) {
      try {
        ready = await page.evaluate('document.readyState==="complete" && typeof ' + renderFunction + '==="function" ? document.fonts.ready.then(()=>true) : null');
      } catch (error) {
        if (error.code === 'network-blocked') throw error;
      }
      if (!ready) await pause(100);
    }
    if (!ready) throw Error(label + ' host page did not load');
    return await prepare(page);
  } catch (error) {
    await page.close();
    throw error;
  }
}

export function seekRenderHost(evaluate, shotGlobal, t) {
  if (!['paperShots','techShots'].includes(shotGlobal) || !Number.isFinite(t)) throw Error('invalid native frame seek');
  return evaluate(`(() => {
        const state=${shotGlobal}.renderAt(${t});
        const outside=[], box=el=>el.getBoundingClientRect();
        const safe=box(document.querySelector('[data-safe]')), stage=box(document.querySelector('.story-stage'));
        const inside=(r,b,m=1)=>r.left>=b.left-m&&r.top>=b.top-m&&r.right<=b.right+m&&r.bottom<=b.bottom+m;
        const shown=el=>{for(let n=el;n&&n!==document.body;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)<=.005)return false}return true};
        const fb=document.documentElement.dataset.presentation==='full-bleed', textBox=fb?safe:stage;
        if(!fb&&!inside(stage,safe)) outside.push('stage');
        const footer=document.querySelector('footer');
        if(shown(footer)&&!inside(box(footer),safe)) outside.push('caption');
        const hook=document.querySelector('#vc-hook .vc-hook-text');
        if(hook&&shown(hook)&&!inside(box(hook),safe)) outside.push('hook');
        const title=box(document.querySelector('h1'));
        if(title.width||title.height) outside.push('headline-visible');
        const labels=[];
        for(const el of document.querySelectorAll('[data-text]:not([hidden])')) {
          if(!shown(el)) continue;
          const r=box(el), range=document.createRange();
          range.selectNodeContents(el);
          if([...range.getClientRects()].some(q=>q.width&&(q.left<r.left-2||q.right>r.right+2||q.top<r.top-2||q.bottom>r.bottom+2))) outside.push('text-overflow:'+el.textContent);
          if(el.classList.contains('piece-label')) {
            labels.push({id:el.parentElement.id,x:r.x,y:r.y,width:r.width,height:r.height});
            if(!inside(r,textBox,0)) outside.push('label-clipped:'+el.textContent);
          }
        }
        for(const el of document.querySelectorAll('.piece.plate.cover')) if(!inside(stage,box(el),.5)) outside.push('plate-gap:'+el.id);
        if(document.documentElement.scrollWidth!==innerWidth||document.documentElement.scrollHeight!==innerHeight) outside.push('viewport');
        for(const {id,after} of ${shotGlobal}.checks.absentAfter) {
          const el=document.getElementById(id);
          if(${t}>after && el && Number(el.style.opacity)>.005) outside.push('present-after:'+id);
        }
        const opacity=Object.fromEntries([...document.querySelectorAll('.piece')].map(el=>[el.id,Number(el.style.opacity)]));
        return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve({...state,labels,opacity,outside}))));
      })()`);
}

// O08: conservative browser snapshot of the current self-contained SVG/HTML
// scene. This is not a generic DOM equivalence or arbitrary-JS proof. Exclude
// media, active animations, external references and unsupported browser state.
export async function selfContainedVisualState(evaluate){
 return evaluate(`(() => {
  if(document.fonts.status!=='loaded'||document.getAnimations().length||
     document.querySelector('canvas,video,audio,img,iframe,object,embed,image,foreignObject,animate,animateMotion,animateTransform,set,input,textarea,select')||
     [...document.querySelectorAll('*')].some(e=>e.shadowRoot))return null;
  const staticFiles=new Set(['paper.css','story.css','tech.css','view.js'].map(x=>new URL(x,location.href).href));
  if(performance.getEntriesByType('resource').some(e=>!staticFiles.has(e.name)))return null;
  for(const e of document.querySelectorAll('[href],[src],[xlink\\\\:href]')){
   for(const key of ['href','src','xlink:href']){
    const v=e.getAttribute(key);if(v===null)continue;
    if(v.startsWith('#'))continue;
    if((e.localName==='link'||e.localName==='script')&&staticFiles.has(new URL(v,location.href).href))continue;
    return null;
   }
  }
  let css;
  try{css=[...document.styleSheets].map(s=>{
    let rules;
    try{rules=[...s.cssRules].map(r=>r.cssText).join('\\n');}
    catch(error){if(!staticFiles.has(s.href))throw error;rules='pinned-external:'+s.href;}
    return {rules,href:s.href,disabled:s.disabled,media:s.media.mediaText};
  });}catch{return null;}
  const html=document.documentElement.outerHTML;
  const content=html+'\\n'+css.map(s=>s.rules).join('\\n');
  if(content.length>2*1024*1024||/\\burl\\(\\s*['"]?(?!#)[^)'"]+/i.test(content.replace(/url\\(\\s*['"]?#[^)]*\\)/gi,''))||
     /@import\\b|@font-face\\b/i.test(content))return null;
  return JSON.stringify({html,css,platform:navigator.platform,viewport:[innerWidth,innerHeight,devicePixelRatio],focus:document.activeElement?.tagName});
 })()`);
}

// Same-state clean evidence: hide only the native full-bleed caption overlay.
// Never reflow the stage or hide authored labels. Restore opacity after capture.
export async function captureWithoutCaption(evaluate,capture,original=null){
  const state=await evaluate(`(() => {
    const nodes=document.querySelectorAll('footer.story-caption');
    if(document.documentElement.dataset.presentation!=='full-bleed'||nodes.length!==1)throw Error('paired clean capture requires one full-bleed native caption overlay');
    const el=nodes[0],cs=getComputedStyle(el);
    if(cs.display==='none'||Number(cs.opacity)===0)return {hidden:true};
    const prior={value:el.style.getPropertyValue('opacity'),priority:el.style.getPropertyPriority('opacity')};
    el.style.setProperty('opacity','0','important');
    return new Promise((resolve,reject)=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(Number(getComputedStyle(el).opacity)!==0)reject(Error('caption overlay did not become invisible'));
      else resolve(prior);
    })));
  })()`);
  if(state.hidden)return original??await capture();
  try{return await capture();}
  finally{
    await evaluate(`(() => {
      const el=document.querySelector('footer.story-caption'),prior=${JSON.stringify(state)};
      if(prior.value)el.style.setProperty('opacity',prior.value,prior.priority);
      else el.style.removeProperty('opacity');
      return new Promise(resolve=>requestAnimationFrame(()=>resolve(true)));
    })()`);
  }
}
