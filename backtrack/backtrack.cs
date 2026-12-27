#!/usr/bin/env dotnet
#:property Nullable=disable
#:property AssemblyName=backtrack
#:property PublishAot=false
#:property Optimize=true
#:property AllowUnsafeBlocks=true

// BACKTRACK: watch a .NET regular expression run, as a train on a railway.
//
//   dotnet run backtrack.cs                                 open it and start typing
//   dotnet run backtrack.cs -- '^\d+-\w+$' 'some text'      open it on a pattern and a text
//   dotnet run backtrack.cs -- --why 'pattern' 'text'       just say why, no railway
//   dotnet run backtrack.cs -- check                        compare its engine with the real one
//   dotnet run backtrack.cs -- --help                       the rest
//
// One file, no packages, no network. Read in this order:
//   Parser      pattern to tree, following RegexParser in .NET 11
//   Code        tree to instructions
//   Engine      runs them, and writes down every step
//   Check       makes random patterns and compares the Engine with System.Text.RegularExpressions
//   Words       says things in English
//   Verdict     why it matched or didn't, and what would change that
//   Danger      looks for patterns that blow up, and proves it on the real Regex
//   Track       lays the pattern out as a railway
//   Term, App   the screen and the keys
//
// How it stays honest. The real Regex decides whether a pattern is valid, what every character
// class, escape and case rule means (each one is compiled on its own and asked about one
// character at a time), and which suggestions and warnings are shown. Only the order of
// events comes from the engine in this file, and its result is compared with Regex.Match
// every time you change something. If the two ever differ, it says so.

using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;

return await App.Start(args);

// ───────────────────────────── the tree ─────────────────────────────

enum Kind { Empty, Lit, Set, Assert, Ref, Seq, Alt, Loop, Cap, Group, Look, Atomic, IfRef, IfExpr }

sealed class Node
{
    public Kind K; public int Id, From, To; public List<Node> Kids = new(); public Node Up;
    public string Src;                                  // the pattern text of an atom
    public string Lit; public int[] At;                 // a run of plain characters, and where each one is in the pattern
    public int Min, Max; public bool Lazy;              // Loop
    public int Cap = -1, Uncap = -1; public string Name, Other;// Cap, Ref, IfRef
    public bool Neg, Behind;                            // Look
    public char Code;                                   // Assert: ^ $ A Z z G b B
    public RegexOptions Opt;
    public CharTest[] Tests;
    public bool Rtl => (Opt & RegexOptions.RightToLeft) != 0;
    public bool Way => K == Kind.Look ? Up.Rtl : Rtl;      // which way a train reaches it: a lookbehind reads backwards inside only
    public IEnumerable<Node> All() { yield return this; foreach (var k in Kids) foreach (var n in k.All()) yield return n; }
    public Node Add(Node k) { Kids.Add(k); k.Up = this; return this; }
    public bool InLook { get { for (var n = Up; n != null; n = n.Up) if (n.K == Kind.Look || n.K == Kind.IfExpr && n.Kids[0].All().Contains(this)) return true; return false; } }
}

/// One character's worth of pattern. The real Regex answers; the answers are remembered.
sealed class CharTest
{
    readonly Regex rx; readonly byte[] known; public readonly string Src; public readonly RegexOptions Opt; readonly int plain = -1;
    const RegexOptions Matters = RegexOptions.IgnoreCase | RegexOptions.ECMAScript | RegexOptions.CultureInvariant | RegexOptions.Singleline | Any.NewLine;
    static readonly Dictionary<(string, RegexOptions), CharTest> all = new();
    CharTest(string src, RegexOptions o, int plain) { Src = src; Opt = o; this.plain = plain; if (plain < 0) { rx = new Regex(@"\A(?:" + src + @")\z", Fix(o)); known = new byte[65536]; } }
    static RegexOptions Fix(RegexOptions o) => (o & RegexOptions.ECMAScript) != 0 ? o & (RegexOptions.ECMAScript | RegexOptions.IgnoreCase) : o;
    public static CharTest Of(string src, RegexOptions o, int plain = -1)
    {
        o &= Matters; if (plain >= 0 && (o & RegexOptions.IgnoreCase) == 0) o = 0; else plain = -1;
        lock (all) { if (all.Count > 3000) all.Clear(); return all.TryGetValue((src, o), out var t) ? t : all[(src, o)] = new CharTest(src, o, plain); }
    }
    public static CharTest Char(char c, RegexOptions o) => Of($"\\u{(int)c:X4}", o, c);
    public bool Has(char c)
    {
        if (plain >= 0) return c == plain;
        if (known[c] == 0) { Span<char> s = [c]; known[c] = (byte)(rx.IsMatch(s) ? 1 : 2); }
        return known[c] == 1;
    }
    const string Nice = "a1A x_-.,;:/@#!?=+*'\"()[]{}<>&%$~\n\t\r";
    public char Sample(Random r, Func<char, bool> also = null)
    {
        if (plain >= 0) return (char)plain;
        for (int i = 0; i < 12 && r != null; i++) { char c = Nice[r.Next(Nice.Length)]; if (Has(c) && (also == null || also(c))) return c; }
        foreach (char c in Nice) if (Has(c) && (also == null || also(c))) return c;
        for (int c = 33; c < 0x3000; c++) if (Has((char)c) && (also == null || also((char)c))) return (char)c;
        return '\0';
    }
}

static class Any
{
    public const RegexOptions NewLine = (RegexOptions)0x0800;      // RegexOptions.AnyNewLine, new in .NET 11
    static readonly CharTest word = CharTest.Of(@"\w|\u200D|\u200C", 0), ecma = CharTest.Of(@"[a-zA-Z0-9_\u0130]", 0);
    public static bool Word(char c) => word.Has(c);
    public static bool EcmaWord(char c) => ecma.Has(c);
}

// ───────────────────────────── Parser ─────────────────────────────

/// Only ever sees patterns the real Regex has already accepted, so it doesn't look for mistakes.
sealed class Parser
{
    readonly string p; readonly Regex real; readonly HashSet<int> slots; readonly bool ecma; int pos, auto = 1, ids; RegexOptions opt; bool plainNext, counting;
    Dictionary<int, int> firstAt = new(), seenAt = new();
    Parser(string p, Regex real) { this.p = p; this.real = real; slots = [.. real.GetGroupNumbers()]; ecma = (real.Options & RegexOptions.ECMAScript) != 0; }

    public static Node Parse(string pattern, Regex real)
    {
        var x = new Parser(pattern, real);
        if (x.ecma) { x.counting = true; x.Go(); x.counting = false; x.firstAt = x.seenAt; x.seenAt = new(); }      // there, whether \1 is a backreference depends on where group 1 is
        var root = x.Go(); int id = 0; foreach (var n in root.All()) n.Id = id++; return root;
    }
    Node Go() { pos = 0; auto = 1; opt = real.Options; plainNext = false; var body = Body(); var g = New(Kind.Cap, 0); g.Cap = 0; g.Name = "0"; g.To = p.Length; return g.Add(body); }

    Node New(Kind k, int from) => new() { K = k, From = from, To = pos, Opt = opt, Id = ids++ };
    bool X => (opt & RegexOptions.IgnorePatternWhitespace) != 0;
    static bool Space(char c) => c == ' ' || c is >= '\t' and <= '\r';

    void Blank()
    {
        while (true)
        {
            if (X) while (pos < p.Length && Space(p[pos])) pos++;
            if (X && pos < p.Length && p[pos] == '#') { pos = p.IndexOf('\n', pos); if (pos < 0) pos = p.Length; }
            else if (pos + 2 < p.Length && p[pos] == '(' && p[pos + 1] == '?' && p[pos + 2] == '#') pos = p.IndexOf(')', pos) + 1;
            else return;
        }
    }

    bool Quantifier()
    {
        if (pos >= p.Length) return false; char c = p[pos]; if (c is '*' or '+' or '?') return true; if (c != '{') return false;
        int i = pos + 1, d = i; while (i < p.Length && char.IsAsciiDigit(p[i])) i++; if (i == d || i == p.Length) return false; if (p[i] == '}') return true; if (p[i] != ',') return false;
        i++; while (i < p.Length && char.IsAsciiDigit(p[i])) i++; return i < p.Length && p[i] == '}';
    }
    int Number() { long v = 0; while (pos < p.Length && char.IsAsciiDigit(p[pos])) v = Math.Min(int.MaxValue, v * 10 + p[pos++] - '0'); return (int)v; }

    /// Everything up to the closing bracket: branches of sequences.
    Node Body(bool single = false)
    {
        int from = pos; var alts = new List<Node>(); var seq = New(Kind.Seq, pos);
        void Done() { seq.To = pos; Merge(seq); alts.Add(seq.Kids.Count == 1 ? seq.Kids[0] : seq.Kids.Count == 0 ? Empty(seq.From) : seq); }
        while (true)
        {
            Blank(); if (pos >= p.Length || p[pos] == ')') break;
            if (p[pos] == '|') { Done(); pos++; seq = New(Kind.Seq, pos); continue; }
            var atom = Atom(); if (atom == null) continue;                    // (?i) and friends
            Blank(); if (Quantifier()) atom = Quantify(atom);
            seq.Add(atom);
        }
        Done(); if (alts.Count == 1) return alts[0];
        var a = New(Kind.Alt, from); foreach (var k in alts) a.Add(k); return a;
    }
    Node Empty(int at) { var n = New(Kind.Empty, at); return n; }

    static void Merge(Node seq)
    {
        for (int i = 0; i + 1 < seq.Kids.Count;)
        {
            Node a = seq.Kids[i], b = seq.Kids[i + 1];
            if (a.K == Kind.Lit && b.K == Kind.Lit && a.Opt == b.Opt) { a.Lit += b.Lit; a.At = [.. a.At, .. b.At]; a.Tests = [.. a.Tests, .. b.Tests]; a.To = b.To; seq.Kids.RemoveAt(i + 1); } else i++;
        }
    }

    Node Quantify(Node a)
    {
        int min, max; char c = p[pos++];
        if (c == '*') (min, max) = (0, int.MaxValue); else if (c == '+') (min, max) = (1, int.MaxValue); else if (c == '?') (min, max) = (0, 1);
        else { min = max = Number(); if (p[pos] == ',') { pos++; max = p[pos] == '}' ? int.MaxValue : Number(); } pos++; }
        int end = pos; Blank(); bool lazy = false; if (pos < p.Length && p[pos] == '?') { pos++; end = pos; lazy = true; }
        if (min == 1 && max == 1) return a;
        var n = New(max == 0 ? Kind.Empty : Kind.Loop, a.From); n.To = end; n.Min = min; n.Max = max; n.Lazy = lazy; return max == 0 ? n : n.Add(a);
    }

    Node Atom()
    {
        int s = pos; char c = p[pos++];
        switch (c)
        {
            case '[': SkipClass(); return Set(s);
            case '.': return Set(s);
            case '^': return Assert('^', s);
            case '$': return Assert('$', s);
            case '(': return Open(s);
            case '\\': return Escape(s);
            default: return Lit(c, s);
        }
    }
    Node Set(int s) { var n = New(Kind.Set, s); n.Src = p[s..pos]; n.Tests = [CharTest.Of(n.Src, opt)]; return n; }
    Node Assert(char code, int s) { var n = New(Kind.Assert, s); n.Code = code; n.Src = p[s..pos]; return n; }
    Node Lit(char c, int s) { var n = New(Kind.Lit, s); n.Lit = c.ToString(); n.Src = p[s..pos]; n.At = [s]; n.Tests = [CharTest.Char(c, opt)]; return n; }

    Node Escape(int s)
    {
        char c = p[pos];
        switch (c)
        {
            case 'b' or 'B' or 'A' or 'G' or 'z' or 'Z': pos++; return Assert(c, s);
            case 'w' or 'W' or 's' or 'S' or 'd' or 'D': pos++; return Set(s);
            case 'p' or 'P': pos = p.IndexOf('}', pos) + 1; return Set(s);
        }
        int back = pos; char close = '\0'; bool angled = false;
        if (c == 'k') { pos++; close = p[pos++] == '\'' ? '\'' : '>'; angled = true; c = p[pos]; }
        else if (c is '<' or '\'' && pos + 1 < p.Length) { angled = true; close = c == '\'' ? '\'' : '>'; c = p[++pos]; }
        if (angled && char.IsAsciiDigit(c)) { int n = Number(); if (pos < p.Length && p[pos++] == close) return Ref(n, s); }
        else if (!angled && c is >= '1' and <= '9')
        {
            if (ecma)
            {
                int cap = -1, n = c - '0', here = pos - 1, top = slots.Max() + 1;
                while (n <= top) { if (slots.Contains(n) && firstAt.TryGetValue(n, out int at) && at < here) cap = n; pos++; if (pos == p.Length || !char.IsAsciiDigit(c = p[pos])) break; n = n * 10 + c - '0'; }
                if (cap >= 0) return Ref(cap, s);
            }
            else { int n = Number(); if (slots.Contains(n)) return Ref(n, s); }
        }
        else if (angled && Any.Word(c)) { string name = Name(); if (pos < p.Length && p[pos++] == close) return Ref(real.GroupNumberFromName(name), s); }
        pos = back; return Lit(CharEscape(), s);
    }
    Node Ref(int cap, int s) { var n = New(Kind.Ref, s); n.Cap = cap; n.Name = real.GroupNameFromNumber(cap); n.Src = p[s..pos]; return n; }
    string Name() { int s = pos; while (pos < p.Length && Any.Word(p[pos])) pos++; return p[s..pos]; }

    char CharEscape()
    {
        char c = p[pos++];
        if (c is >= '0' and <= '7') { pos--; int v = 0; for (int k = 0; k < 3 && pos < p.Length && p[pos] is >= '0' and <= '7'; k++) { v = v * 8 + p[pos++] - '0'; if (ecma && v >= 0x20) break; } return (char)(v & 0xFF); }
        int hex(int n) { int v = Convert.ToInt32(p.Substring(pos, n), 16); pos += n; return v; }
        return c switch { 'x' => (char)hex(2), 'u' => (char)hex(4), 'a' => '\a', 'b' => '\b', 'e' => '\x1b', 'f' => '\f', 'n' => '\n', 'r' => '\r', 't' => '\t', 'v' => '\v', 'c' => (char)(char.ToUpperInvariant(p[pos++]) - '@'), _ => c };
    }

    /// Finds the end of a [class], with the same rules as the real one for ], - and nested [ ].
    void SkipClass()
    {
        bool first = true, range = false, fresh = true; int depth = 0;
        while (true)
        {
            if (fresh) { fresh = false; first = true; if (p[pos] == '^') { pos++; if (ecma && p[pos] == ']') first = false; } }
            bool escaped = false; char c = p[pos++];
            if (c == ']') { if (!first) { if (depth-- == 0) return; range = false; first = false; continue; } }
            else if (c == '\\' && pos < p.Length)
            {
                c = p[pos++];
                if (c is 'D' or 'd' or 'S' or 's' or 'W' or 'w') { first = false; continue; }
                if (c is 'p' or 'P') { pos = p.IndexOf('}', pos) + 1; first = false; continue; }
                if (c == '-') { range = false; first = false; continue; }
                pos--; c = CharEscape(); escaped = true;
            }
            if (range) { range = false; if (c == '[' && !escaped && !first) { depth++; fresh = true; continue; } }
            else if (pos + 1 < p.Length && p[pos] == '-' && p[pos + 1] != ']') { range = true; pos++; }
            else if (pos < p.Length && c == '-' && !escaped && p[pos] == '[' && !first) { pos++; depth++; fresh = true; continue; }
            first = false;
        }
    }

    Node Open(int s)
    {
        var was = opt; Node g;
        if (pos >= p.Length || p[pos] != '?')
        {
            if ((opt & RegexOptions.ExplicitCapture) != 0 || plainNext) { plainNext = false; g = New(Kind.Group, s); } else g = Capture(auto++, -1, s);
            return Close(g, was);
        }
        pos++; char c = p[pos++], close = '>'; if (counting) plainNext = false;
        switch (c)
        {
            case ':': g = New(Kind.Group, s); break;
            case '=': case '!': opt &= ~RegexOptions.RightToLeft; g = New(Kind.Look, s); g.Neg = c == '!'; break;
            case '>': g = New(Kind.Atomic, s); break;
            case '\'': close = '\''; goto case '<';
            case '<':
                c = p[pos++];
                if (c is '=' or '!' && close == '>') { opt |= RegexOptions.RightToLeft; g = New(Kind.Look, s); g.Behind = true; g.Neg = c == '!'; break; }
                pos--; int cap = -1, uncap = -1; if (c != '-') cap = Slot(); if (p[pos] == '-') { pos++; uncap = Slot(); }
                pos++; g = Capture(cap, uncap, s); break;
            case '(':
                int paren = pos;
                if (char.IsAsciiDigit(p[pos])) { int n = Number(); pos++; return Close(IfRef(n, s), was); }
                if (Any.Word(p[pos])) { string name = Name(); int n = real.GroupNumberFromName(name); if (n >= 0 && pos < p.Length && p[pos] == ')') { pos++; return Close(IfRef(n, s), was); } }
                pos = paren - 1; plainNext = true; g = New(Kind.IfExpr, s); int t = pos++; g.Add(Open(t)); return Close(g, was);
            default:
                pos--; Options(); c = p[pos++]; if (c == ')') return null;    // the options stay on until the enclosing bracket closes
                g = New(Kind.Group, s); break;
        }
        return Close(g, was);
    }
    int Slot() => char.IsAsciiDigit(p[pos]) ? Number() : real.GroupNumberFromName(Name());
    Node Capture(int cap, int uncap, int s)
    {
        var g = New(Kind.Cap, s); g.Cap = cap; g.Uncap = uncap; if (uncap >= 0) g.Other = real.GroupNameFromNumber(uncap); g.Name = cap >= 0 ? real.GroupNameFromNumber(cap) : null; if (cap >= 0) seenAt.TryAdd(cap, s); return g;
    }
    Node IfRef(int n, int s) { var g = New(Kind.IfRef, s); g.Cap = n; g.Name = real.GroupNameFromNumber(n); return g; }
    Node Close(Node g, RegexOptions was)
    {
        int inside = pos; var b = Body();
        if (g.K is Kind.IfRef or Kind.IfExpr) { if (b.K == Kind.Alt && b.Kids.Count == 2 && b.From == inside) { g.Add(b.Kids[0]); g.Add(b.Kids[1]); } else { g.Add(b); g.Add(Empty(pos)); } }
        else g.Add(b);
        pos++; g.To = pos; opt = was; return g;
    }
    void Options()
    {
        for (bool off = false; pos < p.Length; pos++)
        {
            char c = p[pos]; if (c == '-') { off = true; continue; } if (c == '+') { off = false; continue; }
            var o = char.ToLowerInvariant(c) switch { 'i' => RegexOptions.IgnoreCase, 'm' => RegexOptions.Multiline, 'n' => RegexOptions.ExplicitCapture, 's' => RegexOptions.Singleline, 'x' => RegexOptions.IgnorePatternWhitespace, _ => RegexOptions.None };
            if (o == 0) return; opt = off ? opt & ~o : opt | o;
        }
    }
}

// ───────────────────────────── Code ─────────────────────────────

enum Op { Char, Assert, Ref, Split, Jump, LoopIn, LoopEnd, CapIn, CapOut, AtomicIn, AtomicOut, LookIn, LookOut, NegIn, NegOut, IfRef, IfIn, IfOut, Match }

sealed class Ins { public Op O; public Node N; public int I, To; }     // I: which character of a run, or which branch. To: where it jumps

