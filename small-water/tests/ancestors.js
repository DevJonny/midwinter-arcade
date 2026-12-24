// ancestors.js SEED HALFHOURS : takes the commonest kinds alive in a grown jar, and their own ancestors,
// (1) both into fresh dishes with nobody else, (2) both into that same jar (two fifths of its creatures lifted out to make room), everybody else still there. No mutation in either.
const J=require('../src/sim.js'),fs=require('fs'),v8=require('v8');const [,,seed,half,mins='5',reps='6']=process.argv;
const d=v8.deserialize(fs.readFileSync(`/tmp/small-water/state/${seed}-${half}.bin`)),cp=()=>structuredClone(d);const s=J.create({seed:1});s.load(cp());
// The later side is up to ten different creatures that have had young, so one bad copy can't decide it.
const by=new Map();for(const c of s.C)if(c){const k=s.shownKind(c.k);if(!by.has(k))by.set(k,[]);by.get(k).push(c)}
const L='fLMJSEB',B=g=>J.build(g).map(c=>L[c.kind]).join('');
const put=(q,g,tag,n,egg)=>{let f=null;for(let i=0;i<n;i++){const c=q.spawn(new Float32Array(g[i%g.length]),60+q.R()*480,60+q.R()*620,egg,f,q.R()*6.28);if(c){c.tag=tag;f=f||c}}};
const count=q=>{let a=0,b=0;for(const c of q.C)if(c){if(c.tag===1)a++;else if(c.tag===2)b++}return[a,b]};
for(const [k,cs] of [...by].sort((a,b)=>b[1].length-a[1].length).slice(0,2)){const ten=cs.filter(c=>c.kids>0).slice(0,10);if(ten.length<4)continue;const me=ten[0],now=ten.map(c=>c.g),line=s.lineage(me.id),N=line.length;
 for(const [nm,i] of [['founder',0],['a third along',N/3|0],['two thirds',N*2/3|0],['itself',N-1]]){const an=line[i],old=nm==='itself'?now:[an.g];const r=[[0,0,0,0],[0,0,0,0]];
  for(let t=0;t<+reps;t++){for(const home of[0,1]){const q=J.create({seed:t*77+5,clone:1,noSick:1});if(home){q.load(cp());for(const c of q.C)if(c)c.tag=0;const live=q.C.filter(Boolean);for(let z=0;z<live.length&&q.C.filter(c=>!c).length<60;z++)if(q.R()<.4)q.die(live[z],'x')}else q.fill(2000);
   for(let z=0;z<t*13;z++)q.R();if(t&1){put(q,now,1,home?25:10,5);put(q,old,2,home?25:10,5)}else{put(q,old,2,home?25:10,5);put(q,now,1,home?25:10,5)}
   for(let z=0;z<1800*mins;z++){q.step();if(z%300==0){const [a,b]=count(q);if(!a||!b)break}}const [a,b]=count(q),R=r[home];R[a>b?0:b>a?1:2]++;R[3]+=a;R[4]=(R[4]||0)+b}}
  console.log(JSON.stringify({seed,h:half/2,kind:s.kinds[k].name,n:cs.length,sample:ten.length,now:B(me.g),gen:me.gen,vs:nm,agen:an.gen,abody:B(an.g),fresh:r[0],home:r[1]}))}}
