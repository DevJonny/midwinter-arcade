package main

// The finds: true stories the history can tell, each with a command that
// proves it.

import (
	"bytes"
	"fmt"
	"math"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
)

type Find struct {
	Key    string // stable between visits
	Kind   string // museum label
	Glyph  rune
	Title  string
	Story  []string
	Use    string // why a developer might care
	File   int32  // -1 when it belongs to no one file
	Line   int32
	Commit int32
	T      int64 // depth in the ground
	Proof  string
	Hint   string // what the catalogue says before it is dug up
}

type todo struct {
	file, line int32
	text       string
}

var todoRe = regexp.MustCompile(`\b(TODO|FIXME|XXX|HACK)\b(\([^)]*\))?\s*[:!-]?\s*[A-Za-z"'(]\w*`)

func (d *Dig) readTodos() []todo {
	var out []todo
	pre := d.r.head + ":"
	d.r.stream('\n', func(b []byte) {
		f := bytes.SplitN(b, []byte{0}, 3)
		if len(f) != 3 {
			return
		}
		i, ok := d.byPat[strings.TrimPrefix(string(f[0]), pre)]
		if !ok || !isCode(d.files[i].path) || isVendor(d.files[i].path) || len(f[2]) > 300 || !todoRe.Match(f[2]) {
			return
		}
		n, _ := strconv.Atoi(string(f[1]))
		out = append(out, todo{int32(i), int32(n), string(f[2])})
	}, "grep", "-I", "-z", "-n", "-w", "-E", "--no-color", "--full-name", "-e", "TODO|FIXME|XXX|HACK", d.r.head, "--")
	return out
}

func shq(s string) string {
	if s != "" && strings.IndexFunc(s, func(c rune) bool {
		return !(unicode.IsLetter(c) || unicode.IsDigit(c) || strings.ContainsRune("_-./+@%:,", c))
	}) < 0 {
		return s
	}
	return "'" + strings.ReplaceAll(clean(s), "'", `'\''`) + "'"
}

func comma(n int64) string {
	s := strconv.FormatInt(n, 10)
	for i := len(s) - 3; i > 0 && s[i-1] != '-'; i -= 3 {
		s = s[:i] + "," + s[i:]
	}
	return s
}

func count(n int64, one string) string {
	if n == 1 {
		return "1 " + one
	}
	if one == "person" {
		return comma(n) + " people"
	}
	if strings.HasSuffix(one, "y") && !strings.HasSuffix(one, "ay") {
		return comma(n) + " " + one[:len(one)-1] + "ies"
	}
	return comma(n) + " " + one + "s"
}

// span says how long a stretch of seconds is in words.
func span(s int64) string {
	d := s / 86400
	switch {
	case d < 1:
		return "less than a day"
	case d < 60:
		return count(d, "day")
	case d < 700:
		return count(int64(math.Round(float64(d)/30.44)), "month")
	}
	y := float64(d) / 365.25
	if y < 10 && math.Abs(y-math.Round(y)) > 0.15 {
		return fmt.Sprintf("%.1f years", y)
	}
	return count(int64(math.Round(y)), "year")
}

const day = "2 January 2006"

func (d *Dig) when(c int32) string { return d.r.commits[c].Date().Format(day) }
func (d *Dig) who(c int32) string  { return d.r.authors[d.r.commits[c].author] }

// letters counts what makes a line more than punctuation.
func letters(s string) int {
	n := 0
	for _, c := range s {
		if unicode.IsLetter(c) || unicode.IsDigit(c) {
			n++
		}
	}
	return n
}

func looksComment(s string) bool {
	s = strings.TrimSpace(s)
	for _, p := range []string{"//", "/*", "*", "#", "--", ";", "'", "\"\"\"", "<!--", "%"} {
		if strings.HasPrefix(s, p) && !strings.HasPrefix(s, "#include") && !strings.HasPrefix(s, "#define") {
			return true
		}
	}
	return false
}

// charm scores how much a line of code is worth showing to somebody.
func charm(s string) int {
	t := strings.TrimSpace(s)
	n := letters(t)
	if n < 6 {
		return 0
	}
	v := min(n, 40)
	if looksComment(t) {
		v = v/3 + 1
	}
	for _, p := range []string{"#include", "using ", "import ", "from ", "package ", "namespace ", "#define _", "#ifndef", "require"} {
		if strings.HasPrefix(t, p) {
			v = v/3 + 1
		}
	}
	if strings.ContainsAny(t, "({") {
		v += 12
	}
	if len(t) > 90 {
		v -= 15
	}
	return max(v, 1)
}

