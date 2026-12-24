from drive import *; import random,sys
def go(seed):
    r=random.Random(seed); t=T(['t/app/backtrack',r.choice([r'^(\w+\s?)*$',r'(?<=a)(b|c)+?(?!d)\1','(a+)+$','x*']),'aaab bcd'],100,30); t.run(1)
    K=list('0123456789 abcdq?u[]imsxnreafk+-(){}|\\^$*?.')+['\x1b[A','\x1b[B','\x1b[C','\x1b[D','\r','\t','\x1b','\x7f','\x02','\x1a','\x15','\x0a','\x1b[5~','\x1b[H','\x1b[F','\x1b[200~é\u4e2d😀\t\x00x\x1b[201~','\x1b[<64;3;3M','é','\x1bb','\x17']
    log=[]
    for i in range(700):
        k=r.choice(K); 
        if k=='q' and True: k='\tq' if False else 'w'
        if k=='w': k=f'\x1b[<0;{r.randint(1,100)};{r.randint(1,30)}M'
        log.append(k); t.key(k,r.choice([.005,.02,.05]))
        if i%90==89: t.resize(r.randint(40,180),r.randint(10,60))
        if 'tripped' in t.text(): print(seed,'TRIP',t.text()); return
        if not t.alive: print(seed,'DEAD',i,log[-6:],t.raw.decode(errors='replace').split('Unhandled')[-1][:1500]); return
    t.resize(100,30); t.key('\x1b',.3); t.run(1.5); t.key('\x03',1); print(seed,'exit ok' if not t.alive else 'STUCK', t.text().strip()[-80:])
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(3) as e: list(e.map(go,[int(x) for x in sys.argv[1:]]))
