// Private Windows desktop companion. Started and supervised by the local
// GosterMovies host. EOF closes only its own surfaces, even on a host crash.
using System;
using System.IO;
using System.Text;
using System.Linq;
using System.Diagnostics;
using System.Drawing;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal sealed class HomeScreen : ApplicationContext {
    const string Site="https://desktop.goster.invalid/";
    readonly JavaScriptSerializer serializer=new JavaScriptSerializer{MaxJsonLength=25000000};
    readonly Control dispatch=new Control();
    readonly Timer timer=new Timer();
    readonly Stopwatch clock=Stopwatch.StartNew();
    Screen[] screens;
    WallpaperWindow[] windows;
    DesktopControl[] controls;
    CoreWebView2Controller[] controllers;
    HomeDock dock,taskbar;
    CoreWebView2Environment environment;
    HomePanel panel;
    HomeHero hero;
    HomeLibrary library;
    HomeActivation activation,windowsActivation;
    bool controlsOnly,awake,workPending;
    HomeTray tray;
    HomeTrain train;
    bool printing;
    long lastPrint=-5000;
    string section="wide",version="";
    int panelNumber;
    bool showBar,hideMissing;
    bool[] ready,covered;
    string[] modes;
    int[] hz;
    IDisposable lease;
    bool started,closing,enabled,revealed,forcePause,exitRequested;
    string quiet="",owner="",profile;
    Point last;
    int lastScreen=-1,held=-1;
    bool previousButton;
    long nextCheck=-1,checkLayout=-1,steady;
    int code=0;
    public class Command {
        public string cmd,json,mode,profile,activity,id,token,page,version;
        public HomeBackground.Part[] parts;
        public object plan;
        public int i;
        public bool dock,flag,bar,hideMissing,background,waiting,problem;
        public bool? all;
        public string[] folders,linked;
    }
    [STAThread] static int Main(string[] args){
        if(args.Length==1&&args[0]=="--work-mode"){
            using(var input=new StreamReader(Console.OpenStandardInput(),new UTF8Encoding(false)))
            using(var output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)))
                return HomeWork.Run(input,output);
        }
        ShellLayer.SetProcessDpiAwarenessContext(new IntPtr(-4));
        HomeTray.Identify();
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Console.SetIn(new StreamReader(Console.OpenStandardInput(),new UTF8Encoding(false)));
        Console.SetOut(new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)){AutoFlush=true});
        using(var app=new HomeScreen()){
            Application.ThreadException+=delegate{app.Fail("message");};
            try{Application.Run(app);return app.code;}
            finally{if(app.lease!=null)app.lease.Dispose();}
        }
    }
    HomeScreen(){
        dispatch.CreateControl();
        timer.Tick+=delegate{ Tick(); };
        Task.Run((Action)Listen);
    }
    void Listen(){
        try{
            var parser=new JavaScriptSerializer{MaxJsonLength=25000000};
            string line;
            while((line=Console.ReadLine())!=null){
                if(line.Length>25000000)break;
                var data=parser.Deserialize<Command>(line);
                dispatch.BeginInvoke((Action)(()=>Read(data)));
            }
        }catch{}
        try{dispatch.BeginInvoke((Action)(()=>Stop(0)));}catch{}
    }
    void Send(object obj){
        if(closing)return;
        try{Console.WriteLine(serializer.Serialize(obj));}
        catch{Stop(0);}
    }
    void Post(int i,object obj){
        if(closing||controllers==null||i<0||i>=controllers.Length||controllers[i]==null)return;
        controllers[i].CoreWebView2.PostWebMessageAsJson(serializer.Serialize(obj));
    }
    async void Read(Command c){
        if(closing||c==null)return;
        try{
            if(c.cmd=="stop"){Stop(0);return;}
            if(c.cmd=="windows"&&!started){
                // Standalone Windows settings never enter Start(), enumerate
                // media, install the dock, or attach any surface to Explorer.
                started=true;controlsOnly=true;
                await WindowsOnly();return;
            }
            if(c.cmd=="init"&&!started){
                // Only the supervised desktop may create native surfaces.
                // All reviews run in a headless browser with synthetic input.
                if(!DesktopLease.Live(c.mode)){Fail("unsupported-mode");return;}
                lease=DesktopLease.Acquire();
                if(lease==null){Fail("already-running");return;}
                started=true;
                if(c.version!=null&&System.Text.RegularExpressions.Regex.IsMatch(c.version,"^[a-f0-9]{8}$"))version=c.version;
                profile=c.profile;enabled=c.dock;showBar=c.bar;hideMissing=c.hideMissing;
                await Start();return;
            }
            if(!started||lease==null)return;
            if(c.cmd=="panel"&&c.i==panelNumber&&panel!=null){
                panel.Post(c.json);return;
            }
            if(controlsOnly)return;
            if(c.cmd=="work"&&revealed){
                awake=c.flag;workPending=c.waiting;
                if(tray!=null)tray.Work(awake,workPending,c.problem);
                for(int j=0;j<screens.Length;j++)if(IsSeat(j))
                    Post(j,new {type="work",enabled=awake,waiting=workPending,problem=c.problem});
                return;
            }
            if(c.cmd=="character"&&revealed){
                try{
                    if(hero==null)hero=new HomeHero(screens[0],environment,Send);
                    hero.Setup(c.flag,c.bar,modes[0],c.background);
                }catch{}
                return;
            }
            if(hero!=null){
                try{
                    if(c.cmd=="friend"){hero.Post(c.json);return;}
                    if(c.cmd=="conversation"){hero.Open(false);return;}
                    if(c.cmd=="speak"){Send(new{kind="voice",i=c.i,flag=hero.Speak(c.json)});return;}
                    if(c.cmd=="silence"){hero.StopAudio();return;}
                    if(c.cmd=="source"){hero.OpenSource(c.json);return;}
                    if(c.cmd=="heroFiles"){hero.OpenFolder();return;}
                }catch{return;}
            }
            if(c.cmd=="library"&&revealed){OpenLibrary(c.page,c.id);return;}
            if(c.cmd=="games"){ShellLayer.Games(c.folders,c.linked);return;}
            if(c.cmd=="activity"){owner=c.activity=="movie"?"movie":"";nextCheck=-1;return;}
            if(c.cmd=="pause"){if(c.flag!=forcePause)Pause();return;}
            if(c.cmd=="dock"){enabled=c.flag;if(dock!=null&&!enabled)dock.Hide();return;}
            if(c.cmd=="shortcuts"&&screens!=null&&hideMissing!=c.flag){
                BuildDock(c.flag);
                Send(new{kind="dock",dock=DockState()});return;
            }
            if(c.cmd=="bar"){showBar=c.flag;if(taskbar!=null&&!showBar)taskbar.Hide();return;}
            if(c.cmd=="menu"){Menu(c);return;}
            if(controllers==null||c.i<0||c.i>=controllers.Length||controllers[c.i]==null)return;
            if(c.cmd=="background"){SetBackground(c);return;}
            if(c.cmd=="send"&&c.json!=null)controllers[c.i].CoreWebView2.PostWebMessageAsJson(c.json);
        }catch(Exception e){
            var win=e as System.ComponentModel.Win32Exception;
            Fail("command-"+e.GetType().Name+"-"+(win!=null?win.NativeErrorCode.ToString():e.HResult.ToString("X8"))+"-"+(e.TargetSite==null?"unknown":e.TargetSite.Name));
        }
    }
    void Menu(Command c){
        var menu=new ContextMenuStrip{BackColor=Color.FromArgb(40,34,29),ForeColor=Color.FromArgb(255,245,224),
            ShowImageMargin=false,ShowCheckMargin=true,Padding=new Padding(7)};
        Action<string,string,bool> item=(label,name,value)=>{
            var b=new ToolStripMenuItem(label){Checked=value,Padding=new Padding(7)};
            b.Click+=delegate{Send(new{kind="settings",name=name,value=!value});};
            menu.Items.Add(b);
        };
        item("Left dock","dock",c.dock);item("App switcher","bar",c.bar);
        if(c.all.HasValue)item("All apps in Start","all",c.all.Value);
        menu.Closed+=delegate{menu.Dispose();};
        menu.Show(Cursor.Position);
    }
    void RequestExit(){
        if(closing||exitRequested||!revealed)return;
        if(library!=null&&!library.IsDisposed&&owner=="movie"&&
            MessageBox.Show("Close the library and exit Goster Home during playback?","Goster Home",
                MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes){
            if(panel!=null)panel.CancelExit();
            return;
        }
        // Let the supervisor close us. An orderly user exit is distinct
        // from a display change or failure that needs automatic recovery.
        exitRequested=true;
        Send(new{kind="exit"});
    }
    bool IsSeat(int i){
        var b=screens[i].Bounds;
        return i>0&&b.Height>b.Width&&b.Left<screens[0].Bounds.Left;
    }
    void Work(){
        if(closing||!revealed||workPending)return;
        workPending=true;
        Send(new{kind="work",flag=!awake});
    }
    void Pause(){
        forcePause=!forcePause;nextCheck=-1;
        if(tray!=null)tray.Paused(forcePause);
    }
    HomePanel Settings(){
        if(panel!=null&&!panel.IsDisposed)return panel;
        var left=Array.FindIndex(screens,s=>s.Bounds.Height>s.Bounds.Width&&s.Bounds.Left<screens[0].Bounds.Left);
        Func<int,object> mode=i=>new {hz=hz[i],width=screens[i].Bounds.Width,height=screens[i].Bounds.Height};
        Func<string> init=()=>serializer.Serialize(new{type="init",page=section,version=version,wide=mode(0),seat=left<0?null:mode(left)});
        var created=new HomePanel(screens[0],
            data=>Send(new{kind="panel",i=panelNumber,json=data}),init,RequestExit,slot=>OpenLibrary(slot,null));
        panelNumber++;
        created.VisibleChanged+=delegate{
            if(panel==created&&!closing)Send(new{kind="settingsWindow",button=created.HasButton});
        };
        created.Disposed+=delegate{
            if(panel!=created)return;
            panel=null;panelNumber++;
            if(!closing)Send(new{kind="settingsWindow",button=false});
        };
        return panel=created;
    }
    async void OpenLibrary(string page,string id){
        if(closing||exitRequested||environment==null||HomeLibrary.Route(page,id)==null)return;
        HomeLibrary opened=null;
        try{
            if(library==null||library.IsDisposed){
                var created=new HomeLibrary(screens[0]);
                created.Disposed+=delegate{if(library==created)library=null;};
                library=created;
            }
            opened=library;
            await opened.Open(environment,page,id);
        }catch{
            if(closing||opened!=library)return;
            if(opened!=null)opened.Dispose();
            OpenPanel("wide");
            if(panel!=null)panel.Post("{\"type\":\"libraryUnavailable\"}");
        }
    }
    void RestoreWindows(){
        if(closing||exitRequested)return;
        if(library!=null&&!library.IsDisposed&&owner=="movie"){
            library.FocusWindow();
            MessageBox.Show(library,"Stop playback before restoring the Windows desktop.","Goster Home");return;
        }
        try{
            string runtime=Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).Parent.FullName;
            string launcher=Path.Combine(runtime,"GosterHome.exe");
            if(Path.GetFileName(runtime)!=".runtime"||!File.Exists(launcher))throw new IOException();
            Process.Start(new ProcessStartInfo(launcher,"--restore"){UseShellExecute=false,WorkingDirectory=runtime});
        }catch{
            MessageBox.Show("Repair the Start shortcut to restore your previous desktop.","Goster Home");
        }
    }
    async Task WindowsOnly(){
        lease=DesktopLease.Acquire();
        if(lease==null){
            if(HomeActivation.Show(HomeActivation.Windows))Stop(0);else Fail("already-running");
            return;
        }
        // This is a regular Settings window with a dedicated, local-only
        // browser profile. The renderer and tray remain off.
        string desktop=Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
        string runtime=Directory.GetParent(desktop).FullName;
        if(Path.GetFileName(desktop)!="Desktop"||Path.GetFileName(runtime)!=".runtime"){Fail("invalid-layout");return;}
        string folder=Path.Combine(runtime,"windows-profile");
        if((Directory.CreateDirectory(folder).Attributes&FileAttributes.ReparsePoint)!=0){Fail("invalid-profile");return;}
        bool left=Screen.AllScreens.Any(s=>!s.Primary&&s.Bounds.Height>s.Bounds.Width&&s.Bounds.Left<Screen.PrimaryScreen.Bounds.Left);
        var opened=new HomePanel(Screen.PrimaryScreen,data=>Send(new{kind="panel",json=data}),
            ()=>serializer.Serialize(new{type="init",page="apps",standalone=true,seat=left?new object():null}),
            delegate{Stop(0);});
        panel=opened;
        opened.Disposed+=delegate{if(!closing){panel=null;Stop(0);}};
        Action select=delegate{if(!closing&&opened.HasButton)opened.SelectPanel();};
        activation=new HomeActivation(dispatch,select);
        windowsActivation=new HomeActivation(dispatch,select,HomeActivation.Windows);
        var local=await CoreWebView2Environment.CreateAsync(null,folder,null);
        if(closing||opened.IsDisposed)return;
        await opened.Start(local);
        if(!closing)Send(new{kind="ready"});
    }
    void RegisterControls(){
        if(closing)return;
        try{activation=new HomeActivation(dispatch,delegate{OpenPanel("wide");});}catch{}
        try{windowsActivation=new HomeActivation(dispatch,delegate{OpenPanel("apps");},HomeActivation.Windows);}catch{}
        try{
            tray=new HomeTray(OpenPanel,screens.Any(s=>s.Bounds.Height>s.Bounds.Width&&s.Bounds.Left<screens[0].Bounds.Left),
                Pause,RequestExit,version,slot=>OpenLibrary(slot,null),RestoreWindows,Work);
            tray.Register();
        }catch{if(tray!=null)tray.Dispose();tray=null;}
    }
    async void OpenPanel(string page){
        if(closing||exitRequested||environment==null)return;
        section=page=="apps"||page=="seat"?page:"wide";
        HomePanel created=null;
        try{
            created=Settings();
            await created.Start(environment);
        }catch{
            if(closing||exitRequested||panel!=created)return;
            if(created!=null)created.Dismiss();
            Send(new{kind="settings"});
        }
    }
    object DockState(){
        return dock==null?null:new{count=dock.Count,icons=dock.Icons,missing=dock.Unavailable,enabled=enabled};
    }
    void BuildDock(bool filter){
        int left=Array.FindIndex(screens,s=>s.Bounds.Height>s.Bounds.Width&&s.Bounds.Left<screens[0].Bounds.Left);
        if(left<0)return;
        var old=dock;
        try{dock=new HomeDock(screens[left],delegate{OpenPanel("apps");},false,filter);}
        catch{return;}
        if(old!=null)old.Dispose();
        hideMissing=filter;
    }
    async Task Start(){
        if(!ShellLayer.Find()){Fail("waiting-desktop");return;}
        if(ShellLayer.HasWallpaper()){Fail("already-running");return;}
        screens=Screen.AllScreens.OrderByDescending(s=>s.Primary).Take(4).ToArray();
        int n=screens.Length;
        if(n==0){Fail("waiting-monitor");return;}
        train=new HomeTrain(n);
        backgrounds=new HomeBackground[n];
        controls=new DesktopControl[n];
        windows=new WallpaperWindow[n];controllers=new CoreWebView2Controller[n];
        ready=new bool[n];modes=new string[n];covered=new bool[n];
        hz=screens.Select(ShellLayer.Hertz).ToArray();
        BuildDock(hideMissing);
        try{taskbar=new HomeDock(screens[0],delegate{OpenPanel("wide");},true);}catch{taskbar=null;}
        var env=environment=await CoreWebView2Environment.CreateAsync(null,profile,null);
        if(closing)return;
        for(int i=0;i<n;i++){
            if(closing)return;
            windows[i]=new WallpaperWindow(screens[i],i);
            int index=i;
            try{
                controls[i]=new DesktopControl(screens[i].Bounds,(phase,x,y,steps)=>{
                    if(lastScreen>=0){lastScreen=held=-1;previousButton=false;}
                    Post(index,new {type="mouse",phase=phase,x=x,y=y,steps=steps,control=true});
                });
            }catch{controls[i]=null;}
            var ctrl=await env.CreateCoreWebView2ControllerAsync(windows[i].Handle);
            if(closing){ctrl.Close();return;}
            controllers[i]=ctrl;
            Configure(i,ctrl);
        }
        timer.Interval=25;timer.Start();
    }
    HomeBackground[] backgrounds;
    void SetBackground(Command c){
        var bg=backgrounds[c.i];
        try{
            if(!bg.Select(c.mode,c.id,c.token,c.parts,c.page))throw new IOException();
            Post(c.i,new {type="background",mode=c.mode,id=c.id,token=c.token,url=bg.Prefix,plan=c.plan});
        }catch{Send(new{kind="decode",i=c.i,id=c.id,token=c.token,ok=false});}
    }
    void TrainState(){
        for(int i=0;i<screens.Length;i++)if(train.Riding(i))Post(i,train.Packet());
    }
    void Rail(int i,string command){
        long time=clock.ElapsedMilliseconds;
        train.Update(time,modes);
        if(!train.Action(i,command))return;
        train.Update(time,modes);TrainState();
    }
    async void Print(int i,string data){
        long now=clock.ElapsedMilliseconds;
        bool canPrint=i==0&&train.Riding(i)&&modes[i]==""&&
            !printing&&now-lastPrint>=1200&&data.Length<=5600017;
        bool saved=false;
        if(canPrint){
            printing=true;lastPrint=now;
            try{
                saved=await Task.Run(()=>{
                    string path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"scene","credits.json");
                    var source=File.ReadAllText(path,Encoding.UTF8);
                    var credits=new JavaScriptSerializer{MaxJsonLength=32768}.Deserialize<System.Collections.Generic.Dictionary<string,string>>(source);
                    return TrainPrint.SavePacket(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures),data,DateTime.Now,credits);
                });
            }catch{}
            finally{printing=false;}
        }
        Post(i,new{type="printed",ok=saved});
    }
    void Configure(int i,CoreWebView2Controller ctrl){
        var web=ctrl.CoreWebView2;
        web.Settings.AreDefaultContextMenusEnabled=false;
        web.Settings.AreDevToolsEnabled=false;
        web.Settings.AreBrowserAcceleratorKeysEnabled=false;
        web.Settings.AreDefaultScriptDialogsEnabled=false;
        web.Settings.IsStatusBarEnabled=false;
        web.Settings.IsZoomControlEnabled=false;
        web.Settings.IsWebMessageEnabled=true;
        web.Settings.AreHostObjectsAllowed=false;
        web.Settings.IsPasswordAutosaveEnabled=false;
        web.Settings.IsGeneralAutofillEnabled=false;
        web.Settings.IsSwipeNavigationEnabled=false;
        web.Settings.IsPinchZoomEnabled=false;
        web.Settings.IsBuiltInErrorPageEnabled=false;
        ctrl.AllowExternalDrop=false;
        ctrl.ShouldDetectMonitorScaleChanges=false;
        ctrl.RasterizationScale=1;
        ctrl.DefaultBackgroundColor=Color.FromArgb(255,43,29,21);
        ctrl.Bounds=new Rectangle(Point.Empty,screens[i].Bounds.Size);
        ctrl.IsVisible=true;
        web.IsMuted=true;
        backgrounds[i]=new HomeBackground(web);
        web.SetVirtualHostNameToFolderMapping("desktop.goster.invalid",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"scene"),CoreWebView2HostResourceAccessKind.DenyCors);
        string uri=Site+"index.html";
        web.NavigationStarting+=(sender,e)=>{ if(e.Uri!=uri||ready[i])e.Cancel=true; };
        web.NewWindowRequested+=(sender,e)=>{e.Handled=true;};
        web.PermissionRequested+=(sender,e)=>{e.State=CoreWebView2PermissionState.Deny;};
        web.DownloadStarting+=(sender,e)=>{e.Cancel=true;e.Handled=true;};
        web.ProcessFailed+=(sender,e)=>{if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited||
            e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)Fail("web-view");};
        web.NavigationCompleted+=(sender,e)=>{
            if(!e.IsSuccess){Fail("load-"+e.WebErrorStatus);return;}
            var primary=screens[0].Bounds;
            var here=screens[i].Bounds;
            var scale=ShellLayer.Scale(windows[0].Handle)/ShellLayer.Scale(windows[i].Handle);
            Post(i,new {type="screen",panel=true,hz=hz[i],number=i,left=here.Left<primary.Left,work=IsSeat(i),
                relativeHeight=scale*here.Height/primary.Height,offsetTop=(here.Top-primary.Top)/(double)primary.Height});
        };
        web.WebMessageReceived+=(sender,e)=>{
            if(e.Source!=uri||closing)return;
            string data;
            try{data=e.TryGetWebMessageAsString();}catch{return;}
            if(data==null)return;
            if(data.StartsWith("print:",StringComparison.Ordinal)){
                if(data.Length<=5600023)Print(i,data.Substring(6));
                else Post(i,new{type="printed",ok=false});
                return;
            }
            if(data.Length>2200)return;
            if(data=="work:on"||data=="work:off"){
                if(IsSeat(i)&&modes[i]!="hidden"&&(data=="work:on")!=awake)Work();
                return;
            }
            if(data=="hero:open"){
                if(i==0&&hero!=null)dispatch.BeginInvoke((Action)(()=>{if(!closing&&hero!=null)hero.Open(false);}));
                return;
            }
            if(data.StartsWith("rail:",StringComparison.Ordinal)&&data.Length<44){Rail(i,data.Substring(5));return;}
            if(data=="preferences:seat"||data=="preferences:wide"||data=="preferences:apps"){
                OpenPanel(data.Substring(12));return;
            }
            if(data.StartsWith("media:",StringComparison.Ordinal)){
                var bg=backgrounds[i];
                if(bg.Id!=null&&(data=="media:"+bg.Token+":1"||data=="media:"+bg.Token+":0"))
                    Send(new{kind="decode",i=i,id=bg.Id,token=bg.Token,ok=data.EndsWith(":1")});
                return;
            }
            if(data.StartsWith("area:",StringComparison.Ordinal)){
                if(controls[i]!=null&&data.Length<192)controls[i].Area(data.Substring(5));
                return;
            }
            if(data=="ready"){
                ready[i]=true;
                if(!revealed&&ready.All(v=>v)){
                    for(int j=0;j<windows.Length;j++)windows[j].Reveal();
                    revealed=true;steady=clock.ElapsedMilliseconds;
                    RegisterControls();Report();
                }
            }else if(data=="failed")Fail("render");
            else Send(new {kind="request",i=i,json=data});
        };
        web.Navigate(uri);
    }
    void Report(){
        Send(new {kind="attached",tray=tray!=null&&tray.Registered,button=panel!=null&&panel.HasButton,
            minimized=panel!=null&&panel.Minimized,screens=windows.Select((window,i)=>new{
            hz=hz[i],width=screens[i].Bounds.Width,height=screens[i].Bounds.Height,
            portrait=screens[i].Bounds.Height>screens[i].Bounds.Width,
            attached=window.Attached&&ShellLayer.IsWindowVisible(window.Handle)
        }).ToArray(),dock=DockState()});
    }
    void Tick(){
        if(closing||exitRequested||!revealed)return;
        long t=clock.ElapsedMilliseconds;
        if(t>=nextCheck){
            nextCheck=t+455;
            quiet=ShellLayer.Activity(screens,covered);
            if(quiet!="away"){
                if(owner!="")quiet=owner;
                if(forcePause)quiet="paused";
            }
            if(t>=checkLayout){
                checkLayout=t+4020;
                if(!ShellLayer.IsWindow(ShellLayer.Desktop)||windows.Any(w=>!w.Attached)
                    ||screens.Length!=Math.Min(4,Screen.AllScreens.Length)
                    ||!screens.All(s=>Screen.AllScreens.Any(n=>n.Bounds==s.Bounds&&n.DeviceName==s.DeviceName))
                    ||!screens.Select(ShellLayer.Hertz).SequenceEqual(hz)){
                    Fail("display-change");return;
                }
            }
            bool changed=false;
            for(int i=0;i<screens.Length;i++){
                string mode=quiet!=""?quiet:covered[i]?"hidden":"";
                if(mode==modes[i])continue;
                modes[i]=mode;changed=true;Post(i,new {type="quiet",value=mode});
            }
            if(hero!=null)hero.Activity(modes[0]);
            if(train.Update(t,modes)||changed)TrainState();
        }
        Point p=Point.Empty;bool valid=quiet!="away"&&ShellLayer.Cursor(out p);
        bool busy=quiet!=""&&quiet!="paused";
        bool launch=dock!=null&&enabled;
        bool overDock=launch&&dock.Tick(p,t,!valid||dock.Blocked(p,busy));
        bool switcher=taskbar!=null&&showBar;
        if(switcher&&taskbar.Tick(p,t,!valid||taskbar.Blocked(p,busy)))overDock=true;
        bool drag=false;
        for(int i=0;i<controls.Length;i++)if(controls[i]!=null){
            controls[i].Tick(t,valid&&!busy&&!overDock&&modes[i]!="hidden",p);
            drag|=controls[i].Pressed;
        }
        if(valid&&!overDock&&!busy&&!drag)Input(p);
        else if(lastScreen>=0)Leave();
        int target=quiet=="away"?250:(overDock||drag)?8:valid&&(launch&&dock.NearEdge(p)||switcher&&taskbar.NearEdge(p))?12:busy?(launch||switcher?42:160):lastScreen>=0?12:32;
        if(timer.Interval!=target)timer.Interval=target;
    }
    void Leave(){
        if(lastScreen>=0)Post(lastScreen,new{type="mouse",phase="leave"});
        lastScreen=held=-1;previousButton=false;
    }
    void Input(Point p){
        int i=Array.FindIndex(screens,s=>s.Bounds.Contains(p));
        if(i<0||modes[i]=="hidden"||!ShellLayer.OnDesktop(p)){if(lastScreen>=0)Leave();return;}
        bool down=ShellLayer.Down();
        if(i!=lastScreen){
            Leave();lastScreen=i;previousButton=down;last=new Point(int.MinValue,int.MinValue);
        }
        if(last==p&&previousButton==down)return;
        var b=screens[i].Bounds;
        string phase="move";
        if(down&&!previousButton){
            if(ShellLayer.EmptyPoint(p)){held=i;phase="down";}
        }else if(!down&&previousButton){
            phase=held==i&&ShellLayer.EmptyPoint(p)?"up":"cancel";
            held=-1;
        }
        previousButton=down;last=p;
        Post(i,new {type="mouse",phase=phase,x=p.X-b.Left,y=p.Y-b.Top});
    }
    void Fail(string message){Send(new{kind="error",code=message});Stop(1);}
    void Stop(int result){
        if(closing)return;
        closing=true;code=result;timer.Stop();
        if(controls!=null)foreach(var entry in controls)if(entry!=null)entry.Dispose();
        if(activation!=null)activation.Dispose();
        if(windowsActivation!=null)windowsActivation.Dispose();
        if(library!=null)library.Dispose();
        if(tray!=null)tray.Dispose();
        if(hero!=null)hero.Dispose();
        if(panel!=null)panel.Dispose();
        if(dock!=null)dock.Dispose();
        if(taskbar!=null)taskbar.Dispose();
        if(controllers!=null)foreach(var c in controllers)if(c!=null)try{c.Close();}catch{}
        if(windows!=null)foreach(var w in windows)if(w!=null)w.Dispose();
        ExitThread();
    }
}
