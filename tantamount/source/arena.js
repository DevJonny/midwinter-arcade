const E=require('./engine.js')();const[,,R,a,b,n,cap]=process.argv;E.setBoard(+R);const t0=Date.now();let w=0,f=0,caps=[0,0],big=0,k=0,tm={},ct={};
while(k<+n&&Date.now()-t0<(+cap||50)*1000){const mv=[];const s=E.newPos();const A=k&1;while(s.e){const who=s.t===A?a:b;const t=Date.now();const m=E.choose(mv,who);tm[who]=(tm[who]||0)+Date.now()-t;ct[who]=(ct[who]||0)+1;const side=s.t===A?0:1;const g=s.play(m);if(g)caps[side]++;mv.push(m);
 // invariant check: groups by flood fill equal union-find
 if(k<2)for(let i=0;i<E.N;i++)if(s.b[i]>=0){const st=[i],v=new Set(st);while(st.length){const x=st.pop();for(let d=0;d<6;d++){const y=E.nb[x*6+d];if(y>=0&&s.b[y]===s.b[i]&&!v.has(y)){v.add(y);st.push(y);}}}if(v.size!==s.z[s.find(i)]||s.group(i).length!==v.size)throw'bad';}
 }
 if(s.s0+s.s1!==E.N)throw'count';w+=(s.s0>s.s1?0:1)===A;f+=s.s0>s.s1;k++;}
console.log(`R${R} ${a} v ${b}: ${w}/${k} first ${f}/${k} caps/game ${(caps[0]/k).toFixed(1)} v ${(caps[1]/k).toFixed(1)} ms/move ${Object.entries(tm).map(([x,y])=>x+' '+(y/ct[x]).toFixed(0)).join(', ')}`);
