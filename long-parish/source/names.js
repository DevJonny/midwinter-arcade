'use strict';
// Everything here is raw material. Nothing in this file decides what happens.
// Given names. Each has a form for six ages: 1026, 1130, 1500, 1700, 1880, 1960. "" repeats the one before.
// Then how popular it is in each age. A child named after an ancestor gets the form of its own time.
const GIVEN = {};
const F = `Eadgyth|Eadgyth,Edith,,,,Edie|9,6,2,1,6,2
Aethelthryth|Æthelthryth,Etheldred,Audrey,,,|6,2,2,1,4,0
Wynnflaed|Wynnflæd,Winfled,Winifred,,,Winnie|7,3,2,2,5,1
Godgifu|Godgifu,Godeva,Goodeth,,,|6,3,1,0,0,0
Ealdgyth|Ealdgyth,Aldith,,,,|6,4,1,0,0,0
Hild|Hild,Hilda,,,,|5,2,0,0,4,0
Gunnhild|Gunnhild,Gunnild,Gunnell,,,|5,3,1,0,0,0
Aelfgifu|Ælfgifu,Elviva,Elvie,,,|5,2,0,0,0,1
Leofe|Leofe,Leva,Levina,,,|4,2,1,1,1,0
Mildthryth|Mildthryth,Mildred,,,,|5,3,2,2,4,0
Alice|Aliz,Alice,,,,|0,8,5,3,6,3
Maud|Mahald,Maud,,,,Maudie|0,7,2,1,4,1
Agnes|Agnes,Annis,Agnes,,,Aggie|1,8,5,2,4,1
Joan|Joan,,,,,|0,6,7,1,2,2
Emma|Emma,,Emme,Emma,,|1,5,1,3,4,5
Isolde|Isolde,Isott,,Isolde,,|0,3,1,0,1,1
Margery|Margerie,Margery,,,Marjorie,|0,6,4,1,4,1
Cecily|Cecily,Sisley,Cicely,,,|0,5,3,1,2,1
Matilda|Matilda,Tillot,Matilda,,,Tilly|0,4,1,2,3,3
Beatrice|Beatrice,Bettris,Beatrice,,,Bea|0,3,2,1,3,2
Katherine|Katherine,Katrin,Katherine,,Kate,Katie|0,3,6,3,4,5
Elizabeth|Elizabeth,Elspet,Elizabeth,Betty,Elizabeth,Liz|0,2,9,8,5,3
Anne|Anne,,,Nancy,Annie,Anna|0,2,7,6,5,4
Mary|Mary,,,Molly,Mary,|0,1,7,9,7,4
Sarah|Sarah,,,Sally,Sarah,|0,0,4,8,3,6
Hannah|Hannah,,,,,|0,0,3,7,2,4
Martha|Martha,,,,,|0,0,3,6,2,1
Susanna|Susanna,,,Sukey,Susan,Sue|0,0,4,4,2,5
Grace|Grace,,,,,|0,0,3,3,4,4
Charity|Charity,,,,,|0,0,2,2,0,0
Ruth|Ruth,,,,,|0,0,2,4,3,3
Rebecca|Rebecca,,,,,Becky|0,0,2,4,1,5
Jane|Jane,,,,,|0,0,5,5,3,4
Harriet|Harriet,,,,,|0,0,0,5,3,2
Charlotte|Charlotte,,,,,|0,0,0,4,2,4
Florence|Florence,,,,,|0,0,0,1,7,2
Ada|Ada,,,,,|0,0,0,1,5,1
Ivy|Ivy,,,,,|0,0,0,0,6,2
Elsie|Elsie,,,,,|0,0,0,0,6,2
Vera|Vera,,,,,|0,0,0,0,4,0
Linda|Linda,,,,,|0,0,0,0,0,4
Karen|Karen,,,,,|0,0,0,0,0,4
Priya|Priya,,,,,|0,0,0,0,0,2
Aisha|Aisha,,,,,|0,0,0,0,0,2
Chloe|Chloe,,,,,|0,0,0,0,0,4
Emily|Emily,,,,,|0,0,0,4,4,4`;
const M = `Eadweard|Eadweard,Edward,,,,Ted|7,3,5,4,5,2
Wulfric|Wulfric,Wolfric,,,,|7,3,0,0,0,0
Godric|Godric,Goderic,Goodrich,,,|8,4,1,0,0,0
Leofric|Leofric,Leveric,,,,|7,3,0,0,0,0
Ulf|Ulf,,,,,|6,1,0,0,0,0
Thorkell|Thorkell,Thurkill,,,,|6,2,0,0,0,0
Aelfred|Ælfred,Alured,Alfred,,,Alfie|5,1,1,2,6,2
Aethelstan|Æthelstan,Alston,,,,|5,2,1,0,0,0
Osbern|Osbern,Osbert,,,Osbert,|5,3,0,0,1,0
Dunstan|Dunstan,,,,,|4,2,1,0,0,0
Oswin|Oswin,,,,,|5,2,0,0,0,0
Orm|Orm,,,,,|4,1,0,0,0,0
Cuthbert|Cuthbert,,,,,|4,3,2,1,1,0
William|William,,,,,Will|0,9,8,8,7,4
Robert|Rodbert,Robert,,,,Rob|0,7,6,4,4,3
Hugh|Hugh,,,,,|0,6,2,1,1,1
Richard|Ricard,Richard,,,,|0,6,6,4,2,2
Walter|Walter,,,,,|0,6,2,1,4,0
Thomas|Thomas,,,,,Tom|0,5,8,7,5,5
John|Johan,John,,,Jack,Jack|0,7,9,9,7,6
Adam|Adam,,,,,|0,5,2,1,0,4
Henry|Henri,Harry,Henry,,,Harry|0,5,5,4,5,4
Geoffrey|Geoffrey,,,,,|0,4,1,0,2,1
Simon|Simon,,,,,|0,4,2,1,0,4
Peter|Piers,,Peter,,,|0,4,3,2,2,4
Nicholas|Nicol,Nicholas,,,,Nick|0,4,4,2,1,3
Roger|Roger,,,,,|0,5,3,1,1,1
Ralph|Ralf,Ralph,,,,|0,4,2,1,1,0
Giles|Giles,,,,,|0,3,2,1,0,0
Stephen|Stephen,,,,,Steve|0,3,2,2,1,4
James|James,,,,,Jamie|0,1,5,6,5,5
Samuel|Samuel,,,,,Sam|0,0,4,6,3,5
Daniel|Daniel,,,,,Dan|0,0,3,4,2,5
Isaac|Isaac,,,,,|0,0,2,4,1,1
Josiah|Josiah,,,,,|0,0,1,3,0,0
Nathaniel|Nathaniel,,,,,Nat|0,0,2,3,0,1
Joseph|Joseph,,,,,Joe|0,0,3,7,4,3
Benjamin|Benjamin,,,,,Ben|0,0,2,5,1,5
George|George,,,,,|0,0,3,7,7,3
Charles|Charles,,,,,Charlie|0,0,2,5,5,3
Frederick|Frederick,,,,,Fred|0,0,0,2,6,1
Albert|Albert,,,,,|0,0,0,1,6,1
Arthur|Arthur,,,,,|0,0,1,1,6,2
Ernest|Ernest,,,,,|0,0,0,0,5,0
Harold|Harold,,,,,|1,0,0,0,5,0
Kenneth|Kenneth,,,,,|0,0,0,0,3,2
David|David,,,,,|0,0,1,1,1,6
Paul|Paul,,,,,|0,0,0,0,0,5
Mark|Mark,,,,,|0,0,0,0,0,5
Darren|Darren,,,,,|0,0,0,0,0,2
Imran|Imran,,,,,|0,0,0,0,0,2
Tomasz|Tomasz,,,,,|0,0,0,0,0,2`;
const POOL = { f: [], m: [] };
for (const [sx, block] of [['f', F], ['m', M]]) for (const line of block.split('\n')) {
  const [root, forms, wt] = line.split('|'); const f = forms.split(','); for (let i = 1; i < 6; i++) if (!f[i]) f[i] = f[i - 1];
  GIVEN[root] = { sex: sx, f, w: wt.split(',').map(Number) }; POOL[sx].push(root);
}
const AGES = [1026, 1130, 1500, 1700, 1880, 1960];
const ageOf = y => { let i = 5; while (i && y < AGES[i]) i--; return i; };

