import numpy as np, random, math, sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
FD='/usr/share/fonts/truetype/'
SB=FD+'liberation/LiberationSerif-Bold.ttf';SC=FD+'liberation/LiberationSansNarrow-Bold.ttf'
if not os.path.exists(SC): SC=FD+'liberation/LiberationSans-Bold.ttf'
font=lambda p,s:ImageFont.truetype(p,s)
def noise(w,h,scales,seed,stretch=(1,1)):
    r=np.random.default_rng(seed);a=np.zeros((h,w),np.float32)
    for s,k in scales:
        n=r.random((max(2,int(h/s/stretch[1])+2),max(2,int(w/s/stretch[0])+2)),np.float32)
        a+=k*(np.asarray(Image.fromarray(n).resize((w,h),Image.BICUBIC))-.5)
    return a
def tex(base,n): return Image.fromarray(np.clip(np.array(base,np.float32)[None,None]*(1+n[...,None]),0,255).astype('uint8'))
def finish(im,seed,cx=.5,cy=.42,rot=0,flash=1.25,grain=7,warm=(1.04,1,.92),blur=.8):
    w,h=im.size
    if rot: im=im.rotate(rot,Image.BICUBIC,expand=False).crop((int(w*.03),int(h*.03),int(w*.97),int(h*.97))).resize((w,h),Image.LANCZOS)
    im=im.filter(ImageFilter.GaussianBlur(blur))
    a=np.asarray(im,np.float32);y,x=np.mgrid[0:h,0:w].astype(np.float32)
    d=((x/w-cx)**2*1.5+(y/h-cy)**2*1.6)
    a=a*(flash*np.exp(-d*2.6)+.08)[...,None]*np.array(warm,np.float32)
    r=np.random.default_rng(seed);a+=r.normal(0,grain,(h,w,1)).astype(np.float32)+r.normal(0,grain*.4,(h,w,3)).astype(np.float32)
    return Image.fromarray(np.clip(a,0,255).astype('uint8'))
def save(im,p,when,model='Fictional Compact 3'):
    ex=Image.Exif();ex[0x0110]=model;ex[0x0132]=when;ex.get_ifd(0x8769)[0x9003]=when
    im.save(p,quality=88,exif=ex)
def shadowed(base,layer,off=(8,12),bl=9,op=.6):
    a=layer.split()[3];sh=Image.new('L',base.size,0);sh.paste(a,off);sh=sh.filter(ImageFilter.GaussianBlur(bl)).point(lambda v:int(v*op))
    base.paste((8,6,4),(0,0),sh);base.paste(layer,(0,0),a)
def tally(num,r,seed,front=True):
    s=r*2+8;rd=random.Random(seed);n=noise(s,s,[(40,.35),(9,.18),(2,.08)],seed)
    y,x=np.mgrid[0:s,0:s]-s/2
    lite=1+(-(x+y)/s)*.45+.12*np.cos(np.hypot(x,y)/3.2)*(np.hypot(x,y)>r*.86)
    c=np.clip(np.array((196,152,72))[None,None]*(lite*(1+n))[...,None],0,255).astype('uint8')
    im=Image.fromarray(c)
    m=Image.new('L',(s,s),0);d=ImageDraw.Draw(m);d.ellipse((4,4,s-4,s-4),fill=255);d.ellipse((s/2-9,16,s/2+9,34),fill=0)
    d=ImageDraw.Draw(im);d.ellipse((13,13,s-13,s-13),outline=(120,86,34),width=3)
    if front:
        f=font(SB,int(r*1.02));t=str(num)
        for o,col in((2,(238,205,130)),(0,(62,40,14))): d.text((s/2+o,s/2+10+o),t,font=f,fill=col,anchor='mm')
        d.text((s/2,s/2+r*.68),'H.S.C.',font=font(SB,int(r*.2)),fill=(80,54,20),anchor='mm')
    else:
        for _ in range(26):
            a=rd.uniform(0,6.3);q=rd.uniform(0,r*.7);x0=s/2+q*math.cos(a);y0=s/2+q*math.sin(a);d.line((x0,y0,x0+rd.uniform(-22,22),y0+rd.uniform(-14,14)),fill=(158,120,56),width=1)
    im=im.convert('RGBA');im.putalpha(m);return im.rotate(rd.uniform(-7,7),Image.BICUBIC)
