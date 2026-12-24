const { chromium } = require('playwright'); const path = require('path'), out = process.argv[2] || '/tmp/pot'; require('fs').mkdirSync(out, { recursive: true });
(async () => { const DPR = +process.argv[3] || 1;
  const b = await chromium.launch(), url = 'file://' + path.resolve(__dirname, '../../morning-pot.html');
  const open = async (o, seen, day = 24) => { const c = await b.newContext({ viewport: { width: 412, height: 780 }, deviceScaleFactor: DPR, ...o }), p = await c.newPage(); await p.addInitScript(`window.__now=+new Date(2026,11,${day},9);${seen ? "localStorage.morningpot=localStorage.morningpot||JSON.stringify({seen:1,eds:{}})" : ''}`); await p.goto(url); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(100); return p; };
  let p = await open({}, 0); await p.screenshot({ path: out + '/1teach.png' }); await p.click('#tp'); await p.click('.key:text-is("s")'); await p.waitForTimeout(200); await p.screenshot({ path: out + '/2drop.png' }); await p.waitForTimeout(2500);
  p = await open({}, 1, 23); // practice edition
  const q = [['care', 's'], ['pain', 't'], ['arts', 'w'], ['vanish', 'r'], ['muse', 'a']];
  await p.click('.w:text-is("Magician")'); await p.click('.key:text-is("s")');
  for (const [w, k] of q.slice(0, 3)) { await p.click(`.w:text-is("${w}")`); await p.click(`.key:text-is("${k}")`); } await p.waitForTimeout(700); await p.click('.w:text-is("vanish")'); await p.screenshot({ path: out + '/3mid.png' });
  await p.click('.key:text-is("r")'); await p.click('.w:text-is("muse")'); await p.click('.key:text-is("a")'); await p.waitForTimeout(900); for (const c of 'STR') await p.click(`.key:not(:disabled):text-is("${c}")`); await p.screenshot({ path: out + '/4stop.png' });
  for (const c of 'AW') await p.click(`.key:not(:disabled):text-is("${c}")`); await p.waitForTimeout(400); await p.screenshot({ path: out + '/5win.png' });
  await p.click('#bHelp'); await p.screenshot({ path: out + '/6help.png' });
  p = await open({ colorScheme: 'dark', viewport: { width: 360, height: 640 } }, 1, 27); await p.screenshot({ path: out + '/7dark.png' });
  p = await open({}, 1, 100); await p.click('#bBack'); await p.waitForTimeout(100); await p.screenshot({ path: out + '/8back.png' });
  p = await open({}, 1, 122); await p.click('.w >> nth=4'); await p.screenshot({ path: out + '/9april.png' });
  p = await open({ viewport: { width: 1100, height: 800 } }, 1, 26); await p.screenshot({ path: out + '/10wide.png' });
  await b.close();
})();
