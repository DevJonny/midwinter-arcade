// How a creature looks: one membrane round all its cells, and an organ in each.
const Draw = (() => {
  const TAU = 6.2832, R = 5.4;
  const col = (h, s, l, a) => `hsla(${(h * 360) | 0},${s}%,${l}%,${a == null ? 1 : a})`;
  // organs in a unit circle, pointing along +x (away from the body's parent cell; for a head, forward)
  const ORG = [
    (g) => { g.fillStyle = '#ffffff30'; g.beginPath(); g.arc(-0.2, -0.25, 0.4, 0, TAU); g.fill(); },
    (g) => { g.fillStyle = '#2f7d32'; g.strokeStyle = '#173f22'; g.lineWidth = 0.14; for (const s of [1, -1]) { g.beginPath(); g.moveTo(-0.7, 0); g.bezierCurveTo(-0.3, s * 1.7, 1.0, s * 1.9, 1.7, s * 0.55); g.bezierCurveTo(1.0, s * 0.1, 0.2, 0, -0.7, 0); g.fill(); g.stroke(); } g.fillStyle = '#a6d84c'; for (const s of [1, -1]) { g.beginPath(); g.ellipse(0.45, s * 0.72, 0.72, 0.28, s * 0.28, 0, TAU); g.fill(); } },
    (g) => { g.strokeStyle = '#8c1f45'; g.lineWidth = 0.16; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * 0.7, Math.sin(a) * 0.7); g.lineTo(Math.cos(a + 0.25) * 1.22, Math.sin(a + 0.25) * 1.22); g.stroke(); } g.fillStyle = '#ff8fa3'; g.beginPath(); g.arc(0, 0, 0.78, 0, TAU); g.fill(); g.fillStyle = '#5a1030'; g.beginPath(); g.arc(0, 0, 0.42, 0, TAU); g.fill(); },
    (g) => { g.fillStyle = '#a3121f'; g.strokeStyle = '#3d0710'; g.lineWidth = 0.13; for (const s of [1, -1]) { g.beginPath(); g.moveTo(-0.4, s * 0.2); g.bezierCurveTo(0.1, s * 1.5, 1.3, s * 1.4, 1.75, s * 0.12); g.bezierCurveTo(1.1, s * 0.75, 0.6, s * 0.5, 0.3, s * 0.1); g.closePath(); g.fill(); g.stroke(); } },
    (g) => { g.fillStyle = '#f4ead2'; g.strokeStyle = '#7a6348'; g.lineWidth = 0.14; g.beginPath(); g.ellipse(0, 0, 1.0, 1.22, 0, 0, TAU); g.fill(); g.stroke(); g.lineWidth = 0.1; for (const q of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(q, -Math.sqrt(1 - q * q) * 1.1); g.quadraticCurveTo(q + 0.35, 0, q, Math.sqrt(1 - q * q) * 1.1); g.stroke(); } },
    (g) => { g.fillStyle = '#fff'; g.strokeStyle = '#2a1420'; g.lineWidth = 0.13; g.beginPath(); g.arc(0, 0, 0.98, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#1b0d16'; g.beginPath(); g.arc(0.3, 0, 0.52, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0.42, -0.2, 0.16, 0, TAU); g.fill(); },
    (g) => { g.fillStyle = '#f2fbff'; g.strokeStyle = '#4b7f8d'; g.lineWidth = 0.1; g.beginPath(); g.arc(0, 0, 1.12, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#a9dbe6'; g.beginPath(); g.arc(0.2, 0.25, 0.7, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-0.35, -0.45, 0.32, 0.18, -0.7, 0, TAU); g.fill(); }
  ];
  let sheet = null, SZ = 0; // the organs ready-drawn, for the crowd in the jar
  function sprites(px) { const z = Math.max(12, Math.ceil(px)); if (z === SZ) return; SZ = z; sheet = ORG.map(f => { const c = document.createElement('canvas'); c.width = c.height = z * 4; const g = c.getContext('2d'); g.translate(z * 2, z * 2); g.scale(z, z); f(g); return c; }); }

  // b: {k,r,p}; P: flat x,y in jar units; n cells grown
  function creature(g, b, P, o, n, hue, q) {
    q = q || {};
    const sick = q.sick, body = sick ? col(hue, 22, 58, 0.92) : col(hue, 74, 64, q.a || 0.9), edge = col(hue, 62, 24, 0.95);
    let rr = 0; for (let k = 0; k < n; k++) rr += b.r[k]; rr = rr / n * R;
    const limbs = () => { g.beginPath(); for (let k = 1; k < n; k++) { const p = b.p[k]; g.moveTo(P[o + p * 2], P[o + p * 2 + 1]); g.lineTo(P[o + k * 2], P[o + k * 2 + 1]); } };
    const beads = e => { g.beginPath(); for (let k = 0; k < n; k++) { const x = P[o + k * 2], y = P[o + k * 2 + 1], r = b.r[k] * R + e; g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); } g.fill(); };
    g.lineCap = 'round';
    g.strokeStyle = g.fillStyle = edge; if (n > 1) { limbs(); g.lineWidth = rr * 1.35 + 2.2; g.stroke(); } beads(1.1);
    g.strokeStyle = g.fillStyle = body; if (n > 1) { limbs(); g.lineWidth = rr * 1.35; g.stroke(); } beads(0);
    for (let k = n - 1; k >= 0; k--) {
      const x = P[o + k * 2], y = P[o + k * 2 + 1], p = b.p[k]; let dx, dy;
      if (k === 0) { if (n > 1) { dx = x - P[o + 2]; dy = y - P[o + 3]; } else { dx = 1; dy = 0; } } else { dx = x - P[o + p * 2]; dy = y - P[o + p * 2 + 1]; if (b.k[k] === 5) { dx = P[o] - P[o + 2]; dy = P[o + 1] - P[o + 3]; } }
      const l = Math.hypot(dx, dy) || 1, s = b.r[k] * R * 0.86; dx /= l; dy /= l;
      if (q.fine) { g.save(); g.transform(dx * s, dy * s, -dy * s, dx * s, x, y); ORG[b.k[k]](g); g.restore(); }
      else if (b.k[k]) { const m = q.m, f = s; g.setTransform((m.a * dx + m.c * dy) * f, (m.b * dx + m.d * dy) * f, (-m.a * dy + m.c * dx) * f, (-m.b * dy + m.d * dx) * f, m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f); g.drawImage(sheet[b.k[k]], -2, -2, 4, 4); }
      if (sick && k % 2 === 0) { if (!q.fine) g.setTransform(q.m); g.fillStyle = '#3b1038'; g.beginPath(); g.arc(x + s * 0.4, y - s * 0.3, 1.2, 0, TAU); g.arc(x - s * 0.5, y + s * 0.3, 0.9, 0, TAU); g.fill(); }
    }
    if (!q.fine) g.setTransform(q.m);
  }
  const body = g => { const b = Jar.build(g); return { k: b.map(c => c.kind), r: b.map(c => c.r), p: b.map(c => c.parent), raw: b }; };
  function rest(b) { // lay the body out at ease, head to the left
    const P = [0, 0], A = [Math.PI]; for (let k = 1; k < b.raw.length; k++) { const c = b.raw[k], p = c.parent, a = k === 1 ? 0 : p === 0 ? c.ang : A[p] + c.ang; A.push(a); P.push(P[p * 2] + Math.cos(a) * c.len, P[p * 2 + 1] + Math.sin(a) * c.len); } return P;
  }
  function fit(cv) { const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== (w * d | 0) || cv.height !== (h * d | 0)) { cv.width = w * d | 0; cv.height = h * d | 0; } return [w, h, d]; }
  function portrait(cv, genome, hue) {
    const b = body(genome), P = rest(b), n = b.k.length, [w, h, d] = fit(cv), g = cv.getContext('2d'); if (!w) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let k = 0; k < n; k++) { const r = b.r[k] * R * 1.9; x0 = Math.min(x0, P[k * 2] - r); x1 = Math.max(x1, P[k * 2] + r); y0 = Math.min(y0, P[k * 2 + 1] - r); y1 = Math.max(y1, P[k * 2 + 1] + r); }
    const s = Math.min((w - 8) / (x1 - x0), (h - 8) / (y1 - y0), 1.7); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(s * d, 0, 0, s * d, (w / 2 - (x0 + x1) / 2 * s) * d, (h / 2 - (y0 + y1) / 2 * s) * d);
    creature(g, b, P, 0, n, hue == null ? genome[Jar.HUE] : hue, { fine: 1 });
  }
  return { creature, sprites, body, portrait, fit, col, R };
})();
