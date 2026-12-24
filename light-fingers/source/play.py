from drive import *; import sys
os.environ['HOME']='/tmp/lfplay'; os.makedirs('/tmp/lfplay',exist_ok=True)
name,gr,keys=sys.argv[1:4]
t=T(['./out/lightfingers',name,gr],112,32); t.run(1.2)
M={'^':'\x1b[A','v':'\x1b[B','>':'\x1b[C','<':'\x1b[D','$':'\r','!':'\x1b'}
import re
# number prefix repeats
for n,k in re.findall(r'(\d*)(.)',keys):
    for _ in range(int(n or 1)): t.key(M.get(k,k),.09); t.run(.25)if False else None
t.run(.6)
for y in range(32):
    r=t.scr.buffer[y]; print(''.join('█' if r[x].bg in('22304d','6b6152') and r[x].data in ' ▄' else r[x].data for x in range(112)).rstrip())
t.img().save('p.png'); t.kill()
