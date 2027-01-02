// A non-activating top edge accessory for the portrait display. Windows
// draws the surface only while revealed. Targets never enter the web view.
// Ignore arguments, scripts, URLs, network paths, shell verbs and docklets.
using System;
using System.Text;
using System.IO;
using System.Drawing;
using System.Drawing.Imaging;
using System.Drawing.Drawing2D;
using System.Linq;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using System.Collections.Generic;
using Microsoft.Win32;

// Cache only between hover frames. Both the reveal and the two ends of
// a click force a fresh window test, including during drag and resize.
internal sealed class DockClearance {
    readonly Func<bool> clear;
    bool allowed;
    long next=-1;
    internal DockClearance(Func<bool> probe){clear=probe;}
    internal bool Check(long time,bool desktopPoint,bool force){
        if(!desktopPoint){next=-1;return false;}
        if(force||time>=next){
            allowed=clear();
            next=time+(allowed?48:96);
        }
        return allowed;
    }
}

internal sealed class HomeDock : NativeWindow,IDisposable {
    [StructLayout(LayoutKind.Sequential,Pack=1)] struct Blend {public byte op,flags,opacity,format;}
    [StructLayout(LayoutKind.Sequential,Pack=1)] struct Bin {public int size;public long bytes,count;}
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)] static extern int SHQueryRecycleBin(string root,ref Bin info);
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)] static extern int SHEmptyRecycleBin(IntPtr parent,string root,uint flags);
    [DllImport("user32.dll")] static extern bool UpdateLayeredWindow(IntPtr window, IntPtr dc,ref Point pos,ref Size size,IntPtr source,ref Point from,uint key,ref Blend blend,uint flags);
    [DllImport("gdi32.dll")] static extern IntPtr SelectObject(IntPtr dc,IntPtr obj);
    [DllImport("gdi32.dll")] static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr obj);
    [DllImport("gdi32.dll")] static extern bool DeleteDC(IntPtr dc);
    [DllImport("user32.dll")] static extern IntPtr SetCapture(IntPtr w);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();

    const string Computer="::{20D04FE0-3AEA-1069-A2D8-08002B30309D}";
    const string Panel=@"::{26EE0668-A00A-44D7-9371-BEB064C98683}\0";
    readonly List<Item> items=new List<Item>();
    readonly Action settings;
    readonly Screen monitor;
    readonly int width,height,left;
    int top;
    long checkTray=-1;
    readonly DockClearance clearance;
    readonly bool tasks;
    float unit;
    readonly int delay,linger;
    readonly string path;
    Bitmap buffer;
    bool visible,open,full,blocked,rightPress,confirming;
    ContextMenuStrip binMenu;
    long armed=-1,outside=-1,last,blockedUntil;
    double amount;
    int hover=-1,pressed=-1;
    float origin;
    class Item {
        internal bool divider,missing;
        internal string target,working,label;
        internal bool current;
        internal IntPtr window;
        internal int pid;
        internal Bitmap normal,alternate;
        internal float baseX,zoom;
        internal RectangleF bounds;
    }
    internal int Count {get{return items.Count(i=>!i.divider);}}
    internal int Icons {get{return items.Count(i=>i.normal!=null);}}
    internal int Unavailable {get{return items.Count(i=>i.missing);}}
    internal bool Visible {get{return visible;}}
    internal static bool LocalTarget(string target){
        if(String.IsNullOrWhiteSpace(target)||target.Length>500||target.Length<3||
            !Char.IsLetter(target[0])||target[1]!=':'||target[2]!='\\'||target.IndexOf(':',2)>=0)return false;
        try{
            if(new DriveInfo(target.Substring(0,1)).DriveType!=DriveType.Fixed)return false;
            return Directory.Exists(target)||(target.EndsWith(".exe",StringComparison.OrdinalIgnoreCase)&&File.Exists(target));
        }catch{return false;}
    }
    static bool Special(string s){return s==Computer||s==Panel||s=="[RecycleBin]"||s=="[Settings]";}
    static string Read(RegistryKey k,string n){return Convert.ToString(k.GetValue(n,""));}
    static int Number(RegistryKey k,string n,int normal,int max){
        int v;return Int32.TryParse(Read(k,n),out v)&&v>=0&&v<=max?v:normal;
    }
    // Keep the user's actual icon silhouettes. For their monochrome set
    // remove the shared high-contrast rim and grey disk, then tint the ink.
    // Other sets retain their artwork, including transparency and color.
    Bitmap Glyph(string filename){
        if(!filename.EndsWith(".png",StringComparison.OrdinalIgnoreCase))return null;
        try{
            string f=Path.GetFullPath(Path.Combine(path,filename));
            if(!f.StartsWith(path+"\\",StringComparison.OrdinalIgnoreCase)||!File.Exists(f)||new FileInfo(f).Length>4000000)return null;
            using(var src=new Bitmap(f)){
                if(src.Width<16||src.Height<16||src.Width>2048||src.Height>2048)return null;
                var mask=new Bitmap(192,192,PixelFormat.Format32bppArgb);
                using(var g=Graphics.FromImage(mask)){
                    g.InterpolationMode=InterpolationMode.HighQualityBicubic;
                    g.DrawImage(src,0,0,192,192);
                }
                Color edge=mask.GetPixel(96,4),bg=mask.GetPixel(96,15);
                if(edge.A>230&&edge.R>240&&bg.A<150&&bg.R<12){
                    var bits=mask.LockBits(new Rectangle(0,0,192,192),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
                    byte[] b=new byte[192*192*4];Marshal.Copy(bits.Scan0,b,0,b.Length);
                    for(int y=0,k=0;y<192;y++)for(int x=0;x<192;x++,k+=4){
                        double a=(x-95.5)*(x-95.5)+(y-95.5)*(y-95.5);
                        b[k+3]=(byte)(a>81*81?0:b[k+2]*b[k+3]/255);
                        b[k]=215;b[k+1]=237;b[k+2]=255;
                    }
                    Marshal.Copy(b,0,bits.Scan0,b.Length);mask.UnlockBits(bits);
                }
                return mask;
            }
        }catch{return null;}
    }
    internal HomeDock(Screen leftDisplay,Action configure,bool switcher=false,bool hideMissing=false){
        monitor=leftDisplay;settings=configure;
        clearance=new DockClearance(()=>ShellLayer.DockClear(Band,Handle));
        tasks=switcher;
        if(tasks){
            unit=Math.Min(monitor.Bounds.Width/19f,Math.Max(48,Math.Min(100,monitor.Bounds.Height/23)));
            width=Math.Min(monitor.Bounds.Width,(int)(unit*19));height=(int)(unit*2.34);
            left=monitor.Bounds.Left+(monitor.Bounds.Width-width)/2;
            top=TaskTop();
            delay=165;linger=170;
            Create();return;
        }
        path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"RocketDock");
        int normal=70;
        using(var reg=Registry.CurrentUser.OpenSubKey(@"Software\RocketDock"))
        using(var key=Registry.CurrentUser.OpenSubKey(@"Software\RocketDock\Icons")){
            if(key==null||reg==null)return;
            normal=Math.Max(42,Number(reg,"IconMin",70,144));
            delay=Math.Min(115,Number(reg,"PopupDelay",115,1000));linger=Number(reg,"AutoHideDelay",250,1000);
            int count=Number(key,"count",0,50);
            for(int i=0;i<count;i++){
                var r=i+"-";
                if(Read(key,r+"IsSeparator")=="1"){
                    if(items.Count>0&&!items.Last().divider)items.Add(new Item{divider=true});
                    continue;
                }
                var cmd=Environment.ExpandEnvironmentVariables(Read(key,r+"Command")).Trim('"');
                bool restricted=Read(key,r+"DockletFile").Length>0||Read(key,r+"Arguments").Length>0;
                bool unavailable=restricted||(!Special(cmd)&&!LocalTarget(cmd));
                if(unavailable&&hideMissing)continue;
                var item=new Item{target=cmd,working=Read(key,r+"WorkingDirectory"),
                    normal=Glyph(Read(key,r+"FileName")),alternate=Glyph(Read(key,r+"FileName2")),
                    missing=unavailable};
                if(item.normal==null){if(item.alternate!=null)item.alternate.Dispose();continue;}
                items.Add(item);
            }
        }
        if(items.Count>0&&items.Last().divider)items.RemoveAt(items.Count-1);
        if(Count==0)return;
        float slots=items.Sum(i=>i.divider?.37f:1f);
        unit=Math.Min(normal,monitor.Bounds.Width/(slots+2.2f));
        width=monitor.Bounds.Width;height=(int)Math.Ceiling(unit*2.35)+22;
        left=monitor.Bounds.Left;top=monitor.Bounds.Top;
        origin=(width-slots*unit)*.5f;
        float x=origin;
        foreach(var item in items){
            float w=(item.divider?.37f:1)*unit;
            item.baseX=x+w*.5f;x+=w;
        }
        Create();
    }
    void Create(){
        buffer=new Bitmap(width,height,PixelFormat.Format32bppPArgb);
        CreateHandle(new CreateParams{Caption="Goster shortcuts",Style=unchecked((int)0x80000000),
            ExStyle=0x08080088,X=left,Y=top,Width=width,Height=height});
    }
    int TaskTop(){
        return monitor.Bounds.Bottom-height-ShellLayer.TrayHeight(monitor)-Math.Max(8,(int)unit/9);
    }
    // The bottom edge still belongs to Windows. The active band ends
    // above the top of the expanded Windows taskbar, even on auto-hide.
    internal static bool TaskBand(int x,int y,int width,int height,float size){
        return x>=width*.135&&x<width*.865&&y>=height-Math.Max(24,size*.47)&&y<height;
    }
    internal Rectangle Trigger {get{
        int depth=(int)Math.Floor(Math.Max(24,unit*.47));
        return new Rectangle(left+width/6,top+height-depth,width*2/3,depth);
    }}
    static Bitmap SettingsIcon(){
        var b=new Bitmap(128,128,PixelFormat.Format32bppPArgb);
        using(var g=Graphics.FromImage(b))
        using(var line=new Pen(Color.FromArgb(255,255,222,190),8.5f))
        using(var fill=new SolidBrush(Color.FromArgb(255,244,191,143))){
            g.SmoothingMode=SmoothingMode.AntiAlias;
            line.StartCap=line.EndCap=LineCap.Round;
            for(int i=0;i<3;i++){
                int y=30+34*i,x=i==0?48:i==1?86:61;
                g.DrawLine(line,18,y,x-15,y);g.DrawLine(line,x+15,y,110,y);
                g.FillEllipse(fill,x-11,y-11,22,22);
            }
        }
        return b;
    }
    void TaskList(){
        foreach(var item in items)if(item.normal!=null)item.normal.Dispose();
        items.Clear();
        foreach(var h in ShellLayer.TaskWindows()){
            int pid=ShellLayer.Owner(h);
            if(pid<=0)continue;
            var icon=ShellLayer.WindowIcon(h)??SystemIcons.Application.ToBitmap();
            items.Add(new Item{normal=icon,window=h,pid=pid,current=ShellLayer.Foreground(h),label=ShellLayer.AppName(pid)});
            if(items.Count==15)break;
        }
        if(items.Count>0)items.Add(new Item{divider=true});
        items.Add(new Item{normal=SettingsIcon(),target="[Settings]",label="Display settings"});
        float span=items.Sum(i=>i.divider?.37f:1f);
        origin=(width-span*unit)*.5f;
        float start=origin;
        foreach(var item in items){
            float step=(item.divider?.37f:1)*unit;
            item.baseX=start+step*.5f;start+=step;
        }
    }
    internal static int Edge(int x,int y,int width,int height){
        return x>=0&&x<width&&y>=0&&y<Math.Min(4,height)?1:0;
    }
    // A movie or game on the other screen can rest both renderers.
    // The launcher is independent and never needs to take focus first.
    internal bool Blocked(Point cursor,bool busy){
        return busy&&(visible||monitor.Bounds.Contains(cursor))&&ShellLayer.Occupied(monitor.Bounds);
    }
    internal bool NearEdge(Point cursor){
        return visible||armed>=0||(tasks?TaskBand(cursor.X-left,cursor.Y-top,width,height,unit):Edge(cursor.X-left,cursor.Y-top,width,height)!=0);
    }
    internal Rectangle Band {get{return new Rectangle(left,top,width,height);}}
    bool CanReveal(Point cursor,long t,bool recheck){
        // A narrow pointer test alone misses windows beneath a magnified icon.
        // Check only while approaching the edge or while the dock is open.
        if(tasks)return true;
        bool exposed=!Band.Contains(cursor)||ShellLayer.OnDesktop(cursor,visible?Handle:IntPtr.Zero);
        return clearance.Check(t,exposed,recheck);
    }
    static bool BinFull(){
        Bin b=new Bin();b.size=Marshal.SizeOf(b);
        return SHQueryRecycleBin(null,ref b)==0&&b.count>0;
    }
    internal static ContextMenuStrip BinCommands(bool hasItems,Action openBin,Action requestEmpty){
        var menu=new ContextMenuStrip{ShowImageMargin=false,ShowCheckMargin=false,Padding=new Padding(4)};
        var view=new ToolStripMenuItem("Open Recycle Bin"){Padding=new Padding(8,5,10,5)};
        var empty=new ToolStripMenuItem("Empty Recycle Bin…"){Padding=new Padding(8,5,10,5),Enabled=hasItems};
        view.Click+=delegate{openBin();};
        empty.Click+=delegate{if(hasItems)requestEmpty();};
        menu.Items.Add(view);menu.Items.Add(new ToolStripSeparator());menu.Items.Add(empty);
        return menu;
    }
    // Only a right-click on this built-in target offers the command. The
    // normal Windows confirmation and progress dialogs remain enabled.
    internal static bool BinTarget(bool switcher,string target,bool missing){
        return !switcher&&!missing&&target=="[RecycleBin]";
    }
    void BinOptions(int index,Point where){
        var item=items[index];
        if(!BinTarget(tasks,item.target,item.missing))return;
        Hide();
        if(binMenu!=null)binMenu.Dispose();
        binMenu=BinCommands(BinFull(),delegate{Open(index);},delegate{
            if(buffer==null||!BinFull()||confirming)return;
            confirming=true;
            try { SHEmptyRecycleBin(Handle,null,0); }
            finally { confirming=false; }
        });
        binMenu.Show(where);
    }
    internal void Hide(){
        if(pressed>=0){pressed=-1;ReleaseCapture();}
        if(visible)ShellLayer.ShowWindow(Handle,0);
        visible=open=false;outside=armed=-1;hover=pressed=-1;amount=0;
        foreach(var item in items)item.zoom=0;
    }
    internal bool Tick(Point cursor,long t,bool quiet){
        if(buffer==null||confirming)return false;
        if(binMenu!=null&&binMenu.Visible){
            if(quiet)binMenu.Close();
            return false;
        }
        if(quiet){if(armed>=0||visible)Hide();return false;}
        int x=cursor.X-left,y=cursor.Y-top;
        if(tasks&&!visible&&t>=checkTray){
            top=TaskTop();checkTray=t+2000;y=cursor.Y-top;
        }
        bool edge=tasks?TaskBand(x,y,width,height,unit):Edge(x,y,width,height)==1;
        if(tasks&&visible&&y>=height&&pressed<0){Hide();return false;}
        if(!visible&&!edge){armed=-1;return false;}
        if(!CanReveal(cursor,t,!visible&&armed>=0&&t-armed>=delay)){
            if(visible||armed>=0)Hide();
            return false;
        }
        if(!visible){
            if(armed<0)armed=t;
            if(t-armed<delay)return false;
            if(tasks){
                TaskList();

            }else full=BinFull();
            visible=open=true;last=t-12;
        }
        bool inside=x>=0&&x<width&&y>=(tasks?7:0)&&y<(tasks?height:height-12);
        if(inside||pressed>=0){open=true;outside=-1;}
        else if(outside<0)outside=t;
        else if(t-outside>linger)open=false;
        double dt=Math.Max(1,Math.Min(64,t-last));last=t;
        double previous=amount;
        amount=Math.Max(0,Math.Min(1,amount+(open?1:-1)*dt/(open?168:210)));
        if(amount<=0){Hide();return false;}
        int previousHover=hover;
        hover=inside&&open&&amount>.55?Hit(x,y):-1;
        bool redraw=previous!=amount||previousHover!=hover||pressed>=0;
        foreach(var item in items){
            if(item.divider)continue;
            float u=(x-item.baseX)/unit;
            float target=inside&&open?(float)Math.Exp(-u*u*.82f):0f;
            float change=(target-item.zoom)*(float)(1-Math.Exp(-dt/50));
            if(Math.Abs(change)>.002){item.zoom+=change;redraw=true;}
        }
        if(blocked&&t>=blockedUntil){blocked=false;redraw=true;}
        if(redraw){
            Draw();Present();
            if(!ShellLayer.IsWindowVisible(Handle))ShellLayer.ShowWindow(Handle,4);
        }
        return true;
    }
    int Hit(int x,int y){
        for(int i=0;i<items.Count;i++)if(!items[i].divider&&items[i].bounds.Contains(x,y))return i;
        return -1;
    }
    static GraphicsPath Round(RectangleF r,float radius){
        float a=radius*2;var p=new GraphicsPath();
        p.AddArc(r.X,r.Y,a,a,180,90);p.AddArc(r.Right-a,r.Y,a,a,270,90);
        p.AddArc(r.Right-a,r.Bottom-a,a,a,0,90);p.AddArc(r.X,r.Bottom-a,a,a,90,90);
        p.CloseFigure();return p;
    }
    void Draw(){
        using(var g=Graphics.FromImage(buffer)){
            g.Clear(Color.Transparent);g.SmoothingMode=SmoothingMode.AntiAlias;
            g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.PixelOffsetMode=PixelOffsetMode.HighQuality;
            var y=8-(float)Math.Pow(1-amount,3)*height;
            if(tasks)y=height-y-1.17f*unit;
            float w=items.Sum(i=>(i.divider?.37f:1+.48f*i.zoom)*unit);
            float start=(width-w)*.5f;
            var bg=new RectangleF(start-unit*.21f,y,w+.42f*unit,unit*1.17f);
            for(int i=10;i>0;i--){
                var s=bg;s.Inflate(i*1.32f,i*1.26f);s.Y+=5;
                using(var p=Round(s,unit*.39f+i))
                using(var brush=new SolidBrush(Color.FromArgb(8,22,12,5)))g.FillPath(brush,p);
            }
            using(var p=Round(bg,unit*.37f))
            using(var brush=new LinearGradientBrush(bg,Color.FromArgb(245,64,50,39),Color.FromArgb(247,36,27,21),90))
            using(var pen=new Pen(Color.FromArgb(100,243,224,185),1.3f)){
                g.FillPath(brush,p);g.DrawPath(pen,p);
            }
            float x=start;
            for(int i=0;i<items.Count;i++){
                var item=items[i];
                float span=(item.divider?.37f:1+.48f*item.zoom)*unit;
                float cx=x+span*.5f;x+=span;
                if(item.divider){
                    using(var pen=new Pen(Color.FromArgb(98,255,236,205),1.3f))g.DrawLine(pen,cx,y+.28f*unit,cx,y+unit*.91f);
                    continue;
                }
                float scale=unit*(.95f+.57f*item.zoom)-(i==pressed?unit*.12f:0);
                var cy=y+unit*(.58f+(tasks?-.21f:.21f)*item.zoom);
                float side=scale*.991f;
                if(item.zoom>.01f&&i==hover){
                    var r=new RectangleF(cx-side*.5f,cy-side*.5f,side,side);
                    using(var p=Round(r,side*.3f))
                    using(var b=new SolidBrush(Color.FromArgb((int)(251*item.zoom),i==pressed?114:143,78,40)))
                    using(var pen=new Pen(Color.FromArgb((int)(133*item.zoom),255,198,148),1.3f)){
                        g.FillPath(b,p);g.DrawPath(pen,p);
                    }
                }
                var img=item.target=="[RecycleBin]"&&full&&item.alternate!=null?item.alternate:item.normal;
                if(tasks)scale*=.66f;
                g.DrawImage(img,new RectangleF(cx-scale*.5f,cy-scale*.5f,scale,scale));
                item.bounds=tasks?new RectangleF(cx-span/2,Math.Min(y,cy-side*.5f),span,Math.Max(bg.Height,bg.Bottom-cy+side*.5f)):
                    new RectangleF(cx-span/2,y,span,Math.Max(bg.Height,cy+side/2-y));
                if(tasks&&item.current){
                    using(var b=new SolidBrush(Color.FromArgb(255,250,184,115)))
                        g.FillEllipse(b,cx-unit*.042f,bg.Bottom-unit*.156f,unit*.084f,unit*.084f);
                }
                if(item.missing){
                    using(var b=new SolidBrush(Color.FromArgb(255,250,163,86)))g.FillEllipse(b,cx-3,cy+scale*.382f,6,6);
                }
            }
            if(tasks&&hover>=0&&hover<items.Count&&amount>.93){
                var item=items[hover];string label=item.label;
                using(var font=new Font("Segoe UI",Math.Max(13,unit*.225f),FontStyle.Regular,GraphicsUnit.Pixel)){
                    var size=g.MeasureString(label,font);
                    var a=item.bounds;
                    var r=new RectangleF(Math.Max(6,Math.Min(width-size.Width-36,a.X+(a.Width-size.Width)/2-15)),
                        Math.Max(3,a.Y-size.Height-22),size.Width+30,size.Height+11);
                    using(var p=Round(r,11))using(var b=new SolidBrush(Color.FromArgb(246,40,30,24)))g.FillPath(b,p);
                    g.DrawString(label,font,Brushes.AntiqueWhite,r.X+15,r.Y+5);
                }
            }
            if(blocked){
                const string notice="Shortcut unavailable. Check its target in RocketDock.";
                using(var font=new Font("Segoe UI",Math.Max(13,unit*.215f),FontStyle.Regular,GraphicsUnit.Pixel)){
                    var size=g.MeasureString(notice,font);
                    var bgText=new RectangleF((width-size.Width)/2-14,height-size.Height-17,size.Width+28,size.Height+10);
                    using(var p=Round(bgText,11))using(var b=new SolidBrush(Color.FromArgb(240,39,26,17)))g.FillPath(b,p);
                    g.DrawString(notice,font,Brushes.AntiqueWhite,bgText.X+14,bgText.Y+5);
                }
            }
        }
    }
    void Present(){
        IntPtr dc=CreateCompatibleDC(IntPtr.Zero),bm=buffer.GetHbitmap(Color.FromArgb(0));
        IntPtr old=SelectObject(dc,bm);
        try{
            var at=new Point(left,top);var from=Point.Empty;var size=new Size(width,height);
            var alpha=new Blend{opacity=255,format=1};
            UpdateLayeredWindow(Handle,IntPtr.Zero,ref at,ref size,dc,ref from,0,ref alpha,2);
        } finally {SelectObject(dc,old);DeleteObject(bm);DeleteDC(dc);}
    }
    void Open(int index){
        var item=items[index];
        try{
            if(tasks&&item.target=="[Settings]"){Hide();settings();return;}
            if(tasks){Hide();ShellLayer.Switch(item.window,item.pid);return;}
            if(item.missing)throw new IOException();
            string target=item.target;
            if(target=="[Settings]"){Hide();settings();return;}
            if(Special(target)){
                string folder=target==Computer?"shell:MyComputerFolder":target==Panel?"shell:ControlPanelFolder":"shell:RecycleBinFolder";
                Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),folder){UseShellExecute=true});
            }else{
                if(!LocalTarget(target))throw new IOException();
                var start=new ProcessStartInfo(target){UseShellExecute=true};
                if(LocalTarget(item.working)&&Directory.Exists(item.working))start.WorkingDirectory=item.working;
                Process.Start(start);
            }
            Hide();
        }catch{blocked=true;blockedUntil=last+3500;Draw();Present();}
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x21){m.Result=new IntPtr(3);return;} // MA_NOACTIVATE
        if(m.Msg==0x201||m.Msg==0x202||m.Msg==0x204||m.Msg==0x205){
            // A foreground change can land between timer ticks or between
            // down and up. Never launch through a newly arrived window.
            int x=(short)(m.LParam.ToInt64()&65535),y=(short)((m.LParam.ToInt64()>>16)&65535);
            if(!visible||!CanReveal(new Point(left+x,top+y),last,true)){Hide();return;}
            int id=Hit(x,y);
            bool right=m.Msg==0x204||m.Msg==0x205;
            if(m.Msg==0x201||m.Msg==0x204){
                if(pressed<0&&id>=0){
                    pressed=id;rightPress=right;SetCapture(Handle);
                }
            }else{
                int down=pressed;pressed=-1;ReleaseCapture();
                if(down>=0&&down==id&&right==rightPress){
                    if(right)BinOptions(id,new Point(left+x,top+y));
                    else Open(id);
                }
            }
            return;
        }
        if(m.Msg==0x215)pressed=-1;
        base.WndProc(ref m);
    }
    public void Dispose(){
        if(binMenu!=null){binMenu.Dispose();binMenu=null;}
        Hide();if(Handle!=IntPtr.Zero)DestroyHandle();
        if(buffer!=null)buffer.Dispose();
        foreach(var i in items){if(i.normal!=null)i.normal.Dispose();if(i.alternate!=null)i.alternate.Dispose();}
    }
}
