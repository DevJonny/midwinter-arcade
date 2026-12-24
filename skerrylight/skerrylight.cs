#!/usr/bin/env dotnet
#:property Nullable=disable
#:property PublishAot=false
#:property InvariantGlobalization=true
#:property AssemblyName=skerrylight
#:property Optimize=true

// SKERRYLIGHT: keep the light for one night.
//
//   dotnet run skerrylight.cs                  title screen
//   dotnet run skerrylight.cs -- gannet-ebb    play a named night (same name, same night)
//   dotnet run skerrylight.cs -- --help        everything else
//
// One file, no packages. Read in this order: Sim (the rules), Renderer (the look),
// Synth (sounds made from scratch), Sound, Term (raw terminal), Game (the loop).
// The browser version (web/) compiles this same file with BROWSER defined and brings its own shell.

using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;

#if BROWSER
return;
#else
return Game.Run(args);
#endif

// ───────────────────────────── small helpers ─────────────────────────────

static class M
{
    public static float Clamp(float v, float a, float b) => v < a ? a : v > b ? b : v;
    public static float Sat(float v) => Clamp(v, 0, 1);
    public static float Lerp(float a, float b, float t) => a + (b - a) * t;
    public static float Smooth(float a, float b, float v) { v = Sat((v - a) / (b - a)); return v * v * (3 - 2 * v); }
    public static float Wrap(float a) { while (a > MathF.PI) a -= MathF.Tau; while (a < -MathF.PI) a += MathF.Tau; return a; }
    public static float Dist(float x, float y, float u, float v) => MathF.Sqrt((x - u) * (x - u) + (y - v) * (y - v));

    static float H(int x, int y)
    {
        unchecked { uint h = (uint)(x * 374761393 + y * 668265263); h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 0xffff) / 65535f; }
    }
    public static float Noise(float x, float y)
    {
        int ix = (int)x, iy = (int)y; if (x < ix) ix--; if (y < iy) iy--;
        float fx = x - ix, fy = y - iy;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        return Lerp(Lerp(H(ix, iy), H(ix + 1, iy), fx), Lerp(H(ix, iy + 1), H(ix + 1, iy + 1), fx), fy);
    }
}

// Own generator, so a night's name means the same night on every machine and .NET version.
class Rng
{
    ulong s;
    public Rng(string seed)
    {
        s = 14695981039346656037;
        foreach (char c in seed) unchecked { s = (s ^ c) * 1099511628211; }
        for (int i = 0; i < 8; i++) Next();
    }
    ulong Next() { unchecked { s += 0x9E3779B97F4A7C15; ulong z = s; z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9; z = (z ^ (z >> 27)) * 0x94D049BB133111EB; return z ^ (z >> 31); } }
    public float F() => (Next() >> 40) / 16777216f;
    public float F(float a, float b) => a + (b - a) * F();
    public int I(int a, int bExclusive) => a + (int)(Next() % (ulong)(bExclusive - a));
    public T Pick<T>(IList<T> l) => l[I(0, l.Count)];
    public void Shuffle<T>(IList<T> l) { for (int i = l.Count - 1; i > 0; i--) { int j = I(0, i + 1); (l[i], l[j]) = (l[j], l[i]); } }
}

// ───────────────────────────── the rules ─────────────────────────────

enum Kind { Smack, Steamer, Ferry, Tender }
enum Ev { Bell, Alarm, Home, Wreck, Horn, Morse, Thunder, Shutter, Douse, FalseLight, Refill, Empty }

record struct Rock(float X, float Y, float R);
record struct Happening(Ev What, float X, float Y, string Text = null);
class LogLine { public string Text; public float T; public int Tone; }   // tone: 0 plain, 1 good, 2 bad, 3 hint

class Ship
{
    public Kind Kind; public string Name; public int Souls;
    public float Arrive, X, Y, Heading, Speed, Turn;
    public float Bearings;          // seconds the crew can still find their own way
    public float Light, Seen = -99, BellIn, Heave, Phase, StateT;
    public float HeardX, HeardY, HeardT = -99;   // where the keeper last had reason to think it was
    public bool Announced, Afloat, Home, Lost, Danger;
    public bool Done => Home || Lost;
}

struct Input { public float? Aim; public float Turn, Focus; public bool Shutter, Horn; }

class Sim
{
    public const float W = 160, H = 80, CoastX = 146, LX = 72, LY = 36, Night = 540, MaxBearings = 7;
    public const int MaxLost = 3;
    const int GW = 160, GH = 80;

    public readonly string Seed;
    public readonly List<Rock> Rocks = new();
    public readonly float[] RockSeen;
    public readonly List<Ship> Ships = new();
    public readonly List<LogLine> Log = new();
    public readonly List<Happening> Events = new();
    public readonly float HarbourY;

    public float T, Aim = -0.5f, AimV, Focus = 0.45f, Oil = 1, Flash, Storm, HornT = -99;
    public bool Open = true, Over, Relieved;
    public int Horns = 3, Lost, SoulsHome, ShipsHome;

    public bool FalseLit; public float FalseX, FalseY, FalseDouse;
    public string MorseText; public float MorseT0; string morsePlain;

    readonly Rng rng;
    readonly float[] cost = new float[GW * GH];
    readonly float[] fog = new float[(GW / 2 + 1) * (GH / 2 + 1)];
    readonly List<(float t, float x, float y, float vx, float vy, float r, float d)> banks = new();
    readonly List<float> falseAt = new();
    readonly float stormA, stormB; float nextBolt;
    readonly Queue<Ship> radio = new();
    int tick; bool hintedDark, warnedOil;

    public Sim(string seed)
    {
        Seed = seed; rng = new Rng(seed);
        do { Rocks.Clear(); HarbourY = rng.F(22, 60); LayRocks(); Chart(); } while (!Navigable());
        RockSeen = new float[Rocks.Count];
        Schedule();
        stormA = rng.F(250, 330); stormB = stormA + rng.F(80, 110); nextBolt = stormA + 4;
        for (int i = 0; i < 9; i++)
        {
            float t = i < 2 ? rng.F(30, 90) : rng.F(80, 430);
            bool left = rng.F() < .5f;
            banks.Add((t, left ? -30 : rng.F(10, 130), left ? rng.F(5, 75) : -28, left ? rng.F(1.1f, 1.8f) : rng.F(-.4f, .5f), left ? rng.F(-.2f, .2f) : rng.F(.7f, 1.1f), rng.F(13, 24), rng.F(.7f, 1)));
        }
        falseAt.Add(rng.F(190, 240)); falseAt.Add(rng.F(380, 430));
        BuildFog();
        Say("Dusk. The lamp is lit and the oil is full.", 0);
    }

    void LayRocks()
    {
        bool Fits(float x, float y, float r) =>
            x > 14 && x < CoastX - 6 && y > 6 && y < H - 5 && M.Dist(x, y, LX, LY + 5) > 13 + r && M.Dist(x, y, CoastX, HarbourY) > 13 + r;
        void Reef(float x, float y, float dir, int n)
        {
            for (int i = 0; i < n; i++)
            {
                float r = rng.F(1.5f, 3.4f);
                if (Fits(x, y, r)) Rocks.Add(new Rock(x, y, r));
                dir += rng.F(-.6f, .6f); x += MathF.Cos(dir) * rng.F(3.2f, 5.2f); y += MathF.Sin(dir) * rng.F(3.2f, 5.2f);
            }
        }
        // The Teeth: a broken wall between the open sea and the harbour.
        float tx = rng.F(108, 120), y0 = rng.F(4, 9);
        while (y0 < H - 6) { int n = rng.I(2, 5); Reef(tx + rng.F(-6, 6), y0, MathF.PI / 2 + rng.F(-.3f, .3f), n); y0 += n * 4.2f + rng.F(7.5f, 10); }
        for (int i = 0; i < 11; i++) Reef(rng.F(20, 104), rng.F(8, H - 7), rng.F(0, MathF.Tau), rng.I(2, 5));
    }

    // Distance-to-harbour for every square of sea, giving rocks a wide berth. Pilots walk downhill on it.
    void Chart()
    {
        Array.Fill(cost, float.MaxValue);
        var step = new float[GW * GH];
        for (int y = 0; y < GH; y++) for (int x = 0; x < GW; x++)
        {
            float clear = 99, px = x + .5f, py = y + .5f;
            foreach (var r in Rocks) clear = MathF.Min(clear, M.Dist(px, py, r.X, r.Y) - r.R);
            clear = MathF.Min(clear, M.Dist(px, py, LX, LY + 5) - 6);
            if (MathF.Abs(py - HarbourY) > 3) clear = MathF.Min(clear, CoastX - px);
            step[y * GW + x] = clear < 1.8f || px > CoastX + 2 ? -1 : 1 + 5 * M.Sat((6 - clear) / 5);
        }
        var q = new PriorityQueue<int, float>();
        int goal = (int)HarbourY * GW + (int)CoastX; cost[goal] = 0; q.Enqueue(goal, 0);
        while (q.TryDequeue(out int c, out float d))
        {
            if (d > cost[c]) continue;
            int cx = c % GW, cy = c / GW;
            for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++)
            {
                int nx = cx + dx, ny = cy + dy;
                if ((dx | dy) == 0 || nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
                int n = ny * GW + nx; if (step[n] < 0) continue;
                float nd = d + step[n] * (dx != 0 && dy != 0 ? 1.414f : 1);
                if (nd < cost[n]) { cost[n] = nd; q.Enqueue(n, nd); }
            }
        }
    }

    bool Navigable()
    {
        if (Rocks.Count < 26) return false;
        for (int y = 3; y < 77; y += 4) if (cost[y * GW + 3] == float.MaxValue) return false;
        for (int x = 3; x < 100; x += 4) if (cost[2 * GW + x] == float.MaxValue || cost[77 * GW + x] == float.MaxValue) return false;
        return true;
    }

    static readonly string[] Names = {
        "Marigold", "Second Wind", "Patient Anne", "Kittiwake", "Old Bess", "Halcyon", "Good Intent", "Wild Thyme", "Perseverance", "Little Auk",
        "Maid of Skye", "Barnacle Jim", "Hesper", "Lost Sock", "Thrift", "Morning Star", "Tern Again", "Aunt Peg", "Speedwell", "Gannet",
        "Saltwife", "Two Brothers", "Cormorant", "Sea Pink", "Never Late", "Evening Primrose", "Dogger Bess", "Fair Isle", "Curlew", "Bonny Jean",
        "Unsinkable II", "Petrel", "Blue Kettle", "Holdfast", "Windfall", "Annie Laurie" };

    void Schedule()
    {
        var names = new List<string>(Names); rng.Shuffle(names);
        float t = 8; int i = 0;
        var tenders = new HashSet<int> { rng.I(5, 8), rng.I(11, 14) };
        var ferries = new HashSet<int> { rng.I(8, 11), rng.I(15, 18) };
        while (t < Night - 42)
        {
            var kind = tenders.Contains(i) ? Kind.Tender : ferries.Contains(i) ? Kind.Ferry : i > 1 && rng.F() < .3f ? Kind.Steamer : Kind.Smack;
            var s = new Ship { Kind = kind, Name = names[i % names.Count], Arrive = t, Phase = rng.F(0, 9), BellIn = rng.F(.5f, 2) };
            (s.Souls, s.Speed, s.Turn) = kind switch
            {
                Kind.Smack => (rng.I(2, 8), rng.F(2.3f, 2.8f), 1.1f),
                Kind.Steamer => (rng.I(12, 25), rng.F(2.5f, 3.0f), .8f),
                Kind.Ferry => (rng.I(45, 90), 2.2f, .6f),
                _ => (rng.I(3, 6), 2.5f, .9f)
            };
            int side = i == 0 ? 0 : rng.I(0, 4);
            (s.X, s.Y) = side switch { 0 or 1 => (2f, rng.F(10, 70)), 2 => (rng.F(12, 96), 2f), _ => (rng.F(12, 96), 78f) };
            s.Heading = MathF.Atan2(HarbourY - s.Y, CoastX - s.X) + rng.F(-.35f, .35f);
            for (int tries = 0; tries < 40 && ClearAhead(s, 26) < 26; tries++)   // nobody arrives already doomed
            {
                if (s.X < 3) s.Y = rng.F(8, 72); else s.X = rng.F(10, 96);
                s.Heading = MathF.Atan2(HarbourY - s.Y, CoastX - s.X) + rng.F(-.35f, .35f);
            }
            Ships.Add(s);
            float gap = M.Lerp(32, 16.5f, M.Smooth(0, 330, t)) * rng.F(.7f, 1.3f);
            if (rng.F() < .22f && i > 2) gap *= .3f;          // now and then two at once
            t += gap; i++;
        }
    }

