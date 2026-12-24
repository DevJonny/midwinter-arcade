// Here Be Liars: puzzle engine. Runs in the page and in node.
// Squares are numbered, sets of squares are bitmasks, so an island has at most 30 of them.
const W = 7, H = 6;
const DIRS = ['north', 'east', 'south', 'west'], VEC = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const TERRAIN = ['meadow', 'forest', 'hills', 'marsh'];
const LANDMARKS = ['Chapel', 'Mill', 'Inn', 'Cove', 'Stones', 'Tower', 'Lighthouse', 'Well'];
const COVE = 3, LIGHT = 6;                       // these two only stand on the shore
const FAULTS = {
  honest: { name: 'Honest', gist: 'Every word is true.' },
  mirror: { name: 'East for west', gist: 'Says east for west, and west for east.' },
  double: { name: 'Doubles', gist: 'Doubles every distance.' },
  cove:   { name: 'Shields the Cove', gist: 'Lies whenever the Cove is mentioned. All else is true.' },
  upside: { name: 'Map upside down', gist: 'Every direction is reversed: north for south, east for west.' },
  names:  { name: 'Muddles names', gist: '' },
  short:  { name: 'A league short', gist: 'Every distance given is one league too few.' },
  quarter:{ name: 'Bent compass', gist: 'Calls north east, east south, south west, and west north.' },
  liar:   { name: 'Liar', gist: 'Every statement is false.' },
};

// what each island in the Commission is made of, easiest first
const LEVELS = [
  { lm: 4, tr: 2, faults: ['honest', 'mirror'], rule: 2 },
  { lm: 4, tr: 3, faults: ['honest', 'mirror', 'double'], rule: 2 },
  { lm: 5, tr: 3, faults: ['honest', 'double', 'cove'], rule: 2 },
  { lm: 5, tr: 3, faults: ['honest', 'mirror', 'upside'], rule: 2 },
  { lm: 5, tr: 3, faults: ['honest', 'mirror', 'names', 'double'], rule: 2 },
  { lm: 5, tr: 4, faults: ['honest', 'upside', 'cove', 'double'], rule: 2 },
  { lm: 5, tr: 4, faults: ['honest', 'mirror', 'short', 'double'], rule: 2 },
  { lm: 6, tr: 4, faults: ['honest', 'quarter', 'upside', 'cove'], rule: 2 },
  { lm: 6, tr: 4, faults: ['honest', 'quarter', 'mirror', 'names', 'short'], rule: 2 },
  { lm: 6, tr: 4, faults: ['honest', 'liar', 'double', 'mirror', 'cove'], rule: 3 },
  { lm: 6, tr: 5, faults: ['honest', 'liar', 'quarter', 'short', 'names', 'upside'], rule: 3 },
  { lm: 7, tr: 5, faults: ['honest', 'mirror', 'quarter', 'double', 'short', 'cove', 'names'], rule: 3, nohonest: true },
];
// Monday to Sunday
const WEEK = [
  { lm: 4, tr: 3, n: 3, rule: 2 }, { lm: 5, tr: 3, n: 3, rule: 2 }, { lm: 5, tr: 3, n: 4, rule: 2 },
  { lm: 5, tr: 4, n: 4, rule: 2 }, { lm: 6, tr: 4, n: 4, rule: 2 }, { lm: 6, tr: 4, n: 5, rule: 3 }, { lm: 6, tr: 5, n: 6, rule: 3 },
];

function rngFrom(seed) {
  let s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) | 0;
  const f = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = n => Math.floor(f() * n);
  f.pick = a => a[f.int(a.length)];
  f.shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = f.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return f;
}
const bits = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
const low = m => 31 - Math.clz32(m & -m);

