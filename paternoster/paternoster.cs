#!/usr/bin/env dotnet
#:property Nullable=disable
#:property PublishAot=false
#:property InvariantGlobalization=true
#:property AssemblyName=paternoster
#:property Optimize=true

// PATERNOSTER: you write the program that runs the lift in a hotel that is not quite right.
//
//   dotnet run paternoster.cs                      play
//   dotnet run paternoster.cs -- --help            everything else
//
// One file, no packages. Read in this order: Script (the language), World (the hotel and its
// guests), Lift (runs one inside the other), Levels, Canvas and Hotel (the look), Term (raw
// terminal), Editor, Game. The levels are plain strings, so adding your own is easy.
// Mild spoiler warning: Levels holds the hints. No solutions are in this file.

using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;

return await Game.Run(args);

// ───────────────────────────── values ─────────────────────────────

enum Kind { Nobody, Guest, Something, Colonel, Lady, Reflection, Inspector, Vampire, Twin, Ghost, Trunk, Visitor, Child }

// A value is a number, a kind of guest, or nothing at all. "none" and "nobody" are the same nothing.
readonly record struct V(byte T, int N)
{
    public static readonly V None = new(0, 0);
    public static V Num(int n) => new(1, n);
    public static V Of(Kind k) => k == Kind.Nobody ? None : new(2, (int)k);
    public static V Yes(bool b) => new(1, b ? 1 : 0);
    public static V Floor(int f) => f == 0 ? None : Num(f);
    public bool True => T == 2 || T == 1 && N != 0;
    public override string ToString() => T == 0 ? "none" : T == 1 ? N.ToString(CultureInfo.InvariantCulture) : ((Kind)N).ToString().ToLowerInvariant();
}

// ───────────────────────────── the language ─────────────────────────────

class Fault : Exception { public int Line, Col; public Fault(int line, int col, string m) : base(m) { Line = line; Col = col; } }

record struct Tok(string S, int Col, char Type);     // Type: w word, n number, o operator

enum Op { Go, Up, Down, Open, Wait, Set, Test, Jump, Top }
delegate V Eval(Lift l);
class Ins { public Op Op; public int Line; public Eval E; public int To; }

class Script
{
    public readonly List<Ins> Code = new();
    public Fault Error;
    public int Size;                                 // lines that do something

    public static readonly string[] Verbs = { "go", "open", "wait", "up", "down", "set", "if", "else", "while", "again" };
    public static readonly string[] Senses = { "call", "want", "aboard", "here", "rider", "floor", "top", "wanted", "load", "heft", "sun", "there" };
    public static readonly string[] Joins = { "and", "or", "not" };
    public static readonly string[] Pads = { "a", "b", "c", "d" };
    public static readonly string[] Kinds = Enum.GetNames<Kind>().Select(k => k.ToLowerInvariant()).ToArray();

    // What each word means. Shown under the editor when the cursor is on it, and in the handbook.
    public static readonly Dictionary<string, string> Help = new()
    {
        ["go"] = "go FLOOR  Travels there, one tick a floor. It will not reconsider on the way.",
        ["open"] = "open  Doors open, everyone gets off and on, doors shut. 2 ticks, plus 1 a person.",
        ["open N"] = "open N  The same, but lets at most N people on. open 0 only lets people off.",
        ["wait"] = "wait  Does nothing for one tick. wait 3 does it for three.",
        ["up"] = "up  One floor up.", ["down"] = "down  One floor down.",
        ["set"] = "set a VALUE  Writes a value on one of four notepads: a, b, c, d.",
        ["if"] = "if CONDITION  Runs the indented lines below when it is true.",
        ["else"] = "else  What to do otherwise. else if CONDITION works too.",
        ["while"] = "while CONDITION  Repeats the indented lines below for as long as it is true.",
        ["again"] = "again  Back to the first line. (This happens at the end anyway.)",
        ["call"] = "call  The floor where someone has waited longest, or none.",
        ["call KIND"] = "call  The floor where someone has waited longest, or none. call lady: only ladies.",
        ["want"] = "want  The floor wanted by whoever got on first, or none.",
        ["want KIND"] = "want  The floor wanted by whoever got on first, or none. want lady: the first lady.",
        ["aboard"] = "aboard  How many people are in the lift.",
        ["aboard KIND"] = "aboard  How many are in the lift. aboard lady: how many of those are ladies.",
        ["here"] = "here  Who is first in the queue on this floor: a kind of guest, or nobody.",
        ["rider"] = "rider  What kind of guest got on first, of those still aboard, or nobody.",
        ["floor"] = "floor  The floor the lift is at.", ["top"] = "top  The number of the top floor.",
        ["wanted"] = "wanted FLOOR  How many people aboard want that floor. wanted floor: this one.",
        ["load"] = "load  The total weight in the lift. Most people weigh 1.",
        ["heft"] = "heft  The weight of whoever is first in the queue here, or 0.",
        ["sun"] = "sun  The floor the sun is shining on, or none.",
        ["there"] = "there FLOOR  1 if that floor exists at the moment, 0 if it does not.",
        ["and"] = "and  True when both sides are.", ["or"] = "or  True when either side is.", ["not"] = "not  True when the rest is not.",
        ["a"] = "a  A notepad. Holds whatever you last set it to, or none.",
        ["none"] = "none  Nothing. No floor. As a condition, none and 0 both count as false.",
        ["nobody"] = "nobody  Nobody. The same as none.",
        ["guest"] = "guest  A person. Weighs 1. No known peculiarities.",
        ["something"] = "something  It presses the call button. Do not open the doors to it.",
        ["colonel"] = "colonel  Changes his mind about his floor on the way.",
        ["lady"] = "lady  Lady Constance does not share a lift. With anyone.",
        ["reflection"] = "reflection  Gives floors as seen in a mirror: top for bottom, and so on.",
        ["inspector"] = "inspector  Follows the last guest you delivered. Will not tell you so.",
        ["vampire"] = "vampire  Must not be in the lift when it is at a sunlit floor.",
        ["twin"] = "twin  One of the Misses Pike. No two of them may ever meet.",
        ["ghost"] = "ghost  Weighs -1. If the load is below 0, the lift only goes up.",
        ["trunk"] = "trunk  Luggage, travelling alone. Weighs 3.",
        ["visitor"] = "visitor  A stout gentleman with a sack. Wants every floor.",
        ["child"] = "child  Awake, and should not be.",
    };

    public bool Uses(int pad) => Code.Any(i => i.Op == Op.Set && i.To == pad);

    readonly string[] lines; readonly HashSet<string> words;
    List<Tok> t; int p, line;

    public Script(IEnumerable<string> src, HashSet<string> allowed)
    {
        lines = src.ToArray(); words = allowed;
        for (int i = 0; i < lines.Length; i++) if (!Blank(lines[i])) Size++;
        try { int i = 0; Block(ref i, 0); Code.Add(new Ins { Op = Op.Top, Line = -1 }); }
        catch (Fault f) { Error = f; }
    }

    static string Strip(string s) { int h = s.IndexOf('#'); return h >= 0 ? s[..h] : s; }
    static bool Blank(string s) => Strip(s).Trim().Length == 0;
    public static int Indent(string s) { int n = 0; foreach (char c in s) if (c == ' ') n++; else break; return n; }

    void Block(ref int i, int indent)
    {
        while (i < lines.Length)
        {
            if (Blank(lines[i])) { i++; continue; }
            int d = Indent(lines[i]);
            if (d < indent) return;
            if (d > indent) throw new Fault(i, d, "This line is indented, but nothing above it asked for that.");
            line = i; t = Lex(Strip(lines[i]), i); p = 0;
            string w = Peek; int at = i;
            if (w == "else") throw new Fault(i, d, "This else has no if above it.");
            if (w == "if")
            {
                var ends = new List<Ins>();
                while (true)
                {
                    p++; var test = new Ins { Op = Op.Test, Line = i, E = Cond() }; End(); Code.Add(test);
                    Body(ref i, d);
                    int e = i; while (e < lines.Length && Blank(lines[e])) e++;
                    bool more = e < lines.Length && Indent(lines[e]) == d && Strip(lines[e]).TrimStart().Split(' ')[0].TrimEnd().ToLowerInvariant() == "else";
                    if (!more) { test.To = Code.Count; break; }
                    var hop = new Ins { Op = Op.Jump, Line = -1 }; Code.Add(hop); ends.Add(hop); test.To = Code.Count;
                    i = e; line = i; t = Lex(Strip(lines[i]), i); p = 0; Need("else"); p++;
                    if (Peek == "if") { Need("if"); continue; }
                    End(); Body(ref i, d); break;
                }
                foreach (var h in ends) h.To = Code.Count;
            }
            else if (w == "while")
            {
                p++; int start = Code.Count; var test = new Ins { Op = Op.Test, Line = at, E = Cond() }; End(); Code.Add(test);
                Body(ref i, d); Code.Add(new Ins { Op = Op.Jump, Line = -1, To = start }); test.To = Code.Count;
            }
            else { Simple(w); i++; }
        }
    }

    void Body(ref int i, int d)
    {
        int head = i++; while (i < lines.Length && Blank(lines[i])) i++;
        if (i >= lines.Length || Indent(lines[i]) <= d) throw new Fault(head, d, "This needs at least one line indented underneath it.");
        Block(ref i, Indent(lines[i]));
        if (i < lines.Length && !Blank(lines[i]) && Indent(lines[i]) > d) throw new Fault(i, Indent(lines[i]), "This indentation matches nothing above it.");
    }

    void Simple(string w)
    {
        if (w == null || t[p].Type != 'w') throw new Fault(line, t[p].Col, "A line starts with an instruction, such as go or open.");
        Need(w); int col = t[p].Col; p++; var ins = new Ins { Line = line };
        switch (w)
        {
            case "go": ins.Op = Op.Go; if (Peek == null) throw new Fault(line, col, "Go where? Try: go call"); ins.E = Sum(); break;
            case "open": ins.Op = Op.Open; if (Peek != null) { if (!words.Contains("open N")) throw new Fault(line, t[p].Col, "Here, open is a line on its own."); ins.E = Sum(); } break;
            case "wait": ins.Op = Op.Wait; if (Peek != null) ins.E = Sum(); break;
            case "up": ins.Op = Op.Up; break;
            case "down": ins.Op = Op.Down; break;
            case "again": ins.Op = Op.Top; break;
            case "set":
                ins.Op = Op.Set; ins.To = Peek == null ? -1 : Array.IndexOf(Pads, Peek);
                if (ins.To < 0) throw new Fault(line, Peek == null ? col : t[p].Col, "Set what? The notepads are a, b, c and d.");
                p++; if (Peek is "=" or "to") p++;
                if (Peek == null) throw new Fault(line, col, "Set it to what? Try: set a want"); ins.E = Sum(); break;
            default: throw new Fault(line, col, Senses.Contains(w) ? $"'{w}' is a thing to ask about, not a thing to do." : $"The lift does not know how to '{w}'.");
        }
        End(); Code.Add(ins);
    }

    string Peek => p < t.Count ? t[p].S : null;
    int Col => p < t.Count ? t[p].Col : t.Count > 0 ? t[^1].Col + t[^1].S.Length : 0;
    void End() { if (p < t.Count) throw new Fault(line, t[p].Col, $"I was finished before '{t[p].S}'."); }
    void Need(string w)
    {
        if (words.Contains(w)) return;
        bool known = Verbs.Contains(w) || Senses.Contains(w) || Joins.Contains(w) || Pads.Contains(w) || Kinds.Contains(w) || w is "+" or "-";
        throw new Fault(line, Col, known ? w == "call" ? "The call wire is down tonight. 'call' knows nothing." : $"'{w}' is a real word, but nobody has taught it to you yet." : $"The lift has never heard of '{w}'.");
    }

    List<Tok> Lex(string s, int ln)
    {
        var r = new List<Tok>(); int i = 0;
        while (i < s.Length)
        {
            char c = s[i];
            if (c is ' ' or '\t' or ':') { i++; continue; }
            int st = i;
            if (char.IsAsciiLetter(c)) { while (i < s.Length && char.IsAsciiLetterOrDigit(s[i])) i++; r.Add(new(s[st..i].ToLowerInvariant(), st, 'w')); }
            else if (char.IsAsciiDigit(c)) { while (i < s.Length && char.IsAsciiDigit(s[i])) i++; if (i - st > 4) throw new Fault(ln, st, "That is a larger number than this hotel needs."); r.Add(new(s[st..i], st, 'n')); }
            else
            {
                string two = i + 1 < s.Length ? s.Substring(i, 2) : "";
                if (two is "<>" or "!=" or "<=" or ">=" or "==") { r.Add(new(two == "!=" ? "<>" : two == "==" ? "=" : two, i, 'o')); i += 2; }
                else if ("=<>+-()".Contains(c)) { r.Add(new(c.ToString(), i, 'o')); i++; }
                else throw new Fault(ln, i, $"The lift does not recognise '{c}'.");
            }
        }
        return r;
    }

    // cond := both { or both }   both := one { and one }   one := not one | sum [ = <> < > <= >= sum ]
    Eval Cond()
    {
        if (Peek == null) throw new Fault(line, Col, "This needs something to decide on.");
        var l = Both(); while (Peek == "or") { Need("or"); p++; var a = l; var b = Both(); l = x => V.Yes(a(x).True | b(x).True); } return l;
    }
    Eval Both() { var l = One(); while (Peek == "and") { Need("and"); p++; var a = l; var b = One(); l = x => V.Yes(a(x).True & b(x).True); } return l; }
    Eval One()
    {
        if (Peek == "not") { Need("not"); p++; var n = One(); return x => V.Yes(!n(x).True); }
        var a = Sum(); string o = Peek;
        if (o is not ("=" or "<>" or "<" or ">" or "<=" or ">=")) return a;
        p++; var b = Sum();
        return x =>
        {
            V l = a(x), r = b(x);
            if (o == "=") return V.Yes(l == r); if (o == "<>") return V.Yes(l != r);
            if (l.T != 1 || r.T != 1) return V.Num(0);
            return V.Yes(o == "<" ? l.N < r.N : o == ">" ? l.N > r.N : o == "<=" ? l.N <= r.N : l.N >= r.N);
        };
    }
    Eval Sum()
    {
        var l = Atom();
        while (Peek is "+" or "-") { string o = Peek; Need(o); p++; var a = l; var b = Atom(); l = x => { V q = a(x), r = b(x); return q.T != 1 || r.T != 1 ? V.None : V.Num(o == "+" ? q.N + r.N : q.N - r.N); }; }
        return l;
    }
    Kind KindArg() { if (Peek != null && words.Contains("open N")) { int k = Array.IndexOf(Kinds, Peek); if (k > 0) { Need(Peek); p++; return (Kind)k; } } return Kind.Nobody; }

    Eval Atom()
    {
        if (Peek == null) throw new Fault(line, Col, "Something is missing at the end of this line.");
        var k = t[p];
        if (k.Type == 'n') { p++; int n = int.Parse(k.S, CultureInfo.InvariantCulture); return _ => V.Num(n); }
        if (k.S == "(") { p++; var e = Cond(); if (Peek != ")") throw new Fault(line, Col, "There is a ( here that never closes."); p++; return e; }
        if (k.S == "-") { Need("-"); p++; var e = Atom(); return x => e(x) is { T: 1 } v ? V.Num(-v.N) : V.None; }
        if (k.Type == 'o') throw new Fault(line, k.Col, $"I expected a value here, not '{k.S}'.");
        if (k.S is "none" or "nobody") { p++; return _ => V.None; }
        Need(k.S); p++;
        int pad = Array.IndexOf(Pads, k.S); if (pad >= 0) return x => x.Pads[pad];
        int kind = Array.IndexOf(Kinds, k.S); if (kind > 0) { var v = V.Of((Kind)kind); return _ => v; }
        switch (k.S)
        {
            case "call": { var g = KindArg(); return x => V.Floor(x.W.Call(g)); }
            case "want": { var g = KindArg(); return x => V.Floor(x.W.Want(g)); }
            case "aboard": { var g = KindArg(); return x => V.Num(g == Kind.Nobody ? x.W.Riders.Count : x.W.Riders.Count(r => r.Kind == g)); }
            case "here": return x => V.Of(x.W.Here);
            case "rider": return x => x.W.Riders.Count == 0 ? V.None : V.Of(x.W.Riders[0].Kind);
            case "floor": return x => V.Num(x.W.Floor);
            case "top": return x => V.Num(x.W.Top);
            case "load": return x => V.Num(x.W.Load);
            case "heft": return x => V.Num(x.W.HereGuest?.Weight ?? 0);
            case "sun": return x => V.Floor(x.W.Sun);
            case "wanted": { if (Peek == null || t[p].S is ")" or "and" or "or") throw new Fault(line, Col, "wanted which floor? Try: wanted floor"); var f = Atom(); return x => V.Num(f(x) is { T: 1 } v ? x.W.Wanted(v.N) : 0); }
            case "there": { if (Peek == null || t[p].S is ")" or "and" or "or") throw new Fault(line, Col, "there which floor? Try: there 6"); var f = Atom(); return x => V.Yes(f(x) is { T: 1 } v && x.W.There(v.N)); }
        }
        throw new Fault(line, k.Col, $"'{k.S}' is a thing to do, not a thing to ask about.");
    }
}

// ───────────────────────────── the hotel ─────────────────────────────

class Person
{
    public Kind Kind; public int From, To, At, Leaves = int.MaxValue, Boarded = -1, Id;
    public List<(int after, int to)> Minds;          // the colonel's second thoughts
    public List<int> Round;                          // the visitor's floors
    public bool Seen;
    public int Weight => Kind switch { Kind.Ghost => -1, Kind.Trunk => 3, Kind.Visitor => 1 + Round.Count, _ => 1 };
}

