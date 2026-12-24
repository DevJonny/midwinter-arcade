// All sound is made here, from oscillators and noise. Works on a live or an offline audio context.
function Sound(ac) {
  const master = ac.createGain(), comp = ac.createDynamicsCompressor(), sfx = ac.createGain(), mus = ac.createGain(), musLP = ac.createBiquadFilter();
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -5; lim.knee.value = 2; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08; const pre = ac.createGain(); pre.gain.value = 1.7;
  master.gain.value = .8; comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .18;
  musLP.type = 'lowpass'; musLP.frequency.value = 9000; mus.gain.value = .75; sfx.gain.value = 1;
  sfx.connect(comp); mus.connect(musLP).connect(comp); comp.connect(pre).connect(lim).connect(master).connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  // the lake as a room: long, dark, with the odd springy ring that real ice has
  const ir = ac.createBuffer(2, ac.sampleRate * 2.4, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; lp += ((Math.random() * 2 - 1) - lp) * (.5 * Math.exp(-t * 2) + .06); d[i] = lp * Math.exp(-t * 2.6) * .55; } }
  const verb = ac.createConvolver(); verb.buffer = ir; const vg = ac.createGain(); vg.gain.value = .5; verb.connect(vg).connect(comp);
  const pan = x => { const p = ac.createStereoPanner(); p.pan.value = Math.max(-.8, Math.min(.8, ((x === undefined ? 560 : x) - 560) / 620)); return p; };
  const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  function tone(t, type, f0, f1, a, v, d, x, wet, bus, curve) {
    const o = ac.createOscillator(), g = ac.createGain(), p = pan(x); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + (curve || a + d)); env(g, t, a, v, d);
    o.connect(g).connect(p); p.connect(bus || sfx); if (wet) { const w = ac.createGain(); w.gain.value = wet; p.connect(w).connect(verb); } o.start(t); o.stop(t + a + d + .05); return o;
  }
  function hush(t, type, f0, f1, q, a, v, d, x, wet, bus) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), p = pan(x); s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, t, a, v, d);
    s.connect(f).connect(g).connect(p); p.connect(bus || sfx); if (wet) { const w = ac.createGain(); w.gain.value = wet; p.connect(w).connect(verb); } s.start(t, Math.random()); s.stop(t + a + d + .05);
  }
  // skate hiss, always running, shaped by speed and turning
  const gl = ac.createBufferSource(), gf = ac.createBiquadFilter(), gg = ac.createGain(); gl.buffer = noise; gl.loop = true; gf.type = 'bandpass'; gf.Q.value = .9; gf.frequency.value = 1500; gg.gain.value = 0; gl.connect(gf).connect(gg).connect(sfx); gl.start();
  const P = [293.7, 349.2, 392, 440, 523.3, 587.3, 698.5, 784, 880, 1046.5, 1174.7, 1396.9];
  const A = {
    ac, master, mus,
    glide(speed, turn, wet, on) { const t = A.now(); gg.gain.setTargetAtTime(on ? Math.min(1, speed / 268) * (.035 + .05 * turn) + (wet ? .09 : 0) : 0, t, .04); gf.frequency.setTargetAtTime(wet ? 700 : 1300 + speed * 5 + turn * 1500, t, .05); },
    close(x, area, n, t = A.now()) {                     // the crack, then the lake singing: a falling chirp, deeper for bigger pieces
      const big = Math.min(1, Math.sqrt(area) / 60), v = .5 + .5 * big;
      hush(t, 'highpass', 2600, 1200, .7, .001, .55 * v, .05, x, .5); hush(t + .035, 'bandpass', 3800, 900, 1.5, .001, .4 * v, .09, x, .4);
      for (let i = 0; i < 3 + big * 4; i++) hush(t + .05 + Math.random() * .28, 'bandpass', 2000 + Math.random() * 4000, 1500, 3, .001, .22 * v, .025, x, .4);
      tone(t, 'sine', 3800, 130 - 60 * big, .002, .30 * v, .28 + .35 * big, x, 1.1, null, .16 + .22 * big);
      if (n) for (let i = 0; i < Math.min(n, 6); i++) tone(t + .06 + i * .065, 'triangle', P[i * 2], P[i * 2], .004, .17, .35, x, .7);
      if (n > 1) tone(t, 'sine', 95, 38, .003, .5, .45, x, .2);
    },
    sink(x, area, n, t = A.now()) { const big = Math.min(1, Math.sqrt(area) / 60); tone(t, 'sine', 120, 34, .02, .28 + .3 * big, .8, x, .3); hush(t, 'lowpass', 1500, 160, .6, .06, .30 + .2 * big, .9, x, .3); for (let i = 0; i < 4 + big * 9; i++) { const f = 180 + Math.random() * 380; tone(t + .15 + Math.random() * .9, 'sine', f, f * 2.1, .008, .07, .07, x, .3); } },
    gulp(x, t = A.now()) { hush(t, 'bandpass', 900, 350, 1, .01, 0.51, .22, x, .3); tone(t, 'sine', 260, 90, .01, 0.34, .18, x, .2); },
    spark(x, n, t = A.now()) { const f = P[Math.min(n - 1, P.length - 1)] * 2; tone(t, 'sine', f, f, .003, 0.285, .4, x, .6); tone(t, 'triangle', f * 2, f * 2, .002, 0.095, .16, x, .5); },
    leap(x, t = A.now()) { hush(t, 'bandpass', 500, 2600, 1.2, .05, 0.78, .2, x, .2); tone(t, 'triangle', 220, 520, .01, 0.36, .2, x, .2); },
    touch(x, t = A.now()) { hush(t, 'bandpass', 2400, 900, 1, .001, 0.34, .06, x, .3); tone(t, 'sine', 160, 70, .002, 0.374, .1, x); },
    hurt(x, t = A.now()) { hush(t, 'highpass', 5000, 1200, .5, .002, .42, .4, x, .3); tone(t, 'sawtooth', 210, 60, .002, .24, .28, x, .2); tone(t, 'sine', 90, 40, .002, .5, .25, x); },
    hiss(x, t = A.now()) { hush(t, 'highpass', 6500, 2600, .4, .015, .26, .35, x, .2); },
    pounce(x, t = A.now()) { hush(t, 'bandpass', 700, 2200, 2, .03, 0.924, .22, x, .2); tone(t, 'triangle', 900, 1500, .008, 0.378, .09, x, .3); },
    crouch(x, t = A.now()) { tone(t, 'triangle', 760, 640, .02, 0.312, .1, x, .4); tone(t + .13, 'triangle', 820, 660, .02, 0.312, .12, x, .4); },
    howl(n, t = A.now()) { for (let i = 0; i < Math.min(3, n); i++) { const f = 300 + i * 47, s = t + i * .34, x = 200 + 360 * i, o = ac.createOscillator(), g = ac.createGain(), b = ac.createBiquadFilter(), l = ac.createOscillator(), lg = ac.createGain(), p = pan(x); o.type = 'sawtooth'; b.type = 'lowpass'; b.frequency.value = 900; b.Q.value = 3; o.frequency.setValueAtTime(f * .7, s); o.frequency.linearRampToValueAtTime(f * 1.35, s + .35); o.frequency.setValueAtTime(f * 1.35, s + .9); o.frequency.linearRampToValueAtTime(f * .85, s + 1.6); l.frequency.value = 5.2; lg.gain.value = 5; l.connect(lg).connect(o.frequency); g.gain.setValueAtTime(.0001, s); g.gain.linearRampToValueAtTime(.09, s + .3); g.gain.setValueAtTime(.09, s + 1); g.gain.linearRampToValueAtTime(.0001, s + 1.7); o.connect(b).connect(g).connect(p); p.connect(sfx); const w = ac.createGain(); w.gain.value = 1; p.connect(w).connect(verb); o.start(s); l.start(s); o.stop(s + 1.8); l.stop(s + 1.8); } },
    rime(t = A.now()) { [1174.7, 1244.5, 1760, 2489].forEach((f, i) => tone(t + i * .09, 'sine', f, f * .985, .02, 0.084, 1.4, 700, 1)); },
    rise(x, t = A.now()) { for (let i = 0; i < 7; i++) { const f = 140 + i * 45; tone(t + i * .065, 'sine', f, f * 1.8, .01, 0.299, .07, x, .3); } },
    breach(x, t = A.now()) { hush(t, 'bandpass', 600, 2400, .7, .01, 0.7, .4, x, .4); tone(t, 'sine', 110, 260, .01, 0.42, .2, x, .2); },
    rear(x, t = A.now()) { const o = tone(t, 'sawtooth', 85, 62, .12, .26, .6, x, .4); const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 27; lg.gain.value = 22; l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + .8); hush(t, 'bandpass', 420, 300, 1.4, .12, .24, .55, x, .4); },
    slam(x, t = A.now()) { tone(t, 'sine', 100, 28, .002, .8, .6, x, .4); A.close(x, 2500, 0, t + .01); },
    out(t = A.now()) { hush(t, 'highpass', 7000, 900, .4, .01, .5, 1.5, 560, .6); [440, 349.2, 293.7, 220].forEach((f, i) => tone(t + .15 + i * .2, 'triangle', f, f * .99, .01, .18, .8, 560, .9)); },
    dawn(t = A.now()) { [293.7, 370, 440, 587.3, 740, 880, 1174.7].forEach((f, i) => { tone(t + i * .16, 'triangle', f, f, .02, .16, 2.2, 300 + i * 80, .9); }); tone(t, 'sine', 73.4, 73.4, .3, .3, 3.5, 560, .4); },
    // music: layers come in with danger. pos counts sixteenths
    now: () => ac.currentTime, pos: 0, next: 0, level: 0,
    music(now, level, heat) {
      A.level += (level - A.level) * .02; const L = A.level, six = 60 / (104 + 22 * L) / 4;
      musLP.frequency.setTargetAtTime(A.duck > now ? 420 : 900 + 8000 * Math.min(1, heat * 1.4), now, .05);
      if (A.next < now) A.next = now + .03;
      while (A.next < now + .16) { step(A.next, A.pos, L, six, heat); A.pos++; A.next += six; }
    },
    duck: 0,
  };
  const ROOT = [73.42, 58.27, 87.31, 65.41, 73.42, 58.27, 49, 55], TRI = [[1, 1.189, 1.498, 2], [1, 1.26, 1.498, 2], [1, 1.26, 1.498, 2], [1, 1.26, 1.498, 2], [1, 1.189, 1.498, 2], [1, 1.26, 1.498, 2], [1, 1.189, 1.498, 2], [1, 1.26, 1.498, 2]], ARP = [0, 2, 3, 1, 2, 3, 2, 1, 0, 2, 3, 2, 1, 3, 2, 0];
  function step(t, pos, L, six, heat) {
    const s = pos % 16, bar = (pos >> 4) % 8, r = ROOT[bar], ch = TRI[bar];
    if (s === 0) for (let i = 0; i < 3; i++) tone(t, 'triangle', r * 2 * ch[i], r * 2 * ch[i], .5, .07, six * 15, 360 + i * 200, .5, mus);
    if (L > .12 && s % 4 === 0) tone(t, 'sine', 125, 42, .002, .42, .2, 560, 0, mus, .07);
    if (heat < .3 && (s === 0 || s === 3)) tone(t, 'sine', 70, 38, .004, .8, .16, 560, 0, mus);
    if (L > .22 && (s % 2 === 0) && !(s === 6 || s === 14 && bar % 2)) tone(t, 'sawtooth', r, r, .004, .13, six * 1.3, 560, 0, mus);
    if (L > .4 && s % 4 === 2) hush(t, 'highpass', 7500, 6500, .5, .001, .09, .05, 640, 0, mus);
    if (L > .55 && (s === 4 || s === 12)) hush(t, 'bandpass', 1900, 1300, .8, .001, .2, .13, 500, .3, mus);
    if (L > .3 && (L > .65 || s % 2 === 0)) { const f = r * 4 * ch[ARP[s]] * (bar > 3 && s > 7 ? 2 : 1); tone(t, 'triangle', f, f, .003, .085, .16, 420 + (s % 4) * 90, .35, mus); }
  }
  return A;
}
if (typeof window !== 'undefined') window.Sound = Sound;
