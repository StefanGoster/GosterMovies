// Single user-facing shortcut. No shell, console window, URL or user
// supplied executable. The installer embeds the checked Node path.
using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Goster Home")]
[assembly: AssemblyProduct("Goster Home")]
[assembly: AssemblyDescription("Library, desktop and settings")]
internal static class HomeLauncher {
    static void Tell(string message){
        MessageBox.Show(message,"Goster Home",MessageBoxButtons.OK,MessageBoxIcon.Information);
    }
    [STAThread] static int Main(string[] args){
        bool restore=args.Length==1&&args[0]=="--restore";
        bool windows=args.Length==1&&args[0]=="--windows";
        if(args.Length>0&&!restore&&!windows)return 2;
        if(args.Length==0&&(Control.ModifierKeys&Keys.Shift)==Keys.Shift)windows=true;
        string signal=windows?HomeActivation.Windows:HomeActivation.Name;
        try{
            if(!restore&&HomeActivation.Show(signal))return 0;
            if(restore&&MessageBox.Show("Turn off Goster Home, restore the previous wallpaper and dock, and restore Start and the taskbar? Windows may request approval.\n\nYour media and saved settings stay on this PC.",
                "Restore Windows desktop",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return 0;
            bool created;
            using(var gate=new Mutex(true,@"Local\StefanGoster.Home.Start.V1",out created)){
                if(!created)return 0;
                if(!restore&&HomeActivation.Show(signal))return 0;
                string folder=Path.GetDirectoryName(Application.ExecutablePath);
                if(Path.GetFileName(folder)!=".runtime")return 2;
                var root=Directory.GetParent(folder).FullName;
                string node;
                using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("runtime.txt"))
                using(var reader=new StreamReader(stream))node=reader.ReadToEnd().Trim();
                if(Path.GetFullPath(node)!=node||!Path.GetFileName(node).Equals("node.exe",StringComparison.OrdinalIgnoreCase)||
                    !File.Exists(node)||!File.Exists(Path.Combine(root,@"tools\home-native.mjs")))
                    throw new FileNotFoundException();
                if(windows&&!File.Exists(Path.Combine(root,@"tools\home-windows.mjs")))throw new FileNotFoundException();
                var info=new ProcessStartInfo(node,windows?"tools/home-windows.mjs":"tools/home-native.mjs "+(restore?"restore":"apply")){
                    UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root,WindowStyle=ProcessWindowStyle.Hidden
                };
                using(var child=Process.Start(info)){
                    if(windows){
                        for(int i=0;i<450;i++){
                            if(child.WaitForExit(100))break;
                            if(HomeActivation.Show(signal))return 0;
                        }
                        if(child.HasExited&&child.ExitCode==0)return 0;
                        Tell("Windows controls could not open. Try Goster Home again.");return 1;
                    }
                    if(!child.WaitForExit(restore?185000:110000)||child.ExitCode!=0){
                        if(!restore&&HomeActivation.Show(signal))return 0;
                        Tell(restore?"Restoring the desktop did not finish. Check the desktop setup.":"Goster Home could not finish starting. Check the local PC host.");
                        return 1;
                    }
                }
                if(restore)return 0;
                for(int i=0;i<25;i++){
                    if(HomeActivation.Show(signal))return 0;
                    Thread.Sleep(100);
                }
                Tell("The desktop is running. Open Settings from its tray icon.");
                return 1;
            }
        }catch{
            Tell("Goster Home could not open. Repair the Start shortcut from the local installation.");
            return 1;
        }
    }
}
