// The actual Settings form owns the taskbar button. It starts minimized
// without activation. The WebView lives only while Settings is in use.
using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal sealed class HomePanel : Form {
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window,int key,ref int value,int length);
    const string Site="https://desktop.goster.invalid/preferences.html";
    CoreWebView2Controller controller;
    readonly double scale;
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    bool finished,loaded,opening,parked,exiting;
    int generation;
    public event Action ViewReleased;
    readonly Action restore,exit;
    readonly Icon artwork;
    readonly Action<string> send;
    readonly Func<string> init;
    public HomePanel(Screen monitor,Action<string> message,Func<string> boot,Action onOpen,Action onExit){
        send=message;init=boot;restore=onOpen;exit=onExit;
        var area=monitor.WorkingArea;
        scale=Math.Min(2.25,Math.Max(1,Math.Min(area.Height/1140.0,area.Width/1610.0)));
        AutoScaleMode=AutoScaleMode.None;
        Text=HomeTray.Title;
        StartPosition=FormStartPosition.Manual;
        BackColor=Color.FromArgb(28,26,23);
        artwork=HomeTray.Artwork(48);
        Icon=artwork;ShowIcon=true;ShowInTaskbar=true;
        MinimumSize=new Size(Math.Min(742,area.Width),Math.Min(552,area.Height));
        int w=Math.Min((int)Math.Round(1192*scale),(int)(area.Width*.94));
        int h=Math.Min((int)Math.Round(878*scale),(int)(area.Height*.93));
        Bounds=new Rectangle(area.Left+(area.Width-w)/2,area.Top+(area.Height-h)/2,w,h);
        Resize+=delegate{
            if(!finished&&!exiting){
                if(WindowState==FormWindowState.Minimized)parked=true;
                else if(parked){
                    parked=false;
                    int ticket=generation;
                    BeginInvoke((Action)(()=>{
                        if(!finished&&!exiting&&!parked&&ticket==generation&&WindowState!=FormWindowState.Minimized)
                            restore();
                    }));
                }
            }
            Fit();
        };
        Move+=delegate{if(controller!=null)controller.NotifyParentWindowPositionChanged();};
        FormClosed+=delegate{Release();};
        Disposed+=delegate{Release();};
    }
    // Explorer can send WM_CLOSE directly to the minimized taskbar owner.
    // WinForms does not always classify that message as UserClosing. Leave
    // actual disposal to the supervisor and let Windows end-session through.
    protected override void WndProc(ref Message m){
        const int WM_CLOSE=0x0010;
        if(m.Msg==WM_CLOSE&&!finished&&exit!=null){
            RequestExit();m.Result=IntPtr.Zero;return;
        }
        base.WndProc(ref m);
    }
    void RequestExit(){
        if(finished||exiting)return;
        exiting=true;exit();
    }
    internal void Dismiss(){
        if(finished||exiting)return;
        parked=true;
        WindowState=FormWindowState.Minimized;
        ReleaseView();
    }
    internal void MessageFromSettings(string data){
        if(finished||exiting||data==null||data.Length>260)return;
        if(data=="close"){Dismiss();return;}
        if(data=="exit"){RequestExit();return;}
        send(data);
    }
    public bool HasButton {get{return ShowInTaskbar&&IsHandleCreated&&ShellLayer.IsWindowVisible(Handle);}}
    public bool Minimized {get{return HasButton&&IsIconic(Handle);}}
    public void Register(){
        if(finished)return;
        WindowState=FormWindowState.Minimized;
        var hwnd=Handle;
        // The launcher may have specified SW_HIDE for the first show.
        ShellLayer.ShowWindow(hwnd,7);
        if(!ShellLayer.IsWindowVisible(hwnd)||!IsIconic(hwnd))ShellLayer.ShowWindow(hwnd,7);
        parked=true;
    }
    void Fit(){
        if(controller==null||finished)return;
        controller.IsVisible=WindowState!=FormWindowState.Minimized;
        if(!controller.IsVisible)return;
        controller.RasterizationScale=Math.Min(scale,Math.Max(1,Math.Min(ClientSize.Width/930.0,ClientSize.Height/675.0)));
        controller.Bounds=new Rectangle(Point.Empty,ClientSize);
    }
    void ReleaseView(){
        generation++;loaded=false;opening=false;
        if(ViewReleased!=null)ViewReleased();
        var old=controller;controller=null;
        if(old!=null)try{old.Close();}catch{}
    }
    void Release(){
        if(finished)return;
        finished=true;ReleaseView();
        if(artwork!=null)artwork.Dispose();
    }
    public void SelectPanel(){
        if(finished||exiting)return;
        parked=false;
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Show();Activate();
        if(loaded&&controller!=null)controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }
    public void Post(string json){
        if(!finished&&loaded&&controller!=null&&json!=null)controller.CoreWebView2.PostWebMessageAsJson(json);
    }
    public async Task Start(CoreWebView2Environment env){
        if(finished||exiting)return;
        if(loaded||opening){
            SelectPanel();
            if(loaded)Post(init());
            return;
        }
        opening=true;
        int number=++generation;
        var handle=Handle;
        try{int dark=1;DwmSetWindowAttribute(handle,20,ref dark,4);}catch{}
        SelectPanel();
        CoreWebView2Controller ctrl;
        try{ctrl=await env.CreateCoreWebView2ControllerAsync(handle);}
        catch{if(finished||exiting||number!=generation)return;throw;}
        if(finished||exiting||number!=generation){ctrl.Close();return;}
        controller=ctrl;
        ctrl.DefaultBackgroundColor=BackColor;
        ctrl.ShouldDetectMonitorScaleChanges=false;
        ctrl.AllowExternalDrop=false;
        Fit();
        var web=ctrl.CoreWebView2;
        var settings=web.Settings;
        settings.AreDefaultContextMenusEnabled=false;
        settings.AreDevToolsEnabled=false;
        settings.AreDefaultScriptDialogsEnabled=false;
        settings.AreBrowserAcceleratorKeysEnabled=false;
        settings.AreHostObjectsAllowed=false;
        settings.IsWebMessageEnabled=true;
        settings.IsStatusBarEnabled=false;
        settings.IsPasswordAutosaveEnabled=false;
        settings.IsGeneralAutofillEnabled=false;
        settings.IsZoomControlEnabled=false;
        settings.IsPinchZoomEnabled=false;
        settings.IsSwipeNavigationEnabled=false;
        settings.IsBuiltInErrorPageEnabled=false;
        web.IsMuted=true;
        web.SetVirtualHostNameToFolderMapping("desktop.goster.invalid",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"scene"),CoreWebView2HostResourceAccessKind.DenyCors);
        web.NavigationStarting+=(s,e)=>{if(loaded||e.Uri!=Site)e.Cancel=true;};
        web.NewWindowRequested+=(s,e)=>{e.Handled=true;};
        web.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
        web.DownloadStarting+=(s,e)=>{e.Cancel=true;e.Handled=true;};
        web.ProcessFailed+=(s,e)=>{if(!finished&&number==generation)Dismiss();};
        web.NavigationCompleted+=(s,e)=>{
            if(finished||number!=generation)return;
            if(!e.IsSuccess){Dismiss();return;}
            loaded=true;opening=false;
            Post(init());
        };
        web.WebMessageReceived+=(s,e)=>{
            if(e.Source!=Site||finished||number!=generation||!loaded)return;
            string data;
            try{data=e.TryGetWebMessageAsString();}catch{return;}
            MessageFromSettings(data);
        };
        web.Navigate(Site);
    }
}
