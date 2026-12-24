"""Random button presses against the rules in tools/model.py, in every room and several stages of the round."""
from play import *
import random
STAGES=[[],['OAKE','ACORN'],['OAKE','ACORN','PLANTED','BONE'],['OAKE','ACORN','PLANTED','BONE','DOGFED','GARRICK','KEY','CHURCH_OPEN'],['OAKE','ACORN','PLANTED','IVO','DRAINED','IRIS'],['OAKE','ACORN','PLANTED','IVO','DRAINED','IRIS','RING','RINGED','ROPE'],
 ['OAKE','ACORN','PLANTED','IVO','DRAINED','IRIS','RING','RINGED','ROPE','BONE','DOGFED','GARRICK','KEY','CHURCH_OPEN','CRAKE','SIXTH','RUNG','END','DONE']]
def run(seed,secs=50):
    import time; t0=time.time(); rnd=random.Random(seed); g=GB(); P=Player(g); start(g); P.settle(); n=0; seen=set(); trips=0; pushes=0; toggles=0; refused=0
    while time.time()-t0<secs:
        r=rnd.choice((0,1,2,3,3,3,3,4,5,6,6,6,6,7,8)); fl=rnd.choice(STAGES)
        # drop him into a room by way of the game's own 'start this place again'
        for i,f in enumerate(FL): g.poke('wFlags',int(f=='ALWAYS' or f in fl or f=='TOLDSOLID'),i)
        m=model.Room(NAMES[r],[f for f in fl]); lamp=0 if 'DONE' in fl else rnd.randrange(2)
        free=[c for c in range(80) if m.walk((0,lamp,m.blocks,m.blocks),lamp,c) and m.c['D'][c]==0 and m.c['L'][c]==0 and c not in m.blocks]; c=rnd.choice(free)
        for i,v in enumerate((r,c%10,c//10,rnd.randrange(4),lamp)): g.poke('wEntry',v,i)
        g.run(2,'SEL'); g.run(40); 
        while g.r('wBox'): g.run(3,'A'); g.run(9)
        P.settle(); assert P.state()[:2]==(c,lamp),(P.state(),c,lamp,NAMES[r]); P.check(); trips+=1
        for _ in range(60):
            st=P.state(); k=rnd.choice('UDLRUDLRB'); q=[a for a,b,w in m.moves(st) if w==3]; k=rnd.choice(q) if q and rnd.random()<.5 else k; x,y=st[0]%10,st[0]//10
            if k=='B' and 'DONE' in fl: continue
            if (k=='U' and y==0) or (k=='D' and y==7) or (k=='L' and x==0) or (k=='R' and x==9): continue
            nx={a:b for a,b,_ in m.moves(st)}.get(k,st); P.tap(k); n+=1; got=P.state()
            assert got==nx,(seed,NAMES[r],fl,k,'was',st,'model',nx,'machine',got)
            pushes+=nx[2:]!=st[2:]; toggles+=nx[1]!=st[1]; refused+=nx==st; seen.add((r,nx))
        P.check()
    assert g.blocked()[0]==0,g.blocked()
    return f'seed {seed}: {n} presses in {trips} visits agree ({pushes} pushes, {toggles} lamp changes, {refused} refusals), {len(seen)} different positions, no lost video writes'
if __name__=='__main__': print(run(int(sys.argv[1])))