func (d *Dig) headT() int64 { return d.r.commits[0].t }

// unearth works out every find we can support with what is surveyed so far.
// It runs on a copy of the file list, away from the screen.
func (d *Dig) unearth(todos []todo) []Find {
	var fs []Find
	add := func(f *Find) {
		if f != nil {
			fs = append(fs, *f)
		}
	}
	r := d.r
	head := r.rev
	byCommit := map[int32]int64{}
	byAuthor := map[int32]int64{}
	for i := range d.files {
		for _, x := range d.files[i].runs {
			byCommit[x.c] += int64(x.n)
			byAuthor[r.commits[x.c].author] += int64(x.n)
		}
	}
	soFar := ""
	if !d.complete {
		soFar = fmt.Sprintf(" (So far: %s of the ground is surveyed.)", percent(d.share()))
	}

	if d.surveyed > 0 {
		fs = append(fs, d.findOldest(byCommit, soFar)...)
		add(d.findSurvivor(soFar))
		fs = append(fs, d.findTodos(todos, soFar)...)
		add(d.findDeposit(byCommit, soFar))
		if r.logged {
			add(d.findGhost(byAuthor, soFar))
		}
		add(d.findPalimpsest(soFar))
	}
	if r.logged {
		add(d.findRoot(byCommit, soFar))
		add(d.findSilence())
	}
	add(d.findEssay())
	if r.logged && r.feudN >= 2 {
		c := r.feud
		subj, _ := r.message(c)
		add(&Find{Key: "feud:" + r.commits[c].sha.Short(), Kind: "A feud", Glyph: '×', Title: fmt.Sprintf("A change undone %d times over", r.feudN),
			Story: []string{fmt.Sprintf("On %s, %s committed this: “%s”.", d.when(c), d.who(c), subj),
				"Count the quotation marks. Each layer of “Revert” is somebody changing their mind about somebody changing their mind."},
			Use:  "Code that has been put in and taken out this often usually has a story nobody wrote down.",
			File: -1, Commit: c, T: r.commits[c].t, Proof: "git show " + r.commits[c].sha.Short(), Hint: "signs of a struggle"})
	}
	if d.histLoaded {
		fs = append(fs, d.findReturns()...)
		add(d.findPurge())
		add(d.findUntouched())
		add(d.findBusy(head))
	}
	return fs
}

func percent(x float64) string {
	switch {
	case x >= 1:
		return "100%"
	case x > 0.995:
		return "over 99%"
	case x < 0.001 && x > 0:
		return "under 0.1%"
	case x < 0.095:
		return fmt.Sprintf("%.1f%%", x*100)
	}
	return fmt.Sprintf("%.0f%%", x*100)
}

func (d *Dig) blameProof(file, line int32) string {
	w := ""
	if d.r.ignoreW {
		w = "-w "
	}
	return fmt.Sprintf("git blame %s-L %d,%d %s -- %s", w, line, line, d.r.rev, shq(d.files[file].path))
}

// bestLine picks the most readable line of a run.
func (d *Dig) bestLine(file int32, x Run) (int32, int) {
	t := d.r.text(d.files[file].path)
	bl, bv := x.line, 0
	for k := x.line; k < x.line+min(x.n, 400) && int(k) <= len(t); k++ {
		if v := charm(t[k-1]); v > bv {
			bl, bv = k, v
		}
	}
	return bl, bv
}

// inBlock reports whether a line sits inside a /* ... */ comment.
func inBlock(t []string, line int32) bool {
	in := false
	for i := 0; i < int(line)-1 && i < len(t); i++ {
		s := t[i]
		for {
			m := "/*"
			if in {
				m = "*/"
			}
			k := strings.Index(s, m)
			if k < 0 {
				break
			}
			in = !in
			s = s[k+2:]
		}
	}
	return in
}

