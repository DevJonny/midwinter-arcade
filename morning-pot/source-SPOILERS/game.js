// The Morning Pot. One letter has dropped out of every headline.
const $ = i => document.getElementById(i), KEY = 'morningpot';
const bytes = Uint8Array.from(atob(DATA), c => c.charCodeAt(0)); bytes.forEach((b, i) => bytes[i] = b ^ (i * 7 + 83 & 255));
const ED = JSON.parse(new TextDecoder().decode(bytes)), LAST = ED.length - 1; // ED[0] is the practice edition
const START = [2026, 11, 24], DAY = 864e5;
const NAMES = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const pick = a => a[Math.random() * a.length | 0];

// ---- days. Noon is used so that clock changes never shift an edition.
const now = () => window.__now ? new Date(window.__now) : new Date();
const dayNo = d => Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(...START)) / DAY) + 1;
const today = () => Math.max(0, dayNo(now()));
const dateOf = n => new Date(START[0], START[1], START[2] + n - 1, 12);
const edition = n => ED[n < 1 ? 0 : (n - 1) % LAST + 1];

// ---- what the device remembers
let S = { eds: {}, best: 0 };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
function streak() { // editions finished on their own day, in a row, up to today or yesterday
  let n = today(), c = 0; const on = k => S.eds[k] && S.eds[k].od;
  if (!on(n)) n--;
  while (on(n)) { c++; n--; } return c;
}

// ---- sound
let AC, mute = !!S.mute;
function audio() { if (mute) return null; try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (e) { return null; } return AC; }
function thud(v = 1, when = 0) { // a piece of metal type dropping into its line
  const a = audio(); if (!a) return; const t = a.currentTime + when;
  const o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(58, t + .09);
  g.gain.setValueAtTime(.5 * v, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .18);
  for (const [f, d] of [[2350, .07], [3710, .045]]) { const p = a.createOscillator(), h = a.createGain(); p.frequency.value = f; h.gain.setValueAtTime(.05 * v, t); h.gain.exponentialRampToValueAtTime(.0005, t + d); p.connect(h).connect(a.destination); p.start(t); p.stop(t + d + .02); }
}
function squelch() { const a = audio(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(70, t + .2); g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.001, t + .22); o.connect(g).connect(a.destination); o.start(t); o.stop(t + .24); }
function bell(f, when, v = .16) { const a = audio(); if (!a) return; const t = a.currentTime + when; for (const [m, k] of [[1, 1], [2.76, .35], [5.4, .12]]) { const o = a.createOscillator(), g = a.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(v * k, t); g.gain.exponentialRampToValueAtTime(.0004, t + 1.3 / m); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 1.4); } }
const buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

