// Runs one pinned engine in a Windows Job. Closing the last handle terminates
// the entire job, even if the broker crashes or is killed during a stream.
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

internal static class EngineJob {
    [StructLayout(LayoutKind.Sequential)]
    struct Limits {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
        public ulong ReadOperationCount, WriteOperationCount, OtherOperationCount;
        public ulong ReadTransferCount, WriteTransferCount, OtherTransferCount;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
    [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);

    static int Main(string[] args) {
        int port, budget;
        if (args.Length != 4 || !Int32.TryParse(args[0], out port) || port < 1024 || port > 65535 ||
            !Int32.TryParse(args[1], out budget) || budget < 128 || budget > 2048) return 2;
        string path = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, args[3] == "gst"
            ? "TorrServer-gst-windows-amd64.exe" : "TorrServer-windows-amd64.exe");
        string switches = "--ip 127.0.0.1 --port " + port + " --httpauth --path . --rdb";
        if (args[2] == "local") switches += " --torrentaddr 127.0.0.1:0 --pubipv4 192.0.2.1";
        var job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) return 3;
        try {
            var limits = new Limits {
                LimitFlags = 0x2000 | 0x200, // KILL_ON_JOB_CLOSE and JOB_MEMORY
                JobMemoryLimit = (UIntPtr)((ulong)budget * 1048576UL)
            };
            if (!SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits))) return 4;
            // Assign this supervisor first. All descendants are constrained from birth.
            if (!AssignProcessToJobObject(job, Process.GetCurrentProcess().Handle)) return 5;
            var info = new ProcessStartInfo(path, switches) {
                UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true,
                RedirectStandardOutput = true, RedirectStandardError = true
            };
            using (var child = Process.Start(info)) {
                Console.WriteLine(child.Id);
                // Drop engine logs containing magnet links and other private metadata.
                child.BeginOutputReadLine();
                child.BeginErrorReadLine();
                var end = new ManualResetEvent(false);
                var watch = new Thread(() => {
                    try { Console.Read(); } finally { end.Set(); }
                }) { IsBackground = true };
                watch.Start();
                while (!end.WaitOne(150) && !child.HasExited) {}
                if (!child.HasExited) {
                    child.Kill();
                    child.WaitForExit(1000);
                }
            }
        } finally { CloseHandle(job); }
        return 0;
    }
}
