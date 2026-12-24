// Joins shell.html, game.js, the fonts and the puzzles into one page.
// Run: python3 schedule.py 7 > days.txt && node build.js
const fs = require('fs'), p = __dirname + '/', rd = f => fs.readFileSync(p + f, 'utf8');
const pack = h => [h.t, h.s, h.a, h.b, h.i];
const parse = l => { // "Ghost gets the care/scare of its life"
  const m = l.match(/([A-Za-z]+)\/([A-Za-z]+)/), a = m[1], b = m[2];
  let i = 0; while (b.slice(0, i) + b.slice(i + 1) !== a) i++;
  return [l.replace(m[0], b), m.index, a, b, i];
};
const sp = rd('specimen.txt').trim().split('\n'), [w, h] = sp[0].split('|');
const all = [{ w, h, q: sp.slice(1).map(parse) }, ...JSON.parse(rd('data.json')).map(d => ({ w: d.w, h: d.h, q: d.q.map(pack) }))];
// Scrambled only so that a glance at the source does not give tomorrow away.
const buf = Buffer.from(JSON.stringify(all)); for (let i = 0; i < buf.length; i++) buf[i] ^= (i * 7 + 83) & 255;
const f64 = f => fs.readFileSync(p + 'fonts/' + f + '.woff2').toString('base64');
const face = (n, w, f) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/woff2;base64,${f64(f)}) format("woff2")}`;
const fonts = [face('League Gothic', 400, 'league-gothic-latin-400-normal'), face('Rozha One', 400, 'rozha-one-latin-400-normal'),
  face('Zilla Slab', 500, 'zilla-slab-latin-500-normal'), face('Zilla Slab', 700, 'zilla-slab-latin-700-normal')].join('\n');
const out = rd('shell.html').replace('/*FONTS*/', () => fonts).replace('/*DATA*/', () => buf.toString('base64')).replace('/*GAME*/', () => rd('game.js'));
fs.writeFileSync(p + '../morning-pot.html', out); console.log(all.length - 1, 'editions', (out.length / 1024 | 0) + ' KB');