func (d *Dig) findOldest(byCommit map[int32]int64, soFar string) []Find {
	type cand struct {
		f int32
		x Run
	}
	tOf := func(c cand) int64 { return d.r.commits[c.x.c].t }
	// The oldest few thousand runs are plenty: most of the very oldest are braces.
	const keep = 3000
	var cs []cand
	order := func() {
		sort.Slice(cs, func(i, j int) bool {
			if a, b := tOf(cs[i]), tOf(cs[j]); a != b {
				return a < b
			}
			if cs[i].f != cs[j].f {
				return cs[i].f < cs[j].f
			}
			return cs[i].x.line < cs[j].x.line
		})
	}
	for i := range d.files {
		if !isCode(d.files[i].path) {
			continue
		}
		for _, x := range d.files[i].runs {
			cs = append(cs, cand{int32(i), x})
		}
		if len(cs) > keep*20 {
			order()
			cs = cs[:keep]
		}
	}
	order()
	cs = cs[:min(len(cs), keep)]
	var win *cand
	var line int32
	bv := 0
	for i := range cs {
		c := &cs[i]
		if win != nil && tOf(*c) != tOf(*win) {
			break
		}
		t := d.r.text(d.files[c.f].path)
		for l := c.x.line; l < c.x.line+c.x.n && int(l) <= len(t); l++ {
			if v := charm(t[l-1]); v > bv && !looksComment(t[l-1]) && !inBlock(t, l) {
				win, line, bv = c, l, v
			}
		}
	}
	if win == nil {
		return nil
	}
	c := win.x.c
	n := byCommit[c]
	s := []string{fmt.Sprintf("%s wrote this on %s, and it has been in service for %s. Comments and lone braces aside, no line of code still in use here is older.%s",
		d.who(c), d.when(c), span(d.headT()-d.r.commits[c].t), soFar)}
	if n > 2 {
		s = append(s, fmt.Sprintf("%s from the same commit are still standing with it.", count(n-1, "other line")))
	}
	return []Find{{Key: "oldest", Kind: "The oldest line of code", Glyph: '★', Title: "Still in service after " + span(d.headT()-d.r.commits[c].t), Story: s,
		Use:  "Everything else has been built on top of this. Whatever it assumes, the rest assumes too.",
		File: win.f, Line: line, Commit: c, T: d.r.commits[c].t, Proof: d.blameProof(win.f, line), Hint: "something very old, close to bedrock"}}
}

// findSurvivor looks for a line whose whole file has been rewritten around it.
func (d *Dig) findSurvivor(soFar string) *Find {
	type cand struct {
		f      int32
		x      Run
		gap    int64
		others int
	}
	var cs []cand
	for i := range d.files {
		f := &d.files[i]
		if f.lines < 60 || len(f.runs) < 5 || !isCode(f.path) || isVendor(f.path) {
			continue
		}
		var oc int32 = -1
		t1, t2 := int64(math.MaxInt64), int64(math.MaxInt64)
		n, parts := 0, 0
		var run Run
		for _, x := range f.runs {
			t := d.r.commits[x.c].t
			switch {
			case x.c == oc:
				n += int(x.n)
				parts++
			case t < t1:
				t2, t1, oc, n, run, parts = t1, t, x.c, int(x.n), x, 1
			case t < t2:
				t2 = t
			}
		}
		if parts == 1 && n == 1 && t2 != math.MaxInt64 && t2-t1 > 180*86400 {
			cs = append(cs, cand{int32(i), run, t2 - t1, f.lines - n})
		}
	}
	sort.Slice(cs, func(i, j int) bool { return cs[i].gap > cs[j].gap })
	for i, x := range cs {
		if i > 60 {
			break
		}
		if letters(d.r.line(d.files[x.f].path, int(x.x.line))) < 8 {
			continue
		}
		c := x.x.c
		return &Find{Key: "survivor:" + d.files[x.f].path, Kind: "A lone survivor", Glyph: '◆', Title: "One line that outlived its whole file",
			Story: []string{fmt.Sprintf("%s wrote this on %s. All %s others in the file have been replaced since, and the next oldest is %s younger.%s",
				d.who(c), d.when(c), comma(int64(x.others)), span(x.gap), soFar)},
			Use:  "Either it was right first time, or nobody dares touch it. Worth knowing which.",
			File: x.f, Line: x.x.line, Commit: c, T: d.r.commits[c].t, Proof: d.blameProof(x.f, x.x.line), Hint: "a single piece, unlike anything around it"}
	}
	return nil
}

func runAt(runs []Run, line int32) int {
	i := sort.Search(len(runs), func(i int) bool { return runs[i].line+runs[i].n > line })
	if i < len(runs) && runs[i].line <= line {
		return i
	}
	return -1
}