    public int SoulsExpected { get { int n = 0; foreach (var s in Ships) n += s.Souls; return n; } }
    public float Dawn => M.Smooth(Night - 45, Night, T);
    public float Dusk => 1 - M.Smooth(0, 26, T);
    public string Clock
    {
        get { int m = (20 * 60 + (int)(T / Night * 600)) % 1440; int h = m / 60; return $"{(h % 12 == 0 ? 12 : h % 12)}:{m % 60 / 5 * 5:00} {(h < 12 ? "am" : "pm")}"; }
    }

    public static float Half(float f) => M.Lerp(.30f, .075f, f);
    public static float Reach(float f) => M.Lerp(46, 112, f);
    public bool Lamp => Open && Oil > 0;

    void BuildFog()
    {
        int w = GW / 2 + 1, h = GH / 2 + 1;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++)
        {
            float px = x * 2, py = y * 2, d = 0;
            foreach (var b in banks)
            {
                float a = T - b.t; if (a < 0) continue;
                float q = M.Dist(px, (py - (b.y + b.vy * a)) * 1.35f, b.x + b.vx * a, 0) / b.r;
                if (q < 2) d += b.d * MathF.Exp(-q * q * 1.3f);
            }
            float n = M.Noise(px * .09f - T * .12f, py * .13f) * .65f + M.Noise(px * .23f - T * .2f, py * .3f + 40) * .35f;
            fog[y * w + x] = M.Clamp(d * (.35f + 1.3f * n), 0, 1.2f) * (1 - Dawn);
        }
    }

    public float FogAt(float x, float y)
    {
        int w = GW / 2 + 1; x = M.Clamp(x / 2, 0, GW / 2 - .01f); y = M.Clamp(y / 2, 0, GH / 2 - .01f);
        int ix = (int)x, iy = (int)y; float fx = x - ix, fy = y - iy; int i = iy * w + ix;
        return M.Lerp(M.Lerp(fog[i], fog[i + 1], fx), M.Lerp(fog[i + w], fog[i + w + 1], fx), fy);
    }
    public static float FogGrip(float focus) => M.Lerp(.085f, .026f, focus);    // a narrow beam cuts deeper

    public float LightAt(float x, float y)
    {
        if (!Lamp) return 0;
        float dx = x - LX, dy = y - LY, r = MathF.Sqrt(dx * dx + dy * dy);
        float a = MathF.Abs(M.Wrap(MathF.Atan2(dy, dx) - Aim)) / Half(Focus);
        if (a > 1.6f) return 0;
        float q = r / Reach(Focus), i = MathF.Exp(-a * a * a * a) / (1 + q * q * q * q), od = 0;
        for (int k = 0; k < 20; k++) { float u = (k + .5f) / 20; od += FogAt(LX + dx * u, LY + dy * u); }
        return i * MathF.Exp(-od * r / 20 * FogGrip(Focus));
    }

    public bool Hits(float x, float y, float pad)
    {
        foreach (var r in Rocks) if (M.Dist(x, y, r.X, r.Y) < r.R + pad) return true;
        if (M.Dist(x, y, LX, LY + 5) < 4.5f + pad) return true;
        return x > CoastX - 1 - pad && MathF.Abs(y - HarbourY) > 4.5f;
    }

    public float ClearAhead(Ship s, float max)
    {
        for (float d = 1; d < max; d += 1) if (Hits(s.X + MathF.Cos(s.Heading) * d, s.Y + MathF.Sin(s.Heading) * d, .8f)) return d;
        return max;
    }

    float PilotCourse(Ship s)
    {
        int cx = (int)M.Clamp(s.X, 0, GW - 1), cy = (int)M.Clamp(s.Y, 0, GH - 1);
        for (int k = 0; k < 5; k++)
        {
            int bx = cx, by = cy; float best = cost[cy * GW + cx];
            for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++)
            {
                int nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
                float c = cost[ny * GW + nx]; if (c < best) { best = c; bx = nx; by = ny; }
            }
            cx = bx; cy = by;
        }
        return MathF.Atan2(cy + .5f - s.Y, cx + .5f - s.X);
    }

    static readonly Dictionary<char, string> Code = new() { ['N'] = "-.", ['E'] = ".", ['S'] = "...", ['W'] = ".--" };
    public const float Dot = .13f;
    static readonly string[] Points = { "E", "SE", "S", "SW", "W", "NW", "N", "NE" };
    static readonly string[] PointNames = { "east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east" };
    static int PointOf(float x, float y) => ((int)MathF.Round(MathF.Atan2(y - LY, x - LX) / (MathF.PI / 4)) + 8) % 8;
    public static string ToMorse(string s) { var b = new StringBuilder(); foreach (char c in s) { if (b.Length > 0) b.Append(' '); b.Append(Code[c]); } return b.ToString(); }
    public static float MorseLength(string m) { float t = 0; foreach (char c in m) t += c == '.' ? 2 : c == '-' ? 4 : 2; return t * Dot; }
    public string MorsePlain => morsePlain;

    public void Say(string text, int tone) { Log.Add(new LogLine { Text = text, T = T, Tone = tone }); if (Log.Count > 60) Log.RemoveAt(0); }

    public void Step(float dt, in Input inp)
    {
        if (Over) return;
        T += dt; tick++;
        Lampwork(dt, inp); Weather(dt); Radio(); Wreckers(dt);
        foreach (var s in Ships) if (!s.Done) { if (s.Afloat) Sail(s, dt); else if (T >= s.Arrive) s.Afloat = true; }
        if (tick % 4 == 0) for (int i = 0; i < Rocks.Count; i++) if (LightAt(Rocks[i].X, Rocks[i].Y) > .2f || Flash > .6f) RockSeen[i] = 1;

        if (Lost >= MaxLost) { Over = Relieved = true; }
        else if (T >= Night)
        {
            Over = true;
            foreach (var s in Ships) if (!s.Done) { s.Home = true; s.StateT = T; ShipsHome++; SoulsHome += s.Souls; }
        }
    }

    void Lampwork(float dt, in Input inp)
    {
        float want = inp.Aim is float a ? M.Clamp(M.Wrap(a - Aim) * 7, -2.4f, 2.4f) : inp.Turn * 1.7f;
        AimV += M.Clamp(want - AimV, -14 * dt, 14 * dt);
        Aim = M.Wrap(Aim + AimV * dt);
        Focus = M.Sat(Focus + inp.Focus);
        if (inp.Shutter && Oil > 0)
        {
            Open = !Open; Events.Add(new(Ev.Shutter, LX, LY));
            if (!Open && !hintedDark) { hintedDark = true; Say("Shutter closed. Oil keeps, and the dark listens back.", 0); }
        }
        if (inp.Horn && Horns > 0 && T - HornT > 3)
        {
            Horns--; HornT = T; Events.Add(new(Ev.Horn, LX, LY));
            Say(Horns == 0 ? "The last of the steam. Every ship heaves to and answers." : "The horn. Every ship heaves to and answers.", 0);
            foreach (var s in Ships) if (s.Afloat && !s.Done) { s.Heave = 8; s.BellIn = .6f + M.Dist(s.X, s.Y, LX, LY) / 60; }
        }
        if (Lamp)
        {
            Oil = MathF.Max(0, Oil - dt / (Night * .555f));
            if (Oil < .2f && !warnedOil) { warnedOil = true; Say("The oil is low. Close the shutter when you can.", 2); }
            if (Oil == 0) { Events.Add(new(Ev.Empty, LX, LY)); Say("The lamp gutters and goes out.", 2); }
        }
    }

    void Weather(float dt)
    {
        if (tick % 4 == 0) BuildFog();
        Storm = M.Smooth(stormA, stormA + 15, T) * (1 - M.Smooth(stormB - 12, stormB, T));
        Flash = MathF.Max(0, Flash - dt * 1.5f);
        if (T > nextBolt && T < stormB)
        {
            if (nextBolt < stormA + 5) Say("The storm is here. Lightning shows you everything, for a moment.", 0);
            nextBolt = T + rng.F(8, 15); Flash = 1; Events.Add(new(Ev.Thunder, rng.F(0, W), 0));
            foreach (var s in Ships) if (s.Afloat && !s.Done) { s.Bearings = MathF.Max(s.Bearings, 1.5f); s.Seen = T; }
        }
    }

    void Radio()
    {
        foreach (var s in Ships) if (!s.Announced && T > s.Arrive - 5) { s.Announced = true; radio.Enqueue(s); }
        if (radio.Count > 0 && (MorseText == null || T > MorseT0 + MorseLength(MorseText) + 2.5f))
        {
            var s = radio.Dequeue(); int p = PointOf(s.X, s.Y);
            MorseText = ToMorse(Points[p]); MorseT0 = T;
            string what = s.Kind switch { Kind.Smack => "a fishing boat", Kind.Steamer => "a steamer", Kind.Ferry => $"the ferry, {s.Souls} aboard", _ => "the oil tender" };
            morsePlain = $"{Points[p]}: {what}, {PointNames[p]}";
            Events.Add(new(Ev.Morse, s.X, s.Y, MorseText));
        }
    }

    void Wreckers(float dt)
    {
        if (falseAt.Count > 0 && T > falseAt[0] && !FalseLit)
        {
            falseAt.RemoveAt(0);
            var spots = Rocks.FindAll(r => r.X > 40 && r.X < 125 && M.Dist(r.X, r.Y, LX, LY) > 24);
            if (spots.Count == 0) return;
            var k = rng.Pick(spots); FalseX = k.X; FalseY = k.Y - k.R * .5f; FalseLit = true; FalseDouse = 0;
            Events.Add(new(Ev.FalseLight, FalseX, FalseY)); Say("A lamp on the rocks, where no lamp should be. Shine on it.", 2);
        }
        if (!FalseLit) return;
        if (LightAt(FalseX, FalseY) > .22f) FalseDouse += dt / 2.2f;
        if (FalseDouse >= 1 || Dawn > .3f) { FalseLit = false; Events.Add(new(Ev.Douse, FalseX, FalseY)); Say("The wreckers scatter. Their lamp goes out.", 1); }
    }

    void Sail(Ship s, float dt)
    {
        s.Light = LightAt(s.X, s.Y);
        if (s.Light > .22f)
        {
            if (s.Bearings <= 0 && T - s.Seen > 20 && s.Kind == Kind.Tender) Say($"The {s.Name}, with oil for the lamp.", 0);
            s.Bearings = MathF.Min(MaxBearings, s.Bearings + dt * 5.5f); s.Seen = T;
        }
        else s.Bearings = MathF.Max(0, s.Bearings - dt);
        if (Dawn > .35f) s.Bearings = 3;

        float speed = s.Speed;
        if (s.Bearings > 0)
        {
            float d = M.Wrap(PilotCourse(s) - s.Heading);
            s.Heading = M.Wrap(s.Heading + M.Clamp(d * 3, -s.Turn, s.Turn) * dt);
            speed *= MathF.Max(.15f, MathF.Cos(M.Clamp(d, -1.5f, 1.5f)));
        }
        else
        {
            // Blind: hold the last course, more or less.
            float w = .07f * MathF.Sin(T * .31f + s.Phase) + .10f * Storm * MathF.Sin(T * .9f + s.Phase * 2);
            if (FalseLit && M.Dist(s.X, s.Y, FalseX, FalseY) < 65) w = M.Clamp(M.Wrap(MathF.Atan2(FalseY - s.Y, FalseX - s.X) - s.Heading), -.35f, .35f);
            if (s.X < 5 && MathF.Cos(s.Heading) < 0 || s.Y < 4 && MathF.Sin(s.Heading) < 0 || s.Y > H - 4 && MathF.Sin(s.Heading) > 0)
                w = M.Clamp(M.Wrap(MathF.Atan2(H / 2 - s.Y, W / 2 - s.X) - s.Heading), -.8f, .8f);
            s.Heading = M.Wrap(s.Heading + w * dt);
            speed *= .85f;
        }
        if (s.Heave > 0) { s.Heave -= dt; speed *= .04f; }
        s.X += MathF.Cos(s.Heading) * speed * dt; s.Y += MathF.Sin(s.Heading) * speed * dt;

        s.Danger = s.Bearings <= 0 && ClearAhead(s, 14) < 14;
        s.BellIn -= dt * (s.Danger ? 2.2f : 1);
        if (s.BellIn <= 0) { s.BellIn = 4.4f; 
            // Sound carries oddly over water: a blind ship's bell is only roughly where you hear it.
            float off = s.Bearings > 0 ? 0 : 2.6f;
            s.HeardX = s.X + rng.F(-off, off); s.HeardY = s.Y + rng.F(-off, off); s.HeardT = T;
            Events.Add(new(s.Danger ? Ev.Alarm : Ev.Bell, s.HeardX, s.HeardY));
        }
        if (s.Bearings > 0) { s.HeardX = s.X; s.HeardY = s.Y; s.HeardT = T; }

        if (M.Dist(s.X, s.Y, CoastX + 1, HarbourY) < 4.5f)
        {
            s.Home = true; s.StateT = T; ShipsHome++; SoulsHome += s.Souls;
            Events.Add(new(Ev.Home, s.X, s.Y)); Say($"The {s.Name} is home. {s.Souls} souls.", 1);
            if (s.Kind == Kind.Tender) { Oil = MathF.Min(1, Oil + .25f); warnedOil = Oil < .2f; Events.Add(new(Ev.Refill, LX, LY)); Say($"Oil from the {s.Name}. The lamp drinks deep.", 1); }
        }
        else if (Hits(s.X, s.Y, .4f))
        {
            s.Lost = true; s.StateT = T; Lost++;
            Events.Add(new(Ev.Wreck, s.X, s.Y)); Say($"The {s.Name} is on the rocks. {s.Souls} souls.", 2);
        }
    }
}

