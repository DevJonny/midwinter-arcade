// A crude model of a table. The numbers for memory are guesses, so every row is run for a poor, middling and sharp table.
const X=require('./load')('words.js','engine.js'),K=Object.keys(X.CATS),R=Math.random;
const g=()=>Math.sqrt(-2*Math.log(R()||1e-9))*Math.cos(6.283*R());
// caught: chance that somebody at the table remembers the haunted player's fitting word once the clue is out
// owned: chance that an innocent fitting word is remembered or owned up to. false: a chance word that seems to fit.
const TABLES={poor:{caught:.35,owned:.6,wrong:.2,noise:1},middling:{caught:.55,owned:.75,wrong:.15,noise:.7},sharp:{caught:.75,owned:.9,wrong:.1,noise:.45}};
function play(n,t,nudge){
  const cats=K.slice().sort(()=>R()-.5).slice(0,X.roundsFor(n)),d=X.deal(n,cats,R,nudge),e=Array(n).fill(0);
  d.plan.forEach(row=>row.forEach((f,i)=>{const p=i===d.haunted?t.caught:f?t.owned:t.wrong;if(R()<p)e[i]++}));
  const vote=(among)=>{const v=Array(n).fill(0);
    for(let i=0;i<n;i++){let best=-1e9,b;for(const j of among)if(j!==i&&(i!==d.haunted||j!==d.haunted)){const s=e[j]+(i===d.haunted?0:t.noise*g());if(s+R()*.01>best){best=s;b=j}}if(b!==undefined)v[b]++}
    const m=Math.max(...v);return v.map((x,i)=>x===m?i:-1).filter(i=>i>=0)};
  let left=[...Array(n).keys()];
  for(let go=0;go<(n<=4?1:2);go++){let top=vote(left);if(top.length>1)top=vote(top);if(top.length>1)continue;if(top[0]===d.haunted)return true;left=left.filter(x=>x!==top[0])}
  return false;
}
const N=+process.argv[2]||20000;
for(const nudge of (process.argv[3]||"-2,-1,0,1,2").split(",").map(Number))for(let n=3;n<=8;n++)console.log('nudge',nudge,'n',n,'fog',X.fogFor(n,nudge).toFixed(2),Object.entries(TABLES).map(([k,t])=>{let w=0;for(let i=0;i<N;i++)w+=play(n,t,nudge);return k+' living win '+(100*w/N).toFixed(0)+'%'}).join('  '));
// the promise in the rules
let bad=0;for(let i=0;i<20000;i++){const n=3+i%6,cats=K.slice().sort(()=>R()-.5).slice(0,X.roundsFor(n)),d=X.deal(n,cats,R,(i%5)-2);
  const all=d.words.flat();if(new Set(all).size!==all.length||all.some(w=>!w))bad++;
  for(let p=0;p<n;p++){const every=d.words.every((r,k)=>X.fits(r[p],cats[k]));if(every!==(p===d.haunted))bad++}}
console.log('20000 deals, broken promises:',bad);
