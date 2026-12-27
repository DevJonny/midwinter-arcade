// Keeps the arcade working without a connection. site/offline.js fills in the two lists below.
// With a connection everything comes from the network, so an update shows straight away, and a copy is kept.
// The front page asks for the smaller games to be kept once the arcade is installed. The C# ones are kept when opened.
const BUILD = '/*BUILD*/', STOCK = [/*STOCK*/], FRAMEWORK = new Set([/*FRAMEWORK*/]);
const CACHE = 'midwinter-arcade', SHELL = ['offline.html', 'style.css', 'fonts/limelight-latin-400-normal.woff2', 'fonts/familjen-grotesk-latin-400-normal.woff2', 'fonts/familjen-grotesk-latin-600-normal.woff2'];
const home = self.registration.scope, FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];
const PATIENCE = 5000;                                      // how long to wait for a bad connection when there is a copy
const at = path => new URL(path, home).href, plain = url => url.split(/[?#]/)[0];

async function keep(names) {
  const cache = await caches.open(CACHE);
  await Promise.all(names.map(async n => { const r = await fetch(at(n), { cache: 'no-cache' }); if (!r.ok) throw Error(`${r.status} ${n}`); await cache.put(at(n), r); }));
}
async function stock() {
  const cache = await caches.open(CACHE), mark = await cache.match(at('stocked')); if (mark && await mark.text() === BUILD) return;
  for (let i = 0; i < STOCK.length; i += 4) await keep(STOCK.slice(i, i + 4));
  await cache.put(at('stocked'), new Response(BUILD));
}
// A C# program whose compiled files have changed is dropped whole, so that old and new are never mixed.
// If its new version has already been opened, which is what usually brings this worker, only the old files go.
async function tidy() {
  const cache = await caches.open(CACHE), keys = (await cache.keys()).map(r => r.url).filter(u => u.startsWith(home)), stale = new Set();
  for (const u of keys) { const p = u.slice(home.length), i = p.indexOf('/_framework/'); if (i > 0 && !FRAMEWORK.has(p)) stale.add(at(p.slice(0, i + 1))); }
  for (const s of stale) {
    const mine = keys.filter(u => u.startsWith(s)), old = mine.filter(u => u.includes('/_framework/') && !FRAMEWORK.has(u.slice(home.length)));
    const list = await (await cache.match(s + '_framework/dotnet.js'))?.text(), fresh = list && !old.some(u => list.includes(u.split('/').pop()));       // dotnet.js names the files it needs
    await Promise.all((fresh ? old : mine).map(u => cache.delete(u)));
  }
}

addEventListener('install', e => { skipWaiting(); e.waitUntil(keep(SHELL)); });
addEventListener('activate', e => e.waitUntil(tidy().then(() => clients.claim())));
addEventListener('message', e => { if (e.data === 'stock') e.waitUntil(stock().catch(x => console.warn('not all kept yet:', x.message))); });

addEventListener('fetch', e => {
  const q = e.request, url = plain(q.url), font = FONTS.some(f => url.startsWith(f));
  if (q.method !== 'GET' || q.headers.has('range') || !font && (!url.startsWith(home) || /\.(mp4|pdf|zip|gb|cs|txt)$|\/git-dig\/git-dig$/.test(url))) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = font ? q.url : url, copy = await cache.match(key);
    const fetched = async () => { const r = await fetch(q); if (r.status === 200 || font && r.type === 'opaque') e.waitUntil(cache.put(key, r.clone()).catch(() => { })); return r; };
    if (copy && (font || /\/_framework\/.*\.[a-z0-9]{8,}\.\w+$/.test(url))) return copy;      // these names change whenever the contents do
    if (!copy) return fetched().catch(async x => { if (q.mode !== 'navigate') throw x; return await cache.match(at('offline.html')) || Response.error(); });
    const net = fetched().then(r => r.status >= 500 ? copy : r).catch(() => copy);
    return Promise.race([net, new Promise(r => setTimeout(r, PATIENCE, copy))]);
  })());
  // the page may be given its copy before the network answers, and the answer is still worth keeping
});
