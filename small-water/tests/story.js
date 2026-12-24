// story.js SEED HALFHOUR [minpeak] : what happened, for telling it truthfully
const v8=require('v8'),fs=require('fs'),J=require('../src/sim.js');const d=v8.deserialize(fs.readFileSync(`/tmp/small-water/state/${process.argv[2]}-${process.argv[3]}.bin`)),mp=+(process.argv[4]||30);
const B=g=>J.build(new Float32Array(g)).map(c=>'fLMJSEB'[c.kind]).join('');const K=d.kinds,sh=i=>{while(!K[i].named&&K[i].parent>=0)i=K[i].parent;return K[i]};
const live=new Map();d.C.forEach(c=>{const k=sh(c.k);live.set(k,(live.get(k)||0)+1)});
console.log('hours',(d.S.t/3600).toFixed(2),'living',d.C.length,'births',d.S.births,'deaths',d.S.deaths,'eaten',d.S.eaten,'sick',d.S.sickDeaths,'kinds named',K.filter(k=>k.named).length);
K.filter(k=>k.named&&(k.peak>=mp||live.get(k))).forEach(k=>console.log(`${k.named/60|0}m to ${live.get(k)?'NOW('+live.get(k)+')':(k.end||k.hist[k.hist.length-2])/60|0} ${k.name} < ${k.parent>=0?sh(k.parent).name:''} peak ${k.peak} ${B(k.g)}`));
console.log(d.events.filter(e=>['sick','woke'].includes(e.type)).map(e=>(e.t/60|0)+' '+e.type+' '+K[e.k].name+(e.slept?' '+(e.slept/60|0):'')).join('; '));
const av=(k,i)=>{const c=d.C.filter(c=>sh(c.k)===k);return (c.reduce((a,c)=>a+c.g[i],0)/c.length).toFixed(2)};
for(const [k,n] of live)if(n>4)console.log(k.name,n,'turn[light,algae,crumb,flesh,jaw,warm]',[7,8,9,10,11,12].map(i=>av(k,i)).join(' '),'hue',av(k,0),'kin',av(k,5),'temp',av(k,4),'egg',av(k,1),'sleep',av(k,19),'gen',Math.max(...d.C.filter(c=>sh(c.k)===k).map(c=>c.gen)));
