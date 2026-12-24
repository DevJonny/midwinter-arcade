import os,shutil,subprocess,hashlib,codecs,time,datetime as D,re
import world,repo,art,prose
A=['9','thwaite','12','vaughan','3251','porthcelyn']
h=lambda s:hashlib.sha256(s.encode()).hexdigest()
O='out/nobody-below';shutil.rmtree('out',ignore_errors=True);os.makedirs(O)
world.write(O+'/disk')
# machines + office live side by side
for p,s in prose.F.items():
    os.makedirs(os.path.dirname(f'{O}/{p}') or '.',exist_ok=True);open(f'{O}/{p}','w').write(s.lstrip('\n'))
art.make(O+'/disk');os.rename(O+'/disk/photos/board',O+'/disk/daybook/board')
repo.build(O+'/disk/catalogue','/tmp/cattmp')
os.makedirs(O+'/hints')
open(O+'/hints/index','w').write("To read one:   tr 'A-Za-z' 'N-ZA-Mn-za-m' < hints/1\n\n"+''.join(f'  {i+1}  {t}\n' for i,(t,_) in enumerate(prose.HINTS)))
for i,(t,b) in enumerate(prose.HINTS): open(f'{O}/hints/{i+1}','w').write(codecs.encode(b+'\n','rot13'))
names=['boxes','who','gallery','by whom','how long','where']
chk='\n'.join(f'check "$a{i+1}" "{h(f"nobody below {i+1} "+a)}"' for i,a in enumerate(A))
s=open('accuse.tpl').read().replace('@CHECKS@',chk.replace('check "$a','check "nobody below N $a'))
for i in range(1,7): s=s.replace('nobody below N $a%d'%i,'nobody below %d $a%d'%(i,i))
open(O+'/accuse','w').write(s);os.chmod(O+'/accuse',0o755)
subprocess.run(['openssl','enc','-aes-256-cbc','-a','-K',h(' '.join(A)),'-iv','0'*32,'-out',O+'/sealed'],input=prose.EPI.encode(),check=True)
# sensible file dates
def when(p):
    b=os.path.relpath(p,O)
    if not b.startswith('disk'): return D.datetime(2026,11,8,16,20)
    m=re.search(r'(2026)-(\d\d)-(\d\d)(?:_(\d\d)(\d\d))?',b)
    if '/office/' in b: x=re.search(r'office/2026-(\d\d)-(\d\d)',b);return D.datetime(2026,int(x[1]),int(x[2]),23,30)
    if '/board/' in b: return D.datetime(2026,10,int(b[-6:-4]),19,1)
    if m: return D.datetime(2026,int(m[2]),int(m[3]),int(m[4] or 23),int(m[5] or 30))
    if b.endswith('card.jpg'): return D.datetime(2026,9,15,18,50)
    if 'notes' in b or 'history' in b or 'IMG' in b: return D.datetime(2026,10,20 if 'IMG' in b else 23,15,30)
    m=re.search(r'winder/2026-(\d\d)|barrier/2026-(\d\d)',b)
    if m: mo=int(m[1] or m[2]);return D.datetime(2026,mo+1,1,0,0) if mo<11 else D.datetime(2026,11,1,23,30)
    return D.datetime(2026,11,1,23,30)
for r,ds,fs in os.walk(O,topdown=False):
    if '/.git' in r: continue
    for f in fs+['']:
        p=os.path.join(r,f) if f else r;t=when(p).timestamp();os.utime(p,(t,t))
if os.path.exists('out/nobody-below.zip'): os.remove('out/nobody-below.zip')
subprocess.run(['zip','-qryX','nobody-below.zip','nobody-below'],cwd='out',check=True)