sealed class Code
{
    public readonly List<Ins> List = new(); public readonly Node Root; public readonly int Slots; public readonly int[] Dist; public readonly Node[] Nodes; public readonly bool Rtl;
    readonly Dictionary<int, int> bodyCost = new();
    public Code(Node root, Regex real)
    {
        Root = root; Nodes = [.. root.All()]; Slots = real.GetGroupNumbers().Max() + 1; Rtl = real.RightToLeft; Emit(root); Add(Op.Match, root); Dist = Distances();
    }
    Ins Add(Op o, Node n, int i = 0) { var x = new Ins { O = o, N = n, I = i }; List.Add(x); return x; }
    void Emit(Node n)
    {
        switch (n.K)
        {
            case Kind.Empty: break;
            case Kind.Lit: for (int i = 0; i < n.Lit.Length; i++) Add(Op.Char, n, n.Rtl ? n.Lit.Length - 1 - i : i); break;
            case Kind.Set: Add(Op.Char, n); break;
            case Kind.Assert: Add(Op.Assert, n); break;
            case Kind.Ref: Add(Op.Ref, n); break;
            case Kind.Seq: if (n.Rtl) for (int i = n.Kids.Count - 1; i >= 0; i--) Emit(n.Kids[i]); else foreach (var k in n.Kids) Emit(k); break;
            case Kind.Group: Emit(n.Kids[0]); break;
            case Kind.Alt:
                var ends = new List<Ins>();
                for (int i = 0; i < n.Kids.Count; i++) { bool last = i == n.Kids.Count - 1; var s = last ? null : Add(Op.Split, n, i + 1); Emit(n.Kids[i]); if (!last) { ends.Add(Add(Op.Jump, n)); s.To = List.Count; } }
                foreach (var e in ends) e.To = List.Count; break;
            case Kind.Loop: var li = Add(Op.LoopIn, n); int body = List.Count; Emit(n.Kids[0]); li.To = List.Count; Add(Op.LoopEnd, n).To = body; break;
            case Kind.Cap: Add(Op.CapIn, n); Emit(n.Kids[0]); Add(Op.CapOut, n); break;
            case Kind.Atomic: Add(Op.AtomicIn, n); Emit(n.Kids[0]); Add(Op.AtomicOut, n); break;
            case Kind.Look: var l = Add(n.Neg ? Op.NegIn : Op.LookIn, n); Emit(n.Kids[0]); Add(n.Neg ? Op.NegOut : Op.LookOut, n); l.To = List.Count; break;
            case Kind.IfRef: { var f = Add(Op.IfRef, n); Emit(n.Kids[0]); var j = Add(Op.Jump, n); f.To = List.Count; Emit(n.Kids[1]); j.To = List.Count; break; }
            case Kind.IfExpr: { var f = Add(Op.IfIn, n); Emit(n.Kids[0]); Add(Op.IfOut, n); Emit(n.Kids[1]); var j = Add(Op.Jump, n); f.To = List.Count; Emit(n.Kids[2]); j.To = List.Count; break; }
        }
    }

    /// The fewest successful tests between each instruction and the end of the line. "Closest try" means smallest.
    int[] Distances()
    {
        var cost = new Dictionary<Node, int>();
        int Cost(Node n) => cost.TryGetValue(n, out int c) ? c : cost[n] = Math.Min(1000000, n.K switch
        {
            Kind.Lit => n.Lit.Length, Kind.Set or Kind.Assert or Kind.Ref => 1, Kind.Empty => 0, Kind.Look => 1, Kind.Alt => n.Kids.Min(Cost), Kind.Loop => (int)Math.Min(1000000L, (long)n.Min * Cost(n.Kids[0])),
            Kind.IfRef => n.Kids.Min(Cost), Kind.IfExpr => Math.Min(Cost(n.Kids[1]), Cost(n.Kids[2])), _ => n.Kids.Sum(Cost)
        });
        foreach (var n in Nodes) if (n.K == Kind.Loop) bodyCost[n.Id] = Cost(n.Kids[0]);
        var d = new int[List.Count];
        for (int i = List.Count - 2; i >= 0; i--)
        {
            var x = List[i]; d[i] = x.O switch { Op.Char or Op.Assert or Op.Ref => 1 + d[i + 1], Op.Split or Op.IfRef => Math.Min(d[i + 1], d[x.To]), Op.Jump => d[x.To], Op.LoopIn => d[x.To] + Cost(x.N), Op.NegIn => 1 + d[x.To], Op.IfIn => Math.Min(d[i + 1], d[x.To]), Op.LookOut or Op.NegOut => 0, _ => d[i + 1] };
            if (x.O == Op.LookIn) d[i] = 1 + d[x.To];
        }
        return d;
    }
    /// The same, counting the rounds that the loops we are inside still owe.
    public long Left(int pc, Frame f) { long d = Dist[pc]; for (; f != null; f = f.Up) if (f.N.K == Kind.Loop && f.A < 0) d += (long)-f.A * bodyCost[f.N.Id]; else if (f.N.K == Kind.Look) d = 0; return d; }
}

// ───────────────────────────── Engine ─────────────────────────────

sealed class Frame(Node n, int a, int b, Fork fork, Frame up) { public readonly Node N = n; public readonly int A = a, B = b; public readonly Fork Fork = fork; public readonly Frame Up = up; }
sealed class Cap(int at, int len, Cap before) { public readonly int At = at, Len = len; public readonly Cap Before = before; }

/// A junction the train can come back to. They form a linked list, newest first: that list is the backtracking stack.
sealed class Fork(int pc, int pos, Node n, int info, Why why, Frame frames, Cap[] caps, Fork next)
{
    public readonly int Pc = pc, Pos = pos, Info = info, Depth = next == null ? 1 : next.Depth + 1; public readonly Node N = n; public readonly Why Why = why; public readonly Frame Frames = frames; public readonly Cap[] Caps = caps; public readonly Fork Next = next;
}

enum Why : byte { Branch, GiveBack, TakeMore, NotThere, Else }
enum Did : byte { Depart, Yes, No, Reverse, Cut, SideIn, SideOut, Forbidden, Arrive, NoMore }

struct Step
{
    public Did D; public Why W; public Node N; public int I, Pos, After, Start, Pc, Info; public Fork Forks; public Cap[] Caps; public Frame Frames;
}

sealed class Run
{
    public bool Match, Tired; public int Index, Length; public Cap[] Caps; public long Steps, Reverses; public List<Step> Log; public int Starts;
}

sealed class Engine(Code prog, string text)
{
    readonly List<Ins> code = prog.List; readonly bool ecma = (prog.Root.Opt & RegexOptions.ECMAScript) != 0; readonly Dictionary<(int, int), bool> asked = new();

    public Run Go(int from, int keep, long limit, CancellationToken stop = default)
    {
        var r = new Run { Log = keep > 0 ? new(Math.Min(keep, 4096)) : null }; int dir = prog.Rtl ? -1 : 1;
        for (int s = from; s >= 0 && s <= text.Length; s += dir) { r.Starts++; if (Try(s, from, r, keep, limit, stop)) return r; if (r.Tired) return r; }
        Note(r, keep, new Step { D = Did.NoMore, Start = -1, Pos = from, After = from }); return r;
    }

    static void Note(Run r, int keep, in Step s) { r.Steps++; if (r.Log != null && r.Log.Count < keep) r.Log.Add(s); }

    bool Try(int start, int origin, Run r, int keep, long limit, CancellationToken stop)
    {
        int pc = 0, pos = start; Frame fr = null; Fork forks = null; Cap[] caps = new Cap[prog.Slots];
        void Log(Did d, Node n, int i, int before, int after, int at, int info = 0, Why w = 0)
        { r.Steps++; if (r.Log != null && r.Log.Count < keep) r.Log.Add(new Step { D = d, N = n, I = i, Pos = before, After = after, Start = start, Pc = at, Info = info, W = w, Forks = forks, Caps = caps, Frames = fr }); }
        Log(Did.Depart, prog.Root, 0, pos, pos, 0);
        while (true)
        {
            if (r.Steps > limit || (r.Steps & 4095) == 0 && stop.IsCancellationRequested) { r.Tired = true; return false; }
            var x = code[pc]; var n = x.N; bool ok = true;
            switch (x.O)
            {
                case Op.Char:
                    int c = n.Rtl ? pos - 1 : pos; ok = c >= 0 && c < text.Length && n.Tests[x.I].Has(text[c]); int to = ok ? n.Rtl ? pos - 1 : pos + 1 : pos;
                    Log(ok ? Did.Yes : Did.No, n, x.I, pos, to, pc); pos = to; pc++; break;
                case Op.Assert: ok = Holds(n, pos, origin); Log(ok ? Did.Yes : Did.No, n, 0, pos, pos, pc); pc++; break;
                case Op.Ref: { int was = pos; ok = Echo(n, caps[n.Cap], ref pos); Log(ok ? Did.Yes : Did.No, n, 0, was, pos, pc); pc++; break; }
                case Op.Split: forks = new Fork(x.To, pos, n, x.I, Why.Branch, fr, caps, forks); pc++; break;
                case Op.Jump: pc = x.To; break;
                case Op.LoopIn: if (n.Min == 0) { fr = new Frame(n, 0, -1, null, fr); pc = x.To; } else { fr = new Frame(n, 1 - n.Min, pos, null, fr); pc++; } break;
                case Op.LoopEnd:
                {
                    int count = fr.A, mark = fr.B, spare = n.Max == int.MaxValue ? int.MaxValue : n.Max - n.Min; var outer = fr.Up;
                    if (count < 0) { fr = new Frame(n, count + 1, pos, null, outer); pc = x.To; break; }
                    if (count >= spare || pos == mark) { fr = outer; pc++; break; }
                    if (n.Lazy) { forks = new Fork(x.To, pos, n, count + n.Min, Why.TakeMore, new Frame(n, count + 1, pos, null, outer), caps, forks); fr = outer; pc++; }
                    else { forks = new Fork(pc + 1, pos, n, count + n.Min, Why.GiveBack, outer, caps, forks); fr = new Frame(n, count + 1, pos, null, outer); pc = x.To; }
                    break;
                }
                case Op.CapIn: fr = new Frame(n, pos, 0, null, fr); pc++; break;
                case Op.CapOut:
                    if (n.Uncap >= 0 && caps[n.Uncap] == null) { ok = false; Log(Did.No, n, 0, pos, pos, pc); break; }
                    caps = Keep(caps, n, Math.Min(fr.A, pos), Math.Max(fr.A, pos)); fr = fr.Up; pc++; break;
                case Op.AtomicIn: fr = new Frame(n, 0, 0, forks, fr); pc++; break;
                case Op.AtomicOut: { int gone = (forks?.Depth ?? 0) - (fr.Fork?.Depth ?? 0); forks = fr.Fork; fr = fr.Up; if (gone > 0) Log(Did.Cut, n, 0, pos, pos, pc, gone); pc++; break; }
                case Op.LookIn: Log(Did.SideIn, n, 0, pos, pos, pc); fr = new Frame(n, pos, 0, forks, fr); pc++; break;
                case Op.LookOut: { int was = pos; pos = fr.A; forks = fr.Fork; fr = fr.Up; Log(Did.SideOut, n, 0, was, pos, pc); pc++; break; }
                case Op.NegIn: { Log(Did.SideIn, n, 0, pos, pos, pc); var below = forks; forks = new Fork(x.To, pos, n, 0, Why.NotThere, fr, caps, forks); fr = new Frame(n, pos, 0, below, fr); pc++; break; }
                case Op.NegOut: { int was = pos; pos = fr.A; forks = fr.Fork; fr = fr.Up; ok = false; Log(Did.Forbidden, n, 0, was, pos, pc); break; }
                case Op.IfRef: pc = caps[n.Cap] != null ? pc + 1 : x.To; break;
                case Op.IfIn: { var below = forks; forks = new Fork(x.To, pos, n, 0, Why.Else, fr, caps, forks); fr = new Frame(n, pos, 0, below, fr); pc++; break; }
                case Op.IfOut: { int was = pos; pos = fr.A; forks = fr.Fork; fr = fr.Up; Log(Did.SideOut, n, 0, was, pos, pc); pc++; break; }
                case Op.Match: Log(Did.Arrive, prog.Root, 0, pos, pos, pc); r.Match = true; r.Index = Math.Min(start, pos); r.Length = Math.Abs(pos - start); r.Caps = caps; return true;
            }
            if (ok) continue;
            if (forks == null) return false;
            var f = forks; int left = pos; forks = f.Next; pc = f.Pc; pos = f.Pos; fr = f.Frames; caps = f.Caps; r.Reverses++; Log(Did.Reverse, f.N, 0, left, pos, f.Pc, f.Info, f.Why);
        }
    }

    static Cap[] Keep(Cap[] caps, Node n, int start, int end)
    {
        caps = (Cap[])caps.Clone();
        if (n.Uncap >= 0)
        {
            var u = caps[n.Uncap]; int s2 = u.At, e2 = u.At + u.Len;            // what is kept is the text between the two captures
            if (start >= e2) (start, end) = (e2, start); else if (end <= s2) { start = s2; if (end < start) end = start; } else { end = Math.Min(end, e2); start = Math.Max(start, s2); }
            caps[n.Uncap] = u.Before;
        }
        if (n.Cap >= 0) caps[n.Cap] = new Cap(start, end - start, caps[n.Cap]);
        return caps;
    }

    bool Echo(Node n, Cap c, ref int pos)
    {
        if (c == null) return ecma; int from = n.Rtl ? pos - c.Len : pos; if (from < 0 || from + c.Len > text.Length) return false;
        for (int i = 0; i < c.Len; i++) { char a = text[c.At + i], b = text[from + i]; if (a != b && ((n.Opt & RegexOptions.IgnoreCase) == 0 || !CharTest.Char(a, n.Opt).Has(b))) return false; }
        pos = n.Rtl ? from : from + c.Len; return true;
    }

    bool Holds(Node n, int at, int origin)
    {
        bool multi = (n.Opt & RegexOptions.Multiline) != 0;
        if ((n.Opt & Any.NewLine) != 0 && (n.Code is '$' or 'Z' || n.Code == '^' && multi))      // these have subtle rules about \r\n, so ask the real one
        {
            if (asked.TryGetValue((n.Id, at), out bool a)) return a;
            string key = n.Code == 'Z' ? @"\G\Z" : @"\G" + n.Code; return asked[(n.Id, at)] = Real(key, multi).Match(text, at).Success;
        }
        switch (n.Code)
        {
            case '^': return at == 0 || multi && text[at - 1] == '\n';
            case '$': return at == text.Length || (multi ? text[at] == '\n' : at == text.Length - 1 && text[at] == '\n');
            case 'Z': return at == text.Length || at == text.Length - 1 && text[at] == '\n';
            case 'A': return at == 0; case 'z': return at == text.Length; case 'G': return at == origin;
            default:
                Func<char, bool> w = (n.Opt & RegexOptions.ECMAScript) != 0 ? Any.EcmaWord : Any.Word;
                return ((at > 0 && w(text[at - 1])) != (at < text.Length && w(text[at]))) == (n.Code == 'b');
        }
    }
    static readonly Dictionary<(string, bool), Regex> real = new();
    static Regex Real(string p, bool multi) { lock (real) return real.TryGetValue((p, multi), out var r) ? r : real[(p, multi)] = new Regex(p, Any.NewLine | (multi ? RegexOptions.Multiline : 0)); }
}

/// A pattern, its options, and everything built from them.
sealed class Pattern
{
    public readonly string Text; public readonly RegexOptions Opt; public readonly Regex Real; public readonly Node Root; public readonly Code Prog;
    /// How long the real Regex may think. The browser has one thread for everything, so it waits less there.
#if BROWSER
    public static readonly TimeSpan Patience = TimeSpan.FromSeconds(.3); public const string Long = "over 0.3 seconds";
#else
    public static readonly TimeSpan Patience = TimeSpan.FromSeconds(1); public const string Long = "over a second";
#endif
    public Pattern(string text, RegexOptions o) { Text = text; Opt = o; Real = new Regex(text, o, Patience); Root = Parser.Parse(text, Real); Prog = new Code(Root, Real); }

    /// The same pattern with a check that never fails after every piece of it. That stops .NET's optimiser from
    /// recognising anything, so the real engine has to do exactly what was written.
    public string Unoptimised()
    {
        int id = 0; string G() => $@"(?!\uFFFF\u{0xE000 + id++ % 4096:X4})"; string t = Text;      // each one different, so that they can't be merged either
        string Say(Node n)
        {
            if (n.K == Kind.Empty) return t[n.From..n.To] + G();
            if (n.K == Kind.Lit) return string.Concat(n.At.Select((at, i) => "(?:" + t[at..(i + 1 < n.At.Length ? n.At[i + 1] : n.To)] + G() + ")"));
            if (n.Kids.Count == 0) return "(?:" + t[n.From..n.To] + G() + ")";
            // Nor may anything be the last piece of the pattern, a lookaround or a (?>group): .NET treats last pieces specially.
            bool last(Node k) => n.K is Kind.Look or Kind.Atomic || n.K == Kind.Cap && n.Cap == 0 || n.Up is { K: Kind.IfExpr } up && up.Kids[0] == n;
            var s = new StringBuilder(); int at = n.From; foreach (var k in n.Kids) { s.Append(t[at..k.From]).Append(last(k) ? "(?:" + Say(k) + ")" + G() : Say(k)); at = k.To; }
            s.Append(t[at..n.To]); return n.K == Kind.Loop ? "(?:" + s + G() + ")" : s.ToString();
        }
        return Say(Root);
    }
    /// .NET drops captures inside a negative lookaround, even when a (?<-name>) in there needs them.
    public bool Odd => Prog.Nodes.Any(n => n.K == Kind.Look && n.Neg && n.All().Any(k => k.K == Kind.Cap && k.Uncap >= 0));
    Regex plain; public Regex Plain => plain ??= new Regex(Unoptimised(), Opt, Patience);

    public static bool Same(Run r, Match m, Regex real)
    {
        if (r.Match != m.Success) return false; if (!r.Match) return true; if (r.Index != m.Index || r.Length != m.Length) return false;
        foreach (int g in real.GetGroupNumbers())
        {
            if (g == 0) continue; var c = r.Caps[g]; var real2 = m.Groups[g].Captures; int i = real2.Count - 1;
            for (; c != null; c = c.Before, i--) if (i < 0 || real2[i].Index != c.At || real2[i].Length != c.Len) return false; if (i != -1) return false;
        }
        return true;
    }
}

// ───────────────────────────── Check ─────────────────────────────

