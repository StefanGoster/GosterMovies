// The private desk can still show the *visible* YouTube Music title if
// Windows' session broker has stopped answering. No tab enumeration, browser
// APIs, history, keys, remote fetches, or transport through this path.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

internal static class MusicCaption {
    [ComImport,Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] private class Enumerator {}
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("A95664D2-9614-4F35-A746-DE8DB63617E6")]
    private interface Endpoints { void EnumAudioEndpoints(int flow,int mask,out Devices devices); }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E")]
    private interface Devices { void GetCount(out uint count); void Item(uint index,out Device device); }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("D666063F-1587-4E43-81F1-B948E807363F")]
    private interface Device {
        void Activate(ref Guid id,int ctx,IntPtr args,[MarshalAs(UnmanagedType.IUnknown)]out object value);
    }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F")]
    private interface Manager {
        void Skip1(); void Skip2(); void GetSessionEnumerator(out Sessions list);
    }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8")]
    private interface Sessions { void GetCount(out int count); void GetSession(int index,out Session session); }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("F4B1A599-7266-4319-A8CA-E70ACB11E8CD")]
    private interface Session { void GetState(out int state); }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D")]
    private interface Session2 {
        void Skip1(); void Skip2(); void Skip3(); void Skip4(); void Skip5(); void Skip6();
        void Skip7(); void Skip8(); void Skip9(); void Skip10(); void Skip11();
        void GetProcessId(out int id);
    }
    [ComImport,InterfaceType(ComInterfaceType.InterfaceIsIUnknown),Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064")]
    private interface Meter { void GetPeakValue(out float value); }

    private static void Release(object value) {
        if (value != null && Marshal.IsComObject(value)) Marshal.ReleaseComObject(value);
    }

    private delegate bool Each(IntPtr window,IntPtr unused);
    [DllImport("user32.dll")]private static extern bool EnumWindows(Each next,IntPtr unused);
    [DllImport("user32.dll")]private static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")]private static extern uint GetWindowThreadProcessId(IntPtr window,out int id);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]private static extern int GetWindowText(IntPtr window,StringBuilder b,int length);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)]private static extern int GetClassName(IntPtr window,StringBuilder b,int length);
    internal static string Title(string caption) {
        if (String.IsNullOrWhiteSpace(caption) || caption.Length >= 512) return null;
        const string chrome=" - Google Chrome";
        if(caption.EndsWith(chrome,StringComparison.Ordinal))
            caption=caption.Substring(0,caption.Length-chrome.Length);
        foreach(string suffix in new[]{" | YouTube Music"," - YouTube Music"," – YouTube Music"," — YouTube Music"}) {
            if(!caption.EndsWith(suffix,StringComparison.Ordinal))continue;
            string value=caption.Substring(0,caption.Length-suffix.Length).Trim();
            if(value.Length==0 || value=="YouTube Music" || value.Length>240 || value.Contains("://"))return null;
            foreach(char c in value)if(Char.IsControl(c))return null;
            return value;
        }
        return null;
    }

    private static bool IsChrome(int pid) {
        if (pid <= 0) return false;
        try {
            using(var p=Process.GetProcessById(pid))return p.ProcessName.Equals("chrome",StringComparison.OrdinalIgnoreCase);
        } catch(Exception){return false;}
    }

    private static bool Playing(Device device) {
        object manager=null;
        Sessions list=null;
        try {
            Guid iid=typeof(Manager).GUID;
            device.Activate(ref iid,23,IntPtr.Zero,out manager);
            ((Manager)manager).GetSessionEnumerator(out list);
            int count; list.GetCount(out count);
            for (int j=0;j<count && j<128;j++) {
                Session sound=null;
                try {
                    list.GetSession(j,out sound);
                    int state; sound.GetState(out state);
                    if(state!=1)continue;
                    int pid; ((Session2)sound).GetProcessId(out pid);
                    if(!IsChrome(pid))continue;
                    float peak; ((Meter)sound).GetPeakValue(out peak);
                    if(peak>0.000001f)return true;
                } catch (COMException) { /* A stream can close mid-read. */ }
                finally { Release(sound); }
            }
        } finally { Release(list); Release(manager); }
        return false;
    }

    private static bool HasOutput() {
        Endpoints api=null;
        Devices list=null;
        try {
            api=(Endpoints)new Enumerator();
            api.EnumAudioEndpoints(0,1,out list);
            uint count; list.GetCount(out count);
            for (uint i=0;i<count && i<24;i++) {
                Device device=null;
                try {list.Item(i,out device);if(Playing(device))return true;}
                catch (COMException) { /* Device unplugged. */ }
                finally { Release(device); }
            }
            return false;
        } finally { Release(list); Release(api); }
    }

    // Never guess which track owns the audio if two windows match.
    internal static string Read() {
        var titles=new List<string>();
        var text=new StringBuilder(513);
        EnumWindows(delegate(IntPtr window,IntPtr unused) {
            if(!IsWindowVisible(window))return true;
            if(GetClassName(window,text,64)==0||text.ToString()!="Chrome_WidgetWin_1")return true;
            int id; GetWindowThreadProcessId(window,out id);
            if(!IsChrome(id)||GetWindowText(window,text,513)==0)return true;
            var title=Title(text.ToString());
            if(title!=null)titles.Add(title);
            return titles.Count<2;
        },IntPtr.Zero);
        return titles.Count==1&&HasOutput()?titles[0]:null;
    }
}
