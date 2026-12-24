const {Sim}=require('../sim.js'),{bots}=require('./bots.js'),fs=require('fs'),cp=require('child_process');
// six frames 1.5s apart as a contact sheet: ice grey, water black, slab blue, path orange, foes red
const S=Sim(+process.argv[2]||1003),b=bots[process.argv[3]||'expert'](),t0=+process.argv[4]||4,gap=+process.argv[5]||1.2;const fr=[];const loss={cold:0,water:0,hurt:0,leap:0},path=[];
let last=1;while(!S.over&&fr.length<9){const h=S.e.heat,inp=b(S);S.ev.length=0;S.step(inp);const k=S.ev.find(v=>v.k==='hurt')?'hurt':S.ev.find(v=>v.k==='leap')?'leap':S.e.inWater&&S.e.wet>.14?'water':'cold';if(S.e.heat<h)loss[k]+=h-S.e.heat;
 if(S.tick%3===0)path.push([S.e.x,S.e.y,S.e.inWater,S.e.air>0]);
 if(S.t>t0+gap*fr.length){const p=Buffer.alloc(S.GW*S.GH*3);for(let i=0;i<S.ice.length;i++){let c=S.land[i]?[230,230,240]:S.slabOf[i]?[80,120,255]:S.ice[i]>=.5?[150,160,170]:[S.ice[i]*120,S.ice[i]*140,S.ice[i]*160];p.set(c,i*3)}
  const dot=(x,y,c,r)=>{for(let a=-r;a<=r;a++)for(let d=-r;d<=r;d++){const i=S.at(x+a*4,y+d*4);if(i>=0)p.set(c,i*3)}};
  path.slice(-90).forEach(q=>dot(q[0],q[1],q[3]?[255,0,255]:q[2]?[0,255,255]:[255,140,0],0));S.foes.forEach(f=>dot(f.x,f.y,[255,0,0],1));S.sparks.forEach(f=>dot(f.x,f.y,[255,255,0],0));dot(S.e.x,S.e.y,[255,255,255],1);fr.push(p)}}
console.log(S.t.toFixed(1),S.cause,JSON.stringify(loss));
const W=S.GW,H=S.GH,out=Buffer.alloc(W*3*H*3*3);fr.forEach((p,n)=>{const ox=(n%3)*W,oy=(n/3|0)*H;for(let y=0;y<H;y++)p.copy(out,((oy+y)*W*3+ox)*3,y*W*3,(y+1)*W*3)});
fs.writeFileSync('/tmp/t.ppm',Buffer.concat([Buffer.from(`P6 ${W*3} ${H*3} 255\n`),out]));cp.execSync('ffmpeg -v error -y -i /tmp/t.ppm -vf scale=1680:-1:flags=neighbor /tmp/t.png');
