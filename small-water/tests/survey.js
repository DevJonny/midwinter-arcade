// survey.js SEED HOURS [json opts]: does a jar stay interesting? One line every ten minutes of jar time.
const J=require('../src/sim.js'),fs=require('fs');const [,,seed,hours,o]=process.argv;
const s=J.create(Object.assign({seed:+seed},o?JSON.parse(o):{}));s.start();const m0=s.matter(),T=Date.now(),out=[];let pa=[0,0,0,0],prevTop=-1,turn=0,pe=0;
for(let m=10;m<=hours*60;m+=10){for(let i=0;i<18000;i++)s.step();
 const cs=s.C.filter(Boolean),n=cs.length,ks=new Map(),av=f=>+(cs.reduce((a,c)=>a+f(c),0)/(n||1)).toFixed(2);
 cs.forEach(c=>{const k=s.kinds[s.shownKind(c.k)];ks.set(k,(ks.get(k)||0)+1)});
 let h=0;for(const v of ks.values())h-=v/n*Math.log(v/n);const top=[...ks].sort((a,b)=>b[1]-a[1]);
 if(top[0]&&top[0][0].first!==prevTop){turn++;prevTop=top[0][0].first}
 const ate=[0,1,2,3].map(i=>cs.reduce((a,c)=>a+c.ate[i],0)),t=ate.reduce((a,b)=>a+b,0)||1;
 const kinds=s.kinds.filter(k=>k.named).length,fr=f=>+(cs.filter(f).length/(n||1)).toFixed(2);
 out.push({m,n,div:+Math.exp(h).toFixed(1),big:top.filter(q=>q[1]>=7).length,cells:av(c=>c.body.length),spd:av(c=>c.moved/Math.max(1,s.S.t-c.t0)),gen:av(c=>c.gen)|0,diet:ate.map(a=>Math.round(100*a/t)),jaw:fr(c=>c.body.some(b=>b.kind==3)),leaf:fr(c=>c.body.some(b=>b.kind==1)),eye:fr(c=>c.body.some(b=>b.kind==5)),shell:fr(c=>c.body.some(b=>b.kind==4)),br:fr(c=>c.body.some((b,i)=>c.body.some((d,j)=>j>i&&d.parent===b.parent&&d.parent>=0))),muscle:fr(c=>c.body.some(b=>b.kind==0)),turn,kinds,mud:s.S.mud.length,sleep:av(c=>c.g[19]),tree:s.tree.size,top:top.slice(0,3).map(q=>q[1]+':'+J.build(new Float32Array(q[0].g)).map(c=>'fLMJSEB'[c.kind]).join(''))});if(!n)break}
fs.mkdirSync('/tmp/small-water/s',{recursive:true});fs.writeFileSync(`/tmp/small-water/s/${seed}.json`,JSON.stringify({err:s.matter()-m0,x:hours*3600/((Date.now()-T)/1000),out}));
