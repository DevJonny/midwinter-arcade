#!/usr/bin/env dotnet
#:property Nullable=disable
#:property InvariantGlobalization=true
#:property AssemblyName=rockpool
#:property Optimize=true
#:property ConcurrentGarbageCollection=false
#:property TieredPGO=false

// ROCKPOOL: the programs running on your Mac, as creatures in a rock pool.
//
//   dotnet run rockpool.cs                 your machine
//   dotnet run rockpool.cs -- --demo       a made-up Mac, to see everything it can do
//   dotnet run rockpool.cs -- --check      print what it can read here, and test the reading
//   dotnet run rockpool.cs -- --help       the rest
//
// It only looks. The only programs it ever starts are ps, vm_stat, pmset and sysctl, and
// there is no code in here that signals, stops or changes another process.
//
// One file, no packages. Read in this order: Read (what ps and friends say), Names (who is
// who), Look (which creature), Pool (how they live), Canvas and Art (the picture), App.

using System.Diagnostics;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;

return App.Run(args);

static class M
{
    public static float Clamp(float v, float a, float b) => v < a ? a : v > b ? b : v;
    public static float Sat(float v) => v < 0 ? 0 : v > 1 ? 1 : v;
    public static float Lerp(float a, float b, float t) => a + (b - a) * t;
    public static float Smooth(float a, float b, float v) { v = Sat((v - a) / (b - a)); return v * v * (3 - 2 * v); }
    public static float Ease(float v, float to, float rate, float dt) => v + (to - v) * (1 - MathF.Exp(-rate * dt));
    public static float H(int x, int y)
    {
        unchecked { uint h = (uint)(x * 374761393 + y * 668265263); h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 0xffff) / 65535f; }
    }
    public static float Noise(float x, float y)
    {
        int ix = (int)MathF.Floor(x), iy = (int)MathF.Floor(y); float fx = x - ix, fy = y - iy;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        return Lerp(Lerp(H(ix, iy), H(ix + 1, iy), fx), Lerp(H(ix, iy + 1), H(ix + 1, iy + 1), fx), fy);
    }
    // The same on every run and every machine, unlike string.GetHashCode: an app keeps its creature.
    public static uint Hash(string s, uint salt = 0)
    {
        unchecked { uint h = 2166136261 ^ (salt * 2654435761); foreach (char c in s) h = (h ^ c) * 16777619; h ^= h >> 15; h *= 2246822519; return h ^ (h >> 13); }
    }
    public static float HashF(string s, uint salt) => (Hash(s, salt) & 0xffff) / 65536f;
}

record struct C(float R, float G, float B)
{
    public static C Hex(int v) => new(v >> 16 & 255, v >> 8 & 255, v & 255);
    public static C Hsl(float h, float s, float l)
    {
        h -= MathF.Floor(h); float a = s * MathF.Min(l, 1 - l);
        float F(float n) { float k = (n + h * 12) % 12; return 255 * (l - a * MathF.Max(-1, MathF.Min(MathF.Min(k - 3, 9 - k), 1))); }
        return new(F(0), F(8), F(4));
    }
    public C To(C o, float t) => new(M.Lerp(R, o.R, t), M.Lerp(G, o.G, t), M.Lerp(B, o.B, t));
    public static C operator +(C a, C b) => new(a.R + b.R, a.G + b.G, a.B + b.B);
    public static C operator *(C c, float k) => new(c.R * k, c.G * k, c.B * k);
    public int Rgb => (int)M.Clamp(R, 0, 255) << 16 | (int)M.Clamp(G, 0, 255) << 8 | (int)M.Clamp(B, 0, 255);
}

// ───────────────────────────── Read: what the machine says ─────────────────────────────

class Proc
{
    public int Pid, Ppid, Uid; public long Rss; public double CpuTime, Age; public string Path;
    public float Cpu;          // percent of one core since the last look
}

class Snapshot
{
    public List<Proc> Procs = new(); public double MemUsed, MemTotal = 1; public int Battery = -1; public bool Plugged;
    public int Cores = 1; public float Load; public string Problem;
}

static class Parse
{
    // One line of: ps -axo pid=,ppid=,uid=,rss=,time=,etime=,comm=
    // On macOS comm is the whole path, spaces and all, so it goes last and takes the rest of the line.
    public static List<Proc> Ps(string text)
    {
        var list = new List<Proc>(700);
        foreach (var raw in text.AsSpan().EnumerateLines())
        {
            var s = raw; if (!Int(ref s, out int pid) || !Int(ref s, out int ppid) || !Int(ref s, out int uid)) continue;
            var rss = Word(ref s); var time = Word(ref s); var etime = Word(ref s); var path = s.Trim();
            if (path.Length == 0) continue;
            long.TryParse(rss, out long kb);
            list.Add(new Proc { Pid = pid, Ppid = ppid, Uid = uid, Rss = kb * 1024, CpuTime = Clock(time), Age = Clock(etime), Path = path.ToString() });
        }
        return list;
    }
    static ReadOnlySpan<char> Word(ref ReadOnlySpan<char> s)
    {
        s = s.TrimStart(); int i = s.IndexOf(' '); if (i < 0) i = s.Length; var w = s[..i]; s = s[i..]; return w;
    }
    static bool Int(ref ReadOnlySpan<char> s, out int v) => int.TryParse(Word(ref s), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out v);

    // [[dd-]hh:]mm:ss with optional hundredths. macOS writes CPU time as minutes:seconds.hundredths and
    // lets the minutes run past 60; elapsed time has days and hours. Anything else ("-") counts as zero.
    public static double Clock(ReadOnlySpan<char> s)
    {
        double days = 0, v = 0; int d = s.IndexOf('-');
        if (d > 0) { double.TryParse(s[..d], NumberStyles.None, CultureInfo.InvariantCulture, out days); s = s[(d + 1)..]; } else if (d == 0) return 0;
        while (s.Length > 0)
        {
            int i = s.IndexOf(':'); var part = i < 0 ? s : s[..i]; s = i < 0 ? default : s[(i + 1)..];
            int comma = part.IndexOf(','); double n;
            if (comma >= 0) { if (!double.TryParse(string.Concat(part[..comma], ".", part[(comma + 1)..]), NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out n)) return 0; }
            else if (!double.TryParse(part, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out n)) return 0;
            v = v * 60 + n;
        }
        return v + days * 86400;
    }

    // Close to Activity Monitor's "Memory Used": app memory (anonymous less purgeable) + wired + compressed.
    public static double VmStat(string text)
    {
        double page = 4096, anon = 0, purge = 0, wired = 0, comp = 0;
        foreach (var line in text.Split('\n'))
        {
            int p = line.IndexOf("page size of ", StringComparison.Ordinal);
            if (p >= 0) { var w = line[(p + 13)..].Split(' ')[0]; if (double.TryParse(w, NumberStyles.None, CultureInfo.InvariantCulture, out double ps)) page = ps; continue; }
            int c = line.LastIndexOf(':'); if (c < 0 || !double.TryParse(line[(c + 1)..].Trim().TrimEnd('.'), NumberStyles.None, CultureInfo.InvariantCulture, out double v)) continue;
            switch (line[..c].Trim()) { case "Anonymous pages": anon = v; break; case "Pages purgeable": purge = v; break; case "Pages wired down": wired = v; break; case "Pages occupied by compressor": comp = v; break; }
        }
        return (Math.Max(0, anon - purge) + wired + comp) * page;
    }

    // pmset -g batt. A Mac without a battery has no "%;" anywhere, and gives -1.
    public static (int pct, bool plugged) Batt(string text)
    {
        bool ac = text.Contains("'AC Power'"); int i = text.IndexOf("%;", StringComparison.Ordinal); if (i < 0) return (-1, ac);
        int j = i; while (j > 0 && char.IsAsciiDigit(text[j - 1])) j--;
        return (int.TryParse(text.AsSpan(j, i - j), out int v) ? Math.Clamp(v, 0, 100) : -1, ac);
    }
}

interface ISource { string Ps(); double MemTotal(); double MemUsed(); (int, bool) Battery(); string Args(int pid); int Cores { get; } double Now { get; } int Uid { get; } }

class Machine : ISource
{
    [DllImport("libc")] static extern uint getuid();
    static readonly bool mac = OperatingSystem.IsMacOS();
    readonly Stopwatch clock = Stopwatch.StartNew();
    public int Cores => Environment.ProcessorCount;
    public double Now => clock.Elapsed.TotalSeconds;
    public int Uid { get; } = (int)getuid();
    public static int Helper;                            // the ps we started, so it can be left out of the pool

    static string Ask(string exe, params string[] args)
    {
        // All three streams are redirected so .NET leaves the terminal's settings alone.
        var si = new ProcessStartInfo(exe) { RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true, UseShellExecute = false };
        foreach (var a in args) si.ArgumentList.Add(a);
        si.Environment["LC_ALL"] = "C";                  // decimal points, not commas
        using var p = Process.Start(si); Helper = p.Id; p.StandardInput.Close(); p.ErrorDataReceived += (_, _) => { }; p.BeginErrorReadLine();
        string s = p.StandardOutput.ReadToEnd(); p.WaitForExit(); return s;
    }
    static string Try(string exe, params string[] args) { try { return Ask(exe, args); } catch (Exception) { return ""; } }

    public string Ps() => Ask("/bin/ps", "-axo", "pid=,ppid=,uid=,rss=,time=,etime=,comm=");
    public string Args(int pid) => Try("/bin/ps", "-ww", "-o", "args=", "-p", pid.ToString(CultureInfo.InvariantCulture)).Trim();
    public double MemTotal() => mac ? (double.TryParse(Try("/usr/sbin/sysctl", "-n", "hw.memsize").Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out double v) ? v : 0) : Info("MemTotal:");
    public double MemUsed() => mac ? Parse.VmStat(Try("/usr/bin/vm_stat")) : Info("MemTotal:") - Info("MemAvailable:");
    public (int, bool) Battery() => mac ? Parse.Batt(Try("/usr/bin/pmset", "-g", "batt")) : (-1, true);
    static double Info(string key)
    {
        try { foreach (var l in File.ReadLines("/proc/meminfo")) if (l.StartsWith(key)) return double.Parse(l[key.Length..].Replace("kB", "").Trim(), CultureInfo.InvariantCulture) * 1024; } catch (IOException) { }
        return 0;
    }
}

// Turns two looks at CPU time into "how busy since last time".
class Watcher(ISource src)
{
    readonly Dictionary<int, (double cpu, string path)> last = new(); double lastT = -1, total, used, memT = -99, battT = -999; (int p, bool ac) batt = (-1, false);
    public Snapshot Look()
    {
        var s = new Snapshot { Cores = Math.Max(1, src.Cores) };
        try
        {
            var procs = Parse.Ps(src.Ps()); double now = src.Now, dt = now - lastT;
            if (procs.Count == 0) s.Problem = "ps answered, but not in a form rockpool understands. Try --check.";
            foreach (var p in procs)
            {
                if (p.Pid == Machine.Helper || p.Pid <= 0 || OperatingSystem.IsLinux() && (p.Ppid == 2 || p.Pid == 2) && p.Rss == 0) continue;      // Linux's kernel threads aren't programs
                if (lastT >= 0 && last.TryGetValue(p.Pid, out var b) && b.path == p.Path && p.CpuTime >= b.cpu) p.Cpu = (float)((p.CpuTime - b.cpu) / Math.Max(.2, dt) * 100);
                else if (lastT >= 0 && p.Age <= dt + 1) p.Cpu = (float)(p.CpuTime / Math.Max(1, p.Age) * 100);     // born since the last look
                p.Cpu = Math.Min(p.Cpu, s.Cores * 100); s.Load += p.Cpu; s.Procs.Add(p);
            }
            last.Clear(); foreach (var p in procs) last[p.Pid] = (p.CpuTime, p.Path);
            lastT = now; s.Load = M.Sat(s.Load / 100 / s.Cores);
            if (total <= 0) total = src.MemTotal();
            if (now - memT > 9) { used = src.MemUsed(); memT = now; }
            if (now - battT > 60) { batt = src.Battery(); battT = now; }
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException or InvalidOperationException) { s.Problem = "could not run ps: " + e.Message; }
        s.MemTotal = Math.Max(1, total); s.MemUsed = used; s.Battery = batt.p; s.Plugged = batt.ac; return s;
    }
}

// ───────────────────────────── Names: who is who ─────────────────────────────

enum Kind { App, Tool, Daemon }

static class Names
{
    // The family a program belongs to, the program's own name, and roughly what sort of thing it is.
    public static (string app, string exe, Kind kind, bool main) Of(Proc p)
    {
        string path = p.Path; if (path.StartsWith('(') && path.EndsWith(')')) path = path[1..^1];
        if (path.EndsWith("<defunct>")) path = path[..^9].Trim();
        string exe = path[(path.LastIndexOf('/') + 1)..]; if (exe.StartsWith('-')) exe = exe[1..]; if (exe.Length == 0) exe = path;
        if (exe.StartsWith("com.apple.WebKit.")) return ("Safari", exe[10..], Kind.App, false);
        int a = path.IndexOf(".app/", StringComparison.Ordinal);
        if (a > 0)
        {
            int s = path.LastIndexOf('/', a) + 1; string app = path[s..a], rest = path[(a + 5)..];
            bool shown = path.Contains("/Applications/") || !path.StartsWith("/System/") && !path.StartsWith("/usr/") && !path.StartsWith("/Library/") || app is "Finder";
            if (shown) return (app, exe, Kind.App, rest.StartsWith("Contents/MacOS/") && !rest.Contains(".app/") && !rest.Contains("/Helpers/"));
            return (app, exe, Kind.Daemon, true);
        }
        if (path.StartsWith("/System/") || path.StartsWith("/usr/libexec/") || path.StartsWith("/usr/sbin/") || path.StartsWith("/sbin/") || path.StartsWith("/Library/") || exe is "login" or "launchd") return (exe, exe, Kind.Daemon, true);
        return (exe, exe, p.Ppid <= 1 ? Kind.Daemon : Kind.Tool, true);
    }

    public static string About(string app, string exe, Kind kind, string path)
    {
        if (about.TryGetValue(exe, out var d) || about.TryGetValue(app, out d)) return d;
        if (exe.StartsWith("WebKit.")) return exe.Contains("WebContent") ? "a web page, in Safari or another app" : "loads pages for Safari and other apps";
        string s = exe.Contains("Renderer") ? "a tab or window of " + app : exe.Contains("GPU") ? "draws the screen for " + app : exe.Contains("Plugin") ? "runs extensions for " + app : exe.Contains("Crash") || exe.Contains("crashpad") ? "waits in case " + app + " crashes" : exe.Contains("Helper") ? "a helper of " + app : null;
        if (s != null) return s;
        if (kind == Kind.App) return exe == app ? "an app" : "part of " + app;
        if (path.EndsWith(".appex/Contents/MacOS/" + exe)) return "an extension that macOS runs for an app";
        if (path.Contains(".xpc/")) return "a small service that macOS runs for an app";
        if (path.StartsWith("/System/") || path.StartsWith("/usr/")) return kind == Kind.Tool ? "a command that comes with macOS" : "part of macOS";
        if (path.Contains("/homebrew/") || path.Contains("/Cellar/")) return "installed with Homebrew";
        return kind == Kind.Tool ? "a command-line program" : path.StartsWith("/Library/") ? "installed background service" : "runs in the background";
    }

    static readonly Dictionary<string, string> about = new()
    {
        ["launchd"] = "the first process; starts all the others", ["WindowServer"] = "draws every window on the screen", ["loginwindow"] = "looks after your login session",
        ["mds"] = "Spotlight: watches for changed files", ["mds_stores"] = "Spotlight: keeps the search index", ["mdworker_shared"] = "Spotlight: reads files to index them", ["corespotlightd"] = "Spotlight: search inside apps", ["Spotlight"] = "the search window",
        ["Dock"] = "the Dock, Mission Control and the wallpaper", ["Finder"] = "files, folders and the desktop", ["ControlCenter"] = "Control Centre and menu bar items", ["Control Centre"] = "Control Centre and menu bar items", ["SystemUIServer"] = "some of the menu bar", ["NotificationCenter"] = "notifications and widgets",
        ["coreaudiod"] = "all sound in and out", ["bluetoothd"] = "Bluetooth", ["airportd"] = "Wi-Fi", ["mDNSResponder"] = "looks up internet and local names", ["configd"] = "network settings", ["symptomsd"] = "watches network quality", ["nsurlsessiond"] = "downloads in the background for apps", ["networkserviceproxy"] = "Private Relay and network proxies",
        ["cloudd"] = "iCloud data for apps", ["bird"] = "iCloud Drive", ["fileproviderd"] = "cloud folders in Finder", ["photolibraryd"] = "the Photos library", ["photoanalysisd"] = "finds faces and scenes in Photos", ["mediaanalysisd"] = "finds text and objects in pictures",
        ["backupd"] = "Time Machine", ["fseventsd"] = "notes which files change", ["trustd"] = "checks certificates", ["syspolicyd"] = "Gatekeeper: checks apps are safe to open", ["XprotectService"] = "checks files for malware", ["tccd"] = "asks and remembers privacy permissions", ["securityd"] = "keychain and security", ["opendirectoryd"] = "users and groups", ["sandboxd"] = "keeps apps in their sandboxes", ["endpointsecurityd"] = "tells security software what runs",
        ["powerd"] = "sleep, wake and battery", ["thermalmonitord"] = "watches temperature", ["logd"] = "collects system logs", ["syslogd"] = "older system logs", ["distnoted"] = "passes messages between apps", ["cfprefsd"] = "reads and writes preferences", ["UserEventAgent"] = "starts things when events happen", ["locationd"] = "location", ["sharingd"] = "AirDrop, Handoff and sharing", ["rapportd"] = "talks to your other Apple devices", ["identityservicesd"] = "iMessage and FaceTime sign-in", ["apsd"] = "push notifications", ["softwareupdated"] = "looks for macOS updates", ["suggestd"] = "suggestions from mail and messages", ["duetexpertd"] = "app suggestions", ["biomed"] = "keeps on-device activity for suggestions", ["knowledge-agent"] = "keeps on-device activity for suggestions", ["runningboardd"] = "decides which apps may run in the background", ["usbd"] = "USB devices", ["hidd"] = "keyboard, mouse and trackpad", ["diskarbitrationd"] = "disks coming and going", ["watchdogd"] = "restarts the Mac if it hangs", ["Siri"] = "Siri", ["triald"] = "Apple's feature settings", ["studentd"] = "Classroom", ["AirPlayXPCHelper"] = "AirPlay", ["login"] = "signed you in to a terminal window", ["dasd"] = "schedules background work", ["contextstored"] = "tracks device state for scheduling", ["lsd"] = "knows which app opens what", ["iconservicesagent"] = "draws app and file icons", ["pboard"] = "the clipboard", ["callservicesd"] = "phone and FaceTime calls", ["WindowManager"] = "Stage Manager and window tiling", ["accountsd"] = "your internet accounts", ["secd"] = "iCloud Keychain", ["remindd"] = "Reminders", ["CalendarAgent"] = "Calendar", ["akd"] = "Apple Account sign-in",
        ["zsh"] = "a shell: a terminal window's command line", ["bash"] = "a shell", ["fish"] = "a shell", ["tmux"] = "keeps terminal sessions alive", ["ssh"] = "a connection to another machine", ["ssh-agent"] = "holds your SSH keys", ["vim"] = "text editor", ["nvim"] = "text editor", ["git"] = "version control",
        ["node"] = "runs JavaScript", ["bun"] = "runs JavaScript", ["deno"] = "runs JavaScript", ["python3"] = "runs Python", ["Python"] = "runs Python", ["python"] = "runs Python", ["ruby"] = "runs Ruby", ["java"] = "runs Java", ["dotnet"] = "runs .NET programs", ["rockpool"] = "this rock pool", ["claude"] = "Claude Code", ["cargo"] = "builds Rust", ["rustc"] = "compiles Rust", ["go"] = "builds Go", ["clang"] = "compiles C and C++", ["swift-frontend"] = "compiles Swift", ["VBCSCompiler"] = "compiles C# and stays warm for next time", ["MSBuild"] = "builds .NET projects", ["ffmpeg"] = "converts video and sound", ["postgres"] = "PostgreSQL database", ["redis-server"] = "Redis", ["mysqld"] = "MySQL database",
        ["Google Chrome"] = "web browser", ["Safari"] = "web browser", ["Firefox"] = "web browser", ["Arc"] = "web browser", ["Microsoft Edge"] = "web browser", ["Slack"] = "team chat", ["Spotify"] = "music", ["Music"] = "music", ["Mail"] = "email", ["Messages"] = "messages", ["Xcode"] = "Apple's development tools", ["Visual Studio Code"] = "code editor", ["Rider"] = "code editor for .NET", ["Terminal"] = "a terminal", ["iTerm"] = "a terminal", ["iTerm2"] = "a terminal", ["Ghostty"] = "a terminal", ["Claude"] = "the Claude app", ["Docker"] = "containers", ["Docker Desktop"] = "containers", ["com.docker.backend"] = "Docker's engine room", ["com.docker.virtualization"] = "the virtual machine containers run in", ["Photos"] = "photos", ["Notes"] = "notes", ["Calendar"] = "calendar", ["Steam"] = "games", ["Discord"] = "chat",
    };
}

