// A virtual origin scoped to one WebView and one selection. Nothing is
// listening on a network socket. Requests index a fixed manifest from the
// private parent pipe, never convert a URL into a local path.
using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Linq;
using Microsoft.Web.WebView2.Core;

internal sealed class HomeBackground {
    public class Part {
        public string key {get;set;}
        public string path {get;set;}
        public long length {get;set;}
        public long offset {get;set;}
    }
    const string origin="https://loop.goster.invalid/";
    const string local="https://desktop.goster.invalid";
    const string never="Cache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nReferrer-Policy: no-referrer\r\n";
    // This is also enforced on the document element. In particular, no
    // allow-same-origin, navigation, child frames, popup or form privileges.
    const string policy="Content-Security-Policy: sandbox allow-scripts; default-src 'none'; "+
        "script-src https://loop.goster.invalid 'unsafe-inline'; style-src https://loop.goster.invalid 'unsafe-inline'; "+
        "font-src https://loop.goster.invalid data:; img-src https://loop.goster.invalid data: blob:; "+
        "connect-src https://loop.goster.invalid; media-src https://loop.goster.invalid blob:; "+
        "form-action 'none'; base-uri 'none'; frame-ancestors https://desktop.goster.invalid\r\n";
    static readonly Dictionary<string,string> mime=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase){
        {".html","text/html"},{".htm","text/html"},{".css","text/css"},{".js","text/javascript"},{".mjs","text/javascript"},
        {".json","application/json"},{".jpg","image/jpeg"},{".jpeg","image/jpeg"},{".webp","image/webp"},{".png","image/png"},
        {".gif","image/gif"},{".svg","image/svg+xml"},{".woff","font/woff"},{".woff2","font/woff2"},{".ttf","font/ttf"},
        {".webm","video/webm"},{".mp4","video/mp4"},{".ico","image/x-icon"}
    };
    string mode="";
    readonly Dictionary<string,Part> files=new Dictionary<string,Part>(StringComparer.OrdinalIgnoreCase);
    public string Token {get;private set;}
    public string Id {get;private set;}
    public string Prefix {get;private set;}
    public string Page {get;private set;}
    public HomeBackground(CoreWebView2 web){
        web.AddWebResourceRequestedFilter(origin+"*",CoreWebView2WebResourceContext.All);
        web.WebResourceRequested+=(sender,e)=>{
            try{Serve(web,e);}
            catch{e.Response=web.Environment.CreateWebResourceResponse(null,404,"Unavailable",never);}
        };
        web.FrameNavigationStarting+=(sender,e)=>{
            if(mode!="web"||Page==null||e.Uri!=Page)e.Cancel=true;
        };
    }
    static bool Hex(string s,int len){return s!=null&&s.Length==len&&s.All(x=>Uri.IsHexDigit(x));}
    public bool Select(string kind,string id,string token,Part[] parts,string page){
        files.Clear();Page=Id=Token=Prefix=null;mode="";
        if(kind=="native")return true;
        if(!Hex(id,64)||!Hex(token,32)||parts==null||parts.Length<1||parts.Length>1400||
          (kind!="video"&&kind!="scene"&&kind!="poster"&&kind!="web"))return false;
        var url=origin+token+"/";
        for(int i=0;i<parts.Length;i++){
            var p=parts[i];
            if(p==null||!Path.IsPathRooted(p.path)||p.length<=0||p.offset<0||p.offset>Int64.MaxValue-p.length)return false;
            var ext=Path.GetExtension(p.path).ToLowerInvariant();
            if(kind=="scene"){
                if((ext!=".pkg"&&ext!=".tex")||p.length>104857600)return false;
            }else if(kind=="video"){
                if(ext!=".pkg"&&ext!=".tex"&&ext!=".mp4")return false;
            }else{
                if(!mime.ContainsKey(ext)||p.offset!=0)return false;
                if(kind=="poster"&&(!mime[ext].StartsWith("image/")||p.length>1600000))return false;
            }
            string k=kind=="web"?p.key:i.ToString();
            if(String.IsNullOrEmpty(k)||k.Length>2048)return false;
            files[new Uri(url+k).AbsoluteUri]=p;
        }
        if(kind=="web"){
            Part doc;
            if(String.IsNullOrEmpty(page))return false;
            Page=new Uri(url+page).AbsoluteUri;
            if(!files.TryGetValue(Page,out doc)||mime[Path.GetExtension(doc.path)]!="text/html"||doc.length>4194304)return false;
        }
        Id=id;Token=token;Prefix=url;mode=kind;
        return true;
    }
    // Deliver display properties only. Never expose host functions or a
    // movie command interface to third-party documents.
    static Stream WebPage(Part part){
        const string shim="<script>(function(){window.wallpaperRegisterAudioListener=function(){};"+
          "addEventListener('DOMContentLoaded',function(){parent.postMessage('goster-document-ready','https://desktop.goster.invalid')},{once:true});"+
          "addEventListener('message',function(e){if(e.source!==parent||e.origin!=='https://desktop.goster.invalid')return;"+
          "const l=window.wallpaperPropertyListener;if(l&&e.data&&e.data.properties&&l.applyUserProperties)l.applyUserProperties(e.data.properties)})})();</script>";
        using(var source=new LoopFile(part.path,0,part.length-1))
        using(var reader=new StreamReader(source,Encoding.UTF8,true)){
            var doc=reader.ReadToEnd();
            int start=doc.IndexOf("<head>",StringComparison.OrdinalIgnoreCase);
            if(start<0)start=doc.IndexOf("<!doctype html>",StringComparison.OrdinalIgnoreCase)>=0?
                doc.IndexOf("<!doctype html>",StringComparison.OrdinalIgnoreCase)+15:0;
            else start+=6;
            return new MemoryStream(Encoding.UTF8.GetBytes(doc.Insert(start,shim)),false);
        }
    }
    void Serve(CoreWebView2 web,CoreWebView2WebResourceRequestedEventArgs e){
        var req=e.Request;
        Part part;
        if(mode==""||req.Method!="GET"||!files.TryGetValue(new Uri(req.Uri).GetLeftPart(UriPartial.Path),out part))
            throw new IOException();
        if(mode=="video"&&e.ResourceContext!=CoreWebView2WebResourceContext.Media)throw new IOException();
        var type=mode=="scene"?"application/octet-stream":mode=="video"?"video/mp4":mime[Path.GetExtension(part.path)];
        var headers=never+"Access-Control-Allow-Origin: "+(mode=="web"?"null":local)+"\r\n";
        if(mode=="web")headers+=policy;
        if(type=="text/html"){
            if(req.Uri!=Page)throw new IOException();
            var doc=WebPage(part);
            e.Response=web.Environment.CreateWebResourceResponse(doc,200,"OK",headers+"Content-Type: text/html; charset=utf-8\r\nContent-Length: "+doc.Length);
            return;
        }
        long length=part.length,a,b;
        string header=req.Headers.Contains("Range")?req.Headers.GetHeader("Range"):"";
        if(!LoopFile.Range(header,length,out a,out b)){
            e.Response=web.Environment.CreateWebResourceResponse(null,416,"Range Not Satisfiable",never+"Content-Range: bytes */"+length);
            return;
        }
        var range=header.Length>0;
        // WebView can materialize a whole open-ended response before
        // handing it to the media pipeline. Feed successive, seekable
        // chunks and keep the byte interval relative to the selected clip.
        if(type.StartsWith("video/",StringComparison.Ordinal)){
            if(!range&&length>16*1024*1024)throw new IOException();
            if(range)b=Math.Min(b,a+4*1024*1024-1);
        }
        headers+="Content-Type: "+type+"\r\nAccept-Ranges: bytes\r\nContent-Length: "+(b-a+1);
        if(range)headers+="\r\nContent-Range: bytes "+a+"-"+b+"/"+length;
        var stream=new LoopFile(part.path,part.offset+a,part.offset+b);
        e.Response=web.Environment.CreateWebResourceResponse(stream,range?206:200,range?"Partial Content":"OK",headers);
    }
}