// ---- the current edition
let N, E, P, sel = null, put = [], tut = 0, raw = false;
const blank = E => ({ q: E.q.map(() => ({ s: 0, h: 0, ok: 0 })), f: { s: 0, h: 0, ok: 0 } });
const over = h => h[2].length > h[3].length;            // a letter too many (one day a year)
const missing = h => (over(h) ? h[2] : h[3])[h[4]];
const allIn = () => P.q.every(x => x.ok), left = () => P.q.filter(x => !x.ok).length;
const tiles = () => { // the found letters, jumbled the same way every time and never already spelling the answer
  const L = E.q.map((h, i) => [missing(h).toUpperCase(), (i * 7919 + N * 104729 + 13) % 101]); L.sort((a, b) => a[1] - b[1]);
  const t = L.map(x => x[0]); if (t.join('') === E.w) t.push(t.shift()); return t;
};
function tokens(h) { // words of the headline as printed, and which of them is the wrong one
  const text = h[0].slice(0, h[1]) + h[2] + h[0].slice(h[1] + h[3].length); let at = 0;
  return text.split(' ').map(w => { const m = w.match(/^([^\p{L}\p{N}£]*)(.*?)([^\p{L}\p{N}]*)$/u), s = at + m[1].length; at += w.length + 1; return { pre: m[1], core: m[2], post: m[3], hit: h[1] >= s && h[1] < s + m[2].length }; });
}
const strip = (id, d, w = 0) => `<path d="${d}" fill="none" stroke="#1d45a0" stroke-width="${w || 9}" clip-path="url(#${id})"/>`;
const POT = big => `<svg class="pot" viewBox="0 0 200 150" aria-hidden="true"><defs><clipPath id="pb"><path d="M46 62C46 40 146 40 146 62C162 92 150 128 130 134H62C42 128 30 92 46 62Z"/></clipPath></defs>
${big ? '<path d="M176 40c-8-9 8-14 0-26M188 44c-6-7 6-11 0-21" fill="none" stroke="var(--faint)" stroke-width="4" stroke-linecap="round"/>' : ''}
<path d="M48 70C18 52 4 78 16 98C24 112 38 116 48 112" fill="none" stroke="#1d45a0" stroke-width="11" stroke-linecap="round"/><path d="M144 104C166 100 160 66 180 56L190 62C176 74 182 116 142 124Z" fill="#fffdf8" stroke="#1d45a0" stroke-width="4" stroke-linejoin="round"/>
<path d="M46 62C46 40 146 40 146 62C162 92 150 128 130 134H62C42 128 30 92 46 62Z" fill="#fffdf8"/><g clip-path="url(#pb)"><path d="M20 68H170M20 86H170M20 104H170M20 122H170" stroke="#1d45a0" stroke-width="9"/><path d="M132 40C152 80 146 120 124 140H170V40Z" fill="#122d6d" opacity=".22"/></g>
<path d="M46 62C46 40 146 40 146 62C162 92 150 128 130 134H62C42 128 30 92 46 62Z" fill="none" stroke="#1d45a0" stroke-width="4"/>
<path d="M60 48C66 30 126 30 132 48Z" fill="#fffdf8" stroke="#1d45a0" stroke-width="4"/><circle cx="96" cy="26" r="8" fill="#1d45a0"/><path d="M62 137H130" stroke="#1d45a0" stroke-width="6" stroke-linecap="round"/></svg>`;
// Result marks: a clean cup, a smudged cup, a cup with a hint in it.
const cup = k => `<svg viewBox="0 0 32 28" role="img" aria-label="${['clean', 'smudged', 'hint used'][k]}"><path d="M23 9h3a4 4 0 0 1 0 9h-3" fill="none" stroke="#fff" stroke-width="2.5"/><path d="M4 6H24V16A8 8 0 0 1 16 24H12A8 8 0 0 1 4 16Z" fill="${k == 2 ? 'none' : '#fff'}" stroke="#fff" stroke-width="2"/>${k == 0 ? '<path d="M5 11H23M5 16H23" stroke="#1d45a0" stroke-width="2.4"/>' : k == 1 ? '<circle cx="13" cy="14" r="4.5" fill="#1c1311"/><circle cx="19" cy="10" r="2" fill="#1c1311"/>' : '<text x="14" y="20" font-size="15" font-weight="700" text-anchor="middle" fill="#fff" font-family="Zilla Slab,serif">?</text>'}</svg>`;
const mark = x => x.h ? 2 : x.s ? 1 : 0;
const BLOT = r => `<path fill="currentColor" d="M${20 + r % 5} 44C8 36 14 18 28 20C34 6 54 10 54 24C70 26 68 48 54 50C50 66 30 66 ${20 + r % 5} 44Z"/><circle fill="currentColor" cx="${62 + r % 7}" cy="${14 + r % 11}" r="4"/><circle fill="currentColor" cx="${9 + r % 6}" cy="${60 - r % 9}" r="${2 + r % 3}"/>`;

function load(n) {
  N = n; E = edition(n); P = S.eds[n] && S.eds[n].q ? S.eds[n] : (S.eds[n] = blank(E)); if (P.q.length !== E.q.length) P = S.eds[n] = blank(E);
  sel = null; put = []; raw = false; draw(); say(P.f.ok ? '' : allIn() ? 'Now put the letters in order.' : intro()); fit();
}
const intro = () => over(E.q[0]) ? 'You put too many letters back. Tap a word that has one to spare.' : left() < E.q.length ? 'Tap the next word that has lost a letter.' : 'Each headline has lost one letter. Tap a word that looks wrong.';
const say = t => { $('msg').textContent = t; };

