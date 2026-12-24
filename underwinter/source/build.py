import base64,random,sys,subprocess
from art import *; from game import *
def font(w,i):
    b=base64.b64encode(open(f'fonts/package/files/averia-serif-libre-latin-{w}-{"italic" if i else "normal"}.woff2','rb').read()).decode()
    return f'@font-face{{font-family:Av;font-weight:{w};font-style:{"italic" if i else "normal"};src:url(data:font/woff2;base64,{b})}}'
NAMES=['Badger','Mole','Toad','Rabbit','Mouse','Hedgehog']
RULE=[['Loves space.','<b>1</b> for each square','of its own room'],['Loves the deep.','Score the <b>number</b>','<b>beside</b> its lowest row'],['Loves a puddle.','<b>2</b> for each water','square it touches'],['Loves variety.','<b>1</b> for each different','kind of room it touches'],['Loves other mice.','<b>2</b> for each mouse','room it touches'],['Loves quiet.','<b>5</b>, less <b>2</b> for each','animal room it touches']]
def ts(s):return s.replace('<b>','<tspan font-weight="700">').replace('</b>','</tspan>')
def sheet(m,title,sub,seed):
    o=[];L,Rr=12,198
    o.append(T(L,20,'Underwinter',10.5,w=700));o.append(T(L+.5,25.6,title,4.6,i=True))
    o.append(T(Rr,16.2,'Burrow of',3.4,'end',extra='dx="-49"'));o.append(f'<path d="M151 17H{Rr}" stroke="#111" stroke-width=".3"/>')
    o.append(T(Rr,23.6,'Total',3.4,'end',extra='dx="-49"'));o.append(f'<path d="M151 24.4H{Rr}" stroke="#111" stroke-width=".3"/>')
    c=14.4;x0=19.2;y0=73.5;gw=c*12
    # sky and hill
    ex=[r.index('@') for r in m if '@' in r][0];tx=x0+(ex+2.35 if ex<3 else ex-2.9)*c
    hill=f'M{x0} {y0}C{x0+20} {y0-5} {x0+45} {y0-2} {x0+70} {y0-3.2}S{x0+130} {y0-6} {x0+gw} {y0}'
    o.append(f'<path d="M{x0+30} {y0-3}C{x0+70} {y0-17} {x0+100} {y0-7} {x0+gw} {y0-12}" fill="none" stroke="#888" stroke-width=".3"/>')
    o.append(oak(tx,y0-2.6,33,seed))
    o.append(f'<path d="{hill}Z" fill="#fff" stroke="#111" stroke-width=".6"/>')
    R=random.Random(seed)
    for k in range(26):
        gx=x0+R.uniform(5,gw-5);gy=y0-R.uniform(.5,1.6)
        if abs(gx-x0-(ex+.5)*c)<c*.62:continue
        o.append(f'<path d="M{gx:.1f} {gy:.1f}l-.7-1.5M{gx:.1f} {gy:.1f}v-1.9M{gx:.1f} {gy:.1f}l.7-1.5" stroke="#111" stroke-width=".22" stroke-linecap="round"/>')
    # calendar
    cx=82;cy=37;st=6.9
    for q,(nm,ic,after) in enumerate((('October',leaf,'then the top two rows freeze'),('November',drop,'then the next two freeze'),('December',flake,'then it snows. Add up!'))):
        y=cy+q*7.9;o.append(T(cx+19,y+1.2,nm,4,'end',700))
        for k in range(6):o.append(g(cx+25+k*st,y,.058,ic()))
        o.append(T(cx+25+6*st-1,y+1,after,3.1,i=True))
    # ground
    o.append(grid(m,x0,y0,c,seed=seed))
    for y in range(9):
        o.append(T(x0-3.6,y0+(y+.5)*c+1.7,str(DEPTH[y]),4.6,'middle',700))
    o.append(f'<g transform="translate({x0-8.3} {y0+4.5*c}) rotate(-90)">{T(0,0,"mole points: the deeper, the better",2.9,"middle",i=True)}</g>')
    for r,t in((1,'freezes after October'),(3,'freezes after November')):
        o.append(f'<g transform="translate({x0+gw+3.6} {y0+r*c}) rotate(-90)">{T(0,0,t,2.6,"middle",i=True)}</g>')
    # reference
    y=y0+9*c+4.6;cw=(Rr-L+1.6)/6
    o.append(T(L,y+1.9,ts('<b>Roll two dice.</b> One digs a room, the other says who moves in. You choose which is which. Any room can be a larder instead.'),3.25))
    o.append(T(L,y+6.3,ts('<b>Nobody scores hungry.</b> An animal is fed if its room touches a larder, or has a turnip dug up inside it.'),3.25))
    y+=9
    for k in range(6):
        x=L+k*cw;w=cw-1.6;xm=x+w/2
        o.append(f'<rect x="{x:.2f}" y="{y:.2f}" width="{w:.2f}" height="51.5" rx="2" fill="#fff" stroke="#111" stroke-width=".4"/>')
        o.append(die(x+2,y+2,8.2,k+1));o.append(shape(k+1,x+w-9.6,y+6.2,4))
        o.append(g(xm,y+20.6,.145,ANI[k]()));o.append(T(xm,y+31.6,NAMES[k],4.3,'middle',700))
        for j,t in enumerate(RULE[k]):o.append(T(xm,y+35.3+j*3.05,ts(t),2.62,'middle',i=j==0))
        for b in range(4):o.append(f'<rect x="{x+2+b*3.9:.2f}" y="{y+45.4:.2f}" width="3.3" height="3.3" fill="#fff" stroke="#111" stroke-width=".3"/>')
        o.append(f'<rect x="{x+w-10.6:.2f}" y="{y+43.6:.2f}" width="8.8" height="6.2" rx="1" fill="#fff" stroke="#111" stroke-width=".6"/>')
    y+=54
    # bottom strip
    def box(x,w,ic,t1,t2,sc=.075):
        o.append(f'<rect x="{x}" y="{y}" width="{w}" height="13" rx="2" fill="#fff" stroke="#111" stroke-width=".4"/>')
        if ic:o.append(g(x+6,y+6.5,sc,ic()))
        o.append(T(x+(11.4 if ic else 3),y+5.4,ts(t1),3.1));o.append(T(x+(11.4 if ic else 3),y+9.6,ts(t2),2.7))
        o.append(f'<rect x="{x+w-10.6}" y="{y+3.4}" width="8.8" height="6.2" rx="1" fill="#fff" stroke="#111" stroke-width=".6"/>')
    box(L,70,larder,'<b>Larder</b> feeds rooms it touches','<b>2</b> for each buried turnip inside',.095)
    box(L+71.6,40.5,None,'<b>Full house</b>','<b>5</b> per fed set of six')
    x=L+113.7;w=72.3
    box(x,w,None,'<b>Glow-worms</b>','<b>1</b> each if unused')
    for k in range(1+sum(r.count('*') for r in m)):o.append(g(x+28+k*7.2,y+6.5,.05,worm()));
    for k in range(1+sum(r.count('*') for r in m)):o.append(f'<circle cx="{x+28+k*7.2:.2f}" cy="{y+6.5}" r="3" fill="none" stroke="#111" stroke-width="{.75 if k==0 else .2}" {"" if k==0 else "stroke-dasharray=\".6 .6\""}/>')
    global END;END=y+13
    return svg(o)
