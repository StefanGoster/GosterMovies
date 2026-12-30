// End-to-end Windows test. Only generated media, a loopback peer, a temporary
// library and isolated Chrome profiles. No real controller required.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from './browser.mjs';
import { withoutPads } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { sample, seed } from './seed.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-direct-test-'));
const video = await sample({duration:45});
const peer = await seed({
  'Two.E10.1080p.mkv': Buffer.alloc(1500),
  'Two.E2.1080p.mkv': video,
  'Notes.txt': Buffer.from('No video'),
}, { metadata: true, privateTorrent: false });
const options = { port:0, directory, config:{trackers:[peer.announce]}, testing:{fixtures:new Map()} };
const errors = [];
let host, browser, page;
async function connect(width) {
  host = await startHost(options);
  page = await browser.newPage({viewport:{width,height:width > 600 ? 720 : 844}});
  page.setDefaultTimeout(18000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route => route.request().url().startsWith(host.origin + '/') ? route.continue() : route.abort());
  await page.goto(host.origin);
  await page.waitForFunction(()=>window.gmSynced && window.GosterTorrents);
}
async function frame(seconds) {
  await page.waitForFunction(at => {
    const v = document.querySelector('#playerVideo');
    return !v.paused && !v.seeking && v.currentTime > at && v.videoHeight === 1080 &&
      v.getVideoPlaybackQuality().totalVideoFrames > 6 && document.querySelector('#playerDialog.ready');
  },seconds);
}
async function press(i) {
  await page.evaluate(async i => {
    const tick = () => new Promise(done=>requestAnimationFrame(done));
    for (const on of [true,false]) {
      window.pad.buttons[i].pressed = on;
      await tick(); await tick();
    }
  },i);
}
async function tone(target) {
  const hz = await page.evaluate(async () => {
    if (!window.analyser) {
      const context = new AudioContext();
      await context.resume();
      const meter = window.analyser = context.createAnalyser();
      meter.fftSize = 8192;
      context.createMediaElementSource(document.querySelector('#playerVideo')).connect(meter);
      meter.connect(context.destination);
    }
    await new Promise(done=>setTimeout(done,750));
    const bins = new Float32Array(window.analyser.frequencyBinCount);
    window.analyser.getFloatFrequencyData(bins);
    return bins.indexOf(Math.max(...bins))*window.analyser.context.sampleRate/window.analyser.fftSize;
  });
  assert.ok(Math.abs(hz-target)<10, 'Measured '+hz+' Hz, expected '+target);
  console.log('Measured Hz',hz);
}

async function crossScreenAndRestart(){
  const request={quality:'auto',capabilities:{h264:true}};
  async function start(dir){
    return startHost({...options,directory:dir,testing:{...options.testing,
      resumeDelayMs:100,cacheOptions:{blockBytes:512*1024}}});
  }
  async function select(api){
    const pack=await api('torrents',{action:'inspect',file:peer.torrent.toString('base64')});
    const id=pack.videos[0].id;
    await api('torrents',{action:'choose',ticket:pack.ticket,id});
    return {...request,id};
  }
  const before=peer.stats().metadataBlocks;
  let other=await start(mkdtempSync(join(directory,'join-')));
  const api=(...args)=>other.player.api(...args);
  try {
    const req=await select(api);
    const job=api('prepare',{...req,request:'phone',background:true,resumeOnStartup:true});
    assert.equal((await api('cache')).preparation.selecting,true);
    const [prepared,taken]=await Promise.all([job,api('play',{...req,request:'tablet'})]);
    assert.ok(prepared.background);
    assert.notEqual(prepared.session,taken.session);
    assert.equal(other.player.active.media.id,req.id);
    assert.equal(other.player.active.file.name,'Two.E2.1080p.mkv');
    await api('cancel',{request:'phone'});
    assert.equal(other.player.active.session,taken.session);
    await api('stop',{session:taken.session});
    console.log('A Play request joined an in-flight file preparation, late cancel left the new session alone');
  } finally {await other.close();}
  const dir=mkdtempSync(join(directory,'restart-'));
  other=await start(dir);
  try {
    const req=await select(api);
    const saved=await api('prepare',{...req,request:'pc',background:true,resumeOnStartup:true});
    assert.equal(saved.resumeOnStartup,true);
    const [first]=(await api('cache')).items;
    assert.ok(first.contiguous>0&&!first.complete);
    await other.close();
    other=await start(dir);
    let final;
    for(let i=0;i<180;i++){
      final=await api('cache');
      if(final.items[0]?.complete||final.job?.status==='failed')break;
      await delay(200);
    }
    assert.equal(final.items.length,1);
    assert.equal(final.items[0].id,req.id);
    assert.equal(final.items[0].complete,true);
    assert.equal(final.items[0].contiguous,first.total);
    assert.equal(before,peer.stats().metadataBlocks);
    console.log('An explicitly authorized restart finished the exact file from saved metadata',first.contiguous,'to',first.total);
  } finally {await other.close();}
}

