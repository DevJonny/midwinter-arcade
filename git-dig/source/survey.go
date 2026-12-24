package main

// The dig itself: surveying who laid down each line, and arranging what
// survives into a cross-section of the ground.

import (
	"bytes"
	"encoding/gob"
	"hash/fnv"
	"os"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// ---- what happened on the main line -------------------------------------

type History struct {
	cs      []meta // the main line, newest first
	returns []Return
	purges  []Purge
	commits int
}

// Return is a file that was deleted, stayed gone, and exists again today.
type Return struct {
	path            string
	buried, revived int32
	same            bool // came back byte for byte
	others          int  // files that made the same journey
}

// Purge is a commit that removed many files.
type Purge struct {
	c     int32
	files int
	paths []string
}

type change struct {
	status   byte
	old, new Sha
	path     string
}

type pathState struct {
	last            int32
	birth           int32
	touches, recent int
	upC             int32 // the add we met most recently, walking backwards
	upSha           Sha
	bestGap         int64
	buried, revived int32
	same            bool
}

// readHistory walks the main line (first parents) newest to oldest, looking
// only at which files changed, which is quick even on a very long history.
func (r *Repo) readHistory(progress func(int)) (map[string]*pathState, *History, error) {
	paths := map[string]*pathState{}
	h := &History{}
	cur := int32(-1)
	var headT int64
	names := map[string]string{}
	var ch []change

	flush := func() {
		if cur < 0 {
			return
		}
		t := h.cs[cur].Ct
		h.commits++
		var addSha map[Sha]bool
		var addBase, delBase map[string]bool
		var delSha map[Sha]bool
		dels := 0
		for i := range ch {
			switch ch[i].status {
			case 'A':
				if addSha == nil {
					addSha, addBase = map[Sha]bool{}, map[string]bool{}
				}
				addSha[ch[i].new] = true
				addBase[filepath.Base(ch[i].path)] = true
			case 'D':
				if delSha == nil {
					delSha, delBase = map[Sha]bool{}, map[string]bool{}
				}
				delSha[ch[i].old] = true
				delBase[filepath.Base(ch[i].path)] = true
				dels++
			}
		}
		gone := 0
		var gonePaths []string
		for i := range ch {
			x := &ch[i]
			p := paths[x.path]
			if p == nil {
				p = &pathState{last: cur, upC: -1, buried: -1, revived: -1}
				paths[x.path] = p
			}
			p.touches++
			if headT-t < 365*86400 {
				p.recent++
			}
			p.birth = cur
			switch x.status {
			case 'A':
				p.upC = -1
				if !delSha[x.new] && !delBase[filepath.Base(x.path)] { // not simply moved here
					p.upC, p.upSha = cur, x.new
				}
			case 'D':
				moved := addSha[x.old] || addBase[filepath.Base(x.path)]
				if !moved {
					gone++
					gonePaths = append(gonePaths, x.path)
					if p.upC >= 0 {
						if gap := h.cs[p.upC].Ct - t; gap > p.bestGap {
							p.bestGap, p.buried, p.revived, p.same = gap, cur, p.upC, p.upSha == x.old
						}
					}
				}
				p.upC = -1
			}
		}
		if gone >= 4 {
			h.purges = append(h.purges, Purge{cur, gone, gonePaths})
			if len(h.purges) > 60 {
				sort.Slice(h.purges, func(i, j int) bool { return h.purges[i].files > h.purges[j].files })
				h.purges = h.purges[:30]
			}
		}
		ch = ch[:0]
		if h.commits%500 == 0 {
			progress(h.commits)
		}
	}
	err := r.stream('\n', func(b []byte) {
		if len(b) == 0 {
			return
		}
		if b[0] == 1 {
			flush()
			cur = -1
			if m, ok := parseMeta(b[1:]); ok {
				if n, ok := names[m.Author]; ok {
					m.Author = n
				} else {
					names[m.Author] = m.Author
				}
				if len(h.cs) == 0 {
					headT = m.Ct
				}
				cur = int32(len(h.cs))
				h.cs = append(h.cs, m)
			}
			return
		}
		if b[0] != ':' {
			return
		}
		meta, p, ok := bytes.Cut(b, []byte{'\t'})
		if !ok {
			return
		}
		f := bytes.Fields(meta)
		if len(f) != 5 || string(f[0]) == ":160000" || string(f[1]) == "160000" {
			return
		}
		path := string(p)
		if path != "" && path[0] == '"' {
			if u, err := strconv.Unquote(path); err == nil {
				path = u
			}
		}
		ch = append(ch, change{f[4][0], parseSha(f[2]), parseSha(f[3]), path})
	}, "log", "--first-parent", "-m", "--root", "--raw", "--no-renames", "--no-abbrev", "--no-color", "--date=raw", "--format=%x01"+metaFormat, r.head, "--")
	flush()
	progress(h.commits)
	sort.Slice(h.purges, func(i, j int) bool { return h.purges[i].files > h.purges[j].files })
	return paths, h, err
}

// ---- the dig ------------------------------------------------------------

type Dig struct {
	r     *Repo
	files []File
	byPat map[string]int
	hist  *History

	unit    unit
	lo, hi  int64
	rank    map[int]int16
	stale   bool    // the layers need choosing again
	layerOf []int16 // commit -> layer, 0 is the oldest
	layers  []string

	total      int64 // lines standing
	surveyed   int64 // of which we know the origin
	doneFiles  int
	essayAt    map[Sha]int32
	complete   bool
	started    time.Time
	took       time.Duration
	fromCache  int
	settled    bool // files are in order of their real age
	histLoaded bool
}

// chooseLayers picks a unit of time that gives the ground a readable number
// of strata: years for old projects, days for something begun last week.
func (d *Dig) chooseLayers() {
	cs := d.r.commits
	lo, hi := d.lo, d.hi
	d.stale = false
	days := float64(hi-lo) / 86400
	of := unitOf(days)
	d.unit = of
	keys := make([]int, len(cs))
	labels := map[int]string{}
	for i := range cs {
		t := cs[i].Date()
		k := of.key(t)
		keys[i] = k
		if _, ok := labels[k]; !ok {
			labels[k] = of.label(t)
		}
	}
	if of.name == "year" && !d.r.logged { // the rest are surely on their way
		a, b := time.Unix(lo, 0).UTC().Year(), time.Unix(hi, 0).UTC().Year()
		for y := a; y <= b; y++ {
			labels[y] = strconv.Itoa(y)
		}
	}
	order := make([]int, 0, len(labels))
	for k := range labels {
		order = append(order, k)
	}
	sort.Ints(order)
	rank := map[int]int16{}
	d.rank = rank
	d.layers = d.layers[:0]
	for i, k := range order {
		rank[k] = int16(i)
		d.layers = append(d.layers, labels[k])
	}
	d.layerOf = make([]int16, len(cs))
	for i, k := range keys {
		d.layerOf[i] = rank[k]
	}
}

type unit struct {
	name  string
	key   func(time.Time) int
	label func(time.Time) string
}

func midnight(t time.Time) time.Time {
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, time.UTC)
}

