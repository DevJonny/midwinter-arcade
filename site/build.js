// Puts the whole site together: node site/build.js <folder to write>
// creations.json lists what is in the arcade. The C# programs are compiled separately and copied in by the workflow:
// Skerrylight whole, and for those marked `terminal` only the _framework folder beside their page.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.resolve(process.argv[2] || path.join(root, 'artifacts/site'));
const { floors, creations, coming } = JSON.parse(fs.readFileSync(path.join(__dirname, 'creations.json'), 'utf8'));
const repo = 'https://github.com/DevJonny/midwinter-arcade';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const put = (file, text) => { const p = path.join(out, file); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); };
const copy = (from, to) => { const p = path.join(out, to); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.cpSync(path.join(root, from), p, { recursive: true }); };

const page = (title, description, up, body) => `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0a1024">
<link rel="icon" href="${up}icons/icon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="${up}icons/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${up}icons/icon-192.png">
<link rel="manifest" href="${up}manifest.webmanifest">
<link rel="stylesheet" href="${up}style.css">
</head>
<body>
${body}
</body>
</html>
`;

// A program that runs both in the browser and in a terminal has a page for each.
const more = c => (c.more || (c.terminal ? [{ text: 'Terminal version', file: 'terminal/' }] : [])).map(m => `<a href="${m.repo ? `${repo}/${m.repo.includes('.') ? 'blob' : 'tree'}/main/${m.repo}` : `${c.id}/${m.file}`}">${esc(m.text)}</a>`).join(', ');
const lit = c => `    <li>
      <a class="open" href="${c.id}/${c.opens || ''}"><span class="glass"><img src="covers/${c.id}.webp" width="800" height="500" alt="" loading="lazy"></span><span class="sill"></span><h3>${esc(c.name)}</h3></a>
      <p class="tag">${esc(c.tag)}</p>
      <p class="line">${esc(c.line)}</p>${c.more || c.terminal ? `\n      <p class="more">${more(c)}</p>` : ''}
    </li>`;
const dark = () => `    <li class="dark"><span class="glass"></span><span class="sill"></span><h3>${esc(coming.name)}</h3><p class="line">${esc(coming.line)}</p></li>`;
const floor = f => `  <section class="floor" aria-labelledby="${f.id}">
    <h2 id="${f.id}">${esc(f.title)}</h2>
    <ul class="windows">
${creations.filter(c => c.floor === f.id).map(lit).concat(coming && coming.floor === f.id ? [dark()] : []).join('\n')}
    </ul>
  </section>`;

const big = creations.filter(c => c.built || c.terminal).map(c => c.name);
put('index.html', page('Midwinter Arcade', 'Games, toys and tools made over one midwinter night. Play in your browser, your terminal or on paper.', '', `<canvas id="snow" aria-hidden="true"></canvas>
<div class="sky"></div>
<main class="house">
  <svg class="roof" viewBox="0 0 1200 52" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="M0 52V22C60 2 130 14 210 9s150-9 250-4 170 9 260 3 170-8 250-1 160-3 230 15v30c-22 0-24-14-46-14s-20 9-44 9-26-13-52-13-30 11-58 11-24-15-50-15-34 12-62 12-26-10-54-10-28 16-58 16-26-14-56-14-30 9-58 9-24-13-52-13-32 14-60 14-28-11-56-11-26 9-54 9-30-15-58-15-28 12-56 12-26-9-52-9-24 13-50 13-26-11-50-11S24 52 0 52z"/></svg>
  <header class="sign"><div class="board"><h1>Midwinter Arcade</h1></div>
    <p>Games, toys and tools, all made on Christmas Eve 2026. Pick a lit window.</p>
    <button id="install" class="button" hidden>Install the arcade</button></header>
${floors.map(floor).join('\n')}
</main>
<footer class="ground"><p><a href="${repo}">Source for everything</a>, with some spoilers in marked folders. <a href="credits/">Credits and licences</a>.</p></footer>
<dialog id="how" aria-labelledby="how-title"><h2 id="how-title">Install the arcade</h2>
  <p data-for="android">Open the browser menu (three dots) and choose <b>Add to Home screen</b> or <b>Install app</b>.</p>
  <p data-for="ios">Tap the Share button, then <b>Add to Home Screen</b>.</p>
  <p data-for="desk">In Chrome or Edge, use the install icon at the end of the address bar. In Safari on a Mac, choose File, then <b>Add to Dock</b>.</p>
  <p>Most of the browser games are then kept on your device, so they work with no connection. The five big ones (${esc(big.slice(0, -1).join(', '))} and ${esc(big.at(-1))}) are kept once you've opened them.</p>
  <form method="dialog"><button class="button">Close</button></form></dialog>
<script src="snow.js"></script>
<script src="app.js"></script>`));

