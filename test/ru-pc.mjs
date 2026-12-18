// Run on the Windows playback host. No credentials, remote sources or private library.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-ru-'));
const bytes = await sample({ duration: 15, tracks: ['eng'] });
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes', ETag: '"fixture"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
  });
  res.end(bytes.subarray(lo, hi + 1));
});
const movie = 'tt0079944', series = 'tt5135336';
const errors = [], requests = [];
let host, browser;
async function device(width, height, touch) {
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
  page.setDefaultTimeout(10000);
  await noPad(page);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
    if (/^\/api\/(play|prepare|discover)$/.test(url.pathname))
      requests.push(route.request().postDataJSON());
    return route.continue();
  });
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
  await page.click('[data-shelf=ru]');
  await page.waitForSelector('.ru-card');
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.equal(await page.locator('.ru-group').count(), 5);
  return page;
}
try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({
    port: 0, directory, testing: { catalogSearch: async () => ({}) },
    config: {
      localOrigins: [origin],
      sources: [
        { id: 'imdb-' + movie, label: 'Movie 1080p', url: origin + '/film' },
        { id: 'imdb-' + series, label: 'Episode 1080p', season: 1, episode: 3, url: origin + '/series' },
      ],
    },
  });
  browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await device(1360, 820, false);
  const before = await host.player.api('archive');
  const start = await host.player.api('catalog');
  const card = id => '[data-ru="' + id + '"]';
  await page.click('[data-section=doc]');
  assert.ok(await page.locator('.ru-card').count() >= 25);
  await page.click('.ru-card');
  await page.waitForSelector('#detailPlay:visible');
  await page.keyboard.press('Escape');
  await page.click('[data-section=all]');
  for (const text of ['Сталкер', 'stalker', 'stalker 1979']) {
    await page.fill('#ruSearch', text);
    await page.waitForSelector(card(movie));
  }
  await page.click(card(movie));
  assert.match(await page.innerText('#filmTitle'), /Сталкер/);
  assert.deepEqual(await host.player.api('archive'), before);
  assert.deepEqual(await host.player.api('catalog'), start);
  assert.equal(requests.length, 0);
  await page.click('#detailPlay');
  await page.waitForFunction(() => !playerVideo.paused && playerVideo.currentTime > 0.5 && playerVideo.videoHeight === 1080);
  assert.equal(requests[0].id, 'imdb-' + movie);
  assert.equal(await page.isVisible('#playerNextEpisode'), false);
  await page.click('#playerStop');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  await page.click('#detailWatchlist');
  await page.waitForFunction(async id => (await gmApi('archive')).entries[id]?.value.watchlist, 'imdb-' + movie);
  await page.keyboard.press('Escape');
  console.log('RU film preview, zero browsing writes, playback and watchlist sync passed.');
  await page.close();

  const phone = await device(390, 844, true);
  await phone.fill('#ruSearch', 'metod');
  await phone.tap(card(series));
  await phone.fill('#playEpisode', '3');
  await phone.check('#prepareBackground');
  await phone.tap('#detailPrepare');
  await phone.waitForSelector('#pcSettingsDialog[open]');
  await phone.waitForFunction(async id => (await gmApi('cache')).items.some(item =>
    item.id === id && item.season === 1 && item.episode === 3 && item.complete), 'imdb-' + series);
  assert.equal(requests.at(-1).episode, 3);
  await phone.close();
  const tablet = await device(834, 1112, true);
  await tablet.fill('#ruSearch', 'метод');
  await tablet.tap(card(series));
  await tablet.fill('#playEpisode', '3');
  await tablet.waitForSelector('#preparedSource:visible');
  assert.match(await tablet.innerText('#preparedSource'), /Ready on this PC.*S1 E3/);
  await tablet.tap('#detailPlay');
  await tablet.waitForFunction(() => !playerVideo.paused && playerVideo.currentTime > 0.5);
  assert.equal(host.player.active.cache.status().networkBytes, 0);
  await tablet.tap('#playerStop');
  await tablet.close();
  console.log('Phone-sized RU Prepare to tablet-sized cached episode playback passed.');

  const tv = await device(1280, 720, false);
  await tv.evaluate(() => {
    window.pad = { index: 0, connected: true, mapping: 'standard', axes: [0,0,0,0],
      buttons: Array.from({length: 17}, () => ({ pressed: false, value: 0 })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  async function pulse(...keys) {
    for (const key of keys) {
      await tv.evaluate(async i => {
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
        window.pad.buttons[i].pressed = true;
        await frame(); await frame();
        window.pad.buttons[i].pressed = false;
        await frame(); await frame();
      }, key);
    }
  }
  await tv.waitForSelector('body.tv-mode');
  await tv.focus('[data-shelf=ru]');
  await pulse(13, 13, 15, 15, 15, 0, 13);
  await tv.waitForSelector('.ru-tab[data-section=doc][aria-pressed=true]');
  await tv.waitForSelector('.ru-card:focus');
  await pulse(13, 15);
  const visible = await tv.evaluate(() => {
    const rect = document.activeElement.getBoundingClientRect();
    return rect.top > 0 && rect.bottom < innerHeight && document.activeElement.matches('.ru-card');
  });
  assert.ok(visible);
  await pulse(0);
  await tv.waitForSelector('#detailPlay:visible');
  await pulse(1);
  await tv.waitForSelector('#filmDialog', { state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('TV controller RU tab, category, full-cover focus, details and Back passed.');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
