/* Desktop Chrome + the real PC broker, player and D-pad navigation.
   Simulated gamepad, private HTTP media, error fixtures and intercepted external pages.
   Does not claim a physical controller button was pressed. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';

const video = await sample({ duration: 45, tracks: ['eng', 'fra'] });
const directory = mkdtempSync(join(tmpdir(), 'gm-pad-ui-'));
const id = 'insomnia-2002';
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1,
    'Accept-Ranges': 'bytes',
    ETag: '"fixture-v1"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
  });
  res.end(video.subarray(lo, hi + 1));
});
let host, browser, page;
const errors = [];
const trackerRequests = [];
const keys = { select: 0, back: 1, pause: 2, lb: 4, rb: 5, up: 12, down: 13, left: 14, right: 15 };
const focused = () => page.evaluate(() => document.activeElement.id);
const playing = (minimum = 0.5) =>
  page.waitForFunction((n) => {
    const v = document.querySelector('#playerVideo');
    return (
      !v.paused &&
      !v.seeking &&
      v.videoHeight === 1080 &&
      v.currentTime > n &&
      v.getVideoPlaybackQuality().totalVideoFrames > 5
    );
  }, minimum);
async function pulse(...actions) {
  for (const action of actions)
    await page.evaluate(async (i) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const key = window.pad.buttons[i];
      key.pressed = true;
      await frame();
      await frame();
      key.pressed = false;
      await frame();
      await frame();
    }, keys[action]);
}
async function moveTo(id, direction = 'right') {
  const path = [];
  while ((await focused()) !== id) {
    const current = await focused();
    assert.ok(
      !path.includes(current) && path.length < 10,
      'Cannot reach ' + id + ' via ' + direction + ' from ' + path.join(' → '),
    );
    path.push(current);
    await pulse(direction);
  }
}
async function play(title, configure) {
  await page.locator('#filmSearch').fill(title);
  await page
    .locator('[aria-label^="View ' + title + ' ("]:visible')
    .first()
    .click();
  await page.locator('#detailPlay').focus();
  if (configure) await configure();
  await pulse('select');
  await page.waitForSelector('#playerDialog[open]');
}
async function picker(title) {
  await pulse('select');
  await page.waitForSelector('#padChoices[open]');
  assert.equal(await page.locator('#padChoiceTitle').innerText(), title);
  assert.equal(await page.locator('#padChoices :focus').getAttribute('aria-pressed'), 'true');
}
async function trackerSearch(expected, prior) {
  assert.equal(await focused(), 'playerRetry');
  await pulse('down');
  assert.equal(await focused(), 'playerTracker');
  assert.equal(trackerRequests.length, prior, 'no lookup on failure or focus');
  const opened = page.waitForEvent('popup');
  const selecting = pulse('select');
  const popup = await opened;
  await popup.waitForLoadState();
  const url = new URL(popup.url());
  assert.equal(url.origin, 'https://rutracker.org');
  assert.equal(url.pathname, '/forum/tracker.php');
  assert.deepEqual([...url.searchParams], [['nm', expected]]);
  assert.equal(await popup.evaluate(() => !window.opener && !document.referrer), true);
  assert.deepEqual(trackerRequests.slice(prior), [url.href]);
  await popup.close();
  await page.bringToFront();
  await selecting;
  await pulse('up');
  if ((await focused()) !== 'playerRetry') await pulse('left');
  assert.equal(await focused(), 'playerRetry');
}
async function tone(expected) {
  const hz = await page.evaluate(async () => {
    if (!window.analyser) {
      const ctx = new AudioContext();
      await ctx.resume();
      const a = (window.analyser = ctx.createAnalyser());
      a.fftSize = 8192;
      ctx.createMediaElementSource(document.querySelector('#playerVideo')).connect(a);
      a.connect(ctx.destination);
    }
    const a = window.analyser,
      bins = new Float32Array(a.frequencyBinCount);
    await new Promise((resolve) => setTimeout(resolve, 550));
    a.getFloatFrequencyData(bins);
    return (bins.indexOf(Math.max(...bins)) * a.context.sampleRate) / a.fftSize;
  });
  assert.ok(Math.abs(hz - expected) < 10, 'Unexpected tone ' + hz);
  console.log('Measured Hz', hz);
}
try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  const config = {
    localOrigins: [origin],
    sources: [
      { id, label: 'Primary 1080p', url: origin + '/one' },
      { id, label: 'Backup 1080p', url: origin + '/two' },
    ],
  };
  host = await startHost({ port: 0, directory, config, testing: {} });
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.context().grantPermissions(['notifications'], { origin: host.origin });
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.context().on('request', (request) => {
    if (new URL(request.url()).hostname === 'rutracker.org') trackerRequests.push(request.url());
  });
  // Popups use the context route, including their first navigation.
  await page.context().route('**/*', (route) =>
    route.request().url().startsWith(host.origin + '/')
      ? route.continue()
      : route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Search fixture</title>' }),
  );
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
  await page.evaluate(() => {
    const pad = (window.pad = {
      mapping: 'standard',
      connected: true,
      index: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
    });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await page.waitForSelector('body.tv-mode');
  for (const selector of ['#playQuality', '#playerQuality'])
    assert.deepEqual(await page.locator(selector + ' option').allTextContents(), ['Auto', '1080p', '4K', '720p']);
  // Request a combination absent from the 1080p fixture. Only an explicit
  // reset may relax it, even if the first source would otherwise play.
  const filtered = [];
  const recordFilters = (request) => {
    if (request.url().endsWith('/api/play')) filtered.push(request.postDataJSON());
  };
  page.on('request', recordFilters);
  await play('Insomnia', async () => {
    assert.equal(await page.locator('#playFilterSummary').innerText(), 'Auto');
    await pulse('down', 'down', 'down');
    assert.equal(await focused(), 'notifyReady');
    await pulse('select');
    assert.equal(await page.isChecked('#notifyReady'), true);
    await pulse('select', 'up', 'up', 'up');
    assert.equal(await page.isChecked('#notifyReady'), false);
    assert.equal(await focused(), 'detailPlay');
    await pulse('right');
    await picker('Quality');
    await pulse('down', 'down', 'select');
    await pulse('down', 'select', 'down');
    await picker('Picture range');
    await pulse('down', 'down', 'down', 'down', 'select');
    await pulse('right');
    await picker('Source audio');
    await pulse('down', 'down', 'down', 'down', 'select');
    await pulse('left', 'down', 'select');
    assert.equal(await focused(), 'playEnglish');
    assert.equal(
      await page.locator('#playFilterSummary').innerText(),
      '4K · Dolby Vision · Dolby TrueHD · English only',
    );
    assert.equal(filtered.length, 0);
    await pulse('up', 'up', 'up');
    assert.equal(await focused(), 'detailPlay');
  });
  await page.waitForSelector('#playerReset:visible');
  assert.equal(host.player.active, null);
  assert.equal(
    await page.locator('#playerInfo').textContent(),
    'Filters · 4K · Dolby Vision · Dolby TrueHD · English only',
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].quality, '4k');
  assert.equal(filtered[0].picture, 'dv');
  assert.equal(filtered[0].sound, 'truehd');
  assert.equal(filtered[0].englishOnly, true);
  await pulse('right');
  assert.equal(await focused(), 'playerReset');
  await pulse('select');
  await playing();
  page.off('request', recordFilters);
  assert.equal(filtered.length, 2);
  assert.equal(filtered[1].quality, 'auto');
  assert.equal(filtered[1].picture, 'auto');
  assert.equal(filtered[1].sound, 'auto');
  assert.equal(filtered[1].englishOnly, false);
  assert.equal(await page.locator('#playFilterSummary').textContent(), 'Auto');
  console.log('Controller filters and explicit reset to Auto passed');
  assert.equal(await focused(), 'playerToggle');
  await tone(440);
  await pulse('pause');
  await page.waitForFunction(() => document.querySelector('#playerVideo').paused);
  await pulse('rb');
  await page.waitForFunction(() => document.querySelector('#playerVideo').currentTime >= 10);
  await pulse('lb');
  await page.waitForFunction(() => document.querySelector('#playerVideo').currentTime < 5);
  await pulse('rb', 'select');
  await playing(10.5);
  console.log('Pause, shoulder seek and resume passed');
  await moveTo('playerAudio');
  await picker('Audio');
  await pulse('down');
  assert.match(await page.locator('#padChoices :focus').innerText(), /French/);
  await pulse('back');
  assert.equal(await focused(), 'playerAudio');
  assert.equal(host.player.active.language, 'eng');
  await picker('Audio');
  await pulse('down', 'select');
  await page.waitForFunction(
    () =>
      document.querySelector('#playerAudio').value === '2' &&
      document.querySelector('#playerDialog').classList.contains('ready'),
  );
  await playing(10);
  await tone(880);
  assert.equal(host.player.active.language, 'fra');
  await moveTo('playerQuality');
  await picker('Playback quality');
  await pulse('down', 'back');
  assert.equal(await focused(), 'playerQuality');
  await picker('Playback quality');
  await pulse('down', 'select');
  await page.waitForFunction(
    () =>
      document.querySelector('#playerQuality').value === '1080p' &&
      document.querySelector('#playerDialog').classList.contains('ready'),
  );
  await playing(10);
  assert.equal(host.player.active.language, 'fra');
  await moveTo('playerSource');
  const original = host.player.active.key;
  await picker('Source');
  assert.match(await page.locator('#padChoices :focus').innerText(), /^Automatic · Primary/);
  assert.equal(await page.locator('#playerSource').inputValue(), '');
  await pulse('down');
  assert.match(await page.locator('#padChoices :focus').innerText(), /Backup/);
  await pulse('select');
  await page.waitForFunction(() =>
    document.querySelector('#playerSource').selectedOptions[0]?.text.includes('Backup'),
  );
  await playing(10);
  assert.notEqual(host.player.active.key, original);
  await tone(880);
  await pulse('back');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  await page.waitForFunction(async () => (await gmApi('progress')).items.length === 1);
  assert.equal(await focused(), 'detailPlay');
  // An unverifiable timeline must not be treated as permission to pick
  // an approximate playhead or start over during a recovery.
  const before = await page.evaluate(() => gmApi('progress'));
  const resuming = [];
  await page.route(
    '**/api/play',
    (route) => {
      resuming.push(route.request().postDataJSON());
      return route.fulfill({
        status: 422,
        json: {
          code: 'TIMELINE',
          unverifiedResume: resuming.length === 1,
          resumePosition: 3671.5,
          restartRequired: true,
          restartKey: 'other-cut',
          sources: [{ key: 'other-cut', label: 'Other version' }],
        },
      });
    },
    { times: 2 },
  );
  await pulse('select');
  await page.waitForSelector('#playerDialog.confirming');
  assert.equal(await focused(), 'playerKeep');
  assert.equal(await page.locator('#playerTracker').isVisible(), false);
  assert.match(await page.locator('#playerStatus').innerText(), /release is verified.*1:01:11.*no scene reference/);
  await pulse('select');
  assert.equal(await focused(), 'playerRetry');
  assert.match(await page.locator('#playerStatus').innerText(), /1:01:11 is saved/);
  assert.equal(await page.locator('#playerSource').inputValue(), '');
  assert.equal(resuming.length, 1);
  await pulse('select');
  await page.waitForSelector('#playerDialog.confirming');
  assert.match(await page.locator('#playerStatus').innerText(), /couldn’t match.*1:01:11/);
  assert.equal(resuming.length, 2);
  assert.equal(resuming[1].key, undefined);
  assert.equal(resuming[1].restart, undefined);
  assert.equal(resuming[1].approximate, undefined);
  await pulse('back');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => gmApi('progress')), before);
  console.log('Keep my place and automatic retry preserved progress and timeline consent');
  await pulse('back');
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
  await play('The Pledge');
  assert.equal(await page.locator('#playQuality').inputValue(), 'auto');
  assert.equal(await page.locator('#playFilters').evaluate((el) => el.open), false);
  await page.waitForSelector('#playerRetry:visible');
  assert.equal(await focused(), 'playerRetry');
  await page.route('**/api/free-options', (route) =>
    route.fulfill({
      json: { options: [{ name: 'Example', url: 'https://watch.example/fixture', ads: false }] },
    }),
  );
  await pulse('right', 'select');
  await page.waitForSelector('#freeOptions a');
  await pulse('down');
  assert.equal(await page.locator('#freeOptions a:focus').count(), 1);
  await pulse('back');
  await page.waitForSelector('#freeOptions', { state: 'detached' });
  assert.equal(await page.locator('#playerDialog .title-free:focus').count(), 1);
  await pulse('left');
  assert.equal(await focused(), 'playerRetry');
  await trackerSearch('The Pledge 2001', 0);
  await moveTo('playerStop', 'up');
  await pulse('select');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  assert.equal(host.player.busy, false);
  await pulse('back');
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
  await page.route('**/api/play', (route) => route.fulfill({
    status: 422,
    json: { code: 'COOLING', message: 'All matching sources recently failed.' },
  }), { times: 1 });
  await play('Breaking Bad', async () => {
    await page.fill('#playSeason', '2');
    await page.focus('#detailPlay');
  });
  await page.waitForSelector('#playerRetry:visible');
  await trackerSearch('Breaking Bad сезон 2', 1);
  await pulse('back');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  await pulse('back');
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
  console.log('Manual external search verified for movie and series. No automatic tracker visits');
  await page.locator('#toolsMenu>summary').click();
  await page.locator('#pcSettings').click();
  const retention = page.locator('#pcSettingsDialog select:enabled');
  await retention.focus();
  await picker('Keep cached files');
  await pulse('up', 'select');
  await page.waitForFunction(async () => (await gmApi('cache')).retentionDays === 7);
  assert.equal(await retention.inputValue(), '7');
  await pulse('back');
  await page.waitForSelector('#pcSettingsDialog', { state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log(
    'Picker cancellation, audio, source, Back, Stop on unavailable title and cache retention passed',
  );
} catch (error) {
  if (page)
    console.log(
      await page.evaluate(() => ({
        focus: document.activeElement.id,
        label: document.activeElement.textContent.slice(0, 60),
        status: document.querySelector('#playerStatus')?.textContent,
        dialogs: [...document.querySelectorAll('dialog[open]')].map((d) => d.id),
      })),
      errors,
    );
  throw error;
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
