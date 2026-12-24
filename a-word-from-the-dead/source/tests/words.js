const X=require('./load')('words.js','engine.js');
console.log(Object.keys(X.WORDS).length,'words');
for(const k in X.CATS){const y=Object.keys(X.WORDS).filter(w=>X.fits(w,k)),no=Object.keys(X.WORDS).filter(w=>!X.fits(w,k)&&!X.arguable(w,k));console.log(k,y.length,no.length,y.join(' '))}
for(const w in X.WORDS)for(const c of X.WORDS[w].yes+X.WORDS[w].maybe)if(c!='-'&&!Object.values(X.CATS).some(v=>v[0]==c))console.log('BAD',w,c);
