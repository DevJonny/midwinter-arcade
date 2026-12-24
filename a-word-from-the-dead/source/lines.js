const QUESTIONS = `What is the worst present anybody has ever given you?
Tell us about a time you got completely lost.
What would you save first if the house caught fire?
Describe the best day out you have ever had.
What did you get told off for as a child?
Tell us about the strangest thing you have ever seen in the street.
What would you do with a million pounds and only one afternoon?
Describe the worst meal you have ever eaten.
What is lurking at the back of your cupboard?
Tell us about somebody you met on holiday.
What is the bravest thing you have ever done?
What would you put in a museum about yourself?
Tell us about a dream you still remember.
What do you think the neighbours say about you?
Describe your perfect Sunday, from the beginning.
What is the most embarrassing thing you have done in front of a crowd?
If you ran a shop, what would be in the window?
Tell us about the worst weather you have ever been out in.
What went wrong the last time you tried to mend something?
What would you take to live on a desert island?
Tell us about a relative who is not in this room.
What were you frightened of when you were small?
Describe the oddest thing you have ever lost.
What would your own statue look like?
Tell us how you would rob a bank, politely.
What is the best thing you have ever found on the ground?
Describe a wedding you will never forget.
What noise wakes you up in the night, and what do you think it is?
What would you do on your first day as king or queen?
Tell us about a teacher you remember.
What is the longest you have ever waited for something?
Describe the worst journey of your life.
What is the most useless thing you own?
If you could haunt anywhere, where would it be, and how would you do it?
What would be in your ideal garden?
Tell us about a time you laughed when you should not have.
What should really have gone to the tip years ago?
Describe the worst job you can imagine.
What did you want to be when you grew up?
Tell us about an animal you have known.
What is your plan if the lights go out right now?
What would you smuggle through customs?
Tell us about something you broke and did not mention.
Describe a party that went on too long.
What would be on the menu at your restaurant?
What is the secret of a happy home?
Tell us about an argument over something very small.
What would you like to be buried with?
What is the cleverest thing you have ever built or made?
Describe the view from the best window you have ever looked out of.
What would you bring to a picnic with a stranger?
Tell us about the time you were most uncomfortable.
What is the first thing you can remember?
What would make this room better?
Tell us about something you did for a dare.
What should they teach in school, but do not?
If you had to hide for a week, where would you go and what would you pack?
What have you never understood the point of?
Describe the worst costume you have ever worn.
What happened the last time you tried to be helpful?`.split('\n');
const LINES = {
  // How somebody should read the clue aloud
  voice: `as if it is your own fault|like a disappointed headteacher|as a vicar who has had some sherry|in your very best ghost|as though you are being charged by the word|like a football commentator|as if somebody in this room did it|in the voice you use for the dentist’s receptionist|as if you have just run up the stairs|like the last item on the news|as if you have always hated them|with great sorrow and one raised eyebrow|like a bedtime story|as a ghost with a heavy cold|as if it is a menu|very quietly, and then not`.split('|'),
  // The living card. Kept to the length of the haunted card, so everybody reads for about as long.
  alive: `You are alive. Somebody had to be.|You are alive, and it suits you.|You are alive. Do not let it go to your head.|You are alive. No refunds.|You are alive, as far as anybody can tell.|You are alive. Try to look it.|You are alive. The dead had a look at you and moved on.|You are alive. We checked twice.|You are alive. This is not a comment on your posture.|You are alive, which rules you out, though nobody will believe it.`.split('|'),
  tip: `Hide it in a list. Nobody remembers the middle of a list.|A true story hides a word best. A dull true story hides it completely.|Say something stranger straight afterwards.|Blame it on an aunt. Everybody has an aunt.|Say it early, and then keep talking.|Do not pause before it. Everybody pauses before it.|Look at somebody else as you say it.|Put a second odd word in, and let them chase that one.|Do not look at the laptop when you say it.|If you laugh, say you were thinking of something else. Then think of something else.`.split('|'),
  haunt: `You are being spoken through by the dead.`,
  // Under the name of whoever the laptop goes to
  pass: `Everybody else, look at the ceiling. It is a good ceiling.|Everybody else, find something to say about the weather.|Everybody else, close your eyes and think of Margate.|Everybody else, look at the person you trust least.|Everybody else, hum.|Everybody else, admire your own hands.|Everybody else, try to remember what you had for lunch.|Everybody else, face away. Yes, you as well.`.split('|'),
  talk: `Somebody at this table has just gone a bit pale.|If your own word fits, own up or keep quiet. Both look terrible.|Ask somebody what their word was. Then ask why they took so long to answer.|You may lie about your word. So may everybody else.|The quiet one is either haunted or hungry.|Who listed three things for no reason?|Remember who said it, not who is shouting about it.`.split('|'),
  wrong: `is alive, and quite hurt about it.|is alive, and will be bringing this up for years.|is alive. Apologise. Properly. With eye contact.|is alive, and has never been so insulted in company.|is alive, and would like that written down.`.split('|'),
};
