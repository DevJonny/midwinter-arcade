// ---------- Game ----------
const $ = id => document.getElementById(id);
const PAGE = location.protocol === 'file:' ? 'https://devjonny.github.io/midwinter-arcade/mothsong/' : location.origin + location.pathname;
const KINDS = [
  { id: 'bell', sp: [BELL], name: 'Bellflower', does: 'Rings. The moth flies straight on.' },
  { id: 'fox', sp: [FOX_A, FOX_B], name: 'Foxglove', does: 'Rings and turns the moth. Tap it to lean the other way.' },
  { id: 'snap', sp: [SNAP_A, SNAP_B], name: 'Snapdragon', does: 'Rings and turns the moth, then leans the other way for its next visit.' },
  { id: 'fern', sp: [FERN], name: 'Echo fern', does: 'Moths pass by. It sounds one beat after a flower right beside it rings.' },
  { id: 'moon', sp: [MOON], name: 'Moonflower', does: 'Silent for two visits. On the third it rings and sends the moth back.' },
  { id: 'honey', sp: [HONEY], name: 'Honeysuckle', does: 'Rings and splits the moth in two, one left and one right.' },
  { id: 'stone', sp: [STONE], name: 'Stone', does: 'Makes no sound. The moth turns back.' },
];
const kindOf = s => KINDS.findIndex(k => k.sp.includes(s));
const CHAPTERS = [['Foxgloves', 1], ['Snapdragons', 0], ['Echo ferns', 3], ['Moonflowers', 2], ['Honeysuckle', 0], ['The whole garden', 1]]; // name, scale
const INTRO = {
  0: 'Foxgloves turn the moth. Plant one where it can reach all four bellflowers.', 4: 'A second moth follows the first, and a snapdragon has changed its lean by then.',
  8: 'Ferns answer the flower beside them, one beat late, at their own pitch.', 12: 'A moonflower wakes on the third visit and sends the moth back the way it came.',
  16: 'Honeysuckle makes two moths of one. Both can ring.', 20: 'Everything you know, all at once.',
};
const store = { get() { try { return JSON.parse(localStorage.getItem('mothsong')) || {}; } catch { return {}; } }, set(v) { try { localStorage.setItem('mothsong', JSON.stringify(v)); } catch {} } };
const saved = Object.assign({ solved: {}, work: {}, last: 0, tempo: 204, path: true, mute: false, free: null, mode: 'tunes' }, store.get());
const save = () => store.set(saved);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ----- Sharing: a whole garden as one number, written in letters and digits -----
const ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', EVERY = [8, 12, 16, 24, 32];
function encode(g) {
  let n = 1n; const put = (v, base) => { n = n * BigInt(base) + BigInt(v); };
  put(g.scale, 4); put(Math.round((g.tempo - 120) / 12), 16); put(EVERY.indexOf(g.every), 5);
  for (let e = 0; e < EDGES; e++) put(g.lanterns.includes(e) ? 1 : 0, 2);
  for (const s of g.cells) put(s, 10);
  let out = ''; while (n) { out = ABC[Number(n % 62n)] + out; n /= 62n; } return out;
}
function decode(code) {
  if (!/^[0-9A-Za-z]{40,60}$/.test(code)) return null;
  let n = 0n; for (const ch of code) n = n * 62n + BigInt(ABC.indexOf(ch));
  const take = base => { const v = Number(n % BigInt(base)); n /= BigInt(base); return v; };
  const cells = new Uint8Array(CELLS), lanterns = [];
  for (let i = CELLS - 1; i >= 0; i--) cells[i] = take(10);
  for (let e = EDGES - 1; e >= 0; e--) if (take(2)) lanterns.unshift(e);
  const every = EVERY[take(5)], tempo = Math.min(300, 120 + 12 * take(16)), scale = take(4);
  return n === 1n && lanterns.length <= 4 ? { cells, lanterns, every, tempo, scale } : null;
}

