const E=require('./engine.js'),fs=require('fs');const [,,mode,k,K]=process.argv;
const val=p=>p.echo*3+p.said.flat().filter(s=>s.k==='vec').length*.6-(p.words)*.35-p.cellWork*.5+p.said.reduce((a,l,t)=>a+Math.min(2,l.filter(s=>JSON.stringify(E.meaning(s,p.truth[t],p.pair))!==JSON.stringify({...s,neg:false})).length),0)*.7;
const proof=p=>{const c=E.countSolutions(p);return c.found===1&&c.sols[0].pos+''===p.at+''&&c.sols[0].line+''===p.truth+''};
function best(sp,base,want,ms){let b=null,n=0;const t=Date.now();for(let s=base;;s++){const p=E.makePuzzle(s,sp);if(p){n++;const v=val(p);if(!b||v>b.v){if(proof(p))b={s,v,p};else{console.error('NOT UNIQUE',s);process.exit(1)}}}if(n>=want||n&&Date.now()-t>ms)break}return b}
const out={};
if(mode==='run'){E.LEVELS.forEach((sp,i)=>{if(i%K!=k)return;const b=best(sp,1000000*(i+1),200,14000);out[i]=[b.s,b.p.score,b.p.echo,b.p.words]})}
else for(let d=0;d<400;d++){if(d%K!=k)continue;const wd=(3+d)%7;const b=best(E.WEEK[wd],50000000+d*5000,wd>4?5:9,600);out[d]=[b.s,b.p.score,b.p.echo,b.p.words]}
fs.writeFileSync(`bake-${mode}-${k}.json`,JSON.stringify(out));
