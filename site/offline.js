// Run last, once everything is in place: node site/offline.js <site folder>
// Writes sw.js, which keeps the arcade working without a connection.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const out = path.resolve(process.argv[2]), { creations } = JSON.parse(fs.readFileSync(path.join(__dirname, 'creations.json'), 'utf8'));
const files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => path.relative(out, path.join(f.parentPath, f.name)).split(path.sep).join('/')).filter(f => f !== 'sw.js').sort();
const hash = crypto.createHash('sha256'); for (const f of files) hash.update(f).update(fs.readFileSync(path.join(out, f)));
const games = creations.filter(c => c.page).map(c => c.id + '/');
const stock = ['', ...games, ...files.filter(f => /^(style\.css|snow\.js|app\.js|manifest\.webmanifest)$|^(fonts|covers)\/.*(woff2|webp)$|^icons\//.test(f))];
const list = a => a.map(f => JSON.stringify(f)).join(', '), size = stock.reduce((n, f) => n + fs.statSync(path.join(out, f === '' || f.endsWith('/') ? f + 'index.html' : f)).size, 0);
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8').replace('/*BUILD*/', hash.digest('hex').slice(0, 12)).replace('/*STOCK*/', () => list(stock)).replace('/*FRAMEWORK*/', () => list(files.filter(f => f.includes('/_framework/')))));
console.log(`${stock.length} files, ${(size / 1e6).toFixed(1)} MB, kept once installed`);
