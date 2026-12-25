"""Draws the arcade's icons from the pixels below: python3 site/icons/draw.py (needs Pillow)."""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
COLOURS = {'.': '#1d2b52', 'W': '#edf3fc', 'w': '#b9cbe8', 'R': '#e0483c', 'r': '#a82c36', 'K': '#170d1c', 'A': '#ffc864', 'D': '#6d2030', 'C': '#7fd6e8'}
CABINET = """
....WWWWWWWW....
..WWWWWWWWWWWW..
.WWWWWWWWWWWWWW.
.WWwWWWWwWWWwWW.
..WRwWWRRwWRRw..
..RKKKKKKKKKKr..
..RKKKAKKAKKKr..
..RKKAAAAAAKKr..
..RKAAKAAKAAKr..
..RKAAAAAAAAKr..
..RKAKAKKAKAKr..
..RKKKKKKKKKKr..
.RRRRRRRRRRRRRr.
.RRCCRRRRARARRr.
..DDDDDDDDDDDD..
..DDDDDDDDDDDD..
""".split()
FLAKES = [(2, 3), (20, 2), (22, 8), (1, 9), (3, 14), (21, 14), (12, 1), (6, 5), (18, 5)]


def rgb(c):
    return tuple(int(COLOURS[c][i:i + 2], 16) for i in (1, 3, 5))


# Browser tabs: the cabinet alone on a night tile with its corners taken off.
corners = {(0, 0), (15, 0), (0, 15), (15, 15)}
rects = []
for y, row in enumerate(CABINET):
    x = 0
    while x < 16:
        end = x
        while end < 16 and row[end] == row[x] and ((end, y) in corners) == ((x, y) in corners):
            end += 1
        if (x, y) not in corners and row[x] != '.':
            rects.append(f'<path fill="{COLOURS[row[x]]}" d="M{x} {y}h{end - x}v1h-{end - x}z"/>')
        x = end
tile = f'<path fill="{COLOURS["."]}" d="M1 0h14v1h1v14h-1v1H1v-1H0V1h1z"/>'
with open(os.path.join(HERE, 'icon.svg'), 'w') as f:
    f.write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' + tile + ''.join(rects) + '</svg>\n')

small = Image.new('RGBA', (16, 16))
for y, row in enumerate(CABINET):
    for x, c in enumerate(row):
        small.putpixel((x, y), (0, 0, 0, 0) if (x, y) in corners else rgb(c) + (255,))
small.resize((32, 32), Image.NEAREST).save(os.path.join(HERE, 'icon-32.png'))

# Phones: more sky around it, because they cut icons to their own shape.
big = Image.new('RGB', (24, 24), rgb('.'))
for y in range(19, 24):
    for x in range(24):
        big.putpixel((x, y), rgb('w' if y == 19 and x % 7 in (2, 3) else 'W'))
for x, y in FLAKES:
    big.putpixel((x, y), rgb('W'))
for y, row in enumerate(CABINET):
    for x, c in enumerate(row):
        if c != '.':
            big.putpixel((x + 4, y + 4), rgb(c))
big.resize((192, 192), Image.NEAREST).save(os.path.join(HERE, 'icon-192.png'), optimize=True)
big.resize((528, 528), Image.NEAREST).crop((8, 8, 520, 520)).save(os.path.join(HERE, 'icon-512.png'), optimize=True)
