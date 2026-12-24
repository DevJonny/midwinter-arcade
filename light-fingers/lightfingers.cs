#!/usr/bin/env dotnet
#:property Nullable=disable
#:property PublishAot=false
#:property InvariantGlobalization=true
#:property AssemblyName=lightfingers
#:property Optimize=true

// LIGHT FINGERS: one thief, one night, a different museum every time. Nothing moves until you do.
//
//   dotnet run lightfingers.cs                     play
//   dotnet run lightfingers.cs -- --help           everything else
//
// One file, no packages. Read in this order: Plan (a museum, which never changes), Night (what
// happens in it, one turn at a time), Architect (draws the plans), Accomplice (proves that a museum
// can be robbed by robbing it), Bot (thieves who only know what you would know), Paper (the morning
// after), Term and Screen (raw terminal), Game.
//
// The promise the whole game rests on is in Night.Forecast: guards decide where they will step at
// the END of a turn, so the dots on the floor are not a guess. They are what will happen.

using System.Diagnostics;
using System.Globalization;
using System.Numerics;
using System.Runtime.InteropServices;
using System.Text;

return await Game.Run(args);

// ───────────────────────────── things ─────────────────────────────

enum T : byte { Wall, Floor, Door, Exit }
enum Ob : byte { None, Pillar, Bones, Armour, Sarc, Music, Globe, Moths, Dolls, Clock, Whisper, Case, Mirror, Portrait }
enum Loot : byte { Idol, Stone, Canvas, Bird, Crown, Boots, Amulet, Flute, Hourglass }
enum Pick : byte { Coins, Smoke, Copy, Rota }
enum Trait : byte { Plain, Brisk, Dozy, Ears, Lamp, Whistler }
enum Mind : byte { Patrol, Look, Search, Chase, Fetch, Return, Tend, Out }
enum Do : byte { Wait, Move, Smash, Coin, Smoke, Drop, Undo }
enum Ev : byte { Took, Smashed, Spotted, Suspected, Missed, Coin, Smoke, Globe, Crash, Music, Shut, Moths, Gasp, Grabbed, PutBack, Fetched, Batteries, Faint, Sarc, Armour, Close, Undo, Touched, Manager, Clock, Copy, Nabbed, Dawn, Away, Slipped, Dolls }
enum End : byte { None, Away, Nabbed, Dawn }

record struct Act(Do What, int Arg = 0);
record struct Noise(int At, int R, bool Drowned, bool Mine);
record struct Told(int Time, Ev What, int Who = -1, int Thing = -1, int At = -1);

/// A set of tiles.
sealed class Bits
{
    public readonly ulong[] W = new ulong[12];
    public bool this[int i] => (W[i >> 6] >> i & 1) != 0;
    public void Add(int i) => W[i >> 6] |= 1UL << i;
    public void Cut(int i) => W[i >> 6] &= ~(1UL << i);
    public void Clear() => Array.Clear(W);
    public void Or(Bits o) { for (int i = 0; i < 12; i++) W[i] |= o.W[i]; }
    public bool Any { get { foreach (var w in W) if (w != 0) return true; return false; } }
    public IEnumerable<int> All() { for (int i = 0; i < 12; i++) for (ulong w = W[i]; w != 0; w &= w - 1) yield return i * 64 + BitOperations.TrailingZeroCount(w); }
}

/// The same dice on every machine, so a museum's name is enough to share it.
sealed class Dice(ulong s)
{
    ulong s = s;
    public static ulong Hash(string t) { ulong h = 14695981039346656037; foreach (char c in t) h = (h ^ c) * 1099511628211; return h; }
    public ulong Next() { ulong z = s += 0x9E3779B97F4A7C15; z = (z ^ z >> 30) * 0xBF58476D1CE4E5B9; z = (z ^ z >> 27) * 0x94D049BB133111EB; return z ^ z >> 31; }
    public int Of(int n) => (int)(Next() % (ulong)Math.Max(1, n));
    public int In(int a, int b) => a + Of(b - a + 1);
    public bool Chance(int percent) => Of(100) < percent;
    public X One<X>(IReadOnlyList<X> l) => l[Of(l.Count)];
    public void Shuffle<X>(IList<X> l) { for (int i = l.Count - 1; i > 0; i--) { int j = Of(i + 1); (l[i], l[j]) = (l[j], l[i]); } }
}

sealed class Room { public int X, Y, W, H; public string Theme, Name; public int Mid => (Y + H / 2) * Plan.Wide + X + W / 2; public int Area => W * H; public IEnumerable<int> Tiles() { for (int y = Y; y < Y + H; y++) for (int x = X; x < X + W; x++) yield return y * Plan.Wide + x; } }
sealed class Case { public int At; public Loot What; public int Value; public bool Wanted; }
sealed class Beat { public string Name; public Trait Trait; public int[] Way; public int[] Face; }

static class Lore
{
    public static readonly string[] Things = ["the Hollow Idol", "the Lantern Stone", "the Great Canvas", "the Nightingale", "the Paper Crown", "the Seven-League Boots", "the Amulet of Ankhet", "the Faun's Flute", "the Last Hourglass"];
    public static readonly string[] Short = ["Idol", "Stone", "Canvas", "Nightingale", "Crown", "Boots", "Amulet", "Flute", "Hourglass"];
    public static readonly string[] Curse =
    [
        "Heavy. Every step you take is heard 3 tiles away.",
        "It shines. Guards see you from twice as far, and shadows won't hide you.",
        "Too big for sarcophagi or armour. But stand still against a wall and you are a painting.",
        "It sings every 10 turns, heard 6 tiles away. It sings on the floor, too.",
        "Portraits bow to you. But it glitters: any torch on you at all and you're seen.",
        "Every step is two tiles, like it or not.",
        "Its owner gets up and follows you. Slowly. Always. Guards faint at the sight, once each.",
        "The marble faun wants it back. He only moves when you can't see him.",
        "Turn it over (U) and the last 6 turns never happened. It only works once.",
    ];
    public static readonly string[] Traits = ["", "brisk: never strolls", "dozy: sleeps on his feet", "sharp ears", "a big torch", "whistles: heard anywhere"];
}

// ───────────────────────────── Plan ─────────────────────────────

/// A museum: everything about it that doesn't change during the night.
sealed class Plan
{
    public const int Wide = 38, High = 20, Size = Wide * High;
    public static readonly int[] Step = [-Wide, 1, Wide, -1];
    public readonly T[] Tile = new T[Size];
    public readonly Ob[] Thing = new Ob[Size];
    public readonly int[] RoomAt = new int[Size];
    public List<Room> Rooms = new(); public List<Case> Cases = new(); public List<Beat> Guards = new(); public Beat Manager;
    public List<int> Exits = new(); public int Start; public List<(int at, Pick what)> Picks = new();
    public List<(int at, int face, Bits gaze)> Portraits = new(); public List<int> Sarcs = new();
    public int FaunAt = -1, CryptAt = -1, ClockAt = -1;
    public string Name, Seed; public int Grade, Par; public List<Act> Proof; public int Tries;
    readonly short[][] fields = new short[Size][];

    public static int Far2(int a, int b) { int x = a % Wide - b % Wide, y = a / Wide - b / Wide; return x * x + y * y; }
    public static bool Within(int a, int b, int r) => Far2(a, b) <= r * r + r;               // a little generous, so circles look round
    public static int Steps(int a, int b) => Math.Abs(a % Wide - b % Wide) + Math.Abs(a / Wide - b / Wide);

    /// Guards walk round exhibits. They are too tall for the bones, and too proud.
    public bool GuardWalks(int p) => Tile[p] is T.Floor or T.Door && Thing[p] is Ob.None or Ob.Whisper && Tile[p] != T.Wall && Tile[p] != T.Exit;

    /// Walking distance from everywhere to one tile, for guards. If they can't stand on it, to the tiles nearest it.
    public short[] Field(int to)
    {
        var f = fields[to]; if (f != null) return f; f = new short[Size]; Array.Fill(f, (short)9999); var q = new Queue<int>();
        if (GuardWalks(to)) { f[to] = 0; q.Enqueue(to); }
        else
        {
            var layer = new List<int> { to }; var been = new Bits(); been.Add(to);
            while (q.Count == 0 && layer.Count > 0)
            {
                var next = new List<int>(); foreach (int p in layer) foreach (int d in Step) { int n = p + d; if (n < 0 || n >= Size || been[n] || Tile[n] == T.Wall) continue; been.Add(n); if (GuardWalks(n)) { f[n] = 1; q.Enqueue(n); } else next.Add(n); }
                layer = next;
            }
        }
        while (q.Count > 0) { int p = q.Dequeue(); foreach (int d in Step) { int n = p + d; if (f[n] == 9999 && GuardWalks(n)) { f[n] = (short)(f[p] + 1); q.Enqueue(n); } } }
        return fields[to] = f;
    }
    public string Where(int p) { int r = RoomAt[p]; if (r < 0) return "a doorway"; string n = Rooms[r].Name; return n.StartsWith("The ") ? "the " + n[4..] : n.Contains("Hall") || n.Contains("Gallery") || n.Contains("Room") || n.Contains("Shop") || n.Contains("Court") ? "the " + n : n; }
    public Room RoomOf(int p) => RoomAt[p] >= 0 ? Rooms[RoomAt[p]] : null;
}

// ───────────────────────────── light ─────────────────────────────

/// Straight lines through the museum. Torches and your own eyes use the same ones, and both bounce off mirrors.
static class Ray
{
    const double Pace = .2;
    static readonly double[][] narrow = Fan(33, 1.5), broad = Fan(62, 2); static readonly double[] round = Circle(1.2);
    static double[][] Fan(double half, double by) { var r = new double[4][]; for (int d = 0; d < 4; d++) { var l = new List<double>(); for (double a = -half; a <= half + .01; a += by) { double t = (a + d * 90 - 90) * Math.PI / 180; l.Add(Math.Cos(t)); l.Add(Math.Sin(t)); } r[d] = l.ToArray(); } return r; }
    static double[] Circle(double by) { var l = new List<double>(); for (double a = .3; a < 360; a += by) { l.Add(Math.Cos(a * Math.PI / 180)); l.Add(Math.Sin(a * Math.PI / 180)); } return l.ToArray(); }

    /// near: noticed at once. far: he comes to look. Walls and exhibits that stop the light are not included, except doors and cases of things you could be in.
    public static void Torch(Night n, int from, int face, bool wide, int nearR, int farR, bool peek, Bits near, Bits far) => Cast(n, from, (wide ? broad : narrow)[face], nearR + .5, farR + .5, peek, near, far, false);
    public static void Eyes(Night n, int from, Bits seen) => Cast(n, from, round, 40, 40, false, seen, seen, true);

    static void Cast(Night n, int from, double[] fan, double nearR, double farR, bool peek, Bits near, Bits far, bool eyes)
    {
        var plan = n.P; near.Add(from);
        for (int i = 0; i < fan.Length; i += 2)
        {
            double dx = fan[i], dy = fan[i + 1], x = from % Plan.Wide + .5, y = from / Plan.Wide + .5; int last = from;
            for (double r = Pace; r <= farR; r += Pace)
            {
                x += dx * Pace; y += dy * Pace; int p = (int)y * Plan.Wide + (int)x; if (p == last) continue; if (p < 0 || p >= Plan.Size) break;
                if (plan.Thing[p] == Ob.Mirror)
                {
                    if (eyes) near.Add(p); int lx = last % Plan.Wide, px = p % Plan.Wide; if (lx != px) dx = -dx; if (last / Plan.Wide != p / Plan.Wide) dy = -dy; x = lx + .5 + (x - Math.Floor(x) - .5) * .6; y = last / Plan.Wide + .5 + (y - Math.Floor(y) - .5) * .6; continue;
                }
                if (n.Opaque(p, peek)) { if (eyes || plan.Tile[p] == T.Door) (r <= nearR ? near : far).Add(p); break; }
                (r <= nearR ? near : far).Add(p); last = p;
            }
        }
    }
}

// ───────────────────────────── Night ─────────────────────────────

sealed class Guard
{
    public int Id, At, Face, Way, Pause, Timer, Target = -1, Lost, Beat, Dark, Carry = -1, Sleep; public Mind Mind; public Trait Trait; public string Name; public Beat Round;
    public bool NoBatteries, Handle, Startled, Sees, Broad, Shaken; public int Near, Far;     // Near, Far, Broad: how his torch will reach next turn, settled in advance like everything else
    public int N1 = -1, N2 = -1, NFace, Reach = -1;            // what he will do next turn: up to two steps, then face this way, perhaps reach for somebody
    public int Stepped = -9;                                    // when he last put a foot down
    public int Next => N2 >= 0 ? N2 : N1 >= 0 ? N1 : At;
    public Guard Copy() => (Guard)MemberwiseClone();
    public bool Eyes => Mind != Mind.Out && Sleep == 0;
}

sealed class Night
{
    public readonly Plan P; public int Time, At; public bool Still, Armour, Exposed, Hidden, Rota; public int Coins = 3, Smoke = 1, Copies, Alarm, Grace, Knows;
    public List<int> Bag = new(); public List<(int at, int item)> Floor = new(); public List<(int at, int until)> Clouds = new();
    public byte[] Shelf; public bool[] Missed; public int[] Worked; public Bits Used = new(); public List<Guard> Guards = new(); public bool Manager;
    public int MusicAt = -1, MusicFrom, MusicTo, BellTo = -1, Mummy = -1, Faun = -1, BirdDue, GaspOk; public End Over; public int Facing = 1;
    public List<Told> Story = new(); public List<Noise> Noises = new(); public bool Ghost, Quiet; public List<string> Says = new();
    public List<Night> Past; public int Worst;                                        // for the hourglass

    public const int Dawn = 450, Opens = 22 * 60 + 30;
    public Night(Plan p)
    {
        P = p; At = p.Start; Shelf = new byte[p.Cases.Count]; Missed = new bool[p.Cases.Count]; Worked = new int[p.Cases.Count];
        foreach (var b in p.Guards) Hire(b); Forecast();
    }
    Guard Hire(Beat b) { var g = new Guard { Id = Guards.Count, At = b.Way[0], Face = b.Face[0], NFace = b.Face[0], Trait = b.Trait, Name = b.Name, Round = b, Pause = 2 + Guards.Count % 3 }; Guards.Add(g); return g; }
    Night(Night o) { P = o.P; }
    public Night Copy()
    {
        var n = new Night(this) { Time = Time, At = At, Still = Still, Armour = Armour, Exposed = Exposed, Hidden = Hidden, Rota = Rota, Coins = Coins, Smoke = Smoke, Copies = Copies, Alarm = Alarm, Grace = Grace, Knows = Knows, Bag = new(Bag), Floor = new(Floor), Clouds = new(Clouds), Shelf = (byte[])Shelf.Clone(), Missed = (bool[])Missed.Clone(), Worked = (int[])Worked.Clone(), Manager = Manager, MusicAt = MusicAt, MusicFrom = MusicFrom, MusicTo = MusicTo, BellTo = BellTo, Mummy = Mummy, Faun = Faun, BirdDue = BirdDue, GaspOk = GaspOk, Over = Over, Facing = Facing, Story = new(Story), Ghost = Ghost, Quiet = Quiet, Worst = Worst };
        n.Used.Or(Used); foreach (var g in Guards) n.Guards.Add(g.Copy()); return n;
    }

    // ── small questions ──
    public bool Has(Loot l) { foreach (int c in Bag) if (P.Cases[c].What == l) return true; return false; }
    public int Worth { get { int v = 0; foreach (int c in Bag) v += P.Cases[c].Value; return v; } }
    public bool GotIt { get { foreach (int c in Bag) if (P.Cases[c].Wanted) return true; return false; } }
    /// The clock strikes the hour, one stroke a turn, and nobody hears anything else while it does.
    public static int Strokes(int time) { int m = Opens + time, h = m / 60 % 24, k = (h + 11) % 12 + 1; return m % 60 < k ? k : 0; }
    public bool RingsAt(int time) => time < BellTo || Strokes(time) > 0;
    public bool Ringing => RingsAt(Time);
    public int ToBell { get { for (int i = 0; ; i++) if (RingsAt(Time + i)) return i; } }
    public static string Clock(int time) { int m = Opens + time; return $"{m / 60 % 24:00}:{m % 60:00}"; }
    public bool Smoky(int p, int time) { foreach (var c in Clouds) if (time < c.until && Plan.Far2(c.at, p) <= 5) return true; return false; }
    bool looking;                                                                     // true while forecasting next turn
    public bool Opaque(int p, bool peek)
    {
        if (P.Tile[p] == T.Wall || P.Tile[p] == T.Exit) return P.Tile[p] == T.Wall; if (P.Thing[p] is Ob.Pillar or Ob.Clock or Ob.Armour) return true;
        if (P.Tile[p] == T.Door) { foreach (var g in Guards) if ((peek ? g.Next : g.At) == p) return false; if (!looking || At != p) return true; return false; }
        return Clouds.Count > 0 && Smoky(p, peek ? Time + 1 : Time);
    }
    /// Can the thief stand here?
    public bool Open(int p) => P.Tile[p] != T.Wall && (P.Thing[p] is Ob.None or Ob.Whisper or Ob.Bones || P.Thing[p] == Ob.Globe && Used[p]) && p != StatueAt;
    public int StatueAt => Faun >= 0 ? Faun : P.FaunAt;
    public bool AgainstWall(int p) { foreach (int d in Plan.Step) if (P.Tile[p + d] == T.Wall) return true; return false; }
    /// Would standing still on this tile hide you, if nobody was watching you get there?
    public bool Shelter(int p) => Armour && p == At || !Has(Loot.Stone) && (P.Thing[p] == Ob.Bones || Has(Loot.Canvas) && AgainstWall(p) && P.Tile[p] == T.Floor);

    public void Say(string s) { if (!Quiet) Says.Add(s); }
    void Tell(Ev e, int who = -1, int thing = -1, int at = -1) => Story.Add(new(Time, e, who, thing, at < 0 ? At : at));

    // ── noise ──
    public void Make(int at, int r, bool mine = true)
    {
        if (Ghost && mine) return; bool drowned = Ringing; if (mine && P.Thing[At] == Ob.Whisper && at == At) r += 5; Noises.Add(new(at, r, drowned, mine)); if (drowned) return;
        foreach (var g in Guards)
        {
            if (g.Mind == Mind.Out || !Plan.Within(g.At, at, r + (g.Trait == Trait.Ears ? 3 : 0))) continue;
            if (g.Mind is Mind.Chase or Mind.Return or Mind.Fetch) continue; if (g.Mind is Mind.Tend && at == g.Target) continue; g.Sleep = 0;
            if (g.Mind != Mind.Look || g.Target != at) { g.Mind = Mind.Look; g.Target = at; g.Startled = true; }
        }
    }

    // ── a turn ──
    /// Where one step in a direction would leave the thief, or -1 if something is in the way.
    public int Land(int from, int d, bool boots) { int p = from + Plan.Step[d]; if (p < 0 || p >= Plan.Size || !Open(p)) return -1; if (!boots || P.Tile[p] == T.Exit) return p; int q = p + Plan.Step[d]; return q >= 0 && q < Plan.Size && Open(q) ? q : p; }

    /// What pressing a direction would mean. Shared by the rules, the help line and the bots, so they can't disagree.
    public string Bump(int d, out bool possible)
    {
        int p = At + Plan.Step[d]; possible = false; if (p < 0 || p >= Plan.Size) return null;
        foreach (var g in Guards) if (g.At == p && !Leaves(g)) { if (g.Mind == Mind.Out) { possible = true; return $"{(g.NoBatteries ? "step over" : "take the batteries from")} {g.Name}"; } bool back = !g.Eyes || g.Face != (d ^ 2); possible = back; return !back ? $"{g.Name} is looking right at you" : g.NoBatteries ? $"{g.Name}'s torch is already empty" : $"take the batteries from {g.Name}'s torch"; }
        if (p == StatueAt) return "a marble faun, arms out, as if somebody had just taken something from him";
        switch (P.Thing[p])
        {
            case Ob.Case:
                int c = P.Cases.FindIndex(k => k.At == p); if (Shelf[c] != 0) return "an empty case"; possible = true; int left = Need - Worked[c]; return $"pick the lock on {Lore.Things[(int)P.Cases[c].What]} ({left} turn{(left == 1 ? "" : "s")}, silent). S smashes it";
            case Ob.Armour: possible = !Has(Loot.Canvas); return possible ? "climb into the armour and hide" : "the Canvas won't fit in the armour";
            case Ob.Sarc: if (P.Sarcs.Count < 2) return "a sarcophagus, sealed"; int o = Twin(p); possible = !Has(Loot.Canvas) && o >= 0; return Has(Loot.Canvas) ? "the Canvas won't fit in the sarcophagus" : o < 0 ? "somebody is standing on the other lid" : $"through the sarcophagus to {P.Where(o)}";
            case Ob.Music: possible = !Used[p]; return possible ? "wind the music box (plays in 3 turns, heard 10 tiles away)" : "the music box has run down";
            case Ob.Globe: if (Used[p]) break; possible = true; return "push the globe, and stand well back";
            case Ob.Moths: possible = !Used[p]; return possible ? "open the moth cabinet (they love a torch)" : "the moth cabinet is empty";
            case Ob.Dolls: possible = true; return "look in the dolls' house: the dolls are walking their rounds";
            case Ob.Clock: possible = !Used[p]; return possible ? "push the hands on: the clock strikes now, for 6 turns" : "the great clock. It won't be hurried twice";
            case Ob.Pillar: return null;
            case Ob.Portrait: return "a portrait. Its eyes are on your pockets";
            case Ob.Mirror: return "a mirror: light goes round the corner in it, both ways";
        }
        possible = Open(p); return P.Tile[p] == T.Exit ? "out of the window and away" : null;
    }
    public const int Need = 4;
    static bool Leaves(Guard g) => g.N1 >= 0;
    int Twin(int p) { int o = P.Sarcs[0] == p ? P.Sarcs[1] : P.Sarcs[0]; foreach (int d in Plan.Step) { int n = o + d; if (!Open(n) || P.Tile[n] != T.Floor || n == Mummy) continue; bool free = true; foreach (var g in Guards) if (g.At == n || g.Next == n) free = false; if (free) return n; } return -1; }

