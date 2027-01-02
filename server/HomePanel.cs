// Settings lives only while the user has the window open. The tray and
// both wallpapers belong to HomeScreen, never to this disposable form.
using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal sealed class HomePanel : Form {
    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window,int key,ref int value,int length);
    [StructLayout(LayoutKind.Sequential)] struct Margins {public int left,right,top,bottom;}
    [DllImport("dwmapi.dll")] static extern int DwmExtendFrameIntoClientArea(IntPtr window,ref Margins margins);
    // Only apply the backdrop to our own settings form. Windows can fall
    // back to a solid material for contrast, power saving or remote access.
    bool TryGlass(IntPtr window){
        if(SystemInformation.HighContrast)return false;
        try{
            using(var k=Microsoft.Win32.Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")){
                if(k==null||!Object.Equals(k.GetValue("EnableTransparency",1),1))return false;
            }
            int acrylic=3;
            if(DwmSetWindowAttribute(window,38,ref acrylic,4)!=0)return false;
            var margins=new Margins{left=-1,right=-1,top=-1,bottom=-1};
            if(DwmExtendFrameIntoClientArea(window,ref margins)!=0)return false;
            BackColor=Color.Black;
            return true;
        }catch{return false;}
    }
    readonly string Site;
    readonly bool conversation;
    CoreWebView2Controller controller;
    readonly double scale;
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    bool finished,loaded,opening,exiting;
    int generation;
    readonly Action exit;
    readonly Action<string> library;
    readonly Icon artwork;
    readonly Action<string> send;
    readonly Func<string> init;
    public HomePanel(Screen monitor,Action<string> message,Func<string> boot,Action onExit,Action<string> onLibrary=null,bool chat=false){
        conversation=chat;
        Site=chat?"https://desktop.goster.invalid/hero.html":"https://desktop.goster.invalid/preferences.html";
        library=onLibrary;
        send=message;init=boot;exit=onExit;
        var area=monitor.WorkingArea;
        scale=Math.Min(2.25,Math.Max(1,Math.Min(area.Height/1140.0,area.Width/1610.0)));
        AutoScaleMode=AutoScaleMode.None;
        Text=chat?"Hero":"Goster Home Settings";
        StartPosition=FormStartPosition.Manual;
        BackColor=Color.FromArgb(28,26,23);
        artwork=HomeTray.Artwork(48);
        Icon=artwork;ShowIcon=true;ShowInTaskbar=true;
        MinimumSize=new Size(Math.Min(742,area.Width),Math.Min(552,area.Height));
        int w=Math.Min((int)Math.Round(1192*scale),(int)(area.Width*.94));
        int h=Math.Min((int)Math.Round(878*scale),(int)(area.Height*.93));
        if(chat){
            MinimumSize=new Size(Math.Min(353,area.Width),Math.Min(453,area.Height));
            w=Math.Min((int)Math.Round(456*scale),(int)(area.Width*.95));
            h=Math.Min((int)Math.Round(640*scale),(int)(area.Height*.88));
            Bounds=new Rectangle(area.Right-w-Math.Min(area.Width-w,Math.Max(12,area.Width/10)),
                area.Bottom-h-Math.Min(area.Height-h,Math.Max(16,area.Height/7)),w,h);
        }else Bounds=new Rectangle(area.Left+(area.Width-w)/2,area.Top+(area.Height-h)/2,w,h);
        Resize+=delegate{Fit();};
        Move+=delegate{if(controller!=null)controller.NotifyParentWindowPositionChanged();};
        FormClosed+=delegate{Release();};
        Disposed+=delegate{Release();};
    }
    // Let WinForms process X, Alt+F4 and Explorer's Close window normally.
    // Only the explicitly labelled exit action talks to the supervisor.
    void RequestExit(){
        if(finished||exiting)return;
        exiting=true;exit();
    }
    internal void CancelExit(){if(!finished)exiting=false;}
    internal void Dismiss(){
        if(finished||exiting)return;
        if(IsHandleCreated)Close();else Dispose();
    }
    internal void MessageFromSettings(string data){
        if(finished||exiting||data==null||data.Length>260)return;
        if(data=="close"){Dismiss();return;}
        if(data=="exit"){RequestExit();return;}
        if(library!=null&&(data=="library:desk"||data=="library:movies"||data=="library:games"||data=="library:music")){
            var page=data.Substring(8);
            BeginInvoke((Action)(()=>{
                if(finished||exiting)return;
                Dismiss();library(page);
            }));
            return;
        }
        send(data);
    }
    public bool HasButton {get{return ShowInTaskbar&&IsHandleCreated&&ShellLayer.IsWindowVisible(Handle);}}
    public bool Minimized {get{return HasButton&&IsIconic(Handle);}}
    void Fit(){
        if(controller==null||finished)return;
        controller.IsVisible=WindowState!=FormWindowState.Minimized;
        if(!controller.IsVisible)return;
        controller.RasterizationScale=conversation?
            Math.Min(scale,Math.Max(1,Math.Min(ClientSize.Width/392.0,ClientSize.Height/510.0))):
            Math.Min(scale,Math.Max(1,Math.Min(ClientSize.Width/930.0,ClientSize.Height/675.0)));
        controller.Bounds=new Rectangle(Point.Empty,ClientSize);
    }
    void ReleaseView(){
        generation++;loaded=false;opening=false;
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
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        Show();
        // Some background launchers request SW_HIDE for the first window.
        if(!ShellLayer.IsWindowVisible(Handle))ShellLayer.ShowWindow(Handle,5);
        Activate();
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
        bool acrylic=TryGlass(handle);
        SelectPanel();
        CoreWebView2Controller ctrl;
        try{ctrl=await env.CreateCoreWebView2ControllerAsync(handle);}
        catch{if(finished||exiting||number!=generation)return;throw;}
        if(finished||exiting||number!=generation){ctrl.Close();return;}
        controller=ctrl;
        try{ctrl.DefaultBackgroundColor=acrylic?Color.Transparent:BackColor;}
        catch{acrylic=false;ctrl.DefaultBackgroundColor=Color.FromArgb(28,26,23);}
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
        web.PermissionRequested+=(s,e)=>{
            // A visible owner action is the only way to reach getUserMedia.
            // Leave any actual microphone permission decision to the user.
            Uri origin;
            bool mic=conversation&&loaded&&!finished&&Visible&&WindowState!=FormWindowState.Minimized&&
                (ContainsFocus||Form.ActiveForm==this)&&web.Source==Site&&
                Uri.TryCreate(e.Uri,UriKind.Absolute,out origin)&&origin.GetLeftPart(UriPartial.Authority)=="https://desktop.goster.invalid"&&
                e.PermissionKind==CoreWebView2PermissionKind.Microphone;
            e.State=mic?CoreWebView2PermissionState.Default:CoreWebView2PermissionState.Deny;
        };
        web.DownloadStarting+=(s,e)=>{e.Cancel=true;e.Handled=true;};
        web.ProcessFailed+=(s,e)=>{if(!finished&&number==generation)Dismiss();};
        web.NavigationCompleted+=(s,e)=>{
            if(finished||number!=generation)return;
            if(!e.IsSuccess){Dismiss();return;}
            loaded=true;opening=false;
            if(acrylic)Post("{\"type\":\"acrylic\"}");
            Post(init());
        };
        web.WebMessageReceived+=(s,e)=>{
            if(e.Source!=Site||finished||number!=generation||!loaded)return;
            string data;
            try{data=e.TryGetWebMessageAsString();}catch{return;}
            // Unwind the WebView callback before closing its controller.
            if(data=="close"){
                BeginInvoke((Action)(()=>{if(!finished&&number==generation)Dismiss();}));
            }else if(conversation){
                if(data!=null&&data.Length<=641000)send(data);
            }else MessageFromSettings(data);
        };
        web.Navigate(Site);
    }
}
