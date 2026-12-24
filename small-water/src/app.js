{
  const $ = id => document.getElementById(id), W = Jar.W, H = Jar.H, THREADS = ['#e01f3d', '#ffffff', '#2b4bff', '#1c0d14'], esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'], num = n => NUM[n] || String(n), Cap = s => s[0].toUpperCase() + s.slice(1);
  const span = s => { s = Math.max(0, Math.round(s)); return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1).replace('.0', '') + ' h'; };
  const clock = s => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return h ? h + ' h ' + m + ' m' : m + ' min'; };

  // ---------- the worker, or the same code on the page if workers are refused
  function engine(onmsg) {
    try {
      const src = document.getElementById('sim-src').textContent + document.getElementById('host-src').textContent + ';const H=makeHost((m,t)=>postMessage(m,t||[]));onmessage=e=>H.recv(e.data);';
      const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); w.onmessage = e => onmsg(e.data);
      return { send: m => w.postMessage(m), stop: () => w.terminate(), w };
    } catch (e) { const h = makeHost(m => setTimeout(() => onmsg(m), 0)); return { send: m => h.recv(m), stop() {} }; }
  }

  // ---------- keeping the jar between visits
  let db = null, stamp = Date.now(), savedAt = 0;
  const openDb = () => new Promise(res => { try { const q = indexedDB.open('small-water', 1); q.onupgradeneeded = () => q.result.createObjectStore('jar'); q.onsuccess = () => res(q.result); q.onerror = () => res(null); setTimeout(() => res(null), 2500); } catch (e) { res(null); } });
  const getSave = () => new Promise(res => { if (!db) return res(null); try { const q = db.transaction('jar').objectStore('jar').get('now'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } });
  function putSave(m) { if (!db || m.stamp !== stamp) return; try { db.transaction('jar', 'readwrite').objectStore('jar').put({ save: m.save, first: isFirst, at: Date.now() }, 'now'); savedAt = Date.now(); } catch (e) {} }

  // ---------- state
  const bodies = new Map(); let cur = null, prev = null, curAt = 0, gap = 33, fields = null, view = null, kc = [], speed = 1, mode = '', picked = null, lens = null, isFirst = false, diary = [], tab = 'glass', wTilt = 0;
  const cam = { z: 1, x: 0, y: 0 };
  const E = engine(on);
  function on(m) {
    if (m.op === 'opened') { bodies.clear(); cur = prev = null; view = m.S; diary = []; $('log').replaceChildren(); const names = new Map(m.kinds.map(k => [k.id, k])), nm = id => { const k = names.get(id); return k ? k.name : ''; }; for (const e of m.events) if (e.k == null || nm(e.k)) addDiary(Object.assign({}, e, { name: e.name || nm(e.k), fromName: e.from >= 0 ? nm(e.from) : '', peak: (names.get(e.k) || {}).peak || 0, born: (names.get(e.k) || {}).born || 0 }), true); showDiary(); wTilt = view.tilt; unpick(); }
    else if (m.op === 'frame') {
      for (const n of m.news) bodies.set(n[0], { hue: n[1], b: n[2] });
      const at = new Map(), a = m.a; for (let j = 0; j < a.length; j += 9 + a[j + 1] * 2) at.set(a[j], j);
      if (bodies.size > at.size + 600) for (const id of bodies.keys()) if (!at.has(id)) bodies.delete(id);
      const t = performance.now(); gap = gap * 0.8 + Math.min(200, t - curAt) * 0.2; prev = cur; cur = m; cur.at = at; curAt = t; view = m.v;
      if (m.algae) { fields = m; kc = m.kc; paintWater(); }
      if (m.events) { for (const e of m.events) addDiary(e); showDiary(); }
      if (m.watch) facts(m.watch);
    }
    else if (m.op === 'picked') { if (m.f) pick(m); else if (!m.quiet) unpick(); }
    else if (m.op === 'kinds') { drawTree(m); }
    else if (m.op === 'save') putSave(m); else if (m.op === 'snap') { if (snap) snap(m.save); snap = null; }
    else if (m.op === 'kept') $('b-egg').textContent = m.ok ? 'Egg kept' : 'The egg shelf is full';
  }

  // ---------- the stage
  const cv = $('jar'), g = cv.getContext('2d'), stage = $('stage'); let sw = 0, sh = 0, dpr = 1, sc = 1, ox = 0, oy = 0, back = null, shelf = 0;
  const water = document.createElement('canvas'); water.width = Jar.GX; water.height = Jar.GY; const wg = water.getContext('2d'), wi = wg.createImageData(Jar.GX, Jar.GY);
  function size() {
    dpr = Math.min(2, devicePixelRatio || 1); sw = stage.clientWidth; sh = stage.clientHeight; cv.width = sw * dpr; cv.height = sh * dpr;
    const foot = $('hands').offsetHeight, small = sw < 560, top = small ? 66 : Math.min(70, sh * 0.08); shelf = foot + (small ? 10 : 22);
    sc = Math.min((sw - (small ? 90 : 250)) / W, (sh - top - shelf) / (H + 92)); ox = small ? sw / 2 - W * sc / 2 : Math.max(sw / 2 - W * sc / 2, Math.min(190 + 20 * sc, sw - W * sc - 60)); oy = sh - shelf - H * sc - 14 * sc;
    Draw.sprites(sc * dpr * 7 * Math.min(cam.z, 2)); wall();
  }
  function wall() { // plaster, window light, shelf: painted once
    back = document.createElement('canvas'); back.width = cv.width; back.height = cv.height; const b = back.getContext('2d'); b.scale(dpr, dpr);
    const q = b.createLinearGradient(0, 0, sw, sh); q.addColorStop(0, '#f6c3b2'); q.addColorStop(0.55, '#e9a595'); q.addColorStop(1, '#d58a80'); b.fillStyle = q; b.fillRect(0, 0, sw, sh);
    b.save(); b.beginPath(); b.rect(0, 0, sw, sh - shelf); b.clip(); // sun through a window, falling left to right
    const u = sh / 7; b.fillStyle = '#ffe3cf'; b.globalAlpha = 0.6; for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const x = sw * 0.04 + i * u * 1.9 + j * u * 0.62, y = u * 0.5 + j * u * 1.75; b.beginPath(); b.moveTo(x, y); b.lineTo(x + u * 1.7, y + u * 0.35); b.lineTo(x + u * 2.2, y + u * 1.9); b.lineTo(x + u * 0.5, y + u * 1.55); b.fill(); }
    b.globalAlpha = 1; // the jar's own shadow, green where light comes through the water
    const x = ox + W * sc, y = sh - shelf; b.fillStyle = '#a7564f'; b.globalAlpha = 0.35; b.beginPath(); b.moveTo(ox + W * sc * 0.4, y); b.lineTo(ox + W * sc * 0.62, oy + 40 * sc); b.lineTo(x + 190 * sc, oy + 110 * sc); b.lineTo(x + 130 * sc, y); b.fill(); b.fillStyle = '#b9c27c'; b.globalAlpha = 0.4; b.beginPath(); b.ellipse(x + 80 * sc, y - 210 * sc, 46 * sc, 190 * sc, 0.12, 0, 6.3); b.fill(); b.restore();
    b.fillStyle = '#7b2b3c'; b.fillRect(0, sh - shelf, sw, shelf); b.fillStyle = '#a5485a'; b.fillRect(0, sh - shelf, sw, 7); b.fillStyle = '#5c1c2b'; for (let i = 0; i < 5; i++) b.fillRect(0, sh - shelf + 18 + i * 19, sw, 1);
    b.fillStyle = '#4d1524'; b.globalAlpha = 0.55; b.beginPath(); b.ellipse(ox + W * sc / 2 + 30 * sc, sh - shelf + 5, W * sc * 0.6, 7, 0, 0, 6.3); b.fill();
  }
  function paintWater() {
    const d = wi.data, L = fields.light, A = fields.algae;
    for (let i = 0; i < L.length; i++) { const l = Math.min(1, Math.pow(L[i], 0.55)), a = A[i] / (A[i] + 1.6), k = i * 4; const r = 38 + 190 * l, gg = 96 + 148 * l, b = 92 + 112 * l; d[k] = r + (92 + 60 * l - r) * a * 0.75; d[k + 1] = gg + (128 + 62 * l - gg) * a * 0.75; d[k + 2] = b + (34 + 20 * l - b) * a * 0.75; d[k + 3] = 255; }
    wg.putImageData(wi, 0, 0);
  }
  // jar units to screen, with the look-closer zoom and the tilt
  function matrix() {
    const t = wTilt, m = new DOMMatrix([dpr, 0, 0, dpr, 0, 0]); m.translateSelf(sw / 2, sh / 2).scaleSelf(cam.z).translateSelf(-sw / 2 - cam.x, -sh / 2 - cam.y).translateSelf(ox, oy).scaleSelf(sc);
    if (t) { m.translateSelf(-t * H * 0.42, 0); const px = t > 0 ? W - 70 : 70, py = H + 12; m.translateSelf(px, py).rotateSelf(t * 57.3).translateSelf(-px, -py); } return m;
  }
  const inJar = e => { const r = cv.getBoundingClientRect(), p = matrix().inverse().transformPoint(new DOMPoint((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr)); return p; };
  const jarPath = (e, top) => { g.beginPath(); g.moveTo(-e, top); g.lineTo(-e, H - 80); g.arcTo(-e, H + e, 80, H + e, 80 + e); g.lineTo(W - 80, H + e); g.arcTo(W + e, H + e, W + e, H - 80, 80 + e); g.lineTo(W + e, top); };
  const P = new Float32Array(64);
  function draw(t) {
    requestAnimationFrame(draw); if (!back || !cur || document.hidden) return;
    wTilt += (view.tilt - wTilt) * 0.12; if (Math.abs(view.tilt - wTilt) < 0.0005) wTilt = view.tilt;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(back, 0, 0);
    if (view.candle) candle(t);
    const m = matrix(), k = Math.tan(-wTilt), top = x => 6 + (x - W / 2) * k; g.setTransform(m);
    // glass behind, then water
    jarPath(12, -46); g.fillStyle = '#e9f7e855'; g.fill();
    g.save(); jarPath(0, -200); g.clip(); g.beginPath(); g.moveTo(-5, top(0)); for (let x = 0; x <= W; x += 30) g.lineTo(x, top(x) + Math.sin(t / 700 + x / 40) * 1.2); g.lineTo(W + 5, H + 5); g.lineTo(-5, H + 5); g.clip();
    g.imageSmoothingEnabled = true; g.drawImage(water, 0.5, 0.5, Jar.GX - 1, Jar.GY - 1, -2, -110 * 0 - 2, W + 4, H + 4);
    // mud, and the eggs asleep in it
    g.fillStyle = '#6d5a35'; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H - 26); for (let x = 0; x <= W; x += 40) g.lineTo(x, H - 9 - 3 * Math.sin(x / 57) - Math.max(0, Math.abs(x - W / 2) - 210) * 0.22); g.lineTo(W, H); g.fill();
    if (fields && fields.mud) { g.fillStyle = '#f3dcae'; for (let i = 0; i < fields.mud.length; i++) { g.beginPath(); g.arc(fields.mud[i], H - 5 - (i % 3) * 1.5, 2.2, 0, 6.3); g.fill(); } }
    for (const p of view.pebbles) { g.fillStyle = '#59626a'; g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.96, 0, 0, 6.3); g.fill(); g.fillStyle = '#8b959a'; g.beginPath(); g.ellipse(p.x - p.r * 0.2, p.y - p.r * 0.28, p.r * 0.66, p.r * 0.5, -0.2, 0, 6.3); g.fill(); }
    g.fillStyle = '#6b4322'; g.beginPath(); for (let i = 0; i < cur.mo.length; i += 3) { const r = 1 + Math.sqrt(cur.mo[i + 2]) * 1.7; g.moveTo(cur.mo[i] + r, cur.mo[i + 1]); g.arc(cur.mo[i], cur.mo[i + 1], r, 0, 6.3); } g.fill();
    // everyone, eased between the last two moments the worker sent
    const f = speed >= 60 || !prev ? 1 : Math.min(1, (performance.now() - curAt) / gap), a = cur.a, a0 = prev && prev.a; let sel = null, me = 0; const ties = [];
    for (let j = 0; j < a.length;) {
      const id = a[j], n = a[j + 1], w = bodies.get(id), s = j + 9, j0 = f < 1 && prev.at.has(id) ? prev.at.get(id) : -1; me = 0;
      for (let i = 0; i < n * 2; i++) { let v = a[s + i]; if (j0 >= 0 && i < a0[j0 + 1] * 2) v = a0[j0 + 9 + i] + (v - a0[j0 + 9 + i]) * f; P[i] = v; }
      if (w) { const born = Math.min(1, a[j + 7] / 1.2); g.globalAlpha = 0.35 + 0.65 * born * Math.min(1, (a[j + 5] - 0.4) * 2.2); Draw.creature(g, w.b, P, 0, n, w.hue, { m, sick: a[j + 2] >= 0 }); g.globalAlpha = 1; }
      if (a[j + 4]) { g.fillStyle = '#b3122a88'; g.beginPath(); g.arc(P[0] + 4, P[1] - 3, 3, 0, 6.3); g.arc(P[0] - 5, P[1] + 4, 2, 0, 6.3); g.fill(); }
      if (a[j + 3]) ties.push(a[j + 3], P[0], P[1], n > 1 ? P[2] : P[0] + 9, n > 1 ? P[3] : P[1]);
      if (picked && id === picked.id) { let cx = 0, cy = 0, r = 0; for (let i = 0; i < n; i++) { cx += P[i * 2] / n; cy += P[i * 2 + 1] / n; } for (let i = 0; i < n; i++) r = Math.max(r, Math.hypot(P[i * 2] - cx, P[i * 2 + 1] - cy)); sel = [cx, cy, r + 13]; }
      j = s + n * 2;
    }
    for (let i = 0; i < ties.length; i += 5) { const th = view.threads[ties[i] - 1]; if (!th) continue; const x = (ties[i + 1] + ties[i + 3]) / 2, y = (ties[i + 2] + ties[i + 4]) / 2; g.lineCap = 'round'; for (const [c, w] of [['#1c0d14', 5.4], [THREADS[th.col], 3.2]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(x, y, 6.5, 0, 6.3); g.moveTo(x, y - 6); g.lineTo(x - 7, y - 14); g.moveTo(x, y - 6); g.lineTo(x + 7, y - 13); g.stroke(); } }
    if (sel) { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.setLineDash([7, 6]); g.lineDashOffset = -t / 60; g.beginPath(); g.arc(sel[0], sel[1], sel[2], 0, 6.3); g.stroke(); g.setLineDash([]); }
    g.restore();
    // surface, glass, cork, label
    g.strokeStyle = '#f6fff0'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, top(0)); g.quadraticCurveTo(W / 2, top(W / 2) + 7, W, top(W)); g.stroke();
    const cl = view.cloth; if (cl) cloth(cl);
    jarPath(12, -52); g.strokeStyle = '#2f6d5e'; g.lineWidth = 3; g.stroke(); jarPath(5, -52); g.strokeStyle = '#ffffff70'; g.lineWidth = 7; g.stroke();
    g.fillStyle = '#ffffff5c'; g.beginPath(); g.moveTo(26, 40); g.quadraticCurveTo(20, 300, 30, 620); g.quadraticCurveTo(48, 640, 50, 610); g.quadraticCurveTo(38, 300, 56, 46); g.fill(); g.fillStyle = '#ffffff3a'; g.fillRect(W - 34, 60, 9, 420);
    g.fillStyle = '#c6e4d2'; g.strokeStyle = '#2f6d5e'; g.lineWidth = 3; g.beginPath(); g.roundRect(-20, -62, W + 40, 18, 9); g.fill(); g.stroke();
    g.fillStyle = '#b97a4a'; g.beginPath(); g.moveTo(16, -58); g.lineTo(6, -96); g.lineTo(W - 6, -96); g.lineTo(W - 16, -58); g.fill(); g.fillStyle = '#d99f68'; g.beginPath(); g.roundRect(2, -106, W - 4, 14, 7); g.fill(); g.fillStyle = '#8d5731'; for (let i = 0; i < 26; i++) g.fillRect(30 + (i * 137) % 540, -88 + (i * 53) % 24, 5, 3);
    // evening falls on the wall as it does on the water
    const n = (1 - cur.day) * 0.5; if (n > 0.02) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(58,16,58,${n * 0.62})`; g.fillRect(0, 0, cv.width, cv.height); if (view.candle) candle(t, 1); }
  }
  function candle(t, glow) {
    const left = view.candle < 0, x = left ? Math.max(20, ox - 46 * sc - 16) : Math.min(sw - 20, ox + W * sc + 46 * sc + 16), y = sh - shelf + 3, h = 150 * sc, w = 21 * sc + 5; g.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (sw / 2 - (sw / 2 + cam.x) * cam.z), dpr * (sh / 2 - (sh / 2 + cam.y) * cam.z));
    const fl = 1 + Math.sin(t / 90) * 0.06 + Math.sin(t / 37) * 0.04, q = g.createRadialGradient(x, y - h - 16, 2, x, y - h - 16, 260 * sc + 60); q.addColorStop(0, '#fff0a8cc'); q.addColorStop(0.3, '#ffd27a55'); q.addColorStop(1, '#ffd27a00'); g.fillStyle = q; g.beginPath(); g.arc(x, y - h - 16, 260 * sc + 60, 0, 6.3); g.fill(); if (glow) return;
    g.fillStyle = '#f7efdc'; g.beginPath(); g.roundRect(x - w / 2, y - h, w, h, 4); g.fill(); g.fillStyle = '#d9c9ab'; g.fillRect(x + w * 0.2, y - h + 3, w * 0.3, h - 3); g.fillStyle = '#c99a3a'; g.beginPath(); g.ellipse(x, y, w * 1.15, 5, 0, 0, 6.3); g.fill();
    g.fillStyle = '#ffb52e'; g.beginPath(); g.ellipse(x, y - h - 13 * fl, 5.5, 13 * fl, 0, 0, 6.3); g.fill(); g.fillStyle = '#fffbe0'; g.beginPath(); g.ellipse(x, y - h - 9, 2.6, 7, 0, 0, 6.3); g.fill();
  }
  function cloth(c) {
    const a = c.a <= 0 ? -26 : c.a, b = c.b >= W ? W + 26 : c.b, y0 = -112, y1 = 545; g.save(); g.beginPath(); g.moveTo(a, y0); g.lineTo(b, y0); g.lineTo(b + 6, y1); const n = Math.max(3, Math.round((b - a) / 60)); for (let i = 0; i < n; i++) { const x = b + 6 - (b - a + 12) * (i + 0.5) / n, e = b + 6 - (b - a + 12) * (i + 1) / n; g.quadraticCurveTo(x, y1 + 26, e, y1); } g.closePath(); g.fillStyle = '#23356be0'; g.fill(); g.clip(); g.fillStyle = '#f2f0e455'; for (let x = a - 10; x < b + 20; x += 46) g.fillRect(x, y0, 15, 800); for (let y = y0 + 20; y < y1 + 40; y += 46) g.fillRect(a - 10, y, b - a + 30, 15); g.restore();
  }

  // ---------- fingers and mice
  const pts = new Map(); let pinch = null, moved = 0, down = null, lid = false;
  const clampCam = () => { const mx = sw / 2 * (1 - 1 / cam.z), my = sh / 2 * (1 - 1 / cam.z); cam.x = Math.max(-mx, Math.min(mx, cam.x)); cam.y = Math.max(-my, Math.min(my, cam.y)); };
  const zoomAt = (px, py, z) => { z = Math.max(1, Math.min(5, z)); const dx = px - sw / 2, dy = py - sh / 2; cam.x += dx / cam.z - dx / z; cam.y += dy / cam.z - dy / z; cam.z = z; clampCam(); stage.classList.toggle('near', z > 1.02); };
  $('whole').onclick = () => { zoomAt(sw / 2, sh / 2, 1); sharp(); };
  let spr = 0; const sharp = () => { clearTimeout(spr); spr = setTimeout(() => Draw.sprites(sc * dpr * 7 * Math.min(cam.z, 3)), 200); };
  cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, cam.z * Math.exp(-e.deltaY * 0.0016)); sharp(); }, { passive: false });
  cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) {} pts.set(e.pointerId, [e.clientX, e.clientY]); moved = pts.size > 1 ? 99 : 0; const p = inJar(e); lid = pts.size === 1 && p.y < -40 && p.y > -130 && p.x > -30 && p.x < W + 30; down = [e.clientX, view ? view.tilt : 0]; pinch = null; });
  cv.addEventListener('pointermove', e => {
    const q = pts.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2) { const [a, b] = [...pts.values()], r = cv.getBoundingClientRect(), d = Math.hypot(a[0] - b[0], a[1] - b[1]), x = (a[0] + b[0]) / 2 - r.left, y = (a[1] + b[1]) / 2 - r.top; if (pinch) { cam.x -= (x - pinch[1]) / cam.z; cam.y -= (y - pinch[2]) / cam.z; zoomAt(x, y, cam.z * d / pinch[0]); sharp(); } pinch = [d, x, y]; }
    else if (lid) { if (moved > 6) tilt(Math.max(-0.3, Math.min(0.3, down[1] + (e.clientX - down[0]) / (H * sc * cam.z)))); }
    else if (cam.z > 1 && moved > 6) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; clampCam(); }
  });
  const up = e => {
    if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); pinch = null; if (lid && moved > 6) { lid = false; if (Math.abs(view.tilt) < 0.03) tilt(0); return; } lid = false; if (moved > 10 || e.type === 'pointercancel') return;
    const p = inJar(e); if (p.x < -20 || p.x > W + 20 || p.y < -20 || p.y > H + 20) return;
    if (mode) E.send({ op: mode, x: Math.max(8, Math.min(W - 8, p.x)), y: Math.max(20, Math.min(H - 20, p.y)) }); else E.send({ op: 'pick', x: p.x, y: p.y, r: Math.max(24, 26 / sc / cam.z) });
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  const hand = o => { E.send(Object.assign({ op: 'hand' }, o)); Object.assign(view, o); tools(); };
  function tilt(v) { hand({ tilt: v }); }
  const CL = [null, { a: 0, b: 300 }, { a: 300, b: 600 }, { a: 0, b: 600 }];
  function tools() {
    if (!view) return; const set = (id, on, txt) => { $(id).setAttribute('aria-pressed', !!on); if (txt) $(id).querySelector('span').textContent = txt; };
    set('t-crumb', mode === 'crumb'); set('t-pebble', mode === 'pebble'); set('t-candle', view.candle, view.candle < 0 ? 'On the left' : view.candle > 0 ? 'On the right' : 'Candle');
    const c = view.cloth; set('t-cloth', c, !c ? 'Cloth' : c.a > 0 ? 'Right side' : c.b < W ? 'Left side' : 'All dark'); set('t-tilt', Math.abs(view.tilt) > 0.02, view.tilt < -0.02 ? 'To the left' : view.tilt > 0.02 ? 'To the right' : 'Tilt'); cv.style.cursor = mode ? 'crosshair' : 'pointer';
  }
  $('t-crumb').onclick = () => { mode = mode === 'crumb' ? '' : 'crumb'; tools(); if (mode) say('Tap the water to drop crumbs in.'); };
  $('t-pebble').onclick = () => { mode = mode === 'pebble' ? '' : 'pebble'; tools(); if (mode) say('Tap where the pebble should lie. Tap a pebble to take it out again.'); };
  $('t-candle').onclick = () => hand({ candle: view.candle === 0 ? -1 : view.candle < 0 ? 1 : 0 });
  $('t-cloth').onclick = () => { const c = view.cloth, i = !c ? 0 : c.a > 0 ? 2 : c.b < W ? 1 : 3; hand({ cloth: CL[(i + 1) % 4] }); };
  $('t-tilt').onclick = () => tilt(Math.abs(view.tilt) <= 0.02 ? -0.2 : view.tilt < 0 ? 0.2 : 0);
  for (const b of $('time').children) b.onclick = () => { speed = +b.dataset.v; E.send({ op: 'speed', v: speed }); for (const q of $('time').children) q.setAttribute('aria-pressed', q === b); };
  function say(t) { const p = document.createElement('p'); p.textContent = t; $('say').append(p); while ($('say').children.length > 2) $('say').firstChild.remove(); setTimeout(() => p.remove(), 6500); }

  // ---------- under the glass
  function pick(m) {
    picked = { id: m.f.id, g: m.g, line: m.line, at: m.line.length - 1, f: m.f }; $('none').hidden = true; $('one').hidden = false; $('f-tie').hidden = true; $('o-act').hidden = false; $('b-egg').textContent = 'Keep an egg'; $('b-tie').disabled = $('b-egg').disabled = false; show('glass'); $('m').classList.add('tall'); size();
    strip(); setLens(m.g); facts(m.f); compare(); $('body').scrollTop = 0;
  }
  function unpick() { picked = null; lens = null; E.send({ op: 'unwatch' }); $('one').hidden = true; $('none').hidden = false; if ($('m').classList.contains('tall') && tab === 'glass') { $('m').classList.remove('tall'); size(); } nowKey = ''; }
  $('b-back').onclick = unpick;
  const parts = g => { const c = new Array(7).fill(0); for (const b of Jar.build(g)) c[b.kind]++; return c; }, list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const bodyWords = g => { const c = parts(g), n = ['bead of muscle|beads of muscle', 'leaf|leaves', 'mouth|mouths', 'jaw|jaws', 'shell plate|shell plates', 'eye|eyes', 'bladder|bladders']; return list([2, 3, 1, 5, 4, 6, 0].filter(i => c[i]).map(i => num(c[i]) + ' ' + n[i].split('|')[c[i] > 1 ? 1 : 0])); };
  function ways(g) { // what the steering genes amount to
    const c = parts(g), N = ['the light', 'algae', 'crumbs', 'company', 'jaws', 'warmth'], to = [], from = []; for (let i = 0; i < 6; i++) { const v = g[Jar.TURN + i]; if (v > 0.45) to.push(N[i]); if (v < -0.45) from.push(N[i]); }
    const b = Jar.build(g), can = b.some((q, i) => i > 1 && (q.steer !== 0)) && b.length > 2; let s = '';
    if (can && (to.length || from.length)) s += (c[5] ? 'It steers ' : 'It has no eyes, so it only feels its way ') + (to.length ? 'toward ' + list(to) : '') + (to.length && from.length ? ', and ' : '') + (from.length ? 'away from ' + list(from) : '') + '. '; else s += 'It goes wherever its body takes it. ';
    if (c[3]) s += g[Jar.KIN] > 0.2 ? 'It leaves alone anything near its own colour. ' : g[Jar.KIN] < 0.03 ? 'It will bite its own cousins. ' : '';
    const t = g[Jar.TEMP]; s += t > 0.62 ? 'It does best in warm water. ' : t < 0.36 ? 'It does best in cool water. ' : ''; const e = g[Jar.EGG]; s += e > 4 ? 'It lays few, large eggs' : e < 1.7 ? 'It lays many tiny eggs' : 'Its eggs are middling'; const z = g[Jar.SLEEP]; s += z > 0.01 ? `, and about one in ${Math.max(2, Math.round(1 / z))} of them goes to sleep in the mud.` : ', and they hardly ever sleep in the mud.'; return s;
  }
  function facts(f) {
    if (!picked || f.id !== picked.id) return; const p = picked;
    if (f.gone) { if (!p.gone) { p.gone = 1; $('o-is').textContent = 'It has died, ' + num(p.f.kids) + (p.f.kids === 1 ? ' child' : ' children') + ' after it was born. You can still look at how it was made.'; if (p.f.kids === 0) $('o-is').textContent = 'It has died, and left no children. You can still look at how it was made.'; $('b-tie').disabled = $('b-egg').disabled = true; $('f-tie').hidden = true; } return; }
    p.f = f; if (p.at !== p.line.length - 1) return;
    const th = view.threads[f.thread - 1], t = f.ate[0] + f.ate[1] + f.ate[2] + f.ate[3]; $('o-name').textContent = f.kind; let s = `Generation ${f.gen}, ${span(f.age)} old, with ${num(f.kids)} ${f.kids === 1 ? 'child' : 'children'}. `;
    if (th) s += `${th.name}’s family. `; if (f.slept > 60) s += `It slept ${span(f.slept)} in the mud before it hatched. `; if (f.sick) s += 'It is sick. '; else if (f.immune) s += 'It has been sick and got over it. '; if (f.n < f.full) s += `Still growing: ${f.n} of ${f.full} cells. `;
    if (t > 0.5) { const w = ['light', 'algae', 'crumbs', 'others'], i = f.ate.indexOf(Math.max(...f.ate)); s += `${Math.round(100 * f.ate[i] / t)}% of its living has come from ${i === 3 ? 'eating others' : w[i]}.`; } if ($('o-is').textContent !== s) $('o-is').textContent = s;
    $('b-tie').textContent = th ? 'Tie a new thread' : 'Tie a thread to it';
  }
  function strip() {
    const L = picked.line, el = $('strip'); el.replaceChildren(); $('o-line').textContent = L.length > 1 ? `${Cap(num(L[L.length - 1].gen))} generations, shown wherever the body changed. Tap one to see it swim.` : 'Nobody came before it.';
    L.forEach((n, i) => { const b = document.createElement('button'), c = document.createElement('canvas'), t = document.createElement('span'); t.textContent = i === L.length - 1 ? 'This one' : i === 0 ? 'The first' : 'Gen ' + n.gen; b.append(c, t); b.setAttribute('aria-pressed', i === picked.at); b.onclick = () => { picked.at = i; for (const q of el.children) q.setAttribute('aria-pressed', q === b); setLens(n.g); if (i === L.length - 1) { $('o-name').textContent = picked.f.kind; facts(picked.f); } else { $('o-name').textContent = n.name; $('o-is').textContent = `An ancestor: generation ${n.gen}, born when the jar was ${clock(n.t)} old.`; } compare(); }; el.append(b); Draw.portrait(c, n.g); }); el.scrollLeft = 1e6;
  }
  let trialEngine = null, trialKey = 0;
  function compare() { const i = picked.at, L = picked.line; $('cmp').hidden = L.length < 2; $('dishes').replaceChildren(); $('o-trial').textContent = (i === L.length - 1 ? 'Set this one against its first ancestor, or pick another ancestor above. ' : 'Set this ancestor against the creature it led to. ') + 'Equal numbers of each go in, ten times over, for four minutes. In this jar means a copy of it, with everybody else still there.'; if (trialEngine) { trialEngine.stop(); trialEngine = null; } $('b-trial').disabled = $('b-home').disabled = false; }
  let snap = null; $('b-trial').onclick = () => contest(null); $('b-home').onclick = () => { snap = contest; E.send({ op: 'snap' }); };
  function contest(jar) {
    if (!picked) return; const L = picked.line, me = L[L.length - 1], old = picked.at === L.length - 1 ? L[0] : L[picked.at], key = ++trialKey, ha = me.g[Jar.HUE], hb = old.g[Jar.HUE]; if (trialEngine) trialEngine.stop(); $('b-trial').disabled = $('b-home').disabled = true; $('dishes').replaceChildren(); $('o-trial').textContent = 'The first one is running.'; const A = '#dff06b', B = '#e98a7c';
    trialEngine = engine(m => { if (m.key !== trialKey || key !== trialKey) return; $('dishes').innerHTML = Array.from({ length: m.of }, (_, i) => { const q = m.out[i]; if (!q) return '<span></span>'; const t = q[0] + q[1] || 1; return `<span title="${q[0]} against ${q[1]}"><i style="height:${100 * q[0] / t}%;background:${A}"></i><i style="height:${100 * q[1] / t}%;background:${B}"></i></span>`; }).join(''); const w = m.out.filter(q => q[0] > q[1]).length, l = m.out.filter(q => q[1] > q[0]).length, n = m.out.length, a = m.out.reduce((s, q) => s + q[0], 0) / n, b = m.out.reduce((s, q) => s + q[1], 0) / n; $('o-trial').textContent = `The later one (yellow) came out ahead in ${w} of ${n}, its ancestor (pink) in ${l}. On average ${a.toFixed(0)} against ${b.toFixed(0)}.` + (n === m.of ? (w > n * 0.7 ? (jar ? ' Its line got better at living here.' : ' Its line got better at living in open water.') : l > n * 0.7 ? (jar ? ' The ancestor would do better here today. The jar may have changed since, or this one may be a bad copy.' : ' Here the ancestor does better. What the later one is good at may be the jar it was born in, with everybody else there.') : ' Close to even. They may be better at different things.') : ''); if (n === m.of) { trialEngine.stop(); trialEngine = null; $('b-trial').disabled = $('b-home').disabled = false; } });
    trialEngine.send({ op: 'trial', a: me.g, b: old.g, key, mins: 4, dishes: 10, jar });
  }
  $('b-tie').onclick = () => { $('f-tie').hidden = false; const N = ['Bertie', 'Maud', 'Olive', 'Stan', 'Winnie', 'Fergus', 'Dot', 'Ernest', 'Pearl', 'Hattie'], used = view.threads.map(t => t.name); $('i-name').value = N.find(n => !used.includes(n)) || 'Another'; $('i-name').focus({ preventScroll: true }); $('i-name').select(); };
  $('f-tie').onsubmit = e => { e.preventDefault(); const n = $('i-name').value.trim(); if (!n || !picked) return; E.send({ op: 'tie', id: picked.id, name: n }); $('f-tie').hidden = true; say(`${n} has a thread now. Every child in the line will carry it.`); };
  $('b-egg').onclick = () => { E.send({ op: 'keep', id: picked.id }); };
  $('b-seed').onclick = () => E.send({ op: 'reseed' });
  // the dish: a private little jar with only this creature in it, and the camera on it
  function setLens(gen) {
    const s = Jar.create({ seed: 5, calm: 1, noSick: 1, clone: 1 }), q = new Float32Array(gen); q[Jar.EGG] = 1e6; s.fill(1500); const c = s.spawn(q, 300, 380, 80, null, 3.1); for (let i = 0; i < 160 && c.n < c.body.length; i++) s.step();
    lens = { s, c, b: Draw.body(gen), hue: gen[Jar.HUE], x: null, y: null, own: 0, last: performance.now() }; $('o-how').textContent = Cap(bodyWords(gen)) + '.'; $('o-ways').textContent = ways(gen);
  }
  function dish() {
    requestAnimationFrame(dish); if (!lens || tab !== 'glass' || document.hidden) return; const L = lens, t = performance.now(), cvs = $('dish'), [w, h, d] = Draw.fit(cvs); if (!w) return; const k = cvs.getContext('2d'), c = L.c, s = L.s;
    L.own += Math.min(0.1, (t - L.last) / 1000) / Jar.DT; L.last = t; while (L.own >= 1) { c.t0 = s.S.t; c.res = 60; c.mass = c.built; s.step(); L.own--; }
    const o = c.s * Jar.MAXK, Q = new Float32Array(c.n * 2); let cx = 0, cy = 0; for (let i = 0; i < c.n; i++) { Q[i * 2] = s.x[o + i] + s.vx[o + i] * Jar.DT * (L.own - 1); Q[i * 2 + 1] = s.y[o + i] + s.vy[o + i] * Jar.DT * (L.own - 1); cx += Q[i * 2] / c.n; cy += Q[i * 2 + 1] / c.n; }
    let r = 0; for (let i = 0; i < c.n; i++) r = Math.max(r, Math.hypot(Q[i * 2] - cx, Q[i * 2 + 1] - cy)); L.r = L.r ? L.r + (r - L.r) * 0.05 : r; L.x = L.x == null ? cx : L.x + (cx - L.x) * 0.22; L.y = L.y == null ? cy : L.y + (cy - L.y) * 0.22; const z = Math.min(4.2, Math.min(w, h) * 0.44 / (L.r + 13));
    k.setTransform(d, 0, 0, d, 0, 0); k.fillStyle = '#d7ebc9'; k.fillRect(0, 0, w, h); k.setTransform(d * z, 0, 0, d * z, d * (w / 2 - L.x * z), d * (h / 2 - L.y * z));
    k.fillStyle = '#a9cf9c'; const x0 = L.x - w / 2 / z, y0 = L.y - h / 2 / z; for (let i = Math.floor(x0 / 24); i * 24 < x0 + w / z + 24; i++) for (let j = Math.floor(y0 / 24); j * 24 < y0 + h / z + 24; j++) { const u = Math.sin(i * 127.1 + j * 311.7) * 43758.5, v = u - Math.floor(u); k.beginPath(); k.arc(i * 24 + v * 20, j * 24 + (v * 7 % 1) * 20, 0.8 + v * 1.5, 0, 6.3); k.fill(); }
    Draw.creature(k, L.b, Q, 0, c.n, L.hue, { fine: 1 });
  }

  // ---------- who is alive, threads, eggs
  let nowKey = '', thKey = '', eggKey = '';
  const kindG = new Map(); let lastKinds = null;
  function side() {
    if (!view) return;
    $('stat').textContent = cur ? `${cur.t < 60 ? 'Just begun' : clock(cur.t) + ' old'}, ${cur.n} living, ${view.mud} asleep in the mud` + (speed >= 60 && cur.rate ? `, running ${Math.round(cur.rate)}×` : '') : 'Filling the jar'; tools();
    if (tab === 'tree') E.send({ op: 'kinds' });
    if (tab !== 'glass' || picked) return;
    $('empty').hidden = !cur || cur.n > 0; $('e-mud').textContent = view.mud ? `${Cap(num(view.mud))} ${view.mud === 1 ? 'egg is' : 'eggs are'} still asleep in the mud and may yet hatch.` : 'The mud is empty too.';
    const key = kc.map(k => k.id + ':' + k.name).join(); if (kc.some(k => !kindG.has(k.id + k.name))) { E.send({ op: 'kinds' }); }
    if (key !== nowKey) { nowKey = key; $('now').innerHTML = kc.map(k => `<li><button data-k="${k.id}"><canvas></canvas><span><b>${esc(k.name)}</b><small></small></span><i></i></button></li>`).join(''); for (const b of $('now').querySelectorAll('button')) b.onclick = () => E.send({ op: 'pickId', kind: +b.dataset.k }); port(); }
    [...$('now').querySelectorAll('button')].forEach((b, i) => { if (kc[i]) b.querySelector('i').textContent = kc[i].n; });
    const T = view.threads, tk = T.map(t => t.n + '.' + t.total).join() + '|' + view.eggs.length; if (tk !== thKey) { thKey = tk; $('threads').innerHTML = T.length ? '<h3>Families you marked</h3><ul class="kinds">' + T.slice(-6).reverse().map(t => `<li><button data-th="${t.id}" ${t.end ? 'disabled' : ''} style="grid-template-columns:14px minmax(0,1fr) auto;padding-left:14px"><span style="width:14px;height:30px;border-radius:7px;background:${THREADS[t.col]}"></span><span><b>${esc(t.name)}</b><small>${t.end ? `Died out after ${span(t.end - t.t)}. There were ${t.total}, at most ${t.peak} at once.` : `${t.total} so far, over ${span(cur.t - t.t)}`}</small></span><i>${t.end ? '' : t.n}</i></button></li>`).join('') + '</ul>' : ''; for (const b of $('threads').querySelectorAll('button')) b.onclick = () => E.send({ op: 'pickId', thread: +b.dataset.th }); }
    const ek = view.eggs.map(e => e.name + e.t).join(); if (ek !== eggKey) { eggKey = ek; $('eggs').innerHTML = view.eggs.length ? '<h3>Eggs you kept</h3><p class="sub">Three hatch each time you lay one back in the water.</p><ul class="kinds">' + view.eggs.map((e, i) => `<li><button data-e="${i}"><canvas></canvas><span><b>${esc(e.name)}</b><small>Kept at ${clock(e.t)}</small></span><b>Lay it</b></button></li>`).join('') + '</ul>' : ''; for (const b of $('eggs').querySelectorAll('button')) { Draw.portrait(b.querySelector('canvas'), view.eggs[+b.dataset.e].g); b.onclick = () => { E.send({ op: 'lay', i: +b.dataset.e }); say('Three have hatched near the surface.'); }; } }
  }
  function port() { for (const b of $('now').querySelectorAll('button')) { const k = kc.find(q => q.id === +b.dataset.k), G = k && kindG.get(k.id + k.name); if (G) { Draw.portrait(b.querySelector('canvas'), G.g, G.hue); b.querySelector('small').textContent = bodyWords(G.g); } } }
  setInterval(side, 700);

  // ---------- the family tree
  let rows = [], card = -1;
  function drawTree(m) {
    lastKinds = m; for (const k of m.kinds) if (k.g) kindG.set(k.id + k.name, k); if (tab === 'glass') { port(); return; } if (tab !== 'tree') return;
    const by = new Map(m.kinds.map(k => [k.id, k])), keep = new Set(), big = m.kinds.slice().sort((a, b) => b.peak - a.peak).slice(0, 26); for (let k of big.concat(m.kinds.filter(k => k.n > 0 && !k.end && kc.some(q => q.id === k.id)))) while (k && !keep.has(k.id)) { keep.add(k.id); k = by.get(k.parent); }
    const kids = new Map(); for (const id of keep) { const p = by.get(id).parent; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(id); } rows = []; const walk = id => { rows.push(by.get(id)); for (const c of (kids.get(id) || []).sort((a, b) => by.get(b).born - by.get(a).born)) walk(c); }; for (const r of kids.get(-1) || []) walk(r);
    const cvs = $('tree'), w = Math.max(340, $('body').clientWidth), RH = 40, h = rows.length * RH + 34, d = Math.min(2, devicePixelRatio || 1); cvs.style.width = w + 'px'; cvs.style.height = h + 'px'; cvs.width = w * d; cvs.height = h * d; const k = cvs.getContext('2d'); k.scale(d, d); const X = t => 14 + t / Math.max(1, m.t) * (w - 42), Y = i => i * RH + 27, idx = new Map(rows.map((r, i) => [r.id, i]));
    k.font = '14px "Bellota Text",sans-serif'; k.textBaseline = 'alphabetic'; const stepH = [300, 600, 1200, 1800, 3600, 7200, 14400, 28800].find(q => m.t / q < 6) || 86400; k.fillStyle = '#a9ccbd'; k.strokeStyle = '#ffffff22'; for (let t = stepH; t < m.t; t += stepH) { k.beginPath(); k.moveTo(X(t), 0); k.lineTo(X(t), h - 20); k.stroke(); const s = stepH < 3600 ? t / 60 + ' min' : t / 3600 + ' h'; k.fillText(s, Math.min(w - 40, X(t) - 14), h - 5); }
    k.lineWidth = 2; rows.forEach((r, i) => { const p = idx.get(r.parent); if (p == null) return; k.strokeStyle = Draw.col(r.hue, 60, 68, 0.75); const x = X(r.born); k.beginPath(); k.moveTo(x - 1, Y(p)); k.bezierCurveTo(x - 1, Y(p) + 20, x - 9, Y(i), x + 4, Y(i)); k.stroke(); });
    rows.forEach((r, i) => { const y = Y(i), H = r.hist, live = kc.some(q => q.id === r.id); if (r.id === card) { k.fillStyle = '#ffffff18'; k.fillRect(0, y - 24, w, RH); } k.fillStyle = Draw.col(r.hue, 74, 66); k.beginPath(); const up = []; let last = X(r.born); k.moveTo(last, y); for (let j = 0; j < H.length; j += 2) { const x = X(H[j]), v = Math.min(13, 0.8 + Math.sqrt(H[j + 1]) * 0.95); if (j && H[j] - H[j - 2] > Math.max(60, m.t / 60)) { k.lineTo(last, y - 0.5); k.lineTo(x, y - 0.5); up.push([last, y + 0.5], [x, y + 0.5]); } k.lineTo(x, y - v); up.push([x, y + v]); last = x; } for (let j = up.length - 1; j >= 0; j--) k.lineTo(up[j][0], up[j][1]); k.fill();
      if (!live) { k.strokeStyle = '#ffb9a8'; k.lineWidth = 2; k.beginPath(); k.moveTo(last + 5, y - 4); k.lineTo(last + 13, y + 4); k.moveTo(last + 13, y - 4); k.lineTo(last + 5, y + 4); k.stroke(); }
      const tw = k.measureText(r.name).width, tx = Math.min(w - tw - 12, X(r.born) + 6); k.lineWidth = 4; k.strokeStyle = '#1a4f46'; k.lineJoin = 'round'; k.strokeText(r.name, tx, y - 10 < 12 ? 12 : y - 10); k.fillStyle = live ? '#ffffff' : '#a9ccbd'; k.fillText(r.name, tx, y - 10 < 12 ? 12 : y - 10); });
  }
  $('tree').onclick = e => { const r = rows[Math.floor((e.offsetY - 5) / 40)]; if (!r) return; card = r.id; const live = kc.find(q => q.id === r.id), par = lastKinds.kinds.find(q => q.id === r.parent); $('k-card').innerHTML = `<ul class="kinds" style="margin-bottom:14px"><li><button><canvas></canvas><span><b>${esc(r.name)}</b><small>${esc(bodyWords(r.g))}. ${par ? 'Came from ' + esc(par.name) + ' at ' : 'Began at '}${clock(r.born)}. ${live ? live.n + ' alive now' : 'Died out'}, at most ${r.peak}.</small></span><b>${live ? 'See one' : ''}</b></button></li></ul>`; const b = $('k-card').querySelector('button'); Draw.portrait(b.querySelector('canvas'), r.g, r.hue); b.onclick = () => { if (live) E.send({ op: 'pickId', kind: r.id }); }; drawTree(lastKinds); };

  // ---------- diary
  const FIRST = { leaf: 'The first leaf. Something can live on light alone.', jaw: 'The first jaw.', shell: 'The first shell plate.', eye: 'The first eye.', bladder: 'The first bladder, to float by.' };
  function line(e) {
    const the = 'the ' + e.name;
    if (e.type === 'first') return FIRST[e.what]; if (e.type === 'kind') return e.from >= 0 && e.fromName && e.fromName !== e.name ? `${e.name} has split off from ${e.fromName}.` : `The jar begins with ${e.name}.`;
    if (e.type === 'gone') return e.peak >= 14 ? `The last ${e.name} is gone. There were once ${e.peak}, and they lasted ${span(e.t - e.born)}.` : null; if (e.type === 'big') return e.n > 8 ? `One of ${the}s has grown to ${num(e.n)} cells, the largest yet.` : null;
    if (e.type === 'sick') return `A sickness is going round, worst among ${the}s.`; if (e.type === 'woke') return `The ${e.name}s had died out, but an egg laid ${span(e.slept)} ago has hatched from the mud.`; if (e.type === 'thread') return `You tied a thread to ${e.name}.`; if (e.type === 'threadgone') { const t = view && view.threads.find(q => q.id === e.thread); return `The last of ${e.name}’s family has died.` + (t ? ` There were ${t.total} of them, over ${span(e.t - t.t)}.` : ''); }
    if (e.type === 'egg') return `You laid a kept egg back in the water: ${e.name}.`; if (e.type === 'reseed') return 'You put in three of the kind it all began with.'; if (e.type === 'empty') return 'Nothing is left alive in the jar.'; return null;
  }
  function addDiary(e, old) { const s = line(e); if (!s) return; diary.push([e.t, s]); if (diary.length > 300) diary.shift(); if (!old && (e.type === 'threadgone' || e.type === 'empty' || e.type === 'woke' || (speed < 60 && (e.type === 'first' || e.type === 'sick' || (e.type === 'gone' && e.peak >= 25))))) say(s); }
  function showDiary() { if (tab !== 'diary') return; const el = $('log'); el.innerHTML = diary.slice().reverse().map(d => `<li><time>${clock(d[0])}</time><span>${esc(d[1])}</span></li>`).join(''); }
  function show(t) { tab = t; for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-selected', b.dataset.t === t); for (const s of document.querySelectorAll('#body section')) s.classList.toggle('on', s.id === 's-' + t); const tall = t !== 'glass' || !!picked; if ($('m').classList.contains('tall') !== tall) { $('m').classList.toggle('tall', tall); size(); } showDiary(); side(); }
  for (const b of document.querySelectorAll('nav button')) b.onclick = () => { if (b.dataset.t === 'glass' && tab === 'glass' && picked) unpick(); show(b.dataset.t); $('body').scrollTop = 0; };

  // ---------- opening
  function unpack() { // the jar that comes with the page
    const el = document.getElementById('first-jar'); if (!el || !el.textContent.trim()) return null; const d = JSON.parse(el.textContent), un = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); }; const pool = d.pool.map(un); for (const n of d.tree) n.g = pool[n.g]; for (const c of d.C) c.g = Array.from(pool[c.g]); for (const k of d.kinds) if (k.g != null) k.g = Array.from(pool[k.g]); for (const e of d.S.mud) e.g = Array.from(pool[e.g]); return d;
  }
  function start(save, first) { stamp = Date.now(); isFirst = first; $('story').hidden = !first; zoomAt(0, 0, 1); kindG.clear(); nowKey = thKey = eggKey = ''; card = -1; $('k-card').replaceChildren(); E.send({ op: 'open', save, seed: (Math.random() * 1e9) | 0, stamp }); E.send({ op: 'speed', v: speed }); }
  let sure = null; const twice = (id, txt, f) => { const b = $(id), was = b.textContent; b.onclick = () => { if (sure === id) { sure = null; b.textContent = was; f(); show('glass'); } else { sure = id; b.textContent = txt; setTimeout(() => { if (sure === id) { sure = null; b.textContent = was; } }, 4000); } }; };
  twice('b-new', 'Tap again to empty this jar', () => start(null, false)); twice('b-first', 'Tap again to swap jars', () => start(unpack(), true));
  addEventListener('resize', size); new ResizeObserver(size).observe(stage);
  document.addEventListener('visibilitychange', () => { if (document.hidden) E.send({ op: 'save' }); }); addEventListener('pagehide', () => E.send({ op: 'save' }));
  size(); requestAnimationFrame(draw); requestAnimationFrame(dish);
  openDb().then(d => { db = d; return getSave(); }).then(s => { if (s && s.save) start(s.save, s.first); else { const f = unpack(); start(f, !!f); } });
  if (document.fonts) document.fonts.ready.then(() => { size(); });
  window.__jar = { E, get cur() { return cur; }, get view() { return view; }, get saved() { return savedAt; }, inv: () => matrix(), dpr: () => dpr };
}