// ───────────────────────────── Look: which creature ─────────────────────────────

enum Sp { Fish, Jelly, Octopus, Seahorse, Eel, Crab, Hermit, Prawn, Slug, Barnacle, Limpet, Mussel, Urchin, Star, Anemone }

class Look
{
    public Sp Sp; public int Form, Pat; public C A, B, Acc; public string Noun;
    static readonly string[] forms = { "blenny", "goby", "wrasse", "john dory", "lumpsucker" }, pats = { "plain", "banded", "striped", "spotted", "two-tone", "masked" };
    public static readonly float[] Deep = { .23f, .29f, .36f, .58f, .54f };
    public bool Floor => Sp is Sp.Crab or Sp.Hermit or Sp.Slug;
    public bool Fixed => Sp >= Sp.Barnacle;

    static Look K(Sp sp, int a, int b, int acc, int form = 0, int pat = 0) => new() { Sp = sp, A = C.Hex(a), B = C.Hex(b), Acc = C.Hex(acc), Form = form, Pat = pat };
    static readonly Dictionary<string, Look> known = new()
    {
        ["Google Chrome"] = K(Sp.Fish, 0xf2c230, 0xe0483a, 0x3fa757, 2, 1), ["Safari"] = K(Sp.Fish, 0x3fa9f5, 0xf4f8ff, 0xff5a4d, 3, 1), ["Firefox"] = K(Sp.Fish, 0xff8a1e, 0x8a3ffc, 0xffd23f, 2, 4), ["Arc"] = K(Sp.Fish, 0xff7a8a, 0x5a63ff, 0xfff0e0, 1, 4), ["Microsoft Edge"] = K(Sp.Fish, 0x25b8c4, 0x1c6fd0, 0x7be08a, 2, 2),
        ["Slack"] = K(Sp.Jelly, 0xc25fd0, 0x36c5f0, 0xecb22e), ["Discord"] = K(Sp.Jelly, 0x7a86ff, 0xd6daff, 0xffffff), ["Messages"] = K(Sp.Jelly, 0x5fe07a, 0xe8ffe8, 0xffffff), ["Mail"] = K(Sp.Jelly, 0x6bb8ff, 0xf2f8ff, 0xffffff),
        ["Spotify"] = K(Sp.Seahorse, 0x37d667, 0x178a3e, 0xd8ffe0), ["Music"] = K(Sp.Seahorse, 0xff5c78, 0xd02f58, 0xffd8e0), ["Xcode"] = K(Sp.Octopus, 0x3d8bff, 0x1f55c4, 0xbfe0ff), ["Docker"] = K(Sp.Octopus, 0x35a7f0, 0x1b6fb8, 0xffffff), ["Docker Desktop"] = K(Sp.Octopus, 0x35a7f0, 0x1b6fb8, 0xffffff),
        ["Visual Studio Code"] = K(Sp.Fish, 0x2f9df0, 0x0f5fae, 0xc8ecff, 0, 2), ["Rider"] = K(Sp.Fish, 0xe0407a, 0x30234a, 0xffb03a, 0, 1), ["Finder"] = K(Sp.Fish, 0x4fb8ff, 0xf0f6fa, 0x1d4f8a, 4, 4), ["Claude"] = K(Sp.Octopus, 0xd97757, 0xa8502f, 0xffe6d6), ["claude"] = K(Sp.Crab, 0xd97757, 0xa8502f, 0xffe6d6),
        ["Terminal"] = K(Sp.Fish, 0x4a5560, 0x9fe8a8, 0xe8ffe8, 4, 5), ["iTerm"] = K(Sp.Fish, 0x4a5560, 0x58d68d, 0xf4d03f, 4, 1), ["iTerm2"] = K(Sp.Fish, 0x4a5560, 0x58d68d, 0xf4d03f, 4, 1), ["Ghostty"] = K(Sp.Jelly, 0xdfe6ff, 0x5a78e8, 0xffffff), ["Steam"] = K(Sp.Fish, 0x44607c, 0xc6d8e8, 0x66c0f4, 2, 5), ["Photos"] = K(Sp.Fish, 0xffb340, 0xe85a9a, 0x5ac8e8, 3, 1), ["Notes"] = K(Sp.Fish, 0xffd84a, 0xfffbe8, 0xc08a20, 4, 4), ["Calendar"] = K(Sp.Fish, 0xf4f4f4, 0xe84a40, 0x404040, 1, 5),
        ["zsh"] = K(Sp.Hermit, 0xe8c49a, 0xa8643c, 0xe8694a), ["bash"] = K(Sp.Hermit, 0xb8c4d0, 0x5a6a80, 0xe8894a), ["fish"] = K(Sp.Fish, 0xff9e6b, 0xffe2c8, 0x40d0c0, 1, 2), ["python3"] = K(Sp.Eel, 0x4a8fd0, 0xffd848, 0xffffff), ["Python"] = K(Sp.Eel, 0x4a8fd0, 0xffd848, 0xffffff), ["python"] = K(Sp.Eel, 0x4a8fd0, 0xffd848, 0xffffff),
        ["node"] = K(Sp.Prawn, 0x7ed957, 0x3f8f35, 0xe0ffd0), ["bun"] = K(Sp.Prawn, 0xffe6c8, 0xd89a78, 0xff9ab0), ["dotnet"] = K(Sp.Crab, 0x8a5cf0, 0x5227b8, 0xe0d0ff), ["java"] = K(Sp.Slug, 0xd0703a, 0x5a8fc0, 0xffe0c0), ["ruby"] = K(Sp.Crab, 0xe02f45, 0x901828, 0xffc0c8), ["rockpool"] = K(Sp.Slug, 0xff7ab8, 0xfff0a0, 0x70f0e0),
        ["cargo"] = K(Sp.Crab, 0xe8622c, 0xa83c14, 0xffd8c0), ["rustc"] = K(Sp.Crab, 0xe8622c, 0xa83c14, 0xffd8c0), ["swift-frontend"] = K(Sp.Prawn, 0xff7a3c, 0xd04a1c, 0xffe0d0), ["clang"] = K(Sp.Prawn, 0xc8d0dc, 0x7a8898, 0xffffff),
        ["launchd"] = K(Sp.Limpet, 0xf0d890, 0x9a7a40, 0xffffff), ["WindowServer"] = K(Sp.Anemone, 0xff6fa8, 0x9a2f68, 0xffd0ec), ["mds_stores"] = K(Sp.Anemone, 0xffb84a, 0x9a5a1c, 0xfff0b0), ["mds"] = K(Sp.Anemone, 0xe89a3a, 0x8a4a1c, 0xffe8a0), ["mdworker_shared"] = K(Sp.Barnacle, 0xffc870, 0xa87038, 0xffe8b0), ["coreaudiod"] = K(Sp.Anemone, 0x6fe0c8, 0x23786c, 0xe0fff4), ["Dock"] = K(Sp.Star, 0xff9a4a, 0xd8602a, 0xffe0b0), ["postgres"] = K(Sp.Mussel, 0x4f74a8, 0x24385c, 0xa8c8f0),
    };

    public static Look For(string app, Kind kind)
    {
        if (!known.TryGetValue(app, out var k))
        {
            float h = M.HashF(app, 1), r = M.HashF(app, 2), q = M.HashF(app, 3);
            var a = C.Hsl(h, .55f + .35f * M.HashF(app, 4), .52f + .14f * M.HashF(app, 5)); var b = r < .3f ? C.Hex(0xf6efdc) : r < .5f ? C.Hsl(h, .5f, .24f) : C.Hsl(h + (r < .75f ? .5f : .14f), .7f, .55f);
            k = new Look { A = a, B = b, Acc = C.Hsl(h + .4f, .8f, .72f), Form = (int)(M.HashF(app, 6) * 5), Pat = (int)(M.HashF(app, 7) * 6) };
            k.Sp = kind == Kind.App ? (q < .68f ? Sp.Fish : q < .84f ? Sp.Jelly : q < .92f ? Sp.Octopus : Sp.Seahorse)
                 : kind == Kind.Tool ? (q < .3f ? Sp.Crab : q < .52f ? Sp.Prawn : q < .72f ? Sp.Slug : Sp.Fish)
                 : q < .46f ? Sp.Barnacle : q < .64f ? Sp.Limpet : q < .77f ? Sp.Mussel : q < .85f ? Sp.Urchin : q < .92f ? Sp.Star : Sp.Anemone;
            if (k.Sp == Sp.Barnacle) { k.A = a.To(C.Hex(0xe4dccb), .72f); k.B = k.A * .5f; }
            if (k.Sp == Sp.Limpet) { k.A = a.To(C.Hex(0xc8a878), .6f); k.B = k.A * .5f; }
            if (k.Sp == Sp.Mussel) { k.A = a.To(C.Hex(0x40507a), .7f); k.B = k.A * .45f; }
        }
        // A program known by name can still turn up as a daemon or the other way about; stuck things must be able to stick.
        if (kind == Kind.Daemon != k.Fixed) k = new Look { A = k.A, B = k.B, Acc = k.Acc, Form = k.Form, Pat = k.Pat, Sp = kind == Kind.Daemon ? Sp.Anemone : Sp.Crab };
        k.Noun = k.Sp switch
        {
            Sp.Fish => (k.Pat == 0 ? "" : pats[k.Pat] + " ") + forms[k.Form], Sp.Jelly => "jellyfish", Sp.Hermit => "hermit crab", Sp.Slug => "sea slug", Sp.Eel => "banded eel", Sp.Crab => "shore crab",
            Sp.Star => "starfish", _ => k.Sp.ToString().ToLowerInvariant()
        };
        return k;
    }
}

// ───────────────────────────── Pool: how they live ─────────────────────────────

class Family
{
    public string Name; public Look Look; public Kind Kind; public List<Critter> All = new(); public Critter Lead;
    public float HomeX, HomeY, Cpu; public bool Settled; public long Mem;
}

class Critter
{
    public Proc P; public Family Fam; public string Exe; public bool Main, Hidden, Placed;
    public float X, Y, VX, VY, TX, TY, Dir = 1, Turn = 1, Size = 1, Want = 1, Phase, Think, Wake, Grow, Jit;
    public float SX, SY, SPhase, STurn, SVX, SVY, Hold;                       // the pose last drawn; see Art.Pose
    public readonly float[] Hist = new float[40]; public int Seen;
    public double HotSince = -1; public int Cool; public float Puff;      // Puff > 0: it has run away with the CPU
    public bool Wild => HotSince >= 0;
    public float Cpu => P.Cpu;
}

class Bubble { public float X, Y, V, R, T; }

class Pool
{
    public const float Hot = 80, HotFor = 20;
    public float W, H, Top, Scale = 1; public float[] Floor;
    public readonly Dictionary<int, Critter> ByPid = new(); public readonly Dictionary<string, Family> Fams = new();
    public readonly List<Critter> Swim = new(), Stuck = new(); public readonly List<Bubble> Bubbles = new();
    public Snapshot Now = new(); public float Tide = .3f, Load, Surface; public double T; public int Under, Looks;
    public string News = ""; public double NewsAt = -99; public double Clock;      // Clock: seconds of real watching
    readonly Random rnd = new(7); readonly List<(float x, float y)> spots = new();

    public void Resize(int cols, int rows)
    {
        W = cols; H = rows * 2; Scale = M.Clamp(MathF.Sqrt(W * H / (120f * 72f)), .72f, 1.7f); Top = MathF.Max(7, H * .13f);
        Floor = new float[(int)W + 2];
        for (int x = 0; x < Floor.Length; x++)
        {
            float u = x / W * 2 - 1, side = MathF.Pow(MathF.Abs(u), u < 0 ? 5.5f : 7.5f) * H * (u < 0 ? .72f : .62f);
            float ledge = 9 * M.Smooth(.62f, .70f, MathF.Abs(u + .06f)) * H / 72, bump = Mound(u, -.33f, .13f) * .1f * H + Mound(u, .27f, .17f) * .13f * H;
            Floor[x] = MathF.Max(Top + 3, H * .84f - side - ledge - bump - (M.Noise(x * .11f, 3) - .5f) * H * .08f - (M.Noise(x * .4f, 9) - .5f) * 1.6f);
        }
        spots.Clear();
        for (float y = Top; y < H - 1; y += 1.1f) for (float x = 1; x < W - 1; x += 1.3f) { float px = x + M.H((int)(x * 7), (int)(y * 5)) * .9f; if (y > At(px) + 1.2f) spots.Add((px, y)); }
        foreach (var f in Fams.Values) f.Settled = false; foreach (var f in Fams.Values) Home(f);
        foreach (var c in Swim) c.Think = 0;
        foreach (var c in Stuck) { c.Placed = false; }
        Settle(); Surface = Level(); Shores(); Bubbles.Clear();
    }
    static float Mound(float u, float at, float w) { float d = (u - at) / w; return MathF.Abs(d) > 1 ? 0 : (1 - d * d) * (1 - d * d); }
    public float At(float x) { x = M.Clamp(x, 0, W); int i = (int)x; return M.Lerp(Floor[i], Floor[i + 1], x - i); }
    // The less memory is free, the lower the water. From 30% used (full) to 95% (nearly out).
    float Level() => Top + 1 + M.Sat((Tide - .3f) / .65f) * (H * .28f);

    // Home is one of a few places the name suggests: whichever is furthest from the neighbours already in.
    void Home(Family f)
    {
        if (f.Look.Fixed) return; float best = -1;
        for (uint i = 0; i < 9; i++)
        {
            float x = .04f + .92f * M.HashF(f.Name, 11 + i * 2), y = .08f + .8f * M.HashF(f.Name, 12 + i * 2), near = 9;
            foreach (var o in Fams.Values) if (o != f && o.Settled && o.Look.Floor == f.Look.Floor) { float dx = (o.HomeX - x) * 1.7f, dy = f.Look.Floor ? 0 : o.HomeY - y; near = MathF.Min(near, MathF.Sqrt(dx * dx + dy * dy) - (o.Lead?.Size ?? 8) / W * .6f); }
            if (near > best || best < 0 && i == 0) { best = near; (f.HomeX, f.HomeY) = (x, y); }
        }
        f.Settled = true;
    }
    // Swimmers keep to where the water is deep enough to float in.
    public float Left, Right, Aside; float aside;       // Aside: columns the list is covering, which swimmers leave
    void Shores() { float need = MathF.Max(6, H * .11f); int l = 0, r = (int)W; while (l < W * .4f && At(l) < Surface + need) l++; while (r > W * .6f && At(r) < Surface + need) r--; Left = l; Right = MathF.Min(r, MathF.Max(l + 24, W - aside)); }
    float In(float u) => Left + (Right - Left) * u;

    static float Grown(Critter c, float scale)
    {
        float mb = c.P.Rss / 1048576f;
        if (c.Fam.Look.Fixed) return M.Clamp(.47f * MathF.Log2(1 + mb / 3), .85f, 4.6f) * MathF.Min(1.25f, scale);
        float s = M.Clamp(3.3f * MathF.Log2(1 + mb / 12), 4, 36) * scale;
        return c == c.Fam.Lead ? MathF.Max(s, 6 * scale) : MathF.Max(3.6f, s * .55f);
    }

