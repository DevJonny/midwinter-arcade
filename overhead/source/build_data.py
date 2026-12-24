# Packs the catalogues into one compressed block for overhead.cs.
import csv, json, re, struct, base64, math, sys, brotli, numpy as np
import geonamescache
D=sys.argv[1]; OUT=sys.argv[2]
b=bytearray()
def w(f,*a): b.extend(struct.pack('<'+f,*a))
def txt(s): e=s.encode(); w('I',len(e)); b.extend(e)
GREEK='Alp Bet Gam Del Eps Zet Eta The Iot Kap Lam Mu Nu Xi Omi Pi Rho Sig Tau Ups Phi Chi Psi Ome'.split()
CONS=json.load(open(D+'/cel/constellations.json'))['features']
names={}
for f in CONS: names.setdefault(f['properties']['desig'],(f['properties']['la'],f['properties']['gen']))
names['Ser']=('Serpens','Serpentis')
abbr=sorted(names); assert len(abbr)==88,len(abbr)
# stars
S=[r for r in csv.DictReader(open(D+'/hyg/hyg.csv')) if r['id']!='0' and float(r['mag'])<=6.5]
S.sort(key=lambda r:float(r['mag'])); print(len(S),'stars')
w('I',len(S))
def col(fmt,fn):
    for r in S: w(fmt,fn(r))
def u24(v): return bytes((v&255,v>>8&255,v>>16&255))
def col24(fn):
    v=[fn(r) for r in S]
    for sh in (16,8,0): b.extend(bytes((x>>sh)&255 for x in v))
col24(lambda r: round(float(r['ra'])/24*(1<<24))&0xffffff)
col24(lambda r: round((float(r['dec'])+90)/180*((1<<24)-1)))
col('h',lambda r:round(float(r['mag'])*100))
col('b',lambda r:max(-40,min(127,round(float(r['ci'] or .6)*50))))
col('h',lambda r:max(-32767,min(32767,round(float(r['pmra']or 0)))))
col('h',lambda r:max(-32767,min(32767,round(float(r['pmdec']or 0)))))
def dist(r):
    d=float(r['dist']or 0)*3.26156
    return 0 if d<=0 or d>30000 else round(math.log(d)*6000)
col('H',dist)
col('B',lambda r:abbr.index(r['con']) if r['con'] else 255)
def bay(r):
    m=re.match(r'([A-Z][a-z]+)-?(\d*)$',r['bayer'] or '')
    if not m or m[1] not in GREEK: return 0
    return (GREEK.index(m[1])+1)*10+int(m[2] or 0)
col('B',bay)
col('B',lambda r:int(r['flam']) if (r['flam'] or '').isdigit() and int(r['flam'])<256 else 0)
nm=[f"{i}:{r['proper']}" for i,r in enumerate(S) if r['proper']]; print(len(nm),'names'); txt('|'.join(nm))
txt('|'.join(f'{a}:{names[a][0]}:{names[a][1]}' for a in abbr))
# lines
L=json.load(open(D+'/cel/constellations.lines.json'))['features']
lines=[(abbr.index(f['id'][:3]),c) for f in L for c in f['geometry']['coordinates']]
w('H',len(lines))
for k,c in lines:
    w('BB',k,len(c))
    for x,y in c: w('Hh',round((x%360)/360*65536)&65535,round(y/90*32767))
# constellation regions (Roman 1987), B1875
A=open(D+'/ae/astronomy.cs').read()
sym=re.findall(r'new constel_info_t\("(\w+)"',A)
if not sym: sym=re.findall(r'constel_info_t\(\s*"(\w+)"',A)
R=re.findall(r'new constel_boundary_t\(\s*(\d+),\s*(-?\d+),\s*(-?\d+),\s*(-?\d+)\)',A); print(len(sym),'syms',len(R),'regions')
w('H',len(R))
for i,lo,hi,de in R: w('BHHh',abbr.index(sym[int(i)]),int(lo),int(hi),int(de))
# Milky Way, 1.5 degree raster, five nested outlines
from PIL import Image, ImageDraw
W,H=240,120; k=4; acc=np.zeros((H,W))
for f in json.load(open(D+'/cel/mw.json'))['features']:
    # even-odd fill over every ring, done in ra/dec with wrap
    im=np.zeros((H*k,W*k),bool)
    for p in f['geometry']['coordinates']:
        for ring in p:
            pts=[];px=None;off=0
            for x,y in ring:
                x=x%360
                if px is not None:
                    if x-px>180: off-=360
                    elif x-px<-180: off+=360
                px=x; pts.append((x+off,y))
            closing=off
            m=np.zeros((H*k,W*k),bool)
            if closing: # wraps round the sky: close it through the pole it encloses
                print('ring wraps',f['id'],closing,len(ring))
            xs=[q[0] for q in pts]
            tot=np.zeros((H*k,W*k),bool)
            for s in range(-2,3):
                i=Image.new('1',(W*k,H*k)); q=[((x+360*s)/360*W*k,(90-y)/180*H*k) for x,y in pts]
                if closing:
                    q2=[]
                    for t in (range(-3,4) if closing>0 else range(3,-4,-1)): q2+= [(x+t*W*k*1.0,y) for x,y in q]
                    if s: continue
                    q=q2+[(q2[-1][0],H*k+9),(q2[0][0],H*k+9)]
                ImageDraw.Draw(i).polygon(q,fill=1); tot^=np.array(i)
            im^=tot
    acc+=im.reshape(H,k,W,k).mean((1,3)); print(f['id'],im.mean().round(3))
