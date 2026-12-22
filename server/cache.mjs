/*
 * MatriX.152's DiskPiece.Release() unlinks the piece, its CacheSize is a
 * per-torrent setting, and RemoveCacheOnDrop does not provide global ownership,
 * quota or selected-file restart validation. Keep TorrServer in verified-reader
 * mode and retain only the byte ranges of the selected file in this directory.
 * https://github.com/YouROK/TorrServer/tree/MatriX.152/server/torr/storage/torrstor
 */
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statfsSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve, win32 } from 'node:path';
import { CacheLease, validateOrigin, directOnly } from './cache-stream.mjs';

export const CACHE_QUOTA = 90_000_000_000;
// Films saved for a day without a network have their own space. Streaming
// never clears them, and saving them never clears what streaming kept.
export const OFFLINE_QUOTA = 20_000_000_000;
const BLOCK = 2 * 1024 ** 2;
const FLOOR = 2 * 1024 ** 3;
const DOWNLOAD_MODES = new Set(['prepare', 'current', 'saved']);
export const DATA_ALLOWANCE = 10_000_000_000;

// Leave headroom for the private archive on the same drive. Count regular
// private files and updater snapshots, never follow links or scan media.
// This is a soft allowance: an archive can outgrow it without being deleted.
export function privateStorage(directory) {
  let used = 0;
  function scan(folder, depth) {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isFile()) used += lstatSync(path).size;
      else if (entry.isDirectory() && (depth === 0 ? entry.name === 'update-backups' : depth < 2))
        scan(path, depth + 1);
    }
  }
  try {
    scan(directory, 0);
  } catch {
    return { used: null, allowance: DATA_ALLOWANCE, remaining: DATA_ALLOWANCE };
  }
  return { used, allowance: DATA_ALLOWANCE, remaining: Math.max(0, DATA_ALLOWANCE - used) };
}
const DAY = 86_400_000;
const sha = (data) => createHash('sha256').update(data).digest('hex');
const fingerprint = (data) => sha(JSON.stringify(data));
const torrentRef = (candidate, file) =>
  fingerprint(['torrent', candidate.infoHash.toLowerCase(), file.id, file.path, file.length]);