// Plays the game by the same rules as you. Used for --demo and to check that nights are fair.
class Mate
{
    Ship on; float wait; readonly float reaction;
    readonly bool green;
    public Mate(float reaction = .35f, bool green = false) { this.reaction = reaction; this.green = green; }
    public Input Think(Sim s, float dt)
    {
        var inp = new Input(); wait -= dt;
        Ship best = null; float worst = 1e9f;
        foreach (var k in s.Ships)
        {
            if (!k.Afloat || k.Done || k.HeardT < 0) continue;   // it only knows what you could know
            float u = k.Bearings + s.ClearAhead(k, 30) / k.Speed * .6f + M.Dist(k.X, k.Y, Sim.LX, Sim.LY) * .02f - (k.Kind == Kind.Tender ? 1 : 0) - (k == on ? 1.5f : 0);
            if (k == on && k.Bearings > Sim.MaxBearings - .4f) u += 6;
            if (u < worst) { worst = u; best = k; }
        }
        if (wait <= 0 && best != on) { on = best; wait = reaction; }
        float tx = Sim.LX + 20, ty = Sim.LY; bool want = false;
        if (s.FalseLit && worst > 5) { tx = s.FalseX; ty = s.FalseY; want = true; }
        else if (on != null && !on.Done) { tx = on.HeardX; ty = on.HeardY; want = on.Bearings < Sim.MaxBearings - .8f; }
        float r = M.Dist(tx, ty, Sim.LX, Sim.LY);
        if (on != null || want) inp.Aim = MathF.Atan2(ty - Sim.LY, tx - Sim.LX);
        inp.Focus = M.Clamp(M.Sat((r - 22) / 55) - s.Focus, -dt, dt);
        if (want != s.Open && wait <= 0) { inp.Shutter = true; wait = reaction * .6f; }
        if (s.Horns > 0 && s.T - s.HornT > 12)
        {
            int danger = 0; foreach (var k in s.Ships) if (k.Afloat && !k.Done && k.Danger && s.ClearAhead(k, 14) < 6) danger++;
            if (danger >= 2) inp.Horn = true;
        }
        if (green) { inp.Focus = 0; inp.Horn = false; if (inp.Aim is float a) inp.Aim = a + .12f * MathF.Sin(s.T * 1.3f); }   // a first night on the job
        return inp;
    }
}

// ───────────────────────────── the look ─────────────────────────────

class Renderer
{
    public int Cols, Rows, PW, PH, SkyPx; public float Sc, OffX;
    float[] R, G, B;                 // one entry per half-character pixel
    char[] ch = []; int[] fg = [];             // text laid over the picture
    ulong[] prev; char[] prevCh;
    readonly bool full; readonly byte[] lut;
    readonly StringBuilder o = new();
    const int Rays = 1440, Steps = 128;
    readonly float[] ray = new float[Rays * Steps];
    float[] angle, radius;                                   // each pixel as seen from the lamp
    Sim mapped; readonly byte[] near = new byte[160 * 80];   // per square of sea: 1 near a rock, 2 on one
    readonly List<(float x, float y, float t, Ev kind)> rings = new();
    readonly bool eve;
    public List<(float x, float y, string text, int rgb)> Labels;     // set this to receive ship names instead of having them laid on the grid

    public Renderer(bool fullColour, DateTime today) { full = fullColour; eve = today is { Month: 12, Day: 24 }; if (!full) lut = BuildLut(); }

    public void Resize(int cols, int rows)
    {
        Cols = cols; Rows = rows;
        ch = new char[cols * rows]; fg = new int[cols * rows]; prev = new ulong[cols * rows]; prevCh = new char[cols * rows];
        Invalidate(); ResizePixels(cols, Math.Max(2, (rows - 3) * 2));
    }
    public void ResizePixels(int w, int h)
    {
        PW = w; PH = h;
        Sc = MathF.Min(PW / 160f, PH / 94f); SkyPx = PH - (int)(80 * Sc); OffX = MathF.Max(0, (PW - 160 * Sc) * .5f);
        R = new float[PW * PH]; G = new float[PW * PH]; B = new float[PW * PH];
        angle = new float[PW * PH]; radius = new float[PW * PH];
        for (int y = 0; y < PH; y++) for (int x = 0; x < PW; x++)
        {
            float dx = WX(x + .5f) - Sim.LX, dy = WY(y + .5f) - Sim.LY; angle[y * PW + x] = MathF.Atan2(dy, dx); radius[y * PW + x] = MathF.Sqrt(dx * dx + dy * dy);
        }
    }
    public void Invalidate() { Array.Fill(prev, ulong.MaxValue); }

    public float WX(float px) => (px - OffX) / Sc;
    public float WY(float py) => (py - SkyPx) / Sc;
    float SX(float x) => x * Sc + OffX;
    float SY(float y) => y * Sc + SkyPx;

    void Add(int x, int y, float r, float g, float b, float k = 1)
    {
        if ((uint)x >= PW || (uint)y >= PH) return; int i = y * PW + x; R[i] += r * k; G[i] += g * k; B[i] += b * k;
    }
    void Put(int x, int y, float r, float g, float b, float a = 1)
    {
        if ((uint)x >= PW || (uint)y >= PH) return; int i = y * PW + x;
        R[i] = M.Lerp(R[i], r, a); G[i] = M.Lerp(G[i], g, a); B[i] = M.Lerp(B[i], b, a);
    }
    void Glow(float cx, float cy, float rad, float r, float g, float b, float k)
    {
        for (int y = (int)(cy - rad); y <= cy + rad; y++) for (int x = (int)(cx - rad); x <= cx + rad; x++)
        {
            float d = M.Dist(x, y, cx, cy) / rad; if (d < 1) Add(x, y, r, g, b, k * (1 - d) * (1 - d));
        }
    }

    public void Text(int x, int y, string s, int rgb)
    {
        if ((uint)y >= Rows) return;
        foreach (char c in s) { if ((uint)x < Cols) { ch[y * Cols + x] = c; fg[y * Cols + x] = rgb; } x++; }
    }
    bool Taken(int x, int y, int n) { if (y < 0 || y >= Rows) return true; for (int i = Math.Max(0, x - 1); i <= x + n && i < Cols; i++) if (ch[y * Cols + i] != 0) return true; return false; }
    public void Centre(int y, string s, int rgb) => Text((Cols - s.Length) / 2, y, s, rgb);
    public static int Rgb(float r, float g, float b) => ((int)M.Clamp(r, 0, 255) << 16) | ((int)M.Clamp(g, 0, 255) << 8) | (int)M.Clamp(b, 0, 255);
    public static int Fade(int c, float k) => Rgb((c >> 16 & 255) * k, (c >> 8 & 255) * k, (c & 255) * k);
    public void Dim(float k) { for (int i = 0; i < R.Length; i++) { R[i] *= k; G[i] *= k; B[i] *= k; } }

    public void Ring(Happening h, float t)
    {
        if (h.What is Ev.Bell or Ev.Alarm or Ev.Horn or Ev.Wreck or Ev.Home or Ev.Douse) rings.Add((h.X, h.Y, t, h.What));
    }
    public void Clear() => rings.Clear();

    void MapRocks(Sim s)
    {
        if (mapped == s) return; mapped = s; Array.Clear(near);
        for (int y = 0; y < 80; y++) for (int x = 0; x < 160; x++) foreach (var r in s.Rocks)
        {
            float d = M.Dist(x + .5f, y + .5f, r.X, r.Y); if (d < r.R * .72f) near[y * 160 + x] = 2; else if (d < r.R + 3.2f && near[y * 160 + x] == 0) near[y * 160 + x] = 1;
        }
    }
    byte Near(float x, float y) => x >= 0 && y >= 0 && x < 160 && y < 80 ? near[(int)y * 160 + (int)x] : (byte)0;

    // Light is walked outward from the lamp once per ray, losing strength to fog and to the rocks in its way.
    void CastBeam(Sim s)
    {
        if (!s.Lamp) return;
        float half = Sim.Half(s.Focus), reach = Sim.Reach(s.Focus), grip = Sim.FogGrip(s.Focus);
        int span = (int)(half * 1.7f / MathF.Tau * Rays) + 2, mid = (int)(s.Aim / MathF.Tau * Rays);
        for (int k = -span; k <= span; k++)
        {
            int a = ((mid + k) % Rays + Rays) % Rays; float ang = a * MathF.Tau / Rays, c = MathF.Cos(ang), sn = MathF.Sin(ang);
            float off = MathF.Abs(M.Wrap(ang - s.Aim)) / half, edge = MathF.Exp(-off * off * off * off), od = 0, shade = 0;
            for (int i = 0; i < Steps; i++)
            {
                float x = Sim.LX + c * i, y = Sim.LY + sn * i, q = i / reach;
                od += s.FogAt(x, y) * grip;
                shade = MathF.Max(0, shade - .07f);
                if (Near(x, y) == 2) shade = .75f;
                ray[a * Steps + i] = edge / (1 + q * q * q * q) * MathF.Exp(-od) * (1 - shade);
            }
        }
    }

    float Beam(Sim s, float x, float y, float halfCut)
    {
        float dx = x - Sim.LX, dy = y - Sim.LY, r = MathF.Sqrt(dx * dx + dy * dy); if (r >= Steps - 2) return 0;
        return BeamAt(s, MathF.Atan2(dy, dx), r, halfCut);
    }
    float BeamAt(Sim s, float a, float r, float halfCut)
    {
        float off = MathF.Abs(a - s.Aim); if (off > MathF.PI) off = MathF.Tau - off; if (off > halfCut || r >= Steps - 2) return 0;
        float fa = (a / MathF.Tau + 1) % 1 * Rays; int ia = (int)fa, ib = (ia + 1) % Rays, ir = (int)r; fa -= ia; r -= ir; ia %= Rays;
        return M.Lerp(M.Lerp(ray[ia * Steps + ir], ray[ia * Steps + ir + 1], r), M.Lerp(ray[ib * Steps + ir], ray[ib * Steps + ir + 1], r), fa);
    }

    public void Scene(Sim s, float t, bool title = false)
    {
        Array.Clear(ch);
        MapRocks(s); CastBeam(s);
        Sky(s, t);
        Sea(s, t);
        Coast(s, t);
        Tower(s, t);
        if (!title) { Lights(s, t); Boats(s, t); }
        Rings(t);
        if (s.Storm > .05f)
        {
            var rain = new Random((int)(t * 20));
            for (int i = 0; i < PW * PH / 45 * s.Storm; i++) { int x = rain.Next(PW), y = rain.Next(PH); Add(x, y, 16, 20, 28); Add(x, y + 1, 9, 12, 18); }
        }
    }

