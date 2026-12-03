// Experimental bounded SVG geometry checks. This is not a semantic, physics or artistic judge.
export function validateActionSpec(doc, plan, fps) {
  const fail = m => { throw new Error("action-checks: " + m); };
  const id = v => typeof v === "string" && /^[a-z][a-z0-9-]{0,79}$/.test(v);
  const note = v => typeof v === "string" && v.trim().length >= 8 && v.length <= 1000;
  const finite = v => typeof v === "number" && Number.isFinite(v);
  const pair = v => Array.isArray(v) && v.length === 2 && v.every(x => finite(x) && Math.abs(x) <= 100);
  if (!plan || !Array.isArray(plan.shots) || !plan.shots.length || !Number.isInteger(fps) || fps < 1) fail("resolved plan and frame rate required");
  if (!doc || doc.schema !== "video-creator.action-checks" || doc.version !== 1 || !Array.isArray(doc.shots) || doc.shots.length !== plan.shots.length) fail("one ordered declaration per resolved shot required");
  const ids = new Set(), out = [];
  let sampleCount = 0;
  for (let i = 0; i < plan.shots.length; i++) {
    const shot = plan.shots[i], row = doc.shots[i];
    if (!row || row.shot !== shot.id || !Array.isArray(row.checks) || !Array.isArray(row.reviewOnly)) fail("bad shot coverage: " + shot.id);
    const covered = new Set();
    for (const c of row.checks) {
      if (!c || !id(c.id) || ids.has(c.id) || !["travel","ratio","compression","contact"].includes(c.kind) || !id(c.subject) || !id(c.reference) || c.subject === c.reference || !note(c.meaning)) fail("invalid check in " + shot.id);
      ids.add(c.id);
      if (c.cue !== undefined) {
        if (!shot.cues.includes(c.cue) || !plan.cues[c.cue]) fail("unknown or wrong-shot cue: " + c.cue);
        covered.add(c.cue);
      }
      if (!Array.isArray(c.frames) || c.frames.length < (["ratio","contact"].includes(c.kind) ? 1 : 3) || c.frames.length > 12 ||
          c.frames.some((f,j) => !Number.isSafeInteger(f) || f < 0 || (j > 0 && f <= c.frames[j-1]) ||
          f/fps < shot.start.seconds || f/fps >= shot.end.seconds || (c.cue !== undefined && f/fps < plan.cues[c.cue].seconds))) fail("invalid actual frame indices: " + c.id);
      if (c.kind === "travel") {
        if (!Array.isArray(c.points) || c.points.length !== c.frames.length || !c.points.every(pair) || !finite(c.tolerance) || c.tolerance <= 0 || c.tolerance > .03) fail("travel requires expected relative points and tolerance in (0,.03]: " + c.id);
        const span = Math.max(...c.points.map(p => Math.hypot(p[0]-c.points[0][0],p[1]-c.points[0][1])));
        if (span < .12) fail("travel target span must be at least .12 reference widths: " + c.id);
      } else if (c.kind === "contact") {
        if (!["top","bottom","left","right"].includes(c.subjectEdge) ||
            !finite(c.tolerance) || c.tolerance <= 0 || c.tolerance > .02 ||
            !finite(c.minOverlap) || c.minOverlap < .1 || c.minOverlap > 1)
          fail("contact requires subjectEdge, tolerance in (0,.02] and minOverlap in [.1,1]: " + c.id);
      } else if (c.kind === "compression") {
        if (!["width","height"].includes(c.axis) || !Array.isArray(c.fractions) || c.fractions.length !== c.frames.length ||
            c.fractions.some((v,j)=>!finite(v) || v < .05 || v > 1 || (j && v > c.fractions[j-1])) ||
            c.fractions[0] !== 1 || c.fractions.at(-1) > .8 ||
            !c.fractions.slice(1,-1).some(v=>v < .95 && v > c.fractions.at(-1)+.05) ||
            !finite(c.tolerance) || c.tolerance <= 0 || c.tolerance > .05 ||
            !finite(c.transverseTolerance) || c.transverseTolerance <= 0 || c.transverseTolerance > .1)
          fail("compression requires axis, monotonic fractions from 1 to <=.8 with an intermediate state, tolerance <=.05 and transverseTolerance <=.1: " + c.id);
      } else if (!["width","height"].includes(c.axis) || !finite(c.expected) || c.expected <= 0 || c.expected > 100 || !finite(c.tolerance) || c.tolerance <= 0 || c.tolerance > .1) fail("ratio requires positive expected ratio and relative tolerance in (0,.1]: " + c.id);
      sampleCount += c.frames.length;
      if (sampleCount > 256 || ids.size > 64) fail("maximum 64 checks and 256 samples");
      out.push({...c, shot:shot.id});
    }
    for (const r of row.reviewOnly) {
      if (!r || !note(r.reason) || !shot.cues.includes(r.cue) || covered.has(r.cue)) fail("review-only requires an uncovered cue and specific reason in " + shot.id);
      covered.add(r.cue);
    }
    if (shot.cues.some(c => !covered.has(c))) fail("uncovered plan cue in " + shot.id);
    if (!row.checks.length && !note(row.reason)) fail("shot without measurable checks needs an editorial-only reason: " + shot.id);
  }
  if (!out.length) fail("at least one executable check required");
  return out;
}

