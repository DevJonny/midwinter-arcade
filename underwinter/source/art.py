import math,random
INK='#111'
def g(x,y,s,body,extra=''):return f'<g transform="translate({x:.2f} {y:.2f}) scale({s:.4f})" {extra}>{body}</g>'
S='fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"'
F='fill="#fff" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"'
B='fill="#111"'
# every animal lives in a box from -50 to 50
def eye(x,y,r=4.5):return f'<circle cx="{x}" cy="{y}" r="{r}" {B}/>'
def badger():return (f'<circle cx="-27" cy="-25" r="10" {F}/><circle cx="27" cy="-25" r="10" {F}/>'
 f'<path d="M0-38C24-38 38-20 35 0C32 20 18 38 0 40C-18 38-32 20-35 0C-38-20-24-38 0-38Z" {F}/>'
 f'<path d="M-9-37C-26-34-34-20-29 2C-26 12-20 17-14 18C-9 4-7-16-9-37Z" {B}/><path d="M9-37C26-34 34-20 29 2C26 12 20 17 14 18C9 4 7-16 9-37Z" {B}/>'
 f'<circle cx="-19" cy="-5" r="4" fill="#fff"/><circle cx="19" cy="-5" r="4" fill="#fff"/><ellipse cx="0" cy="32" rx="9" ry="6.5" {B}/>')
def mole():return (f'<path d="M-36 34C-42-8-24-36 0-36C24-36 42-8 36 34Z" {F}/>'
 f'<path d="M-15 2C-12-10 12-10 15 2C17 14 8 19 0 19C-8 19-17 14-15 2Z" {F}/><ellipse cx="0" cy="3" rx="7" ry="5.5" {B}/>'
 f'<path d="M-20-12l8 3M20-12l-8 3" {S}/><path d="M-23 13l-13-3M-23 18l-12 3M23 13l13-3M23 18l12 3" stroke-width="2.5" fill="none" stroke="#111" stroke-linecap="round"/>'
 f'<path d="M-44 38c-2-14 20-16 22-1M-37 38v-7M-30 38v-7M44 38c2-14-20-16-22-1M37 38v-7M30 38v-7" {F}/><path d="M-46 39H46" {S}/>')
def toad():return (f'<path d="M-44 14C-44-8-36-14-30-16C-34-36-10-38-9-20C-4-22 4-22 9-20C10-38 34-36 30-16C36-14 44-8 44 14C40 40-40 40-44 14Z" {F}/>'
 f'{eye(-20,-20,5.5)}{eye(20,-20,5.5)}<path d="M-34 8C-18 24 18 24 34 8" {S}/>{eye(-4,-6,2)}{eye(4,-6,2)}<circle cx="-33" cy="-3" r="2.5" {S.replace("4","2.5",1)}/><circle cx="33" cy="-3" r="2.5" {S}/>')
def rabbit():return (f'<path d="M-6-8C-26-20-28-46-18-48C-7-49-3-26-3-10ZM6-8C26-20 28-46 18-48C7-49 3-26 3-10Z" {F}/>'
 f'<path d="M0-13C18-13 28 0 28 16C28 32 16 42 0 42C-16 42-28 32-28 16C-28 0-18-13 0-13Z" {F}/>{eye(-12,9)}{eye(12,9)}'
 f'<path d="M-5 19H5L0 25Z" {B}/><path d="M0 25v5M0 30c-4 4-8 3-9 0M0 30c4 4 8 3 9 0" {S}/>')
def mouse():return (f'<circle cx="-25" cy="-22" r="20" {F}/><circle cx="25" cy="-22" r="20" {F}/><circle cx="-25" cy="-22" r="10" fill="none" stroke="#111" stroke-width="2.5"/><circle cx="25" cy="-22" r="10" fill="none" stroke="#111" stroke-width="2.5"/>'
 f'<path d="M0-20C20-20 28-4 24 10C20 24 8 36 0 38C-8 36-20 24-24 10C-28-4-20-20 0-20Z" {F}/>{eye(-10,4)}{eye(10,4)}<circle cx="0" cy="33" r="6" {B}/>'
 f'<path d="M-14 24l-22-3M-13 29l-20 5M14 24l22-3M13 29l20 5" stroke-width="2.5" fill="none" stroke="#111" stroke-linecap="round"/>')
