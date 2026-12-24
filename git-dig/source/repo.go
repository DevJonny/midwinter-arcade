package main

// Reading the repository.
//
// git-dig never runs a history command inside your repository. It makes a tiny
// empty repository in the cache folder whose object store *borrows* yours
// (git's "alternates" mechanism) and works from there. That gives three things:
//   - nothing can be written to your repository, not even a refreshed index
//   - there is no remote configured, so nothing can go to the network
//   - we can build a commit-graph with changed-path filters over there, which
//     makes `git blame` several times faster without touching your .git

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha1"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

type Sha [20]byte // long enough to be unique for SHA-256 repositories too

func parseSha(b []byte) (s Sha) {
	if len(b) >= 40 {
		hex.Decode(s[:], b[:40])
	}
	return
}
func (s Sha) String() string { return hex.EncodeToString(s[:]) }
func (s Sha) Short() string  { return s.String()[:9] }

type Commit struct {
	sha    Sha
	t      int64 // when it was written (author date, unless that is plainly wrong)
	ct     int64 // when it was committed
	tz     int32 // seconds east of UTC
	author int32
}

func (c *Commit) Date() time.Time {
	return time.Unix(c.t, 0).In(time.FixedZone("", int(c.tz)))
}

type Repo struct {
	ctx     context.Context
	name    string
	real    string // the user's git dir
	scratch string // our borrowed one
	head    string
	rev     string // what to call it in commands we show
	shallow bool
	ignoreW bool

	commits []Commit // HEAD first, then in the order we met them; only ever added to
	idx     map[Sha]int32
	names   map[string]int32
	authors []string
	aLast   []int64 // each author's latest commit
	aCount  []int32

	roots  []int32 // commits with no parent
	nlog   int     // commits counted so far
	logged bool    // and that was all of them
	essays []essay
	feud   int32 // commit with the most nested Revert "Revert "...
	feudN  int

	cat *catFile
}

type essay struct {
	sha Sha
	n   int
}

func cacheRoot() (string, error) {
	d, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	return filepath.Join(d, "git-dig"), nil
}