export async function runActionChecks(doc, plan, fps, session) {
  let checks;
  try { checks = validateActionSpec(doc, plan, fps); }
  catch (e) { return {status:"failed", reason:e.message, checks:[], samples:0}; }
  if (typeof session.measureAction !== "function") return {status:"unsupported",reason:"backend has no rendered geometry measurement",checks:[],samples:0};
  const rows = [];
  let count = 0;
  const validBox = b => b && [b.x,b.y,b.w,b.h].every(Number.isFinite) && b.w > 0 && b.h > 0;
  for (const c of checks) {
    const observations = [], failures = [];
    for (const f of c.frames) {
      const t = f/fps;
      count++;
      let m;
      try { m = await session.measureAction(t,[c.subject,c.reference]); }
      catch (e) { failures.push({frame:f,reason:"measurement failed: "+String(e.message).slice(0,300)}); continue; }
      const a = m?.objects?.[c.subject], b = m?.objects?.[c.reference];
      if (m?.shot !== c.shot || m.transition || !validBox(a) || !validBox(b)) {
        failures.push({frame:f,reason:"wrong shot, transition, missing or unmeasurable visible art",detail:{shot:m?.shot,transition:m?.transition,subject:a,reference:b}}); continue;
      }
      const x = (a.x+a.w/2-b.x-b.w/2)/b.w, y = (a.y+a.h/2-b.y-b.h/2)/b.w;
      const widthRatio = a.w/b.w, heightRatio = a.h/b.h;
      const o = {frame:f,seconds:t,subject:a,reference:b,point:[x,y],widthRatio,heightRatio};
      observations.push(o);
      if (c.kind === "ratio") {
        const v = c.axis === "width" ? widthRatio : heightRatio;
        if (Math.abs(v/c.expected-1) > c.tolerance) failures.push({frame:f,reason:"proportion outside tolerance",expected:c.expected,actual:v});
      } else if (c.kind === "contact") {
        // Opposing straight projected faces, not arbitrary contour collision.
        // Normalize by smaller tangential extent; cancel common camera zoom.
        const vertical = c.subjectEdge === "top" || c.subjectEdge === "bottom";
        const span = vertical ? Math.min(a.w,b.w) : Math.min(a.h,b.h);
        const overlap = vertical ? Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)
                                 : Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
        const gap = ({bottom:b.y-(a.y+a.h),top:a.y-(b.y+b.h),
                      right:b.x-(a.x+a.w),left:a.x-(b.x+b.w)})[c.subjectEdge];
        o.contactGap=gap/span; o.contactOverlap=overlap/span;
        if (a.aligned!==true || b.aligned!==true)
          failures.push({frame:f,reason:"contact requires positive axis-aligned actual art"});
        if (Math.abs(o.contactGap)>c.tolerance)
          failures.push({frame:f,reason:"projected contact gap or penetration outside tolerance",actual:o.contactGap,tolerance:c.tolerance});
        if (o.contactOverlap+1e-9<c.minOverlap)
          failures.push({frame:f,reason:"insufficient projected tangential overlap",actual:o.contactOverlap,expected:c.minOverlap});
      } else if (c.kind === "travel") {
        const p = c.points[c.frames.indexOf(f)];
        if (Math.hypot(x-p[0],y-p[1]) > c.tolerance) failures.push({frame:f,reason:"relative point outside tolerance",expected:p,actual:o.point});
      }
    }
    if (c.kind === "travel" && observations.length === c.frames.length) {
      const a = observations[0], span = Math.max(...observations.map(o => Math.hypot(o.point[0]-a.point[0],o.point[1]-a.point[1])));
      const expectedSpan = Math.max(...c.points.map(p => Math.hypot(p[0]-c.points[0][0],p[1]-c.points[0][1])));
      if (span < Math.max(.06, expectedSpan-2*c.tolerance-1e-9)) failures.push({reason:"insufficient relative travel",expectedSpan,actualSpan:span});
      if (observations.some(o => Math.abs(o.widthRatio/a.widthRatio-1)>.1 || Math.abs(o.heightRatio/a.heightRatio-1)>.1)) failures.push({reason:"travel changes relative dimensions by more than 10%; a scale/rotation substitute is not accepted"});
    }
    if (c.kind === "compression" && observations.length === c.frames.length) {
      const initial=observations[0], primary=c.axis==="width"?"widthRatio":"heightRatio", cross=c.axis==="width"?"heightRatio":"widthRatio";
      const refAspect=initial.reference.w/initial.reference.h;
      let previous=1;
      for (let i=0;i<observations.length;i++) {
        const o=observations[i], fraction=o[primary]/initial[primary], transverse=o[cross]/initial[cross];
        o.compressionFraction=fraction; o.transverseFraction=transverse;
        if (o.subject.aligned!==true || o.reference.aligned!==true || Math.abs((o.reference.w/o.reference.h)/refAspect-1)>.02)
          failures.push({frame:o.frame,reason:"compression requires axis-aligned artwork and a reference with stable aspect ratio"});
        if (Math.abs(fraction-c.fractions[i])>c.tolerance)
          failures.push({frame:o.frame,reason:"compression dimension outside expected fraction",expected:c.fractions[i],actual:fraction});
        if (Math.abs(transverse-1)>c.transverseTolerance)
          failures.push({frame:o.frame,reason:"transverse dimension changed; uniform scaling is not directional compression",actual:transverse});
        if (fraction>previous+c.tolerance)
          failures.push({frame:o.frame,reason:"compression reversed between samples",previous,actual:fraction});
        previous=fraction;
      }
      if (observations.at(-1).compressionFraction>.85) failures.push({reason:"insufficient net compression"});
    }
    rows.push({id:c.id,shot:c.shot,cue:c.cue??null,kind:c.kind,meaning:c.meaning,status:failures.length?"failed":"passed",observations,failures});
  }
  return {status:rows.some(r=>r.status==="failed")?"failed":"passed",checks:rows,samples:count,reviewOnly:doc.shots.map(r=>({shot:r.shot,reason:r.reason??null,cues:r.reviewOnly}))};
}

