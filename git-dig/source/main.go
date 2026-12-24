package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"runtime"
	"sort"
	"strings"
	"syscall"
	"time"
)

const usage = `git dig: walk through a git repository as an archaeological site.

  git dig [options] [path]

The lines of code that survive today are the ground, oldest at the bottom.
Move around, dig up the finds, and open any file to see who laid each line.
It only reads your repository, and never uses the network.

Options:
  --rev REV       dig at a branch, tag or commit instead of HEAD
  -w              ignore whitespace-only changes when dating lines
  --report        print the finds as Markdown and leave
  --json          the same, as JSON
  --limit TIME    how long --report may survey a huge repository (default 3m)
  --jobs N        how many files to survey at once (default: all cores but one)
  --fresh         forget what an earlier visit remembered about this repository
  --256           use 256 colours, for a terminal without true colour
  --version       print the version
`

const version = "1.0"

type options struct {
	path, rev, snapshot, keys string
	w, report, json, fresh    bool
	c256                      bool
	limit                     time.Duration
	jobs                      int
}

func main() {
	var o options
	fs := flag.NewFlagSet("git-dig", flag.ContinueOnError)
	fs.Usage = func() { fmt.Fprint(os.Stderr, usage) }
	fs.StringVar(&o.rev, "rev", "HEAD", "")
	fs.BoolVar(&o.w, "w", false, "")
	fs.BoolVar(&o.report, "report", false, "")
	fs.BoolVar(&o.json, "json", false, "")
	fs.DurationVar(&o.limit, "limit", 3*time.Minute, "")
	fs.IntVar(&o.jobs, "jobs", 0, "")
	fs.BoolVar(&o.fresh, "fresh", false, "")
	fs.BoolVar(&o.c256, "256", false, "")
	fs.StringVar(&o.snapshot, "snapshot", "", "") // WxH, print one picture and leave
	fs.StringVar(&o.keys, "keys", "", "")         // keys to press before the picture
	ver := fs.Bool("version", false, "")
	args := os.Args[1:]
	o.path = "."
	got := false
	for { // allow options after the path
		if err := fs.Parse(args); err != nil {
			if err == flag.ErrHelp {
				return
			}
			os.Exit(2)
		}
		if fs.NArg() == 0 {
			break
		}
		if got {
			fmt.Fprintln(os.Stderr, "git dig: one repository at a time, please")
			os.Exit(2)
		}
		o.path, got = fs.Arg(0), true
		args = fs.Args()[1:]
	}
	if *ver {
		fmt.Println("git-dig", version)
		return
	}
	if err := run(o); err != nil {
		fmt.Fprintln(os.Stderr, "git dig:", err)
		os.Exit(1)
	}
}

func run(o options) error {
	ctx, cancel := context.WithCancel(context.Background())
	defer func() { cancel(); time.Sleep(60 * time.Millisecond) }() // let git children hear about it
	r, err := openRepo(ctx, o.path, o.rev)
	if err != nil {
		return err
	}
	r.ignoreW = o.w
	if o.fresh {
		for _, n := range []string{"survey.gob", "survey-w.gob", "found.json"} {
			os.Remove(r.scratch + "/" + n)
		}
	}
	if err := r.startCat(); err != nil {
		return err
	}
	if o.report || o.json || o.snapshot != "" {
		stop := make(chan os.Signal, 1)
		signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
		go func() { <-stop; cancel(); time.Sleep(100 * time.Millisecond); os.Exit(130) }()
	}
	if o.snapshot != "" {
		return snapshot(r, o)
	}
	if o.report || o.json {
		return report(r, o)
	}
	return play(r, o)
}

// ---- the work behind the screen -----------------------------------------

