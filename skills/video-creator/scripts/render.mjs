// Video Creator core renderer: style-agnostic checkpointed frame rendering, encoding and media validation.
// Packaged from experiments/E10/p013.1/render.mjs (P014.3A). The visual style is a pluggable backend (references/rendering.md).
//
// node scripts/render.mjs --topic <topic module> --timeline <timeline.json> --out <dir> [options]
//   --project <dir>        base for relative --topic/--timeline/--out and the timeline audio path (default: current folder)
//   --style <name>         backend in scripts/styles/<name>/backend.mjs (default: paper-explainer); or --backend <file.mjs>
//   --locale <bcp47>       document language for shaping/captions (default: from the topic, else und)
//   --font <css family>    caption/label font family (default: backend default)
//   --name <file.mp4>      output name (default: video.mp4)
//   --width/--height <px>  layout canvas (default 1080×1920; use 1920×1080 for horizontal); --scale <0–1> output scale
//   --fps <n> (30) --quality <1–100> (95) --crf <0–51> (18)
//   --keys-only            checks and keyframes only; --stop-after <n> simulate interruption (exit 75)
//   --key-names <a,b>      with --keys-only, capture only selected declared keyframes (diagnostic only)
//   --capture-seeks <1|3> experimental Paper Explainer capture state applications per frame (default 1)
//   --batch-frames <n>     checkpoint at most n new frames, return progress without encoding
//   --validate-only        pre-render validation only (lib/prerender.mjs; no capture)
//   --window <start:end>   render and encode only frames round(start·fps)…ceil(end·fps)−1 at their absolute times, in the
//                          same checkpoint as the full render (identical frames, reused later); audio is cut to the same times
//   --refresh-window       with --window, recapture that range even when its checkpoint is current; preserve other current frames
//   --window-frames-only   lower-scale diagnostic window capture without intermediate MP4 encoding
//   --plan <resolved-plan.json>  verified resolved creative plan (project-relative); shot bounds and speech cues come from it
//   --preflight <preflight.json>  refuse to render unless that preflight passed for exactly this configuration
//   --action-checks <checks.json>  experimental Flat Science rendered SVG geometry contract (project-relative)
//   --preview-review <review.json>  verify declared whole-sequence preview review before full-scale capture (opt-in)
//   --review-packet <packet.json>  independent-v1 projects: verify the review packet of the matching preview; output is a review candidate
//   --review-unavailable <reason>  explicit host limitation for review-before-capture-v1 candidate only; never overrides recorded findings
//   --paired-clean         optional same-state silent companion for full-bleed lower-scale preview
//   --captions <captions.json>  caption artifact from scripts/captions.py (timing, text, burn-in, line limit); --no-captions hides captions
//   --options <json>       topic options; --chrome <path> browser; --clean-frames delete checkpoint after validated MP4
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, createReadStream } from 'node:fs';
import { appendFile, mkdir, open, readFile, readdir, rename, rm, stat, statfs, writeFile, realpath, lstat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RENDER_PLAN, checkCueUse, loadRenderPlan, isolatePrototypePlan } from './lib/resolved-plan.mjs';
import { CAPTIONS, HIDDEN, loadCaptions } from './lib/captions.mjs';
import { validatePaths, validateTiming } from './lib/prerender.mjs';
import { createResourceGuard } from './lib/resource-guard.mjs';
import { preserveSources } from './lib/source-snapshot.mjs';
import { sceneDependencies, localGroupScope, localReuseRanges } from './lib/scene-dependencies.mjs';
import { verifyPreviewReview, requireProductionPreview, verifyPrototype } from './lib/preview-review.mjs';
import { auditPreviewFrames } from './lib/frame-audit.mjs';
import { verifyPacket } from './lib/review-packet.mjs';
import {loadNarrationData,narrationDataSource} from './lib/narration-data.mjs';
import {productionInputs,productionSources,requireBeatExecution} from './lib/production-contract.mjs';
import {inspectPixels} from './lib/native-evidence.mjs';
import {observeCli} from './lib/operation-log.mjs';

export const INTERRUPTED = 75, LOCKED = 3, RESOURCE_PAUSED = 76;
const here = dirname(fileURLToPath(import.meta.url));
const hash = buffer => createHash('sha256').update(buffer).digest('hex');
export async function hashFile(file) {
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(file, {highWaterMark: 64 * 1024})) digest.update(chunk);
  return digest.digest('hex');
}
const die = (message, code = 'usage') => { throw Object.assign(new Error(message), {usage: code === 'usage', code}); };

