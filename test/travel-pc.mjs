// Real Chrome and FFmpeg. Only the touch screen and the radio link are
// simulated. All media is a generated test pattern served from loopback.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { sample } from './seed.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-travel-'));
const item = { id: 'insomnia-2002', type: 'movie', title: 'Travel pattern', year: 2002 };
const source = createServer();
let host, browser, page, kbps = 350, blocked = false, nextPacket = 0;
let interrupted = 0, dropAfter = Infinity;
const plays = [], errors = [], segments = [], events = [];
async function until(check, attempts = 200) {
  for (let i = 0; i < attempts; i++) {
    if (await check()) return;
    await wait(100);
  }
  assert.fail('Timed out waiting for ' + check);
}
const video = () => page.evaluate(() => {
  const v = document.getElementById('playerVideo');
  let ahead = 0;
  for (let i = 0; i < v.buffered.length; i++)
    if (v.buffered.start(i) <= v.currentTime && v.buffered.end(i) >= v.currentTime)
      ahead = v.buffered.end(i) - v.currentTime;
  return {
    width: v.videoWidth, time: v.currentTime, paused: v.paused, ahead,
    frames: v.getVideoPlaybackQuality().totalVideoFrames,
    status: document.getElementById('playerStatus').textContent,
    mode: document.getElementById('playerData').value,
  };
});
const started = (width, position) => page.waitForFunction(([width, position]) => {
  const v = document.getElementById('playerVideo');
  return !v.paused && !v.seeking && v.currentTime > position && (!width || width === v.videoWidth) &&
    v.getVideoPlaybackQuality().totalVideoFrames >= 8;
}, [width, position]);
const play = () => page.evaluate(i => GosterPlayback.play(i), item);
const select = mode => page.locator('#playerData').selectOption(mode);
const stop = async () => {
  await page.evaluate(() => document.getElementById('playerStop').click());
  await until(() => !host.player.busy);
};

