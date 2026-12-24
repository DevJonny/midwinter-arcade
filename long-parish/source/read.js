const {simulate}=require('./sim.js'),{speaker}=require('./say.js');const [s,w,a,b]=process.argv.slice(2);const S=simulate(s),say=speaker(S);
for(const e of S.EV)if(e.w>=(+w||3)&&e.y>=(+a||0)&&e.y<=(+b||9999))console.log(e.y,(e.secret?'(secret) ':'')+say.ev(e)+(process.argv[6]?'  <- '+e.c.map(c=>S.EV[c].type+S.EV[c].y).join(','):''));
