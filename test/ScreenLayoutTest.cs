// Synthetic rectangles, window styles and clip bytes. Do not move the real
// cursor, manipulate other windows, or launch a desktop application.
using System;
using System.Drawing;
using System.IO;

internal static class ScreenLayoutTest {
    static void Assert(bool ok){if(!ok)throw new InvalidOperationException();}
    static void ClipCheck(){
        long a,b;
        Assert(LoopFile.Range("",11,out a,out b)&&a==0&&b==10);
        Assert(LoopFile.Range("bytes=2-",11,out a,out b)&&a==2&&b==10);
        Assert(LoopFile.Range("bytes=3-8",11,out a,out b)&&a==3&&b==8);
        Assert(LoopFile.Range("bytes=3-400",11,out a,out b)&&a==3&&b==10);
        Assert(LoopFile.Range("bytes=-5",11,out a,out b)&&a==6&&b==10);
        Assert(LoopFile.Range("bytes=-50",11,out a,out b)&&a==0&&b==10);
        Assert(LoopFile.Range("bytes=4999999999-",5000000000L,out a,out b)&&a==4999999999L&&a==b);
        foreach(string s in new[]{"bytes=4-2","bytes=11-","bytes=1-2,4-5","bytes=-0","bytes=-",
            "bytes=a-b","bytes=2","bytes= 8-","bytes=10000000000000000000000000-","offset=1-2"})
            Assert(!LoopFile.Range(s,11,out a,out b));
        Assert(!LoopFile.Range("",0,out a,out b));
        string path=Path.GetTempFileName();
        try{
            File.WriteAllBytes(path,new byte[]{99,98,5,6,7,8,97,96});
            using(var clip=new LoopFile(path,2,5)){
                Assert(clip.Length==4&&clip.Position==0&&clip.ReadByte()==5);
                Assert(clip.Seek(-1,SeekOrigin.End)==3&&clip.ReadByte()==8);
                Assert(clip.ReadByte()==-1&&clip.Position==4);
                Assert(clip.Seek(-3,SeekOrigin.Current)==1);
                var dst=new byte[10];
                Assert(clip.Read(dst,2,8)==3&&dst[2]==6&&dst[4]==8&&dst[5]==0);
                foreach(long pos in new long[]{-1,5,long.MaxValue}){
                    try{clip.Position=pos;Assert(false);}catch(IOException){}
                    Assert(clip.Position==4);
                }
            }
            try{using(var bad=new LoopFile(path,1,8)){Assert(false);}}catch(IOException){}
        }finally{File.Delete(path);}
    }
    static void TestMenu(){
        string page="";bool quit=false,pause=false;
        foreach(int size in new[]{16,24,32,48}){
            using(var icon=HomeTray.Artwork(size))Assert(icon.Width==size&&icon.Height==size);
        }
        // Exercise the native entries in memory. No tray icon is registered.
        using(var tray=new HomeTray(s=>page=s,true,delegate{pause=!pause;},delegate{quit=true;})){
            var items=tray.Commands.Items;
            Assert(!tray.Registered&&items.Count==7);
            items[0].PerformClick();Assert(page=="wide");
            items[1].PerformClick();Assert(page=="seat");
            items[2].PerformClick();Assert(page=="apps");
            items[4].PerformClick();tray.Paused(pause);Assert(pause&&items[4].Text=="Resume wallpaper");
            items[4].PerformClick();tray.Paused(pause);Assert(!pause&&items[4].Text=="Pause wallpaper");
            Assert(!quit&&items[6].Text=="Exit Goster Home");items[6].PerformClick();Assert(quit);
        }
        bool restore=false;
        using(var unified=new HomeTray(s=>page=s,false,delegate{},delegate{},"00000000",s=>page=s,()=>restore=true)){
            var actions=unified.Commands.Items;
            var shelf=(System.Windows.Forms.ToolStripMenuItem)actions[0];
            var expected=new[]{"desk","movies","games","music"};
            for(int i=0;i<expected.Length;i++){shelf.DropDownItems[i].PerformClick();Assert(page==expected[i]);}
            Assert(!restore);actions[actions.Count-2].PerformClick();Assert(restore);
        }
        using(var single=new HomeTray(s=>page=s,false,delegate{},delegate{})){
            Assert(single.Commands.Items.Count==6);
            single.Commands.Items[1].PerformClick();Assert(page=="apps");
        }
    }
    static void TestRail(){
        var ride=new HomeTrain(2);
        var modes=new[]{"","hidden"};
        Assert(!ride.Update(0,modes)&&!ride.Moving);
        Assert(ride.Action(0,"on")&&ride.Update(0,modes)&&ride.Moving);
        ride.Update(1000,modes);Assert(ride.Time==1);
        Assert(ride.Action(1,"on")&&!ride.Action(1,"pace")&&!ride.Action(1,"next,91000"));
        modes=new[]{"hidden",""};ride.Update(1400,modes);Assert(ride.Moving);
        modes[1]="hidden";Assert(ride.Update(1800,modes)&&!ride.Moving);
        double stop=ride.Time;
        ride.Update(2800,modes);Assert(ride.Time==stop);
        modes[0]="";ride.Update(3600,modes);
        Assert(ride.Action(0,"pace")&&ride.Slow);
        ride.Update(4600,modes);Assert(Math.Abs(ride.Time-stop-.32)<1e-6);
        Assert(!ride.Action(0,"next,-1")&&!ride.Action(0,"next,300000"));
        Assert(ride.Action(0,"next,18000")&&!ride.Slow&&ride.Skip==18);
        Assert(!ride.Action(0,"next,18000")&&Math.Abs(ride.Phase-ride.Time-18)<1e-6);
        Assert(ride.Action(0,"start,24000")&&ride.Phase==24&&ride.Skip==0);
        modes[0]="movie";ride.Update(4800,modes);Assert(!ride.Moving);
        Assert(ride.Action(0,"still")&&ride.Riding(0));
        modes[0]="";Assert(!ride.Update(4900,modes)&&!ride.Moving);
        Assert(ride.Action(0,"on")&&ride.Update(5000,modes)&&ride.Moving);
        var beforeSleep=ride.Time;
        Assert(ride.Update(30000,modes)&&ride.Time==beforeSleep);
        Assert(ride.Action(0,"off")&&ride.Update(30100,modes)&&!ride.Riding(0));
        var display=new Rectangle(-1080,-50,1080,1920);
        var regions=DesktopControl.Regions(display,"0,0,101,60;301,220,35,76");
        Assert(regions.Length==2&&regions[0].X==-1080&&regions[1].Y==170);
        foreach(string s in new[]{"","0,0,0,2","1,1,8,8;2,4,3,-1","0,0,5,5;2,0,1080,1","1,1,2147483647,1"})
            Assert(DesktopControl.Regions(display,s).Length==0);
    }
    static void TestPrint(){
        string temp=Path.Combine(Path.GetTempPath(),Guid.NewGuid().ToString());
        Directory.CreateDirectory(temp);
        string folder=Path.Combine(temp,"Goster Home");
        try{
            DateTime stamp=new DateTime(2020,1,3,4,28,33);
            Assert(!TrainPrint.Save(temp,"",stamp));
            Assert(!TrainPrint.Save(temp,new string('a',140),stamp));
            foreach(int side in new[]{256,2560})using(var image=new Bitmap(side,1440))
            using(var encoded=new MemoryStream()){
                using(var a=Graphics.FromImage(image)){a.Clear(Color.Sienna);}
                image.Save(encoded,System.Drawing.Imaging.ImageFormat.Jpeg);
                var data=Convert.ToBase64String(encoded.ToArray());
                var credits=new System.Collections.Generic.Dictionary<string,string>{{"test","Place · Søl. Test credit."}};
                Assert(!TrainPrint.SavePacket(temp,"../bad:"+data,stamp,credits));
                Assert(!TrainPrint.SavePacket(temp,"test::"+data,stamp,credits));
                Assert(TrainPrint.SavePacket(temp,"test:"+data,stamp,credits)==(side==2560));
                Assert(!TrainPrint.Save(temp,data,stamp));
            }
            var files=Directory.GetFiles(folder);
            Assert(files.Length==1&&Path.GetFileName(files[0])=="Goster Home 2020-01-03 04-28-33-000.jpg");
            Assert(System.Text.Encoding.UTF8.GetString(File.ReadAllBytes(files[0])).Contains("Place · Søl. Test credit."));
            using(var img=new Bitmap(files[0]))Assert(img.Width==2560&&img.Height==1440);
        }finally{Directory.Delete(temp,true);}
    }
    static bool SecondProcess(string suffix){
        var info=new System.Diagnostics.ProcessStartInfo(
            System.Reflection.Assembly.GetExecutingAssembly().Location,suffix);
        info.UseShellExecute=false;info.CreateNoWindow=true;
        using(var proc=System.Diagnostics.Process.Start(info)){
            Assert(proc.WaitForExit(5000));
            Assert(proc.ExitCode==0||proc.ExitCode==42);
            return proc.ExitCode==0;
        }
    }
    static void TestDesktopLease(){
        Assert(DesktopLease.Live("desktop"));
        foreach(string mode in new[]{null,"","preview","probe","DESKTOP","desk"})
            Assert(!DesktopLease.Live(mode));
        string id=Guid.NewGuid().ToString();
        string name=@"Local\GosterHome.Fixture."+id;
        using(var first=DesktopLease.Acquire(name)){
            Assert(first!=null);
            Assert(!SecondProcess(id));
            using(var other=DesktopLease.Acquire(name)){Assert(other==null);}
            using(var again=DesktopLease.Acquire(name)){Assert(again==null);}
        }
        Assert(SecondProcess(id));
        using(var restarted=DesktopLease.Acquire(name)){Assert(restarted!=null);}
    }
    [STAThread] public static int Main(string[] args){
        if(args.Length==1){
            var handle=DesktopLease.Acquire(@"Local\GosterHome.Fixture."+Guid.Parse(args[0]));
            if(handle==null)return 42;
            // No Dispose. Even an unclean shutdown must relinquish ownership.
            GC.KeepAlive(handle);
            return 0;
        }
        TestDesktopLease();
        TestRail();TestPrint();
        TestMenu();
        ClipCheck();
        var main=new Rectangle(0,0,3840,2160);
        var left=new Rectangle(-1080,91,1080,1920);
        Assert(ShellLayer.Overlay(0x08080080));
        Assert(ShellLayer.Overlay(0x08080020));
        Assert(!ShellLayer.Overlay(0x00240100));
        Assert(!ShellLayer.Overlay(0x00080000));
        Assert(!ShellLayer.Fullscreen(main,main,true));
        Assert(!ShellLayer.Fullscreen(main,left,false));
        Assert(ShellLayer.Fullscreen(left,left,false));
        Assert(ShellLayer.Fullscreen(main,main,false));
        Assert(!ShellLayer.Fullscreen(main,left,true));
        Assert(!ShellLayer.Fullscreen(left,main,false));
        Assert(HomeDock.Edge(-580-left.Left,91-left.Top,left.Width,left.Height)==1);
        Assert(HomeDock.Edge(10,2,1080,1920)==1);
        Assert(MusicCaption.Title("A title | YouTube Music - Google Chrome")=="A title");
        Assert(MusicCaption.Title("A — B - YouTube Music")=="A — B");
        Assert(MusicCaption.Title("Other tab - Google Chrome")==null);
        Assert(MusicCaption.Title("YouTube Music - Google Chrome")==null);
        Assert(MusicCaption.Title("https://example.invalid | YouTube Music")==null);
        Assert(MusicCaption.Title("Other tab | YouTube Music - Private")==null);
        Assert(MusicCaption.Title(new string('a',245)+" - YouTube Music")==null);
        Assert(HomeDock.BinTarget(false,"[RecycleBin]",false));
        Assert(!HomeDock.BinTarget(true,"[RecycleBin]",false));
        Assert(!HomeDock.BinTarget(false,"[RecycleBin]",true));
        Assert(!HomeDock.BinTarget(false,@"C:\Test\RecycleBin",false));
        // Cancel, ordinary open, empty bin, and request. Neither callback
        // opens Explorer or empties the actual user's Recycle Bin.
        int requests=0,opened=0;
        using(var bin=HomeDock.BinCommands(true,()=>opened++,()=>requests++)){
            bin.Close();Assert(opened==0&&requests==0);
            bin.Items[0].PerformClick();Assert(opened==1&&requests==0);
            bin.Items[2].PerformClick();Assert(requests==1);
        }
        using(var empty=HomeDock.BinCommands(false,()=>opened++,()=>requests++)){
            Assert(!empty.Items[2].Enabled);
            empty.Items[2].PerformClick();Assert(requests==1&&opened==1);
        }
        Assert(HomeDock.Edge(10,10,1080,1920)==0);
        Assert(HomeDock.Edge(-1,0,1080,1920)==0);
        Assert(HomeDock.Edge(1080,0,1080,1920)==0);
        var strip=new Rectangle(left.Left,left.Top,left.Width,180);
        int probes=0;
        var window=main;
        var gate=new DockClearance(delegate{probes++;return !strip.IntersectsWith(window);});
        Assert(!gate.Check(0,false,false)&&probes==0); // pointer on another window
        Assert(gate.Check(1,true,false)&&gate.Check(20,true,false)&&probes==1);
        window=new Rectangle(-2,strip.Bottom-1,450,500);
        Assert(!gate.Check(30,true,true)); // reveal or click races a one-pixel overlap
        window=left;
        Assert(!gate.Check(100,true,false)&&!gate.Check(160,true,false));
        window=new Rectangle(-992,strip.Bottom,745,690);
        Assert(gate.Check(260,true,false)); // lower half of the portrait is occupied
        window=left;
        Assert(!gate.Check(309,true,false)); // hide after a window arrives
        Assert(!gate.Check(310,false,true));
        window=main;
        Assert(gate.Check(312,true,false)); // re-arm on an exposed edge without a click
        var screen=new Rectangle(0,0,3840,2160);
        Assert(ShellLayer.TrayHeight(screen,screen,new Rectangle(0,2158,3840,72))==72);
        Assert(ShellLayer.TrayHeight(screen,new Rectangle(0,0,3840,2088),Rectangle.Empty)==72);
        Assert(HomeDock.TaskBand(820,187,1767,217,93));
        Assert(!HomeDock.TaskBand(820,217,1767,217,93));
        Assert(!HomeDock.TaskBand(820,298,1767,217,93));
        Assert(!HomeDock.TaskBand(5,198,1767,217,93));
        Console.WriteLine("Cross-process desktop lease, paired travel, private photo, tray controls, icon sizes, overlay, dock occlusion and races, maximized browser, fullscreen, portrait, edge bounds and clip seeks passed.");
        return 0;
    }
}
