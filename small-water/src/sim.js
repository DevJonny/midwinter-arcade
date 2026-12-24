// The water and everything in it. No drawing here, so it runs in a worker, on the page, or in Node.
// One currency: matter. Light turns dissolved matter into living matter; living costs turn it back.
// Nothing is ever scored, and the total never changes unless a hand puts something in or takes it out.
var Jar = (function () {
  const W = 600, H = 760, CELL = 20, GX = W / CELL, GY = H / CELL, GN = GX * GY;
  const MAXC = 340, MAXK = 14, MAXM = 520, DT = 1 / 30;
  const PARTS = 6, PF = 12, GLOB = 20, GLEN = GLOB + PARTS * PF;
  // what a cell can be
  const FLESH = 0, LEAF = 1, MOUTH = 2, JAW = 3, SHELL = 4, EYE = 5, BLADDER = 6, KINDS = 7;
  const COST = [0.7, 1, 1, 1.4, 1.5, 0.9, 0.6];
  const UPKEEP = [0.018, 0.022, 0.028, 0.035, 0.010, 0.022, 0.012], SELF = 0.10; // SELF: the cost of being anybody at all
  const SINK = [3, 1, 3, 5, 16, 3, -16];
  // whole-body genes
  const HUE = 0, EGG = 1, BROOD = 2, BEAT = 3, TEMP = 4, KIN = 5, BASE = 6, TURN = 7, DRIVE = 13, SLEEP = 19; // TURN and DRIVE hold six senses each
  // part genes
  const pKIND = 0, pSIZE = 1, pLEN = 2, pAMP = 3, pPHASE = 4, pSTEER = 5, pREP = 6, pNEXT = 7, pBEND = 8, pSIDE = 9, pSANG = 10, pMIRROR = 11;
  const SENSES = 6; // light, algae, crumbs, flesh, jaws, warmth
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hueGap = (a, b) => { let d = Math.abs(a - b) % 1; return d > 0.5 ? 1 - d : d; };

  // Genes to body: an axis of repeated parts, each able to carry a side branch, one-sided or mirrored.
  function build(g) {
    const out = [];
    const add = (part, parent, ang, flip, rep, wave) => {
      if (out.length >= MAXK) return -1;
      const o = GLOB + part * PF;
      out.push({ part, parent, kind: g[o + pKIND] | 0, r: g[o + pSIZE], len: g[o + pLEN], ang, flip, rep,
        amp: g[o + pAMP] * flip, phase: g[o + pPHASE] * wave, steer: g[o + pSTEER], depth: parent < 0 ? 0 : out[parent].depth + 1 });
      return out.length - 1;
    };
    add(0, -1, 0, 1, 1, 0);
    for (let i = 0; i < out.length; i++) {
      const c = out[i], o = GLOB + c.part * PF, d = c.depth + 1;
      if (d > 9) continue;
      if (c.rep < (g[o + pREP] | 0)) add(c.part, i, g[o + pBEND] * c.flip, c.flip, c.rep + 1, d);
      else if (g[o + pNEXT] >= 0) add(g[o + pNEXT] | 0, i, g[o + pBEND] * c.flip, c.flip, 1, d);
      if (g[o + pSIDE] >= 0) {
        add(g[o + pSIDE] | 0, i, g[o + pSANG] * c.flip, c.flip, 1, d);
        if (g[o + pMIRROR] >= 0.5) add(g[o + pSIDE] | 0, i, -g[o + pSANG] * c.flip, -c.flip, 1, d);
      }
    }
    return out;
  }
  // One gut, three ways to fill it. A body that is all leaf, all mouth or all jaw uses its food best; mixtures waste some.
  function gut(body) {
    let l = 0, m = 0, j = 0; for (const b of body) { const a = b.r * b.r; if (b.kind === LEAF) l += a; else if (b.kind === MOUTH) m += a; else if (b.kind === JAW) j += a; }
    const t = l + m + j || 1; return [Math.pow(l / t, 0.35), Math.pow(m / t, 0.7), Math.pow(j / t, 0.9)];
  }
  const costOf = c => COST[c.kind] * c.r * c.r;

  function founder() {
    const g = new Float32Array(GLEN);
    g[HUE] = 0.12; g[EGG] = 1.6; g[BROOD] = 0.5; g[BEAT] = 6; g[TEMP] = 0.45; g[KIN] = 0.05; g[BASE] = 0.8; g[SLEEP] = 0.04;
    for (let p = 0; p < PARTS; p++) {
      const o = GLOB + p * PF;
      g[o + pKIND] = FLESH; g[o + pSIZE] = 0.85; g[o + pLEN] = 11; g[o + pAMP] = 0.55; g[o + pPHASE] = 0.8; g[o + pSTEER] = 0.5;
      g[o + pREP] = 1; g[o + pNEXT] = -1; g[o + pSIDE] = -1; g[o + pSANG] = 1;
    }
    g[GLOB + pKIND] = MOUTH; g[GLOB + pSIZE] = 1; g[GLOB + pNEXT] = 1;   // a mouth,
    g[GLOB + PF + pKIND] = FLESH; g[GLOB + PF + pREP] = 2; for (let p = 0; p < PARTS; p++) g[GLOB + p * PF + pMIRROR] = 1;              // and two beads of tail
    return g;
  }

  function mutate(g0, R) {
    const g = new Float32Array(g0), n = () => (R() + R() + R() - 1.5) * 1.15;
    const hit = p => R() < p;
    if (hit(0.35)) g[HUE] = (g[HUE] + n() * 0.05 + 1) % 1;
    const s = (i, sd, a, b, p) => { if (hit(p || 0.12)) g[i] = clamp(g[i] + n() * sd, a, b); };
    s(EGG, 0.5, 0.8, 8); s(BROOD, 0.3, 0.1, 3); s(BEAT, 1.5, 0, 13); s(TEMP, 0.12, 0, 1); s(KIN, 0.05, 0, 0.5); s(BASE, 0.25, 0, 1.2); s(SLEEP, 0.03, 0, 0.4);
    for (let i = 0; i < SENSES; i++) { s(TURN + i, 0.6, -2, 2); s(DRIVE + i, 0.5, -2, 2); }
    for (let p = 0; p < PARTS; p++) {
      const o = GLOB + p * PF, q = 0.07;
      s(o + pSIZE, 0.18, 0.5, 1.6, q); s(o + pLEN, 2.5, 7, 19, q); s(o + pAMP, 0.25, 0, 1.1, q); s(o + pPHASE, 0.5, -3, 3, q);
      s(o + pSTEER, 0.3, -1, 1, q); s(o + pBEND, 0.25, -1.2, 1.2, q); s(o + pSANG, 0.4, 0.2, 2.8, q);
      if (hit(0.018)) g[o + pREP] = clamp(g[o + pREP] + (R() < 0.5 ? -1 : 1), 1, 5);
      if (hit(0.022)) g[o + pKIND] = (R() * KINDS) | 0;
      if (hit(0.014)) g[o + pNEXT] = R() < 0.4 ? -1 : 1 + ((R() * (PARTS - 1)) | 0);
      if (hit(0.045)) g[o + pSIDE] = R() < 0.3 ? -1 : 1 + ((R() * (PARTS - 1)) | 0);
      if (hit(0.010)) g[o + pMIRROR] = g[o + pMIRROR] ? 0 : 1;
    }
    if (hit(0.03)) { // a whole part copied over another, free to drift from there
      const a = GLOB + ((R() * PARTS) | 0) * PF, b = GLOB + (1 + ((R() * (PARTS - 1)) | 0)) * PF;
      for (let i = 0; i < PF; i++) g[b + i] = g[a + i];
    }
    return g;
  }

  // How many body parts apart two creatures are.
  function plan(g) { const b = build(g), v = new Array(KINDS + 1).fill(0); for (const c of b) { v[c.kind]++; v[KINDS] = Math.max(v[KINDS], c.depth); } return v; }
  function planGap(a, b) { // cells gained, lost or changed, with an extra step for a kind of cell appearing or vanishing altogether
    let d = 0, na = 0, nb = 0; for (let i = 0; i < KINDS; i++) { d += Math.abs(a[i] - b[i]); na += a[i]; nb += b[i]; if (!a[i] !== !b[i]) d += i ? 2 : 0; }
    return Math.max(d / 2 + Math.abs(na - nb) / 2, Math.abs(a[KINDS] - b[KINDS]));
  }

  function create(opt) {
    opt = opt || {};
    let seed = (opt.seed >>> 0) || 1;
    const R = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const N = MAXC * MAXK;
    const x = new Float32Array(N), y = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N);
    const C = new Array(MAXC).fill(null);
    const water = new Float32Array(GN), algae = new Float32Array(GN), tmp = new Float32Array(GN);
    const light = new Float32Array(GN), crumbs = new Float32Array(GN), flesh = new Float32Array(GN), jaws = new Float32Array(GN), warm = new Float32Array(GN), shade = new Float32Array(GN);
    const FIELDS = [light, algae, crumbs, flesh, jaws, warm];
    const mx = new Float32Array(MAXM), my = new Float32Array(MAXM), mm = new Float32Array(MAXM);
    const head = new Int32Array(GN), nextN = new Int32Array(N), rad = new Float32Array(N);
    const tree = new Map();        // ancestors of the living, and the living
    let kinds = [], events = [];
    const S = { t: 0, tick: 0, nextId: 1, tilt: 0, candle: 0, cloth: null, pebbles: [], threads: [], eggs: [], mud: [], hand: 0, births: 0, deaths: 0, eaten: 0, sickDeaths: 0, firsts: {}, calm: !!opt.calm };
    let slosh = 0, lastTilt = 0;
    const gi = (px, py) => clamp((py / CELL) | 0, 0, GY - 1) * GX + clamp((px / CELL) | 0, 0, GX - 1);
    const note = (type, o) => { events.push(Object.assign({ t: S.t, type }, o)); if (events.length > 400) events.splice(40, 60); };

    function day() { return S.calm ? 0.75 : 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(S.t * 2 * Math.PI / 180 + 0.6), 0.7); }
    function season() { return S.calm ? 1 : 1 + 0.25 * Math.sin(S.t * 2 * Math.PI / 2700); }

    function crumb(px, py, m) {
      if (m <= 0) return;
      for (let tries = 0; tries < 6; tries++) { const i = (R() * MAXM) | 0; if (mm[i] <= 0) { mx[i] = px; my[i] = py; mm[i] = m; return; } }
      water[gi(px, py)] += m;
    }

    // ---- family records
    function newKind(g, pk, id) {
      const k = { id: kinds.length, parent: pk, born: S.t, end: 0, n: 0, peak: 0, named: 0, plan: plan(g), g: Array.from(g), first: id, hist: [], name: null };
      kinds.push(k); return k.id;
    }
    function shownKind(id) { while (!kinds[id].named && kinds[id].parent >= 0) id = kinds[id].parent; return id; }

    function enrol(g, parent, egg) { // a new name in the family book, whether it hatches now or sleeps
      const id = S.nextId++; let k; S.births++;
      if (egg) k = egg.k; else if (!parent) k = newKind(g, -1, id); else if (opt.clone) k = parent.k;
      else { k = parent.k; if (planGap(plan(g), kinds[k].plan) >= 3) k = newKind(g, k, id); }
      kinds[k].n++;
      const e = { id, pid: parent ? parent.id : 0, gen: parent ? parent.gen + 1 : egg ? egg.gen : 0, k, thread: parent ? parent.thread : egg ? egg.thread : 0, t: S.t };
      tree.set(id, { id, pid: e.pid, gen: e.gen, t: S.t, g, k, kids: 0, alive: 1 });
      if (parent) { const p = tree.get(parent.id); if (p) p.kids++; }
      if (parent && e.thread) { const th = S.threads.find(q => q.id === e.thread); if (th) { th.n++; th.total++; th.peak = Math.max(th.peak, th.n); } }
      return e;
    }
    // Some eggs don't hatch at once. They lie in the mud, as the eggs of water fleas do, and come up when their time is out. How often is in the genes.
    function mudStep() {
      for (let i = S.mud.length - 1; i >= 0; i--) { const e = S.mud[i]; if (S.t < e.wake) continue;
        const c = spawn(new Float32Array(e.g), e.x, H - 12, e.m, null, -1.57, null, e); if (c) { S.mud.splice(i, 1); c.pid = e.pid; if (kinds[e.k].n === 1 && kinds[e.k].named && S.t - e.t > 240) note('woke', { k: e.k, slept: S.t - e.t }); } }
    }
    function spawn(g, px, py, matter, parent, ang, egg, woken) {
      let s = -1; for (let i = 0; i < MAXC; i++) if (!C[i]) { s = i; break; }
      if (s < 0) return null;
      const body = build(g), c0 = costOf(body[0]);
      if (matter < c0) return null;
      const e = woken || enrol(g, parent, egg);
      const c = { s, id: e.id, pid: e.pid, gen: e.gen, k: e.k, g, body, n: 1, mass: c0, built: c0, res: matter - c0, full: body.reduce((a, b) => a + costOf(b), 0),
        t0: S.t, turn: 0, drive: 0, ph: R() * 6.28, kids: 0, sick: -1, sickT: 0, immune: 0, thread: e.thread, ate: [0, 0, 0, 0], fit: 1, tag: parent ? parent.tag : 0, moved: 0, bitten: 0, slept: woken ? S.t - e.t : 0 };
      const o = s * MAXK; x[o] = px; y[o] = py; vx[o] = Math.cos(ang) * 14; vy[o] = Math.sin(ang) * 14; c.ang = ang;
      C[s] = c;
      c.eyes = 0; c.gut = gut(body);
      return c;
    }
    function forget(id) { // drop ancestors nobody alive descends from
      let n = tree.get(id);
      while (n && !n.alive && n.kids <= 0) { tree.delete(n.id); const p = tree.get(n.pid); if (p) p.kids--; n = p; }
    }
    function thin() { // very long histories: join some links, keep the ends
      const drop = [];
      for (const n of tree.values()) if (!n.alive && n.kids === 1 && n.pid && (n.gen & 1) && tree.has(n.pid) && kinds[n.k].first !== n.id) drop.push(n);
      const gone = new Map(drop.map(n => [n.id, n.pid]));
      const up = p => { while (gone.has(p)) p = gone.get(p); return p; };
      for (const n of tree.values()) if (!gone.has(n.id)) n.pid = up(n.pid);
      for (const n of drop) tree.delete(n.id);
    }
    function die(c, why) {
      const o = c.s * MAXK; let left = Math.max(0, c.res) + c.mass;
      const each = left / c.n;
      for (let k = 0; k < c.n; k++) crumb(x[o + k], y[o + k], each);
      remove(c, why);
    }
    function remove(c, why) {
      C[c.s] = null; S.deaths++; if (why === 'eaten') S.eaten++; if (why === 'sick') S.sickDeaths++;
      const K = kinds[c.k]; K.n--; const n = tree.get(c.id); if (n) { n.alive = 0; forget(c.id); }
      if (K.n === 0) { K.end = S.t; if (K.named) note('gone', { k: K.id }); else if (!kinds.some(q => q.parent === K.id && (q.n > 0 || q.named))) K.g = null; }
      if (c.thread) { const th = S.threads.find(q => q.id === c.thread); if (th) { th.n--; if (th.n === 0) { th.end = S.t; note('threadgone', { thread: th.id, name: th.name }); } } }
    }

    // ---- water, light, algae (six times a second is plenty)
    function fields(dt) {
      const sun = day() * season();
      shade.fill(0); flesh.fill(0); jaws.fill(0); crumbs.fill(0);
      for (const c of C) if (c) {
        const o = c.s * MAXK;
        for (let k = 0; k < c.n; k++) { const b = c.body[k], q = gi(x[o + k], y[o + k]), a = b.r * b.r; flesh[q] += a; shade[q] += b.kind === LEAF ? a * 0.10 : a * 0.025; if (b.kind === JAW) jaws[q] += a; }
      }
      for (let i = 0; i < MAXM; i++) if (mm[i] > 0) crumbs[gi(mx[i], my[i])] += mm[i];
      blur(flesh); blur(jaws); blur(crumbs);
      const cl = S.cloth;
      for (let gx = 0; gx < GX; gx++) {
        const px = (gx + 0.5) * CELL, top = surface(px); let l = sun;
        if (cl && px > cl.a && px < cl.b) l *= 0.06;
        for (let gy = 0; gy < GY; gy++) {
          const q = gy * GX + gx; if ((gy + 1) * CELL < top) { light[q] = l; continue; }
          l *= Math.exp(-0.022 - algae[q] * 0.035 - shade[q]); light[q] = l;
          const u = px / W, d = S.candle < 0 ? u : 1 - u;
          warm[q] = 0.42 + 0.06 * sun + Math.abs(S.candle) * (0.5 * Math.exp(-d * d * 5) - 0.08);
          // algae: grow on light and dissolved matter, crowd themselves, die back into the water
          const a = algae[q], up = Math.min(water[q] * 0.5, dt * (0.004 + a) * 0.8 * l / (l + 0.25) * water[q] / (water[q] + 0.8));
          const dn = a * dt * (0.02 + 0.012 * a);
          algae[q] = a + up - dn; water[q] += dn - up;
        }
      }
      for (const p of S.pebbles) for (let gy = ((p.y + p.r) / CELL) | 0; gy < GY; gy++) for (let gx = Math.max(0, ((p.x - p.r * 0.8) / CELL) | 0); gx <= Math.min(GX - 1, ((p.x + p.r * 0.8) / CELL) | 0); gx++) light[gy * GX + gx] *= 0.4;
      spread(water, 0.16); spread(water, 0.16); spread(algae, 0.015);
      // crumbs rot
      for (let i = 0; i < MAXM; i++) if (mm[i] > 0) { const d = Math.min(mm[i], dt * (0.006 + mm[i] * 0.02)); mm[i] -= d; water[gi(mx[i], my[i])] += d; if (mm[i] < 0.01) { water[gi(mx[i], my[i])] += mm[i]; mm[i] = 0; } }
    }
    function spread(f, k) { // conserving: each pair of neighbours trades
      tmp.set(f);
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
        const q = j * GX + i, v = tmp[q];
        if (i < GX - 1) { const d = (v - tmp[q + 1]) * k; f[q] -= d; f[q + 1] += d; }
        if (j < GY - 1) { const d = (v - tmp[q + GX]) * k; f[q] -= d; f[q + GX] += d; }
      }
    }
    function blur(f) { spread(f, 0.2); spread(f, 0.2); }
    function surface(px) { return 6 + (px - W / 2) * Math.tan(-S.tilt); }
    const fxg = new Float32Array(GN), fyg = new Float32Array(GN);
    const su = [], cu = [], s2 = [], c2 = [], sv = [], cv = [];
    for (let i = 0; i < GX; i++) { const u = (i + 0.5) / GX * Math.PI; su.push(Math.sin(u)); cu.push(Math.cos(u)); s2.push(Math.sin(2 * u)); c2.push(Math.cos(2 * u)); }
    for (let j = 0; j < GY; j++) { const v = (j + 0.5) / GY * Math.PI; sv.push(Math.sin(v)); cv.push(Math.cos(v)); }
    function flows() { // slow rolling water: always a drift, more with the candle or after a tilt
      const a = S.calm ? 3 : 5 * Math.sin(S.t / 37) + 16 * S.candle + slosh, b = S.calm ? 0 : 4 * Math.sin(S.t / 23 + 2);
      for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { const q = j * GX + i; fxg[q] = (a * su[i] + b * s2[i]) * cv[j]; fyg[q] = -(a * cu[i] + 1.2 * b * c2[i]) * sv[j]; }
    }

    function sense(c) {
      const o = c.s * MAXK, g = c.g; let hx = 0, hy = 0;
      if (c.n > 1) { hx = x[o] - x[o + 1]; hy = y[o] - y[o + 1]; const l = Math.hypot(hx, hy) || 1; hx /= l; hy /= l; } else { hx = Math.cos(c.ang); hy = Math.sin(c.ang); }
      const reach = 26 + 22 * Math.min(2, c.eyes), keen = c.eyes ? Math.min(1, 0.7 + 0.15 * c.eyes) : 0.12;
      const ax = x[o] + hx * reach * 0.6, ay = y[o] + hy * reach * 0.6;
      const L = gi(ax + hy * reach, ay - hx * reach), Q = gi(ax - hy * reach, ay + hx * reach), M = gi(x[o], y[o]);
      let turn = 0, drive = g[BASE];
      for (let i = 0; i < SENSES; i++) {
        const f = FIELDS[i], l = f[L], r = f[Q], wt = g[TURN + i], wd = g[DRIVE + i];
        if (wt) turn += wt * (r - l) / (r + l + 0.15) * 2;
        if (wd) { const v = f[M]; drive += wd * (v / (v + 0.6) - 0.3); }
      }
      c.turn += (clamp(turn, -1.3, 1.3) * keen - c.turn) * 0.4;
      c.drive += (clamp(drive, 0, 1.4) - c.drive) * 0.4;
    }

    function grow(c) {
      const b = c.body[c.n], o = c.s * MAXK, p = b.parent, need = costOf(b);
      let a = c.ang + Math.PI;
      if (p === 0) { if (c.n > 1) a = Math.atan2(y[o] - y[o + 1], x[o] - x[o + 1]) + Math.PI + b.ang; else a += b.ang; }
      else { const q = c.body[p].parent; a = Math.atan2(y[o + p] - y[o + q], x[o + p] - x[o + q]) + b.ang; }
      const k = o + c.n; x[k] = x[o + p] + Math.cos(a) * b.len * 0.5; y[k] = y[o + p] + Math.sin(a) * b.len * 0.5; vx[k] = vx[o + p]; vy[k] = vy[o + p];
      c.res -= need; c.mass += need; c.built += need; c.n++; if (b.kind === EYE) c.eyes++;
      const f = ['', 'leaf', '', 'jaw', 'shell', 'eye', 'bladder'][b.kind];
      if (f && !S.firsts[f]) { S.firsts[f] = S.t; note('first', { what: f, id: c.id, k: c.k }); }
      if (c.n > (S.firsts.size || 7) && c.n === c.body.length) { S.firsts.size = c.n; note('big', { n: c.n, k: c.k, id: c.id }); }
    }

    function creatureStep(c) {
      const o = c.s * MAXK, body = c.body, n = c.n, g = c.g, age = S.t - c.t0;
      if (((S.tick + c.s) & 3) === 0) sense(c);
      const w = g[BEAT], wt = w * S.t + c.ph; let work = 0;
      for (let k = 1; k < n; k++) {
        const b = body[k], p = b.parent, i = o + k, j = o + p;
        const q = p === 0 ? (k === 1 ? -1 : o + 1) : o + body[p].parent;
        let ux = x[i] - x[j], uy = y[i] - y[j], L = Math.hypot(ux, uy) || 1e-3; ux /= L; uy /= L;
        if (q >= 0) {
          let sx = x[j] - x[q], sy = y[j] - y[q], M = Math.hypot(sx, sy) || 1e-3; sx /= M; sy /= M;
          if (p === 0) { sx = -sx; sy = -sy; }
          const amp = b.amp * c.drive, arg = wt - b.phase, rest = b.ang + amp * Math.sin(arg) - c.turn * b.steer;
          // angle from the parent's line to this one, against where the muscle wants it
          const cs = sx * ux + sy * uy, sn = sx * uy - sy * ux;
          let e = rest - Math.atan2(sn, cs); if (e > Math.PI) e -= 6.2832; else if (e < -Math.PI) e += 6.2832; e = clamp(e, -1, 1);
          const m = Math.min(L, M), tq = (b.kind === FLESH ? 260 : 45) * m * m * e; work += Math.abs(e * amp * w * Math.cos(arg)) * m * m;
          const fa = tq / L * DT, sg = p === 0 ? -1 : 1, fb = tq / M * DT * sg;
          const ax = -uy * fa, ay = ux * fa, bx = -sy * fb, by = sx * fb; // equal and opposite: no free push
          vx[i] += ax; vy[i] += ay; vx[q] += bx; vy[q] += by; vx[j] -= ax + bx; vy[j] -= ay + by;
        }
        // water resists a limb moving sideways far more than along itself: this is all the swimming there is
        const Q = gi((x[i] + x[j]) / 2, (y[i] + y[j]) / 2), wx = (vx[i] + vx[j]) / 2 - fxg[Q], wy = (vy[i] + vy[j]) / 2 - fyg[Q], along = wx * ux + wy * uy;
        const nx = wx - along * ux, ny = wy - along * uy, kn = Math.min(0.5, 12 * DT * (0.6 + 0.4 * b.r) * L / 11), kt = 0.3 * DT;
        const dx = nx * kn + along * ux * kt, dy = ny * kn + along * uy * kt;
        vx[i] -= dx; vy[i] -= dy; vx[j] -= dx; vy[j] -= dy;
      }
      const M0 = gi(x[o], y[o]), hd = (n === 1 ? 2.5 : 0.1) * DT; vx[o] -= (vx[o] - fxg[M0]) * hd; vy[o] -= (vy[o] - fyg[M0]) * hd;
      // eating, living
      let gain = 0, cost = SELF + work * 0.00002; const T = warm[M0], dT = (T - g[TEMP]) / 0.28; c.fit += (Math.exp(-dT * dT) - c.fit) * 0.05;
      const gx = Math.sin(S.tilt), gy = Math.cos(S.tilt);
      for (let k = 0; k < n; k++) {
        const b = body[k], a = b.r * b.r, i = o + k, q = gi(x[i], y[i]); cost += UPKEEP[b.kind] * a;
        const s = SINK[b.kind] * DT * 0.6 * (b.kind === BLADDER ? b.r : 1); vx[i] += gx * s; vy[i] += gy * s;
        if (b.kind === LEAF) { const l = light[q], u = c.gut[0] * Math.min(water[q] * 0.2, DT * 0.60 * a * c.fit * l / (l + 0.3) * water[q] / (water[q] + 0.35)); water[q] -= u; gain += u; c.ate[0] += u; }
        else if (b.kind === MOUTH) { const v = algae[q], u = Math.min(v * 0.2, DT * 0.95 * a * c.fit * (0.55 + Math.min(1.6, Math.hypot(vx[i] - fxg[q], vy[i] - fyg[q]) / 22)) * v / (v + 1.6)); algae[q] -= u; water[q] += u * (1 - c.gut[1]); gain += u * c.gut[1]; c.ate[1] += u * c.gut[1]; }
      }
      cost *= (0.65 + 0.7 * T) * (1 + Math.pow(age / 110, 4)) * (c.sick >= 0 ? 3.2 : 1); cost *= DT;
      if (c.sick >= 0) { c.sickT -= DT; if (c.sickT <= 0) { c.immune = 1; c.sick = -1; } }
      // pay from the store, then from the body itself; a body worn down to half is dead
      const pay = Math.min(cost, Math.max(0, c.res + gain + c.mass)); c.res += gain - pay; water[M0] += pay;
      if (c.res < 0) { c.mass += c.res; c.res = 0; if (c.mass < c.built * 0.55) return die(c, c.bitten > S.t - 4 ? 'eaten' : c.sick >= 0 ? 'sick' : age > 95 ? 'age' : 'hunger'); }
      else if (c.mass < c.built) { const m = Math.min(c.res, c.built - c.mass); c.mass += m; c.res -= m; }
      if (((S.tick + c.s) % 7) === 0) {
        if (n < body.length) { if (c.res > costOf(body[n]) * 1.15 + 0.15) grow(c); }
        else if (c.res > g[EGG] + g[BROOD] * c.mass * 0.5 && age > 5) {
          const kid = opt.clone ? g : mutate(g, R), t = o + n - 1, an = R() * 6.28, egg = g[EGG];
          if (!opt.clone && S.mud.length < 40 && R() < g[SLEEP]) { S.mud.push(Object.assign(enrol(kid, c), { g: kid, m: egg, x: clamp(x[o], 90, W - 90), wake: S.t + 180 + R() * R() * 2400 })); c.res -= egg; c.kids++; }
          else if (spawn(kid, clamp(x[t] + Math.cos(an) * 14, 4, W - 4), clamp(y[t] + Math.sin(an) * 14, 8, H - 4), egg, c, an)) { c.res -= egg; c.kids++; }
        }
      }
    }

    function walls(i) {
      const R0 = 80; if (x[i] < 5) { x[i] = 5; vx[i] *= -0.2; } else if (x[i] > W - 5) { x[i] = W - 5; vx[i] *= -0.2; }
      if (y[i] > H - 5) { y[i] = H - 5; vy[i] *= -0.2; }
      const s = surface(x[i]) + 5; if (y[i] < s) { y[i] = s; if (vy[i] < 0) vy[i] *= -0.1; }
      if (y[i] > H - R0) { const cx = x[i] < R0 ? R0 : x[i] > W - R0 ? W - R0 : 0; if (cx) { const dx = x[i] - cx, dy = y[i] - (H - R0), d = Math.hypot(dx, dy), m = R0 - 5; if (d > m) { x[i] = cx + dx / d * m; y[i] = H - R0 + dy / d * m; } } }
      for (const p of S.pebbles) { const dx = x[i] - p.x, dy = y[i] - p.y, d = Math.hypot(dx, dy); if (d < p.r + 4 && d > 0) { x[i] = p.x + dx / d * (p.r + 4); y[i] = p.y + dy / d * (p.r + 4); } }
    }

    function bite(c, b, d, e, j) { // c's jaw b on d's cell e. Parents and their own young are let be, and so is anything coloured too like the biter
      if (d.id === c.pid || c.id === d.pid || hueGap(c.g[HUE], d.g[HUE]) <= c.g[KIN]) return;
      const m = Math.min(d.res + d.mass * 0.9, DT * 2 * b.r * b.r * (e.kind === SHELL ? 0.05 : e.kind === LEAF ? 0.25 : 1) * Math.min(1, c.built / d.built) * c.fit); // the bigger the meal, the slower the bite
      if (m <= 0) return;
      d.res -= m; d.bitten = S.t; d.biter = c.k; const got = m * 0.85 * c.gut[2]; c.res += got; c.ate[3] += got; water[gi(x[j], y[j])] += m - got;
    }
    function infect(c, d) {
      if (d.sick >= 0 || d.immune || hueGap(c.sick, d.g[HUE]) >= 0.055 || R() >= 0.05) return;
      d.sick = (c.sick + (R() - 0.5) * 0.03 + 1) % 1; d.sickT = 16;
    }
    function touch() {
      head.fill(-1);
      for (const c of C) if (c) { const o = c.s * MAXK; for (let k = 0; k < c.n; k++) { const q = gi(x[o + k], y[o + k]); nextN[o + k] = head[q]; head[q] = o + k; rad[o + k] = c.body[k].r; } }
      for (const c of C) if (c) {
        const o = c.s * MAXK, lim = o + MAXK;
        for (let k = 0; k < c.n; k++) {
          const i = o + k, b = c.body[k], cx = clamp((x[i] / CELL) | 0, 0, GX - 1), cy = clamp((y[i] / CELL) | 0, 0, GY - 1);
          for (let gy = Math.max(0, cy - 1); gy <= Math.min(GY - 1, cy + 1); gy++) for (let gx = Math.max(0, cx - 1); gx <= Math.min(GX - 1, cx + 1); gx++)
            for (let j = head[gy * GX + gx]; j >= lim; j = nextN[j]) { // lists run from high to low, so each pair is met once
              const r0 = rad[j], dx = x[j] - x[i], dy = y[j] - y[i], r = 5.4 * (b.r + r0), q = dx * dx + dy * dy;
              if (q > r * r || q === 0) continue;
              const s2 = (j / MAXK) | 0, d = C[s2], e = d.body[j - s2 * MAXK];
              const L = Math.sqrt(q), f = (r - L) * 1.1 / L; vx[j] += dx * f; vy[j] += dy * f; vx[i] -= dx * f; vy[i] -= dy * f;
              if (b.kind === JAW) bite(c, b, d, e, j); if (e.kind === JAW) bite(d, e, c, b, i);
              if (c.sick >= 0) infect(c, d); else if (d.sick >= 0) infect(d, c);
            }
        }
      }
      // crumbs: sink, drift, get swallowed
      const sx = Math.sin(S.tilt) * 11, sy = Math.cos(S.tilt) * 11;
      for (let i = 0; i < MAXM; i++) if (mm[i] > 0) {
        const fq = gi(mx[i], my[i]); mx[i] = clamp(mx[i] + (fxg[fq] * 0.8 + sx) * DT, 5, W - 5); my[i] = clamp(my[i] + (fyg[fq] * 0.8 + sy) * DT, surface(mx[i]) + 4, H - 5);
        if (my[i] > H - 80) { const cx = mx[i] < 80 ? 80 : mx[i] > W - 80 ? W - 80 : 0; if (cx) { const dx = mx[i] - cx, dy = my[i] - H + 80, d = Math.hypot(dx, dy); if (d > 75) { mx[i] = cx + dx / d * 75; my[i] = H - 80 + dy / d * 75; } } }
        for (const p of S.pebbles) { const dx = mx[i] - p.x, dy = my[i] - p.y, d = Math.hypot(dx, dy); if (d < p.r + 2 && d > 0) { mx[i] = p.x + dx / d * (p.r + 2); my[i] = p.y + dy / d * (p.r + 2); } }
        const cx = clamp((mx[i] / CELL) | 0, 0, GX - 1), cy = clamp((my[i] / CELL) | 0, 0, GY - 1);
        out: for (let gy = Math.max(0, cy - 1); gy <= Math.min(GY - 1, cy + 1); gy++) for (let gx = Math.max(0, cx - 1); gx <= Math.min(GX - 1, cx + 1); gx++)
          for (let j = head[gy * GX + gx]; j >= 0; j = nextN[j]) {
            const s = (j / MAXK) | 0, c = C[s]; if (!c) continue; const b = c.body[j - s * MAXK]; if (b.kind !== MOUTH) continue;
            const dx = x[j] - mx[i], dy = y[j] - my[i], r = 6 * b.r + 4; if (dx * dx + dy * dy > r * r) continue;
            const u = Math.min(mm[i], DT * 2.5 * b.r * b.r * c.fit); mm[i] -= u; const got = u * 0.85 * c.gut[1]; c.res += got; c.ate[2] += got; water[gi(mx[i], my[i])] += u - got; if (mm[i] <= 0.0001) { water[gi(mx[i], my[i])] += mm[i]; mm[i] = 0; break out; }
          }
      }
    }

    function step() {
      S.t += DT; S.tick++;
      slosh += (S.tilt - lastTilt) * 260; lastTilt = S.tilt; slosh = clamp(slosh, -70, 70) * 0.985;
      if (S.tick % 6 === 1) { fields(DT * 6); flows(); }
      for (let i = 0; i < MAXC; i++) if (C[i]) creatureStep(C[i]);
      for (const c of C) if (c) {
        const o = c.s * MAXK, x0 = x[o], y0 = y[o];
        for (let k = 0; k < c.n; k++) { const i = o + k, v = vx[i] * vx[i] + vy[i] * vy[i]; if (v > 40000) { const f = 200 / Math.sqrt(v); vx[i] *= f; vy[i] *= f; } x[i] += vx[i] * DT; y[i] += vy[i] * DT; }
        for (let it = 0; it < 2; it++) for (let k = 1; k < c.n; k++) { // bones keep their length; the push goes back into the speeds
          const i = o + k, j = o + c.body[k].parent, L = c.body[k].len, dx = x[i] - x[j], dy = y[i] - y[j], d = Math.hypot(dx, dy) || 1e-3, f = (d - L) / d * 0.5 * (it ? 1 : 0.8);
          x[i] -= dx * f; y[i] -= dy * f; x[j] += dx * f; y[j] += dy * f; const h = f / DT * 0.8; vx[i] -= dx * h; vy[i] -= dy * h; vx[j] += dx * h; vy[j] += dy * h;
        }
        for (let k = 0; k < c.n; k++) walls(o + k);
        c.moved += Math.hypot(x[o] - x0, y[o] - y0);
      }
      touch();
      if (S.tick % 30 === 0) mudStep();
      if (S.tick % 90 === 0) census();
    }

    // Names: a family name for how they feed, passed down until that changes, and a first name for what set them apart.
    function christen(K) {
      const P = K.parent < 0 ? null : kinds[shownKind(K.parent)], b = build(K.g), w = gut(b), way = w[0] >= w[1] && w[0] >= w[2] ? 0 : w[1] >= w[2] ? 1 : 2, h = Math.imul(K.first, 2654435761) >>> 8;
      const FAM = [['Frond', 'Cress', 'Sallow', 'Lappet', 'Wort', 'Tendril', 'Fescue', 'Sorrel'], ['Thimble', 'Sipper', 'Tassel', 'Bobbin', 'Gulper', 'Wick', 'Pocket', 'Noddle'], ['Nipper', 'Shears', 'Snag', 'Pincer', 'Burdock', 'Bodkin', 'Tatter', 'Thorn']];
      const OF = [['Supple', 'Soft', 'Lithe', 'Ambling'], ['Green', 'Mossy', 'Leafy', 'Shady'], ['Hungry', 'Lipped', 'Sippy', 'Yawning'], ['Toothy', 'Snapping', 'Bitter', 'Keen'], ['Buttoned', 'Plated', 'Pebbled', 'Knuckled'], ['Watchful', 'Beady', 'Peering', 'Wide-eyed'], ['Lofty', 'Corked', 'Buoyant', 'Airy']];
      const LONG = ['Long', 'Ribbon', 'Trailing', 'Lanky'], SHORT = ['Stub', 'Small', 'Snug', 'Dumpy'];
      const a = K.plan, q = P ? P.plan : plan(founder()); let best = -1, gain = 0, total = 0;
      for (let i = 0; i < KINDS; i++) { const d = a[i] - q[i]; total += d; const v = d + (d > 0 && !q[i] ? 2 : 0); if (v > gain) { gain = v; best = i; } }
      const list = best < 0 || (best === 0 && total > 0) ? (total > 0 ? LONG : SHORT) : OF[best];
      K.way = way; K.fam = P && P.way === way ? P.fam : null;
      if (!K.fam) { const used = new Set(kinds.map(k => k.fam)), f = FAM[way]; K.fam = f.find((_, i) => !used.has(f[(i + h) % 8]) && (K.pick = f[(i + h) % 8])) ? K.pick : f[h % 8]; delete K.pick; }
      const taken = new Set(kinds.map(k => k.name)); K.name = null;
      if (!P) K.name = 'First ' + K.fam;
      for (let i = 0; i < 4 && !K.name; i++) { const n = list[(h + i) % 4] + ' ' + K.fam; if (!taken.has(n)) K.name = n; }
      for (let i = 0; i < 28 && !K.name; i++) { const one = list[(h + i) % 4], two = OF[(h + i) % 7][(h + (i >> 2)) % 4], n = one + ' ' + two.toLowerCase() + ' ' + K.fam; if (one !== two && !taken.has(n)) K.name = n; }
      if (!K.name) K.name = list[h % 4] + ' ' + K.fam + ' ' + (K.id + 1);
    }
    // ---- the hand
    function tie(id, name) { // a thread round one creature, passed to all its young
      const c = C.find(q => q && q.id === id); if (!c) return null;
      const old = S.threads.find(q => q.id === c.thread); if (old) { old.n--; if (!old.n) old.end = S.t; }
      const live = S.threads.filter(q => !q.end).map(q => q.col); let col = [0, 1, 2, 3].find(i => !live.includes(i)); if (col == null) col = S.threads.length % 4;
      const th = { id: S.threads.length + 1, name, col, t: S.t, end: 0, n: 1, total: 1, peak: 1, first: id }; S.threads.push(th); c.thread = th.id; note('thread', { thread: th.id, name, k: c.k }); return th;
    }
    function keepEgg(id) { const c = C.find(q => q && q.id === id); if (!c || S.eggs.length >= 6) return false; const th = S.threads.find(q => q.id === c.thread); S.eggs.push({ g: Array.from(c.g), k: c.k, t: S.t, from: th ? th.name : null, thread: c.thread, gen: c.gen }); return true; }
    function layEgg(i) { // kept eggs are not used up: three hatch, on matter the hand brought with it
      const e = S.eggs[i]; if (!e) return 0; let n = 0; S.dead = 0;
      for (let j = 0; j < 3; j++) { const c = spawn(new Float32Array(e.g), W / 2 + (j - 1) * 30, 120, 5, null, 1.57 + j - 1, e); if (c) { n++; S.hand += 5; } }
      const th = S.threads.find(q => q.id === e.thread); if (th && n) { th.n += n; th.total += n; th.end = 0; }
      if (n) note('egg', { k: e.k }); return n;
    }
    function reseed() { let f = null; for (let i = 0; i < 3; i++) { const c = spawn(founder(), W / 2 + (i - 1) * 60, 200, 5, f, 1.57); if (c) { f = f || c; S.hand += 5; } } S.dead = 0; note('reseed', {}); }
    function lineage(id) {
      const out = []; let n = tree.get(id); while (n) { out.push(n); n = tree.get(n.pid); } return out.reverse();
    }

    function census() {
      let n = 0; const count = new Map(), hues = [];
      for (const c of C) if (c) { n++; const K = kinds[c.k]; if (!K.named && K.n >= 12) { K.named = S.t; christen(K); note('kind', { k: K.id, from: K.parent < 0 ? -1 : shownKind(K.parent) }); } }
      for (const c of C) if (c) { const s = shownKind(c.k); count.set(s, (count.get(s) || 0) + 1); hues.push(c); }
      const at = Math.round(S.t);
      for (const [k, m] of count) { const K = kinds[k]; K.peak = Math.max(K.peak, m); const l = K.hist.length; if (!l || at - K.hist[l - 2] >= S.t / 500) K.hist.push(at, m); if (l > 900) thinHist(K); K.hue = 0; }
      for (const c of hues) { const K = kinds[shownKind(c.k)]; K.last = c.id; K.hue = c.g[HUE]; }
      // a sickness starts now and then, in one creature, tuned to that creature's colour
      if (!opt.noSick && n > 40 && R() < 0.02 * n / 150) { const c = hues[(R() * hues.length) | 0]; if (c.sick < 0 && !c.immune) { c.sick = c.g[HUE]; c.sickT = 16; } }
      const sick = hues.filter(c => c.sick >= 0);
      if (sick.length >= 14 && S.t - (S.lastSick || -999) > 600) { S.lastSick = S.t; note('sick', { hue: sick[0].sick, n: sick.length, k: shownKind(sick[0].k) }); }
      if (n === 0 && !S.mud.length && !S.dead && S.births) { S.dead = 1; note('empty', {}); }
      if (tree.size > 5000) thin();
      if (kinds.length > 600 && S.tick % 9000 === 0) tidyKinds();
    }
    function thinHist(K) { const h = [], gap = S.t / 330; let last = -1e9; for (let i = 0; i < K.hist.length; i += 2) if (K.hist[i] - last >= gap) { last = K.hist[i]; h.push(last, K.hist[i + 1]); } K.hist = h; }
    function tidyKinds() { // kinds that never amounted to anything and left nobody are dropped
      const need = new Set([0]); for (const c of C) if (c) need.add(c.k); for (const n of tree.values()) need.add(n.k); for (const e of S.eggs) need.add(e.k); for (const e of S.mud) need.add(e.k); for (const k of kinds) if (k.named) need.add(k.id); for (const e of events) if (e.k != null) need.add(e.k);
      for (const id of Array.from(need)) { let p = kinds[id].parent; while (p >= 0 && !need.has(p)) { need.add(p); p = kinds[p].parent; } }
      const map = new Map(), keep = kinds.filter(k => need.has(k.id)); keep.forEach((k, i) => map.set(k.id, i));
      for (const k of keep) { k.id = map.get(k.id); k.parent = k.parent < 0 ? -1 : map.get(k.parent); }
      for (const c of C) if (c) c.k = map.get(c.k); for (const n of tree.values()) n.k = map.get(n.k); for (const e of S.eggs) e.k = map.get(e.k); for (const e of S.mud) e.k = map.get(e.k); for (const e of events) { if (e.k != null) e.k = map.get(e.k); if (e.from > 0) e.from = map.has(e.from) ? map.get(e.from) : 0; }
      kinds = keep;
    }

    function matter() { let m = 0; for (let i = 0; i < GN; i++) m += water[i] + algae[i]; for (let i = 0; i < MAXM; i++) m += mm[i]; for (const c of C) if (c) m += c.mass + c.res; for (const e of S.mud) m += e.m; return m; }

    function fill(total) { for (let i = 0; i < GN; i++) { const a = 0.5; algae[i] = a; water[i] = Math.max(0, total / GN - a); } fields(0.001); }
    function start() {
      fill(opt.matter || 2000); const g = founder(); let first = null;
      for (let i = 0; i < 20; i++) { const c = spawn(g, 80 + R() * (W - 160), 60 + R() * (H - 200), 4, first, R() * 6.28); if (!first) first = c; }
    }

    function save() {
      return { v: 1, seed, S, slosh, lastTilt, water: Array.from(water, r3), algae: Array.from(algae, r3), motes: Array.from({ length: MAXM }, (_, i) => mm[i] > 0 ? [r3(mx[i]), r3(my[i]), r3(mm[i])] : 0).filter(Boolean),
        C: C.filter(Boolean).map(c => { const o = c.s * MAXK, q = Object.assign({}, c, { g: Array.from(c.g), body: 0, p: [] }); for (let k = 0; k < c.n; k++) q.p.push(x[o + k], y[o + k], vx[o + k], vy[o + k]); return q; }),
        kinds, events, tree: Array.from(tree.values(), n => Object.assign({}, n, { g: n.g instanceof Float32Array ? n.g : new Float32Array(n.g) })) };
    }
    const r3 = v => Math.round(v * 1e4) / 1e4;
    function load(d) {
      seed = d.seed; Object.assign(S, d.S); slosh = d.slosh; lastTilt = d.lastTilt; water.set(d.water); algae.set(d.algae); mm.fill(0); d.motes.forEach((m, i) => { mx[i] = m[0]; my[i] = m[1]; mm[i] = m[2]; });
      kinds = d.kinds; events = d.events; tree.clear(); for (const n of d.tree) tree.set(n.id, n);
      C.fill(null); for (const q of d.C) { const c = Object.assign({}, q, { g: new Float32Array(q.g) }); c.body = build(c.g); c.gut = gut(c.body); const o = c.s * MAXK; for (let k = 0; k < c.n; k++) { x[o + k] = q.p[k * 4]; y[o + k] = q.p[k * 4 + 1]; vx[o + k] = q.p[k * 4 + 2]; vy[o + k] = q.p[k * 4 + 3]; } delete c.p; C[c.s] = c; }
      fields(0.0001); flows();
    }

    return { S, C, x, y, sense, vx, vy, water, algae, light, mx, my, mm, tree, step, start, fill, spawn, die, remove, matter, save, load, crumb, day, surface, shownKind, note, R, tie, keepEgg, layEgg, reseed, lineage,
      get kinds() { return kinds; }, get events() { return events; } };
  }
  return { create, build, gut, founder, mutate, plan, planGap, hueGap, costOf, W, H, CELL, GX, GY, MAXC, MAXK, MAXM, DT, GLOB, PF, PARTS, GLEN, KINDS,
    SLEEP, HUE, EGG, BROOD, BEAT, TEMP, KIN, BASE, TURN, DRIVE, pKIND, pSIZE, pLEN, pAMP, pPHASE, pSTEER, pREP, pNEXT, pBEND, pSIDE, pSANG, pMIRROR };
})();
if (typeof module !== 'undefined') module.exports = Jar;