func (d *Dig) findTodos(todos []todo, soFar string) []Find {
	type cand struct {
		todo
		c            int32
		newer, all   int
		median       int64
		age, outlive int64
	}
	var cs []cand
	const reach = 10
	for _, t := range todos {
		f := &d.files[t.file]
		k := runAt(f.runs, t.line)
		if k < 0 {
			continue
		}
		x := cand{todo: t, c: f.runs[k].c}
		at := d.r.commits[x.c].t
		var ts []int64
		for l := max(1, t.line-reach); l <= min(int32(f.lines), t.line+reach); l++ {
			if l == t.line {
				continue
			}
			nt := d.r.commits[f.runs[runAt(f.runs, l)].c].t
			ts = append(ts, nt)
			if nt > at {
				x.newer++
			}
		}
		if len(ts) == 0 {
			continue
		}
		sort.Slice(ts, func(i, j int) bool { return ts[i] < ts[j] })
		x.all, x.median = len(ts), ts[len(ts)/2]
		x.age = d.headT() - at
		x.outlive = max(0, x.median-at)
		cs = append(cs, x)
	}
	if len(cs) == 0 {
		return nil
	}
	score := func(x cand) float64 {
		return float64(x.outlive) * math.Pow(float64(x.newer)/float64(x.all), 2)
	}
	var out []Find
	sort.SliceStable(cs, func(i, j int) bool { return cs[i].age > cs[j].age })
	old := cs[0]
	outlived := cs
	outlived = append([]cand(nil), cs...)
	sort.SliceStable(outlived, func(i, j int) bool { return score(outlived[i]) > score(outlived[j]) })
	seen := map[int32]bool{}
	for _, x := range outlived {
		if len(out) == 2 || x.newer*10 < x.all*8 || x.outlive < 90*86400 {
			break
		}
		if seen[x.file] {
			continue
		}
		seen[x.file] = true
		some := fmt.Sprintf("Of the %d lines nearest to it, %d have been rewritten since", x.all, x.newer)
		if x.newer == x.all {
			some = fmt.Sprintf("Every one of the %d lines nearest to it has been rewritten since", x.all)
		}
		out = append(out, Find{Key: "todo:" + d.files[x.file].path + ":" + d.r.commits[x.c].sha.Short(), Kind: "An unkept promise", Glyph: '§', Title: "A TODO that outlived everything around it",
			Story: []string{fmt.Sprintf("%s left this note on %s, %s before this survey's latest commit. %s. The note is still waiting.%s",
				d.who(x.c), d.when(x.c), span(x.age), some, soFar)},
			Use:  "People have worked all around this and left it. Do it, or delete it.",
			File: x.file, Line: x.line, Commit: x.c, T: d.r.commits[x.c].t, Proof: d.blameProof(x.file, x.line), Hint: "a scrap of writing"})
	}
	if !seen[old.file] {
		out = append(out, Find{Key: "todo-oldest", Kind: "The oldest TODO", Glyph: '§', Title: "The oldest promise in the ground",
			Story: []string{fmt.Sprintf("%s wrote this on %s. It is the oldest of %s still in the project's own code, and has gone unanswered for %s.%s",
				d.who(old.c), d.when(old.c), count(int64(len(cs)), "such note"), span(old.age), soFar)},
			Use:  "If it has waited this long, it is probably a fact now and not a task.",
			File: old.file, Line: old.line, Commit: old.c, T: d.r.commits[old.c].t, Proof: d.blameProof(old.file, old.line), Hint: "faded handwriting"})
	}
	return out
}

func (d *Dig) findDeposit(byCommit map[int32]int64, soFar string) *Find {
	var c int32 = -1
	for k, n := range byCommit {
		if c < 0 || n > byCommit[c] || n == byCommit[c] && k < c {
			c = k
		}
	}
	if c < 0 {
		return nil
	}
	share := float64(byCommit[c]) / float64(d.surveyed)
	if share < 0.02 {
		return nil
	}
	subj, _ := d.r.message(c)
	// Show it where it lies thickest.
	var bf int32 = -1
	var bn, files int32
	for i := range d.files {
		var n int32
		for _, x := range d.files[i].runs {
			if x.c == c {
				n += x.n
			}
		}
		if n > 0 {
			files++
		}
		if n > bn {
			bn, bf = n, int32(i)
		}
	}
	return &Find{Key: "deposit:" + d.r.commits[c].sha.Short(), Kind: "The great deposit", Glyph: '▣', Title: "One commit that made " + percent(share) + " of the ground",
		Story: []string{fmt.Sprintf("“%s”, by %s on %s, laid down %s that still stand today, across %s. No other commit has left as much.%s",
			subj, d.who(c), d.when(c), count(byCommit[c], "line"), count(int64(files), "file"), soFar),
			"Most of it lies in " + clean(d.files[bf].path) + "."},
		Use:  "Blame for these lines points at an import or a sweep, so the real authors may be further back or somewhere else.",
		File: bf, Commit: c, T: d.r.commits[c].t, Proof: "git show --stat " + d.r.commits[c].sha.Short(), Hint: "a thick seam, all laid at once"}
}

