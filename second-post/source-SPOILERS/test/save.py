from play import *
g=GB(); P=Player(g); start(g); P.settle(); P.exit('R'); P.talk((2,3),1); P.exit('D'); want=(P.room(),P.state(),P.flags())
os.makedirs('/tmp/sv',exist_ok=True); L.emu_save(g.g,b'/tmp/sv/s.sav')
h=GB(); L.emu_load(h.g,b'/tmp/sv/s.sav'); h.run(420); im=[h.shot(None,2)]; h.press('START'); h.run(60); Q=Player(h); Q.settle(); im.append(h.shot(None,2))
assert (Q.room(),Q.state(),Q.flags())==want,(want,Q.room(),Q.state(),Q.flags()); print('switched off and on again: same place, same letters')
# the bag, a refused lamp, and starting a place again
h.run(2,'START'); h.run(120); im.append(h.shot(None,2)); 
for _ in range(9): h.run(3,'A'); h.run(120); im.append(h.shot(None,2)) if _ in(0,4) else 0
Q.read(); Q.go(lambda s:s[0]==14); Q.tap('D'); 
Q.go(lambda s:s[0]==44); s0=Q.state(); h.run(2,'SEL'); h.run(90); im.append(h.shot(None,2)); h.run(2,'A'); h.run(20); Q.settle(); assert Q.state()==want[1]; print('starting the place again works')
h.run(2,'SEL'); h.run(90); h.run(2,'B'); h.run(30); Q.settle(); assert Q.state()==want[1]
# a damaged save is not trusted
d=bytearray(open('/tmp/sv/s.sav','rb').read()); d[9]^=1; open('/tmp/sv/b.sav','wb').write(d); h=GB(); L.emu_load(h.g,b'/tmp/sv/b.sav'); h.run(420); im.append(h.shot(None,2)); sheet(im,4,'/tmp/s.png')
h=GB(); L.emu_load(h.g,b'/tmp/sv/s.sav'); h.run(420); h.press('SEL'); h.run(90); assert h.r('wBox')==1 and h.r('wShow')==0; print('a new round can be started over an old one')
