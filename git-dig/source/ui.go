package main

// The screen: sky, ground, trowel, cards.

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"syscall"
	"time"
)

// Surface to bedrock.
var strata = []RGB{hexc(0x6f8449), hexc(0x8a6a3c), hexc(0xb5803f), hexc(0xd9a45a), hexc(0xe3c184), hexc(0xcf7f52),
	hexc(0xa84a3c), hexc(0x7b3546), hexc(0x5f4568), hexc(0x4a5f86), hexc(0x3a7a86), hexc(0x2b5560), hexc(0x263648)}

var people = []RGB{hexc(0xe0a458), hexc(0x4f9d9d), hexc(0xc8553d), hexc(0x8a6fb0), hexc(0x8fae5a), hexc(0x4a78b5), hexc(0xd98ba5), hexc(0xb9a88a)}

var (
	paper  = hexc(0xeadfc6)
	paper2 = hexc(0xd9c9a3)
	ink    = hexc(0x2c2218)
	inkDim = hexc(0x7a6850)
	inkRed = hexc(0x9c3a24)
	gold   = hexc(0xffd977)
	panel  = hexc(0x17120e)
	cream  = hexc(0xf1e6cf)
	dim    = hexc(0x9a8b76)
	faint  = hexc(0x65594a)
	rock   = hexc(0x2a2622)
	nobody = hexc(0x55504a)
)

func (a *App) layerColor(l int) RGB {
	n := len(a.d.layers)
	p := 0.0
	if n > 1 {
		p = float64(n-1-l) / float64(n-1) * float64(len(strata)-1)
	}
	i := min(int(p), len(strata)-2)
	c := mix(strata[i], strata[i+1], p-float64(i))
	if n > len(strata) && l%2 == 0 {
		c = c.mul(0.88)
	}
	return c
}

type view int

const (
	vLoad view = iota
	vDig
	vFind
	vList
	vFile
	vCommit
	vHelp
)

type cellCache struct {
	top, bot int32 // seg index
	k        int8  // eighths belonging to bot
}

type place struct {
	f      int
	x, y   int
	hidden bool // lies outside the folder in view
}

type label struct {
	x, y int
	s    string
}

type App struct {
	o    options
	w    *work
	d    *Dig
	scr  *Screen
	term *Term

	site   *Site
	stack  []string
	cx, cy int
	sky, G int
	cells  [][]cellCache
	labels []label
	built  time.Time
	cost   time.Duration // of the last rebuild, so a huge site redraws less often

	scale    []int64
	scaleTot int64

	view  view
	back  view
	finds []Find
	found map[string]bool
	place []place
	cur   Find // open card
	curAt time.Time
	lens  bool
	rank  map[int32]int // author -> colour

	list int
	top  int

	file     int32
	fline    int
	ftop     int
	fback    view
	commit   int32
	cstat    []string
	ctop     int
	cback    view
	statFor  int32
	stillFor [2]int
	stillN   int64
	helpBack view

	replay   time.Time // when the replay began
	replayT  time.Duration
	started  time.Time
	now      time.Time
	note     string
	noteTill time.Time
	quit     bool
	dirty    bool
	still    bool // no animation, for pictures

	pickKey string
	pickSeg Seg
	pickOK  bool
}

func hash(x, y int) uint32 {
	h := uint32(x)*374761393 + uint32(y)*668265263
	h = (h ^ h>>13) * 1274126177
	return h ^ h>>16
}
func rnd(x, y int) float64 { return float64(hash(x, y)%10000) / 10000 }

func newApp(o options, w *work, width, height int, tc bool) *App {
	a := &App{o: o, w: w, d: w.d, found: map[string]bool{}, started: time.Now(), now: time.Now(), statFor: -1, dirty: true}
	a.scr = newScreen(width, height, tc)
	a.measure()
	if b, err := os.ReadFile(filepath.Join(w.d.r.scratch, "found.json")); err == nil {
		var ks []string
		json.Unmarshal(b, &ks)
		for _, k := range ks {
			a.found[k] = true
		}
	}
	w.onReady = func() {
		a.view = vDig
		a.enter("", nil)
		a.cx, a.cy = a.scr.w/2, a.G/3
		if w.d.share() > 0.9 {
			a.startReplay(2400 * time.Millisecond)
		}
	}
	w.onChange = func() { a.relayout() }
	w.onLayers = func() {
		if a.site != nil {
			a.rebuild(true)
			a.dirty = true
		}
	}
	w.onSurveyed = func(f int32) { a.site.markDirty(f); a.dirty = true }
	w.onFinds = func(fs []Find) {
		a.finds = fs
		for _, f := range fs {
			if f.Key == a.cur.Key {
				a.cur = f // the open card may know more now
			}
		}
		a.locate()
		a.dirty = true
	}
	return a
}

func (a *App) measure() {
	h := a.scr.h
	a.sky = max(4, min(7, h/6))
	a.G = max(3, h-a.sky-1-5)
}

func (a *App) resize(w, h int) {
	ow := a.scr.w
	a.scr = newScreen(w, h, a.scr.truecolor)
	a.measure()
	if a.site != nil {
		f, l, ok := a.under()
		a.site.setWidth(w)
		a.rebuild(true)
		if ok {
			a.goTo(f, l)
		} else {
			a.cx = a.cx * w / max(1, ow)
		}
		a.clampCursor()
		a.locate()
	}
	a.dirty = true
}

func (a *App) clampCursor() {
	a.cx = max(0, min(a.scr.w-1, a.cx))
	a.cy = max(0, min(a.G-1, a.cy))
}

// enter opens a folder as a dig site of its own.
func (a *App) enter(prefix string, from *Site) {
	a.site = a.d.layout(prefix, a.scr.w)
	a.rebuild(true)
	a.locate()
	if a.w.s != nil && !a.d.settled {
		q := a.d.gaps(a.site)
		if prefix != "" {
			q = append(q, a.site.files...)
		}
		a.w.s.setFocus(q)
	}
	a.dirty = true
}

// relayout re-sorts the ground when we learn more, keeping hold of the line
// under the trowel.
func (a *App) relayout() {
	if a.site == nil {
		return
	}
	f, l, ok := a.under()
	a.enter(a.site.prefix, nil)
	if ok && a.now.Sub(a.started) > 4*time.Second {
		a.goTo(f, l)
	}
}

func (a *App) goTo(f, line int32) bool {
	x, y, ok := a.spot(f, line)
	if ok {
		a.cx, a.cy = x, y
	}
	return ok
}

// spot finds where a line of a file lies on screen.
func (a *App) spot(f, line int32) (int, int, bool) {
	i, ok := a.site.at[f]
	if !ok {
		return 0, 0, false
	}
	c := a.site.colOf(a.site.starts[i] + int64(max(line, 1)-1))
	col := &a.site.cols[c]
	for k, s := range col.segs {
		if s.file == f && line >= s.line && line < s.line+s.n {
			mid := float64(col.cum[k]) - float64(s.n) + float64(line-s.line) + 0.5
			return c, min(a.G-1, int(mid/float64(col.known)*float64(a.G))), true
		}
	}
	return c, a.G / 2, true
}

func (a *App) rebuild(all bool) {
	if len(a.cells) != a.scr.w || all {
		a.cells = make([][]cellCache, a.scr.w)
	}
	ch, began := false, time.Now()
	for c := range a.site.cols {
		if !a.site.cols[c].dirty && !all && a.cells[c] != nil {
			continue
		}
		ch = true
		a.d.buildColumn(a.site, c)
		a.columnCells(c)
	}
	if ch {
		a.rankPeople()
		a.placeLabels()
		a.locate()
		a.pickKey = ""
	}
	a.built, a.cost = a.now, time.Since(began)
}

func (a *App) columnCells(c int) {
	col := &a.site.cols[c]
	out := make([]cellCache, a.G)
	for y := range out {
		if len(col.segs) == 0 {
			out[y] = cellCache{-1, -1, 0}
			continue
		}
		var s [8]int
		for i := range s {
			s[i] = col.seg((float64(y) + (float64(i)+0.5)/8) / float64(a.G))
		}
		lt, lb := int(a.d.layerOf[col.segs[s[0]].c]), int(a.d.layerOf[col.segs[s[7]].c])
		cc := cellCache{int32(s[0]), int32(s[7]), 0}
		if lt != lb {
			k := 8
			for i := range s {
				if l := int(a.d.layerOf[col.segs[s[i]].c]); l-lb < lt-l {
					k = i
					break
				}
			}
			cc.k = int8(8 - k)
		}
		out[y] = cc
	}
	a.cells[c] = out
}

