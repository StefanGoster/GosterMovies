// Shared by the native displays. Time is a trip duration, never a clock
// of viewing history. No updates are broadcast on ordinary animation frames.
using System;
using System.IO;
using System.Globalization;
using System.Drawing;
using System.Drawing.Imaging;

internal sealed class HomeTrain {
    readonly bool[] rides,still;
    long latest=-1;
    double position,offset,skip,lastSkip=-10;
    bool running,slow;
    internal HomeTrain(int count){rides=new bool[count];still=new bool[count];}
    internal double Time {get{return position;}}
    internal double Phase {get{return position+offset;}}
    // A ticket advances the timetable. Keep the previous landscape's
    // distance on both displays until the incoming tunnel covers it.
    internal double Skip {get{return position-lastSkip<=5?skip:0;}}
    internal bool Moving {get{return running;}}
    internal bool Slow {get{return slow;}}
    internal bool Riding(int i){return i>=0&&i<rides.Length&&rides[i];}
    internal bool Update(long ticks,string[] modes){
        bool gap=running&&latest>=0&&ticks-latest>=1500;
        if(running&&latest>=0&&ticks>latest&&!gap)
            position+=(ticks-latest)*(slow?.00032:.001);
        latest=ticks;
        bool active=false;
        for(int i=0;i<rides.Length;i++)active|=rides[i]&&!still[i]&&modes[i]=="";
        if(active==running)return gap;
        running=active;
        return true;
    }
    internal bool Action(int i,string message){
        if(i<0||i>=rides.Length)return false;
        if(message=="on"||message=="off"||message=="still"){
            rides[i]=message!="off";
            still[i]=message=="still";
            return true;
        }
        if(i!=0||!rides[i])return false;
        if(message=="pace"){slow=!slow;return true;}
        var data=message.Split(',');
        int n;
        if(data.Length!=2||!Int32.TryParse(data[1],NumberStyles.None,CultureInfo.InvariantCulture,out n))return false;
        if(data[0]=="next"&&n<=288000&&position-lastSkip>6.9){
            skip=n*.001;offset+=skip;
            lastSkip=position;
            slow=false;
        }else if(data[0]=="start"&&n<=3456000){
            offset=n*.001-position;skip=0;lastSkip=-10;
        }else return false;
        return true;
    }
    internal object Packet(){
        return new{type="rail",time=position,shift=offset,skip=Skip,skippedAt=lastSkip,active=running,slow=slow,
            sent=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()};
    }
}

// The camera hands off a single rendered landscape only on the user's Save
// action. The native receiver chooses the folder and name. The renderer
// cannot choose a path or overwrite a picture. Never use a desktop capture.
internal static class TrainPrint {
    internal static bool SavePacket(string folder,string packet,DateTime now,System.Collections.Generic.IDictionary<string,string> credits){
        if(String.IsNullOrEmpty(packet)||packet.Length>5600017||credits==null)return false;
        int end=packet.IndexOf(':');
        string credit;
        if(end<3||end>16||!credits.TryGetValue(packet.Substring(0,end),out credit)
            ||String.IsNullOrEmpty(credit)||credit.Length>2400)return false;
        return Save(folder,packet.Substring(end+1),now,credit);
    }
    internal static bool Save(string folder,string picture,DateTime now,string credit=null){
        if(String.IsNullOrEmpty(folder)||!Directory.Exists(folder)||String.IsNullOrEmpty(picture)
           ||picture.Length>5600000||picture.Length<100||picture.Length%4!=0)return false;
        try{
            var data=Convert.FromBase64String(picture);
            if(data.Length<100||data[0]!=255||data[1]!=216||data[2]!=255||data[data.Length-2]!=255||data[data.Length-1]!=217)return false;
            var dir=Path.Combine(folder,"Goster Home");
            using(var ms=new MemoryStream(data,false))
            using(var image=Image.FromStream(ms,false,true)){
                if(image.Width!=2560||image.Height!=1440||image.RawFormat.Guid!=ImageFormat.Jpeg.Guid)return false;
                using(var result=new Bitmap(image)){
                    using(var clean=new MemoryStream()){
                        var encoder=Array.Find(ImageCodecInfo.GetImageEncoders(),c=>c.FormatID==ImageFormat.Jpeg.Guid);
                        if(encoder==null)return false;
                        using(var options=new EncoderParameters(1)){
                            options.Param[0]=new EncoderParameter(System.Drawing.Imaging.Encoder.Quality,96L);
                            result.Save(clean,encoder,options);
                        }
                        if(!Directory.Exists(dir))Directory.CreateDirectory(dir);
                        if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)return false;
                        string name=now.ToString("'Goster Home 'yyyy-MM-dd' 'HH-mm-ss-fff'.jpg'",CultureInfo.InvariantCulture);
                        using(var file=new FileStream(Path.Combine(dir,name),FileMode.CreateNew,FileAccess.Write,FileShare.None)){
                            // Re-encoding above discards all input metadata. Insert just
                            // the trusted local source credit as a UTF-8 JPEG comment,
                            // following the optional JFIF header.
                            if(credit!=null){
                                var bytes=System.Text.Encoding.UTF8.GetBytes(credit);
                                var jpeg=clean.GetBuffer();
                                int offset=jpeg[2]==255&&jpeg[3]==224?4+jpeg[4]*256+jpeg[5]:2;
                                file.Write(jpeg,0,offset);
                                file.WriteByte(255);file.WriteByte(254);
                                file.WriteByte((byte)((bytes.Length+2)>>8));file.WriteByte((byte)(bytes.Length+2));
                                file.Write(bytes,0,bytes.Length);
                                clean.Position=offset;
                            }else clean.Position=0;
                            clean.CopyTo(file);
                        }
                    }
                }
            }
            return true;
        }catch{return false;}
    }
}
