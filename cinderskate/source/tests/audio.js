// renders each sound alone, and the music at three levels, offline; prints level, peak and brightness
require('./shot.js')(async p=>{const r=await p.evaluate(async()=>{const out=[];
 const run=async(name,sec,f)=>{const ac=new OfflineAudioContext(2,44100*sec,44100),A=Sound(ac);f(A,ac);const b=await ac.startRendering(),d=b.getChannelData(0),e=b.getChannelData(1);let pk=0,sum=0,zc=0,best=0,w=0;const n=4410;for(let i=0;i<d.length;i++){const v=Math.max(Math.abs(d[i]),Math.abs(e[i]));pk=Math.max(pk,v);sum+=v*v;w+=v*v;if((i+1)%n===0){best=Math.max(best,w/n);w=0}if(i&&d[i]*d[i-1]<0)zc++}
  let last=0;for(let i=0;i<d.length;i++)if(Math.abs(d[i])>.003)last=i;out.push(name.padEnd(14)+' peak '+pk.toFixed(2)+'  loudest 0.1s '+(10*Math.log10(best)).toFixed(1)+' dB  mean '+(10*Math.log10(sum/d.length)).toFixed(1)+' dB  zc/s '+(zc/sec|0)+'  lasts '+(last/44100).toFixed(2)+'s'+(isNaN(pk)?' NAN':''))};
 await run('close small',3,A=>A.close(560,200,0,.05));await run('close big x4',3,A=>A.close(560,3600,4,.05));
 for(const [n,a] of [['sink',[560,2000,2,.05]],['gulp',[560,.05]],['spark',[560,1,.05]],['leap',[560,.05]],['touch',[560,.05]],['hurt',[560,.05]],['hiss',[560,.05]],['pounce',[560,.05]],['crouch',[560,.05]],['howl',[3,.05]],['rime',[.05]],['rise',[560,.05]],['breach',[560,.05]],['rear',[560,.05]],['slam',[560,.05]],['out',[.05]],['dawn',[.05]]])await run(n,4,A=>A[n](...a));
 for(const L of [.03,.45,1])await run('music '+L,10,A=>{A.level=L;for(let t=0;t<9.7;t+=.1)A.music(t,L,.9)});
 await run('all at once',4,A=>{A.level=1;for(let t=0;t<3.8;t+=.1)A.music(t,1,.9);A.slam(560,1);A.close(560,3600,5,1);A.sink(560,3600,3,1.05);A.hurt(560,1);A.breach(560,1)});
 return out});console.log(r.join('\n'))});