    /// One turn. False if the act makes no sense, and then no time passes.
    public bool Go(Act a)
    {
        if (Over != End.None) return false; Noises.Clear(); Says.Clear();
        if (a.What == Do.Undo) return TurnBack();
        int was = At; Night before = Past != null ? Copy() : null; bool moved = false;
        switch (a.What)
        {
            case Do.Wait: break;
            case Do.Move:
                Bump(a.Arg, out bool ok); if (!ok) return false; int p = At + Plan.Step[a.Arg]; Facing = a.Arg; Time++;
                Guard on = null; foreach (var g in Guards) if (g.At == p && !Leaves(g)) on = g;
                if (on != null && !(on.Mind == Mind.Out && on.NoBatteries)) { on.NoBatteries = true; on.Near = on.Far = Math.Min(on.Near, 2); Say($"You lift the batteries out of {on.Name}'s torch. Light fingers."); Tell(Ev.Batteries, on.Id); if (on.Mind == Mind.Patrol) { on.Sleep = 0; on.Mind = Mind.Search; on.Timer = 4; on.Startled = true; } }
                else if (P.Thing[p] is Ob.None or Ob.Whisper or Ob.Bones || P.Thing[p] == Ob.Globe && Used[p]) { At = Land(At, a.Arg, Has(Loot.Boots)); foreach (var g in Guards) if (g.At == At && !Leaves(g) && g.Mind != Mind.Out) At = p; moved = true; if (Armour) { Armour = false; Say("You climb out. The armour clanks (heard 3 tiles away)."); Make(was, 3); } }
                else Use(p, a.Arg, ref moved);
                break;
            case Do.Smash: { int c = Beside(); if (c < 0) return false; Time++; Tell(Ev.Smashed, -1, c); Make(P.Cases[c].At, 9); Say(Ringing ? "You put your elbow through the glass. The clock covers it completely." : "You put your elbow through the glass. That was heard 9 tiles away."); Take(c); break; }
            case Do.Coin: if (Coins == 0 || !CanThrow(a.Arg)) return false; Time++; Coins--; Tell(Ev.Coin, at: a.Arg); Make(a.Arg, 6); Say(Ringing ? "The coin rings on the floor and nobody hears it over the clock." : "The coin rings and rolls and falls over."); break;
            case Do.Smoke: if (Smoke == 0) return false; Time++; Smoke--; Clouds.Add((At, Time + 6)); Tell(Ev.Smoke); Say("Smoke. Nobody can see through it, including you."); break;
            case Do.Drop: if (Bag.Count == 0) return false; Time++; { int c = Bag[a.Arg < Bag.Count ? a.Arg : ^1]; Lose(c); Floor.Add((At, c)); if (P.Cases[c].What == Loot.Idol) Make(At, 5); Say($"You put down {Lore.Things[(int)P.Cases[c].What]}."); } break;
        }
        if (a.What == Do.Wait) Time++;
        if (Past != null) { Past.Add(before); if (Past.Count > 6) Past.RemoveAt(0); }
        Still = !moved;
        if (moved && !Ghost)
        {
            if (P.Tile[At] == T.Exit) { Over = End.Away; Tell(Ev.Away); return true; }
            if (Has(Loot.Idol)) Make(At, 3);
            for (int i = Floor.Count - 1; i >= 0; i--) if (Floor[i].at == At) { int c = Floor[i].item; Floor.RemoveAt(i); Carry(c); Say($"You pick up {Lore.Things[(int)P.Cases[c].What]} again."); }
            foreach (var (at, what) in P.Picks) if (at == At && !Used[at]) { Used.Add(at); Tell(Ev.Copy, -1, (int)what); switch (what) { case Pick.Coins: Coins += 2; Say("Two more coins from the wishing well."); break; case Pick.Smoke: Smoke++; Say("Another smoke pellet, from the lost property box."); break; case Pick.Copy: Copies++; Say("A plaster copy. It will stand in for the next thing you take, and nobody will miss it."); break; case Pick.Rota: Rota = true; Say("The guards' rota. Now you know everybody's round."); break; } }
        }
        World(); Walk(was); if (Over != End.None) return true;
        Stalk(); Watch(); Forecast();
        if (Grace > 0) Grace--; if (Time >= Dawn && !Ghost) { Over = End.Dawn; Tell(Ev.Dawn); }
        return true;
    }
    int Beside() { foreach (int d in new[] { Facing, 0, 1, 2, 3 }) for (int c = 0; c < P.Cases.Count; c++) if (P.Cases[c].At == At + Plan.Step[d] && Shelf[c] == 0) return c; return -1; }
    public bool CanSmash => Beside() >= 0;
    public bool CanThrow(int p) => p >= 0 && p < Plan.Size && P.Tile[p] is T.Floor && Plan.Within(p, At, 8) && View[p];

    void Take(int c)
    {
        Shelf[c] = 1; if (Copies > 0) { Copies--; Shelf[c] = 2; Say("The plaster copy looks well there. Better, if anything."); }
        Worked[c] = 0; Tell(Ev.Took, -1, c); Carry(c); Say($"You have {Lore.Things[(int)P.Cases[c].What]}. {Lore.Curse[(int)P.Cases[c].What]}");
    }
    void Carry(int c)
    {
        Bag.Add(c); switch (P.Cases[c].What)
        {
            case Loot.Amulet: { int at = P.CryptAt, best = -1; if (P.RoomAt[P.Cases[c].At] >= 0) foreach (int p in P.Rooms[P.RoomAt[P.Cases[c].At]].Tiles()) if (P.GuardWalks(p)) { int f = P.Field(At)[p]; if (f < 9999 && f > best) { best = f; at = p; } } if (Mummy < 0) Mummy = at; break; }
            case Loot.Flute: if (Faun < 0) Faun = P.FaunAt; break;
            case Loot.Bird: if (BirdDue <= Time) BirdDue = Time + 10; break;
        }
        Worst = Math.Max(Worst, Bag.Count);
    }
    void Lose(int c) { Bag.Remove(c); if (P.Cases[c].What == Loot.Amulet) Mummy = -1; if (P.Cases[c].What == Loot.Flute) Faun = -1; if (P.Cases[c].What == Loot.Hourglass) Past?.Clear(); }
    void Restore(int c) { Shelf[c] = 0; Missed[c] = false; Worked[c] = 0; }

    void Use(int p, int d, ref bool moved)
    {
        switch (P.Thing[p])
        {
            case Ob.Case: { int c = P.Cases.FindIndex(k => k.At == p); if (++Worked[c] >= Need) Take(c); else Say(Worked[c] == 1 ? "You start on the lock." : "Click."); break; }
            case Ob.Armour: Armour = true; At = p; Tell(Ev.Armour); Say("You are a suit of armour. It smells of the last one."); break;
            case Ob.Sarc: { int to = Twin(p); At = to; moved = true; Tell(Ev.Sarc); Say($"Into the dark, along a passage that shouldn't be there, and up into {P.Where(to)}."); break; }
            case Ob.Music: Used.Add(p); MusicAt = p; MusicFrom = Time + 3; MusicTo = Time + 18; Tell(Ev.Music, at: p); Say("You wind it. Three turns, and then it plays."); break;
            case Ob.Moths:
                Used.Add(p); { var l = new List<Guard>(); foreach (var g in Guards) if (g.Mind != Mind.Out && Plan.Within(g.At, p, 14)) l.Add(g); l.Sort((a, b) => Plan.Far2(a.At, p).CompareTo(Plan.Far2(b.At, p))); if (l.Count == 0) Say("The moths go up like smoke and find no torch near enough to love."); foreach (var g in l.Take(2)) { g.Dark = Time + 15; g.Near = g.Far = Math.Min(g.Near, 1); Tell(Ev.Moths, g.Id); Say($"The moths go straight for {g.Name}'s torch."); } }
                break;
            case Ob.Dolls: Knows = Time + 16; Tell(Ev.Dolls); Say("Little dolls with little torches. You can see where everybody is for 15 turns."); break;
            case Ob.Clock: Used.Add(p); BellTo = Time + 6; Tell(Ev.Clock); Say("You push the hands on, and the great clock strikes. Six turns of cover."); break;
            case Ob.Globe:
                {
                    Used.Add(p); int q = p; Say("The globe leaves its stand.");
                    while (true) { int n = q + Plan.Step[d]; if (P.Tile[n] is not T.Floor || P.Thing[n] is not (Ob.None or Ob.Whisper or Ob.Bones) || n == StatueAt) break; q = n; foreach (var g in Guards) if (g.At == q && g.Mind != Mind.Out) { Down(g, 12); Tell(Ev.Globe, g.Id); Say($"The world goes over {g.Name}."); } }
                    Make(q, 8); Tell(Ev.Crash, at: q); Rolled = (p, q); break;
                }
        }
    }
    public (int from, int to) Rolled = (-1, -1);
    void Down(Guard g, int turns) { if (g.Carry >= 0) { Floor.Add((g.At, g.Carry)); g.Carry = -1; } g.Mind = Mind.Out; g.Timer = turns; g.N1 = g.N2 = g.Reach = -1; g.Sleep = 0; }

    bool TurnBack()
    {
        int h = Bag.FindIndex(c => P.Cases[c].What == Loot.Hourglass); if (h < 0 || Past == null || Past.Count == 0) return false; int item = Bag[h]; var o = Past[0]; int now = Time; Says.Clear();
        At = o.At; Still = o.Still; Armour = o.Armour; Exposed = o.Exposed; Hidden = o.Hidden; Rota = o.Rota; Coins = o.Coins; Smoke = o.Smoke; Copies = o.Copies; Alarm = o.Alarm; Grace = o.Grace; Knows = o.Knows; Bag = o.Bag; Floor = o.Floor; Clouds = o.Clouds; Shelf = o.Shelf; Missed = o.Missed; Worked = o.Worked; Used = o.Used; Guards = o.Guards; Manager = o.Manager; MusicAt = o.MusicAt; MusicFrom = o.MusicFrom; MusicTo = o.MusicTo; BellTo = o.BellTo; Mummy = o.Mummy; Faun = o.Faun; BirdDue = o.BirdDue; GaspOk = o.GaspOk; Time = o.Time; Story = o.Story;
        Bag.Remove(item); Shelf[item] = 1; Missed[item] = true; Past.Clear(); Tell(Ev.Undo, -1, item); Say($"The sand runs up. {now - Time} turns never happened, and the glass is empty in your hands. You leave it."); view = null; Forecast(); return true;
    }

    // ── the museum's half of the turn ──
    void World()
    {
        Clouds.RemoveAll(c => Time >= c.until);
        if (MusicAt >= 0) { if (Time >= MusicFrom && Time < MusicTo) Make(MusicAt, 10, false); if (Time >= MusicTo) MusicAt = -1; }
        if (Time == BirdDue && !Ghost)
        {
            int at = -1; foreach (int c in Bag) if (P.Cases[c].What == Loot.Bird) at = At; foreach (var f in Floor) if (P.Cases[f.item].What == Loot.Bird) at = f.at;
            if (at >= 0) { BirdDue = Time + 10; Make(at, 6); Say(Ringing ? "The Nightingale sings, and the clock drowns it." : "The Nightingale sings. Six tiles in every direction."); }
        }
        if (!Ghost && Bag.Count > 0 && !Has(Loot.Crown) && Time >= GaspOk && !(Still && Shelter(At))) foreach (var (at, face, gaze) in P.Portraits) if (gaze[At]) { GaspOk = Time + 12; Tell(Ev.Gasp); Say("A portrait sees what you're carrying, and gasps. Heard 8 tiles away."); Make(at, 8); break; }
    }

    /// Guards do exactly what they had decided to do at the end of last turn.
    void Walk(int was)
    {
        foreach (var g in Guards)
        {
            if (g.Mind == Mind.Out) continue; if (g.N1 < 0) { g.Face = g.NFace; if (g.Reach >= 0 && g.Reach == At && !Ghost && Grace == 0) { if (Seize(g)) return; } continue; }
            int from = g.At; bool got = !Ghost && Grace == 0 && (g.N1 == At || g.N2 == At || At == from && was == g.N1);
            if (got) { g.Face = g.NFace; if (Seize(g)) return; g.Stepped = Time; continue; }
            int to = g.Next; if (to == At && !Ghost) to = g.N2 == At && g.N1 != At ? g.N1 : from; g.At = to; g.Face = g.NFace; g.Stepped = Time;
        }
    }
    bool Seize(Guard g)
    {
        if (Bag.Count == 0) { Over = End.Nabbed; Tell(Ev.Nabbed, g.Id); return true; }
        int c = Bag[0]; foreach (int k in Bag) if (P.Cases[k].Value > P.Cases[c].Value) c = k;
        Lose(c); g.Carry = c; g.Mind = Mind.Return; g.Timer = 4; g.Target = P.Cases[c].At; g.Startled = true; Grace = 3; Armour = false; if (P.Thing[At] == Ob.Armour) foreach (int d in Plan.Step) if (Open(At + d) && g.At != At + d) { At += d; break; }
        Tell(Ev.Grabbed, g.Id, c); Say($"{g.Name} has you by the sleeve, and by {Lore.Things[(int)P.Cases[c].What]}. Only one of those matters to him. Run."); return false;
    }

    void Stalk()
    {
        if (Ghost) return;
        if (Mummy >= 0)
        {
            if (Time % 2 == 0) { int n = Toward(Mummy, At, 0); if (n >= 0) Mummy = n; }
            if (Plan.Steps(Mummy, At) == 0 || Plan.Steps(Mummy, At) == 1 && P.Thing[At] != Ob.None) Claim(Loot.Amulet, "A dry hand closes over yours, quite gently, and takes the Amulet back.");
        }
        if (Faun >= 0)
        {
            view = null; bool crept = false; if (!View[Faun]) { crept = true; int n = Toward(Faun, At, 0); if (n >= 0 && n != At) { Faun = n; view = null; } }
            if (crept && Plan.Steps(Faun, At) == 1) Claim(Loot.Flute, "Marble fingers. The Flute is gone from your hand, and the faun is back on his plinth, playing.");
        }
        foreach (var g in Guards) if (Mummy >= 0 && g.Eyes && !g.Shaken) { var a = Beam(g, false); if (a.near[Mummy] || g.At == Mummy) { g.Shaken = true; Down(g, 12); Tell(Ev.Faint, g.Id); Say($"{g.Name} sees what is following you, and faints."); } }
    }
    void Claim(Loot l, string words) { int c = Bag.Find(k => P.Cases[k].What == l); if (!Has(l)) return; Lose(c); Restore(c); Tell(Ev.Touched, -1, c); Say(words); }

    int Toward(int from, int to, int face)
    {
        var f = P.Field(to); int best = -1, b = f[from]; if (b == 9999) { foreach (int s in Plan.Step) if (f[from + s] < b) { b = f[from + s]; best = from + s; } return best; }
        for (int i = 0; i < 4; i++) { int d = (face + i) & 3, n = from + Plan.Step[d]; if (f[n] < b) { b = f[n]; best = n; } }
        return best;
    }

    // ── what guards see ──
    readonly Bits nearA = new(), farA = new();
    /// How far a guard's torch would show him this thief, carrying what the thief is carrying.
    public (int near, int far, bool wide) Reach(Guard g)
    {
        if (!g.Eyes) return (0, 0, false); if (g.Dark > Time + 1) return (1, 1, false); if (g.NoBatteries) return g.Mind == Mind.Chase ? (4, 4, true) : (2, 2, false);
        int near = 4, far = 7; if (g.Trait == Trait.Lamp) { near++; far += 2; } if (Alarm >= 2) far++; if (g.Mind == Mind.Chase) { near = far = 10; }
        if (!Ghost || Bag.Count > 0) { if (Has(Loot.Stone)) { near = near * 2; far = far * 2; } if (Has(Loot.Crown)) near = far; }
        return (near, far, g.Mind == Mind.Chase);
    }
    public (Bits near, Bits far) Beam(Guard g, bool next)
    {
        nearA.Clear(); farA.Clear(); if (g.Near == 0 || g.Mind == Mind.Out) return (nearA, farA);
        Ray.Torch(this, next ? g.Next : g.At, next ? g.NFace : g.Face, g.Broad, g.Near, g.Far, next, nearA, farA); return (nearA, farA);
    }

    void Watch()
    {
        bool still = Still && !Exposed; Hidden = still && Shelter(At) || Armour && !Exposed; bool exposed = false; view = null;
        foreach (var g in Guards)
        {
            bool saw = false; if (g.Mind == Mind.Out) { if (--g.Timer <= 0) { g.Mind = Mind.Search; g.Timer = 4; Say($"{g.Name} sits up and says a word that isn't on the audio guide."); } g.Sees = false; continue; }
            if (g.Eyes)
            {
                var (near, far) = Beam(g, false); int lvl = Ghost || Hidden ? 0 : near[At] ? 2 : far[At] ? 1 : 0; if (P.Thing[At] == Ob.Armour && !Hidden && Plan.Steps(g.At, At) <= 3) lvl = 2;
                if (Hidden && Plan.Steps(g.At, At) == 1 && (Story.Count == 0 || Story[^1].What != Ev.Close)) { Tell(Ev.Close, g.Id); Say($"{g.Name} stops next to you, looks straight at you, and walks on."); }
                if (lvl == 2 || g.Mind == Mind.Chase && lvl > 0)
                {
                    saw = true; exposed = true;
                    if (g.Mind != Mind.Chase && g.Mind != Mind.Return) { g.Mind = Mind.Chase; g.Startled = true; g.Beat = 0; Alarm = Math.Min(5, Alarm + 1); Tell(Ev.Spotted, g.Id); Say($"{g.Name} sees you! \"Oi!\""); Shout(g, 9); }
                    if (g.Mind == Mind.Chase) { g.Target = At; g.Lost = 0; }
                }
                else if (lvl == 1 && g.Mind is Mind.Patrol or Mind.Search or Mind.Look or Mind.Tend && lvl == 1) { if (g.Mind != Mind.Look) { Tell(Ev.Suspected, g.Id); Say($"{g.Name} thinks he saw something, and comes to look."); g.Startled = true; } g.Mind = Mind.Look; g.Target = At; }
                if (!saw)
                {
                    int f = Floor.FindIndex(i => near[i.at] || far[i.at]);
                    if (f >= 0 && g.Mind is not (Mind.Return or Mind.Fetch) && !Guards.Exists(o => o.Mind == Mind.Fetch && o.Target == Floor[f].at)) { g.Mind = Mind.Fetch; g.Target = Floor[f].at; }
                    for (int c = 0; c < Shelf.Length; c++) if (Shelf[c] == 1 && !Missed[c] && near[P.Cases[c].At] && g.Mind != Mind.Chase) { Missed[c] = true; Alarm = Math.Min(5, Alarm + 1); Tell(Ev.Missed, g.Id, c); Say(Heard(g) ? $"\"The {Lore.Short[(int)P.Cases[c].What]}! It's gone!\" That was {g.Name}." : "Somewhere, a whistle blows. Something has been missed."); if (g.Mind is Mind.Patrol or Mind.Look or Mind.Search) { g.Mind = Mind.Search; g.Timer = 8; g.Startled = true; } Shout(g, 8); }
                }
                else if (g.Mind == Mind.Chase) { int f = Floor.FindIndex(i => (near[i.at] || far[i.at]) && i.at != At); if (f >= 0 && !Guards.Exists(o => o.Mind == Mind.Fetch && o.Target == Floor[f].at)) { g.Mind = Mind.Fetch; g.Target = Floor[f].at; Say($"{g.Name} stops for {Lore.Things[(int)P.Cases[Floor[f].item].What]}. Priorities."); } }
            }
            if (g.Mind == Mind.Chase && !saw) { g.Lost++; if (g.Lost == 1 && !Hidden) g.Target = At; }
            if (g.Mind == Mind.Chase && !saw && g.Lost == 3) { Tell(Ev.Slipped, g.Id); }
            g.Sees = saw;
        }
        if (P.Thing[At] == Ob.Armour && Exposed && Guards.Exists(g => g.Mind == Mind.Chase)) exposed = true;
        Exposed = exposed;
        if (Alarm >= 3 && !Manager && P.Manager != null) { Manager = true; var g = Hire(P.Manager); g.Pause = 0; Tell(Ev.Manager, g.Id); Say($"Lights in the staff room. {g.Name} has been woken up, and has brought the big torch."); }
    }
    bool Heard(Guard g) => Plan.Within(g.At, At, 13);
    void Shout(Guard by, int r) { Noises.Add(new(by.At, r, Ringing, false)); if (Ringing) return; foreach (var g in Guards) if (g != by && g.Eyes | g.Sleep > 0 && g.Mind is Mind.Patrol or Mind.Search or Mind.Tend or Mind.Look && Plan.Within(g.At, by.At, r)) { g.Sleep = 0; g.Mind = Mind.Look; g.Target = by.At; g.Startled = true; } }