func unitOf(days float64) unit {
	monday := func(t time.Time) time.Time {
		return midnight(t).AddDate(0, 0, -((int(t.Weekday()) + 6) % 7))
	}
	switch {
	case days > 3.2*365:
		return unit{"year", time.Time.Year, func(t time.Time) string { return t.Format("2006") }}
	case days > 500:
		q := func(t time.Time) int { return (int(t.Month()) - 1) / 3 }
		return unit{"quarter", func(t time.Time) int { return t.Year()*4 + q(t) },
			func(t time.Time) string { return "Q" + strconv.Itoa(q(t)+1) + " " + t.Format("2006") }}
	case days > 75:
		return unit{"month", func(t time.Time) int { return t.Year()*12 + int(t.Month()) },
			func(t time.Time) string { return t.Format("Jan 2006") }}
	case days > 21:
		return unit{"week", func(t time.Time) int { return int(monday(t).Unix() / 86400) },
			func(t time.Time) string { return "w/c " + monday(t).Format("2 Jan") }}
	}
	return unit{"day", func(t time.Time) int { return int(midnight(t).Unix() / 86400) },
		func(t time.Time) string { return t.Format("2 Jan") }}
}

// register gives a commit its place in the list. Only the event loop calls it.
func (d *Dig) register(m meta) int32 {
	r := d.r
	if i, ok := r.idx[m.Sha]; ok {
		return i
	}
	a, ok := r.names[m.Author]
	if !ok {
		a = int32(len(r.authors))
		r.names[m.Author] = a
		r.authors = append(r.authors, clean(m.Author))
		r.aLast = append(r.aLast, 0)
		r.aCount = append(r.aCount, 0)
	}
	i := int32(len(r.commits))
	r.idx[m.Sha] = i
	c := Commit{sha: m.Sha, t: m.T, ct: m.Ct, tz: m.Tz, author: a}
	r.commits = append(r.commits, c)
	if i == 0 || m.T < d.lo {
		d.lo, d.stale = m.T, true
	}
	if i == 0 || m.T > d.hi {
		d.hi, d.stale = m.T, true
	}
	var l int16
	if !d.stale {
		if l, ok = d.rank[d.unit.key(c.Date())]; !ok {
			d.stale = true
		}
	}
	d.layerOf = append(d.layerOf, l)
	return i
}

