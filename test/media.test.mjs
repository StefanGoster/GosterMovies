import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { analyze, prepare, chooseTransport, output, dispose, cues, textTracks, CUE_WINDOW, Unavailable } from '../server/media.mjs';
import { master, travelOutput, travelVideo, validStreamMode } from '../server/travel.mjs';
import { decodeOrderTimes, sample, subtitled } from './seed.mjs';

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

test('travel profiles only downscale delivery, reject invented levels and keep widescreen aspect ratios', () => {
  for (const mode of ['gigantic', '../weak', {}, null, true, 240]) {
    assert.equal(validStreamMode(mode), false);
    assert.equal(travelOutput({ width: 1920, height: 1080 }, mode), undefined);
  }
  const uhd = { width: 3840, height: 1600 };
  assert.equal(travelOutput(uhd, 'original'), undefined);
  const auto = travelOutput(uhd, 'travel');
  assert.deepEqual(auto.variants.map(v => [v.width, v.height]), [[426, 178], [640, 266], [960, 400]]);
  const all = master(auto);
  assert.equal((all.match(/#EXT-X-STREAM-INF/g) || []).length, 3);
  assert.match(all, /weak\.m3u8/);
  assert.doesNotMatch(master(travelOutput(uhd, 'weak')), /saver|balanced|https?:/);
});

test('travel maps 10-bit PQ and HLG to limited-range BT.709 with stereo AAC', media, () => {
  for (const [range, trc] of [['HDR10', 'smpte2084'], ['HLG', 'arib-std-b67']]) {
    const level = travelOutput({ width: 1920, height: 1080 }, 'weak').variants[0];
    const input = 'testsrc2=s=1920x1080:r=24,format=yuv420p10le,' +
      'setparams=color_primaries=bt2020:colorspace=bt2020nc:color_trc=' + trc;
    const bytes = execFileSync('ffmpeg', [
      '-nostdin', '-v', 'error', '-f', 'lavfi', '-i', input,
      '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-t', '1',
      ...travelVideo({ range }, level), '-f', 'mpegts', 'pipe:1',
    ], { windowsHide: true, timeout: 10000 });
    const { streams: [picture, audio] } = JSON.parse(execFileSync('ffprobe',
      ['-v', 'error', '-show_streams', '-of', 'json', 'pipe:0'],
      { windowsHide: true, input: bytes, timeout: 5000 }));
    assert.deepEqual([picture.width, picture.height, picture.pix_fmt, picture.codec_name], [426, 240, 'yuv420p', 'h264']);
    assert.deepEqual([picture.color_range, picture.color_space, picture.color_transfer, picture.color_primaries],
      ['tv', 'bt709', 'bt709', 'bt709']);
    assert.deepEqual([audio.codec_name, audio.channels], ['aac', 2]);
  }
});

test('weak LTE uses the original file even with a small downlink, bounds playlists and restores original', media, async t => {
  const { source } = await origin(t);
  const s = session(t);
  await prepare(s, source, { quality: '1080p', streamMode: 'weak', capabilities: { h264: true, mbps: 0.35 } });
  assert.equal(s.quality, '1080p');
  assert.equal(s.width, 1920);
  assert.ok(!s.segments && !s.direct && !s.native && !s.repair && !s.copyAudio);
  const identity = s.sample;
  const testHost = await serve(t, (req, res) =>
    output(s, req.url.split('/').pop(), req, res).catch(() => res.destroy()));
  const get = name => fetch(testHost.url + '/' + name, { signal: AbortSignal.timeout(12000) });
  assert.match(await (await get('index.m3u8')).text(), /426x240/);
  assert.match(await (await get('weak.m3u8')).text(), /#EXTINF:4\.0000,\nweak-0\.ts/);
  for (const path of ['balanced.m3u8', 'saver-0.ts', 'weak-40.ts', '0.ts', 'video.mp4'])
    assert.equal((await get(path)).status, 404);
  assert.equal(s.workers.size, 0);
  const piece = async name => {
    const r = await get(name);
    assert.equal(r.status, 200);
    const data = Buffer.from(await r.arrayBuffer());
    assert.equal(data[0], 0x47);
    return data;
  };
  const first = await piece('weak-0.ts');
  assert.ok(first.length > 10000 && first.length < 150000, 'bound the actual transport size');
  assert.deepEqual(await piece('weak-0.ts'), first);
  // A seek must reset the encoder clock without shifting the media timeline.
  // A late IDR can otherwise turn the 4-second mobile piece into 10 seconds.
  const jump = await piece('weak-2.ts');
  const { streams: [jumped] } = JSON.parse(execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries',
    'stream=start_time,nb_read_frames', '-of', 'json', 'pipe:0',
  ], { windowsHide: true, input: jump, timeout: 5000 }));
  assert.ok(Math.abs(Number(jumped.start_time) - 8) < 0.1);
  assert.equal(Number(jumped.nb_read_frames), 4 * 24);
  await piece('weak-3.ts');
  await chooseTransport(s, { ...request, streamMode: 'travel' });
  await piece('weak-0.ts');
  await piece('balanced-1.ts');
  assert.equal(s.segments.variant.id, 'balanced');
  await piece('saver-0.ts');
  await chooseTransport(s, request);
  assert.equal(s.travel, undefined);
  assert.equal(s.sample, identity);
  assert.equal(s.selectedAudio, 2);
  assert.ok(s.segments && !s.segments.variant);
  assert.equal((await get('weak.m3u8')).status, 404);
  await dispose(s);
  assert.equal(s.workers.size, 0);
});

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

test('Only text subtitle tracks inside a file are offered, with plain labels', () => {
  const sub = (index, codec_name, language, extra = {}) => ({
    index, codec_type: 'subtitle', codec_name, tags: { language, ...extra.tags }, disposition: extra.disposition,
  });
  const probe = {
    streams: [
      { index: 0, codec_type: 'video', codec_name: 'h264' },
      { index: 1, codec_type: 'audio', codec_name: 'aac', tags: { language: 'eng' } },
      sub(2, 'subrip', 'eng', { tags: { title: 'English' } }),
      sub(3, 'hdmv_pgs_subtitle', 'eng'),
      sub(4, 'ass', 'spa', { disposition: { forced: 1 } }),
      sub(5, 'dvd_subtitle', 'fra'),
      sub(6, 'mov_text', 'eng', { disposition: { hearing_impaired: 1 }, tags: { title: '<b>Full</b>\u0007' } }),
      sub(7, 'subrip', undefined),
    ],
  };
  assert.deepEqual(textTracks(probe), [
    { index: 2, language: 'eng', label: 'English' },
    { index: 4, language: 'spa', label: 'Spanish · Forced' },
    { index: 6, language: 'eng', label: 'English · b Full  b · SDH' },
    { index: 7, language: 'und', label: 'Track 4' },
  ]);
  assert.deepEqual(textTracks({ streams: probe.streams.slice(0, 2) }), []);
  assert.deepEqual(textTracks(undefined), []);
});

test(
  'Subtitle lines are read one window at a time without reading on through a quiet stretch',
  { ...media, timeout: 90_000 },
  async (t) => {
    // Lines up to 30 s, then silence to the end of a 100 s clip.
    const video = await subtitled({ width: 1280, height: 720, duration: 100, quiet: [30, 100] });
    let sent = 0;
    const source = await serve(t, async (req, res) => {
      const [start, end] = (req.headers.range || 'bytes=0-').slice(6).split('-');
      const lo = Number(start),
        hi = end ? Math.min(Number(end), video.length - 1) : video.length - 1;
      res.writeHead(206, {
        'Accept-Ranges': 'bytes',
        'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
        'Content-Length': hi - lo + 1,
      });
      // Paced like a network source, so a reader that should stop is seen to stop.
      for (let at = lo; at <= hi && !res.destroyed; at += 262144) {
        const piece = video.subarray(at, Math.min(hi + 1, at + 262144));
        sent += piece.length;
        if (!res.write(piece)) await once(res, 'drain').catch(() => {});
        await delay(4);
      }
      res.end();
    });
    const s = session(t);
    await prepare(s, source, request);
    const [english, spanish] = textTracks(s.probe);
    assert.deepEqual([english.label, spanish.label], ['English', 'Spanish · Signs']);
    const line = (word, i) => [4 * i + 1, 4 * i + 3.5, word + ' ' + i];

    assert.deepEqual(await cues(s, english.index, 0), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => line('Line', i)));
    assert.deepEqual(await cues(s, spanish.index, 0), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => line('Linea', i)));
    // The next window repeats the last few seconds, then meets the silence.
    sent = 0;
    const second = await cues(s, english.index, CUE_WINDOW);
    assert.deepEqual(second, [6, 7].map((i) => line('Line', i)));
    await delay(150);
    assert.ok(sent < video.length * 0.72, 'the reader went on to the end of the file: ' + sent + ' of ' + video.length);
    assert.equal(s.workers.size, 0);
    // A repeated request is answered from memory.
    sent = 0;
    assert.equal(await cues(s, english.index, CUE_WINDOW), second);
    assert.equal(sent, 0);
    assert.deepEqual(await cues(s, english.index, 90), []);

    for (const [index, start] of [[s.videoIndex, 0], [english.index, 15], [english.index, -30], [english.index, 120], [99, 0]])
      await assert.rejects(cues(s, index, start), Unavailable);
    // A viewer who leaves stops the reader.
    const gone = new AbortController();
    const pending = cues(s, spanish.index, 60, gone.signal);
    gone.abort();
    await assert.rejects(pending);
    await delay(100);
    assert.equal(s.workers.size, 0);
  },
);

