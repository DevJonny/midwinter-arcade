import random, os, datetime as D, csv, collections
from boxes import B, ROB
R=random.Random(1912)
DAY=D.timedelta(days=1)
def dt(d,h,m=0,s=None): return D.datetime(d.year,d.month,d.day,h,m,R.randrange(60) if s is None else s)
PEOPLE={ # badge: name, role, plate, kg
'004':('Gerald Pask','Director','QF19 PSK',96),'009':('Dilys Vaughan','Winding engineer','QD08 VGN',72),
'011':('Colin Bragg','Store hand','QB14 CBR',77),'012':('Sunita Rao','Store hand','QE21 RAO',53),
'014':('Pete Lomax','Store hand','QL11 PLX',91),'015':('Jo Unsworth','Store hand','',68),
'017':('Tamsin Orrell','Records manager','QK15 TOR',60),'022':('Marcus Thwaite','Head of conservation','QM20 THW',83),
'023':('Robin Sethi','Conservation assistant','',66),'031':('Ifeoma Cole','Systems (contract)','QI18 COL',64),
'040':('Lowell Finch','Night gate','QN09 FIN',108)}
START,END=D.date(2026,8,3),D.date(2026,11,1)
V=D.date(2026,10,23)
night={D.date.fromisoformat(d):b for _,d,_,_ in ROB for b in B if b.get('rob')==d}
door=[];barrier=[];rides=[];goods=[]
CAR=lambda b:PEOPLE[b][2]
def on(b,d,t,ev,who=None): door.append((t,ev[0],ev[1],b))
def bar(t,dr,pl): 
    if pl: barrier.append((t,dr,pl))
def ride(t,dr,b,kg,mode='AUTO'): rides.append([t,dr,b,kg,mode])
def leave(b,d):
    r=lambda a,z: D.date.fromisoformat(a)<=d<=D.date.fromisoformat(z)
    if b=='017': return r('2026-08-15','2026-08-31') or r('2026-10-08','2026-10-08') or d>V
    if b=='023': return r('2026-08-17','2026-08-28') or r('2026-09-25','2026-09-25')
    if b=='022': return r('2026-08-10','2026-08-12')
    if b=='031': return d.weekday() not in(1,3) or d==D.date(2026,10,27)
    if b=='004': return d in map(D.date.fromisoformat,['2026-09-08','2026-10-02','2026-09-17']) or r('2026-08-19','2026-08-28') or (d.weekday()==4 and R.random()<.4 and d!=V)
    if b=='009': return r('2026-10-26','2026-10-30')
    if b=='014': return r('2026-09-07','2026-09-11')
    if b=='012': return r('2026-08-03','2026-08-07')
    return False
wt={}
def kg(b,d):
    if (b,d) not in wt: wt[b,d]=PEOPLE[b][3]+R.choice([-1,0,0,1])
    return wt[b,d]
def j(d,h,m,sp=6): return dt(d,h,0)+D.timedelta(minutes=m+R.randint(-sp,sp))
def presence(b,d,a,z):
    bar(a,'IN',CAR(b)); on(b,d,a+D.timedelta(minutes=R.randint(2,5)),('FRONT','IN'))
    on(b,d,z-D.timedelta(minutes=R.randint(2,5)),('FRONT','OUT')); bar(z,'OUT',CAR(b))
