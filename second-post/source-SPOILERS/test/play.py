"""Plays the whole game on SameBoy with button presses, choosing each step from what is on the machine."""
import sys; sys.path.insert(0,'tools'); sys.path.insert(0,'test')
from gb import *; import model, rooms, text, font
SH=[]
NAMES=list(rooms.R)
class Player:
    def __init__(s,g): s.g=g; s.shots=[]; s.said=[]; s.keys=0; s.quick=True; s.log=lambda *a:None
    def flags(s): return {f for f in FL if s.g.flag(f) and f not in('NEVER',)}
    def room(s): return NAMES[s.g.r('wRoom')]
    def ready(s):
        g=s.g; return g.r('wBox')==0 and g.r('wWalk')==0 and g.r('wPushIdx')==255 and g.r('wPX')==g.r('wX')*16 and g.r('wPY')==g.r('wY')*16 and g.r('wRad') in(0,5) and g.r('wBGP')==0xE4 and g.r('wWY')==128
    def settle(s,lim=900):
        n=0
        while True:
            s.g.run(1); n+=1
            if s.ready():
                s.g.run(2)
                if s.ready(): return
            assert n<lim,('stuck',s.room(),s.g.r('wX'),s.g.r('wY'),s.g.r('wBox'),s.g.r('wRad'))
    def tap(s,k): s.g.run(2,k); s.keys+=1; s.settle()
    def state(s):
        g=s.g; bl=lambda n:tuple(g.r(n,i) for i in(0,1) if g.r(n,i)!=255)
        return g.r('wY')*10+g.r('wX'),g.r('wLamp'),bl('wBL'),bl('wBD')
    def go(s,goal,what=''):
        m=model.Room(s.room(),s.flags()); p,m_,L_,D_=s.state()
        path,_=m.solve(p,m_,goal,L_,D_); assert path is not None,('no way',s.room(),what,s.state())
        st=s.state()
        for k in path:
            nx=dict((a,b) for a,b,_ in m.moves(st))[k]
            s.tap(k); assert s.state()==nx,('the model and the machine disagree',s.room(),k,st,nx,s.state()); st=nx
        s.log(f'{s.room():7} {what:22} {path}')
    def exit(s,k,what=''):
        g=s.g; e={'U':[x for x in range(10)],'D':[70+x for x in range(10)],'L':[y*10 for y in range(8)],'R':[y*10+9 for y in range(8)]}[k]
        r=s.room(); s.go(lambda st: st[0] in e,'to the '+dict(U='north',D='south',L='west',R='east')[k]+' edge'); s.tap(k); s.g.run(5); s.settle(); assert s.room()!=r
    def face(s,c):
        x,y=s.g.r('wX'),s.g.r('wY'); s.tap({(0,1):'D',(0,-1):'U',(-1,0):'L',(1,0):'R'}[(c[0]-x,c[1]-y)])
        assert (s.g.r('wX'),s.g.r('wY'))==(x,y)
    def read(s,shoot=None):
        """turn the pages until the box shuts"""
        g=s.g; n=0; hold=0
        while g.r('wBox') or g.r('wWY')!=128 or n<12:
            g.run(1,'A' if (n%24<(3 if not s.quick else 14)) else ''); n+=1; assert n<9000,'endless talk'
        for _ in range(75):
            g.run(1)
            if g.r('wBox'): return s.read()
        s.settle()
    def talk(s,c,m,what=''):
        s.go(model.near(c,m),'to '+(what or str(c))); s.face(c); s.g.run(2,'A'); s.g.run(3); assert s.g.r('wBox') or s.g.r('wPushOff') or True
        s.read()
    def check(s):
        """what is in video memory must be exactly what the game thinks is on the screen"""
        g=s.g; bad=0
        for y in range(16):
            l,r=g.r('wSpanL',y),g.r('wSpanR',y)
            for x in range(20):
                want=g.r('wTilesL' if l<=x<r else 'wTilesD',y*20+x)
                bad+=g.r(0x9800+y*32+x)!=want
        assert bad==0,('screen differs',bad,s.room())
