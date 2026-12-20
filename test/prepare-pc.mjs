/* Run with node test/prepare-pc.mjs on the Windows player host.
   A private browser profile and a temporary PC library only see this synthetic stream. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const video = await sample({ duration: 38 });
const directory = mkdtempSync(join(tmpdir(), 'gm-prepare-ui-'));
const movie = { id: 'insomnia-2002' };
const episode = { id: 'breaking-bad-2008-series', season: 1, episode: 2 };
const requests = [],
  errors = [];
let hold = true,
  delay = 95,
  host,
  browser,
  page;
const source = createServer(async (req, res) => {
  requests.push(req.url);
  if (hold) return;
  await wait(delay);
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1,
    'Accept-Ranges': 'bytes',
    ETag: '"fixture-v1"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
  });
  res.end(video.subarray(lo, hi + 1));
});
const start = (config, library = directory) =>
  startHost({ port: 0, directory: library, config, testing: { cacheOptions: { blockBytes: 512 * 1024 } } });
const cache = () => host.player.api('cache');
const progress = () => page.evaluate(() => gmApi('progress'));
const idle = () => until(() => !host.player.busy);
async function until(check) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await wait(50);
  }
  assert.fail('The PC host did not finish the requested operation');
}
async function openPage() {
  page = await browser.newPage({ viewport: { width: 1500, height: 930 } });
  page.setDefaultTimeout(17000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(host.origin + '/')
      ? r.continue()
      : r.abort(),
  );
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
}
async function detail(title) {
  await page.locator('#filmSearch').fill(title);
  await page
    .locator('[aria-label^="View ' + title + ' ("]:visible')
    .first()
    .click();
  if (title === 'Breaking Bad') await page.locator('#playEpisode').fill('2');
}
async function settings() {
  await page.locator('#toolsMenu>summary').click();
  await page.locator('#pcSettings').click();
  await page.waitForSelector('#pcSettingsDialog[open] select:enabled');
}
const job = '#pcSettingsDialog[open] .pc-job';
const meter = () => page.locator(job + ' progress').evaluate((el) => el.value);
try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await start({
    localOrigins: [origin],
    sources: [
      { ...movie, label: 'Movie 1080p', url: origin + '/movie' },
      { ...episode, episode: 1, label: 'Wrong episode 1080p', url: origin + '/other' },
      { ...episode, label: 'Chosen episode 1080p', url: origin + '/chosen' },
    ],
  });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  }));
  await openPage();
  const before = await page.evaluate(() => gmApi('archive'));
  await detail('Insomnia');
  assert.equal(requests.length, 0);
  assert.equal(await page.locator('#prepareBackground').isChecked(), false);
  await page.route('**/api/activity', (route) => route.fulfill({
    json: { n: 1, skipped: 4, stage: 'Measuring delivery', next: 'checking', more: 6 },
  }), { times: 1 });
  await page.getByRole('button', { name: 'Prepare movie' }).click();
  await until(() => requests.length);
  await page.waitForFunction(() =>
    /Auto skipped 4 recently failed sources.*Source 1.*Measuring delivery.*6 more connecting/.test(document.querySelector('#playerStatus').textContent),
  );
  await page.keyboard.press('Escape');
  await idle();
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  assert.equal((await cache()).used, 0);
  const blocked = requests.length;
  await page.click('#detailPlay');
  await until(() => requests.length > blocked);
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await idle();
  assert.deepEqual(await progress(), { items: [] });
  await detail('Insomnia');
  console.log('Auto skip cue and reload cancellation passed');
  hold = false;
  await page.locator('#detailPrepare').click();
  await page.waitForSelector(job);
  const initial = await meter();
  await page.waitForFunction((n) => document.querySelector('.pc-job progress').value > n, initial);
  assert.ok(initial > 0 && (await meter()) < video.length);
  assert.match(await page.locator(job).innerText(), /Insomnia.*1080p/);
  assert.equal(
    await page
      .locator('#pcSettingsDialog progress')
      .first()
      .evaluate((el) => el.max),
    90_000_000_000,
  );
  await page.locator('#cacheRetention').selectOption('7');
  await until(async () => (await cache()).retentionDays === 7);
  await page.getByRole('button', { name: 'Cancel preparation' }).click();
  await page.waitForSelector(job, { state: 'hidden' });
  await idle();
  const paused = await cache();
  assert.ok(paused.used >= initial && paused.used < video.length && !paused.items[0].pinned);
  assert.deepEqual(await progress(), { items: [] });
  console.log('Movie preparation cancelled, verified bytes retained', paused.used);
  await page.keyboard.press('Escape');
  await page.locator('#detailPrepare').click();
  await page.waitForSelector(job);
  assert.equal((await cache()).preparation.background, false);
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await idle();
  const left = await cache();
  assert.ok(!left.items[0].complete && !left.items[0].pinned && left.used >= paused.used);
  await detail('Breaking Bad');
  const optionRequests = [];
  await page.route('**/api/free-options', (route) => {
    optionRequests.push(route.request().postDataJSON());
    return route.fulfill({ json: { options: [] } });
  });
  await page.click('#filmDialog .title-free');
  await page.waitForSelector('#freeOptions :text("No free options")');
  assert.deepEqual(optionRequests, [episode]);
  await page.click('#freeOptions button');
  await page.click('#playFilterToggle');
  await page.selectOption('#playPicture', 'hdr10');
  await page.selectOption('#playSound', 'eac3');
  await page.click('#playReset');
  assert.equal(await page.locator('#playFilterSummary').textContent(), 'Auto');
  await page.selectOption('#playPicture', 'sdr');
  await page.selectOption('#playSound', 'ac3');
  await page.locator('#playEnglish').check();
  await page.click('#playFilterToggle');
  assert.equal(await page.locator('#playFilterSummary').innerText(), 'SDR · Dolby Digital · English only');
  await page.locator('#prepareBackground').check();
  // Exercise every branch of the error UI. None of these changes should
  // start playback, lose the background preference or write a playhead.
  const attempts = [];
  const record = (request) => {
    if (/\/api\/(?:play|prepare)$/.test(request.url()))
      attempts.push({ path: new URL(request.url()).pathname, ...request.postDataJSON() });
  };
  page.on('request', record);
  await page.route(
    '**/api/prepare',
    (route) =>
      route.fulfill({
        status: 422,
        json: {
          message: 'No transfer is ready yet.',
          code: 'DELIVERY',
          sources: [{ key: 'alternative', label: 'Alternative 1080p' }],
        },
      }),
    { times: 3 },
  );
  await page.getByRole('button', { name: 'Prepare episode' }).click();
  const retry = page.getByRole('button', { name: 'Retry preparation' });
  await retry.waitFor();
  await page.locator('#playerQuality').selectOption('1080p');
  await until(() => attempts.length === 2);
  await retry.waitFor();
  await page.locator('#playerSource').selectOption('alternative');
  await until(() => attempts.length === 3);
  await retry.click();
  await page.waitForSelector(job);
  page.off('request', record);
  assert.equal(attempts.length, 4);
  for (const request of attempts) {
    assert.equal(request.path, '/api/prepare');
    assert.equal(request.background, true);
    assert.equal(request.season, 1);
    assert.equal(request.episode, 2);
    assert.equal(request.picture, 'sdr');
    assert.equal(request.sound, 'ac3');
    assert.equal(request.englishOnly, true);
  }
  assert.equal(attempts[2].key, 'alternative');
  assert.equal(attempts[3].key, undefined);
  assert.equal(attempts[3].quality, '1080p');
  console.log('Quality, source choice and automatic retry all preserved background preparation');
  assert.match(await page.locator(job).innerText(), /Preparing in background.*S1 E2/);
  const here = (await cache()).used;
  await page.close();
  await until(async () => (await cache()).used > here);
  assert.equal((await cache()).preparation.background, true);
  await openPage();
  await settings();
  await page.waitForSelector(job);
  delay = 3;
  await idle();
  await page.waitForSelector(job, { state: 'hidden' });
  const prepared = await cache();
  assert.equal(prepared.used, left.used + video.length);
  assert.ok(prepared.used + prepared.reserved <= prepared.quota);
  assert.ok(!requests.includes('/other'));
  assert.deepEqual(await progress(), { items: [] });
  assert.deepEqual((await page.evaluate(() => gmApi('archive'))).entries, before.entries);
  console.log('Background preparation survived tab close; no progress or history changes', prepared.used);
  await page.close();
  await host.close();
  hold = true;
  const count = requests.length;
  host = await start({});
  await openPage();
  await settings();
  assert.equal(await page.locator('#cacheRetention').inputValue(), '7');
  await page.locator('#pcSettingsDialog summary').click();
  assert.match(
    await page.locator('#pcSettingsDialog li').filter({ hasText: 'S1 E2' }).innerText(),
    /Fully cached.*100%/,
  );
  await page.keyboard.press('Escape');
  await detail('Breaking Bad');
  const hint = page.locator('#preparedSource');
  await hint.waitFor({ state: 'visible' });
  assert.match(await hint.innerText(), /Ready on this PC.*S1 E2.*1080p/);
  await page.locator('#playEpisode').fill('1');
  await wait(300);
  assert.equal(await hint.isVisible(), false);
  await page.locator('#playEpisode').fill('2');
  await hint.waitFor({ state: 'visible' });
  await page.locator('#detailPlay').click();
  await page.waitForFunction(() => {
    const v = document.querySelector('#playerVideo');
    return (
      !v.paused &&
      v.videoHeight === 1080 &&
      v.currentTime > 1 &&
      v.getVideoPlaybackQuality().totalVideoFrames >= 10
    );
  });
  assert.equal(host.player.active.language, 'eng');
  assert.equal(host.player.active.cache.status().networkBytes, 0);
  // Refresh while the old player is released but its replacement is still
  // detecting formats. Cleanup cannot depend on a later promise callback.
  await page.evaluate(() => {
    navigator.mediaCapabilities.decodingInfo = () => new Promise(() => {});
    const quality = document.querySelector('#playerQuality');
    quality.value = '1080p';
    quality.dispatchEvent(new Event('change'));
  });
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await idle();
  const saved = await progress();
  assert.equal(saved.items.length, 1);
  assert.ok(saved.items[0].episode === 2 && saved.items[0].position > 0);
  console.log('Refresh during a quality change released the old session and preserved progress');
  await settings();
  await page.getByRole('button', { name: 'Clear cache' }).click();
  await page.getByRole('button', { name: 'Remove files' }).click();
  await until(async () => (await cache()).used === 0);
  assert.deepEqual(await progress(), saved);
  assert.equal(requests.length, count);
  assert.deepEqual(errors, []);
  console.log('Offline 1080p English playback verified; cleared cache preserved episode progress');

  // Isolate the watchlist from the earlier series, whose next episode
  // would otherwise have priority. The real tab owns and renews this job.
  await page.close();
  await host.close();
  const syncStart = requests.length;
  hold = false;
  delay = 95;
  host = await start({
    localOrigins: [origin],
    sources: [{ ...movie, label: 'Saved movie 1080p', url: origin + '/saved' }],
  }, join(directory, 'saved-flow'));
  await openPage();
  await detail('Insomnia');
  await page.click('#detailWatchlist');
  await until(async () => (await host.player.api('archive')).entries[movie.id]?.value.watchlist);
  const watchlist = await host.player.api('archive');
  await page.click('#filmDialog [data-close]');
  await settings();
  assert.equal(await page.inputValue('#downloadMode'), 'prepare');
  assert.equal(requests.length, syncStart);
  await page.selectOption('#downloadMode', 'saved');
  await until(async () => (await cache()).preparation?.bytes > 0);
  delay = 350; // Keep the transfer active across cache meter refreshes.
  await page.waitForSelector(job);
  assert.match(await page.locator(job).innerText(), /Syncing.*Insomnia.*1080p/);
  const syncing = await cache();
  assert.equal(syncing.preparation.saved, true);
  assert.equal(syncing.preparation.id, movie.id);
  assert.equal(syncing.preparation.total, video.length);
  const firstBytes = await meter();
  assert.ok(firstBytes > 0 && firstBytes < video.length);
  await page.waitForFunction((n) => document.querySelector('.pc-job progress').value > n, firstBytes);
  await page.close();
  await idle();
  const interrupted = await cache();
  assert.equal(interrupted.downloadMode, 'saved');
  assert.equal(interrupted.preparation, null);
  assert.ok(interrupted.used > firstBytes && interrupted.used < video.length);
  assert.equal(interrupted.items[0].pinned, false);
  const stopped = requests.length;
  await wait(500);
  assert.equal(requests.length, stopped);
  await openPage();
  await until(async () => (await cache()).preparation?.bytes > interrupted.used);
  await settings();
  assert.equal(await page.inputValue('#downloadMode'), 'saved');
  const resumed = await cache();
  assert.equal(resumed.preparation.id, movie.id);
  assert.equal(resumed.items[0].key, interrupted.items[0].key);
  assert.ok(resumed.preparation.networkBytes < resumed.preparation.bytes);
  await page.getByRole('button', { name: 'Stop sync' }).click();
  await idle();
  await page.waitForSelector(job, { state: 'hidden' });
  assert.equal(await page.inputValue('#downloadMode'), 'prepare');
  assert.equal((await cache()).downloadMode, 'prepare');
  assert.ok(requests.length > stopped && requests.slice(syncStart).every((path) => path === '/saved'));
  assert.deepEqual(await host.player.api('archive'), watchlist);
  assert.deepEqual(await progress(), { items: [] });
  assert.deepEqual(errors, []);
  console.log('Saved for later tab sync stopped on close and resumed with cached bytes', interrupted.used);
  console.log('Stop sync reset the download mode without changing the watchlist or playback progress');

  // Close during the very first transfer, before Prepare has returned its
  // session. A new browser and a cold PC host must both find the chosen copy.
  await page.close();
  await host.close();
  const library = join(directory, 'detached');
  const first = requests.length;
  delay = 900;
  host = await start({
    localOrigins: [origin],
    sources: [{ ...movie, label: 'Chosen 1080p', url: origin + '/chosen-movie' }],
  }, library);
  await openPage();
  await detail('Insomnia');
  await page.check('#prepareBackground');
  await page.click('#detailPrepare');
  await until(() => requests.length > first);
  assert.equal((await cache()).preparation?.selecting, true);
  await page.reload();
  delay = 5;
  await page.waitForFunction(() => window.gmSynced);
  await idle();
  const ready = await cache();
  assert.equal(ready.items.length, 1);
  assert.ok(ready.items[0].prepared && ready.items[0].complete);
  assert.equal(ready.used, video.length);
  assert.deepEqual(await progress(), { items: [] });
  await page.close();
  await host.close();
  const filled = requests.length;
  const alternatives = [];
  host = await start({ localOrigins: [origin], sources: alternatives }, library);
  await openPage();
  await detail('Insomnia');
  await page.waitForSelector('#preparedSource:visible');
  await page.click('#detailPlay');
  await page.waitForFunction(() => document.querySelector('#playerVideo').currentTime > 0.5);
  const playing = host.player.active.session;
  assert.equal(host.player.active.key, ready.items[0].key);
  alternatives.push({ ...movie, label: 'Other edition 1080p', url: origin + '/alternative' });
  assert.equal(await page.locator('#playerSource').innerText().then(text => text.includes('Other edition')), false);
  await page.selectOption('#playerSource', 'discover');
  await page.waitForFunction(() =>
    [...document.querySelector('#playerSource').options].some(o => o.text.includes('Other edition')));
  assert.equal(host.player.active.session, playing);
  assert.ok(await page.locator('#playerSource').isEnabled());
  assert.equal(requests.length, filled);
  assert.deepEqual(errors, []);
  await page.click('#playerStop');
  await idle();
  console.log('Reload during opted-in discovery, cold start on same copy and live alternatives passed');

  // A busy PC can leave the question of what plays smoothly unanswered.
  // The last complete answer is sent then, not "no 4K format plays".
  const told = [];
  await page.route('**/api/play', (route) => {
    told.push(route.request().postDataJSON().capabilities);
    return route.fulfill({ status: 422, json: { message: 'No source is available.', code: 'EMPTY' } });
  });
  await page.evaluate(() => {
    navigator.mediaCapabilities.decodingInfo = async () => ({ supported: true, smooth: true, powerEfficient: true });
  });
  await page.click('#detailPlay');
  await until(() => told.length === 1);
  assert.ok(told[0].uhd && told[0].uhdCodecs.length > 0);
  await page.evaluate(() => {
    navigator.mediaCapabilities.decodingInfo = () => new Promise(() => {});
  });
  const asked = Date.now();
  await page.click('#playerRetry');
  await until(() => told.length === 2);
  assert.ok(Date.now() - asked < 3000, 'the remembered answer was used without the longer wait');
  assert.deepEqual(told[1].uhdCodecs, told[0].uhdCodecs);
  assert.equal(told[1].uhd, true);
  // The browser calls a format "not smooth" after it has dropped frames
  // once. With a hardware decoder that is not a reason to refuse 4K.
  await page.evaluate(() => {
    navigator.mediaCapabilities.decodingInfo = async () => ({ supported: true, smooth: false, powerEfficient: true });
  });
  await page.click('#playerRetry');
  await until(() => told.length === 3);
  assert.deepEqual(told[2].uhdCodecs, told[0].uhdCodecs);
  await page.evaluate(() => {
    navigator.mediaCapabilities.decodingInfo = async () => ({ supported: true, smooth: false, powerEfficient: false });
  });
  await page.click('#playerRetry');
  await until(() => told.length === 4);
  assert.deepEqual(told[3].uhdCodecs, []);
  assert.equal(told[3].uhd, false);
  await page.unroute('**/api/play');
  console.log('An unanswered format check used the last complete answer; a hardware decoder kept 4K');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
