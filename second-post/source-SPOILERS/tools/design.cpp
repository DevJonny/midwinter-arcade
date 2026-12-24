// Searches for two-layer puzzle rooms. Layer 0 = dark (now), 1 = lantern (then).
// usage: design <template> <seed> <seconds>
// template chars: '?' free to choose, '.' always ground, '#' always solid, '~' always water,
// 'S' start, 'G' goal (must stand here in lantern), 'B' block may start here (always ground)
#include <bits/stdc++.h>
using namespace std; typedef unsigned char u8;
int W=10,H=8,N=80; string T; int nb; bool haveWater;
struct Rm{ array<u8,80> t[2]; int b[2]; };
struct St{ u8 p,m,l[2],d[2]; };
int dx[4]={1,-1,0,0},dy[4]={0,0,1,-1};
struct Res{int cost,push,tog,steps,states,pushL,pushD;string path;};
unordered_map<uint64_t,int> seen;
bool solve(const Rm&r,int s,int g,Res&R,bool wantPath=false,bool noTogglePush=false){
  // weighted: dijkstra-ish using buckets; cost step1, push 3, toggle 6
  struct Nd{St s;int par;char a;int c;u8 pu,to,pl,pd;}; static vector<Nd> v; v.clear(); seen.clear();
  vector<vector<int>> bk(4000);
  auto key=[&](const St&s){return (uint64_t)s.p|(uint64_t)s.m<<7|(uint64_t)s.l[0]<<8|(uint64_t)s.l[1]<<16|(uint64_t)s.d[0]<<24|(uint64_t)s.d[1]<<32;};
  auto sunkAt=[&](const St&s,int m,int c){for(int i=0;i<nb;i++) if((m?s.l:s.d)[i]==c) return i; return -1;};
  auto walk=[&](const St&s,int m,int c){int b=sunkAt(s,m,c); if(r.t[m][c]==2) return b>=0; return r.t[m][c]==0&&b<0;};
  St a{}; a.p=s;a.m=0; for(int i=0;i<2;i++){a.l[i]=a.d[i]=i<nb?r.b[i]:255;}
  v.push_back({a,-1,0,0,0,0,0,0}); bk[0].push_back(0); set<uint64_t> dummy; 
  unordered_set<uint64_t> done;
  for(int c=0;c<3990;c++) for(size_t q=0;q<bk[c].size();q++){ int id=bk[c][q]; Nd n=v[id]; uint64_t k=key(n.s); if(!done.insert(k).second) continue;
    if(done.size()>60000) return false;
    if(n.s.p==g&&n.s.m==1){R.cost=c;R.push=n.pu;R.tog=n.to;R.pushL=n.pl;R.pushD=n.pd;R.states=done.size();R.path="";int x=id;while(v[x].par>=0){R.path+=v[x].a;x=v[x].par;}reverse(R.path.begin(),R.path.end());R.steps=R.path.size();return true;}
    auto add=[&](St s2,char ac,int w,int pu,int to,int pl,int pd){uint64_t kk=key(s2); if(done.count(kk))return; auto it=seen.find(kk); if(it!=seen.end()&&it->second<=c+w)return; seen[kk]=c+w; v.push_back({s2,id,ac,c+w,(u8)(n.pu+pu),(u8)(n.to+to),(u8)(n.pl+pl),(u8)(n.pd+pd)}); bk[c+w].push_back(v.size()-1);};
    if(walk(n.s,!n.s.m,n.s.p)){St s2=n.s;s2.m^=1;add(s2,'B',6,0,1,0,0);}
    int x=n.s.p%W,y=n.s.p/W,m=n.s.m;
    for(int d=0;d<4;d++){int X=x+dx[d],Y=y+dy[d]; if(X<0||Y<0||X>=W||Y>=H)continue;int c2=Y*W+X;
      if(walk(n.s,m,c2)){St s2=n.s;s2.p=c2;add(s2,"RLDU"[d],1,0,0,0,0);continue;}
      int b=sunkAt(n.s,m,c2); if(b<0||r.t[m][c2]!=0)continue; int X2=X+dx[d],Y2=Y+dy[d]; if(X2<1||Y2<1||X2>=W-1||Y2>=H-1)continue;int c3=Y2*W+X2;
      if(r.t[m][c3]==1||sunkAt(n.s,m,c3)>=0)continue; St s2=n.s; 
      if(m){s2.l[b]=c3; int j=1-b; if(nb>1&&s2.d[j]==c3)s2.d[j]=s2.l[j]; s2.d[b]=c3;} else s2.d[b]=c3;
      add(s2,"rldu"[d],3,1,0,m,!m);
    }}
  return false;}
int main(int c,char**a){ ifstream f(a[1]);string l;while(getline(f,l))if(l.size()>=10)T+=l.substr(0,10); mt19937 g(atoi(a[2])); double secs=atof(a[3]); nb=count(T.begin(),T.end(),'B');
  double dens=c>4?atof(a[4]):.38; double wat=c>5?atof(a[5]):0; int TT=atoi(a[6]),PP=atoi(a[7]); double WP=atof(a[8]);
  int s=T.find('S'),go=T.find('G'); auto rnd=[&]{return (g()%100000)/1e5;};
  auto t0=chrono::steady_clock::now(); double bestAll=-1; Rm bestR; Res bestS;
  while(chrono::duration<double>(chrono::steady_clock::now()-t0).count()<secs){
    Rm r; int bi=0; for(int i=0;i<80;i++){char ch=T[i]; for(int m=0;m<2;m++) r.t[m][i]=ch=='#'?1:ch=='~'?2:ch=='?'?(rnd()<dens):0; if(ch=='?'&&rnd()<wat)r.t[0][i]=r.t[1][i]=2; if(ch=='B')r.b[bi++]=i;}
    auto score=[&](Rm&r,Res&R)->double{ if(!solve(r,s,go,R))return -1; int walls=0,iso=0;for(int m=0;m<2;m++)for(int i=0;i<80;i++)walls+=r.t[m][i]==1&&T[i]=='?'; 
      double sc=100-abs(R.tog-TT)*6-abs(R.push-PP)*3+min(R.steps,TT*7)*.4+(nb?min(R.pushL,3)*5+min(R.pushD,3)*5:0)-walls*WP; return max(sc,0.);};
    Res R; double cur=score(r,R); int stale=0; 
    while(stale<900&&chrono::duration<double>(chrono::steady_clock::now()-t0).count()<secs){ Rm q=r; int k=1+g()%3; while(k--){int i;do i=g()%80;while(T[i]!='?'); int m=g()%2; double z=rnd(); if(z<wat){q.t[0][i]=q.t[1][i]=2;} else {if(q.t[0][i]==2)q.t[0][i]=q.t[1][i]=0; q.t[m][i]=!q.t[m][i];}}
      Res R2; double sc=score(q,R2); if(sc>=cur){ if(sc>cur)stale=0; else stale++; r=q;cur=sc;R=R2;} else stale++; 
      if(cur>bestAll&&cur>=0){bestAll=cur;bestR=r;bestS=R;} } }
  Res R=bestS; printf("score %.1f steps %d push %d (then %d, now %d) toggles %d states %d\n%s\n",bestAll,R.steps,R.push,R.pushL,R.pushD,R.tog,R.states,R.path.c_str());
  for(int y=0;y<8;y++){for(int m=0;m<2;m++){for(int x=0;x<10;x++){int i=y*10+x;char ch=".#~"[bestR.t[m][i]];if(T[i]=='S'||T[i]=='G'||T[i]=='B')ch=T[i];putchar(ch);}printf(m?"\n":"   ");}}
}