    void Sky(Sim s, float t)
    {
        float dawn = s.Dawn, dusk = s.Dusk, cloud = M.Sat(s.Storm + .15f), n = s.T / Sim.Night;
        float mx = M.Lerp(.08f, .90f, n) * PW, my = SkyPx * (.92f - .62f * MathF.Sin(MathF.PI * M.Sat(n * .92f + .05f))), mr = MathF.Max(2.1f, 3.4f * Sc);
        for (int y = 0; y < SkyPx; y++)
        {
            float v = (y + .5f) / SkyPx;
            for (int x = 0; x < PW; x++)
            {
                float r = M.Lerp(5, 13, v), g = M.Lerp(7, 19, v), b = M.Lerp(20, 38, v), u = x / (float)PW;
                float east = dawn * v * (.4f + u), west = dusk * v * (1.3f - u);
                r += 60 * dawn + 190 * east * v + 110 * west; g += 75 * dawn + 100 * east + 45 * west; b += 105 * dawn + 40 * east + 50 * west;
                float c = M.Noise(x * .055f / Sc - t * .05f, y * .16f / Sc + 7) * .6f + M.Noise(x * .15f / Sc - t * .09f, y * .4f / Sc) * .4f;
                c = M.Smooth(.62f - cloud * .35f, .95f, c);
                uint h = unchecked((uint)(x * 7919 + y * 104729) * 2654435761); h ^= h >> 15;
                if (h % 61 == 0) { float k = (40 + h / 61 % 150) * (.65f + .35f * MathF.Sin(t * (1 + h % 5) * .7f + h % 97)) * (1 - c) * (1 - dawn) * (1 - dusk * .8f); r += k * .85f; g += k * .92f; b += k; }
                float d = M.Dist(x, y, mx, my);
                { float k = 26 * MathF.Exp(-MathF.Max(0, d - mr) / (5 * Sc + 2)) * (1 - dawn); r += k; g += k; b += k * .85f; }
                if (d < mr + .7f)
                {
                    float k = M.Sat(mr + .5f - d) * (1 - dawn * .7f), crater = M.Noise(x * .9f / Sc - (int)mx, y * .9f / Sc + 3) * 45;
                    r = M.Lerp(r, 236 - crater, k); g = M.Lerp(g, 232 - crater, k); b = M.Lerp(b, 208 - crater, k);
                }
                float cl = 16 + 60 * dawn + 170 * s.Flash; r = M.Lerp(r, cl, c * .75f); g = M.Lerp(g, cl * 1.08f, c * .75f); b = M.Lerp(b, cl * 1.35f, c * .75f);
                r += 70 * s.Flash; g += 75 * s.Flash; b += 95 * s.Flash;
                int i = y * PW + x; R[i] = r; G[i] = g; B[i] = b;
            }
        }
        if (eve) Passing(s, t, mx, my);
    }

    void Passing(Sim s, float t, float mx, float my)
    {
        float a = (s.T - 236) / 17; if (a < 0 || a > 1) return;
        float x0 = mx + (a - .5f) * PW * 1.15f, y0 = my - MathF.Sin(a * MathF.PI) * 1.2f + 1.2f;
        for (int i = 0; i < 14; i++)
        {
            if (i is 3 or 5 or 7 or 9 or 11) continue;
            int x = (int)(x0 + 6 - i), y = (int)MathF.Round(y0 + MathF.Sin(i * .5f - t * 5) * .5f);
            bool on = M.Dist(x, y, mx, my) < 3.4f * Sc + .5f; float v = on ? 10 : 74;
            if (i == 0) Put(x, y, 235, 50, 40); else Put(x, y, v, v * .85f, v * .7f);
            if (i >= 12) Put(x, y - 1, v, v * .85f, v * .7f);
        }
        for (int i = 0; i < 16; i++) { float d = i * 1.7f + t * 9 % 1.7f; Add((int)(x0 - 9 - d), (int)(y0 + M.Noise(i * 3.1f, t * 2) * 3 - 1), 90, 78, 40, (1 - i / 16f) * .8f * M.Noise(i * 7, t * 6)); }
    }

    void Sea(Sim s, float t)
    {
        float dawn = s.Dawn, dusk = s.Dusk, amb = .055f + .62f * dawn + .30f * dusk + 1.0f * s.Flash * s.Flash;
        float cut = Sim.Half(s.Focus) * 1.6f, wind = 1 + s.Storm * 1.6f, mx = M.Lerp(.08f, .90f, s.T / Sim.Night) * PW;
        for (int py = SkyPx; py < PH; py++)
        {
            float y = WY(py + .5f), depth = y / 80;
            for (int px = 0; px < PW; px++)
            {
                float x = WX(px + .5f);
                float wv = M.Noise(x * .22f + t * .35f * wind, y * .75f - t * .22f) * .6f + M.Noise(x * .6f - t * .5f, y * 1.5f + t * .4f * wind) * .4f;
                float crest = M.Smooth(.66f - s.Storm * .08f, .86f, wv);
                float r = 24 + 26 * wv + 120 * crest, g = 62 + 48 * wv + 125 * crest, b = 88 + 52 * wv + 110 * crest;

                float rockness = 0, memory = 0;
                if (Near(x, y) != 0) for (int i = 0; i < s.Rocks.Count; i++)
                {
                    var k = s.Rocks[i]; float dx = x - k.X, dy = y - k.Y, rr = k.R + 2.4f; if (dx * dx + dy * dy > rr * rr) continue;
                    float d = MathF.Sqrt(dx * dx + dy * dy) - k.R * (.82f + .36f * M.Noise(x * .8f + i, y * .8f));
                    if (d < 0) { rockness = 1; float hgt = M.Sat(-d / k.R), n = M.Noise(x * 1.3f, y * 1.3f + i); r = 88 + 60 * hgt + 40 * n; g = 80 + 52 * hgt + 36 * n; b = 72 + 44 * hgt + 34 * n; if (dy > 0) { r *= .72f; g *= .72f; b *= .75f; } }
                    else if (rockness == 0) { float f = M.Sat(1 - d / 1.9f) * (.55f + .45f * MathF.Sin(t * 1.7f + i + d * 2)); r = M.Lerp(r, 225, f); g = M.Lerp(g, 238, f); b = M.Lerp(b, 240, f); }
                    if (s.RockSeen[i] > 0) memory = MathF.Max(memory, d < 0 ? 1 : M.Sat(1 - d) * .35f);
                }

                float beam = s.Lamp ? BeamAt(s, angle[py * PW + px], radius[py * PW + px], cut) : 0, fog = s.FogAt(x, y);
                float a = amb * (1.05f - .25f * depth);
                float lr = a * .62f + beam * 1.9f, lg = a * .82f + beam * 1.12f, lb = a * 1.15f + beam * .66f;
                r = r * lr + 3; g = g * lg + 6; b = b * lb + 13;
                float haze = beam * (40 + 110 * fog), veil = fog * (7 + 60 * dawn + 30 * dusk + 80 * s.Flash);
                r = r * (1 - .35f * M.Sat(fog)) + haze + veil * .8f; g = g * (1 - .35f * M.Sat(fog)) + haze * .87f + veil * .95f; b = b * (1 - .35f * M.Sat(fog)) + haze * .60f + veil * 1.15f;
                if (memory > 0) { r += 17 * memory; g += 21 * memory; b += 27 * memory; }
                float path = depth > .9f ? 0 : MathF.Exp(-MathF.Abs(px - mx) / (3 + depth * 22 * Sc)) * (1 - depth) * M.Smooth(.52f, .7f, wv) * (1 - dawn) * (1 - s.Storm);
                r += 42 * path; g += 44 * path; b += 42 * path;
                int j = py * PW + px; R[j] = r; G[j] = g; B[j] = b;
            }
        }
        // a soft horizon
        if (SkyPx > 0) for (int x = 0; x < PW; x++) { int i = SkyPx * PW + x, u = i - PW; R[i] = (R[i] + R[u]) / 2; G[i] = (G[i] + G[u]) / 2; B[i] = (B[i] + B[u]) / 2; }
    }

    void Coast(Sim s, float t)
    {
        float cut = Sim.Half(s.Focus) * 1.6f, amb = .10f + .75f * s.Dawn + .4f * s.Dusk + .9f * s.Flash;
        int from = (int)SX(Sim.CoastX - 3);
        for (int py = SkyPx; py < PH; py++) for (int px = Math.Max(0, from); px < PW; px++)
        {
            float x = WX(px + .5f), y = WY(py + .5f), gap = MathF.Abs(y - s.HarbourY);
            float edge = Sim.CoastX + (M.Noise(y * .25f, 9) - .5f) * 4 + (gap < 5 ? 9 : 0);
            float beam = s.Lamp ? BeamAt(s, angle[py * PW + px], radius[py * PW + px], cut) : 0;
            if (gap is > 4 and < 6 && x > Sim.CoastX - 2 && x < edge + 9) { float q = amb + beam; Put(px, py, 120 * q, 112 * q, 100 * q); continue; }
            if (x < edge) continue;
            float n = M.Noise(x * .5f, y * .5f), k = amb + beam * .9f;
            Put(px, py, (62 + 40 * n) * k, (72 + 38 * n) * k, (58 + 24 * n) * k * 1.1f);
        }
        // The town. A window for every ship that made it.
        int unit = Math.Max(1, (int)(Sc * 1.2f)), lit = 0, x0 = (int)SX(Sim.CoastX + 4), hy = (int)SY(s.HarbourY);
        for (int i = 0; i < 30; i++)
        {
            int side = i % 2 == 0 ? -1 : 1, row = i / 2, hx = x0 + (row % 3) * 4 * unit, y = hy + side * ((int)(9 * Sc) + row / 3 * 4 * unit + (row % 3) * unit);
            if (y < SkyPx + 3 * unit || y > PH - 2) continue;
            float k = amb + .10f, tone = .8f + .3f * M.Noise(i * 3.3f, 1);
            for (int a = 0; a < 3 * unit; a++) for (int b = 0; b < 2 * unit; b++) Put(hx + a, y - b, 88 * k * tone, 82 * k * tone, 84 * k * tone);
            for (int a = 0; a < 3 * unit; a++) Put(hx + a, y - 2 * unit, 92 * k, 52 * k, 44 * k);
            if (lit++ < s.ShipsHome)
            {
                float f = .85f + .15f * M.Noise(t * 2, i * 5);
                for (int a = 0; a < unit; a++) for (int b = 0; b < unit; b++) Put(hx + unit + a, y - b, 255 * f, 196 * f, 96 * f);
                Glow(hx + unit * 1.5f, y, 3 + 2 * Sc, 70, 44, 14, f);
            }
        }
        int qx = (int)SX(Sim.CoastX - 1);
        float blink = .6f + .4f * MathF.Sin(t * 2.2f);
        int top = (int)SY(s.HarbourY - 5), bot = (int)SY(s.HarbourY + 5);
        Put(qx, top, 230 * blink, 50, 40); Glow(qx, top, 3, 60, 10, 8, blink); Put(qx, bot, 50, 220 * blink, 90); Glow(qx, bot, 3, 8, 55, 20, blink);
    }

    void Tower(Sim s, float t)
    {
        float amb = .22f + .7f * s.Dawn + .4f * s.Dusk + .8f * s.Flash;
        for (int py = (int)SY(35); py <= SY(47); py++) for (int px = (int)SX(64); px <= SX(80); px++)
        {
            float x = WX(px + .5f), y = WY(py + .5f), dx = x - Sim.LX, dy = (y - Sim.LY - 6) * 1.5f;
            float d = MathF.Sqrt(dx * dx + dy * dy) - 5.2f * (.85f + .3f * M.Noise(x * .7f, y * .7f)); if (d > 1.2f) continue;
            float n = M.Noise(x * 1.2f, y * 1.2f), glow = s.Lamp ? .22f : 0;
            if (d > 0) Put(px, py, 120 * amb, 140 * amb, 150 * amb, .55f + .3f * MathF.Sin(t * 1.5f + x));
            else Put(px, py, (70 + 50 * n) * (amb + glow), (72 + 46 * n) * (amb + glow * .8f), (66 + 40 * n) * (amb + glow * .5f));
        }
        int cx = (int)SX(Sim.LX), ty = (int)SY(Sim.LY), h = Math.Max(4, (int)(7 * Sc)), w = Math.Max(1, (int)(1.2f * Sc));
        for (int y = 1; y <= h; y++) for (int x = -w; x <= w; x++)
        {
            bool red = (y - 1) * 4 / h % 2 == 1; float side = x > 0 ? .7f : 1, k = (amb + .12f) * side;
            Put(cx + x, ty + y, (red ? 190 : 225) * k, (red ? 52 : 220) * k, (red ? 44 : 205) * k);
        }
        for (int x = -w; x <= w; x++) Put(cx + x, ty - 1, 60 * amb + 14, 40 * amb + 12, 38 * amb + 14);
        if (s.Lamp) { float f = .92f + .08f * MathF.Sin(t * 13) * MathF.Sin(t * 7); Glow(cx, ty, 4 + 7 * Sc, 150, 112, 52, f); Put(cx, ty, 255, 244, 205); for (int x = 1; x <= w; x++) { Put(cx + x, ty, 255, 214, 140); Put(cx - x, ty, 255, 214, 140); } }
        else { float e = s.Oil > 0 ? 1 : .25f; Put(cx, ty, 130 * e, 52 * e, 24 * e); }
    }

