// P001.3 bounded fixed-view artwork specimen. Original parts and pose-specific redraws.
 // Not a rig, generic character generator, physics solver or approved asset.
const relaxed={
  "far": "<path d=\"M263 223C281 221 293 238 301 259C310 281 321 310 342 330L367 348L356 366C333 358 311 344 297 325C281 305 270 278 262 253Z\" fill=\"#a86445\"/><path d=\"M356 345Q365 344 373 351L388 361Q392 365 387 368L377 366Q384 373 377 375L363 369Q352 365 351 359Z\" fill=\"#c88b66\"/>",
  "ticket": "<path d=\"M294 348L355 361L350 392L290 378Z\" fill=\"#f9f2df\" stroke=\"#a89b82\" stroke-width=\"1.5\"/><path d=\"M296 354L353 366L352 372L295 360Z\" fill=\"#4c7b7b\"/><path d=\"M296 369L322 375M295 374L312 378\" stroke=\"#9e9b8d\" stroke-width=\"2\"/>",
  "near": "<path d=\"M192 233C173 229 159 244 162 267C164 289 177 314 192 331C203 344 219 349 238 353L292 368L300 345L243 329Q230 325 222 311L210 254C207 241 201 235 192 233Z\" fill=\"#bd784e\"/><path d=\"M176 249Q182 284 199 316Q207 330 228 336M241 338Q263 347 285 350\" stroke=\"#e5aa75\" stroke-width=\"4\" fill=\"none\" stroke-linecap=\"round\"/><path d=\"M290 343L306 348L299 371L283 367Z\" fill=\"#f0d9b0\"/><path d=\"M304 348Q314 348 321 355L334 366Q338 370 332 372L319 365L331 376Q333 381 327 381L312 371Q316 379 310 380L301 372Q294 369 297 357Z\" fill=\"url(#p12-skin)\"/><path d=\"M309 360L319 368M306 367L313 373\" stroke=\"#af7256\" stroke-width=\"1.4\" fill=\"none\" stroke-linecap=\"round\"/>"
};
const alternateHead="<path d=\"M207 191Q225 185 248 180L254 211L270 229L238 250L207 226Z\" fill=\"#b77c59\"/>\n<path d=\"M186 105C186 75 207 57 238 60C270 62 291 83 292 116L289 136Q294 148 304 155Q310 162 299 167L289 169Q293 181 285 194C276 211 257 216 240 210Q210 198 198 170L185 150Z\" fill=\"url(#p12-skin)\"/>\n<path d=\"M190 152C172 150 167 132 169 108Q167 87 180 76Q184 56 204 55Q220 40 240 52Q260 45 275 61Q294 65 297 85Q302 101 292 113Q274 94 255 93Q239 106 216 106Q198 113 195 145Z\" fill=\"#443a32\"/>\n<path d=\"M182 104Q181 79 203 69M205 70Q221 57 240 66M246 66Q268 63 283 85\" fill=\"none\" stroke=\"#7e6650\" stroke-width=\"4\" stroke-linecap=\"round\"/>\n<path d=\"M196 148Q180 140 183 155Q187 171 200 171L205 162Z\" fill=\"#cb926d\"/><path d=\"M189 153Q197 151 199 161\" stroke=\"#9f614c\" stroke-width=\"2\" fill=\"none\"/>\n<path d=\"M256 125Q267 121 278 126M222 130Q232 125 244 128\" fill=\"none\" stroke=\"#574035\" stroke-width=\"3\" stroke-linecap=\"round\"/>\n<path d=\"M258 136Q268 130 278 136Q268 142 258 136Z M225 139Q234 133 243 139Q234 144 225 139Z\" fill=\"#f8e8cd\"/><ellipse cx=\"270\" cy=\"136\" rx=\"3.6\" ry=\"4.2\" fill=\"#3c3530\"/><ellipse cx=\"235\" cy=\"139\" rx=\"3.7\" ry=\"4.2\" fill=\"#3c3530\"/>\n<path d=\"M218 130Q232 127 248 132L247 145Q232 151 222 144Z M254 129Q269 125 284 130L282 143Q270 150 257 143Z M247 134L254 133M218 132L201 144\" fill=\"none\" stroke=\"#3b4544\" stroke-width=\"2.4\" stroke-linejoin=\"round\"/>\n<path d=\"M280 140Q282 153 291 158L285 162M262 181Q274 183 283 177\" fill=\"none\" stroke=\"#844c42\" stroke-width=\"2.5\" stroke-linecap=\"round\"/>\n<path d=\"M242 191Q260 198 276 190\" fill=\"none\" stroke=\"#bd7d60\" stroke-width=\"2\" stroke-linecap=\"round\"/>";
const palette={
  "#dba36e": "#88a99b",
  "#ad633f": "#3c7367",
  "#a86445": "#436f64",
  "#bd784e": "#57887a",
  "#e5aa75": "#a5c4ab",
  "#8f503a": "#325e54",
  "#f1bd83": "#b7d2b8",
  "#e9ba91": "#b77e57",
  "#b97d5b": "#81533d",
  "#b77c59": "#81533d",
  "#c88b66": "#996749",
  "#cb926d": "#a87350",
  "#443a32": "#292c30",
  "#7e6650": "#55575a",
  "#526d78": "#70657d",
  "#34454f": "#484353",
  "#344953": "#494552"
};
export function createStudy(svg,{identity='original',pose='reading',mode='finished'}={}){
  if(!['original','alternate'].includes(identity)||!['reading','resting'].includes(pose)||!['finished','neutral'].includes(mode))throw Error('Unknown study variant');
  const labels=['One oblique seat study, not a cabin scene. Side profile of support and knee bend remain visible.','seat back and base, far side first','far leg; thigh and calf one shaped contour','near leg with rounded knee, calf taper and folded fabric','neck and head; authored asymmetric three-quarter profile','far sleeve and hand behind ticket','torso volume follows seated lean; collar overlaps the neck','ticket lies in the plane of the fingers, then near hand overlaps','near sleeve: rounded shoulder, shaped elbow and cuff, then fingers','near armrest/support in foreground; lap and shoes remain visible'];
  const opening=svg.match(/^<svg\b[^>]*>([\s\S]*?)<\/svg>\s*$/);
  if(!opening)throw Error('Invalid specimen');
  const body=opening[1],markers=labels.map(label=>'<!-- '+label+' -->');
  const idx=markers.map(m=>body.indexOf(m));
  if(idx.some((v,i)=>v<0||(i>0&&v<=idx[i-1])))throw Error('Unexpected specimen layer structure');
  const pieces=idx.map((v,i)=>body.slice(v+markers[i].length,idx[i+1]??body.length).trim());
  const defs=body.slice(0,idx[0]).trim();
  const names=['environment','seat','far-leg','near-leg','head','far-arm','torso','ticket','near-arm','foreground-armrest'];
  if(identity==='alternate')pieces[4]=alternateHead;
  if(pose==='resting'){pieces[5]=relaxed.far;pieces[7]=relaxed.ticket;pieces[8]=relaxed.near;}
  // Scoped fixed palette substitution. The alternate also has independently authored head artwork.
  const recolor=s=>identity==='alternate'?s.replace(/#[0-9a-fA-F]{6}\b/g,v=>palette[v.toLowerCase()]??v):s;
  const neutral=(s,name)=>mode==='neutral'?s.replace(/fill="([^"]+)"/g,(_,v)=>v==='none'?'fill="none"':'fill="'+(name==='environment'?'#eee9df':name==='seat'||name==='foreground-armrest'?'#9da8aa':name==='ticket'?'#eeeae0':'#6b7477')+'"').replace(/stroke="([^"]+)"/g,(_,v)=>v==='none'?'stroke="none"':'stroke="#444d50"'):s;
  const groups=pieces.map((s,i)=>'<g data-part="'+names[i]+'">'+neutral(recolor(s),names[i])+'</g>');
  return {markup:recolor(defs)+'\n'+groups.join('\n'),parts:names.slice(),identity,pose,mode};
}
