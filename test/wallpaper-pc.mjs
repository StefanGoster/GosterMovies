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
  page.setDefaultTimeout(17000);
  await page.clock.setFixedTime(new Date(2028,1,29,21,41));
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
  await page.waitForSelector('#deck[data-rendered=classic]');
  async function wheelHit(side){
    const [x,y,r]=(await page.locator('#deck').getAttribute('data-wheel')).split(',').map(Number);
    await page.mouse.click(x+side*r*.771,y);
  }
  await wheelHit(0);
  await page.waitForSelector('#deck[data-classic=rooms]');
  const previous=await page.locator('#deck').getAttribute('data-room');
  await wheelHit(1);await wheelHit(0);
  await page.waitForSelector('#deck[data-classic=home]:not([data-room='+previous+'])');
  await page.click('#format');
  assert.equal(await page.locator('#time').textContent(),'21:41');
  const nextDevice=async()=>{await page.click('#gear');await page.click('#mode');await page.click('#done');};
  await nextDevice();await page.waitForSelector('#deck[data-rendered=deck]');
  await page.click('#touch');await nextDevice();await page.waitForSelector('#deck[data-rendered=vinyl]');
  await page.click('#touch');
  await nextDevice();await page.waitForSelector('#deck[data-rendered=room]');
  await nextDevice();await page.waitForSelector('#deck[data-rendered=classic]');
  await page.evaluate(()=>wallpaperPropertyListener.applyUserProperties({layout:{value:'auto'}}));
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
  for(const [width,height] of [[2560,1440],[1080,1920],[1920,1080],[800,1000],[2560,1080],[3840,2160]]){
    await page.setViewportSize({width,height});
    await page.waitForSelector('#deck[data-rendered='+(height>=width?'vinyl':'classic')+']');
    if(height===1920){
      assert.equal(await page.locator('#days [aria-current=date]').textContent(),'29');
      assert.equal(await page.locator('#days span:not(.name)').count(),29);
      await page.click('#next');
      assert.equal(await page.locator('#days span:not(.name)').count(),31);
      assert.equal(await page.locator('#days [aria-current=date]').count(),0);
      await page.click('#prev');await page.click('#prev');
      assert.match(await page.locator('#month').textContent(),/January/);
      await page.click('#month');
      assert.equal(await page.locator('#days [aria-current=date]').textContent(),'29');
    }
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
  console.log('Offline wallpaper, display roles, Classic wheel, six rooms, tape, vinyl, leap day, opt-in media, pause and fallback passed');
}finally{
  await browser?.close();
  rmSync(dir,{force:true,recursive:true,maxRetries:5});
}
