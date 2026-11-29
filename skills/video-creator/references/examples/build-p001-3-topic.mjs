// P001.3 diagnostic only. Render one modular specimen variant.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createStudy } from './p001-3-modular-study.mjs';
const [target,identity='original',pose='reading',mode='finished']=process.argv.slice(2);
if(!target || process.argv.length>6) throw new Error('Usage: node build-p001-3-topic.mjs <new-topic.js> [original|alternate] [reading|resting] [finished|neutral]');
const svg=readFileSync(fileURLToPath(new URL('./p001-2-character-study.svg',import.meta.url)),'utf8');
const match=svg.match(/^<svg\b[^>]*>([\s\S]*)<\/svg>\s*$/);
if(!match || !svg.includes('viewBox="0 0 600 640"'))throw new Error('Unexpected specimen SVG');
const study=createStudy(svg,{identity,pose,mode});
const body=JSON.stringify(study.markup);
const hash=s=>createHash('sha256').update(s).digest('hex');
const sourceIdentity=JSON.stringify({identity,pose,mode,svgSha256:hash(svg),moduleSha256:hash(readFileSync(new URL('./p001-3-modular-study.mjs',import.meta.url))),adapterSha256:hash(readFileSync(new URL(import.meta.url)))});
const source=`// P001.3 capability specimen only; not independently authored candidate.
// Source identity: ${sourceIdentity}
(() => {
  const {sym}=globalThis.paperShotArt;
  const K=globalThis.paperKit;
  globalThis.paperTopic={
    stageLayout:'final',
    shots:[{id:'subject-study',scene:'sc-study',start:0,accent:'#427361'}],
    css:K.css+' .piece-art { filter: none; }',
    symbols(ctx) {
      const W=1000, H=Math.round(W/ctx.stage.ratio);
      const scale=Math.min(W*.92/600,H*.90/640);
      const x=(W-600*scale)/2, y=(H-640*scale)/2;
      const art='<rect width="'+W+'" height="'+H+'" fill="#f2e7d4"/><g transform="translate('+x+' '+y+') scale('+scale+')">'+${body}+'</g>';
      return sym('p12-specimen-plate','0 0 '+W+' '+H,art);
    },
    build(ctx) {
      return {scenes:{'sc-study':{objects:[ctx.plate('p12-specimen','p12-specimen-plate',0)]}},cameras:{},checks:{keyframes:[['study',1.5]]}};
    }
  };
})();
`;
writeFileSync(target,source,{encoding:'utf8',flag:'wx'});
console.log('P001.3 diagnostic specimen topic written:',target);