export function parseArgs(argv) {
  const flags = new Set(['keys-only', 'clean-frames', 'no-captions', 'validate-only', 'paired-clean', 'refresh-window', 'window-frames-only', 'local-reuse']);
  const args = {name: 'video.mp4', width: 1080, height: 1920, scale: 1, fps: 30, quality: 95, crf: 18, style: 'paper-explainer'};
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--')) die(`Unexpected argument ${argv[i]}`);
    if (flags.has(key)) { args[key] = true; continue; }
    if (i + 1 >= argv.length) die(`Missing value for --${key}`);
    args[key] = argv[++i];
  }
  const known = ['topic', 'timeline', 'out', 'project', 'style', 'backend', 'locale', 'font', 'name', 'width', 'height', 'scale', 'fps',
    'quality', 'crf', 'encode-threads', 'capture-seeks', 'keys-only', 'key-names', 'validate-only', 'window', 'stop-after', 'batch-frames', 'min-free-memory-mib', 'min-free-disk-mib', 'options', 'chrome', 'clean-frames', 'plan', 'preflight', 'preview-review', 'review-packet', 'review-unavailable', 'captions', 'no-captions', 'action-checks', 'paired-clean', 'refresh-window', 'window-frames-only', 'reuse-from', 'isolated-shot', 'prototype-beats', 'local-reuse', 'native-evidence-shot'];
  for (const key of Object.keys(args)) if (!known.includes(key)) die(`Unknown option --${key}`);
  for (const key of ['topic', 'timeline', 'out']) if (!args[key]) die(`--${key} is required`);
  const num = (key, ok) => { const v = Number(args[key]); if (!Number.isFinite(v) || !ok(v)) die(`Invalid --${key}: ${args[key]}`); args[key] = v; };
  num('width', v => Number.isInteger(v) && v >= 64 && v <= 4096);
  num('height', v => Number.isInteger(v) && v >= 64 && v <= 4096);
  num('scale', v => v > 0 && v <= 1);
  num('fps', v => Number.isInteger(v) && v >= 1 && v <= 60);
  if (args['capture-seeks'] !== undefined) num('capture-seeks', v => v === 1 || v === 3);
  num('quality', v => Number.isInteger(v) && v >= 1 && v <= 100);
  num('crf', v => Number.isInteger(v) && v >= 0 && v <= 51);
  if(args['encode-threads']!==undefined)num('encode-threads',v=>Number.isInteger(v)&&v>=1&&v<=16);
  if (args['stop-after'] !== undefined) num('stop-after', v => Number.isInteger(v) && v >= 1);
  if (args['batch-frames'] !== undefined) {
    num('batch-frames', v => Number.isSafeInteger(v) && v >= 1);
    if (['keys-only', 'validate-only', 'window', 'stop-after', 'clean-frames'].some(k => args[k] !== undefined)) die('--batch-frames requires a full-range checkpoint and cannot be combined with preview, interruption or cleanup options');
  }
  for (const key of ['min-free-memory-mib', 'min-free-disk-mib']) if (args[key] !== undefined) num(key, v => Number.isSafeInteger(v) && v >= 1 && v <= 2**30);
  if (args['key-names'] !== undefined) {
    if (!args['keys-only'] || args['validate-only'] || args.window || args['clean-frames']) die('--key-names requires --keys-only and a separate diagnostic output directory');
    const names = args['key-names'].split(',');
    if (!names.length || names.length > 32 || names.some(n => !n.trim() || n !== n.trim()) || new Set(names).size !== names.length) die('--key-names requires 1–32 unique comma-separated declared keyframe names');
    args['key-names'] = names;
  }
  if (args.window !== undefined) {
    const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(args.window);
    if (!m || !(Number(m[2]) > Number(m[1]))) die(`Invalid --window ${args.window}; expected start:end in seconds, end > start`);
    if (args['keys-only'] || args['clean-frames']) die('--window cannot be combined with --keys-only or --clean-frames');
    args.window = [Number(m[1]), Number(m[2])];
  }
  if (args['refresh-window'] && (!args.window || args['validate-only'] || args['paired-clean'] || args.scale >= 1)) die('--refresh-window requires a lower-scale ordinary --window render, not paired clean or validation');
  if(args['window-frames-only']&&(!args.window||args.scale>=1||args['validate-only']||args['paired-clean']||args['batch-frames']!==undefined))die('--window-frames-only requires a lower-scale ordinary --window capture');
  args.output = [args.width * args.scale, args.height * args.scale];
  if (!args.output.every(v => Number.isInteger(v) && v % 2 === 0)) die(`Output ${args.output.join('×')} must be even whole pixels`);
  if (!/^[\w.-]+\.mp4$/.test(args.name)) die('--name must be a plain .mp4 file name');
  if (args.locale !== undefined && !/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(args.locale)) die('--locale must be a BCP 47 tag');
  if (args.style && !/^[a-z0-9-]+$/.test(args.style)) die('--style must be a lowercase style name');
  args.project = resolve(args.project ?? '.');
  const at = p => isAbsolute(p) ? p : resolve(args.project, p);
  args.topic = at(args.topic); args.timeline = at(args.timeline); args.out = at(args.out);
  if (!(args.style === 'adaptive-hybrid' ? /\.json$/i : /\.(m?js)$/).test(args.topic) || !existsSync(args.topic)) die(`Topic module not found: ${args.topic}`);
  if (!existsSync(args.timeline)) die(`Timeline not found: ${args.timeline}`);
  if (args.preflight !== undefined) { args.preflight = at(args.preflight); if (!existsSync(args.preflight)) die(`Preflight result not found: ${args.preflight}`); }
  if (args['review-packet'] !== undefined) {
    if (!args.preflight || args.scale !== 1 || args.window || args['keys-only'] || args['validate-only'] || args['preview-review']) die('--review-packet requires --preflight and a full-range scale 1 render (and replaces --preview-review)');
    args['review-packet'] = at(args['review-packet']);
  }
  if (args['review-unavailable'] !== undefined && !args['review-packet']) die('--review-unavailable requires --review-packet');
  if (args['preview-review'] !== undefined) {
    if (!args.preflight || args.scale !== 1 || args.window || args['keys-only'] || args['validate-only']) die('--preview-review requires --preflight and a full-range scale 1 render');
    args['preview-review'] = at(args['preview-review']);
  }
  if (args.captions !== undefined) { if (args['no-captions']) die('--captions and --no-captions are exclusive'); args.captions = at(args.captions); if (!existsSync(args.captions)) die(`Caption artifact not found: ${args.captions}`); }
  if (args.plan !== undefined) { args.plan = at(args.plan); if (!existsSync(args.plan)) die(`Resolved plan not found: ${args.plan}`); }
  if (args['action-checks'] !== undefined) {
    args['action-checks'] = at(args['action-checks']);
    if (!args.plan || !['flat-science','adaptive-hybrid'].includes(args.style) || args.backend || !/\.json$/i.test(args['action-checks']) || !existsSync(args['action-checks'])) die('--action-checks requires a JSON file, --plan and the packaged flat-science backend');
  }
  if(args['paired-clean']&&(!(args.scale<1)||!args.captions||!args.preflight||args.backend||['keys-only','validate-only','window','stop-after','clean-frames'].some(k=>args[k]!==undefined)))die('--paired-clean requires packaged full-range lower-scale captioned preview with preflight; no window, keyframe, interruption or cleanup flags');
  if(args['local-reuse']&&(!(args.scale<1)||args.style!=='adaptive-hybrid'||args.backend||!args.plan||!args.preflight||
     ['window','keys-only','validate-only','paired-clean','batch-frames','stop-after','clean-frames','isolated-shot'].some(k=>args[k]!==undefined)))
    die('--local-reuse requires ordinary complete lower-scale Adaptive Hybrid capture with current plan/preflight; no paired, batch, diagnostic or final capture');
  if(args['reuse-from']!==undefined){
    if(['keys-only','validate-only','window','refresh-window','clean-frames'].some(k=>args[k]!==undefined))die('--reuse-from requires a full-range render checkpoint, not a diagnostic or cleanup');
    args['reuse-from']=at(args['reuse-from']);
    const rel=relative(args.project,args['reuse-from']);
    if(!rel||isAbsolute(rel)||rel==='..'||rel.startsWith('..'+(process.platform==='win32'?'\\':'/'))||args['reuse-from']===args.out)die('--reuse-from must be a different render directory inside the project');
  }
  if (args.options !== undefined) { try { args.options = JSON.parse(args.options); } catch { die('--options must be JSON'); } }
  if(args['isolated-shot']!==undefined||args['prototype-beats']!==undefined){
    if(!/^[a-z][a-z0-9-]{0,63}$/.test(args['isolated-shot']??'')||!args['prototype-beats']||
       !args.plan||!args.window||!(args.scale<1)||args.window[1]-args.window[0]>12+1e-8||
       args.backend||['adaptive-hybrid','3d-explainer'].includes(args.style)||
       ['preflight','action-checks','preview-review','review-packet','review-unavailable','keys-only',
        'clean-frames','paired-clean','batch-frames','stop-after','window-frames-only','reuse-from','refresh-window'].some(k=>args[k]!==undefined))
      die('isolated prototype requires a native style, --plan, --isolated-shot, --prototype-beats and lower-scale encoded --window of at most 12 seconds; no delivery, batch or reuse flags');
    if(!args.captions&&!args['no-captions'])die('isolated prototype needs explicit caption mode');
    const prefix=resolve(args.project,'visual','prototypes');
    const under=p=>{const q=relative(prefix,p);return !!q&&!isAbsolute(q)&&q!=='..'&&!q.startsWith('..'+(process.platform==='win32'?'\\':'/'))};
    if(!under(args.out)||!under(at(args['prototype-beats']))||!under(args.topic))die('isolated prototype topic, beats and output must live below visual/prototypes/');
    args['prototype-beats']=at(args['prototype-beats']);
  }
  if(args['native-evidence-shot']){
    const q=relative(resolve(args.project,'visual','native-evidence'),args.out);
    if(args.style!=='cinematic-world'||args.backend||!args.plan||!args.window||args.window[1]-args.window[0]>12+1e-8||args.scale>=1||!q||isAbsolute(q)||q.startsWith('..')||['isolated-shot','keys-only','validate-only','window-frames-only','stop-after','batch-frames','reuse-from','review-packet','preview-review'].some(k=>args[k]!==undefined))die('native evidence requires a bounded encoded Cinematic World window below visual/native-evidence/');
  }
  return args;
}

export async function loadBackend(args) {
  const file = args.backend ? resolve(args.project, args.backend) : join(here, 'styles', args.style, 'backend.mjs');
  if (!existsSync(file)) die(`Style "${args.style}" has no rendering backend (${file}). Unsupported styles are reported, never substituted.`, 'unsupported-style');
  let {backend} = await import(pathToFileURL(file).href);
  if (args.style === 'adaptive-hybrid' && !args.backend) {
    const {prepareHybrid} = await import('./styles/adaptive-hybrid/backend.mjs');
    backend = await prepareHybrid(args);
  }
  for (const key of ['name', 'sources', 'open']) if (!backend?.[key]) die(`Backend ${file} does not implement "${key}"`, 'invalid-backend');
  return {backend, file};
}

// Single writer per checkpoint directory: an exclusive lock file holding the owner's PID.
export async function acquireLock(dir) {
  await mkdir(dir, {recursive: true});
  const file = join(dir, 'render.lock');
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const handle = await open(file, 'wx');
      await handle.writeFile(JSON.stringify({pid: process.pid, started: new Date().toISOString()}));
      await handle.close();
      return async () => rm(file, {force: true});
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const owner = await readFile(file, 'utf8').then(JSON.parse).catch(() => ({}));
      let alive = false;
      try { process.kill(owner.pid, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; }
      if (alive) die(`Checkpoint ${dir} is locked by running process ${owner.pid}; refusing concurrent render`, 'locked');
      await rm(file, {force: true}); // stale lock from a process that no longer exists
    }
  }
  die(`Could not acquire lock ${file}`, 'locked');
}

const isJpeg = b => b.length > 4 && b[0] === 0xff && b[1] === 0xd8 && b.at(-2) === 0xff && b.at(-1) === 0xd9;
const frameName = i => String(i).padStart(6, '0') + '.jpg';

// frames/manifest.json identifies the configuration; frames/frames.jsonl logs frames written atomically and checked.
async function openCheckpoint(dir, manifest, total, [from, to] = [0, total], refresh = false) {
  await mkdir(dir, {recursive: true});
  const stats = {reused: 0, missing: 0, corrupt: 0, invalidated: 0, strayTemp: 0};
  const files = await readdir(dir);
  for (const file of files.filter(f => /^\d{6}\.jpg\.tmp$/.test(f))) { await rm(join(dir, file)); stats.strayTemp++; }
  const previous = await readFile(join(dir, 'manifest.json'), 'utf8').then(JSON.parse).catch(() => null);
  if (previous?.configHash !== manifest.configHash) {
    const stale = files.filter(f => /^\d{6}\.jpg$/.test(f));
    for (const file of stale) await rm(join(dir, file));
    await rm(join(dir, 'frames.jsonl'), {force: true});
    stats.invalidated = stale.length;
  }
  await writeFile(join(dir, 'manifest.json.tmp'), JSON.stringify(manifest, null, 2) + '\n');
  await rename(join(dir, 'manifest.json.tmp'), join(dir, 'manifest.json'));
  const log = new Map();
  for (const line of (await readFile(join(dir, 'frames.jsonl'), 'utf8').catch(() => '')).split('\n')) {
    try { const entry = JSON.parse(line); if (Number.isInteger(entry.i)) log.set(entry.i, entry); } catch { /* torn final line */ }
  }
  const valid = new Map(), todo = [];
  if (refresh) stats.refreshed = 0;
  let bytes = 0;
  for (const [i, entry] of log) if ((i < from || i >= to) && i < total && entry) valid.set(i, entry);   // outside the window: kept as logged, verified when encoded
  for (let i = from; i < to; i++) {
    const entry = log.get(i), file=join(dir,frameName(i));
    const info=await lstat(file).catch(error=>{if(error.code==='ENOENT')return null;throw error});
    if (!info) { stats.missing++; todo.push(i); continue; }
    if (!entry || !info.isFile() || info.isSymbolicLink() || !Number.isSafeInteger(entry.bytes) || entry.bytes!==info.size || info.size>64*1024*1024) { stats.corrupt++; todo.push(i); continue; }
    // Explicit refresh discards this entry without reading bytes that will be replaced.
    if (refresh) { stats.refreshed++; todo.push(i); continue; }
    const data=await readFile(file);
    if (entry.sha256 !== hash(data) || !isJpeg(data)) { stats.corrupt++; todo.push(i); continue; }
    valid.set(i, entry); bytes += data.length; stats.reused++;
  }
  const logFile = join(dir, 'frames.jsonl');
  await writeFile(logFile + '.tmp', [...valid.values()].map(e => JSON.stringify(e) + '\n').join(''));
  await rename(logFile + '.tmp', logFile);
  return {stats, valid, todo, averageBytes: stats.reused ? bytes / stats.reused : null};
}

