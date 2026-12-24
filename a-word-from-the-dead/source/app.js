const $ = s => document.querySelector(s), rnd = () => Math.random(), KEY = 'a-word-from-the-dead', NUM = ['no', 'one', 'two', 'three', 'four'];
const fresh = () => ({ phase: 'title', people: [], nudge: 0, won: { living: 0, dead: 0 }, ghosts: [], asked: [], stale: [], ruled: false, g: null });
let S = fresh();
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.won) S = { ...S, ...s }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };
let resume = S.g && !['title', 'names', 'reveal'].includes(S.phase) ? S.phase : null; S.phase = 'title';
const G = () => S.g, nm = i => esc(S.people[i].n), ghost = () => GHOSTS[G().ghost], clue = r => ghost().c[G().clues[r]];
const line = (k, salt) => LINES[k][(G().salt + salt) % LINES[k].length];
// a fresh list, without repeats until everything has been used
const unused = (list, used, k) => { let free = list.map((_, i) => i).filter(i => !used.includes(i)); if (free.length < k) { used.length = 0; free = list.map((_, i) => i); } const got = shuffle(free, rnd).slice(0, k); used.push(...got); return got; };

function newGame(keep) {
  const n = S.people.length, R = roundsFor(n);
  const gi = keep ? G().ghost : unused(GHOSTS, S.ghosts, 1)[0];
  const clues = shuffle([0, 1, 2, 3], rnd).slice(0, R).sort();
  const d = deal(n, clues.map(k => GHOSTS[gi].c[k][0]), rnd, S.nudge, undefined, new Set(S.stale));
  S.stale = S.stale.concat(d.words.flat()).slice(-90);
  S.g = { ghost: gi, clues, haunted: d.haunted, words: d.words, qs: unused(QUESTIONS, S.asked, R), r: 0, i: 0, first: Math.floor(rnd() * n), salt: Math.floor(rnd() * 9999), out: [], clear: [], tie: 0, goes: goesFor(n), last: null, result: null };
}
const seats = () => { const n = S.people.length, a = []; for (let k = 0; k < n; k++) { const i = (G().first + G().r + k) % n; if (!G().out.includes(i)) a.push(i); } return a; };
const present = () => S.people.map((_, i) => i).filter(i => !G().out.includes(i));
const R = () => G().clues.length;
const obit = (words, upto = R(), extra = '') => `<div class="paper"><h3>${ghost().n}</h3><p class="d">${ghost().d}</p><p>${ghost().i}</p>${G().clues.slice(0, upto).map((_, r) => {
  const [cat, t] = clue(r), w = words && words[r], isNew = !words && r === upto - 1;
  return `<p class="${isNew ? 'new' : ''}">${t.replace(/\{_?\}/, m => w ? `<span class="fill">${m === '{}' ? withArticle(w) : w}</span>` : '<span class="gap"></span>')}${!words && !isNew ? ` <span class="cat">(${CATS[cat][1]})</span>` : ''}</p>`; }).join('')}${extra}</div>`;