    // ── deciding ──
    void Forecast()
    {
        foreach (var g in Guards)
        {
            g.N1 = g.N2 = g.Reach = -1; g.NFace = g.Face; if (g.Mind == Mind.Out) continue; if (g.Startled) { g.Startled = false; if (g.Target >= 0 && g.Mind is Mind.Look or Mind.Chase) g.NFace = FaceTo(g.At, g.Target, g.Face); continue; }
            switch (g.Mind)
            {
                case Mind.Patrol:
                    if (g.Sleep > 0) { g.Sleep--; break; }
                    if (g.Pause > 0) { g.Pause--; if (g.Pause == 2) g.NFace = (g.Face + 1) & 3; else if (g.Pause == 0) g.NFace = (g.Face + 2) & 3; break; }
                    if (g.At == g.Round.Way[g.Way]) { g.Way = (g.Way + 1) % g.Round.Way.Length; g.Pause = 4; if (g.Trait == Trait.Dozy) g.Sleep = 9; g.NFace = g.Round.Face[(g.Way + g.Round.Way.Length - 1) % g.Round.Way.Length]; break; }
                    if (g.Trait != Trait.Brisk && (g.Beat = (g.Beat + 1) % 2) == 1) break; Stride(g, g.Round.Way[g.Way]); break;
                case Mind.Look:
                    if (P.Field(g.Target)[g.At] <= (P.GuardWalks(g.Target) ? 0 : 1)) { if (g.Target == MusicAt) { g.Mind = Mind.Tend; g.Timer = 4; Tell(Ev.Shut, g.Id); Say(Heard(g) ? $"{g.Name} is trying to work out how to stop the music box." : null); } else { g.Mind = Mind.Search; g.Timer = 6; } g.NFace = FaceTo(g.At, g.Target, g.Face); break; }
                    Stride(g, g.Target); break;
                case Mind.Search: if (--g.Timer <= 0) { g.Mind = Mind.Patrol; g.Pause = 0; Nearest(g); break; } if (g.Timer % 2 == 0) g.NFace = (g.Face + 1) & 3; break;
                case Mind.Tend: if (--g.Timer <= 0) { MusicAt = -1; g.Mind = Mind.Patrol; } break;
                case Mind.Chase:
                    {
                        int f = P.Field(g.Target)[g.At]; bool stands = P.GuardWalks(g.Target);
                        if (!stands && f <= 1) { if (Plan.Steps(g.At, g.Target) == 1 && g.Lost < 3) { g.Reach = g.Target; g.NFace = FaceTo(g.At, g.Target, g.Face); g.Lost += g.Sees ? 0 : 1; } else { g.Mind = Mind.Search; g.Timer = 8; } break; }
                        if (f == 0 && !g.Sees) { g.Mind = Mind.Search; g.Timer = 8; g.NFace = (g.Face + 1) & 3; break; }
                        int n = Toward(g.At, g.Target, g.Face); if (n >= 0 && P.Tile[n] == T.Door && !g.Handle && At != n) { g.Handle = true; break; }
                        Stride(g, g.Target); g.Handle = false; if (++g.Beat % 3 == 0 && g.N1 >= 0 && g.N1 != g.Target) { int m = Toward(g.N1, g.Target, g.NFace); if (m >= 0 && P.Tile[m] != T.Door) { g.N2 = m; g.NFace = FaceTo(g.N1, m, g.NFace); } }
                        break;
                    }
                case Mind.Fetch:
                    {
                        int f = Floor.FindIndex(i => i.at == g.Target); if (f < 0) { g.Mind = Mind.Search; g.Timer = 6; break; }
                        if (P.Field(g.Target)[g.At] <= (P.GuardWalks(g.Target) ? 0 : 1)) { g.Carry = Floor[f].item; Floor.RemoveAt(f); Tell(Ev.Fetched, g.Id, g.Carry); g.Mind = Mind.Return; g.Timer = 2; g.Target = P.Cases[g.Carry].At; } else Stride(g, g.Target); break;
                    }
                case Mind.Return:
                    if (g.Timer > 0) { g.Timer--; break; }
                    if (P.Field(g.Target)[g.At] <= 1) { Restore(g.Carry); Tell(Ev.PutBack, g.Id, g.Carry); g.Carry = -1; g.Mind = Mind.Patrol; Nearest(g); } else Stride(g, g.Target); break;
            }
        }
        foreach (var g in Guards) (g.Near, g.Far, g.Broad) = Reach(g); Says.RemoveAll(s => s == null);
    }
    void Stride(Guard g, int to) { int n = Toward(g.At, to, g.Face); if (n < 0) return; g.N1 = n; g.NFace = FaceTo(g.At, n, g.Face); }
    void Nearest(Guard g) { int best = 9999; for (int i = 0; i < g.Round.Way.Length; i++) { int f = P.Field(g.Round.Way[i])[g.At]; if (f < best) { best = f; g.Way = i; } } }
    public static int FaceTo(int a, int b, int or) { int x = b % Plan.Wide - a % Plan.Wide, y = b / Plan.Wide - a / Plan.Wide; if (x == 0 && y == 0) return or; return Math.Abs(x) >= Math.Abs(y) ? x > 0 ? 1 : 3 : y > 0 ? 2 : 0; }

    /// Every tile that will be watched when the thief's next move is finished. near is trouble, far is a guard coming to look.
    public void Danger(Bits near, Bits far) { near.Clear(); far.Clear(); foreach (var g in Guards) { var (n, f) = Beam(g, true); near.Or(n); far.Or(f); } }

    // ── what the thief knows ──
    Bits view;
    public Bits View { get { if (view != null) return view; var v = new Bits(); looking = true; Ray.Eyes(this, At, v); looking = false; foreach (int d in Plan.Step) if (At + d is >= 0 and < Plan.Size) v.Add(At + d); return view = v; } }
    public int Hearing => Ringing ? 0 : P.Thing[At] == Ob.Whisper ? 99 : Still ? 13 : 8;
    /// 2: in sight. 1: heard through the walls. 0: anybody's guess.
    public int Know(Guard g)
    {
        if (View[g.At] || Knows > Time) return 2; if (Ringing) return 0; if (g.Trait == Trait.Whistler && g.Eyes) return 1;
        return Time - g.Stepped < 2 && Plan.Within(g.At, At, Hearing) ? 1 : 0;
    }
    public void Refresh() => view = null;
}

// ───────────────────────────── Architect ─────────────────────────────

static class Architect
{
    static readonly string[] first = ["velvet", "brass", "midnight", "crooked", "marble", "ivory", "silent", "gilded", "dusty", "borrowed", "copper", "hollow", "painted", "scarlet", "amber", "polite", "seventh", "forgotten", "walnut", "opal", "paper", "winter", "tin", "lesser"];
    static readonly string[] second = ["heron", "teacup", "monocle", "beetle", "lantern", "umbrella", "sparrow", "keyhole", "magpie", "spoon", "comet", "duchess", "otter", "bishop", "candle", "thimble", "walrus", "ferret", "trumpet", "glove", "orchid", "cufflink", "badger", "pigeon"];
    static readonly string[] people = ["Pemberton", "Ashdown", "Quill", "Fothergill", "Marchmont", "Tansley", "Wexcombe", "Oddy", "Blackwood", "Harcastle", "Lovelace", "Penhallow", "Strood", "Vane", "Thistlewood", "Umber", "Gossage", "Larkspur", "Molyneux", "Crabtree"];
    static readonly string[] kinds = ["Museum", "Museum", "Collection", "Institute", "Rooms", "Bequest", "Galleries"];
    static readonly string[] subjects = ["Unquiet Things", "Natural Curiosity", "Everything Else", "the Lately Discovered", "Lost Property", "Wonder and Instruction", "the Improbable", "Things in Cases", "Antiquities and Regret", "Doubtful Origin", "Man and Moth", "What Was Dug Up"];
    static readonly string[] men = ["Pennyworth", "Barrow", "Gimlet", "Tuck", "Dunmore", "Crisp", "Mossop", "Halfpenny", "Kettle", "Rudge", "Yardley", "Stubbs", "Finch", "Noakes", "Ormerod", "Vickers", "Wragg", "Jessop", "Clegg", "Ivens", "Lamb", "Quaife"];
    static readonly string[] filler = ["Gallery of Lost Gloves", "Hall of Teaspoons", "Extinct Weather", "Keys Without Locks", "Ceramics", "Coins and Medals", "Umbrellas of the World", "Minor Poets", "Unfinished Maps", "Fossil Ferns", "Bells and Whistles", "Famous Last Hats", "Bottled Fog", "Local History", "Early Buttons", "Doors", "Letters Never Sent", "Small Bronzes", "Glass Eyes", "The Long Gallery"];
    static readonly Dictionary<string, string[]> titles = new()
    {
        ["time"] = ["Hall of Time"], ["shop"] = ["Gift Shop"], ["staff"] = ["Staff Room"], ["bones"] = ["Hall of Bones", "The Great Lizard"], ["armour"] = ["The Armoury"], ["egypt"] = ["Upper Egypt"], ["crypt"] = ["Lower Egypt", "The Crypt"], ["portraits"] = ["Portrait Gallery"], ["mirrors"] = ["Hall of Mirrors"], ["music"] = ["Music Room"], ["maps"] = ["Map Room"], ["insects"] = ["Moths and Butterflies"], ["nursery"] = ["The Nursery"], ["dome"] = ["Whispering Gallery"], ["sculpture"] = ["Sculpture Court"], ["treasury"] = ["The Treasury"], ["gems"] = ["Gems and Minerals"], ["costume"] = ["Costume and Shoes"], ["regalia"] = ["Regalia"],
    };
    static readonly string[] home = ["treasury", "gems", "portraits", "music", "regalia", "costume", "egypt", "sculpture", "time"];
    static readonly int[] worth = [90, 110, 80, 60, 40, 70, 100, 85, 50];              // thousands
    public static readonly string[] Grades = ["a small one", "a grand one", "a royal one"];

    public static string Word(Dice d) => $"{d.One(first)}-{d.One(second)}";

    /// Draws plans until the accomplice can rob one of them. The same name and grade always end at the same museum.
    public static Plan Build(string seed, int grade)
    {
        seed = Clean(seed); var hash = Dice.Hash($"{seed}/{grade}");
        for (int i = 0; ; i++) { var p = Draw(new Dice(hash + (ulong)i * 7919), grade); if (p == null) continue; p.Seed = seed; p.Grade = grade; p.Tries = i + 1; if (Accomplice.Rob(p)) return p; }
    }
    public static string Clean(string s) { var b = new StringBuilder(); foreach (char c in s.Trim().ToLowerInvariant()) b.Append(char.IsLetterOrDigit(c) ? c : '-'); var t = b.ToString().Trim('-'); return t.Length == 0 ? "museum" : t; }

    static Plan Draw(Dice d, int grade)
    {
        var p = new Plan(); Array.Fill(p.RoomAt, -1); const int W = Plan.Wide, H = Plan.High;
        string who = d.One(people); p.Name = d.Of(3) switch { 0 => $"The {who} {d.One(kinds)}", 1 => $"The {who} Museum of {d.One(subjects)}", _ => $"The Museum of {d.One(subjects)}" };

        // rooms share walls, as they do in a building that grew
        void Split(int x, int y, int w, int h)
        {
            bool canV = w >= 11, canH = h >= 9, small = w <= 12 && h <= 8 && w * h <= 66;
            if (!canV && !canH || small && d.Chance(w * h > 48 ? 45 : 80)) { var r = new Room { X = x, Y = y, W = w, H = h }; foreach (int t in r.Tiles()) { p.Tile[t] = T.Floor; p.RoomAt[t] = p.Rooms.Count; } p.Rooms.Add(r); return; }
            bool v = canV && (!canH || w > h * 2 || w > h && d.Chance(65) || w > 14);
            if (v) { int c = d.In(5, w - 6); if (w > 20) c = Math.Clamp(c, w / 4, w * 3 / 4); Split(x, y, c, h); Split(x + c + 1, y, w - c - 1, h); } else { int c = d.In(4, h - 5); Split(x, y, w, c); Split(x, y + c + 1, w, h - c - 1); }
        }
        Split(1, 1, W - 2, H - 2); int R = p.Rooms.Count; if (R < 12 || R > 19) return null;

        // ways through: enough to reach everywhere, then more, so that nobody is ever trapped by a single guard
        var shared = new Dictionary<(int, int), List<int>>();
        for (int y = 1; y < H - 1; y++) for (int x = 1; x < W - 1; x++) { int t = y * W + x; if (p.Tile[t] != T.Wall) continue; foreach (int s in new[] { 1, W }) { int a = p.RoomAt[t - s], b = p.RoomAt[t + s]; if (a >= 0 && b >= 0 && a != b) { var k = (Math.Min(a, b), Math.Max(a, b)); if (!shared.TryGetValue(k, out var l)) shared[k] = l = new(); l.Add(t); } } }
        var pairs = shared.Keys.Order().ToList(); d.Shuffle(pairs); var group = Enumerable.Range(0, R).ToArray(); int Root(int i) => group[i] == i ? i : group[i] = Root(group[i]); var links = new List<int>[R]; for (int i = 0; i < R; i++) links[i] = new(); var ways = new List<int>();
        void Join((int a, int b) k) { var l = shared[k]; int t = l[l.Count > 3 ? d.In(1, l.Count - 2) : d.Of(l.Count)]; p.Tile[t] = d.Chance(35) ? T.Door : T.Floor; ways.Add(t); links[k.a].Add(k.b); links[k.b].Add(k.a); }
        foreach (var k in pairs) if (Root(k.Item1) != Root(k.Item2)) { group[Root(k.Item1)] = Root(k.Item2); Join(k); }
        if (Enumerable.Range(0, R).Any(i => Root(i) != Root(0))) return null;
        foreach (var k in pairs) if (!links[k.Item1].Contains(k.Item2) && (links[k.Item1].Count < 2 || links[k.Item2].Count < 2 || d.Chance(28))) Join(k);

        // windows
        var outer = new List<int>(); for (int x = 2; x < W - 2; x++) { if (p.Tile[W + x] == T.Floor) outer.Add(x); if (p.Tile[(H - 2) * W + x] == T.Floor) outer.Add((H - 1) * W + x); }
        for (int y = 2; y < H - 2; y++) { if (p.Tile[y * W + 1] == T.Floor) outer.Add(y * W); if (p.Tile[y * W + W - 2] == T.Floor) outer.Add(y * W + W - 1); }
        outer.Sort(); int Inside(int e) => e < W ? e + W : e >= Plan.Size - W ? e - W : e % W == 0 ? e + 1 : e - 1; bool Clear(int t) => ways.TrueForAll(w => Plan.Steps(w, t) > 1);
        outer.RemoveAll(e => !Clear(Inside(e)) || p.RoomAt[Inside(e)] < 0); if (outer.Count < 6) return null; int front = d.One(outer); p.Exits.Add(front); p.Start = Inside(front);
        for (int i = 0; i < 80 && p.Exits.Count < 3; i++) { int e = d.One(outer); if (p.Exits.TrueForAll(o => Plan.Steps(o, e) >= 17 && p.RoomAt[Inside(o)] != p.RoomAt[Inside(e)])) p.Exits.Add(e); }
        foreach (int e in p.Exits) p.Tile[e] = T.Exit; if (p.Exits.Count < 2) return null;

        // what is where
        var far = Hops(links, p.RoomAt[p.Start]); int entry = p.RoomAt[p.Start]; var loot = Enumerable.Range(0, 9).ToList(); d.Shuffle(loot); int pieces = grade == 0 ? 3 : 4; loot = loot.Take(pieces).ToList();
        int want = loot.FindIndex(l => (Loot)l is not (Loot.Crown or Loot.Hourglass)); (loot[0], loot[want]) = (loot[want], loot[0]);
        var free = Enumerable.Range(0, R).Where(i => i != entry).ToList(); d.Shuffle(free); void Name(int i, string t) { p.Rooms[i].Theme = t; p.Rooms[i].Name = titles.TryGetValue(t, out var names) ? d.One(names) : t; free.Remove(i); }
        int Best(Func<int, int> score) => free.OrderByDescending(score).First(); int prize = Best(i => far[i] * 10 + d.Of(8)); if (far[prize] < 3) return null; Name(prize, home[loot[0]]);
        for (int i = 1; i < pieces; i++) { if (p.Rooms.Exists(r => r.Theme == home[loot[i]])) continue; int at = Best(k => Math.Min(4, far[k]) * 3 + d.Of(12)); Name(at, home[loot[i]]); }
        var acts = new List<string> { "bones", "armour", "portraits", "mirrors", "music", "maps", "insects", "nursery", "dome" }; d.Shuffle(acts); acts.Insert(0, "shop"); acts.Insert(1, "time"); if (d.Chance(75) || p.Rooms.Exists(r => r.Theme == "egypt")) { acts.Insert(2, "egypt"); acts.Insert(3, "crypt"); } acts.Insert(5, "staff");
        int plain = d.In(0, 2); foreach (var a in acts) { if (free.Count <= plain) break; if (p.Rooms.Exists(r => r.Theme == a)) continue; int at = a is "bones" or "maps" ? Best(k => p.Rooms[k].W * 3 + p.Rooms[k].Area) : a is "shop" or "staff" ? Best(k => -p.Rooms[k].Area + d.Of(10)) : free[0]; if (a == "bones" && p.Rooms[at].W < 7) continue; Name(at, a); }
        var fill = filler.ToList(); d.Shuffle(fill); foreach (int i in free.ToList()) { Name(i, fill[0]); fill.RemoveAt(0); } p.Rooms[entry].Theme = "entry"; p.Rooms[entry].Name = fill[0];

        // furniture, never where it would block the way
        bool Fits(int t, bool blocks = true)
        {
            if (p.Tile[t] != T.Floor || p.Thing[t] != Ob.None || p.RoomAt[t] < 0 || !Clear(t) || t == p.Start || p.Picks.Exists(k => k.at == t) || p.Exits.Exists(e => Inside(e) == t)) return false; if (!blocks) return true;
            p.Thing[t] = Ob.Pillar; bool ok = Joined(p); p.Thing[t] = Ob.None; return ok;
        }
        int Put(Room r, Ob o, Func<int, int> like) { foreach (int t in r.Tiles().Select(t => (t, s: like(t) * 100 + d.Of(100))).OrderByDescending(q => q.s).Select(q => q.t)) if (Fits(t, o != Ob.Whisper)) { p.Thing[t] = o; return t; } return -1; }
        int Walls(int t) { int n = 0; foreach (int s in Plan.Step) if (p.Tile[t + s] == T.Wall) n++; return n; }
        int Middle(Room r, int t) => -(Math.Abs((t % W - r.X) * 2 - r.W + 1) + Math.Abs((t / W - r.Y) * 2 - r.H + 1));
        for (int i = 0; i < pieces; i++) { var r = p.Rooms.Find(q => q.Theme == home[loot[i]]); int at = Put(r, Ob.Case, t => Middle(r, t)); if (at < 0) return null; p.Cases.Add(new Case { At = at, What = (Loot)loot[i], Value = (worth[loot[i]] + d.In(-3, 5) * 2) * 1000 * (i == 0 ? 3 : 1) * (grade + 2) / 2, Wanted = i == 0 }); }
        List<int> WallsOf(Room r) { var l = new List<int>(); for (int x = r.X + 1; x < r.X + r.W - 1; x++) { l.Add((r.Y - 1) * W + x); l.Add((r.Y + r.H) * W + x); } for (int y = r.Y + 1; y < r.Y + r.H - 1; y++) { l.Add(y * W + r.X - 1); l.Add(y * W + r.X + r.W); } l.RemoveAll(t => p.Tile[t] != T.Wall || p.Thing[t] != Ob.None); return l; }
        foreach (var r in p.Rooms)
        {
            switch (r.Theme)
            {
                case "time": p.ClockAt = Put(r, Ob.Clock, Walls); if (p.ClockAt < 0) return null; break;
                case "egypt": case "crypt": { int s = Put(r, Ob.Sarc, t => -Walls(t)); if (s >= 0) p.Sarcs.Add(s); if (r.Theme == "egypt") p.CryptAt = s; break; }
                case "bones": { int y = r.Y + r.H / 2, laid = 0; for (int x = r.X + 1; x < r.X + r.W - 1; x++) { int t = y * W + x; if (Fits(t)) { p.Thing[t] = Ob.Bones; laid++; } if (r.H >= 6 && x > r.X + 1 && x < r.X + r.W - 2 && Fits(t - W)) { p.Thing[t - W] = Ob.Bones; laid++; } } if (laid < 3) return null; break; }
                case "armour": Put(r, Ob.Armour, Walls); Put(r, Ob.Armour, Walls); if (r.Area > 40) Put(r, Ob.Armour, Walls); break;
                case "music": Put(r, Ob.Music, t => Middle(r, t)); break;
                case "maps": Put(r, Ob.Globe, t => Middle(r, t) / 3); break;
                case "insects": Put(r, Ob.Moths, Walls); break;
                case "nursery": Put(r, Ob.Dolls, Walls); break;
                case "dome": Put(r, Ob.Whisper, t => Middle(r, t)); break;
                case "sculpture": p.FaunAt = Put(r, Ob.None, t => Middle(r, t)); if (p.FaunAt < 0) return null; p.Thing[p.FaunAt] = Ob.Pillar; if (!Joined(p)) return null; p.Thing[p.FaunAt] = Ob.None; break;
                case "mirrors": { var l = WallsOf(r); d.Shuffle(l); foreach (int t in l.Take(Math.Max(4, l.Count / 3))) p.Thing[t] = Ob.Mirror; break; }
                case "shop": { int t = Put(r, Ob.None, Walls); if (t >= 0) p.Picks.Add((t, Pick.Copy)); t = Put(r, Ob.None, Walls); if (t >= 0) p.Picks.Add((t, Pick.Coins)); break; }
                case "staff": { int t = Put(r, Ob.None, Walls); if (t >= 0) p.Picks.Add((t, Pick.Rota)); t = Put(r, Ob.None, Walls); if (t >= 0) p.Picks.Add((t, Pick.Smoke)); break; }
            }
            if (r.Theme is "portraits" || r != p.Rooms[entry] && r.Theme.Length > 0 && !titles.ContainsKey(r.Theme) && d.Chance(35)) { var l = WallsOf(r); d.Shuffle(l); foreach (int t in l.Take(r.Theme == "portraits" ? 2 : 1)) { int f = t < r.Y * W ? 2 : t >= (r.Y + r.H) * W ? 0 : t % W < r.X ? 1 : 3; p.Thing[t] = Ob.Portrait; p.Portraits.Add((t + Plan.Step[f], f, null)); } }
            int posts = r.Area < 24 ? d.Of(2) : r.Area < 40 ? d.In(1, 3) : d.In(2, 4); if (r.Theme == "bones") posts = 1; for (int i = 0; i < posts; i++) Put(r, Ob.Pillar, t => -Walls(t) * 2 + (p.Thing[t + 1] == Ob.None ? 1 : 0));
        }
        p.Sarcs.RemoveAll(s => s < 0); if (p.Sarcs.Count == 1) { p.Thing[p.Sarcs[0]] = Ob.Pillar; p.Sarcs.Clear(); } if (p.CryptAt < 0) p.CryptAt = p.Rooms[prize].Mid; if (!Joined(p)) return null;

        // rounds: loops of neighbouring rooms, so that between them the guards pass everything worth having
        int guards = new[] { 3, 4, 6 }[grade]; var staff = men.Where(m => m[0] != 'M').ToList(); d.Shuffle(staff); staff = staff.DistinctBy(m => m[0]).ToList(); var traits = new List<Trait> { Trait.Plain, Trait.Brisk, Trait.Dozy, Trait.Ears, Trait.Lamp, Trait.Whistler }; d.Shuffle(traits); var must = p.Cases.Select(c => p.RoomAt[c.At]).Distinct().ToList(); var walked = new int[R];
        for (int g = 0; g < guards; g++)
        {
            int start = g < must.Count ? must[g] : Enumerable.Range(0, R).Where(i => i != entry).OrderBy(i => walked[i] * 10 + d.Of(10)).First(); var loop = new List<int> { start }; int len = d.In(3, 5);
            while (loop.Count < len) { var opts = links[loop[^1]].Where(i => !loop.Contains(i) && (i != entry || loop.Count > 2)).OrderBy(i => walked[i] * 10 + d.Of(12)).ToList(); if (opts.Count == 0) break; loop.Add(opts[0]); }
            foreach (int i in loop) walked[i]++; var way = new List<int>(); var face = new List<int>();
            for (int i = 0; i < loop.Count; i++) { var r = p.Rooms[loop[i]]; var spots = r.Tiles().Where(t => p.GuardWalks(t) && Clear(t)).ToList(); if (spots.Count == 0) continue; int t = spots.OrderByDescending(q => Middle(r, q) + d.Of(4)).First(); way.Add(t); face.Add(d.Of(4)); }
            if (way.Count < 2) return null; int off = Enumerable.Range(0, way.Count).OrderByDescending(i => p.Field(p.Start)[way[i]]).First(); way = way.Skip(off).Concat(way.Take(off)).ToList(); if (p.Field(p.Start)[way[0]] < 12) return null;
            p.Guards.Add(new Beat { Name = staff[g], Trait = g < traits.Count ? traits[g] : Trait.Plain, Way = way.ToArray(), Face = face.ToArray() });
        }
        { int den = p.Rooms.FindIndex(r => r.Theme == "staff"); if (den < 0) den = Enumerable.Range(0, R).First(i => i != entry && far[i] >= 2); var way = new List<int> { Spot(p, p.Rooms[den]) }; foreach (int e in p.Exits) way.Add(Spot(p, p.Rooms[p.RoomAt[Inside(e)]])); if (way.Contains(-1)) return null; p.Manager = new Beat { Name = "the night manager", Trait = Trait.Lamp, Way = way.ToArray(), Face = way.Select(_ => d.Of(4)).ToArray() }; }
        var n = new Night(p) { Quiet = true }; for (int i = 0; i < p.Portraits.Count; i++) { var (at, f, _) = p.Portraits[i]; var gaze = new Bits(); Ray.Torch(n, at, f, false, 5, 5, false, gaze, gaze); p.Portraits[i] = (at, f, gaze); }
        return p;
    }
    static int Spot(Plan p, Room r) { foreach (int t in r.Tiles().OrderBy(t => Plan.Far2(t, r.Mid))) if (p.GuardWalks(t)) return t; return -1; }
    static int[] Hops(List<int>[] links, int from) { var f = new int[links.Length]; Array.Fill(f, 99); f[from] = 0; var q = new Queue<int>(); q.Enqueue(from); while (q.Count > 0) { int a = q.Dequeue(); foreach (int b in links[a]) if (f[b] == 99) { f[b] = f[a] + 1; q.Enqueue(b); } } return f; }
    static bool Joined(Plan p)
    {
        int from = -1, count = 0; for (int i = 0; i < Plan.Size; i++) if (p.GuardWalks(i) && i != p.FaunAt) { count++; from = i; }
        var been = new Bits(); been.Add(from); var q = new Stack<int>(); q.Push(from); while (q.Count > 0) { int a = q.Pop(); count--; foreach (int s in Plan.Step) { int b = a + s; if (!been[b] && p.GuardWalks(b) && b != p.FaunAt) { been.Add(b); q.Push(b); } } } return count == 0;
    }
}