// ----- Growing a garden by itself: try many, keep the most tuneful -----
function rng(a) { return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function growGarden(seed, tries = 700) {
  const rnd = rng(seed), pick = a => a[rnd() * a.length | 0]; let best = null, top = -1e9;
  for (let k = 0; k < tries; k++) {
    const cells = new Uint8Array(CELLS), lanterns = [...new Set(Array.from({ length: 1 + (rnd() * 2.4 | 0) }, () => rnd() * EDGES | 0))], every = pick([12, 16, 16, 24]);
    const sim = new Sim({ cells, lanterns, every, life: 64 }), met = new Set(), room = 10 + rnd() * 12; let n = 0;
    const meet = (x, y) => { const c = y * COLS + x; if (x < 0 || y < 0 || x >= COLS || y >= ROWS || met.has(c)) return; met.add(c); if (!cells[c] && n < room && rnd() < .42) { cells[c] = pick([BELL, BELL, BELL, FOX_A, FOX_B, FOX_A, FOX_B, SNAP_A, SNAP_B, MOON, HONEY, STONE]); n++; } };
    for (let t = 0; t < 48; t++) {
      for (const m of sim.moths) meet(m.cell % COLS + DX[m.dir], Math.floor(m.cell / COLS) + DY[m.dir]);
      if (t % every === 0) for (const e of lanterns) { const i = edgeInfo(e); meet(i.col + DX[i.dir], i.row + DY[i.dir]); }
      sim.step();
    }
    for (let i = 0; i < 40 && n < room + 4; i++) { const c = rnd() * CELLS | 0; if (!cells[c] && !met.has(c) && neighbours(c).some(q => cells[q] && cells[q] < MOON)) { cells[c] = FERN; n++; } }
    const s = songScore(cells, lanterns, every); if (s > top) { top = s; best = { cells, lanterns, every }; }
  }
  return best;
}
function songScore(cells, lanterns, every) {
  const tune = tuneOf({ cells, lanterns, every, life: 64 }, 96), bits = m => { let n = 0; for (; m; m >>= 1) n += m & 1; return n; };
  let notes = 0, on = 0, same = 0, thick = 0, prev = 0, rest = 0, long = 0; const by = Array(8).fill(0), bars = new Set();
  tune.forEach((m, t) => { const b = bits(m); notes += b; if (b) { on++; if (m === prev) same++; prev = m; long = Math.max(long, rest); rest = 0; } else rest++; if (b > 3) thick++; for (let p = 0; p < 8; p++) by[p] += m >> p & 1; });
  for (let t = 0; t < 96; t += every) bars.add(tune.slice(t, t + every).join());
  if (on < 20) return -99;
  return -Math.abs(on / 96 - .62) * 14 - Math.max(0, notes / on - 1.7) * 6 - thick * .15 - same / on * 8 + by.filter(n => n > 2).length * 1.2 - Math.max(...by) / notes * 9 + Math.min(4, bars.size) * 1.1 - Math.max(0, long - 4) + (by[0] + by[5]) / notes * 3;
}

// ----- State -----
let mode = 'tunes', index = 0, puzzle = null, cells = new Uint8Array(CELLS), lanterns = [], every = 16, scale = 0, tempo = saved.tempo;
let tool = 0, lean = 0, undo = [], redo = [], hint = null, cursor = null, hover = null, drag = null, path = [];
let run = null;                 // what is playing: { kind, frames, ... }
let bloom = 0, bloomTo = 0, lush = new Float32Array(CELLS), struck = new Float64Array(CELLS).fill(-9), sparks = [];
let live = { visits: new Uint8Array(CELLS), flipped: new Uint8Array(CELLS) }, heard = [], result = null;

function buildPuzzle(p, i) {
  const garden = p.cells || Uint8Array.from(p.garden, Number), fixed = new Set(p.fixed || []), stock = KINDS.map(() => 0);
  garden.forEach((s, c) => { if (s && !fixed.has(c)) stock[kindOf(s)]++; });
  const target = tuneOf({ cells: garden, lanterns: p.lanterns, releases: p.releases }, p.beats);
  return { ...p, i, answer: garden, fixedAt: fixed, stock, target, starCount: target.reduce((n, m) => { for (; m; m >>= 1) n += m & 1; return n; }, 0) };
}
const TUNES = PUZZLES.map(buildPuzzle);
const isFixed = c => mode === 'tunes' && puzzle.fixedAt.has(c);
const left = k => { if (mode === 'free') return Infinity; let n = puzzle.stock[k]; cells.forEach((s, c) => { if (s && !isFixed(c) && kindOf(s) === k) n--; }); return n; };
const beats = () => mode === 'tunes' ? puzzle.beats : 32;
const garden = () => mode === 'tunes' ? { cells, lanterns, releases: puzzle.releases } : { cells, lanterns, every, life: 64 };
const freeState = () => ({ cells, lanterns, every, scale, tempo });

function say(text, good) { $('say').textContent = text; $('say').className = good ? 'good' : ''; }
function changed(record = true) {
  if (mode === 'tunes') { if (puzzle.i >= 0) { saved.work[puzzle.i] = [...cells].join(''); } if (run) stop(); result = null; heard = []; bloomTo = 0; }
  else saved.free = encode(freeState());
  save(); tracePath(); drawTools(); $('btnUndo').disabled = !undo.length; $('btnRedo').disabled = !redo.length;
}
const snap = () => ({ cells: cells.slice(), lanterns: [...lanterns] });
function edit(fn) { const was = snap(); if (fn() === false) return false; undo.push(was); if (undo.length > 200) undo.shift(); redo = []; if (hint && cells[hint.cell]) hint = null; changed(); return true; }
function restore(s) {
  s.cells.forEach((v, c) => { if (cells[c] !== v) { cells[c] = v; touchCell(c); } });
  lanterns.splice(0, 9, ...s.lanterns); changed();
}
function touchCell(c) { live.visits[c] = live.flipped[c] = 0; if (run && run.sim) run.sim.forget(c); }

function tracePath() {
  path = []; const sim = new Sim(garden()), seen = new Set(), n = beats();
  const add = (c, dir, t, from) => { const k = c * 4 + dir + (from ? 1000 : 0); if (!seen.has(k)) { seen.add(k); path.push({ c, dir, t, from }); } };
  for (let t = 0; t < n; t++) { const f = sim.step(); for (const m of f.moths) add(m.cell, m.dir, t); }
}

function openPuzzle(i, custom) {
  stop(); mode = 'tunes'; index = i; puzzle = custom || TUNES[i];
  lanterns = [...puzzle.lanterns]; scale = custom ? custom.scale : CHAPTERS[i / 4 | 0][1];
  cells = new Uint8Array(CELLS); puzzle.answer.forEach((s, c) => { if (puzzle.fixedAt.has(c)) cells[c] = s; });
  const w = !custom && saved.work[i];
  if (w && /^\d{72}$/.test(w)) { const was = Uint8Array.from(w, Number); was.forEach((s, c) => { if (s && !puzzle.fixedAt.has(c) && left(kindOf(s)) > 0) cells[c] = s; }); }
  if (!custom) saved.last = i;
  tool = Math.max(0, KINDS.findIndex((k, j) => left(j) > 0)); fresh();
  $('name').textContent = custom ? 'A riddle' : puzzle.name;
  $('where').textContent = custom ? `${puzzle.starCount} stars, sent to you` : `Tune ${i + 1} of ${TUNES.length}, ${puzzle.starCount} stars`;
  say(custom ? 'Someone grew a garden that plays these stars. Can you?' : INTRO[i] || (saved.solved[i] ? 'You have played this one. There may be another way.' : 'Light every star, with no stray notes.'));
}
function openFree(g) {
  stop(); mode = 'free'; puzzle = null;
  ({ cells, lanterns, every, scale } = g); tempo = g.tempo || tempo; saved.tempo = tempo; tool = 0; fresh();
  $('name').textContent = 'Free garden'; $('where').textContent = 'Nothing here is wrong';
  $('every').value = every; $('scale').value = scale; $('tempo').value = tempo;
  say('Plant while it plays. The more it is played, the more it blooms.');
}
function fresh() {
  saved.mode = mode; undo = []; redo = []; hint = null; result = null; heard = []; lush.fill(0); struck.fill(-9); sparks = []; bloom = bloomTo = 0; cursor = null;
  live.visits.fill(0); live.flipped.fill(0);
  const free = mode === 'free'; $('btnTunes').setAttribute('aria-pressed', !free); $('btnFree').setAttribute('aria-pressed', free);
  for (const id of ['btnListen', 'btnHint', 'btnNext']) $(id).hidden = free;
  for (const id of ['btnGrow', 'btnShare', 'freeOpts']) $(id).hidden = !free;
  if (!free) { $('btnNext').classList.remove('main'); $('btnPlay').classList.add('main'); }
  resize(); changed(); playLabel();
}
function playLabel() { $('btnPlay').textContent = run && run.kind === 'garden' ? 'Stop' : mode === 'free' ? 'Play the garden' : 'Release the moth'; $('btnListen').textContent = run && run.kind === 'target' ? 'Stop' : 'Hear the tune'; }

// ----- Playing. Notes are booked ahead on the audio clock, so drawing can never shake the beat. -----
let ctx = null, synth = null, silent = false;
const now = () => silent || !ctx ? performance.now() / 1000 : ctx.currentTime;
async function wake() {
  try {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'balanced' }); synth = new Synth(ctx); synth.master.gain.value = saved.mute ? 0 : .8; }
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 500))]);
    silent = ctx.state !== 'running'; if (!silent) synth.setAir(true);
  } catch { silent = true; }
}
let starting = 0;
async function start(kind) {
  stop(); const me = ++starting; await wake(); if (me !== starting) return;
  heard = []; result = null; if (mode === 'tunes') { bloomTo = 0; lush.fill(0); } live.visits.fill(0); live.flipped.fill(0);
  if (mode === 'free' && !lanterns.length) { say('Light a lantern first: tap a lamp at the edge.'); return; }
  run = { kind, sim: kind === 'garden' ? new Sim(garden()) : null, frames: [], beat: 0, next: now() + .15, shown: -1 };
  playLabel(); pump(); announce(kind === 'target' ? 'Playing the tune' : 'Moth released');
}
function stop() { starting++; if (run) { run = null; playLabel(); } if (synth) { synth.setAir(false); } live.visits.fill(0); live.flipped.fill(0); }
function pump() {
  if (!run) return; const ahead = document.hidden ? 1.6 : .14, len = 60 / tempo;
  while (run && run.next < now() + ahead) {
    const t = run.beat, end = mode === 'tunes' ? puzzle.beats : Infinity; let f;
    if (t >= end) { if (!run.endAt) run.endAt = run.next + len; break; }
    if (run.kind === 'garden') {
      f = run.sim.step(); f.visits = run.sim.count.slice(); f.flipped = run.sim.flipped.slice();
      if (!silent) playBeat(synth, f, scale, run.next);
    } else {
      f = { beat: t, notes: [], touched: [], moths: [], star: puzzle.target[t] }; const ps = pitches(f.star);
      if (!silent) for (const p of ps) synth.note('star', midiOf(p, scale), run.next, { n: ps.length });
    }
    f.time = run.next; f.len = len; run.frames.push(f); if (run.frames.length > 80) run.frames.shift();
    run.beat++; run.next += len;
  }
}
const pitches = m => { const a = []; for (let p = 0; p < 8; p++) if (m >> p & 1) a.push(p); return a; };
setInterval(pump, 25);
document.addEventListener('visibilitychange', pump);

