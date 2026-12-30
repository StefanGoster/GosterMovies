/* Desktop Chrome + the real PC broker, player and D-pad navigation.
   Simulated gamepad, private HTTP media, error fixtures and intercepted tracker requests.
   Does not claim a physical controller button was pressed. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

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
const trackerPages = [];
const episode = { id: 'breaking-bad-2008-series', season: 2, episode: 3 };
let popups = 0;
const keys = {
  select: 0, back: 1, pause: 2, search: 3, lb: 4, rb: 5, lt: 6, rt: 7,
  help: 8, menu: 9, audio: 10, subtitles: 11, up: 12, down: 13, left: 14, right: 15,
};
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
async function tryTracker(expected, prior) {
  assert.equal(await focused(), 'playerRetry');
  await pulse('down');
  assert.equal(await focused(), 'playerTracker');
  assert.equal(await page.locator('#playerTracker').innerText(), 'Try RuTracker');
  assert.equal(trackerRequests.length, prior, 'no lookup on failure or focus');
  // No live index or user account. Simulate no release for the movie.
  // For the episode, substitute our loopback provider after observing the
  // original request so the PC host still plays the exact episode in-app.
  await page.route('**/api/play', (route) => {
    const body = route.request().postDataJSON();
    if (!expected.episode)
      return route.fulfill({ status: 422, json: { code: 'EMPTY', message: 'No fixture release.' } });
    return route.continue({ postData: JSON.stringify({ ...body, trackerOnly: undefined }) });
  }, { times: 1 });
  const response = page.waitForResponse(host.origin + '/api/play');
  await pulse('select');
  assert.equal((await response).status(), expected.episode ? 200 : 422);
  assert.equal(trackerRequests.length, prior + 1);
  const { id, season, episode, quality, key, trackerOnly } = trackerRequests[prior];
  assert.deepEqual({ id, season, episode }, { season: undefined, episode: undefined, ...expected });
  assert.equal(trackerOnly, true);
  assert.equal(quality, 'auto');
  assert.equal(key, undefined);
  if (expected.episode) {
    await playing();
    assert.equal(await page.locator('#playerTracker').isVisible(), false);
  } else {
    await page.waitForSelector('#playerRetry:visible');
    assert.equal(await focused(), 'playerRetry');
  }
  assert.equal(popups, 0);
  assert.deepEqual(trackerPages, []);
  assert.equal(await page.locator('#playerDialog[open]').count(), 1);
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
      { ...episode, label: 'Episode 1080p', url: origin + '/episode' },
    ],
  };
  host = await startHost({ port: 0, directory, config, testing: {} });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  }));
  page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.context().grantPermissions(['notifications'], { origin: host.origin });
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('popup', () => popups++);
  page.context().on('request', (request) => {
    if (new URL(request.url()).hostname === 'rutracker.org') trackerPages.push(request.url());
    if (request.url() === host.origin + '/api/play' && request.postDataJSON().trackerOnly)
      trackerRequests.push(request.postDataJSON());
  });
  // Block external pages even on an unexpected popup's first navigation.
  await page.context().route('**/*', (route) =>
    route.request().url().startsWith(host.origin + '/')
      ? route.continue()
      : route.abort(),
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
  // The first poll intentionally ignores buttons held while connecting.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const display = async (on) => {
    assert.equal(await page.locator('html.tv-mode body.tv-mode').count(), Number(on));
    assert.equal(await page.getAttribute('#tvModeToggle', 'aria-pressed'), String(on));
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('gostermovies:display:v1')).tv), on);
  };
  await page.focus('#homeFeatureDetails');
  await pulse('menu');
  await display(false);
  assert.equal(await page.locator('#homeFeatureDetails.tv-focus:focus').count(), 1);
  await pulse('help');
  assert.equal(await focused(), 'tvHelpDone');
  assert.match(await page.locator('#tvShortcuts').innerText(), /Menu \/ Start/);
  await pulse('menu');
  await display(true);
  assert.equal(await focused(), 'tvHelpDone');
  await pulse('back');
  assert.equal(await focused(), 'homeFeatureDetails');
  await page.keyboard.press('?');
  await page.waitForSelector('#tvShortcuts[open]');
  await pulse('help');
  await page.waitForSelector('#tvShortcuts', { state: 'hidden' });
  await page.click('#toolsMenu>summary');
  await page.click('#tvHelp');
  await pulse('back');
  await pulse('search', 'select', 'search');
  assert.equal(await page.inputValue('#tvSearchProxy'), 'a ');
  await pulse('pause', 'pause', 'rt');
  await page.waitForSelector('#tvSearchDialog', { state: 'hidden' });
  assert.equal(await page.inputValue('#filmSearch'), '');
  const first = page.locator('.home-rail .poster-button:visible').first();
  await first.focus();
  await pulse('rt');
  assert.equal(await first.evaluate((node) => document.activeElement !== node), true);
  await pulse('lt');
  assert.equal(await first.evaluate((node) => document.activeElement === node), true);
  console.log('TV toggled both ways, compact focus, help, controller keyboard and paging passed');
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
    assert.equal(await focused(), 'prepareResume');
    await pulse('select');
    assert.equal(await page.isChecked('#prepareBackground'), true);
    await pulse('up', 'select');
    assert.equal(await page.isChecked('#prepareResume'), false);
    await pulse('down', 'down');
    assert.equal(await focused(), 'notifyReady');
    await pulse('select');
    assert.equal(await page.isChecked('#notifyReady'), true);
    await pulse('select', 'up', 'up', 'up', 'up');
    assert.equal(await page.isChecked('#notifyReady'), false);
    assert.equal(await focused(), 'detailPlay');
    await pulse('right');
    assert.equal(await focused(), 'playQuality');
    await pulse('right');
    await picker('Data use on this device');
    await pulse('down', 'down', 'back');
    assert.equal(await page.inputValue('#playData'), 'original');
    await pulse('left');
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
  const session = host.player.active;
  await pulse('lt');
  assert.equal(await page.locator('#playerVideo').evaluate((v) => v.volume), 0.95);
  await pulse('rt');
  assert.equal(await page.locator('#playerVideo').evaluate((v) => v.volume), 1);
  await pulse('subtitles');
  assert.match(await page.locator('#tvTip').innerText(), /No subtitles/);
  await pulse('audio');
  assert.equal(await page.locator('#padChoiceTitle').innerText(), 'Audio');
  await pulse('help', 'back');
  assert.equal(await page.locator('#padChoices :focus').getAttribute('aria-pressed'), 'true');
  await pulse('back');
  await pulse('menu', 'menu');
  assert.equal(await focused(), 'playerToggle');
  assert.ok(host.player.active === session);
  assert.equal(await page.locator('#playerVideo').evaluate((v) => v.paused), true);
  console.log('Trigger volume, track pickers, nested help and paused mode toggling passed');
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
  await moveTo('playerData');
  await picker('Data use on this device');
  await pulse('down', 'down');
  assert.equal(await page.locator('#padChoices :focus').innerText(), 'Weak LTE');
  await pulse('back');
  assert.equal(await focused(), 'playerData');
  assert.equal(host.player.active.travel, undefined);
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
  await tryTracker({ id: 'the-pledge-2001' }, 0);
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
    await page.fill('#playEpisode', '3');
    await page.focus('#detailPlay');
  });
  await page.waitForSelector('#playerRetry:visible');
  await tryTracker(episode, 1);
  await pulse('back');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  await pulse('back');
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
  console.log('In-app tracker retry, empty movie result and exact episode fixture playback passed. No popups.');
  await page.locator('#toolsMenu>summary').click();
  await page.locator('#pcSettings').click();
  const retention = page.locator('#cacheRetention:enabled');
  await retention.focus();
  await picker('Keep cached files');
  await pulse('up', 'select');
  await page.waitForFunction(async () => (await gmApi('cache')).retentionDays === 7);
  assert.equal(await retention.inputValue(), '7');
  const mode = page.locator('#downloadMode');
  assert.equal(await mode.inputValue(), 'prepare');
  assert.equal(await page.locator('#pcSettingsDialog select').first().getAttribute('id'), 'cacheRetention');
  await pulse('down');
  assert.equal(await focused(), 'downloadMode');
  await picker('Automatic downloads');
  await pulse('down', 'back');
  assert.equal(await mode.inputValue(), 'prepare');
  // Exercise status rendering without starting a real scheduler or network download.
  const commands = [];
  const snapshot = await host.player.api('cache');
  let mock = snapshot;
  const watching = { ...episode, quality: '1080p', bytes: 300, total: 1000, runway: 45 };
  const mockCache = (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON();
      commands.push(body);
      mock = { ...snapshot, downloadMode: body.mode || 'prepare' };
      if (body.mode === 'current') {
        mock.watching = watching;
        mock.items = [
          { ...watching, contiguous: 5 },
          { ...watching, quality: '4k', bytes: 700, contiguous: 650 },
        ];
      }
      if (body.mode === 'saved') {
        mock.preparation = { ...watching, saved: true };
        mock.syncMessage = 'Saved for later · 2 queued';
      }
    }
    return route.fulfill({ json: mock });
  };
  await page.route('**/api/cache', mockCache);
  await page.evaluate(() => {
    window.modeChanges = 0;
    window.addEventListener('gm-download-mode', () => window.modeChanges++);
  });
  await picker('Automatic downloads');
  await pulse('down', 'select');
  await page.waitForFunction(() => window.modeChanges === 1);
  assert.equal(await mode.inputValue(), 'current');
  assert.match(await page.locator('.pc-job').innerText(), /S2 E3.*1080p[\s\S]*30%.*45 sec/);
  assert.equal(await page.locator('.pc-job button').isVisible(), false);
  const variants = page.locator('#pcSettingsDialog details[data-versions]');
  assert.equal(await variants.count(), 1);
  assert.match(await variants.locator('..').textContent(), /4K.*70%.*65% continuous from start/);
  assert.match(await variants.textContent(), /1 other copy.*all partial.*1080p.*30%.*<1% continuous from start/);
  assert.doesNotMatch(await variants.textContent(), /Fully cached|100%/);
  await picker('Automatic downloads');
  await pulse('down', 'select');
  await page.waitForFunction(() => window.modeChanges === 2);
  assert.equal(await mode.inputValue(), 'saved');
  assert.match(await page.locator('.pc-downloads').innerText(), /next episode[\s\S]*2 queued/);
  assert.match(await page.locator('.pc-job').innerText(), /Syncing.*S2 E3/);
  await pulse('down');
  assert.equal(await page.locator('.pc-job button:focus').count(), 1);
  assert.equal(await page.locator('.pc-job button:focus').innerText(), 'Stop sync');
  await pulse('select');
  await page.waitForFunction(() => window.modeChanges === 3);
  assert.equal(await mode.inputValue(), 'prepare');
  assert.equal(await retention.inputValue(), '7');
  assert.equal(await page.locator('.pc-job').isVisible(), false);
  assert.deepEqual(commands, [
    { action: 'downloads', mode: 'current' },
    { action: 'downloads', mode: 'saved' },
    { action: 'cancel' },
  ]);
  await page.unroute('**/api/cache', mockCache);
  console.log('Download choices, playback cache status, Saved queue and Stop sync passed with fixture responses');
  await pulse('back');
  await page.waitForSelector('#pcSettingsDialog', { state: 'hidden' });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator('[data-shelf=store]').click();
  const firstCase = page.locator('.store-case').first();
  await firstCase.focus();
  await pulse('rt');
  assert.ok(await firstCase.evaluate((el) => el !== document.activeElement));
  await pulse('lt');
  assert.ok(await firstCase.evaluate((el) => el === document.activeElement));
  await pulse('help');
  assert.ok(await page.locator('#tvShortcuts').evaluate((el) => el.scrollHeight <= el.clientHeight + 1));
  await pulse('back');
  assert.ok(await firstCase.evaluate((el) => el === document.activeElement));
  await pulse('rb', 'down');
  await page.waitForSelector('.vibe-cloud:focus');
  const mood = await page.locator('.vibe-cloud:focus').getAttribute('data-vibe');
  await pulse('menu', 'help', 'back');
  await display(false);
  assert.equal(await page.locator('.vibe-cloud.tv-focus:focus').getAttribute('data-vibe'), mood);
  await pulse('menu');
  await display(true);
  assert.equal(await page.locator('.vibe-cloud.tv-focus:focus').getAttribute('data-vibe'), mood);
  console.log('Store paging, 720p shortcuts and VIBE focus across display modes passed');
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
