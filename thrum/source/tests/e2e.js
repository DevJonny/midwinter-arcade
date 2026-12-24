const {chromium}=require('playwright');const assert=require('assert');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const errs=[];
const x=await b.newContext({viewport:{width:1100,height:760},reducedMotion:'reduce',acceptDownloads:true});await x.grantPermissions(['clipboard-read','clipboard-write']);const p=await x.newPage();p.on('pageerror',e=>errs.push(e.stack));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
const url='file://'+__dirname+'/../../thrum.html';await p.goto(url);await p.waitForTimeout(1500);const val=()=>p.$eval('#code',e=>e.value);
await p.evaluate(()=>thrum.open(SAMPLES[1],false));
const n=(await p.$$('#hl .n'))[0],bb=await n.boundingBox();await p.mouse.move(bb.x+4,bb.y+8);await p.mouse.down();await p.mouse.move(bb.x+30,bb.y+8,{steps:3});await p.mouse.move(bb.x+50,bb.y+8,{steps:3});await p.mouse.up();
let v=await val();console.log('scrub',v.split('\n')[1]);assert(/black 9 /.test(v));await p.click('#undo');v=await val();assert(/black 4 /.test(v),'one undo per drag: '+v);
// click on number places caret, type
const n2=await (await p.$$('#hl .n'))[1].boundingBox();await p.mouse.click(n2.x+n2.width-1,n2.y+8);await p.keyboard.type('2');v=await val();console.log('typed',v.split('\n')[1]);assert(/bone 42/.test(v));await p.keyboard.press('Control+z');assert(/bone 4\n/.test(await val()));
await p.keyboard.press('Alt+ArrowUp');assert(/bone 5\n/.test(await val()));
// dye shelf
const at=(await val()).indexOf('bone')+2;await p.$eval('#code',(e,a)=>{e.focus();e.setSelectionRange(a,a);e.dispatchEvent(new Event('click'))},at);assert(await p.isVisible('#dyes'));await p.click('#dyes [data-k=jade]');assert(/jade 5/.test(await val()));await p.screenshot({path:'e1.png'});await p.keyboard.press('Escape');
// link
await p.click('#share');await p.waitForTimeout(300);const link=await p.evaluate(()=>navigator.clipboard.readText());console.log(link.slice(-90),link.length);assert(/#c-[0-9A-Za-z]+$/.test(link));
const q=await x.newPage();q.on('pageerror',e=>errs.push(e.stack));await q.goto('file://'+__dirname+'/../../thrum.html#'+link.split('#')[1]);await q.waitForTimeout(1200);assert.equal(await q.$eval('#code',e=>e.value),await val());await q.goto(url+'#c-zzzz');await q.waitForTimeout(500);await q.close();
// every sample, every try both ways, every word, dreams
console.log(await p.evaluate(async()=>{const bad=[];for(const s of [...SAMPLES,...thrum.WORDS.map(w=>({name:w[0],code:w[2]}))]){thrum.open(s,false);if(thrum.cloth.notes.length)bad.push([s.name,thrum.cloth.notes[0].text]);const k=(s.tries||[]).length;for(let i=0;i<k;i++){const g=()=>document.querySelectorAll('#tries button')[i];g().click();if(document.querySelector('#code').value===s.code||!g().classList.contains('on'))bad.push([s.name,i,'no change']);if(thrum.cloth.notes.length)bad.push([s.name,i,thrum.cloth.notes[0].text]);g().click();if(document.querySelector('#code').value!==s.code)bad.push([s.name,i,'not undone'])}}
 let inf=0;for(let i=0;i<1500;i++){const d=thrum.dream(),c=Thrum.weave(d);if(c.notes.length)bad.push([d,c.notes[0].text]);if(Math.max(c.report.warpFloat,c.report.weftFloat)===Infinity)inf++}
 for(let i=0;i<200;i++){const t=SAMPLES[i%16].code+' é "x" '+i;if(await thrum.unpack('#'+await thrum.pack(t))!==t)bad.push('pack')}return JSON.stringify({bad,inf})}));
await p.evaluate(()=>thrum.open(SAMPLES[12],false));await p.click('#save');const [dl]=await Promise.all([p.waitForEvent('download',{timeout:60000}),p.click('#sizes button:nth-child(3)')]);await dl.saveAs('phone.jpg');console.log(dl.suggestedFilename());await p.waitForTimeout(300);
const [d2]=await Promise.all([p.waitForEvent('download'),p.click('#sizes button:last-child')]);await d2.saveAs('t.wif');await p.click('#nosave');
await p.evaluate(()=>thrum.open(SAMPLES[4],false));await p.click('#keep');await p.waitForTimeout(800);await p.reload();await p.waitForTimeout(1500);console.log(await p.$eval('#book button',e=>e.textContent),await p.$eval('#name',e=>e.textContent));await p.click('#drape');await p.waitForTimeout(2500);await p.screenshot({path:'e2.png'});
console.log(errs.join('\n')||'no page errors');await b.close()})().catch(e=>{console.error(e);process.exit(1)})