// What two or three centuries of careless mouths do to a name, and what people then suppose it means.
const DRIFT = {
  Ealdgyth: ['Aldith', 'Alders', 'the alder trees, of which there were never any'],
  Wynnflaed: ['Winfled', 'Winfield', 'a battle won in a field'],
  Godgifu: ['Godeva', 'Goodeve', 'a kindness done one Christmas Eve'],
  Aethelthryth: ['Etheldred', 'Eldritch', 'something that walks there at night'],
  Eadgyth: ['Edith', 'Eddish', 'eddish, the grass that comes after haymaking'],
  Hild: ['Hild', 'Hill', 'a hill, though the lane is as flat as a table'],
  Gunnhild: ['Gunnild', 'Gun', 'cannon that were supposed to have been cast there'],
  Aelfgifu: ['Elviva', 'Elver', 'the young eels that come up the river'],
  Mildthryth: ['Mildred', 'Mildew', 'the damp'],
  Leofe: ['Leva', 'Leaver', 'people going away'],
  Leofric: ['Leveric', 'Liver', 'a butcher'],
  Wulfric: ['Wolfric', 'Wolf', 'the last wolf, killed there'],
  Godric: ['Goderic', 'Good Rick', 'a famous haystack'],
  Ulf: ['Ulf', 'Owl', 'the owls'],
  Thorkell: ['Thurkill', 'Turtle', 'the turtle doves'],
  Osbern: ['Osbern', 'Oxburn', 'a stream where oxen drank'],
  Dunstan: ['Dunstan', 'Dunstone', 'the brown stone of the walls'],
  Oswin: ['Oswin', 'Oxen', 'the oxen going to market'],
  Aethelstan: ['Alston', 'Old Stone', 'a stone nobody could point to'],
  Aelfred: ['Alured', 'Allured', 'a courtship'],
  Orm: ['Orm', 'Worm', 'a dragon'],
  Cuthbert: ['Cuthbert', 'Cutpurse', 'the thieves on market days'],
  Agnes: ['Annis', 'Aniseed', 'a sweet shop'],
  Cecily: ['Sisley', 'Sicily', 'a soldier who had been there'],
  Maud: ['Maud', 'Mud', 'the obvious'],
  Isolde: ['Isott', 'Ice House', 'an ice house nobody has found'],
  Hugh: ['Hugh', 'Yew', 'a yew tree'],
  Walter: ['Wat', 'Water', 'the floods'],
  Robert: ['Hob', 'Hobgoblin', 'a goblin'],
  Margery: ['Margery', 'Marjoram', 'the herb'],
  Roger: ['Hodge', 'Hedge', 'a hedge'],
  Emma: ['Emme', 'Emmet', 'the ants'],
  Ralph: ['Rafe', 'Rafter', 'a carpenter'],
  Nicholas: ['Nichol', 'Nickel', 'a dropped coin'],
  Adam: ['Adam', 'Adam’s Apple', 'an orchard'],
  Matilda: ['Tillot', 'Tiller', 'the ploughmen'],
  Beatrice: ['Bettris', 'Better', 'an improvement on some other lane'],
  Simon: ['Simon', 'Salmon', 'the fishing']
};
// The town takes its founder's name and loses it slowly.
const TOWN = {
  Ulf: ['Ulfs', 'Uls', 'Owls'], Thorkell: ['Thorkels', 'Thurkels', 'Turtles'], Godric: ['Godrics', 'Goodricks', 'Goodricks'], Leofric: ['Leofrics', 'Levericks', 'Levers'],
  Wulfric: ['Wulfrics', 'Wolfricks', 'Woolfricks'], Oswin: ['Oswins', 'Oswens', 'Oxens'], Dunstan: ['Dunstans', 'Dunstans', 'Dunstones'], Orm: ['Orms', 'Orms', 'Worms'],
  Eadgyth: ['Eadgyths', 'Ediths', 'Eddis'], Hild: ['Hildes', 'Hildes', 'Hills'], Gunnhild: ['Gunnhilds', 'Gunnels', 'Gunnels'], Wynnflaed: ['Wynnflæds', 'Winfleds', 'Winfles'],
  Ealdgyth: ['Ealdgyths', 'Aldiths', 'Alders'], Godgifu: ['Godgifes', 'Godeves', 'Goodeves'], Aelfgifu: ['Ælfgifes', 'Elvives', 'Elvers'], Mildthryth: ['Mildthryths', 'Mildreds', 'Milders']
};
const PATRONYM = { Godric: 'Goodrich', Leofric: 'Levick', Wulfric: 'Woolrich', Ulf: 'Ulph', Thorkell: 'Thurkell', Aethelstan: 'Alston', Osbern: 'Osborn', Dunstan: 'Dunstan', Oswin: 'Oswin', Orm: 'Orme', Cuthbert: 'Cuthbertson', Aelfred: 'Allured', Eadweard: 'Edwards',
  Ealdgyth: 'Aldiss', Eadgyth: 'Eddis', Wynnflaed: 'Winfield', Godgifu: 'Goodeve', Gunnhild: 'Gunnell', Hild: 'Hilditch', Aethelthryth: 'Audrey', Mildthryth: 'Mildred', Leofe: 'Leavey', Aelfgifu: 'Elvey',
  William: 'Wilson', Robert: 'Hobbs', Hugh: 'Hewitt', Richard: 'Dickens', Walter: 'Watts', Thomas: 'Tomlin', John: 'Jennings', Adam: 'Atkins', Henry: 'Harris', Geoffrey: 'Jepson', Simon: 'Simms', Peter: 'Pearce', Nicholas: 'Collins', Roger: 'Hodges', Ralph: 'Rawlins', Giles: 'Gill', Stephen: 'Stevens',
  Alice: 'Allis', Maud: 'Mawson', Agnes: 'Annis', Margery: 'Margetts', Cecily: 'Sisley', Matilda: 'Tillotson', Emma: 'Emmett', Isolde: 'Isott', Beatrice: 'Beaton', Joan: 'Jowett', Katherine: 'Catlin', Elizabeth: 'Ibbott' };