// logBatch counts commits as the log is read.
func (d *Dig) logBatch(ms []meta) {
	r := d.r
	for i := range ms {
		m := &ms[i]
		c := d.register(*m)
		a := r.commits[c].author
		r.aCount[a]++
		r.aLast[a] = max(r.aLast[a], m.T)
		if m.root {
			r.roots = append(r.roots, c)
		}
		if m.revert > r.feudN {
			r.feudN, r.feud = m.revert, c
		}
	}
	r.nlog += len(ms)
}

func (d *Dig) applyHistory(paths map[string]*pathState, h *History) {
	d.hist = h
	d.histLoaded = true
	at := make([]int32, len(h.cs))
	for i := range h.cs {
		at[i] = d.register(h.cs[i])
	}
	h.cs = nil
	for i := range h.purges {
		h.purges[i].c = at[h.purges[i].c]
	}
	for i := range d.files {
		f := &d.files[i]
		if p := paths[f.path]; p != nil {
			f.birth = d.r.commits[at[p.birth]].t
			f.last, f.touches, f.recent = at[p.last], p.touches, p.recent
			if p.buried >= 0 {
				h.returns = append(h.returns, Return{path: f.path, buried: at[p.buried], revived: at[p.revived], same: p.same})
			}
		}
	}
	// Files that left and came back together tell one story, not many.
	type pair struct{ a, b int32 }
	best := map[pair]int{}
	var out []Return
	for _, x := range h.returns {
		k := pair{x.buried, x.revived}
		if i, ok := best[k]; ok {
			o := &out[i]
			o.others++
			if isCode(x.path) && !isCode(o.path) {
				o.path, o.same = x.path, x.same
			}
			continue
		}
		best[k] = len(out)
		out = append(out, x)
	}
	gap := func(x Return) int64 {
		g := d.r.commits[x.revived].ct - d.r.commits[x.buried].ct
		if !isCode(x.path) || isVendor(x.path) {
			g /= 4 // still a story, but a lesser one
		}
		return g
	}
	sort.SliceStable(out, func(i, j int) bool {
		return gap(out[i]) > gap(out[j])
	})
	h.returns = out
}

// ---- surveying ----------------------------------------------------------

type surveyor struct {
	d       *Dig
	mu      sync.Mutex
	order   []int32
	next    int
	taken   []bool
	scouts  []int32 // files likely to hold finds, taken every other turn
	turn    int
	urgent  []int32 // somebody is looking at these right now
	focus   []int32 // files to do first, e.g. the folder being looked at
	paused  atomic.Bool
	results chan surveyed
	left    atomic.Int64
}

type surveyed struct {
	file int32
	runs []rawRun
	ms   []meta
	err  error
}