// A night is one test: who turns up, when, and what the building is doing.
//   "0 guest 3>7"          arrives at tick 0 on floor 3, wants 7
//   "0 colonel 1>8 2=5"    two ticks after boarding he decides on 5
//   "0 child 3 ~20"        there from tick 0 until tick 20
//   "sun 4 9/5+2"          floor 4 is sunlit for 5 ticks in every 9, shifted by 2
//   "gone 6 12/8+0"        floor 6 is missing for 8 ticks in every 12
//   "start 4"              where the lift begins
class Night
{
    public readonly List<Person> People = new(); public int Start = 1;
    public (int floor, int period, int on, int shift) Sun, Gone;
    public Night(string spec)
    {
        foreach (var raw in spec.Split(','))
        {
            var w = raw.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries); if (w.Length == 0) continue;
            if (w[0] == "start") { Start = int.Parse(w[1]); continue; }
            if (w[0] is "sun" or "gone") { var q = w[2].Split('/', '+').Select(int.Parse).ToArray(); var c = (int.Parse(w[1]), q[0], q[1], q[2]); if (w[0] == "sun") Sun = c; else Gone = c; continue; }
            var g = new Person { At = int.Parse(w[0]), Kind = Enum.Parse<Kind>(w[1], true), Id = People.Count };
            var f = w[2].Split('>'); g.From = int.Parse(f[0]); if (f.Length > 1) g.To = int.Parse(f[1]);
            for (int i = 3; i < w.Length; i++)
                if (w[i][0] == '~') g.Leaves = int.Parse(w[i][1..]);
                else { var m = w[i].Split('='); (g.Minds ??= new()).Add((int.Parse(m[0]), int.Parse(m[1]))); }
            if (g.Kind == Kind.Visitor) { g.Round = Enumerable.Range(1, g.From - 1).ToList(); g.To = 1; }
            People.Add(g);
        }
    }
}

class World
{
    public readonly int Top, Dawn, Seats, Cable; public readonly bool Ring;
    public int Tick, Floor, From, Power, LastDrop, Delivered, Total;
    public readonly List<Person> Riders = new(); public readonly List<Person>[] Landing;
    readonly List<Person> later; readonly Night night;
    public string Incident; public bool Won, DoorsOpen;
    public Person Mover; public int MoverDir;        // who crossed the threshold this tick, for the animation
    public bool Over => Won || Incident != null;

    public World(Level l, int n)
    {
        night = new Night(l.Nights[n]); Top = l.Top; Dawn = l.Dawn; Seats = l.Seats; Cable = l.Cable; Ring = l.Ring;
        Landing = new List<Person>[Top + 2]; for (int i = 0; i < Landing.Length; i++) Landing[i] = new();
        later = night.People; Floor = From = night.Start; Total = later.Count(Counts); Arrive();
        foreach (var s in Landing[Floor]) if (s.Kind == Kind.Something) s.Seen = true;
    }
    static bool Counts(Person p) => p.Kind is not (Kind.Something or Kind.Child);
    static bool In((int floor, int period, int on, int shift) c, int t) => c.floor != 0 && (t + c.shift) % c.period < c.on;

    public int Sun => In(night.Sun, Tick) ? night.Sun.floor : 0;
    public int SunFloor => night.Sun.floor;
    public int GoneFloor => night.Gone.floor;
    public bool There(int f) => f >= 1 && f <= Top && !(f == night.Gone.floor && In(night.Gone, Tick));
    public int Load => Riders.Sum(r => r.Weight);
    public Person HereGuest => There(Floor) && Landing[Floor].Count > 0 ? Landing[Floor][0] : null;
    public Kind Here => HereGuest?.Kind ?? Kind.Nobody;

    // What a guest says out loud, which is not always what is true.
    public int Says(Person p) => p.Kind switch { Kind.Inspector => 0, Kind.Reflection => Top + 1 - p.To, _ => p.To };
    public int Want(Kind k) { foreach (var r in Riders) if (k == Kind.Nobody || r.Kind == k) return Says(r); return 0; }
    public int Wanted(int f) => Riders.Count(r => r.Round != null ? r.Round.Count > 0 ? r.Round.Contains(f) : f == r.To : Says(r) == f);
    public int Call(Kind k)
    {
        Person best = null;
        for (int f = 1; f <= Top; f++) foreach (var p in Landing[f])
            if (p.Kind != Kind.Child && (k == Kind.Nobody || p.Kind == k) && (best == null || p.At < best.At || p.At == best.At && p.Id < best.Id)) best = p;
        return best?.From ?? 0;
    }

    // Nothing that would end the night turns up on a landing the lift is already at. You get to look first.
    bool Rude(Person p) => p.From == Floor && Tick > 0 && p.Kind is (Kind.Something or Kind.Child or Kind.Twin);

    void Arrive()
    {
        for (int i = 0; i < later.Count; i++) if (later[i].At <= Tick && !Rude(later[i])) { Landing[later[i].From].Add(later[i]); later.RemoveAt(i--); }
        foreach (var l in Landing) l.RemoveAll(p => p.Leaves <= Tick);
    }

    // One tick of the clock. dir is how the lift moves during it.
    public void Pass(int dir)
    {
        From = Floor;
        if (dir != 0)
        {
            int load = Load;
            if (dir < 0 && load < 0) dir = 1; else Power += dir > 0 ? Math.Max(0, 1 + load) : 1;
            int to = Floor + dir;
            if (Ring) to = to > Top ? 1 : to < 1 ? Top : to;
            if (to > Top) { Incident = load < 0 ? "The load was below nothing, so the lift fell up. It left through the roof at 2 a.m." : "The lift was told to go up from the top floor. It did as it was told."; return; }
            if (to < 1) { Incident = "The lift was told to go down from the lobby. There is a cellar now."; return; }
            Floor = to;
        }
        if (Sun == Floor && Riders.Any(r => r.Kind == Kind.Vampire)) { Incident = $"The lift was at floor {Floor} while the sun was on it. The vampire is now mostly in the carpet."; return; }
        foreach (var r in Riders) if (r.Minds != null) foreach (var (after, to) in r.Minds) if (Tick + 1 - r.Boarded == after) r.To = to;
        for (int f = 1; f <= Top; f++) Landing[f].RemoveAll(p => p.Kind == Kind.Something && p.Seen);
        foreach (var s in Landing[Floor]) if (s.Kind == Kind.Something) s.Seen = true;
        Tick++; Arrive();
        if (Tick >= Dawn && !Won) Incident = $"Dawn. {Total - Delivered} of {Total} {(Total == 1 ? "guest" : "guests")} still not where they asked to be.";
    }

    public void Opening()
    {
        if (!There(Floor)) { Incident = $"The doors opened on floor {Floor}, which was not there. Somebody stepped out to look."; return; }
        DoorsOpen = true; Mind();
    }
    void Mind()
    {
        if (Landing[Floor].Any(p => p.Kind == Kind.Something)) Incident = $"The doors opened on floor {Floor}. It got in. We do not yet know what it wants.";
        else if (Landing[Floor].Any(p => p.Kind == Kind.Child) && Riders.Any(r => r.Kind == Kind.Visitor)) Incident = $"A child on floor {Floor} saw him. There are going to be questions, for years.";
        else if (Riders.Count(r => r.Kind == Kind.Twin) + Landing[Floor].Count(r => r.Kind == Kind.Twin) > 1 && Riders.Any(r => r.Kind == Kind.Twin)) Incident = $"Two of the Misses Pike have met, at floor {Floor}. The east wing is closed until further notice.";
    }

    // One person off, or else one person on. False when there is nobody left to move.
    public bool Exchange(ref int room)
    {
        Mover = null; Mind(); if (Incident != null) return true;
        foreach (var r in Riders)
        {
            if (r.Round != null)
            {
                if (!r.Round.Remove(Floor)) { if (r.Round.Count > 0 || Floor != r.To) continue; }
                else { r.To = r.Round.Count > 0 ? r.Round[0] : Top; Mover = r; MoverDir = 0; return true; }
            }
            else if (r.To != Floor) continue;
            Riders.Remove(r); Mover = r; MoverDir = -1; Delivered++;
            if (r.Kind != Kind.Inspector) LastDrop = Floor;
            if (Delivered == Total) Won = true;
            return true;
        }
        if (room <= 0 || Riders.Count >= Seats || Landing[Floor].Count == 0) return false;
        var g = Landing[Floor][0]; if (g.Kind == Kind.Child) return false;
        Landing[Floor].RemoveAt(0); Riders.Add(g); room--; g.Boarded = Tick; Mover = g; MoverDir = 1;
        if (g.Kind == Kind.Inspector) g.To = LastDrop == 0 ? 1 : LastDrop;
        if (Riders.Count > 1 && Riders.Any(r => r.Kind == Kind.Lady)) Incident = "Lady Constance found herself sharing a lift. She has written to the owners. All of them. Including the dead ones.";
        else if (Load > Cable) Incident = $"The cable is rated for {Cable} and the load was {Load}. The cable was very clear about this.";
        else Mind();
        return true;
    }
}

// Runs a script in a world, one small step at a time.
class Lift
{
    public readonly World W; public readonly Script S; public readonly V[] Pads = new V[4];
    public int Steps, Line = -1; public V Tested; public bool Ticked;
    int pc, target, left, room, thoughts, topTick = -1; Op doing; int stage;   // stage 0: ready for the next line

    public Lift(World w, Script s) { W = w; S = s; }
    public bool Busy => stage != 0;
    public bool Testing { get; private set; }        // the last step decided something, and Tested is the answer
    public int Peek { get { int i = pc, n = 0; while (S.Code[i].Op == Op.Jump && n++ < 99) i = S.Code[i].To; return S.Code[i].Op == Op.Top ? S.Code[0].Line : S.Code[i].Line; } }   // the next line to run

    // One step: either a line that takes no time, or one tick of a line that does.
    public void Step()
    {
        if (W.Over) return;
        Steps++; Ticked = Testing = false; W.Mover = null; W.From = W.Floor;
        if (stage == 0) Begin();
        if (stage != 0) { Ticked = true; Carry(); thoughts = 0; }
        else if (++thoughts > 3000) W.Incident = "The lift went round and round this line without any time passing. It needs a wait.";
    }

    void Begin()
    {
        while (S.Code[pc].Op == Op.Jump) pc = S.Code[pc].To;
        var i = S.Code[pc]; if (i.Line >= 0) Line = i.Line; pc++;
        V v = i.E?.Invoke(this) ?? V.None; doing = i.Op;
        switch (i.Op)
        {
            case Op.Test: Tested = v; Testing = true; if (!v.True) pc = i.To; break;
            case Op.Set: Pads[i.To] = v; break;
            case Op.Go:
                if (v.T != 1) { doing = Op.Wait; left = 1; stage = 1; }          // nowhere to go: stand still a moment
                else if (v.N < 1 || v.N > W.Top) W.Incident = $"The lift was sent to floor {v.N}. The hotel has {W.Top}. It has gone to look for it.";
                else { target = v.N; stage = W.Floor == target ? 0 : 1; }
                break;
            case Op.Up or Op.Down: stage = 1; break;
            case Op.Wait: left = i.E == null ? 1 : v.T == 1 ? v.N : 0; stage = left > 0 ? 1 : 0; break;
            case Op.Open: room = i.E == null ? 99 : v.T == 1 ? v.N : 0; stage = 1; break;
            case Op.Top: pc = 0; if (topTick == W.Tick) { doing = Op.Wait; left = 1; stage = 1; } topTick = W.Tick; break;
        }
    }

    void Carry()
    {
        switch (doing)
        {
            case Op.Up: W.Pass(1); stage = 0; break;
            case Op.Down: W.Pass(-1); stage = 0; break;
            case Op.Wait: W.Pass(0); if (--left <= 0) stage = 0; break;
            case Op.Go: W.Pass(Math.Sign(target - W.Floor)); if (W.Floor == target) stage = 0; break;
            case Op.Open:
                if (stage == 1) { W.Opening(); if (W.Incident == null) { W.Pass(0); stage = 2; } }
                else if (W.Exchange(ref room)) { if (!W.Over) W.Pass(0); else if (W.Won) W.Tick++; }
                else { W.DoorsOpen = false; W.Pass(0); stage = 0; }
                break;
        }
    }

    public static Lift Play(Level l, int night, Script s, int steps = int.MaxValue) { var r = new Lift(new World(l, night), s); while (!r.W.Over && r.Steps < steps) r.Step(); return r; }
}

record struct Score(int Time, int Lines, int Power);
class Verdict
{
    public bool Passed; public int BadNight = -1; public Lift Bad; public Score Score; public Lift[] Runs;
    public static Verdict Of(Level l, Script s)
    {
        var v = new Verdict { Runs = new Lift[l.Nights.Length] }; int time = 0, power = 0;
        for (int n = 0; n < l.Nights.Length; n++)
        {
            var r = v.Runs[n] = Lift.Play(l, n, s); time += r.W.Tick; power += r.W.Power;
            if (!r.W.Won && v.Bad == null) { v.Bad = r; v.BadNight = n; }
        }
        v.Passed = v.Bad == null; v.Score = new(time, s.Size, power); return v;
    }
}

// ───────────────────────────── the levels ─────────────────────────────

class Level
{
    public int No; public string Id, Name, Brief, After, Hint1, Hint2, Starter = "";
    public int Top = 8, Dawn = 100, Seats = 4, Cable = 99; public bool Ring;
    public string[] New = { }, Banned = { }, Nights; public Kind[] Cast = { Kind.Guest };
    public Score House;                              // the best of each that a real program has managed; not one program

    public HashSet<string> Words => new(Levels.All.Where(l => l.No <= No).SelectMany(l => l.New).Except(Banned));

    public static readonly string[] Names = { "", "Lobby", "Dining Room", "Billiards", "Conservatory", "Long Gallery", "Linen", "East Wing", "Observatory", "Attics" };
}