/// Random patterns against the real Regex.
sealed class Maker(Random r)
{
    int groups; bool ecma; RegexOptions opt; readonly List<string> names = new();
    string Pick(params string[] a) => a[r.Next(a.Length)];
    public (string, RegexOptions) Pattern()
    {
        groups = 0; names.Clear(); opt = 0; ecma = r.Next(12) == 0;
        if (ecma) { opt = RegexOptions.ECMAScript; if (r.Next(3) == 0) opt |= RegexOptions.IgnoreCase; if (r.Next(3) == 0) opt |= RegexOptions.Multiline; }
        else
        {
            if (r.Next(4) == 0) opt |= RegexOptions.IgnoreCase; if (r.Next(4) == 0) opt |= RegexOptions.Multiline; if (r.Next(5) == 0) opt |= RegexOptions.Singleline; if (r.Next(8) == 0) opt |= RegexOptions.ExplicitCapture;
            if (r.Next(10) == 0) opt |= RegexOptions.IgnorePatternWhitespace; if (r.Next(7) == 0) opt |= RegexOptions.RightToLeft; if (r.Next(10) == 0) opt |= RegexOptions.CultureInvariant; if (r.Next(8) == 0) opt |= Any.NewLine;
        }
        return (Alt(r.Next(2, 5)), opt);
    }
    string Alt(int d) { var s = Seq(d); while (r.Next(4) == 0) s += "|" + (r.Next(8) == 0 ? "" : Seq(d - 1)); return s; }
    string Seq(int d) { var s = ""; int n = r.Next(1, 5); for (int i = 0; i < n; i++) s += Quant(d); return s; }
    string Quant(int d)
    {
        var a = Atom(d); if (r.Next(5) < 3) return a;
        if ((opt & RegexOptions.IgnorePatternWhitespace) != 0 && r.Next(3) == 0) a += Pick(" ", "\n", "#c\n");
        return a + Pick("*", "+", "?", "{2}", "{1,2}", "{0,1}", "{2,}", "{0,2}", "{1,3}", "{0}", "{1}", "{,2}", "{a", "{3,4}") + (r.Next(3) == 0 ? "?" : "");
    }
    string Atom(int d)
    {
        int k = r.Next(d > 0 ? 30 : 17);
        if (k < 7) return Pick("a", "b", "ab", "1", "-", "A", "ba", "aab", " ", "k", "}", "]", ",");
        if (k < 11) return Pick(".", @"\w", @"\d", @"\s", @"\W", @"\D", @"\S", "[ab]", "[^a]", "[a-c]", "[^b-z\\d]", "[\\w-[b]]", "[]a]", "[^]a]", "[a-]", "[-a]", "[a\\-b]", @"[\]1]", "[a-z-[ab]]", "[+--]", "[[a]", @"[\s\-1]", "[a-c-[b-[b]]]").Replace("[]a]", ecma ? "[a]" : "[]a]").Replace("[\\w-[b]]", ecma ? "[a]" : "[\\w-[b]]").Replace("[a-z-[ab]]", ecma ? "[a]" : "[a-z-[ab]]").Replace("[a-c-[b-[b]]]", ecma ? "[a]" : "[a-c-[b-[b]]]");
        if (k < 14) return Pick("^", "$", @"\b", @"\B", @"\A", @"\z", @"\Z", @"\G", "^", "$");
        if (k == 14) return Pick(@"\n", @"\x61", @"\u0062", @"\t", @"\.", @"\-", @"\141", @"\0", @"\cJ", @"\r", @"\\", @"\{", @"\ ", @"\#", ecma ? "a" : @"\p{L}", ecma ? "a" : @"\P{Lu}", ecma ? "a" : @"\p{IsBasicLatin}");
        if (k == 15) return Ref();
        if (k == 16) return r.Next(3) == 0 ? "(?#note)" : r.Next(2) == 0 && !ecma ? Pick("(?i)", "(?-i)", "(?m)", "(?s)", "(?n)", "(?x)", "(?-x)", "(?i-s)") : "a";
        if (k < 22) { groups++; return "(" + Alt(d - 1) + ")"; }
        if (k < 24) return "(?:" + Alt(d - 1) + ")";
        if (k == 24) { string n = Pick("n", "x1", "3", "n", "2"); if (!char.IsDigit(n[0])) names.Add(n); return (r.Next(2) == 0 ? $"(?<{n}>" : $"(?'{n}'") + Alt(d - 1) + ")"; }
        if (k == 25) return "(?>" + Alt(d - 1) + ")";
        if (k == 26) return Pick("(?=", "(?!") + Alt(d - 1) + ")";
        if (k == 27) return Pick("(?<=", "(?<!") + Alt(d - 1) + ")";
        if (k == 28) return (r.Next(3)) switch { 0 when groups > 0 => $"(?({r.Next(1, groups + 1)}){Seq(d - 1)}|{Seq(d - 1)})", 1 when names.Count > 0 => $"(?({names[0]}){Seq(d - 1)}|{Seq(d - 1)})", 0 => $"(?({Pick("?=", "?!", "?<=", "")}{Alt(d - 1)}){Seq(d - 1)})", _ => $"(?({Pick("?=", "?!", "?<=", "", "")}{Alt(d - 1)}){Seq(d - 1)}|{Seq(d - 1)})" };
        if (names.Count > 0 || groups > 0) { string g = names.Count > 0 && r.Next(2) == 0 ? names[^1] : r.Next(1, groups + 2).ToString(); return Pick($"(?<-{g}>", $"(?<{Pick("q", "n", "1")}-{g}>") + Alt(d - 1) + ")"; }
        return "(?i:" + Alt(d - 1) + ")";
    }
    string Ref() => groups == 0 ? "a" : names.Count > 0 && r.Next(2) == 0 ? $@"\k<{names[0]}>" : Pick(@"\", @"\") + r.Next(1, groups + 1);
    public string Text() { var s = new StringBuilder(); int n = r.Next(0, 9); string from = Pick("ab", "aab1", "abA1 -", "ab\n", "a\r\nb", "aB1-\n k\u212A", "ab1.\\c \t", "aabbé\u0130i_"); for (int i = 0; i < n; i++) s.Append(from[r.Next(from.Length)]); return s.ToString(); }
}

static class Check
{
    public static int Go(double seconds, int seed)
    {
        Console.WriteLine($"Comparing with System.Text.RegularExpressions in {RuntimeInformation.FrameworkDescription}, for {seconds:0} seconds.");
        long pats = 0, runs = 0, hits = 0, tricked = 0, lost = 0, skipped = 0, bad = 0, invalid = 0; var end = DateTime.UtcNow.AddSeconds(seconds); var gate = new object(); int shown = 0, crashed = 0; (string p, RegexOptions o, string e) crash1 = default; var odd = new Dictionary<string, (RegexOptions, string, int)>();
        Parallel.For(0, Environment.ProcessorCount, w =>
        {
            var r = new Random(seed * 1000 + w); var mk = new Maker(r);
            while (DateTime.UtcNow < end && Volatile.Read(ref shown) < 30)
            {
                var (p, o) = mk.Pattern(); Regex real; try { real = new Regex(p, o, Pattern.Patience); } catch (ArgumentException) { Interlocked.Increment(ref invalid); continue; }
                catch (Exception e) when (e is IndexOutOfRangeException or NullReferenceException or InvalidOperationException) { lock (gate) if (crashed++ == 0 || p.Length < crash1.p.Length) crash1 = (p, o, e.GetType().Name); continue; }
                Pattern mine = null; string crash = null; try { mine = new Pattern(p, o); } catch (Exception e) { crash = e.GetType().Name + " " + e.StackTrace?.Split('\n')[0]; }
                Interlocked.Increment(ref pats);
                for (int i = 0; i < 12; i++)
                {
                    string t = mk.Text(), wrong = crash; int from = real.RightToLeft ? t.Length : 0; if (r.Next(4) == 0) from = r.Next(t.Length + 1); Match m;
                    try { m = real.Match(t, from); } catch (RegexMatchTimeoutException) { Interlocked.Increment(ref skipped); continue; }
                    if (wrong == null) try { var run = new Engine(mine.Prog, t).Go(from, 0, 3_000_000); if (run.Tired) { Interlocked.Increment(ref skipped); continue; } if (!Pattern.Same(run, m, real)) wrong = "says " + Show(run) + ", not " + Show(m); } catch (Exception e) { wrong = e.ToString(); }
                    Interlocked.Increment(ref runs); if (m.Success) Interlocked.Increment(ref hits); if (wrong == null) continue; if (mine is { Odd: true }) { Interlocked.Increment(ref lost); continue; }
                    if (Tricked(p, o, t, from)) { Interlocked.Increment(ref tricked); lock (gate) { var (q, qo, qt, qf) = Shrink(p, o, t, from, true); string key = q; if (odd.Count < 400) odd.TryAdd(q, (qo, qt, qf)); } continue; }
                    Interlocked.Increment(ref bad); var (sp, so, st, sf) = Shrink(p, o, t, from); wrong = Differs(sp, so, st, sf);
                    lock (gate) if (shown++ < 30) Console.WriteLine($"  DIFFERENT  /{Words.Vis(sp)}/ [{so}] on \"{Words.Vis(st)}\" from {sf}: {wrong}"); break;
                }
            }
        });
        Console.WriteLine($"{pats:n0} random patterns, {runs:n0} matches tried, {hits:n0} of them successful. {bad} different.{(skipped > 0 ? $" {skipped:n0} skipped for taking too long." : "")}");
        if (crashed > 0)
        {
            for (int n = Math.Max(1, crash1.p.Length / 2); n > 0; n = n == 1 ? 0 : n / 2) for (int i = 0; i + n <= crash1.p.Length; i++) try { _ = new Regex(crash1.p.Remove(i, n), crash1.o); } catch (ArgumentException) { } catch (Exception) { crash1.p = crash1.p.Remove(i--, n); }
            Console.WriteLine($"{Words.Count(crashed, "pattern")} that .NET itself trips over: new Regex throws {crash1.e}. The shortest is {Words.Vis(crash1.p)} [{crash1.o}]");
        }
        if (lost > 0) Console.WriteLine($"{lost:n0} more with a balancing group inside a negative lookaround, where .NET forgets the captures it needs.");
        if (tricked > 0)
        {
            Console.WriteLine($"{tricked:n0} more where .NET's optimiser changed the answer: with the same pattern spelled so that it can't optimise, .NET agrees with this engine. For example:");
            foreach (var (q, (qo, qt, qf)) in odd.OrderBy(e => e.Key.Length).Take(8)) Console.WriteLine($"  {q.Replace("\n", "\\n"),-22} on {'"' + Words.Vis(qt) + '"',-8} {Differs(q, qo, qt, qf)}");
        }
        return bad == 0 ? 0 : 1;
    }
    /// True when .NET agrees with this engine as soon as its optimiser is kept out of the way.
    static bool Tricked(string p, RegexOptions o, string t, int from)
    {
        try { var x = new Pattern(p, o); return Pattern.Same(new Engine(x.Prog, t).Go(from, 0, 3_000_000), x.Plain.Match(t, from), x.Real); } catch { return false; }
    }
    /// What is different, or null when the two engines agree.
    static string Differs(string p, RegexOptions o, string t, int from)
    {
        if (from > t.Length) return null; Regex real; Match m; try { real = new Regex(p, o, Pattern.Patience); m = real.Match(t, from); } catch (Exception e) when (e is ArgumentException or RegexMatchTimeoutException or IndexOutOfRangeException) { return null; }
        try { var run = new Engine(new Pattern(p, o).Prog, t).Go(from, 0, 300_000); return run.Tired || Pattern.Same(run, m, real) ? null : $"this says {Show(run)}, .NET says {Show(m)}"; } catch (Exception e) { return e.GetType().Name + e.StackTrace?.Split('\n')[0]; }
    }
    static (string, RegexOptions, string, int) Shrink(string p, RegexOptions o, string t, int from, bool trick = false)
    {
        bool Bad(string p, RegexOptions o, string t, int from) => Differs(p, o, t, from) != null && Tricked(p, o, t, from) == trick;
        for (bool less = true; less;)
        {
            less = false;
            foreach (RegexOptions one in Enum.GetValues<RegexOptions>()) if (one != 0 && (o & one) != 0 && Bad(p, o & ~one, t, from)) { o &= ~one; less = true; }
            for (int n = Math.Max(1, p.Length / 2); n > 0; n = n == 1 ? 0 : n / 2) for (int i = 0; i + n <= p.Length; i++) { var q = p.Remove(i, n); if (Bad(q, o, t, from)) { p = q; less = true; i--; } }
            for (int i = 0; i < p.Length; i++) for (int j = p.Length - 1; j > i; j--) { var q = p.Remove(j, 1).Remove(i, 1); if (Bad(q, o, t, from)) { p = q; less = true; break; } }
            for (int i = 0; i < t.Length; i++) { var q = t.Remove(i, 1); int f = from > i ? from - 1 : from; if (Bad(p, o, q, f)) { t = q; from = f; less = true; i--; } }
        }
        return (p, o, t, from);
    }
    static IEnumerable<string> Line(Cap c) { var l = new List<string>(); for (; c != null; c = c.Before) l.Insert(0, $"{c.At}+{c.Len}"); return l; }
    static string Show(Run r) => r.Match ? $"{r.Index}+{r.Length} [{string.Join(" ", r.Caps.Select((c, i) => i == 0 || c == null ? null : $"{i}:{string.Join(",", Line(c))}").Where(c => c != null))}]" : "no match";
    static string Show(Match m) => m.Success ? $"{m.Index}+{m.Length} [{string.Join(" ", m.Groups.Cast<Group>().Skip(1).Where(g => g.Success).Select(g => $"{g.Name}:{string.Join(",", g.Captures.Select(c => $"{c.Index}+{c.Length}"))}"))}]" : "no match";
}

// ───────────────────────────── Words ─────────────────────────────

static class Words
{
    public static string Vis(string s)
    {
        var b = new StringBuilder(); foreach (char c in s) b.Append(Glyph(c)); return b.ToString();
    }
    /// One cell for any character, so that invisible ones can be seen.
    public static char Glyph(char c) => c switch { '\n' => '⏎', '\r' => '␍', '\t' => '⇥', '\0' => '␀', '\x1b' => '␛', '\u00A0' or '\u202F' or '\u2007' => '⍽', _ when char.IsControl(c) || char.IsSurrogate(c) || char.GetUnicodeCategory(c) is UnicodeCategory.Format or UnicodeCategory.NonSpacingMark or UnicodeCategory.EnclosingMark or UnicodeCategory.LineSeparator or UnicodeCategory.ParagraphSeparator or UnicodeCategory.OtherNotAssigned or UnicodeCategory.PrivateUse || Wide(c) => '▯', _ => c };
    static bool Wide(char c) => c is >= '\u1100' and <= '\u115F' or >= '\u2E80' and <= '\uA4CF' or >= '\uAC00' and <= '\uD7A3' or >= '\uF900' and <= '\uFAFF' or >= '\uFE30' and <= '\uFE6F' or >= '\uFF00' and <= '\uFF60' or >= '\uFFE0' and <= '\uFFE6';
    public static string Quote(string s, int max = 40, bool tail = false) { s = s.Length <= max ? s : tail ? "…" + s[^(max - 1)..] : s[..(max - 1)] + "…"; return "“" + Vis(s) + "”"; }

    public static string Name(char c) => c switch
    {
        ' ' => "a space", '\n' => "a line break", '\r' => "a carriage return, the \\r of a Windows line ending", '\t' => "a tab", '\0' => "a null character",
        '\u00A0' => "a no-break space (U+00A0)", '\u200B' => "a zero-width space (U+200B)", '\uFEFF' => "a byte order mark (U+FEFF)", '\u200D' => "a zero-width joiner (U+200D)", '\u00AD' => "a soft hyphen (U+00AD)",
        '\u2018' or '\u2019' or '\u201C' or '\u201D' => $"the curly quote {c}", '\u2013' => "an en dash (–)", '\u2014' => "an em dash (—)", '\u2212' => "a minus sign (−, U+2212)",
        _ when char.IsSurrogate(c) => "half of a character outside the basic plane, such as an emoji", _ when c > 126 => $"“{Glyph(c)}” (U+{(int)c:X4})", _ when char.IsControl(c) => $"control character U+{(int)c:X4}", _ => $"“{c}”"
    };
    public static bool Sneaky(char c) => c is '\u00A0' or '\u202F' or '\u2007' or '\u200B' or '\uFEFF' or '\u200D' or '\u200C' or '\u00AD' or '\u2018' or '\u2019' or '\u201C' or '\u201D' or '\u2013' or '\u2014' or '\u2212' or '\r';

    /// What one piece of the pattern is looking for.
    public static string Wants(Node n, int i = 0, string text = null, Cap[] caps = null)
    {
        switch (n.K)
        {
            case Kind.Lit: var rest = n.Rtl ? n.Lit[..(i + 1)] : n.Lit[i..]; return rest.Length == 1 ? Name(rest[0]) : Quote(rest);
            case Kind.Set: return Class(n);
            case Kind.Ref: var c = caps?[n.Cap]; return $"{n.Src}, the same text as group {n.Name} again" + (text == null ? "" : c == null ? ", and that group has captured nothing on this route" : $" ({Quote(text.Substring(c.At, c.Len))})");
            case Kind.Cap: return $"an earlier capture of group {n.Other} to take back";
            case Kind.Look: return $"{Short(n)} to {(n.Neg ? "not match" : "match")} {(n.Behind ? "just before" : "from")} here";
            case Kind.Assert:
                bool multi = (n.Opt & RegexOptions.Multiline) != 0;
                return n.Code switch
                {
                    '^' => multi ? "the start of a line" : "the start of the text", '$' => multi ? "the end of a line" : "the end of the text", 'Z' => "the end of the text", 'z' => "the very end of the text", 'A' => "the start of the text", 'G' => "the place where this search began",
                    'b' => "a word boundary, with a word character on one side only", _ => "a place that is not a word boundary"
                };
        }
        return Short(n);
    }
    public static string Short(Node n, string pattern = null) => n.Src ?? n.Lit ?? (n.K == Kind.Look ? "the check" : "this part");

    static string Class(Node n)
    {
        string s = n.Src; bool i = (n.Opt & RegexOptions.IgnoreCase) != 0;
        switch (s)
        {
            case ".": return (n.Opt & RegexOptions.Singleline) != 0 ? "any character" : "any character except a line break";
            case @"\d": return "a digit"; case @"\D": return "anything but a digit"; case @"\w": return "a letter, digit or underscore"; case @"\W": return "anything but a letter, digit or underscore"; case @"\s": return "a space or other white space"; case @"\S": return "anything but white space";
        }
        if (s[0] == '\\') return $"a character in {s}";
        bool neg = s.Length > 2 && s[1] == '^'; string b = s[(neg ? 2 : 1)..^1]; var parts = new List<string>();
        for (int k = 0; k < b.Length;)
        {
            char c = b[k]; if (c == '[') return "a character in " + s;
            if (c == '\\')
            {
                char e = b[k + 1]; string w = e switch { 'd' => "a digit", 'w' => "a letter, digit or underscore", 's' => "white space", 'n' => "a line break", 't' => "a tab", 'r' => "a carriage return", _ => null };
                if (w != null) { parts.Add(w); k += 2; continue; } if (char.IsLetterOrDigit(e)) return "a character in " + s; c = e; k++;
            }
            k++; if (k + 1 < b.Length && b[k] == '-' && b[k + 1] is not ('[' or '\\')) { parts.Add($"{c} to {b[k + 1]}"); k += 2; } else parts.Add(c == ' ' ? "a space" : c.ToString());
        }
        if (parts.Count == 0) return neg ? "any character" : "a character that can't exist";
        if (parts.Count > 7) return "a character in " + (s.Length > 40 ? s[..38] + "…]" : s); string list = parts.Count == 1 ? parts[0] : string.Join(", ", parts.Take(parts.Count - 1)) + " or " + parts[^1];
        return (neg ? "anything but " : parts.Count == 1 && !parts[0].Contains(" to ") ? "" : "one of ") + list + (i ? ", in either case" : "");
    }
    public static string Times(Node n) => (n.Min, n.Max) switch { (0, int.MaxValue) => "0+", (1, int.MaxValue) => "1+", (var a, int.MaxValue) => a + "+", (0, 1) => "", var (a, b) when a == b => a + "×", var (a, b) => $"{a}–{b}×" } + (n.Lazy ? n.Max == 1 ? "lazy" : " lazy" : "");
    public static string Count(long n, string one) => $"{n:n0} {one}{(n == 1 ? "" : one.EndsWith("ch") ? "es" : "s")}";
}

// ───────────────────────────── Verdict ─────────────────────────────

sealed record Fix(string Say, string Pattern = null, string Text = null, RegexOptions? Opt = null);

sealed class Verdict
{
    public bool Match; public string Head; public readonly List<string> Lines = new(); public readonly List<Fix> Fixes = new(); public int Closest = -1; public string Differs; public bool Full;

    static readonly TimeSpan Quick = TimeSpan.FromMilliseconds(150);
    static Match Try(string p, RegexOptions o, string t, int from = -1) { try { var r = new Regex(p, o, Quick); return r.Match(t, from >= 0 ? from : r.RightToLeft ? t.Length : 0); } catch (Exception e) when (e is ArgumentException or RegexMatchTimeoutException or NotSupportedException or IndexOutOfRangeException) { return null; } }
    static bool Works(Match m) => m is { Success: true, Length: > 0 };

    /// The part that needs nothing but the ride: what happened, and whether the real one agrees.
    public static Verdict Of(Pattern p, string text, int from, Run run)
    {
        var v = new Verdict { Match = run.Match }; Match m = null;
        try
        {
            m = p.Real.Match(text, from);
            if (!run.Tired && !Pattern.Same(run, m, p.Real))
            {
                bool trick = false; try { trick = Pattern.Same(run, p.Plain.Match(text, from), p.Real); } catch (RegexMatchTimeoutException) { }
                string says = !m.Success ? "says there is no match" : run.Match && m.Index == run.Index && m.Length == run.Length ? "captures something different" : $"matches {Words.Quote(m.Value)} at {m.Index + 1}";
                v.Differs = $"Regex.Match {says}, and that is what your program will get. " + (trick ? "The ride shows the pattern as written. .NET's optimiser rewrites this one and changes the answer: spelled so that it can't, .NET agrees with the ride." : "Don't trust the ride on this pattern.");
            }
        }
        catch (RegexMatchTimeoutException) { v.Differs = $"Regex.Match took {Pattern.Long} on this text, so I stopped it."; }
        if (run.Match) { v.Matched(p, text, run); return v; }
        v.Head = run.Tired ? v.Differs != null ? "No answer in time" : m.Success ? $"Match: {Words.Quote(m.Value, 60)}" : "No match" : "No match"; v.Match = run.Tired && m is { Success: true };
        if (run.Tired) { v.Lines.Add($"The ride is too long to show whole: I stopped it after {run.Steps:n0} steps." + (v.Differs == null ? " The answer is from Regex.Match, which went on." : "") + " The rest is about the part I saw."); if (v.Match) return v; }
        v.Blame(p, text, run); return v;
    }

    void Matched(Pattern p, string text, Run run)
    {
        string got = text.Substring(run.Index, run.Length); Head = run.Length == 0 ? $"Matches nothing at all, at character {run.Index + 1}" : $"Match: {Words.Quote(got, 60)}";
        if (run.Length == 0) Lines.Add("Every part of the pattern is allowed to be empty here, so it stopped at the first place it looked. Only an empty string was matched.");
        else Lines.Add($"{(run.Length == 1 ? $"Character {run.Index + 1}" : $"Characters {run.Index + 1} to {run.Index + run.Length}")} of {text.Length}, after {Words.Count(run.Steps, "step")}, {(run.Reverses == 0 ? "without going back" : $"going back {Words.Count(run.Reverses, "time")}")}.");
        foreach (int g in p.Real.GetGroupNumbers()) if (g != 0) { var c = run.Caps[g]; string name = p.Real.GroupNameFromNumber(g); int n = 0; for (var k = c; k != null; k = k.Before) n++; Lines.Add($"{(name == g.ToString() ? "Group " + g : name)}: {(c == null ? "not used" : Words.Quote(text.Substring(c.At, c.Len), 50))}{(n > 1 ? $", the last of {n} captures" : "")}"); }
        int end = run.Index + run.Length; var dollar = p.Prog.Nodes.LastOrDefault(n => n.K == Kind.Assert && n.Code is '$' or 'Z' && !n.InLook && (n.Opt & RegexOptions.Multiline) == 0);
        if (dollar != null && end == text.Length - 1 && text[^1] == '\n') Fixes.Add(new($"{dollar.Src} also accepts a line break at the end of the text, and there is one here. Use \\z to refuse it.", p.Text[..dollar.From] + @"\z" + p.Text[dollar.To..]));
        if (got.Any(c => c > 127 && char.IsDigit(c)) && p.Text.Contains(@"\d")) Lines.Add("\\d accepts digits from every script, and some here aren't 0 to 9. Use [0-9] if you only want those.");
    }

