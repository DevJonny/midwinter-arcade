// ---------- Drawing ----------
const HUES = ['#6aaeff', '#9593ff', '#c589f0', '#f283bd', '#ff8b80', '#ffab66', '#ffd86b', '#cdeea0']; // low to high
const TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const alpha = (h, a) => `rgba(${rgb(h)},${a})`;
const hash = n => { let t = Math.imul(n ^ n >>> 15, 2654435761); t ^= t >>> 13; t = Math.imul(t, 3266489917); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
const LEAF = '#3f8a63', LEAF_D = '#28614a', LEAF_L = '#73b983', INK = '#0b1f24';

const glows = new Map();
function glow(c, x, y, r, hue, a) {
  if (a <= 0) return;
  let s = glows.get(hue);
  if (!s) {
    s = document.createElement('canvas'); s.width = s.height = 128; const g = s.getContext('2d'), k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    k.addColorStop(0, alpha(hue, 1)); k.addColorStop(.25, alpha(hue, .5)); k.addColorStop(.6, alpha(hue, .12)); k.addColorStop(1, alpha(hue, 0));
    g.fillStyle = k; g.fillRect(0, 0, 128, 128); glows.set(hue, s);
  }
  const old = c.globalAlpha; c.globalAlpha = old * clamp(a); c.drawImage(s, x - r, y - r, r * 2, r * 2); c.globalAlpha = old;
}
function leaf(c, x, y, len, ang, wid, fill, edge) {
  c.save(); c.translate(x, y); c.rotate(ang);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * .45, -wid, len, 0); c.quadraticCurveTo(len * .45, wid, 0, 0); c.fillStyle = fill; c.fill();
  if (edge) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * .45, -wid, len, 0); c.quadraticCurveTo(len * .4, -wid * .2, 0, 0); c.fillStyle = edge; c.fill(); }
  c.restore();
}
const stroke = (c, col, w, path) => { c.beginPath(); path(); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); };
function bell(c, x, y, s, ang, hue, open) {
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(s, s);
  const w = .62 + open * .22;
  c.beginPath(); c.moveTo(-.18, 0); c.bezierCurveTo(-.6, .15, -.42, .7, -w, 1.15); c.quadraticCurveTo(-w * .5, 1.0, -.2, 1.22); c.quadraticCurveTo(0, 1.02, .2, 1.22); c.quadraticCurveTo(w * .5, 1.0, w, 1.15); c.bezierCurveTo(.42, .7, .6, .15, .18, 0); c.closePath();
  c.fillStyle = hue; c.fill();
  c.beginPath(); c.moveTo(.18, 0); c.bezierCurveTo(.6, .15, .42, .7, w, 1.15); c.quadraticCurveTo(w * .5, 1.0, .2, 1.22); c.quadraticCurveTo(.28, .5, .02, 0); c.fillStyle = mix(hue, '#2a1c55', .35); c.fill();
  c.beginPath(); c.moveTo(-.2, .12); c.bezierCurveTo(-.42, .3, -.3, .7, -.45, 1); c.strokeStyle = mix(hue, '#ffffff', .6); c.lineWidth = .09; c.stroke();
  c.beginPath(); c.arc(0, 1.2, .13 + open * .05, 0, TAU); c.fillStyle = '#fff3c4'; c.fill();
  c.restore();
}
function diagonal(c, side, col, w) { stroke(c, col, w, () => { c.moveTo(-.33, .2 * side + .03); c.lineTo(.33, -.2 * side + .03); }); }

