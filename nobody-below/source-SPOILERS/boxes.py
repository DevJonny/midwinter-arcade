# box | client | contents (; separated) | kg
RAW='''
Achterberg Estate|2 albums, family photographs, Ghent and Hull, 1921-38;1 envelope, pressed ferns, mostly dust|6.42
Achterberg Estate|1 portfolio, 24 lithographs, "The Months of the Dockside", signed J. Achterberg, 1934;1 folder, printer's proofs, 11 sheets|9.86
Achterberg Estate|Letters, J. Achterberg to C. Achterberg, 214, in ribbon;1 theatre programme|4.17
Achterberg Estate|Exhibition catalogues, 31;1 paint rag, retained at client's insistence|11.30
Pennine Ramblers' Federation|Minute books, 1931-1977, 9 volumes;1 boot, left|14.65
Pennine Ramblers' Federation|1 roll, hand-coloured route maps, 16 sheets, by E. Hallam, 1912;1 walking stick, in two parts|7.94
Pennine Ramblers' Federation|Correspondence regarding a stile, 1954-1989|12.08
Pennine Ramblers' Federation|Lantern slides, 140, bogs;lantern slides, 3, not bogs|15.21
Dovecote Children's Press|Artwork for "The Badger Who Was Nearly On Time", 32 boards|10.77
Dovecote Children's Press|Artwork for "Mrs Pim and the Weather", 28 watercolours, by Ada Lisle, 1949|8.36
Dovecote Children's Press|Fan letters, 1949-1961, largely crayon|9.15
Dovecote Children's Press|Ledgers, royalties, 2 volumes;ledgers, stationery, 2 volumes;1 toffee tin, empty|13.92
Dovecote Children's Press|Galley proofs, "The Tidy Fox", with author's objections|7.03
Harrowich Town Council|Rate books, 1888-1904|17.44
Harrowich Town Council|Rate books, 1905-1921|17.90
Harrowich Town Council|Plans, public baths, never built;plans, public baths, built|8.81
Harrowich Town Council|Petitions against the clock, 1926;petitions to restore the clock, 1927|6.66
Harrowich Town Council|Lost property register, 1950-1971;1 set of teeth, upper|5.29
Harrowich Town Council|1 charter, vellum, with seal, 1604;1 copy of same, Victorian|4.88
Fenn & Daughters, Seedsmen|Trade catalogues, 1890-1939, 50|12.71
Fenn & Daughters, Seedsmen|1 herbal, bound, 212 hand-coloured plates, c.1790;1 inventory slip|6.95
Fenn & Daughters, Seedsmen|Seed packets, printed, unused, about 4,000|10.02
Fenn & Daughters, Seedsmen|Correspondence, sweet pea dispute, vol. 1|8.47
Fenn & Daughters, Seedsmen|Correspondence, sweet pea dispute, vol. 2;solicitors' letters, same|9.33
Fenn & Daughters, Seedsmen|Order books, 1911-1919, 5 volumes|13.10
Palace Pictures (Northern) Ltd|Cinema posters, 1931-1948, 18 sheets, linen-backed|11.84
Palace Pictures (Northern) Ltd|Ticket rolls, unissued;1 torch, usherette's|7.71
Palace Pictures (Northern) Ltd|Projectionists' logs, 1936-1958|14.06
Palace Pictures (Northern) Ltd|Complaints book, 1940-1945, one complaint|3.02
Palace Pictures (Northern) Ltd|Organ music, manuscript, 61 pieces;1 cushion|6.19
Palace Pictures (Northern) Ltd|Staff photographs, 1929-1963|5.87
Royal Mersey Institute of Tides|Tide tables, computed, 1870-1899|16.32
Royal Mersey Institute of Tides|Tide tables, observed, 1870-1899|16.55
Royal Mersey Institute of Tides|Correspondence on why these differ|18.03
Royal Mersey Institute of Tides|1 chart, coastal, engraved and hand-coloured, G. Collins, 1693;tracings of same, 4|5.52
Royal Mersey Institute of Tides|Instrument sketches, 80 sheets|7.26
Royal Mersey Institute of Tides|Lecture notes, "The Moon: Friend or Employer?"|4.40
Estate of Lady Ursula Venn|Diaries, 1902-1944, 38 volumes|15.97
Estate of Lady Ursula Venn|Menus, 600, annotated|9.68
Estate of Lady Ursula Venn|1 sketchbook, pencil, attributed Gwen John, c.1910;1 letter discussing attribution|3.74
Estate of Lady Ursula Venn|Unsent letters, bundled by grievance|10.51
Estate of Lady Ursula Venn|Dog portraits, small, 12|8.09
Estate of Lady Ursula Venn|Game books, 1890-1914|12.88
Estate of Lady Ursula Venn|Seating plans;apologies relating to seating plans|4.95
Wrexham Brass Band Society|Part books, 1922-1970|16.80
Wrexham Brass Band Society|Photographs, marching;photographs, not marching|6.33
Wrexham Brass Band Society|1 manuscript score, "Slow March for a Pit Village", G. Holst (?), 1919;parts, copied, 22|5.11
Wrexham Brass Band Society|Trophy receipts;1 trophy, dented, provenance disputed|9.44
Wrexham Brass Band Society|Rule books, successive, 14|4.73
Harrowich Salt Company|Shift books, Nos. 1 and 2 shafts, 1901-1926|17.15
Harrowich Salt Company|Shift books, No. 2 shaft, 1927-1962|18.60
Harrowich Salt Company|Pony register, 1893-1931, with remarks|5.04
Harrowich Salt Company|Accident book, 1899-1962|7.58
Harrowich Salt Company|Gallery surveys, 1 to 14, linen;closure notices, Galleries 9 and 11 to 14, 1962|9.27
Harrowich Salt Company|Wage tins, 60;wage tin, 1, with contents, sixpence|14.49
Midland Lettering Co.|Type specimens, 1905-1933|13.36
Midland Lettering Co.|Drawings, shopfronts, 70 sheets|8.62
Midland Lettering Co.|1 bundle, unused gold leaf, 40 books;correspondence, gold leaf|4.06
Midland Lettering Co.|Alphabets, rejected|10.90
Midland Lettering Co.|1 letter Q, enamel, large|6.01
'''.strip().split('\n')
ids=[]; n=401
B=[]
for i,l in enumerate(RAW):
    c,t,k=l.split('|'); n+= [1,2,1,3,1,1,2][i%7]
    B.append(dict(id=f'HD-{n:04d}',client=c,items=t.split(';'),kg=float(k),shelf=f'{1+i//8}/{"ABCD"[i%4]}/{(i*7)%23+1:02d}'))