function drawDate() {
  const d = $('date'); d.replaceChildren(); const D = dateOf(N);
  d.append(N < 1 ? 'Practice edition' : `${NAMES[D.getDay()].slice(0, 3)} ${D.getDate()} ${MONTHS[D.getMonth()].slice(0, 3)}`, el('br'), N < 1 ? 'Free' : `No. ${N}`);
}
function draw(fresh = -1) {
  drawDate(); const news = $('news'), over1 = P.f.ok; news.replaceChildren(); news.classList.toggle('raw', raw);
  if (!tut) $('mast').innerHTML = over1 && !raw ? 'The Morning Po<span class="lost">s</span>t' : 'The Morning Pot';
  E.q.forEach((h, i) => {
    const st = P.q[i], box = el('article', `story f${(i + N) % 3}${st.ok ? ' done' : ''}${i === fresh ? ' stamp' : ''}`), p = el('p');
    for (let k = 0; k < Math.min(st.s, 4); k++) { const b = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), r = N * 31 + i * 17 + k * 53; b.setAttribute('viewBox', '0 0 76 76'); b.setAttribute('class', 'blot'); b.innerHTML = BLOT(r); b.style.cssText = `left:${(r * 37) % 78}%;top:${(r * 13) % 40 - 25}%;transform:rotate(${r * 29}deg) scale(${.75 + r % 5 / 12})`; box.append(b); }
    tokens(h).forEach((t, j) => {
      const nb = el('span', 'nb'); if (j) p.append(' '); if (t.pre) nb.append(t.pre);
      const w = el(st.ok ? 'span' : 'button', 'w');
      if (t.hit && st.ok) {
        const [, , a, b, x] = h, long = over(h) ? a : b, fix = el('span', 'fix'), got = el('span', 'got', a), off = h[1];
        const L = el('span', 'ins' + (over(h) ? ' cut' : '') + (i === fresh ? ' drop' : ''), long[x]); fix.append(long.slice(0, x), L, long.slice(x + 1));
        const at = t.core.indexOf(a); w.append(t.core.slice(0, at), fix, got, t.core.slice(at + a.length)); w.setAttribute('aria-label', b);
      } else w.textContent = t.core;
      if (!st.ok) { if (t.hit && st.h) w.classList.add('hint'); if (sel && sel.i === i && sel.j === j) w.classList.add('on'); w.onclick = () => choose(i, j); }
      nb.append(w); if (t.post) nb.append(t.post); p.append(nb);
    });
    box.append(p); news.append(box);
  });
  if (allIn()) drawStop();
  drawTray(fresh);
}
function drawStop() {
  const s = el('div'); s.id = 'stop'; s.append(el('b', '', P.f.ok ? 'Stop press' : 'Stop press: a whole word has gone'));
  const [x, y] = E.h.split('_'), g = el('span', 'gap');
  if (P.f.ok) { s.append(x, el('span', '', E.w), y); } else {
    const T = tiles();
    for (let i = 0; i < E.w.length; i++) { const b = el('button', put[i] != null ? 'full' : '', put[i] != null ? T[put[i]] : ''); b.setAttribute('aria-label', put[i] != null ? 'Take back ' + T[put[i]] : 'Empty space'); b.onclick = () => { if (put[i] != null) { if (i < (P.f.lock || 0)) return; put[i] = null; while (put.length && put[put.length - 1] == null) put.pop(); thud(.3); draw(); fit(); } }; g.append(b); }
    s.append(x, g, y);
  }
  $('news').append(s);
}
function drawTray(fresh) {
  const K = $('keys'), st = $('stick'); K.replaceChildren(); st.replaceChildren(); const fin = P.f.ok;
  st.style.display = allIn() ? 'none' : ''; $('say').style.display = fin ? 'none' : ''; $('hint').hidden = !!tut;
  E.q.forEach((h, i) => { const s = el('span', P.q[i].ok ? 'in' + (i === fresh ? ' new' : '') : '', P.q[i].ok ? missing(h) : ''); st.append(s); });
  K.className = '';
  if (fin) return result(K);
  if (allIn()) { // jumbled letters for the last headline
    const r = el('div', 'row'), T = tiles(); T.forEach((c, i) => { const b = el('button', 'key wide', c); b.disabled = put.includes(i); b.onclick = () => place(i); r.append(b); }); K.append(r); return;
  }
  if (E.q.some(over)) {
    const r = el('div', 'row'); if (sel) [...tokens(E.q[sel.i])[sel.j].core].forEach((c, x) => { const b = el('button', 'key wide', c); b.onclick = () => pull(c, x); r.append(b); }); else r.style.height = '62px'; K.append(r); return;
  }
  if (!sel) K.className = 'idle';
  for (const line of ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']) { const r = el('div', 'row'); for (const c of line) { const b = el('button', 'key', c); b.onclick = () => press(c); r.append(b); } K.append(r); }
}
function fit() { // the largest type that still shows the whole front page
  const n = $('news'); let lo = 19, hi = 44; const ok = s => { n.style.fontSize = s + 'px'; return n.scrollHeight <= n.clientHeight + 1 && ![...n.querySelectorAll('p')].some(p => p.scrollWidth > p.clientWidth + 1); };
  while (hi - lo > .5) { const m = (lo + hi) / 2; ok(m) ? lo = m : hi = m; } ok(lo);
}

// ---- playing
function choose(i, j) {
  if (tut) return; if (P.q[i].ok) return; audio();
  sel = sel && sel.i === i && sel.j === j ? null : { i, j }; const w = sel && tokens(E.q[i])[j].core;
  mk(); say(!sel ? intro() : E.q.some(over) ? `Which letter should come out of ${w.toUpperCase()}?` : `Which letter has ${w.toUpperCase()} lost?`);
}
function mk() { document.querySelectorAll('.w.on').forEach(e => e.classList.remove('on')); if (sel) { const b = $('news').querySelectorAll('.story')[sel.i].querySelectorAll('.w')[sel.j]; b.classList.add('on'); } drawTray(-1); }
function press(c) {
  if (tut) return tutPress(c); if (P.f.ok || allIn()) return;
  if (!sel) { say('Tap a word in a headline first.'); return; }
  const h = E.q[sel.i], t = tokens(h)[sel.j];
  if (t.hit && missing(h).toLowerCase() === c) return right(); wrong(t, c);
}
function pull(c, x) { const h = E.q[sel.i], t = tokens(h)[sel.j]; if (t.hit && (h[2].slice(0, x) + h[2].slice(x + 1)) === h[3]) return right(); wrong(t, c); }
const YES = ['Much better.', 'Of course.', 'That makes more sense.', 'Good. Next.', 'The sub nods.', 'Quite right.', 'Back in the line it goes.', 'That explains a lot.'];
function right() {
  const i = sel.i, h = E.q[i]; P.q[i].ok = 1; save(); thud(1, .38); buzz(18); sel = null; draw(i); say(`${h[3].toUpperCase()}. ${pick(YES)}`);
  if (allIn()) { say('All the letters are back. Now put them in order.'); bell(880, .75); } fit();
}
function wrong(t, c) {
  const i = sel.i; P.q[i].s++; save(); squelch(); buzz([12, 40, 12]);
  const C = c.toUpperCase(), W = t.core.toUpperCase();
  say(t.hit ? `Right word, but it isn't the ${C}.` : `${W} is just as the editor wrote it.`);
  if (!t.hit) sel = null; draw(); fit(); const s = $('news').querySelectorAll('.story')[i]; s.classList.add('shake');
}
function place(i) {
  let k = 0; while (put[k] != null) k++; put[k] = i; thud(.5); const T = tiles();
  if (put.filter(x => x != null).length < E.w.length) { draw(); fit(); return; }
  if (put.map(x => T[x]).join('') === E.w) return win();
  P.f.s++; save(); squelch(); buzz([12, 40, 12]); draw(); fit(); $('stop').classList.add('shake'); say('That is not what happened. Tap a letter to take it back.');
}
function hint() {
  if (tut || P.f.ok) return;
  if (allIn()) { // lock the next letter into place
    const T = tiles(), keep = []; let k = P.f.lock || 0; if (k >= E.w.length - 1) k = E.w.length - 1;
    for (let i = 0; i <= k; i++) keep.push(T.findIndex((c, x) => c === E.w[i] && !keep.includes(x)));
    put = keep; P.f.lock = k + 1; P.f.h++; save(); thud(.6); draw(); fit(); say('One letter in the right place.'); if (put.length === E.w.length) win(); return;
  }
  let i = sel ? sel.i : P.q.findIndex(x => !x.ok && x.h); if (i < 0) i = P.q.findIndex(x => !x.ok); const st = P.q[i], h = E.q[i], j = tokens(h).findIndex(t => t.hit);
  st.h++; sel = { i, j }; save(); draw(); fit();
  say(st.h === 1 ? `Look again at ${h[2].toUpperCase()}.` : over(h) ? `The ${missing(h).toUpperCase()} should come out.` : `It has lost its ${missing(h).toUpperCase()}.`);
}
function win() {
  P.f.ok = 1; if (N >= 1 && N === today()) P.od = 1; S.best = Math.max(S.best || 0, streak()); save(); put = [];
  thud(1); [523, 659, 784, 1047].forEach((f, i) => bell(f, .18 + i * .13)); buzz([20, 60, 20, 60, 40]); draw(); fit();
}
const smudges = P => P.q.reduce((a, x) => a + x.s, 0) + P.f.s, helps = P => P.q.reduce((a, x) => a + x.h, 0) + P.f.h;
function verdict(P) { const s = smudges(P), h = helps(P); return !s && !h ? 'A clean proof' : h ? `${h} hint${h > 1 ? 's' : ''}${s ? `, ${s} smudge${s > 1 ? 's' : ''}` : ''}` : `${s} smudge${s > 1 ? 's' : ''}`; }
function wait() { const d = now(), m = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1), t = Math.ceil((m - d) / 6e4); return t >= 60 ? `${t / 60 | 0} hr ${t % 60} min` : `${t} min`; }
function result(K) {
  const p = el('div', 'panel'), k = streak(); p.append(el('h2', '', verdict(P))); const m = el('div', 'marks'); m.innerHTML = [...P.q, P.f].map(x => cup(mark(x))).join(''); p.append(m);
  p.append(el('p', '', N < 1 ? 'That was a practice. The daily edition counts towards your streak.' : N === today() ? `${k} day${k > 1 ? 's' : ''} in a row. Next edition in ${wait()}.` : 'A back issue, so your streak is as it was.'));
  const b = el('div', 'btns'), a = el('button', 'main', N === today() || N < 1 ? 'Share' : "Today's edition"), c = el('button', '', raw ? 'As meant' : 'As printed'), d = el('button', '', 'Back issues');
  if (N < 1) { a.textContent = "Today's edition"; } a.onclick = N === today() && N ? share : () => load(today());
  c.onclick = () => { raw = !raw; draw(); fit(); }; d.onclick = back; b.append(a, c, d); p.append(b); K.append(p);
}
const shareText = () => `The Morning Pot No. ${N}\n${[...P.q, P.f].map(x => ['🫖', '💧', '❓'][mark(x)]).join('')}\n${verdict(P)}${P.od && streak() > 1 ? `, ${streak()} days in a row` : ''}${PAGE ? '\n' + PAGE : ''}`;
async function share() {
  const t = shareText(); let ok = 0; try { await navigator.clipboard.writeText(t); ok = 1; } catch (e) {}
  if (ok) { const b = document.querySelector('.btns .main'); b.textContent = 'Copied'; setTimeout(() => b.textContent = 'Share', 1600); }
  else sheet('Your result', s => { s.append(el('p', '', 'Copy this and paste it wherever you like. It gives nothing away.')); const a = el('textarea'); a.id = 'shareBox'; a.rows = 5; a.readOnly = true; a.value = t; s.append(a); a.focus(); a.select(); });
}

