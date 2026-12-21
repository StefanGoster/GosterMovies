// Isolated display tests. No installed library, network artwork, gamepad or media.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-worlds-'));
const host = await startHost({ port: 0, directory, testing: {
  catalogSearch: async () => ({}),
  offline: { probe: async () => true, fetchImpl: async () => { throw Error('Offline'); } },
}, config: { sources: [] } });
const browser = await chromium.launch({ channel:'chrome', headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader'] });
const styles = 'drift bloom metro prism motor ripple vault polaroid fold drive'.split(' ');
const errors = [];
const canvas = '.collection-ready div.collection-stage';
const picks = '.home-feature-switcher .feature-switch';
const heroId = page => page.locator('.home-hero').getAttribute('data-movie-id');
const pickId = (page,i) => page.locator(picks).nth(i).getAttribute('data-movie-id');
const frame = async page => Number(await page.locator(canvas).getAttribute('data-frame'));

async function open(options, art = false, initial = '', webgl = true) {
  const page = await browser.newPage(options);
  await noPad(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/shader error|not compiled|INVALID_OPERATION|INVALID_VALUE/i.test(msg.text())) errors.push(msg.text().slice(0,120));
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/search') {
      const item = {imdbId:'tt900000005',year:2024,title:'Sneakers After Dark',type:'movie',poster:'https://example.invalid/print.jpg'};
      return route.fulfill({json:route.request().postDataJSON().imdbId ? {item} : {items:[item],nextPage:null}});
    }
    if (url.origin === host.origin && !/^\/(artwork|covers)\//.test(url.pathname)) return route.continue();
    if (!art || route.request().resourceType() !== 'image') return route.abort();
    return route.fulfill({ contentType:'image/svg+xml', headers:{'Access-Control-Allow-Origin':'*'},
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480"><rect width="320" height="480" fill="#567099"/><circle cx="160" cy="200" r="100" fill="#fea"/></svg>' });
  });
  if (!webgl) await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type,...args) {
      return type === 'webgl2' ? null : native.call(this,type,...args);
    };
  });
  await page.addInitScript(name => {
    if (name && !localStorage.getItem('gm-look-v1')) localStorage.setItem('gm-look-v1', name);
    // Observe actual jacket creation in both the missing and loaded art cases.
    window.prints = { years:[], images:0 };
    const text = CanvasRenderingContext2D.prototype.fillText;
    const image = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.fillText = function(value, ...rest) {
      if (this.canvas.width === 512 && this.canvas.height === 768) window.prints.years.push(String(value).replaceAll(' ', ''));
      return text.call(this,value,...rest);
    };
    CanvasRenderingContext2D.prototype.drawImage = function(source,...args) {
      if (this.canvas.width === 512 && source instanceof Image) window.prints.images++;
      return image.call(this,source,...args);
    };
  }, initial);
  await page.goto(host.origin, {waitUntil:'domcontentloaded'});
  await page.waitForFunction(() => window.gmSynced);
  return page;
}

async function shown(page, name) {
  await page.locator(canvas+'[data-scene='+name+'][data-frame]').waitFor();
  await page.locator('body>canvas.world-screen[data-world='+name+'][data-frame]').waitFor();
  const check = await page.evaluate(() => {
    const el = document.querySelector('.collection-stage');
    const screen = document.querySelector('canvas.world-screen');
    window.firstSurface ??= screen;
    const rect = el.getBoundingClientRect();
    const header = document.querySelector('.topbar').getBoundingClientRect();
    const cue = document.querySelector('.home-hero-copy').getBoundingClientRect();
    return [document.querySelectorAll('.collection-stage').length,
      screen === window.firstSurface && screen.width * screen.height <= 2500000 && screen.width > 0, rect.top + scrollY >= header.height - 1,
      rect.left >= -1 && rect.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
      cue.right <= innerWidth + 1 && cue.left >= -1,
      [...document.querySelectorAll('.scene-dial button')].every(b => b.offsetHeight >= 44 && b.offsetWidth >= 44)];
  });
  assert.deepEqual(check,[1,true,true,true,true,true],name+' fits navigation, target and pixel limits');
}

