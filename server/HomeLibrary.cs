// One foreground WebView for the full local library. It has no native
// message bridge. Only fixed destinations issued by the supervisor or the
// trusted desktop menu can bring it forward, never a URL from a cover.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

internal sealed partial class HomeLibrary : Form {
    partial void TestSurface(CoreWebView2Environment env,CoreWebView2 page);
    internal const string Site="http://127.0.0.1:8080/";
    [DllImport("dwmapi.dll")]static extern int DwmSetWindowAttribute(IntPtr window,int key,ref int value,int length);
    readonly Icon mark;
    readonly Label notice;
    readonly Timer timeout=new Timer{Interval=4200};
    CoreWebView2Controller view;
    bool starting,loaded,finished,immersive;
    Rectangle prior;
    FormWindowState previous;
    string wanted;
    int request;
    internal static string Route(string section,string id){
        if(id==null){
            if(section=="desk")return Site+"#desktop";
            if(section=="movies"||section=="games"||section=="music")return Site+"#desktop/"+section;
            return null;
        }
        if(section=="movies"&&Regex.IsMatch(id,@"\A[a-zA-Z0-9][a-zA-Z0-9-]{0,119}\z"))return Site+"#title="+id;
        if(section=="games"&&Regex.IsMatch(id,@"\A[a-f0-9]{64}\z"))return Site+"#desktop/games/"+id;
        return null;
    }
    internal static bool Within(string url){
        return url!=null&&(url==Site||url.StartsWith(Site+"#",StringComparison.Ordinal));
    }
    internal static bool External(string target,bool gesture){
        Uri u;
        if(!gesture||target==null||target.Length>2048||!Uri.TryCreate(target,UriKind.Absolute,out u)||
           u.Scheme!=Uri.UriSchemeHttps||u.UserInfo!=""||!u.IsDefaultPort)return false;
        switch(u.IdnHost){
            case "www.youtube.com":case "music.youtube.com":case "youtube.com":case "youtu.be":
            case "www.imdb.com":case "www.themoviedb.org":case "www.justwatch.com":case "www.rottentomatoes.com":
            case "rutracker.org":return true;
            default:return false;
        }
    }
    internal HomeLibrary(Screen target){
        var area=target.WorkingArea;
        AutoScaleMode=AutoScaleMode.None;
        StartPosition=FormStartPosition.Manual;
        Text="Goster Home";
        Icon=mark=HomeTray.Artwork(48);
        BackColor=Color.FromArgb(24,22,20);
        MinimumSize=new Size(Math.Min(720,area.Width),Math.Min(510,area.Height));
        int w=(int)(area.Width*.89),h=(int)(area.Height*.89);
        Bounds=new Rectangle(area.Left+(area.Width-w)/2,area.Top+(area.Height-h)/2,w,h);
        notice=new Label{TextAlign=ContentAlignment.MiddleCenter,BackColor=Color.FromArgb(62,48,35),
            ForeColor=Color.FromArgb(255,237,207),Dock=DockStyle.Top,Height=46,Visible=false};
        Controls.Add(notice);
        timeout.Tick+=delegate{timeout.Stop();notice.Visible=false;Fit();};
        Resize+=delegate{Fit();};
        Move+=delegate{if(view!=null)view.NotifyParentWindowPositionChanged();};
        FormClosed+=delegate{Release();};Disposed+=delegate{Release();};
    }
    void Info(string text,bool temporary){
        if(finished)return;
        timeout.Stop();notice.Text=text;notice.Visible=true;
        if(temporary)timeout.Start();Fit();
    }
    void Fit(){
        if(view==null||finished)return;
        view.IsVisible=WindowState!=FormWindowState.Minimized;
        int h=notice.Visible?notice.Height:0;
        view.Bounds=new Rectangle(0,h,Math.Max(1,ClientSize.Width),Math.Max(1,ClientSize.Height-h));
    }
    void Release(){
        if(finished)return;
        finished=true;request++;
        timeout.Dispose();
        var old=view;view=null;
        if(old!=null)try{old.Close();}catch{}
        mark.Dispose();
    }
    void Immersive(bool on){
        if(finished||on==immersive)return;
        immersive=on;
        if(on){
            previous=WindowState;
            prior=previous==FormWindowState.Normal?Bounds:RestoreBounds;
            var full=Screen.FromHandle(Handle).Bounds;
            WindowState=FormWindowState.Normal;
            FormBorderStyle=FormBorderStyle.None;
            Bounds=full;
        }else{
            FormBorderStyle=FormBorderStyle.Sizable;
            Bounds=prior;
            WindowState=previous;
        }
        Fit();
    }
    internal void FocusWindow(){
        if(finished)return;
        if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
        bool first=!IsHandleCreated;
        if(first){IntPtr h=Handle;try{int dark=1;DwmSetWindowAttribute(h,20,ref dark,4);}catch{}}
        Show();
        if(!ShellLayer.IsWindowVisible(Handle))ShellLayer.ShowWindow(Handle,5);
        if(first)WindowState=FormWindowState.Maximized;
        if(ShowInTaskbar)Activate();
        if(view!=null&&loaded)view.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }
    async Task Present(){
        if(finished||view==null||!loaded)return;
        int seq=request;
        var web=view.CoreWebView2;
        if(!Within(web.Source))return;
        // Never dismiss a playback or edit dialog to process a second
        // desktop click. This constant probe returns a boolean only.
        var held=await web.ExecuteScriptAsync("!!document.querySelector('dialog[open]:not(#gosterHome),video:fullscreen')");
        if(finished||seq!=request||!loaded)return;
        if(held!="false"){Info("Finish the open dialog to switch sections.",true);return;}
        notice.Visible=false;timeout.Stop();Fit();
        // The user may have closed this exact title or navigated inside
        // the desk without changing its URL. Re-enter the current route
        // without reloading the document or discarding the music queue.
        if(web.Source==wanted){
            await web.ExecuteScriptAsync("window.dispatchEvent(new HashChangeEvent('hashchange'))");
        }else web.Navigate(wanted);
    }
    internal async Task Open(CoreWebView2Environment env,string section,string id){
        var target=Route(section,id);
        if(finished||target==null)return;
        wanted=target;request++;
        FocusWindow();
        if(starting)return;
        if(view!=null){
            if(loaded)await Present();
            else view.CoreWebView2.Navigate(wanted);
            return;
        }
        starting=true;
        Info("Opening your library...",false);
        CoreWebView2Controller next;
        try{next=await env.CreateCoreWebView2ControllerAsync(Handle);}
        catch{if(finished)return;throw;}
        finally{starting=false;}
        if(finished){next.Close();return;}
        view=next;view.DefaultBackgroundColor=BackColor;
        view.AllowExternalDrop=false;
        Fit();
        var page=view.CoreWebView2;var prefs=page.Settings;
        prefs.AreDefaultContextMenusEnabled=false;
        prefs.AreDevToolsEnabled=false;
        prefs.AreHostObjectsAllowed=false;
        prefs.IsWebMessageEnabled=false;
        prefs.IsStatusBarEnabled=false;
        prefs.IsPasswordAutosaveEnabled=false;
        prefs.IsGeneralAutofillEnabled=false;
        prefs.IsBuiltInErrorPageEnabled=false;
        page.NavigationStarting+=(s,e)=>{if(!Within(e.Uri))e.Cancel=true;};
        page.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
        page.NewWindowRequested+=(s,e)=>{
            e.Handled=true;
            if(External(e.Uri,e.IsUserInitiated)){
                try{Process.Start(new ProcessStartInfo(e.Uri){UseShellExecute=true});}
                catch{Info("The browser could not open this link.",true);}
            }else Info("Open GosterMovies in your browser to visit this link.",true);
        };
        page.DownloadStarting+=(s,e)=>{
            if(e.DownloadOperation.Uri.StartsWith("blob:"+Site,StringComparison.Ordinal))return;
            e.Cancel=true;e.Handled=true;
            Info("Use GosterMovies in the browser for this download.",true);
        };
        page.ContainsFullScreenElementChanged+=delegate{
            if(!finished)BeginInvoke((Action)(()=>{if(!finished)Immersive(page.ContainsFullScreenElement);}));
        };
        page.ProcessFailed+=(s,e)=>{
            if(!finished&&(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited||
                e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited))
                BeginInvoke((Action)(()=>{if(!finished)Close();}));
        };
        page.NavigationCompleted+=(s,e)=>{
            if(finished)return;
            if(!e.IsSuccess){
                if(e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled){
                    loaded=false;Info("Library unavailable. Reopen it from the tray to try again.",false);
                }
                return;
            }
            loaded=true;notice.Visible=false;timeout.Stop();Fit();
            if(ContainsFocus)view.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
        };
        page.WindowCloseRequested+=delegate{if(!finished)BeginInvoke((Action)(()=>{if(!finished)Close();}));};
        TestSurface(env,page);
        page.Navigate(wanted);
    }
}
