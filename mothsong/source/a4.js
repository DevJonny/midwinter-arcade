// real mouse play: solve tune 1 by hand, wrong try first, drag, undo, right-click, hint, share round trip, keyboard
require('./shot.js')(async (p,b)=>{
 const xy=(c)=>p.evaluate(c=>{const q=mothsong.spot(c%9,c/9|0);return[q.x,q.y-4]},c);const cell=c=>p.evaluate(c=>mothsong.state.cells[c],c);const say=()=>p.textContent('#say');
 await p.mouse.click(...await xy(13));console.log('planted',await cell(13));await p.click('#btnPlay');await p.waitForTimeout(5200);console.log(await say());
 let a=await xy(13),z=await xy(11);await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(a[0]-40,a[1],{steps:3});await p.mouse.move(...z,{steps:4});await p.mouse.up();console.log('dragged',await cell(13),await cell(11));
 if(await cell(11)!==3){await p.mouse.click(...z)}console.log('turned',await cell(11));
 await p.click('#btnPlay');await p.waitForTimeout(5200);console.log(await say());
 await p.click('#btnUndo');console.log('undo',await cell(11),await cell(13));await p.click('#btnRedo');console.log('redo',await cell(11));
 await p.mouse.click(...z,{button:'right'});console.log('lifted',await cell(11));await p.click('#btnHint');console.log(await say());
 await p.focus('#stage');await p.keyboard.press('ArrowUp');await p.keyboard.press('ArrowRight');await p.keyboard.press('Enter');console.log('keyboard planted 41 fixed?',await cell(41),await p.textContent('#live'));
 await p.mouse.click(...await xy(38));console.log(await say(),await cell(38));
 await p.click('#btnFree');const l=await p.evaluate(()=>{const q=mothsong.lampSpot(12);return[q.x,q.y-4]});const n=()=>p.evaluate(()=>mothsong.state.lanterns.join());console.log('lamps',await n());await p.mouse.click(...l);console.log(await n());
 await p.click('#btnGrow');await p.waitForTimeout(1200);console.log('surprise playing',await p.evaluate(()=>!!mothsong.state.run));
 await p.click('#btnShare');const link=await p.inputValue('#linkGarden');const f=()=>p.evaluate(()=>[...mothsong.state.cells].join('')+[...mothsong.state.lanterns].sort((a,b)=>a-b));const was=await f();await p.click('#dlgShare [data-shut]');await p.click('#btnClear');await p.click('#btnShare');await p.fill('#linkIn',link);await p.click('#btnOpen');console.log('link round trip',was===await f());
 await p.click('#btnShare');await p.fill('#linkIn','garden-<img src=x>');await p.click('#btnOpen');console.log(await p.textContent('#openSay'));
 await p.reload();await p.waitForTimeout(400);console.log('kept after reload',was===await f());
});
