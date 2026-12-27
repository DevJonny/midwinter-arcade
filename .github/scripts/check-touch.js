// Checks how the browser terminal answers fingers, with a stand-in for the C# program.
// Usage: node check-touch.js <site folder>
const { chromium } = require('playwright-core');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2]), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' }, bad = [];
// Says hello again whenever its size changes, and when it is sent a ? it offers different buttons.
const program = `let io; const web = { Restore() {}, Resize() { io.write('\\x1b[1;1Hhello'); }, Feed(s) { if (s === '?') io.scene('any', ''); } };
const run = { setModuleImports: (_, m) => io = m, getAssemblyExports: async () => ({ Web: web }), getConfig: () => ({ mainAssemblyName: 'x' }), runMain: () => { io.write('hello'); io.scene('night', ''); return new Promise(() => {}); } };
export const dotnet = { withModuleConfig: () => dotnet, withEnvironmentVariable: () => dotnet, create: async () => run };`;
const server = http.createServer((q, r) => {
  let p = path.join(root, new URL(q.url, 'http://x').pathname); if (p.endsWith(path.sep)) p += 'index.html'; const stand = p.endsWith('dotnet.js');
  fs.readFile(p, (e, d) => { r.writeHead(e && !stand ? 404 : 200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(stand ? program : e ? '' : d); });
});
const ok = (yes, what, got) => { console.log(yes ? 'ok     ' : 'PROBLEM', what, yes ? '' : JSON.stringify(got)); if (!yes) bad.push(what); };
server.listen(0, async () => {
  const browser = await chromium.launch(process.env.CI ? { channel: 'chrome' } : {}), context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await context.addInitScript(() => { window.sent = []; const post = Worker.prototype.postMessage; Worker.prototype.postMessage = function (m) { if (m.length === 1) sent.push(m[0]); return post.apply(this, arguments); }; });
  const open = async id => {
    const page = await context.newPage(); await page.goto(`http://localhost:${server.address().port}/${id}/`); await page.waitForFunction(() => window.terminal && terminal.text().includes('hello')); await page.waitForTimeout(300);
    page.sent = () => page.evaluate(() => sent.splice(0)); await page.sent();
    page.finger = (kind, id, x, y) => page.evaluate(([kind, id, x, y]) => { document.getElementById('cells').dispatchEvent(new PointerEvent('pointer' + kind, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, button: kind === 'move' ? -1 : 0, bubbles: true, cancelable: true })); }, [kind, id, x, y]);
    return page;
  };
  let p = await open('light-fingers');
  const box = await p.locator('#pad .cross button').nth(1).boundingBox(), cdp = await context.newCDPSession(p), touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }]); await p.waitForTimeout(900); let got = await p.sent(); ok(got.length >= 2 && got.every(k => k === '\x1b[1;2D'), 'holding an arrow repeats it', got);
  await p.evaluate(() => terminal.send('?')); await p.waitForTimeout(700); await touch('touchEnd', []); await p.sent(); await p.waitForTimeout(1200); got = await p.sent(); ok(!got.length, 'and it stops when other buttons take its place', got); await p.close();

  for (const [id, wheel] of [['overhead', false], ['paternoster', true]]) {
    p = await open(id); const down = '\x1b[<0;';
    await p.finger('down', 1, 150, 200); await p.finger('up', 1, 150, 200); got = await p.sent(); ok(got.length === 2 && got[0].startsWith(down) && got[0].endsWith('M') && got[1].endsWith('m'), `${id}: a tap is a click`, got);
    await p.finger('down', 1, 150, 200); await p.finger('move', 1, 150, 300); await p.finger('up', 1, 150, 300); got = await p.sent();
    if (wheel) ok(got.length > 1 && got.every(k => k.startsWith('\x1b[<64;')), `${id}: a drag scrolls`, got); else ok(got.length === 3 && got[0].startsWith(down) && got[1].startsWith('\x1b[<32;') && got[2].endsWith('m'), `${id}: a drag drags`, got);
    await p.finger('down', 1, 150, 200); await p.finger('down', 2, 150, 300); await p.finger('move', 2, 150, 380); got = await p.sent(); ok(got.length && got.every(k => k.startsWith('\x1b[<64;')), `${id}: a pinch only zooms`, got);
    await p.finger('up', 2, 150, 380); await p.finger('move', 1, 152, 203); await p.finger('move', 1, 150, 240); await p.finger('up', 1, 150, 240); got = await p.sent(); ok(!got.length, `${id}: and the finger left behind does nothing`, got); await p.close();
  }
  await browser.close(); server.close(); console.log(bad.length ? `${bad.length} problems` : 'no problems'); process.exitCode = bad.length ? 1 : 0;
});
