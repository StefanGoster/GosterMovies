// One tray icon per desktop, owned by the renderer UI thread. Only the
// native menu can send the lifecycle command to the supervisor.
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
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern int SetCurrentProcessExplicitAppUserModelID(string name);

    readonly ContextMenuStrip menu;
    readonly Icon icon;
    readonly NotifyIcon notify;
    readonly ToolStripMenuItem animation;
    bool disposed;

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
    internal HomeTray(Action<string> open,bool hasSeat,Action pause,Action exit){
        icon=Artwork(32);
        menu=new ContextMenuStrip{ShowImageMargin=false,ShowCheckMargin=false,Padding=new Padding(4)};
        Entry("Settings",delegate{open("wide");});
        if(hasSeat)Entry("Left display",delegate{open("seat");});
        Entry("Add-ons",delegate{open("apps");});
        menu.Items.Add(new ToolStripSeparator());
        animation=Entry("Pause wallpaper",pause);
        menu.Items.Add(new ToolStripSeparator());
        Entry("Exit Goster Home",exit);
        notify=new NotifyIcon{Icon=icon,Text="Goster Home",ContextMenuStrip=menu};
        notify.MouseClick+=delegate(object sender,MouseEventArgs e){
            if(!disposed&&e.Button==MouseButtons.Left)open("wide");
        };
    }
    internal void Register(){if(!disposed)notify.Visible=true;}
    internal ContextMenuStrip Commands{get{return menu;}}
    internal bool Registered{get{return !disposed&&notify.Visible;}}
    internal void Paused(bool paused){
        if(disposed)return;
        animation.Text=paused?"Resume wallpaper":"Pause wallpaper";
        notify.Text=paused?"Goster Home (paused)":"Goster Home";
    }
    public void Dispose(){
        if(disposed)return;
        disposed=true;
        notify.Visible=false;notify.Dispose();menu.Dispose();icon.Dispose();
    }
}
