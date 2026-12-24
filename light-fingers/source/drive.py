import sys,os,pty,time,select,struct,fcntl,termios,signal,pyte
from PIL import Image,ImageDraw,ImageFont
F='/usr/share/fonts/truetype/jetbrains-mono/JetBrainsMono-Regular.ttf'; FB=F.replace('Regular','Bold'); FD='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
PAL={'black':'000000','red':'cd3131','green':'0dbc79','brown':'e5e510','blue':'2472c8','magenta':'bc3fbc','cyan':'11a8cd','white':'e5e5e5','default':None}
from fontTools.ttLib import TTFont
HAS=set(TTFont(F).getBestCmap())
class T:
    def __init__(s,cmd,w,h,stdin=None,env=None,size=15):
        s.w,s.h=w,h; s.scr=pyte.Screen(w,h); s.st=pyte.ByteStream(s.scr); s.alive=True
        s.f=ImageFont.truetype(F,size); s.fb=ImageFont.truetype(FB,size); s.ff=ImageFont.truetype(FD,size); s.cw=int(s.f.getlength('M')+.5); s.ch=int(size*1.32)
        pid,fd=pty.fork()
        if pid==0:
            os.environ.update({'TERM':'xterm-256color','COLORTERM':'truecolor','DOTNET_ROOT':'/usr/share/dotnet',**(env or {})})
            if stdin is not None:
                r,w2=os.pipe(); os.write(w2,stdin.encode()); os.close(w2); os.dup2(r,0)
            os.execvp(cmd[0],cmd)
        s.pid,s.fd=pid,fd; s.resize(w,h,False)
    def resize(s,w,h,tell=True):
        fcntl.ioctl(s.fd,termios.TIOCSWINSZ,struct.pack('HHHH',h,w,0,0)); s.w,s.h=w,h
        if tell: s.scr.resize(h,w)
    def run(s,sec,every=None,cb=None):
        end=time.time()+sec; nxt=time.time()
        while time.time()<end and s.alive:
            r,_,_=select.select([s.fd],[],[],.01)
            if r:
                try: d=os.read(s.fd,65536)
                except OSError: s.alive=False; break
                s.raw=(getattr(s,"raw",b"")+d)[-6000:]; s.st.feed(d.replace(b'\x1b[?2026h',b'').replace(b'\x1b[?2026l',b''))
            if cb and time.time()>=nxt: cb(); nxt+=every
    def key(s,k,wait=.15): os.write(s.fd,k.encode()); s.run(wait)
    def text(s): return '\n'.join(s.scr.display)
    def img(s):
        im=Image.new('RGB',(s.w*s.cw,s.h*s.ch),'#0b0f1a'); d=ImageDraw.Draw(im)
        c=lambda v,df:'#'+(PAL.get(v,v) or df)
        for y in range(s.h):
            row=s.scr.buffer[y]; x=0
            while x<s.w:
                q=row[x]; n=x
                while n<s.w and row[n].bg==q.bg: n+=1
                d.rectangle([x*s.cw,y*s.ch,n*s.cw-1,(y+1)*s.ch-1],fill=c(q.bg,'0b0f1a')); x=n
            for x in range(s.w):
                q=row[x]
                if q.data and '\u2800'<=q.data[0]<='\u28ff':
                    b=ord(q.data[0])-0x2800
                    for bit,(dx,dy) in enumerate([(0,0),(0,1),(0,2),(1,0),(1,1),(1,2),(0,3),(1,3)]):
                        if b>>bit&1: X=x*s.cw+s.cw*(.27+.46*dx); Y=y*s.ch+s.ch*(dy+.5)/4; d.ellipse([X-1.3,Y-1.3,X+1.3,Y+1.3],fill=c(q.fg,'ffffff'))
                elif q.data.strip():
                    ok=ord(q.data[0]) in HAS; d.text((x*s.cw,y*s.ch+(0 if ok else 1)),q.data,font=(s.fb if q.bold else s.f) if ok else s.ff,fill=c(q.fg,'ffffff'))
                if q.underscore: d.line([x*s.cw,(y+1)*s.ch-2,(x+1)*s.cw,(y+1)*s.ch-2],fill='#ff6a5c',width=2)
        return im
    def kill(s):
        try: os.kill(s.pid,15)
        except: pass
