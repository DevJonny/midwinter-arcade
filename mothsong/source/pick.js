const fs=require('fs');const G=require('./gen.js');
const pick=[0,0,0,0,0,1,1,1,0,0,1,0,0,1,1,1,1,0,1,1,0,0,0,0];
const names=['First light','Over the wall','The kitchen steps','Round the stone','Second thoughts','The gate swings','Three snapdragons','Whichever way','A small reply','Under the ferns','Call and answer','The long echo','Third time open','Waiting up','Moonrise, twice','Two sleepers','Where the path forks','Twins','Parted at the gate','Four wings','Everyone at once','The late guest','Two lanterns','The whole garden'];
const out=pick.map((k,i)=>{const r=JSON.parse(fs.readFileSync(`cand-${i}.json`)),c=r.top[k];
 const inv={};for(const q in c.inv)if(c.inv[q])inv[q]=c.inv[q];
 return `  { name: ${JSON.stringify(names[i])}, beats: ${r.L}, releases: ${JSON.stringify(r.rel)}, lanterns: ${JSON.stringify(c.lan)}, fixed: ${JSON.stringify(c.fixed.map(f=>f[0]))}, garden: "${c.cells.join('')}" },`});
fs.writeFileSync('puzzles.js','// fixed: cells already growing. garden: one answer; the tune and the tray are worked out from it.\nconst PUZZLES = [\n'+out.join('\n')+'\n];\n');
