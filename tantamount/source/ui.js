const $=i=>document.getElementById(i),E=Engine();
const PLUM=0,CREAM=1,NAME=['Plum','Cream'];
const FOES=[
 ['wren','Wren','Hops about. Easily distracted.'],
 ['magpie','Magpie','Cannot resist a capture.'],
 ['hedgehog','Hedgehog','Careful. Plans nothing.'],
 ['fox','Fox','Leaves something out for you.'],
 ['heron','Heron','Thinks about the ending.'],
 ['owl','Owl','Counts everything.'],
 ['friend','A friend','Two of you, one screen.']];
const foe=k=>FOES.find(f=>f[0]===k);
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
let G={R:5,who:'wren',you:0,moves:[],help:true,snd:true,won:{},met:false,counted:false};
try{Object.assign(G,JSON.parse(localStorage.getItem('tantamount')||'{}'));}catch(e){}
const save=()=>{try{localStorage.setItem('tantamount',JSON.stringify(G));}catch(e){}};
let pos,view=null,lesson=-1,L=null,thinking=false,ticket=0,hover=-1,hintAt=-1,odds=[],keyCell=-1;
const cur=()=>L?L.pos:view===null?pos:shown;

/* ---------- opponents run in a worker so the board never stutters */
let W=null;const wait=new Map();
const reply=(id,v)=>{const f=wait.get(id);wait.delete(id);if(f)f(v);};
const serve='const E=Engine();let r=0;onmessage=e=>{const d=e.data;if(d.R!==r)E.setBoard(r=d.R);let v;if(d.what==="odds"){const s=E.from(d.moves);if(!s.e)v=s.s0>s.s1?1:0;else{const k=E.search(s,2500,400).kids[0];v=s.t===0?k.v:1-k.v;}}else v=E.choose(d.moves,d.who);postMessage({id:d.id,v});};';
try{W=new Worker(URL.createObjectURL(new Blob([$('engine').textContent+serve],{type:'text/javascript'})));W.onmessage=e=>reply(e.data.id,e.data.v);W.onerror=()=>{W=null;};}catch(e){W=null;}
let E2=null;
function ask(d){return new Promise(ok=>{const id=++ticket;wait.set(id,ok);d.id=id;d.R=G.R;
  if(W)W.postMessage(d);else setTimeout(()=>{E2=E2||Engine();E2.setBoard(d.R);let v;if(d.what==='odds'){const s=E2.from(d.moves);if(!s.e)v=s.s0>s.s1?1:0;else{const k=E2.search(s,800,200).kids[0];v=s.t===0?k.v:1-k.v;}}else v=E2.choose(d.moves,d.who);reply(id,v);},30);});}

/* ---------- sound: a plop whose pitch falls as groups grow */
let AC=null;
function plop(size,when=0,gain=1){if(!G.snd)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();
  const t=AC.currentTime+when,scale=[0,2,4,7,9],n=Math.min(size-1,14),st=14-(Math.floor(n/5)*12+scale[n%5]);const f=330*Math.pow(2,st/12);
  const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.setValueAtTime(f*.62,t);o.frequency.exponentialRampToValueAtTime(f,t+.07);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.22*gain,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+.42);o.connect(g).connect(AC.destination);o.start(t);o.stop(t+.45);
  const o2=AC.createOscillator(),g2=AC.createGain();o2.frequency.value=f*2.76;g2.gain.setValueAtTime(.05*gain,t+.02);g2.gain.exponentialRampToValueAtTime(.0005,t+.16);o2.connect(g2).connect(AC.destination);o2.start(t);o2.stop(t+.2);}catch(e){}}

/* ---------- drawing */
const gl=$('gl').getContext('webgl2',{alpha:false,antialias:false,preserveDrawingBuffer:true}),cx=$('top').getContext('2d'),flat=gl?null:$('gl').getContext('2d');
let U=null,S=50,mid=[0,0],dpr=1,wd=0,ht=0,light=[-3,-4],lightTo=[-3,-4],dirty=true,css={};
if(gl){const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))console.error(gl.getShaderInfoLog(x));return x;};
  const P=gl.createProgram();gl.attachShader(P,sh(gl.VERTEX_SHADER,'#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}'));gl.attachShader(P,sh(gl.FRAGMENT_SHADER,$('fs').textContent.trim()));gl.linkProgram(P);if(!gl.getProgramParameter(P,gl.LINK_STATUS))console.error(gl.getProgramInfoLog(P));gl.useProgram(P);
  U={};for(const n of['px','S','R','mid','light','bg','plate','cel'])U[n]=gl.getUniformLocation(P,n);}
