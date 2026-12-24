const {chromium}=require('playwright');const E=require('./engine.js'),S=require('./seeds.json');
(async()=>{const b=await chromium.launch();const g=await b.newPage({viewport:{width:1440,height:820}});g.on('pageerror',e=>console.log('ERR',e.stack));g.on('console',m=>m.type()==='error'&&console.log(m.text()));
await g.goto('file://'+__dirname+'/../here-be-liars.html');await g.waitForTimeout(2600);await g.screenshot({path:'b1.png'});
g.setDefaultTimeout(4000);const cell=async i=>{const r=await g.locator(`[data-c="${i}"]`).boundingBox();return [r.x+r.width/2,r.y+r.height/2]};
async function solve(drag){const p=await g.evaluate(()=>({t:__game.P.truth,at:__game.P.at,l:__game.P.lms}));
 for(let t=0;t<p.t.length;t++)await g.click(`[data-f="${t},${p.t[t]}"]`);
 for(let k=0;k<p.l.length;k++){const [x,y]=await cell(p.at[k]);if(drag){await g.hover(`[data-l="${p.l[k]}"]`);await g.mouse.down();await g.mouse.move(x-30,y-30,{steps:3});await g.mouse.move(x,y);await g.mouse.up()}else{await g.click(`[data-l="${p.l[k]}"]`);await g.mouse.click(x,y)}}
 const bad=await g.locator('.tick.n').count(),good=await g.locator('.tick.y').count(),said=await g.locator('[data-s]').count();
 return `${good}/${said} ticks, ${bad} crosses`}
for(let n=0;n<12;n++){const s=await solve(n%2);if(n===11){await g.mouse.move(700,5);await g.screenshot({path:'b2.png'})}await g.click('#done');const d=await g.evaluate(()=>__game.G.done);console.log('run',n+1,s,'sealed',d);if(n===5||n===11){await g.waitForTimeout(5200);await g.screenshot({path:`b${n}.png`})}if(n<11)await g.click('#next')}
// hints alone must finish an island
let worst=0,fail=0;const N=60;for(let d=0;d<N;d++){const r=await g.evaluate(d=>{__game.go('day',d);let k=0;while(k++<150){document.querySelector('#hint').click();if(document.querySelector('#say').textContent.startsWith('You have everything'))break}document.querySelector('#done').click();return [k,!!__game.G.done,document.querySelector('#say').textContent]},d);worst=Math.max(worst,r[0]);if(!r[1]){fail++;console.log(d,r)}}
console.log('hint-only dailies',N,'fail',fail,'most hints',worst);
// the page makes the same dailies the checker proved
const pg=await g.evaluate(()=>__game.P&&Array.from({length:400},(_,d)=>{const p=makePuzzle(50000000+d*5000+window.__S[d],WEEK[(3+d)%7]);return p?p.at+'|'+p.truth:null}).join(';')).catch(()=>null);
await g.evaluate(s=>{window.__S=s},S.day);const pg2=await g.evaluate(()=>Array.from({length:400},(_,d)=>{const p=makePuzzle(50000000+d*5000+window.__S[d],WEEK[(3+d)%7]);return p?p.at+'|'+p.truth:null}));
const nd=S.day.map((s,d)=>{const p=E.makePuzzle(50000000+d*5000+s,E.WEEK[(3+d)%7]);return p.at+'|'+p.truth});console.log('daily same in Chrome and node',pg2.every((x,i)=>x===nd[i]));
await g.click('#m-new');for(const l of [0,1,2]){const t=Date.now();await g.click(`[data-new="${l}"]`);await g.waitForFunction(l=>__game.P.kind==='new'&&__game.P.n.level===l&&!document.querySelector('#say').textContent.startsWith('Sail'),l);console.log('uncharted',l,Date.now()-t,'ms',await solve(1))}
// keyboard, undo, pencil
await g.evaluate(()=>__game.go('run',4));await g.click('#clear').catch(()=>{});await g.reload();console.log('reload keeps',await g.evaluate(()=>[__game.P.kind,__game.P.n,__game.G.done]));
await g.evaluate(()=>__game.go('day',3));await g.keyboard.press('Escape');await g.click('#clear');await g.keyboard.press('1');await g.keyboard.press('ArrowRight');await g.keyboard.press('Enter');console.log('kb',await g.evaluate(()=>JSON.stringify(__game.G.pos)));await g.keyboard.press('z');console.log('undo',await g.evaluate(()=>JSON.stringify(__game.G.pos)));
for(const [w,h,n] of [[720,900,'c720'],[390,844,'c390']]){await g.setViewportSize({width:w,height:h});await g.evaluate(()=>{__game.go('day',4);scrollTo(0,0)});await g.waitForTimeout(2500);await g.screenshot({path:n+'.png'});await g.mouse.wheel(0,500);await g.waitForTimeout(300);await g.screenshot({path:n+'b.png'});console.log(w,'overflow',await g.evaluate(()=>document.documentElement.scrollWidth-innerWidth))}
await b.close()})()
