// P001.2 diagnostic only. Embed the bundled original SVG in a standalone Paper topic.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const target=process.argv[2];
if(!target || process.argv.length!==3) throw new Error('Usage: node build-p001-2-topic.mjs <new-project-local-topic.js>');
const svg=readFileSync(fileURLToPath(new URL('./p001-2-character-study.svg',import.meta.url)),'utf8');
const match=svg.match(/^<svg\b[^>]*>([\s\S]*)<\/svg>\s*$/);
if(!match || !svg.includes('viewBox="0 0 600 640"'))throw new Error('Unexpected specimen SVG');
const body=JSON.stringify(match[1]);
const source=`// P001.2 capability specimen only; not independently authored candidate.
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
console.log('P001.2 diagnostic specimen topic written:',target);