// rankPeople counts what is in view, for the colours and the key.
func (a *App) rankPeople() {
	n := map[int32]int64{}
	a.scale, a.scaleTot = make([]int64, len(a.d.layers)), 0
	for c := range a.site.cols {
		for _, s := range a.site.cols[c].segs {
			n[a.d.r.commits[s.c].author] += int64(s.n)
			a.scale[a.d.layerOf[s.c]] += int64(s.n)
			a.scaleTot += int64(s.n)
		}
	}
	ids := make([]int32, 0, len(n))
	for k := range n {
		ids = append(ids, k)
	}
	sort.Slice(ids, func(i, j int) bool {
		if n[ids[i]] != n[ids[j]] {
			return n[ids[i]] > n[ids[j]]
		}
		return ids[i] < ids[j]
	})
	a.rank = map[int32]int{}
	for i, id := range ids {
		if i < len(people) {
			a.rank[id] = i
		}
	}
}

// placeLabels writes each layer's name where it lies thickest.
func (a *App) placeLabels() {
	type best struct{ x, y, n int }
	bs := make([]best, len(a.d.layers))
	for y := 1; y < a.G-1; y++ {
		for x := 0; x < a.scr.w; {
			cl := func(x int) int {
				if a.cells[x] == nil || a.cells[x][y].top < 0 || a.cells[x][y].k != 0 {
					return -1
				}
				return int(a.d.layerOf[a.site.cols[x].segs[a.cells[x][y].top].c])
			}
			l := cl(x)
			x0 := x
			for x < a.scr.w && cl(x) == l {
				x++
			}
			if l >= 0 && x-x0 > bs[l].n {
				bs[l] = best{x0, y, x - x0}
			}
		}
	}
	a.labels = a.labels[:0]
	for l, b := range bs {
		s := a.d.layers[l]
		if b.n >= len(s)+4 {
			a.labels = append(a.labels, label{b.x + (b.n-len(s))/2, b.y, s})
		}
	}
}

// locate puts each find where it belongs in the ground.
func (a *App) locate() {
	a.place = a.place[:0]
	if a.site == nil {
		return
	}
	used := map[[2]int]bool{}
	for i := range a.finds {
		f := &a.finds[i]
		p := place{f: i}
		if f.File >= 0 {
			line := f.Line
			if line == 0 {
				for _, r := range a.d.files[f.File].runs {
					if r.c == f.Commit {
						line = r.line
						break
					}
				}
			}
			x, y, ok := a.spot(f.File, line)
			p.hidden = !ok
			if ok && a.d.files[f.File].runs == nil {
				y = a.G / 2
			}
			p.x, p.y = x, y
		} else {
			p.hidden = a.site.prefix != ""
			h := 0
			for _, c := range f.Kind {
				h = h*31 + int(c)
			}
			p.x = int(float64(a.scr.w) * (0.08 + 0.84*rnd(h&0xffff, 7)))
			p.y = min(a.G-1, int(a.d.depth(&a.site.cols[p.x], f.T)*float64(a.G)))
		}
		for !p.hidden && used[[2]int{p.x, p.y}] {
			if p.x += 2; p.x >= a.scr.w {
				p.x = 0
			}
		}
		used[[2]int{p.x, p.y}] = true
		a.place = append(a.place, p)
	}
}

func (a *App) findAt(x, y int) int {
	for i, p := range a.place {
		if !p.hidden && p.y == y && (p.x == x) {
			return i
		}
	}
	return -1
}

// under says which line lies beneath the trowel, preferring one worth reading.
func (a *App) under() (int32, int32, bool) {
	if a.site == nil || a.cx >= len(a.site.cols) {
		return 0, 0, false
	}
	key := fmt.Sprint(a.site.prefix, a.cx, a.cy, a.G, a.scr.w)
	if key == a.pickKey {
		return a.pickSeg.file, a.pickSeg.line, a.pickOK
	}
	a.pickKey, a.pickOK = key, false
	col := &a.site.cols[a.cx]
	if len(col.segs) == 0 {
		return 0, 0, false
	}
	lo, hi := col.seg(float64(a.cy)/float64(a.G)), col.seg((float64(a.cy)+0.99)/float64(a.G))
	step := max(1, (hi-lo+1)/6)
	best := -1
	for i := lo; i <= hi; i += step {
		s := col.segs[i]
		// Only the part of the run that really lies within this cell.
		x0 := col.cum[i] - int64(s.n)
		c0, c1 := int64(float64(a.cy)/float64(a.G)*float64(col.known)), int64((float64(a.cy)+1)/float64(a.G)*float64(col.known))
		from, to := s.line+int32(max(0, c0-x0)), s.line+int32(min(int64(s.n), max(c1-x0, 1)))
		if to <= from {
			from, to = s.line, s.line+1
		}
		l, v := a.d.bestLine(s.file, Run{from, to - from, s.c})
		if v > best {
			best = v
			a.pickSeg = Seg{s.file, l, 1, s.c}
			a.pickOK = true
		}
		if v > 45 {
			break
		}
	}
	return a.pickSeg.file, a.pickSeg.line, a.pickOK
}

// ---- drawing ------------------------------------------------------------

func (a *App) startReplay(t time.Duration) {
	if !a.still {
		a.replay, a.replayT = a.now, t
	}
}

func (a *App) replaying() (float64, bool) {
	if a.replay.IsZero() {
		return 0, false
	}
	p := float64(a.now.Sub(a.replay)) / float64(a.replayT)
	if p >= 1 {
		a.replay = time.Time{}
		return 0, false
	}
	return p, true
}

func (a *App) skyAt(x, y int) (RGB, RGB) {
	h := float64(a.now.Hour()) + float64(a.now.Minute())/60
	if a.still {
		h = 18.4
	}
	type st struct {
		h        float64
		top, low RGB
	}
	sts := []st{{0, hexc(0x0a0e1e), hexc(0x1b2136)}, {5, hexc(0x131a33), hexc(0x4a3d52)}, {7, hexc(0x4a6a96), hexc(0xe8a26c)}, {9.5, hexc(0x5f9ccc), hexc(0xbfdbe6)},
		{15, hexc(0x5b98c9), hexc(0xcfe0df)}, {17.5, hexc(0x36507c), hexc(0xe9915e)}, {19.5, hexc(0x141b38), hexc(0x5b3f5a)}, {24, hexc(0x0a0e1e), hexc(0x1b2136)}}
	i := 0
	for i+2 < len(sts) && sts[i+1].h <= h {
		i++
	}
	t := (h - sts[i].h) / (sts[i+1].h - sts[i].h)
	top, low := mix(sts[i].top, sts[i+1].top, t), mix(sts[i].low, sts[i+1].low, t)
	v := float64(y) / float64(max(1, a.sky))
	return mix(top, low, v*v), top
}

func (a *App) drawSky() {
	s := a.scr
	t := a.now.Sub(a.started).Seconds()
	for y := 0; y < a.sky; y++ {
		for x := 0; x < s.w; x++ {
			c, top := a.skyAt(x, y)
			*s.at(x, y) = Cell{ch: ' ', fg: c, bg: c}
			if top.lum() < 0.3 && y < a.sky-1 && rnd(x, y+900) > 0.985 {
				b := 0.45 + 0.35*math.Sin(t*1.3+float64(x))
				*s.at(x, y) = Cell{ch: '·', fg: mix(c, cream, b), bg: c}
			}
		}
	}
	if a.now.Month() == time.December { // it is, after all, that time of year
		for i := 0; i < s.w/7; i++ {
			sp := 0.5 + rnd(i, 3)
			y := int(t*sp+rnd(i, 4)*20) % max(1, a.sky)
			x := int(rnd(i, 5)*float64(s.w)+math.Sin(t*0.6+float64(i))*1.5+float64(s.w)) % s.w
			p := s.at(x, y)
			p.ch, p.fg = '·', mix(p.bg, hexc(0xffffff), 0.75)
		}
	}
}

