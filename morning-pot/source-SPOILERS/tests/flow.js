// Streak over several days, hints, taking letters back, saving part-way, the share text. node flow.js
const { chromium } = require('playwright'); const path = require('path'), A = require('assert'), DATA = require('../data.json');
(async () => {
  // Served over http: Chromium can lose a localStorage write between two file:// pages.
  const srv = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(require('fs').readFileSync(path.resolve(__dirname, '../../morning-pot.html'))); }).listen(0), URL0 = 'http://localhost:' + srv.address().port + '/';
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 412, height: 780 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.__now = +new Date(2026, 11, 23 + +location.search.slice(1), 9); if (!localStorage.morningpot) localStorage.morningpot = '{"seen":1,"eds":{}}'; });
  const go = n => p.goto(URL0 + '?' + n), T = s => p.textContent(s);
  const key = k => p.click(`.key:not(:disabled):text-is("${k}")`), fix = async (D, i) => { await p.locator('.story').nth(i).locator(`button.w:text-is("${D.q[i].a}")`).click(); await key(D.q[i].L); };
  const solve = async n => { const D = DATA[n - 1]; for (let i = 0; i < D.q.length; i++) await fix(D, i); for (const x of D.w) await key(x); };
  await go(1); await solve(1); A.match(await T('.panel'), /1 day in a row/); await p.click('.btns .main'); await p.waitForTimeout(50); console.log(await p.evaluate(() => navigator.clipboard.readText()));
  await go(2); const D = DATA[1]; await p.click('#hint'); A.match(await T('#msg'), /Look again/); await p.click('#hint'); A.match(await T('#msg'), /has lost its/); await key(D.q[0].L); await fix(D, 1); await go(2); A.equal(await p.locator('.story.done').count(), 2);
  for (let i = 2; i < D.q.length; i++) await fix(D, i);
  for (let k = 0; k < D.w.length; k++) await p.locator('.key:not(:disabled)').first().click(); // jumbled order is wrong
  A.match(await T('#msg'), /not what happened/); await p.locator('.gap .full').last().click(); await p.click('#hint'); await p.click('#hint'); for (const x of D.w.slice(2)) await key(x);
  A.match(await T('.panel'), /4 hints, 1 smudge/); A.match(await T('.panel'), /2 days in a row/); await p.click('.btns button:nth-child(2)'); A.equal(await p.locator('.fix:visible').count(), 0);
  await go(4); await solve(4); A.match(await T('.panel'), /1 day in a row/); await p.click('.btns button:nth-child(3)'); A.match(await T('.nums'), /3finished.*2clean.*1days in a row2best/); await p.click('.cal button[aria-label^="26 December"]'); await solve(3); A.match(await T('.panel'), /back issue/);
  await go(124); A.equal(await p.locator('.story').count(), DATA[0].q.length); // the run starts again when it ends
  for (let k = 0; k < 14; k++) { await p.click('#hint'); } console.log('ok', errs); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
