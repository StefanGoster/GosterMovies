import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync, watch } from 'node:fs';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { Engine, cleanupEngines, engineSettings } from '../server/engine.mjs';
import { seed, sample } from './seed.mjs';

const root = join(import.meta.dirname, '..');
const runtime = join(root, '.runtime');
const sessions = join(runtime, 'engine-sessions');
const mib = 1024 ** 2;
const installed = process.platform === 'win32' && existsSync(join(runtime, 'EngineJob.exe'));
const pc = { skip: !installed && 'Install the Windows engine to run this test', timeout: 60000 };
const native = installed && existsSync(join(runtime, 'TorrServer-gst-windows-amd64.exe'));
const directories = (pid = process.pid) => readdirSync(sessions).filter((name) => name.startsWith(pid + '-'));
const terminated = (pid) => {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
    return true;
  }
};

test('strict memory limits, no automatic file saving or unsafe URL input', async () => {
  const settings = engineSettings(96, false);
  assert.equal(settings.UseDisk, false);
  assert.equal(settings.TorrentsSavePath, '');
  assert.equal(settings.PreloadCache, 0);
  assert.equal(settings.DisableUpload, true);
  assert.throws(() => new Engine({ cacheMiB: 129, memoryMiB: 256 }));
  assert.throws(() => new Engine({ memoryMiB: Infinity }));
  await assert.rejects(new Engine().open({ hash: 'https://127.0.0.1/' }));
  await assert.rejects(new Engine().open({ torrent: Buffer.from('untrusted') }));
  await assert.rejects(new Engine({ localOnly: true }).open({ hash: 'a'.repeat(40) }));
  await assert.rejects(
    new Engine({ localOnly: true, trackers: ['https://example.org/announce'] }).open({
      hash: 'a'.repeat(40),
    }),
  );
  await assert.rejects(new Engine({ trackers: ['file:///local'] }).open({ hash: 'a'.repeat(40) }));
});

test('missing and untrusted builds give distinct startup errors without running a replacement', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'gm-engine-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = join(folder, 'server', 'engine.mjs');
  await mkdir(join(folder, 'server'));
  await mkdir(join(folder, '.runtime'));
  await copyFile(join(root, 'server', 'engine.mjs'), file);
  await copyFile(join(root, 'server', 'torrent-input.mjs'), join(folder, 'server', 'torrent-input.mjs'));
  const { Engine: Isolated } = await import(pathToFileURL(file));
  const open = () => new Isolated({ gst: true, localOnly: true }).open({ torrent: Buffer.alloc(1) });
  await assert.rejects(open(), { code: 'ENGINE', engineReason: 'missing-binary', retryable: false });
  await writeFile(join(folder, '.runtime', 'TorrServer-gst-windows-amd64.exe'), 'fixture');
  await assert.rejects(open(), { code: 'ENGINE', engineReason: 'integrity', retryable: false });
});

test('an early anonymous reset does not consume the engine recovery attempt', pc, async (t) => {
  const torrent = await seed({ 'movie.mp4': Buffer.alloc(mib, 7) });
  const engine = new Engine({ localOnly: true });
  const real = globalThis.fetch;
  const probes = new Set();
  let reset = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/settings') && !options.headers?.Authorization) {
      probes.add(url);
      if (!reset) {
        reset = true;
        throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
      }
    }
    return real(url, options);
  });
  try {
    await engine.open(torrent);
    assert.equal(probes.size, 1);
    assert.deepEqual(engine.startup, { variant: 'standard', recoveredFrom: undefined });
  } finally {
    await engine.stop();
    torrent.close();
  }
  assert.deepEqual(directories(), []);
});

test('lost startup connection gets one fresh engine and plays the same source', pc, async (t) => {
  const torrent = await seed({ 'movie.mp4': Buffer.alloc(mib, 7) });
  const engine = new Engine({ gst: native, localOnly: true });
  const real = globalThis.fetch;
  const credentials = new Set();
  let ready = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/settings') && options.headers?.Authorization) {
      credentials.add(options.headers.Authorization);
      if (credentials.size === 1) throw new TypeError('fetch failed', { cause: { code: 'ECONNRESET' } });
    }
    return real(url, options);
  });
  try {
    await engine.open(torrent, undefined, () => ready++);
    assert.deepEqual(engine.startup, { variant: 'standard', recoveredFrom: 'loopback' });
    assert.equal(ready, 1);
    assert.equal(credentials.size, 2);
    assert.equal(directories().length, 1);
    const { url, headers } = engine.stream(1);
    const response = await fetch(url, {
      headers: { ...headers, Range: 'bytes=0-65535' },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(response.status, 206);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.alloc(65536, 7));
  } finally {
    await engine.stop();
    torrent.close();
  }
  assert.ok(terminated(engine.pid));
  assert.deepEqual(directories(), []);
});

