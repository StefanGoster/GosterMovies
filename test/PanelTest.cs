// Hidden WinForms message test. Never call Show(), register with the shell,
// load a WebView profile or create desktop surfaces.
using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class PanelTest {
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr hwnd,int message,IntPtr first,IntPtr next);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    static void Assert(bool condition,string message){
        if(!condition){Console.Error.WriteLine(message);Environment.Exit(2);}
    }
    // Run as the supervisor's test child. A real WM_CLOSE must travel over
    // the inherited pipe, with the process staying alive until Stop arrives.
    static int Supervised(){
        Func<string,string,bool> command=(line,name)=>line!=null&&line.Contains("\"cmd\":\""+name+"\"");
        Assert(command(Console.ReadLine(),"init"),"Missing initialization");
        using(var owner=new HomePanel(Screen.PrimaryScreen,_=>{},()=>"{}",()=>{},()=>Console.WriteLine("{\"kind\":\"exit\"}"))){
            owner.WindowState=FormWindowState.Minimized;
            var handle=owner.Handle;
            Assert(!IsWindowVisible(handle),"Test owner became visible");
            Console.WriteLine("{\"kind\":\"attached\",\"screens\":[{\"attached\":true,\"hz\":60}]}");
            Assert(command(Console.ReadLine(),"activity"),"Missing activity");
            SendMessage(handle,0x10,IntPtr.Zero,IntPtr.Zero);
            Assert(command(Console.ReadLine(),"stop"),"Missing stop");
            Assert(!IsWindowVisible(handle),"Unexpected restore");
        }
        return 0;
    }
    [STAThread] static int Main(string[] args){
        Application.EnableVisualStyles();
        if(args.Length==1&&args[0]=="--supervised")return Supervised();
        foreach(bool minimized in new[]{true,false})
        foreach(string command in new[]{"close","system","button"}){
            int requests=0,opens=0,forwarded=0;
            using(var window=new HomePanel(Screen.PrimaryScreen,_=>forwarded++,()=>"{}",()=>opens++,()=>requests++)){
                if(minimized)window.WindowState=FormWindowState.Minimized;
                var handle=window.Handle;
                Assert(!IsWindowVisible(handle)&&window.Text=="Goster Home Wallpaper","Incorrect or visible owner");
                if(command=="system")SendMessage(handle,0x112,new IntPtr(0xf060),IntPtr.Zero);
                else if(command=="close")SendMessage(handle,0x10,IntPtr.Zero,IntPtr.Zero);
                else window.MessageFromSettings("exit");
                Assert(requests==1&&!window.IsDisposed,"Expected one supervised exit for "+command);
                SendMessage(handle,0x10,IntPtr.Zero,IntPtr.Zero);
                window.MessageFromSettings("exit");
                Application.DoEvents();
                Assert(requests==1&&forwarded==0&&opens==0&&!IsWindowVisible(handle),"A duplicate close reopened the window");
            }
            Assert(requests==1,"Disposal sent another exit");
        }
        int stopped=0,shown=0,sent=0,released=0;
        using(var panel=new HomePanel(Screen.PrimaryScreen,_=>sent++,()=>"{}",()=>shown++,()=>stopped++)){
            panel.ViewReleased+=()=>released++;
            var handle=panel.Handle;
            panel.MessageFromSettings("close");
            Assert(released==1&&!panel.IsDisposed&&stopped==0,"Done is not Exit");
            panel.MessageFromSettings("{\"op\":\"exit\"}");
            Assert(sent==1&&stopped==0,"A web request triggered Exit");
            // A queued taskbar restore must expire when Done wins the race.
            panel.WindowState=FormWindowState.Normal;
            panel.Width+=1;
            panel.Dismiss();
            Application.DoEvents();
            Assert(shown==0&&stopped==0,"An old taskbar restore reopened Settings");
            panel.WindowState=FormWindowState.Normal;
            panel.Width+=1;
            Application.DoEvents();
            Assert(shown==1&&stopped==0,"An intentional restore should open Settings once");
            Assert(!IsWindowVisible(handle),"Test panel must stay hidden");
        }
        Assert(stopped==0,"A host teardown must not request Exit");
        Console.WriteLine("Hidden Windows taskbar owner passed direct close, system close, Settings exit, Done, repeated messages and disposal.");
        return 0;
    }
}
