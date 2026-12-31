// Shell placement and read-only visibility tests. Never alter Explorer's
// styles, icons, input routing, display settings or desktop image.
using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Accessibility;

// The name is stable across builds, profiles and host restarts. Local is
// scoped to the Windows session. Keep a handle for the renderer lifetime,
// without thread ownership, so abnormal termination releases it as well.
internal static class DesktopLease {
    const string Name=@"Local\GosterHome.Desktop.v1";
    internal static bool Live(string mode){return mode=="desktop";}
    internal static IDisposable Acquire(){return Acquire(Name);}
    internal static IDisposable Acquire(string name){
        bool first;
        var lease=new System.Threading.Mutex(false,name,out first);
        if(first)return lease;
        lease.Dispose();
        return null;
    }
}

internal static class ShellLayer {
    [DllImport("user32.dll")] internal static extern bool SetProcessDpiAwarenessContext(IntPtr value);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr window);
    internal static double Scale(IntPtr window){
        try{uint dpi=GetDpiForWindow(window);return dpi>=96&&dpi<=768?dpi/96.0:1.0;}catch{return 1.0;}
    }
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindow(string type,string name);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr parent,IntPtr after,string type,string name);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h,uint code,IntPtr w,IntPtr l,uint flags,uint limit,out IntPtr result);
    [DllImport("user32.dll")] static extern bool EnumWindows(Enumerate c,IntPtr arg);
    delegate bool Enumerate(IntPtr h,IntPtr arg);
    [DllImport("user32.dll")] internal static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll")] internal static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] internal static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] internal static extern bool SetLayeredWindowAttributes(IntPtr h,uint key,byte alpha,uint flags);
    [DllImport("user32.dll")] internal static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int l,uint flags);
    [DllImport("user32.dll")] internal static extern bool ShowWindow(IntPtr h,int mode);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h,out Bounds r);
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h,ref Point pos);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Point p);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll",EntryPoint="GetClassLongPtrW")] static extern IntPtr GetClassLongPtr(IntPtr h,int index);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h,int request);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr w,int command);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h,uint flags);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    static readonly int ownProcess=System.Diagnostics.Process.GetCurrentProcess().Id;
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder buf, int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="EnumDisplaySettingsW")]
    static extern bool DisplayMode(string device,int mode,IntPtr info);
    [DllImport("wtsapi32.dll")] static extern bool WTSQuerySessionInformationW(IntPtr server,int session,int info,out IntPtr value,out int bytes);
    [DllImport("wtsapi32.dll")] static extern void WTSFreeMemory(IntPtr value);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point pt);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(int access,bool inherit,int pid);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr process,int flags,StringBuilder name,ref int length);
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromPoint(Point p,[MarshalAs(UnmanagedType.Interface)] out IAccessible item,[MarshalAs(UnmanagedType.Struct)] out object child);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attribute,out int value,int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h,int attribute,out Bounds value,int size);

    [StructLayout(LayoutKind.Sequential)]
    struct Bounds {
        public int x,y,right,bottom;
        public Rectangle rect { get { return Rectangle.FromLTRB(x,y,right,bottom); } }
    }
    static IntPtr desktop,icons,view,root;
    static string[] folders=new string[0],linked=new string[0];
    static IntPtr lastForeground;
    static bool wasGame;
    internal static IntPtr ControlParent {get{return GetParent(view);}}
    internal static IntPtr IconList {get{return icons;}}
    internal static IntPtr Desktop { get {return desktop;} }
    internal static Rectangle Window(IntPtr w){
        Bounds r;
        return GetWindowRect(w,out r)?r.rect:Rectangle.Empty;
    }
    static string Class(IntPtr h){
        var buffer=new StringBuilder(128);
        GetClassName(h,buffer,buffer.Capacity);return buffer.ToString();
    }
    internal static bool Find(){
        root=FindWindow("Progman",null);
        if(root==IntPtr.Zero)return false;
        desktop=FindWindowEx(root,IntPtr.Zero,"WorkerW",null);
        if(desktop==IntPtr.Zero){
            IntPtr ignored;
            // Request the separate desktop layer. The shell may not
            // provide one while Explorer is starting or being restarted.
            SendMessageTimeout(root,0x052c,new IntPtr(13),new IntPtr(1),2,1800,out ignored);
            desktop=FindWindowEx(root,IntPtr.Zero,"WorkerW",null);
        }
        view=FindWindowEx(root,IntPtr.Zero,"SHELLDLL_DefView",null);
        if(desktop==IntPtr.Zero||view==IntPtr.Zero){
            desktop=IntPtr.Zero;
            // Windows builds with two sibling WorkerW windows.
            EnumWindows(delegate(IntPtr h,IntPtr arg){
                IntPtr v=FindWindowEx(h,IntPtr.Zero,"SHELLDLL_DefView",null);
                if(v==IntPtr.Zero)return true;
                IntPtr layer=FindWindowEx(IntPtr.Zero,h,"WorkerW",null);
                if(layer==IntPtr.Zero)return true;
                desktop=layer;view=v;return false;
            },IntPtr.Zero);
        }
        if(desktop==IntPtr.Zero||view==IntPtr.Zero)return false;
        icons=FindWindowEx(view,IntPtr.Zero,"SysListView32",null);
        int a,b;
        GetWindowThreadProcessId(root,out a);GetWindowThreadProcessId(desktop,out b);
        return a!=0 && a==b && Window(desktop).Contains(SystemInformation.VirtualScreen);
    }
    // Older builds predate the lease. Defer while their surfaces drain,
    // without changing window order or terminating any process.
    internal static bool HasWallpaper(){
        return FindWindowEx(desktop,IntPtr.Zero,null,WallpaperWindow.Title(0))!=IntPtr.Zero;
    }
    internal static int Hertz(Screen screen){
        IntPtr d=Marshal.AllocHGlobal(220);
        try{
            Marshal.WriteInt16(d,68,220);Marshal.WriteInt16(d,70,0);
            if(DisplayMode(screen.DeviceName,-1,d)){
                int n=Marshal.ReadInt32(d,184);
                if(n>1)return Math.Min(120,n==119||n==59?n+1:n);
            }
            return 60;
        } finally {Marshal.FreeHGlobal(d);}
    }
    internal static Point Local(Point p){
        if(!ScreenToClient(desktop,ref p))throw new InvalidOperationException("Desktop unavailable");
        return p;
    }
    internal static bool Cursor(out Point p){return GetCursorPos(out p);}
    // Read the primary button only over Explorer's own desktop. No input
    // hooks, keyboard capture or mouse events from other programs.
    internal static bool Down(){return GetAsyncKeyState(SystemInformation.MouseButtonsSwapped?2:1)<0;}
    internal static bool OnDesktop(Point p){return OnDesktop(p,IntPtr.Zero);}
    internal static bool OnDesktop(Point p,IntPtr accessory){
        IntPtr w=WindowFromPoint(p);
        return w!=IntPtr.Zero&&(w==icons||w==view||w==desktop||w==root||w==accessory);
    }
    internal static bool EmptyPoint(Point p){
        IntPtr h=WindowFromPoint(p);
        if(h==IntPtr.Zero)return false;
        if(h==view||h==root||h==desktop)return true;
        if(h!=icons)return false;
        // The existing Explorer list remains the actual mouse target.
        // Query a role, never an item's text, path or selection state.
        IAccessible a=null;object child;
        try{
            if(AccessibleObjectFromPoint(p,out a,out child)!=0||a==null)return false;
            int role=Convert.ToInt32(a.get_accRole(child));
            return (role==0x21||role==0x0a||role==0x10)&&Convert.ToInt32(child)==0;
        } catch{return false;}
        finally {if(a!=null&&Marshal.IsComObject(a))Marshal.ReleaseComObject(a);}
    }
    internal static void Games(string[] roots,string[] paths){
        folders=(roots??new string[0]).Where(s=>s!=null&&s.Length>3).Select(s=>s.TrimEnd('\\')+"\\").ToArray();
        linked=paths??new string[0];lastForeground=IntPtr.Zero;wasGame=false;
    }
    static bool Game(IntPtr w){
        if(w==lastForeground)return wasGame;
        lastForeground=w;wasGame=false;
        int pid;GetWindowThreadProcessId(w,out pid);
        if(pid<=0)return false;
        IntPtr process=OpenProcess(0x1000,false,pid);
        if(process==IntPtr.Zero)return false;
        try{
            int n=32768;var b=new StringBuilder(n);
            if(!QueryFullProcessImageName(process,0,b,ref n))return false;
            string exe=b.ToString();
            wasGame=linked.Contains(exe,StringComparer.OrdinalIgnoreCase)||
                folders.Any(path=>exe.StartsWith(path,StringComparison.OrdinalIgnoreCase));
            return wasGame;
        } finally {CloseHandle(process);}
    }
    static bool Surface(IntPtr w,out Rectangle area){
        area=Rectangle.Empty;
        if(w==IntPtr.Zero||w==root||w==desktop||!IsWindowVisible(w)||IsIconic(w))return false;
        // Full-monitor notification and GPU overlays are layered,
        // non-activating tools, often transparent across their entire
        // client area. Their reported rectangle is not occlusion.
        if(Overlay(GetWindowLong(w,-20)))return false;
        int hidden;
        if(DwmGetWindowAttribute(w,14,out hidden,4)==0&&hidden!=0)return false;
        switch(Class(w)){
            case "Progman": case "WorkerW": case "Shell_TrayWnd":
            case "Shell_SecondaryTrayWnd": case "MultitaskingViewFrame":
            case "Windows.UI.Core.CoreWindow":return false;
        }
        Bounds r;
        area=DwmGetWindowAttribute(w,9,out r,16)==0?r.rect:Window(w);
        return area.Width>0&&area.Height>0;
    }
    // A manual edge gesture is the only thing that populates the switcher.
    // Take the icons from the windows. Window titles never leave their apps.
    internal static List<IntPtr> TaskWindows(){
        var output=new List<IntPtr>();
        EnumWindows(delegate(IntPtr h,IntPtr arg){
            int style=GetWindowLong(h,-20);
            if(!IsWindowVisible(h)||(style&0x08000080)!=0||
               (GetWindow(h,4)!=IntPtr.Zero&&(style&0x40000)==0))return true;
            int cloaked;
            if(DwmGetWindowAttribute(h,14,out cloaked,4)==0&&cloaked!=0)return true;
            switch(Class(h)){
                case "WorkerW":case "Progman":case "Shell_TrayWnd":case "Shell_SecondaryTrayWnd":
                case "Windows.UI.Core.CoreWindow":case "MultitaskingViewFrame":return true;
            }
            int pid;GetWindowThreadProcessId(h,out pid);
            if(pid>0&&pid!=ownProcess)output.Add(h);
            return output.Count<16;
        },IntPtr.Zero);
        return output;
    }
    // Explorer reports the full tray height even with auto-hide enabled.
    // Keep the switcher above its expanded rectangle on the primary display.
    internal static int TrayHeight(Rectangle display,Rectangle work,Rectangle tray){
        int reserved=Math.Max(0,display.Bottom-work.Bottom);
        if(tray.Width>=display.Width/2&&tray.Left<display.Right&&tray.Right>display.Left&&
            tray.Height>=22&&tray.Height<display.Height/4&&tray.Bottom>=display.Bottom-2)
            reserved=Math.Max(reserved,tray.Height);
        if(reserved==0)reserved=Math.Max(48,display.Height/30);
        return Math.Min(reserved,display.Height/4);
    }
    internal static int TrayHeight(Screen screen){
        return TrayHeight(screen.Bounds,screen.WorkingArea,Window(FindWindow("Shell_TrayWnd",null)));
    }
    internal static bool Foreground(IntPtr window){return GetForegroundWindow()==window;}
    internal static string AppName(int pid){
        IntPtr process=OpenProcess(0x1000,false,pid);
        if(process==IntPtr.Zero)return "App";
        try{
            int n=2048;var buffer=new StringBuilder(n);
            if(!QueryFullProcessImageName(process,0,buffer,ref n))return "App";
            var title=Path.GetFileNameWithoutExtension(buffer.ToString());
            if(string.IsNullOrWhiteSpace(title))return "App";
            if(title.Length>31)title=title.Substring(0,30)+"…";
            return char.ToUpperInvariant(title[0])+title.Substring(1);
        }catch{return "App";}finally{CloseHandle(process);}
    }
    internal static int Owner(IntPtr h){int pid;GetWindowThreadProcessId(h,out pid);return pid;}
    internal static Bitmap WindowIcon(IntPtr h){
        try{
            IntPtr ico;
            if(SendMessageTimeout(h,0x7f,new IntPtr(1),IntPtr.Zero,2,20,out ico)==IntPtr.Zero||ico==IntPtr.Zero)
                ico=GetClassLongPtr(h,-14);
            if(ico==IntPtr.Zero)ico=GetClassLongPtr(h,-34);
            if(ico==IntPtr.Zero)return null;
            using(var icon=(Icon)Icon.FromHandle(ico).Clone())return icon.ToBitmap();
        }catch{return null;}
    }
    internal static void Switch(IntPtr h,int pid){
        if(!IsWindow(h)||pid<=0||pid!=Owner(h)||!IsWindowVisible(h))return;
        if(IsIconic(h))ShowWindowAsync(h,9);
        SetForegroundWindow(h);
    }
    // Auto-hide and frameless desktop apps can cover the entire display
    // with no caption. Windows still reports them as maximized. Games
    // are recognized separately, including borderless windowed games.
    internal static bool Fullscreen(Rectangle area,Rectangle bounds,bool zoomed){
        return !zoomed&&area.Contains(bounds);
    }
    // Use visible DWM bounds without the invisible resize border. Stop at
    // Explorer's icon host, so a window behind Show Desktop cannot block us.
    // This check includes unfocused windows and thin, partial overlaps.
    internal static bool DockClear(Rectangle band,IntPtr dock){
        var plane=GetAncestor(view,2); // GA_ROOT
        if(plane==IntPtr.Zero||band.Width<=0||band.Height<=0)return false;
        bool clear=false;
        EnumWindows(delegate(IntPtr w,IntPtr arg){
            if(w==plane){clear=true;return false;}
            if(w==dock)return true;
            Rectangle area;
            return !Surface(w,out area)||!band.IntersectsWith(area);
        },IntPtr.Zero);
        return clear;
    }
    internal static bool Occupied(Rectangle display){
        var front=GetForegroundWindow();Rectangle rect;
        if(!Surface(front,out rect))return false;
        rect.Inflate(2,2);
        return rect.Contains(display)&&(Game(front)||!IsZoomed(front));
    }
    internal static bool Overlay(int ex){
        const int noActivate=0x08000000,layered=0x00080000,tool=0x80,transparent=0x20;
        return (ex&(noActivate|layered))==(noActivate|layered)&&(ex&(tool|transparent))!=0;
    }
    internal static bool Away(){
        // WTSSessionInfoEx for the calling session only. The 64-bit
        // level-1 union starts at offset 8. Read the two flags, never
        // marshal, store or send the account fields following them.
        IntPtr info;int bytes;
        if(!WTSQuerySessionInformationW(IntPtr.Zero,-1,25,out info,out bytes))return false;
        try{
            if(bytes<20||info==IntPtr.Zero||Marshal.ReadInt32(info)!=1)return false;
            return Marshal.ReadInt32(info,12)==4||Marshal.ReadInt32(info,16)==0;
        }finally{WTSFreeMemory(info);}
    }
    internal static string Activity(Screen[] screens,bool[] covered){
        Array.Clear(covered,0,covered.Length);
        if(Away())return "away";
        var front=GetForegroundWindow();Rectangle rect;
        if(Surface(front,out rect)){
            if(Game(front))return "game";
            rect.Inflate(2,2);
            bool zoomed=IsZoomed(front);
            if(screens.Any(s=>Fullscreen(rect,s.Bounds,zoomed)))return "fullscreen";
        }
        // A maximized editor on one screen should leave the other alive.
        EnumWindows(delegate(IntPtr w,IntPtr arg){
            Rectangle span;
            if(!Surface(w,out span))return true;
            span.Inflate(2,2);
            for(int i=0;i<screens.Length;i++)if(span.Contains(screens[i].WorkingArea))covered[i]=true;
            return !covered.All(x=>x);
        },IntPtr.Zero);
        for(int i=0;i<screens.Length;i++){
            if(!covered[i])continue;
            // Auto-hide, final animation frames and borderless helpers can
            // all look maximized. Defer to Explorer at real hit targets.
            var box=screens[i].Bounds;
            if(OnDesktop(new Point(box.Left+box.Width/2,box.Top+box.Height/2))||
               OnDesktop(new Point(box.Left+box.Width/4,box.Top+box.Height*3/4))||
               OnDesktop(new Point(box.Left+box.Width*3/4,box.Top+box.Height/3)))covered[i]=false;
        }
        return "";
    }
}