    // Finds the try that had the least left to do when it failed, and says what stopped it.
    void Blame(Pattern p, string text, Run run)
    {
        var log = run.Log; if (log == null || log.Count == 0) return; var prog = p.Prog; var gate = new Dictionary<Node, int>(); for (int i = 0; i < prog.List.Count; i++) if (prog.List[i].O is Op.LookIn or Op.NegIn) gate[prog.List[i].N] = i;
        var passed = new HashSet<(Node, int, int)>(); foreach (var s in log) if (s.D == Did.SideOut) passed.Add((s.N, s.After, s.Start));
        // A failure inside a (?=check) is a failure of the check, at the place where the check began.
        (Node n, int pos, long left, int inside)? Real(in Step s)
        {
            if (s.D is not (Did.No or Did.Forbidden)) return null; Frame outer = null; for (var f = s.Frames; f != null; f = f.Up) if (f.N.K is Kind.Look or Kind.IfExpr && (f.N.K == Kind.Look || f.Fork != null || f.N.Kids[0].All().Contains(s.N))) outer = f;
            if (outer != null) { if (outer.N.K == Kind.IfExpr || outer.N.Neg || passed.Contains((outer.N, outer.A, s.Start))) return null; return (outer.N, outer.A, prog.Left(gate[outer.N], outer.Up), prog.Dist[s.Pc]); }
            return (s.N, s.After, s.D == Did.Forbidden ? Refusal(s.N) ? 0 : prog.Left(gate[s.N], s.Frames) : prog.Left(s.Pc, s.Frames), 0);
        }
        static bool Refusal(Node n) => n.K == Kind.Look && n.Neg && n.Kids[0].K == Kind.Empty;      // (?!) can't pass, so it is only there to refuse
        int best = -1; (long, int, int, int) score = default; (Node n, int pos, long left, int inside) why = default;
        for (int i = 0; i < log.Count; i++) if (Real(log[i]) is { } r) { var sc = (r.left, -Math.Abs(r.pos - log[i].Start), r.inside, -Math.Abs(log[i].Pos - log[i].Start)); if (best < 0 || sc.CompareTo(score) < 0) { best = i; score = sc; why = r; } }
        if (best < 0) { Lines.Add("The pattern can never match anything."); return; }
        Closest = best; var b = log[best]; int at = why.pos; var node = why.n; string src(Node n) => p.Text[n.From..n.To];

        // Whatever else this try would have accepted at the same place.
        var also = new List<(string say, bool more, Step s)>(); var seen = new HashSet<string>();
        int first = best, last = best; while (first > 0 && log[first - 1].After == at && log[first - 1].Start == b.Start) first--; while (last + 1 < log.Count && log[last + 1].After == at && log[last + 1].Start == b.Start) last++;
        foreach (var s in log.GetRange(first, last - first + 1))
        {
            if (Real(s) is not { } r || r.pos != at || r.n.K == Kind.Look) continue; int rounds = 0; for (var f = s.Frames; f != null; f = f.Up) if (f.N.K == Kind.Loop && f.N.Kids[0].All().Contains(s.N)) { rounds = f.A + f.N.Min - 1; break; }
            string w = Words.Wants(s.N, s.I, text, s.Caps); if (rounds > 0 && s.N.K == Kind.Set && (w.StartsWith("a ") || w.StartsWith("one of "))) w = w.StartsWith("a ") ? "another" + w[1..] : "another " + w;
            if (seen.Add(w)) also.Add((w, r.left > why.left, s));
        }
        bool rtl = p.Real.RightToLeft; string met = (rtl ? at == 0 : at == text.Length) ? rtl ? "the text had already begun" : "the text had ended" : "found " + Words.Name(rtl ? text[at - 1] : text[at]); string so = rtl ? text[at..b.Start] : text[b.Start..at];
        string where = so.Length == 0 ? "" : $"The closest try starts at character {(rtl ? at : b.Start) + 1} and gets through {Words.Quote(so, 44, true)}. ";
        if (b.D == Did.Forbidden && Refusal(node)) Lines.Add($"{where}{(where == "" ? "At" : "There, at")} character {at + 1}, {src(node)} refuses on purpose{(node.Up.K == Kind.IfRef && b.Caps[node.Up.Cap] is { } held ? $", because group {node.Up.Name} still holds {Words.Quote(text.Substring(held.At, held.Len))} from character {held.At + 1}" : "")}.");
        else if (b.D == Did.Forbidden) Lines.Add($"{where}{(where == "" ? "At" : "There, at")} character {at + 1}, {src(node)} forbids what {(node.Behind ? "comes just before" : "follows")}: {Words.Quote(node.Behind ? text[Math.Min(b.Pos, at)..at] : text[at..Math.Max(b.Pos, at)])}{(b.Pos == at ? "an empty match" : "")}.");
        else if (node.K == Kind.Look) Lines.Add($"{where}{(where == "" ? "At" : "There, at")} character {at + 1}, the check {src(node)} fails: {src(node.Kids[0])} can't match {(node.Behind ? "the text just before it" : "from there")}.");
        else if (node.K == Kind.Lit && b.I == (node.Rtl ? node.Lit.Length - 1 : 0) && !Has(text, node)) Lines.Add($"{Words.Quote(node.Lit)} isn't anywhere in the text{(where == "" ? "" : ", and the pattern needs it")}.");
        else if (node.K == Kind.Assert && node.Code is '$' or 'Z' or 'z' && !rtl && at < text.Length && (node.Opt & RegexOptions.Multiline) == 0) Lines.Add($"{where}{(where == "" ? $"At character {at + 1}," : "Then")} {node.Src} needs {Words.Wants(node)}, but {Words.Quote(text[at..], 30)} is left over." + Others());
        else
        {
            var need = also.Where(a => a.s.N == node).Concat(also.Where(a => a.s.N != node)).Select(a => a.say).Take(3).ToList(); if (need.Count == 0) need.Add(Words.Wants(node, b.I, text, b.Caps));
            string list = string.Join(need.Any(n => n.Contains(" or ") || n.Contains(',')) ? ", or " : " or ", need);
            Lines.Add($"{where}{(where == "" ? $"It needs {list}" : $"Next it needed {list}")}, but {met}{(where == "" && at < text.Length ? $" at character {(rtl ? at : at + 1)}" : "")}.");
        }
        string Others() { var o = also.Where(a => a.s.N != node && a.s.N.K != Kind.Assert).Select(a => a.say).Take(2).ToList(); return o.Count == 0 ? "" : $" {char.ToUpperInvariant(o[0][0])}{string.Join(o.Any(n => n.Contains(" or ")) ? ", or " : " or ", o)[1..]} would have let it go on."; }
        edits = (at, also.Where(a => a.s.N.K is Kind.Lit or Kind.Set).Select(a => a.s.N.Tests[a.s.I]).Take(4).ToList());
    }
    static bool Has(string text, Node lit) { for (int i = 0; i + lit.Lit.Length <= text.Length; i++) { int k = 0; while (k < lit.Lit.Length && lit.Tests[k].Has(text[i + k])) k++; if (k == lit.Lit.Length) return true; } return false; }
    (int at, List<CharTest> want) edits = (-1, null);

    /// Small changes, each one tried on the real Regex. Only those that work are kept.
    public async Task Suggest(Pattern p, string text, CancellationToken stop)
    {
        string pat = p.Text; var opt = p.Opt; var nodes = p.Prog.Nodes;
        if (Match)
        {
            var now = Try(pat, opt, text); if (now is not { Success: true }) { Full = true; return; }
            foreach (var n in nodes) if (n.K == Kind.Loop && !n.Lazy && n.Max == int.MaxValue && n.Kids[0].K == Kind.Set && n.Kids[0].Src is ['.'] or ['[', '^', ..] && Fixes.Count < 3)
            { string q = pat[..n.To] + "?" + pat[n.To..]; var m = Try(q, opt, text); if (Works(m) && m.Index == now.Index && m.Length < now.Length) Fixes.Add(new($"{pat[n.From..n.To]} takes as much as it can. As {pat[n.From..n.To]}? it takes as little as it can, and you get {Words.Quote(m.Value, 34)}.", q)); }
            Full = true; return;
        }
        void Opt(RegexOptions o, string say) { if (Fixes.Count >= 5) return; var m = Try(pat, opt ^ o, text); if (Works(m)) Fixes.Add(new($"{say}, and it matches {Words.Quote(m.Value)}.", Opt: opt ^ o)); }
        if ((opt & RegexOptions.IgnoreCase) == 0) Opt(RegexOptions.IgnoreCase, "Ignore case (IgnoreCase)");
        if ((opt & Any.NewLine) == 0 && text.Contains('\r')) Opt(Any.NewLine, "Treat \\r\\n as a line ending (AnyNewLine, new in .NET 11)");
        if ((opt & RegexOptions.Multiline) == 0 && text.Contains('\n')) Opt(RegexOptions.Multiline, "Let ^ and $ match at every line (Multiline)");
        if ((opt & RegexOptions.Singleline) == 0 && text.Contains('\n')) Opt(RegexOptions.Singleline, "Let . match line breaks too (Singleline)");
        if ((opt & RegexOptions.IgnorePatternWhitespace) != 0) Opt(RegexOptions.IgnorePatternWhitespace, "Stop ignoring the spaces in your pattern (IgnorePatternWhitespace)");
        await Term.Breathe(); if (stop.IsCancellationRequested) return;

        var tried = new HashSet<string> { text };
        bool Text(string t, string say) { if (Fixes.Count >= 5 || t.Length > 200_000 || !tried.Add(t)) return false; var m = Try(pat, opt, t); if (!Works(m)) return false; Fixes.Add(new(say + $", and it matches {Words.Quote(m.Value)}.", Text: t)); return true; }
        bool tidy = false; int odd = text.ToList().FindIndex(Words.Sneaky);
        if (odd >= 0)
        {
            var clean = new StringBuilder(); foreach (char c in text) if (c is '\u200B' or '\uFEFF' or '\u200D' or '\u200C' or '\u00AD' or '\r') { } else clean.Append(c switch { '\u00A0' or '\u202F' or '\u2007' => ' ', '\u2018' or '\u2019' => '\'', '\u201C' or '\u201D' => '"', '\u2013' or '\u2014' or '\u2212' => '-', _ => c });
            tidy = Text(clean.ToString(), text.Contains('\r') && text.All(c => !Words.Sneaky(c) || c == '\r') ? "Take the \\r out of the text's line endings" : $"There is {Words.Name(text[odd])} at character {odd + 1} of the text. Swap it for the plain one");
        }
        if (!tidy && text.Length > 0 && char.IsWhiteSpace(text[^1])) tidy = Text(text.TrimEnd(), "Take the white space off the end of the text"); if (!tidy && text.Length > 0 && char.IsWhiteSpace(text[0])) tidy = Text(text.TrimStart(), "Take the white space off the start of the text");
        await Term.Breathe(); int at = edits.at; if (at > text.Length) at = -1;
        if (at >= 0 && !tidy && !p.Real.RightToLeft)
        {
            bool done = false;
            if (at + 1 < text.Length && text[at] != text[at + 1]) done = Text(text[..at] + text[at + 1] + text[at] + text[(at + 2)..], $"Swap {Words.Name(text[at])} and {Words.Name(text[at + 1])}, at characters {at + 1} and {at + 2}");
            foreach (var w in done ? [] : edits.want) { char c = w.Sample(null, k => at >= text.Length || k != text[at]); if (c == '\0' || done) continue; if (at < text.Length) done = Text(text[..at] + c + text[(at + 1)..], $"Put {Words.Name(c)} in place of {Words.Name(text[at])} at character {at + 1}"); if (!done) done = Text(text[..at] + c + text[at..], $"Add {Words.Name(c)} at character {at + 1}"); }
            if (!done && at < text.Length) done = Text(text.Remove(at, 1), $"Take {Words.Name(text[at])} out at character {at + 1}"); if (!done && at < text.Length - 1 && at > 0) Text(text[..at], $"End the text after character {at}");
        }
        // Which single part of the pattern is in the way? Smallest first.
        bool refs = nodes.Any(n => n.K is Kind.Ref or Kind.IfRef || n.Uncap >= 0); var hit = new List<Node>(); int looked = 0;
        foreach (var n in nodes.Skip(1).Where(n => n.K is not (Kind.Empty or Kind.Seq) && n.Up.K is not Kind.IfExpr && !(refs && n.All().Any(k => k.K == Kind.Cap))).OrderBy(n => n.To - n.From).ThenByDescending(n => n.From))
        {
            await Term.Breathe(); if (Fixes.Count >= 5 || hit.Count >= 2 || ++looked > 60 || stop.IsCancellationRequested) break; if (hit.Any(h => h.From >= n.From && h.To <= n.To)) continue; if (n.K != Kind.Loop && n.Up.K == Kind.Loop && n.Up.Min == 0) continue;
            string q = n.K == Kind.Lit && n.Up.K == Kind.Loop ? pat[..n.Up.From] + "(?:)" + pat[n.Up.To..] : pat[..n.From] + "(?:)" + pat[n.To..]; var m = Try(q, opt, text); if (!Works(m)) continue; hit.Add(n); string cut = pat[n.From..n.To], rest = pat[..n.From] + pat[n.To..]; if (n.Up.K == Kind.Loop) { hit.Remove(n); continue; }
            Fixes.Add(new($"Without {(cut.Length > 40 ? cut[..39] + "…" : Words.Vis(cut))} the rest of the pattern matches {Words.Quote(m.Value)}.", Try(rest, opt, text) is { } k && k.Success && k.Value == m.Value ? rest : q));
        }
        Full = true;
    }
}

// ───────────────────────────── Danger ─────────────────────────────

/// Looks for loops that can share the same text out in many ways, and builds a text that makes them.
sealed class Danger
{
    public bool Exponential; public int Degree; public Node Loop; public string Prefix, Pump, Suffix; public readonly List<(int n, int len, double ms)> Times = new(); public bool Defused, TimedOut; public string Safer; public bool NonBacktracking;
    /// Time that grows with the square of the length. Most patterns with a + in them do that on some text.
    public bool Mild => !Exponential && Degree == 2 && Times.Count > 0 && Times.First(t => t.ms > 100 || t.n == Times[^1].n).len > 4000;
    public string Attack(int n) => Prefix + string.Concat(Enumerable.Repeat(Pump, n)) + Suffix;

    #if BROWSER
    const double Limit = .4, Slow = 120; const string Here = ", here in the browser,";        // seconds before giving up on a text, and milliseconds that prove the point
#else
    const double Limit = 1.5, Slow = 350; const string Here = "";
#endif

    public static async Task<Danger> Find(Pattern p, CancellationToken stop, string sample = "")
    {
        if (p.Real.RightToLeft) return null;
        var loops = p.Prog.Nodes.Where(n => n.K == Kind.Loop && (n.Max == int.MaxValue || n.Max - n.Min >= 12) && !n.Rtl).Take(16).ToList(); if (loops.Count == 0) return null;
        var r = new Random(1); var chars = new List<char>(); foreach (var t in p.Prog.Nodes.Where(n => n.Tests != null).SelectMany(n => n.Tests).Distinct().Take(30)) { char c = t.Sample(null); if (c != 0 && !chars.Contains(c)) chars.Add(c); }
        Danger best = null; long bestCost = 0;
        foreach (var l in loops)
        {
            string pre = ""; { var sb = new StringBuilder(); Path(p.Root, l, sb, new string[p.Prog.Slots], r); pre = sb.ToString(); }
            var pumps = new HashSet<string>(); for (int i = 0; i < 5; i++) { var sb = new StringBuilder(); Fill(l.Kids[0], sb, new string[p.Prog.Slots], r, true); if (sb.Length is > 0 and <= 16) pumps.Add(sb.ToString()); }
            foreach (char c in chars) if (l.All().Any(n => n.Tests != null && n.Tests.Any(t => t.Has(c)))) pumps.Add(c.ToString());
            foreach (string pump in pumps.Take(9)) foreach (string suf in new[] { "!", "", "\n!", " ", "a", "0" })
            {
                await Term.Breathe(); if (stop.IsCancellationRequested) return null;
                long Cost(int n, long cap) => new Engine(p.Prog, pre + string.Concat(Enumerable.Repeat(pump, n)) + suf).Go(0, 0, cap, stop) is var x && !x.Match || x.Tired ? Math.Min(x.Steps, cap) : 0;
                const long Cap = 300_000; double a = Cost(8, Cap), b = Cost(14, Cap), c = Cost(20, Cap); if (b == 0 || c == 0) continue;
                if (b > 2.5 * a && (c >= Cap ? b / a > 7 || b >= Cap : c / b > 3 && c / b > .8 * b / a)) return await new Danger { Exponential = true, Loop = l, Prefix = pre, Pump = pump, Suffix = suf }.Prove(p, stop, sample);
                double d = Cost(60, Cap), e = Cost(120, Cap); if (d == 0 || e == 0) continue; double deg = e >= Cap ? Math.Log(c / b) / Math.Log(20 / 14.0) : Math.Log2(e / d); if (deg < 1.6) continue;
                int whole = (int)Math.Round(deg); long cost = whole * 1_000_000_000L + (long)e / Math.Max(1, pump.Length); if (cost > bestCost) { bestCost = cost; best = new Danger { Degree = Math.Max(2, whole), Loop = l, Prefix = pre, Pump = pump, Suffix = suf }; }
            }
        }
        return best == null ? null : await best.Prove(p, stop, sample);
    }

    /// One thing the piece can match. Loops go round as few times as allowed, or once if pumping.
    static void Fill(Node n, StringBuilder s, string[] caps, Random r, bool once = false)
    {
        if (s.Length > 5000) return;
        switch (n.K)
        {
            case Kind.Lit: s.Append(n.Lit); break;
            case Kind.Set: s.Append(n.Tests[0].Sample(r)); break;
            case Kind.Ref: s.Append(caps[n.Cap]); break;
            case Kind.Cap: { int at = s.Length; Fill(n.Kids[0], s, caps, r, once); if (n.Cap >= 0) caps[n.Cap] = s.ToString(at, s.Length - at); break; }
            case Kind.Loop: for (int i = Math.Max(n.Min, once && r.Next(3) > 0 ? 1 : 0); i > 0; i--) Fill(n.Kids[0], s, caps, r, once); break;
            case Kind.Alt: Fill(n.Kids[r.Next(n.Kids.Count)], s, caps, r, once); break;
            case Kind.IfRef: Fill(n.Kids[caps[n.Cap] != null ? 0 : 1], s, caps, r, once); break;
            case Kind.IfExpr: Fill(n.Kids[2], s, caps, r, once); break;
            case Kind.Look: break;
            default: foreach (var k in n.Kids) Fill(k, s, caps, r, once); break;
        }
    }
    static bool Path(Node n, Node to, StringBuilder s, string[] caps, Random r)
    {
        if (n == to) return true; if (!n.All().Contains(to)) { Fill(n, s, caps, r); return false; }
        if (n.K is Kind.Alt or Kind.IfRef or Kind.IfExpr) return Path(n.Kids.First(k => k.All().Contains(to)), to, s, caps, r);
        foreach (var k in n.Kids) if (Path(k, to, s, caps, r)) return true; return false;
    }

    static double Time(Regex x, string t, out bool ran, out bool match) { var w = Stopwatch.StartNew(); match = false; try { match = x.IsMatch(t); ran = true; } catch (RegexMatchTimeoutException) { ran = false; } return w.Elapsed.TotalMilliseconds; }