def bench(b,t): on(b,None,t+D.timedelta(minutes=R.randint(7,10),seconds=R.randrange(50)),('BENCH','IN'))
d=START
while d<=END:
    wd=d.weekday()
    if wd<5 and d!=D.date(2026,8,31): # bank holiday
        por=[b for b in('011','012','014','015') if not leave(b,d)]
        for h,m,dr in((7,46,'DOWN'),(12,2,'UP'),(12,48,'DOWN'),(16,18,'UP')):
            t=j(d,h,m)
            for b in por: ride(t,dr,b,kg(b,d))
        for b in por: presence(b,d,j(d,7,31),j(d,16,35))
        if not leave('023',d):
            presence('023',d,j(d,9,2),j(d,17,2,4))
            for (h1,m1),(h2,m2) in(((9,20),(12,30)),((13,18),(16,40))):
                t=j(d,h1,m1,4);ride(t,'DOWN','023',kg('023',d));ride(j(d,h2,m2,4),'UP','023',kg('023',d));bench('023',t)
        if not leave('022',d):
            late=d in night
            t=j(d,9,34);ride(t,'DOWN','022',kg('022',d));bench('022',t);ride(j(d,12,38),'UP','022',kg('022',d))
            if d==V:
                presence('022',d,j(d,8,45),dt(d,18,53)); barrier.pop()
            elif late:
                t=j(d,13,40);ride(t,'DOWN','022',kg('022',d));bench('022',t)
                x=dt(d,17,R.randint(22,50));on('022',d,x,('BENCH','IN'))
                u=dt(d,18,R.randint(38,56));ride(u,'UP','022',kg('022',d));presence('022',d,j(d,8,45),u+D.timedelta(minutes=13))
            else:
                t=j(d,13,40);ride(t,'DOWN','022',kg('022',d));bench('022',t);u=j(d,16,58,5)
                ride(u,'UP','022',kg('022',d));presence('022',d,j(d,8,45),u+D.timedelta(minutes=R.randint(12,25)))
        if not leave('017',d):
            presence('017',d,j(d,8,31),dt(d,18,52) if d==V else j(d,17,28,9))
            if d==V: barrier.pop()
            if d!=V and (R.random()<.6 or D.date(2026,10,19)<=d<=D.date(2026,10,21)):
                t=j(d,10,25,20);ride(t,'DOWN','017',kg('017',d))
                if R.random()<.35: bench('017',t)
                ride(t+D.timedelta(minutes=R.randint(50,100)),'UP','017',kg('017',d))
        if not leave('004',d):
            presence('004',d,j(d,9,34,12),dt(d,15,10) if d==V else j(d,16,31,14))
            if R.random()<.12 and d!=V:
                t=j(d,14,20);ride(t,'DOWN','004',kg('004',d));ride(t+D.timedelta(minutes=R.randint(15,30)),'UP','004',kg('004',d))
        if not leave('031',d):
            presence('031',d,j(d,10,4),j(d,16,2));on('031',d,j(d,10,15),('SERVER','IN'))
            if R.random()<.35:
                t=j(d,14,40);ride(t,'DOWN','031',kg('031',d));ride(t+D.timedelta(minutes=R.randint(25,45)),'UP','031',kg('031',d))
        if not leave('009',d):
            presence('009',d,j(d,6,24,4),dt(d,19,R.randint(6,11)))
            if wd==2:
                t=j(d,6,50,4);ride(t,'DOWN','009',72,'KEY');ride(t+D.timedelta(minutes=9),'UP','009',72,'KEY')
        for _ in range(R.randint(4,11)):
            goods.append((dt(d,R.choice([8,9,10,11,14,15]),R.randrange(60)),R.choice(['DOWN','UP']),R.randint(40,900)))
        if R.random()<.35:
            t=dt(d,R.randint(10,15),R.randrange(60));bar(t,'IN','QV66 KEL');bar(t+D.timedelta(minutes=R.randint(12,40)),'OUT','QV66 KEL')
    if wd not in(1,2):
        a=dt(d,18,R.randint(49,58));
        if d==V: a=dt(d,19,3)
        bar(a,'IN',CAR('040'));on('040',d,a+D.timedelta(minutes=2),('FRONT','IN'))
        z=dt(d+DAY,7,R.randint(1,9))
        if d<END: on('040',d,z-D.timedelta(minutes=2),('FRONT','OUT'));bar(z,'OUT',CAR('040'))
    d+=DAY
