// Opt in on Windows with the connector installed, before enabling it in
// a personal browser. Uses a disposable test profile and synthetic pages.
import {browserMusic,musicDirectory} from '../server/music-link.mjs';
import {chromium} from './browser.mjs';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

if(process.platform!=='win32'||process.argv[2]!=='--installed'){console.log('Use --installed on a Windows test install.');process.exit(0);}
const root=musicDirectory(),dir=join(root,'Player');
const {origin}=JSON.parse(await readFile(join(root,'bridge.json'),'utf8'));
const tool=join(process.env.LOCALAPPDATA,'ms-playwright');
const binary=process.env.GOSTER_TEST_CHROMIUM||join(tool,(await readdir(tool)).filter(t=>/^chromium-\d+$/.test(t)).sort().at(-1),'chrome-win64','chrome.exe');
const profile=await mkdtemp(join(tmpdir(),'goster-local-chrome-'));
const bridge=browserMusic();
let context;
async function until(predicate,ms=11500){
  const end=Date.now()+ms;
  while(Date.now()<end){const value=await predicate();if(value)return value;await wait(150);}
  throw Error('Test condition timed out');
}
try{
  context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:binary,
    ignoreDefaultArgs:['--disable-extensions'],args:['--load-extension='+dir,'--disable-extensions-except='+dir,
    '--host-resolver-rules=MAP * ~NOTFOUND','--disable-background-networking','--disable-component-update','--no-default-browser-check','--mute-audio']});
  await context.route('https://**/*',route=>route.fulfill({status:200,contentType:'text/html',body:
    '<ytmusic-player-bar><div class="title">Test arrival</div><div class="byline">Fixture</div><button class="next-button" onclick="window.count=(window.count||0)+1">Next</button></ytmusic-player-bar>'}));
  const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:10000});
  assert.equal(worker.url(),origin+'worker.mjs');
  const setup=await worker.evaluate(async()=>{
    self.fetches=0;
    self.fetch=async u=>{
      self.fetches++;
      const c=new OffscreenCanvas(480,360),g=c.getContext('2d');
      g.fillStyle='#54280c';g.fillRect(0,0,480,360);g.fillStyle='#fcd480';g.fillRect(90,90,100,180);
      return new Response(await c.convertToBlob({type:'image/png'}));
    };
    self.fail='';
    const native=chrome.runtime.connectNative.bind(chrome.runtime);
    chrome.runtime.connectNative=(...args)=>{
      const p=native(...args);
      p.onDisconnect.addListener(()=>{self.fail=chrome.runtime.lastError?.message||'Closed';});
      return p;
    };
    return await chrome.permissions.getAll();
  });
  assert.equal(setup.origins.length,3);
  const popup=await context.newPage();popup.on('pageerror',e=>console.log(e.message));await popup.goto(origin+'choose.html');
  await popup.waitForSelector('#sites label:nth-child(7)',{timeout:5000});
  assert.equal(await popup.locator('input:checked').count(),1);
  const page=await context.newPage();
  await page.goto('https://music.youtube.com/watch?v=0abcde01234');
  await page.evaluate(()=>{
    navigator.mediaSession.metadata=new MediaMetadata({title:'Test arrival',artist:'Fixture',artwork:[{src:'https://i.ytimg.com/vi/0abcde01234/mqdefault.jpg',sizes:'320x180',type:'image/jpeg'}]});
    navigator.mediaSession.playbackState='playing';
    document.dispatchEvent(new Event('playing'));
  });
  const now=await until(async()=>{
    const x=await bridge.snapshot();
    if(x?.track.title==='Test arrival'&&x?.image)return x;
  }).catch(async e=>{
    const x=await bridge.snapshot();
    console.log('Metadata available',!!x,'Image available',!!x?.image,'Worker diagnostics',await worker.evaluate(()=>[self.fetches,self.fail]));
    throw e;
  });
  const jpg=Buffer.from(now.image.split(',')[1],'base64');
  assert.ok(jpg.length>500&&jpg[0]===255&&jpg[1]===216);
  assert.equal(now.track.artist,'Fixture');assert.equal(now.track.next,true);
  assert.equal((await bridge.control('next',now.track.id)).ok,true);
  assert.equal(await page.evaluate(()=>window.count),1);
  await page.evaluate(()=>{
    document.querySelector('.title').textContent='Second track';
    navigator.mediaSession.metadata=new MediaMetadata({title:'Second track',artist:'Elsewhere',artwork:[{src:'https://unsupported.example/x.jpg'}]});
    document.dispatchEvent(new Event('durationchange'));
  });
  await until(async()=>{const x=await bridge.snapshot();return x?.track.title==='Second track'&&!x.image;});
  assert.equal((await bridge.control('next',now.track.id)).ok,false);
  assert.equal(await page.evaluate(()=>window.count),1);
  assert.equal(await worker.evaluate(()=>self.fetches),1);
  await page.evaluate(()=>{
    navigator.mediaSession.metadata=new MediaMetadata({title:'Second track',artist:'Elsewhere',artwork:[{src:'https://lh3.googleusercontent.com/FastFrame=w544-h544-l90-rj'}]});
    document.dispatchEvent(new Event('durationchange'));
  });
  await until(async()=>{const x=await bridge.snapshot();return x?.track.title==='Second track'&&x.image;});
  const other=await context.newPage();
  await other.goto('https://music.youtube.com/watch?v=1abcde01234');
  await other.evaluate(()=>{
    document.querySelector('.title').textContent='Other player';
    navigator.mediaSession.metadata=new MediaMetadata({title:'Other player',artist:'Someone',artwork:[]});
    navigator.mediaSession.playbackState='playing';
    document.dispatchEvent(new Event('playing'));
  });
  const second=await until(async()=>{const x=await bridge.snapshot();if(x?.track.title==='Other player'&&!x.image)return x;});
  assert.equal((await bridge.control('next',second.track.id)).ok,true);
  assert.equal(await other.evaluate(()=>window.count),1);
  assert.equal(await page.evaluate(()=>window.count),1);
  await other.close();
  await until(async()=>{const x=await bridge.snapshot();return x?.track.title==='Second track'&&x.image;});
  await page.close();
  await until(async()=>!(await bridge.snapshot()));
  console.log('Passed native Chrome path. Popup, optional sites off, metadata, cropped cover, correct action, rejected late click, blocked outside art, closed tab.');
}finally{
  bridge.close();await context?.close();
  await rm(profile,{force:true,recursive:true,maxRetries:5});
}