    async Task<Danger> Prove(Pattern p, CancellationToken stop, string sample)
    {
        var real = new Regex(p.Text, p.Opt, TimeSpan.FromSeconds(Limit)); Time(real, Attack(3), out _, out _); int n = Exponential ? 8 : Math.Max(1, 1000 / Pump.Length); double ms = 0; bool ran = true;
        while (!stop.IsCancellationRequested)
        {
            await Term.Breathe(); string t = Attack(n); if (t.Length > 70_000) break; ms = Time(real, t, out ran, out bool hit); if (hit) return null; if (ms < 120) ms = Math.Min(ms, Time(real, t, out _, out _)); Times.Add((n, t.Length, ms)); if (!ran || ms > Slow) break; n = Exponential ? n + (n < 60 ? 1 : n) : n * 2;
        }
        TimedOut = !ran; Defused = ms < (Exponential ? 60 : 100); if (Defused || stop.IsCancellationRequested) return this;
        // Ways out, each one timed on the same text, and compared with the original on everything small enough to compare.
        string bad = Attack(n); var tests = new List<string> { sample }; var r = new Random(2); for (int i = 0; i < 8; i++) { tests.Add(Attack(i)); tests.Add(Prefix + string.Concat(Enumerable.Repeat(Pump, i))); }
        for (int i = 0; i < 40; i++) { var sb = new StringBuilder(); Fill(p.Root, sb, new string[p.Prog.Slots], r, true); tests.Add(sb.ToString()); if (sb.Length > 0) tests.Add(sb.Remove(r.Next(sb.Length), 1).ToString()); }
        var known = new List<(string t, Match m)>(); foreach (string t in tests.Distinct()) try { known.Add((t, real.Match(t))); } catch (RegexMatchTimeoutException) { }
        bool Good(string q, RegexOptions o)
        {
            try { var x = new Regex(q, o, TimeSpan.FromSeconds(Limit)); Time(x, Attack(3), out _, out _); if (Time(x, bad, out bool ok, out _) > 25 || !ok) return false; foreach (var (t, a) in known) { var b = x.Match(t); if (a.Success != b.Success || a.Index != b.Index || a.Length != b.Length) return false; } return true; }
            catch (Exception e) when (e is ArgumentException or NotSupportedException or RegexMatchTimeoutException or IndexOutOfRangeException) { return false; }
        }
        for (var l = Loop; l != null && Safer == null; l = l.Up) if (l.K == Kind.Loop && !l.Lazy) { string q = p.Text[..l.From] + "(?>" + p.Text[l.From..l.To] + ")" + p.Text[l.To..]; if (Good(q, p.Opt)) Safer = q; }
        NonBacktracking = Good(p.Text, p.Opt | RegexOptions.NonBacktracking); return this;
    }

    public string Example() => (Prefix.Length > 0 ? Words.Quote(Prefix, 20) + ", then " : "") + $"{Words.Quote(Pump)} over and over" + (Suffix.Length > 0 ? $", then {Words.Quote(Suffix)}" : "");
    public List<string> Say(Pattern p)
    {
        var l = new List<string>(); string loop = p.Text[Loop.From..Loop.To]; if (loop.Length > 40) loop = loop[..39] + "…"; loop = Words.Vis(loop); if (Times.Count == 0) return l;
        if (Defused) { if (Exponential) l.Add($"As written, {loop} could blow up, but .NET's optimiser defuses it: {Times[^1].len:n0} characters took {Ms(Times[^1].ms)}. A small change to the pattern could bring it back."); return l; }
        if (Mild) { var y = Times.First(t => t.ms > 100); l.Add($"Only a worry on very long text: {y.len:n0} characters of {Example()} took {Ms(y.ms)}, and twice as many take about 4 times as long."); return l; }
        var z = Times[^1]; string took = TimedOut ? $"was still running after {Limit} seconds" : "took " + Ms(z.ms);
        if (Exponential)
        {
            var past = Times.Where(t => t.ms > 2).TakeLast(8).ToList(); double each = 0;
            if (past.Count >= 3) { double mx = past.Average(t => t.n), my = past.Average(t => Math.Log(t.ms)); each = Math.Exp(past.Sum(t => (t.n - mx) * (Math.Log(t.ms) - my)) / past.Sum(t => (t.n - mx) * (t.n - mx))); }
            l.Add($"This pattern can blow up, at {loop}. On {Example()}, Regex.IsMatch{Here} {took} at only {z.len} characters."); if (each > 1.15) { double secs = z.ms / 1000 * Math.Pow(each, 20); l.Add($"Each extra {Words.Quote(Pump)} makes it about {each:0.0} times slower, so 20 more would take {Long(secs)}."); }
        }
        else l.Add($"This pattern gets slow on long text, at {loop}. On {Example()}, Regex.IsMatch{Here} {took} at {z.len:n0} characters. Twice the text takes about {Math.Pow(2, Degree):0} times as long.");
        var outs = new List<string>(); if (Safer != null) outs.Add(Words.Vis(Safer)); if (NonBacktracking) outs.Add("RegexOptions.NonBacktracking");
        l.Add(outs.Count > 0 ? $"{(outs.Count == 2 ? "Either of these stays" : "This stays")} fast on that text, and gave the same matches on every sample I tried: {string.Join("  or  ", outs)}" : "Give the Regex a matchTimeout if the text comes from anyone else."); return l;
    }
    public static string Ms(double ms) => ms < 10 ? $"{ms:0.0} ms" : ms < 1000 ? $"{ms:0} ms" : $"{ms / 1000:0.0} s";
    static string Long(double s) => s < 90 ? $"{s:0} seconds" : s < 5400 ? $"{s / 60:0} minutes" : s < 172800 ? $"{s / 3600:0} hours" : s < 86400 * 700.0 ? $"{s / 86400:0} days" : s < 3.2e7 * 1e6 ? $"{s / 3.156e7:n0} years" : "longer than anyone has";
}

// ───────────────────────────── Track ─────────────────────────────

/// The pattern as a railway. Every cell knows which neighbours its rail leads to, so the train
/// can be sent from anywhere to anywhere and finds its own way over the points.
sealed class Track
{
    public sealed class Box { public int W, Up, Down, X, Y; }
    public enum Ink : byte { None, Rail, Pill, Tag, Frame, Label }
    public int W, H, BaseY; public char[,] Ch; public Ink[,] What; public Node[,] Own; public short[,] Nth; byte[,] mask, go; public readonly Dictionary<Node, Box> At = new(); public readonly Dictionary<Node, (int x, int y, int w)> Labels = new();
    static readonly (int x, int y)[] Dir = [(0, -1), (0, 1), (-1, 0), (1, 0)];     // up, down, left, right
    const string Glyphs = " │││─╯╮┤─╰╭├─┴┬┼"; bool flip; readonly Dictionary<((int, int), (int, int), bool), List<(int x, int y)>> known = new(); public readonly (int x, int y) Start, End;

    public Track(Node root)
    {
        var b = Measure(root); W = b.W + 15; H = b.Up + b.Down + 1; BaseY = b.Up; Ch = new char[H, W]; What = new Ink[H, W]; Own = new Node[H, W]; Nth = new short[H, W]; mask = new byte[H, W]; go = new byte[H, W];
        bool rtl = root.Rtl; flip = rtl; Line(6, BaseY, 7, BaseY); Draw(root, 7, BaseY); flip = rtl; Line(6 + b.W, BaseY, 8 + b.W, BaseY); string l = rtl ? "match" : "start", r = rtl ? "start" : "match";
        for (int i = 0; i < 5; i++) { Put(i, BaseY, l[i], Ink.Tag, null); Put(W - 6 + i, BaseY, r[i], Ink.Tag, null); }
        flip = rtl; Line(5, BaseY, 6, BaseY); Start = rtl ? (W - 7, BaseY) : (6, BaseY); End = rtl ? (6, BaseY) : (W - 7, BaseY);
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++) if (What[y, x] == Ink.None && mask[y, x] != 0) { What[y, x] = Ink.Rail; Ch[y, x] = Glyphs[mask[y, x]]; } else if (Ch[y, x] == 0) Ch[y, x] = ' ';
    }

    public static string Label(Node n) { string s = Words.Vis(n.Src).Replace(' ', '␣'); return s.Length > 26 ? s[..24] + "…]" : s; }
    static string Open(Node n) => "(" + (n.Uncap >= 0 ? (n.Cap >= 0 ? n.Name : "") + "-" + n.Other : n.Name);
    static string Title(Node n) => n.K == Kind.Atomic ? "no going back" : n.K == Kind.IfExpr ? "if" : n.Neg && n.Kids[0].K == Kind.Empty ? "never passes" : (n.Neg ? "must not " : "must ") + (n.Behind ? "come before" : "follow");
    Box Measure(Node n)
    {
        var b = new Box { W = 1 }; At[n] = b; var k = n.Kids.Select(Measure).ToArray();
        switch (n.K)
        {
            case Kind.Empty: b.W = 1; break;
            case Kind.Lit: b.W = n.Lit.Length + 2; break;
            case Kind.Set or Kind.Assert or Kind.Ref: b.W = Label(n).Length + 2; break;
            case Kind.Seq: b.W = k.Sum(x => x.W) + k.Length - 1; b.Up = k.Max(x => x.Up); b.Down = k.Max(x => x.Down); break;
            case Kind.Group: (b.W, b.Up, b.Down) = (k[0].W, k[0].Up, k[0].Down); break;
            case Kind.Cap: (b.W, b.Up, b.Down) = (k[0].W + (n.Cap == 0 ? 0 : Open(n).Length + 3), k[0].Up, k[0].Down); break;
            case Kind.Alt: Branches(b, k); break;
            case Kind.IfRef: Branches(b, k); b.W += Test(n).Length + 1; break;
            case Kind.IfExpr: Branches(b, k[1..]); b.W += Math.Max(k[0].W, 2) + 5; b.Up = Math.Max(b.Up, k[0].Up + 1); b.Down = Math.Max(b.Down, k[0].Down + 1); break;
            case Kind.Loop: string t = Words.Times(n); b.W = Math.Max(k[0].W + 4, t.Length == 0 ? 0 : t.Length + 8); b.Up = k[0].Up + (n.Min == 0 ? 1 : 0); b.Down = k[0].Down + (n.Max > 1 ? 1 : 0); break;
            default: b.W = Math.Max(k[0].W, Title(n).Length) + 4; b.Up = k[0].Up + 1; b.Down = k[0].Down + 1; break;
        }
        return b;
    }
    static string Test(Node n) => $"if {n.Name} set?";
    static void Branches(Box b, Box[] k) { b.W = k.Max(x => x.W) + 4; b.Up = k[0].Up; b.Down = k[0].Down; for (int i = 1; i < k.Length; i++) b.Down += k[i].Up + 1 + k[i].Down; }

    void Put(int x, int y, char c, Ink k, Node n, int nth = 0) { Ch[y, x] = c; What[y, x] = k; Own[y, x] = n; Nth[y, x] = (short)nth; }
    void Text(int x, int y, string s, Ink k, Node n) { for (int i = 0; i < s.Length; i++) Put(x + i, y, s[i], k, n); }
    /// Lays rail from one cell to another. Trains run that way, or the other way when the text is read backwards.
    void Line(int x0, int y0, int x1, int y1)
    {
        int dx = Math.Sign(x1 - x0), dy = Math.Sign(y1 - y0), d = Array.IndexOf(Dir, (dx, dy)); if (d < 0) return;
        for (int x = x0, y = y0; (x, y) != (x1, y1); x += dx, y += dy) { mask[y, x] |= (byte)(1 << d); mask[y + dy, x + dx] |= (byte)(1 << (d ^ 1)); if (flip) go[y + dy, x + dx] |= (byte)(1 << (d ^ 1)); else go[y, x] |= (byte)(1 << d); }
    }

    void Draw(Node n, int x, int y)
    {
        var b = At[n]; b.X = x; b.Y = y; int e = x + b.W - 1; bool was = flip; if (n.K is not Kind.Loop) Line(x, y, e, y);
        switch (n.K)
        {
            case Kind.Empty: break;
            case Kind.Lit: Put(x, y, ' ', Ink.Pill, n, -1); Put(e, y, ' ', Ink.Pill, n, -1); for (int i = 0; i < n.Lit.Length; i++) Put(x + 1 + i, y, n.Lit[i] == ' ' ? '␣' : Words.Glyph(n.Lit[i]), Ink.Pill, n, i); break;
            case Kind.Set or Kind.Assert or Kind.Ref: Text(x, y, " " + Label(n) + " ", Ink.Pill, n); break;
            case Kind.Seq: { int at = x; foreach (var k in n.Kids) { Draw(k, at, y); at += At[k].W + 1; } break; }
            case Kind.Group: Draw(n.Kids[0], x, y); break;
            case Kind.Cap: { string o = Open(n); if (n.Cap == 0) { Draw(n.Kids[0], x, y); break; } Text(x, y, o, Ink.Tag, n); Put(e, y, ')', Ink.Tag, n); Draw(n.Kids[0], x + o.Length + 1, y); break; }
            case Kind.Alt: Fan(n.Kids, x, e, y); break;
            case Kind.IfRef: { string t = Test(n); Text(x, y, t, Ink.Tag, n); Fan(n.Kids, x + t.Length + 1, e, y); break; }
            case Kind.IfExpr: { var k = At[n.Kids[0]]; int w = Math.Max(k.W, 2) + 4; Frame(n, x, y, w, k.Up + 1, k.Down + 1); Draw(n.Kids[0], x + 2, y); Fan(n.Kids.Skip(1).ToList(), x + w + 1, e, y); break; }
            case Kind.Loop:
            {
                var k = At[n.Kids[0]]; int off = (b.W - k.W) / 2; Line(x, y, x + off, y); Draw(n.Kids[0], x + off, y); Line(x + off + k.W - 1, y, e, y); string t = Words.Times(n);
                if (n.Max > 1) { int r = y + b.Down; Line(e, y, e, r); Line(e, r, x, r); Line(x, r, x, y); Text(x + 2, r, " " + t + " ", Ink.Label, n); Labels[n] = (x + 3 + t.Length, r, 4); Put(e - 1, r, was ? '▸' : '◂', Ink.Rail, null); }
                if (n.Min == 0) { int u = y - b.Up; Line(x, y, x, u); Line(x, u, e, u); Line(e, u, e, y); if (n.Max == 1 && t != "") Text(x + 2, u, " " + t + " ", Ink.Label, n); }
                break;
            }
            default:
                Frame(n, x, y, b.W, b.Up, b.Down); if (n.K == Kind.Look) { flip = n.Behind; if (n.Behind != was) for (int i = x; i <= e; i++) if (i != (was ? x : e)) go[y, i] = 0; }
                Line(x + 1, y, x + 2, y); Draw(n.Kids[0], x + 2, y); Line(x + 1 + At[n.Kids[0]].W, y, e, y); flip = was; break;
        }
        flip = was;
    }
    void Fan(List<Node> kids, int x, int e, int y)
    {
        int row = y; for (int i = 0; i < kids.Count; i++)
        {
            var k = At[kids[i]]; if (i > 0) { int next = row + At[kids[i - 1]].Down + k.Up + 1; Line(x, row, x, next); Line(e, next, e, row); row = next; }
            Line(x, row, x + 2, row); Draw(kids[i], x + 2, row); Line(x + 1 + k.W, row, e, row);
        }
    }
    void Frame(Node n, int x, int y, int w, int up, int down)
    {
        int t = y - up, u = y + down, e = x + w - 1; for (int i = x; i <= e; i++) { Put(i, t, '┄', Ink.Frame, n); Put(i, u, '┄', Ink.Frame, n); } for (int i = t; i <= u; i++) if (i != y) { Put(x, i, '┆', Ink.Frame, n); Put(e, i, '┆', Ink.Frame, n); }
        Text(x + 1, t, Title(n), Ink.Frame, n);
    }

    /// Where the train stands during a step.
    public (int x, int y) Stop(in Step s)
    {
        var n = s.N; if (s.D is Did.Depart or Did.NoMore) return Start; if (s.D == Did.Arrive) return End; var b = At[n]; bool r = n.Way; int near = r ? b.X + b.W - 1 : b.X, far = r ? b.X : b.X + b.W - 1;
        switch (s.D)
        {
            case Did.Yes or Did.No when n.K == Kind.Lit: return (r ? b.X + 2 + s.I : b.X + s.I, b.Y);
            case Did.Yes: return (near, b.Y);
            case Did.No: return (n.K == Kind.Cap ? far : near, b.Y);
            case Did.SideIn or Did.Forbidden: return (near, b.Y);
            case Did.SideOut or Did.Cut: return (n.K == Kind.IfExpr ? Points(n) : far, b.Y);
            default: return Junction(n, s.W, s.Info);
        }
    }
    int Points(Node n) { var b = At[n]; int w = Math.Max(At[n.Kids[0]].W, 2) + 5; return n.Rtl ? b.X + b.W - 1 : b.X + w; }
    public (int x, int y) Junction(Node n, Why w, int info)
    {
        var b = At[n]; int near = n.Way ? b.X + b.W - 1 : b.X, far = n.Way ? b.X : b.X + b.W - 1;
        return w switch { Why.Branch => (near, b.Y), Why.Else => (Points(n), b.Y), Why.NotThere => (far, b.Y), _ => (info == 0 ? near : far, b.Y) };
    }

    public List<(int x, int y)> Path((int x, int y) a, (int x, int y) b, bool back)
    {
        if (known.TryGetValue((a, b, back), out var p)) return p; var from = new Dictionary<(int, int), (int, int)> { [a] = a }; var q = new Queue<(int x, int y)>(); q.Enqueue(a);
        while (q.Count > 0 && !from.ContainsKey(b)) { var c = q.Dequeue(); for (int d = 0; d < 4; d++) { var t = (x: c.x + Dir[d].x, y: c.y + Dir[d].y); if (t.x < 0 || t.y < 0 || t.x >= W || t.y >= H || from.ContainsKey(t)) continue; if (back ? (go[t.y, t.x] & 1 << (d ^ 1)) == 0 : (go[c.y, c.x] & 1 << d) == 0) continue; from[t] = c; q.Enqueue(t); } }
        p = new(); if (from.ContainsKey(b)) { for (var c = b; c != a; c = from[c]) p.Add(c); p.Reverse(); } else p.Add(b);        // no rail between them: a siding is done, so it is simply there
        if (known.Count > 5000) known.Clear(); return known[(a, b, back)] = p;
    }
}

// ───────────────────────────── Term ─────────────────────────────

enum K { None, Quit, Esc, Enter, Newline, Tab, BackTab, Up, Down, Left, Right, WordLeft, WordRight, Home, End, PageUp, PageDown, Back, Delete, WordBack, KillLine, KillEnd, Undo, Blow, Char, Paste, Click, Drag, WheelUp, WheelDown }
record struct Key(K Kind, char C = '\0', int X = 0, int Y = 0, string S = null);

static class Term
{
    static readonly List<byte> buf = new(); static long lastByte; static readonly Queue<Key> keys = new();

#if BROWSER     // terminal/Web.cs stands in for the terminal. One thread does everything there, so waiting has to let go of it.
    public static int Width => Web.Width; public static int Height => Web.Height; public static bool Pads => Web.Pads;
    public const bool Piped = false, Plain = false;
    public static string Pipe() => "";
    public static bool Enter() { Web.Typed = b => { buf.AddRange(b); lastByte = Stopwatch.GetTimestamp(); }; Write("\x1b[?1002h\x1b[?2004h\x1b[2J"); return true; }
    public static void Leave() { }
    public static void Write(string s) => Web.Write(s);
    public static async Task Rest(int ms) => await Task.Delay(ms);
    public static Task Stirred(int ms) => Web.Wait(ms);
    public static void Stir() => Web.Stir();
    static long breath;
    public static async ValueTask Breathe() { if (Stopwatch.GetElapsedTime(breath).TotalMilliseconds < 12) return; await Task.Delay(1); breath = Stopwatch.GetTimestamp(); }
    public static void Scene(string name) => Web.Scene(name);
#else
    [DllImport("libc", SetLastError = true)] static extern int open(string p, int flags); [DllImport("libc")] static extern int tcgetattr(int fd, byte[] t); [DllImport("libc")] static extern int tcsetattr(int fd, int act, byte[] t); [DllImport("libc")] static extern void cfmakeraw(byte[] t); [DllImport("libc")] static extern nint read(int fd, byte[] buf, nint n);
    [DllImport("libc")] static extern int isatty(int fd); [DllImport("libc")] static extern int dup2(int from, int to);
    static readonly byte[] saved = new byte[512]; static bool raw; static readonly Stream stdout = Console.OpenStandardOutput();
    static readonly AutoResetEvent stir = new(false);
    public static int Width => Console.WindowWidth; public static int Height => Console.WindowHeight; public static bool Pads => false;
    public static bool Plain => Console.IsOutputRedirected;
    public static Task Rest(int ms) { Thread.Sleep(ms); return Task.CompletedTask; }
    /// Waits for a key, or for one of the jobs in the background to finish.
    public static Task Stirred(int ms) { stir.WaitOne(ms); return Task.CompletedTask; }
    public static void Stir() => stir.Set();
    /// Long jobs call this now and then, so that the browser version can see to its keys. A terminal has other threads for that.
    public static ValueTask Breathe() => default;
    /// Tells the browser version which buttons would be useful.
    public static void Scene(string name) { }

