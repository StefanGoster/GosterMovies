// A generated 4K film with busy scenes far above its average bitrate. Chrome
// keeps at most about 150 MB of video and drops unplayed pictures past that,
// which looks like skipped frames although the network and decoder are fine.
// GM_SHOW=1 prints the buffer once a second.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { library } from '../server/library.mjs';
import { withoutPads } from './no-pad.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-buffer-'));
const movie = { id: 'imdb-tt9999999999', imdbId: 'tt9999999999', title: 'Buffer Fixture', type: 'movie', year: 2020 };
const source = createServer();
let browser, host;

function encode(name, seconds, mbps, gpu) {
  const file = join(directory, name + '.ts');
  const { status, stderr } = spawnSync(
    'ffmpeg',
    [
      '-nostdin', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=24000/1001,noise=alls=60:allf=t,scale=3840:2160:flags=neighbor',
      '-f', 'lavfi', '-i', 'sine=frequency=500:sample_rate=48000',
      '-t', String(seconds),
      ...(gpu ? ['-c:v', 'h264_nvenc', '-preset', 'p1', '-rc', 'cbr'] : ['-c:v', 'libx264', '-preset', 'ultrafast']),
      '-pix_fmt', 'yuv420p', '-bf', '2', '-g', process.env.GM_GOP || '240',
      '-b:v', mbps + 'M', '-minrate', mbps + 'M', '-maxrate', mbps + 'M', '-bufsize', mbps + 'M',
      '-c:a', 'ac3', '-b:a', '384k', '-metadata:s:a:0', 'language=eng', file,
    ],
    { windowsHide: true, timeout: 240000 },
  );
  if (gpu && status !== 0) return encode(name, seconds, mbps, false);
  assert.equal(status, 0, stderr?.toString());
  return file;
}