// openRepo looks at the real repository just long enough to find its objects.
func openRepo(ctx context.Context, path, rev string) (*Repo, error) {
	if _, err := exec.LookPath("git"); err != nil {
		return nil, errors.New("git is not on your PATH")
	}
	ask := func(args ...string) (string, error) {
		c := exec.CommandContext(ctx, "git", append([]string{"-C", path, "-c", "core.fsmonitor=false"}, args...)...)
		c.Env = append(os.Environ(), "GIT_OPTIONAL_LOCKS=0", "GIT_NO_LAZY_FETCH=1", "GIT_ALLOW_PROTOCOL=none")
		var eb bytes.Buffer
		c.Stderr = &eb
		out, err := c.Output()
		if err != nil {
			m := strings.TrimSpace(eb.String())
			if m == "" {
				m = err.Error()
			}
			return "", errors.New(m)
		}
		return strings.TrimSpace(string(out)), nil
	}
	gd, err := ask("rev-parse", "--absolute-git-dir")
	if err != nil {
		return nil, err
	}
	abs := func(p string) string {
		if !filepath.IsAbs(p) {
			base, _ := filepath.Abs(path)
			p = filepath.Join(base, p)
		}
		return filepath.Clean(p)
	}
	objs, err := ask("rev-parse", "--git-path", "objects")
	if err != nil {
		return nil, err
	}
	objs = abs(objs)
	head, err := ask("rev-parse", "--verify", "--quiet", "--end-of-options", rev+"^{commit}")
	if err != nil {
		if rev == "HEAD" {
			return nil, errors.New("this repository has no commits yet: nothing has been buried")
		}
		return nil, fmt.Errorf("cannot find %q in this repository", rev)
	}
	format, _ := ask("rev-parse", "--show-object-format")

	r := &Repo{ctx: ctx, real: gd, head: head, rev: rev, feud: -1, idx: map[Sha]int32{}, names: map[string]int32{}}
	r.name = filepath.Base(gd)
	if r.name == ".git" {
		r.name = filepath.Base(filepath.Dir(gd))
	} else if top, err := ask("rev-parse", "--show-toplevel"); err == nil && top != "" {
		r.name = filepath.Base(top)
	}
	r.name = clean(strings.TrimSuffix(r.name, ".git"))

	root, err := cacheRoot()
	if err != nil {
		return nil, err
	}
	key := sha1.Sum([]byte(objs))
	r.scratch = filepath.Join(root, r.name+"-"+hex.EncodeToString(key[:5]))
	for _, d := range []string{"objects/info", "objects/pack", "refs/heads"} {
		if err := os.MkdirAll(filepath.Join(r.scratch, d), 0o755); err != nil {
			return nil, err
		}
	}
	cfg := "[core]\n\trepositoryformatversion = 0\n\tbare = true\n"
	if format == "sha256" {
		cfg = "[core]\n\trepositoryformatversion = 1\n\tbare = true\n[extensions]\n\tobjectformat = sha256\n"
	}
	alt := objs
	if strings.ContainsAny(alt, "\n\"") || strings.HasPrefix(alt, "#") {
		alt = strconv.Quote(alt)
	}
	write := func(name, body string) error {
		p := filepath.Join(r.scratch, name)
		if old, err := os.ReadFile(p); err == nil && string(old) == body {
			return nil
		}
		return os.WriteFile(p, []byte(body), 0o644)
	}
	if err := errors.Join(write("config", cfg), write("HEAD", head+"\n"), write("objects/info/alternates", alt+"\n")); err != nil {
		return nil, err
	}
	// A shallow clone's cut-off point has to be known here too.
	sp := filepath.Join(r.scratch, "shallow")
	os.Remove(sp)
	if p, err := ask("rev-parse", "--git-path", "shallow"); err == nil {
		if b, err := os.ReadFile(abs(p)); err == nil && len(b) > 0 {
			r.shallow = true
			os.WriteFile(sp, b, 0o644)
		}
	}
	lock := filepath.Join(r.scratch, "objects/info/commit-graph.lock")
	if st, err := os.Stat(lock); err == nil && time.Since(st.ModTime()) > 15*time.Minute {
		os.Remove(lock)
	}
	return r, nil
}

// huge guesses from the pack indexes whether this is a very large repository.
func (r *Repo) huge() bool {
	b, _ := os.ReadFile(filepath.Join(r.scratch, "objects/info/alternates"))
	ms, _ := filepath.Glob(filepath.Join(strings.TrimSpace(string(b)), "pack", "*.idx"))
	var n int64
	for _, m := range ms {
		if st, err := os.Stat(m); err == nil {
			n += st.Size()
		}
	}
	return n > 60<<20 // about two million objects
}

// git prepares a command that runs in the borrowed repository, deaf to every
// other source of configuration.
func (r *Repo) git(args ...string) *exec.Cmd {
	pre := []string{"--git-dir=" + r.scratch, "-c", "core.quotePath=false", "-c", "gc.auto=0"}
	c := exec.CommandContext(r.ctx, "git", append(pre, args...)...)
	c.Dir = r.scratch
	c.Cancel = func() error { return c.Process.Signal(syscall.SIGTERM) }
	c.WaitDelay = 2 * time.Second
	for _, e := range os.Environ() {
		if !strings.HasPrefix(e, "GIT_") {
			c.Env = append(c.Env, e)
		}
	}
	c.Env = append(c.Env, "GIT_CONFIG_GLOBAL=/dev/null", "GIT_CONFIG_NOSYSTEM=1", "GIT_NO_LAZY_FETCH=1",
		"GIT_ALLOW_PROTOCOL=none", "GIT_OPTIONAL_LOCKS=0", "GIT_TERMINAL_PROMPT=0", "LC_ALL=C")
	return c
}

