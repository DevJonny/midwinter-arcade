const J=require('../src/sim.js');const [,,seed='1',mins='30',every='3']=process.argv;
const s=J.create({seed:+seed});s.start();const m0=s.matter();const T=Date.now();
const L='fLMJSEB';
for(let m=0;m<=+mins;m+=+every){const cs=s.C.filter(Boolean);let sum=a=>cs.reduce((x,c)=>x+a(c),0),n=cs.length||1;
const ks=new Map();cs.forEach(c=>{const k=s.shownKind(c.k);ks.set(k,(ks.get(k)||0)+1)});
const ate=[0,1,2,3].map(i=>sum(c=>c.ate[i]));const at=ate.reduce((a,b)=>a+b,0)||1;
let alg=0,wat=0,mo=0;s.algae.forEach(v=>alg+=v);s.water.forEach(v=>wat+=v);s.mm.forEach(v=>mo+=v);
console.log(`${m}m n=${cs.length} cells=${(sum(c=>c.n)/n).toFixed(1)} gen=${(sum(c=>c.gen)/n).toFixed(0)} spd=${(sum(c=>c.moved/Math.max(1,s.S.t-c.t0))/n).toFixed(1)} diet=${ate.map(a=>(100*a/at)|0)} alg=${alg|0} wat=${wat|0} mo=${mo|0} M=${(s.matter()-m0).toFixed(2)} eat=${s.S.eaten} sick=${s.S.sickDeaths} tree=${s.tree.size} K=${s.kinds.length} | `+[...ks].sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=>v+':'+J.build(s.kinds[k].g).map(c=>L[c.kind]).join('')).join(' '));
for(let i=0;i<30*60*every;i++)s.step();}
console.log('x realtime',(+mins+ +every)*60/((Date.now()-T)/1000)|0);
