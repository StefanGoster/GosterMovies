import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import http from 'node:http';
import https from 'node:https';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { library, movies } from '../server/library.mjs';
import { analyze, qualityFor } from '../server/media.mjs';
import { onSubnet } from '../server/home-https.mjs';
import { sample } from './seed.mjs';

test('Home HTTPS permits only private clients on the selected IPv4 /24', () => {
  assert.equal(onSubnet('192.168.6.2', '192.168.6.30'), true);
  assert.equal(onSubnet('172.16.75.9', '172.16.75.25'), true);
  for (const address of [
    '192.168.60.12',
    '192.168.6.255',
    '192.168.6.0',
    '127.0.0.1',
    '::1',
    '::ffff:192.168.6.2',
    '10.3.1.4',
    '203.0.113.1',
  ])
    assert.equal(onSubnet('192.168.6.2', address), false);
  assert.equal(onSubnet('203.0.113.2', '203.0.113.4'), false);
});

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'gm-qa-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('backup is byte-exact before import, revisions do not erase newer records', (t) => {
  const dir = temp(t);
  const db = library(dir);
  const id = movies[0].id;
  const entry = { id, watchlist: true, rating: 'okay', status: 'possible', note: 'Personal test note' };
  const raw = JSON.stringify(
    { schema: 'stefan-film-archive', version: 2, entries: [entry], appliedUpdates: ['one'] },
    null,
    2,
  );
  assert.equal(db.importBackup(raw).possible, 1);
  const backup = join(
    dir,
    readdirSync(dir).find((n) => n.startsWith('before-import')),
  );
  assert.equal(readFileSync(backup, 'utf8'), raw);
  assert.throws(() => db.importBackup(raw));
  assert.deepEqual(db.snapshot().appliedUpdates, ['one']);
  assert.throws(() => db.sync({ entries: [{ ...entry, status: 'watched', revision: 0 }] }), { status: 409 });
  db.sync({ entries: [{ ...entry, status: 'unwatched', revision: 1 }] });
  assert.equal(library(dir).snapshot().entries[id].value.status, 'unwatched');
  assert.equal(db.snapshot().entries[id].value.note, entry.note);
  assert.equal(db.items().length, 0);
});
test('actual image, device, HDR and audio govern eligibility', () => {
  assert.equal(qualityFor(1920, 800), '1080p');
  assert.equal(qualityFor(1280, 720), '720p');
  assert.equal(qualityFor(3840, 1600), '4k');
  // Cropped widescreen encodes keep their tier. An ultrawide 1440p capture is not 4K.
  assert.equal(qualityFor(3832, 1600), '4k');
  assert.equal(qualityFor(3840, 1390), '4k');
  assert.equal(qualityFor(3440, 1440), '1080p');
  assert.equal(qualityFor(1916, 796), '1080p');
  assert.equal(qualityFor(1272, 528), '720p');
  assert.equal(qualityFor(1024, 426), null);
  const video = {
    codec_type: 'video',
    codec_name: 'h264',
    width: 3840,
    height: 2160,
    pix_fmt: 'yuv420p',
    index: 0,
  };
  const track = (index, language) => ({
    codec_type: 'audio',
    codec_name: 'aac',
    channels: 2,
    tags: { language },
    index,
  });
  const input = {
    format: { duration: '1800', format_name: 'mov,mp4' },
    streams: [video, track(1, 'fra'), track(2, 'eng')],
  };
  const caps = { h264: true, uhd: true, uhdCodecs: ['h264'] };
  assert.throws(() => analyze(input, { ...caps, uhdCodecs: ['av1'] }, 'auto'));
  assert.throws(() => analyze(input, caps, '1080p'));
  assert.equal(analyze(input, caps, '4k').selectedAudio, 2);
  assert.equal(analyze(input, caps, 'auto', { audio: 1 }).selectedAudio, 1);
  video.color_transfer = 'smpte2084';
  assert.throws(() => analyze(input, caps, 'auto'));
  video.color_transfer = 'bt709';
  video.width = 1920;
  video.height = 1080;
  assert.throws(() => analyze(input, caps, '4k'));
  input.streams.pop();
  assert.equal(analyze(input, caps, '1080p').selectedAudio, 1);
  video.width = 1280;
  video.height = 720;
  assert.equal(analyze(input, caps, 'auto').quality, '720p');
  assert.throws(() => analyze(input, caps, '1080p'));
  input.streams.push(track(3, 'rus'));
  assert.equal(analyze(input, caps, 'auto').selectedAudio, 3);
  input.streams.push(track(4, 'eng'));
  assert.equal(analyze(input, caps, 'auto').selectedAudio, 4);
  assert.equal(analyze(input, caps, 'auto', { language: 'rus' }).selectedAudio, 3);
  video.width = 854;
  video.height = 480;
  assert.throws(() => analyze(input, caps, 'auto'));
});
test('private origin isolation and no arbitrary media or file access', async (t) => {
  const h = await startHost({ directory: temp(t), port: 0, config: {} });
  t.after(() => h.close());
  const get = (path, headers) => fetch(h.origin + path, { headers });
  const root = await get('/');
  const cookie = root.headers.get('set-cookie').split(';')[0];
  assert.equal((await get('/api/archive', { 'X-GosterMovies': '1' })).status, 401);
  assert.equal((await get('/api/archive', { cookie, Origin: 'https://invalid.example' })).status, 403);
  assert.equal((await get('/.private/config.json', { cookie })).status, 404);
  assert.equal((await get('/media/' + 'a'.repeat(48) + '/video.mp4', { cookie })).status, 410);
  assert.equal((await get('/api/archive', { cookie, 'X-GosterMovies': '1' })).status, 200);
  assert.equal((await get('/vendor/shaka.js', { cookie })).headers.get('cache-control'), 'no-store, private');
  const result = await h.player.api(
    'discover',
    { id: movies[0].id, url: 'http://127.0.0.1:1' },
    new AbortController().signal,
  );
  assert.deepEqual(result.sources, []);
});
test('lost heartbeat releases a paused FFmpeg worker, rejects stale media and records no progress', async (t) => {
  const bytes = await sample({ duration: 28 });
  const server = http.createServer((req, res) => {
    const [a, b] = req.headers.range.slice(6).split('-').map(Number);
    const end = Math.min(b || bytes.length - 1, bytes.length - 1);
    res.writeHead(206, {
      'Content-Length': end - a + 1,
      'Content-Range': 'bytes ' + a + '-' + end + '/' + bytes.length,
      'Accept-Ranges': 'bytes',
    });
    res.end(bytes.subarray(a, end + 1));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const local = 'http://127.0.0.1:' + server.address().port;
  const id = movies[0].id;
  const h = await startHost({
    directory: temp(t),
    port: 0,
    testing: { ttl: 1100 },
    config: { sources: [{ id, url: local + '/mock' }], localOrigins: [local] },
  });
  t.after(() => h.close());
  const cookie = (await fetch(h.origin)).headers.get('set-cookie').split(';')[0];
  const req = { id, quality: 'auto', capabilities: { h264: true } };
  const signal = new AbortController().signal;
  const play = await h.player.api('play', req, signal);
  assert.ok(!JSON.stringify(play).includes(local));
  const active = h.player.active;
  await assert.rejects(h.player.api('play', req, signal), { status: 409 });
  const part = h.origin + play.url.replace('index.m3u8', '0.ts');
  const resp = await fetch(part, { headers: { cookie } });
  assert.equal(resp.status, 200);
  await resp.arrayBuffer();
  assert.ok(active.workers.size);
  await delay(3000);
  assert.equal(h.player.active, null);
  assert.equal(active.workers.size, 0);
  assert.equal((await fetch(part, { headers: { cookie } })).status, 410);
  assert.equal((await h.player.api('progress')).items.length, 0);
});
const openssl = 'C:/Program Files/Git/usr/bin/openssl.exe';
test(
  'optional TLS device access needs authentication and a verified certificate',
  { skip: !existsSync(openssl) },
  async (t) => {
    const dir = temp(t);
    const key = join(dir, 'key.pem'),
      cert = join(dir, 'cert.pem');
    execFileSync(
      openssl,
      [
        'req',
        '-new',
        '-newkey',
        'rsa:2048',
        '-x509',
        '-nodes',
        '-days',
        '1',
        '-keyout',
        key,
        '-out',
        cert,
        '-subj',
        '/CN=localhost',
        '-addext',
        'subjectAltName=IP:127.0.0.1',
      ],
      { windowsHide: true, stdio: 'ignore' },
    );
    const portCheck = http.createServer();
    portCheck.listen(0, '127.0.0.1');
    await once(portCheck, 'listening');
    const port = portCheck.address().port;
    await new Promise((resolve) => portCheck.close(resolve));
    const password = randomBytes(32).toString('hex');
    const tls = { host: '127.0.0.1', bind: '127.0.0.1', port, password, key, cert };
    const h = await startHost({ directory: dir, port: 0, config: { tls } });
    t.after(() => h.close());
    const request = (auth) =>
      new Promise((resolve, reject) => {
        https
          .get({ hostname: tls.host, port, ca: readFileSync(cert), auth }, (r) => {
            assert.ok(r.socket.authorized);
            r.resume();
            resolve(r.statusCode);
          })
          .on('error', reject);
      });
    assert.equal(await request(), 401);
    assert.equal(await request('goster:' + password), 200);
    const cookie = await new Promise((resolve, reject) =>
      https
        .get(
          {
            hostname: tls.host,
            port,
            ca: readFileSync(cert),
            auth: 'goster:' + password,
          },
          (r) => {
            r.resume();
            resolve(r.headers['set-cookie'][0].split(';')[0]);
          },
        )
        .once('error', reject),
    );
    assert.equal(
      (await fetch(h.origin + '/api/archive', { headers: { cookie, 'X-GosterMovies': '1' } })).status,
      401,
    );
    const remote = (path, body = '{"action":"pair"}') =>
      new Promise((resolve, reject) => {
        const req = https.request(
          {
            hostname: tls.host,
            port,
            path: '/api/' + path,
            ca: readFileSync(cert),
            auth: 'goster:' + password,
            method: 'POST',
            headers: {
              cookie,
              'X-GosterMovies': '1',
              Origin: 'https://' + tls.host + ':' + port,
              'Content-Type': 'application/json',
            },
          },
          (r) => {
            r.resume();
            resolve(r.statusCode);
          },
        );
        req.once('error', reject);
        req.end(body);
      });
    for (const path of ['devices', 'updates', 'sync-downloads']) assert.equal(await remote(path), 403);
    // A phone or tablet can read the shot notebook. Copying it to a folder is the PC's alone.
    assert.equal(await remote('shots', '{"action":"folder"}'), 200);
    assert.equal(await remote('shots', '{"action":"export"}'), 422);
  },
);
