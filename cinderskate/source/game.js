// Drawing the living things, reading the controls, and running the night.
{
const $ = i => document.getElementById(i), TAU = Math.PI * 2, W = 1120, H = 700;
const ice = $('ice'), trees = $('trees'), fx = $('fx'), g = fx.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lake = Lake(ice);
if (!lake) { $('title').innerHTML = '<h1>Cinderskate</h1><p>This browser has WebGL switched off, and the lake needs it.</p>'; throw Error('no webgl'); }
let store = {}; try { store = JSON.parse(localStorage.cinderskate || '{}'); } catch { }
const save = () => { try { localStorage.cinderskate = JSON.stringify(store); } catch { } };
let S, mode = 'title', bot, time = 0, acc = 0, slow = 1, slowT = 0, shake = 0, punch = 0, flash = 0, parts = [], rings = [], words = [], rot = 0, endT = 0, taught = !!store.best, lineT = 0, snd = null, muted = !!store.mute, shownHeat = 1;
let cw, chh, dpr, zoom, scale = 1;

// ---- window and trees ---------------------------------------------------
function size() {
  cw = innerWidth; chh = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); zoom = Math.min(cw / (W - 24), chh / (H - 24));
  const q = Math.min(dpr, 1.6) * scale; ice.width = cw * q; ice.height = chh * q; fx.width = cw * dpr; fx.height = chh * dpr; trees.width = cw * dpr; trees.height = chh * dpr; drawTrees();
}
function drawTrees() {
  const c = trees.getContext('2d'), hw = cw / zoom / 2, hh = chh / zoom / 2; c.setTransform(dpr * zoom, 0, 0, dpr * zoom, cw * dpr / 2 - W / 2 * dpr * zoom, chh * dpr / 2 - H / 2 * dpr * zoom);
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, list = [];
  for (let i = 0; i < 2600; i++) { const x = W / 2 + (r() * 2 - 1) * (hw + 30), y = H / 2 + (r() * 2 - 1) * (hh + 50), z = S.shore(x, y - 3); const k = r(); if (z > .035 + (k < .3 ? .0 : .05)) list.push([x, y, 13 + r() * 17 * Math.min(1.4, .7 + z * 2), r()]); }
  const kept = []; list.forEach(t => { if (!kept.some(o => Math.abs(o[0] - t[0]) < 10 && Math.abs(o[1] - t[1]) < 8)) kept.push(t); }); kept.sort((a, b) => a[1] - b[1]);
  for (const [x, y, h, q] of kept) {
    c.fillStyle = 'rgba(8,18,34,.34)'; c.beginPath(); c.ellipse(x + h * .28, y + 1, h * .5, h * .16, 0, 0, TAU); c.fill();
    const w = h * .42; for (let i = 0; i < 4; i++) { const b = y - i * h * .30, ww = w * (1 - i * .2), t = b - h * .52; c.fillStyle = ['#0c1c28', '#0f2430', '#0b1a2a'][q * 3 | 0]; c.beginPath(); c.moveTo(x, t); c.lineTo(x + ww, b); c.quadraticCurveTo(x, b + ww * .28, x - ww, b); c.fill();
      c.fillStyle = 'rgba(176,200,224,.62)'; c.beginPath(); c.moveTo(x, t); c.lineTo(x - ww * .92, b - 1); c.quadraticCurveTo(x - ww * .5, b - h * .10, x - ww * .22, b - h * .05); c.quadraticCurveTo(x - ww * .1, b - h * .2, x + ww * .12, t + h * .16); c.fill(); }
  }
}

