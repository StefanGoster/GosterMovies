// Chrome decodes a real synthetic stream. Only touch and Apple's video APIs
// are simulated. The Fullscreen API, desktop controls and broker are real.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';

const bytes = await sample({ duration: 36, tracks: ['eng'] });
const directory = mkdtempSync(join(tmpdir(), 'gm-fullscreen-'));
const item = { id: 'insomnia-2002', type: 'movie', title: 'Test pattern', year: 2002 };
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes', ETag: '"fullscreen"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
  });
  res.end(bytes.subarray(lo, hi + 1));
});

let browser, host;
const errors = [];
try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({
    port: 0, directory, testing: {},
    config: {
      localOrigins: [origin],
      sources: [{ id: item.id, label: '1080p English', url: origin + '/fixture' }],
    },
  });
  browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  for (const device of ['desktop', 'iPad', 'iPhone']) {
    const touch = device !== 'desktop';
    const page = await browser.newPage({
      viewport: device === 'iPhone' ? { width: 390, height: 844 } : { width: 1180, height: 820 },
      hasTouch: touch, isMobile: touch,
    });
    page.setDefaultTimeout(15000);
    await noPad(page);
    page.on('pageerror', (e) => errors.push(e.message));
    let plays = 0;
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
      if (url.pathname === '/api/play') plays++;
      return route.continue();
    });
    if (touch) await page.addInitScript((device) => {
      if (device === 'iPhone') Object.defineProperty(document, 'fullscreenEnabled', { value: false });
      const proto = HTMLVideoElement.prototype;
      proto.webkitEnterFullscreen = function () {
        if (!navigator.userActivation.isActive || !this.readyState) throw new Error('No activation or video');
        this.webkitDisplayingFullscreen = true;
        this.dispatchEvent(new Event('webkitbeginfullscreen'));
      };
      proto.webkitExitFullscreen = function () {
        this.webkitDisplayingFullscreen = false;
        this.dispatchEvent(new Event('webkitendfullscreen'));
      };
    }, device);
    await page.goto(host.origin);
    await page.evaluate((item) => GosterPlayback.play(item), item);
    const playing = (at) => page.waitForFunction((at) => !playerVideo.paused && !playerVideo.seeking &&
      playerVideo.videoHeight === 1080 && playerVideo.currentTime > at &&
      playerVideo.getVideoPlaybackQuality().totalVideoFrames > 5, at);
    await playing(0.5);
    const session = host.player.active.session;
    if (touch) {
      assert.equal(await page.evaluate(() => document.fullscreenEnabled), device === 'iPad');
      await page.tap('#playerFullscreen');
      assert.ok(await page.evaluate(() => playerVideo.webkitDisplayingFullscreen && !document.fullscreenElement));
      await page.evaluate(() => {
        playerVideo.pause();
        playerVideo.currentTime = 11;
      });
      await page.waitForFunction(() => !playerVideo.seeking && playerVideo.readyState >= 2);
      await page.evaluate(() => playerVideo.webkitExitFullscreen());
      assert.ok(await page.evaluate(() => playerVideo.paused && !playerVideo.controls &&
        playerVideo.currentTime === 11 && playerDialog.open && !playerDialog.classList.contains('idle')));
      await page.tap('#playerToggle');
      // Let at least one played interval reach the recovery checkpoint.
      await playing(12.3);
      if (device === 'iPhone') {
        // A native presentation surface can suspend frame callbacks longer
        // than the normal nine-second inline freeze limit.
        await page.tap('#playerFullscreen');
        const at = await page.evaluate(() => {
          playerVideo.requestVideoFrameCallback = () => Number.MAX_SAFE_INTEGER;
          return playerVideo.currentTime;
        });
        await playing(at + 10);
        assert.equal(plays, 1);
        await page.evaluate(() => {
          playerVideo.requestVideoFrameCallback = function (fn) {
            return HTMLVideoElement.prototype.requestVideoFrameCallback.call(this, (...args) => {
              window.inlineFrame = true;
              fn(...args);
            });
          };
          playerVideo.webkitExitFullscreen();
        });
        await page.waitForFunction(() => window.inlineFrame);
        await page.evaluate(() => delete playerVideo.requestVideoFrameCallback);
      } else {
        // If WebKit refuses native presentation, fullscreen the video with
        // native controls, then restore the inline controls after Done.
        await page.evaluate(() => {
          playerVideo.webkitEnterFullscreen = () => { throw new DOMException('Unavailable'); };
        });
        await page.tap('#playerFullscreen');
        await page.waitForFunction(() => document.fullscreenElement === playerVideo && playerVideo.controls);
        await page.evaluate(() => document.exitFullscreen());
        await page.waitForFunction(() => !document.fullscreenElement && !playerVideo.controls);
        await page.evaluate(() => {
          playerVideo.requestFullscreen = () => Promise.reject(new DOMException('Denied'));
        });
        await page.tap('#playerFullscreen');
        await page.waitForFunction(() => !playerNotice.hidden && !playerVideo.controls);
        assert.match(await page.textContent('#playerNotice'), /Full screen is unavailable/);
        await page.evaluate(() => {
          delete playerVideo.webkitEnterFullscreen;
          delete playerVideo.requestFullscreen;
        });
      }
    } else {
      await page.click('#playerFullscreen');
      await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
      assert.equal(await page.evaluate(() => playerVideo.controls), false);
      await page.click('#playerToggle');
      await page.waitForFunction(() => playerVideo.paused);
      await page.click('#playerAhead');
      await page.waitForFunction(() => !playerVideo.seeking && playerVideo.currentTime > 10);
      await page.click('#playerToggle');
      await playing(11);
      await page.click('#playerFullscreen');
      await page.waitForFunction(() => !document.fullscreenElement);
    }
    assert.equal(plays, 1);
    assert.equal(host.player.active.session, session);
    if (touch) {
      // A failed decoder must expose the inline reconnect prompt even if
      // paused. A playing clip can reconnect automatically on the same key.
      const key = host.player.active.key;
      await page.tap('#playerFullscreen');
      const lostAt = await page.evaluate((paused) => {
        if (paused) playerVideo.pause();
        return playerVideo.currentTime;
      }, device === 'iPad');
      if (device === 'iPad') await page.waitForFunction(() => playerToggle.ariaLabel === 'Play');
      const reopened = page.waitForResponse(host.origin + '/api/play');
      await page.evaluate(() => playerVideo.dispatchEvent(new Event('error')));
      await page.waitForFunction(() => !playerVideo.webkitDisplayingFullscreen);
      if (device === 'iPad') {
        assert.match(await page.textContent('#playerStatus'), /Press Play to reconnect/);
        assert.equal(plays, 1);
        await page.tap('#playerToggle');
      }
      assert.ok((await reopened).ok(), await page.textContent('#playerStatus'));
      await playing(lostAt + 0.4);
      assert.equal(plays, 2);
      assert.equal(host.player.active.key, key);
      assert.ok(await page.evaluate((at) => playerVideo.currentTime < at + 2 && !playerVideo.controls, lostAt));
      await page.tap('#playerFullscreen');
      assert.ok(await page.evaluate(() => playerVideo.webkitDisplayingFullscreen));
    }
    const stopped = page.waitForResponse(host.origin + '/api/stop');
    await page.click('#playerStop');
    assert.ok((await stopped).ok());
    await page.waitForFunction(() => !playerDialog.open && !playerVideo.webkitDisplayingFullscreen);
    await page.close();
    console.log(device, 'fullscreen, pause, seek and resume kept one session.', touch ? 'Recovery passed.' : '');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