func (r *Repo) output(args ...string) ([]byte, error) {
	var eb bytes.Buffer
	c := r.git(args...)
	c.Stderr = &eb
	out, err := c.Output()
	if err != nil && eb.Len() > 0 {
		err = errors.New(strings.TrimSpace(eb.String()))
	}
	return out, err
}

// stream runs git and hands each record (ended by delim) to fn.
func (r *Repo) stream(delim byte, fn func([]byte), args ...string) error {
	c := r.git(args...)
	var eb bytes.Buffer
	c.Stderr = &eb
	p, err := c.StdoutPipe()
	if err != nil {
		return err
	}
	if err := c.Start(); err != nil {
		return err
	}
	br := bufio.NewReaderSize(p, 1<<20)
	var long []byte
	for {
		b, err := br.ReadSlice(delim)
		if err == bufio.ErrBufferFull {
			long = append(long, b...)
			continue
		}
		if len(long) > 0 {
			long = append(long, b...)
			b = long
		}
		if len(b) > 0 {
			if b[len(b)-1] == delim {
				b = b[:len(b)-1]
			}
			fn(b)
		}
		long = long[:0]
		if err != nil {
			break
		}
	}
	if err := c.Wait(); err != nil {
		if eb.Len() > 0 {
			return errors.New(strings.TrimSpace(eb.String()))
		}
		return err
	}
	return nil
}

// buildGraph writes the speed-up index into our own folder.
func (r *Repo) buildGraph() error {
	if r.shallow {
		return nil
	}
	mark := filepath.Join(r.scratch, "graph-head")
	if b, err := os.ReadFile(mark); err == nil && string(b) == r.head {
		return nil
	}
	c := r.git("commit-graph", "write", "--stdin-commits", "--changed-paths", "--no-progress")
	c.Stdin = strings.NewReader(r.head + "\n")
	if err := c.Run(); err != nil {
		return err
	}
	return os.WriteFile(mark, []byte(r.head), 0o644)
}

// meta is what we know of a commit before it has a place in the list.
type meta struct {
	Sha    Sha
	T, Ct  int64
	Tz     int32
	Author string
	root   bool
	revert int
}

const metaFormat = "%H%x1f%P%x1f%ad%x1f%ct%x1f%aN%x1f%s"

func parseTz(b []byte) int32 {
	z, _ := strconv.Atoi(string(b))
	s := int32((z/100*60 + z%100) * 60)
	if s > 50400 || s < -50400 {
		return 0
	}
	return s
}

// honest repairs clocks that lie: when an author date is impossible, trust the
// committer.
func (m *meta) honest() {
	if m.T > m.Ct+2*86400 || m.T < 315532800 {
		m.T = m.Ct
	}
}

func parseMeta(b []byte) (m meta, ok bool) {
	f := bytes.SplitN(bytes.TrimLeft(b, "\n"), []byte{0x1f}, 6)
	if len(f) < 6 {
		return m, false
	}
	m.Sha = parseSha(f[0])
	m.root = len(f[1]) == 0
	if ts, tz, ok := bytes.Cut(f[2], []byte{' '}); ok {
		m.T, _ = strconv.ParseInt(string(ts), 10, 64)
		m.Tz = parseTz(tz)
	}
	m.Ct, _ = strconv.ParseInt(string(f[3]), 10, 64)
	m.honest()
	m.Author = string(f[4])
	if bytes.Contains(f[5], []byte("Revert \"")) {
		m.revert = bytes.Count(bytes.ToLower(f[5]), []byte("revert \""))
	}
	return m, true
}

// readCommits reads every commit reachable from the chosen revision, handing
// them over in batches so the screen can start before the reading ends.
func (r *Repo) readCommits(batch func([]meta)) error {
	var ms []meta
	names := map[string]string{} // share the author strings
	err := r.stream(0, func(b []byte) {
		m, ok := parseMeta(b)
		if !ok {
			return
		}
		if n, ok := names[m.Author]; ok {
			m.Author = n
		} else {
			names[m.Author] = m.Author
		}
		if ms = append(ms, m); len(ms) == 5000 {
			batch(ms)
			ms = nil
		}
	}, "log", "-z", "--no-color", "--date=raw", "--format="+metaFormat, r.head, "--")
	batch(ms)
	return err
}

