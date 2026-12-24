// Cinderskate: the lake and everything on it. No drawing, no sound, so bots can play it in node.
// One rule matters: ice that no longer touches the shore sinks, with whatever is standing on it.
(function (root) {
'use strict';
const W = 1120, H = 700, C = 4, GW = W / C, GH = H / C, N = GW * GH;
const HZ = 120, DT = 1 / HZ;
const CW = GW >> 1, CH = (GH >> 1), CN = CW * CH;           // coarse grid the hunters navigate by

const K = {
  vmax: 268, accel: 620, turn: 5.4, twist: 60, coast: 0.32,                      // skating
  cut: 6.6, lag: 15,                                        // half-width of the melt, ticks it trails behind you
  grace: 0.14, douse: 0.42,                                 // seconds over water for free, then heat lost per second
  leapT: 0.34, leapV: 440, leapCost: 0.025, leapCool: 0.34,
  freeze: 0.175, freezeBase: 0.016,                          // refreezing: from the edges, and everywhere
  loose: 0.55, sink: 0.85,                                  // a slab wobbles, then goes under
  cold0: 0.006, cold1: 0.018,                               // heat lost to the night per second, start and end
  spark: 0.18, sparkLife: 7,
  dawn: 300,
};
const KIND = {
  wolf: { r: 10, w: 1, hurt: 0.19, from: 0 },
  fox:  { r: 9,  w: 2, hurt: 0.23, from: 38 },
  rime: { r: 12, w: 2, hurt: 0.28, from: 82 },
  pike: { r: 13, w: 3, hurt: 0.30, from: 128 },
  bear: { r: 20, w: 4, hurt: 0.36, from: 178 },
};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, k) => a + (b - a) * k;
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function Sim(seed) {
  const rnd = rng(seed), R = (a, b) => a + (b - a) * rnd();
  const ph = [R(0, 6.28), R(0, 6.28), R(0, 6.28), R(0, 6.28)];
  // shore(x,y): below 0 on the lake, above 0 on land
  const shore = (x, y) => {
    const u = (x - W / 2) / (W / 2 - 34), v = (y - H / 2) / (H / 2 - 34), a = Math.atan2(v, u);
    const wob = 0.022 * Math.sin(3 * a + ph[0]) + 0.016 * Math.sin(5 * a + ph[1]) + 0.010 * Math.sin(9 * a + ph[2]) + 0.006 * Math.sin(17 * a + ph[3]);
    return Math.pow(Math.pow(Math.abs(u), 3.6) + Math.pow(Math.abs(v), 3.6), 1 / 3.6) - 0.965 - wob;
  };
  const land = new Uint8Array(N), ice = new Float32Array(N).fill(1), slabOf = new Int16Array(N);
  const glow = new Float32Array(N), sunk = new Float32Array(N), near = new Uint8Array(N);
  for (let y = 0, i = 0; y < GH; y++) for (let x = 0; x < GW; x++, i++) land[i] = shore(x * C + 2, y * C + 2) > 0 ? 1 : 0;
  for (let y = 0; y < GH; y++) { land[y * GW] = land[y * GW + GW - 1] = 1; }
  for (let x = 0; x < GW; x++) { land[x] = land[N - 1 - x] = 1; }
  const roots = [];
  for (let i = GW; i < N - GW; i++) if (!land[i] && (land[i - 1] || land[i + 1] || land[i - GW] || land[i + GW])) roots.push(i);
  let lakeCells = 0; for (let i = 0; i < N; i++) lakeCells += 1 - land[i];

  const S = {
    W, H, C, GW, GH, K, KIND, land, ice, slabOf, glow, sunk, shore, lakeCells,
    t: 0, tick: 0, score: 0, kills: 0, best: 0, over: null, cause: '', ev: [],
    e: { x: W / 2, y: H * 0.6, vx: 0, vy: -90, heat: 1, wet: 0, air: 0, cool: 0, safe: 0, w: 0, inWater: false },
    foes: [], slabs: [], sparks: [], eyes: [], seen: {}, chain: 0, chainT: 0, biggest: 0,
  };
  const e = S.e, trail = [];
  let slabId = 0, dirty = false, nextSpawn = 2.2, nextPack = 55, foeId = 0;
  const say = (k, o) => S.ev.push(Object.assign({ k }, o));
  const at = (x, y) => { const i = (x / C) | 0, j = (y / C) | 0; return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i; };
  const solid = (x, y) => { const i = at(x, y); return i < 0 || land[i] === 1 || ice[i] >= 0.5; };
  S.solid = solid; S.at = at;

  function melt(x, y, r, hot) {
    const x0 = Math.max(0, ((x - r) / C) | 0), x1 = Math.min(GW - 1, ((x + r) / C) | 0), y0 = Math.max(0, ((y - r) / C) | 0), y1 = Math.min(GH - 1, ((y + r) / C) | 0);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = i * C + 2 - x, dy = j * C + 2 - y, k = j * GW + i;
      if (dx * dx + dy * dy > r * r || land[k]) continue;
      if (ice[k] >= 0.5) dirty = true;
      ice[k] = 0; if (hot) glow[k] = 1;
    }
  }
  function openness(x, y, r) {                               // how much of a disc is open water, 0 to 1
    let n = 0, w = 0;
    for (let a = -r; a <= r; a += C) for (let b = -r; b <= r; b += C) if (a * a + b * b <= r * r) { n++; if (!solid(x + a, y + b)) w++; }
    return w / n;
  }
  S.openness = openness;

  // ---- ice --------------------------------------------------------------
  function refreeze(dt) {
    const a = K.freeze * dt / 8 * 2, b = K.freezeBase * dt;
    for (let i = GW + 1; i < N - GW - 1; i++) {
      if (glow[i] > 0) glow[i] = Math.max(0, glow[i] - dt * 0.85);
      if (sunk[i] > 0) sunk[i] = Math.max(0, sunk[i] - dt * 1.3);
      if (ice[i] >= 1 || land[i] || slabOf[i]) continue;
      const n = (ice[i - 1] >= .5) + (ice[i + 1] >= .5) + (ice[i - GW] >= .5) + (ice[i + GW] >= .5) + (ice[i - GW - 1] >= .5) + (ice[i - GW + 1] >= .5) + (ice[i + GW - 1] >= .5) + (ice[i + GW + 1] >= .5);
      let v = ice[i] + a * n + b;
      if (n === 0 && v >= 0.5) v = 0.49;
      ice[i] = v > 1 ? 1 : v;
    }
  }
  const stack = new Int32Array(N * 4), N4 = [-1, 1, -GW, GW];
  let mark = 1; const seen = new Int32Array(N);
  function connect() {
    dirty = false; mark++;
    let n = 0;
    const flood = () => { while (n) { const i = stack[--n];
      for (let q = 0; q < 4; q++) { const j = i + N4[q]; if (seen[j] !== mark && !land[j] && ice[j] >= .5 && !slabOf[j]) { seen[j] = mark; stack[n++] = j; if (cells) cells.push(j); } } } };
    let cells = null;
    for (const i of roots) if (ice[i] >= .5 && !slabOf[i] && seen[i] !== mark) { seen[i] = mark; stack[n++] = i; }
    flood();
    for (let i = GW; i < N - GW; i++) if (seen[i] !== mark && !land[i] && ice[i] >= .5 && !slabOf[i]) {
      cells = [i]; seen[i] = mark; stack[n++] = i; flood(); breakOff(cells); cells = null;
    }
  }
  function breakOff(cells) {
    const id = ++slabId; let cx = 0, cy = 0;
    for (const i of cells) { slabOf[i] = id; cx += (i % GW) * C + 2; cy += ((i / GW) | 0) * C + 2; }
    cx /= cells.length; cy /= cells.length;
    let ax = 0, ay = 0, weight = 0, n = 0; const took = [];
    for (const f of S.foes) {
      if (f.slab || f.air > 0) continue;
      const k = at(f.x, f.y); if (k < 0 || slabOf[k] !== id) continue;
      if (f.k === 'pike' && cells.length < 40) continue;
      f.slab = id; const w = KIND[f.k].w; weight += w; n++; ax += (f.x - cx) * w; ay += (f.y - cy) * w; took.push(f.k);
    }
    let l = Math.hypot(ax, ay); if (l < 1) { const q = R(0, 6.28); ax = Math.cos(q); ay = Math.sin(q); } else { ax /= l; ay /= l; }
    let lo = 1e9, hi = -1e9; for (const i of cells) { const p = -(((i % GW) * C + 2 - cx) * ax + (((i / GW) | 0) * C + 2 - cy) * ay); if (p < lo) lo = p; if (p > hi) hi = p; }
    const s = { id, cells, area: cells.length, x: cx, y: cy, ax, ay, lo, hi: Math.max(hi, lo + 1), age: 0, n, weight, me: slabOf[at(e.x, e.y)] === id };
    S.slabs.push(s);
    let pts = 0;
    if (n) { pts = 10 * weight * weight; S.score += pts; S.kills += n; S.biggest = Math.max(S.biggest, n); S.best = Math.max(S.best, pts); }
    if (cells.length >= 12) say('close', { x: cx, y: cy, area: cells.length, n, weight, pts, took, me: s.me });
  }
  function slabs(dt) {
    for (const s of S.slabs) {
      s.age += dt; const p = (s.age - K.loose) / K.sink; if (p <= 0) continue;
      if (!s.gone) { s.gone = true; if (s.area >= 12) say('sink', { x: s.x, y: s.y, area: s.area, n: s.n }); }
      const cut = s.lo + (s.hi - s.lo) * Math.min(1, p * 1.02);
      for (const i of s.cells) if (slabOf[i] === s.id) {
        const q = -(((i % GW) * C + 2 - s.x) * s.ax + (((i / GW) | 0) * C + 2 - s.y) * s.ay);
        if (q <= cut || p >= 1) { slabOf[i] = 0; ice[i] = 0; sunk[i] = 1; }
      }
    }
    S.slabs = S.slabs.filter(s => s.age < K.loose + K.sink + .05);
  }

  // ---- hunters ----------------------------------------------------------
  const dist = new Int32Array(CN), queue = new Int32Array(CN), open = new Uint8Array(CN);
  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]];
  const F8 = [1, -1, CW, -CW, CW + 1, CW - 1, -CW + 1, -CW - 1];
  function field() {                                          // steps to the ember by way of sound ice
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const i = y * 2 * GW + x * 2, j = i + GW;
      open[y * CW + x] = land[i] | land[i + 1] | land[j] | land[j + 1] | slabOf[i] | slabOf[i + 1] | slabOf[j] | slabOf[j + 1] || ice[i] < .5 || ice[i + 1] < .5 || ice[j] < .5 || ice[j + 1] < .5 ? 0 : 1; }
    dist.fill(1e6); let a = 0, b = 0;
    const cx = clamp((e.x / 8) | 0, 1, CW - 2), cy = clamp((e.y / 8) | 0, 1, CH - 2);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const k = (cy + j) * CW + cx + i; if (open[k]) { dist[k] = 0; queue[b++] = k; } }
    while (a < b) { const k = queue[a++], x = k % CW, y = (k / CW) | 0, d = dist[k] + 1;
      if (x < 1 || y < 1 || x >= CW - 1 || y >= CH - 1) continue;
      for (let i = 0; i < 8; i++) { const q = k + F8[i]; if (open[q] && dist[q] > d) { dist[q] = d; queue[b++] = q; } } }
  }
  function route(f) {                                         // where to head next, or null when cut off
    let x = clamp((f.x / 8) | 0, 0, CW - 1), y = clamp((f.y / 8) | 0, 0, CH - 1), d = dist[y * CW + x];
    if (d >= 1e6) { for (const [i, j] of D8) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < CW && Y < CH && dist[Y * CW + X] < d) { d = dist[Y * CW + X]; x = X; y = Y; } } if (d >= 1e6) return null; }
    const line = Math.hypot(e.x - f.x, e.y - f.y) / 8;
    if (d <= line * 1.12 + 2) return { x: e.x, y: e.y, d: d * 8, clear: true };
    for (let s = 0; s < 5; s++) { let bx = x, by = y; for (const [i, j] of D8) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= CW || Y >= CH) continue; if (dist[Y * CW + X] < d) { d = dist[Y * CW + X]; bx = X; by = Y; } } if (bx === x && by === y) break; x = bx; y = by; }
    return { x: x * 8 + 4, y: y * 8 + 4, d: d * 8, clear: false };
  }
  const push = (f, dx, dy, v, a, dt) => { const l = Math.hypot(dx, dy) || 1; let ax = dx / l * v - f.vx, ay = dy / l * v - f.vy; const m = Math.hypot(ax, ay), s = m > a * dt ? a * dt / m : 1; f.vx += ax * s; f.vy += ay * s; };
  function walk(f, dt, step) {                                // move, but balk at open water
    const nx = f.x + f.vx * dt, ny = f.y + f.vy * dt, s = Math.hypot(f.vx, f.vy) || 1, ahead = step || 9;
    const px = f.x + f.vx / s * ahead, py = f.y + f.vy / s * ahead;
    if (solid(px, py) || !solid(f.x, f.y)) { f.x = nx; f.y = ny; }
    else if (solid(f.x + Math.sign(f.vx) * ahead, f.y)) { f.vy *= .8; f.x = nx; }
    else if (solid(f.x, f.y + Math.sign(f.vy) * ahead)) { f.vx *= .8; f.y = ny; }
    else { f.vx *= .7; f.vy *= .7; }
  }
  const mild = () => lerp(.55, 1, Math.min(1, S.t / 90));   // the first minute forgives more
  function hurt(f, n) {
    if (e.safe > 0 || S.over) return false;
    e.heat -= n * mild(); e.safe = 1.3; const d = Math.hypot(e.x - f.x, e.y - f.y) || 1, ux = (e.x - f.x) / d, uy = (e.y - f.y) / d;
    e.vx = ux * 250; e.vy = uy * 250; f.vx = -ux * 200; f.vy = -uy * 200; f.stun = .7;
    say('hurt', { x: e.x, y: e.y, by: f.k }); S.cause = f.k; return true;
  }
  function drown(f, own) {
    f.dead = true; const w = KIND[f.k].w;
    if (own) { S.score += 5 * w; S.kills++; say('slip', { x: f.x, y: f.y, pts: 5 * w, by: f.k }); }
    for (let i = 0; i < w; i++) { const a = R(0, 6.28); S.sparks.push({ x: f.x, y: f.y, vx: Math.cos(a) * R(20, 70), vy: Math.sin(a) * R(20, 70), age: 0 }); }
    say('gulp', { x: f.x, y: f.y, by: f.k });
  }
  function spawn(k, ang) {
    let a, x, y, tries = 0;
    do { a = ang === undefined ? R(0, 6.283) : ang + R(-.16, .16); let r = 200; while (shore(W / 2 + Math.cos(a) * r * 1.5, H / 2 + Math.sin(a) * r) < .004 && r < 900) r += 5; x = W / 2 + Math.cos(a) * r * 1.5; y = H / 2 + Math.sin(a) * r; }
    while (Math.hypot(x - e.x, y - e.y) < 270 && ++tries < 24 && ang === undefined);
    S.eyes.push({ k, x: clamp(x, 8, W - 8), y: clamp(y, 8, H - 8), t: 1.1 });
    if (!S.seen[k]) { S.seen[k] = true; say('new', { by: k }); }
    return a;
  }
  function direct(dt) {
    for (const s of S.eyes) if ((s.t -= dt) <= 0) {
      S.foes.push({ id: ++foeId, k: s.k, x: s.x, y: s.y, vx: 0, vy: 0, a: Math.atan2(H / 2 - s.y, W / 2 - s.x), air: 0, stun: 0, wet: 0, mode: 'come', mt: R(1, 2.5), side: rnd() < .5 ? -1 : 1, seed: rnd(), step: 0 });
      say('spawn', { by: s.k, x: s.x, y: s.y });
    }
    S.eyes = S.eyes.filter(s => s.t > 0);
    let load = 0; const count = {}; for (const f of S.foes.concat(S.eyes)) { load += KIND[f.k].w; count[f.k] = (count[f.k] || 0) + 1; }
    const T = S.t, cap = 2 + T / 24;
    if (T > nextPack) { nextPack = T + R(38, 50); const n = Math.min(7, 3 + (T / 75 | 0)); let a = spawn('wolf'); for (let i = 1; i < n; i++) spawn('wolf', a); say('howl', { n }); nextSpawn = T + 4.5; return; }
    if (T < nextSpawn) return;
    const fresh = Object.keys(KIND).find(k => T >= KIND[k].from && !S.seen[k]);
    if (fresh) { spawn(fresh); nextSpawn = T + 4; return; }
    if (load >= cap) { nextSpawn = T + .5; return; }
    const bag = [['wolf', 5]];
    if (S.seen.fox) bag.push(['fox', (count.fox || 0) < 4 ? 2.4 : 0]);
    if (S.seen.rime) bag.push(['rime', (count.rime || 0) < 3 ? 1.6 : 0]);
    if (S.seen.pike) bag.push(['pike', (count.pike || 0) < 2 ? 1.2 : 0]);
    if (S.seen.bear) bag.push(['bear', (count.bear || 0) < 2 ? 1.1 : 0]);
    let q = rnd() * bag.reduce((s, b) => s + b[1], 0), k = 'wolf'; for (const b of bag) if ((q -= b[1]) <= 0) { k = b[0]; break; }
    const a = spawn(k); let n = 1; if (k === 'wolf') while (n < 3 && load + n < cap + 1 && rnd() < .6) { spawn('wolf', a); n++; }   // they come in twos and threes
    nextSpawn = T + lerp(3.6, 1.5, Math.min(1, T / 250)) * R(.7, 1.3) * (1 + .5 * (n - 1));
  }
  function foes(dt) {
    const late = Math.min(1, S.t / 250);
    for (const f of S.foes) {
      const kd = KIND[f.k], dx = e.x - f.x, dy = e.y - f.y, d = Math.hypot(dx, dy) || 1;
      f.mt -= dt; f.step += Math.hypot(f.vx, f.vy) * dt;
      if (f.slab) {                                           // riding a loose slab: scrabble, slide, go under
        const s = S.slabs.find(s => s.id === f.slab);
        if (!s) { drown(f); continue; }
        const k = at(f.x, f.y); if (slabOf[k] !== f.slab) { drown(f); continue; }
        const g = s.age > K.loose * .5 ? 90 : 0; f.vx = f.vx * .97 + s.ax * g * dt; f.vy = f.vy * .97 + s.ay * g * dt;
        if (slabOf[at(f.x + f.vx * dt, f.y + f.vy * dt)] === f.slab) { f.x += f.vx * dt; f.y += f.vy * dt; } continue;
      }
      if (f.stun > 0) { f.stun -= dt; f.vx *= .985; f.vy *= .985; f.x += f.vx * dt; f.y += f.vy * dt; }
      else if (f.k !== 'pike' && shore(f.x, f.y) > -.012 && f.air <= 0 && f.mode === 'come') { push(f, W / 2 - f.x, H / 2 - f.y, 90, 500, dt); f.x += f.vx * dt; f.y += f.vy * dt; }
      else if (f.k === 'wolf') {
        const r = route(f), v = lerp(90, 158, late) * (.92 + f.seed * .16); let gx, gy;
        if (r) { gx = r.x - f.x; gy = r.y - f.y; if (r.d > 130) { const l = Math.hypot(gx, gy) || 1, q = f.side * .55 * l; const ox = gx; gx -= gy / l * q; gy += ox / l * q; } }
        else { gx = -dy * f.side + dx * .35; gy = dx * f.side + dy * .35; if (f.mt < 0) { f.mt = R(.8, 2); f.side *= -1; } }
        for (const o of S.foes) if (o !== f && o.k !== 'pike') { const ox = f.x - o.x, oy = f.y - o.y, q = ox * ox + oy * oy; if (q < 900 && q > .1) { gx += ox / q * 900; gy += oy / q * 900; } }
        push(f, gx, gy, r ? v : v * .55, 460, dt); walk(f, dt);
      } else if (f.k === 'fox') {
        if (f.mode === 'crouch') { f.vx *= .93; f.vy *= .93; f.a = Math.atan2(f.ay, f.ax);
          if (f.mt < 0) { f.mode = 'fly'; f.air = .44; f.vx = f.ax * 450; f.vy = f.ay * 450; say('pounce', { x: f.x, y: f.y }); } }
        else if (f.mode === 'fly') { f.air -= dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.air <= 0) { f.air = 0; f.mode = 'skid'; f.mt = .75; f.vx *= .62; f.vy *= .62; } }
        else if (f.mode === 'skid') { f.vx *= 1 - 1.9 * dt; f.vy *= 1 - 1.9 * dt; f.x += f.vx * dt; f.y += f.vy * dt; if (f.mt < 0) { f.mode = 'come'; f.mt = R(1.1, 2.2); } }
        else { const r = route(f); let gx = dx, gy = dy; if (r && !r.clear) { gx = r.x - f.x; gy = r.y - f.y; } if (d < 130) { gx = -dy * f.side; gy = dx * f.side; }
          push(f, gx, gy, lerp(120, 150, late), 420, dt); walk(f, dt);
          if (d < 185 && f.mt < 0) { const px = e.x + e.vx * .55 - f.x, py = e.y + e.vy * .55 - f.y, l = Math.hypot(px, py) || 1; f.ax = px / l; f.ay = py / l; f.mode = 'crouch'; f.mt = lerp(.62, .46, late); say('crouch', { x: f.x, y: f.y }); } }
      } else if (f.k === 'rime') {
        push(f, dx, dy, lerp(66, 96, late), 200, dt); f.x += f.vx * dt; f.y += f.vy * dt;
        for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (i * i + j * j <= 25) { const k = at(f.x + i * C, f.y + j * C); if (k > 0 && !land[k] && !slabOf[k] && ice[k] < 1) { ice[k] = Math.min(1, ice[k] + dt * 5); if (glow[k] > .3) glow[k] = .3; } }
      } else if (f.k === 'bear') {
        if (f.mode === 'rear') { f.vx *= .9; f.vy *= .9; if (f.mt < 0) { slam(f); f.mode = 'come'; f.mt = lerp(5, 3.4, late); } }
        else { const r = route(f); let gx = dx, gy = dy; if (r && !r.clear && r.d < d * 1.6) { gx = r.x - f.x; gy = r.y - f.y; }
          push(f, gx, gy, lerp(62, 84, late), 200, dt); walk(f, dt, 26); if (d < 230 && f.mt < 0) { f.mode = 'rear'; f.mt = .85; say('rear', { x: f.x, y: f.y }); } }
      } else if (f.k === 'pike') pike(f, dx, dy, d, dt, late);
      if (f.mode !== 'crouch' && Math.hypot(f.vx, f.vy) > 8) { let q = Math.atan2(f.vy, f.vx) - f.a; q = Math.atan2(Math.sin(q), Math.cos(q)); f.a += q * Math.min(1, dt * 11); }
      if (f.k !== 'pike') {
        f.x = clamp(f.x, 6, W - 6); f.y = clamp(f.y, 6, H - 6);
        if (f.air <= 0 && !solid(f.x, f.y) && f.k !== 'rime') { f.wet += dt; if (f.wet > (f.k === 'bear' ? .7 : .16)) { drown(f, true); continue; } } else f.wet = 0;
        const lo = f.k === 'fox' && f.air > 0;
        if (d < kd.r + 7 && (e.air <= 0 || lo)) hurt(f, kd.hurt);
      }
    }
    S.foes = S.foes.filter(f => !f.dead);
  }
  function slam(f) {
    say('slam', { x: f.x, y: f.y }); const n = 6, a0 = R(0, 6.28);
    for (let i = 0; i < n; i++) { let a = a0 + i * 6.283 / n + R(-.2, .2), x = f.x + Math.cos(a) * 24, y = f.y + Math.sin(a) * 24; const len = R(110, 170);
      for (let l = 0; l < len; l += 4) { melt(x, y, 4.6 * (1 - l / len * .3), false); a += R(-.22, .22); x += Math.cos(a) * 4; y += Math.sin(a) * 4; } }
  }
  function pike(f, dx, dy, d, dt, late) {
    if (f.mode === 'rise') { f.vx *= .9; f.vy *= .9; if (f.mt < 0) { f.mode = 'fly'; f.air = f.airT = .5; const px = e.x + e.vx * .22 - f.x, py = e.y + e.vy * .22 - f.y, l = Math.hypot(px, py) || 1, v = Math.min(l + 30, 170) / .5; f.vx = px / l * v; f.vy = py / l * v; say('breach', { x: f.x, y: f.y }); } return; }
    if (f.mode === 'fly') { f.air -= dt; f.x += f.vx * dt; f.y += f.vy * dt; if (d < 21) hurt(f, KIND.pike.hurt); f.stun = 0;
      if (f.air <= 0 || shore(f.x, f.y) > -.03) { f.air = 0; f.mode = 'come'; f.mt = lerp(4.5, 2.8, late); f.vx *= .3; f.vy *= .3; melt(f.x, f.y, 17, false); say('land', { x: f.x, y: f.y }); } return; }
    // below the ice: shadow the ember, and look for a hole to come up through
    const v = lerp(120, 165, late); if (d > 46) push(f, dx, dy, v, 260, dt); else push(f, -dy * f.side, dx * f.side, v * .7, 260, dt);
    f.x = clamp(f.x + f.vx * dt, 30, W - 30); f.y = clamp(f.y + f.vy * dt, 30, H - 30);
    if (f.mt < 0 && d < 135 && openness(f.x, f.y, 12) > .8) { f.mode = 'rise'; f.mt = .55; say('rise', { x: f.x, y: f.y }); }
  }

  // ---- the ember ----------------------------------------------------------
  function ember(inp, dt) {
    let ix = inp.x || 0, iy = inp.y || 0; const m = Math.hypot(ix, iy); if (m > 1) { ix /= m; iy /= m; }
    e.cool -= dt; e.safe -= dt;
    if (inp.leap && e.air <= 0 && e.cool <= 0) {
      let ux = ix, uy = iy; const l = Math.hypot(ux, uy), s = Math.hypot(e.vx, e.vy); if (l < .2) { ux = s > 1 ? e.vx / s : 0; uy = s > 1 ? e.vy / s : -1; } else { ux /= l; uy /= l; }
      e.vx = ux * K.leapV; e.vy = uy * K.leapV; e.air = K.leapT; e.heat -= K.leapCost; e.wet = 0; say('leap', { x: e.x, y: e.y }); S.leaps = (S.leaps || 0) + 1; if (e.heat <= 0) S.cause = 'spent';
    }
    if (e.air > 0) { e.air -= dt; if (e.air <= 0) { e.air = 0; e.cool = K.leapCool; const s = Math.hypot(e.vx, e.vy); if (s > K.vmax) { e.vx *= K.vmax / s; e.vy *= K.vmax / s; } say('touch', { x: e.x, y: e.y }); } }
    else if (m > .15) {                                       // carve towards the wanted heading; never stop dead, never double back
      let v = Math.hypot(e.vx, e.vy); const want = Math.atan2(iy, ix);
      if (v < 30) { e.vx = ix * 60 + e.vx * .5; e.vy = iy * 60 + e.vy * .5; v = Math.hypot(e.vx, e.vy); }
      const h = Math.atan2(e.vy, e.vx); let q = Math.atan2(Math.sin(want - h), Math.cos(want - h));
      if (Math.abs(q) > 2.7 && e.w) q = Math.abs(q) * Math.sign(e.w);   // about face: keep turning the way you were
      const w = clamp(q * 14, -K.turn, K.turn); e.w += clamp(w - e.w, -K.twist * dt, K.twist * dt);
      const top = K.vmax * (1 - .16 * Math.min(1, Math.abs(e.w) / K.turn)) * (.55 + .45 * Math.min(1, m));
      v += clamp(top - v, -500 * dt, K.accel * dt); const a = h + e.w * dt; e.vx = Math.cos(a) * v; e.vy = Math.sin(a) * v; }
    else { e.w *= 1 - 8 * dt; const s = 1 - K.coast * dt; e.vx *= s; e.vy *= s; }
    e.x += e.vx * dt; e.y += e.vy * dt;
    const q = shore(e.x, e.y); if (q > -.018) {                // slide along the bank
      const h = 2; let nx = shore(e.x + h, e.y) - shore(e.x - h, e.y), ny = shore(e.x, e.y + h) - shore(e.x, e.y - h); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const over = (q + .018) / (l / (2 * h)); e.x -= nx * Math.min(over, 6); e.y -= ny * Math.min(over, 6);
      const vn = e.vx * nx + e.vy * ny; if (vn > 0) { e.vx -= nx * vn * 1.35; e.vy -= ny * vn * 1.35; if (vn > 90) say('bump', { x: e.x, y: e.y }); }
    }
    trail.push(e.air > 0 ? null : [e.x, e.y]);
    if (trail.length > K.lag) { const p = trail.shift(); if (p) melt(p[0], p[1], K.cut, true); }
    e.inWater = e.air <= 0 && !solid(e.x, e.y);
    if (e.inWater) { const was = e.wet; e.wet += dt; if (was <= K.grace && e.wet > K.grace) say('hiss', { x: e.x, y: e.y }); if (e.wet > K.grace) { e.heat -= mild() * K.douse * (openness(e.x, e.y, 14) > .7 ? 1.1 : .28) * dt; e.vx *= 1 - 1.4 * dt; e.vy *= 1 - 1.4 * dt; if (e.heat <= 0) S.cause = 'water'; } }
    else e.wet = Math.max(0, e.wet - dt * 1.5);
    e.heat -= lerp(K.cold0, K.cold1, Math.min(1, S.t / 250)) * dt; if (e.heat <= 0 && !S.cause) S.cause = 'cold';
    S.chainT -= dt; if (S.chainT < 0) S.chain = 0;
    for (const s of S.sparks) { s.age += dt; const dx = e.x - s.x, dy = e.y - s.y, d = Math.hypot(dx, dy) || 1;
      if (s.age > .8) { s.vx += dx / d * 460 * dt; s.vy += dy / d * 460 * dt; }   // warmth finds warmth, slowly
      if (s.age > .35 && d < 84) { const a = 1500 * (1 - d / 100); s.vx += dx / d * a * dt; s.vy += dy / d * a * dt; }
      s.vx *= 1 - 2.4 * dt; s.vy *= 1 - 2.4 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.age > .25 && d < 17) { s.age = 99; e.heat = Math.min(1, e.heat + K.spark); S.chain++; S.chainT = 1.6; S.score += 1; say('spark', { x: s.x, y: s.y, n: S.chain }); } }
    S.sparks = S.sparks.filter(s => s.age < K.sparkLife);
  }

  S.step = function (inp) {
    if (S.over) return;
    S.t += DT; S.tick++;
    ember(inp, DT);
    if (S.tick % 4 === 0 && dirty) connect();
    if (S.tick % 8 === 2) refreeze(8 * DT);
    slabs(DT);
    if (S.tick % 12 === 1) field();
    foes(DT); direct(DT);
    if (e.heat > 0 && e.heat > .02 && S.cause && e.safe <= 0 && !e.inWater) S.cause = '';
    if (e.heat <= 0) { e.heat = 0; S.over = 'out'; if (!S.cause) S.cause = 'cold'; say('out', { x: e.x, y: e.y, cause: S.cause }); }
    else if (S.t >= K.dawn) { S.over = 'dawn'; S.score += 1000; say('dawn', {}); }
  };
  S.spawn = spawn; S.melt = melt;
  return S;
}
root.Sim = Sim; Sim.DT = DT; Sim.HZ = HZ; Sim.K = K; Sim.KIND = KIND;
})(typeof module !== 'undefined' ? module.exports : window);