static class Levels
{
    public static readonly Level[] All =
    {
        new() { Id = "first-night", Name = "First Night", Top = 5, Dawn = 70,
            House = new(120, 4, 60),
            New = new[] { "go", "open", "call", "want", "none", "nobody", "guest" },
            Brief = """
                Welcome to the Hotel Paternoster. You are the new lift operator. The last one is still in the building, but not in a way that helps.

                The lift is worked by a written program. When it reaches the last line it starts again from the first, for ever.

                `go call` takes the lift to whoever has waited longest. `open` lets people on and off. `want` is the floor they ask for.

                Finish the program. Get everybody home before dawn.
                """,
            Starter = "go call\nopen\n",
            Hint1 = "They are in the lift now, and they want something. There is a word for the floor they want.",
            Hint2 = "Four lines. Go to the call, open, go to what they want, open.",
            After = "Three nights and nobody lost. Management had a cake ready in case, and one in case not.",
            Nights = new[] { "0 guest 3>1, 9 guest 2>5, 20 guest 5>2", "0 guest 1>4, 12 guest 4>1, 14 guest 3>5, 30 guest 2>1", "0 guest 5>1, 5 guest 1>5, 11 guest 4>2, 40 guest 1>3" } },

        new() { Id = "dinner", Name = "Dinner Is Served", Top = 7, Dawn = 66,
            House = new(153, 5, 137),
            New = new[] { "while", "aboard" },
            Brief = """
                They come down together and they go up together. The lift holds four.

                `open` already lets on as many as will fit. Your old program then takes the first one home and forgets the others are standing there. They have mentioned it.

                `aboard` is the number of people in the lift. `while` repeats the lines indented beneath it for as long as something is true, and any number except 0 is true.
                """,
            Hint1 = "Fill the lift once, then keep delivering until it is empty.",
            Hint2 = "`while aboard`, and beneath it the two lines that deliver one person.",
            After = "The soup was still warm. This has not happened since 1911 and the chef is suspicious.",
            Nights = new[] { "0 guest 1>4, 0 guest 1>6, 0 guest 1>7, 0 guest 1>4, 0 guest 1>5, 0 guest 1>5, 0 guest 1>7",
                "0 guest 7>2, 0 guest 7>2, 0 guest 7>1, 0 guest 7>1, 3 guest 1>5, 3 guest 1>5, 3 guest 1>6, 10 guest 6>3",
                "0 guest 4>1, 0 guest 4>2, 0 guest 4>1, 8 guest 1>7, 8 guest 1>7, 8 guest 1>6, 8 guest 1>6, 9 guest 1>3, 30 guest 7>5" } },

        new() { Id = "something", Name = "Something Is Calling", Top = 8, Dawn = 84,
            House = new(136, 6, 97),
            New = new[] { "if", "else", "wait", "here", "something", "=", "<>" }, Cast = new[] { Kind.Guest, Kind.Something },
            Brief = """
                Some of the calls are not from guests. We do not discuss what they are from.

                It presses the button, and it waits. If the lift arrives and the doors stay shut, it loses interest after a moment. If the doors open, it does not.

                `here` is whoever is first in the queue on this floor: `guest`, `something`, or `nobody`. You can compare things with `=` and with `<>`, which means "is not".
                """,
            Hint1 = "You can look through the grille before you open. Decide what to do once you have arrived.",
            Hint2 = "`if here <> something`, and beneath it everything that involves opening a door.",
            After = "You looked through the grille and did not open. It looked back. Very few people get that far in the manual.",
            Nights = new[] { "0 guest 2>6, 0 guest 2>8, 4 something 7, 25 guest 8>1, 26 something 3, 27 guest 5>1",
                "0 something 5, 1 guest 1>5, 1 guest 1>8, 20 something 2, 22 guest 7>3, 40 something 8",
                "0 something 1, 0 guest 8>1, 0 guest 8>2, 0 guest 8>4, 15 something 3, 16 something 6, 24 guest 4>7, 24 guest 4>8" } },

        new() { Id = "colonel", Name = "The Colonel's Second Thoughts", Top = 9, Dawn = 56,
            House = new(129, 8, 71),
            New = new[] { "up", "down", "floor", "<", ">", "<=", ">=", "colonel" }, Cast = new[] { Kind.Guest, Kind.Colonel },
            Brief = """
                Colonel Batterby knows exactly which floor he wants. Then the lift moves, and he remembers something he left somewhere else.

                `go` picks a floor and commits to it. It is too well brought up to change direction halfway.

                `up` and `down` move one floor at a time, which leaves you a moment to ask again. `floor` is where the lift is, and `<` and `>` do what you hope.
                """,
            Hint1 = "Do not travel to what he wants. Travel one floor towards it, then ask him again.",
            Hint2 = "`while aboard`: if want is above the floor, up. Else if it is below, down. Else you are there.",
            After = "The Colonel says it is the finest lift he has ever been in, and also that it is a boat.",
            Nights = new[] { "0 colonel 1>9 2=2, 18 colonel 8>1 3=9 5=7, 30 guest 7>3, 30 guest 7>1",
                "0 guest 3>1, 0 colonel 9>1 3=8 5=9, 18 colonel 5>9 1=1 3=4, 34 colonel 4>9 2=3",
                "0 colonel 5>1 2=9 4=5, 14 colonel 2>9 3=1, 30 guest 1>6, 30 colonel 1>9 7=6" } },

        new() { Id = "storm", Name = "The Wire Is Down", Top = 8, Dawn = 78,
            House = new(137, 6, 92),
            New = new[] { "wanted", "top", "and", "or", "not" }, Banned = new[] { "call" },
            Brief = """
                Lightning has taken out the call buttons. Guests are waiting on the landings and nobody can tell you where, or how many, or in one case since when.

                The word `call` will not work tonight. You will have to go and look.

                `top` is the number of the top floor. `wanted floor` is how many people aboard want the floor you are at. `and`, `or` and `not` join questions together.
                """,
            Hint1 = "All the way up, then all the way down, like a real lift. At each floor, is there a reason to stop?",
            Hint2 = "`while floor < top`: go up one, then `if here or wanted floor`, open. Then the same thing coming down.",
            After = "The engineer has found the fault. The wire was never connected to anything. It has been this way for years.",
            Nights = new[] { "0 guest 3>8, 0 guest 5>8, 0 guest 6>2, 10 guest 7>1, 12 guest 2>4",
                "0 guest 8>1, 0 guest 7>1, 0 guest 4>6, 0 guest 2>7, 20 guest 5>1, 25 guest 1>3",
                "0 guest 2>3, 0 guest 3>4, 0 guest 4>5, 0 guest 5>6, 16 guest 7>2, 16 guest 6>1, 24 guest 1>8" } },

        new() { Id = "lady", Name = "Lady Constance", Top = 8, Dawn = 88,
            House = new(187, 6, 136),
            New = new[] { "open N", "lady" }, Cast = new[] { Kind.Guest, Kind.Lady },
            Brief = """
                Lady Constance does not share. Not the lift, not the landing if she can help it, and not the reason.

                `open 1` lets at most one person on. `open 0` lets nobody on, and only allows people off.

                `aboard`, `call` and `want` will now take a kind of guest, if you give them one: `aboard lady` is how many ladies are in the lift. The answer had better be all of them.
                """,
            Hint1 = "Take people on one at a time, and look at who is next before each one. When delivering, let nobody on.",
            Hint2 = "At the call: if here = lady, open 1. Otherwise, while here = guest and there is room, open 1. Then deliver with open 0.",
            After = "Lady Constance has left you a tip. It is about your posture.",
            Nights = new[] { "0 guest 1>5, 0 guest 1>7, 0 lady 1>8, 0 guest 1>3, 20 lady 8>2",
                "0 lady 4>1, 0 guest 4>8, 0 guest 4>8, 0 guest 4>7, 5 guest 1>6, 5 guest 1>7, 5 lady 1>2",
                "0 guest 8>1, 0 guest 8>1, 0 guest 8>2, 0 lady 8>4, 2 lady 2>8, 30 guest 4>6, 30 guest 4>6" } },

        new() { Id = "reflection", Name = "Mr Rorrim", Top = 9, Dawn = 78,
            House = new(159, 8, 170),
            New = new[] { "+", "-", "rider", "reflection" }, Cast = new[] { Kind.Guest, Kind.Reflection },
            Brief = """
                Mr Rorrim checked out in 1926. His reflection did not.

                It is a courteous guest, but it asks for floors the way a mirror would. When it says the top floor it means the bottom, when it says the second from the top it means the second from the bottom, and it will not be told.

                `rider` is what kind of guest got on first. `want` is where that same guest asks for. You can add with `+` and subtract with `-`.
                """,
            Hint1 = "On nine floors, what it says and what it means always add up to the same number.",
            Hint2 = "If rider = reflection, the floor it means is top + 1 - want.",
            After = "It has left a review. It is five stars, and it is written on the inside of the glass.",
            Nights = new[] { "0 reflection 1>8, 0 guest 1>6, 0 guest 1>9, 20 reflection 9>3, 20 reflection 9>1",
                "0 guest 5>9, 0 reflection 5>2, 0 guest 5>1, 9 reflection 2>9, 9 guest 2>7, 9 reflection 2>5",
                "0 reflection 9>1, 0 reflection 9>2, 0 guest 9>4, 0 reflection 9>7, 20 guest 1>9, 20 reflection 1>7" } },

        new() { Id = "inspector", Name = "Inspector Crome Is Following Someone", Top = 8, Dawn = 104,
            House = new(214, 6, 165),
            New = new[] { "set", "a", "b", "c", "d", "inspector" }, Cast = new[] { Kind.Guest, Kind.Inspector },
            Brief = """
                Inspector Crome is tailing a suspect. He will not say who, but it is always the last guest you delivered, and he always wants the floor you left them on.

                He will not tell the lift either. Ask what he wants and the answer is `none`. He taps his nose.

                You have four notepads, called `a`, `b`, `c` and `d`. `set a want` writes a floor on the first one, and `go a` reads it back later.
                """,
            Hint1 = "Every time you deliver a guest, write down where. Then the Inspector's floor is already in your pocket.",
            Hint2 = "Take one person at a time. Unless the rider is the inspector, set a want. Either way, go a.",
            After = "Inspector Crome has solved the case. It was the last lift operator. He asks you not to look up.",
            Nights = new[] { "0 guest 1>6, 1 inspector 3, 2 guest 8>2, 3 inspector 5",
                "0 guest 4>8, 1 inspector 1, 2 inspector 2, 3 guest 7>1, 4 guest 3>5, 5 inspector 8",
                "0 guest 7>3, 0 guest 7>5, 1 guest 2>8, 2 inspector 1, 40 guest 5>1, 41 inspector 6" } },

        new() { Id = "vampire", Name = "It Is Always Noon in the Conservatory", Top = 8, Dawn = 100,
            House = new(141, 9, 80),
            New = new[] { "sun", "vampire" }, Cast = new[] { Kind.Guest, Kind.Vampire },
            Brief = """
                The sun does not set in the Conservatory. It goes behind a cloud now and then. This is at three in the morning, and we have stopped writing to the council about it.

                The Count and his family must not be in the lift when it is at a floor with the sun on it. Not even passing.

                `sun` is the floor the sun is on, or `none`. If it is `none` when you set off, you have time to move one floor. The sun has wandered to other floors before.
                """,
            Hint1 = "Go one floor at a time, as you did for the Colonel. Before each move, look at the floor you are about to enter.",
            Hint2 = "Going up: `while sun = floor + 1`, wait. Then up. Coming down it is floor - 1.",
            After = "The Count sends his thanks and a bottle of red. We have had it tested. It is wine. He seems embarrassed.",
            Nights = new[] { "sun 4 11/7+0, 0 vampire 1>7, 0 guest 1>3, 22 vampire 8>2, 40 guest 3>6",
                "sun 5 9/6+3, 0 vampire 8>1, 0 vampire 8>2, 1 guest 2>7, 2 vampire 3>8",
                "sun 3 13/9+2, 0 guest 6>1, 1 vampire 2>5, 2 vampire 7>1, 3 vampire 1>4" } },

        new() { Id = "twins", Name = "The Misses Pike", Top = 8, Dawn = 92,
            House = new(184, 6, 141),
            New = new[] { "twin" }, Cast = new[] { Kind.Guest, Kind.Twin },
            Brief = """
                There are several Misses Pike and they are all twins. In 1923 two of them met on the stairs. There used to be more stairs.

                No two may ever be in the lift together, and the doors must not open on a landing where one is waiting while another is aboard.

                It is a busy night. If you take people one at a time, you will still be doing it at dawn.
                """,
            Hint1 = "Up and down, like the night of the storm. Now there is also a reason not to stop.",
            Hint2 = "Stop if someone here or aboard needs it, but not if (here = twin and aboard twin).",
            After = "The Misses Pike each asked, separately, whether the others had been seen. You said no. Good.",
            Nights = new[] { "0 twin 1>6, 0 guest 2>7, 0 guest 3>7, 1 twin 4>8, 1 guest 5>8, 14 guest 8>1, 14 guest 8>3, 15 twin 7>2, 15 guest 6>1",
                "0 guest 8>4, 0 guest 8>1, 0 twin 6>1, 1 twin 5>2, 1 guest 4>2, 2 guest 1>8, 2 guest 1>7, 3 guest 2>8, 20 twin 3>7",
                "0 guest 2>4, 0 guest 2>8, 0 twin 3>8, 0 twin 5>7, 6 guest 4>6, 6 guest 7>1, 7 guest 8>2, 7 guest 8>1, 9 twin 6>1" } },

        new() { Id = "ghost", Name = "Less Than Nothing", Top = 8, Dawn = 92,
            House = new(178, 11, 139),
            New = new[] { "load", "ghost" }, Cast = new[] { Kind.Guest, Kind.Ghost },
            Brief = """
                A guest weighs 1. A ghost weighs -1. This was measured by Professor Tull, who is now able to measure it again whenever he likes.

                If everyone in the lift together weighs less than nothing, the lift can only go up. Tell it to go down and it will go up anyway, politely, until it runs out of hotel.

                `load` is the total weight in the lift. `call ghost` finds a waiting ghost, and `want ghost` is where the first ghost aboard wishes to go.
                """,
            Hint1 = "You need ballast. A living guest will do, and does not have to know.",
            Hint2 = "Keep one guest in the lift until no ghosts are calling. Fetch and deliver the ghosts one by one around them.",
            After = "One guest complained of having been driven around the hotel for an hour with something cold. We have upgraded them.",
            Nights = new[] { "0 guest 2>5, 0 ghost 7>1, 1 ghost 8>3, 2 ghost 1>6",
                "0 guest 6>1, 0 ghost 8>2, 2 ghost 4>1, 3 ghost 3>7, 30 guest 1>4",
                "0 ghost 5>1, 1 ghost 6>2, 2 guest 1>8, 2 guest 3>8, 6 ghost 7>4" } },

        new() { Id = "missing", Name = "The Sixth Floor, On and Off", Top = 8, Dawn = 76,
            House = new(166, 8, 127),
            New = new[] { "there" }, Cast = new[] { Kind.Guest },
            Brief = """
                The sixth floor is not always there. The guests on it say they notice nothing, except that for some of the evening there is no lift.

                You can pass the gap safely. You must not open the doors into it. While the floor is away, `here` is `nobody`, since there is no here.

                `there 6` is true when floor 6 exists. `there floor` asks about wherever you are. It can be gone for a long time, and the other guests are not going to wait while you stand and look at it.
                """,
            Hint1 = "Do not wait for it. Carry on serving the others, and try again each time you pass.",
            Hint2 = "Up and down, as in the storm. Stop if there is a reason to, and there floor.",
            After = "Housekeeping reports that when the sixth floor came back, all the beds were made. Nobody on staff did this.",
            Nights = new[] { "gone 6 26/19+0, 0 guest 1>6, 0 guest 2>7, 1 guest 6>1, 3 guest 8>2, 8 guest 7>3, 9 guest 3>8, 12 guest 5>1",
                "gone 6 23/16+4, 0 guest 6>8, 0 guest 6>2, 0 guest 1>5, 5 guest 8>1, 5 guest 8>6, 7 guest 4>7, 14 guest 2>4",
                "gone 6 31/22+0, 0 guest 3>6, 0 guest 4>6, 1 guest 1>8, 2 guest 7>1, 2 guest 5>2, 10 guest 8>4, 20 guest 1>3" } },

        new() { Id = "luggage", Name = "The Countess Travels Light", Top = 7, Dawn = 72, Seats = 6, Cable = 4,
            House = new(174, 6, 155),
            New = new[] { "heft", "trunk" }, Cast = new[] { Kind.Guest, Kind.Trunk },
            Brief = """
                The Countess has arrived. She is staying one night. Her trunks have been arriving since Tuesday.

                There is room in the lift for six, but the cable will bear a weight of 4. A trunk weighs 3. A trunk also knows where it is going, and we would rather you did not ask.

                `heft` is the weight of whoever is first in the queue here. `load` is what you are already carrying.
                """,
            Hint1 = "Before you let the next one on, add it up.",
            Hint2 = "While here and load + heft <= 4, open 1. Then deliver with open 0.",
            After = "All the trunks are in the right rooms. One of them has rung down for breakfast.",
            Nights = new[] { "0 trunk 1>6, 0 guest 1>7, 0 trunk 1>6, 0 trunk 1>5, 0 guest 1>5",
                "0 guest 1>3, 0 guest 1>3, 0 guest 1>4, 0 trunk 1>7, 10 trunk 7>2, 10 guest 7>1, 11 guest 4>1",
                "0 trunk 5>1, 0 guest 5>2, 0 guest 5>1, 0 guest 5>1, 0 guest 5>3, 0 trunk 5>7, 30 guest 7>4" } },

        new() { Id = "ring", Name = "The Paternoster", Top = 9, Dawn = 62, Ring = true,
            House = new(140, 10, 89),
            New = new string[] { }, Cast = new[] { Kind.Guest },
            Brief = """
                Something has slipped. Tonight the attics are directly below the lobby. If you go `up` from the top floor you arrive at the bottom, and `down` from the bottom brings you to the top.

                `go` has not been told. It still takes the old way round, which works, and is too slow.

                On nine floors, no journey needs to be longer than four. There is nothing new to learn tonight. You already have everything we have.
                """,
            Hint1 = "Work out how many floors up it is. If that comes out negative, add the size of the hotel. If it is more than half the hotel, down is quicker.",
            Hint2 = "Put the target in a (want if anyone is aboard, else call). Set b to a - floor. If b < 0, add top. Then b = 0 means open, b + b > top means down, anything else means up.",
            After = "The architect was asked about this once. He said that a hotel is a loop you pay for.",
            Nights = new[] { "0 guest 9>1, 0 guest 9>2, 6 guest 2>8, 10 guest 8>3, 24 guest 1>9",
                "start 5, 0 guest 1>8, 3 guest 8>2, 3 guest 9>2, 16 guest 7>1, 20 guest 3>8",
                "0 guest 7>2, 1 guest 3>9, 8 guest 9>3, 9 guest 4>8, 22 guest 1>7" } },

        new() { Id = "full-house", Name = "Full House", Top = 9, Dawn = 200, Seats = 6, Cable = 4,
            House = new(379, 15, 190),
            New = new string[] { }, Cast = new[] { Kind.Guest, Kind.Something, Kind.Colonel, Kind.Lady, Kind.Reflection, Kind.Inspector, Kind.Vampire, Kind.Twin, Kind.Ghost, Kind.Trunk },
            Brief = """
                It is the anniversary. Everyone who has ever stayed here is staying here.

                All of the rules apply: the sun, the missing floor, the cable, the Misses Pike. The Inspector is following someone. The ghosts are all going up tonight, and will not say why.

                There is no hurry. Dawn is a long way off, and we have asked it to wait. Do it carefully, and do it once.
                """,
            Hint1 = "One guest at a time satisfies nearly everybody at once. Write their floor on a notepad, and correct it if they are not to be trusted.",
            Hint2 = "Travel floor by floor and work the target out again at every step. Look before each step for the sun, and before opening for the floor. If here = something, do nothing.",
            After = "Everyone is where they asked to be. The owners would like to offer you the position permanently. You will find you have already signed.",
            Nights = new[] { "sun 4 11/6+0, gone 6 15/9+0, 0 guest 1>7, 1 inspector 3, 2 vampire 2>8, 3 something 5, 4 reflection 9>2, 5 ghost 1>9, 6 trunk 8>3, 60 lady 6>1",
                "sun 5 9/6+2, gone 7 19/12+3, 0 colonel 1>9 3=2, 1 twin 3>8, 2 twin 9>1, 3 reflection 7>4, 4 inspector 1, 5 vampire 8>3, 6 something 2, 7 ghost 4>7",
                "sun 3 13/8+5, gone 8 17/10+0, 0 lady 5>8, 0 trunk 5>1, 0 trunk 5>9, 2 something 9, 3 vampire 1>6, 4 vampire 7>2, 5 inspector 4, 6 colonel 2>9 2=6 5=1, 7 reflection 8>5" } },

        new() { Id = "roof", Name = "A Gentleman on the Roof", Top = 8, Dawn = 84,
            House = new(169, 10, 181),
            New = new[] { "visitor", "child" }, Cast = new[] { Kind.Visitor, Kind.Child },
            Brief = """
                One more. There is a stout gentleman on the top floor who came in by the roof. He has a sack, he will not give a name, and he would like to stop at every floor, in any order, and then go back up.

                He needs one tick at each floor. `wanted floor` is true while a floor is still on his list.

                There are children awake. A `child` does not press the button, but may be standing on a landing for a while. If the doors open and he is seen, that is that.
                """,
            Hint1 = "Up and down again. Stop where he is wanted, unless a child is there. You can always come back.",
            Hint2 = "When every other floor is done, the top is wanted once more. A full sweep finds it by itself.",
            After = "He has gone, by the roof. There is a small parcel in the lift with your name on it. You never told anyone your name.",
            Nights = new[] { "start 8, 0 visitor 8, 0 child 6 ~18, 0 child 3 ~30, 25 child 5 ~40",
                "start 8, 0 visitor 8, 0 child 7 ~12, 6 child 2 ~34, 8 child 4 ~28, 36 child 7 ~44",
                "start 1, 0 visitor 8, 0 child 1 ~40, 10 child 5 ~30, 12 child 6 ~22" } },
    };

