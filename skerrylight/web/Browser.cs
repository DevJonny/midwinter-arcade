// The browser shell: JavaScript calls Frame() once per animation frame and gets back
// a picture (through blit) and a small JSON note of what to show and which sounds to play.
using System.Globalization;
using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text;

[SupportedOSPlatform("browser")]
static partial class Web
{
    const float Dt = 1 / 30f;
    static Renderer view; static Sim sim, backdrop; static Mate mate;
    static byte[] rgba = []; static bool eve, playing, paused, rang; static float clock, acc, turn, focusBy, focusHold; static float? aim;
    static bool shutter, horn;
    static readonly List<(float x, float y, string text, int rgb)> labels = new();
    static readonly List<string> sounds = new();
    static readonly List<(string Name, float Pan, Func<float[]> Make)> voices = Synth.All();

    [JSImport("blit", "skerrylight")] static partial void Blit([JSMarshalAs<JSType.MemoryView>] Span<byte> rgba, int w, int h);

    [JSExport] internal static void Init(int year, int month, int day)
    {
        var today = new DateTime(year, month, day); eve = today is { Month: 12, Day: 24 };
        view = new Renderer(true, today) { Labels = labels };
        backdrop = new Sim("title") { Focus = .25f, T = 150, Aim = -2.6f };
    }
    [JSExport] internal static void Resize(int w, int h) { view.ResizePixels(w, h); rgba = new byte[w * h * 4]; }

    [JSExport] internal static string Start(string name, bool demo)
    {
        string seed = string.IsNullOrWhiteSpace(name) ? Game.Another() : Game.Clean(name);
        sim = new Sim(seed); mate = demo ? new Mate() : null; view.Clear(); playing = true; paused = rang = false; acc = turn = focusBy = focusHold = 0; aim = null; shutter = horn = false;
        return seed;
    }
    [JSExport] internal static void Leave() { playing = false; view.Clear(); }
    [JSExport] internal static void Pause(bool on) => paused = on;
    [JSExport] internal static void AimAt(double px, double py)
    {
        float x = view.WX((float)px) - Sim.LX, y = view.WY((float)py) - Sim.LY; if (x * x + y * y > 9) aim = MathF.Atan2(y, x);
    }
    [JSExport] internal static void Turn(double dir) { turn = (float)dir; if (dir != 0) aim = null; }
    [JSExport] internal static void FocusHold(double dir) => focusHold = (float)dir;
    [JSExport] internal static void FocusBy(double d) => focusBy += (float)d;
    [JSExport] internal static void FocusTo(double v) { if (sim != null) focusBy = (float)v - sim.Focus; }
    [JSExport] internal static void Shutter() => shutter = !shutter;
    [JSExport] internal static void Horn() => horn = true;

    [JSExport] internal static int VoiceCount() => voices.Count;
    [JSExport] internal static string VoiceName(int i) => voices[i].Name;
    [JSExport] internal static double VoicePan(int i) => voices[i].Pan;
    [JSExport] internal static byte[] Voice(int i) { var w = voices[i].Make(); for (int k = 0; k < w.Length; k++) w[k] = MathF.Tanh(w[k]); var b = new byte[w.Length * 4]; Buffer.BlockCopy(w, 0, b, 0, b.Length); return b; }

    // Used by the tests: play a whole night with the mate, as fast as possible.
    [JSExport] internal static void Skip(double to) { var m = mate ?? new Mate(); while (!sim.Over && sim.T < to) { sim.Step(Dt, m.Think(sim, Dt)); sim.Events.Clear(); } }

    [JSExport] internal static string Frame(double seconds)
    {
        float dt = (float)Math.Min(.1, seconds); clock += dt; labels.Clear(); sounds.Clear();
        if (!playing)
        {
            backdrop.Aim = M.Wrap(backdrop.Aim + dt * .55f); view.Scene(backdrop, clock, true); view.Title(backdrop, "SKERRYLIGHT", 14); Show();
            return "{\"mode\":\"title\"}";
        }
        if (!paused && !sim.Over)
        {
            for (acc += dt; acc >= Dt; acc -= Dt)
            {
                var inp = mate != null ? mate.Think(sim, Dt) : new Input { Aim = aim, Turn = turn, Focus = focusBy + focusHold * .9f * Dt, Shutter = shutter, Horn = horn };
                focusBy = 0; shutter = horn = false; sim.Step(Dt, inp);
            }
            foreach (var e in sim.Events) { view.Ring(e, clock); if (Synth.For(e) is string n) sounds.Add(n); }
            sim.Events.Clear();
            if (eve && !rang && sim.T > 238) { rang = true; if (sim.T < 245) sounds.Add("far"); }
        }
        view.Scene(sim, clock); Show();
        return Note();
    }
    static void Show() { view.Pixels(rgba); Blit(rgba, view.PW, view.PH); }

    static string Note()
    {
        var b = new StringBuilder("{"); var s = sim;
        void Str(string k, string v) { b.Append('"').Append(k).Append("\":\"").Append(v.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\n", "\\n")).Append("\","); }
        void Num(string k, float v) => b.Append('"').Append(k).Append("\":").Append(v.ToString("0.###", CultureInfo.InvariantCulture)).Append(',');
        Str("mode", s.Over ? "over" : "play"); Str("clock", s.Clock); Str("seed", s.Seed);
        Num("t", s.T); Num("oil", s.Oil); Num("focus", s.Focus); Num("open", s.Open ? 1 : 0); Num("horns", s.Horns); Num("lost", s.Lost); Num("souls", s.SoulsHome);
        if (s.MorseText != null && s.T - s.MorseT0 < Sim.MorseLength(s.MorseText) + 11)
        {
            float a = s.T - s.MorseT0; Str("morse", Game.MorseSoFar(s.MorseText, a)); if (a > Sim.MorseLength(s.MorseText) + .5f) Str("plain", s.MorsePlain);
        }
        if (s.Log.Count > 0 && s.T - s.Log[^1].T < 7) { Str("log", s.Log[^1].Text); Num("tone", s.Log[^1].Tone); }
        if (s.Over)
        {
            Str("verdict", Game.Verdict(s)); Str("card", Game.Card(s)); Num("relieved", s.Relieved ? 1 : 0); Num("expected", s.SoulsExpected); Str("marks", Game.Marks(s));
            Str("gone", string.Join("\n", s.Ships.FindAll(k => k.Lost).ConvertAll(k => $"the {k.Name}, {k.Souls} souls")));
        }
        b.Append("\"labels\":["); for (int i = 0; i < labels.Count; i++) { var l = labels[i]; if (i > 0) b.Append(','); b.Append(CultureInfo.InvariantCulture, $"[{l.x:0.#},{l.y:0.#},\"{l.text}\",{l.rgb}]"); }
        b.Append("],\"sounds\":["); for (int i = 0; i < sounds.Count; i++) { if (i > 0) b.Append(','); b.Append('"').Append(sounds[i]).Append('"'); }
        return b.Append("]}").ToString();
    }

    // A fingerprint of a night's chart and timetable, to check that every build makes the same one.
    [JSExport] internal static string Fingerprint(string seed)
    {
        var s = new Sim(seed); var b = new StringBuilder(); b.Append(CultureInfo.InvariantCulture, $"{s.Rocks.Count} {s.HarbourY:0.0}");
        foreach (var k in s.Ships) b.Append(CultureInfo.InvariantCulture, $" {k.Name[0]}{k.Arrive:0.0},{k.X:0.0},{k.Y:0.0}");
        return b.ToString();
    }
}
