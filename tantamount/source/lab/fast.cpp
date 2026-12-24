// fast union-find engine for the matching-sizes game + UCT, variants at runtime
#include <bits/stdc++.h>
#include <thread>
#include <atomic>
#include <mutex>
using namespace std;typedef unsigned long long u64;typedef unsigned char u8;
struct Rng{u64 s;u64 n(){s^=s<<13;s^=s>>7;s^=s<<17;return s*0x2545F4914F6CDD1DULL;}int r(int k){return ((n()>>32)*k)>>32;}};
int N,R0,MINS=2,CHAIN=1,GOAL=0;vector<array<int,2>>C;vector<vector<int>>NB;
void mk(int R){R0=R;C.clear();NB.clear();map<pair<int,int>,int>id;static int D[6][2]={{1,0},{0,1},{-1,1},{-1,0},{0,-1},{1,-1}};for(int r=-R+1;r<R;r++)for(int q=-R+1;q<R;q++)if(abs(q+r)<R){id[{q,r}]=C.size();C.push_back({q,r});}N=C.size();NB.resize(N);for(int i=0;i<N;i++)for(auto&d:D){auto it=id.find({C[i][0]+d[0],C[i][1]+d[1]});if(it!=id.end())NB[i].push_back(it->second);}}
struct B{signed char b[91];u8 p[91],sz[91],nx[91];int t,e;int st[2];
 void init(){memset(b,-1,91);t=0;e=N;st[0]=st[1]=0;}
 int f(int x){while(p[x]!=x)x=p[x]=p[p[x]];return x;}
 int un(int a,int c){a=f(a);c=f(c);if(a==c)return a;if(sz[a]<sz[c])swap(a,c);p[c]=a;sz[a]+=sz[c];swap(nx[a],nx[c]);return a;}
 int play(int m){int me=t,r=m,caught=0;b[m]=me;p[m]=m;sz[m]=1;nx[m]=m;st[me]++;e--;for(int y:NB[m])if(b[y]==me)r=un(r,y);
  while(sz[r]>=MINS){int n=sz[r],k=0,fl[91];int x=r;do{for(int y:NB[x])if(b[y]==(me^1)){int g=f(y);if(sz[g]==n){bool d=0;for(int i=0;i<k;i++)d|=fl[i]==g;if(!d)fl[k++]=g;}}x=nx[x];}while(x!=r);if(!k)break;
   for(int i=0;i<k;i++){int z=fl[i];do{b[z]=me;z=nx[z];}while(z!=fl[i]);st[me]+=n;st[me^1]-=n;caught+=n;}
   for(int i=0;i<k;i++){int z0=fl[i];int cells[91],c=0,z=z0;do{cells[c++]=z;z=nx[z];}while(z!=z0);for(int j=0;j<c;j++)for(int y:NB[cells[j]])if(b[y]==me)r=un(cells[j],y);}
   r=f(m);if(!CHAIN)break;}
  t^=1;return caught;}
 int score(){if(!GOAL)return st[0]-st[1];int M[2]={0,0};for(int i=0;i<N;i++)if(b[i]>=0){int g=f(i);M[b[i]]=max<int>(M[b[i]],sz[g]);}return M[0]-M[1];}
};
struct Nd{int mv;int n;float w;int ch,nc;};
struct UCT{vector<Nd>T;float K=0.0f; // K weights score margin
 double rootv;
 int go(const B&g,int its,Rng&r,float c0=0.5f){T.clear();T.reserve(its*20+200);T.push_back({0,0,0,-1,0});int path[100];
  for(int it=0;it<its;it++){B s=g;int d=0,x=0;path[d++]=0;u8 em[91];
   while(s.e){if(T[x].ch<0){if(T[x].n==0&&x)break;int k=0;for(int i=0;i<N;i++)if(s.b[i]<0)em[k++]=i;for(int i=k-1;i>0;i--)swap(em[i],em[r.r(i+1)]);T[x].ch=T.size();T[x].nc=k;for(int i=0;i<k;i++)T.push_back({em[i],0,0,-1,0});}
    int bi=0;float bv=-1,L=log(T[x].n+1.f);for(int c=T[x].ch,e=c+T[x].nc;c<e;c++){float v=T[c].n?T[c].w/T[c].n+c0*sqrtf(L/T[c].n):1e6;if(v>bv){bv=v;bi=c;}}s.play(T[bi].mv);x=bi;path[d++]=x;if(!T[x].n)break;}
   int k=0;for(int i=0;i<N;i++)if(s.b[i]<0)em[k++]=i;while(k){int j=r.r(k);s.play(em[j]);em[j]=em[--k];}
   int sc=s.score();float v0=sc>0?1:sc<0?0:.5f;int mv=g.t;for(int i=0;i<d;i++){auto&n=T[path[i]];n.n++;if(i){n.w+=mv==0?v0:1-v0;mv^=1;}}}
  int b=0,bn=-1;for(int c=T[0].ch,e=c+T[0].nc;c<e;c++)if(T[c].n>bn){bn=T[c].n;b=c;}rootv=T[b].w/max(1,T[b].n);return T[b].mv;}};
int gmove(const B&g,Rng&r){int bs=-999,b=0,c=0;for(int i=0;i<N;i++)if(g.b[i]<0){B h=g;h.play(i);int s=h.score()*(g.t?-1:1);if(s>bs){bs=s;c=0;}if(s==bs&&r.r(++c)==0)b=i;}return b;}
struct S{double w=0,f=0,d=0,lc=0,cap=0,big=0,mar=0,cg=0;int n=0;};
S duel(int a,int b,int n,int seed,int TH=4){S o;mutex mu;atomic<int>nx{0};vector<thread>th;for(int k=0;k<TH;k++)th.emplace_back([&]{UCT u;int i;while((i=nx++)<n){Rng r{(u64)seed*7919+i*104729+12345};for(int z=0;z<9;z++)r.n();B g;g.init();int A=i&1,ld=2,ch=0,cap=0,big=0,nc=0;while(g.e){int L=g.t==A?a:b;int m=L==-1?gmove(g,r):u.go(g,L,r);int c=g.play(m);if(c){nc++;cap+=c;big=max(big,c);}int s=g.score(),l=s>0?0:s<0?1:2;if(l!=2){if(ld!=2&&ld!=l)ch++;ld=l;}}int s=g.score();lock_guard<mutex>q(mu);o.n++;o.lc+=ch;o.cap+=nc;o.big+=big;o.mar+=abs(s);if(!s){o.d++;o.w+=.5;o.f+=.5;}else{o.w+=(s>0?0:1)==A;o.f+=s>0;}}});for(auto&t:th)t.join();for(double*x:{&o.w,&o.f,&o.d,&o.lc,&o.cap,&o.big,&o.mar})*x/=n;return o;}
#ifndef LIB
int main(int ac,char**v){mk(atoi(v[1]));MINS=atoi(v[2]);CHAIN=atoi(v[3]);GOAL=atoi(v[4]);int n=50;auto e=duel(500,500,n*2,1,1);auto g=duel(200,-1,n,2,1);auto a=duel(200,50,n,3,1),b=duel(800,200,n/2,4,1);
 printf("R%s min%s chain%s goal%s: first %.2f draw %.2f leadch %.1f captures %.1f biggest %.1f margin %.1f | >greedy %.2f | %.2f %.2f\n",v[1],v[2],v[3],v[4],e.f,e.d,e.lc,e.cap,e.big,e.mar,g.w,a.w,b.w);}
#endif
