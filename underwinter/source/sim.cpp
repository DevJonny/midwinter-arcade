// Winter burrow simulator. rooms are masks over a 12x9 grid.
#include <bits/stdc++.h>
#include <thread>
#include <atomic>
using namespace std;
typedef unsigned __int128 M;
const int W=12,H=9,N=W*H,T=18;
enum{BADGER,MOLE,TOAD,RABBIT,MOUSE,HEDGE,LARDER};
const char*NM[]={"badger","mole","toad","rabbit","mouse","hedgehog","larder"};
inline M bit(int i){return (M)1<<i;}
inline int pc(M m){return __builtin_popcountll((uint64_t)m)+__builtin_popcountll((uint64_t)(m>>64));}
M COLA,COLZ,ALL;
inline M nb(M m){return ((((m&~COLZ)<<1)|((m&~COLA)>>1)|(m<<W)|(m>>W))&ALL)&~m;}
struct Map{M stone=0,water=0,food=0,worm=0,start=0;vector<string>s;};
// ---- rule knobs
struct Rules{int cap=4,no=-1,fullhouse=5,mouse=2,toad=2,hedge=5,rabbit=1,foodpts=2,startworm=1,wormpts=1,hungry=0,frost=1,badgerOff=0,moleOff=0,rabbitL=1;bool larderBig=false;}R;
struct Pl{M m,n;int8_t size,row,water,food,worm;};
vector<Pl>P[7]; // 0 = single square
Map mp;
void build(vector<string>s){mp=Map();mp.s=s;COLA=COLZ=ALL=0;
 for(int i=0;i<N;i++){ALL|=bit(i);if(i%W==0)COLA|=bit(i);if(i%W==W-1)COLZ|=bit(i);
  char c=s[i/W][i%W];if(c=='#')mp.stone|=bit(i);if(c=='~')mp.water|=bit(i);if(c=='f')mp.food|=bit(i);if(c=='*')mp.worm|=bit(i);if(c=='@')mp.start|=bit(i);}
 vector<vector<pair<int,int>>>S={{{0,0}},{{0,0},{1,0}},{{0,0},{1,0},{0,1}},{{0,0},{1,0},{2,0}},{{0,0},{1,0},{0,1},{1,1}},{{0,0},{1,0},{2,0},{0,1}},{{0,0},{1,0},{2,0},{0,1},{1,1}}};
 M bad=mp.stone|mp.water|mp.start;
 for(int k=0;k<7;k++){P[k].clear();set<pair<uint64_t,uint64_t>>seen;
  for(int o=0;o<8;o++)for(int i=0;i<N;i++){M m=0;bool ok=true;int mr=0;vector<pair<int,int>>q;
   for(auto[x,y]:S[k]){int a=x,b=y;if(o&4)a=-a;for(int r=0;r<(o&3);r++){int t=a;a=-b;b=t;}q.push_back({a+i%W,b+i/W});}
   for(auto[a,b]:q){if(a<0||b<0||a>=W||b>=H){ok=false;break;}m|=bit(b*W+a);mr=max(mr,b);}
   if(!ok||(m&bad))continue;if(!seen.insert({(uint64_t)m,(uint64_t)(m>>64)}).second)continue;
   M n=nb(m);P[k].push_back({m,n,(int8_t)pc(m),(int8_t)mr,(int8_t)pc(n&mp.water),(int8_t)pc(m&mp.food),(int8_t)pc(m&mp.worm)});}}
}
const int depthPts[H]={1,1,2,2,3,3,4,4,5};
struct Room{M m,n;int8_t kind,size,row,water,food;uint32_t adj;};
struct St{M dug;int n=0,worms;Room r[T];};
St init(){St s;s.dug=mp.start;s.worms=R.startworm;return s;}
M frost(int t){if(!R.frost)return 0;M f=0;int rows=t>=12?4:t>=6?2:0;for(int i=0;i<rows*W;i++)f|=bit(i);return f;}
void put(St&s,const Pl&p,int kind){Room&r=s.r[s.n];r={p.m,p.n,(int8_t)kind,p.size,p.row,p.water,p.food,0};
 for(int i=0;i<s.n;i++)if(p.n&s.r[i].m){r.adj|=1u<<i;s.r[i].adj|=1u<<s.n;}
 s.n++;s.dug|=p.m;s.worms+=p.worm;}