// ---- creatures ------------------------------------------------------------
const lit = (x, y) => { const d = Math.hypot(x - S.e.x, y - S.e.y); return Math.exp(-d * d / 26000) * (.4 + .6 * S.e.heat); };
function shadow(x, y, r, up = 0) {                             // thrown away from the ember
  const dx = x - S.e.x, dy = y - S.e.y, d = Math.hypot(dx, dy) || 1, l = Math.min(150, 30 + d * .55), a = Math.min(.5, 34 / (d + 20) + .10) * S.e.heat ** .4, ux = dx / d, uy = dy / d, q = 1.5 + l / 160;
  const s = up * .9, gr = g.createLinearGradient(x + ux * s, y + uy * s, x + ux * (l + s), y + uy * (l + s)); gr.addColorStop(0, `rgba(2,8,18,${a})`); gr.addColorStop(1, 'rgba(2,8,18,0)'); g.fillStyle = gr;
  g.beginPath(); g.moveTo(x + ux * s - uy * r, y + uy * s + ux * r); g.lineTo(x + ux * (l + s) - uy * r * q, y + uy * (l + s) + ux * r * q); g.lineTo(x + ux * (l + s) + uy * r * q, y + uy * (l + s) - ux * r * q); g.lineTo(x + ux * s + uy * r, y + uy * s - ux * r); g.fill();
}
const el = (x, y, a, b, r = 0) => { g.moveTo(x + a * Math.cos(r), y + a * Math.sin(r)); g.ellipse(x, y, a, b, r, 0, TAU); };
function beast(o, col, back, eye, walk, crouch) {              // four legs, seen from above. o: length, width, head, snout, tail
  const sw = Math.sin(walk), leg = (x, y, p) => { const q = Math.sin(walk + p) * o.L * .3; g.moveTo(x, y * .6); g.lineTo(x + q, y * 1.25); };
  g.strokeStyle = col; g.lineWidth = o.W * .5; g.lineCap = 'round'; g.beginPath(); leg(o.L * .55, o.W, 0); leg(o.L * .55, -o.W, 3.1); leg(-o.L * .6, o.W, 3.6); leg(-o.L * .6, -o.W, .5); g.stroke();
  if (o.tl) { const tx = -o.L * 1.2 - o.tl, ty = sw * o.W * (crouch ? 1.8 : .9), mx = -o.L * 1.2, my = ty * .35, q = o.t * .75; g.fillStyle = col; g.beginPath(); g.moveTo(-o.L * .7, -1.2); g.quadraticCurveTo(mx, my - q * 1.5, tx, ty); g.quadraticCurveTo(mx, my + q * 1.5, -o.L * .7, 1.2); g.fill(); }
  g.fillStyle = col; g.beginPath(); el(-o.L * .25, sw * .5, o.L * .75, o.W); el(o.L * .4, 0, o.L * .5, o.W * 1.08); el(o.L * 1.0, 0, o.h, o.h * .86); g.fill();
  g.beginPath(); g.moveTo(o.L + o.h * .3, -o.h * .55); g.lineTo(o.L + o.h * .7 + o.s, -o.h * .16); g.lineTo(o.L + o.h * .7 + o.s, o.h * .16); g.lineTo(o.L + o.h * .3, o.h * .55); for (const k of [-1, 1]) { g.moveTo(o.L + o.h * .2, k * o.h * .5); g.lineTo(o.L - o.h * o.ear, k * o.h * 1.25); g.lineTo(o.L - o.h * .6, k * o.h * .3); } g.fill();
  g.fillStyle = back; g.beginPath(); el(-o.L * .1, sw * .4, o.L * .8, o.W * .42); g.fill();
  g.fillStyle = eye; g.shadowColor = eye; g.shadowBlur = 7; g.beginPath(); el(o.L + o.h * .45, -o.h * .42, o.e, o.e * .8); el(o.L + o.h * .45, o.h * .42, o.e, o.e * .8); g.fill(); g.shadowBlur = 0;
}
const WOLF = { L: 11, W: 4.6, h: 4.6, s: 3.6, t: 3.4, tl: 9, ear: .9, e: 1.15 }, FOX = { L: 8.5, W: 3.7, h: 4.1, s: 3.4, t: 6.5, tl: 12, ear: 1.1, e: 1.1 }, BEAR = { L: 19, W: 12, h: 8.5, s: 5, t: 5, tl: 0, ear: .15, e: 1.5 };
const mix = (a, b, k) => `rgb(${a.map((v, i) => v + (b[i] - v) * k | 0)})`;
function foe(f) {
  const l = lit(f.x, f.y), sl = f.slab && S.slabs.find(s => s.id === f.slab), pan = sl ? Math.max(0, sl.age - .2) : 0; let up = 0, sc = 1;
  if (f.k === 'pike' && f.mode !== 'fly') return under(f);
  if (f.air > 0) { const q = 1 - f.air / (f.k === 'pike' ? .5 : .44); up = Math.sin(q * Math.PI) * (f.k === 'pike' ? 26 : 17); }
  if (f.k !== 'rime') shadow(f.x, f.y, KIND[f.k].r * .62, up);
  g.save(); g.translate(f.x, f.y - up); if (pan) g.rotate(Math.sin(time * 34 + f.seed * 9) * .22 * Math.min(1, pan * 3)); sc = (1 + up / 60) * ({ wolf: 1.45, fox: 1.4, bear: 1.25, pike: 1.15 }[f.k] || 1); g.scale(sc, sc);
  if (f.k === 'wolf') { g.rotate(f.a); beast(WOLF, mix([17, 25, 40], [62, 40, 38], l), mix([92, 116, 142], [214, 138, 88], l), '#dff6ff', f.step * .16 + pan * 40); }
  else if (f.k === 'fox') { const c = f.mode === 'crouch'; if (c) { g.save(); g.rotate(f.a); const q = 1 - Math.max(0, f.mt) / .6; g.strokeStyle = `rgba(255,240,220,${.15 + .55 * q})`; g.lineWidth = 2; g.setLineDash([3, 8]); g.beginPath(); g.moveTo(20, 0); g.lineTo(26 + 150 * q, 0); g.stroke(); g.restore(); g.translate(Math.sin(time * 70) * .9, 0); } g.rotate(f.a); if (c) g.scale(.82, 1.18); beast(FOX, mix([176, 200, 216], [255, 226, 194], l), mix([222, 236, 244], [255, 244, 226], l), '#10131c', c ? 0 : f.step * .2 + pan * 44, c); if (c) { g.rotate(-f.a); } }
  else if (f.k === 'bear') { g.rotate(f.a); if (f.mode === 'rear') { const q = 1 + .30 * Math.sin(Math.min(1, (.85 - f.mt) / .6) * 1.57); g.scale(q * .94, q); } beast(BEAR, mix([24, 22, 30], [66, 40, 32], l), mix([52, 50, 64], [150, 88, 56], l), '#ffb7a0', f.step * .09 + pan * 26); }
  else if (f.k === 'rime') { const a = .55 + .2 * Math.sin(time * 3 + f.seed * 9); const gr = g.createRadialGradient(0, 0, 2, 0, 0, 34); gr.addColorStop(0, `rgba(210,240,255,${a})`); gr.addColorStop(1, 'rgba(170,220,255,0)'); g.fillStyle = gr; g.fillRect(-34, -34, 68, 68);
    for (let k = 0; k < 2; k++) { g.save(); g.rotate(time * (k ? -.7 : .5) + f.seed * 6); g.fillStyle = k ? '#f4fcff' : 'rgba(142,196,224,.95)'; const n = k ? 6 : 8, R = k ? 13 : 20; g.beginPath(); for (let i = 0; i < n; i++) { const q = i / n * TAU, r = R * (i % 2 ? .72 : 1); g.lineTo(Math.cos(q) * r, Math.sin(q) * r); g.lineTo(Math.cos(q + TAU / n / 2) * R * .34, Math.sin(q + TAU / n / 2) * R * .34); } g.fill(); g.restore(); }
    g.fillStyle = '#0a1a2a'; const ex = Math.cos(f.a) * 3, ey = Math.sin(f.a) * 3; g.beginPath(); el(ex - 2.7, ey, 1.4, 2.3); el(ex + 2.7, ey, 1.4, 2.3); g.fill(); }
  else if (f.k === 'pike') { g.rotate(Math.atan2(f.vy, f.vx)); fish(1, mix([98, 132, 128], [220, 170, 110], l), '#e6f2e4', time * 26); }
  g.restore();
}
function fish(a, c1, c2, w) {
  g.globalAlpha = a; g.fillStyle = c1; g.beginPath(); g.moveTo(30, 0); g.quadraticCurveTo(22, -5, 12, -7); g.quadraticCurveTo(-8, -8, -22, -2.4 + Math.sin(w) * 3); g.lineTo(-33, -8 + Math.sin(w) * 6); g.lineTo(-29, Math.sin(w) * 5); g.lineTo(-33, 8 + Math.sin(w) * 6); g.lineTo(-22, 2.4 + Math.sin(w) * 3); g.quadraticCurveTo(-8, 8, 12, 7); g.quadraticCurveTo(22, 5, 30, 0); g.moveTo(-9, -6); g.lineTo(-17, -13); g.lineTo(-17, -4); g.moveTo(-9, 6); g.lineTo(-17, 13); g.lineTo(-17, 4); g.fill();
  if (c2) { g.fillStyle = c2; g.beginPath(); for (let i = 0; i < 6; i++) el(9 - i * 5, (i % 2 ? 2.6 : -2.6), 1.9, 1.1); el(18, -3.4, 1.5, 1.5); el(18, 3.4, 1.5, 1.5); g.fill(); } g.globalAlpha = 1;
}
function under(f) {
  g.save(); g.translate(f.x, f.y); const rise = f.mode === 'rise' ? 1 - Math.max(0, f.mt) / .55 : 0;
  if (rise) { g.strokeStyle = `rgba(214,238,250,${.3 + .6 * rise})`; g.lineWidth = 1.8; for (let i = 0; i < 3; i++) { const q = (time * 1.6 + i / 3) % 1; g.globalAlpha = 1 - q; g.beginPath(); g.ellipse(0, 0, 6 + q * 26, 5 + q * 20, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1; }
  g.rotate(f.a); g.scale(1.12 - rise * .1, 1.12); fish(.30 + .35 * rise, '#020a14', null, time * 7); g.scale(.82, .7); fish(.36, '#020a14', null, time * 7);
  g.fillStyle = '#c6f4d8'; g.globalAlpha = .75; g.beginPath(); el(20, -3.6, 1.7, 1.7); el(20, 3.6, 1.7, 1.7); g.fill(); g.restore();
}
function flame() {
  const e = S.e, h = shownHeat, up = e.air > 0 ? Math.sin((1 - e.air / K.leapT) * Math.PI) * 24 : 0, x = e.x, y = e.y - up, r = 6 + 5 * h, sp = Math.hypot(e.vx, e.vy);
  if (up) { g.fillStyle = 'rgba(3,9,18,.45)'; g.beginPath(); g.ellipse(e.x, e.y + 2, r * .9, r * .5, 0, 0, TAU); g.fill(); }
  if (e.safe > 0 && Math.sin(time * 40) > .3) g.globalAlpha = .45;
  g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 1, x, y, 52 * (.5 + h * .6)); gr.addColorStop(0, 'rgba(255,190,96,.75)'); gr.addColorStop(.25, 'rgba(255,112,32,.34)'); gr.addColorStop(1, 'rgba(255,80,10,0)'); g.fillStyle = gr; g.fillRect(x - 70, y - 70, 140, 140);
  g.globalCompositeOperation = 'source-over'; const ux = sp > 5 ? e.vx / sp : 0, uy = sp > 5 ? e.vy / sp : 0, tail = 5 + sp * .05;
  for (const [k, c] of [[1, '#ff5a14'], [.74, '#ff9a2e'], [.48, '#ffe08a']]) {   // tongues lean away from the way you are going, and always a little up
    const R = r * k, bx = -ux * tail * k * 1.5, by = -uy * tail * k * 1.5 - 7 * k; g.fillStyle = c; g.beginPath(); el(x, y, R, R);
    for (let i = 0; i < 3; i++) { const w = Math.sin(time * (17 + i * 5) + i * 2) * 3 * k, l = [1, .7, .62][i] * (1 + .16 * Math.sin(time * 23 + i)), ox = (i - 1) * R * .5 * -uy + (sp < 60 ? (i - 1) * R * .5 : 0), oy = (i - 1) * R * .5 * ux, m = Math.hypot(bx, by) || 1, px = -by / m, py = bx / m; g.moveTo(x + ox + px * R * .62, y + oy + py * R * .62); g.quadraticCurveTo(x + ox + bx * .5 + px * (w + R * .3), y + oy + by * .5 + py * (w + R * .3), x + ox + bx * l * 1.35 + px * w, y + oy + by * l * 1.35 + py * w); g.quadraticCurveTo(x + ox + bx * .4 - px * R * .5, y + oy + by * .4 - py * R * .5, x + ox - px * R * .62, y + oy - py * R * .62); }
    g.fill(); }
  g.fillStyle = '#3a1206'; const ex = x + ux * r * .28, ey = y + uy * r * .2 + 1, wide = h < .3 ? 1.35 : 1, bl = time % 3.1 < .1 ? .2 : 1; g.beginPath(); el(ex - r * .3, ey, 1.25 * wide, 2.1 * wide * bl); el(ex + r * .3, ey, 1.25 * wide, 2.1 * wide * bl); g.fill(); g.globalAlpha = 1;
}

// ---- small things that fly about ------------------------------------------
const rand = (a, b) => a + Math.random() * (b - a);
function puff(k, x, y, n, v, o = {}) { if (parts.length > 700) return; for (let i = 0; i < n; i++) { const a = rand(0, TAU), s = v * rand(.3, 1); parts.push({ k, x, y, vx: Math.cos(a) * s + (o.vx || 0), vy: Math.sin(a) * s + (o.vy || 0), t: 0, d: rand(.6, 1.2) * (o.d || .7), r: rand(.6, 1.4) * (o.r || 3), a, z: 0, vz: o.vz ? rand(.4, 1) * o.vz : 0, spin: rand(-9, 9) }); } }
function drawParts(dt) {
  for (const p of parts) { p.t += dt; const dr = p.k === 'shard' ? 1.2 : 2.4; p.vx *= 1 - dr * dt; p.vy *= 1 - dr * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.vz || p.z) { p.vz -= 420 * dt; p.z += p.vz * dt; if (p.z < 0) { p.z = 0; p.vz *= -.3; } } p.a += p.spin * dt; }
  parts = parts.filter(p => p.t < p.d);
  for (const p of parts) { const q = p.t / p.d;
    if (p.k === 'steam') { g.fillStyle = `rgba(200,222,236,${.17 * (1 - q)})`; g.beginPath(); g.arc(p.x, p.y, p.r * (1 + q * 3), 0, TAU); g.fill(); }
    else if (p.k === 'shard') { g.save(); g.translate(p.x, p.y - p.z); g.rotate(p.a); g.fillStyle = `rgba(212,238,250,${.95 * (1 - q * q)})`; g.beginPath(); g.moveTo(-p.r, -p.r * .5); g.lineTo(p.r, -p.r * .2); g.lineTo(p.r * .1, p.r * .8); g.fill(); g.restore(); }
    else if (p.k === 'drop') { g.fillStyle = `rgba(150,205,228,${.9 * (1 - q)})`; g.beginPath(); g.arc(p.x, p.y - p.z, p.r * (1 - q * .5), 0, TAU); g.fill(); }
    else if (p.k === 'cinder') { g.fillStyle = `rgba(255,${190 - 120 * q | 0},60,${1 - q})`; g.beginPath(); g.arc(p.x, p.y, p.r * (1 - q), 0, TAU); g.fill(); }
    else if (p.k === 'bub') { g.strokeStyle = `rgba(170,214,232,${.7 * (1 - q)})`; g.lineWidth = 1; g.beginPath(); g.arc(p.x, p.y, p.r * (.5 + q), 0, TAU); g.stroke(); } }
}
const flakes = Array.from({ length: 90 }, () => [Math.random(), Math.random(), rand(.5, 1.5), Math.random() * TAU]);

