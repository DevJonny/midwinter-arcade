from drive import *; import random
def go(seed):
    os.environ['HOME']=f'/tmp/lfm{seed}'; os.makedirs(f'/tmp/lfm{seed}',exist_ok=True)
    r=random.Random(seed); t=T(['./out/lightfingers',f'm{seed}',str(seed%3)],110,30); t.run(1.2); log=[]
    K=['\x1b[A','\x1b[B','\x1b[C','\x1b[D']*6+['\x1b[1;2A','\x1b[1;2B','\x1b[1;2C','\x1b[1;2D','c','\r',' ','z','x','\t','s','b','d','1','u','?','\x1b','n','r','v','w','K','J','é','[','t','\x7f','M','y']
    for i in range(1100):
        k=r.choice(K)
        if k=='M': k=f'\x1b[<{r.choice([0,35])};{r.randint(1,110)};{r.randint(1,30)}M'
        log.append(k); t.key(k,r.choice([.004,.01,.03]))
        if i%150==149: t.resize(r.randint(60,140),r.randint(18,45))
        if not t.alive: break
    if not t.alive: print(seed,'DEAD' if b'Unhandled' in t.raw or b'   at ' in t.raw else 'quit',i,log[-6:],t.raw.decode(errors='replace')[-900:] if b'   at ' in t.raw else ''); return
    t.run(1.5); t.key('\x03',1); t.run(1.5); print(seed,'exit ok' if not t.alive else 'STUCK '+t.text()+repr(log[-12:]))
import sys
import multiprocessing as m
if __name__=='__main__':
    with m.Pool(3) as p: p.map(go,range(int(sys.argv[1]),int(sys.argv[2])),1)