type work struct {
	d      *Dig
	s      *surveyor
	todos  []todo
	events chan func() // everything that changes the dig happens in here
	err    error
	ready  bool
	over   bool // nothing more will change
	saved  bool

	onReady, onChange func()
	onLayers          func()
	onSurveyed        func(int32)
	onFinds           func([]Find)
	finds             []Find
	unearthing        bool
	again             bool
	mile              int
	histDone          bool
	todoDone          bool
	essayDone         bool
}

func startWork(r *Repo, o options) *work {
	w := &work{events: make(chan func(), 1024)}
	w.d = &Dig{r: r, started: time.Now()}
	w.onReady, w.onChange, w.onLayers = func() {}, func() {}, func() {}
	w.onSurveyed = func(int32) {}
	w.onFinds = func([]Find) {}
	post := func(f func()) {
		select {
		case w.events <- f:
		case <-r.ctx.Done():
		}
	}
	fail := func(err error) { post(func() { w.err = err }) }

	after := func() { // whatever we learned may have changed the layers
		if d := w.d; d.stale {
			d.chooseLayers()
			w.onLayers()
		}
	}
	postd := func(f func()) { post(func() { f(); after() }) }

	head, err := r.headMeta()
	if err != nil {
		fail(err)
		return w
	}
	w.d.register(head)
	w.d.chooseLayers()

	graph, logDone, histDone := make(chan struct{}), make(chan struct{}), make(chan struct{})
	huge := r.huge()
	go func() { // only a speed-up: failing is fine
		defer close(graph)
		if huge { // let the first look at the site have the machine
			select {
			case <-logDone:
				<-histDone
			case <-r.ctx.Done():
				return
			}
		}
		r.buildGraph()
	}()

	ready := make(chan struct{})
	go func() {
		defer close(logDone)
		if err := r.readCommits(func(ms []meta) { postd(func() { w.d.logBatch(ms) }) }); err != nil {
			fail(err)
			return
		}
		postd(func() { r.logged, w.d.stale = true, true })
		es := r.readEssays()
		postd(func() {
			w.d.essayAt = map[Sha]int32{}
			for _, e := range es {
				if c, ok := r.idx[e.sha]; ok {
					w.d.essayAt[e.sha] = c
					r.essays = append(r.essays, e)
				}
			}
			w.essayDone = true
			w.unearth()
		})
	}()

	go func() {
		defer close(histDone)
		paths, h, err := r.readHistory(func(n int) {})
		<-ready
		postd(func() {
			if err == nil {
				w.d.applyHistory(paths, h)
			}
			w.histDone = true
			after()
			w.onChange()
			w.sendScouts()
			w.unearth()
		})
	}()

	go func() {
		fs, err := r.listFiles()
		if len(fs) == 0 {
			if err != nil && !strings.Contains(err.Error(), "exit status 1") {
				if strings.Contains(err.Error(), "unable to read") {
					err = fmt.Errorf("some file contents were never downloaded (a partial clone?), and git dig never uses the network.\nRun git backfill, or make a full clone, and try again")
				}
				fail(err)
			} else {
				fail(fmt.Errorf("there are no text files at %s, so there is no ground to dig", r.rev))
			}
			return
		}
		d := w.d
		d.files = fs
		d.byPat = make(map[string]int, len(fs))
		for i := range d.files {
			d.byPat[d.files[i].path] = i
			d.total += int64(d.files[i].lines)
		}
		saved, stale := r.readSaved(d.savePath())
		if !huge { // a small history is in before anyone could notice
			select {
			case <-logDone:
			case <-time.After(1500 * time.Millisecond):
			}
		}
		up := make(chan struct{})
		post(func() {
			if saved != nil {
				d.applySaved(saved, stale)
			}
			if d.stale {
				d.chooseLayers()
			}
			w.s, w.ready = newSurveyor(d), true
			d.complete = d.surveyed == d.total
			w.onReady()
			w.milestone()
			close(up)
		})
		select {
		case <-up:
		case <-r.ctx.Done():
			return
		}
		close(ready)

		go func() {
			t := d.readTodos()
			post(func() { w.todos, w.todoDone = t, true; w.sendScouts(); w.unearth() })
		}()

		s := w.s
		if s.left.Load() > 0 {
			// The speed-up index pays for itself, so give it a moment.
			if !huge {
				select {
				case <-graph:
				case <-time.After(6 * time.Second):
				case <-r.ctx.Done():
					return
				}
			}
			if o.limit > 0 && (o.report || o.json || o.snapshot != "") {
				time.AfterFunc(o.limit-time.Since(d.started), s.stop)
			}
			go s.run(o.jobs)
			for x := range s.results {
				postd(func() { d.accept(x); w.onSurveyed(x.file); w.milestone() })
			}
		}
		post(func() {
			d.complete = d.surveyed == d.total
			d.settled = true
			d.took = time.Since(d.started)
			w.over = true
			w.onChange()
			w.unearth()
			if d.fromCache < len(d.files) && r.ctx.Err() == nil {
				w.save()
			}
		})
	}()
	return w
}

