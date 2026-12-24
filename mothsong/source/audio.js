// ---------- Sound: every note is synthesised here ----------
// Four five-note scales with no semitone or tritone in them, so any plants may sound together.
const SCALES = [
  { name: 'Bright', steps: [0, 2, 4, 7, 9] },
  { name: 'Open', steps: [0, 2, 5, 7, 10] },
  { name: 'Dusky', steps: [0, 3, 5, 7, 10] },
  { name: 'Still', steps: [0, 2, 5, 7, 9] },
];
const ROOT = 60;
const midiOf = (pitch, scale) => ROOT + 12 * Math.floor(pitch / 5) + SCALES[scale].steps[pitch % 5];
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// partials: [ratio, level, decay seconds, wave]. Whole-number ratios only, so timbres stay in tune.
const VOICES = {
  [BELL]:   { trim: 0.93, attack: .004, partials: [[1, .6, 1.5], [2, .28, .9], [3, .16, .5], [5, .06, .22]], wet: .5 },
  [FOX_A]:  { trim: 1.1, attack: .003, partials: [[1, .8, .75], [3, .12, .16], [6, .05, .07]], wet: .32 },
  [SNAP_A]: { trim: 2, attack: .002, partials: [[1, .7, .42, 'triangle'], [4, .2, .12]], wet: .28 },
  [MOON]:   { trim: 0.65, attack: .05, partials: [[.5, .55, 2.6], [1, .5, 2.2], [1.5, .1, 1.6], [2, .14, 1.2]], wet: .7 },
  [FERN]:   { trim: 1.3, attack: .035, partials: [[1, .5, .7], [2, .12, .45]], wet: .75 },
  [HONEY]:  { trim: 1.1, attack: .004, partials: [[1, .4, 1.1], [1.004, .4, 1.1], [2, .22, .6], [4, .06, .25]], wet: .45 },
  star:     { trim: 1.25, attack: .003, partials: [[2, .5, 1], [4, .12, .4], [6, .05, .15]], wet: .6 },
};
VOICES[FOX_B] = VOICES[FOX_A]; VOICES[SNAP_B] = VOICES[SNAP_A];

class Synth {
  constructor(ctx) {
    this.ctx = ctx;
    const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(.8); this.dry = g(1); this.wet = g(.55); this.air = g(0);
    const room = ctx.createConvolver(), tone = ctx.createBiquadFilter(), limit = ctx.createDynamicsCompressor();
    room.buffer = this.impulse(2.4); tone.type = 'lowpass'; tone.frequency.value = 3800;
    limit.threshold.value = -9; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = .003; limit.release.value = .18;
    this.wet.connect(room).connect(tone).connect(this.master);
    this.dry.connect(this.master); this.air.connect(this.master);
    this.master.connect(limit).connect(ctx.destination);
  }
  impulse(sec) {
    const { ctx } = this, n = ctx.sampleRate * sec | 0, buf = ctx.createBuffer(2, n, ctx.sampleRate);
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = rnd() * (1 - i / n) ** 3.2 * Math.min(1, i / 400); }
    return buf;
  }
  // n: how many notes share this beat, so chords are no louder than single notes
  note(voice, midi, when, { n = 1, pan = 0, level = 1 } = {}) {
    const { ctx } = this, v = VOICES[voice], out = ctx.createGain(), p = ctx.createStereoPanner(), send = ctx.createGain();
    out.gain.value = .3 * v.trim * level / Math.sqrt(n); p.pan.value = pan; send.gain.value = v.wet;
    out.connect(p); p.connect(this.dry); p.connect(send).connect(this.wet);
    let last;
    for (const [ratio, amp, decay, wave] of v.partials) {
      const o = ctx.createOscillator(), e = ctx.createGain(), f = hz(midi) * ratio;
      if (f > 9000) continue;
      o.type = wave || 'sine'; o.frequency.value = f;
      e.gain.setValueAtTime(0, when);
      e.gain.linearRampToValueAtTime(amp, when + v.attack);
      e.gain.setTargetAtTime(0, when + v.attack, decay / 3);
      o.connect(e).connect(out); o.start(when); o.stop(when + v.attack + decay * 2.4);
      if (!last || decay > last.d) last = { o, d: decay };
    }
    last.o.onended = () => { out.disconnect(); p.disconnect(); send.disconnect(); };
  }
  // a very quiet root and fifth under everything, plus slow wind
  startAir() {
    if (this.airOn) return; this.airOn = true;
    const { ctx } = this;
    for (const [midi, amp, rate] of [[ROOT - 24, .016, .07], [ROOT - 12, .01, .05], [ROOT - 5, .005, .083]]) {
      const o = ctx.createOscillator(), e = ctx.createGain(), l = ctx.createOscillator(), d = ctx.createGain();
      o.frequency.value = hz(midi); e.gain.value = amp; l.frequency.value = rate; d.gain.value = amp * .5;
      l.connect(d).connect(e.gain); o.connect(e).connect(this.air); o.start(); l.start();
    }
    const n = ctx.sampleRate * 6 | 0, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    let y = 0, seed = 11; for (let i = 0; i < n; i++) { seed = seed * 16807 % 2147483647; y += .02 * (seed / 1073741824 - 1 - y); d[i] = y; }
    for (let i = 0, f = ctx.sampleRate * .5 | 0; i < f; i++) d[i] = d[i] * i / f + d[n - f + i] * (1 - i / f);
    const w = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), e = ctx.createGain();
    w.buffer = buf; w.loop = true; w.loopEnd = 5.5; bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = .5; e.gain.value = .012;
    w.connect(bp).connect(e).connect(this.air); w.start();
  }
  setAir(on, now = this.ctx.currentTime) { if (on) this.startAir(); this.air.gain.setTargetAtTime(on ? .4 : 0, now, .8); }
}
// One beat of the garden as sound. Same-pitch notes stay separate voices; pan follows the column.
function playBeat(synth, frame, scale, time) {
  for (const s of frame.notes) synth.note(s.species, midiOf(s.pitch, scale), time, { n: frame.notes.length, pan: ((s.cell % COLS) / (COLS - 1) - .5) * .9 });
}