internal sealed class WallpaperWindow : NativeWindow, IDisposable {
    public readonly Screen Screen;
    internal static string Title(int index){return "Goster desktop surface "+index;}
    public WallpaperWindow(Screen screen,int index){
        Screen=screen;
        var box=screen.Bounds;
        var p=ShellLayer.Local(box.Location);
        var config=new CreateParams {
            Caption=Title(index),Parent=ShellLayer.Desktop,
            Style=0x46000000, // CHILD, CLIPCHILDREN, CLIPSIBLINGS
            ExStyle=0x08280080, // NOACTIVATE, NOREDIRECTIONBITMAP, LAYERED, TOOLWINDOW
            X=p.X,Y=p.Y,Width=box.Width,Height=box.Height
        };
        CreateHandle(config);
        if(!ShellLayer.SetLayeredWindowAttributes(Handle,0,255,2))throw new InvalidOperationException("Layer unavailable");
    }
    public void Reveal(){
        ShellLayer.SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x0053);
    }
    public bool Attached { get {return ShellLayer.IsWindow(Handle)&&
        ShellLayer.GetParent(Handle)==ShellLayer.Desktop&&ShellLayer.Window(Handle)==Screen.Bounds;} }
    public void Dispose(){if(Handle!=IntPtr.Zero)DestroyHandle();}
}


