// embed.js SEED HALFHOUR : turns a grown jar into src/first-jar.json, the one the page opens with
const v8=require('v8'),fs=require('fs'),p=require('path');const d=v8.deserialize(fs.readFileSync(`/tmp/small-water/state/${process.argv[2]}-${process.argv[3]}.bin`));
const pool=[],seen=new Map(),b64=g=>{const f=new Float32Array(g),k=Buffer.from(f.buffer).toString('base64');if(!seen.has(k)){seen.set(k,pool.length);pool.push(k)}return seen.get(k)};
for(const n of d.tree)n.g=b64(n.g);for(const c of d.C){c.g=b64(c.g);c.p=c.p.map(v=>+v.toFixed(3));delete c.gut}for(const k of d.kinds)if(k.g&&k.named)k.g=b64(k.g);else k.g=null;for(const e of d.S.mud)e.g=b64(e.g);
// kinds that are still unnamed but alive need their genome for naming later
const e=v8.deserialize(fs.readFileSync(`/tmp/small-water/state/${process.argv[2]}-${process.argv[3]}.bin`));e.kinds.forEach((k,i)=>{if(!k.named&&k.g&&k.n>0)d.kinds[i].g=b64(k.g)});
for(const k of d.kinds)if(k.hist.length>240){const h=[],s=Math.ceil(k.hist.length/240)*2;for(let i=0;i<k.hist.length;i+=s)h.push(k.hist[i],k.hist[i+1]);k.hist=h}
d.pool=pool;const r=JSON.stringify(d).replace(/</g,'\\u003c');fs.writeFileSync(p.join(__dirname,'../src/first-jar.json'),r);console.log((r.length/1024|0)+' KB',pool.length,'genomes');
