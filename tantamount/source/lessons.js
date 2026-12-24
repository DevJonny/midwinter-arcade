// find tidy lesson positions on the 19-cell board
const E=require('./engine.js')();E.setBoard(3);
function rnd(k0,k1){const b=Array(19).fill(-1);const id=[...Array(19).keys()].sort(()=>Math.random()-.5);for(let i=0;i<k0;i++)b[id[i]]=0;for(let i=0;i<k1;i++)b[id[k0+i]]=1;return b;}
const show=b=>{let o='',i=0;for(let r=-2;r<3;r++){o+=' '.repeat(Math.abs(r));for(let q=-2;q<3;q++)if(Math.abs(q+r)<3)o+='.PC'[b[i++]+1]+' ';o+='\n';}return o;};
const grp=(s,c)=>[...new Set(s.b.reduce((a,v,i)=>v===c?[...a,s.find(i)]:a,[]))].map(g=>s.z[g]).sort().join();
function find(name,k0,k1,ok){for(let i=0;i<400000;i++){const b=rnd(k0,k1),s=E.setup(b,0);if(ok(s)){console.log(name,JSON.stringify(b));console.log(show(b));return;}}console.log(name,'none');}
const after=(s,m,l)=>{const c=E.newPos().copy(s);const g=c.play(m,l);return[g,c];};
find('three',2,3,s=>grp(s,0)==='2'&&grp(s,1)==='3'&&E.gains(s).filter(x=>x.g).length>=2);
find('chain',1,6,s=>grp(s,0)==='1'&&grp(s,1)==='2,4'&&E.gains(s).filter(x=>x.g===6).length>=1&&E.gains(s).filter(x=>x.g>0&&x.g<6).length===0);
find('safe',3,3,s=>{if(grp(s,0)!=='3'||grp(s,1)!=='3')return false;if(E.gains(s).some(x=>x.g))return false;let good=0,bad=0;for(const m of s.empties()){const[,c]=after(s,m);Math.max(...E.gains(c).map(x=>x.g))>=1?(Math.max(...E.gains(c).map(x=>x.g))>=4?bad++:0):good++;}return good>=1&&bad>=4;});
