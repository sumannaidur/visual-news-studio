// Tech Explainer shot engine (browser script, loaded by host.html via backend.mjs). Style implementation #2 (P017.1).
// Its shot core (plan, cues, camera, captions, tracks) follows the Paper Explainer engine; everything visual is its own:
// studio lighting instead of paper grain, rack-focus / iris / scan transitions, stroke-draw and glow motion channels.
// Language-neutral: caption/label font comes from the --vc-font CSS variable and the locale from options.
// Deterministic: every visual state is a pure function of the requested time in seconds.
(() => {
  // ---------- seeded art helpers (topic art may use these; they impose no visual template) ----------
  const f = n => n.toFixed(1);
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const smooth = pts => {
    const n = pts.length;
    let d = `M${mid(pts[n - 1], pts[0]).map(f).join(' ')}`;
    for (let i = 0; i < n; i++) d += ` Q${pts[i].map(f).join(' ')} ${mid(pts[i], pts[(i + 1) % n]).map(f).join(' ')}`;
    return d + 'Z';
  };
  const blob = (cx, cy, rx, ry, n, amp, seed) => smooth(Array.from({length: n}, (_, i) => {
    const a = i / n * Math.PI * 2, k = 1 + amp * (i % 2 ? 1 : -.35) + amp * .7 * (rnd(seed + i) - .5);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  }));
  const sym = (id, viewBox, body) => `<symbol id="${id}" viewBox="${viewBox}">${body}</symbol>`;
  // Compose original subject contours, set layers and material details in
  // factory-local coordinates. No stock artwork or forced visual treatment.
  const group = (body,{x=0,y=0,scale=1,rotate=0,opacity=1}={}) => {
    const values=[x,y,scale,rotate,opacity];
    if(typeof body!=='string'||!values.every(Number.isFinite)||scale<=0||opacity<0||opacity>1)
      throw Error('art.group: original SVG markup, finite local x/y, positive scale, rotation in degrees and opacity 0..1 required');
    return `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})" opacity="${opacity}">${body}</g>`;
  };
  globalThis.techShotArt = {f, rnd, mid, smooth, blob, sym, group};

  // ---------- motion primitives ----------
  const N = [0, 0, 0, 1, 1];
  // P022.2: shared/motion.js (when loaded) adds curves (inOut, outQuart, anticipate, overshoot, settle, hold); the four
  // original curves are defined first and never replaced, so legacy topics render identically.
  const ease = {...(globalThis.vcMotion?.ease ?? {}), linear: p => p, out: p => 1 - (1 - p) ** 3, in: p => p ** 3, smooth: p => p * p * (3 - 2 * p)};
  const clamp = v => Math.max(0, Math.min(1, v));
  const key = (t, v, curve = 'smooth') => [t, v, curve];
  const interp = (keys, t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
      const [a, va] = keys[i - 1], [b, vb, curve] = keys[i];
      const p = ease[curve](clamp((t - a) / (b - a)));
      return va.map((x, k) => x + (vb[k] - x) * p);
    }
    return keys.at(-1)[1];
  };
  const wave = (t, [amp, period, phase]) => amp * Math.sin(2 * Math.PI * t / period + phase);
  const parallax = [.45, .7, 1, 1, 1, 1.2];
  const insets = {diag: k => [0, k, k, 0], 'diag-up': k => [k, k, 0, 0], leftward: k => [0, 0, 0, k], up: k => [k, 0, 0, 0],
    rightward: k => [0, k, 0, 0], down: k => [0, 0, k, 0]};
  // Transitions (the outgoing shot owns them): rack focus, iris to a point, and a precise scan panel.
  const transitionTypes = {
    focus: {defaults: {lead: .22, tail: .3, blur: 16, zoom: .05}, needsSymbol: false},
    iris: {defaults: {lead: .32, tail: .36, x: .5, y: .5}, needsSymbol: false},
    scan: {defaults: {half: .26}, needsSymbol: false},
  };
  // Optional style hooks (P017.2): another style reusing this shot core sets globalThis.vcShotStyle =
  // {labelStyles, transitions: {type: {defaults, needsSymbol, render({t, tr, k, before, stage, camera, overlays})}}, setup(stage, camera)}.
  // Without hooks the engine behaves exactly as Tech Explainer's.
  let styleHooks = {};
  const MIN_SHOT = .3;
  const fail = message => { throw new Error('Tech shots: ' + message); };
  const isNum = x => typeof x === 'number' && Number.isFinite(x);
  const ID = /^[a-z][a-z0-9-]*$/;

  function phrasesOf(timeline) {
    const audio = timeline?.audio;
    if (!audio || !(audio.sample_rate > 0) || !(audio.sample_count > 0)) fail('timeline audio sample_rate/sample_count required');
    if (!Array.isArray(timeline.records)) fail('timeline records required');
    const rate = audio.sample_rate, duration = audio.sample_count / rate;
    const phrases = timeline.records.filter(r => r.kind === 'phrase').sort((a, b) => a.start - b.start)
      .map(r => ({start: r.start / rate, end: r.end / rate, text: r.label}));
    if (!phrases.length) fail('timeline has no phrase records');
    phrases.forEach((p, i) => {
      if (!(p.start < p.end) || p.start < 0 || p.end > duration + 1e-9 || typeof p.text !== 'string' || !p.text.trim()) fail(`invalid phrase ${i}`);
      if (i && p.start < phrases[i - 1].end) fail(`phrases ${i - 1} and ${i} overlap`);
    });
    return {duration, phrases};
  }

  // Shot boundaries: explicit `start` (seconds, {phrase, offset} or {phraseEnd, offset}), or the default
  // midpoint of the pause between the previous shot's last phrase and this shot's first phrase.
  function resolveShots(specs, phrases, duration, range = null) {
    if (!Array.isArray(specs) || !specs.length) fail('topic.shots must be a non-empty array');
    const at = (s, where) => {
      if (isNum(s)) return s;
      const i = s?.phrase ?? s?.phraseEnd;
      if (!Number.isInteger(i) || !phrases[i]) fail(`${where}: start phrase index out of range`);
      const offset = s.offset ?? 0;
      if (!isNum(offset)) fail(`${where}: start offset must be a number`);
      return (s.phrase !== undefined ? phrases[i].start : phrases[i].end) + offset;
    };
    const seen = new Set();
    const shots = specs.map((spec, k) => {
      const where = `shot ${k}${spec?.id ? ` (${spec.id})` : ''}`;
      if (!ID.test(spec?.id ?? '') || seen.has(spec.id)) fail(`${where}: unique lowercase id required`);
      seen.add(spec.id);
      if (typeof spec.scene !== 'string' || !spec.scene) fail(`${where}: scene required`);
      let range = null;
      if (spec.phrases !== undefined) {
        const [a, b = a] = Array.isArray(spec.phrases) ? spec.phrases : [spec.phrases];
        if (![a, b].every(Number.isInteger) || a < 0 || b < a || b >= phrases.length) fail(`${where}: phrases out of range`);
        range = [a, b];
      }
      return {...spec, range, where};
    });
    shots.forEach((shot, k) => {
      if (k === 0) {
        shot.start = shot.start === undefined ? 0 : at(shot.start, shot.where);
        const begin = range?.start ?? 0;
        if (Math.abs(shot.start - begin) > 1e-9) fail(`${shot.where}: first shot must start at ${begin}`);
        shot.start = begin;
        return;
      }
      const prev = shots[k - 1];
      if (prev.range && shot.range && shot.range[0] < prev.range[0]) fail(`${shot.where}: phrases go backwards`);
      if (shot.start !== undefined) { shot.start = at(shot.start, shot.where); return; }
      if (!prev.range || !shot.range) fail(`${shot.where}: needs an explicit start or phrase ranges on both sides`);
      if (shot.range[0] <= prev.range[1]) fail(`${shot.where}: shares a phrase with the previous shot; give an explicit start`);
      shot.start = (phrases[prev.range[1]].end + phrases[shot.range[0]].start) / 2;
    });
    shots.forEach((shot, k) => {
      shot.end = k + 1 < shots.length ? shots[k + 1].start : (range?.end ?? duration);
      if (!isNum(shot.start) || shot.start < 0 || shot.end > duration + 1e-9) fail(`${shot.where}: boundary outside the narration`);
      if (shot.end - shot.start < MIN_SHOT) fail(`${shot.where}: shorter than ${MIN_SHOT} s or boundaries not increasing`);
    });
    // Transitions belong to the outgoing shot and straddle its end boundary.
    let lastEnd = 0;
    shots.forEach((shot, k) => {
      const spec = shot.transition;
      if (!spec) return;
      if (k === shots.length - 1) fail(`${shot.where}: last shot cannot have a transition`);
      const type = transitionTypes[spec.type] ?? fail(`${shot.where}: unknown transition type ${spec.type}`);
      const t = {...type.defaults, ...spec};
      if (type.needsSymbol && !t.symbol) fail(`${shot.where}: ${spec.type} transition needs a symbol`);
      const before = t.lead ?? t.half, after = t.tail ?? t.half;
      if (![before, after].every(x => isNum(x) && x > 0)) fail(`${shot.where}: transition timing must be positive`);
      const from = shot.end - before, to = shot.end + after;
      if (from < Math.max(shot.start, lastEnd) || to > shots[k + 1].end) fail(`${shot.where}: transition window does not fit its shots`);
      lastEnd = to;
      shot.transition = {...t, at: shot.end, from, to};
    });
    return shots.map(({where, ...shot}) => shot);
  }

  // With a resolved creative plan (video-creator.render-plan v1), shot boundaries and speech cues come from the plan:
  // topic.shots lists the same shot ids in order with their scene/transition only, and cue times are looked up by id.
  function planShots(specs, plan, duration) {
    if (Math.abs(plan.duration - duration) > 1e-9) fail('[stale-plan] plan duration differs from the timeline');
    const ids = (specs ?? []).map(s => s?.id), planned = plan.shots.map(s => s.id);
    if (JSON.stringify(ids) !== JSON.stringify(planned)) fail(`[conflicting-shot-boundaries] topic.shots ${JSON.stringify(ids)} must list the plan's shots ${JSON.stringify(planned)} in order`);
    return specs.map((spec, i) => {
      if (spec.start !== undefined || spec.phrases !== undefined) fail(`[conflicting-shot-boundaries] shot ${spec.id}: boundaries come from the resolved plan; remove start/phrases`);
      return {...spec, start: plan.shots[i].start.seconds};
    });
  }

  function installTechShots({timeline, narrationData, topic, locale, font, plan, captions: captionContract, presentation: preferred = null}) {
    styleHooks = globalThis.vcShotStyle ?? {};   // read at install, after the style kit has loaded
    Object.assign(transitionTypes, styleHooks.transitions ?? {});
    if (!topic || typeof topic.build !== 'function') fail('topic.build(ctx) required');
    if (font) document.documentElement.style.setProperty('--vc-font', font);
    const {duration, phrases} = phrasesOf(timeline);
    const range = plan?.hybridRange ?? null;
    if (range && (!(range.start >= 0 && range.end <= duration && range.end > range.start) || plan.shots[0].start.seconds !== range.start || plan.shots.at(-1).end.seconds !== range.end)) fail('invalid hybrid range');
    const shots = resolveShots(plan ? planShots(topic.shots, plan, duration) : topic.shots, phrases, duration, range);
    const planCuesUsed = new Set();
    const speech = id => {
      const c = plan?.cues?.[id];
      if (!c) fail(plan ? `[unknown-cue] ${JSON.stringify(id)} is not a cue in the resolved plan` : `[unknown-cue] ${JSON.stringify(id)}: no resolved plan was given (--plan)`);
      planCuesUsed.add(id); return c;
    };
    // Captions: the caption artifact contract when given (possibly hidden), else the legacy phrase captions.
    const captions = captionContract ? captionContract.cues.map((c, i) => ({id: i + 1, cue: c.id, start: c.start, end: c.end, text: c.text, ...(c.words ? {words: c.words} : {})}))
      : phrases.map((p, i) => ({id: i + 1, start: p.start, end: i + 1 < phrases.length ? phrases[i + 1].start : duration, text: p.text}));
    if (captionContract) {
      for (const c of captions) if (!(isNum(c.start) && isNum(c.end) && c.start < c.end && c.end <= duration + 1e-9)) fail(`caption ${c.cue}: invalid time range`);
      document.documentElement.dataset.captions = captionContract.visible ? 'artifact' : 'off';
      if (captionContract.max_lines) document.documentElement.style.setProperty('--caption-max-lines', String(captionContract.max_lines));
      if (captionContract.locale) document.querySelector('footer').lang = captionContract.locale;
    }
    // Optional premium presentation (P018.2, shared/presentation.js): null unless the topic opts in; the framed layout is untouched.
    const pres = globalThis.vcPresentation?.install({topic, captions, shots, duration, locale, preferred}) ?? null;

    const tracks = {}, reveals = {}, ambient = {}, strokes = {}, glows = {}, deformations = {}, cues = [];
    const worldBindings = new Map(),performancePlates=new Map(),constructionActions=[];
    const worldChannels = new Set(['scale-x','scale-y','opacity','visible']);
    // Original project-authored contour drawers consume only named world properties.
    // Each independently bound piece gets a private symbol, so one subject cannot
    // accidentally mutate another instance of the same original artwork.
    const contourTags=new Set(['g','path','rect','circle','ellipse','line','polyline','polygon']);
    function contourMarkup(binding,state) {
      const props=state.properties(binding.entity),values=Object.fromEntries(binding.drawProperties.map(k=>{
        if(!Object.hasOwn(props,k))fail('unknown contour property '+k);
        return [k,props[k]];
      }));
      const markup=binding.draw(Object.freeze(values));
      if(typeof markup!=='string'||!markup.trim()||markup.length>32768)fail('contour drawer needs bounded SVG markup');
      return markup;
    }
    function parseContour(markup) {
      const doc=new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg">'+markup+'</svg>','image/svg+xml');
      if(doc.querySelector('parsererror')||!doc.documentElement.children.length)fail('invalid contour SVG');
      for(const node of doc.documentElement.querySelectorAll('*')){
        if(node.namespaceURI!=='http://www.w3.org/2000/svg'||!contourTags.has(node.localName))fail('unsupported contour SVG element '+node.localName);
        for(const a of node.attributes)if(a.namespaceURI||/^(?:on|id$|href$|style$)/i.test(a.name)||/url\s*\(|javascript:/i.test(a.value))fail('unsupported contour SVG attribute '+a.name);
      }
      return [...doc.documentElement.children];
    }
    function updateContour(binding,state) {
      if(!binding.draw)return;
      const markup=contourMarkup(binding,state);
      if(markup===binding.lastMarkup)return;
      const children=parseContour(markup);
      binding.symbol.replaceChildren(...children.map(n=>document.importNode(n,true)));
      binding.lastMarkup=markup;
    }
    function boundState(binding, state, object) {
      const pose=state.pose(binding.entity), props=state.properties(binding.entity);
      if (!Array.isArray(pose)||pose.length!==4||!pose.every(isNum)||pose[3]<=0) fail('invalid bound pose '+object.id);
      const v=[pose[0]/binding.units[0]-object.position.x/100,pose[1]/binding.units[1]-object.position.y/100,pose[2],pose[3],1], deformation=[1,1];
      for(const [property,channel] of Object.entries(binding.properties)) {
        const value=props[property];
        if(channel==='visible') {if(typeof value!=='boolean')fail('bound visible property must be boolean: '+property);v[4]=value?1:0;}
        else if(channel==='opacity') {if(!isNum(value)||value<0||value>1)fail('bound opacity outside 0..1: '+property);v[4]=value;}
        else {if(!isNum(value)||value<.05||value>4)fail('bound deformation outside .05..4: '+property);deformation[channel==='scale-x'?0:1]=value;}
      }
      return {v,deformation};
    }
    const strictAuthoring=narrationData?.production?.strictNativeAuthoring===true;
    const constructedPieces=new Set(),pieceUnits=new WeakMap();
    const P = (id, art, x, y, width, layer, extra = {}) => {
      if(typeof id!=='string'||!ID.test(id)||!(art==null||typeof art==='string')||![x,y,width].every(isNum)||width<=0||!Number.isInteger(layer)||layer<0||layer>=parallax.length||!extra||typeof extra!=='object'||Array.isArray(extra))
        fail('[native-authoring] P(id, symbolIdOrNull, xPercent, yPercent, widthPercent, layer0to5, extra={}) returns a scene object, not an SVG/DOM element. Use ctx.art or SVG markup in symbols(), then return P pieces in scenes[id].objects. Invalid piece: '+String(id));
      const piece={id,art,position:{x,y,width},layer,label:extra.label??null,...extra};
      if(strictAuthoring)constructedPieces.add(id);
      return piece;
    };
    const plate = (id, art, layer, mode = 'cover') => P(id, art, 50, 50, 100, layer, {plate: mode});
    // Style-neutral authored actor artwork, driven by the same compiled action.
    // Keep the original static style layers separate; no baked subject assets.
    const performancePlate=(id,viewBox,performance,{background='',foreground='',layer=2}={})=>{
      if(!ID.test(id)||performancePlates.has(id)||typeof performance?.draw!=='function'||typeof performance?.at!=='function'||typeof background!=='string'||typeof foreground!=='string')fail('invalid performance plate');
      const v=String(viewBox).trim().split(/\s+/).map(Number);
      if(v.length!==4||!v.every(isNum)||v[2]<=0||v[3]<=0)fail('invalid performance viewBox');
      const symbolId='vc-performance-'+id;
      if(document.getElementById(symbolId))fail('performance symbol collision');
      const symbol=document.createElementNS('http://www.w3.org/2000/svg','symbol');symbol.id=symbolId;symbol.setAttribute('viewBox',v.join(' '));
      document.querySelector('body > svg').append(symbol);
      performancePlates.set(id,{symbol,performance,background,foreground,last:null});
      return P(id,symbolId,50,50,100,layer,{plate:'exact',flat:true});
    };
    function updatePerformance(binding,t){
      const body=binding.background+binding.performance.draw(t)+binding.foreground;
      if(!body.trim()||body.length>65536)fail('performance plate exceeds bounded SVG markup');
      if(body===binding.last)return;
      binding.symbol.replaceChildren(...parseContour(body).map(n=>document.importNode(n,true)));binding.last=body;
    }
    const motion = {
      key, N,
      // Human-scale percent controls, converted once to the native fractional
      // camera convention. Existing raw camera keys retain their meaning.
      cameraKey: (t,{xPercent=0,yPercent=0,zoom=1,curve='smooth'}={}) => {
        if(![t,xPercent,yPercent,zoom].every(isNum)||zoom<=0||!ease[curve])
          fail('cameraKey: seconds, finite xPercent/yPercent, positive zoom and supported curve required');
        return key(t,[xPercent/100,yPercent/100,zoom],curve);
      },
      // Derive initial absolute world pose from the same authored piece placement.
      worldEntity: (object,{asset,units=[100,100],properties={},rotation=0,scale=1}={}) => {
        if(!object||!ID.test(object.id??'')||typeof asset!=='string'||!asset||!Array.isArray(units)||units.length!==2||!units.every(x=>isNum(x)&&x>0)||!isNum(object.position?.x)||!isNum(object.position?.y)||!isNum(rotation)||!isNum(scale)||scale<=0||!properties||typeof properties!=='object'||Array.isArray(properties))fail('worldEntity requires a P() piece, planned asset, scene units, primitive initial properties');
        const typed=Object.fromEntries(Object.entries(properties).map(([k,value])=>{
          const kind=typeof value==='boolean'?'boolean':isNum(value)?'number':typeof value==='string'&&value.length>0&&value.length<=80?'enum':null;
          if(!kind)fail('worldEntity initial property must be finite number, boolean or short enum '+object.id+'/'+k);
          return [k,{kind,value}];
        }));
        pieceUnits.set(object,units.slice());
        return {id:object.id,asset,pose:[object.position.x/100*units[0],object.position.y/100*units[1],rotation,scale],properties:typed};
      },
      bindPiece: (piece,world,options={}) => {
        if(!piece||!ID.test(piece.id??'')||!piece.position)fail('[native-authoring] bindPiece requires the actual P() piece');
        const units=pieceUnits.get(piece)??options.units??[100,100];
        if(options.units&&JSON.stringify(options.units)!==JSON.stringify(units))fail('[native-authoring] bindPiece units differ from worldEntity for '+piece.id);
        if(options.entity&&options.entity!==piece.id)fail('[native-authoring] bindPiece entity must use the same piece ID');
        motion.bindWorld(piece.id,world,{...options,entity:piece.id,units});
      },
      track: (id, keys) => { tracks[id] = keys; },
      // Draw current compiled absolute state directly into a named, authored SVG piece.
      // Units are the authored scene plane width/height; no automatic artwork or physics.
      bindWorld: (id, world, {entity=id,units=[100,100],properties={},draw=null,drawProperties=[]}={}) => {
        if(!ID.test(id)||worldBindings.has(id)||!world||typeof world.at!=='function'||!ID.test(entity)||!Array.isArray(units)||units.length!==2||!units.every(x=>isNum(x)&&x>0)||!properties||typeof properties!=='object'||Array.isArray(properties))fail('invalid world binding '+id);
        const channels=Object.values(properties);
        if(channels.some(c=>!worldChannels.has(c))||new Set(channels).size!==channels.length||channels.includes('visible')&&channels.includes('opacity'))fail('invalid/conflicting world channels '+id);
        if(!Array.isArray(drawProperties)||drawProperties.length>16||drawProperties.some(k=>typeof k!=='string'||!k)||new Set(drawProperties).size!==drawProperties.length||drawProperties.some(k=>Object.hasOwn(properties,k))||
           (draw!==null&&typeof draw!=='function')||(draw===null)!==(drawProperties.length===0))fail('invalid contour property mapping '+id);
        worldBindings.set(id,{world,entity,units:units.slice(),properties:{...properties},draw,drawProperties:drawProperties.slice()});
      },
      // Optional local-axis deformation on independently authored pieces; no subject artwork.
      // Absolute times, positive x/y factors, deterministic interpolation; combine with ordinary position tracks.
      deform: (id, keys) => {
        if (!ID.test(id) || Object.hasOwn(deformations,id)) fail('invalid or repeated deformation ID: '+id);
        deformations[id] = keys;
      },
      show: (id, at, from, dur = .4) => { tracks[id] = [key(at, from), key(at + dur, N, 'out')]; },
      showHide: (id, at, from, off, dur = .3) => { tracks[id] = [key(at, from), key(at + dur, N, 'out'), key(off, N), key(off + .12, [0, 0, 0, .96, 0])]; },
      reveal: (id, start, end, dir, from = 0, to = 1) => { reveals[id] = [start, end, dir, from, to]; },
      ambient: (id, spec) => { ambient[id] = spec; },
      // Scalar channels written as CSS variables on the object: --draw (0..1, stroke drawing of paths that use
      // pathLength="1") and --glow (0..1, emissive accents). Keys are [t, [value], ease].
      stroke: (id, keys) => { strokes[id] = keys; },
      glow: (id, keys) => { glows[id] = keys; },
      cue: (id, phrase, offset) => {
        if (!phrases[phrase]) fail(`cue ${id}: phrase index out of range`);
        const at = phrases[phrase].start + offset; cues.push({id, phrase: phrase + 1, at}); return at;
      },
      // Resolved speech cue: returns its time in seconds and registers a visibility check on the object
      // (the plan's object id unless the topic names its own). Offsets are the topic's own animation lead/lag.
      speechCue: (cueId, objectId) => { const c = speech(cueId); cues.push({id: objectId ?? c.object, cue: cueId, at: c.seconds}); return c.seconds; },
      // P024.1B: an object's track rotation (degrees) as a function of t, for checks.ratios (mechanism verification).
      angle: id => t => (tracks[id] ? interp(tracks[id], t) : N)[2],
      // A symbol that appears, drifts by (dx, dy) stage fractions, grows slightly and fades.
      emit: (id, art, [x, y], width, layer, dx, dy, start, dur, scale) => {
        tracks[id] = [key(start, [0, 0, -10, scale * .45, 0]), key(start + dur * .25, [dx * .25, dy * .25, 0, scale * .85, 1], 'out'),
          key(start + dur * .7, [dx * .7, dy * .7, 8, scale, .7]), key(start + dur, [dx, dy, 14, scale * 1.15, 0])];
        return P(id, art, x, y, width, layer, {flat: true});
      },
    };
    const byId = Object.fromEntries(shots.map(s => [s.id, {id: s.id, start: s.start, end: s.end, phrases: s.range}]));
    const ctx = {phrases, duration, shots: shots.map(s => byId[s.id]), shot: id => byId[id] ?? fail(`unknown shot ${id}`),
      plan: plan ? {shots: plan.shots, cues: plan.cues, implementationPolicy:plan.implementationPolicy} : null, cue: id => speech(id).seconds,
      art: globalThis.techShotArt, motion, P, plate, performancePlate,
      recordConstructionAction:report=>{if(constructionActions.length>=64)fail('too many construction actions');constructionActions.push(report);},
      aspect: (() => { const r = document.querySelector('.story-stage').getBoundingClientRect(); return r.width / r.height; })()};
    ctx.orientation = ctx.aspect > 1 ? 'landscape' : 'portrait';
    // P018.6: presentation facts for topic layout. Framed: the whole stage is text-safe (layouts are unchanged).
    ctx.presentation = pres ? 'full-bleed' : 'framed';
    ctx.safe = pres ? pres.safe() : {left: 0, top: 0, right: 100, bottom: 100, captionTop: 100};

    if(typeof vcSceneRuntime!=='undefined')vcSceneRuntime.bind(ctx,timeline,narrationData);
    const defs = document.querySelector('body > svg');
    if (topic.symbols) defs.insertAdjacentHTML('beforeend', topic.symbols(ctx));
    const style = document.createElement('style');
    style.textContent = ENGINE_CSS + (topic.css ?? '');
    document.head.append(style);
    const built = topic.build(ctx) ?? fail('topic.build returned nothing');

    // ---------- validation of topic output ----------
    const scenes = built.scenes ?? fail('build must return scenes');
    const objectIds = new Set();
    for (const [id, scene] of Object.entries(scenes)) {
      if (!Array.isArray(scene.objects)) fail(`scene ${id}: objects required`);
      if(strictAuthoring&&(Object.hasOwn(scene,'root')||Object.hasOwn(scene,'update')))fail('[native-authoring] scene '+id+' contains unsupported root/update. Return actual SVG pieces in objects and use native motion/state bindings for animation; ignored callbacks do not render.');
      for (const o of scene.objects) {
        if (o.art && document.getElementById(o.art)?.localName !== 'symbol') fail(`scene ${id}: missing symbol ${o.art}`);
        if (o.plate && !['cover', 'exact'].includes(o.plate)) fail(`scene ${id}: plate mode must be cover or exact`);
        if (!Number.isInteger(o.layer) || o.layer < 0 || o.layer >= parallax.length) fail(`scene ${id}: object ${o.id} layer must be 0–5`);
        const labelStyles = styleHooks.labelStyles ?? globalThis.techKit?.LABEL_STYLES;
        if (o.labelStyle !== undefined && !labelStyles?.includes(o.labelStyle)) fail(`scene ${id}: object ${o.id} labelStyle must be one of ${labelStyles}`);
        objectIds.add(o.id);
      }
      globalThis.techScenes[id] = {locale: locale || 'und', topic: '', beat: '', heading: '', narrationCaption: '', relationships: [], cues: [], ...scene};
    }
    if(strictAuthoring){
      const missing=[...constructedPieces].filter(id=>!objectIds.has(id));
      if(missing.length)fail('[native-authoring] constructed P() pieces not registered in scene.objects: '+missing.join(', '));
    }
    for (const shot of shots) {
      if (!scenes[shot.scene]) fail(`shot ${shot.id}: unknown scene ${shot.scene}`);
      if (shot.transition?.symbol && document.getElementById(shot.transition.symbol)?.localName !== 'symbol') fail(`shot ${shot.id}: missing transition symbol ${shot.transition.symbol}`);
      const camera = built.cameras?.[shot.id] ?? [key(shot.start, [0, 0, 1])];
      if (!camera.length || camera.some((k, i) => !isNum(k[0]) || k[1]?.length !== 3 || !k[1].every(isNum) || !ease[k[2]] || (i && k[0] < camera[i - 1][0])))
        fail(`shot ${shot.id}: camera keys must be [t,[cx,cy,zoom],ease] in time order`);
      shot.camera = camera;
    }
    // A subject-neutral state beat must drive the exact SVG artwork present in its shot.
    // Ordinary legacy authored motion stays available for nonbound pieces.
    for(const [id,b] of worldBindings){
      const objects=Object.values(scenes).flatMap(s=>s.objects).filter(o=>o.id===id);
      if(!objects.length||objects.some(o=>!o.art||o.plate||o.label)||[tracks,reveals,ambient,deformations].some(m=>Object.hasOwn(m,id)))fail('world binding requires independent SVG art with no competing motion/reveal: '+id);
      for(const o of objects){boundState(b,b.world.at(0),o);boundState(b,b.world.at(duration),o);}
      if(b.draw){
        if(new Set(objects.map(o=>o.art)).size!==1)fail('contour binding needs one source viewBox: '+id);
        const base=document.getElementById(objects[0].art),symbolId='vc-bound-contour-'+id;
        if(document.getElementById(symbolId))fail('contour symbol ID collision: '+id);
        const symbol=document.createElementNS('http://www.w3.org/2000/svg','symbol');
        symbol.id=symbolId;symbol.setAttribute('viewBox',base.getAttribute('viewBox'));
        defs.append(symbol);b.symbol=symbol;
        updateContour(b,b.world.at(0));
        parseContour(contourMarkup(b,b.world.at(duration)));
        for(const o of objects)o.art=symbolId;
      }
    }
    const productionRows=narrationData?.production?.beats?.rows??[];
    const compiled=ctx.compiledBeatWorld?.();
    if(ctx.verifyStateArtwork){
      ctx.verifyStateArtwork(scenes,(shotId,entity,world)=>{
        const shot=shots.find(s=>s.id===shotId),scene=scenes[shot.scene];
        const matches=scene.objects.filter(o=>{const b=worldBindings.get(o.id);return b?.world===world&&b.entity===entity;});
        const spatial=styleHooks.stateArtwork?.(shotId,entity,world);
        if(matches.length>1||matches.length&&spatial)fail('ambiguous native state artwork '+shotId+'/'+entity);
        if(!matches.length)return spatial??null;
        const o=matches[0],b=worldBindings.get(o.id);
        return state=>{
          const v=boundState(b,state,o);
          // Keep invisible-only samples from qualifying an unrelated change.
          if(v.v[4]===0)return null;
          return {v,deformation:v.deformation,contour:b.draw?parseContour(contourMarkup(b,state)).map(n=>n.outerHTML).join(''):null};
        };
      },id=>shots.find(s=>s.id===id)?.scene);
    }else for(const row of productionRows.filter(b=>b.kind==='action'&&shots.some(s=>s.id===b.shot))){
      const scene=scenes[shots.find(s=>s.id===row.shot).scene];
      for(const action of row.actions.filter(a=>a.verb==='state'))for(const effect of action.effects){
        const matches=scene.objects.filter(o=>{const b=worldBindings.get(o.id);return b?.world===compiled&&b.entity===effect.entity;});
        if(matches.length!==1)fail('state effect must drive exactly one visible authored world-bound piece: '+action.id+'/'+effect.entity);
        const o=matches[0],b=worldBindings.get(o.id);
        const keys=Object.keys(effect.properties??{});
        if(keys.some(k=>!Object.hasOwn(b.properties,k)&&!b.drawProperties.includes(k)))fail('state property is not mapped to visible artwork: '+action.id+'/'+effect.entity);
        const states=[row.start,(row.start+row.end)/2,row.end].map(t=>compiled.at(t));
        const samples=states.map(state=>boundState(b,state,o));
        if(samples.every(x=>x.v[4]===0))fail('state effect changes only invisible artwork: '+action.id+'/'+effect.entity);
        const contours=b.draw?states.map(state=>contourMarkup(b,state)):[];
        for(const markup of contours)parseContour(markup);
        if(keys.some(k=>b.drawProperties.includes(k))&&new Set(contours).size<2)fail('contour properties do not change authored SVG: '+action.id+'/'+effect.entity);
        if(new Set(samples.map(x=>JSON.stringify(x))).size<2&&new Set(contours).size<2)fail('state effect has no bound visual change: '+action.id+'/'+effect.entity);
      }
    }
    for (const [id, keys] of [...Object.entries(strokes), ...Object.entries(glows)])
      if (keys.some((k, i) => !isNum(k[0]) || k[1]?.length !== 1 || !isNum(k[1][0]) || !ease[k[2]] || (i && k[0] < keys[i - 1][0]))) fail(`stroke/glow ${id}: keys must be [t,[value],ease] in time order`);
    for (const [kind, map] of [['track', tracks], ['reveal', reveals], ['ambient', ambient], ['stroke', strokes], ['glow', glows]])
      for (const id of Object.keys(map)) if (!objectIds.has(id)) fail(`${kind} for unknown object ${id}`);
    for (const [id, keys] of Object.entries(tracks))
      if (keys.some((k, i) => !isNum(k[0]) || k[1]?.length !== 5 || !ease[k[2]] || (i && k[0] < keys[i - 1][0]))) fail(`track ${id}: keys must be [t,[x,y,rot,scale,opacity],ease] in time order`);
    for (const [id, keys] of Object.entries(deformations)) {
      const objects=Object.values(scenes).flatMap(scene=>scene.objects).filter(o=>o.id===id);
      if (!objects.length || objects.some(o=>o.plate || !o.art || o.label)) fail('deform '+id+': independent non-plate art without label required');
      if (!Array.isArray(keys) || !keys.length || keys.length>256 || keys.some((k,i)=>
        !Array.isArray(k) || k.length!==3 || !isNum(k[0]) || k[0]<0 || k[0]>duration ||
        (i && k[0]<=keys[i-1][0]) || !Array.isArray(k[1]) || k[1].length!==2 ||
        !k[1].every(v=>isNum(v)&&v>=.05&&v<=4) || !['linear','smooth','in','out'].includes(k[2])))
        fail('deform '+id+': 1–256 strictly ordered [seconds,[sx,sy],curve] keys inside timeline; factors .05–4; linear/smooth/in/out only');
    }
    for (const [id, r] of Object.entries(reveals)) if (!insets[r[2]] || !(r[1] > r[0])) fail(`reveal ${id}: bad direction or range`);
    for (const c of cues) if (!objectIds.has(c.id)) fail(`cue for unknown object ${c.id}`);

    const firstCue = cues.length ? Math.min(...cues.map(c => c.at)) + .6 : duration / 2;
    const checks = {
      keyframes: built.checks?.keyframes ?? [
        ...shots.map(s => [s.id, (s.start + s.end) / 2]),
        ...shots.filter(s => s.transition).map(s => [s.id + '-transition', s.transition.at]),
        ['end', duration]].sort((a, b) => a[1] - b[1]),
      repeatAt: built.checks?.repeatAt ?? Math.min(firstCue, duration),
      absentAfter: built.checks?.absentAfter ?? [],
      // P024.1B production checks (evaluated by preflight): data marks never use overshooting curves; declared mechanism
      // ratios hold at every frame ({a, b, ratio, tol, label}: a/b are functions of t, e.g. motion.angle(id)).
      dataMarks: [], ratios: built.checks?.ratios ?? [],
    };
    const NOT_FOR_DATA = ['overshoot', 'settle', 'anticipate'];
    for (const scene of Object.values(scenes)) for (const o of scene.objects) if (o.dataMark)
      for (const [kind, keys] of [['track', tracks[o.id]], ['stroke', strokes[o.id]]]) for (const k of keys ?? [])
        if (NOT_FOR_DATA.includes(k[2])) checks.dataMarks.push({id: o.id, kind, at: k[0], curve: k[2]});
    for (const r of checks.ratios) if (typeof r?.a !== 'function' || typeof r?.b !== 'function' || !isNum(r.ratio)) fail('checks.ratios entries need {a: t => number, b: t => number, ratio}');

    // ---------- evaluation ----------
    const stage = document.querySelector('.story-stage');
    const caption = document.querySelector('footer');
    let active = -1, camera, overlayScan, styleOverlays = null, W, H;

    function setup(index) {
      const shot = shots[index];
      globalThis.renderTechScene(shot.scene);
      caption.dataset.cid = 'reset';   // the scene view resets the footer; force the caption to rebuild
      camera = document.createElement('div');
      camera.className = 'shot-camera';
      camera.append(...stage.childNodes);
      const light = document.createElement('div');   // studio key light and floor falloff
      light.className = 'shot-light';
      overlayScan = document.createElement('div');
      overlayScan.className = 'shot-scan';
      overlayScan.innerHTML = '<svg viewBox="0 0 1000 1600" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><use/></svg>';
      stage.append(camera, light, overlayScan);
      styleOverlays = styleHooks.setup?.(stage, camera) ?? null;
      for (const object of globalThis.techScenes[shot.scene].objects) {
        const node = document.getElementById(object.id);
        if (object.plate) {
          node.classList.add('plate', 'flat', object.plate);
          node.querySelector('svg').setAttribute('preserveAspectRatio', 'xMidYMid slice');
        }
        if (object.flat) node.classList.add('flat');
        if (object.labelStyle) { // label treatments from kit.js (opt-in; CSS comes from techKit.css)
          node.classList.add('label-' + object.labelStyle);
          if (object.accent) node.style.setProperty('--label-accent', object.accent);
          if (object.anchor) node.dataset.anchor = object.anchor;
        }
        if (object.origin) node.style.transformOrigin = object.origin;
      }
      if (shot.accent) caption.style.setProperty('--accent', shot.accent);
      pres?.setup(shot);
      W = stage.offsetWidth; H = stage.offsetHeight;
      active = index;
    }
    const setSymbol = (overlay, symbol) => {
      const use = overlay.querySelector('use'), href = symbol ? '#' + symbol : '';
      if (use.getAttribute('href') !== href) symbol ? use.setAttribute('href', href) : use.removeAttribute('href');
    };

    function renderAt(seconds) {
      if (!isNum(seconds)) throw new TypeError('Explicit seconds required');
      const t = Math.max(range?.start ?? 0, Math.min(range?.end ?? duration, seconds));
      let index = shots.findLastIndex(s => s.start <= t);
      if (index < 0) index = 0;
      if (index !== active || stage.offsetWidth !== W || stage.offsetHeight !== H) setup(index);
      const shot = shots[index];
      const [cx, cy, zoom0] = interp(shot.camera, t);
      const tr = shots.find(s => s.transition && t >= s.transition.from && t < s.transition.to)?.transition;
      const k = tr ? (t < tr.at ? ease.smooth(clamp((t - tr.from) / (tr.lead ?? tr.half))) : 1 - ease.smooth(clamp((t - tr.at) / (tr.tail ?? tr.half)))) : 0;
      const zoom = zoom0 * (tr?.type === 'focus' ? 1 + tr.zoom * k : 1);
      camera.style.transform = `scale(${zoom}) translate(${-cx * W}px,${-cy * H}px)`;
      const worldStates=new Map();
      for (const object of globalThis.techScenes[shot.scene].objects) {
        const perf=performancePlates.get(object.id);if(perf)updatePerformance(perf,t);
        const binding=worldBindings.get(object.id);
        if(binding&&!worldStates.has(binding.world))worldStates.set(binding.world,binding.world.at(t));
        const bound=binding?boundState(binding,worldStates.get(binding.world),object):null;
        if(binding?.draw)updateContour(binding,worldStates.get(binding.world));
        const v = bound?bound.v:[...(tracks[object.id] ? interp(tracks[object.id], t) : N)];
        v[4] = Math.min(1, Math.max(0, v[4]));   // P022.2: overshoot/settle curves act on every channel; opacity stays in [0, 1] (CSS clamps it anyway)
        const a = ambient[object.id] ?? {};
        if (a.sway) v[2] += wave(t, a.sway);
        if (a.spin) v[2] += a.spin * t;
        if (a.bob) v[1] += wave(t, a.bob);
        if (a.drift) v[0] += wave(t, a.drift);
        if (a.breathe) v[3] *= 1 + wave(t, a.breathe);
        if (a.flicker) v[4] *= 1 - a.flicker[0] * (.5 + .5 * Math.sin(2 * Math.PI * t / a.flicker[1] + a.flicker[2]));
        const p = parallax[object.layer];
        const base = object.plate === 'cover' ? 1.12 : 1;
        const node = document.getElementById(object.id);
        node.style.transform = `translate(-50%,-50%) translate(${(v[0] + cx * (1 - p)) * W}px,${(v[1] + cy * (1 - p)) * H}px) rotate(${v[2]}deg) scale(${v[3] * base})`;
        if (bound||deformations[object.id]) {
          const [sx,sy]=bound?bound.deformation:interp(deformations[object.id],t);
          node.style.transform += ` scale(${sx},${sy})`;
        }
        node.style.opacity = String(v[4]);
        if (strokes[object.id]) node.style.setProperty('--draw', String(clamp(interp(strokes[object.id], t)[0])));
        if (glows[object.id]) node.style.setProperty('--glow', String(clamp(interp(glows[object.id], t)[0])));
        const r = reveals[object.id];
        if (r) {
          const [start, end, dir, from, to] = r;
          const k = 100 * (1 - (from + (to - from) * ease.smooth(clamp((t - start) / (end - start)))));
          node.style.clipPath = `inset(${insets[dir](k).map(x => x + '%').join(' ')})`;
        }
      }
      // Transitions straddle a boundary; the outgoing shot owns them. Windows never overlap (validated).
      camera.style.filter = tr?.type === 'focus' && k > 0 ? `blur(${(tr.blur * k).toFixed(2)}px) saturate(${(1 - .25 * k).toFixed(3)})` : '';
      camera.style.clipPath = tr?.type === 'iris' ? `circle(${(Math.max(0, 1 - k) * 120).toFixed(2)}% at ${tr.x * 100}% ${tr.y * 100}%)` : '';
      const scan = tr?.type === 'scan' ? (t - tr.at) / tr.half : null;
      if (tr?.type === 'scan') setSymbol(overlayScan, tr.symbol);
      overlayScan.style.visibility = scan === null ? 'hidden' : 'visible';
      overlayScan.style.transform = `translateX(${scan === null ? 130 : -scan * 115}%)`;
      const styleRender = transitionTypes[tr?.type]?.render;
      if (styleHooks.transitions) for (const [type, spec] of Object.entries(styleHooks.transitions))
        if (type !== tr?.type) spec.render?.({t, tr: null, k: 0, before: false, stage, camera, overlays: styleOverlays});
      if (styleRender) styleRender({t, tr, k, before: t < tr.at, stage, camera, overlays: styleOverlays});
      // Optional per-frame drawing hook (P017.8: the 3D Explainer draws its WebGL scene here, after objects are updated).
      styleHooks.frame?.({t, shot: shot.id, scene: shot.scene, tr: tr ?? null, k, before: tr ? t < tr.at : false, stage, W, H});
      const current = captions.find(c => t >= c.start && t < c.end) ?? (t >= duration ? captions.at(-1) : null);
      const enter = current ? ease.out(clamp((t - current.start) / .18)) : 0;
      const presState = pres ? pres.render(t, current) : null;
      if (pres) { /* full-bleed captions and hook are drawn by the presentation module */ }
      else if (captionContract) {
        globalThis.vcPresentation.drawCaption(caption,current);
      } else if (caption.textContent !== (current?.text ?? '')) caption.textContent = current?.text ?? '';
      if (!pres) {
        caption.style.opacity = String(current ? (current.id === 1 ? enter : Math.max(.35, enter)) : 0);
        caption.style.transform = `scale(${.97 + .03 * enter})`;
      }
      return {t, shot: shot.id, captionId: current?.id ?? null, camera: [cx, cy, zoom],
        transition: tr && k > 0 ? tr.type : null, ...(presState ?? {})};
    }
    const plannedArtwork=ctx.verifyPlannedArtwork?.(scenes,id=>shots.find(s=>s.id===id)?.scene,(shot,id)=>styleHooks.plannedArtwork?.(shot,id));
    const summary = shots.map(s => ({id: s.id, scene: s.scene, start: s.start, end: s.end, phrases: s.range, cameraTimes: s.camera.map(k => k[0]),
      transition: s.transition ? {type: s.transition.type, at: s.transition.at, from: s.transition.from, to: s.transition.to} : null}));
    globalThis.techShots = {duration, shots: summary, captions, cues, checks, renderAt,boundArtwork:[...worldBindings.keys()],plannedArtwork:plannedArtwork??[],strictAuthoring};
    renderAt(range?.start ?? 0);
    return {duration, shots: summary, captions, cues, checks, phrases, ...(plannedArtwork?{plannedArtwork}:{}), ...(constructionActions.length?{constructionActions}:{}), ...(ctx.beatCoverage?{beatCoverage:ctx.beatCoverage()}:{}), ...(ctx.sceneSoundEvents?{sceneSoundEvents:ctx.sceneSoundEvents()}:{}), ...(plan ? {planCuesUsed: [...planCuesUsed]} : {}), ...(pres ? {presentation: pres.summary} : {})};
  }

  const ENGINE_CSS = `
    .shot-camera { position:absolute; inset:0; transform-origin:50% 50% }
    .piece.plate { height:100% }
    .piece.plate .piece-art { height:100% }
    .piece.flat .piece-art { filter:none }
    footer .cw { white-space:nowrap }
    .shot-light { position:absolute; inset:0; pointer-events:none; z-index:38;
      background:radial-gradient(120% 70% at 22% -8%, #ffffff40, transparent 60%), linear-gradient(180deg, transparent 62%, #0d182b14) }
    .shot-scan { position:absolute; inset:0 -4%; z-index:31; pointer-events:none; overflow:hidden; background:var(--surface);
      border-left:6px solid var(--signal); box-shadow:-24px 0 48px #0d182b26 }
    .shot-scan svg { width:100%; height:100%; display:block }
  `;
  globalThis.installTechShots = installTechShots;
  globalThis.resolveTechShots = (timeline, specs) => { const {duration, phrases} = phrasesOf(timeline); return resolveShots(specs, phrases, duration); };
})();
