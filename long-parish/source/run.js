const {simulate}=require('./sim.js');
for(const s of process.argv.slice(2)){const t=Date.now();try{const S=simulate(s);const c={};for(const e of S.EV)c[e.type]=(c[e.type]||0)+1;
console.log(s,S.T.names.map(n=>n.join(' ')).join(' > '),(Date.now()-t)+'ms','people',S.P.length,'ev',S.EV.length,'bld',S.B.length,'lanes',S.LN.length,'bends',S.LN.reduce((a,l)=>a+l.bends.length,0));
console.log(' pop',S.T.pop.filter((_,i)=>i%50==0).join(' '),S.T.pop[1000]);console.log(' ',JSON.stringify(c));}catch(e){console.log(s,e.stack.split('\n').slice(0,5).join('\n'))}}
