"""Everything anybody says. Blank line = next page. Wrapped here, to 144 pixels and three lines."""
import sys; sys.path.insert(0,'tools')
import font
T={}
RAW=r'''
@Intro
Kindlemere was emptied in the autumn. In spring the valley will be filled, and the maps will show a lake.

Last week they found a mailbag behind the boiler at the sorting office. It had hung there for twenty years.

Five letters. Nobody lives at any of the addresses.

But a letter is a letter, and this is the longest night of the year, so there is time.

You have the old postman's lantern. It is a good lamp, but slow to forget.
@LampHint
Press B to light the lantern.
@SolidL
The flame won't go out. Something stands here now.
@SolidD
The wick won't catch. Something stood here then.
@SignL
KINDLEMERE welcomes careful walkers.
@SignD
KINDLEMERE. The rest has been painted over.
@GateL
The gate is shut at dusk. It always was.
@AshD
An ash has come down across the lane. It must have stood here a hundred years.
@AshL
The old ash. It is standing up very straight.
@Oake
"Oh! You gave me a turn. We've not had a night man since Wilf."

You give Mrs Oake her letter.

"That's my Robin's hand. He says he's sorry about the boat, and may he come home."

"The daft boy. As if he had to ask."

"Here. He put this in my apron the day he left. Set it somewhere it can get on."

You have an ACORN.

"And mind how you go. Whatever's done by that lamp stays done."
@Oake2
"By water, I'd say. They like their feet wet."
@Oake3
"I've written back already. Three pages, and most of it is what's for tea."
@PostD
POST OFFICE. The shutters are nailed up. There is a slot, and nothing behind it.
@PostD2
A card in the window, gone brown: "SHUT. Gone to live at Robin's. Well, he asked."
@InnL
The Lamb and Lantern. A warm noise comes through the door. You have your round to do.
@InnD
The Lamb and Lantern. Boards on the door, snow on the step.
@WellL
A bucket, a rope, and a long way down, somebody's whistling coming back.
@WellD
The well is capped. A notice says the water will be along in spring.
@WellE
Someone has left a lit candle in a jam jar on the lid.
@ChGateL
The churchyard gate. A good new lock, and a small brass plate: T. GARRICK, SMITH.
@ChGateD
The churchyard gate has rusted into its lock. It won't move now. It would have to have been opened.
@Unlock
The key turns like butter. You prop the gate wide, and it stays that way for twenty years.
@BenchD
A bench, worn at both ends and most of all in the middle. Two letters are cut in the back: E and I.
@PlotL
Bare, wet ground by the brook. No bridge, just a plank and good intentions, and the plank is gone.
@PlotD
Two old gateposts and black water. Nobody ever did build that bridge.
@Plant
You press the acorn into the bank with your thumb.

That is all you do. It takes no time at all.
@SproutL
An oak. It comes up to your bootlace.
@SnowL
A snowman. It is wearing a postman's hat, and doing quite well in it.
@SnowD
A postman's hat, on a heap of snow that remembers being somebody.
@Ivo
"Post? At this hour?" You give Ivo Thwaite his letter.

"From Tam Garrick. He says he's sorry about the hammer. HE'S sorry. I'm the one who lost it!"

"I wrote and told him so, nine weeks back. I thought he'd never answer."

They must have crossed in the bag.

"Well! I'll put the plank down so you can get back over. And I'll let the pond out tonight."

"Iris Pell lost something in it. She won't say what. It'll be dry by the time you want it."
@Ivo2
"Slow work, emptying a pond. Come back in twenty years, it'll be done."
@Garrick
"If that's a bill, I'm out." You give Tam Garrick his letter.

"It's Ivo. He lost my hammer, he says, and he's been too ashamed to come by. I never cared about the hammer!"

"I put a lock on the churchyard over it, so he'd have to go round. What a thing to do."

"Take the key. Leave it open."

You have the CHURCHYARD KEY.
@Garrick2
"I'm off to see Ivo. I'm taking him a hammer."
@Iris
You give Iris Pell her letter. She looks at the back, and then at the pond.

"It's from Edwin. He asks did I get the parcel, and is it yes or no."

"I thought it was my own letters sent back. I threw it in the pond."

"I never even opened it."
@Iris2
"It's right in the middle. I've a good arm."
@IrisRing
You hold out the parcel, twenty years wet. She has it open before you can say so.

It is a ring. It fits.

"Well, don't stand there. I've a letter to write! No, wait. Have this."

"Crake gave it me for a washing line, when he stopped ringing. It's the bell rope."

You have the BELL ROPE.
@Iris3
"I'm putting YES. Do you think I should put anything else?"
@Ring
Out in the dry mud there is a small parcel, tied up with string. Nobody has opened it.

You have the PARCEL.
@PellD
Nobody has lived here for a while. A washing line has worn a groove in the gatepost.
@PellD2
Over the door, two pairs of boots have left their shapes in the stone.
@DogL
The dog has views about postmen.
@Dig
Someone buried something here, long ago, with their paws. You dig.

You have a BONE.
@MoundL
The ground has just been dug, and patted down by someone very proud.
@MoundD
A hole. You feel a little guilty.
@Dog
The dog looks at the bone. It is the finest and oldest bone there has ever been.

The dog looks at you.

You are the best postman in the world.
@Dog2
The name on the collar is PARCEL. He leans on your leg. It would be rude to go.
@DogStone
A little stone. "PARCEL. A good dog. He loved the post."
@LaneD
The gateway has fallen in. No way through here now.
@Grave1
Old Kindlemere names. Pell, Thwaite, Oake, and Pell again.
@Grave2
The snow has filled in the letters, and made them easier to read.
@Grave3
"WILF ARLEY. Night postman, forty-one years. He was never late." You touch your cap.
@GraveN1
A newer one. It wasn't here then.
@GraveN2
A small stone, not so old. Somebody still brings flowers.
@Yew
A little yew, clipped into a ball by somebody patient.
@Crake
You give old Crake his letter. He holds it a long way off, and then close to.

"It's from all of them. They're asking would I ring the bell again."

"I stopped the week I lost my Annie. I thought, if they miss it, they'll say."

"They did say. Look at the date on it. They said so directly."
@Crake2
"I've no rope. I gave it away. Miss Pell has it, by the pond."
@Crake3
"That's my rope! You do it, my arms are past it. Go on. The tower door's never locked."
@Crake4
"There. There. That's how it should sound."
@SixthOpen
The bag is empty. You turn it over to be sure, and one more falls out.

It is older than the rest. On the front it says: THE NIGHT POSTMAN. BY HAND.
@Sixth
"We have all had our letters, so we thought that you should get one."

"When the round is done, ring the bell, so we know. Then put out the lantern."

"You won't need it."

"From everyone at Kindlemere."
@BellNoRope
The ringing chamber. A bell, a hook, and no rope.
@BellNotYet
You have the rope, but there is still post in the bag. The round comes first.
@Bell1
You tie on the rope, and take hold, and pull.
@Bell2
It goes out over the roofs, and up the valley, and it keeps on going.
@BellDone
The rope is still swinging. Put out the lantern.
@BellD
The tower door has dropped on its hinges. The bell is up there, but there's no rope now.
@BellE
Somebody has oiled the hinges.
@LampOut
You won't need it.
@EOake
"There you are! You're letting the cold in, standing about out here."
@EGarrick
"I brought the hammer." "He brought MY hammer!" "I brought HIS hammer."
@EIvo
"Heard the bell clean over the hill. I was in my slippers. I'm still in my slippers."
@EIris
"Edwin's parking the van. Twenty years and he still can't."
@ECrake
"Who's ringing it, then, if we're both down here? No, don't tell me."
@EDog
This is Parcel's great-granddaughter. Her name is STAMP. She has views about postmen, too.

Good ones.
@Finale
The door of the Lamb and Lantern is open.

"You're late," says Mrs Oake.

"Twenty years," you say.

"Well, never mind that now. Come in. We kept you a chair."
@End1
In the spring the water came up over Kindlemere, and it took its time about it.

The maps show a lake.

But everybody got their post.
@BagTitle
In the bag:
@Restart
Go back to where you came in?|A: yes     B: no
@N1
A letter for Mrs Oake, at the post office on the green.
@N2
A letter for Mr Garrick, at the forge past Dog Lane, south of the green.
@N3
A letter for Mr Thwaite, at the mill across the brook.
@N4
A letter for Miss Pell, by the pond below the mill.
@N5
A letter for Mr Crake, at the church north of the green.
@N6
Nothing. All of it delivered.
@H1
An acorn. It wants soft ground, by water.
@H2
A very old bone. Somebody would be glad of it.
@H3
The key to the churchyard gate.
@H4
A small wet parcel, for Miss Pell.
@H5
The bell rope.
@Cred1
SECOND POST

Made for Jonny by Claude, on Christmas Eve, 2026.

The end. Goodnight.
'''
def wrap(p):
    lines=[];cur=''
    for w in p.replace('\n',' ').split(' '):
        if not w and not cur: continue
        t=(cur+' '+w) if cur else w
        if font.width(t)>143: lines.append(cur);cur=w
        else: cur=t
    lines.append(cur); return lines
for blk in RAW.strip().split('\n@'):
    blk=blk.lstrip('@'); k,_,body=blk.partition('\n'); pages=[]
    for p in body.strip().split('\n\n'):
        L=[l for q in p.split('|') for l in wrap(q)]
        for i in range(0,len(L),3): pages.append(L[i:i+3])
        if len(L)>3: LONG=globals().setdefault('LONG',[]); LONG.append((k,len(L),p))
    T[k]=pages
def enc(k):
    o=bytearray(); 
    for i,p in enumerate(T[k]):
        if i:o.append(0xFE)
        if p[0].startswith('You have a') or p[0].startswith('You have the ') and p[0][13].isupper(): o.append(0xFC)
        o+=b'\xFD'.join(bytes(font.ORDER.index(c) for c in l) for l in p)
    return bytes(o)+b'\xFF'
def one(s): return bytes(font.ORDER.index(c) for c in s)+b'\xFF'
if __name__=='__main__':
    for l in globals().get('LONG',[]): print(l)
    print(len(T),sum(len(enc(k)) for k in T))