func (w *work) sendScouts() {
	if w.s != nil && w.histDone && w.todoDone {
		w.s.mu.Lock()
		w.s.scouts = w.d.scout(w.todos)
		w.s.mu.Unlock()
	}
}

// milestone recalculates the finds now and then while the survey runs.
func (w *work) milestone() {
	if w.d.doneFiles >= max(30, w.mile*5/2) && !w.d.settled {
		w.mile = w.d.doneFiles
		w.unearth()
	}
}

func (w *work) copyDig() *Dig {
	c, r := *w.d, *w.d.r
	r.aLast = append([]int64(nil), r.aLast...)
	r.aCount = append([]int32(nil), r.aCount...)
	r.idx, r.names = nil, nil // these keep changing
	c.r = &r
	c.files = append([]File(nil), w.d.files...)
	return &c
}

func (w *work) save() { c := w.copyDig(); w.saved = true; c.save() }

func (w *work) unearth() {
	if w.unearthing {
		w.again = true
		return
	}
	if !w.ready {
		return
	}
	w.unearthing = true
	c, t := w.copyDig(), w.todos
	go func() {
		fs := c.unearth(t)
		if fs == nil {
			fs = []Find{}
		}
		select {
		case w.events <- func() {
			w.unearthing = false
			w.finds = fs
			w.onFinds(fs)
			if w.again {
				w.again = false
				w.unearth()
			}
		}:
		case <-c.r.ctx.Done():
		}
	}()
}

// settledDown says that the survey, the history and the finds are all in.
func (w *work) settledDown() bool {
	return w.over && w.d.r.logged && w.essayDone && w.histDone && w.todoDone && !w.unearthing && !w.again && w.finds != nil
}

// finish runs everything to the end without a screen.
func (w *work) finish() error {
	tick := time.NewTicker(500 * time.Millisecond)
	defer tick.Stop()
	st, _ := os.Stderr.Stat()
	loud := st != nil && st.Mode()&os.ModeCharDevice != 0
	for !w.settledDown() {
		select {
		case f := <-w.events:
			f()
			if w.err != nil {
				return w.err
			}
		case <-tick.C:
			if loud {
				if !w.ready {
					fmt.Fprintf(os.Stderr, "\r\x1b[Kreading %s commits", comma(int64(w.d.r.nlog)))
				} else {
					fmt.Fprintf(os.Stderr, "\r\x1b[Ksurveyed %s of %s files", comma(int64(w.d.doneFiles)), comma(int64(len(w.d.files))))
				}
			}
		}
	}
	if loud {
		fmt.Fprint(os.Stderr, "\r\x1b[K")
	}
	return nil
}

// ---- the written report -------------------------------------------------

type tally struct {
	Name  string `json:"name"`
	Lines int64  `json:"lines"`
}