    void Lights(Sim s, float t)
    {
        if (!s.FalseLit) return;
        float f = (.7f + .3f * M.Noise(t * 5, 3)) * (1 - s.FalseDouse * .7f), x = SX(s.FalseX), y = SY(s.FalseY);
        Glow(x, y, 4 + 5 * Sc, 150, 62, 20, f); Put((int)x, (int)y, 255 * f, 140 * f, 50 * f);
    }

    static readonly string[] SmackArt = { "..s..", ".ss..", ".sss.", "hhhhh", ".hhh." }, SteamerArt = { "..k.k..", ".wwwww.", "hhhhhhh", ".hhhhh." },
        FerryArt = { "...k.k...", "..wwwww..", ".wywywyw.", "hhhhhhhhh", ".hhhhhhh." }, TenderArt = { "...k..", ".oo.w.", "hhhhhh", ".hhhh." };

    void Boats(Sim s, float t)
    {
        int unit = Math.Max(1, (int)(Sc * 1.35f));
        foreach (var k in s.Ships)
        {
            if (!k.Afloat || k.Home) continue;
            var art = k.Kind switch { Kind.Smack => SmackArt, Kind.Steamer => SteamerArt, Kind.Ferry => FerryArt, _ => TenderArt };
            float light = k.Lost ? s.LightAt(k.X, k.Y) : k.Light; light = M.Sat(light * 1.6f) + .5f * s.Dawn + s.Dusk * .4f + s.Flash;
            float bob = k.Lost ? 1 : MathF.Sin(t * 1.8f + k.Phase) * .6f; bool flip = MathF.Cos(k.Heading) < 0; int aw = art[0].Length;
            int bx = (int)(SX(k.X) - aw * unit / 2f), by = (int)(SY(k.Y) - (art.Length - 1.5f) * unit + bob);
            if (light > .06f) for (int y = 0; y < art.Length; y++) for (int x = 0; x < aw; x++)
            {
                char c = art[y][flip ? aw - 1 - x : x]; if (c == '.') continue; if (k.Lost && (x + y) % 3 == 0) continue;
                var (r, g, b) = c switch { 's' => (240f, 226f, 196f), 'w' => (232f, 230f, 220f), 'k' => (190f, 74f, 52f), 'y' => (255f, 200f, 90f), 'o' => (214f, 150f, 50f), _ => k.Kind == Kind.Smack ? (138f, 74f, 50f) : (70f, 84f, 112f) };
                float q = k.Lost ? .45f : 1;
                for (int u = 0; u < unit; u++) for (int v = 0; v < unit; v++) Put(bx + x * unit + u, by + y * unit + v, r * q, g * q, b * q, M.Sat(light));
            }
            if (k.Lost) continue;
            // A crew that has its bearings hangs a lantern. It burns down as they lose them.
            float lan = M.Sat(k.Bearings / 5);
            if (lan > 0)
            {
                int lx = (int)SX(k.X), ly = by + (light > .3f ? 0 : art.Length / 2 * unit); float f = (.35f + .65f * lan) * (.9f + .1f * MathF.Sin(t * 6 + k.Phase));
                Glow(lx, ly, 2 + 3 * Sc, 120, 78, 30, f * .7f); Put(lx, ly, 255, 206, 120, f);
            }
            float lab = M.Sat(1.5f - (s.T - k.Seen));
            if (lab > .05f && s.T > 1)
            {
                string l = k.Kind == Kind.Tender ? $"{k.Name} · oil" : $"{k.Name} · {k.Souls}"; int ink = Fade(k.Kind == Kind.Tender ? 0xF0C060 : 0xE8E0CC, .35f + .65f * lab);
                if (Labels != null) { Labels.Add((SX(k.X), by + art.Length * unit, l, ink)); continue; }
                int tx = (int)(SX(k.X) - l.Length / 2f), row = (by + art.Length * unit) / 2 + 1;
                tx = Math.Clamp(tx, 0, Math.Max(0, Cols - l.Length)); for (int tries = 0; tries < 3 && Taken(tx, row, l.Length); tries++) row++;
                if (row < Rows - 3 && !Taken(tx, row, l.Length)) Text(tx, row, l, ink);
            }
        }
    }

    void Rings(float t)
    {
        rings.RemoveAll(r => t - r.t > 4);
        foreach (var (x, y, t0, kind) in rings)
        {
            var (r, g, b, speed, life, k) = kind switch
            {
                Ev.Alarm => (255f, 92f, 60f, 6f, 1.5f, .55f), Ev.Horn => (225f, 205f, 150f, 45f, 3f, .32f), Ev.Wreck => (255f, 70f, 50f, 11f, 2.6f, .9f),
                Ev.Home => (150f, 230f, 160f, 8f, 1.8f, .5f), Ev.Douse => (240f, 160f, 80f, 9f, 1.4f, .5f), _ => (110f, 165f, 205f, 5f, 2.0f, .42f)
            };
            for (int n = 0; n < (kind is Ev.Bell or Ev.Alarm ? 2 : 3); n++)
            {
                float a = t - t0 - n * .35f; if (a < 0 || a > life) continue;
                float rad = 1 + a * speed, fade = k * (1 - a / life) * (1 - n * .25f), wid = MathF.Max(.7f, .6f / Sc) * (kind == Ev.Horn ? 1.8f : 1);
                int xa = (int)SX(x - rad - 2), xb = (int)SX(x + rad + 2), ya = Math.Max(SkyPx, (int)SY(y - rad - 2)), yb = (int)SY(y + rad + 2);
                for (int py = ya; py <= yb && py < PH; py++) for (int px = Math.Max(0, xa); px <= xb && px < PW; px++)
                {
                    float d = MathF.Abs(M.Dist(WX(px + .5f), WY(py + .5f), x, y) - rad) / wid; if (d < 1) Add(px, py, r, g, b, fade * (1 - d));
                }
            }
        }
    }

    // ── title lettering: painted on the dark, shown by the lamp ──
    static readonly Dictionary<char, string[]> Font = new()
    {
        ['S'] = new[] { ".###", "#...", "#...", ".##.", "...#", "...#", "###." }, ['K'] = new[] { "#..#", "#..#", "#.#.", "##..", "#.#.", "#..#", "#..#" },
        ['E'] = new[] { "####", "#...", "#...", "###.", "#...", "#...", "####" }, ['R'] = new[] { "###.", "#..#", "#..#", "###.", "#.#.", "#..#", "#..#" },
        ['Y'] = new[] { "#.#", "#.#", "#.#", ".#.", ".#.", ".#.", ".#." }, ['L'] = new[] { "#...", "#...", "#...", "#...", "#...", "#...", "####" },
        ['I'] = new[] { "#", "#", "#", "#", "#", "#", "#" }, ['G'] = new[] { ".###", "#...", "#...", "#.##", "#..#", "#..#", ".###" },
        ['H'] = new[] { "#..#", "#..#", "#..#", "####", "#..#", "#..#", "#..#" }, ['T'] = new[] { "###", ".#.", ".#.", ".#.", ".#.", ".#.", ".#." }
    };
    public void Title(Sim s, string word, float worldY)
    {
        int w = -1; foreach (char c in word) w += Font[c][0].Length + 1;
        int unit = Math.Max(1, Math.Min(PW * 7 / 10 / w, (int)(Sc * 2.2f))), gap = PW > w * unit + word.Length * unit + 6 ? 2 * unit : unit;
        int total = -gap; foreach (char c in word) total += Font[c][0].Length * unit + gap;
        int x = (PW - total) / 2, y = Math.Max(2, (int)SY(worldY) - 3 * unit);
        foreach (char c in word)
        {
            var g = Font[c];
            for (int j = 0; j < 7 * unit; j++) for (int i = 0; i < g[0].Length * unit; i++)
            {
                if (g[j / unit][i / unit] != '#') continue;
                float b = Beam(s, WX(x + i + .5f), WY(y + j + .5f), 1f), k = .30f + 1.0f * M.Sat(b * 1.3f);
                Put(x + i, y + j, 250 * k, 226 * k, 176 * k + 14);
            }
            x += g[0].Length * unit + gap;
        }
    }

    // ── to a canvas ──
    public void Pixels(byte[] rgba)
    {
        for (int i = 0, j = 0; i < R.Length; i++, j += 4) { rgba[j] = (byte)Shoulder(R[i]); rgba[j + 1] = (byte)Shoulder(G[i]); rgba[j + 2] = (byte)Shoulder(B[i]); rgba[j + 3] = 255; }
    }

    // ── to the terminal ──
    static readonly int[] Bayer = { 0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5 };
    int Quant(float r, float g, float b, int x, int y)
    {
        if (full) return Shoulder(r) << 16 | Shoulder(g) << 8 | Shoulder(b);
        float d = (Bayer[(y & 3) * 4 + (x & 3)] - 7.5f) * .9f;
        return lut[(int)M.Clamp((r + d) / 8, 0, 31) << 10 | (int)M.Clamp((g + d) / 8, 0, 31) << 5 | (int)M.Clamp((b + d) / 8, 0, 31)];
    }
    // roll highlights off gently, and drop the lowest bit so still water costs nothing to draw
    static int Shoulder(float v) => v <= 0 ? 0 : (int)(v < 170 ? v : 170 + 85 * (1 - MathF.Exp(-(v - 170) / 85))) & 0xFE;

    static byte[] BuildLut()
    {
        int[] lv = { 0, 95, 135, 175, 215, 255 }; var l = new byte[32768];
        for (int i = 0; i < 32768; i++)
        {
            int r = (i >> 10) * 8 + 4, g = (i >> 5 & 31) * 8 + 4, b = (i & 31) * 8 + 4, best = 1 << 30;
            for (int c = 16; c < 256; c++)
            {
                int cr, cg, cb; if (c < 232) { int q = c - 16; cr = lv[q / 36]; cg = lv[q / 6 % 6]; cb = lv[q % 6]; } else cr = cg = cb = 8 + (c - 232) * 10;
                int d = 3 * (cr - r) * (cr - r) + 4 * (cg - g) * (cg - g) + 2 * (cb - b) * (cb - b); if (d < best) { best = d; l[i] = (byte)c; }
            }
        }
        return l;
    }

    void Sgr(bool fore, int c)
    {
        if (full) o.Append(fore ? "\x1b[38;2;" : "\x1b[48;2;").Append(c >> 16).Append(';').Append(c >> 8 & 255).Append(';').Append(c & 255).Append('m');
        else o.Append(fore ? "\x1b[38;5;" : "\x1b[48;5;").Append(c).Append('m');
    }

    public string Flush()
    {
        o.Clear().Append("\x1b[?2026h"); int cf = -1, cb = -1, atRow = -1, atCol = -1;
        for (int y = 0; y < Rows; y++) for (int x = 0; x < Cols; x++)
        {
            int c = y * Cols + x, f, b; char g = ch[c]; bool scene = y * 2 + 1 < PH;
            if (scene)
            {
                int i = y * 2 * PW + x, j = i + PW;
                if (g != 0)
                {
                    float k = .5f; f = Colour(fg[c]); b = Quant((R[i] + R[j]) * .5f * k, (G[i] + G[j]) * .5f * k, (B[i] + B[j]) * .5f * k, x, y);
                }
                else { g = '▀'; f = Quant(R[i], G[i], B[i], x, y * 2); b = Quant(R[j], G[j], B[j], x, y * 2 + 1); if (f == b) { g = ' '; } }
            }
            else { b = Quant(7, 9, 16, 0, 0); f = Colour(fg[c]); if (g < ' ') g = ' '; }
            if (g == ' ') f = 0;
            ulong key = (ulong)(uint)f << 32 | (uint)b;
            if (prev[c] == key && prevCh[c] == g) continue;
            prev[c] = key; prevCh[c] = g;
            if (atRow != y || atCol != x) o.Append("\x1b[").Append(y + 1).Append(';').Append(x + 1).Append('H');
            if (b != cb) { Sgr(false, b); cb = b; }
            if (g != ' ' && f != cf) { Sgr(true, f); cf = f; }
            o.Append(g); atRow = y; atCol = x + 1;
        }
        return o.Append("\x1b[?2026l").ToString();
    }
    int Colour(int rgb) => full ? rgb : lut[(rgb >> 19 & 31) << 10 | (rgb >> 11 & 31) << 5 | (rgb >> 3 & 31)];
}