// raw points for room i
inline int pts(const Room&r,const uint32_t*km,uint32_t){int v=0;switch(r.kind){
 case BADGER:v=r.size+R.badgerOff;break;case MOLE:v=depthPts[r.row]+R.moleOff;break;case TOAD:v=R.toad*r.water;break;
 case RABBIT:{for(int k=0;k<6;k++)if(r.adj&km[k])v++;v*=R.rabbit;if(R.rabbitL&&(r.adj&km[LARDER]))v++;break;}
 case MOUSE:v=R.mouse*__builtin_popcount(r.adj&km[MOUSE]);break;
 case HEDGE:v=max(0,R.hedge-2*__builtin_popcount(r.adj&~km[LARDER]));break;
 case LARDER:v=R.foodpts*r.food;}return v;}
struct Sc{int total=0,by[7]={},cnt[7]={},fed[7]={},full=0,hungry=0,worms=0,sets=0;};
Sc score(const St&s){Sc o;uint32_t km[7]={};for(int i=0;i<s.n;i++)km[s.r[i].kind]|=1u<<i;int kinds=0;
 for(int i=0;i<s.n;i++){auto&r=s.r[i];o.cnt[r.kind]++;bool fed=r.kind==LARDER||r.food||(r.adj&km[LARDER]);if(!fed){o.hungry++;o.total-=R.hungry;continue;}
  int v=pts(r,km,0);o.by[r.kind]+=v;o.fed[r.kind]++;o.total+=v;if(r.kind!=LARDER)kinds|=1<<r.kind;}
 {int mn=9;for(int k=0;k<6;k++)mn=min(mn,o.fed[k]);o.sets=mn;o.full=R.fullhouse*mn;o.total+=o.full;}o.worms=s.worms;o.total+=s.worms*R.wormpts;return o;}
struct Pol{double w[16];double bias[7]={};bool greedy=false,rnd=false;};
// w: 0 unfed value,1 larder open edge,2 kinds,3 worm,4 frontier,5 hedge risk,6 rabbit growth,7 mouse growth,8 food near,9 water avail,10 use-size cost, 11 larder flat
double evalS(const St&s,const Pol&p,int t){uint32_t km[7]={};for(int i=0;i<s.n;i++)km[s.r[i].kind]|=1u<<i;
 double left=(T-t)/(double)T;double v=0;int kinds=0;int fc[6]={};M block=mp.stone|mp.water|mp.start|s.dug|frost(t);M reach=nb(s.dug)&~block;
 for(int i=0;i<s.n;i++){auto&r=s.r[i];int open=pc(r.n&~block);if(r.kind==LARDER){v+=pts(r,km,0)+left*p.w[1]*min(open,8)+left*p.w[11];continue;}
  bool fed=r.food||(r.adj&km[LARDER]);double x=pts(r,km,0);if(r.kind==HEDGE)x-=left*p.w[5]*open;if(r.kind==RABBIT)x+=left*p.w[6]*open;if(r.kind==MOUSE)x+=left*p.w[7]*open;
  double f=fed?1:(open&&t<T?p.w[0]*min(1.0,left*4):0);v+=x*f;if(!fed)v-=R.hungry*(1-f);if(fed)fc[r.kind]++;v+=p.bias[r.kind]*left;}
 int mn=9,k=0;for(int x:fc)mn=min(mn,x);for(int x:fc)k+=x>mn;v+=R.fullhouse*mn;if(t<T)v+=p.w[2]*k*min(1.0,left*3);
 v+=s.worms*(t<T?max((double)R.wormpts,p.w[3]*min(1.0,left*3)):R.wormpts);
 v+=left*p.w[4]*min(pc(reach),25);M wide=reach|(nb(reach)&~block);v+=left*p.w[8]*pc(wide&mp.food);v+=left*p.w[9]*pc(wide&nb(mp.water));
 return v;}