    public void Take(Snapshot s, double dtReal)
    {
        if (s.Procs.Count == 0) { Now.Problem = s.Problem; return; }
        Now = s; Looks++; bool first = Looks == 1; Clock += dtReal;
        var gone = new HashSet<int>(ByPid.Keys); string came = null, left = null; int cameN = 0, leftN = 0; long leftMem = 0;
        foreach (var p in s.Procs)
        {
            if (ByPid.TryGetValue(p.Pid, out var c) && c.P.Path == p.Path) { gone.Remove(p.Pid); c.P = p; }
            else
            {
                if (c != null) { Leave(c); gone.Remove(p.Pid); }
                var (app, exe, kind, main) = Names.Of(p);
                if (!Fams.TryGetValue(app, out var f)) { Fams[app] = f = new Family { Name = app, Kind = kind, Look = Look.For(app, kind) }; Home(f); if (!first && kind != Kind.Daemon) { came = app; cameN++; } }
                c = new Critter { P = p, Fam = f, Exe = exe, Main = main, Phase = (float)rnd.NextDouble() * 6, Jit = (float)rnd.NextDouble(), Grow = first ? 1 : 0 };
                f.All.Add(c); ByPid[p.Pid] = c; (f.Look.Fixed ? Stuck : Swim).Add(c);
            }
            Array.Copy(c.Hist, 1, c.Hist, 0, c.Hist.Length - 1); c.Hist[^1] = p.Cpu; c.Seen++;
            if (p.Cpu >= Hot) { c.Cool = 0; if (c.HotSince < 0) c.HotSince = Clock; }
            else if (c.HotSince >= 0 && (++c.Cool >= 2 || Clock - c.HotSince < HotFor)) { if (Clock - c.HotSince >= HotFor) Tell(c.Exe + " has calmed down"); c.HotSince = -1; c.Cool = 0; }
        }
        foreach (int pid in gone)
        {
            var c = ByPid[pid]; long m = c.P.Rss; string n = c.Fam.Name; bool d = c.Fam.Kind == Kind.Daemon; Leave(c);
            if (!Fams.ContainsKey(n) && !d) { left = n; leftN++; leftMem += m; }
        }
        foreach (var f in Fams.Values)
        {
            f.Cpu = 0; f.Mem = 0; foreach (var c in f.All) { f.Cpu += c.Cpu; f.Mem += c.P.Rss; }
            if (f.Lead == null || !f.All.Contains(f.Lead)) { f.Lead = f.All[0]; foreach (var c in f.All) if (First(c) > First(f.Lead) || First(c) == First(f.Lead) && c.P.Rss > f.Lead.P.Rss) f.Lead = c; }
            foreach (var c in f.All) { c.Want = Grown(c, Scale); if (first || c.Seen == 1) c.Size = c.Want; }
        }
        if (first) { Tide = M.Sat((float)(s.MemUsed / s.MemTotal)); Surface = Level(); Shores(); Load = s.Load; foreach (var c in Swim) Arrive(c, true); } else foreach (var c in Swim) if (c.Seen == 1) Arrive(c, false);
        Settle();
        if (left != null) Tell(leftN > 1 ? $"{left} and {leftN - 1} more left the pool" : $"{left} left the pool, freeing {Fmt.Mem(leftMem)}");
        else if (came != null) Tell(cameN > 1 ? $"{came} and {cameN - 1} more came in" : $"{came} came in");
    }
    static int First(Critter c) => !c.Main ? 0 : c.Exe == c.Fam.Name ? 2 : 1;
    void Tell(string s) { News = s; NewsAt = T; }

    void Leave(Critter c)
    {
        ByPid.Remove(c.P.Pid); c.Fam.All.Remove(c); Swim.Remove(c); Stuck.Remove(c); if (c.Fam.All.Count == 0) Fams.Remove(c.Fam.Name);
        if (!c.Hidden) for (int i = 0; i < Math.Min(8, 2 + c.Size / 3); i++) Blow(c.X + R(-.4f, .4f) * c.Size, c.Y + R(-.2f, .2f) * c.Size, .5f);
    }
    float R(float a, float b) => a + (b - a) * (float)rnd.NextDouble();
    void Blow(float x, float y, float r) { if (Bubbles.Count < 160) Bubbles.Add(new Bubble { X = x, Y = y, V = R(5, 9), R = r, T = R(0, 6) }); }

    void Arrive(Critter c, bool first)
    {
        var f = c.Fam; c.X = M.Clamp(In(f.HomeX) + R(-4, 4) + (c == f.Lead ? 0 : R(-10, 10)), Left + 3, Right - 3);
        float hi = Surface + 3, lo = At(c.X) - 3;
        c.Y = first ? M.Lerp(hi, lo, M.Sat(f.HomeY + R(-.1f, .1f))) : Surface + 1.5f; c.Dir = rnd.Next(2) * 2 - 1; c.Turn = c.Dir;
        if (!first) { c.VY = 5; for (int i = 0; i < 4; i++) Blow(c.X + R(-2, 2), c.Y + R(1, 5), .5f); }
        if (f.Look.Floor && first) c.Y = At(c.X) - c.Size * .2f;
    }

    // Find each barnacle its place: the first free spot after the one its name asks for, so it is there again tomorrow.
    void Settle()
    {
        var free = new List<Critter>(); foreach (var c in Stuck) { c.Hidden = !c.Placed; if (!c.Placed) free.Add(c); }
        if (spots.Count == 0 || free.Count == 0) { Under = 0; foreach (var c in Stuck) if (c.Hidden) Under++; return; }
        float Rank(Critter c) => MathF.Max(c.Want, .85f) + (c.Cpu > 3 ? 20 : 0) + (c.Wild ? 100 : 0) + (c.Fam.Name is "launchd" ? 50 : 0);
        free.Sort((a, b) => { int k = Rank(b).CompareTo(Rank(a)); return k != 0 ? k : string.CompareOrdinal(a.Exe, b.Exe) is var o && o != 0 ? o : a.P.Pid.CompareTo(b.P.Pid); });
        const float cell = 10; int gw = (int)(W / cell) + 1, gh = (int)(H / cell) + 1; var grid = new List<Critter>[gw * gh];
        void Put(Critter c) { int i = (int)(c.Y / cell) * gw + (int)(c.X / cell); (grid[i] ??= new()).Add(c); }
        bool Free(float x, float y, float r)
        {
            int gx = (int)(x / cell), gy = (int)(y / cell);
            for (int j = Math.Max(0, gy - 1); j <= Math.Min(gh - 1, gy + 1); j++) for (int i = Math.Max(0, gx - 1); i <= Math.Min(gw - 1, gx + 1); i++)
                if (grid[j * gw + i] is { } l) foreach (var o in l) { float d = r + Room(o) + .25f, dx = (x - o.X) * .85f, dy = y - o.Y; if (dx * dx + dy * dy < d * d) return false; }
            return true;
        }
        static float Room(Critter c) => MathF.Max(c.Want, .85f) * (c.Fam.Look.Sp == Sp.Anemone ? 1.15f : 1);
        foreach (var c in Stuck) if (c.Placed) Put(c);
        int misses = 0;
        foreach (var c in free)
        {
            if (misses > 25 && !c.Wild && c.Cpu < 3) continue;
            float r = Room(c); int start = (int)(M.HashF(c.Fam.Name, 21) * spots.Count), step = 1 + (int)(M.Hash(c.Fam.Name, 22) % 7) * 2; bool ok = false;
            // Anemones like the rim, where there is water to wave in.
            for (int pass = c.Want > 2.2f ? 0 : 1; pass < 2 && !ok; pass++) for (int n = 0; n < spots.Count; n += pass == 0 ? 1 : 1 + n / 40)
            {
                var (x, y) = spots[(start + n * step) % spots.Count]; if (y + r > H - .5f || x < r || x > W - r) continue;
                float depth = y - At(x); if (depth < r * .8f || pass == 0 && depth > r + 3) continue;
                if (Free(x, y, r)) { c.X = x; c.Y = y; c.Placed = true; c.Hidden = false; Put(c); ok = true; break; }
            }
            if (!ok && (c.Wild || c.Cpu >= 3))
            {
                // Busy but homeless: swap with someone idle, so nothing busy is ever out of sight.
                Critter idle = null; foreach (var o in Stuck) if (o.Placed && o.Cpu < .5f && o.Fam.Name != "launchd" && (idle == null || MathF.Abs(Room(o) - r) < MathF.Abs(Room(idle) - r))) idle = o;
                if (idle != null) { (c.X, c.Y, c.Placed, c.Hidden) = (idle.X, idle.Y, true, false); (idle.Placed, idle.Hidden) = (false, true); ok = true; }
            }
            if (!ok) misses++;
        }
        Under = 0; foreach (var c in Stuck) if (c.Hidden) Under++;
    }

    static float Lively(float cpu) => M.Sat(MathF.Log10(1 + cpu * 3) / 2.45f);      // 0% → 0, 1% → .25, 10% → .6, 100% → 1

    public void Step(float dt)
    {
        T += dt; if (Now.MemUsed > 0) Tide = M.Ease(Tide, M.Sat((float)(Now.MemUsed / Now.MemTotal)), .25f, dt); aside = M.Ease(aside, Aside, 1.6f, dt); Surface = Level(); Shores(); Load = M.Ease(Load, Now.Load, .5f, dt);
        foreach (var c in ByPid.Values)
        {
            c.Grow = M.Ease(c.Grow, 1, 1.5f, dt); c.Size = M.Ease(c.Size, c.Want, .8f, dt); c.Wake = M.Ease(c.Wake, Lively(c.Cpu), 1.2f, dt);
            c.Puff = M.Ease(c.Puff, c.Wild && Clock - c.HotSince >= HotFor ? 1 : 0, 1.5f, dt); c.Phase += dt * (1.1f + 11 * c.Wake);
            if (c.Hidden) continue;
            float rate = c.Puff > .3f ? 9 : c.Wake > .45f ? c.Wake * 1.2f : 0;
            if (R(0, 1) < rate * dt) Blow(c.X + c.Dir * c.Size * .4f, c.Y - (c.Fam.Look.Fixed ? 1 : 0), c.Puff > .3f ? R(.5f, 1.1f) : .5f);
        }
        foreach (var c in Swim) Move(c, dt);
        for (int i = Bubbles.Count - 1; i >= 0; i--)
        {
            var b = Bubbles[i]; b.T += dt; b.Y -= b.V * dt; b.X += MathF.Sin(b.T * 5) * dt * 1.5f; if (b.Y < Surface + .5f) Bubbles.RemoveAt(i);
        }
    }

    void Move(Critter c, float dt)
    {
        var f = c.Fam; var k = f.Look; float half = c.Size * .5f, tall = k.Sp switch { Sp.Fish => c.Size * Look.Deep[k.Form] * .5f + .5f, Sp.Octopus or Sp.Seahorse => half, Sp.Jelly => c.Size * .7f, Sp.Eel => c.Size * .15f, _ => c.Size * .25f };
        bool lead = c == f.Lead; c.Think -= dt * (.5f + c.Wake * 2.5f);
        if (lead || k.Floor)
        {
            if (c.Think <= 0)
            {
                c.Think = R(4, 11); float roam = W * (.07f + .22f * c.Wake); float home = In(f.HomeX) + (k.Floor && !lead ? (c.Jit - .5f) * W * .3f : 0), edge = k.Floor ? 1 : half + 1;
                c.TX = M.Clamp(home + R(-roam, roam), Left + edge, Right - edge); c.TY = M.Sat(f.HomeY + R(-.22f, .22f));
            }
        }
        else
        {
            // Followers keep a place in the shoal: a sunflower spiral behind and around the leader.
            int n = f.All.IndexOf(c); float a = n * 2.4f, r = (f.Lead.Size * .55f + 2.2f * MathF.Sqrt(n) * MathF.Sqrt(Scale)) + 1.5f; if (c.Think <= 0) { c.Think = R(1.5f, 4); c.Jit = R(-1, 1); }
            c.TX = M.Clamp(f.Lead.X - f.Lead.Turn * r * .35f + MathF.Cos(a) * r * 1.35f + c.Jit * (1 + 5 * c.Wake), Left + 2, Right - 2); c.TY = f.Lead.Y + MathF.Sin(a) * r * .7f + c.Jit;
        }
        float lo = At(c.X) - tall - .6f, hi = MathF.Min(Surface + tall + 1.2f, lo), goalY = k.Floor ? At(c.X) - (k.Sp == Sp.Slug ? c.Size * .13f : c.Size * .2f) : lead ? M.Lerp(hi, lo, c.TY) : c.TY;
        float dx = c.TX - c.X, dy = goalY - c.Y, far = MathF.Sqrt(dx * dx + dy * dy * 2) + .01f;
        float pace = k.Floor ? .35f + 5.5f * c.Wake : k.Sp is Sp.Jelly or Sp.Seahorse ? .8f + 6 * c.Wake : 1.3f + 13 * c.Wake; if (!lead && !k.Floor) pace = MathF.Max(pace, 1 + far * .45f);
        float go = MathF.Min(1, far / 4) * pace, ax = dx / far * go, ay = dy / far * go * .8f;
        // Keep a little water between shoals, and a lot between everyone and a runaway.
        if (!k.Floor) foreach (var o in Fams.Values)
        {
            if (o == f || o.Look.Fixed || o.Lead == null) continue; var l = o.Lead; float ox = c.X - l.X, oy = (c.Y - l.Y) * 1.4f, d = MathF.Sqrt(ox * ox + oy * oy) + .1f, near = (l.Size + c.Size) * .55f + 1; if (d > near) continue;
            float push = (1 - d / near) * 3.5f; ax += ox / d * push; ay += oy / d * push;
        }
        foreach (var o in wild) { if (o == c) continue; float ox = c.X - o.X, oy = (c.Y - o.Y) * 1.3f, d = MathF.Sqrt(ox * ox + oy * oy) + .1f, near = o.Size * 1.1f + 11 + half; if (d < near) { float push = (1 - d / near) * 26 * o.Puff; ax += ox / d * push; ay += oy / d * push; } }
        if (c.Puff > .3f) { ax += MathF.Sin((float)T * 5) * 3; ay += MathF.Cos((float)T * 7) * 2; }
        c.VX = M.Ease(c.VX, ax, 1.8f, dt); c.VY = M.Ease(c.VY, ay, 1.8f, dt); c.X = M.Clamp(c.X + c.VX * dt, Left + half * .7f, Right - half * .7f); c.Y += c.VY * dt;
        if (k.Floor) { c.Y = c.Y < goalY - 1 ? MathF.Min(goalY, c.Y + 9 * dt) : goalY; } else c.Y = M.Clamp(c.Y, hi, MathF.Max(hi, lo));
        if (MathF.Abs(c.VX) > .35f && far > 1.5f) c.Dir = MathF.Sign(c.VX); c.Turn = M.Clamp(c.Turn + MathF.Sign(c.Dir - c.Turn) * dt * 3.5f, -1, 1); if (MathF.Abs(c.Turn - c.Dir) < dt * 3.5f) c.Turn = c.Dir;
    }
    readonly List<Critter> wild = new();
    public List<Critter> Wild() { wild.Clear(); foreach (var c in ByPid.Values) if (c.Puff > .25f) wild.Add(c); wild.Sort((a, b) => b.Cpu.CompareTo(a.Cpu)); return wild; }
}

static class Fmt
{
    public static string Mem(double b) => b >= 1073741824 * .9995 ? (b / 1073741824).ToString(b >= 10 * 1073741824.0 ? "0" : "0.0") + " GB" : b >= 1048576 ? (b / 1048576).ToString("0") + " MB" : (b / 1024).ToString("0") + " KB";
    public static string Age(double s) => s < 60 ? $"{s:0}s" : s < 3600 ? $"{(int)(s / 60)}m" : s < 86400 ? $"{(int)(s / 3600)}h {(int)(s / 60) % 60}m" : $"{(int)(s / 86400)}d {(int)(s / 3600) % 24}h";
    public static string Pct(float v) => v >= 9.95f ? $"{v:0}%" : $"{v:0.0}%";
    public static string Cut(string s, int n) => n <= 0 ? "" : s.Length <= n ? s : s[..(n - 1)] + "…";
}

// ───────────────────────────── Canvas: pixels made of quarter-characters ─────────────────────────────

class Canvas
{
    // Drawing is in pool units: one unit is one column across and half a row down. Each unit is two pixels wide.
    public int Cols, Rows, PW, PH; public float[] Px, Back, Shelf; public char[] Ch; public int[] Fg; public bool[] Panel;
    byte[] shown; float[] before; char[] shownCh; int[] shownFg; bool stale; bool[] shownPanel; readonly bool full; readonly byte[] lut; byte[] o = new byte[1 << 18]; int n;
    public C Tint = new(1, 1, 1); public float Fade = 1; public long Sent;
    public Canvas(bool fullColour) { full = fullColour; if (!full) lut = Lut(); }

    public void Resize(int cols, int rows)
    {
        Cols = cols; Rows = rows; PW = cols * 2; PH = rows * 2; Px = new float[PW * PH * 3]; Back = new float[PW * PH * 3]; Shelf = new float[PW * PH * 3];
        Ch = new char[cols * rows]; Fg = new int[cols * rows]; Panel = new bool[cols * rows]; shown = new byte[cols * rows * 12]; before = new float[PW * PH * 3]; shownCh = new char[cols * rows]; shownFg = new int[cols * rows]; shownPanel = new bool[cols * rows]; stale = true;
    }
    public void Start() { Array.Copy(Shelf, Px, Px.Length); Array.Clear(Ch); Array.Clear(Panel); Fade = 1; Tint = new(1, 1, 1); }

