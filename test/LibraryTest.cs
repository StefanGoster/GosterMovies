// A real WebView2 and a private profile. Fulfill every request inside the
// test. No connection to the installed host, taskbar, or desktop lease.
using System;
using System.Text;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.IO;
using Microsoft.Web.WebView2.Core;

internal sealed partial class HomeLibrary {
    int requests;
    protected override bool ShowWithoutActivation {get{return true;}}
    partial void TestSurface(CoreWebView2Environment env,CoreWebView2 page){
        page.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
        page.WebResourceRequested+=(s,e)=>{
            bool home=Within(e.Request.Uri);
            if(home)requests++;
            byte[] body=Encoding.UTF8.GetBytes(home?"<!doctype html><meta charset=utf-8><title>Fixture</title><dialog id='gosterHome'></dialog><dialog id='player'></dialog>":"");
            e.Response=env.CreateWebResourceResponse(new MemoryStream(body),home?200:404,home?"OK":"Not found","Content-Type: text/html\r\nCache-Control: no-store");
        };
    }
    static void Check(bool valid,string info){if(!valid)throw new Exception(info);}
    static async Task WaitFor(Func<bool> ready){
        for(int i=0;i<140;i++){if(ready())return;await Task.Delay(50);}
        throw new Exception("Timed out waiting for the private library fixture.");
    }
    internal static async Task Test(string profile){
        string game=new string('a',64);
        Check(Route("music",null)==Site+"#desktop/music"&&Route("movies","imdb-tt1234567")==Site+"#title=imdb-tt1234567","Title route");
        Check(Route("desk",null)==Site+"#desktop"&&Route("games",game)==Site+"#desktop/games/"+game,"Game route");
        foreach(string path in new[]{"","..","x\n","-test","%2e","file:///tmp","http://example.invalid","/movies","#title=some-id","abc?x=1",new string('x',122)})
            Check(Route("movies",path)==null&&Route("games",path)==null&&Route("desk",path)==null&&!Within(path),"Untrusted route");
        Check(!Within(Site+"api/desktop")&&!Within("http://127.0.0.1:8080.evil.invalid/")&&!Within(null),"Top level policy");
        var userInfo=new UriBuilder("https://youtube.com/"){UserName="fixture"};
        Check(!External("https://music.youtube.com/",false)&&!External("https://youtube.com.fake.invalid/",true)&&
            !External(userInfo.Uri.AbsoluteUri,true)&&!External("file:///x",true)&&External("https://music.youtube.com/",true),"External link policy");
        var env=await CoreWebView2Environment.CreateAsync(null,profile,null);
        using(var lib=new HomeLibrary(Screen.PrimaryScreen)){
            lib.ShowInTaskbar=false;lib.Opacity=0;
            await lib.Open(env,"invalid",null);
            Check(!lib.IsHandleCreated,"Rejected route created a window");
            var a=lib.Open(env,"desk",null);
            await lib.Open(env,"music",null);await a;
            await WaitFor(()=>lib.loaded&&lib.view.CoreWebView2.Source==Site+"#desktop/music");
            var handle=lib.Handle;var web=lib.view.CoreWebView2;
            Check(!web.Settings.IsWebMessageEnabled&&!web.Settings.AreHostObjectsAllowed,"Unexpected native access");
            Check(await web.ExecuteScriptAsync("document.title")=="\"Fixture\"","Bad document");
            await lib.Open(env,"games",game);
            await WaitFor(()=>web.Source==Site+"#desktop/games/"+game);
            await lib.Open(env,"movies",null);
            await WaitFor(()=>web.Source==Site+"#desktop/movies");
            Check(handle==lib.Handle&&lib.requests==1,"A section created another library");
            await web.ExecuteScriptAsync("document.getElementById('player').showModal()");
            await lib.Open(env,"movies","abc");
            Check(web.Source==Site+"#desktop/movies"&&lib.notice.Visible,"Changed during playback");
            await web.ExecuteScriptAsync("document.getElementById('player').close()");
            await lib.Open(env,"movies","abc");
            await WaitFor(()=>web.Source==Site+"#title=abc");
            await web.ExecuteScriptAsync("window.routed=0;window.addEventListener('hashchange',()=>window.routed++)");
            await lib.Open(env,"movies","abc");
            Check(await web.ExecuteScriptAsync("window.routed")=="1"&&lib.requests==1,"Reopen current title without a reload");
            await web.ExecuteScriptAsync("document.getElementById('player').showModal()");
            await lib.Open(env,"movies","abc");
            Check(await web.ExecuteScriptAsync("window.routed")=="1"&&lib.notice.Visible,"Repeat request interrupted playback");
            await web.ExecuteScriptAsync("document.getElementById('player').close()");
            lib.Immersive(true);
            Check(lib.FormBorderStyle==FormBorderStyle.None,"Full screen chrome");
            lib.Immersive(false);
            Check(lib.FormBorderStyle==FormBorderStyle.Sizable,"Full screen restore");
            lib.Close();
            Check(lib.IsDisposed&&lib.view==null,"Library retained a view");
        }
        Console.WriteLine("One native window reused for three routes. Testing early close.");
        using(var later=new HomeLibrary(Screen.PrimaryScreen)){
            later.ShowInTaskbar=false;later.Opacity=0;
            Task pending=later.Open(env,"desk",null);later.Close();await pending;
            Check(later.view==null&&later.IsDisposed,"Late creation after close");
        }
        Console.WriteLine("One native library, section routing, fullscreen restore, protected dialogs, and close during startup passed.");
    }
    internal static int RunTests(string dir){
        Exception problem=null;
        using(var owner=new Control()){
            owner.CreateControl();
            owner.BeginInvoke((Action)(async()=>{
                try{await Test(dir);}catch(Exception e){problem=e;}finally{Application.ExitThread();}
            }));
            Application.Run();
        }
        if(problem!=null){Console.Error.WriteLine(problem);return 2;}
        return 0;
    }
}