async function stop() {
  await page.click('#playerStop');
  await page.waitForSelector('#playerDialog',{state:'hidden'});
  for(let i=0;i<100 && host.player.busy;i++) await delay(100);
  assert.equal(host.player.busy,false);
}
try {
  browser = withoutPads(await chromium.launch({
    channel:'chrome',headless:true,args:['--mute-audio','--autoplay-policy=no-user-gesture-required'],
  }));
  await connect(1280);
  await page.evaluate(async () => {
    const pad = window.pad = { mapping:'standard',connected:true,index:0,axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0})) };
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    dispatchEvent(new Event('gamepadconnected'));
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  });
  await press(10);
  await page.waitForSelector('#torrentDialog[open]');
  await page.setInputFiles('#torrentFile',{name:'Clip.torrent',mimeType:'application/x-bittorrent',buffer:peer.torrent});
  await page.waitForSelector('.torrent-row:focus');
  assert.deepEqual(await page.locator('.torrent-row strong').allTextContents(), ['Two E2 1080p','Two E10 1080p']);
  assert.equal(peer.stats().requests,0);
  await press(0);
  await page.waitForSelector('#torrentPlay:focus');
  await press(15);
  await press(15);
  await press(0);
  assert.equal(await page.locator('#torrentResume').getAttribute('aria-pressed'),'true');
  await press(14);await press(14);
  const started = performance.now();
  await press(0);
  await frame(0.3);
  console.log('File to moving 1080p picture, ms', Math.round(performance.now()-started));
  const id = host.player.active.media.id;
  assert.equal(host.player.active.file.name,'Two.E2.1080p.mkv');
  assert.equal(host.player.active.language,'eng');
  assert.equal(await page.locator('#playerSource').isVisible(),false);
  await tone(880);
  await press(5);
  await frame(11);
  await page.selectOption('#playerAudio','1');
  await page.waitForFunction(()=>document.querySelector('#playerAudio').value === '1' && document.querySelector('#playerDialog.ready'));
  await frame(11.5);
  assert.equal(host.player.active.language,'fra');
  await tone(440);
  await stop();
  const progress = (await host.player.api('progress')).items[0];
  assert.equal(progress.id,id);
  assert.ok(progress.position>=10);
  console.log('Stopped, saved at',progress.position);
  await page.close();
  await host.close();
  await connect(390);
  await page.click('#toolsMenu>summary');
  await page.click('#torrentOpen');
  await page.waitForSelector('.torrent-row');
  assert.equal(await page.locator('.torrent-row').count(),1);
  assert.ok(await page.evaluate(()=>document.querySelector('#torrentDialog').scrollWidth<=document.querySelector('#torrentDialog').clientWidth+1));
  await page.click('.torrent-row');
  await page.waitForSelector('#torrentPlay:text("Resume")');
  assert.equal(await page.locator('#torrentResume').getAttribute('aria-pressed'),'false');
  const previousMetadata=peer.stats().metadataBlocks;
  await page.click('#torrentPlay');
  await frame(progress.position-1);
  assert.equal(peer.stats().metadataBlocks,previousMetadata,'Reopening the saved .torrent should reuse verified info');
  assert.equal(host.player.active.media.id,id);
  assert.equal(host.player.active.language,'fra');
  await stop();
  console.log('New browser profile, restarted PC test host and exact saved file resume passed');
  await page.click('#toolsMenu>summary');
  await page.click('#torrentOpen');
  await page.fill('#torrentLink','magnet:?xt=urn:btih:'+peer.hash+'&tr=https%3A%2F%2Finvalid.example');
  await page.click('#torrentCheck');
  await page.waitForSelector('#torrentBack:visible');
  assert.ok(peer.stats().metadataBlocks>0);
  await page.click('.torrent-row:first-child');
  const requests = peer.stats().requests;
  await page.click('#torrentPlay');
  await frame(progress.position-1);
  assert.equal(host.player.active.media.id,id);
  assert.ok(peer.stats().requests<=requests+1);
  await stop();
  await page.click('#toolsMenu>summary');
  await page.click('#torrentOpen');
  await page.click('.torrent-row');
  await page.click('#torrentForget');
  await page.click('#torrentForget');
  await page.waitForSelector('#torrentStatus:text("Shortcut removed")');
  assert.equal((await host.player.api('torrents',{action:'list'})).items.length,0);
  assert.equal((await host.player.api('progress')).items[0].id,id);
  assert.equal((await host.player.api('cache')).items.length,1);
  assert.deepEqual(errors,[]);
  console.log('Magnet metadata, saved copy reuse, removal without losing progress or cache passed');
  await crossScreenAndRestart();
} catch(e) {
  if(page && !page.isClosed()) console.log(await page.evaluate(()=>({
    focus: document.activeElement.id, status:document.querySelector('#torrentStatus')?.textContent,
    player:document.querySelector('#playerStatus')?.textContent, current:document.querySelector('video')?.currentTime
  })),errors);
  throw e;
} finally {
  await browser?.close();
  await host?.close();
  peer.close();
  rmSync(directory,{recursive:true,force:true,maxRetries:5});
}
