// does steering work? an eyed swimmer with a taste for algae (or a dislike) in a dish with the algae at one side
const J=require('../src/sim.js');
for(const eye of[0,5])for(const w of[0,2,-2]){let sum=0;for(let k=0;k<16;k++){const s=J.create({seed:k+1,calm:1,noSick:1});s.fill(1500);const paint=()=>{for(let i=0;i<J.GX*J.GY;i++){const gx=i%J.GX;s.algae[i]=gx/10;s.water[i]=0}};
const g=J.founder();g[J.TURN+1]=w;g[J.GLOB+J.PF*2+J.pKIND]=eye;g[J.GLOB+J.pSIDE]=2;g[J.GLOB+J.PF+J.pREP]=4;g[J.EGG]=99;g[J.BEAT]=8;for(let p=0;p<6;p++){g[J.GLOB+p*J.PF+J.pSTEER]=.7;g[J.GLOB+p*J.PF+J.pAMP]=.8}const c=s.spawn(g,300,400,20,null,k);for(let i=0;i<30*40;i++){if(i%30==0)paint();s.step()}sum+=s.x[c.s*J.MAXK]-300}
console.log(eye?'eyes ':'blind','taste for algae',w,'mean drift toward it',(sum/16).toFixed(0))}