async function desktop() {
  const page = await open({viewport:{width:1440,height:900}});
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>/world.*\.js/.test(r.name))),false);
  await page.locator('#toolsMenu summary').click();
  await page.locator('#lookOpen').click();
  await page.locator('.look-groups [data-group=world]').click();
  assert.equal(await page.locator('.look-card:visible').count(),10);
  await page.waitForFunction(()=>[...document.querySelectorAll('.look-card:not([hidden]) img')].filter(n=>n.naturalWidth).length===10);
  const before = await heroId(page);
  await page.locator('.look-card[data-look=drift]').click();
  for (const name of styles) {
    if (name !== styles[0]) await page.locator('.scene-dial button').last().click();
    await shown(page,name);
    assert.equal(await heroId(page),before);
    const count = await frame(page);
    const r = await page.locator(canvas).boundingBox();
    await page.mouse.move(r.x+.33*r.width,r.y+.55*r.height,{steps:3});
    await page.waitForFunction(n=>Number(document.querySelector('.collection-stage').dataset.frame)>n,count);
  }
  assert.ok((await page.evaluate(()=>window.prints.years)).length,'Rendered illustrated fallback jackets');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.gmSynced);
  await shown(page,'drive');
  await page.locator('.scene-dial button').last().click();
  await shown(page,'drift');
  const film = page.locator('.home-rail .poster-button').nth(3);
  await film.hover();
  await page.waitForFunction(()=>document.querySelectorAll('.home-rail .poster-button')[3].closest('[data-jacket]'));
  await film.click();
  await page.locator('#filmDialog[open] #detailPoster[data-jacket] canvas.world-screen').waitFor();
  assert.equal(await page.evaluate(()=>document.querySelector('.world-screen')===window.firstSurface),true);
  await page.keyboard.press('Escape');
  await page.locator('body>.world-screen').waitFor();
  await page.locator('[data-shelf=all]').click();
  await page.locator('#filmSearch').fill('Sneakers');
  const wrap = page.locator('#libraryScreen .movie-card .poster-wrap').first();
  await wrap.hover();
  await page.locator('#libraryScreen .movie-card .poster-wrap[data-jacket]').first().waitFor();
  assert.equal(await page.locator('canvas.world-screen').count(),1);
  await page.locator('#catalogDiscovery .catalog-card:has([data-jacket])').first().click();
  const preview = page.locator('#catalogPreview[open] .catalog-details>div:first-child:has([data-jacket]) canvas.world-screen');
  await preview.waitFor();
  await page.setViewportSize({width:390,height:844});
  await preview.waitFor();
  assert.ok((await preview.boundingBox()).height >= 124);
  await page.keyboard.press('Escape');
  await page.setViewportSize({width:1440,height:900});
  await page.locator('body>.world-screen').waitFor();
  await page.locator('[data-shelf=home]').click();
  await shown(page,'drift');
  await page.locator('.world-screen').evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.locator('.world-screen,[data-jacket]').first().waitFor({state:'detached'});
  await page.locator('.home-hero-art').waitFor();
  await page.evaluate(()=>delete window.firstSurface);
  await page.locator('.scene-dial button').last().click();
  await shown(page,'bloom');
  await page.evaluate(()=>GosterLooks.use('cinema'));
  assert.equal(await page.locator('.world-screen,.scene-dial,.collection-stage,[data-jacket]').count(),0);
  await page.close();
  console.log('Ten worlds, one shared viewport, pointer, chooser, fallback art, shelves, title, search, context recovery and Classic passed');
}

async function unavailable() {
  const page = await open({viewport:{width:1024,height:740}},false,'drift',false);
  await page.locator('.home-hero-art').waitFor();
  await page.locator(picks).nth(2).click();
  assert.equal(await heroId(page),await pickId(page,2));
  const film = page.locator('.home-rail .poster-button').first();
  await film.click();
  await page.locator('#filmDialog[open]').waitFor();
  assert.equal(await page.locator('.world-screen,[data-jacket],.collection-stage').count(),0);
  await page.close();
  console.log('No WebGL2, normal picks and film details passed');
}

async function touch() {
  const page = await open({viewport:{width:820,height:1180},hasTouch:true,isMobile:true,deviceScaleFactor:2},true,'metro');
  await shown(page,'metro');
  await page.waitForFunction(()=>window.prints.images>0);
  const next = await pickId(page,1);
  const r = await page.locator(canvas).boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const finger = (type,x) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:r.x+r.width*x,y:r.y+r.height*.5}]:[]});
  await finger('touchStart',.74);
  await finger('touchMove',.60);
  await finger('touchMove',.38);
  await finger('touchEnd');
  await page.waitForFunction(id=>document.querySelector('.home-hero').dataset.movieId === id,next);
  await page.emulateMedia({reducedMotion:'reduce'});
  // Mobile browsers can deliver the click after touchend.
  const third = await pickId(page,2);
  await page.locator(picks).nth(2).tap();
  await page.waitForFunction(id=>document.querySelector('.home-hero').dataset.movieId === id,third);
  assert.equal(await heroId(page),third);
  await page.waitForTimeout(400);
  const stopped = await frame(page);
  await page.mouse.move(r.x+.25*r.width,r.y+.5*r.height,{steps:4});
  await page.waitForTimeout(260);
  assert.equal(await frame(page),stopped,'Reduced motion ignores parallax');
  await page.locator('.scene-dial button').last().tap();
  await shown(page,'prism');
  assert.equal(await heroId(page),third,'Changing looks preserves the selected film');
  await page.locator('.scene-dial button').nth(1).tap();
  await page.locator('#lookDialog[open]').waitFor();
  await page.locator('#lookDialog [aria-label="Close looks"]').tap();
  await page.locator('#lookDialog[open]').waitFor({state:'detached'});
  for (const [width,height] of [[1180,820],[390,844],[844,390],[320,568]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    for (const name of styles) {
      await page.evaluate(name=>window.GosterLooks.use(name),name);
      await shown(page,name);
    }
  }
  await page.close();
  console.log('Synthetic cover upload, iPad-sized swipe, tap, reduced motion, small phone and landscape passed');
}

try {
  await desktop();
  await touch();
  await unavailable();
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  await host.close();
  rmSync(directory,{recursive:true,force:true,maxRetries:8,retryDelay:250});
}
process.exit(0);
