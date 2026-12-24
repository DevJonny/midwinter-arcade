const X=require('./load')('words.js','engine.js','ghosts.js','lines.js');const cnt={};
for(const g of X.GHOSTS){console.log('\n'+g.n);const cs=g.c.map(c=>c[0]);if(new Set(cs).size!=4)console.log('DUP');for(const [c,t] of g.c){if(!X.CATS[c])console.log('BAD',c);if(!/\{_?\}/.test(t))console.log('NOGAP',t);cnt[c]=(cnt[c]||0)+1;const y=Object.keys(X.WORDS).filter(w=>X.fits(w,c)).sort(()=>Math.random()-.5).slice(0,3);for(const w of y.slice(0,2))console.log('  '+t.replace('{}',X.withArticle(w)).replace('{_}',w))}}
console.log(cnt,X.GHOSTS.length,X.QUESTIONS.length);
