const T=require('./lang.js'),assert=require('assert');let n=0;const ok=(name,a,b)=>{assert.deepStrictEqual(a,b,name);n++};
const hexes=(l)=>{const inv=Object.fromEntries(Object.entries(T.DYES).map(([k,v])=>[v,k]));const o=[];for(const t of l){const k=inv[T.rgbHex(t.c)]||'?';const q=o[o.length-1];if(q&&q[0]===k)q[1]++;else o.push([k,1])}return o.map(q=>q.join(' ')).join(' ')};
const w=s=>hexes(T.weave('warp '+s).warp),t=s=>T.weave('thread '+s+'\ntwill 4/4').threading.map(v=>v+1).join(' ');
ok('counts',w('red 4 navy 2'),'red 4 navy 2');ok('lead',w('4 red 2 navy'),'red 4 navy 2');
ok('mirror pivots',w('red 6 navy 2 white 4 mirror'),'red 6 navy 2 white 4 navy 2');
ok('bracket x',w('red 1 (navy 1 white 1) x2'),'red 1 navy 1 white 1 navy 1 white 1');ok('bracket n',w('(navy white) 3'),'navy 1 white 1 navy 1');
ok('zip',w('navy 1..3 white 3..1'),'navy 1 white 3 navy 2 white 2 navy 3 white 1');ok('zip const',w('navy 1..3 white 1'),'navy 1 white 1 navy 2 white 1 navy 3 white 1');
ok('with',w('navy with red white'),'navy 1 red 1 navy 1 white 1');ok('swell',w('red navy swell 1..3'),'red 1 navy 2');
ok('fade n',T.weave('warp navy to white 9').warp.length,9);ok('fade n2',T.weave('warp navy 5 to white 9').warp.length,14);
ok('range',t('1..4'),'1 2 3 4');ok('mir',t('1..4 mirror'),'1 2 3 4 3 2');ok('adv',t('1..3 x3+1'),'1 2 3 2 3 4 3 4 5');ok('by',t('1..8 by 3'),'1 4 7 2 5 8 3 6');ok('by shared factor',t('1..6 by 2'),'1 3 5 2 4 6');ok('by any case',t('1..8 BY 3'),'1 4 7 2 5 8 3 6');ok('open twill',T.weave('tie satin(warp r satin( twill').warp.length>0,true);ok('bare by',T.weave('warp red By').warp.length>0,true);ok('wrap',t('5..12'),'5 6 7 8 1 2 3 4');
ok('swell n',t('1..3 swell 1 2 3'),'1 2 2 3 3 3');ok('atwater',t('1..4 with 3 4 1 2'),'1 3 2 4 3 1 4 2');ok('paren rep',t('(1 2) x2 3'),'1 2 1 2 3');
ok('name',T.weave('thread abe\ntwill 2/2').threading.map(v=>v+1),[1,2,1]);
ok('def',hexes(T.weave('a = red 2 navy 1\nwarp a white 1').warp),'red 2 navy 1 white 1');
const bw=T.weave('warp navy 22 black 2 navy 2 black 2 navy 2 black 16 green 16 black 2 green 16 black 16 navy 16 black 2 navy 2 mirror\ntwill 2/2');ok('blackwatch',bw.warp.length,208);
ok('tie',[...T.weave('tie 12 23 34 41').tie.m].join(''),[1,1,0,0, 0,1,1,0, 0,0,1,1, 1,0,0,1].join(''));ok('tiedraw',[...T.weave('tie x.x. .x.x').tie.m].join(''),'10100101');
const tw=T.weave('twill 2/2');ok('float',[tw.report.warpFloat,tw.report.weftFloat],[2,2]);ok('satin',T.weave('satin 5').report.warpFloat,4);ok('plain',T.weave('plain').report.warpFloat,1);
ok('sier',[...T.weave('tie 4 s & t').tie.m].join(''),'0000'+'0101'+'0011'+'0111');
ok('twillfn',[...T.weave('tie 4 twill(2/2)').tie.m].join(''),[...tw.tie.m].join(''));ok('tern',T.weave('tie 16 r<5 ? satin(8) : sateen(8)').tie.S,16);
ok('scope',T.weave('warp a\na = a a a a a a a a\nweft a').warp.length>0,true);
ok('proto',T.weave('warp constructor toString 3 __proto__\nconstructor 4\nthread valueOf\ntie 8 toString(s)').warp.length>0,true);
// anything at all must weave
const bits=['warp','weft','thread','treadle','tie','twill','satin','yarn','red','navy','zz','(',')','x','x3','+1','mirror','by','swell','shuffle','with','to','thick','1','4','0','99999','1..8','8..1','..','/','\n','\n','=','s','t','r','&','?',':','-','--','#fff',';','%','a','a =','satin(','same','reverse','x99999','thread =','1000000000000000000000'];
let mx=0;for(let k=0;k<(+process.argv[2]||20000);k++){let s='';for(let i=0,m=Math.random()*24;i<m;i++)s+=bits[Math.random()*bits.length|0]+(Math.random()<.85?' ':'');const a=Date.now();let c;try{c=T.weave(s)}catch(e){console.log(JSON.stringify(s));throw e}
 const d=Date.now()-a;if(d>mx){mx=d;if(d>150)console.log(d,JSON.stringify(s))}
 if(!c.warp.length||!c.weft.length||c.warp.length>4096||c.threading.length>4096||c.threading.some(v=>!(v>=0&&v<c.tie.S))||c.treadling.some(v=>!(v>=0&&v<c.tie.T))||!c.tie.m.length||c.warp.some(q=>q.c.some(v=>!(v>=0&&v<=255)))){console.log(JSON.stringify(s));throw 'bad'}}
console.log(n+' checks and the random programs wove; slowest',mx,'ms');
