using System;
using System.Diagnostics;
using System.IO;
using System.Threading;
using System.Windows.Forms;

// Runs as the signed-in user. Startup warms the host only, never a browser or a torrent.
class GosterMovies {
    [STAThread]
    static int Main(string[] args) {
        bool startup = args.Length == 1 && args[0] == "--background";
        string root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, ".."));
        try {
            using (var gate = new Mutex(false, @"Local\GosterMoviesSignInLauncher")) {
                try {
                    if (!gate.WaitOne(30000)) throw new Exception("The launcher is already busy.");
                } catch (AbandonedMutexException) { }
                try {
                    string node = File.ReadAllText(Path.Combine(root, ".runtime", "node-path.txt")).Trim();
                    if (!Path.IsPathRooted(node) || !String.Equals(Path.GetFileName(node), "node.exe", StringComparison.OrdinalIgnoreCase))
                        throw new Exception("Install the Windows shortcuts again to locate Node.");
                    var options = new ProcessStartInfo(node, "tools/launch.mjs --no-browser") {
                        WorkingDirectory = root, CreateNoWindow = true, UseShellExecute = false
                    };
                    using (var check = Process.Start(options)) {
                        if (!check.WaitForExit(25000) || check.ExitCode != 0)
                            throw new Exception("Could not start the local PC host. Check port 8080 and the installation.");
                    }
                } finally { gate.ReleaseMutex(); }
            }
            if (!startup) {
                const string address = "http://127.0.0.1:8080/";
                foreach (string path in new[] {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe")
                }) {
                    if (!File.Exists(path)) continue;
                    Process.Start(new ProcessStartInfo(path, "--app="+address) { UseShellExecute = false });
                    return 0;
                }
                Process.Start(address);
            }
            return 0;
        } catch (Exception error) {
            if (!startup) MessageBox.Show(error.Message, "GosterMovies", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return 1;
        }
    }
}
