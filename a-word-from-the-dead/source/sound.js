// Everything is made here from oscillators and noise. Nothing private ever makes a sound.
const Sound = (() => {
  let ac, out, on = true, bed;
  const start = () => { if (ac || !on) { ac && ac.resume(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    out = ac.createGain(); out.gain.value = .7; const c = ac.createDynamicsCompressor(); out.connect(c); c.connect(ac.destination); };
  const tone = (f, at, len, vol, type = 'sine', to = f) => { if (!ac) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(.02, len / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .05); };
  const noise = (at, len, vol, freq, q = 1, type = 'bandpass') => { if (!ac) return; const t = ac.currentTime + at, b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.connect(f).connect(g).connect(out); s.start(t); };
  const knock = at => { noise(at, .09, 1.6, 420, 2); tone(150, at, .16, .5, 'sine', 70); };
  const bell = (at, f = 660, v = .16) => [1, 2.01, 2.76, 5.4].forEach((m, i) => tone(f * m, at, 2.4 / (i + 1), v / (i + 1)));
  return {
    start, on: () => on, toggle() { on = !on; if (!on && ac) ac.suspend(); else start(); return on; },
    next() { noise(0, .05, .5, 1800, 1); }, question() { bell(0, 523); }, knocks() { [0, .32, .64].forEach(knock); },
    clue() { knock(0); knock(.35); tone(196, .7, 2.2, .08, 'triangle', 185); tone(233, .7, 2.2, .06, 'triangle', 220); },
    tick(i) { knock(0); tone(110 + i * 20, 0, .4, .2); }, point() { knock(0); noise(0, .5, .7, 200, .7, 'lowpass'); [98, 146, 196, 247].forEach(f => tone(f, 0, 1.4, .1, 'sawtooth')); },
    alive() { [392, 370, 349, 330].forEach((f, i) => tone(f, i * .22, i === 3 ? .9 : .2, .1, 'square', f * .98)); },
    dark() { tone(60, 0, 3, .5, 'sine', 42); noise(0, 2.6, .35, 700, 3); }, living() { [523, 659, 784, 1047].forEach((f, i) => bell(i * .13, f, .1)); },
    dead() { [220, 262, 311, 370].forEach((f, i) => { tone(f, i * .09, 3.2, .09, 'triangle', f * .97); tone(f * 1.01, i * .09, 3.2, .06, 'sine', f * .96); }); },
  };
})();
