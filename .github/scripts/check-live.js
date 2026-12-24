// Opens the published Skerrylight, starts a night and checks that the clock moves. Then checks that the
// other C# programs start and answer a key.
// Usage: node check-live.js <url>
const { chromium } = require('playwright-core');

(async () => {
  const url = new URL('skerrylight/', process.argv[2]).href;
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('page error:', e.message));
  page.on('response', r => { if (r.status() >= 400) console.log(r.status(), r.url()); });
  await page.goto(url);
  await page.waitForSelector('#app[data-mode="title"]', { timeout: 60000 });
  console.log('title screen:', await page.textContent('#tonight'));
  await page.click('#tonight');
  const before = await page.textContent('#clock');
  await page.waitForFunction(t => document.getElementById('clock').textContent !== t, before, { timeout: 30000 });
  console.log('night running:', before, 'to', await page.textContent('#clock'), 'mode', await page.getAttribute('#app', 'data-mode'));
  for (const [id, key] of [['light-fingers', '?'], ['paternoster', '\r'], ['overhead', '?'], ['backtrack', '\r']]) {
    await page.goto(new URL(id + '/', process.argv[2]).href);
    await page.waitForFunction(() => window.terminal && document.getElementById('card').hidden && terminal.text().trim(), null, { timeout: 60000 });
    const first = await page.evaluate(() => terminal.text()); await page.evaluate(k => terminal.send(k), key);
    await page.waitForFunction(t => terminal.text() !== t, first, { timeout: 15000 }); console.log(id, 'runs');
  }
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