func (d *Dig) findGhost(byAuthor map[int32]int64, soFar string) *Find {
	var a int32 = -1
	for k, n := range byAuthor {
		if d.headT()-d.r.aLast[k] < 365*86400 {
			continue
		}
		if a < 0 || n > byAuthor[a] || n == byAuthor[a] && k < a {
			a = k
		}
	}
	if a < 0 || byAuthor[a] < 20 {
		return nil
	}
	// Their last commit, and where most of their work is.
	var last int32 = -1
	for i := range d.r.commits {
		if d.r.commits[i].author == a && d.r.commits[i].t == d.r.aLast[a] {
			last = int32(i)
			break
		}
	}
	var bf int32 = -1
	var bn int32
	for i := range d.files {
		var n int32
		for _, x := range d.files[i].runs {
			if d.r.commits[x.c].author == a {
				n += x.n
			}
		}
		if n > bn {
			bn, bf = n, int32(i)
		}
	}
	subj, _ := d.r.message(last)
	return &Find{Key: "ghost:" + d.r.authors[a], Kind: "The absent maker", Glyph: '†', Title: "Built by somebody who left",
		Story: []string{fmt.Sprintf("%s made %s here. The last was on %s: “%s”. Then nothing for %s, but %s of their lines (%s of the ground) are still in service.%s",
			d.r.authors[a], count(int64(d.r.aCount[a]), "commit"), d.when(last), subj, span(d.headT()-d.r.aLast[a]), comma(byAuthor[a]), percent(float64(byAuthor[a])/float64(d.surveyed)), soFar),
			fmt.Sprintf("The most of them in one place is %s in %s.", count(int64(bn), "line"), clean(d.files[bf].path))},
		Use:  "Nobody else has left this much and gone. This is the ground where there may be no one to ask.",
		File: bf, Commit: last, T: d.r.aLast[a], Proof: fmt.Sprintf("git log -1 --author=%s %s", shq(d.r.authors[a]), d.r.rev), Hint: "a maker's mark, repeated everywhere"}
}

func (d *Dig) findPalimpsest(soFar string) *Find {
	var bf int32 = -1
	bn, ba := 0, 0
	for i := range d.files {
		f := &d.files[i]
		if len(f.runs) <= bn || !isCode(f.path) || isVendor(f.path) {
			continue
		}
		cs, as := map[int32]bool{}, map[int32]bool{}
		for _, x := range f.runs {
			cs[x.c] = true
			as[d.r.commits[x.c].author] = true
		}
		if len(cs) > bn {
			bf, bn, ba = int32(i), len(cs), len(as)
		}
	}
	if bf < 0 || bn < 8 {
		return nil
	}
	f := &d.files[bf]
	var o int32 = f.runs[0].c
	var nw = o
	for _, x := range f.runs {
		if d.r.commits[x.c].t < d.r.commits[o].t {
			o = x.c
		}
		if d.r.commits[x.c].t > d.r.commits[nw].t {
			nw = x.c
		}
	}
	return &Find{Key: "palimpsest:" + f.path, Kind: "The patchwork wall", Glyph: '▦', Title: "The most patched file in the ground",
		Story: []string{fmt.Sprintf("The %s of %s come from %s by %s, the oldest from %s and the newest from %s. None of the project's other code files is made of so many pieces.%s",
			count(int64(f.lines), "line"), clean(f.path), count(int64(bn), "different commit"), count(int64(ba), "person"), d.when(o), d.when(nw), soFar)},
		Use:  "A file this patched is where knowledge is thinnest and most scattered. Read it with the history open.",
		File: bf, Commit: nw, T: (d.r.commits[o].t + d.r.commits[nw].t) / 2, Proof: fmt.Sprintf("git blame -s %s -- %s | cut -d' ' -f1 | sort -u | wc -l", d.r.rev, shq(f.path)), Hint: "a wall repaired by many hands"}
}

