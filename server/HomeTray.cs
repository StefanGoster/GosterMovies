// The tray remains available when the Settings window is closed.
using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

[assembly: AssemblyTitle("Goster Home")]
[assembly: AssemblyProduct("Goster Home")]
[assembly: AssemblyDescription("Observation car and listening shelf")]

internal sealed class HomeTray : IDisposable {
    internal const string Title="Goster Home";
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern int SetCurrentProcessExplicitAppUserModelID(string name);

    readonly ContextMenuStrip menu;
    readonly Icon icon;
    readonly NotifyIcon notify;
    readonly ToolStripMenuItem animation,work;
    bool disposed;
    readonly string caption;

    internal static void Identify(){
        try{SetCurrentProcessExplicitAppUserModelID("StefanGoster.GosterHome");}catch{}
    }
    internal static Icon Artwork(int size){
        using(var s=typeof(HomeTray).Assembly.GetManifestResourceStream("GosterHome.ico")){
            if(s==null)return Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            using(var source=new Icon(s,size,size))return (Icon)source.Clone();
        }
    }
    ToolStripMenuItem Entry(string name,Action action){
        var item=new ToolStripMenuItem(name){Padding=new Padding(7,5,12,5)};
        item.Click+=delegate{if(!disposed)action();};
        menu.Items.Add(item);
        return item;
    }
    internal HomeTray(Action<string> open,bool hasSeat,Action pause,Action exit,string version="",Action<string> library=null,Action restore=null,Action workMode=null){
        caption=Title+(version==""?"":" \u00b7 "+version);
        icon=Artwork(32);
        menu=new ContextMenuStrip{ShowImageMargin=false,ShowCheckMargin=false,Padding=new Padding(4)};
        if(library!=null){
            var shelf=Entry("Library",delegate{});
            foreach(var name in new[]{"Desk","Movies","Games","Music"}){
                string section=name.ToLowerInvariant();
                shelf.DropDownItems.Add(name,null,delegate{if(!disposed)library(section);});
            }
            menu.Items.Add(new ToolStripSeparator());
        }
        Entry("Settings",delegate{open("wide");});
        if(hasSeat)Entry("Left display",delegate{open("seat");});
        Entry("Windows && dock",delegate{open("apps");});
        menu.Items.Add(new ToolStripSeparator());
        if(workMode!=null)work=Entry("Work mode   ·   Off",workMode);
        animation=Entry("Pause wallpaper",pause);
        menu.Items.Add(new ToolStripSeparator());
        if(restore!=null)Entry("Restore Windows desktop...",restore);
        Entry("Exit Goster Home",exit);
        notify=new NotifyIcon{Icon=icon,Text=caption,ContextMenuStrip=menu};
        notify.MouseClick+=delegate(object sender,MouseEventArgs e){
            if(!disposed&&e.Button==MouseButtons.Left)open("wide");
        };
    }
    internal void Register(){if(!disposed)notify.Visible=true;}
    internal ContextMenuStrip Commands{get{return menu;}}
    internal bool Registered{get{return !disposed&&notify.Visible;}}
    internal void Work(bool on,bool pending,bool failed){
        if(disposed||work==null)return;
        work.Enabled=!pending;
        work.Text=pending?"Work mode   ·   …":failed?"Work mode   ·   Check settings":on?"Work mode   ·   On":"Work mode   ·   Off";
        work.ToolTipText=on?"Turn off to resume normal screen and sleep timers.":"Keep your displays on until you turn this off or exit.";
    }
    internal void Paused(bool paused){
        if(disposed)return;
        animation.Text=paused?"Resume wallpaper":"Pause wallpaper";
        notify.Text=paused?caption+" (paused)":caption;
    }
    public void Dispose(){
        if(disposed)return;
        disposed=true;
        notify.Visible=false;notify.Dispose();menu.Dispose();icon.Dispose();
    }
}