function makeIsland(r) {
  for (;;) {
    // grow a blob of land outward from the middle
    const land = new Set([3 + 7 * 2, 3 + 7 * 3]), size = 24 + r.int(6);
    while (land.size < size) {
      const c = r.pick([...land]), [dx, dy] = VEC[r.int(4)], x = c % W + dx, y = (c / W | 0) + dy;
      if (x >= 0 && y >= 0 && x < W && y < H) land.add(x + y * W);
    }
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && land.has(x + y * W);
    let ok = true;                               // no lakes, no two squares touching only at a corner
    const sea = new Set(['-1,-1']), q = [[-1, -1]];
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of VEC) { const a = x + dx, b = y + dy, k = a + ',' + b; if (a < -1 || b < -1 || a > W || b > H || sea.has(k) || at(a, b)) continue; sea.add(k); q.push([a, b]); } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!at(x, y) && !sea.has(x + ',' + y)) ok = false;
    for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) { const a = at(x, y), b = at(x + 1, y), c = at(x, y + 1), d = at(x + 1, y + 1); if (a === d && b === c && a !== b) ok = false; }
    const xs = [...land].map(c => c % W), ys = [...land].map(c => c / W | 0);
    if (Math.max(...xs) - Math.min(...xs) < 5 || Math.max(...ys) - Math.min(...ys) < 4) ok = false;
    if (!ok) continue;
    const cells = [...land].sort((a, b) => a - b).map(c => ({ x: c % W, y: c / W | 0 }));
    // terrain spreads from a few seeds; marsh stays small so it is worth hearing about
    const seeds = r.shuffle(cells).slice(0, 6), kinds = r.shuffle([1, 2, 3, 0, 1, 2]);
    cells.forEach(c => { let best = 99; seeds.forEach((s, i) => { const d = Math.abs(s.x - c.x) + Math.abs(s.y - c.y) + (kinds[i] === 3 ? .6 : 0) + i * .01; if (d < best) { best = d; c.t = kinds[i]; } }); c.shore = VEC.some(([dx, dy]) => !at(c.x + dx, c.y + dy)); });
    const count = [0, 0, 0, 0]; cells.forEach(c => count[c.t]++);
    if (count.some(n => n < 2) || count[3] > 5) continue;
    return cells;
  }
}

// What a statement means once you know how its speaker errs.
function meaning(s, f, pair) {
  const m = { ...s, neg: false };
  const turn = k => { if (m.d != null) m.d = k(m.d); if (m.v) m.v = m.v.map(([n, d]) => [n, k(d)]); };
  const num = k => { if (m.n != null) m.n = k(m.n); if (m.v) m.v = m.v.map(([n, d]) => [k(n), d]); };
  const who = k => { m.a = k(m.a); if (m.b != null) m.b = k(m.b); };
  if (f === 'mirror') turn(d => d % 2 ? 4 - d : d);
  if (f === 'upside') turn(d => (d + 2) % 4);
  if (f === 'quarter') turn(d => (d + 3) % 4);
  if (f === 'double') num(n => n / 2);
  if (f === 'short') num(n => n + 1);
  if (f === 'names') who(a => a === pair[0] ? pair[1] : a === pair[1] ? pair[0] : a);
  if (f === 'liar' || f === 'cove' && (s.a === COVE || s.b === COVE)) m.neg = true;
  return m;
}
function holds(m, cells, i, j) {
  const p = cells[i], q = cells[j]; let v;
  if (m.k === 'land') v = p.t === m.t;
  else if (m.k === 'shore') v = p.shore === m.yes;
  else if (m.k === 'dir') { const [dx, dy] = VEC[m.d]; v = (p.x - q.x) * dx + (p.y - q.y) * dy > 0; }
  else if (m.k === 'dist') v = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) === m.n;
  else { let x = 0, y = 0; for (const [n, d] of m.v) { x += VEC[d][0] * n; y += VEC[d][1] * n; } v = q.x - p.x === x && q.y - p.y === y; }   // vec: from a to b
  return v !== m.neg;
}