// Copy verified frames from a separate quiescent render. Default is exact
// configuration only. The opt-in isolated group path additionally verifies
// actual current raster probes, per-frame state, and the complete runtime scope.
export async function importCheckpoint({source,dest,manifest,checkpoint,total,positions=null,beforeCopy=async()=>{},local=null}){
  const sourceManifest=JSON.parse(await readFile(join(source,'manifest.json'),'utf8'));
  if(sourceManifest.version!==1||sourceManifest.frames!==total||
     JSON.stringify(sourceManifest.settings)!==JSON.stringify(manifest.settings)||sourceManifest.browser!==manifest.browser)
    return {imported:0,reason:'configuration-mismatch'};
  const exact=sourceManifest.configHash===manifest.configHash&&
     JSON.stringify(Object.fromEntries(Object.entries(sourceManifest.inputs??{}).map(([k,v])=>[k,v.sha256])))===JSON.stringify(Object.fromEntries(Object.entries(manifest.inputs??{}).map(([k,v])=>[k,v.sha256])));
  let ranges=[];
  if(!exact){
    if(!local||manifest.settings.style!=='adaptive-hybrid'||!(manifest.settings.scale>0&&manifest.settings.scale<1)||
       typeof local.probe!=='function'||typeof local.verify!=='function')return {imported:0,reason:'configuration-mismatch'};
    ranges=localReuseRanges(sourceManifest.localReuse,manifest.localReuse,manifest.settings.fps,total);
    if(!ranges.length)return {imported:0,reason:'local-dependency-mismatch'};
  }
  const rows=new Map();
  for(const line of (await readFile(join(source,'frames.jsonl'),'utf8')).split('\n')){
    try{const e=JSON.parse(line);if(Number.isInteger(e.i)&&e.i>=0&&e.i<total)rows.set(e.i,e);}catch{}
  }
  let imported=0,invalid=0,bytesCopied=0,probeRejected=0,stateRejected=0;
  const missing=[];
  const allowed=positions===null?null:new Set(positions);
  const sourceFrame=async i=>{
    const e=rows.get(i);if(!e)return null;
    try{
      const f=join(source,frameName(i)),info=await lstat(f);
      if(!info.isFile()||info.isSymbolicLink()||info.size>64*1024*1024)return null;
      const bytes=await readFile(f);
      return isJpeg(bytes)&&e.sha256===hash(bytes)&&e.bytes===bytes.length?{e,bytes}:null;
    }catch{return null;}
  };
  if(!exact){
    const approved=[];
    for(const r of ranges){
      if(!checkpoint.todo.some(i=>i>=r.from&&i<r.to))continue;
      let passed=true;
      for(const i of r.probes){
        const frame=await sourceFrame(i);
        if(!frame||!(/^[a-f0-9]{64}$/.test(frame.e.visualStateSha256??''))){passed=false;break;}
        await beforeCopy();
        if(!await local.probe(i,frame.e,frame.bytes)){passed=false;break;}
      }
      if(passed)approved.push(r);else probeRejected++;
    }
    ranges=approved;
  }
  for(const i of checkpoint.todo){
    if(allowed&&!allowed.has(i)||!exact&&!ranges.some(r=>i>=r.from&&i<r.to)){missing.push(i);continue;}
    if(!rows.has(i)){missing.push(i);continue;}
    const frame=await sourceFrame(i);
    if(!frame){invalid++;missing.push(i);continue;}
    const {e,bytes}=frame;
    await beforeCopy();
    if(!exact&&(!/^[a-f0-9]{64}$/.test(e.visualStateSha256??'')||!await local.verify(i,e))){
      stateRejected++;missing.push(i);continue;
    }
    const target=join(dest,frameName(i));
    await writeFile(target+'.tmp',bytes);await rename(target+'.tmp',target);
    bytesCopied+=bytes.length;
    await appendFile(join(dest,'frames.jsonl'),JSON.stringify(e)+'\n');
    checkpoint.valid.set(i,e);imported++;
  }
  checkpoint.todo=missing;
  return {imported,invalid,bytesCopied,reason:exact?'exact-configuration':'isolated-group-current-state',...(!exact?{probeRejected,stateRejected,groups:ranges.map(r=>r.group)}:{})};
}

// Select at most N absolute time positions, not N captioned frames: a clean-only
// missing frame consumes one position too. This also handles asymmetric resumes.
export function capturePositions(primary,clean=null,limit=undefined){
  const todo=clean===null?primary.slice():[...new Set([...primary,...clean])].sort((a,b)=>a-b);
  return limit===undefined?todo:todo.slice(0,limit);
}
export function captureStorageEstimate({todo,primary,clean=[],estimate,encodeFrames=0}){
  const selected=new Set(todo);
  const newFrames=primary.filter(i=>selected.has(i)).length+clean.filter(i=>selected.has(i)).length;
  return Math.ceil(newFrames*estimate*1.5+encodeFrames*estimate*.2+64*2**20);
}

export async function ensureSpace(dir, needed) {
  const fs = await statfs(dir);
  const free = fs.bavail * fs.bsize;
  if (free < needed) throw Object.assign(new Error(`Insufficient storage in ${dir}: ${(free / 2 ** 20).toFixed(0)} MiB free, ~${(needed / 2 ** 20).toFixed(0)} MiB needed`), {code: 'storage'});
  return free;
}

// Inputs (hashed files) and settings that define a rendering configuration; shared by render and preflight.
// Caption contract for a backend: from the artifact, hidden with --no-captions, or null (legacy phrase captions).
export async function captionsFor({args, backend, timeline}) {
  if (!args.captions && !args['no-captions']) return null;
  if (!backend.captions?.includes(CAPTIONS)) die(`Backend ${backend.name} does not declare support for ${CAPTIONS}`, 'captions-unsupported');
  return args.captions ? loadCaptions({file: args.captions, project: args.project, timelineFile: args.timeline, timeline}) : HIDDEN;
}

// Presentation mode from the project's resolved configuration (preferences.py key `presentation`): null when the project
// does not set it (legacy projects keep their exact configuration). A style must declare the mode in styles/registry.json.
export async function presentationFor({args, backend}) {
  let mode = null;
  try { mode = JSON.parse(await readFile(resolve(args.project, 'project.json'), 'utf8'))?.config?.effective?.presentation ?? null; } catch { mode = null; }
  if (mode === null || mode === 'auto') return null;   // auto: the topic decides (framed unless it authors full-bleed)
  if (mode === 'framed') return mode;
  if (mode !== 'full-bleed') die(`Unknown presentation mode in project configuration: ${mode}`, 'presentation-unsupported');
  const registry = JSON.parse(await readFile(new URL('./styles/registry.json', import.meta.url), 'utf8'));
  if (!(registry[backend.name]?.presentations ?? ['framed']).includes(mode)) die(`Style ${backend.name} does not support the ${mode} presentation`, 'presentation-unsupported');
  return mode;
}

