import http from 'node:http';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createHash, randomBytes } from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { fault } from './health.mjs';
import { isTravelMode, master, travelOutput, travelSpan, travelVideo } from './travel.mjs';

const MiB = 1024 ** 2;
const SEG = 6;
// Chrome holds about 150 MB of video and frees it one whole keyframe interval
// at a time. A heavy 4K film can need 90 MB for a single ten-second interval,
// so two of them never fit. Such a film is cut by time instead: each short
// piece continues the interval before it, and the browser needs room only for
// the interval on screen and a few seconds more.
const SPLIT = 2;
const SPLIT_FROM = 15e6;
const limit = 96 * MiB;
const span = (s) => (s.travel ? travelSpan : s.split ? SPLIT : SEG);
export const input = [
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
// Widescreen releases crop the black bars and often a few columns too, so a
// 4K film can be 3832x1600 or 3840x1390 and a 1080p one 1916x796.
export function qualityFor(w, h) {
  if ((w >= 3600 && h >= 1300) || (w >= 2880 && h >= 2160)) return '4k';
  if ((w >= 1800 && h >= 650) || (w >= 1440 && h >= 1080)) return '1080p';
  if ((w >= 1200 && h >= 440) || (w >= 960 && h >= 720)) return '720p';
  return null;
}
function language(track) {
  const name = track.tags?.language?.toLowerCase() || 'und';
  return /^[a-z]{2,3}(-[a-z0-9]+)?$/.test(name) ? name : 'und';
}
const languages = new Intl.DisplayNames(['en'], { type: 'language' });
const dolby = { ac3: 'Dolby Digital', eac3: 'Dolby Digital Plus', truehd: 'Dolby TrueHD' };

// Require evidence about both the active output and the exact decoding
// path. A generic HEVC decoder or a release tag alone cannot establish HDR.
function picture(video, codec, caps, directMP4) {
  const dv = video.side_data_list?.find((item) => /DOVI|Dolby Vision/i.test(item.side_data_type));
  const transfer = { smpte2084: 'pq', 'arib-std-b67': 'hlg' }[video.color_transfer];
  const supports = (type, value) =>
    caps.hdrDisplay === true &&
    caps.hdr === true &&
    Array.isArray(caps.hdrCodecs?.[type]) &&
    caps.hdrCodecs[type].includes(value);
  const tag = video.codec_tag_string;
  if (
    dv &&
    directMP4 &&
    codec === 'hevc10' &&
    /^(dvhe|dvh1)$/.test(tag) &&
    [5, 8].includes(dv.dv_profile) &&
    dv.rpu_present_flag === 1 &&
    supports(
      'dv',
      [tag, String(dv.dv_profile).padStart(2, '0'), String(dv.dv_level).padStart(2, '0')].join('.'),
    )
  )
    return { range: 'Dolby Vision' };
  if (dv || /^(dvhe|dvh1|dav1)$/.test(tag)) {
    // Only profile 8.1 / 8.4 with a matching HEVC base layer is safe
    // without a DV decoder. Never present profile 5 as ordinary HDR.
    const compatible =
      dv?.dv_profile === 8 &&
      codec === 'hevc10' &&
      dv.bl_present_flag === 1 &&
      ((transfer === 'pq' && dv.dv_bl_signal_compatibility_id === 1) ||
        (transfer === 'hlg' && dv.dv_bl_signal_compatibility_id === 4));
    if (!compatible) throw new Unavailable('No compatible Dolby Vision HDR format.');
  }
  if (!transfer) return { range: 'SDR' };
  if (
    !supports(transfer, codec) ||
    !/10/.test(video.pix_fmt) ||
    (video.color_primaries && video.color_primaries !== 'bt2020')
  )
    throw new Unavailable('This HDR format is unavailable on this display.');
  return { range: transfer === 'pq' ? 'HDR10' : 'HLG', stripDV: Boolean(dv) };
}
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
      track.tags?.title?.trim().toLowerCase() === text.toLowerCase() ? null : track.tags?.title?.slice(0, 50),
      dolby[track.codec_name] || track.codec_name?.toUpperCase(),
      track.channels ? track.channels + ' ch' : '',
    ]
      .filter(Boolean)
      .join(' · '),
  };
}
// Text subtitle tracks inside the playing file. Picture-based tracks from
// discs cannot be turned into text and are left out.
export const CUE_WINDOW = 30;
const CUE_LEAD = 8;
const textSubtitles = new Set(['subrip', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);
export function textTracks(probe) {
  return (probe?.streams || [])
    .filter((t) => t.codec_type === 'subtitle' && textSubtitles.has(t.codec_name))
    .slice(0, 12)
    .map((t, i) => {
      const lang = language(t);
      let name = 'Track ' + (i + 1);
      try {
        if (lang !== 'und') name = languages.of(lang);
      } catch {}
      // A track title comes from whoever made the file. Show it as plain text.
      const title = String(t.tags?.title ?? '').replace(/[^\p{L}\p{N} .,()&+'-]/gu, ' ').trim().slice(0, 40);
      const label = [
        name,
        title && title.toLowerCase() !== name.toLowerCase() ? title : null,
        t.disposition?.hearing_impaired && !/sdh|hearing/i.test(title) ? 'SDH' : null,
        t.disposition?.forced && !/forced/i.test(title) ? 'Forced' : null,
      ];
      return { index: t.index, language: lang, label: label.filter(Boolean).join(' · ') };
    });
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
  const eligible = tracks.filter((t) => {
    if (choice.englishOnly && !/^en(g)?(-|$)/i.test(language(t))) return false;
    if (!choice.sound || choice.sound === 'auto') return true;
    return choice.sound === 'dolby' ? Boolean(dolby[t.codec_name]) : t.codec_name === choice.sound;
  });
  if (tracks.length && !eligible.length) throw fault('FILTER');
  const english = eligible.filter((t) => /^en(g)?(-|$)/i.test(language(t)));
  const russian = eligible.filter((t) => /^ru(s)?(-|$)/i.test(language(t)));
  const main = (t) =>
    !/commentary|descriptive|комментар|тифлоком/i.test(t.tags?.title || '') && !t.disposition?.comment;
  const selected =
    choice.audio != null
      ? eligible.find((t) => t.index === choice.audio)
      : eligible.find((t) => language(t) === choice.language && main(t)) ||
        english.find(main) ||
        russian.find(main) ||
        eligible.find((t) => t.disposition?.default && main(t)) ||
        eligible.find(main) ||
        english[0] ||
        russian[0] ||
        eligible.find((t) => t.disposition?.default) ||
        eligible[0];
  if (!selected) throw new Unavailable('No supported audio track is available.');
  const copyAudio = selected.codec_name === 'aac' && selected.channels <= 2;
  const webm =
    probe.format.format_name.includes('webm') &&
    ['vp9', 'av1'].includes(videoCodec) &&
    ['opus', 'vorbis'].includes(selected.codec_name);
  const nativeDolby =
    ['ac3', 'eac3'].includes(selected.codec_name) &&
    caps[selected.codec_name] === true &&
    selected.channels > 0 &&
    selected.channels <= 6;
  const single = streams.filter((t) => t.codec_type === 'audio').length === 1;
  // The browser would read the same decode-order timestamps from the file.
  const rebuildPts = video.unorderedPts === true;
  const mp4 =
    !rebuildPts &&
    single &&
    probe.format.format_name.includes('mp4') &&
    (copyAudio || (nativeDolby && !choice.bridge));
  // A direct Dolby Vision stream is only safe in the original player.
  // Travel needs a known SDR or backwards-compatible HDR base to encode.
  const { range, stripDV } = picture(video, codec, caps, mp4 && !isTravelMode(choice.streamMode));
  if (choice.picture && choice.picture !== 'auto') {
    const tag = { SDR: 'sdr', HDR10: 'hdr10', HLG: 'hlg', 'Dolby Vision': 'dv' }[range];
    if (choice.picture === 'hdr' ? tag === 'sdr' : choice.picture !== tag) throw fault('FILTER');
  }
  const direct = !stripDV && ((single && webm) || mp4);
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
    audio: eligible.map(trackName),
    selectedAudio: selected.index,
    direct,
    webm,
    range,
    stripDV,
    rebuildPts,
    dolbyAudio: dolby[selected.codec_name],
    copyAudio,
  };
}

// Never give FFmpeg a URL, authorization header or filename from a provider.
// This private, per-session gateway only reads the already selected byte stream.
function upstream(source, range, signal, timing) {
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
    if (timing)
      req.once('socket', (socket) => {
        if (socket.connecting)
          socket.once(url.protocol === 'https:' ? 'secureConnect' : 'connect', () => {
            timing.connectMs = performance.now() - timing.start;
          });
      });
    req.on('error', reject);
    req.setTimeout(timing?.deepCheck ? 60000 : 15000, () => req.destroy(Error('Media stalled')));
  });
}
async function copyBytes(source, req, res, signal, rate, budget, webm) {
  const range = req.headers.range;
  if (range && !/^bytes=\d*-\d*$/.test(range)) return res.writeHead(416).end();
  if (budget && budget.remaining <= 0) return res.writeHead(416).end();
  const cancel = new AbortController();
  res.once('close', () => {
    if (!res.writableFinished) cancel.abort();
  });
  const active = AbortSignal.any([signal, cancel.signal]);
  const stream = await upstream(source, range, active);
  const headers = {
    'Content-Type': rate ? (webm ? 'video/webm' : 'video/mp4') : 'application/octet-stream',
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
  if (budget) {
    // One allowance covers all demuxer seeks in this analysis, including
    // parallel requests. Keep a reference until the last response is closed.
    const bounded = new Transform({
      transform(chunk, encoding, done) {
        if (chunk.length > budget.remaining) {
          budget.remaining = 0;
          return done(Error('Analysis byte limit'));
        }
        budget.remaining -= chunk.length;
        done(null, chunk);
      },
    });
    return pipeline(stream, bounded, res, { signal: active });
  }
  if (!rate) {
    // Backpressure is intentional when the browser is paused or has a full
    // buffer. Time out an origin only while FFmpeg is asking for more data.
    stream.on('pause', () => stream.socket?.setTimeout(0));
    stream.on('resume', () => stream.socket?.setTimeout(15000));
    return pipeline(stream, res, { signal: active });
  }
  // Cap direct progressive reads to a short startup burst and playback speed.
  const start = Date.now();
  let bytes = 0;
  for await (const chunk of stream) {
    bytes += chunk.length;
    const wait = (bytes / rate - 12) * 1000 - (Date.now() - start);
    if (wait > 0) await delay(wait, undefined, { signal: active });
    if (!res.write(chunk)) await once(res, 'drain', { signal: active });
  }
  res.end();
}
async function measure(source, signal, deepCheck) {
  const start = performance.now();
  const timing = { start, connectMs: null, deepCheck };
  const stream = await upstream(source, 'bytes=0-4194303', signal, timing);
  const range = /^bytes 0-(\d+)\/(\d+)$/.exec(stream.headers['content-range']);
  const total = Number(range?.[2]);
  const target = Math.min(4 * MiB, total);
  if (
    stream.statusCode !== 206 ||
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    Number(range[1]) !== target - 1
  ) {
    stream.destroy();
    throw new Unavailable('The source does not support seeking.');
  }
  const hash = createHash('sha256').update(String(total) + ':');
  const intervals = [];
  let bytes = 0,
    firstByteMs,
    last = start,
    warm,
    warmBytes;
  for await (const chunk of stream) {
    const now = performance.now();
    firstByteMs ??= now - start;
    hash.update(chunk);
    if (bytes + chunk.length > target) throw new Unavailable('The source returned an invalid byte range.');
    if (Math.floor((bytes + chunk.length) / MiB) > Math.floor(bytes / MiB)) {
      intervals.push(now - last);
      last = now;
    }
    bytes += chunk.length;
    if (!warm && bytes >= MiB) {
      warm = now;
      warmBytes = bytes;
    }
  }
  if (bytes !== target || !stream.complete)
    throw new Unavailable('The source stalled during the delivery check.');
  const end = performance.now();
  const startup = (bytes * 8) / (1000 * Math.max(1, end - start));
  const sustained =
    bytes > warmBytes ? ((bytes - warmBytes) * 8) / (1000 * Math.max(1, end - warm)) : startup;
  // Compare consecutive equal-sized delivery intervals after warm-up.
  const jitterMs =
    intervals.length < 3
      ? null
      : intervals.slice(2).reduce((sum, n, i) => sum + Math.abs(n - intervals[i + 1]), 0) /
        (intervals.length - 2);
  return {
    total,
    hash,
    mbps: Math.min(sustained, startup * 2),
    firstByteMs,
    connectMs: timing.connectMs,
    jitterMs,
  };
}

// Additional evidence for resuming across two paths to the same release.
// A sample is never a cache validator. Only validated representations can
// share cached bytes. A failed optional tail read must not fail playback.
async function sampleDigest({ hash, total }, s) {
  if (total <= 4 * MiB) return hash.digest('hex');
  const size = 64 * 1024;
  const range = total - size + '-' + (total - 1);
  const signal = AbortSignal.any([s.signal, AbortSignal.timeout(3000)]);
  let stream;
  try {
    stream = await upstream({ url: s.input }, 'bytes=' + range, signal);
    if (stream.statusCode !== 206 || stream.headers['content-range'] !== 'bytes ' + range + '/' + total)
      return null;
    let bytes = 0;
    for await (const chunk of stream) {
      if ((bytes += chunk.length) > size) return null;
      hash.update(chunk);
    }
    return bytes === size && stream.complete ? hash.digest('hex') : null;
  } catch {
    s.signal.throwIfAborted();
    return null;
  } finally {
    stream?.destroy();
  }
}
function run(command, args, session) {
  session.signal.throwIfAborted();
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
async function inspect(url, session, fields) {
  const child = run('ffprobe', [...input, ...fields, '-of', 'json', '-i', url], session);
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
// Rebuild presentation times from the picture order in the bitstream and
// list the first packets as seconds. The filter adds a start-dependent delay,
// so every caller measures the same packets that it is about to convert.
const PACKETS = 48;
function rebuilt(session, seek, index) {
  const args = [
    '-nostdin', ...input, ...seek, '-bsf:' + index, 'dts2pts', '-i', session.input,
    '-map', '0:' + index, '-c', 'copy', '-frames:v', String(PACKETS), '-f', 'framecrc', '-',
  ];
  return packets(session, args);
}
function packets(session, args) {
  const child = run('ffmpeg', args, session);
  const parts = [];
  child.stdout.on('data', (piece) => parts.push(piece));
  const rows = once(child, 'close').then(([code]) => {
    if (code !== 0) throw Error('Timestamp worker failed');
    const lines = Buffer.concat(parts).toString().split(/\r?\n/);
    const base = /^#tb 0: (\d+)\/(\d+)$/.exec(lines.find((line) => line.startsWith('#tb 0:')) || '');
    if (!base) throw Error('Timestamp worker failed');
    const unit = base[1] / base[2];
    return lines
      .filter((line) => /^0,/.test(line))
      .map((line) => line.split(',').map(Number))
      .filter(([, dts, pts]) => Number.isFinite(dts) && Number.isFinite(pts))
      .map(([, dts, pts]) => ({ dts: dts * unit, pts: pts * unit }));
  });
  rows.catch(() => {});
  return { child, rows };
}
// Where a copy from this seek really starts: at the keyframe before it.
function firstPacket(session, seek, index) {
  const args = [
    '-nostdin', ...input, ...seek, '-i', session.input,
    '-map', '0:' + index, '-c', 'copy', '-frames:v', '1', '-f', 'framecrc', '-',
  ];
  return packets(session, args);
}
// Move the rebuilt times back so that the earliest picture is shown as soon
// as it is decoded. A start at the beginning and a start after a seek then
// agree on every picture, and sound stays aligned. Shift both clocks so a
// later picture can never be presented before it is decoded.
function timestampFilter(index, rows) {
  const delay = rows.length ? Math.min(...rows.map((row) => row.pts - row.dts)) : 0;
  const shift = delay > 0.0005 ? '-' + delay.toFixed(6) + '/TB' : '';
  return ['-bsf:' + index, 'dts2pts' + (shift ? ',setts=pts=PTS' + shift + ':dts=DTS' + shift : '')];
}
// Some MP4 remuxes lose the composition offsets of a stream with reordered
// pictures. Every picture then carries its decode time, and a browser shows
// B-pictures out of order or drops them as late. Only the MP4 family is
// checked: equal packet times prove the loss there, and other containers
// would need a second read before the first frame of every title.
async function unorderedPts(session, format, video) {
  if (
    !(video.has_b_frames > 0) ||
    !['h264', 'hevc'].includes(video.codec_name) ||
    !format?.format_name?.includes('mp4')
  )
    return false;
  try {
    const { packets } = await inspect(session.input, session, [
      '-select_streams',
      String(video.index),
      '-read_intervals',
      '%+#24',
      '-show_entries',
      'packet=pts,dts',
    ]);
    if (!(packets?.length >= 12) || !packets.every((p) => Number.isFinite(p.pts) && p.pts === p.dts))
      return false;
    // Equal times are correct for a stream that never reorders. Confirm that
    // the pictures themselves are stored out of display order.
    const rows = await rebuilt(session, [], video.index).rows;
    return rows.some((row) => Math.abs(row.pts - row.dts - (rows[0].pts - rows[0].dts)) > 0.0005);
  } catch {
    // This check is optional. An older FFmpeg cannot rebuild the times, and
    // a failed read here must not reject a file that the main probe accepted.
    session.signal.throwIfAborted();
    return false;
  }
}
async function probe(url, session) {
  const result = await inspect(url, session, ['-show_streams', '-show_format']);
  const video = result.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  if (video && (await unorderedPts(session, result.format, video))) video.unorderedPts = true;
  // Matroska can omit the transfer function at the container level even
  // when the HEVC pictures contain it. Inspect a bounded group of packets.
  if (video && /10/.test(video.pix_fmt) && !video.color_transfer) {
    const { frames } = await inspect(url, session, [
      '-select_streams',
      String(video.index),
      '-read_intervals',
      '%+#10',
      '-show_frames',
      '-show_entries',
      'frame=color_transfer,color_primaries',
    ]);
    const tagged = frames?.find((f) => f.color_transfer);
    if (tagged) {
      video.color_transfer = tagged.color_transfer;
      video.color_primaries ??= tagged.color_primaries;
    }
  }
  return result;
}
function cueRows(vtt, from, end) {
  const clock = (stamp) => stamp.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const rows = [];
  for (const block of vtt.replaceAll('\r', '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => line.includes('-->'));
    const time = at < 0 ? null : /^((?:\d+:)?\d\d:\d\d\.\d{3}) --> ((?:\d+:)?\d\d:\d\d\.\d{3})/.exec(lines[at]);
    if (!time) continue;
    const start = clock(time[1]);
    const stop = Math.min(clock(time[2]), start + 30);
    // The browser reads this as WebVTT cue text, so markup stays inert.
    const text = lines.slice(at + 1).join('\n').replace(/\{\\[^}]*\}/g, '').trim().slice(0, 600);
    if (!text || !(stop > start) || start >= end || stop <= from) continue;
    rows.push([Math.round(start * 1000) / 1000, Math.round(stop * 1000) / 1000, text]);
    if (rows.length >= 400) break;
  }
  return rows.sort((a, b) => a[0] - b[0]);
}
// A subtitle track is spread through the whole file. Read only the part
// around the playback position: the same bytes playback needs anyway. FFmpeg
// cannot tell when a sparse track has passed a time, so the copied video
// packets are listed alongside and reading stops when they pass the window.
export async function cues(s, index, start, signal) {
  if (
    !s.input ||
    !textTracks(s.probe).some((t) => t.index === index) ||
    !Number.isSafeInteger(start) ||
    start < 0 ||
    start % CUE_WINDOW ||
    !(start < s.duration)
  )
    throw new Unavailable('No such subtitles.');
  const store = (s.cues ||= new Map());
  const key = index + ':' + start;
  if (store.has(key)) return store.get(key);
  // The latest position wins. A viewer who seeks no longer needs the old one.
  s.cueJob?.abort();
  const job = (s.cueJob = new AbortController());
  const stop = AbortSignal.any([s.signal, job.signal, AbortSignal.timeout(25000), ...(signal ? [signal] : [])]);
  stop.throwIfAborted();
  const from = Math.max(0, start - CUE_LEAD);
  const end = start + CUE_WINDOW;
  const child = spawn(
    'ffmpeg',
    [
      '-nostdin', ...input, '-ss', String(from), '-copyts', '-start_at_zero', '-i', s.input,
      '-map', '0:' + index, '-c:s', 'webvtt', '-flush_packets', '1', '-f', 'webvtt', 'pipe:1',
      '-map', '0:' + s.videoIndex, '-c', 'copy', '-flush_packets', '1', '-f', 'framecrc', 'pipe:2',
    ],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal: stop },
  );
  child.on('error', () => {});
  s.workers.add(child);
  child.once('close', () => {
    s.workers.delete(child);
    if (s.cueJob === job) s.cueJob = null;
  });
  const parts = [];
  let size = 0,
    passed = false,
    unit = null,
    rest = '';
  child.stdout.on('data', (piece) => {
    if ((size += piece.length) > MiB) child.kill();
    else parts.push(piece);
  });
  child.stderr.on('data', (piece) => {
    const lines = (rest + piece).split(/\r?\n/);
    rest = lines.pop().slice(0, 400);
    for (const line of lines) {
      const base = /^#tb 0: (\d+)\/(\d+)$/.exec(line);
      if (base) unit = base[1] / base[2];
      const packet = unit && /^0,\s*(-?\d+),/.exec(line);
      if (packet && packet[1] * unit >= end + 1.5 && !passed) {
        passed = true;
        child.kill();
      }
    }
  });
  const [code] = await once(child, 'close');
  if ((!passed && code !== 0) || size > MiB) {
    stop.throwIfAborted();
    throw Error('Subtitle worker failed');
  }
  const rows = cueRows(Buffer.concat(parts).toString(), from, end);
  if (store.size >= 240) store.delete(store.keys().next().value);
  store.set(key, rows);
  return rows;
}
function playlist(duration, length = SEG, prefix = '') {
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:3',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    '#EXT-X-TARGETDURATION:' + length,
    '#EXT-X-MEDIA-SEQUENCE:0',
  ];
  for (let i = 0; i * length < duration; i++)
    lines.push('#EXTINF:' + Math.min(length, duration - i * length).toFixed(4) + ',', prefix + i + '.ts');
  return lines.concat('#EXT-X-ENDLIST', '').join('\n');
}

// A decoder failure after startup can strand mobile WebKit on a valid HEVC
// file. Reuse the same bytes and selected track, and make every six-second
// segment independently decodable. Never strip HDR or ignore an explicit tier.
function repairOutput(s, request) {
  s.repair = false;
  s.inputQuality = undefined;
  if (
    request.repair !== true ||
    request.capabilities?.h264 !== true ||
    s.videoCodec !== 'hevc' ||
    s.range !== 'SDR' ||
    s.width > 4096 ||
    s.height > 2304
  )
    return;
  const scale = Math.min(1, 1920 / s.width, 1080 / s.height);
  const even = (n) => Math.round((n * scale) / 2) * 2;
  const width = even(s.width), height = even(s.height);
  const quality = qualityFor(width, height);
  if (!quality || (request.quality !== 'auto' && request.quality !== quality)) return;
  Object.assign(s, {
    repair: true,
    inputQuality: s.quality,
    width,
    height,
    quality,
    videoCodec: 'h264',
    direct: false,
    copyAudio: false,
  });
}

function bridgeVideo(s, n) {
  // A piece that starts between keyframes is parsed on its own as well.
  if (s.split)
    return [
      '-c:v', 'copy',
      '-bsf:v',
      [
        s.videoCodec + '_mp4toannexb',
        ...(s.stripDV ? ['dovi_rpu=strip=1'] : []),
        'dump_extra=freq=all',
      ].join(','),
    ];
  if (!s.repair)
    return [
      '-c:v', 'copy',
      // Open GOPs can start a segment on a non-IDR picture. Supply SPS/PPS
      // there too so the browser can parse that segment independently.
      ...(s.videoCodec === 'h264' ? ['-bsf:v', 'h264_mp4toannexb,dump_extra=freq=keyframe'] : []),
      ...(s.stripDV ? ['-bsf:v', 'dovi_rpu=strip=1'] : []),
    ];
  return [
    '-vf', 'scale=' + s.width + ':' + s.height + ':flags=fast_bilinear',
    '-c:v', 'libx264', '-threads:v', '6', '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p', '-crf', '20', '-maxrate', '8500k', '-bufsize', '12000k',
    '-bf', '0', '-g', '600', '-sc_threshold', '0', '-forced-idr', '1',
    '-force_key_frames', 'expr:gte(t,' + n * SEG + '+n_forced*' + SEG + ')',
  ];
}

// FFmpeg pushes one transport segment at a time to a private RAM sink.
// Backpressure on the next request stops the demuxer when the player stops reading.
class Segments {
  constructor(session, variant) {
    this.s = session;
    this.variant = variant;
    this.incoming = new Map();
    this.early = 0;
    this.head = [];
  }
  reset() {
    this.child?.kill();
    this.child = null;
    for (const { req } of this.incoming.values()) req.destroy();
    this.incoming.clear();
    this.serial = null;
    this.last = null;
    this.early = 0;
    this.head = [];
    this.pending?.reject(Error('Read interrupted'));
    this.pending = null;
  }
  start(n) {
    this.reset();
    const s = this.s;
    const serial = (this.serial = randomBytes(12).toString('hex'));
    this.next = n;
    // Retain the keyframe preroll on both tracks. Accurate input seek
    // trims the re-encoded audio but keeps copied video, which can leave
    // the first TS segment silent and trigger Shaka 3018 on long GOPs.
    // In repair mode both tracks are re-encoded at the requested time.
    const seek = [
      ...(s.repair || this.variant ? [] : ['-noaccurate_seek']),
      '-ss',
      String(n * span(s)),
      '-copyts',
      '-start_at_zero',
    ];
    const whole = s.split && n > 0;
    if (!s.rebuildPts && !whole) return this.convert(n, serial, seek, []);
    // Measure this exact starting point first. The short worker holds the
    // child slot so a repeated request waits instead of starting another.
    const measure = s.rebuildPts ? rebuilt(s, seek, s.videoIndex) : firstPacket(s, seek, s.videoIndex);
    this.child = measure.child;
    measure.rows.then(
      (rows) => {
        if (this.child !== measure.child) return;
        // The copy starts at the keyframe before the requested time. Count the
        // pieces from there, and hand them over together as the first one.
        if (whole && rows.length)
          this.early = Math.min(n, Math.max(0, Math.floor(n - rows[0].pts / SPLIT + 0.05)));
        this.convert(n, serial, seek, s.rebuildPts ? timestampFilter(s.videoIndex, rows) : []);
      },
      () => {
        if (this.child !== measure.child) return;
        this.child = null;
        this.ended();
      },
    );
  }
  convert(n, serial, seek, timestamps) {
    const s = this.s;
    const args = [
      '-nostdin',
      ...input,
      ...seek,
      ...timestamps,
      '-i',
      s.input,
      '-map',
      '0:' + s.videoIndex,
      '-map',
      '0:' + s.selectedAudio,
      '-map_metadata',
      '-1',
      ...(this.variant ? travelVideo(s, this.variant, n) : [
        ...bridgeVideo(s, n),
        ...(s.copyAudio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k', '-ac', '2']),
      ]),
      '-f',
      'segment',
      '-segment_format',
      'mpegts',
      '-segment_format_options',
      'mpegts_copyts=1',
      '-segment_start_number',
      String(n - this.early),
      '-segment_time',
      String(span(s)),
      ...(s.split ? ['-break_non_keyframes', '1'] : []),
      s.input + '/' + serial + '/%d.ts',
    ];
    const child = (this.child = run('ffmpeg', args, s));
    child.once('close', () => {
      if (this.child === child) {
        this.child = null;
        this.ended();
      }
    });
  }
  // The converter is gone. Hand over what was collected for the requested piece.
  ended() {
    if (this.child || this.incoming.has(this.next - this.early)) return;
    if (this.head.length && this.pending) this.deliver(this.next, [], this.pending);
    else this.pending?.reject(Error('Conversion failed'));
  }
  deliver(n, parts, pending) {
    const all = [...this.head, ...parts];
    this.last = { n, parts: all, size: all.reduce((sum, part) => sum + part.length, 0) };
    this.early = 0;
    this.head = [];
    this.pending = null;
    this.next = n + 1;
    pending.resolve(this.last);
  }
  async receive(req, res, serial, n) {
    // A short POST can fit entirely in the socket buffer. FFmpeg can then
    // open another segment before Chrome requests the first one. Keep the
    // sockets paused until requested, bounded independently of file size.
    const due = this.next - this.early;
    if (this.serial !== serial || n < due || n > due + 6 || this.incoming.has(n))
      return req.destroy();
    this.incoming.set(n, { req, res });
    this.consume();
  }
  consume() {
    const n = this.next - this.early;
    const item = this.incoming.get(n);
    const pending = this.pending;
    if (!item || !pending || item.reading) return;
    item.reading = true;
    this.read(item, n, pending).catch(() => {
      if (this.pending === pending) this.reset();
    });
  }
  async read({ req, res }, n, pending) {
    let size = 0;
    const parts = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw Error('Segment too large');
      parts.push(chunk);
    }
    if (this.pending !== pending) return;
    this.incoming.delete(n);
    // The last piece takes whatever is left of the film.
    const last = this.s.split && (this.next + 1) * SPLIT >= this.s.duration;
    if (this.early > 0 || (last && (this.child || this.incoming.has(n + 1)))) {
      this.head.push(...parts);
      if (this.head.reduce((sum, part) => sum + part.length, 0) > 2 * limit) throw Error('Segment too large');
      this.early--;
      res.end();
      if (this.child || this.incoming.has(n + 1)) this.consume();
      else this.ended();
      return;
    }
    res.end();
    this.deliver(n, parts, pending);
  }
  // A browser with nothing buffered before this piece needs its keyframe too.
  get(n, fresh = false) {
    if (fresh && this.s.split) this.start(n);
    if (this.last?.n === n) return Promise.resolve(this.last);
    if (this.next !== n || (!this.child && !this.incoming.has(n - this.early))) this.start(n);
    if (this.pending) return this.pending.promise;
    this.last = null;
    const pending = (this.pending = Promise.withResolvers());
    const timer = setTimeout(() => {
      if (this.pending === pending) this.reset();
    }, 22000);
    this.consume();
    return pending.promise.finally(() => clearTimeout(timer));
  }
}
export async function prepare(s, source, request) {
  s.signal.throwIfAborted();
  const gateway = (s.gateway = http.createServer((req, res) => {
    if (req.url === s.path && req.method === 'GET') {
      copyBytes(source, req, res, s.signal, null, s.analysisBudget).catch(() => res.destroy());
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
  gateway.listen({ port: 0, host: '127.0.0.1', signal: s.signal });
  await once(gateway, 'listening', { signal: s.signal });
  s.signal.throwIfAborted();
  s.input = 'http://127.0.0.1:' + gateway.address().port + s.path;
  s.stage?.('delivery');
  const measured = await measure(source, s.signal, s.deepCheck);
  // The cache gateway can replay hits at disk speed or release entire blocks
  // at once. Use timings from the origin before probe seeks skew the sample.
  const cached = s.cache?.status();
  const origin = cached?.cacheable ? (cached.networkBytes > 0 ? cached : null) : measured;
  for (const key of ['connectMs', 'firstByteMs', 'mbps', 'jitterMs']) s[key] = origin?.[key] ?? null;
  s.stage?.('probe');
  s.probe = await probe(s.input, s);
  s.signal.throwIfAborted();
  s.stage?.('codec');
  const meta = analyze(s.probe, request.capabilities || {}, request.quality, request);
  Object.assign(s, meta, {
    source,
    rate: measured.total / meta.duration,
    bytes: measured.total,
  });
  if (s.preparing) {
    s.measurement = measured;
    // A title-page check stands in for Play, so it holds a source to the same speed.
    if (request.warm && tooSlow(s, request)) {
      s.stage?.('delivery');
      throw new Unavailable('Delivery is too slow for this source.');
    }
    return;
  }
  await startPrepared(s, request, measured);
}
function tooSlow(s, request) {
  const bitrate = (s.rate * 8) / 1e6;
  const ready = s.cache?.status();
  // Decoder checks can already have the entire clip or a playable head
  // in memory. These bytes are not yet committed to the cache.
  const prefix = s.cache?.probePrefix?.();
  if (prefix != null && prefix === s.bytes) return false;
  const runway = prefix != null ? prefix / s.rate : ready?.runway ?? (ready?.contiguous || 0) / s.rate;
  // Device downlink applies to the small rendition only. Still check that
  // the PC can read the original release at its actual rate.
  const network = isTravelMode(request.streamMode) ? Infinity : request.capabilities?.mbps || Infinity;
  return !ready?.complete && runway < 30 && Math.min(s.mbps ?? Infinity, network) < bitrate * 1.12;
}
// A live Prepare already measured and probed this exact stream. Keep its
// engine, gateway and in-flight blocks, but recheck the playing device.
export async function startPrepared(s, request, measured = s.measurement) {
  delete s.measurement;
  if (tooSlow(s, request)) {
    s.stage?.('delivery');
    throw new Unavailable('Delivery is too slow for this source.');
  }
  // A torrent file already has a validated content identity. A secondary
  // cross-release fingerprint should not cause a tail seek before frame one.
  if (s.engine && s.identity && request.deferSample) {
    s.finishSample = async () => {
      s.sample = await sampleDigest(measured, s);
    };
  } else s.sample = await sampleDigest(measured, s);
  await chooseTransport(s, request);
}
export async function chooseTransport(s, request) {
  s.signal.throwIfAborted();
  s.stage?.('codec');
  s.segments?.reset();
  s.segments = null;
  s.native = null;
  Object.assign(s, analyze(s.probe, request.capabilities || {}, request.quality, request));
  s.stage?.('transport');
  s.travel = travelOutput(s, request.streamMode);
  if (s.travel) {
    if (request.capabilities?.h264 !== true)
      throw new Unavailable('Data saver needs H.264. Choose Original on this device.');
    // Keep source dimensions and codec for the cache, source health and
    // resume logic. Only the browser rendition is smaller.
    Object.assign(s, { direct: false, repair: false, inputQuality: undefined, split: false, copyAudio: false });
    return;
  }
  repairOutput(s, request);
  s.split = request.split === true && !s.repair && !s.direct && s.rate * 8 >= SPLIT_FROM;
  if (s.repair) {
    s.segments = new Segments(s);
    return;
  }
  if (s.direct) return;
  // Reordered pictures at open GOP boundaries can leave holes in the native
  // timeline. Keep the original PTS for HEVC and potentially reordered AVC.
  const video = s.probe.streams.find((t) => t.index === s.videoIndex);
  const bridge = s.range !== 'SDR' || s.videoCodec === 'hevc' || video?.has_b_frames !== 0;
  if (!bridge && !request.bridge && s.engine && s.probe.format.format_name.includes('matroska')) {
    try {
      const hls = await s.engine.hls(s.file.id, s.ordinal, s.signal);
      s.signal.throwIfAborted();
      if (
        s.width === hls.width &&
        s.height === hls.height &&
        hls.videoCodec === s.videoCodec &&
        Math.abs(hls.duration - s.duration) < 1
      ) {
        s.native = hls;
        s.split = false;
        return;
      }
    } catch {
      s.signal.throwIfAborted();
    }
  }
  s.segments = new Segments(s);
}
export async function output(s, name, req, res) {
  if (s.travel) {
    if (name === 'index.m3u8') {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      return res.end(master(s.travel));
    }
    const file = /^([a-z]+)(?:\.m3u8|-(\d{1,5})\.ts)$/.exec(name);
    const level = file && s.travel.variants.find(v => v.id === file[1]);
    if (!level) return res.writeHead(404).end();
    if (!file[2]) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      return res.end(playlist(s.duration, travelSpan, level.id + '-'));
    }
    if (+file[2] * travelSpan >= s.duration) return res.writeHead(404).end();
    // Even an adaptive playlist runs just one on-demand encoder. Changing
    // levels seeks to the same segment in the same file and drops the old worker.
    if (s.segments?.variant !== level) {
      s.segments?.reset();
      s.segments = new Segments(s, level);
    }
    name = file[2] + '.ts';
  }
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
  if (s.direct && name === (s.webm ? 'video.webm' : 'video.mp4'))
    return copyBytes(s.source, req, res, s.signal, s.rate, undefined, s.webm);
  if (name === 'index.m3u8' && s.segments) {
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    return res.end(playlist(s.duration, span(s)));
  }
  const part = /^(\d+)\.ts$/.exec(name);
  if (part && s.segments && +part[1] * span(s) < s.duration) {
    const { parts, size } = await s.segments.get(+part[1], /[?&]fresh=1(?:&|$)/.test(req.url || ''));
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
  await Promise.all([...closed, s.engine?.stop(), s.cache?.close()]);
}
