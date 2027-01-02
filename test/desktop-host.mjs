// Headless fixture. Serve the isolated public bundle over loopback.
// Large binary responses must not travel through test-control messages.
// The production WebView origin check stays in place, with its exact origin
// substituted in the in-memory test scripts for this random port.
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {lstat,readFile,readdir} from 'node:fs/promises';
import {join,extname} from 'node:path';

const types={'.js':'application/javascript','.html':'text/html','.css':'text/css','.jpg':'image/jpeg',
  '.png':'image/png','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream'};
async function files(folder,prefix='',items=new Map()){
  if(!(await lstat(folder)).isDirectory())throw Error('Invalid test root');
  for(const name of await readdir(folder)){
    const path=join(folder,name),file=await lstat(path);
    const nested=prefix==='objects/'||prefix.startsWith('objects/')&&name==='textures';
    if(file.isDirectory()&&(!prefix?['res','coach','objects'].includes(name):nested)){
      await files(path,prefix+name+'/',items);
    }else if(file.isFile()&&types[extname(name)]&&file.size<36000000){
      items.set('/'+prefix+name,{path,type:types[extname(name)]});
    }
  }
  return items;
}
export async function desktopHost(folder){
  const assets=await files(folder);
  let host,origin;
  const srv=createServer(async(req,res)=>{
    function fail(){res.writeHead(404);res.end();}
    try{
      if(req.method!=='GET'||!req.url.startsWith('/')||req.headers.host!==host)return fail();
      const name=req.url.split('?')[0];
      res.setHeader('Cache-Control','no-store');
      res.setHeader('Cross-Origin-Resource-Policy','same-origin');
      if(name==='/favicon.ico'){res.writeHead(204);res.end();return;}
      if(name==='/view.html'){
        res.setHeader('Content-Type','text/html');
        res.end('<!doctype html><style>*{margin:0}canvas{display:block}</style><canvas></canvas>');return;
      }
      const asset=assets.get(name);
      if(!asset)return fail();
      let body=await readFile(asset.path);
      if(name==='/wallpaper.js'||name==='/preferences.js'||name==='/hero.js'){
        const check="location.origin==='https://desktop.goster.invalid'";
        const text=body.toString('utf8');
        if(!text.includes(check))return fail();
        body=Buffer.from(text.replace(check,"location.origin==='"+origin+"'"));
      }
      res.setHeader('Content-Type',asset.type);
      res.setHeader('Content-Length',body.length);
      res.setHeader('X-Fixture-Sum',createHash('sha256').update(body).digest('hex'));
      res.end(body);
    }catch{res.destroy();}
  });
  await new Promise((ok,fail)=>{srv.once('error',fail);srv.listen(0,'127.0.0.1',ok);});
  host='127.0.0.1:'+srv.address().port;
  origin='http://'+host;
  return {origin,args:['--host-resolver-rules=EXCLUDE 127.0.0.1, MAP * ~NOTFOUND'],
    close(){srv.closeAllConnections();srv.close();}};
}
