// Everything drawn: the chart, the landmarks and the people.
const INK = '#1f2a44', RED = '#c8321f', PAPER = '#f3eee0';
const CELL = 102, OX = 123, OY = 132, VW = 960, VH = 850;
const cx = c => OX + (c.x + .5) * CELL, cy = c => OY + (c.y + .5) * CELL;
const el = (d, w = 2, fill = 'none', col = INK, more = '') => `<path d="${d}" fill="${fill}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;

const ICONS = {
  Chapel: el('M-26 26V2L-8-10 28-10 28 26Z', 2.2, PAPER) + el('M-8-10 10-10 28-10 32 3-3 3Z', 2, RED) + el('M-26 26V-14H-6V26Z', 2.2, PAPER) + el('M-29-14-16-34-3-14Z', 2.2, RED) + el('M-16-34V-46M-21-41H-11', 2.4) + el('M-20 26V15Q-16 8-12 15V26', 1.8, INK) + el('M4 12V19M13 12V19M22 12V19', 2.4),
  Mill: el('M-15 28-10-12H10L15 28Z', 2.2, PAPER) + el('M-12-12Q0-28 12-12Z', 2.2, RED) + el('M-4 28V17H5V28', 1.8, INK) + el('M0-14-28-38M0-14 25-41M0-14-25 12M0-14 28 9', 2.4) + el('M-28-38-19-42-6-24M25-41 30-32 11-17M28 9 20 14 6-3M-25 12-31 4-11-11', 1.5, PAPER) + el('M-2-14A2 2 0 1 0 2-14A2 2 0 1 0-2-14', 2, INK),
  Inn: el('M-28 27V-4H26V27Z', 2.2, PAPER) + el('M-34-3-22-25H20L32-3Z', 2.2, RED) + el('M8-25V-37H16V-25', 2.2, PAPER) + el('M12-42Q17-47 12-52', 1.6) + el('M-6 27V9H5V27', 1.8, INK) + el('M-21 5H-13V13H-21ZM12 5H20V13H12Z', 1.8) + el('M26 2H42M38 2V6M31 6H44V17H31Z', 1.8, PAPER) + el('M35 9V13H40V9Z', 1.4),
  Cove: el('M-36 22Q-38-14-16-24-2-32 6-22 28-26 34-2 36 12 34 22Z', 2.2, PAPER) + el('M-17 22Q-19-7 0-9 18-7 17 22Z', 2, INK) + el('M-24-12-28 0M-18-19-23-9M23-14 27-3M29-5 31 6', 1.5) + el('M-22 24Q-14 36 4 36 20 35 25 23L16 27H-12Z', 2, RED) + el('M1 27V7L14 21H3', 1.8, PAPER) + el('M-38 38Q-30 32-24 38M26 38Q33 32 39 38', 1.8),
  Stones: el('M-32 27-29-14-17-17-14 27Z', 2.2, PAPER) + el('M11 27 15-16 28-13 31 27Z', 2.2, PAPER) + el('M-35-15-32-27 31-26 34-14Z', 2.2, PAPER) + el('M-5 27-4 6 6 5 8 27Z', 2.2, PAPER) + el('M-20-8-19 20M-24 4-23 22M25-6 26 20M21 6 21 22M24-22 28-18M4 12V22', 1.4) + el('M-38 28Q-30 24-22 28M20 28Q30 24 38 28', 1.6),
  Tower: el('M-16 28-14-16H14L16 28Z', 2.2, PAPER) + el('M-19-16V-30H-11V-24H-4V-30H4V-24H11V-30H19V-16Z', 2.2, PAPER) + el('M0-27V-50', 2) + el('M0-50 19-44 0-37Z', 1.8, RED) + el('M-5 28V16Q0 9 5 16V28', 1.8, INK) + el('M0-8V0', 3) + el('M9-10 10 22M6-2 7 8M12 6 13 24', 1.3),
  Lighthouse: el('M-13 28-8-18H8L13 28Z', 2.2, PAPER) + el('M-9-6 9-6 10.500 6-10.500 6ZM-11.500 16 11.500 16 13 28-13 28Z', 1.8, RED) + el('M-11-18H11M-7-18V-31H7V-18', 2.2, PAPER) + el('M-9-31Q0-43 9-31Z', 2.2, RED) + el('M-14-28-32-34M-14-23-34-21M14-28 32-34M14-23 34-21', 1.8) + el('M-3-24H3', 4, INK, '#e2a72e') + el('M-26 29Q-18 24-12 29M12 29Q18 24 26 29', 1.8),
  Well: el('M-22 26V4H22V26Q0 34-22 26Z', 2.2, PAPER) + el('M-22 4Q0-6 22 4 0 13-22 4Z', 2, INK) + el('M-17 3V-22M17 3V-22', 2.6) + el('M-27-20 0-39 27-20Z', 2.2, RED) + el('M-17-10H17M0-10V-3', 1.8) + el('M-22 15Q0 23 22 15M-10 9V19M6 10V20M14 17V27M-4 20V29', 1.4),
};
const icon = l => ICONS[LANDMARKS[l]];

function coastPath(cells, r) {
  const has = new Set(cells.map(c => c.x + ',' + c.y)), at = (x, y) => has.has(x + ',' + y), next = {};
  for (const { x, y } of cells) {                // land on the right-hand side, clockwise
    if (!at(x, y - 1)) next[[x, y]] = [x + 1, y]; if (!at(x + 1, y)) next[[x + 1, y]] = [x + 1, y + 1];
    if (!at(x, y + 1)) next[[x + 1, y + 1]] = [x, y + 1]; if (!at(x - 1, y)) next[[x, y + 1]] = [x, y];
  }
  const loop = []; let p = Object.keys(next)[0].split(',').map(Number); const s = p + '';
  do { loop.push(p); p = next[p]; } while (p + '' !== s && loop.length < 200);
  const pts = [], n = loop.length;
  loop.forEach((a, i) => {
    const b = loop[(i + 1) % n], z = loop[(i + n - 1) % n], d = [b[0] - a[0], b[1] - a[1]], e = [a[0] - z[0], a[1] - z[1]];
    const X = OX + a[0] * CELL, Y = OY + a[1] * CELL, cross = e[0] * d[1] - e[1] * d[0], pull = cross > 0 ? 13 : cross < 0 ? 9 : 0;
    // convex corners tuck in, hollow ones fill out
    const inx = cross > 0 ? d[0] - e[0] : cross < 0 ? d[0] - e[0] : 0, iny = cross > 0 ? d[1] - e[1] : cross < 0 ? d[1] - e[1] : 0;
    pts.push([X + inx * pull * (cross > 0 ? 1 : -.4) + (r() - .5) * 9, Y + iny * pull * (cross > 0 ? 1 : -.4) + (r() - .5) * 9]);
    for (const f of [.27, .5, .74]) { const o = -3 + r() * 13; pts.push([X + d[0] * CELL * f + d[1] * o + (r() - .5) * 8, Y + d[1] * CELL * f - d[0] * o + (r() - .5) * 8]); }
  });
  const m = pts.length, q = i => pts[(i + m) % m], f = v => v.toFixed(1); let out = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < m; i++) { const [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; out += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (d[0] - b[0]) / 6)} ${f(c[1] - (d[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`; }
  return out + 'Z';
}
function glyphs(c, r) {
  const X = cx(c), Y = cy(c), j = n => (r() - .5) * n; let s = '';
  const at = (list, draw) => list.map(([x, y]) => draw(X + x + j(9), Y + y + j(7), .9 + r() * .25)).join('');
  const tuft = (x, y, k) => el(`M${x - 5 * k} ${y - 5 * k}L${x - 2 * k} ${y}M${x} ${y - 8 * k}V${y}M${x + 5 * k} ${y - 5 * k}L${x + 2 * k} ${y}`, 1.2);
  if (c.t === 1) s = at([[-33, -30], [0, -37], [32, -31], [-38, 4], [38, 2], [-31, 34], [31, 35]], (x, y, k) => el(`M${x} ${y + 3}V${y + 13 * k}`, 2) + el(`M${x - 11 * k} ${y + 4}Q${x - 16 * k} ${y - 5} ${x - 7 * k} ${y - 8 * k}Q${x - 4} ${y - 18 * k} ${x + 5 * k} ${y - 12 * k}Q${x + 14 * k} ${y - 9 * k} ${x + 11 * k} ${y}Q${x + 8 * k} ${y + 7} ${x} ${y + 4}Q${x - 6} ${y + 8} ${x - 11 * k} ${y + 4}Z`, 1.5, 'var(--tree)') + el(`M${x + 4 * k} ${y - 3}L${x + 9 * k} ${y - 6}M${x + 3 * k} ${y + 1}L${x + 9 * k} ${y - 2}`, 1.1));
  if (c.t === 2) s = at([[-24, -22], [22, -28], [-28, 24], [26, 22]], (x, y, k) => el(`M${x - 23 * k} ${y + 12}Q${x - 12 * k} ${y - 9} ${x - 2} ${y - 16 * k}Q${x + 9 * k} ${y - 10} ${x + 23 * k} ${y + 12}`, 1.8, 'var(--hill)') + el([4, 8, 12, 16].map((o, i) => `M${x + o * k} ${y - 11 + i * 4}L${x + (o + 1) * k} ${y + 4 + i * 2}`).join(''), 1.1));
  if (c.t === 3) s = at([[-26, -28], [20, -34], [-34, 4], [34, 0], [-14, 34], [28, 32]], (x, y, k) => tuft(x, y, k * 1.15) + el(`M${x - 13 * k} ${y + 3}H${x + 14 * k}M${x - 6 * k} ${y + 7}H${x + 7 * k}`, 1.2));
  if (c.t === 0) s = at([[-28, -26], [30, -8], [-10, 38]], (x, y, k) => tuft(x, y, k * .75));
  return s;
}
const TINT = ['#d7cf6e', '#6fa36c', '#d79a5b', '#7fb7ad'];
const rose = () => { let s = `<circle r="40" fill="none" stroke="${INK}" stroke-width="1.3"/><circle r="36" fill="none" stroke="${INK}" stroke-width=".7"/>`; for (const [a, L, w] of [[45, 34, 7], [135, 34, 7], [225, 34, 7], [315, 34, 7], [0, 52, 9], [90, 46, 9], [180, 46, 9], [270, 46, 9]]) s += `<g transform="rotate(${a})">${el(`M0 0-${w}-${w} 0-${L}Z`, 1.2, PAPER)}${el(`M0 0 ${w}-${w} 0-${L}Z`, 1.2, a ? INK : RED)}</g>`; return s + `<text y="-57" text-anchor="middle" class="sc" font-size="21">N</text>`; };
const serpent = () => el('M-52 14Q-40-22-24 6M-24 14Q-6-28 10 14M18 14Q27-12 36-20', 1.8, '#a9cbbd') + el('M36-20Q28-34 42-37 60-36 60-24 50-19 44-21 41-2 44 14L18 14Q26-12 36-20Z', 1.8, '#a9cbbd') + el('M60-24 52-27M48-31V-30M38-35 33-44 43-38', 1.8) + el('M-52 14Q-64 2-60-10-54-6-46-8', 1.8, '#a9cbbd') + el('M-66 18Q-58 13-52 18T-38 18-24 18-10 18 4 18 18 18 32 18 46 18 60 18', 1.6);
const ship = () => el('M-38 12H36L27 30H-28Z', 2, '#b9794a') + el('M-18 12V-40M12 12V-48', 2) + el('M-34-32Q-24-14-34 4L-3 4Q6-14-3-32ZM-2-38Q8-18-2 5H30Q38-18 29-38Z', 1.8, PAPER) + el('M12-48 28-52 13-57ZM36 12 54 0', 1.8, RED) + el('M-44 32Q-36 27-30 32T-14 32 2 32 18 32 34 32 48 32', 1.6);

