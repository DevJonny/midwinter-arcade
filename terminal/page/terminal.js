// A small terminal for the C# programs in the arcade: it draws what they print and types what is
// pressed, tapped or pasted. It knows the escape codes those programs use, and no others.

export const K = { up: '\x1b[A', down: '\x1b[B', right: '\x1b[C', left: '\x1b[D', home: '\x1b[H', end: '\x1b[F', enter: '\r', esc: '\x1b', tab: '\t', back: '\x7f', space: ' ', pageUp: '\x1b[5~', pageDown: '\x1b[6~',
  far: { up: '\x1b[1;2A', down: '\x1b[1;2B', right: '\x1b[1;2C', left: '\x1b[1;2D' }, ctrl: c => String.fromCharCode(c === '/' ? 31 : c.charCodeAt(0) & 31) };
/// Four arrows and something in the middle. `long` is what holding an arrow down sends, and otherwise it repeats.
export const cross = (centre, long) => ({ cross: [...['up', 'left', null, 'right', 'down'].map((d, i) => d ? { t: '▲◄ ►▼'[i], k: K[d], long: long && K.far[d], label: d } : centre)] });

const mac = /Mac|iPhone|iPad/.test(navigator.platform);

/* what a program says: open({ id, title, wait, grid: { min: [cols, rows], most: [cols, rows], cell }, args, pad, copies, touch, write }) */
export async function open(app) {
  document.body.innerHTML = `<div id="app"><nav id="bar"><a href="../">Arcade</a><span></span><button id="keys" hidden>Keyboard</button><button id="full">Full screen</button></nav>
    <main id="screen"><canvas id="cells" tabindex="0" role="application"></canvas><input id="typing" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="Type here">
    <section id="card"></section></main><section id="pad" aria-label="Keys"></section></div>`;
  const $ = id => document.getElementById(id), root = $('app'), screen = $('screen'), canvas = $('cells'), typing = $('typing'), pad = $('pad'), card = $('card');
  const ctx = canvas.getContext('2d', { alpha: false });
  canvas.setAttribute('aria-label', app.title);

  // ── places to keep things ──
  const shelf = `arcade.${app.id}:`;
  const saves = () => { try { return Object.keys(localStorage).filter(k => k.startsWith(shelf)).map(k => [k.slice(shelf.length), localStorage.getItem(k)]); } catch { return []; } };

  // ── the grid ──
  let cw = 9, ch = 18, cols = 0, rows = 0, dpr = 1, worker, running = false;
  let glyph = [], fg, bg, style, dirty, waiting = false;
  const touched = () => root.classList.contains('touch'), resized = () => { if (running) worker.postMessage([cols, rows, touched()]); };
  function fit() {
    dpr = window.devicePixelRatio || 1;
    const w = screen.clientWidth * dpr, h = screen.clientHeight * dpr, [least, low] = app.grid.min; if (w < 20 || h < 20) return;
    const [most, high] = app.grid.most; let size = Math.max(app.grid.cell * dpr, Math.min(w / most, h / high / 2)); // A phone's keyboard leaves too little room for everything, so then keep the letters readable and let the far edge go.
    const squeezed = document.activeElement === typing && h / low < w / least * 1.6; size = Math.max(2, Math.floor(squeezed ? w / least : Math.min(size, w / least, h / low / 2)));
    const c = Math.floor(w / size), r = squeezed ? low : Math.floor(h / (size * 2)); screen.style.alignItems = squeezed && app.write !== 'bottom' ? 'flex-start' : squeezed ? 'flex-end' : '';
    if (c === cols && r === rows && size === cw) return;
    cw = size; ch = size * 2; cols = c; rows = r; canvas.width = c * cw; canvas.height = r * ch; canvas.style.width = canvas.width / dpr + 'px'; canvas.style.height = canvas.height / dpr + 'px';
    glyph = new Array(c * r).fill(' '); fg = new Int32Array(c * r); bg = new Int32Array(c * r).fill(paper); style = new Uint8Array(c * r); dirty = new Uint8Array(c * r).fill(1);
    resized();
    later();
  }

  // ── reading what the program prints ──
  const paper = 0x0b0f1a; let x = 0, y = 0, ink = 0xd0d0d0, back = paper, look = 0, modes = new Set(), part = '';
  const steps = [0, 95, 135, 175, 215, 255], pale = n => n < 232 ? (n -= 16, steps[n / 36 | 0] << 16 | steps[(n / 6 | 0) % 6] << 8 | steps[n % 6]) : (8 + (n - 232) * 10) * 0x10101;
  function colours(p) {
    for (let i = 0; i < p.length; i++) {
      const n = p[i];
      if (n === 0) { look = 0; ink = 0xd0d0d0; back = paper; } else if (n === 1) look |= 1; else if (n === 3) look |= 4; else if (n === 4) look |= 2;
      else if (n === 38 || n === 48) { let c; if (p[i + 1] === 2) { c = p[i + 2] << 16 | p[i + 3] << 8 | p[i + 4]; i += 4; } else { c = pale(p[i + 2]); i += 2; } if (n === 38) ink = c; else back = c; }
    }
  }
  function print(s) {
    s = part + s; part = '';
    for (let i = 0; i < s.length;) {
      const c = s[i];
      if (c === '\x1b') {
        if (s[i + 1] === ']') { const e = s.indexOf('\x07', i); if (e < 0) { part = s.slice(i); return; } i = e + 1; continue; }
        let j = i + 2; while (j < s.length && (s.charCodeAt(j) < 0x40 || s.charCodeAt(j) > 0x7e)) j++; if (j >= s.length) { part = s.slice(i); return; }
        const p = s.slice(i + 2, j), f = s[j]; i = j + 1;
        if (f === 'm') colours(p.split(';').map(Number)); else if (f === 'H') { const [a, b] = p.split(';'); y = (a || 1) - 1; x = (b || 1) - 1; }
        else if (f === 'J') { for (let k = 0; k < glyph.length; k++) { glyph[k] = ' '; bg[k] = back; style[k] = 0; dirty[k] = 1; } }
        else if (p[0] === '?') { if (f === 'h') modes.add(p.slice(1)); else modes.delete(p.slice(1)); }
        continue;
      }
      i++; if (c === '\r') { x = 0; continue; } if (c === '\n') { y++; continue; }
      if (x >= 0 && y >= 0 && x < cols && y < rows) { const k = y * cols + x; glyph[k] = c; fg[k] = ink; bg[k] = back; style[k] = look; dirty[k] = 1; } x++;
    }
    later();
  }

  // ── drawing ──
  // Lines and blocks are drawn by hand, so that they meet exactly whatever size a cell is. The rest is the font.
  // up 1, down 2, left 4, right 8
  const lines = { '─': 12, '│': 3, '├': 11, '┤': 7, '┬': 14, '┴': 13, '┼': 15, '╴': 4, '└': 9, '┘': 5, '┌': 10, '┐': 6 }, bends = { '╭': [1, 1], '╮': [-1, 1], '╰': [1, -1], '╯': [-1, -1] };
  const blocks = { '█': [0, 0, 1, 1], '▀': [0, 0, 1, .5], '▄': [0, .5, 1, .5], '▌': [0, 0, .5, 1], '▐': [.5, 0, .5, 1], '▁': [0, .875, 1, .125], '▏': [0, 0, .125, 1], '▕': [.875, 0, .125, 1] };
  // top left 1, top right 2, bottom left 4, bottom right 8
  const quads = { '▗': 8, '▖': 4, '▝': 2, '▘': 1, '▐': 10, '▞': 6, '▟': 14, '▚': 9, '▙': 13, '▜': 11, '▛': 7 };
  const hex = c => '#' + (c & 0xffffff).toString(16).padStart(6, '0');
  function draw(c, x, y, colour, s) {
    const t = Math.max(1, Math.round(cw / 9)), mx = x + (cw - t >> 1), my = y + (ch - t >> 1), code = c.charCodeAt(0);
    ctx.fillStyle = ctx.strokeStyle = colour;
    if (code >= 0x2800 && code < 0x2900) {
      const d = code - 0x2800, r = Math.max(.6, Math.min(cw / 4, ch / 8) * .72); ctx.beginPath();
      for (let i = 0; i < 8; i++) if (d >> i & 1) { const a = i < 6 ? i / 3 | 0 : i - 6, b = i < 6 ? i % 3 : 3, px = x + cw * (a + .5) / 2, py = y + ch * (b + .5) / 4; if (r < 1.3) ctx.rect(px - r, py - r, r * 2, r * 2); else { ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 7); } }
      ctx.fill(); return;
    }
    if (code >= 0x2500 && code < 0x25a0) {
      const l = lines[c];
      if (l) { if (l & 1) ctx.fillRect(mx, y, t, my - y + t); if (l & 2) ctx.fillRect(mx, my, t, y + ch - my); if (l & 4) ctx.fillRect(x, my, mx - x + t, t); if (l & 8) ctx.fillRect(mx, my, x + cw - mx, t); return; }
      const b = bends[c];
      if (b) { const [h, v] = b, ax = mx + t / 2, ay = my + t / 2, r = Math.floor(cw / 2) - t / 2; ctx.lineWidth = t; ctx.beginPath(); ctx.moveTo(h > 0 ? x + cw : x, ay); ctx.lineTo(ax + h * r, ay); ctx.quadraticCurveTo(ax, ay, ax, ay + v * r); ctx.lineTo(ax, v > 0 ? y + ch : y); ctx.stroke(); return; }
      if (c === '┄') { const n = cw / 3; for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(x + n * i), my, Math.ceil(n / 2), t); return; }
      if (c === '┆' || c === '┊') { const k = c === '┆' ? 3 : 4, n = ch / k; for (let i = 0; i < k; i++) ctx.fillRect(mx, Math.round(y + n * i), t, Math.ceil(n / 2)); return; }
      if ('║╓╖╫'.includes(c)) {
        const g = Math.max(1, Math.round(cw / 7)), a = mx - g, e = mx + g, from = c === '╓' || c === '╖' ? my : y; ctx.fillRect(a, from, t, y + ch - from); ctx.fillRect(e, from, t, y + ch - from);
        if (c === '╓') ctx.fillRect(a, my, x + cw - a, t); if (c === '╖') ctx.fillRect(x, my, e - x + t, t); if (c === '╫') ctx.fillRect(x, my, cw, t); return;
      }
      const q = quads[c], hw = cw >> 1, hh = ch >> 1;
      if (q && c !== '▐') { if (q & 1) ctx.fillRect(x, y, hw, hh); if (q & 2) ctx.fillRect(x + hw, y, cw - hw, hh); if (q & 4) ctx.fillRect(x, y + hh, hw, ch - hh); if (q & 8) ctx.fillRect(x + hw, y + hh, cw - hw, ch - hh); return; }
      const k = blocks[c]; if (k) { const x0 = Math.floor(k[0] * cw), y0 = Math.floor(k[1] * ch); ctx.fillRect(x + x0, y + y0, Math.max(1, Math.floor((k[0] + k[2]) * cw) - x0), Math.max(1, Math.floor((k[1] + k[3]) * ch) - y0)); return; }
      if (c === '▒') { ctx.globalAlpha = .5; ctx.fillRect(x, y, cw, ch); ctx.globalAlpha = 1; return; }
    }
    const size = cw / .6, want = (s & 4 ? 'italic ' : '') + (s & 1 ? '700 ' : '400 ') + size + 'px Cells,CellSymbols,ui-monospace,Menlo,monospace'; if (face !== want) ctx.font = face = want;
    ctx.fillText(c, x, y + ch / 2 + size * .36);
  }
  let face = '';
  function paint() {
    waiting = false; face = '';
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols;) {
      let k = r * cols + c; if (!dirty[k]) { c++; continue; }
      const b = bg[k]; let e = c + 1; while (e < cols && dirty[r * cols + e] && bg[r * cols + e] === b) e++;
      ctx.fillStyle = hex(b); ctx.fillRect(c * cw, r * ch, (e - c) * cw, ch);
      for (; c < e; c++, k++) { dirty[k] = 0; const g = glyph[k], s = style[k]; if (s & 2) { ctx.fillStyle = hex(fg[k]); const t = Math.max(1, Math.round(cw / 9)); ctx.fillRect(c * cw, (r + 1) * ch - t * 2, cw, t); } if (g !== ' ') draw(g, c * cw, r * ch, hex(fg[k]), s); }
    }
  }
  function later() { if (!waiting) { waiting = true; requestAnimationFrame(paint); } }

  // ── keys ──
  const send = s => { if (running && s) worker.postMessage([s]); };
  const named = { ArrowUp: 'A', ArrowDown: 'B', ArrowRight: 'C', ArrowLeft: 'D', Home: 'H', End: 'F' }, tilde = { Delete: 3, PageUp: 5, PageDown: 6, F1: 11 };
  function code(e) {
    const k = e.key, mods = 1 + (e.shiftKey ? 1 : 0) + (e.altKey ? 2 : 0) + (e.ctrlKey ? 4 : 0);
    if (e.metaKey) {
      if (k === 'ArrowLeft') return K.home; if (k === 'ArrowRight') return K.end; if (k === 'z') return K.ctrl('z'); if (k === 'Z' || k === 'y') return K.ctrl('y');
      return app.copies && (k === 'c' || k === 'x') ? K.ctrl(k) : null;
    }
    if (named[k]) return mods > 1 ? `\x1b[1;${mods}${named[k]}` : `\x1b[${named[k]}`; if (tilde[k]) return `\x1b[${tilde[k]}~`;
    if (k === 'Enter') return e.altKey ? '\x1b\r' : '\r'; if (k === 'Escape') return K.esc; if (k === 'Tab') return e.shiftKey ? '\x1b[Z' : '\t'; if (k === 'Backspace') return e.altKey || e.ctrlKey ? '\x1b\x7f' : '\x7f';
    if (k.length !== 1) return null;
    if (e.ctrlKey && !e.altKey || !mac && e.altKey && !e.ctrlKey) {        // Alt stands in for Ctrl where the browser keeps Ctrl+W, T and N for itself
      const c = k.toLowerCase(); if (c === 'v' && !mac) return null; if (c === 'c' && !app.copies) return null;
      return /[a-z]/.test(c) ? K.ctrl(c) : c === '/' || c === '_' ? K.ctrl('/') : null;
    }
    return k;
  }
  addEventListener('keydown', e => { if (!running || e.isComposing || e.target.closest?.('#bar,#card')) return; const s = code(e); if (s) { e.preventDefault(); send(s); } });
  addEventListener('paste', e => { const s = e.clipboardData?.getData('text'); if (!running || !s) return; e.preventDefault(); send(modes.has('2004') ? `\x1b[200~${s}\x1b[201~` : s.replace(/\s*\n\s*/g, ' ')); });
  // Keyboards on phones rewrite words as you go, so compare what is there with what was there.
  const blank = '. . . . '; let before = typing.value = blank;
  typing.addEventListener('input', e => {
    const now = typing.value; let n = 0; while (n < now.length && n < before.length && now[n] === before[n]) n++;
    send('\x7f'.repeat(before.length - n) + now.slice(n)); before = now;
    if (!e.isComposing && (now.length > 60 || now.length < 4)) before = typing.value = blank;
  });
  const type = on => { if (on) { before = typing.value = blank; typing.focus({ preventScroll: true }); } else { typing.blur(); canvas.focus({ preventScroll: true }); } };
  typing.addEventListener('focus', () => { root.classList.add('typing'); fit(); }); typing.addEventListener('blur', () => { root.classList.remove('typing'); fit(); });
  $('keys').onclick = () => type(document.activeElement !== typing);

  // ── mouse and fingers ──
  const cell = e => { const r = canvas.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) * dpr / cw), Math.floor((e.clientY - r.top) * dpr / ch)]; };
  const mouse = (b, [cx, cy], up) => send(`\x1b[<${b};${cx + 1};${cy + 1}${up ? 'm' : 'M'}`);
  // A finger's press waits until it moves or lifts, because it may turn out to be the first half of a pinch.
  const fingers = new Map(); let spot = '', gap = 0, rolled = 0, moved = false, startAt = null, held = false, press = null, pinched = false;
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault(); if (e.pointerType === 'touch') touchy(); if (e.button > 0) return; if (document.activeElement !== typing) canvas.focus({ preventScroll: true });
    try { canvas.setPointerCapture(e.pointerId); } catch { } fingers.set(e.pointerId, e); const at = cell(e); spot = String(at); moved = false; startAt = e; rolled = 0;
    if (fingers.size === 2) { const [a, b] = fingers.values(); gap = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (held) mouse(0, at, true); held = false; press = null; pinched = true; return; }
    if (fingers.size === 1) { pinched = false; if (e.pointerType === 'touch') press = at; else { mouse(0, at); held = true; } }
  });
  canvas.addEventListener('pointermove', e => {
    const at = cell(e);
    if (!fingers.has(e.pointerId)) { if (e.pointerType !== 'touch' && modes.has('1003') && String(at) !== spot) { spot = String(at); mouse(35, at); } return; }
    fingers.set(e.pointerId, e);
    if (fingers.size === 2) { const [a, b] = fingers.values(), now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); while (Math.abs(now / gap - 1) > .13) { const out = now > gap; mouse(out ? 64 : 65, at); gap *= out ? 1.136 : .88; } return; }
    if (pinched) return;                                     // the finger left behind by a pinch
    if (e.pointerType === 'touch' && app.touch === 'wheel') { const way = Math.trunc((startAt.clientY - e.clientY) * dpr / ch) - rolled; if (way) { moved = true; rolled += way; for (let i = 0; i < Math.abs(way); i++) mouse(way > 0 ? 65 : 64, at); } return; }
    if (String(at) !== spot) { spot = String(at); if (press) { mouse(0, press); press = null; held = true; } if (held) mouse(32, at); }
  });
  const lift = e => { if (!fingers.delete(e.pointerId)) return; const at = cell(e); if (held) mouse(0, at, true); else if (press && !moved && e.type === 'pointerup') { mouse(0, press); mouse(0, at, true); } held = false; press = null; };
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
  let turn = 0; canvas.addEventListener('wheel', e => { e.preventDefault(); turn += e.deltaMode ? e.deltaY * 20 : e.deltaY; const n = Math.trunc(turn / 24); if (!n) return; turn -= n * 24; for (let i = 0; i < Math.min(5, Math.abs(n)); i++) mouse(n > 0 ? 65 : 64, cell(e)); }, { passive: false });

  // ── buttons for people without a keyboard ──
  let scene = '', more = '';
  function touchy() { if (touched()) return; root.classList.add('touch'); $('keys').hidden = false; buttons(); fit(); resized(); }
  function button(b) {
    const el = document.createElement('button'); if (!b) { el.style.visibility = 'hidden'; return el; } el.textContent = b.t; if (b.label) el.setAttribute('aria-label', b.label); if (b.main) el.className = 'main'; if (b.w) el.style.flexGrow = b.w;
    let timer, early = false, down = false; const stop = () => { clearTimeout(timer); down = false; el.classList.remove('down'); };
    const go = () => { if (b.type) type(true); send(b.k); };
    const repeat = (k, ms) => { if (!el.isConnected) return stop(); send(k); timer = setTimeout(repeat, ms, k, ms); };       // new buttons may replace this one while it is held, and then it never hears the finger lift
    const scrolls = () => el.closest('.wrap');
    el.addEventListener('pointerdown', e => {
      if (scrolls() || b.type) return; e.preventDefault(); down = true; early = false; el.classList.add('down');
      if (b.long) timer = setTimeout(() => { early = true; repeat(b.long, 420); }, 280);
      else { send(b.k); early = true; if (b.again || b.label) timer = setTimeout(repeat, 380, b.k, 90); }
    });
    el.addEventListener('pointerup', () => { if (down && !early) send(b.k); stop(); }); el.addEventListener('pointercancel', stop); el.addEventListener('pointerleave', stop);
    el.addEventListener('mousedown', e => { if (!b.type) e.preventDefault(); });        // leaves the phone's keyboard as it is
    el.addEventListener('click', e => { if (scrolls() || b.type || e.detail === 0) go(); }); return el;
  }
  function buttons() {
    if (!touched()) return; pad.replaceChildren(); const all = app.pad?.(scene, more) || [], sheet = document.createElement('div'); sheet.className = 'rows';
    for (const part of all) {
      const el = document.createElement('div');
      if (part.cross) { el.className = 'cross'; el.append(...part.cross.map(button)); pad.append(el); continue; }
      if (part.wrap) el.className = 'wrap'; el.append(...(part.wrap || part).map(button)); sheet.append(el);
    }
    if (sheet.children.length) pad.append(sheet);
  }

  // ── starting and stopping ──
  function tell(title, words, ...actions) { card.hidden = false; card.replaceChildren(); const h = document.createElement('h1'), p = document.createElement('p'); h.textContent = title; p.textContent = words; card.append(h, p, ...actions); return p; }
  const again = () => { const b = document.createElement('button'); b.textContent = 'Start again'; b.onclick = start; return b; };
  const out = () => { const a = document.createElement('a'); a.href = '../'; a.textContent = 'Back to the arcade'; return a; };
  function start() {
    worker?.terminate(); running = false; part = ''; modes.clear(); look = 0; ink = 0xd0d0d0; back = paper; scene = more = ''; buttons(); cols = 0; fit(); let printed = '';
    const bar = document.createElement('progress'); bar.max = 1; bar.value = 0; tell(app.title, app.wait, bar);
    worker = new Worker(new URL('worker.js', import.meta.url), { type: 'module' });
    worker.onerror = e => failed(e.message || 'The program would not load.');
    worker.onmessage = ({ data: [kind, a, b] }) => {
      if (kind === 'write') { if (!card.hidden) card.hidden = true; print(a); } else if (kind === 'progress') bar.value = b ? a / b : 0;
      else if (kind === 'started') { running = true; resized(); if (document.activeElement !== typing) canvas.focus({ preventScroll: true }); }
      else if (kind === 'keep') { try { localStorage.setItem(shelf + a, b); } catch { } } else if (kind === 'copy') navigator.clipboard?.writeText(a).catch(() => { });
      else if (kind === 'scene') { scene = a; more = b; if (document.activeElement === typing && !app.types?.(a)) type(false); buttons(); fit(); }
      else if (kind === 'print') { printed += a + '\n'; console.log(a); } else if (kind === 'ended') { running = false; type(false); scene = ''; buttons(); fit(); tell(a > 1 ? 'That didn’t work' : app.title, a > 1 ? printed : app.bye?.(printed) || 'That’s all for now.', again(), out()); }
      else if (kind === 'failed') failed(a);
    };
    worker.postMessage({ base: document.baseURI, args: app.args?.(new URLSearchParams(location.search)) || [], cols, rows, pads: touched(), saves: saves(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' });
  }
  function failed(why) { running = false; console.error(why); tell('Something broke', why.split('\n').slice(0, 3).join('\n'), again(), out()); }

  // ── the window ──
  $('full').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); canvas.focus(); }; $('full').hidden = !document.documentElement.requestFullscreen;
  const view = window.visualViewport, settle = () => { if (view) { root.style.height = view.height + 'px'; root.style.top = view.offsetTop + 'px'; } fit(); };
  view?.addEventListener('resize', settle); view?.addEventListener('scroll', settle); new ResizeObserver(fit).observe(screen); addEventListener('resize', settle);
  if (matchMedia('(pointer: coarse)').matches) { root.classList.add('touch'); $('keys').hidden = false; }
  settle(); await Promise.all(['400 16px Cells', '700 16px Cells', 'italic 16px Cells', '400 16px CellSymbols'].map(f => document.fonts.load(f, 'A♫')));
  start();
  // for tests, and for the curious
  window.terminal = { text: () => Array.from({ length: rows }, (_, r) => glyph.slice(r * cols, (r + 1) * cols).join('').trimEnd()).join('\n'), send, scene: () => scene, size: () => [cols, rows, cw / dpr] };
}
