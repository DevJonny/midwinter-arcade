# Builds ../data.json: one puzzle a day, each bank headline used at most once.
import json,random,re,os,sys,datetime as dt
from collections import defaultdict
here=os.path.dirname(os.path.abspath(__file__));os.chdir(here+'/words')
def parse(l,extra=False):
  m=re.search(r"([A-Za-z]+)/([A-Za-z]+)",l);a,b=m.groups()
  lo,sh=(a,b) if len(a)>len(b) else (b,a)
  i=[k for k in range(len(lo)) if (lo[:k]+lo[k+1:]).lower()==sh.lower()][0]
  return dict(t=l[:m.start()]+b+l[m.end():],s=m.start(),a=a,b=b,i=i,L=lo[i].lower())
STOP=set('the a an of to in on for by at with his her its is are was as and from after over up out he she it no not all has be too own one into off under new old loses lost finds found says two their very who will'.split())
def keys(t): return {re.sub("'s$|s$",'',w) for w in re.findall(r"[a-z']+",t.lower()) if w not in STOP and len(w)>2}
bank=defaultdict(list);pairs={}
for c in 'abcdefghiklmnoprstuvwy':
  for l in open(c+'.txt'): bank[c].append(parse(l.strip()))
special={};d=None
for l in open('special.txt'):
  l=l.strip()
  if re.match(r'\d{4}-',l): d=l;special[d]=[]
  elif l: special[d].append(parse(l))
used={(h['a'],h['b']) for v in special.values() for h in v}
for c in bank: bank[c]=[h for h in bank[c] if (h['a'],h['b']) not in used and 'Christmas' not in h['t'] and 'flocks by night' not in h['t']]
fixed={p[0]:p[1:] for p in (l.strip().split('|') for l in open('fixed.txt'))}
finals=[l.strip().split('|') for l in open('finals.txt')]
sund=[l.strip().split('|') for l in open('sundays.txt')]
# Favourites are used before the rest; the duller ones only if a letter runs short.
STAR=set('''s:bras s:wine s:witch s:tools s:peaking s:napping s:batman s:hut s:hell s:mug s:pots s:bat s:tart s:hip s:miles s:even s:coat s:cat s:net t:posing t:art t:sand t:sing t:ram t:urn t:surgeon t:meal t:pans t:asses t:rabbi t:immoral t:reason t:hugs t:error t:axes
y:robber y:slipper y:potter y:sill y:lad y:sting y:part y:pit y:ears y:water y:bull y:arm y:sleep h:treat h:arm h:coral h:elm h:eat h:sock h:copper h:cat h:peasant h:save h:unarmed h:toot h:trough h:otter g:nude g:rave g:hosts g:sin g:brides g:sons g:litter g:bare f:brie f:rat f:lawless f:eels f:lying f:scar f:bee
e:cod e:lap e:con e:rally e:wag e:skis e:cloths e:hop e:stag e:plant d:fun d:power d:war d:bear d:arts d:ban d:gran d:rink d:brie d:ear d:crow b:brie b:owl b:owls b:ark b:ill b:one b:rain b:ears b:leak b:eaten c:lose c:lock c:law c:hips c:tat c:over c:old c:oven c:fat c:raft o:pen o:bring o:salon o:range o:vices o:muse o:nun o:log o:hover o:curse o:cell p:insect p:eel p:ark p:layers p:sin p:rose p:pie p:gas p:rank p:roof p:ink w:hip w:layer w:sing w:inner w:asp w:hole w:tins w:eight w:rapper u:men u:dress u:gilt u:poplar u:purse u:debt u:site u:action u:prod l:pants l:word l:spits l:beach l:grow l:taking l:fats l:ace r:rule r:stain r:lager r:tout r:cop r:cow r:cash r:tied r:toll r:steak r:hose r:mash
a:verse a:steroid a:pizza a:herd a:insulted a:gents a:chin a:ward a:lunch a:best n:sow n:law n:widow n:crow n:wig n:arrow n:price n:mice n:diner i:far i:plot i:nose i:water i:apples i:pants i:chefs i:sad i:stars i:rot i:movies i:clam k:lies k:money k:plan k:booing k:boo k:pie k:loo k:thin k:wee m:tea m:tie m:cries m:ash m:arrow m:loo m:arch m:sell m:ark'''.split())
DULL=set('l:caste a:bet n:sag e:fast e:tap e:slid i:gong n:set a:stem a:pins a:rid e:spin e:pan t:sore f:old m:pup l:cue l:food c:path e:scrap r:pea r:spot k:doc l:tool l:back a:rep o:pal o:fund o:string t:high e:final t:ape t:angle s:kill s:cream g:ate g:lobe g:round p:lace p:late p:ump c:scare b:timer b:order'.split())
def taste(c,h):
  k=c+':'+h['a'].lower();return -7 if k in STAR else 7 if k in DULL else 0
R=random.Random(int(sys.argv[1]) if len(sys.argv)>1 else 7)
R.shuffle(finals)
JAN=[f for f in finals if f[0]=='SNOWMAN'];finals=[f for f in finals if f[0]!='SNOWMAN']
for c in bank:R.shuffle(bank[c])
start=dt.date(2026,12,24);N=123;days=[]
fi=iter(finals);si=iter(sund)
for n in range(N):
  D=start+dt.timedelta(n);k=D.isoformat()
  if k in fixed:w,h=fixed[k]
  elif D.weekday()==6:w,h=next(si)
  elif k=='2027-01-12':w,h=JAN[0]
  else:w,h=next(fi)
  days.append(dict(d=k,w=w,h=h))
recent=[]
for D in days:
  if D['d'] in special: L=special[D['d']]
  else:
    L=[];K=keys(D['h'])|{D['w'].lower()}
    near=set().union(*recent[-3:]) if recent else set()
    for c in D['w'].lower():
      best=min(bank[c],key=lambda h:(taste(c,h)+15*len(keys(h['t'])&K)+10*(h['a'].lower() in K)+20*any(h['b'].lower()==w or h['a'].lower()==w for w in [D['w'].lower()])+2*len(keys(h['t'])&near)))
      if keys(best['t'])&K:print('clash',D['d'],best['t'],keys(best['t'])&K)
      bank[c].remove(best);L.append(best);K|=keys(best['t'])|{best['a'].lower()}
    R.shuffle(L)
  assert sorted(x['L'] for x in L)==sorted(D['w'].lower()),D
  D['q']=L;recent.append(set().union(*[keys(x['t']) for x in L]))
json.dump(days,open('../data.json','w'),separators=(',',':'))
json.dump([h for c in bank for h in bank[c]],open('../spare.json','w'))
for D in days:
  print(D['d'],D['w'],'|',D['h'])
  for x in D['q']:print('   ',x['L'],x['t'][:x['s']]+x['a'].upper()+'['+x['b']+']'+x['t'][x['s']+len(x['b']):])
