// Attach the wallpaper's existing AppUserModelID to its own Start shortcut.
// This lets Explorer associate the versioned renderer with a stable launcher.
// Never open the user's pinned-item store or modify other applications.
using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;

public static class HomeShortcut {
    const string WallpaperId="StefanGoster.GosterHome";
    [ComImport,Guid("00021401-0000-0000-C000-000000000046")]
    class ShellLink {}
    [StructLayout(LayoutKind.Sequential,Pack=4)]
    struct PropertyKey {public Guid format;public uint id;}
    [StructLayout(LayoutKind.Explicit,Size=24)]
    struct PropVariant {
        [FieldOffset(0)]public ushort type;
        [FieldOffset(8)]public IntPtr text;
    }
    [ComImport,Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore {
        void GetCount(out uint count);
        void GetAt(uint index,out PropertyKey key);
        void GetValue(ref PropertyKey key,out PropVariant value);
        void SetValue(ref PropertyKey key,ref PropVariant value);
        void Commit();
    }
    [DllImport("ole32.dll")]static extern int PropVariantClear(ref PropVariant value);
    public static bool Wallpaper(string path,bool assign){
        if((!String.Equals(Path.GetFileName(path),"Goster Home Wallpaper.lnk",StringComparison.OrdinalIgnoreCase)
           &&!String.Equals(Path.GetFileName(path),"Goster Home.lnk",StringComparison.OrdinalIgnoreCase))
            ||(File.GetAttributes(path)&(FileAttributes.ReparsePoint|FileAttributes.Directory))!=0)
            throw new InvalidOperationException("Expected a regular wallpaper shortcut.");
        object link=new ShellLink();
        try{
            var file=(IPersistFile)link;
            file.Load(path,assign?2:0);
            var properties=(IPropertyStore)link;
            var key=new PropertyKey{format=new Guid("9F4C2855-9F79-4B39-A8D0-E1D42DE1D5F3"),id=5};
            PropVariant value;
            properties.GetValue(ref key,out value);
            try{
                if(value.type==31&&Marshal.PtrToStringUni(value.text)==WallpaperId)return true;
                if(value.type!=0)throw new InvalidOperationException("Preserved a different application ID.");
            }finally{PropVariantClear(ref value);}
            if(!assign)return false;
            value=new PropVariant{type=31,text=Marshal.StringToCoTaskMemUni(WallpaperId)};
            try{
                properties.SetValue(ref key,ref value);
                properties.Commit();
                file.Save(path,true);
                return true;
            }finally{PropVariantClear(ref value);}
        }finally{Marshal.ReleaseComObject(link);}
    }
}
