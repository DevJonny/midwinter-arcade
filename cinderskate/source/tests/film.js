const seg=+process.argv[2],[a,b]=process.argv[3].split('-').map(Number),seed=+process.argv[4],fs=require('fs');
require('./shot.js')(async p=>{await p.evaluate(([seed,a])=>{const mul=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  document.querySelectorAll('.panel').forEach(e=>e.style.transition='none');cinder.step();const bot=autopilot(mul(seed));cinder.set({taught:true});cinder.start(seed);const S=cinder.S;let heat;
  window.log=[];window.vt=0;const real=cinder.snd;const rec={now:()=>window.vt,master:real.master,ac:real.ac};for(const k of Object.keys(real))if(typeof real[k]==='function'&&k!=='now')rec[k]=(...q)=>{log.push([+vt.toFixed(4),k,...q])};real.ac.suspend();cinder.snd=rec;
  while(S.t<a-1.5&&!S.over){S.step(bot(S));S.ev.length=0}cinder.set({pilot:bot});let n=0;while(S.t<a&&n++<900)cinder.frame(1/30);log.length=0},[seed,a]);
 let i=0;for(;i<1200;i++){const t=await p.evaluate(()=>{window.vt+=1/30;cinder.frame(1/30);return [cinder.S.t,cinder.mode]});await p.screenshot({path:`film/${seg}_${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:93});if(t[0]>=b||t[1]==='end'&&(global.e=(global.e||0)+1)>45)break}
 fs.writeFileSync(`film/${seg}.json`,JSON.stringify({n:i+1,log:await p.evaluate(()=>log)}));console.log(seg,i+1)},{viewport:{width:1280,height:800}});
