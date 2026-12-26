// Disposable PC host and library. Chrome plays real synthetic 1080p files.
// The season guide, touch screen and controller inputs are fixtures.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-next-ui-'));
const bytes = await sample({ duration: 22, tracks: ['eng', 'fra'] });
const id = 'breaking-bad-2008-series';
const episodes = [{ season: 1, episode: 1 }, { season: 1, episode: 2 }, { season: 2, episode: 1 }];
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1,
    'Accept-Ranges': 'bytes',
    ETag: '"episode-' + req.url.slice(1) + '"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
  });
  res.end(bytes.subarray(lo, hi + 1));
});

let host, browser, page;
const errors = [], plays = [], checks = [];
const progress = async () => (await host.player.api('progress')).items;
async function openDevice(touch = false) {
  page = await browser.newPage({
    viewport: touch ? { width: 390, height: 844 } : { width: 1540, height: 910 },
    hasTouch: touch, isMobile: touch,
  });
  await noPad(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
    if (url.pathname === '/api/play') plays.push(request.postDataJSON());
    if (url.pathname === '/api/next-episode') checks.push(request.postDataJSON());
    return route.continue();
  });
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
}
async function series() {
  await page.locator('#filmSearch').fill('Breaking Bad');
  await page.locator('[aria-label^="View Breaking Bad ("]:visible').first().click();
  await page.waitForSelector('#playAutoplay:visible');
}
async function play(season, episode) {
  await page.fill('#playSeason', String(season));
  await page.fill('#playEpisode', String(episode));
  await page.click('#detailPlay');
  await playing(season, episode);
}
async function playing(season, episode) {
  await page.waitForFunction(([season, episode]) =>
    playerInfo.textContent.startsWith('S' + season + ' E' + episode) &&
    !playerVideo.paused && !playerVideo.seeking && playerVideo.videoHeight === 1080 &&
    playerVideo.currentTime > 0.6 && playerVideo.getVideoPlaybackQuality().totalVideoFrames >= 6,
  [season, episode]);
}
async function finish() {
  // Let Chrome generate a genuine ended event while decoding the final GOP.
  await page.evaluate(() => { playerVideo.currentTime = playerVideo.duration - 1.7; });
}
async function closed() {
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  for (let i = 0; i < 120 && host.player.busy; i++) await wait(50);
  assert.equal(host.player.busy, false);
}
async function pad(...keys) {
  for (const key of keys) {
    await page.evaluate(async i => {
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      window.pad.buttons[i].pressed = true;
      await frame();
      await frame();
      window.pad.buttons[i].pressed = false;
      await frame();
      await frame();
    }, key);
  }
}