    static Levels() { for (int i = 0; i < All.Length; i++) All[i].No = i + 1; }
}

// ───────────────────────────── drawing ─────────────────────────────

static class C
{
    public const int Ink = 0x14121C, Panel = 0x1B1826, Raised = 0x262235, Line = 0x3A3450, Cream = 0xEDE3CC, Soft = 0xA59DB5, Faint = 0x6F6884,
        Brass = 0xE3B35A, Red = 0xF0705A, Green = 0x8FD6A0, Cyan = 0x7FC8DC, Violet = 0xC79BEF, Peach = 0xF2A97E, Sky = 0x0D0C18;
    public static int Mix(int a, int b, float t)
    {
        t = Math.Clamp(t, 0, 1); int Ch(int s) => (int)(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
        return Ch(16) << 16 | Ch(8) << 8 | Ch(0);
    }
}

struct Cell { public char Ch; public int Fg, Bg; public byte Style; }   // style: 1 bold, 2 underline, 4 italic

class Canvas
{
    public int W, H; Cell[] now = { }, was = { }; readonly bool full; bool fresh = true;
    public Canvas(bool truecolour) { full = truecolour; }
    public void Resize(int w, int h) { W = w; H = h; now = new Cell[w * h]; was = new Cell[w * h]; fresh = true; }
    public void Invalidate() => fresh = true;
    public void Clear(int bg) { for (int i = 0; i < now.Length; i++) now[i] = new Cell { Ch = ' ', Fg = C.Cream, Bg = bg }; }
    bool In(int x, int y) => x >= 0 && y >= 0 && x < W && y < H;

    public void Fill(int x, int y, int w, int h, int bg) { for (int j = y; j < y + h; j++) for (int i = x; i < x + w; i++) if (In(i, j)) now[j * W + i] = new Cell { Ch = ' ', Fg = C.Cream, Bg = bg }; }
    public void Put(int x, int y, char c, int fg, int bg = -1, byte style = 0) { if (!In(x, y)) return; ref var q = ref now[y * W + x]; q.Ch = c; q.Fg = fg; q.Style = style; if (bg >= 0) q.Bg = bg; }
    public int Text(int x, int y, string s, int fg, int bg = -1, byte style = 0, int max = 999) { for (int i = 0; i < s.Length && i < max; i++) Put(x + i, y, s[i], fg, bg, style); return x + Math.Min(s.Length, max); }
    public void Tint(int x, int y, int w, int bg) { for (int i = x; i < x + w; i++) if (In(i, y)) now[y * W + i].Bg = bg; }
    public int BgAt(int x, int y) => In(x, y) ? now[y * W + x].Bg : 0;

    // One pixel is half a cell high.
    public void Pixel(int x, int py, int c)
    {
        int y = py >> 1; if (py < 0 || !In(x, y)) return; ref var q = ref now[y * W + x];
        int top = q.Bg, bot = q.Bg; if (q.Ch == '▀') top = q.Fg; else if (q.Ch == '▄') bot = q.Fg;
        if ((py & 1) == 0) top = c; else bot = c;
        q.Ch = '▀'; q.Fg = top; q.Bg = bot; q.Style = 0;
    }
    public void Dim(float t) { for (int i = 0; i < now.Length; i++) { now[i].Fg = C.Mix(now[i].Fg, C.Sky, t); now[i].Bg = C.Mix(now[i].Bg, C.Sky, t); } }
    public void Box(int x, int y, int w, int h, int bg, int edge)
    {
        Fill(x, y, w, h, bg);
        for (int i = 1; i < w - 1; i++) { Put(x + i, y, '─', edge); Put(x + i, y + h - 1, '─', edge); }
        for (int j = 1; j < h - 1; j++) { Put(x, y + j, '│', edge); Put(x + w - 1, y + j, '│', edge); }
        Put(x, y, '╭', edge); Put(x + w - 1, y, '╮', edge); Put(x, y + h - 1, '╰', edge); Put(x + w - 1, y + h - 1, '╯', edge);
    }

    // `words like this` come out in the colours the editor would use.
    public int Rich(int x, int y, string s, int fg)
    {
        bool code = false; foreach (var part in s.Split('`')) { x = code ? Code(x, y, part, 0, 999) : Text(x, y, part, fg); code = !code; } return x;
    }
    public int Code(int x, int y, string s, int from, int max)
    {
        int i = 0, x0 = x;
        void Out(string t, int fg, byte st = 0) { foreach (char ch in t) { if (i >= from && i - from < max) Put(x0 + i - from, y, ch, fg, -1, st); i++; } }
        int p = 0;
        while (p < s.Length)
        {
            if (s[p] == '#') { Out(s[p..], C.Faint, 4); break; }
            int st = p;
            if (char.IsAsciiLetter(s[p]))
            {
                while (p < s.Length && char.IsAsciiLetterOrDigit(s[p])) p++; string w = s[st..p], l = w.ToLowerInvariant();
                Out(w, l is "if" or "else" or "while" or "again" ? C.Violet : Script.Verbs.Contains(l) ? C.Brass : Script.Senses.Contains(l) ? C.Cyan : Script.Joins.Contains(l) ? C.Violet
                    : Script.Pads.Contains(l) ? C.Peach : Script.Kinds.Contains(l) || l == "none" ? C.Green : C.Cream);
            }
            else if (char.IsAsciiDigit(s[p])) { while (p < s.Length && char.IsAsciiDigit(s[p])) p++; Out(s[st..p], C.Peach); }
            else { p++; Out(s[st..p], C.Soft); }
        }
        return x0 + s.Length;
    }

    // Breaks text to a width without counting the backticks.
    public static List<string> Wrap(string text, int w)
    {
        var r = new List<string>();
        foreach (var para in text.Replace("\r", "").Split('\n'))
        {
            var line = new StringBuilder(); int n = 0; bool code = false;
            foreach (var word in para.Split(' '))
            {
                int len = word.Count(c => c != '`');
                if (n > 0 && n + 1 + len > w) { if (code) line.Append('`'); r.Add(line.ToString()); line.Clear(); n = 0; if (code) line.Append('`'); }
                if (n > 0) { line.Append(' '); n++; }
                line.Append(word); n += len; if (word.Count(c => c == '`') % 2 == 1) code = !code;
            }
            r.Add(line.ToString());
        }
        return r;
    }

    int cfg, cbg; byte cst;
    static int To256(int c)
    {
        int r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255; int Q(int v) => v < 48 ? 0 : v < 115 ? 1 : (v - 35) / 40; int L(int q) => q == 0 ? 0 : 55 + 40 * q;
        int qr = Q(r), qg = Q(g), qb = Q(b), gi = Math.Clamp(((r + g + b) / 3 - 3) / 10, 0, 23), gv = 8 + 10 * gi; int D(int x, int y, int z) => (r - x) * (r - x) + (g - y) * (g - y) + (b - z) * (b - z);
        return D(gv, gv, gv) < D(L(qr), L(qg), L(qb)) ? 232 + gi : 16 + 36 * qr + 6 * qg + qb;
    }
    void Colour(StringBuilder o, int c, bool back) { if (full) o.Append(back ? "\x1b[48;2;" : "\x1b[38;2;").Append(c >> 16 & 255).Append(';').Append(c >> 8 & 255).Append(';').Append(c & 255).Append('m'); else o.Append(back ? "\x1b[48;5;" : "\x1b[38;5;").Append(To256(c)).Append('m'); }
    public void Flush()
    {
        var o = new StringBuilder(); bool any = false; int px = -1, py = -1; if (fresh) { cfg = cbg = -1; cst = 255; }
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++)
        {
            int i = y * W + x; var c = now[i]; var p = was[i];
            if (!fresh && c.Ch == p.Ch && c.Fg == p.Fg && c.Bg == p.Bg && c.Style == p.Style) continue;
            if (!any) { o.Append("\x1b[?2026h"); any = true; }
            if (py != y || px != x) o.Append("\x1b[").Append(y + 1).Append(';').Append(x + 1).Append('H');
            if (c.Style != cst) { o.Append("\x1b[0"); if ((c.Style & 1) != 0) o.Append(";1"); if ((c.Style & 2) != 0) o.Append(";4"); if ((c.Style & 4) != 0) o.Append(";3"); o.Append('m'); cst = c.Style; cfg = cbg = -1; }
            if (c.Fg != cfg) { Colour(o, c.Fg, false); cfg = c.Fg; }
            if (c.Bg != cbg) { Colour(o, c.Bg, true); cbg = c.Bg; }
            o.Append(c.Ch); px = x + 1; py = y; was[i] = c;
        }
        fresh = false; if (any) { o.Append("\x1b[?2026l"); Term.Write(o.ToString()); }
    }
}

// The cross-section of the hotel: landings on the left, the shaft and the car on the right.
static class Hotel
{
    public const int Width = 44, Shaft = 24;
    static readonly int[] Walls = { 0, 0x4A2F35, 0x2F4038, 0x3A3A24, 0x2C4347, 0x443048, 0x33384C, 0x4B3828, 0x26324F, 0x382C3C };
    static readonly int[] Coats = { 0x5B8FC9, 0xC98A5B, 0x7BB37A, 0xB87BA8, 0xC9B45B, 0x6FB0B0, 0xA3A9C4 }, Hair = { 0x4A3020, 0xB98B4A, 0x2A2430, 0x8A8078, 0x7A3A22 };
    const int Skin = 0xF0C8A0;

    static readonly Dictionary<Kind, string> Shapes = new()
    {
        [Kind.Guest] = ".h. .s. ccc ccc", [Kind.Something] = "kkk eke kkk kkk", [Kind.Colonel] = ".y. wsw rrr ryr", [Kind.Lady] = "ppp .s. mpm mmm", [Kind.Reflection] = "iii iii .j. .i.",
        [Kind.Inspector] = "bbb .s. ttt ttt", [Kind.Vampire] = ".v. vwv vrv vvv", [Kind.Twin] = "yhy .s. ggg gwg", [Kind.Ghost] = ".q. qqq qqq q.q", [Kind.Trunk] = "... ... bob bob", [Kind.Visitor] = ".r. wsw rwr rrr", [Kind.Child] = "... .h. .s. ccc",
    };
    static int Ink(char k, int id) => k switch
    {
        'h' => Hair[id % Hair.Length], 's' => Skin, 'c' => Coats[id % Coats.Length], 'k' => 0x050308, 'e' => 0xFF5040, 'y' => 0xF0C860, 'w' => 0xF6F2EA, 'r' => 0xD0403A,
        'p' => 0xA060D0, 'm' => 0x6A3A90, 'i' => 0x8FC4E8, 'j' => 0xD5ECFA, 'b' => 0x8A5A34, 't' => 0xB59A70, 'v' => 0x15091C, 'g' => 0x3FA872, 'q' => 0xD8E6F2, 'o' => 0xE0B050, _ => 0
    };
    // Draws somebody 3 wide. px is in half-cells. Small windows only get heads and shoulders.
    public static void Sprite(Canvas c, int x, int py, Kind k, int id, bool small, float fade = 0)
    {
        var rows = (k == Kind.Guest && id % 3 != 0 ? id % 3 == 1 ? "hhh hsh ccc ccc" : ".h. .s. ccc c.c" : Shapes[k]).Split(' '); int from = small ? k is Kind.Trunk or Kind.Child or Kind.Reflection ? 2 : 1 : 0, n = small ? 2 : 4;
        for (int j = 0; j < n; j++) for (int i = 0; i < 3; i++) if (rows[from + j][i] != '.')
        { int ink = Ink(rows[from + j][i], id); if (j == n - 1 && !small && k != Kind.Something) ink = C.Mix(ink, 0x000000, .22f); if (k == Kind.Ghost) ink = C.Mix(ink, c.BgAt(x + i, py + j >> 1), .25f); if (fade > 0) ink = C.Mix(ink, c.BgAt(x + i, py + j >> 1), fade); c.Pixel(x + i, py + j, ink); }
    }

    public static int Rows(int top, int h) => Math.Clamp((h - 3) / top, 2, 5);

    public static void Draw(Canvas c, int x, int y, int h, World w, float t, float clock)
    {
        int rp = Rows(w.Top, h), body = w.Top * rp, y0 = y + h - body - 1; bool small = rp == 2; int up = small ? 0 : rp - 3;
        // sky, stars, roof, street
        c.Fill(x, y, Width, h, C.Sky);
        for (int i = 0; i < 26; i++) { int sx = x + (i * i * 7 + i * 29 + 11) % Width, sy = y + (i * i * 5 + i * 3) % Math.Max(1, h); if (sy < y0 - 1) c.Put(sx, sy, i % 5 == 0 ? '·' : '.', C.Mix(0x4A4870, 0xC8C8E0, .5f + .5f * MathF.Sin(clock * .8f + i * 2))); }
        if (y0 - 1 >= y)
        {
            for (int i = 0; i < Width; i++) c.Pixel(x + i, (y0 - 1) * 2 + 1, 0x5A4A52);
            for (int i = 0; i < Shaft + 4; i++) if (i % 4 == 1) c.Pixel(x + i, (y0 - 1) * 2, 0x5A4A52);
            for (int i = Shaft; i < Width; i++) c.Pixel(x + i, (y0 - 1) * 2, 0x6A5862);
            if (y0 - 2 >= y) for (int i = Shaft + 5; i < Width - 5; i++) { c.Pixel(x + i, (y0 - 2) * 2 + 1, 0x6A5862); if (i > Shaft + 7 && i < Width - 8) c.Pixel(x + i, (y0 - 2) * 2, 0x6A5862); }
        }
        c.Fill(x, y + h - 1, Width, 1, 0x100D14);
        int YOf(int f) => y0 + (w.Top - f) * rp;

        for (int f = 1; f <= w.Top; f++)
        {
            int fy = YOf(f); bool there = w.There(f), sunny = w.Sun == f, cloud = w.SunFloor == f; int wall = Walls[f];
            if (sunny) wall = C.Mix(0xF2C75A, 0xFFE9A0, .5f + .3f * MathF.Sin(clock * 2)); else if (cloud) wall = 0x6D6648;
            if (!there)
            {
                c.Fill(x, fy, Shaft, rp, 0x07060C);
                for (int i = 0; i < 9; i++) c.Put(x + 4 + (i * 7 + (int)(clock * (1 + i % 3))) % 20, fy + i % rp, '·', 0x37304A);
                c.Text(x + 1, fy, f.ToString(), 0x4A4360);
            }
            else
            {
                c.Fill(x, fy, Shaft, rp, wall);
                for (int j = 0; j < rp - 1; j++) for (int i = 4; i < Shaft; i += 2) c.Put(x + i + j % 2, fy + j, '·', C.Mix(wall, sunny ? 0xFFFFFF : 0xFFF0D8, sunny ? .5f : .09f));
                c.Fill(x, fy + rp - 1, Shaft, 1, C.Mix(wall, 0x000000, .45f));
                c.Fill(x, fy, 4, rp, C.Mix(wall, 0x000000, .35f));
                c.Text(x + 1, fy, f.ToString(), sunny ? 0x3A2A10 : C.Brass, -1, 1);
                string name = f == w.Top && w.Top > 6 ? "Attics" : Level.Names[f];
                if (sunny) name = "Sunlight"; else if (cloud) name = "Clouded over";
                c.Text(x + 5, fy, name, C.Mix(wall, sunny ? 0x000000 : 0xFFFFFF, sunny ? .55f : .28f));
                var q = w.Landing[f]; int fit = 5;
                for (int i = Math.Min(q.Count, fit) - 1; i >= 0; i--)
                {
                    int px = x + Shaft - 4 - i * 4; Sprite(c, px, (fy + up) * 2, q[i].Kind, q[i].Id, small); Tag(c, px + 1, fy + rp - 1, w, q[i], .8f);
                }
                if (q.Count > fit) c.Text(x + 1, fy + rp - 1, "+" + (q.Count - fit), C.Cream);
            }
        }
        // shaft
        for (int j = y0; j < y0 + body; j++) { c.Fill(x + Shaft, j, 20, 1, 0x0C0A12); c.Put(x + Shaft, j, '▏', 0x4A4258); c.Put(x + Width - 1, j, '▕', 0x4A4258); }
        for (int f = 1; f <= w.Top; f++) if (w.There(f)) { c.Put(x + Shaft, YOf(f) + rp - 1, '▁', 0x8A7650); c.Put(x + Width - 1, YOf(f) + rp - 1, '▁', 0x8A7650); }
        bool wrap = Math.Abs(w.From - w.Floor) > 1; float e = wrap ? 1 : t * t * (3 - 2 * t); bool lost = w.Incident != null && (w.Incident.Contains("roof") || w.Incident.Contains("up from the top"));
        int cy = (int)MathF.Round(YOf(w.From) + (YOf(w.Floor) - YOf(w.From)) * e) - (lost ? rp : 0), cx = x + Shaft + 1;
        for (int j = y0; j < cy; j++) c.Put(x + Shaft + 9, j, '│', 0x5A5468);
        int inside = w.Sun == w.Floor && e > .5f ? 0xE8C060 : 0x57452E;
        c.Fill(cx, cy, 18, rp, inside); c.Fill(cx, cy + rp - 1, 18, 1, 0x7A5A28);
        for (int j = 0; j < rp; j++) { if (!w.DoorsOpen) c.Put(cx - 1, cy + j, '▐', C.Brass); c.Put(cx + 18, cy + j, '▌', C.Brass); }
        int gap = w.Seats > 4 ? 3 : 4, sx0 = cx + (w.Seats > 4 ? 0 : 1);
        for (int i = 0; i < w.Riders.Count; i++)
        {
            var r = w.Riders[i]; int px = sx0 + i * gap, fade = 0;
            if (r == w.Mover && w.MoverDir == 1 && t < 1) px = (int)(x + Shaft - 4 + (px - (x + Shaft - 4)) * t);
            Sprite(c, px, (cy + up) * 2, r.Kind, r.Id, small, fade); Tag(c, px + 1, cy + rp - 1, w, r, 1);
        }
        if (w.Mover != null && w.MoverDir == -1 && t < 1) { int px = (int)(sx0 + (x + Shaft - 8 - sx0) * t); Sprite(c, px, (cy + up) * 2, w.Mover.Kind, w.Mover.Id, small, t * .8f); }
    }
    static void Tag(Canvas c, int x, int y, World w, Person p, float strong)
    {
        if (p.Kind is Kind.Something or Kind.Child) return;
        string s = p.Kind == Kind.Inspector ? "?" : p.Round != null ? "*" : w.Says(p).ToString();
        c.Text(x, y, s, C.Mix(c.BgAt(x, y), p.Kind == Kind.Reflection ? 0xA8DCFF : 0xFFF4DC, strong), -1, 1);
    }

