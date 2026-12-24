from art import *; from game import *
from collections import defaultdict
J=load(14105);M0=MAPS[0];RM=[(m[3],cells(m[5])) for m in J['moves']];OUT,SETS=score(RM,M0);WL=legal(J,M0)
TOT=sum(o['pts'] for o in OUT)+5*SETS+WL
CSS='''
.r{padding:12mm 13mm 0;font-size:3.5mm;line-height:1.33}
.r h1{font-size:15mm;line-height:1;margin:0}.r h2{font-size:5.1mm;line-height:1.1;margin:0 0 1.2mm}.r p{margin:0 0 2mm}
.lead{font-style:italic;font-size:4.7mm;line-height:1.3;margin:1.5mm 0 1.5mm!important}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 9mm;margin-top:4mm}
.r section{margin:0 0 3.6mm}ol{margin:0;padding-left:5.4mm}li{margin:0 0 1.5mm;padding-left:.6mm}li::marker{font-weight:700}
table{border-collapse:collapse;width:100%}td{padding:.75mm 0;border-top:.2mm solid #111;vertical-align:top}td:last-child{text-align:right;font-weight:700;white-space:nowrap}
.need{border-top:.5mm solid #111;border-bottom:.5mm solid #111;padding:1.8mm 0;margin-top:3mm}
.row{display:flex;gap:6mm}.cap{font-size:3.4mm;line-height:1.32;margin-top:2mm!important}svg{display:block}
'''
def crop(body,a,b,c0,r0,nc,nr,w):
    c=10;return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}mm" viewBox="{c0*c-.3} {r0*c-.3} {nc*c+.6} {nr*c+.6}" font-family="Av" fill="#111" style="border:.3mm solid #111">{body}</svg>'
def turn(extra,w=56,**k):
    r=RM[:5]+([extra] if extra else [])
    return crop(grid(M0,0,0,10,seed=4)+home(r,M0,0,0,10),0,0,1,0,9,8,w)