def svg(o):return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="210mm" height="297mm" font-family="Av" fill="#111">'+''.join(o)+'</svg>'
if __name__=='__main__':
    import text
    pages=text.pages(sheet)
    css=''.join(font(w,i) for w in(400,700) for i in(0,1))+text.CSS
    open('out.html','w').write(f'<!DOCTYPE html><html lang="en-GB"><meta charset="utf-8"><title>Underwinter</title><style>@page{{size:210mm 297mm;margin:0}}*{{box-sizing:border-box}}body{{margin:0;font-family:Av;color:#111;-webkit-print-color-adjust:exact}}.p{{width:210mm;height:297mm;overflow:hidden;page-break-after:always;position:relative}}.p:last-child{{page-break-after:auto}}.p>svg{{display:block}}{css}</style>'+''.join(f'<div class="p">{p}</div>' for p in pages))
    subprocess.run(['google-chrome','--headless','--no-sandbox','--disable-gpu','--no-pdf-header-footer','--print-to-pdf=out.pdf','file://'+__import__('os').path.abspath('out.html')],capture_output=True)
    subprocess.run('rm -f pg-*;pdftoppm -r 90 -png out.pdf pg;pdfinfo out.pdf|grep -E "Pages|size"',shell=True)
    print('sheet ends at',END)
