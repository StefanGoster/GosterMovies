import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { analyze, prepare, dispose } from '../server/media.mjs';
import { decodeOrderTimes, sample } from './seed.mjs';

const media = {
  skip: process.platform !== 'win32' && process.env.GM_MEDIA_TEST !== '1' && 'Run on the Windows FFmpeg host',
  timeout: 30_000,
};
const request = { quality: 'auto', capabilities: { h264: true } };
const MiB = 1024 ** 2;
let fixture;
async function serve(t, handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { url: 'http://127.0.0.1:' + server.address().port + '/movie' };
}
async function origin(t) {
  const video = await (fixture ??= sample({ duration: 15 }));
  assert.ok(video.length > 4 * MiB + 65536);
  const knobs = { video };
  const source = await serve(t, (req, res) => {
    const [start, end] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const lo = Number(start),
      hi = end ? Math.min(Number(end), video.length - 1) : video.length - 1;
    if (knobs.missingTail && lo === video.length - 65536) return res.writeHead(503).end();
    const data = Buffer.from(video.subarray(lo, hi + 1));
    if (knobs.alteredTail && hi === video.length - 1) data[data.length - 1] ^= 0x01;
    res.writeHead(206, {
      'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
      'Content-Length': data.length,
    });
    res.end(data);
  });
  return { source, knobs };
}
function session(t, status) {
  const controller = new AbortController();
  const stages = [];
  const s = {
    controller,
    signal: controller.signal,
    workers: new Set(),
    stages,
    stage: (name) => stages.push(name),
  };
  if (status)
    s.cache = {
      status: () => ({ cacheable: true, ...status }),
      async close() {
        s.closed = true;
      },
    };
  t.after(() => dispose(s));
  return s;
}

test(
  'Unvalidated direct mirrors retain playback and a content sample, never just a length',
  media,
  async (t) => {
    const { source, knobs } = await origin(t);
    const first = session(t, { cacheable: false });
    await prepare(first, source, request);
    assert.ok(first.firstByteMs >= 0 && first.mbps > 0 && first.jitterMs >= 0);
    assert.ok(first.segments);
    const { video } = knobs;
    const digest = createHash('sha256')
      .update(video.length + ':')
      .update(video.subarray(0, 4 * MiB))
      .update(video.subarray(-65536))
      .digest('hex');
    assert.equal(first.sample, digest);
    assert.deepEqual([...new Set(first.stages)], ['delivery', 'probe', 'codec', 'transport']);
    const cached = session(t, { complete: true, networkBytes: 0, hitBytes: video.length });
    await prepare(cached, source, { ...request, capabilities: { h264: true, mbps: 0.01 } });
    assert.equal(cached.mbps, null);
    assert.equal(cached.firstByteMs, null);
    assert.equal(cached.sample, first.sample);
    knobs.alteredTail = true;
    const changed = session(t);
    await prepare(changed, source, request);
    assert.notEqual(changed.sample, first.sample);
    knobs.missingTail = true;
    const unavailable = session(t);
    await prepare(unavailable, source, request);
    assert.equal(unavailable.sample, null);
    assert.ok(unavailable.segments);
  },
);

test(
  'Probe uses origin timings and cache readiness. Prepare verifies codec, resolution and English without HLS',
  media,
  async (t) => {
    const { source } = await origin(t);
    const slow = { networkBytes: 4 * MiB, mbps: 0.01, firstByteMs: 344, connectMs: 12, jitterMs: 20 };
    const starving = session(t, slow);
    await assert.rejects(prepare(starving, source, request), /too slow/);
    assert.equal(starving.stages.at(-1), 'delivery');
    assert.equal(starving.firstByteMs, 344);
    assert.equal(starving.connectMs, 12);
    assert.equal(starving.jitterMs, 20);
    const ready = session(t, { ...slow, runway: 35 });
    await prepare(ready, source, request);
    assert.equal(ready.mbps, 0.01);
    assert.ok(ready.segments);
    let attempts = 0;
    const prep = session(t, slow);
    prep.preparing = true;
    prep.engine = {
      hls() {
        attempts++;
      },
      stop() {},
    };
    prep.file = { id: 1 };
    await prepare(prep, source, request);
    assert.equal(attempts, 0);
    assert.equal(prep.segments, undefined);
    assert.equal(prep.stages.at(-1), 'codec');
    assert.equal(prep.height, 1080);
    assert.equal(prep.selectedAudio, 2);
    assert.equal(prep.videoCodec, 'h264');
    const codec = session(t, slow);
    codec.preparing = true;
    await assert.rejects(prepare(codec, source, { quality: 'auto', capabilities: {} }), /cannot decode/);
    const floor = session(t, slow);
    floor.preparing = true;
    await assert.rejects(prepare(floor, source, { ...request, quality: '4k' }), /resolution/);
    await dispose(prep);
    assert.ok(prep.closed);
    assert.equal(prep.workers.size, 0);
  },
);

