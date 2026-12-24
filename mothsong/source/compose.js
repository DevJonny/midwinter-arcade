const G=require('./gen.js'),{tuneOf,solve,grow,score,necessary,mul}=G;
const show=(cells,p,tune)=>{const ch='.B/\\SZMF*#';let o='';for(let r=0;r<8;r++){o+=[...cells.slice(r*9,r*9+9)].map(x=>ch[x]).join(' ')+'   ';o+=tune.map(m=>m>>(7-r)&1?'o':(r==7?'_':'.')).join('')+'\n'}return o};
// name, inv, L, releases, nLanterns, stones
const S=(ch,inv,L,rel,lock={},nl=1,st=0)=>({ch,inv,L,rel,lock,nl,st});
const specs=[
S(1,{bell:4,fox:1},12,[0],{bell:4}),S(1,{bell:4,fox:2},16,[0],{bell:4}),S(1,{fox:4,bell:4},16,[0],{bell:2}),S(1,{fox:5,bell:4},24,[0],{bell:2},1,1),
S(2,{snap:1,fox:2,bell:5},16,[0,8],{bell:4}),S(2,{snap:2,fox:2,bell:4},24,[0,12],{bell:3}),S(2,{snap:3,fox:2,bell:3},24,[0],{bell:2}),S(2,{snap:3,fox:3,bell:4},32,[0,16],{bell:2}),
S(3,{fern:2,fox:2,bell:3},16,[0],{bell:2}),S(3,{fern:3,fox:3,bell:2},16,[0],{bell:1}),S(3,{fern:3,snap:2,fox:2,bell:2},24,[0,12],{bell:2}),S(3,{fern:4,snap:2,fox:2,bell:2},32,[0,16],{bell:1}),
S(4,{moon:1,fox:2,bell:4},24,[0,8,16],{bell:3}),S(4,{moon:1,fox:3,bell:3,fern:1},24,[0,8,16],{bell:2}),S(4,{moon:1,snap:2,fox:2,bell:3},32,[0,8,16,24],{bell:2}),S(4,{moon:2,snap:1,fox:3,fern:2,bell:2},32,[0,8,16,24],{bell:1}),
S(5,{honey:1,fox:2,bell:4},16,[0],{bell:3}),S(5,{honey:1,fox:3,fern:2,bell:2},16,[0],{bell:1}),S(5,{honey:1,snap:2,fox:2,bell:3},24,[0,12],{bell:2}),S(5,{honey:2,snap:1,fox:2,bell:3},24,[0,12],{bell:2}),
S(6,{honey:1,snap:1,fern:2,fox:2,bell:3},24,[0,12],{bell:2}),S(6,{moon:1,honey:1,snap:1,fox:2,fern:2,bell:2},32,[0,8,16,24],{bell:2}),S(6,{moon:1,snap:2,fox:3,fern:2,bell:2},32,[0,16],{bell:2},2),S(6,{moon:1,honey:1,snap:2,fox:3,fern:2,bell:2},32,[0,8,16,24],{bell:1})];
const only=process.argv[2]?process.argv[2].split(',').map(Number):specs.map((_,i)=>i);
const secs=+process.argv[3]||8,res=[];
for(const i of only){
  const{ch,inv,L,rel,lock,nl,st}=specs[i],rnd=mul(1000+i*77+(+process.argv[4]||0)),pool=new Map(),end=Date.now()+secs*1000;let tries=0;
  while(Date.now()<end){tries++;
    const lan=new Set();while(lan.size<nl)lan.add(rnd()*34|0);
    const p={inv,releases:rel,lanterns:[...lan].sort((a,b)=>a-b),dens:.2+rnd()*.5,fixed:[]};if(L<=16)p.minOn=5;for(let k=0;k<st;k++)p.fixed.push([rnd()*72|0,9]);
    const cells=grow(p,L,rnd);if(!cells)continue;
    const tune=tuneOf({cells,lanterns:p.lanterns,releases:rel},L),s=score(tune,p,cells);
    if(pool.size>=60&&s<=pool.min)continue;if(!necessary(p,cells,L,tune))continue;
    pool.set(tune.join(),{s,p,cells,tune});
    if(pool.size>90){const a=[...pool].sort((a,b)=>b[1].s-a[1].s).slice(0,60);pool.clear();a.forEach(([k,v])=>pool.set(k,v));pool.min=a.at(-1)[1].s}
  }
  const cand=[...pool.values()].sort((a,b)=>b.s-a.s).slice(0,30);
  for(const c of cand){const left={...lock};c.p={...c.p,inv:{...inv},fixed:[...c.p.fixed]};
    const kn={1:'bell',2:'fox',3:'fox',4:'snap',5:'snap',6:'moon',7:'fern',8:'honey'};
    for(const q of[...Array(72).keys()].sort(()=>rnd()-.5)){const k=kn[c.cells[q]];if(left[k]>0){left[k]--;c.p.inv[k]--;c.p.fixed.push([q,c.cells[q]])}}
    const r=solve(c.p,c.tune,{maxNodes:4e5});c.n=r.sols.length;c.nodes=r.nodes;c.capped=r.capped;
    // fewest plants any solution needs
    const tot=c.cells.filter(x=>x).length;c.min=Math.min(tot,...r.sols.map(s=>s.filter(x=>x).length));c.tot=tot;
    c.f=c.s-(c.min<tot?2:0)-Math.log2(Math.max(1,c.n))*.35+Math.min(2,Math.log10(c.nodes)*.4)}
  cand.sort((a,b)=>b.f-a.f);
  console.log(`== #${i} ch${ch} ${JSON.stringify(inv)} L${L} rel${rel} tries ${tries}`);
  cand.slice(0,2).forEach((c,j)=>{console.log(`[${j}] score ${c.s.toFixed(1)} f ${c.f.toFixed(1)} sols ${c.n}${c.capped?'(cap)':''} nodes ${c.nodes} min ${c.min}/${c.tot} lantern ${c.p.lanterns}`);console.log(show(c.cells,c.p,c.tune))});
  res.push({i,ch,L,rel,top:cand.slice(0,6).map(c=>({lan:c.p.lanterns,inv:c.p.inv,fixed:c.p.fixed,cells:[...c.cells],tune:c.tune,sols:c.n,nodes:c.nodes,min:c.min,tot:c.tot,capped:c.capped,f:c.f}))});
  require('fs').writeFileSync(`cand-${i}.json`,JSON.stringify(res.at(-1)));
}
