const fs=require('fs');
const E=new Function(fs.readFileSync(__dirname+'/engine.js','utf8')+';return {COLS,ROWS,CELLS,Sim,neighbours,tuneOf,pitchOf,edgeInfo,DX,DY,EDGES}')();
const {COLS,ROWS,CELLS,Sim,neighbours,tuneOf,pitchOf,edgeInfo,DX,DY}=E;
const kinds={bell:[1],fox:[2,3],snap:[4,5],moon:[6],fern:[7],honey:[8]};
const kindOf={1:'bell',2:'fox',3:'fox',4:'snap',5:'snap',6:'moon',7:'fern',8:'honey'};
const bits=m=>{let n=0;while(m){n+=m&1;m>>=1}return n};
// lazy solver
function solve(p,target,{maxNodes=3e5,maxSol=40}={}){
  const L=target.length;let nodes=0,sols=[],capped=false;
  const U=255;
  const cells=new Uint8Array(CELLS).fill(U);for(const[c,s]of p.fixed||[])cells[c]=s;
  const notFern=new Uint8Array(CELLS),inv={...p.inv};
  const flip=new Uint8Array(CELLS),cnt=new Uint8Array(CELLS);
  function beat(t,moths,due){
    if(sols.length>=maxSol||capped)return;
    if(t===L){sols.push([...cells].map(x=>x===U?0:x));return}
    const here=new Set();
    for(const k of moths){const c=k>>2,d=k&3,x=c%COLS+DX[d],y=(c/COLS|0)+DY[d];if(x<0||y<0||x>=COLS||y>=ROWS)continue;here.add((y*COLS+x)*4+d)}
    if(p.releases.includes(t))for(const e of p.lanterns){const i=edgeInfo(e);here.add(((i.row+DY[i.dir])*COLS+i.col+DX[i.dir])*4+i.dir)}
    const list=[...here].sort((a,b)=>a-b);
    let got=0;for(const c of due)got|=1<<pitchOf(c);
    visit(t,list,0,new Set(),new Set(),got);
  }
  function visit(t,list,i,out,rung,got){
    if(++nodes>maxNodes){capped=true;return}
    if(i===list.length){if(got!==target[t])return;return ferns(t,out,rung)}
    const k=list[i],c=k>>2;
    if(cells[c]!==U)return act(t,list,i,out,rung,got,cells[c]);
    const opts=[0];const can=target[t]>>pitchOf(c)&1;
    for(const kd in inv)if(inv[kd]>0){if(kd==='fern'?notFern[c]:(kd!=='moon'&&!can))continue;for(const s of kinds[kd])opts.push(s)}
    for(const s of opts){cells[c]=s;const kd=kindOf[s];if(kd)inv[kd]--;act(t,list,i,out,rung,got,s);if(kd)inv[kd]++;cells[c]=U;if(capped)return}
  }
  function act(t,list,i,out,rung,got,s){
    const k=list[i],c=k>>2;let d=k&3,ring=s===1||s===2||s===3||s===4||s===5||s===8;const of=flip[c],oc=cnt[c],add=[];
    if(s===2)d^=1;else if(s===3)d=3-d;else if(s===4||s===5){d=(s===4)!==!!of?d^1:3-d;flip[c]^=1}
    else if(s===6){if(++cnt[c]>=3){cnt[c]=0;ring=true;d=(d+2)%4}}else if(s===8){add.push(c*4+(d+3)%4);d=(d+1)%4}else if(s===9)d=(d+2)%4;
    if(!(ring&&!(target[t]>>pitchOf(c)&1))){
      const o=new Set(out);for(const a of add)o.add(a);o.add(c*4+d);
      const r=ring?new Set(rung).add(c):rung;visit(t,list,i+1,o,r,ring?got|1<<pitchOf(c):got)}
    flip[c]=of;cnt[c]=oc;
  }
  function ferns(t,out,rung){
    const due=new Set(),ask=[];
    for(const c of rung)for(const n of neighbours(c)){if(cells[n]===7)due.add(n);else if(cells[n]===U&&!notFern[n]&&!ask.includes(n))ask.push(n)}
    if(t+1<L)for(const n of due)if(!(target[t+1]>>pitchOf(n)&1))return;
    const go=j=>{
      if(j===ask.length)return beat(t+1,out,due);
      const n=ask[j];notFern[n]=1;go(j+1);notFern[n]=0;
      if(inv.fern>0&&t+1<L&&target[t+1]>>pitchOf(n)&1){cells[n]=7;inv.fern--;due.add(n);go(j+1);due.delete(n);inv.fern++;cells[n]=U}
    };go(0);
  }
  beat(0,[],[]);return{sols,nodes,capped};
}
// random garden grown along the flight path
function grow(p,L,rnd){
  const cells=new Uint8Array(CELLS);for(const[c,s]of p.fixed||[])cells[c]=s;
  const seen=new Uint8Array(CELLS);const bag=[];for(const k in p.inv)if(k!=='fern')for(let i=0;i<p.inv[k];i++)bag.push(k);
  bag.sort(()=>rnd()-.5);
  const sim=new Sim({cells,lanterns:p.lanterns,releases:p.releases});
  const meet=(x,y)=>{if(x<0||y<0||x>=COLS||y>=ROWS)return;const c=y*COLS+x;if(seen[c])return;seen[c]=1;if(!cells[c]&&bag.length&&rnd()<p.dens){const ks=kinds[bag.pop()];cells[c]=ks[rnd()*ks.length|0]}};
  for(let t=0;t<L;t++){for(const m of sim.moths)meet(m.cell%COLS+DX[m.dir],(m.cell/COLS|0)+DY[m.dir]);
    if(p.releases.includes(t))for(const e of p.lanterns){const i=edgeInfo(e);meet(i.col+DX[i.dir],i.row+DY[i.dir])}
    sim.step()}
  if(bag.length)return null;
  if(p.inv.fern){const cand=[];for(let c=0;c<CELLS;c++)if([1,2,3,4,5,8].includes(cells[c]))for(const n of neighbours(c))if(!cells[n])cand.push(n);
    for(let i=0;i<p.inv.fern;i++){if(!cand.length)return null;const c=cand.splice(rnd()*cand.length|0,1)[0];if(cells[c]){i--;continue}cells[c]=7}}
  return cells;
}
function score(tune,p,cells){
  const L=tune.length,on=[];tune.forEach((m,t)=>m&&on.push(t));if(on.length<(p.minOn||6))return-9;
  const nn=tune.reduce((a,m)=>a+bits(m),0),plants=Object.values(p.inv).reduce((a,b)=>a+b,0);
  const last=tune[on.at(-1)],low=Math.log2(last&-last)|0;let s=0;
  s+=[0,5].includes(low)?2.5:low===3?1:0;
  s+=on[0]<=2?1:-2;const gap=L-on.at(-1);s+=gap<=4?1:-1.5*(gap-4)/2;
  const den=on.length/L;s-=Math.abs(den-.6)*8;
  let used=0;for(const m of tune)used|=m;s+=Math.min(7,bits(used))*1.1;
  s+=Math.min(2.5,nn/plants)*1;
  let run=0,maxgap=0;const iv={};for(let i=1;i<on.length;i++){const a=tune[on[i-1]],b=tune[on[i]];if(a===b)run++;maxgap=Math.max(maxgap,on[i]-on[i-1])}
  s-=Math.max(0,run/on.length-.15)*10;s-=Math.max(0,maxgap-3)*1.2;
  // no single pitch may dominate
  for(let r=0;r<8;r++){const n=tune.filter(m=>m>>r&1).length;s-=Math.max(0,n/nn-.34)*8}
  // theme and variation: phrases related, not identical
  let best=0;for(const g of[4,6,8,12,16]){if(g>=L)continue;let same=0,tot=0;for(let t=g;t<L;t++)if(tune[t]||tune[t-g]){tot++;if(tune[t]===tune[t-g])same++}if(tot>4)best=Math.max(best,same/tot)}
  s+=best>.9?0:best*3;
  let wide=0;for(const m of tune)if(bits(m)>3)wide++;s-=wide;
  return s;
}
function necessary(p,cells,L,tune){
  for(let c=0;c<CELLS;c++)if(cells[c]&&!(p.fixed||[]).some(f=>f[0]===c)){const x=cells.slice();x[c]=0;if(tuneOf({cells:x,lanterns:p.lanterns,releases:p.releases},L).every((m,i)=>m===tune[i]))return false}
  return true}
function mul(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
module.exports={...E,solve,grow,score,necessary,mul,bits};
