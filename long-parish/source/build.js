// node build.js [first seed] -> ../long-parish.html
const fs=require('fs'),p='../fonts/';const f=(d,n)=>fs.readFileSync(p+n+".woff2").toString('base64');
const face=(fam,w,st,d,n)=>`@font-face{font-family:"${fam}";font-weight:${w};font-style:${st};font-display:swap;src:url(data:font/woff2;base64,${f(d,n)}) format("woff2")}`;
const fonts=[face('Alegreya',400,'normal','alegreya','alegreya-latin-400-normal'),face('Alegreya',400,'italic','alegreya','alegreya-latin-400-italic'),face('Alegreya',700,'normal','alegreya','alegreya-latin-700-normal'),face('Alegreya',800,'normal','alegreya','alegreya-latin-800-normal'),face('Alegreya Sans',500,'normal','alegreya-sans','alegreya-sans-latin-500-normal')].join('\n');
const js=['names','land','sim','say','stories','view','app'].map(n=>`<script>\n${fs.readFileSync(n+'.js','utf8')}</script>`).join('\n').replace('/*SEED*/',process.argv[2]||'wren');
fs.writeFileSync('../long-parish.html',fs.readFileSync('page.html','utf8').replace('/*FONTS*/',()=>fonts).replace('<!--SCRIPTS-->',()=>js));console.log(fs.statSync('../long-parish.html').size);