func (d *Dig) findRoot(byCommit map[int32]int64, soFar string) *Find {
	var c int32 = -1
	roots := len(d.r.roots)
	for _, i := range d.r.roots {
		if c < 0 || d.r.commits[i].ct < d.r.commits[c].ct {
			c = i
		}
	}
	if c < 0 {
		return nil
	}
	subj, _ := d.r.message(c)
	f := &Find{Key: "root", Kind: "The foundation stone", Glyph: '⌂', Title: "Where it all begins",
		Use:  "What this was first meant to be. It is worth comparing with what it became.",
		File: -1, Commit: c, T: d.r.commits[c].t - 1, Proof: "git show --stat " + d.r.commits[c].sha.Short(), Hint: "a dressed stone, right at the bottom"}
	f.Story = []string{fmt.Sprintf("%s laid this on %s with the words “%s”.", d.who(c), d.when(c), subj)}
	if d.surveyed > 0 {
		if n := byCommit[c]; n > 0 {
			f.Story = append(f.Story, fmt.Sprintf("%s from that first commit can still be found in the ground.%s", count(n, "line"), soFar))
		} else if d.complete {
			f.Story = append(f.Story, "Nothing from that first commit survives. Every line of it has been replaced.")
		}
	}
	if d.r.shallow {
		f.Kind, f.Title = "A false floor", "The clone stops here"
		f.Story = []string{"This is a shallow clone, so the history below this point was never downloaded. Lines that look this old are really older."}
		f.Use = "Run git fetch --unshallow to dig any deeper."
	} else if roots > 1 {
		f.Story = append(f.Story, fmt.Sprintf("It is the oldest of %d separate beginnings: other projects were merged in whole along the way.", roots))
	}
	return f
}

func (d *Dig) findSilence() *Find {
	cs := d.r.commits
	order := make([]int32, len(cs))
	for i := range order {
		order[i] = int32(i)
	}
	sort.Slice(order, func(i, j int) bool { return cs[order[i]].ct < cs[order[j]].ct })
	var a, b int32
	var gap int64
	for i := 1; i < len(order); i++ {
		if g := cs[order[i]].ct - cs[order[i-1]].ct; g > gap {
			gap, a, b = g, order[i-1], order[i]
		}
	}
	if gap < 14*86400 {
		return nil
	}
	sa, _ := d.r.message(a)
	sb, _ := d.r.message(b)
	da, db := time.Unix(cs[a].ct, 0).UTC(), time.Unix(cs[b].ct, 0).UTC()
	return &Find{Key: "silence", Kind: "The long silence", Glyph: '≈', Title: span(gap) + " when nobody came",
		Story: []string{fmt.Sprintf("After “%s” on %s, nothing at all was committed until %s, when %s broke the silence with “%s”.", sa, da.Format(day), db.Format(day), d.who(b), sb)},
		Use:   "The longest pause in the whole history. What was known before it may not have been passed on.",
		File:  -1, Commit: b, T: (cs[a].t + cs[b].t) / 2, Proof: fmt.Sprintf("git log --format='%%cd %%s' --no-walk %s %s", cs[a].sha.Short(), cs[b].sha.Short()), Hint: "a clean, empty band of silt"}
}

// plain says whether a paragraph reads as prose.
func plain(p string) bool {
	p = strings.TrimRight(p, " \n")
	if p == "" || strings.ContainsAny(p[:1], " \t*-#|>+[<`=0123456789") {
		return false
	}
	f := strings.Fields(p)
	return len(f) >= 8 && !strings.HasSuffix(f[0], ":") && !strings.Contains(p, "\n  ") && !strings.Contains(p, "\n\t") && !strings.Contains(p, "\n- ") && !strings.Contains(p, "\n* ") && !strings.Contains(p, "-by: ")
}

