// Browser side of Skerrylight. The rules, the picture and the sounds are all made by the
// C# game compiled to WebAssembly; this file shows them and passes on touches and keys.
import { dotnet } from './_framework/dotnet.js';

const $ = id => document.getElementById(id);
const app = $('app'), stage = $('stage'), sea = $('sea'), ink = $('ink');
const seaCtx = sea.getContext('2d', { alpha: false }), inkCtx = ink.getContext('2d');
let game, mode = 'load', from = 'title', last = 0, note = {}, muted = false, seed = '';

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('skerrylight.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('skerrylight.' + k, JSON.stringify(v)); } catch { } }
};
function text(el, s) { if (el.textContent !== s) el.textContent = s; }
function go(to, origin = from) { mode = to; from = origin; app.dataset.mode = to; app.dataset.from = origin; fit(); }

// ── picture ──
let image = null, detail = 1, slow = 0, frames = 0;
function fit() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h || !game) return;
  // How many game pixels to draw. Fewer on small screens, and fewer still if the device can't keep up.
  const base = Math.min(w > 700 ? 320 : 240, w) * detail, scale = Math.max(w / base, h / (base * 1.15));
  const pw = Math.max(80, Math.round(w / scale)), ph = Math.max(48, Math.round(h / scale));
  if (sea.width !== pw || sea.height !== ph || !image) { sea.width = pw; sea.height = ph; image = seaCtx.createImageData(pw, ph); game.Resize(pw, ph); }
  const dpr = Math.min(devicePixelRatio || 1, 3), iw = Math.round(w * dpr), ih = Math.round(h * dpr);
  if (ink.width !== iw || ink.height !== ih) { ink.width = iw; ink.height = ih; }
}
function blit(view, w, h) {
  if (!image || image.width !== w || image.height !== h) image = seaCtx.createImageData(w, h);
  view.copyTo(new Uint8Array(image.data.buffer)); seaCtx.putImageData(image, 0, 0);
}
function names(labels = []) {
  const dpr = ink.width / stage.clientWidth, k = ink.width / sea.width, size = Math.round((stage.clientWidth > 700 ? 16 : 14) * dpr), taken = [];
  inkCtx.clearRect(0, 0, ink.width, ink.height);
  if (mode !== 'play' && mode !== 'paused') return;
  inkCtx.font = `500 ${size}px "Pixelify Sans", monospace`; inkCtx.textBaseline = 'top'; inkCtx.lineJoin = 'round';
  for (const [x, y, s, c] of labels) {
    const w = inkCtx.measureText(s).width; let px = Math.min(Math.max(x * k - w / 2, 4 * dpr), ink.width - w - 4 * dpr), py = y * k + 3 * dpr;
    for (let i = 0; i < 4 && taken.some(t => px < t[0] + t[2] && t[0] < px + w && Math.abs(py - t[1]) < size); i++) py += size;
    taken.push([px, py, w]);
    inkCtx.strokeStyle = '#04060dcc'; inkCtx.lineWidth = 4 * dpr; inkCtx.strokeText(s, px, py);
    inkCtx.fillStyle = '#' + c.toString(16).padStart(6, '0'); inkCtx.fillText(s, px, py);
  }
}

// ── sound ──
let audio = null, master, waves = {}, swell = null;
function wake() {
  if (audio) { if (audio.state === 'suspended' && !muted) audio.resume().catch(() => { }); return; }
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = audio.createGain(); master.gain.value = muted ? 0 : 1; master.connect(audio.destination);
  // Make one sound at a time between frames, so that starting never stutters for long.
  const n = game.VoiceCount(); let i = 0;
  const step = () => {
    const name = game.VoiceName(i), f = new Float32Array(game.Voice(i).slice().buffer), b = audio.createBuffer(1, f.length, 22050);
    b.copyToChannel(f, 0); waves[name] = { b, pan: game.VoicePan(i) };
    if (name === 'sea') { swell = play('sea', true); }
    if (++i < n) setTimeout(step, 40);
  };
  setTimeout(step, 30);
}
function play(name, loop = false) {
  const w = waves[name]; if (!audio || !w || (muted && !loop)) return null;
  const s = audio.createBufferSource(); s.buffer = w.b; s.loop = loop;
  if (audio.createStereoPanner) { const p = audio.createStereoPanner(); p.pan.value = w.pan; s.connect(p).connect(master); } else s.connect(master);
  s.start(); return s;
}
function setMuted(m) {
  muted = m; store.set('muted', m); if (master) master.gain.value = m ? 0 : 1; if (!m) wake();
  for (const b of document.querySelectorAll('.sound')) b.textContent = m ? 'Sound off' : 'Sound on';
}