    public static readonly bool Piped = isatty(0) == 0;
    /// Reads the pipe by hand: .NET must not look at stdin before the keyboard has taken its place, or it stops noticing when the window changes size.
    public static string Pipe() { var all = new MemoryStream(); var b = new byte[65536]; nint n; while ((n = read(0, b, b.Length)) > 0) all.Write(b, 0, (int)n); all.Position = 0; return new StreamReader(all, Encoding.UTF8).ReadToEnd(); }
    public static bool Enter()
    {
        if (Piped) { int k = open("/dev/tty", 0); if (k < 0 || dup2(k, 0) < 0) return false; }
        _ = Console.WindowWidth; if (tcgetattr(0, saved) != 0) return false; var t = (byte[])saved.Clone(); cfmakeraw(t); tcsetattr(0, 0, t); raw = true;
        Write("\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[?1002h\x1b[?1006h\x1b[?2004h\x1b]0;backtrack\x07\x1b[2J");
        new Thread(() => { var b = new byte[4096]; while (true) { nint n = read(0, b, b.Length); if (n <= 0) { Thread.Sleep(50); continue; } lock (buf) { for (int i = 0; i < n; i++) buf.Add(b[i]); lastByte = Stopwatch.GetTimestamp(); } stir.Set(); } }, 256 * 1024) { IsBackground = true }.Start(); return true;
    }
    public static void Leave() { if (!raw) return; raw = false; Write("\x1b[?1002l\x1b[?1006l\x1b[?2004l\x1b[?7h\x1b[0m\x1b[?25h\x1b[?1049l\x1b]0;\x07"); tcsetattr(0, 0, saved); }
    public static void Write(string s) { try { stdout.Write(Encoding.UTF8.GetBytes(s)); stdout.Flush(); } catch (IOException) { } }
#endif

    static readonly byte[] pasteEnd = "\x1b[201~"u8.ToArray();
    public static bool Next(out Key k)
    {
        if (keys.Count == 0) lock (buf)
        {
            int i = 0; void Add(K k) => keys.Enqueue(new(k));
            while (i < buf.Count)
            {
                byte c = buf[i];
                if (c != 27)
                {
                    int n = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4; if (i + n > buf.Count) break; if (n > 1) { foreach (char u in Encoding.UTF8.GetString(buf.GetRange(i, n).ToArray())) keys.Enqueue(new(K.Char, u)); i += n; continue; } i++;
                    switch (c) { case 3: Add(K.Quit); break; case 13: Add(K.Enter); break; case 10: Add(K.Newline); break; case 9: Add(K.Tab); break; case 127 or 8: Add(K.Back); break; case 1: Add(K.Home); break; case 5: Add(K.End); break; case 21: Add(K.KillLine); break; case 11: Add(K.KillEnd); break; case 23: Add(K.WordBack); break; case 26: Add(K.Undo); break; case 2: Add(K.Blow); break; case >= 32: keys.Enqueue(new(K.Char, (char)c)); break; }
                    continue;
                }
                if (i + 1 >= buf.Count) { if (Stopwatch.GetElapsedTime(lastByte).TotalMilliseconds < 40) break; Add(K.Esc); i++; continue; }
                char d = (char)buf[i + 1]; if (d is 'b' or 'f') { Add(d == 'b' ? K.WordLeft : K.WordRight); i += 2; continue; } if (d == 127) { Add(K.WordBack); i += 2; continue; } if (d == 13) { Add(K.Newline); i += 2; continue; }
                if (d is not ('[' or 'O')) { Add(K.Esc); i++; continue; }
                int j = i + 2; while (j < buf.Count && (buf[j] < 0x40 || buf[j] > 0x7e)) j++; if (j >= buf.Count) break;
                string p = Encoding.ASCII.GetString(buf.GetRange(i + 2, j - i - 2).ToArray()); char f = (char)buf[j]; int after = j + 1;
                if (f == '~' && p == "200")
                {
                    int e = -1; for (int q = after; q + 6 <= buf.Count; q++) { bool ok = true; for (int z = 0; z < 6 && ok; z++) ok = buf[q + z] == pasteEnd[z]; if (ok) { e = q; break; } }
                    if (e < 0) { if (Stopwatch.GetElapsedTime(lastByte).TotalMilliseconds < 1500) break; e = buf.Count; }
                    string text = Encoding.UTF8.GetString(buf.GetRange(after, e - after).ToArray()); if (!text.Contains('\n')) text = text.Replace('\r', '\n'); keys.Enqueue(new(K.Paste, S: text)); i = Math.Min(buf.Count, e + 6); continue;
                }
                i = after; bool far = p.EndsWith(";3") || p.EndsWith(";5");
                if (p.StartsWith('<'))
                {
                    var a = p[1..].Split(';'); if (a.Length < 3 || !int.TryParse(a[0], out int b) || !int.TryParse(a[1], out int x) || !int.TryParse(a[2], out int y)) continue;
                    if (b == 64) Add(K.WheelUp); else if (b == 65) Add(K.WheelDown); else if (f == 'M' && (b & 3) == 0) keys.Enqueue(new((b & 32) != 0 ? K.Drag : K.Click, X: x - 1, Y: y - 1)); continue;
                }
                var key = f switch { 'A' => K.Up, 'B' => K.Down, 'C' => far ? K.WordRight : K.Right, 'D' => far ? K.WordLeft : K.Left, 'H' => K.Home, 'F' => K.End, 'Z' => K.BackTab, '~' => p switch { "1" or "7" => K.Home, "4" or "8" => K.End, "3" => K.Delete, "5" => K.PageUp, "6" => K.PageDown, _ => K.None }, _ => K.None }; if (key != K.None) Add(key);
            }
            buf.RemoveRange(0, i);
        }
        return keys.TryDequeue(out k);
    }
}

sealed class Screen(bool colour)
{
    public struct Cell : IEquatable<Cell> { public char C; public int F, B; public bool Bold, Under; public readonly bool Equals(Cell o) => C == o.C && F == o.F && B == o.B && Bold == o.Bold && Under == o.Under; }
    public int W, H; Cell[] now = [], was = []; readonly StringBuilder o = new(1 << 16);
    public void Size(int w, int h) { W = w; H = h; now = new Cell[w * h]; was = new Cell[w * h]; }
    public void Wipe(int b) => Array.Fill(now, new Cell { C = ' ', B = b, F = b });
    public ref Cell At(int x, int y) => ref now[y * W + x];
    public bool In(int x, int y) => x >= 0 && y >= 0 && x < W && y < H;
    public int Text(int x, int y, string s, int f, int b = -1, bool bold = false, int max = int.MaxValue) { foreach (char c in s) { if (max-- <= 0) break; if (In(x, y)) { ref var q = ref At(x, y); q.C = c; q.F = f; if (b >= 0) q.B = b; q.Bold = bold; q.Under = false; } x++; } return x; }
    public void Fill(int x, int y, int w, int b) { for (int i = 0; i < w; i++) if (In(x + i, y)) { ref var q = ref At(x + i, y); q.C = ' '; q.B = b; } }
    static int Near(int c) { int r = c >> 16, g = c >> 8 & 255, b = c & 255; int q(int v) => v < 48 ? 0 : v < 115 ? 1 : (v - 35) / 40; int l(int v) => v == 0 ? 0 : 55 + v * 40; int cr = q(r), cg = q(g), cb = q(b), grey = Math.Clamp((r + g + b) / 3 - 3, 0, 235) / 10, gv = 8 + grey * 10; int d(int x, int y, int z) => (r - x) * (r - x) + (g - y) * (g - y) + (b - z) * (b - z); return Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)) > 24 || d(l(cr), l(cg), l(cb)) <= d(gv, gv, gv) ? 16 + 36 * cr + 6 * cg + cb : 232 + Math.Min(grey, 23); }
    public void Show()
    {
        o.Clear().Append("\x1b[?2026h"); int f = -1, b = -1; bool bold = false, under = false; int cx = -1, cy = -1;
        for (int y = 0; y < H; y++) for (int x = 0; x < W; x++)
        {
            ref var c = ref now[y * W + x]; if (c.Equals(was[y * W + x])) continue; was[y * W + x] = c; if (cx != x || cy != y) o.Append($"\x1b[{y + 1};{x + 1}H");
            if (c.Bold != bold || c.Under != under) { o.Append("\x1b[0"); if (c.Bold) o.Append(";1"); if (c.Under) o.Append(";4"); o.Append('m'); bold = c.Bold; under = c.Under; f = b = -1; }
            if (c.F != f) { f = c.F; o.Append(colour ? $"\x1b[38;2;{f >> 16};{f >> 8 & 255};{f & 255}m" : $"\x1b[38;5;{Near(f)}m"); } if (c.B != b) { b = c.B; o.Append(colour ? $"\x1b[48;2;{b >> 16};{b >> 8 & 255};{b & 255}m" : $"\x1b[48;5;{Near(b)}m"); }
            o.Append(c.C == 0 ? ' ' : c.C); cx = x + 1; cy = y;
        }
        o.Append("\x1b[0m\x1b[?2026l"); if (o.Length > 22) Term.Write(o.ToString());
    }
}

/// One editable line, wrapped over a few rows.
sealed class Field
{
    public string S = ""; public int At; public int Top;
    public void Set(string s) { S = s; At = s.Length; }
    public bool Key(Key k)
    {
        string was = S;
        switch (k.Kind)
        {
            case K.Char: S = S.Insert(At, k.C.ToString()); At++; break; case K.Paste: S = S.Insert(At, k.S); At += k.S.Length; break; case K.Newline: S = S.Insert(At, "\n"); At++; break;
            case K.Back: if (At > 0) S = S.Remove(--At, 1); break; case K.Delete: if (At < S.Length) S = S.Remove(At, 1); break;
            case K.Left: At = Math.Max(0, At - 1); break; case K.Right: At = Math.Min(S.Length, At + 1); break; case K.Home: At = 0; break; case K.End: At = S.Length; break;
            case K.WordLeft: At = Word(-1); break; case K.WordRight: At = Word(1); break; case K.WordBack: { int to = Word(-1); S = S.Remove(to, At - to); At = to; break; } case K.KillLine: S = S[At..]; At = 0; break; case K.KillEnd: S = S[..At]; break;
        }
        return S != was;
    }
    int Word(int d) { int i = At; bool W(int j) => char.IsLetterOrDigit(S[j]); if (d < 0) { while (i > 0 && !W(i - 1)) i--; while (i > 0 && W(i - 1)) i--; } else { while (i < S.Length && !W(i)) i++; while (i < S.Length && W(i)) i++; } return i; }
}

// ───────────────────────────── App ─────────────────────────────

static class App
{
    const int Bg = 0x0f1a17, Panel = 0x16251f, Rail = 0x55746a, Lit = 0xeadfb8, PillB = 0x263b32, PillF = 0xd3e4d8, Done = 0x2c6b4c, Green = 0x45b872, Red = 0xd1453b, Amber = 0xf4b13e, Text = 0xe8f0ea, Dim = 0x86a094, Engine1 = 0xb3261e, Brass = 0xffd873, Maroon = 0x6d1f2b;
    static readonly int[] Groups = [0x7fc8f8, 0xf6a5c0, 0xb9e28c, 0xf8c471, 0xc3a6ff, 0x7fe0d0];
    static readonly (char key, RegexOptions o, string name)[] Options = [('i', RegexOptions.IgnoreCase, "ignore case"), ('m', RegexOptions.Multiline, "multiline"), ('s', RegexOptions.Singleline, "singleline"), ('x', RegexOptions.IgnorePatternWhitespace, "ignore pattern spaces"), ('n', RegexOptions.ExplicitCapture, "named groups only"), ('r', RegexOptions.RightToLeft, "right to left"), ('e', RegexOptions.ECMAScript, "ECMAScript"), ('a', Any.NewLine, "any new line"), ('c', RegexOptions.CultureInvariant, "culture invariant")];

    const string Help = """
        backtrack: watch a .NET regular expression run, as a train on a railway.

          dotnet run backtrack.cs                            open it and start typing
          dotnet run backtrack.cs -- 'pattern' 'text'        open it on these
          cat app.log | dotnet run backtrack.cs -- 'pattern' use a file or a pipe as the text
          dotnet run backtrack.cs -- --why 'pattern' 'text'  print the explanation and stop
          dotnet run backtrack.cs -- check 30                compare its engine with the real one

          --lines            take each line as a separate text (page up and down to move between them)
          --file, -f F       read the text from a file
          --why, -w          print, don't open the railway. This is the default when the output is piped.
                             Exits with 0 for a match, 1 for none, 2 for a broken pattern.
          -i -m -s -x -n     the same letters as in (?imsxn). Also --right-to-left --ecma
          --any-newline      --culture-invariant
          --256 --truecolor  if the colours look wrong
          --                 everything after this is pattern and text, even if it starts with a dash

        One line break at the end of a file or pipe is dropped. Quote the pattern with single quotes.

        On the railway
          tab                pattern, then text, then the train
          enter              run the closest try from its start
          space              stop and go            + and -     faster and slower
          left, right        one step               up, down    last and next time it went back
          home, end          first and last step    f           where it came closest
          1 to 5             take a suggestion      u, ctrl-z   undo
          i m s x n r e a c  switch an option (while the train has the keys)
          [ and ]            earlier and later match
          b, ctrl-b          load the text that blows the pattern up, if there is one
          ctrl-j             a line break in the text or pattern
          q, ctrl-c          leave, and print the pattern as C#
        You can also click: on the letters, the fields, and anywhere in the journey.

        Everything in the syntax is covered. Three things to know:
          The ride is the pattern as written. .NET's optimiser takes short cuts to the same answer, so the
          real thing needs fewer steps. If it gets a different answer, you are told.
          RegexOptions.NonBacktracking uses another engine that has no train to watch. It is only offered as a way out.
          The check for patterns that blow up tries a lot of texts. It can miss one, so silence isn't proof.
        """;

    static readonly Field pat = new(), txt = new(); static RegexOptions opt; static int focus; static Pattern pattern; static Track track; static string error; static int errorAt = -1; static Run run; static Verdict verdict; static Danger danger; static bool checking; static string dangerFor; static int from;
    static readonly System.Collections.Concurrent.ConcurrentQueue<Action> done = new(); static CancellationTokenSource work = new(), hunt = new(); static readonly Stack<(string, string, RegexOptions)> past = new(); static readonly List<string> samples = new(); static int sample; static List<bool?> marks = new();
#if BROWSER     // there, ctrl-c is for copying
    static readonly string Guide = Help.Replace("q, ctrl-c          leave, and print the pattern as C#", "q                  leave, and print the pattern as C#\n          ctrl-c             copy the pattern as C#"); const string CtrlC = "copy C#";
#else
    const string Guide = Help, CtrlC = "leave";
#endif
    static int cur; static bool playing, quit, help; static int helpTop; static int speed = 1; static double held; static List<(int x, int y)> path = new(); static double along; static double camX, camY; static bool jump = true; static Screen sc; static bool changed = true; static bool lines;