// ───────────────────────────── Accomplice ─────────────────────────────

/// Robs a museum before you do. It knows every guard's round, so it can plan a whole night without being
/// noticed once: only then is the museum good enough to be offered. It uses no exhibits and no tricks.
static class Accomplice
{
    /// The guards' night as it would go if nobody were there: what is watched, where they stand, and who would hear a heavy step.
    sealed class Reel { public Bits[] Watched, Stood, Earshot; public bool[] Loud; public int From; }
    static Reel Film(Night n, int until)
    {
        n = n.Copy(); n.Ghost = true; n.Quiet = true; int len = until - n.Time; var r = new Reel { From = n.Time, Watched = new Bits[len + 1], Stood = new Bits[len + 1], Earshot = new Bits[len + 1], Loud = new bool[len + 1] }; bool heavy = n.Has(Loot.Idol); var near = new Bits();
        for (int i = 0; i <= len; i++)
        {
            var w = r.Watched[i] = new(); var s = r.Stood[i] = new(); foreach (var g in n.Guards) s.Add(g.At); if (i > 0) { foreach (var g in n.Guards) { var (a, b) = n.Beam(g, false); w.Or(a); w.Or(b); } }
            r.Loud[i] = n.Ringing; if (heavy) { var e = r.Earshot[i] = new(); foreach (var g in n.Guards) if (g.Mind != Mind.Out) { int k = g.Trait == Trait.Ears ? 6 : 3, x = g.At % Plan.Wide, y = g.At / Plan.Wide; for (int v = Math.Max(0, y - k); v <= Math.Min(Plan.High - 1, y + k); v++) for (int u = Math.Max(0, x - k); u <= Math.Min(Plan.Wide - 1, x + k); u++) if (Plan.Within(g.At, v * Plan.Wide + u, k)) e.Add(v * Plan.Wide + u); } }
            if (i < len) n.Go(new(Do.Wait));
        }
        return r;
    }
    /// The quickest unseen way from here to any goal tile, staying there unseen for a while. Every tile the thief could be on, turn by turn.
    static List<Act> Route(Night n, Reel r, Bits goal, int stay, int skip)
    {
        int len = r.Watched.Length - 1; var at = new List<Bits>(); var b0 = new Bits(); b0.Add(n.At); at.Add(b0); bool boots = n.Has(Loot.Boots), heavy = n.Has(Loot.Idol), gaze = n.Bag.Count > 0 && !n.Has(Loot.Crown); var bad = new Bits(); if (gaze) foreach (var q in n.P.Portraits) bad.Or(q.gaze);
        bool Safe(int p, int t, bool moved) => (!r.Watched[t][p] || n.P.Tile[p] == T.Exit) && !r.Stood[t][p] && !(t > 0 && r.Stood[t - 1][p]) && !bad[p] && !(heavy && moved && !r.Loud[t] && r.Earshot[t - 1][p]);
        for (int t = 0; t + stay < len; t++)
        {
            var b = at[t]; foreach (int p in b.All())
            {
                if (!goal[p] || t < skip) continue; bool ok = true; for (int s = 1; s <= stay && ok; s++) ok = Safe(p, t + s, false); if (!ok) continue;
                var acts = new List<Act>(); for (int i = 0; i < stay; i++) acts.Add(new(Do.Wait)); int q = p;
                for (int k = t; k > 0; k--) { if (at[k - 1][q] && Safe(q, k, false)) { acts.Add(new(Do.Wait)); continue; } int from = -1, dir = 0; for (int d = 0; d < 4 && from < 0; d++) for (int h = 1; h <= 2 && from < 0; h++) { int o = q - Plan.Step[d] * h; if (o >= 0 && o < Plan.Size && at[k - 1][o] && n.Land(o, d, boots) == q) { from = o; dir = d; } } acts.Add(new(Do.Move, dir)); q = from; }
                acts.Reverse(); return acts;
            }
            var next = new Bits(); foreach (int p in b.All()) { if (Safe(p, t + 1, false)) next.Add(p); for (int d = 0; d < 4; d++) { int q = n.Land(p, d, boots); if (q >= 0 && q != p && Safe(q, t + 1, true) && (n.P.Tile[q] != T.Exit || goal[q])) next.Add(q); } }
            if (!next.Any) return null; at.Add(next);
        }
        return null;
    }
    public static bool Rob(Plan p)
    {
        var start = new Night(p) { Quiet = true }; var film = Film(start, 330); var prize = p.Cases.FindIndex(c => c.Wanted); var beside = new Bits(); foreach (int s in Plan.Step) { int t = p.Cases[prize].At + s; if (start.Open(t)) beside.Add(t); } var outs = new Bits(); foreach (int e in p.Exits) outs.Add(e); int skip = 0;
        for (int go = 0; go < 6; go++)
        {
            var a = Route(start, film, beside, Night.Need, skip); if (a == null) return false; skip = a.Count - Night.Need + 12;
            var n = start.Copy(); foreach (var x in a.Take(a.Count - Night.Need)) if (!n.Go(x)) return false; int d = -1; for (int i = 0; i < 4; i++) if (n.At + Plan.Step[i] == p.Cases[prize].At) d = i;
            var all = a.Take(a.Count - Night.Need).ToList(); for (int i = 0; i < Night.Need; i++) { n.Go(new(Do.Move, d)); all.Add(new(Do.Move, d)); } if (!n.GotIt || n.Alarm > 0 || n.Over != End.None) continue;
            var b = Route(n, Film(n, Night.Dawn - 1), outs, 0, 0); if (b == null) continue; bool fine = true; foreach (var x in b) { if (!n.Go(x)) { fine = false; break; } all.Add(x); if (n.Over != End.None) break; }
            if (fine && n.Over == End.Away && n.GotIt && !n.Story.Exists(s => s.What is Ev.Spotted or Ev.Suspected or Ev.Grabbed)) { p.Proof = all; p.Par = n.Time; return true; }
        }
        return false;
    }
}

// ───────────────────────────── Bot ─────────────────────────────

/// A thief who knows only what you would: the floor plan, the guards in sight, the footsteps in earshot and the dots on the floor.
sealed class Bot(int skill, Dice d)
{
    // skill 0: walks straight at things. 1: reads the dots, uses little else. 2: careful, with tricks. 3: careful and greedy.
    readonly Bits near = new(), far = new(); int bored; readonly int[] fear = new int[Plan.Size]; readonly int[] seen = new int[12]; readonly int[] mem = new int[12];
    public Act Next(Night n)
    {
        var p = n.P; n.Danger(near, far); bool careless = skill == 0 ? d.Chance(55) : skill == 1 && d.Chance(12); bool Bad(int t) => !careless && (near[t] || far[t]);
        for (int g = 0; g < n.Guards.Count; g++) if (n.Know(n.Guards[g]) > 0) { mem[g] = n.Guards[g].At; seen[g] = n.Time; }
        var chaser = n.Guards.Where(g => g.Mind == Mind.Chase && n.Know(g) > 0).OrderBy(g => Plan.Steps(g.At, n.At)).FirstOrDefault(); int gap = chaser == null ? 99 : Plan.Steps(chaser.Next, n.At);
        // what to go for
        var left = Enumerable.Range(0, p.Cases.Count).Where(c => n.Shelf[c] == 0).ToList(); int prize = p.Cases.FindIndex(c => c.Wanted); int target; bool out_ = n.GotIt && skill < 3 || left.Count == 0 || n.Time > 330 || n.GotIt && n.Alarm >= 3 || n.Shelf[prize] != 0 && !n.GotIt && n.Guards.TrueForAll(g => g.Carry != prize);
        if (skill == 3 && !out_ && n.Bag.Count >= 2 && n.Alarm >= 2) out_ = n.GotIt; if (chaser != null && n.Bag.Count > 0 && n.GotIt) out_ = true;
        if (out_) target = p.Exits.OrderBy(e => Dist(p, n.At, e)).First(); else { int c = skill == 3 && left.Contains(prize) && left.Count > 1 && !n.GotIt && n.Bag.Count == 0 ? left.OrderBy(k => Dist(p, n.At, p.Cases[k].At)).First() : left.Contains(prize) ? prize : left.OrderBy(k => Dist(p, n.At, p.Cases[k].At)).First(); target = p.Cases[c].At; }
        // hiding already? stay while it is dangerous
        if (n.Hidden && n.Guards.Exists(g => n.Know(g) > 0 && Plan.Steps(g.At, n.At) < 7 && g.Eyes) && bored++ < 25) return new(Do.Wait); if (!n.Hidden) bored = 0;
        // a chase: smoke when he is close, otherwise run
        if (chaser != null && skill >= 1) { if (gap <= 2 && n.Smoke > 0 && !n.Smoky(n.At, n.Time)) return new(Do.Smoke); if (skill >= 2 && gap <= 1 && n.Bag.Count > 1) return new(Do.Drop, n.Bag.IndexOf(n.Bag.OrderBy(c => p.Cases[c].Value).First())); for (int i = 0; i < 4; i++) { int q = n.At + Plan.Step[i]; if (p.Thing[q] is Ob.Sarc or Ob.Globe && !n.Used[q] && gap > 1) { n.Bump(i, out bool ok); if (ok && (p.Thing[q] == Ob.Sarc || chaser.Face == (i ^ 2))) return new(Do.Move, i); } } }
        if (chaser == null || gap > 6) for (int i = 0; i < 4; i++) if (n.At + Plan.Step[i] == target && p.Thing[target] == Ob.Case && !Bad(n.At)) return n.Ringing && Night.Strokes(n.Time + 1) > 0 ? new(Do.Smash) : new(Do.Move, i);
        // fear of each tile, from the guards it knows about
        Array.Clear(fear); for (int g = 0; g < n.Guards.Count; g++) { if (n.Time - seen[g] > 6 || seen[g] == 0) continue; var w = n.Guards[g]; int at = n.Know(w) > 0 ? w.Next : mem[g]; for (int t = 0; t < Plan.Size; t++) { int f2 = Plan.Far2(at, t); if (f2 < 50) { int ahead = (t % Plan.Wide - at % Plan.Wide) * (w.NFace == 1 ? 1 : w.NFace == 3 ? -1 : 0) + (t / Plan.Wide - at / Plan.Wide) * (w.NFace == 2 ? 1 : w.NFace == 0 ? -1 : 0); fear[t] += (ahead > 0 ? 14 : 5) * 50 / (f2 + 12); } } }
        if (n.Bag.Count > 0 && !n.Has(Loot.Crown)) foreach (var q in p.Portraits) foreach (int t in q.gaze.All()) fear[t] += 25; if (n.Mummy >= 0) for (int t = 0; t < Plan.Size; t++) if (Plan.Steps(t, n.Mummy) < 4) fear[t] += 60;
        var cost = Flood(n, target, skill == 0 ? 0 : chaser != null ? 1 : 2); int best = -1, bs = int.MaxValue; bool boots = n.Has(Loot.Boots);
        for (int i = 0; i < 4; i++) { int t = n.Land(n.At, i, boots); if (t < 0) continue; if (n.Guards.Exists(g => g.At == n.At + Plan.Step[i] || g.Next == t || g.N1 == t || g.At == t) || t == n.Mummy) continue; int s = cost[t] + fear[t]; if (near[t] && !careless) s += 4000; else if (far[t] && !careless) s += chaser != null ? 150 : 1200; if (p.Tile[t] == T.Exit) { if (!out_) continue; s = -1; } if (s < bs) { bs = s; best = i; } }
        int stay = cost[n.At] + fear[n.At] + 1 + (near[n.At] && !careless && !n.Hidden ? 4000 : far[n.At] && !careless ? 1200 : 0); if (n.Guards.Exists(g => g.Reach == n.At || g.N1 == n.At || g.N2 == n.At)) stay += 9000; if (chaser != null) stay += 60; else if (skill == 0) stay += 50; stay += ++idle > 30 && !(near[n.At] || far[n.At]) ? 40 : 0;
        if (skill >= 2 && chaser == null && idle > 12 && n.Coins > 0) { var g = n.Guards.Where(w => n.Know(w) == 2 && w.Mind == Mind.Patrol && Plan.Steps(w.At, n.At) < 8).FirstOrDefault(); if (g != null) { int best2 = -1, b2 = 0; foreach (int t in n.View.All()) if (n.CanThrow(t) && Plan.Within(t, g.At, 6) && cost[t] < 9000 && cost[t] > b2 && Plan.Steps(t, n.At) >= 5) { b2 = cost[t]; best2 = t; } if (best2 >= 0) { idle = 0; return new(Do.Coin, best2); } } }
        if (best < 0 || stay <= bs) return new(Do.Wait); if (n.At != last) idle = 0; last = n.At; return new(Do.Move, best);
    }
    int idle, last;
    static int Dist(Plan p, int a, int b) => p.Field(b)[a];
    int[] Flood(Night n, int to, int care)
    {
        var c = new int[Plan.Size]; Array.Fill(c, 9999); c[to] = 0; var q = new PriorityQueue<int, int>(); q.Enqueue(to, 0);
        while (q.TryDequeue(out int p, out int w)) { if (w > c[p]) continue; foreach (int s in Plan.Step) { int t = p + s; if (t < 0 || t >= Plan.Size || !n.Open(t) || n.P.Tile[t] == T.Exit) continue; int k = w + 2 + care * fear[t] / 3; if (k < c[t]) { c[t] = k; q.Enqueue(t, k); } } }
        return c;
    }
    public static Night Play(Plan p, int skill, ulong seed, List<Act> log = null)
    {
        var n = new Night(p) { Quiet = true }; var b = new Bot(skill, new Dice(seed)); int stuck = 0; while (n.Over == End.None && stuck < 20) { var a = b.Next(n); if (n.Go(a)) { stuck = 0; log?.Add(a); } else { stuck++; if (stuck > 1 && n.Go(new(Do.Wait))) log?.Add(new(Do.Wait)); } } return n;
    }
}

// ───────────────────────────── Paper ─────────────────────────────

/// What the morning papers make of it. Every line comes from something that really happened.
static class Paper
{
    public sealed class Page { public string Name, Head, Sub, Rank; public List<string> Body = new(); public List<(string, string)> Box = new(); }
    static string Money(int v) => "£" + v.ToString("N0", CultureInfo.InvariantCulture);
    static string List(List<string> l) => l.Count == 0 ? "nothing" : l.Count == 1 ? l[0] : string.Join(", ", l.Take(l.Count - 1)) + " and " + l[^1];
    static string Cap(string s) => char.ToUpperInvariant(s[0]) + s[1..];

