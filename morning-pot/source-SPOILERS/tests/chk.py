import sys,re,glob,json,os
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','words'));sys.path.insert(0,'.')
from lex import W,ins,z
from collections import Counter
def parse(l):
  l=l.strip(); m=re.findall(r"([A-Za-z]+)/([A-Za-z]+)",l)
  if len(m)!=1: raise Exception('FORMAT')
  a,b=m[0]; A,B=a.lower(),b.lower()
  c=[i for i in range(len(B)) if B[:i]+B[i+1:]==A]
  if not c: raise Exception('NOTDEL')
  if A not in W or B not in W: raise Exception('NOTWORD')
  # position: last of a run
  i=c[0]
  toks=re.sub(r"[A-Za-z]+/([A-Za-z]+)",r"\1",l).split()
  # word index
  wi=[k for k,t in enumerate(l.split()) if '/' in t][0]
  return dict(t=re.sub(r"[A-Za-z]+/([A-Za-z]+)",r"\1",l),w=wi,L=B[i],i=i,m=A,f=B)
if __name__=='__main__':
  out=[];C=Counter();P=Counter()
  for f in sorted(glob.glob('../src/words/?.txt')):
    for l in open(f):
      try:h=parse(l)
      except Exception as e: print(e,f[-5],l.strip());continue
      if h['L']!=f[-5]:print('LETTER',f[-5],l.strip())
      out.append(h);C[h['L']]+=1;P[(h['m'],h['f'])]+=1
      if z(h['m'],'en')<3:print('RARE',h['m'],l.strip())
      if len(h['t'])>54:print('LONG',len(h['t']),h['t'])
  print(len(out),C.most_common());print([p for p in P if P[p]>1])
  json.dump(out,open('bank.json','w'))