let seen = 0, holdAt = 0, peek = null, timers = [], alt = null;
const wait = (f, ms) => timers.push(setTimeout(f, ms));
const btn = (label, act, main, cls = '') => `<button type="button" class="b ${main ? '' : 'q'} ${cls}" data-act="${act}" ${main ? 'data-main' : ''}>${label}</button>`;
const secret = (p, done) => {
  const g = G(), w = g.words[g.r][p], h = p === g.haunted, [cat, t] = clue(g.r);
  return `<p class="rnd">Question ${g.r + 1} of ${R()}: ${QUESTIONS[g.qs[g.r]]}</p><h2>This is for ${nm(p)}</h2><p class="dim">${line('pass', p + g.r * 3)}</p>
  <div id="card" role="button" tabindex="0" aria-label="Hold to see your card"><div id="back"><p class="big">${nm(p)}</p><p>Turn the screen towards you.<br>Then press here and hold, or hold the space bar.</p><p>It hides again when you let go.</p></div>
  <div id="face"><p class="st">${h ? LINES.haunt : line('alive', p * 3 + g.r)}</p><p>Hide this word in your answer:</p><p class="word">${w}</p>
  <p class="tp">${h ? `Afterwards they will all see this: “${t.replace(/\{_?\}/, '______')}” So they will be looking for ${CATS[cat][1]}.` : `${line('tip', p + g.r * 4)} ${g.r ? 'Your word may fit the next clue, or it may not. You are alive either way.' : 'One other person here is haunted, and will be trying to look like you.'}`}</p></div></div>
  <button type="button" class="b" id="done" data-act="${done[1]}" ${seen > 900 ? '' : 'disabled'}>${done[0]}</button>`;
};
const SCREENS = {
  title: () => ['', `<h1>A Word from the Dead</h1><p>A séance for three to eight people and one laptop. About fifteen minutes. No experience of dying necessary.</p><div class="row">${resume ? btn('Carry on with the séance', 'resume', 1) + btn('Start again', 'names') : btn('Take your seats', 'names', 1)}</div>`],
  names: () => ['none', `<h2>Who is at the table?</h2><p>Go round in the order you are sitting. Click a face to change it.</p><div id="seats">${Array.from({ length: 8 }, (_, i) => { const p = S.people[i] || { n: '', k: i }; return `<div class="seat ${p.n ? '' : 'empty'}"><button type="button" data-act="face" data-i="${i}" data-k="${p.k}" aria-label="Change face ${i + 1}">${portrait(p.k)}</button><input id="n${i}" maxlength="12" autocomplete="off" spellcheck="false" aria-label="Name ${i + 1}" placeholder="${i < 3 ? 'Name' : 'Empty chair'}" value="${esc(p.n)}"></div>`; }).join('')}</div><p id="why" class="say" role="status"></p>${btn('Light the candle', 'seated', 1)}`],
  rules: () => ['small', `<h2>${nm(0)}, read this out</h2><ol><li><b>One of you is haunted.</b>A dead person is speaking through somebody at this table. Only that person will know.</li>
    <li><b>Everybody hides a word.</b>I ask a question. The laptop goes round and shows each of you a secret word. Then answer out loud, as yourself, in two or three sentences, with your word in there somewhere.</li>
    <li><b>The dead give themselves away.</b>Next you see a line of the dead person’s obituary with a word missing. The haunted player’s word fits every gap. Nobody else’s does, though some will fit once or twice.</li>
    <li><b>Then you point.</b>After ${NUM[roundsFor(S.people.length)]} questions, point at somebody. ${goesFor(S.people.length) > 1 ? 'You get two goes.' : 'You get one go.'} Catch the haunted one and the living win. You may lie about your word. Never show anybody your screen.</li></ol>${btn('We understand, more or less', 'meet', 1)}`],
  meet: () => ['small', `<p class="say">Somebody has joined us.</p>${obit(null, 0)}<p>That is all we have of the obituary. The rest has been torn off.</p>${btn('Ask the first question', 'question', 1)}`],
  question: () => ['', `<p class="rnd">Question ${G().r + 1} of ${R()}</p><h2>${QUESTIONS[G().qs[G().r]]}</h2><p>Have a think. True or invented, but do not answer yet.</p>${btn(`Hand the laptop to ${nm(seats()[0])}`, 'pass', 1)}`],
  pass: () => { const o = seats(), nx = o[G().i + 1]; return ['none secret', secret(o[G().i], nx === undefined ? ['Got it. Put me back in the middle', 'gotit'] : [`Got it. Pass to ${nm(nx)}`, 'gotit'])]; },
  peek: () => ['none secret', secret(peek, ['Got it. Put me back', 'unpeek'])],
  speak: () => { const o = seats(), p = o[G().i], nx = o[G().i + 1]; return ['', `<p class="rnd">Everybody listen. One of these answers has a dead person in it.</p><h2>${QUESTIONS[G().qs[G().r]]}</h2><p class="say" id="slow">${nm(p)}, two or three sentences, please.</p>${btn(nx === undefined ? 'What do the dead say?' : `Thank you. ${nm(nx)} next`, 'spoke', 1)}`]; },
  clue: () => { const g = G(), o = seats(), last = g.r === R() - 1; return ['small', `${obit(null, g.r + 1)}<p class="kind">Who said <em>${CATS[clue(g.r)[0]][1]}</em>?</p><p class="dim">${nm(o[(g.r + 1) % o.length])}, read that out ${line('voice', g.r * 5)}.${g.r < 3 ? ' ' + line('talk', g.r) : ''}</p><div class="row">${btn(last ? 'We are ready to point' : 'Next question', last ? 'topoint' : 'nextq', 1)}${!last && g.r > 0 ? btn('We already know. Point now', 'topoint') : ''}</div>`]; },
  point: () => { const g = G(); return ['', `<p class="rnd">${g.goes > 1 ? 'You have two goes.' : g.clear.length || g.wasted ? 'This is your last go.' : 'You have one go.'}</p><h2>${g.tie ? 'A tie. Argue about it, then point again, only at those two or three.' : 'On three, everybody point at the haunted one'}</h2><p>One arm each. You may not point at yourself, however guilty you feel.</p>${btn('Count us in', 'count', 1)}`]; },
  count: () => ['dark none', `<p class="big" id="num">3</p>`],
  tally: () => ['pickable', `<h2>Who got the most fingers?</h2><p>Click on the poor thing.</p><div class="row">${present().filter(i => !G().clear.includes(i)).map(i => `<button type="button" class="b" data-act="acc" data-i="${i}">${nm(i)}</button>`).join('')}${btn(G().tie ? 'Still a tie' : 'It is a tie', 'tie')}</div>`],
  hung: () => ['', `<h2>The dead do enjoy a hung jury</h2><p>That was one of your goes, and nobody has been cleared.</p>${btn('Point again', 'topoint', 1)}`],
  wrong: () => ['', `<h2>${nm(G().last)} ${line('wrong', G().last)}</h2><p>One of you is still haunted. Talk it over. Whose words have you not heard about?</p>${btn('Point again', 'topoint', 1)}`],
  dark: () => ['dark', `<p class="big" style="font-size:2em">Is there anybody there?</p>`],
  reveal: () => { const g = G(), dead = g.result === 'dead', h = g.haunted, who = alt === null ? h : alt;
    const head = g.result === 'left' ? (g.out.includes(h) ? `The dead left with ${nm(h)}` : `It was ${nm(h)}, for what it is worth`) : dead ? `It was ${nm(h)} all along` : `You found them. It was ${nm(h)}`;
    const sub = g.result === 'left' ? 'There are not enough of you to go on with this one. Shuffle up and start another.' : dead ? `${g.last !== null ? `${nm(g.last)} ${line('wrong', g.last)} ` : ''}The dead win.` : 'The living win.';
    return ['none', `<div class="hero">${portrait(S.people[h].k)}</div><h2>${head}</h2><p>${sub}</p><p class="say">“${dead ? ghost().w : ghost().l}”</p>
    <p>${alt === null ? `${nm(h)}, read out your obituary.` : `And if it had been ${nm(who)}, it would have said this.`}</p>${obit(g.words.map(r => r[who]), R(), `<p>${ghost().e}</p>`)}
    <div class="alts"><span>If it had been: </span>${S.people.map((_, i) => `<button type="button" data-act="alt" data-i="${i}" aria-pressed="${i === who}">${nm(i)}</button>`).join('')}</div>
    <h2 style="font-size:1.5em">Everybody’s words</h2><div class="scroll"><table><thead><tr><th></th>${g.clues.map((_, r) => `<th>${CATS[clue(r)[0]][1].replace(/^(something|somebody) /, '')}</th>`).join('')}</tr></thead><tbody>${S.people.map((_, i) => `<tr class="${i === h ? 'h' : ''}"><th>${nm(i)}</th>${g.words.map((w, r) => `<td class="${fits(w[i], clue(r)[0]) ? 'y' : ''}">${w[i]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${dead ? `<p class="dim">Did ${nm(h)} really say all of those words out loud? If not, the living win. Settle it among yourselves.</p>` : ''}
    <p class="rnd">This evening: living ${S.won.living}, dead ${S.won.dead}.${S.nudge > 0 ? ' More of the living will look guilty next time.' : S.nudge < 0 ? ' Fewer of the living will look guilty next time.' : ''}</p>
    <div class="row">${btn('Another séance', 'again', 1)}${btn('Change who is playing', 'names')}${dead ? btn('They never said it', 'cheat') : ''}</div>`]; },
};
const score = (res) => { G().result = res; if (res === 'dead') { S.won.dead++; S.nudge = Math.max(-2, S.nudge - 1); } if (res === 'living') { S.won.living++; S.nudge = Math.min(2, S.nudge + 1); } };
const DEMO = [0, 1, 2, 3, 4, 5, 6].map(k => ({ k: [5, 0, 1, 3, 4, 2, 6][k], n: '' }));
let drawn = '';
function drawScene() {
  const ppl = S.phase === 'title' ? DEMO : S.people, key = S.phase === 'title' ? 't' : JSON.stringify(ppl);
  if (key !== drawn) { $('#scene').innerHTML = sceneSVG(ppl, S.phase === 'title'); drawn = key; }
  if (S.phase === 'title' || !S.g) return;
  const sp = S.phase === 'speak' ? seats()[G().i] : null;
  S.people.forEach((_, i) => { const w = $('#scene .w' + i), c = $('#scene .c' + i), gone = G().out.includes(i), off = (sp !== null && sp !== i) || (['point', 'tally', 'wrong', 'hung'].includes(S.phase) && G().clear.includes(i));
    w.classList.toggle('on', sp === i); w.classList.toggle('off', off); w.classList.toggle('gone', gone); c.classList.toggle('on', sp === i); c.classList.toggle('gone', gone); });
}
let at = 0;
function go(phase, quiet) {
  timers.forEach(clearTimeout); timers = []; unhold(); seen = 0; if (phase) S.phase = phase; if (phase !== 'reveal') alt = null;
  const [cls, html] = SCREENS[S.phase](); document.body.className = cls + ' ph-' + S.phase; $('#m').innerHTML = html; $('#m').scrollTop = 0;
  if (!document.body.classList.contains('none')) drawScene();
  $('#scene').classList.toggle('pick', S.phase === 'tally'); $('#mb').hidden = ['count', 'dark'].includes(S.phase); at = performance.now();
  if (S.phase !== 'peek') save();
  if (S.phase === 'reveal') { $('.hero .who').classList.add('haunt'); }
  if (S.phase === 'speak') wait(() => { const p = seats()[G().i]; $('#slow').textContent = `The dead have nowhere to be, ${S.people[p].n}, but the rest of us do.`; }, 45000);
  if (S.phase === 'count') { Sound.tick(0); [2, 1].forEach((n, i) => wait(() => { $('#num').textContent = n; Sound.tick(i + 1); }, 900 * (i + 1))); wait(() => { $('#num').style.fontSize = 'min(30vh,18vw)'; $('#num').textContent = 'Point!'; Sound.point(); }, 2700); wait(() => go('tally'), 5200); }
  if (S.phase === 'dark') { Sound.dark(); wait(() => { go('reveal'); G().result === 'dead' ? Sound.dead() : Sound.living(); }, 3000); }
  if (S.phase === 'names') { const e = [...document.querySelectorAll('#seats input')].find(e => !e.value); if (e) e.focus(); }
  if (quiet) return;
  ({ question: Sound.question, clue: Sound.clue, meet: Sound.knocks, wrong: Sound.alive, speak: Sound.next })[S.phase]?.();
}
const readNames = () => [...document.querySelectorAll('.seat')].map(s => ({ n: s.querySelector('input').value.trim(), k: +s.querySelector('button').dataset.k })).filter(p => p.n);
const ACT = {
  names: () => { resume = null; S.g = null; go('names'); }, resume: () => { const p = resume; resume = null; go(p === 'count' ? 'point' : p === 'peek' ? 'speak' : p); },
  face: b => { const taken = [...document.querySelectorAll('.seat button')].map(x => +x.dataset.k); let k = +b.dataset.k; do k = (k + 1) % SITTERS.length; while (k !== +b.dataset.k && taken.includes(k) && taken.length < SITTERS.length); if (taken.length >= SITTERS.length) { const other = document.querySelector(`.seat button[data-k="${k}"]`); if (other && other !== b) { other.dataset.k = b.dataset.k; other.innerHTML = portrait(+b.dataset.k); } } b.dataset.k = k; b.innerHTML = portrait(k); },
  seated: () => { const p = readNames(), why = $('#why'); if (p.length < 3) { why.textContent = p.length === 2 ? 'Two is a conversation. You need at least three.' : 'You need at least three people. They do not have to believe.'; return; }
    if (new Set(p.map(x => x.n.toLowerCase())).size < p.length) { why.textContent = 'Two of you have the same name. The dead get confused. So do I.'; return; }
    S.people = p; newGame(); S.ruled ? go('meet') : (S.ruled = true, go('rules')); },
  meet: () => go('meet'), question: () => go('question'), pass: () => { G().i = 0; go('pass'); },
  gotit: () => { if (seen < 900) return; if (++G().i >= seats().length) { G().i = 0; go('speak'); } else go('pass'); },
  unpeek: () => { const b = back; peek = null; go(b, true); },
  spoke: () => { if (++G().i >= seats().length) { G().i = 0; go('clue'); } else go('speak'); },
  nextq: () => { G().r++; G().i = 0; go('question'); }, topoint: () => go('point'), count: () => go('count'),
  tie: () => { const g = G(); if (!g.tie) { g.tie = 1; go('point'); return; } g.tie = 0; g.wasted = 1; g.last = null; if (--g.goes > 0) go('hung'); else { score('dead'); go('dark'); } },
  acc: b => { const g = G(), i = +b.dataset.i; g.tie = 0; g.last = i; g.goes--; if (i === g.haunted) { score('living'); go('dark'); } else if (g.goes > 0) { g.clear.push(i); go('wrong'); } else { score('dead'); go('dark'); } },
  alt: b => { alt = +b.dataset.i === G().haunted ? null : +b.dataset.i; const y = $('#m').scrollTop; go('reveal', true); $('#m').scrollTop = y; },
  cheat: () => { S.won.dead--; S.won.living++; S.nudge = Math.min(2, S.nudge + 2); G().result = 'living'; G().last = null; go('reveal', true); },
  again: () => { S.people = present().map(i => S.people[i]); if (S.people.length < 3) { S.g = null; go('names'); return; } newGame(); go('meet'); },
  menu: () => menu(), close: () => $('#dlg').close(),
  mute: () => { Sound.toggle(); menu(); }, full: () => { const d = document; try { d.fullscreenElement ? d.exitFullscreen() : (d.documentElement.requestFullscreen || d.documentElement.webkitRequestFullscreen).call(d.documentElement)?.catch?.(() => { }); } catch { } $('#dlg').close(); },
  forgot: () => ask('Whose word?', 'Everybody else, look away.', dealt(), 'doforgot'), doforgot: b => { $('#dlg').close(); back = S.phase; peek = +b.dataset.i; go('peek'); },
  leaver: () => ask('Who is leaving?', G().r === 0 && !['clue', 'point', 'tally'].includes(S.phase) ? 'It is early, so I will deal again for everybody who stays.' : 'If they are the haunted one, this séance ends. Otherwise you carry on without them.', present(), 'doleave'),
  doleave: b => { $('#dlg').close(); leave(+b.dataset.i); },
  rulesagain: () => { ask('How it works', `One of you is haunted. Everybody hides a secret word in a spoken answer. Then a line of the obituary appears with a word missing. The haunted player’s word fits every time, and nobody else’s does. After ${NUM[R()]} questions, point. You may lie about your word.`, [], ''); },
  over: () => { $('#dlg').close(); ACT.names(); },
};
let back = 'speak';
const dealt = () => S.phase === 'pass' ? seats().slice(0, G().i) : ['speak', 'clue'].includes(S.phase) ? seats() : [];
function leave(i) {
  const g = G(), early = g.r === 0 && ['rules', 'meet', 'question', 'pass', 'speak'].includes(S.phase);
  if (early) { S.people.splice(i, 1); if (S.people.length < 3) { S.g = null; go('names'); return; } newGame(true); go('question'); return; }
  const o = seats(), k = o.indexOf(i); g.out.push(i);
  if (i === g.haunted || present().length < 3) { g.result = 'left'; go('reveal'); return; }
  if (g.clear.length && !present().some(x => !g.clear.includes(x))) { g.result = 'left'; go('reveal'); return; }
  if (['pass', 'speak'].includes(S.phase)) { if (k < g.i) g.i--; if (g.i >= seats().length) { g.i = 0; go(S.phase === 'pass' ? 'speak' : 'clue'); return; } }
  go(S.phase, true);
}
const openDlg = h => { const d = $('#dlg'); d.innerHTML = h; if (!d.open) d.showModal(); };
const ask = (t, p, who, act) => openDlg(`<h2>${t}</h2><p>${p}</p><div class="row">${who.map(i => `<button type="button" class="b" data-act="${act}" data-i="${i}">${nm(i)}</button>`).join('')}</div>${btn('Back to the table', 'close')}`);
const menu = () => { const play = S.g && !['title', 'names', 'reveal', 'peek'].includes(S.phase); openDlg(`<h2>Menu</h2><div class="col">${play && dealt().length ? btn('I have forgotten my word', 'forgot') : ''}${play ? btn('Somebody has to leave', 'leaver') + btn('How does this work again?', 'rulesagain') : ''}${btn(Sound.on() ? 'Turn the sound off' : 'Turn the sound on', 'mute')}${btn('Full screen', 'full')}${S.phase !== 'names' ? btn('New table of people', 'over') : ''}${btn('Back to the table', 'close', 1)}</div>`); };

// Hold to look. Letting go, switching window or closing the lid hides it at once.
function hold() { const c = $('#card'); if (!c || holdAt) return; holdAt = performance.now(); c.classList.add('up'); }
function unhold() { const c = $('#card'); if (!holdAt) return; seen += performance.now() - holdAt; holdAt = 0; if (c) c.classList.remove('up'); const d = $('#done'); if (d && seen > 900) d.disabled = false; }
document.addEventListener('pointerdown', e => { Sound.start(); if (e.target.closest('#card')) { e.preventDefault(); try { e.target.closest('#card').setPointerCapture(e.pointerId); } catch { } hold(); } });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, unhold)); window.addEventListener('blur', unhold); document.addEventListener('visibilitychange', unhold);
document.addEventListener('contextmenu', e => { if (e.target.closest('#card')) e.preventDefault(); });
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) { if (!b.disabled && ACT[b.dataset.act] && (b.closest('dialog') || ['face', 'alt'].includes(b.dataset.act) || performance.now() - at > 350)) ACT[b.dataset.act](b); return; }
  if (S.phase === 'tally' && performance.now() - at > 350) { const w = e.target.closest('.who,.card'); if (w) { const i = +/[wc](\d)/.exec(w.getAttribute('class'))[1]; if (!G().clear.includes(i) && !G().out.includes(i)) ACT.acc({ dataset: { i } }); } } });
