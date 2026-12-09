// RC.21 independent review packet CLI.
//
//   node scripts/review-packet.mjs build  --project P --evidence visual/preview/video-evidence.json --video visual/preview/video.mp4
//                                        [--storyboard visual/preview/storyboard/storyboard.json] [--hero visual/hero]
//                                        [--references research/visual-references.json] [--out visual/review-packet]
//   node scripts/review-packet.mjs record --project P --packet visual/review-packet/packet.json --review review.json
//   node scripts/review-packet.mjs status --project P [--packet visual/review-packet/packet.json]
//
// build: the producer assembles evidence for someone else; it contains no verdict.
// record: run by (or on behalf of) the owner or a separate review session that saw only the packet. The producing session
// must not record a review of its own film; if no independent reviewer is available the film stays a review candidate.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildPacket, recordReview, artisticStatus, reviewHandoff, sealFirstPass, repairScope} from './lib/review-packet.mjs';

export async function main(argv) {
  const [cmd, ...rest] = argv, a = {};
  for (let i = 0; i < rest.length; i++) { if (!rest[i].startsWith('--') || i + 1 >= rest.length) throw Object.assign(new Error('bad argument ' + rest[i]), {usage: true}); a[rest[i].slice(2)] = rest[++i]; }
  if (!a.project) throw Object.assign(new Error('--project is required'), {usage: true});
  if (cmd === 'build') { if (!a.evidence || !a.video) throw Object.assign(new Error('build needs --evidence and --video'), {usage: true});
    const {packet, path} = await buildPacket({project: a.project, evidence: a.evidence, video: a.video, storyboard: a.storyboard ?? null, hero: a.hero ?? null, references: a.references ?? null, cleanEvidence:a['clean-evidence']??null,cleanVideo:a['clean-video']??null, out: a.out ?? 'visual/review-packet'});
    return {packet: path, status: packet.status, frames: packet.moments.length, clips: packet.clips.length, heroViews: packet.heroViews.length, references: packet.references.length,
      staticActions: packet.diagnostics?.staticActions ?? null, advisories: packet.diagnostics?.advisories.length ?? null,
      next: 'Initiate authorized independent review as part of autonomous production; no separate owner request is needed. If unavailable, keep candidate and report the actual limitation.', handoff: reviewHandoff(packet, path,{compact:a.compact!=='false'})}; }
  if(cmd==='repair-scope'){
    if(!a.packet||!a['prior-record'])throw Object.assign(new Error('repair-scope needs --packet and --prior-record'),{usage:true});
    const {result}=await repairScope({project:a.project,packetFile:a.packet,priorRecord:a['prior-record']});return result;
  }
  if(cmd==='seal-first-pass'){if(!a.packet||!a.review)throw Object.assign(new Error('seal-first-pass needs --packet and --review'),{usage:true});return sealFirstPass({project:a.project,packetFile:a.packet,firstPassFile:a.review});}
  if (cmd === 'record') { if (!a.packet || !a.review) throw Object.assign(new Error('record needs --packet and --review'), {usage: true});
    const r = await recordReview({project: a.project, packetFile: a.packet, reviewFile: a.review}); const recordSha256=createHash('sha256').update(JSON.stringify(r,null,2)+'\n').digest('hex'); return {status: r.status, reviewer: r.reviewer.kind, recordSha256, recordPath:'visual/review-records/'+recordSha256+'.json', comprehension: r.comprehension, defects: r.defects.length, ...(r.rubric?{rubric:r.rubric,semanticCoverage:r.semanticCoverage}:{})}; }
  if (cmd === 'status') { const sha = a.packet ? createHash('sha256').update(await readFile(resolve(a.project, a.packet))).digest('hex') : null; return artisticStatus(a.project, sha); }
  throw Object.assign(new Error('command must be build, repair-scope, seal-first-pass, record or status'), {usage: true});
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(JSON.stringify(await main(process.argv.slice(2)), null, 2)); }
  catch (e) { console.error((e.usage ? 'Usage error: ' : '') + e.message); process.exit(e.usage ? 2 : 1); }
}
