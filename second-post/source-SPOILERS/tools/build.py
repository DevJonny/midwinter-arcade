"""Turns the pictures, rooms, words and tunes into data the assembler can include."""
import sys; sys.path.insert(0,'tools')
import numpy as np, art, rooms, font, text, music, pics, os
from rooms import R,FLAGS,NPC,ACT,BYFLAG,paint,grid,coll
def tile(a):
    o=[]
    for r in a:
        lo=hi=0
        for i,v in enumerate(r): lo|=(int(v)&1)<<(7-i); hi|=(int(v)>>1)<<(7-i)
        o+=[lo,hi]
    return bytes(o)
def db(b,n=20): return '\n'.join(' db '+','.join(map(str,b[i:i+n])) for i in range(0,len(b),n))+'\n'
def spr16(a):
    """16x16 drawing to four tiles, left column then right, for 8x16 objects"""
    b=np.where(a<0,0,np.where(a==0,1,np.where(a==1,1,a)))      # white and light both use colour 1
    return b''.join(tile(b[y:y+8,x:x+8]) for x in(0,8) for y in(0,8))
class Tiles:
    def __init__(s): s.t=[];s.ix={}
    def map(s,im):
        o=[]
        for y in range(0,im.shape[0],8):
            for x in range(0,160,8):
                k=tile(im[y:y+8,x:x+8])
                if k not in s.ix: s.ix[k]=len(s.t); s.t.append(k)
                o.append(s.ix[k])
        return o
SPR=['OAKE','GARRICK','IVO','IRIS','CRAKE','DOG']
out=[]; W=out.append
W('INCLUDE "src/defs.inc"')
flagdefs=[]
D_=['IF !DEF(F_ALWAYS)']+[f'DEF F_{f} EQU {i}' for i,f in enumerate(FLAGS)]
names=list(R)
D_+=[f'DEF ROOM_{n} EQU {i}' for i,n in enumerate(names)]+['ENDC']
sizes={}
fid=lambda f:FLAGS.index(f)
for n in names:
    T=Tiles(); r=R[n]; base={l:T.map(paint(n,l)) for l in 'LD'}; cb={l:coll(grid(n,l,())) for l in 'LD'}
    patches=[]
    for f in BYFLAG[n]:
        # what this flag changes, given the ones listed before it are already set
        prev=BYFLAG[n][:BYFLAG[n].index(f)]
        need=[f]
        for l in 'LD':
            pre=[q for q in prev]
            a,b=paint(n,l,()),paint(n,l,(f,)+(('DRAINED',) if f=='RING' else ())); 
            if f=='RING': a=paint(n,l,('DRAINED',))
            ga=coll(grid(n,l,('DRAINED',) if f=='RING' else ())); gb=coll(grid(n,l,(f,)+(('DRAINED',) if f=='RING' else ())))
            if f=='END' and n=='POND': a,b=paint(n,l,('DRAINED','RING')),paint(n,l,('DRAINED','RING','END'))
            ma,mb=T.map(a),T.map(b)
            for c in range(80):
                x,y=c%10*2,c//10*2; ix=[y*20+x,y*20+x+1,y*20+20+x,y*20+21+x]
                ta,tb=[ma[i] for i in ix],[mb[i] for i in ix]
                if ta!=tb or ga[c]!=gb[c]: patches.append([fid(f),1 if l=='L' else 0,c,gb[c]]+tb)
    assert len(T.t)<=228,(n,len(T.t)); sizes[n]=len(T.t)
    us=[]; 
    for q in NPC.get(n,[]):
        if q[0] not in us: us.append(q[0])
    W(f'SECTION "Room {n}", ROMX\nRoom_{n}::')
    nb=[names.index(q) if q else 255 for q in r['nb']]
    song={'MILL':1,'SMITHY':1,'YARD':2,'CHURCH':2}.get(n,0)
    bl=[y*10+x for x,y in r.get('blocks',[])]; bl=(bl+[255,255])[:2]
    W(f' db {len(T.t)}\n dw .tiles,.name,.npc,.patch,.act\n db {",".join(map(str,nb))}\n db {song}\n db {bl[0]},{bl[1]}')
    W(f' db {len(us)},{",".join(str(SPR.index(u)) for u in (us+["OAKE"]*6)[:6])}')
    W('.maps'); W(db(base['D'])+db(base['L'])+db(cb['D'])+db(cb['L']))
    W('.name'+db(text.one(r['title'])))
    W('.npc')
    for s_,(x,y),l,a,b in NPC.get(n,[]): W(f' db {us.index(s_)},{y*10+x},{int(l=="L")},{fid(a)},{fid(b)}')
    W(' db 255\n.patch'); 
    for p in patches: W(' db '+','.join(map(str,p)))
    W(' db 255\n.act')
    for l,(x,y),a,b,h in ACT[n]:
        W(f' db {int(l=="L")},{y*10+x},{fid(a)},{fid(b)},{int(h[0]=="C")}\n dw {"Txt" if h[0]=="T" else "Do"}{h[2:]}')
    W(' db 255\n.tiles'); W(db(b''.join(T.t),16))
    W('; '+n+f' {len(T.t)} tiles, {len(patches)} patches')
