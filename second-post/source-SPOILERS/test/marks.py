import json; from gb import *
log=json.load(open('/tmp/keys0.json')); g=GB(); n0=None; marks={}; names={v:k for k,v in K.items()}
for i,k in enumerate(log):
    g.run(1,'+'.join(n for n,v in K.items() if k&v))
    if n0 is None and g.r('wBGP')==0xE4: n0=i
    if n0 is not None and (i-n0)%400==200: marks[i-n0]=''.join(map(str,(3-g.shades()).ravel()))
json.dump(dict(n0=n0,log=log[n0+1:],marks=marks,wBGP=SYM['wBGP']),open('/tmp/replay.json','w')); print(n0,len(log),len(marks))
