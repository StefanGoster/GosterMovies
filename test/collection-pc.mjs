// Isolated display tests. No installed library, network artwork, gamepad or media.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-collection-'));
const host = await startHost({ port: 0, directory, testing: {
  catalogSearch: async () => ({}),
  offline: { probe: async () => true, fetchImpl: async () => { throw Error('Offline'); } },
}, config: { sources: [] } });
const browser = await chromium.launch({ channel:'chrome', headless:true,
  args:['--mute-audio','--enable-unsafe-swiftshader'] });
const styles = 'pressing orbit splice alcove passage tuner mirage helix folio marquee'.split(' ');
const errors = [];
const canvas = '.collection-ready canvas.collection-stage';
const picks = '.home-feature-switcher .feature-switch';
const heroId = page => page.locator('.home-hero').getAttribute('data-movie-id');
const pickId = (page,i) => page.locator(picks).nth(i).getAttribute('data-movie-id');
const frame = async page => Number(await page.locator(canvas).getAttribute('data-frame'));

async function open(options, art = false, initial = '') {
  const page = await browser.newPage(options);
  await noPad(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (/shader error|not compiled|INVALID_OPERATION|INVALID_VALUE/i.test(msg.text())) errors.push(msg.text().slice(0,120));
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === host.origin && !/^\/(artwork|covers)\//.test(url.pathname)) return route.continue();
    if (!art || route.request().resourceType() !== 'image') return route.abort();
    return route.fulfill({ contentType:'image/svg+xml', headers:{'Access-Control-Allow-Origin':'*'},
      body:'<svg xmlns="http://www.w3.org/2000/svg" width="320" height="480"><rect width="320" height="480" fill="#567099"/><circle cx="160" cy="200" r="100" fill="#fea"/></svg>' });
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
  const check = await page.evaluate(() => {
    const el = document.querySelector('.collection-stage');
    const rect = el.getBoundingClientRect();
    const header = document.querySelector('.topbar').getBoundingClientRect();
    const cue = document.querySelector('.home-hero-copy').getBoundingClientRect();
    return [document.querySelectorAll('.collection-stage').length,
      el.width * el.height <= 2100000, rect.top + scrollY >= header.height - 1,
      rect.left >= -1 && rect.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
      cue.right <= innerWidth + 1 && cue.left >= -1,
      [...document.querySelectorAll('.scene-dial button')].every(b => b.offsetHeight >= 44 && b.offsetWidth >= 44)];
  });
  assert.deepEqual(check,[1,true,true,true,true,true],name+' fits navigation, target and pixel limits');
}

async function desktop() {
  const page = await open({viewport:{width:1400,height:900}});
  assert.equal(await page.locator('canvas.collection-stage').count(),0);
  assert.equal(await page.evaluate(() => performance.getEntriesByType('resource').some(r=>/scene-.*\.js|collection\.js/.test(r.name))),false);
  await page.locator('#toolsMenu summary').click();
  await page.locator('#lookOpen').click();
  await page.locator('.look-jump').click();
  assert.equal(await page.locator('.look-card:visible').count(),10);
  await page.locator('.look-card[data-look=pressing]').click();
  const before = await heroId(page);
  const year = await page.locator('.feature-switch-copy small').first().textContent();
  for (const name of styles) {
    if (name !== 'pressing') await page.locator('.scene-dial button').last().click();
    await shown(page,name);
    assert.equal(await heroId(page),before,'Daily pick survives a style change');
    assert.equal(await page.evaluate(()=>localStorage.getItem('gm-look-v1')),name);
    const count = await frame(page);
    const r = await page.locator(canvas).boundingBox();
    await page.mouse.move(r.x+.4*r.width,r.y+.4*r.height,{steps:2});
    await page.waitForFunction(n=>Number(document.querySelector('.collection-stage').dataset.frame)>n,count);
  }
  const printed = await page.evaluate(()=>window.prints.years);
  assert.ok(printed.includes(year) && !printed.includes('Coverunavailable'),'Printed the actual year');
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.gmSynced);
  await shown(page,'marquee');
  await page.locator('.scene-dial button').last().click();
  await shown(page,'pressing');
  await page.locator(picks).first().focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await heroId(page),await pickId(page,1));
  assert.equal(await page.locator(picks+':focus').getAttribute('data-movie-id'),await heroId(page));
  await page.waitForTimeout(1600);
  const stopped = await frame(page);
  await page.waitForTimeout(260);
  assert.equal(await frame(page),stopped,'RAF has stopped at rest');
  const jacket = await page.locator(canvas).boundingBox();
  await page.mouse.click(jacket.x + .36*jacket.width, jacket.y + .5*jacket.height);
  await page.locator('#filmDialog[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#filmDialog[open]').waitFor({state:'hidden'});
  await page.locator('#homeFeatureNext').click();
  await shown(page,'pressing');
  await page.locator('[data-shelf=all]').click();
  await page.locator('#filmSearch').fill('Sneakers');
  const wrap = page.locator('#libraryScreen .movie-card .poster-wrap').first();
  await wrap.hover();
  assert.equal(await wrap.evaluate(n=>getComputedStyle(n,'::after').pointerEvents),'none');
  await page.locator('[data-shelf=home]').click();
  await shown(page,'pressing');
  await page.locator(canvas).evaluate(c=>c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.locator('canvas.collection-stage').waitFor({state:'detached'});
  await page.locator('.home-hero-art').waitFor();
  await page.locator('.scene-dial button').last().click();
  await shown(page,'orbit');
  await page.evaluate(()=>GosterLooks.use('cinema'));
  assert.equal(await page.locator('.collection-stage,.scene-dial').count(),0);
  await page.close();
  console.log('Ten scene renders, artwork fallback, lazy loading, pointer, keyboard, details, rest, library, context recovery and classic mode passed');
}

async function touch() {
  const page = await open({viewport:{width:820,height:1180},hasTouch:true,isMobile:true,deviceScaleFactor:2},true,'tuner');
  await shown(page,'tuner');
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
  await shown(page,'mirage');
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
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  await host.close();
  rmSync(directory,{recursive:true,force:true,maxRetries:8,retryDelay:250});
}
process.exit(0);
