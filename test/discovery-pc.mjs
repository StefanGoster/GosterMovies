// Opt-in Windows Chrome + ffmpeg acceptance check. No external media,
// metadata calls, personal browser profile or production library.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { join, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { startHost } from '../server/main.mjs';
import { library } from '../server/library.mjs';
import { sample } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const title = (id, name) => ({
  id,
  name,
  type: 'movie',
  year: 2022,
  genres: ['Mystery'],
  cast: ['Casey Example'],
  description: 'A synthetic mystery.',
  poster: 'https://images.metahub.space/poster/small/' + id + '/img',
  trailers: [{ type: 'Trailer', source: 'DemoVideo01' }],
});
const movie = title('tt9990881', 'Discovery Fixture');
const other = title('tt9990882', 'Another Credit');
const id = 'imdb-' + movie.id;

async function catalogFetch(url) {
  const request = new URL(url);
  if (request.origin === 'https://www.youtube.com' && request.pathname === '/oembed')
    return Response.json({ provider_name: 'YouTube', type: 'video' });
  assert.equal(request.origin, 'https://v3-cinemeta.strem.io');
  if (request.pathname.startsWith('/catalog/'))
    return Response.json({ metas: request.pathname.includes('/movie/') ? [movie, other] : [] });
  const item = [movie, other].find((entry) => request.pathname === '/meta/movie/' + entry.id + '.json');
  assert.ok(item);
  return Response.json({ meta: item });
}

