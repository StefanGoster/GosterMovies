import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { dispose, output, prepare } from '../server/media.mjs';

const times = (data) =>
  spawnSync(
    'ffprobe',
    ['-v', 'quiet', '-select_streams', 'v', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', '-'],
    { input: data, maxBuffer: 1e8, windowsHide: true },
  )
    .stdout.toString()
    .split(/\r?\n/)
    .filter(Boolean)
    .map(parseFloat)
    .sort((a, b) => a - b);

// Two ten-second keyframe intervals of a heavy film do not fit in Chrome's
// video buffer, so the bridge cuts it every two seconds, between keyframes too.
test('a heavy film is cut by time and holds every picture from any start', { timeout: 90_000 }, async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'gm-pieces-'));
  const file = join(directory, 'film.mkv');
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 5 }));
  const made = spawnSync(
    'ffmpeg',
    [
      '-nostdin', '-v', 'error',
      '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=24000/1001,noise=alls=80:allf=t', '-f', 'lavfi', '-i', 'sine',
      '-t', '31', '-c:v', 'libx264', '-preset', 'ultrafast', '-bf', '2', '-g', '240', '-sc_threshold', '0',
      '-b:v', '24M', '-minrate', '24M', '-force_key_frames', '0,9.6,17.3,21.7', '-c:a', 'ac3',
      '-metadata:s:a:0', 'language=eng', file,
    ],
    { windowsHide: true },
  );
  assert.equal(made.status, 0, made.stderr?.toString());
  const bytes = readFileSync(file);
  const source = createServer((req, res) => {
    const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const lo = +a, hi = b ? Math.min(+b, bytes.length - 1) : bytes.length - 1;
    res.writeHead(206, {
      'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
    });
    res.end(bytes.subarray(lo, hi + 1));
  }).listen(0, '127.0.0.1');
  await once(source, 'listening');
  const controller = new AbortController();
  const s = { controller, signal: controller.signal, workers: new Set(), captions: [] };
  t.after(async () => {
    await dispose(s);
    source.closeAllConnections();
    source.close();
  });
  const url = 'http://127.0.0.1:' + source.address().port + '/film';
  await prepare(s, { url }, { quality: 'auto', split: true, capabilities: { h264: true } });
  assert.equal(s.split, true);
  let list;
  await output(s, 'index.m3u8', {}, { setHeader() {}, end: (text) => (list = text) });
  assert.match(list, /TARGETDURATION:2\n/);
  assert.equal(list.match(/\.ts$/gm).length, Math.ceil(s.duration / 2));
  const film = times(bytes);
  for (const from of [0, 7, 10, 15]) {
    const shown = [];
    for (let n = from; n * 2 < s.duration; n++) {
      const piece = times(Buffer.concat((await s.segments.get(n, n === from)).parts));
      // After a jump the first piece also brings its keyframe interval.
      if (n > from) assert.ok(Math.abs(piece[0] - n * 2) < 2.1, n + ' starts at ' + piece[0]);
      else assert.ok(piece[0] <= n * 2 + 0.1 && piece.at(-1) >= n * 2 - 0.1);
      shown.push(...piece);
    }
    shown.sort((a, b) => a - b);
    const expected = film.filter((time) => time >= shown[0] - 0.02);
    assert.ok(Math.abs(shown.length - expected.length) <= 2, from + ': ' + shown.length + ' of ' + expected.length);
    for (let i = 1; i < shown.length; i++) assert.ok(Math.abs(shown[i] - shown[i - 1] - 1001 / 24000) < 0.002);
    assert.ok(film.at(-1) - shown.at(-1) < 0.05, 'the end of the film is missing');
  }
  // Ordinary films and phones keep whole keyframe intervals.
  await prepare(s, { url }, { quality: 'auto', capabilities: { h264: true } });
  assert.equal(s.split, false);
});
