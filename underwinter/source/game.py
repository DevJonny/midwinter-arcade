import json,re
W,H=12,9
src=open('maps.h').read()
rows=re.findall(r'"([^"]{12})"',src); MAPS=[rows[:9],rows[9:18]]
KIND=["badger","mole","toad","rabbit","mouse","hedgehog","larder"]
DEPTH=[1,1,2,2,3,3,4,4,5]
def cells(l):return {(i%W,i//W) for i in l}
def nbr(c):
    return {(x+a,y+b) for x,y in c for a,b in((1,0),(-1,0),(0,1),(0,-1))}-c
def load(seed):
    for l in open('ex.json'):
        j=json.loads(l)
        if j['seed']==seed:return j
def score(rooms,m):
    """rooms: list of (kind,cells). independent re-statement of the printed rules"""
    out=[]
    for i,(k,c) in enumerate(rooms):
        n=nbr(c); t=[rooms[j][0] for j in range(len(rooms)) if j!=i and n&rooms[j][1]]
        food=sum(m[y][x]=='f' for x,y in c)
        fed=k==6 or food>0 or 6 in t
        w=sum(0<=x<W and 0<=y<H and m[y][x]=='~' for x,y in n)
        p={0:len(c),1:max(DEPTH[y] for x,y in c),2:2*w,3:len(set(t)),4:2*t.count(4),5:max(0,5-2*sum(q!=6 for q in t)),6:2*food}[k]
        out.append(dict(kind=k,pts=p if fed else 0,raw=p,fed=fed,touch=t,food=food,water=w))
    sets=min(sum(o['kind']==k and o['fed'] for o in out) for k in range(6))
    return out,sets
def legal(j,m):
    dug={(x,y) for y in range(H) for x in range(W) if m[y][x]=='@'};cnt=[0]*7;worms=1
    for t,(a,b,sh,k,cost,cl) in enumerate(j['moves']):
        c=cells(cl);assert not c&dug and all(m[y][x] not in '#~@' for x,y in c) and nbr(c)&dug,t
        assert min(y for x,y in c)>=(4 if t>=12 else 2 if t>=6 else 0)
        cnt[k]+=1;assert k==6 or cnt[k]<=4
        worms-=cost;assert worms>=0;worms+=sum(m[y][x]=='*' for x,y in c);dug|=c
        if not cost and sh:assert (k==6 and (sh in(a,b) or a==b)) or (a!=b and {sh,k+1}=={a,b}) or (a==b and a in(sh,k+1)),(t,a,b,sh,k)
    return worms
if __name__=='__main__':
    for l in open('ex.json'):
        j=json.loads(l);w=legal(j,MAPS[0]);o,s=score([(m[3],cells(m[5])) for m in j['moves']],MAPS[0])
        T=sum(x['pts'] for x in o)+5*s+w;assert T==j['total'],(T,j)
    print('independent scorer agrees on all example games')
    j=load(14105);o,s=score([(m[3],cells(m[5])) for m in j['moves']],MAPS[0])
    g=[list(r) for r in MAPS[0]]
    for t,m in enumerate(j['moves']):
        for x,y in cells(m[5]):g[y][x]=chr(65+t)
        print(chr(65+t),m[:5],KIND[m[3]],o[t]['pts'],o[t]['fed'],[KIND[q][:3] for q in o[t]['touch']],'food',o[t]['food'],'w',o[t]['water'])
    print('\n'.join(''.join(r)+'   '+a for r,a in zip(g,MAPS[0])),s,legal(j,MAPS[0]))