export async function configuration({args, backend, audioFile, presentation = null, narration = {sources:{}}, production = {sources:{}}}) {
  const sources = {renderer: fileURLToPath(import.meta.url), topic: args.topic, timeline: args.timeline, audio: audioFile,
    'source-snapshot': join(here,'lib/source-snapshot.mjs'),
    'scene-dependencies': join(here,'lib/scene-dependencies.mjs'),
    'preview-review': join(here,'lib/preview-review.mjs'),
    'prerender': join(here,'lib/prerender.mjs'),
    'resource-guard': join(here,'lib/resource-guard.mjs'),
    'narration-data-loader': narrationDataSource,
    ...Object.fromEntries(productionSources.map(f=>['contract:'+basename(f),f])),
    ...(args['action-checks'] ? {'action-checks': args['action-checks'], 'action-preflight': join(here,'preflight.mjs')} : {}),
    ...(args.plan ? {plan: args.plan, 'plan-loader': fileURLToPath(new URL('./lib/resolved-plan.mjs', import.meta.url))} : {}),
    ...(args.captions ? {captions: args.captions, 'captions-loader': fileURLToPath(new URL('./lib/captions.mjs', import.meta.url))} : {}),
    ...Object.fromEntries(backend.sources.map((f,i) => ['backend:' + (backend.name === 'adaptive-hybrid' ? i + ':' : '') + basename(f), f]))};
  const inputs = {};
  for (const [key, f] of Object.entries(sources)) inputs[key] = {path: f, sha256: await hashFile(f)};
  for(const [key,pin] of Object.entries({...narration.sources,...production.sources})){if(await hashFile(pin.path)!==pin.sha256)die('Narration sidecar changed during load');inputs[key]=pin;}
  if (args['capture-seeks'] === 3 && (backend.name !== 'paper-explainer' || args.backend)) die('Triple seek is experimental and restricted to the packaged Paper Explainer backend');
  const settings = {style: backend.name, width: args.width, height: args.height, scale: args.scale, fps: args.fps, quality: args.quality,
    ...(args['capture-seeks'] === 3 ? {captureSeeks: 3} : {}),
    ...(args.isolatedScope?{isolatedPrototype:args.isolatedScope}:{}),
    options: args.options ?? null, locale: args.locale ?? null, font: args.font ?? null, ...backend.settings,
    ...(args.captions ? {captions: 'artifact'} : args['no-captions'] ? {captions: 'off'} : {}), ...(presentation ? {presentation} : {})};
  return {inputs, settings};
}

// What a preflight result is bound to: every input hash, the geometry-relevant settings and the browser build.
// Output scale and JPEG quality only change capture, not layout, so they are excluded.
export const preflightBinding = ({inputs, settings, browser}) => hash(JSON.stringify({
  inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.sha256])), settings: {...settings, scale: null, quality: null}, browser}));