def hedgehog():
    pts=[];n=11
    for i in range(n*2+1):
        a=math.pi*(1.0+1.02*i/(2*n));r=(46 if i%2 else 34);pts.append(f'{6+r*math.cos(a)*.95:.1f} {24+r*1.12*math.sin(a)*1.12:.1f}')
    q=''.join(f'M{x} {y}l5-9' for x,y in((-4,4),(10,-4),(22,4),(8,12),(32,14),(20,18)))
    return (f'<path d="M{"L".join(pts)}L40 34H-20Z" {F}/><path d="{q}" stroke="#111" stroke-width="3" fill="none" stroke-linecap="round"/>'
     f'<path d="M-12 8C-24 8-34 20-47 26C-46 34-34 36-20 36H-8C-2 28-4 12-12 8Z" {F}/>{eye(-47,26,5)}{eye(-22,20)}<path d="M-14 37v4M26 37v4" {S}/>')
def larder():return (f'<rect x="-20" y="-40" width="40" height="13" rx="3" {F}/><path d="M-17-27C-30-20-31-14-31-6V30C-31 37-27 40-21 40H21C27 40 31 37 31 30V-6C31-14 30-20 17-27Z" {F}/>'
 f'<path d="M-12 8C-12 26-6 30 0 32C6 30 12 26 12 8Z" {F}/><path d="M-16 8C-16-6 16-6 16 8Z" {B}/><path d="M0-3v-7" {S}/>')
def food(): # turnip
    return (f'<path d="M0-12C24-16 36 0 26 14C18 26 6 26 0 44C-6 26-18 26-26 14C-36 0-24-16 0-12Z" {F}/><path d="M0-12C-2-26-12-34-22-34C-22-22-12-14 0-12ZM0-12C2-26 12-34 22-34C22-22 12-14 0-12ZM0-12V-40" {F}/>'
     f'<path d="M-14 4h12M2 13h11M-8 20h8" stroke="#111" stroke-width="3" stroke-linecap="round"/>')
def worm():
    r=''.join(f'<path d="M{30*math.cos(a):.1f} {-6+30*math.sin(a):.1f}L{44*math.cos(a):.1f} {-6+44*math.sin(a):.1f}" stroke="#111" stroke-width="4.5" stroke-linecap="round"/>' for a in [math.pi*k/4 for k in range(8)])
    return r+f'<path d="M-17 8C-22-14-8-24 4-20C20-16 22 2 12 8C4 13-4 6 0-1" fill="none" stroke="#111" stroke-width="8" stroke-linecap="round"/>'
def leaf():return f'<path d="M0 46V-30M0-44C10-38 8-30 14-28C26-26 18-14 24-10C36-4 24 6 26 12C28 24 12 26 0 30C-12 26-28 24-26 12C-24 6-36-4-24-10C-18-14-26-26-14-28C-8-30-10-38 0-44Z" {F.replace("4","3",1)}/>'
def drop():return f'<path d="M0-42C14-16 28 0 28 16C28 32 14 42 0 42C-14 42-28 32-28 16C-28 0-14-16 0-42Z" {F}/>'
def flake():
    s=''
    for k in range(6):s+=f'<g transform="rotate({k*60})"><path d="M0 0V-42M0-28l-10-9M0-28l10-9" {S}/></g>'
    return s
ANI=[badger,mole,toad,rabbit,mouse,hedgehog,larder]
def die(x,y,s,n):
    o=f'<rect x="{x}" y="{y}" width="{s}" height="{s}" rx="{s*.18}" fill="#fff" stroke="#111" stroke-width="{s*.07:.2f}"/>'
    P={1:[(0,0)],2:[(-1,-1),(1,1)],3:[(-1,-1),(0,0),(1,1)],4:[(-1,-1),(1,1),(-1,1),(1,-1)],5:[(-1,-1),(1,1),(-1,1),(1,-1),(0,0)],6:[(-1,-1),(1,1),(-1,1),(1,-1),(-1,0),(1,0)]}[n]
    return o+''.join(f'<circle cx="{x+s/2+a*s*.25:.2f}" cy="{y+s/2+b*s*.25:.2f}" r="{s*.09:.2f}" fill="#111"/>' for a,b in P)
