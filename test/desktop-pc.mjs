// PC application with only fake session, game actions, and artwork. No game,
// Windows account, native picker, playlist or media player is opened.
import { chromium } from './browser.mjs';
import { withoutPads, pad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const directory=mkdtempSync(join(tmpdir(),'gm-desktop-'));
const calls=[],errors=[];
let sleeveData;
const games=Array.from({length:53},(_,i)=>({title:'Game '+i,id:String(i).padStart(64,'0'),portrait:true,
  store:i%2?'Epic':'Steam',cover:i%8===2?null:'/set-cirrus.webp'}));
const track={id:'e'.repeat(64),title:'Test signal',artist:'Test only',duration:280,seconds:142,playing:true,
  toggle:true,next:true,previous:true,player:'Chrome'};
const desktop={async command(body){
  calls.push(body);
  const {action,id}=body;
  if(action==='sessions')return {available:true,sessions:[track]};
  if(action==='games')return {games};
  if(action==='sleeve'&&id===track.id)return {image:sleeveData};
  if(action==='launch'){assert.equal(id,games[0].id);return {requested:true};}
  assert.equal(id,track.id);
  if(action==='toggle')track.playing=!track.playing;
  if(action==='next'||action==='previous')track.title='After '+action;
  return {ok:true};
}};
const host=await startHost({directory,port:0,config:{},testing:{desktop,catalogFetch:async()=>Response.json({})}});
const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
async function launch(tv,webgl){
  const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'});
  page.setDefaultTimeout(9000);
  sleeveData=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=c.height=192;
    const brush=c.getContext('2d');brush.fillStyle='#1d2c4c';brush.fillRect(0,0,192,192);
    brush.fillStyle='#fa5';brush.beginPath();brush.arc(95,75,64,0,2*Math.PI);brush.fill();
    brush.fillStyle='#5dd';brush.fillRect(12,114,168,4);
    return c.toDataURL('image/jpeg');
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(/INVALID_(OPERATION|VALUE)|shader error/i.test(m.text()))errors.push(m.text().slice(0,110));});
  await page.route('**/*',r=>{
    const url=new URL(r.request().url());
    if(url.origin===host.origin&&!url.pathname.startsWith('/artwork/'))return r.continue();
    if(r.request().resourceType()!=='image')return r.abort();
    return r.fulfill({contentType:'image/svg+xml',headers:{'Access-Control-Allow-Origin':'*'},
      body:'<svg width="200" height="300" xmlns="http://www.w3.org/2000/svg"><rect width="200" height="300" fill="#804535"/></svg>'});
  });
  await page.addInitScript(({tv,webgl})=>{
    localStorage.setItem('gostermovies:display:v1',JSON.stringify({version:1,tv}));
    if(!webgl){
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
    }
  },{tv,webgl});
  await page.goto(host.origin+'/#desktop');
  await page.waitForFunction(()=>window.gmSynced&&document.getElementById('gosterHome')?.open&&document.getElementById('hArcade')?.textContent);
  await page.waitForSelector(webgl?'#hDeck[data-rendered=deck]':'#gosterHome.no-deck');
  return page;
}
async function tile(page){
  await page.waitForSelector('#hCollection .h-tile:focus');
  const bounds=await page.evaluate(()=>{
    const list=document.getElementById('hCollection'),b=document.activeElement;
    const area=list.getBoundingClientRect(),r=b.getBoundingClientRect(),s=b.querySelector('.h-sleeve').getBoundingClientRect();
    const fit=(a,t)=>a.left>=t.left-1&&a.right<=t.right+1&&a.top>=t.top-1&&a.bottom<=t.bottom+1;
    return {safe:fit(r,area)&&fit(s,r)&&fit(b.querySelector(':scope>small').getBoundingClientRect(),r),
      height:Math.round(s.height),ratio:Math.round(s.width/s.height*100),id:b.dataset.tile,
      offset:Math.round(list.scrollTop),cols:Number(list.dataset.columns)};
  });
  assert.ok(bounds.safe&&bounds.height>95&&bounds.ratio===67,JSON.stringify(bounds));
  return bounds;
}
try{
  const page=await launch(true,true);
  const pulse=await pad(page);
  const view=key=>page.waitForSelector('#gosterHome[data-page='+key+']');
  await view('desk');
  await page.waitForSelector('#hSleeve:visible');
  await page.waitForSelector('#hDeck[data-art=true]');
  await page.click('#hFlip');await page.click('#hFlip');
  await pulse(5);await view('movies');
  await tile(page);await pulse(15,13);
  const chosen=await tile(page);
  assert.ok(chosen.offset>0);
  await pulse(0);await page.waitForSelector('#filmDialog[open]');
  await pulse(1);await page.waitForSelector('#filmDialog:not([open])',{state:'attached'});
  assert.equal((await tile(page)).id,chosen.id);
  await pulse(5);await view('music');
  await page.waitForSelector('#htoggle[aria-label=Pause]');
  await pulse(2);await page.waitForSelector('#htoggle[aria-label=Play]');
  await pulse(7);await page.waitForFunction(()=>document.querySelector('#hTrack').textContent==='After next');
  await pulse(6);await page.waitForFunction(()=>document.querySelector('#hTrack').textContent==='After previous');
  assert.equal(await page.locator('#hListen').getAttribute('href'),'https://music.youtube.com/');
  await page.click('#hLists');
  await page.fill('#hName','Playlist A');await page.fill('#hURL','https://other.example/playlist?list=PLsynthetic');
  await page.click('#hInspector .h-primary');assert.equal(await page.locator('#hInspector .h-links a').count(),0);
  await page.fill('#hURL','https://music.youtube.com/playlist?list=PLsynthetic&private=ignored');
  await page.click('#hInspector .h-primary');
  assert.equal(await page.locator('#hInspector .h-links a').getAttribute('href'),'https://music.youtube.com/playlist?list=PLsynthetic');
  assert.ok(!(await page.evaluate(()=>localStorage.getItem('gm-home-playlists-v1'))).includes('ignored'));
  await page.locator('#hURL').evaluate(el=>{
    const transfer=new DataTransfer();
    transfer.setData('text/html','<img src="https://private.invalid/img" onerror="window.bad=true">'+
      '<a href="https://music.youtube.com/playlist?list=PLsynthetic">Existing</a>'+
      '<a href="https://other.example/playlist?list=PLwrong">Ignore</a>'+
      '<a href="https://music.youtube.com/playlist?list=PLone001&si=secret">One</a>'+
      '<a href="https://www.youtube.com/playlist?list=PLone001">Duplicate</a>'+
      '<a href="https://music.youtube.com/playlist?list=PLtwo002">Two</a>');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:transfer,bubbles:true,cancelable:true}));
  });
  assert.equal(await page.locator('#hInspector .h-primary').textContent(),'Pin 2 playlists');
  assert.equal(await page.locator('#hInspector .h-links strong').count(),2);
  await page.locator('#hInspector .h-links button').last().click();
  await page.click('#hInspector .h-primary');
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('gm-home-playlists-v1'))),[
    {id:'PLone001',label:'One'},{id:'PLsynthetic',label:'Playlist A'}]);
  assert.equal(await page.evaluate(()=>window.bad),undefined);
  await pulse(1,5);await view('games');
  assert.equal((await tile(page)).id,games[0].id);
  await pulse(2);await page.waitForSelector('.h-pin');
  await pulse(0);await page.waitForSelector('#hLaunch:focus');
  assert.ok(!calls.some(b=>b.action==='launch'));
  await pulse(0);await page.waitForSelector('#hInspector',{state:'hidden'});
  assert.equal(calls.filter(b=>b.action==='launch').length,1);
  await pulse(7);
  assert.equal(await page.locator('#hCollection .h-tile').count(),1);
  await pulse(6);
  console.log('Hub gamepad verified film selection and return, media transport, sanitized playlist pins, game pinning and explicit launch');
  for(const [width,height] of [[1280,720],[1920,1080],[3840,2160],[960,650],[440,845]]){
    await page.setViewportSize({width,height});
    await page.click('[data-view=games]');
    await page.waitForTimeout(120);
    const a=await tile(page);
    await pulse(15,13);
    const b=await tile(page);
    assert.equal(b.id,games[a.cols+1].id);
    await pulse(12,14);
    assert.equal((await tile(page)).id,games[0].id);
  }
  await page.setViewportSize({width:1280,height:720});
  await pulse(1);await view('desk');await pulse(1);
  await page.waitForSelector('#gosterHome',{state:'hidden'});
  await page.click('#toolsMenu>summary');
  await page.click('#openGosterHome');
  await page.waitForSelector('#hDeck[data-rendered=deck]');
  await page.click('[data-view=games]');
  await page.waitForSelector('.h-tile .h-pin');
  if(await page.evaluate(()=>!!window.documentPictureInPicture)){
    const floating=page.context().waitForEvent('page');
    await page.click('#hMini');
    const dock=await floating;
    await dock.setViewportSize({width:506,height:86});
    await dock.waitForSelector('#mToggle');
    await dock.waitForFunction(()=>getComputedStyle(document.body).display==='grid',null,{timeout:3200});
    assert.equal(await dock.locator('#mTitle').textContent(),track.title);
    await dock.waitForSelector('#mSleeve:visible');
    for(const [width,height] of [[506,86],[384,86],[270,120]]){
      await dock.setViewportSize({width,height});
      assert.ok(await dock.evaluate(()=>document.documentElement.scrollWidth===innerWidth&&
        document.documentElement.scrollHeight===innerHeight&&
        document.querySelector('[data-jump="games"]').getBoundingClientRect().right<=innerWidth));
    }
    const nextLabel=track.playing?'Play':'Pause';
    await dock.click('#mToggle');
    await dock.waitForSelector('#mToggle[aria-label="'+nextLabel+'"]',{timeout:3000});
    await dock.click('[data-jump="movies"]');await view('movies');
    await dock.click('[data-jump="games"]');await view('games');
    assert.equal(calls.filter(b=>b.action==='launch').length,1);
    await page.click('#hClose');
    await page.waitForFunction(()=>!window.documentPictureInPicture.window);
    console.log('Mini dock styled at 3 widths, music controls and app links passed with automatic close');
  }
  await page.close();
  console.log('Whole cover + caption, column tracking, 720p/1080p/4K and small-window checks, reopen after close passed');
  const fallback=await launch(false,false);
  await fallback.click('[data-view=games]');
  await fallback.keyboard.press('ArrowRight');await tile(fallback);
  await fallback.click('#hClose');await fallback.waitForSelector('#gosterHome',{state:'hidden'});
  assert.equal(await fallback.evaluate(()=>location.hash),'');
  assert.deepEqual(errors,[]);
  console.log('Desktop keyboard and no-WebGL mode passed');
}finally{
  await browser.close();await host.close();rmSync(directory,{recursive:true,force:true,maxRetries:3});
}