    public static Page Write(Night n)
    {
        var p = n.P; var d = new Dice(Dice.Hash(p.Seed) + (ulong)n.Time * 31 + (ulong)n.Story.Count); var g = new Page { Name = d.One(["The Morning Lantern", "The Daily Magpie", "The Evening Crow (Late Edition)", "The Weekday Trumpet", "The Little Paper"]) };
        int N(Ev e) => n.Story.Count(s => s.What == e); string Who(int id) => id < 0 ? "somebody" : n.Guards[id].Name; string Thing(int c) => Lore.Things[(int)p.Cases[c].What]; string When(int t) => Night.Clock(t);
        var bag = n.Bag.Select(Thing).ToList(); bool away = n.Over == End.Away; int seen = N(Ev.Spotted); var prize = p.Cases.Find(c => c.Wanted); string prizeName = Lore.Short[(int)prize.What];
        if (away && bag.Count == 0) { g.Head = "BURGLAR TAKES NOTHING, LEAVES"; g.Sub = $"{p.Name} \"a little hurt\""; g.Rank = "A walk in the dark"; }
        else if (away && bag.Count == p.Cases.Count) { g.Head = "THEY TOOK THE LOT"; g.Sub = $"Empty cases at {p.Name}. Visitors still welcome, says director"; g.Rank = seen == 0 ? "Light Fingers" : "Clean sweep"; }
        else if (away && n.GotIt) { g.Head = seen == 0 && N(Ev.Suspected) == 0 ? d.One([$"{prizeName} GONE. NOBODY SAW A THING".ToUpperInvariant(), $"WHO TOOK THE {prizeName}?".ToUpperInvariant()]) : d.One([$"{prizeName} STOLEN IN NIGHT OF CHAOS".ToUpperInvariant(), $"THIEF ESCAPES WITH {prizeName}".ToUpperInvariant()]); g.Sub = $"{p.Name} loses its best piece"; g.Rank = seen == 0 ? (N(Ev.Suspected) == 0 ? "A ghost" : "A rumour") : seen < 3 ? "A professional" : "A menace"; }
        else if (away) { g.Head = "THIEF TAKES THE WRONG THING"; g.Sub = $"The {prizeName} \"didn't even get looked at\", says curator"; g.Rank = "An amateur with taste"; }
        else if (n.Over == End.Dawn) { g.Head = "BURGLAR STILL THERE AT OPENING TIME"; g.Sub = "Day staff sell suspect a ticket, then call police"; g.Rank = "A late riser"; }
        else { g.Head = d.One(["CAUGHT!", "NABBED!", "GOT 'IM!"]); g.Sub = $"{Who(n.Story[^1].Who)} makes arrest at {p.Name}"; g.Rank = "Helping with enquiries"; }

        string open_ = away ? bag.Count > 0 ? $"A thief left {p.Name} at {When(n.Time)} {(n.Time < 90 ? "last night" : "this morning")} with {List(bag)}, valued at {Money(n.Worth)}. The thief used a window. Police describe the window as \"open\"." : $"Somebody broke into {p.Name} last night, looked round, and went home at {When(n.Time)}. Nothing was taken. Staff have asked whether it was something they did."
            : n.Over == End.Dawn ? $"Staff opening {p.Name} at six this morning found a visitor already inside{(bag.Count > 0 ? $", holding {List(bag)}" : "")}. The visitor said they had lost track of time. They were standing in {p.Where(n.At)}."
            : $"A thief was caught in {p.Where(n.Story[^1].At)} of {p.Name} at {When(n.Time)}. {Who(n.Story[^1].Who)}, who made the arrest, had \"just reached out, and there was a sleeve\".";
        g.Body.Add(open_);
        // the best stories of the night, best first, no more than fit
        var tales = new List<(int s, string t)>(); void Add(int s, string t) => tales.Add((s, t)); Told First(Ev e) => n.Story.Find(s => s.What == e);
        if (N(Ev.Faint) > 0) { var e = First(Ev.Faint); Add(95, $"{Who(e.Who)} was found asleep on the floor. \"There was a gentleman in bandages,\" {Who(e.Who)} told this paper. \"He was with the burglar. He looked tired.\"" + (N(Ev.Faint) > 1 ? $" {Cap(Number(N(Ev.Faint)))} guards fainted in all." : "")); }
        if (N(Ev.Globe) > 0) { var e = First(Ev.Globe); Add(93, $"At {When(e.Time)} {Who(e.Who)} was struck by the world. The globe, which weighs more than it looks, had left its stand and was travelling at some speed."); }
        if (N(Ev.Touched) > 0) { var e = First(Ev.Touched); Add(88, p.Cases[e.Thing].What == Loot.Flute ? "The marble faun in the Sculpture Court, which was found holding its flute as usual, has moved a little to the left. Nobody can explain this." : "The Amulet of Ankhet was briefly missing and then was not. Its owner's bandages have been re-tied, in a different knot."); }
        if (N(Ev.Undo) > 0) Add(90, "Several witnesses report that part of the night happened twice. The Last Hourglass has been found on the floor, quite empty.");
        if (N(Ev.Grabbed) > 0) { var e = First(Ev.Grabbed); Add(84, $"{Who(e.Who)} had hold of the thief at {When(e.Time)} but let go to save {Thing(e.Thing)}. \"I'd do the same again,\" said {Who(e.Who)}. \"It's on my list. Burglars aren't on my list.\""); }
        if (N(Ev.Batteries) > 0) { var l = n.Story.Where(s => s.What == Ev.Batteries).Select(s => Who(s.Who)).Distinct().ToList(); Add(86, $"{List(l)} finished the night in the dark after the batteries were lifted from {(l.Count == 1 ? "a working torch" : "their torches")} without {(l.Count == 1 ? "its owner" : "anybody")} noticing. The museum will not be replacing them until April."); }
        if (N(Ev.Close) > 0) { var e = First(Ev.Close); Add(80, p.Thing[e.At] == Ob.Armour ? $"{Who(e.Who)} recalls stopping beside a suit of armour. \"I thought, that one's breathing. Then I thought, don't be silly.\"" : p.Thing[e.At] == Ob.Bones ? $"{Who(e.Who)} shone a torch straight through the great skeleton at {When(e.Time)}, and saw \"ribs, mostly\"." : $"{Who(e.Who)} admired a painting in {p.Where(e.At)} for some time. There is no painting in {p.Where(e.At)}."); }
        if (N(Ev.Moths) > 0) { var e = First(Ev.Moths); Add(76, $"Some two hundred moths were released and went directly to {Who(e.Who)}. \"They were very soft,\" {Who(e.Who)} said, and would not say more."); }
        if (N(Ev.Shut) > 0) { var e = First(Ev.Shut); Add(74, $"{Who(e.Who)} spent part of the night trying to stop a music box, which staff insist has not worked since 1911."); }
        if (N(Ev.Gasp) > 0) Add(70, $"A portrait is said to have gasped{(N(Ev.Gasp) > 1 ? $" {Number(N(Ev.Gasp))} times" : "")}. The museum's position is that portraits do not gasp.");
        if (N(Ev.Sarc) > 0) Add(66 + N(Ev.Sarc), $"The two sarcophagi, long believed to be unconnected, are connected. The thief went through {(N(Ev.Sarc) == 1 ? "once" : N(Ev.Sarc) == 2 ? "twice" : Number(N(Ev.Sarc)) + " times")}.");
        if (N(Ev.Clock) > 0) Add(64, "The great clock struck at a time that was not an hour. It has been spoken to.");
        { var e = n.Story.Find(s => s.What == Ev.Smashed); if (e.Time > 0) Add(Night.Strokes(e.Time) > 0 ? 78 : 58, Night.Strokes(e.Time) > 0 ? $"The case holding {Thing(e.Thing)} was smashed while the clock was striking {Number(Night.Strokes(e.Time))}. Nobody heard a thing. \"We heard the clock,\" said {n.Guards[0].Name}." : $"The case holding {Thing(e.Thing)} was smashed. It was heard, one resident says, \"in my teeth\"."); }
        if (N(Ev.Missed) == 0 && n.Shelf.Any(s => s == 2) && away) Add(82, $"The theft was not noticed until a child licked the {Lore.Short[(int)p.Cases[Array.IndexOf(n.Shelf, (byte)2)].What]} and found it was plaster.");
        else if (N(Ev.Missed) > 0) { var e = First(Ev.Missed); Add(50, $"{Who(e.Who)} raised the alarm at {When(e.Time)} on finding {Thing(e.Thing)}'s case empty. \"You get a feeling,\" said {Who(e.Who)}. \"Also there was nothing in it.\""); }
        if (N(Ev.Slipped) > 1) Add(68, $"The guards lost sight of the thief {Number(N(Ev.Slipped))} times. They would like it known that they also found the thief {Number(seen)} times.");
        if (N(Ev.Manager) > 0) Add(56, "The night manager had to be woken, and has written a letter about it.");
        if (N(Ev.Coin) > 0) Add(48, $"{Cap(Number(N(Ev.Coin)))} coin{(N(Ev.Coin) == 1 ? " was" : "s were")} found on the floor. The museum has thanked the donor.");
        if (N(Ev.Smoke) > 0) Add(54, $"There was, at one point, a great deal of smoke in {p.Where(First(Ev.Smoke).At)}. There was no fire. {n.Guards[^1].Name} would like some eyebrows looked at anyway.");
        if (seen == 0 && away && bag.Count > 0) Add(85, $"Not one of the {Number(n.Guards.Count)} guards on duty saw anybody. {n.Guards[0].Name} says it was \"a lovely quiet night, one of the best\".");
        foreach (var t in tales.OrderByDescending(t => t.s).Take(4)) g.Body.Add(t.t);
        for (int i = 0; i < g.Body.Count; i++) g.Body[i] = Cap(g.Body[i]).Replace(". the night", ". The night"); g.Sub = Cap(g.Sub);
        g.Box.Add(("Taken", bag.Count == 0 || !away ? "nothing" : Money(n.Worth))); g.Box.Add(("Pieces", $"{(away ? bag.Count : 0)} of {p.Cases.Count}")); g.Box.Add(("Out by", away ? When(n.Time) : "not out")); g.Box.Add(("Turns", $"{n.Time}")); g.Box.Add(("Seen", seen == 0 ? "never" : seen == 1 ? "once" : $"{seen} times")); g.Box.Add(("Alarm", $"{n.Alarm} of 5"));
        return g;
    }
    public static string Number(int n) => n is >= 0 and <= 12 ? new[] { "no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve" }[n] : n.ToString();
}

// ───────────────────────────── Term ─────────────────────────────

enum K { None, Quit, Esc, Enter, Newline, Tab, BackTab, Up, Down, Left, Right, WordLeft, WordRight, Home, End, PageUp, PageDown, Back, Delete, WordBack, KillLine, KillEnd, Undo, Blow, Char, Click, Hover }
record struct Key(K Kind, char C = '\0', int X = 0, int Y = 0, string S = null);

static class Term
{
#if !BROWSER
    [DllImport("libc", SetLastError = true)] static extern int open(string p, int flags); [DllImport("libc")] static extern int tcgetattr(int fd, byte[] t); [DllImport("libc")] static extern int tcsetattr(int fd, int act, byte[] t); [DllImport("libc")] static extern void cfmakeraw(byte[] t); [DllImport("libc")] static extern nint read(int fd, byte[] buf, nint n);
    [DllImport("libc")] static extern int isatty(int fd); [DllImport("libc")] static extern int dup2(int from, int to);
    static readonly byte[] saved = new byte[512]; static bool raw; static readonly Stream stdout = Console.OpenStandardOutput();
#endif
    static readonly List<byte> buf = new(); static long lastByte; static readonly Queue<Key> keys = new();

#if BROWSER     // terminal/Web.cs stands in for the terminal. One thread does everything there, so waiting has to let go of it.
    public static int Width => Web.Width; public static int Height => Web.Height;
    public static bool Enter() { Web.Typed = b => { buf.AddRange(b); lastByte = Stopwatch.GetTimestamp(); }; Write("\x1b[?1003h\x1b[2J"); return true; }
    public static void Leave() { }
    public static void Write(string s) => Web.Write(s);
    public static async Task Rest(int ms) => await Task.Delay(ms);
    public static Task<bool> Stirred(int ms) => Web.Wait(ms);
    public static void Scene(string name) => Web.Scene(name);
#else
    static readonly AutoResetEvent stir = new(false);
    public static int Width => Console.WindowWidth; public static int Height => Console.WindowHeight;
    public static Task Rest(int ms) { Thread.Sleep(ms); return Task.CompletedTask; }
    /// Waits for a key. True if one came in time.
    public static Task<bool> Stirred(int ms) => Task.FromResult(stir.WaitOne(ms));
    /// Tells the browser version which buttons would be useful.
    public static void Scene(string name) { }

    public static readonly bool Piped = isatty(0) == 0;
    public static bool Enter()
    {
        if (Piped) { int k = open("/dev/tty", 0); if (k < 0 || dup2(k, 0) < 0) return false; }
        _ = Console.WindowWidth; if (tcgetattr(0, saved) != 0) return false; var t = (byte[])saved.Clone(); cfmakeraw(t); tcsetattr(0, 0, t); raw = true;
        Write("\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[?1003h\x1b[?1006h\x1b]0;Light Fingers\x07\x1b[2J");
        new Thread(() => { var b = new byte[4096]; while (true) { nint n = read(0, b, b.Length); if (n <= 0) { Thread.Sleep(50); continue; } lock (buf) { for (int i = 0; i < n; i++) buf.Add(b[i]); lastByte = Stopwatch.GetTimestamp(); } stir.Set(); } }, 256 * 1024) { IsBackground = true }.Start(); return true;
    }
    public static void Leave() { if (!raw) return; raw = false; Write("\x1b[?1003l\x1b[?1006l\x1b[?7h\x1b[0m\x1b[?25h\x1b[?1049l\x1b]0;\x07"); tcsetattr(0, 0, saved); }
    public static void Write(string s) { try { stdout.Write(Encoding.UTF8.GetBytes(s)); stdout.Flush(); } catch (IOException) { } }
#endif

    public static bool Waiting { get { if (keys.Count > 0) return true; lock (buf) return buf.Count > 0; } }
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
                i = after; bool far = p.EndsWith(";3") || p.EndsWith(";5");
                if (p.StartsWith('<'))
                {
                    var a = p[1..].Split(';'); if (a.Length < 3 || !int.TryParse(a[0], out int b) || !int.TryParse(a[1], out int x) || !int.TryParse(a[2], out int y)) continue;
                    if (f == 'M' && b < 64) keys.Enqueue(new((b & 32) != 0 ? K.Hover : K.Click, X: x - 1, Y: y - 1)); continue;
                }
                var key = f switch { 'A' => K.Up, 'B' => K.Down, 'C' => far ? K.WordRight : K.Right, 'D' => far ? K.WordLeft : K.Left, 'H' => K.Home, 'F' => K.End, 'Z' => K.BackTab, '~' => p switch { "1" or "7" => K.Home, "4" or "8" => K.End, "3" => K.Delete, "5" => K.PageUp, "6" => K.PageDown, _ => K.None }, _ => K.None }; if (key != K.None) keys.Enqueue(new(key, X: p.EndsWith(";2") ? 1 : 0));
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

// ───────────────────────────── Save ─────────────────────────────

/// A few lines of text in ~/.lightfingers: what you have made, and what is on the shelf at home.
sealed class Save
{
    static readonly string file = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".lightfingers");
    public long Total; public int Nights, Away, Best; public List<string> Shelf = new(); public HashSet<string> Tips = new();
    public static Save Load()
    {
        var s = new Save(); try { foreach (var l in File.ReadAllLines(file)) { int i = l.IndexOf(' '); if (i < 0) continue; string k = l[..i], v = l[(i + 1)..]; switch (k) { case "total": long.TryParse(v, out s.Total); break; case "nights": int.TryParse(v, out s.Nights); break; case "away": int.TryParse(v, out s.Away); break; case "best": int.TryParse(v, out s.Best); break; case "shelf": s.Shelf.Add(v); break; case "tip": s.Tips.Add(v); break; } } } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        return s;
    }
#if BROWSER
    static void Tell() => Web.Saved(file);
#else
    static void Tell() { }
#endif
    public void Keep() { try { var l = new List<string> { $"total {Total}", $"nights {Nights}", $"away {Away}", $"best {Best}" }; l.AddRange(Shelf.TakeLast(60).Select(s => "shelf " + s)); l.AddRange(Tips.Select(t => "tip " + t)); File.WriteAllLines(file, l); Tell(); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { } }
}

// ───────────────────────────── Game ─────────────────────────────

static class Ink
{
    public const int Night = 0x0b0f1a, Plan = 0x101829, PlanWall = 0x22304d, PlanInk = 0x4d6a9c, Text = 0xd9d3c3, Dim = 0x7d8494, Faint = 0x4a5266, Gold = 0xffc94d, Red = 0xff5140, Amber = 0xffb03a, Green = 0x4fd6a2, Blue = 0x79b8ff, Violet = 0xc08cff, Paper = 0xe8e0cb, PaperInk = 0x24211c, PaperDim = 0x7c745f;
    public static int Mix(int a, int b, double t) { int M(int s) { int x = a >> s & 255, y = b >> s & 255; return (int)(x + (y - x) * t) << s; } return M(16) | M(8) | M(0); }
    public static int Floor(string theme) => theme switch { "treasury" => 0x4a3a1c, "gems" => 0x1f3d4a, "portraits" => 0x4a2430, "music" => 0x3d2a4a, "regalia" => 0x46203f, "costume" => 0x47323a, "egypt" => 0x4d4024, "crypt" => 0x3a3322, "sculpture" => 0x3a4146, "time" => 0x2f3550, "shop" => 0x24443c, "staff" => 0x33383a, "bones" => 0x3f3a31, "armour" => 0x35393f, "mirrors" => 0x28424d, "maps" => 0x24453f, "insects" => 0x33442a, "nursery" => 0x4a3c33, "dome" => 0x2c3a56, "entry" => 0x33363f, _ => new[] { 0x3b3530, 0x33393c, 0x3a3340, 0x30403a }[(int)(Dice.Hash(theme) % 4)] };
}

sealed class Game
{
    const string Help = """
        LIGHT FINGERS: one thief, one night, a different museum every time.

          dotnet run lightfingers.cs                       play
          dotnet run lightfingers.cs -- velvet-heron       rob a museum by name
          dotnet run lightfingers.cs -- velvet-heron 2     the same name, a royal museum (0 small, 1 grand, 2 royal)
          dotnet run lightfingers.cs -- --watch NAME 1     watch the accomplice rob it unseen
          dotnet run lightfingers.cs -- --check 60         build 60 museums, send simulated thieves in, check the rules hold
          dotnet run lightfingers.cs -- --colours 256      for terminals without full colour (or --colours full)

        Your takings are kept in ~/.lightfingers. The terminal needs 40 columns and 24 rows; 110 by 30 is nicer.
        """;

    public static async Task<int> Run(string[] args)
    {
        string seed = null, colours = null; int grade = 1; bool watch = false;
        for (int i = 0; i < args.Length; i++) switch (args[i])
            {
                case "--help" or "-h": Console.WriteLine(Help); return 0;
                case "--check": return Check.Run(i + 1 < args.Length && int.TryParse(args[i + 1], out int c) ? c : 60);
                case "--watch": watch = true; break;
                case "--colours" or "--colors": if (++i < args.Length) colours = args[i]; break;
                default: if (args[i].StartsWith("--")) { Console.WriteLine($"I don't know {args[i]}.\n"); Console.WriteLine(Help); return 1; } if (seed != null && int.TryParse(args[i], out int g) && g is >= 0 and <= 2) grade = g; else seed = args[i]; break;
            }
        string ct = Environment.GetEnvironmentVariable("COLORTERM") ?? "", term = Environment.GetEnvironmentVariable("TERM_PROGRAM") ?? ""; bool full = colours == "full" || colours != "256" && (ct.Contains("truecolor") || ct.Contains("24bit") || term is "iTerm.app" or "ghostty" or "WezTerm" or "vscode" || (Environment.GetEnvironmentVariable("TERM") ?? "").Contains("kitty"));
        if (OperatingSystem.IsWindows() || !Term.Enter()) { Console.WriteLine("Light Fingers needs a real terminal (macOS or Linux)."); return 1; }
#if !BROWSER
        AppDomain.CurrentDomain.ProcessExit += (_, _) => Term.Leave(); using var hup = PosixSignalRegistration.Create(PosixSignal.SIGTERM, _ => { Term.Leave(); Environment.Exit(0); });
#endif
        try { await new Game(full).Play(seed, grade, watch); } catch (Quit) { } finally { Term.Leave(); }
        return 0;
    }
    sealed class Quit : Exception { }

    readonly Screen s; readonly Save save = Save.Load(); readonly Stopwatch clock = Stopwatch.StartNew(); readonly Dice dice = new((ulong)Environment.TickCount64 * 7919 + (ulong)Environment.ProcessId);
    Game(bool full) { s = new Screen(full); }

    // ── input ──
    int lastW, lastH;
    bool Fit() { int w = Math.Max(20, Term.Width), h = Math.Max(8, Term.Height); if (w == lastW && h == lastH) return false; lastW = w; lastH = h; s.Size(w, h); Term.Write("\x1b[0m\x1b[2J"); return true; }
    /// Waits for a key. Draws again when the window changes size, and every few milliseconds if asked to.
    async Task<Key> Read(Action draw, int every = -1)
    {
        draw(); while (true)
        {
            if (Term.Next(out var k)) { if (k.Kind == K.Quit) throw new Quit(); return k; }
            bool stirred = await Term.Stirred(every > 0 ? every : 60); if (Fit() || every > 0 && !stirred) draw(); if (every > 0 && !stirred && !Term.Waiting) return new(K.None);
        }
    }

    async Task Play(string seed, int grade, bool watch)
    {
        Fit(); if (seed != null) { var p = await Build(seed, grade); if (watch) await Replay(p, p.Proof, "The accomplice"); else await Rob(p); } else if (watch) { var p = await Build(Architect.Word(dice), grade); await Replay(p, p.Proof, "The accomplice"); }
        while (await Title() is { } plan) await Rob(plan);
    }
    async Task<Plan> Build(string seed, int grade)
    {
        Term.Scene("wait"); var t = Task.Run(async () => { await Task.Delay(60); return Architect.Build(seed, grade); }); int i = 0; while (!t.IsCompleted) { s.Wipe(Ink.Night); Mid(s.H / 2, "Casing the building" + new string('.', i++ % 4), Ink.Dim); s.Show(); await Term.Rest(80); } return await t;
    }
    void Mid(int y, string t, int f, int b = -1, bool bold = false) => s.Text(Math.Max(0, (s.W - t.Length) / 2), y, t, f, b, bold);
    static string Cap(string t) => char.ToUpperInvariant(t[0]) + t[1..];
    static string Money(long v) => "£" + v.ToString("N0", CultureInfo.InvariantCulture);

