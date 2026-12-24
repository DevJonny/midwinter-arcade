#define NOMAIN
#include "lab.cpp"
// grow a group to exactly the size of a touching enemy group and it turns to your colour; chains.
// MINS: smallest size that can be caught. FLIP 1 turns colour, 0 removes. GOAL 0 stones, 1 largest group
template<int SZ,int MINS,int CHAIN,int GOAL>struct Catch{static const Hex&H(){return SZ==4?H4:H5;}
 signed char b[61];int t=0,e;Catch(){memset(b,-1,61);e=H().N;}
 static string name(){return "Catch "+to_string(H().N)+" min"+to_string(MINS)+(CHAIN?" chain":" once")+(GOAL?" biggest":" stones");}
 int flood(int s,int*out)const{int c=b[s],n=0;u64 v=1ull<<s;out[n++]=s;for(int h=0;h<n;h++)for(int y:H().nb[out[h]])if(y>=0&&b[y]==c&&!(v>>y&1)){v|=1ull<<y;out[n++]=y;}return n;}
 void moves(MV&m)const{m.clear();for(int i=0;i<H().N;i++)if(b[i]<0)m.push_back(i);}
 void play(int m){b[m]=t;e--;int g[61],o[61];while(1){int n=flood(m,g);if(n<MINS)break;u64 seen=0;bool any=0;int fl[61],k=0;for(int i=0;i<n;i++)for(int y:H().nb[g[i]])if(y>=0&&b[y]==(t^1)&&!(seen>>y&1)){int c=flood(y,o);for(int j=0;j<c;j++)seen|=1ull<<o[j];if(c==n){any=1;for(int j=0;j<c;j++)fl[k++]=o[j];}}for(int j=0;j<k;j++)b[fl[j]]=t;if(!any||!CHAIN)break;}t^=1;}
 bool over()const{return e==0;}
 int stones()const{int s=0;for(int i=0;i<H().N;i++)if(b[i]>=0)s+=b[i]?-1:1;return s;}
 int score()const{if(!GOAL)return stones();u64 v=0;int o[61],B[2]={0,0};for(int i=0;i<H().N;i++)if(b[i]>=0&&!(v>>i&1)){int c=flood(i,o);for(int j=0;j<c;j++)v|=1ull<<o[j];B[b[i]]=max(B[b[i]],c);}return B[0]-B[1];}
 int win()const{int s=score();return s>0?0:s<0?1:2;}};
template<class G>int ab(const G&g,int d,int a,int be,Rng&r){if(g.over()||d==0){int s=g.score()*(g.t?-1:1);if(g.over())s*=1000;return s*4+r.r(4);}MV m;g.moves(m);for(int i=m.size()-1;i>0;i--)swap(m[i],m[r.r(i+1)]);
 int B=-1e9;for(int x:m){G h=g;h.play(x);int s=-ab(h,d-1,-be,-a,r);B=max(B,s);a=max(a,s);if(a>=be)break;}return B;}
template<class G>int abMv(const G&g,int d,Rng&r){MV m;g.moves(m);for(int i=m.size()-1;i>0;i--)swap(m[i],m[r.r(i+1)]);int a=-1e9,b=m[0];for(int x:m){G h=g;h.play(x);int s=-ab(h,d-1,-(int)1e9,-a,r);if(s>a){a=s;b=x;}}return b;}
template<class G,class A,class B>St duel(A pa,B pb,int n,int seed){St S;for(int i=0;i<n;i++){Rng r{(u64)seed*7919+i*104729+12345};for(int z=0;z<9;z++)r.n();G g;int a=i&1,lead=2,ch=0;while(!g.over()){int m=g.t==a?pa(g,r):pb(g,r);g.play(m);int s=g.score(),l=s>0?0:s<0?1:2;if(l!=2){if(lead!=2&&l!=lead)ch++;lead=l;}S.len++;}int w=g.win();S.turn+=ch;if(w==2){S.draw++;S.w1+=.5;S.first+=.5;}else{S.w1+=w==a;S.first+=w==0;}}S.w1/=n;S.first/=n;S.draw/=n;S.turn/=n;S.len/=n;return S;}
template<class G>void t2(){auto D=[](int d){return [d](const G&g,Rng&r){return abMv(g,d,r);};};auto U=[](int k){return [k](const G&g,Rng&r){return uct(g,k,r);};};auto R=[](const G&g,Rng&r){return randomMv(g,r);};
 auto e=duel<G>(U(300),U(300),60,1);auto a=duel<G>(D(1),R,100,2),b=duel<G>(D(2),D(1),80,3),c=duel<G>(D(3),D(2),40,4);auto m1=duel<G>(U(200),U(50),40,5),m2=duel<G>(U(800),U(200),30,6);auto x=duel<G>(U(800),D(2),30,7);auto dd=duel<G>(D(2),D(2),100,8);
 printf("%-30s mc first %.2f draw %.2f leadch %.1f | d2 first %.2f | d1>rnd %.2f d2>d1 %.2f d3>d2 %.2f | 200>50 %.2f 800>200 %.2f | mc800>d2 %.2f\n",G::name().c_str(),e.first,e.draw,e.turn,dd.first,a.w1,b.w1,c.w1,m1.w1,m2.w1,x.w1);fflush(stdout);}
int main(int c,char**v){switch(atoi(v[1])){case 0:t2<Catch<4,2,1,0>>();break;case 1:t2<Catch<5,2,1,0>>();break;case 2:t2<Catch<5,1,1,0>>();break;case 3:t2<Catch<5,2,0,0>>();break;case 4:t2<Catch<5,2,1,1>>();break;case 5:t2<Lantern<1,0,5>>();break;case 6:t2<Hedge>();break;case 7:t2<Peck>();break;}}
