'use strict';
// Turning tokens into words. Shared by the page and by the tests.
function speaker(S) {
  const { P, B, LN, O, TR, FM, EV } = S;
  const laneAt = (i, y) => { const l = LN[i]; let n = ''; for (const a of l.names) if (a[0] < y) n = a[1]; return n || (l.names[0] ? l.names[0][1] : 'the new lane'); };
  const full = (i, y) => { const p = P[i]; if (!p) return '?'; const s = S.surAt(p, y); return p.name + (s ? ' ' + s : p.by ? (/daughter$|son$/.test(p.by) ? ', ' : ' ') + p.by : ''); };
  const bname = (i, y) => { const b = B[i]; if (b.kind === 'house' || b.kind === 'museum' && b.lot >= 0) { if (b.name && y >= (b.kind === 'museum' ? b.musY : b.innY)) return b.name; return b.no + ' ' + laneAt(b.lane, y); } const T = S.T, old = b.kind === 'station' && T.rail && T.rail.end && y > T.rail.end || b.kind === 'factory' && T.fac && T.fac.end && y > T.fac.end || b.kind === 'mill' && b.shut && y > b.shut || b.kind === 'school' && T.schoolEnd && y > T.schoolEnd; if (old) return 'the old ' + b.kind; return { church: 'the church', bridge: 'the bridge', mill: 'the mill', school: 'the school', factory: 'the factory', station: 'the station', memorial: 'the war memorial', cross: 'the market cross', museum: 'the museum' }[b.kind]; };
  const fam = (i, y) => { const f = FM[i]; if (f.sur && f.surY <= y) return 'the ' + f.sur + (/(s|x|ch|sh)$/.test(f.sur) ? 'es' : /[^aeiou]y$/.test(f.sur) ? 's' : 's'); return P[f.head].name + (/s$/.test(P[f.head].name) ? '’' : '’s') + ' kin'; };
  const tree = (i, y) => { const t = TR[i]; const e = t.hang != null ? S.EV[t.hang] : null; if (/Hanging/.test(t.name)) return e && e.y <= y ? t.name : t.old ? strip(t.old, y) : 'the ' + t.sp; return t.name ? strip(t.name, y) : 'the old ' + t.sp; };
  const obj = (i, y) => 'the ' + O[i].short;
  const word = (k, i, y) => k === 'p' ? full(i, y) : k === 'P' ? P[i].name : k === 'b' ? bname(i, y) : k === 'l' ? laneAt(i, y) : k === 'o' ? obj(i, y) : k === 't' ? tree(i, y) : k === 'f' ? fam(i, y) : '?';
  // wrap(kind, id, words) lets the page make links; the default gives plain text
  function strip(text, y, wrap) { return text.replace(/\{([pPbloft])(\d+)\}/g, (m, k, i, at) => { let w = word(k, +i, y); if (at === 0 || /[.!?“] ?$/.test(text.slice(0, at)) ) w = w[0].toUpperCase() + w.slice(1); return wrap ? wrap(k, +i, w) : w; }); }
  return { strip, full, bname, laneAt, fam, tree, obj, ev: (e, wrap) => strip(e.text, e.y, wrap) };
}
if (typeof module !== 'undefined') module.exports = { speaker };
