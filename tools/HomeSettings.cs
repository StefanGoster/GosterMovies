// Current-user visual preferences only. Compiled independently of WebView2
// so Restore is available even if the display runtime is unavailable.
using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
using System.Text;
using System.Web.Script.Serialization;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using Microsoft.Win32;

internal static class HomeSettings {
    const string Start=@"Software\Microsoft\Windows\CurrentVersion\Start";
    const string Run=@"Software\Microsoft\Windows\CurrentVersion\Run";
    const string All="ShowAllAppsSection";
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
    static readonly string Private=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\..\.private"));
    static readonly string Menu=Path.Combine(Private,"start-appearance.json");
    static readonly string Old=Path.Combine(Private,"home-legacy.json");
    static readonly string Programs=Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
    static readonly string Engine=Path.Combine(Programs,@"Steam\steamapps\common\wallpaper_engine\wallpaper64.exe");
    static readonly string Rocket=Path.Combine(Programs,@"RocketDock\RocketDock.exe");
    static readonly string WeCommand="\""+Engine+"\" -silent";
    static readonly string DockCommand="\""+Rocket+"\"";
    internal class Backup {public int version;public bool we,rocket,weRun,rocketRun;}
    static void Require(bool ok){if(!ok)throw new InvalidOperationException();}
    static void Preserve(string file,object values){
        Require(Directory.Exists(Private)&&(File.GetAttributes(Private)&FileAttributes.ReparsePoint)==0);
        using(var f=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None))
        using(var w=new StreamWriter(f,new UTF8Encoding(false)))w.Write(Json.Serialize(values));
    }
    // WTSSessionInfo for the calling Windows session. A sign-out ends an
    // Exit even when Windows reuses the numeric session ID at next logon.
    // Only an opaque digest leaves this helper. Do not read the name fields.
    [DllImport("Wtsapi32.dll",ExactSpelling=true)]
    static extern bool WTSQuerySessionInformationW(IntPtr server,int session,int field,out IntPtr data,out int size);
    [DllImport("Wtsapi32.dll")]
    static extern void WTSFreeMemory(IntPtr data);
    static object SignIn(){
        IntPtr data;int size;
        const int WTSSessionInfo=24;
        Require(WTSQuerySessionInformationW(IntPtr.Zero,-1,WTSSessionInfo,out data,out size));
        try{
            // x64 WTSINFOW ends in five LARGE_INTEGER time fields, the
            // last two are LogonTime and CurrentTime in FILETIME units.
            Require(size==216);
            int id=Marshal.ReadInt32(data,4);
            long logon=Marshal.ReadInt64(data,size-16);
            Require(id==Process.GetCurrentProcess().SessionId&&logon>0&&logon<=Marshal.ReadInt64(data,size-8));
            using(var hash=SHA256.Create()){
                byte[] raw=BitConverter.GetBytes(id).Concat(BitConverter.GetBytes(logon)).ToArray();
                return new{session=BitConverter.ToString(hash.ComputeHash(raw)).Replace("-","").ToLowerInvariant()};
            }
        }finally{WTSFreeMemory(data);}
    }
    static bool SupportsStart(){
        using(var k=Registry.LocalMachine.OpenSubKey(@"SOFTWARE\Microsoft\Windows NT\CurrentVersion")){
            var build=int.Parse((string)k.GetValue("CurrentBuild"));
            int update=Convert.ToInt32(k.GetValue("UBR"));
            return ((build==26100||build==26200)&&update>=9278)||(build==26300&&update>=8553)||build>=28000;
        }
    }
    static int GetAll(RegistryKey k){
        if(k.GetValue(All)==null)return -1;
        Require(k.GetValueKind(All)==RegistryValueKind.DWord);
        int n=(int)k.GetValue(All);Require(n==0||n==1);return n;
    }
    static object MenuOption(string op){
        if(!SupportsStart())return new{available=false};
        if(op=="reset"&&!File.Exists(Menu))op="status";
        using(var k=Registry.CurrentUser.OpenSubKey(Start,op!="status")){
            if(k==null)return new{available=false};
            int current=GetAll(k);
            if(op!="status"){
                if(!File.Exists(Menu))Preserve(Menu,new{version=1,original=current});
                var saved=Json.Deserialize<System.Collections.Generic.Dictionary<string,int>>(File.ReadAllText(Menu));
                int original=saved["original"];Require(saved["version"]==1&&original>=-1&&original<=1);
                int target=op=="reset"?original:op=="show"?1:0;
                if(target!=current){
                    if(target==-1)k.DeleteValue(All);
                    else k.SetValue(All,target,RegistryValueKind.DWord);
                    k.Flush();
                }
                Require(GetAll(k)==target);
            }
            return new{available=true,all=GetAll(k)!=0,restorable=File.Exists(Menu)};
        }
    }
    static Process Exact(string file){
        var ps=Process.GetProcessesByName(Path.GetFileNameWithoutExtension(file))
            .Where(p=>p.SessionId==Process.GetCurrentProcess().SessionId).ToArray();
        if(ps.Length==0)return null;
        Require(ps.Length==1&&String.Equals(ps[0].MainModule.FileName,file,StringComparison.OrdinalIgnoreCase));
        return ps[0];
    }
    static bool Matches(RegistryKey k,string name,string cmd){
        var val=k.GetValue(name);
        if(val==null)return false;
        Require(k.GetValueKind(name)==RegistryValueKind.String&&String.Equals(val as string,cmd,StringComparison.Ordinal));
        return true;
    }
    static void Launch(string file,string args,bool wait){
        Require(File.Exists(file)&&(File.GetAttributes(file)&FileAttributes.ReparsePoint)==0);
        var info=new ProcessStartInfo(file,args){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(file),
            CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};
        using(var p=Process.Start(info))if(wait)Require(p.WaitForExit(10000)&&p.ExitCode==0);
    }
    static object Legacy(string op){
        using(var k=Registry.CurrentUser.OpenSubKey(Run,op=="swap"||op=="undo")){
            Require(k!=null);
            var we=Exact(Engine);
            var dock=Exact(Rocket);
            var state=new Backup{version=1,we=we!=null,rocket=dock!=null,
                weRun=Matches(k,"WallpaperEngine",WeCommand),rocketRun=Matches(k,"RocketDock",DockCommand)};
            if(op=="check")return state;
            if(!File.Exists(Old)){
                if(op=="undo")return state;
                Require(op=="preserve");
                Preserve(Old,state);
            }
            var old=Json.Deserialize<Backup>(File.ReadAllText(Old));
            Require(old.version==1);
            if(op=="swap"){
                Require(!state.rocket||old.rocket);
                Require(!state.we||old.we);
                Require(!state.weRun||old.weRun);
                Require(!state.rocketRun||old.rocketRun);
                if(old.rocket&&dock!=null){
                    Require(dock.CloseMainWindow()&&dock.WaitForExit(6000));
                }
                if(old.we&&we!=null)Launch(Engine,"-control stop",true);
                if(old.weRun&&Matches(k,"WallpaperEngine",WeCommand))k.DeleteValue("WallpaperEngine");
                if(old.rocketRun&&Matches(k,"RocketDock",DockCommand))k.DeleteValue("RocketDock");
                k.Flush();
            }
            if(op=="undo"){
                if(old.weRun&&!state.weRun)k.SetValue("WallpaperEngine",WeCommand,RegistryValueKind.String);
                if(old.rocketRun&&!state.rocketRun)k.SetValue("RocketDock",DockCommand,RegistryValueKind.String);
                k.Flush();
                if(old.rocket&&dock==null)Launch(Rocket,"",false);
                if(old.we)Launch(Engine,we==null?"-silent":"-control play",we!=null);
            }
            return old;
        }
    }
    public static int Main(string[] args){
        try{
            Require(args.Length==1);string op=args[0];
            object result;
            switch(op){
                case "session":result=SignIn();break;
                case "status":case "hide":case "show":case "reset":result=MenuOption(op);break;
                case "check":case "preserve":case "swap":case "undo":result=Legacy(op);break;
                default:return 2;
            }
            Console.WriteLine(Json.Serialize(result));return 0;
        }catch{return 1;}
    }
}
