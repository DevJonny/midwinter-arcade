from drive import *; import subprocess,shutil,re
os.environ['HOME']='/tmp/lfrec'; os.makedirs('/tmp/lfrec',exist_ok=True); open('/tmp/lfrec/.lightfingers','w').write('total 0\n'+''.join(f'tip {x}\n' for x in 'rules move hear see bell chase case bag'.split()))
shutil.rmtree('fr',ignore_errors=True); os.mkdir('fr'); n=[0]
t=T(['b/out/lightfingers'],110,30,size=13)
def snap(): t.img().save(f'fr/{n[0]:05d}.png',compress_level=1); n[0]+=1
go=lambda s: t.run(s,.1,snap)
t.run(1.2); go(3.2); t.key('t',0); go(.5)
for c in 'brass-otter': t.key(c,0); go(.1)
go(.4); t.key('\r',0); t.run(.8); go(2.5)
M={'^':'\x1b[A','v':'\x1b[B','>':'\x1b[C','<':'\x1b[D'}
def play(keys,d=.2):
    for c,k in re.findall(r'(\d*)(.)',keys):
        for _ in range(int(c or 1)): t.key(M.get(k,k),0); go(d)
play(' v4<4>6v2v6<'); play('^',1.6); play('2<3'); play('2^'); play('^',1.8); play('<',.9); play('s',3.2); play('>',.4); play('v',1.4); play('>2v<',.3); play('14 ',.3); go(.8); play('>2^7>',.24); play('4^',.35); play('^',1); go(5.5)
print(n,t.text()[:300]); t.kill()