put('offline.html', page('No connection · Midwinter Arcade', 'This part of the arcade needs a connection.', './', `<main class="room">
  <h1>No connection</h1>
  <p class="lead">This window hasn't been opened on this device yet, so there's no copy of it here. Open it once with a connection and it will be kept if it can be.</p>
  <a class="button" href="./">Back to the arcade</a>
</main>`).replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>document.write(`<base href="${location.pathname.replace(new RegExp("^(.*/)(' + creations.map(c => c.id).join('|') + '|credits)/.*$"), "$1")}">`)</script>'));

for (const c of creations) {
  for (const f of c.files || []) copy(`${c.id}/${f}`, `${c.id}/${f}`);
  if (c.page) copy(`${c.id}/${c.page}`, `${c.id}/index.html`);
  if (c.terminal) copy(`${c.id}/web/index.html`, `${c.id}/index.html`);
  if (!c.about) continue;
  const room = c.terminal ? `${c.id}/terminal` : c.id, up = c.terminal ? '../../' : '../';
  const picture = c.film
    ? `<video controls muted loop playsinline preload="metadata" poster="${up}covers/${c.id}.webp" src="${up}films/${c.id}.mp4" aria-label="A recording of ${esc(c.name)}"></video>`
    : `<img src="${up}covers/${c.id}.webp" width="800" height="500" alt="">`;
  put(`${room}/index.html`, page(c.name + ' · Midwinter Arcade', c.line, up, `<main class="room">
  <a class="back" href="${up}">Back to the arcade</a>
  <h1>${esc(c.name)}</h1>
  <p class="lead">${esc(c.line)}</p>
  <div class="glass">${picture}</div><span class="sill"></span>
  <a class="button" href="${c.terminal ? '../' : ''}${c.download}" download>Download ${esc(c.download)}</a>${c.terminal ? ' <a class="button" href="../">Run it in the browser</a>' : ''}
  <section>${c.about.map(p => `<p>${esc(p)}</p>`).join('')}</section>
  <section><h2>How to start</h2><p>You need ${esc(c.needs)}. In the folder you downloaded it to:</p>
<pre>${c.run.map(esc).join('\n')}</pre></section>
  <section><p><a href="${repo}/tree/main/${c.id}">Source and notes on GitHub</a></p></section>
</main>`));
}

const credits = JSON.parse(fs.readFileSync(path.join(__dirname, 'credits.json'), 'utf8'));
const licence = i => i.licence.replace(/\.txt$/, '').replace(/[^\w-]+/g, '-') + '.txt';
for (const i of credits.flatMap(g => g.items)) if (i.licence) copy(i.licence, 'credits/' + licence(i));
put('credits/index.html', page('Credits · Midwinter Arcade', 'Fonts, data and software used in the Midwinter Arcade, with their licences.', '../', `<main class="room">
  <a class="back" href="../">Back to the arcade</a>
  <h1>Credits</h1>
  <p class="lead">Other people's work that the arcade is built on.</p>
${credits.map(g => `  <section><h2>${esc(g.title)}</h2><ul>${g.items.map(i => `<li><b>${esc(i.name)}</b>, ${esc(i.by)}. ${i.licence ? `<a href="${licence(i)}">${esc(i.terms)}</a>` : esc(i.terms)}. ${esc(i.used)}</li>`).join('')}</ul></section>`).join('\n')}
</main>`));

copy('terminal/page', 'terminal');
for (const f of ['style.css', 'snow.js', 'app.js', 'manifest.webmanifest', 'fonts', 'covers', 'films', 'icons/icon.svg', 'icons/icon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'screens']) copy('site/' + f, f);
console.log(`${creations.length} creations in ${out}`);