    // The front of the building, for the title.
    public static void Facade(Canvas c, int x, int y, int h, float clock, int lit)
    {
        int w = Width; c.Fill(x, y, w, h, C.Sky);
        float bolt = clock % 17; bool flash = bolt is > 11f and < 11.12f or > 11.25f and < 11.32f;
        if (flash) c.Fill(x, y, w, h, 0x3A3A60);
        for (int i = 0; i < 40; i++) c.Put(x + (i * i * 7 + i * 29 + 11) % w, y + (i * i * 5 + i * 3) % h, '.', C.Mix(0x303050, 0xC8C8E0, .5f + .5f * MathF.Sin(clock * .8f + i * 2)));
        for (int j = -3; j <= 3; j++) for (int i = -4; i <= 4; i++) if (i * i + j * j <= 11 && (i - 2) * (i - 2) + (j + 1) * (j + 1) > 7) c.Pixel(x + 7 + i, y * 2 + 5 + j, 0xEDE3CC);
        int floors = Math.Clamp((h - 7) / 2, 5, 9), by = y + h - 1 - floors * 2, bx = x + 6, bw = 32; int brick = flash ? 0x5A5078 : 0x2A2234;
        for (int i = 0; i < 8; i++) for (int k = i; k < bw - i; k++) { c.Pixel(bx + k, by * 2 - 1 - i, C.Mix(brick, 0x000000, i % 2 * .15f)); }
        foreach (int tx in new[] { bx + 1, bx + bw - 5 }) { c.Fill(tx, by - 4, 4, 5, C.Mix(brick, 0xFFFFFF, .05f)); for (int i = 0; i < 4; i++) c.Pixel(tx + i, by * 2 - 9, brick); c.Pixel(tx + 1, by * 2 - 10, brick); c.Pixel(tx + 2, by * 2 - 10, brick); c.Put(tx + 1, by - 3, '▗', 0xE8B850); c.Put(tx + 2, by - 3, '▖', 0xE8B850); }
        c.Fill(bx, by, bw, floors * 2, brick);
        float lp = (MathF.Sin(clock * .35f) + 1) / 2 * (floors - 1); int car = (int)MathF.Round(lp * 2) ;
        for (int f = 0; f < floors; f++) for (int i = 0; i < 8; i++)
        {
            if (i is 3 or 4) continue; int wx = bx + 2 + i * 4 - (i > 4 ? 1 : 0), wy = by + f * 2; int id = f * 8 + i;
            bool on = id * 7 % 16 < lit + 2 && MathF.Sin(clock * .13f + id * 1.7f) > -.75f;
            bool eyes = id == 21 && clock % 23 > 18; int col = eyes ? 0x050308 : on ? C.Mix(0xD89A40, 0xF6D080, id % 3 / 2f) : 0x15111E;
            c.Fill(wx, wy, 2, 1, col); if (eyes) { c.Put(wx, wy, '·', 0xFF5040); c.Put(wx + 1, wy, '·', 0xFF5040); }
        }
        int shx = bx + bw / 2 - 2; c.Fill(shx, by, 4, floors * 2, 0x100C16); c.Fill(shx, by + floors * 2 - 2 - car, 4, 2, 0xE3B35A); c.Text(shx + 1, by + floors * 2 - 2 - car, "▐▌", 0x7A5A28);
        for (int j = by; j < by + floors * 2 - 2 - car; j++) c.Put(shx + 1, j, '▕', 0x5A5468);
        c.Fill(x, y + h - 1, w, 1, 0x100D14);
        c.Text(bx + 10, by - 2, "PATERNOSTER", (clock % 6 > 5.8f) ? 0x6A3A30 : 0xF0705A, -1, 1);
    }
}

// ───────────────────────────── the terminal ─────────────────────────────

enum K { None, Char, Enter, Esc, Back, Delete, Tab, BackTab, Up, Down, Left, Right, Home, End, PageUp, PageDown, Click, Drag, WheelUp, WheelDown, Ctrl, Paste, Help }
record struct Key(K What, char C = '\0', bool Shift = false, bool Alt = false, bool Ctrl = false, int X = 0, int Y = 0, string Text = null);

static class Term
{
    static readonly Queue<Key> keys = new(); static readonly List<byte> buf = new(); static long lastByte;
#if BROWSER     // terminal/Web.cs stands in for the terminal. One thread does everything there, so waiting has to let go of it.
    public static int Width => Web.Width; public static int Height => Web.Height; public static bool Pads => Web.Pads; public static bool Interactive => true;
    public static void Enter() { Web.Typed = b => { buf.AddRange(b); lastByte = Stopwatch.GetTimestamp(); }; Write("\x1b[?1002h\x1b[?2004h\x1b[2J"); }
    public static void Leave() { }
    public static void Write(string s) => Web.Write(s);
    public static async Task Rest(int ms) => await Task.Delay(ms);
    public static void Scene(string name, string more = "") => Web.Scene(name, more);
#else
    public static int Width => Console.WindowWidth; public static int Height => Console.WindowHeight;
    /// True when the browser version is showing buttons under the picture, so there is no need for any in it.
    public static bool Pads => false;
    public static Task Rest(int ms) { Thread.Sleep(ms); return Task.CompletedTask; }
    /// Tells the browser version which buttons would be useful.
    public static void Scene(string name, string more = "") { }

    [DllImport("libc")] static extern int tcgetattr(int fd, byte[] t);
    [DllImport("libc")] static extern int tcsetattr(int fd, int act, byte[] t);
    [DllImport("libc")] static extern void cfmakeraw(byte[] t);
    [DllImport("libc")] static extern nint read(int fd, byte[] buf, nint n);
    [DllImport("libc")] static extern int isatty(int fd);

    static readonly byte[] saved = new byte[512]; static bool raw; static readonly Stream stdout = Console.OpenStandardOutput();
    public static bool Interactive => isatty(0) == 1 && isatty(1) == 1;

    public static void Enter()
    {
        _ = Console.WindowWidth;                       // let .NET do its own terminal set-up before ours
        tcgetattr(0, saved); var t = (byte[])saved.Clone(); cfmakeraw(t); tcsetattr(0, 0, t); raw = true;
        Write("\x1b[?1049h\x1b[?25l\x1b[?1002h\x1b[?1006h\x1b[?2004h\x1b]0;Paternoster\x07\x1b[2J");   // alternate screen, no cursor, mouse, bracketed paste
        new Thread(() => { var b = new byte[4096]; while (true) { nint n = read(0, b, b.Length); if (n <= 0) { Thread.Sleep(20); continue; } lock (buf) { for (int i = 0; i < n; i++) buf.Add(b[i]); lastByte = Stopwatch.GetTimestamp(); } } }) { IsBackground = true }.Start();
    }
    public static void Leave() { if (!raw) return; raw = false; Write("\x1b[?2004l\x1b[?1002l\x1b[?1006l\x1b[0m\x1b[?25h\x1b[?1049l"); tcsetattr(0, 0, saved); }
    public static void Write(string s) { try { var b = Encoding.UTF8.GetBytes(s); stdout.Write(b, 0, b.Length); stdout.Flush(); } catch (IOException) { } }
#endif
    public static bool Next(out Key k) { if (keys.Count == 0) Parse(); return keys.TryDequeue(out k); }

    static readonly byte[] pasteEnd = Encoding.ASCII.GetBytes("\x1b[201~");
    static void Parse()
    {
        lock (buf)
        {
            int i = 0; bool stale = Stopwatch.GetElapsedTime(lastByte).TotalMilliseconds > 40;
            while (i < buf.Count)
            {
                byte c = buf[i];
                if (c != 27) { i++; Plain(c, false); continue; }
                if (i + 1 >= buf.Count) { if (!stale) break; keys.Enqueue(new(K.Esc)); i++; continue; }
                byte d = buf[i + 1];
                if (d == 27) { keys.Enqueue(new(K.Esc)); i++; continue; }
                if (d == 'O') { if (i + 2 >= buf.Count) { if (!stale) break; i += 2; continue; } Named((char)buf[i + 2], 0); i += 3; continue; }
                if (d != '[') { i += 2; if (d == 'b') keys.Enqueue(new(K.Left, Alt: true)); else if (d == 'f') keys.Enqueue(new(K.Right, Alt: true)); else Plain(d, true); continue; }
                int j = i + 2; while (j < buf.Count && (buf[j] < 0x40 || buf[j] > 0x7e)) j++;
                if (j >= buf.Count) { if (stale) { i = buf.Count; } break; }
                string p = Encoding.ASCII.GetString(buf.GetRange(i + 2, j - i - 2).ToArray());
                if (p == "200" && buf[j] == '~')
                {
                    int e = -1; for (int q = j + 1; q + pasteEnd.Length <= buf.Count && e < 0; q++) { int m = 0; while (m < pasteEnd.Length && buf[q + m] == pasteEnd[m]) m++; if (m == pasteEnd.Length) e = q; }
                    if (e < 0) break;
                    keys.Enqueue(new(K.Paste, Text: Encoding.UTF8.GetString(buf.GetRange(j + 1, e - j - 1).ToArray()))); i = e + pasteEnd.Length; continue;
                }
                Csi(p, (char)buf[j]); i = j + 1;
            }
            buf.RemoveRange(0, i);
        }
    }
    static void Plain(int c, bool alt)
    {
        if (c is 13 or 10) keys.Enqueue(new(K.Enter)); else if (c is 127 or 8) keys.Enqueue(new(K.Back, Alt: alt)); else if (c == 9) keys.Enqueue(new(K.Tab));
        else if (c is > 0 and < 32) keys.Enqueue(new(K.Ctrl, c < 27 ? (char)(c + 96) : c switch { 31 => '/', 28 => '_', 29 => ']', _ => '?' })); else if (c is >= 32 and < 127) keys.Enqueue(new(K.Char, (char)c, Alt: alt));
    }
    static void Named(char f, int mods)
    {
        var k = f switch { 'A' => K.Up, 'B' => K.Down, 'C' => K.Right, 'D' => K.Left, 'H' => K.Home, 'F' => K.End, 'Z' => K.BackTab, 'P' => K.Help, _ => K.None };
        if (k != K.None) keys.Enqueue(new(k, Shift: (mods & 1) != 0, Alt: (mods & 2) != 0, Ctrl: (mods & 4) != 0));
    }
    static void Csi(string p, char f)
    {
        if (p.StartsWith('<'))
        {
            var a = p[1..].Split(';'); if (a.Length < 3 || !int.TryParse(a[0], out int b) || !int.TryParse(a[1], out int x) || !int.TryParse(a[2], out int y)) return;
            if ((b & 64) != 0) keys.Enqueue(new((b & 1) == 0 ? K.WheelUp : K.WheelDown, X: x - 1, Y: y - 1));
            else if (f == 'M' && (b & 3) == 0) keys.Enqueue(new((b & 32) != 0 ? K.Drag : K.Click, X: x - 1, Y: y - 1));
            return;
        }
        var q = p.Split(';'); int mods = q.Length > 1 && int.TryParse(q[1], out int m) ? m - 1 : 0;
        if (f == '~') { var k = q[0] switch { "1" or "7" => K.Home, "4" or "8" => K.End, "3" => K.Delete, "5" => K.PageUp, "6" => K.PageDown, "11" => K.Help, _ => K.None }; if (k != K.None) keys.Enqueue(new(k, Shift: (mods & 1) != 0, Alt: (mods & 2) != 0, Ctrl: (mods & 4) != 0)); }
        else Named(f, mods);
    }
}

// ───────────────────────────── the editor ─────────────────────────────

class Editor
{
    public List<string> L = new() { "" }; public int X, Y, Scroll, Side; public (int x, int y)? Mark;
    public readonly HashSet<int> Breaks = new(); public HashSet<string> Words; public bool Changed; public float Idle;
    readonly List<(string[] l, int x, int y)> undo = new(), redo = new(); string lastEdit; string clip = "";
    public const int MaxLines = 99, MaxWidth = 90;

    public void Load(string text) { L = text.Replace("\r", "").Replace("\t", "  ").TrimEnd('\n').Split('\n').Take(MaxLines).ToList(); X = 0; Y = 0; Scroll = Side = 0; Mark = null; Breaks.Clear(); undo.Clear(); redo.Clear(); lastEdit = null; Changed = false; }
    public string Text => string.Join("\n", L) + "\n";

    // Typing a run of letters undoes as one thing.
    void Save(string what) { if (what == null || what != lastEdit) { undo.Add((L.ToArray(), X, Y)); if (undo.Count > 400) undo.RemoveAt(0); } redo.Clear(); lastEdit = what; Changed = true; }
    void Swap(List<(string[] l, int x, int y)> a, List<(string[] l, int x, int y)> b) { if (a.Count == 0) return; b.Add((L.ToArray(), X, Y)); var s = a[^1]; a.RemoveAt(a.Count - 1); L = s.l.ToList(); X = s.x; Y = s.y; Mark = null; lastEdit = null; Changed = true; }
    public void Undo() => Swap(undo, redo); public void Redo() => Swap(redo, undo);

    public ((int x, int y) a, (int x, int y) b)? Range { get { if (Mark is not { } m || m == (X, Y)) return null; var c = (x: X, y: Y); return m.y < c.y || m.y == c.y && m.x < c.x ? (m, c) : (c, m); } }
    string Grab() { if (Range is not { } r) return null; if (r.a.y == r.b.y) return L[r.a.y][r.a.x..r.b.x]; return string.Join("\n", new[] { L[r.a.y][r.a.x..] }.Concat(L.Skip(r.a.y + 1).Take(r.b.y - r.a.y - 1)).Append(L[r.b.y][..r.b.x])); }
    void Cut() { if (Range is not { } r) { Mark = null; return; } string s = L[r.a.y][..r.a.x] + L[r.b.y][r.b.x..]; Drop(r.a.y + 1, r.b.y - r.a.y); L[r.a.y] = s; (X, Y) = r.a; Mark = null; }
    void Drop(int at, int n) { L.RemoveRange(at, n); var b = Breaks.Where(i => i < at || i >= at + n).Select(i => i >= at + n ? i - n : i).ToList(); Breaks.Clear(); foreach (int i in b) Breaks.Add(i); }
    void Insert(int at, string s) { L.Insert(at, s); var b = Breaks.Select(i => i >= at ? i + 1 : i).ToList(); Breaks.Clear(); foreach (int i in b) Breaks.Add(i); }

    void Type(string s)
    {
        foreach (char ch in s.Replace("\r\n", "\n").Replace('\r', '\n').Replace("\t", "  "))
        {
            if (ch == '\n') { if (L.Count >= MaxLines) return; string rest = L[Y][X..]; L[Y] = L[Y][..X]; Insert(++Y, rest); X = 0; }
            else if (ch is >= ' ' and < (char)127 && L[Y].Length < MaxWidth) { L[Y] = L[Y].Insert(X, ch.ToString()); X++; }
        }
    }
    static bool Opens(string s) { int h = s.IndexOf('#'); if (h >= 0) s = s[..h]; var w = s.Trim().ToLowerInvariant().Split(' ')[0]; return w is "if" or "else" or "while"; }

    // The rest of the word being typed, when there is only one sensible way it could end.
    public string Ghost()
    {
        if (Mark != null || X == 0 || X < L[Y].Length && L[Y][X] != ' ' || L[Y][..X].Contains('#')) return "";
        int s = X; while (s > 0 && char.IsAsciiLetter(L[Y][s - 1])) s--; string w = L[Y][s..X].ToLowerInvariant(); if (w.Length == 0) return "";
        bool first = L[Y][..s].Trim().Length == 0; var pool = Words.Where(k => k.All(char.IsAsciiLetter) && k.Length > 1 && (Script.Verbs.Contains(k) && k != "if") == first || k == "if" && (first || L[Y][..s].Trim() == "else"));
        if (Words.Contains(w) && w != "want") return "";
        var hit = pool.Where(k => k.StartsWith(w) && k != w).OrderBy(k => k.Length).ToList();
        return hit.Count > 0 && (hit.Count == 1 || w.Length >= 2 || first) && !Words.Contains(w) ? hit[0][w.Length..] : "";
    }
    public string WordAt()
    {
        string l = L[Y]; int s = Math.Min(X, l.Length); while (s > 0 && char.IsAsciiLetterOrDigit(l[s - 1])) s--; int e = Math.Min(X, l.Length); while (e < l.Length && char.IsAsciiLetterOrDigit(l[e])) e++;
        string w = l[s..e].ToLowerInvariant() + (e == X ? Ghost() : ""); return w;
    }