    public void Put(int x, int y, C c, float a)
    {
        if (a <= 0 || (uint)x >= PW || (uint)y >= PH) return; a = a > 1 ? 1 : a; a *= Fade; int i = (y * PW + x) * 3;
        Px[i] += (c.R * Tint.R - Px[i]) * a; Px[i + 1] += (c.G * Tint.G - Px[i + 1]) * a; Px[i + 2] += (c.B * Tint.B - Px[i + 2]) * a;
    }
    public void Ell(float cx, float cy, float rx, float ry, C c, float a = 1)
    {
        float m = MathF.Min(rx, ry), far = 1 + .39f / m; far *= far;
        for (int y = (int)MathF.Floor(cy - ry - 1); y <= cy + ry + 1; y++) for (int x = (int)MathF.Floor((cx - rx - 1) * 2); x <= (cx + rx + 1) * 2; x++)
        {
            float dx = ((x + .5f) * .5f - cx) / rx, dy = (y + .5f - cy) / ry, d = dx * dx + dy * dy; if (d < far) Put(x, y, c, M.Sat((1 - MathF.Sqrt(d)) * m * 1.3f + .5f) * a);
        }
    }
    public void Seg(float x0, float y0, float x1, float y1, float w, C c, float a = 1)
    {
        float vx = x1 - x0, vy = y1 - y0, l = vx * vx + vy * vy + 1e-5f, far = (w + .36f) * (w + .36f);
        for (int y = (int)MathF.Floor(MathF.Min(y0, y1) - w - 1); y <= MathF.Max(y0, y1) + w + 1; y++) for (int x = (int)MathF.Floor((MathF.Min(x0, x1) - w - 1) * 2); x <= (MathF.Max(x0, x1) + w + 1) * 2; x++)
        {
            float px = (x + .5f) * .5f - x0, py = y + .5f - y0, t = M.Sat((px * vx + py * vy) / l), dx = px - vx * t, dy = py - vy * t, d = dx * dx + dy * dy; if (d < far) Put(x, y, c, M.Sat((w - MathF.Sqrt(d)) * 1.4f + .5f) * a);
        }
    }
    public void Glow(float cx, float cy, float r, C c, float a)
    {
        for (int y = (int)(cy - r); y <= cy + r; y++) for (int x = (int)((cx - r) * 2); x <= (cx + r) * 2; x++)
        {
            float dx = (x + .5f) * .5f - cx, dy = y + .5f - cy, d = MathF.Sqrt(dx * dx + dy * dy) / r; if (d < 1) Put(x, y, c, a * (1 - d) * (1 - d));
        }
    }
    public void Text(int x, int y, string s, int rgb, bool panel = true)
    {
        if ((uint)y >= Rows) return; foreach (char c in s) { if ((uint)x < Cols) { int i = y * Cols + x; Ch[i] = c; Fg[i] = rgb; Panel[i] |= panel; } x++; }
    }
    public void Box(int x, int y, int w, int h) { for (int j = Math.Max(0, y); j < Math.Min(Rows, y + h); j++) for (int i = Math.Max(0, x); i < Math.Min(Cols, x + w); i++) { Panel[j * Cols + i] = true; Ch[j * Cols + i] = ' '; Fg[j * Cols + i] = 0xffffff; } }

    // Which of the four quarters are "ink", as bits TL TR BL BR, and the character for each.
    const string Quads = " ▗▖▄▝▐▞▟▘▚▌▙▀▜▛█";
    static readonly int[] order = { 12, 10, 8, 14, 13, 11, 9 };

    // Sends only what changed enough to see. Slow shimmer and still water then cost next to nothing.
    public ReadOnlySpan<byte> Flush()
    {
        n = 0; Lit("\x1b[?2026h"u8); int head = n; int curFg = -1, curBg = -1, cx = -1, cy = -1; Span<int> q = stackalloc int[12]; Span<byte> want = stackalloc byte[12]; Span<int> ca = stackalloc int[3], cb = stackalloc int[3];
        for (int y = 0; y < Rows; y++) for (int x = 0; x < Cols; x++)
        {
            int cell = y * Cols + x, s = cell * 12; int p0 = (y * 2 * PW + x * 2) * 3, p1 = p0 + PW * 3;
            // Exactly the picture this cell had last time: nothing to work out.
            if (!stale && shownCh[cell] == Ch[cell] && shownFg[cell] == Fg[cell] && Px.AsSpan(p0, 6).SequenceEqual(before.AsSpan(p0, 6)) && Px.AsSpan(p1, 6).SequenceEqual(before.AsSpan(p1, 6)) && shownPanel[cell] == Panel[cell]) continue;
            Px.AsSpan(p0, 6).CopyTo(before.AsSpan(p0)); Px.AsSpan(p1, 6).CopyTo(before.AsSpan(p1)); shownPanel[cell] = Panel[cell];
            for (int k = 0; k < 6; k++) { q[k] = Q(Px[p0 + k]); q[6 + k] = Q(Px[p1 + k]); }
            char ch = Ch[cell]; int fg, bg;
            if (ch != 0)
            {
                float dim = Panel[cell] ? .22f : 1; int r = (int)((q[0] + q[3] + q[6] + q[9]) / 4 * dim), g = (int)((q[1] + q[4] + q[7] + q[10]) / 4 * dim), b = (int)((q[2] + q[5] + q[8] + q[11]) / 4 * dim);
                if (Panel[cell]) { r = r / 2 + 6; g = g / 2 + 10; b = b / 2 + 15; }
                bool same = !stale && shownCh[cell] == ch && (shownFg[cell] == Fg[cell] || ch == ' ') && Math.Abs(shown[s] - r) < 9 && Math.Abs(shown[s + 1] - g) < 9 && Math.Abs(shown[s + 2] - b) < 9; if (same) continue;
                fg = Fg[cell]; bg = r << 16 | g << 8 | b; for (int k = 0; k < 12; k += 3) { shown[s + k] = (byte)r; shown[s + k + 1] = (byte)g; shown[s + k + 2] = (byte)b; }
            }
            else
            {
                bool same = !stale && shownCh[cell] == 0; if (same) for (int k = 0; k < 12; k++) if (Math.Abs(q[k] - shown[s + k]) > 7) { same = false; break; }
                if (same) continue;
                // Two colours for four quarters: try each split and keep the closest, with a slight lean towards plain halves.
                int best = 12; float err = float.MaxValue;
                foreach (int m in order)
                {
                    float e = m == 12 ? 0 : 60; for (int c = 0; c < 3; c++) { float a = 0, b = 0, a2 = 0, b2 = 0; int na = 0; for (int k = 0; k < 4; k++) { int v = q[k * 3 + c]; if ((m >> (3 - k) & 1) != 0) { a += v; a2 += v * v; na++; } else { b += v; b2 += v * v; } } e += a2 - a * a / na + b2 - b * b / (4 - na); }
                    if (e < err) { err = e; best = m; }
                }
                ca.Clear(); cb.Clear(); int cnt = 0; for (int k = 0; k < 4; k++) { bool ink = (best >> (3 - k) & 1) != 0; if (ink) cnt++; for (int c = 0; c < 3; c++) if (ink) ca[c] += q[k * 3 + c]; else cb[c] += q[k * 3 + c]; }
                for (int c = 0; c < 3; c++) { ca[c] = Step(ca[c] / cnt); cb[c] = Step(cb[c] / (4 - cnt)); }
                for (int k = 0; k < 4; k++) for (int c = 0; c < 3; c++) want[k * 3 + c] = (byte)((best >> (3 - k) & 1) != 0 ? ca[c] : cb[c]);
                // The fitted cell may still look the same as what is there, even if single quarters moved.
                if (!stale && shownCh[cell] == 0) { same = true; for (int k = 0; k < 12; k++) if (Math.Abs(want[k] - shown[s + k]) > 5) { same = false; break; } if (same) continue; }
                want.CopyTo(shown.AsSpan(s, 12)); fg = ca[0] << 16 | ca[1] << 8 | ca[2]; bg = cb[0] << 16 | cb[1] << 8 | cb[2];
                if (Math.Abs(ca[0] - cb[0]) + Math.Abs(ca[1] - cb[1]) + Math.Abs(ca[2] - cb[2]) < 6) { ch = ' '; fg = curFg; } else ch = Quads[best];
            }
            shownCh[cell] = Ch[cell]; shownFg[cell] = Fg[cell]; if (n > o.Length - 100) Array.Resize(ref o, o.Length * 2);
            if (cy != y || cx != x) { if (cy == y && x - cx < 100 && x > cx) { Lit("\x1b["u8); Num(x - cx); o[n++] = (byte)'C'; } else { Lit("\x1b["u8); Num(y + 1); o[n++] = (byte)';'; Num(x + 1); o[n++] = (byte)'H'; } }
            if (bg != curBg) { Colour(48, bg); curBg = bg; } if (fg != curFg && ch != ' ') { Colour(38, fg); curFg = fg; }
            n += Encoding.UTF8.GetBytes(new ReadOnlySpan<char>(in ch), o.AsSpan(n)); cx = x + 1; cy = y;
        }
        stale = false; if (n == head) return default; Lit("\x1b[?2026l"u8); Sent += n; return o.AsSpan(0, n);
    }
    static int Step(int v) => Math.Min(255, (v + 2) / 5 * 5);     // near-equal neighbours become equal, and share one colour code
    static int Q(float v) => v < 0 ? 0 : v > 255 ? 255 : (int)v;
    void Lit(ReadOnlySpan<byte> s) { s.CopyTo(o.AsSpan(n)); n += s.Length; }
    void Num(int v) { v.TryFormat(o.AsSpan(n), out int w); n += w; }
    void Colour(int kind, int rgb)
    {
        Lit("\x1b["u8); Num(kind);
        if (full) { Lit(";2;"u8); Num(rgb >> 16 & 255); o[n++] = (byte)';'; Num(rgb >> 8 & 255); o[n++] = (byte)';'; Num(rgb & 255); }
        else { Lit(";5;"u8); Num(lut[(rgb >> 19 & 31) << 10 | (rgb >> 11 & 31) << 5 | rgb >> 3 & 31]); }
        o[n++] = (byte)'m';
    }
    static byte[] Lut()
    {
        int[] lv = { 0, 95, 135, 175, 215, 255 }; var pal = new List<(int i, int r, int g, int b)>();
        for (int i = 0; i < 216; i++) pal.Add((16 + i, lv[i / 36], lv[i / 6 % 6], lv[i % 6])); for (int i = 0; i < 24; i++) pal.Add((232 + i, 8 + i * 10, 8 + i * 10, 8 + i * 10));
        var t = new byte[32768];
        for (int i = 0; i < t.Length; i++) { static int Up(int v) => (int)(255 * MathF.Pow(v / 31f, .82f)); int r = Up(i >> 10), g = Up(i >> 5 & 31), b = Up(i & 31), best = int.MaxValue; int sat = Math.Max(r, Math.Max(g, b)) - Math.Min(r, Math.Min(g, b)); foreach (var p in pal) { int d = 3 * (r - p.r) * (r - p.r) + 4 * (g - p.g) * (g - p.g) + 2 * (b - p.b) * (b - p.b) + (p.r == p.g && p.g == p.b ? sat * sat * 5 : 0); if (d < best) { best = d; t[i] = (byte)p.i; } } }
        return t;
    }
}

// ───────────────────────────── Art: the picture ─────────────────────────────

class Art(Canvas v, Pool pool)
{
    float[] tex, deep; C[] rock; int bw, bh; double drawn = -99; public float Day = 1; public double? Hour;
    static readonly C cream = C.Hex(0xfff4dc), ink = C.Hex(0x10141c), hot = C.Hex(0xff4a1c), foam = C.Hex(0xe8fbff);