struct Mv{int k,pi,kind,cost;int how;double v;}; // how 0/1 assignment
void moves(const St&s,int t,int a,int b,vector<Mv>&out,bool useWorm){out.clear();M fr=frost(t);M block=s.dug|fr;int cn[7]={};for(int i=0;i<s.n;i++)cn[s.r[i].kind]++;
 auto add=[&](int sh,int an,int cost,int how){for(int i=0;i<(int)P[sh].size();i++){auto&p=P[sh][i];if((p.m&block)||!(p.n&s.dug))continue;if(an>=0&&cn[an]<R.cap&&an!=R.no)out.push_back({sh,i,an,cost,how,0});out.push_back({sh,i,LARDER,cost,how,0});}};
 bool did[7][7]={};
 auto go=[&](int sh,int an,int c,int how){if(did[sh][an])return;did[sh][an]=1;add(sh,an-1,c,how);};
 if(a==b){for(int x=1;x<=6;x++){go(a,x,0,0);go(x,a,0,1);}}
 else{go(a,b,0,0);go(b,a,0,1);}
 if(useWorm&&s.worms>0&&a!=b)for(int x=1;x<=6;x++){go(a,x,1,0);go(x,b,1,0);go(b,x,1,1);go(x,a,1,1);}
 add(0,-1,0,2);}
struct Rng{uint64_t x;uint64_t operator()(){x^=x<<13;x^=x>>7;x^=x<<17;return x*0x2545F4914F6CDD1DULL;}int d(){return ((*this)()>>33)%6+1;}double u(){return ((*this)()>>11)*0x1p-53;}};
void doMove(St&s,const Mv&m){s.worms-=m.cost;put(s,P[m.k][m.pi],m.kind);}
bool choose(const St&s,int t,int a,int b,const Pol&p,Rng&g,vector<Mv>&buf,Mv&best){moves(s,t,a,b,buf,!p.rnd&&!p.greedy);if(buf.empty())return false;
 if(p.rnd){best=buf[g()%buf.size()];return true;}
 double bv=-1e9;for(auto&m:buf){St q=s;doMove(q,m);double v=p.greedy?score(q).total:evalS(q,p,t+1);if(t+1==T)v=score(q).total;v+=1e-6*g.u();m.v=v;if(v>bv){bv=v;best=m;}}return true;}
struct Stat{int stuck=0,scrape=0,worm=0;int how[2]={};};
St play(const Pol&p,const vector<int>&d,Rng&g,Stat*st=0){St s=init();vector<Mv>buf;for(int t=0;t<T;t++){Mv m;if(!choose(s,t,d[2*t],d[2*t+1],p,g,buf,m)){if(st)st->stuck++;continue;}if(st){st->worm+=m.cost;if(m.how==2)st->scrape++;else st->how[m.how]++;}doMove(s,m);}return s;}
// rollout player
struct RStat{long turns=0,close1=0,close2=0,close3=0,larderAlt=0;double regretSwap=0;int nsw=0;map<int,int>optdist;vector<double>gap;};
St playMC(const Pol&p,const vector<int>&d,Rng&g,int K,int RN,Stat*st=0,RStat*rs=0,vector<Mv>*log=0){St s=init();vector<Mv>buf,b2;
 for(int t=0;t<T;t++){Mv m;if(!choose(s,t,d[2*t],d[2*t+1],p,g,buf,m)){if(st)st->stuck++;continue;}
  sort(buf.begin(),buf.end(),[](auto&a,auto&b){return a.v>b.v;});
  // keep top K but ensure the best of each (how,isLarder,cost) class
  vector<Mv>c;map<int,int>cl;for(auto&x:buf){int id=x.how*4+(x.kind==LARDER)*2+x.cost;if((int)c.size()<K||cl[id]<2)if(cl[id]<K){c.push_back(x);cl[id]++;}if(c.size()>=(size_t)K+10)break;}
  int n=t==T-1?1:RN;uint64_t seed=g();for(auto&x:c)x.v=0;
  for(int r=0;r<n;r++){Rng z{seed+r*7919+1};z();vector<int>dd;for(int i=0;i<2*T;i++)dd.push_back(z.d());
   for(auto&x:c){St q=s;doMove(q,x);for(int u=t+1;u<T;u++){Mv y;if(choose(q,u,dd[2*u],dd[2*u+1],p,z,b2,y))doMove(q,y);}x.v+=score(q).total/(double)n;}}
  sort(c.begin(),c.end(),[](auto&a,auto&b){return a.v>b.v;});m=c[0];
  if(rs&&t<T-1){rs->turns++;double bo[3]={-1e9,-1e9,-1e9};for(auto&x:c)if(!x.cost&&x.how<2){bo[x.how]=max(bo[x.how],x.v);}double gp=fabs(bo[0]-bo[1]);if(bo[0]>-1e8&&bo[1]>-1e8){rs->gap.push_back(gp);} else rs->gap.push_back(99);
   double la=-1e9,an=-1e9;for(auto&x:c)if(!x.cost&&x.how<2)(x.kind==LARDER?la:an)=max(x.kind==LARDER?la:an,x.v);if(fabs(la-an)<1.5)rs->larderAlt++;}
  if(st){st->worm+=m.cost;if(m.how==2)st->scrape++;else st->how[m.how]++;}if(log)log->push_back(m);doMove(s,m);}return s;}