test('MP4 text subtitles come out with the same times', { ...media, timeout: 60_000 }, async (t) => {
  const video = await subtitled({ width: 1280, height: 720, duration: 40, container: 'mp4' });
  const source = await serve(t, (req, res) => {
    const [start, end] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const lo = Number(start),
      hi = end ? Math.min(Number(end), video.length - 1) : video.length - 1;
    res.writeHead(206, {
      'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length,
      'Content-Length': hi - lo + 1,
    });
    res.end(video.subarray(lo, hi + 1));
  });
  const s = session(t);
  await prepare(s, source, request);
  assert.equal(s.direct, true);
  const [track] = textTracks(s.probe);
  assert.equal(track.label, 'English');
  // The audio lead-in of an MP4 shifts its clock by a few hundredths.
  const near = (rows, lines) => {
    assert.deepEqual(rows.map((row) => row[2]), lines.map((i) => 'Line ' + i));
    rows.forEach(([start, end], n) => {
      assert.ok(Math.abs(start - (4 * lines[n] + 1)) < 0.05 && Math.abs(end - (4 * lines[n] + 3.5)) < 0.05);
    });
  };
  near(await cues(s, track.index, 0), [0, 1, 2, 3, 4, 5, 6, 7]);
  near(await cues(s, track.index, CUE_WINDOW), [5, 6, 7, 8, 9]);
});