// ---- what happened this step ------------------------------------------------
const NAMES = { fox: ['Foxes', 'They crouch, then they jump'], rime: ['Rime', 'It freezes your cuts shut'], pike: ['The pike', 'Stay clear of open water. A sinking slab will crush it'], bear: ['The bear', 'When it rears up, the ice is about to break'] };
function line(b, t, d = 3.6) { const n = $('line'); n.textContent = ''; if (b) { const q = document.createElement('b'); q.textContent = b; n.append(q); } n.append(t); n.style.opacity = 1; lineT = d; }
function events() {
  const A = mode === 'title' ? null : snd;
  for (const v of S.ev) switch (v.k) {
    case 'close': { A?.close(v.x, v.area, v.n); const big = Math.min(1, Math.sqrt(v.area) / 60); shake = Math.max(shake, 3 + 9 * big + v.n); flash = 1; rings.push({ x: v.x, y: v.y, t: .01, p: .3 + big });
      const s = S.slabs[S.slabs.length - 1], c = S.slabs.find(q => q.x === v.x) || s; if (c) for (let i = 0; i < 10 + 40 * big; i++) { const q = c.cells[Math.random() * c.cells.length | 0]; puff('shard', (q % 280) * 4, (q / 280 | 0) * 4, 1, 60, { vz: 150, d: .8, r: 3.2 }); }
      if (v.n) { slow = .12; slowT = .07 + .045 * Math.min(6, v.n); punch = Math.min(.05, .012 * v.n + .01 * big); words.push({ x: v.x, y: v.y, t: 0, s: '' + v.pts, z: Math.min(74, 30 + 9 * v.weight), n: v.n }); if (A) A.duck = A.now() + .25; if (mode === 'play' && !taught) { taught = true; line('', 'Catch several in one loop and the points multiply', 4.5); } } break; }
    case 'sink': A?.sink(v.x, v.area, v.n); puff('bub', v.x, v.y, 8 + Math.min(30, v.area / 40), Math.sqrt(v.area) * 2.4, { d: 1.6, r: 3 }); shake = Math.max(shake, 3); break;
    case 'gulp': A?.gulp(v.x); puff('drop', v.x, v.y, 16, 80, { vz: 170, d: .7, r: 2.4 }); rings.push({ x: v.x, y: v.y, t: .01, p: .8 }); break;
    case 'slip': words.push({ x: v.x, y: v.y - 10, t: 0, s: '' + v.pts, z: 22, n: 1 }); break;
    case 'spark': A?.spark(v.x, v.n); puff('cinder', v.x, v.y, 7, 90, { d: .5, r: 2.4 }); break;
    case 'leap': A?.leap(v.x); puff('cinder', v.x, v.y, 9, 70, { d: .5, r: 2.6 }); break;
    case 'touch': A?.touch(v.x); puff(S.e.inWater ? 'drop' : 'shard', v.x, v.y, 9, 90, { vz: 80, d: .5, r: 2 }); break;
    case 'hurt': A?.hurt(v.x); shake = Math.max(shake, 13); puff('cinder', v.x, v.y, 26, 210, { d: .8, r: 3.4 }); slow = .25; slowT = .1; break;
    case 'hiss': A?.hiss(v.x); puff('steam', v.x, v.y, 9, 40, { d: 1.1, r: 6 }); break;
    case 'new': if (mode === 'play' && NAMES[v.by]) line(NAMES[v.by][0], NAMES[v.by][1], 4.5); if (v.by === 'rime') A?.rime(); if (v.by === 'bear') A?.rear(560); break;
    case 'spawn': puff('steam', v.x, v.y, 7, 30, { d: 1, r: 6 }); break;
    case 'howl': A?.howl(v.n); if (mode === 'play') line('A pack', 'All from one side', 2.6); break;
    case 'crouch': A?.crouch(v.x); break;
    case 'pounce': A?.pounce(v.x); puff('steam', v.x, v.y, 6, 40, { r: 4 }); break;
    case 'rise': A?.rise(v.x); break;
    case 'breach': A?.breach(v.x); puff('drop', v.x, v.y, 26, 110, { vz: 230, d: .9, r: 2.8 }); rings.push({ x: v.x, y: v.y, t: .01, p: 1 }); break;
    case 'land': A?.gulp(v.x); puff('shard', v.x, v.y, 14, 110, { vz: 130 }); shake = Math.max(shake, 5); break;
    case 'rear': A?.rear(v.x); break;
    case 'slam': A?.slam(v.x); shake = Math.max(shake, 14); puff('shard', v.x, v.y, 30, 200, { vz: 190, d: .9 }); rings.push({ x: v.x, y: v.y, t: .01, p: 1 }); break;
    case 'out': A?.out(); puff('steam', v.x, v.y, 30, 60, { d: 1.8, r: 9 }); puff('cinder', v.x, v.y, 40, 240, { d: 1.2, r: 3 }); shake = 12; slow = .2; slowT = .5; break;
    case 'dawn': A?.dawn(); break;
  }
  S.ev.length = 0;
}

