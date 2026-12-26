// A disposable PC host with synthetic ratings, no external artwork and a
// local video assigned to every store preview. No real library is opened.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { sample } from './seed.mjs';
import { library } from '../server/library.mjs';
import { startHost } from '../server/main.mjs';
import stock from '../dist/store-stock.js';

const directory = mkdtempSync(join(tmpdir(), 'gm-home-picks-'));
const bytes = await sample({ duration: 32, tracks: ['eng'] });
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes', ETag: '"home"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
  });
  res.end(bytes.subarray(lo, hi + 1));
});
let browser, host;
const errors = [], played = [];
try {
  const db = library(directory);
  db.sync({ entries: ['insomnia-2002', 'the-prestige-2006', 'shutter-island-2010'].map((id,i) => ({
    id, status: 'watched', rating: ['liked', 'liked', null][i], watchlist: false, revision: 0,
  })) });
  source.listen(0,'127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({ directory, port: 0,
    config: { localOrigins: [origin], sources: stock.movies.map(m => ({
      id: m.id, label: 'Synthetic 1080p', url: origin + '/' + m.id
    })) },
    testing: { catalogSearch: async () => ({}), offline: {
      probe: async () => true, fetchImpl: async () => { throw Error('No external images'); }
    } }
  });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(15000);
  await noPad(page);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== host.origin || /^\/(artwork|covers)\//.test(url.pathname)) return route.abort();
    if (url.pathname === '/api/play') played.push(req.postDataJSON().id);
    return route.continue();
  });
  const before = await host.player.api('archive');
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced && document.querySelector('#home-row-because-liked-0'));
  const ids = await page.locator('.feature-switch,.home-card').evaluateAll(cards => cards.map(n => n.dataset.movieId));
  assert.ok(ids.length > 165);
  assert.equal(ids.length, new Set(ids).size);
  assert.ok(Object.keys(before.entries).every(id => !ids.includes(id)));
  assert.match(await page.innerText('#homeBrowsePicks'), new RegExp(String(ids.length)));
  const first = await page.locator('#home-row-for-you .poster-button').first().elementHandle();
  await page.click('.feature-switch[aria-pressed="false"]');
  assert.ok(await first.evaluate(node => node.isConnected), 'Only the feature should change');
  await page.click('#homeBrowsePicks');
  await page.waitForSelector('#home-row-for-you .poster-button:focus');
  const choice = page.locator('#home-row-rentals .poster-button').first();
  const id = await choice.getAttribute('data-movie-id');
  await choice.click();
  await page.waitForSelector('#detailPlay');
  assert.deepEqual(await host.player.api('archive'), before);
  assert.equal((await host.player.api('catalog')).entries.length, 0);
  assert.deepEqual(played, []);
  await page.click('#detailPlay');
  await page.waitForFunction(() => !playerVideo.paused && playerVideo.currentTime > .6 && playerVideo.videoHeight === 1080);
  assert.deepEqual(played, [id]);
  await page.click('#playerStop');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  await page.click('#detailWatchlist');
  await page.waitForFunction(async key => (await gmApi('archive')).entries[key]?.value.watchlist, id);
  assert.deepEqual((await host.player.api('catalog')).entries.map(m => m.id), [id]);
  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await page.waitForSelector('#home-row-watchlist [data-movie-id="' + id + '"]');
  assert.equal(await page.locator('#home-row-rentals [data-movie-id="' + id + '"]').count(), 0);
  assert.equal(await page.locator('#home-row-vault [data-movie-id="' + id + '"]').count(), 0);
  await page.setViewportSize({ width: 375, height: 740 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  // A direct save needs no previous playback or bulk catalog registration.
  const save = page.locator('#home-row-vault .bookmark-button').first();
  const savedId = await save.getAttribute('data-movie-id');
  // A mouse profile reveals bookmarks on hover, including at narrow widths.
  await page.locator('#home-row-vault .poster-button').first().hover();
  await save.click();
  await page.waitForFunction(async key => (await gmApi('archive')).entries[key]?.value.watchlist, savedId);
  assert.equal((await host.player.api('catalog')).entries.length, 2);
  assert.deepEqual(played, [id]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    window.pad = { mapping: 'standard', connected: true, index: 0, axes: [0,0,0,0],
      buttons: Array.from({ length: 18 }, () => ({pressed: false, value: 0})) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await page.waitForSelector('body.tv-mode');
  await page.focus('#homeBrowsePicks');
  const press = i => page.evaluate(async key => {
    const frame = () => new Promise(done => requestAnimationFrame(done));
    await frame(); await frame();
    window.pad.buttons[key].pressed = true;
    await frame(); await frame();
    window.pad.buttons[key].pressed = false;
    await frame(); await frame();
  }, i);
  await press(0);
  await page.waitForSelector('#home-row-for-you .poster-button:focus');
  await press(15);
  await page.waitForSelector('#home-row-for-you .movie-card:nth-child(2) .poster-button:focus');
  await press(0);
  await page.waitForSelector('#filmDialog[open] #detailPlay');
  await press(1);
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Distinct picks, direct browse, no-write preview, 1080p rental playback, watchlist and reload passed');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
}