func (a *App) draw() {
	s := a.scr
	if s.w < 60 || s.h < 20 {
		s.fill(0, 0, s.w, s.h, panel)
		s.text(1, 1, "The site needs a bigger window:", Style{fg: cream}, 0)
		s.text(1, 2, "at least 60 by 20.", Style{fg: cream}, 0)
		return
	}
	switch a.view {
	case vLoad:
		a.drawLoad()
	case vDig, vFind, vHelp:
		if a.site != nil {
			a.drawDig()
		} else {
			a.drawLoad()
		}
		if a.view == vFind {
			a.drawCard()
		}
		if a.view == vHelp {
			a.drawHelp()
		}
	case vList:
		a.drawList()
	case vFile:
		a.drawFile()
	case vCommit:
		a.drawCommit()
	}
	if a.now.Before(a.noteTill) {
		n := " " + a.note + " "
		s.text((s.w-width(n))/2, s.h-1, n, Style{fg: ink, bg: &gold, bold: true}, 0)
	}
}

func (a *App) say(s string) { a.note, a.noteTill = s, a.now.Add(1800*time.Millisecond) }

func (a *App) drawLoad() {
	s := a.scr
	t := a.now.Sub(a.started).Seconds()
	s.fill(0, 0, s.w, s.h, panel)
	h := int(math.Min(float64(s.h)*0.45, 2+t*1.5))
	for y := s.h - h; y < s.h; y++ {
		for x := 0; x < s.w; x++ {
			d := float64(y-(s.h-h)) + 1.5*math.Sin(float64(x)*0.07) + math.Sin(float64(x)*0.19+2)
			i := max(0, min(len(strata)-1, int(d/2)+2))
			c := strata[i].mul(0.55 + 0.05*rnd(x, y))
			*s.at(x, y) = Cell{ch: ' ', fg: c, bg: c}
		}
	}
	m := "Pegging out " + a.d.r.name
	s.text((s.w-width(m))/2, s.h/4, m, Style{fg: cream, bold: true}, 0)
	m = "reading commits: " + comma(int64(a.d.r.nlog))
	s.text((s.w-width(m))/2, s.h/4+2, m, Style{fg: dim}, 0)
}

func (a *App) light(x, y int) float64 {
	dx, dy := float64(x-a.cx)*0.5, float64(y-a.cy)
	return 0.8 + 0.34*math.Exp(-(dx*dx+dy*dy)/60) + 0.05*(rnd(x, y)-0.5)
}

func (a *App) segColor(sg Seg) RGB {
	if a.lens {
		if k, ok := a.rank[a.d.r.commits[sg.c].author]; ok {
			return people[k]
		}
		return nobody
	}
	return a.layerColor(int(a.d.layerOf[sg.c]))
}

func (a *App) drawDig() {
	s := a.scr
	if a.anyDirty() && (a.now.Sub(a.built) > 200*time.Millisecond+10*a.cost || a.still) {
		a.rebuild(false)
	}
	a.drawSky()
	gy := a.sky + 1
	rp, rep := a.replaying()
	upto := math.MaxInt
	if rep {
		upto = int(rp * float64(len(a.d.layers)) * 1.02)
	}
	t := a.now.Sub(a.started).Seconds()

	// The ground.
	for x := 0; x < s.w; x++ {
		col := &a.site.cols[x]
		cc := a.cells[x]
		surface := 0
		if rep && len(col.segs) > 0 {
			i := sort.Search(len(col.segs), func(i int) bool { return int(a.d.layerOf[col.segs[i].c]) <= upto })
			if i > 0 {
				surface = int(math.Round(float64(col.cum[i-1]) / float64(col.known) * float64(a.G)))
			}
		}
		for y := 0; y < a.G; y++ {
			p := s.at(x, gy+y)
			if y < surface {
				c, _ := a.skyAt(x, a.sky)
				c = mix(c, panel, 0.35+0.4*float64(y)/float64(a.G))
				*p = Cell{ch: ' ', fg: c, bg: c}
				continue
			}
			l := a.light(x, y)
			if cc == nil || cc[y].top < 0 {
				c := rock.mul(l * 1.1)
				*p = Cell{ch: ' ', fg: c, bg: c}
				if (x+y*2)%7 == 0 {
					p.ch, p.fg = '╱', c.mul(1.35)
				}
				if v := math.Mod(float64(x)/9-t*2.2+rnd(1, y)*0.4, 9); !a.still && v > -0.3 && v < 0.3 {
					p.bg = c.mul(1.35)
				}
				continue
			}
			q := cc[y]
			top := a.segColor(col.segs[q.top]).mul(l)
			if a.lens {
				bot := a.segColor(col.segs[q.bot]).mul(l)
				*p = Cell{ch: '▄', fg: bot, bg: top}
				if top == bot {
					p.ch = ' '
				}
				continue
			}
			if q.k > 0 {
				bot := a.segColor(col.segs[q.bot]).mul(l)
				*p = Cell{ch: []rune(" ▁▂▃▄▅▆▇█")[q.k], fg: bot, bg: top}
				continue
			}
			*p = Cell{ch: ' ', fg: top, bg: top}
			lay := int(a.d.layerOf[col.segs[q.top].c])
			if h := rnd(x*3+1, y*5+lay); h > 0.86 {
				depth := 1 - float64(lay)/float64(max(1, len(a.d.layers)-1))
				sets := []string{"',\"`", "·.∘,", "·∘~.", "~-·.", "-_=.", "_=-▪"}
				g := []rune(sets[min(len(sets)-1, int(depth*float64(len(sets))))])
				p.ch = g[int(hash(x, y+77))%len(g)]
				if h > 0.93 {
					p.fg = top.mul(1.3)
				} else {
					p.fg = top.mul(0.72)
				}
			}
		}
	}

	// Folder boundaries, pegged out along the surface.
	string0 := hexc(0x4d3b26)
	for x := 0; x < s.w; x++ {
		*s.at(x, a.sky) = Cell{ch: '▔', fg: strata[0].mul(1.1), bg: string0}
	}
	free := 0
	for _, sp := range a.site.spans {
		x0 := int(sp.start * int64(s.w) / max(1, a.site.total))
		x1 := int(sp.end * int64(s.w) / max(1, a.site.total))
		if x0 > 0 && x1-x0 >= 3 && x0 < s.w {
			for y := 0; y < a.G; y++ {
				p := s.at(x0, gy+y)
				p.bg, p.fg = p.bg.mul(0.8), p.fg.mul(0.8)
			}
		}
		if x0 < free || x1-x0 < 3 {
			continue
		}
		on := a.cx >= x0 && a.cx < x1
		n := cut(sp.name, x1-x0-1)
		if x1-x0 < 9 && width(sp.name) > x1-x0-1 {
			continue
		}
		st := Style{fg: hexc(0xd8c4a0), bg: &string0}
		if on {
			st.fg, st.bold = gold, true
		}
		free = s.text(x0, a.sky, "╷"+n, st, x1)
	}

	// The names of the layers.
	if !a.lens && !rep {
		for _, l := range a.labels {
			for i, c := range l.s {
				p := s.at(l.x+i, gy+l.y)
				k := 0.62
				if p.bg.lum() > 0.42 {
					p.fg = mix(p.bg, ink, k)
				} else {
					p.fg = mix(p.bg, cream, k)
				}
				p.ch, p.bold = c, true
			}
		}
	}

	// Ash from the great clearance.
	if !rep {
		for _, f := range a.finds {
			if f.Kind != "The ash layer" || a.site.prefix != "" {
				continue
			}
			hot := a.found[f.Key]
			for x := 0; x < s.w; x++ {
				if len(a.site.cols[x].segs) == 0 {
					continue
				}
				y := int(a.d.depth(&a.site.cols[x], f.T) * float64(a.G))
				if y >= a.G {
					continue
				}
				p := s.at(x, gy+y)
				p.ch, p.bold = '╌', false
				p.bg = p.bg.mul(0.72)
				p.fg = hexc(0x1a1512)
				if hot {
					p.fg = mix(hexc(0xd9531e), gold, 0.5+0.5*math.Sin(t*2+float64(x)*0.7))
				}
			}
		}
	}

	if rep {
		l := a.d.layers[min(len(a.d.layers)-1, max(0, upto))]
		b := " " + l + " "
		s.text((s.w-width(b))/2, 1, b, Style{fg: ink, bg: &gold, bold: true}, 0)
	} else {
		a.drawTrench(gy, t)
	}
	a.drawCamp(rep)
	a.drawPanel()
}

