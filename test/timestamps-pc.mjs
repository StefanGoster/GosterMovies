import { chromium } from 'playwright-core';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { decodeOrderTimes, sample } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

// A generated MP4 whose reordered pictures carry decode times, played in
// Chrome through a temporary host. The browser must present every picture
// in order from the start and after a seek. GM_EXPECT_DEFECT=1 documents the
// symptom when the detection is disabled by hand.
const temp = mkdtempSync('.runtime/qa-');
const options = { duration: 24, tracks: ['eng'], container: 'mp4', ac3: false, reordered: 'h264' };
const damaged = await decodeOrderTimes(await sample(options));
const srv = createServer((req, res) => {
  if (req.url !== '/damaged') return res.writeHead(404).end();
  const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-').map(Number);
  const end = Math.min(b || damaged.length - 1, damaged.length - 1);
  res.writeHead(206, {
    'Content-Length': end - a + 1,
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + a + '-' + end + '/' + damaged.length,
  });
  res.end(damaged.subarray(a, end + 1));
});
srv.listen(0, '127.0.0.1');
await once(srv, 'listening');
const local = 'http://127.0.0.1:' + srv.address().port;
const host = await startHost({
  port: 0,
  directory: temp,
  config: {
    localOrigins: [local],
    sources: [{ id: 'insomnia-2002', label: 'Damaged 1080p', url: local + '/damaged' }],
  },
  testing: { fixtures: new Map() },
});
let browser, page;
const playing = (position) =>
  page.waitForFunction(
    (p) => {
      const v = document.querySelector('video');
      return v.currentTime >= p && !v.paused && !v.seeking && v.readyState >= 2;
    },
    position,
    { timeout: 55000 },
  );
// Media time of each picture the compositor presents, plus decoder counters.
const watch = (ms) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const v = document.querySelector('video');
        const before = v.getVideoPlaybackQuality();
        const times = [];
        const until = performance.now() + ms;
        const step = (now, frame) => {
          times.push(frame.mediaTime);
          if (performance.now() < until) return v.requestVideoFrameCallback(step);
          const after = v.getVideoPlaybackQuality();
          resolve({
            times,
            dropped: after.droppedVideoFrames - before.droppedVideoFrames,
            decoded: after.totalVideoFrames - before.totalVideoFrames,
          });
        };
        v.requestVideoFrameCallback(step);
      }),
    ms,
  );
function summary({ times, dropped, decoded }) {
  let reversed = 0,
    longest = 0;
  for (let i = 1; i < times.length; i++) {
    if (times[i] < times[i - 1]) reversed++;
    longest = Math.max(longest, times[i] - times[i - 1]);
  }
  return { presented: times.length, reversed, longestStepMs: Math.round(longest * 1000), dropped, decoded };
}
try {
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  }));
  page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
  await page.route('**/*', (r) => (r.request().url().startsWith(host.origin + '/') ? r.continue() : r.abort()));
  page.on('pageerror', (e) => console.error('Page error', e.message));
  await page.goto(host.origin);
  await page.locator('#filmSearch').fill('Insomnia');
  await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
  await page.locator('#detailPlay').click();
  await playing(1);
  const s = host.player.active;
  const transport = s.direct ? 'direct' : s.native ? 'native' : 'bridge';
  const start = summary(await watch(4000));
  await page.locator('#playerSeek').evaluate((el) => {
    el.value = 13;
    el.dispatchEvent(new Event('change'));
  });
  await playing(13.5);
  const seeked = summary(await watch(4000));
  console.log(JSON.stringify({ rebuilt: Boolean(s.rebuildPts), transport, start, seeked }));
  if (process.env.GM_EXPECT_DEFECT === '1') {
    assert.ok(start.reversed + start.dropped > 0, 'the fixture did not reproduce the defect in this browser');
  } else {
    assert.equal(s.rebuildPts, true);
    assert.equal(transport, 'bridge');
    for (const part of [start, seeked]) {
      assert.ok(part.presented >= 60, 'too few pictures were presented');
      assert.equal(part.reversed, 0);
      assert.ok(part.longestStepMs <= 130, 'a run of pictures was skipped');
      assert.ok(part.dropped <= part.decoded * 0.05, 'the decoder dropped pictures');
    }
    console.log('Decode-order MP4 presented in order from the start and after a seek.');
  }
  await page.keyboard.press('Escape');
  for (let i = 0; i < 80 && host.player.active; i++) await delay(100);
  assert.equal(host.player.active, null);
} finally {
  await browser?.close();
  await host.close();
  srv.closeAllConnections();
  srv.close();
  await delay(300);
  rmSync(temp, { recursive: true, force: true });
}
