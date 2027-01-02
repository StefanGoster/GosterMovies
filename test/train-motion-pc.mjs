// Compare the same instant on both sides of a ticket press. This runs
// the real WebGL scene in an isolated browser with no Windows surfaces.
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {desktopHost} from './desktop-host.mjs';
import {bundle} from '../tools/build-wallpaper.mjs';
import {locations} from '../tools/wallpaper/journey.js';

const folder=await mkdtemp(join(tmpdir(),'gm-ride-'));
let browser,fixture;
try{
  await bundle(folder,{native:true,materials:true});
  const bootstrap=await readFile(join(folder,'scenes.js'),'utf8');
  const files=JSON.parse(bootstrap.match(/^window\.gosterFiles=(.*?);window\./)[1]);
  assert.ok(files['vista-picchu.png']&&files['ledge-sun.png'],'Install the local world and left shelf packs first.');
  fixture=await desktopHost(folder);
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:[
    '--mute-audio','--use-angle=d3d11',...fixture.args]}));
  const errors=[],checks=[];
  for(const portrait of [false,true]){
    const page=await browser.newPage({viewport:portrait?{width:540,height:960}:{width:1280,height:720}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/shader error|CONTEXT_LOST|INVALID_VALUE|INVALID_OPERATION/i.test(m.text()))errors.push(m.text().slice(0,100));});
    await page.goto(fixture.origin+'/view.html');
    await page.evaluate(async({files,portrait})=>{
      window.gosterFiles=files;
      window.gosterRock=window.gosterForest=window.gosterLinen=true;
      window.gosterTrip=window.gosterWorld=window.gosterLedge=true;
      let anchor;
      window.wallDesk={on(type,fn){if(type==='rail')anchor=fn;},rail(){}};
      const {passage}=await import('/res/passage.js'),T=await import('/res/three.module.js');
      const canvas=document.querySelector('canvas');
      const settings=document.body.dataset;
      settings.dwell='144';
      settings.route='teton,fuji';
      const r=new T.WebGLRenderer({antialias:true,canvas,powerPreference:'high-performance',preserveDrawingBuffer:true});
      r.setSize(innerWidth,innerHeight);r.autoClear=false;
      const scene=passage(()=>{},portrait,portrait);await scene.ready;
      const output=document.createElement('canvas');
      const w=output.width=portrait?270:640,h=output.height=portrait?480:360;
      const c=output.getContext('2d',{willReadFrequently:true});
      const draw=(time,shift=0,skip=0,skippedAt=-10)=>{
        anchor({type:'rail',active:false,time,shift,skip,skippedAt,sent:Date.now()});
        r.clear();
        scene.draw(r,{time,aspect:innerWidth/innerHeight,dt:1/60,still:false,width:innerWidth,height:innerHeight});
        if(settings.routeError||r.getContext().isContextLost())throw Error('Missing scene or WebGL failure');
      };
      const read=(...args)=>{
        draw(...args);
        c.drawImage(canvas,0,0,w,h);
        return c.getImageData(0,0,w,h).data;
      };
      const change=(a,b)=>{
        let bad=0,delta=0;
        for(let i=0;i<a.length;i+=4){
          const v=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
          if(v>12)bad++;
          delta+=v;
        }
        return {pct:100*bad/(w*h),mean:delta/(w*h)};
      };
      // Compare two renders at the same scene time. Advance the real-time
      // forecast fade separately so differences reflect movement on the
      // rails, independent of GPU speed and which preset we tested last.
      let wallTime=performance.now();
      Object.defineProperty(performance,'now',{value:()=>wallTime,configurable:true});
      window.measure=async stop=>{
        settings.route=stop+(stop==='teton'?',fuji':',teton');
        const t=9.5,skip=136-t;
        draw(t);
        for(let i=0;i<160&&settings.stop!==stop;i++){
          await new Promise(done=>setTimeout(done,20));draw(t);
        }
        if(settings.stop!==stop)throw Error('Could not show '+stop);
        const before=read(t),natural=read(t+1/60);
        const jump=change(before,read(t,skip,skip,t));
        const next=change(natural,read(t+1/60,skip,skip,t));
        settings.route=stop;draw(0);
        const seam=change(read(0),read(144));
        const skies=['rain','snow','shower','cloud','fog','clear'];
        const index=window.placeNumber=(window.placeNumber??-1)+1;
        settings.daylight=['night','noon','dusk'][index%3];settings.sky=skies[index%6];
        wallTime+=4500;draw(0);
        const forecast=change(read(0),read(144));
        const wetMotion=change(read(8),read(8.15));
        return {stop,portrait,jump,next,seam,forecast,wetMotion};
      };
      window.dispose=()=>{scene.dispose();r.dispose();};
    },{files,portrait});
    for(const stop of locations)checks.push(await page.evaluate(key=>measure(key),stop));
    await page.evaluate(()=>dispose());await page.close();
  }
  for(const field of ['jump','next','seam','forecast']){
    const worst=checks.slice().sort((a,b)=>b[field].pct-a[field].pct)[0];
    console.log(field,worst.stop,worst.portrait?'portrait':'wide',worst[field]);
  }
  assert.deepEqual(errors,[]);
  for(const {stop,portrait,jump,next,seam,forecast,wetMotion} of checks){
    assert.ok(forecast.pct<.02,'Weather loop mismatch at '+stop+' portrait='+portrait);
    assert.ok(wetMotion.mean>.001,'Frozen at '+stop+' portrait='+portrait);
    assert.ok(jump.pct<.02&&next.pct<.02,'Ticket moved the view before the tunnel at '+stop+' portrait='+portrait);
    assert.ok(seam.pct<.02,'Loop mismatch at '+stop+' portrait='+portrait);
  }
  console.log('All 24 real WebGL views passed ticket continuity and loop checks.');
}finally{
  await browser?.close();fixture?.close();await rm(folder,{recursive:true,force:true,maxRetries:3});
}
