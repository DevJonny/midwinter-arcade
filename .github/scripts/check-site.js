// Serves the built site from a subfolder, follows every local link and opens every page.
// Usage: node check-site.js <site folder> [folder for screenshots]
const { chromium } = require('playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]), shots = process.argv[3], base = '/some/where/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };
const server = http.createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let p = path.join(root, u.slice(base.length));
  if (!u.startsWith(base)) { r.writeHead(404); return r.end(); }
  if (u.endsWith('/')) p = path.join(p, 'index.html');
  fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); });
});
server.listen(0, async () => {
  const home = `http://localhost:${server.address().port}${base}`, bad = [], seen = new Set([home]), queue = [home];
  const browser = await chromium.launch(process.env.CI ? { channel: 'chrome' } : {});
  const visit = async url => {
    for (const [size, options] of Object.entries({ desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } })) {
      const context = await browser.newContext(options), page = await context.newPage(), name = url.slice(home.length) || 'front';
      page.on('pageerror', e => bad.push(`${name} on ${size}: ${e.message}`));
      page.on('response', r => { if (r.status() >= 400 && r.url().startsWith(home)) bad.push(`${name}: ${r.status()} ${r.url()}`); });
      await page.goto(url, { waitUntil: 'load' }); await page.waitForTimeout(1500);
      // the C# programs take a moment to load, and are ready once they have drawn something
      if (await page.$('link[href$="terminal/terminal.css"]')) await page.waitForFunction(() => window.terminal && document.getElementById('card').hidden && terminal.text().trim(), null, { timeout: 60000 }).catch(() => bad.push(`${name} on ${size}: never started`));
      const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (wide > 1) bad.push(`${name} on ${size}: scrolls sideways by ${wide}px`);
      if (shots) await page.screenshot({ path: path.join(shots, `${name.replace(/\W+/g, '_')}-${size}.png`), fullPage: name === 'front' || !!(await page.$('.room')) });
      const links = await page.evaluate(() => document.querySelector('link[href$="style.css"]') && !document.querySelector('#app') ? [...document.querySelectorAll('a[href],video[src]')].map(a => a.href || a.src) : []);
      for (const l of links.map(l => l.split('#')[0])) {
        if (!l.startsWith(home) || seen.has(l)) continue;
        seen.add(l);
        if (l.endsWith('/')) queue.push(l); else { const r = await context.request.get(l); if (!r.ok()) bad.push(`${name} links to a missing ${l.slice(home.length)}`); }
      }
      await context.close();
    }
  };
  while (queue.length) await Promise.all(queue.splice(0, 3).map(visit));
  await browser.close(); server.close();
  console.log(`${seen.size} addresses checked`); bad.forEach(b => console.log('PROBLEM', b)); process.exitCode = bad.length ? 1 : 0;
});