const validated = Symbol('verified partial cache entry');
const validSize = (n) => Number.isSafeInteger(n) && n > 0;
const resource = (media) => [media.id, media.season ?? null, media.episode ?? null, media.imdb ?? null];
const idFor = (rec) => fingerprint([resource(rec), rec.reference, rec.fileIndex, rec.total, rec.block]);
const safe = (path) => {
  const st = lstatSync(path);
  if (!st.isFile() || st.nlink !== 1) throw Error('Unsafe cache file');
  return st;
};
function json(path) {
  if (safe(path).size > 8192) throw Error('Invalid cache record');
  return JSON.parse(readFileSync(path, 'utf8'));
}
// Only the installed host can select an existing, explicitly provisioned
// cache. A damaged setting must never silently turn the old writer back on.
const ownerId = (s) => typeof s === 'string' && /^[a-f0-9]{24}$/.test(s);
export function cacheLocation(directory, local, platform = process.platform) {
  if (!local) return { cacheDirectory: join(directory, 'test-cache') };
  const settings = join(directory, 'cache-drive.json');
  const disabled = { cacheUnavailable: 'Check the PC cache drive setting. Streaming without saving.' };
  try {
    if (!lstatSync(settings, { throwIfNoEntry: false }))
      return { cacheDirectory: join(homedir(), 'GosterMovies-Cache') };
    const { drive, owner } = json(settings);
    if (platform !== 'win32' || typeof drive !== 'string' || !/^[D-Z]$/.test(drive) || !ownerId(owner))
      return disabled;
    return { cacheDirectory: win32.join(drive + ':\\', 'GosterMovies-Cache'), cacheOwner: owner };
  } catch {
    return disabled;
  }
}
// A PID can already belong to another process after a reboot. If the
// process is newer than the lock, it cannot be the original writer.
// Unknown creation times always leave the lock in place.
function writerGone(pid, mtimeMs) {
  try {
    process.kill(pid, 0);
  } catch (error) {
    if (error.code === 'ESRCH') return true;
    if (error.code !== 'EPERM') return false;
  }
  const margin = 2000;
  if (pid === process.pid) return performance.timeOrigin > mtimeMs + margin;
  if (process.platform !== 'win32') return false;
  try {
    const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const started = Number(execFileSync(shell, [
      '-NoProfile', '-NonInteractive', '-Command',
      "$ErrorActionPreference='Stop'; $p = Get-Process -Id $env:GM_CACHE_PID; ([DateTimeOffset]$p.StartTime).ToUnixTimeMilliseconds()",
    ], {
      windowsHide: true, timeout: 4500, encoding: 'utf8', stdio: ['ignore','pipe','ignore'],
      env: { ...process.env, GM_CACHE_PID: String(pid) },
    }).trim());
    return Number.isSafeInteger(started) && started > mtimeMs + margin;
  } catch {
    return false;
  }
}
function record(meta) {
  return { meta, chunks: new Map(), pins: 0, bytes: 0, preparing: false, writing: new Set() };
}
function isComplete(r) {
  return r.bytes === r.meta.total;
}
function overview(r) {
  const { id, season, episode, key, quality, cut, total, updatedAt, block, fileIndex } = r.meta;
  let contiguous = 0;
  for (let n = 0; r.chunks.has(n); n++) contiguous += r.chunks.get(n).size;
  return {
    id,
    season,
    episode,
    key,
    quality,
    cut,
    bytes: r.bytes,
    total,
    complete: isComplete(r),
    pinned: r.pins > 0,
    preparing: r.preparing,
    prepared: validSize(r.meta.preparedAt),
    offline: r.meta.offline === true,
    contiguous,
    updatedAt,
    fileIndex,
  };
}
function remove(path) {
  try {
    safe(path);
    unlinkSync(path);
    return true;
  } catch (error) {
    return error.code === 'ENOENT';
  }
}
function atomic(path, data) {
  const tmp = path + '.part';
  writeFileSync(tmp, JSON.stringify(data), { flag: 'wx', mode: 0o600 });
  try {
    if (existsSync(path)) safe(path);
    renameSync(tmp, path);
  } catch (error) {
    remove(tmp);
    throw error;
  }
}
function enabledDays(days) {
  return Number.isInteger(days) && days >= 0 && days <= 365;
}
function validMeta(meta, id) {
  return (
    meta?.version === 1 &&
    id === idFor(meta) &&
    meta.identity === id &&
    /^[0-9a-f]{64}$/.test(meta.reference) &&
    typeof meta.id === 'string' &&
    typeof meta.key === 'string' &&
    typeof meta.cut === 'string' &&
    validSize(meta.total) &&
    validSize(meta.block) &&
    meta.block <= BLOCK &&
    Number.isFinite(meta.updatedAt)
  );
}

export class MediaCache {
  constructor(
    directory,
    {
      quotaBytes = CACHE_QUOTA, offlineBytes = OFFLINE_QUOTA, reserveBytes = FLOOR, blockBytes = BLOCK,
      freeBytes, expectedOwner, unavailable, keeps = () => false,
    } = {},
  ) {
    if (
      !validSize(quotaBytes) ||
      quotaBytes > CACHE_QUOTA ||
      !validSize(offlineBytes) ||
      offlineBytes > OFFLINE_QUOTA ||
      !validSize(blockBytes) ||
      blockBytes > BLOCK ||
      !Number.isSafeInteger(reserveBytes) ||
      reserveBytes < 0
    )
      throw RangeError('Invalid managed cache budget');
    this.directory = unavailable ? null : resolve(directory);
    this.quota = quotaBytes;
    this.offlineQuota = offlineBytes;
    this.floor = reserveBytes;
    this.block = Math.min(blockBytes, quotaBytes);
    this.freeBytes =
      freeBytes ??
      (() => {
        const st = statfsSync(this.directory);
        return st.bavail * st.bsize;
      });
    this.used = this.reserved = 0;
    this.retentionDays = 30;
    this.downloadMode = 'prepare';
    this.records = new Map();
    this.leases = new Set();
    this.warning = unavailable || '';
    // Titles on the offline list are only cleared by taking them off it.
    this.keeps = keeps;
    this.active = false;
    if (unavailable) return;
    try {
      this.claim(expectedOwner);
      this.recover();
      this.active = true;
      this.prune();
      this.timer = setInterval(() => this.prune(), 3600_000).unref();
    } catch {
      this.active = false;
      this.warning = 'Media cache unavailable or in use. Streaming without saving.';
    }
  }