// Compile every (statement, fault) into square-to-squares tables.
function compile(p) {
  const n = p.cells.length;
  const shore = p.cells.reduce((m, c, i) => c.shore ? m | 1 << i : m, 0), all = (2 ** n - 1) | 0;
  const start = p.lms.map(l => l === COVE || l === LIGHT ? shore : all);
  const ix = l => p.lms.indexOf(l);
  const rel = p.said.map((list) => list.map(s => p.faults.map(f => {
    const m = meaning(s, f, p.pair);
    if (m.b == null) { let u = 0; for (let i = 0; i < n; i++) if (holds(m, p.cells, i)) u |= 1 << i; return { a: ix(m.a), u }; }
    const t = new Int32Array(n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && holds(m, p.cells, i, j)) t[i] |= 1 << j;
    return { a: ix(m.a), b: ix(m.b), t };
  })));
  return { n, start, rel, full: (1 << p.faults.length) - 1, exact: p.faults.length === p.said.length };
}
function tighten(D, r) {                          // apply one table; returns the landmark left with nowhere to go, or -1
  if (r.t) {
    let a = 0, b = 0; const Db = D[r.b];
    for (let m = D[r.a]; m; m &= m - 1) { const i = low(m), h = r.t[i] & Db; if (h) { a |= 1 << i; b |= h; } }
    const moved = a !== D[r.a] || b !== D[r.b]; D[r.a] = a; D[r.b] = b;
    return { bad: a ? -1 : r.b, moved };
  }
  const a = D[r.a] & r.u, moved = a !== D[r.a]; D[r.a] = a; return { bad: a ? -1 : r.a, moved };
}
// Follow the direct consequences of what is known. D: squares per landmark, F: faults per traveller.
function follow(c, D, F, only) {
  for (let moved = true; moved;) {
    moved = false;
    if (only == null) for (let t = 0; t < F.length; t++) {
      if (!F[t]) return { t };
      if (bits(F[t]) === 1) for (let o = 0; o < F.length; o++) if (o !== t && F[o] & F[t]) { F[o] &= ~F[t]; moved = true; if (!F[o]) return { t: o }; }
      if (c.exact) for (let m = F[t]; m; m &= m - 1) { const b = m & -m; let others = 0; for (let o = 0; o < F.length; o++) if (o !== t) others |= F[o]; if (!(others & b) && F[t] !== b) { F[t] = b; moved = true; break; } }
    }
    for (let t = 0; t < F.length; t++) {
      if (only != null && t !== only || bits(F[t]) !== 1) continue;
      const f = low(F[t]);
      for (let s = 0; s < c.rel[t].length; s++) { const g = tighten(D, c.rel[t][s][f]); if (g.bad >= 0) return { l: g.bad, by: t, s }; moved = moved || g.moved; }
    }
    for (let a = 0; a < D.length; a++) if (bits(D[a]) === 1) for (let b = 0; b < D.length; b++) if (b !== a && D[b] & D[a]) { D[b] &= ~D[a]; moved = true; if (!D[b]) return { l: b, crowd: a }; }
  }
  return null;
}
// Reasoning only: suppose ONE thing, follow it, and strike it out if it breaks. Never a supposition inside another.
function reason(p, maxRule, keep) {
  const c = compile(p), D = c.start.slice(), F = p.said.map(() => c.full), steps = []; let score = 0, cellWork = 0;
  const known = () => { if (!keep) return; F.forEach((m, t) => { if (bits(m) === 1 && !steps.some(s => s.k === 'fault' && s.t === t)) steps.push({ k: 'fault', t, f: low(m) }); }); D.forEach((m, l) => { if (bits(m) === 1 && !steps.some(s => s.k === 'place' && s.l === l)) steps.push({ k: 'place', l, i: low(m) }); }); };
  if (follow(c, D, F)) return { ok: false };
  known();
  const done = () => D.every(m => bits(m) === 1) && F.every(m => bits(m) === 1);
  outer: while (!done()) {
    for (let rule = 1; rule <= Math.min(2, maxRule); rule++) for (let t = 0; t < F.length; t++) {
      if (bits(F[t]) === 1) continue;
      for (let m = F[t]; m; m &= m - 1) {
        const f = low(m), D2 = D.slice(), F2 = F.slice(); F2[t] = 1 << f;
        const why = follow(c, D2, F2, rule === 1 ? t : undefined);
        if (why) { F[t] &= ~(1 << f); score += rule; if (keep) steps.push({ k: 'not', t, f, why, rule }); if (follow(c, D, F)) return { ok: false }; known(); continue outer; }
      }
    }
    if (maxRule >= 3) for (let l = 0; l < D.length; l++) if (bits(D[l]) > 1) for (let m = D[l]; m; m &= m - 1) {
      const i = low(m), D2 = D.slice(), F2 = F.slice(); D2[l] = 1 << i;
      const why = follow(c, D2, F2);
      if (why) { D[l] &= ~(1 << i); score += 2; cellWork++; if (keep) steps.push({ k: 'nocell', l, i, why, rule: 3 }); if (follow(c, D, F)) return { ok: false }; known(); continue outer; }
    }
    return { ok: false, open: D.reduce((a, m) => a + bits(m) - 1, 0) + F.reduce((a, m) => a + bits(m) - 1, 0) };
  }
  return { ok: true, score, steps, cellWork, D, F };
}
// Separate brute-force count, sharing none of the reasoning above: every line-up of faults, every placing.
function countSolutions(p, limit = 2) {
  const n = p.cells.length, L = p.lms.length; let found = 0; const sols = [];
  const pos = new Array(8).fill(-1);
  const line = [], used = new Set();
  const checkAt = [];
  function place(k, order, ms) {
    if (found >= limit) return;
    if (k === L) { found++; sols.push({ pos: p.lms.map(l => pos[l]), line: line.slice() }); return; }
    const l = order[k];
    for (let i = 0; i < n; i++) {
      if ((l === COVE || l === LIGHT) && !p.cells[i].shore) continue;
      if (order.slice(0, k).some(o => pos[o] === i)) continue;
      pos[l] = i;
      if (ms.every(m => (m.a !== l && m.b !== l) || pos[m.a] < 0 || (m.b != null && pos[m.b] < 0) || holds(m, p.cells, pos[m.a], m.b != null ? pos[m.b] : 0))) place(k + 1, order, ms);
      pos[l] = -1;
    }
  }
  (function pick(t) {
    if (found >= limit) return;
    if (t === p.said.length) {
      const ms = p.said.flatMap((list, i) => list.map(s => meaning(s, line[i], p.pair)));
      const order = p.lms.slice().sort((a, b) => ms.filter(m => m.a === b || m.b === b).length - ms.filter(m => m.a === a || m.b === a).length);
      return place(0, order, ms);
    }
    for (const f of p.faults) if (!used.has(f)) { used.add(f); line[t] = f; pick(t + 1); used.delete(f); }
  })(0);
  return { found, sols };
}

