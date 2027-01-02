// Standalone fixture. Never opens the Windows Start key.
using System;
using System.IO;
using Microsoft.Win32;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using System.Linq;
internal static class WindowsSectionsTest {
    static void Check(bool ok){if(!ok)throw new Exception("Fixture mismatch");}
    static Dictionary<string,object> Values(object x){
        var serializer=new JavaScriptSerializer();
        return serializer.Deserialize<Dictionary<string,object>>(serializer.Serialize(x));
    }
    public static int Main(){
        // Only in-memory values stand in for the protected user rule.
        var marker=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"receipt.json");
        int machine=-1,user=-1,writes=0;
        Action<bool> change=hide=>HomeSettings.ChangeRule(marker,hide,()=>machine,()=>user,
            add=>{writes++;user=add?1:-1;});
        Check(HomeSettings.RuleState(1,-1,marker)=="hidden");
        Check(HomeSettings.RuleState(0,-1,marker)=="managed");
        Check(HomeSettings.RuleState(-1,-1,marker)=="free");
        Check(HomeSettings.RuleState(-1,1,marker)=="hidden");
        bool blocked=false;
        try{HomeSettings.ChangeRule(marker,true,()=>machine,()=>user,add=>{throw new OperationCanceledException();});}
        catch(OperationCanceledException){blocked=true;}
        Check(blocked&&!File.Exists(marker));
        change(true);
        Check(user==1&&writes==1&&HomeSettings.RuleState(machine,user,marker)=="owned");
        var receipt=File.ReadAllBytes(marker);
        machine=1;blocked=false;
        try{change(false);}catch(InvalidOperationException){blocked=true;}
        Check(blocked&&user==1&&writes==1);
        machine=-1;File.WriteAllText(marker,"{}");blocked=false;
        try{change(false);}catch(InvalidOperationException){blocked=true;}
        Check(blocked&&user==1&&writes==1&&File.Exists(marker));
        File.WriteAllBytes(marker,receipt);blocked=false;
        try{HomeSettings.ChangeRule(marker,false,()=>machine,()=>user,add=>{throw new OperationCanceledException();});}
        catch(OperationCanceledException){blocked=true;}
        Check(blocked&&user==1&&writes==1&&File.Exists(marker));
        user=-1; // Windows removed the value, leaving the original receipt.
        Check(HomeSettings.RuleState(machine,user,marker)=="free");
        machine=0;Check(HomeSettings.RuleState(machine,user,marker)=="managed");machine=-1;
        change(true);Check(user==1&&writes==2&&File.ReadAllBytes(marker).SequenceEqual(receipt));
        change(false);Check(user==-1&&writes==3&&!File.Exists(marker));
        var name=@"Software\GosterHomeTest-"+Guid.NewGuid().ToString("N");
        var path=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"saved.json");
        using(var exists=Registry.CurrentUser.OpenSubKey(name))Check(exists==null&&!File.Exists(path));
        try{
            using(var k=Registry.CurrentUser.CreateSubKey(name)){
                var glass=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"glass.json");
                using(var colors=k.CreateSubKey("theme")){
                    colors.SetValue("AppsUseLightTheme",0);
                    colors.SetValue("ColorPrevalence",1);
                    colors.SetValue("EnableTransparency",1);
                    Check(HomeSettings.ConfigureGlass(colors,glass,"glass",true));
                    Check((int)colors.GetValue("ColorPrevalence")==0&&(int)colors.GetValue("EnableTransparency")==1);
                    Check(!HomeSettings.ConfigureGlass(colors,glass,"glass",true)&&File.ReadAllText(glass)=="[1,1]");
                    Check(HomeSettings.ConfigureGlass(colors,glass,"accent",true));
                    Check(HomeSettings.ConfigureGlass(colors,glass,"minimal",true));
                    Check(HomeSettings.ConfigureGlass(colors,glass,"revert",true));
                    Check((int)colors.GetValue("ColorPrevalence")==1&&(int)colors.GetValue("AppsUseLightTheme")==0);
                    colors.SetValue("EnableTransparency",0);
                    Check(!HomeSettings.ConfigureGlass(colors,glass,"minimal",true));
                    bool denied=false;
                    try{HomeSettings.ConfigureGlass(colors,glass,"glass",false);}catch(InvalidOperationException){denied=true;}
                    Check(denied&&(int)colors.GetValue("EnableTransparency")==0);
                    File.Delete(glass);
                    colors.DeleteValue("ColorPrevalence");
                    Check(HomeSettings.ConfigureGlass(colors,glass,"glass",true));
                    Check(HomeSettings.ConfigureGlass(colors,glass,"revert",true));
                    Check(colors.GetValue("ColorPrevalence")==null&&(int)colors.GetValue("EnableTransparency")==0);
                }
                k.DeleteSubKey("theme");
                k.SetValue("Unrelated",new byte[]{42,8,17});
                k.SetValue("ShowAllAppsSection",0);
                k.SetValue("StartMenuSize",2);
                k.SetValue("ShowPinnedSection",0);
                var before=Values(HomeSettings.ConfigureSections(k,path,"view"));
                Check(!(bool)before["all"]&&(bool)before["recent"]&&!(bool)before["pins"]&&!File.Exists(path));
                var on=Values(HomeSettings.ConfigureSections(k,path,"minimal"));
                Check((bool)on["changed"]&&(bool)on["different"]&&(bool)on["pins"]&&!(bool)on["all"]&&!(bool)on["recent"]&&(int)on["size"]==1);
                var original=File.ReadAllBytes(path);
                Check(!(bool)Values(HomeSettings.ConfigureSections(k,path,"minimal"))["changed"]);
                foreach(string op in new[]{"recent","no-recent","list","no-list","large","auto","compact"}){
                    HomeSettings.ConfigureSections(k,path,op);
                    Check(original.SequenceEqual(File.ReadAllBytes(path)));
                }
                Check((int)k.GetValue("StartMenuSize")==1&&(int)k.GetValue("ShowRecentSection")==0);
                var back=Values(HomeSettings.ConfigureSections(k,path,"revert"));
                Check(!(bool)back["different"]&&!(bool)back["pins"]&&(int)back["size"]==2);
                Check((int)k.GetValue("ShowAllAppsSection")==0&&k.GetValue("ShowRecentSection")==null);
                Check(((byte[])k.GetValue("Unrelated")).SequenceEqual(new byte[]{42,8,17}));
                bool rejected=false;
                try{HomeSettings.ConfigureSections(k,path,"unknown");}catch(InvalidOperationException){rejected=true;}
                Check(rejected);
                File.WriteAllText(path,"[-1,0,99,1]");rejected=false;
                try{HomeSettings.ConfigureSections(k,path,"minimal");}catch(InvalidOperationException){rejected=true;}
                Check(rejected&&(int)k.GetValue("StartMenuSize")==2);
                File.WriteAllBytes(path,original);
                k.SetValue("ShowRecentSection","unknown");rejected=false;
                try{HomeSettings.ConfigureSections(k,path,"minimal");}catch(InvalidOperationException){rejected=true;}
                Check(rejected&&(string)k.GetValue("ShowRecentSection")=="unknown"&&k.GetValueNames().Length==5);
            }
            Console.WriteLine("Windows Start fixture passed. Baseline, missing keys, pins, all layouts, idempotence, unknown states and restore.");
            return 0;
        }finally{Registry.CurrentUser.DeleteSubKey(name,false);}
    }
}