SH=[[(0,0)],[(0,0),(1,0)],[(0,0),(0,1),(1,1)],[(0,0),(1,0),(2,0)],[(0,0),(1,0),(0,1),(1,1)],[(0,0),(0,1),(1,1),(2,1)],[(0,0),(1,0),(0,1),(1,1),(2,1)]]
def room(cs,x0,y0,c,sw=.55,fill='#fff',inset=.1,dash=''):
    """rounded hand-dug outline round a set of cells"""
    cs=set(cs);p='';w=c*(1-2*inset)
    ct=lambda q:(x0+(q[0]+.5)*c,y0+(q[1]+.5)*c)
    d='';sq=''
    for q in cs:
        x,y=ct(q);d+=f'M{x:.2f} {y:.2f}h0.01'
        for v in((q[0]+1,q[1]),(q[0],q[1]+1)):
            if v in cs:a,b=ct(v);d+=f'M{x:.2f} {y:.2f}L{a:.2f} {b:.2f}'
        if {(q[0]+1,q[1]),(q[0],q[1]+1),(q[0]+1,q[1]+1)}<=cs:sq+=f'<rect x="{x:.2f}" y="{y:.2f}" width="{c}" height="{c}" fill="{fill}"/>'
    f=lambda col,ww:f'<path d="{d}" fill="none" stroke="{col}" stroke-width="{ww:.2f}" stroke-linecap="round" stroke-linejoin="round"/>'
    return f(INK,w)+f(fill,w-2*sw)+sq
def shape(n,cx,cy,c):
    q=SH[n];mw=max(a for a,b in q)+1;mh=max(b for a,b in q)+1
    return ''.join(f'<rect x="{cx-mw*c/2+a*c:.2f}" y="{cy-mh*c/2+b*c:.2f}" width="{c}" height="{c}" fill="#fff" stroke="#111" stroke-width=".45"/>' for a,b in q)
def T(x,y,t,s=3.2,a='start',w=400,i=False,extra=''):
    return f'<text x="{x:.2f}" y="{y:.2f}" font-size="{s}" text-anchor="{a}" font-weight="{w}" {"font-style=italic" if 0 else ""}{" font-style=\"italic\"" if i else ""} {extra}>{t}</text>'
def grid(m,x0,y0,c,icons=True,seed=3,frost=True,lab=True):
    R=random.Random(seed);W,H=len(m[0]),len(m);o=[]
    o.append(f'<rect x="{x0}" y="{y0}" width="{W*c}" height="{H*c}" fill="#fff"/>')
    d=''.join(f'M{x0+i*c:.2f} {y0}v{H*c}' for i in range(1,W))+''.join(f'M{x0} {y0+j*c:.2f}h{W*c}' for j in range(1,H))
    o.append(f'<path d="{d}" stroke="#777" stroke-width="{c*.016:.2f}" stroke-dasharray="{c*.05:.2f} {c*.075:.2f}" fill="none"/>')
    # little earth flecks at the crossings' corners
    for y in range(H):
        for x in range(W):
            k=m[y][x];X,Y=x0+(x+.5)*c,y0+(y+.5)*c;s=c/100
            if k=='#':
                pts=[]
                for q in range(9):
                    a=2*math.pi*q/9+R.uniform(-.15,.15);r=R.uniform(41,48);pts.append((r*math.cos(a),r*math.sin(a)*.92))
                P='M'+'L'.join(f'{a:.1f} {b:.1f}' for a,b in pts)+'Z'
                h=''.join(f'M{-46+u} 50L{4+u} -50' for u in range(-45,95,13));id=f'c{x}_{y}_{int(x0*10)}_{int(y0*10)}'
                o.append(g(X,Y,s,f'<clipPath id="{id}"><path d="{P}"/></clipPath><path d="{P}" fill="#fff"/><path d="{h}" clip-path="url(#{id})" stroke="#111" stroke-width="3" fill="none"/><path d="{P}" fill="none" stroke="#111" stroke-width="5.5" stroke-linejoin="round"/>'))
            elif k=='~':
                o.append(f'<rect x="{X-c/2:.2f}" y="{Y-c/2:.2f}" width="{c}" height="{c}" fill="#dcdcdc"/>')
                o.append(g(X,Y,s,''.join(f'<path d="M-42 {v}q10.5-13 21 0t21 0t21 0t21 0" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/>' for v in(-24,2,28))))
            elif k=='f' and icons:o.append(g(X,Y,s*.62,food()))
            elif k=='*' and icons:o.append(g(X,Y+c*.03,s*.68,worm()))
            elif k=='@':
                o.append(f'<path d="M{X-c*.42:.2f} {y0-c*.05:.2f}C{X-c*.42:.2f} {Y+c*.62:.2f} {X+c*.42:.2f} {Y+c*.62:.2f} {X+c*.42:.2f} {y0-c*.05:.2f}Z" fill="#111"/>')
                if lab:o.append(T(X,Y+c*.06,'way in',c*.2,'middle',700,extra='fill="#fff"'))
    # water outline
    for y in range(H):
        for x in range(W):
            if m[y][x]!='~':continue
            a,b=x0+x*c,y0+y*c
            for dx,dy,p in((0,-1,f'M{a} {b}h{c}'),(0,1,f'M{a} {b+c}h{c}'),(-1,0,f'M{a} {b}v{c}'),(1,0,f'M{a+c} {b}v{c}')):
                if not(0<=x+dx<W and 0<=y+dy<H and m[y+dy][x+dx]=='~'):o.append(f'<path d="{p}" stroke="#111" stroke-width="{c*.035:.2f}" stroke-linecap="round"/>')
    if frost:
        for r in(2,4):o.append(f'<path d="M{x0} {y0+r*c}h{W*c}" stroke="#111" stroke-width="{c*.045:.2f}" stroke-dasharray="{c*.16:.2f} {c*.1:.2f}"/>')
    o.append(f'<rect x="{x0}" y="{y0}" width="{W*c}" height="{H*c}" fill="none" stroke="#111" stroke-width="{c*.05:.2f}"/>')
    return ''.join(o)
