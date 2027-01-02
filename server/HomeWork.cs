// A session-only power request. The existing signed-in desktop owns the pipe.
// EOF releases the request even if the renderer or the supervising host dies.
// No power scheme, screen saver path, timeout or unlock preference is written.
using System;
using System.IO;
using System.Runtime.InteropServices;

internal static class HomeWork {
    const uint Continuous=0x80000000,Display=2,SystemAwake=1;
    [DllImport("kernel32.dll")] static extern uint SetThreadExecutionState(uint flags);
    [DllImport("user32.dll",EntryPoint="SystemParametersInfoW",ExactSpelling=true)]
    static extern bool Read(uint action,uint param,out int value,uint flags);
    [DllImport("user32.dll",EntryPoint="SystemParametersInfoW",ExactSpelling=true)]
    static extern bool Set(uint action,uint param,IntPtr value,uint flags);
    static int Active(){
        int value;
        return Read(0x10,0,out value,0)?(value==0?0:1):-1;
    }
    static bool Toggle(bool enabled){
        // SPI_SETSCREENSAVEACTIVE with flags 0 changes the current session only.
        return Set(0x11,enabled?1u:0u,IntPtr.Zero,0)&&Active()==(enabled?1:0);
    }
    internal static int Run(TextReader input,TextWriter output){
        return Hold(input,output,Active,Toggle,flags=>SetThreadExecutionState(flags)!=0);
    }
    internal static int Hold(TextReader input,TextWriter output,Func<int> saver,Func<bool,bool> toggle,Func<uint,bool> power){
        if(input.ReadLine()!="awake")return 1;
        int initial=saver();
        if(initial<0||!power(Continuous|Display|SystemAwake))return 2;
        bool restore=false,success=false;
        try{
            if(initial==1){
                restore=true;
                if(!toggle(false)||saver()!=0)return 3;
            }
            output.WriteLine(initial==1?"awake-saver":"awake");
            output.Flush();
            // One blocking read, no polling, fake input, or wake on manual sleep.
            input.ReadLine();
            success=true;
        }catch(IOException){}
        finally{
            try{
                if(restore&&saver()!=1){
                    bool restored=false;
                    for(int n=0;n<3&&!restored;n++){
                        if(n!=0)System.Threading.Thread.Sleep(80);
                        restored=toggle(true);
                    }
                    success&=restored;
                }
            }finally{success&=power(Continuous);}
        }
        return success?0:4;
    }
}