    // Rock never changes, so its colours are worked out once per window size.
    public void Resize()
    {
        bw = v.PW; bh = v.PH; tex = new float[bw * bh]; deep = new float[bw * bh]; rock = new C[bw * bh]; drawn = -99;
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++)
        {
            float wx = (x + .5f) * .5f, wy = y + .5f; int i = y * bw + x; float d = wy - pool.At(wx); deep[i] = d; tex[i] = M.Noise(wx * .09f, wy * .13f) * .6f + M.Noise(wx * .27f, wy * .35f) * .4f;
            float n = M.Noise(wx * .16f + 40, wy * .24f) * .5f + M.Noise(wx * .5f, wy * .7f + 9) * .3f + M.H(x, y) * .2f; var c = C.Hex(0x4a4048).To(C.Hex(0x9a8674), n);
            c = c.To(C.Hex(0xb0607a), M.Smooth(.6f, .75f, M.Noise(wx * .1f + 7, wy * .16f + 70)) * .55f);                 // pink coralline crust
            c = c.To(C.Hex(0x5f8a3c), M.Smooth(2.6f, .2f, d + n * 1.4f) * .75f * M.Smooth(.3f, .55f, M.Noise(wx * .2f, 31)));   // weed on the edge
            float dx = pool.At(wx + 1) - pool.At(wx - 1); c *= 1.08f - .22f * M.Sat(d / 14) + M.Clamp(-dx * .05f, -.18f, .18f);
            if (d < 1) c *= 1.22f; float crack = MathF.Abs(M.Noise(wx * .13f + 3, wy * .2f + 11) - .5f); if (crack < .025f && d > 2) c *= .62f; rock[i] = c;
        }
    }

    // How light it is outside, near enough, for London-ish latitudes.
    void Sun()
    {
        var now = DateTime.Now; double h = Hour ?? now.TimeOfDay.TotalHours; if (Hour == null && now.IsDaylightSavingTime()) h -= 1;
        double len = 12.2 - 4.4 * Math.Cos(2 * Math.PI * (now.DayOfYear + 10) / 365), fromEdge = len / 2 - Math.Abs(h - 12.1); Day = M.Smooth(-.8f, 1.1f, (float)fromEdge); dusk = M.Sat(1 - MathF.Abs((float)fromEdge) / 1.3f);
    }
    float dusk;

    void Background()
    {
        Sun(); float t = (float)pool.T, chop = .25f + 1.5f * pool.Load, W = pool.W, H = pool.H;
        C skyT = C.Hex(0x070b1e).To(C.Hex(0x4f9bd8), Day), skyB = C.Hex(0x18264a).To(C.Hex(0xbfe4f2), Day).To(C.Hex(0xff9a62), dusk * .75f);
        C top = C.Hex(0x14506a).To(C.Hex(0x3fc0c0), Day).To(C.Hex(0xb08a90), dusk * .18f), mid = C.Hex(0x0b3050).To(C.Hex(0x1b7f9c), Day), low = C.Hex(0x071c36).To(C.Hex(0x124c70), Day);
        float land = .42f + .58f * Day, full = pool.Top; int bat = pool.Now.Battery; float mx = W * .8f, my = MathF.Max(3.2f, full * .48f), mr = MathF.Min(3.2f, full * .36f);
        for (int x = 0; x < bw; x++)
        {
            float wx = (x + .5f) * .5f, sf = pool.Surface + MathF.Sin(wx * .19f + t * (.6f + chop)) * .45f * chop + MathF.Sin(wx * .41f - t * (.9f + chop)) * .28f * chop;
            for (int y = 0; y < bh; y++)
            {
                int i = y * bw + x; float wy = y + .5f, d = deep[i]; C c;
                bool wet = wy > sf;
                if (d >= 0)
                {
                    c = rock[i];
                    if (wet) { float dp = M.Sat((wy - sf) / H); float ca = 1 - MathF.Abs(2 * M.Noise(wx * .22f + t * .16f, wy * .3f + t * .1f) - 1); c = (c * (land * (1.05f - .4f * dp))).To(mid, .16f + .22f * dp); if (d < 3) c += foam * (ca * ca * ca * (1 - d / 3) * .2f * (.25f + .75f * Day)); }
                    else { c = (c * land).To(skyB, .06f); if (wy < full + 1.5f) c = c.To(C.Hex(0xb9b38e) * land, .3f); else c *= .82f; }
                }
                else if (!wet)
                {
                    if (wy < full + tex[i] * 1.5f)
                    {
                        c = skyT.To(skyB, M.Sat(wy / full)); if (Day < .45f && M.H(x * 3 + 1, y * 7) > .985f) c += foam * ((.45f - Day) * (1 + .5f * MathF.Sin(t * 1.3f + x * 1.7f)));
                        if (Day > .2f) c = c.To(cream, M.Smooth(.62f, .9f, M.Noise(wx * .06f + t * .012f, wy * .22f + 50)) * .5f * Day);
                        if (bat >= 0)
                        {
                            // The moon is the battery: full at 100%, a sliver when it is nearly flat.
                            float ux = (wx - mx) / mr, uy = (wy - my) / mr, r = MathF.Sqrt(ux * ux + uy * uy), a = M.Sat((1 - r) * mr * 1.3f + .5f); if (r < 2 && Day < .6f) c += foam * (.12f * (2 - r) * (1 - Day));
                            if (a > 0) { float edge = MathF.Sqrt(MathF.Max(0, 1 - uy * uy)) * (1 - 2 * bat / 100f), lit = M.Sat((ux - edge) * mr * 1.3f + .5f); var m = bat <= 15 && !pool.Now.Plugged ? C.Hex(0xff8a5c) : C.Hex(0xfdf6dc); c = c.To(c.To(C.Hex(0x8090a8), .28f).To(m * (.9f + .1f * tex[i]), lit), a); }
                        }
                    }
                    else { c = C.Hex(0x343640).To(C.Hex(0x8a8072), tex[i] * tex[i] * 1.5f) * (land * (.62f + .38f * M.Sat((wy - full) / 9))); if (tex[i] > .62f) c = c.To(C.Hex(0x4a6a34) * land, .5f); }      // the back of the pool, left bare by the tide
                }
                else
                {
                    float dp = M.Sat((wy - sf) / (H * .8f)); c = dp < .4f ? top.To(mid, dp / .4f) : mid.To(low, (dp - .4f) / .6f);
                    float shaft = M.Smooth(.52f, .85f, M.Noise((wx - wy * .35f) * .085f + t * .025f, t * .06f)); c += foam * (shaft * (1 - dp) * (1 - dp) * (.04f + .17f * Day));
                    float ca = 1 - MathF.Abs(2 * M.Noise(wx * .15f + t * .2f, wy * .5f - t * .12f) - 1); if (dp < .3f) c += foam * (MathF.Pow(ca, 6) * (.3f - dp) * .5f * (.3f + .7f * Day));
                    if (tex[i] > .6f && dp > .25f) c *= .93f; if (wy - sf < 1) c = c.To(foam, (.28f + .3f * M.Sat(chop - .4f)) * (.4f + .6f * Day));
                }
                int p = i * 3; v.Back[p] = c.R; v.Back[p + 1] = c.G; v.Back[p + 2] = c.B;
            }
        }
        Weed(t, land);
    }

    void Weed(float t, float land)
    {
        var keep = v.Px; v.Px = v.Back; v.Tint = new(land, land, land); v.Fade = .8f;
        for (int s = 0; s < (int)(pool.W / 11); s++)
        {
            float x = pool.W * (.07f + .86f * M.H(s, 77)), y = pool.At(x) + .5f, h = pool.H * (.1f + .2f * M.H(s, 78)); var c = C.Hex(M.H(s, 79) < .6f ? 0x3f7a3a : 0x8a5a30); int n = Math.Max(3, (int)(h / 2)); float px = x, py = y;
            for (int j = 1; j <= n; j++) { float u = j / (float)n, nx = x + MathF.Sin(t * (.5f + pool.Load) + s + u * 2.6f) * u * u * (1.6f + 2 * pool.Load) * h * .1f, ny = y - h * u; if (ny < pool.Surface + 1) break; v.Seg(px, py, nx, ny, .75f * (1 - u * .6f), c.To(cream, u * .18f)); (px, py) = (nx, ny); }
        }
        v.Px = keep; v.Tint = new(1, 1, 1); v.Fade = 1;
    }

    public void Draw(Critter pick, Family glow)
    {
        if (pool.T - drawn > .5 || pool.T < drawn) { Background(); drawn = pool.T; }
        // Everything on the rock is painted onto the scenery four times a second, and swimmers go over that every frame.
        float t = (float)pool.T; bool alarm = false; foreach (var c in pool.Stuck) if (c.Puff > .02f) alarm = true;
        if (alarm || t - shelved > .24f || t < shelved || drawn == pool.T || lastGlow != glow || lastPick != pick)
        {
            shelved = t; (lastGlow, lastPick) = (glow, pick); Array.Copy(v.Back, v.Shelf, v.Back.Length); var keep = v.Px; v.Px = v.Shelf; list.Clear(); foreach (var c in pool.Stuck) if (!c.Hidden) list.Add(c); Paint(pick, glow, t); v.Px = keep;
        }
        v.Start(); list.Clear(); list.AddRange(pool.Swim); Paint(pick, glow, t);
        foreach (var b in pool.Bubbles) { if (b.R > .6f) v.Ell(b.X, b.Y, b.R, b.R, foam, .5f); else v.Put((int)(b.X * 2), (int)b.Y, foam, .55f); }
        foreach (var c in pool.Wild()) for (int i = 0; i < 9; i++) { float x = c.X + (M.H(i, (int)(t * 6)) - .5f) * (8 + c.Size), h = M.H(i + 50, (int)(t * 6)) * 2.6f * c.Puff; v.Seg(x, pool.Surface + 1, x, pool.Surface - h, .5f, foam, .7f); }
    }
    float shelved = -99; Family lastGlow; Critter lastPick;

    void Paint(Critter pick, Family glow, float t)
    {
        float light = .68f + .32f * Day;
        list.Sort(static (a, b) => { int k = a.Fam.Look.Fixed != b.Fam.Look.Fixed ? (a.Fam.Look.Fixed ? -1 : 1) : a.Fam.Look.Floor != b.Fam.Look.Floor ? (a.Fam.Look.Floor ? -1 : 1) : b.Want.CompareTo(a.Want); return k != 0 ? k : a.P.Pid.CompareTo(b.P.Pid); });
        foreach (var c in list)
        {
            float l = light * (1 - .18f * M.Sat(c.Y / pool.H)); bool aside = glow != null && c.Fam != glow && c.Puff < .1f; if (glow != null) l *= aside ? .72f : 1.2f; else if (c == pick) l *= 1.2f;
            v.Tint = new(l * .96f, l, l * 1.03f); v.Fade = aside ? .75f : 1;
            var real = (c.X, c.Y, c.Phase, c.Turn, c.VX, c.VY); Pose(c, t); if (c.Puff > .02f) Runaway(c, t); One(c, t); (c.X, c.Y, c.Phase, c.Turn, c.VX, c.VY) = real; v.Tint = new(1, 1, 1); v.Fade = 1;
        }
    }
    readonly List<Critter> list = new();

    // A creature that is hardly moving is redrawn in a new pose only a few times a second, and always on whole
    // pixels. The eye can't tell at this size, and the terminal has about a fifth as much to do.
    static void Pose(Critter c, float t)
    {
        float speed = MathF.Abs(c.VX) + MathF.Abs(c.VY), wait = MathF.Min(M.Lerp(c.Fam.Look.Fixed ? .8f : .42f, .1f, M.Sat(c.Wake * 1.5f)), .5f / (speed + .1f));
        if (c.Puff > .02f || t - c.Hold >= wait - .02f || t < c.Hold) { c.Hold = c.Puff > .02f ? t : t - c.Jit * .05f; (c.SX, c.SY, c.SPhase, c.STurn, c.SVX, c.SVY) = (MathF.Round(c.X * 2) / 2, MathF.Round(c.Y), c.Phase, c.Turn, c.VX, c.VY); }
        (c.X, c.Y, c.Phase, c.Turn, c.VX, c.VY) = (c.SX, c.SY, c.SPhase, c.STurn, c.SVX, c.SVY);
    }

    void Runaway(Critter c, float t)
    {
        float p = c.Puff, beat = .5f + .5f * MathF.Sin(t * 7), r = MathF.Max(4, c.Size * (c.Fam.Look.Fixed ? 1.3f : .62f)) * (1 + .12f * beat); v.Tint = new(1, 1, 1);
        v.Glow(c.X, c.Y, r * 2.6f + 5, hot, (.55f + .3f * beat) * p); int n = 14; for (int i = 0; i < n; i++) { float a = i * MathF.Tau / n + t * .7f, q = r * (1.15f + .3f * p + .12f * MathF.Sin(t * 11 + i * 2)); v.Seg(c.X + MathF.Cos(a) * r * .5f, c.Y + MathF.Sin(a) * r * .5f, c.X + MathF.Cos(a) * q, c.Y + MathF.Sin(a) * q, .55f, C.Hex(0xffb03a), p); }
        v.Ell(c.X, c.Y, r, r * .92f, hot.To(C.Hex(0xffa030), beat * .5f), .75f * p); v.Tint = new(1.12f, 1.02f, .95f);
    }

    public void One(Critter c, float t)
    {
        var k = c.Fam.Look; float s = c.Size * (.35f + .65f * c.Grow) * (1 + .25f * c.Puff);
        switch (k.Sp)
        {
            case Sp.Fish: Fish(c, k, s); break; case Sp.Jelly: Jelly(c, k, s); break; case Sp.Octopus: Octopus(c, k, s); break; case Sp.Seahorse: Seahorse(c, k, s); break; case Sp.Eel: Eel(c, k, s); break;
            case Sp.Crab: Crab(c, k, s); break; case Sp.Hermit: Hermit(c, k, s); break; case Sp.Prawn: Prawn(c, k, s); break; case Sp.Slug: Slug(c, k, s); break; default: Rock(c, k, s, t); break;
        }
    }
    void Eye(float x, float y, float s, float dir) { float r = MathF.Max(.62f, s * .042f); v.Ell(x, y, r, r, cream); v.Put((int)((x + dir * r * .3f) * 2), (int)y, ink, 1); if (r > 1) v.Ell(x + dir * r * .3f, y, r * .5f, r * .55f, ink); }

    void Fish(Critter c, Look k, float len)
    {
        float hl = len / 2, H = MathF.Max(Look.Deep[k.Form], 1.05f / hl) * (1 + c.Puff * .7f), dir = c.Turn < 0 ? -1 : 1, turn = MathF.Max(.3f, MathF.Abs(c.Turn)), tilt = M.Clamp(c.VY / (3 + MathF.Abs(c.VX)), -.45f, .45f), wag = (.05f + .1f * c.Wake) * (len < 6 ? .6f : 1);
        for (int y = (int)(c.Y - hl * (H * 1.6f + .5f) - 1); y <= c.Y + hl * (H * 1.6f + .5f) + 1; y++) for (int x = (int)((c.X - hl * turn - 1) * 2); x <= (c.X + hl * turn + 1) * 2; x++)
        {
            float lx = ((x + .5f) * .5f - c.X) * dir / (hl * turn), ly = (y + .5f - c.Y) / hl - lx * tilt; if (lx < -1.05f || lx > 1.05f || MathF.Abs(ly) > H * 1.6f + .3f) continue;
            ly -= wag * MathF.Sin(lx * 2.8f + c.Phase * 1.6f) * (1 - lx) * .6f; float ay = MathF.Abs(ly), a = 0; C q = k.A; float st = (lx + .62f) / 1.62f;
            if (st > 0 && st < 1)
            {
                float prof = H * (MathF.Pow(MathF.Sin(MathF.PI * MathF.Pow(st, 1.3f)), .72f) + .17f * (1 - st)); a = M.Sat((prof - ay) * hl * 1.3f + .5f);
                float v0 = ly / prof; q = Skin(k, lx, v0, len); q = q.To(cream, M.Smooth(.25f, .95f, v0) * .42f) * (1.05f - .3f * M.Smooth(.1f, -.95f, v0));
                if (a < 1 && ly < 0 && lx > -.42f && lx < .42f) { float fin = prof + H * .42f * MathF.Cos((lx + .02f) / .42f * 1.5f); float fa = M.Sat((fin - ay) * hl * 1.3f + .5f) * .85f; if (fa > a) { q = a > .2f ? q : k.B.To(k.A, .25f); a = fa; } }
            }
            if (lx < -.5f && a < 1) { float u = (-.5f - lx) / .5f, hh = H * (.12f + (k.Form == 0 ? .5f : .82f) * u), ta = M.Sat((hh - ay) * hl * 1.3f + .5f); if (u > .5f && k.Form is not 0 and not 4 && len > 8) ta *= M.Sat((ay - H * (u - .5f) * 1.1f) * hl * 1.3f + .5f); if (ta > a) { q = k.B.To(k.A, .3f); a = ta; } }
            v.Put(x, y, q, a);
        }
        float ex = c.X + dir * hl * turn * .56f, ey = c.Y + hl * (.56f * tilt - H * .22f); if (len >= 7) Eye(ex, ey, len, dir); else v.Put((int)(ex * 2), (int)ey, ink, .9f);
        if (len > 11) { float w = MathF.Sin(c.Phase * 1.3f) * .5f; v.Seg(c.X + dir * hl * .2f, c.Y + hl * H * .25f, c.X - dir * hl * .02f, c.Y + hl * H * (.55f + .2f * w), len * .028f + .2f, k.Acc, .85f); }
    }
    static C Skin(Look k, float u, float w, float len) => k.Pat switch
    {
        1 => MathF.Sin(u * (len < 9 ? 7 : 10.5f) + 1) > .25f ? k.B : k.A, 2 => MathF.Abs(w + .1f) < .22f || w < -.55f && w > -.8f ? k.B : k.A, 3 => MathF.Sin(u * 14) * MathF.Sin(w * 5 + u * 3) > .42f ? k.B : k.A,
        4 => u < .05f + w * .12f ? k.B : k.A, 5 => u > .36f && u < .78f ? k.B : k.A, _ => k.A
    };

    void Jelly(Critter c, Look k, float s)
    {
        float r = s * .46f, beat = MathF.Sin(c.Phase * 1.2f), rx = r * (1 + .12f * beat), ry = r * (.9f - .12f * beat), top = c.Y - r * .35f; int n = Math.Max(3, (int)(r * 1.1f));
        for (int i = 0; i < n; i++) { float u = (i + .5f) / n * 2 - 1, x = c.X + u * rx * .8f, y = top; for (int j = 0; j < 4; j++) { float nx = c.X + u * rx * .8f + MathF.Sin(c.Phase * .8f + j * .9f + i) * r * .13f * (j + 1) * .6f - c.VX * j * .15f, ny = top + (j + 1) * r * .42f; v.Seg(x, y, nx, ny, i % 2 == 0 ? .5f : .32f, i % 2 == 0 ? k.B : k.A, .65f - j * .1f); (x, y) = (nx, ny); } }
        for (int y = (int)(top - ry - 1); y <= top + 1; y++) for (int x = (int)((c.X - rx - 1) * 2); x <= (c.X + rx + 1) * 2; x++)
        {
            float dx = ((x + .5f) * .5f - c.X) / rx, dy = (y + .5f - top) / ry, d = MathF.Sqrt(dx * dx + dy * dy), a = M.Sat((1 - d) * r * 1.3f + .5f) * M.Sat((.12f - dy) * ry + .5f); if (a <= 0) continue;
            var q = k.A.To(cream, M.Sat(.75f - d) * .45f); if (d > .8f) q = k.A.To(cream, .25f); if (MathF.Abs(MathF.Sin(MathF.Atan2(dx, -dy + .15f) * 4)) > .9f && d > .3f) q = k.B; v.Put(x, y, q, a * (.72f + .25f * d));
        }
        if (s > 7) { Eye(c.X - r * .3f, top - ry * .25f, s * .8f, c.Dir); Eye(c.X + r * .3f, top - ry * .25f, s * .8f, c.Dir); }
    }

    void Octopus(Critter c, Look k, float s)
    {
        float r = s * .27f, hy = c.Y - s * .16f; for (int i = 0; i < 6; i++)
        {
            float u = (i - 2.5f) / 2.5f, x = c.X + u * r * .75f, y = hy + r * .6f; int m = 5;
            for (int j = 1; j <= m; j++) { float f = j / (float)m, nx = c.X + u * r * (.75f + f * 1.2f) + MathF.Sin(c.Phase * .9f + f * 4 + i * 1.3f) * s * .07f * f - c.VX * f * .3f, ny = hy + r * .6f + f * s * .42f * (1 - MathF.Abs(u) * .35f); v.Seg(x, y, nx, ny, MathF.Max(.4f, r * .24f * (1 - f * .65f)), i % 2 == 0 ? k.A : k.A.To(k.B, .55f)); (x, y) = (nx, ny); }
        }
        v.Ell(c.X, hy - r * .15f, r * 1.02f, r * 1.12f, k.A); v.Ell(c.X - r * .2f, hy - r * .6f, r * .5f, r * .4f, k.A.To(cream, .3f), .7f); for (int i = 0; i < 4; i++) v.Ell(c.X + (M.H(i, 4) - .5f) * r * 1.3f, hy - r * (.3f + .6f * M.H(i, 6)), MathF.Max(.4f, r * .11f), MathF.Max(.4f, r * .11f), k.B, .8f);
        if (s > 6) { Eye(c.X - r * .42f, hy + r * .22f, s * .9f, c.Dir); Eye(c.X + r * .42f, hy + r * .22f, s * .9f, c.Dir); }
    }

    void Seahorse(Critter c, Look k, float s)
    {
        float d = c.Turn < 0 ? -1 : 1, bob = MathF.Sin(c.Phase * .8f) * .4f; float X(float u) => c.X + d * s * u; float Y(float w) => c.Y + s * w + bob; float w0 = MathF.Max(.5f, s * .085f); C a = k.A, b = k.B;
        v.Seg(X(-.05f), Y(.12f), X(-.02f), Y(.32f), w0 * .75f, a); v.Seg(X(-.02f), Y(.32f), X(.1f), Y(.42f), w0 * .55f, a); v.Seg(X(.1f), Y(.42f), X(.15f), Y(.32f), w0 * .42f, a); float fl = MathF.Sin(c.Phase * 3) * .03f; v.Ell(X(-.17f), Y(-.02f), s * .07f, s * (.12f + fl), k.Acc, .8f);
        v.Ell(X(0), Y(0), s * .13f, s * .2f, a); v.Seg(X(.02f), Y(-.14f), X(.03f), Y(-.3f), w0 * 1.1f, a); v.Ell(X(.06f), Y(-.34f), s * .11f, s * .09f, a); v.Seg(X(.12f), Y(-.32f), X(.27f), Y(-.28f), w0 * .5f, a);
        for (int i = 0; i < 4; i++) v.Seg(X(-.08f), Y(-.1f + i * .09f), X(.11f), Y(-.08f + i * .09f), .28f, b, .75f); v.Seg(X(.02f), Y(-.42f), X(-.03f), Y(-.48f), w0 * .4f, k.Acc); if (s > 6) Eye(X(.08f), Y(-.35f), s, d);
    }

    void Eel(Critter c, Look k, float s)
    {
        float d = c.Turn < 0 ? -1 : 1, w = MathF.Max(.7f, s * .05f); int n = Math.Max(6, (int)(s / 1.2f)); float px = 0, py = 0;
        for (int i = n; i >= 0; i--) { float u = i / (float)n, x = c.X + d * s * (.5f - u), y = c.Y + MathF.Sin(u * 7 - c.Phase * 1.4f) * s * .07f * (.3f + u); if (i < n) v.Seg(px, py, x, y, w * (1 - u * .55f), i / 2 % 2 == 0 ? k.A : k.B); (px, py) = (x, y); }
        v.Ell(px, py, w * 1.35f, w * 1.15f, k.A); Eye(px + d * w * .4f, py - w * .35f, s * .6f, d);
    }

    void Crab(Critter c, Look k, float s)
    {
        float r = s * .3f, h = r * .62f, y = c.Y - h * .2f, walk = c.Phase * (.4f + 1.6f * c.Wake); float lw = MathF.Max(.34f, s * .025f);
        foreach (int d in side) for (int i = 0; i < 3; i++) { float st = MathF.Sin(walk + i * 2 + d) * .12f * r * (.2f + 2 * c.Wake), kx = c.X + d * r * (1.1f + i * .16f), ky = y - r * (.15f - i * .18f); v.Seg(c.X + d * r * .7f, y + h * .3f, kx, ky, lw, k.B); v.Seg(kx, ky, c.X + d * r * (1.3f + i * .1f) + st, c.Y + s * .2f, lw, k.B); }
        foreach (int d in side) { float up = MathF.Sin(c.Phase * .7f + d) * .1f * r, ax = c.X + d * r * 1.15f, ay = y - r * .75f - up; v.Seg(c.X + d * r * .75f, y - h * .3f, ax, ay, lw * 1.3f, k.A); v.Ell(ax, ay - r * .16f, MathF.Max(.7f, r * .3f), MathF.Max(.6f, r * .26f), k.A); if (s > 7) v.Seg(ax, ay - r * .2f, ax - d * r * .12f, ay - r * .5f, .3f, ink, .8f); }
        v.Ell(c.X, y, r, h, k.A); v.Ell(c.X, y - h * .35f, r * .65f, h * .35f, k.A.To(cream, .35f), .7f); if (s > 7) for (int i = -1; i < 2; i++) v.Ell(c.X + i * r * .4f, y + h * .2f, .5f, .45f, k.B, .8f);
        foreach (int d in side) { float ex = c.X + d * r * .32f, ey = y - h * 1.35f; v.Seg(ex, y - h * .7f, ex, ey, .3f, k.B); if (s > 6) Eye(ex, ey, s * .7f, c.Dir); else v.Put((int)(ex * 2), (int)ey, ink, 1); }
    }
    static readonly int[] side = { -1, 1 };

    void Hermit(Critter c, Look k, float s)
    {
        // Idle shells keep themselves in. That is what a hermit crab is for.
        float d = c.Turn < 0 ? -1 : 1, r = MathF.Max(1.2f, s * .3f), o = M.Smooth(.04f, .2f, c.Wake), fx = c.X + d * r * (.5f + .55f * o), y = c.Y, lw = MathF.Max(.34f, s * .03f);
        for (int i = 0; i < 3; i++) { float st = MathF.Sin(c.Phase * 1.2f + i * 2) * .25f * r * o; v.Seg(fx, y + r * .2f, fx + d * r * (.1f + .3f * i) * (.4f + .6f * o) + st, y + s * .2f, lw, k.Acc); }
        v.Ell(fx, y + r * .1f, r * .42f, r * .4f, k.Acc); if (o > .3f) { v.Seg(fx, y, fx + d * r * .35f, y - r * .55f, .3f, k.Acc); Eye(fx + d * r * .35f, y - r * .6f, s * .6f, d); v.Ell(fx + d * r * .7f, y + r * .1f, r * .28f, r * .24f, k.Acc.To(cream, .2f)); }
        v.Ell(c.X - d * r * .1f, y - r * .15f, r, r * .86f, k.A); v.Ell(c.X - d * r * .75f, y - r * .6f, r * .5f, r * .45f, k.A.To(k.B, .35f)); v.Ell(c.X - d * r * 1.1f, y - r * .95f, r * .25f, r * .24f, k.B); for (int i = 0; i < 3; i++) { float u = -.55f + i * .45f; v.Seg(c.X + d * r * u, y - r * .8f + MathF.Abs(u) * r * .3f, c.X + d * r * (u + .12f), y + r * .5f - MathF.Abs(u) * r * .25f, MathF.Max(.3f, r * .08f), k.B, .85f); }
    }

    void Prawn(Critter c, Look k, float s)
    {
        float d = c.Turn < 0 ? -1 : 1, w = MathF.Max(.6f, s * .1f), px = 0, py = 0, kick = MathF.Sin(c.Phase * 1.5f) * .04f * (1 + 2 * c.Wake); int n = 6;
        for (int i = 0; i < 3; i++) v.Seg(c.X + d * s * (.05f + i * .09f), c.Y + s * .02f, c.X + d * s * (i * .09f) + MathF.Sin(c.Phase * 2 + i) * s * .04f, c.Y + s * .19f, .3f, k.B, .8f);
        for (int i = 0; i <= n; i++) { float u = i / (float)n, x = c.X + d * s * (.32f - u * .62f), y = c.Y - s * .13f * MathF.Sin(u * 2.7f + .3f) + s * u * u * (.22f + kick); if (i > 0) v.Seg(px, py, x, y, w * (1.1f - u * .6f), i % 2 == 0 ? k.A : k.A.To(k.B, .5f), .88f); (px, py) = (x, y); }
        v.Seg(px, py, px - d * s * .12f, py + s * .05f, w * .5f, k.B); v.Seg(px, py, px - d * s * .1f, py - s * .05f, w * .4f, k.B); float hx = c.X + d * s * .32f, hy = c.Y - s * .04f; v.Seg(hx, hy - w * .3f, hx + d * s * .14f, hy - s * .07f, .35f, k.A);
        for (int i = 0; i < 2; i++) { float f = MathF.Sin(c.Phase * .7f + i * 2) * .05f; v.Seg(hx, hy, hx + d * s * .2f, hy - s * (.16f + f), .26f, k.Acc, .7f); v.Seg(hx + d * s * .2f, hy - s * (.16f + f), hx + d * s * (.05f + i * .15f), hy - s * (.3f + f), .24f, k.Acc, .55f); } if (s > 5) Eye(hx - d * s * .02f, hy - w * .5f, s * .6f, d);
    }

    void Slug(Critter c, Look k, float s)
    {
        float d = c.Turn < 0 ? -1 : 1, h = MathF.Max(.8f, s * .13f), y = c.Y, st = MathF.Sin(c.Phase * .8f) * .05f; int n = 7; v.Seg(c.X - d * s * (.42f + st), y + h * .55f, c.X + d * s * .4f, y + h * .55f, h * .5f, k.B); v.Seg(c.X - d * s * (.3f + st), y, c.X + d * s * .3f, y, h, k.A);
        for (int i = 0; i < n; i++) { float u = i / (n - 1f), x = c.X + d * s * (.16f - u * .42f), sw = MathF.Sin(c.Phase * .9f + i) * h * .25f; v.Seg(x, y - h * .5f, x + sw - d * h * .3f, y - h * (1.5f + .5f * MathF.Sin(u * 3.1f)), MathF.Max(.4f, h * .24f), i % 2 == 0 ? k.Acc : k.B); }
        foreach (int i in side) v.Seg(c.X + d * s * (.32f + i * .03f), y - h * .5f, c.X + d * s * (.36f + i * .06f), y - h * 1.7f, MathF.Max(.3f, h * .2f), k.B); if (s > 5) v.Put((int)((c.X + d * s * .38f) * 2), (int)(y - h * .1f), ink, .9f);
    }

    void Rock(Critter c, Look k, float r, float t)
    {
        bool under = c.Y > pool.Surface + .5f; float w = c.Wake, x = c.X, y = c.Y;
        switch (k.Sp)
        {
            case Sp.Barnacle:
                v.Ell(x, y + .15f, r, r * .9f, k.B); v.Ell(x, y, r * .82f, r * .76f, k.A); if (r > 1.6f) for (int i = 0; i < 5; i++) { float a = i * 1.257f + .4f; v.Seg(x, y, x + MathF.Cos(a) * r * .8f, y + MathF.Sin(a) * r * .75f, .22f, k.B, .55f); }
                v.Ell(x, y, MathF.Max(.42f, r * .3f), MathF.Max(.42f, r * .26f), ink, .85f); if (under && w > .1f) { float o = M.Sat(.35f + .65f * MathF.Sin(c.Phase * 1.3f)); for (int i = -1; i < 2; i++) v.Seg(x, y - r * .1f, x + (i * .55f + .25f * MathF.Sin(c.Phase)) * r * o, y - r * (.5f + 1.5f * o), .3f, cream, .9f); }
                break;
            case Sp.Limpet: v.Ell(x, y + r * .12f, r * 1.05f, r * .8f, k.B); v.Ell(x, y, r * .92f, r * .68f, k.A); if (r > 1.3f) for (int i = 0; i < 7; i++) { float a = i * .9f + .2f; v.Seg(x, y - r * .1f, x + MathF.Cos(a) * r * .88f, y + MathF.Sin(a) * r * .62f, .2f, k.B, .5f); } v.Ell(x + MathF.Sin(c.Phase * .5f) * w * r * .3f, y - r * .15f, MathF.Max(.4f, r * .22f), MathF.Max(.4f, r * .2f), cream, .8f); break;
            case Sp.Mussel: { float a = (c.Jit - .5f) * 1.2f, dx = MathF.Sin(a) * r * .7f, dy = MathF.Cos(a) * r * .6f; v.Seg(x - dx, y - dy, x + dx, y + dy, r * .62f, k.B); v.Seg(x - dx, y - dy, x + dx * .8f, y + dy * .8f, r * .46f, k.A); v.Seg(x - dx * .8f - r * .12f, y - dy * .8f, x + dx * .2f - r * .15f, y + dy * .2f, .3f, k.Acc, .55f); if (under && w > .1f) v.Seg(x - dx, y - dy, x + dx, y + dy, .3f + r * .16f * M.Sat(MathF.Sin(c.Phase)), C.Hex(0xffb070)); break; }
            case Sp.Urchin: { int n = 11 + (int)r * 2; var b = k.A * .62f; for (int i = 0; i < n; i++) { float a = i * MathF.Tau / n + MathF.Sin(c.Phase * .6f + i) * (.05f + .25f * w), q = r * 1.25f; v.Seg(x, y, x + MathF.Cos(a) * q, y + MathF.Sin(a) * q * .95f, .28f, k.A, .9f); } v.Ell(x, y, r * .66f, r * .62f, b); v.Ell(x - r * .15f, y - r * .2f, r * .25f, r * .2f, k.Acc, .5f); break; }
            case Sp.Star: { for (int i = 0; i < 5; i++) { float a = i * MathF.Tau / 5 - 1.57f + (c.Jit - .5f) + .12f * MathF.Sin(c.Phase * .5f + i * 2) * (.3f + 2 * w), ex = x + MathF.Cos(a) * r * 1.2f, ey = y + MathF.Sin(a) * r * 1.1f; v.Seg(x, y, ex, ey, MathF.Max(.42f, r * .24f), k.B); v.Seg(x, y, x + (ex - x) * .85f, y + (ey - y) * .85f, MathF.Max(.34f, r * .15f), k.A); } v.Ell(x, y, r * .42f, r * .4f, k.A); if (r > 1.6f) v.Ell(x, y, r * .16f, r * .16f, k.Acc); break; }
            default:
            {
                // An anemone: a blob when the tide leaves it dry, tentacles when it is under, reaching further the busier it is.
                if (!under) { v.Ell(x, y, r * .8f, r * .7f, k.B); v.Ell(x - r * .2f, y - r * .25f, r * .35f, r * .25f, k.A, .8f); break; }
                v.Seg(x, y + r * .5f, x, y, r * .62f, k.B); int n = 7 + (int)(r * 2.2f);
                for (int i = 0; i < n; i++) { float u = i / (n - 1f) * 2 - 1, a = u * 1.45f, l = r * (1.05f + .45f * w) * (1 - .15f * MathF.Abs(u)), sw = MathF.Sin(c.Phase * .7f + i * .8f) * r * (.14f + .3f * w), bx = x + u * r * .5f, by = y - r * .1f, mx = bx + MathF.Sin(a) * l * .55f + sw * .4f, my = by - MathF.Cos(a) * l * .6f, ex = bx + MathF.Sin(a) * l + sw, ey = by - MathF.Cos(a) * l * 1.05f; float tw = MathF.Max(.36f, r * .1f); var q = i % 2 == 0 ? k.A : k.A.To(k.B, .3f); v.Seg(bx, by, mx, my, tw, q); v.Seg(mx, my, ex, ey, tw * .85f, q); if (r > 1.5f) v.Put((int)(ex * 2), (int)ey, k.Acc, .9f); }
                v.Ell(x, y, r * .62f, r * .32f, k.A.To(k.B, .4f)); break;
            }
        }
    }
}