document.addEventListener('keydown', e => {
  Sound.start(); if ($('#dlg').open || e.metaKey || e.ctrlKey || e.altKey) return; const inp = e.target.tagName === 'INPUT';
  if (e.key === ' ' && $('#card')) { e.preventDefault(); if (!e.repeat) hold(); return; }
  if (inp && e.key === 'Enter') { e.preventDefault(); const all = [...document.querySelectorAll('#seats input')], nx = all[all.indexOf(e.target) + 1]; e.target.value.trim() && nx ? nx.focus() : $('[data-main]').focus(); return; }
  if (inp || e.repeat || (e.key !== ' ' && e.key !== 'Enter')) return; if (document.activeElement?.closest('button')) return;
  const b = $('#done') || $('[data-main]'); if (b && !b.disabled) { e.preventDefault(); if (performance.now() - at > 350) b.click(); } });
document.addEventListener('keyup', e => { if (e.key === ' ' && $('#card')) { e.preventDefault(); unhold(); } });
document.addEventListener('input', e => { const s = e.target.closest('.seat'); if (s) { s.classList.toggle('empty', !e.target.value.trim()); $('#why').textContent = ''; } });
$('#mb').onclick = menu;
if (window.KEEP) window.T = { look() { seen = 9999; }, get S() { return S; }, go, ACT };
go('title', true);
