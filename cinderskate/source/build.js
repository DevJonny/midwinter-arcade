const fs=require('fs'),r=f=>fs.readFileSync(__dirname+'/'+f,'utf8'),b=f=>fs.readFileSync(__dirname+'/fonts/'+f).toString('base64');
const fonts=[['Grenze',500,'grenze-latin-500-normal.woff2'],['Grenze Gotisch',700,'grenze-gotisch-latin-700-normal.woff2']].map(([n,w,f])=>`@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${b(f)}) format("woff2")}`).join('\n');
fs.writeFileSync(__dirname+'/../cinderskate.html',r('shell.html').replace('/*FONTS*/',()=>fonts).replace('/*SCRIPTS*/',()=>['sim.js','pilot.js','lake.js','sound.js','game.js'].map(r).join('\n')));
