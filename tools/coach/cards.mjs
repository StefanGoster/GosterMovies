// Render small picker thumbnails without opening a real profile or reading
// any library, favorites, media session, private title or monitor metadata.
import {chromium} from '../../test/browser.mjs';
import {withoutPads} from '../../test/no-pad.mjs';
import {bundle} from '../build-wallpaper.mjs';
import {access,mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {desktopHost} from '../../test/desktop-host.mjs';
import {join,resolve,dirname} from 'node:path';

const dir=resolve(process.argv[2]||'.runtime/HomeStudio');
const stops={teton:76.9,fuji:5.6,giza:6.4,picchu:6,amalfi:7.8,matterhorn:5.5};
const worldStops={bled:3,milford:7.5,goreme:5.74,valley:4,halong:6.28,reine:7.18};
const root=await mkdtemp(resolve('.runtime/cards-'));
let browser,fixture;
try{
  await bundle(root,{native:true,materials:true});
  fixture=await desktopHost(root);
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio',...fixture.args]}));
  const cards=[['train',960,540],['seat',540,960],['view-table',720,1280],['view-room',720,1280]];
  if(await readFile(join(root,'preferences.js'),'utf8').then(s=>s.includes('"models":true')))cards.push(['view-shelf',720,1280]);
  const files=JSON.parse((await readFile(join(root,'scenes.js'),'utf8')).match(/^window\.gosterFiles=(.*?);window\./)[1]);
  const world=!!files['vista-picchu.png'];
  if(world)Object.assign(stops,worldStops);
  if((await readFile(join(root,'coach','skies.png')).catch(()=>null)))for(const stop of Object.keys(stops))cards.push(['stop-'+stop,1280,720,stop]);
  const forest=await access(join(root,'coach','woodland.bin')).then(()=>true,()=>false);
  if((await access(join(root,'coach','ledge-sun.png')).then(()=>true,()=>false))&&cards.some(([n])=>n==='view-shelf'))
    cards.push(['view-window',720,1280]);
  const only=new Set(process.argv.slice(3));
  // Keep a single renderer for all route photos. Recompiling a full
  // landscape on twelve separate pages wastes resources and leaves the
  // lifetime of the old GPU allocations up to the browser.
  let preview;
  for(const [name,width,height,stop] of cards){
    if(only.size&&!only.has(name))continue;
    const page=preview&&stop?preview:await browser.newPage({viewport:{width,height},reducedMotion:'no-preference'});
    const view=name.startsWith('view-')?name.slice(5):'';
    if(!stop||!preview){
      page.on('pageerror',e=>console.error(e.message,e.stack?.slice(0,480)));
      page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,164));});
      await page.clock.setFixedTime(new Date(2024,0,1,9,41,4));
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
      await page.goto(fixture.origin+'/'+(stop?'view.html':'index.html'));
    }
    if(stop){
      preview=page;
      await page.evaluate(async({place,time,forest,world,files})=>{
        window.gosterFiles=files;window.gosterRock=!!files['basalt.png'];
        window.gosterTrip=true;window.gosterWorld=world;window.gosterForest=forest;window.gosterLinen=true;
        const d=document.body.dataset;
        d.route=place;d.wires='off';
        if(!window.ride){
          const {passage}=await import('/res/passage.js'),T=await import('/res/three.module.js');
          const canvas=document.querySelector('canvas');
          const r=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
          r.setSize(innerWidth,innerHeight);r.autoClear=false;
          const scene=passage(()=>{},false);await scene.ready;
          window.ride={r,scene,offset:0};
        }
        const {r,scene,offset}=window.ride;
        const draw=at=>{
          r.clear();scene.draw(r,{time:at,width:innerWidth,height:innerHeight});
        };
        // Start each stop at a fresh loop boundary on a monotonic clock.
        draw(offset);
        for(let i=0;i<300&&d.stop!==place&&!d.routeError;i++){
          await new Promise(resolve=>setTimeout(resolve,20));
          draw(offset);
        }
        if(d.stop!==place||d.routeError||r.getContext().isContextLost())throw Error('Preview did not load '+place);
        draw(offset+time);
        window.ride.offset+=144;
      },{place:stop,time:stops[stop],forest,world,files});
    }else{
      const space=view?view==='shelf'||view==='window'?'alcove':'table':'passage';
      await page.waitForSelector('body[data-space="'+space+'"] #deck[data-rendered]',{timeout:26000});
      if(view==='window')await page.waitForSelector('body[data-ledge="yes"][data-stop="teton"]');
      if(view)await page.waitForTimeout(1250);
    }
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
    const image=await page.screenshot({type:'jpeg',quality:93,...(stop?{clip:{x:165,y:0,width:955,height:418}}:{})});
    await writeFile(join(dir,name+'.jpg'),image,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
    console.log(name,width,height,image.length);
    if(!stop)await page.close();
  }
  if(preview){
    await preview.evaluate(()=>{
      const {scene,r}=window.ride;
      scene.dispose();r.dispose();r.forceContextLoss();
    });
    await preview.close();
  }
}finally{
  await browser?.close();fixture?.close();
  if(dirname(root)===resolve('.runtime')&&root.startsWith(resolve('.runtime/cards-')))
    await rm(root,{recursive:true,force:true,maxRetries:3});
}
