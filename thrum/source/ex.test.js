const T=require('./lang.js'),S=require('./examples.js');
for(const s of S){const c=T.weave(s.code);console.log(s.name.padEnd(14),JSON.stringify(c.report),c.notes.map(n=>n.text).join('|'));
for(const [a,b] of s.tries){if(s.code.split(a).length!==2)console.log('  TRY not unique',a);const d=T.weave(s.code.replace(a,b));if(d.notes.length||d.report.warpFloat===Infinity&&s.name!='Carry')console.log('  ',b,JSON.stringify(d.report),d.notes.map(n=>n.text))}}
