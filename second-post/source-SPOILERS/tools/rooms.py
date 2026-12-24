"""The village: nine rooms, each seen twice. L = by lantern (then), D = in the dark (now).
Collision: 0 open, 1 solid, 2 water. Everything here is turned into src-ready data by build.py."""
import sys; sys.path.insert(0,'tools')
import numpy as np, random
import art; from art import *
NIGHT2=(1,2,2,3)
OBJ={'T':'pine','#':STONEWALL,'h':HEDGE,'f':FENCE,'b':BARREL,'l':LOGS,'d':DRIFT,'r':RUBBLE,'g':GRAVE,'+':CROSS,'s':SIGN,'w':WELL,
 'n':SNOWMAN,'p':PLOT,'m':MOUND,'y':YEW,'c':CART,'k':LINE,'G':GATEB,'O':GATEO,'S':STONE,'B':BENCH,'v':SPROUT}
SOLID=set('$123T#hfbldrg+swnpmyckGSBvXZ')      # X: part of a building, Z: solid with nothing drawn
# flags. A room is painted once plain, then once for each flag that changes it.
FLAGS=['ALWAYS','NEVER','OAKE','GARRICK','IVO','IRIS','CRAKE','ACORN','PLANTED','BONE','DOGFED','KEY','CHURCH_OPEN','DRAINED','RING','RINGED','ROPE','SIXTH','RUNG','END','TOLDLAMP','TOLDSOLID','MET','DONE']
R={}
def room(name,**k): k['name']=name; R[name]=k
# neighbours N S W E
room('GATE',title='The Lane',nb=(None,None,None,'GREEN'),
 L="""TTTTTTTTTT
T..T..#..T
T.....#..T
T.s...#...
T:::::G:::
T.....#..T
T..T..#..T
TTTTTTTTTT""",
 D="""TTTTTTTTTT
T..1..#..T
T..2..#d.T
T.s2..#...
T::2::O:::
T..2..#..T
T..3..#..T
TTTTTTTTTT""")
room('GREEN',title='Kindlemere Green',nb=('YARD','LANE','GATE','BROOK'),
 L="""XXXX:#XXXX
XXXXG#XXXX
XXXX:.XXXX
..::::::..
::::::::::
T.w.:...T.
T...:....T
TTTT:TTTTT""",
 D="""XXXX:#XXXX
XXXXG#XXXX
XXXX:.XXXX
..::::::..
::::::::::
T.w.:...T.
T...:....T
TTTT:TTTTT""")
room('BROOK',title='The Brook',nb=(None,None,'GREEN','MILL'),
 L="""TTTT.~~TTT
T....~~..T
T....~~..T
T....~~..T
::::p~~:::
T..n.~~..T
TT...~~.TT
TTTT.~~TTT""",
 D="""TTTT.~~TTT
T....~~d.T
Td...~~..T
T....~~..T
::::p~~:::
T..n.~~..T
TT..d~~.TT
TTTT.~~TTT""")
room('MILL',title='Thwaite Mill',nb=(None,'POND','BROOK',None),
 L="""####XXXXXX
#....XXXXX
#...~~...#
#...~~~~~#
.::.h.b.~#
#:...h..~#
#:b.....~#
#::#######""",
 D="""####XXXXXX
#....XXXXX
#.r.~~...#
#...~~~~~#
.:d.....~#
#:.d.rr.~#
#:.r..d.~#
#::#######""", blocks=[(3,4),(2,5)])
room('POND',title="Pell's Pond",nb=('MILL',None,None,None),
 L="""#::##XXXX#
#::.#XXXX#
#:..#XXXX#
#:..h.::.#
#:.~~~~~:#
#:.~~~~~:#
#::::b:::#
##########""",
 D="""#::##XXXX#
#::.#XXXX#
#:..#XXXX#
#:..d.::.#
#:.~~~~~:#
#:.~~~~~:#
#::::::d:#
##########""")
room('LANE',title='Dog Lane',nb=('GREEN',None,None,'SMITHY'),
 L="""####:#####
#...:.#TTT
#..T:.#TTT
####:.#..T
#..#::::::
#..O:.#..T
#p.#..#.TT
##########""",
 D="""####:#####
#d..:.#TTT
#..T:.#TTT
####:.#..T
#..#::r:::
#..d:.#..T
#m.#..#dTT
##########""")
room('SMITHY',title="Garrick's Forge",nb=(None,None,'LANE',None),
 L="""###XXXXXX#
#...XXXXX#
#...#....#
#....#~~~~
::.b....~#
#....l..~#
#.......~#
##########""",
 D="""###XXXXXX#
#...XXXXX#
#...#....#
#....#~~~~
::..r...~#
#.d.....~#
#.......~#
##########""", blocks=[(2,4)])
room('YARD',title='The Churchyard',nb=('CHURCH','GREEN',None,None),
 L="""####:#####
#...h..y.#
#.h.g.g..#
#..g.h.hy#
#..h..g..#
#...h..g.#
#..g.h.h.#
####:#####""",
 D="""####:#####
#...dd...#
#g...r.g.#
#.d.+...g#
#..+...gdr
#...d.g..#
#....r...#
####:#####""")
room('CHURCH',title="St Osyth's",nb=(None,'YARD',None,None),
 L="""##XXXXXX##
TXXXXXXXXT
TXXXXXXXXT
TXXXXXXXXT
T...::...T
T.g..:.g.T
T....:+..T
#####:####""",
 D="""##XXXXXX##
TXXXXXXXXT
TXXXXXXXXT
TXXXXXXXXT
Td..::...T
T.g..:.g.T
T.+..:+.dT
#####:####""")
# the churchyard is exactly the pair of mazes the search found
Y2="""####G.####
#...#..#.#
#.#.#.#..#
#..#.#..##
#..#..#..#
#...#..#.#
#..#.#.#.#
####S.####""".split('\n')
Y1="""####G.####
#...##...#
##...#.#.#
#.#...#..#
#..#...###
#...#.#..#
#....#...#
####S.####""".split('\n')
def yard():
    rnd=random.Random(4); L=[list('#####:####')]; D=[list('#####:####')]
    for y in range(1,7):
        l=['#'];d=['#']
        for x in range(1,9):
            a,b=Y1[y][x]=='#',Y2[y][x]=='#'
            if a and b: l.append('g');d.append('g')
            else:
                l.append(rnd.choice('hhy') if a else '.')
                d.append(('d' if x==5 else rnd.choice('dr+S')) if b else '.')
        L.append(l+['#']);D.append(d+['#'])
    L.append(list('####:#####'));D.append(list('####:#####'))
    R['YARD']['L']='\n'.join(map(''.join,L));R['YARD']['D']='\n'.join(map(''.join,D))
