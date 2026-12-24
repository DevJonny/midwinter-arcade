"""The two full pictures: the envelope at the start, and the lake at the end."""
import sys; sys.path.insert(0,'tools')
import numpy as np, math, random
from PIL import Image, ImageDraw
import art, font
from art import *
def small(im,s,x,y,c=3):
    for ch in s:
        for j,r in enumerate(font.F[ch]):
            for i,p in enumerate(r):
                if p=='#': im[y+j,x+i]=c
        x+=max(map(len,font.F[ch]))+1
# big letters: strokes in a box 10 wide, 14 tall. ('l',points) or ('a',cx,cy,rx,ry,from,to)
BIG={'S':(9,[('a',4.5,3.6,4.2,3.6,130,350),('a',4.5,10.4,4.2,3.6,-50,170),('l',[(2.0,6.4),(7.0,7.6)])]),
 'e':(9,[('a',4.5,9.5,4.2,4.5,0,320),('l',[(.4,9.5),(8.7,9.5)])][::-1]),
 'c':(8,[('a',4.5,9.5,4.2,4.5,45,315)]),'o':(9.4,[('a',4.6,9.5,4.4,4.5,0,360)]),
 'n':(9,[('l',[(.8,5),(.8,14)]),('a',4.6,9,3.8,4,180,360),('l',[(8.4,9),(8.4,14)])]),
 'd':(9.4,[('a',4.6,9.5,4.4,4.5,0,360),('l',[(9,-1),(9,14)])]),
 'P':(9.4,[('l',[(.8,0),(.8,14)]),('l',[(.8,0),(5,0)]),('a',5,3.9,4.2,3.9,-90,90),('l',[(5,7.8),(.8,7.8)])]),
 's':(7.6,[('a',3.7,7.3,3.2,2.3,140,340),('a',3.7,11.7,3.2,2.3,-40,160),('l',[(1.6,8.9),(5.8,10.1)])]),
 't':(7,[('l',[(3,1),(3,11.4)]),('a',5.4,11.4,2.4,2.5,70,180),('l',[(0,5),(6.6,5)])])}
def big(im,s,x,y,k=2.0,wt=4.2,c=3):
    S=6; I=Image.new('L',(160*S,128*S),0); d=ImageDraw.Draw(I); r=wt*S/2
    for ch in s:
        if ch==' ': x+=6*k; continue
        w,st=BIG[ch]
        for q in st:
            if q[0]=='l': pts=[(x+a*k,y+b*k) for a,b in q[1]]
            else:
                _,cx,cy,rx,ry,a0,a1=q; n=48
                pts=[(x+(cx+rx*math.cos(math.radians(a0+(a1-a0)*i/n)))*k,y+(cy+ry*math.sin(math.radians(a0+(a1-a0)*i/n)))*k) for i in range(n+1)]
            pts=[(a*S,b*S) for a,b in pts]; d.line(pts,fill=255,width=int(wt*S))
            for a,b in pts: d.ellipse((a-r,b-r,a+r,b+r),fill=255)
        x+=(w+1.9)*k
    a=np.array(I.resize((160,128),Image.BOX)); im[a>128]=c; return x
def stamp(w=56,h=56):
    s=np.zeros((h,w),np.int8)
    rect(s,4,4,w-8,h-8,3)
    rnd=random.Random(3)
    W,H=w-8,h-8
    for _ in range(16): s[4+rnd.randrange(24),4+rnd.randrange(W)]=1
    for j in range(H):
        for i in range(W):
            if math.hypot(i-37,j-9)<5.4: s[4+j,4+i]=0
            if math.hypot(i-35,j-8)<4.4: s[4+j,4+i]=3
            hy=24+5*math.sin(i*.13+.6)+2*math.sin(i*.37)
            if j>hy: s[4+j,4+i]=2
            if hy<j<hy+1.6: s[4+j,4+i]=1
            sn=38+3*math.sin(i*.12+2.5)
            if j>sn: s[4+j,4+i]=1
            if sn<j<sn+1.2: s[4+j,4+i]=0
    # church and roofs on the hill
    rect(s,10,20,7,14,3);rect(s,9,19,2,2,3);rect(s,12,19,2,2,3);rect(s,15,19,2,2,3);rect(s,13,23,1,2,0)
    for x,y in((19,28),(30,31),(41,27)):
        for k in range(5): rect(s,x-k,y+k,9+2*k-4,1,3 if k else 1)
        rect(s,x-2,y+5,8,5,3); s[y+7,x]=0; s[y+7,x+3]=0
    # the postman, with the lamp making a round of day
    for j in range(-12,12):
        for i in range(-12,12):
            if math.hypot(i,j)<11 and 4<=41+j<h-4 and 4<=30+i<w-4: s[41+j,30+i]=0
    paste(s,art.P_S0,22,34)
    # perforations
    for i in range(0,w,4):
        for a,b in((0,i),(h-1,i)): s[a,b:b+2]=-1
    for i in range(0,h,4):
        for a,b in((i,0),(i,w-1)): s[a:a+2,b]=-1
    o=-np.ones((h+2,w+2),np.int8); o[1:h+1,1:w+1]=s
    for y in range(h+2):
        for x in range(w+2):
            if o[y,x]==-1:
                if any(0<=y+a<h+2 and 0<=x+b<w+2 and o[y+a,x+b]==0 for a,b in((0,1),(1,0),(-1,0),(0,-1))): o[y,x]=-2
    o[o==-2]=2
    return o
