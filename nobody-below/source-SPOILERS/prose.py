F={}
F['START-HERE.txt']='''
                          N O B O D Y   B E L O W

Sunday 8 November 2026

Hello,

We haven't met. A friend of a friend says you are the person to ask when
there is a computer and nobody knows what is on it.

My sister Tamsin Orrell is Records Manager at Harrowich Deep Store, which is
a salt mine in Cheshire that looks after other people's paper. On Friday the
23rd of October she went to work and she didn't come to my birthday lunch on
the Sunday, and nobody has seen her since. The door says she left. Her car
was in the station car park. Her employer says valuable things are missing,
that her name is on all of it, and that she has gone wherever people go.

The police looked at it for an afternoon. They have it down as "left of her
own accord", which is a phrase I have come to hate.

Then on Thursday her work laptop turned up on my doorstep, in a cracker box,
with no note. I don't know who sent it. I can turn it on and that's my limit.
I have copied everything off it into the folder called disk. The other
folder, statements, is what her colleagues told the company's own enquiry.
Her director sent me those, for transparency. He used the word three times.

One person there has been very kind and rings every Sunday to see how I am
and whether I've heard from her. Otherwise it has all gone quiet.

She labels her spice rack by date of acquisition. She did not rob anybody.
She'd have left a receipt.

What I need to know is this:

    1.  How many boxes were robbed?
    2.  Who did it, and saw to it that Tamsin disappeared?
    3.  Which gallery of the mine was she in when everybody thought she had
        gone home?
    4.  Who brought her out?
    5.  How long was she down there, from the wind that took her down to the
        wind that brought her up?
    6.  Where is she now?

I am told I'm assuming a lot in numbers three to six. Please find out.

                                                        Bea Orrell


-----------------------------------------------------------------------------
HOW TO DO THIS

There's nothing to install and nothing to launch. This folder is the whole
case. Open a terminal in it and use what you already have:

    ls -a      less      grep -ri salt .      sort      diff -r      awk -F,
    git log    open picture.jpg

Some of it is letters and some of it is logs. You won't need to know any
trick with a name. Keep a notebook.

When you think you know, run      sh accuse
It asks Bea's six questions and tells you how many you have right, though not
which. Get all six and it will open what's in "sealed". It reads one other
file in this folder and writes nothing. It is short, and you're welcome to read it.

If you are stuck, the folder called hints has nine notes, from gentle to
blunt. They're scrambled, so you can't read one by accident. To read the first:

    tr 'A-Za-z' 'N-ZA-Mn-za-m' < hints/1

hints/index says what each is about without giving anything away.
'''
N='disk/notes/'
F[N+'how-the-logs-work.txt']='''
HOW THE LOGS WORK
(for whoever has this job after me, or me, after a holiday)      T.O.

This laptop copies things to itself at half past eleven every night. I set it
up in 2024 after the Great Printer Incident. It stays on my desk, plugged in,
and will go on doing it whether or not anybody thanks it. Three kinds of thing:

office/       The shared drive: door log, bench bookings, weighings, petty
              cash. Anybody on the staff can open and change these. So I keep
              a separate copy each Sunday, last three Sundays, in folders
              named by date. When someone says "it was always like that", I
              check.

              Door readers:
                FRONT    the front door
                BANK     top of the shaft. DOWN as you get in the cage, UP as
                         you get out. It counts badges. It can't count people.
                BENCH    conservation bench, Gallery 2
                SERVER   Ify's cupboard

machines/     Straight out of the machines themselves. Nobody but the
              machines can write to them.

  winder/     The cage. One line per wind, numbered by the winder in the order
              they happened. Empty winds aren't recorded.
                class    MEN or GOODS. Never both, by law and by Dilys.
                mode     AUTO  you press the button. Works 06:00 to 20:00 only.
                         KEY   the engineer's key is in. Any hour.
                               Two keys: Dilys's, and one in Gerald's safe.
                load_kg  what is in the cage, to the nearest kilo or so.
              Dilys says it's the only honest thing on the site.

  barrier/    Car park barrier. Reads number plates.

  air/        One sensor in each gallery, every fifteen minutes. Temperature,
              humidity, carbon dioxide. It is a condition of our insurance
              that we collect this, and in seven years no one has read it, me
              included. One file a day. It keeps a month and then forgets.
                Gallery 9 never had a sensor. 11's is broken, and has said
                5000 since 2022. 13 is damp. Fresh air is about 420. The
                working galleries go up a bit when there are people in them,
                because people breathe, and come down again after.

  CLOCKS.     The winder, the barrier, the door readers and the clock on
              Lowell's wall all set themselves by the radio, so they agree
              with each other and with your phone. The air logger is on
              Greenwich time all year round. The man who fitted it said not
              to touch it, as it upsets the drift correction. I have not
              touched it.

mail/, daybook/ and catalogue/ get copied too. The catalogue is a git
repository because I wanted to know who changed what. Every night it does a
fetch and nothing else. I merge by hand, in the morning, with tea.
'''
F[N+'todo.txt']='''
TODO

  [x] October audit, weigh all 60
  [x] weigh the odd ones again, properly, with the good scale
  [x] weigh myself (as a control) (60, with boots) (fine)
  [ ] Bea: cake. NOT coffee. She says she likes coffee. She doesn't.
  [x] ask Dilys if the week at the seaside is still on offer
  [ ] who booked Kell's van in my name?? what core samples??
  [x] finish Lowell's essay (it's good!)
  [ ] bench bookings with nobody's initials. Somebody's always in a hurry.
      I will not fill them in for people. That's the point of initials.
  [ ] Gallery 12: why is there a new padlock on a gallery nobody uses?
      Nobody I've asked knows. Haven't asked everybody.
  [ ] eat a vegetable
'''
F[N+'audit-october.txt']='''
OCTOBER AUDIT. Working notes. 19th to 21st

Paper loses a bit of weight in its first year down here, then settles. After
that a box should weigh the same every quarter to within the thickness of its
label. That's the whole idea of the weigh. Nobody's ever failed it.

Mon.  Boxes in Gallery 1, 2. Some of these are wrong. Not all lighter! Some
      are HEAVIER. You can't steal something and leave more behind.

Tues. Oh, but you can, if you have to guess.

      Opened the Achterberg box to scan the Months of the Dockside for
      Constance. Tissue on top. Under the tissue, bin bags. In the bin bags,
      salt. (photos/IMG_2044.jpg) Somebody has weighed it out by hand and
      come within half a kilo. Took some trouble. I find that worse.

Wed.  Finished. Numbers are in the weighings, on the drive.

      Two of the odd ones are only honest changes and are in the catalogue as
      such: clients asked for things back. Check before you panic.

      The others I have not opened. If I open them I will be the last person
      to have opened them.

      It isn't just the money. I went and looked at my own descriptions. "28
      watercolours, by Ada Lisle." I wrote that in 2019 and I haven't looked
      at them since. I kept them so well that I didn't notice they'd gone.
'''
F[N+'found-in-boxes.txt']='''
THINGS FOUND IN BOXES THAT ARE NOT ON THE LIST (running)

  - a sandwich, 1974 (est.)
  - a live moth, which looked at me as though I was late
  - one half of a letter ending "and that is why I could never"
  - the other half, four years later, different client: "abide a trombone"
  - a pressed bus ticket, a pressed flower, a pressed spider
  - 1 key, no lock
  - 1 lock, no key. No they don't. I tried.
  - an IOU for one pony
  - salt                                     <- 20 Oct. Not funny, this one.
'''
F['disk/.zsh_history']='''
cd /Volumes/office
ls
open ~/photos/IMG_2044.jpg
grep -ri "padlock" .
awk -F, '{ d = $5 - $4; if (d > 0.1 || d < -0.1) print $1, d }' weighings.csv
awk -F, '{ d = $5 - $4; if (d > 0.1 || d < -0.1) print $1 }' weighings.csv | wc -l
awk -F, '$5 == ""' bench-bookings.csv
sort -t, -k3 bench-bookings.csv | less
grep -h BENCH door-*.log | awk '$5 == "023"' | tail
cd ~/cd catalogue
git log --oneline
git log -p -- boxes/HD-0420.txt
git status
git commit -am "October audit: weighed as found, nothing altered"
man awk
man awk | grep -i "why"
cal 10 2026
'''
M=[]
def mail(when,frm,to,sub,body,box='inbox',slug=None,extra=''):
    import datetime as D
    t=D.datetime.strptime(when,'%Y-%m-%d %H:%M')
    s=slug or frm.split()[0].lower()
    F[f'disk/mail/{box}/{t:%Y-%m-%d_%H%M}_{s}.txt']=f'From:    {frm}\nTo:      {to}\nDate:    {t:%a} {t.day} {t:%b %Y %H:%M}\nSubject: {sub}\n{extra}\n{body.strip()}\n'