// findEssay looks for a tiny change with an enormous explanation.
func (d *Dig) findEssay() *Find {
	if len(d.r.essays) == 0 {
		return nil
	}
	size := map[int32]int{}
	files := map[int32]string{}
	at := map[Sha]int32{}
	var in strings.Builder
	for _, e := range d.r.essays {
		at[e.sha] = d.essayAt[e.sha]
		in.WriteString(e.sha.String() + "\n")
	}
	c := d.r.git("log", "--no-walk=unsorted", "--stdin", "--numstat", "--no-renames", "--format=%x01%H")
	c.Stdin = strings.NewReader(in.String())
	out, err := c.Output()
	if err != nil {
		return nil
	}
	cur := int32(-1)
	for _, l := range strings.Split(string(out), "\n") {
		if strings.HasPrefix(l, "\x01") {
			cur = at[parseSha([]byte(l[1:]))]
			continue
		}
		if f := strings.SplitN(l, "\t", 3); len(f) == 3 {
			a, e1 := strconv.Atoi(f[0])
			b, e2 := strconv.Atoi(f[1])
			if e1 != nil || e2 != nil || !isCode(f[2]) || isVendor(f[2]) {
				a = 9999 // version bumps and manifests rarely tell a story
			}
			size[cur] += a + b
			files[cur] = f[2]
		}
	}
	// Longest first, counting only prose: no lists, tables, quotes or logs.
	prose := map[int32]int{}
	var es []int32
	for _, e := range d.r.essays {
		c := at[e.sha]
		if n := size[c]; n < 1 || n > 4 {
			continue
		}
		_, body := d.r.message(c)
		for _, p := range strings.Split(strings.ReplaceAll(body, "\r", ""), "\n\n") {
			if plain(p) {
				prose[c] += len(strings.Fields(p))
			}
		}
		if prose[c] >= 100 {
			es = append(es, c)
		}
	}
	sort.SliceStable(es, func(i, j int) bool { return prose[es[i]] > prose[es[j]] })
	for _, c := range es {
		n := size[c]
		subj, body := d.r.message(c)
		words := prose[c]
		f := &Find{Key: "essay:" + d.r.commits[c].sha.Short(), Kind: "A long inscription", Glyph: '¶', Title: fmt.Sprintf("%s words of explanation for %s", comma(int64(words)), count(int64(n), "changed line")),
			File: -1, Commit: c, T: d.r.commits[c].t, Proof: "git show " + d.r.commits[c].sha.Short(), Hint: "a very small thing with a great deal of writing on it"}
		f.Story = []string{fmt.Sprintf("“%s”, by %s on %s, in %s. The change is tiny and the explanation is not: it begins like this.", subj, d.who(c), d.when(c), clean(files[c]))}
		for _, p := range strings.Split(strings.ReplaceAll(body, "\r", ""), "\n\n") {
			if !plain(p) {
				continue
			}
			if p = clean(strings.Join(strings.Fields(p), " ")); letters(p) > 40 {
				if r := []rune(p); len(r) > 340 {
					p = strings.TrimSpace(string(r[:340])) + "…"
				}
				f.Story = append(f.Story, "“"+p+"”")
				break
			}
		}
		f.Use = "This is what a good commit message looks like when someone needs it years later."
		return f
	}
	return nil
}

func (d *Dig) findReturns() []Find {
	var out []Find
	for _, x := range d.hist.returns {
		gap := d.r.commits[x.revived].ct - d.r.commits[x.buried].ct
		if len(out) == 2 {
			break
		}
		if gap < 21*86400 {
			continue
		}
		sb, _ := d.r.message(x.buried)
		sr, _ := d.r.message(x.revived)
		s := fmt.Sprintf("%s was deleted on %s in “%s”. It stayed buried for %s, until %s brought it back on %s in “%s”.", clean(x.path), d.when(x.buried), sb, span(gap), d.who(x.revived), d.when(x.revived), sr)
		tail := "It did not come back the same: the contents had changed."
		if x.same {
			tail = "It came back byte for byte as it was."
		}
		if x.others > 0 {
			tail += fmt.Sprintf(" %s made the same journey with it.", count(int64(x.others), "other file"))
		}
		fi := int32(d.byPat[x.path])
		out = append(out, Find{Key: "return:" + x.path, Kind: "Risen from the dead", Glyph: '↑', Title: "A file that was buried and came back", Story: []string{s, tail},
			Use:  "Somebody was sure this was finished with, and was wrong. The deletion's message says why they thought so.",
			File: fi, Commit: x.revived, T: d.r.commits[x.revived].t,
			Proof: fmt.Sprintf("git log --first-parent -m --no-renames --diff-filter=AD --name-status --format='%%h %%cs %%s' %s -- %s", d.r.rev, shq(x.path)), Hint: "a grave that was opened from the inside"})
	}
	return out
}

