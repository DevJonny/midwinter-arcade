"""The short recording: the first part of the round, and nothing of how it ends."""
from play import *
import subprocess, wave
RATE=48000; g=GB(rate=RATE); K_=4; frames=[]; au=[]; on=[True]
PAL=np.array([[8,24,32],[52,104,86],[136,192,112],[224,248,208]],np.uint8)
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','160x144','-r','59.7275','-i','-','-vf','scale=960:864:flags=neighbor','-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','/tmp/v.mp4'],stdin=subprocess.PIPE)
cnt=[0]
def film(s):
    a=s.audio()
    if on[0]: ff.stdin.write(PAL[s.shades()].tobytes()); au.append(a); cnt[0]+=1
def fade(n=20):
    if au:
        x=np.concatenate(au[-n:]).astype(float); x*=np.linspace(1,0,len(x))[:,None]; au[-n:]=[x.astype(np.int16)]
class Slow(Player):
    def tap(s,k):
        super().tap(k)
        if k=='B': s.g.run(26)
    def read(s): 
        g=s.g; q=0
        while q<40:
            if g.r('wBox'): g.run(150 if on[0] else 20); g.run(3,'A'); q=0
            else: g.run(1); q+=1
        s.settle()
g.run(300); g.film=film; g.audio(); P=Slow(g)
g.run(330); g.press('START'); g.run(280); on[0]=False; fade()
while g.r('wShow')==0: g.run(14,'A'); g.run(10)
g.run(30); on[0]=True; g.run(100); g.run(3,'A'); g.run(50); P.settle(); P.exit('R'); P.go(model.near((2,3),1)); P.face((2,3)); g.run(3,'A'); g.run(190); g.run(3,'A'); g.run(110); g.run(3,'A'); g.run(170); on[0]=False; fade(); P.read()
P.exit('R'); on[0]=True; P.talk((4,4),1); g.run(30); P.tap('B'); g.run(70); P.exit('R'); g.run(20); on[0]=False; fade(); P.exit('L'); P.exit('L'); P.exit('D'); P.talk((1,6),0); P.talk((6,4),1); P.go(lambda s:s[0]==48)
on[0]=True; P.exit('R'); P.go(model.near((8,2),1)); P.face((8,2)); g.run(3,'A'); g.run(150); on[0]=False; fade(); P.read(); P.exit('L'); P.exit('U'); P.talk((4,1),1); P.go(lambda s:s[0]==14)
on[0]=True; P.exit('U'); m=model.Room('YARD',P.flags()); path,_=m.solve(P.state()[0],P.state()[1],lambda s:s[0]==5)
for k in path[:26]: P.tap(k)
g.run(20); fade(60)
ff.stdin.close(); ff.wait(); x=np.concatenate(au); w=wave.open('/tmp/a.wav','wb'); w.setnchannels(2);w.setsampwidth(2);w.setframerate(RATE);w.writeframes(x.astype('<i2').tobytes()); w.close()
print(cnt[0]/59.73,len(x)/RATE)
subprocess.run(['ffmpeg','-y','-loglevel','error','-i','/tmp/v.mp4','-i','/tmp/a.wav','-c:v','copy','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',H+'/build/second-post.mp4'],check=True)
