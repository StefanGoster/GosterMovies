// A transient, normal desktop window. It shares only the local origin and
// preferences with the two wallpaper surfaces. No desktop input forwarding.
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
    readonly bool preview;
    bool finished,loaded;
    readonly Action<string> send;
    readonly Func<string> init;
    public HomePanel(Screen monitor,bool sample,Action<string> message,Func<string> boot){
        preview=sample;send=message;init=boot;
        var area=monitor.WorkingArea;
        scale=Math.Min(2.25,Math.Max(1,Math.Min(area.Height/1140.0,area.Width/1610.0)));
        AutoScaleMode=AutoScaleMode.None;
        Text="Goster Home   ·   Settings";
        StartPosition=FormStartPosition.Manual;
        BackColor=Color.FromArgb(28,26,23);
        ShowIcon=false;
        ShowInTaskbar=!preview;
        MinimumSize=new Size(Math.Min(742,area.Width),Math.Min(552,area.Height));
        int w=Math.Min((int)Math.Round(1192*scale),(int)(area.Width*.94));
        int h=Math.Min((int)Math.Round(878*scale),(int)(area.Height*.93));
        Bounds=new Rectangle(area.Left+(area.Width-w)/2,area.Top+(area.Height-h)/2,w,h);
        Resize+=delegate{Fit();};
        Move+=delegate{if(controller!=null)controller.NotifyParentWindowPositionChanged();};
        FormClosed+=delegate{Release();};
        Disposed+=delegate{Release();};
    }
    void Fit(){
        if(controller==null||finished)return;
        controller.IsVisible=WindowState!=FormWindowState.Minimized;
        if(!controller.IsVisible)return;
        controller.RasterizationScale=Math.Min(scale,Math.Max(1,Math.Min(ClientSize.Width/930.0,ClientSize.Height/675.0)));
        controller.Bounds=new Rectangle(Point.Empty,ClientSize);
    }
    void Release(){
        if(finished)return;
        finished=true;
        if(controller!=null)try{controller.Close();}catch{}
        controller=null;
    }
    public void SelectPanel(){
        if(finished||preview)return;
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Show();Activate();
        if(loaded&&controller!=null)controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }
    public void Post(string json){
        if(!finished&&loaded&&controller!=null&&json!=null)controller.CoreWebView2.PostWebMessageAsJson(json);
    }
    public async Task Capture(string folder){
        if(!preview||!loaded||finished||controller==null)return;
        using(var stream=new FileStream(Path.Combine(folder,"preferences.png"),FileMode.Create,FileAccess.Write))
            await controller.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
    }
    public async Task Start(CoreWebView2Environment env){
        var handle=Handle;
        try{int dark=1;DwmSetWindowAttribute(handle,20,ref dark,4);}catch{}
        SelectPanel();
        var ctrl=await env.CreateCoreWebView2ControllerAsync(handle);
        if(finished){ctrl.Close();return;}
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
        web.ProcessFailed+=(s,e)=>{if(!finished)Close();};
        web.NavigationCompleted+=(s,e)=>{
            if(finished)return;
            if(!e.IsSuccess){Close();return;}
            loaded=true;
            Post(init());
        };
        web.WebMessageReceived+=(s,e)=>{
            if(e.Source!=Site||finished||!loaded)return;
            string data;
            try{data=e.TryGetWebMessageAsString();}catch{return;}
            if(data=="close"){Close();return;}
            if(data==null||data.Length>260)return;
            send(data);
        };
        web.Navigate(Site);
    }
}