// findPurge measures the biggest clearances and keeps the largest.
func (d *Dig) findPurge() *Find {
	var best *Purge
	var lost, added int64
	for i := range d.hist.purges {
		if i >= 6 {
			break
		}
		p := &d.hist.purges[i]
		out, err := d.r.output("show", "-m", "--first-parent", "--numstat", "-M", "--format=", d.r.commits[p.c].sha.String())
		if err != nil {
			continue
		}
		var a, b int64
		for _, l := range strings.Split(string(out), "\n") {
			if f := strings.SplitN(l, "\t", 3); len(f) == 3 {
				x, _ := strconv.ParseInt(f[0], 10, 64)
				y, _ := strconv.ParseInt(f[1], 10, 64)
				a, b = a+x, b+y
			}
		}
		if b-a > lost-added {
			best, lost, added = p, b, a
		}
	}
	if best == nil || lost-added < 100 {
		return nil
	}
	c := best.c
	subj, _ := d.r.message(c)
	// Which part of the project went?
	n := map[string]int{}
	for _, p := range best.paths {
		dir := "the top level"
		if k := strings.LastIndexByte(p, '/'); k >= 0 {
			dir = p[:k+1]
			if q := strings.SplitN(p, "/", 4); len(q) > 3 {
				dir = q[0] + "/" + q[1] + "/"
			}
		}
		n[dir]++
	}
	top := ""
	for k, v := range n {
		if top == "" || v > n[top] || v == n[top] && k < top {
			top = k
		}
	}
	s := []string{fmt.Sprintf("On %s, “%s” (%s) swept away %s and %s, adding only %s. It is the thin line of ash you can follow across the whole site: everything below it was here before, everything above came after.",
		d.when(c), subj, d.who(c), count(int64(best.files), "file"), count(lost, "line"), comma(added))}
	if added == 0 {
		s[0] = strings.Replace(s[0], "adding only 0", "and put nothing in their place", 1)
	} else if added > lost/4 {
		s[0] = strings.Replace(s[0], "adding only", "adding", 1)
	}
	s = append(s, fmt.Sprintf("Most of what went was in %s (%s).", clean(top), count(int64(n[top]), "file")))
	return &Find{Key: "purge:" + d.r.commits[c].sha.Short(), Kind: "The ash layer", Glyph: '▲', Title: "The commit that ended an era", Story: s,
		Use:  "The biggest clearance of whole files on the main line. If you are hunting for something that used to exist, look just below it.",
		File: -1, Commit: c, T: d.r.commits[c].t, Proof: "git show -m --first-parent -M --shortstat " + d.r.commits[c].sha.Short(), Hint: "a line of ash, right across the site"}
}

func (d *Dig) findUntouched() *Find {
	b := -1
	for pass := 0; pass < 2 && b < 0; pass++ {
		for i := range d.files {
			f := &d.files[i]
			if f.last < 0 || f.lines < 10 || pass == 0 && (!isCode(f.path) || isVendor(f.path)) {
				continue
			}
			if b < 0 || d.r.commits[f.last].t < d.r.commits[d.files[b].last].t ||
				d.r.commits[f.last].t == d.r.commits[d.files[b].last].t && f.lines > d.files[b].lines {
				b = i
			}
		}
	}
	if b < 0 {
		return nil
	}
	f := &d.files[b]
	age := d.headT() - d.r.commits[f.last].t
	if age < 60*86400 {
		return nil
	}
	return &Find{Key: "untouched:" + f.path, Kind: "An undisturbed room", Glyph: '◉', Title: "The file nobody has opened in " + span(age),
		Story: []string{fmt.Sprintf("%s has %s. It was last touched on %s by %s, and not one commit has changed it since. Of the project's own code files of ten lines or more, it has been left alone the longest.",
			clean(f.path), count(int64(f.lines), "line"), d.when(f.last), d.who(f.last))},
		Use:  "Finished, or forgotten? If nothing calls it any more, this is a safe place to start deleting.",
		File: int32(b), Line: 1, Commit: f.last, T: d.r.commits[f.last].t, Proof: fmt.Sprintf("git log -1 --first-parent %s -- %s", d.r.rev, shq(f.path)), Hint: "a sealed chamber"}
}

func (d *Dig) findBusy(head string) *Find {
	b := -1
	for i := range d.files {
		f := &d.files[i]
		if !isCode(f.path) || isVendor(f.path) {
			continue
		}
		if b < 0 || f.recent > d.files[b].recent {
			b = i
		}
	}
	if b < 0 || d.files[b].recent < 4 {
		return nil
	}
	f := &d.files[b]
	return &Find{Key: "busy:" + f.path, Kind: "Freshly turned soil", Glyph: '●', Title: "Where everybody is digging now",
		Story: []string{fmt.Sprintf("%s changed %d times on the main line in the last year of history, more than any other of the project's own code files, and %s in all.",
			clean(f.path), f.recent, count(int64(f.touches), "time"))},
		Use:  "Files that change this often are where bugs arrive. If you only improve one file, make it this one.",
		File: int32(b), Line: 1, Commit: f.last, T: d.r.commits[f.last].t, Proof: fmt.Sprintf("git log --first-parent --oneline --since-as-filter='%s' %s -- %s | wc -l", time.Unix(d.r.commits[0].ct-365*86400, 0).UTC().Format("2006-01-02 15:04:05 +0000"), head, shq(f.path)), Hint: "footprints, very recent"}
}
