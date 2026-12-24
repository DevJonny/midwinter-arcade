// ---------- Engine: pure rules, no drawing or sound ----------
const COLS = 9, ROWS = 8, CELLS = COLS * ROWS;
// species codes stored in a garden's cells
const EMPTY = 0, BELL = 1, FOX_A = 2, FOX_B = 3, SNAP_A = 4, SNAP_B = 5, MOON = 6, FERN = 7, HONEY = 8, STONE = 9;
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // up, right, down, left
const turnA = d => d ^ 1;      // leaning "/": right<->up, left<->down
const turnB = d => 3 - d;      // leaning "\": right<->down, left<->up
const pitchOf = cell => ROWS - 1 - Math.floor(cell / COLS); // 0 = lowest

// Lanterns sit just outside the grid. Index: 0-7 left, 8-15 right, 16-24 top, 25-33 bottom.
const EDGES = 2 * ROWS + 2 * COLS;
function edgeInfo(e) {
  if (e < ROWS) return { col: -1, row: e, dir: 1 };
  if (e < 2 * ROWS) return { col: COLS, row: e - ROWS, dir: 3 };
  if (e < 2 * ROWS + COLS) return { col: e - 2 * ROWS, row: -1, dir: 2 };
  return { col: e - 2 * ROWS - COLS, row: ROWS, dir: 0 };
}

class Sim {
  // cells: live array (edits show up at once). lanterns: edge indexes.
  // releases: beats at which every lantern lets a moth go; or every: a period.
  constructor({ cells, lanterns, releases = null, every = 16, life = Infinity }) {
    Object.assign(this, { cells, lanterns, releases, every, life });
    this.beat = -1; this.moths = []; this.nextId = 1;
    this.count = new Uint8Array(CELLS);   // moonflower visits
    this.flipped = new Uint8Array(CELLS); // snapdragon side
    this.due = [];                        // ferns that answer next beat
  }
  forget(cell) { this.count[cell] = this.flipped[cell] = 0; this.due = this.due.filter(c => c !== cell); }
  releasing(t) { return this.releases ? this.releases.includes(t) : t % this.every === 0; }
  step() {
    const t = ++this.beat, { cells } = this, rung = new Map(), here = new Map();
    const arrive = (cell, dir, id, age) => { const k = cell * 4 + dir; if (!here.has(k)) here.set(k, { cell, dir, id, age }); };
    for (const m of this.moths) {
      const x = m.cell % COLS + DX[m.dir], y = Math.floor(m.cell / COLS) + DY[m.dir];
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS || m.age >= this.life) continue;
      arrive(y * COLS + x, m.dir, m.id, m.age + 1);
    }
    if (this.releasing(t)) for (const e of this.lanterns) {
      const i = edgeInfo(e); arrive((i.row + DY[i.dir]) * COLS + i.col + DX[i.dir], i.dir, this.nextId++, 0);
    }
    const touched = [], out = [];
    for (const k of [...here.keys()].sort((a, b) => a - b)) {
      const m = here.get(k), c = m.cell, s = cells[c];
      let d = m.dir;
      if (s) touched.push(c);
      if (s === BELL) rung.set(c, s);
      else if (s === FOX_A || s === FOX_B) { rung.set(c, s); d = s === FOX_A ? turnA(d) : turnB(d); }
      else if (s === SNAP_A || s === SNAP_B) {
        rung.set(c, s); d = (s === SNAP_A) !== !!this.flipped[c] ? turnA(d) : turnB(d); this.flipped[c] ^= 1;
      } else if (s === MOON) { if (++this.count[c] >= 3) { this.count[c] = 0; rung.set(c, s); d = (d + 2) % 4; } }
      else if (s === HONEY) { rung.set(c, s); out.push({ cell: c, dir: (d + 3) % 4, id: this.nextId++, age: m.age }); d = (d + 1) % 4; }
      else if (s === STONE) d = (d + 2) % 4;
      out.push({ cell: c, dir: d, id: m.id, age: m.age });
    }
    const notes = [...rung].map(([cell, species]) => ({ cell, species, pitch: pitchOf(cell) }));
    for (const c of this.due) if (cells[c] === FERN) notes.push({ cell: c, species: FERN, pitch: pitchOf(c) });
    this.due = [];
    for (const c of rung.keys()) for (const n of neighbours(c)) if (cells[n] === FERN && !this.due.includes(n)) this.due.push(n);
    // moths going the same way from the same plant become one
    const seen = new Set();
    this.moths = out.filter(m => { const k = m.cell * 4 + m.dir; if (seen.has(k)) return false; seen.add(k); return true; });
    return { beat: t, notes, touched, moths: this.moths.map(m => ({ ...m })) };
  }
}
function neighbours(c) {
  const x = c % COLS, n = [];
  if (c >= COLS) n.push(c - COLS); if (x < COLS - 1) n.push(c + 1);
  if (c < CELLS - COLS) n.push(c + COLS); if (x) n.push(c - 1);
  return n;
}
// The tune a garden plays: one bitmask of pitches per beat.
function tuneOf(garden, beats) {
  const sim = new Sim(garden), tune = [];
  for (let t = 0; t < beats; t++) tune.push(sim.step().notes.reduce((m, n) => m | 1 << n.pitch, 0));
  return tune;
}