test(
  'Analysis allowance is shared across demuxer seeks and removed for ordinary playback',
  media,
  async (t) => {
    const { source } = await origin(t);
    const s = session(t);
    await prepare(s, source, request);
    s.analysisBudget = { remaining: 130 };
    async function read(range) {
      const res = await fetch(s.input, { headers: { Range: 'bytes=' + range } });
      if (!res.ok) throw Error('unavailable');
      return (await res.arrayBuffer()).byteLength;
    }
    assert.equal(await read('0-99'), 100);
    assert.equal(await read('200-219'), 20);
    assert.equal(s.analysisBudget.remaining, 10);
    await assert.rejects(read('100-139'));
    assert.equal(s.analysisBudget.remaining, 0);
    await assert.rejects(read('0-0'));
    delete s.analysisBudget;
    assert.equal(await read('100-139'), 40);
  },
);

test(
  'Cancellation before listen, during listen, and during an outstanding read closes session resources',
  { timeout: 8000 },
  async (t) => {
    const pending = Promise.withResolvers();
    const source = await serve(t, () => pending.resolve());
    const before = session(t);
    before.controller.abort();
    await assert.rejects(prepare(before, source, request), { name: 'AbortError' });
    assert.equal(before.gateway, undefined);
    const startup = session(t);
    const waiting = assert.rejects(prepare(startup, source, request));
    await Promise.all([dispose(startup), waiting]);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(startup.gateway.listening, false);
    const s = session(t, {});
    const cancelled = assert.rejects(prepare(s, source, request));
    await pending.promise;
    await Promise.all([dispose(s), cancelled]);
    assert.ok(s.closed);
    assert.equal(s.gateway.listening, false);
    assert.equal(s.workers.size, 0);
  },
);

// Presentation times of the decoded pictures, in the order a player shows them.
async function shown(bytes, format) {
  const child = spawn(
    'ffprobe',
    ['-v', 'error', '-f', format, '-i', 'pipe:0', '-select_streams', 'v:0']
      .concat('-show_entries', 'frame=pts_time', '-of', 'csv=p=0'),
    { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
  );
  const parts = [];
  child.stdout.on('data', (piece) => parts.push(piece));
  child.stdin.on('error', () => {});
  child.stdin.end(bytes);
  assert.equal((await once(child, 'close'))[0], 0);
  const times = Buffer.concat(parts).toString().trim().split(/\r?\n/).map((line) => Number(line.split(',')[0]));
  assert.ok(times.length > 24 && times.every(Number.isFinite));
  return times;
}
const reversals = (times) => times.filter((time, i) => i && time < times[i - 1]).length;

test('A file marked with decode-order times is never handed to the browser directly', () => {
  const video = { index: 0, codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080 };
  const clip = {
    format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: 90 },
    streams: [
      { ...video, pix_fmt: 'yuv420p', has_b_frames: 2 },
      { index: 1, codec_type: 'audio', codec_name: 'aac', channels: 2 },
    ],
  };
  const sound = analyze(clip, request.capabilities, 'auto');
  assert.equal(sound.direct, true);
  assert.equal(sound.rebuildPts, false);
  clip.streams[0].unorderedPts = true;
  const marked = analyze(clip, request.capabilities, 'auto');
  assert.equal(marked.direct, false);
  assert.equal(marked.rebuildPts, true);
});

for (const codec of ['hevc', 'h264'])
  test(
    'MP4 ' + codec + ' pictures stamped with decode times are detected and shown in order from any start',
    { ...media, timeout: 90_000 },
    async (t) => {
      const options = { width: 1280, height: 720, duration: 14, tracks: ['eng'], container: 'mp4', ac3: false };
      const sound = await sample({ ...options, reordered: codec });
      const damaged = await decodeOrderTimes(sound);
      const original = await shown(sound, 'mp4');
      assert.equal(reversals(original), 0);
      // The fixture must reproduce the defect, or the rest proves nothing.
      assert.ok(reversals(await shown(damaged, 'mp4')) > original.length / 5);
      const host = (video) =>
        serve(t, (req, res) => {
          const [start, end] = (req.headers.range || 'bytes=0-').slice(6).split('-');
          const lo = Number(start),
            hi = end ? Math.min(Number(end), video.length - 1) : video.length - 1;
          const data = video.subarray(lo, hi + 1);
          res.writeHead(206, {
            'Accept-Ranges': 'bytes',
            'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
            'Content-Length': data.length,
          });
          res.end(data);
        });
      const wanted = { quality: 'auto', capabilities: { [codec]: true } };
      const control = session(t);
      await prepare(control, await host(sound), wanted);
      assert.equal(control.rebuildPts, false);
      assert.equal(control.direct, true);

      const s = session(t);
      await prepare(s, await host(damaged), wanted);
      assert.equal(s.rebuildPts, true);
      assert.equal(s.direct, false);
      const read = async (n) => shown(Buffer.concat((await s.segments.get(n)).parts), 'mpegts');
      const seeked = await read(1); // A resume or seek starts FFmpeg mid-stream.
      const first = await read(0);
      const continued = await read(1);
      for (const times of [seeked, first, continued]) assert.equal(reversals(times), 0);
      // Every picture returns to the time it had before the damage.
      assert.deepEqual(first, original.slice(0, first.length));
      // A segment decoded alone skips the pictures that lead into its first
      // keyframe, so compare the times and not the positions from here on.
      const among = (times, all) => times.every((time) => all.some((other) => Math.abs(other - time) < 0.0005));
      assert.ok(among(continued, original));
      // A mid-stream start must agree, so sound stays aligned after a seek.
      assert.ok(among(continued, seeked));
    },
  );
