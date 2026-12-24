// Looks for contradictions in many histories. node check.js 1 60
const {simulate}=require('./sim.js'),{speaker}=require('./say.js');const [a,b]=process.argv.slice(2).map(Number);let bad={},tot=0,ms=0;const J=[];
for(let s=a;s<=b;s++){const t=Date.now();let S;try{S=simulate(s)}catch(e){console.log('CRASH',s,e.stack.split('\n').slice(0,4).join(' | '));continue}ms+=Date.now()-t;const {P,B,EV,LN,O,T,TR,FM}=S,say=speaker(S);const f=(k,m)=>{(bad[k]=bad[k]||[]).push(s+': '+m)};
 for(const p of P){const end=p.died||p.left||2026;if(p.died&&p.died-p.born>106)f('age',p.id+' '+(p.died-p.born));if(p.died&&p.died<p.born)f('neg',p.id);if(end-p.born>112&&!p.left)f('alive too long',p.id);
  for(const q of [p.mo,p.fa])if(q>=0){const d=p.born-P[q].born;if(d<15)f('young parent',`${p.id} ${d}`);if(q===p.mo&&d>46)f('old mother',d);if(q===p.fa&&d>80)f('old father',d)}
  if(p.mo>=0&&P[p.mo].died&&P[p.mo].died<p.born)f('dead mother',p.id);if(p.fa>=0&&P[p.fa].died&&P[p.fa].died<p.born-1)f('dead father',p.id);if(p.mo>=0&&P[p.mo].sex!=='f')f('male mother',p.id);
  if(p.nf>=0&&P[p.nf].born>p.born)f('named for unborn',p.id);if(p.nf===p.id)f('self name',p.id);
  for(const e of p.ev){const E=EV[e];if(E.y<p.born)f('event before birth',`${p.id} ${E.type} ${say.ev(E)}`);if(p.died&&E.y>p.died&&!['lost','found','named','museum','forgot','rename','town','tale','plant','tunelost','tune','bell','church','truth','death','leave','confess','surname','school','now','paint','clock','witch'].includes(E.type))f('event after death '+E.type,`${p.id} d${p.died} ${E.y} ${say.ev(E)}`)}
  let l=0;for(const [y,h] of p.homes){if(y<l||y>end)f('home time',p.id);l=y;if(B[h].y0>y||B[h].gone&&B[h].gone<y)f('home not standing',`${p.id} ${y} ${h} ${B[h].y0}-${B[h].gone}`)}
  for(const q of p.sp)if(!P[q].sp.includes(p.id))f('one-sided marriage',p.id);
  for(const q of p.sp){let x=[p.mo,p.fa].filter(i=>i>=0),y2=[P[q].mo,P[q].fa].filter(i=>i>=0);if(x.some(i=>y2.includes(i)))f('siblings wed',p.id+' '+q)}}
 for(const e of EV){for(const c of e.c)if(EV[c].y>e.y)f('effect before cause',`${e.type}<-${EV[c].type}`);const x=say.ev(e);if(/undefined|NaN|\{|\?\?|  | null|\?,/.test(x)||!x)f('bad text',e.type+': '+x);if(e.who.some(i=>i==null||!P[i]))f('who',e.type)}
 for(const x of B){let o=0;for(const k of x.occ){if(k.y0<x.y0||x.gone&&k.y0>x.gone)f('occ',x.id);if(k.y1&&k.y1<k.y0)f('occ neg',x.id);if(k.y0<o)f('two households',x.id);o=k.y1||9999}}
 for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const p=B[i],q=B[j];if((p.gone||9999)<=q.y0||(q.gone||9999)<=p.y0||p.kind==='bridge'||q.kind==='bridge')continue;const d=Math.hypot(p.x-q.x,p.y-q.y);if(d<11)f('overlap',`${p.kind}${i} ${q.kind}${j} ${d|0}`)}
 for(const o of O){let l=0;for(const h of o.hist){if(h.y<l)f('obj order',o.id);l=h.y;if(P[h.p].died&&P[h.p].died<h.y)f('obj to dead',o.id+JSON.stringify(h))}}
 for(let y=0;y<=1000;y+=100){const n=P.filter(p=>p.arr<=y+1026&&p.born<=y+1026&&(!p.died||p.died>y+1026)&&(!p.left||p.left>y+1026)).length;if(Math.abs(n-T.pop[y])>3)f('count',`${y+1026}: ${n} vs ${T.pop[y]}`)}
 J.push([s,P.length,EV.length,Math.max(...T.pop),Math.min(...T.pop.slice(20)),T.pop[1000],LN.length,T.bridge>=0,T.church>=0]);}
for(const k in bad)console.log(k,bad[k].length,bad[k].slice(0,3).join(' || ').slice(0,420));
console.log('seeds',J.length,'avg ms',(ms/J.length)|0,'people',J.reduce((a,j)=>a+j[1],0),'events',J.reduce((a,j)=>a+j[2],0));console.log('min pops',J.map(j=>j[4]).join(' '));console.log('max',J.map(j=>j[3]).join(' '));
