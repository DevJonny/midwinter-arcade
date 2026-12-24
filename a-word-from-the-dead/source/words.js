// Every word is tagged. CAPITALS: it certainly fits the category. small letters: you could argue it.
// Arguable words are never dealt in a round about that category, so a word either fits or it doesn't.
const CATS = {
  creature: ['c', 'a living creature'],
  eat: ['e', 'something you can eat'],
  kitchen: ['k', 'something from a kitchen'],
  noise: ['n', 'something that makes a noise'],
  wear: ['w', 'something you can wear'],
  garden: ['g', 'something from a garden'],
  seaside: ['s', 'something from the seaside'],
  ride: ['r', 'something you can travel by'],
  round: ['o', 'something round'],
  job: ['j', 'somebody with a job'],
  hot: ['h', 'something hot'],
  cold: ['f', 'something cold'],
  pocket: ['p', 'something that fits in a pocket'],
  big: ['b', 'something you could not lift on your own'],
  sharp: ['x', 'something sharp'],
  legs: ['l', 'something with legs'],
  soft: ['u', 'something soft'],
  wet: ['v', 'something wet'],
  smell: ['z', 'something with a strong smell'],
  hole: ['q', 'something with a hole in it'],
};
const WORDS = {};
`goose CNL eguz|crab CLSX epzv|donkey CNLSRB zg|spider CL gpkus|herring CESVZ fpk|seagull CNLS zeu|hedgehog CLGX po|worm CG vups
cat CLUN gzk|horse CLRB nzg|cow CLNB zegr|parrot CNL ues|pigeon CNL uzegs|lobster CESLX hzkvf|snail CG vsepou|elephant CLBN rz
penguin CL fnsvzub|camel CLRB znu|wasp CXNL gpe|moth CL ugwp|goat CLNZ gerbu|shark CSVB xfze|octopus CSV leub|whale CSVB nzfe
sausage EH kzup|cabbage EGOZ kfu|onion EOZG kp|turnip EGO kzp|custard EHUV kzf|jelly EFUV kz|trifle EFUV kz|porridge EHUV kz|soup EHV kz
cheese EZ kufph|egg EO khpcu|pea EOGP ku|peach EOU gpvz|doughnut EOQU hpzk|pancake EHOU kp|biscuit EO kph|mustard EHZ kvug|kipper EZ shkcvp
pickle EZV kpfg|marmalade E kvzuh|gravy EHVZ k|ice_cream EFSUV ok|lemon EOZ gpvxk|potato EGO khpu|sprout EGO kzphu
kettle KHN vqo|teapot KH voq|spoon K pon|fork KX gp|saucepan KHO nq|sieve KQO n|colander KQO nw|toaster KH nq|rolling_pin K on|fridge KFNB qzl
apron WK ugzq|oven KHB qzn|mop K vuzg|bucket SG ovkqnz|spade GS xk|ladder - lgbqr|trombone N bqro|trumpet NQ oc|drum NO sbq|piano NLB hz
violin N qp|whistle NPQ sk|bell N oqrkb|bagpipes N qwuz|accordion N qu|alarm_clock N olhp|firework NH bxgzp|tuba N bqo|typewriter N bpq|thunder N fvbh
hat W oqup|bonnet W urgq|sock WUP qzvh|trousers WL uqzp|corset W quxz|glove WPU qshz|slipper WU zqhp|boot W zvqgbp|scarf WU pnhfq|cardigan WU qzph
wig WU zqpch|necklace WPO qxn|crown WO xqbn|dentures P wvxkenzo|ring WOPQ nx|kilt W uqzn|chair L ushgkb|table L kbog|wardrobe B lqwz|sofa UB lqz
bed UB lhgo|stool L okhg|desk L bq|bath V blhqzof|pram R lubon|bicycle R qlobgn|tram RBN shl|tractor RBN gzl|canoe R svbq|train RBN hzl|tricycle R ngloq
wheelbarrow G rlbq|submarine RBV snfq|balloon O rbunhp|skateboard R no|sledge R fbw|lighthouse BS ohrnl|deckchair S lguwq|sandcastle S bvuqf
shell S qpxcnoe|pebble SOP gfv|seaweed SVZ egufk|pier SB lvn|anchor SB xfvq|shed GB zqr|hedge GB xuzq|rose GXZ upew|thistle GX upz|gnome G cpljnw
compost GZ huvc|scarecrow G luwxsj|pond GV fozbs|nettle GX ezhp|needle XPQ kf|scissors X pkqng|saw X gnk|pin XP kwf|dagger X pkw|icicle FXV gpe
cactus X gcbvw|axe X gbk|snowball FOV gpue|snowman F gcbovlu|iceberg FBV sxu|button OPQ w|coin OP fnsq|marble OP fsn|key P qxfnk|stamp P vwz|handkerchief PU wzvq
snuff PZ neu|ticket P rqs|moon OBF qr|wheel O rqbgn|football O qnvgsu|cannonball O bsnfpx|globe O pbk|candle H zpluko|volcano HBN zqr|bonfire H gzbns
iron H kxbnv|sun OHB s|hot-water_bottle HU vqpz|tea HV kezp|puddle V gofszh|sponge UV qekzsp|fog FV nszubw|rain FV nzgs|umbrella - xwrsvpgn|cushion U olzg
pillow U zpkw|feather UP cwgsx|teddy_bear UL cpzbqw|blanket U whbqz|cloud UV bfr|drain V zqgsknb|cigar ZHP eokw|perfume ZV pwgf|dustbin Z ogknbq
polo_mint QOPE fzk|keyhole Q ponx|tunnel QB rnfszvog|net Q sgpwvuk|flute NQ pk|tyre QO rzbgsw|letterbox Q gnbx|gravestone B fgxsq|baby N lcuzvpeg|lawnmower NG rxbzh
statue BL gcofsj|fossil - csgpfbx|map - psurw|parcel - puobenq|book - puznbkw|letter - pnow|mirror - fbxqpwo|carpet U hbzkr|chimney B hqnzgks|swan CNL sgurbzv
vicar JL cbnzuwr|dentist JL cbnzuxr|butcher JL cbnzuxre|plumber JL cbnzuvr|undertaker JL cbnzurf|clown JL cbnzuwro|postman JL cbnzurgp|magician JL cbnzuw|librarian JL cbnzur
milkman JL cbnzurvfg|pirate JL cbnzuxrsv|blacksmith JL cbnzuhr|judge JL cbnzuw|hairdresser JL cbnzuxr|opera_singer JL cbnzur|fishmonger JLZ cbnurswv|teacher JL cbnzur`
  .split(/[|\n]/).forEach(s => {
    const [w, yes, maybe = ''] = s.trim().split(' ');
    WORDS[w.replace(/_/g, ' ')] = { yes: yes.toLowerCase(), maybe };
  });
const MASS = new Set('custard jelly trifle porridge soup cheese mustard marmalade gravy ice cream compost seaweed tea fog rain snuff perfume thunder trousers scissors dentures bagpipes'
  .split(' ').filter(w => !['ice', 'cream'].includes(w)).concat('ice cream'));
const withArticle = w => ['sun', 'moon'].includes(w) ? 'the ' + w : MASS.has(w) ? w : (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w;
const fits = (w, cat) => WORDS[w].yes.includes(CATS[cat][0]);
const arguable = (w, cat) => WORDS[w].maybe.includes(CATS[cat][0]);