    void MoveTo(int x, int y, bool select)
    {
        if (select) Mark ??= (X, Y); else Mark = null;
        Y = Math.Clamp(y, 0, L.Count - 1); X = Math.Clamp(x, 0, L[Y].Length); lastEdit = null;
    }
    static bool W(char c) => char.IsAsciiLetterOrDigit(c);
    int WordLeft() { int x = X; while (x > 0 && !W(L[Y][x - 1])) x--; while (x > 0 && W(L[Y][x - 1])) x--; return x; }
    int WordRight() { int x = X; while (x < L[Y].Length && !W(L[Y][x])) x++; while (x < L[Y].Length && W(L[Y][x])) x++; return x; }
    (int, int) Lines() { if (Range is { } r) return (r.a.y, r.b.x == 0 && r.b.y > r.a.y ? r.b.y - 1 : r.b.y); return (Y, Y); }
    void Shift(int d)
    {
        Save(null); var (a, b) = Lines();
        for (int i = a; i <= b; i++)
        {
            int n = Script.Indent(L[i]), k = d > 0 ? 2 - n % 2 : -(n == 0 ? 0 : n % 2 == 1 ? 1 : 2); L[i] = d > 0 ? new string(' ', k) + L[i] : L[i][-k..];
            if (i == Y) X = Math.Max(0, X + k); if (Mark is { } m && m.y == i) Mark = (Math.Max(0, m.x + k), m.y);
        }
    }

    public bool Handle(Key k, int page)
    {
        Idle = 0;
        switch (k.What)
        {
            case K.Char:
                if (k.C == ' ' && Ghost() == "" && X == L[Y].Length && L[Y].Trim().Length > 0) { Save("type"); Cut(); Type(" "); break; }
                Save(k.C == ' ' ? "space" : "type"); Cut(); Type(k.C.ToString());
                // an else belongs level with its if
                if (L[Y].Trim() == "else" && X == L[Y].Length)
                {
                    int have = Script.Indent(L[Y]), want = -1;
                    for (int i = Y - 1; i >= 0; i--) { string s = L[i].Trim(); if (s == "" || s[0] == '#') continue; int d = Script.Indent(L[i]); if (d < have && (s.StartsWith("if ") || s.StartsWith("else if "))) { want = d; break; } if (d == have && s.StartsWith("if ") && i == Y - 1) break; if (d < have) have = d + 1; }
                    int now = Script.Indent(L[Y]); if (want >= 0 && want < now) { L[Y] = L[Y][(now - want)..]; X -= now - want; }
                }
                break;
            case K.Paste: Save(null); Cut(); Type(k.Text); break;
            case K.Enter:
                Save(null); Cut();
                if (L[Y].Trim() == "" && L[Y].Length > 0 && X == L[Y].Length) { L[Y] = new string(' ', Math.Max(0, L[Y].Length - 2)); X = L[Y].Length; break; }   // a second Enter steps back out
                { int ind = Math.Min(Script.Indent(L[Y]), X); bool op = Opens(L[Y][..X]); Type("\n"); int cut = Script.Indent(L[Y]); L[Y] = L[Y][cut..]; Type(new string(' ', ind + (op ? 2 : 0))); }
                break;
            case K.Back:
                if (Range != null) { Save(null); Cut(); break; }
                Mark = null; Save(k.Alt ? null : "back");
                if (X == 0) { if (Y > 0) { X = L[Y - 1].Length; L[Y - 1] += L[Y]; Drop(Y, 1); Y--; } }
                else { int n = k.Alt ? X - WordLeft() : L[Y][..X].Trim() == "" ? (X % 2 == 0 ? 2 : 1) : 1; L[Y] = L[Y].Remove(X - n, n); X -= n; }
                break;
            case K.Delete:
                if (Range != null) { Save(null); Cut(); break; }
                Mark = null; Save("del"); if (X < L[Y].Length) L[Y] = L[Y].Remove(X, 1); else if (Y + 1 < L.Count) { L[Y] += L[Y + 1]; Drop(Y + 1, 1); }
                break;
            case K.Tab: { string g = Ghost(); if (g != "") { Save(null); Type(g); if (X == L[Y].Length && !Script.Kinds.Contains(WordAt()) && WordAt() is not ("open" or "up" or "down" or "else" or "again" or "wait")) Type(" "); } else Shift(1); break; }
            case K.BackTab: Shift(-1); break;
            case K.Left: if (Range is { } rl && !k.Shift) MoveTo(rl.a.x, rl.a.y, false); else if (k.Alt || k.Ctrl) MoveTo(WordLeft(), Y, k.Shift); else if (X > 0) MoveTo(X - 1, Y, k.Shift); else if (Y > 0) MoveTo(999, Y - 1, k.Shift); break;
            case K.Right: if (Range is { } rr && !k.Shift) MoveTo(rr.b.x, rr.b.y, false); else if (k.Alt || k.Ctrl) MoveTo(WordRight(), Y, k.Shift); else if (X < L[Y].Length) MoveTo(X + 1, Y, k.Shift); else if (Y + 1 < L.Count) MoveTo(0, Y + 1, k.Shift); break;
            case K.Up or K.Down when k.Alt:
                { var (a, b) = Lines(); int d = k.What == K.Up ? -1 : 1; if (a + d < 0 || b + d >= L.Count) break; Save(null); if (d < 0) { var s = L[a - 1]; L.RemoveAt(a - 1); L.Insert(b, s); } else { var s = L[b + 1]; L.RemoveAt(b + 1); L.Insert(a, s); } Y += d; if (Mark is { } m) Mark = (m.x, m.y + d); break; }
            case K.Up: MoveTo(X, Y - 1, k.Shift); break;
            case K.Down: MoveTo(X, Y + 1, k.Shift); break;
            case K.Home: { int d = Script.Indent(L[Y]); MoveTo(X == d ? 0 : d, Y, k.Shift); break; }
            case K.End: MoveTo(999, Y, k.Shift); break;
            case K.PageUp: MoveTo(X, Y - page, k.Shift); break;
            case K.PageDown: MoveTo(X, Y + page, k.Shift); break;
            case K.Ctrl:
                switch (k.C)
                {
                    case 'a': MoveTo(0, Y, false); break; case 'e': MoveTo(999, Y, false); break;
                    case 'z': Undo(); break; case 'y': Redo(); break;
                    case 'c' or 'x':
                        { string s = Grab(); bool whole = s == null; clip = whole ? L[Y] + "\n" : s; Clipboard.Set(clip); if (k.C == 'c') break; Save(null); if (!whole) Cut(); else if (L.Count == 1) { L[0] = ""; X = 0; } else { Drop(Y, 1); Y = Math.Min(Y, L.Count - 1); X = Math.Min(X, L[Y].Length); } break; }
                    case 'v': { string s = Clipboard.Get() ?? clip; if (s == "") break; Save(null); Cut(); if (s.EndsWith('\n') && !s[..^1].Contains('\n')) { if (L.Count < MaxLines) { Insert(Y, s[..^1]); Y++; X = Math.Min(X, L[Y].Length); } } else Type(s); break; }
                    case '_' or ']': { char was = X > 0 ? L[Y][X - 1] : ' '; if (was is ' ' or '(' || k.C == ']' && char.IsAsciiDigit(was)) break; Save("type"); Cut(); Type(" "); break; }     // a gap before the word that a button is about to type
                    case 'd': if (L.Count < MaxLines) { Save(null); Insert(Y + 1, L[Y]); Y++; } break;
                    case 'k': Save(null); L[Y] = L[Y][..X]; break;
                    case 'b': if (!Breaks.Remove(Y)) Breaks.Add(Y); break;
                    case '/': { Save(null); var (a, b) = Lines(); bool all = Enumerable.Range(a, b - a + 1).All(i => L[i].TrimStart().StartsWith('#')); for (int i = a; i <= b; i++) { int d = Script.Indent(L[i]); L[i] = all ? L[i][..d] + L[i][(d + 1)..].TrimStart(' ') : L[i].Insert(d, "# "); } X = Math.Min(X, L[Y].Length); Mark = null; break; }
                    default: return false;
                }
                break;
            default: return false;
        }
        return true;
    }
    public void Point(int x, int y, bool drag) => MoveTo(x, y, drag);

    public void Draw(Canvas c, int x, int y, int w, int h, bool editing, float clock, Script s, int live, V? tested, bool bad)
    {
        int focus = editing ? Y : live >= 0 ? live : Y;
        if (focus < Scroll) Scroll = focus; if (focus >= Scroll + h) Scroll = focus - h + 1; Scroll = Math.Clamp(Scroll, 0, Math.Max(0, L.Count - h));
        int room = w - 5; if (editing) { if (X - Side >= room) Side = X - room + 1; if (X < Side) Side = X; } if (L.All(l => l.Length < room)) Side = 0;
        c.Fill(x, y, w, h, C.Panel); var r = Range;
        for (int j = 0; j < h; j++)
        {
            int i = Scroll + j; if (i >= L.Count) { break; }
            int row = y + j; bool here = i == live && !editing; string l = L[i];
            if (here) c.Fill(x, row, w, 1, bad ? 0x5A2428 : 0x4A3B1E); else if (editing && i == Y) c.Fill(x, row, w, 1, C.Raised);
            c.Text(x, row, (i + 1).ToString().PadLeft(3), here ? C.Cream : i == Y && editing ? C.Soft : C.Line);
            if (Breaks.Contains(i)) c.Put(x, row, '●', C.Red);
            if (here) c.Put(x + 3, row, '▸', C.Brass, -1, 1);
            for (int g = 2; g <= Script.Indent(l) - 1; g += 2) if (g - Side >= 0) c.Put(x + 5 + g - 2 - Side, row, '┊', C.Line);
            c.Code(x + 5, row, l, Side, room);
            if (r is { } q && i >= q.a.y && i <= q.b.y) { int a = i == q.a.y ? q.a.x : 0, b = i == q.b.y ? q.b.x : l.Length + 1; c.Tint(x + 5 + Math.Max(0, a - Side), row, Math.Max(0, Math.Min(b - Side, room) - Math.Max(0, a - Side)), 0x4A4270); }
            if (here && tested is { } v) c.Text(Math.Min(x + 5 + l.Length - Side + 2, x + w - 6), row, v.True ? "yes" : "no", v.True ? C.Green : C.Red, -1, 4);
            if (s?.Error is { } f && f.Line == i && (i != Y || Idle > 1.1f || !editing))
            { int a = Math.Clamp(f.Col - Side, 0, room - 1), e = f.Col; while (e < l.Length && l[e] != ' ') e++; for (int n = a; n < Math.Max(a + 1, e - Side) && n < room; n++) { char ch = n + Side < l.Length ? l[n + Side] : ' '; c.Put(x + 5 + n, row, ch, C.Red, -1, 2); } }
            if (editing && i == Y)
            {
                string g = Ghost(); if (g != "") c.Text(x + 5 + X - Side, row, g, C.Faint, -1, 4, room - (X - Side));
                if (Idle < .5f || Idle % 1.06f < .6f) { char ch = X < l.Length ? l[X] : g != "" ? g[0] : ' '; c.Put(x + 5 + X - Side, row, ch, C.Ink, C.Brass); }
            }
        }
    }
}

static class Clipboard
{
#if BROWSER
    public static void Set(string s) => Web.Copy(s);
    public static string Get() => null;                  // the page pastes for itself
#else
    static string Run(string cmd, string input)
    {
        try
        {
            using var p = Process.Start(new ProcessStartInfo(cmd) { RedirectStandardInput = input != null, RedirectStandardOutput = input == null, UseShellExecute = false }); if (p == null) return null;
            if (input != null) { p.StandardInput.Write(input); p.StandardInput.Close(); p.WaitForExit(500); return ""; }
            string s = p.StandardOutput.ReadToEnd(); p.WaitForExit(500); return s;
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException or InvalidOperationException) { return null; }
    }
    public static void Set(string s) { if (OperatingSystem.IsMacOS()) Run("pbcopy", s); }
    public static string Get() => OperatingSystem.IsMacOS() ? Run("pbpaste", null) : null;
#endif
}

// ───────────────────────────── what is kept between visits ─────────────────────────────

static class Books
{
    public static string Dir = Environment.GetEnvironmentVariable("PATERNOSTER_HOME") is { Length: > 0 } d ? d : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".paternoster");
    public static readonly Dictionary<string, Score> Best = new(); static readonly Dictionary<string, string> notes = new();
    static string Ledger => Path.Combine(Dir, "ledger.txt");
    public static string FileOf(Level l, int slot) => Path.Combine(Dir, $"{l.No:00}-{l.Id}.{"abc"[slot]}.lift");

    public static void Open()
    {
        Best.Clear(); notes.Clear(); if (!File.Exists(Ledger)) return;
        foreach (var line in File.ReadAllLines(Ledger))
        {
            var w = line.Split(' ', StringSplitOptions.RemoveEmptyEntries);
            if (w.Length == 5 && w[0] == "solved" && int.TryParse(w[2], out int t) && int.TryParse(w[3], out int n) && int.TryParse(w[4], out int p)) Best[w[1]] = new(t, n, p);
            else if (w.Length == 3 && w[0] == "note") notes[w[1]] = w[2];
        }
    }
#if BROWSER
    static void Kept(string path) => Web.Saved(path);
#else
    static void Kept(string path) { }
#endif
    static void Write(string path, string text)
    {
        try { Directory.CreateDirectory(Dir); string tmp = path + ".new"; File.WriteAllText(tmp, text); File.Move(tmp, path, true); Trouble = null; Kept(path); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Trouble = "Could not save to " + Dir + ": " + e.Message; }
    }
    public static string Trouble;
    static void Keep() => Write(Ledger, string.Concat(Best.Select(b => $"solved {b.Key} {b.Value.Time} {b.Value.Lines} {b.Value.Power}\n")) + string.Concat(notes.Select(n => $"note {n.Key} {n.Value}\n")));
    public static string Note(string k) => notes.GetValueOrDefault(k);
    public static void Note(string k, string v) { if (Note(k) == v) return; notes[k] = v; Keep(); }
    public static void Record(Level l, Score s) { Best[l.Id] = Best.TryGetValue(l.Id, out var b) ? new(Math.Min(b.Time, s.Time), Math.Min(b.Lines, s.Lines), Math.Min(b.Power, s.Power)) : s; Keep(); }
    public static string Read(Level l, int slot) { string f = FileOf(l, slot); return File.Exists(f) ? File.ReadAllText(f) : null; }
    public static void Save(Level l, int slot, string text) => Write(FileOf(l, slot), text);
    public static bool Unlocked(Level l) => l.No <= Levels.All.Count(k => Best.ContainsKey(k.Id)) + 2;   // always one spare, in case one of them is being difficult
    public static int Marks(Level l) => Best.TryGetValue(l.Id, out var b) ? (b.Time <= l.House.Time ? 1 : 0) + (b.Lines <= l.House.Lines ? 1 : 0) + (b.Power <= l.House.Power ? 1 : 0) : 0;
}

// ───────────────────────────── the game ─────────────────────────────

static class Game
{
    static Canvas c; static float clock; static bool quit;

    const string Usage = """
        PATERNOSTER: write the program that runs the lift in a hotel that is not quite right.

          dotnet run paternoster.cs                           play
          dotnet run paternoster.cs -- 4                      open level 4 directly
          dotnet run paternoster.cs -- --check 4 my.lift      run a program without the pictures

        Options (after --)
          --all          unlock every level
          --truecolor    force full colour
          --256          force 256 colours, for older terminals

        Programs are saved as plain text in ~/.paternoster (or $PATERNOSTER_HOME), so you can
        edit them anywhere. The window needs to be at least 44x24. Bigger is nicer: 80x32 or more.
        """;

    static bool all;
    public static async Task<int> Run(string[] args)
    {
        bool? colour = null; int start = 0;
        for (int i = 0; i < args.Length; i++) switch (args[i])
        {
            case "--help" or "-h": Console.WriteLine(Usage); return 0;
            case "--all": all = true; break;
            case "--256": colour = false; break;
            case "--truecolor" or "--truecolour": colour = true; break;
            case "--check" when i + 2 < args.Length: return Check(args[i + 1], args[i + 2]);
            default: if (int.TryParse(args[i], out start) && start >= 1 && start <= Levels.All.Length) break; Console.Error.WriteLine($"Unknown option {args[i]}\n\n{Usage}"); return 2;
        }
        if (OperatingSystem.IsWindows()) { Console.Error.WriteLine("Paternoster needs a macOS or Linux terminal (WSL works)."); return 1; }
        if (!Term.Interactive) { Console.Error.WriteLine("Paternoster needs to run in a terminal window."); return 1; }
        string ct = Environment.GetEnvironmentVariable("COLORTERM") ?? "";
        c = new Canvas(colour ?? (ct.Contains("truecolor") || ct.Contains("24bit") || Environment.GetEnvironmentVariable("TERM_PROGRAM") != "Apple_Terminal"));
        Books.Open();
#if !BROWSER
        using var term = PosixSignalRegistration.Create(PosixSignal.SIGTERM, x => { x.Cancel = true; quit = true; });
        using var hup = PosixSignalRegistration.Create(PosixSignal.SIGHUP, x => { x.Cancel = true; quit = true; });
#endif
        try { Term.Enter(); if (start > 0) await Play(Levels.All[start - 1]); while (!quit) await Title(); }
        finally { Term.Leave(); }
        if (Books.Trouble != null) Console.Error.WriteLine(Books.Trouble);
        return 0;
    }

    static int Check(string no, string file)
    {
        var l = Levels.All.FirstOrDefault(k => k.Id == no || k.No.ToString() == no); if (l == null) { Console.Error.WriteLine($"There is no level {no}."); return 2; }
        if (!File.Exists(file)) { Console.Error.WriteLine($"There is no file {file}."); return 2; }
        var s = new Script(File.ReadAllText(file).Replace("\r", "").Replace("\t", "  ").Split('\n'), l.Words);
        if (s.Error != null) { Console.WriteLine($"{file}:{s.Error.Line + 1}: {s.Error.Message}"); return 1; }
        var v = Verdict.Of(l, s); Console.WriteLine($"{l.No}. {l.Name}");
        for (int n = 0; n < v.Runs.Length; n++) Console.WriteLine($"  night {n + 1}  {(v.Runs[n].W.Won ? $"done at tick {v.Runs[n].W.Tick}" : $"tick {v.Runs[n].W.Tick}, line {v.Runs[n].Line + 1}: {v.Runs[n].W.Incident}")}");
        if (v.Passed) Console.WriteLine($"  time {v.Score.Time} (house {l.House.Time})   lines {v.Score.Lines} (house {l.House.Lines})   power {v.Score.Power} (house {l.House.Power})");
        return v.Passed ? 0 : 1;
    }

