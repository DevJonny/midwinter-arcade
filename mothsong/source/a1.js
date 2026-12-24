const fs=require('fs');
require('./shot.js')(async p=>{
 const r=await p.evaluate(async()=>{
  const M=mothsong,SR=44100,out={};
  const off=async(sec,fn)=>{const c=new OfflineAudioContext(2,SR*sec,SR);const s=new M.Synth(c);fn(s,c);const b=await c.startRendering();return[b.getChannelData(0),b.getChannelData(1)]};
  const kw=async ch=>{const c=new OfflineAudioContext(2,ch[0].length,SR),b=c.createBuffer(2,ch[0].length,SR);b.copyToChannel(ch[0],0);b.copyToChannel(ch[1],1);const s=c.createBufferSource();s.buffer=b;const h=c.createBiquadFilter();h.type='highshelf';h.frequency.value=1500;h.gain.value=4;const l=c.createBiquadFilter();l.type='highpass';l.frequency.value=60;s.connect(h).connect(l).connect(c.destination);s.start();const o=await c.startRendering();return[o.getChannelData(0),o.getChannelData(1)]};
  const st=(ch,a=0,z=1e9)=>{let pk=0,e=0,n=0;for(const d of ch){for(let i=a;i<Math.min(z,d.length);i++){pk=Math.max(pk,Math.abs(d[i]));e+=d[i]*d[i];n++}}return{pk:20*Math.log10(pk+1e-9),rms:10*Math.log10(e/n+1e-12)}};
  const goert=(d,f)=>{let re=0,im=0,n=SR*.5|0;for(let i=0;i<n;i++){const w=.5-.5*Math.cos(6.2831853*i/n);re+=d[i+2000]*w*Math.cos(6.2831853*f*i/SR);im+=d[i+2000]*w*Math.sin(6.2831853*f*i/SR)}return Math.hypot(re,im)};
  out.voices={};
  for(const v of['1','2','4','6','7','8','star']){const row=[];let ok=true;for(const pi of[0,3,7]){const m=M.midiOf(pi,0),ch=await off(1.6,s=>s.note(v,m,.02));const k=await kw(ch),s=st(k,0,SR*.8|0);row.push(+s.rms.toFixed(1));const f=440*2**((m-69)/12)*(v==='star'?2:1);const near=[f*2**(-1/12),f*2**(1/12)].map(x=>goert(ch[0],x));if(goert(ch[0],f)<6*Math.max(...near))ok=false}out.voices[v]={loud:row,tuned:ok}}
  // whole songs
  out.songs=[];const wavs={};
  const song=async(name,g,beats,scale,tempo)=>{const L=60/tempo,ch=await off(beats*L+2,s=>{s.setAir(true,0);const sim=new M.Sim(g);for(let t=0;t<beats;t++)M.playBeat(s,sim.step(),scale,.1+t*L)});const s=st(ch);let clip=0;for(const d of ch)for(const x of d)if(Math.abs(x)>=1)clip++;out.songs.push([name,s.pk.toFixed(1),s.rms.toFixed(1),clip]);return ch};
  for(const i of[3,11,15,19,21,23]){const t=M.TUNES[i];await song(t.name,{cells:t.answer,lanterns:t.lanterns,releases:t.releases},t.beats,0,204)}
  const g=M.growGarden(6);const w=await song('free garden',{cells:g.cells,lanterns:g.lanterns,every:g.every,life:64},64,0,204);
  // worst case: every square a splitter or bell, four lanterns, fastest pace
  const cells=Uint8Array.from({length:72},(_,i)=>i%2?8:1);await song('stress',{cells,lanterns:[0,10,20,30],every:8,life:64},64,0,300);
  const air=await off(8,s=>s.setAir(true,0));out.air=st(air,SR*4);
  out.airK=st(await kw(air),SR*4);
  out.dc=w[0].reduce((a,b)=>a+b,0)/w[0].length;
  return out});
 console.log(JSON.stringify(r,null,0).replace(/\},/g,'},\n'));
});
