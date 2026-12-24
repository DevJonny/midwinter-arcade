require('./shot.js')(async p=>{
 // fast clock: silent mode by drawing with a shimmed performance.now
 const r=await p.evaluate(async()=>{const bad=[];document.getElementById('tempo').max=6000;const t=document.getElementById('tempo');t.value=3000;t.dispatchEvent(new Event('input'));
  for(let i=0;i<24;i++){mothsong.openPuzzle(i);const tr=[...document.querySelectorAll('#tools i')].map(x=>x.textContent).join('');mothsong.setCells(mothsong.TUNES[i].answer);document.getElementById('btnPlay').click();await new Promise(r=>setTimeout(r,1300));const q=mothsong.state.result;if(!q||q.stray||q.lit!==mothsong.TUNES[i].starCount)bad.push([i,q])}
  return{bad,say:document.getElementById('say').textContent,solved:Object.keys(JSON.parse(localStorage.mothsong).solved).length}});console.log(r)});
