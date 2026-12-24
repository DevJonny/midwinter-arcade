"""The rules in Python: checks every room can be finished, and gives the shortest way to do it."""
import sys; sys.path.insert(0,'tools')
import heapq, rooms
from rooms import R,NPC,grid,coll
DIR={'U':-10,'D':10,'L':-1,'R':1}
class Room:
    def __init__(s,name,flags):
        s.name=name; f=set(flags)|{'ALWAYS'}; s.c={l:coll(grid(name,l,f)) for l in 'LD'}
        for n,(x,y),l,a,b in NPC.get(name,[]):
            if a in f and b not in f: s.c[l][y*10+x]=1
        s.blocks=tuple(y*10+x for x,y in R[name].get('blocks',[])) if not({'MILL':'IVO','SMITHY':'GARRICK'}.get(name) in f) else ()
    def walk(s,st,m,c):
        bl=st[2] if m else st[3]; t=s.c['L' if m else 'D'][c]
        return c in bl if t==2 else t==0 and c not in bl
    def moves(s,st):
        p,m,L,D=st
        if s.walk(st,1-m,p): yield 'B',(p,1-m,L,D),6
        for k,d in DIR.items():
            if (k=='L' and p%10==0) or (k=='R' and p%10==9) or not 0<=p+d<80: continue
            q=p+d
            if s.walk(st,m,q): yield k,(q,m,L,D),1; continue
            bl=L if m else D; T=s.c['L' if m else 'D']
            if q in bl and T[q]==0:
                r=q+d
                if not(1<=r%10<=8 and 1<=r//10<=6) or T[r]==1 or r in bl: continue
                i=bl.index(q); nl,nd=list(L),list(D)
                if m:
                    nl[i]=r
                    for j in range(len(nd)):
                        if j!=i and nd[j]==r: nd[j]=nl[j]
                nd[i]=r
                yield k,(p,m,tuple(nl),tuple(nd)),3    # the push itself; then you step in
    def solve(s,start,mode,goal,L=None,D=None):
        """goal(p,m)->bool. returns (keys,state). A push is one press: stone moves and you follow."""
        a=(start,mode,L if L is not None else s.blocks,D if D is not None else s.blocks); h=[(0,0,a,'')]; seen=set(); n=0
        while h:
            c,_,st,path=heapq.heappop(h)
            if st in seen: continue
            seen.add(st)
            if goal(st): return path,st
            for k,t,w in s.moves(st):
                if t not in seen: n+=1; heapq.heappush(h,(c+w,n,t,path+k))
        return None,None
def near(cell,mode): 
    q=cell[1]*10+cell[0]
    return lambda st: st[1]==mode and st[0]!=q and any(st[0]+d==q and not(abs(d)==1 and (st[0]//10!=q//10)) for d in DIR.values())
at=lambda c:(lambda st: st[0]==c[1]*10+c[0])
if __name__=='__main__':
    def t(name,flags,start,mode,goal,what):
        p,s=Room(name,flags).solve(start[1]*10+start[0],mode,goal); print(f'{name:7} {what:34}',p,s and ('lit' if s[1] else 'dark'))
        return s
    t('GATE',[],(1,4),0,at((9,4)),'cross')
    for m in(0,1):
        t('GREEN',[],(0,4),m,near((2,3),1),'to Oake'); t('GREEN',[],(0,4),m,at((4,7)),'south'); t('GREEN',[],(0,4),m,at((4,0)),'north, locked')
        t('GREEN',['KEY','CHURCH_OPEN'],(0,4),m,at((4,0)),'north, open')
        t('BROOK',[],(0,4),m,at((9,4)),'cross, no oak'); t('BROOK',['PLANTED'],(0,4),m,at((9,4)),'cross, oak'); t('BROOK',['PLANTED'],(9,4),m,at((0,4)),'back')
        t('MILL',[],(0,4),m,near((7,2),1),'to Ivo'); t('MILL',[],(0,4),m,at((1,7)),'south'); 
        for c in((6,2),(8,2)): t('MILL',['IVO'],c,1,at((0,4)),'back from Ivo');
        t('MILL',[],(1,7),m,at((0,4)),'back'); 
        t('POND',[],(1,0),m,near((6,3),1),'to Iris'); t('POND',['DRAINED'],(7,3),m,near((5,5),0),'to parcel'); t('POND',['DRAINED'],(1,0),m,near((5,5),0),'to parcel direct');t('POND',['DRAINED','RING'],(5,4),0,near((6,3),1),'parcel to Iris')
        t('POND',['DRAINED','RING'],(7,3),m,at((1,0)),'out')
        t('LANE',[],(4,0),m,near((1,6),0),'to bone'); t('LANE',['BONE'],(1,5),0,near((6,4),1),'to dog'); t('LANE',[],(4,0),m,at((9,4)),'past, dog there'); t('LANE',['DOGFED'],(4,0),m,at((9,4)),'past, dog fed'); t('LANE',['DOGFED'],(9,4),m,at((4,0)),'back')
        t('SMITHY',[],(0,4),m,near((8,2),1),'to Garrick'); t('SMITHY',['GARRICK'],(7,2),1,at((0,4)),'back')
        t('YARD',[],(4,7),m,at((5,0)),'through'); t('YARD',[],(5,0),m,at((4,7)),'back')
        t('CHURCH',[],(5,7),m,near((3,4),1),'to Crake'); t('CHURCH',[],(5,7),m,near((4,3),1),'to bell')
    t('CHURCH',['END'],(4,4),0,at((5,7)),'END'); t('YARD',['END'],(5,0),0,at((4,7)),'END'); t('GREEN',['END','CHURCH_OPEN','RINGED','IRIS'],(4,0),0,near((7,2),0),'END')