function speak(r, p, f) {                        // one statement this traveller would make, or null
  const inv = { double: n => n * 2, short: n => n - 1 }[f] || (n => n);
  const undir = { mirror: d => d % 2 ? 4 - d : d, upside: d => (d + 2) % 4, quarter: d => (d + 1) % 4 }[f] || (d => d);
  const swap = l => f !== 'names' ? l : l === p.pair[0] ? p.pair[1] : l === p.pair[1] ? p.pair[0] : l;
  const [a, b] = r.shuffle(p.lms), A = p.cells[p.at[p.lms.indexOf(a)]], B = p.cells[p.at[p.lms.indexOf(b)]];
  const lie = f === 'liar' || f === 'cove' && (a === COVE || b === COVE), roll = r(); let s;
  const dx = B.x - A.x, dy = B.y - A.y;
  if (roll < .2) s = { k: 'land', a: swap(a), t: lie ? r.int(4) : A.t };
  else if (roll < .27) { if (a === COVE || a === LIGHT) return null; s = { k: 'shore', a: swap(a), yes: lie ? !A.shore : A.shore }; if ([COVE, LIGHT].includes(s.a)) return null; }
  else if (roll < .42) { const opts = [0, 1, 2, 3].filter(d => (-dx * VEC[d][0] - dy * VEC[d][1] > 0) !== lie); if (!opts.length) return null; s = { k: 'dir', a: swap(a), b: swap(b), d: undir(r.pick(opts)) }; }
  else if (roll < .58) s = { k: 'dist', a: swap(a), b: swap(b), n: lie ? 1 + r.int(6) : inv(Math.abs(dx) + Math.abs(dy)) };
  else {
    const v = []; let x = dx, y = dy;
    if (lie) { if (r() < .5) { x = -x; } else { x += r.int(3) - 1; y = r() < .5 ? -y : y; } }
    if (y) v.push([inv(Math.abs(y)), undir(y < 0 ? 0 : 2)]); if (x) v.push([inv(Math.abs(x)), undir(x > 0 ? 1 : 3)]);
    if (!v.length) return null;
    if (v.length > 1 && v[0][1] % 2) v.reverse();
    s = { k: 'vec', a: swap(a), b: swap(b), v };
  }
  const nums = s.v ? s.v.map(e => e[0]) : s.n != null ? [s.n] : [];
  if (nums.some(n => n < 1 || n > 9)) return null;
  const m = meaning(s, f, p.pair), at = l => p.at[p.lms.indexOf(l)];
  return holds(m, p.cells, at(m.a), m.b != null ? at(m.b) : 0) ? s : null;
}
const bites = (s, f, pair) => { const m = meaning(s, f, pair); return JSON.stringify(m) !== JSON.stringify({ ...s, neg: false }); };