func (d *Dig) tallies() (layers, people []tally) {
	ls := make([]int64, len(d.layers))
	ps := map[int32]int64{}
	for i := range d.files {
		for _, x := range d.files[i].runs {
			ls[d.layerOf[x.c]] += int64(x.n)
			ps[d.r.commits[x.c].author] += int64(x.n)
		}
	}
	for i := len(ls) - 1; i >= 0; i-- {
		layers = append(layers, tally{d.layers[i], ls[i]})
	}
	for a, n := range ps {
		people = append(people, tally{d.r.authors[a], n})
	}
	sort.Slice(people, func(i, j int) bool {
		if people[i].Lines != people[j].Lines {
			return people[i].Lines > people[j].Lines
		}
		return people[i].Name < people[j].Name
	})
	return
}

func report(r *Repo, o options) error {
	w := startWork(r, o)
	if err := w.finish(); err != nil {
		return err
	}
	d := w.d
	layers, people := d.tallies()
	if o.json {
		type jf struct {
			Kind, Title, File, Commit, Proof, Use string
			Line                                  int32
			Story                                 []string
		}
		var js []jf
		for _, f := range w.finds {
			x := jf{f.Kind, f.Title, "", r.commits[f.Commit].sha.String(), f.Proof, f.Use, f.Line, f.Story}
			if f.File >= 0 {
				x.File = d.files[f.File].path
			}
			js = append(js, x)
		}
		e := json.NewEncoder(os.Stdout)
		e.SetIndent("", "  ")
		return e.Encode(map[string]any{"repository": r.name, "head": r.head, "commits": r.nlog, "files": len(d.files),
			"lines": d.total, "surveyed": d.surveyed, "complete": d.complete, "layers": layers, "people": people, "finds": js})
	}
	p := fmt.Printf
	p("# Field report: %s\n\n", r.name)
	p("%s, %s and %s standing at `%s`.", count(int64(r.nlog), "commit"), count(int64(len(d.files)), "text file"), count(d.total, "line"), r.head[:9])
	if !d.complete {
		p(" **%s of the lines were surveyed**, so the finds about lines are the best so far, not the last word.", percent(d.share()))
	}
	bad := 0
	for i := range d.files {
		if d.files[i].failed {
			bad++
		}
	}
	if bad > 0 {
		p(" git could not trace %s, probably because this is a partial clone.", count(int64(bad), "file"))
	}
	if r.shallow {
		p(" This is a shallow clone, so its deepest layer is a false floor.")
	}
	p("\n\n## Finds\n")
	for _, f := range w.finds {
		p("\n### %s: %s\n\n", f.Kind, f.Title)
		if f.File >= 0 {
			if f.Line > 0 {
				p("`%s:%d`\n\n", clean(d.files[f.File].path), f.Line)
				if f.Kind != "An undisturbed room" && f.Kind != "Freshly turned soil" {
					p("    %s\n\n", strings.TrimSpace(detab(r.line(d.files[f.File].path, int(f.Line)))))
				}
			}
		}
		for _, s := range f.Story {
			p("%s\n\n", s)
		}
		p("%s\n\n", f.Use)
		p("    %s\n", f.Proof)
	}
	p("\n## The ground, from the surface down\n\n")
	var top int64 = 1
	for _, l := range layers {
		top = max(top, l.Lines)
	}
	for _, l := range layers {
		if l.Lines > 0 {
			p("    %-12s %-40s %9s  %s\n", l.Name, strings.Repeat("█", int(l.Lines*40/top))+map[bool]string{true: "▏"}[l.Lines*40/top == 0], comma(l.Lines), percent(float64(l.Lines)/float64(max(1, d.surveyed))))
		}
	}
	p("\n## Whose lines still stand\n\n")
	for i, a := range people {
		if i == 12 {
			break
		}
		p("    %-28s %9s  %s\n", cut(a.Name, 28), comma(a.Lines), percent(float64(a.Lines)/float64(max(1, d.surveyed))))
	}
	return nil
}

func osIsMac() bool { return runtime.GOOS == "darwin" }