const hex=c=>{c=c.trim();return[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255);};
function theme(){const s=getComputedStyle(document.documentElement);for(const k of['ground','plate','ink','mark'])css[k]=s.getPropertyValue('--'+k).trim();dirty=true;}
new MutationObserver(theme).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',theme);
let radius=5; // radius of the board on show
function size(){const r=$('stage').getBoundingClientRect();dpr=Math.min(2,devicePixelRatio||1);wd=Math.round(r.width*dpr);ht=Math.round(r.height*dpr);for(const c of[$('gl'),$('top')]){if(c.width!==wd||c.height!==ht){c.width=wd;c.height=ht;}}
  S=Math.min(wd/(2*radius-1+1.15),ht/((2*radius-2)*.866+1.95));mid=[wd/2,ht/2-S*.03];dirty=true;}
const ro=new ResizeObserver(size);ro.observe($('stage'));
const XY=i=>{const[q,r]=E.cells[i];return[mid[0]+S*(q+r/2),mid[1]+S*r*.8660254];};

// what each cell looks like right now: amount of plum, amount of cream, each with its own running change
let look=[];
const blank=()=>{look=E.cells.map(()=>({a:0,b:0,fa:0,fb:0,ta:0,tb:0,t0:0,d:1}));};
const spring=x=>x>=1?1:1-Math.exp(-6*x)*Math.cos(9*x);
function to(i,v,delay,now,dur){const c=look[i];step(c,now);c.fa=c.a;c.fb=c.b;c.ta=v===0?1:0;c.tb=v===1?1:0;c.t0=now+delay;c.d=dur;}
function step(c,now){const x=Math.max(0,Math.min(1,(now-c.t0)/c.d));const s=c.ta+c.tb>c.fa+c.fb+.5?spring(x):x*x*(3-2*x);c.a=c.fa+(c.ta-c.fa)*s;c.b=c.fb+(c.tb-c.fb)*s;return x<1;}
function snap(b){look.forEach((c,i)=>{c.fa=c.ta=c.a=b[i]===0?1:0;c.fb=c.tb=c.b=b[i]===1?1:0;c.d=1;c.t0=0;});dirty=true;}
let phases=[],busyTill=0; // number labels to show, by time: {t, b, flash:Set, eq}
const cel=new Float32Array(484);

function groupsOf(b){const seen=new Set(),out=[];b.forEach((v,i)=>{if(v<0||seen.has(i))return;const c=[i];seen.add(i);for(let h=0;h<c.length;h++)for(let d=0;d<6;d++){const y=E.nb[c[h]*6+d];if(y>=0&&b[y]===v&&!seen.has(y)){seen.add(y);c.push(y);}}
  let x=0,y=0;for(const k of c){x+=E.cells[k][0]+E.cells[k][1]/2;y+=E.cells[k][1]*.866;}x/=c.length;y/=c.length;
  let at=c[0],bd=1e9;for(const k of c){let f=0;for(let d=0;d<6;d++){const z=E.nb[k*6+d];if(z>=0&&b[z]===v)f++;}const dd=(E.cells[k][0]+E.cells[k][1]/2-x)**2+(E.cells[k][1]*.866-y)**2-f*.02;if(dd<bd){bd=dd;at=k;}}
  out.push({v,cells:c,n:c.length,at});});return out;}

function outline(cells,color,w,off=0,dash){ // trace round a set of cells
  const set=new Set(cells),r=S*(.5+off);cx.beginPath();for(const i of cells){const[x,y]=XY(i);for(let d=0;d<6;d++){if(set.has(E.nb[i*6+d]))continue;const a=d*Math.PI/3;const R2=r/Math.cos(Math.PI/6);cx.moveTo(x+R2*Math.cos(a-Math.PI/6),y+R2*Math.sin(a-Math.PI/6));cx.lineTo(x+R2*Math.cos(a+Math.PI/6),y+R2*Math.sin(a+Math.PI/6));}}
  cx.strokeStyle=color;cx.lineWidth=w;cx.lineCap='round';cx.setLineDash(dash||[]);cx.stroke();cx.setLineDash([]);}

