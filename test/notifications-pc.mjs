// Real Chrome and private test permissions. Simulate hidden tabs and capture
// Notification construction so the suite never posts a system notification.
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

const file = await sample({ duration: 18, tracks: ['eng'], container: 'mp4', ac3: false });
const dir = mkdtempSync(join(tmpdir(), 'gm-ready-'));
const server = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  const end = Math.min(hi, file.length - 1);
  res.writeHead(206, {
    'Content-Length': end - lo + 1,
    'Content-Range': 'bytes ' + lo + '-' + end + '/' + file.length,
    'Accept-Ranges': 'bytes',
    ETag: '"sample-v1"',
  });
  res.end(file.subarray(lo, end + 1));
});

let host, browser, page;
const errors = [];
async function detail(title) {
  await page.fill('#filmSearch', title);
  await page
    .locator('[aria-label^="View ' + title + ' ("]:visible')
    .first()
    .click();
  await page.waitForSelector('#detailPlay');
}
async function stop() {
  await page.click('#playerStop');
  for (let i = 0; i < 100 && host.player.busy; i++) await wait(50);
  assert.equal(host.player.busy, false);
}
const away = (value) =>
  page.evaluate((v) => {
    window.away = v;
    document.dispatchEvent(new Event('visibilitychange'));
  }, value);
const count = () => page.evaluate(() => window.alerts.length);
const playing = () =>
  page.waitForFunction(
    () => document.querySelector('video').currentTime > 0.7 && !document.querySelector('video').paused,
  );
try {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const config = {
    localOrigins: [base],
    sources: [
      { id: 'insomnia-2002', label: '1080p', url: base + '/movie' },
      { id: 'breaking-bad-2008-series', season: 1, episode: 2, label: '1080p', url: base + '/episode' },
    ],
  };
  host = await startHost({ port: 0, directory: dir, config, testing: {} });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  }));
  const context = await browser.newContext({ viewport: { width: 1500, height: 930 } });
  await context.grantPermissions(['notifications'], { origin: host.origin });
  page = await context.newPage();
  page.setDefaultTimeout(16000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(host.origin + '/')
      ? r.continue()
      : r.abort(),
  );
  await page.addInitScript(() => {
    const native = window.Notification;
    window.alerts = [];
    window.prompts = window.focusCount = 0;
    window.focus = () => window.focusCount++;
    Object.defineProperty(document, 'hidden', { get: () => Boolean(window.away) });
    window.Notification = class {
      static get permission() {
        return window.permission || native.permission;
      }
      static async requestPermission() {
        window.prompts++;
        return (window.permission = 'denied');
      }
      constructor(title, options) {
        this.title = title;
        this.body = options.body;
        window.alerts.push(this);
      }
      close() {
        this.closed = true;
      }
    };
  });
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
  await detail('Insomnia');
  assert.equal(await page.evaluate(() => Notification.permission), 'granted');
  assert.equal(await page.isChecked('#notifyReady'), false);
  await page.evaluate(() => (window.permission = 'default'));
  assert.equal(await page.evaluate(() => window.prompts), 0);
  await page.click('#notifyReady');
  assert.equal(await page.evaluate(() => window.prompts), 1);
  assert.equal(await page.isChecked('#notifyReady'), false);
  await page.evaluate(() => (window.permission = null));
  await page.check('#notifyReady');
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await detail('Insomnia');
  assert.equal(await page.isChecked('#notifyReady'), true);
  await away(true);
  await page.click('#detailPlay');
  await page.waitForFunction(() => window.alerts.length === 1);
  assert.ok(
    await page.evaluate(() => {
      const v = document.querySelector('video');
      return v.videoWidth > 0 && v.buffered.length > 0 && v.buffered.end(0) > v.currentTime;
    }),
  );
  const held = await page.evaluate(() => {
    const v = document.querySelector('video');
    v.dispatchEvent(new Event('canplay'));
    window.alerts[0].onclick();
    return [v.paused, v.readyState, window.focusCount, window.alerts[0].closed, window.alerts[0].body];
  });
  assert.ok(held[0] && held[1] >= 3 && held[2] === 1 && held[3]);
  assert.doesNotMatch(held[4], /Insomnia/i);
  await away(false);
  await wait(300);
  assert.equal(await page.evaluate(() => document.querySelector('video').paused), true);
  assert.deepEqual(await host.player.api('progress'), { items: [] });
  await page.click('#playerToggle');
  await playing();
  await stop();
  await page.click('#detailPlay');
  await playing();
  await stop();
  assert.equal(await count(), 1);
  console.log('Opt-in, hidden ready pause, explicit Play and visible autoplay passed');

  await away(true);
  await page.evaluate(() => {
    Object.defineProperty(document.querySelector('video'), 'readyState', { value: 2, configurable: true });
  });
  await page.click('#detailPlay');
  await page.waitForFunction(() => document.querySelector('video').videoWidth > 0);
  assert.equal(await count(), 1);
  await stop();
  await page.evaluate(() => {
    const v = document.querySelector('video');
    delete v.readyState;
    v.dispatchEvent(new Event('canplay'));
  });
  assert.equal(await count(), 1);
  await away(false);
  await page.keyboard.press('Escape');
  await detail('Breaking Bad');
  await page.fill('#playEpisode', '2');
  await page.check('#prepareBackground');
  await away(true);
  await page.click('#detailPrepare');
  await page.waitForFunction(() => window.alerts.length === 2);
  assert.equal((await host.player.api('cache')).job.status, 'ready');
  assert.equal((await host.player.api('progress')).items.length, 1);
  assert.doesNotMatch(await page.evaluate(() => window.alerts[1].body), /Breaking Bad/i);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pcSettingsDialog', { state: 'hidden' });

  // Simulate terminal cache states and a different tab replacing our job.
  const cache = await host.player.api('cache');
  let job;
  await page.route('**/api/prepare', (r) => {
    job.request ||= r.request().postDataJSON().request;
    return r.fulfill({ json: { session: 'fixture', background: true } });
  });
  await page.route('**/api/cache', (r) => r.fulfill({ json: { ...cache, job } }));
  for (job of [
    { status: 'failed' },
    { status: 'partial' },
    { status: 'cancelled' },
    { status: 'ready', request: 'other' },
  ]) {
    await page.click('#detailPrepare');
    await page.waitForSelector('#pcSettingsDialog[open] select:enabled');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#pcSettingsDialog', { state: 'hidden' });
  }
  await wait(250);
  assert.equal(await count(), 2);
  assert.deepEqual(errors, []);
  console.log(
    'Matched background preparation only. Stop, failed, partial, cancelled and replaced jobs stayed silent',
  );
} catch (error) {
  console.error(
    errors,
    (await host?.player.api('cache'))?.job,
    await page?.evaluate(() => ({
      visible: !document.hidden,
      opted: document.querySelector('#notifyReady').checked,
      status: document.querySelector('#playerStatus').textContent,
      alerts: window.alerts,
      dialogs: [...document.querySelectorAll('dialog[open]')].map((el) => el.id),
    })),
  );
  throw error;
} finally {
  await browser?.close();
  await host?.close();
  server.closeAllConnections();
  server.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
