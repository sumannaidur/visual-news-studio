// RC.20 pixel-grounded review audit CLI (Node + FFmpeg only).
//
// node scripts/preview-frame-audit.mjs <preview.mp4> --storyboard <dir>/storyboard.json --out <audit.json>
//
// Run after scripts/preview-storyboard.py and BEFORE writing review observations. Every
// finding must be repaired (then re-render, re-capture, re-audit) or resolved in the
// preview review's frameAudit.resolutions. Static action findings cannot be resolved by
// a note: a declared action that does not visibly change must be repaired.
// The full-scale render re-derives this audit from the same preview and rejects a
// pinned audit that differs.
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {auditPreviewFrames} from './lib/frame-audit.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
export async function main(argv){
 const args={};const rest=[];
 for(let i=0;i<argv.length;i++){if(argv[i].startsWith('--'))args[argv[i].slice(2)]=argv[++i];else rest.push(argv[i]);}
 if(rest.length!==1||!args.storyboard||!args.out)throw Object.assign(new Error('usage: preview-frame-audit.mjs <preview.mp4> --storyboard <storyboard.json> --out <audit.json>'),{usage:true});
 const video=resolve(rest[0]),out=resolve(args.out);
 if(out===video||out===resolve(args.storyboard))throw new Error('output must not overwrite inputs');
 const raw=await readFile(args.storyboard),board=JSON.parse(raw.toString('utf8'));
 const report=await auditPreviewFrames({video,videoSha256:sha(await readFile(video)),board,boardSha256:sha(raw)});
 await mkdir(dirname(out),{recursive:true});
 await writeFile(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const r=await main(process.argv.slice(2));
  const staticActions=r.actions.filter(a=>a.static).length,staticWindows=r.windows.filter(w=>w.static).length;
  console.log(`frame audit: ${r.windows.length} windows, ${r.actions.length} action beats; ${r.findings.length} finding(s) to resolve, `+
   `${staticActions} unchanged action beat(s) (must be repaired), ${staticWindows} unchanged window(s), sparse share ${r.sparseShare}. Advisory measurement, not an artistic verdict.`);
  for(const f of r.findings)console.log(`  ${f.id} ${f.kind} `+(f.kind==='blank-frame'?`frame ${f.frame} (${f.seconds}s)`:`${f.start.toFixed(2)}-${f.end.toFixed(2)}s empty ${f.emptyFraction}`));
  for(const a of r.actions.filter(a=>a.static))console.log(`  UNCHANGED action beat ${a.beat} (${a.start.toFixed(2)}-${a.end.toFixed(2)}s)`);
  process.exit(0);
 }catch(e){console.error((e.usage?'Usage error: ':'')+e.message);process.exit(e.usage?2:1);}
}