func newSurveyor(d *Dig) *surveyor {
	s := &surveyor{d: d, taken: make([]bool, len(d.files)), results: make(chan surveyed, 256)}
	for i := range d.files {
		if d.files[i].runs != nil {
			s.taken[i] = true
		} else {
			s.order = append(s.order, int32(i))
		}
	}
	// A fair random sample, so an unfinished survey still gives fair shares.
	h := make([]uint32, len(d.files))
	for i := range d.files {
		f := fnv.New32a()
		f.Write([]byte(d.files[i].path))
		h[i] = f.Sum32()
	}
	sort.Slice(s.order, func(i, j int) bool { return h[s.order[i]] < h[s.order[j]] })
	s.left.Store(int64(len(s.order)))
	return s
}

func (s *surveyor) setFocus(files []int32) {
	s.mu.Lock()
	s.focus = append([]int32(nil), files...)
	s.mu.Unlock()
}

func (s *surveyor) stop() {
	s.mu.Lock()
	s.next, s.focus, s.scouts = len(s.order), nil, nil
	s.mu.Unlock()
}

func (s *surveyor) hurry(f int32) {
	s.mu.Lock()
	s.urgent = append(s.urgent, f)
	s.mu.Unlock()
}

func (s *surveyor) take() (int32, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	from := func(q *[]int32) (int32, bool) {
		for len(*q) > 0 {
			f := (*q)[0]
			*q = (*q)[1:]
			if !s.taken[f] {
				s.taken[f] = true
				return f, true
			}
		}
		return 0, false
	}
	if f, ok := from(&s.urgent); ok {
		return f, true
	}
	if s.turn++; s.turn%3 == 0 {
		if f, ok := from(&s.scouts); ok {
			return f, true
		}
	}
	for _, q := range []*[]int32{&s.focus, &s.scouts} {
		if f, ok := from(q); ok {
			return f, true
		}
	}
	for s.next < len(s.order) {
		f := s.order[s.next]
		s.next++
		if !s.taken[f] {
			s.taken[f] = true
			return f, true
		}
	}
	return 0, false
}

// gaps picks one file for every column of ground that is still blank, in
// scattered order, so a huge site takes shape everywhere at once.
func (d *Dig) gaps(s *Site) []int32 {
	var out []int32
	for k := range s.cols {
		c := (k*89 + 17) % len(s.cols)
		if len(s.cols)%89 == 0 {
			c = k
		}
		if len(s.cols[c].segs) > 0 {
			continue
		}
		lo, hi := s.bounds(c)
		mid := (lo + hi) / 2
		i := sort.Search(len(s.starts), func(i int) bool { return s.starts[i] > mid }) - 1
		// A file of middling size nearby tells more, sooner, than a giant.
		best, bs := i, 1<<30
		for j := max(0, i-12); j < min(len(s.files), i+13); j++ {
			if s.starts[j] < lo || s.starts[j] >= hi {
				continue
			}
			n := d.files[s.files[j]].lines - 400
			if n = max(n, -n); n < bs {
				best, bs = j, n
			}
		}
		if best >= 0 {
			out = append(out, s.files[best])
		}
	}
	return out
}

func (s *surveyor) run(jobs int) {
	if jobs <= 0 {
		jobs = max(2, runtime.NumCPU()-1)
	}
	var wg sync.WaitGroup
	for range jobs {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for s.d.r.ctx.Err() == nil {
				if s.paused.Load() {
					time.Sleep(100 * time.Millisecond)
					continue
				}
				f, ok := s.take()
				if !ok {
					return
				}
				runs, ms, err := s.d.r.blame(s.d.files[f].path)
				if s.d.r.ctx.Err() != nil {
					return
				}
				s.results <- surveyed{f, runs, ms, err}
			}
		}()
	}
	wg.Wait()
	close(s.results)
}

func (d *Dig) accept(x surveyed) {
	f := &d.files[x.file]
	d.doneFiles++
	if x.err != nil {
		f.failed = true
		return
	}
	for _, m := range x.ms {
		d.register(m)
	}
	runs := make([]Run, len(x.runs))
	for i, g := range x.runs {
		c, ok := d.r.idx[g.sha]
		if !ok {
			f.failed = true
			return
		}
		runs[i] = Run{g.line, g.n, c}
	}
	f.runs = runs
	d.surveyed += int64(f.lines)
}

