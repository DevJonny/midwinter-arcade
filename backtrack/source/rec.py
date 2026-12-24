from drive import *; import subprocess,os,shutil
shutil.rmtree('fr',ignore_errors=True); os.mkdir('fr')
t=T(['t/app/backtrack',r'^.+\.(jpe?g|png)$','beach.jgp'],104,30,size=15); n=[0]; frames=[]
import copy
def snap(): t.img().save(f'fr/{n[0]:05d}.png'); n[0]+=1
def go(s): t.run(s,.1,snap)
t.run(2.2)
go(2); t.key('\r',0); go(17)
print(t.text()[:3000])
go(2.5); t.key('1',0); go(3)
t.key('\t',0); go(.4); t.key('\x15',0); go(.3)
for c in r'^(\w+\s?)*$': t.key(c,0); go(.14)
t.run(3.5); go(4.5)
t.key('\x02',0); go(1.5)
for _ in range(4): t.key('+',0); go(1)
go(4); print(n); t.kill()
