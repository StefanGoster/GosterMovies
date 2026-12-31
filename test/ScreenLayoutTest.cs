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
    public static int Main(){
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
        Console.WriteLine("Overlay, maximized browser, fullscreen, portrait, edge bounds and bounded clip seeks passed.");
        return 0;
    }
}
