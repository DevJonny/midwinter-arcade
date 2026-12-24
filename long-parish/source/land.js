'use strict';
// The ground: a river, some hills, woods, and paths found by walking. Only + - * / and sqrt are used
// in anything that decides history, so every browser grows the same town from the same seed.
const W = 1100, H = 1000, C = 5, GW = 220, GH = 200, Y0 = 1026, Y1 = 2026;
function RNG(s) { let a = s >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1)); f.pick = a => a[Math.floor(f() * a.length)]; f.p = q => f() < q;
  f.wt = (a, w) => { let s = 0; for (const x of a) s += Math.max(0, w(x)); let r = f() * s; for (const x of a) { r -= Math.max(0, w(x)); if (r < 0) return x; } return a[a.length - 1]; };
  return f; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ h >>> 15) >>> 0; }
function h2(a, b, s) { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(s | 0, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; }
function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (h2(i, j, s) * (1 - a) + h2(i + 1, j, s) * a) * (1 - b) + (h2(i, j + 1, s) * (1 - a) + h2(i + 1, j + 1, s) * a) * b; }
const PI = 3.141592653589793;
function dsin(x) { x = x - 2 * PI * Math.floor(x / (2 * PI) + .5); const q = x * x; return x * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110 * (1 - q / 156 * (1 - q / 210))))))); }
const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));

