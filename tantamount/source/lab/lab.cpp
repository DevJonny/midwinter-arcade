// Rule-set laboratory: six games, one generic UCT player, tournament stats.
#include <bits/stdc++.h>
#include <thread>
#include <mutex>
using namespace std;
typedef unsigned long long u64;
struct Rng{u64 s;u64 n(){s^=s<<13;s^=s>>7;s^=s<<17;return s*0x2545F4914F6CDD1DULL;}int r(int k){return (n()>>33)%k;}};
struct Hex{int R,N;vector<array<int,2>>c;vector<array<int,6>>nb;map<pair<int,int>,int>id;
 Hex(int R):R(R){static int D[6][2]={{1,0},{0,1},{-1,1},{-1,0},{0,-1},{1,-1}};
 for(int r=-R+1;r<R;r++)for(int q=-R+1;q<R;q++)if(abs(q+r)<R){id[{q,r}]=c.size();c.push_back({q,r});}
 N=c.size();nb.resize(N);for(int i=0;i<N;i++)for(int d=0;d<6;d++){auto it=id.find({c[i][0]+D[d][0],c[i][1]+D[d][1]});nb[i][d]=it==id.end()?-1:it->second;}}};
static Hex H4(4),H5(5);
typedef vector<int> MV;
// ---------- A Lanterns: sight majority flips
template<int CAS,int LEGAL,int SZ>struct Lantern{static const Hex&H(){return SZ==4?H4:H5;}
 signed char b[61];int t=0,e;bool passed=false,done=false;Lantern(){memset(b,-1,61);e=H().N;}
 static string name(){return string("Lanterns")+(CAS?" cascade":" single")+(LEGAL?" guarded":" free")+(SZ==4?" 37":" 61");}
 int bal(int i,int me)const{int s=0;for(int d=0;d<6;d++){int j=H().nb[i][d];while(j>=0&&b[j]<0)j=H().nb[j][d];if(j>=0)s+=b[j]==me?1:-1;}return s;}
 void moves(MV&m)const{m.clear();for(int i=0;i<H().N;i++)if(b[i]<0&&(!LEGAL||bal(i,t)>=0))m.push_back(i);if(m.empty())m.push_back(99);}
 void play(int m){if(m==99){t^=1;return;}b[m]=t;e--;int q[400],h=0,n=0;q[n++]=m;while(h<n){int x=q[h++];int f[6],k=0;for(int d=0;d<6;d++){int j=H().nb[x][d];while(j>=0&&b[j]<0)j=H().nb[j][d];if(j>=0&&b[j]==(t^1)&&bal(j,t)>0)f[k++]=j;}
   for(int i=0;i<k;i++)if(b[f[i]]!=t){b[f[i]]=t;if(CAS)q[n++]=f[i];}}t^=1;}
 bool over()const{return e==0;}int score()const{int s=0;for(int i=0;i<H().N;i++)if(b[i]>=0)s+=b[i]?-1:1;return s;}
 int win()const{int s=score();return s>0?0:s<0?1:2;}};
// ---------- B Pecking order: all your groups must differ in size; no move = lose
struct Peck{static const Hex&H(){return H5;}signed char b[61];int t=0;Peck(){memset(b,-1,61);}static string name(){return"Pecking Order 61";}
 void sizes(int me,int*g,int*sz)const{memset(g,-1,61*4);int k=0,st[61];for(int i=0;i<61;i++)if(b[i]==me&&g[i]<0){int n=0,c=0;st[n++]=i;g[i]=k;while(n){int x=st[--n];c++;for(int y:H().nb[x])if(y>=0&&b[y]==me&&g[y]<0){g[y]=k;st[n++]=y;}}sz[k++]=c;}sz[k]=0;}
 void gen(MV&m,int me)const{m.clear();int g[61],sz[62];sizes(me,g,sz);int cnt[63]={0};for(int k=0;sz[k];k++)cnt[sz[k]]++;for(int i=0;i<61;i++)if(b[i]<0){int s=1;int u[6],n=0;for(int y:H().nb[i])if(y>=0&&b[y]==me){int k=g[y];bool d=0;for(int a=0;a<n;a++)d|=u[a]==k;if(!d){u[n++]=k;s+=sz[k];}}int c=cnt[s];for(int a=0;a<n;a++)if(sz[u[a]]==s)c--;if(!c)m.push_back(i);}}
 void moves(MV&m)const{gen(m,t);}void play(int m){b[m]=t;t^=1;}bool over()const{MV m;moves(m);return m.empty();}int win()const{return t^1;}int score()const{MV a,c;gen(a,0);gen(c,1);return (int)a.size()-(int)c.size();}};
