import { appendFileSync, readFileSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const DAY = 86400000;
export const messages = {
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
  BELOW_FLOOR: 'The video is below the 1080p minimum.',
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
      r.failures++;
      r.cooldown =
        r.at +
        (['FILE', 'CODEC', 'AUDIO', 'BELOW_FLOOR'].includes(code)
          ? DAY
          : Math.min(30 * 60000, 20000 * 2 ** Math.min(8, r.failures - 1)));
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
    ]) {
      if (values[k] != null) r[k] = values[k];
    }
    this.save();
  }
  rank(candidate, caps) {
    const r = this.get(candidate.key, caps);
    if (!r) return 0;
    if (r.cooldown > this.now()) return -600;
    const fresh = Math.exp(-(this.now() - r.at) / (2 * DAY));
    const rate = r.bitrate > 0 && r.mbps > 0 ? r.mbps / r.bitrate : null;
    return (
      fresh *
      ((r.sustained ? 36 : r.starts ? 12 : 0) +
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

const knownServices = new Set(['Torrentio', 'Pipe', 'Comet', 'Meteor', 'Host', 'Commons', 'Cache']);
const journalFields = new Set(
  (
    'n limit ms totalMs stageMs stage code failure timedOut retryable engineReason recoveredFrom variant ' +
    'provider indexer http received accepted rejected duplicates count cached hint seedHint mode quality ' +
    'fileIndex indexHint matches bytes width height peers swarmMbps connectMs firstByteMs mbps bitrate ' +
    'jitterMs runway buffer codec audio transport startMs dropped frames method matched elapsedMs workers ' +
    'remaining automatic recover cooldown excluded reason transferCode range audioCodec'
  ).split(' '),
);