vector<int> dice(uint64_t seed){Rng g{seed*0x9E3779B97F4A7C15ULL+12345};g();g();vector<int>d;for(int i=0;i<2*T;i++)d.push_back(g.d());return d;}
template<class F>void par(int n,F f){atomic<int>i{0};vector<thread>v;for(int k=0;k<4;k++)v.emplace_back([&]{int j;while((j=i++)<n)f(j);});for(auto&x:v)x.join();}
double meanOf(const Pol&p,int n,uint64_t off){vector<int>r(n);par(n,[&](int i){Rng g{off*31+i+99};g();r[i]=score(play(p,dice(off+i),g)).total;});double s=0;for(int x:r)s+=x;return s/n;}
void report(const char*nm,const vector<St>&v,const vector<Stat>&st){int n=v.size();vector<int>tot;double by[7]={},cnt[7]={},fed[7]={},full=0,hun=0,w=0,dug=0;for(auto&s:v){auto o=score(s);tot.push_back(o.total);for(int k=0;k<7;k++)by[k]+=o.by[k],cnt[k]+=o.cnt[k],fed[k]+=o.fed[k];full+=o.sets/(double)1;hun+=o.hungry;w+=o.worms;dug+=pc(s.dug);}
 auto q=tot;sort(q.begin(),q.end());double m=0,sd=0;for(int x:tot)m+=x;m/=n;for(int x:tot)sd+=(x-m)*(x-m);sd=sqrt(sd/n);
 int stuck=0,sc=0,wm=0;for(auto&x:st)stuck+=x.stuck,sc+=x.scrape,wm+=x.worm;
 printf("%-12s mean %.1f sd %.1f  [min %d p10 %d p50 %d p90 %d max %d] sets %.2f hungry %.1f dug %.0f stuck %d scrape %.2f wormsUsed %.1f\n",nm,m,sd,q[0],q[n/10],q[n/2],q[n*9/10],q[n-1],full/n,hun/n,dug/n,stuck,sc/(double)n,wm/(double)n);
 printf("     ");for(int k=0;k<7;k++)printf("%s %.1fx%.1f  ",NM[k],cnt[k]/n,fed[k]?by[k]/fed[k]:0);puts("");}
