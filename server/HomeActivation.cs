using System;
using System.Threading;
using System.Windows.Forms;

// The sign-in host owns the renderer. Start only signals "show controls"
// in this Windows session. This event carries no commands, paths or URLs.
internal sealed class HomeActivation : IDisposable {
    internal const string Name=@"Local\StefanGoster.Home.Show.V1";
    internal const string Windows=@"Local\StefanGoster.Home.Windows.V1";
    readonly EventWaitHandle signal;
    readonly RegisteredWaitHandle registered;
    volatile bool finished;
    internal HomeActivation(Control ui,Action activate,string name=Name){
        signal=new EventWaitHandle(false,EventResetMode.AutoReset,name);
        registered=ThreadPool.RegisterWaitForSingleObject(signal,(o,t)=>{
            if(finished||t)return;
            try{ui.BeginInvoke((Action)(()=>{if(!finished)activate();}));}
            catch(InvalidOperationException){}
        },null,Timeout.Infinite,false);
    }
    internal static bool Show(string name=Name){
        try{
            using(var e=EventWaitHandle.OpenExisting(name,
                System.Security.AccessControl.EventWaitHandleRights.Modify))return e.Set();
        }catch(WaitHandleCannotBeOpenedException){return false;}
    }
    public void Dispose(){
        if(finished)return;
        finished=true;registered.Unregister(null);signal.Dispose();
    }
}