try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({
    port: 0,
    directory,
    config: {
      localOrigins: [origin],
      sources: [
        ...episodes.map(item => ({
          id, ...item, label: 'Episode 1080p', url: origin + '/' + item.season + '-' + item.episode,
        })),
        { id: 'insomnia-2002', label: 'Feature 1080p', url: origin + '/movie' },
      ],
    },
    testing: { catalogSearch: async (query) => query.guide ? { episodes } : { results: [] } },
  });
  browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  await openDevice();
  await series();
  assert.ok(await page.isChecked('#playAutoplay'));
  assert.ok(await page.isChecked('#playPrefetch'));
  await play(1, 1);
  await page.waitForSelector('#playerNextEpisode:visible');
  assert.equal(checks[0].prefetch, true);
  assert.match(await page.getAttribute('#playerNextEpisode', 'aria-label'), /S1 E2/);

  // Neither a stray event nor a pause can roll over the current episode.
  await page.evaluate(() => playerVideo.dispatchEvent(new Event('ended')));
  assert.equal(plays.length, 1);
  await page.selectOption('#playerAudio', { index: 1 });
  await playing(1, 1);
  await page.waitForSelector('#playerNextEpisode:visible');
  assert.equal(host.player.active.language, 'fra');
  await page.evaluate(() => {
    window.pad = {
      mapping: 'standard', connected: true, index: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await page.waitForSelector('body.tv-mode');
  await page.focus('#playerStop');
  await pad(15);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'playerNextEpisode');
  await pad(0);
  await playing(1, 2);
  assert.equal(host.player.active.language, 'fra');
  const later = plays.at(-1);
  assert.equal(later.episode, 2);
  for (const field of ['key', 'audio', 'position', 'previous']) assert.equal(later[field], undefined);
  const first = (await progress()).find(p => p.episode === 1);
  assert.ok(first.position > 0 && first.position < first.duration / 2);
  await page.waitForSelector('#playerPrevEpisode:visible');
  assert.match(await page.getAttribute('#playerPrevEpisode', 'aria-label'), /Previous episode.*S1 E1/);
  console.log('D-pad Next switched releases, preserved actual position and kept the chosen language');

  await page.click('#playerToggle');
  await page.waitForFunction(() => playerVideo.paused && /Ready/.test(playerNextHint.textContent));
  const cache = await host.player.api('cache');
  assert.equal(cache.downloadMode, 'prepare');
  assert.ok(cache.items.some(row => row.id === id && row.season === 2 && row.episode === 1 && row.complete));
  assert.equal((await progress()).some(row => row.season === 2), false);
  console.log('Verified fully cached next episode before advancing, with no speculative progress write');
  await page.click('#playerToggle');
  await playing(1, 2);
  await finish();
  await page.waitForSelector('#playerNextCard:visible');
  assert.match(await page.innerText('#playerNextCard'), /S2 E1.*Ready on this PC/s);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'playerNext');
  await playing(2, 1);
  const second = (await progress()).find(p => p.episode === 2);
  assert.equal(second.position, second.duration);
  assert.equal(await page.isVisible('#playerNextEpisode'), false);
  await finish();
  await closed();
  assert.equal(plays.at(-1).season, 2);
  assert.equal(plays.at(-1).episode, 1);
  console.log('Timed autoplay crossed the season boundary, saved completion and stopped at the finale');
  // Asleep through an episode: go back one from the player, which also
  // moves the title page. A finished episode starts again from the top.
  assert.equal(await page.isVisible('#playerPrevEpisode'), false);
  await play(2, 1);
  assert.equal(await page.isVisible('#playerPrevEpisode'), false);
  await page.click('#playerStop');
  await closed();
  await play(1, 2);
  await page.waitForSelector('#playerPrevEpisode:visible');
  await page.waitForSelector('#playerNextEpisode:visible');
  await page.focus('#playerStop');
  await pad(15);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'playerPrevEpisode');
  await pad(15);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'playerNextEpisode');
  await pad(14, 0);
  await playing(1, 1);
  assert.equal(plays.at(-1).episode, 1);
  assert.equal(plays.at(-1).restart, undefined);
  assert.equal(await page.inputValue('#playEpisode'), '1');
  assert.equal(await page.isVisible('#playerPrevEpisode'), false);
  await page.waitForSelector('#playerNextEpisode:visible');
  await page.click('#playerStop');
  await closed();
  console.log('Previous episode went back one, kept the guide in step and hid itself on episode 1');
  await page.focus('#playFilterToggle');
  for (const field of ['playAutoplay', 'playPrefetch', 'prepareBackground']) {
    await pad(13);
    if (field === 'prepareBackground' && await page.isVisible('#playSettingsToggle')) {
      assert.equal(await page.evaluate(() => document.activeElement.id), 'playSettingsToggle');
      if (!await page.evaluate(() => playSettings.open)) await pad(0);
      await pad(13);
    }
    assert.equal(await page.evaluate(() => document.activeElement.id), field);
  }
  await page.close();

  await openDevice(true);
  await series();
  await page.uncheck('#playPrefetch');
  await play(1, 2);
  await page.waitForSelector('#playerPrevEpisode:visible');
  await page.waitForSelector('#playerNextEpisode:visible');
  const header = await page.evaluate(() => {
    const box = id => document.getElementById(id).getBoundingClientRect();
    const [stop, back, next] = ['playerStop', 'playerPrevEpisode', 'playerNextEpisode'].map(box);
    return { fits: next.right <= innerWidth && playerDialog.scrollWidth <= playerDialog.clientWidth,
      order: stop.right <= back.left && back.right <= next.left, row: Math.abs(back.top - next.top) < 4 };
  });
  assert.deepEqual(header, { fits: true, order: true, row: true });
  await page.tap('#playerStop');
  await closed();
  await play(1, 1);
  await page.waitForSelector('#playerNextEpisode:visible');
  assert.equal(checks.at(-1).prefetch, false);
  await finish();
  await page.waitForSelector('#playerNextCard:visible');
  assert.ok(await page.evaluate(() => playerDialog.scrollWidth <= playerDialog.clientWidth));
  await page.tap('#playerFinish');
  await closed();
  const count = plays.length;
  await wait(5400);
  assert.equal(plays.length, count);
  console.log('Mobile countdown cancelled without a late transition or extra playback');

  await page.uncheck('#playAutoplay');
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await series();
  assert.equal(await page.isChecked('#playAutoplay'), false);
  assert.equal(await page.isChecked('#playPrefetch'), false);
  await play(1, 1);
  await page.waitForSelector('#playerNextEpisode:visible');
  await finish();
  await closed();
  assert.equal(plays.length, count + 1);
  await page.check('#playAutoplay');
  await play(1, 1);
  await finish();
  await page.waitForSelector('#playerNextCard:visible');
  await page.evaluate(() => {
    // Model an Apple browser requiring one more user gesture after a new load.
    playerVideo.play = function () {
      delete this.play;
      return Promise.reject(new DOMException('User gesture required', 'NotAllowedError'));
    };
  });
  await page.tap('#playerNext');
  await page.waitForFunction(() => /Press Play/.test(playerStatus.textContent));
  assert.ok(await page.evaluate(() => playerVideo.paused));
  await page.tap('#playerToggle');
  await playing(1, 2);
  await page.tap('#playerStop');
  await closed();
  console.log('Preference persistence, one-tap advance, browser playback denial and tap-to-resume passed');
  // An out-of-order or malformed reply must not skip an episode.
  await page.route('**/api/next-episode', route => route.fulfill({
    json: { next: { id, season: 1, episode: 3, complete: true } },
  }), { times: 1 });
  await play(1, 1);
  assert.equal(await page.isVisible('#playerNextEpisode'), false);
  await finish();
  await closed();

  const beforeMovie = checks.length;
  await page.click('#filmDialog [data-close]');
  await page.fill('#filmSearch', 'Insomnia');
  await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
  assert.equal(await page.isVisible('#playAutoplay'), false);
  assert.equal(await page.isVisible('#playPrefetch'), false);
  await page.tap('#detailPlay');
  await page.waitForFunction(() => !playerVideo.paused && playerVideo.currentTime > 0.6);
  await finish();
  await closed();
  assert.equal(checks.length, beforeMovie);
  assert.equal(plays.at(-1).prefetch, undefined);
  console.log('Skipped-number guard, TV preference navigation and ordinary movie completion passed');
  await page.close();
  await openDevice();
  // Only the second episode is on the Offline shelf. The catalogue's
  // default episode and the most recent resume must not override that row.
  const readyRow = { id, season: 1, episode: 2, complete: true, bytes: bytes.length, total: bytes.length };
  const partialRow = { id, season: 2, episode: 1, complete: false, bytes: 8000, total: bytes.length };
  let warms = 0;
  await page.route('**/api/warm', route => {
    warms++;
    return route.fulfill({ json: { disabled: true } });
  });
  await page.route('**/api/offline', route => route.fulfill({
    json: {
      items: [readyRow, partialRow], other: [], space: { used: bytes.length + 8000, quota: 20e9 },
      paused: true, online: true,
    },
  }));
  await page.evaluate(() => {
    GosterOffline.choose(true);
    GosterMoviesNavigation.offline('films');
  });
  const savedEpisode = page.locator('.offline-row.is-ready').filter({hasText: 'S1 E2'}).first();
  const partialEpisode = page.locator('.offline-row:not(.is-ready)').filter({hasText: 'S2 E1'}).first();
  await savedEpisode.locator('.offline-open').click();
  await page.waitForSelector('#filmDialog[open]');
  assert.equal(await page.inputValue('#playSeason'), '1');
  assert.equal(await page.inputValue('#playEpisode'), '2');
  assert.equal(await page.getAttribute('#detailOffline', 'aria-pressed'), 'true');
  await page.waitForTimeout(1500);
  assert.equal(warms, 0, 'a saved title must not warm another source while offline');
  await page.click('#filmDialog [data-close]');
  assert.equal(await partialEpisode.locator('.offline-play').count(), 0);
  await partialEpisode.locator('.offline-open').click();
  assert.equal(await page.inputValue('#playSeason'), '2');
  assert.equal(await page.inputValue('#playEpisode'), '1');
  const beforeBlocked = plays.length;
  await page.click('#detailPlay');
  await page.waitForSelector('#filmDialog .offline-toast.show');
  assert.equal(await page.isVisible('#playerDialog'), false);
  await page.click('#filmDialog [data-close]');
  await page.evaluate(movie => GosterPlayback.playAt(movie, { season: 2, episode: 1, position: 3 }),
    { id, title: 'Breaking Bad', type: 'series' });
  assert.equal(await page.isVisible('#playerDialog'), false);
  assert.equal(plays.length, beforeBlocked);
  const beforeOffline = checks.length;
  const guide = page.waitForResponse('**/api/next-episode');
  await savedEpisode.locator('.offline-play').click();
  await guide;
  await playing(1, 2);
  assert.equal(plays.at(-1).season, 1);
  assert.equal(plays.at(-1).episode, 2);
  assert.equal(plays.at(-1).prefetch, false);
  assert.equal(checks.length, beforeOffline+1);
  assert.equal(checks.at(-1).prefetch, false);
  assert.equal(await page.isVisible('#playerNextEpisode'), false);
  await finish();
  await closed();
  assert.equal(plays.length, beforeBlocked+1);
  assert.equal(warms, 0);
  await page.evaluate(() => GosterOffline.choose(false));
  await savedEpisode.locator('.offline-open').click();
  assert.equal(await page.isChecked('#playPrefetch'), true, 'going offline must not rewrite the preference');
  console.log('Offline row selected its exact episode and rejected a partial successor and saved shot');
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