// A real child of the desktop, above the icon view only on the *empty*
// parts occupied by a physical control. Mouse messages end here. Explorer
// remains the target everywhere outside the shape, including on its icons.
// No hooks, global scroll settings, selection flags or simulated clicks.
internal sealed class DesktopControl : NativeWindow, IDisposable {
    [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h,ref Point p);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr h,ref Point p);
    [DllImport("user32.dll")] static extern int SetWindowRgn(IntPtr h,IntPtr region,bool repaint);
    [DllImport("user32.dll")] static extern IntPtr SetCapture(IntPtr h);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern IntPtr GetCapture();
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
    [DllImport("oleacc.dll")] static extern int AccessibleObjectFromWindow(IntPtr h,uint id,ref Guid iid,
        [MarshalAs(UnmanagedType.Interface)] out IAccessible obj);
    [DllImport("oleacc.dll")] static extern int AccessibleChildren(
        [MarshalAs(UnmanagedType.Interface)] IAccessible obj,int first,int count,
        [Out,MarshalAs(UnmanagedType.LPArray,SizeParamIndex=2)] object[] kids,out int obtained);
    readonly Rectangle screen;
    readonly Action<string,int,int,int> relay;
    Rectangle region,painted;
    Rectangle[] points=new Rectangle[0];
    bool press,enabled,visible;
    int wheel;
    long expire;
    internal bool Pressed {get{return press;}}
    internal DesktopControl(Rectangle screen,Action<string,int,int,int> send){
        this.screen=screen;relay=send;
        CreateHandle(new CreateParams{
            Parent=ShellLayer.ControlParent,Caption="Goster player input",
            Style=0x44000000,ExStyle=0x08080080,Width=1,Height=1
        });
        if(!ShellLayer.SetLayeredWindowAttributes(Handle,0,1,2)){
            DestroyHandle();throw new InvalidOperationException("Control surface unavailable");
        }
    }
    internal static Rectangle[] Regions(Rectangle screen,string value){
        if(String.IsNullOrEmpty(value)||value.Length>184)return new Rectangle[0];
        var areas=value.Split(';');
        if(areas.Length>5)return new Rectangle[0];
        var result=new Rectangle[areas.Length];
        for(int i=0;i<areas.Length;i++){
            var p=areas[i].Split(',');
            int x,y,w,h;
            if(p.Length!=4||!int.TryParse(p[0],out x)||!int.TryParse(p[1],out y)||
                !int.TryParse(p[2],out w)||!int.TryParse(p[3],out h)||x<0||y<0||w<1||h<1||
                w>screen.Width||h>screen.Height||x>screen.Width-w||y>screen.Height-h)return new Rectangle[0];
            result[i]=new Rectangle(screen.Left+x,screen.Top+y,w,h);
        }
        return result;
    }
    internal void Area(string value){
        points=Regions(screen,value);
        region=points.Length==0?Rectangle.Empty:points[0];
        for(int i=1;i<points.Length;i++)region=Rectangle.Union(region,points[i]);
        expire=0;
    }
    // MSAA locations use physical display coordinates. Do not query names,
    // paths, selection or any other information about desktop items.
    static bool ExcludeIcons(Region area,Rectangle bounds){
        var h=ShellLayer.IconList;
        if(h==IntPtr.Zero||!ShellLayer.IsWindowVisible(h))return true;
        IAccessible list=null;
        var iid=typeof(IAccessible).GUID;
        try{
            if(AccessibleObjectFromWindow(h,0xfffffffc,ref iid,out list)!=0||list==null)return false;
            int n=list.accChildCount;
            if(n>800)return false;
            if(n==0)return true;
            var kids=new object[n];int obtained;
            if(AccessibleChildren(list,0,n,kids,out obtained)<0)return false;
            try{
                for(int i=0;i<obtained;i++){
                    int x,y,w,l;
                    var entry=kids[i] as IAccessible;
                    var parent=entry??list;
                    object id=entry==null?kids[i]:0;
                    int role=Convert.ToInt32(parent.get_accRole(id));
                    if(role!=0x22&&role!=0x23&&role!=0x24)continue;
                    parent.accLocation(out x,out y,out w,out l,id);
                    var b=new Rectangle(x,y,w,l);
                    if(!b.IntersectsWith(bounds))continue;
                    b.Offset(-bounds.X,-bounds.Y);
                    b.Inflate(2,2);area.Exclude(b);
                }
            }finally{
                foreach(var kid in kids)if(kid!=null&&Marshal.IsComObject(kid))Marshal.ReleaseComObject(kid);
            }
            return true;
        }catch{return false;}
        finally{if(list!=null&&Marshal.IsComObject(list))Marshal.ReleaseComObject(list);}
    }
    bool Shape(){
        Point p=region.Location;
        if(!ScreenToClient(ShellLayer.ControlParent,ref p))return false;
        using(var area=new Region(new Rectangle(Point.Empty,region.Size))){
            if(points.Length>1){
                area.MakeEmpty();
                foreach(var part in points)area.Union(new Rectangle(part.X-region.X,part.Y-region.Y,part.Width,part.Height));
            }
            if(!ExcludeIcons(area,region))return false;
            using(var g=Graphics.FromHwnd(Handle)){
                IntPtr mask=area.GetHrgn(g);
                if(SetWindowRgn(Handle,mask,false)==0){DeleteObject(mask);return false;}
            }
        }
        return ShellLayer.SetWindowPos(Handle,IntPtr.Zero,p.X,p.Y,region.Width,region.Height,0x0050);
    }
    internal void Tick(long t,bool active,Point cursor){
        enabled=active;
        if(!active||region.IsEmpty||!ShellLayer.IsWindow(Handle)){
            Cancel();Hide();return;
        }
        if(press){
            if(!ShellLayer.Down())Finish(cursor);
            return;
        }
        // Leave the desktop entirely alone when there is no interaction.
        if(!region.Contains(cursor)||!points.Any(r=>r.Contains(cursor))){Hide();return;}
        if(!visible&&(!ShellLayer.EmptyPoint(cursor)||ShellLayer.Down()))return;
        if(!visible||painted!=region||t>=expire){
            expire=t+2200;
            if(!Shape()){Hide();return;}
            painted=region;visible=true;
        }
    }
    void Hide(){
        if(!visible)return;
        ShellLayer.ShowWindow(Handle,0);visible=false;wheel=0;
        relay("leave",0,0,0);
    }
    void Send(string phase,Point p,int delta=0){relay(phase,p.X-screen.X,p.Y-screen.Y,delta);}
    void Cancel(){
        if(!press)return;
        press=false;if(GetCapture()==Handle)ReleaseCapture();
        relay("cancel",0,0,0);
    }
    void Finish(Point p){
        if(!press)return;
        press=false;
        if(GetCapture()==Handle)ReleaseCapture();
        Send("up",p);
    }
    protected override void WndProc(ref Message m){
        const int WM_MOUSEACTIVATE=0x21,WM_MOUSEMOVE=0x200,WM_LBUTTONDOWN=0x201,
            WM_LBUTTONUP=0x202,WM_MOUSEWHEEL=0x20a,WM_CAPTURECHANGED=0x215;
        if(m.Msg==WM_MOUSEACTIVATE){m.Result=new IntPtr(3);return;}
        if(m.Msg==WM_CAPTURECHANGED||m.Msg==0x1f){Cancel();return;}
        if(enabled&&visible&&(m.Msg==WM_MOUSEMOVE||m.Msg==WM_LBUTTONDOWN||
                              m.Msg==WM_LBUTTONUP||m.Msg==WM_MOUSEWHEEL)){
            int raw=unchecked((int)m.LParam.ToInt64());
            Point p=new Point((short)raw,(short)(raw>>16));
            if(m.Msg==WM_MOUSEWHEEL){
                wheel+=(short)(m.WParam.ToInt64()>>16);
                int clicks=wheel/120;
                if(clicks!=0){wheel-=clicks*120;Send("wheel",p,-clicks);}
            }else if(ClientToScreen(Handle,ref p)){
                if(m.Msg==WM_LBUTTONDOWN){press=true;SetCapture(Handle);Send("down",p);}
                else if(m.Msg==WM_LBUTTONUP)Finish(p);
                else Send("move",p);
            }
            return;
        }
        base.WndProc(ref m);
    }
    public void Dispose(){
        Cancel();if(Handle!=IntPtr.Zero)DestroyHandle();
    }
}


