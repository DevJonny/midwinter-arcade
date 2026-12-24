// real time, real keys: a scripted run in the page, checking start, pause, death, restart and frame cost
require('./shot.js')(async p=>{const st=()=>p.evaluate(()=>({m:cinder.mode,t:cinder.S.t,h:cinder.S.e.heat,x:cinder.S.e.x,y:cinder.S.e.y,air:cinder.S.e.air,scale:cinder.scale}));
 await p.keyboard.press('Space');await p.waitForTimeout(300);console.log('started',await st());
 await p.keyboard.down('ArrowRight');await p.waitForTimeout(700);console.log('right',await st());await p.keyboard.press('Space');await p.waitForTimeout(60);console.log('leap',await st());await p.keyboard.up('ArrowRight');
 await p.keyboard.press('KeyP');await p.waitForTimeout(200);const a=await st();await p.waitForTimeout(300);const b=await st();console.log('paused',a.m,a.t===b.t);await p.screenshot({path:'/tmp/p.png'});await p.keyboard.press('KeyP');await p.waitForTimeout(100);console.log('resumed',(await st()).m);
 await p.mouse.move(300,300);await p.mouse.down();await p.waitForTimeout(500);console.log('mouse',await st());await p.mouse.up();
 await p.evaluate(()=>{cinder.S.e.heat=.02});await p.waitForTimeout(4500);console.log('ended',await st(),await p.innerText('#why'),'|',await p.innerText('#tally'));await p.waitForTimeout(400);await p.screenshot({path:'/tmp/e.png'});await p.keyboard.press('Enter');await p.waitForTimeout(300);console.log('again',await st());
 // cost of script per frame, late in the night with a full lake, GPU work not included
 console.log(await p.evaluate(()=>{cinder.step();cinder.set({pilot:autopilot(),taught:true});cinder.start(5);const S=cinder.S;S.t=300;const gl=cinder.canvases[0].getContext('webgl');gl.drawArrays=()=>{};const q=[];for(let i=0;i<900;i++){S.e.heat=.8;const t=performance.now();cinder.frame(1/60);q.push(performance.now()-t)}q.sort((a,b)=>a-b);return 'script+2D per frame ms: median '+q[450].toFixed(2)+' 99% '+q[890].toFixed(2)+' worst '+q[899].toFixed(1)+' foes '+S.foes.length}));
});