func (a *App) anyDirty() bool {
	for i := range a.site.cols {
		if a.site.cols[i].dirty {
			return true
		}
	}
	return false
}

func (a *App) drawTrench(gy int, t float64) {
	s := a.scr
	// The shaft down to the trowel, with a rope.
	for y := 0; y < a.cy; y++ {
		p := s.at(a.cx, gy+y)
		c := p.bg.mul(0.3)
		*p = Cell{ch: '┊', fg: hexc(0xc9a86a), bg: c}
	}
	for _, pl := range a.place {
		if pl.hidden {
			continue
		}
		f := &a.finds[pl.f]
		p := s.at(pl.x, gy+pl.y)
		if a.found[f.Key] {
			p.ch, p.fg, p.bg, p.bold = f.Glyph, hexc(0xfff6dc), p.bg.mul(0.45), true
			continue
		}
		g := 0.55 + 0.45*math.Sin(t*2.4+float64(pl.f)*1.9)
		if a.still {
			g = 0.9
		}
		p.ch, p.fg, p.bold = '✦', mix(p.bg, hexc(0xffe9a8), 0.35+0.65*g), true
		p.bg = p.bg.mul(0.75)
	}
	p := s.at(a.cx, gy+a.cy)
	ch := '◦'
	if i := a.findAt(a.cx, a.cy); i >= 0 {
		ch = '✦'
		if a.found[a.finds[a.place[i].f].Key] {
			ch = a.finds[a.place[i].f].Glyph
		}
	}
	*p = Cell{ch: ch, fg: ink, bg: gold, bold: true}
	for _, d := range [][2]int{{-1, 0}, {1, 0}} {
		q := s.at(a.cx+d[0], gy+a.cy)
		if a.findAt(a.cx+d[0], a.cy) < 0 {
			q.ch, q.fg = map[int]rune{-1: '[', 1: ']'}[d[0]], gold
			q.bold = true
			q.bg = q.bg.mul(0.6)
		}
	}
}

func (a *App) drawCamp(rep bool) {
	s := a.scr
	y := a.sky - 1
	put := func(x, y int, str string, c RGB, b bool) { s.text(x, y, str, Style{fg: c, bold: b}, 0) }
	tent := hexc(0xe08a3c)
	put(5, y-1, "▟▙", tent, false)
	put(7, y-1, "▄▄▖", tent.mul(0.7), false)
	put(4, y, "▟██▙", tent, false)
	put(8, y, "██▌", tent.mul(0.7), false)
	s.at(5, y).ch, s.at(5, y).bg, s.at(5, y).fg = '▐', tent, hexc(0x3a2412)
	put(13, y, "▁▂▁", hexc(0x8a6a3c), false)
	n := 0
	for _, f := range a.finds {
		if a.found[f.Key] {
			n++
		}
	}
	heap := []string{"", "▁", "▁▂▁", "▁▂▃▂▁", "▁▃▅▄▂▁", "▁▃▅▆▅▃▁"}
	if k := min(len(heap)-1, (n+2)/3); k > 0 {
		put(s.w-12, y, heap[k], hexc(0x8a6a3c), false)
	}
	if !rep {
		c := hexc(0x1d1510)
		if bg := s.at(a.cx, y).bg; bg.lum() < 0.3 {
			c = hexc(0xf3dcae)
		}
		put(a.cx, y-1, "o", c, true)
		put(a.cx-1, y, "/", c, true)
		put(a.cx, y, "█", c, true)
		put(a.cx+1, y, "\\", c, true)
	}

	light := cream
	if _, top := a.skyAt(0, 0); top.lum() > 0.42 {
		light = ink
	}
	x := s.text(2, 0, a.d.r.name, Style{fg: light, bold: true}, 0)
	if a.site.prefix != "" {
		x = s.text(x, 0, " / "+clean(strings.TrimSuffix(a.site.prefix, "/")), Style{fg: light}, 0)
	}
	if a.o.rev != "HEAD" {
		x = s.text(x, 0, " at "+clean(a.o.rev), Style{fg: light}, 0)
	}
	cs := count(int64(a.d.r.nlog), "commit")
	if !a.d.r.logged {
		cs = "reading history, " + cs
	}
	r := fmt.Sprintf("%s · %s standing", cs, count(a.site.total, "line"))
	if !a.d.settled {
		r = fmt.Sprintf("surveying %s of %s files · ", comma(int64(a.d.doneFiles)), comma(int64(len(a.d.files)))) + r
	}
	if a.d.r.shallow {
		r = "shallow clone · " + r
	}
	if width(r) < s.w-x-4 {
		s.text(s.w-2-width(r), 0, r, Style{fg: light}, 0)
	}
	if len(a.finds) > 0 {
		r = fmt.Sprintf("%d of %d finds dug up", n, len(a.finds))
		s.text(s.w-2-width(r), 1, r, Style{fg: mix(light, s.at(s.w-3, 1).bg, 0.25)}, 0)
	}
}

func (a *App) keysLine(y int, ks ...string) {
	x := 2
	for i := 0; i+1 < len(ks); i += 2 {
		if x+width(ks[i])+width(ks[i+1])+1 > a.scr.w-1 {
			break
		}
		x = a.scr.text(x, y, ks[i], Style{fg: gold, bold: true}, 0)
		x = a.scr.text(x+1, y, ks[i+1], Style{fg: dim}, 0) + 3
	}
}

func (a *App) drawPanel() {
	s := a.scr
	y := s.h - 5
	s.fill(0, y, s.w, 5, panel)
	if a.lens {
		x := 2
		ids := make([]int32, len(a.rank))
		for id, k := range a.rank {
			ids[k] = id
		}
		for k, id := range ids {
			n := a.d.r.authors[id]
			if x+width(n)+4 > s.w {
				break
			}
			x = s.text(x, y, "■ ", Style{fg: people[k]}, 0)
			x = s.text(x, y, n, Style{fg: cream}, 0) + 2
		}
		if x+13 < s.w {
			s.text(s.text(x, y, "■ ", Style{fg: nobody}, 0), y, "everyone else", Style{fg: dim}, 0)
		}
	} else {
		a.drawScale(y)
	}
	if i := a.findAt(a.cx, a.cy); i >= 0 {
		f := &a.finds[a.place[i].f]
		if a.found[f.Key] {
			x := s.text(2, y+1, string(f.Glyph)+" "+f.Kind, Style{fg: gold, bold: true}, 0)
			s.text(x+2, y+1, f.Title, Style{fg: cream}, s.w-1)
		} else {
			x := s.text(2, y+1, "✦ Something is buried here:", Style{fg: gold, bold: true}, 0)
			s.text(x+1, y+1, f.Hint+".", Style{fg: cream, ital: true}, s.w-1)
		}
		m := "Press enter to brush it off."
		if a.found[f.Key] {
			m = "Press enter to read it again."
		}
		s.text(2, y+2, m, Style{fg: dim}, 0)
	} else if f, l, ok := a.under(); ok {
		c := a.pickSeg.c
		col := a.segColor(a.pickSeg)
		x := s.text(2, y+1, "██ ", Style{fg: col}, 0)
		x = s.text(x, y+1, a.d.when(c), Style{fg: cream, bold: true}, 0)
		x = s.text(x+2, y+1, a.d.who(c), Style{fg: hexc(0xd9b98a)}, 0)
		subj, _ := a.d.r.message(c)
		s.text(x+2, y+1, "“"+cut(subj, s.w-x-6)+"”", Style{fg: dim, ital: true}, s.w-1)
		x = s.text(2, y+2, cut(clean(a.d.files[f].path), s.w/2)+":"+strconv.Itoa(int(l)), Style{fg: hexc(0x8fb3a8)}, 0)
		s.text(x+2, y+2, cut(strings.TrimSpace(detab(a.d.r.line(a.d.files[f].path, int(l)))), s.w-x-4), Style{fg: cream}, s.w-1)
	} else {
		s.text(2, y+1, "This ground has not been surveyed yet.", Style{fg: dim}, 0)
	}
	ks := []string{"arrows", "dig", "enter", "look closer", "tab", "next find", "z", "open folder"}
	if a.site.prefix != "" {
		ks = append(ks, "esc", "back up")
	}
	ks = append(ks, "c", "catalogue", "p", map[bool]string{false: "people", true: "years"}[a.lens], "r", "replay", "?", "help", "q", "leave")
	a.keysLine(y+4, ks...)
}