    // ── the front of the building ──
    static readonly Dictionary<char, string[]> font = new()
    {
        ['L'] = ["#....", "#....", "#....", "#....", "#....", "#....", "#####"], ['I'] = ["###", ".#.", ".#.", ".#.", ".#.", ".#.", "###"], ['G'] = [".####", "#....", "#....", "#..##", "#...#", "#...#", ".####"], ['H'] = ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"], ['T'] = ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
        ['F'] = ["#####", "#....", "#....", "####.", "#....", "#....", "#...."], ['N'] = ["#...#", "##..#", "##..#", "#.#.#", "#..##", "#..##", "#...#"], ['E'] = ["#####", "#....", "#....", "####.", "#....", "#....", "#####"], ['R'] = ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"], ['S'] = [".####", "#....", "#....", ".###.", "....#", "....#", "####."], [' '] = ["...", "...", "...", "...", "...", "...", "..."],
    };
    void Sign(int top, string text = "LIGHT FINGERS")
    {
        int w = text.Sum(c => font[c][0].Length + 1) - 1, x0 = (s.W - w) / 2; double t = clock.Elapsed.TotalSeconds, bx = x0 + w / 2.0 + Math.Sin(t * .55) * w * .62, by = top + 2 + Math.Sin(t * .9) * 1.2;
        double Lit(int x, double y) { double a = (x - bx) / 13, b = (y - by) / 3.4, r = a * a + b * b; return r > 1 ? 0 : 1 - r * r; }
        for (int y = top - 2; y < top + 7; y++) for (int x = 0; x < s.W; x++) if (s.In(x, y)) { double l = Lit(x, y); if (l > 0) s.At(x, y).B = Ink.Mix(Ink.Night, 0x6a5526, l); }
        int cx = x0; foreach (char c in text) { var g = font[c]; for (int gx = 0; gx < g[0].Length; gx++) for (int row = 0; row < 4; row++) { bool a = g[row * 2][gx] == '#', b = row * 2 + 1 < 7 && g[row * 2 + 1][gx] == '#'; if (!a && !b || !s.In(cx + gx, top + row)) continue; ref var q = ref s.At(cx + gx, top + row); q.C = a && b ? '█' : a ? '▀' : '▄'; q.F = Ink.Mix(0x263350, 0xfff0c0, Lit(cx + gx, top + row)); } cx += g[0].Length + 1; }
    }
    /// The title for a narrow screen.
    readonly int[] doors = new int[4];
    void Door(int pick, string typing)
    {
        s.Wipe(Ink.Night); int y = s.H >= 28 ? 2 : 1; Sign(y, "LIGHT"); Sign(y += 5, "FINGERS"); y += s.H >= 28 ? 6 : 5; string[] what = ["Small", "Grand", "Royal", "Tonight's"];
        for (int i = 0; i < 4; i++)
        {
            doors[i] = y; var o = offers[i]; bool on = i == pick && typing == null; if (on) for (int j = 0; j < 3; j++) s.Fill(0, y + j, s.W, 0x1c2742); int x = s.Text(1, y, what[i], on ? Ink.Gold : Ink.Text, bold: on) + 1; if (o == null) { s.Text(x, y, "drawing the plans...", Ink.Faint); y += 3; continue; }
            s.Text(x, y, o.Name, on ? 0xffffff : Ink.Dim, max: s.W - x); var c = o.Cases.Find(c => c.Wanted); int row = y + 1; foreach (var w in Wrap($"{Cap(Lore.Things[(int)c.What])}, {Money(c.Value)}. {o.Guards.Count} guards, {o.Cases.Count} pieces.", s.W - 3).Take(2)) s.Text(1, row++, w, on ? Ink.Dim : Ink.Faint); y += 3;
        }
        if (typing != null) s.Text(1, y, "Name a museum: " + typing + "▌", 0xffffff); else if (save.Nights > 0) Mid(y, $"{save.Away} of {save.Nights} got away with. {Money(save.Total)}.", Ink.Dim); else Mid(y, "Nothing moves until you do.", Ink.Dim);
    }
    readonly Plan[] offers = new Plan[4]; Task drawing;
    void Offer() { var seeds = new[] { Architect.Word(dice), Architect.Word(dice), Architect.Word(dice), DateTime.Now.ToString("d MMMM yyyy", CultureInfo.InvariantCulture) }; Array.Clear(offers); drawing = Task.Run(async () => { for (int i = 0; i < 4; i++) { await Task.Delay(20); offers[i] = Architect.Build(seeds[i], i == 3 ? 1 : i); } }); }

    async Task<Plan> Title()
    {
        Offer(); int pick = save.Nights == 0 ? 0 : 1; string typing = null; if (!save.Tips.Contains("rules")) { save.Tips.Add("rules"); save.Keep(); await Rules(); }
        while (true)
        {
            Term.Scene(typing != null ? "typing" : "title"); var k = await Read(() =>
            {
                if (s.W < Full) { Door(pick, typing); s.Show(); return; }
                s.Wipe(Ink.Night); bool tall = s.H >= 28; int top = tall ? 4 : 2; Sign(top); int y = top + (tall ? 7 : 5); Mid(y, "One thief. One night. Nothing moves until you do.", Ink.Text); y += tall ? 3 : 2; int x = Math.Max(1, (s.W - 72) / 2); string[] what = ["1  Small", "2  Grand", "3  Royal", "D  Tonight's"];
                for (int i = 0; i < 4; i++) { var o = offers[i]; bool on = i == pick && typing == null; if (on) s.Fill(x - 1, y, 74, 0x1c2742); s.Text(x, y, (on ? "► " : "  ") + what[i], on ? Ink.Gold : Ink.Text, bold: on); if (o == null) s.Text(x + 17, y, "drawing the plans...", Ink.Faint); else { s.Text(x + 17, y, o.Name, on ? 0xffffff : Ink.Text); var c = o.Cases.Find(c => c.Wanted); s.Text(x + 17, y + 1, $"{Lore.Things[(int)c.What]}, {Money(c.Value)}. {o.Guards.Count} guards, {o.Cases.Count} pieces.", on ? Ink.Dim : Ink.Faint); } y += tall ? 3 : 2; }
                if (typing != null) { s.Text(x, y, "Name a museum: ", Ink.Gold); s.Text(x + 15, y, typing + "▌", 0xffffff); s.Text(x, y + 1, "Any word makes a grand one, always the same. Enter to go in, Esc to think again.", Ink.Faint, max: s.W - x); }
                else { s.Text(x, y, "Enter", Ink.Gold); s.Text(x + 6, y, "go in", Ink.Dim); s.Text(x + 14, y, "N", Ink.Gold); s.Text(x + 16, y, "other museums", Ink.Dim); s.Text(x + 32, y, "T", Ink.Gold); s.Text(x + 34, y, "type a name", Ink.Dim); s.Text(x + 48, y, "?", Ink.Gold); s.Text(x + 50, y, "how it works", Ink.Dim); s.Text(x + 65, y, "Q", Ink.Gold); s.Text(x + 67, y, "quit", Ink.Dim); }
                y += tall ? 3 : 2; if (save.Nights > 0) { Mid(y, $"{save.Away} {(save.Away == 1 ? "night" : "nights")} out of {save.Nights} got away with. {Money(save.Total)} so far, best night {Money(save.Best)}.", Ink.Dim); if (save.Shelf.Count > 0) { string l = "On the shelf at home: " + string.Join(", ", save.Shelf.AsEnumerable().Reverse().Distinct().Take(6)); if (l.Length > s.W - 4) l = l[..(s.W - 7)] + "..."; Mid(y + 1, l, Ink.Faint); } }
                s.Show();
            }, 70);
            if (typing != null)
            {
                if (k.Kind == K.Char && typing.Length < 30) typing += k.C; else if (k.Kind == K.Back && typing.Length > 0) typing = typing[..^1]; else if (k.Kind == K.Esc) typing = null; else if (k.Kind is K.Enter or K.Newline && typing.Trim().Length > 0) return await Build(typing, 1); continue;
            }
            int go = -1; switch (k.Kind)
            {
                case K.Up: pick = (pick + 3) % 4; break; case K.Down: pick = (pick + 1) % 4; break; case K.Enter or K.Newline: go = pick; break; case K.Esc: return null;
                case K.Click when s.W < Full: { int hit = Array.FindIndex(doors, d => k.Y >= d && k.Y < d + 3); if (hit >= 0) if (hit == pick) go = hit; else pick = hit; break; }
                case K.Char: switch (char.ToLowerInvariant(k.C)) { case 'q': return null; case '1' or '2' or '3': go = k.C - '1'; break; case 'd': go = 3; break; case 'k': pick = (pick + 3) % 4; break; case 'j': pick = (pick + 1) % 4; break; case ' ': go = pick; break; case 'n': if (drawing.IsCompleted) Offer(); break; case 't': typing = ""; break; case '?' or 'r': await Rules(); break; } break;
            }
            if (go >= 0) { while (offers[go] == null && !drawing.IsFaulted) await Term.Rest(20); return offers[go]; }
        }
    }

    async Task Rules()
    {
        Term.Scene("any");
        (string, int)[] l =
        [
            ("Get in, take the piece you came for, get out by any window.", Ink.Text), ("", 0),
            ("THE DOTS NEVER LIE", Ink.Gold), ("Guards decide their next step before you decide yours. The dots show where", Ink.Text), ("their torches will be once you have moved, and the arrows where they'll step.", Ink.Text),
            ("  ••  red: seen, and chased.     ··  amber: he'll come over to look.", Ink.Text), ("Torches bounce off mirrors. So do your eyes.", Ink.Text), ("", 0),
            ("LISTEN", Ink.Gold), ("You hear footsteps through walls, and further if you stand still. Your noises", Ink.Text), ("say how far they carry. While the clock strikes, nobody hears a thing, and at", Ink.Text), ("midnight it strikes for twelve turns.", Ink.Text), ("", 0),
            ("WHEN IT GOES WRONG", Ink.Gold), ("Guards run as fast as you, and lunge two tiles every third turn. Doors slow", Ink.Text), ("them. If one grabs you he takes your best piece back and you can run. With", Ink.Text), ("empty hands, that's the end. So is six in the morning.", Ink.Text), ("", 0),
            ("THINGS DO THINGS", Ink.Gold), ("Walk into an exhibit to use it. Every piece you steal changes what you can do.", Ink.Text), ("X, or the mouse, looks at anything. ? lists the keys.", Ink.Text),
        ];
        if (s.W < Full)
        {   // on a narrow screen, run the lines together again and turn the pages
            var rows = new List<(string t, int c)>(); string run = ""; void Flush() { if (run != "") foreach (var w in Wrap(run, s.W - 3)) rows.Add((w, Ink.Text)); run = ""; }
            foreach (var (t, c) in l) if (t == "" || c == Ink.Gold) { Flush(); rows.Add((t, c)); } else if (t.Contains("••")) { Flush(); rows.Add(("•• red: seen, and chased.", Ink.Red)); rows.Add(("·· amber: he'll come over to look.", Ink.Amber)); } else run += (run == "" ? "" : " ") + t; Flush();
            for (int at = 0; at < rows.Count;)
            {
                int room = s.H - 3, n = Math.Min(room, rows.Count - at); if (at + n < rows.Count) { int gap = rows.FindLastIndex(at + n - 1, n, r => r.t == ""); if (gap > at) n = gap - at; }
                if ((await Read(() => { s.Wipe(Ink.Night); for (int i = 0; i < n && at + i < rows.Count; i++) s.Text(2, 1 + i, rows[at + i].t, rows[at + i].c, bold: rows[at + i].c == Ink.Gold); Mid(s.H - 1, at + n < rows.Count ? "more" : "that's all", Ink.Faint); s.Show(); })).Kind == K.Hover) continue; at += n; while (at < rows.Count && rows[at].t == "") at++;
            }
            return;
        }
        while ((await Read(() => { s.Wipe(Ink.Night); int y = Math.Max(0, (s.H - l.Length - 2) / 2), x = Math.Max(1, (s.W - 78) / 2); foreach (var (t, c) in l) { s.Text(x, y, t, c, bold: c == Ink.Gold); int d = t.IndexOf("••"); if (d >= 0) { s.Text(x + d, y, "••", Ink.Red); s.Text(x + t.IndexOf("··"), y, "··", Ink.Amber); } y++; } Mid(Math.Min(s.H - 1, y + 1), "any key", Ink.Faint); s.Show(); })).Kind == K.Hover) { }
    }

    // ── a night's work ──
    Night n; Plan p; readonly Bits near = new(), far = new(); readonly List<(int time, string text, int ink)> log = new(); Mode mode; int cursor; bool panel, keysOn; int ringAt = -1, ringR; bool ringDull; (int at, int from) ball = (-1, -1); string banner; List<Act> done; readonly int[] heardAt = new int[12], heardWhen = new int[12]; int flash;
    enum Mode { Walk, Look, Aim }

    void Enter(Plan plan) { p = plan; n = new Night(plan) { Past = new() }; done = new(); log.Clear(); mode = Mode.Walk; cursor = n.At; Array.Clear(heardWhen); banner = null; keysOn = false; n.Danger(near, far); }
    void Note(string t, int ink = Ink.Text) => log.Add((n.Time, t, ink));
    void Tip(string id, string t) { if (save.Tips.Add(id)) { save.Keep(); Note(t, Ink.Green); } }

    async Task Rob(Plan plan)
    {
        while (true)
        {
            Enter(plan); var c = p.Cases.Find(c => c.Wanted); Note($"{p.Name}. You're here for {Lore.Things[(int)c.What]}, in {p.Where(c.At)}.", 0xffffff); Note($"You bought the floor plan. You didn't buy the guards. {p.Guards.Count} of them.", Ink.Dim); Tip("move", s.W < Full ? "The arrows walk. Waiting lets you listen. Bump into things to use them." : "Arrows to move, space to wait and listen. Bump into things to use them. ? for all the keys.");
            if (!await Night_()) return; save.Nights++; if (n.Over == End.Away) { save.Away++; save.Total += n.Worth; save.Best = Math.Max(save.Best, n.Worth); foreach (int k in n.Bag) save.Shelf.Add(Lore.Things[(int)p.Cases[k].What]); } save.Keep();
            var final = n; var mine = done; var page = Paper.Write(final);
            while (true)
            {
                Term.Scene("paper"); var k = await Read(() => Press(page), -1); if (k.Kind == K.Esc) return; char ch = char.ToLowerInvariant(k.C);
                if (ch == 'q' || k.Kind is K.Enter or K.Newline) return; if (ch == 'r') break; if (ch == 'w') await Replay(plan, plan.Proof, "The accomplice"); if (ch == 'v') await Replay(plan, mine, "Your night"); if (ch == 'n') { plan = await Build(Architect.Word(dice), plan.Grade); break; }
            }
        }
    }

    async Task<bool> Night_()
    {
        while (n.Over == End.None)
        {
            Term.Scene(keysOn ? "any" : mode == Mode.Aim ? "aim" : mode == Mode.Look && !hover ? "look" : n.Has(Loot.Hourglass) ? "night glass" : "night"); var k = await Read(Draw); Act? a = null; char ch = char.ToLowerInvariant(k.C); banner = null;
            int dir = k.Kind switch { K.Up => 0, K.Right => 1, K.Down => 2, K.Left => 3, K.Char => ch switch { 'k' => 0, 'l' => 1, 'j' => 2, 'h' => 3, _ => -1 }, _ => -1 }; bool shift = dir >= 0 && (k.X == 1 && k.Kind != K.Char || k.Kind == K.Char && char.IsUpper(k.C));
            if (keysOn) { keysOn = false; if (dir < 0) continue; }
            if (k.Kind is K.Hover or K.Click) { int t = TileAt(k.X, k.Y); if (t < 0) { if (mode == Mode.Look) mode = Mode.Walk; continue; } if (mode == Mode.Aim) { cursor = t; if (k.Kind == K.Click && n.CanThrow(t)) { mode = Mode.Walk; await Turn(new(Do.Coin, t)); } } else { mode = Mode.Look; hover = true; cursor = t; } continue; }
            if (mode != Mode.Walk && !(hover && mode == Mode.Look))
            {
                if (dir >= 0) { for (int i = 0; i < (shift ? 4 : 1); i++) { int c = cursor + Plan.Step[dir]; if (c >= 0 && c < Plan.Size && !(dir == 1 && c % Plan.Wide == 0) && !(dir == 3 && cursor % Plan.Wide == 0)) cursor = c; } }
                else if (mode == Mode.Aim && (k.Kind is K.Enter or K.Newline || ch is ' ' or 'c')) { if (n.CanThrow(cursor)) { mode = Mode.Walk; await Turn(new(Do.Coin, cursor)); } else banner = "You can only throw to a floor tile you can see, 8 tiles away or less."; }
                else if (k.Kind == K.Tab && mode == Mode.Look) { var l = n.Guards.Where(g => n.Know(g) > 0).Select(g => g.At).Concat(p.Cases.Select(c => c.At)).ToList(); cursor = l[(l.IndexOf(cursor) + 1) % l.Count]; }
                else mode = Mode.Walk; continue;
            }
            mode = Mode.Walk; hover = false;
            if (dir >= 0) { if (shift) { await Glide(dir); continue; } a = new(Do.Move, dir); }
            else switch (k.Kind)
                {
                    case K.Tab: panel = !panel; break;
                    case K.Esc: if (await Sure("Give up for the night? Y to go home.")) return false; break;
                    case K.Char:
                        switch (ch)
                        {
                            case ' ' or '.': a = new(Do.Wait); break;
                            case 'z': await Linger(); break;
                            case 'x': mode = Mode.Look; cursor = n.At; break;
                            case 'c': if (n.Coins == 0) banner = "No coins left."; else { mode = Mode.Aim; cursor = n.At; } break;
                            case 's': if (n.CanSmash) a = new(Do.Smash); else banner = "Stand next to a case to smash it."; break;
                            case 'b': if (n.Smoke > 0) a = new(Do.Smoke); else banner = "No smoke left."; break;
                            case 'd': if (n.Bag.Count == 0) banner = "You aren't carrying anything."; else a = await Choose(); break;
                            case 'u': if (n.Has(Loot.Hourglass)) a = new(Do.Undo); else banner = "Time only goes one way, unless you have an hourglass."; break;
                            case '?': keysOn = true; break;
                            case 'q': if (await Sure("Give up for the night? Y to go home.")) return false; break;
                        }
                        break;
                }
            if (a is Act act)
            {
                if (act.What == Do.Move) { int d = act.Arg; int to = n.At + Plan.Step[d]; if (to >= 0 && to < Plan.Size && p.Tile[to] == T.Exit && !n.GotIt && !await Sure(n.Bag.Count == 0 ? "Leave with nothing? Y to climb out." : $"Leave without {Lore.Things[(int)p.Cases.Find(c => c.Wanted).What]}? Y to climb out.")) continue; string why = n.Bump(d, out bool ok); if (!ok) { if (why != null) banner = char.ToUpperInvariant(why[0]) + why[1..] + "."; continue; } }
                await Turn(act);
            }
        }
        Draw(); await Term.Rest(n.Over == End.Away ? 250 : 900); while (Term.Next(out var late)) if (late.Kind == K.Quit) throw new Quit(); return true;
    }
    bool hover;
    async Task<bool> Sure(string q) { Term.Scene("yes"); banner = q; var k = await Read(Draw); while (k.Kind == K.Hover) k = await Read(Draw); banner = null; return char.ToLowerInvariant(k.C) == 'y'; }
    async Task<Act?> Choose()
    {
        if (n.Bag.Count == 1) return new(Do.Drop, 0); banner = "Put down which? " + string.Join("   ", n.Bag.Select((c, i) => $"{i + 1} {Lore.Short[(int)p.Cases[c].What]}")); Term.Scene("which " + n.Bag.Count); var k = await Read(Draw); while (k.Kind == K.Hover) k = await Read(Draw); banner = null; int j = k.C - '1'; return j >= 0 && j < n.Bag.Count ? new(Do.Drop, j) : null;
    }

    int Knowing() { int h = 0; foreach (var g in n.Guards) h = h * 3 + n.Know(g); return h; }
    int Trouble() => n.Guards.Count(g => g.Mind is Mind.Chase or Mind.Look && n.Know(g) > 0) * 100 + n.Alarm;
    bool Watched(int t) => near[t] || far[t];
    /// Keeps walking until there is something to think about.
    async Task Glide(int d)
    {
        for (int i = 0; i < 30 && n.Over == End.None; i++)
        {
            int to = n.Land(n.At, d, n.Has(Loot.Boots)); n.Bump(d, out bool ok); if (!ok || to < 0 || p.Tile[to] == T.Exit || Watched(to) || p.Thing[n.At + Plan.Step[d]] is not (Ob.None or Ob.Whisper or Ob.Bones)) { if (i == 0) banner = Watched(Math.Max(0, to)) ? "Not into the light. (Walk one step at a time if you mean it.)" : null; return; }
            int k = Knowing(), room = p.RoomAt[n.At], tr = Trouble(); if (!await Turn(new(Do.Move, d))) return; Draw(); if (Knowing() != k || Trouble() != tr || p.RoomAt[n.At] != room && room >= 0 && p.RoomAt[n.At] >= 0 || Watched(n.At)) return; await Term.Rest(28); if (Term.Waiting) return;
            int side = 0; foreach (int o in new[] { d ^ 1, d ^ 3 }) if (p.Tile[n.At + Plan.Step[o]] is T.Floor or T.Door && p.RoomAt[n.At + Plan.Step[o]] < 0) side++; if (side > 0) return;
        }
    }
    async Task Linger() { for (int i = 0; i < 12 && n.Over == End.None; i++) { if (Watched(n.At) && !n.Hidden) { if (i == 0) banner = "Waiting here would get you seen."; return; } int k = Knowing(), tr = Trouble(); await Turn(new(Do.Wait)); Draw(); if (Knowing() != k || Trouble() != tr) return; await Term.Rest(40); if (Term.Waiting) return; } }

