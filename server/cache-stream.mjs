import http from 'node:http';
import https from 'node:https';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';

function fault(code, message) {
  return Object.assign(Error(message), { code });
}
const identityError = () =>
  fault('CACHE_IDENTITY', 'The source changed. Reopen it to validate the new version.');
const timeLimit = (signal, startup) =>
  AbortSignal.any([signal, AbortSignal.timeout(startup ? 45_000 : 18_000)]);

// Wikimedia names each file by the MD5 of its contents, without the quotes
// that the standard asks for. From that host alone the bare form is as good as
// a strong validator. It also asks clients to name themselves.
const WIKIMEDIA = 'upload.wikimedia.org';
const bare = (url, tag) => new URL(url).host === WIKIMEDIA && /^[0-9a-f]{32}$/.test(tag);

// A provider cannot redirect a range request, alter broker headers, or make us
// concatenate chunks from two HTTP representations. A strong ETag and URI are
// required for HTTP cache reuse. TorrServer uses the verified hash/file tuple.
function transfer(source, start, end, signal, validator, startup = false) {
  const url = new URL(source.url);
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.protocol === 'http:' && url.hostname !== '127.0.0.1')
  )
    throw fault('CACHE_URL', 'Invalid media origin.');
  const at = performance.now();
  return new Promise((resolve, reject) => {
    let connectMs = null;
    const req = (url.protocol === 'https:' ? https : http).get(
      url,
      {
        // A long run watches for silence itself instead of keeping to a time.
        signal: startup === null ? signal : timeLimit(signal, startup),
        headers: {
          ...(url.host === WIKIMEDIA ? { 'User-Agent': 'film-library/1.0' } : {}),
          ...source.headers,
          Range: 'bytes=' + start + '-' + end,
          'Accept-Encoding': 'identity',
          ...(validator?.startsWith('"') ? { 'If-Match': validator } : {}),
        },
      },
      (response) => resolve({ response, at, connectMs }),
    );
    req.on('socket', (socket) => {
      if (socket.connecting)
        socket.once(url.protocol === 'https:' ? 'secureConnect' : 'connect', () => {
          connectMs = performance.now() - at;
        });
    });
    req.once('error', reject);
  });
}
export async function validateOrigin(source, signal) {
  let response;
  try {
    ({ response } = await transfer(source, 0, 0, signal));
    const match = /^bytes 0-0\/(\d+)$/.exec(response.headers['content-range']);
    const total = Number(match?.[1]);
    const validator = response.headers.etag;
    if (
      response.statusCode === 206 &&
      Number.isSafeInteger(total) &&
      total > 0 &&
      typeof validator === 'string' &&
      (/^"[\x21\x23-\x7e]{1,512}"$/.test(validator) || bare(source.url, validator))
    )
      return { total, validator };
  } catch {
    signal.throwIfAborted();
  } finally {
    response?.destroy();
  }
}
export function directOnly(source, warning) {
  return {
    source,
    identity: null,
    status: () => ({ cacheable: false, warning, bytes: 0, complete: false }),
    describe() {},
    progress() {},
    ahead() {},
    async close() {},
    async prepare() {
      throw fault('CACHE_VALIDATOR', warning);
    },
  };
}
function rangeFor(range, total) {
  if (range == null) return [0, total - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, total - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end) return [start, end];
}
function contiguous(r, offset, probe) {
  const { block, total } = r.meta;
  if (r.bytes === total) return total - offset;
  let n = Math.floor(offset / block);
  let bytes = -(offset % block);
  while (r.chunks.has(n) || probe?.has(n)) {
    bytes += r.chunks.get(n)?.size ?? probe.get(n).length;
    n++;
  }
  return Math.max(0, bytes);
}
export class CacheLease {
  constructor(cache, r, upstream, validator, signal, { saved, check, toOffline }) {
    this.cache = cache;
    this.record = r;
    this.identity = r.meta.identity;
    this.upstream = upstream;
    this.validator = validator;
    this.saved = saved;
    // Most rejected sources only need a header and a few seek ranges. Keep
    // at most four blocks (8 MiB) per check, separate from committed bytes.
    this.probe = check ? new Map() : null;
    this.toOffline = check && toOffline;
    this.controller = new AbortController();
    this.signal = AbortSignal.any([this.controller.signal, signal]);
    this.path = '/' + randomBytes(24).toString('hex');
    this.server = http.createServer((req, res) => {
      if (req.url !== this.path || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end();
      this.serve(req, res).catch((error) => {
        if (!this.signal.aborted && error.name !== 'AbortError')
          this.errorCode = error.code || 'CACHE_DELIVERY';
        if (res.headersSent || res.destroyed) res.destroy();
        else res.writeHead(502).end();
      });
    });
    this.server.maxConnections = 8;
    this.pending = new Map();
    this.samples = [];
    this.position = 0;
    this.networkBytes = 0;
    this.hitBytes = 0;
  }
  async listen() {
    this.signal.throwIfAborted();
    this.server.listen(0, '127.0.0.1');
    await once(this.server, 'listening');
    this.signal.throwIfAborted();
    this.source = { url: 'http://127.0.0.1:' + this.server.address().port + this.path };
    this.signal.addEventListener('abort', () => this.close(), { once: true });
  }
  probePrefix() {
    if (this.probe) return contiguous(this.record, 0, this.probe);
  }
  describe({ duration, quality, transport, candidate }) {
    const { meta } = this.record;
    if (this.signal.aborted) return;
    if (Number.isFinite(duration) && duration > 0) meta.duration = duration;
    if (['720p', '1080p', '4k'].includes(quality)) meta.quality = quality;
    if (transport === 'prepare') {
      meta.preparedAt = Date.now();
      meta.fallback = candidate?.provider === 'RuTor';
    }
    // A live restart can reuse the normalized descriptor. Only meta is saved.
    if (candidate && !candidate.cacheId) this.record.candidate = candidate;
    this.native = transport === 'native';
    if (this.toOffline) meta.offline = true;
    this.cache.save(this.record);
    if (this.probe) return this.acceptProbe();
  }
  async acceptProbe() {
    this.signal.throwIfAborted();
    const pieces = this.probe;
    this.probe = null;
    // Use the same reservations, hashes and atomic writes as playback.
    // A late decoder read must not fetch the same piece during promotion.
    this.committing = Promise.allSettled([...pieces].map(([n, data]) =>
      this.cache.store(this.record, n, data, this.signal, !this.saved)));
    const results = await this.committing;
    this.committing = null;
    this.signal.throwIfAborted();
    const failed = results.find((item) => item.status === 'rejected');
    if (failed) throw failed.reason;
  }
  offset(position = this.position) {
    const { duration, total } = this.record.meta;
    if (!duration || !Number.isFinite(position)) return 0;
    return Math.min(total - 1, Math.max(0, Math.floor((total * position) / duration)));
  }
  progress(position) {
    if (this.signal.aborted || !Number.isFinite(position) || position < 0) return;
    this.position = position;
    const r = this.record,
      { meta } = r;
    if (meta.duration) meta.finished = position >= meta.duration * 0.97;
    // Native HLS consumes verified pieces internally. Mirror only a bounded
    // near-playhead window of the selected file through the same engine.
    if (!this.native || !this.upstream || !meta.duration || r.preparing || this.warming || this.filling || r.warning)
      return;
    const start = this.offset();
    const window = Math.min(24 * 1024 ** 2, Math.ceil((16 * meta.total) / meta.duration));
    this.warming = this.fill(start, Math.min(meta.total, start + window), false)
      .catch((error) => {
        if (!this.signal.aborted) this.errorCode = error.code || 'CACHE_DELIVERY';
      })
      .finally(() => {
        this.warming = null;
      });
  }
  ahead({ paused, buffer, position } = {}) {
    // A paused seek changes the cache target, never the watch history.
    if (Number.isFinite(position) && position >= 0) this.position = position;
    if (this.saved || !this.upstream || this.signal.aborted || this.cache.downloadMode === 'prepare') return;
    this.heartbeat = {
      at: performance.now(),
      paused: paused === true,
      buffer: Number.isFinite(buffer) ? buffer : 0,
    };
    if (!this.filling && !(this.retryAfter > this.heartbeat.at)) {
      this.filling = this.fillAhead()
        .catch(() => {
          // A speculative request cannot signal a playback failure.
          this.retryAfter = performance.now() + 30_000;
        })
        .finally(() => {
          this.filling = null;
        });
    }
    return this.filling;
  }
  // While an episode owns the successor worker, repair a short gap at
  // the playhead before handing bandwidth to the next file. Never start
  // a second full transfer in Prepare only mode. Yield to decoder reads.
  runway(position, seconds = 18) {
    if (Number.isFinite(position) && position >= 0) this.position = position;
    const r = this.record;
    if (this.saved || !this.upstream || this.signal.aborted || this.native ||
        this.warming || this.filling || r.warning ||
        this.cache.preparing || !r.meta.duration || r.bytes === r.meta.total ||
        this.retryAfter > performance.now()) return;
    const start = this.offset(), { block, duration, total } = r.meta;
    // Cap work per heartbeat. Higher bitrates may need more than one pass.
    const ready = contiguous(r, start);
    const end = Math.min(total, start + Math.ceil(seconds * total / duration), start + ready + 32 * 1024 ** 2);
    if (ready >= end - start) return;
    this.warming = (async () => {
      // Re-evaluate after the last in-flight decoder range. A pause may
      // send only one heartbeat before the tab is suspended.
      if (this.pending.size) await Promise.allSettled([...this.pending.values()]);
      for (let n = Math.floor(start / block); n * block < end; n++) {
        if (r.chunks.has(n)) continue;
        if (this.pending.size || this.cache.preparing || this.signal.aborted ||
            Math.abs(this.offset() - start) > 3 * block || r.warning ||
            this.cache.room(this.cache.length(r,n),false,r)) break;
        await this.piece(n);
      }
    })().catch(() => { this.retryAfter = performance.now() + 10000; })
      .finally(() => { this.warming = null; });
    return this.warming;
  }
  async fillAhead() {
    if (this.warming) await this.warming;
    const r = this.record;
    const { block, total, duration } = r.meta;
    if (!duration) return;
    const count = Math.ceil(total / block);
    let start, cursor;
    while (
      !this.signal.aborted &&
      this.cache.downloadMode !== 'prepare' &&
      !this.cache.preparing &&
      !this.pending.size &&
      !r.warning &&
      r.bytes < total
    ) {
      // Renewed by the six-second heartbeat. The player owns all foreground
      // reads, including when it needs an in-flight speculative block.
      const { at, paused, buffer } = this.heartbeat;
      const elapsed = (performance.now() - at) / 1000;
      if (elapsed > 10) return;
      if (!paused) {
        if (buffer - elapsed < 8) return;
        const last = this.samples.at(-1);
        if (last && last.size * 1000 < (1.25 * total * (last.end - last.at)) / duration) return;
      }
      const current = Math.floor(this.offset() / block);
      if (current !== start) start = cursor = current;
      while (cursor < start + count && r.chunks.has(cursor % count)) cursor++;
      if (cursor >= start + count) return;
      const n = cursor++ % count;
      if (this.cache.room(this.cache.length(r, n), false, r)) return;
      await this.piece(n);
      if (!r.chunks.has(n)) return;
    }
  }
  status() {
    const r = this.record,
      { total, duration, fileIndex } = r.meta;
    const ahead = contiguous(r, this.offset());
    const { samples } = this;
    // Adjacent ranges may be in flight together. Count active wall time
    // once, excluding pauses, rather than summing overlapping latencies.
    let until = 0,
      milliseconds = 0;
    for (const { at, end } of [...samples].sort((a, b) => a.at - b.at)) {
      milliseconds += Math.max(0, end - Math.max(at, until));
      until = Math.max(end, until);
    }
    const mbps =
      milliseconds > 0 ? (samples.reduce((sum, t) => sum + t.size, 0) * 0.008) / milliseconds : null;
    const jitterMs =
      samples.length > 1
        ? samples.slice(1).reduce((sum, t, i) => sum + Math.abs(t.first - samples[i].first), 0) /
          (samples.length - 1)
        : null;
    const waitSeconds =
      mbps > 0 && samples.length >= 2 && r.preparing && total <= this.cache.quota && !r.warning
        ? Math.ceil(((total - r.bytes) * 8) / 1e6 / mbps)
        : null;
    return {
      cacheable: true,
      bytes: r.bytes,
      total,
      complete: r.bytes === total,
      contiguous: contiguous(r, 0),
      runway: duration ? (ahead * duration) / total : null,
      preparing: r.preparing,
      fileIndex,
      mbps,
      connectMs: this.connectMs ?? null,
      firstByteMs: this.firstByteMs ?? null,
      jitterMs,
      waitSeconds,
      networkBytes: this.networkBytes,
      hitBytes: this.hitBytes,
      warning: r.warning || '',
      errorCode: this.errorCode,
    };
  }
  // A byte limit keeps only an opening window, for a title that may never be played.
  async prepare(position = 0, limit = Infinity) {
    this.signal.throwIfAborted();
    if (this.cache.preparing) throw fault('CACHE_BUSY', 'One preparation is already running.');
    this.cache.preparing = this;
    const r = this.record;
    r.preparing = true;
    r.warning = '';
    this.position = position;
    try {
      const start = this.offset();
      // For files larger than the quota keep the head and probing ranges,
      // then protect a partial window around the saved position.
      await this.fill(start, Math.min(r.meta.total, start + limit), true);
      if (start > 0 && !r.warning && limit === Infinity) await this.fill(0, start, true);
      this.signal.throwIfAborted();
    } finally {
      r.preparing = false;
      this.cache.preparing = null;
      this.cache.save(r);
    }
    return this.status();
  }
  async fill(start, end, preparing) {
    const r = this.record,
      { block } = r.meta;
    for (let n = Math.floor(start / block); n * block < end; n++) {
      this.signal.throwIfAborted();
      if (r.chunks.has(n)) continue;
      if (!preparing && (r.preparing || Math.abs(this.offset() - start) > block * 3)) return;
      const warning = this.cache.room(this.cache.length(r, n), !this.saved, r);
      if (warning) {
        this.cache.warn(r, warning);
        return;
      }
      // A long save rides out a dropped connection or a busy server. A file
      // that has changed is never retried.
      for (let tries = 0; ; tries++) {
        try {
          if (preparing && this.validator && r.meta.offline === true) await this.run(n, end);
          else await this.piece(n);
          break;
        } catch (error) {
          if (r.chunks.has(n)) break;
          const again = this.saved && preparing && tries < 5 && !/^CACHE_(?:IDENTITY|URL|FULL|DAMAGED)$/.test(error.code);
          if (!again || this.signal.aborted) throw error;
          await sleep(Math.min(120, error.retryAfter || 2 * 2 ** tries) * 1000, undefined, { signal: this.signal });
        }
      }
      if (!r.chunks.has(n)) return;
    }
  }
  // One request for a long stretch of a film that is being saved, stored block
  // by block. Public archives limit how often they are asked, not how much.
  async run(first, end) {
    const r = this.record, { block, total } = r.meta;
    let last = first;
    while (last - first < 127 && (last + 1) * block < end && !r.chunks.has(last + 1)) last++;
    const start = first * block, stop = last * block + this.cache.length(r, last) - 1;
    const quiet = new AbortController();
    const timer = setTimeout(() => quiet.abort(fault('CACHE_SHORT', 'The source went quiet.')), 30_000);
    let response;
    try {
      const sent = await transfer(this.upstream, start, stop, AbortSignal.any([this.signal, quiet.signal]), this.validator, null);
      response = sent.response;
      this.accept(response, start, stop);
      this.connectMs ??= sent.connectMs;
      let n = first, data = Buffer.allocUnsafe(this.cache.length(r, n)), cursor = 0, at = performance.now(), began;
      for await (const chunk of response) {
        timer.refresh();
        for (let from = 0; from < chunk.length; ) {
          if (n > last) throw identityError();
          began ??= performance.now() - at;
          const size = Math.min(chunk.length - from, data.length - cursor);
          chunk.copy(data, cursor, from, from + size);
          from += size;
          cursor += size;
          if (cursor < data.length) continue;
          this.networkBytes += cursor;
          this.samples.push({ at, end: performance.now(), first: began, size: cursor });
          if (this.samples.length > 12) this.samples.shift();
          await this.cache.store(r, n, data, this.signal, false);
          // No room is left. What has been saved stays.
          if (!r.chunks.has(n)) return;
          if (++n <= last) data = Buffer.allocUnsafe(this.cache.length(r, n));
          cursor = 0;
          at = performance.now();
          began = undefined;
        }
      }
      if (n <= last || !response.complete) throw fault('CACHE_SHORT', 'The source stopped before the end of a range.');
    } catch (error) {
      this.signal.throwIfAborted();
      throw quiet.signal.aborted ? quiet.signal.reason : error;
    } finally {
      clearTimeout(timer);
      response?.destroy();
    }
  }
  accept(response, start, end) {
    const { headers } = response;
    if (
      response.statusCode !== 206 ||
      headers['content-range'] !== 'bytes ' + start + '-' + end + '/' + this.record.meta.total ||
      (headers['content-encoding'] && headers['content-encoding'] !== 'identity') ||
      (headers['content-length'] != null && Number(headers['content-length']) !== end - start + 1) ||
      (this.validator && headers.etag !== this.validator)
    ) {
      if (
        response.statusCode === 412 ||
        (this.validator && response.statusCode === 200) ||
        (this.validator && headers.etag && headers.etag !== this.validator)
      )
        throw identityError();
      throw Object.assign(fault('CACHE_RANGE', 'The source returned an unexpected byte range.'), {
        retryAfter: [429, 503].includes(response.statusCode) ? Number(headers['retry-after']) || 20 : undefined,
      });
    }
  }
  async download(n) {
    const r = this.record;
    const size = this.cache.length(r, n);
    const start = n * r.meta.block;
    const end = start + size - 1;
    const source = this.upstream.connect ? await this.upstream.connect() : this.upstream;
    this.signal.throwIfAborted();
    const { response, at, connectMs } = await transfer(
      source,
      start,
      end,
      this.signal,
      this.validator,
      this.upstream.deepCheck && this.networkBytes === 0,
    );
    try {
      this.accept(response, start, end);
      const data = Buffer.allocUnsafe(size);
      let cursor = 0,
        first;
      for await (const chunk of response) {
        first ??= performance.now() - at;
        if (cursor + chunk.length > size) throw identityError();
        chunk.copy(data, cursor);
        cursor += chunk.length;
      }
      if (cursor !== size || !response.complete)
        throw fault('CACHE_SHORT', 'The source stopped before the end of a range.');
      this.networkBytes += size;
      this.connectMs ??= connectMs;
      this.firstByteMs ??= first;
      this.samples.push({ at, end: performance.now(), first, size });
      if (this.samples.length > 12) this.samples.shift();
      this.signal.throwIfAborted();
      if (this.probe) {
        if (this.probe.size < 4) this.probe.set(n, data);
      } else {
        await this.cache.store(r, n, data, this.signal, !this.saved);
      }
      return data;
    } finally {
      response.destroy();
    }
  }
  async load(n) {
    if (this.committing) await this.committing;
    const cached = this.probe?.get(n) ?? await this.cache.read(this.record, n);
    this.signal.throwIfAborted();
    if (cached) {
      this.hitBytes += cached.length;
      return cached;
    }
    if (!this.upstream) throw fault('CACHE_DAMAGED', 'A cached media block needs to be fetched again.');
    // A saved-title job also reads through the local gateway while probing.
    // Check space before fetching, then recheck at reservation after transfer.
    if (this.saved) {
      const warning = this.cache.room(this.cache.length(this.record, n), false, this.record, this.toOffline);
      if (warning) {
        this.cache.warn(this.record, warning);
        throw fault('CACHE_FULL', warning);
      }
    }
    try {
      return await this.download(n);
    } catch (error) {
      // Retry a torn response once on the SAME validated representation.
      // A decoder retry otherwise consumes a source switch and another probe.
      if (!this.record.meta.episode || this.saved || this.signal.aborted ||
          !['ECONNRESET', 'EPIPE', 'CACHE_SHORT', 'ERR_STREAM_PREMATURE_CLOSE'].includes(error.code)) throw error;
      await sleep(180, undefined, { signal: this.signal });
      return this.download(n);
    }
  }
  piece(n) {
    let pending = this.pending.get(n);
    if (!pending) {
      pending = this.load(n).finally(() => this.pending.delete(n));
      this.pending.set(n, pending);
    }
    return pending;
  }
  async serve(req, res) {
    const { total, block } = this.record.meta;
    const range = rangeFor(req.headers.range, total);
    if (!range) return res.writeHead(416, { 'Content-Range': 'bytes */' + total }).end();
    const [start, end] = range;
    const partial = req.headers.range != null;
    const headers = {
      'Content-Length': end - start + 1,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/octet-stream',
    };
    if (partial) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + total;
    if (req.method === 'HEAD') return res.writeHead(partial ? 206 : 200, headers).end();
    const cancel = new AbortController();
    res.once('close', () => cancel.abort());
    let next;
    for (let pos = start; pos <= end; ) {
      if (res.destroyed || this.signal.aborted) return;
      const n = Math.floor(pos / block);
      const current = next || this.piece(n);
      next = null;
      // Only overlap requested adjacent ranges of the same file. The lease
      // shares in-flight reads across FFmpeg, seek and playback consumers.
      if (
        this.pending.size < 2 &&
        (n + 1) * block <= end &&
        !this.record.chunks.has(n + 1) &&
        !this.record.warning &&
        !this.record.preparing
      ) {
        next = this.piece(n + 1);
        next.catch(() => {}); // The client may seek or disconnect first.
      }
      const data = await current;
      if (res.destroyed || this.signal.aborted) return;
      if (!res.headersSent) res.writeHead(partial ? 206 : 200, headers);
      const length = Math.min(end - pos + 1, data.length - (pos % block));
      if (!res.write(data.subarray(pos % block, (pos % block) + length)))
        await once(res, 'drain', { signal: cancel.signal });
      pos += length;
    }
    res.end();
  }
  close() {
    if (!this.closing)
      this.closing = Promise.resolve().then(async () => {
        this.controller.abort();
        this.server.close();
        this.server.closeAllConnections();
        await Promise.allSettled([...this.pending.values(), this.warming, this.filling, this.committing]);
        const r = this.record;
        if (!this.probe) this.cache.save(r);
        this.probe?.clear();
        r.pins--;
        this.cache.leases.delete(this);
        if (!r.bytes) this.cache.evict(r);
      });
    return this.closing;
  }
}