    const int Full = 80, Least = 44;     // columns for the hotel and the program side by side, and for one above the other
    static bool Fit()
    {
        int w = 80, h = 24; try { w = Term.Width; h = Term.Height; } catch (IOException) { }
        w = Math.Min(w, 400); if (w < 1 || h < 1) { w = 80; h = 24; }
        if (w != c.W || h != c.H) { c.Resize(w, h); Term.Write("\x1b[0m\x1b[2J"); }
        if (w >= Least && h >= 24) return true;
        Term.Write($"\x1b[0m\x1b[2J\x1b[1;1HPaternoster needs 44x24.\r\nThis window is {w}x{h}."); c.Invalidate(); return false;
    }
    static async Task Loop(Func<float, bool> frame)
    {
        var sw = Stopwatch.StartNew(); double last = 0;
        while (!quit)
        {
            double now = sw.Elapsed.TotalSeconds; float dt = (float)Math.Min(.1, now - last); last = now; clock += dt;
            if (!frame(dt)) break;
            if (c.W >= Least && c.H >= 24) c.Flush();
            double spare = 1 / 30.0 - (sw.Elapsed.TotalSeconds - now); await Term.Rest(Math.Max(1, (int)(spare * 1000)));
        }
    }
    // A row of "key what it does" pairs. The keys are buttons as well.
    static readonly List<(int x, int y, int w, Key k)> buttons = new();
    static void Bar(int y, params (string key, string what, Key k)[] items)
    {
        if (Term.Pads) return; c.Fill(0, y, c.W, 1, C.Ink); int x = 1;
        foreach (var (key, what, k) in items)
        {
            int w = key.Length + what.Length + 1; if (x + w > c.W - 1) break;
            c.Text(x, y, key, C.Brass, -1, 1); c.Text(x + key.Length + 1, y, what, C.Soft); buttons.Add((x, y, w, k)); x += w + 2;
        }
    }
    static Key Press(Key k) { if (k.What == K.Click) foreach (var b in buttons) if (k.Y == b.y && k.X >= b.x && k.X < b.x + b.w) return b.k; return k; }
    static Key Ctl(char ch) => new(K.Ctrl, ch); static Key Chr(char ch) => new(K.Char, ch);
    static string Pips(Level l) => new string('◆', Books.Marks(l)) + new string('◇', 3 - Books.Marks(l));

    // ── the front desk ──
    static async Task Title()
    {
        int n = Levels.All.Length, at = 0; if (Books.Note("last") is { } last) at = Math.Max(0, Array.FindIndex(Levels.All, l => l.Id == last));
        if (Books.Best.ContainsKey(Levels.All[at].Id)) { int next = Array.FindIndex(Levels.All, l => !Books.Best.ContainsKey(l.Id)); if (next >= 0) at = next; }
        Level go = null; int listX = 0, listY = 0; string word = null;
        await Loop(dt =>
        {
            while (Term.Next(out var raw))
            {
                var k = Press(raw); word = null;
                if (k.What == K.Up) at = (at + n - 1) % n; else if (k.What == K.Down) at = (at + 1) % n;
                else if (k.What == K.Click && k.X >= listX && k.Y >= listY && k.Y < listY + n) { if (at == k.Y - listY) k = new(K.Enter); else at = k.Y - listY; }
                if (k.What == K.Enter) { if (all || Books.Unlocked(Levels.All[at])) { go = Levels.All[at]; return false; } word = "That floor is not open to you yet. Solve one of the earlier ones."; }
                if (k.What == K.Esc || k.What == K.Char && k.C is 'q' or 'Q' || k.What == K.Ctrl && k.C is 'c' or 'q') { quit = true; return false; }
            }
            if (!Fit()) return true;
            buttons.Clear(); c.Clear(C.Sky); int total = Math.Min(c.W, 100), x0 = (c.W - total) / 2, lit = Books.Best.Count;
            int x = listX = x0 + Hotel.Width + 2, w = total - Hotel.Width - 3, y = Math.Max(0, (c.H - n - 7) / 2); Term.Scene("title");
            if (c.W < Full) { x0 = (c.W - Hotel.Width) / 2; x = listX = x0 + 1; w = Hotel.Width - 2; int sky = c.H - n - 8; if (sky >= 18) { Hotel.Facade(c, x0, 0, sky, clock, lit); y = sky; } else y = Math.Max(0, (sky + 1) / 2); }
            else Hotel.Facade(c, x0, 0, c.H - 2, clock, lit);
            c.Text(x, y, "THE HOTEL PATERNOSTER", C.Cream, -1, 1); c.Text(x, y + 1, "Lift operator's ledger", C.Soft, -1, 4); listY = y += 3;
            for (int i = 0; i < n; i++)
            {
                var l = Levels.All[i]; bool open = all || Books.Unlocked(l), done = Books.Best.ContainsKey(l.Id); if (i == at) c.Fill(x - 1, y + i, w + 1, 1, C.Raised);
                c.Text(x, y + i, l.No.ToString().PadLeft(2), open ? C.Brass : C.Line); string name = open ? l.Name : "· · ·"; if (name.Length > w - 8) name = name[..(w - 9)] + "…";
                c.Text(x + 3, y + i, name, !open ? C.Line : done ? C.Cream : C.Soft, -1, (byte)(i == at ? 1 : 0)); if (done) c.Text(x + w - 4, y + i, Pips(l), C.Brass);
            }
            y += n + 1; var sel = Levels.All[at];
            if (word != null) foreach (var s in Canvas.Wrap(word, w)) c.Text(x, y++, s, C.Red);
            else if (Books.Best.TryGetValue(sel.Id, out var b))
            {
                c.Text(x, y, $"You    time {b.Time,-4} lines {b.Lines,-3} power {b.Power}", C.Soft); c.Text(x, y + 1, $"House  time {sel.House.Time,-4} lines {sel.House.Lines,-3} power {sel.House.Power}", C.Faint);
            }
            else c.Text(x, y, lit == 0 ? "They are expecting you." : "Not yet attempted, or not yet survived."[..Math.Min(39, w)], C.Faint, -1, 4);
            Bar(c.H - 1, ("↑↓", "choose", default), ("Enter", "take the shift", new(K.Enter)), ("q", "leave, if you can", Chr('q')));
            return true;
        });
        if (go != null) await Play(go);
    }

    // ── a shift ──
    enum Over { None, Brief, Words, Hint, Done }
    static readonly float[] Speeds = { 1.5f, 3, 6, 12, 30, 90 };

    static async Task Play(Level l)
    {
        while (l != null && !quit) { Books.Note("last", l.Id); l = await new Shift(l).Go(); }
    }

    class Shift
    {
        readonly Level l; readonly Editor ed = new(); Script script; int slot, night, speed = 2, hints, wordScroll; bool running, playing; Lift lift; Over over = Over.None;
        float part, hold, unsaved; string say; bool sayBad; Verdict verdict; Score before; bool had; Level next; bool leave;
        int edX, edY, edW, edH;
        public Shift(Level level)
        {
            l = level; ed.Words = l.Words; if (int.TryParse(Books.Note("slot-" + l.Id), out int s)) slot = Math.Clamp(s, 0, 2);
            if (int.TryParse(Books.Note("speed"), out int v)) speed = Math.Clamp(v, 0, Speeds.Length - 1); Open(); lift = new Lift(new World(l, 0), new Script(new[] { "" }, l.Words));
            if (Books.Note("met-" + l.Id) == null) { over = Over.Brief; Books.Note("met-" + l.Id, "yes"); }
        }
        void Open() { ed.Load(Books.Read(l, slot) ?? (slot == 0 ? l.Starter : "")); ed.Y = ed.L.Count - 1; ed.X = ed.L[ed.Y].Length; if (ed.L[^1] != "" && slot == 0 && Books.Read(l, slot) == null && l.Starter != "") { ed.L.Add(""); ed.Y++; ed.X = 0; } Compile(); }
        void Compile() => script = new Script(ed.L, l.Words);
        void Save() { if (ed.Changed) { Books.Save(l, slot, ed.Text); ed.Changed = false; } unsaved = 0; }
        void Say(string s, bool bad = false) { say = s; sayBad = bad; }

        public async Task<Level> Go() { await Loop(Frame); Save(); return next; }

        // ── running ──
        bool Ready()
        {
            Compile(); if (script.Error is { } f) { ed.Point(f.Col, f.Line, false); ed.Idle = 9; Say($"Line {f.Line + 1}: {f.Message}", true); return false; }
            if (script.Size == 0) { Say("The lift would like at least one instruction.", true); return false; } return true;
        }
        void Start(int n, bool play) { if (!Ready()) return; Save(); night = n; lift = new Lift(new World(l, n), script); running = true; playing = play; part = 1; hold = 0; say = null; }
        void Stop() { running = playing = false; Say(null); part = 1; lift = new Lift(new World(l, night), new Script(new[] { "" }, l.Words)); }
        void Back()
        {
            playing = false; int n = lift.Steps - 1; if (n < 0) return;
            lift = new Lift(new World(l, night), script); while (lift.Steps < n) lift.Step(); part = 1; say = null;
        }
        void Forward()
        {
            if (lift.W.Over) return; lift.Step(); part = lift.Ticked ? 0 : 1;
            if (lift.W.Incident != null) { playing = false; Say(lift.W.Incident, true); }
            else if (playing && !lift.Busy && Stops(NextLine())) { playing = false; Say($"Stopped before line {NextLine() + 1}."); }
        }
        int NextLine() => lift.Peek;
        // A stop on an else or a blank line means the next line that does something.
        bool Stops(int line) => ed.Breaks.Any(b => b <= line && !script.Code.Any(i => i.Line >= b && i.Line < line));
        void Finish()
        {
            var v = Verdict.Of(l, script);
            if (!v.Passed) { night = v.BadNight; lift = v.Bad; playing = false; part = 1; Say(lift.W.Incident, true); return; }
            Triumph(v);
        }
        void Triumph(Verdict v) { verdict = v; had = Books.Best.TryGetValue(l.Id, out before); Books.Record(l, v.Score); night = l.Nights.Length - 1; lift = v.Runs[night]; playing = false; part = 1; over = Over.Done; }

        void Advance(float dt)
        {
            float sp = Speeds[speed]; if (part < 1) part = Math.Min(1, part + dt * Math.Max(sp, 4));
            if (!running || !playing) return;
            if (lift.W.Won) { hold += dt; if (hold > (speed > 3 ? .25f : .9f)) { hold = 0; if (night + 1 < l.Nights.Length) { Start(night + 1, true); } else Finish(); } return; }
            hold += dt * sp; int guard = 0;
            while (hold >= 0 && playing && !lift.W.Over && guard++ < 4000)
            {
                Forward(); float cost = lift.Ticked ? 1 : sp <= 3 ? .4f : sp <= 6 ? .2f : 0; hold -= cost; if (hold <= 0) break;
            }
            if (lift.W.Over) hold = 0;
        }

        // ── keys ──
        bool Keys()
        {
            while (Term.Next(out var raw))
            {
                var k = Press(raw);
                if (k.What == K.Ctrl && k.C == 'q') { Save(); quit = true; return false; }
                if (over != Over.None) { Overlay(k); if (leave) return false; continue; }
                if (k.What == K.Help || k.What == K.Ctrl && k.C == 'w') { over = Over.Words; wordScroll = 0; continue; }
                if (k.What == K.Ctrl && k.C == 'n') { over = Over.Brief; continue; }
                if (k.What == K.Ctrl && k.C == 'g') { over = Over.Hint; if (hints == 0) hints = 1; continue; }
                if (k.What == K.Ctrl && k.C == 'r') { if (!running) Start(0, true); else if (lift.W.Over && !lift.W.Won) Start(night, true); else Finish(); continue; }
                if (k.What == K.Ctrl && k.C == 't') { if (!running) Start(night, false); else { playing = false; Forward(); } continue; }
                if (k.What == K.Ctrl && k.C == 'o') { Save(); if (running) Stop(); slot = (slot + 1) % 3; Books.Note("slot-" + l.Id, slot.ToString()); Open(); Say($"Program {"ABC"[slot]}. Each level keeps three, so you can write one for speed and one for brevity."); continue; }
                if (k.What == K.Ctrl && k.C == 's') { ed.Changed = true; Save(); Say(Books.Trouble ?? "Saved. It also saves by itself.", Books.Trouble != null); continue; }
                if (running) { if (!RunKey(k)) return false; continue; }
                if (k.What is K.Click or K.Drag)
                {
                    if (k.X >= edX && k.X < edX + edW && k.Y >= edY && k.Y < edY + edH)
                    { int row = k.Y - edY + ed.Scroll; if (k.X < edX + 4 && k.What == K.Click) { if (row < ed.L.Count && !ed.Breaks.Remove(row)) ed.Breaks.Add(row); } else { ed.Idle = 0; ed.Point(Math.Max(0, k.X - edX - 5 + ed.Side), row, k.What == K.Drag); } }
                    continue;
                }
                if (k.What == K.WheelUp) { ed.Handle(new(K.Up), 1); continue; } if (k.What == K.WheelDown) { ed.Handle(new(K.Down), 1); continue; }
                if (k.What == K.Esc) { if (ed.Mark != null) { ed.Mark = null; continue; } Save(); return false; }
                if (ed.Handle(k, edH - 2)) { say = null; Compile(); unsaved = .01f; }
            }
            return true;
        }
        bool RunKey(Key k)
        {
            char ch = k.What == K.Char ? char.ToLowerInvariant(k.C) : '\0';
            if (k.What == K.Esc || ch == 'e') Stop();
            else if (ch == ' ') { if (lift.W.Incident != null) Start(night, true); else { playing = !playing; if (playing) say = null; } }
            else if (k.What == K.Right || ch == '.') { playing = false; say = null; Forward(); }
            else if (k.What == K.Left || ch == ',') Back();
            else if (k.What == K.Up || ch is '+' or '=') Speed(1); else if (k.What == K.Down || ch == '-') Speed(-1);
            else if (ch == 'n') Start((night + 1) % l.Nights.Length, false); else if (ch == 'r') Start(night, playing);
            else if (ch == 'f' || k.What == K.Enter) Finish();
            else if (k.What == K.Click && k.X >= edX && k.X < edX + 4 && k.Y >= edY && k.Y < edY + edH) { int row = k.Y - edY + ed.Scroll; if (row < ed.L.Count && !ed.Breaks.Remove(row)) ed.Breaks.Add(row); }
            return true;
        }
        void Speed(int d) { speed = Math.Clamp(speed + d, 0, Speeds.Length - 1); Books.Note("speed", speed.ToString()); }

        void Overlay(Key k)
        {
            bool close = k.What is K.Esc or K.Enter or K.Click || k.What == K.Char && k.C == ' ';
            switch (over)
            {
                case Over.Words: if (k.What is K.Up or K.WheelUp) wordScroll--; else if (k.What is K.Down or K.WheelDown) wordScroll++; else if (k.What == K.PageDown) wordScroll += 10; else if (k.What == K.PageUp) wordScroll -= 10; else if (close || k.What is K.Help or K.Ctrl) over = Over.None; break;
                case Over.Hint: if (k.What == K.Char && k.C is 'm' or 'M') hints = 2; else if (close || k.What == K.Ctrl) over = Over.None; break;
                case Over.Done:
                    if (k.What == K.Enter) { next = l.No < Levels.All.Length ? Levels.All[l.No] : null; leave = true; }
                    else if (k.What == K.Esc || k.What == K.Char && k.C is 'e' or 'E') { over = Over.None; Stop(); }
                    else if (k.What == K.Char && k.C is 'l' or 'L') { next = null; leave = true; }
                    break;
                default: if (close || k.What == K.Ctrl) over = Over.None; break;
            }
        }