// drawScale is the key to the layers: each as wide as its share.
func (a *App) drawScale(y int) {
	s := a.scr
	n, tot := a.scale, a.scaleTot
	if tot == 0 {
		return
	}
	here := -1
	if _, _, ok := a.under(); ok {
		here = int(a.d.layerOf[a.pickSeg.c])
	}
	var acc int64
	W := s.w - 4
	for l, k := range n {
		x0, x1 := int(acc*int64(W)/tot), int((acc+k)*int64(W)/tot)
		acc += k
		c := a.layerColor(l)
		if l != here {
			c = c.mul(0.72)
		}
		for x := x0; x < x1; x++ {
			*s.at(2+x, y) = Cell{ch: ' ', fg: c, bg: c}
		}
		lb := a.d.layers[l]
		tx := c.mul(0.35)
		if c.lum() < 0.35 {
			tx = mix(c, cream, 0.7)
		}
		if l == here {
			lb += " " + percent(float64(k)/float64(tot))
		}
		if x1-x0 >= width(lb)+2 {
			s.text(2+x0+(x1-x0-width(lb))/2, y, lb, Style{fg: tx, bold: l == here}, 0)
		}
	}
}

func wrap(s string, w int) []string {
	var out []string
	line := ""
	for _, f := range strings.Fields(s) {
		for width(f) > w {
			r := []rune(f)
			k := max(1, min(len(r)-1, w-1))
			if line != "" {
				out = append(out, line)
				line = ""
			}
			out = append(out, string(r[:k]))
			f = string(r[k:])
		}
		if line != "" && width(line)+1+width(f) > w {
			out = append(out, line)
			line = ""
		}
		if line != "" {
			line += " "
		}
		line += f
	}
	if line != "" {
		out = append(out, line)
	}
	return out
}

type inkLine struct {
	s  string
	st Style
	bg *RGB
}

func (a *App) drawCard() {
	s, f := a.scr, a.cur
	W := min(86, s.w-6)
	in := W - 6
	var ls []inkLine
	add := func(t string, st Style) { ls = append(ls, inkLine{t, st, nil}) }
	add(string(f.Glyph)+"  "+strings.ToUpper(f.Kind), Style{fg: inkRed, bold: true})
	add(f.Title, Style{fg: ink, bold: true})
	add("", Style{})
	if f.File >= 0 {
		p := clean(a.d.files[f.File].path)
		if f.Line > 0 {
			p += ":" + strconv.Itoa(int(f.Line))
		}
		add(p, Style{fg: inkDim})
		if f.Line > 0 && f.Kind != "An undisturbed room" && f.Kind != "Freshly turned soil" {
			t := a.d.r.text(a.d.files[f.File].path)
			ctx := 1
			if s.h < 30 {
				ctx = 0
			}
			for l := int(f.Line) - ctx; l <= int(f.Line)+ctx; l++ {
				if l < 1 || l > len(t) {
					continue
				}
				st, bg := Style{fg: inkDim}, paper2
				if l == int(f.Line) {
					st, bg = Style{fg: ink, bold: true}, hexc(0xf0c869)
				}
				ls = append(ls, inkLine{fmt.Sprintf("%5d  %s", l, detab(t[l-1])), st, &bg})
			}
			add("", Style{})
		}
	}
	for _, p := range f.Story {
		for _, l := range wrap(p, in) {
			add(l, Style{fg: ink})
		}
		add("", Style{})
	}
	for _, l := range wrap(f.Use, in) {
		add(l, Style{fg: hexc(0x4d5a2c), ital: true})
	}
	add("", Style{})
	add("Check it yourself:", Style{fg: inkDim})
	for _, l := range wrap(f.Proof, in) {
		add(l, Style{fg: hexc(0x2f5560)})
	}
	H := min(len(ls)+4, s.h-2)
	if len(ls) > H-4 {
		ls = ls[:H-4]
	}
	x0, y0 := (s.w-W)/2, max(0, (s.h-H)/2)
	t := float64(a.now.Sub(a.curAt)) / float64(750*time.Millisecond)
	if a.still {
		t = 2
	}
	// Keep what lies beneath, so the dust can sit on top.
	under := make([]Cell, W*H)
	for y := 0; y < H; y++ {
		for x := 0; x < W; x++ {
			under[y*W+x] = *s.at(x0+x, y0+y)
		}
	}
	for y := 0; y < H; y++ {
		for x := 0; x < W; x++ {
			c := paper.mul(0.985 + 0.03*rnd(x+f1(f.Key), y))
			*s.at(x0+x, y0+y) = Cell{ch: ' ', fg: c, bg: c}
		}
		if t >= 1 && y > 0 {
			p := s.at(x0+W, y0+y)
			p.bg, p.fg = p.bg.mul(0.45), p.fg.mul(0.45)
		}
	}
	if t >= 1 {
		for x := 1; x <= W; x++ {
			p := s.at(x0+x, y0+H)
			p.bg, p.fg = p.bg.mul(0.45), p.fg.mul(0.45)
		}
	}
	for i, l := range ls {
		if l.bg != nil {
			for x := 2; x < W-2; x++ {
				*s.at(x0+x, y0+1+i) = Cell{ch: ' ', fg: *l.bg, bg: *l.bg}
			}
		}
		s.text(x0+3, y0+1+i, cut(l.s, in), l.st, x0+W-2)
	}
	ks := []string{"enter", "see the commit"}
	if f.File >= 0 {
		ks = []string{"enter", "open the file", "g", "see the commit"}
	}
	ks = append(ks, "y", "copy the check", "tab", "next find", "esc", "back")
	x := x0 + 3
	for i := 0; i < len(ks); i += 2 {
		if x+width(ks[i])+width(ks[i+1])+1 > x0+W-1 {
			break
		}
		x = s.text(x, y0+H-1, ks[i], Style{fg: inkRed, bold: true}, x0+W-1)
		x = s.text(x+1, y0+H-1, ks[i+1], Style{fg: inkDim}, x0+W-1) + 2
	}
	if t < 1 {
		for y := 0; y < H; y++ {
			for x := 0; x < W; x++ {
				at := 0.75*float64(x)/float64(W) + 0.25*rnd(x, y*3) + 0.06*math.Sin(float64(y)*1.3)
				if at < t {
					continue
				}
				c := under[y*W+x]
				e := at - t
				if e < 0.12 {
					c.ch, c.fg = []rune("·░▒")[int(e/0.0401)%3], paper
				}
				*s.at(x0+x, y0+y) = c
			}
		}
	}
}

func f1(s string) int {
	h := 0
	for _, c := range s {
		h = h*31 + int(c)
	}
	return h & 0xffff
}

