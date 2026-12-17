import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { chooseTransport } from '../server/media.mjs';

const player = readFileSync(new URL('../dist/playback.js', import.meta.url), 'utf8');
const [recover] = player.match(/^  function recover\([\s\S]*?^  \}/m);

test('recovery distinguishes decoder pauses, user pauses and the rolling retry limit', () => {
  const session = { paused: true, autoPausedAt: 200, videoCodec: 'hevc', dynamicRange: 'SDR' };
  const current = {
    ready: true, first: 100, interruptions: [], session, mobile: true, avc: true,
    request: { quality: 'auto' },
  };
  const actions = [];
  const run = () => runInNewContext('(' + recover + ')(current, "DECODE")', {
    current, document: { hidden: false }, video: { error: { code: 3 } },
    performance: { now: () => 500 }, status: {}, wake() {}, report() {},
    fail: () => actions.push('retry'), start: (_, options) => actions.push(options.repair),
  });
  session.explicitPause = true;
  run();
  assert.equal(actions.length, 0);
  assert.equal(session.deferredRecovery.code, 'DECODE');
  session.explicitPause = false;
  run();
  assert.deepEqual(actions, [true]);
  current.recovering = false;
  current.interruptions = [100, 200, 300];
  run();
  assert.deepEqual(actions, [true, 'retry']);
});

test('WebKit managed media support still needs a smooth 4K decode result', async () => {
  const [probe] = player.match(/^  async function capabilities\(\) \{[\s\S]*?^  \}/m);
  const result = await runInNewContext('(' + probe + ')()', {
    window: { ManagedMediaSource: { isTypeSupported: () => true } },
    location: { hostname: 'localhost' }, matchMedia: () => ({ matches: false }),
    navigator: { mediaCapabilities: {
      decodingInfo: async ({ video }) => ({
        supported: true, smooth: video?.contentType.includes('avc1'),
      }),
    } },
    video: { canPlayType: () => '' }, setTimeout, clearTimeout,
  });
  assert.ok(result.hevc && result.h264);
  assert.deepEqual([...result.uhdCodecs], ['h264']);
});

function release(extra) {
  return {
    signal: new AbortController().signal,
    probe: {
      format: { format_name: 'matroska', duration: 120 },
      streams: [
        { index: 0, codec_type: 'video', codec_name: 'hevc', width: 3840, height: 1600, ...extra },
        { index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2, tags: { language: 'eng' } },
      ],
    },
  };
}

const request = {
  quality: 'auto',
  capabilities: { h264: true, hevc: true, uhd: true },
  repair: true,
};

test('mobile SDR compatibility mode is scoped to one request and retains the original quality', async () => {
  const s = release();
  await chooseTransport(s, { ...request, repair: false });
  assert.equal(s.videoCodec, 'hevc');
  await chooseTransport(s, request);
  assert.deepEqual([s.repair, s.quality, s.inputQuality, s.videoCodec], [true, '1080p', '4k', 'h264']);
  assert.deepEqual([s.width, s.height], [1920, 800]);
  assert.equal(s.selectedAudio, 1);
  assert.ok(s.segments && !s.direct && !s.native && !s.copyAudio);
  await chooseTransport(s, { ...request, repair: false });
  assert.deepEqual([s.repair, s.quality, s.inputQuality, s.videoCodec], [false, '4k', undefined, 'hevc']);
  assert.deepEqual([s.width, s.height], [3840, 1600]);
  assert.ok(s.copyAudio);
});

test('compatibility mode respects explicit 4K, HDR and unsupported AVC', async () => {
  const s = release();
  await chooseTransport(s, { ...request, quality: '4k' });
  assert.ok(!s.repair && s.quality === '4k');
  await chooseTransport(s, { ...request, capabilities: { hevc: true, uhd: true } });
  assert.ok(!s.repair && s.videoCodec === 'hevc');
  const hdr = release({ color_transfer: 'smpte2084', color_primaries: 'bt2020', pix_fmt: 'yuv420p10le' });
  await chooseTransport(hdr, {
    ...request,
    capabilities: {
      ...request.capabilities, hevc10: true, hdr: true, hdrDisplay: true, hdrCodecs: { pq: ['hevc10'] },
    },
  });
  assert.ok(!hdr.repair && hdr.range === 'HDR10' && hdr.videoCodec === 'hevc');
});
