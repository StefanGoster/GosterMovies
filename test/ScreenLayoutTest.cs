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
            Assert(!quit);items[6].PerformClick();Assert(quit);
        }
        using(var single=new HomeTray(s=>page=s,false,delegate{},delegate{})){
            Assert(single.Commands.Items.Count==6);
            single.Commands.Items[1].PerformClick();Assert(page=="apps");
        }
    }
    [STAThread] public static int Main(){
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
        Console.WriteLine("Tray controls, icon sizes, overlay, dock occlusion and races, maximized browser, fullscreen, portrait, edge bounds and clip seeks passed.");
        return 0;
    }
}
