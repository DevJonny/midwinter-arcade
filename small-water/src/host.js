// Keeps a jar running and answers questions about it. Lives in a worker when the browser allows one.
function makeHost(post) {
  let s = null, speed = 1, last = 0, told = new Set(), watch = 0, lastField = 0, lastSave = 0, evSeen = 0, owed = 0, rate = 0, stamp = 0;
  const now = () => performance.now();
  const bodyMsg = b => ({ k: b.map(c => c.kind), r: b.map(c => c.r), p: b.map(c => c.parent) });
  const kindMsg = k => ({ id: k.id, name: k.name, parent: k.parent, born: k.born, end: k.end, n: k.n, peak: k.peak, named: k.named, hue: k.hue || 0, hist: k.hist, g: k.named ? k.g : null, way: k.way });
  const kindName = id => s.kinds[s.shownKind(id)].name || 'Unnamed';

  function open(m) {
    s = Jar.create({ seed: m.seed || 1 });
    if (m.save) { try { s.load(m.save); } catch (e) { s = Jar.create({ seed: m.seed || 1 }); s.start(); } } else s.start();
    told = new Set(); watch = 0; evSeen = s.events.length ? s.events[s.events.length - 1] : 0; stamp = m.stamp || 0; lastSave = now();
    post({ op: 'opened', S: view(), events: s.events, kinds: s.kinds.filter(k => k.named).map(kindMsg), stamp });
    frame(true);
  }
  const view = () => ({ t: s.S.t, tilt: s.S.tilt, candle: s.S.candle, cloth: s.S.cloth, pebbles: s.S.pebbles, threads: s.S.threads, eggs: s.S.eggs.map(e => ({ g: e.g, name: e.from ? e.from + '’s egg' : kindName(e.k) + ' egg', t: e.t })), dead: s.S.dead, births: s.S.births, hand: s.S.hand, mud: s.S.mud.length });

  function frame(force) {
    const news = [], K = Jar.MAXK; let n = 0, len = 0;
    for (const c of s.C) if (c) { n++; len += 9 + c.n * 2; if (!told.has(c.id)) { told.add(c.id); news.push([c.id, c.g[Jar.HUE], bodyMsg(c.body)]); } }
    if (told.size > 3000) { told = new Set(); for (const c of s.C) if (c) told.add(c.id); }
    const a = new Float32Array(len); let j = 0;
    for (const c of s.C) if (c) {
      a[j++] = c.id; a[j++] = c.n; a[j++] = c.sick; a[j++] = c.thread; a[j++] = c.bitten > s.S.t - 0.4 ? 1 : 0; a[j++] = Math.min(1, c.mass / c.built); a[j++] = c.k; a[j++] = s.S.t - c.t0; a[j++] = Math.min(1.5, c.res / (c.mass + 0.1));
      const o = c.s * K; for (let k = 0; k < c.n; k++) { a[j++] = s.x[o + k]; a[j++] = s.y[o + k]; }
    }
    const mo = []; for (let i = 0; i < Jar.MAXM; i++) if (s.mm[i] > 0) mo.push(s.mx[i], s.my[i], s.mm[i]);
    const f = { op: 'frame', n, a, mo: new Float32Array(mo), news, t: s.S.t, day: s.day(), v: view(), rate };
    if (now() - lastField > 180 || force) { lastField = now(); f.algae = s.algae.slice(); f.light = s.light.slice(); f.mud = s.S.mud.map(e => e.x); const kc = new Map(); for (const c of s.C) if (c) { const k = s.shownKind(c.k); kc.set(k, (kc.get(k) || 0) + 1); } f.kc = Array.from(kc).sort((x, y) => y[1] - x[1]).slice(0, 12).map(q => ({ id: q[0], n: q[1], name: s.kinds[q[0]].name || 'Not yet named', hue: s.kinds[q[0]].hue || 0 })); }
    if (watch) f.watch = facts(watch);
    const ev = s.events; let i = ev.length; while (i > 0 && ev[i - 1] !== evSeen) i--; if (evSeen && i === 0) i = Math.max(0, ev.length - 3);
    if (i < ev.length) { f.events = ev.slice(i).map(e => Object.assign({}, e, { name: e.name || (e.k != null ? kindName(e.k) : ''), fromName: e.from >= 0 ? kindName(e.from) : '', peak: e.k != null ? s.kinds[e.k].peak : 0, born: e.k != null ? s.kinds[e.k].born : 0 })); evSeen = ev[ev.length - 1]; }
    post(f, [f.a.buffer, f.mo.buffer]);
  }
  function facts(id) {
    const c = s.C.find(q => q && q.id === id); if (!c) return { id, gone: 1 };
    let kin = 0; for (const q of s.C) if (q && q.pid === id) kin++;
    return { id, gen: c.gen, age: s.S.t - c.t0, kids: c.kids, kin, ate: c.ate, n: c.n, full: c.body.length, res: c.res, mass: c.mass, sick: c.sick >= 0, immune: c.immune, thread: c.thread, k: s.shownKind(c.k), kind: kindName(c.k), slept: c.slept, x: s.x[c.s * Jar.MAXK], y: s.y[c.s * Jar.MAXK] };
  }
  function ancestry(id) { // the line back, stopping where the body changed
    const line = s.lineage(id); if (!line.length) return []; const pl = line.map(n => Jar.plan(n.g)), pick = [0];
    for (let i = 1; i < line.length - 1; i++) if (Jar.planGap(pl[i], pl[pick[pick.length - 1]]) >= 1) pick.push(i);
    if (line.length > 1) pick.push(line.length - 1);
    while (pick.length > 28) { let b = 1, g = 1e9; for (let i = 1; i < pick.length - 1; i++) { const d = pick[i + 1] - pick[i - 1]; if (d < g) { g = d; b = i; } } pick.splice(b, 1); }
    return pick.map(i => ({ id: line[i].id, gen: line[i].gen, t: line[i].t, g: Array.from(line[i].g), name: kindName(line[i].k) }));
  }
  function nearest(x, y, r) { let b = null, d = r * r; for (const c of s.C) if (c) for (let k = 0; k < c.n; k++) { const i = c.s * Jar.MAXK + k, q = (s.x[i] - x) ** 2 + (s.y[i] - y) ** 2; if (q < d) { d = q; b = c; } } return b; }

  function recv(m) {
    if (m.op === 'trial') return trial(m);
    if (m.op === 'open') { open(m); if (!recv.on) { recv.on = 1; last = now(); loop(); } return; }
    if (!s) return;
    const S = s.S;
    if (m.op === 'speed') { speed = m.v; owed = 0; }
    else if (m.op === 'hand') { for (const k of ['tilt', 'candle', 'cloth']) if (k in m) S[k] = m[k]; }
    else if (m.op === 'crumb') { for (let i = 0; i < 5; i++) { s.crumb(m.x + (s.R() - 0.5) * 26, m.y + (s.R() - 0.5) * 14, 1.2); S.hand += 1.2; } }
    else if (m.op === 'pebble') { const i = S.pebbles.findIndex(p => (p.x - m.x) ** 2 + (p.y - m.y) ** 2 < p.r * p.r); if (i >= 0) S.pebbles.splice(i, 1); else if (S.pebbles.length < 5) { const r = 26 + s.R() * 22, x = Math.max(r + 40, Math.min(Jar.W - r - 40, m.x)); S.pebbles.push({ x, y: Jar.H - r * 0.8, r }); } }
    else if (m.op === 'pick') { const c = nearest(m.x, m.y, m.r || 30); watch = c ? c.id : 0; post({ op: 'picked', f: c ? facts(c.id) : null, g: c ? Array.from(c.g) : null, line: c ? ancestry(c.id) : [] }); }
    else if (m.op === 'pickId') { const c = s.C.find(q => q && (q.id === m.id || (m.kind != null && s.shownKind(q.k) === m.kind) || (m.thread && q.thread === m.thread))); watch = c ? c.id : 0; post({ op: 'picked', f: c ? facts(c.id) : null, g: c ? Array.from(c.g) : null, line: c ? ancestry(c.id) : [] }); }
    else if (m.op === 'unwatch') watch = 0;
    else if (m.op === 'tie') { s.tie(m.id, m.name); }
    else if (m.op === 'keep') { post({ op: 'kept', ok: s.keepEgg(m.id) }); }
    else if (m.op === 'reseed') s.reseed();
    else if (m.op === 'lay') s.layEgg(m.i);
    else if (m.op === 'unkeep') S.eggs.splice(m.i, 1);
    else if (m.op === 'kinds') post({ op: 'kinds', t: S.t, kinds: s.kinds.filter(k => k.named).map(k => { const q = kindMsg(k); let p = k.parent; while (p >= 0 && !s.kinds[p].named) p = s.kinds[p].parent; q.parent = p; return q; }) });
    else if (m.op === 'save') save();
    else if (m.op === 'snap') post({ op: 'snap', save: s.save() });
    if (speed === 0) frame(true);
  }
  function save() { lastSave = now(); post({ op: 'save', save: s.save(), stamp }); }
  function loop() {
    const t = now(); let dt = Math.min(0.2, (t - last) / 1000); last = t;
    if (speed > 0) {
      const t0 = s.S.t;
      if (speed >= 60) { const end = t + 45; while (now() < end) for (let i = 0; i < 6; i++) s.step(); }
      else { owed += dt * speed / Jar.DT; const end = t + 60; while (owed >= 1 && now() < end) { s.step(); owed--; } if (owed > 30) owed = 0; }
      rate += ((s.S.t - t0) / Math.max(0.001, (now() - t) / 1000 + (speed >= 60 ? 0.006 : Math.max(0, 0.033 - (now() - t) / 1000))) - rate) * 0.1;
      frame();
      if (now() - lastSave > 15000) save();
    }
    setTimeout(loop, speed >= 60 ? 4 : Math.max(2, 33 - (now() - t)));
  }
  // Two genomes, equal numbers, fresh water, no mutation: which one's young fill the dish?
  function trial(m) {
    let i = 0; const out = [];
    const next = () => {
      const q = Jar.create({ seed: 1000 + i * 7919, clone: 1, noSick: 1 }); const many = m.jar ? 50 : 20;
      if (m.jar) { q.load(structuredClone(m.jar)); for (const c of q.C) if (c) { c.tag = 0; if (q.R() < 0.4 || i % 2 && q.R() < 0.1) q.die(c, 'lifted'); } for (let z = 0; z < i * 13; z++) q.R(); } else q.fill(2000);
      const ga = new Float32Array(m.a), gb = new Float32Array(m.b); let A = null, B = null;
      for (let k = 0; k < many; k++) { const w = (k + i) & 1, x = 60 + q.R() * 480, y = 60 + q.R() * 600, egg = 5; const c = q.spawn(w ? ga : gb, x, y, egg, w ? A : B, q.R() * 6.28); if (c) { c.tag = w ? 1 : 2; if (w) A = A || c; else B = B || c; } }
      for (let k = 0; k < 30 * 60 * (m.mins || 4); k++) { q.step(); if (k % 300 === 0) { let a = 0, b = 0; for (const c of q.C) if (c) c.tag === 1 ? a++ : c.tag === 2 && b++; if (!a || !b) break; } }
      let a = 0, b = 0; for (const c of q.C) if (c) c.tag === 1 ? a++ : c.tag === 2 && b++;
      out.push([a, b]); i++; post({ op: 'trial', key: m.key, out, of: m.dishes || 10 });
      if (i < (m.dishes || 10)) setTimeout(next, 0);
    }; next();
  }
  return { recv, get sim() { return s; } };
}
if (typeof module !== 'undefined') module.exports = makeHost;