func (a *App) drawHelp() {
	s := a.scr
	ls := []string{"HOW TO READ THE GROUND", "",
		"This is a cut through everything that stands in the repository today. Each column is a slice of the files named along the surface, and its lines are sorted by age: newest on top, oldest at the bottom. Equal areas are equal amounts of code. The oldest folders lie to the left.",
		"", "The glints are finds. Dig one up to read its story, and the git command that proves it.", "",
		"arrows, hjkl|move the trowel; with shift, or HJKL, move faster", "enter or space|brush off a find, or open the file under the trowel", "tab, shift-tab|go to the next or previous find",
		"z|open the folder under the trowel as its own site", "esc or -|go back up", "c|the catalogue of every find", "p|colour the ground by who wrote it", "r|watch the ground being laid down",
		"y|copy a find's proof command", "mouse|click to move, click again to dig", "q|leave"}
	W := min(78, s.w-4)
	type row struct {
		k, v string
		h    bool
	}
	var rs []row
	for i, l := range ls {
		if k, v, ok := strings.Cut(l, "|"); ok {
			for j, p := range wrap(v, W-24) {
				if j > 0 {
					k = ""
				}
				rs = append(rs, row{k, p, false})
			}
			continue
		}
		if l == "" {
			rs = append(rs, row{})
		}
		for _, p := range wrap(l, W-6) {
			rs = append(rs, row{p, "", i == 0})
		}
	}
	H := min(len(rs)+2, s.h)
	x0, y0 := (s.w-W)/2, max(0, (s.h-H)/2)
	s.fill(x0, y0, W, H, paper)
	for i, r := range rs {
		if i >= H-1 {
			break
		}
		st := Style{fg: ink}
		if r.h || r.v != "" {
			st = Style{fg: inkRed, bold: true}
		}
		s.text(x0+3, y0+1+i, r.k, st, x0+W-2)
		s.text(x0+21, y0+1+i, r.v, Style{fg: ink}, x0+W-2)
	}
}

func (a *App) drawList() {
	s := a.scr
	s.fill(0, 0, s.w, s.h, paper)
	s.text(3, 1, "THE CATALOGUE", Style{fg: inkRed, bold: true}, 0)
	n := 0
	for _, f := range a.finds {
		if a.found[f.Key] {
			n++
		}
	}
	s.text(18, 1, fmt.Sprintf("%s: %d of %d finds dug up", a.d.r.name, n, len(a.finds)), Style{fg: inkDim}, 0)
	rows := (s.h - 5) / 2
	a.top = max(min(a.top, a.list), a.list-rows+1)
	for i := 0; i < rows && a.top+i < len(a.finds); i++ {
		f := &a.finds[a.top+i]
		y := 3 + i*2
		bg := paper
		if a.top+i == a.list {
			bg = hexc(0xf0c869)
			s.fill(1, y, s.w-2, 2, bg)
		}
		lay := a.layerColor(int(a.d.layerOf[f.Commit]))
		s.text(3, y, "█", Style{fg: lay}, 0)
		s.text(3, y+1, "█", Style{fg: lay}, 0)
		if a.found[f.Key] {
			s.text(6, y, string(f.Glyph)+"  "+f.Kind, Style{fg: ink, bold: true}, 34)
			s.text(36, y, cut(f.Title, s.w-52), Style{fg: ink}, 0)
			w := a.d.who(f.Commit)
			if f.File >= 0 {
				w = clean(a.d.files[f.File].path)
			}
			s.text(36, y+1, cut(w, s.w-40), Style{fg: inkDim}, 0)
		} else {
			s.text(6, y, "✦  Still in the ground", Style{fg: inkDim}, 34)
			h := strings.ToUpper(f.Hint[:1]) + f.Hint[1:] + "."
			s.text(36, y, cut(h, s.w-52), Style{fg: inkDim, ital: true}, 0)
		}
		dt := a.d.r.commits[f.Commit].Date().Format("Jan 2006")
		s.text(s.w-3-len(dt), y, dt, Style{fg: inkDim}, 0)
	}
	ks := []string{"↑↓", "choose", "enter", "dig there", "esc", "back"}
	x := 3
	for i := 0; i < len(ks); i += 2 {
		x = s.text(x, s.h-1, ks[i], Style{fg: inkRed, bold: true}, 0)
		x = s.text(x+1, s.h-1, ks[i+1], Style{fg: inkDim}, 0) + 3
	}
}

func (a *App) drawFile() {
	s := a.scr
	f := &a.d.files[a.file]
	t := a.d.r.text(f.path)
	s.fill(0, 0, s.w, s.h, panel)
	x := s.text(2, 0, clean(f.path), Style{fg: gold, bold: true}, 0)
	info := count(int64(f.lines), "line")
	if f.touches > 0 {
		info += fmt.Sprintf(" · changed %s on the main line", count(int64(f.touches), "time"))
	}
	s.text(x+3, 0, info, Style{fg: dim}, 0)
	H := s.h - 5
	if a.fline < a.ftop+2 {
		a.ftop = a.fline - 2
	}
	if a.fline > a.ftop+H-3 {
		a.ftop = a.fline - H + 3
	}
	a.ftop = max(1, min(a.ftop, len(t)-H+1))
	if a.ftop < 1 {
		a.ftop = 1
	}
	narrow := s.w < 96
	var prev int32 = -1
	for i := 0; i < H; i++ {
		l := a.ftop + i
		if l > len(t) {
			break
		}
		y := 2 + i
		on := l == a.fline
		bg := panel
		if on {
			bg = hexc(0x3a2d1e)
			s.fill(0, y, s.w-2, 1, bg)
		}
		x := 2
		k := runAt(f.runs, int32(l))
		if k >= 0 {
			c := f.runs[k].c
			lc := a.segColor(Seg{c: c})
			s.text(x, y, "█", Style{fg: lc}, 0)
			if c != prev || on {
				who := Style{fg: mix(lc, cream, 0.35)}
				s.text(x+2, y, a.d.r.commits[c].Date().Format("Jan 2006"), who, 0)
				if !narrow {
					s.text(x+11, y, cut(a.d.who(c), 16), Style{fg: dim}, 0)
				}
			}
			prev = c
		}
		x += 12
		if !narrow {
			x += 17
		}
		s.text(x, y, fmt.Sprintf("%5d", l), Style{fg: faint}, 0)
		cl := cream
		if looksComment(t[l-1]) {
			cl = hexc(0xa9b79a)
		}
		s.text(x+7, y, detab(t[l-1]), Style{fg: cl, bold: on}, s.w-3)
	}
	// The whole file as a core sample down the right-hand side.
	for i := 0; i < H; i++ {
		col := func(q float64) RGB {
			if k := runAt(f.runs, int32(q*float64(f.lines))+1); k >= 0 {
				return a.segColor(Seg{c: f.runs[k].c})
			}
			return rock
		}
		p := s.at(s.w-1, 2+i)
		*p = Cell{ch: '▄', bg: col(float64(i) / float64(H)), fg: col((float64(i) + 0.5) / float64(H))}
		if at := (a.fline - 1) * H / max(1, len(t)); at == i {
			s.text(s.w-2, 2+i, "▸", Style{fg: gold}, 0)
		}
	}
	y := s.h - 2
	if k := runAt(f.runs, int32(a.fline)); k >= 0 {
		c := f.runs[k].c
		subj, _ := a.d.r.message(c)
		x := s.text(2, y, a.d.r.commits[c].sha.Short(), Style{fg: hexc(0x8fb3a8)}, 0)
		x = s.text(x+2, y, a.d.when(c), Style{fg: cream, bold: true}, 0)
		x = s.text(x+2, y, a.d.who(c), Style{fg: hexc(0xd9b98a)}, 0)
		s.text(x+2, y, cut("“"+subj+"”", s.w-x-4), Style{fg: dim, ital: true}, 0)
	} else if f.failed {
		s.text(2, y, "git could not say who wrote this file.", Style{fg: dim}, 0)
	} else {
		s.text(2, y, "Surveying this file…", Style{fg: dim}, 0)
	}
	a.keysLine(s.h-1, "↑↓", "move", "enter", "see the commit", "o", "oldest line", "n/N", "next/previous layer", "p", "people", "esc", "back")
}

func (a *App) openCommit(c int32) {
	a.cback = a.view
	a.view, a.commit, a.ctop = vCommit, c, 0
	if a.statFor == c {
		return
	}
	a.statFor, a.cstat = c, nil
	sha := a.d.r.commits[c].sha.String()
	go func() {
		out, _ := a.d.r.output("show", "-m", "--first-parent", "--stat=100,70,200", "--format=", sha)
		ls := strings.Split(strings.Trim(string(out), "\n"), "\n")
		select {
		case a.w.events <- func() {
			if a.statFor == c {
				a.cstat, a.dirty = ls, true
			}
		}:
		case <-a.d.r.ctx.Done():
		}
	}()
}