// ───────────────────────────── the sound ─────────────────────────────

static class Synth
{
    public const int Rate = 22050;
    static float Struck(float t, float hz, float decay) => t < 0 ? 0 :
        (MathF.Sin(MathF.Tau * hz * t) * MathF.Exp(-t * decay) + .6f * MathF.Sin(MathF.Tau * hz * 2.76f * t) * MathF.Exp(-t * decay * 1.9f) + .35f * MathF.Sin(MathF.Tau * hz * 5.4f * t) * MathF.Exp(-t * decay * 3.6f)) * MathF.Min(1, t * 400);

    static float[] Rumble(float secs, float cutoff, Func<float, float> env)
    {
        var rnd = new Random(7); var w = new float[(int)(secs * Rate)]; float a = 0, b = 0, k = cutoff / Rate * MathF.Tau;
        for (int i = 0; i < w.Length; i++) { a += ((float)rnd.NextDouble() * 2 - 1 - a) * k; b += (a - b) * k; w[i] = b * env(i / (float)Rate); }
        return w;
    }

    // Each sound is worked out only when it is asked for.
    public static List<(string Name, float Pan, Func<float[]> Make)> All()
    {
        var all = new List<(string, float, Func<float[]>)>();
        void Write(string name, float secs, float pan, Func<float, float> v) => all.Add((name, pan, () => { var w = new float[(int)(secs * Rate)]; for (int i = 0; i < w.Length; i++) w[i] = v(i / (float)Rate); return w; }));
        void Save(string name, Func<float[]> make, float pan) => all.Add((name, pan, make));
        for (int p = 0; p < 5; p++)
        {
            float pan = (p - 2) * .42f;
            Write("bell" + p, 2.2f, pan, t => .20f * (Struck(t, 620, 2.4f) + .7f * Struck(t - .28f, 620, 2.4f)));
            Write("alarm" + p, 1.6f, pan, t => .28f * (Struck(t, 790, 4) + Struck(t - .17f, 790, 4) + Struck(t - .34f, 790, 4)));
        }
        Write("horn", 3.6f, 0, t =>
        {
            float e = MathF.Min(1, t * 4) * M.Sat((3.4f - t) * 2), s = 0;
            for (int h = 1; h < 9; h++) s += MathF.Sin(MathF.Tau * 87 * h * t + .3f * MathF.Sin(t * 5)) / h * (h < 5 ? 1 : .4f) + .6f * MathF.Sin(MathF.Tau * 130.8f * h * t) / h * (h < 4 ? 1 : .3f);
            return .42f * s * e;
        });
        Write("home", 2.6f, .5f, t => .13f * (Struck(t, 523, 2) + Struck(t - .16f, 659, 2) + Struck(t - .32f, 784, 1.8f)));
        Write("refill", 2f, 0, t => .13f * (Struck(t, 392, 2) + Struck(t - .14f, 523, 2)));
        Write("shutter", .22f, 0, t => .5f * MathF.Exp(-t * 38) * (MathF.Sin(MathF.Tau * 130 * t) + .5f * MathF.Sin(MathF.Tau * 317 * t)));
        Write("low", 2f, 0, t => .35f * MathF.Exp(-t * 2) * MathF.Min(1, t * 30) * (MathF.Sin(MathF.Tau * 98 * t) + .6f * MathF.Sin(MathF.Tau * 103.8f * t)));
        Save("wreck", () => Rumble(3, 900, t => 5f * MathF.Exp(-t * 1.6f) * (.5f + .5f * MathF.Abs(MathF.Sin(t * 19)))), 0);
        Save("thunder", () => Rumble(5, 170, t => 26 * MathF.Exp(-t * .75f) * (.6f + .4f * MathF.Sin(t * 7 + MathF.Sin(t * 3))) * MathF.Min(1, t * 12)), 0);
        Write("far", 7f, .1f, t => { float s = 0; for (int i = 0; i < 26; i++) s += Struck(t - i * .24f, 2350 + 190 * (i * 7 % 3), 9); return .055f * s * MathF.Sin(MathF.PI * t / 7); });
        foreach (var m in new[] { "N", "NE", "E", "SE", "S", "SW", "W", "NW" })
        {
            string code = Sim.ToMorse(m); var on = new List<(float a, float b)>(); float at = 0;
            foreach (char c in code) { float d = c == '.' ? 1 : c == '-' ? 3 : 0; if (d > 0) on.Add((at * Sim.Dot, (at + d) * Sim.Dot)); at += c == ' ' ? 2 : d + 1; }
            Write("morse" + code.Replace(' ', '_').Replace('.', 'o'), at * Sim.Dot + .1f, 0, t => { foreach (var (a, b) in on) if (t >= a && t < b) return .13f * MathF.Sin(MathF.Tau * 660 * t) * MathF.Min(1, MathF.Min(t - a, b - t) * 200); return 0; });
        }
        // swell that comes back round to where it began, so the loop has no seam
        const float len = 32; Save("sea", () => Rumble(len, 520, t => .75f * MathF.Sin(MathF.PI * M.Sat(t < 1 ? t / 2 : t > len - 1 ? (len - t) / 2 : .5f)) * (1.1f + .5f * MathF.Sin(MathF.Tau * t / 8) + .3f * MathF.Sin(MathF.Tau * t / 5.333f + 1))), 0);
        return all;
    }

    public static string For(Happening h)
    {
        int pan = (int)M.Clamp((h.X - Sim.LX) / 60 * 2.5f + 2.5f, 0, 4);
        return h.What switch
        {
            Ev.Bell => "bell" + pan, Ev.Alarm => "alarm" + pan, Ev.Home => "home", Ev.Wreck => "wreck", Ev.Horn => "horn", Ev.Thunder => "thunder",
            Ev.Shutter or Ev.Douse => "shutter", Ev.Refill => "refill", Ev.FalseLight or Ev.Empty => "low",
            Ev.Morse => "morse" + h.Text.Replace(' ', '_').Replace('.', 'o'), _ => null
        };
    }
}

#if !BROWSER
class Sound : IDisposable
{
    const int Rate = Synth.Rate;
    readonly string dir, player; readonly List<Process> live = new(); readonly object gate = new();
    volatile bool ready, closing; public bool Muted; Process sea;

    public Sound(bool muted)
    {
        Muted = muted;
        foreach (var p in new[] { "/usr/bin/afplay", "/usr/bin/paplay", "/usr/bin/aplay" }) if (File.Exists(p)) { player = p; break; }
        if (player == null) return;
        dir = Path.Combine(Path.GetTempPath(), "skerrylight-" + Environment.ProcessId);
        new Thread(() => { try { Directory.CreateDirectory(dir); foreach (var (name, pan, make) in Synth.All()) Save(name, make(), pan); ready = true; SeaLoop(); } catch { } }) { IsBackground = true }.Start();
    }

    void Save(string name, float[] w, float pan)
    {
        float l = MathF.Cos((pan + 1) * MathF.PI / 4), r = MathF.Sin((pan + 1) * MathF.PI / 4);
        using var f = new BinaryWriter(File.Create(Path.Combine(dir, name + ".wav"))); int bytes = w.Length * 4;
        f.Write("RIFF"u8); f.Write(36 + bytes); f.Write("WAVEfmt "u8); f.Write(16); f.Write((short)1); f.Write((short)2); f.Write(Rate); f.Write(Rate * 4); f.Write((short)4); f.Write((short)16); f.Write("data"u8); f.Write(bytes);
        foreach (float s in w) { float c = MathF.Tanh(s) * 30000; f.Write((short)(c * l)); f.Write((short)(c * r)); }
    }
    Process Start(string name)
    {
        try
        {
            var i = new ProcessStartInfo(player) { UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true };
            i.ArgumentList.Add(Path.Combine(dir, name + ".wav"));
            lock (gate)
            {
                if (closing) return null;
                live.RemoveAll(q => { if (!q.HasExited) return false; q.Dispose(); return true; });
                if (live.Count > 9) return null; var p = Process.Start(i); live.Add(p); return p;
            }
        }
        catch { return null; }
    }
    void SeaLoop()
    {
        while (!closing) { if (!Muted) { sea = Start("sea"); if (sea == null) { Thread.Sleep(2000); continue; } while (!closing && !Muted) { try { if (sea.WaitForExit(200)) break; } catch { break; } } } Thread.Sleep(50); }
    }
    public void Toggle() { Muted = !Muted; if (Muted) lock (gate) foreach (var p in live) try { p.Kill(); } catch { } }
    public void Play(string name) { if (ready && !Muted) ThreadPool.QueueUserWorkItem(_ => Start(name)); }
    public void Play(Happening h) { if (Synth.For(h) is string n) Play(n); }
    public void Dispose()
    {
        closing = true; lock (gate) foreach (var p in live) try { p.Kill(); } catch { }
        try { if (dir != null) Directory.Delete(dir, true); } catch { }
    }
}

// ───────────────────────────── the terminal ─────────────────────────────

enum K { None, Char, Left, Right, Up, Down, Enter, Esc, Back, Move, Click, WheelUp, WheelDown, Quit }
record struct Key(K What, char C = '\0', int X = 0, int Y = 0, int Phase = 1);   // phase: 1 press, 2 repeat, 3 release

static class Term
{
    [DllImport("libc")] static extern int tcgetattr(int fd, byte[] t);
    [DllImport("libc")] static extern int tcsetattr(int fd, int act, byte[] t);
    [DllImport("libc")] static extern void cfmakeraw(byte[] t);
    [DllImport("libc")] static extern nint read(int fd, byte[] buf, nint n);
    [DllImport("libc")] static extern int isatty(int fd);

    static readonly byte[] saved = new byte[512]; static bool raw; static readonly Stream stdout = Console.OpenStandardOutput();
    static readonly Queue<Key> keys = new(); static readonly List<byte> buf = new(); static long lastByte;
    public static bool Releases;                       // the terminal tells us when a key comes up
    public static bool Interactive => isatty(0) == 1 && isatty(1) == 1;

    public static void Enter()
    {
        _ = Console.WindowWidth;                       // let .NET do its own terminal set-up before ours
        tcgetattr(0, saved); var t = (byte[])saved.Clone(); cfmakeraw(t); tcsetattr(0, 0, t); raw = true;
        // alternate screen, no cursor, mouse movement, key-release reports where the terminal has them
        Write("\x1b[?1049h\x1b[?25l\x1b[?1003h\x1b[?1006h\x1b[>3u\x1b[?u\x1b]0;Skerrylight\x07\x1b[2J");
        new Thread(() => { var b = new byte[512]; while (true) { nint n = read(0, b, b.Length); if (n <= 0) { Thread.Sleep(20); continue; } lock (buf) { for (int i = 0; i < n; i++) buf.Add(b[i]); lastByte = Stopwatch.GetTimestamp(); } } }) { IsBackground = true }.Start();
    }
    public static void Leave()
    {
        if (!raw) return; raw = false;
        Write("\x1b[<u\x1b[?1003l\x1b[?1006l\x1b[0m\x1b[?25h\x1b[?1049l"); tcsetattr(0, 0, saved);
    }
    public static void Write(string s) { try { var b = Encoding.UTF8.GetBytes(s); stdout.Write(b, 0, b.Length); stdout.Flush(); } catch (IOException) { } }

    public static bool Next(out Key k) { if (keys.Count == 0) Parse(); return keys.TryDequeue(out k); }