try {
  const duration = 96;
  const movie = await sample({ duration, reordered: 'h264' });
  source.on('request', (req, res) => {
    const [from, to] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const start = +from, end = to ? Math.min(+to, movie.length - 1) : movie.length - 1;
    if (start > end) return res.writeHead(416).end();
    const bytes = movie.subarray(start, end + 1);
    res.writeHead(206, {
      'Content-Length': bytes.length,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + movie.length,
      'Accept-Ranges': 'bytes', ETag: '"travel-test"',
    });
    res.end(bytes);
  });
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({
    port: 0, directory, testing: {},
    config: { localOrigins: [origin], sources: [{ id: item.id, label: '1080p', url: origin + '/pattern' }] },
  });
  browser = await chromium.launch({
    channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });
  page = await browser.newPage({ viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true });
  await noPad(page);
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() === 'error' && !/Failed to load resource/.test(msg.text())) console.log('Browser:', msg.text().slice(0, 165));
  });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
    if (url.pathname === '/api/play') plays.push(request.postDataJSON());
    if (url.pathname === '/api/event') events.push(request.postDataJSON());
    if (blocked && url.pathname === '/api/heartbeat') return route.abort();
    if (!url.pathname.endsWith('.ts')) return route.continue();
    if (blocked) {
      interrupted++;
      return route.abort('internetdisconnected');
    }
    const file = url.pathname.split('/').pop();
    if (!/^(weak|saver|balanced)-/.test(file)) return route.continue();
    try {
      const response = await route.fetch({ maxRetries: 0 });
      const length = (await response.body()).length;
      // Adaptation includes encode and seek time. A busy PC may first
      // settle on 360p instead of 540p. Drop the link from either high level.
      if (/^(saver|balanced)-/.test(file) && segments.length >= dropAfter) kbps = 345;
      if (kbps) {
        // Serialize bytes across all requests. Avoid a separate full-speed
        // lane for every simultaneous request. Include radio latency.
        nextPacket = Math.max(nextPacket, performance.now() + 180) + 8 * length / kbps;
        await wait(Math.max(0, nextPacket - performance.now()));
      }
      segments.push({ file, length, status: response.status() });
      await route.fulfill({ response });
    } catch { await route.abort().catch(() => {}); }
  });
  await page.goto(host.origin);
  assert.equal(await page.locator('#playData').inputValue(), 'original');
  await page.locator('#playData').evaluate(field => {
    field.value = 'weak';
    field.dispatchEvent(new Event('change'));
  });
  await page.reload();
  assert.equal(await page.locator('#playData').inputValue(), 'weak');
  const begin = performance.now();
  await play();
  await started(426, 0.35);
  const elapsed = performance.now() - begin;
  const original = host.player.active, key = original.key;
  assert.ok(original.travel && original.quality === '1080p' && original.language === 'eng');
  assert.equal(plays[0].streamMode, 'weak');
  const start = await video();
  await wait(11000);
  const run = await video();
  assert.ok(run.time - start.time > 9.5 && run.frames - start.frames > 200, 'sustained playback');
  assert.ok(segments.length >= 3 && segments.every(s => s.file.startsWith('weak-') && s.status === 200));
  const rate = segments.reduce((sum, s) => sum + s.length, 0) * 8 / (segments.length * 4000);
  assert.ok(rate < 280);
  console.log('350 kbps + 180 ms simulated. Startup', Math.round(elapsed), 'ms, source',
    Math.round(movie.length * 8 / duration / 1000), 'kbps, delivered', Math.round(rate),
    'kbps. Played', (run.time - start.time).toFixed(1), 's in 11 s. Buffer', run.ahead.toFixed(1), 's.');
  kbps = 0;
  await until(async () => (await video()).ahead > 20);
  blocked = true;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await wait(350);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  const atLoss = await video();
  await wait(7500);
  assert.ok(interrupted >= 5, 'exercise the exhausted segment retry budget');
  assert.ok((await video()).time - atLoss.time > 6.5, 'continue from buffered video during the outage');
  assert.equal(plays.length, 1, 'missed heartbeats must not discard buffered video');
  blocked = false;
  const received = segments.length;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await until(() => segments.length > received + 1);
  assert.equal(plays.length, 1, 'recover the same stream after the outage');
  console.log('Kept playing through blocked segments and heartbeats, resumed fetching without a second Play.');
  await page.locator('#playerSeek').evaluate(el => { el.value = 43; el.dispatchEvent(new Event('change')); });
  await started(426, 43.5);
  await page.locator('#playerAudio').selectOption('1');
  await until(() => host.player.active?.language === 'fra');
  await started(426, 44);
  assert.equal(plays.at(-1).key, key);
  await page.locator('#playerVideo').evaluate(v => v.pause());
  const pause = (await video()).time;
  await select('saver');
  await until(async () => (await video()).width === 640);
  await until(() => host.player.active?.paused);
  assert.ok((await video()).paused);
  assert.ok(Math.abs(plays.at(-1).position - pause) < 0.4);
  await page.evaluate(() => document.getElementById('playerToggle').click());
  await started(640, pause + 0.3);
  assert.equal(host.player.active.key, key);
  assert.equal(host.player.active.language, 'fra');
  const adaptiveFrom = segments.length;
  kbps = 4800;
  dropAfter = adaptiveFrom + 8;
  await select('travel');
  await until(() => host.player.active?.travel?.mode === 'travel');
  await started(0, pause + 1.0);
  assert.ok([426, 640, 960].includes((await video()).width));
  const auto = () => segments.slice(adaptiveFrom).filter(s => s.status === 200);
  await until(() => auto().some(s => /^(saver|balanced)-/.test(s.file)));
  assert.match(auto()[0].file, /^weak-/, 'start with the weakest link in mind');
  await until(async () => (await video()).width > 426);
  await until(() => kbps === 345);
  await until(() => segments.slice(dropAfter).some(s => s.file.startsWith('weak-') && s.status === 200), 350);
  await started(426, pause + 6);
  assert.equal(plays.filter(p => p.streamMode === 'travel').length, 1);
  console.log('Automatic quality at 4800 then 345 kbps:', auto().map(s => s.file).join(' '));
  kbps = 0;
  await select('original');
  await started(1920, pause + 1.5);
  assert.equal(host.player.active.key, key);
  assert.equal(host.player.active.language, 'fra');
  assert.equal(host.player.active.travel, undefined);
  assert.ok(!events.some(e => e.event === 'failure' || e.event === 'interruption'));
  const before = await video();
  await stop();
  assert.equal(original.workers.size, 0);
  const [saved] = (await host.player.api('progress')).items;
  assert.ok(Math.abs(saved.position - before.time) < 1);
  assert.deepEqual(errors, []);
  console.log('Missed heartbeats, seek, track change, paused switch, adaptive playback, full-size return, progress and cleanup passed.');
} catch (error) {
  if (page) console.log(await video().catch(() => null), 'requests', plays.length,
    'recent pieces', segments.slice(-4), 'events', events.slice(-4).map(e => [e.event, e.code, e.playerError]), errors);
  throw error;
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