T='Tamsin Orrell';ALL='All staff'
mail('2026-08-05 19:12','Dilys Vaughan',T,'Your tally','''
Tamsin

Third time this week 17 is on the board back to front. A tally is read from
the front. If I have to turn it over to see who it is then it is not a tally,
it is a brass disc.

D. Vaughan
Winding''')
mail('2026-08-06 08:40',T,'Dilys Vaughan','Re: Your tally','''
Dear Dilys,

My gran's father was a Wieliczka man, a salt miner, and she said you never
show a mine your number, or it will call it. I've hung it with its face to
the wall every day for eleven years and I've come up every time, so I'm
afraid the evidence is all on my side.

You always know which is mine, anyway. It's the one that's back to front.

T.''','sent','to-vaughan')
mail('2026-08-14 11:02','Gerald Pask',ALL,'Looking Forward, Together','''
Colleagues,

As you may have heard (Colin), the Board is in early dialogue with a partner,
Continuum Storage Solutions, about a shared future. I want to stress that
nothing has been decided and that no one should read anything into the men with
the tape measures.

There will be no redundancies at this time. I would ask everyone to notice the
care with which I have chosen those words.

Gerald Pask MBA
Director''')
mail('2026-09-01 09:15','Marcus Thwaite',T,'Welcome back','''
Tam!

How was the Dyke? Did you walk all of it, or did you find a wall with a view
and a flask and sit there till it was over? No judgment. I know which I'd do.

It's been dull here without you. Robin is off too, so I've had nobody to
talk to at the bench but Lady Ursula's dogs. I got the little spaniel out
again. Nobody's looked at that picture since 1951, do you realise? A hundred
and fifty metres of rock on top of it and a barcode. I do sometimes wonder
what we think we're doing. A thing that nobody looks at isn't kept, Tam. It's
only buried carefully.

Sorry. Tuesday that thinks it's a Monday. Come down for a coffee and tell me about the sheep.

M.''')
mail('2026-09-10 03:22','Lowell Finch',T,'favour','''
Hi Tamsin, only if you have time. It is my second essay for the OU and its on
the Mill on the Floss. You said you read it. Could you say if it makes sense,
esp. the bit about the river, I have written "the river is basically a door"
and now I cant tell if thats clever or if its just 3am.

Please dont say anything to Mr Pask as I am sposed to be doing rounds.

Lowell
(gatehouse)''')
mail('2026-09-11 12:20',T,'Lowell Finch','Re: favour','''
Lowell, it's clever AND it's 3am. Keep the door. Notes attached, mostly
commas.

I'd do at least some of the rounds, though.

T.''','sent','to-finch')
mail('2026-09-15 18:50','Dilys Vaughan',T,'That week','''
Tamsin

You said you never get any quiet. My sister left me the chapel house when she
died. It is the one on the card, I have attached it so you can see what you
would be letting yourself in for. No telephone, no television, no neighbours
in winter. There is a harmonium with a mouse in it. Leave both where they are.
You can hear the bell buoy at night, and people either like that or they don't.

Key is under the slate. You need not ask first. Just say you have gone.

D. Vaughan
Winding''',extra='Attached: card.jpg\n')
mail('2026-09-29 15:55','Ifeoma Cole','Marcus Thwaite; Robin Sethi; Tamsin Orrell','Label printer AGAIN','''
Hi all,

Right, the printer. It wants admin on the office drive before it'll print a
label, which is insane, but so is the printer. I'm not in till Thursday so
I've left the admin password on a sticky at the bench. Use it for the printer,
please, and then eat it.

I'll also clean up that label-printer-fix branch in the catalogue at some
point. Ignore it. Everyone else does.

Ify

PS: I'm away from Fri 23rd Oct till the following Thursday. My sister's getting
married in Cork and I'm in charge of 140 chairs. I will not have signal and I
will not have sympathy.''')
mail('2026-10-12 10:08','Constance Achterberg',T,'The Months of the Dockside','''
Dear Miss Orrell,

The gallery in Hull has agreed at last to show Joost's lithographs, all
twenty-four, in the spring. He always said it would happen when he was dead,
and I always said that he was being dramatic.

Might you send me a scan, so that I can choose which goes by the door? I
should like it to be March, with the man asleep on the ropes. That is him, you
know. He said that it wasn't but I have washed that jumper.

I am ninety-one, so if it could be soon.

With warm wishes,
Constance Achterberg''')
mail('2026-10-12 16:31','Ambrose Kell',T,'Booking conf.','''
Confirming yours by phone today.

Fri 13 November, 6.30am. Nine crates, salt core samples, no value declared.
Harrowich Deep Store to a unit in Antwerp, address to follow. To go round by
the side, no need to trouble the office. Paid cash on the day.

A. Kell
Kell & Daughter, Haulage''')
mail('2026-10-13 09:02',T,'Ambrose Kell','Re: Booking conf.','''
Dear Mr Kell,

I haven't booked anything. I didn't ring you, and I don't know of any core
samples. Who was it you spoke to?

Tamsin Orrell''','sent','to-kell')
mail('2026-10-14 17:45','Ambrose Kell',T,'Re: Re: Booking conf.','''
It was a gentleman. Said he was ringing for T. Orrell and to put it in that
name. Very pleasant. Shall I cancel or leave it? I'll leave it in the book
unless I hear, as he's sending a deposit.

A. Kell

(My daughter says I should have asked. She does the asking as a rule.)''')
mail('2026-10-16 20:14','Bea Orrell',T,'SUNDAY WEEK','''
It is my birthday on the 25th in case you had it filed under Miscellaneous.
Lunch, one o'clock, mine. I've invited nobody but you, so it'll be exclusive.

The clocks go back that morning so you have NO excuse. You've a whole extra
hour. You could be early. Imagine it. They'd put up a plaque.

B x''')
mail('2026-10-20 16:58','Robin Sethi',T,'bench computer','''
Hi Tamsin,

You asked who uses the bench computer. It's just the two of us but it's always
logged in as "bench", for the catalogue as well as everything else, because
logging out makes the scanner forget who it is. So if a change says bench, it
was one of us, and I'm afraid that's as good as it gets. I put my own name on
my commits when I remember.

Is something wrong? You had your audit face on.

Robin''')
mail('2026-10-21 17:20',T,'Gerald Pask','October audit','''
Gerald,

The October weigh is finished and it's on the drive. There are boxes that are
the wrong weight, and I have opened one, and what's in it is salt.

The clients have to be told. I'd like to write to them this week.

I'd also like to know which of us it is. I don't enjoy that sentence, but
nobody comes down here except us.

Tamsin''','sent','to-pask')
mail('2026-10-21 17:41','Gerald Pask',T,'Re: October audit','''
Tamsin,

Under NO circumstances does this go to clients before the Continuum business
is signed. Do you understand what a word like "salt" does to a valuation?

Leave it with me. I'm in Manchester on Friday evening with their people. We
shall discuss it on Monday, calmly, with the door shut.

Do not discuss it with anyone else.

G.P.''')
mail('2026-10-22 13:06','Marcus Thwaite',T,'You look awful','''
Tam,

You walked straight past me just now. What's up? If it's the audit, and it's
always the audit, bring me your list. I probably know half the answers:
something's been rehoused, or Robin's put the big scale on the carpet again.

Tomorrow after five, down here? It'll be quiet, the others will have gone. We
can go through it box by box before Gerald sits on it. And leave that good
coat at the bench if you go wandering. The salt gets into everything.

M.''')
mail('2026-10-23 16:52',T,'Bea Orrell','Re: SUNDAY WEEK','''
Sunday, one o'clock, yes. I'm bringing the cake, so don't buy a cake. I know
about you and coffee cake, so I've made a decision on your behalf.

I've one thing to look at downstairs first, and then I'm going home to sleep
for a day.

Funny old week. I'll tell you about it on Sunday. I'd rather tell it to
somebody who doesn't work here.

T x''','sent','to-bea')
mail('2026-10-25 14:20','Bea Orrell',T,'Lunch','''
It's twenty past two. I've rung six times. If you've got the clocks wrong in
the one direction that isn't possible I'll never let you forget it.

Ring me.''')
mail('2026-10-25 17:36','Dilys Vaughan',T,'Board','''
Tamsin

17 was hung face out on Friday. I have turned it round.

D. Vaughan
Winding''')
mail('2026-10-26 10:12','Gerald Pask',ALL,'Tamsin','''
Colleagues,

Has anyone seen or heard from Tamsin? She is not in, and her sister has rung
the office in some distress. If you know anything, please tell me, however
small.

G.P.''')
mail('2026-10-26 10:31','Marcus Thwaite',ALL,'Re: Tamsin','''
Not since lunch on Friday, I'm afraid. I assumed she'd slipped off early. She
had seemed very down all week, and I did wonder whether to say something.

I'll give her sister a ring. Somebody ought to.

Marcus''')
mail('2026-10-27 09:00','Gerald Pask',ALL,'Enquiry','''
Colleagues,

It is with great sadness that I must tell you there appear to be items missing
from the Store, and that the records relating to them are in Tamsin's name.
Her October audit has been withdrawn, as it cannot be relied upon. The police
have been told, and have looked round.

I shall be taking a statement from each of you. The door log has been printed
out and is on my desk, so do please be accurate.

Gerald Pask MBA
Director''')
mail('2026-10-27 21:47','Marcus Thwaite',T,'(no subject)','''
Tam,

I don't suppose that you're reading these. I'm writing anyway.

I just want you to know that nobody here thinks badly of you. We all get
tired. If you've gone somewhere quiet, then I hope it's peaceful, and that you
didn't have long to be frightened in.

I spoke to Bea. She's bearing up.

M.''')
mail('2026-10-29 04:10','Lowell Finch',T,'71!!!!','''
I got 71. The tutor put a tick next to the door.

I know you prob wont see this. I told Mr Pask I dont believe it about you and
he wrote down "loyal" like it was a symptom.

Lowell''')
mail('2026-10-30 16:44','Robin Sethi',T,'miss you','''
Hi Tamsin,

I know I'm writing to nobody. It's odd here. Marcus does your job as well as
his and whistles.

I tried to pull the catalogue this morning and git said it had been a "forced
update" and that my copy and the shared one had gone different ways. I don't
know what that means. You'd have known. You'd have drawn me a little diagram.
I've left mine as it is, in case I break something.

I watered your plant. It was already dead but I didn't like to leave it out.

Robin''')
mail('2026-10-31 11:15','Constance Achterberg',T,'March','''
Dear Miss Orrell,

I don't like to chase. A Mr Pask has written me a letter which I have read four
times and which contains no information.

I only wanted to say that if there has been a mistake, I shan't be cross. I
would just like to know where he is.

Constance Achterberg''')
# --- statements
S='statements/'
H=lambda n,d:f'HARROWICH DEEP STORE\nInternal enquiry. Statement of {n}\nTaken by G. Pask, {d}\n{"-"*62}\n'
F[S+'pask.txt']=H('Gerald Pask, Director','28 October 2026 (by himself)')+'''
I last saw Ms Orrell at about eleven on Friday the 23rd. I left the site a
little after three for a dinner in Manchester with representatives of another
company. There were eleven of us and I spoke at some length. I returned home by
taxi after midnight.

I did receive an audit from Ms Orrell. I asked her not to circulate it for
commercial reasons, which I now see could be misread, and which I ask should
not be.

I note the following. Nine bookings of the conservation bench, for the nine
boxes in question, are signed T.O. The descriptions of those boxes were altered
in the catalogue, in July, by Ms Orrell. Her badge left the building on Friday
at 18:48 and her car followed. A haulier holds a booking in her name for nine
crates. I have run this company for six years, and I am sorry to say it adds up.

The spare winder key is in my safe. I was asked to check, and it is there, with
the seal on it from the March inspection.
'''
F[S+'thwaite.txt']=H('Marcus Thwaite, Head of Conservation','28 October 2026')+'''
Tam and I have worked together for nine years. I would call her a friend.

I went down on Friday at about five to tidy up the bench. I'd told her that I'd
be there if she wanted to talk. She came down a bit later and said she needed to
finish a weigh, so I left her to it and got on. She was quiet. She'd left her
coat on my chair, and she picked it up on her way past. I remember that, for
some reason.

We came up together, a bit before seven. We didn't talk in the cage. At the top
she said "See you Monday," and I said "Get some sleep," and she went out ahead
of me. I got in my car and drove straight home.

I may have said in an email that I last saw her at lunch. I was upset and got
muddled. The door log will bear me out.

I was at home for the whole of that weekend.

I don't want to say anything against her. But those pictures had been down
there for years, and nobody missed them. I can see how a person could start to
think of it as rescuing them.
'''
F[S+'vaughan.txt']=H('Dilys Vaughan, Winding Engineer','29 October 2026, by telephone (on leave)')+'''
I have wound that shaft for nineteen years.

At seven every night I check the tally board. If all the tallies are on the UP
side then there is nobody below, and I write down "Nobody below", and I go home.
On Friday all the tallies were on the UP side. I took the photograph, same as
every night. I wrote what the board said.

I am in the winding house. I cannot see who is in the cage. I see a dial.

Asked if I was on the site on Saturday night: yes. I came in about the load
cell. There is nothing wrong with the load cell. I sat with Lowell and we had
soup, and then I went home. The barrier will tell you when.

Asked if I know where Tamsin is: Mr Pask asked me that and I told him that I am
on my holidays.

I would like it put down that Mr Pask has not asked anybody about the winder.
'''
F[S+'finch.txt']=H('Lowell Finch, Night Gate','28 October 2026')+'''
I came on at seven Friday, bit after. Tamsins car had already gone. Marcuss car
was still in the car park, on its own, I noticed because it was in the way of
the bins. It was gone when I next looked, about nine. There was a taxi came to
the barrier before that and dropped a man off. I didnt see who, it was raining
and he had his hood up. He gave a wave so I waved.

Saturday night Dilys came in around ten past eleven to do something with the
winder. She brought oxtail soup and we had a sit down and a talk. She was asking
about my course. She left about twenty five past one, I saw the clock, she had a
roll of old carpet in the back of the Land Rover for the dogs.

I did all my rounds that night, its in my log. Nothing moved on that site.
Definitely nobody used the cage while Dilys was with me because Id have heard
it, she was in the gatehouse the whole time apart from when she went to do the
load cell.

I might of closed my eyes for a bit.
'''
F[S+'sethi.txt']=H('Robin Sethi, Conservation Assistant','28 October 2026')+'''
I left on Friday at about five, the same as always. I get the 17:20 bus. On the
Saturday I was in Leeds at my nan's, with my nan, who is happy to be asked.

I share the bench with Marcus, and the bench computer too. I didn't change any
descriptions. I was on holiday for the last two weeks of August, and I've seen
that some of the bookings are from then.

I don't think that Tamsin would do this. She once made me fill in a form because
I'd found a paper clip.

Mr Pask asked if Marcus or Tamsin ever stayed late at the bench. Everyone does
now and then. I have. You lose track of time, because there's no window.
'''
F[S+'cole.txt']=H('Ifeoma Cole, Systems (contract)','29 October 2026')+'''
I would love to know what my badge was doing going into the building at 06:52
on Saturday the 24th, because I was in Cork, at my sister's wedding, being
shouted at about chairs. My badge was in my handbag. I have a hundred and forty
witnesses, and a video of me doing the Macarena at what I'm told was one in the
morning.

The door log is a text file on a shared drive. I've been saying so since 2023. I
said so in writing. Anybody with the admin password can put anything they like
in it, and I have a fair idea how many people have had that password, because I
left it on a sticky note.

I didn't touch the catalogue either. I've never deleted anything out of it, only
branches, and I haven't even got round to those.
'''
F[S+'porters.txt']=H('C. Bragg, S. Rao, P. Lomax and J. Unsworth, Store hands','28 October 2026 (together, to save time)')+'''
We went down at the usual time and came up at the usual time and were off the
site by twenty to five, all four of us, as it was Friday.

Colin Bragg wishes it recorded that he saw Tamsin at about three, and that she
asked him who had the key to Gallery 12. He told her that nobody did, it had been
shut since 1962. It was the old powder store, and it's not much bigger than a
caravan. He told her there was nothing down there but the sensor. She said, "Then
what's it keeping out?" He has thought about it since.

Jo Unsworth wishes it recorded that this is all rubbish about Tamsin.
All agree with Jo Unsworth.
'''
# --- day book (Dilys)
DB='''
WINDING HOUSE DAY BOOK. October 2026. D. Vaughan

Thu 1    Wind, light. 6 to 7. Greased the south sheave.          Nobody below.
Fri 2    One late one. Kettle on twice.                          Nobody below.
Mon 5    Mr Pask asked if the winder could be quieter.           Nobody below.
Tue 6    I have considered it.                                   Nobody below.
Wed 7    Rope test, self, 72 kg down, 72 kg up. Good.            Nobody below.
Thu 8    One late one.                                           Nobody below.
Fri 9    Peter Lomax sang in the cage. It carries.               Nobody below.
Mon 12   Rain. Pump 2 on.                                        Nobody below.
Tue 13   Rain. Pump 2 off, on, off.                              Nobody below.
Wed 14   Rope test, self, 72, 72. One late one, evening.         Nobody below.
Thu 15   Men from Continuum. Would not wear the hats. Did
         not go down, then.                                      Nobody below.
Fri 16   Brass polished. All eleven.                             Nobody below.
Mon 19   Quiet. T.O. up and down with her scale.                 Nobody below.
Tue 20   T.O. again. Changed the lamps.                          Nobody below.
Wed 21   Rope test, self, 72, 72. T.O. again. Something is
         wrong with that girl and it is not her chest.           Nobody below.
Thu 22   Fog. Could not see the headframe from the house.        Nobody below.
Fri 23   Board checked 7 pm. All up.                             Nobody below.
Sat 24   Not on shift. Did the week's loads at home, at the
         kitchen table, as I do. Went into town before the
         shops shut. Came in late about the load cell.
         Load cell is good.
Sun 25   Not on shift.                                           Nobody below.
Mon 26   D. on leave all week, first time I can remember.
         I am doing the board. C. Bragg                          Nobody below
Tue 27   As above. CB                                            Nobody below
Wed 28   As above. Where does she keep the biscuits. CB          Nobody below
Thu 29   Found them. CB                                          Nobody below
Fri 30   As above. CB                                            Nobody below
'''
F['disk/daybook/2026-10.txt']=DB
r='''
GATEHOUSE NIGHT LOG. L. Finch. (Tues and Weds is the agency)

'''
q={'Thu 22 Oct':'Foggy. Heard an owl, or a hinge.','Fri 23 Oct':'Raining. Taxi came to the barrier 10 to 9, one gent. Waved.',
'Sat 24 Oct':'D. Vaughan in 23:10, winder. Soup!! And a box of Jacobs crackers. D. Vaughan out 01:25.','Sun 25 Oct':'Quiet.','Mon 26 Oct':'Everyone upset about Tamsin.','Thu 29 Oct':'71!!!','Fri 30 Oct':'Quiet.','Sat 31 Oct':'Three kids, one sheet. Gave them a Jacobs cracker each, all I had left.'}
for k,v in q.items():
    r+=f'{k}   {v}\n'+''.join(f'   {h:02d}:00  round done, all quiet\n' for h in(20,22,0,1,2,3,4,5,6))+'\n'