func (d *Dig) share() float64 {
	if d.total == 0 {
		return 1
	}
	return float64(d.surveyed) / float64(d.total)
}

// ---- remembering the survey between visits ------------------------------

type savedSurvey struct {
	Version int
	Head    string
	Commits []meta
	Files   map[string][]int32 // line, count, sha index, ...
}

func (d *Dig) savePath() string {
	n := "survey.gob"
	if d.r.ignoreW {
		n = "survey-w.gob"
	}
	return filepath.Join(d.r.scratch, n)
}

func (d *Dig) save() {
	s := savedSurvey{Version: 2, Head: d.r.head, Files: map[string][]int32{}}
	idx := map[int32]int32{}
	for i := range d.files {
		f := &d.files[i]
		if f.runs == nil {
			continue
		}
		v := make([]int32, 0, len(f.runs)*3)
		for _, r := range f.runs {
			k, ok := idx[r.c]
			if !ok {
				k = int32(len(s.Commits))
				idx[r.c] = k
				c := &d.r.commits[r.c]
				s.Commits = append(s.Commits, meta{Sha: c.sha, T: c.t, Ct: c.ct, Tz: c.tz, Author: d.r.authors[c.author]})
			}
			v = append(v, r.line, r.n, k)
		}
		s.Files[f.path] = v
	}
	tmp, err := os.CreateTemp(d.r.scratch, "survey-*")
	if err != nil {
		return
	}
	err = gob.NewEncoder(tmp).Encode(&s)
	tmp.Close()
	if err == nil {
		err = os.Rename(tmp.Name(), d.savePath())
	}
	if err != nil {
		os.Remove(tmp.Name())
	}
}

// readSaved brings back an earlier survey, and says which files have been
// touched by any commit since.
func (r *Repo) readSaved(path string) (*savedSurvey, map[string]bool) {
	fh, err := os.Open(path)
	if err != nil {
		return nil, nil
	}
	defer fh.Close()
	var s savedSurvey
	if gob.NewDecoder(fh).Decode(&s) != nil || s.Version != 2 {
		return nil, nil
	}
	stale := map[string]bool{}
	if s.Head != r.head {
		if r.git("merge-base", "--is-ancestor", s.Head, r.head).Run() != nil {
			return nil, nil
		}
		if r.stream(0, func(b []byte) { stale[strings.TrimLeft(string(b), "\n")] = true },
			"log", "-z", "-m", "--name-only", "--no-renames", "--format=", s.Head+".."+r.head, "--") != nil {
			return nil, nil
		}
	}
	return &s, stale
}

func (d *Dig) applySaved(s *savedSurvey, stale map[string]bool) {
	cs := make([]int32, len(s.Commits))
	for i, m := range s.Commits {
		cs[i] = d.register(m)
	}
	for i := range d.files {
		f := &d.files[i]
		v, ok := s.Files[f.path]
		if !ok || stale[f.path] {
			continue
		}
		runs := make([]Run, 0, len(v)/3)
		n := 0
		for k := 0; k+2 < len(v); k += 3 {
			runs = append(runs, Run{v[k], v[k+1], cs[v[k+2]]})
			n += int(v[k+1])
		}
		if n != f.lines {
			continue
		}
		f.runs = runs
		d.surveyed += int64(f.lines)
		d.doneFiles++
		d.fromCache++
	}
}

// scout picks files likely to hold finds, for a repository too big to survey
// in one sitting: the oldest names, the longest left alone, and the promises.
func (d *Dig) scout(todos []todo) []int32 {
	if len(d.files) < 3000 {
		return nil
	}
	var a []int32
	for i := range d.files {
		if f := &d.files[i]; f.birth != 0 && isCode(f.path) && !isVendor(f.path) && f.lines < 4000 {
			a = append(a, int32(i))
		}
	}
	b := append([]int32(nil), a...)
	sort.SliceStable(a, func(i, j int) bool { return d.files[a[i]].birth < d.files[a[j]].birth })
	sort.SliceStable(b, func(i, j int) bool {
		return d.r.commits[d.files[b[i]].last].t < d.r.commits[d.files[b[j]].last].t
	})
	var out []int32
	for i := 0; i < 60; i++ {
		if i < len(a) {
			out = append(out, a[i], b[i])
		}
		if k := i * max(1, len(todos)/60); k < len(todos) {
			out = append(out, todos[k].file)
		}
	}
	return out
}