export async function render(argv) {
  const args = parseArgs(argv);
  await requireProductionPreview(args);
  if (args['action-checks'] && !args.preflight && !args['keys-only'] && !args['validate-only']) die('--action-checks requires matching passed --preflight for sequence rendering', 'action-checks-required');
  const elapsed = performance.now();
  let timeline;
  try { timeline = JSON.parse(await readFile(args.timeline, 'utf8')); } catch { die('Timeline is not valid JSON'); }
  const audioFile = timeline?.audio?.path ? resolve(args.project, timeline.audio.path) : '';
  if (!audioFile || !existsSync(audioFile)) die(`Timeline audio not found relative to --project: ${timeline?.audio?.path}`);
  if (await hashFile(audioFile) !== timeline.audio.sha256) die('Audio does not match the timeline SHA-256');
  const {backend, file: backendFile} = await loadBackend(args);
  // A resolved creative plan is validated (ledger, plan and narration hashes) before anything is rendered.
  let plan = args.plan ? await loadRenderPlan({planFile: args.plan, project: args.project, timelineFile: args.timeline, timeline}) : null;
  if(args['isolated-shot']){
    const manifest=JSON.parse(await readFile(resolve(args.project,'project.json'),'utf8'));
    if(manifest.scene_contract!=='subject-neutral-v1'||manifest.production_policy!=='preview-review-v3'||
       manifest.stages?.['visual-production']?.state!=='running')die('isolated prototype needs an entered current subject-neutral visual-production stage');
    const resolved=JSON.parse(await readFile(args.plan,'utf8'));
    const selected=plan.shots.find(s=>s.id===args['isolated-shot']);
    if((resolved.style==='adaptive-hybrid'?selected?.style:resolved.style)!==args.style)die('isolated style must match selected resolved shot');
    const root=await realpath(args.project),prefix=join(root,'visual','prototypes');
    for(const f of [args.topic,args['prototype-beats']])if(await realpath(f)!==f)die('isolated input must be a canonical project file');
    for(let p=args.out;p!==root;p=dirname(p)){
      if(existsSync(p)&&await realpath(p)!==p)die('isolated output must not traverse links');
      if(dirname(p)===p)die('isolated output outside project');
    }
    if(await realpath(prefix)!==prefix)die('isolated prototype root must be canonical');
    if(existsSync(join(args.out,args.name))||existsSync(join(args.out,basename(args.name,'.mp4')+'-evidence.json')))die('retain prior prototype; choose a fresh output');
    plan=isolatePrototypePlan(plan,args['isolated-shot'],args.window,args.fps);
    args.isolatedScope={shot:args['isolated-shot'],startSample:plan.shots[0].start.sample,endSample:plan.shots[0].end.sample};
  }
  if (backend.name === 'adaptive-hybrid' && !args['keys-only'] && !args['validate-only'] && backend.hasFlatScience && !args['action-checks']) die('hybrid Flat Science requires --action-checks', 'action-checks-required');
  if (plan && !backend.plans?.includes(RENDER_PLAN)) die(`Backend ${backend.name} does not declare support for ${RENDER_PLAN}`, 'plan-unsupported');
  const captions = await captionsFor({args, backend, timeline});
  const topicSource = await readFile(args.topic, 'utf8');
  const release = await acquireLock(args.out);
  try {
    const presentation = await presentationFor({args, backend});
    const narration=await loadNarrationData({args,timeline});
    const production=await productionInputs({args,timeline,plan,backend});
    const {inputs, settings} = await configuration({args, backend, audioFile, presentation,narration,production});
    const evidence = {name: args.name, backend: backendFile, settings, inputs, output: args.output, keyframes: [],
      ...(args.isolatedScope?{isolatedPrototype:{...args.isolatedScope,status:'captured-not-reviewed',limitation:'One planned scene only; no whole-film admission, pose inspection, transition coverage or final acceptance.'}}:{})};
    const projectManifest=await readFile(resolve(args.project,'project.json'),'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return {};throw e;});
    const prototype=await verifyPrototype({project:args.project,manifest:projectManifest,args,plan,production,inputs,settings,hashFile});
    if(prototype)evidence.prototypeReview=prototype;
    const metrics={schema:'video-creator.render-performance',version:1,seekCalls:0,captureCalls:0,cleanCaptureCalls:0,seekSeconds:0,captureSeconds:0,cleanCaptureSeconds:0,frameWriteSeconds:0,encodeSeconds:0,encoderThreads:args['encode-threads']??null,scope:'renderer process and awaited operations only; no browser process-tree RSS or host tokens'};
    evidence.performance=metrics;
    const timed=async(key,call)=>{const start=performance.now();try{return await call()}finally{metrics[key]+=(performance.now()-start)/1000;}};
    const encodeThreads=args['encode-threads']===undefined?[]:['-threads',String(args['encode-threads'])];
    const framesDir = join(args.out, 'frames');
    const paired=Boolean(args['paired-clean']),cleanDir=join(args.out,'clean-companion'),cleanFrames=join(cleanDir,'frames');
    if(paired&&(!captions?.visible||!captions.cues.length))die('paired clean requires visible native captions; use the ordinary clean preview if captions are disabled');
    let cleanCheckpoint=null,cleanManifest=null;
    const fps = args.fps, scale = args.scale;
    const enforceResources=args['min-free-memory-mib']!==undefined||args['min-free-disk-mib']!==undefined;
    const guard=createResourceGuard({dir:args.out,minMemoryBytes:enforceResources?(args['min-free-memory-mib']??1024)*2**20:0,
      minDiskBytes:enforceResources?(args['min-free-disk-mib']??2048)*2**20:0});
    let lastResourceSample=-Infinity;
    const checkResources = async phase => {
      // Passive telemetry is throttled; explicit safety thresholds still check every frame.
      if(!enforceResources&&phase==='before-frame'&&performance.now()-lastResourceSample<1000)return;
      lastResourceSample=performance.now();
      const ok = await guard.check(phase);
      evidence.resources = guard.summary;
      if (!ok && enforceResources) {
        const report = {schema: 'video-creator.resource-pause', version: 1, status: 'paused',
          resources: guard.summary, checkpoint: evidence.checkpoint ?? null};
        await writeFile(join(args.out, 'resource-pause.json.tmp'), JSON.stringify(report, null, 2)+'\n');
        await rename(join(args.out, 'resource-pause.json.tmp'), join(args.out, 'resource-pause.json'));
        throw Object.assign(new Error('Resource guard paused at '+phase+'; inspect resource-pause.json'), {code: RESOURCE_PAUSED});
      }
    };
    await checkResources('before-browser');
    if (!args['validate-only'] && !args['keys-only'] && !args.window) {
      evidence.sourceSnapshot = await preserveSources({out:args.out,inputs,packageRoot:dirname(here),project:args.project});
    }
    const session = await backend.open({chrome: args.chrome, width: args.width, height: args.height, locale: args.locale, font: args.font});
    try {
      evidence.browser = session.version;
      if (args.preflight) { // a failed, incomplete or stale preflight is never accepted as valid evidence
        let pre;
        try { pre = JSON.parse(await readFile(args.preflight, 'utf8')); } catch { die('Preflight result is not readable JSON', 'preflight-invalid'); }
        if (pre.schema !== 'video-creator.preflight' || pre.status !== 'passed' || pre.passed !== true) die(`Preflight status is ${pre.status}; fix the defects or unsupported checks and run preflight again`, 'preflight-failed');
        const binding = preflightBinding({inputs, settings, browser: session.version});
        if (pre.binding?.sha256 !== binding) die('Preflight was run for a different topic, plan, narration, backend or configuration; run preflight again', 'preflight-stale');
        if (args['action-checks'] && (pre.checks?.['action-geometry']?.status !== 'passed' || pre.actionGeometry?.status !== 'passed' || !(pre.actionGeometry.samples > 0) || !pre.actionGeometry.checks?.length || pre.actionGeometry.checks.some(c => c.status !== 'passed'))) die('Action geometry evidence is missing or failed; rerun preflight with --action-checks', 'action-checks-failed');
        evidence.preflight = {path: args.preflight, binding, ...(args['action-checks'] ? {actionGeometry: 'passed'} : {})};
      }
      const installData={timeline,narrationData:production.beats?{...narration.data,production:{beats:production.beats,strictNativeAuthoring:production.strictNativeAuthoring}}:narration.data, topicSource, topicOptions: args.options, ...(plan ? {plan} : {}), ...(captions ? {captions} : {}), ...(presentation ? {presentation} : {})};
      Object.assign(evidence, await session.install(installData));
      if(plan) evidence.sceneDependencies=sceneDependencies({inputs,settings,browser:session.version,plan,hybridGroups:evidence.hybridGroups});
      requireBeatExecution(production,evidence);
      if(production.nativeSubjectCapture)evidence.nativeSubjectCapture=production.nativeSubjectCapture;
      if(production.visualClaimContext) evidence.visualClaimContext=production.visualClaimContext;
      if(production.beats) evidence.actionBeats=production.beats.rows.filter(b=>b.kind==='action').map(b=>({id:b.id,start:b.start,end:b.end}));
      if (plan) {
        checkCueUse(plan, evidence.planCuesUsed); evidence.plan = plan.source;
        if(plan.implementationPolicy)evidence.implementationPolicy=plan.implementationPolicy;
        // Copy the existing pinned intent for comparison with actual frames. Never mark it as observed.
        evidence.plannedDirections = plan.shots.filter(s => s.direction).map(s => ({
          shot: s.id, start: s.start.seconds, end: s.end.seconds, direction: s.direction,
          ...(s.visual_intent ? {visual_intent: s.visual_intent} : {}),
          ...(plan.implementationPolicy?{objects:s.objects}:{})
        }));
      }
      if (args['review-packet']) evidence.reviewPacket = await verifyPacket({project: args.project, packetFile: args['review-packet'], expected: evidence, bindingFor: preflightBinding, recomputeFrameAudit: auditPreviewFrames, unavailableReason: args['review-unavailable']??null});
      if (args['preview-review']) evidence.previewReview = await verifyPreviewReview({project:args.project,reviewFile:args['preview-review'],expected:evidence,bindingFor:preflightBinding,hashFile,production,recomputeFrameAudit:auditPreviewFrames});
      if (session.describe) evidence.presentation = {...(evidence.presentation ?? {}), ...await session.describe()};
      // Pre-render validation: nothing is captured until the installed topic passes. Scenes mount per shot, so the DOM is
      // inspected once inside each shot (a finding is reported once, with the shots it occurs in).
      const domFindings = async () => { const seen = new Map();
        for (const s of evidence.shots ?? [{id: null, start: 0, end: 0}]) {
          await session.seek((s.start + s.end) / 2);
          for (const f of await session.inspectDom(args.width, args.height)) { const k = f.check + ':' + (f.id ?? ''); if (!seen.has(k)) seen.set(k, {...f, shots: []}); seen.get(k).shots.push(s.id); }
        }
        return [...seen.values()]; };
      if(args.isolatedScope){
        const {start,end}=plan.hybridRange,mid=(start+end)/2;
        evidence.checks={...evidence.checks,keyframes:evidence.checks.keyframes.filter(([,t])=>t>=start&&t<=end),
          repeatAt:evidence.checks.repeatAt>=start&&evidence.checks.repeatAt<=end?evidence.checks.repeatAt:mid};
        if(!evidence.checks.keyframes.length)evidence.checks.keyframes=[['prototype-midpoint',mid]];
        if(evidence.composition)evidence.composition=Object.fromEntries(Object.entries(evidence.composition).filter(([id])=>evidence.checks.keyframes.some(([k])=>k===id)));
      }
      const findings = [...validatePaths({project: args.project, timeline}), ...validateTiming(evidence,args.isolatedScope?plan.hybridRange:null),
        ...(session.inspectDom ? await domFindings() : [{check: 'dom', status: 'unsupported', reason: 'backend does not expose inspectDom'}])];
      evidence.validation = {status: findings.some(f => f.status !== 'unsupported') ? 'failed' : findings.length ? 'unsupported' : 'passed', findings};
      if (evidence.validation.status === 'failed') die('Pre-render validation failed: ' + findings.filter(f => f.status !== 'unsupported').map(f => `[${f.check}] ${f.reason}`).join('; '), 'validation');
      // Probe actual bound SVG geometry before capturing hundreds of frames.
      // It is not a paint/occlusion or semantic inspection.
      if(args.isolatedScope&&projectManifest.isolated_development_policy==='isolated-first-v2'&&session.inspect){
        const start=args.window[0],end=Math.max(start,args.window[1]-1/fps),probes=new Map();
        for(const t of [...new Set([start,(start+end)/2,end])]){
          const sample=await session.inspect(t);
          const lost=(sample.findings??[]).find(x=>x.object==='camera-subject-loss');
          if(lost)die('planned foreground lost at '+t.toFixed(3)+'s: '+JSON.stringify(lost.evidence),'prototype-geometry');
          for(const row of sample.boundArtwork??[]){
            const old=probes.get(row.id)??{id:row.id,shown:0,visible:0,maxArea:0,last:row};
            old.shown+=Number(row.shown);old.visible+=Number(row.visibleArea>0);old.maxArea=Math.max(old.maxArea,row.visibleArea);old.last=row;probes.set(row.id,old);
            if(row.shown&&row.viewBox&&row.artBounds){
              const [x,y,w,h]=row.viewBox,[a,b,c,d]=row.artBounds;
              if(a+c<x-.5||a>x+w+.5||b+d<y-.5||b>y+h+.5)
                die('bound artwork '+row.id+' entirely outside its SVG viewBox; actual art '+JSON.stringify(row.artBounds)+' vs viewBox '+JSON.stringify(row.viewBox)+'. Use factory-local coordinates.','prototype-artwork-bounds');
            }
          }
        }
        evidence.boundArtworkProbe={scope:'three native geometry samples; not pixel visibility or semantics',subjects:[...probes.values()]};
        for(const r of probes.values())if(r.shown===3&&r.visible===0)
          die('bound artwork '+r.id+' is outside the visible scene at all probe samples. Check absolute world pose, scene units, camera and viewBox; use ctx.motion.worldEntity(piece, options).','prototype-artwork-bounds');
      }
      if (args['validate-only']) { await writeFile(join(args.out, 'validation.json'), JSON.stringify({...evidence.validation,...(evidence.boundArtworkProbe?{boundArtworkProbe:evidence.boundArtworkProbe}:{})}, null, 2) + '\n'); return evidence; }
      const seconds = evidence.duration, seek = async t => {
        let state;
        for (let j=0;j<(args['capture-seeks'] ?? 1);j++) {
          metrics.seekCalls++;state=await timed('seekSeconds',()=>session.seek(t));
          if (state.outside.length && args['capture-seeks'] === 3) throw new Error('Experimental capture seek bounds: '+state.outside.join(', '));
        }
        return state;
      };
      const shot = (format = 'png') => {metrics.captureCalls++;return timed('captureSeconds',()=>session.capture({format, quality: args.quality, scale}));};
      evidence.cueChecks = [];
      for (const c of evidence.cues) {
        const before = (await seek(c.at - .02)).opacity[c.id] ?? 0;
        const after = (await seek(c.at + .6)).opacity[c.id] ?? 0;
        const phraseStart = c.phrase ? evidence.phrases[c.phrase - 1].start : null; // speech cues from a plan carry no phrase index
        evidence.cueChecks.push({...c, phraseStart, before, after});
        if (before > .01 || after < .5 || (phraseStart !== null && c.at < phraseStart)) throw new Error('Cue check failed: ' + JSON.stringify(evidence.cueChecks.at(-1)));
      }
      const keyDir = join(args.out, 'keyframes');
      await mkdir(keyDir, {recursive: true});
      const declarations = evidence.composition;
      if (declarations !== undefined && (!declarations || typeof declarations !== 'object' || Array.isArray(declarations) ||
        Object.keys(declarations).some(name => !evidence.checks.keyframes.some(([key]) => key === name)))) {
        throw new Error('Composition declarations must be keyed by existing keyframe names');
      }
      const selection = args['key-names'];
      const keyframes = evidence.checks.keyframes;
      if (selection) {
        for (const name of selection) if (keyframes.filter(([key]) => key === name).length !== 1) die('Unknown or ambiguous declared keyframe: '+name);
        evidence.diagnostic = {scope:'selected-keyframes', status:'captured-not-reviewed', selected:selection, declared:keyframes.length,
          limitation:'Partial visual inspection only; no whole-film acceptance, full preflight or delivery evidence.'};
      }
      // Retain only the first keyframe at repeatAt, matching the existing find() selection.
      let repeatPng;
      for (const [name, t] of keyframes) {
        if (selection && !selection.includes(name)) continue;
        await checkResources('before-keyframe');
        const state = await seek(t);
        let composition = {status: 'not-declared', findings: []};
        if (declarations && Object.hasOwn(declarations, name)) {
          composition = session.inspectComposition ? await session.inspectComposition(declarations[name]) :
            {status: 'unsupported', findings: [{status: 'unsupported', check: 'composition', reason: 'Backend does not expose browser inspection'}]};
          if (composition.status === 'failed') {
            await writeFile(join(keyDir, `composition-failure-${name}.json`), JSON.stringify({name,t,...composition}, null, 2) + '\n');
            throw new Error(`Composition at ${name} (${t}): ${composition.findings.filter(f => f.status === 'failed').map(f => f.reason).join(', ')}`);
          }
        }
        if (state.outside.length) throw new Error(`Bounds at ${t}: ${state.outside.join(', ')}`);
        const png = await shot();
        if (t === evidence.checks.repeatAt && repeatPng === undefined) repeatPng = png;
        await writeFile(join(keyDir, `key-${evidence.keyframes.length + 1}-${name}.png`), png);
        evidence.keyframes.push({name, t, shot: state.shot, captionId: state.captionId, transition: state.transition, labels: state.labels, composition, sha256: hash(png)});
      }
      const at = evidence.checks.repeatAt;
      const known = evidence.keyframes.find(k => k.t === at);
      let first, firstPng;
      if (known) { first = known; firstPng = repeatPng; await seek(seconds); }
      else { first = await seek(at); firstPng = await shot(); await seek(seconds); await seek(0); }
      const again = await seek(at);let againPng = await shot();
      evidence.repeatability = {seconds: at, sameFrame: hash(firstPng) === hash(againPng), sameLabels: JSON.stringify(first.labels) === JSON.stringify(again.labels)};
      if (!evidence.repeatability.sameLabels) throw new Error('Seek repeatability failed');
      if (!evidence.repeatability.sameFrame) {
        const a = join(keyDir, 'repeat-a.png'), b = join(keyDir, 'repeat-b.png');
        await writeFile(a, firstPng); await writeFile(b, againPng);
        const ssim = spawnSync('ffmpeg', ['-hide_banner', '-i', a, '-i', b, '-lavfi', 'ssim', '-f', 'null', '-'], {encoding: 'utf8', windowsHide: true}).stderr;
        evidence.repeatability.ssim = Number(ssim.match(/All:([\d.]+)/)?.[1]);
        if (!(evidence.repeatability.ssim > .999)) throw new Error('Seek repeatability SSIM too low: ' + evidence.repeatability.ssim);
        await rm(a); await rm(b);
      }
      repeatPng=firstPng=againPng=null;
      if (args['keys-only']) {
        evidence.renderWallSeconds = (performance.now() - elapsed) / 1000;
        await writeFile(join(args.out, selection ? 'selected-keys-evidence.json' : 'keys-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
        return evidence;
      }
      const total = Math.ceil(seconds * fps);
      evidence.frames = total;
      if(paired&&((await session.describe?.())?.presentation!=='full-bleed'||typeof session.captureClean!=='function'))die('paired clean capture requires supported native full-bleed overlay; use separate clean preview','paired-clean-unsupported');
      const configHash = hash(JSON.stringify({inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, v.sha256])), settings, browser: evidence.browser, total,...(paired?{pairedClean:'same-frame-overlay-v1'}:{})}));
      const localScope=args['local-reuse']&&typeof session.visualState==='function'?localGroupScope({inputs,settings,browser:evidence.browser,plan,
        groups:evidence.hybridGroups,topicPaths:backend.localTopicPaths,
        execution:{timeline:installData.timeline,narrationData:installData.narrationData??null,captions:installData.captions??null,
          presentation:installData.presentation??null,claims:production.visualClaimContext??null},
        platform:process.platform+':'+process.arch,project:args.project}):null;
      const checkpointManifest = {version: 1, configHash, created: new Date().toISOString(), frames: total, settings, browser: evidence.browser, inputs,...(localScope?{localReuse:localScope}:{})};
      if(args['local-reuse']){metrics.localStateChecks=0;metrics.localStateSeconds=0;}
      const visualStateHash=async()=>{
        metrics.localStateChecks++;
        const v=await timed('localStateSeconds',()=>session.visualState());
        return typeof v==='string'?hash(v):null;
      };
      const localCheck=localScope?{
        verify:async(i,e)=>{
          const s=await seek(i/fps);
          if(s.outside.length)throw Error('Frame '+i+' bounds: '+s.outside.join(', '));
          return s.shot===e.shot&&s.captionId===e.caption&&s.transition===e.transition&&await visualStateHash()===e.visualStateSha256;
        },
        probe:async(i,e,bytes)=>{
          if(!await localCheck.verify(i,e))return false;
          return hash(await shot('jpeg'))===hash(bytes)&&await visualStateHash()===e.visualStateSha256;
        }
      }:null;
      const range = args.window ? [Math.round(args.window[0] * fps), Math.min(total, Math.ceil(args.window[1] * fps - 1e-6))] : [0, total];
      if (range[1] <= range[0]) die(`--window ${args.window.join(':')} has no frames inside 0–${seconds} s`);
      if (args.window) evidence.window = {seconds: args.window, frames: range, start: range[0] / fps, duration: (range[1] - range[0]) / fps};
      const checkpoint = await openCheckpoint(framesDir, checkpointManifest, total, range, Boolean(args['refresh-window']));
      evidence.checkpoint = {...checkpoint.stats, configHash, rendered: 0,...(args['local-reuse']?{localReuse:{scope:localScope?'isolated-group-current-state-v1':'unavailable',eligibleGroups:localScope?.groups.filter(g=>g.eligible).length??0}}:{})};
      // No sample capture for the estimate: an extra capture changes raster history (P013.1 regression lesson).
      const estimate = checkpoint.averageBytes ?? args.output[0] * args.output[1] * .5;
      const batch = args['batch-frames'];
      if(paired){
        cleanManifest={...checkpointManifest,configHash:hash(JSON.stringify({configHash,kind:'same-frame-overlay-v1'}))};
        cleanCheckpoint=await openCheckpoint(cleanFrames,cleanManifest,total,range);
      }
      // A batch is a cap on absolute positions handled, whether copied or
      // newly captured, across the primary and optional clean checkpoints.
      const selected=capturePositions(checkpoint.todo,paired?cleanCheckpoint.todo:null,batch);
      const selectedSet=new Set(selected);
      // Reuse a current ordinary prototype's frames when they are still present.
      // Never relax configHash, browser, scale, JPEG or paired-clean identity.
      // Missing diagnostic frames are harmless; the pinned MP4 is still reviewed.
      let reuseFrom=args['reuse-from'],autoReuse=false;
      if(!reuseFrom&&prototype&&args.scale<1&&!paired){
        const candidate=dirname(resolve(args.project,prototype.evidence.path));
        const separate=r=>isAbsolute(r)||r==='..'||r.startsWith('..'+(process.platform==='win32'?'\\':'/'));
        if(candidate!==args.out&&separate(relative(candidate,args.out))&&separate(relative(args.out,candidate))&&
           existsSync(join(candidate,'frames','manifest.json'))&&existsSync(join(candidate,'frames','frames.jsonl'))){
          reuseFrom=candidate;autoReuse=true;
        }
      }
      if(reuseFrom&&selected.length){
        const source=await realpath(reuseFrom),project=await realpath(args.project),destination=await realpath(args.out);
        const rel=relative(project,source),back=relative(source,destination),forth=relative(destination,source);
        const outside=r=>isAbsolute(r)||r==='..'||r.startsWith('..'+(process.platform==='win32'?'\\':'/'));
        if(!rel||outside(rel)||!back||!outside(back)||!outside(forth)||source!==reuseFrom)die('reuse source must be a distinct canonical project render directory');
        // Lock the source against cooperative renderers for the entire copy.
        const unlock=await acquireLock(source);
        try{
          const srcFrames=join(source,'frames');
          if(await realpath(srcFrames)!==srcFrames)die('noncanonical reuse frame directory');
          await ensureSpace(args.out,captureStorageEstimate({todo:selected,primary:checkpoint.todo,clean:cleanCheckpoint?.todo??[],estimate}));
          const beforeCopy=()=>checkResources('before-frame');
          evidence.checkpoint.transfer=await importCheckpoint({source:srcFrames,dest:framesDir,manifest:checkpointManifest,checkpoint,total,positions:selected,beforeCopy,local:localCheck});
          if(autoReuse)evidence.checkpoint.transfer.source='current-prototype';
          evidence.checkpoint.reused+=evidence.checkpoint.transfer.imported;
          if(paired){
            const srcClean=join(source,'clean-companion','frames');
            if(existsSync(srcClean)){
              if(await realpath(srcClean)!==srcClean)die('noncanonical clean reuse frame directory');
              evidence.checkpoint.cleanTransfer=await importCheckpoint({source:srcClean,dest:cleanFrames,manifest:cleanManifest,checkpoint:cleanCheckpoint,total,positions:selected,beforeCopy});
              cleanCheckpoint.stats.reused+=evidence.checkpoint.cleanTransfer.imported;
            }
          }
        }finally{await unlock();}
      }
      const todo=capturePositions(checkpoint.todo,paired?cleanCheckpoint.todo:null).filter(i=>selectedSet.has(i));
      evidence.checkpoint.freeBytesBefore=await ensureSpace(args.out,captureStorageEstimate({todo,primary:checkpoint.todo,clean:cleanCheckpoint?.todo??[],estimate,
        encodeFrames:batch===undefined&&!args['window-frames-only']?(range[1]-range[0])*(paired?2:1):0}));
      let cleanRendered=0;
      const boundSamples=new Map();
      const log = join(framesDir, 'frames.jsonl');
      for (const i of todo) {
        await checkResources('before-frame');
        if (args['stop-after'] !== undefined && evidence.checkpoint.rendered >= args['stop-after'])
          throw Object.assign(new Error(`Stopped after ${evidence.checkpoint.rendered} new frames (simulated interruption)`), {code: INTERRUPTED});
        if(args.isolatedScope||production.nativeSubjectCapture){
          if(!session.inspect)die('native diagnostic requires native geometry inspection');
          const checked=await session.inspect(i/fps),shotId=args.isolatedScope?.shot??production.nativeSubjectCapture.shot;
          if(checked.shot!==shotId||checked.findings?.length)die('native diagnostic geometry at frame '+i+': '+JSON.stringify(checked.findings??[]),'prototype-geometry');
          for(const row of checked.boundArtwork??[]){
            const old=boundSamples.get(row.id)??{id:row.id,shown:0,visible:0,maxArea:0,last:row};
            old.shown+=Number(row.shown);old.visible+=Number(row.visibleArea>0);old.maxArea=Math.max(old.maxArea,row.visibleArea);old.last=row;boundSamples.set(row.id,old);
            if(projectManifest.isolated_development_policy==='isolated-first-v2'&&row.shown&&row.viewBox&&row.artBounds){
              const [x,y,w,h]=row.viewBox,[a,b,c,d]=row.artBounds;
              if(a+c<x-.5||a>x+w+.5||b+d<y-.5||b>y+h+.5)
                die('bound artwork '+row.id+' entirely outside its declared SVG viewBox at frame '+i+'; actual art '+JSON.stringify(row.artBounds)+' vs viewBox '+JSON.stringify(row.viewBox)+'. Use local factory coordinates; do not change the planned subject.','prototype-artwork-bounds');
            }
          }
        }
        const state = await seek(i / fps);
        if (state.outside.length) throw new Error(`Frame ${i} bounds: ${state.outside.join(', ')}`);
        let jpeg=null;
        if(!checkpoint.valid.has(i)){
          const beforeState=localScope?await visualStateHash():null;
          jpeg=await shot('jpeg');
          const file=join(framesDir,frameName(i));
          await timed('frameWriteSeconds',async()=>{await writeFile(file+'.tmp',jpeg);await rename(file+'.tmp',file);});
          const visualStateSha256=beforeState&&await visualStateHash()===beforeState?beforeState:null;
          const entry={i,sha256:hash(jpeg),bytes:jpeg.length,shot:state.shot,caption:state.captionId,transition:state.transition,...(visualStateSha256?{visualStateSha256}:{})};
          await appendFile(log,JSON.stringify(entry)+'\n');checkpoint.valid.set(i,entry);evidence.checkpoint.rendered++;
        }
        if(paired&&!cleanCheckpoint.valid.has(i)){
          const original=jpeg??await readFile(join(framesDir,frameName(i)));
          metrics.cleanCaptureCalls++;const clean=await timed('cleanCaptureSeconds',()=>session.captureClean({format:'jpeg',quality:args.quality,scale},original));
          const file=join(cleanFrames,frameName(i));
          await timed('frameWriteSeconds',async()=>{await writeFile(file+'.tmp',clean);await rename(file+'.tmp',file);});
          const entry={i,sha256:hash(clean),bytes:clean.length,shot:state.shot,caption:null,transition:state.transition};
          await appendFile(join(cleanFrames,'frames.jsonl'),JSON.stringify(entry)+'\n');cleanCheckpoint.valid.set(i,entry);cleanRendered++;
        }
      }
      if(boundSamples.size){
        evidence.boundArtworkSamples={scope:'native SVG geometry on newly captured frames, not occlusion or actual subject recognition',subjects:[...boundSamples.values()]};
        if(projectManifest.isolated_development_policy==='isolated-first-v2'&&todo.length===range[1]-range[0])
          for(const r of boundSamples.values())if(r.shown>0&&r.visible===0)
            die('bound artwork '+r.id+' never intersects the visible scene during capture. Correct world coordinates or camera.','prototype-artwork-bounds');
      }
      await checkResources('after-frames');
      if (batch !== undefined) {
        const remaining=paired?capturePositions(checkpoint.todo.filter(i=>!checkpoint.valid.has(i)),cleanCheckpoint.todo.filter(i=>!cleanCheckpoint.valid.has(i))).length:checkpoint.todo.length-evidence.checkpoint.rendered;
        evidence.batch = {schema: 'video-creator.render-batch', version: 1, status: remaining ? 'partial' : 'frames-ready',
          limit: batch, totalFrames: total, verifiedFrames: total - remaining, remainingFrames: remaining,
          configHash, rendered: evidence.checkpoint.rendered, reused: evidence.checkpoint.reused,
          positionsHandled:selected.length, imported:evidence.checkpoint.transfer?.imported??0,
          ...(evidence.checkpoint.transfer?{transfer:evidence.checkpoint.transfer}:{}),
          ...(paired?{pairedClean:{rendered:cleanRendered,reused:cleanCheckpoint.stats.reused,remaining:total-cleanCheckpoint.valid.size},positionsCaptured:todo.length}:{}),
          renderWallSeconds: (performance.now() - elapsed) / 1000, ...(guard ? {resources: guard.summary} : {})};
        // This is progress, never media or stage-completion evidence.
        return evidence;
      }
      const entries = [...checkpoint.valid.values()];
      evidence.shotsSeen = [...new Set(entries.map(e => e.shot))];
      evidence.captionsSeen = [...new Set(entries.map(e => e.caption).filter(Boolean))];
      evidence.transitionsSeen = [...new Set(entries.map(e => e.transition).filter(Boolean))];
    } finally { await session.close(); }

    if(args['window-frames-only']){
      const range=evidence.window.frames;
      const current=JSON.parse(await readFile(join(framesDir,'manifest.json'),'utf8'));
      if(current.configHash!==evidence.checkpoint.configHash)throw Error('checkpoint configuration changed');
      const checked=await openCheckpoint(framesDir,current,evidence.frames,range);
      if(checked.todo.length)throw Error('diagnostic window incomplete or corrupt');
      evidence.windowCapture={schema:'video-creator.window-capture',version:1,status:'frames-ready',range,verifiedFrames:range[1]-range[0],configHash:current.configHash,rendered:evidence.checkpoint.rendered,reused:evidence.checkpoint.reused,limitation:'Diagnostic frame checkpoint only; no encoded video or whole-sequence review.'};
      return evidence;
    }
    // Encode only from a complete, verified frame set.
    await checkResources('before-encode');
    const [from, to] = evidence.window?.frames ?? [0, evidence.frames], count = to - from;
    const recheck = await openCheckpoint(framesDir, JSON.parse(await readFile(join(framesDir, 'manifest.json'), 'utf8')), evidence.frames, [from, to]);
    if (recheck.todo.length) throw new Error(`Frames incomplete or corrupt before encoding: ${recheck.todo.slice(0, 10).join(', ')}`);
    const file = join(args.out, args.name), partial = file.replace(/\.mp4$/, '.partial.mp4');
    const run = (cmd, list) => {
      const result = spawnSync(cmd, list, {encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 2 ** 20});
      if (result.status !== 0) throw new Error(cmd + ' failed: ' + result.stderr.slice(-2000));
      return result.stdout + result.stderr;
    };
    await checkResources('before-ffmpeg');
    // Bound both output streams by the same verified frame clock. A video-only
    // -frames:v limit can terminate the whole transcode before delayed video
    // packets and audio have drained (notably FFmpeg 4.4). Do not use -shortest
    // here: padded narration is explicitly bounded by the intended duration.
    const cut = evidence.window ? ['-ss', String(from / fps)] : [], length = ['-t', String(count / fps)];
    const encodeStart=performance.now();
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(fps), '-start_number', String(from),
      '-i', join(framesDir, '%06d.jpg'), ...cut, '-i', audioFile, '-map', '0:v', '-map', '1:a',
      '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-c:v', 'libx264', ...encodeThreads, '-preset', 'medium', '-crf', String(args.crf),
      '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(fps),
      '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-af', 'apad', ...length, '-movflags', '+faststart', partial]);
    metrics.encodeSeconds+=(performance.now()-encodeStart)/1000;
    await checkResources('after-encode');
    await rename(partial, file);
    const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-count_frames', '-show_entries',
      'stream=codec_type,codec_name,profile,width,height,pix_fmt,r_frame_rate,nb_read_frames,sample_rate,channels,start_time,duration:format=duration',
      '-of', 'json', file]));
    await checkResources('before-decode');
    const decode = run('ffmpeg', ['-hide_banner', '-v', 'error', '-i', file, '-f', 'null', '-']).trim();
    const onset = source => Number(run('ffmpeg', ['-hide_banner', '-i', source, '-af', 'silencedetect=noise=-40dB:d=0.2', '-f', 'null', '-'])
      .match(/silence_end: ([\d.]+)/)?.[1]);
    const [video, sound] = ['video', 'audio'].map(type => probe.streams.find(s => s.codec_type === type));
    evidence.media = {video, audio: sound, container: probe.format, decodeErrors: decode || null,
      speechOnset: {sourceWav: onset(audioFile), mp4: onset(file)}, bytes: (await stat(file)).size, sha256: await hashFile(file)};
    evidence.media.speechOnset.offsetSeconds = evidence.media.speechOnset.mp4 - evidence.media.speechOnset.sourceWav;
    evidence.renderWallSeconds = (performance.now() - elapsed) / 1000;
    const failures = [];
    if (video?.codec_name !== 'h264' || sound?.codec_name !== 'aac') failures.push('codecs');
    if (video?.pix_fmt !== 'yuv420p') failures.push('pixel format');
    if (video?.width !== args.output[0] || video?.height !== args.output[1]) failures.push('dimensions');
    if (video?.r_frame_rate !== `${fps}/1` || Number(video?.nb_read_frames) !== count) failures.push('frames');
    if (Math.abs(Number(video?.duration) - Number(sound?.duration)) > 1 / fps + .03) failures.push('stream duration');
    if (decode) failures.push('decode');
    if (!evidence.window && !(Math.abs(evidence.media.speechOnset.offsetSeconds) <= .03)) failures.push('audio onset');   // a window may start mid-speech
    const expectedTransitions = new Set(evidence.shots.filter(s => s.transition).map(s => s.transition.type));
    if (!evidence.window && (evidence.shotsSeen.length !== evidence.shots.length || evidence.captionsSeen.length !== evidence.captions.length ||
      evidence.transitionsSeen.length !== expectedTransitions.size)) failures.push('coverage');   // a window covers part of the story
    evidence.failures = failures;
    if(paired&&!failures.length){
      await checkResources('before-clean-encode');
      const checked=await openCheckpoint(cleanFrames,cleanManifest,evidence.frames,[0,evidence.frames]);
      if(checked.todo.length)throw Error('paired clean frames incomplete or corrupt');
      const companion=join(cleanDir,'sequence.mp4'),tmp=join(cleanDir,'sequence.partial.mp4');
      const cleanEncodeStart=performance.now();
      run('ffmpeg',['-v','error','-y','-framerate',String(fps),'-i',join(cleanFrames,'%06d.jpg'),'-map','0:v:0','-an','-sn','-dn','-frames:v',String(count),'-vf','scale=in_range=pc:out_range=tv,format=yuv420p','-c:v','libx264',...encodeThreads,'-preset','veryfast','-crf',String(args.crf),'-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-r',String(fps),'-movflags','+faststart',tmp]);
      metrics.encodeSeconds+=(performance.now()-cleanEncodeStart)/1000;
      const cp=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_streams','-of','json',tmp]));
      const v=cp.streams[0];
      if(cp.streams.length!==1||v?.codec_name!=='h264'||v.pix_fmt!=='yuv420p'||v.width!==args.output[0]||v.height!==args.output[1]||Number(v.nb_read_frames)!==count||v.r_frame_rate!==fps+'/1')throw Error('paired clean media checks failed');
      if(run('ffmpeg',['-v','error','-xerror','-i',tmp,'-f','null','-']).trim())throw Error('paired clean decode failed');
      await rename(tmp,companion);
      const doc={schema:'video-creator.clean-preview',version:1,method:'same-frame-overlay-v1',sourceVideoSha256:evidence.media.sha256,sourceConfigHash:evidence.checkpoint.configHash,frames:count,duration:evidence.duration,media:{sha256:await hashFile(companion),video:v,audio:null},failures:[]};
      const ef=join(cleanDir,'sequence-evidence.json');
      await writeFile(ef,JSON.stringify(doc,null,2)+'\n');
      const rel=p=>relative(args.project,p).split('\\').join('/');
      evidence.cleanCapture={method:doc.method,evidence:rel(ef),evidenceSha256:await hashFile(ef),video:rel(companion),videoSha256:doc.media.sha256,frames:count,reused:cleanCheckpoint.stats.reused,rendered:count-cleanCheckpoint.stats.reused};
      await checkResources('after-clean-encode');
      evidence.renderWallSeconds=(performance.now()-elapsed)/1000;
    }
    const evidenceFile=join(args.out,basename(args.name,'.mp4')+'-evidence.json');
    await writeFile(evidenceFile,JSON.stringify(evidence,null,2)+'\n');
    if(failures.length)throw new Error('Media checks failed: '+failures.join(', '));
    if(args.isolatedScope||production.nativeSubjectCapture){
      evidence.decodedSamples=inspectPixels(file,{videoFrames:count});
      await writeFile(evidenceFile,JSON.stringify(evidence,null,2)+'\n');
      if(args.isolatedScope&&['isolated-first-v1','isolated-first-v2'].includes(projectManifest.isolated_development_policy)){
        const rel=p=>relative(args.project,p).split('\\').join('/');
        const receipt={schema:'video-creator.isolated-receipt',version:1,status:'captured-not-reviewed',shot:args.isolatedScope.shot,style:backend.name,evidence:{path:rel(evidenceFile),sha256:await hashFile(evidenceFile)},video:{path:rel(file),sha256:evidence.media.sha256}};
        const target=join(args.project,'visual','isolated-prototype.json');
        await writeFile(target+'.tmp',JSON.stringify(receipt,null,2)+'\n');await rename(target+'.tmp',target);
      }
    }
    if(args['clean-frames']){
      if(await realpath(framesDir)!==join(await realpath(args.out),'frames'))throw Error('noncanonical checkpoint cleanup directory');
      const cleanup={files:0,bytes:0};
      for(const name of await readdir(framesDir)){
        if(!/^(?:\d{6}\.jpg(?:\.tmp)?|manifest\.json(?:\.tmp)?|frames\.jsonl(?:\.tmp)?)$/.test(name))continue;
        const path=join(framesDir,name),info=await lstat(path);
        if(!info.isFile()||info.isSymbolicLink())continue;
        await rm(path);cleanup.files++;cleanup.bytes+=info.size;
      }
      evidence.checkpoint.cleanup=cleanup;
      await writeFile(evidenceFile,JSON.stringify(evidence,null,2)+'\n');
    }
    return evidence;
  } finally { await release(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const evidence = await observeCli('render',process.argv.slice(2),()=>render(process.argv.slice(2)));
    const c = evidence.checkpoint;
    console.log(evidence.windowCapture ? JSON.stringify(evidence.windowCapture) : evidence.batch ? JSON.stringify(evidence.batch) : evidence.validation && !evidence.cueChecks ? `validation ${evidence.validation.status}: ${evidence.validation.findings.length} findings`
      : evidence.media
      ? `${evidence.name}: ${evidence.window ? `${evidence.window.frames[1] - evidence.window.frames[0]} window frames from ${evidence.window.start.toFixed(3)} s` : `${evidence.frames} frames`},${Number(evidence.media.container.duration).toFixed(3)} s; reused ${c.reused}, rendered ${c.rendered}, corrupt ${c.corrupt}, missing ${c.missing}, invalidated ${c.invalidated}; ${evidence.renderWallSeconds.toFixed(1)} s wall`
      : `keyframes only: ${evidence.keyframes.length} keyframes, ${evidence.cueChecks.length} cue checks passed`);
  } catch (error) {
    const frame=String(error.stack??'').split('\n')[1]??'';
    const own=(error instanceof ReferenceError||error instanceof TypeError)&&/[/\\]scripts[/\\]render\.mjs:\d+:\d+/.test(frame);
    const prefix=own?'[skill-runtime] ':error.usage?'Usage error: ':error.code&&typeof error.code==='string'?'['+error.code+'] ':'';
    console.error(prefix+error.message+(own?'\n'+frame.trim():''));
    if(own)console.error('Stop source retries. Preserve the project and report the exact installed skill version and renderer location.');
    process.exit(error.code === INTERRUPTED ? INTERRUPTED : error.code === RESOURCE_PAUSED ? RESOURCE_PAUSED : error.code === 'locked' ? LOCKED : error.usage ? 2 : 1);
  }
}
