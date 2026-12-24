// node build.js: joins the parts into one page, ../thrum.html
const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const font = (n, f) => `@font-face{font-family:${n};font-weight:400 900;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, 'fonts', f)).toString('base64')})}`;
const js = ['lang.js', 'cloth.js', 'examples.js', 'app.js'].map(f => rd(f).replace(/^if \(typeof module.*$/gm, '')).join('\n');
fs.writeFileSync(path.join(__dirname, '..', 'thrum.html'), rd('shell.html').replace('/*FONTS*/', () => font('Schibsted', 'schibsted-grotesk-latin-wght-normal.woff2') + font('Sometype', 'sometype-mono-latin-wght-normal.woff2')).replace('/*SCRIPT*/', () => js));