  // Never adopt an existing nonempty unrelated folder. Only touch files carrying
  // our random ownership prefix. No recursive cleanup or user-controlled paths.
  claim(expectedOwner) {
    // Never initialize or clean up a different disk that inherited this drive letter.
    if (expectedOwner === undefined) mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    if (!lstatSync(this.directory).isDirectory()) throw Error('Invalid cache root');
    const mark = join(this.directory, '.goster-cache-v1');
    if (expectedOwner === undefined && !existsSync(mark)) {
      if (readdirSync(this.directory).length) throw Error('Occupied cache root');
      writeFileSync(mark, JSON.stringify({ owner: randomBytes(12).toString('hex') }), {
        flag: 'wx',
        mode: 0o600,
      });
    }
    const { owner } = json(mark);
    if (!ownerId(owner) || (expectedOwner !== undefined && owner !== expectedOwner)) throw Error('Invalid owner');
    this.prefix = owner + '-';
    const lock = this.path('writer');
    if (existsSync(lock)) {
      const before = safe(lock);
      const { pid } = json(lock);
      if (!validSize(pid)) throw Error('Invalid writer');
      if (!writerGone(pid, before.mtimeMs)) throw Error('Live cache writer');
      const current = safe(lock);
      if (current.ino !== before.ino || current.mtimeMs !== before.mtimeMs || json(lock).pid !== pid ||
          !remove(lock)) throw Error('Busy writer');
    }
    writeFileSync(lock, JSON.stringify({ pid: process.pid }), { flag: 'wx', mode: 0o600 });
    this.writer = lock;
  }
  path(name) {
    return join(this.directory, this.prefix + name);
  }
  recover() {
    const owned = readdirSync(this.directory)
      .filter((n) => n.startsWith(this.prefix))
      .map((n) => n.slice(this.prefix.length));
    const prefs = this.path('preferences.json');
    if (existsSync(prefs)) {
      try {
        const { days, downloadMode } = json(prefs);
        if (enabledDays(days)) this.retentionDays = days;
        if (DOWNLOAD_MODES.has(downloadMode)) this.downloadMode = downloadMode;
      } catch {
        this.warning = 'Unreadable cache settings. Using 30 days.';
      }
    }
    for (const name of owned) {
      const match = /^([0-9a-f]{64})\.json$/.exec(name);
      if (!match) continue;
      try {
        const meta = json(this.path(name));
        if (validMeta(meta, match[1])) this.records.set(match[1], record(meta));
        else remove(this.path(name));
      } catch {
        remove(this.path(name));
      }
    }
    for (const name of owned) {
      const path = this.path(name);
      if (/^(?:preferences|[0-9a-f]{64})\.json\.part$/.test(name)) {
        remove(path);
        continue;
      }
      const match = /^([0-9a-f]{64})-(\d+)-([0-9a-f]{64})\.block(\.part)?$/.exec(name);
      if (!match) continue;
      const [, id, number, digest, staging] = match;
      const n = Number(number);
      const r = this.records.get(id);
      const size = safe(path).size;
      if (
        staging ||
        !r ||
        !validSize(size) ||
        !Number.isSafeInteger(n) ||
        r.chunks.has(n) ||
        size !== this.length(r, n)
      ) {
        if (!remove(path)) {
          this.used += size;
          this.warning = 'An abandoned cache block remains reserved.';
        }
        continue;
      }
      this.used += size;
      r.chunks.set(n, { path, size, digest });
      r.bytes += size;
    }
    // Hash each block before it is served to avoid reading the whole cache at startup.
    this.room(0);
  }
  length(r, n) {
    return Math.min(r.meta.block, r.meta.total - r.meta.block * n);
  }
  protectPrivate(data) {
    this.floor = FLOOR + data.remaining;
  }
  free() {
    if (!this.directory) return 0;
    try {
      const n = this.freeBytes();
      return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  }
  // What the offline space holds, counting blocks on their way to the disk.
  offlineUse() {
    let used = 0, reserved = 0;
    for (const r of this.records.values()) {
      if (r.meta.offline !== true) continue;
      used += r.bytes;
      for (const n of r.writing) reserved += this.length(r, n);
    }
    return { used, reserved };
  }
  status() {
    const freeSpace = this.free();
    const own = this.offlineUse(), used = this.used - own.used;
    const left = (quota, held, reserved) =>
      this.active ? Math.max(0, Math.min(quota - held - reserved, freeSpace - this.floor - this.reserved)) : 0;
    const items = [...this.records.values()]
      .filter((r) => r.bytes || r.pins)
      .map(overview)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    return {
      used,
      quota: this.quota,
      available: left(this.quota, used, this.reserved - own.reserved),
      offline: {
        used: own.used,
        quota: this.offlineQuota,
        available: left(this.offlineQuota, own.used, own.reserved),
      },
      reserved: this.reserved,
      freeSpace,
      retentionDays: this.retentionDays,
      downloadMode: this.downloadMode,
      warning: this.warning,
      items,
    };
  }
  retention(days) {
    if (!enabledDays(days)) throw Error('Choose a retention of 0 to 365 days.');
    if (this.active) {
      atomic(this.path('preferences.json'), { days, downloadMode: this.downloadMode });
      this.retentionDays = days;
      this.prune();
    }
    return this.status();
  }
  downloads(mode) {
    if (!DOWNLOAD_MODES.has(mode)) throw Error('Invalid download mode.');
    if (this.active) {
      atomic(this.path('preferences.json'), { days: this.retentionDays, downloadMode: mode });
      this.downloadMode = mode;
    }
    return this.status();
  }
  prune() {
    if (!this.active) return;
    const oldest = Date.now() - this.retentionDays * DAY;
    for (const r of this.records.values()) {
      if (!r.bytes || (this.retentionDays && r.meta.updatedAt < oldest)) this.evict(r);
    }
  }
  drop(r, n) {
    const item = r.chunks.get(n);
    if (!item || !remove(item.path)) return false;
    this.used -= item.size;
    r.bytes -= item.size;
    r.chunks.delete(n);
    return true;
  }
  evict(r) {
    if (r.pins || r.writing.size || this.keeps(r.meta)) return false;
    for (const n of r.chunks.keys()) this.drop(r, n);
    if (r.bytes || !remove(this.path(r.meta.identity + '.json'))) {
      this.warning = 'An unavailable cache file remains reserved.';
      return false;
    }
    this.records.delete(r.meta.identity);
    return true;
  }
  clear() {
    if (this.active) {
      this.warning = '';
      for (const r of this.records.values()) this.evict(r);
      if ([...this.records.values()].some((r) => r.pins))
        this.warning = 'Playing or preparing media is protected.';
    }
    return this.status();
  }
  room(bytes, evict = true, record, toOffline = false) {
    // All decisions and reservations occur in one JS turn. Other ongoing writes
    // keep their entire reservation until their atomic rename or failed cleanup.
    const saving = toOffline || record?.meta.offline === true;
    const need = () => {
      const own = this.offlineUse();
      return saving
        ? own.used + own.reserved + bytes > this.offlineQuota
        : this.used - own.used + this.reserved - own.reserved + bytes > this.quota;
    };
    if (evict && !saving && need()) {
      const victims = [...this.records.values()]
        .filter((r) => !r.pins && !r.writing.size && r.meta.offline !== true && !this.keeps(r.meta))
        .sort(
          (a, b) => Number(b.meta.finished) - Number(a.meta.finished) || a.meta.updatedAt - b.meta.updatedAt,
        );
      for (const r of victims) {
        this.evict(r);
        if (!need()) break;
      }
    }
    if (need() && saving) return 'The space for offline films is full.';
    if (need()) return 'Storage limit reached. The active file is protected and only partially cached.';
    if (this.free() < this.floor + this.reserved + bytes) return 'Low disk space. Caching is paused.';
    return '';
  }
  warn(r, message) {
    r.warning = this.warning = message;
  }
  save(r) {
    r.meta.updatedAt = Date.now();
    try {
      atomic(this.path(r.meta.identity + '.json'), r.meta);
    } catch {
      this.warn(r, 'Cache index could not be saved.');
    }
  }
  async read(r, n) {
    const item = r.chunks.get(n);
    if (!item) return;
    try {
      if (safe(item.path).size === item.size) {
        const data = await readFile(item.path);
        if (data.length === item.size && sha(data) === item.digest) return data;
      }
    } catch {}
    if (r.chunks.get(n) === item) this.drop(r, n);
    this.warn(r, 'A damaged block needs to be fetched again.');
  }
  async store(r, n, data, signal, evict = true) {
    if (r.chunks.has(n) || r.writing.has(n) || data.length !== this.length(r, n)) return;
    const size = data.length;
    const warning = this.room(size, evict, r);
    if (warning) {
      this.warn(r, warning);
      return;
    }
    const digest = sha(data);
    const path = this.path(r.meta.identity + '-' + n + '-' + digest + '.block');
    const staging = path + '.part';
    this.reserved += size;
    r.writing.add(n);
    try {
      await writeFile(staging, data, { flag: 'wx', mode: 0o600, signal, flush: true });
      signal.throwIfAborted();
      if (this.free() < this.floor + this.reserved - size) throw Error('Low disk space');
      if (existsSync(path)) throw Error('Busy block');
      renameSync(staging, path);
      r.chunks.set(n, { path, size, digest });
      r.bytes += size;
      this.used += size;
    } catch (error) {
      if (error.code !== 'EEXIST' && !remove(staging)) this.used += size;
      signal.throwIfAborted();
      this.warn(r, 'Cache write failed. Check available disk space.');
    } finally {
      this.reserved -= size;
      r.writing.delete(n);
    }
  }

  interrupted({ identity, key }) {
    const r = this.records.get(identity);
    if (!this.active || !r?.bytes || r.meta.key !== key || !r.meta.quality || isComplete(r)) return;
    const { imdb } = r.meta;
    return { ...overview(r), imdb };
  }
  // A preference is tied to the actual cache entry, so eviction also forgets
  // it. Never persist a provider descriptor, URL, path or torrent hash.
  preferred(media, quality, resume) {
    if (!this.active) return;
    const target = fingerprint(resource(media));
    let best, priority = 0, bestPrefix = 0;
    for (const r of this.records.values()) {
      const m = r.meta;
      if (!r.bytes || !m.quality || fingerprint(resource(m)) !== target) continue;
      if (quality !== 'auto' && quality !== m.quality) continue;
      const exact = resume && (resume.identity ? resume.identity === m.identity : resume.key === m.key);
      const preparedAt = validSize(m.preparedAt) ? m.preparedAt : 0;
      // Respect a newer manual switch saved to Continue Watching. An explicit
      // Prepare after that switch can choose a different release again.
      if (resume && !exact && !(preparedAt > Date.parse(resume.updatedAt))) continue;
      // Older cache indexes predate the Prepare marker. Prefer a complete
      // standard cut, then a substantial prefix rather than a few probe blocks.
      const complete = isComplete(r);
      if (!exact && !preparedAt) {
        if (m.manual) continue;
        const threshold = Math.min(64 * 1024 ** 2, Math.max(8 * 1024 ** 2, m.total * 0.1));
        if (!complete && overview(r).contiguous < threshold) continue;
      }
      const score = Math.max(preparedAt, exact ? Date.parse(resume.updatedAt) || 3 : 0) || (complete ? 2 : 1);
      const prefix = complete ? 1 : overview(r).contiguous / m.total;
      if (score < priority || (score === priority &&
          (prefix < bestPrefix || (prefix === bestPrefix && m.updatedAt <= best.updatedAt)))) continue;
      priority = score;
      bestPrefix = prefix;
      best = {
        identity: m.identity,
        updatedAt: m.updatedAt,
        key: m.key,
        fallback: m.fallback === true,
        candidate: r.candidate,
        quality: m.quality,
      };
    }
    return best;
  }
  // A details panel needs only a summary, never the in-memory descriptor.
  hint(media, resume, quality = 'auto') {
    const choice = this.preferred(media, quality, resume);
    if (choice) return overview(this.records.get(choice.identity));
  }
  candidates(media) {
    if (!this.active) return [];
    return [...this.records.values()]
      .filter(
        (r) =>
          isComplete(r) && r.meta.quality && fingerprint(resource(r.meta)) === fingerprint(resource(media)),
      )
      .map(({ meta: m }) => ({
        key: m.key,
        quality: m.quality,
        label: 'On this PC · ' + m.quality,
        provider: 'Cache',
        cut: m.cut,
        manual: m.manual,
        cacheId: m.identity,
        score: 500,
      }));
  }
  // Read a verified cached prefix while the engine reconnects. The private
  // record stores a digest of the selected file, never a raw path or link.
  reconnect(media, candidate) {
    if (!this.active || !candidate.infoHash) return;
    for (const r of this.records.values()) {
      const { key, fileIndex: id, total: length, reference } = r.meta;
      if (key !== candidate.key || isComplete(r) || !validSize(id) || !r.meta.quality) continue;
      if (fingerprint(resource(r.meta)) !== fingerprint(resource(media))) continue;
      if (overview(r).contiguous < 4 * 1024 ** 2) continue;
      return {
        id,
        length,
        [validated]: r,
        matches: (live) => live.id === id && live.length === length && torrentRef(candidate, live) === reference,
      };
    }
  }
  async open({
    media, candidate, file, source, signal = new AbortController().signal,
    saved = false, offline = false, limitBytes, probing = false,
  }) {
    signal.throwIfAborted();
    let r, validator;
    const bypass = (warning) => directOnly(source, warning);
    if (!this.active) return bypass(this.warning);
    if (file?.[validated]) {
      r = file[validated];
      if (r !== this.records.get(r.meta.identity) || r.meta.key !== candidate.key || !source?.connect)
        throw Error('Cached source expired');
    } else if (candidate.cacheId) {
      r = this.records.get(candidate.cacheId);
      if (
        !r ||
        r.meta.key !== candidate.key ||
        !isComplete(r) ||
        fingerprint(resource(r.meta)) !== fingerprint(resource(media))
      )
        throw Error('Cached source expired');
      source = null;
    } else {
      let reference, total;
      if (candidate.infoHash) {
        if (
          !/^[a-f0-9]{40}$/i.test(candidate.infoHash) ||
          !validSize(file?.length) ||
          !validSize(file.id) ||
          typeof file.path !== 'string'
        )
          throw Error('Unknown torrent file identity');
        total = file.length;
        reference = torrentRef(candidate, file);
      } else {
        const origin = await validateOrigin(source, signal);
        if (!origin) return bypass('This HTTP source has no strong validator. Streaming without saving.');
        ({ total, validator } = origin);
        reference = fingerprint(['http', source.url, validator, total]);
      }
      signal.throwIfAborted();
      const meta = {
        version: 1,
        id: media.id,
        season: media.season,
        episode: media.episode,
        imdb: media.imdb,
        reference,
        total,
        fileIndex: file?.id ?? null,
        block: this.block,
        key: candidate.key,
        quality: null,
        cut: candidate.cut || '',
        manual: !!candidate.manual,
        updatedAt: Date.now(),
        finished: false,
      };
      meta.identity = idFor(meta);
      r = this.records.get(meta.identity);
      if (!r) {
        r = record(meta);
        this.records.set(meta.identity, r);
      }
    }
    const check = Boolean(probing && source && !r.meta.quality);
    const toOffline = offline && !isComplete(r);
    if (toOffline) {
      // The size is only certain now. A larger release than asked for is passed over.
      if (limitBytes > 0 && r.meta.total > limitBytes) {
        if (!r.bytes && !r.pins) this.records.delete(r.meta.identity);
        throw Object.assign(Error('This release is too large to save for offline.'), { code: 'FILTER' });
      }
      if (!check) r.meta.offline = true;
    }
    if (this.leases.size >= 4) throw Error('Too many active cache readers');
    r.pins++;
    if (!check) this.save(r);
    const lease = new CacheLease(this, r, source, validator, signal, { saved, check, toOffline });
    this.leases.add(lease);
    try {
      await lease.listen();
      return lease;
    } catch (error) {
      await lease.close();
      throw error;
    }
  }
  async close() {
    this.active = false;
    clearInterval(this.timer);
    await Promise.all([...this.leases].map((lease) => lease.close()));
    if (this.writer) remove(this.writer);
    this.writer = null;
  }
}
