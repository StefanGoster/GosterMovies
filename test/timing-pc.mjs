// Disposable long-GOP HEVC fixture. No live providers, real library or patched player.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { library } from '../server/library.mjs';
import { withoutPads } from './no-pad.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-timing-'));
const movie = {
  id: 'imdb-tt9999999999',
  imdbId: 'tt9999999999',
  title: 'Timing Fixture',
  type: 'movie',
  year: 2020,
};
const source = createServer();
let browser, host;

function encode(gpu) {
  const size = gpu ? '3840x2160' : '1920x1080';
  const file = join(directory, size + '.mkv');
  const result = spawnSync(
    'ffmpeg',
    [
      '-nostdin',
      '-v',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=s=' + size + ':r=24000/1001',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=500:sample_rate=48000',
      '-t',
      '75',
      ...(gpu
        ? ['-c:v', 'hevc_nvenc', '-preset', 'p1', '-pix_fmt', 'p010le', '-forced-idr', '1']
        : [
            '-c:v',
            'libx265',
            '-preset',
            'ultrafast',
            '-pix_fmt',
            'yuv420p10le',
            '-x265-params',
            'pools=4:frame-threads=2:log-level=error:open-gop=0:scenecut=0',
          ]),
      '-profile:v',
      'main10',
      '-b:v',
      '5100k',
      '-maxrate',
      '5600k',
      '-bufsize',
      '10M',
      '-g',
      '240',
      '-force_key_frames',
      '0,9.6,17.3,21.7,31.4,40.3,49.8,56.5,64.9,73.5',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-ac',
      '6',
      '-c:a',
      'eac3',
      '-b:a',
      '768k',
      '-metadata:s:a:0',
      'language=eng',
      file,
    ],
    { windowsHide: true, timeout: 150000 },
  );
  if (gpu && result.status !== 0) return encode(false);
  assert.equal(result.status, 0, result.stderr?.toString());
  return { bytes: readFileSync(file), height: gpu ? 2160 : 1080 };
}

try {
  const { bytes, height } = encode(!process.argv.includes('--software'));
  // Emulate a sequential 30 Mbps mirror. The host still performs its real
  // cache validation, FFprobe analysis, FFmpeg conversion and HLS delivery.
  source.on('request', (req, res) => {
    if (req.url !== '/fixture') return res.writeHead(404).end();
    const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const lo = Number(a),
      hi = b ? Math.min(+b, bytes.length - 1) : bytes.length - 1;
    if (lo > hi) return res.writeHead(416).end();
    const part = bytes.subarray(lo, hi + 1);
    res.writeHead(206, {
      'Content-Length': part.length,
      'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
      'Accept-Ranges': 'bytes',
      ETag: '"timing-fixture"',
    });
    const timer = setTimeout(() => res.end(part), part.length / 3750);
    res.on('close', () => clearTimeout(timer));
  });
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const local = 'http://127.0.0.1:' + source.address().port;
  library(directory).registerCatalog([movie]);
  host = await startHost({
    directory,
    port: 0,
    config: {
      localOrigins: [local],
      sources: [{ id: movie.id, label: height + 'p', url: local + '/fixture' }],
    },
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
    if (
      url.origin !== host.origin ||
      /^\/(?:artwork\/|api\/(?:search|discover|free-options))/.test(url.pathname)
    )
      return route.abort();
    return route.continue();
  });
  await page.goto(host.origin);
  const playing = (at) =>
    page.waitForFunction(
      (position) => {
        const v = document.getElementById('playerVideo');
        return !v.paused && !v.seeking && v.readyState >= 2 && v.currentTime >= position;
      },
      at,
      { timeout: 35000 },
    );
  await page.evaluate((item) => window.GosterPlayback.play(item), movie);
  await playing(1);
  const session = host.player.active;
  assert.ok(session.segments && !session.native && !session.direct);
  assert.equal(session.videoCodec, 'hevc');
  assert.equal(session.probe.streams.find((t) => t.index === session.selectedAudio).codec_name, 'eac3');
  assert.equal(session.height, height);

  // Ignore the initial sub-frame alignment. Between seconds 1 and 20 the
  // old six-second manifest alignment jumped from 16.06 to 18.04 seconds.
  await page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    window.timing = { seeks: [], wakes: 0, playing: 0 };
    let prev = v.currentTime;
    const sample = () => {
      if (!v.seeking) prev = v.currentTime;
      requestAnimationFrame(sample);
    };
    sample();
    v.addEventListener('seeking', () => window.timing.seeks.push({ from: prev, to: v.currentTime }));
    v.addEventListener('playing', () => window.timing.playing++);
  });
  await playing(20);
  await page.waitForSelector('#playerDialog.idle');
  const before = Date.now();
  await page.evaluate(() => {
    const dialog = document.getElementById('playerDialog');
    new MutationObserver(() => {
      if (!dialog.classList.contains('idle')) window.timing.wakes++;
    }).observe(dialog, { attributes: true, attributeFilter: ['class'] });
    const slider = document.getElementById('playerSeek');
    slider.value = 42;
    slider.dispatchEvent(new Event('change'));
  });
  await playing(42.2);
  const seekMs = Date.now() - before;
  await playing(54);
  const result = await page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    const q = v.getVideoPlaybackQuality();
    return { ...window.timing, at: v.currentTime, frames: q.totalVideoFrames, dropped: q.droppedVideoFrames };
  });
  console.log('Long-GOP bridge', { height, seekMs, ...result });
  assert.equal(result.seeks.length, 1);
  assert.ok(Math.abs(result.seeks[0].from - 20) < 0.5 && Math.abs(result.seeks[0].to - 42) < 0.25);
  // Expect roughly 767 displayed frames over 32 seconds of real playback.
  assert.ok(result.playing >= 1 && result.frames - result.dropped > 700);
  assert.equal(result.wakes, 0);
  assert.ok(host.player.active === session);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 50 && host.player.busy; i++) await wait(100);
  assert.equal(host.player.busy, false);
  assert.equal(session.workers.size, 0);
  assert.equal(session.gateway.listening, false);
  const progress = await page.evaluate(() => window.gmApi('progress'));
  assert.ok(progress.items[0]?.position >= 53 && progress.items[0].position < 56);
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
}
