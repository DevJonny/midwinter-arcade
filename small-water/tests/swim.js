const J=require('../src/sim.js');
function net(o){const s=J.create({seed:5,calm:1,noSick:1});s.fill(1500);const g=J.founder();g[J.EGG]=99;g[J.GLOB+J.PF+J.pREP]=o.n;for(let p=0;p<6;p++){const q=g.subarray(J.GLOB+p*J.PF);q[J.pAMP]=o.a;q[J.pPHASE]=o.p;q[J.pLEN]=o.l||11;if(o.steer)q[J.pSTEER]=o.steer}g[J.BEAT]=o.b;g[J.BASE]=1;
const c=s.spawn(g,300,380,14,null,0),i0=c.s*J.MAXK;for(let i=0;i<120;i++)s.step();let m=0;const x0=s.x[i0],y0=s.y[i0];for(let i=0;i<30*6;i++)s.step();return Math.hypot(s.x[i0]-x0,s.y[i0]-y0)/6}
module.exports=net;
if(require.main===module)for(const n of[3,5])for(const b of[6,9,12])console.log('tail',n,'beat',b,[.3,.6,1].map(a=>'amp'+a+': '+[-1.2,-.6,0,.6,1.2,1.8].map(p=>net({n,b,a,p}).toFixed(0)).join(' ')).join(' | '));
