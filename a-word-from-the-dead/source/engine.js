// The deal, and nothing else: no page, no clock. The tests and the simulation use this same file.
const pick = (a, rnd) => a[Math.floor(rnd() * a.length)];
const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const roundsFor = n => n <= 4 ? 4 : 3;
// How many of the living hold a word that fits, on average, each round. More means a safer ghost.
const FOG = { 3: 1, 4: 1, 5: 2, 6: 2, 7: 2.33, 8: 2.33 };
// Five or more at the table get a second go at pointing.
const goesFor = n => n <= 4 ? 1 : 2;
const fogFor = (n, nudge = 0) => Math.max(0.75, Math.min((n - 1) * (roundsFor(n) - 1) / roundsFor(n), FOG[n] + nudge * (n - 1) * 0.12));
// Who fits, round by round. Promise made in the rules: only the haunted player fits every time.
function fitPlan(n, haunted, rounds, fog, rnd) {
  const living = [...Array(n).keys()].filter(i => i !== haunted), used = Array(n).fill(0);
  const total = Math.round(fog * rounds), per = Array(rounds).fill(Math.floor(total / rounds));
  shuffle([...per.keys()], rnd).slice(0, total % rounds).forEach(r => per[r]++);
  const plan = per.map(k => {
    // prefer whoever has fitted least, loosely, so suspicion spreads but not evenly
    const row = Array(n).fill(false); row[haunted] = true;
    living.filter(i => used[i] < rounds - 1).map(i => [used[i] * 0.35 + rnd(), i]).sort((a, b) => a[0] - b[0])
      .slice(0, k).forEach(([, i]) => { row[i] = true; used[i]++; });
    return row;
  });
  return plan;
}
// cats: the category of each round's clue. Returns words[round][player].
function deal(n, cats, rnd, nudge = 0, haunted = Math.floor(rnd() * n), stale = new Set()) {
  const plan = fitPlan(n, haunted, cats.length, fogFor(n, nudge), rnd), used = new Set(), all = Object.keys(WORDS);
  const words = cats.map((cat, r) => {
    const yes = shuffle(all.filter(w => fits(w, cat)), rnd), no = shuffle(all.filter(w => !fits(w, cat) && !arguable(w, cat)), rnd);
    // not two of the same obvious sort in the not-fitting pile: take words that nobody has seen lately first
    const take = pool => { const w = pool.find(w => !used.has(w) && !stale.has(w)) || pool.find(w => !used.has(w)); used.add(w); return w; };
    const row = Array(n);
    shuffle([...row.keys()], rnd).forEach(i => { row[i] = take(plan[r][i] ? yes : no); });
    return row;
  });
  return { haunted, words, plan };
}