    async Task<bool> Turn(Act a)
    {
        int seen = n.Story.Count, alarm = n.Alarm; var kept = n.Shelf.ToArray(); n.Rolled = (-1, -1); if (!n.Go(a)) return false; done.Add(a); if (a.What == Do.Undo) Array.Clear(heardWhen);
        foreach (var t in n.Says) { bool bad = t.Contains("sees you") || t.Contains("sleeve") || t.Contains("gone!") || t.Contains("whistle blows") || t.Contains("gasps"); Note(t, bad ? Ink.Red : t.Contains("comes to look") || t.Contains("woken") ? Ink.Amber : t.StartsWith("You have ") ? Ink.Gold : Ink.Text); }
        if (n.Alarm > alarm) flash = 3;
        for (int i = 0; i < n.Guards.Count; i++) if (n.Know(n.Guards[i]) > 0) { heardAt[i] = n.Guards[i].At; heardWhen[i] = n.Time; }
        n.Danger(near, far); if (n.Over == End.None) Tips(); await Ripples(); return true;
    }
    void Tips()
    {
        if (n.Guards.Exists(g => n.Know(g) == 1)) Tip("hear", "Footsteps through the wall. Faded guards are ones you can hear but not see."); if (n.Guards.Exists(g => n.View[g.At])) Tip("see", "That's a guard. Stay off the dots and he'll never know. " + (s.W < Full ? "Tap him to look closer." : "X to look closer."));
        if (n.ToBell is > 0 and < 8) Tip("bell", "The clock is about to strike. While it does, nobody can hear you: a good moment to smash something."); if (n.Guards.Exists(g => g.Mind == Mind.Chase)) Tip("chase", "Run. Break his line of sight, use doors, B for smoke, or D to drop a piece he'll stop for.");
        foreach (int c in Enumerable.Range(0, p.Cases.Count)) if (n.Shelf[c] == 0 && Plan.Steps(n.At, p.Cases[c].At) == 1) Tip("case", "A case: walk into it four times to pick the lock in silence, or S to smash it."); if (n.Bag.Count > 0) Tip("bag", "You can leave by any window. An empty case, once a torch finds it, wakes the place up.");
    }
    async Task Ripples()
    {
        if (n.Rolled.from >= 0) { int d = n.Rolled.to - n.Rolled.from; int st = d == 0 ? 0 : Math.Abs(d) >= Plan.Wide ? Math.Sign(d) * Plan.Wide : Math.Sign(d); for (int q = n.Rolled.from; ; q += st) { ball = (q, st); Draw(); if (q == n.Rolled.to || Term.Waiting) break; await Term.Rest(35); } ball = (-1, -1); }
        foreach (var z in n.Noises.ToArray()) { if (Term.Waiting) break; ringAt = z.At; ringDull = z.Drowned; int top = z.Drowned ? 2 : z.R; for (double r = 1; r <= top + .1; r += Math.Max(1, top / 5.0)) { ringR = (int)Math.Round(r); Draw(); await Term.Rest(24); if (Term.Waiting) break; } } ringAt = -1;
        while (flash > 0) { flash--; Draw(); if (Term.Waiting) { flash = 0; break; } await Term.Rest(60); }
    }

    // ── drawing the museum ──
    int mapX, mapY, left, tw; bool wide, thin; const int Full = 78;        // columns for the whole museum; with fewer, the floor slides along under you
    int TileAt(int x, int y) { x = x - mapX; y -= mapY; return x < 0 || y < 0 || x >= Plan.Wide * 2 || y >= Plan.High ? -1 : y * Plan.Wide + x / 2; }
    static char Letter(Guard g) => g.Name.StartsWith("the ") ? 'M' : g.Name[0];
    static readonly string arrows = "▲►▼◄";

    bool Cramped() { if (s.W >= 40 && s.H >= 23) return false; Mid(s.H / 2, "This needs a bit more room:", Ink.Text); Mid(s.H / 2 + 1, "40 by 24, or better 80.", Ink.Text); return true; }
    void Draw() { s.Wipe(Ink.Night); if (!Cramped()) Museum(null); s.Show(); }

    void Museum(string watching)
    {
        wide = s.W >= 109; thin = s.W < Full; int total = wide ? 76 + 2 + 31 : thin ? s.W : 76, spare = s.H - 24; mapX = left = (s.W - total) / 2; tw = Math.Min(76, s.W);
        if (thin) { int eye = (mode == Mode.Walk || hover ? n.At : cursor) % Plan.Wide; mapX = -2 * Math.Clamp(eye - s.W / 4, 0, Plan.Wide - s.W / 2); } mapY = spare >= 5 ? 2 : 1; int logTop = mapY + Plan.High, logRows = Math.Min(thin ? 14 : 8, s.H - logTop - 1 - (watching != null ? 1 : 0));
        var view = n.View; var lit = new Bits(); var glow = new Bits(); var paths = new Dictionary<int, (char c, int ink)>(); var route = new Bits();
        foreach (var g in n.Guards) { int k = n.Know(g); var (a, b) = n.Beam(g, false); foreach (int t in a.All()) if (k > 0 || view[t]) lit.Add(t); foreach (int t in b.All()) if (k > 0 || view[t]) glow.Add(t); if (k > 0) { if (g.N1 >= 0) paths[g.N1] = (arrows[Night.FaceTo(g.At, g.N1, g.NFace)], Ink.Red); if (g.N2 >= 0) paths[g.N2] = (arrows[Night.FaceTo(g.N1, g.N2, g.NFace)], Ink.Red); if (g.Reach >= 0) paths[g.Reach] = ('!', Ink.Red); } }
        var dn = new Bits(); var df = new Bits(); foreach (var g in n.Guards) { bool k = n.Know(g) > 0; var (a, b) = n.Beam(g, true); foreach (int t in a.All()) if (k || view[t]) dn.Add(t); foreach (int t in b.All()) if (k || view[t]) df.Add(t); }
        if (n.Rota) foreach (var g in p.Guards) for (int i = 0; i < g.Way.Length; i++) { int a = g.Way[i], b = g.Way[(i + 1) % g.Way.Length]; var f = p.Field(b); while (a != b) { route.Add(a); int m = -1; for (int d = 0; d < 4; d++) if (f[a + Plan.Step[d]] < f[a]) { m = a + Plan.Step[d]; break; } if (m < 0) break; a = m; } }
        bool gaze = n.Bag.Count > 0 && !n.Has(Loot.Crown); var eyes = new Bits(); foreach (var q in p.Portraits) eyes.Or(q.gaze); int targetR = mode == Mode.Aim ? 6 : 0;

        for (int t = 0; t < Plan.Size; t++)
        {
            int x = mapX + t % Plan.Wide * 2, y = mapY + t / Plan.Wide; bool see = view[t]; var o = p.Thing[t]; int bg, fg; string c = "  "; bool bold = false; var room = p.RoomOf(t);
            if (p.Tile[t] == T.Wall) { bg = see ? 0x6b6152 : Ink.PlanWall; fg = see ? 0x8d816c : 0x2b3c5e; bool face = t + Plan.Wide < Plan.Size && p.Tile[t + Plan.Wide] != T.Wall; if (face) { c = "▄▄"; fg = see ? 0x4a4338 : 0x1a2640; } }
            else { bg = see ? Ink.Floor(room?.Theme ?? "door") : Ink.Plan; fg = see ? Ink.Mix(bg, 0xffffff, .25) : 0x1d2a45; if (p.Tile[t] == T.Door) { c = "▐▌"; fg = see ? 0xb07a45 : 0x4a5f88; if (n.Guards.Exists(g => g.At == t) || n.At == t) c = "  "; } else if (p.Tile[t] == T.Exit) { c = "▒▒"; fg = 0xa8d8ff; bg = 0x35608a; } else if (room != null && (t % Plan.Wide + t / Plan.Wide) % 2 == 0 && see) bg = Ink.Mix(bg, 0, .1); }
            if (p.Tile[t] != T.Wall && p.Tile[t] != T.Exit)
            {
                if (lit[t]) bg = Ink.Mix(bg, 0xffd070, see ? .50 : .22); else if (glow[t]) bg = Ink.Mix(bg, 0xffd070, see ? .24 : .11);
                if (eyes[t] && (gaze || see)) bg = Ink.Mix(bg, 0x9a50ff, gaze ? .32 : .10);
                if (n.Smoky(t, n.Time)) bg = Ink.Mix(bg, 0xb8bcc8, .6);
                if (targetR > 0 && Plan.Within(t, cursor, targetR)) bg = Ink.Mix(bg, 0x4a8cff, .28);
                if (route[t] && o == Ob.None) { c = "··"; fg = see ? 0x9fb4d8 : 0x3b5486; }
            }
            int ink = see ? 0xf0e6cf : Ink.PlanInk; bool used = n.Used[t];
            switch (o)
            {
                case Ob.Pillar: c = "▟▙"; fg = see ? 0xa89c86 : 0x30436a; break;
                case Ob.Bones: c = "╫╫"; fg = see ? 0xe8dfc4 : Ink.PlanInk; if (see) bg = Ink.Mix(bg, 0x05060a, .55); break;
                case Ob.Armour: c = "╓╖"; fg = see ? 0xc8d4e0 : Ink.PlanInk; bold = true; break;
                case Ob.Sarc: c = "[]"; fg = see ? 0xf0c24a : 0x8a7a4a; bold = true; break;
                case Ob.Music: c = "♪♫"; fg = n.MusicAt == t && n.Time >= n.MusicFrom ? 0xff9ad8 : used ? Ink.Faint : see ? 0xf0a0d0 : 0x7d5f8c; break;
                case Ob.Globe: if (!used) { c = "()"; fg = see ? 0x5fe0b8 : 0x3f7f86; bold = true; } break;
                case Ob.Moths: c = "}{"; fg = used ? Ink.Faint : see ? 0xe0d090 : 0x747a5a; bold = true; break;
                case Ob.Dolls: c = "⌂⌂"; fg = see ? 0xffb08a : 0x7d6a78; break;
                case Ob.Clock: c = $"{((Night.Opens + n.Time) / 60 % 24 + 11) % 12 + 1,2}"; fg = n.Ringing ? 0xffffff : see ? 0xffe9b0 : 0x8d95b8; bg = n.Ringing ? 0xa03a5a : see ? 0x5a3f2a : 0x27365a; bold = true; break;
                case Ob.Whisper: c = "((" ; fg = see ? 0xa0c8ff : 0x4a6ca8; break;
                case Ob.Mirror: c = "║║"; bg = see ? 0xbfe8f0 : 0x2c4a6a; fg = see ? 0xffffff : 0x55809c; break;
                case Ob.Portrait: c = "°°"; bg = see ? 0x4a2a1c : Ink.PlanWall; fg = see ? (gaze ? 0xd89aff : 0xf0dcc0) : gaze ? Ink.Violet : 0x6a78a8; bold = true; break;
            }
            foreach (var (at, what) in p.Picks) if (at == t && !used) { c = what switch { Pick.Coins => "oo", Pick.Smoke => "• ", Pick.Copy => "♦?", _ => "≡≡" }; fg = see ? Ink.Green : 0x3f8a78; bold = true; }
            if (o == Ob.Case) { int k = p.Cases.FindIndex(q => q.At == t); var q = p.Cases[k]; bool full = n.Shelf[k] == 0; c = full ? $"♦{k + 1}" : n.Shelf[k] == 2 ? "♦ " : "┘└"; fg = !full ? (see ? 0x8d8d8d : Ink.PlanInk) : q.Wanted ? 0xffd75e : 0x8fe0ff; if (!see && full) fg = Ink.Mix(fg, Ink.Plan, .25); bg = see ? Ink.Mix(bg, 0x0a0a12, .5) : 0x1a2744; if (lit[t] || glow[t]) bg = Ink.Mix(bg, 0xffd070, .25); bold = true; }
            foreach (var (at, item) in n.Floor) if (at == t) { c = $"♦{item + 1}"; fg = 0xffd75e; bold = true; }
            if (t == n.StatueAt && p.FaunAt >= 0) { c = "ΩY"; fg = see ? 0xffffff : n.Faun >= 0 ? 0xc0cce0 : Ink.PlanInk; bold = true; if (see) bg = n.Faun >= 0 ? 0x5a6a78 : bg; }
            if (t == n.Mummy) { c = "¥≡"; bg = 0x5c5236; fg = 0xfff3c8; bold = true; }
            // the dots
            bool stand = p.Tile[t] is T.Floor or T.Door && (o is Ob.None or Ob.Whisper or Ob.Bones || o == Ob.Globe && used);
            if (stand && (dn[t] || df[t])) { if (c.Trim().Length == 0 || o == Ob.Bones || p.Tile[t] == T.Door || route[t] && o == Ob.None) { if (o != Ob.Bones && p.Tile[t] != T.Door) c = dn[t] ? "••" : "··"; fg = dn[t] ? 0xff4a33 : lit[t] ? 0xb04a00 : 0xffb347; bold = dn[t]; } else bg = Ink.Mix(bg, dn[t] ? 0xff3a20 : 0xffa020, .35); }
            if (paths.TryGetValue(t, out var step) && t != n.At) { c = c == "••" || c == "··" || c.Trim().Length == 0 ? $"{step.c} " : c; fg = 0xffffff; bold = true; }
            if (ringAt >= 0 && p.Tile[t] != T.Wall) { double dd = Math.Sqrt(Plan.Far2(t, ringAt)); if (dd <= ringR + .5 && dd > ringR - 1.6) bg = Ink.Mix(bg, ringDull ? 0x707888 : 0x6fb4ff, .55); }
            if (ball.at == t) { c = "()"; fg = 0x5fffd0; bold = true; }
            Cell(x, y, c, fg, bg, bold);
        }
        for (int i = 0; i < n.Guards.Count; i++)
        {
            var g = n.Guards[i]; int k = n.Know(g); int at = k > 0 ? g.At : heardAt[i]; if (k == 0 && (heardWhen[i] == 0 || n.Time - heardWhen[i] > 8 || view[at])) continue; int x = mapX + at % Plan.Wide * 2, y = mapY + at / Plan.Wide; if (!s.In(x, y)) continue; ref var q = ref s.At(x, y);
            if (k == 0) { Cell(x, y, "??", Ink.Mix(0xc0a070, Ink.Plan, (n.Time - heardWhen[i]) / 9.0), q.B, false); continue; }
            string c = g.Mind == Mind.Out ? "xx" : g.Sleep > 0 ? $"{Letter(g)}z" : g.Face == 3 ? $"◄{Letter(g)}" : $"{Letter(g)}{arrows[g.Face]}"; var (fg, bg) = g.Mind switch { Mind.Chase => (0xffffff, 0xd02a1c), Mind.Look => (0x201000, 0xffa62b), Mind.Search => (0x201000, 0xd89a4a), Mind.Out => (0xc0c0c0, 0x3a3a44), Mind.Return or Mind.Fetch => (0xffffff, 0x3a62b8), Mind.Tend => (0xffffff, 0x9a4a8a), _ => (0x1c1408, 0xe8d8a8) };
            if (k == 1) { bg = Ink.Mix(bg, Ink.Plan, .62); fg = Ink.Mix(0xffffff, bg, .15); } Cell(x, y, c, fg, bg, true);
        }
        { int x = mapX + n.At % Plan.Wide * 2, y = mapY + n.At / Plan.Wide; bool bad = n.Exposed; Cell(x, y, n.Armour ? "╓╖" : n.Bag.Count > 0 ? "@$" : "@ ", n.Hidden ? 0x9ff0d0 : 0x04140e, bad ? 0xff8a70 : n.Hidden ? 0x174a3a : 0x3fe0a8, true); }
        if (mode != Mode.Walk) { int x = mapX + cursor % Plan.Wide * 2, y = mapY + cursor / Plan.Wide; for (int i = 0; i < 2; i++) if (s.In(x + i, y)) { ref var q = ref s.At(x + i, y); q.B = mode == Mode.Aim && !n.CanThrow(cursor) ? 0x803030 : 0xffffff; q.F = 0x101010; } }

        // the line along the top
        int hy = mapY - 1; if (flash > 0 && flash % 2 == 1) s.Fill(0, hy, s.W, 0x8a1c14); int hx = left; hx = s.Text(hx, hy, Night.Clock(n.Time), 0xffffff, bold: true) + 2;
        int bell = n.ToBell; string rb; int ri; if (n.Ringing) { int more = 0; while (n.RingsAt(n.Time + more)) more++; rb = $"THE CLOCK IS STRIKING: {more} turn{(more == 1 ? "" : "s")} of cover"; ri = 0xff9ab8; if (thin) rb = $"STRIKING: {more}"; } else { int m = Night.Strokes(n.Time + bell); rb = $"strikes {m} in {bell}"; ri = bell < 8 ? Ink.Amber : Ink.Dim; } hx = s.Text(hx, hy, rb, ri) + 2;
        if (!thin) hx = s.Text(hx, hy, "alarm ", Ink.Dim); for (int i = 0; i < 5; i++) hx = s.Text(hx, hy, i < n.Alarm ? "●" : "○", i < n.Alarm ? Ink.Red : Ink.Faint); hx += 2; hx = s.Text(hx, hy, thin ? "c" : "coins ", Ink.Dim); hx = s.Text(hx, hy, n.Coins.ToString(), Ink.Text) + (thin ? 1 : 2); hx = s.Text(hx, hy, thin ? "s" : "smoke ", Ink.Dim); hx = s.Text(hx, hy, n.Smoke.ToString(), Ink.Text) + (thin ? 1 : 2);
        if (n.Bag.Count > 0) { string worth = Money(n.Worth); if (hx + worth.Length > left + total && n.Worth >= 1000) worth = $"£{n.Worth / 1000}k"; s.Text(hx, hy, worth, Ink.Gold, bold: true, max: Math.Max(0, left + total - hx)); }
        if (spare >= 5 && mapY >= 2 && watching == null) { string code = $"{p.Name}  ({p.Seed}{(p.Grade == 1 ? "" : " " + p.Grade)})"; s.Text(left, 0, code, Ink.Faint); }

        // what the arrows would do, and the state you are in
        int ly = logTop; if (watching != null) { foreach (var w in Wrap(watching, s.W - left)) if (ly < s.H) s.Text(left, ly++, w, Ink.Gold); ly--; }
        else if (banner != null) { foreach (var w in Wrap(banner, total)) s.Text(left, ly++, w, Ink.Gold, bold: true); ly--; }
        else if (mode == Mode.Aim) { int hears = n.Guards.Count(g => n.Know(g) > 0 && Plan.Within(g.At, cursor, 6 + (g.Trait == Trait.Ears ? 3 : 0))); foreach (var w in Wrap(n.Ringing ? "Nobody would hear a coin over the clock." : $"Throw a coin here? Everybody in the blue would come: {(hears == 0 ? "nobody you know of" : hears == 1 ? "one guard you know of" : hears + " guards you know of")}. {(thin ? "" : "Enter throws.")}", total)) s.Text(left, ly++, w, Ink.Blue); ly--; }
        else if (mode == Mode.Look) { var d = Describe(cursor); int r0 = ly; foreach (var w in Wrap(d, tw)) if (r0 < logTop + logRows) s.Text(left, r0++, w, 0xffffff); }
        else
        {
            var bits = new List<(string, int)>(); if (n.Exposed) bits.Add(("SEEN! ", Ink.Red)); else if (n.Hidden) bits.Add((n.Armour ? "HIDDEN in the armour. " : "HIDDEN while you stand still. ", Ink.Green)); else if (near[n.At]) bits.Add((n.Shelter(n.At) ? "Hidden if you wait. " : "Waiting here: SEEN. ", n.Shelter(n.At) ? Ink.Green : Ink.Red)); else if (far[n.At]) bits.Add((n.Shelter(n.At) ? "Hidden if you wait. " : "Waiting here: noticed. ", n.Shelter(n.At) ? Ink.Green : Ink.Amber)); else if (n.Shelter(n.At)) bits.Add(("Shadow: hidden if you wait. ", Ink.Green));
            foreach (int d in new[] { n.Facing, 0, 1, 2, 3 }.Distinct()) { string b = n.Bump(d, out _); if (b != null && !(p.Thing[n.At + Plan.Step[d]] is Ob.Portrait or Ob.Mirror && bits.Count > 1)) bits.Add(($"{arrows[d]} {b}. ", Ink.Blue)); }
            int bx = left, row = ly; foreach (var (t, i) in bits) { string u = t; while (u.Length > 0) { int room = left + tw - bx; if (u.Length > room) { int cut = u.LastIndexOf(' ', Math.Max(0, Math.Min(room, u.Length - 1))); if (cut <= 0) { if (row > ly) break; row++; bx = left; continue; } s.Text(bx, row, u[..cut], i); u = u[(cut + 1)..]; if (row > ly) break; row++; bx = left; } else { bx = s.Text(bx, row, u, i); u = ""; } } }
            if (row > ly) { ly++; logRows--; }
        }
        // the log: the newest turn first, and each turn in the order it happened
        if (!(mode == Mode.Look && Describe(cursor).Length > tw)) { int row = ly + 1, end = logTop + logRows + 1; foreach (var (when, text, ink) in log.TakeLast(30).GroupBy(q => q.time).OrderByDescending(q => q.Key).SelectMany(q => q)) { if (row >= Math.Min(end, s.H)) break; int age = n.Time - when; int f = Ink.Mix(ink, Ink.Night, Math.Min(.62, age * .16)); foreach (var line in Wrap(text, tw)) { if (row >= Math.Min(end, s.H)) break; s.Text(left, row++, line, f); } } }
        if (wide) Side(mapX + 78, mapY); else if (panel) { int px = left + total - 32; for (int y = 0; y < Plan.High; y++) s.Fill(px, mapY + y, 32, 0x141b2c); Side(px + 1, mapY); }
        if (keysOn) Keys();
    }
    void Cell(int x, int y, string c, int f, int b, bool bold) { for (int i = 0; i < 2; i++) if (s.In(x + i, y)) { ref var q = ref s.At(x + i, y); q.C = c[i]; q.F = f; q.B = b; q.Bold = bold; } }
    static List<string> Wrap(string t, int w) { var l = new List<string>(); while (t.Length > w) { int c = t.LastIndexOf(' ', w); if (c <= 0) c = w; l.Add(t[..c]); t = t[c..].TrimStart(); } l.Add(t); return l; }