// ---------- C Shoal: a flock of n flies 1..n steps as a body, captures by landing; unite to win
struct Shoal{static const Hex&H(){return H5;}signed char b[61];int t=0,ply=0;static string name(){return"Shoal 61";}
 Shoal(){memset(b,-1,61);int k=0;for(int i=0;i<61;i++){int q=H().c[i][0],r=H().c[i][1];if(max({abs(q),abs(r),abs(q+r)})==4){}}
  // ring walk, alternating every other cell
  int q=4,r=-4;q=0;r=-4;static int D[6][2]={{1,0},{0,1},{-1,1},{-1,0},{0,-1},{1,-1}};for(int s=0;s<6;s++)for(int j=0;j<4;j++){int i=H().id.at({q,r});if(k%2==0)b[i]=(k/2)%2;k++;q+=D[s][0];r+=D[s][1];}}
 int grp(int me,int*g,int*sz)const{memset(g,-1,61*4);int k=0,st[61];for(int i=0;i<61;i++)if(b[i]==me&&g[i]<0){int n=0,c=0;st[n++]=i;g[i]=k;while(n){int x=st[--n];c++;for(int y:H().nb[x])if(y>=0&&b[y]==me&&g[y]<0){g[y]=k;st[n++]=y;}}sz[k++]=c;}return k;}
 void moves(MV&m)const{m.clear();int g[61],sz[62];int k=grp(t,g,sz);for(int a=0;a<k;a++)for(int d=0;d<6;d++){int cur[61],n=0,f=-1;for(int i=0;i<61;i++)if(g[i]==a){if(f<0)f=i;cur[n++]=i;}for(int s=1;s<=min(sz[a],4);s++){bool ok=1,land=1;for(int i=0;i<n;i++){cur[i]=H().nb[cur[i]][d];if(cur[i]<0){ok=0;break;}if(b[cur[i]]==t&&g[cur[i]]!=a)land=0;}if(!ok)break;if(land)m.push_back(f*100+d*10+s);}}if(m.empty())m.push_back(-1);}
 void play(int m){ply++;if(m>=0){int f=m/100,d=m/10%10,s=m%10;int g[61],sz[62];grp(t,g,sz);int a=g[f],c[61],n=0;for(int i=0;i<61;i++)if(g[i]==a){c[n++]=i;b[i]=-1;}for(int i=0;i<n;i++){int x=c[i];for(int j=0;j<s;j++)x=H().nb[x][d];b[x]=t;}}t^=1;}
 int nG(int me)const{int g[61],sz[62];return grp(me,g,sz);}
 bool over()const{return ply>=200||nG(0)<=1||nG(1)<=1;}int win()const{int l=t^1;if(nG(l)<=1)return l;if(nG(t)<=1)return t;return 2;}int score()const{return nG(1)-nG(0);}};