// ── what the keeper is told ──
const touch = matchMedia('(pointer: coarse)').matches;
const hints = [
  [9, 18, touch ? 'Drag anywhere to turn the lamp.' : 'Move the mouse, or use ← →, to turn the lamp.'],
  [18, 27, 'Hold a ship in the light until its lantern is bright, then find the next.'],
  [27, 36, touch ? 'The slider makes the beam wide or long. Close the shutter to save oil.' : 'Wheel or ↑ ↓ changes the beam. Click or space closes the shutter and saves oil.'],
  [36, 44, 'Bells are ships you cannot see. The horn makes every ship stop and answer.']];
let focusHeld = false;
function hud(n) {
  text($('clock'), n.clock); text($('souls'), String(n.souls)); text($('lost'), '✕'.repeat(n.lost) + '·'.repeat(3 - n.lost));
  const o = $('oil'); o.style.width = n.oil * 100 + '%'; o.className = n.oil < .2 ? 'low' : n.open ? '' : 'shut';
  text($('shutter'), n.oil <= 0 ? 'No oil' : n.open ? 'Close shutter' : 'Open shutter'); $('shutter').disabled = n.oil <= 0;
  text($('horns'), '●'.repeat(n.horns) + '○'.repeat(3 - n.horns)); $('horn').disabled = n.horns === 0;
  if (!focusHeld) $('focus').value = n.focus;
  const r = $('radio'), said = (n.morse ?? '') + '|' + (n.plain ?? '');
  if (r.dataset.said !== said) { r.dataset.said = said; r.replaceChildren(); if (n.morse) { const b = document.createElement('b'); b.textContent = n.morse; r.append(b, n.plain ?? ''); } }
  const hint = hints.find(h => n.t >= h[0] && n.t < h[1]), l = $('log'), urgent = n.log && n.tone > 0;
  text(l, urgent || !hint ? n.log ?? '' : hint[2]); l.className = urgent || !hint ? 't' + (n.tone ?? 0) : '';
}
function finish(n) {
  $('verdict').textContent = n.relieved ? 'The night goes on without you' : n.verdict;
  $('tally').textContent = n.relieved ? `${n.souls} souls home by ${n.clock}. Three ships lost.` : `Dawn. ${n.souls} of ${n.expected} souls home. ${['No ships', 'One ship', 'Two ships'][n.lost]} lost.`;
  $('gone').textContent = n.gone; $('marks').textContent = n.marks; $('copy').textContent = 'Copy result';
  const b = store.get('log', { nights: 0, dawns: 0, best: 0, on: '' }); b.nights++; if (!n.relieved) b.dawns++; if (n.souls > b.best) { b.best = n.souls; b.on = n.seed; } store.set('log', b);
  go('over', 'play');
}
function best() { const b = store.get('log', null); $('best').textContent = b ? `${b.nights} ${b.nights === 1 ? 'night' : 'nights'} kept, ${b.dawns} to dawn. Best: ${b.best} souls.` : ''; }

// ── moving between screens ──
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function start(name) { wake(); seed = game.Start(name, false); go('play', 'play'); document.activeElement?.blur(); }
function title() { game.Leave(); best(); go('title', 'title'); }
function pause() { if (mode !== 'play') return; game.Pause(true); game.Turn(0); game.FocusHold(0); go('paused', 'play'); audio?.suspend(); }
function resume() { game.Pause(false); go('play', 'play'); wake(); }

