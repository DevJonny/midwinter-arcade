// Thrum: the language. Text in, a cloth out. Every text weaves something.
// A cloth is what a loom needs: warp colours, weft colours, a threading (which shaft
// each warp thread goes through), a tie-up (which shafts each treadle lifts) and a
// treadling (which treadle is pressed for each pick). Nothing here draws.
const Thrum = (() => {
  const bare = o => Object.assign(Object.create(null), o);
  const MAX_THREADS = 4096, MAX_SHAFTS = 128, MAX_TOKENS = 20000;

  const DYES = bare({
    white:'#f3f0e8', bone:'#e4dac3', natural:'#ded0b2', cream:'#efe3c2', ivory:'#f1ead6', oat:'#cdb98f', flax:'#c9b37e',
    straw:'#dcbf6b', sand:'#cbb08a', tan:'#b08a5c', camel:'#b5854b', brown:'#64422b', peat:'#3a2a20', bark:'#4d3a2c',
    black:'#17161a', ink:'#1b2033', soot:'#26262b', slate:'#4a5560', grey:'#86888a', gray:'#86888a', silvergrey:'#b3b6b8', ash:'#a9a79f',
    red:'#b81d24', scarlet:'#d1261f', crimson:'#9c1230', madder:'#a6382a', cochineal:'#a8173f', wine:'#5c1428', maroon:'#651a22',
    brick:'#97402c', rust:'#a94f1f', orange:'#dd6b1c', saffron:'#eba117', marigold:'#f0a81c', amber:'#d98a1a', ochre:'#bd8426',
    yellow:'#f0c62e', weld:'#d6bf2b', lemon:'#f2df5a', lichen:'#a8ab5b', olive:'#6d6a2b', moss:'#59682f', lime:'#9fbf3a',
    green:'#1f6b3a', bottle:'#0f3d2b', forest:'#1d4a2f', fern:'#4b8540', sage:'#8fa07e', mint:'#a3d3b4', jade:'#1f9172', emerald:'#0c8a55',
    teal:'#0f6c70', turquoise:'#1fa7a5', sea:'#4c9aa0', sky:'#82b9dc', blue:'#2553a0', cobalt:'#1c46b5', woad:'#4e769c', denim:'#3c5a82',
    indigo:'#232f66', navy:'#16204a', midnight:'#0e1330', violet:'#5d3a9a', purple:'#5b2470', heather:'#93749f', plum:'#58234a', lilac:'#b9a0d3',
    lavender:'#a9a4d6', mauve:'#a87a99', magenta:'#b91c72', pink:'#e58ba4', rose:'#cf5570', blush:'#ecc0b4', coral:'#ea6a50', peach:'#f1ae83', salmon:'#e88a70',
    gold:'#d9a93a', silver:'#c3c9d0', copper:'#c0693a', brass:'#b99b45', steel:'#8f9aa6'
  });
  const METAL = bare({ gold:1, silver:1, copper:1, brass:1, steel:1 });
  const HEADS = bare({ warp:'warp', weft:'weft', both:'warp', thread:'thread', threading:'thread', threads:'thread', treadle:'treadle', treadling:'treadle', treadles:'treadle',
    twill:'twill', plain:'plain', tabby:'plain', satin:'satin', sateen:'sateen', basket:'basket', tie:'tie', tieup:'tie', yarn:"yarn" });
  const POST = bare({ mirror:1, reverse:1, by:1, swell:1, shuffle:1 });
  const WORDS = bare({ ...POST, with:1, to:1, thick:1, fine:1, x:1, same:1 });
  const YARNS = bare({ wool:0, cotton:1, linen:2, silk:3 });

  /* ---------- colour ---------- */
  const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
  const gam = c => Math.round(255 * Math.min(1, Math.max(0, c <= .0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - .055)));
  const hexRGB = h => { h = h.slice(1); if (h.length < 6) h = [...(h + '000').slice(0, 3)].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  const rgbHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  function toLab(c) {
    const [r, g, b] = c.map(lin), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b),
      m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  }
  function fromLab([L, a, b]) {
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map(gam);
  }
  const mix = (a, b, t) => { const p = toLab(a), q = toLab(b); return fromLab(p.map((v, i) => v + (q[i] - v) * t)); };
  function hash(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ h >>> 13) >>> 0; }
  // A word that is no dye still gets a colour, always the same one.
  function invent(word) { const h = hash(word), hue = (h % 360) * Math.PI / 180, L = .34 + (h >>> 9) % 100 / 100 * .44, C = .07 + (h >>> 17) % 100 / 100 * .09; return fromLab([L, C * Math.cos(hue), C * Math.sin(hue)]); }

  /* ---------- tokens ---------- */
  const TOKEN = /--[^\n]*|\n|;|[ \t\r]+|#[0-9a-fA-F]{3,8}\b|\d+\.\d+|\d+|\.\.+|[x×](?=\s*\d)|[A-Za-z_][A-Za-z_0-9']*|==|!=|<=|>=|<<|>>|&&|\|\||[^\s]/g;
  function tokenize(src) {
    const out = []; let m; TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(src))) {
      const v = m[0], c = v[0]; let k = 'op';
      if (v.startsWith('--')) k = 'comment'; else if (v === '\n' || v === ';') k = 'end'; else if (/^\s/.test(v)) k = 'space';
      else if (/^#[0-9a-fA-F]{3}/.test(v)) k = 'hex'; else if (/\d/.test(c)) k = 'num'; else if (v.startsWith('..')) k = 'range';
      else if (v === 'x' || v === '×') k = 'x'; else if (/[A-Za-z_]/.test(c)) k = 'word';
      out.push({ k, v, s: m.index, e: m.index + v.length });
    }
    return out;
  }
  const near = (word, list) => {
    let best = null, bd = word.length > 4 ? 2.5 : 1.5;
    for (const w of list) {
      const d = Array.from({ length: w.length + 1 }, (_, i) => i); 
      let prev2 = null, prev = d;
      for (let i = 1; i <= word.length; i++) {
        const row = [i];
        for (let j = 1; j <= w.length; j++) {
          row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (word[i - 1] === w[j - 1] ? 0 : 1));
          if (i > 1 && j > 1 && word[i - 1] === w[j - 2] && word[i - 2] === w[j - 1]) row[j] = Math.min(row[j], prev2[j - 2] + 1);
        }
        prev2 = prev; prev = row;
      }
      if (prev[w.length] < bd) { bd = prev[w.length]; best = w; }
    }
    return best;
  };

  /* ---------- sequences ----------
     A sequence is a list of runs. For colours a run is {c:[r,g,b], n:count, w:width, m:metal}.
     For threading and treadling a run is {v:number, n:1}. The same words work on both. */
  const gcd = (a, b) => b ? gcd(b, a % b) : a, mod = (a, n) => ((a % n) + n) % n;
  const total = runs => runs.reduce((a, r) => a + r.n, 0);
  const threads = runs => { const o = []; for (const r of runs) for (let i = 0; i < r.n && o.length < MAX_THREADS; i++) o.push({ ...r, n: 1 }); return o; };
  const cap = runs => { let n = 0; const o = []; for (const r of runs) { if (n >= MAX_THREADS) break; const k = Math.min(r.n, MAX_THREADS - n); if (k > 0) o.push(k === r.n ? r : { ...r, n: k }); n += k; } return o; };
  const take = (runs, n) => { const a = threads(runs); if (!a.length) return []; return Array.from({ length: Math.min(n, MAX_THREADS) }, (_, i) => a[i % a.length]); };
  function interleave(a, b) {
    a = threads(a); b = threads(b); if (!a.length) return b; if (!b.length) return a;
    let n = a.length / gcd(a.length, b.length) * b.length; if (n * 2 > MAX_THREADS) n = Math.max(a.length, b.length);
    const o = []; for (let i = 0; i < n; i++) o.push(a[i % a.length], b[i % b.length]); return o;
  }
  function shuffled(a, seed) {
    a = a.slice(); let x = (seed * 2654435761 + 1013904223) >>> 0;
    for (let i = a.length - 1; i > 0; i--) { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; const j = x % (i + 1);[a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function parseSeq(toks, mode, env) {   // mode 'c' colours, 'n' numbers
    let p = 0;
    const peek = (o = 0) => toks[p + o], isNum = t => t && t.k === 'num', note = (t, text) => env.note(t, text);
    const num = t => Math.min(MAX_THREADS, Math.floor(+t.v));
    const rangeAt = () => {               // N, N..M or N to M (numbers only); returns list
      const a = num(toks[p++]); const r = peek();
      if (r && (r.k === 'range' || (mode === 'n' && r.k === 'word' && r.v === 'to')) && isNum(peek(1))) {
        p++; const b = num(toks[p++]), o = [], d = b >= a ? 1 : -1; for (let i = a; o.length < 512; i += d) { o.push(i); if (i === b) break; } return o;
      }
      if (r && r.k === 'range') p++;
      return [a];
    };
    const colourOf = t => {
      if (t.k === 'hex') return { c: hexRGB(t.v) };
      const w = t.v.toLowerCase();
      if (env.defs[w] && env.depth < 8) { env.depth++; const r = parseSeq(env.defs[w], 'c', env); env.depth--; if (r.length) return r[r.length - 1]; }
      if (DYES[w]) return { c: hexRGB(DYES[w]), m: METAL[w] || 0 };
      const guess = near(w, [...Object.keys(DYES), ...Object.keys(WORDS)]);
      note(t, `“${t.v}” isn’t a dye here, so I mixed one for it.` + (guess ? ` Did you mean ${guess}?` : ''));
      return { c: invent(w), made: 1 };
    };
    function group(depth) {
      let left = null, done = [], items = [], width = 1, lead = null;
      const flush = () => {
        if (!items.length) return done;
        const steps = Math.max(...items.map(i => i.len)); const o = done.slice(); let sum = total(o);
        for (let s = 0; s < steps && sum < MAX_THREADS; s++) for (const it of items) for (const r of it.f(s % it.len)) { o.push(r); sum += r.n; }
        items = []; return done = cap(o);
      };
      const add = (f, len = 1) => { items.push({ f, len }); width = 1; };
      const close = () => { const r = flush(); done = []; if (left) { const l = left; left = null; return cap(interleave(l, r)); } return r; };
      const lastColour = () => { const r = items.length ? (it => it.f(it.len - 1))(items[items.length - 1]) : done; return r.length ? r[r.length - 1] : null; };
      while (p < toks.length) {
        const t = peek();
        if (env.budget-- < 0) { p = toks.length; break; }
        if (t.v === '(' || t.v === '[') {
          p++; const w = width, inner = depth < 40 ? group(depth + 1) : []; if (peek() && (peek().v === ')' || peek().v === ']')) p++;
          const runs = w === 1 ? inner : inner.map(r => ({ ...r, w: (r.w || 1) * w }));
          if (mode === 'c' && isNum(peek())) { const ns = rangeAt(); add(s => take(runs, ns[s]), ns.length); } else add(() => runs);
        } else if (t.v === ')' || t.v === ']') { if (depth) break; p++; }
        else if ((t.k === 'x' || t.v === '*') && isNum(peek(1))) {     // repeat the thing just before, x3 or x3+1
          p++; const n = Math.min(MAX_THREADS, Math.max(0, Math.floor(+toks[p++].v))); let k = 0;
          if (peek() && (peek().v === '+' || peek().v === '-') && isNum(peek(1))) { k = Math.floor(+peek(1).v) * (peek().v === '-' ? -1 : 1); p += 2; }
          let it = items.pop(); if (!it) { const d = done; done = []; it = { f: () => d, len: 1 }; }
          if (mode === 'n') { // a bare range or a run of single numbers: repeat it whole
            const g = it.f; items.push({ len: 1, f: () => { const o = [], base = g(0); if (base.length) for (let i = 0; i < n && o.length < MAX_THREADS; i++) for (const r of base) o.push({ ...r, v: r.v + i * k }); return o; } });
          } else items.push({ len: it.len, f: s => { const o = [], base = k ? threads(it.f(s)) : it.f(s), L = base.length, each = total(base); for (let i = 0, sum = 0; i < n && each && sum < MAX_THREADS; i++, sum += each) for (let j = 0; j < L; j++) o.push(base[(j + mod(i * k, L)) % L]); return o; } });
        } else if (t.k === 'word' && Object.hasOwn(POST, t.v.toLowerCase()) && !(t.v.toLowerCase() === 'by' && !isNum(peek(1)))) {
          p++; let r = flush(); const w = t.v.toLowerCase();
          if (w === 'mirror') r = r.concat(r.slice(1, -1).reverse());
          else if (w === 'reverse') r = r.slice().reverse();
          else if (w === 'by') { const k = Math.floor(+toks[p++].v), n = r.length; const used = new Set(); let at = 0; r = r.map(() => { while (used.has(at)) at = (at + 1) % n; used.add(at); const q = r[at]; at = (at + k) % n; return q; }); }
          else if (w === 'shuffle') { const k = isNum(peek()) ? Math.floor(+toks[p++].v) : 1; r = shuffled(mode === 'c' ? r : r, k); }
          else { let k = []; while (isNum(peek())) k = k.concat(rangeAt()); if (!k.length) k = [1, 2, 3, 2]; let o = []; r.forEach((q, i) => { const m = k[i % k.length]; if (mode === 'c') o.push({ ...q, n: q.n * m }); else for (let j = 0; j < m && o.length < MAX_THREADS; j++) o.push(q); }); r = o; }
          done = cap(r);
        } else if (t.k === 'word' && t.v.toLowerCase() === 'with') { p++; const r = flush(); done = []; left = left ? cap(interleave(left, r)) : r; }
        else if (mode === 'n') {
          if (isNum(t)) { const a = rangeAt(); add(() => a.map(v => ({ v, n: 1 }))); }
          else if (t.k === 'word' && WORDS[t.v.toLowerCase()]) p++;
          else if (t.k === 'word') {
            p++; const w = t.v.toLowerCase();
            if (env.defs[w] && env.depth < 8) { env.depth++; const r = parseSeq(env.defs[w], 'n', env); env.depth--; add(() => r); }
            else { const r = [...w].filter(c => c >= 'a' && c <= 'z').map(c => ({ v: c.charCodeAt(0) - 96, n: 1, ch: c })); env.named = t.v; add(() => r); }
          } else if (t.k === 'x') { p++; add(() => [{ v: 24, n: 1 }]); }
          else p++;
        } else {                                                       // colours
          const w = t.k === 'word' ? t.v.toLowerCase() : '';
          if (w === 'thick' || w === 'fine') { p++; width = w === 'thick' ? 1.5 : .5; }
          else if (w === 'to') {
            p++; const q = peek();
            if (q && (q.k === 'word' || q.k === 'hex')) {
              p++; const a = lastColour(), b = colourOf(q), ns = isNum(peek()) ? rangeAt() : [16], A = a || b, W = width;
              if (items.length && items[items.length - 1].bare) items.pop();
              add(s => Array.from({ length: Math.min(ns[s], MAX_THREADS) }, (_, i) => { const f = ns[s] > 1 ? i / (ns[s] - 1) : 1; return { c: mix(A.c, b.c, f), n: 1, w: W !== 1 ? W : (A.w || 1), m: (A.m || 0) * (1 - f) + (b.m || 0) * f }; }), ns.length);
            }
          } else if (w === 'same') p++;
          else if (t.k === 'word' || t.k === 'hex' || t.k === 'x') {
            p++; const W = width;
            const d = t.k === 'word' && env.defs[w];
            let runs;
            if (d && env.depth < 8) { env.depth++; runs = parseSeq(d, 'c', env); env.depth--; if (W !== 1) runs = runs.map(r => ({ ...r, w: (r.w || 1) * W })); }
            else { const c = colourOf(t); runs = [{ ...c, n: 1, w: W }]; }
            if (lead) { const ns = lead; add(s => take(runs, ns[s]), ns.length); lead = isNum(peek()) ? rangeAt() : null; }
            else if (isNum(peek())) { const ns = rangeAt(); add(s => runs.length === 1 && runs[0].n === 1 ? [{ ...runs[0], n: ns[s] }] : take(runs, ns[s]), ns.length); }
            else { add(() => runs); items[items.length - 1].bare = runs.length === 1; }
          } else if (isNum(t)) { const ns = rangeAt(); if (!items.length && !done.length) lead = ns; }
          else p++;
        }
      }
      return close();
    }
    return cap(group(0));
  }

  /* ---------- tie-ups ---------- */
  const fromFn = (S, T, f) => { const m = new Uint8Array(S * T); for (let t = 0; t < T; t++) for (let s = 0; s < S; s++) m[t * S + s] = f(s, t) ? 1 : 0; return { S, T, m }; };
  function twillFn(steps) {
    if (steps.length === 1) steps = [steps[0], steps[0]]; if (steps.length % 2) steps = steps.concat(steps);
    const up = []; steps.forEach((n, i) => { for (let k = 0; k < n; k++) up.push(i % 2 ? 0 : 1); }); const n = up.length || 1;
    return { n, f: (s, t) => up[mod(s - t, n)] };
  }
  function satinFn(n, k) {
    n = Math.max(2, Math.min(64, n));
    if (!k) { k = 1; for (let c = 2; c < n - 1; c++) if (gcd(c, n) === 1) { k = c; break; } }
    return { n, k, f: (s, t) => mod(t * k - s, n) === 0 ? 0 : 1 };
  }
  // The formula in `tie 16 s & t`: s is the shaft, t the treadle, both from 0; r is the distance from the middle.
  function formula(toks, N, M, env) {
    let p = 0; const PREC = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, x: 10, '/': 10, '%': 10 };
    const OPS = { '||': (a, b) => a || b, '&&': (a, b) => a && b, '|': (a, b) => a | b, '^': (a, b) => a ^ b, '&': (a, b) => a & b, '==': (a, b) => +(a === b), '=': (a, b) => +(a === b), '!=': (a, b) => +(a !== b),
      '<': (a, b) => +(a < b), '>': (a, b) => +(a > b), '<=': (a, b) => +(a <= b), '>=': (a, b) => +(a >= b), '<<': (a, b) => a << b, '>>': (a, b) => a >> b, '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, x: (a, b) => a * b, '/': (a, b) => b ? a / b : 0, '%': (a, b) => b ? mod(a, b) : 0 };
    const FN = { hypot: Math.hypot, abs: Math.abs, min: Math.min, max: Math.max, sqrt: v => Math.sqrt(Math.abs(v)), sin: Math.sin, cos: Math.cos, atan: Math.atan2, floor: Math.floor };
    const VARS = { s: (s, t) => s, t: (s, t) => t, r: (s, t) => Math.hypot(s - (N - 1) / 2, t - (M - 1) / 2), a: (s, t) => Math.atan2(t - (M - 1) / 2, s - (N - 1) / 2), pi: () => Math.PI, n: () => N };
    const zero = () => 0;
    function atom(d) {
      const t = toks[p]; if (!t || d > 60) { p++; return zero; }
      if (t.v === '!' || t.v === '-' || t.v === '~') { p++; const a = atom(d + 1); return t.v === '!' ? (s, u) => +!a(s, u) : t.v === '-' ? (s, u) => -a(s, u) : (s, u) => ~a(s, u); }
      if (t.v === '(') { p++; const e = expr(0, d + 1); if (toks[p] && toks[p].v === ')') p++; return e; }
      if (t.k === 'num') { p++; const v = +t.v; return () => v; }
      if (t.k === 'word') {
        p++; const w = t.v.toLowerCase(); let args = [];
        if (toks[p] && toks[p].v === '(' && !(w in VARS)) { p++; while (toks[p] && toks[p].v !== ')') { const q = p; args.push(expr(0, d + 1)); if (toks[p] && (toks[p].v === ',' || toks[p].v === '/')) p++; else if (p === q) p++; } p++; }
        const num = args.map(a => Math.floor(a(0, 0)));
        if (w === 'twill') { // twill(2/2) arrives as one division, so read the tokens' numbers
          let q = p - 1, ns = []; while (q >= 0 && toks[q] !== t) { if (toks[q]?.k === 'num') ns.unshift(+toks[q].v); q--; } return twillFn(ns.length ? ns : [2, 2]).f;
        }
        if (w === 'satin') return satinFn(num[0] || 8, num[1]).f;
        if (w === 'sateen') { const f = satinFn(num[0] || 8, num[1]).f; return (s, u) => 1 - f(s, u); }
        if (w === 'plain') return (s, u) => (s + u + 1) & 1;
        if (w === 'basket') { const n = num[0] || 2; return (s, u) => (Math.floor(s / n) + Math.floor(u / n) + 1) & 1; }
        if (Object.hasOwn(FN, w)) return (s, u) => FN[w](...args.map(a => a(s, u))) || 0;
        if (Object.hasOwn(VARS, w)) return VARS[w];
        env.note(t, `“${t.v}” means nothing in a tie-up, so I counted its letters.`); const v = w.length; return () => v;
      }
      p++; return zero;
    }
    function expr(min, d) {
      let a = atom(d);
      for (;;) {
        const t = toks[p]; if (!t) return a;
        if (t.v === '?' && min === 0) { p++; const c = a, y = expr(0, d + 1); if (toks[p] && toks[p].v === ':') p++; const n = expr(0, d + 1); a = (s, u) => c(s, u) ? y(s, u) : n(s, u); continue; }
        const pr = Object.hasOwn(PREC, t.v) ? PREC[t.v] : 0; if (!pr || pr <= min || d > 60) return a;
        p++; const b = expr(pr, d + 1), f = OPS[t.v], l = a; a = (s, u) => f(l(s, u), b(s, u));
      }
    }
    return expr(0, 0);
  }
  function parseTie(toks, raw, env) {
    const body = raw.replace(/--.*$/gm, '').trim();
    if (/^[xo×.\s|]+$/i.test(body) && body.includes('.')) {
      const rows = body.split(/[\s|]+/).filter(Boolean), S = Math.min(MAX_SHAFTS, Math.max(...rows.map(r => r.length)));
      return fromFn(S, Math.min(rows.length, MAX_SHAFTS), (s, t) => /[xo×]/i.test(rows[t][s] || '.'));
    }
    let i = 0, N = 16, M = 0;
    const isF = toks.some(t => t.k === 'word');
    if (isF) {
      if (toks[0] && toks[0].k === 'num' && !['&', '|', '^', '+', '-', '*', '/', '%', '<', '>', '==', '!='].includes((toks[1] || {}).v)) { N = Math.floor(+toks[0].v); i = 1; if (toks[1] && toks[1].k === 'x' && toks[2] && toks[2].k === 'num') { M = Math.floor(+toks[2].v); i = 3; } }
      if (toks[i] && (toks[i].v === ':' || toks[i].v === '=' || toks[i].v === ',')) i++;
      N = Math.max(2, Math.min(MAX_SHAFTS, N)); M = M ? Math.max(2, Math.min(MAX_SHAFTS, M)) : N;
      return fromFn(N, M, formula(toks.slice(i), N, M, env));
    }
    const tr = []; let join = false;
    for (const t of toks) { if (t.v === ',') { join = true; if (tr.length) tr[tr.length - 1].comma = 1; continue; } if (t.k !== 'num') continue; if (join && tr.length) tr[tr.length - 1].push(t.v); else tr.push([t.v]); join = false; }
    if (!tr.length) return null;
    const lifts = tr.slice(0, MAX_SHAFTS).map(a => a.comma ? a.map(Number) : [...a[0]].map(Number)).map(a => a.filter(v => v > 0 && v <= MAX_SHAFTS));
    const S = Math.max(2, ...lifts.flat()); return fromFn(S, lifts.length, (s, t) => lifts[t].includes(s + 1));
  }

  /* ---------- the whole program ---------- */
  function weave(src) {
    const all = tokenize(src), lines = [], notes = [], defs = Object.create(null); let cur = [], from = 0;
    const seen = new Set(), env = { defs, depth: 0, budget: MAX_TOKENS, note: (t, text) => { const k = t.v + text; if (!seen.has(k) && notes.length < 6) { seen.add(k); notes.push({ s: t.s, e: t.e, text }); } } };
    const endLine = at => { if (cur.length) lines.push({ t: cur, end: at }); cur = []; };
    for (const t of all) { if (t.k === 'end') { if (t.v === ';' || !/^[ \t]+\S/.test(src.slice(t.e, t.e + 200)) || !cur.length) endLine(t.s); } else if (t.k !== 'space' && t.k !== 'comment') cur.push(t); }
    endLine(src.length);
    const part = {}, structure = [], yarn = [0, 0];
    for (const L of lines) {
      const h = L.t[0]; let w = h.v.toLowerCase(), head = h.k === 'word' && Object.hasOwn(HEADS, w) ? HEADS[w] : null, rest = L.t.slice(1);
      if (h.k === 'word' && rest[0] && rest[0].v === '=' && !(head && head !== w && false)) { if (!head) { defs[w] = rest.slice(1); continue; } rest = rest.slice(1); }
      if (!head && h.k === 'word' && !DYES[w] && !defs[w]) { const g = near(w, Object.keys(HEADS)); if (g) { head = HEADS[g]; env.note(h, `I read “${h.v}” as ${g}.`); } }
      if (!head) { head = part.warp ? 'weft' : 'warp'; rest = L.t; }
      L.head = head;
      if (head === 'yarn') { const ys = rest.filter(t => t.k === 'word').map(t => { const y = t.v.toLowerCase(); if (!(y in YARNS)) env.note(t, `Yarns here are wool, cotton, linen and silk.`); return YARNS[y] ?? hash(y) % 4; }); if (ys.length) { yarn[0] = ys[0]; yarn[1] = ys[1] ?? ys[0]; } }
      else if (head === 'warp' || head === 'weft' || head === 'thread' || head === 'treadle') { if (rest.length || !part[head]) part[head] = (part[head] || []).concat(rest); }
      else structure.push({ head, t: rest, raw: src.slice(h.e, L.end) });
    }
    for (const k of ['warp', 'weft', 'thread', 'treadle']) if (part[k] && !defs[k]) defs[k] = part[k].filter(t => t.k !== 'word' || t.v.toLowerCase() !== k);
    let warp = part.warp ? threads(parseSeq(part.warp, 'c', env)) : [], weft = [];
    const undyed = { c: hexRGB(DYES.natural), n: 1, w: 1 };
    if (part.weft) weft = threads(parseSeq(part.weft, 'c', env));
    if (part.weft && part.weft.length === 1 && part.weft[0].v === 'same') weft = [];
    if (!warp.length) warp = weft.length && !part.warp ? [undyed] : [undyed];
    if (!weft.length) weft = warp;

    let tie = null;
    for (const st of structure) {   // several structures stack: the treadles of one follow the other
      const ns = st.t.filter(t => t.k === 'num').map(t => Math.floor(+t.v)); let q;
      if (st.head === 'plain') q = fromFn(2, 2, (s, t) => s === t);
      else if (st.head === 'twill') { let a = ns.length ? ns : [2, 2], sum = 0; a = a.map(v => { v = Math.min(v, 64 - sum); sum += v; return v; }); const f = twillFn(a); q = fromFn(f.n, f.n, f.f); }
      else if (st.head === 'satin' || st.head === 'sateen') { const f = satinFn(ns[0] || 8, ns[1]); if ((ns[0] === 4 || ns[0] === 6) && !ns[1]) env.note(st.t[0], `There is no true satin on ${ns[0]} shafts. This is the nearest thing.`); q = fromFn(f.n, f.n, st.head === 'satin' ? f.f : (s, t) => 1 - f.f(s, t)); }
      else if (st.head === 'basket') { const n = Math.max(1, Math.min(32, ns[0] || 2)); q = fromFn(2 * n, 2 * n, (s, t) => Math.floor(s / n) === Math.floor(t / n)); }
      else q = parseTie(st.t, st.raw, env);
      if (!q) continue;
      if (!tie) tie = q; else { const a = tie, S = Math.max(a.S, q.S), T = Math.min(MAX_SHAFTS, a.T + q.T); tie = fromFn(S, T, (s, t) => t < a.T ? a.m[t * a.S + s % a.S] : q.m[(t - a.T) * q.S + s % q.S]); }
    }
    let thr = part.thread ? parseSeq(part.thread, 'n', env).map(r => r.v) : null, tr = part.treadle ? parseSeq(part.treadle, 'n', env).map(r => r.v) : null;
    if (thr && !thr.length) thr = null; if (tr && !tr.length) tr = null;
    if (!tie) { const top = thr || tr ? Math.max(4, Math.min(64, Math.max(...(thr || tr)))) : 0, h = top >> 1; tie = top ? fromFn(top, top, (s, t) => mod(s - t, top) < h) : fromFn(2, 2, (s, t) => s === t); }
    const upTo = n => Array.from({ length: n }, (_, i) => i), wrap = (a, n) => a.map(v => mod(v - 1, n));
    const threading = thr ? wrap(thr, tie.S) : upTo(tie.S);
    const asDrawn = !tr && !!thr && tie.S === tie.T;
    const treadling = tr ? wrap(tr, tie.T) : asDrawn ? threading.slice() : upTo(tie.T);
    const cloth = { warp, weft, threading, treadling, tie, yarn, notes, asDrawn, named: env.named };
    cloth.report = inspect(cloth); return cloth;
  }

  function longestRun(bit, n) {        // round a repeat, for both states
    let best = 0, run = 0, first = bit(0), same = true; for (let i = 1; i < n; i++) if (bit(i) !== first) { same = false; break; }
    if (same) return Infinity; let prev = null;
    for (let i = 0; i < 2 * n; i++) { const b = bit(i % n); run = b === prev ? run + 1 : 1; prev = b; if (run > best) best = run; } return best;
  }
  function inspect(c) {
    const { S, m } = c.tie, shafts = [...new Set(c.threading)], trs = [...new Set(c.treadling)]; let warpF = 0, weftF = 0;
    for (const s of shafts) warpF = Math.max(warpF, longestRun(i => m[c.treadling[i] * S + s], c.treadling.length));
    for (const t of trs) weftF = Math.max(weftF, longestRun(i => m[t * S + c.threading[i]], c.threading.length));
    const l = (a, b) => a / gcd(a, b) * b;
    return { shafts: shafts.length, treadles: trs.length, warpFloat: warpF, weftFloat: weftF, ends: l(c.warp.length, c.threading.length), picks: l(c.weft.length, c.treadling.length) };
  }
  const lifted = (c, i, j) => c.tie.m[c.treadling[mod(j, c.treadling.length)] * c.tie.S + c.threading[mod(i, c.threading.length)]];

  /* ---------- WIF, the weaving world's own file format ---------- */
  function wif(c, title) {
    const E = Math.min(c.report.ends, 2000), P = Math.min(c.report.picks, 2000), key = t => t.c.join(','), pal = new Map();
    for (const t of [...c.warp, ...c.weft]) if (!pal.has(key(t))) pal.set(key(t), pal.size + 1);
    const o = ['[WIF]', 'Version=1.1', 'Date=April 20, 1997', 'Developers=wif@mhsoft.com', 'Source Program=Thrum', 'Source Version=1', '', '[CONTENTS]',
      ...['COLOR PALETTE', 'WEAVING', 'WARP', 'WEFT', 'TIEUP', 'COLOR TABLE', 'THREADING', 'WARP COLORS', 'TREADLING', 'WEFT COLORS', 'TEXT'].map(k => k + '=true'), '',
      '[TEXT]', 'Title=' + title.replace(/[\r\n]/g, ' '), '', '[COLOR PALETTE]', 'Entries=' + pal.size, 'Form=RGB', 'Range=0,255', '',
      '[WEAVING]', 'Shafts=' + c.tie.S, 'Treadles=' + c.tie.T, 'Rising Shed=true', '', '[WARP]', 'Threads=' + E, 'Color=1', '', '[WEFT]', 'Threads=' + P, 'Color=1', '', '[TIEUP]'];
    for (let t = 0; t < c.tie.T; t++) o.push((t + 1) + '=' + Array.from({ length: c.tie.S }, (_, s) => s + 1).filter(s => c.tie.m[t * c.tie.S + s - 1]).join(','));
    o.push('', '[COLOR TABLE]'); for (const [k, i] of pal) o.push(i + '=' + k);
    const list = (name, n, f) => { o.push('', '[' + name + ']'); for (let i = 0; i < n; i++) o.push((i + 1) + '=' + f(i)); };
    list('THREADING', E, i => c.threading[i % c.threading.length] + 1); list('WARP COLORS', E, i => pal.get(key(c.warp[i % c.warp.length])));
    list('TREADLING', P, i => c.treadling[i % c.treadling.length] + 1); list('WEFT COLORS', P, i => pal.get(key(c.weft[i % c.weft.length])));
    return o.join('\r\n') + '\r\n';
  }
  return { weave, tokenize, lifted, wif, DYES, HEADS, WORDS, YARNS, invent, hexRGB, rgbHex, mix, toLab, hash, MAX_THREADS };
})();
if (typeof module !== 'undefined') module.exports = Thrum;