function makeLand(R) {
  const s = R.int(1, 1e6), L = { s, river: [], trees: [], woods: [] };
  const a1 = 60 + R() * 90, a2 = 25 + R() * 35, f1 = 4 + R() * 3, f2 = 10 + R() * 5, p1 = R() * 6.28, p2 = R() * 6.28, tilt = (R() - .5) * 260, mid = 470 + R() * 60;
  for (let i = 0; i <= 160; i++) { const u = i / 160; L.river.push([-60 + u * 1220, mid + (u - .5) * tilt + a1 * dsin(f1 * u + p1) + a2 * dsin(f2 * u + p2), 9 + 3 * noise(u * 9, 1, s) + u * 3]); }
  L.dr = new Float32Array(GW * GH); L.h = new Float32Array(GW * GH); L.near = new Uint8Array(GW * GH);
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = i * C + 2.5, y = j * C + 2.5; let b = 1e9, bi = 0;
    for (let k = 0; k < 161; k++) { const r = L.river[k], d = (r[0] - x) * (r[0] - x) + (r[1] - y) * (r[1] - y); if (d < b) { b = d; bi = k; } }
    const d = Math.max(0, Math.sqrt(b) - L.river[bi][2]), o = j * GW + i;
    L.dr[o] = Math.sqrt(b) - L.river[bi][2]; L.near[o] = bi;
    L.h[o] = d * .016 + noise(x / 190, y / 190, s + 1) * 11 * (d / (d + 130)) + noise(x / 70, y / 70, s + 2) * 2.2 * (d / (d + 50));
  }
  L.at = (x, y) => Math.max(0, Math.min(GH - 1, Math.floor(y / C))) * GW + Math.max(0, Math.min(GW - 1, Math.floor(x / C)));
  L.hAt = (x, y) => L.h[L.at(x, y)]; L.drAt = (x, y) => L.dr[L.at(x, y)];
  L.side = (x, y) => y < L.river[L.near[L.at(x, y)]][1] ? 0 : 1;   // 0 north bank, 1 south bank
  L.bld = new Int16Array(GW * GH).fill(-1); L.tr = new Int16Array(GW * GH).fill(-1); L.lane = new Int16Array(GW * GH).fill(-1); L.cross = new Int8Array(GW * GH);
  L.rough = new Float32Array(GW * GH); for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) L.rough[j * GW + i] = noise(i / 6, j / 6, s + 5) * 1.6;
  const g = new Float32Array(GW * GH), from = new Int32Array(GW * GH), mark = new Int32Array(GW * GH); let gen = 0;
  const heap = [], key = new Float32Array(GW * GH);
  const push = (n, k) => { key[n] = k; heap.push(n, k); let i = heap.length / 2 - 1; while (i) { const p = i - 1 >> 1; if (heap[p * 2 + 1] <= heap[i * 2 + 1]) break; for (let q = 0; q < 2; q++) { const t = heap[p * 2 + q]; heap[p * 2 + q] = heap[i * 2 + q]; heap[i * 2 + q] = t; } i = p; } };
  const pop = () => { const n = heap[0], k = heap.pop(), v = heap.pop(); if (heap.length) { heap[0] = v; heap[1] = k; let i = 0, m = heap.length / 2; for (;;) { let c = i * 2 + 1; if (c >= m) break; if (c + 1 < m && heap[c * 2 + 3] < heap[c * 2 + 1]) c++; if (heap[i * 2 + 1] <= heap[c * 2 + 1]) break; for (let q = 0; q < 2; q++) { const t = heap[c * 2 + q]; heap[c * 2 + q] = heap[i * 2 + q]; heap[i * 2 + q] = t; } i = c; } } return n; };
  // Walk from a point to a point, or (tx null) to the nearest lane. ignore: a tree or building to pretend is not there.
  L.path = (sx, sy, tx, ty, o = {}) => {
    const S = L.at(sx, sy), T = tx == null ? -1 : L.at(tx, ty), ti = T % GW, tj = Math.floor(T / GW); gen++; heap.length = 0; g[S] = 0; from[S] = -1; mark[S] = gen; push(S, 0); const done = new Uint8Array(GW * GH);
    let n = -1, count = 0;
    while (heap.length) {
      n = pop(); if (done[n]) continue; done[n] = 1; if (++count > 30000) return null;
      if (T < 0 ? (L.lane[n] >= 0 && L.lane[n] !== o.not && L.cross[n] === 0) : n === T) break; const i = n % GW, j = (n - i) / GW;
      for (let dj = -1; dj < 2; dj++) for (let di = -1; di < 2; di++) { if (!di && !dj) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; const m = b * GW + a; if (done[m]) continue;
        if (L.bld[m] >= 0 && L.bld[m] !== o.b && m !== T) continue; if (L.tr[m] >= 0 && L.tr[m] !== o.t && m !== T) continue;
        const wet = L.dr[m] < 1.5; let c; if (wet) { if (!L.cross[m]) continue; c = L.cross[m] === 2 ? .6 : 5; } else { c = L.lane[m] >= 0 && !o.plain ? .45 : 1 + (o.plain ? 0 : L.rough[m]) + (L.dr[m] < 14 ? 1.5 : 0); }
        const k = Math.abs(L.h[m] - L.h[n]) * 5, ng = g[n] + (di && dj ? 1.4142135 : 1) * (c + k);
        if (mark[m] !== gen || ng < g[m]) { mark[m] = gen; g[m] = ng; from[m] = n; const e = T < 0 ? 0 : .45 * Math.sqrt((a - ti) * (a - ti) + (b - tj) * (b - tj)); push(m, ng + e); } }
      n = -1;
    }
    if (n < 0) return null; const out = []; for (; n >= 0; n = from[n]) out.push([n % GW * C + 2.5, Math.floor(n / GW) * C + 2.5]); return out.reverse();
  };
  return L;
}
function simplify(p, e) { if (p.length < 3) return p; const a = p[0], b = p[p.length - 1], l = dist(a[0], a[1], b[0], b[1]) || 1; let m = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / l; if (d > m) { m = d; k = i; } }
  return m <= e ? [a, b] : simplify(p.slice(0, k + 1), e).slice(0, -1).concat(simplify(p.slice(k), e)); }
function smooth(p, n = 2) { for (; n--;) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; if (i) q.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25]); if (i < p.length - 2) q.push([a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } q.push(p[p.length - 1]); p = q; } return p; }
function nearestOn(pts, x, y) { let b = 1e9, r = null; for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)), px = ax + dx * t, py = ay + dy * t, d = dist(x, y, px, py); if (d < b) { b = d; const n = Math.sqrt(l); r = { d, x: px, y: py, dx: dx / n, dy: dy / n, i: i + t }; } } return r; }
if (typeof module !== 'undefined') module.exports = { W, H, C, GW, GH, Y0, Y1, RNG, hashStr, h2, noise, dsin, dist, makeLand, simplify, smooth, nearestOn };
