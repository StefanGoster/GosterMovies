// Optional PC acceptance on an HDR-enabled Windows desktop. Temporary profiles only.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { withoutPads } from './no-pad.mjs';

function pattern(transfer, codec) {
  const meta =
    transfer === 'smpte2084'
      ? ':hdr10=1:master-display=G(13250,34500)B(7500,3000)R(34000,16000)WP(15635,16450)L(10000000,1):max-cll=1000,400'
      : '';
  return execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-nostdin',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=1920x1080:rate=24',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000',
      '-t',
      '12',
      '-c:v',
      'libx265',
      '-preset',
      'ultrafast',
      '-g',
      '24',
      '-pix_fmt',
      'yuv420p10le',
      '-x265-params',
      'pools=6:log-level=error:repeat-headers=1:colorprim=9:colormatrix=9:transfer=' +
        (transfer === 'smpte2084' ? '16' : '18') +
        meta,
      '-color_primaries',
      'bt2020',
      '-color_trc',
      transfer,
      '-colorspace',
      'bt2020nc',
      '-c:a',
      codec,
      '-ac',
      '6',
      '-b:a',
      '384k',
      '-metadata:s:a:0',
      'language=eng',
      '-metadata',
      'DURATION=00:00:12.000000000',
      '-f',
      'matroska',
      'pipe:1',
    ],
    { windowsHide: true, maxBuffer: 64 * 1024 ** 2 },
  );
}
const fixtures = [
  ['insomnia-2002', 'Insomnia', 'HDR10', 'smpte2084', 'eac3'],
  ['the-pledge-2001', 'The Pledge', 'HLG', 'arib-std-b67', 'ac3'],
];
const data = fixtures.map(([, , , transfer, audio]) => pattern(transfer, audio));
const srv = createServer((req, res) => {
  const file = data[Number(req.url.slice(1))];
  if (!file) return res.writeHead(404).end();
  const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-');
  const lo = Number(a),
    hi = Math.min(file.length - 1, b ? Number(b) : Infinity);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1,
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + file.length,
  });
  res.end(file.subarray(lo, hi + 1));
});
srv.listen(0, '127.0.0.1');
await once(srv, 'listening');
const origin = 'http://127.0.0.1:' + srv.address().port;
const directory = mkdtempSync(join(tmpdir(), 'gm-hdr-'));
const config = {
  localOrigins: [origin],
  sources: fixtures.map(([id, , , transfer], i) => ({
    id,
    url: origin + '/' + i,
    label: '1080p ' + transfer,
  })),
};
let browser, host;
try {
  host = await startHost({ port: 0, directory, config, testing: {} });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: false,
    ignoreDefaultArgs: ['--force-color-profile=srgb'],
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--window-size=800,550'],
  }));
  const page = await browser.newPage({ viewport: null });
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
  assert.equal(
    await page.evaluate(() => matchMedia('(dynamic-range: high)').matches),
    true,
    'This optional test requires HDR enabled on the display',
  );
  for (const [id, title, range, transfer, audio] of fixtures) {
    const segment = page.waitForResponse((r) => r.url().endsWith('/0.ts'), { timeout: 20000 });
    await page.evaluate(
      ({ id, title, range, audio }) => {
        GosterPlayback.details({ id, title });
        document.querySelector('#playPicture').value = range.toLowerCase();
        document.querySelector('#playSound').value = audio;
        document.querySelector('#playEnglish').checked = true;
        GosterPlayback.play({ id, title }, true);
      },
      { id, title, range, audio },
    );
    const packet = await (await segment).body();
    await page.waitForFunction(
      () => {
        const v = document.querySelector('#playerVideo');
        return v.currentTime >= 3 && v.getVideoPlaybackQuality().totalVideoFrames > 12 && !v.paused;
      },
      null,
      { timeout: 18000 },
    );
    const stats = await page.evaluate(async () => {
      const v = document.querySelector('#playerVideo');
      const ctx = new AudioContext();
      await ctx.resume();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 8192;
      ctx.createMediaElementSource(v).connect(analyser);
      analyser.connect(ctx.destination);
      await new Promise((resolve) => setTimeout(resolve, 600));
      const bins = new Float32Array(analyser.frequencyBinCount);
      analyser.getFloatFrequencyData(bins);
      const frequency = (bins.indexOf(Math.max(...bins)) * ctx.sampleRate) / analyser.fftSize;
      await ctx.close();
      const q = v.getVideoPlaybackQuality();
      const f = new VideoFrame(v);
      const transfer = f.colorSpace.transfer;
      f.close();
      return {
        frequency,
        frames: q.totalVideoFrames,
        drops: q.droppedVideoFrames,
        transfer,
        info: document.querySelector('#playerInfo').textContent,
      };
    });
    const tracks = JSON.parse(
      execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', 'pipe:0'], {
        input: packet.subarray(0, 512 * 1024),
        windowsHide: true,
      }),
    ).streams;
    const picture = tracks.find((t) => t.codec_type === 'video');
    const sound = tracks.find((t) => t.codec_type === 'audio');
    const source = host.player.active.probe.streams.find((t) => t.codec_type === 'video');
    console.log(
      'input/output',
      source.pix_fmt,
      source.color_transfer,
      source.color_primaries,
      picture.pix_fmt,
      picture.color_transfer,
      picture.color_primaries,
      host.player.active.range,
    );
    assert.equal(picture.pix_fmt, 'yuv420p10le');
    assert.equal(picture.color_transfer, transfer);
    assert.equal(picture.color_primaries, 'bt2020');
    assert.equal(sound.codec_name, 'aac');
    assert.equal(sound.channels, 2);
    assert.equal(host.player.active.range, range);
    console.log(range, audio, stats);
    assert.ok(Math.abs(stats.frequency - 440) < 10);
    assert.ok(stats.info.includes(range));
    assert.equal(stats.transfer, range === 'HDR10' ? 'pq' : 'hlg');
    await page.waitForTimeout(3000);
    const steady = await page.evaluate(({ drops, frames }) => {
      const q = document.querySelector('#playerVideo').getVideoPlaybackQuality();
      return { frames: q.totalVideoFrames - frames, drops: q.droppedVideoFrames - drops };
    }, stats);
    console.log('steady playback', steady);
    assert.ok(steady.frames > 30);
    await page.locator('#playerStop').click();
    await page.reload();
    await page.waitForFunction(() => window.gmSynced);
  }
} finally {
  await browser?.close();
  await host?.close();
  srv.closeAllConnections();
  srv.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 5 });
}