F['disk/gatehouse/night-log.txt']=r
HINTS=[('where to begin','''Read Bea's letter, then the statements, then disk/notes, starting with
how-the-logs-work.txt. Then the mail, in date order. Tamsin's own shell
history is in disk/.zsh_history and shows how she worked.'''),
('the boxes','''Compare the July and October weights. One of the three Sunday copies still
has both columns. Eleven boxes are out. Two of those have an honest reason,
and the catalogue's git log says what it is.'''),
('who signed for them','''Run diff -r on the 25 October and 1 November office copies. When were those
initials written, and where was Tamsin by then? And where was she on some of
the dates she is supposed to have signed for? Then see whose badge was at the
bench after five on every one of those evenings.'''),
('the catalogue','''In disk/catalogue, git status says main and origin/main have parted company.
Compare them. Look at who the author is, then who the committer is
(git log --format=fuller), and at what day and time the committing was done.
Who was on the site then? Ask the barrier, not only the door.'''),
('that Friday','''The door counts badges. The winder weighs people. Look at the last wind of
Friday the 23rd and at how many badges came up on it. Rides taken alone on
other days will tell you what everybody weighs.'''),
('where she was','''Everybody who goes down must come up. Add up the MEN loads for each day, UP
minus DOWN. Two days in the month don't come to nothing. Then read the air logs
for the evening of the first of them, gallery by gallery.'''),
('who came for her','''Look at Sunday 25 October in the winder log. KEY winds need a key, and the load
down is one person. Then look in the petty cash for something bought twice.
If that person seems to have driven away before the cage moved, ask yourself
what else happened that night, at two o'clock in the morning.'''),
('how long','''The cage went down at 01:41 and came up at 01:12, in that order. The clocks went
back in between. So the 01:12 is an hour later than it looks. Count from the
wind on Friday that carried 60 kg.'''),
('where she is','''Ify's branch label-printer-fix is fetched every night with the rest. Run
git log origin/label-printer-fix. Look at the last box in it, then grep the mail
for the musical instrument, then open the picture that came with that mail.''')]
EPI='''

  Thursday 12 November 2026


  Dear you,

  Bea read me your answers down the telephone box at the end of the lane. I
  made her read them twice. The second time was just because I liked it.

  I'm well. I'm at the chapel house with a harmonium I am not allowed to play
  and a mouse I'm not allowed to move. I have slept a great deal. I leave
  the lights on, and the door open, and D. says that the heating bill can go
  to Gerald.

  You'll want to know what happened, so here it is with the labels on.

  I went down to ask Marcus who had the key to 12, and found that Marcus was in
  12. He had nine crates in there with the lids off. He wasn't even
  embarrassed. He showed me the Ada Lisles. He said, look at them, Tam, when
  did you last look at them? And I did look. That was the trouble. They were so
  lovely that I'd walked right to the back, and he was between me and the door,
  and he said he was very sorry, and he did sound it.

  My coat and lanyard were on his chair, where he'd told me to leave them. So he
  moved my tally, and carried my badge past the reader, and drove my car to the
  station and got a taxi back for his. He thought of everything. Only he'd
  never looked at the winder log, because nobody does, and he hung my tally
  up facing outwards, because he'd known me nine years and never noticed.

  It's very dark in a mine. I had half a flask and a cheese sandwich. I'll
  tell you what I did, because I would like somebody to know. I recited the
  catalogue. I got as far as the pony register. On Saturday morning I heard the
  cage. I shouted until it went up again. I have since learned who was in it.

  D. does her sums on Saturdays. At teatime she was sixty kilos short. Another
  person would have blamed the scale. She checked the scale, and then went to
  the ironmonger's for a padlock the same as his, and she put a hacksaw in her
  boot, waited till Lowell was off, and came down to look behind every door until
  one of them had somebody in it. She said, "You're light." I was, a bit.

  We went up at twelve minutes past one, for the second time that night. There
  was an hour going spare, and we used it.

  Why didn't I go straight to the police? Because the next morning it was all
  in my name, and he'd done it beautifully, and the only proof that he hadn't
  thought to spoil was on a laptop on my desk. If he'd heard I was alive he would
  have had those crates out by dinnertime. And I couldn't tell Bea, because he
  rang her every Sunday to ask if she'd heard from me. She thought it was
  kindness. She's no good at lying. She'd have been so happy.

  I did add the missing box, from the library in the next village, which has
  wifi and one chair. I hoped somebody might look in the branches.

  So D. went back to work, took my laptop out in a cracker box, and we waited for
  somebody who reads logs.

  At half past six tomorrow morning Mr Kell will come round by the side for nine
  crates of core samples. His daughter is doing the asking this time. She's
  bringing a sergeant, who has had your notes since yesterday, and has, I'm
  told, gone very quiet and then asked for a map.

  March is going to Hull. Constance is going to put him by the door.

  I've been thinking about what Marcus said. A thing that nobody looks at isn't
  kept, it's only buried. He was right, you know. He just drew the wrong
  conclusion. You're not supposed to take it away. You're supposed to look.

  Thank you for looking.

                                                          Tamsin

  PS. Bea says she's always liked coffee cake. I have no words.


  ---------------------------------------------------------------------------
  WINDING HOUSE DAY BOOK

  Thu 12 Nov   T.O. telephoned. Has eaten a vegetable.
               Seven o'clock. Checked the board. Checked the dial.

                                               Nobody below. True, this time.
'''
