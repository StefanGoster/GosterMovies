import { spawn } from 'node:child_process';
import { forEngine } from './torrent-input.mjs';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, open, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const runtime = join(import.meta.dirname, '..', '.runtime');
const sessions = join(runtime, 'engine-sessions');
const loopback = '127.0.0.1';
const MiB = 1024 ** 2;
export const SHORTLIST = 6;
const gstSettings = {
  MaxTasks: 1,
  SegmentSeconds: 4,
  SegmentDiff: 3,
  InactiveMinutes: 2,
  Subtitles: false,
  TranscodeH264: false,
  TranscodeH265: false,
  TranscodeAV1: false,
  TranscodeVP9: false,
  TranscodeVP8: false,
  TranscodeAVI: false,
  HDRToSDR: false,
  HardwareAcceleration: false,
  UseGPU: false,
};

// Keep diagnostics to a closed set of reasons. A raw exception can contain
// credentials, a user's profile path, or part of an upstream response.
function startupError(engineReason, retryable = false) {
  return Object.assign(Error('Local engine startup failed'), { code: 'ENGINE', engineReason, retryable });
}

function startupFailure(error, deadline) {
  if (error.code === 'ENGINE') return error;
  if (deadline.aborted || error.name === 'TimeoutError') return startupError('startup-timeout', true);
  const code = error.cause?.code ?? error.code;
  if (code === 'ENOENT') return startupError('missing-guard');
  if (code === 'EACCES' || code === 'EPERM') return startupError('permissions');
  if (code === 'EBUSY' || code === 'EAGAIN') return startupError('busy', true);
  if (['EADDRINUSE', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'UND_ERR_SOCKET'].includes(code))
    return startupError('loopback', true);
  if (error instanceof SyntaxError) return startupError('settings');
  return startupError('launch');
}

async function verifyBinary(gst, signal) {
  const file = gst ? 'TorrServer-gst-windows-amd64.exe' : 'TorrServer-windows-amd64.exe';
  const pin = gst
    ? '608998b91c8e726987ea799d8b943c8c0a2092a83ee7674e5a2484b1a9e2ae82'
    : 'aaedd084184a25356f2c2b8aaaff411a3106f63919c8ff3203dd4b52a12b3d74';
  // Recheck every launch without retaining a second ~95 MiB allocation
  // whenever the broker tries another source.
  const hash = createHash('sha256');
  const bytes = Buffer.allocUnsafe(512 * 1024);
  const handle = await open(join(runtime, file), 'r').catch((error) => {
    if (error.code === 'ENOENT') throw startupError('missing-binary', gst);
    throw error;
  });
  try {
    for (;;) {
      signal.throwIfAborted();
      const { bytesRead } = await handle.read(bytes);
      if (!bytesRead) break;
      hash.update(bytes.subarray(0, bytesRead));
    }
  } finally {
    await handle.close();
  }
  if (hash.digest('hex') !== pin) throw startupError('integrity');
}

async function freePort() {
  const srv = createServer();
  srv.listen(0, loopback);
  await once(srv, 'listening');
  const { port } = srv.address();
  await new Promise((resolve) => srv.close(resolve));
  return port;
}

function bounds(n, min, max) {
  if (!Number.isInteger(n) || n < min || n > max) throw Error('Invalid engine memory budget');
  return n;
}

