// Checks that the built site can be installed, and that its games open with the connection gone.
// Usage: node check-offline.js <site folder>
const { chromium } = require('playwright-core');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const root = path.resolve(process.argv[2]), base = '/some/where/', bad = [];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
let mode = 'up', extra = '', swap = null;                   // up, down (connections refused) or stuck (never answered); swap gives a compiled file a new name, as a new version would
const server = http.createServer((q, r) => {
  if (mode === 'down') return q.socket.destroy(); if (mode === 'stuck') return;
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname); let p = path.join(root, (swap ? u.replace(swap[1], swap[0]) : u).slice(base.length)); if (u.endsWith('/')) p = path.join(p, 'index.html');
  fs.readFile(p, (e, d) => { r.writeHead(e || !u.startsWith(base) ? 404 : 200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(e ? '' : p.endsWith('.html') ? d + extra : swap && /\/(sw|dotnet)\.js$/.test(p) ? String(d).replaceAll(...swap) : d); });
});
const ok = (yes, what) => { console.log(yes ? 'ok     ' : 'PROBLEM', what); if (!yes) bad.push(what); };
server.listen(0, async () => {
  const home = `http://localhost:${server.address().port}${base}`, folder = fs.mkdtempSync(path.join(os.tmpdir(), 'arcade-'));
  const { creations } = JSON.parse(fs.readFileSync(path.join(__dirname, '../../site/creations.json'), 'utf8'));
  // installing isn't offered in the private windows that newContext makes, so this uses a real profile
  const context = await chromium.launchPersistentContext(folder, { ...(process.env.CI ? { channel: 'chrome' } : {}), viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = []; context.on('weberror', e => errors.push(e.error().message));
  const open = async (id, wait = 1200) => { const page = await context.newPage(); try { await page.goto(home + id, { waitUntil: 'load', timeout: 30000 }); await page.waitForTimeout(wait); } catch (e) { errors.push(e.message.split('\n')[0]); } return page; };
  const started = (page, id) => id === 'skerrylight/' ? page.waitForFunction(() => !document.querySelector('.blazor-error-ui') && document.fonts && performance.getEntriesByType('resource').some(r => /\.wasm/.test(r.name)), null, { timeout: 60000 }).then(() => page.waitForTimeout(3000)).then(() => true, () => false)
    : page.waitForFunction(() => window.terminal && document.getElementById('card').hidden && terminal.text().trim(), null, { timeout: 60000 }).then(() => true, () => false);

  // Chrome may have its install prompt ready at any moment, so hide the real one and try the button both ways
  await context.addInitScript(() => addEventListener('beforeinstallprompt', e => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }));
  const front = await open('');
  await front.evaluate(() => navigator.serviceWorker.ready); await front.waitForFunction(() => navigator.serviceWorker.controller);
  const cdp = await context.newCDPSession(front), manifest = await cdp.send('Page.getAppManifest'), { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  ok(!manifest.errors.length, `the manifest reads cleanly ${manifest.errors.map(e => e.message)}`);
  ok(!installabilityErrors.length, `the browser would install it ${installabilityErrors.map(e => e.errorId)}`);
  const m = JSON.parse(manifest.data);
  for (const i of [...m.icons, ...m.screenshots]) {
    const size = await front.evaluate(async src => { const i = new Image(); i.src = src; await i.decode().catch(() => { }); return `${i.naturalWidth}x${i.naturalHeight}`; }, new URL(i.src, home).href);
    if (size !== i.sizes) ok(false, `${i.src} is ${size}, not ${i.sizes}`);
  }
  for (const s of m.shortcuts) ok(fs.existsSync(path.join(root, s.url, 'index.html')), `the shortcut to ${s.name} leads somewhere`);
  await front.click('#install'); ok(await front.isVisible('dialog#how'), 'the button explains itself when the browser has no prompt ready'); await front.click('dialog .button');
  await front.evaluate(() => dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt() { window.asked = true; } })));
  await front.click('#install'); ok(await front.evaluate(() => window.asked && !document.getElementById('how').open), 'and opens the prompt when there is one');

  await front.evaluate(() => navigator.serviceWorker.controller.postMessage('stock'));
  ok(await front.evaluate(async () => {
    for (let i = 0; i < 240; i++) { if (await caches.match('stocked')) return true; await new Promise(r => setTimeout(r, 250)); } return false;
  }), 'the smaller games are kept');
  const big = creations.filter(c => c.built || c.terminal).map(c => c.id + '/'), there = big.filter(id => fs.existsSync(path.join(root, id, '_framework'))), last = there.at(-1);
  if (process.env.CI) ok(there.length === big.length, 'the C# programs are in the site');
  for (const id of there.slice(0, -1)) { const p = await open(id); ok(await started(p, id), `${id} starts with a connection`); await p.close(); }

  mode = 'down'; await context.setOffline(true); errors.length = 0;
  for (const c of creations.filter(c => c.page)) {
    const p = await open(c.id + '/'), right = (await p.content().catch(() => '')).length > 3000 && !(await p.title()).startsWith('No connection');
    ok(right && !errors.length, `${c.id}/ opens with no connection ${errors.splice(0)}`); await p.close();
  }
  for (const id of there.slice(0, -1)) { const p = await open(id); ok(await started(p, id) && !(await p.title()).startsWith('No connection'), `${id} starts with no connection ${errors.splice(0)}`); await p.close(); }
  let p = await open(''); ok(await p.locator('main a').count() > 10, 'the front page opens with no connection'); await p.close();
  for (const id of [last || 'overhead/', 'rockpool/']) {
    p = await open(id); if (id === 'overhead/' && !last) { await p.close(); continue; }
    ok((await p.title()).startsWith('No connection') && await p.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily.includes('Limelight')), `${id}, never opened, says there is no connection`);
    await p.click('.button'); ok(p.url() === home, 'and leads back to the front'); await p.close();
  }

  await context.setOffline(false); mode = 'stuck'; const t = Date.now();
  p = await open('cinderskate/', 0); ok((await p.title()).includes('Cinderskate') && Date.now() - t < 12000, `a kept game opens on a stuck connection, in ${((Date.now() - t) / 1000).toFixed(1)} s`); await p.close();
  server.closeAllConnections(); mode = 'up'; extra = '<i id="newer"></i>';
  p = await open('cinderskate/'); ok((await p.content()).includes('newer'), 'a new version shows as soon as there is a connection'); await p.close();
  mode = 'down'; p = await open('cinderskate/'); ok((await p.content()).includes('newer'), 'and is the one kept'); await p.close();
  if (there.length > 1) {                                   // the visit that brings a new version has to leave it kept, although the old one is thrown away
    server.closeAllConnections(); mode = 'up'; const id = there.find(id => id !== 'skerrylight/'), old = fs.readdirSync(path.join(root, id, '_framework')).find(f => /-web\.\w+\.wasm$/.test(f));
    swap = [old, old.replace(/\.\w+\.wasm$/, '.newversion.wasm')]; p = await open(id); await started(p, id);
    await p.evaluate(async () => { const r = await navigator.serviceWorker.ready; await r.update(); }); await p.waitForTimeout(2500); await p.close();
    const names = await front.evaluate(async () => (await (await caches.open('midwinter-arcade')).keys()).map(r => r.url)); ok(!names.some(u => u.endsWith(old)), `the old version of ${id} is dropped`);
    mode = 'down'; errors.length = 0; p = await open(id); ok(await started(p, id) && !(await p.title()).startsWith('No connection'), 'and the new one starts with no connection'); await p.close();
  }
  await context.close(); server.closeAllConnections(); server.close(); fs.rmSync(folder, { recursive: true, force: true });
  console.log(bad.length ? `${bad.length} problems` : 'no problems'); process.exitCode = bad.length ? 1 : 0;
});
