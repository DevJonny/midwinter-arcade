const J=require('../src/sim.js');
for(const st of[0,.3,.7,1])for(const force of[-1.3,1.3]){const s=J.create({seed:5,calm:1,noSick:1});s.fill(1500);const g=J.founder();g[J.EGG]=99;g[J.GLOB+J.PF+J.pREP]=4;for(let p=0;p<6;p++){g[J.GLOB+p*J.PF+J.pSTEER]=st;g[J.GLOB+p*J.PF+J.pAMP]=.5}g[J.BEAT]=9;g[J.BASE]=1;
g[J.TURN]=force>0?2:-2;const c=s.spawn(g,300,400,14,null,0);const o=c.s*J.MAXK;let last=0,tot=0,d=0;
Object.defineProperty(c,'turn',{get:()=>force,set(){}});
for(let i=0;i<30*30;i++){const px=s.x[o],py=s.y[o];s.step();const a=Math.atan2(s.y[o]-s.y[o+1],s.x[o]-s.x[o+1]);let e=a-last;while(e>Math.PI)e-=6.283;while(e<-Math.PI)e+=6.283;if(i>300)tot+=e;last=a;d+=Math.hypot(s.x[o]-px,s.y[o]-py)}
console.log('steer',st,'turn',force,'rad/s',(tot/20).toFixed(2),'head speed',(d/30).toFixed(1),'net',Math.hypot(s.x[o]-300,s.y[o]-400).toFixed(0),'n',c.n)}
