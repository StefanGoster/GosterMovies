/* Disposable Chrome, real PC host and a moving 1080p fixture. No private library. */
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

const video = await sample({ duration: 28, tracks: ['eng'] });
const directory = mkdtempSync(join(tmpdir(), 'gm-pause-ui-'));
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1,
    'Accept-Ranges': 'bytes',
    ETag: '"pause-fixture"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
  });
  res.end(video.subarray(lo, hi + 1));
});
let host, browser;
const errors = [];
async function until(check) {
  const deadline = Date.now() + 14000;
  while (!check()) {
    if (Date.now() > deadline) assert.fail('Timed out waiting for ' + check);
    await wait(50);
  }
}
try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  const config = {
    localOrigins: [origin],
    sources: [{ id: 'insomnia-2002', label: '1080p', url: origin + '/movie' }],
  };
  host = await startHost({ port: 0, directory, config, testing: { ttl: 3000 } });
  browser = withoutPads(await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] }));
  const context = await browser.newContext({ viewport: { width: 1500, height: 930 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  let plays = 0,
    suppress = false,
    drops = 0,
    restored = false;
  await context.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(host.origin + '/')) return route.abort();
    if (url.endsWith('/api/play')) plays++;
    if (url.endsWith('/api/heartbeat') && suppress) {
      drops++;
      return route.abort();
    }
    return route.continue();
  });
  page.on('response', (response) => {
    if (
      drops >= 2 &&
      response.url().endsWith('/api/heartbeat') &&
      response.ok() &&
      response.request().postDataJSON().paused
    )
      restored = true;
  });
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
  await page.fill('#filmSearch', 'Insomnia');
  await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
  await page.click('#detailPlay');
  await page.waitForFunction(() => {
    const v = document.querySelector('#playerVideo');
    return !v.paused && v.currentTime > 1 && v.getVideoPlaybackQuality().totalVideoFrames > 10;
  });
  const session = host.player.active;
  const frame = () =>
    page.evaluate(async () => {
      const v = document.querySelector('#playerVideo');
      const still = document.querySelector('#playerStill');
      const { width, height } = still;
      const pixels = still.getContext('2d').getImageData(0, 0, width, height).data;
      return {
        paused: v.paused,
        time: v.currentTime,
        width,
        height,
        hash: [...new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))],
        nonblank: pixels.some((p, i) => i % 4 !== 3 && p > 100),
      };
    });
  await page.click('#playerToggle');
  await page.waitForSelector('#playerStill');
  await until(() => session.paused && session.played > 0);
  const saved = await host.player.api('progress');
  const still = await frame();
  assert.ok(still.paused && still.nonblank);
  assert.deepEqual([still.width, still.height], [1920, 1080]);

  // The browser can suspend all timers for longer than the normal playback lease.
  // Drop heartbeats after the acknowledged pause, including the visibility change.
  suppress = true;
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  const other = await context.newPage();
  await other.bringToFront();
  const blurred = await page.evaluate(() => !document.hasFocus());
  const native = await page.evaluate(() => document.hidden);
  if (!native) {
    // Headless Chrome can change focus while keeping both pages visible.
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }
  await wait(7300);
  await until(() => drops >= 2);
  assert.ok(host.player.active === session && session.paused);
  assert.equal(plays, 1);
  assert.deepEqual(await frame(), still);
  assert.deepEqual(await host.player.api('progress'), saved);
  console.log(
    'Paused through tab switch and',
    drops,
    'missed heartbeats.',
    native
      ? 'Native visibility changes.'
      : (blurred ? 'Native tab blur' : 'Tab switch') + ' with simulated visibilitychange.',
  );
  suppress = false;
  await page.bringToFront();
  if (!native) {
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    });
  }
  await until(() => restored);
  await page.waitForSelector('#playerStill');
  assert.deepEqual(await frame(), still);
  assert.deepEqual(await host.player.api('progress'), saved);
  assert.ok(host.player.active === session && session.paused);
  const frames = await page
    .locator('#playerVideo')
    .evaluate((v) => v.getVideoPlaybackQuality().totalVideoFrames);
  await page.click('#playerToggle');
  await page.waitForFunction(
    ({ frames, time }) => {
      const v = document.querySelector('#playerVideo');
      return (
        !v.paused && v.currentTime > time + 0.7 && v.getVideoPlaybackQuality().totalVideoFrames > frames + 8
      );
    },
    { frames, time: still.time },
  );
  await until(() => !session.paused);
  assert.equal(await page.locator('#playerStill').count(), 0);
  assert.ok(host.player.active === session);
  assert.equal(plays, 1);
  await page.click('#playerStop');
  await until(() => !host.player.busy);
  assert.equal(session.workers.size, 0);
  assert.equal(await page.locator('#playerStill').count(), 0);
  assert.deepEqual(errors, []);
  console.log('Identical paused frame and progress, explicit resume in one session, clean Stop.');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