// Called from the draw loop when the clock passes a beat
function arrive(f) {
  if (run.kind === 'target') { heard[f.beat] = f.star; return; }
  live.visits = f.visits; live.flipped = f.flipped; let m = 0;
  for (const n of f.notes) { m |= 1 << n.pitch; struck[n.cell] = f.time; lushen(n.cell); if (!calm.matches) burst(n.cell, HUES[n.pitch]); }
  heard[f.beat % (mode === 'free' ? 32 : 1e9)] = m;
  if (mode === 'free') { const k = f.beat % 32; for (let i = 1; i < 5; i++) heard[(k + i) % 32] = 0; bloomTo = Math.min(1, bloomTo + f.notes.length * .004); }
}
function lushen(c) { lush[c] = Math.min(1, lush[c] + .16); for (const n of neighbours(c)) lush[n] = Math.min(1, lush[n] + .07); }
function finish() {
  const kind = run.kind, got = heard.slice(); stop(); if (kind === 'target') { heard = []; if (!result) say('Now plant a garden that plays it.'); return; }
  let lit = 0, stray = 0; puzzle.target.forEach((m, t) => { const g = got[t] || 0; lit += pitches(m & g).length; stray += pitches(g & ~m).length; });
  heard = got; result = { lit, stray };
  if (lit === puzzle.starCount && !stray) {
    bloomTo = 1; lush.fill(1); if (puzzle.i >= 0) { saved.solved[puzzle.i] = 1; save(); }
    const all = TUNES.every((_, i) => saved.solved[i]);
    say(puzzle.i < 0 ? 'Every star is lit. Riddle answered.' : all ? 'Every star of every tune. The whole garden knows you now.' : 'Every star is lit, and the garden is in bloom.', true);
    $('btnNext').classList.add('main'); $('btnPlay').classList.remove('main');
  } else say(`${lit} of ${puzzle.starCount} stars lit` + (stray ? `, ${stray} stray ${stray === 1 ? 'note' : 'notes'}.` : '. No stray notes.'));
}
const announce = t => { $('live').textContent = t; };