test(
  'startup recovery remains bounded and cannot override authentication, settings or Stop',
  pc,
  async (t) => {
    const real = globalThis.fetch;
    const controller = new AbortController();
    let count, reason;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (url.endsWith('/settings') && options.headers?.Authorization) {
        count++;
        if (reason === 'settings') return Response.json({ UseDisk: true });
        if (reason === 'authentication') return new Response(null, { status: 401 });
        if (reason === 'cancel') controller.abort();
        return new Response(null, { status: 503 });
      }
      return real(url, options);
    });
    for (reason of ['loopback', 'authentication', 'settings', 'cancel']) {
      count = 0;
      const engine = new Engine({ localOnly: true });
      await assert.rejects(
        engine.open({ torrent: Buffer.alloc(1) }, controller.signal),
        reason === 'cancel'
          ? { name: 'AbortError' }
          : { code: 'ENGINE', engineReason: reason, retryable: reason === 'loopback' },
      );
      assert.equal(count, reason === 'loopback' ? 2 : 1);
      assert.ok(terminated(engine.pid));
      assert.deepEqual(directories(), []);
    }
  },
);

test('a locked retired session cannot block the next launch or erase a live session', pc, async () => {
  const torrent = await seed({ 'movie.mp4': Buffer.alloc(mib, 7) });
  const first = new Engine({ localOnly: true });
  const next = new Engine({ localOnly: true });
  let lock;
  try {
    await first.open(torrent);
    const [folder] = directories();
    // A Windows process holds a handle to its working directory until exit.
    lock = spawn(process.execPath, ['-e', 'process.stdin.resume(); process.stdout.write("ready")'], {
      cwd: join(sessions, folder),
      windowsHide: true,
    });
    await once(lock.stdout, 'data');
    await first.stop();
    assert.ok(terminated(first.pid));
    await next.open(torrent);
    const closed = once(lock, 'close');
    lock.stdin.end();
    await closed;
    lock = null;
    await cleanupEngines();
    assert.equal(directories().length, 1);
    assert.ok(!directories().includes(folder));
    assert.equal((await next.status()).pid, next.pid);
  } finally {
    lock?.stdin.end();
    await first.stop();
    await next.stop();
    torrent.close();
  }
  assert.deepEqual(directories(), []);
});

