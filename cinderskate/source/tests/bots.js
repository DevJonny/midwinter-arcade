const {Sim}=require('../sim.js');
const TAU=Math.PI*2;
// simulated players. react = seconds of delay, noise = aim error in radians, skill at reading the ice = look
function looper(o){ let plan=0,L=null,rest=0,home=null,dir=1,hx=0,hy=-1,q=[],leapWait=0,rr=o.R||75,held={x:0,y:-1};
 return S=>{ const e=S.e; plan-=1/120; leapWait-=1/120;
  if(S.tick%o.every===0){
   const foes=S.foes.filter(f=>!f.slab&&(f.k!=='pike'));
   // what do I want
   let gx=S.W/2-e.x,gy=S.H/2-e.y;
   const sp=S.sparks.filter(s=>Math.hypot(s.x-e.x,s.y-e.y)<o.greed&&s.age>.6).sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y))[0];
   const v=Math.hypot(e.vx,e.vy)||1,ux=e.vx/v,uy=e.vy/v,H=Math.atan2(uy,ux);
   if(!home||S.t>home.t||Math.hypot(home.x-e.x,home.y-e.y)<60){let hs=-1e9;for(let i=0;i<14;i++){const x=180+Math.random()*760,y=150+Math.random()*400;let s=0;for(let q=0;q<20;q++){const r=30+(q%4)*32,z=q*.95;if(!S.solid(x+Math.cos(z)*r,y+Math.sin(z)*r))s-=1.5}
      const dd=Math.hypot(x-e.x,y-e.y);for(let q=1;q<10;q++)if(!S.solid(e.x+(x-e.x)*q/10,e.y+(y-e.y)*q/10))s-=1; s+=2*((x-e.x)*ux+(y-e.y)*uy)/dd; if(dd<150)s-=2; for(const f of foes)if(Math.hypot(f.x-x,f.y-y)<130)s-=1.5; if(s>hs){hs=s;home={x,y,t:S.t+2.5}}}}
   gx=home.x-e.x;gy=home.y-e.y;
   if(!L&&foes.length&&S.t>rest){ let bs=o.pick; for(const d of [1,-1])for(const R of [62,80,100,125,150]){
      const cx=e.x-uy*R*d,cy=e.y+ux*R*d; let w=0,risk=0; if(Math.abs(cx-560)>510-R||Math.abs(cy-350)>300-R)continue;
      let wetc=0;for(let q=0;q<18;q++)if(!S.solid(cx+Math.cos(q*.349)*R,cy+Math.sin(q*.349)*R))wetc++; risk+=wetc*.12;
      const T=R*6.28/250; for(const f of foes){ const sd=Math.hypot(f.vx,f.vy)*T*.35,dx=cx-f.x,dy=cy-f.y,l=Math.hypot(dx,dy)||1,m=Math.min(l,sd); const D=Math.hypot(f.x+dx/l*m-cx,f.y+dy/l*m-cy); if(D<R-16)w+=S.KIND[f.k].w; else if(D<R+30)risk++; }
      const s=w*w-risk*.7-T*.25+Math.random()*o.noise; if(s>bs){bs=s;L={cx,cy,R,d,w:0,x:e.x,y:e.y,th:Math.atan2(e.y-cy,e.x-cx),t:S.t}} } }
   if(L){ const dx=e.x-L.cx,dy=e.y-L.cy,d=Math.hypot(dx,dy)||1,th=Math.atan2(dy,dx); let q=th-L.th;L.w+=Math.atan2(Math.sin(q),Math.cos(q))*L.d;L.th=th;
      const er=Math.max(-1,Math.min(1,(d-L.R)/30)); gx=-dy/d*L.d-dx/d*er;gy=dx/d*L.d-dy/d*er;
      if(L.w>5){ const ox=(L.x-L.cx)/L.R,oy=(L.y-L.cy)/L.R; gx=L.x+ox*50-e.x; gy=L.y+oy*50-e.y; if(Math.hypot(gx,gy)<18||L.w>7.2){L=null;rest=S.t+.25} }
      else if(S.t-L.t>L.R*6.28/250*1.5){L=null;rest=S.t+.3} }
   else if(sp&&Math.hypot(sp.x-e.x,sp.y-e.y)>60&&S.solid(e.x+(sp.x-e.x)*.5,e.y+(sp.y-e.y)*.5)){gx=sp.x-e.x;gy=sp.y-e.y}
   else if(foes.length){ const f=foes.slice().sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y))[0]; const d=Math.hypot(f.x-e.x,f.y-e.y); if(d<110){gx=e.x-f.x+ux*40;gy=e.y-f.y+uy*40} }
   if(process.env.DBG&&!L)0;
   // score 16 headings
   const g=Math.atan2(gy,gx); let best=-1e9,ba=0,danger=0;
   for(let i=0;i<24;i++){ const a=i/24*TAU; let s=3*Math.cos(a-g);
     let x=e.x,y=e.y,vx=e.vx,vy=e.vy,wet=0,b=0;
     for(let k=1;k<=o.look;k++){ const dt=.06; const h=Math.atan2(vy,vx),v=Math.min(262,Math.hypot(vx,vy)+30); let q=Math.atan2(Math.sin(a-h),Math.cos(a-h)); q=Math.max(-.32,Math.min(.32,q)); vx=Math.cos(h+q)*v;vy=Math.sin(h+q)*v;x+=vx*dt;y+=vy*dt;
       if(S.shore(x,y)>-.03)b+=.25; if(!S.solid(x,y)||(k>3&&S.slabOf[S.at(x,y)])){wet++; b+=wet>1?1.1:.15} else wet=0;
       for(const f of S.foes){ if(f.slab||(f.k==='pike'&&f.air<=0))continue; const fd=Math.hypot(f.x+f.vx*dt*k-x,f.y+f.vy*dt*k-y),r=S.KIND[f.k].r+12; if(fd<r)b+=3*(1-k/o.look/2); else if(fd<r+22)b+=.4 } }
     s-=b; if(s>best){best=s;ba=a} }
   ba+=(Math.random()*2-1)*o.noise; hx=Math.cos(ba);hy=Math.sin(ba);
   const onSlab=S.slabOf[S.at(e.x,e.y)]>0;
   let leap=false; if((best<-3||onSlab||e.wet>.12)&&leapWait<=0&&Math.random()<o.leap&&e.heat>.12){leap=true;leapWait=1.2}
   q.push([S.tick+o.delay,hx,hy,leap]);
  }
  let leap=false; while(q.length&&q[0][0]<=S.tick){const a=q.shift();
    if(o.keys){const z=Math.round(Math.atan2(a[2],a[1])/(TAU/8))*TAU/8;held={x:Math.cos(z),y:Math.sin(z)}}else held={x:a[1],y:a[2]}; leap=a[3]}
  return {x:held.x,y:held.y,leap}; } }