// ----- Scene layout -----
const scene = $('scene'), g2 = scene.getContext('2d'), back = document.createElement('canvas'); let W = 0, H = 0, dpr = 1, V = null, meadow = [];
function resize() {
  const a = $('app').getBoundingClientRect(), s = $('stage').getBoundingClientRect(); if (!a.width || !s.width) return;
  W = a.width; H = a.height; dpr = Math.min(2, devicePixelRatio || 1);
  for (const c of [scene, back]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const sx = s.left - a.left, sy = s.top - a.top, skyH = s.height * .33, w = Math.min(s.width / 10.1, (s.height - skyH) / 8.9 * 1.45), gh = Math.min((s.height - skyH) / 9.1, w * .95) * 8;
  V = { sx, sy, sw: s.width, cx: sx + s.width / 2, cw: w, top: sy + s.height - gh - gh / 8 * .72, gh, sky: { x: Math.max(sx + 22, sx + s.width / 2 - 360), y: sy + 40, h: skyH - 74 } };
  V.sky.w = 2 * (V.cx - V.sky.x); V.horizon = V.top - gh / 8 * .95;
  meadow = []; const area = W * (H - V.horizon), n = Math.min(420, area / 1700);
  for (let i = 0; i < n; i++) {
    const v = hash(i * 3 + 1), y = V.horizon + 14 + (H - V.horizon - 14) * v ** .8, x = hash(i * 3 + 2) * W, e = inBed(x, y);
    if (!e) meadow.push({ x, y, s: 3 + 6 * (y - V.horizon) / (H - V.horizon), hue: HUES[hash(i + 900) * 8 | 0], at: hash(i + 500) * .85, k: hash(i + 77) });
  }
  meadow.sort((p, q) => p.y - q.y); paintBack();
}
// gentle perspective: rows further up the garden are a little smaller
const K0 = .85, K1 = .15 / 8, rowS = v => K0 + K1 * v, NORM = K0 * 8 + K1 * 32;
const yAt = v => V.top + V.gh * (K0 * v + K1 * v * v / 2) / NORM, xAt = (u, v) => V.cx + (u - COLS / 2) * V.cw * rowS(v);
const spot = (col, row) => ({ x: xAt(col + .5, row + .5), y: yAt(row + .62), s: Math.min(V.cw, V.gh / 8 * 1.03) * rowS(row + .5) });
function inBed(x, y) { return y > yAt(-.2) && y < yAt(8.25) && Math.abs(x - V.cx) < V.cw * 4.75 * rowS(4); }
function cellAt(x, y) { for (let r = 0; r < ROWS; r++) if (y >= yAt(r) && y < yAt(r + 1)) { const col = Math.floor((x - V.cx) / (V.cw * rowS(r + .5)) + COLS / 2); return col >= 0 && col < COLS ? r * COLS + col : -1; } return -1; }
function lampSpot(e) { const i = edgeInfo(e), o = .5 + .28; let c = i.col + .5, r = i.row + .5; if (i.col < 0) c = .5 - o; if (i.col === COLS) c = COLS - .5 + o; if (i.row < 0) r = .5 - o - .05; if (i.row === ROWS) r = ROWS - .5 + o; return { x: xAt(c, r), y: yAt(r + .12), s: V.cw * rowS(r) }; }
function lampAt(x, y) { let best = -1, d = V.cw * .42; for (let e = 0; e < EDGES; e++) { const p = lampSpot(e), q = Math.hypot(p.x - x, p.y - 6 - y); if (q < d) { d = q; best = e; } } return best; }

function paintBack() {
  const c = back.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); const hz = V.horizon;
  let k = c.createLinearGradient(0, 0, 0, hz); k.addColorStop(0, '#152a4a'); k.addColorStop(.6, '#2b5468'); k.addColorStop(1, '#6b9a93'); c.fillStyle = k; c.fillRect(0, 0, W, hz + 2);
  for (let i = 0; i < W * hz / 2600; i++) { const y = hash(i + 41) ** 1.4 * hz * .85; c.globalAlpha = .12 + hash(i + 7) * .3 * (1 - y / hz); c.fillStyle = '#eaf3e6'; c.beginPath(); c.arc(hash(i + 3001) * W, y, .5 + hash(i + 99) * .7, 0, TAU); c.fill(); } c.globalAlpha = 1;
  const hill = (base, amp, col, f, o) => { c.beginPath(); c.moveTo(0, hz + 60); for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, hz - base - amp * (Math.sin(x / f + o) + .5 * Math.sin(x / f * 2.3 + o * 2))); c.lineTo(W, hz + 60); c.fillStyle = col; c.fill(); };
  hill(30, 13, '#4d8084', 210, 1); hill(14, 10, '#33686b', 150, 3.4);
  // trees along the far wall, kept low behind the garden
  for (let i = 0; i < W / 26; i++) { const x = i * 26 + hash(i + 60) * 22, away = clamp(Math.abs(x - V.cx) / (V.cw * 5.4) - .85), h = 14 + hash(i + 80) * 12 + away * 95 * (.5 + hash(i + 61) * .6); c.fillStyle = i % 2 ? '#1c4a4d' : '#235557'; c.beginPath(); c.ellipse(x, hz + 6 - h * .45, 13 + h * .24, h * .62, 0, 0, TAU); c.fill(); }
  k = c.createLinearGradient(0, hz, 0, H); k.addColorStop(0, '#2c6858'); k.addColorStop(.4, '#22574c'); k.addColorStop(1, '#143f3c'); c.fillStyle = k; c.fillRect(0, hz, W, H - hz);
  for (let i = 0; i < W * (H - hz) / 420; i++) { const y = hz + 4 + hash(i + 11) * (H - hz), x = hash(i + 7001) * W, s = 3 + 6 * (y - hz) / (H - hz); stroke(c, i % 3 ? 'rgba(90,160,120,.25)' : 'rgba(8,38,38,.3)', 1, () => { c.moveTo(x, y); c.lineTo(x + (hash(i) - .5) * 4, y - s); }); }
  // the beds: one strip per pitch, tinted with its colour, with a low stone edge
  const quad = (u0, v0, u1, v1) => { c.beginPath(); c.moveTo(xAt(u0, v0), yAt(v0)); c.lineTo(xAt(u1, v0), yAt(v0)); c.lineTo(xAt(u1, v1), yAt(v1)); c.lineTo(xAt(u0, v1), yAt(v1)); c.closePath(); };
  quad(-.13, -.12, 9.13, 8.24); c.fillStyle = '#0b2c30'; c.fill(); quad(-.1, -.12, 9.1, 8.1); c.fillStyle = '#7d9a8f'; c.fill();
  for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) { quad(q, r, q + 1, r + 1); c.fillStyle = mix((r + q) % 2 ? '#17474a' : '#1b5051', HUES[ROWS - 1 - r], .13); c.fill(); }
  for (let r = 0; r < ROWS; r++) { const h = HUES[ROWS - 1 - r]; for (const u of [-.05, 9.05]) { c.beginPath(); c.arc(xAt(u, r + .5), yAt(r + .5), 4.5, 0, TAU); c.fillStyle = h; c.fill(); }
    for (let q = 0; q < COLS; q++) { const x = xAt(q + .5, r + .5), y = yAt(r + .55); c.beginPath(); c.ellipse(x, y, 2.6, 1.7, 0, 0, TAU); c.fillStyle = alpha(h, .55); c.fill(); } }
}
function daisy(c, x, y, s, hue, t) {
  stroke(c, '#3f8a63', Math.max(1, s * .16), () => { c.moveTo(x, y); c.lineTo(x + t, y - s * 1.5); }); const cx = x + t, cy = y - s * 1.6; c.fillStyle = hue;
  c.beginPath(); for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + s, px = cx + Math.cos(a) * s * .45, py = cy + Math.sin(a) * s * .36; c.moveTo(px + s * .34, py); c.arc(px, py, s * .34, 0, TAU); } c.fill();
  c.beginPath(); c.arc(cx, cy, s * .22, 0, TAU); c.fillStyle = '#fff4cf'; c.fill();
}
function burst(cell, hue) { const p = spot(cell % COLS, cell / COLS | 0); for (let i = 0; i < 5 && sparks.length < 160; i++) sparks.push({ x: p.x, y: p.y - p.s * .6, vx: (Math.random() - .5) * 50, vy: -30 - Math.random() * 55, t: 0, hue }); }