function wire() {
  $('tonight').textContent = `Tonight's watch, ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
  $('tonight').onclick = () => start(today()); $('another').onclick = $('next').onclick = () => start('');
  $('named').onsubmit = e => { e.preventDefault(); start($('name').value); };
  $('how').onclick = () => go('help', 'title'); $('helpdone').onclick = title;
  $('pause').onclick = pause; $('resume').onclick = resume; $('restart').onclick = $('again').onclick = () => start(seed); $('leave').onclick = $('home').onclick = title;
  $('shutter').onclick = () => game.Shutter(); $('horn').onclick = () => game.Horn();
  for (const b of document.querySelectorAll('.sound')) b.onclick = () => setMuted(!muted);
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(note.card); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = "Couldn't copy"; } };
  const f = $('focus'); f.oninput = () => game.FocusTo(+f.value); f.onpointerdown = () => focusHeld = true; f.onpointerup = f.onpointercancel = () => { focusHeld = false; f.blur(); };
  if (document.fullscreenEnabled && touch) $('full').onclick = async () => {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else { await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.('landscape'); } } catch { }
  }; else $('full').hidden = true;

  // Dragging counts anywhere that isn't a control, so a thumb can steer from below the sea.
  const aim = e => { const r = sea.getBoundingClientRect(); game.AimAt((e.clientX - r.left) / r.width * sea.width, (e.clientY - r.top) / r.height * sea.height); };
  let finger = null;
  app.addEventListener('pointerdown', e => {
    if (mode !== 'play' || e.target.closest('button,input,label')) return;
    if (e.pointerType === 'mouse') { if (e.button === 0) { aim(e); game.Shutter(); } } else if (finger === null) { finger = e.pointerId; aim(e); }
  });
  addEventListener('pointermove', e => { if (mode === 'play' && (e.pointerType === 'mouse' ? !focusHeld && !e.target.closest?.('#pad') : e.pointerId === finger)) aim(e); });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === finger) finger = null; });
  app.addEventListener('wheel', e => { if (mode === 'play') { e.preventDefault(); game.FocusBy(-Math.sign(e.deltaY) * Math.min(.08, Math.abs(e.deltaY) / 1200)); } }, { passive: false });
  app.addEventListener('contextmenu', e => e.preventDefault());

  const held = new Set(), turns = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }, focuses = { ArrowUp: 1, w: 1, ArrowDown: -1, s: -1 };
  const steer = () => { let t = 0, f = 0; for (const k of held) { t += turns[k] ?? 0; f += focuses[k] ?? 0; } game.Turn(Math.sign(t)); game.FocusHold(Math.sign(f)); };
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.id === 'name') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (mode === 'play') {
      if (k in turns || k in focuses) { e.preventDefault(); if (!held.has(k)) { held.add(k); steer(); } }
      else if (e.repeat) return;
      else if (k === ' ') { e.preventDefault(); game.Shutter(); } else if (k === 'h') game.Horn(); else if (k === 'p' || k === 'Escape') pause(); else if (k === 'm') setMuted(!muted);
    }
    else if (e.repeat) return;
    else if (mode === 'paused' && (k === 'p' || k === 'Escape')) resume();
    else if (mode === 'help' && k === 'Escape') title();
    else if (mode === 'title' && k === 'n') start('');
    else if (mode === 'over' && k === 'n') start(''); else if (mode === 'over' && k === 'r') start(seed);
  });
  addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (held.delete(k)) steer(); });
  addEventListener('blur', () => { if (held.size) { held.clear(); steer(); } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); audio?.suspend(); } else if (mode !== 'paused' && audio && !muted) audio.resume().catch(() => { }); });
  new ResizeObserver(fit).observe(stage);
}

function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden || now - last < 30) return;           // about 30 pictures a second, like the terminal
  const dt = last ? Math.min(.1, (now - last) / 1000) : 0; last = now;
  const t0 = performance.now(); note = JSON.parse(game.Frame(dt)); const took = performance.now() - t0;
  if (note.mode !== 'title') { if (mode === 'play') hud(note); for (const s of note.sounds) play(s); if (note.mode === 'over' && mode === 'play') finish(note); }
  names(note.labels);
  slow += (took - slow) * .1; if (++frames > 40 && slow > 20 && detail > .55) { detail *= .82; frames = 0; slow = 12; fit(); }
  self.skerrylight.ms = slow;
}

try {
  const rt = await dotnet.withModuleConfig({ onDownloadResourceProgress: (n, all) => { if (all) $('bar').value = n / all; } }).create();
  rt.setModuleImports('skerrylight', { blit });
  game = (await rt.getAssemblyExports(rt.getConfig().mainAssemblyName)).Web;
  const d = new Date(); game.Init(d.getFullYear(), d.getMonth() + 1, d.getDate());
  self.skerrylight = { game, ms: 0, waves, get note() { return note; }, get mode() { return mode; } };
  setMuted(store.get('muted', false)); wire(); title(); requestAnimationFrame(frame);
} catch (e) {
  console.error(e); $('bar').hidden = true; $('loading').textContent = "The lamp won't light. This browser couldn't start the game; try reloading, or open it in an up-to-date Chrome, Firefox or Safari.";
}