    public static async Task<int> Start(string[] a)
    {
        bool why = false, literal = false; string file = null; var words = new List<string>(); string term = Environment.GetEnvironmentVariable("TERM_PROGRAM") ?? "", ct = Environment.GetEnvironmentVariable("COLORTERM") ?? "";
        bool colour = ct.Contains("truecolor") || ct.Contains("24bit") || term is "iTerm.app" or "ghostty" or "WezTerm" or "vscode" || (Environment.GetEnvironmentVariable("TERM") ?? "").Contains("kitty"); bool named = false;
        for (int i = 0; i < a.Length; i++)
        {
            string x = a[i]; if (literal) { words.Add(x); continue; }
            switch (x)
            {
                case "--": literal = true; break; case "--help" or "-h": Console.WriteLine(Help); return 0; case "--why" or "-w": why = true; break; case "--lines": lines = true; break; case "--256": colour = false; break; case "--truecolor": colour = true; break;
                case "--file" or "-f": if (i + 1 >= a.Length) { Console.Error.WriteLine($"{x} needs a file name."); return 2; } file = a[++i]; break; case "--right-to-left": opt |= RegexOptions.RightToLeft; break; case "--ecma": opt |= RegexOptions.ECMAScript; break; case "--any-newline": opt |= Any.NewLine; break; case "--culture-invariant": opt |= RegexOptions.CultureInvariant; break;
                case "check" when words.Count == 0 && a.Length <= i + 3: return Check.Go(i + 1 < a.Length && double.TryParse(a[i + 1], NumberStyles.Float, CultureInfo.InvariantCulture, out double secs) ? secs : 10, i + 2 < a.Length && int.TryParse(a[i + 2], out int seed) ? seed : Environment.TickCount);
                default:
                    if (x.Length > 1 && x[0] == '-' && x[1..].All("imsxn".Contains)) { foreach (char c in x[1..]) opt |= Options.First(q => q.key == c).o; break; }
                    if (x.StartsWith("--") && x.Length > 3 && x[2..].All(c => char.IsAsciiLetterLower(c) || c == '-')) { Console.Error.WriteLine($"backtrack doesn't know {x}. Try --help. If it is your pattern, put -- before it."); return 2; }
                    words.Add(x); break;
            }
        }
        if (words.Count > 2) { Console.Error.WriteLine($"That is {words.Count} things, and I expected a pattern and a text. Put each one in single quotes."); return 2; }
        if (words.Count > 0) { pat.Set(FromCode(words[0])); named = true; }
        string text = words.Count > 1 ? words[1] : null; if (file != null) try { text = Trim(File.ReadAllText(file)); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Console.Error.WriteLine($"I can't read {file}: {e.Message}"); return 2; }
        if (text == null && Term.Piped) text = Trim(Term.Pipe());
        samples.AddRange(lines ? (text ?? "").Split('\n').Select(l => l) : [text ?? ""]);
        if (why || Term.Plain) { if (!named) { Console.Error.WriteLine("What pattern? Try: --why 'pattern' 'text'"); return 2; } Console.OutputEncoding = new UTF8Encoding(false); return await Report(); }
        if (!named && text == null) { pat.Set(@"^(\d{4})-(0[1-9]|1[0-2])-\d+$"); samples[0] = "2026-13-25"; }
        txt.Set(samples[0]); focus = named && text != null ? 2 : named ? 1 : 0; return await Ride(colour);
    }
    static string Trim(string s) => s.EndsWith("\r\n") && s.IndexOf('\n') == s.Length - 1 ? s[..^2] : s.EndsWith('\n') ? s[..^1] : s;
    /// Takes a pattern pasted straight out of C#, quotes and all.
    static string FromCode(string s) { string t = s.Trim(); if (t.Length > 3 && t.StartsWith("@\"") && t.EndsWith('"')) return t[2..^1].Replace("\"\"", "\""); if (t.Length > 6 && t.StartsWith("\"\"\"") && t.EndsWith("\"\"\"") && !t.Contains('\n')) return t[3..^3]; return s; }
    static string ToCode(string p, RegexOptions o) { var on = Options.Where(q => (o & q.o) != 0).Select(q => "RegexOptions." + (q.o == Any.NewLine ? "AnyNewLine" : q.o.ToString())); string s = string.Join(" | ", on); return $"new Regex(@\"{p.Replace("\"", "\"\"")}\"{(s == "" ? "" : ", " + s)})"; }

    static string Broken(RegexParseException e) => e.Error switch
    {
        RegexParseError.InsufficientClosingParentheses => "A ( is never closed.", RegexParseError.InsufficientOpeningParentheses => "This ) has no ( to close.", RegexParseError.UnterminatedBracket => "A [ is never closed.",
        RegexParseError.QuantifierAfterNothing => "This repeats nothing: there is no piece before it.", RegexParseError.NestedQuantifiersNotParenthesized => "Two repeats in a row. Put the first one in (?: ) if you mean it.", RegexParseError.ReversedQuantifierRange => "The smaller number goes first in {a,b}.",
        RegexParseError.ReversedCharacterRange => "This range is backwards: the first character comes after the second.", RegexParseError.UnescapedEndingBackslash => "The pattern ends in the middle of an escape. Use \\\\ for a backslash.",
        RegexParseError.ShorthandClassInCharacterRange => "A class such as \\d can't be one end of a range. Put the - first or last, or write \\-.", RegexParseError.UndefinedNumberedReference or RegexParseError.UndefinedNamedReference => "That refers to a group that isn't in the pattern.",
        RegexParseError.UnrecognizedEscape => "That isn't an escape .NET knows. For the plain letter, drop the backslash.", RegexParseError.InvalidGroupingConstruct => "I don't know what kind of group this is. .NET has (?: (?= (?! (?<= (?<! (?> (?<name> and (?(test).",
        _ => e.Message.Contains(" - ") ? e.Message[(e.Message.LastIndexOf(" - ") + 3)..] : e.Message
    } + $" (at character {Math.Min(e.Offset, pat.S.Length)} of the pattern)";

    // ── without the railway ──

    static async Task<int> Report()
    {
        Pattern p; try { p = new Pattern(pat.S, opt); } catch (RegexParseException e) { Console.WriteLine($"The pattern is broken. {Broken(e)}"); return 2; } catch (ArgumentException) when (Refused()) { Console.WriteLine(Clash); return 2; } catch (Exception e) { Console.WriteLine(Tripped(e)); return 2; }
        int width = 100; try { if (!Term.Plain) width = Math.Clamp(Term.Width, 40, 110); } catch (IOException) { }
        void Out(string s, string first, string rest) { bool one = true; foreach (string l in Wrap(s, width - rest.Length)) { Console.WriteLine((one ? first : rest) + l); one = false; } }
        int hits = 0, n = 0;
        foreach (string t in samples)
        {
            n++; int at = p.Real.RightToLeft ? t.Length : 0; var r = new Engine(p.Prog, t).Go(at, 200_000, 1_000_000); var v = Verdict.Of(p, t, at, r); bool ok = v.Match; try { ok = p.Real.IsMatch(t); } catch (RegexMatchTimeoutException) { } if (ok) hits++;
            if (lines) { Out(v.Match ? v.Head : v.Lines.FirstOrDefault() ?? v.Head, $"{(ok ? "✓" : "✗")} {n,3}  ", "       "); if (v.Differs != null) Out(v.Differs, "       ! ", "         "); continue; }
            await v.Suggest(p, t, default); Console.WriteLine(v.Head); foreach (string l in v.Lines) Out(l, "  ", "  "); if (v.Differs != null) { Console.WriteLine(); Out(v.Differs, "! ", "  "); }
            if (v.Fixes.Count > 0) { Console.WriteLine(v.Match ? "\nWorth knowing:" : "\nIt would match if you change one thing. Each of these was tried on the real Regex:"); foreach (var f in v.Fixes) { Out(f.Say, "  • ", "    "); if (f.Pattern != null) Console.WriteLine("      " + Words.Vis(f.Pattern)); } }
        }
        if (lines) Console.WriteLine($"\n{hits} of {n} matched.");
        if (await Danger.Find(p, default, samples[0]) is { } d && d.Say(p) is { Count: > 0 } say) { Console.WriteLine(); for (int i = 0; i < say.Count; i++) Out(say[i], i == 0 && !d.Mild && !d.Defused ? "! " : "  ", "  "); }
        return lines ? hits > 0 ? 0 : 1 : hits > 0 ? 0 : 1;
    }

    static List<string> Wrap(string s, int w)
    {
        var l = new List<string>(); w = Math.Max(8, w); while (s.Length > w) { int k = s.LastIndexOf(' ', w); if (k < w / 3) k = w; l.Add(s[..k]); s = s[k..].TrimStart(' '); } l.Add(s); return l;
    }

    // ── keeping up with the typing ──

    static void Remember() { past.Push((pat.S, txt.S, opt)); }
    /// A moment to see whether more typing is coming. False if it did.
    static async Task<bool> Quiet(int ms, CancellationToken stop) { try { await Task.Delay(ms, stop); return true; } catch (OperationCanceledException) { return false; } }
    static void Changed(bool patternToo = true)
    {
        work.Cancel(); work = new(); var stop = work.Token; playing = false; changed = true; if (samples.Count > 0) samples[sample] = txt.S;
        if (patternToo)
        {
            try { var p = new Pattern(pat.S, opt); pattern = p; track = new Track(p.Root); error = null; errorAt = -1; jump = true; }
            catch (RegexParseException e) { error = Broken(e); errorAt = e.Offset; } catch (ArgumentException) when (Refused()) { error = Clash; }
            catch (Exception e) { error = Tripped(e); }
            marks = null; string key = pat.S + "\0" + (int)opt; if (error == null && key != dangerFor)
            { hunt.Cancel(); hunt = new(); var h = hunt.Token; danger = null; checking = true; dangerFor = key; var p = pattern; string s = txt.S; Task.Run(async () => { if (!await Quiet(350, h)) return; Danger d = null; try { d = await Danger.Find(p, h, s.Length < 2000 ? s : ""); } catch (Exception) { } if (!h.IsCancellationRequested) Post(() => { if (dangerFor == key) { danger = d; checking = false; } }); }); }
        }
        if (error != null) { run = null; verdict = null; return; }
        from = pattern.Real.RightToLeft ? txt.S.Length : 0; Search();
    }
    static string Tripped(Exception e)
    {
        try { _ = new Regex(pat.S, opt); } catch (Exception n) { return $"This pattern is valid, but .NET itself crashes on it: new Regex throws {n.GetType().Name}. Your program would too."; }
        return $"Regex accepts this pattern, but backtrack tripped over it, so there is no train. That is a bug here, not in your pattern: {e.GetType().Name}, {e.StackTrace?.Split('\n')[0].Trim()}";
    }
    const string Clash = "Those options can't be used together. ECMAScript only goes with ignore case, multiline and culture invariant.";
    static bool Refused() { try { _ = new Regex(pat.S, opt); return false; } catch (ArgumentException) { return true; } }
    static void Post(Action a) { done.Enqueue(a); Term.Stir(); }
    static void Search()
    {
        var stop = work.Token; var p = pattern; string t = txt.S; int f = from; var r = new Engine(p.Prog, t).Go(f, 200_000, 20_000);
        if (!r.Tired) { Verdict v = Verdict.Of(p, t, f, r); Take(r, v); Task.Run(async () => { if (!await Quiet(120, stop)) return; var w = Verdict.Of(p, t, f, r); await w.Suggest(p, t, stop); if (!stop.IsCancellationRequested) Post(() => { if (!stop.IsCancellationRequested) verdict = w; }); }); }
        else { Take(r, null); Task.Run(async () => { if (!await Quiet(100, stop)) return; var r2 = new Engine(p.Prog, t).Go(f, 200_000, 1_000_000, stop); if (stop.IsCancellationRequested) return; var w = Verdict.Of(p, t, f, r2); Post(() => { if (!stop.IsCancellationRequested) Take(r2, w); }); w = Verdict.Of(p, t, f, r2); await w.Suggest(p, t, stop); if (!stop.IsCancellationRequested) Post(() => { if (!stop.IsCancellationRequested) verdict = w; }); }); }
        if (marks == null && samples.Count > 1) { marks = [.. new bool?[samples.Count]]; var m = marks; var all = samples.ToArray(); Task.Run(async () => { for (int i = 0; i < Math.Min(all.Length, 400); i++) { await Term.Breathe(); try { m[i] = p.Real.IsMatch(all[i]); } catch (RegexMatchTimeoutException) { } } Post(() => { }); }); }
        else if (marks != null && sample < marks.Count) try { marks[sample] = p.Real.IsMatch(t); } catch (RegexMatchTimeoutException) { marks[sample] = null; }
    }
    static void Take(Run r, Verdict v) { run = r; verdict = v; Go(v == null ? 0 : v.Match && r.Match ? r.Log.Count - 1 : v.Closest >= 0 ? v.Closest : r.Log.Count - 1); journeyFor = null; }
    static void Go(int i) { cur = Math.Clamp(i, 0, Math.Max(0, run.Log.Count - 1)); along = 1; path = []; held = 0; }
    static int TryStart(int i) { while (i > 0 && run.Log[i].D != Did.Depart) i--; return i; }

    static void Sample(int d) { if (samples.Count < 2) return; samples[sample] = txt.S; sample = Math.Clamp(sample + d, 0, samples.Count - 1); txt.Set(samples[sample]); Changed(false); }
    static void Undo() { if (past.Count == 0) return; string t; (t, txt.S, opt) = past.Pop(); pat.S = t; pat.At = Math.Min(pat.At, t.Length); txt.At = Math.Min(txt.At, txt.S.Length); Changed(); }

    static void Apply(int i) { if (verdict == null || i >= verdict.Fixes.Count) return; var f = verdict.Fixes[i]; Remember(); if (f.Pattern != null) pat.Set(f.Pattern); if (f.Text != null) txt.Set(f.Text); if (f.Opt is { } o) opt = o; Changed(); }
    static void Blow() { if (danger == null || danger.Defused) return; Remember(); int n = danger.Exponential ? Math.Clamp(12 / danger.Pump.Length + 2, 5, 10) : 6; txt.Set(danger.Attack(n)); focus = 2; Changed(false); if (run != null) { Go(0); playing = true; } }

    static void Press(Key k)
    {
        changed = true; if (k.Kind == K.Quit)
        {
#if BROWSER     // there, ctrl-c is for copying
            string code = ToCode(pat.S, opt); Web.Copy(code); copied = "Copied: " + code; return;
#else
            quit = true; return;
#endif
        }
        copied = null; if (help) { if (k.Kind is K.Down or K.PageDown or K.WheelDown) helpTop = Math.Min(helpTop + (k.Kind == K.PageDown ? 10 : 1), Math.Max(0, Guide.Split('\n').Length - sc.H)); else if (k.Kind is K.Up or K.PageUp or K.WheelUp) helpTop = Math.Max(0, helpTop - (k.Kind == K.PageUp ? 10 : 1)); else { help = false; helpTop = 0; } return; }
        switch (k.Kind)
        {
            case K.Tab: focus = (focus + 1) % 3; return; case K.BackTab: focus = (focus + 2) % 3; return; case K.Undo: Undo(); return; case K.Blow: Blow(); return; case K.PageUp: Sample(-1); return; case K.PageDown: Sample(1); return;
            case K.Enter: if (run == null) return; focus = 2; Go(TryStart(verdict is { Closest: >= 0 } && !run.Match ? verdict.Closest : run.Log.Count - 1)); playing = true; return;
            case K.Click or K.Drag: Mouse(k); return; case K.WheelUp or K.WheelDown: if (run != null) { playing = false; Go(cur + (k.Kind == K.WheelUp ? -1 : 1)); } return;
        }
        if (focus < 2)
        {
            if (k.Kind == K.Esc) { focus = 2; return; } if (k.Kind == K.Up) { focus = 0; return; } if (k.Kind == K.Down) { focus = Math.Min(2, focus + 1); return; }
            var f = focus == 0 ? pat : txt; var was = (pat.S, txt.S, opt); if (k.Kind == K.Paste && focus == 0 && f.S == "") k = k with { S = FromCode(k.S) }; if (f.Key(k)) { past.Push(was); Changed(focus == 0); } return;
        }
        if (k.Kind == K.Char && k.C == 'q') { quit = true; return; } if (k.Kind == K.Char && k.C == '?') { help = true; return; } if (k.Kind == K.Char && k.C == 'u') { Undo(); return; }
        if (k.Kind == K.Char) foreach (var (key, o, _) in Options) if (k.C == key) { Remember(); opt ^= o; Changed(); return; }
        if (k.Kind == K.Char && k.C is >= '1' and <= '5') { Apply(k.C - '1'); return; } if (k.Kind == K.Char && k.C == 'b') { Blow(); return; } if (run == null) return;
        switch (k.Kind)
        {
            case K.Left: playing = false; Go(cur - 1); break; case K.Right: playing = false; Advance(); break; case K.Home: playing = false; Go(0); break; case K.End: playing = false; Go(run.Log.Count - 1); break;
            case K.Up: playing = false; { int i = cur - 1; while (i > 0 && run.Log[i].D != Did.Reverse) i--; Go(i); } break; case K.Down: playing = false; { int i = cur + 1; while (i < run.Log.Count - 1 && run.Log[i].D != Did.Reverse) i++; Go(i); } break;
            case K.Char:
                switch (k.C)
                {
                    case ' ': if (!playing && cur >= run.Log.Count - 1) Go(TryStart(run.Log.Count - 1 - (run.Match ? 0 : 1))); playing = !playing; break; case '+' or '=': speed = Math.Min(8, speed + 1); break; case '-': speed = Math.Max(0, speed - 1); break;
                    case 'f': playing = false; if (verdict is { Closest: >= 0 }) Go(verdict.Closest); break;
                    case ']': if (run.Match) { int next = pattern.Real.RightToLeft ? run.Index : run.Index + run.Length; if (run.Length == 0) next += pattern.Real.RightToLeft ? -1 : 1; if (next >= 0 && next <= txt.S.Length) { int was = from; from = next; if (!pattern.Real.Match(txt.S, next).Success) from = was; else starts.Push(was); Search(); } } break;
                    case '[': if (starts.Count > 0) { from = starts.Pop(); Search(); } break;
                }
                break;
        }
    }
    static readonly Stack<int> starts = new(); static string copied;
    static readonly List<(int x0, int y0, int x1, int y1, Action<int, int> hit)> zones = new();
    static void Mouse(Key k) { for (int i = zones.Count - 1; i >= 0; i--) { var z = zones[i]; if (k.X >= z.x0 && k.X <= z.x1 && k.Y >= z.y0 && k.Y <= z.y1) { z.hit(k.X - z.x0, k.Y - z.y0); return; } } }

    // ── the clock ──

    static double Beat => .42 / Math.Pow(2, speed - 1);
    static void Advance() { if (run == null || cur >= run.Log.Count - 1) { playing = false; return; } var a = track.Stop(run.Log[cur]); cur++; var s = run.Log[cur]; if (s.D is Did.Depart or Did.NoMore) path = [track.Start]; else path = track.Path(a, track.Stop(s), s.D == Did.Reverse); along = 0; held = 0; }

    static async Task<int> Ride(bool colour)
    {
        sc = new Screen(colour);
#if !BROWSER
        using var s1 = PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => { c.Cancel = true; quit = true; }); using var s2 = PosixSignalRegistration.Create(PosixSignal.SIGHUP, c => { c.Cancel = true; quit = true; });
