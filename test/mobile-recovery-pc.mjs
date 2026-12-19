// Real decoder, FFmpeg and broker on a disposable PC host. The viewport,
// touch support, interruptions and missing presentation callbacks are simulated.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-recovery-'));
const item = { id: 'insomnia-2002', type: 'movie', title: 'Test pattern', year: 2002 };
const source = createServer();
let browser, host, page;
const plays = [], errors = [], reports = [];
async function until(check) {
  for (let i = 0; i < 180; i++) {
    if (check()) return;
    await wait(100);
  }
  assert.fail('Timed out waiting for ' + check);
}
const playing = (at) => page.waitForFunction((at) => {
  const v = document.querySelector('#playerVideo');
  return !v.paused && !v.seeking && v.readyState >= 2 && v.currentTime > at &&
    v.videoWidth === 1920 && v.getVideoPlaybackQuality().totalVideoFrames >= 10;
}, at);
const videoTime = () => page.locator('#playerVideo').evaluate((v) => v.currentTime);

try {
  const path = join(directory, 'fixture.mkv');
  const encoded = spawnSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=24',
    '-f', 'lavfi', '-i', 'sine=frequency=880:sample_rate=48000',
    '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000',
    '-t', '68', '-map', '0:v', '-map', '1:a', '-map', '2:a',
    '-c:v', 'libx265', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
    '-x265-params', 'pools=6:frame-threads=3:open-gop=1:scenecut=0:log-level=error',
    '-g', '240', '-bf', '3', '-b:v', '3500k', '-force_key_frames', '0,8.5,15.2,21.5,29.5,37.5,45,54,59',
    '-c:a:0', 'ac3', '-metadata:s:a:0', 'language=eng',
    '-c:a:1', 'aac', '-metadata:s:a:1', 'language=fra', path,
  ], { windowsHide: true, timeout: 120000 });
  assert.equal(encoded.status, 0, encoded.stderr?.toString());
  const bytes = readFileSync(path);
  source.on('request', (req, res) => {
    const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const lo = Number(a), hi = b ? Math.min(+b, bytes.length - 1) : bytes.length - 1;
    if (lo > hi) return res.writeHead(416).end();
    const part = bytes.subarray(lo, hi + 1);
    res.writeHead(206, {
      'Content-Length': part.length,
      'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
      'Accept-Ranges': 'bytes',
      ETag: '"recovery-fixture"',
    });
    res.end(part);
  });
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
    channel: 'chrome', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--enable-gpu', '--use-angle=d3d11'],
  });
  page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await noPad(page);
  page.setDefaultTimeout(23000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
    if (url.pathname === '/api/play') plays.push(req.postDataJSON());
    if (url.pathname === '/api/event') reports.push(req.postDataJSON());
    return route.continue();
  });
  await page.goto(host.origin);
  await page.evaluate((item) => GosterPlayback.play(item), item);
  await playing(2.5);
  const original = host.player.active;
  assert.ok(original.segments && original.videoCodec === 'hevc' && !original.repair);
  const previous = original.session, key = original.key;
  const lostAt = await videoTime(), before = performance.now();
  // A suspended video surface must not restart or switch providers while hidden.
  await page.evaluate(() => {
    const v = document.querySelector('#playerVideo');
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    v.dispatchEvent(new Event('error'));
    v.dispatchEvent(new Event('error'));
  });
  await wait(350);
  assert.equal(plays.length, 1);
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await until(() => host.player.active?.repair && host.player.active.session !== previous);
  await page.waitForFunction(() => document.querySelector('#playerInfo').textContent.includes('compatibility'));
  await playing(lostAt + 0.4);
  assert.equal(plays.length, 2);
  assert.equal(plays[1].key, key);
  assert.equal(plays[1].previous, previous);
  assert.equal(plays[1].repair, true);
  assert.ok(Math.abs(plays[1].position - lostAt) < 1);
  assert.equal(host.player.active.videoCodec, 'h264');
  assert.equal(host.player.active.language, 'eng');
  assert.ok(await videoTime() < lostAt + 2);
  console.log('HEVC to AVC recovery in', Math.round(performance.now() - before), 'ms, same release and position.');
  await page.locator('#playerSeek').evaluate((el) => {
    el.value = 42;
    el.dispatchEvent(new Event('change'));
  });
  await playing(42.5);
  await page.locator('#playerAudio').selectOption('2');
  await until(() => host.player.active?.language === 'fra');
  await playing(43);
  assert.equal(host.player.active.repair, true);
  assert.equal(plays.length, 3);
  const paused = await videoTime();
  await page.evaluate(() => document.querySelector('#playerVideo').pause());
  await until(() => host.player.active.paused);
  await page.evaluate(() => document.querySelector('#playerVideo').dispatchEvent(new Event('error')));
  await wait(400);
  assert.equal(plays.length, 3);
  assert.ok(Math.abs(await videoTime() - paused) < 0.5);
  await page.click('#playerToggle');
  await until(() => plays.length === 4);
  await playing(paused + 0.5);
  assert.equal(host.player.active.language, 'fra');
  assert.equal(host.player.active.repair, true);
  assert.ok(reports.some((e) => e.event === 'interruption' && e.reason === 'error'));
  console.log('Seek, audio, deliberate pause and explicit recovery preserved in AVC.');
  await page.evaluate(() => document.querySelector('#playerStop').click());
  await until(() => !host.player.busy);
  assert.equal(original.workers.size, 0);
  const saved = (await host.player.api('progress')).items;
  assert.ok(saved[0].position >= paused && saved[0].position < 52);
  assert.deepEqual(errors, []);
  console.log('Resume position confirmed, no orphan workers or browser errors.');

  // Repeat from a fully prepared cache without further upstream access.
  await host.player.api('prepare', {
    ...item, quality: 'auto', background: true, capabilities: { hevc: true, h264: true },
  });
  await until(() => !host.player.busy);
  assert.equal((await host.player.api('cache')).job.status, 'ready');
  source.closeAllConnections();
  source.close();
  await page.evaluate((item) => GosterPlayback.play(item), item);
  await playing(saved[0].position + 2.5);
  assert.equal(host.player.active.cache.status().complete, true);
  assert.equal(plays.length, 5);
  // Let audio and the playhead advance but suppress video presentation
  // callbacks. A missing callback must not overwrite the missed scene.
  const frozenAt = await videoTime();
  await page.evaluate(() => {
    const v = document.querySelector('#playerVideo');
    v.requestVideoFrameCallback = () => Number.MAX_SAFE_INTEGER;
  });
  await until(() => reports.some((e) => e.event === 'interruption' && e.reason === 'video'));
  await page.evaluate(() => delete document.querySelector('#playerVideo').requestVideoFrameCallback);
  await until(() => host.player.active?.repair);
  await playing(frozenAt + 2.8);
  assert.equal(plays.length, 6);
  assert.ok(plays[5].position >= frozenAt - 0.5 && plays[5].position < frozenAt + 2.5);
  assert.equal(host.player.active.cache.status().complete, true);
  assert.equal(host.player.active.language, 'fra');
  assert.ok(await videoTime() < frozenAt + 4.5);
  console.log('Fully cached callback loss recovered at', Math.round(plays[5].position - frozenAt),
    's from last visible playback, with source offline.');
  await page.evaluate(() => document.querySelector('#playerStop').click());
  await until(() => !host.player.busy);
  assert.deepEqual(errors, []);
} catch (error) {
  if (page) {
    console.log('Browser errors', errors, 'requests', plays.length, 'events', reports.map((r) => r.event));
    console.log(await page.evaluate(() => {
      const v = document.querySelector('#playerVideo');
      return {
        at: v.currentTime, readiness: v.readyState, video: v.videoWidth,
        status: document.querySelector('#playerStatus').textContent,
        info: document.querySelector('#playerInfo').textContent,
      };
    }));
  }
  throw error;
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
