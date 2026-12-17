import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

// Exercise the actual player function with different simulated display and
// decoder combinations. No physical HDR output or speakers are assumed.
const script = readFileSync(new URL('../dist/playback.js', import.meta.url), 'utf8');
const [probe] = script.match(/^  async function capabilities\(\) \{[\s\S]*?^  \}/m);

async function detect({ queries = ['(dynamic-range: high)'], decodingInfo, file = () => 'probably' }) {
  const result = await runInNewContext('(' + probe + ')()', {
    location: { hostname: '127.0.0.1' },
    window: { MediaSource: { isTypeSupported: () => true } },
    matchMedia: (query) => ({ matches: queries.includes(query) }),
    navigator: { mediaCapabilities: { decodingInfo } },
    video: { canPlayType: file },
    setTimeout: (fn) => setTimeout(fn, 100),
    clearTimeout,
  });
  return structuredClone(result);
}

test('an SDR video plane overrides general HDR, and audio uses direct MP4 capabilities', async () => {
  const queries = ['(dynamic-range: high)', '(video-dynamic-range: standard)'];
  const caps = await detect({
    queries,
    file: (type) => (type.includes('ec-3') ? 'maybe' : 'probably'),
    decodingInfo: ({ type, audio }) => ({
      supported: !audio || (type === 'file' && audio.channels === '6' && audio.samplerate === 48000),
      smooth: true,
    }),
  });
  assert.ok(caps.uhd && caps.hevc10);
  assert.equal(caps.hdrDisplay, false);
  assert.equal(caps.hdr, false);
  assert.deepEqual(caps.hdrCodecs, { pq: [], hlg: [], dv: [] });
  assert.equal(caps.ac3, true);
  assert.equal(caps.eac3, false);
});

test('PQ, HLG and Dolby Vision must each pass the matching 10-bit decoder check', async () => {
  const caps = await detect({
    decodingInfo({ type, video, audio }) {
      const track = { ...(video || audio) };
      const { contentType, colorGamut, transferFunction, hdrMetadataType } = track;
      const pq =
        transferFunction === 'pq' && hdrMetadataType === 'smpteSt2086' && contentType.includes('hvc1.2.');
      const hlg = transferFunction === 'hlg' && contentType.includes('vp09.02.51.10.01.09.18.');
      const dv =
        transferFunction === 'pq' &&
        hdrMetadataType === 'smpteSt2094-10' &&
        type === 'file' &&
        contentType.includes('dvh1.08.06');
      return {
        supported: true,
        smooth: !transferFunction || (colorGamut === 'rec2020' && (pq || hlg || dv)),
      };
    },
  });
  assert.equal(caps.hdr, true);
  assert.deepEqual(caps.hdrCodecs, { pq: ['hevc10'], hlg: ['vp9'], dv: ['dvh1.08.06'] });
});

test('ignored fields and a stalled codec probe cannot enable unsupported output or block Play', async () => {
  const caps = await detect({
    decodingInfo: ({ video }) =>
      video?.contentType.includes('vp09') ? new Promise(() => {}) : { supported: true, smooth: true },
  });
  assert.equal(caps.hdrDisplay, true);
  assert.equal(caps.hdr, false);
  assert.ok(!caps.ac3 && !caps.eac3);
  assert.ok(caps.uhdCodecs.includes('hevc10'));
  assert.ok(!caps.uhdCodecs.includes('vp9'));
});
