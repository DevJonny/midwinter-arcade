// Opens the published game, starts a night and checks that the clock moves.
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
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