// ----- The sky: the tune as a constellation, with the moon as its playhead -----
const starXY = (t, p) => ({ x: V.sky.x + (t + .5) / beats() * V.sky.w, y: V.sky.y + V.sky.h * (1 - p / 7) });
function starShape(c, x, y, r, n = 5, inner = .45) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - TAU / 4, q = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
function drawSky(c, pos, clock) {
  const n = beats(), S = V.sky, target = mode === 'tunes' ? puzzle.target : null, solved = result && bloomTo === 1;
  c.fillStyle = 'rgba(225,240,225,.13)'; for (let t = 0; t <= n; t += 4) { const x = S.x + t / n * S.w; c.fillRect(x - .5, S.y - 8, 1, S.h + 16); }
  const px = pos == null ? null : S.x + clamp(pos / n) * S.w;
  const mx = px ?? S.x + S.w * .9, my = S.y - 24; // moon
  if (px != null) { const k = c.createLinearGradient(0, my, 0, S.y + S.h + 12); k.addColorStop(0, 'rgba(255,244,207,.4)'); k.addColorStop(1, 'rgba(255,244,207,0)'); c.fillStyle = k; c.beginPath(); c.moveTo(mx - 3, my); c.lineTo(mx + 3, my); c.lineTo(mx + 11, S.y + S.h + 12); c.lineTo(mx - 11, S.y + S.h + 12); c.fill(); }
  glow(c, mx, my, 44, '#fff1c9', .55); c.beginPath(); c.arc(mx, my, 13, 0, TAU); c.fillStyle = '#fff4d6'; c.fill(); c.fillStyle = 'rgba(200,180,140,.45)'; for (const [a, b, r] of [[-4, -3, 3], [5, 2, 2.2], [-1, 6, 1.8]]) { c.beginPath(); c.arc(mx + a, my + b, r, 0, TAU); c.fill(); }
  const line = target || heard; stroke(c, solved ? 'rgba(255,240,200,.75)' : 'rgba(225,240,225,.28)', solved ? 1.8 : 1, () => { let on = false; for (let t = 0; t < n; t++) { const ps = pitches(line[t] || 0); if (!ps.length) continue; const q = starXY(t, ps[ps.length - 1]); if (on) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); on = true; for (const p of ps.slice(0, -1)) { const z = starXY(t, p); c.lineTo(z.x, z.y); c.moveTo(q.x, q.y); } } });
  const R = clamp(S.w / n * .42, 4.5, 8.5);
  for (let t = 0; t < n; t++) {
    const want = target ? target[t] : 0, got = heard[t] || 0, fresh = pos != null ? clamp(1 - (pos - t - .5) / 2.5) * (pos >= t + .5 ? 1 : 0) : 0;
    for (let p = 0; p < 8; p++) {
      const w = want >> p & 1, h = got >> p & 1; if (!w && !h) continue; const { x, y } = starXY(t, p), hue = HUES[p];
      if (h && (w || !target)) { glow(c, x, y, R * (2.6 + fresh * 2.4), hue, .55 + fresh * .45); starShape(c, x, y, R * (1.15 + fresh * .5)); c.fillStyle = mix(hue, '#ffffff', .35 + fresh * .4); c.fill(); }
      else if (w) { starShape(c, x, y, R); c.fillStyle = '#1c3a52'; c.fill(); c.strokeStyle = hue; c.lineWidth = 1.7; c.lineJoin = 'round'; c.stroke(); }
      else { c.save(); c.translate(x, y); stroke(c, '#ffd0c0', 2, () => { const q = R * .6; c.moveTo(-q, -q); c.lineTo(q, q); c.moveTo(q, -q); c.lineTo(-q, q); }); c.restore(); }
    }
  }
}
function drawLamp(c, e, on, hot) {
  const p = lampSpot(e), s = clamp(p.s * .34, 10, 24);
  if (!on) { c.globalAlpha = hot ? 1 : .5; c.beginPath(); c.arc(p.x, p.y - 4, hot ? 5 : 3, 0, TAU); c.fillStyle = '#d8e6c8'; c.fill(); c.globalAlpha = 1; return; }
  const x = p.x, y = p.y; glow(c, x, y - s * .9, s * 3, '#ffd98a', .8);
  stroke(c, '#0b2024', s * .17, () => { c.moveTo(x, y + s * .35); c.lineTo(x, y - s * .3); });
  c.beginPath(); c.moveTo(x - s * .42, y - s * .3); c.lineTo(x - s * .54, y - s * 1.2); c.lineTo(x + s * .54, y - s * 1.2); c.lineTo(x + s * .42, y - s * .3); c.closePath(); c.fillStyle = '#ffe3a0'; c.fill(); c.strokeStyle = '#0b2024'; c.lineWidth = s * .11; c.stroke();
  stroke(c, '#0b2024', s * .08, () => { c.moveTo(x, y - s * 1.2); c.lineTo(x, y - s * .3); });
  c.beginPath(); c.moveTo(x - s * .72, y - s * 1.18); c.lineTo(x, y - s * 1.72); c.lineTo(x + s * .72, y - s * 1.18); c.closePath(); c.fillStyle = '#0b2024'; c.fill();
  const i = edgeInfo(e), ax = DX[i.dir], ay = DY[i.dir]; if (mode === 'tunes' && !run) { const q = s * .75, bx = x + ax * s * 1.05, by = y - s * .55 + ay * s * 1.2; if (ay >= 0) { c.beginPath(); c.moveTo(bx + ax * q, by + ay * q); c.lineTo(bx - ay * q * .55, by - ax * q * .55); c.lineTo(bx + ay * q * .55, by + ax * q * .55); c.closePath(); c.fillStyle = '#ffe3a0'; c.fill(); } }
}
function plantAt(c, col, row, species, st, a = 1) { const p = spot(col, row); c.save(); c.globalAlpha = a; c.translate(p.x, p.y); c.scale(p.s, p.s); drawPlant(c, species, HUES[ROWS - 1 - Math.round(clamp(row, 0, 7))], st); c.restore(); }