# --- Friday 23 October, evening
ride(dt(V,17,4),'DOWN','022',kg('022',V)); on('022',V,dt(V,17,12,31),('BENCH','IN'))
wt['017',V]=60; ride(dt(V,17,21),'DOWN','017',60); on('017',V,dt(V,17,30,8),('BENCH','IN'))
# one body, two badges
rides.append([dt(V,18,47),'UP',None,kg('022',V),'AUTO'])
on('017',V,dt(V,18,48,5),('BANK','UP'));on('022',V,dt(V,18,48,19),('BANK','UP'))
bar(dt(V,18,57,40),'OUT',CAR('017'))
bar(dt(V,20,49,12),'IN','QT17 CAB');bar(dt(V,20,52,30),'OUT','QT17 CAB');bar(dt(V,20,58,2),'OUT',CAR('022'))
# --- Saturday 24
S=V+DAY
bar(dt(S,6,48,20),'IN',CAR('022'));on('022',S,dt(S,6,52,3),('FRONT','IN'))
ride(dt(S,7,2),'DOWN','022',83);on('022',S,dt(S,7,11,40),('BENCH','IN'))
ride(dt(S,8,31),'UP','022',83);on('022',S,dt(S,8,39,22),('FRONT','OUT'));bar(dt(S,8,44,51),'OUT',CAR('022'))
bar(dt(S,23,10,33),'IN',CAR('009'))
# others at bench after five sometimes (innocent)
for ds,b in(('2026-08-13','023'),('2026-09-03','017'),('2026-09-15','023'),('2026-10-06','022'),('2026-10-13','023')):
    dd=D.date.fromisoformat(ds)
    # a late quarter hour, before last wind up is moved
    for r in rides:
        if r[2]==b and r[1]=='UP' and r[0].date()==dd and r[0].hour>=16: r[0]=dt(dd,17,R.randint(28,40))
    if b=='017':
        t=dt(dd,16,50);ride(t,'DOWN',b,kg(b,dd));ride(dt(dd,17,33),'UP',b,kg(b,dd));on(b,dd,dt(dd,17,2),('BENCH','IN'))
    else: on(b,dd,dt(dd,17,R.randint(3,12)),('BENCH','IN'))
    # push departure
    for i,e in enumerate(door):
        if e[3]==b and e[1:3]==('FRONT','OUT') and e[0].date()==dd: door[i]=(dt(dd,17,46),)+e[1:]
    for i,e in enumerate(barrier):
        if e[2]==CAR(b) and e[1]=='OUT' and e[0].date()==dd: barrier[i]=(dt(dd,17,50),)+e[1:]
# group rides into winds: same minute, same direction ride together
g=collections.OrderedDict()
for t,dr,b,k,mode in rides:
    key=(t.replace(second=0),dr,mode); g.setdefault(key,[0,[]]); g[key][0]+=k; g[key][1].append(b)
    if b: door.append((t+D.timedelta(seconds=(35+R.randrange(50)) if dr=='UP' else -R.randrange(5,58)),'BANK',dr,b))
winds=[(t,dr,'MEN',mode,k) for (t,dr,mode),(k,_) in g.items()]+[(t.replace(second=0),dr,'GOODS','AUTO',k) for t,dr,k in goods]
winds.sort(key=lambda w:(w[0]))
cut=dt(S,23,59)
i=[k for k,w in enumerate(winds) if w[0]<cut][-1]+1
SUN=S+DAY
winds[i:i]=[(dt(SUN,1,41),'DOWN','MEN','KEY',72),(dt(SUN,1,12),'UP','MEN','KEY',130)]
door.sort(); barrier.sort()
i=[k for k,b in enumerate(barrier) if b[0]<cut][-1]+1
barrier.insert(i,(dt(SUN,1,25,18),'OUT',CAR('009')))
# --- air: GMT all year
def bst(t): return t<D.datetime(2026,10,25,2) 
def utc(t): return t-D.timedelta(hours=1) if bst(t) else t
occ=[] # utc start,end,people in gallery 12
for ds in('2026-10-02','2026-10-08','2026-10-14'):
    dd=D.date.fromisoformat(ds); u=[r[0] for r in rides if r[2]=='022' and r[1]=='UP' and r[0].date()==dd][-1]
    occ.append((utc(u)-D.timedelta(minutes=48),utc(u)-D.timedelta(minutes=12),1,0))
