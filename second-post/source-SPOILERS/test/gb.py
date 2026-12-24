import ctypes as C, os, numpy as np
from PIL import Image
H=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); L=C.CDLL(H+'/build/emu.so'); L.emu_new.restype=C.c_void_p; L.emu_px.restype=C.POINTER(C.c_uint32)
K=dict(R=1,L=2,U=4,D=8,A=16,B=32,SEL=64,START=128)
SYM={}
for l in open(H+'/build/second-post.sym'):
    if l[0]!=';' and ' ' in l: a,n=l.split()[:2]; SYM[n]=int(a.split(':')[1],16)
BOOT=os.path.expanduser('~/w/SameBoy/build/bin/BootROMs/')
class GB:
    def __init__(s,rate=0,model=0,rom=H+'/build/second-post.gb'):
        s.g=C.c_void_p(L.emu_new(rom.encode(),(BOOT+['dmg_boot.bin','cgb_boot.bin','mgb_boot.bin'][model]).encode(),model,rate)); s.n=0; s.film=None; s.log=[]
    def run(s,n=1,keys=''):
        k=sum(K[x] for x in keys.split('+') if x)
        for _ in range(n):
            L.emu_frames(s.g,k,1); s.n+=1; s.log.append(k)
            if s.film: s.film(s)
    def press(s,k,hold=3,gap=3): s.run(hold,k); s.run(gap)
    def r(s,n,o=0): return L.emu_read(s.g,(SYM[n] if isinstance(n,str) else n)+o)
    def flag(s,f): return s.r('wFlags',FL.index(f))
    def poke(s,n,v,o=0): L.emu_poke(s.g,(SYM[n] if isinstance(n,str) else n)+o,v)
    def grey(s): return (np.ctypeslib.as_array(L.emu_px(),(256*224,))[:160*144].reshape(144,160)&255).astype(np.uint8)
    def shades(s): return np.digitize(s.grey(),[43,128,213][::1])     # 3 = white
    def shot(s,p=None,k=3):
        P=np.array([[8,24,32],[52,104,86],[136,192,112],[224,248,208]],np.uint8); i=Image.fromarray(P[s.shades()]).resize((160*k,144*k),0)
        if p: i.save(p)
        return i
    def blocked(s):
        a,b=C.c_int(),C.c_int(); return L.emu_blocked(C.byref(a),C.byref(b)),hex(a.value),hex(b.value)
    def audio(s):
        p=C.POINTER(C.c_short)(); n=L.emu_audio(C.byref(p)); return np.ctypeslib.as_array(p,(n,)).reshape(-1,2).copy() if n else np.zeros((0,2),np.int16)
    def save(s): 
        n=L.emu_state(s.g,None); b=C.create_string_buffer(n); L.emu_state(s.g,b); return b
    def load(s,b): L.emu_unstate(s.g,b,len(b))
import re
FL=[m.group(1) for m in re.finditer(r'DEF F_(\w+) EQU',open(H+'/build/names.inc').read())]
def sheet(ims,cols,p):
    w,h=ims[0].size; S=Image.new('RGB',(cols*(w+6),-(-len(ims)//cols)*(h+6)),(200,60,60))
    for i,m in enumerate(ims): S.paste(m,(i%cols*(w+6),i//cols*(h+6)))
    S.save(p)
