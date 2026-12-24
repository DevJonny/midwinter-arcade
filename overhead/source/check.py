# Compare overhead's arithmetic with Skyfield + JPL DE421
import subprocess, sys, math, numpy as np, csv, random
from skyfield.api import load, load_file, wgs84, Star, Loader
from skyfield import almanac
from skyfield.magnitudelib import planetary_magnitude
import skyfield_data, ephem, warnings; warnings.filterwarnings('ignore')
ld=Loader(skyfield_data.get_skyfield_data_path(),expire=False); ts=ld.timescale(builtin=True); eph=ld('de421.bsp')
from datetime import timezone
random.seed(5)
N=['sun','moon','mercury','venus','mars','jupiter barycenter','saturn barycenter','uranus barycenter','neptune barycenter']
places=[('Sheffield',53.383,-1.466),('Lerwick',60.155,-1.145),('London',51.507,-.128),('Quito',-.18,-78.467),('Sydney',-33.868,151.209),('Cape Town',-33.925,18.424),('Reykjavik',64.147,-21.942)]
S=[r for r in csv.DictReader(open('hyg.csv')) if r['id']!='0' and float(r['mag'])<=6.5]; S.sort(key=lambda r:float(r['mag']))
near=[i for i,r in enumerate(S) if r['proper'] in('Arcturus','Sirius','Polaris','Vega','Betelgeuse','Rigil Kentaurus')]+[random.randrange(len(S)) for _ in range(14)]
exe=sys.argv[1]; q=[]; t=[]
for lo,hi,n in((2026.9,2027.1,40),(2000,2050,100),(1901,2000,60)):
    for _ in range(n):
        p=random.choice(places); j=2451545+(random.uniform(lo,hi)-2000)*365.25; q.append((j,p)); 
out=subprocess.run([exe],input='\n'.join(f"p {j!r} {p[1]} {p[2]} {','.join(map(str,near))}" for j,p in q),capture_output=True,text=True); print(out.stderr[:500]); L=out.stdout.split('\n')
def sep(a1,z1,a2,z2):
    a1,z1,a2,z2=map(math.radians,(a1,z1,a2,z2)); f=lambda a,z:np.array([math.cos(a)*math.cos(z),math.cos(a)*math.sin(z),math.sin(a)]); return math.degrees(np.linalg.norm(f(a1,z1)-f(a2,z2)))*3600
E={k:[] for k in N+['stars']}; D={k:[] for k in N}; M={k:[] for k in N}; lit=[]; lib=[]; jm=[]; worst={}
for (j,p),l in zip(q,L):
    f=[list(map(float,x.split(','))) for x in l.split(';')]; t=ts.ut1_jd(j); ob=eph['earth']+wgs84.latlon(p[1],p[2])
    for i,k in enumerate(N):
        a=ob.at(t).observe(eph[k]).apparent(); al,az,d=a.altaz(); s=sep(f[i][0],f[i][1],al.degrees,az.degrees); E[k].append((s,j)); D[k].append(abs(f[i][2]/d.km-1))
        if i>1 and i!=6: M[k].append(abs(planetary_magnitude(eph['earth'].at(t).observe(eph[k]))-f[i][3]))
        if i==1: lit.append(abs(almanac.fraction_illuminated(eph,'moon',t)-f[i][4]))
        if i==6: M[k].append(abs(planetary_magnitude(eph['earth'].at(t).observe(eph[k]))-f[i][3]))
    for n,i in enumerate(near):
        r=S[i]; st=Star(ra_hours=float(r['ra']),dec_degrees=float(r['dec']),ra_mas_per_year=float(r['pmra']),dec_mas_per_year=float(r['pmdec'])); al,az,_=ob.at(t).observe(st).apparent().altaz(); E['stars'].append((sep(f[9+n][0],f[9+n][1],al.degrees,az.degrees),j))
    m=ephem.Moon(j-2415020); lib.append((abs(f[-1][0]-math.degrees(m.libration_lat)),abs(f[-1][1]-math.degrees(m.libration_long))))
    sr=ephem.Saturn(j-2415020); lib[-1]+=(abs(f[-1][2]-math.degrees(sr.earth_tilt)),)
    ju=ephem.Jupiter(j-2415020); ra,de=map(math.radians,f[5][5:7]); ex=np.array([-math.sin(ra),math.cos(ra),0]); ey=np.array([-math.sin(de)*math.cos(ra),-math.sin(de)*math.sin(ra),math.cos(de)]); R=71492/149597870.7
    if j>2415000:
        for c,x in enumerate((ephem.Io,ephem.Europa,ephem.Ganymede,ephem.Callisto)):
            x=x(j-2415020); v=np.array(f[-5+c]); jm.append(abs(math.hypot(v@ex/R,v@ey/R)-math.hypot(x.x,x.y)))
for k,v in E.items():
    a=[x[0] for x in v]; w=max(v); print(f"{k:20s} position: median {np.median(a):6.1f}\"  worst {w[0]:6.1f}\" (jd {w[1]:.0f})", f"distance worst {max(D[k])*1e6:.0f} ppm  mag worst {max(M[k]) if M.get(k) else 0:.3f}" if k in D else '')
print('moon lit worst',max(lit)); l=np.array(lib); print('libration lat/lon, saturn tilt: median',np.median(l,0),'worst',l.max(0)); print('jupiter moons, jupiter radii: median %.3f worst %.3f'%(np.median(jm),max(jm)))
# rise and set
q=[];R=[]
for _ in range(28):
    p=random.choice(places[:6]); j=math.floor(2451545+(random.uniform(2024,2040)-2000)*365.25)+.5
    for i in(0,1,3,5,6): q.append((j,p,i))
out=subprocess.run([exe],input='\n'.join(f"r {j!r} {p[1]} {p[2]} {i}" for j,p,i in q),capture_output=True,text=True).stdout.split('\n'); bad=0;df=[[] for _ in N]
for (j,p,i),l in zip(q,out):
    mine=[tuple(map(float,x.split(','))) for x in l.split(';')] if l else []
    ob=eph['earth']+wgs84.latlon(p[1],p[2]); t0,t1=ts.ut1_jd(j),ts.ut1_jd(j+1); r,y=almanac.find_risings(ob,eph[N[i]],t0,t1); s,z=almanac.find_settings(ob,eph[N[i]],t0,t1)
    th=sorted([(a.ut1,1) for a,b in zip(r,y) if b]+[(a.ut1,0) for a,b in zip(s,z) if b])
    if len(th)!=len(mine): bad+=1; print('count differs',p[0],N[i],j,mine,th); continue
    for a,b in zip(mine,th): df[i].append(abs(a[0]-b[0])*86400)
for i,d in enumerate(df):
    if d: print(f"{N[i]:20s} rise/set: {len(d)} times, median {np.median(d):.0f} s, worst {max(d):.0f} s")
print('mismatched counts',bad)