// ───────────────────────────── a made-up Mac, for --demo ─────────────────────────────

// Speaks exactly as ps, vm_stat and pmset do on macOS, so the demo goes through the same reading as the real thing.
class Pretend : ISource
{
    class P { public int Pid, Ppid, Uid; public double Mb, Cpu, Used, Start, End = 1e9; public string Path; public Func<double, double> Busy; }
    readonly List<P> all = new(); public double Clock; double at; int next = 90; readonly Random r = new(24);
    public int Cores => 10; public double Now => Clock; public int Uid => 501;

    P Add(string path, double mb, double cpu, int ppid = 1, int uid = 501, double start = -200000, double end = 1e9, Func<double, double> busy = null)
    {
        var p = new P { Pid = next += 1 + r.Next(5), Ppid = ppid, Uid = uid, Mb = mb, Cpu = cpu, Path = path, Start = start, End = end, Busy = busy, Used = start < 0 ? r.NextDouble() * 900 : 0 }; all.Add(p); return p;
    }
    void App(string name, double mb, double cpu, int helpers, double each, double start = -90000, double end = 1e9, string dir = "/Applications/")
    {
        string root = $"{dir}{name}.app/Contents/"; int id = Add(root + "MacOS/" + (name == "Visual Studio Code" ? "Code" : name), mb, cpu, 1, 501, start, end).Pid; string v = name == "Google Chrome" ? $"Google Chrome Framework.framework/Versions/143.0.7499.41/Helpers/" : "";
        for (int i = 0; i < helpers; i++) { string k = i == 0 ? " (GPU)" : i == 1 ? "" : " (Renderer)", h = (name == "Visual Studio Code" ? "Code" : name) + " Helper" + k; Add($"{root}Frameworks/{v}{h}.app/Contents/MacOS/{h}", each * (.35 + r.NextDouble() * 1.5), r.NextDouble() < .3 ? r.NextDouble() * cpu : .02, id, 501, start + .3 * i, end); }
    }

    public Pretend()
    {
        all.Add(new P { Pid = 1, Uid = 0, Mb = 24, Cpu = .3, Path = "/sbin/launchd", Start = -260000 });
        foreach (var s in "logd smd UserEventAgent uninstalld fseventsd mediaremoted systemstats configd endpointsecurityd powerd keybagd remoted watchdogd mds kernelmanagerd diskarbitrationd coreduetd opendirectoryd apsd launchservicesd timed usbmuxd securityd locationd autofsd dasd distnoted logind revisiond KernelEventAgent bluetoothd notifyd corebrightnessd aslmanager cfprefsd syslogd thermalmonitord airportd mDNSResponder trustd nsurlsessiond symptomsd syspolicyd tccd sandboxd contextstored runningboardd coreaudiod wifip2pd biomed analyticsd sysmond amfid containermanagerd softwareupdated rapportd usbd hidd lsd cryptexd nehelper searchpartyd audioclocksyncd wifianalyticsd backupd triald mobileassetd storagekitd eligibilityd secinitd filecoordinationd authd netbiosd bootinstalld ctkd findmydeviced corespeechd rtcreportingd osanalyticshelper mobileactivationd PerfPowerServices spindump GSSCred".Split(' '))
            Add((s is "apsd" or "mds" ? "/System/Library/PrivateFrameworks/ApplePushService.framework/" : r.Next(3) == 0 ? "/usr/sbin/" : "/usr/libexec/") + s, 4 + Math.Pow(r.NextDouble(), 3) * 60, r.NextDouble() < .12 ? r.NextDouble() * 1.5 : 0, 1, 0);
        foreach (var s in "sharingd cloudd bird identityservicesd accountsd secd pboard suggestd duetexpertd knowledge-agent photolibraryd photoanalysisd mediaanalysisd fileproviderd callservicesd remindd CalendarAgent akd iconservicesagent AMPLibraryAgent AMPDeviceDiscoveryAgent assistantd siriactionsd homed imagent studentd ScreenTimeAgent usernoted networkserviceproxy ContextStoreAgent commerce followupd parsecd replayd routined tipsd tccd trustd cfprefsd distnoted lsd nsurlsessiond useractivityd translationd financed fmfd weatherd newsd passd calaccessd chronod donotdisturbd intelligenceplatformd mapspushd linkd naturallanguaged proactived progressd rmd sociallayerd spotlightknowledged swcd textunderstandingd transparencyd UsageTrackingAgent universalaccessd videosubscriptionsd voicebankingd watchlistd WiFiAgent wallpaperexportd geodMachServiceBridge ctkahp avconferenced BiomeAgent amsaccountsd appstoreagent askpermissiond audioanalyticsd betaenrollmentagent bluetoothuserd cdpd colorsyncd ContactsAgent corespotlightd dmd familycircled feedbackd gamed helpd icloudmailagent inputanalyticsd keyboardservicesd localspeechrecognition mdworker_shared mdworker_shared mdworker_shared mdworker_shared".Split(' '))
            Add("/System/Library/PrivateFrameworks/" + s + ".framework/" + s, 6 + Math.Pow(r.NextDouble(), 3) * 110, r.NextDouble() < .08 ? r.NextDouble() * 2 : 0);
        for (int i = 0; i < 46; i++) Add($"/System/Library/Frameworks/{(char)('A' + i % 26)}Kit.framework/Versions/A/XPCServices/{new[] { "CommCenter", "ThemeWidgetControlViewService", "QuickLookUIService", "AudioComponentRegistrar", "ExtensionKitService", "SafariLaunchAgent", "TrustedPeersHelper", "MTLCompilerService", "CVMServer" }[i % 9]}.xpc/Contents/MacOS/{new[] { "CommCenter", "ThemeWidgetControlViewService", "QuickLookUIService", "AudioComponentRegistrar", "ExtensionKitService", "SafariLaunchAgent", "TrustedPeersHelper", "MTLCompilerService", "CVMServer" }[i % 9]}", 5 + r.Next(30), 0);
        Add("/System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer", 420, 9, 1, 88); Add("/System/Library/Frameworks/CoreServices.framework/Versions/A/Frameworks/Metadata.framework/Versions/A/Support/mds_stores", 260, 2.5, 1, 0);
        Add("/System/Library/CoreServices/Dock.app/Contents/MacOS/Dock", 140, .3); Add("/System/Library/CoreServices/ControlCenter.app/Contents/MacOS/ControlCenter", 120, .6); Add("/System/Library/CoreServices/NotificationCenter.app/Contents/MacOS/NotificationCenter", 90, 0); Add("/System/Library/CoreServices/Spotlight.app/Contents/MacOS/Spotlight", 110, 0); Add("/System/Library/CoreServices/loginwindow.app/Contents/MacOS/loginwindow", 70, 0); Add("/System/Library/CoreServices/WindowManager.app/Contents/MacOS/WindowManager", 60, .1);
        App("Finder", 160, .4, 0, 0, dir: "/System/Library/CoreServices/"); App("Google Chrome", 610, 14, 17, 190); App("Slack", 340, 2.5, 4, 150); App("Rider", 2900, 7, 0, 0); App("Spotify", 280, 3, 3, 90); App("Mail", 230, .5, 0, 0, dir: "/System/Applications/"); App("Messages", 170, .2, 0, 0, dir: "/System/Applications/"); App("Claude", 380, 4, 3, 170); App("Notes", 130, 0, 0, 0, dir: "/System/Applications/");
        App("Docker", 210, 1, 0, 0); int dk = next; Add("/Applications/Docker.app/Contents/MacOS/com.docker.backend", 180, 2, dk); Add("/Applications/Docker.app/Contents/MacOS/com.docker.virtualization", 3400, 6, dk);
        App("Ghostty", 190, 2, 0, 0); int term = next; int sh = 0; for (int i = 0; i < 4; i++) { Add("/usr/bin/login", 5, 0, term, 0); Add("-/bin/zsh", 6 + i, i == 0 ? 1.5 : 0, next); if (i == 0) sh = next; }
        Add("/opt/homebrew/bin/node", 210, 3, sh); int node = next; all[^1].Busy = t => t > 26 && t < 78 ? 118 + 6 * Math.Sin(t) : 3; Add("/opt/homebrew/bin/node", 85, .4, node); Add("/opt/homebrew/bin/node", 70, .2, node); Add("/usr/local/share/dotnet/dotnet", 260, 5, sh); Add("/opt/homebrew/bin/python3", 145, 11, sh); Add("/usr/bin/ssh", 9, 0, sh); Add("/Users/you/.local/bin/claude", 330, 6, sh); Add("/opt/homebrew/bin/nvim", 48, .3, sh);
        Add("/Users/you/Library/Application Support/dotnet/runfile/rockpool/rockpool", 62, 1.2, sh); for (int i = 0; i < 6; i++) Add("/opt/homebrew/opt/postgresql@17/bin/postgres", 14 + i * 3, i == 0 ? .4 : 0);
        App("Photos", 520, 22, 0, 0, 12, 95, "/System/Applications/"); for (int i = 0; i < 5; i++) Add("/opt/homebrew/bin/ffmpeg", 120, 55, sh, 501, 38 + i, 60 + i * 2);
    }
    static string Time(double s) { long c = (long)(s * 100); return $"{c / 6000,3}:{c / 100 % 60:00}.{c % 100:00}"; }
    static string Etime(double s) { long t = (long)s; long d = t / 86400, h = t / 3600 % 24, m = t / 60 % 60; t %= 60; return d > 0 ? $"{d:00}-{h:00}:{m:00}:{t:00}" : h > 0 ? $"{h:00}:{m:00}:{t:00}" : $"{m:00}:{t:00}"; }
    public string Ps()
    {
        var sb = new StringBuilder(); double dt = Clock - at; at = Clock;
        foreach (var p in all)
        {
            if (Clock < p.Start || Clock > p.End) continue; double cpu = p.Busy?.Invoke(Clock) ?? p.Cpu * (.55 + .9 * M.Noise((float)Clock * .12f, p.Pid)); p.Used += cpu / 100 * dt;
            sb.Append(CultureInfo.InvariantCulture, $"{p.Pid,5} {p.Ppid,5} {p.Uid,5} {(long)(p.Mb * 1024),6} {Time(p.Used),9} {Etime(Clock - p.Start),11} {p.Path}\n");
        }
        return sb.ToString();
    }
    public double MemTotal() => 24.0 * 1073741824;
    public double MemUsed()
    {
        double used = (.56 + .2 * M.Smooth(12, 60, (float)Clock) - .14 * M.Smooth(78, 105, (float)Clock)) * MemTotal() / 16384;
        return Parse.VmStat($"Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                               21345.\nPages wired down:                        {(long)(used * .2)}.\nPages purgeable:                           9000.\nAnonymous pages:                         {(long)(used * .65) + 9000}.\nPages occupied by compressor:            {(long)(used * .15)}.\n");
    }
    public (int, bool) Battery() => Parse.Batt("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=23658595)\t72%; discharging; 6:11 remaining present: true\n");
    public string Args(int pid) => all.Find(p => p.Pid == pid) is { } q ? q.Path.EndsWith("/node") ? "node server.js --watch" : q.Path : "";
}

