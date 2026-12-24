// The page: editor, loom, sample book, sharing and saving.
{
  const PAGE = location.protocol === 'file:' ? 'https://devjonny.github.io/midwinter-arcade/thrum/' : location.origin + location.pathname;   // used in links
  const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), REPO = 'thrum';
  const canvas = $('cloth'), code = $('code'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let loom = null, broken = ''; try { loom = Cloth.create(canvas); } catch (e) { broken = e.message; }
  let store = {}; try { store = JSON.parse(localStorage.getItem(REPO)) || {}; } catch { }
  const remember = () => { try { localStorage.setItem(REPO, JSON.stringify(store)); } catch { } };
  let toastT; const toast = s => { $('toast').textContent = s; clearTimeout(toastT); toastT = setTimeout(() => $('toast').textContent = '', 3200); };

  /* ---------- state ---------- */
  let cloth = null, sample = null, view = { x: 0, y: 0, px: 7 }, drape = 0, drapeTo = 0, draft = store.draft !== false;
  let W = 0, H = 0, dpr = 1, dirty = true, passes = 0, quality = 4, slow = 0, last = 0, light = [.3, .85], lightTo = [.3, .85];
  const kept = Array.isArray(store.kept) ? store.kept.filter(k => k && typeof k.code === 'string').slice(0, 60) : [];
  const per = () => 2 / view.px;       // units in one CSS pixel
  const touch = () => { dirty = true; };

  /* ---------- the weight of the cloth: a small damped sheet the pointer can tug ---------- */
  const GW = 44, GH = 30, hgt = new Float32Array(GW * GH), vel = new Float32Array(GW * GH), field = new Float32Array(GW * GH * 4); let lively = false;
  function tug(u, v, amount, size = 3.2) { if (still) return; const cx = u * GW, cy = v * GH; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const d = ((x - cx) ** 2 + (y - cy) ** 2) / (size * size); if (d < 6) vel[y * GW + x] += amount * Math.exp(-d); } lively = true; }
  function settle() {
    let e = 0; for (let k = 0; k < 2; k++) {
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x, h = hgt[i], a = x ? hgt[i - 1] : 0, b = x < GW - 1 ? hgt[i + 1] : 0, c = y ? hgt[i - GW] : 0, d = y < GH - 1 ? hgt[i + GW] : 0; vel[i] = (vel[i] + (a + b + c + d - 4 * h) * .16 - h * .006) * .955; }
      for (let i = 0; i < hgt.length; i++) { hgt[i] += vel[i]; e = Math.max(e, Math.abs(hgt[i]), Math.abs(vel[i]) * 4); }
    }
    if (e < .004) { hgt.fill(0); vel.fill(0); lively = false; }
    const s = W / GW * per();
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) { const i = y * GW + x, gx = (hgt[Math.min(i + 1, y * GW + GW - 1)] - hgt[Math.max(i - 1, y * GW)]) * .5, gy = (hgt[Math.min(y + 1, GH - 1) * GW + x] - hgt[Math.max(y - 1, 0) * GW + x]) * .5; field[i * 4] = clamp(gx, -1, 1); field[i * 4 + 1] = clamp(gy, -1, 1); field[i * 4 + 2] = clamp(-gx, -1, 1) * s * .55; field[i * 4 + 3] = clamp(-gy, -1, 1) * s * .55; }
    loom.wave(field, GW, GH); touch();
  }

  /* ---------- weaving, pick by pick ---------- */
  let job = null;                      // {cur, t, paused, n}
  const pickAt = Y => { const st = loom.state, L = st.wy[st.wy.length - 1], b = Math.floor(Y / L), u = Y - b * L; let lo = 0, hi = st.wy.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (st.wy[m] <= u) lo = m; else hi = m; } return b * (st.wy.length - 1) + lo; };
  const startOf = (at, i) => { const n = at.length - 1, b = Math.floor(i / n); return b * at[n] + at[i - b * n]; };
  const pickY = j => { const st = loom.state; return H / 2 - (startOf(st.wy, j) - view.y) / per(); };
  const dur = n => Math.max(5, 520 * Math.pow(.87, n));
  function begin(paused) { if (!loom) return; if (drapeTo) setDrape(0, true); job = { cur: pickAt(view.y - H / 2 * per()) + Math.min(6, Math.floor(H / view.px * .12)), t: 0, n: 0, paused }; buttons(); touch(); }
  function finish() { job = null; $('reed').style.display = $('shuttle').style.display = 'none'; buttons(); touch(); }
  function buttons() { $('weave').textContent = !job ? 'Weave it' : job.paused ? 'Carry on' : 'Pause'; $('pick').hidden = !!job && !job.paused; }
  function step(dt) {
    if (!job) return; if (job.paused && !job.one) return;
    job.t += dt; let d = job.one ? 620 : dur(job.n);
    while (job && job.t >= d) { job.t -= d; job.cur++; job.n++; if (job.one) { job.one = false; job.t = 0; job.n = 0; break; } d = dur(job.n); if (pickY(job.cur) < -4) { finish(); return; } }
    touch();
  }
  function weaveState() {
    if (!job) return null; const d = job.one ? 620 : dur(job.n), f = job.paused && !job.one ? 0 : clamp(job.t / d, 0, 1), dir = job.cur & 1 ? -1 : 1;
    const go = clamp((f - .12) / .58, 0, 1), e = go * go * (3 - 2 * go), half = W / 2 * per() + 150 * per(), x = view.x + dir * (-half + 2 * half * e), y = pickY(job.cur), quick = d < 60, beat = clamp((f - .72) / .2, 0, 1), up = quick ? 26 : 74 * (1 - Math.sin(beat * Math.PI * .5)) + 8;
    const R = $('reed'), S = $('shuttle'); R.style.display = 'block'; R.style.transform = `translateY(${y - 60 - up}px)`;
    const show = !quick && f > .08 && f < .74; S.style.display = show ? 'block' : 'none';
    if (show) { S.style.transform = `translate(${(x - view.x) / per() + W / 2 + dir * 60}px,${y - 14}px)`; const t = cloth.weft[((job.cur % cloth.weft.length) + cloth.weft.length) % cloth.weft.length]; $('bobbin').setAttribute('fill', Thrum.rgbHex(t.c)); }
    return { cur: job.cur, shed: quick ? .6 : Math.sin(clamp(f / .15, 0, 1) * Math.PI / 2) * .85, trail: x, dir };
  }

  /* ---------- drawing ---------- */
  function resize() {
    const box = $('stage').getBoundingClientRect(); if (!box.width) return;
    dpr = Math.min(devicePixelRatio || 1, slow > 1 ? 1 : 2);
    const on = draft && !drapeTo && cloth, S = on ? cloth.tie.S : 0, T = on ? cloth.tie.T : 0, u = n => n ? clamp(Math.floor(84 / n), 1, 11) : 0, small = box.width < 500 ? .7 : 1;
    const th = on ? Math.round(Math.max(u(S) * S * small, 20)) + 8 : 0, tw = on ? Math.round(Math.max(u(T) * T * small, 20)) + 8 : 0;
    const set = (c, w, h) => { const a = Math.round(w * dpr), b = Math.round(h * dpr); if (c.width !== a || c.height !== b) { c.width = a; c.height = b; } c.style.width = w + 'px'; c.style.height = h + 'px'; c.hidden = !w || !h; c.style.display = w && h ? 'block' : 'none'; };
    $('stage').style.gridTemplate = `${th}px minmax(0,1fr)/minmax(0,1fr) ${tw}px`;
    W = Math.max(1, Math.round(box.width - tw)); H = Math.max(1, Math.round(box.height - th));
    set($('top'), th ? W : 0, th); set($('tie'), tw, th); set($('side'), tw, tw ? H : 0); const a = Math.round(W * dpr), b = Math.round(H * dpr); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } touch();
  }
  let skin = {}; const reskin = () => { const s = getComputedStyle(document.documentElement), probe = document.createElement('i'); document.body.append(probe); for (const k of ['ink', 'grid', 'red', 'bg', 'line']) { probe.style.color = `var(--${k})`; skin[k] = getComputedStyle(probe).color; } probe.remove(); touch(); };
  function drawDraft(now) {
    if (!draft || drapeTo || !cloth || $('top').hidden) return; const st = loom.state, { S, T, m } = cloth.tie, p = per();
    const lit = job ? cloth.treadling[((job.cur % cloth.treadling.length) + cloth.treadling.length) % cloth.treadling.length] : -1;
    const area = (c, w, h) => { const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h); return g; };
    const th = parseFloat($('top').style.height), tw = parseFloat($('side').style.width), ch = (th - 8) / S, cw = (tw - 8) / T, band = 5;
    // threading: shaft 1 nearest the cloth
    let g = area($('top'), W, th); g.fillStyle = skin.grid; if (ch > 3) for (let s = 0; s <= S; s++) g.fillRect(0, th - 8 - s * ch, W, 1);
    let X = view.x - W / 2 * p, i = (() => { const n = st.wx.length - 1, L = st.wx[n], b = Math.floor(X / L), u = X - b * L; let k = 0; while (k < n - 1 && st.wx[k + 1] <= u) k++; return b * n + k; })();
    for (let guard = 0; guard < 6000; guard++, i++) {
      const a = (startOf(st.wx, i) - X) / p, b = (startOf(st.wx, i + 1) - X) / p; if (a > W) break; const N = cloth.threading.length, s = cloth.threading[((i % N) + N) % N], w = b - a;
      const up = lit >= 0 && m[lit * S + s]; if (w > 4) { g.fillStyle = skin.grid; g.fillRect(a, 0, 1, th - 8); }
      g.fillStyle = up ? skin.red : skin.ink; g.fillRect(a + (w > 4 ? 1 : 0), th - 8 - (s + 1) * ch + (ch > 3 ? 1 : 0), Math.max(w - (w > 4 ? 1 : 0), .6), Math.max(ch - (ch > 3 ? 1 : 0), 1));
      const c = cloth.warp[((i % cloth.warp.length) + cloth.warp.length) % cloth.warp.length].c; g.fillStyle = `rgb(${c})`; g.fillRect(a, th - band, w + .5, band);
    }
    // treadling: treadle 1 nearest the cloth
    g = area($('side'), tw, H); g.fillStyle = skin.grid; if (cw > 3) for (let t = 0; t <= T; t++) g.fillRect(8 + t * cw, 0, 1, H);
    let j = pickAt(view.y - H / 2 * p); for (let guard = 0; guard < 6000; guard++, j++) {
      const a = pickY(j), b = pickY(j + 1); if (a < 0) break; const N = cloth.treadling.length, t = cloth.treadling[((j % N) + N) % N], h = a - b;
      if (h > 4) { g.fillStyle = skin.grid; g.fillRect(8, b, tw, 1); } if (job && j === job.cur) { g.fillStyle = skin.grid; g.fillRect(0, b, tw, h); }
      g.globalAlpha = job && j > job.cur ? .3 : 1; g.fillStyle = job && j === job.cur ? skin.red : skin.ink; g.fillRect(8 + t * cw + (cw > 3 ? 1 : 0), b + (h > 4 ? 1 : 0), Math.max(cw - (cw > 3 ? 1 : 0), 1), Math.max(h - (h > 4 ? 1 : 0), .6)); g.globalAlpha = 1;
      const c = cloth.weft[((j % cloth.weft.length) + cloth.weft.length) % cloth.weft.length].c; g.fillStyle = `rgb(${c})`; g.fillRect(0, b, band, h + .5);
    }
    g = area($('tie'), tw, th); if (cw > 3 && ch > 3) { g.fillStyle = skin.grid; for (let t = 0; t <= T; t++) g.fillRect(8 + t * cw, 0, 1, th - 8); for (let s = 0; s <= S; s++) g.fillRect(8, th - 8 - s * ch, tw, 1); }
    const x0 = cw > 3 ? 1 : 0; for (let t = 0; t < T; t++) for (let s = 0; s < S; s++) if (m[t * S + s]) { g.fillStyle = lit < 0 || t === lit ? skin.red : skin.ink; g.globalAlpha = lit < 0 || t === lit ? 1 : .35; g.fillRect(8 + t * cw + x0, th - 8 - (s + 1) * ch + x0, cw - x0 + (x0 ? 0 : .3), ch - x0 + (x0 ? 0 : .3)); } g.globalAlpha = 1;
  }
  const params = () => ({ w: canvas.width, h: canvas.height, org: [view.x, view.y], per: per() / dpr, light, drape, soft: .011 });
  let stepped = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(50, now - last); last = now; if (!cloth || document.hidden) return;
    step(dt); if (lively) settle();
    if (Math.abs(drape - drapeTo) > .002) { drape += (drapeTo - drape) * Math.min(1, dt / 110); touch(); } else if (drape !== drapeTo) { drape = drapeTo; touch(); }
    for (const k of [0, 1]) if (Math.abs(light[k] - lightTo[k]) > .002) { light[k] += (lightTo[k] - light[k]) * Math.min(1, dt / 120); touch(); }
    if (dirty) {
      dirty = false; passes = 0; loom.draw({ ...params(), samples: quality, weave: weaveState() }, 0); drawDraft(now);
      if (dt > 30) { if (++stepped > 12) { stepped = 0; if (quality > 1) quality = quality > 2 ? 2 : 1; else if (slow < 2) { slow = 2; resize(); } } } else stepped = Math.max(0, stepped - 1);
    } else if (passes < 20) { loom.draw({ ...params(), samples: 1, weave: weaveState() }, passes); passes++; }   // at rest, keep refining
  }

  /* ---------- the editor ---------- */
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  let toks = [];
  function paintCode() {
    const src = code.value; toks = Thrum.tokenize(src); let first = true, math = false, line = 'warp', out = ''; const defs = new Set([...src.matchAll(/^\s*([A-Za-z_]\w*)\s*=/gm)].map(m => m[1].toLowerCase()));
    toks.forEach((t, i) => {
      const w = t.v.toLowerCase(), v = esc(t.v);
      if (t.k === 'end') { if (t.v === ';' || !/^[ \t]+\S/.test(src.slice(t.e))) first = true; out += v; return; }
      if (t.k === 'space') { out += v; return; }
      if (t.k === 'comment') { out += `<span class="c">${v}</span>`; return; }
      if (t.k === 'num') out += `<span class="n" data-i="${i}">${v}</span>`;
      else if (first && t.k === 'word' && (Thrum.HEADS[w] || defs.has(w))) { out += `<span class="h">${v}</span>`; line = Thrum.HEADS[w] || 'def'; first = false; return; }
      else if ((t.k === 'word' && !Thrum.WORDS[w] || t.k === 'hex') && /warp|weft|def/.test(line) && !(line === 'def' && /\btie\b/.test('')) && !defs.has(w) && !['warp', 'weft', 'thread', 'treadle'].includes(w)) { const c = t.k === 'hex' ? t.v : Thrum.DYES[w] || Thrum.rgbHex(Thrum.invent(w)); out += `<span class="d${t.k === 'word' && !Thrum.DYES[w] ? ' made' : ''}" style="border-color:${c}">${v}</span>`; }
      else if (t.k === 'word' || t.k === 'x' || t.k === 'range') out += `<span class="w">${v}</span>`; else out += v;
      first = false;
    });
    $('hl').innerHTML = out + '\n';
  }
  function say() {
    const r = cloth.report, f = Math.max(r.warpFloat, r.weftFloat), n = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
    const hold = f === Infinity ? 'Some threads never cross another, so off this loom it would fall apart.' : f <= 3 ? 'A firm cloth.' : f <= 7 ? 'A soft cloth, with some drape.' : f <= 15 ? 'Loose. It would catch on a button.' : 'Very loose. Look, don’t touch.';
    const p = document.createElement('p'); p.innerHTML = `<b>${n(r.shafts, 'shaft')}, ${n(r.treadles, 'treadle')}</b>, a repeat of ${r.ends.toLocaleString('en-GB')} by ${r.picks.toLocaleString('en-GB')} threads. ${f === Infinity ? '' : `Longest float ${f}. `}${hold}`;
    $('say').replaceChildren(p, ...cloth.notes.map(q => { const e = document.createElement('p'); e.className = 'odd'; e.textContent = q.text; return e; }));
  }
  let past = [], future = [], typing = 0;
  function use(src, { keepUndo, quiet } = {}) {   // take a program and put it on the loom
    if (!keepUndo && past[past.length - 1] !== src) { past.push(src); if (past.length > 300) past.shift(); future = []; }
    if (code.value !== src) code.value = src; paintCode(); const shape = cloth && cloth.tie.S + ',' + cloth.tie.T; cloth = Thrum.weave(src); if (loom) loom.load(cloth);
    if (cloth.tie.S + ',' + cloth.tie.T !== shape) resize(); say(); tries(); marks(); $('undo').disabled = past.length < 2; store.code = src; store.sample = sample && sample.name; clearTimeout(use.t); use.t = setTimeout(remember, 400); touch();
  }
  const jump = to => { const was = code.value; let e = 0; while (e < Math.min(was.length, to.length) && was[was.length - 1 - e] === to[to.length - 1 - e]) e++; use(to, { keepUndo: 1 }); code.setSelectionRange(to.length - e, to.length - e); };
  const undo = () => { if (past.length < 2) return; future.push(past.pop()); jump(past[past.length - 1]); };
  const redo = () => { if (!future.length) return; const s = future.pop(); past.push(s); jump(s); };
  code.addEventListener('input', () => { const now = performance.now(), join = now - typing < 700 && past.length > 1; typing = now; if (join) past[past.length - 1] = code.value; use(code.value, { keepUndo: join }); shelf(); });
  code.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (e.key === 'Escape') { $('dyes').hidden = true; }
    else if (e.altKey && /^Arrow(Up|Down)$/.test(e.key)) { const p = code.selectionStart, t = toks.find(t => t.k === 'num' && t.s <= p && t.e >= p); if (t) { e.preventDefault(); const s = nudge(t.s, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1), +t.v); code.setSelectionRange(s, s); } }
  });
  function nudge(at, by, from) { const m = /^\d+(\.\d+)?/.exec(code.value.slice(at)); if (!m) return at; const dec = m[1] ? 1 : 0, v = Math.max(0, from + by * (dec ? .1 : 1)).toFixed(dec); const src = code.value.slice(0, at) + v + code.value.slice(at + m[0].length); if (src !== code.value) { past[past.length - 1] === code.value && nudge.run ? past.pop() : 0; use(src); nudge.run = true; } return at + v.length; }
  addEventListener('keyup', () => nudge.run = false);
  // drag a number to change it
  $('hl').addEventListener('pointerdown', e => {
    const el = e.target.closest('.n'); if (!el || e.button) return; e.preventDefault(); const t = toks[+el.dataset.i], x0 = e.clientX, from = +t.v, box = el.getBoundingClientRect(); let moved = false, lastV = null; nudge.run = false; el.classList.add('drag');
    const move = q => { const d = q.clientX - x0; if (!moved && Math.abs(d) < 4) return; moved = true; document.body.style.cursor = 'ew-resize'; const by = Math.trunc(d / 9); if (by !== lastV) { lastV = by; nudge(t.s, by, from); const s = $('hl').querySelector(`[data-i="${el.dataset.i}"]`); if (s) s.classList.add('drag'); } };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.body.style.cursor = ''; nudge.run = false; $('hl').querySelectorAll('.drag').forEach(s => s.classList.remove('drag')); if (!moved) { code.focus(); const p = t.s + Math.round((x0 - box.left) / box.width * t.v.length); code.setSelectionRange(p, p); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  // the dye shelf opens when the caret is in a colour
  function shelf() {
    const p = code.selectionStart, on = document.activeElement === code && p === code.selectionEnd, el = on && [...$('hl').querySelectorAll('.d')].find(d => { let s = 0; for (let n = $('hl').firstChild; n && n !== d; n = n.nextSibling) s += n.textContent.length; d._s = s; return s <= p && s + d.textContent.length >= p; });
    $('dyes').hidden = !el; if (!el) return; const a = el.getBoundingClientRect(), b = $('edit').getBoundingClientRect(); $('dyes').style.top = a.bottom - b.top + 8 + 'px'; shelf.at = [el._s, el.textContent.length];
  }
  $('dyes').innerHTML = Object.entries(Thrum.DYES).filter(([k]) => k !== 'gray').map(([k, c]) => `<button tabindex="-1" data-k="${k}" title="${k}" aria-label="${k}" style="background:${c}"></button>`).join('') + '<p>Any other word works too. The loom mixes a colour for it.</p>';
  $('dyes').addEventListener('pointerdown', e => { e.preventDefault(); const k = e.target.dataset.k; if (!k) return; const [s, n] = shelf.at; use(code.value.slice(0, s) + k + code.value.slice(s + n)); code.focus(); code.setSelectionRange(s + k.length, s + k.length); shelf(); });
  code.addEventListener('blur', () => $('dyes').hidden = true); code.addEventListener('click', shelf); code.addEventListener('keyup', e => { if (/Arrow|Home|End/.test(e.key)) shelf(); });

  /* ---------- samples ---------- */
  const show = s => s.replace(/\n\s*/g, ' / ');
  function tries() {
    $('name').textContent = sample ? sample.name : 'Your cloth'; $('note').textContent = sample ? sample.note || '' : 'Drag any number. Press a colour to see the other dyes.'; const src = code.value;
    $('tries').replaceChildren(...((sample && sample.tries) || []).map(([a, b]) => {
      const el = document.createElement('button'), on = src.includes(b) && (!src.replace(b, '').includes(a) || b.includes(a)), can = on || src.includes(a); el.className = on ? 'on' : ''; el.disabled = !can; const s = document.createElement('s'), i = document.createElement('span'); let x = show(a), y = show(b); if (y.startsWith(x + ' /')) { x = ''; y = 'add ' + y.slice(x.length ? x.length + 3 : show(a).length + 3); } s.textContent = x; i.textContent = y; el.append(...(x ? [s, i] : [i]));
      el.onclick = () => use(on ? src.replace(b, () => a) : src.replace(a, () => b)); return el;
    }));
  }
  function centre(c) { const st = loom && loom.state; if (!st) return; const mid = (at, n, lim) => { const k = Math.floor(n / 2) % 100000; const half = startOf(at, k); return half > lim ? 0 : half; }; view.x = mid(st.wx, c.report.ends, 700); view.y = mid(st.wy, c.report.picks, 700); }
  function open(s, weaveIt = true) { sample = s; use(s.code); view.px = (s.px || 7) * (W < 520 ? .8 : 1); centre(cloth); touch(); if (weaveIt && !still) begin(false); }
  const pink = (() => { const n = 13, p = []; for (let i = 0; i < n; i++) p.push(`${i / n * 100}% 4%`, `${(i + .5) / n * 100}% 0%`); for (let i = 0; i < n; i++) p.push(`96% ${i / n * 100}%`, `100% ${(i + .5) / n * 100}%`); for (let i = n; i > 0; i--) p.push(`${i / n * 100}% 96%`, `${(i - .5) / n * 100}% 100%`); for (let i = n; i > 0; i--) p.push(`4% ${i / n * 100}%`, `0% ${(i - .5) / n * 100}%`); return `polygon(${p.join()})`; })();
  $('book').style.setProperty('--pink', pink);
  function book() {
    $('book').replaceChildren(...[...kept, ...SAMPLES].map(s => { const b = document.createElement('button'), c = document.createElement('canvas'); c.width = c.height = 180; b.append(c, s.name); b.onclick = () => { open(s); if (innerWidth <= 820) scrollTo({ top: 0, behavior: 'smooth' }); }; b._s = s; b._c = c; return b; })); let list = [...$('book').children];
    const next = () => { const b = list.shift(); if (!b || !loom) { if (loom && cloth) loom.load(cloth); return; } const c = Thrum.weave(b._s.code); loom.load(c); const st = loom.state, mid = (at, n) => n > 900 ? 0 : startOf(at, n > 110 ? n >> 2 : n >> 1), ox = mid(st.wx, c.report.ends), oy = mid(st.wy, c.report.picks), big = Math.max(c.report.ends, c.report.picks); loom.paint(b._c, { org: [ox, oy], per: 2 / clamp(180 / big, 1.7, 9), light: [.3, .85], drape: 0, soft: 0 }, 12); if (cloth) loom.load(cloth); touch(); setTimeout(next, 30); };
    next(); marks();
  }
  function marks() { for (const b of $('book').children) b.setAttribute('aria-current', b._s === sample); $('keep').textContent = sample && kept.includes(sample) && sample.code === code.value ? 'Let go' : 'Keep'; }
  $('keep').onclick = () => {
    if (sample && kept.includes(sample) && sample.code === code.value) { kept.splice(kept.indexOf(sample), 1); sample = null; toast('Taken out of the sample book.'); }
    else { const words = Thrum.tokenize(code.value).filter(t => t.k === 'word' && Thrum.DYES[t.v]).map(t => t.v), base = [...new Set(words)].slice(0, 2).join(' and ') || 'cloth'; const s = { name: base[0].toUpperCase() + base.slice(1), code: code.value, px: view.px, note: 'One of yours, kept in this browser.' }; kept.unshift(s); sample = s; toast('Kept at the front of the sample book.'); }
    store.kept = kept; remember(); book(); tries();
  };
  const WORDS = [
    ['warp navy 8 red 2', 'The threads on the loom, left to right. A colour, then how many.', 'warp navy 8 red 2\ntwill 2/2'],
    ['weft gold', 'The thread thrown across. Leave it out and it copies the warp.', 'warp wine\nweft gold\ntwill 1/3\nyarn silk'],
    ['plain, twill 2/1/1/2', 'Which threads lift. A twill reads over, under, over, under. There is also basket 2, satin 8 and sateen 8.', 'warp ink\nweft peach\ntwill 2/1/1/2'],
    ['mirror', 'Goes back the way it came. Both ends stay single, as in a tartan.', 'warp teal 12 bone 2 teal 4 rust 6 mirror\ntwill 2/2'],
    ['( ) x3', 'Does the bracket three times. A plain number after a bracket counts threads.', 'warp (plum 2 pink 2) x5 plum 16\ntwill 2/2'],
    ['1..8', 'A range. In colours it steps the whole line, once for each number.', 'warp forest 1..10 cream 2\nplain'],
    ['navy to rose 60', 'Dyes the threads from one colour to the next.', 'warp navy to rose 60 mirror\nweft navy\ntwill 1/2\nyarn silk'],
    ['a with b', 'Takes turns, a thread of each.', 'warp ink 24 with bone 24\nweft bone with ink\ntwill 2/2'],
    ['thick, fine', 'Changes the size of the next thread or bracket.', 'warp fine white 6 thick sky 2\nweft fine white\nplain\nyarn linen'],
    ['thread 1..8 mirror', 'Which shaft each warp thread goes through. A word works too, letter by letter.', 'warp slate\nweft lemon\nthread 1..8 mirror\ntwill 3/1/1/3'],
    ['treadle 1 2 3 2', 'Which treadle goes down for each pick. Left out, it copies the threading.', 'warp moss\nweft blush\nthread 1..8\ntwill 3/2/1/2\ntreadle 1..8 1..4 mirror'],
    ['x9+2', 'Repeats, moving two shafts on each time. With colours it turns the order.', 'warp indigo\nweft coral\nthread 1..5 x8+2 mirror\ntwill 3/1/1/3'],
    ['swell 1..4', 'Holds each step for 1, 2, 3, then 4.', 'warp bottle\nweft straw\nthread 1..8 swell 1..4 mirror\ntwill 3/2/1/2'],
    ['by 3', 'Takes every third, round and round, until all are used.', 'warp purple\nweft peach\nthread 1..16 by 5\ntwill 4/4/2/6'],
    ['shuffle 7, reverse', 'The same shuffle for the same number.', 'warp navy 3 sky 5 white 2 rust 4 bone 6 shuffle 7\ntwill 2/2'],
    ['tie 12 23 34 41', 'Ties the treadles by hand: the first lifts shafts 1 and 2. Or draw it, as xx.. .xx.', 'warp ink\nweft marigold\nthread 1..4 mirror\ntie xxx. .x.x x..x ..xx'],
    ['tie 24 r % 6 < 3', 'A formula for every shaft s and treadle t, from 0. r is the distance from the middle, a the angle. satin(8) and twill(1/3) work inside.', 'warp midnight\nweft cream\ntie 24 r % 6 < 3 ? satin(5) : sateen(5)'],
    ['yarn silk wool', 'Warp and weft yarn: wool, cotton, linen or silk.', 'warp cobalt\nweft emerald\nsatin 5\nyarn silk'],
    ['moss = #44552a', 'Names a colour, or any stretch of a pattern, to use again.', 'edge = gold 1 ink 3 gold 1\nwarp wine 20 edge wine 6 edge\ntwill 2/2']
  ];
  $('words').append(...WORDS.map(([a, b, c]) => { const e = document.createElement('button'), k = document.createElement('code'), d = document.createElement('span'); k.textContent = a; d.textContent = b; e.append(k, d); e.onclick = () => { open({ name: a, note: b, code: c, px: 8 }); $('panel').scrollTo({ top: 0, behavior: 'smooth' }); if (innerWidth <= 820) scrollTo({ top: 0, behavior: 'smooth' }); }; return e; }));

  /* ---------- surprise ---------- */
  function dream() {
    const R = Math.random, any = a => a[Math.floor(R() * a.length)], int = (a, b) => a + Math.floor(R() * (b - a + 1));
    const [p, q, r, s] = any([['midnight', 'jade', 'lime', 'cream'], ['wine', 'coral', 'peach', 'ink'], ['navy', 'sky', 'white', 'marigold'], ['bottle', 'sage', 'bone', 'madder'], ['ink', 'bone', 'scarlet', 'slate'], ['plum', 'rose', 'blush', 'gold'], ['peat', 'ochre', 'straw', 'teal'], ['violet', 'lilac', 'lemon', 'midnight'], ['black', 'silver', 'cobalt', 'sky'], ['forest', 'copper', 'cream', 'moss'], ['indigo', 'turquoise', 'white', 'coral']]);
    const S = any([4, 6, 8, 8, 10, 12, 16]), up = [int(2, S >> 1)]; let left = S - up[0]; const parts = [up[0]]; if (left > 3) { const a = int(1, left - 2), b = int(1, left - a - 1); parts.push(a, b, left - a - b); } else parts.push(left);
    const warp = any([() => `${p} ${int(6, 30)} ${q} ${int(1, 8)} ${r} ${int(1, 4)} ${p} ${int(2, 12)} mirror`, () => `${p} to ${q} ${int(24, 70)} to ${r} ${int(12, 50)} mirror`, () => `${p} 1..${int(4, 12)} ${r} ${int(4, 12)}..1 mirror`, () => `(${p} ${int(1, 4)} ${r} ${int(1, 4)}) x${int(3, 9)} ${q} ${int(4, 20)}`, () => `${p} with ${r}`, () => p, () => p])();
    const weft = any(['', '', r, s, `${r} ${int(6, 30)} ${q} ${int(2, 20)}`, `${q} with ${r}`]), solid = /^\w+$/.test(warp);
    const thread = any([`1..${S} mirror`, `1..${S} x${int(3, 7)}+${int(1, S - 1)} mirror`, `1..${S} swell 1..${int(3, 6)}`, `1..${S} by ${any([3, 5, 7])}`, `1..${Math.max(3, S - int(1, 3))} x${int(4, 9)}+${int(1, 3)}`, '', any(['midwinter', 'thunder', 'marmalade', 'northsea', 'hedgehog', 'saturday']) + ' mirror']);
    const n = any([24, 32, 48]), tie = R() < .72 ? `twill ${parts.join('/')}` : `tie ${n} ${any([`r % ${int(5, 14)} < ${int(2, 5)}`, `s ^ t > ${int(6, 20)}`.replace('s ^ t', '(s ^ t)'), `(s * t) % ${any([5, 7, 9, 11])} < ${int(2, 4)}`, `(s & t) % ${any([3, 5])} == 0`, `sin(r / ${int(2, 4)} + a * ${int(1, 5)}) > 0`])} ? ${any(['satin(8) : sateen(8)', 'twill(3/1) : twill(1/3)', 'satin(5) : sateen(5)'])}`;
    return `warp ${warp}\n` + (weft || solid ? `weft ${weft || r}\n` : '') + (thread && tie.startsWith('twill') ? `thread ${thread}\n` : '') + tie + any(['', '\nyarn silk', '\nyarn linen', '\nyarn cotton']);
  }
  $('surprise').onclick = () => open({ name: 'Something new', note: 'Nobody chose this one. Change a number and it is yours.', code: dream(), px: 6 });

  /* ---------- hands on the cloth ---------- */
  const fingers = new Map(); let pinch = 0;
  const at = e => { const b = canvas.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function zoom(f, x = W / 2, y = H / 2) { const p0 = per(); view.px = clamp(view.px * f, 1.2, 70); const d = p0 - per(); view.x += (x - W / 2) * d; view.y -= (y - H / 2) * d; touch(); }
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)); const [x, y] = at(e); tug(x / W, 1 - y / H, -.10); pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const [x, y] = at(e); if (e.pointerType !== 'touch') lightTo = [clamp(x / W, 0, 1), clamp(1 - y / H, 0, 1)]; const f = fingers.get(e.pointerId); if (!f) return;
    if (fingers.size === 2) { const o = [...fingers].find(([k]) => k !== e.pointerId)[1], d = Math.hypot(x - o[0], y - o[1]); if (pinch) zoom(d / pinch, (x + o[0]) / 2, (y + o[1]) / 2); pinch = d; }
    else { const dx = x - f[0], dy = y - f[1]; view.x -= dx * per(); view.y += dy * per(); const v = Math.hypot(dx, dy); if (v > 1) tug(x / W, 1 - y / H, Math.min(.05, v * .0035)); touch(); }
    fingers.set(e.pointerId, [x, y]);
  });
  const lift = e => { if (fingers.delete(e.pointerId)) { const [x, y] = at(e); tug(x / W, 1 - y / H, .07); pinch = 0; } }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('pointerleave', () => lightTo = [.3, .85]);
  canvas.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = at(e), k = e.deltaMode ? 16 : 1; if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * k * .012), x, y); else { view.x += e.deltaX * k * per(); view.y -= e.deltaY * k * per(); touch(); } }, { passive: false });
  canvas.addEventListener('keydown', e => { const s = 40 * per(), m = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (m) { e.preventDefault(); view.x += m[0]; view.y += m[1]; touch(); } else if (e.key === '+' || e.key === '=') zoom(1.25); else if (e.key === '-') zoom(.8); else if (e.key === ' ') { e.preventDefault(); onePick(); } });
  $('in').onclick = () => zoom(1.35); $('out').onclick = () => zoom(1 / 1.35);
  function setDrape(v, now) { drapeTo = v; if (v && job) finish(); $('drape').className = v ? 'on' : ''; $('drape').setAttribute('aria-pressed', !!v); $('draft').className = draft && !v ? 'on' : ''; if (now) drape = v; resize(); }
  $('drape').onclick = () => setDrape(drapeTo ? 0 : 1);
  const setDraft = v => { draft = v; store.draft = v; remember(); $('draft').className = v ? 'on' : ''; $('draft').setAttribute('aria-pressed', v); if (v && drapeTo) setDrape(0); resize(); }; $('draft').onclick = () => setDraft(drapeTo ? true : !draft);
  $('weave').onclick = () => { if (!job) begin(false); else { job.paused = !job.paused; if (!job.paused) job.one = false; buttons(); } };
  function onePick() { if (!job) { begin(true); const mid = pickAt(view.y); if (job.cur < mid) job.cur = mid; } if (job.paused && !job.one) { if (pickY(job.cur) < H * .3) { view.y += (H * .5 - pickY(job.cur)) * per(); } job.one = true; job.t = 0; } touch(); } $('pick').onclick = onePick;
  $('undo').onclick = undo;

  /* ---------- links ----------  a link is #c- and the program, squeezed and written in letters and digits */
  const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const pipe = async (bytes, s) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer());
  async function pack(text) { const raw = new TextEncoder().encode(text); let b = raw, kind = 1; try { const z = await pipe(raw, new CompressionStream('deflate-raw')); if (z.length < raw.length) { b = z; kind = 2; } } catch { } let n = BigInt(kind), o = ''; for (const v of b) n = n * 256n + BigInt(v); while (n) { o = AB[Number(n % 62n)] + o; n /= 62n; } return 'c-' + o; }
  async function unpack(h) { const m = /^#?c-([0-9A-Za-z]{2,6000})$/.exec(h); if (!m) return null; let n = 0n; for (const c of m[1]) n = n * 62n + BigInt(AB.indexOf(c)); const b = []; while (n > 255n) { b.unshift(Number(n % 256n)); n /= 256n; } let d = new Uint8Array(b); try { if (n === 2n) { const s = new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).body.getReader(), parts = []; let len = 0; for (;;) { const { done, value } = await s.read(); if (done) break; len += value.length; if (len > 20000) return null; parts.push(...value); } d = new Uint8Array(parts); } else if (n !== 1n) return null; return new TextDecoder().decode(d); } catch { return null; } }
  $('share').onclick = async () => { if (code.value.length > 4000) return toast('This program is too long to fit in a link.'); const h = await pack(code.value), url = (PAGE && location.protocol !== 'file:' ? PAGE : location.href.split('#')[0]) + '#' + h; try { await navigator.clipboard.writeText(url); toast('Link copied. The whole program is in it.'); } catch { $('link').value = url; $('linker').showModal(); $('link').select(); } };
  $('nolink').onclick = () => $('linker').close(); $('nosave').onclick = () => $('saver').close();
  async function fromHash() { const s = await unpack(location.hash); if (s === null) return false; open({ name: 'A cloth someone sent', note: 'It came with the link. Change anything you like, the original stays in the link.', code: s, px: 6.5 }); return true; }
  addEventListener('hashchange', fromHash);

  /* ---------- saving ---------- */
  const hosted = !!(window.claude && window.claude.use); let downloads = null; const asked = hosted ? window.claude.use('downloads').then(d => downloads = d, () => { }) : Promise.resolve();
  async function give(name, data) {
    if (hosted) { await Promise.race([asked, new Promise(r => setTimeout(r, 4000))]); if (!downloads) return toast('This view can’t save files. Open the page in a browser and try there.'); try { await downloads.save({ filename: name, data }); toast('Saved.'); } catch (e) { if (e.code !== 'declined') toast(e.code === 'rate_limited' ? 'One at a time. Try again in a moment.' : 'It wouldn’t save here. Open the page in a browser and try there.'); } }
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); toast('Saved.'); }
  }
  const slug = () => (sample ? sample.name : 'cloth').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'cloth';
  let saving = false;
  async function picture(w, h, label) {
    if (saving || !loom) return; saving = true; if (job) finish(); const c = document.createElement('canvas'); c.width = w; c.height = h; const mine = Thrum.weave(code.value), v = { ...params(), per: Math.min(W / w, H / h) * per(), light: [.3, .85], drape: drapeTo, soft: .011 }, btns = [...$('sizes').children]; btns.forEach(b => b.disabled = true);
    try {
      await loom.paint(c, v, 12, async f => { label.textContent = Math.round(f * 100) + '%'; await new Promise(r => setTimeout(r)); loom.load(mine); }); loom.load(cloth); touch();
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .93)); if (!blob) throw 0; label.textContent = (blob.size / 1e6).toFixed(1) + ' MB'; await give(`thrum-${slug()}-${w}x${h}.jpg`, blob);
    } catch { toast('That size was too much for this computer. Try a smaller one.'); }
    c.width = c.height = 1; btns.forEach(b => b.disabled = false); saving = false;
  }
  $('save').onclick = () => {
    const d = devicePixelRatio || 1, sw = Math.round(screen.width * d), sh = Math.round(screen.height * d), list = [['This screen', sw, sh], ['5K desktop', 5120, 2880], ['Phone', 1290, 2796], ['A3 print, 300 dpi', 4961, 3508], ['A3 print, upright', 3508, 4961]];
    $('sizes').replaceChildren(...list.map(([n, w, h]) => { const b = document.createElement('button'), s = document.createElement('span'); s.textContent = `${w} × ${h}`; b.append(n, s); b.onclick = () => picture(w, h, s); return b; }), (() => { const b = document.createElement('button'), s = document.createElement('span'); s.textContent = hosted ? '.wif, saved as .txt' : '.wif'; b.append('Weaving draft, for a real loom', s); b.onclick = () => { const r = cloth.report, over = r.ends > 2000 || r.picks > 2000; give(`thrum-${slug()}.wif${hosted ? '.txt' : ''}`, Thrum.wif(cloth, sample ? sample.name : 'Thrum cloth')); if (over) toast('The repeat is longer than 2,000 threads, so the draft stops there.'); }; return b; })()); $('saver').showModal();
  };

  /* ---------- start ---------- */
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); }); canvas.addEventListener('webglcontextrestored', () => { loom.restore(); touch(); });
  reskin(); new MutationObserver(reskin).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', reskin);
  setDraft(draft); if (!loom) { const p = document.createElement('p'); p.style.cssText = 'position:absolute;inset:0;display:grid;place-content:center;color:#fff;padding:30px;text-align:center'; p.textContent = 'The loom needs WebGL 2, and this browser hasn’t got it switched on.'; $('cell').append(p); }
  (async () => {
    const back = typeof store.code === 'string' && store.code.trim(), first = back ? { ...([...kept, ...SAMPLES].find(s => s.name === store.sample) || { name: 'Your cloth', note: 'Where you left it.', px: 7 }) } : null;
    if (!await fromHash()) { if (first) { const s = [...kept, ...SAMPLES].find(s => s.name === store.sample); sample = s || first; use(store.code); view.px = sample.px || 7; centre(cloth); if (!still) begin(false); } else open(SAMPLES[2]); }
    new ResizeObserver(resize).observe($('stage')); resize(); if (loom) { book(); requestAnimationFrame(frame); }
  })();
  window.thrum = { get cloth() { return cloth; }, view, use, open, finish, begin, pack, unpack, setDrape, dream, get job() { return job; }, SAMPLES, WORDS };
}