func (r *Repo) headMeta() (meta, error) {
	b, err := r.output("log", "-1", "--no-color", "--date=raw", "--format="+metaFormat, r.head, "--")
	if err != nil {
		return meta{}, err
	}
	m, ok := parseMeta(bytes.TrimRight(b, "\n"))
	if !ok {
		return m, errors.New("the latest commit could not be read")
	}
	return m, nil
}

// readEssays finds the commits with the longest messages.
func (r *Repo) readEssays() []essay {
	var es []essay
	trim := func(n int) {
		sort.SliceStable(es, func(i, j int) bool { return es[i].n > es[j].n })
		es = es[:min(len(es), n)]
	}
	r.stream(0, func(b []byte) {
		h, body, ok := bytes.Cut(bytes.TrimLeft(b, "\n"), []byte{0x1f})
		if n := len(bytes.TrimSpace(body)); ok && n >= 700 {
			if es = append(es, essay{parseSha(h), n}); len(es) > 2000 {
				trim(500)
			}
		}
	}, "log", "-z", "--no-merges", "--no-color", "--format=%H%x1f%b", r.head, "--")
	trim(400)
	return es
}

// File is one text file standing at the chosen revision.
type File struct {
	path    string
	lines   int
	runs    []Run // nil until surveyed
	failed  bool
	birth   int64 // first time this path appears on the main line
	last    int32 // commit that last touched it on the main line, -1 unknown
	touches int
	recent  int // touches in the final year
}

// Run is a stretch of lines that all came from one commit.
type Run struct {
	line, n int32 // 1-based
	c       int32
}

// listFiles finds every text file and its length.
func (r *Repo) listFiles() ([]File, error) {
	var fs []File
	pre := r.head + ":"
	err := r.stream('\n', func(b []byte) {
		p, n, ok := bytes.Cut(b, []byte{0})
		if !ok {
			return
		}
		k, _ := strconv.Atoi(string(n))
		if k > 0 && strings.HasPrefix(string(p), pre) { // else a name with a line break in it
			fs = append(fs, File{path: string(p[len(pre):]), lines: k, last: -1})
		}
	}, "grep", "-I", "-z", "-c", "--no-color", "--full-name", "-e", "", r.head, "--")
	return fs, err
}

type rawRun struct {
	line, n int32
	sha     Sha
}

func (r *Repo) blame(path string) ([]rawRun, []meta, error) {
	args := []string{"blame", "--incremental"}
	if r.ignoreW {
		args = append(args, "-w")
	}
	args = append(args, r.head, "--", path)
	var runs []rawRun
	var ms []meta // git describes each commit once, the first time it appears
	err := r.stream('\n', func(b []byte) {
		k, v, _ := bytes.Cut(b, []byte{' '})
		if len(ms) > 0 {
			m := &ms[len(ms)-1]
			switch string(k) {
			case "author":
				m.Author = string(v)
				return
			case "author-time":
				m.T, _ = strconv.ParseInt(string(v), 10, 64)
				return
			case "author-tz":
				m.Tz = parseTz(v)
				return
			case "committer-time":
				m.Ct, _ = strconv.ParseInt(string(v), 10, 64)
				return
			}
		}
		// "<sha> <orig line> <final line> <count>"
		if len(k) != 40 && len(k) != 64 {
			return
		}
		f := bytes.Fields(v)
		if len(f) != 3 {
			return
		}
		for _, h := range k {
			if !(h >= '0' && h <= '9' || h >= 'a' && h <= 'f') {
				return
			}
		}
		line, e1 := strconv.Atoi(string(f[1]))
		n, e2 := strconv.Atoi(string(f[2]))
		if e1 != nil || e2 != nil {
			return
		}
		sha := parseSha(k)
		runs = append(runs, rawRun{int32(line), int32(n), sha})
		if len(ms) == 0 || ms[len(ms)-1].Sha != sha {
			ms = append(ms, meta{Sha: sha})
		}
	}, args...)
	if err != nil {
		return nil, nil, err
	}
	good := ms[:0]
	for _, m := range ms {
		if m.Ct != 0 || m.Author != "" {
			m.honest()
			good = append(good, m)
		}
	}
	sort.Slice(runs, func(i, j int) bool { return runs[i].line < runs[j].line })
	out := runs[:0]
	for _, x := range runs {
		if k := len(out); k > 0 && out[k-1].sha == x.sha && out[k-1].line+out[k-1].n == x.line {
			out[k-1].n += x.n
			continue
		}
		out = append(out, x)
	}
	return out, good, nil
}