// ---- the cross-section --------------------------------------------------

// Span is a folder or file as it lies along the surface.
type Span struct {
	name       string
	prefix     string
	dir        bool
	start, end int64
}

type Site struct {
	prefix string
	files  []int32
	starts []int64
	total  int64
	spans  []Span
	cols   []Column
	at     map[int32]int // file -> position in files
}

// Seg is a slice of one run lying in one column.
type Seg struct {
	file, line, n, c int32
}

// Column is one core of ground: surviving lines sorted newest first.
type Column struct {
	segs  []Seg
	cum   []int64
	known int64
	want  int64
	dirty bool
}

func (d *Dig) meanAge(f *File) float64 {
	if f.runs != nil {
		var s float64
		for _, r := range f.runs {
			s += float64(d.r.commits[r.c].t) * float64(r.n)
		}
		return s / float64(f.lines)
	}
	if f.birth != 0 {
		return float64(f.birth)
	}
	return 9e18
}

// layout arranges a folder: oldest ground in the west, newest in the east.
func (d *Dig) layout(prefix string, width int) *Site {
	s := &Site{prefix: prefix, at: map[int32]int{}}
	type grp struct {
		name  string
		dir   bool
		files []int32
		lines int64
		age   float64
	}
	gs := map[string]*grp{}
	ages := map[int32]float64{}
	for i := range d.files {
		f := &d.files[i]
		if !strings.HasPrefix(f.path, prefix) {
			continue
		}
		rest := f.path[len(prefix):]
		name, dir := rest, false
		if k := strings.IndexByte(rest, '/'); k >= 0 {
			name, dir = rest[:k+1], true
		} else if prefix == "" {
			name = "(top level)"
		}
		g := gs[name]
		if g == nil {
			g = &grp{name: name, dir: dir}
			gs[name] = g
		}
		a := d.meanAge(f)
		ages[int32(i)] = a
		g.files = append(g.files, int32(i))
		g.lines += int64(f.lines)
		g.age += a * float64(f.lines)
	}
	list := make([]*grp, 0, len(gs))
	for _, g := range gs {
		g.age /= float64(g.lines)
		list = append(list, g)
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].age != list[j].age {
			return list[i].age < list[j].age
		}
		return list[i].name < list[j].name
	})
	for _, g := range list {
		sort.Slice(g.files, func(i, j int) bool {
			a, b := g.files[i], g.files[j]
			if ages[a] != ages[b] {
				return ages[a] < ages[b]
			}
			return a < b
		})
		sp := Span{name: clean(g.name), prefix: prefix + g.name, dir: g.dir, start: s.total}
		if g.name == "(top level)" && prefix == "" {
			sp.prefix = ""
		}
		for _, f := range g.files {
			s.at[f] = len(s.files)
			s.files = append(s.files, f)
			s.starts = append(s.starts, s.total)
			s.total += int64(d.files[f].lines)
		}
		sp.end = s.total
		s.spans = append(s.spans, sp)
	}
	s.setWidth(width)
	return s
}

func (s *Site) setWidth(w int) {
	s.cols = make([]Column, max(w, 1))
	for i := range s.cols {
		s.cols[i].dirty = true
	}
}

func (s *Site) bounds(c int) (int64, int64) {
	w := int64(len(s.cols))
	lo, hi := int64(c)*s.total/w, int64(c+1)*s.total/w
	if hi <= lo {
		hi = min(lo+1, s.total)
	}
	return lo, hi
}

func (s *Site) colOf(off int64) int {
	if s.total == 0 {
		return 0
	}
	w := int64(len(s.cols))
	c := int(off * w / s.total)
	for c+1 < len(s.cols) {
		if _, hi := s.bounds(c); off < hi {
			break
		}
		c++
	}
	return min(c, len(s.cols)-1)
}