def one(k):return grid([k],0,0,10,frost=False)
LEG=[(one('f'),'turnip'),(one('*'),'glow-worm'),(one('#'),'stone'),(one('~'),'water')]
def rules():
    return f'''<div class="r"><h1>Underwinter</h1>
<p class="lead">Snow is coming to the hill. You have eighteen days to dig a home, and everyone wants to move in.</p>
<div class="need"><b>You need</b> two ordinary dice, and for each player a pencil and one hillside sheet. Any number can play, or just you, in about twenty minutes. Hazel Bank is the gentler hillside to start on. Everyone in a game uses the same one.</div>
<div class="two"><div>
<section><h2>Each day</h2><ol>
<li><b>Roll both dice.</b> With other players, one person rolls and everybody uses the same two numbers on their own sheet.</li>
<li><b>Choose which die digs.</b> It gives the shape of today’s room. The other die says which animal moves in. The sheet shows what each number means.</li>
<li><b>Draw the room</b> around squares of the grid. You can turn the shape and flip it over. It must touch the way in or a room you have already dug. It can’t cover another room, a stone, water or a frozen row.</li>
<li><b>Draw who lives there</b> and tick one of that animal’s four boxes. When all four are ticked, no more can move in.<br><b>Or make it a larder:</b> ignore the second die and draw a jar.</li>
<li><b>Cross off a day</b> on the calendar.</li></ol></section>
<section><h2>Touching</h2><p>Two squares touch if they share a side. Corners don’t count.</p></section>
<section><h2>Feeding everyone</h2><p>An animal is fed if its room touches a larder. One larder feeds every room it touches. An animal is also fed if there is a turnip inside its own room.</p>
<p>A hungry animal scores nothing, but it still counts as a neighbour for the others.</p></section>
<section><h2>Frost</h2><p>After the sixth day of October the top two rows freeze, and after the sixth day of November so do the next two. You can’t dig there any more. Rooms you already have there are safe, and new rooms can still touch them.</p>
<p>Dig below each dashed line before it freezes, or you could be shut in.</p></section>
<section><h2>In the ground</h2><div style="display:flex;justify-content:space-between;text-align:center;margin-top:2mm">{"".join(f'<div style="width:19mm"><svg style="margin:0 auto 1mm" width="12mm" height="12mm" viewBox="-.3 -.3 10.6 10.6">{b}</svg>{n}</div>' for b,n in LEG)}</div></section>

</div><div>
<section><h2>When the dice are awkward</h2>
<p><b>Doubles are lucky.</b> You can turn one of the two dice to any number you like, free.</p>
<p><b>Glow-worms</b> light the way. You start with one, already circled at the foot of the sheet. When a room uncovers another, circle the next. On a later day you can cross out a circled glow-worm to turn one die to any number. Use only one a day, and not on a double.</p>
<p><b>Scrape.</b> On any day you can ignore the dice, dig a single square and make it a larder.</p>
<p>If you can’t dig even one square, just cross off the day.</p></section>
<section><h2>When the snow comes</h2><p>After eighteen days, add up your fed animals and write each total in its box.</p>
<table>
<tr><td>Badger: each square of its room</td><td>1</td></tr>
<tr><td>Mole: the number beside the lowest row its room reaches</td><td>1 to 5</td></tr>
<tr><td>Toad: each water square its room touches</td><td>2</td></tr>
<tr><td>Rabbit: each different kind of room it touches, counting larders and other rabbits</td><td>1</td></tr>
<tr><td>Mouse: each mouse room it touches</td><td>2</td></tr>
<tr><td>Hedgehog: 5, less 2 for each animal room it touches, but never below 0. Larders don’t disturb it</td><td>up to 5</td></tr>
<tr><td>Larder: each turnip inside it</td><td>2</td></tr>
<tr><td>Full house: each set of all six animals, fed</td><td>5</td></tr>
<tr><td>Glow-worm: each one circled and not used</td><td>1</td></tr></table></section>
<section><h2>How did you do?</h2><p>The highest score wins. If it’s a tie, the player with more fed animals wins. On your own, see what sort of home you’ve made:</p>
<table><tr><td>A draughty hole</td><td>under 40</td></tr><tr><td>Dry, at least</td><td>40 to 49</td></tr><tr><td>Snug</td><td>50 to 59</td></tr><tr><td>The talk of the hedgerow</td><td>60 to 69</td></tr><tr><td>The finest house under the hill</td><td>70 or more</td></tr></table></section>
</div></div></div>'''
def example():
    toad=RM[5];mole=(1,{(5,4),(5,5),(5,6)});lard=(6,mole[1])
    a,_=score(RM[:5]+[toad],M0);b,_=score(RM[:5]+[mole],M0);assert a[5]['pts']==4 and b[5]['pts']==4 and b[5]['fed'] and J['moves'][5][:2]==[3,2]
    d=lambda n:f'<svg style="display:inline-block;vertical-align:-1mm" width="5mm" height="5mm" viewBox="-.3 -.3 8.6 8.6">{die(0,0,8,n)}</svg>'
    by=defaultdict(list)
    for i,(o,(k,c)) in enumerate(zip(OUT,RM)):by[k].append((i+1,o))
    nm=['Badgers','Moles','Toads','Rabbit','Mice','Hedgehogs'];rows=''
    def L(x):x=[str(q) for q in x];return x[0] if len(x)==1 else ', '.join(x[:-1])+' and '+x[-1]
    for k in range(6):
        v=by[k];ad=' + '.join(str(o['pts']) for _,o in v);rows+=f'<tr><td><b>{nm[k]}</b> in {L([i for i,_ in v])}{": "+ad if len(v)>1 else ""}</td><td>{sum(o["pts"] for _,o in v)}</td></tr>'
    nt=sum(o['food'] for _,o in by[6]);rows+=f'<tr><td><b>Larders</b> in {L([i for i,_ in by[6]])}: {nt} turnips</td><td>{2*nt}</td></tr><tr><td><b>Full house:</b> {["","one set"][SETS]} (only one rabbit)</td><td>{5*SETS}</td></tr><tr><td><b>Glow-worms</b> unused</td><td>{WL}</td></tr><tr><td><b>Total</b></td><td>{TOT}</td></tr>'
    big=f'<svg xmlns="http://www.w3.org/2000/svg" width="119mm" viewBox="-6 -.4 126.5 90.8" font-family="Av" fill="#111">{grid(M0,0,0,10,seed=4)}{home(RM,M0,0,0,10,nums=True)}{"".join(T(-3,y*10+6.3,str(DEPTH[y]),3.8,"middle",700) for y in range(9))}</svg>'
    assert OUT[9]['pts']==3 and OUT[15]['pts']==4 and OUT[3]['pts']==5
    return f'''<div class="r"><h2 style="font-size:8mm;margin-bottom:2mm">One day in October</h2>
<p>It is the last day before the first frost. You roll {d(3)} and {d(2)}. A 3 is a straight room or a toad. A 2 is a corner room or a mole.</p>
<div class="row" style="margin-top:3mm"><div style="width:57mm">{turn(None,57)}<p class="cap"><b>Before.</b> Two larders share the middle with a hedgehog and a mole. A third is up at the top left.</p></div>
<div style="width:57mm">{turn(toad,57)}<p class="cap"><b>Dig with the 2, invite the 3.</b> The toad’s corner room touches two water squares, for 4 points. No larder touches it, but the turnip inside feeds it.</p></div>
<div style="width:57mm">{turn(mole,57)}<p class="cap"><b>Dig with the 3, invite the 2.</b> The mole’s room reaches a row marked 4, for 4 points. It touches the larder above, so it is fed, and it opens the way down.</p></div></div>
<p style="margin-top:1mm">Both are worth 4 today. The toad takes a good spot by the water. The mole gets you deeper before November’s frost. Or you could make either room a larder and feed whoever comes next. This player chose the toad.</p>
<h2 style="font-size:8mm;margin:5mm 0 2.5mm">The same burrow when the snow came</h2>
<div class="row"><div>{big}</div><div style="flex:1"><table>{rows}</table></div></div>
<div class="two" style="margin-top:3.5mm"><div>
<p>The small number in each room is the day it was dug.</p>
<p><b>Room 4</b> was a roll of 3 and 4. The player crossed out a glow-worm to turn the 4 into a 6, and got a hedgehog in a straight room. It touches only a larder, so it scores the full 5.</p>
<p><b>Room 8</b> was a double 1. One die was turned to a 6, for another hedgehog.</p></div><div>
<p><b>Room 10</b>, the rabbit, touches a larder, two moles and a badger. That is three different kinds, so it scores 3.</p>
<p><b>Room 16</b>, a mouse, touches the mice in 15 and 18, for 4. The mice in 15 and 18 each touch only one mouse, for 2 each.</p>
<p>When you’ve finished counting, draw in doors, lamps and blankets.</p></div></div></div>'''
def pages(sheet):return [rules(),example(),sheet(MAPS[0],'Hazel Bank','',4),sheet(MAPS[1],'The Old Quarry','',9)]