let lastT = 0;
function frame(ms) {
  requestAnimationFrame(frame); render(ms / 1000);
}
function render(sec) {
  if (!V) return; const dt = clamp(sec - lastT, 0, .1); lastT = sec; const c = g2, still = calm.matches;
  const clock = now() - (ctx && !silent ? ctx.outputLatency || 0 : 0); let cur = null, pos = null;
  if (run) {
    for (const f of run.frames) if (f.time <= clock) { if (f.beat > run.shown) { run.shown = f.beat; arrive(f); } cur = f; }
    if (cur) pos = (mode === 'free' ? cur.beat % 32 : cur.beat) + clamp((clock - cur.time) / cur.len) + .5; else pos = 0;
    if (run.endAt && clock > run.endAt) { finish(); cur = null; pos = null; }
  }
  bloom += (bloomTo - bloom) * Math.min(1, dt * 1.3);
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(back, 0, 0); c.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawSky(c, pos, clock);
  if (bloom > .01) for (const m of meadow) { const k = clamp((bloom - m.at) * 6); if (k > 0) daisy(c, m.x, m.y, m.s * k, m.hue, still ? 0 : Math.sin(sec * .9 + m.x) * 1.2); }
  // path
  if (saved.path && !(run && run.kind === 'target')) for (const s of path) {
    const col = s.c % COLS, row = s.c / COLS | 0; c.fillStyle = `rgba(255,244,214,${(run ? .3 : .72) * (1 - s.t / beats() * .72)})`;
    for (let i = 0; i < 4; i++) { const q = (i + .5) / 4, x = xAt(col + .5 + DX[s.dir] * q, row + .5 + DY[s.dir] * q), y = yAt(row + .62 + DY[s.dir] * q); if (y > yAt(8.2) || y < yAt(-.2)) continue; c.beginPath(); c.arc(x, y, 1.7, 0, TAU); c.fill(); }
  }
  const mark = (cell, col) => { const x = cell % COLS, y = cell / COLS | 0; c.beginPath(); c.moveTo(xAt(x + .04, y + .04), yAt(y + .04)); c.lineTo(xAt(x + .96, y + .04), yAt(y + .04)); c.lineTo(xAt(x + .96, y + .96), yAt(y + .96)); c.lineTo(xAt(x + .04, y + .96), yAt(y + .96)); c.closePath(); c.strokeStyle = col; c.lineWidth = 2; c.stroke(); };
  if (hover != null && hover >= 0 && !run) mark(hover, 'rgba(255,244,214,.5)'); if (cursor != null) mark(cursor, '#ffd98a');
  for (let e = 0; e < EDGES; e++) if (edgeInfo(e).row < 0) lamp(e);
  function lamp(e) { const on = lanterns.includes(e); if (on || mode === 'free') drawLamp(c, e, on, hoverLamp === e); }
  for (let r = 0; r < ROWS; r++) {
    lamp(r); lamp(r + ROWS);
    for (let q = 0; q < COLS; q++) {
      const i = r * COLS + q, s = cells[i];
      if (lush[i] > .02) for (let k = 0; k < 5; k++) { const h = hash(i * 9 + k), grow = clamp(lush[i] * 1.9 - k * .18); if (grow > 0) { const v = r + .12 + .84 * hash(i * 9 + k + 4000), u = q + .06 + .88 * h; daisy(c, xAt(u, v), yAt(v), V.cw * .085 * grow * rowS(v), mix(HUES[ROWS - 1 - r], '#ffffff', .15 + .4 * hash(i + k * 70)), 0); } }
      if (hint && hint.cell === i && !s) { plantAt(c, q, r, hint.species, {}, .45 + .2 * Math.sin(sec * 4)); mark(i, '#ffd98a'); }
      if (!s || drag && drag.moved && drag.from === i) continue;
      if (isFixed(i) && s !== STONE) { const p = spot(q, r); c.fillStyle = '#e6eee0'; for (let k = 0; k < 9; k++) { const a = k * TAU / 9 + .2; c.beginPath(); c.ellipse(p.x + Math.cos(a) * p.s * .41, p.y + p.s * .02 + Math.sin(a) * p.s * .2, p.s * .045, p.s * .032, 0, 0, TAU); c.fill(); } }
      const ago = clock - struck[i], ring = run && ago >= 0 && ago < 1 ? (1 - ago) ** 2 : 0;
      if (ring > 0 && !still) { const p = spot(q, r); c.strokeStyle = alpha(HUES[ROWS - 1 - r], ring * .9); c.lineWidth = 2; c.beginPath(); c.ellipse(p.x, p.y, p.s * (.3 + ago * .9), p.s * (.15 + ago * .42), 0, 0, TAU); c.stroke(); }
      plantAt(c, q, r, s, { ring, sway: still ? 0 : Math.sin(sec * 1.1 + q * .7 + r) * .025, visits: live.visits[i], flipped: live.flipped[i] });
    }
  }
  for (let e = 0; e < EDGES; e++) if (edgeInfo(e).row === ROWS) lamp(e);
  if (hover != null && hover >= 0 && !run && !drag && !cells[hover] && left(tool) > 0 && KINDS[tool]) { const k = KINDS[tool]; plantAt(c, hover % COLS, hover / COLS | 0, k.sp[lean % k.sp.length], {}, .5); }
  if (drag && drag.moved) { c.save(); c.translate(drag.x, drag.y + V.cw * .3); c.scale(V.cw, V.cw); drawPlant(c, drag.species, HUES[drag.over >= 0 ? pitchOf(drag.over) : pitchOf(drag.from)], {}); c.restore(); if (drag.over >= 0) mark(drag.over, isFixed(drag.over) ? '#ff8b80' : '#ffd98a'); }
  if (run && run.kind === 'garden') {
    const at = (x, y, dir) => { const s = V.cw * rowS(y + .5), bx = xAt(x + .5, y + .5), by = yAt(y + .62) - s * .55 - (still ? 0 : Math.sin(sec * 6 + x) * s * .05); glow(c, bx, by + s * .55, s * .5, '#fff1c9', .35); drawMoth(c, bx, by, s * .27, still ? .1 : sec, dir); };
    if (cur) { const q = clamp((clock - cur.time) / cur.len); for (const m of cur.moths) { const col = m.cell % COLS, row = m.cell / COLS | 0, x = col + DX[m.dir] * q, y = row + DY[m.dir] * q; at(x, y, m.dir); if (!still && Math.random() < .35 && sparks.length < 160) sparks.push({ x: xAt(x + .5, y + .5), y: yAt(y + .62) - V.cw * .5, vx: (Math.random() - .5) * 8, vy: 8, t: .35, hue: '#fff1c9' }); } }
    const next = run.frames.find(f => f.time > clock), t = cur ? cur.beat + 1 : 0, coming = mode === 'free' ? t % every === 0 : puzzle.releases.includes(t);
    if (coming) { const q = cur ? clamp((clock - cur.time) / cur.len) : 1 - clamp((run.frames[0] ? run.frames[0].time - clock : .1) / .15); for (const e of lanterns) { const i = edgeInfo(e); at(i.col + DX[i.dir] * q, i.row + DY[i.dir] * q, i.dir); } }
  }
  sparks = sparks.filter(p => (p.t += dt) < 1); for (const p of sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; c.globalAlpha = 1 - p.t; c.fillStyle = p.hue; c.beginPath(); c.arc(p.x, p.y, 1.9, 0, TAU); c.fill(); } c.globalAlpha = 1;
}

// ----- Tray -----
let trayKey = '';
function drawTools() {
  const show = KINDS.map((k, i) => i).filter(i => mode === 'free' || puzzle.stock[i]), key = mode + (puzzle ? puzzle.i + ':' + puzzle.stock : '');
  if (key !== trayKey) {
    trayKey = key;
    $('tools').innerHTML = show.map(i => `<button data-k="${i}" id="tool${i}"><canvas width="104" height="116"></canvas><b>${KINDS[i].name}</b><i></i><small>${KINDS[i].does}</small></button>`).join('') + `<button data-k="7" id="tool7"><canvas width="104" height="116"></canvas><b>Trowel</b><i></i><small>Lifts a plant.</small></button>`;
    for (const b of $('tools').children) { const c = b.firstChild.getContext('2d'), k = +b.dataset.k; c.translate(52, 92); c.scale(74, 74);
      if (k < 7) drawPlant(c, KINDS[k].sp[0], ['#c589f0', '#f283bd', '#ffab66', '#cdeea0', '#6aaeff', '#ffd86b', '#fff'][k]);
      else { stroke(c, '#c9975b', .13, () => { c.moveTo(.3, -.95); c.lineTo(.12, -.62); }); stroke(c, '#dfe9e6', .06, () => { c.moveTo(.12, -.62); c.lineTo(0, -.42); }); c.beginPath(); c.moveTo(-.2, -.52); c.quadraticCurveTo(.05, -.5, .18, -.3); c.quadraticCurveTo(.05, .02, -.28, .12); c.quadraticCurveTo(-.32, -.25, -.2, -.52); c.fillStyle = '#aebfc0'; c.fill(); } }
  }
  for (const b of $('tools').children) { const k = +b.dataset.k; b.setAttribute('aria-pressed', k === tool); if (k < 7 && mode === 'tunes') { b.querySelector('i').textContent = left(k); b.style.opacity = left(k) ? 1 : .6; } }
  $('about').textContent = tool < 7 ? `${KINDS[tool].name}. ${KINDS[tool].does}` : 'Trowel. Lifts a plant.';
}
$('tools').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.k; if (k === tool) lean ^= 1; tool = k; drawTools(); };

