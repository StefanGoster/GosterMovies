// Generated 1080p media, a temporary library and independent browser profiles.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';

const movie = { id: 'insomnia-2002' };
const series = { id: 'breaking-bad-2008-series', season: 2, episode: 3 };
const bytes = await sample({duration: 35, tracks: ['eng']});
const directory = mkdtempSync(join(tmpdir(), 'gm-continue-'));
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes', ETag: '"continue"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
  });
  res.end(bytes.subarray(lo, hi + 1));
});
const errors = [], plays = [];
let host, browser;
const card = ({id}) => '#home-row-continue .movie-card[data-movie-id="' + id + '"]';
const cover = title => card(title) + ' .poster-button';

async function visit(mobile, look) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce',
  });
  await noPad(page);
  await page.addInitScript(name => localStorage.setItem('gm-look-v1', name), look);
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== host.origin || /^\/(artwork|covers)\//.test(url.pathname)) return route.abort();
    if (['/api/play', '/api/prepare'].includes(url.pathname)) plays.push(route.request().postDataJSON());
    return route.continue();
  });
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced && window.GosterPlayback.recent().length === 2);
  return page;
}

async function pulse(page, button) {
  await page.evaluate(async i => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    window.pad.buttons[i].pressed = true;
    await frame(); await frame();
    window.pad.buttons[i].pressed = false;
    await frame(); await frame();
  }, button);
}

try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({ directory, port: 0, config: {
    localOrigins: [origin],
    sources: [movie, series].map(m => ({ ...m, label: '1080p', url: origin + '/' + m.id })),
  }, testing: { offline: { probe: async () => true, fetchImpl: async () => { throw Error(); } } } });
  const api = (...args) => host.player.api(...args);
  for (const m of [series, movie]) {
    const {session, revision} = await api('play', { ...m, quality: 'auto', capabilities: { h264: true } });
    await api('stop', { session, revision, position: 9 });
  }
  const original = await api('progress');
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const desktop = await visit(false, 'cinema');
  await desktop.click(cover(movie));
  await desktop.waitForSelector('#filmDialog[open] #detailMarkWatched');
  assert.match(await desktop.innerText('#detailPlay'), /Resume 0:09/);
  assert.equal(await desktop.isVisible('#detailStatus'), true);
  assert.equal(plays.length, 0);
  await desktop.click('#detailMarkWatched');
  await desktop.waitForFunction(() => window.gmSynced && detailStatus.value === 'watched');
  assert.equal(await desktop.locator(card(movie)).count(), 0);
  assert.equal((await api('archive')).entries[movie.id].value.status, 'watched');
  assert.deepEqual(await api('progress'), original);
  console.log('Opened details, marked watched, removed only the shelf card and kept progress');

  const phone = await visit(true, 'blackout');
  assert.equal(await phone.locator(card(movie)).count(), 0);
  await phone.tap(cover(series));
  await phone.waitForSelector('#filmDialog[open] #detailMarkWatched');
  assert.equal(await phone.inputValue('#playSeason'), '2');
  assert.equal(await phone.inputValue('#playEpisode'), '3');
  assert.equal(await phone.innerText('#detailMarkWatched'), 'Mark series watched');
  assert.ok(await phone.evaluate(() => filmDialog.scrollWidth <= filmDialog.clientWidth));
  await phone.selectOption('#detailStatus', 'possible');
  await phone.waitForFunction(() => window.gmSynced && detailStatus.value === 'possible');
  await phone.tap('#filmDialog [aria-label="Close title details"]');
  assert.equal(plays.length, 0);
  console.log('Phone received PC status and opened the exact episode without playing');

  await desktop.selectOption('#detailStatus', 'unwatched');
  await desktop.waitForFunction(() => window.gmSynced && detailStatus.value === 'unwatched');
  await desktop.keyboard.press('Escape');
  await desktop.waitForSelector(cover(movie));
  await desktop.click(card(movie) + ' .resume-strip');
  await desktop.waitForFunction(() => playerVideo.videoHeight === 1080 && !playerVideo.paused &&
    playerVideo.currentTime > 9.4 && playerVideo.getVideoPlaybackQuality().totalVideoFrames > 5);
  assert.equal(plays.length, 1);
  assert.equal(plays[0].id, movie.id);
  await desktop.click('#playerStop');
  await desktop.waitForFunction(() => !playerDialog.open);
  console.log('Status reversal restored the card and its dedicated button resumed 1080p playback');

  const tv = await visit(false, 'panorama');
  await tv.evaluate(() => {
    window.pad = { mapping:'standard', connected:true, index:0, axes:[0,0,0,0],
      buttons: Array.from({ length:18 }, () => ({pressed:false, value:0})) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await tv.waitForSelector('body.tv-mode');
  await tv.focus(cover(movie));
  await pulse(tv, 0);
  await tv.waitForSelector('#detailPlay:focus');
  const below = await tv.evaluate(() =>
    detailMarkWatched.getBoundingClientRect().top >= detailPlay.getBoundingClientRect().bottom);
  await pulse(tv, below ? 13 : 15);
  assert.equal(await tv.evaluate(() => document.activeElement.id), 'detailMarkWatched');
  await pulse(tv, 0);
  await tv.waitForFunction(() => window.gmSynced && detailStatus.value === 'watched');
  await pulse(tv, 1);
  await tv.waitForFunction(() => !filmDialog.open && document.activeElement !== document.body);
  assert.equal(await tv.locator(card(movie)).count(), 0);
  assert.equal(plays.length, 1);
  console.log('TV A opened details, D-pad reached Mark watched and B returned to browsing');

  const rewatch = await api('play', { ...movie, quality: 'auto', capabilities: { h264: true } });
  await api('stop', { session: rewatch.session, revision: rewatch.revision, position: 18 });
  const revisited = await visit(true, 'cinema');
  await revisited.waitForSelector(cover(movie));
  await revisited.tap(cover(movie));
  assert.match(await revisited.innerText('#detailPlay'), /Resume 0:18/);
  assert.equal(await revisited.inputValue('#detailStatus'), 'watched');
  assert.deepEqual(errors, []);
  console.log('Later rewatch appeared without clearing the watched status');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, {recursive:true, force:true, maxRetries:4});
}
