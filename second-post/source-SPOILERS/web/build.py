"""Puts the emulator and the cartridge into one page. usage: build.py <binjgb folder>"""
import sys,base64,os
B=sys.argv[1]; H=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); b64=lambda p:base64.b64encode(open(p,'rb').read()).decode()
s=open(H+'/web/page.html').read()
lic=open(B+'/LICENSE').read()
s=s.replace('<!--LICENCE-->','<!--\nbinjgb, the Game Boy emulator in this page (https://github.com/binji/binjgb), is used under this licence:\n\n'+lic.replace('--','- -')+'\n-->')
js=open(B+'/docs/binjgb.js').read(); assert '</script' not in js
s=s.replace('/*BINJGB*/',js).replace('/*ROM*/',b64(H+'/build/second-post.gb')).replace('/*WASM*/',b64(B+'/docs/binjgb.wasm'))
open(H+'/build/second-post.html','w').write(s); print(len(s))
