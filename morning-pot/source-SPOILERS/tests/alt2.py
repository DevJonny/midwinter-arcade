import json,re
from lex import ins,z
S=set('the a an of to in on for by at with his her its is are was as and from after over up out he she it no not all has be too own one into'.split())
for h in json.load(open('bank.json')):
  o=[]
  for k,t in enumerate(h['t'].split()):
    if k==h['w']:continue
    t=re.sub("'s$",'',t.lower());t=re.sub('[^a-z]','',t)
    if t in S or len(t)<2:continue
    a=[v for v in ins(t) if z(v,'en')>=3.9 and v not in(t+'s',t+'d',t+'r')]
    if a:o.append(t+'>'+','.join(a))
  if o:
    w=h['t'].split();w[h['w']]=h['m'].upper();print(' '.join(w),'|',' '.join(o))