occ+= [(D.datetime(2026,10,23,16,25),D.datetime(2026,10,23,17,30),1,0),(D.datetime(2026,10,23,16,40),D.datetime(2026,10,25,0,55),1,1)]
def air():
    out=collections.defaultdict(list); t=D.datetime(2026,10,1); end=D.datetime(2026,11,1,23,30)
    c12=428.;off={g:R.randint(-9,9) for g in range(1,15)};busy={g:0. for g in range(1,15)}
    dayf={}
    while t<=end:
        lt=t+D.timedelta(hours=1) if t<D.datetime(2026,10,25,1) else t
        work=lt.weekday()<5 and 8<=lt.hour<16 and lt.hour!=12
        if D.datetime(2026,10,25,0,50)<=t<=D.datetime(2026,10,25,1,5): tau=.6
        else: tau=8.
        n=sum(k for a,z,k,_ in occ if a<=t<z)
        c12+= (270*n-(c12-428)/tau)*.25 if tau>1 else (270*n*.2-(c12-428)*.45)
        for G in(1,2,3,4,5,6,7,8,10,11,12,13,14):
            if G<=8 or G==10:
                f=dayf.setdefault((lt.date(),G),R.uniform(15,130)); 
                if G==2: f=max(f,120)
                busy[G]+=((f if work else 0)-busy[G])*.13
                co=432+off[G]+busy[G]+R.gauss(0,3);rh=51+off[G]/6+busy[G]/90+R.gauss(0,.12);T=14.4+off[G]/40+R.gauss(0,.05)
            elif G==12: co=c12+R.gauss(0,3);rh=50.6+(c12-428)/210+R.gauss(0,.12);T=14.2+(c12-428)/1900+R.gauss(0,.05)
            elif G==11: co=5000;rh=51.;T=14.
            elif G==13: co=426+R.gauss(0,3);rh=66.+R.gauss(0,.5);T=13.8+R.gauss(0,.05)
            else: co=429+R.gauss(0,3);rh=50.2+R.gauss(0,.12);T=14.1+R.gauss(0,.05)
            out[t.date()].append(f'{t:%H:%M},{G},{T:.1f},{rh:.1f},{co:.0f}')
        t+=D.timedelta(minutes=15)
    return out
# --- bench bookings
purposes={'023':('surface clean','rehouse','flatten','condition check'),'022':('condition check','repair, minor','client viewing prep'),'017':('weigh check','scan for client','relabel')}
ini={'023':'R.S.','022':'M.T.','017':'T.O.'}
books=[]
onsite=collections.defaultdict(set)
for t,a,b_,b in door: onsite[t.date()].add(b)
rest=[b for b in B if 'rob' not in b]; d=START
while d<=V:
    if d.weekday()<5:
        for _ in range(R.choice([0,1,1,2])):
            ppl=[p for p in('023','023','022','017') if p in onsite[d]]
            if ppl:
                p=R.choice(ppl);books.append((d,f'{R.choice([10,11,14,15])}:{R.randrange(0,60,5):02d}',R.choice(rest)['id'],R.choice(purposes[p]),ini[p]))
        if d in night: books.append((d,'17:%02d'%R.randrange(0,20,5),night[d]['id'],'condition check',''))
    d+=DAY