#endif
        if (!Term.Enter()) { Console.Error.WriteLine("backtrack needs a terminal to draw in. For a plain answer, use --why."); return 2; }
        try
        {
            Changed(); var clock = Stopwatch.StartNew(); double was = 0, sized = -9; bool fits = true;
            while (!quit)
            {
                double now = clock.Elapsed.TotalSeconds, dt = Math.Min(.2, now - was); was = now;
                while (Term.Next(out var k)) Press(k); while (done.TryDequeue(out var a)) { a(); changed = true; }
                if (now - sized > .15) { sized = now; int w = Math.Clamp(Term.Width, 1, 400), h = Math.Clamp(Term.Height, 1, 150); if (w != sc.W || h != sc.H) { sc.Size(w, h); Term.Write("\x1b[0m\x1b[2J"); jump = changed = true; fits = w >= 44 && h >= 20; if (!fits) Term.Write($"\x1b[1;1HThe railway needs 44 x 20.\x1b[2;1HThis is {w} x {h}."); } }
                bool moving = Tick(dt); if (fits && (moving || changed)) { changed = false; bool still = !Draw(); if (!still) changed = true; Term.Scene(Buttons()); }
                double left = 1 / 30.0 - (clock.Elapsed.TotalSeconds - was); if (moving || changed) { await Term.Rest(Math.Max(1, (int)(left * 1000))); } else await Term.Stirred(120);
            }
        }
        finally { Term.Leave(); work.Cancel(); hunt.Cancel(); }
        Console.WriteLine(ToCode(pat.S, opt)); return 0;
    }
    static string Buttons() => help ? "help" : focus < 2 ? focus == 0 ? "pattern" : "text" : string.Join(' ', "train", playing ? "going" : "still", verdict?.Fixes.Count ?? 0, danger is { Defused: false, Mild: false } ? "blows" : "safe", run is { Match: true } || starts.Count > 0 ? "found" : "none");
    static bool Tick(double dt)
    {
        if (run == null) return false; if (along < 1) { along += dt / Math.Max(.02, Beat * .6); if (along < 1) return true; along = 1; changed = true; } if (!playing) return false;
        held += dt; int guard = 0;
        while (playing && guard++ < 4000)
        {
            var s = run.Log[cur]; double wait = Beat * (s.D switch { Did.No or Did.Forbidden => 1.3, Did.Reverse => .8, Did.Arrive => 1, _ => .4 }); if (verdict is { } v && cur == v.Closest && !run.Match && Beat > .05) wait += .9;
            if (held < wait) break; held -= wait; bool end = cur >= run.Log.Count - 1 || !run.Match && cur + 1 < run.Log.Count && run.Log[cur + 1].D is Did.Depart or Did.NoMore && verdict is { Closest: >= 0 } q && cur >= q.Closest;
            if (end) { playing = false; break; } double keep = held; Advance(); held = keep; if (Beat > .05) { held = 0; break; } along = 1;
        }
        return true;
    }

    // ── what the train is doing, in words ──

    static string Say(in Step s, int i)
    {
        string t = txt.S; string src(Node n) { string q = Words.Vis(pattern.Text[n.From..n.To]); return q.Length > 34 ? q[..33] + "…" : q; } bool r = s.N != null && s.N.Rtl;
        switch (s.D)
        {
            case Did.Depart: return $"{(i == 0 ? "Setting off" : "Trying again")} from character {s.Start + 1}.";
            case Did.Arrive: return "Arrived. Everything in the pattern is satisfied.";
            case Did.NoMore: return "Every starting place has been tried, and none of them works.";
            case Did.Yes:
                if (s.N.K == Kind.Assert) return $"{src(s.N)} is satisfied: this is {Words.Wants(s.N)}."; if (s.N.K == Kind.Ref) return $"{src(s.N)} finds {Words.Quote(t[Math.Min(s.Pos, s.After)..Math.Max(s.Pos, s.After)])} again.";
                return $"{(s.N.K == Kind.Lit ? Words.Name(s.N.Lit[s.I]) : src(s.N))} {(s.N.K == Kind.Lit ? "is here" : "takes " + Words.Name(t[Math.Min(s.Pos, s.After)]))}.";
            case Did.No:
                int at = r ? s.Pos - 1 : s.Pos; string met = at < 0 || at >= t.Length ? r ? "this is the start of the text" : "the text has ended" : $"{(r ? "the character before is" : "here is")} {Words.Name(t[at])}";
                string end = s.Forks == null ? " Nowhere left to go back to, so this try is over." : "";
                if (s.N.K == Kind.Cap) return $"{src(s.N)} needs {Words.Wants(s.N)}, and there isn't one.{end}"; return $"{(s.N.K == Kind.Lit ? "" : src(s.N) + " ")}{(s.N.K == Kind.Lit ? "Needs" : "needs")} {(s.N.K == Kind.Lit ? Words.Name(s.N.Lit[s.I]) : s.N.K == Kind.Ref ? "the same text as group " + s.N.Name : Words.Wants(s.N))}, but {met}.{end}";
            case Did.Reverse:
                return s.W switch
                {
                    Why.Branch => $"Back to the junction at character {s.After + 1}, to try branch {s.Info + 1} of {s.N.Kids.Count}: {(s.N.Kids[s.Info].K == Kind.Empty ? "the empty one" : src(s.N.Kids[s.Info]))}",
                    Why.GiveBack => $"Back up. {src(s.N)} {(s.Info == 0 ? "makes do with nothing" : $"gives back a round and makes do with {s.Info}")}.",
                    Why.TakeMore => $"Back up. {src(s.N)} has to take {(s.Info == 0 ? "something after all" : "one more")}.",
                    Why.NotThere => $"What {src(s.N)} forbids isn't here, so the line is clear.", _ => "The condition doesn't hold, so take the other branch."
                };
            case Did.Cut: return $"{src(s.N)} is finished. {Words.Count(s.Info, "junction")} inside it {(s.Info == 1 ? "is" : "are")} forgotten: there is no going back in.";
            case Did.SideIn: return $"Look {(s.N.Behind ? "behind" : "ahead")}: does {src(s.N.Kids[0])} match here? This uses up none of the text.";
            case Did.SideOut: return $"{(s.N.K == Kind.IfExpr ? "The condition holds" : "The check passes")}. Back to character {s.After + 1} to carry on.";
            case Did.Forbidden: return $"{src(s.N)} forbids this, so the way is blocked.";
        }
        return "";
    }

    // ── the picture ──

    static bool Draw()
    {
        int W = sc.W, H = sc.H; zones.Clear(); sc.Wipe(Bg); if (help) { var hl = Guide.Split('\n'); for (int i = 0; i + helpTop < hl.Length && i < H; i++) sc.Text(1, i, hl[i + helpTop].TrimEnd('\r'), i + helpTop == 0 ? Amber : Text); sc.Show(); return true; }
        // the name plate, and the options
        sc.Fill(0, 0, W, Maroon); sc.Text(1, 0, "BACKTRACK", Brass, Maroon, true); int ox = 13;
        foreach (var (key, o, name) in Options) { bool on = (opt & o) != 0; string z = on && W > 95 ? $"{key} {name}" : key.ToString(); if (ox + z.Length > W - 14) break; int x0 = ox; ox = sc.Text(ox, 0, z, on ? Brass : 0xc79aa0, Maroon, on) + 2; var q = o; zones.Add((x0, 0, ox - 2, 0, (_, _) => { Remember(); opt ^= q; Changed(); })); }
        if (samples.Count > 1) { int show = Math.Min(samples.Count, Math.Max(3, Math.Min(24, W - ox - 12))), first = Math.Clamp(sample - show / 2, 0, samples.Count - show); string num = $"{sample + 1}/{samples.Count} "; int x = W - show - num.Length - 1; sc.Text(x, 0, num, Text, Maroon); for (int i = 0; i < show; i++) { var m = marks != null && first + i < marks.Count ? marks[first + i] : null; sc.Text(x + num.Length + i, 0, m == true ? "✓" : m == false ? "✗" : "·", m == true ? 0x9fe8b0 : 0xffb0a0, first + i == sample ? 0x96404c : Maroon, first + i == sample); } }

        Step s = run != null && run.Log.Count > 0 ? run.Log[cur] : default; bool live = run != null; int inner = W - 10;
        int y = 1; y = DrawPattern(y, inner, s, live); y = DrawText(y, inner, s, live);

        // the words under the track take what they need, the track gets the rest
        var said = Verdicts(W - 3); int foot = H - 1, journey = H >= 34 ? 5 : H >= 27 ? 4 : 3, now = 2; int room = foot - y, need = track == null ? 3 : track.H + 2;
        int words = Math.Clamp(said.Count, 1, Math.Max(3, room - journey - now - Math.Min(need, Math.Max(5, room / 3)))); int rail = room - words - now - journey, spare = Math.Min(6, (rail - need - 4) / 2); if (spare > 0) { journey += spare; rail -= spare; }
        DrawTrack(y, rail, s, live, out bool moving); y += rail;
        sc.Fill(0, y, W, Panel); sc.Fill(0, y + 1, W, Panel);
        if (live) { var w = Wrap(Say(s, cur), W - 4); sc.Text(2, y, w[0], s.D switch { Did.No or Did.Forbidden => 0xff9a8c, Did.Reverse => Amber, Did.Yes or Did.Arrive or Did.SideOut => 0x9fe8b0, _ => Text }, Panel, true); string st = Status(s); if (w.Count > 1) sc.Text(2, y + 1, w[1], Text, Panel, false, W - 4); else sc.Text(2, y + 1, st, Dim, Panel, false, W - 4); }
        else if (error != null) { sc.Text(2, y, "The train can't run until the pattern is whole.", Dim, Panel); }
        y += now; DrawJourney(y, journey, live); y += journey;
        for (int i = 0; i < words && i < said.Count; i++) { var (t, c, fix) = said[i]; if (i == words - 1 && said.Count > words) t = t.Length > W - 14 ? t[..(W - 14)] + "… (taller)" : t + " …"; sc.Text(1, y + i, t, c, -1, i == 0); if (fix >= 0) { int q = fix; zones.Add((0, y + i, W - 1, y + i, (_, _) => Apply(q))); } }
        string keys = focus < 2 ? "tab next   enter run it   ctrl-j line break   ctrl-z undo   ctrl-c " + CtrlC : (playing ? "space stop" : "space go") + "   ← → step   ↑ ↓ reversals   - + speed" + (verdict is { Fixes.Count: > 0 } ? (verdict.Fixes.Count == 1 ? "   1 try it" : "   1-" + verdict.Fixes.Count + " try one") : "") + (danger is { Defused: false, Mild: false } ? "   b blow it up" : "") + "   tab edit   ? help   q leave"; if (Term.Pads) keys = focus < 2 ? "Run it to watch the train." : "Tap a suggestion, a letter or the journey."; if (copied != null) keys = copied; sc.Fill(0, foot, W, Panel); sc.Text(1, foot, keys, Dim, Panel, false, W - 2);
        sc.Show(); return !moving;
    }
    static string Status(in Step s) { int d = s.Forks?.Depth ?? 0; return $"Step {cur + 1:n0} of {run.Steps:n0}. {(d == 0 ? "No junctions to go back to." : $"{Words.Count(d, "junction")} to go back to.")}" + (playing ? $" Speed {(speed == 0 ? "½" : (1 << (speed - 1)).ToString())}." : ""); }

    static List<(string, int, int)> Verdicts(int w)
    {
        var l = new List<(string, int, int)>(); void Add(string s, int c, string first = "", string rest = "", int fix = -1) { bool one = true; foreach (string q in Wrap(s, w - rest.Length)) { l.Add(((one ? first : rest) + q, c, fix)); one = false; } }
        if (error != null) { Add(error, 0xff9a8c); return l; } var v = verdict; if (v == null) { Add("This one takes a while…", Dim); } else
        {
            Add(v.Head + (starts.Count > 0 && from > 0 ? "   ([ for the one before)" : ""), v.Match ? 0x9fe8b0 : 0xff9a8c); if (v.Differs != null) Add(v.Differs, Amber, "! ", "  ");
            foreach (string z in v.Lines) Add(z, Text); for (int i = 0; i < v.Fixes.Count; i++) Add(v.Fixes[i].Say, 0xbfe3f5, $"{i + 1}  ", "   ", i);
        }
        if (danger != null) { var say = danger.Say(pattern); for (int i = 0; i < say.Count; i++) Add(say[i], danger.Defused || danger.Mild ? Dim : danger.Exponential ? i == 0 ? 0xff7a66 : 0xf0b0a4 : Amber, danger.Defused || danger.Mild ? "" : i == 0 ? "⚠ " : "  ", danger.Defused || danger.Mild ? "" : "  "); } else if (checking) Add("Looking for a text that blows it up…", Dim); return l;
    }

    /// Lays a string over a few rows and calls back for each cell.
    static int Rows(int y, string label, string s, int w, int max, Field f, bool focused, int centre, Func<int, (int f, int b, bool u)> ink, Action<int> click)
    {
        int rows = Math.Clamp((s.Length + w) / w, 1, max), total = (s.Length + w) / w; int want = Math.Max(0, Math.Min(focused ? f.At : centre, s.Length)) / w; if (want < f.Top) f.Top = want; if (want >= f.Top + rows) f.Top = want - rows + 1; f.Top = Math.Clamp(f.Top, 0, Math.Max(0, total - rows));
        sc.Text(1, y, label, focused ? Amber : Dim, -1, focused); if (total > rows) sc.Text(1, y + 1, $"{f.Top + 1}-{f.Top + rows}/{total}", Dim);
        for (int r = 0; r < rows; r++)
        {
            int at = (f.Top + r) * w; for (int i = 0; i < w; i++) { int k = at + i; var (fg, bg, u) = k < s.Length ? ink(k) : (Text, focused ? Panel : Bg, false); if (focused && k == f.At) (fg, bg) = (Bg, Amber); ref var c = ref sc.At(9 + i, y + r); c.C = k < s.Length ? s[k] == ' ' && bg != Bg && bg != Panel ? '␣' : Words.Glyph(s[k]) : ' '; c.F = fg; c.B = bg; c.Under = u; c.Bold = false; }
            int row = f.Top + r; zones.Add((9, y + r, 9 + w - 1, y + r, (dx, _) => { f.At = Math.Min(f.S.Length, row * w + dx); click(0); }));
        }
        return y + rows;
    }
    static int Colour(int group) => Groups[(group + Groups.Length - 1) % Groups.Length];
    static int DrawPattern(int y, int w, Step s, bool live)
    {
        int a = -1, b = -1; if (live && s.N != null && s.D is not (Did.Depart or Did.Arrive or Did.NoMore)) { a = s.N.From; b = s.N.To; if (s.N.K == Kind.Lit && s.D is Did.Yes or Did.No && s.N.At != null) { a = s.N.At[s.I]; b = s.I + 1 < s.N.At.Length ? s.N.At[s.I + 1] : s.N.To; } if (s.D == Did.Reverse && s.W == Why.Branch) { a = s.N.Kids[s.Info].From; b = Math.Max(a + 1, s.N.Kids[s.Info].To); } }
        int mark = s.D switch { Did.No or Did.Forbidden => Red, Did.Yes or Did.SideOut => Done, _ => 0x7a5a1c }; var hue = new int[pat.S.Length]; Array.Fill(hue, Text); if (live && error == null && pattern.Text == pat.S) foreach (var n in pattern.Prog.Nodes) if (n.K == Kind.Cap && n.Cap > 0) for (int i = n.From; i < n.To; i++) hue[i] = Colour(n.Cap);
        return Rows(y, "pattern", pat.S, w, sc.H >= 30 ? 3 : 2, pat, focus == 0, Math.Max(0, a), i => error != null && (i == errorAt - 1 || errorAt == 0 && i == 0) ? (0xffffff, Red, false) : i >= a && i < b ? (0xffffff, mark, false) : (hue[i], focus == 0 ? Panel : Bg, false), _ => focus = 0);
    }
    static int DrawText(int y, int w, Step s, bool live)
    {
        string t = txt.S; bool rtl = live && pattern.Real.RightToLeft; int lo = 0, hi = 0, on = -1, tint = 0; if (live && s.Start >= 0) { (lo, hi) = (Math.Min(s.Start, s.After), Math.Max(s.Start, s.After)); if (s.D is Did.No or Did.Yes) { on = s.N.Rtl ? s.Pos - 1 : s.Pos; tint = s.D == Did.No ? Red : Green; if (s.N.K is Kind.Assert) tint = s.D == Did.No ? Red : Done; } }
        var hue = new Dictionary<int, int>(); if (live && s.Caps != null) for (int g = 1; g < s.Caps.Length; g++) if (s.Caps[g] is { } c) for (int i = c.At; i < c.At + c.Len; i++) hue[i] = Colour(g);
        int far = verdict is { Match: false, Closest: >= 0 } v && live && v.Closest < run.Log.Count ? run.Log[v.Closest].After : -1; string label = samples.Count > 1 ? "line " + (sample + 1) : "text"; bool f = focus == 1;
        int end = Rows(y, label, t, w, sc.H >= 30 ? 3 : 2, txt, f, on >= 0 ? on : hi, i => { int fg = hue.TryGetValue(i, out int h) ? h : i >= lo && i < hi ? 0xffffff : 0xb4c6bb, bg = i == on ? tint : i >= lo && i < hi ? 0x234c39 : f ? Panel : Bg; if (i == on) fg = 0xffffff; return (fg, bg, i == far); }, _ => focus = 1);
        if (live && on == t.Length && !f) { int c = on - txt.Top * w; if (c >= 0 && sc.In(9 + c % w, y + c / w) && y + c / w < end) sc.At(9 + c % w, y + c / w).B = tint; } if (t == "" && !f) sc.Text(9, y, "(empty)", Dim); return end;
    }

    static List<int> liveSteps = new(); static int liveAt = -1; static Run liveRun;
    /// The steps of this try that still count: whatever has been backed out of is gone.
    static List<int> Route()
    {
        if (liveRun != run || cur < liveAt || cur - liveAt > 5000) { liveRun = run; liveSteps = new(); int st = TryStart(cur); liveAt = Math.Max(st, cur - 5000) - 1; }
        while (liveAt < cur) { liveAt++; var s = run.Log[liveAt]; if (s.D == Did.Depart || s.D == Did.NoMore) liveSteps.Clear(); if (s.D == Did.Reverse) { int d = (s.Forks?.Depth ?? 0) + 1; while (liveSteps.Count > 0 && (run.Log[liveSteps[^1]].Forks?.Depth ?? 0) >= d) liveSteps.RemoveAt(liveSteps.Count - 1); } liveSteps.Add(liveAt); }
        return liveSteps;
    }

    static readonly List<(double x, double y, double life)> steam = new(); static readonly Random dice = new();
    static void DrawTrack(int top, int rows, in Step s, bool live, out bool moving)
    {
        moving = false; if (track == null || rows < 1) return; int W = sc.W; var stop = live ? track.Stop(s) : track.Start; int k = path.Count == 0 ? 0 : Math.Min(path.Count - 1, (int)(along * path.Count)); var head = path.Count == 0 || along >= 1 ? stop : path[k];
        double tx = track.W <= W ? -(W - track.W) / 2 : Math.Clamp(head.x - W / 2.0, -1, track.W - W + 1), ty = track.H <= rows ? -(rows - track.H) / 2 : Math.Clamp(head.y - rows / 2.0, 0, track.H - rows);
        if (jump || focus < 2) { camX = tx; camY = ty; jump = false; } else { camX += (tx - camX) * .25; camY += (ty - camY) * .25; if (Math.Abs(tx - camX) > .5 || Math.Abs(ty - camY) > .5) moving = true; else { camX = tx; camY = ty; } } int cx = (int)Math.Round(camX), cy = (int)Math.Round(camY);
        var lit = new HashSet<(int, int)>(); var passed = new HashSet<Node>(); var tail = new List<(int x, int y)>(); Dictionary<(int, int), int> forks = new();
        if (live)
        {
            var route = Route(); var at = track.Start; int skip = Math.Max(0, route.Count - 400); if (skip > 0) at = track.Stop(run.Log[route[skip - 1]]);
            for (int i = skip; i < route.Count; i++) { var q = run.Log[route[i]]; bool last = i == route.Count - 1; if (q.D == Did.Reverse && !last) { at = track.Stop(q); lit.Add(at); continue; } if (last && (q.D == Did.Reverse || along < 1)) { if (q.D != Did.Reverse) foreach (var c in path.Take(k + 1)) { lit.Add(c); tail.Add(c); } break; } var to = track.Stop(q); foreach (var c in track.Path(at, to, false)) { lit.Add(c); tail.Add(c); } at = to; if (q.D == Did.Yes) passed.Add(q.N); }
            int n = 0; for (var f = s.Forks; f != null && n++ < 500; f = f.Next) { var j = track.Junction(f.N, f.Why, f.Info); forks[j] = forks.GetValueOrDefault(j) + 1; }
        }
        bool settled = along >= 1;
        for (int y = 0; y < rows; y++) for (int x = 0; x < W; x++)
        {
            int u = x + cx, v = y + cy; if (u < 0 || v < 0 || u >= track.W || v >= track.H || track.What[v, u] == Track.Ink.None) continue; ref var c = ref sc.At(x, top + y); c.C = track.Ch[v, u]; var own = track.Own[v, u];
            switch (track.What[v, u])
            {
                case Track.Ink.Rail: c.F = lit.Contains((u, v)) ? Lit : Rail; c.Bold = c.F == Lit; break; case Track.Ink.Frame: c.F = 0x7aa7b8; break; case Track.Ink.Label: c.F = Dim; break;
                case Track.Ink.Tag: c.F = own == null ? Dim : own.Cap > 0 && own.K == Kind.Cap ? Colour(own.Cap) : 0x9fc4d6; c.Bold = own != null; break;
                case Track.Ink.Pill:
                    c.F = PillF; c.B = passed.Contains(own) ? Done : PillB; if (own.K == Kind.Assert && c.B == PillB) c.B = 0x2d3550; if (!live || !settled || own != s.N) break;
                    if (s.D is Did.Yes or Did.No && (own.K != Kind.Lit || track.Nth[v, u] == s.I)) { c.B = s.D == Did.Yes ? Green : Red; c.F = 0xffffff; c.Bold = true; } else if (own.K == Kind.Lit && s.D is Did.Yes or Did.No && track.Nth[v, u] >= 0) c.B = (own.Rtl ? track.Nth[v, u] > s.I : track.Nth[v, u] < s.I) ? Done : PillB; break;
            }
        }
        void Mark((int x, int y) p, char ch, int f, int b = -1) { int x = p.x - cx, y = p.y - cy; if (x < 0 || y < 0 || y >= rows || x >= W) return; ref var c = ref sc.At(x, top + y); c.C = ch; c.F = f; if (b >= 0) c.B = b; c.Bold = true; }
        foreach (var (j, n) in forks) Mark(j, n == 1 ? '◆' : n < 10 ? (char)('0' + n) : '+', n == 1 ? Amber : Bg, n == 1 ? -1 : Amber);
        for (var f = s.Frames; live && f != null; f = f.Up) if (f.N.K == Kind.Loop && track.Labels.TryGetValue(f.N, out var lb)) { string r = Math.Min(999, f.A + f.N.Min).ToString(); if (lb.x + r.Length < track.At[f.N].X + track.At[f.N].W - 1) for (int i = 0; i < r.Length; i++) Mark((lb.x + 1 + i, lb.y), r[i], Amber); }
        if (live)
        {   // the train: an engine and two wagons, pushed backwards when it reverses
            bool back = s.D == Did.Reverse; List<(int x, int y)> cars; if (back) { cars = settled ? path.Count > 0 ? path.AsEnumerable().Reverse().Take(3).ToList() : [head] : path.Take(k + 1).Reverse().Take(3).ToList(); cars.Reverse(); } else { cars = tail.AsEnumerable().Reverse().Take(3).ToList(); if (cars.Count == 0 || cars[0] != head) { cars.Insert(0, head); if (cars.Count > 3) cars.RemoveAt(3); } }
            var loco = back ? cars[^1] : cars[0]; if (back && cars.Count > 1 && settled) loco = cars[^1]; bool west = s.N != null && s.N.Rtl;
            for (int i = cars.Count - 1; i >= 0; i--) { if (cars[i] == loco) continue; bool pill = Pill(cars[i]); if (!pill) Mark(cars[i], '▪', 0xe8b0a0, Engine1); }
            if (!(Pill(loco) && !settled && false)) Mark(loco, west ? '◀' : '▶', back ? Amber : Brass, Engine1);
            if (!settled && dice.Next(3) == 0) steam.Add((loco.x, loco.y - 1, 1)); 
        }
        bool Pill((int x, int y) p) => track.What[p.y, p.x] is Track.Ink.Pill && settled;
        for (int i = steam.Count - 1; i >= 0; i--) { var p = steam[i]; p = (p.x + .12, p.y - .1, p.life - .06); if (p.life <= 0 || !live) { steam.RemoveAt(i); continue; } steam[i] = p; int u = (int)Math.Round(p.x), v = (int)Math.Round(p.y); int x = u - cx, y = v - cy; if (x >= 0 && y >= 0 && x < W && y < rows && (u < 0 || v < 0 || u >= track.W || v >= track.H || track.What[v, u] == Track.Ink.None)) { ref var c = ref sc.At(x, top + y); c.C = p.life > .6 ? 'o' : p.life > .3 ? '°' : '·'; c.F = 0x9fb3aa; } } if (steam.Count > 0) moving = true;
        if (cx > 0) for (int y = 0; y < rows; y++) if (track.BaseY - cy == y) sc.Text(0, top + y, "‹", Amber); if (cx + W < track.W && track.BaseY - cy is >= 0 and var by && by < rows) sc.Text(W - 1, top + by, "›", Amber);
        if (cy > 0) sc.Text(W - 7, top, "↑ more", Amber); if (cy + rows < track.H) sc.Text(W - 7, top + rows - 1, "↓ more", Amber);
    }

    /// Position in the text against time, like the graph a railway timetable is planned on.
    static object journeyFor; static int jw, jh; static byte[,] dots; static bool[] backs;
    static void DrawJourney(int y, int rows, bool live)
    {
        int W = sc.W, w = W - 11, h = rows - 1; if (!live || h < 1) return; var log = run.Log; int n = log.Count;
        if (journeyFor != run || jw != w || jh != h)
        {
            journeyFor = run; jw = w; jh = h; dots = new byte[h, w]; backs = new bool[w]; int lo = int.MaxValue, hi = 0; foreach (var s in log) { lo = Math.Min(lo, Math.Min(s.Pos, s.After)); hi = Math.Max(hi, Math.Max(s.Pos, s.After)); } int span = Math.Max(1, hi - lo), ph = h * 4 - 1, pw = w * 2 - 1, px = -1, py = 0;
            for (int i = 0; i < n; i++) { int x = n < 2 ? 0 : (int)((long)i * pw / (n - 1)), q = ph - (log[i].After - lo) * ph / span; bool cut = log[i].D is Did.Depart or Did.NoMore; if (px < 0 || cut) { px = x; py = q; } int stepsX = Math.Max(1, x - px); for (int z = 0; z <= stepsX; z++) { int gx = Math.Min(x, px + z), a = py + (q - py) * z / stepsX, b = z == 0 ? py : py + (q - py) * (z - 1) / stepsX; for (int g = Math.Min(a, b); g <= Math.Max(a, b); g++) dots[g / 4, gx / 2] |= (byte)((gx & 1) == 0 ? new[] { 1, 2, 4, 64 }[g & 3] : new[] { 8, 16, 32, 128 }[g & 3]); } px = x; py = q; if (log[i].D == Did.Reverse) backs[x / 2] = true; }
        }
        sc.Text(1, y, "journey", Dim); sc.Text(10, y, $"up is further through the text, down is going back{(run.Reverses > 0 ? $" ({run.Reverses:n0}×)" : "")}", 0x5f7a6e, -1, false, w); int at = n < 2 ? 0 : (int)((long)cur * (w * 2 - 1) / (n - 1)) / 2;
        for (int r = 0; r < h; r++) for (int x = 0; x < w; x++) { ref var c = ref sc.At(10 + x, y + 1 + r); byte d = dots[r, x]; c.C = d == 0 ? ' ' : (char)(0x2800 + d); c.F = x > at ? 0x5d7c70 : backs[x] ? Amber : Lit; c.B = x == at ? 0x7d2c28 : Panel; }
        zones.Add((10, y + 1, 10 + w - 1, y + h, (dx, _) => { if (run == null) return; playing = false; focus = 2; Go((int)((long)dx * Math.Max(0, run.Log.Count - 1) / Math.Max(1, w - 1))); }));
    }
}