    static string Doing(Guard g) => g.Mind switch { Mind.Out => "out cold", Mind.Chase => "CHASING", Mind.Look => "coming to look", Mind.Search => "searching", Mind.Fetch => "after your loot", Mind.Return => "putting it back", Mind.Tend => "at the music box", _ => g.Sleep > 0 ? "asleep standing" : "on his round" };
    void Side(int x, int y)
    {
        const int W = 30; int y0 = y, end = Math.Min(s.H - 1, mapY + Plan.High + 7); void L(string t, int f, bool bold = false) { if (y < end) s.Text(x, y, t, f, bold: bold, max: W); y++; }
        L("THE COLLECTION", Ink.Gold, true); for (int c = 0; c < p.Cases.Count; c++)
        {
            var k = p.Cases[c]; bool mine = n.Bag.Contains(c); string name = Lore.Short[(int)k.What]; int f = mine ? Ink.Gold : n.Shelf[c] == 0 ? k.Wanted ? 0xffe9b0 : Ink.Text : Ink.Faint; L($"♦{c + 1} {name,-12}{Money(k.Value),10}{(k.Wanted ? " ◄" : "")}", f, mine);
            string where = mine ? null : n.Floor.Exists(q => q.item == c) ? "on the floor" : n.Guards.Exists(g => g.Carry == c) ? "a guard has it" : n.Shelf[c] != 0 ? "gone" : Cap(p.Where(k.At)); if (where != null) L("   " + where, Ink.Dim); else { string cu = Lore.Curse[(int)k.What]; if (k.What == Loot.Bird) cu = $"Sings in {Math.Max(1, n.BirdDue - n.Time)}. Heard 6 tiles away."; foreach (var w in Wrap(cu, W - 3)) L("   " + w, 0xc8a860); }
        }
        y++; L("GUARDS", Ink.Gold, true); foreach (var g in n.Guards) { int k = n.Know(g); bool met = k > 0 || heardWhen[g.Id] > 0; if (!met) { L("?  somebody", Ink.Faint); continue; } int f = g.Mind == Mind.Chase ? Ink.Red : g.Mind is Mind.Look or Mind.Search ? Ink.Amber : Ink.Text; string nm = g.Name.StartsWith("the ") ? "Manager" : g.Name; L($"{Letter(g)}  {nm,-11}{(k > 0 ? Doing(g) : "")}", k > 0 ? f : Ink.Dim); string tr = Lore.Traits[(int)g.Trait]; if (g.NoBatteries) tr = "no batteries"; else if (g.Dark > n.Time) tr = "moths on his torch"; if (tr != "" && end - y > n.Guards.Count - g.Id) L("   " + tr, Ink.Dim); }
        if (y + 8 < end) { y++; L("KEYS", Ink.Gold, true); L("arrows  walk, use  (shift: go)", Ink.Dim); L("space   wait and listen", Ink.Dim); L("S smash   C coin   B smoke", Ink.Dim); L("D drop    X look   Z linger", Ink.Dim); L(n.Has(Loot.Hourglass) ? "U turn the glass   ? help" : "? help    Q give up", n.Has(Loot.Hourglass) ? Ink.Gold : Ink.Dim); }
    }
    void Keys()
    {
        string[] l = ["arrows or HJKL   walk, and use what you walk into", "shift + arrow    keep going until something happens", "space            wait. You hear further standing still", "Z                wait until something changes", "S                smash the case next to you (heard 9 tiles)", "C                throw a coin (heard 6 tiles)", "B                smoke, for 5 turns", "D                put a piece down. Guards stop for it", "U                turn the hourglass, if you have it", "X, or the mouse  look at anything", "Tab              pieces and guards, on a narrow screen", "Q                give up for the night", "",
            "♦1 a piece       ♦? plaster copy   oo coins   •  smoke", "≡≡ guards' rota  [] sarcophagus    ╓╖ armour  ╫╫ bones", "♪♫ music box     () globe          }{ moths   ⌂⌂ dolls' house", "°° portrait      ║║ mirror  ▒▒ window  (( whispering spot"];
        if (thin) l = ["Hold an arrow to keep going.", "Wait    hear further, standing still", "Until   wait until something changes", "Smash   a case beside you: 9 tiles", "Coin    throw one: heard 6 tiles", "Smoke   for 5 turns", "Drop    guards stop for a piece", "Look    or tap: what is that?", "List    pieces and guards", "", "♦1 a piece       ♦? plaster copy", "oo coins         •  smoke", "≡≡ guards' rota  [] sarcophagus", "╓╖ armour        ╫╫ bones", "♪♫ music box     () globe", "}{ moths         ⌂⌂ dolls' house", "°° portrait      ║║ mirror", "▒▒ window        (( whispers"];
        int w = Math.Min(66, s.W), x = left + (tw - w) / 2, y = mapY + (thin ? 0 : 1); for (int i = -1; i <= l.Length; i++) { s.Fill(x, y + i + 1, w, 0x1b2438); if (i >= 0 && i < l.Length) s.Text(x + 2, y + i + 1, l[i], Ink.Text); }
    }

    string Describe(int t)
    {
        var l = new List<string>(); foreach (var g in n.Guards) if (g.At == t && n.Know(g) > 0) { string next = g.Mind == Mind.Out ? "" : g.Reach >= 0 ? " Reaching for you." : g.N2 >= 0 ? " About to lunge two tiles." : g.N1 >= 0 ? $" Next step: {new[] { "north", "east", "south", "west" }[Night.FaceTo(g.At, g.N1, 0)]}." : " Standing still next turn."; string tr = g.Trait switch { Trait.Brisk => "Never strolls.", Trait.Dozy => "Sleeps on his feet at each stop.", Trait.Ears => "Sharp ears: hears everything 3 tiles further.", Trait.Lamp => "Has the big torch.", Trait.Whistler => "Whistles, so you always know where he is.", _ => "" }; l.Add($"{char.ToUpperInvariant(g.Name[0]) + g.Name[1..]}, {Doing(g)}. {tr}{next}{(g.NoBatteries ? " No batteries." : "")}"); }
        if (t == n.At) l.Add("You."); if (t == n.Mummy) l.Add("The owner of the Amulet. Every second turn, one step towards you. Any guard who sees this faints, once."); if (t == n.StatueAt && p.FaunAt >= 0) l.Add(n.Faun >= 0 ? "The marble faun. It moves when you can't see it, and it wants its flute." : "A marble faun, playing a real flute, or it was.");
        foreach (var (at, item) in n.Floor) if (at == t) l.Add($"{Lore.Things[(int)p.Cases[item].What]}, on the floor. A guard who sees it will stop for it."); foreach (var (at, w) in p.Picks) if (at == t && !n.Used[t]) l.Add(w switch { Pick.Coins => "Two coins in a wishing well.", Pick.Smoke => "A smoke pellet in the lost property box.", Pick.Copy => "A plaster copy. The next thing you take won't be missed.", _ => "The guards' rota: shows everybody's round." });
        switch (p.Thing[t])
        {
            case Ob.Case: { int c = p.Cases.FindIndex(k => k.At == t); if (n.Shelf[c] == 0) l.Add($"{Lore.Things[(int)p.Cases[c].What]}, {Money(p.Cases[c].Value)}{(p.Cases[c].Wanted ? ", what you came for" : "")}. {Lore.Curse[(int)p.Cases[c].What]}"); else l.Add(n.Shelf[c] == 2 ? "A plaster copy, doing its best." : n.Missed[c] ? "An empty case. They know." : "An empty case. If a torch finds it, there will be trouble."); break; }
            case Ob.Bones: l.Add("Under the skeleton. Stand still here and torches miss you. Guards don't fit."); break; case Ob.Armour: l.Add("Armour. Climb in and you're hidden, if nobody watches you do it. It clanks when you climb out."); break; case Ob.Sarc: l.Add("A sarcophagus. There's another one, and a way between them."); break;
            case Ob.Music: l.Add(n.Used[t] ? "The music box, run down." : "A music box. Wind it, and in 3 turns it plays to everybody within 10 tiles."); break; case Ob.Globe: if (!n.Used[t]) l.Add("A globe, taller than you, on a loose stand. Push it and it rolls until something stops it."); break; case Ob.Moths: l.Add(n.Used[t] ? "An empty moth cabinet." : "Two hundred live moths. Let out, they smother the two nearest torches for 15 turns."); break;
            case Ob.Dolls: l.Add("A dolls' house, the image of this museum. The dolls carry torches."); break; case Ob.Clock: l.Add(n.Used[t] ? "The great clock." : "The great clock. Push the hands on and it strikes at once, for 6 turns. Once a night."); break; case Ob.Whisper: l.Add("The whispering spot. Stand here and you hear every footstep in the building. A noise made here carries 5 tiles further."); break;
            case Ob.Mirror: l.Add("A mirror. You can see round corners in it. So can a torch."); break; case Ob.Portrait: l.Add("A portrait. If it sees you carrying anything, it gasps, and that's heard 8 tiles away."); break; case Ob.Pillar: l.Add("Something large in a tall cabinet. Good to stand behind."); break;
        }
        if (l.Count == 0 && p.Tile[t] != T.Wall) l.Add(p.Tile[t] switch { T.Exit => "A window: the way out.", T.Door => "A swing door. Nobody sees through it, and it slows a chase.", _ => Cap(p.Where(t)) + "." }); if (l.Count == 0) l.Add("A wall.");
        if (p.Tile[t] is T.Floor && p.Thing[t] is Ob.None && n.View[t]) { if (near[t]) l.Add("Be here next turn and you'll be seen."); else if (far[t]) l.Add("Be here next turn and somebody will come to look."); } if (n.Bag.Count > 0 && !n.Has(Loot.Crown) && p.Portraits.Exists(q => q.gaze[t]) && p.Thing[t] != Ob.Portrait) l.Add("A portrait can see this tile."); return string.Join(" ", l);
    }

    // ── afterwards ──
    void Press(Paper.Page g)
    {
        if (s.W < Full) { Clipping(g); return; }
        s.Wipe(Ink.Night); int w = Math.Min(s.W, 78), x = (s.W - w) / 2, body = w - 28; var text = new List<string>(); foreach (var b in g.Body) { if (text.Count > 0) text.Add(""); text.AddRange(Wrap(b, body)); }
        int want = Math.Max(text.Count, 14) + 8, h = Math.Min(s.H - 2, want), y0 = Math.Max(0, (s.H - 2 - h) / 2), room = h - 7; for (int y = 0; y < h; y++) { s.Fill(x, y0 + y, w, Ink.Paper); }
        int yy = y0; void C(string t, int f, bool bold = false) { s.Text(x + Math.Max(0, (w - t.Length) / 2), yy++, t, f, Ink.Paper, bold, w); } if (h > 22) yy++; C(string.Join(" ", g.Name.ToUpperInvariant().ToCharArray()) is var sp && sp.Length < w - 4 ? sp : g.Name.ToUpperInvariant(), Ink.PaperInk); s.Text(x + 2, yy++, new string('─', w - 4), Ink.PaperDim, Ink.Paper); C(g.Head, 0x8a1a10, true); C(g.Sub, Ink.PaperInk); s.Text(x + 2, yy++, new string('─', w - 4), Ink.PaperDim, Ink.Paper);
        int max = y0 + h - 1; while (text.Count > 0 && yy + text.Count > max + 1) { int cut = text.LastIndexOf(""); if (cut < 0) break; text.RemoveRange(cut, text.Count - cut); } int by = yy; foreach (var t in text) if (by <= max) s.Text(x + 3, by++, t, Ink.PaperInk, Ink.Paper);
        int bx = x + w - 22; int ry = yy; s.Text(bx, ry++, "THE NIGHT IN FIGURES", Ink.PaperInk, Ink.Paper, true); ry++; foreach (var (a, b) in g.Box) { s.Text(bx, ry, a, Ink.PaperDim, Ink.Paper); s.Text(bx + 19 - b.Length, ry++, b, Ink.PaperInk, Ink.Paper, true); } s.Text(bx, ry, "Unseen in", Ink.PaperDim, Ink.Paper); string q = $"{p.Par} turns"; s.Text(bx + 19 - q.Length, ry++, q, Ink.PaperInk, Ink.Paper, true); ry++; s.Text(bx, ry++, "Police describe", Ink.PaperDim, Ink.Paper); s.Text(bx, ry++, "the thief as", Ink.PaperDim, Ink.Paper); foreach (var t in Wrap(g.Rank + ".", 20)) s.Text(bx, ry++, t, 0x8a1a10, Ink.Paper, true);
        int ky = Math.Min(s.H - 1, y0 + h + 1), kx = Math.Max(0, (s.W - 74) / 2); foreach (var (k, t) in new[] { ("R", "again"), ("N", "another"), ("V", "watch your night"), ("W", "watch it done properly"), ("Enter", "home") }) { kx = s.Text(kx, ky, k, Ink.Gold, bold: true) + 1; kx = s.Text(kx, ky, t, Ink.Dim) + 3; } s.Show();
    }

    /// The same page for a narrow screen: as many stories as fit, with the figures underneath.
    void Clipping(Paper.Page g)
    {
        s.Wipe(Ink.Night); int w = s.W, y = 0, foot = s.H - 1, figures = foot - 6; for (int i = 0; i < foot; i++) s.Fill(0, i, w, Ink.Paper);
        void C(string t, int f, bool bold = false) { foreach (var l in Wrap(t, w - 2)) s.Text(Math.Max(0, (w - l.Length) / 2), y++, l, f, Ink.Paper, bold); } void Rule() => s.Text(1, y++, new string('─', w - 2), Ink.PaperDim, Ink.Paper);
        C(g.Name.ToUpperInvariant(), Ink.PaperInk); Rule(); C(g.Head, 0x8a1a10, true); C(g.Sub, Ink.PaperInk); Rule();
        foreach (var b in g.Body) { var l = Wrap(b, w - 2); if (y + l.Count > figures) break; foreach (var t in l) s.Text(1, y++, t, Ink.PaperInk, Ink.Paper); y++; }
        y = figures; s.Text(1, y++, new string('─', w - 2), Ink.PaperDim, Ink.Paper); var box = g.Box.Append(("Unseen in", $"{p.Par} turns")).ToList(); int half = w / 2;
        for (int i = 0; i < box.Count; i++) { int x = i % 2 == 0 ? 1 : half + 1, end = i % 2 == 0 ? half - 1 : w - 1; s.Text(x, y + i / 2, box[i].Item1, Ink.PaperDim, Ink.Paper); s.Text(end - box[i].Item2.Length, y + i / 2, box[i].Item2, Ink.PaperInk, Ink.Paper, true); }
        s.Text(half + 1, y + 3, g.Rank + ".", 0x8a1a10, Ink.Paper, true, half - 2); Mid(foot, "R again  N new  V yours  W proper  Enter", Ink.Dim); s.Show();
    }

    async Task Replay(Plan plan, List<Act> acts, string who)
    {
        var (on, op, od, ol) = (n, p, done, log.ToList()); Enter(plan); int i = 0, speed = 2; bool paused = false; int[] ms = [420, 240, 130, 60, 20]; long next = clock.ElapsedMilliseconds + 700; string own = who == "Your night" ? "" : " Never seen once.";
        while (true)
        {
            string line = i >= acts.Count || n.Over != End.None ? $"{who}: {(n.Over == End.Away ? $"out at {Night.Clock(n.Time)}, {n.Time} turns.{own}" : "over.")}  R again, any other key to leave" : $"{who}, turn {n.Time} of {acts.Count}.  Space {(paused ? "goes on" : "pauses")}, arrows change speed, Q leaves";
            void Paint() { s.Wipe(Ink.Night); if (!Cramped()) Museum(line); s.Show(); } bool end = i >= acts.Count || n.Over != End.None;
            Term.Scene(end ? "replayed" : "replay"); Paint(); int wait = end || paused ? 200 : (int)Math.Max(1, next - clock.ElapsedMilliseconds); if (await Term.Stirred(Math.Min(wait, 200)) || Term.Waiting) while (Term.Next(out var k)) { char ch = char.ToLowerInvariant(k.C); if (k.Kind == K.Quit) throw new Quit(); if (k.Kind is K.Hover or K.None) continue; if (ch == 'r' && end) { Enter(plan); i = 0; next = clock.ElapsedMilliseconds + 500; break; } if (end || k.Kind == K.Esc || ch == 'q') { (n, p, done) = (on, op, od); log.Clear(); log.AddRange(ol); return; } if (ch == ' ') paused = !paused; if (k.Kind is K.Right or K.Up) speed = Math.Min(4, speed + 1); if (k.Kind is K.Left or K.Down) speed = Math.Max(0, speed - 1); }
            Fit(); if (!end && !paused && clock.ElapsedMilliseconds >= next && i < acts.Count) { n.Rolled = (-1, -1); n.Go(acts[i++]); foreach (var t in n.Says) Note(t); for (int g = 0; g < n.Guards.Count; g++) if (n.Know(n.Guards[g]) > 0) { heardAt[g] = n.Guards[g].At; heardWhen[g] = n.Time; } n.Danger(near, far); next = clock.ElapsedMilliseconds + ms[speed]; }
        }
    }
}

// ───────────────────────────── Check ─────────────────────────────

/// Robs a lot of museums and checks the promises: every one can be done, and nobody is ever seen on a tile without dots or grabbed without an arrow.
static class Check
{
    public static int Run(int count)
    {
        int lies = 0, ambush = 0, proofs = 0; var watch = Stopwatch.StartNew(); string bad = null;
        for (int grade = 0; grade < 3; grade++)
        {
            var plans = new Plan[count]; int gr = grade; Parallel.For(0, count, i => { plans[i] = Architect.Build("check" + i, gr); var r = new Night(plans[i]) { Quiet = true }; foreach (var a in plans[i].Proof) r.Go(a); if (r.Over == End.Away && r.GotIt && !r.Story.Exists(s => s.What is Ev.Spotted or Ev.Suspected)) Interlocked.Increment(ref proofs); });
            Console.WriteLine($"{Architect.Grades[grade],-13} the accomplice needs {plans.Average(p => p.Par):0} turns ({plans.Min(p => p.Par)} to {plans.Max(p => p.Par)})");
            for (int skill = 0; skill < 4; skill++)
            {
                int k = skill, away = 0, got = 0, clean = 0, nab = 0, dawn = 0, saved = 0, chased = 0; long time = 0, cash = 0; int runs = count * 3;
                Parallel.For(0, runs, i =>
                {
                    var n = new Night(plans[i / 3]) { Quiet = true }; var b = new Bot(k, new Dice((ulong)i * 101 + 7)); var near = new Bits(); var far = new Bits(); int stuck = 0;
                    while (n.Over == End.None && stuck < 30)
                    {
                        n.Danger(near, far); var arrows = new Bits(); foreach (var g in n.Guards) foreach (int t in new[] { g.N1, g.N2, g.Reach }) if (t >= 0) arrows.Add(t); int from = n.At, story = n.Story.Count; var a = b.Next(n); if (!n.Go(a)) { stuck++; if (stuck < 2 || !n.Go(new(Do.Wait))) continue; } else stuck = 0;
                        for (int e = story; e < n.Story.Count; e++) { if (n.Story[e].What is Ev.Spotted or Ev.Suspected && !near[n.At] && !far[n.At] && !n.Armour) { Interlocked.Increment(ref lies); bad = $"{n.P.Seed} {gr} skill {k} run {i} turn {n.Time}"; } if (n.Story[e].What is Ev.Grabbed or Ev.Nabbed && !arrows[n.At] && !arrows[from]) { Interlocked.Increment(ref ambush); bad = $"grab {n.P.Seed} {gr} skill {k} run {i} turn {n.Time}"; } }
                    }
                    if (n.Over == End.Away) Interlocked.Increment(ref away); if (n.Over == End.Away && n.GotIt) { Interlocked.Increment(ref got); if (n.Alarm == 0) Interlocked.Increment(ref clean); if (n.Story.Exists(s => s.What == Ev.Spotted)) Interlocked.Increment(ref saved); } if (n.Over == End.Nabbed) Interlocked.Increment(ref nab); if (n.Over is End.Dawn or End.None) Interlocked.Increment(ref dawn); if (n.Story.Exists(s => s.What == Ev.Spotted)) Interlocked.Increment(ref chased); Interlocked.Add(ref time, n.Time); if (n.Over == End.Away) Interlocked.Add(ref cash, n.Worth);
                });
                string P(int v) => $"{100.0 * v / runs,3:0}%"; Console.WriteLine($"  {new[] { "blunderer", "beginner", "careful", "greedy" }[skill],-10} got the prize {P(got)}   unseen {P(clean)}   after a chase {P(saved)}   nabbed {P(nab)}   dawn {P(dawn)}   chased {P(chased)}   {time / runs} turns   £{cash / runs / 1000}k");
            }
        }
        Console.WriteLine($"\n{proofs} of {count * 3} museums robbed unseen by the accomplice. Seen without dots: {lies}. Grabbed without an arrow: {ambush}. {(bad == null ? "" : "Last: " + bad)}\n{watch.Elapsed.TotalSeconds:0} s"); return lies + ambush == 0 && proofs == count * 3 ? 0 : 1;
    }
}
