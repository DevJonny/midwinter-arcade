// Installing the arcade as an app, and keeping the games for when there is no connection.
(() => {
  const button = document.getElementById('install'), sheet = document.getElementById('how'), inside = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const stock = () => navigator.serviceWorker?.ready.then(r => { navigator.storage?.persist?.(); r.active.postMessage('stock'); });
  navigator.serviceWorker?.register('sw.js').catch(e => console.warn('offline copies are off:', e.message));
  if (inside) return stock();
  let ask = null; button.hidden = false;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });
  addEventListener('appinstalled', () => { button.hidden = true; stock(); });
  const agent = navigator.userAgent, kind = /iPhone|iPad/.test(agent) || /Mac/.test(agent) && navigator.maxTouchPoints > 1 ? 'ios' : /Android/.test(agent) ? 'android' : 'desk';
  // Chrome only offers its own prompt after half a minute or so, and other browsers never do. Until then, say where to find it.
  button.onclick = async () => {
    if (ask) { const a = ask; ask = null; a.prompt(); return; }
    for (const p of sheet.querySelectorAll('[data-for]')) p.hidden = p.dataset.for !== kind;
    sheet.showModal();
  };
})();