// what a move at i would do, for the help marks and the line of text
function foresee(i){const s=cur();if(!s||i<0||s.b[i]>=0)return null;const c=E.newPos().copy(s),log=[];const got=c.play(i,log);const g=c.group(i);let risk=0,riskCells=[];if(c.e)for(const x of E.gains(c))if(x.g>risk){risk=x.g;const l=[];E.newPos().copy(c).play(x.m,l);riskCells=l.flatMap(q=>q.cells);}
  let first=1;{const seen=new Set();for(let d=0;d<6;d++){const y=E.nb[i*6+d];if(y>=0&&s.b[y]===s.t){const f=s.find(y);if(!seen.has(f)){seen.add(f);first+=s.z[f];}}}}
  return{i,first,got,log,end:g.length,cells:g,risk,riskCells:riskCells.filter(k=>k!==i)};}
let seenAhead=null;
const myTurn=()=>L?L.live:(!thinking&&view===null&&pos.e>0&&(G.who==='friend'||pos.t===G.you));

function draw(now){
  let moving=now<busyTill;for(const c of look)if(step(c,now))moving=true;
  for(let k=0;k<2;k++){const d=lightTo[k]-light[k];if(Math.abs(d)>.02){light[k]+=still?d:d*.09;moving=true;}}
  const s=cur(),shownHover=myTurn()&&now>=busyTill?hover:-1;
  cel.fill(0);E.cells.forEach(([q,r],i)=>{const k=((q+5)+(r+5)*11)*4,c=look[i];cel[k]=c.a;cel[k+1]=c.b;cel[k+2]=i===shownHover?1:0;cel[k+3]=1;});
  if(shownHover>=0&&s.b[shownHover]<0){const[q,r]=E.cells[shownHover];const k=((q+5)+(r+5)*11)*4;cel[k+s.t]=Math.max(cel[k+s.t],.55);}
  if(gl){gl.viewport(0,0,wd,ht);gl.uniform2f(U.px,wd,ht);gl.uniform1f(U.S,S);gl.uniform1f(U.R,radius);gl.uniform2f(U.mid,mid[0],mid[1]);gl.uniform2f(U.light,light[0],light[1]);gl.uniform3fv(U.bg,hex(css.ground));gl.uniform3fv(U.plate,hex(css.plate));gl.uniform4fv(U.cel,cel);gl.drawArrays(gl.TRIANGLES,0,3);}
  else{flat.fillStyle=css.ground;flat.fillRect(0,0,wd,ht);E.cells.forEach((_,i)=>{const[x,y]=XY(i),c=look[i];flat.beginPath();flat.arc(x,y,S*(c.a+c.b>.3?.45:.33),0,7);flat.fillStyle=c.a>.3?'#2f1140':c.b>.3?'#ffeccb':css.plate;flat.fill();});}
  // labels and marks
  cx.clearRect(0,0,wd,ht);
  let ph=null;for(const p of phases)if(now>=p.t)ph=p;
  const b=ph?ph.b:s.b;cx.textAlign='center';cx.textBaseline='middle';
  for(const g of groupsOf(Array.from(b))){const[x,y]=XY(g.at),fl=ph&&ph.flash&&g.cells.some(c=>ph.flash.has(c));let z=S*(g.n>9?.48:.5);if(fl)z*=1.25+.12*Math.sin((now-ph.t)/70);cx.font='800 '+z+'px Figtree,system-ui,sans-serif';cx.fillStyle=g.v===0?'#ffeccb':'#2f1140';cx.fillText(g.n,x,y+z*.04);if(fl)outline(g.cells,css.mark,S*.07,-.02);}
  const last=L?-1:(view===null?G.moves:G.moves.slice(0,view)).at(-1);
  if(last!==undefined&&last>=0&&now>=busyTill){const[x,y]=XY(last);const v=(view===null?pos:shown).b[last];cx.beginPath();cx.arc(x,y,S*.36,0,7);cx.strokeStyle=v===0?'#ff9d7e':'#e0623f';cx.lineWidth=S*.045;cx.stroke();}
  if(now>=busyTill&&hintAt>=0&&hintAt!==shownHover){const[x,y]=XY(hintAt);cx.beginPath();cx.arc(x,y,S*(.3+.03*Math.sin(now/200)),0,7);cx.strokeStyle=css.mark;cx.lineWidth=S*.08;cx.stroke();moving=!still||moving;}
  if(shownHover>=0&&s.b[shownHover]<0){const[x,y]=XY(shownHover);
    if(helpOn()&&seenAhead&&seenAhead.i===shownHover){const f=seenAhead;for(const l of f.log)outline(l.cells,css.mark,S*.08,-.02);
      if(f.risk&&!L)for(const k of f.riskCells){const[u,v]=XY(k);cx.beginPath();cx.arc(u,v,S*.4,0,7);cx.setLineDash([S*.09,S*.09]);cx.strokeStyle='#fff';cx.lineWidth=S*.05;cx.stroke();cx.setLineDash([]);}
      cx.font='800 '+S*.34+'px Figtree,system-ui,sans-serif';cx.fillStyle=s.t===0?'#ffeccb':'#2f1140';cx.fillText(f.first,x,y);}
    if(document.activeElement===$('top')&&keyCell===shownHover){cx.beginPath();cx.arc(x,y,S*.45,0,7);cx.strokeStyle=css.mark;cx.lineWidth=S*.05;cx.stroke();}}
  return moving;}