func (a *App) drawCommit() {
	s := a.scr
	c := a.commit
	s.fill(0, 0, s.w, s.h, paper)
	subj, body := a.d.r.message(c)
	W := s.w - 6
	var ls []inkLine
	add := func(t string, st Style) { ls = append(ls, inkLine{t, st, nil}) }
	for _, l := range wrap(subj, W) {
		add(l, Style{fg: ink, bold: true})
	}
	add(fmt.Sprintf("%s · %s · %s", a.d.r.commits[c].sha.Short(), a.d.who(c), a.d.r.commits[c].Date().Format("Monday 2 January 2006, 15:04 -0700")), Style{fg: inkRed})
	if a.stillFor != [2]int{int(c), a.d.doneFiles} {
		a.stillFor, a.stillN = [2]int{int(c), a.d.doneFiles}, 0
		for i := range a.d.files {
			for _, r := range a.d.files[i].runs {
				if r.c == c {
					a.stillN += int64(r.n)
				}
			}
		}
	}
	still := a.stillN
	m := count(still, "line") + " of it still stand today"
	if still == 1 {
		m = "1 line of it still stands today"
	}
	if still == 0 {
		m = "None of its lines still stand today"
	}
	if !a.d.complete {
		m += ", so far as the survey has got"
	}
	add(m+".", Style{fg: hexc(0x4d5a2c), ital: true})
	add("", Style{})
	if body != "" {
		for _, l := range strings.Split(body, "\n") {
			l = detab(l)
			if width(l) <= W {
				add(l, Style{fg: ink})
				continue
			}
			for _, p := range wrap(l, W) {
				add(p, Style{fg: ink})
			}
		}
		add("", Style{})
	}
	if a.cstat == nil {
		add("Counting what it changed…", Style{fg: inkDim})
	}
	for _, l := range a.cstat {
		add(clean(l), Style{fg: inkDim})
	}
	H := s.h - 3
	a.ctop = max(0, min(a.ctop, len(ls)-H))
	for i := 0; i < H && a.ctop+i < len(ls); i++ {
		s.text(3, 1+i, ls[a.ctop+i].s, ls[a.ctop+i].st, s.w-2)
	}
	if len(ls) > H {
		m := fmt.Sprintf("%d%%", 100*(a.ctop+H)/len(ls))
		s.text(s.w-6, s.h-1, m, Style{fg: inkDim}, 0)
	}
	x := s.text(3, s.h-1, "↑↓", Style{fg: inkRed, bold: true}, 0)
	x = s.text(x+1, s.h-1, "scroll", Style{fg: inkDim}, 0)
	x = s.text(x+3, s.h-1, "esc", Style{fg: inkRed, bold: true}, 0)
	s.text(x+1, s.h-1, "back", Style{fg: inkDim}, 0)
}

// ---- keys ---------------------------------------------------------------

func (a *App) brush(i int) {
	f := a.finds[i]
	a.cur, a.curAt = f, a.now
	if a.found[f.Key] {
		a.curAt = a.now.Add(-time.Second)
	}
	a.view = vFind
	if !a.found[f.Key] {
		a.found[f.Key] = true
		if !a.still {
			var ks []string
			for k := range a.found {
				ks = append(ks, k)
			}
			sort.Strings(ks)
			b, _ := json.Marshal(ks)
			os.WriteFile(filepath.Join(a.d.r.scratch, "found.json"), b, 0o644)
		}
	}
}

func (a *App) openFile(f, line int32) {
	a.fback = a.view
	a.view, a.file, a.fline = vFile, f, int(max(1, line))
	a.ftop = a.fline - (a.scr.h-5)/2
	if a.d.files[f].runs == nil && a.w.s != nil {
		a.w.s.hurry(f)
	}
}

// visit moves to a find, leaving the folder in view if it is not in there.
func (a *App) visit(i int) {
	for _, p := range a.place {
		if p.f == i && p.hidden {
			a.stack = nil
			a.enter("", nil)
			break
		}
	}
	for _, p := range a.place {
		if p.f == i {
			a.cx, a.cy = p.x, p.y
		}
	}
	a.clampCursor()
}

func (a *App) nextFind(dir int) int {
	type o struct{ f, x int }
	var os []o
	for _, p := range a.place {
		if !p.hidden {
			os = append(os, o{p.f, p.x*1000 + p.y})
		}
	}
	if len(os) == 0 {
		return -1
	}
	sort.Slice(os, func(i, j int) bool { return os[i].x < os[j].x })
	at := a.cx*1000 + a.cy
	if dir > 0 {
		for _, p := range os {
			if p.x > at {
				return p.f
			}
		}
		return os[0].f
	}
	for i := len(os) - 1; i >= 0; i-- {
		if os[i].x < at {
			return os[i].f
		}
	}
	return os[len(os)-1].f
}

func (a *App) zoomIn() {
	for _, sp := range a.site.spans {
		lo, hi := a.site.bounds(a.cx)
		mid := (lo + hi) / 2
		if mid < sp.start || mid >= sp.end {
			continue
		}
		if !sp.dir {
			if f, l, ok := a.under(); ok {
				a.openFile(f, l)
			}
			return
		}
		f, l, ok := a.under()
		a.stack = append(a.stack, a.site.prefix)
		a.enter(sp.prefix, nil)
		if ok {
			a.goTo(f, l)
		}
		a.clampCursor()
		return
	}
}

func (a *App) zoomOut() bool {
	if len(a.stack) == 0 {
		return false
	}
	f, l, ok := a.under()
	p := a.stack[len(a.stack)-1]
	a.stack = a.stack[:len(a.stack)-1]
	a.enter(p, nil)
	if ok {
		a.goTo(f, l)
	}
	a.clampCursor()
	return true
}

func (a *App) copy(s string) {
	if osIsMac() {
		c := exec.Command("pbcopy")
		c.Stdin = strings.NewReader(s)
		if c.Run() == nil {
			a.say("Copied: paste it in a shell inside the repository")
			return
		}
	}
	if a.term != nil {
		a.term.tty.WriteString("\x1b]52;c;" + base64.StdEncoding.EncodeToString([]byte(s)) + "\x07")
		a.say("Sent to the clipboard, if your terminal allows it")
	}
}

