// Exercise the real hash-only TorrServer route, including its first, uncached play.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { library } from '../server/library.mjs';
import { startHost } from '../server/main.mjs';
import { seed } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const film = {
  id: 'imdb-tt9999999997',
  imdbId: 'tt9999999997',
  title: 'Timing Fixture',
  type: 'movie',
  year: 2020,
};

function encode(directory, codec) {
  const file = join(directory, 'sample.mkv');
  // Open GOPs put leading B pictures after the next keyframe in decode order.
  // Closed GOPs did not reproduce the native half-second jumps at those edges.
  const result = spawnSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=1920x1080:rate=24',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=880:sample_rate=48000',
      '-t',
      '85',
      '-c:v',
      codec === 'hevc' ? 'libx265' : 'libx264',
      '-preset',
      'ultrafast',
      '-threads',
      '4',
      ...(codec === 'hevc'
        ? ['-x265-params', 'pools=6:frame-threads=3:open-gop=1:b-adapt=0:scenecut=0']
        : ['-x264-params', 'open-gop=1:b-adapt=0:b-pyramid=normal:scenecut=0']),
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      '4500k',
      '-g',
      '240',
      '-bf',
      '3',
      '-force_key_frames',
      '0,9.6,17.3,21.7,31.4,40.3,49.8,56.5,64.9,73.5,80.2',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-ac',
      '6',
      '-c:a',
      'ac3',
      '-b:a',
      '448k',
      '-metadata:s:a:0',
      'language=eng',
      file,
    ],
    { windowsHide: true, timeout: 150000 },
  );
  assert.equal(result.status, 0, result.stderr?.toString());
  return readFileSync(file);
}

async function check(codec, t) {
  const directory = mkdtempSync('.runtime/qa-torrent-clock-');
  let torrent, host, browser;
  t.after(async () => {
    await browser?.close();
    await host?.close();
    torrent?.close();
    rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
  });
  torrent = await seed({ 'Timing.Fixture.2020.1080p.mkv': encode(directory, codec) }, { metadata: true });
  library(directory).registerCatalog([film]);
  host = await startHost({
    port: 0,
    directory,
    config: { sources: [{ id: film.id, label: '1080p English', infoHash: torrent.hash }] },
    testing: { fixtures: new Map(), engineOptions: { trackers: [torrent.announce] } },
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
  async function playing(at) {
    try {
      await page.waitForFunction(
        (at) => {
          const v = document.getElementById('playerVideo');
          return !v.paused && !v.seeking && v.readyState >= 2 && v.currentTime >= at;
        },
        at,
        { timeout: 48000 },
      );
    } catch (error) {
      console.log(
        'Playback failed',
        await page.evaluate(() => {
          const v = document.getElementById('playerVideo');
          return {
            ...window.clock,
            at: v.currentTime,
            ready: v.readyState,
            status: document.getElementById('playerStatus').textContent,
            buffer: Array.from({ length: v.buffered.length }, (_, i) => [
              v.buffered.start(i),
              v.buffered.end(i),
            ]),
          };
        }),
      );
      throw error;
    }
  }
  await page.goto(host.origin);
  const opened = Date.now();
  await page.evaluate((movie) => window.GosterPlayback.play(movie), film);
  await playing(0.5);
  const s = host.player.active;
  const route = s.native ? 'native' : s.direct ? 'direct' : 'bridge';
  console.log('Torrent clock', { codec, route, halfSecondMs: Date.now() - opened });
  assert.ok(s.engine && torrent.stats().metadataBlocks > 0);
  assert.equal(s.videoCodec, codec);
  assert.equal(s.height, 1080);
  assert.equal(s.range, 'SDR');
  assert.ok(s.probe.streams.find((t) => t.index === s.videoIndex).has_b_frames > 0);
  assert.equal(s.probe.streams.find((t) => t.index === s.selectedAudio).codec_name, 'ac3');

  await page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    window.clock = { seeks: [], waits: 0 };
    let prev = v.currentTime;
    const sample = () => {
      if (!v.seeking) prev = v.currentTime;
      requestAnimationFrame(sample);
    };
    sample();
    v.addEventListener('seeking', () => window.clock.seeks.push({ from: prev, to: v.currentTime }));
    v.addEventListener('waiting', () => window.clock.waits++);
  });
  await playing(31);
  await page.locator('#playerSeek').evaluate((slider) => {
    slider.value = 55;
    slider.dispatchEvent(new Event('change'));
  });
  await playing(66);
  const result = await page.evaluate(() => {
    const v = document.getElementById('playerVideo');
    const q = v.getVideoPlaybackQuality();
    return { ...window.clock, at: v.currentTime, frames: q.totalVideoFrames, dropped: q.droppedVideoFrames };
  });
  console.log('Torrent playback', result);
  assert.ok(host.player.active === s);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 80 && (host.player.busy || torrent.stats().connections); i++) await delay(100);
  assert.equal(host.player.busy, false);
  assert.equal(torrent.stats().connections, 0);
  assert.equal(s.workers.size, 0);
  assert.equal(s.gateway.listening, false);
  assert.deepEqual(
    readdirSync('.runtime/engine-sessions').filter((f) => f.startsWith(process.pid + '-')),
    [],
  );
  assert.equal(result.seeks.length, 1);
  assert.ok(Math.abs(result.seeks[0].from - 31) < 0.5 && Math.abs(result.seeks[0].to - 55) < 0.25);
  assert.ok(result.frames - result.dropped > 920);
  assert.equal(route, 'bridge');
}

for (const codec of ['hevc', 'h264']) {
  test('TorrServer open GOP ' + codec + ' with AC-3 only seeks when requested', (t) => check(codec, t));
}