// ---- one frame --------------------------------------------------------------
function frame(real) {
  time += real; if (mode === 'paused') return;
  slowT -= real; if (slowT <= 0) slow += (1 - slow) * Math.min(1, real * 12); if (calm) slow = 1;
  const inp = read(); acc += real * slow; let n = 0;
  if (!S.over) while (acc >= Sim.DT && n++ < 12) { acc -= Sim.DT; S.step(pilot ? pilot(S) : mode === 'title' ? bot(S) : inp); inp.leap = false; events(); if (S.over) break; } else acc = 0;
  if (acc > .05) acc = 0;
  if (mode === 'title' && (S.over || S.t > 75)) fresh('title');
  if (mode === 'play' && S.over && !endT) endT = S.over === 'dawn' ? 1.6 : 1.0;
  if (endT > 0 && (endT -= real) <= 0) { endT = 0; finish(); }
  draw(real * slow, real);
  if (snd) { const e = S.e, on = mode === 'play' && !S.over; snd.glide(Math.hypot(e.vx, e.vy), Math.min(1, Math.abs(e.w) / 5), e.inWater, on && !(e.air > 0)); let load = 0; for (const f of S.foes) load += KIND[f.k].w; snd.music(snd.now(), on ? Math.min(1, .16 + load / 17 + S.t / 700) : .03, on ? e.heat : 1); }
}
function draw(dt, real) {
  const e = S.e, k = dpr * zoom * (1 + punch), dawn = Math.max(0, Math.min(1, (S.t - K.dawn + 70) / 70)) ** 1.5; shownHeat += (e.heat - shownHeat) * Math.min(1, real * 9);
  shake *= Math.exp(-real * 7); punch *= Math.exp(-real * 5); flash *= Math.exp(-real * 4.5); for (const r of rings) r.t += dt; rings = rings.filter(r => r.t < 1.4);
  const sx = calm ? 0 : Math.sin(time * 91) * shake * .5, sy = calm ? 0 : Math.cos(time * 77) * shake * .5, cx = W / 2 + sx, cy = H / 2 + sy;
  lake.draw(S, { w: cw, h: chh, cx, cy, zoom: zoom * (1 + punch), time, dawn, flash: calm ? flash * .3 : flash, rings, heat: S.over === 'out' ? shownHeat * .6 : shownHeat });
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, fx.width, fx.height); g.setTransform(k, 0, 0, k, fx.width / 2 - cx * k, fx.height / 2 - cy * k); trees.style.transform = `translate(${-sx * zoom}px,${-sy * zoom}px) scale(${1 + punch})`;
  if (e.heat > 0 && e.air <= 0 && dt && Math.random() < real * 34) puff('steam', e.x - e.vx * .13, e.y - e.vy * .13, 1, 12, { d: 1.1, r: 4, vy: -8 });
  if (dt && !S.over && Math.random() < real * 26) puff('cinder', e.x, e.y - 4, 1, 26, { d: .6, r: 1.8, vx: -e.vx * .1, vy: -e.vy * .1 });
  for (const f of S.foes) if (f.k === 'pike' && f.mode !== 'fly') foe(f);
  for (const s of S.eyes) { const o = Math.min(1, (1.1 - s.t) * 3), bl = Math.sin(s.t * 17) > .9 ? .2 : 1, r = s.k === 'bear' ? 2.6 : 1.8; g.fillStyle = s.k === 'rime' ? '#bfeaff' : s.k === 'bear' ? '#ffb7a0' : '#f2fbff'; g.globalAlpha = o; g.shadowColor = g.fillStyle; g.shadowBlur = 12; g.beginPath(); el(s.x - r * 1.7, s.y, r, r * bl); el(s.x + r * 1.7, s.y, r, r * bl); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1; }
  if (!taught && mode === 'play') { const f = S.foes.filter(f => f.k !== 'pike' && !f.slab)[0]; if (f && S.shore(f.x, f.y) < -.05) { g.strokeStyle = 'rgba(255,190,120,.75)'; g.lineWidth = 2.4; g.setLineDash([9, 9]); g.lineDashOffset = -time * 60; g.beginPath(); g.arc(f.x, f.y, 62, 0, TAU); g.stroke(); g.setLineDash([]); if (lineT <= 0) line('', 'Skate a full loop around it', 1); } }
  for (const f of S.foes.filter(f => !(f.k === 'pike' && f.mode !== 'fly')).sort((a, b) => a.y - b.y)) foe(f);
  g.globalCompositeOperation = 'lighter'; for (const s of S.sparks) { const a = Math.min(1, (K.sparkLife - s.age) * 1.2), r = 15 + 3 * Math.sin(time * 9 + s.age * 5), gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r); gr.addColorStop(0, `rgba(255,226,150,${a})`); gr.addColorStop(.25, `rgba(255,140,40,${a * .7})`); gr.addColorStop(1, 'rgba(255,90,10,0)'); g.fillStyle = gr; g.fillRect(s.x - r, s.y - r, r * 2, r * 2); } g.globalCompositeOperation = 'source-over';
  if (S.over !== 'out') flame(); drawParts(dt);
  g.textAlign = 'center'; g.textBaseline = 'middle'; for (const w of words) { w.t += real; const q = w.t / 1.25, p = Math.min(1, w.t * 9), s = w.z * (p < 1 ? .4 + p * .8 : 1.2 - Math.min(.2, (w.t - .11) * 1.4)); g.globalAlpha = Math.max(0, Math.min(1, (1 - q) * 3)); g.font = `700 ${s}px "Grenze Gotisch",Georgia`; g.lineWidth = s * .16; g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,8,4,.75)'; g.strokeText(w.s, w.x, w.y - 14 * q); g.fillStyle = w.n > 1 ? '#ffd08a' : '#fff1dc'; g.fillText(w.s, w.x, w.y - 14 * q); } g.globalAlpha = 1; words = words.filter(w => w.t < 1.25);
  const hw = cw / zoom, hh = chh / zoom; g.fillStyle = 'rgba(226,238,248,.55)'; g.beginPath(); for (const f of flakes) { const x = (f[0] + time * .012 * f[2] + .006 * Math.sin(time + f[3])) % 1, y = (f[1] + time * .035 * f[2]) % 1; el(W / 2 + (x - .5) * hw, H / 2 + (y - .5) * hh, f[2], f[2]); } g.fill();
  hud(real);
}
let hs = -1, pop = 0;
function hud(real) {
  if (hs !== S.score) { hs = S.score; $('score').textContent = hs; } $('heat').firstChild.style.transform = `scaleX(${Math.max(0, shownHeat)})`; $('heat').className = S.e.heat < .28 && !S.over ? 'low' : '';
  const q = Math.min(1, S.t / K.dawn), x = -116 + 232 * q, y = -86 * 2 * q * (1 - q); $('moon').setAttribute('transform', `translate(${x} ${y})`);
  if (lineT > 0 && (lineT -= real) <= 0) $('line').style.opacity = 0;
}

