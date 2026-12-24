// node build.js : puts everything into one page, ../small-water.html
const fs = require('fs'), p = require('path'), d = __dirname, rd = f => fs.readFileSync(p.join(d, f), 'utf8'), opt = f => fs.existsSync(p.join(d, f)) ? rd(f) : '';
const face = (fam, w, f) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(p.join(d, 'fonts', f)).toString('base64')}) format("woff2")}`;
const fonts = [face('Bellota', 700, 'bellota-latin-700-normal.woff2'), face('Bellota Text', 400, 'bellota-text-latin-400-normal.woff2'), face('Bellota Text', 700, 'bellota-text-latin-700-normal.woff2')].join('\n');
const js = (id, f) => `<script${id ? ` id="${id}"` : ''}>\n${rd(f)}</script>`;
const jar = opt('first-jar.json');
const out = rd('shell.html').replace('/*FONTS*/', () => fonts).replace('<!--STORY-->', () => opt('story.html')).replace('<!--ABOUT-->', () => opt('about.html'))
  .replace('<!--SCRIPTS-->', () => [js('sim-src', 'sim.js'), js('host-src', 'host.js'), js('', 'draw.js'), `<script type="application/json" id="first-jar">${jar}</script>`, js('', 'app.js')].join('\n'));
fs.writeFileSync(p.join(d, '..', 'small-water.html'), out); console.log((out.length / 1024 | 0) + ' KB');
