import sys;sys.path.insert(0,'tools')
import art,numpy as np
from PIL import Image
for b in art.BAD: print(b[1],b[2],repr(b[3]))
its=[(n,getattr(art,n)) for n in dir(art) if isinstance(getattr(art,n),np.ndarray)]+list(art.ICONS.items())+[('pine',art.pine(0)),('wheel',art.wheel(0)),('tv0',art.trunkv(0,1,0)),('tv',art.trunkv(0,0,0)),('tv2',art.trunkv(0,0,1)),('th0',art.trunkh(0)),('th1',art.trunkh(1)),('th2',art.trunkh(2))]
W=14*20;im=np.zeros((((len(its)+13)//14)*36*2,W),np.int8)
half=im.shape[0]//2; im[half:]=2
print([n for n,_ in its])
for k,(n,a) in enumerate(its):
    x,y=(k%14)*20+2,(k//14)*36+2
    art.paste(im,a,x,y); art.paste(im,art.night(a) if not n in('D',) else a,x,half+y)
P=np.array([[224,248,208],[136,192,112],[52,104,86],[8,24,32]],np.uint8)
Image.fromarray(P[im]).resize((W*4,im.shape[0]*4),0).save('/tmp/sheet.png')
