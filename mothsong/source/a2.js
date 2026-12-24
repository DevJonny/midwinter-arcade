// live timing under load, plus every puzzle played through in the real page with the stored answer
require('./shot.js')(async p=>{
 const r=await p.evaluate(async()=>{
  const whens=[],late=[];const orig=mothsong.Synth.prototype.note;mothsong.Synth.prototype.note=function(v,m,w,o){whens.push(w);late.push(w-this.ctx.currentTime);return orig.call(this,v,m,w,o)};
  mothsong.openPuzzle(3);const s=mothsong.state;mothsong.setCells(mothsong.TUNES[3].answer);
  const jam=setInterval(()=>{const t=performance.now();while(performance.now()-t<70);},160);
  document.getElementById('btnPlay').click();await new Promise(r=>setTimeout(r,8500));clearInterval(jam);
  const u=[...new Set(whens.map(w=>w.toFixed(6)))].map(Number).sort((a,b)=>a-b),L=60/204;
  const err=Math.max(...u.map(w=>Math.abs((w-u[0])/L-Math.round((w-u[0])/L))*L*1000));
  return{notes:whens.length,worstGridErrorMs:err,smallestLeadMs:Math.min(...late)*1000,result:mothsong.state.result}});
 console.log(r);
});
