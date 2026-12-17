import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { compact, align } from '../server/alignment.mjs';

// Original synthetic scene. Three irregularly moving patterns keep matched
// shots distinguishable without using anyone's movie data or browser history.
function frame(t, { variant = 0, repeat = false, dark = false } = {}) {
  if (dark) return Array(192).fill(11);
  if (repeat) t = ((t % 13) + 13) % 13;
  t += variant * 5.4;
  return Array.from({ length: 192 }, (_, i) => {
    const x = i % 16,
      y = Math.floor(i / 16);
    const wave =
      Math.sin(x * 0.56 + Math.sin(t * 0.32) * 3 + y * 0.25 + t * 0.7) +
      Math.sin(y * 0.54 + Math.cos(t * 0.54) * 2 - x * 0.17 + t * 0.83 + variant * 1.6) +
      Math.sin(x * 0.48 - y * 0.32 + Math.cos(t * 0.9) * 2 + variant * 2.7);
    return Math.max(1, Math.min(254, Math.round(127 + wave * 42)));
  });
}
const saved = 28;
function captures(opts, time = saved) {
  return Array.from({ length: 8 }, (_, i) => {
    const t = time - 11 + 1.5 * i;
    return { t, v: frame(t, opts) };
  });
}
const anchors = compact(captures(), saved);
const hasFFmpeg = process.platform === 'win32' || process.env.GM_ALIGNMENT_TEST === '1';
const media = { skip: !hasFFmpeg && 'Run on the Windows FFmpeg host', timeout: 30000 };
async function clip({
  offset = 0,
  rate = 1,
  variant = 0,
  repeat = false,
  edit = false,
  filter = '',
  dub = 440,
  hd = false,
} = {}) {
  const raw = Buffer.alloc(64 * 8 * 192);
  for (let n = 0; n < 64 * 8; n++) {
    const t = n / 8;
    const source = (t - offset) / rate;
    const change = edit && source >= 23 ? 2.5 : 0;
    raw.set(frame(source + change, { variant, repeat, dark: source < 0 }), n * 192);
  }
  const resize = hd ? '1920:1080' : '320:180';
  const args = [
    '-v',
    'error',
    '-nostdin',
    '-f',
    'rawvideo',
    '-pixel_format',
    'gray',
    '-video_size',
    '16x12',
    '-framerate',
    '8',
    '-i',
    'pipe:0',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=' + dub + ':duration=64',
    '-t',
    '64',
    '-vf',
    'scale=' + resize + ':flags=bilinear,format=yuv420p' + filter,
    '-c:v',
    'libx264',
    '-g',
    '16',
    '-preset',
    'ultrafast',
    '-crf',
    '30',
    '-threads',
    '4',
    '-c:a',
    'aac',
    '-metadata',
    'DURATION=00:01:04.000000000',
    '-f',
    'matroska',
    'pipe:1',
  ];
  const child = spawn('ffmpeg', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  const chunks = [];
  child.stdout.on('data', (chunk) => chunks.push(chunk));
  child.stdin.end(raw);
  assert.equal((await once(child, 'close'))[0], 0);
  return Buffer.concat(chunks);
}
async function search(t, data, refs = anchors, { cancel = false, short = false } = {}) {
  const controller = new AbortController();
  const s = { duration: 64, workers: new Set(), signal: controller.signal };
  const server = http.createServer(async (req, res) => {
    if (cancel) {
      controller.abort();
      res.destroy();
      return;
    }
    if (short) {
      s.analysisBudget.remaining = 0;
      res.destroy();
      return;
    }
    const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-').map(Number);
    const last = Math.min(b || data.length - 1, data.length - 1);
    s.analysisBudget.remaining -= last - a + 1;
    res.writeHead(206, {
      'Content-Length': last - a + 1,
      'Content-Range': 'bytes ' + a + '-' + last + '/' + data.length,
      'Accept-Ranges': 'bytes',
    });
    res.end(data.subarray(a, last + 1));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  s.input = 'http://127.0.0.1:' + server.address().port + '/frame';
  try {
    const result = await align(s, refs, saved);
    assert.equal(s.workers.size, 0);
    assert.equal(s.analysisBudget, undefined);
    if (result)
      t.diagnostic(
        'matched ' +
          result.matched +
          ' frames in ' +
          result.elapsedMs +
          ' ms, offset ' +
          result.offset +
          ' s',
      );
    return result;
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test('bounded compact digest rejects missing, stale, invalid, dark, static and repeated title cards', async () => {
  assert.equal(anchors.length, 8);
  assert.equal(
    anchors.every((a) => a.h.length === 32 && !('v' in a)),
    true,
  );
  assert.deepEqual(compact(captures().slice(0, 4), saved), []);
  assert.deepEqual(compact(captures({ dark: true }), saved), []);
  assert.deepEqual(
    compact(
      captures().map((s) => ({ ...s, v: frame(0) })),
      saved,
    ),
    [],
  );
  assert.deepEqual(
    compact(
      captures().map((s, i) => ({ ...s, v: frame(i % 3) })),
      saved,
    ),
    [],
  );
  assert.deepEqual(compact(captures(), saved + 10), []);
  assert.deepEqual(
    compact(
      captures().map((s) => ({ ...s, v: s.v.map((n) => n + 256) })),
      saved,
    ),
    [],
  );
  assert.equal(await align({}, [], saved), null);
  assert.equal(await align({ input: 'https://example.org', duration: 50 }, anchors, saved), null);
  assert.equal(
    await align(
      { duration: 50, input: 'http://127.0.0.1:1234/test', signal: AbortSignal.abort() },
      anchors,
      saved,
    ),
    null,
  );
});
test('visual alignment matches a shifted 1080p encode and ignores alternate dubbing', media, async (t) => {
  const out = await search(t, await clip({ offset: 7.5, hd: true, dub: 820 }));
  assert.ok(out);
  assert.ok(Math.abs(out.position - saved - 7.5) <= 0.3);
});
test('visual alignment tolerates moderate crop, letterboxing, and PAL drift', media, async (t) => {
  for (const entry of [
    { offset: -4, filter: ',crop=296:166' },
    { offset: 6, filter: ',pad=320:216:0:18:black' },
    { offset: 2, rate: 25 / 24 },
  ]) {
    const out = await search(t, await clip(entry));
    assert.ok(out);
    assert.ok(Math.abs(out.position - saved * (entry.rate || 1) - entry.offset) <= 0.35);
  }
});
test(
  'wrong footage, an edit inside the anchors and two matching regions cannot trigger a seek',
  media,
  async (t) => {
    for (const entry of [{ variant: 1 }, { edit: true }, { repeat: true }]) {
      const refs = entry.repeat ? compact(captures(entry), saved) : anchors;
      assert.equal(refs.length, 8);
      assert.equal(await search(t, await clip(entry), refs), null);
    }
  },
);
test('empty read budget and in-flight abort dispose of the analysis worker', media, async (t) => {
  assert.equal(await search(t, null, anchors, { cancel: true }), null);
  assert.equal(await search(t, null, anchors, { short: true }), null);
});