export function measureActionDOM(ids) {
  const stage = document.querySelector(".story-stage");
  if (!stage) throw new Error("missing stage");
  const s = stage.getBoundingClientRect();
  const frame = {left:Math.max(0,s.left),right:Math.min(innerWidth,s.right),top:Math.max(0,s.top),bottom:Math.min(innerHeight,s.bottom)};
  const objects = Object.create(null);
  for (const id of ids) {
    const el = document.getElementById(id);
    const use = el?.querySelector("svg.piece-art > use");
    const href = use?.getAttribute("href");
    const symbol = href?.startsWith("#") ? document.getElementById(href.slice(1)) : null;
    if (!el || !stage.contains(el) || !el.classList.contains("piece") || el.classList.contains("plate") || !use || symbol?.localName !== "symbol" || symbol.querySelector("text")) { objects[id]={reason:"requires separate non-plate SVG artwork without text"}; continue; }
    let opacity = 1, problem = null;
    for (let n = use; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      opacity *= Number(cs.opacity);
      if (cs.display === "none" || cs.visibility !== "visible" || cs.clipPath !== "none" || cs.maskImage !== "none") { problem = "hidden or clipped art"; break; }
    }
    if (problem || !(opacity >= .5)) { objects[id]={reason:problem??"opacity below .5"}; continue; }
    const r = use.getBoundingClientRect();
    if (!(r.width>0 && r.height>0) || ![r.x,r.y,r.width,r.height].every(Number.isFinite) || r.left < frame.left-1 || r.right > frame.right+1 || r.top < frame.top-1 || r.bottom > frame.bottom+1) { objects[id]={reason:"empty or offstage rendered bounds"}; continue; }
    const matrix=use.getScreenCTM?.();
    const aligned=!!matrix && [matrix.a,matrix.b,matrix.c,matrix.d].every(Number.isFinite) &&
      matrix.a>0 && matrix.d>0 && Math.abs(matrix.b)<=matrix.a*.005 && Math.abs(matrix.c)<=matrix.d*.005;
    objects[id] = {x:r.x,y:r.y,w:r.width,h:r.height,aligned};
  }
  return objects;
}