function makePuzzle(seed, spec) {
  const r = rngFrom(seed), cells = makeIsland(r);
  let faults = spec.faults;
  if (!faults) { const others = r.shuffle(Object.keys(FAULTS).filter(f => f !== 'honest')).slice(0, spec.n - 1); faults = ['honest', ...others]; }
  const pool = LANDMARKS.map((_, i) => i).filter(i => i !== COVE), lms = r.shuffle(pool).slice(0, spec.lm - 1);
  lms.push(COVE); lms.sort((a, b) => a - b);
  const at = [], shore = cells.map((c, i) => i).filter(i => cells[i].shore), any = cells.map((c, i) => i);
  for (const l of lms) { let i; do i = r.pick(l === COVE || l === LIGHT ? shore : any); while (at.includes(i)); at.push(i); }
  const inland = lms.filter(l => l !== COVE && l !== LIGHT), pair = r.shuffle(inland).slice(0, 2).sort((a, b) => a - b);
  const wrong = r.shuffle(faults.filter(f => f !== 'honest'));
  const truth = r.shuffle(spec.nohonest ? wrong.slice(0, spec.tr) : ['honest', ...wrong.slice(0, spec.tr - 1)]);
  const p = { seed, cells, lms, at, pair, faults, truth, said: truth.map(() => []) };
  const room = spec.tr === 2 ? 5 : 4;
  for (let t = 0; t < spec.tr; t++) for (let g = 0; g < 200 && p.said[t].length < room; g++) {
    const s = speak(r, p, truth[t]); if (!s) continue;
    const key = q => q.k + [q.a, q.b].sort() + (q.k === 'land' ? '' : '');
    if (p.said[t].some(q => key(q) === key(s)) || p.said[t].filter(q => q.k === s.k).length >= 2) continue;
    p.said[t].push(s);
  }
  if (p.said.some(l => l.length < room)) return null;
  let sol = reason(p, spec.rule); if (!sol.ok) return null;
  // drop whatever isn't needed, so nothing said is idle
  const order = r.shuffle(p.said.flatMap((l, t) => l.map(s => [t, s])));
  for (const [t, s] of order) {
    if (p.said[t].length <= 2) continue;
    const old = p.said[t]; p.said[t] = old.filter(q => q !== s);
    const again = reason(p, spec.rule); if (again.ok) sol = again; else p.said[t] = old;
  }
  for (let t = 0; t < spec.tr; t++) if (truth[t] !== 'honest' && !p.said[t].some(s => bites(s, truth[t], pair))) return null;
  if (new Set(lms.filter(l => p.said.flat().some(s => s.a === l || s.b === l))).size < lms.length) return null;
  p.score = sol.score; p.cellWork = sol.cellWork;
  // two travellers who talk about the same pair of places are what makes an error show
  const pairs = {}; p.said.forEach((l, t) => l.forEach(s => { if (s.b != null) (pairs[[s.a, s.b].sort()] ||= new Set()).add(t); }));
  p.echo = Object.values(pairs).filter(x => x.size > 1).length;
  p.words = p.said.flat().length;
  return p;
}
if (typeof module !== 'undefined') module.exports = { makePuzzle, reason, countSolutions, meaning, holds, LEVELS, WEEK, FAULTS, LANDMARKS, bits };