        // ── the picture ──
        bool Frame(float dt)
        {
            ed.Idle += dt; if (unsaved > 0 && (unsaved += dt) > 1.5f) Save();
            if (!Keys()) return false; if (over == Over.None) Advance(dt); if (!Fit()) return true;
            buttons.Clear(); c.Clear(C.Ink); int W = c.W, H = c.H; bool wide = W >= 132, thin = W < Full; int bar = Term.Pads ? 0 : 1; int noteW = wide ? Math.Min(46, W - Hotel.Width - 48) : 0;
            var w = lift.W;
            // header
            c.Fill(0, 0, W, 1, C.Raised); int x = c.Text(1, 0, l.No + "  ", C.Brass, -1, 1); 
            string right = thin ? $"Night {night + 1}/{l.Nights.Length}  {w.Tick}/{l.Dawn}  P{w.Power} " : $"Night {night + 1} of {l.Nights.Length}   Tick {w.Tick,3}  Dawn {l.Dawn}   Power {w.Power,3} "; int nameW = W - right.Length - x - 1; c.Text(x, 0, l.Name.Length > nameW ? l.Name[..(nameW - 1)] + "…" : l.Name, C.Cream, -1, 1); c.Text(W - right.Length, 0, right, running && !w.Won && w.Tick > l.Dawn * .8f ? C.Red : C.Soft);
            int hh = H - 3; if (thin) { int least = w.Top * 2 + 2; hh = running ? Math.Clamp(H - 12, least, w.Top * 3 + 4) : H >= least + 20 ? least : 0; }
            if (hh > 0) Hotel.Draw(c, thin ? (W - Hotel.Width) / 2 : 0, 1, hh, w, part, clock);
            // editor and dials
            var dials = Dials(); edX = Hotel.Width + 1; edY = 2; edW = W - edX - (wide ? noteW + 2 : 0); if (thin) { edX = 0; edY = 1 + hh + (running ? 0 : 1); edW = W; } var rows = new List<List<(string, string)>> { new() }; int used = 0;
            foreach (var d in dials) { int len = d.Item1.Length + d.Item2.Length + 3; if (used + len > edW - 1) { rows.Add(new()); used = 0; } rows[^1].Add(d); used += len; }
            var note = running && w.Incident != null || say != null && sayBad ? Canvas.Wrap(say ?? w.Incident, edW - 3) : null; int extra = note == null ? 0 : note.Count + 2;
            if (thin) { if (rows.Count > 1 && (running || note != null)) rows.RemoveRange(1, rows.Count - 1); if (note != null) { rows.Clear(); extra = Math.Min(note.Count, Math.Max(1, H - 1 - bar - edY)); } }
            edH = thin ? Math.Max(0, H - 1 - bar - edY - rows.Count - extra) : H - 2 - edY - rows.Count - 1 - extra;
            if (!thin) c.Fill(edX - 1, 1, 1, H - 3, C.Ink); int top = edY - 1; if (!thin || !running) {
            c.Fill(edX, top, edW, 1, C.Ink);
            string size = $"{script.Size} {(script.Size == 1 ? "line" : "lines")} "; c.Text(edX + 1, top, "Program ", C.Soft); c.Text(edX + 9, top, "ABC"[slot].ToString(), C.Brass, -1, 1); c.Text(edX + edW - size.Length, top, size, C.Faint); }
            if (running && !thin) { string st = lift.W.Incident != null ? "incident" : lift.W.Won ? "night over" : playing ? "running " + new string('›', speed + 1) : "paused"; c.Text(edX + 13, 1, st, lift.W.Incident != null ? C.Red : C.Green, -1, 4); }
            ed.Draw(c, edX, edY, edW, edH, !running, clock, script, running ? lift.Line : -1, running && lift.Testing ? lift.Tested : null, w.Incident != null);
            int y = edY + edH;
            if (note != null) { c.Fill(edX, y, edW, extra, 0x3A1C22); int ny = thin ? y : y + 1; foreach (var s in note.Take(extra)) c.Text(edX + 2, ny++, s, 0xFFD9C8); y += extra; }
            c.Fill(edX, y, edW, rows.Count + (thin ? 0 : 1), C.Ink);
            foreach (var r in rows) { int dx = edX + 1; foreach (var (a, b) in r) { dx = c.Text(dx, y, a + " ", C.Faint); dx = c.Text(dx, y, b, running ? C.Cream : C.Soft, -1, 1) + 2; } y++; }
            if (wide) Aside(W - noteW, 1, noteW, H - 3);
            // help line
            int hy = H - 1 - bar; c.Fill(0, hy, W, 1, C.Ink); string help = null; int hc = C.Soft;
            if (say != null && !sayBad) help = say;
            else if (say == null && !running && script.Error is { } f && (ed.Idle > 1.1f || f.Line != ed.Y)) { help = $"Line {f.Line + 1}: {f.Message}"; hc = C.Red; }
            else if (!running) { string wd = ed.WordAt(); if (wd is "b" or "c" or "d") wd = "a"; if (wd == "open" && l.Words.Contains("open N")) wd = "open N"; if (l.Words.Contains(wd) && About(wd) is { } t) help = t; else help = l.Banned.Contains(wd) ? "The call wire is down tonight." : null; }
            else if (lift.W.Won) help = night + 1 < l.Nights.Length ? "Everyone is in bed. On to the next night." : "Everyone is in bed.";
            if (thin && help != null && help.Length > W - 2 && edH > 2) { var two = Canvas.Wrap(help.Replace("  ", ": "), W - 2); int up = Math.Min(two.Count, 4); c.Fill(0, H - bar - up, W, up, C.Ink); for (int q = 0; q < up; q++) c.Text(1, H - bar - up + q, two[q], hc); }
            else if (help != null) { int gap = help.IndexOf("  "); if (gap > 0 && hc == C.Soft && say == null) { int hx = c.Code(1, hy, help[..gap], 0, 99); c.Text(hx + 2, hy, help[(gap + 2)..], C.Soft, -1, 0, W - hx - 3); } else c.Text(1, hy, help, hc, -1, 0, W - 2); }
            if (!running) Bar(H - 1, ("^R", "run", Ctl('r')), ("^T", "step", Ctl('t')), ("^W", "words", Ctl('w')), ("^N", "note", Ctl('n')), ("^G", "hint", Ctl('g')), ("^O", "program", Ctl('o')), ("Esc", "ledger", new(K.Esc)), ("^Z", "undo", Ctl('z')), ("^B", "stop here", Ctl('b')), ("^D", "copy line", Ctl('d')), ("^/", "comment", Ctl('/')));
            else if (w.Incident != null) Bar(H - 1, ("←", "step back", new(K.Left)), ("Space", "watch again", Chr(' ')), ("n", "next night", Chr('n')), ("Esc", "edit", new(K.Esc)));
            else Bar(H - 1, ("Space", playing ? "pause" : "play", Chr(' ')), ("←→", "step", new(K.Right)), ("↑↓", "speed", new(K.Up)), ("f", "finish", Chr('f')), ("n", "next night", Chr('n')), ("Esc", "edit", new(K.Esc)));

            Tell(); if (over == Over.Brief) Brief(); else if (over == Over.Words) Words(); else if (over == Over.Hint) Hint(); else if (over == Over.Done) Done();
            return true;
        }

        // Which buttons somebody without a keyboard wants: the words that could come next, or the ones for watching.
        void Tell()
        {
            if (over != Over.None) { Term.Scene("over", over.ToString().ToLowerInvariant() + (over == Over.Hint && hints > 1 ? "2" : "")); return; }
            if (running) { Term.Scene("running", lift.W.Incident != null ? "stuck" : playing ? "playing" : "paused"); return; }
            var ok = l.Words; string before = ed.L[ed.Y][..ed.X].Trim(); string first = before.Split(' ')[0]; IEnumerable<string> next;
            if (before.Contains('#') || before is "up" or "down" or "again") next = []; else if (before == "") next = Script.Verbs; else if (before == "else") next = ["if"]; else if (before == "set") next = Script.Pads;
            else next = Script.Senses.Concat(Script.Pads).Append("none").Concat(Script.Kinds.Skip(1).Where(k => l.Cast.Any(q => q.ToString().ToLowerInvariant() == k))).Concat(["="]).Concat(first is "if" or "while" or "else" ? ["<>", "<", ">", "<=", ">=", "and", "or", "not"] : []).Concat(["+", "-"]).Where(k => k != "=" || first != "go" && first != "open" && first != "wait").Concat("0123456789".Select(d => d.ToString()));
            Term.Scene("editing", string.Join(' ', next.Where(k => ok.Contains(k) || k is "=" && before != "" && first == "set" || char.IsAsciiDigit(k[0]))));
        }

        List<(string, string)> Dials()
        {
            var w = lift.W; var r = new List<(string, string)>(); var ok = l.Words; string F(int f) => f == 0 ? "none" : f.ToString();
            void Add(string word, string v) { if (ok.Contains(word)) r.Add((word, v)); }
            Add("floor", w.Floor.ToString()); Add("call", F(w.Call(Kind.Nobody))); Add("want", F(w.Want(Kind.Nobody))); Add("aboard", w.Riders.Count.ToString()); Add("here", w.Here.ToString().ToLowerInvariant());
            if (l.Cast.Any(k => k is Kind.Reflection or Kind.Inspector)) Add("rider", w.Riders.Count == 0 ? "nobody" : w.Riders[0].Kind.ToString().ToLowerInvariant());
            if (l.Cast.Contains(Kind.Ghost) || l.Cable < 99) Add("load", w.Load.ToString()); if (l.Cable < 99) Add("heft", (w.HereGuest?.Weight ?? 0).ToString()); if (w.SunFloor > 0) Add("sun", F(w.Sun));
            for (int i = 0; i < 4; i++) if (script.Uses(i)) Add(Script.Pads[i], lift.Pads[i].ToString());
            return r;
        }

        // ── the panels ──
        static bool Quiet(string n) => n is "b" or "c" or "d" or "none" or "nobody" or "guest";
        string About(string w) => Script.Help.TryGetValue(w + " KIND", out var t) && l.Words.Contains("open N") ? t : Script.Help.GetValueOrDefault(w);
        int NewWords(int x, int y, int w, int maxY)
        {
            foreach (var n in l.New)
            {
                if (y >= maxY || !Script.Help.TryGetValue(n, out var h) || Quiet(n)) continue; int gap = h.IndexOf("  ");
                c.Code(x, y, h[..gap], 0, 99); foreach (var s in Canvas.Wrap(h[(gap + 2)..], w - 12)) { if (y < maxY) c.Text(x + 12, y++, s, C.Soft); }
            }
            return y;
        }
        void Aside(int x, int y, int w, int h)
        {
            c.Fill(x - 1, y, w + 1, h, C.Ink); int cy = y + 1; c.Text(x, cy++, "A note from the Management", C.Brass, -1, 4); cy++;
            foreach (var s in Letter(w - 2)) if (cy < y + h) c.Rich(x, cy++, s, C.Soft);
            cy++; NewWords(x, cy, w - 1, y + h);
        }
        List<string> Letter(int w)
        {
            var r = Canvas.Wrap(l.Brief, w); return r;
        }
        void Brief()
        {
            bool thin = c.W < Full; int edge = thin ? 2 : 3; c.Dim(.55f); int w = Math.Min(76, c.W - (thin ? 0 : 4)); var text = Letter(w - 2 * edge); int news = l.New.Count(n => Script.Help.ContainsKey(n) && !Quiet(n)); if (c.H < 34 && l.New.Length > 6) news = Math.Min(news, 0);
            int room = c.H - (thin ? 0 : 2), h = Math.Min(room, text.Count + 5 + (news > 0 ? 1 + NewRows(w - 2 * edge) : 0)); int x = (c.W - w) / 2, y = (c.H - h) / 2;
            if (text.Count + 5 + 1 + NewRows(w - 2 * edge) > room) { news = 0; h = Math.Min(room, text.Count + 5); y = (c.H - h) / 2; }
            c.Box(x, y, w, h, C.Panel, C.Brass); c.Text(x + edge, y, $" {l.No}. {l.Name} ", C.Brass, -1, 1); int cy = y + 2;
            int sx = x + w - 3; if (y >= 3) foreach (var k in l.Cast.Where(k => l.New.Contains(k.ToString().ToLowerInvariant()) || l.No == 15).Reverse()) { sx -= 4; Hotel.Sprite(c, sx, (y - 2) * 2, k, 1, false); }
            foreach (var s in text) { if (cy >= y + h - 2) break; c.Rich(x + edge, cy++, s, C.Cream); }
            if (news > 0) { cy++; NewWords(x + edge, cy, w - 2 * edge, y + h - 2); }
            string foot = Term.Pads ? "" : thin ? " Enter: begin " : " Enter: begin   ^W: all the words you know "; c.Text(x + w - foot.Length - 2, y + h - 1, foot, C.Soft);
        }
        int NewRows(int w) { int r = 0; foreach (var n in l.New) if (Script.Help.TryGetValue(n, out var h) && !Quiet(n)) r += Canvas.Wrap(h[(h.IndexOf("  ") + 2)..], w - 12).Count; return r; }
        void Words()
        {
            c.Dim(.55f); bool thin = c.W < Full; int w = Math.Min(92, c.W - (thin ? 0 : 4)), h = c.H - 2, x = (c.W - w) / 2, y = 1, tw = thin ? w - 7 : w - 24; c.Box(x, y, w, h, C.Panel, C.Brass); c.Text(x + 3, y, " Every word you have been taught ", C.Brass, -1, 1);
            var rows = new List<(string a, string b, int k)>(); var ok = l.Words;
            void Part(string title, IEnumerable<string> ws) { var f = ws.Where(q => ok.Contains(q) && Script.Help.ContainsKey(q)).ToList(); if (f.Count == 0) return; if (rows.Count > 0) rows.Add(("", "", 0)); rows.Add((title, "", 1)); foreach (var q in f) { string t = About(q); int g = t.IndexOf("  "); int i = 0; foreach (var s in Canvas.Wrap(t[(g + 2)..], tw)) { if (thin && i == 0) rows.Add((t[..g], "", 2)); rows.Add((i++ == 0 && !thin ? t[..g] : "", s, 2)); } } }
            Part("Things to do", new[] { "go", "open", "open N", "wait", "up", "down", "set" }); Part("Deciding", new[] { "if", "else", "while", "and", "or", "not" });
            Part("Things to ask", Script.Senses.Concat(new[] { "a", "none" })); Part("Guests", Script.Kinds.Skip(1));
            rows.Add(("", "", 0)); rows.Add(("The editor", "", 1));
            foreach (var (a, b) in new[] { ("Tab", "finishes a word, or indents. Shift+Tab goes the other way."), ("^R  ^T", "run, step one line. ^R again skips to the verdict."), ("^Z  ^Y", "undo, redo."), ("^X ^C ^V", "cut, copy, paste. With nothing selected, the whole line."), ("^D", "duplicate the line."), ("^K", "delete to the end of the line."), ("^/", "comment a line out, or back in. Comments start with # and are free."), ("^B", "stop here: the lift pauses before this line. Or click the line number."), ("Shift+arrows", "select. So does dragging the mouse."), ("Opt+↑↓", "move a line up or down, if your terminal passes it on."), ("^Q", "save and quit.") }) { int i = 0; foreach (var s in Canvas.Wrap(b, tw)) { if (thin && i == 0) rows.Add((a, "", 3)); rows.Add((i++ == 0 && !thin ? a : "", s, 3)); } }
            wordScroll = Math.Clamp(wordScroll, 0, Math.Max(0, rows.Count - (h - 4)));
            for (int j = 0; j < h - 4 && j + wordScroll < rows.Count; j++) { var (a, b, k) = rows[j + wordScroll]; if (k == 1) c.Text(x + 3, y + 2 + j, a, C.Brass, -1, 4); else { if (k == 3) c.Text(x + 3, y + 2 + j, a, C.Cream); else c.Code(x + 3, y + 2 + j, a, 0, 99); c.Text(x + (thin ? 5 : 19), y + 2 + j, b, C.Soft); } }
            c.Text(x + 3, y + h - 1, rows.Count > h - 4 ? " ↑↓ more   Esc close " : " Esc close ", C.Soft);
        }
        void Hint()
        {
            c.Dim(.45f); int w = Math.Min(70, c.W - 6); var a = Canvas.Wrap(l.Hint1, w - 6); var b = hints > 1 ? Canvas.Wrap(l.Hint2, w - 6) : new(); int h = a.Count + b.Count + 6 + (b.Count > 0 ? 1 : 0), x = (c.W - w) / 2, y = (c.H - h) / 2;
            c.Box(x, y, w, h, C.Panel, C.Violet); c.Text(x + 3, y, " The night porter leans over ", C.Violet, -1, 1); int cy = y + 2; foreach (var s in a) c.Rich(x + 3, cy++, s, C.Cream); if (b.Count > 0) { cy++; foreach (var s in b) c.Rich(x + 3, cy++, s, C.Cream); }
            c.Text(x + 3, y + h - 2, Term.Pads ? "" : hints > 1 ? "Esc: thank him" : c.W < Full ? "m: plainer please   Esc: thanks" : "m: ask him to be plainer    Esc: thank him", C.Faint);
        }
        void Done()
        {
            c.Dim(.6f); bool thin = c.W < Full; int w = Math.Min(66, c.W - (thin ? 0 : 6)); var t = Canvas.Wrap(l.After, w - 6); var at = thin ? (now: 10, better: 0, best: 17, house: 24, mark: 31) : (now: 14, better: 20, best: 29, house: 41, mark: 48); int h = Math.Min(c.H, t.Count + 13), x = (c.W - w) / 2, y = (c.H - h) / 2; c.Box(x, y, w, h, C.Panel, C.Brass);
            c.Text(x + 3, y, " Everyone is where they asked to be ", C.Brass, -1, 1); int cy = y + 2; foreach (var s in t) c.Rich(x + 3, cy++, s, C.Cream); cy++;
            c.Text(x + at.now, cy, thin ? "this" : "this program", C.Faint); c.Text(x + at.best, cy, thin ? "best" : "your best", C.Faint); c.Text(x + at.house, cy, thin ? "house" : "house record", C.Faint); cy++; var s0 = verdict.Score; var best = Books.Best[l.Id];
            void Row(string n, int v, int was, int b, int house) { bool rec = v <= house; c.Text(x + 3, cy, n, C.Soft); c.Text(x + at.now, cy, v.ToString(), rec ? C.Brass : C.Cream, -1, 1); if (had && v < was && !thin) c.Text(x + at.better, cy, "better", C.Green, -1, 4); c.Text(x + at.best, cy, b.ToString(), C.Soft); c.Text(x + at.house, cy, house.ToString(), C.Soft); c.Text(x + at.mark, cy, b < house ? "◆ beaten" : b == house ? "◆ equalled" : "◇", b <= house ? C.Brass : C.Faint); cy++; }
            Row("Time", s0.Time, before.Time, best.Time, l.House.Time); Row("Lines", s0.Lines, before.Lines, best.Lines, l.House.Lines); Row("Power", s0.Power, before.Power, best.Power, l.House.Power); cy++;
            bool sweep = s0.Time <= l.House.Time && s0.Lines <= l.House.Lines && s0.Power <= l.House.Power;
            foreach (var s in sweep ? new[] { "All three, with one program.", "The brass plate is being engraved." } : new[] { "Time, lines and power often pull against each other.", "It need not be the same program that takes all three." }) foreach (var q in Canvas.Wrap(s, w - 5)) if (cy < y + h - 2) c.Text(x + 3, cy++, q, C.Faint, -1, 4);
            string foot = l.No < Levels.All.Length ? "Enter: next shift   e: improve this one   l: ledger" : "Enter: go home   e: improve this one"; if (Term.Pads) foot = ""; else if (thin) foot = "Enter: next   e: improve   l: ledger"; c.Text(x + 3, y + h - 2, foot, C.Soft);
        }
    }
}