// Draws one plant standing on (0,0) in units of a cell. st: ring 1..0 after a strike, sway, visits, flipped
function drawPlant(c, species, hue, st = {}) {
  const ring = st.ring || 0, sw = (st.sway || 0) + Math.sin(ring * 9) * ring * .16, open = ring;
  if (species !== STONE) { c.beginPath(); c.ellipse(.03, .04, .34, .13, 0, 0, TAU); c.fillStyle = 'rgba(4,18,20,.38)'; c.fill(); }
  if (ring > 0) glow(c, 0, -.4, .95 + ring * .3, hue, ring * .8);
  const light = mix(hue, '#ffffff', .3 + ring * .35), body = mix(hue, '#ffffff', ring * .35);
  if (species === BELL) {
    leaf(c, 0, 0, .36, -2.5, .09, LEAF_D); leaf(c, 0, 0, .38, -.55, .09, LEAF, LEAF_L);
    stroke(c, LEAF, .045, () => { c.moveTo(0, 0); c.bezierCurveTo(-.06, -.45, -.02 + sw, -.95, .27 + sw, -.86); });
    stroke(c, LEAF, .035, () => { c.moveTo(-.02, -.4); c.quadraticCurveTo(-.1 + sw, -.72, -.25 + sw, -.66); });
    bell(c, .27 + sw, -.86, .29, sw * 1.6 - .12, body, open); bell(c, -.25 + sw, -.66, .23, sw * 2 + .15, light, open); bell(c, .06 + sw * .7, -.72, .2, sw * 2, mix(hue, '#2a1c55', .15), open);
  } else if (species === FOX_A || species === FOX_B) {
    const s = species === FOX_A ? 1 : -1;
    diagonal(c, s, alpha('#0b1f24', .8), .15); diagonal(c, s, mix(hue, '#ffffff', .45), .075);
    leaf(c, 0, 0, .34, -2.7, .1, LEAF_D); leaf(c, 0, 0, .34, -.4, .1, LEAF, LEAF_L);
    const tx = s * .3 + sw, at = t => [tx * t * t * .9 + s * .03 * t, -1.02 * t];
    stroke(c, LEAF, .05, () => { c.moveTo(0, 0); for (let t = .1; t <= 1; t += .1) c.lineTo(...at(t)); });
    for (let i = 0; i < 6; i++) { const t = .95 - i * .125, [x, y] = at(t), z = .1 + i * .022; bell(c, x + (i % 2 ? .05 : -.05), y, z, (i % 2 ? -.75 : .75) + sw, i % 2 ? body : light, open); }
    const [x, y] = at(1.02); c.beginPath(); c.arc(x, y, .035, 0, TAU); c.fillStyle = LEAF_L; c.fill();
  } else if (species === SNAP_A || species === SNAP_B) {
    const s = (species === SNAP_A) !== !!st.flipped ? 1 : -1;
    stroke(c, alpha('#e9f7e4', .32), .035, () => { c.setLineDash([.03, .09]); c.moveTo(-.33, -.2 * s + .03); c.lineTo(.33, .2 * s + .03); }); c.setLineDash([]);
    diagonal(c, s, alpha('#0b1f24', .8), .15); diagonal(c, s, mix(hue, '#ffffff', .45), .075);
    const lean = s * .17 + sw;
    for (const [k, h, z] of [[-.8, .55, .13], [.85, .6, .13], [.1, .92, .17]]) {
      const x = k * .27 + lean * h, y = -h;
      stroke(c, k > .5 ? LEAF_D : LEAF, .04, () => { c.moveTo(0, 0); c.quadraticCurveTo(k * .12, -h * .5, x, y); });
      leaf(c, k * .1 + lean * h * .3, -h * .4, .17, k > 0 ? -.5 : -2.6, .05, LEAF_L);
      const j = open * .5; // two-lipped flower with a snapping mouth, facing the lean
      c.save(); c.translate(x, y); c.scale(s * z, z);
      c.beginPath(); c.ellipse(-.1, .75 + j * .4, .95, .62, .1, 0, TAU); c.fillStyle = mix(hue, '#2a1c55', .28); c.fill();
      c.beginPath(); c.arc(-.55, -.35 - j, .72, 0, TAU); c.arc(.45, -.4 - j, .78, 0, TAU); c.fillStyle = body; c.fill();
      c.beginPath(); c.ellipse(.35, .32, .7, .33 + j * .3, 0, 0, TAU); c.fillStyle = '#fff0b0'; c.fill();
      c.beginPath(); c.arc(.6, -.65 - j, .3, 0, TAU); c.fillStyle = light; c.fill(); c.restore();
    }
  } else if (species === MOON) {
    const n = st.visits || 0;
    leaf(c, 0, -.05, .42, -2.75, .17, LEAF_D); leaf(c, 0, -.05, .42, -.4, .17, LEAF, LEAF_L); leaf(c, 0, -.02, .3, .35, .1, LEAF_D);
    stroke(c, LEAF, .05, () => { c.moveTo(0, 0); c.quadraticCurveTo(-.1, -.35, sw, -.6); });
    const o = Math.max(clamp(ring * 1.6), n * .2 + .1), R = .15 + o * .27;
    c.save(); c.translate(sw, -.68); c.rotate(sw);
    if (o > .5) glow(c, 0, 0, .7, '#fff6d8', o * .5);
    for (let i = 0; i < 5; i++) { c.save(); c.rotate(i * TAU / 5 - TAU / 4); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(R * .4, -R * .75 * (.35 + o * .65), R * 1.1, -R * .55 * (.35 + o * .65), R, 0); c.bezierCurveTo(R * 1.1, R * .55 * (.35 + o * .65), R * .4, R * .75 * (.35 + o * .65), 0, 0); c.fillStyle = i % 2 ? mix(hue, '#ffffff', .62) : mix(hue, '#ffffff', .74); c.fill(); stroke(c, alpha(hue, .8), .018, () => { c.moveTo(.02, 0); c.lineTo(R * .8, 0); }); c.restore(); }
    c.beginPath(); c.arc(0, 0, .05 + o * .02, 0, TAU); c.fillStyle = hue; c.fill(); c.restore();
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc((i - 1) * .13, .13, .042, 0, TAU); c.fillStyle = i < n || ring > .3 ? '#fff6d8' : 'rgba(4,18,20,.75)'; c.fill(); c.strokeStyle = 'rgba(255,246,216,.65)'; c.lineWidth = .014; c.stroke(); }
  } else if (species === FERN) {
    for (const [a, l] of [[-2.75, .5], [-.4, .5], [-2.25, .72], [-.9, .72], [-1.57, .86]]) {
      const ang = a + sw * .8 + (a > -1.57 ? -ring * .1 : ring * .1), col = mix(mix('#4fa277', hue, .3), hue, ring * .7), ex = Math.cos(ang) * l, ey = Math.sin(ang) * l, bx = ex * .35, by = ey * .75;
      stroke(c, col, .032, () => { c.moveTo(0, 0); c.quadraticCurveTo(bx, by, ex, ey); });
      for (let i = 2; i < 9; i++) { const t = i / 9, x = 2 * (1 - t) * t * bx + t * t * ex, y = 2 * (1 - t) * t * by + t * t * ey, z = .15 * (1.12 - t); for (const s of [-1, 1]) leaf(c, x, y, z, ang + s * 1.05, z * .28, s > 0 ? mix(col, INK, .25) : col); }
      c.beginPath(); c.arc(ex, ey, .035 + ring * .03, 0, TAU); c.fillStyle = mix(hue, '#ffffff', .4); c.fill();
    }
  } else if (species === HONEY) {
    for (const s of [-1, 1]) stroke(c, mix(hue, '#ffffff', .45), .06, () => { c.moveTo(0, .03); c.lineTo(s * .3, .03); c.moveTo(s * .22, -.04); c.lineTo(s * .31, .03); c.lineTo(s * .22, .1); });
    leaf(c, 0, -.3, .24, -2.6, .08, LEAF_D); leaf(c, 0, -.3, .24, -.5, .08, LEAF_L);
    for (const s of [-1, 1]) {
      const x = s * .27 + sw, y = -.68;
      stroke(c, s < 0 ? LEAF_D : LEAF, .045, () => { c.moveTo(0, 0); c.bezierCurveTo(s * -.06, -.3, s * .02, -.5, x, y); });
      for (let i = 0; i < 5; i++) { // a fan of curled trumpets
        const a = -Math.PI / 2 + s * (.75 - i * .42) + sw, l = .3 + open * .06, ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l;
        stroke(c, i % 2 ? light : mix(hue, '#2a1c55', .12), .058, () => { c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + .4 * s) * l * .6, y + Math.sin(a + .4 * s) * l * .6, ex, ey); });
        c.beginPath(); c.arc(ex, ey, .045 + open * .02, 0, TAU); c.fillStyle = '#fff3c4'; c.fill();
      }
    }
  } else if (species === STONE) {
    c.beginPath(); c.ellipse(.04, .06, .4, .15, 0, 0, TAU); c.fillStyle = 'rgba(4,18,20,.45)'; c.fill();
    c.beginPath(); c.moveTo(-.36, .08); c.bezierCurveTo(-.42, -.25, -.22, -.5, .02, -.5); c.bezierCurveTo(.26, -.48, .4, -.2, .36, .08); c.quadraticCurveTo(0, .17, -.36, .08); c.fillStyle = '#6f8289'; c.fill();
    c.beginPath(); c.moveTo(.36, .08); c.bezierCurveTo(.4, -.2, .26, -.48, .02, -.5); c.bezierCurveTo(.16, -.3, .1, -.05, .02, .13); c.quadraticCurveTo(.2, .13, .36, .08); c.fillStyle = '#4c5f69'; c.fill();
    c.beginPath(); c.moveTo(-.33, -.18); c.bezierCurveTo(-.24, -.46, -.05, -.52, .1, -.48); c.bezierCurveTo(-.02, -.36, -.2, -.3, -.33, -.18); c.fillStyle = '#6aa77b'; c.fill();
  }
}
function drawMoth(c, x, y, s, t, dir) {
  glow(c, x, y, s * 2.4, '#fff1c9', .75);
  c.save(); c.translate(x, y); c.rotate([0, .35, 3.14, -.35][dir] * (dir === 2 ? 0 : 1)); c.scale(s, s);
  const f = .45 + .55 * Math.abs(Math.sin(t * 17));
  for (const k of [-1, 1]) {
    c.save(); c.scale(k * f, 1);
    c.beginPath(); c.moveTo(0, .05); c.bezierCurveTo(.35, .1, .62, .4, .38, .62); c.bezierCurveTo(.2, .72, .04, .4, 0, .15); c.fillStyle = '#d9c48f'; c.fill();
    c.beginPath(); c.moveTo(0, -.12); c.bezierCurveTo(.3, -.75, .95, -.72, .95, -.42); c.bezierCurveTo(.95, -.05, .45, .22, 0, .12); c.fillStyle = '#fff4d6'; c.fill();
    c.beginPath(); c.arc(.6, -.36, .11, 0, TAU); c.fillStyle = '#b98f5b'; c.fill(); c.restore();
  }
  c.beginPath(); c.ellipse(0, .08, .1, .34, 0, 0, TAU); c.fillStyle = '#8f744c'; c.fill();
  stroke(c, '#fff4d6', .04, () => { c.moveTo(-.03, -.22); c.quadraticCurveTo(-.1, -.5, -.28, -.56); c.moveTo(.03, -.22); c.quadraticCurveTo(.1, -.5, .28, -.56); });
  c.restore();
}
