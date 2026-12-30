// No installation or live desktop changes, just a disposable offline preview.
import { chromium } from './browser.mjs';
import { withoutPads } from './no-pad.mjs';
import { build,install } from '../tools/build-wallpaper.mjs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'gm-background-'));
let browser;
try{
  const folder=await build(join(dir,'preview'));
  const engine=join(dir,'engine');
  mkdirSync(join(engine,'projects/myprojects'),{recursive:true});
  writeFileSync(join(engine,'wallpaper64.exe'),'inert');
  const local=install(folder,engine);
  assert.throws(()=>install(folder,engine),/preserved/);
  assert.deepEqual(readdirSync(local).sort(),['Three-LICENSE.txt','index.html','preview.jpg','project.json','scenes.js','still.jpg','wallpaper.js'].sort());
  const manifest=JSON.parse(readFileSync(join(local,'project.json')));
  const rooms=manifest.general.properties.room.options.map(o=>o.value);
  assert.equal(rooms.length,6);
  assert.equal(manifest.general.properties.showmedia.value,false);
  browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
  const errors=[],requests=[];
  const page=await browser.newPage({viewport:{width:1680,height:720},reducedMotion:'reduce'});
  page.setDefaultTimeout(8500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    requests.push(url.protocol);
    if(url.protocol==='file:')return r.continue();
    return r.abort();
  });
  await page.addInitScript(()=>{
    window.listeners={};
    for(const name of ['Status','Properties','Playback','Timeline'])
      window['wallpaperRegisterMedia'+name+'Listener']=fn=>window.listeners[name]=fn;
  });
  await page.goto(pathToFileURL(join(local,'index.html')).href);
  await page.waitForSelector('#deck[data-rendered=deck]');
  await page.evaluate(()=>{
    listeners.Status({enabled:true});listeners.Properties({title:'Silent signal',artist:'Fixture'});
    listeners.Playback({state:1});listeners.Timeline({position:12,duration:60});
  });
  assert.equal(await page.locator('#media').isVisible(),false);
  assert.equal(await page.locator('#track').textContent(),'');
  const set=p=>page.evaluate(props=>wallpaperPropertyListener.applyUserProperties(props),p);
  await set({showmedia:{value:true}});
  assert.equal(await page.locator('#track').textContent(),'Silent signal');
  assert.equal(await page.locator('#line').isVisible(),true);
  for(const room of rooms){
    await set({room:{value:room}});
    await page.waitForSelector('#deck[data-room='+room+']');
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  }
  await page.evaluate(()=>{
    wallpaperPropertyListener.setPaused(true);
    wallpaperPropertyListener.applyGeneralProperties({fps:10});
    listeners.Playback({state:2});
    wallpaperPropertyListener.setPaused(false);
    listeners.Status({enabled:false});
  });
  assert.equal(await page.locator('#media').isVisible(),false);
  for(const [width,height] of [[1920,1080],[800,1000],[2560,1080],[3840,2160]]){
    await page.setViewportSize({width,height});
    assert.ok(await page.evaluate(()=>{
      const b=document.querySelector('main').getBoundingClientRect();
      return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight;
    }));
  }
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
  });
  await page.reload();
  await page.waitForSelector('body.fallback');
  assert.ok(requests.every(protocol=>protocol==='file:'));
  assert.deepEqual(errors,[]);
  console.log('Private offline wallpaper package, six rooms, clock, opt-in synthetic media events, pause and 3D fallback passed');
}finally{
  await browser?.close();
  rmSync(dir,{force:true,recursive:true,maxRetries:5});
}
