const fs=require('fs'),f=n=>fs.readFileSync(n),b=n=>f(n).toString('base64');
const fonts=[['Fell','normal','fonts/im-fell-dw-pica-latin-400-normal.woff2',400],['Fell','italic','fonts/im-fell-dw-pica-latin-400-italic.woff2',400],['Fell SC','normal','fonts/im-fell-double-pica-sc-latin-400-normal.woff2',400],['Caveat','normal','fonts/caveat-latin-700-normal.woff2','500 700']].map(([n,s,p,w])=>`@font-face{font-family:'${n}';font-style:${s};font-weight:${w};src:url(data:font/woff2;base64,${b(p)}) format('woff2')}`).join('\n');
const parts={'/*FONTS*/':fonts,'/*ENGINE*/':f('engine.js')+'','/*ART*/':f('art.js')+'','/*SEEDS*/':JSON.stringify(JSON.parse(f('seeds.json')))};
let h=f('page.html')+'';for(const k in parts)h=h.replace(k,()=>parts[k]);
fs.writeFileSync('../here-be-liars.html',h);console.log(h.length);