def home(rooms,m,x0,y0,c,nums=False,only=None):
    """draw dug rooms, then put back anything buried inside them"""
    o=''
    for i,(k,cs) in enumerate(rooms):
        o+=room(cs,x0,y0,c,sw=c*.045,inset=.06)
        plain=[q for q in cs if m[q[1]][q[0]] not in 'f*'] or list(cs)
        cx=sum(a for a,b in cs)/len(cs);cy=sum(b for a,b in cs)/len(cs)
        plain.sort(key=lambda q:((q[0]-cx)**2+(q[1]-cy)**2,q))
        a,b=plain[0]
        for q in cs:
            if m[q[1]][q[0]] in'f*':o+=g(x0+(q[0]+.5)*c,y0+(q[1]+.5)*c,c/100*(.55 if q!=(a,b) else .3),food() if m[q[1]][q[0]]=='f' else worm())
        o+=g(x0+(a+.5)*c,y0+(b+.52)*c,c/100*.74,ANI[k]())
        if nums:
            u,v=min(cs,key=lambda q:(q[1],q[0]));bx,by=x0+u*c+c*.17,y0+v*c+c*.17;o+=f'<circle cx="{bx}" cy="{by}" r="{c*.17}" fill="#111"/>'+T(bx,by+c*.08,str(i+1),c*.22,'middle',700,extra='fill="#fff"')
    return o
def oak(x,y,s,seed=1):
    R=random.Random(seed);o=[]
    def br(x,y,a,l,w,d):
        x2=x+l*math.cos(a);y2=y+l*math.sin(a);mx=(x+x2)/2+R.uniform(-.08,.08)*l;my=(y+y2)/2+R.uniform(-.08,.08)*l
        o.append(f'<path d="M{x:.2f} {y:.2f}Q{mx:.2f} {my:.2f} {x2:.2f} {y2:.2f}" stroke="#111" stroke-width="{w:.2f}" fill="none" stroke-linecap="round"/>')
        if d:
            for k in range(3 if d>3 else 2):br(x2,y2,a+R.uniform(-.75,.75)+(.35 if k%2 else -.35),l*R.uniform(.62,.8),w*.62,d-1)
    br(x,y,-math.pi/2,s*.3,s*.085,5)
    o.append(f'<path d="M{x-s*.13} {y+.3}Q{x-s*.04} {y-s*.05} {x-s*.04} {y-s*.2}H{x+s*.04}Q{x+s*.04} {y-s*.05} {x+s*.13} {y+.3}Z" fill="#111"/>')
    return ''.join(o)
