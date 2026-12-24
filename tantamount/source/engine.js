// Tantamount: the rules and the six opponents. Runs in the page, in a worker and in node.
//
// Rules: place one stone on any empty cell. If the group it makes is exactly as big as an enemy
// group it touches, that group turns to your colour. Then look again: the bigger group may match
// another. When the board is full, most stones wins.
//
// Groups only ever merge and only ever change colour whole, so a union-find plus a ring list per
// group is enough to play a move quickly.
function Engine(){
  let N=0,cells=[],nb=null; // nb: 6 entries per cell, -1 for off the board
  const DIR=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  function setBoard(R){
    cells=[];const id={};
    for(let r=1-R;r<R;r++)for(let q=1-R;q<R;q++)if(Math.abs(q+r)<R){id[q+','+r]=cells.length;cells.push([q,r]);}
    N=cells.length;nb=new Int16Array(N*6).fill(-1);
    cells.forEach(([q,r],i)=>DIR.forEach(([a,b],d)=>{const j=id[(q+a)+','+(r+b)];if(j!==undefined)nb[i*6+d]=j;}));
    scratch=newPos();
  }
  class Pos{
    constructor(){this.b=new Int8Array(N).fill(-1);this.p=new Int16Array(N);this.z=new Int16Array(N);this.nx=new Int16Array(N);this.t=0;this.e=N;this.s0=0;this.s1=0;}
    copy(o){this.b.set(o.b);this.p.set(o.p);this.z.set(o.z);this.nx.set(o.nx);this.t=o.t;this.e=o.e;this.s0=o.s0;this.s1=o.s1;return this;}
    find(x){const p=this.p;while(p[x]!==x)x=p[x]=p[p[x]];return x;}
    join(a,c){const{p,z,nx}=this;a=this.find(a);c=this.find(c);if(a===c)return a;if(z[a]<z[c]){const h=a;a=c;c=h;}p[c]=a;z[a]+=z[c];const h=nx[a];nx[a]=nx[c];nx[c]=h;return a;}
    // Returns how many stones turned. If log is given, pushes {size, cells} for every step of the chain.
    play(m,log){
      const{b,p,z,nx}=this,me=this.t,foe=me^1;let r=m,got=0;
      b[m]=me;p[m]=m;z[m]=1;nx[m]=m;this.e--;
      for(let k=m*6,e=k+6;k<e;k++){const y=nb[k];if(y>=0&&b[y]===me)r=this.join(r,y);}
      for(;;){
        const n=z[r];let k=0,x=r;
        do{for(let j=x*6,e=j+6;j<e;j++){const y=nb[j];if(y>=0&&b[y]===foe){const g=this.find(y);if(z[g]===n){let d=false;for(let i=0;i<k;i++)if(hit[i]===g)d=true;if(!d)hit[k++]=g;}}}x=nx[x];}while(x!==r);
        if(!k)break;
        if(log){const c=[];for(let i=0;i<k;i++){let q=hit[i];do{c.push(q);q=nx[q];}while(q!==hit[i]);}log.push({size:n,cells:c});}
        let c=0;
        for(let i=0;i<k;i++){let q=hit[i];do{b[q]=me;buf[c++]=q;q=nx[q];}while(q!==hit[i]);}
        got+=c;
        for(let i=0;i<c;i++){const q=buf[i];for(let j=q*6,e=j+6;j<e;j++){const y=nb[j];if(y>=0&&b[y]===me)this.join(q,y);}}
        r=this.find(m);
      }
      if(me===0){this.s0+=1+got;this.s1-=got;}else{this.s1+=1+got;this.s0-=got;}
      this.t=foe;return got;
    }
    lead(who){return who===0?this.s0-this.s1:this.s1-this.s0;}
    group(i){const c=[];let q=i;do{c.push(q);q=this.nx[q];}while(q!==i);return c;}
    empties(){const m=[];for(let i=0;i<N;i++)if(this.b[i]<0)m.push(i);return m;}
  }
  const hit=new Int16Array(8*91),buf=new Int16Array(91);
  function newPos(){return new Pos();}
  let scratch=null;
  const from=moves=>{const s=newPos();for(const m of moves)s.play(m);return s;};

  // ---- looking one move ahead
  function gains(s){return s.empties().map(m=>({m,g:scratch.copy(s).play(m)}));}
  // A position from a picture of the board rather than from play; nothing is taken while setting up.
  function setup(b,t){const s=newPos();b.forEach((v,i)=>{if(v<0)return;s.b[i]=v;s.p[i]=i;s.z[i]=1;s.nx[i]=i;s.e--;if(v)s.s1++;else s.s0++;});
    b.forEach((v,i)=>{if(v>=0)for(let j=i*6;j<i*6+6;j++)if(nb[j]>=0&&b[nb[j]]===v)s.join(i,nb[j]);});s.t=t;return s;}
  const pick=a=>a[Math.random()*a.length|0];
  function greedy(s){const g=gains(s),b=Math.max(...g.map(x=>x.g));return pick(g.filter(x=>x.g===b)).m;}
  // Best I can take, minus the best that can then be taken from me.
  function careful(s){
    let best=-1e9,out=[];const a=newPos(),c=newPos();
    for(const m of s.empties()){const g=a.copy(s).play(m);let w=0;for(const y of a.empties())w=Math.max(w,c.copy(a).play(y));const v=g-w;if(v>best){best=v;out=[];}if(v===best)out.push(m);}
    return pick(out);
  }
  // Groups of the side not to move that could be taken right now: a list of cells.
  function danger(s){const set=new Set();for(const m of s.empties()){const log=[];scratch.copy(s).play(m,log);for(const l of log)for(const c of l.cells)set.add(c);}return[...set];}

  // ---- Monte Carlo tree search
  const CAP=1500000;let T=null;
  function alloc(){if(!T)T={mv:new Int16Array(CAP),n:new Int32Array(CAP),w:new Float32Array(CAP),ch:new Int32Array(CAP),nc:new Int16Array(CAP)};return T;}
  function search(s0,its,ms,C=0.3){
    const{mv,n,w,ch,nc}=alloc(),s=newPos(),path=new Int32Array(100),em=new Int16Array(91);
    let top=1,it=0;const end=Date.now()+ms;n[0]=0;w[0]=0;ch[0]=-1;
    for(;it<its;it++){
      if((it&63)===0&&it&&Date.now()>end)break;
      s.copy(s0);let d=1,x=0;path[0]=0;
      while(s.e){
        if(ch[x]<0){
          if((n[x]===0&&x)||top+s.e>=CAP)break;
          let k=0;for(let i=0;i<N;i++)if(s.b[i]<0)em[k++]=i;
          ch[x]=top;nc[x]=k;
          while(k){const j=Math.random()*k|0;mv[top]=em[j];n[top]=0;w[top]=0;ch[top]=-1;top++;em[j]=em[--k];}
        }
        const L=Math.log(n[x]+1);let bi=0,bv=-1;
        for(let c=ch[x],e=c+nc[x];c<e;c++){if(!n[c]){bi=c;break;}const v=w[c]/n[c]+C*Math.sqrt(L/n[c]);if(v>bv){bv=v;bi=c;}}
        s.play(mv[bi]);x=bi;path[d++]=x;if(!n[x])break;
      }
      let k=0;for(let i=0;i<N;i++)if(s.b[i]<0)em[k++]=i;
      while(k){const j=Math.random()*k|0;s.play(em[j]);em[j]=em[--k];}
      const v=s.s0>s.s1?1:0;let m=s0.t;
      n[0]++;for(let i=1;i<d;i++){const q=path[i];n[q]++;w[q]+=m===0?v:1-v;m^=1;}
    }
    const kids=[];for(let c=ch[0],e=c+nc[0];c<e;c++)if(n[c])kids.push({m:mv[c],n:n[c],v:w[c]/n[c]});
    kids.sort((a,b)=>b.n-a.n);return{kids,its:it};
  }
  // The fox: among moves it thinks nearly as good, the one with the best sting if you take the bait.
  function sly(s,its,ms){
    const{kids}=search(s,its,ms),top=kids[0],a=newPos(),c=newPos();let best=-1e9,out=top.m;
    for(const k of kids.filter(k=>k.v>=top.v-0.035&&k.n>=top.n*0.12)){
      a.copy(s).play(k.m);let bite=0,at=-1;
      for(const y of a.empties()){const g=c.copy(a).play(y);if(g>bite){bite=g;at=y;}}
      let v=0;if(at>=0){c.copy(a).play(at);let r=0;for(const x of gains(c))r=Math.max(r,x.g);v=r-bite>0?r:0;}
      if(v>best){best=v;out=k.m;}
    }
    return out;
  }
  function choose(moves,who){
    const s=from(moves);
    switch(who){
      case'wren':return Math.random()<0.4?pick(s.empties()):greedy(s);
      case'magpie':return greedy(s);
      case'hedgehog':return careful(s);
      case'fox':return sly(s,2500,900);
      case'heron':return search(s,6000,1300).kids[0].m;
      case'owl':return search(s,60000,2400).kids[0].m;
    }
  }
  return{setBoard,newPos,from,setup,gains,danger,search,choose,get N(){return N;},get cells(){return cells;},get nb(){return nb;}};
}
if(typeof module!=='undefined')module.exports=Engine;
