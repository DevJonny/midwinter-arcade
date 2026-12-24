// The player on the title screen. A simple one: it picks circles that would catch something, and looks where it is going.
function autopilot(rnd=Math.random){const TAU=Math.PI*2;
function looper(o){ let plan=0,L=null,rest=0,home=null,dir=1,hx=0,hy=-1,q=[],leapWait=0,rr=o.R||75,held={x:0,y:-1};
 return S=>{ const e=S.e; plan-=1/120; leapWait-=1/120;
  if(S.tick%o.every===0){
   const foes=S.foes.filter(f=>!f.slab&&(f.k!=='pike'));
   // what do I want
   let gx=S.W/2-e.x,gy=S.H/2-e.y;
   const sp=S.sparks.filter(s=>Math.hypot(s.x-e.x,s.y-e.y)<o.greed&&s.age>.6).sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y))[0];
   const v=Math.hypot(e.vx,e.vy)||1,ux=e.vx/v,uy=e.vy/v,H=Math.atan2(uy,ux);
   if(!home||S.t>home.t||Math.hypot(home.x-e.x,home.y-e.y)<60){let hs=-1e9;for(let i=0;i<14;i++){const x=180+rnd()*760,y=150+rnd()*400;let s=0;for(let q=0;q<20;q++){const r=30+(q%4)*32,z=q*.95;if(!S.solid(x+Math.cos(z)*r,y+Math.sin(z)*r))s-=1.5}
      const dd=Math.hypot(x-e.x,y-e.y);for(let q=1;q<10;q++)if(!S.solid(e.x+(x-e.x)*q/10,e.y+(y-e.y)*q/10))s-=1; s+=2*((x-e.x)*ux+(y-e.y)*uy)/dd; if(dd<150)s-=2; for(const f of foes)if(Math.hypot(f.x-x,f.y-y)<130)s-=1.5; if(s>hs){hs=s;home={x,y,t:S.t+2.5}}}}
   gx=home.x-e.x;gy=home.y-e.y;
   if(!L&&foes.length&&S.t>rest){ let bs=o.pick; for(const d of [1,-1])for(const R of [62,80,100,125,150]){
      const cx=e.x-uy*R*d,cy=e.y+ux*R*d; let w=0,risk=0; if(Math.abs(cx-560)>510-R||Math.abs(cy-350)>300-R)continue;
      let wetc=0;for(let q=0;q<18;q++)if(!S.solid(cx+Math.cos(q*.349)*R,cy+Math.sin(q*.349)*R))wetc++; risk+=wetc*.12;
      const T=R*6.28/250; for(const f of foes){ const sd=Math.hypot(f.vx,f.vy)*T*.35,dx=cx-f.x,dy=cy-f.y,l=Math.hypot(dx,dy)||1,m=Math.min(l,sd); const D=Math.hypot(f.x+dx/l*m-cx,f.y+dy/l*m-cy); if(D<R-16)w+=S.KIND[f.k].w; else if(D<R+30)risk++; }
      const s=w*w-risk*.7-T*.25+rnd()*o.noise; if(s>bs){bs=s;L={cx,cy,R,d,w:0,x:e.x,y:e.y,th:Math.atan2(e.y-cy,e.x-cx),t:S.t}} } }
   if(L){ const dx=e.x-L.cx,dy=e.y-L.cy,d=Math.hypot(dx,dy)||1,th=Math.atan2(dy,dx); let q=th-L.th;L.w+=Math.atan2(Math.sin(q),Math.cos(q))*L.d;L.th=th;
      const er=Math.max(-1,Math.min(1,(d-L.R)/30)); gx=-dy/d*L.d-dx/d*er;gy=dx/d*L.d-dy/d*er;
      if(L.w>5){ const ox=(L.x-L.cx)/L.R,oy=(L.y-L.cy)/L.R; gx=L.x+ox*50-e.x; gy=L.y+oy*50-e.y; if(Math.hypot(gx,gy)<18||L.w>7.2){L=null;rest=S.t+.25} }
      else if(S.t-L.t>L.R*6.28/250*1.5){L=null;rest=S.t+.3} }
   else if(sp&&Math.hypot(sp.x-e.x,sp.y-e.y)>60&&S.solid(e.x+(sp.x-e.x)*.5,e.y+(sp.y-e.y)*.5)){gx=sp.x-e.x;gy=sp.y-e.y}
   else if(foes.length){ const f=foes.slice().sort((a,b)=>Math.hypot(a.x-e.x,a.y-e.y)-Math.hypot(b.x-e.x,b.y-e.y))[0]; const d=Math.hypot(f.x-e.x,f.y-e.y); if(d<110){gx=e.x-f.x+ux*40;gy=e.y-f.y+uy*40} }
   // score 16 headings
   const g=Math.atan2(gy,gx); let best=-1e9,ba=0,danger=0;
   for(let i=0;i<24;i++){ const a=i/24*TAU; let s=3*Math.cos(a-g);
     let x=e.x,y=e.y,vx=e.vx,vy=e.vy,wet=0,b=0;
     for(let k=1;k<=o.look;k++){ const dt=.06; const h=Math.atan2(vy,vx),v=Math.min(262,Math.hypot(vx,vy)+30); let q=Math.atan2(Math.sin(a-h),Math.cos(a-h)); q=Math.max(-.32,Math.min(.32,q)); vx=Math.cos(h+q)*v;vy=Math.sin(h+q)*v;x+=vx*dt;y+=vy*dt;
       if(S.shore(x,y)>-.03)b+=.25; if(!S.solid(x,y)||(k>3&&S.slabOf[S.at(x,y)])){wet++; b+=wet>1?1.1:.15} else wet=0;
       for(const f of S.foes){ if(f.slab||(f.k==='pike'&&f.air<=0))continue; const fd=Math.hypot(f.x+f.vx*dt*k-x,f.y+f.vy*dt*k-y),r=S.KIND[f.k].r+12; if(fd<r)b+=3*(1-k/o.look/2); else if(fd<r+22)b+=.4 } }
     s-=b; if(s>best){best=s;ba=a} }
   ba+=(rnd()*2-1)*o.noise; hx=Math.cos(ba);hy=Math.sin(ba);
   const onSlab=S.slabOf[S.at(e.x,e.y)]>0;
   let leap=false; if((best<-3||onSlab||e.wet>.12)&&leapWait<=0&&rnd()<o.leap&&e.heat>.12){leap=true;leapWait=1.2}
   q.push([S.tick+o.delay,hx,hy,leap]);
  }
  let leap=false; while(q.length&&q[0][0]<=S.tick){const a=q.shift();
    if(o.keys){const z=Math.round(Math.atan2(a[2],a[1])/(TAU/8))*TAU/8;held={x:Math.cos(z),y:Math.sin(z)}}else held={x:a[1],y:a[2]}; leap=a[3]}
  return {x:held.x,y:held.y,leap}; } }
return looper({every:4,delay:8,pick:.5,noise:.03,look:15,crowd:4,greed:300,leap:1,keys:0});}