// ---- starting and stopping -----------------------------------------------------
const KIND = Sim.KIND, K = Sim.K;
function fresh(m, seed) { S = Sim(seed === undefined ? Math.random() * 1e9 | 0 : seed); parts = []; words = []; rings = []; acc = 0; slow = 1; slowT = 0; endT = 0; shownHeat = 1; lineT = .01; mode = m; bot = autopilot(); if (cw) drawTrees(); }
const show = id => { for (const p of ['title', 'ends', 'paused']) { $(p).hidden = p !== id; $(p).inert = p !== id; } $('hud').style.opacity = id === 'title' ? 0 : 1; };
function start(seed) { wake(); fresh('play', seed); show(null); bestLine(); document.activeElement?.blur(); if (taught) line('', 'The night begins', 1.8); }
const bestLine = () => { $('best').textContent = store.best ? 'Best ' + store.best : ''; };
const WHY = { water: 'The lake put you out', cold: 'The cold got in', spent: 'You leapt on your last warmth', wolf: 'A wolf got you', fox: 'A fox got you', rime: 'The rime got you', pike: 'The pike got you', bear: 'The bear got you' };
function finish() {
  mode = 'end'; const rec = S.score > (store.best || 0), d = S.over === 'dawn'; if (rec) store.best = S.score; if (d) store.dawns = (store.dawns || 0) + 1; save();
  $('why').textContent = d ? 'Dawn. You are still burning' : WHY[S.cause] || 'Out'; $('pts').textContent = S.score; const m = S.t / 60 | 0, s = S.t % 60 | 0;
  $('tally').textContent = `${m}:${String(s).padStart(2, '0')} on the ice, ${S.kills} sunk` + (S.biggest > 1 ? `, ${S.biggest} in one loop` : '') + '. ' + (rec ? 'Your best yet.' : store.best ? `Your best is ${store.best}.` : ''); show('ends'); armed = time + .35;
}
let armed = 0;
function pause(on) { if (on && mode === 'play' && !S.over) { mode = 'paused'; show('paused'); snd?.ac.suspend(); } else if (!on && mode === 'paused') { mode = 'play'; show(null); if (!muted) snd?.ac.resume(); } }
function wake() { try { if (!snd) { snd = Sound(new (window.AudioContext || window.webkitAudioContext)()); snd.master.gain.value = muted ? 0 : .8; } snd.ac.resume(); } catch { } }
const mute = () => { muted = !muted; store.mute = muted; save(); if (snd) snd.master.gain.setTargetAtTime(muted ? 0 : .8, snd.now(), .02); line('', muted ? 'Sound off' : 'Sound on', 1.2); };

