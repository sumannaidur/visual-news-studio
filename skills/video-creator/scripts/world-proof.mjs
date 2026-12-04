// RC.21 bounded world proof renders (no narration, encoding or ledger): the fast hero-first loop.
//
//   node scripts/world-proof.mjs --topic world.js --out proof/ [--timeline narration.timeline.json]
//        [--text "phrase one|phrase two|..." --seconds 40]  synthetic silent timeline when no narration exists yet
//        [--times 1,4.5,9 | --every 2] [--width 1080 --height 1920] [--scale .5] [--options '{...}'] [--sheet]
//        [--hero subject@view@t [--size close]]   six-view hero sheet of the principal subject (front, 3/4, side, rear, high, low)
//        [--scout view@t --az 0,60,.. --el -20,15 --size medium]   camera scouting grid around a view's subject
//
// Renders the actual Cinematic World (or any shot-core style) at chosen times, saves PNGs, a contact sheet (with
// --sheet), per-frame render time, the world's facts (subject identity, views, sets) and mechanism dependency checks.
// Use it to build and inspect the principal subject, its environment, alternate camera angles and the hardest
// mechanism BEFORE writing the rest of the film. It is diagnostic evidence only; it approves nothing.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
export function syntheticTimeline(text, seconds, {rate = 24000, locale = 'en-IN'} = {}) {
  const phrases = String(text).split('|').map(s => s.trim()).filter(Boolean);
  if (!phrases.length || !(seconds > 0)) throw new Error('--text needs phrases separated by | and --seconds > 0');
  const words = phrases.map(p => p.split(/\s+/)), total = words.flat().length, per = seconds / total, records = [];
  let k = 0, display = '';
  words.forEach((ws, i) => {
    const t0 = k * per, base = display.length + (display ? 1 : 0); display += (display ? ' ' : '');
    ws.forEach((w, j) => { const lo = display.length; display += w + (j + 1 < ws.length ? ' ' : '');
      records.push({kind: 'word', label: w, start: Math.round((k + j) * per * rate), end: Math.round((k + j + .9) * per * rate), source: 'synthetic', segment: 's' + (i + 1), text_ref: {field: 'speech', start: lo, end: lo + w.length}}); });
    k += ws.length;
    records.push({kind: 'phrase', label: phrases[i], start: Math.round(t0 * rate), end: Math.round((k - .1) * per * rate), source: 'synthetic', segment: 's' + (i + 1), text_ref: {field: 'speech', start: base, end: display.length}});
  });
  return {version: 1, unit: 'sample', locale, validation: 'synthetic-proof', run_id: 'world-proof', timing: {method: 'synthetic', provider: 'world-proof'},
    audio: {path: 'none.wav', sha256: '0'.repeat(64), sample_rate: rate, sample_count: Math.round(seconds * rate)}, text: {display, speech: display},
    segments: phrases.map((p, i) => ({id: 's' + (i + 1), run_id: 'world-proof', validation: 'synthetic'})), records: records.sort((a, b) => a.start - b.start)};
}
export async function proof(argv) {
  const a = {width: 1080, height: 1920, scale: .5, style: 'cinematic-world'};
  for (let i = 0; i < argv.length; i++) { const k = argv[i].replace(/^--/, ''); if (k === 'sheet') a.sheet = true; else a[k] = argv[++i]; }
  if (!a.topic || !a.out) throw Object.assign(new Error('usage: world-proof.mjs --topic t.js --out dir [--timeline f | --text "a|b" --seconds n] [--times ..|--every s] [--sheet]'), {usage: true});
  const timeline = a.timeline ? JSON.parse(await readFile(a.timeline, 'utf8')) : syntheticTimeline(a.text ?? 'World proof', Number(a.seconds ?? 10));
  const {backend} = await import(pathToFileURL(join(here, 'styles', a.style, 'backend.mjs')).href);
  const out = resolve(a.out); await mkdir(out, {recursive: true});
  const W = Number(a.width), H = Number(a.height), scale = Number(a.scale);
  const session = await backend.open({width: W, height: H, locale: timeline.locale});
  const report = {schema: 'video-creator.world-proof', version: 1, status: 'diagnostic-only', style: a.style, topic: resolve(a.topic), size: [W, H], scale, frames: []};
  try {
    const t0 = performance.now();
    const info = await session.install({timeline, topicSource: await readFile(a.topic, 'utf8'), topicOptions: a.options ? JSON.parse(a.options) : undefined});
    report.installMs = Math.round(performance.now() - t0);
    report.duration = info.duration; report.shots = info.shots.map(s => ({id: s.id, start: +s.start.toFixed(3), end: +s.end.toFixed(3)}));
    const times = a.scout || a.hero ? [] : a.times ? a.times.split(',').map(Number) : Array.from({length: Math.floor(info.duration / Number(a.every ?? 2)) + 1}, (_, i) => +(i * Number(a.every ?? 2) + .05).toFixed(3)).filter(t => t < info.duration);
    for (const t of times) {
      const s = performance.now(); await session.seek(t); const png = await session.capture({format: 'png', scale}); const ms = Math.round(performance.now() - s);
      const file = `t${String(t.toFixed(2)).padStart(6, '0')}.png`; await writeFile(join(out, file), png);
      report.frames.push({t, file, ms, shot: info.shots.find(x => t >= x.start && t < x.end)?.id ?? null});
    }
    // --scout view@t --az 0,60,.. --el -20,15 [--size medium] [--subject id]: one frame per camera angle around the subject
    if (a.scout) {
      const [view, ts] = a.scout.split('@'), t = Number(ts), azs = (a.az ?? '0,60,120,180,240,300').split(',').map(Number), els = (a.el ?? '12').split(',').map(Number);
      report.scout = [];
      for (const el of els) for (const az of azs) {
        await session.worldCamera(view, {az, el, size: a.size ?? 'medium', subject: a.subject, fov: a.fov ? Number(a.fov) : undefined, around: a.around ?? 'world'});
        const t0 = performance.now(); await session.seek(t); const png = await session.capture({format: 'png', scale}), file = `scout-az${az}-el${el}.png`, ms = Math.round(performance.now() - t0);
        await writeFile(join(out, file), png); report.frames.push({t, file, ms, shot: `az${az} el${el}`}); report.scout.push({az, el, file});
      }
    }
    // --hero subject@view@t: the principal subject from six real viewpoints in its own environment (hero-first check).
    if (a.hero) {
      const [subject, view, ts] = a.hero.split('@'), t = Number(ts ?? 0);
      if (!subject || !view) throw Object.assign(new Error('--hero needs subject@view[@t]'), {usage: true});
      const angles = [['front', 0, 6], ['three-quarter', 38, 14], ['side', 90, 4], ['rear', 180, 8], ['high', 30, 55], ['low', 25, -30]];
      report.hero = {subject, view, t, views: []};
      for (const [name, az, el] of angles) {
        await session.worldCamera(view, {subject, az, el, size: a.size ?? 'close', around: 'subject', fov: a.fov ? Number(a.fov) : 38});
        const t0 = performance.now(); await session.seek(t); const png = await session.capture({format: 'png', scale}), file = `hero-${name}.png`, ms = Math.round(performance.now() - t0);
        await writeFile(join(out, file), png); report.frames.push({t, file, ms, shot: name}); report.hero.views.push({name, az, el, file});
      }
    }
    // Mechanism dependencies are traced over the whole film, not only the rendered moments: a single hero or scout time
    // cannot show which variables change, and would report every visual as decorative.
    const mechTimes = [...new Set([...times, ...Array.from({length: 48}, (_, i) => +((i + .5) * info.duration / 48).toFixed(3))])].sort((x, y) => x - y);
    report.world = session.worldFacts ? await session.worldFacts(mechTimes) : null;
  } finally { await session.close(); }
  report.meanFrameMs = Math.round(report.frames.reduce((s, f) => s + f.ms, 0) / Math.max(1, report.frames.length));
  if (a.sheet && report.frames.length) {
    const cols = Math.min(6, report.frames.length), list = report.frames.map(f => ['-i', join(out, f.file)]).flat();
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...list, '-filter_complex', report.frames.map((_, i) => `[${i}:v]scale=270:-2,drawtext=text='${report.frames[i].t}s ${report.frames[i].shot ?? ''}':x=8:y=8:fontsize=18:fontcolor=yellow:box=1:boxcolor=black@0.6[f${i}]`).join(';') + ';' + report.frames.map((_, i) => `[f${i}]`).join('') + `xstack=inputs=${report.frames.length}:layout=${report.frames.map((_, i) => `${(i % cols) ? Array.from({length: i % cols}, () => 'w0').join('+') : '0'}_${Math.floor(i / cols) ? Array.from({length: Math.floor(i / cols)}, () => 'h0').join('+') : '0'}`).join('|')}:fill=black`, join(out, 'sheet.png')], {encoding: 'utf8'});
    report.sheet = r.status === 0 ? 'sheet.png' : 'failed: ' + r.stderr.slice(-200);
  }
  await writeFile(join(out, 'proof.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { const r = await proof(process.argv.slice(2)); console.log(`world proof: ${r.frames.length} frame(s), install ${r.installMs} ms, mean ${r.meanFrameMs} ms/frame${r.sheet ? ', sheet ' + r.sheet : ''}; mechanisms: ${(r.world?.mechanisms ?? []).map(m => m.status).join(',') || 'none'}. Diagnostic only.`); }
  catch (e) { console.error((e.usage ? 'Usage error: ' : '') + e.message); process.exit(e.usage ? 2 : 1); }
}