// ---- sheets
function sheet(title, fill) { const s = $('sheet'); s.replaceChildren(); s.append(el('h2', '', title)); const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Close'); x.onclick = close; s.append(x); fill(s); s.hidden = false; s.scrollTop = 0; x.focus({ preventScroll: true }); }
function close() { $('sheet').hidden = true; if (P.f.ok) { draw(); fit(); } }
function help() {
  sheet('How to play', s => {
    const pic = el('div'); pic.style.cssText = 'display:contents'; pic.innerHTML = POT(1); s.append(pic);
    const u = el('ul'); for (const t of ['One letter has fallen out of every headline, and what is left is still a real word.', 'Tap the word that has lost a letter, then press the letter.', 'A wrong guess leaves a smudge on your page. There is no limit.', 'The letters you put back spell the word missing from the last headline, once you have them in order.', 'A hint first points at the word, then gives you the letter.']) u.append(el('li', '', t)); s.append(u);
    s.append(el('p', '', 'There is a new edition every morning, and every past one is under Back issues.'));
    const m = el('button', 'big', mute ? 'Turn sound on' : 'Turn sound off'); m.onclick = () => { mute = !mute; S.mute = mute ? 1 : 0; save(); m.textContent = mute ? 'Turn sound on' : 'Turn sound off'; thud(.6); }; s.append(m);
    if (N !== 0) { const b = el('button', 'big', 'Play the practice edition'); b.onclick = () => { S.eds[0] = null; close(); load(0); }; s.append(b); }
    s.append(document.createElement('claude-share'));
    s.append(el('p', 'small', 'Word lists used in making the puzzles: SCOWL, copyright 2000 to 2016 Kevin Atkinson, and wordfreq by Robyn Speer. Type: League Gothic, Rozha One and Zilla Slab, under the SIL Open Font Licence.'));
  });
}
function back() {
  sheet('Back issues', s => {
    const T = today(), done = Object.entries(S.eds).filter(([n, e]) => +n > 0 && e && e.f && e.f.ok), n = el('div', 'nums');
    for (const [a, b] of [[done.length, 'finished'], [done.filter(([, e]) => !smudges(e) && !helps(e)).length, 'clean proofs'], [streak(), 'days in a row'], [Math.max(S.best || 0, streak()), 'best run']]) { const c = el('div'); c.append(el('b', '', a), el('span', '', b)); n.append(c); } s.append(n);
    if (T < 1) s.append(el('p', '', 'The first edition comes out on 24 December 2026.'));
    const from = dateOf(1); let y = dateOf(T).getFullYear(), m = dateOf(T).getMonth();
    while (T > 0 && (y > from.getFullYear() || (y === from.getFullYear() && m >= from.getMonth()))) {
      const box = el('section', 'mon'), g = el('div', 'cal'); box.append(el('h3', '', `${MONTHS[m]} ${y}`)); const off = (new Date(y, m, 1, 12).getDay() + 6) % 7, len = new Date(y, m + 1, 0).getDate();
      for (let i = 0; i < off; i++) g.append(el('i'));
      for (let d = 1; d <= len; d++) { const k = dayNo(new Date(y, m, d, 12)); if (k < 1 || k > T) { const i = el('i', 'small', d); i.style.opacity = .5; g.append(i); continue; } const e = S.eds[k], st = e && e.f ? e.f.ok ? 'ok' : e.q.some(x => x.ok || x.s) ? 'part' : '' : '', b = el('button', st, d); b.setAttribute('aria-label', `${d} ${MONTHS[m]}, ${st === 'ok' ? 'finished' : st ? 'started' : 'not played'}`); b.onclick = () => { close(); load(k); }; g.append(b); }
      box.append(g); s.append(box); if (--m < 0) { m = 11; y--; }
    }
  });
}

// ---- first visit: the paper's own name is the lesson
function teach() {
  tut = 1; const h = $('mast'); h.innerHTML = 'The Morning <button class="tap" id="tp">Pot</button>';
  $('tp').onclick = () => { if (tut !== 1) return; audio(); tut = 2; $('keys').className = ''; say('POT was meant to be another word. Press the letter it has lost.'); };
  say('This paper drops its letters, even in its name. Tap the black word at the top.'); $('hint').hidden = true;
}
function tutPress(c) {
  if (tut !== 2) return;
  if (c !== 's') { squelch(); say(c === 'r' ? 'PORT? Drink later. What would a newspaper be called?' : 'A newspaper might be called The Morning…'); return; }
  thud(1, .38); $('mast').innerHTML = 'The Morning Po<span class="ins drop">s</span>t'; tut = 3; say('The Morning Post. Every headline below has lost one letter too.');
  setTimeout(() => { tut = 0; S.seen = 1; save(); $('mast').textContent = 'The Morning Pot'; draw(); fit(); say('It has fallen out again. Now tap a word that looks wrong.'); }, 2300);
}

$('bBack').onclick = () => { if (!tut || tut === 1) { if (tut) endTut(); back(); } }; $('bHelp').onclick = () => { if (tut) endTut(); help(); }; $('hint').onclick = hint;
function endTut() { tut = 0; S.seen = 1; save(); draw(); fit(); say(intro()); }
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; if (!$('sheet').hidden) { if (e.key === 'Escape') close(); return; }
  const c = e.key.toLowerCase(); if (P.f.ok) return;
  if (!tut && allIn()) { const T = tiles(), i = T.findIndex((t, x) => t.toLowerCase() === c && !put.includes(x)); if (i >= 0 && put.filter(x => x != null).length < E.w.length) place(i); else if (c === 'backspace' && put.length > (P.f.lock || 0)) { put.pop(); draw(); fit(); } return; }
  if (/^[a-z]$/.test(c) && !E.q.some(over)) press(c);
});
addEventListener('resize', fit);
let seenDay = today();
document.addEventListener('visibilitychange', () => { const t = today(); if (document.hidden || t === seenDay) return; const was = seenDay; seenDay = t; if (!tut && N === was && (P.f.ok || !P.q.some(x => x.ok || x.s))) load(t); });
load(today());
if (!S.seen && !P.f.ok) teach();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