NUMS=[4,9,11,12,14,15,17,22,23,31,40]
def board(p,when,front17,seed,rot,cx):
    W,H=1600,1200
    im=tex((118,122,112),noise(W,H,[(200,.25),(30,.1),(4,.08)],seed))
    wood=tex((92,58,34),noise(1400,1010,[(90,.35),(22,.25),(5,.15)],3,(7,.35)))
    L=Image.new('RGBA',(W,H));L.paste(wood,(100,90));shadowed(im,L,(14,20),16,.7);d=ImageDraw.Draw(im)
    d.rectangle((100,90,1500,1100),outline=(48,28,15),width=16);d.line((1010,110,1010,1080),fill=(48,28,15),width=10)
    f=font(SC,84);d.text((555,170),'UP',font=f,fill=(226,216,190),anchor='mm');d.text((1255,170),'BELOW',font=f,fill=(226,216,190),anchor='mm')
    L=Image.new('RGBA',(W,H));dl=ImageDraw.Draw(L)
    for col in(0,1):
        for i,n in enumerate(NUMS):
            x=(215+(i%4)*227) if col==0 else (1090+(i%4)*110);y=(300 if col==0 else 330)+(i//4)*270
            d.text((x,y-34),str(n),font=font(SC,26 if col==0 else 22),fill=(200,190,165),anchor='mm')
            if col==0:
                t=tally(n,82,seed*50+n,front17 or n!=17);L.alpha_composite(t,(x-t.width//2,y-14))
            dl.ellipse((x-7,y-7,x+7,y+7),fill=(70,64,58,255));dl.line((x,y,x,y+13),fill=(150,144,136,255),width=6)
    shadowed(im,L,(9,14),7,.65)
    save(finish(im,seed,cx,.4,rot),p,when)
def door(p,when):
    W,H=1200,1600;n=noise(W,H,[(260,.5),(70,.35),(18,.22),(4,.12)],8)
    im=tex((150,118,100),n+noise(W,H,[(60,.3)],9,(9,.3)))
    dr=tex((74,88,84),noise(760,1240,[(160,.3),(24,.16),(4,.1)],10));ru=np.asarray(dr).astype(np.float32)
    m=np.clip(noise(760,1240,[(120,1.6),(20,1),(6,.8)],11)*3-.35,0,1)[...,None];ru=ru*(1-m)+np.array((122,62,30))*m*(1+noise(760,1240,[(5,.5)],12))[...,None]
    L=Image.new('RGBA',(W,H));L.paste(Image.fromarray(np.clip(ru,0,255).astype('uint8')),(220,230));d=ImageDraw.Draw(L)
    d.rectangle((220,230,980,1470),outline=(38,42,40,255),width=14)
    for y in(420,1240):
        d.rectangle((236,y,964,y+56),fill=(60,68,64,255));d.line((236,y+2,964,y+2),fill=(118,126,120,255),width=4)
        for x in range(280,960,110): d.ellipse((x-11,y+17,x+11,y+39),fill=(92,98,92,255),outline=(30,32,30,255),width=2)
    # stencil 12
    T=Image.new('L',(W,H),0);t=ImageDraw.Draw(T);t.text((600,700),'12',font=font(SC,330),fill=225,anchor='mm')
    for x in(512,690): t.rectangle((x-5,500,x+5,900),fill=0)
    wear=Image.fromarray((np.clip(noise(W,H,[(40,1),(8,1),(3,.8)],13)*2+.9,0,1)*255).astype('uint8'));L.paste((214,208,190,255),(0,0),ImageChops.multiply(T,wear))
    t=Image.new('L',(W,H),0);ImageDraw.Draw(t).text((600,925),'POWDER',font=font(SC,64),fill=150,anchor='mm');L.paste((206,196,176,255),(0,0),ImageChops.multiply(t,wear))
    d.rectangle((820,1040,1090,1096),fill=(64,60,56,255),outline=(24,22,20,255),width=4);d.arc((918,1052,966,1110),0,360,fill=(40,36,32,255),width=9)
    shadowed(im,L,(16,22),18,.8)
    P=Image.new('RGBA',(W,H));d=ImageDraw.Draw(P);d.arc((900,1062,984,1200),180,360,fill=(214,216,220,255),width=17);d.line((908,1130,908,1170),fill=(214,216,220,255),width=17);d.line((976,1130,976,1170),fill=(190,192,198,255),width=17)
    b=np.zeros((116,144,3),np.float32);b[:]=(224,178,72);b*=(np.linspace(1.18,.72,144)[None,:,None]);b*=(1+noise(144,116,[(30,.1),(2,.05)],14,(6,.4)))[...,None]
    P.paste(Image.fromarray(np.clip(b,0,255).astype('uint8')),(870,1156));d.rounded_rectangle((870,1156,1014,1272),8,outline=(120,84,26,255),width=3);d.ellipse((930,1208,954,1232),fill=(40,28,10,255));d.rectangle((938,1224,946,1250),fill=(40,28,10,255));d.text((942,1182),'50mm',font=font(SC,24),fill=(110,76,22,255),anchor='mm')
    shadowed(im,P,(12,16),8,.8)
    save(finish(im,20,.6,.52,1.4,1.3,8),p,when)
def boxpic(p,when):
    W,H=1600,1200;im=tex((120,96,74),noise(W,H,[(300,.3),(12,.12)],21,(6,.5)));d=ImageDraw.Draw(im)
    L=Image.new('RGBA',(W,H));d=ImageDraw.Draw(L)
    d.rectangle((250,150,1350,1060),fill=(112,120,122,255));d.rectangle((290,190,1310,980),fill=(52,56,58,255));d.polygon([(250,980),(1350,980),(1370,1080),(230,1080)],fill=(134,142,144,255))
    shadowed(im,L,(18,26),26,.8)
    # bin bags as crumpled dark lumps
    n=noise(W,H,[(150,2.4),(64,1.5),(30,.5)],22);gy,gx=np.gradient(n);sp=np.clip((-gx-gy)*22,0,1)
    bag=np.clip(20+sp[...,None]**.8*26+sp[...,None]**5*130+np.array((0,1,5)),0,255).astype('uint8');M=Image.new('L',(W,H),0);dm=ImageDraw.Draw(M)
    for b in((310,215,790,620),(760,230,1290,640),(330,560,860,960)): dm.rounded_rectangle(b,110,fill=255)
    for b in((760,230,1290,640),(330,560,860,960),(310,215,790,620)):
        m1=Image.new('L',(W,H),0);ImageDraw.Draw(m1).rounded_rectangle(b,110,fill=255);m1=m1.filter(ImageFilter.GaussianBlur(3));l=Image.fromarray(np.roll(bag,(b[1]*2,b[0]*3),(0,1))).convert('RGBA');l.putalpha(m1);shadowed(im,l,(8,12),14,.95)
    # slit bag with salt
    rd=random.Random(4);S=Image.new('RGBA',(W,H));d=ImageDraw.Draw(S)
    pts=[]
    for _ in range(5200):
        a=rd.uniform(0,6.283);q=abs(rd.gauss(0,.52));x=1030+q*250*math.cos(a);y=770+q*165*math.sin(a)
        if q<1.25: pts.append((q,x,y))
    pts.sort(reverse=True)
    for q,x,y in pts:
        s=rd.uniform(5,15);k=rd.randint(165,250);tint=rd.choice([(k,k,k),(k,int(k*.9),int(k*.84)),(k,int(k*.95),int(k*.92))])
        poly=[(x+s*math.cos(t+rd.uniform(-.3,.3)),y+s*math.sin(t+rd.uniform(-.3,.3))) for t in(0,1.4,3,4.6)]
        d.polygon(poly,fill=tint+(255,));d.line(poly[:2],fill=(255,255,255,255),width=2);d.line(poly[2:],fill=(110,98,92,255),width=2)
    shadowed(im,S,(6,9),10,.8)
    # tissue
    t=Image.new('RGBA',(W,H));d=ImageDraw.Draw(t);d.polygon([(270,170),(700,150),(620,330),(480,300),(420,470),(262,520)],fill=(236,230,216,255))
    tn=noise(W,H,[(60,.25),(16,.18),(5,.06)],25);ta=np.asarray(t).copy();ta[...,:3]=np.clip(ta[...,:3]*(1+tn[...,None]*.5),0,255);shadowed(im,Image.fromarray(ta),(6,8),8,.6)
    c=Image.new('RGBA',(W,H));d=ImageDraw.Draw(c);d.rectangle((560,994,1040,1068),fill=(240,234,218,255));d.text((800,1031),'HD-0404   ACHTERBERG',font=font(SC,36),fill=(30,30,34,255),anchor='mm');shadowed(im,c,(2,3),2,.5)
    save(finish(im,26,.56,.5,-2.2,1.25,7,(1.02,1,.95)),p,when)
def card(p):
    W,H=1500,1000;y=np.linspace(0,1,H)[:,None,None]
    top,mid=np.array((38,64,92)),np.array((236,170,112));hz=.56
    a=np.where(y<hz,top+(mid-top)*(y/hz)**1.5,np.array((58,104,116))*(1-(y-hz)*.9)+0)*np.ones((H,W,3));im=Image.fromarray(a.astype('uint8'));d=ImageDraw.Draw(im)
    d.ellipse((980,420,1120,560),fill=(250,214,150));d.rectangle((0,int(H*hz),W,int(H*hz)+0),fill=(58,104,116))
    sea=Image.new('RGB',(W,H));sd=ImageDraw.Draw(sea)
    rd=random.Random(9)
    for k in range(5):
        pts=[(0,H*(hz+.0+k*.085))]+[(x,H*(hz+.0+k*.085)+(7+k*4)*math.sin(x/(60+k*26)+k*1.7)*(k>0)) for x in range(0,W+20,20)]+[(W,H),(0,H)];c=[(74,122,130),(62,108,120),(50,94,110),(40,80,98),(30,64,84)][k];d.polygon(pts,fill=c)
    for i in range(44):
        yy=H*hz+8+i*6;ww=(70+i*1.8)*rd.uniform(.3,1);x=1050+rd.uniform(-22,22);d.line((x-ww,yy,x+ww,yy),fill=(238,190,132) if i%2 else (206,166,130),width=3)
    d.polygon([(0,470),(220,430),(430,452),(620,500),(700,548),(735,600),(690,700),(560,790),(0,860)],fill=(70,84,62));d.polygon([(620,500),(700,548),(735,600),(690,700),(560,790),(600,650),(590,560)],fill=(52,56,56));d.polygon([(0,470),(220,430),(430,452),(620,500),(590,560),(300,520),(0,560)],fill=(112,124,74))
    # chapel house
    d.polygon([(250,330),(330,250),(410,330)],fill=(52,58,72));d.rectangle((262,330,398,470),fill=(236,226,204));d.polygon([(330,250),(410,330),(560,330),(500,250)],fill=(64,70,86));d.rectangle((398,330,552,470),fill=(206,196,176))
    d.rectangle((318,214,342,256),fill=(236,226,204));d.polygon([(312,214),(330,190),(348,214)],fill=(52,58,72));d.pieslice((312,350,348,400),180,360,fill=(250,206,110));d.rectangle((312,374,348,400),fill=(250,206,110));d.rectangle((314,420,346,470),fill=(120,48,40))
    for x in(424,484): d.rectangle((x,366,x+30,410),fill=(250,206,110));d.line((x+15,366,x+15,410),fill=(120,96,70),width=3)
    d.rectangle((520,226,542,300),fill=(120,70,56))
    # buoy
    d.polygon([(1236,742),(1324,742),(1300,790),(1258,790)],fill=(150,44,36));d.polygon([(1250,742),(1310,742),(1290,630),(1270,630)],outline=(150,44,36),width=7);d.ellipse((1268,666,1292,694),fill=(236,190,92));d.ellipse((1272,612,1288,630),fill=(250,214,120));d.arc((1200,776,1360,806),0,180,fill=(190,214,214),width=4)
    for x,yy in((820,250),(890,210),(1240,300)): d.arc((x,yy,x+34,yy+18),200,350,fill=(236,232,220),width=4);d.arc((x+32,yy,x+66,yy+18),190,340,fill=(236,232,220),width=4)
    d.text((W/2,905),'PORTH CELYN',font=font(SC,118),fill=(20,36,48),anchor='mm');d.text((W/2-4,900),'PORTH CELYN',font=font(SC,118),fill=(246,232,200),anchor='mm')
    f=Image.new('RGB',(W+100,H+100),(240,230,208));f.paste(im,(50,50));n=noise(W+100,H+100,[(200,.09),(30,.05),(3,.08)],31)
    a=np.clip(np.asarray(f,np.float32)*(1+n[...,None])*np.array((1,.985,.95)),0,255).astype('uint8');f=Image.fromarray(a);d=ImageDraw.Draw(f);d.line((1600,60,1530,0),fill=(204,190,164),width=4);d.polygon([(1532,0),(1600,0),(1600,58)],fill=(252,248,238))
    f.save(p,quality=88)
def make(root):
    os.makedirs(root+'/photos/board',exist_ok=True)
    board(root+'/photos/board/2026-10-21.jpg','2026:10:21 19:01:12',False,41,-1.2,.44);board(root+'/photos/board/2026-10-22.jpg','2026:10:22 19:00:40',False,42,.9,.5);board(root+'/photos/board/2026-10-23.jpg','2026:10:23 19:00:55',True,43,-.5,.47)
    door(root+'/photos/IMG_2041.jpg','2026:10:20 09:52:18');boxpic(root+'/photos/IMG_2044.jpg','2026:10:20 14:06:31');card(root+'/mail/inbox/card.jpg')
if __name__=='__main__':
    os.makedirs('a/mail/inbox',exist_ok=True);make('a')
    fs=['photos/board/2026-10-22.jpg','photos/board/2026-10-23.jpg','photos/IMG_2041.jpg','photos/IMG_2044.jpg','mail/inbox/card.jpg'];s=Image.new('RGB',(1800,1350))
    for i,f in enumerate(fs):
        t=Image.open('a/'+f);t.thumbnail((600 if i else 900,660) if i>1 else (895,670));s.paste(t,((i%2)*900,0) if i<2 else ((i-2)*600,680))
    s.save('sheet.jpg')
