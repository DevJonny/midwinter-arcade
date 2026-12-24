import json,re
from wordfreq import zipf_frequency as z
W=set()
for d in('english','british'):
  for n in(10,20,35,40,50,55,60):
    W|=set(json.load(open(f'wl/package/{d}-words-{n}.json')))
W={w for w in W if re.fullmatch('[a-z]+',w)}
AZ='abcdefghijklmnopqrstuvwxyz'
def ins(w):
  s={}
  for i in range(len(w)+1):
    for c in AZ:
      v=w[:i]+c+w[i:]
      if v in W: s[v]=c
  return s
if __name__=='__main__':
  # pair list: common full word whose deletion is a common word
  from collections import defaultdict
  D=defaultdict(set)
  for v in W:
    if z(v,'en')<3.0 or len(v)<4: continue
    for i in range(len(v)):
      u=v[:i]+v[i+1:]
      if u in W and z(u,'en')>=3.0 and len(u)>2:
        # skip trivial plural/ed
        if v[i]=='s' and i==len(v)-1: continue
        if v[i] in'rd' and i==len(v)-1 and u.endswith('e'):continue
        D[v[i]].add((v,u))
  for c in AZ: print(c,len(D[c]),' '.join(f'{a}>{b}' for a,b in sorted(D[c])))
