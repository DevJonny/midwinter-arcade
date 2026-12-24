// The company. Eight sitters, drawn from the shoulders up with (0,0) at the edge of the table.
const SITTERS = [
  { name: 'the colonel', skin: '#e8b48e', coat: '#8f2b2b', hair: '#d9d3c6', draw: `
    <path d="M-46-168q46-26 92 0l-4 14q-42-16-84 0z" fill="var(--hair)"/><path d="M-34-112q16-16 34-4 18-12 34 4 10 2 16-6-6 22-28 20-14 0-22-9-8 9-22 9-22 2-28-20 6 8 16 6z" fill="var(--hair)"/>
    <circle cx="17" cy="-140" r="13" fill="none" stroke="#e7c45c" stroke-width="3"/><path d="M29-134q8 30 2 58" stroke="#e7c45c" stroke-width="2" fill="none"/><path d="M-58-40h30M28-40h30" stroke="#e7c45c" stroke-width="7"/>` },
  { name: 'the widow', skin: '#f1cdb4', coat: '#2b2233', hair: '#4a3040', draw: `
    <path d="M-42-120q-14-66 42-70 56 4 42 70-4-34-20-44-22 12-44 0-16 10-20 44z" fill="var(--hair)"/><circle cx="0" cy="-200" r="22" fill="var(--hair)"/><path d="M-20-190q20 12 40 0" stroke="#e7c45c" stroke-width="4" fill="none"/>
    <circle cx="-41" cy="-112" r="5" fill="#e7c45c"/><circle cx="41" cy="-112" r="5" fill="#e7c45c"/><ellipse cx="0" cy="-58" rx="9" ry="12" fill="#efe4cc" stroke="#e7c45c" stroke-width="3"/>` },
  { name: 'the undertaker', skin: '#d8c3a8', coat: '#38424a', hair: '#23201f', draw: `
    <path d="M-40-128q-6-34 4-44h72q10 10 4 44l-7-22h-66z" fill="var(--hair)"/><path d="M-40-172l5-74h70l5 74z" fill="#1d1a20"/><path d="M-39-184l1-14h76l1 14z" fill="#7c1626"/><path d="M-62-166q62-18 124 0-8 9-62 8-54 1-62-8z" fill="#1d1a20"/>
    <path d="M-10-76l10 8 10-8v18l-10-6-10 6z" fill="#7c1626"/>` },
  { name: 'the medium', skin: '#8a5636', coat: '#1f6a68', hair: '#241418', draw: `
    <path d="M-44-104q-16-74 44-78 60 4 44 78 14 30 4 52-10-6-12-40l-8-56q-28-6-56 0l-8 56q-2 34-12 40-10-22 4-52z" fill="var(--hair)"/><path d="M-43-152q43-46 86 0l-2 16q-41-26-82 0z" fill="#d8973c"/><circle cx="0" cy="-166" r="9" fill="#b9f5dc"/>
    <circle cx="-42" cy="-102" r="8" fill="none" stroke="#e7c45c" stroke-width="3"/><circle cx="42" cy="-102" r="8" fill="none" stroke="#e7c45c" stroke-width="3"/>` },
  { name: 'the schoolboy', skin: '#f4c9a4', coat: '#3d5a86', hair: '#c4622d', draw: `
    <path d="M-42-128q-8-50 42-54 50 4 42 54l-10-18q-20-2-32-14-14 14-34 16z" fill="var(--hair)"/><path d="M-43-158q4-36 43-36t43 36q-40-14-86 0z" fill="#3d5a86"/><path d="M-43-158q46-16 98 6-30-4-52-2-26 0-46-4z" fill="#2a4266"/>
    <g fill="#c4622d" opacity=".6"><circle cx="-22" cy="-120" r="2"/><circle cx="-28" cy="-114" r="2"/><circle cx="22" cy="-120" r="2"/><circle cx="28" cy="-114" r="2"/></g><path d="M-26-74l26 14 26-14v12l-26 14-26-14z" fill="#efe4cc"/>` },
  { name: 'the great-aunt', skin: '#e9c3ad', coat: '#a0556e', hair: '#e9e3da', draw: `
    <path d="M-44-108q-22-14-10-32-10-22 12-32 8-20 42-20t42 20q22 10 12 32 12 18-10 32-2-40-20-46-24 8-48 0-18 6-20 46z" fill="var(--hair)"/>
    <circle cx="-16" cy="-138" r="14" fill="none" stroke="#38424a" stroke-width="3"/><circle cx="16" cy="-138" r="14" fill="none" stroke="#38424a" stroke-width="3"/><path d="M-2-138h4" stroke="#38424a" stroke-width="3"/><g fill="#fff7e4"><circle cx="-22" cy="-66" r="6"/><circle cx="-8" cy="-60" r="6"/><circle cx="8" cy="-60" r="6"/><circle cx="22" cy="-66" r="6"/></g>` },
  { name: 'the sea captain', skin: '#6d4229', coat: '#22344f', hair: '#efeae0', draw: `
    <path d="M-42-132q-4 66 42 72 46-6 42-72l-9 16q-12-6-33-6t-33 6z" fill="var(--hair)"/><path d="M-13-108q13 9 26 0" stroke="#5a2a20" stroke-width="4" fill="none"/><path d="M-46-158q2-32 46-34 44 2 46 34z" fill="#f3ead6"/><path d="M-46-162h92l4 14q-50-10-100 0z" fill="#22344f"/><circle cx="0" cy="-172" r="7" fill="#e7c45c"/>
    <g fill="#e7c45c"><circle cx="-16" cy="-34" r="4"/><circle cx="16" cy="-34" r="4"/><circle cx="-16" cy="-14" r="4"/><circle cx="16" cy="-14" r="4"/></g>` },
  { name: 'the bride', skin: '#f3d3c0', coat: '#efe4cc', hair: '#8a5a2c', draw: `
    <path d="M-52-70q-26-116 52-124 78 8 52 124-8-20-12-62-2-26-40-34-38 8-40 34-4 42-12 62z" fill="#f7f0e2" opacity=".85"/><path d="M-41-124q-6-46 41-50 47 4 41 50-8-22-22-28-22 10-40 2-14 6-20 26z" fill="var(--hair)"/>
    <g fill="#c33a4a"><circle cx="-24" cy="-174" r="8"/><circle cx="0" cy="-182" r="9"/><circle cx="24" cy="-174" r="8"/></g>` },
];
const sitter = (k, i) => { const s = SITTERS[k]; return `<g class="who w${i}" style="--skin:${s.skin};--coat:${s.coat};--hair:${s.hair};--lag:${-i * 1.3}s">
  <path class="muslin" d="M-96 10q-34-150 6-226 40-72 92-72 70 4 92 84 28 96 2 214z"/>
  <path d="M-80 12q-2-78 46-88h68q48 10 46 88z" fill="var(--coat)"/><path d="M14-76h20q48 10 46 88h-46q12-52-20-88z" fill="#120609" opacity=".25"/>
  <path d="M-15-98h30v22q-15 16-30 0z" fill="var(--skin)"/><path d="M-15-92q15 12 30 0v8q-15 10-30 2z" fill="#120609" opacity=".25"/>
  <ellipse cx="-40" cy="-130" rx="7" ry="10" fill="var(--skin)"/><ellipse cx="40" cy="-130" rx="7" ry="10" fill="var(--skin)"/>
  <path d="M-40-140q0-42 40-42t40 42q0 54-40 60-40-6-40-60z" fill="var(--skin)"/><path d="M12-180q28 6 28 40 0 54-40 60 26-24 24-60 0-26-12-40z" fill="#120609" opacity=".13"/>
  <g class="eyes"><ellipse cx="-16" cy="-138" rx="8" ry="9" fill="#fff"/><ellipse cx="16" cy="-138" rx="8" ry="9" fill="#fff"/><g class="pup"><circle cx="-15" cy="-137" r="4"/><circle cx="17" cy="-137" r="4"/></g></g>
  <path d="M-26-153q9-7 18-2M8-155q9-5 18 2" stroke="#120609" stroke-width="3.5" fill="none" stroke-linecap="round" opacity=".7"/><path d="M0-134l-5 14h8" stroke="#120609" stroke-width="2.5" fill="none" opacity=".4"/>
  <ellipse class="mouth" cx="0" cy="-104" rx="8" ry="3" fill="#5a2a20"/>${s.draw}</g>`; };