function drawChart(p, name) {
  const r = rngFrom(p.seed + 5), coast = coastPath(p.cells, r);
  // find open water for the rose, the serpent and the ship
  const far = ([x, y]) => Math.min(...p.at.map(i => Math.hypot(cx(p.cells[i]) - x, cy(p.cells[i]) - y)));
  p.sealAt = [[842, 738], [842, 160], [118, 690]].sort((m, n) => Math.min(far(n), 150) - Math.min(far(m), 150))[0];   // keep a corner clear for the wax
  const spots = [{ x: p.sealAt[0], y: p.sealAt[1], r: 60 }], D = (x, y) => Math.min(x - 44, VW - 44 - x, y - 104, VH - 74 - y, ...p.cells.map(c => Math.hypot(Math.max(Math.abs(x - cx(c)) - CELL / 2, 0), Math.max(Math.abs(y - cy(c)) - CELL / 2, 0)) - 16), ...spots.map(s => Math.hypot(x - s.x, y - s.y) - s.r - 6));
  for (let k = 0; k < 3; k++) { let b = { r: 0 }; for (let x = 60; x < VW - 60; x += 12) for (let y = 120; y < VH - 80; y += 12) { const d = D(x, y); if (d > b.r) b = { x, y, r: Math.min(d, 78) }; } spots.push(b); }
  const put = (s, art, R, cls) => s.r < 26 ? '' : `<g class="${cls}" transform="translate(${s.x} ${s.y}) scale(${Math.min(1.25, s.r / R).toFixed(2)})"><g>${art}</g></g>`;
  const rings = [[92, .22], [70, .3], [50, .4], [32, .55], [16, .75]].map(([w, o], i) => `<path d="${coast}" stroke="${INK}" stroke-opacity="${o}" stroke-width="${w + 1.8}"/><path d="${coast}" stroke="${['#d6e6da', '#cbe0d5', '#bfdad0', '#b1d2ca', '#a2c9c3'][i]}" stroke-width="${w}"/>`).join('');
  const cells = p.cells.map((c, i) => [c, i]);
  const grid = cells.map(([c]) => `<path d="M${OX + c.x * CELL} ${OY + c.y * CELL}h${CELL}v${CELL}h-${CELL}z"/>`).join('');
  const has = new Set(p.cells.map(c => c.x + ',' + c.y)), mid = { x: 3, y: 2.5 };
  const tint = cells.map(([c]) => `<circle cx="${cx(c)}" cy="${cy(c)}" r="${CELL * .84}" fill="url(#t${c.t})" style="--d:${(Math.hypot(c.x - mid.x, c.y - mid.y) * .22).toFixed(2)}s"/>`).join('');
  // roads join each landmark to its nearest neighbour already on the network
  const L = p.at.map(i => p.cells[i]), inn = [0], roads = [];
  while (inn.length < L.length) { let b = null; for (const i of inn) L.forEach((q, j) => { if (inn.includes(j)) return; const d = Math.hypot(q.x - L[i].x, q.y - L[i].y); if (!b || d < b.d) b = { d, i, j }; }); inn.push(b.j); roads.push(b); }
  const road = roads.map(({ i, j }) => { const a = L[i], b = L[j], x1 = cx(a), y1 = cy(a) + 24, x2 = cx(b), y2 = cy(b) + 24, w = (r() - .5) * 50; return `M${x1} ${y1}Q${(x1 + x2) / 2 + (y2 - y1) / 100 * w} ${(y1 + y2) / 2 - (x2 - x1) / 100 * w} ${x2} ${y2}`; });
  return `<defs>
<clipPath id="land"><path d="${coast}"/></clipPath>
${TINT.map((t, i) => `<radialGradient id="t${i}"><stop offset=".35" stop-color="${t}"/><stop offset="1" stop-color="${t}" stop-opacity="0"/></radialGradient>`).join('')}
<pattern id="ha" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" fill="#2456a8" fill-opacity=".14"/><path d="M0 0V9" stroke="#2456a8" stroke-width="3"/></pattern>
<pattern id="hb" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="9" height="9" fill="${RED}" fill-opacity=".12"/><path d="M0 0V9" stroke="${RED}" stroke-width="3"/></pattern>
<mask id="rm" maskUnits="userSpaceOnUse" x="0" y="0" width="${VW}" height="${VH}">${road.map((d, i) => `<path class="roadm" pathLength="1" d="${d}" style="--d:${1.2 + i * .35}s"/>`).join('')}</mask></defs>
<rect width="${VW}" height="${VH}" fill="${PAPER}"/><rect x="34" y="34" width="${VW - 68}" height="${VH - 68}" fill="#dfebdf"/>
<clipPath id="frame"><rect x="34" y="34" width="${VW - 68}" height="${VH - 68}"/></clipPath>
<g clip-path="url(#frame)"><g fill="none" stroke-linejoin="round">${rings}</g>
<path d="${coast}" fill="#f7f3e6"/>
<g clip-path="url(#land)"><g class="tint">${tint}</g><g class="grid">${grid}</g></g>
<path class="coast" pathLength="1" d="${coast}"/><path class="coast thin" pathLength="1" transform="translate(1.500 2)" d="${coast}"/></g>
<g class="glyphs">${cells.map(([c, i]) => `<g style="--d:${(.5 + i * .035).toFixed(2)}s">${glyphs(c, r)}</g>`).join('')}</g>
<g mask="url(#rm)">${road.map(d => `<path class="road" d="${d}"/>`).join('')}</g>
${put(spots[1], rose(), 78, 'rose')}${put(spots[2], serpent(), 68, 'serpent')}${put(spots[3], ship(), 62, 'ship')}
<g fill="none" stroke="${INK}"><rect x="34" y="34" width="${VW - 68}" height="${VH - 68}" stroke-width="2.500"/><rect x="22" y="22" width="${VW - 44}" height="${VH - 44}" stroke-width="1"/><path d="M28 28H${VW - 28}V${VH - 28}H28Z" stroke-width="7" stroke-dasharray="46 46" stroke-opacity=".9"/></g>
<text x="60" y="86" class="sc" font-size="40">${name}</text>
<text x="${VW - 60}" y="78" text-anchor="end" class="it" font-size="21">coast by the Navy, the rest by hearsay</text>
<g transform="translate(60 ${VH - 58})"><path d="M0-6V6M102-6V6M204-6V6M0 0H204" stroke="${INK}" stroke-width="2"/><path d="M0 0H102" stroke="${INK}" stroke-width="7"/><text x="218" y="7" class="it" font-size="21">Each square is one league. Walkers don’t cut corners.</text></g>`;
}