test('hash-only magnet resolves files by real BEP 9 metadata exchange before reading media', pc, async () => {
  const torrent = await seed(
    {
      'Series.S01E01.1080p.mkv': Buffer.alloc(4 * mib, 1),
      'Series.S01E02.1080p.mkv': Buffer.alloc(2 * mib, 2),
    },
    { metadata: true },
  );
  const engine = new Engine({ localOnly: true, trackers: [torrent.announce] });
  try {
    const files = await engine.open({ hash: torrent.hash }, AbortSignal.timeout(18000));
    assert.ok(torrent.stats().metadataBlocks > 0);
    assert.equal(torrent.stats().sent, 0);
    const episode = files.find((f) => f.name === 'Series.S01E02.1080p.mkv');
    assert.equal(episode.length, 2 * mib);
    const { url, headers } = engine.stream(episode.id);
    const r = await fetch(url, {
      headers: { ...headers, Range: 'bytes=0-65535' },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(r.status, 206);
    assert.deepEqual(Buffer.from(await r.arrayBuffer()), Buffer.alloc(65536, 2));
  } finally {
    await engine.stop();
    torrent.close();
  }
});

test(
  'TorrServer authenticates, streams bounded byte ranges, releases every peer and removes its config',
  pc,
  async () => {
    const engine = new Engine({ localOnly: true, cacheMiB: 16, memoryMiB: 256 });
    const movie = Buffer.alloc(128 * mib);
    for (let n = 0; n < 128; n++) movie[n * mib] = n;
    const torrent = await seed({ 'Z.mkv': movie, 'A.mkv': Buffer.alloc(1024, 22) });
    try {
      const files = await engine.open(torrent);
      assert.equal(files[1].name, 'Z.mkv');
      assert.throws(() => engine.stream(0));
      const { url, headers } = engine.stream(files[1].id);
      assert.equal(new URL(url).hostname, '127.0.0.1');
      const settings = await fetch(new URL('/settings', url), { method: 'POST', body: '{"action":"get"}' });
      assert.equal(settings.status, 401);
      assert.equal(torrent.stats().sent, 0);
      for (const n of [0, 127, 5, 118, 70, 76, 80, 1, 0]) {
        const offset = n * mib;
        const r = await fetch(url, {
          headers: { ...headers, Range: 'bytes=' + offset + '-' + (offset + mib - 1) },
          signal: AbortSignal.timeout(5000),
        });
        assert.equal(r.status, 206);
        assert.deepEqual(Buffer.from(await r.arrayBuffer()), movie.subarray(offset, offset + mib));
        await delay(100);
      }
      const { downloaded, loadedBytes } = await engine.status();
      assert.ok(downloaded > 16 * mib && downloaded < movie.length);
      // The cache may temporarily include in-flight pieces during eviction.
      assert.ok(loadedBytes < 32 * mib);
      assert.equal(directories().length, 1);
      assert.deepEqual(readdirSync(join(sessions, directories()[0])).sort(), [
        'accs.db',
        'config.db',
        'settings.json',
      ]);
    } finally {
      await Promise.all([engine.stop(), engine.stop()]);
      await delay(250);
      torrent.close();
    }
    assert.equal(torrent.stats().connections, 0);
    assert.ok(terminated(engine.pid));
    assert.deepEqual(directories(), []);
  },
);

function ffmpeg(bytes, options) {
  const result = spawnSync('ffmpeg', ['-v', 'error', '-nostdin', '-i', 'pipe:0', ...options, 'pipe:1'], {
    windowsHide: true,
    input: bytes,
    timeout: 10000,
  });
  assert.equal(result.status, 0, result.stderr?.toString());
  return result.stdout;
}

// Ignore framing metadata (AUD, parameter sets). Hash the encoded image
// slices, so decoding and re-encoding would not pass even with similar frames.
function packetHash(bytes) {
  return ffmpeg(bytes, [
    '-map',
    '0:v',
    '-frames:v',
    '1',
    '-c:v',
    'copy',
    '-bsf:v',
    'h264_mp4toannexb,filter_units=pass_types=1-5',
    '-f',
    'hash',
  ]).toString();
}

function tone(bytes) {
  const pcm = ffmpeg(bytes, [
    '-ss',
    '0.25',
    '-map',
    '0:a:0',
    '-t',
    '1',
    '-ac',
    '1',
    '-ar',
    '48000',
    '-f',
    's16le',
  ]);
  let count = 0;
  for (let i = 2; i < pcm.length; i += 2) if (pcm.readInt16LE(i - 2) < 0 && pcm.readInt16LE(i) >= 0) count++;
  return count;
}

test(
  'native HLS proves stream copy, seeks and changes real AC3 audio without a media file',
  {
    ...pc,
    skip: !native && 'Install with -IncludeGStreamer for native HLS tests',
  },
  async () => {
    const engine = new Engine({ localOnly: true, gst: true });
    const movie = await sample({ duration: 68 });
    const sourceHash = packetHash(movie);
    const torrent = await seed({ 'Episode.1080p.mkv': movie });
    await cleanupEngines();
    const touched = new Set();
    const watcher = watch(sessions, { recursive: true }, (_, name) => {
      if (name?.startsWith(process.pid + '-')) touched.add(name);
    });
    try {
      await engine.open(torrent);
      let previous;
      for (const [ordinal, language, hz] of [
        [1, 'en', 880],
        [0, 'fr', 440],
      ]) {
        const hls = await engine.hls(1, ordinal);
        assert.equal(hls.videoCodec, 'h264');
        assert.equal(hls.width, 1920);
        assert.equal(hls.height, 1080);
        assert.equal(hls.audioLanguage, language);
        assert.equal(hls.duration, 68);
        await assert.rejects(hls.segment('../settings'));
        if (previous) await assert.rejects(previous.segment('seg/0.m4s'));
        else {
          await delay(1200);
          assert.ok(torrent.stats().sent < movie.length, 'Probing should not pull the whole file');
        }
        const get = async (path) => Buffer.from(await (await hls.segment(path)).arrayBuffer());
        const init = await get('init.mp4');
        for (const n of [0, 14]) {
          const output = Buffer.concat([init, await get('seg/' + n + '.m4s')]);
          if (!n) assert.equal(packetHash(output), sourceHash);
          else assert.notEqual(packetHash(output), sourceHash);
          assert.ok(Math.abs(tone(output) - hz) < 5);
        }
        previous = hls;
      }
      const directory = join(sessions, directories()[0]);
      for (const name of readdirSync(directory, { recursive: true })) {
        const file = statSync(join(directory, name));
        if (file.isFile()) assert.ok(file.size < mib, 'Unexpectedly large session file ' + name);
      }
    } finally {
      await engine.stop();
      watcher.close();
      torrent.close();
    }
    assert.ok(touched.size);
    for (const name of touched) assert.doesNotMatch(name, /\.(?:mkv|mp4|ts|m4s|m3u8|torrent|part|tsc|vtt)$/i);
    assert.ok(terminated(engine.pid));
    assert.deepEqual(directories(), []);
  },
);

test(
  'Windows closes the engine job if the broker exits without Stop, then reaps abandoned state',
  pc,
  async () => {
    const script = [
      "import {Engine} from './server/engine.mjs'",
      "import {seed} from './test/seed.mjs'",
      "const torrent=await seed({'sample.mp4':Buffer.alloc(1024*1024)})",
      'const engine=new Engine({localOnly:true})',
      'await engine.open(torrent)',
      'const {url,headers}=engine.stream(1)',
      'await (await fetch(url,{headers})).arrayBuffer()',
      'process.stdout.write(String(engine.pid),()=>process.exit(0))',
    ].join('\n');
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      windowsHide: true,
      cwd: root,
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(run.status, 0, run.stderr);
    const pid = Number(run.stdout);
    assert.ok(Number.isInteger(pid) && pid > 0);
    for (let tries = 0; tries < 30 && !terminated(pid); tries++) await delay(100);
    assert.ok(terminated(pid));
    await cleanupEngines();
    assert.deepEqual(directories(run.pid), []);
  },
);