W('SECTION "Room table", ROM0\nRoomTable::'); 
for n in names: W(f' db BANK(Room_{n})\n dw Room_{n}')
for n,im in(('Title',pics.title()),('Lake',pics.lake())):
    T=Tiles(); m=T.map(im); W(f'SECTION "Pic {n}", ROMX\nPic{n}:: db {len(T.t)}\n{db(m)}{db(b"".join(T.t),16)}'); sizes[n]=len(T.t)
W('SECTION "Sprites", ROMX\nSprPlayer::'); 
W(db(b''.join(spr16(getattr(art,k)) for k in('P_D0','P_D1','P_U0','P_U1','P_S0','P_S1')),16))
W('SprBlock::'); W(db(spr16(art.BLOCK)+spr16(art.SUNK),16))
fl=np.zeros((8,8),np.int8); fl[2:4,3:5]=1; W('SprFlake::'); W(db(tile(fl)))
W('SprNPC::'); W(db(b''.join(spr16(getattr(art,k)) for k in SPR),16))
# the bar at the bottom: black with light drawing
def hud(rows): 
    return tile(np.array([[{'#':0,'+':1,'-':2,' ':3}[c] for c in l.ljust(8)] for l in rows]))
W('HudTiles::')
full=lambda v:tile(np.full((8,8),v))
bt=np.full((8,8),3);bt[1]=1; wt=np.zeros((8,8),int);wt[0]=3;wt[2]=2
ar=['','','######  ','#######','  ####',' ','','']; ar=['        ','        ',' #####  ','  ###   ','   #    ','        ','        ','        ']
arw=np.where(np.array([list(r) for r in ar])=='#',3,0)
W(db(full(3)+full(0)+tile(bt)+tile(wt)+hud(ar)+tile(arw),16))
W(db(hud(['        ','####### ','#-###-# ','##-#-## ','###-### ','####### ','        ','        '])+hud(['        ','------- ','-     - ','-     - ','-     - ','------- ','        ','        ']),16))
LON=['      ####      ','     #    #     ','     #    #     ','    ########    ','     ######     ','    #+####+#    ','    #+####+#    ','   ##+####+##   ','   #++####++#   ','   #+######+#   ','   #+######+#   ','   #+######+#   ','   ##++##++##   ','    ########    ','   ##########   ','                ']
LOF=['      ----      ','     -    -     ','     -    -     ','    --------    ','     ------     ','    -      -    ','    -      -    ','   --      --   ','   -        -   ','   -   --   -   ','   -   --   -   ','   -        -   ','   --      --   ','    --------    ','   ----------   ','                ']
for g in(LON,LOF): W(db(b''.join(hud([r[x:x+8] for r in g[y:y+8]]) for y in(0,8) for x in(0,8)),16))
W('HudItems::'); W(' ds 64,$FF')
for k in('acorn','bone','key','ring','rope'):
    a=art.ICONS[k] if k!='ring' else rooms.PARCEL
    b=np.where(a<0,3,np.where(a==3,2,np.where(a==2,1,0)))
    W(db(b''.join(tile(b[y:y+8,x:x+8]) for y in(0,8) for x in(0,8)),16))
W('SECTION "Font", ROM0\nFont::'); W(db(font.data(),16))
W('SECTION "Words", ROMX\nTextBank::')
for k in text.T: W(f'Txt{k}::'); W(db(text.enc(k)))
for k,s in(('Start','Press START'),('Cont','START: carry on   SELECT: anew'),('Fin','Press START')): W(f'Txt{k}::'); W(db(text.one(s)))
W(music.asm())
# half-widths of the round of light, for each radius (in half tiles) and distance in tiles
import math
W('SECTION "Disc", ROM0, ALIGN[8]\nDiscTable::')
for r in range(27):
    W(' db '+','.join(str(int(round(math.sqrt(max(0,r*r-(d+.5)**2))))) if d<r else '0' for d in range(16)))
os.makedirs('build',exist_ok=True); open('build/names.inc','w').write('\n'.join(D_)+'\n'); open('build/data.asm','w').write('\n'.join(out)+'\n'); print(sizes)