def title():
    im=np.zeros((128,160),np.int8)
    # striped edge
    for y in range(128):
        for x in range(160):
            if x<4 or x>=156 or y<4 or y>=124:
                k=((x+y)//4)%4; im[y,x]=(3,0,2,0)[k]
    paste(im,stamp(),95,7)
    # postmark
    cx,cy,=74,31
    for y in range(128):
        for x in range(160):
            r=math.hypot(x-cx,y-cy)
            if (18.4<r<20 or 11.6<r<12.6): im[y,x]=2
    small(im,'21',cx-5,cy-8,2); small(im,'DEC',cx-7,cy+1,2)
    for k,a in enumerate(range(0,360,30)):
        x,y=cx+15.3*math.cos(math.radians(a)),cy+15.3*math.sin(math.radians(a)); 
        im[int(round(y))-0,int(round(x))]=2; im[int(round(y))-0,int(round(x))-1]=2
    for k in range(4):
        for x in range(97,112):
            y=20+k*7+1.7*math.sin(x*.42)
            im[int(round(y)),x]=1 if im[int(round(y)),x]==3 or im[int(round(y)),x]==2 else 2
    small(im,'BY HAND',12,14); rect(im,12,24,34,1,3); 
    big(im,'Second',13,68,1.6,4); big(im,'Post',13,97,1.6,4)
    small(im,'Kindlemere',90,106); rect(im,84,117,64,1,1)
    return im
def lake():
    im=np.zeros((128,160),np.int8)+3; rnd=random.Random(9)
    for _ in range(46): 
        x,y=rnd.randrange(160),rnd.randrange(52); im[y,x]=rnd.choice((1,1,0,2))
    for y in range(128):
        for x in range(160):
            r=math.hypot(x-112,y-22)
            if r<11: im[y,x]=0
            if r<11 and math.hypot(x-108,y-20)<9: im[y,x]=1 if False else 0
            h1=44+10*math.sin(x*.035+1)+4*math.sin(x*.09)
            h2=58+7*math.sin(x*.04+3.4)+3*math.sin(x*.11+1)
            if y>h1 and y<72: im[y,x]=2 if y>h1+2+((x//3)%3) else 1
            if y>h2 and y<72: im[y,x]=3 if y>h2+2+((x//2)%3) else 1
            if y>=72: 
                im[y,x]=3
                if y==72: im[y,x]=1
    for (x,y,c) in((106,14,1),(116,26,1),(110,27,1),(117,17,1)): 
        rect(im,x,y,3,2,c)
    # moon on the water, wider as it comes nearer, broken into dashes
    for y in range(75,128,3):
        w=4+(y-72)*.34
        for k in range(3):
            a=int(112-w+rnd.random()*w*1.2); b=a+int(3+rnd.random()*w*.8)
            im[y,max(a,0):min(b,160)]=0 if k else 1
    for y in range(76,128,4):
        for x in range(0,160,8):
            if rnd.random()<.33: im[y,x+rnd.randrange(4):x+4+rnd.randrange(4)]=2
    # on the far shore, one lit window
    for k in range(5): rect(im,30-k,60+k,8+2*k,1,1 if k==0 else 3)
    rect(im,27,65,14,7,3); rect(im,32,67,4,3,0)
    for y in(75,78,81,84): rect(im,32-(y%2),y,4,1,0 if y<80 else 1)
    return im
if __name__=='__main__':
    P=np.array([[224,248,208],[136,192,112],[52,104,86],[8,24,32]],np.uint8)
    a,b=title(),lake()
    for n,i in(('title',a),('lake',b)): print(n,len({i[y*8:y*8+8,x*8:x*8+8].tobytes() for y in range(16) for x in range(20)}))
    Image.fromarray(P[np.hstack([a,b])]).resize((1280,512),0).save('/tmp/pics.png')
