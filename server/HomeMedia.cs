// Windows 10/11 desktop bridge. Windows sessions own every transport action.
// The optional private Chrome display fallback never reads a browser profile.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Windows.Media.Control;

internal static class HomeMedia
{
    private static string Key(string name) {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(name))).Replace("-", "").ToLowerInvariant();
    }
    private static string PlayerName(string app) {
        var a = app.ToLowerInvariant();
        if (a.Contains("youtube") || a.Contains("ytmusic")) return "YouTube Music";
        if (a.Contains("chrome")) return "Chrome";
        if (a.Contains("msedge") || a.Contains("microsoftedge")) return "Edge";
        if (a.Contains("spotify")) return "Spotify";
        if (a.Contains("firefox")) return "Firefox";
        return "Windows player";
    }
    // Use the split Windows Runtime metadata already installed with the OS.
    // The .NET Framework AsTask projection depends on the optional Windows SDK.
    private static T Wait<T>(Windows.Foundation.IAsyncOperation<T> work) {
        var info=(Windows.Foundation.IAsyncInfo)work;
        var timer=Stopwatch.StartNew();
        try {
            while (info.Status==Windows.Foundation.AsyncStatus.Started) {
                if (timer.ElapsedMilliseconds>2500) { info.Cancel(); throw new TimeoutException(); }
                System.Threading.Thread.Sleep(12);
            }
            return work.GetResults();
        } finally { info.Close(); }
    }
    // Read only the selected session's existing Windows artwork. Repaint it
    // into a small JPEG so no file path, metadata, or remote URL crosses over.
    private static object Sleeve(GlobalSystemMediaTransportControlsSessionMediaProperties meta) {
        if (meta.Thumbnail == null) return new { image = "" };
        using (var stream = Wait(meta.Thumbnail.OpenReadAsync())) {
            if (stream.Size < 24 || stream.Size > 2 * 1024 * 1024) return new { image = "" };
            uint size = (uint)stream.Size;
            var data = new byte[size];
            using (var reader = new Windows.Storage.Streams.DataReader(stream.GetInputStreamAt(0))) {
                if (Wait<uint>(reader.LoadAsync(size)) != size) return new { image = "" };
                reader.ReadBytes(data);
            }
            using (var input = new MemoryStream(data))
            using (var source = System.Drawing.Image.FromStream(input, false, false)) {
                if (source.Width < 2 || source.Height < 2 || (long)source.Width * source.Height > 12000000)
                    return new { image = "" };
                var scale = Math.Min(1, 448.0 / Math.Max(source.Width,source.Height));
                using (var canvas = new System.Drawing.Bitmap(Math.Max(1,(int)(source.Width * scale)),Math.Max(1,(int)(source.Height * scale))))
                using (var output = new MemoryStream()) {
                    using (var graphics = System.Drawing.Graphics.FromImage(canvas)) {
                        graphics.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                        graphics.DrawImage(source,0,0,canvas.Width,canvas.Height);
                    }
                    canvas.Save(output,System.Drawing.Imaging.ImageFormat.Jpeg);
                    if (output.Length > 160000) return new { image = "" };
                    return new { image = Convert.ToBase64String(output.ToArray()) };
                }
            }
        }
    }
    private static object Media(string[] args) {
        if(manager==null)manager=Wait(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        var output = new List<object>();
        int slot = 0;
        foreach (var session in manager.GetSessions()) {
            if (++slot > 12) break;
            try {
                var meta = Wait(session.TryGetMediaPropertiesAsync());
                var playback = session.GetPlaybackInfo();
                if (meta == null || playback == null || String.IsNullOrWhiteSpace(meta.Title)) continue;
                var id = Key(String.Join("\n", session.SourceAppUserModelId, slot.ToString(), meta.Title, meta.Artist));
                var playing = playback.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
                if (args.Length == 2 && args[1] == id && args[0] == "sleeve") return Sleeve(meta);
                bool toggle = false, pause = false, play = false, next = false, previous = false;
                try {
                    var buttons = playback.Controls;
                    toggle = buttons.IsPlayPauseToggleEnabled;
                    pause = buttons.IsPauseEnabled;
                    play = buttons.IsPlayEnabled;
                    next = buttons.IsNextEnabled;
                    previous = buttons.IsPreviousEnabled;
                } catch (Exception) { /* Read-only players still have a title. */ }
                if (args.Length == 2 && args[1] == id) {
                    bool ok = false;
                    switch(args[0]) {
                        case "toggle": if (toggle) ok = Wait(session.TryTogglePlayPauseAsync());
                                       else if (playing && pause) ok = Wait(session.TryPauseAsync());
                                       else if (!playing && play) ok = Wait(session.TryPlayAsync());
                                       break;
                        case "next": if (next) ok = Wait(session.TrySkipNextAsync()); break;
                        case "previous": if (previous) ok = Wait(session.TrySkipPreviousAsync()); break;
                    }
                    return new { ok };
                }
                double seconds = 0, duration = 0;
                try {
                    var line = session.GetTimelineProperties();
                    if (line != null) {
                        seconds = line.Position.TotalSeconds;
                        duration = Math.Max(0, line.EndTime.TotalSeconds);
                        if (playing && seconds >= 0 && duration > 0 && line.LastUpdatedTime.Year > 2000)
                            seconds += Math.Max(0, (DateTimeOffset.Now - line.LastUpdatedTime).TotalSeconds) * (playback.PlaybackRate ?? 1);
                    }
                } catch (Exception) { /* Live streams can have no readable timeline. */ }
                output.Add(new {
                    id, player = PlayerName(session.SourceAppUserModelId),
                    title = meta.Title, artist = meta.Artist, album = meta.AlbumTitle,
                    playing, seconds = Math.Max(0, Math.Min(seconds, duration)), duration,
                    toggle = toggle || (playing ? pause : play), previous, next
                });
            } catch (Exception) { /* A closing session does not hide other players. */ }
        }
        if (args.Length == 2) return new { ok = false };
        return new { sessions = output, available = true };
    }
    // A file can only be selected here on the PC. Never accept a path or
    // command line from the web application. Selection does not launch it.
    private static object PickGame() {
        Application.EnableVisualStyles();
        using (var form = new Form { TopMost = true, ShowInTaskbar = false, Opacity = 0 })
        using (var dialog = new OpenFileDialog()) {
            dialog.Title = "Goster Home - Choose an installed game";
            dialog.Filter = "Game applications (*.exe)|*.exe";
            dialog.Multiselect = false;
            dialog.CheckFileExists = true;
            dialog.DereferenceLinks = false;
            dialog.RestoreDirectory = true;
            form.Show();
            if (dialog.ShowDialog(form) != DialogResult.OK) return new { cancelled = true };
            var file = Path.GetFullPath(dialog.FileName);
            if (file.StartsWith(@"\\") || !file.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ||
                !File.Exists(file) || new DriveInfo(Path.GetPathRoot(file)).DriveType != DriveType.Fixed) return new { cancelled = true };
            var title = FileVersionInfo.GetVersionInfo(file).ProductName;
            if (String.IsNullOrWhiteSpace(title)) title = Path.GetFileNameWithoutExtension(file);
            var question = "Link this game to Goster Home? Only link a game you know and trust.\n\n"+title+"\n"+file;
            if (MessageBox.Show(form, question, "Goster Home", MessageBoxButtons.YesNo, MessageBoxIcon.Question,
                MessageBoxDefaultButton.Button2) != DialogResult.Yes) return new { cancelled = true };
            return new { file, title };
        }
    }
    // Keep one request alive while Windows' media broker is slow. Never queue
    // clicks for later. A timeout on discovery must not block a separate
    // read-only check of the desktop audio output.
    private static readonly Stopwatch clock = Stopwatch.StartNew();
    private static GlobalSystemMediaTransportControlsSessionManager manager;
    private static Task<object> inquiry;
    private static long retryAt, requestedAt;
    private static object Missing() { return new { available=false, sessions=new object[0] }; }
    private static object Check(string[] fields) {
        if(fields[0]=="caption") {
            string title=MusicCaption.Read();
            return new { title=title, id=title==null?null:Key("chrome-caption\n"+title) };
        }
        bool discover=fields[0]=="sessions";
        if(!discover) {
            if(inquiry!=null || manager==null)return new {ok=false};
            return Media(fields);
        }
        if(inquiry==null) {
            if(clock.ElapsedMilliseconds<retryAt)return Missing();
            requestedAt=clock.ElapsedMilliseconds;
            inquiry=Task.Run(()=>Media(fields));
        }
        try {
            if(!inquiry.Wait(360))return Missing();
            var result=inquiry.Result;
            inquiry=null;
            // A late result predating a tab change must not reappear.
            return clock.ElapsedMilliseconds-requestedAt>4000?Missing():result;
        } catch(Exception) {
            manager=null;
            inquiry=null;
            retryAt=clock.ElapsedMilliseconds+3000;
            return Missing();
        }
    }
    // The pipe belongs to one local host. The parent closes it when the
    // desktop is idle. An exit or a host restart also closes standard input.
    private static int Watch() {
        var serializer = new JavaScriptSerializer();
        string line;
        while ((line = Console.ReadLine()) != null) {
            if (line.Length > 80) return 2;
            var fields = line.Split(' ');
            if (!(fields.Length == 1 && (fields[0] == "sessions" || fields[0] == "caption")) &&
                !(fields.Length == 2 && fields[1].Length == 64 &&
                  (fields[0] == "sleeve" || fields[0] == "toggle" || fields[0] == "previous" || fields[0] == "next"))) return 2;
            try {
                var result = Task.Run(() => Check(fields)).GetAwaiter().GetResult();
                Console.WriteLine(serializer.Serialize(result));
            } catch (Exception) {
                Console.WriteLine("{\"available\":false,\"sessions\":[]}");
            }
        }
        return 0;
    }
    [STAThread]
    private static int Main(string[] args) {
        try {
            Console.OutputEncoding = new UTF8Encoding(false);
            if (args.Length==1 && args[0]=="watch") return Watch();
            object result;
            if (args.Length==1 && args[0]=="choose") result=PickGame();
            else if ((args.Length==1 && args[0]=="sessions") || args.Length==2)
                result=Task.Run(() => Media(args)).GetAwaiter().GetResult();
            else return 2;
            Console.WriteLine(new JavaScriptSerializer().Serialize(result));
            return 0;
        } catch (Exception) {
            Console.WriteLine("{\"available\":false,\"sessions\":[]}");
            return 1;
        }
    }
}
