import base64
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
f=lambda fam,w,p:"@font-face{font-family:%s;font-weight:%s;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(fam,w,b(p))
F='fonts/'
css=f('Shrikhand',400,F+'shrikhand-latin-400-normal.woff2')+''.join(f('Figtree',w,F+f'figtree-latin-{w}-normal.woff2') for w in(400,600,800))
h=open('page.html').read()
h=h.replace('/*FONTS*/',css).replace('/*ENGINE*/',open('engine.js').read()).replace('/*UI*/',open('ui.js').read())
open('../tantamount.html','w').write(h);print(len(h))
