// Plays whole evenings by pressing the game's own actions at random, with leavers, ties, forgotten words and reloads.
const n=+process.argv[2];
require('./shot')(async p=>{const res=await p.evaluate(async({n,N})=>{
 const bad=[],tally={living:0,dead:0,left:0,redealt:0,peeks:0},R=Math.random,act=(a,i)=>T.ACT[a]({dataset:{i}});const ok=(c,m)=>{if(!c&&bad.length<9)bad.push(m+' '+T.S.phase)};
 const names=['Al','Bea','Cy','Di','Ed','Flo','Gus','Hal'];
 for(let g=0;g<N;g++){T.go('names');names.forEach((x,i)=>document.querySelector('#n'+i).value=i<n?x:'');act('seated');let steps=0;
  while(T.S.phase!=='reveal'&&T.S.phase!=='names'&&steps++<400){const S=T.S,G=S.g,ph=S.phase;
   ok(document.querySelector('#m').textContent.indexOf('undefined')<0&&!/NaN|\{/.test(document.querySelector('#m').textContent),'text');
   if(ph==='rules')act('meet');else if(ph==='meet')act('question');else if(ph==='question')act('pass');
   else if(ph==='pass'||ph==='peek'){const face=document.querySelector('#face');ok(getComputedStyle(face).visibility==='hidden','face showing before hold');ok(document.querySelector('#done').disabled,'can pass without looking');
     const who=document.querySelector('#back .big').textContent,i=S.people.findIndex(x=>x.n===who);ok(face.querySelector('.word').textContent===G.words[G.r][i],'wrong word');ok((/spoken through/.test(face.textContent))===(i===G.haunted),'wrong side');
     if(ph==='peek')act('unpeek');else{T.look();act('gotit')}}
   else if(ph==='speak')act('spoke');else if(ph==='clue')act(G.r<G.clues.length-1?(G.r>0&&R()<.1?'topoint':'nextq'):'topoint');
   else if(ph==='point'){T.go('tally')}else if(ph==='tally'){if(R()<.25)act('tie');else{const c=[...document.querySelectorAll('[data-act=acc]')];const b=c[Math.floor(R()*c.length)];act('acc',b.dataset.i)}}
   else if(ph==='wrong'||ph==='hung')act('topoint');else if(ph==='dark')T.go('reveal');
   if(['pass','speak','clue','question','point'].includes(T.S.phase)&&R()<.012){const live=T.S.people.map((_,i)=>i).filter(i=>!T.S.g.out.includes(i));const b=T.S.people.length;act('doleave',live[Math.floor(R()*live.length)]);if(T.S.people.length<b)tally.redealt++}
   if(T.S.phase==='speak'&&R()<.05){tally.peeks++;act('doforgot',Math.floor(R()*T.S.people.length))}}
  ok(steps<400,'stuck');if(T.S.phase==='reveal'){const G=T.S.g;tally[G.result]++;G.clues.forEach((_,r)=>{});for(let i=0;i<T.S.people.length;i++)act('alt',i);if(G.result==='dead'&&R()<.1)act('cheat')}}
 return {tally,bad,won:T.S.won,nudge:T.S.nudge}},{n,N:60});console.log(n,JSON.stringify(res));
 // reload in the middle of a pass: comes back to the same person, still face down
 await p.evaluate(({n})=>{T.go('names');['Al','Bea','Cy','Di','Ed','Flo','Gus','Hal'].forEach((x,i)=>document.querySelector('#n'+i).value=i<n?x:'');T.ACT.seated();T.ACT.question();T.ACT.pass();T.look();T.ACT.gotit()},{n});
 const a=await p.textContent('#back .big');await p.reload();await p.waitForTimeout(500);await p.click('[data-act=resume]');const b=await p.textContent('#back .big');
 const box=await p.locator('#card').boundingBox();const vis=()=>p.evaluate(()=>getComputedStyle(document.querySelector('#face')).visibility);const v=[await vis()];await p.keyboard.down(' ');v.push(await vis());await p.evaluate(()=>window.dispatchEvent(new Event('blur')));v.push(await vis());await p.keyboard.up(' ');await p.mouse.move(box.x+50,box.y+50);await p.mouse.down();v.push(await vis());await p.mouse.up();v.push(await vis());
 console.log(n,'reload keeps',a===b,'hold',v.join());
});
