import http from 'node:http';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';

const MiB = 1024 ** 2;
const SEG = 6;
const limit = 96 * MiB;
const input = [
  '-v',
  'error',
  '-protocol_whitelist',
  'http,tcp',
  '-format_whitelist',
  'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mpegts',
  '-analyzeduration',
  '5000000',
  '-probesize',
  '6000000',
  '-rw_timeout',
  '14000000',
];
export class Unavailable extends Error {
  status = 422;
}
export function qualityFor(w, h) {
  if ((w >= 3840 && h >= 1440) || (w >= 2880 && h >= 2160)) return '4k';
  if ((w >= 1920 && h >= 720) || (w >= 1440 && h >= 1080)) return '1080p';
  return null;
}
function language(track) {
  const name = track.tags?.language?.toLowerCase() || 'und';
  return /^[a-z]{2,3}(-[a-z0-9]+)?$/.test(name) ? name : 'und';
}
const languages = new Intl.DisplayNames(['en'], { type: 'language' });
function trackName(track) {
  const lang = language(track);
  let text = 'Unknown language';
  try {
    if (lang !== 'und') text = languages.of(lang);
  } catch {}
  return {
    id: track.index,
    language: lang,
    label: [
      text,
      track.tags?.title?.slice(0, 50),
      track.codec_name?.toUpperCase(),
      track.channels ? track.channels + ' ch' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
export function analyze(probe, caps, quality, choice = {}) {
  const streams = probe.streams || [];
  const video = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  const duration = Number(probe.format?.duration || video?.duration);
  if (!video || !Number.isFinite(duration) || duration < 1 || duration > 43200)
    throw new Unavailable('No seekable video was found.');
  const { width, height, codec_name: videoCodec } = video;
  const actual = qualityFor(width, height);
  if (!actual || (quality !== 'auto' && quality !== actual))
    throw new Unavailable('Video does not meet the selected resolution.');
  const tenBit = /10/.test(video.pix_fmt);
  const codec = videoCodec === 'hevc' && tenBit ? 'hevc10' : videoCodec;
  if (
    !['h264', 'hevc', 'av1', 'vp9'].includes(videoCodec) ||
    !caps[codec] ||
    (videoCodec === 'h264' && tenBit) ||
    /422|444|12le/.test(video.pix_fmt)
  )
    throw new Unavailable('The device cannot decode this video format.');
  if (actual === '4k' && (!caps.uhd || (caps.uhdCodecs && !caps.uhdCodecs.includes(codec))))
    throw new Unavailable('Smooth 4K playback is unavailable for this codec.');
  if (
    (['smpte2084', 'arib-std-b67'].includes(video.color_transfer) && !caps.hdr) ||
    video.side_data_list?.some((item) => /DOVI/.test(item.side_data_type))
  )
    throw new Unavailable('This HDR format is unavailable on this display.');
  const tracks = streams.filter(
    (s) =>
      s.codec_type === 'audio' &&
      [
        'aac',
        'ac3',
        'eac3',
        'mp3',
        'dts',
        'truehd',
        'flac',
        'opus',
        'vorbis',
        'alac',
        'pcm_s16le',
        'pcm_s24le',
      ].includes(s.codec_name),
  );
  const english = tracks.filter((t) => /^en(g)?(-|$)/i.test(language(t)));
  const selected =
    choice.audio != null
      ? tracks.find((t) => t.index === choice.audio)
      : tracks.find((t) => language(t) === choice.language) ||
        english.find((t) => !/commentary|descriptive/i.test(t.tags?.title || '')) ||
        english[0] ||
        tracks.find((t) => t.disposition?.default) ||
        tracks[0];
  if (!selected) throw new Unavailable('No supported audio track is available.');
  const copyAudio = selected.codec_name === 'aac' && selected.channels <= 2;
  const direct = probe.format.format_name.includes('mp4') && tracks.length === 1 && copyAudio;
  if (!direct && !['h264', 'hevc'].includes(videoCodec))
    throw new Unavailable('This video cannot be remuxed safely.');
  const ordinal = streams.filter((t) => t.codec_type === 'audio').indexOf(selected);
  return {
    duration,
    width,
    height,
    quality: actual,
    videoCodec,
    videoIndex: video.index,
    ordinal,
    audio: tracks.map(trackName),
    selectedAudio: selected.index,
    direct,
    copyAudio,
  };
}

// Never give FFmpeg a URL, authorization header or filename from a provider.
// This private, per-session gateway only reads the already selected byte stream.
function upstream(source, range, signal) {
  return new Promise((resolve, reject) => {
    const url = new URL(source.url);
    const req = (url.protocol === 'https:' ? https : http).get(
      url,
      {
        signal,
        headers: { ...source.headers, ...(range ? { Range: range } : {}), 'Accept-Encoding': 'identity' },
      },
      (res) => {
        if (
          ![200, 206].includes(res.statusCode) ||
          (res.headers['content-encoding'] && res.headers['content-encoding'] !== 'identity')
        ) {
          res.destroy();
          reject(Error('Media request refused'));
          return;
        }
        resolve(res);
      },
    );
    req.on('error', reject);
    req.setTimeout(15000, () => req.destroy(Error('Media stalled')));
  });
}
async function copyBytes(source, req, res, signal, rate) {
  const range = req.headers.range;
  if (range && !/^bytes=\d*-\d*$/.test(range)) return res.writeHead(416).end();
  const cancel = new AbortController();
  res.once('close', () => cancel.abort());
  const stream = await upstream(source, range, AbortSignal.any([signal, cancel.signal]));
  const headers = {
    'Content-Type': rate ? 'video/mp4' : 'application/octet-stream',
    'Cache-Control': 'private, no-store',
  };
  for (const key of ['content-length', 'content-range', 'accept-ranges'])
    if (stream.headers[key]) headers[key] = stream.headers[key];
  res.writeHead(stream.statusCode, headers);
  if (req.method === 'HEAD') {
    stream.destroy();
    res.end();
    return;
  }
  if (!rate) return pipeline(stream, res);
  // Cap direct progressive reads to a short startup burst and playback speed.
  const start = Date.now();
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    const wait = (bytes / rate - 12) * 1000 - (Date.now() - start);
    if (wait > 0) await delay(wait, undefined, { signal: cancel.signal });
    if (!res.write(chunk)) await once(res, 'drain', { signal: cancel.signal });
  }
  res.end();
}
async function measure(source, signal) {
  const start = performance.now();
  const stream = await upstream(source, 'bytes=0-4194303', signal);
  const total = Number(stream.headers['content-range']?.split('/')[1]);
  if (stream.statusCode !== 206 || !Number.isSafeInteger(total) || total <= 0) {
    stream.destroy();
    throw new Unavailable('The source does not support seeking.');
  }
  let bytes = 0,
    warm,
    warmBytes;
  for await (const chunk of stream) {
    bytes += chunk.length;
    if (!warm && bytes >= MiB) {
      warm = performance.now();
      warmBytes = bytes;
    }
    if (bytes >= 4 * MiB) break;
  }
  if (bytes < Math.min(4 * MiB, total))
    throw new Unavailable('The source stalled during the delivery check.');
  const end = performance.now();
  const startup = (bytes * 8) / (1000 * Math.max(1, end - start));
  const sustained =
    bytes > warmBytes ? ((bytes - warmBytes) * 8) / (1000 * Math.max(1, end - warm)) : startup;
  return { total, mbps: Math.min(sustained, startup * 2) };
}
function run(command, args, session) {
  const child = spawn(command, args, {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
    signal: session.signal,
  });
  child.on('error', () => {});
  session.workers.add(child);
  child.once('close', () => session.workers.delete(child));
  return child;
}
async function probe(url, session) {
  const child = run(
    'ffprobe',
    [...input, '-show_streams', '-show_format', '-of', 'json', '-i', url],
    session,
  );
  const parts = [];
  let size = 0;
  child.stdout.on('data', (piece) => {
    size += piece.length;
    if (size > 2 * MiB) child.kill();
    else parts.push(piece);
  });
  if ((await once(child, 'close'))[0] !== 0) throw new Unavailable('Could not inspect the media tracks.');
  return JSON.parse(Buffer.concat(parts));
}
function playlist(duration) {
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    '#EXT-X-TARGETDURATION:' + SEG,
    '#EXT-X-MEDIA-SEQUENCE:0',
  ];
  for (let i = 0; i * SEG < duration; i++)
    lines.push('#EXTINF:' + Math.min(SEG, duration - i * SEG).toFixed(4) + ',', i + '.ts');
  return lines.concat('#EXT-X-ENDLIST', '').join('\n');
}

// FFmpeg pushes one transport segment at a time to a private RAM sink.
// Backpressure on the next request stops the demuxer when the player stops reading.
class Segments {
  constructor(session) {
    this.s = session;
  }
  reset() {
    this.child?.kill();
    this.child = null;
    this.hold?.destroy();
    this.hold = null;
    this.serial = null;
    this.last = null;
    this.pending?.reject(Error('Read interrupted'));
    this.pending = null;
  }
  start(n) {
    this.reset();
    const s = this.s;
    const serial = (this.serial = randomBytes(12).toString('hex'));
    const args = [
      '-nostdin',
      ...input,
      '-ss',
      String(n * SEG),
      '-copyts',
      '-start_at_zero',
      '-i',
      s.input,
      '-map',
      '0:' + s.videoIndex,
      '-map',
      '0:' + s.selectedAudio,
      '-map_metadata',
      '-1',
      '-c:v',
      'copy',
      ...(s.copyAudio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k', '-ac', '2']),
      '-f',
      'segment',
      '-segment_format',
      'mpegts',
      '-segment_format_options',
      'mpegts_copyts=1',
      '-segment_start_number',
      String(n),
      '-segment_time',
      String(SEG),
      s.input + '/' + serial + '/%d.ts',
    ];
    const child = (this.child = run('ffmpeg', args, s));
    this.next = n;
    child.once('close', () => {
      if (this.child === child && !this.hold) {
        this.child = null;
        this.pending?.reject(Error('Conversion failed'));
      }
    });
  }
  async receive(req, res, serial, n) {
    if (this.serial !== serial || this.next !== n || this.hold) return req.destroy();
    this.hold = req;
    if (!this.pending)
      await new Promise((resolve) => {
        this.resume = resolve;
        req.once('close', resolve);
      });
    if (this.serial !== serial || !this.pending) return req.destroy();
    const pending = this.pending;
    let size = 0;
    const parts = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) {
        this.reset();
        return;
      }
      parts.push(chunk);
    }
    if (this.serial !== serial) return;
    this.last = { n, parts, size };
    this.pending = null;
    this.hold = null;
    this.next++;
    res.end();
    pending.resolve(this.last);
  }
  get(n) {
    if (this.last?.n === n) return Promise.resolve(this.last);
    if (this.next !== n || !this.child) this.start(n);
    if (this.pending) return this.pending.promise;
    this.last = null;
    const pending = (this.pending = Promise.withResolvers());
    const timer = setTimeout(() => {
      if (this.pending === pending) this.reset();
    }, 22000);
    this.resume?.();
    this.resume = null;
    return pending.promise.finally(() => clearTimeout(timer));
  }
}
export async function prepare(s, source, request) {
  const gateway = (s.gateway = http.createServer((req, res) => {
    if (req.url === s.path && req.method === 'GET') {
      copyBytes(source, req, res, s.signal).catch(() => res.destroy());
      return;
    }
    const match =
      req.url.startsWith(s.path + '/') &&
      /^([a-f0-9]{24})\/(\d+)\.ts$/.exec(req.url.slice(s.path.length + 1));
    if (match && s.segments && ['POST', 'PUT'].includes(req.method)) {
      s.segments.receive(req, res, match[1], +match[2]).catch(() => res.destroy());
      return;
    }
    res.writeHead(404).end();
  }));
  s.path = '/' + randomBytes(24).toString('hex');
  gateway.listen(0, '127.0.0.1');
  await once(gateway, 'listening');
  s.input = 'http://127.0.0.1:' + gateway.address().port + s.path;
  const measured = await measure(source, s.signal);
  s.probe = await probe(s.input, s);
  const meta = analyze(s.probe, request.capabilities || {}, request.quality, request);
  const bitrate = (measured.total * 8) / meta.duration / 1e6;
  const network = request.capabilities?.mbps || Infinity;
  if (Math.min(measured.mbps, network) < bitrate * 1.12)
    throw new Unavailable('Delivery is too slow for this source.');
  Object.assign(s, meta, {
    source,
    rate: measured.total / meta.duration,
    mbps: measured.mbps,
    bytes: measured.total,
  });
  await chooseTransport(s, request);
}
export async function chooseTransport(s, request) {
  s.segments?.reset();
  s.segments = null;
  s.native = null;
  Object.assign(s, analyze(s.probe, request.capabilities || {}, request.quality, request));
  if (s.direct) return;
  if (!request.bridge && s.engine && s.probe.format.format_name.includes('matroska')) {
    try {
      const hls = await s.engine.hls(s.file.id, s.ordinal, s.signal);
      if (
        s.width === hls.width &&
        s.height === hls.height &&
        hls.videoCodec === s.videoCodec &&
        Math.abs(hls.duration - s.duration) < 1
      ) {
        s.native = hls;
        return;
      }
    } catch {
      s.signal.throwIfAborted();
    }
  }
  s.segments = new Segments(s);
}
export async function output(s, name, req, res) {
  if (s.native) {
    if (name === 'index.m3u8') {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      return res.end(s.native.playlist);
    }
    const ctrl = new AbortController();
    res.once('close', () => ctrl.abort());
    const response = await s.native.segment(name, AbortSignal.any([s.signal, ctrl.signal]));
    res.setHeader('Content-Type', 'video/mp4');
    return pipeline(response.body, res);
  }
  if (name === 'video.mp4' && s.direct) return copyBytes(s.source, req, res, s.signal, s.rate);
  if (name === 'index.m3u8' && s.segments) {
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    return res.end(playlist(s.duration));
  }
  const part = /^(\d+)\.ts$/.exec(name);
  if (part && s.segments && +part[1] * SEG < s.duration) {
    const { parts, size } = await s.segments.get(+part[1]);
    res.writeHead(200, { 'Content-Type': 'video/mp2t', 'Content-Length': size });
    for (const chunk of parts) res.write(chunk);
    return res.end();
  }
  res.writeHead(404).end();
}
export async function dispose(s) {
  s.controller.abort();
  s.segments?.reset();
  s.gateway?.close();
  s.gateway?.closeAllConnections();
  const closed = [...s.workers].map(
    (worker) =>
      new Promise((resolve) => {
        worker.once('close', resolve);
        worker.kill();
      }),
  );
  await Promise.all([...closed, s.engine?.stop()]);
}
