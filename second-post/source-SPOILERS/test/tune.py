"""Records each channel on its own from the emulated sound chip and checks every note against the score."""
from gb import *; import sys; sys.path.insert(0,'tools'); import music
RATE=32768
def rec(ch,song,secs):
    g=GB(rate=RATE); g.run(380); mask=0x11<<ch if ch is not None else 0xFF
    # the title plays the first tune; ask for another by way of the game's own variables
    g.audio(); out=[]
    if song!=0:
        import ctypes
    g.poke('wSong',255); g.run(2); g.poke(0xFF25,mask)
    start_song(g,song); g.audio()
    for _ in range(int(secs*60)): g.run(1)
    return g.audio()
def start_song(g,k):
    T=[15,12,21,16]; adr=SYM[['SongRound','SongWorks','SongRound','SongHome'][k]]
    import re
    rom=open(H+'/build/second-post.gb','rb').read(); bank=int([l for l in open(H+'/build/second-post.sym') if l.strip().endswith(' MusicBank')][0][:2],16)
    p=bank*0x4000+adr-0x4000
    for c in range(3):
        lo,hi=rom[p+c*2],rom[p+c*2+1]
        for i,v in enumerate((lo,hi,lo,hi,1)): g.poke('wCh',v,c*5+i)
    g.poke('wTempo',T[k]); g.poke('wBeat',0); g.poke('wTempoCnt',1); g.poke('wSong',k)
def check(ch,k,bars):
    name=['Round','Works','Round','Home'][k]; tempo=[15,12,21,16][k]; me,a,b,_=music.song(name); ev=[me,a,b][ch]
    FR=70224/4194304; total=bars*6*tempo*FR; x=rec(ch,k,total+1)[:,0].astype(float); t=0; bad=[]; n=0; worst=0
    for note,ln in ev:
        s=t*tempo*FR; d=ln*tempo*FR; t+=ln
        if s+d>total: break
        if not note: continue
        f=440*2**((note-1+36-69)/12)*(.5 if ch==2 else 1)
        seg=x[int((s+.045)*RATE):int((s+min(d,.6)-.01)*RATE)]; seg=seg-seg.mean()
        if abs(seg).max()<40: bad.append((t,note,'silent')); continue
        F=np.fft.rfft(seg*np.hanning(len(seg)),1<<18); fr=np.arange(len(F))*RATE/(1<<18); w=(fr>f*.7)&(fr<f*1.42); pk=fr[w][np.argmax(abs(F[w]))]; c=1200*np.log2(pk/f); n+=1; worst=max(worst,abs(c))
        if abs(c)>25: bad.append((t,note,round(c)))
    return f'{name:6} channel {ch+1}: {n} notes right, worst {worst:.0f} cents out, wrong: {bad[:6]}'
if __name__=='__main__':
    k=int(sys.argv[1]); 
    for ch in range(3): print(check(ch,k,[72,36,8,48][k]),flush=True)
    m=rec(None,k,40).astype(float)
    r=[np.sqrt((lambda q:(q-q.mean())**2)(rec(c,k,20)[:,0].astype(float)).mean()) for c in range(4)]
    print(f'   whole mix peak {abs(m).max():.0f} of 32767; loudness by channel',[round(v) for v in r])
