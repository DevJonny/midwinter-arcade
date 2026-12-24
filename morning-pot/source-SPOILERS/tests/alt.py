import json
from lex import ins,z
for h in json.load(open('bank.json')):
  a=[v for v in ins(h['m']) if v!=h['f'] and z(v,'en')>=3.0]
  if a:
    w=h['t'].split(); w[h['w']]=h['m'].upper(); print(' '.join(w),'|',h['f'],'|',' '.join(sorted(a,key=lambda v:-z(v,'en'))[:14]))