// ───────────────────────────── the terminal ─────────────────────────────

enum K { None, Quit, Esc, Enter, Up, Down, Left, Right, Back, Char, Move, Click, WheelUp, WheelDown }
record struct Key(K Kind, char C = '\0', int X = 0, int Y = 0);

static class Term
{
    [DllImport("libc")] static extern int tcgetattr(int fd, byte[] t);
    [DllImport("libc")] static extern int tcsetattr(int fd, int act, byte[] t);
    [DllImport("libc")] static extern void cfmakeraw(byte[] t);
    [DllImport("libc")] static extern nint read(int fd, byte[] buf, nint n);
    [DllImport("libc")] static extern int isatty(int fd);
    static readonly byte[] saved = new byte[512]; static bool raw; static readonly Stream stdout = Console.OpenStandardOutput(); static readonly List<byte> buf = new(); static long lastByte; static readonly Queue<Key> keys = new();
    public static readonly AutoResetEvent Stir = new(false);       // set when there is something to read
    public static bool Interactive => isatty(0) == 1 && isatty(1) == 1;

    public static void Enter()
    {
        _ = Console.WindowWidth;                                   // let .NET do its own terminal set-up before ours
        tcgetattr(0, saved); var t = (byte[])saved.Clone(); cfmakeraw(t); tcsetattr(0, 0, t); raw = true;
        Write("\x1b[?1049h\x1b[?25l\x1b[?7l\x1b[?1003h\x1b[?1006h\x1b]0;rockpool\x07\x1b[2J"u8);
        new Thread(() => { var b = new byte[512]; while (true) { nint n = read(0, b, b.Length); if (n <= 0) { Thread.Sleep(50); continue; } lock (buf) { for (int i = 0; i < n; i++) buf.Add(b[i]); lastByte = Stopwatch.GetTimestamp(); } Stir.Set(); } }, 256 * 1024) { IsBackground = true }.Start();
    }
    public static void Leave() { if (!raw) return; raw = false; Write("\x1b[?1003l\x1b[?1006l\x1b[?7h\x1b[0m\x1b[?25h\x1b[?1049l\x1b]0;\x07"u8); tcsetattr(0, 0, saved); }
    public static void Write(ReadOnlySpan<byte> b) { try { stdout.Write(b); stdout.Flush(); } catch (IOException) { } }
    public static void Title(string s) => Write(Encoding.UTF8.GetBytes("\x1b]0;" + s + "\x07"));

    public static bool Next(out Key k)
    {
        if (keys.Count == 0) lock (buf)
        {
            int i = 0;
            while (i < buf.Count)
            {
                byte c = buf[i];
                if (c != 27) { i++; if (c == 3) keys.Enqueue(new(K.Quit)); else if (c is 13 or 10) keys.Enqueue(new(K.Enter)); else if (c is 127 or 8) keys.Enqueue(new(K.Back)); else if (c is 9 or >= 32 and < 127) keys.Enqueue(new(K.Char, (char)c)); continue; }
                if (i + 1 >= buf.Count) { if (Stopwatch.GetElapsedTime(lastByte).TotalMilliseconds < 40) break; keys.Enqueue(new(K.Esc)); i++; continue; }
                if (buf[i + 1] == 'O') { if (i + 2 >= buf.Count) break; Arrow((char)buf[i + 2]); i += 3; continue; }
                if (buf[i + 1] != '[') { keys.Enqueue(new(K.Esc)); i++; continue; }
                int j = i + 2; while (j < buf.Count && (buf[j] < 0x40 || buf[j] > 0x7e)) j++; if (j >= buf.Count) break;
                string p = Encoding.ASCII.GetString(buf.GetRange(i + 2, j - i - 2).ToArray()); char f = (char)buf[j]; i = j + 1; if (!p.StartsWith('<')) { Arrow(f); continue; }
                var a = p[1..].Split(';'); if (a.Length < 3 || !int.TryParse(a[0], out int b) || !int.TryParse(a[1], out int x) || !int.TryParse(a[2], out int y)) continue;
                if (b == 64) keys.Enqueue(new(K.WheelUp)); else if (b == 65) keys.Enqueue(new(K.WheelDown)); else if ((b & 32) != 0) keys.Enqueue(new(K.Move, X: x - 1, Y: y - 1)); else if (f == 'M' && b < 3) keys.Enqueue(new(K.Click, X: x - 1, Y: y - 1));
            }
            buf.RemoveRange(0, i);
        }
        return keys.TryDequeue(out k);
    }
    static void Arrow(char f) { var k = f switch { 'A' => K.Up, 'B' => K.Down, 'C' => K.Right, 'D' => K.Left, _ => K.None }; if (k != K.None) keys.Enqueue(new(k)); }
}

// ───────────────────────────── App ─────────────────────────────

static class App
{
    static Pool pool = new(); static Canvas cv; static Art art; static ISource src; static Watcher watch; static bool demo, colour, quit; static double every = 2; static int fps = 8;
    static Critter hover, pinned; static int mx = -1, my = -1; static bool list, byMem, names = true, typing, help; static double namesTill = 14; static string filter = ""; static int row, scroll, lastRow = -1; static Family inside; static readonly List<object> rows = new();
    static volatile Snapshot fresh; static double freshDt; static volatile int askPid = -1; static volatile Tuple<int, string> args; static readonly AutoResetEvent readNow = new(false);
    static readonly float[] loads = new float[24];
    const int White = 0xf2f6fa, Soft = 0xb4c4d0, Dim = 0x8197a6, Orange = 0xff9a5c, Blue = 0x8fdcf0;

    const string Help = """
        rockpool: the programs running on your Mac, as creatures in a rock pool.

          dotnet run rockpool.cs                 your machine
          dotnet run rockpool.cs -- --demo       a made-up Mac: an app arrives, a program runs away
          dotnet run rockpool.cs -- --check      test the reading, and print what it finds here

          --every N     seconds between looks at the machine (default 2, from 1 to 60)
          --fps N       frames a second (default 8, from 2 to 30); lower costs less
          --hour N      light the pool as if it were this hour, 0 to 24
          --256         256 colours, for older terminals (--truecolor for the opposite)

        Reading the pool
          size          memory          a shoal    one app and its helpers
          movement      CPU             the rock   macOS's background services
          the water     free memory: the tide goes out as memory fills up
          the waves     how busy the whole machine is
          the moon      battery charge, on a laptop
          red, spiked   has used most of a core for 20 seconds or more

        Point at a creature to see what it is; click to keep its card open.
        tab lists everything, / searches, n shows names, ? shows this in the pool, q quits.

        It only looks. It cannot stop or change anything.
        """;

    public static int Run(string[] a)
    {
        double from = 0; bool check = false; double? hour = null; string term = Environment.GetEnvironmentVariable("TERM_PROGRAM") ?? "", ct = Environment.GetEnvironmentVariable("COLORTERM") ?? "";
        colour = ct.Contains("truecolor") || ct.Contains("24bit") || term is "iTerm.app" or "ghostty" or "WezTerm" or "vscode" || (Environment.GetEnvironmentVariable("TERM") ?? "").Contains("kitty");
        for (int i = 0; i < a.Length; i++)
        {
            double Num() => i + 1 < a.Length && double.TryParse(a[++i], NumberStyles.Float, CultureInfo.InvariantCulture, out double v) ? v : throw new ArgumentException($"{a[Math.Min(i, a.Length - 1)]} needs a number");
            try
            {
                switch (a[i])
                {
                    case "--demo": demo = true; break; case "--check": check = true; break; case "--256": colour = false; break; case "--truecolor": colour = true; break; case "--every": every = Math.Clamp(Num(), 1, 60); break; case "--fps": fps = (int)Math.Clamp(Num(), 2, 30); break; case "--hour": hour = Math.Clamp(Num(), 0, 24); break;
                    case "--from": from = Num(); break; case "--help": case "-h": Console.WriteLine(Help); return 0; default: Console.Error.WriteLine($"rockpool doesn't know {a[i]}. Try --help."); return 2;
                }
            }
            catch (ArgumentException e) { Console.Error.WriteLine(e.Message); return 2; }
        }
        if (check) return Check.Run();
        if (!Term.Interactive) { Console.Error.WriteLine("rockpool needs a terminal to draw in. Try --help."); return 1; }
        var pretend = demo ? new Pretend() : null; src = demo ? pretend : new Machine(); watch = new Watcher(src); cv = new Canvas(colour); art = new Art(cv, pool) { Hour = hour };
        using var s1 = PosixSignalRegistration.Create(PosixSignal.SIGTERM, c => { c.Cancel = true; quit = true; }); using var s2 = PosixSignalRegistration.Create(PosixSignal.SIGHUP, c => { c.Cancel = true; quit = true; });
        Term.Enter();
        try
        {
            Size();
            if (demo)
            {
                watch.Look(); pretend.Clock = .8; pool.Take(watch.Look(), 0);
                while (pretend.Clock < from) { for (int i = 0; i < 20; i++) pool.Step(.1f); pretend.Clock += 2; Took(watch.Look(), 2); }
            }
            else
            {
                watch.Look(); Thread.Sleep(600); pool.Take(watch.Look(), 0);        // two looks, so the first picture already knows who is busy
                new Thread(Reader, 512 * 1024) { IsBackground = true }.Start();
            }
            var clock = Stopwatch.StartNew(); double was = 0, looked = 0;
            while (!quit)
            {
                double now = clock.Elapsed.TotalSeconds; float dt = (float)Math.Min(.25, now - was); double real = now - was; was = now;
                while (Term.Next(out var k)) Press(k);
                if (demo) { pretend.Clock += real; if (pretend.Clock > 125) { pretend.Clock = 1; pretend = new Pretend { Clock = 1 }; src = pretend; watch = new Watcher(src); } if ((looked += real) >= every) { Took(watch.Look(), looked); looked = 0; } }
                else if (fresh is { } s) { fresh = null; Took(s, freshDt); }
                if (Size()) { pool.Wild(); pool.Step(dt); Frame(); }
                double left = 1.0 / fps - (clock.Elapsed.TotalSeconds - was); if (left > .001) Thread.Sleep((int)(left * 1000));
            }
        }
        finally { Term.Leave(); }
        return 0;
    }

    static void Took(Snapshot s, double dt)
    {
        pool.Take(s, dt); Array.Copy(loads, 1, loads, 0, loads.Length - 1); loads[^1] = s.Load * 100;
        if (hover != null && !Alive(hover)) hover = null; if (pinned != null && !Alive(pinned)) pinned = null; if (inside != null && inside.All.Count == 0) inside = null;
        var w = pool.Wild(); string t = w.Count > 0 ? $"rockpool: {w[0].Exe} {w[0].Cpu:0}%" : "rockpool"; if (t != title) Term.Title(new string((title = t).Where(c => !char.IsControl(c)).ToArray()));
    }
    static string title = "rockpool"; static bool Alive(Critter c) => pool.ByPid.TryGetValue(c.P.Pid, out var d) && d == c;

    static void Reader()
    {
        var c = Stopwatch.StartNew(); double last = 0;
        while (!quit)
        {
            double wait = Math.Max(.05, last + every - c.Elapsed.TotalSeconds); if (readNow.WaitOne((int)(wait * 1000)) && askPid >= 0) { int p = askPid; askPid = -1; args = Tuple.Create(p, src.Args(p)); continue; }
            var s = watch.Look(); double now = c.Elapsed.TotalSeconds; freshDt = now - last; last = now; fresh = s;
        }
    }

    static int cols, rowsN; static double sized = -99;
    static bool Size()
    {
        double now = Environment.TickCount64 / 1000.0; if (cols > 0 && now - sized < .3) return cols >= 60 && rowsN >= 20; sized = now;
        int w = Math.Min(Console.WindowWidth, 400), h = Math.Min(Console.WindowHeight, 120); if (w == cols && h == rowsN) return w >= 60 && h >= 20; cols = w; rowsN = h; Term.Write("\x1b[0m\x1b[2J"u8);
        if (w < 60 || h < 20) { Term.Write(Encoding.UTF8.GetBytes($"\x1b[1;1HThe pool needs 60 x 20.\x1b[2;1HThis is {w} x {h}.")); return false; }
        cv.Resize(w, h); pool.Resize(w, h); art.Resize(); return true;
    }

    static void Press(Key k)
    {
        if (k.Kind == K.Quit) { quit = true; return; }
        if (k.Kind is K.Move or K.Click)
        {
            mx = k.X; my = k.Y; int left = cols - 46; bool over = list && mx >= left; if (k.Kind == K.Move) return;
            if (help) { help = false; return; }
            if (over) { int i = my - 3 + scroll; if (my >= 3 && i < rows.Count && my < rowsN - 3) { if (row == i) Open(); row = i; } return; }
            hover = Find(mx, my); Pin(hover == pinned ? null : hover); return;
        }
        if (typing)
        {
            if (k.Kind == K.Char && k.C != '\t') { filter += k.C; row = 0; lastRow = -1; return; } if (k.Kind == K.Back) { if (filter.Length > 0) filter = filter[..^1]; lastRow = -1; return; }
            if (k.Kind == K.Esc) { typing = false; filter = ""; return; } typing = false; if (k.Kind == K.Enter) return;
        }
        switch (k.Kind)
        {
            case K.Esc: if (help) help = false; else if (pinned != null) Pin(null); else if (inside != null) Out(); else if (filter != "") filter = ""; else list = false; break;
            case K.Left: if (inside != null) Out(); break;
            case K.Down or K.WheelDown: if (!list) { if (k.Kind == K.Down) list = true; } else row++; break; case K.Up or K.WheelUp: if (!list) { if (k.Kind == K.Up) list = true; } else row = Math.Max(0, row - 1); break;
            case K.Enter or K.Right: if (list) Open(); break;
            case K.Char:
                switch (char.ToLowerInvariant(k.C))
                {
                    case 'q': quit = true; break; case '?': case 'h': help = !help; break; case 'n': names = !(names && (namesTill < 0 || pool.T < namesTill)); namesTill = -1; break; case '\t': case 'l': list = !list; inside = null; row = 0; break;
                    case 'm': case 'c': case 's': byMem = k.C == 'm' || k.C == 's' && !byMem; row = 0; lastRow = -1; break; case '/': list = typing = true; inside = null; filter = ""; row = 0; break;
                }
                break;
        }
    }
    static void Out() { var f = inside; inside = null; Rows(); row = Math.Max(0, rows.IndexOf(f)); }
    static void Open() { if (row >= rows.Count) return; if (rows[row] is Family f && f.All.Count > 1) { inside = f; row = 0; } else Pin(rows[row] is Critter c ? c : ((Family)rows[row]).Lead); }
    static void Pin(Critter c) { pinned = c; if (c == null) return; if (demo) args = Tuple.Create(c.P.Pid, src.Args(c.P.Pid)); else { askPid = c.P.Pid; readNow.Set(); } }