// ---------- D One Boat: shared boat slides, vacated cell takes your colour; biggest group wins
struct Boat{static const Hex&H(){return H5;}signed char b[61];int t=0,p=30;static string name(){return"One Boat 61";}Boat(){memset(b,-1,61);}
 void moves(MV&m)const{m.clear();for(int d=0;d<6;d++){int j=H().nb[p][d];while(j>=0&&b[j]<0){m.push_back(j);j=H().nb[j][d];}}}
 void play(int m){b[p]=t;p=m;t^=1;}bool over()const{for(int y:H().nb[p])if(y>=0&&b[y]<0)return false;return true;}
 int big(int me)const{bool g[61]={0};int B=0,st[61];for(int i=0;i<61;i++)if(b[i]==me&&!g[i]){int n=0,c=0;st[n++]=i;g[i]=1;while(n){int x=st[--n];c++;for(int y:H().nb[x])if(y>=0&&b[y]==me&&!g[y]){g[y]=1;st[n++]=y;}}B=max(B,c);}return B;}
 int score()const{return big(0)-big(1);}int win()const{int s=score();return s>0?0:s<0?1:2;}};
// ---------- E Loom: 8x8 weave, no three alike in a line; no move = lose
struct Loom{static const int S=8;signed char b[64];int t=0;static string name(){return"Loom 8x8";}Loom(){memset(b,-1,64);}
 int at(int x,int y)const{return x<0||y<0||x>=S||y>=S?-1:b[y*S+x];}
 bool ok(int i,int me)const{if(b[i]>=0)return 0;int x=i%S,y=i/S;for(int d=0;d<2;d++){int dx=d==0,dy=d==1,a=1;for(int s=-1;s<=1;s+=2)for(int k=1;k<3&&at(x+s*k*dx,y+s*k*dy)==me;k++)a++;if(a>=3)return 0;}return 1;}
 void moves(MV&m)const{m.clear();for(int i=0;i<S*S;i++)if(ok(i,t))m.push_back(i);}void play(int m){b[m]=t;t^=1;}bool over()const{for(int i=0;i<S*S;i++)if(ok(i,t))return 0;return 1;}int win()const{return t^1;}
 int score()const{int s=0;for(int i=0;i<S*S;i++)s+=ok(i,0)-ok(i,1);return s;}};
// ---------- F Hedgerow: three hedges each, slide a head any distance filling cells; no move = lose
struct Hedge{static const Hex&H(){return H5;}signed char b[61];int h[2][3];int t=0;static string name(){return"Hedgerow 61";}
 Hedge(){memset(b,-1,61);int c[6][2]={{4,0},{0,4},{-4,4},{-4,0},{0,-4},{4,-4}};for(int i=0;i<6;i++){int x=H().id.at({c[i][0],c[i][1]});h[i&1][i/2]=x;b[x]=i&1;}}
 void gen(MV&m,int me)const{m.clear();for(int k=0;k<3;k++)for(int d=0;d<6;d++){int j=H().nb[h[me][k]][d];int s=1;while(j>=0&&b[j]<0){m.push_back(k*100+d*10+s);s++;j=H().nb[j][d];}}}
 void moves(MV&m)const{gen(m,t);}void play(int m){int k=m/100,d=m/10%10,s=m%10,x=h[t][k];while(s--){x=H().nb[x][d];b[x]=t;}h[t][k]=x;t^=1;}
 bool over()const{MV m;moves(m);return m.empty();}int win()const{return t^1;}int score()const{MV a,c;gen(a,0);gen(c,1);return (int)a.size()-(int)c.size();}};