yard()

def grid(name,layer,flags):
    g=[list(l) for l in R[name][layer].split('\n')]
    assert len(g)==8 and all(len(r)==10 for r in g),(name,layer,[len(r) for r in g])
    def put(x,y,c): g[y][x]=c
    f=flags
    if name=='GREEN':
        if 'CHURCH_OPEN' in f: put(4,1,'O')
        if layer=='D' and 'IRIS' in f and 'RINGED' in f: put(8,5,'T')
        if layer=='D' and 'RINGED' in f: put(6,5,'B')
        if 'END' in f and layer=='D': put(8,3,'.'); put(1,6,'.'); put(7,6,'.')
    if name=='BROOK' and 'PLANTED' in f:
        if layer=='L': put(4,4,'v')
        else:
            for i,c in zip(range(4,8),'6778'): put(i,4,c)
    if name=='POND' and 'DRAINED' in f and layer=='D':
        for y in(4,5):
            for x in range(3,8): put(x,y,'%')
        if 'RING' not in f: put(5,5,'$')
    if name=='LANE':
        if layer=='D':
            if 'BONE' in f: put(1,6,'p')
            if 'DOGFED' in f: put(5,6,'S')
    if name=='SMITHY' and 'GARRICK' in f:
        put(6,3,'='); 
        for x,y in((2,4),(3,4),(4,4),(5,4),(6,4)): put(x,y,'.')
    if name=='MILL' and 'IVO' in f:
        put(6,3,'=')
        for x in range(1,7): put(x,4,':')
    if name=='YARD' and 'END' in f and layer=='D':
        for y in range(1,7): put(5,y,':')
        put(4,6,':')
    if name=='CHURCH' and 'END' in f and layer=='D': put(1,4,'.')
    return g