func (s *Site) markDirty(file int32) {
	i, ok := s.at[file]
	if !ok {
		return
	}
	end := s.total
	if i+1 < len(s.starts) {
		end = s.starts[i+1]
	}
	for c := max(0, s.colOf(s.starts[i])-1); c < len(s.cols); c++ {
		lo, _ := s.bounds(c)
		if lo >= end {
			break
		}
		s.cols[c].dirty = true
	}
}

func (d *Dig) buildColumn(s *Site, c int) {
	col := &s.cols[c]
	lo, hi := s.bounds(c)
	col.segs, col.cum, col.known, col.want, col.dirty = nil, nil, 0, hi-lo, false
	i := sort.Search(len(s.starts), func(i int) bool { return s.starts[i] > lo }) - 1
	for ; i >= 0 && i < len(s.files) && s.starts[i] < hi; i++ {
		f := &d.files[s.files[i]]
		if f.runs == nil {
			continue
		}
		a, b := max(lo-s.starts[i], 0), min(hi-s.starts[i], int64(f.lines))
		k := sort.Search(len(f.runs), func(k int) bool { return int64(f.runs[k].line-1+f.runs[k].n) > a })
		for ; k < len(f.runs) && int64(f.runs[k].line-1) < b; k++ {
			r := f.runs[k]
			x, y := max(int64(r.line-1), a), min(int64(r.line-1+r.n), b)
			if y > x {
				col.segs = append(col.segs, Seg{s.files[i], int32(x + 1), int32(y - x), r.c})
			}
		}
	}
	cs := d.r.commits
	sort.Slice(col.segs, func(i, j int) bool {
		a, b := col.segs[i], col.segs[j]
		if la, lb := d.layerOf[a.c], d.layerOf[b.c]; la != lb {
			return la > lb
		}
		if cs[a.c].t != cs[b.c].t {
			return cs[a.c].t > cs[b.c].t
		}
		if a.file != b.file {
			return a.file < b.file
		}
		return a.line < b.line
	})
	col.cum = make([]int64, len(col.segs))
	for i, g := range col.segs {
		col.known += int64(g.n)
		col.cum[i] = col.known
	}
}

// seg finds what lies at a depth, from 0 (surface) to 1 (bedrock).
func (c *Column) seg(q float64) int {
	if len(c.segs) == 0 {
		return -1
	}
	t := int64(q * float64(c.known))
	return min(sort.Search(len(c.cum), func(i int) bool { return c.cum[i] > t }), len(c.segs)-1)
}

// depth is the reverse: how far down a moment in time lies here.
func (d *Dig) depth(c *Column, t int64) float64 {
	if len(c.segs) == 0 {
		return 0.5
	}
	i := sort.Search(len(c.segs), func(i int) bool { return d.r.commits[c.segs[i].c].t <= t })
	if i == 0 {
		return 0
	}
	return float64(c.cum[i-1]) / float64(c.known)
}

// ---- small judgements ---------------------------------------------------

var codeExt = map[string]bool{}

func init() {
	for _, e := range strings.Fields(`c h cc cpp cxx hpp hh hxx m mm cs fs fsx vb java kt kts scala groovy go rs py pyx rb pl pm php
		js jsx ts tsx mjs cjs vue svelte swift dart lua tcl sh bash zsh fish ps1 psm1 s asm ex exs erl hrl hs ml mli clj cljs lisp el
		r jl nim zig d pas f f90 sql proto cshtml razor xaml css scss less glsl hlsl awk vim y l`) {
		codeExt["."+e] = true
	}
}

func isCode(p string) bool { return codeExt[strings.ToLower(filepath.Ext(p))] }

func isVendor(p string) bool {
	q := "/" + strings.ToLower(p)
	for _, v := range []string{"/vendor/", "/node_modules/", "/third_party/", "/thirdparty/", "/third-party/", "/external/", "/deps/", "/dist/"} {
		if strings.Contains(q, v) {
			return true
		}
	}
	return strings.Contains(q, ".min.") || strings.Contains(q, ".designer.") || strings.Contains(q, ".g.cs")
}