// ---------- players
static int TH=1;
template<class G>int randomMv(const G&g,Rng&r){MV m;g.moves(m);return m[r.r(m.size())];}
template<class G>int greedyMv(const G&g,Rng&r){MV m;g.moves(m);int B=-1e9;vector<int>b;for(int x:m){G h=g;h.play(x);int s=h.score()*(g.t?-1:1);if(h.over()&&h.win()==g.t)s+=100000;if(s>B){B=s;b.clear();}if(s==B)b.push_back(x);}return b[r.r(b.size())];}
struct Nd{int mv,n;float w;int ch,nc;};
template<class G>int uct(const G&g,int its,Rng&r,float C=0.7){MV m;g.moves(m);if(m.size()==1)return m[0];vector<Nd>T;T.reserve(its*30);T.push_back({0,0,0,-1,0});vector<int>path;
 for(int it=0;it<its;it++){G s=g;path.assign(1,0);int x=0;while(true){if(s.over())break;if(T[x].ch<0){if(T[x].n==0&&x)break;s.moves(m);T[x].ch=T.size();T[x].nc=m.size();for(int i=m.size()-1;i>0;i--)swap(m[i],m[r.r(i+1)]);for(int y:m)T.push_back({y,0,0,-1,0});}
   int bi=-1;float bv=-1;float L=log(T[x].n+1.f);for(int c=T[x].ch,e=c+T[x].nc;c<e;c++){float v=T[c].n?T[c].w/T[c].n+C*sqrtf(L/T[c].n):1e6;if(v>bv){bv=v;bi=c;}}
   s.play(T[bi].mv);x=bi;path.push_back(x);if(T[x].n==0)break;}
  while(!s.over()){s.moves(m);s.play(m[r.r(m.size())]);}
  int w=s.win();
  // node value is from the view of the player who moved into it
  G q=g;int mover=g.t;for(size_t i=0;i<path.size();i++){auto&N=T[path[i]];N.n++;if(i){N.w+=w==2?.5f:(w==mover?1.f:0.f);mover^=1;}}}
 int b=-1,bn=-1;for(int c=T[0].ch,e=c+T[0].nc;c<e;c++)if(T[c].n>bn){bn=T[c].n;b=T[c].mv;}return b;}
template<class G>int mv(const G&g,int lvl,Rng&r){return lvl==0?randomMv(g,r):lvl==-1?greedyMv(g,r):uct(g,lvl,r);}
struct St{double w1=0,first=0,draw=0,len=0,br=0,turn=0;int n=0;};
template<class G>St match(int A,int B,int n,int seed){St S;mutex mu;atomic<int>nx{0};vector<thread>th;for(int k=0;k<TH;k++)th.emplace_back([&]{int i;while((i=nx++)<n){Rng r{(u64)seed*7919+i*104729+12345};for(int z=0;z<9;z++)r.n();G g;int a=i&1;int len=0;double br=0;MV m;int lead=2,ch=0;while(!g.over()){g.moves(m);br+=m.size();int L=g.t==a?A:B;g.play(mv(g,L,r));len++;int s=g.score();int l=s>0?0:s<0?1:2;if(l!=2&&lead!=2&&l!=lead)ch++;if(l!=2)lead=l;}int w=g.win();lock_guard<mutex>l(mu);S.n++;S.len+=len;S.br+=br/max(1,len);S.turn+=ch;if(w==2){S.draw++;S.w1+=.5;S.first+=.5;}else{S.w1+=w==a;S.first+=w==0;}}});for(auto&t:th)t.join();S.w1/=n;S.first/=n;S.draw/=n;S.len/=n;S.br/=n;S.turn/=n;return S;}
template<class G>void test(double sc=1){int n=60*sc;auto e=match<G>(500,500,n,1);auto g=match<G>(300,-1,n,2);auto gr=match<G>(-1,0,200,3);auto l1=match<G>(200,50,n,4),l2=match<G>(800,200,n,5);
 printf("%-30s first %.2f draw %.2f len %5.1f br %4.1f leadch %4.1f | s300>greedy %.2f greedy>rnd %.2f | 200>50 %.2f 800>200 %.2f\n",G::name().c_str(),e.first,e.draw,e.len,e.br,e.turn,g.w1,gr.w1,l1.w1,l2.w1);fflush(stdout);}
#ifndef NOMAIN
int main(int c,char**v){switch(atoi(v[1])){case 0:test<Peck>();break;case 1:test<Shoal>(.5);break;case 2:test<Boat>(2);break;case 3:test<Loom>();break;case 4:test<Hedge>();break;case 5:test<Lantern<1,0,5>>();break;}}
#endif
