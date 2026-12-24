package main

// A small terminal: raw mode, colour, a cell grid, and keys. No packages.

import (
	"bytes"
	"fmt"
	"math"
	"os"
	"os/exec"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

type RGB struct{ r, g, b uint8 }

func hexc(v uint32) RGB { return RGB{uint8(v >> 16), uint8(v >> 8), uint8(v)} }

func (c RGB) mul(f float64) RGB {
	m := func(x uint8) uint8 { return uint8(math.Max(0, math.Min(255, float64(x)*f))) }
	return RGB{m(c.r), m(c.g), m(c.b)}
}

func mix(a, b RGB, t float64) RGB {
	m := func(x, y uint8) uint8 { return uint8(float64(x) + (float64(y)-float64(x))*t + 0.5) }
	return RGB{m(a.r, b.r), m(a.g, b.g), m(a.b, b.b)}
}

func (c RGB) lum() float64 { return (0.3*float64(c.r) + 0.59*float64(c.g) + 0.11*float64(c.b)) / 255 }

type Cell struct {
	ch     rune // 0 marks the second half of a wide character
	fg, bg RGB
	bold   bool
	ital   bool
}

type Screen struct {
	w, h      int
	cells     []Cell
	prev      []Cell
	truecolor bool
}

func newScreen(w, h int, tc bool) *Screen {
	return &Screen{w: w, h: h, cells: make([]Cell, w*h), truecolor: tc}
}

func (s *Screen) at(x, y int) *Cell {
	if x < 0 || y < 0 || x >= s.w || y >= s.h {
		return &Cell{}
	}
	return &s.cells[y*s.w+x]
}

func (s *Screen) fill(x, y, w, h int, bg RGB) {
	for j := y; j < y+h; j++ {
		for i := x; i < x+w; i++ {
			*s.at(i, j) = Cell{ch: ' ', fg: bg, bg: bg}
		}
	}
}

func runeW(c rune) int {
	switch {
	case unicode.Is(unicode.Mn, c) || unicode.Is(unicode.Me, c) || c >= 0xfe00 && c <= 0xfe0f:
		return 0
	case c >= 0x1100 && c <= 0x115f, c >= 0x2e80 && c <= 0xa4cf && c != 0x303f, c >= 0xac00 && c <= 0xd7a3,
		c >= 0xf900 && c <= 0xfaff, c >= 0xfe30 && c <= 0xfe6f, c >= 0xff00 && c <= 0xff60, c >= 0xffe0 && c <= 0xffe6,
		c >= 0x1f300 && c <= 0x1faff, c >= 0x20000 && c <= 0x3fffd:
		return 2
	case c == 0x2705 || c == 0x274c || c == 0x2728 || c == 0x26a1 || c == 0x2b50 || c == 0x231a || c == 0x231b:
		return 2
	}
	return 1
}

func width(s string) int {
	n := 0
	for _, c := range s {
		n += runeW(c)
	}
	return n
}

func cut(s string, w int) string {
	if width(s) <= w {
		return s
	}
	n := 0
	for i, c := range s {
		if n+runeW(c) > w-1 {
			return s[:i] + "…"
		}
		n += runeW(c)
	}
	return s
}

type Style struct {
	fg         RGB
	bg         *RGB // nil keeps what is there
	bold, ital bool
}

// text writes s and returns the column after it. It never passes limit.
func (s *Screen) text(x, y int, str string, st Style, limit int) int {
	if limit <= 0 || limit > s.w {
		limit = s.w
	}
	for _, c := range str {
		w := runeW(c)
		if w == 0 {
			continue
		}
		if x+w > limit {
			break
		}
		if x >= 0 && y >= 0 && y < s.h {
			p := s.at(x, y)
			bg := p.bg
			if st.bg != nil {
				bg = *st.bg
			}
			*p = Cell{c, st.fg, bg, st.bold, st.ital}
			if w == 2 {
				*s.at(x+1, y) = Cell{0, st.fg, bg, false, false}
			}
		}
		x += w
	}
	return x
}

func to256(c RGB) int {
	// The 256-colour cube is coarse and turns earth to grey, so lift the colour
	// away from grey first, and keep the greys for things that really are.
	hi, lo := max(c.r, c.g, c.b), min(c.r, c.g, c.b)
	earthy := int(hi)-int(lo) > 22
	if earthy {
		m := (float64(c.r) + float64(c.g) + float64(c.b)) / 3
		f := func(v uint8) uint8 { return uint8(math.Max(0, math.Min(255, (m+(float64(v)-m)*1.7)*1.08))) }
		c = RGB{f(c.r), f(c.g), f(c.b)}
	}
	lv := func(v uint8) int {
		if v < 48 {
			return 0
		}
		if v < 115 {
			return 1
		}
		return (int(v) - 35) / 40
	}
	st := []int{0, 95, 135, 175, 215, 255}
	r, g, b := lv(c.r), lv(c.g), lv(c.b)
	d := func(x, y, z int) int {
		a, e, f := int(c.r)-x, int(c.g)-y, int(c.b)-z
		return a*a + e*e + f*f
	}
	gray := (int(c.r) + int(c.g) + int(c.b)) / 3
	gi := max(0, min(23, (gray-3)/10))
	if !earthy && d(8+gi*10, 8+gi*10, 8+gi*10) < d(st[r], st[g], st[b]) {
		return 232 + gi
	}
	return 16 + 36*r + 6*g + b
}

func (s *Screen) color(b *bytes.Buffer, c RGB, base int) {
	if s.truecolor {
		b.WriteString(strconv.Itoa(base) + ";2;" + strconv.Itoa(int(c.r)) + ";" + strconv.Itoa(int(c.g)) + ";" + strconv.Itoa(int(c.b)))
	} else {
		b.WriteString(strconv.Itoa(base) + ";5;" + strconv.Itoa(to256(c)))
	}
}

func (s *Screen) sgr(b *bytes.Buffer, c Cell) {
	b.WriteString("\x1b[0;")
	if c.bold {
		b.WriteString("1;")
	}
	if c.ital {
		b.WriteString("3;")
	}
	s.color(b, c.fg, 38)
	b.WriteByte(';')
	s.color(b, c.bg, 48)
	b.WriteByte('m')
}

// flush sends only what changed.
func (s *Screen) flush(out *os.File) {
	var b bytes.Buffer
	full := len(s.prev) != len(s.cells)
	if full {
		s.prev = make([]Cell, len(s.cells))
		b.WriteString("\x1b[0m\x1b[2J")
	}
	var last Cell
	has := false
	px, py := -1, -1
	for y := 0; y < s.h; y++ {
		for x := 0; x < s.w; x++ {
			i := y*s.w + x
			c := s.cells[i]
			if !full && c == s.prev[i] || c.ch == 0 && x > 0 && runeW(s.cells[i-1].ch) == 2 && s.cells[i-1].ch != 0 {
				continue
			}
			if px != x || py != y {
				fmt.Fprintf(&b, "\x1b[%d;%dH", y+1, x+1)
			}
			if !has || c.fg != last.fg || c.bg != last.bg || c.bold != last.bold || c.ital != last.ital {
				s.sgr(&b, c)
				last, has = c, true
			}
			ch := c.ch
			if ch == 0 {
				ch = ' '
			}
			b.WriteRune(ch)
			px, py = x+runeW(ch), y
			if runeW(ch) == 2 || ch > 0x2190 && !(ch >= 0x2500 && ch < 0x25a0) {
				px = -1 // fonts disagree about these, so never trust the cursor
			}
		}
	}
	copy(s.prev, s.cells)
	if b.Len() > 0 {
		out.WriteString("\x1b[?2026h" + b.String() + "\x1b[0m\x1b[?2026l")
	}
}

// dump prints the screen as plain coloured lines, for a picture.
func (s *Screen) dump(out *os.File) {
	var b bytes.Buffer
	for y := 0; y < s.h; y++ {
		var last Cell
		for x := 0; x < s.w; x++ {
			c := *s.at(x, y)
			if c.ch == 0 {
				continue
			}
			if x == 0 || c.fg != last.fg || c.bg != last.bg || c.bold != last.bold || c.ital != last.ital {
				s.sgr(&b, c)
			}
			last = c
			b.WriteRune(c.ch)
		}
		b.WriteString("\x1b[0m\n")
	}
	out.Write(b.Bytes())
}

// ---- the real terminal ---------------------------------------------------

type Term struct {
	tty   *os.File
	saved string
}

func stty(tty *os.File, args ...string) (string, error) {
	c := exec.Command("stty", args...)
	c.Stdin = tty
	o, err := c.Output()
	return strings.TrimSpace(string(o)), err
}

func openTerm() (*Term, error) {
	tty, err := os.OpenFile("/dev/tty", os.O_RDWR, 0)
	if err != nil {
		return nil, err
	}
	s, err := stty(tty, "-g")
	if err != nil {
		return nil, err
	}
	t := &Term{tty, s}
	if _, err := stty(tty, "raw", "-echo"); err != nil {
		return nil, err
	}
	tty.WriteString("\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h\x1b[?2004h\x1b]2;git dig\x07")
	return t, nil
}

func (t *Term) close() {
	t.tty.WriteString("\x1b[?2004l\x1b[?1006l\x1b[?1000l\x1b[0m\x1b[?25h\x1b[?1049l")
	stty(t.tty, t.saved)
}

func (t *Term) size() (int, int) {
	o, _ := stty(t.tty, "size")
	var h, w int
	fmt.Sscan(o, &h, &w)
	if w < 1 || h < 1 {
		return 80, 24
	}
	return w, h
}

type Key struct {
	name string // "up", "enter", "a", "click", ...
	x, y int
}

// keys turns bytes into key presses.
func (t *Term) keys(out chan<- Key) {
	raw := make(chan []byte, 16)
	go func() {
		for {
			b := make([]byte, 512)
			n, err := t.tty.Read(b)
			if err != nil {
				close(raw)
				return
			}
			raw <- b[:n]
		}
	}()
	var buf []byte
	paste := false
	for {
		var wait <-chan time.Time
		if len(buf) > 0 {
			wait = time.After(40 * time.Millisecond)
		}
		final := false
		select {
		case b, ok := <-raw:
			if !ok {
				return
			}
			buf = append(buf, b...)
		case <-wait:
			final = true
		}
		for len(buf) > 0 {
			k, n := parseKey(buf, final)
			if n == 0 {
				break
			}
			buf = buf[n:]
			if k.name == "paste-on" {
				paste = true
			} else if k.name == "paste-off" {
				paste = false
			} else if k.name != "" && !paste {
				out <- k
			}
		}
	}
}

var csi = map[string]string{"A": "up", "B": "down", "C": "right", "D": "left", "H": "home", "F": "end", "Z": "backtab",
	"5~": "pgup", "6~": "pgdn", "1~": "home", "4~": "end", "7~": "home", "8~": "end", "3~": "back", "200~": "paste-on", "201~": "paste-off"}

func parseKey(b []byte, final bool) (Key, int) {
	if b[0] == 27 {
		if len(b) == 1 {
			if final {
				return Key{name: "esc"}, 1
			}
			return Key{}, 0
		}
		if b[1] != '[' && b[1] != 'O' {
			return Key{name: "esc"}, 1
		}
		for i := 2; i < len(b); i++ {
			if b[i] >= 0x40 && b[i] <= 0x7e {
				s := string(b[2 : i+1])
				if s[0] == '<' {
					return mouse(s), i + 1
				}
				if n, ok := csi[s]; ok {
					return Key{name: n}, i + 1
				}
				if strings.HasPrefix(s, "1;") { // with shift, alt or ctrl
					if n, ok := csi[s[len(s)-1:]]; ok {
						return Key{name: "big-" + n}, i + 1
					}
				}
				return Key{}, i + 1
			}
		}
		if final {
			return Key{}, len(b)
		}
		return Key{}, 0
	}
	switch b[0] {
	case 13, 10:
		return Key{name: "enter"}, 1
	case 9:
		return Key{name: "tab"}, 1
	case 127, 8:
		return Key{name: "back"}, 1
	case 3:
		return Key{name: "quit"}, 1
	case ' ':
		return Key{name: "space"}, 1
	}
	if b[0] < 32 {
		return Key{}, 1
	}
	if !utf8.FullRune(b) && !final {
		return Key{}, 0
	}
	r, n := utf8.DecodeRune(b)
	return Key{name: string(r)}, n
}

func mouse(s string) Key {
	var b, x, y int
	fmt.Sscanf(s[1:len(s)-1], "%d;%d;%d", &b, &x, &y)
	k := Key{x: x - 1, y: y - 1}
	switch {
	case b == 64:
		k.name = "wheelup"
	case b == 65:
		k.name = "wheeldown"
	case b == 0 && s[len(s)-1] == 'M':
		k.name = "click"
	}
	return k
}