    static Critter Find(int cx, int cy)
    {
        float x = cx + .5f, y = cy * 2 + 1, best = 1; Critter b = null;
        foreach (var c in pool.ByPid.Values)
        {
            if (c.Hidden) continue; bool still = c.Fam.Look.Fixed; float rx = still ? c.Size * 1.1f + .6f : c.Size * .5f + .8f, ry = still ? c.Size + 1 : MathF.Max(1.4f, c.Size * (c.Fam.Look.Sp is Sp.Fish ? Look.Deep[c.Fam.Look.Form] * .6f : .35f) + .8f);
            float dx = (x - c.X) / rx, dy = (y - c.Y) / ry, d = MathF.Sqrt(dx * dx + dy * dy); if (d > 1) continue; d = d * .5f + MathF.Min(.45f, c.Size * .014f); if (d < best) { best = d; b = c; }      // small ones in front of big ones win
        }
        return b;
    }

    // ── words over the picture ──

    static void Rows()
    {
        object kept = row == lastRow && row < rows.Count ? rows[row] : null; rows.Clear(); bool Match(string s) => filter == "" || s.Contains(filter, StringComparison.OrdinalIgnoreCase);
        if (inside != null) { var l = new List<Critter>(inside.All); l.Sort((a, b) => { int k = byMem ? b.P.Rss.CompareTo(a.P.Rss) : MathF.Round(b.Cpu, 1).CompareTo(MathF.Round(a.Cpu, 1)); return k != 0 ? k : byMem || b.P.Rss == a.P.Rss ? a.P.Pid.CompareTo(b.P.Pid) : b.P.Rss.CompareTo(a.P.Rss); }); rows.AddRange(l); }
        else
        {
            var l = new List<Family>(); foreach (var f in pool.Fams.Values) { bool ok = Match(f.Name); if (!ok) foreach (var c in f.All) if (Match(c.Exe) || filter == c.P.Pid.ToString()) { ok = true; break; } if (ok) l.Add(f); }
            l.Sort((a, b) => { int k = byMem ? b.Mem.CompareTo(a.Mem) : MathF.Round(b.Cpu, 1).CompareTo(MathF.Round(a.Cpu, 1)); return k != 0 ? k : b.Mem != a.Mem ? b.Mem.CompareTo(a.Mem) : string.CompareOrdinal(a.Name, b.Name); }); rows.AddRange(l);
        }
        row = Math.Clamp(row, 0, Math.Max(0, rows.Count - 1)); if (kept != null && rows.IndexOf(kept) is >= 0 and var at) row = at; lastRow = row;       // stay on the same program when the order changes
    }

    static void Frame()
    {
        if (list) Rows(); bool narrow = cols < 92, showList = list && !(narrow && pinned != null); pool.Aside = list && !narrow ? 46 : 0; bool onList = showList && mx >= cols - 46; hover = mx >= 0 && !onList && my < rowsN - 2 ? Find(mx, my) : null;
        Critter pick = pinned ?? hover; Family glow = null; if (list && rows.Count > 0 && pinned == null) { if (rows[row] is Critter c) { glow = c.Fam; pick = hover ?? c; } else { glow = (Family)rows[row]; pick = hover ?? glow.Lead; } }
        art.Draw(pick, glow); var wild = pool.Wild();
        if (!help) { if (names && (namesTill < 0 || pool.T < namesTill) || glow != null) foreach (var f in pool.Fams.Values) if (f.Kind != Kind.Daemon && f.Lead != null && (glow == null || f == glow) && !f.Lead.Wild) Tag(f.Lead, f.Name, White); }
        int shown = 0; foreach (var c in wild) if (shown++ < 4) Tag(c, $"{c.Exe} {c.Cpu:0}%  {Fmt.Age(pool.Clock - c.HotSince)}", 0xffe08a);
        if (showList) List(); if (pick != null && !help && !(narrow && showList)) Card(pick, showList); Foot(wild); if (help) HelpBox(); Term.Write(cv.Flush());
    }

    static void Tag(Critter c, string s, int rgb)
    {
        if (c.Hidden) return; float up = c.Fam.Look.Fixed ? c.Size + 1.5f : c.Size * (c.Fam.Look.Sp is Sp.Fish ? Look.Deep[c.Fam.Look.Form] * .75f : .45f) + 1.5f; if (c.Puff > .2f) up = MathF.Max(up, c.Size * .8f + 3); s = " " + s + " ";
        int x = (int)M.Clamp(c.X - s.Length / 2f, 0, cols - s.Length), y = Math.Clamp((int)((c.Y - up) / 2), 0, rowsN - 3);
        for (int k = 0; k < 3; k++) { bool hit = false; for (int i = x; i < x + s.Length && i < cols; i++) if (cv.Ch[y * cols + i] != 0) { hit = true; break; } if (!hit) break; if (y == 0) return; y--; if (k == 2) return; } cv.Text(x, y, s, rgb);
    }

    const string Bars = "▁▂▃▄▅▆▇█";
    static string Spark(float[] h, int n, float top, int seen = 99) { var sb = new StringBuilder(); for (int i = h.Length - n; i < h.Length; i++) sb.Append(h.Length - i > seen ? ' ' : Bars[(int)M.Clamp(h[i] / top * 7.99f, 0, 7)]); return sb.ToString(); }

    static void Card(Critter c, bool beside)
    {
        var f = c.Fam; var L = new List<(string s, int rgb)>(); int w = 46; string title = c.Exe == "Code" ? f.Name : c.Exe; int n = f.All.Count;
        L.Add((title, White)); string an = "aeiou".Contains(f.Look.Noun[0]) ? "an " : "a ";
        L.Add((an + f.Look.Noun + (c.Hidden ? ", under the rocks" : n == 1 ? "" : f.Look.Fixed ? $", one of {n}" : c == f.Lead ? $", leading a shoal of {n}" : $" in {f.Name}'s shoal of {n}"), f.Look.A.To(new C(255, 255, 255), .35f).Rgb));
        L.Add((Names.About(f.Name, c.Exe, f.Kind, c.P.Path), Soft)); L.Add(("", 0)); float top = 5; foreach (float h in c.Hist) top = MathF.Max(top, h);
        if (c.Wild && pool.Clock - c.HotSince >= Pool.HotFor) L.Add(($"flat out for {Fmt.Age(pool.Clock - c.HotSince)}", Orange));
        L.Add(($"CPU     {Fmt.Pct(c.Cpu),-6} {Spark(c.Hist, 20, top, c.Seen)}", c.Cpu >= Pool.Hot ? Orange : Blue)); L.Add(($"memory  {Fmt.Mem(c.P.Rss)}" + (n > 1 ? $"  (all {n}: {Fmt.Mem(f.Mem)})" : ""), Blue));
        string par = c.P.Ppid <= 1 ? "" : pool.ByPid.TryGetValue(c.P.Ppid, out var pp) ? "  from " + pp.Exe : ""; L.Add(($"pid {c.P.Pid}  up {Fmt.Age(c.P.Age)}" + par, Soft));
        if (pinned == c)
        {
            string s = args is { } q && q.Item1 == c.P.Pid && q.Item2 != "" ? q.Item2 : c.P.Path; s = new string(s.Select(ch => char.IsControl(ch) ? ' ' : ch).ToArray()); L.Add(("", 0)); for (int i = 0; i < 4 && s != ""; i++) { int m = Math.Min(w - 4, s.Length); L.Add((i == 3 ? Fmt.Cut(s, w - 4) : s[..m], Dim)); s = s[m..]; }
        }
        int hgt = L.Count + 2, room = beside ? cols - 46 : cols, x = (int)c.X + (int)(f.Look.Fixed ? c.Size : c.Size * .5f) + 3, y = (int)(c.Y / 2) - hgt / 2; if (c.Hidden) { x = 2; y = 2; } if (x + w > room) x = (int)(c.X - (f.Look.Fixed ? c.Size : c.Size * .5f)) - w - 3; if (x < 0) x = c.X > room / 2 ? 0 : room - w; x = Math.Clamp(x, 0, Math.Max(0, room - w)); y = Math.Clamp(y, 0, Math.Max(0, rowsN - 2 - hgt));
        cv.Box(x, y, w, hgt); for (int i = 0; i < L.Count; i++) cv.Text(x + 2, y + 1 + i, Fmt.Cut(L[i].s, w - 4), L[i].rgb);
    }

    static void List()
    {
        int w = 46, x = cols - w, h = rowsN - 2, vis = h - 4; cv.Box(x, 0, w, h); string head = inside != null ? $"‹ {inside.Name}" : typing ? $"/{filter}_" : filter != "" ? $"/{filter}" : "In the pool"; cv.Text(x + 2, 0, Fmt.Cut(head, 40), White);
        cv.Text(x + 2, 1, inside != null ? "one line per process" : "one line per app", Dim); cv.Text(x + 30, 1, "CPU", byMem ? Dim : Blue); cv.Text(x + 38, 1, "memory", byMem ? Blue : Dim); scroll = Math.Clamp(scroll, Math.Max(0, row - vis + 1), Math.Max(0, row));
        if (rows.Count == 0) cv.Text(x + 2, 3, "nothing by that name", Soft);
        for (int i = 0; i < vis && i + scroll < rows.Count; i++)
        {
            object o = rows[i + scroll]; bool on = i + scroll == row; int y = 3 + i; var fam = o as Family ?? ((Critter)o).Fam; float cpu = o is Family f ? f.Cpu : ((Critter)o).Cpu; long mem = o is Family g ? g.Mem : ((Critter)o).P.Rss; string name = o is Family q ? q.Name + (q.All.Count > 1 ? $" ×{q.All.Count}" : "") : ((Critter)o).Exe.Replace(inside.Name + " ", "");
            cv.Text(x + 1, y, on ? "›" : " ", White); cv.Text(x + 2, y, "●", fam.Look.A.Rgb); cv.Text(x + 4, y, Fmt.Cut(name, 23), on ? White : Soft); cv.Text(x + 28, y, $"{Fmt.Pct(cpu),6}", cpu >= Pool.Hot ? Orange : cpu < .05f ? Dim : on ? White : Soft); cv.Text(x + 36, y, $"{Fmt.Mem(mem),8}", on ? White : Soft);
        }
        cv.Text(x + 2, h - 1, inside != null ? "↑↓ choose  enter card  ← back" : "↑↓ choose  enter open  s sort  / search", Dim);
    }

    static void Foot(List<Critter> wild)
    {
        int y = rowsN - 2; cv.Box(0, y, cols, 2); var s = pool.Now; int x = 1; void Say(string t, int rgb) { cv.Text(x, y, t, rgb); x += t.Length; }
        if (s.Problem != null) { Say(s.Problem, Orange); return; }
        Say("CPU ", Dim); Say($"{s.Load * 100:0}% ", White); if (cols > 90) Say(Spark(loads, 16, 100) + " ", Blue); Say("  memory ", Dim); Say($"{Fmt.Mem(s.MemUsed).Replace(Fmt.Mem(s.MemTotal)[^3..], "")} of {Fmt.Mem(s.MemTotal)}", s.MemUsed / s.MemTotal > .9 ? Orange : White); if (s.Battery >= 0) { Say("   battery ", Dim); Say($"{s.Battery}%" + (s.Plugged ? " plugged in" : ""), s.Battery <= 15 && !s.Plugged ? Orange : White); }
        if (cols > 78) { Say("   programs ", Dim); Say($"{s.Procs.Count}", White); if (pool.Under > 0 && cols > 104) Say($" ({pool.Under} under the rocks)", Dim); }
        if (wild.Count > 0) { string t = $"{Fmt.Cut(wild[0].Exe, 18)} is flat out"; if (x + t.Length + 3 < cols) cv.Text(cols - t.Length - 2, y, t, Orange); }
        string note = pool.T - pool.NewsAt < 9 ? pool.News : ""; string keys = "point at a creature   tab list   / search   n names   ? help   q quit"; if (list && cols < 92 && pinned != null) keys = "esc back to the list"; cv.Text(1, y + 1, note != "" ? Fmt.Cut(note, cols - 2) : keys, note != "" ? Soft : Dim);
    }

    static void HelpBox()
    {
        string[] t = { "Everything here is a program on this Mac.", "", "size         memory", "movement     CPU", "a shoal      one app and its helpers", "the rock     macOS's background services", "the water    free memory: low tide is full memory", "the waves    how busy the whole machine is", "the moon     battery charge", "red, spiked  flat out for 20 seconds or more", "", "An app is always the same creature.", "Click one to keep its card open.", "", "This only looks. It can't stop anything." };
        int w = 54, h = t.Length + 2, x = (cols - w) / 2, y = Math.Max(0, (rowsN - 2 - h) / 2); cv.Box(x, y, w, h); for (int i = 0; i < t.Length; i++) cv.Text(x + 2, y + 1 + i, t[i], i == 0 ? White : Soft);
    }
}

// ───────────────────────────── --check ─────────────────────────────

static class Check
{
    static int bad; static void Is(string what, object got, object want) { bool ok = Equals(got, want); if (!ok) bad++; Console.WriteLine($"  {(ok ? "ok  " : "FAIL")} {what}{(ok ? "" : $": got {got}, wanted {want}")}"); }

    // Laid out as Apple's own ps, vm_stat and pmset print them.
    const string Ps = """
            1     0     0  24512  31:07.42  3-04:11:09 /sbin/launchd
          412     1    88 431120 1204:33.08  3-04:10:58 /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer
         1033     1   501 612944  92:10.55    11:02:31 /Applications/Google Chrome.app/Contents/MacOS/Google Chrome
         1071  1033   501 188320   4:01.90    11:02:29 /Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Framework.framework/Versions/143.0.7499.41/Helpers/Google Chrome Helper (Renderer).app/Contents/MacOS/Google Chrome Helper (Renderer)
         1200     1   501  90112   0:12.00       41:07 /System/Volumes/Preboot/Cryptexes/OS/System/Library/Frameworks/WebKit.framework/Versions/A/XPCServices/com.apple.WebKit.WebContent.xpc/Contents/MacOS/com.apple.WebKit.WebContent
         1500     1   501 150000   0:09.31    02:00:00 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder
        70211 70210   501   6128   0:00.31       41:07 -/bin/zsh
        70300 70211   501      0   0:00.00       00:02 (node)
        70301 70211   501 102400   0:01.50       00:02 /opt/homebrew/bin/node
        70302     1   501      -         -           - /usr/libexec/secd
        """;

    public static int Run()
    {
        Console.WriteLine("Reading macOS's formats"); var p = Parse.Ps(Ps); Is("every line read", p.Count, 10);
        Is("CPU time past 60 minutes", p[1].CpuTime, 1204 * 60 + 33.08); Is("days in elapsed time", p[0].Age, 3 * 86400.0 + 4 * 3600 + 11 * 60 + 9); Is("comma decimals", Parse.Clock("1:02,50"), 62.5); Is("memory in bytes", p[2].Rss, 612944L * 1024); Is("dashes count as nothing", p[9].CpuTime + p[9].Age + p[9].Rss, 0.0);
        string Fam(int i) { var (a, _, k, _) = Names.Of(p[i]); return $"{a}/{k}"; } Is("app with spaces in its name", Fam(2), "Google Chrome/App"); Is("helper joins its app", Fam(3), "Google Chrome/App"); Is("the app leads, not the helper", Names.Of(p[2]).main && !Names.Of(p[3]).main, true); Is("WebKit page swims with Safari", Fam(4), "Safari/App"); Is("Finder is an app", Fam(5), "Finder/App"); Is("login shell", Fam(6), "zsh/Tool"); Is("dead process in brackets", Fam(7), "node/Tool"); Is("WindowServer lives on the rock", Fam(1), "WindowServer/Daemon");
        Is("vm_stat", Parse.VmStat("Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:                               10.\nPages wired down:                       100.\nPages purgeable:                         50.\n\"Translation faults\":              99999999.\nAnonymous pages:                        400.\nPages stored in compressor:             900.\nPages occupied by compressor:            30.\n"), 480.0 * 16384);
        Is("battery", Parse.Batt("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=4653155)\t87%; discharging; 5:12 remaining present: true\n"), (87, false)); Is("plugged in, full", Parse.Batt("Now drawing from 'AC Power'\n -InternalBattery-0 (id=4653155)\t100%; charged; 0:00 remaining present: true\n"), (100, true)); Is("no battery", Parse.Batt("Now drawing from 'AC Power'\n"), (-1, true));
        var f = new Fake(); var w = new Watcher(f); w.Look(); f.T = 2; f.Cpu = "0:11.00"; var s = w.Look(); Is("CPU between two looks", MathF.Round(s.Procs[0].Cpu), 50f); f.T = 4; f.Cpu = "0:01.00"; Is("a reused pid isn't a spike", w.Look().Procs[0].Cpu, 0f); Is("same name, same creature", M.Hash("Google Chrome", 1), 2792607116u);

        Console.WriteLine("\nThis machine"); var m = new Machine(); var watch = new Watcher(m); watch.Look(); Thread.Sleep(1000); var t = Stopwatch.StartNew(); s = watch.Look(); if (s.Problem != null) { Console.WriteLine("  " + s.Problem); return 1; }
        Console.WriteLine($"  programs {s.Procs.Count}, read in {t.ElapsedMilliseconds} ms\n  memory   {Fmt.Mem(s.MemUsed)} of {Fmt.Mem(s.MemTotal)} used\n  CPU      {s.Load * 100:0}% of {s.Cores} cores\n  battery  {(s.Battery < 0 ? "none" : s.Battery + "%")}{(s.Plugged ? ", plugged in" : "")}\n"); int none = 0; foreach (var q in s.Procs) if (q.Rss == 0) none++; if (none > s.Procs.Count / 4) Console.WriteLine($"  {none} gave no memory figure, so they will look small.\n");
        s.Procs.Sort((a, b) => b.Cpu != a.Cpu ? b.Cpu.CompareTo(a.Cpu) : b.Rss.CompareTo(a.Rss)); foreach (var q in s.Procs.Take(12)) { var (a, e, k, _) = Names.Of(q); Console.WriteLine($"  {Fmt.Pct(q.Cpu),6} {Fmt.Mem(q.Rss),8}  {Fmt.Cut(a == e ? a : a + ": " + e, 44),-44} {Look.For(a, k).Noun}"); }
        Console.WriteLine(bad == 0 ? "\nAll checks passed." : $"\n{bad} checks failed."); return bad == 0 ? 0 : 1;
    }
    class Fake : ISource { public double T; public string Cpu = "0:10.00"; public string Ps() => $"  55     1   501   1000   {Cpu}    01:00:00 /usr/libexec/x\n"; public double MemTotal() => 1; public double MemUsed() => 0; public (int, bool) Battery() => (-1, true); public string Args(int p) => ""; public int Cores => 4; public double Now => T; public int Uid => 0; }
}
