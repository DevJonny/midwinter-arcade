// compact listing of story titles for picking a town
const {simulate}=require('./sim.js'),{speaker}=require('./say.js'),{findStories}=require('./stories.js');
for(const s of process.argv.slice(2)){try{const S=simulate(s),say=speaker(S);console.log('=====',s,S.nameNow(2026),S.T.pop[1000]);for(const t of findStories(S))if(['wait','silent','love','found','wrong','tree','thing','bridge'].includes(t.kind))console.log('  ',t.kind,'|',say.strip(t.blurb,t.y),t.steps.length)}catch(e){console.log(s,e.stack)}}