// ---------- people ----------
const SKIN = ['#f0c9a4', '#d9a577', '#a8714a', '#f3d6bd', '#7d5138'];
const face = (k, chin = 0) => el(`M27 48Q26 26 50 25 74 26 73 48 73 66 62 ${76 + chin} 50 ${84 + chin} 38 ${76 + chin} 27 66 27 48Z`, 2, SKIN[k]) + el('M26 50Q19 47 21 56 23 62 28 60M74 50Q81 47 79 56 77 62 72 60', 1.8, SKIN[k]);
const eyes = (y = 50, brow = 0) => `<circle cx="40" cy="${y}" r="2.300" fill="${INK}"/><circle cx="60" cy="${y}" r="2.300" fill="${INK}"/>` + el(`M34 ${y - 8 + brow}Q40 ${y - 12} 45 ${y - 8 - brow}M55 ${y - 8 - brow}Q60 ${y - 12} 66 ${y - 8 + brow}`, 2);
const nose = d => el(d || 'M50 50Q46 60 49 62 52 63 54 61', 1.8), smile = (d = 'M42 70Q50 75 58 69') => el(d, 2);
const coat = (c, more = '') => el('M4 112Q8 88 36 82L50 94 64 82Q92 88 96 112Z', 2, c) + more;
const CAST = {
  bosun: ['Nat Pellow', 'bosun', '#2456a8', () => coat('#31568f', el('M36 82 50 104 64 82', 2, PAPER)) + face(1) + el('M28 58Q30 92 50 95 70 92 72 58 64 66 50 65 36 66 28 58Z', 2, '#5a3a28') + smile('M43 73Q50 76 57 73') + eyes() + nose('M50 48Q43 60 49 62 55 62 55 58') + el('M22 38Q24 12 52 12 78 14 78 38 50 30 22 38Z', 2, PAPER) + el('M21 38Q50 28 79 38L78 45Q50 35 22 45Z', 2, '#31568f')],
  widow: ['Widow Tregear', 'innkeeper’s aunt', '#5b3b6b', () => coat('#4b3a63', el('M30 84Q50 100 70 84L66 80 50 90 34 80Z', 1.8, PAPER)) + el('M18 52Q12 10 50 9 88 10 82 52 80 76 68 82 78 40 50 32 22 40 32 82 20 74 18 52Z', 2, PAPER) + face(3) + el('M29 42Q34 28 50 29 66 28 71 42 60 34 50 36 40 34 29 42Z', 1.6, '#c9c3ba') + eyes(52, 2) + nose() + smile('M43 72Q50 69 57 72') + el('M33 62Q36 65 34 68M67 62Q64 65 66 68', 1.2)],
  monk: ['Brother Aldous', 'almoner', '#7a5230', () => el('M10 112Q8 70 28 62L72 62Q92 70 90 112Z', 2, '#8a5d36') + face(3, 4) + el('M27 48Q24 30 34 24 36 34 34 40ZM73 48Q76 30 66 24 64 34 66 40Z', 1.8, '#8a4b25') + el('M40 28Q50 24 60 28', 1.2) + eyes(51) + nose('M50 50Q42 61 49 65 57 65 56 58') + smile('M38 71Q50 82 62 71') + el('M22 86Q50 106 78 86', 2) + el('M50 98V110M45 103H55', 2)],
  captain: ['Captain Voss', 'privateer', '#a12b2b', () => coat('#a12b2b', el('M36 82 44 112M64 82 56 112', 2) + el('M40 84 50 96 60 84 56 104H44Z', 1.8, PAPER)) + face(0) + eyes(50, -2) + nose('M50 46Q44 58 48 61 53 62 55 59') + el('M50 65Q42 62 30 70 40 73 50 68 60 73 70 70 58 62 50 65Z', 1.8, '#2a2320') + smile('M45 75H55') + el('M8 38Q26 8 50 14 74 8 92 38 70 26 50 34 30 26 8 38Z', 2, '#2b2b36') + el('M12 36Q30 24 50 31 70 24 88 36', 1.6, 'none', '#e2a72e')],
  pedlar: ['Marigold Finch', 'pedlar', '#c07a18', () => coat('#c98a2c', el('M30 86Q50 104 70 86', 5, 'none', '#7b2f4b')) + el('M26 40Q14 66 24 84 34 80 32 60ZM74 40Q86 66 76 84 66 80 68 60Z', 2, '#b2491f') + face(1) + eyes(51, -1) + nose() + smile('M40 68Q50 79 60 68') + el('M4 40Q50 22 96 40 80 48 50 42 20 48 4 40Z', 2, '#6b4a2f') + el('M28 35Q30 12 50 12 70 12 72 35 50 29 28 35Z', 2, '#6b4a2f') + el('M70 30Q84 14 92 4 94 20 74 34', 1.6, '#3f8d86')],
  shepherd: ['Old Hob', 'shepherd', '#58733f', () => coat('#6d7f4c') + face(2) + el('M26 54Q24 100 50 108 76 100 74 54 66 66 50 64 34 66 26 54Z', 2, '#ece6da') + el('M36 76Q38 90 42 96M50 78V100M62 76Q62 90 58 96', 1.3) + smile('M44 72Q50 75 56 72') + eyes(50, 2) + nose('M50 48Q42 60 49 63 57 62 55 57') + el('M12 42Q18 34 28 32 30 8 54 10 72 14 72 32 84 34 90 44 50 32 12 42Z', 2, '#8b8061')],
  doctor: ['Dr Quill', 'naturalist', '#2f7f79', () => coat('#2f7f79', el('M38 82 50 98 62 82 58 90 50 86 42 90Z', 1.8, PAPER)) + face(4) + el('M27 50Q14 44 20 30 24 10 50 12 76 10 80 30 86 44 73 50 72 34 50 32 28 34 27 50Z', 2, '#ece6da') + el('M15 44Q10 54 18 60 26 56 24 48ZM85 44Q90 54 82 60 74 56 76 48Z', 1.8, '#ece6da') + eyes(51) + el('M31 51A9 9 0 1 0 49 51A9 9 0 1 0 31 51M51 51A9 9 0 1 0 69 51A9 9 0 1 0 51 51M49 50H51', 1.8, 'none', '#e2a72e') + nose('M50 56Q47 63 50 64 53 64 54 62') + smile('M43 72H56')],
  fiddler: ['Isolde Crane', 'fiddler', '#7b2f4b', () => el('M20 44Q8 84 20 106H80Q92 84 80 44Z', 2, '#2a2320') + coat('#7b2f4b') + face(4) + eyes(50, -1) + nose() + smile('M42 69Q50 76 58 69 50 71 42 69Z') + el('M24 46Q22 14 50 13 78 14 76 46 66 28 50 29 34 28 24 46Z', 2, '#c8321f') + el('M34 22h1M46 18h1M58 19h1M67 26h1M28 33h1M52 25h1', 3.4, 'none', PAPER) + '<circle cx="22" cy="65" r="4" fill="none" stroke="#e2a72e" stroke-width="2.500"/><circle cx="78" cy="65" r="4" fill="none" stroke="#e2a72e" stroke-width="2.500"/>'],
  hand: ['Jem Stoat', 'cabin hand', '#31568f', () => coat(PAPER, el('M10 100H90M16 92H84M6 108H94', 3, 'none', '#31568f')) + face(0, -4) + el('M26 46Q28 30 36 34 42 28 50 34 60 27 66 34 73 32 74 46', 2, '#c96a2b') + eyes(52, -2) + nose('M48 57Q50 61 53 57') + smile('M40 67Q50 76 62 65') + el('M34 60h.5M39 62h.5M36 65h.5M62 60h.5M66 62h.5M63 65h.5', 2.4, 'none', '#b2653a') + el('M23 36Q26 10 52 11 78 13 77 36 50 24 23 36Z', 2, '#58606e')],
  contessa: ['Contessa Lisle', 'here for her health', '#3f8d86', () => el('M24 46Q10 4 50 3 90 4 76 46Z', 2, '#d9b45a') + el('M30 14Q50 24 70 14M26 26Q50 36 74 26', 1.6) + coat('#3f8d86', el('M34 84Q50 108 66 84', 2, SKIN[3])) + face(3) + eyes(51, 1) + el('M35 48 31 45M65 48 69 45', 1.8) + nose('M50 50Q48 60 51 61') + smile('M45 71Q50 68 55 71 50 76 45 71Z') + '<circle cx="62" cy="65" r="1.800" fill="#1f2a44"/>' + el('M35 86h1M41 92h1M50 95h1M58 92h1M64 86h1', 5, 'none', PAPER)],
  nicholas: ['Nicholas', 'carrier, long hours tonight', '#c8321f', () => coat('#c8321f', el('M34 84Q50 100 66 84', 8, 'none', '#fff')) + face(0) + el('M25 54Q18 102 50 108 82 102 75 54 66 68 50 64 34 68 25 54Z', 2, '#fff') + el('M50 66Q38 62 32 72 44 76 50 70 56 76 68 72 62 62 50 66Z', 1.8, '#fff') + smile('M45 78Q50 82 55 78') + eyes(50, -1) + nose('M50 49Q42 59 48 62 57 63 56 56') + el('M35 60h3M62 60h3', 4, 'none', '#e58a72') + el('M24 36Q30 8 62 10 86 16 90 44 80 40 76 34Z', 2, '#c8321f') + el('M20 38Q50 24 80 38 82 46 78 47 50 35 22 47 18 44 20 38Z', 2, '#fff') + '<circle cx="90" cy="47" r="6" fill="#fff" stroke="#1f2a44" stroke-width="2"/>'],
};
const portrait = k => `<svg viewBox="0 0 100 112" aria-hidden="true"><rect width="100" height="112" fill="#e4eadb"/>${CAST[k][3]()}</svg>`;
