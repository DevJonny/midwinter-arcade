import sys; sys.path.insert(0,'test')
from gb import *
g=GB(); S=[]; sh=lambda: S.append(g.shot(None,2))
g.run(420); sh(); g.press('START'); g.run(120); sh()
for _ in range(12):
    g.run(60,'A'); g.run(4)
    if g.r('wShow') : break
    
g.run(60);sh(); g.press('A'); g.run(60); g.press('A');g.run(30); sh()
g.run(14,'R'); g.run(20); sh(); g.press('B'); g.run(4); sh(); g.run(30); sh()
g.run(60,'R'); g.run(10); sh(); g.press('A'); g.run(60); sh(); print(g.blocked(), [g.r(x) for x in('wRoom','wX','wY','wLamp','wSong')])
sheet(S,4,'/tmp/a.png')
