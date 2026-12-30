import { appendFileSync, readFileSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const DAY = 86400000;
// Long enough to cover the entire automatic search, including a refresh.
// Only failures independent of the decoder follow a change of display.
const portable = new Set(['METADATA', 'DELIVERY', 'FILE', 'BELOW_FLOOR']);
const offlineBypass = new Set(['METADATA', 'DELIVERY', 'SLOW', 'STALL']);
function retryAt(r) {
  if (!r.code || !r.failures) return 0;
  if (r.quickTimeout) return (r.checkedAt ?? r.at) + 2 * 60000;
  const delay = ['FILE', 'CODEC', 'AUDIO', 'BELOW_FLOOR'].includes(r.code)
    ? DAY
    : Math.min(60 * 60000, 10 * 60000 * 2 ** Math.min(3, r.failures - 1));
  return (r.checkedAt ?? r.at) + delay;
}
export const messages = {
  COOLING: 'All matching sources recently failed. Auto will recheck later. Pick a source to try it now.',
  IDENTITY: 'Check the title, season and episode.',
  PROVIDER: 'The source services did not respond. Try again shortly.',
  EMPTY: 'No eligible sources were returned for this title or episode.',
  ENGINE: 'The local torrent player could not start after recovery. Try again shortly.',
  INSTALL: 'The local torrent player could not pass installation checks.',
  METADATA: 'The peers did not supply a file list in time.',
  FILE: 'No unique matching file was found for this title or episode.',
  DELIVERY: 'This source stopped delivering data.',
  SLOW: 'Delivery is too slow for live playback. Prepare this title first.',
  PROBE: 'The video and audio tracks could not be read.',
  BELOW_FLOOR: 'The video is below the 720p minimum.',
  QUALITY: 'No source met your selected resolution.',
  CODEC: 'This browser cannot decode the available format.',
  AUDIO: 'The requested audio track is unavailable.',
  FILTER: 'No verified match for those source filters. Reset filters to try Auto.',
  DISPLAY: 'This screen or browser cannot play the selected HDR format. Reset filters to try Auto.',
  CONVERT: 'The PC media worker failed. Check FFmpeg.',
  LOAD: 'The player could not start this stream.',
  DECODE: 'The browser could not decode this stream.',
  STALL: 'Playback stalled before the buffer recovered.',
  CACHE: 'This source cannot be prepared safely.',
  LIMIT: 'No reliable stream started in time. Retry to check fresh sources.',
  CANCEL: 'Cancelled.',
  TIMELINE: 'We could not verify the same scene in this version.',
};
export function fault(code, extra = {}) {
  return Object.assign(new Error(messages[code]), { status: 422, code, ...extra });
}
export function classify(error, stage) {
  if (Object.hasOwn(messages, error.code)) return error.code;
  if (stage === 'ENGINE') return 'ENGINE';
  const text = error.message || '';
  if (error.code === 'ENOENT' || /worker/i.test(text)) return 'CONVERT';
  if (/^CACHE_(SHORT|RANGE)/.test(error.code)) return 'DELIVERY';
  if (/cache|validator/i.test(error.code)) return 'CACHE';
  if (/slow/i.test(text)) return 'SLOW';
  if (/resolution/i.test(text)) return 'QUALITY';
  if (/audio/i.test(text)) return 'AUDIO';
  if (/HDR|format|4K|codec|decode|remux/i.test(text)) return 'CODEC';
  if (/stalled|fetch failed|refused|seek|aborted/i.test(text) && stage === 'PROBE') return 'DELIVERY';
  return stage;
}
export function profile(caps = {}) {
  return createHash('sha256')
    .update(
      JSON.stringify(
        ['h264', 'hevc', 'hevc10', 'vp9', 'av1', 'uhd', 'hdr']
          .map((k) => Boolean(caps[k]))
          .concat(Array.isArray(caps.uhdCodecs) ? caps.uhdCodecs.slice(0, 6).sort() : [])
          .concat(['ac3', 'eac3'].filter((k) => caps[k] === true))
          .concat(
            ['pq', 'hlg', 'dv'].flatMap((k) =>
              Array.isArray(caps.hdrCodecs?.[k])
                ? caps.hdrCodecs[k]
                    .slice(0, 12)
                    .map((v) => k + '-' + String(v).slice(0, 20))
                    .sort()
                : [],
            ),
          ),
      ),
    )
    .digest('hex')
    .slice(0, 12);
}
export class Health {
  constructor(directory, now = Date.now) {
    this.now = now;
    this.path = directory && join(directory, 'source-health-v1.json');
    this.journal = directory && join(directory, 'playback.log');
    this.rows = {};
    this.log = [];
    if (this.path)
      try {
        const saved = JSON.parse(readFileSync(this.path, 'utf8'));
        if (saved.version === 1 && Array.isArray(saved.log) && saved.rows) {
          this.log = saved.log.slice(-300);
          this.rows = saved.rows;
        }
      } catch {}
    this.trim();
  }
  trim() {
    this.rows = Object.fromEntries(
      Object.entries(this.rows)
        .filter(([, r]) => this.now() - r.at < 14 * DAY)
        .sort((a, b) => b[1].at - a[1].at)
        .slice(0, 500),
    );
    // Existing v1 rows have only the release key and a much shorter cooldown.
    // Rebuild a bounded secondary index so aliases never require a full scan per candidate.
    this.index = new Map();
    for (const [id, row] of Object.entries(this.rows)) {
      const [key, device] = id.split(':');
      if (row.code && row.cooldown) row.cooldown = Math.max(row.cooldown, retryAt(row));
      for (const tag of [key, row.transferKey]) {
        if (!tag) continue;
        const group = this.index.get(tag) ?? [];
        group.push({ row, device });
        this.index.set(tag, group);
      }
    }
    this.log = this.log.filter((r) => this.now() - r.at < 7 * DAY).slice(-300);
  }
  save() {
    this.trim();
    if (!this.path) return;
    try {
      writeFileSync(this.path + '.tmp', JSON.stringify({ version: 1, rows: this.rows, log: this.log }), {
        mode: 0o600,
      });
      renameSync(this.path + '.tmp', this.path);
    } catch {} // Missing diagnostics must never make playback fail.
  }
  trace(attempt, event, meta = {}) {
    const at = this.now();
    this.log.push({ at, attempt, event, ...meta });
    this.save();
    // Separate, bounded troubleshooting log. Omit title IDs, URLs, filenames,
    // track names, arbitrary error strings, custom service names and secrets.
    if (!this.journal) return;
    try {
      const entry = { time: new Date(at).toISOString(), attempt, event };
      for (const [key, value] of Object.entries(meta)) {
        if (!journalFields.has(key)) continue;
        if (typeof value === 'number' && Number.isFinite(value)) entry[key] = Math.round(value * 100) / 100;
        if (typeof value === 'boolean') entry[key] = value;
        if (typeof value === 'string' && /^[\w.-]{1,36}$/.test(value)) {
          entry[key] = key === 'provider' && !knownServices.has(value) ? 'Custom' : value;
        }
      }
      if (statSync(this.journal, { throwIfNoEntry: false })?.size >= 1024 * 1024)
        renameSync(this.journal, this.journal + '.previous.log');
      appendFileSync(this.journal, JSON.stringify(entry) + '\n', { mode: 0o600 });
    } catch {} // Full disks and locked logs must never interrupt playback.
  }
  get(key, caps) {
    const r = this.rows[key + ':' + profile(caps)];
    return r && this.now() - r.at < 14 * DAY ? r : null;
  }
  lookup(c, caps) {
    const device = profile(caps);
    let latest;
    for (const tag of [c.key, c.transferKey]) {
      for (const { row, device: seen } of this.index.get(tag) ?? []) {
        if (this.now() - row.at >= 14 * DAY) continue;
        if (device !== seen && !portable.has(row.code)) continue;
        if (!latest || (row.checkedAt ?? row.at) > (latest.checkedAt ?? latest.at)) latest = row;
      }
    }
    return latest;
  }
  deferred(c, caps, item = this.lookup(c, caps)) {
    return item?.cooldown > this.now() && !(c.cacheId && offlineBypass.has(item.code));
  }
  // A short initial check says nothing about sustained throughput. A longer
  // Prepare request can retry it immediately without reviving file mismatches.
  retryable(c, caps, r = this.lookup(c, caps)) {
    return Boolean(r?.quickTimeout && ['METADATA', 'DELIVERY'].includes(r.code));
  }
  check(c, caps) {
    const r = this.lookup(c, caps);
    if (!r || (c.cacheId && offlineBypass.has(r.code))) return {};
    const checkedAt = r.checkedAt ?? r.at;
    if (r.code)
      return {
        checkedAt,
        status: (this.deferred(c, caps, r) ? 'Skipped · ' : 'Last check · ') + messages[r.code],
      };
    return {
      checkedAt,
      status: r.sustained ? 'Played' : !r.codec && r.selection ? 'File matched' : 'Checked',
      quality: r.quality ?? c.quality,
      videoCodec: r.codec,
    };
  }
  observe(s, event, values = {}) {
    const code = values.code;
    if (
      [
        'ENGINE',
        'INSTALL',
        'CONVERT',
        'CACHE',
        'CANCEL',
        'TIMELINE',
        'QUALITY',
        'LIMIT',
        'FILTER',
        'DISPLAY',
      ].includes(code)
    )
      return;
    const key = s.key + ':' + profile(s.caps);
    const r = (this.rows[key] = this.get(s.key, s.caps) || {
      samples: 0,
      starts: 0,
      sustained: 0,
      stalls: 0,
      failures: 0,
    });
    r.at = this.now();
    if (s.transferKey) r.transferKey = s.transferKey;
    if (event === 'selection') {
      // The cache index stores the file identity. Keep a bounded ranking hint
      // separately so a recheck never relies on a label or a raw filename.
      r.selection = { fileIndex: s.file.id, bytes: s.file.length, metadataMs: values.metadataMs, at: r.at };
      if (r.code === 'METADATA') {
        r.cooldown = 0;
        r.failures = 0;
        r.code = null;
        r.quickTimeout = false;
      }
    }
    if (event === 'probe' || event === 'failure' || event === 'first' || event === 'sustained')
      r.checkedAt = r.at;
    if (event === 'probe' || event === 'first' || event === 'sustained') {
      // Clear a failed route only after the corresponding milestone succeeds.
      for (const tag of [s.key, s.transferKey]) {
        for (const { row, device } of this.index.get(tag) ?? []) {
          if (!row.code || (device !== profile(s.caps) && !portable.has(row.code))) continue;
          if (event === 'probe' && ['LOAD', 'STALL', 'DECODE'].includes(row.code)) continue;
          if (event === 'first' && row.code === 'STALL') continue;
          row.cooldown = 0;
          row.failures = 0;
          row.code = null;
          row.quickTimeout = false;
        }
      }
    }
    if (event === 'probe' || event === 'failure') r.samples++;
    if (event === 'first') {
      r.starts++;
      r.startMs = values.startMs;
    }
    if (event === 'sustained') {
      r.sustained++;
      r.cooldown = 0;
      r.failures = 0;
      r.code = null;
    }
    if (event === 'stall') r.stalls++;
    if (event === 'failure') {
      r.code = code;
      const quick = values.quickTimeout === true && ['METADATA', 'DELIVERY'].includes(code);
      // Escalating a short timeout into a deep check is one failed visit.
      if (!r.quickTimeout || !r.failures) r.failures++;
      r.quickTimeout = quick;
      r.cooldown = retryAt(r);
    }
    for (const k of [
      'mbps',
      'firstByteMs',
      'connectMs',
      'jitterMs',
      'runway',
      'bitrate',
      'peers',
      'swarmMbps',
      'dropped',
      'profile',
      'buffer',
      'transport',
      'quality',
      'codec',
      'audio',
      'provider',
      'fileIndex',
      'indexer',
      'hasEnglish',
      'hasRussian',
    ]) {
      if (values[k] != null) r[k] = values[k];
    }
    this.save();
  }
  originScores(caps) {
    // Transfer history dominates. Use only a small, decaying tie-breaker
    // across different releases from the same index on this device.
    const device = profile(caps);
    const counts = new Map();
    for (const [id, row] of Object.entries(this.rows)) {
      if (!id.endsWith(':' + device) || this.now() - row.at >= 14 * DAY) continue;
      const name = row.indexer || row.provider;
      if (!name || name === 'Cache') continue;
      const weight = Math.exp(-(this.now() - row.at) / (2 * DAY));
      const sample = counts.get(name) ?? { success: 0, failed: 0 };
      if (row.code) sample.failed += row.quickTimeout ? weight / 4 : weight;
      else if (row.sustained) sample.success += weight;
      counts.set(name, sample);
    }
    return new Map(
      Array.from(counts, ([name, r]) => [name, (12 * (r.success - r.failed)) / (3 + r.success + r.failed)]),
    );
  }
  rank(candidate, caps, r = this.lookup(candidate, caps), retry = false) {
    if (!r) return 0;
    if (this.deferred(candidate, caps, r) && !(retry && this.retryable(candidate, caps, r))) return -600;
    // A release that actually sustained playback stays useful beyond
    // a weekend. Transient failures and brief probes age much faster.
    const fresh = Math.exp(-(this.now() - r.at) / ((r.sustained && !r.code ? 8 : 2) * DAY));
    const rate = r.bitrate > 0 && r.mbps > 0 ? r.mbps / r.bitrate : null;
    return (
      fresh *
      ((r.code ? 0 : r.sustained ? 100 : r.starts ? 55 : r.quality && r.codec ? 32 : r.selection ? 12 : 0) +
        (rate === null ? 0 : rate < 1.12 ? -80 : Math.min(rate * 3, 12)) +
        Math.min(6, (r.buffer ?? r.runway ?? 0) / 4) -
        Math.min(18, (r.startMs ?? r.firstByteMs ?? 0) / 1000) -
        Math.min(10, (r.jitterMs || 0) / 200) -
        Math.min(30, r.stalls * 5) -
        Math.min(10, (r.connectMs || 0) / 500) -
        (r.peers === 0 && !r.starts ? 6 : 0))
    );
  }
}

const knownServices = new Set([
  'Torrentio',
  'Pipe',
  'Comet',
  'Meteor',
  'TorrentsDB',
  'Peerflix',
  'MediaFusion',
  'RuTor',
  'Host',
  'Commons',
  'Cache',
]);
const journalFields = new Set(
  (
    'n limit ms totalMs stageMs stage code failure timedOut retryable engineReason recoveredFrom variant ' +
    'provider indexer http received accepted rejected duplicates count cached hint seedHint mode quality ' +
    'fileIndex indexHint matches bytes width height peers swarmMbps connectMs firstByteMs mbps bitrate ' +
    'jitterMs runway buffer codec audio transport startMs dropped frames method matched elapsedMs workers ' +
    'remaining automatic recover cooldown excluded skipped batch pending userSeek reason transferCode range audioCodec ' +
    'deepCheck quickTimeout metadataMs mediaError playerError timestamps'
  ).split(' '),
);