// WebView requests arbitrary byte ranges while acquiring a keyframe or
// looping. Never read a movie into memory, expose a directory, or start
// another HTTP listener. Only the supervisor may choose the file.
internal sealed class LoopFile : Stream {
    readonly FileStream source;
    readonly long offset,length;
    public LoopFile(string path,long start,long end){
        if(!Path.IsPathRooted(path)||
           (File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException();
        source=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete,131072,FileOptions.SequentialScan);
        if(start<0||end<start||end>=source.Length){source.Dispose();throw new IOException();}
        offset=start;length=end+1-start;source.Position=start;
    }
    public static bool Range(string header,long size,out long start,out long end){
        start=0;end=size-1;
        if(size<=0)return false;
        if(String.IsNullOrEmpty(header))return true;
        if(!header.StartsWith("bytes=",StringComparison.OrdinalIgnoreCase))return false;
        var a=header.Substring(6).Split('-');
        if(a.Length!=2||a.Any(s=>s.Any(x=>x<'0'||x>'9')))return false;
        if(a[0]==""){
            long tail;
            if(!Int64.TryParse(a[1],out tail)||tail<=0)return false;
            start=Math.Max(0,size-tail);
        }else{
            if(!Int64.TryParse(a[0],out start)||start<0||start>=size)return false;
            if(a[1]!=""&&!Int64.TryParse(a[1],out end))return false;
            end=Math.Min(end,size-1);
        }
        return end>=start;
    }
    public override bool CanRead {get{return true;}}
    public override bool CanSeek {get{return true;}}
    public override bool CanWrite {get{return false;}}
    public override long Length {get{return length;}}
    public override long Position {get{return source.Position-offset;}set{Seek(value,SeekOrigin.Begin);}}
    public override void Flush(){}
    public override int Read(byte[] buffer,int start,int count){
        return source.Read(buffer,start,(int)Math.Min(count,length-Position));
    }
    public override long Seek(long value,SeekOrigin origin){
        long at=origin==SeekOrigin.Current?Position+value:origin==SeekOrigin.End?length+value:value;
        if(at<0||at>length)throw new IOException();
        source.Position=at+offset;
        return at;
    }
    public override void SetLength(long n){throw new NotSupportedException();}
    public override void Write(byte[] b,int start,int count){throw new NotSupportedException();}
    protected override void Dispose(bool disposing){
        if(disposing)source.Dispose();
        base.Dispose(disposing);
    }
}
