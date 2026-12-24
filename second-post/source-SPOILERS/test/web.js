// The page in a real browser: does it start, take keys and touches, save, and play the whole round the same as SameBoy did?
const {chromium}=require('playwright'), fs=require('fs');
(async()=>{ const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}); const url='file://'+__dirname+'/../build/second-post.html';
 const p=await b.newPage({viewport:{width:1280,height:800}}); const errs=[]; p.on('pageerror',e=>errs.push(e.message)); p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
 await p.goto(url); await p.waitForTimeout(500); await p.screenshot({path:'/tmp/w0.png'}); await p.click('#power'); await p.waitForTimeout(3500); await p.screenshot({path:'/tmp/w1.png'}); console.log('errors so far',errs);
 await p.keyboard.press('Enter',{delay:80}); await p.waitForTimeout(1800);
 const rd=a=>p.evaluate(a=>sp.M._emulator_read_mem(sp.e,a),a); const sym={}; for(const l of fs.readFileSync(__dirname+'/../build/second-post.sym','utf8').split('\n')){const m=l.match(/^..:(....) (\S+)$/);if(m)sym[m[2]]=parseInt(m[1],16);}
 console.log('after Start, words are showing:',await rd(sym.wBox)===1);
 for(let i=0;i<60&&!(await rd(sym.wShow));i++) await p.keyboard.press('KeyX',{delay:140}); await p.waitForTimeout(900); for(let i=0;i<9&&await rd(sym.wBox);i++){await p.keyboard.press('KeyX',{delay:140});await p.waitForTimeout(150);}
 await p.keyboard.press('ArrowRight',{delay:60}); await p.waitForTimeout(300); await p.keyboard.press('KeyZ',{delay:60}); await p.waitForTimeout(600); console.log('x',await rd(sym.wX),'lamp',await rd(sym.wLamp)); await p.screenshot({path:'/tmp/w2.png'});
 await p.waitForTimeout(800); await p.reload(); await p.click('#power'); await p.waitForTimeout(3500); await p.screenshot({path:'/tmp/w3.png'}); console.log('a saved place is offered:',await p.evaluate(()=>!!localStorage.getItem('second-post-save')));
 const q=await b.newPage({viewport:{width:390,height:780},hasTouch:true,isMobile:true,deviceScaleFactor:2}); await q.goto(url); await q.tap('#power'); await q.waitForTimeout(3000); await q.screenshot({path:'/tmp/w4.png'}); console.log('phone overflow',await q.evaluate(()=>document.documentElement.scrollWidth-innerWidth));
 // replay
 const R=JSON.parse(fs.readFileSync('/tmp/replay.json')); const x=await b.newContext(); const r=await x.newPage(); await r.goto(url); await r.evaluate(()=>{window.sp0=1}); await r.click('#power'); await r.waitForFunction(()=>window.sp); 
 const out=await r.evaluate(R=>{ sp.hold=true; localStorage.clear(); const {M}=sp; 
   // a fresh cartridge
   const e=sp.e; const F=70224; let t=M._emulator_get_ticks_f64(e); const names=['right','left','up','down','A','B','select','start'];
   const step=()=>{t+=F;spUntil(t)}; if(M._emulator_read_mem(e,R.wBGP)===0xE4) return 'started too far'; let n=0; while(M._emulator_read_mem(e,R.wBGP)!==0xE4&&n++<3000) step();
   const c=document.getElementById('c').getContext('2d'); let same=0,diff=[],worst=0;
   for(let i=0;i<R.log.length;i++){ names.forEach((k,j)=>M['_set_joyp_'+k](e,!!(R.log[i]>>j&1))); step(); const m=R.marks[i+1]; if(m){ const d=c.getImageData(0,0,160,144).data; let bad=0; for(let j=0;j<23040;j++){const v=d[4*j],s=v>200?0:v>100?1:v>30?2:3; if(s!=m[j])bad++;} bad?diff.push([i+1,bad]):same++; worst=Math.max(worst,bad);} }
   return {pictures:Object.keys(R.marks).length,same,diff:diff.slice(0,12),worst,title:M._emulator_read_mem(e,R.wBGP).toString(16)}; },R);
 console.log('whole round replayed:',JSON.stringify(out)); await r.screenshot({path:'/tmp/w5.png'}); console.log('errors',errs); await b.close(); })();