const bots={
 // people
 beginner:()=>looper({every:18,delay:36,pick:.2,noise:.5,look:7,crowd:1,greed:140,leap:.25,keys:1}),
 decent:()=>looper({every:10,delay:24,pick:.3,noise:.22,look:10,crowd:2,greed:200,leap:.6,keys:1}),
 good:()=>looper({every:6,delay:17,pick:.4,noise:.1,look:13,crowd:3,greed:240,leap:.9,keys:1}),
 expert:()=>looper({every:4,delay:10,pick:.5,noise:.03,look:15,crowd:4,greed:300,leap:1,keys:1}),
 // cheap tricks that should not work
 still:()=>()=>({x:0,y:0}),
 spin:()=>{return S=>{const a=S.t*3.4;return{x:Math.cos(a),y:Math.sin(a)}}},
 bigcircle:()=>S=>{const e=S.e,dx=e.x-560,dy=(e.y-350)*1.5,d=Math.hypot(dx,dy),k=(d-330)/60;return{x:-dy/d-dx/d*k,y:dx/d-dy/d*k}},
 shorehug:()=>S=>{const e=S.e,dx=e.x-560,dy=e.y-350,d=Math.hypot(dx,dy);return{x:-dy/d+dx/d*.5,y:dx/d+dy/d*.5}},
 midcircle:()=>S=>{const e=S.e,dx=e.x-560,dy=e.y-350,d=Math.hypot(dx,dy)||1,k=(d-110)/40;return{x:-dy/d-dx/d*k,y:dx/d-dy/d*k}},
 hopper:()=>S=>{const a=S.t*.9;return{x:Math.cos(a),y:Math.sin(a),leap:S.tick%80===0}},
 weave:()=>S=>({x:Math.sin(S.t*.6)>0?1:-1,y:Math.sin(S.t*4)}),
};
module.exports={bots,looper};
if(require.main===module){
 const base=+process.argv[4]||1000; for(const kv of (process.env.K||'').split(',').filter(Boolean)){const[a,v]=kv.split('=');Sim.K[a]=+v}
 const n=+process.argv[2]||12,only=process.argv[3]; 
 for(const [name,mk] of Object.entries(bots)){ if(only&&!only.split(',').includes(name))continue;
  const r=[]; const t0=Date.now(); let ticks=0;
  for(let i=0;i<n;i++){ const S=Sim(base+i),b=mk(); let closes=0,area=0,self=0; const by={}; const mercy=+process.env.MERCY||1;while(!S.over&&S.t<400){const h=S.e.heat;S.step(b(S));if(S.e.heat<h&&mercy<1&&S.e.heat>0)S.e.heat+=(h-S.e.heat)*(1-mercy);ticks++; for(const v of S.ev){if(v.k==='close'){closes++;if(v.me)self++}if(v.k==='hurt')by[v.by]=(by[v.by]||0)+1}S.ev.length=0} r.push({t:S.t,s:S.score,k:S.kills,c:S.cause,o:S.over,big:S.biggest,closes,self,by,leaps:S.leaps||0}) }
  const med=f=>r.map(f).sort((a,b)=>a-b)[n>>1],cs={},hb={}; r.forEach(x=>{const c=x.o==='dawn'?'DAWN':x.c;cs[c]=(cs[c]||0)+1;for(const k in x.by)hb[k]=(hb[k]||0)+x.by[k]});
  const ts=r.map(x=>x.t|0).sort((a,b)=>a-b);
  console.log(name.padEnd(10),'time med',med(x=>x.t).toFixed(0),'range',ts[0]+'-'+ts[n-1],'score',med(x=>x.s),'max',Math.max(...r.map(x=>x.s)),'kills',med(x=>x.k),'big',Math.max(...r.map(x=>x.big)),'leaps',med(x=>x.leaps),'ends',JSON.stringify(cs),'hits',JSON.stringify(hb),((Date.now()-t0)/ticks*1000).toFixed(0)+'us/tick'); }
}
