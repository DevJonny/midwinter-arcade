// Plays every edition through the real buttons and checks nothing overflows. node play.js [width] [height]
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const [W, H] = [+process.argv[2] || 412, +process.argv[3] || 780], b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, hasTouch: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const DATA = require('../data.json');
  await p.addInitScript(() => { window.__now = +new Date(2026, 11, 23 + +location.search.slice(1), 9); if (!localStorage.morningpot) localStorage.morningpot = JSON.stringify({ seen: 1, eds: {} }); });
  let small = [], scroll = 0;
  for (let n = +process.argv[4] || 1; n <= DATA.length; n += +process.argv[5] || 1) {
    await p.goto('file://' + path.resolve(__dirname, '../../morning-pot.html') + '?' + n); await p.evaluate(() => document.fonts.ready);
    const D = DATA[n - 1];
    const m = await p.evaluate(() => { const n = document.getElementById('news'); return [parseFloat(n.style.fontSize), n.scrollHeight - n.clientHeight, document.documentElement.scrollWidth - innerWidth]; });
    if (m[0] < 21) small.push([n, m[0]]); if (m[1] > 1) scroll++; if (m[2] > 0) errs.push('wide ' + n);
    const r = await p.evaluate(D => {
      const $ = s => [...document.querySelectorAll(s)], bad = [];
      for (let i = 0; i < D.q.length; i++) {
        const h = D.q[i], st = $('.story')[i], w = [...st.querySelectorAll('button.w')].filter(x => x.textContent.split(/-/).includes(h.a));
        if (w.length !== 1) { bad.push(['word', h.a, w.length]); } (w[0] || {}).click && w[0].click();
        const L = h.a.length > h.b.length; const keys = $('#keys .key');
        const k = keys.find(k => k.textContent.toLowerCase() === h.L); k.click();
        if (!$('.story')[i].classList.contains('done')) bad.push(['not done', h.a]);
        const got = $('.story')[i].querySelector('p').textContent;
      }
      for (const c of D.w) { const k = $('#keys .key').find(k => !k.disabled && k.textContent === c); k ? k.click() : bad.push(['tile', c]); }
      if (!document.querySelector('.panel h2') || document.querySelector('.panel h2').textContent !== 'A clean proof') bad.push('no win');
      const n = document.getElementById('news'); return { bad, sc: n.scrollHeight - n.clientHeight, txt: (document.querySelector('.panel p') || {}).textContent };
    }, D);
    if (r.bad.length) errs.push([n, JSON.stringify(r.bad)]); if (r.sc > 1) scroll++; if (n === DATA.length) console.log(r.txt);
  }
  console.log({ W, H, errs, small: small.length, scroll }); await b.close();
})();
