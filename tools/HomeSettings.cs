// Current-user visual preferences only. Compiled independently of WebView2
// so Restore is available even if the display runtime is unavailable.
using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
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
            string rule=PolicyState();
            if(op=="show"||op=="hide")Require(rule=="free");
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
            return new{available=true,all=rule=="owned"||rule=="hidden"?false:GetAll(k)!=0,restorable=File.Exists(Menu)};
        }
    }
    // Windows 11 list, Recent and size preferences never edit pin databases,
    // account details or document history. The optional rule is separate.
    static readonly string[] Fields={All,"ShowRecentSection","ShowPinnedSection","StartMenuSize"};
    static readonly string Sections=Path.Combine(Private,"windows-sections-v1.json");
    static int[] ReadSections(RegistryKey k){return ReadValues(k,Fields);}
    static int[] ReadValues(RegistryKey k,string[] names){
        int[] state=new int[names.Length];
        for(int i=0;i<names.Length;i++){
            var val=k.GetValue(names[i],null,RegistryValueOptions.DoNotExpandEnvironmentNames);
            if(val==null){state[i]=-1;continue;}
            Require(k.GetValueKind(names[i])==RegistryValueKind.DWord);
            state[i]=(int)val;Require(state[i]>=0&&state[i]<=(i==3?2:1));
        }
        return state;
    }
    static int[] Baseline(string path,int length=4){
        var f=new FileInfo(path);
        Require(f.Exists&&f.Length<=1024&&(f.Attributes&FileAttributes.ReparsePoint)==0);
        int[] saved=Json.Deserialize<int[]>(File.ReadAllText(path));
        Require(saved!=null&&saved.Length==length);
        for(int i=0;i<saved.Length;i++)Require(saved[i]>=-1&&saved[i]<=(i==3?2:1));
        return saved;
    }
    static void WriteOne(RegistryKey k,int index,int n,string[] names=null){
        if(names==null)names=Fields;
        if(n<0)k.DeleteValue(names[index],false);
        else k.SetValue(names[index],n,RegistryValueKind.DWord);
    }
    internal static object ConfigureSections(RegistryKey k,string path,string op){
        var before=ReadSections(k);
        var wanted=(int[])before.Clone();
        bool exists=File.Exists(path);
        switch(op){
            case "view":break;
            case "minimal":
                wanted[0]=0;wanted[1]=0;
                if(wanted[2]==0)wanted[2]=1;
                wanted[3]=1;break;
            case "compact":wanted[3]=1;break;
            case "auto":wanted[3]=0;break;
            case "large":wanted[3]=2;break;
            case "recent":wanted[1]=1;break;
            case "no-recent":wanted[1]=0;break;
            case "list":wanted[0]=1;break;
            case "no-list":wanted[0]=0;break;
            case "revert":if(exists)wanted=Baseline(path);break;
            default:throw new InvalidOperationException();
        }
        if(op!="revert"&&op!="view"&&wanted[0]==0&&wanted[1]==0&&wanted[2]==0)wanted[2]=1;
        bool changed=!wanted.SequenceEqual(before);
        if(changed){
            if(!exists){
                Preserve(path,before);
                Require(Baseline(path).SequenceEqual(before));
            }else Baseline(path);
            var applied=new List<int>();
            Require(ReadSections(k).SequenceEqual(before));
            try{
                // Show pins before hiding both lists. Restore in reverse order.
                foreach(int i in wanted[2]==0?new[]{0,1,3,2}:new[]{2,0,1,3}){
                    if(wanted[i]==before[i])continue;
                    WriteOne(k,i,wanted[i]);applied.Add(i);
                }
                k.Flush();Require(ReadSections(k).SequenceEqual(wanted));
            }catch{
                applied.Reverse();
                foreach(int i in applied)if(ReadSections(k)[i]==wanted[i])WriteOne(k,i,before[i]);
                k.Flush();throw;
            }
        }
        return new{available=true,all=wanted[0]!=0,recent=wanted[1]!=0,pins=wanted[2]!=0,
            size=wanted[3]<0?0:wanted[3],changed=changed,running=TaskbarRunning(),different=File.Exists(path)&&!Baseline(path).SequenceEqual(wanted)};
    }
    static bool TaskbarRunning(){ return RunningHere("TranslucentTB"); }
    static bool RunningHere(string name){
        try{
            int own=Process.GetCurrentProcess().SessionId;
            bool found=false;
            foreach(var p in Process.GetProcessesByName(name))using(p){
                if(p.SessionId==own&&!p.HasExited)found=true;
            }
            return found;
        }catch{return false;}
    }
    // Some Windows releases register the new switch before Start actually
    // honors it. Never claim a stored size is active on a known staged layout.
    [StructLayout(LayoutKind.Sequential)] struct Feature {public uint id,flags,payload;}
    [DllImport("ntdll.dll")] static extern int RtlQueryFeatureConfiguration(uint id,uint type,out long stamp,out Feature feature);
    static bool PendingLayout(){
        try{
            long stamp;Feature f;
            // Read-only rollout hint. Unknown/new builds use ordinary options.
            return RtlQueryFeatureConfiguration(61754985,1,out stamp,out f)==0&&((f.flags>>4)&3)==1;
        }catch{return false;}
    }
    // The optional fallback is the Windows "Remove All Programs list" rule.
    // Restrict the elevation to Windows' own reg.exe and ONE predefined value
    // under the initiating user's SID. No UI-provided text enters this call.
    const string PolicyKey=@"Software\Microsoft\Windows\CurrentVersion\Policies\Explorer";
    const string PolicyName="NoStartMenuMorePrograms";
    const string Proof="{\"version\":1,\"original\":-1,\"value\":1}";
    static readonly string Receipt=Path.Combine(Private,"windows-app-list-v1.json");
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    static extern IntPtr SendMessageTimeout(IntPtr hwnd,uint message,IntPtr param,string area,uint flags,uint timeout,out UIntPtr result);
    static int PolicyValue(RegistryKey root){
        using(var k=root.OpenSubKey(PolicyKey)){
            if(k==null||k.GetValue(PolicyName)==null)return -1;
            if(k.GetValueKind(PolicyName)!=RegistryValueKind.DWord)return -2;
            int n=(int)k.GetValue(PolicyName);return n>=0&&n<=3?n:-2;
        }
    }
    static bool KnownReceipt(string file){
        var f=new FileInfo(file);
        return f.Exists&&f.Length==Proof.Length&&(f.Attributes&FileAttributes.ReparsePoint)==0&&File.ReadAllText(file)==Proof;
    }
    internal static string RuleState(int machine,int user,string file){
        if(machine!=-1)return machine==1?"hidden":"managed";
        if(user==1)return KnownReceipt(file)?"owned":"hidden";
        // An update can drop the rule while the exact prior receipt remains.
        // Offer the same explicit confirmation again in that case.
        return user!=-1||(File.Exists(file)&&!KnownReceipt(file))?"managed":"free";
    }
    static string PolicyState(){
        try{return RuleState(PolicyValue(Registry.LocalMachine),PolicyValue(Registry.CurrentUser),Receipt);}
        catch{return "managed";}
    }
    internal static void ChangeRule(string path,bool hide,Func<int> machine,Func<int> user,Action<bool> set){
        Require(Directory.Exists(Private)&&(File.GetAttributes(Private)&FileAttributes.ReparsePoint)==0);
        Require(RuleState(machine(),user(),path)==(hide?"free":"owned"));
        if(hide&&!KnownReceipt(path)){
            using(var f=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                var bytes=Encoding.ASCII.GetBytes(Proof);f.Write(bytes,0,bytes.Length);f.Flush(true);
            }
        }
        try{
            Require(KnownReceipt(path)&&machine()==-1&&user()==(hide?-1:1));
            set(hide);
            Require(user()==(hide?1:-1));
        }finally{
            // Retain the receipt even after a launcher failure if Windows did
            // apply the rule. Never remove an unknown or replaced file.
            if(user()==-1&&KnownReceipt(path))File.Delete(path);
        }
    }
    static void WritePolicy(bool hide){
        string sid;
        using(var who=System.Security.Principal.WindowsIdentity.GetCurrent())sid=who.User.Value;
        Require(System.Text.RegularExpressions.Regex.IsMatch(sid,@"^S-1-5-21-[0-9]+-[0-9]+-[0-9]+-[0-9]+$"));
        var args=(hide?"ADD ":"DELETE ")+@"HKU\"+sid+@"\"+PolicyKey+" /v "+PolicyName+(hide?" /t REG_DWORD /d 1":"")+" /f";
        var run=new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"reg.exe"),args){
            WorkingDirectory=Environment.SystemDirectory,UseShellExecute=true,Verb="runas",WindowStyle=ProcessWindowStyle.Hidden
        };
        using(var job=Process.Start(run))Require(job!=null&&job.WaitForExit(15000)&&job.ExitCode==0);
        UIntPtr ignored;
        SendMessageTimeout(new IntPtr(0xffff),0x1a,IntPtr.Zero,"Policy",2,120,out ignored);
    }
    static void SetListRule(bool hide){
        ChangeRule(Receipt,hide,()=>PolicyValue(Registry.LocalMachine),()=>PolicyValue(Registry.CurrentUser),WritePolicy);
    }
    const string Theme=@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
    static readonly string GlassFile=Path.Combine(Private,"windows-glass-v1.json");
    static readonly string[] Tints={"ColorPrevalence","EnableTransparency"};
    [StructLayout(LayoutKind.Sequential)] struct Contrast {public uint size,flags;public IntPtr scheme;}
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]
    static extern bool SystemParametersInfo(uint action,uint size,ref Contrast info,uint flags);
    static bool AllowTint(){
        var info=new Contrast();info.size=(uint)Marshal.SizeOf(typeof(Contrast));
        return SystemParametersInfo(0x42,info.size,ref info,0)&&(info.flags&1)==0;
    }
    static void PaintNotice(){
        UIntPtr ignored;
        SendMessageTimeout(new IntPtr(0xffff),0x1a,IntPtr.Zero,"ImmersiveColorSet",2,120,out ignored);
    }
    // These are Windows' own personalization switches. Do not edit the accent
    // palette, app colors, caption colors, contrast theme or any display mode.
    internal static bool ConfigureGlass(RegistryKey k,string path,string op,bool allowed){
        var before=ReadValues(k,Tints);
        int[] wanted;
        if(op=="revert"&&File.Exists(path))wanted=Baseline(path,2);
        else if(op=="glass"||(op=="minimal"&&allowed&&before[1]!=0))wanted=new[]{0,1};
        else if(op=="accent")wanted=new[]{1,before[1]};
        else if(op=="view"||op=="minimal"||op=="revert")return false;
        else throw new InvalidOperationException();
        if(wanted.SequenceEqual(before))return false;
        Require(allowed);
        if(!File.Exists(path))Preserve(path,before);
        Baseline(path,2);
        Require(ReadValues(k,Tints).SequenceEqual(before));
        try{
            for(int i=0;i<2;i++)if(before[i]!=wanted[i])WriteOne(k,i,wanted[i],Tints);
            k.Flush();Require(ReadValues(k,Tints).SequenceEqual(wanted));
            return true;
        }catch{
            UndoChanges(k,Tints,before,wanted);throw;
        }
    }
    static void UndoChanges(RegistryKey k,string[] keys,int[] original,int[] applied){
        for(int i=0;i<keys.Length;i++){
            if(applied[i]!=original[i]&&ReadValues(k,keys)[i]==applied[i])WriteOne(k,i,original[i],keys);
        }
        k.Flush();
    }
    static object WindowsSection(string op){
        if(!SupportsStart())return new{available=false,running=TaskbarRunning()};
        bool minimal=op=="minimal"||op=="minimal-rule";
        bool tint=op=="glass"||op=="accent";
        bool updateTint=minimal||tint||op=="revert";
        using(var k=Registry.CurrentUser.OpenSubKey(Start,op!="view"&&!tint))
        using(var theme=Registry.CurrentUser.OpenSubKey(Theme,updateTint)){
            if(k==null)return new{available=false,running=TaskbarRunning()};
            string rule=PolicyState();
            bool hide=op=="enforce"||op=="minimal-rule",release=op=="release"||(op=="revert"&&rule=="owned");
            if(hide)Require(rule=="free");
            if(release)Require(rule=="owned");
            if(op=="list"||op=="no-list")Require(rule=="free");
            var before=ReadSections(k);
            var prior=theme==null?null:ReadValues(theme,Tints);
            bool allowed=prior!=null&&AllowTint();
            if(tint)Require(allowed);
            if(prior!=null&&File.Exists(GlassFile))Baseline(GlassFile,2);
            var result=ConfigureSections(k,Sections,tint?"view":minimal?"minimal":hide?"no-list":op=="release"?"list":op);
            var applied=ReadSections(k);
            bool tinted=false;
            int[] colors=prior;
            try{
                if(updateTint&&prior!=null){
                    tinted=ConfigureGlass(theme,GlassFile,minimal?"minimal":op,allowed);
                    colors=ReadValues(theme,Tints);
                }
                if(hide||release){
                    SetListRule(hide);
                    rule=PolicyState();
                }
            }catch{
                if(tinted)UndoChanges(theme,Tints,prior,colors);
                if(!before.SequenceEqual(applied))UndoChanges(k,Fields,before,applied);
                throw;
            }
            if(tinted)PaintNotice();
            var values=Json.Deserialize<Dictionary<string,object>>(Json.Serialize(result));
            values["rule"]=rule;
            values["pendingLayout"]=PendingLayout();
            values["styleRunning"]=RunningHere("windhawk");
            values["glass"]=allowed?(object)(colors[0]!=1&&colors[1]!=0):null;
            if(rule=="owned"||rule=="hidden")values["all"]=false;
            if(rule=="owned"||(colors!=null&&File.Exists(GlassFile)&&!Baseline(GlassFile,2).SequenceEqual(colors)))values["different"]=true;
            if(hide||release||tinted)values["changed"]=true;
            return values;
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
            if(op.StartsWith("section-",StringComparison.Ordinal))result=WindowsSection(op.Substring(8));
            else switch(op){
                case "session":result=SignIn();break;
                case "status":case "hide":case "show":case "reset":result=MenuOption(op);break;
                case "check":case "preserve":case "swap":case "undo":result=Legacy(op);break;
                default:return 2;
            }
            Console.WriteLine(Json.Serialize(result));return 0;
        }catch{return 1;}
    }
}
