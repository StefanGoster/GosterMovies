// Render small picker thumbnails without opening a real profile or reading
// any library, favorites, media session, private title or monitor metadata.
import {chromium} from '../../test/browser.mjs';
import {withoutPads} from '../../test/no-pad.mjs';
import {bundle} from '../build-wallpaper.mjs';
import {access,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join,resolve,sep,dirname} from 'node:path';

const dir=resolve(process.argv[2]||'.runtime/HomeStudio');
const stops={teton:76.9,fuji:4.1,giza:6.4,picchu:6,amalfi:5,matterhorn:5.5};
const root=await mkdtemp(resolve('.runtime/cards-'));
let browser;
try{
  await bundle(root,{native:true,materials:true});
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']}));
  const cards=[['train',960,540],['seat',540,960],['view-table',720,1280],['view-room',720,1280]];
  if(await readFile(join(root,'preferences.js'),'utf8').then(s=>s.includes('"models":true')))cards.push(['view-shelf',720,1280]);
  if((await readFile(join(root,'coach','skies.png')).catch(()=>null)))for(const stop of Object.keys(stops))cards.push(['stop-'+stop,1280,720,stop]);
  const forest=await access(join(root,'coach','woodland.bin')).then(()=>true,()=>false);
  if((await access(join(root,'coach','ledge-sun.png')).then(()=>true,()=>false))&&cards.some(([n])=>n==='view-shelf'))
    cards.push(['view-window',720,1280]);
  const only=new Set(process.argv.slice(3));
  for(const [name,width,height,stop] of cards){
    if(only.size&&!only.has(name))continue;
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
    page.on('pageerror',e=>console.error(e.message,e.stack?.slice(0,480)));
    page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,164));});
    await page.clock.setFixedTime(new Date(2024,0,1,9,41,4));
    await page.route('**/*',async route=>{
      const u=new URL(route.request().url());
      const asset=resolve(root,u.pathname.slice(1));
      if(u.origin!=='https://desktop.goster.invalid'||!asset.startsWith(root+sep))return route.abort();
      if(stop){
        if(u.pathname==='/index.html')return route.fulfill({body:'<!doctype html><style>body{margin:0}</style><canvas></canvas>',contentType:'text/html'});
        const modules={'three.module.js':'node_modules/three/build/three.module.js','three.core.js':'node_modules/three/build/three.core.js',
          'rounded.js':'node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'};
        const file=u.pathname.split('/').at(-1);
        if(Object.hasOwn(modules,file)||/^(linen|coast|tree-data|woodland|journey|timepiece|landmarks|scenery|window-controls|passage)\.js$/.test(file)){
          const text=await readFile(modules[file]||join('tools/wallpaper',file),'utf8');
          return route.fulfill({body:text.replace("from 'three';","from './vendor/three.module.js';"),contentType:'text/javascript'});
        }
      }
      const data=await readFile(asset).catch(()=>null);
      if(!data)return route.abort();
      await route.fulfill({body:data,contentType:asset.endsWith('.html')?'text/html':
        asset.endsWith('.js')?'text/javascript':asset.endsWith('.jpg')?'image/jpeg':
        asset.endsWith('.png')?'image/png':'application/octet-stream'});
    });
    const view=name.startsWith('view-')?name.slice(5):'';
    await page.addInitScript(view=>{
      if(view)localStorage.setItem('desk-options-portrait-v2',JSON.stringify({
        passage:view==='window',windowShelf:view==='window',layout:view==='room'?'room':'deck',alcove:view==='shelf',showmedia:false,clock:view==='window'
      }));
      let receive;
      Object.defineProperty(window.chrome,'webview',{value:{
        addEventListener:(_,fn)=>{receive=fn;},
        postMessage:raw=>{
          if(view==='window'&&raw==='rail:on'){
            queueMicrotask(()=>receive({data:{type:'rail',time:76.9,shift:0,slow:false,active:false,sent:Date.now()}}));
          }
          if(!raw.startsWith('{'))return;
          const {seq}=JSON.parse(raw);
          queueMicrotask(()=>receive({data:{seq,result:{movies:[],games:[]}}}));
        }
      }});
    },view);
    await page.goto('https://desktop.goster.invalid/index.html');
    if(stop)await page.evaluate(async({place,time,forest})=>{
      window.gosterTrip=true;window.gosterForest=forest;window.gosterLinen=true;
      const {passage}=await import('/passage.js'),T=await import('/vendor/three.module.js');
      document.body.dataset.route=place;document.body.dataset.wires='off';
      const canvas=document.querySelector('canvas');
      const r=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
      r.setSize(innerWidth,innerHeight);r.autoClear=false;
      const scene=passage(()=>{},false);await scene.ready;
      scene.draw(r,{time,width:innerWidth,height:innerHeight});
      if(document.body.dataset.stop!==place)throw Error('Preview did not load');
    },{place:stop,time:stops[stop],forest});
    else{
      const space=view?view==='shelf'||view==='window'?'alcove':'table':'passage';
      await page.waitForSelector('body[data-space="'+space+'"] #deck[data-rendered]',{timeout:26000});
      if(view==='window')await page.waitForSelector('body[data-ledge="yes"][data-stop="teton"]');
      if(view)await page.waitForTimeout(1250);
    }
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const image=await page.screenshot({type:'jpeg',quality:93,...(stop?{clip:{x:165,y:0,width:955,height:418}}:{})});
    await writeFile(join(dir,name+'.jpg'),image,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
    console.log(name,width,height,image.length);
    await page.close();
  }
}finally{
  await browser?.close();
  if(dirname(root)===resolve('.runtime')&&root.startsWith(resolve('.runtime/cards-')))
    await rm(root,{recursive:true,force:true,maxRetries:3});
}