// Only reap a session after its original broker has exited or its own Job
// has closed. Never infer ownership from a folder's age.
const retired = new Set();
export async function cleanupEngines() {
  await mkdir(sessions, { recursive: true });
  for (const entry of await readdir(sessions, { withFileTypes: true })) {
    const match = /^(\d+)-[a-f\d]{32}$/.exec(entry.name);
    if (!entry.isDirectory() || !match) continue;
    if (!retired.has(entry.name)) {
      try {
        process.kill(Number(match[1]), 0);
        continue;
      } catch (error) {
        if (error.code !== 'ESRCH') continue;
      }
    }
    await removeSession(entry.name);
  }
}
async function removeSession(name, justClosed = false) {
  if (!/^\d+-[a-f\d]{32}$/.test(name)) throw Error('Unexpected session directory');
  try {
    await rm(join(sessions, name), { recursive: true, force: true, maxRetries: justClosed ? 1 : 0 });
    retired.delete(name);
  } catch (error) {
    // Windows may still hold a file handle. Defer cleanup instead of
    // replacing the playback failure or blocking subsequent launches.
    if (!['EBUSY', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
    if (justClosed) {
      retired.add(name);
      setTimeout(() => {
        if (retired.has(name)) removeSession(name).catch(() => {});
      }, 2000).unref();
    }
  }
}

export function engineSettings(cacheMiB, localOnly) {
  return {
    UseDisk: false,
    TorrentsSavePath: '',
    RemoveCacheOnDrop: true,
    CacheSize: cacheMiB * MiB,
    ReaderReadAHead: 25,
    PreloadCache: 0,
    TorrentDisconnectTimeout: 120,
    ResponsiveMode: false,
    StoreSettingsInJson: true,
    TrackTimecode: false,
    ConnectionsLimit: 24,
    RetrackersMode: 0,
    DisableDHT: localOnly,
    DisablePEX: localOnly,
    DisableUpload: true,
    DisableUTP: localOnly,
    EnableIPv6: false,
    DisableUPNP: true,
    EnableLPD: false,
    EnableDLNA: false,
    EnableBonjour: false,
    EnableRutorSearch: false,
    EnableTorznabSearch: false,
    EnableDebug: false,
  };
}

function magnet(hash, trackers, local) {
  if (typeof hash !== 'string' || !/^[0-9a-f]{40}$/i.test(hash)) throw Error('Invalid torrent hash');
  if (!Array.isArray(trackers) || trackers.length > 16 || (local && trackers.length !== 1))
    throw Error('Invalid configured trackers');
  let result = 'magnet:?xt=urn:btih:' + hash;
  for (const tracker of trackers) {
    const u = new URL(tracker);
    const allowed = local
      ? /^http:\/\/127\.0\.0\.1:\d+\/announce\/[a-f\d]{40}$/.test(u.href)
      : ['https:', 'udp:'].includes(u.protocol);
    if (!allowed || u.username || u.password || u.hash) throw Error('Invalid configured tracker');
    result += '&tr=' + encodeURIComponent(u.href);
  }
  return result;
}

// MatriX.152 sorts by path and assigns one-based IDs. Stremio's fileIdx
// uses a different ordering and is never used to select a stream.
function filesFor(result) {
  return result.file_stats
    .filter(
      (f) =>
        Number.isSafeInteger(f?.id) &&
        f.id > 0 &&
        typeof f.path === 'string' &&
        Number.isSafeInteger(f.length) &&
        f.length > 0,
    )
    .map(({ id, path, length }) => ({ id, index: id, path, name: basename(path), length, size: length }));
}

export class Engine {
  #job;
  #closed;
  #starting;
  #generation = 0;
  #controller = new AbortController();
  #closing;
  #origin;
  #headers;
  #session;
  #hash;
  #files;
  #local;
  #gst;
  #trackers;
  #settings;
  #budget;
  pid;
  startup;

  constructor({ cacheMiB = 96, memoryMiB = 512, localOnly = false, trackers = [], gst = false } = {}) {
    this.#local = localOnly === true;
    this.#gst = gst === true;
    this.#budget = bounds(memoryMiB, 256, 2048);
    this.#settings = engineSettings(bounds(cacheMiB, 16, Math.min(512, memoryMiB / 2)), this.#local);
    this.#trackers = trackers;
  }

  async #request(endpoint, body, signal = this.#controller.signal, limit) {
    const form = body instanceof FormData;
    const response = await fetch(this.#origin + endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
      headers: form ? this.#headers : { ...this.#headers, 'Content-Type': 'application/json' },
      body: form ? body : JSON.stringify(body),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (endpoint === '/settings')
        throw response.status >= 500 ? startupError('loopback', true) : startupError('authentication');
      throw Error('TorrServer returned HTTP ' + response.status);
    }
    let value;
    if (limit && response.body) {
      // A batch response includes peer-supplied names and paths. Bound the
      // decoded bytes before building a combined JSON string.
      const parts = [];
      let size = 0;
      for await (const chunk of response.body) {
        if ((size += chunk.byteLength) > limit) throw startupError('shortlist', true);
        parts.push(chunk);
      }
      value = Buffer.concat(parts, size).toString('utf8');
    } else value = await response.text();
    return value ? JSON.parse(value) : null;
  }

  async #start(signal) {
    // A transient worker failure is not a failed source. Retry that same
    // source once with a fresh Job, credentials, port and the pinned standard
    // build. Non-native streams can still use the FFmpeg bridge.
    let recoveredFrom;
    for (;;) {
      signal.throwIfAborted();
      const deadline = AbortSignal.timeout(5000);
      try {
        await this.#launch(AbortSignal.any([signal, deadline]));
        this.startup = { variant: this.#gst ? 'gst' : 'standard', recoveredFrom };
        return;
      } catch (error) {
        signal.throwIfAborted();
        const failure = startupFailure(error, deadline);
        if (!failure.retryable || recoveredFrom) throw failure;
        await this.#release();
        recoveredFrom = failure.engineReason;
        this.#gst = false;
      }
    }
  }

  async #launch(signal) {
    await verifyBinary(this.#gst, signal);
    await cleanupEngines();
    const port = await freePort();
    signal.throwIfAborted();
    this.#origin = 'http://' + loopback + ':' + port;
    const session = process.pid + '-' + randomBytes(16).toString('hex');
    const cwd = join(sessions, session);
    await mkdir(cwd);
    this.#session = session;
    const key = randomBytes(32).toString('hex');
    this.#headers = { Authorization: 'Basic ' + Buffer.from('broker:' + key).toString('base64') };
    await writeFile(join(cwd, 'accs.db'), JSON.stringify({ broker: key }), { flag: 'wx', mode: 0o600 });
    await writeFile(
      join(cwd, 'settings.json'),
      JSON.stringify({
        BitTorr: this.#settings,
        gstreamer: gstSettings,
      }),
      { flag: 'wx', mode: 0o600 },
    );
    signal.throwIfAborted();
    const env = {
      SystemRoot: process.env.SystemRoot,
      PATH: process.env.PATH,
      TEMP: cwd,
      TMP: cwd,
      LOCALAPPDATA: this.#gst ? join(runtime, 'gst-libs') : cwd,
      APPDATA: cwd,
      USERPROFILE: cwd,
      GOMEMLIMIT: Math.floor(this.#budget * 0.65) + 'MiB',
      // Suppress the engine's startup HTTP tracker-list refresh during isolated testing.
      ...(this.#local && { HTTPS_PROXY: 'http://127.0.0.1:1', NO_PROXY: '127.0.0.1,localhost' }),
    };
    const job = (this.#job = spawn(
      join(runtime, 'EngineJob.exe'),
      [String(port), String(this.#budget), this.#local ? 'local' : 'normal', this.#gst ? 'gst' : 'std'],
      { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] },
    ));
    this.#closed = new Promise((resolve) => job.once('close', resolve));
    job.on('error', () => {}); // late errors after shutdown
    job.stdin?.on('error', () => {});
    await once(job, 'spawn');
    job.stdout.once('data', (chunk) => {
      this.pid = Number(chunk.toString().trim());
    });
    // The first GStreamer launch unpacks its libraries and builds the registry.
    for (;;) {
      signal.throwIfAborted();
      if (job.exitCode !== null || job.signalCode !== null) {
        if ([2, 3, 4, 5].includes(job.exitCode)) throw startupError('guard');
        throw startupError('worker-exited', true);
      }
      let probing = true;
      try {
        const check = await fetch(this.#origin + '/settings', {
          method: 'POST',
          body: '{"action":"get"}',
          redirect: 'error',
          signal,
        });
        probing = false;
        await check.body?.cancel();
        if (check.status !== 401) throw startupError('authentication');
        const active = await this.#request('/settings', { action: 'get' }, signal);
        if (Object.entries(this.#settings).some(([key, value]) => active?.[key] !== value))
          throw startupError('settings');
        return;
      } catch (error) {
        // Windows can reset the first anonymous probe while the listener
        // starts. Poll that same worker within its existing startup deadline.
        // Once it responds, preserve the authentication and retry boundaries.
        const code = error.cause?.code;
        if (code !== 'ECONNREFUSED' && !(probing && ['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET'].includes(code)))
          throw error;
      }
      await delay(100, undefined, { signal });
    }
  }

  async open({ hash, torrent, info }, externalSignal, ready = () => {}, metadataMs = 30000) {
    if (this.#starting || this.#closing) throw Error('Engine has already been used');
    if (!Number.isSafeInteger(metadataMs) || metadataMs < 250 || metadataMs > 60000)
      throw Error('Invalid metadata timeout');
    const signal = AbortSignal.any([
      this.#controller.signal,
      AbortSignal.timeout(metadataMs + 10000),
      ...(externalSignal ? [externalSignal] : []),
    ]);
    try {
      let link;
      if (torrent) {
        // Only the local test harness supplies trusted in-memory metainfo.
        if (!this.#local || !Buffer.isBuffer(torrent) || torrent.length > 2 * MiB)
          throw Error('Unsupported torrent input');
      } else {
        link = magnet(hash, this.#trackers, this.#local);
        if (info) torrent = forEngine(info, hash, this.#trackers);
      }
      this.#starting = this.#start(signal);
      await this.#starting;
      signal.throwIfAborted();
      ready();
      let result;
      const watch = AbortSignal.any([signal, AbortSignal.timeout(metadataMs)]);
      if (torrent) {
        const body = new FormData();
        body.set('file', new Blob([torrent]), 'video.torrent');
        result = await this.#request('/torrent/upload', body, watch, 8 * MiB);
      } else {
        result = await this.#request(
          '/torrents',
          {
            action: 'add',
            link,
            save_to_db: false,
          },
          watch,
          8 * MiB,
        );
      }
      if (!/^[0-9a-f]{40}$/i.test(result?.hash) || (hash && result.hash !== hash.toLowerCase()))
        throw Error('TorrServer returned unexpected metadata');
      this.#hash = result.hash;
      while (!result?.file_stats?.length) {
        await delay(200, undefined, { signal: watch });
        result = await this.#request('/torrents', { action: 'get', hash: this.#hash }, watch, 8 * MiB);
      }
      this.#files = filesFor(result);
      if (!this.#files.length) throw Error('No usable files in torrent');
      return this.#files;
    } catch (error) {
      await this.stop();
      throw error;
    }
  }

  // Check a short ranked list of *hashes only* in the same guarded process.
  // File lists arrive slowly and unevenly on live swarms, so one launch races up to six.
  // No preloading or media reads. The broker validates each file list before
  // selection. A lower-ranked result gives better choices a brief head start.
  async openMany(entries, externalSignal, ready, accept, metadataMs = 8000) {
    if (this.#starting || this.#closing) throw Error('Engine has already been used');
    if (
      !Array.isArray(entries) ||
      entries.length < 2 ||
      entries.length > SHORTLIST ||
      !Number.isSafeInteger(metadataMs) ||
      metadataMs < 250 ||
      metadataMs > 60000 ||
      typeof ready !== 'function' ||
      typeof accept !== 'function'
    )
      throw Error('Invalid metadata shortlist');
    const links = Array.from(entries, ({ hash, torrent }, index) => {
      if (torrent != null) throw Error('Unsupported torrent input');
      // The isolated test peers each run a separate private loopback tracker.
      const trackers =
        this.#local && this.#trackers.length === entries.length ? [this.#trackers[index]] : this.#trackers;
      return magnet(hash, trackers, this.#local);
    });
    const hashes = entries.map(({ hash }) => hash.toLowerCase());
    if (new Set(hashes).size !== entries.length) throw Error('Duplicate torrent hash');
    const signal = AbortSignal.any([this.#controller.signal, ...(externalSignal ? [externalSignal] : [])]);
    try {
      this.#starting = this.#start(signal);
      await this.#starting;
      signal.throwIfAborted();
      ready();
      const deadline = performance.now() + metadataMs;
      const watch = AbortSignal.any([signal, AbortSignal.timeout(metadataMs)]);
      const poll = (body) => this.#request('/torrents', body, watch, 8 * MiB);
      // Wait for every add to finish before any drop. On an ambiguous
      // control response the entire Job must stop, including late adds.
      let rows = await Promise.all(links.map((link) => poll({ action: 'add', link, save_to_db: false })));
      if (rows.some((row, i) => row?.hash !== hashes[i])) throw startupError('shortlist', true);
      const waiting = new Set(hashes.keys());
      const rejected = [];
      let index = null, files = null, grace = Infinity;
      while (waiting.size) {
        signal.throwIfAborted();
        for (const n of waiting) {
          const row = rows.find((r) => r.hash === hashes[n]);
          if (!Array.isArray(row?.file_stats) || !row.file_stats.length) continue;
          waiting.delete(n);
          const list = filesFor(row);
          try {
            if (!list.length || accept(n, list) === false) throw Error('No eligible file');
            if (index === null || n < index) {
              index = n;
              files = list;
              grace = Math.min(grace, performance.now() + 450);
            }
          } catch (error) {
            const entry = { index: n, code: 'FILE' };
            if (Number.isSafeInteger(error?.matches)) entry.matches = error.matches;
            rejected.push(entry);
          }
        }
        if (!waiting.size || (index !== null && ![...waiting].some((n) => n < index))) break;
        const remaining = Math.min(deadline, grace) - performance.now();
        if (remaining <= 0) break;
        await delay(Math.min(150, Math.ceil(remaining)), undefined, { signal });
        if (watch.aborted || performance.now() >= deadline) break;
        try {
          rows = await poll({ action: 'list' });
        } catch (error) {
          if (signal.aborted || !watch.aborted) throw error;
          break;
        }
      }
      signal.throwIfAborted();
      if (index === null || watch.aborted || performance.now() >= deadline) {
        for (const n of waiting) rejected.push({ index: n, code: 'METADATA' });
      }
      const pending = [...hashes.keys()].filter(
        (n) => n !== index && !rejected.some((entry) => entry.index === n),
      );
      if (index === null) {
        await this.stop();
      } else {
        // In MatriX.152 "rem" can leave a live swarm. "drop" disconnects
        // it. Verify the active list before making any stream URL available.
        const cleanup = AbortSignal.any([signal, AbortSignal.timeout(1200)]);
        const send = (body) => this.#request('/torrents', body, cleanup, 8 * MiB);
        await Promise.all(
          hashes.filter((_, n) => n !== index).map((hash) => send({ action: 'drop', hash })),
        );
        const active = await send({ action: 'list' });
        if (active?.length !== 1 || active[0]?.hash !== hashes[index]) throw startupError('shortlist', true);
        signal.throwIfAborted();
        this.#hash = hashes[index];
        this.#files = files;
      }
      return { index, files, rejected, pending };
    } catch (error) {
      const failure = signal.aborted
        ? signal.reason
        : error.code === 'ENGINE'
          ? error
          : startupError('shortlist', true);
      await this.stop();
      throw failure;
    }
  }

  async status() {
    const s = await this.#request('/torrents', { action: 'get', hash: this.#hash });
    return {
      pid: this.pid,
      cacheBytes: this.#settings.CacheSize,
      memoryMiB: this.#budget,
      loadedBytes: s.loaded_size || 0,
      downloaded: s.bytes_read_data || 0,
      speed: s.download_speed ?? null,
      peers: s.active_peers ?? null,
    };
  }

  stream(index) {
    if (this.#closing || !this.#files?.some((f) => f.id === index)) throw Error('Unknown stream file');
    return {
      url: this.#origin + '/stream?link=' + this.#hash + '&index=' + index + '&play',
      headers: { ...this.#headers },
    };
  }

  async #get(path, signal) {
    const response = await fetch(this.#origin + path, {
      redirect: 'error',
      headers: this.#headers,
      signal: AbortSignal.any([
        this.#controller.signal,
        AbortSignal.timeout(20000),
        ...(signal ? [signal] : []),
      ]),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw Error('Native HLS unavailable (HTTP ' + response.status + ')');
    }
    return response;
  }

  // Native HLS is one video and one audio stream. A new selection invalidates
  // the previous segment reader. Do not forward the engine's admin URLs.
  async hls(index, audio = 0, signal) {
    if (!this.#gst || !this.#files?.some((f) => f.id === index) || !Number.isSafeInteger(audio))
      throw Error('Native HLS unavailable');
    const { built_in, config } = await (await this.#get('/gst/settings', signal)).json();
    if (!built_in || !config || Object.entries(gstSettings).some(([k, v]) => config[k] !== v))
      throw Error('Unexpected GStreamer configuration');
    const base = '/gst/' + this.#hash + '/';
    const probe = await (await this.#get(base + 'probe?index=' + index, signal)).json();
    const videos = probe.Tracks.filter((t) => t.Type === 'video');
    const track = probe.Tracks.find((t) => t.Type === 'audio' && t.Index === audio);
    if (videos.length !== 1 || !track || !(probe.DurationNS > 0))
      throw Error('Native track selection unavailable');
    const { Width: width, Height: height, CapsName } = videos[0];
    const videoCodec = {
      'video/x-h264': 'h264',
      'video/x-h265': 'hevc',
      'video/x-av1': 'av1',
      'video/x-vp9': 'vp9',
    }[CapsName];
    if (!videoCodec) throw Error('Native video stream copy unavailable');
    const generation = ++this.#generation;
    const master = await (
      await this.#get(base + 'master.m3u8?index=' + index + '&audio=' + audio, signal)
    ).text();
    if (!master.includes('RESOLUTION=' + width + 'x' + height + ','))
      throw Error('Unexpected native output size');
    const playlist = await (await this.#get(base + 'video.m3u8?audio=' + audio, signal)).text();
    const init = 'init.mp4?audio=' + audio;
    const lines = playlist.trim().split(/\r?\n/);
    const segments = new Set(lines.filter((line) => line && !line.startsWith('#')));
    if (
      lines[0] !== '#EXTM3U' ||
      lines.at(-1) !== '#EXT-X-ENDLIST' ||
      !segments.size ||
      !lines.includes('#EXT-X-MAP:URI="' + init + '"') ||
      lines.some((line) => line.includes('URI=') && line !== '#EXT-X-MAP:URI="' + init + '"') ||
      [...segments].some((path) => !/^seg\/\d+\.m4s$/.test(path))
    )
      throw Error('Unexpected native playlist');
    const segment = async (path, requestSignal) => {
      if (generation !== this.#generation) throw Error('Expired native audio selection');
      if (path === 'init.mp4') path = init;
      if (path !== init && !segments.has(path)) throw Error('Unknown segment');
      return this.#get(base + path, requestSignal);
    };
    return {
      playlist,
      segment,
      width,
      height,
      videoCodec,
      audioLanguage: track.Language,
      duration: probe.DurationNS / 1e9,
    };
  }

  stop() {
    this.#controller.abort();
    return (this.#closing ??= this.#finish());
  }

  async #finish() {
    await this.#starting?.catch(() => {});
    await this.#release();
  }

  async #release() {
    if (this.#job) {
      if (this.#hash) {
        await this.#request('/torrents', { action: 'rem', hash: this.#hash }, AbortSignal.timeout(500)).catch(
          () => {},
        );
      }
      this.#job.stdin?.end();
      const kill = setTimeout(() => this.#job.kill(), 1500);
      await this.#closed;
      clearTimeout(kill);
      this.#job = null;
    }
    this.#headers = null;
    if (this.#session) await removeSession(this.#session, true);
    this.#session = null;
  }
}