    static void Parse()
    {
        lock (buf)
        {
            int i = 0;
            while (i < buf.Count)
            {
                byte c = buf[i];
                if (c != 27) { i++; Plain(c, 1); continue; }
                if (i + 1 >= buf.Count) { if (Stopwatch.GetElapsedTime(lastByte).TotalMilliseconds < 40) break; keys.Enqueue(new(K.Esc)); i++; continue; }
                if (buf[i + 1] == 'O') { if (i + 2 >= buf.Count) break; Arrow((char)buf[i + 2], 1); i += 3; continue; }
                if (buf[i + 1] != '[') { keys.Enqueue(new(K.Esc)); i++; continue; }
                int j = i + 2; while (j < buf.Count && (buf[j] < 0x40 || buf[j] > 0x7e)) j++;
                if (j >= buf.Count) break;
                Csi(Encoding.ASCII.GetString(buf.GetRange(i + 2, j - i - 2).ToArray()), (char)buf[j]); i = j + 1;
            }
            buf.RemoveRange(0, i);
        }
    }
    static void Plain(int c, int phase)
    {
        if (c == 3) keys.Enqueue(new(K.Quit)); else if (c is 13 or 10) keys.Enqueue(new(K.Enter, Phase: phase)); else if (c is 127 or 8) keys.Enqueue(new(K.Back, Phase: phase));
        else if (c == 27) keys.Enqueue(new(K.Esc, Phase: phase)); else if (c is >= 32 and < 127) keys.Enqueue(new(K.Char, (char)c, Phase: phase));
    }
    static void Arrow(char f, int phase)
    {
        var k = f switch { 'A' => K.Up, 'B' => K.Down, 'C' => K.Right, 'D' => K.Left, _ => K.None }; if (k != K.None) keys.Enqueue(new(k, Phase: phase));
    }
    static void Csi(string p, char f)
    {
        if (p.StartsWith('<'))
        {
            var a = p[1..].Split(';'); if (a.Length < 3 || !int.TryParse(a[0], out int b) || !int.TryParse(a[1], out int x) || !int.TryParse(a[2], out int y)) return;
            if (b == 64) keys.Enqueue(new(K.WheelUp)); else if (b == 65) keys.Enqueue(new(K.WheelDown));
            else if ((b & 32) != 0) keys.Enqueue(new(K.Move, X: x - 1, Y: y - 1)); else if (f == 'M' && b < 3) keys.Enqueue(new(K.Click, X: x - 1, Y: y - 1));
            return;
        }
        if (p.StartsWith('?')) { if (f == 'u' && int.TryParse(p[1..], out int fl) && (fl & 2) != 0) Releases = true; return; }
        var q = p.Split(';'); int phase = 1, mods = 1;
        if (q.Length > 1) { var m = q[1].Split(':'); int.TryParse(m[0], out mods); if (m.Length > 1) int.TryParse(m[1], out phase); }
        if (phase > 1) Releases = true;
        if (f == 'u') { if (int.TryParse(q[0].Split(':')[0], out int code)) { if (code == 'c' && (mods - 1 & 4) != 0) keys.Enqueue(new(K.Quit)); else Plain(code, phase); } }
        else Arrow(f, phase);
    }
}

// ───────────────────────────── the watch ─────────────────────────────

static partial class Game
{
    const float Dt = 1 / 30f;
    static Renderer view; static Sound sound; static Sim sim;
    static float clock; static bool quit;
    const int Cream = 0xE8DFC8, Soft = 0x8F9BAE, Faint = 0x566176, Amber = 0xF2B84B, Red = 0xE8694F, Green = 0x8FD19E;

    public static int Run(string[] args)
    {
        string seed = null; bool mute = false, demo = false; bool? colour = null; float from = 0;
        for (int i = 0; i < args.Length; i++) switch (args[i])
        {
            case "--help" or "-h": Console.WriteLine(Usage); return 0;
            case "--mute": mute = true; break;
            case "--demo": demo = true; break;
            case "--256": colour = false; break;
            case "--truecolor" or "--truecolour": colour = true; break;
            case "--from" when i + 1 < args.Length && float.TryParse(args[i + 1], NumberStyles.Float, CultureInfo.InvariantCulture, out from): i++; break;
            case "--bench": Bench(i + 1 < args.Length && int.TryParse(args[i + 1], out int n) ? n : 40); return 0;
            default: if (args[i].StartsWith('-')) { Console.Error.WriteLine($"Unknown option {args[i]}\n\n{Usage}"); return 2; } seed = Clean(args[i]); break;
        }
        if (OperatingSystem.IsWindows()) { Console.Error.WriteLine("Skerrylight needs a macOS or Linux terminal (WSL works)."); return 1; }
        if (!Term.Interactive) { Console.Error.WriteLine("Skerrylight needs to run in a terminal window."); return 1; }

        string ct = Environment.GetEnvironmentVariable("COLORTERM") ?? "";
        bool full = colour ?? (ct.Contains("truecolor") || ct.Contains("24bit") || Environment.GetEnvironmentVariable("TERM_PROGRAM") != "Apple_Terminal");
        view = new Renderer(full, DateTime.Now); sound = new Sound(mute);
        using var term = PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => { c.Cancel = true; quit = true; });
        using var hup = PosixSignalRegistration.Create(PosixSignal.SIGHUP, c => { c.Cancel = true; quit = true; });
        try
        {
            Term.Enter();
            if (demo) Watch(seed ?? Tonight, true, from);
            else { if (seed != null) Watch(seed, false, 0); while (!quit) Title(); }
        }
        finally { Term.Leave(); sound.Dispose(); }
        return 0;
    }

    const string Usage = """
        SKERRYLIGHT: keep the light for one night.

          dotnet run skerrylight.cs                 title screen
          dotnet run skerrylight.cs -- gannet-ebb   play a named night; the same name is always the same night

        Options (after --)
          --demo         watch the mate keep the light
          --mute         start without sound (m toggles it in the game)
          --truecolor    force full colour
          --256          force 256 colours, for older terminals
        """;

    static string Tonight => DateTime.Now.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    static bool Fit()
    {
        int w = 80, h = 24; try { w = Console.WindowWidth; h = Console.WindowHeight; } catch { }
        w = Math.Min(w, 400); if (w < 1 || h < 1) { w = 80; h = 24; }
        if (w != view.Cols || h != view.Rows) { view.Resize(w, h); Term.Write("\x1b[0m\x1b[2J"); }
        if (w >= 80 && h >= 24) return true;
        Term.Write($"\x1b[0m\x1b[2J\x1b[1;1HSkerrylight needs 80x24.\r\nThis window is {w}x{h}."); view.Invalidate(); return false;
    }

    // Runs `frame` about 30 times a second until it returns false.
    static void Loop(Func<float, bool> frame)
    {
        var sw = Stopwatch.StartNew(); double last = 0;
        while (!quit)
        {
            double now = sw.Elapsed.TotalSeconds; float dt = (float)Math.Min(.1, now - last); last = now; clock += dt;
            if (!frame(dt)) break;
            double spare = 1 / 30.0 - (sw.Elapsed.TotalSeconds - now); if (spare > .001) Thread.Sleep((int)(spare * 1000));
        }
    }

    // ── title ──
    static void Title()
    {
        var back = new Sim("title") { Focus = .25f, Open = true }; back.T = 150; Array.Fill(back.RockSeen, 0);
        string entry = null, start = null; bool help = false; var best = Logbook.Read(); float aim = -2.6f;
        Loop(dt =>
        {
            while (Term.Next(out var k))
            {
                if (k.What == K.Quit) { quit = true; return false; }
                if (k.Phase == 3) continue;
                if (entry != null)
                {
                    if (k.What == K.Esc) entry = null; else if (k.What == K.Back) entry = entry.Length > 0 ? entry[..^1] : entry;
                    else if (k.What == K.Enter) { start = entry.Trim().Length > 0 ? Clean(entry) : Another(); return false; }
                    else if (k.What == K.Char && entry.Length < 24) entry += k.C;
                    continue;
                }
                if (help) { if (k.What is K.Char or K.Enter or K.Esc or K.Click) help = false; continue; }
                if (k.What == K.Enter) { start = Tonight; return false; }
                if (k.What == K.Esc) { quit = true; return false; }
                if (k.What == K.Char) switch (char.ToLowerInvariant(k.C))
                {
                    case 'n': start = Another(); return false; case 's': entry = ""; break; case 'h' or '?': help = true; break;
                    case 'm': sound.Toggle(); break; case 'q': quit = true; return false;
                }
            }
            if (!Fit()) return true;
            aim += dt * .55f; back.Aim = M.Wrap(aim);
            view.Scene(back, clock, true);
            if (help) { view.Dim(.35f); Help(); }
            else
            {
                view.Title(back, "SKERRYLIGHT", 14);
                int y = Math.Max(view.Rows * 60 / 100, view.Rows - 15);
                if (entry != null) { view.Centre(y, "The name of the night:", Soft); view.Centre(y + 2, entry + "▏", Cream); view.Centre(y + 4, "enter to begin · esc to go back", Faint); }
                else
                {
                    string d = DateTime.Now.ToString("d MMMM", CultureInfo.InvariantCulture); int x = (view.Cols - 34) / 2;
                    void Item(int r, string key, string what, int c) { view.Text(x, y + r, key.PadLeft(5), Amber); view.Text(x + 7, y + r, what, c); }
                    Item(0, "enter", $"tonight's watch, {d}", Cream); Item(1, "n", "another night", Cream); Item(2, "s", "a night by name", Cream); Item(3, "h", "how to keep a light", Cream); Item(4, "q", "leave", Soft);
                    if (best != null) view.Centre(y + 6, best, Soft);
                }
            }
            string foot = sound.Muted ? "sound off (m)" : "sound on (m) · best with headphones";
            view.Text(view.Cols - foot.Length - 2, view.Rows - 2, foot, Faint);
            Term.Write(view.Flush()); return true;
        });
        while (!quit && start != null) start = Watch(start, false, 0);
    }

    static readonly string[] HelpText = {
        "Ships are coming in through the dark, and only you can see the rocks.", "",
        "A ship in your beam finds its way and hangs out a lantern.",
        "When the lantern fades it is sailing blind again.",
        "You hear blind ships as bells. A red bell means rocks ahead.", "",
        "  mouse or ← →   turn the lamp",
        "  wheel or ↑ ↓   long and narrow, or short and wide",
        "  click or space   close the shutter to save oil",
        "  h   the foghorn: every ship stops and answers",
        "  p   pause        m   sound        esc   leave", "",
        "The radio gives you the bearing of each ship in morse.",
        "Fog eats a wide beam sooner than a narrow one.",
        "The oil tender refills the lamp, if you can bring it home.",
        "Lose three ships and the night is over. Hold out for dawn.", "", "any key" };
    static void Help()
    {
        int y = Math.Max(1, (view.Rows - 3 - HelpText.Length) / 2), x = (view.Cols - 68) / 2;
        for (int i = 0; i < HelpText.Length; i++) view.Text(Math.Max(1, x), y + i, HelpText[i], HelpText[i].StartsWith("  ") ? Amber : i == HelpText.Length - 1 ? Soft : Cream);
    }

    // ── one night. returns the name of the next night to play, or null for the title ──
    static string Watch(string seed, bool demo, float from)
    {
        sim = new Sim(seed); view.Clear(); var mate = new Mate();
        while (sim.T < from && !sim.Over) { sim.Step(Dt, mate.Think(sim, Dt)); sim.Events.Clear(); }
        float acc = 0, nudge = 0, held = 0, heldUntil = 0, wheel = 0, fhold = 0, fUntil = 0, endAt = 0; float? aim = null;
        bool paused = false, shutter = false, horn = false, rang = false, copied = false; string next = null, card = null;

        Loop(dt =>
        {
            while (Term.Next(out var k))
            {
                if (k.What == K.Quit) { quit = true; return false; }
                char c = k.What == K.Char ? char.ToLowerInvariant(k.C) : '\0';
                if (sim.Over && k.Phase == 1 && clock - endAt > 1.2f)
                {
                    if (k.What is K.Enter or K.Esc || c == 'q') return false;
                    if (c == 'r') { next = seed; return false; } if (c == 'n') { next = Another(); return false; }
                    if (c == 'c') { Copy(card); copied = true; }
                    continue;
                }
                if (paused)
                {
                    if (k.Phase != 1 || k.What is K.Move) continue;
                    if (c == 'q') { if (demo) quit = true; return false; }
                    if (c == 'r') { next = seed; return false; }
                    if (c == 'm') { sound.Toggle(); continue; }
                    if (k.What is K.Char or K.Enter or K.Esc or K.Click) paused = false; continue;
                }
                int dir = k.What == K.Left || c == 'a' ? -1 : k.What == K.Right || c == 'd' ? 1 : 0, foc = k.What == K.Up || c == 'w' ? 1 : k.What == K.Down || c == 's' ? -1 : 0;
                // Terminals that report key releases get a true hold. Others get a nudge, then a hold once the key repeats.
                if (dir != 0)
                {
                    aim = null;
                    if (k.Phase == 3) { if (held == dir) held = 0; }
                    else if (Term.Releases) { held = dir; heldUntil = clock + 60; }
                    else { if (clock < heldUntil + .45f && held == dir || clock < heldUntil) { held = dir; heldUntil = clock + .14f; } else { nudge += dir * .075f; held = dir; heldUntil = clock; } }
                }
                else if (foc != 0) { if (k.Phase == 3) fhold = 0; else if (Term.Releases) { fhold = foc; fUntil = clock + 60; } else { wheel += foc * .06f; } }
                else if (k.Phase == 3) continue;
                else if (k.What is K.Move or K.Click)
                {
                    float x = view.WX(k.X + .5f) - Sim.LX, y = view.WY(k.Y * 2 + 1) - Sim.LY; if (x * x + y * y > 4) { aim = MathF.Atan2(y, x); held = nudge = 0; }
                    if (k.What == K.Click) shutter = !shutter;
                }
                else if (k.What == K.WheelUp) wheel += .05f; else if (k.What == K.WheelDown) wheel -= .05f;
                else if (k.Phase != 1) continue;
                else if (c == ' ') shutter = !shutter; else if (c == 'h') horn = true; else if (c == 'm') sound.Toggle(); else if (c == 'p' || k.What == K.Esc) paused = true;
            }
            if (!Fit()) return true;

            if (!paused && !sim.Over)
            {
                acc += dt;
                while (acc >= Dt)
                {
                    acc -= Dt; Input inp;
                    if (demo) inp = mate.Think(sim, Dt);
                    else
                    {
                        float turn = held != 0 && clock < heldUntil ? held : 0;
                        if (nudge != 0) { float n = M.Clamp(nudge, -1.7f * Dt, 1.7f * Dt); nudge -= n; sim.Aim = M.Wrap(sim.Aim + n); }
                        inp = new Input { Aim = aim, Turn = turn, Focus = wheel + (clock < fUntil ? fhold * .9f * Dt : 0), Shutter = shutter, Horn = horn }; wheel = 0; shutter = horn = false;
                    }
                    sim.Step(Dt, inp);
                }
                foreach (var e in sim.Events) { view.Ring(e, clock); sound.Play(e); }
                sim.Events.Clear();
                if (!rang && sim.T > 238 && DateTime.Now is { Month: 12, Day: 24 }) { rang = true; if (sim.T < 245) sound.Play("far"); }
                if (sim.Over) { endAt = clock; if (!demo) Logbook.Add(sim); card = Card(sim); }
            }

            view.Scene(sim, clock);
            Hud(demo);
            if (paused) { view.Dim(.4f); Help(); view.Centre(view.Rows - 4, "paused · any key to go on · r start again · q leave", Soft); }
            if (sim.Over) End(clock - endAt, card, copied);
            Term.Write(view.Flush()); return true;
        });
        if (demo) quit = true;
        return next;
    }

    static string Bar(float v, int n) { const string p = " ▏▎▍▌▋▊▉█"; var b = new StringBuilder(); float f = M.Sat(v) * n; for (int i = 0; i < n; i++) b.Append(p[(int)(M.Sat(f - i) * 8)]); return b.ToString().Replace(' ', '·'); }

    static void Hud(bool demo)
    {
        int y = view.Rows - 3, x = 2, gap = view.Cols < 96 ? 1 : 3; var s = sim;
        void T(string t, int c) { view.Text(x, y, t, c); x += t.Length; }
        T(s.Clock.PadLeft(8), Cream); x += gap;
        bool low = s.Oil < .2f && clock % 1 < .5f; T("oil ", Soft); T(Bar(s.Oil, 12), low ? Red : s.Open ? Amber : 0x9C8350); x += gap;
        T("beam ", Soft); T(s.Oil <= 0 ? "out   " : !s.Open ? "closed" : s.Focus > .66f ? "long  " : s.Focus > .33f ? "middle" : "wide  ", s.Lamp ? Cream : Red); x += gap;
        T("horn ", Soft); T(new string('●', s.Horns) + new string('○', 3 - s.Horns), Cream); x += gap;
        T("lost ", Soft); T(new string('✕', s.Lost), Red); T(new string('·', Sim.MaxLost - s.Lost), Faint);
        string home = $"{s.SoulsHome} souls home"; view.Text(view.Cols - home.Length - 2, y, home, Green);

        if (s.MorseText != null)
        {
            float a = s.T - s.MorseT0; string shown = MorseSoFar(s.MorseText, a);
            float end = Sim.MorseLength(s.MorseText), k = 1 - M.Smooth(end + 9, end + 12, a);
            if (k > 0) { view.Text(2, y + 1, "radio ", Renderer.Fade(Soft, k)); view.Text(8, y + 1, shown, Renderer.Fade(Amber, k)); if (a > end + .5f) view.Text(20, y + 1, s.MorsePlain, Renderer.Fade(Cream, k)); }
        }
        LogLine l = s.Log.Count > 0 ? s.Log[^1] : null; float age = l == null ? 99 : s.T - l.T;
        string hint = demo ? "the mate has the watch · esc" : s.T < 9 ? null : s.T < 18 ? "Move the mouse, or use ← →, to turn the lamp." : s.T < 27 ? "Hold a ship in the light until its lantern is bright, then find the next." : s.T < 36 ? "Wheel or ↑ ↓ changes the beam. Click or space closes the shutter and saves oil." : s.T < 44 ? "Bells are ships you cannot see. h sounds the horn." : null;
        if (age < 7 && (hint == null || demo || l.Tone is 1 or 2)) view.Text(2, y + 2, l.Text, Renderer.Fade(l.Tone switch { 1 => Green, 2 => Red, _ => Cream }, 1 - M.Smooth(4.5f, 7, age)));
        else if (hint != null) view.Text(2, y + 2, hint, Soft);
        string n = s.Seed; view.Text(view.Cols - n.Length - 2, y + 2, n, Faint);
    }

    static void End(float a, string card, bool copied)
    {
        view.Dim(1 - .5f * M.Smooth(.3f, 1.5f, a)); if (a < .8f) return;
        var s = sim; int y = Math.Max(1, view.Rows / 2 - 8);
        view.Centre(y, s.Relieved ? "The night goes on without you." : "Dawn.", s.Relieved ? Red : Amber);
        view.Centre(y + 2, Verdict(s), Cream);
        view.Centre(y + 4, s.Relieved ? $"{s.SoulsHome} souls home by {s.Clock}. {s.Lost} ships lost." : $"{s.SoulsHome} of {s.SoulsExpected} souls home. {(s.Lost == 0 ? "None" : s.Lost == 1 ? "One ship" : "Two ships")} lost.", Cream);
        int row = y + 6, col = 0; var gone = s.Ships.FindAll(k => k.Lost);
        foreach (var k in gone) view.Centre(row + col++, $"the {k.Name}, {k.Souls} souls", Renderer.Fade(Red, .85f));
        view.Centre(y + 10, Marks(s), Amber);
        view.Centre(y + 13, "n another night · r this one again · c copy · enter title", Soft);
        view.Centre(y + 14, copied ? "copied to the clipboard" : s.Seed, Faint);
    }

    static void Copy(string t) => Term.Write("\x1b]52;c;" + Convert.ToBase64String(Encoding.UTF8.GetBytes(t)) + "\x07" + PbCopy(t));
    static string PbCopy(string t)
    {
        try
        {
            if (File.Exists("/usr/bin/pbcopy"))
            {
                var i = new ProcessStartInfo("/usr/bin/pbcopy") { UseShellExecute = false, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, StandardInputEncoding = new UTF8Encoding(false) };
                i.Environment["LC_CTYPE"] = "UTF-8"; using var p = Process.Start(i); p.StandardInput.Write(t); p.StandardInput.Close(); p.WaitForExit(1000);
            }
        }
        catch { }
        return "";
    }

    // ── is a night fair? plays many of them without a screen ──
    static void Bench(int n)
    {
        foreach (var (name, mk) in new (string, Func<Mate>)[] { ("no light at all", () => null), ("first night (2.2s)", () => new Mate(2.2f, true)), ("slow hands (1.6s)", () => new Mate(1.6f)), ("steady (0.8s)", () => new Mate(.8f)), ("sharp (0.35s)", () => new Mate()) })
        {
            int dawns = 0, clean = 0; float ships = 0, lost = 0, oil = 0, len = 0, souls = 0;
            var tally = new object();
            Parallel.For(0, n, i =>
            {
                var s = new Sim("bench-" + i); var m = mk(); if (m == null) s.Open = false;
                while (!s.Over) { s.Step(Dt, m?.Think(s, Dt) ?? default); s.Events.Clear(); }
                lock (tally) { if (!s.Relieved) dawns++; if (s.Lost == 0) clean++; ships += s.Ships.Count; lost += s.Lost; oil += s.Oil; len += s.T; souls += s.SoulsHome / (float)s.SoulsExpected; }
            });
            Console.WriteLine($"{name,-18} dawn {dawns * 100 / n,3}%  clean {clean * 100 / n,3}%  ships {ships / n:0.0}  lost {lost / n:0.0}  souls {souls / n:P0}  oil left {oil / n:P0}  length {len / n:0}s");
        }
    }
}