mw=np.round(acc/5*255).astype('uint8'); b.extend(mw.tobytes()); Image.fromarray(mw).resize((960,480)).save('/tmp/mw.png')
# VSOP87D
src=open(D+'/eph/ephem-4.2.1/libastro/vsop87_data.c').read()
def num(s): return [[float(x) for x in t.split(',') if x.strip()] for t in re.findall(r'\{([^{}]*)\}',s)]
strip=lambda s:re.sub(r'/\*.*?\*/','',s,flags=re.S)
A0=dict(mercury=.39,venus=.72,earth=1,mars=1.5,jupiter=5.2,saturn=9.6,uranus=19.2,neptune=30.1); n=0
for p in 'mercury venus earth mars jupiter saturn uranus neptune'.split():
    vx=num(strip(re.search(r'vx_%s\[\]\[3\] = \{(.*?)\n\};'%p,src,re.S)[1])); vn=[[int(x) for x in t] for t in num(strip(re.search(r'vn_%s\[\]\[3\] = \{(.*?)\n\};'%p,src,re.S)[1]))]
    thr=(2.5e-7 if p=='earth' else 8e-7)*1e8
    for c in range(3):
        for a in range(6):
            lo=vn[a][c]; hi=vn[a+1][c]
            if vn[a][c]==0 and a: lo=hi
            t=[x for x in vx[lo:hi] if len(x)==3 and x[0]*(.25**a)*(1/A0[p] if c==2 else 1)>=thr] if hi>lo else []
            w('H',len(t)); n+=len(t)
            for x in t: w('ffd',x[0]/1e8,x[1],x[2])
print(n,'planet terms')
# Moon (Montenbruck & Pfleger, after Brown): solar terms
T=re.findall(r'\bAddSol\(\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*(-?\d+),\s*(-?\d+),\s*(-?\d+),\s*(-?\d+)\);',A); print(len(T),'moon terms')
w('H',len(T))
for t in T: w('ffffbbbb',*map(float,t[:4]),*map(int,t[4:]))
# Jupiter's moons (L1.2)
J=A[A.index('JupiterMoonModel = new'):A.index('private static StateVector JupiterMoon_elem2pv')]; bl=J.split('new jupiter_moon_t {')[1:]; assert len(bl)==4
for q in bl:
    for v in ('mu','al0','al1'): w('d',float(re.search(v+r' =\s*([-\d.e+]+)',q)[1]))
    for v in ('a','l','z','zeta'):
        s=re.search(r'\b'+v+r' = new vsop_term_t\[\] \{(.*?)\}',q,re.S)[1]; t=re.findall(r'\(\s*([-\d.e+]+),\s*([-\d.e+]+),\s*([-\d.e+]+)\)',s); w('B',len(t))
        for x in t: w('ddd',*map(float,x))
# places
C=list(geonamescache.GeonamesCache(min_city_population=1000).get_cities().values()); C=[c for c in C if c['countrycode']=='GB' and c['population']>=1500 or c['countrycode'] in('IM','JE','GG') or c['countrycode']=='IE' and c['population']>=3000 or c['population']>=300000]
C.sort(key=lambda c:-c['population']); seen=set(); C=[c for c in C if not((c['name'],c['countrycode'],round(c['latitude']),round(c['longitude'])) in seen or seen.add((c['name'],c['countrycode'],round(c['latitude']),round(c['longitude']))))]; tz=sorted({c['timezone'] for c in C}); print(len(C),'places')
txt('|'.join(tz)); txt('|'.join(c['name'] for c in C)); w('H',len(C))
for c in C: w('hhBH',round(c['latitude']*300),round(c['longitude']*180),0,tz.index(c['timezone']))
txt('|'.join(c['countrycode'] for c in C))
z=brotli.compress(bytes(b),quality=11,lgwin=24); s=base64.b64encode(z).decode(); print(len(b),len(z),len(s))
open(OUT,'w').write('\n'.join('        '+s[i:i+4000] for i in range(0,len(s),4000)))
