// Shares the wallpaper's WinForms loop, WebView2 environment and tray icon.
// A hotkey opens a visible panel. There is no always-on audio capture.
using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;

internal sealed class HomeHero : NativeWindow, IDisposable {
    [DllImport("user32.dll",SetLastError=true)] static extern bool RegisterHotKey(IntPtr h,int id,uint mods,uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr h,int id);
    const int Hot=0x47A0;
    readonly Action<object> send;
    readonly Screen monitor;
    readonly CoreWebView2Environment env;
    bool active,enabled,requested,disposed,ready,recordOnOpen;
    HomePanel panel;
    // Play only the in-memory clip. Never use the Windows default beep or
    // change the mixer. WinMM holds its address until playback is stopped.
    [DllImport("winmm.dll",EntryPoint="PlaySoundW",ExactSpelling=true)]
    static extern bool PlaySound(IntPtr bytes,IntPtr module,uint flags);
    const uint Async=1, NoDefault=2, Memory=4;
    GCHandle samples;
    bool background;
    internal bool CanSpeak {
        get { return !disposed&&enabled&&(mode==""||(mode=="hidden"&&(background||panel!=null))); }
    }
    string mode="away";
    internal HomeHero(Screen screen,CoreWebView2Environment environment,Action<object> notify){
        env=environment;monitor=screen;send=notify;
        CreateHandle(new CreateParams(){Caption="Desk conversation",Parent=new IntPtr(-3)});
    }
    protected override void WndProc(ref Message m){
        if(m.Msg==0x0312&&m.WParam.ToInt32()==Hot&&active){
            if(enabled&&mode!="away"&&mode!="game"&&mode!="fullscreen"&&mode!="movie")Open(true);
            return;
        }
        base.WndProc(ref m);
    }
    void State(){
        bool need=requested&&enabled&&mode!="away"&&mode!="game"&&mode!="fullscreen"&&mode!="movie"&&mode!="paused";
        if(need!=active){
            if(need)active=RegisterHotKey(Handle,Hot,0x4002,0x35);
            else {UnregisterHotKey(Handle,Hot);active=false;}
        }
        send(new{kind="presence",flag=active,mode=mode});
    }
    internal void Setup(bool show,bool hotkey,string current,bool allowBackground=false){
        if(disposed)return;
        enabled=show;requested=hotkey;background=allowBackground;
        if(!enabled){StopAudio();if(panel!=null)panel.Dismiss();}
        mode=current??"";
        if(!CanSpeak)StopAudio();
        State();
    }
    internal void Activity(string value){
        if(disposed||mode==value)return;
        mode=value??"";
        if(!CanSpeak){
            StopAudio();
            if(panel!=null)Post("{\"type\":\"pause\"}");
        }
        State();
    }
    internal async void Open(bool listen){
        if(disposed||!enabled||env==null)return;
        if(panel!=null&&!panel.IsDisposed){
            panel.SelectPanel();
            if(listen){
                if(ready)Post("{\"type\":\"toggleMic\"}");
                else recordOnOpen=!recordOnOpen;
            }
            return;
        }
        recordOnOpen=listen;ready=false;
        var next=new HomePanel(monitor,
            json=>send(new{kind="hero",json=json}),
            delegate{
                ready=true;
                return recordOnOpen?"{\"type\":\"intro\",\"record\":true}":"{\"type\":\"intro\"}";
            },delegate{},null,true);
        panel=next;
        next.Disposed+=delegate{
            if(panel!=next)return;
            panel=null;ready=false;StopAudio();
            if(!disposed)send(new{kind="hero",json="{\"op\":\"closed\"}"});
        };
        try{await next.Start(env);}
        catch{if(panel==next)next.Dispose();}
    }
    internal void Post(string json){
        if(panel!=null&&!panel.IsDisposed&&enabled)panel.Post(json);
    }
    internal void OpenFolder(){
        if(!enabled||panel==null)return;
        string path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GosterHome","Hero");
        if(Directory.Exists(path))Process.Start(new ProcessStartInfo(path){UseShellExecute=true});
    }
    internal void OpenSource(string url){
        Uri u;
        if(!enabled||panel==null||String.IsNullOrEmpty(url)||url.Length>800||
            !Uri.TryCreate(url,UriKind.Absolute,out u)||u.Scheme!=Uri.UriSchemeHttps||
            u.IsLoopback||!u.IsDefaultPort||!String.IsNullOrEmpty(u.UserInfo))return;
        // The owner clicked a source from the host's fixed publisher list.
        Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true});
    }
    internal void StopAudio(){
        if(!samples.IsAllocated)return;
        PlaySound(IntPtr.Zero,IntPtr.Zero,0);
        samples.Free();
    }
    internal static bool ValidWave(byte[] raw){
        if(raw==null||raw.Length<1644||raw.Length>1440044||raw.Length%2!=0)return false;
        return BitConverter.ToInt32(raw,0)==0x46464952&&BitConverter.ToInt32(raw,4)==raw.Length-8&&
            BitConverter.ToInt32(raw,8)==0x45564157&&BitConverter.ToInt32(raw,12)==0x20746D66&&
            BitConverter.ToInt32(raw,16)==16&&BitConverter.ToInt16(raw,20)==1&&BitConverter.ToInt16(raw,22)==1&&
            BitConverter.ToInt32(raw,24)==24000&&BitConverter.ToInt32(raw,28)==48000&&
            BitConverter.ToInt16(raw,32)==2&&BitConverter.ToInt16(raw,34)==16&&
            BitConverter.ToInt32(raw,36)==0x61746164&&BitConverter.ToInt32(raw,40)==raw.Length-44;
    }
    internal bool Speak(string encoded){
        if(!CanSpeak||String.IsNullOrEmpty(encoded)||encoded.Length>2000000)return false;
        try{
            byte[] raw=Convert.FromBase64String(encoded);
            if(!ValidWave(raw))return false;
            StopAudio();
            samples=GCHandle.Alloc(raw,GCHandleType.Pinned);
            if(PlaySound(samples.AddrOfPinnedObject(),IntPtr.Zero,Async|NoDefault|Memory))return true;
            samples.Free();
        }catch{if(samples.IsAllocated)samples.Free();}
        return false;
    }
    public void Dispose(){
        if(disposed)return;
        disposed=true;
        if(active)UnregisterHotKey(Handle,Hot);
        active=enabled=false;
        if(panel!=null)panel.Dispose();
        StopAudio();DestroyHandle();
    }
}