def find(s):
    r=[b for b in B if any(s in x for x in b['items'])]; assert len(r)==1,(s,r); return r[0]
# robbed, in order of date: search text, evening, false description, weight drift
ROB=[('Mrs Pim','2026-08-06','Artwork, assorted boards',+0.41),
('herbal','2026-08-18','1 volume, botanical, imperfect',-0.36),
('Hallam','2026-08-26','1 roll, maps, reproduction',+0.52),
('Gwen John','2026-09-08','1 sketchbook, amateur',+0.29),
('Cinema posters','2026-09-17','Posters, modern copies',-0.47),
('G. Collins','2026-09-25','1 chart, facsimile',+0.38),
('Achterberg, 1934','2026-10-02','1 portfolio, printed ephemera',-0.55),
('Holst','2026-10-08','1 manuscript, unidentified',+0.33),
('charter','2026-10-14','1 document, damaged',+0.44)]
for s,d,f,w in ROB: find(s).update(rob=d,false=f,drift=w)
LEGIT=[('royalties',-3.12),('Shift books, No. 2',-1.86)]
for s,w in LEGIT: find(s)['legit']=w
if __name__=='__main__':
    print(len(B),[ (b['id'],b['rob']) for b in B if 'rob' in b],[b['id'] for b in B if 'legit' in b])
