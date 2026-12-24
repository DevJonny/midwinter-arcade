// grow.js SEED HOURS : grows a jar, keeping its state every half hour in /tmp/small-water/state
const J=require('../src/sim.js'),fs=require('fs'),v8=require('v8');const [,,seed,h]=process.argv.map(Number);fs.mkdirSync('/tmp/small-water/state',{recursive:true});
const s=J.create({seed});s.start();for(let i=1;i<=h*2;i++){for(let k=0;k<54000;k++)s.step();fs.writeFileSync(`/tmp/small-water/state/${seed}-${i}.bin`,v8.serialize(s.save()))}
