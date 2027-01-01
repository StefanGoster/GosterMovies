// PC application with only fake session, game actions, and artwork. No game,
// Windows account, native picker, playlist or external player is opened.
import { chromium } from './browser.mjs';
import { withoutPads, pad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const directory=mkdtempSync(join(tmpdir(),'gm-desktop-'));
const calls=[],errors=[];
let sleeveData,online=true,extra=[],deferCover=false;
const games=Array.from({length:53},(_,i)=>({title:'Game '+i,id:String(i).padStart(64,'0'),portrait:true,
  store:i%2?'Epic':'Steam',cover:i%8===2?null:'/set-cirrus.webp',reverse:'/set-reading.webp',logo:'/set-north.webp'}));
const track={id:'e'.repeat(64),title:'Test signal',artist:'Test only',duration:280,seconds:142,playing:true,
  toggle:true,next:true,previous:true,player:'Chrome'};
const desktop={async command(body){
  calls.push(body);
  const {action,id}=body;
  if(action==='sessions')return {available:online,sessions:online?[...extra,track]:[]};
  if(action==='games')return {games};
  if(action==='sleeve'&&extra.some(s=>s.id===id))return {image:''};
  if(action==='sleeve'&&id===track.id)return {image:deferCover?'':sleeveData};
  if(action==='launch'){assert.equal(id,games[0].id);return {requested:true};}
  assert.equal(id,track.id);
  if(action==='toggle')track.playing=!track.playing;
  if(action==='next'||action==='previous')track.title='After '+action;
  return {ok:true};
}};
const host=await startHost({directory,port:0,config:{},testing:{desktop,catalogFetch:async()=>Response.json({})}});
const browser=withoutPads(await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']}));
async function launch(tv,webgl,legacy=true){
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
  await page.addInitScript(({tv,webgl,legacy})=>{
    localStorage.setItem('gostermovies:display:v1',JSON.stringify({version:1,tv}));
    // The original grid remains an explicit library preference. The
    // default 3D path has its own end-to-end shelf test.
    if(legacy){
      localStorage.setItem('gm-home-library-v1',JSON.stringify('covers'));
      localStorage.setItem('gm-home-instrument-v1',JSON.stringify('deck'));
    }
    if(!webgl){
      const original=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:original.call(this,type,...args);};
    }
  },{tv,webgl,legacy});
  await page.goto(host.origin+'/#desktop');
  await page.waitForFunction(()=>window.gmSynced&&document.getElementById('gosterHome')?.open&&document.getElementById('hArcade')?.textContent);
  assert.equal(await page.title(),'Goster Home Library');
  assert.equal(await page.locator('link[rel="icon"]').getAttribute('href'),'library-mark.svg');
  assert.ok(await page.locator('.h-wordmark img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
  await page.waitForSelector(webgl?'#hDeck[data-rendered='+(legacy?'deck':'classic')+']':'#gosterHome.no-deck');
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
async function listening(){
  // A full run has already exercised transport and game launch in the
  // grid. Start the wheel regression with its own command history.
  calls.length=0;
  Object.assign(track,{title:'Test signal',playing:true});
  const page=await launch(true,true,false),pulse=await pad(page);
  const option=key=>page.waitForSelector('#hDeck[data-option="'+key+'"]');
  const screen=name=>page.waitForSelector('#hDeck[data-classic='+name+']');
  await option('Music');
  await page.waitForSelector('#hDeck[data-art=true]');
  const [x,y,r]=(await page.locator('#hDeck').getAttribute('data-wheel')).split(',').map(Number);
  assert.ok(x>650&&y>250&&r>56);
  const mouse=page.mouse;
  const point=a=>[x+Math.sin(a)*.76*r,y-Math.cos(a)*.76*r];
  await mouse.move(...point(2.95));await mouse.down();
  for(const a of [3.13,-3.05,-2.9,-2.82])await mouse.move(...point(a));
  await mouse.up();
  await option('Rooms');
  assert.equal(calls.filter(call=>['toggle','next','previous'].includes(call.action)).length,0);
  await mouse.click(x,y);await screen('rooms');
  const old=await page.locator('#hDeck').getAttribute('data-room');
  await mouse.click(x+.75*r,y);await mouse.click(x,y);
  await screen('home');
  assert.notEqual(await page.locator('#hDeck').getAttribute('data-room'),old);
  await mouse.click(x,y+.75*r);
  await page.waitForSelector('#htoggle[aria-label=Play]');
  await mouse.click(x,y+.75*r);
  await page.waitForSelector('#htoggle[aria-label=Pause]');
  await page.click('#hWheel');
  await pulse(13);await option('Movies');await pulse(0);
  await page.waitForSelector('#cabinet canvas[data-pose=shelf]');
  await pulse(0);await page.waitForSelector('#cabinet canvas[data-pose=open]');
  await pulse(10);await page.waitForSelector('#cabinet canvas[data-pose=back]');
  await pulse(1,1);await page.waitForSelector('#cabinet',{state:'detached'});
  await page.click('#hDock [data-view=games]');
  await page.waitForSelector('#cabinet.is-games canvas[data-real=true]');
  await pulse(0);await page.waitForSelector('#cabinet.is-games canvas[data-pose=open]');
  await page.click('#cabinet [data-op=wrap]');
  const jpeg=await page.evaluate(()=>{
    const c=document.createElement('canvas');c.width=1500;c.height=1000;
    const p=c.getContext('2d');
    for(const [x,w,color] of [[0,712,'#772233'],[712,76,'#ffdcaa'],[788,712,'#295daa']]){
      p.fillStyle=color;p.fillRect(x,0,w,1000);
    }
    return c.toDataURL('image/jpeg').split(',')[1];
  });
  const chooser=page.waitForEvent('filechooser');
  await page.getByRole('button',{name:'Choose a sleeve'}).click();
  await (await chooser).setFiles({name:'wrap.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
  await page.waitForSelector('#cabinet canvas[data-jacket=personal][data-pose=open]');
  await page.click('#cabinet [data-op=wrap]');
  const readSide=()=>page.locator('.cab-reader canvas').evaluate(el=>{
    const ctx=el.getContext('2d');
    return [.2,.5,.8].map(pos=>{
      const [r,g,b]=ctx.getImageData(Math.floor(el.width*pos),el.height/2,1,1).data;
      return b>r?'front':g>145?'spine':'back';
    });
  });
  assert.deepEqual(await readSide(),['back','spine','front']);
  await pulse(15,0);
  assert.deepEqual(await readSide(),['back','back','back']);
  await pulse(15,0);
  assert.deepEqual(await readSide(),['front','front','front']);
    await pulse(15,0);
    await page.waitForSelector('.cab-sheet.closer');
    const origin=()=>page.locator('.cab-sheet canvas').evaluate(node=>node.style.transformOrigin);
    const middle=await origin();
    await pulse(12,15);
    assert.notEqual(await origin(),middle);
    await pulse(1);
    await page.waitForSelector('.cab-sheet:not(.closer)');
    assert.equal(await page.locator('#cabinet').isVisible(),true);
  await page.getByRole('button',{name:'Use original artwork'}).click();
  assert.equal(await page.locator('.cab-reader canvas').count(),0);
  await page.waitForSelector('#cabinet canvas[data-jacket=jacket][data-pose=open]');
  await page.focus('#shelfInspect');await pulse(0);
  await page.waitForSelector('#hLaunch:focus');
  assert.ok(!calls.some(call=>call.action==='launch'));
  await pulse(1);await page.click('#hShelf');
  await page.waitForSelector('#cabinet.is-games canvas[data-ready=true]');
  await page.click('#cabinet [data-op=manage]');await page.waitForSelector('#hCollection .h-tile:focus');
  await page.click('#hDock [data-view=desk]');
  for(const key of ['vinyl','deck','classic']){
    await page.click('#hMachines [data-instrument='+key+']');
    await page.waitForSelector('#hDeck[data-rendered='+key+']');
    await page.click('#hFlip');
    if(key!=='vinyl')await page.click('#hFlip');
  }
  for(const [width,height] of [[1280,720],[1920,1080],[2560,1440],[1080,1920],[920,660],[810,1080],[390,844]]){
    await page.setViewportSize({width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.deepEqual(await page.evaluate(()=>{
      const panel=document.querySelector('#hLanding').getBoundingClientRect(),dock=document.querySelector('#hDock').getBoundingClientRect();
      const outside=[];
      for(const el of document.querySelectorAll('#hTransport button,#hKnobs button')){
        if(!el.getClientRects().length)continue;
        const b=el.getBoundingClientRect();
        if(b.left<0||b.right>innerWidth||b.top<0||b.bottom>dock.top||
          (el.closest('#hTransport')&&(b.bottom>panel.bottom+1||b.top<panel.top-1))||
          !el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))outside.push(el.id||el.textContent);
      }
      return outside;
    }),[],width+' × '+height+' control clipped');
  }
  await page.close();
  console.log('Classic wheel seam, media controls, room choice, gamepad handoff, movies, games, private scan import/revert and player sizes passed');
}
async function localPlayback(){
  online=false;calls.length=0;
  const page=await launch(true,true,false);
  await page.waitForSelector('#hRetry');
  const pulse=await pad(page);
  await page.evaluate(()=>{
    const make=URL.createObjectURL.bind(URL),remove=URL.revokeObjectURL.bind(URL);
    const held=window.held=new Set();
    URL.createObjectURL=value=>{
      const result=make(value);
      if(value instanceof File)held.add(result);
      return result;
    };
    URL.revokeObjectURL=value=>{held.delete(value);remove(value);};
  });
  const silent=Buffer.alloc(44+16000*30);
  for(const [off,value] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])silent.write(value,off);
  for(const [off,v] of [[4,silent.length-8],[16,16],[24,8000],[28,16000],[40,silent.length-44]])silent.writeUInt32LE(v,off);
  for(const [off,v] of [[20,1],[22,1],[32,2],[34,16]])silent.writeUInt16LE(v,off);
  const audio=(name,buffer=silent)=>({name:name+'.wav',mimeType:'audio/wav',buffer});
  const chooser=page.waitForEvent('filechooser');await page.click('#hLocal');
  await (await chooser).setFiles([audio('Fixture - First'),audio('Broken',Buffer.alloc(128)),audio('Fixture - Last')]);
  const playing=label=>page.waitForFunction(s=>document.getElementById('hTrack').textContent===s&&
    document.getElementById('hLive').dataset.playing==='true'&&+document.getElementById('hSeek').max>29,label);
  await playing('First');
  await page.waitForFunction(()=>+document.getElementById('hSeek').value>.5);
  await page.click('#htoggle');await page.waitForSelector('#htoggle[aria-label=Play]');
  await page.click('#hWheel');await pulse(0,0);
  await page.waitForSelector('#hDeck[data-classic=now]');
  const position=async()=>Number(await page.inputValue('#hSeek'));
  const start=await position();await pulse(13);
  assert.ok(Math.abs(await position()-start-5)<.2);
  await pulse(12);
  assert.ok(Math.abs(await position()-start)<.2);
  await pulse(1);
  await page.locator('#hSeek').evaluate(el=>{el.value=12;el.dispatchEvent(new Event('input',{bubbles:true}));});
  for(const key of ['deck','vinyl','classic']){
    await page.click('#hMachines [data-instrument='+key+']');
    await page.waitForSelector('#hDeck[data-rendered='+key+']');
    assert.ok(Math.abs(await position()-12)<.15);
  }
  await page.click('#hnext');await playing('Last');
  await page.click('#hLocal');await page.waitForSelector('#hQueue button[aria-current=true]');
  assert.equal(await page.locator('#hQueue button').count(),2);
  await page.locator('#hQueue button').first().click();await playing('First');
  await page.evaluate(()=>document.getElementById('playerDialog').showModal());
  await page.waitForSelector('#htoggle[aria-label=Play]',{state:'attached'});
  await page.evaluate(()=>document.getElementById('playerDialog').close());
  assert.ok(!calls.some(c=>c.id?.startsWith('local-')));
  assert.ok(await page.evaluate(()=>held.size===1&&!JSON.stringify(localStorage).includes('Fixture - First')));
  await page.click('#hSource');
  await page.waitForSelector('#hRetry');
  assert.equal(await page.evaluate(()=>held.size),0);
  await page.setInputFiles('#hFileInput',[audio('Second queue')]);await playing('Second queue');
  await page.click('#hClose');await page.waitForFunction(()=>held.size===0);
  await page.close();online=true;
  console.log('Silent files, actual audio clock, wheel seek, three players, skipped bad file, queue, video handoff, eject and close passed');
}
try{
  if(process.argv.includes('--local-audio')){
    await localPlayback();assert.deepEqual(errors,[]);
  }else if(process.argv.includes('--listening')){
    await listening();assert.deepEqual(errors,[]);
  }else{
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
  assert.match(await fallback.title(),/^GosterMovies/);
  assert.equal(await fallback.locator('link[rel="icon"]').getAttribute('href'),'brand-mark.svg');
  assert.deepEqual(errors,[]);
  const change=async key=>{
    await fallback.evaluate(key=>{location.hash=key;},key);
    await fallback.waitForSelector('#gosterHome[open][data-page='+key.split('/')[1]+']');
  };
  await change('desktop/movies');await change('desktop/music');await change('desktop/games');
  // Desktop links share one document. Going back from a title must
  // preserve the previous shelf. Repeat the very same native request.
  await fallback.evaluate(id=>{location.hash='title='+id;},chosen.id);
  for(let attempt=0;attempt<2;attempt++){
    if(attempt)await fallback.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));
    await fallback.waitForSelector('#filmDialog[open]');
    assert.ok((await fallback.locator('#filmTitle').textContent()).trim());
    await fallback.keyboard.press('Escape');
    await fallback.waitForSelector('#filmDialog',{state:'hidden'});
    await fallback.waitForSelector('#gosterHome[open][data-page=games]');
  }
  assert.ok(await fallback.evaluate(()=>window.gmSynced));
  assert.deepEqual(errors,[]);
  await fallback.close();
  console.log('Desktop keyboard and no-WebGL mode passed');
  online=false;
  const retry=await launch(false,true,false);
  await retry.waitForSelector('#hRetry');
  assert.equal(await retry.isVisible('#hTransport'),false);
  assert.equal(await retry.locator('#hListen').getAttribute('href'),'https://music.youtube.com/');
  for(const [width,height] of [[1080,1920],[390,844],[1280,720]]){
    await retry.setViewportSize({width,height});
    await retry.waitForFunction(()=>['hRetry','hListen'].every(id=>{
      const r=document.getElementById(id).getBoundingClientRect();
      return r.width>0&&r.top>0&&r.right<innerWidth&&r.bottom<innerHeight;
    }));
  }
  online=true;deferCover=true;
  track.playing=true;
  extra=[{...track,id:'a'.repeat(64),player:'YouTube Music',title:'Other player',playing:false}];
  await retry.click('#hRetry');await retry.waitForSelector('#hTransport');
  assert.equal(await retry.isVisible('#hRetry'),false);
  const label=title=>retry.waitForFunction(t=>document.querySelector('#hTrack').textContent===t,title);
  await label(track.title);
  assert.equal(await retry.locator('#hSleeve').getAttribute('src'),null);
  deferCover=false;await retry.waitForSelector('#hDeck[data-art=true]');
  const focus=()=>retry.evaluate(()=>window.dispatchEvent(new Event('focus')));
  track.playing=false;extra[0].playing=true;await focus();await label('Other player');
  await retry.click('#hSource');await label(track.title);await focus();
  await retry.waitForTimeout(450);await label(track.title);
  online=false;await focus();await retry.waitForSelector('#hRetry');
  assert.equal(await retry.locator('#hTrack').textContent(),track.title);
  assert.equal(await retry.locator('#htoggle').isDisabled(),true);
  extra=[];track.playing=true;online=true;
  await retry.click('#hRetry');await retry.waitForSelector('#htoggle:enabled');await label(track.title);
  await retry.close();
  console.log('Active player selection, explicit choice, recovery and late cover passed');
  console.log('Offline music launch link, portrait controls and media session retry passed');
  }
  if(!process.argv.includes('--listening')&&!process.argv.includes('--local-audio')){
    await localPlayback();await listening();assert.deepEqual(errors,[]);
  }
}finally{
  await browser.close();await host.close();rmSync(directory,{recursive:true,force:true,maxRetries:3});
}
