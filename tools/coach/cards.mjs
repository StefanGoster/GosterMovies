// Render small picker thumbnails without opening a real profile or reading
// any library, favorites, media session, private title or monitor metadata.
import {chromium} from '../../test/browser.mjs';
import {withoutPads} from '../../test/no-pad.mjs';
import {bundle} from '../build-wallpaper.mjs';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve,sep,dirname} from 'node:path';

const dir=resolve('.runtime/HomeStudio');
const root=await mkdtemp(resolve('.runtime/cards-'));
let browser;
try{
  await bundle(root,{native:true,materials:true});
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']}));
  for(const [name,width,height] of [['train',960,540],['seat',540,960]]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
    page.on('pageerror',e=>console.error(e.message,e.stack?.slice(0,480)));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,164));});
    await page.clock.setFixedTime(new Date(2024,0,1,9,41,4));
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      const asset=resolve(root,u.pathname.slice(1));
      if(u.origin!=='https://desktop.goster.invalid'||!asset.startsWith(root+sep))return route.abort();
      const data=await readFile(asset).catch(()=>null);
      if(!data)return route.abort();
      await route.fulfill({body:data,contentType:asset.endsWith('.html')?'text/html':
        asset.endsWith('.js')?'text/javascript':asset.endsWith('.jpg')?'image/jpeg':
        asset.endsWith('.png')?'image/png':'application/octet-stream'});
    });
    await page.addInitScript(()=>{
      let receive;
      Object.defineProperty(window.chrome,'webview',{value:{
        addEventListener:(_,fn)=>{receive=fn;},
        postMessage:raw=>{
          if(!raw.startsWith('{'))return;
          const {seq}=JSON.parse(raw);
          queueMicrotask(()=>receive({data:{seq,result:{movies:[],games:[]}}}));
        }
      }});
    });
    await page.goto('https://desktop.goster.invalid/index.html');
    await page.waitForSelector('body[data-space=passage] #deck[data-rendered]',{timeout:14000});
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const image=await page.screenshot({type:'jpeg',quality:89});
    await writeFile(join(root,'coach',name+'.jpg'),image);
    await writeFile(join(dir,name+'.jpg'),image,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
    console.log(name,width,height,image.length);
    await page.close();
  }
}finally{
  await browser?.close();
  if(dirname(root)===resolve('.runtime')&&root.startsWith(resolve('.runtime/cards-')))
    await rm(root,{recursive:true,force:true,maxRetries:3});
}
