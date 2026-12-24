"""The tunes. One token is one quaver: a note, '-' to hold, '.' to rest. Six to a bar."""
N={'C':0,'C#':1,'D':2,'D#':3,'E':4,'F':5,'F#':6,'G':7,'G#':8,'A':9,'A#':10,'B':11}
def num(t): return (int(t[-1])-2)*12+N[t[:-1]]+1     # C2 = 1
CH={'Am':'A C E','G':'G B D','F':'F A C','C':'C E G','Dm':'D F A','E':'E G# B','A':'A C# E'}
A1='''A4 - - - E5 -|D5 - C5 - B4 -|C5 - - - A4 -|E4 - - - - -|A4 - - - E5 -|D5 - C5 - D5 -|E5 - - - - -|- - - - . .
|F5 - - - E5 -|D5 - - - C5 -|B4 - C5 - D5 -|C5 - - - A4 -|F4 - - - A4 -|G#4 - A4 - B4 -|A4 - - - - -|- - - - . .'''
AC='Am G F C Am Dm E E Dm G G Am Dm E Am Am'
A2='''A4 - - B4 E5 -|D5 E5 C5 - B4 -|C5 - - D5 A4 -|E4 - - - G4 -|A4 - - B4 E5 -|D5 - F5 - D5 -|E5 - - - - -|- - . . E5 -
|F5 - G5 F5 E5 -|D5 - E5 D5 C5 -|B4 - C5 - D5 -|C5 - - B4 A4 -|F4 - A4 - D5 -|C5 - B4 - G#4 -|A4 - - - - -|- - - - . .'''
B='''G4 - C5 - E5 -|G5 - - - E5 -|F5 - - - D5 -|B4 - - - - -|A4 - D5 - F5 -|A5 - - - G5 -|E5 - - - - -|- - - - . .
|F5 - E5 - D5 -|E5 - D5 - C5 -|D5 - C5 - B4 -|C5 - - - A4 -|F4 - - - A4 -|G#4 - - - B4 -|A4 - - - - -|- - - - . .'''
BC='C C Dm G Dm F C C Dm Am E F Dm E Am Am'
IN='|'.join(['. . . . . .']*8); IC='Am G F E Am Dm E Am'
FIN='''A4 - - - E5 -|D5 - C5 - B4 -|C5 - - - A4 -|E4 - - - - -|A4 - - - E5 -|D5 - F5 - D5 -|E5 - - - - -|- - - - . .
|F5 - G5 F5 E5 -|D5 - E5 D5 C5 -|B4 - C5 - D5 -|C5 - - - A4 -|F4 - A4 - D5 -|C5 - - - B4 -|C#5 - - - - -|- - E5 - - -|A5 - - - - -|- - - - - -|. . . . . .'''
FC='Am G F C Am Dm E E Dm G G Am Dm E A A A A A'
J1='''D5 - E5 F5 - E5|D5 - A4 C5 - A4|D5 - E5 F5 G5 A5|G5 - E5 C5 - -|D5 - E5 F5 - E5|D5 - A4 C5 - D5|E5 F5 E5 C5 - E5|D5 - - - - .'''
JC='Dm Am Dm C Dm F C Dm'
J2='''A5 - F5 A5 - F5|G5 - E5 C5 - E5|F5 - D5 A4 D5 F5|E5 - - A4 - -|A5 - F5 A5 - D5|C5 - A4 G4 - E5|F5 E5 D5 E5 - C#5|D5 - - - - .'''
JD='Dm C Dm Am Dm C A Dm'
JI='|'.join(['. . . . . .']*4); JJ='Dm C Am Dm'
SONGS={'Round':([A1,A2,B,A1,IN],[AC,AC,BC,AC,IC],'waltz',True),'Works':([J1,J1,J2,J2,JI],[JC,JC,JD,JD,JJ],'jig',True),
       'Home':([A1,B,FIN],[AC,BC,FC],'waltz',False)}
def melody(ms):
    ev=[]
    for i,b in enumerate(x for m in ms for x in m.replace('\n','').split('|')):
        t=b.split(); assert len(t)==6,(i,b)
        for q in t:
            if q=='-': ev[-1][1]+=1
            elif q=='.' and ev and ev[-1][0]==0: ev[-1][1]+=1
            else: ev.append([0 if q=='.' else num(q),1])
    return ev
def tones(c,lo):
    """chord tones going up from lo"""
    pc=[N[x] for x in CH[c].split()]; o=[]
    n=lo
    while len(o)<4:
        if (n-1)%12 in pc: o.append(n)
        n+=1
    return o
def low(p,lo):
    n=lo
    while (n-1)%12!=p: n+=1
    return n
def parts(cs,kind):
    bass,arp,n=[],[],0; C=' '.join(cs).split()
    for i,c in enumerate(C):
        pc=[N[x] for x in CH[c].split()]
        r=low(pc[0],num('E3')); f=low(pc[2],num('E3'))      # the wave channel sounds an octave under this
        t=tones(c,num('A3') if kind=='waltz' else num('C4'))
        if kind=='waltz': bass+=[[r,4],[f,2]]; arp+=[[0,1],[t[0],1],[t[1],1],[t[2],1],[t[1],1],[t[0],1]]
        else: bass+=[[r,2],[0,1],[f,2],[0,1]]; arp+=[[0,1],[t[0],1],[t[1],1],[0,1],[t[2],1],[t[1],1]]
    return bass,arp
def song(k):
    m,c,kind,loop=SONGS[k]; me=melody(m); b,a=parts(c,kind)
    if k=='Home':
        # let the last chord ring
        L=6*4; 
        def cut(e,tail):
            tot=0;o=[]
            for n,l in e:
                if tot>=sum(x[1] for x in e)-L-6: break
                o.append([n,l]);tot+=l
            return o+tail
        a=cut(a,[[num(x),1] for x in 'A3 C#4 E4 A4 C#5 E5'.split()]+[[num('C#4'),18],[0,6]]); b=cut(b,[[num('A3'),24],[0,6]])
    T=[sum(l for _,l in e) for e in(me,b,a)]; assert len(set(T))==1,(k,T)
    return me,a,b,loop
def asm():
    o=['SECTION "Music", ROMX','MusicBank::']
    for k in SONGS:
        me,a,b,loop=song(k)
        o.append(f'Song{k}:: dw .m,.a,.b')
        for t,e in(('m',me),('a',a),('b',b)): o.append(f'.{t}: db '+','.join(f'{n},{l}' for n,l in e)+(',$FF' if loop else ',$FE'))
    o.append('SECTION "Notes", ROM0\nNoteTable::')
    for n in range(60):
        f=440*2**((n+36-69)/12); o.append(f' dw {2048-round(131072/f)}')
    return '\n'.join(o)+'\n'
if __name__=='__main__':
    for k in SONGS:
        me,a,b,l=song(k); print(k,sum(x[1] for x in me)//6,'bars',max(x[0] for x in me))
        # clashes: a melody note on a beat, a semitone from a chord tone under it
        C=' '.join(SONGS[k][1]).split(); t=0
        for n,ln in me:
            if n and t%2==0:
                pc=[N[x] for x in CH[C[t//6]].split()]; p=(n-1)%12
                if p not in pc and ln>=2: print('  bar',t//6+1,'beat',t%6//2+1,'non-chord',p,C[t//6],'len',ln)
            t+=ln