const helpOn=()=>L||G.help;
function loop(){const now=performance.now();if(dirty||now<busyTill+50){dirty=false;if(draw(now))dirty=true;}requestAnimationFrame(loop);}

/* ---------- putting a stone down */
let shown=null;
function animate(s,m,after){ // s is the position before; returns the position after
  const now=performance.now(),me=s.t,a=E.newPos().copy(s),log=[],token=++animate.k;a.play(m,log);
  const b=Array.from(s.b);b[m]=me;const P=still?10:1;let t=now;to(m,me,0,now,still?1:420);phases=[{t:now,b:b.slice()}];
  const g0=groupsOf(b).find(g=>g.cells.includes(m));plop(g0.n);
  t+=still?250:430;
  log.forEach((l,k)=>{const att=groupsOf(b).find(g=>g.cells.includes(m));phases.push({t,b:b.slice(),flash:new Set([...l.cells,...att.cells])});
    const hold=still?500:620;const dist=new Map([[m,0]]),q=[m];while(q.length){const x=q.shift();for(let d=0;d<6;d++){const y=E.nb[x*6+d];if(y>=0&&!dist.has(y)){dist.set(y,dist.get(x)+1);q.push(y);}}}
    let far=0;for(const c of l.cells){const w=still?0:dist.get(c)*55;far=Math.max(far,w);const c0=t+hold+w;const cc=c;setTimeout(()=>{if(token!==animate.k)return;to(cc,me,0,performance.now(),still?1:380);dirty=true;},c0-now);b[c]=me;}
    const n=groupsOf(b).find(g=>g.cells.includes(m)).n;const at=(t+hold-now)/1000;for(let i=0;i<Math.min(5,l.cells.length);i++)plop(Math.max(1,l.size-i),at+i*.055,.6);plop(n,at+.3,1);
    t+=hold+far+(still?50:330);phases.push({t,b:b.slice()});t+=still?200:260;});
  busyTill=t+(log.length?60:-60);dirty=true;setTimeout(()=>{if(token!==animate.k)return;phases=[];snap(a.b);dirty=true;after&&after(a,log);},busyTill-now+10);return a;}
animate.k=0;
const stop=()=>{animate.k++;phases=[];busyTill=0;};

