/* Desktop Chrome + the real PC broker, player and D-pad navigation.
   Only navigator.getGamepads and the private HTTP media origin are synthetic.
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
async function play(title) {
  await page.locator('#filmSearch').fill(title);
  await page
    .locator('[aria-label^="View ' + title + ' ("]:visible')
    .first()
    .click();
  await page.locator('#detailPlay').focus();
  await pulse('select');
  await page.waitForSelector('#playerDialog[open]');
}
async function picker(title) {
  await pulse('select');
  await page.waitForSelector('#padChoices[open]');
  assert.equal(await page.locator('#padChoiceTitle').innerText(), title);
  assert.equal(await page.locator('#padChoices :focus').getAttribute('aria-pressed'), 'true');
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
  page.setDefaultTimeout(12000);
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
  await play('Insomnia');
  await playing();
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
  await pulse('back');
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
  await play('The Pledge');
  await page.waitForSelector('#playerRetry:visible');
  assert.equal(await focused(), 'playerRetry');
  await moveTo('playerStop', 'up');
  await pulse('select');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });
  assert.equal(host.player.busy, false);
  await pulse('back');
  await page.waitForSelector('#filmDialog', { state: 'hidden' });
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