// ----- Hands -----
function useCell(c) {
  const s = cells[c];
  if (tool === 7) return lift(c);
  if (s) {
    if (isFixed(c)) return say('That one was here before you. It stays.');
    const k = KINDS[kindOf(s)]; if (k.sp.length < 2) return say(`${k.name}s have no lean. Drag it to move it.`);
    return edit(() => { cells[c] = k.sp[1 - k.sp.indexOf(s)]; touchCell(c); lean = k.sp.indexOf(cells[c]); });
  }
  if (!(left(tool) > 0)) { const k = KINDS.findIndex((_, i) => left(i) > 0); if (k < 0) return say('The tray is empty. Drag a plant to move it.'); tool = k; }
  const k = KINDS[tool]; edit(() => { cells[c] = k.sp[lean % k.sp.length]; touchCell(c); });
  announce(`${k.name} planted`); if (mode === 'tunes' && !(left(tool) > 0)) { const n = KINDS.findIndex((_, i) => left(i) > 0); if (n >= 0) tool = n; drawTools(); }
}
function lift(c) { if (!cells[c]) return; if (isFixed(c)) return say('That one was here before you. It stays.'); edit(() => { cells[c] = 0; touchCell(c); }); announce('Lifted'); }
function toggleLamp(e) { if (mode !== 'free') return; edit(() => { const i = lanterns.indexOf(e); if (i >= 0) lanterns.splice(i, 1); else if (lanterns.length < 4) lanterns.push(e); else { say('Four lanterns is the most this garden can hold.'); return false; } }); }
let hoverLamp = -1; const stage = $('stage');
const at = e => { const a = $('app').getBoundingClientRect(); return { x: e.clientX - a.left, y: e.clientY - a.top }; };
stage.onpointerdown = e => {
  const p = at(e), c = cellAt(p.x, p.y); cursor = null;
  if (e.button === 2) return; stage.setPointerCapture(e.pointerId);
  drag = { from: c, x0: p.x, y0: p.y, ...p, over: c, moved: false, species: c >= 0 ? cells[c] : 0, can: c >= 0 && cells[c] && !isFixed(c), lamp: c < 0 ? lampAt(p.x, p.y) : -1 };
};
stage.onpointermove = e => {
  const p = at(e), c = cellAt(p.x, p.y);
  if (drag) { Object.assign(drag, p, { over: c }); if (drag.can && Math.hypot(p.x - drag.x0, p.y - drag.y0) > 9) drag.moved = true; }
  else if (e.pointerType === 'mouse') { hover = c; hoverLamp = c < 0 && mode === 'free' ? lampAt(p.x, p.y) : -1; }
};
stage.onpointerup = e => {
  const d = drag; drag = null; if (!d) return;
  if (d.moved) { if (d.over === d.from) return; edit(() => { const to = d.over; if (to < 0) cells[d.from] = 0; else { if (isFixed(to)) return false; const t = cells[to]; cells[to] = cells[d.from]; cells[d.from] = t; touchCell(to); } touchCell(d.from); }); return; }
  if (d.from >= 0) { if (d.over === d.from) useCell(d.from); } else if (d.lamp >= 0) toggleLamp(d.lamp);
};
stage.onpointercancel = () => { drag = null; }; stage.onpointerleave = () => { hover = null; hoverLamp = -1; };
stage.oncontextmenu = e => { e.preventDefault(); drag = null; const p = at(e), c = cellAt(p.x, p.y); if (c >= 0) lift(c); };
stage.onblur = () => { cursor = null; };
stage.onkeydown = e => {
  const d = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }[e.key];
  if (d) { e.preventDefault(); if (cursor == null) cursor = 40; else cursor = clamp(cursor % COLS + d[0], 0, 8) + COLS * clamp((cursor / COLS | 0) + d[1], 0, 7); const s = cells[cursor]; announce(`Column ${cursor % COLS + 1}, row ${(cursor / COLS | 0) + 1}, ${s ? KINDS[kindOf(s)].name : 'empty'}`); }
  else if ((e.key === 'Enter' || e.key === ' ') && cursor != null) { e.preventDefault(); useCell(cursor); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && cursor != null) { e.preventDefault(); lift(cursor); }
};
addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName) && e.target.type !== 'range') return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); $(e.shiftKey ? 'btnRedo' : 'btnUndo').click(); return; }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === 'p') $('btnPlay').click(); else if (k === 'l' && mode === 'tunes') $('btnListen').click(); else if (k === 'z') $('btnUndo').click(); else if (k === 'h' && mode === 'tunes') $('btnHint').click();
  else if (/^[1-8]$/.test(k)) { const b = $('tools').children[k - 1]; if (b) b.click(); }
});