function say(t){$('say').textContent=t;}
function tell(){if(L)return;if(seenAhead&&G.help&&myTurn()&&hover>=0){const f=seenAhead;let t=f.first===1?'A group of its own.':'Makes a group of '+f.first+'.';if(f.got)t='Makes '+f.first+' and takes '+f.log.map(l=>l.cells.length>l.size?l.cells.length/l.size+' groups of '+l.size:l.size).join(', then ')+'.';if(f.risk)t+=' '+NAME[cur().t^1]+' could then take '+f.risk+'.';say(t);return;}say(status);}
let status='';
function panel(){
  const s=view===null?pos:shown,over=!pos.e,fr=G.who==='friend',nm=fr?'':foe(G.who)[1];
  const label=v=>fr?NAME[v]:v===G.you?'You':nm;
  for(const[v,id]of[[0,'pA'],[1,'pB']]){const e=$(id);e.querySelector('b').textContent=v?s.s1:s.s0;e.querySelector('span').textContent=label(v);e.classList.toggle('on',!over&&view===null&&pos.t===v);}
  $('left').textContent=over&&view===null?'Full board':s.e+' to go';
  $('undo').disabled=!G.moves.length||(!fr&&G.moves.length===1&&G.you===1);$('hint').disabled=!myTurn()&&!over||over;$('swap').hidden=fr||G.moves.length>0;
  document.querySelectorAll('#foes button').forEach(b=>{b.setAttribute('aria-pressed',b.dataset.k===G.who);const w=G.won[b.dataset.k];b.querySelector('i').textContent=w&&(w[0]||w[1])?w[0]+' won, '+w[1]+' lost':'';});
  document.querySelectorAll('#size button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.r===G.R));
  $('help').checked=G.help;$('snd').checked=G.snd;$('look').classList.toggle('on',over&&!L);$('app').classList.toggle('over',over&&!L);
  if(over){const m=pos.s0-pos.s1,w=m>0?0:1,d=Math.abs(m);status=fr?NAME[w]+' wins by '+d+'.':w===G.you?'You beat the '+nm.toLowerCase()+' by '+d+'.':'The '+nm.toLowerCase()+' wins by '+d+'.';}
  else if(fr)status=NAME[pos.t]+' to play.';
  else if(pos.t===G.you)status=G.moves.length?'Your turn.':'You are '+NAME[G.you].toLowerCase()+' and you go first. Any hollow will do.';
  else status='The '+nm.toLowerCase()+' is thinking.';
  tell();dirty=true;}

function start(){stop();L=null;lesson=-1;$('app').classList.remove('teach');radius=G.R;E.setBoard(G.R);
  try{pos=E.from(G.moves);if(new Set(G.moves).size!==G.moves.length||G.moves.some(m=>!(m>=0&&m<E.N)))throw 0;}catch(e){G.moves=[];pos=E.newPos();}
  view=null;shown=pos;hover=-1;hintAt=-1;seenAhead=null;odds=[];thinking=false;game++;blank();snap(pos.b);size();panel();save();if(!pos.e)finish();else foeMove();}
let game=0;
function fresh(){G.moves=[];G.counted=false;start();}
function place(m){if(L)return lessonMove(m);if(!myTurn()||performance.now()<busyTill||pos.b[m]>=0)return;go(m);}
function go(m){G.met=true;const g=game,was=pos;hover=-1;seenAhead=null;hintAt=-1;G.moves.push(m);
  pos=animate(was,m,()=>{if(g!==game)return;panel();if(!pos.e)finish();else foeMove();});shown=pos;save();panel();}
async function foeMove(){if(G.who==='friend'||pos.t===G.you||!pos.e)return;thinking=true;panel();const g=game,k=G.moves.length,t=Date.now();const m=await ask({what:'move',moves:G.moves.slice(),who:G.who});
  await new Promise(r=>setTimeout(r,Math.max(0,420-(Date.now()-t))));if(g!==game||k!==G.moves.length)return;thinking=false;go(m);}
$('undo').onclick=()=>{if(!G.moves.length)return;const n=G.who==='friend'?1:0;if(n)G.moves.pop();else{do G.moves.pop();while(G.moves.length&&(G.moves.length&1)!==G.you);}start();};
$('hint').onclick=async()=>{if(!myTurn())return;const g=game,k=G.moves.length;say('Thinking it over.');const m=await ask({what:'move',moves:G.moves.slice(),who:'heron'});if(g===game&&k===G.moves.length){hintAt=m;dirty=true;say('The heron would go here.');}};
$('swap').onclick=()=>{G.you^=1;fresh();};
$('new').onclick=()=>{if(G.who!=='friend'&&G.moves.length)G.you^=1;fresh();};

/* ---------- after the game: how the odds moved, and a way to look back */
async function finish(){if(!G.counted&&G.who!=='friend'){G.counted=true;const w=G.won[G.who]=G.won[G.who]||[0,0];w[(pos.s0>pos.s1?0:1)===G.you?0:1]++;}save();panel();
  const g=game,n=G.moves.length;odds=[.5];$('turn').textContent='Looking back over the game.';graph();
  for(let k=1;k<=n;k++){const v=await ask({what:'odds',moves:G.moves.slice(0,k)});if(g!==game)return;odds[k]=v;graph();}
  let at=1,bd=0;for(let k=1;k<=n;k++){const d=Math.abs(odds[k]-odds[k-1]);if(d>bd){bd=d;at=k;}}
  const by=(at-1)&1,who=G.who==='friend'?NAME[by]+'’s':by===G.you?'your':'the '+foe(G.who)[1].toLowerCase()+'’s';$('turn').textContent='The biggest swing was '+who+' stone at move '+at+'. Drag along the chart to look back.';}
function graph(){const w=$('graph').clientWidth||600,h=92,n=E.N,X=k=>6+k/n*(w-12),Y=v=>6+(1-v)*(h-12);let p='';odds.forEach((v,k)=>p+=(k?'L':'M')+X(k).toFixed(1)+' '+Y(v).toFixed(1));const last=odds.length-1;
  $('graph').innerHTML=`<rect width="${w}" height="${h}" fill="#ffeccb"/><path d="${p}L${X(last)} ${h} L${X(0)} ${h}Z" fill="#2f1140"/><path d="M0 ${h/2}H${w}" stroke="#ee7a5c" stroke-width="2" stroke-dasharray="3 5"/>`+(view!==null?`<path d="M${X(view)} 0V${h}" stroke="#0d8896" stroke-width="4"/>`:'')+`<text x="12" y="${h-12}" fill="#ffeccb" font-weight="600" font-size="14">Plum’s chances</text>`;}
function scrub(e){if(pos.e)return;const r=$('graph').getBoundingClientRect();goTo(Math.round((e.clientX-r.left-6)/(r.width-12)*E.N));}
function goTo(k){k=Math.max(0,Math.min(E.N,k));view=k===E.N?null:k;shown=E.from(G.moves.slice(0,k));stop();snap(shown.b);graph();panel();say(view===null?status:'After move '+k+' of '+E.N+'.');}
$('graph').onpointerdown=e=>{$('graph').setPointerCapture(e.pointerId);scrub(e);};$('graph').onpointermove=e=>{if(e.buttons)scrub(e);};

/* ---------- the lesson: five small boards */
const LESSON=[
 {b:Array(19).fill(-1),h:'Put a stone down',p:'You are plum. Touch any hollow. Stones never move once they are down.',ok:()=>true,yes:'That is a group of one. The number always tells you how big a group is.'},
 {b:[-1,-1,-1,-1,-1,-1,-1,-1,-1,1,-1,-1,-1,-1,-1,-1,-1,-1,-1],h:'Match it',p:'Cream has a group of one. Put your stone right beside it, so that your group is the same size.',ok:g=>g===1,yes:'One and one: equal, so it turned to your colour. Now you have a group of two.',no:'Your stone has to touch the cream one.'},
 {b:[-1,1,-1,-1,-1,1,1,-1,-1,-1,-1,-1,-1,-1,0,-1,-1,-1,0],h:'Grow until you match',p:'Cream has three. You have two. Make yours exactly three while touching theirs.',ok:g=>g===3,yes:'Three matched three. Had you been any bigger, nothing would have happened. Only an exact match counts.',no:'The new stone must join your two and touch the cream three.'},
 {b:[-1,-1,-1,1,1,1,1,-1,-1,-1,0,-1,-1,1,-1,-1,1,-1,-1],h:'Set off a chain',p:'One stone here can take all six cream stones. Which?',ok:g=>g===6,yes:'Two took two, which made four, and four took four. After every capture the bigger group looks around again.',no:'Not that one. Think of what size you will be after the first capture.'},
 {b:[0,-1,-1,-1,0,0,-1,-1,-1,1,-1,-1,-1,-1,1,-1,-1,1,-1],h:'Mind the gap of one',p:'Three each. If you grow to four, cream can grow to four as well and take you. Find a move that leaves nothing of yours to take.',ok:(g,s)=>!Math.max(...E.gains(s).map(x=>x.g)),yes:'Safe. Being exactly one bigger than your neighbour is the dangerous place to stand.',no:'Cream matched you. Try a quieter spot.',answer:true}];
function teach(k){stop();game++;lesson=k;const l=LESSON[k];E.setBoard(3);radius=3;$('app').classList.add('teach');$('look').classList.remove('on');$('app').classList.remove('over');
  L={pos:E.setup(l.b,0),live:true};hover=-1;seenAhead=null;hintAt=-1;keyCell=-1;blank();snap(l.b);size();$('dots').innerHTML=LESSON.map((_,i)=>`<span class="${i<=k?'d':''}"></span>`).join('');
  $('lt').textContent=l.h;$('lp').textContent=l.p;$('next').hidden=true;$('again').hidden=true;$('next').textContent=k===4?'Play the wren':'Next';say('');}
function lessonMove(m){if(!L.live||performance.now()<busyTill||L.pos.b[m]>=0)return;const l=LESSON[lesson],me=L,s0=L.pos;L.live=false;hover=-1;seenAhead=null;
  L.pos=animate(s0,m,(s,log)=>{if(L!==me)return;const got=log.reduce((a,x)=>a+x.cells.length,0),ok=l.ok(got,s);
    const done=()=>{$('lp').textContent=ok?l.yes:l.no;$('next').hidden=!ok;$('again').hidden=ok;if(ok)$('next').focus({preventScroll:true});dirty=true;};
    if(!ok&&l.answer){const r=E.gains(s).sort((a,b)=>b.g-a.g)[0];setTimeout(()=>{if(L===me)L.pos=animate(s,r.m,done);},350);}else done();});}
$('next').onclick=()=>{if(lesson<4)teach(lesson+1);else{G.met=true;G.who='wren';G.you=0;fresh();}};
$('again').onclick=()=>teach(lesson);$('skip').onclick=()=>{G.met=true;start();};$('learn').onclick=()=>{save();teach(0);scrollTo(0,0);};

/* ---------- hands */
function cellAt(e){const r=$('top').getBoundingClientRect(),x=(e.clientX-r.left)*wd/r.width,y=(e.clientY-r.top)*ht/r.height;let b=-1,bd=S*.52;for(let i=0;i<E.N;i++){const[u,v]=XY(i),d=Math.hypot(u-x,v-y);if(d<bd){bd=d;b=i;}}return b;}
function point(i){const s=cur();if(i>=0&&(!myTurn()||s.b[i]>=0))i=-1;if(i===hover)return;hover=i;seenAhead=i>=0&&helpOn()?foresee(i):null;tell();dirty=true;}
const T=$('top');
T.addEventListener('pointermove',e=>{const r=T.getBoundingClientRect();lightTo=[((e.clientX-r.left)*wd/r.width-mid[0])/S,((e.clientY-r.top)*ht/r.height-mid[1])/S];dirty=true;if(e.pointerType!=='touch'){keyCell=-1;point(cellAt(e));T.style.cursor=hover>=0?'pointer':'default';}});
T.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')point(-1);});
T.addEventListener('click',e=>{const i=cellAt(e);if(i<0)return point(-1);if(e.pointerType==='touch'&&G.help&&!L&&hover!==i){point(i);return;}place(i);});
T.addEventListener('keydown',e=>{const k={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(k){e.preventDefault();if(keyCell<0||keyCell>=E.N)keyCell=E.N>>1;else{const[a,b]=XY(keyCell);let best=keyCell,bs=1e9;for(let i=0;i<E.N;i++){const[x,y]=XY(i),u=(x-a)/S,v=(y-b)/S,f=u*k[0]+v*k[1],s=Math.abs(u*k[1])+Math.abs(v*k[0]);if(f<.3)continue;const c=f+s*2;if(c<bs){bs=c;best=i;}}keyCell=best;}
    hover=-1;const s=cur();if(s.b[keyCell]<0)point(keyCell);else{hover=keyCell;seenAhead=null;const n=s.z[s.find(keyCell)];say(NAME[s.b[keyCell]]+', group of '+n+'.');}dirty=true;}
  else if((e.key==='Enter'||e.key===' ')&&keyCell>=0){e.preventDefault();place(keyCell);}});

/* ---------- the animals, drawn from the same two glazes */
const eye=(x,y,c='#fff')=>`<circle cx="${x}" cy="${y}" r="3.4" fill="${c}"/><circle cx="${x}" cy="${y}" r="1.7" fill="#1c0a26"/>`;
const ART={
 wren:`<circle cx="23" cy="23" r="22" fill="#f7a07f"/><path d="M36 15l7-8 1 5-6 8z" fill="#8a4a2c"/><ellipse cx="25" cy="27" rx="14" ry="12" fill="#a65c36"/><ellipse cx="22" cy="31" rx="9" ry="7" fill="#ffeccb"/><path d="M12 21l-8 1 7 4z" fill="#2f1140"/>${eye(17,21)}`,
 magpie:`<circle cx="23" cy="23" r="22" fill="#8fd6d6"/><path d="M28 30l16 9-19 0z" fill="#12507a"/><ellipse cx="24" cy="27" rx="13" ry="12" fill="#241033"/><ellipse cx="25" cy="33" rx="9" ry="6" fill="#fff"/><path d="M13 18L2 22l12 4z" fill="#241033"/>${eye(18,20)}<circle cx="4" cy="26" r="3" fill="#ffd34d"/>`,
 hedgehog:`<circle cx="23" cy="23" r="22" fill="#ffd38a"/><path d="M12 33l1-10-2-6 6 1 1-7 5 4 4-6 3 6 6-2-1 6 6 2-4 5 3 6z" fill="#5a3340"/><path d="M4 31q6-11 15-9 6 2 5 11H8q-4 0-4-2z" fill="#ffeccb"/><circle cx="5" cy="30" r="2.6" fill="#2f1140"/>${eye(14,26)}`,
 fox:`<circle cx="23" cy="23" r="22" fill="#5c3673"/><path d="M8 7l9 7h12l9-7 1 17-16 17L7 24z" fill="#e8622f"/><path d="M7 24l9 2 7 9 7-9 9-2-16 17z" fill="#ffeccb"/><circle cx="23" cy="38" r="2.6" fill="#1c0a26"/><path d="M13 21l6 3M33 21l-6 3" stroke="#1c0a26" stroke-width="2.6" stroke-linecap="round"/>`,
 heron:`<circle cx="23" cy="23" r="22" fill="#a9d9ee"/><path d="M30 45q3-9-4-15-7-6 0-13" fill="none" stroke="#7189a6" stroke-width="7" stroke-linecap="round"/><circle cx="25" cy="15" r="7" fill="#f3f7fa"/><path d="M24 9q8-2 15 3-8 0-11 3z" fill="#2f1140"/><path d="M20 13L1 20l19 0z" fill="#f2a33a"/>${eye(23,14,'#ffe27a')}`,
 owl:`<circle cx="23" cy="23" r="22" fill="#d9c7f2"/><path d="M8 8l8 5h14l8-5 0 20q-3 15-15 15T8 28z" fill="#6b4a35"/><circle cx="16" cy="21" r="8" fill="#ffeccb"/><circle cx="30" cy="21" r="8" fill="#ffeccb"/><circle cx="16" cy="21" r="4.4" fill="#1c0a26"/><circle cx="30" cy="21" r="4.4" fill="#1c0a26"/><circle cx="17.5" cy="19.5" r="1.4" fill="#fff"/><circle cx="31.5" cy="19.5" r="1.4" fill="#fff"/><path d="M20 27h6l-3 6z" fill="#f2a33a"/>`,
 friend:`<circle cx="23" cy="23" r="22" fill="#f79274"/><circle cx="17" cy="25" r="11" fill="#2f1140"/><circle cx="30" cy="25" r="11" fill="#ffeccb"/><circle cx="15" cy="23" r="1.6" fill="#ffeccb"/><circle cx="21" cy="23" r="1.6" fill="#ffeccb"/><path d="M15 28q3 3 6 0" stroke="#ffeccb" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="27" cy="23" r="1.6" fill="#2f1140"/><circle cx="33" cy="23" r="1.6" fill="#2f1140"/><path d="M27 28q3 3 6 0" stroke="#2f1140" stroke-width="1.8" fill="none" stroke-linecap="round"/>`};
$('foes').innerHTML=FOES.map(([k,n,d])=>`<button data-k="${k}"><svg viewBox="0 0 46 46" aria-hidden="true">${ART[k]}</svg><span><strong>${n}</strong>${d}</span><i></i></button>`).join('');
$('foes').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.k!==G.who){G.who=b.dataset.k;if(G.who!=='friend')G.you=0;fresh();scrollTo({top:0,behavior:still?'auto':'smooth'});}};
$('size').onclick=e=>{const r=+e.target.dataset.r;if(r&&r!==G.R){G.R=r;fresh();}};
$('help').onchange=e=>{G.help=e.target.checked;hover=-1;seenAhead=null;save();panel();};$('snd').onchange=e=>{G.snd=e.target.checked;save();if(G.snd)plop(3);};
theme();const first=!G.met;start();if(first)teach(0);loop();document.fonts&&document.fonts.ready.then(()=>dirty=true);
window.__t={G,get pos(){return cur();},XY,E,snap,go,start,get dpr(){return dpr;},get busy(){return performance.now()<busyTill||thinking;},set(m){G.moves=m;G.counted=true;start();}};