func (a *App) press(k Key) {
	a.dirty = true
	if k.name == "quit" {
		a.quit = true
		return
	}
	if a.site == nil {
		if k.name == "q" || k.name == "esc" {
			a.quit = true
		}
		return
	}
	if !a.replay.IsZero() {
		a.replay = time.Time{}
		if k.name == "esc" || k.name == "r" {
			return
		}
	}
	switch a.view {
	case vHelp:
		a.view = a.helpBack
	case vDig:
		a.pressDig(k)
	case vFind:
		switch k.name {
		case "enter", "space":
			if a.cur.File >= 0 {
				l := a.cur.Line
				if l == 0 {
					for _, r := range a.d.files[a.cur.File].runs {
						if r.c == a.cur.Commit || a.cur.Kind == "The absent maker" && a.d.r.commits[r.c].author == a.d.r.commits[a.cur.Commit].author {
							l = r.line
							break
						}
					}
				}
				a.openFile(a.cur.File, l)
			} else {
				a.openCommit(a.cur.Commit)
			}
		case "g":
			a.openCommit(a.cur.Commit)
		case "y":
			a.copy(a.cur.Proof)
		case "tab", "backtab":
			a.view = vDig
			a.pressDig(k)
		case "c":
			a.view = vDig
			a.pressDig(k)
		case "esc", "q", "back", "click":
			a.view = vDig
		}
	case vList:
		switch k.name {
		case "up", "k", "wheelup":
			a.list--
		case "down", "j", "wheeldown":
			a.list++
		case "pgup":
			a.list -= 8
		case "pgdn":
			a.list += 8
		case "home":
			a.list = 0
		case "end":
			a.list = len(a.finds) - 1
		case "click":
			if i := a.top + (k.y-3)/2; k.y >= 3 && i < len(a.finds) {
				if i == a.list {
					a.view = vDig
					a.visit(i)
					a.brush(i)
				}
				a.list = i
			}
		case "enter", "space":
			if a.list < len(a.finds) {
				a.view = vDig
				a.visit(a.list)
				a.brush(a.list)
			}
		case "esc", "q", "c", "back":
			a.view = vDig
		}
		a.list = max(0, min(a.list, len(a.finds)-1))
	case vFile:
		f := &a.d.files[a.file]
		n := f.lines
		H := a.scr.h - 5
		layer := func(l int) int32 {
			if i := runAt(f.runs, int32(l)); i >= 0 {
				return f.runs[i].c
			}
			return -1
		}
		switch k.name {
		case "up", "k":
			a.fline--
		case "down", "j":
			a.fline++
		case "wheelup":
			a.fline -= 3
		case "wheeldown":
			a.fline += 3
		case "pgup", "big-up", "K":
			a.fline -= H - 2
		case "pgdn", "big-down", "J", "space":
			a.fline += H - 2
		case "home":
			a.fline = 1
		case "end", "G":
			a.fline = n
		case "n":
			for c := layer(a.fline); a.fline < n; {
				if a.fline++; layer(a.fline) != c {
					break
				}
			}
		case "N":
			for c := layer(a.fline); a.fline > 1; {
				if a.fline--; layer(a.fline) != c {
					break
				}
			}
		case "o":
			var bt int64 = math.MaxInt64
			for _, r := range f.runs {
				if t := a.d.r.commits[r.c].t; t < bt {
					bt, a.fline = t, int(r.line)
				}
			}
		case "p":
			a.lens = !a.lens
		case "click":
			if k.y >= 2 && k.y < 2+H {
				a.fline = a.ftop + k.y - 2
			}
		case "enter", "g":
			if c := layer(a.fline); c >= 0 {
				a.openCommit(c)
			}
		case "esc", "q", "back", "-":
			a.view = a.fback
			a.curAt = a.now.Add(-time.Minute)
			if a.view == vDig {
				a.goTo(a.file, int32(max(1, min(n, a.fline))))
			}
		}
		a.fline = max(1, min(n, a.fline))
	case vCommit:
		switch k.name {
		case "up", "k", "wheelup":
			a.ctop--
		case "down", "j", "wheeldown", "enter":
			a.ctop++
		case "pgup":
			a.ctop -= a.scr.h - 5
		case "pgdn", "space":
			a.ctop += a.scr.h - 5
		case "home":
			a.ctop = 0
		case "end":
			a.ctop = 1 << 30
		case "esc", "q", "back":
			a.view = a.cback
			a.curAt = a.now.Add(-time.Minute)
		}
	}
}

func (a *App) pressDig(k Key) {
	switch k.name {
	case "left", "h":
		a.cx--
	case "right", "l":
		a.cx++
	case "up", "k", "wheelup":
		a.cy--
	case "down", "j", "wheeldown":
		a.cy++
	case "big-left", "H":
		a.cx -= 10
	case "big-right", "L":
		a.cx += 10
	case "big-up", "K", "pgup":
		a.cy -= 6
	case "big-down", "J", "pgdn":
		a.cy += 6
	case "home":
		a.cy = 0
	case "end":
		a.cy = a.G - 1
	case "tab", "backtab":
		if i := a.nextFind(map[bool]int{true: 1, false: -1}[k.name == "tab"]); i >= 0 {
			a.visit(i)
		} else {
			a.say("No finds here yet")
		}
	case "enter", "space":
		if i := a.findAt(a.cx, a.cy); i >= 0 {
			a.brush(a.place[i].f)
		} else if f, l, ok := a.under(); ok {
			a.openFile(f, l)
		}
	case "click":
		y := k.y - a.sky - 1
		if y >= 0 && y < a.G {
			if i := a.findAt(k.x, y); i >= 0 {
				a.cx, a.cy = k.x, y
				a.brush(a.place[i].f)
			} else if k.x == a.cx && y == a.cy {
				a.pressDig(Key{name: "enter"})
			} else {
				a.cx, a.cy = k.x, y
			}
		}
	case "z", "+", "=":
		a.zoomIn()
	case "esc", "-", "back":
		if !a.zoomOut() && k.name == "esc" {
			a.say("Press q to leave the site")
		}
	case "c":
		if len(a.finds) == 0 {
			a.say("Nothing has been found yet")
		} else {
			a.view = vList
		}
	case "p":
		a.lens = !a.lens
	case "r":
		a.startReplay(6 * time.Second)
	case "?":
		a.helpBack, a.view = vDig, vHelp
	case "q":
		a.quit = true
	}
	a.clampCursor()
}

// ---- running ------------------------------------------------------------

func wantTruecolor(o options) bool {
	if o.c256 {
		return false
	}
	switch os.Getenv("TERM_PROGRAM") {
	case "iTerm.app", "ghostty", "WezTerm", "vscode", "WarpTerminal", "Hyper":
		return true
	}
	ct := os.Getenv("COLORTERM")
	t := os.Getenv("TERM")
	return ct == "truecolor" || ct == "24bit" || strings.Contains(t, "kitty") || strings.Contains(t, "direct")
}

func play(r *Repo, o options) error {
	t, err := openTerm()
	if err != nil {
		return fmt.Errorf("this needs a terminal (use --report for plain text)")
	}
	closed := false
	done := func() {
		if !closed {
			closed = true
			t.close()
		}
	}
	defer done()
	defer func() {
		if p := recover(); p != nil {
			done()
			panic(p)
		}
	}()
	o.limit = 0
	w := startWork(r, o)
	W, H := t.size()
	a := newApp(o, w, W, H, wantTruecolor(o))
	a.term = t
	keys := make(chan Key, 64)
	go t.keys(keys)
	sig := make(chan os.Signal, 4)
	signal.Notify(sig, syscall.SIGWINCH, syscall.SIGTERM, syscall.SIGHUP, os.Interrupt)
	tick := time.NewTicker(50 * time.Millisecond)
	defer tick.Stop()
	lastDraw := time.Time{}
	for !a.quit {
		select {
		case f := <-w.events:
			f()
			for n := len(w.events); n > 0; n-- {
				(<-w.events)()
			}
			if w.err != nil {
				return w.err
			}
		case k := <-keys:
			a.now = time.Now()
			a.press(k)
			for n := len(keys); n > 0 && !a.quit; n-- {
				a.press(<-keys)
			}
		case s := <-sig:
			if s != syscall.SIGWINCH {
				a.quit = true
				break
			}
			W, H := t.size()
			a.resize(W, H)
		case <-tick.C:
		}
		a.now = time.Now()
		busy := !a.replay.IsZero() || a.view == vLoad || a.view == vFind && a.now.Sub(a.curAt) < 900*time.Millisecond
		gap := 125 * time.Millisecond // a slow twinkle
		if busy || a.dirty {
			gap = 33 * time.Millisecond
		}
		if a.view == vFile || a.view == vCommit || a.view == vList {
			if !a.dirty && a.now.After(a.noteTill.Add(200*time.Millisecond)) {
				continue
			}
		}
		if a.now.Sub(lastDraw) >= gap {
			a.dirty = false
			a.draw()
			a.scr.flush(t.tty)
			lastDraw = a.now
		}
	}
	done()
	if w.ready && !w.saved && w.d.doneFiles > w.d.fromCache {
		w.save() // carry on from here next time
	}
	return nil
}

func snapshot(r *Repo, o options) error {
	w := startWork(r, o)
	var W, H int
	if n, _ := fmt.Sscanf(o.snapshot, "%dx%d", &W, &H); n != 2 {
		return fmt.Errorf("--snapshot wants a size such as 140x44")
	}
	a := newApp(o, w, W, H, !o.c256)
	a.still = true
	if err := w.finish(); err != nil {
		return err
	}
	a.relayout()
	a.cx, a.cy = W/2, a.G/3
	for _, k := range strings.Fields(o.keys) {
		n := 1
		if b, c, ok := strings.Cut(k, "*"); ok {
			k = b
			n, _ = strconv.Atoi(c)
		}
		for ; n > 0; n-- {
			a.draw()
			a.press(Key{name: k})
		}
	}
	for a.view == vCommit && a.cstat == nil {
		(<-w.events)()
	}
	a.draw()
	a.scr.dump(os.Stdout)
	return nil
}