// ----- Buttons -----
$('btnPlay').onclick = () => run && run.kind === 'garden' ? (stop(), heard = []) : start('garden');
$('btnListen').onclick = () => run && run.kind === 'target' ? (stop(), heard = []) : start('target');
$('btnUndo').onclick = () => { if (undo.length) { redo.push(snap()); restore(undo.pop()); } };
$('btnRedo').onclick = () => { if (redo.length) { undo.push(snap()); restore(redo.pop()); } };
$('btnClear').onclick = () => edit(() => { cells.forEach((s, c) => { if (s && !isFixed(c)) { cells[c] = 0; touchCell(c); } }); });
$('btnPath').onclick = () => { saved.path = !saved.path; save(); pathLabel(); };
const pathLabel = () => { $('btnPath').textContent = saved.path ? 'Hide path' : 'Show path'; $('btnPath').setAttribute('aria-pressed', saved.path); };
$('btnHint').onclick = () => {
  const todo = []; puzzle.answer.forEach((s, c) => { if (s && cells[c] !== s) todo.push(c); });
  if (!todo.length) return say('Every plant is where one answer wants it. Release the moth.');
  // the first one the moth would meet in the finished garden
  const sim = new Sim({ cells: puzzle.answer, lanterns, releases: puzzle.releases }), order = []; for (let t = 0; t < puzzle.beats; t++) { const f = sim.step(); order.push(...f.touched, ...f.notes.map(n => n.cell)); }
  todo.sort((a, b) => (order.indexOf(a) + 1 || 999) - (order.indexOf(b) + 1 || 999)); const c = todo[0], sp = puzzle.answer[c];
  if (cells[c]) { hint = null; const same = kindOf(cells[c]) === kindOf(sp); cursor = c; return say(same ? 'One answer has the marked plant leaning the other way.' : `One answer has a ${KINDS[kindOf(sp)].name.toLowerCase()} in the marked square.`); }
  hint = { cell: c, species: sp }; say(`One answer has a ${KINDS[kindOf(sp)].name.toLowerCase()} here.`);
};
$('btnNext').onclick = () => { if (puzzle.i < 0) return showTunes(); let i = puzzle.i; for (let k = 1; k <= TUNES.length; k++) { i = (puzzle.i + k) % TUNES.length; if (!saved.solved[i]) break; if (k === TUNES.length) i = (puzzle.i + 1) % TUNES.length; } openPuzzle(i); };
$('btnGrow').onclick = () => {
  const s = growGarden((Math.random() * 2 ** 31) | 0, 500);
  edit(() => { cells.set(s.cells); cells.forEach((_, c) => touchCell(c)); lanterns.splice(0, 9, ...s.lanterns); every = s.every; $('every').value = every; }); lush.fill(0); bloom = bloomTo = 0; start('garden');
};
$('every').onchange = e => { every = +e.target.value; if (run && run.sim) run.sim.every = every; changed(); };
$('scale').innerHTML = SCALES.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');
$('scale').onchange = e => { scale = +e.target.value; changed(); };
$('tempo').value = tempo; $('tempo').oninput = e => { tempo = saved.tempo = +e.target.value; if (mode === 'free') saved.free = encode(freeState()); save(); };
const muteLabel = () => { $('btnSound').textContent = saved.mute ? 'Unmute' : 'Mute'; $('btnSound').setAttribute('aria-pressed', saved.mute); };
$('btnSound').onclick = () => { saved.mute = !saved.mute; save(); if (synth) synth.master.gain.setTargetAtTime(saved.mute ? 0 : .8, ctx.currentTime, .03); muteLabel(); };
$('btnFree').onclick = () => { if (mode !== 'free') openFree(decode(saved.free || '') || firstGarden()); };
const firstGarden = () => ({ ...growGarden(FIRST_SEED), scale: 0, tempo: 204 });
const FIRST_SEED = 6;
function showTunes() {
  const n = TUNES.filter((_, i) => saved.solved[i]).length; $('tally').textContent = `${n} of ${TUNES.length} played. Open any of them, in any order.`;
  $('tuneList').innerHTML = CHAPTERS.map(([name], k) => `<h3>${name}</h3><div class="list">` + TUNES.slice(k * 4, k * 4 + 4).map(p => {
    const w = 160 / p.beats, pts = []; let dots = ''; p.target.forEach((m, t) => pitches(m).forEach((q, j, a) => { const x = (t + .5) * w, y = 40 - q * 5; dots += `<circle cx="${x}" cy="${y}" r="2.6" fill="${HUES[q]}"/>`; if (j === a.length - 1) pts.push(x + ',' + y); }));
    return `<button data-i="${p.i}" class="${saved.solved[p.i] ? 'done' : ''}" aria-current="${mode === 'tunes' && puzzle.i === p.i}"><svg viewBox="0 0 160 44" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="#cfe3d6" stroke-opacity=".35"/>${dots}</svg><span><b>${p.i + 1}. ${p.name}</b>${saved.solved[p.i] ? '<em>Played</em>' : ''}</span></button>`;
  }).join('') + '</div>').join('');
  $('dlgTunes').showModal();
}
$('btnTunes').onclick = () => { showTunes(); };
$('tuneList').onclick = e => { const b = e.target.closest('button'); if (b) { $('dlgTunes').close(); openPuzzle(+b.dataset.i); } };
$('btnHelp').onclick = () => $('dlgHelp').showModal();
document.querySelectorAll('[data-shut]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
const link = tag => PAGE + '#' + tag;
const riddleOf = g => { const p = buildPuzzle({ name: 'A riddle', cells: g.cells, lanterns: g.lanterns, beats: 32, fixed: [], releases: [0, 1, 2, 3].map(k => k * g.every).filter(t => t < 32) }, -1); p.scale = g.scale; return p; };
$('btnShare').onclick = () => {
  const code = encode(freeState()), ok = riddleOf(freeState()).starCount > 0; $('linkGarden').value = link('garden-' + code); $('linkRiddle').value = link('riddle-' + code); $('riddleRow').hidden = !ok;
  $('riddleSay').textContent = ok ? 'They get the tune, the lanterns and your plants in the tray, and must work out where everything goes.' : 'This garden is silent so far. Grow something that rings and it can be a riddle.';
  $('openSay').textContent = ''; $('dlgShare').showModal();
};
document.querySelectorAll('[data-copy]').forEach(b => { b.onclick = async () => { const f = $(b.dataset.copy), was = b.dataset.was || (b.dataset.was = b.textContent); f.select(); try { await navigator.clipboard.writeText(f.value); b.textContent = 'Copied'; } catch { b.textContent = 'Press Cmd+C'; f.focus(); f.select(); } setTimeout(() => { b.textContent = was; }, 1800); }; });
function openCode(text) {
  const m = /(garden|riddle)-([0-9A-Za-z]+)\s*$/.exec(text || ''), g = m && decode(m[2]); if (!g) return false;
  if (m[1] === 'riddle') { const p = riddleOf(g); if (!p.starCount) return false; tempo = saved.tempo = g.tempo; $('tempo').value = tempo; openPuzzle(0, p); } else openFree(g); return true;
}
$('btnOpen').onclick = () => { if (openCode($('linkIn').value)) { $('dlgShare').close(); $('linkIn').value = ''; } else $('openSay').textContent = 'That is not a garden link. It should end in garden- or riddle- and a long code.'; };
addEventListener('hashchange', () => openCode(location.hash));

new ResizeObserver(resize).observe($('stage'));
addEventListener('resize', resize);
muteLabel(); pathLabel();
if (!openCode(location.hash)) { if (saved.mode === 'free') openFree(decode(saved.free || '') || firstGarden()); else openPuzzle(clamp(saved.last | 0, 0, TUNES.length - 1)); }
resize(); requestAnimationFrame(frame);
window.mothsong = { render, get state() { return { mode, index, cells, lanterns, heard, result, run, tempo, V, puzzle }; }, spot, lampSpot, openPuzzle, TUNES, encode, decode, growGarden, songScore, tuneOf, Synth, playBeat, midiOf, SCALES, VOICES, Sim, setCells(a) { edit(() => { cells.set(a); }); } };
}
</script>
</body>
</html>
