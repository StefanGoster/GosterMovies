// Chrome native messaging host. Chrome owns its lifetime. No listener on
// TCP, account token, command line execution, media buffer or listening log.
using System;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;

internal static class MusicPort {
    static readonly object gate=new object();
    static NamedPipeServerStream pipe;
    static string channel;
    static Stream output;

    static byte[] Read(Stream stream, int limit) {
        byte[] header=new byte[4];
        if(!Fill(stream,header))return null;
        int n=BitConverter.ToInt32(header,0);
        if(n<2||n>limit)throw new InvalidDataException();
        var b=new byte[n];
        if(!Fill(stream,b))throw new EndOfStreamException();
        return b;
    }
    static bool Fill(Stream stream, byte[] b) {
        int at=0;
        while(at<b.Length){
            int n=stream.Read(b,at,b.Length-at);
            if(n==0)return false;
            at+=n;
        }
        return true;
    }
    static void Write(Stream stream,byte[] data) {
        var h=BitConverter.GetBytes(data.Length);
        stream.Write(h,0,h.Length);stream.Write(data,0,data.Length);stream.Flush();
    }
    static PipeSecurity Permissions() {
        var user=WindowsIdentity.GetCurrent().User;
        var acl=new PipeSecurity();
        acl.SetOwner(user);
        acl.SetAccessRuleProtection(true,false);
        acl.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid,null),
            PipeAccessRights.FullControl,AccessControlType.Deny));
        acl.AddAccessRule(new PipeAccessRule(user,PipeAccessRights.FullControl,AccessControlType.Allow));
        return acl;
    }
    static void Listen() {
        try{
            var acl=Permissions();
            for(;;){
                using(var desk=new NamedPipeServerStream(channel,PipeDirection.InOut,1,
                    PipeTransmissionMode.Byte,PipeOptions.Asynchronous,4096,65536,acl)){
                    try {
                        desk.WaitForConnection();
                        lock(gate){pipe=desk;}
                        Write(output,Encoding.UTF8.GetBytes("{\"query\":true}"));
                        byte[] message;
                        while((message=Read(desk,240))!=null){
                            var command=Encoding.ASCII.GetString(message);
                            if(!Regex.IsMatch(command,@"\A\{""command"":""(toggle|next|previous)"",""id"":""[a-f0-9-]{36}"",""request"":[0-9]{1,9}\}\z"))
                                break;
                            Write(output,message);
                        }
                    } catch(IOException) {
                        // Closing the wallpaper ends just this connection.
                    } finally {lock(gate){pipe=null;}}
                }
            }
        } catch(Exception){Environment.Exit(1);}
    }

    static int Main(string[] args) {
        try {
            var folder=AppDomain.CurrentDomain.BaseDirectory;
            var json=new JavaScriptSerializer();
            var conf=json.Deserialize<Dictionary<string,string>>(File.ReadAllText(Path.Combine(folder,"bridge.json")));
            if(args.Length<1||args[0]!=conf["origin"]||!Regex.IsMatch(args[0],@"\Achrome-extension://[a-p]{32}/\z"))return 2;
            channel=conf["channel"];
            if(!Regex.IsMatch(channel,@"\AGosterHome\.Music\.[a-f0-9]{48}\z"))return 2;
            output=Console.OpenStandardOutput();
            var worker=new Thread(Listen){IsBackground=true};worker.Start();
            using(var input=Console.OpenStandardInput()) {
                byte[] message;
                while((message=Read(input,205000))!=null) {
                    NamedPipeServerStream desk;
                    lock(gate){desk=pipe;}
                    if(desk==null||!desk.IsConnected)continue;
                    try {Write(desk,message);}catch(IOException){}catch(ObjectDisposedException){}
                }
            }
            return 0;
        } catch(Exception){return 1;}
    }
}