// ---- controls ---------------------------------------------------------------------
const down = new Set(), MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' }; let leap = false, ptr = null, padWas = false, padStart = false;
addEventListener('keydown', ev => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return; const k = MAP[ev.code]; if (k) { down.add(k); ev.preventDefault(); }
  const go = ev.code === 'Space' || ev.code === 'Enter'; if (go) ev.preventDefault(); if (ev.repeat) return;
  if (go) { if (mode === 'title') start(); else if (mode === 'end') { if (time > armed) start(); } else if (mode === 'paused') pause(false); else leap = true; }
  if (ev.code === 'ShiftLeft' || ev.code === 'ShiftRight') leap = true;
  if (ev.code === 'KeyP' || ev.code === 'Escape') pause(mode === 'play'); if (ev.code === 'KeyM') mute(); if (ev.code === 'KeyR' && mode === 'play') start();
});
addEventListener('keyup', ev => { const k = MAP[ev.code]; if (k) down.delete(k); });
addEventListener('blur', () => { down.clear(); ptr = null; pause(true); }); document.addEventListener('visibilitychange', () => document.hidden && pause(true));
$('go').onclick = () => start(); $('again').onclick = () => { if (time > armed) start(); }; $('paused').onclick = () => pause(false);
let lastTap = -9;
addEventListener('pointerdown', ev => { if (mode !== 'play') return; if (ptr && ev.pointerId !== ptr.id) { leap = true; return; } if (time - lastTap < .28) leap = true; lastTap = time; ptr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; });
addEventListener('pointermove', ev => { if (ptr && ev.pointerId === ptr.id) { ptr.x = ev.clientX; ptr.y = ev.clientY; } });
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, ev => { if (ptr && ev.pointerId === ptr.id) ptr = null; });
function read() {
  let x = down.has('r') - down.has('l'), y = down.has('d') - down.has('u');
  if (ptr) { const dx = (ptr.x - cw / 2) / zoom + W / 2 - S.e.x, dy = (ptr.y - chh / 2) / zoom + H / 2 - S.e.y, d = Math.hypot(dx, dy); if (d > 14) { x = dx / d; y = dy / d; } }
  let pads = []; try { pads = navigator.getGamepads?.() || []; } catch { }
  for (const p of pads) if (p?.connected) { const ax = p.axes[0] || 0, ay = p.axes[1] || 0, m = Math.hypot(ax, ay), b = i => !!p.buttons[i]?.pressed; if (m > .22) { x = ax; y = ay; } if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = -1; if (b(13)) y = 1;
    const a = b(0) || b(1) || b(5) || b(7), st = b(9); if (a && !padWas) { if (mode === 'title' || mode === 'end' && time > armed) start(); else leap = true; } if (st && !padStart) { if (mode === 'play') pause(true); else if (mode === 'paused') pause(false); else start(); } padWas = a; padStart = st; break; }
  const o = { x, y, leap }; leap = false; return o;
}

// ---- go ------------------------------------------------------------------------------
fresh('title'); size(); show('title'); bestLine(); addEventListener('resize', size);
let last = 0, slowFrames = 0, seenFrames = 0, manual = false, pilot = null;
function loop(now) {
  if (manual) return; requestAnimationFrame(loop); let dt = Math.min(.1, (now - last) / 1000 || 0); last = now;
  for (const f of [1 / 60, 1 / 120]) if (Math.abs(dt - f) < .0018) dt = f;                 // an even step looks smoother than an honest one
  if (mode === 'paused') read(); frame(dt);
  if (!document.hidden && ++seenFrames > 90) { slowFrames += dt > .022 ? 1 : -.34; if (slowFrames < 0) slowFrames = 0; if (slowFrames > 45 && scale > .45) { scale *= .8; slowFrames = 0; size(); } }
}
requestAnimationFrame(loop);
window.cinder = { frame, start, step: () => { manual = true; }, get S() { return S; }, get mode() { return mode; }, get scale() { return scale; }, get snd() { return snd; }, set snd(v) { snd = v; }, set(o) { if ('taught' in o) taught = o.taught; if (o.pilot) pilot = o.pilot; }, canvases: [ice, trees, fx] };
}
