// A full accelerated trip in a blank profile. No shell windows, native host,
// desktop preferences, network photos or user's active browser are involved.
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from './browser.mjs';
import {withoutPads} from './no-pad.mjs';
import {desktopHost} from './desktop-host.mjs';
import {bundle} from '../tools/build-wallpaper.mjs';
import {complete} from '../tools/wallpaper/journey.js';

const folder=await mkdtemp(join(tmpdir(),'gm-route-'));
const errors=[];
const channel=process.argv.includes('--edge')?'msedge':'chrome';
let browser,host;
try{
  await bundle(folder,{materials:true,native:true});
  host=await desktopHost(folder);
  browser=withoutPads(await chromium.launch({channel,headless:true,args:['--mute-audio',...host.args]}));
  for(const [width,height] of [[960,540],[612,1088]]){
    const page=await browser.newPage({viewport:{width,height}});
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.goto(host.origin+'/view.html');
    await page.addScriptTag({url:host.origin+'/scenes.js'});
    // Begin the second trip with a photo instead of the resident Teton
    // mesh. Frame zero then uses a direct upload and the last frame uses
    // a staged one, catching upside-down images and missing mip levels.
    const result=await page.evaluate(async route=>{
      await window.gosterScene;
      if(!window.gosterWorld||!window.gosterLedge)throw Error('Build the full local scenery pack first. See tools/coach/README.md.');
      const tall=innerHeight>innerWidth,keys=route.split(','),fps=60,dwell=24;
      const d=document.body.dataset;
      d.route=route;d.dwell=String(dwell);
      const {WebGLRenderer}=await import('/res/three.module.js');
      const canvas=document.querySelector('canvas');
      const r=new WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
      r.autoClear=false;r.setSize(innerWidth,innerHeight);
      const stage=window.gosterRide.passage(()=>{},tall,tall);
      const thumb=document.createElement('canvas');
      const w=thumb.width=240,h=thumb.height=135;
      const ctx=thumb.getContext('2d',{willReadFrequently:true});
      const frames=dwell*keys.length*fps;
      let last,first,duplicates=0,tunnels=0,peak=0;
      const started=performance.now();
      try{
        await stage.ready;
        for(let k=0;k<=frames;k++){
          // Let decode callbacks progress even in a faster-than-real-time run.
          if(k%24===0)await new Promise(done=>setTimeout(done,0));
          const t=k/fps;
          r.clear();
          stage.draw(r,{time:t,aspect:innerWidth/innerHeight,dt:1/fps,still:false,
            width:innerWidth,height:innerHeight,now:t*1000,awake:1});
          const expected=keys[Math.floor((t+4)/dwell)%keys.length];
          if(d.stop!==expected||d.routeError||r.getContext().isContextLost())
            throw Error('Route mismatch at '+t+'s, expected '+expected+', got '+d.stop);
          // Exclude the real-time clock and user controls on the lower shelf.
          ctx.drawImage(canvas,0,0,innerWidth,tall?innerWidth:innerHeight,0,0,w,h);
          const pixels=ctx.getImageData(0,0,w,h).data;
          if(!first)first=pixels;
          if(last){
            let sum=0;
            for(let i=0;i<pixels.length;i+=4)sum+=Math.abs(pixels[i+1]-last[i+1]);
            if(!sum)duplicates++;
            if((k+4*fps)%(dwell*fps)===0){
              // Both landscapes are hidden at the swap. Natural movement
              // of the reflected lamps is allowed, a whole-frame cut fails.
              peak=Math.max(peak,sum/(w*h));tunnels++;
            }
          }
          last=pixels;
        }
        return {frames:frames+1,tunnels,duplicates,peak:Math.round(peak*100)/100,
          closes:last.every((v,i)=>first[i]===v),seconds:Math.round((performance.now()-started)/1000)};
      }finally{stage.dispose();r.dispose();}
    },width>height?complete:[...complete.split(',').slice(1),'teton'].join(','));
    console.log(channel,width+'x'+height,result);
    assert.equal(result.tunnels,12);
    assert.equal(result.duplicates,0);
    assert.ok(result.peak<12,'Uncovered scene cut at tunnel midpoint');
    assert.ok(result.closes,'First and last views differ');
    await page.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser?.close();
  await host?.close();
  await rm(folder,{recursive:true,force:true,maxRetries:4});
}
