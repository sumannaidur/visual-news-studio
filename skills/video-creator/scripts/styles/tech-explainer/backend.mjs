// Tech Explainer rendering backend (style implementation #2, P017.1): Chromium + inline SVG + the tech shot engine.
// Implements the renderer backend contract documented in references/rendering.md.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findChrome, openRenderHost, seekRenderHost, captureWithoutCaption, selfContainedVisualState } from '../../lib/chrome.mjs';
import { inspectComposition } from '../../lib/composition.mjs';
import { measureActionDOM } from '../../lib/action-checks.mjs';
import { inspectDom } from '../../lib/prerender.mjs';
import {sceneRuntimeSources,loadSceneRuntime} from '../shared/scene-runtime.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const BROWSER_ARGS = ['--disable-gpu'];

// Shared shot-core backend factory (P017.2). Tech Explainer is its first user; another style passes its own folder,
// host page, kit, stylesheet and topic global, and reuses this engine, view and preflight inspection unchanged.
// `prepare({topicOptions})` (optional, async) returns script evaluated before the topic, e.g. verified media (P017.7).
export function createShotBackend({name, dir = here, host = 'host.html', kit = 'kit.js', styleFiles = ['tech.css'], topicGlobal = 'techTopic', label = 'Tech Explainer', prepare = null, browserArgs = BROWSER_ARGS, extraSources = [], installTimeoutMs = 12000} = {}) {
  const core = ['engine.js', 'view.js', 'backend.mjs', '../shared/presentation.js', '../shared/texture.js', '../shared/motion.js', '../../lib/chrome.mjs', '../../lib/action-checks.mjs','../paper-explainer/kit.js','../paper-explainer/construction.js'].map(f => join(here, f));
  return {
  name,
  // Files whose contents can change pixels; hashed into the checkpoint configuration.
  sources: [...sceneRuntimeSources, ...core, ...[kit, host, ...styleFiles, ...(dir === here ? [] : ['backend.mjs'])].map(f => join(dir, f)), ...extraSources],
  settings: {browserArgs, deviceScaleFactor: 1},
  // Resolved-plan timing contracts this backend consumes (scripts/lib/resolved-plan.mjs).
  plans: ['video-creator.render-plan/1'],
  // Caption timing contracts this backend renders (scripts/lib/captions.mjs); the visual treatment is this style's own.
  captions: ['video-creator.captions/1'],
  // Geometry checks this backend's inspect(t) performs for scripts/preflight.mjs (Tech Explainer rules: the same geometry checks, applied to this style's own DOM).
  preflight: {checks: ['safe-area', 'text-clipping', 'required-object-bounds', 'invalid-transform', 'visibility-requirement', 'plate-coverage', 'viewport', 'caption-layout', 'ink-legibility', 'data-marks', 'mechanism', ...(name === 'x-ray-explainer' ? ['xray-disclaimer'] : [])]},
  // Read-only requirement probe for doctor.py (does not launch the browser).
  requirements: [{name: 'chromium-browser', required: true, purpose: 'headless frame rendering'}],
  probe({chrome} = {}) {
    try { return {ok: true, browser: findChrome(chrome)}; } catch (error) { return {ok: false, code: error.code ?? 'missing-browser', reason: error.message}; }
  },
  async open({chrome, width, height, locale, font}) {
    return openRenderHost({chrome, width, height, browserArgs, hostUrl: pathToFileURL(join(dir, host)).href, renderFunction: 'renderTechScene', label}, async page => {
    const {call, evaluate} = page;
    const engine = await readFile(join(here, 'engine.js'), 'utf8'), kitSource = await readFile(join(dir, kit), 'utf8');
    const presentationSource = await readFile(join(here, '../shared/presentation.js'), 'utf8'), texture = await readFile(join(here, '../shared/texture.js'), 'utf8');
    const motionSource = await readFile(join(here, '../shared/motion.js'), 'utf8');
    const runtime = await loadSceneRuntime();
    const actorKit=await readFile(join(here,'../paper-explainer/kit.js'),'utf8'),actorMotion=await readFile(join(here,'../paper-explainer/construction.js'),'utf8');
    const capture=async ({format='png',quality,scale})=>Buffer.from((await call('Page.captureScreenshot',{
      format,fromSurface:true,...(format==='jpeg'?{quality}:{}),clip:{x:0,y:0,width,height,scale}
    })).data,'base64');
    return {
      captureClean:(spec,original=null)=>captureWithoutCaption(evaluate,()=>capture(spec),original),
      visualState:()=>selfContainedVisualState(evaluate),
      version: page.version,
      close: page.close,
      async install({timeline, topicSource, topicOptions, plan, captions, presentation, narrationData}) {
        const prelude = prepare ? await prepare({topicOptions}) : '';
        return evaluate(`(() => { ${presentationSource}
          ${texture}
          ${motionSource}
          ${runtime.script}
          ${engine}
          globalThis.paperShotArt=globalThis.techShotArt;
          ${actorKit}
          ${actorMotion}
          ${kitSource}
          globalThis.techTopicOptions = ${JSON.stringify(topicOptions ?? null)} ?? undefined;
          ${prelude}
          ${topicSource}
          const topic = globalThis.${topicGlobal};
          const result = installTechShots({timeline: ${JSON.stringify(timeline)}, narrationData: ${JSON.stringify(narrationData??null)}, topic,
            locale: ${JSON.stringify(locale ?? null)}, font: ${JSON.stringify(font ?? null)}${plan ? `, plan: ${JSON.stringify(plan)}` : ''}${captions ? `, captions: ${JSON.stringify(captions)}` : ''}${presentation ? `, presentation: ${JSON.stringify(presentation)}` : ''}});
          return {...result, sceneRuntime: vcSceneRuntime.metadata, composition: topic.composition}; })()`, installTimeoutMs);
      },
      ...(name === 'flat-science' ? {measureAction: (t, ids) => evaluate(`(() => { const state=techShots.renderAt(${Number(t)}); return {shot:state.shot, transition:state.transition, objects:(${measureActionDOM})(${JSON.stringify(ids)})}; })()`)} : {}),
      inspectComposition: spec => evaluate(`(${inspectComposition})(${JSON.stringify(spec)}, ${name === '3d-explainer'})`),
      inspectDom: (width, height) => evaluate(`(${inspectDom})(${Number(width)}, ${Number(height)})`),
      describe: () => evaluate(`({presentation: document.documentElement.dataset.presentation ?? 'framed', lang: document.documentElement.lang, captionFont: getComputedStyle(document.querySelector('footer')).fontFamily,
        labelFont: getComputedStyle(document.documentElement).getPropertyValue('--vc-font').trim()})`),
      seek: t => seekRenderHost(evaluate, 'techShots', t),
      // Cinematic World camera scouting: replace one view's camera with a world-frame framing (az/el/size/fov) for proofs.
      worldCamera: (view, spec) => evaluate(`(() => { const w = globalThis.vcWorldActive, v = w?.views.get(${JSON.stringify(String(view))});
        if (!v) throw new Error('unknown world view ' + ${JSON.stringify(String(view))}); const c = ${JSON.stringify(spec ?? {})};
        const subject = c.subject ?? v.camera?.subject ?? v.shadowSubject; if (!subject) throw new Error('view ' + ${JSON.stringify(String(view))} + ' has a custom camera; pass --subject <placed object id>');
        v.camera = vcWorld.cam.frame({subject, size: c.size ?? 'medium', az: c.az ?? 0, el: c.el ?? 10, fov: c.fov ?? 38, around: c.around ?? 'world', offset: c.offset ?? [0, 0]}); return true; })()`),
      // Cinematic World projection probe: screen position of a world point or object in a view at time t (tests, review facts).
      worldProject: (view, point, t, w = width, h = height) => evaluate(`globalThis.vcWorldActive.project(${JSON.stringify(view)}, ${JSON.stringify(point)}, ${Number(t)}, ${Number(w)}, ${Number(h)})`),
      worldCameraAt: (view, t) => evaluate(`globalThis.vcWorldActive.cameraAt(${JSON.stringify(view)}, ${Number(t)}, ${Number(width)} / ${Number(height)})`),
      // Cinematic World facts (subject identity, views, sets) and mechanism dependency checks at sample times; null for SVG styles.
      worldFacts: (times = []) => evaluate(`(() => { const w = globalThis.vcWorldActive; if (!w) return null;
        return {facts: w.facts(), mechanisms: w.checkMechanisms(${JSON.stringify(times.map(Number).filter(Number.isFinite))})}; })()`),
      // Preflight: structured geometry findings for time t without capturing pixels or waiting for paint.
      // Labels (text) must stay inside the stage; art objects only when the topic declares `required: true`.
      // Undeclared art may overflow (decorative bleed, off-screen entrances); required bounds are exempt during transitions.
      inspect: t => evaluate(`(() => {
        const state=techShots.renderAt(${t}), findings=[], exempt={transition:0, decorativeOffStage:0};
        const box=el=>el.getBoundingClientRect(), rect=r=>({x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)});
        const safe=box(document.querySelector('[data-safe]')), stage=box(document.querySelector('.story-stage'));
        const inside=(r,b,m=1)=>r.left>=b.left-m&&r.top>=b.top-m&&r.right<=b.right+m&&r.bottom<=b.bottom+m;
        const shown=el=>{for(let n=el;n&&n!==document.body;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden'||Number(s.opacity)<=.005)return false}return true};
        const add=(type,object,evidence)=>findings.push({type,object,evidence});
        const fb=document.documentElement.dataset.presentation==='full-bleed', textBox=fb?safe:stage;
        if(!fb&&!inside(stage,safe)) add('safe-area','stage',{box:rect(stage),safe:rect(safe)});
        const footer=document.querySelector('footer');
        const current=techShots.captions.find(c=>${t}>=c.start&&${t}<c.end)??null;
        globalThis.vcPresentation.inspectCaption({footer,current,shown,add,safe,inside,rect});
        const title=box(document.querySelector('h1'));
        if(title.width||title.height) add('visibility-requirement','headline',{reason:'hidden headline is visible'});
        for(const el of document.querySelectorAll('[data-text]:not([hidden])')) {
          if(!shown(el)) continue;
          const r=box(el), range=document.createRange(), owner=el.parentElement.id||el.className;
          range.selectNodeContents(el);
          if([...range.getClientRects()].some(q=>q.width&&(q.left<r.left-2||q.right>r.right+2||q.top<r.top-2||q.bottom>r.bottom+2))) add('text-clipping',owner,{reason:'text overflows its box',text:el.textContent,box:rect(r)});
          if(el.classList.contains('piece-label')&&!inside(r,textBox,0)) add('text-clipping',owner,{reason:fb?'label outside the text-safe area':'label outside the stage',text:el.textContent,box:rect(r),stage:rect(textBox)});
        }
        const shot=techShots.shots.find(s=>s.id===state.shot), scene=globalThis.techScenes[shot.scene];
        // Conservative X-Ray convention: every native shot carries an illustrative
        // label. This checks DOM visibility/bounds, not wording, contrast or occlusion by artwork.
        if(${JSON.stringify(name)}==='x-ray-explainer'&&!state.transition){
          const label=[...document.querySelectorAll('.label-disclaimer .piece-label')].find(el=>{
            const r=box(el);
            return shown(el)&&el.textContent.trim()&&r.width>0&&r.height>0&&inside(r,textBox,0);
          });
          if(!label)add('xray-disclaimer',shot.id,{reason:'nonempty visible in-bounds disclaimer required throughout X-Ray shot'});
        }
        for(const o of scene.objects) {
          const el=document.getElementById(o.id);
          if(!el||!shown(el)) continue;
          const r=box(el);
          if(inside(r,stage,1)) continue;
          if(!o.required) { if(!o.plate) exempt.decorativeOffStage++; continue; }
          if(state.transition) { exempt.transition++; continue; }
          add('required-object-bounds',o.id,{box:rect(r),stage:rect(stage)});
        }
        // Measure actual referenced SVG geometry, not just the outer CSS box.
        // A bound contour can be nonempty yet entirely outside its viewBox.
        const planned=techShots.plannedArtwork?.find(p=>p.shot===shot.id)?.objects??[];
        // For native-piece-only scenes, measure the actual SVG contour after
        // the camera and piece transforms, not only the required CSS box.
        // Plates, annotations, spatial and shared world carriers are not
        // treated as independent visible foreground art.
        const nativeForeground=planned.length&&planned.every(p=>p.carrier==='native-piece')
          ?scene.objects.filter(o=>o.art&&!o.plate&&planned.some(p=>p.id===o.id)).map(o=>o.id):[];
        const boundArtwork=[],plannedForeground=[];
        const boundIds=new Set(techShots.boundArtwork??[]);
        for(const id of new Set([...boundIds,...(techShots.strictAuthoring?nativeForeground:[])])){
          if(!scene.objects.some(o=>o.id===id))continue;
          const el=document.getElementById(id),svg=el?.querySelector('svg.piece-art'),use=svg?.querySelector('use');
          const report=row=>{if(boundIds.has(id))boundArtwork.push(row);if(nativeForeground.includes(id))plannedForeground.push(row);};
          if(!el||!svg||!use||!shown(el)){report({id,shown:false,visibleArea:0});continue;}
          const vb=svg.viewBox.baseVal,b=use.getBBox(),m=use.getScreenCTM();
          // Include a small conservative allowance for stroke-only geometry.
          const x=Math.max(vb.x,b.x-.5),y=Math.max(vb.y,b.y-.5),x2=Math.min(vb.x+vb.width,b.x+b.width+.5),y2=Math.min(vb.y+vb.height,b.y+b.height+.5);
          let area=0;
          if(m&&x2>x&&y2>y){
            const corners=[[x,y],[x2,y],[x2,y2],[x,y2]].map(([x,y])=>new DOMPoint(x,y).matrixTransform(m));
            const left=Math.max(stage.left,0,Math.min(...corners.map(p=>p.x))),right=Math.min(stage.right,innerWidth,Math.max(...corners.map(p=>p.x)));
            const top=Math.max(stage.top,0,Math.min(...corners.map(p=>p.y))),bottom=Math.min(stage.bottom,innerHeight,Math.max(...corners.map(p=>p.y)));
            area=Math.max(0,right-left)*Math.max(0,bottom-top);
          }
          report({id,shown:true,visibleArea:area,viewBox:[vb.x,vb.y,vb.width,vb.height],artBounds:[b.x,b.y,b.width,b.height]});
        }
        // A camera must not displace every drawn planned foreground subject.
        // Allow intentional individual crops, hidden entrances, and cuts.
        // This is a geometry check, not occlusion or pixel-quality scoring.
        const [cx,cy,z]=state.camera??[0,0,1],drawn=plannedForeground.filter(r=>r.shown);
        if(techShots.strictAuthoring&&!state.transition&&(Math.abs(cx)>1e-6||Math.abs(cy)>1e-6||Math.abs(z-1)>1e-6)
          &&drawn.length&&drawn.every(r=>r.visibleArea<=0))
          add('visibility-requirement','camera-subject-loss',{reason:'camera leaves all drawn planned foreground artwork outside the visible stage; use ctx.motion.cameraKey(t,{xPercent,yPercent,zoom}) or correct fractional raw camera offsets',camera:[cx,cy,z],subjects:drawn.map(r=>r.id)});
        for(const el of document.querySelectorAll('.story-stage *, footer')) {
          const s=el.style, bad=/NaN|Infinity/.test(s.transform+s.opacity+s.clipPath)||(s.opacity!==''&&!(Number(s.opacity)>=0&&Number(s.opacity)<=1));
          if(bad) add('invalid-transform',el.id||el.className,{transform:s.transform,opacity:s.opacity});
        }
        const cam=document.querySelector('.shot-camera'), zoom=parseFloat((cam?.style.transform??'').split('scale(')[1]);
        if(cam&&!(zoom>0)) add('invalid-transform','camera',{transform:cam.style.transform});
        for(const el of document.querySelectorAll('.piece.plate.cover')) if(shown(el)&&!inside(stage,box(el),.5)) add('plate-coverage',el.id,{box:rect(box(el)),stage:rect(stage)});
        if(document.documentElement.scrollWidth!==innerWidth||document.documentElement.scrollHeight!==innerHeight) add('viewport','document',{scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight]});
        for(const {id,after} of techShots.checks.absentAfter) {
          const el=document.getElementById(id);
          if(${t}>after&&el&&Number(el.style.opacity)>.005) add('visibility-requirement',id,{reason:'present after its declared exit',after});
        }
        if(fb) globalThis.vcPresentation.active.inspect({add, box, rect, inside, shown, transition:state.transition});
        // P024.1B ink-legibility: board lettering (text[data-ink-text], drawn as artwork) may be cropped by the camera, but
        // wherever it is written and at least 60% in view it must reach its data-min-px on screen and never sit under a visible caption.
        const ctx2=globalThis.__vcInkCtx??=document.createElement('canvas').getContext('2d'), hand=getComputedStyle(document.documentElement).getPropertyValue('--hand')||'sans-serif';
        const fr=box(footer), capOn=shown(footer)&&footer.textContent.trim()&&Number(footer.firstElementChild?.style.opacity??1)>.5;
        for(const host of document.querySelectorAll('.piece')){
          if(!shown(host)) continue;
          const sv=host.querySelector('svg.piece-art'), use=sv?.querySelector('use'), sym=use&&document.querySelector(use.getAttribute('href'));
          if(!sym) continue;
          const texts=sym.querySelectorAll('text[data-ink-text]'); if(!texts.length) continue;
          const draw=parseFloat(host.style.getPropertyValue('--draw')||'1'), ctm=sv.getScreenCTM();
          for(const el of texts){
            const st=el.getAttribute('style')||'', w=/var\\(--draw, 1\\) - ([0-9.]+)\\) \\/ ([0-9.]+)/.exec(st), prog=w?Math.max(0,Math.min(1,(draw-+w[1])/+w[2])):1;
            if(prog<.99) continue;
            const size=parseFloat((/font:\\s*\\d+\\s+([0-9.]+)px/.exec(st)||[0,40])[1]), caps=/uppercase/.test(st);
            ctx2.font='700 '+size+'px '+hand; const tw=ctx2.measureText(caps?el.textContent.toUpperCase():el.textContent).width;
            const x=+el.getAttribute('x'), y=+el.getAttribute('y'), anc=el.getAttribute('text-anchor'), x0=anc==='middle'?x-tw/2:anc==='end'?x-tw:x;
            const pts=[[x0,y-size*.8],[x0+tw,y-size*.8],[x0,y+size*.25],[x0+tw,y+size*.25]].map(([a,b])=>new DOMPoint(a,b).matrixTransform(ctm));
            const r={left:Math.min(...pts.map(q=>q.x)),right:Math.max(...pts.map(q=>q.x)),top:Math.min(...pts.map(q=>q.y)),bottom:Math.max(...pts.map(q=>q.y))};
            const ix=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0)), iy=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0)), inView=ix*iy/((r.right-r.left)*(r.bottom-r.top)||1);
            if(inView<.6) continue;
            const px=size*Math.hypot(ctm.a,ctm.b), min=+(el.dataset.minPx||26)*innerWidth/1080;
            if(px<min) add('ink-legibility',host.id,{reason:'board lettering smaller than its minimum',text:el.textContent,px:+px.toFixed(1),min:+min.toFixed(1)});
            if(capOn&&r.left<fr.right&&fr.left<r.right&&r.top<fr.bottom&&fr.top<r.bottom) add('ink-legibility',host.id,{reason:'board lettering under the caption',text:el.textContent});
          }
        }
        // P024.1B data-marks: declared data marks (dataMark: true) never use overshoot/settle/anticipate curves (false values)
        for(const d of techShots.checks.dataMarks??[]) add('data-marks',d.id,{reason:'data mark uses '+d.curve+' (it would show a false value)',kind:d.kind,at:d.at});
        // P024.1B mechanism: declared ratios hold at this frame (relative tolerance; transforms serialise to ~6 digits)
        for(const m of techShots.checks.ratios??[]){ const a=m.a(${t}), b=m.b(${t}), tol=m.tol??1e-5;
          if(!(Math.abs(b-m.ratio*a)<=tol*Math.max(1,Math.abs(b)))) add('mechanism',m.label??'ratio',{reason:'mechanism ratio violated',expected:m.ratio*a,actual:b}); }
        return {shot:state.shot, transition:state.transition, findings, exempt, zoom,boundArtwork,plannedForeground};
      })()`),
      capture,
    };
    });
  },
};
}

export const backend = createShotBackend({name: 'tech-explainer'});
