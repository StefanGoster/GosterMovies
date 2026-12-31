// Synthetic rectangles and window styles only. Do not move the real
// cursor, manipulate other windows, or launch a desktop application.
using System;
using System.Drawing;

internal static class ScreenLayoutTest {
    static void Assert(bool ok){if(!ok)throw new InvalidOperationException();}
    public static int Main(){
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
        Console.WriteLine("Overlay, maximized browser, fullscreen, portrait and edge bounds passed.");
        return 0;
    }
}