const video = await sample({ duration: 36, tracks: ['eng'], container: 'mp4', ac3: false });
let mediaRequests = 0;
const server = createServer((req, res) => {
  if (req.url !== '/sample.mp4') return res.writeHead(404).end();
  mediaRequests++;
  const [start, stop] = (req.headers.range || 'bytes=0-').slice(6).split('-').map(Number);
  const end = Math.min(stop || video.length - 1, video.length - 1);
  if (start > end) return res.writeHead(416).end();
  res.writeHead(206, {
    'Content-Length': end - start + 1,
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + start + '-' + end + '/' + video.length,
  });
  res.end(video.subarray(start, end + 1));
});
const parent = realpathSync(tmpdir());
const directory = mkdtempSync(join(parent, 'gm-discovery-'));
let host, browser, page;
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const local = 'http://127.0.0.1:' + server.address().port;
  host = await startHost({
    directory,
    port: 0,
    testing: { catalogFetch, fixtures: new Map() },
    config: {
      localOrigins: [local],
      sources: [{ id, label: 'Synthetic 1080p', url: local + '/sample.mp4' }],
    },
  });
  browser = withoutPads(await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] }));
  page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
  const errors = [],
    requests = [];
  const trailers = [];
  const lookups = [];
  const external = [];
  await page.context().route('https://watch.example/**', (route) => {
    external.push(route.request().url());
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>External provider</title>' });
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === 'https://www.youtube-nocookie.com') {
      trailers.push(url.href);
      return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Trailer fixture</title>' });
    }
    if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
    if (url.pathname === '/api/free-options') {
      lookups.push(route.request().postDataJSON());
      if (lookups.length === 1) return route.fulfill({ status: 422, json: { code: 'IDENTITY' } });
      return route.fulfill({
        json: {
          options: [
            { name: 'Example', url: 'https://watch.example/film', ads: true },
            { name: 'Insecure', url: 'http://watch.example/film', ads: false },
            { name: 'Bad', url: 'javascript:void(0)', ads: false },
            { name: 'Invalid', url: 'https://demo@watch.example/film', ads: false },
          ],
        },
      });
    }
    if (/^\/api\/(play|prepare|discover)$/.test(url.pathname)) requests.push(url.pathname);
    return route.continue();
  });
  page.setDefaultTimeout(12000);
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced);
  assert.equal(await page.locator('body.tv-mode').count(), 0);
  await page.locator('#filmSearch').focus();
  await page.fill('#filmSearch', movie.name);
  await page.click('#catalogDiscovery .catalog-card[data-imdb="' + movie.id + '"]');
  await page.waitForSelector('#catalogPreview .title-trailer[href$=DemoVideo01]');
  await page.waitForSelector('#catalogPreview .title-related .catalog-card');
  assert.deepEqual(trailers, []);
  assert.deepEqual(lookups, []);
  await page.click('#catalogPreview .title-free');
  await page.waitForSelector('#freeOptions :text("let it sync")');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#freeOptions', { state: 'detached' });
  assert.deepEqual(lookups, [{ id }]);
  await page.click('#catalogPreview .title-trailer');
  await page.waitForSelector('#trailerDialog[open] iframe');
  await page.waitForSelector('#trailerBack:focus');
  assert.deepEqual(trailers, ['https://www.youtube-nocookie.com/embed/DemoVideo01?autoplay=1']);
  assert.equal(await page.getAttribute('#trailerDialog iframe', 'referrerpolicy'), 'origin');
  assert.equal(
    await page.getAttribute('#trailerDialog a', 'href'),
    'https://www.youtube.com/watch?v=DemoVideo01',
  );
  await page.click('#trailerBack');
  await page.waitForSelector('#trailerDialog iframe', { state: 'detached' });
  assert.equal(await page.isVisible('#catalogPreview'), true);
  await page.click('#catalogPreview .actor-credit');
  await page.waitForSelector('#castFilms .catalog-card');
  assert.equal(await page.textContent('#castFilms .catalog-card strong'), other.name);
  await page.click('#castFilms .catalog-heading button');
  await page.click('#catalogTakeHome');
  await page.waitForSelector('#filmDialog[open] #detailPlay');
  await page.click('#filmDialog .title-free');
  await page.waitForSelector('#freeOptions a');
  assert.equal(await page.locator('#freeOptions a').count(), 1);
  assert.deepEqual(lookups, [{ id }, { id }]);
  assert.deepEqual(external, []);
  const provider = page.locator('#freeOptions a');
  assert.match(await provider.innerText(), /Example.*Free with ads/s);
  assert.equal(await provider.getAttribute('rel'), 'noopener noreferrer');
  const [popup] = await Promise.all([page.waitForEvent('popup'), provider.click()]);
  await popup.waitForLoadState();
  assert.equal(await popup.evaluate(() => !window.opener && !document.referrer), true);
  await popup.close();
  assert.deepEqual(external, ['https://watch.example/film']);
  await page.click('#freeOptions button');
  console.log('Free providers required explicit lookup and activation. Unsafe links were discarded.');
  await page.click('#detailInspo');
  await page.fill('#inspoNote', 'Synthetic note');
  await page.click('#inspoTags [data-inspo-tag=lighting]');
  await page.click('#saveInspoNote');
  await page.waitForFunction(() => window.gmSynced);
  await page.click('#filmDialog [data-close]');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced);
  await page.click('#shelfNav [data-shelf=watchlist]');
  await page.click('#collection .poster-button[data-movie-id="' + id + '"]');
  assert.equal(await page.inputValue('#inspoNote'), 'Synthetic note');
  assert.equal(await page.getAttribute('#inspoTags [data-inspo-tag=lighting]', 'aria-pressed'), 'true');
  assert.deepEqual(requests, []);
  assert.equal(mediaRequests, 0);
  const before = library(directory).snapshot();
  assert.equal(before.catalogAdditions.length, 1);
  assert.equal(before.entries[id].value.watchlist, true);
  await page.click('#detailPlay');
  await page.waitForFunction(
    () => {
      const video = document.querySelector('#playerVideo');
      return video.currentTime > 1 && !video.paused && video.getVideoPlaybackQuality().totalVideoFrames >= 12;
    },
    null,
    { timeout: 35000 },
  );
  const metrics = await page.evaluate(() => {
    const video = document.querySelector('#playerVideo');
    return {
      width: video.videoWidth,
      height: video.videoHeight,
      frames: video.getVideoPlaybackQuality().totalVideoFrames,
    };
  });
  assert.equal(metrics.width, 1920);
  assert.equal(metrics.height, 1080);
  assert.ok(mediaRequests > 0);
  await page.click('#playerStop');
  for (let i = 0; i < 80 && host.player.active; i++) await delay(100);
  assert.equal(host.player.active, null);
  assert.deepEqual(library(directory).snapshot().entries, before.entries);
  assert.deepEqual(errors, []);
  console.log('Discovery → Take home → reload → Watchlist → Play → Stop passed', metrics);
} catch (error) {
  if (page)
    console.error(
      await page
        .locator('#playerStatus')
        .textContent({ timeout: 1000 })
        .catch(() => ''),
    );
  throw error;
} finally {
  await browser?.close();
  await host?.close();
  server.close();
  server.closeAllConnections();
  assert.equal(dirname(realpathSync(directory)), parent);
  assert.match(basename(directory), /^gm-discovery-[a-z0-9]+$/i);
  rmSync(directory, { recursive: true, maxRetries: 5 });
}