vector<St> batch(const Pol&p,int n,uint64_t off,vector<Stat>&st){vector<St>v(n);st.assign(n,{});par(n,[&](int i){Rng g{off*31+i+99};g();v[i]=play(p,dice(off+i),g,&st[i]);});return v;}
Pol tune(Pol p,int iters,int n){Rng g{4242};double best=meanOf(p,n,1);for(int it=0;it<iters;it++){Pol q=p;for(int i=0;i<12;i++)if(g.u()<0.35)q.w[i]+=(g.u()-.5)*(0.3+fabs(q.w[i]));uint64_t off=1+(it/10)*5000;if(it%10==0)best=meanOf(p,n,off);double v=meanOf(q,n,off);if(v>best){best=v;p=q;}}return p;}
#include "maps.h"
int main(int c,char**v){string mode=v[1];int mapi=atoi(v[2]);
 for(int i=3;i<c;i++){string a=v[i];auto e=a.find('=');if(e==string::npos)continue;string k=a.substr(0,e);int x=atoi(a.c_str()+e+1);
  if(k=="no")R.no=x;if(k=="cap")R.cap=x;if(k=="full")R.fullhouse=x;if(k=="mouse")R.mouse=x;if(k=="toad")R.toad=x;if(k=="hedge")R.hedge=x;if(k=="rabbit")R.rabbit=x;if(k=="foodpts")R.foodpts=x;if(k=="sw")R.startworm=x;if(k=="hungry")R.hungry=x;if(k=="frost")R.frost=x;if(k=="boff")R.badgerOff=x;if(k=="moff")R.moleOff=x;if(k=="rl")R.rabbitL=x;}
 build(MAPS[mapi]);
 Pol base{{0.6,0.3,1,1.5,0.05,0.2,0.1,0.2,0.2,0.1,0,1}};
 Pol h=tune(base,mode=="abl"?70:120,300);printf("w:");for(int i=0;i<12;i++)printf(" %.2f",h.w[i]);puts("");
 if(mode=="dump"){for(uint64_t sd=100;sd<20000;sd++){Rng g{sd};g();auto d=dice(sd);St s=init();vector<Mv>buf,log;bool ok=true;for(int t=0;t<T;t++){Mv m;if(!choose(s,t,d[2*t],d[2*t+1],h,g,buf,m)){ok=false;break;}log.push_back(m);doMove(s,m);}
  auto o=score(s);if(!ok||o.sets!=1||o.hungry>1||o.total<58||o.total>68||o.cnt[2]<2||o.cnt[4]<3||o.cnt[5]<2||o.cnt[3]<1)continue;int sc=0,wm=0,db=0;for(int t=0;t<T;t++)sc+=log[t].how==2,wm+=log[t].cost,db+=d[2*t]==d[2*t+1];if(sc>2||wm<1||db<1)continue;
  printf("{\"seed\":%d,\"total\":%d,\"worms\":%d,\"moves\":[",(int)sd,o.total,o.worms);for(int t=0;t<T;t++){auto&m=log[t];printf("%s[%d,%d,%d,%d,%d,[",t?",":"",d[2*t],d[2*t+1],m.k,m.kind,m.cost);bool f=true;for(int i=0;i<N;i++)if(P[m.k][m.pi].m>>i&1){printf("%s%d",f?"":",",i);f=false;}printf("]]");}puts("]}");}return 0;}
 Pol rn=base;rn.rnd=true;Pol gr=base;gr.greedy=true;vector<Stat>st;
 int n=mode=="abl"?300:1000;uint64_t off=900000;
 auto a=batch(rn,n,off,st);report("random",a,st);auto b=batch(gr,n,off,st);report("greedy",b,st);auto d=batch(h,n,off,st);report("planner",d,st);
 if(mode!="quick"){int m=mode=="full"?200:mode=="abl"?32:40;vector<St>e(m);st.assign(m,{});vector<RStat>rs(m);par(m,[&](int i){Rng g{777+(uint64_t)i};g();e[i]=playMC(h,dice(off+i),g,10,24,&st[i],&rs[i]);});report("expert",e,st);
  vector<double>gap;long tn=0,la=0;for(auto&x:rs){tn+=x.turns;la+=x.larderAlt;gap.insert(gap.end(),x.gap.begin(),x.gap.end());}sort(gap.begin(),gap.end());printf("  swap-gap: median %.2f p75 %.2f p90 %.2f | larder-vs-animal within 1.5: %.0f%%\n",gap[gap.size()/2],gap[gap.size()*3/4],gap[gap.size()*9/10],100.0*la/tn);
  int wg=0,wp=0,xg=0,xp=0,cn=0;for(int i=0;i<m;i++){int E=score(e[i]).total;wg+=E>score(b[i]).total;wp+=E>score(d[i]).total;for(int j=0;j<200;j++){xg+=E>score(b[j]).total;xp+=E>score(d[j]).total;cn++;}}
  printf("  expert beats greedy same dice %.0f%%, different dice %.0f%%; beats planner same %.0f%%, diff %.0f%%\n",100.*wg/m,100.*xg/cn,100.*wp/m,100.*xp/cn);}
 int pgw=0;long gr2=0;for(int i=0;i<n;i++){pgw+=score(d[i]).total>score(b[i]).total;gr2+=score(b[i]).total>score(a[i]).total;}printf("  planner beats greedy same dice %.0f%%; greedy beats random %.0f%%\n",100.*pgw/n,100.*gr2/n);
 if(mode=="spec"||mode=="quick")for(int k=0;k<7;k++){Pol best=h;double bm=-1;for(double z:{1.,2.,4.,7.}){Pol q=h;q.bias[k]=z*1.5;double m=meanOf(q,250,50000);if(m>bm&&z>=2)bm=m,best=q;}auto x=batch(best,500,off,st);char s[40];sprintf(s,"+%s",NM[k]);report(s,x,st);}
}
