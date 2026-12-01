import assert from 'node:assert/strict';
import {validateGroups,groupAt} from '../styles/adaptive-hybrid/backend.mjs';
const h='a'.repeat(64), g=(style,id)=>({style,shots:[id],topic:'visual/'+id+'.js',sha256:h});
const doc={schema:'video-creator.hybrid',version:1,groups:[g('paper-explainer','one'),g('documentary','two'),g('tech-explainer','three')]};
const plan={style:'adaptive-hybrid',shots:doc.groups.map(g=>({id:g.shots[0],style:g.style}))};
const mutations=[d=>({...d,version:2}),d=>({...d,groups:[]}),d=>({...d,groups:[...d.groups,d.groups[0]]}),d=>({...d,groups:[g('adaptive-hybrid','one')]}),d=>({...d,groups:[{...d.groups[0],sha256:'x'}]}),d=>({...d,groups:[{...d.groups[0],shots:['one','one']}]}),d=>({...d,groups:[g('paper-explainer','one'),g('paper-explainer','two')]}),d=>({...d,groups:[{...d.groups[0],assets:{manifest:'x.json',sha256:h}}]}),d=>({...d,groups:[...d.groups].reverse()}),d=>({...d,groups:d.groups.slice(0,2)}),d=>({...d,groups:[g('flat-science','one'),...d.groups.slice(1)]})];

assert.equal(validateGroups(doc,plan).length,3);
for(const mutate of mutations)assert.throws(()=>validateGroups(mutate(doc),plan),/Adaptive Hybrid/);
const groups=[{start:0},{start:2},{start:4}];
for(const [t,i] of [[0,0],[-.02,0],[1.999,0],[2,1],[4,2],[6,2]])assert.equal(groupAt(groups,t),i);
console.log('Adaptive Hybrid routing: 18/18 cases passed');