const TRADENAME = { smith: ['Smith', 'Faber', 'Marshall'], miller: ['Miller', 'Milner'], weaver: ['Webb', 'Webster', 'Weaver'], tanner: ['Tanner', 'Barker'], potter: ['Potter', 'Crocker'], carpenter: ['Wright', 'Carpenter'], mason: ['Mason', 'Stone'], brewer: ['Brewer', 'Brewster'], baker: ['Baker', 'Baxter'], healer: ['Leech', 'Herbert'], ferryman: ['Ferriman', 'Wade'], shepherd: ['Shepherd', 'Lamb'], shoemaker: ['Cobbler', 'Sutton'], merchant: ['Chapman', 'Mercer'], carter: ['Carter', 'Wain'], fisher: ['Fisher', 'Pike'], farmer: ['Akerman', 'Tillman', 'Plowman'], innkeeper: ['Inman', 'Tapper'] };
const OUTNAME = `Abbot Ashdown Aske Bagley Barrow Bellamy Birch Blackwood Blythe Bracken Brand Bright Burrows Byron Calloway Carey Chance Clough Coker Copley Corder Crane Croft Culver Dace Dagworth Darley Dell Denby Drake Dyer Eaves Ellery Ember Fairfax Farrow Fenn Finch Flint Fowler Frost Gage Garland Garrick Gooch Greaves Hale Harker Haskell Hawke Heron Holt Hope Ibbs Ingram Jessop Keel Kemp Kestle Lark Larkin Leigh Linnet Lovell Mallow Marsh Marlow Mercy Merrow Mott Nash Nettle Noake Norrys Oakham Otter Pascoe Peck Pell Penny Pollard Quill Quince Rainbird Raven Reeve Rook Rowe Rudd Sallow Sayer Selby Shaw Skerry Snow Sorrel Sparrow Spence Starling Swale Swift Tallis Tarrant Teale Thorne Thrush Tranter Trott Tull Tyndale Vane Verity Vickery Wainfleet Ware Warren Wheatley Whitlock Wilder Winter Wolfe Wray Wren Yarrow Yates Younge`.split(' ');
const OUTNOW = 'Ahmed Khan Patel Kowalski Nowak Singh Begum Okafor Murphy Kaur Osei Silva Popescu Chen'.split(' ');
const PLACES = 'Thornby Harrowgate Cold Ashby|Marsh Benham|Saltmere|Underhallow|Greatwick|Stonnard|Nether Poole|Fenwarren|Bramcote|Eastlow|Kirkholm|Withern|Long Sallow|Market Orrin'.replace('Thornby Harrowgate Cold', 'Thornby|Harrowgate|Cold').split('|');
if (typeof module !== 'undefined') module.exports = { GIVEN, POOL, AGES, ageOf, DRIFT, TOWN, PATRONYM, TRADENAME, OUTNAME, OUTNOW, PLACES };