// catFile keeps one `git cat-file --batch` open for quick look-ups.
type catFile struct {
	mu    sync.Mutex
	in    io.WriteCloser
	out   *bufio.Reader
	dead  bool
	cache map[string][]byte
	order []string
}

func (r *Repo) startCat() error {
	c := r.git("cat-file", "--batch")
	in, err := c.StdinPipe()
	if err != nil {
		return err
	}
	out, err := c.StdoutPipe()
	if err != nil {
		return err
	}
	if err := c.Start(); err != nil {
		return err
	}
	go c.Wait()
	r.cat = &catFile{in: in, out: bufio.NewReaderSize(out, 1<<16), cache: map[string][]byte{}}
	return nil
}

func (r *Repo) object(spec string) []byte {
	k := r.cat
	k.mu.Lock()
	defer k.mu.Unlock()
	if b, ok := k.cache[spec]; ok {
		return b
	}
	if k.dead || strings.Contains(spec, "\n") {
		return nil
	}
	if _, err := io.WriteString(k.in, spec+"\n"); err != nil {
		k.dead = true
		return nil
	}
	h, err := k.out.ReadString('\n')
	if err != nil {
		k.dead = true
		return nil
	}
	var body []byte
	if f := strings.Fields(h); len(f) == 3 && !strings.HasSuffix(h, " missing\n") {
		n, _ := strconv.Atoi(f[2])
		body = make([]byte, n+1)
		if _, err := io.ReadFull(k.out, body); err != nil {
			k.dead = true
			return nil
		}
		body = body[:n]
	}
	k.cache[spec] = body
	k.order = append(k.order, spec)
	if len(k.order) > 160 {
		delete(k.cache, k.order[0])
		k.order = k.order[1:]
	}
	return body
}

// text returns the lines of a file as it stands today.
func (r *Repo) text(path string) []string {
	b := r.object(r.head + ":" + path)
	s := strings.Split(string(b), "\n")
	if len(s) > 0 && s[len(s)-1] == "" {
		s = s[:len(s)-1]
	}
	return s
}

func (r *Repo) line(path string, n int) string {
	if t := r.text(path); n >= 1 && n <= len(t) {
		return t[n-1]
	}
	return ""
}

func (r *Repo) message(c int32) (subject, body string) {
	b := string(r.object(r.commits[c].sha.String()))
	_, m, _ := strings.Cut(b, "\n\n")
	m = strings.TrimSpace(m)
	subject, body, _ = strings.Cut(m, "\n")
	return clean(subject), strings.TrimSpace(body)
}

// clean makes repository text safe to print: no control or escape characters.
func clean(s string) string {
	return strings.Map(func(c rune) rune {
		switch {
		case c < 32 || c == 127 || c >= 0x80 && c < 0xa0:
			return -1
		case c >= 0x200b && c <= 0x200f, c >= 0x202a && c <= 0x202e, c >= 0x2066 && c <= 0x2069, c == 0xfeff:
			return -1
		}
		return c
	}, strings.ToValidUTF8(s, "·"))
}

func detab(s string) string { return clean(strings.ReplaceAll(s, "\t", "    ")) }
