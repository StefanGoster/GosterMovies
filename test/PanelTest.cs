// Real WinForms messages on hidden test windows. No shell registration,
// desktop surfaces or WebView profiles are opened.
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class PanelTest {
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr first,IntPtr next);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    static void Assert(bool condition,string message){
        if(!condition){Console.Error.WriteLine(message);Environment.Exit(2);}
    }
    static HomePanel Settings(Action exit){
        return new HomePanel(Screen.PrimaryScreen,_=>{},()=>"{}",exit);
    }
    static void CloseWindow(string command,bool minimized,Action exit){
        using(var window=Settings(exit)){
            if(minimized)window.WindowState=FormWindowState.Minimized;
            var handle=window.Handle;
            Assert(!IsWindowVisible(handle)&&window.Text=="Goster Home Settings","Incorrect or visible owner");
            if(command=="system")SendMessage(handle,0x112,new IntPtr(0xf060),IntPtr.Zero);
            else if(command=="close")SendMessage(handle,0x10,IntPtr.Zero,IntPtr.Zero);
            else window.MessageFromSettings("close");
            Application.DoEvents();
            Assert(window.IsDisposed&&!window.IsHandleCreated&&!window.HasButton,"Window still present after "+command);
            window.MessageFromSettings("exit");
            Assert(!IsWindowVisible(handle),"Unexpected restore");
        }
    }
    // Close several windows in the same process, then stop the wallpaper
    // explicitly. Only the final action is allowed to set the exit marker.
    static int Supervised(){
        Func<string,string,bool> command=(line,name)=>line!=null&&line.Contains("\"cmd\":\""+name+"\"");
        Assert(command(Console.ReadLine(),"init"),"Missing initialization");
        Console.WriteLine("{\"kind\":\"attached\",\"tray\":true,\"button\":false,\"screens\":[{\"attached\":true,\"hz\":60}]}");
        Assert(command(Console.ReadLine(),"activity"),"Missing activity");
        foreach(var action in new[]{"done","close","system"}){
            CloseWindow(action,true,()=>Assert(false,"Closing settings stopped the wallpaper"));
        }
        using(var owner=Settings(()=>Console.WriteLine("{\"kind\":\"exit\"}"))){
            owner.MessageFromSettings("exit");
            Assert(command(Console.ReadLine(),"stop"),"Missing stop");
        }
        return 0;
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        if(args.Length==1&&args[0]=="--supervised")return Supervised();
        if(args.Length==2&&args[0]=="--library")return HomeLibrary.RunTests(args[1]);
        using(var control=new Control()){
            control.CreateControl();string wake=@"Local\GosterHome.Test."+Guid.NewGuid().ToString("N");
            bool called=false;
            using(var signal=new HomeActivation(control,()=>called=true,wake)){
                Assert(HomeActivation.Show(wake),"Could not notify existing app");
                for(int i=0;i<150&&!called;i++){Application.DoEvents();System.Threading.Thread.Sleep(8);}
                Assert(called,"Activation missed");
            }
            Assert(!HomeActivation.Show(wake),"Activation leaked");
        }
        string selected="";
        using(var sheet=new HomePanel(Screen.PrimaryScreen,_=>{},()=>"{}",()=>{},name=>selected=name)){
            var h=sheet.Handle;
            sheet.MessageFromSettings("library:../../untrusted");Application.DoEvents();
            Assert(selected==""&&!sheet.IsDisposed,"Bad desktop request");
            sheet.MessageFromSettings("library:games");Application.DoEvents();
            Assert(selected=="games"&&sheet.IsDisposed,"Settings did not release to foreground");
        }
        // The optional output probe submits only zeroes to Windows.
        byte[] samples=new byte[1644];
        using(var mem=new System.IO.MemoryStream(samples))
        using(var file=new System.IO.BinaryWriter(mem)){
            foreach(int part in new[]{0x46464952,1636,0x45564157,0x20746D66,16,0x00010001,
                24000,48000,0x00100002,0x61746164,1600})file.Write(part);
        }
        Assert(HomeHero.ValidWave(samples),"Valid silent 24 kHz PCM rejected");
        using(var hero=new HomeHero(Screen.PrimaryScreen,null,_=>{})){
            string silent=Convert.ToBase64String(samples);
            hero.Setup(true,false,"hidden");
            Assert(!hero.CanSpeak&&!hero.Speak(silent),"Covered desk ignored its setting");
            hero.Setup(true,false,"hidden",true);
            Assert(hero.CanSpeak&&!hero.Speak("bad"),"Bad voice or background mode");
            if(args.Length==1&&args[0]=="--silent-output"){
                Assert(hero.Speak(silent),"Windows did not accept silent PCM");
                System.Threading.Thread.Sleep(125);
                hero.StopAudio();
                Console.WriteLine("Windows accepted an all-zero voice sample.");
            }
            foreach(string mode in new[]{"game","fullscreen","movie","paused","away"}){
                hero.Activity(mode);
                Assert(!hero.CanSpeak&&!hero.Speak(silent),"Speech during "+mode);
            }
            hero.Activity("");
            Assert(hero.CanSpeak,"Voice never resumed");
            hero.Setup(false,false,"",true);
            Assert(!hero.CanSpeak,"Disabled voice still enabled");
        }
        foreach(int position in new[]{0,4,8,12,16,20,22,24,28,32,34,36,40}){
            samples[position]^=1;
            Assert(!HomeHero.ValidWave(samples),"Bad PCM header passed at "+position);
            samples[position]^=1;
        }
        Assert(!HomeHero.ValidWave(null)&&!HomeHero.ValidWave(new byte[64]),"Missing wave passed");
        using(var chat=new HomePanel(Screen.PrimaryScreen,_=>{},()=>"{}",()=>{},null,true)){
            var h=chat.Handle;
            Assert(!IsWindowVisible(h)&&chat.Text=="Hero","Unexpected conversation window");
            chat.Dismiss();Application.DoEvents();
            Assert(chat.IsDisposed&&!chat.IsHandleCreated&&!chat.HasButton,"Conversation still present after dismissal");
        }
        int requests=0,forwarded=0;
        foreach(bool minimized in new[]{true,false})
        foreach(string command in new[]{"close","system","done"})
            CloseWindow(command,minimized,()=>requests++);
        Assert(requests==0,"Ordinary window close must never stop the wallpaper");
        using(var panel=new HomePanel(Screen.PrimaryScreen,_=>forwarded++,()=>"{}",()=>requests++)){
            var handle=panel.Handle;
            panel.MessageFromSettings("{\"op\":\"exit\"}");
            Assert(forwarded==1&&requests==0,"A web request triggered Exit");
            panel.MessageFromSettings("exit");
            panel.MessageFromSettings("exit");
            Assert(requests==1&&!panel.IsDisposed,"Expected one supervised exit");
            SendMessage(handle,0x10,IntPtr.Zero,IntPtr.Zero);
            Application.DoEvents();
            Assert(!IsWindowVisible(handle),"Test panel must stay hidden");
        }
        Assert(requests==1,"A host teardown must not request Exit");
        Console.WriteLine("Done, close and system close release hidden desktop settings in both window states. Only explicit Exit stops the wallpaper.");
        return 0;
    }
}
