// RC.21 headline thumbnail from the chosen cover frame (Node + local Chromium; no network, no fonts to install).
//
//   node scripts/thumbnail.mjs --frame cover-frame.png --headline "Why NASA's probe came home" --out thumbnail.png
//        [--width 1280 --height 720] [--lang en] [--accent #ffd166] [--mark brand.png]
//
// The browser shapes every script the system fonts support (Devanagari, Telugu, Tamil, Kannada, Latin), which FFmpeg
// drawtext does not. The headline is fitted by measuring the rendered text; the result reports the font size and whether
// it fitted. It does not judge whether the thumbnail is attractive or truthful: check the image yourself.
import {readFile, writeFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {findChrome, launch} from './lib/chrome.mjs';

const MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp'};
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
async function dataUrl(file) {
  const type = MIME[extname(file).toLowerCase()];
  if (!type) throw Object.assign(new Error('image must be png, jpg or webp: ' + file), {usage: true});
  return `data:${type};base64,${(await readFile(file)).toString('base64')}`;
}

export function page({frame, headline, width, height, lang = 'en', accent = '#ffd166', mark = null, headlineSide=null}) {
  const portrait = height > width;
  const side=headlineSide==='auto'?(portrait?'bottom':'left'):headlineSide;
  const horizontal=side==='left'||side==='right';
  const placement=horizontal?side+':5.5%;width:42%;top:50%;transform:translateY(-50%)':'left:6%;right:6%;'+side+':5%';
  const panel=horizontal?'width:48%;'+(side==='left'?'left:52%;right:0':'right:52%;left:0'):'height:55%;'+(side==='top'?'top:45%;bottom:0':'bottom:45%;top:0');
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><style>
  html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:#000}
  .bg{position:absolute;inset:0;background:url("${frame}") center/cover no-repeat}
  .shade{position:absolute;inset:0;background:linear-gradient(${portrait ? '180deg,rgba(0,0,0,0) 35%,rgba(0,0,0,.82) 100%' : '90deg,rgba(0,0,0,.84) 0%,rgba(0,0,0,.55) 48%,rgba(0,0,0,0) 72%'})}
  ${headlineSide?`.shade{background:linear-gradient(135deg,#111827,#080d16);z-index:0}.bg{${panel};background-size:contain;z-index:1}.h{z-index:2}.mark{z-index:3}`:""}
  .h{position:absolute;${headlineSide?placement:portrait ? `left:6%;right:6%;bottom:9%` : `left:5.5%;width:52%;top:50%;transform:translateY(-50%)`};
     font-family:"Noto Sans","Noto Sans Devanagari","Noto Sans Telugu","Noto Sans Tamil","Noto Sans Kannada","Nirmala UI","Segoe UI",Arial,sans-serif;
     font-weight:800;line-height:1.08;color:#fff;letter-spacing:-.01em;text-shadow:0 3px 18px rgba(0,0,0,.6);overflow-wrap:break-word}
  .h::before{content:"";display:block;width:3.2em;height:.16em;background:${esc(accent)};margin-bottom:.32em;border-radius:.08em}
  .mark{position:absolute;right:3%;top:4%;height:${Math.round(Math.min(width, height) * .09)}px}
  </style></head><body><div class="bg"></div><div class="shade"></div><div class="h" id="h">${esc(headline)}</div>
  ${mark ? `<img class="mark" src="${mark}">` : ''}</body></html>`;
}

export async function thumbnail({frame, headline, out, width = 1280, height = 720, lang = 'en', accent = '#ffd166', mark = null, chrome, headlineSide=null}) {
  if (typeof headline !== 'string' || !headline.trim() || headline.length > 100) throw Object.assign(new Error('--headline needs 1..100 characters'), {usage: true});
  if (!(width >= 320 && width <= 3840 && height >= 320 && height <= 3840)) throw Object.assign(new Error('size must be 320..3840'), {usage: true});
  if(headlineSide!==null&&!['auto','left','right','top','bottom','overlay'].includes(headlineSide))throw Error('invalid headline side');
  // Explicit overlay reuses the original full-frame layout; panel behavior is unchanged.
  const overlay = headlineSide === 'overlay';
  if (overlay) headlineSide = null;
  const side=headlineSide==='auto'?(height>width?'bottom':'left'):headlineSide;
  const maxHeight=side?(['top','bottom'].includes(side)?.35:.78):(height>width?.42:.78);
  const html = page({frame: await dataUrl(frame), headline: headline.trim(), width, height, lang, accent, mark: mark ? await dataUrl(mark) : null, headlineSide});
  const b = await launch({chrome: findChrome(chrome), width, height});
  try {
    await b.call('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false});
    await b.evaluate(`document.open(); document.write(${JSON.stringify(html)}); document.close(); new Promise(r => { const imgs = [...document.images]; Promise.all([document.fonts.ready, ...imgs.map(i => i.decode().catch(() => {}))]).then(() => setTimeout(r, 30)); })`);
    // Largest font size at which the headline stays inside its box and within three lines.
    const fit = await b.evaluate(`(() => { const h = document.getElementById('h'), portrait = ${height > width}, limitH = innerHeight * ${maxHeight};
      let lo = 12, hi = Math.round(Math.min(innerWidth, innerHeight) * ${height > width ? .13 : .16}), best = lo;
      const fits = s => { h.style.fontSize = s + 'px'; const lines = Math.round(h.getBoundingClientRect().height / (s * 1.08)); return h.scrollWidth <= h.clientWidth + 1 && h.getBoundingClientRect().height <= limitH && lines <= 4; };
      while (lo <= hi) { const m = (lo + hi) >> 1; if (fits(m)) { best = m; lo = m + 1; } else hi = m - 1; }
      h.style.fontSize = best + 'px'; const r = h.getBoundingClientRect();
      const bg=document.querySelector('.bg').getBoundingClientRect();
      const overlap=Math.max(0,Math.min(r.right,bg.right)-Math.max(r.left,bg.left))*Math.max(0,Math.min(r.bottom,bg.bottom)-Math.max(r.top,bg.top));
      return {fontPx: best, fitted: fits(best) && r.top >= 0 && r.bottom <= innerHeight && r.left>=0 && r.right<=innerWidth && (!${!!headlineSide} || overlap<1), panelOverlap:${!!headlineSide}?overlap:null, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]}; })()`);
    const shot = await b.call('Page.captureScreenshot', {format: 'png', captureBeyondViewport: false});
    await writeFile(out, Buffer.from(shot.data, 'base64'));
    return {schema: 'video-creator.thumbnail', version: 1, file: out, width, height, headline: headline.trim(), lang, ...fit, headlineSide:overlay?'overlay':side,
      scope: 'layout measurement only; inspect the image for legibility, truthfulness and appeal'};
  } finally { await b.close(); }
}

export async function main(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) { if (!argv[i].startsWith('--') || i + 1 >= argv.length) throw Object.assign(new Error('bad argument ' + argv[i]), {usage: true}); a[argv[i].slice(2)] = argv[++i]; }
  if (!a.frame || !a.headline || !a.out) throw Object.assign(new Error('--frame, --headline and --out are required'), {usage: true});
  return thumbnail({frame: a.frame, headline: a.headline, out: a.out, width: a.width ? Number(a.width) : 1280, height: a.height ? Number(a.height) : 720,
    lang: a.lang ?? 'en', accent: a.accent ?? '#ffd166', mark: a.mark ?? null, chrome: a.chrome, headlineSide:a['headline-side']??null});
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main(process.argv.slice(2)).then(r => { console.log(JSON.stringify(r)); if (!r.fitted) process.exitCode = 1; },
    e => { console.error('thumbnail: ' + e.message); process.exitCode = e.usage ? 2 : 1; });
}