const spot = (i, n) => { const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1, half = Math.min(560, 118 * (n - 1) * (n < 5 ? 0.95 : 0.8)); return { x: 700 + u * half, y: 318 + u * u * 34 * (half / 560), s: n > 6 ? 0.92 : 1.06 }; };
function sceneSVG(people, laptop) {
  const n = people.length;
  return `<svg viewBox="0 0 1400 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
  <radialGradient id="glow"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
  <radialGradient id="cloth" cx=".5" cy=".1" r=".8"><stop offset="0" stop-color="#2b7470"/><stop offset="1" stop-color="#0f3236"/></radialGradient>
  <linearGradient id="mus" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9fff0" stop-opacity=".9"/><stop offset="1" stop-color="#7fdcc0" stop-opacity=".15"/></linearGradient></defs>
  <ellipse class="glow" cx="700" cy="270" rx="680" ry="290" fill="url(#glow)"/>
  ${laptop ? `<g class="rise"><path d="M640 372q-46-90 6-150-70-80 10-160 60-50 104 6 60 78-6 150 52 66 10 154z" fill="url(#mus)"/><g fill="#0f3236"><ellipse cx="686" cy="104" rx="9" ry="14"/><ellipse cx="726" cy="104" rx="9" ry="14"/><ellipse cx="706" cy="142" rx="11" ry="17"/></g><path d="M646 214q-60-6-78-52 34 20 84 8zM768 208q58-10 70-60-30 24-76 18z" fill="#b9f5dc" opacity=".75"/></g>` : ''}
  <g class="ppl">${people.map((p, i) => { const q = spot(i, n); return laptop && Math.abs(q.x - 700) < 60 ? '' : `<g transform="translate(${q.x} ${q.y}) scale(${q.s})">${sitter(p.k, i)}</g>`; }).join('')}</g>
  <path d="M-40 520V372q160-62 740-62t740 62v148z" fill="url(#cloth)"/><path d="M-40 372q160-62 740-62t740 62" fill="none" stroke="#e7c45c" stroke-width="4" opacity=".7"/>
  <path d="M-40 384q160-62 740-62t740 62" fill="none" stroke="#e7c45c" stroke-width="9" stroke-dasharray="2 12" opacity=".6"/>
  ${people.map((p, i) => { if (!p.n) return ''; const q = spot(i, n), y = 352 + (q.y - 318) * .6, w = n > 6 ? 128 : 144; return `<g class="card c${i}" transform="translate(${q.x} ${y})"><path d="M${-w / 2} 0h${w}l5 36h${-w - 10}z" fill="#f3ead6"/><path d="M${-w / 2 - 5} 36h${w + 10}v5h${-w - 10}z" fill="#b9ab8d"/><text y="26" text-anchor="middle" font-size="${Math.min(24, (w - 10) / Math.max(4, p.n.length) * 1.75)}">${esc(p.n)}</text></g>`; }).join('')}
  ${laptop ? `<path d="M604 330h192l16 102H588z" fill="#c9c4bb"/><path d="M604 330h192l3 14H601z" fill="#efeae0"/><path d="M572 432h256l10 12H562z" fill="#8f8a83"/><path d="M660 388q40-36 80 0-40 36-80 0z" fill="none" stroke="#7c1626" stroke-width="5"/><circle cx="700" cy="388" r="11" fill="#7c1626"/>` : ''}
  <g transform="translate(${laptop ? 900 : n % 2 ? (spot((n - 1) / 2, n).x + spot((n + 1) / 2, n).x) / 2 : 700} ${laptop ? 408 : 416})"><ellipse cx="0" cy="34" rx="48" ry="10" fill="#0b2428"/><path d="M-32 26h64l-8 10h-48z" fill="#e7c45c"/><path d="M-12-34q12-6 24 0v62h-24z" fill="#f7f0e2"/><path d="M4-36q8 0 8 4v60H4z" fill="#d8c9a8"/><path d="M-12-26q-6 14 0 26z" fill="#f7f0e2"/>
  <g class="flame"><path d="M0-94q22 34 10 52-10 12-20 0-10-18 10-52z" fill="#ffb347"/><path d="M0-72q11 18 5 30-5 6-10 0-5-12 5-30z" fill="#fff3c4"/></g></g></svg>`;
}
const portrait = k => `<svg viewBox="-90 -262 180 262" aria-hidden="true">${sitter(k, 0)}</svg>`;
