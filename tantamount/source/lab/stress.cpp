#define LIB
#include "fast.cpp"
int mirror(const B&g,int last,Rng&r){if(last<0)return N/2;int m=N-1-last;if(g.b[m]<0)return m;if(g.b[N/2]<0)return N/2;return gmove(g,r);}
int main(int c,char**v){mk(getenv("RR")?atoi(getenv("RR")):5);MINS=1;string t=v[1];if(t=="mir"){int w=0,n=40;for(int i=0;i<n;i++){Rng r{(u64)i*77773+5};for(int k=0;k<9;k++)r.n();UCT u;B g;g.init();int A=i&1,l=-1;while(g.e){int m=g.t==A?mirror(g,l,r):u.go(g,1000,r);g.play(m);l=m;}w+=(g.score()>0?0:1)==A;}printf("mirror bot vs mc1000: %.2f\n",w/(double)n);return 0;}
 int a=atoi(v[1]),b=atoi(v[2]),n=atoi(v[3]);auto e=duel(a,b,n,9+a,1);printf("%d vs %d: win %.2f first %.2f leadch %.1f caps %.1f margin %.1f n=%d\n",a,b,e.w,e.f,e.lc,e.cap,e.mar,n);}