def coll(g):
    o=[]
    for r in g:
        for c in r: o.append(2 if c=='~' else 1 if c in SOLID else 0)
    return o
def paint(name,layer,flags=()):
    d=layer=='D'; g=grid(name,layer,flags); st=layer
    if d and 'END' in flags: st='E'
    im=np.zeros((128,160),np.int8)
    rnd=random.Random(name)
    GT=GD if d else GL
    for j in range(16):
        for i in range(20):
            im[j*8:j*8+8,i*8:i*8+8]=GT[rnd.choice((0,0,0,1,0,2))]
    cells=lambda s:{(x,y) for y in range(8) for x in range(10) if g[y][x] in s}
    plain=cells(SOLID-set('X123$'))
    for x,y in plain: rect(im,x*16,y*16,16,16,2 if d else 0)
    cobble(im,cells(':GO6p') if name!='LANE' else cells(':GO'),d)
    if cells('~'): water(im,cells('~=7')|({(6,4),(5,4)} if name=='BROOK' and 'PLANTED' in flags else set()),d)
    if cells('%$'): water(im,cells('%$'),d,dry=True)
    if name=='LANE' and d: rect(im,96,64,16,16,2)
    N=lambda a,m=NIGHT: remap(a,m) if d else a
    # buildings first, then things standing in front of them
    if name=='GREEN':
        building(im,0,0,64,48,st,(4,44),24,chim=(48,),seed=2)
        hang(im,26,16,d,'post')
        building(im,96,0,64,48,st,(4,44),24,chim=(48,),seed=2)
        hang(im,122,16,d,'inn')
    if name=='MILL':
        building(im,72,0,88,32,st,(24,48,72),None,roof=.42,chim=(),timber=False,seed=4)
        art.paste(im,art.wheel(d),64,16)
    if name=='POND': building(im,80,0,64,48,st,(4,44),24,chim=(8,),seed=2)
    if name=='SMITHY':
        building(im,64,0,80,32,st,(6,62),None,roof=.42,chim=(50,),timber=False,seed=7)
        rect(im,91,14,24,17,3); 
        if not d or st=='E':
            for k,w in enumerate((3,5,8,10,12)): rect(im,103-w//2,20+k*2,w,2,(1,1,0,0,0)[k])
        rect(im,90,13,26,1,0 if not d else 1)
    if name=='CHURCH': church(im,32,0,st)
    for y in range(8):
        for x in range(10):
            c=g[y][x]; X,Y=x*16,y*16
            if c=='=': art.paste(im,N(PLANKS),X,Y); continue
            if c=='1': 
                for k in range(3): pass
            if c in '123' : art.paste(im,art.trunkv(d,c=='1',c=='3'),X,Y); continue
            if c in '678': art.paste(im,art.trunkh({'6':0,'7':1,'8':2}[c]),X,Y); continue
            if c=='$': art.paste(im,PARCEL,X,Y); continue
            o=OBJ.get(c)
            if o is None: continue
            if c=='T': art.paste(im,art.pine(d),X,Y-10); continue
            art.paste(im,N(o,NIGHT2 if c in '#rSl' else NIGHT),X,Y)
    if name=='GATE' and not d: pass
    if st=='E':
        W={'GREEN':((4,28),(44,28),(100,28),(140,28)),'POND':((84,29),(124,29)),'MILL':(),'SMITHY':()}.get(name,())
        for wx,wy in W: glow(im,wx-4,48,16)
        if name=='CHURCH':
            for wx in(34,50,98,114): glow(im,wx-2,64,16)
    return im
PARCEL=remap(A("""
                
                
                
                
    ########    
   #...#...#+   
   #...#...#+   
   #########+   
   #...#...#+   
   #...#...#+   
   #...#...#+   
   #########+   
    ++++++++    
                
                
                """,16),(1,1,2,3))
# ---------------------------------------------------------------- people: sprite, cell, layer, needs flag, gone when flag
NPC={
 'GREEN':[('OAKE',(2,3),'L','ALWAYS','NEVER'),
          ('OAKE',(6,3),'D','END','NEVER'),('GARRICK',(5,5),'D','END','NEVER'),('IVO',(6,5),'D','END','NEVER'),
          ('IRIS',(8,3),'D','END','NEVER'),('CRAKE',(3,5),'D','END','NEVER'),('DOG',(3,3),'D','END','NEVER')],
 'MILL':[('IVO',(7,2),'L','ALWAYS','NEVER')],'SMITHY':[('GARRICK',(8,2),'L','ALWAYS','NEVER')],
 'POND':[('IRIS',(6,3),'L','ALWAYS','NEVER')],'CHURCH':[('CRAKE',(3,4),'L','ALWAYS','NEVER')],
 'LANE':[('DOG',(6,4),'L','ALWAYS','DOGFED'),('DOG',(5,6),'L','DOGFED','NEVER')],
}
# things to look at or talk to: layer, cell, needs flag, not when flag, 'T:'text or 'C:'code
ACT={
 'GATE':[('L',(2,3),'ALWAYS','NEVER','T:SignL'),('D',(2,3),'ALWAYS','NEVER','T:SignD'),('L',(6,4),'ALWAYS','NEVER','T:GateL'),
   ('D',(3,4),'ALWAYS','NEVER','T:AshD'),('D',(3,3),'ALWAYS','NEVER','T:AshD'),('D',(3,5),'ALWAYS','NEVER','T:AshD'),('D',(3,2),'ALWAYS','NEVER','T:AshD'),
   ('L',(3,1),'ALWAYS','NEVER','T:AshL')],
 'GREEN':[('L',(2,3),'ALWAYS','OAKE','C:Oake'),('L',(2,3),'ACORN','PLANTED','T:Oake2'),('L',(2,3),'ALWAYS','NEVER','T:Oake3'),
   ('D',(2,2),'OAKE','NEVER','T:PostD2'),('D',(2,2),'ALWAYS','NEVER','T:PostD'),
   ('L',(7,2),'ALWAYS','NEVER','T:InnL'),('D',(7,2),'END','NEVER','C:Finale'),('D',(7,2),'ALWAYS','NEVER','T:InnD'),
   ('L',(2,5),'ALWAYS','NEVER','T:WellL'),('D',(2,5),'END','NEVER','T:WellE'),('D',(2,5),'ALWAYS','NEVER','T:WellD'),
   ('L',(4,1),'ALWAYS','KEY','T:ChGateL'),('L',(4,1),'KEY','CHURCH_OPEN','C:Unlock'),('D',(4,1),'ALWAYS','CHURCH_OPEN','T:ChGateD'),
   ('D',(6,3),'END','NEVER','T:EOake'),('D',(5,5),'END','NEVER','T:EGarrick'),('D',(6,5),'END','NEVER','T:EIvo'),('D',(8,3),'END','NEVER','T:EIris'),
   ('D',(3,5),'END','NEVER','T:ECrake'),('D',(3,3),'END','NEVER','T:EDog'),('D',(6,5),'RINGED','NEVER','T:BenchD')],
 'BROOK':[('L',(4,4),'ACORN','PLANTED','C:Plant'),('L',(4,4),'PLANTED','NEVER','T:SproutL'),('L',(4,4),'ALWAYS','NEVER','T:PlotL'),('D',(4,4),'ALWAYS','PLANTED','T:PlotD'),
   ('L',(3,5),'ALWAYS','NEVER','T:SnowL'),('D',(3,5),'ALWAYS','NEVER','T:SnowD')],
 'MILL':[('L',(7,2),'ALWAYS','IVO','C:Ivo'),('L',(7,2),'ALWAYS','NEVER','T:Ivo2')],
 'SMITHY':[('L',(8,2),'ALWAYS','GARRICK','C:Garrick'),('L',(8,2),'ALWAYS','NEVER','T:Garrick2')],
 'POND':[('L',(6,3),'ALWAYS','IRIS','C:Iris'),('L',(6,3),'RING','RINGED','C:IrisRing'),('L',(6,3),'RINGED','NEVER','T:Iris3'),('L',(6,3),'ALWAYS','NEVER','T:Iris2'),
   ('D',(5,5),'DRAINED','RING','C:Ring'),('D',(6,2),'RINGED','NEVER','T:PellD2'),('D',(6,2),'ALWAYS','NEVER','T:PellD')],
 'LANE':[('L',(6,4),'ALWAYS','BONE','T:DogL'),('L',(6,4),'BONE','DOGFED','C:Dog'),('L',(5,6),'DOGFED','NEVER','T:Dog2'),('D',(5,6),'DOGFED','NEVER','T:DogStone'),
   ('D',(1,6),'ALWAYS','BONE','C:Dig'),('D',(1,6),'BONE','NEVER','T:MoundD'),('L',(1,6),'ALWAYS','NEVER','T:MoundL'),('D',(6,4),'ALWAYS','NEVER','T:LaneD')],
 'YARD':[],
 'CHURCH':[('L',(3,4),'ALWAYS','CRAKE','C:Crake'),('L',(3,4),'ROPE','RUNG','T:Crake3'),('L',(3,4),'RUNG','NEVER','T:Crake4'),('L',(3,4),'ALWAYS','NEVER','T:Crake2'),
   ('L',(4,3),'ALWAYS','RUNG','C:Bell'),('L',(4,3),'RUNG','NEVER','T:BellDone'),('L',(5,3),'ALWAYS','RUNG','C:Bell'),('L',(5,3),'RUNG','NEVER','T:BellDone')]
 +[('D',(x,3),a,'NEVER',t) for a,t in(('END','T:BellE'),('ALWAYS','T:BellD')) for x in(4,5)],
}
for g_,xs in(('L',((2,2),(3,3))),('D',())): pass
def auto_yard():
    # every stone in the churchyard says something, shared out between a few lines
    lines={'g':['Grave1','Grave2','Grave3'],'+':['GraveN1'],'S':['GraveN2'],'y':['Yew']}; k={}
    for l in 'LD':
        for y,r in enumerate(R['YARD'][l].split('\n')):
            for x,c in enumerate(r):
                if c in lines and 0<x<9: 
                    ls=lines[c]; ACT['YARD'].append((l,(x,y),'ALWAYS','END' if l=='D' and x==5 else 'NEVER','T:'+ls[(x+y)%len(ls)]))
auto_yard()
BYFLAG={'GREEN':['CHURCH_OPEN','RINGED','END'],'BROOK':['PLANTED'],'POND':['DRAINED','RING','END'],'LANE':['BONE','DOGFED'],'SMITHY':['GARRICK','END'],'MILL':['IVO','END'],'YARD':['END'],'CHURCH':['END'],'GATE':[]}
if __name__=='__main__':
    from PIL import Image
    P=np.array([[224,248,208],[136,192,112],[52,104,86],[8,24,32]],np.uint8)
    names=list(R); mode=sys.argv[1] if len(sys.argv)>1 else 'base'
    fl=set(FLAGS)-{'NEVER'} if mode=='all' else ()
    im=np.zeros((9*132,164*2),np.int8)
    for i,n in enumerate(names):
        tiles=set()
        for j,l in enumerate('LD'):
            a=paint(n,l,fl); im[i*132:i*132+128,j*164:j*164+160]=a
        for l in 'LD':
            for f in [()]+[(q,) for q in BYFLAG[n]]:
                a=paint(n,l,f)
                for y in range(16):
                    for x in range(20): tiles.add(a[y*8:y*8+8,x*8:x*8+8].tobytes())
        print(n,len(tiles))
    s=3
    # three columns of three rooms
    out=np.zeros((3*132,3*164*2+20),np.int8)
    for i in range(9): out[(i%3)*132:(i%3)*132+132,(i//3)*(328+8):(i//3)*(328+8)+328]=im[i*132:i*132+132]
    Image.fromarray(P[out]).resize((out.shape[1]*2,out.shape[0]*2),0).save('/tmp/rooms.png')