#endif

// ── words used by both versions ──
static partial class Game
{
    internal static readonly string[] WordA = { "gannet", "petrel", "herring", "tar", "brine", "lantern", "kelp", "cork", "anchor", "driftwood", "selkie", "puffin", "barnacle", "gale", "squall", "cinder", "mussel", "oyster", "plover", "whale" };
    internal static readonly string[] WordB = { "ebb", "shoal", "reach", "sound", "head", "hollow", "watch", "swell", "deep", "point", "narrows", "light", "haar", "tide", "bank", "song", "hook", "ness", "race", "wake" };

    internal static string Clean(string s) { var b = new StringBuilder(); foreach (char c in s.Trim().ToLowerInvariant()) if (char.IsAsciiLetterOrDigit(c)) b.Append(c); else if (b.Length > 0 && b[^1] != '-') b.Append('-'); return b.ToString().Trim('-') is { Length: > 0 } r ? r[..Math.Min(24, r.Length)] : "nameless"; }
    internal static string Another() => $"{WordA[Random.Shared.Next(WordA.Length)]}-{WordB[Random.Shared.Next(WordB.Length)]}";

    internal static string MorseSoFar(string code, float t)
    {
        var b = new StringBuilder(); float at = 0;
        foreach (char c in code) { if (at * Sim.Dot > t) break; b.Append(c == '.' ? '·' : c == '-' ? '−' : ' '); at += c == '.' ? 2 : c == '-' ? 4 : 2; }
        return b.ToString();
    }

    internal static string Verdict(Sim s)
    {
        if (s.Relieved) return "Relieved of the light";
        if (s.Lost == 0) return "Every ship home"; float f = s.SoulsHome / (float)s.SoulsExpected;
        return f > .9f ? "Keeper of the light" : f > .7f ? "A hard night, well kept" : "Dawn, at least";
    }

    internal static string Marks(Sim s) { var b = new StringBuilder(); foreach (var k in s.Ships) b.Append(k.Home ? '▲' : k.Lost ? '✕' : '·'); return b.ToString(); }
    internal static string Card(Sim s) => $"SKERRYLIGHT · {s.Seed}\n{Marks(s)}\n{Verdict(s)}. {s.SoulsHome}{(s.Relieved ? "" : "/" + s.SoulsExpected)} souls home, {s.Lost} ship{(s.Lost == 1 ? "" : "s")} lost.";
}

#if !BROWSER
static class Logbook
{
    static string FileName => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolderOption.Create), "skerrylight", "log.tsv");
    public static void Add(Sim s)
    {
        try { Directory.CreateDirectory(Path.GetDirectoryName(FileName)); File.AppendAllText(FileName, $"{DateTime.Now:yyyy-MM-dd HH:mm}\t{s.Seed}\t{(s.Relieved ? "relieved" : "dawn")}\t{s.SoulsHome}\t{s.SoulsExpected}\t{s.Lost}\n"); } catch { }
    }
    public static string Read()
    {
        try
        {
            int nights = 0, dawns = 0, best = -1; string on = "";
            foreach (var l in File.ReadLines(FileName)) { var f = l.Split('\t'); if (f.Length < 6) continue; nights++; if (f[2] == "dawn") dawns++; if (int.TryParse(f[3], out int v) && v > best) { best = v; on = f[1]; } }
            return nights == 0 ? null : $"{nights} {(nights == 1 ? "night" : "nights")} kept, {dawns} to dawn · best {best} souls on {on}";
        }
        catch { return null; }
    }
}
#endif