try {
  const gpu = !process.argv.includes('--software');
  const parts = [encode('calm', 20, 15, gpu), encode('busy', +process.env.GM_SECONDS || 26, +process.env.GM_RATE || 70, gpu)];
  const file = join(directory, 'film.mkv');
  const joined = spawnSync(
    'ffmpeg',
    ['-nostdin', '-v', 'error', '-i', 'concat:' + parts.join('|'), '-map', '0', '-c', 'copy', file],
    { windowsHide: true },
  );
  assert.equal(joined.status, 0, joined.stderr?.toString());
  for (const part of parts) rmSync(part);
  const total = statSync(file).size;
  console.log('film', Math.round(total / 1e6), 'MB');
  source.on('request', (req, res) => {
    if (req.url !== '/fixture') return res.writeHead(404).end();
    const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const start = Number(a), end = b ? Math.min(+b, total - 1) : total - 1;
    if (start > end) return res.writeHead(416).end();
    res.writeHead(206, {
      'Content-Length': end - start + 1,
      'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
      'Accept-Ranges': 'bytes',
      ETag: '"buffer-fixture"',
    });
    createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
  });
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const local = 'http://127.0.0.1:' + source.address().port;
  library(directory).registerCatalog([movie]);
  host = await startHost({
    directory,
    port: 0,
    config: { localOrigins: [local], sources: [{ id: movie.id, label: '2160p', url: local + '/fixture' }] },
    testing: {},
  });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--enable-gpu', '--use-angle=d3d11'],
  }));
  const page = await browser.newPage();
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== host.origin || /^\/(?:artwork\/|api\/(?:search|discover|free-options))/.test(url.pathname))
      return route.abort();
    return route.continue();
  });
  // Every hole between two buffered pieces is film that can never be shown.
  await page.addInitScript(() => {
    window.holes = [];
    window.rows = [];
    let last = 0;
    setInterval(() => {
      const v = document.getElementById('playerVideo');
      if (!v?.buffered?.length) return;
      const b = v.buffered;
      for (let i = 1; i < b.length; i++)
        if (b.start(i) > v.currentTime && b.start(i) - b.end(i - 1) > 0.1 && !window.holes.includes(b.end(i - 1).toFixed(1)))
          window.holes.push(b.end(i - 1).toFixed(1));
      if (Date.now() - last < 1000) return;
      last = Date.now();
      window.rows.push(v.currentTime.toFixed(1) + ': ' + Array.from(b, (_, i) => b.start(i).toFixed(1) + '-' + b.end(i).toFixed(1)).join(' '));
    }, 100);
  });
  await page.goto(host.origin);
  const at = (position) =>
    page.waitForFunction(
      (t) => document.getElementById('playerVideo').currentTime >= t,
      position,
      { timeout: 90000 },
    );
  await page.evaluate((item) => window.GosterPlayback.play(item), movie);
  await at(1);
  const session = host.player.active;
  assert.ok(session.segments && session.videoCodec === 'h264' && session.height === 2160);
  const sizes = [];
  const read = session.segments.read;
  session.segments.read = async function (...args) {
    await read.apply(this, args);
    if (this.last) sizes.push(Math.round(this.last.size / 1e6));
  };
  await page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    window.jumps = [];
    window.missed = [];
    let shown, count;
    v.addEventListener('seeking', () => (shown = null));
    const seen = (_, { mediaTime, presentedFrames }) => {
      // presentedFrames counts pictures whose callback was skipped. Film time
      // that moved on further than that was never shown.
      const lost = shown == null ? 0 : Math.round((mediaTime - shown) / (1001 / 24000)) - (presentedFrames - count);
      if (lost > 0) window.missed.push(shown.toFixed(2) + '+' + lost);
      // A picture from before a jump can still arrive while the jump is under way.
      shown = v.seeking ? null : mediaTime;
      count = presentedFrames;
      v.requestVideoFrameCallback(seen);
    };
    v.requestVideoFrameCallback(seen);
    v.addEventListener('seeking', () => window.jumps.push(+v.currentTime.toFixed(1)));
  });
  await at(+process.env.GM_SECONDS ? +process.env.GM_SECONDS + 12 : 38);
  const steady = await page.evaluate(() => window.jumps.length + window.holes.length);
  // Jump past the buffer, to the very next piece that is not there yet, and
  // back to film that was freed. Then close the player and resume.
  const look = () => page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    return { at: v.currentTime, frames: v.getVideoPlaybackQuality().totalVideoFrames, end: v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0 };
  });
  const jumps = [];
  const length = +process.env.GM_SECONDS ? +process.env.GM_SECONDS + 20 : 46;
  for (const to of [() => 8, ({ end }) => end + 1, ({ end }) => end + 2.9, () => length - 9, () => 5]) {
    const target = to(await look());
    const began = Date.now();
    await page.evaluate((t) => {
      const slider = document.getElementById('playerSeek');
      slider.value = t;
      slider.dispatchEvent(new Event('change'));
    }, target);
    await page.waitForFunction((t) => {
      const v = document.getElementById('playerVideo');
      return !v.seeking && v.currentTime > t + 0.2 && v.currentTime < t + 3;
    }, target, { timeout: 20000 });
    const ms = Date.now() - began, a = await look();
    await page.waitForTimeout(2500);
    const b = await look();
    jumps.push({ to: +target.toFixed(1), ms, fps: +((b.frames - a.frames) / (b.at - a.at)).toFixed(1) });
  }
  console.log('Jumps', JSON.stringify(jumps));
  const result = await page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    const q = v.getVideoPlaybackQuality();
    return {
      missed: window.missed, holes: window.holes, jumps: window.jumps, rows: window.rows,
      frames: q.totalVideoFrames, dropped: q.droppedVideoFrames,
    };
  });
  const { rows, ...summary } = result;
  if (process.env.GM_SHOW) console.log(rows.join('\n'));
  console.log('Busy 4K bridge', { ...summary, segmentMB: sizes.join(' ') });
  assert.deepEqual(result.holes, [], 'the browser dropped film that was not played yet');
  assert.equal(steady, 0, 'the player jumped');
  assert.deepEqual(result.missed, [], 'pictures were never shown');
  for (const jump of jumps) assert.ok(jump.fps > 22, 'the picture stood still after a jump to ' + jump.to);
  assert.equal(result.jumps.length, jumps.length, 'the player corrected a jump');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('playerDialog').open);
  await page.evaluate((item) => window.GosterPlayback.play(item), movie);
  for (let n = 0; n < 300 && !(host.player.active !== session && host.player.active?.reported?.has('first')); n++)
    await page.waitForTimeout(100);
  assert.ok(host.player.active?.split, 'the film did not reopen');
  const a = await look();
  await page.waitForTimeout(5000);
  const b = await look();
  const fps = (b.frames - a.frames) / (b.at - a.at);
  console.log('Resumed', { at: +a.at.toFixed(1), moved: +(b.at - a.at).toFixed(1), fps: +fps.toFixed(1) });
  assert.ok(b.at - a.at > 4.5 && fps > 22, 'the picture stood still after resuming');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
}