books.sort()
def write(root):
    W=lambda p,rows:(os.makedirs(os.path.dirname(f'{root}/{p}'),exist_ok=True),open(f'{root}/{p}','w').write('\n'.join(rows)+'\n'))
    WH='wind,date,time,dir,class,mode,load_kg'
    n=60218;bym=collections.defaultdict(list)
    for t,dr,c,m,k in winds:
        n+=1;bym[f'{t:%Y-%m}'].append(f'{n},{t:%Y-%m-%d},{t:%H:%M},{dr},{c},{m},{k}')
    for m,r in bym.items(): W(f'machines/winder/{m}.csv',[WH]+r)
    for dd,r in air().items(): W(f'machines/air/{dd}.csv',['time,gallery,temp_c,rh_pct,co2_ppm']+r)
    bm=collections.defaultdict(list)
    for t,dr,p in barrier: bm[f'{t:%Y-%m}'].append(f'{t:%Y-%m-%d %H:%M:%S}  {dr:<3}  {p}')
    for m,r in bm.items(): W(f'machines/barrier/{m}.log',r)
    W('machines/barrier/plates.csv',['plate,registered_to']+[f'{v[2]},{v[0]}' for v in PEOPLE.values() if v[2]]+['QV66 KEL,Kell & Daughter (van)'])
    for snap in('2026-10-18','2026-10-25','2026-11-01'):
        lim=dt(D.date.fromisoformat(snap),23,30,0); s=f'office/{snap}'
        dm=collections.defaultdict(list)
        for t,a,b_,b in door:
            if t>lim: continue
            if snap=='2026-11-01' and t.date()==S and b=='022': b='031'
            dm[f'{t:%Y-%m}'].append(f'{t:%Y-%m-%d %H:%M:%S}  {a:<6}  {b_:<4}  {b}')
        for m,r in dm.items(): 
            if m!='2026-11' : W(f'{s}/door-{m}.log',r)
            else: W(f'{s}/door-{m}.log',r)
        W(f'{s}/badges.csv',['badge,name,role']+[f'{k},{v[0]},{v[1]}' for k,v in PEOPLE.items()])
        W(f'{s}/bench-bookings.csv',['date,time,box,purpose,initials']+[f'{a},{b},{c},{p},{(i or ("T.O." if snap=="2026-11-01" else ""))}' for a,b,c,p,i in books if dt(a,0)<=lim])
        q=random.Random(5);rows=[]
        for b in B:
            jl=b['kg']-q.uniform(.03,.14);oc=jl+q.uniform(-.03,.03)+b.get('drift',0)+b.get('legit',0)
            r=f"{b['id']},{b['shelf']},{b['kg']:.2f},{jl:.2f}"
            rows.append(r+(f',{oc:.2f}' if snap=='2026-10-25' else ''))
        W(f'{s}/weighings.csv',['box,shelf,intake_kg,2026_07_kg'+(',2026_10_kg' if snap=='2026-10-25' else '')]+rows)
        pc=[l for l in PETTY if l[0]<=snap]
        W(f'{s}/petty-cash.csv',['date,item,amount,initials']+[','.join(l) for l in pc])
PETTY=[l.split('|') for l in '''2026-08-03|Milk, tea, 1 malt loaf|7.85|G.P.
2026-08-05|Padlock, brass, 50mm|11.99|M.T.
2026-08-07|Rock salt? (query: we own a mine) - returned to shop|0.00|C.B.
2026-08-14|Blotting paper, 200 sheets|18.40|R.S.
2026-08-21|Milk, tea|5.10|C.B.
2026-08-28|Wasp trap|6.50|J.U.
2026-09-04|Replacement wasp trap|6.50|J.U.
2026-09-11|Grease, rope, 5 kg|31.20|D.V.
2026-09-18|Milk, tea, biscuits (plain, by vote)|9.45|S.R.
2026-09-25|Card, leaving, for wasps|1.99|J.U.
2026-10-02|Bin bags, heavy, 1 roll|4.25|M.T.
2026-10-09|Batteries, AA|8.00|T.O.
2026-10-16|Milk, tea|5.10|C.B.
2026-10-20|Lamp bulbs, winding house, 2|7.60|D.V.
2026-10-24|Padlock, brass, 50mm|11.99|D.V.
2026-10-29|Milk, tea, 1 malt loaf|7.85|G.P.'''.split('\n')]
if __name__=='__main__':
    import shutil;shutil.rmtree('t',ignore_errors=True);write('t')
