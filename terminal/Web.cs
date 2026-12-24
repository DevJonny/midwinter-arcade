// The C# half of the browser terminal. A program's own Term class talks to this instead of to
// libc, and page/worker.js is on the other side. Everything here runs on one thread, in a worker,
// so the page itself never waits for the program.
using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text;

[assembly: SupportedOSPlatform("browser")]

static partial class Web
{
    [JSImport("write", "terminal")] internal static partial void Write(string s);
    [JSImport("copy", "terminal")] internal static partial void Copy(string s);
    [JSImport("keep", "terminal")] static partial void Keep(string path, string text);
    [JSImport("scene", "terminal")] static partial void Show(string name, string more);

    public static int Width = 80, Height = 24; public static bool Pads;
    /// Where typed bytes go. They look exactly as they would from a real terminal.
    public static Action<byte[]> Typed;
    static TaskCompletionSource<bool> stir;

    [JSExport] internal static void Feed(string s) { Typed?.Invoke(Encoding.UTF8.GetBytes(s)); Stir(); }
    [JSExport] internal static void Resize(int w, int h, bool pads) { Width = w; Height = h; Pads = pads; Stir(); }
    /// Puts back a file from an earlier visit. The files live in memory; the page keeps the real copies.
    [JSExport] internal static void Restore(string path, string text) { if (Path.GetDirectoryName(path) is { Length: > 0 } dir) Directory.CreateDirectory(dir); File.WriteAllText(path, text); }
    public static void Saved(string path) => Keep(path, File.ReadAllText(path));

    /// Ends the wait below early.
    public static void Stir() => stir?.TrySetResult(true);
    /// Waits for a key or a new size. True if one came before the time was up.
    public static async Task<bool> Wait(int ms)
    {
        var mine = stir = new(TaskCreationOptions.RunContinuationsAsynchronously); return await Task.WhenAny(mine.Task, Task.Delay(ms)) == mine.Task;
    }

    static string was;
    /// Tells the page what is going on, so that it can offer the right buttons to somebody without a keyboard.
    public static void Scene(string name, string more = "") { string now = name + "\n" + more; if (now == was) return; was = now; Show(name, more); }
}