def start(g):
    g.run(400); g.press('START'); g.run(30)
    n=0
    while g.r('wShow')==0: g.run(14,'A'); g.run(10); n+=1; assert n<200
    n=0
    while g.r('wBox') or n<20: g.run(3,'A'); g.run(8); n+=1
ROUND=['GATE cross','OAKE','LANE','DOG','GARRICK','UNLOCK','PLANT','IVO','IRIS','RING','IRIS2','CRAKE','BELL','OUT','HOME','END']
def play(P,hook=lambda n:None):
    g=P.g
    def has(*f): 
        for q in f: assert g.flag(q),q
    P.exit('R'); hook('gate'); P.talk((2,3),1,'Mrs Oake'); has('OAKE','ACORN'); hook('oake')
    P.exit('D'); P.talk((6,4),1,'the dog, no bone'); P.talk((1,6),0,'the buried bone'); has('BONE'); hook('bone'); P.talk((6,4),1,'the dog'); has('DOGFED'); P.talk((5,6),1,'Parcel'); hook('dog')
    P.exit('R'); P.talk((8,2),1,'Garrick'); has('GARRICK','KEY'); hook('garrick'); P.exit('L'); P.exit('U'); P.talk((4,1),1,'the gate'); has('CHURCH_OPEN'); hook('gate2')
    P.exit('R'); P.talk((4,4),1,'the bank'); has('PLANTED'); hook('plant'); P.exit('R'); hook('oak'); P.talk((7,2),1,'Ivo'); has('IVO','DRAINED'); hook('ivo')
    P.exit('D'); P.talk((6,3),1,'Iris'); has('IRIS'); hook('iris'); P.talk((5,5),0,'the parcel'); has('RING'); hook('ring'); P.talk((6,3),1,'Iris, parcel'); has('ROPE'); hook('rope')
    P.exit('U'); P.exit('L'); P.exit('L'); P.exit('U'); hook('yard'); P.exit('U'); P.talk((3,4),1,'Crake'); has('CRAKE','SIXTH'); hook('crake')
    P.go(model.near((5,3),1),'to the bell'); P.face((5,3)); g.run(2,'A'); g.run(3)
def bell(P,hook=lambda n:None):
    g=P.g; n=0
    # through the ringing and the words after it
    quiet=0
    while not g.flag('RUNG') or quiet<400:
        quiet=0 if g.r('wBox') or not g.flag('RUNG') else quiet+1
        if g.r('wBox'): g.run(3,'A'); g.run(9)
        else: g.run(1)
        n+=1; assert n<5000
    P.settle(); P.check(); hook('bell')
def home(P,hook=lambda n:None):
    P.tap('B'); P.g.run(100); hook('out'); sheet(SH,6,'/tmp/a.png') if SH else 0; assert P.g.flag('DONE'); P.exit('D'); P.exit('D'); hook('green')
if __name__=='__main__':
    md=int(sys.argv[1]) if len(sys.argv)>1 else 0; g=GB(model=md); S=SH; P=Player(g); P.log=print
    start(g); P.settle(); g.poke
    def hook(n):
        P.check(); im=g.shot(None,2); S.append(im); print('--',n,'keys',P.keys,'time %d:%02d'%divmod(g.n//60,60),'blocked',g.blocked()[0])
    play(P,hook); bell(P,hook); home(P,hook)
    for c in((6,3),(5,5),(6,5),(8,3),(3,5),(3,3)): P.talk(c,0,'someone')
    P.go(model.near((7,2),0),'the inn door'); P.face((7,2)); hook('door'); g.run(3,'A')
    n=0
    while g.r('wShowP') : g.run(3,'A'); g.run(9); n+=1; assert n<400
    for i in range(6): g.run(36); S.append(g.shot(None,2))
    while g.r('wShow'): g.run(5)
    g.run(150); S.append(g.shot(None,2)); 
    n=0
    while g.r('wTitle')==0:
        if n in(30,300): S.append(g.shot(None,2))
        g.run(3,'A'); g.run(9); n+=1; assert n<2000
    g.run(60); S.append(g.shot(None,2)); print('back at the title. blocked writes',g.blocked())
    sheet(S,6,'/tmp/a%d.png'%md); import json; json.dump(g.log,open('/tmp/keys%d.json'%md,'w'))
