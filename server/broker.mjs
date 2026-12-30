import identities from './ids.json' with { type: 'json' };
import { randomBytes } from 'node:crypto';
import {
  lookup,
  discover,
  freeOptions,
  selectFile,
  fallbackMovies,
  combineMovies,
  trackerOptions,
} from './sources.mjs';
import { autoDownloads, clearWatched, following, releaseWatched } from './auto-downloads.mjs';
import { preparationRecord } from './prepare-resume.mjs';
import { Engine, SHORTLIST } from './engine.mjs';
import { torrentShelf, exactVideo } from './torrents.mjs';
import { validStreamMode } from './travel.mjs';
import {
  prepare, startPrepared, chooseTransport, qualityFor, output, dispose, Unavailable, cues, textTracks, CUE_WINDOW,
} from './media.mjs';
import { Conflict, progressKey } from './library.mjs';

const token = () => randomBytes(24).toString('hex');
const clock = () => new Date().toISOString();
const base = (s) => '/media/' + s.session + '/';

const maxCaption = 1024 * 1024;
function captions(s, files) {
  const prefix = s.file.path.replace(/\.[^.]+$/, '').toLowerCase();
  return files
    .flatMap((f) => {
      if (f.length > maxCaption || !f.path.toLowerCase().startsWith(prefix)) return [];
      const ext = /^(?:\.([a-z]{2,3}))?\.(srt|vtt)$/i.exec(f.path.slice(prefix.length));
      if (!ext) return [];
      const language = ext[1]?.toLowerCase() || 'und';
      return [{ file: f.id, language, label: language.toUpperCase() + ' · ' + ext[2].toUpperCase() }];
    })
    .slice(0, 16);
}
async function caption(s, index, res) {
  const file = s.captions[index];
  if (!file) return res.writeHead(404).end();
  const { url, headers } = s.engine.stream(file.file);
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.any([s.signal, AbortSignal.timeout(12000)]),
    redirect: 'error',
  });
  if (!response.ok) throw Error('Caption request failed');
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    if ((size += chunk.length) > maxCaption) throw Error('Caption too large');
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)).replaceAll('\r', '');
  const vtt = text.startsWith('WEBVTT')
    ? text
    : 'WEBVTT\n\n' + text.replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, '$1.$2');
  if (!vtt.includes('-->')) throw Error('Invalid captions');
  res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
  res.end(vtt);
}

async function cueWindow(s, index, start, res) {
  const viewer = new AbortController();
  res.once('close', () => viewer.abort());
  try {
    const rows = await cues(s, index, start, viewer.signal);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
    res.end(JSON.stringify({ start, end: start + CUE_WINDOW, cues: rows }));
  } catch (error) {
    if (!res.headersSent) res.writeHead(error instanceof Unavailable ? 404 : 503).end();
  }
}

function view(s, sources, position, revision) {
  const { session, key, quality, width, height, videoCodec, audio, selectedAudio, duration, cut, checkedAt } =
    s;
  return {
    session,
    key,
    quality,
    width,
    height,
    videoCodec,
    dynamicRange: s.range,
    repair: s.repair,
    split: s.split || undefined,
    travel: s.travel,
    audioOutput: s.travel ? 'AAC stereo' : s.dolbyAudio && (s.direct ? s.dolbyAudio : s.native ? undefined : 'AAC stereo'),
    audio,
    selectedAudio,
    duration,
    cut,
    checkedAt,
    transport: s.direct ? 'direct' : s.native ? 'native' : 'bridge',
    position,
    revision,
    sources,
    moreSources: s.moreSources,
    start: 0,
    url: base(s) + (s.direct ? (s.webm ? 'video.webm' : 'video.mp4') : 'index.m3u8'),
    mime: s.direct ? (s.webm ? 'video/webm' : 'video/mp4') : 'application/vnd.apple.mpegurl',
    subtitles: [
      ...s.captions.map(({ language, label }, i) => ({
        language,
        label,
        url: base(s) + 'sub-' + i + '.vtt',
      })),
      // Tracks inside the file are read a window at a time while it plays.
      ...textTracks(s.probe).map(({ index, language, label }) => ({
        language,
        label,
        cues: base(s) + 'cc-' + index + '-',
        window: CUE_WINDOW,
      })),
    ],
  };
}

import { MediaCache, privateStorage } from './cache.mjs';
import { Health, fault, classify, messages } from './health.mjs';
import { Timelines } from './resume.mjs';

const clamp = (value, def, min, max) =>
  Number.isSafeInteger(value) ? Math.max(min, Math.min(max, value)) : def;
const mode = (s) => (s.direct ? 'direct' : s.native ? 'native' : 'bridge');
const stages = {
  engine: 'Starting the player',
  metadata: 'Waiting for a file list',
  file: 'Verifying the selected file',
  delivery: 'Measuring delivery',
  codec: 'Checking compatibility',
  probe: 'Checking picture and sound',
  alignment: 'Matching your last scene',
  transport: 'Setting up playback',
  provider: 'Finding sources',
  cache: 'Checking cached data',
};
function data(s) {
  const t = s.cache?.status() || {};
  return {
    provider: s.provider,
    indexer: s.indexer,
    hasEnglish: s.audio?.some((t) => /^en(g)?(-|$)/i.test(t.language)),
    hasRussian: s.audio?.some((t) => /^ru(s)?(-|$)/i.test(t.language)),
    fileIndex: s.file?.id ?? t.fileIndex,
    firstByteMs: t.firstByteMs ?? s.firstByteMs,
    connectMs: t.connectMs ?? s.connectMs,
    jitterMs: t.jitterMs ?? s.jitterMs,
    mbps: t.mbps ?? s.mbps,
    bitrate: s.rate ? (s.rate * 8) / 1e6 : null,
    peers: s.peers,
    swarmMbps: s.swarmMbps,
    runway: t.runway,
    codec: s.videoCodec,
    range: s.range,
    audioCodec: s.probe?.streams?.find((t) => t.index === s.selectedAudio)?.codec_name,
    quality: s.quality,
    audio: s.language,
    transport: s.repair ? 'avc' : s.quality ? mode(s) : undefined,
    timestamps: s.rebuildPts ? 'rebuilt' : undefined,
  };
}

// Two releases a viewer would not tell apart by what was asked for: same
// resolution, same English, HDR, Dolby Vision and surround hints.
const alike = (a, b) =>
  a.quality === b.quality &&
  Boolean(a.english) === Boolean(b.english) &&
  Boolean(a.hdrHint) === Boolean(b.hdrHint) &&
  Boolean(a.dvHint) === Boolean(b.dvHint) &&
  Boolean(a.audioHints?.length) === Boolean(b.audioHints?.length);

// Well-shared releases answer sooner and download faster, and a handful of
// seeders rarely delivers at all. Keep counting past a hundred, but never
// enough to outweigh the resolution tier or an English track.
function seeded(count) {
  if (count == null) return 0;
  if (count === 0) return -14;
  return Math.min(30, Math.log2(count + 1) * 3) - (count < 5 ? 12 : 0);
}
// Formats that the PC browser and current phones play at 1080p.
const OFFLINE = { h264: true, vp9: true, hdr: false, hdrDisplay: false, uhd: false, mbps: null };
export function prioritize(rows, req, health, resume, partial, limit, skipped = new Set()) {
  const caps = req.capabilities || {};
  const preferred = req.quality === 'auto' ? (caps.uhd ? '4k' : '1080p') : req.quality;
  const exclude = new Set(Array.isArray(req.exclude) ? req.exclude : []);
  const eligible = rows.filter((c) =>
    req.key
      ? c.key === req.key
      : (!c.manual || resume?.key === c.key) &&
        !exclude.has(c.key) &&
        (!c.quality || req.quality === 'auto' || c.quality === req.quality) &&
        // The offline list keeps each film within its share of the disk.
        !(req.limitBytes > 0 && c.sizeHint > req.limitBytes && !(req.episode && c.infoHash)),
  );
  const history = new Map(eligible.map((c) => [c, health.lookup(c, caps)]));
  const options = eligible.filter((c) => {
    if (req.key || !health.deferred(c, caps, history.get(c))) return true;
    if (req.deepCheck && health.retryable(c, caps, history.get(c))) return true;
    // A timeout is weak evidence: the same swarm often answers minutes later.
    if (req.revisit && ['METADATA', 'DELIVERY'].includes(history.get(c)?.code)) return true;
    skipped.add(c.transferKey || c.key);
    return false;
  });
  const origins = health.originScores(caps);
  function rank(c) {
    const record = history.get(c);
    const english = record?.hasEnglish ?? c.english;
    const russian = record?.hasRussian ?? c.russian;
    const unsupported =
      (c.hdrHint && !caps.hdr) ||
      (c.codecHint && caps[c.codecHint] === false) ||
      (c.quality === '4k' && !caps.uhd);
    const wantsHDR = ['hdr', 'hdr10', 'hlg', 'dv'].includes(req.picture);
    const audioMatch = req.sound === 'dolby' ? c.audioHints?.length : c.audioHints?.includes(req.sound);
    return (
      (resume?.key === c.key ? 1200 : 0) +
      (partial.has(c.key) && !record?.code ? 35 : 0) +
      (origins.get(c.indexer || c.provider) ?? 0) +
      (c.disc ? 4 : 0) +
      ((record?.quality ?? c.quality) === '720p' ? -950 : 0) +
      (req.picture === 'auto' || !req.picture ? (caps.hdr && c.hdrHint ? 6 : 0) : 0) +
      ((!req.sound || req.sound === 'auto') && c.audioHints?.length ? 5 : 0) +
      (preferred === c.quality ? 55 : 0) -
      (unsupported ? 145 : 0) +
      health.rank(c, caps, record, req.deepCheck) +
      (req.picture === 'sdr' && c.hdrHint ? -65 : 0) +
      (wantsHDR && (req.picture === 'dv' ? c.dvHint : c.hdrHint) ? 90 : 0) +
      (audioMatch ? 60 : 0) +
      (req.englishOnly && english ? 25 : 0) +
      (c.dvHint && !caps.hdrCodecs?.dv?.length ? -18 : c.hdrHint && caps.hdr ? 5 : 0) +
      (english ? 48 : c.multi ? 7 : russian ? 2 : 0) +
      // A busy swarm listed by several directories is a useful tiebreaker.
      // Never reward an explicitly empty swarm or outweigh measured delivery.
      (c.seedHint > 0 ? Math.min(12, ((c.providers?.length || 1) - 1) * 4) : 0) +
      (c.seedHint === 0 ? -25 : 0) +
      (record?.hasEnglish === false && !req.language ? -125 : 0) +
      seeded(c.seedHint) +
      c.score
    );
  }
  // Capability hashing and historical metrics need only one pass per release.
  const scores = new Map(options.map((c) => [c, rank(c)]));
  options.sort((a, b) => scores.get(b) - scores.get(a));
  // Diversify the first few checks across indexes. Keep the best (or
  // remembered) release first and don't promote a clearly worse candidate.
  const origin = (c) => c.indexer || c.provider;
  const attempts = [];
  const tried = new Set(req.origins || []);
  while (attempts.length < limit && options.length) {
    let i = 0;
    if (!req.key && tried.size && attempts.length < 5) {
      const alternate = options.findIndex(
        (c) => !tried.has(origin(c)) && scores.get(c) >= scores.get(options[0]) - 12,
      );
      if (alternate > 0) i = alternate;
    }
    const [next] = options.splice(i, 1);
    tried.add(origin(next));
    attempts.push(next);
  }
  if (!req.key && req.quality === 'auto' && attempts.length >= 3) {
    // Reserve only the last Auto slot for 720p if an unusually large list
    // would otherwise exhaust the budget on the preferred tiers alone.
    const hd = options.find((c) => c.quality === '720p');
    if (hd && !attempts.some((c) => c.quality === '720p')) attempts[attempts.length - 1] = hd;
    // Give stable HD a regular chance when a long UHD list is unavailable.
    for (let i = 2; i < attempts.length; i += 3) {
      if (attempts.slice(i - 2, i + 1).some((c) => ['1080p', '720p'].includes(c.quality))) continue;
      const idx = attempts.findIndex((c, j) => j > i && c.quality === '1080p');
      if (idx > i) [attempts[i], attempts[idx]] = [attempts[idx], attempts[i]];
      else {
        const fallback = options.findIndex((c) => c.quality === '1080p');
        if (fallback < 0) break;
        attempts[i] = options.splice(fallback, 1)[0];
      }
    }
  }
  // Include the best competitive RuTracker result early. Preserve the
  // leader, explicit filters, known working releases and resolution tiers.
  if (!req.key && !req.origins?.has('RuTracker') && attempts.length >= 3) {
    const indexed = [...attempts, ...options]
      .filter((c) => c.indexer === 'RuTracker' && c.seedHint !== 0 && c.quality !== '720p')
      .sort((a, b) => scores.get(b) - scores.get(a))[0];
    if (indexed && !attempts.slice(0, 3).includes(indexed)) {
      const at = [2, 1].find((i) => {
        const other = attempts[i];
        return (
          other.quality === indexed.quality &&
          !other.cacheId &&
          !history.get(other)?.sustained &&
          scores.get(indexed) >= scores.get(other) - 15
        );
      });
      if (at != null) {
        const previous = attempts.indexOf(indexed);
        if (previous >= 0) attempts[previous] = attempts[at];
        attempts[at] = indexed;
      }
    }
  }
  return attempts;
}

export function broker(
  config,
  db,
  {
    fixtures,
    ttl = 45000,
    engineOptions = {},
    directory,
    cacheDirectory,
    cacheOwner,
    cacheUnavailable,
    cacheOptions,
    protectData = false,
    resumeDelayMs,
    catalogSearch,
    shared,
    offline,
    EngineClass = Engine,
  } = {},
) {
  let active = null,
    opening,
    last,
    closing,
    cache,
    activity,
    backup = null,
    job,
    jobMessage = '';
  // What the second engine has found so far, for the search status line.
  const upcoming = () => {
    if (!backup) return {};
    if (backup.delivered) return { next: 'ready' };
    if (backup.outcome) return backup.outcome.index === null ? {} : { next: 'answered' };
    return { next: 'checking', more: backup.rows.length };
  };
  const record = directory && preparationRecord(directory);
  const makeEngine = () => new EngineClass({
    gst: true, trackers: config.trackers || [], ...engineOptions, localOnly: Boolean(fixtures),
  });
  const torrents = directory && !shared ? torrentShelf(directory, makeEngine) : null;
  const resolveMedia = body => torrents && /^torrent-[a-f0-9]{64}$/.test(body?.id)
    ? torrents.media(body) : lookup(body, db.catalog());
  const selectVideo = (media, c, files) => media.direct
    ? exactVideo(media, c, files) : selectFile(media, c, files);
  const restoring = Symbol('restoring');
  let pending,
    resumeTimer,
    shuttingDown = false;
  function forget() {
    clearTimeout(resumeTimer);
    pending = null;
    if (record && !record.clear()) jobMessage = 'Could not clear the startup job. Check private storage.';
  }
  function restore(delay = resumeDelayMs) {
    if (shuttingDown || delay == null || !record || active || opening || pending) return;
    // A missing drive tells us nothing about the saved transfer. Leave its
    // ticket intact for the next startup with the original cache online.
    if (!storage().active) return;
    const ticket = record.load();
    if (!ticket) return;
    const item = storage().interrupted(ticket);
    if (!item) return forget();
    const { id, season, episode, imdb, quality } = item;
    pending = {
      ...item,
      background: true,
      resumeOnStartup: true,
      message: 'Waiting to reconnect to the same source…',
    };
    job = { status: 'working', key: ticket.key };
    const prior = pending;
    resumeTimer = setTimeout(async () => {
      if (shuttingDown || prior !== pending) return;
      if (active || opening || ticket.expires <= Date.now() || !storage().interrupted(ticket)) {
        job = null;
        return forget();
      }
      pending.message = 'Rechecking the same source…';
      const next = record.save({ ...ticket, attempts: ticket.attempts + 1 });
      try {
        if (!next) throw fault('CACHE');
        await player.api('prepare', {
          id,
          season,
          episode,
          imdb,
          quality,
          key: ticket.key,
          background: true,
          resumeOnStartup: true,
          [restoring]: next,
        });
      } catch (error) {
        if (shuttingDown || pending !== prior) return;
        pending = null;
        if (next?.attempts < 3 && ['PROVIDER', 'METADATA', 'ENGINE', 'DELIVERY'].includes(error.code)) {
          last = null;
          restore(30000);
          if (pending) return;
        }
        job.status = 'failed';
        jobMessage =
          'Could not resume this download. Verified data stays on this PC. Press Prepare to retry.';
        forget();
      }
    }, delay).unref();
  }
  const health = shared?.health ?? new Health(directory),
    timelines = shared?.timelines ?? new Timelines(directory);
  const storage =
    shared?.storage ??
    (() => {
      if (!cache) {
        cache = new MediaCache(cacheDirectory, {
          ...cacheOptions,
          unavailable: cacheUnavailable,
          expectedOwner: cacheOwner,
          keeps: offline?.keeps,
        });
        if (protectData) cache.protectPrivate(privateStorage(directory));
      }
      return cache;
    });
  function requireCache() {
    if (!storage().active) throw fault('CACHE', { message: storage().warning });
  }
  let sync;
  // A single guide lookup per playback is shared by the visible countdown
  // and the worker. Never accept the successor identity from the client.
  async function nextEpisode(s) {
    if (!s.media.episode || !s.media.season) return;
    if (!s.nextLookup || Date.now() > s.nextLookup.until) {
      const lookupNext = following(s.media, catalogSearch, s.signal, async (next) => {
        const media = lookup(next, db.catalog());
        if (storage().hint(media)) return true;
        if (!config.sources?.length) return false;
        const bound = await discover(media, { ...config, addons: [] }, s.signal);
        return bound.length > 0;
      });
      const entry = { until: Date.now() + 60000 };
      entry.promise = lookupNext.then((next) => {
        entry.result = next;
        return next;
      });
      s.nextLookup = entry;
    }
    return s.nextLookup.promise;
  }
  // Reuse ordinary heartbeat responses for progress. Do not wait for a
  // provider or expose internal release keys, URLs or resume positions.
  function nextStatus(s, next) {
    if (!next) return;
    const saved = db.progress(next);
    const watched = Boolean(saved?.duration > 0 && saved.position >= saved.duration * 0.97);
    const job = sync?.info().preparation;
    const preparing = Boolean(job && progressKey(job) === progressKey(next));
    const copy = storage().hint(lookup(next, db.catalog()), !watched && saved, s.filters.quality);
    return {
      ...next, watched, preparing,
      complete: Boolean(copy?.complete),
      bytes: (preparing && job.bytes) || copy?.bytes || 0,
      total: (preparing && job.total) || copy?.total || 0,
    };
  }
  function mayPrefetch(s) {
    if (!s?.media.episode || s.native || s.reconnecting || !s.reported.has('first')) return false;
    const cache = s.cache.status();
    if (cache.complete) return true;
    // A full current-file download owns the worker budget. Do not start a
    // second episode on another connection before this one finishes.
    if (storage().downloadMode !== 'prepare') return false;
    // A scoped request may warm the next episode before the current file
    // is complete, but never compete with a struggling foreground stream.
    if (!s.prefetch || !cache.cacheable || cache.warning || !s.rate) return false;
    // Lower continuation thresholds avoid repeated stops on small dips.
    const continuing = sync?.busy;
    // A paused or stalled episode may have no playable bytes beyond the
    // saved point. Reserve the connection for its range requests first.
    const need = Math.min(continuing ? 8 : 15, Math.max(0, s.duration - s.cache.position));
    return cache.runway >= need && (s.paused || (
      s.playerBuffer >= (continuing ? 7 : 12) &&
      cache.mbps >= (s.rate * 8 / 1e6) * (continuing ? 1.25 : 2)
    ));
  }
  async function repairBeforeNext(s) {
    const next = s.nextRequest;
    // A suspended tab might send just one heartbeat after a paused seek.
    // Release the successor's preparation slot before checking the new gap.
    await sync?.stop(next);
    if (s !== active || shuttingDown || opening || next !== s.nextRequest || !s.prefetch) return;
    await s.cache.runway?.();
    await prefetchNext(s);
  }
  async function prefetchNext(s) {
    if (!s.nextRequest || active !== s || shuttingDown || opening) return {};
    if ((!s.prefetch && storage().downloadMode !== 'saved') || !mayPrefetch(s)) {
      await sync?.stop(s.nextRequest);
      return {};
    }
    s.nextPulse = Date.now();
    return downloads().pulse({ request: s.nextRequest, capabilities: s.caps }, s.signal, s);
  }
  function downloads() {
    if (shared) throw Error('Nested sync worker');
    return (sync ??= autoDownloads({
      offline,
      storage,
      db,
      guide: catalogSearch,
      nextEpisode,
      worker: broker(config, db, {
        directory,
        fixtures,
        engineOptions,
        EngineClass,
        ttl: 150000,
        shared: { storage, health, timelines },
      }),
      foreground() {
        const watching = active && !active.preparing ? active : null;
        const allowNext = mayPrefetch(watching);
        return {
          watching,
          busy: Boolean(shuttingDown || opening || pending || closing || (active && !allowNext)),
        };
      },
    }));
  }
  const maxAttempts = clamp(config.playback?.attempts, 24, 1, 32);
  const budget = clamp(config.playback?.budgetMs, 150000, 5000, 300000);
  // Live swarms return under half of their file lists within eight seconds
  // and about three quarters within twenty. A group stops at its first match,
  // so the longer window only costs time when every member stays silent.
  const timeoutMs = clamp(config.playback?.attemptMs, 45000, 1000, 45000);
  const metadataMs = clamp(config.playback?.metadataMs, 20000, 1000, 60000);
  const custom = Boolean(config.playback?.metadataMs || config.playback?.attemptMs);
  const prepareBudget = clamp(config.playback?.budgetMs, 300000, 5000, 300000);
  const trace = (s, event, details = {}) =>
    health.trace(s.trace, event, {
      n: s.n,
      ms: Date.now() - s.started,
      totalMs: Date.now() - s.chain.start,
      ...details,
    });
  async function stop(s = active) {
    if (s && active === s) {
      active = null;
      if (s.resumeOnStartup && !shuttingDown && !s.retryPrepare) forget();
      if (s.preparing && !s.done) {
        if (job) job.status = 'cancelled';
        jobMessage = 'Preparation stopped. Verified data stays on this PC.';
      }
      const done = Promise.all([dispose(s), s.nextRequest && sync?.stop(s.nextRequest)])
        .then(() => trace(s, 'released', { workers: s.workers.size }));
      closing = done;
      try {
        await done;
      } finally {
        if (closing === done) closing = null;
      }
    } else await closing;
  }
  const timer = setInterval(
    () => {
      if (!active) return;
      // A dormant phone can keep its playback lease, but cannot renew
      // speculative network work without a live heartbeat.
      if (active.nextRequest && sync?.busy && Date.now() - active.nextPulse > 30000)
        sync.stop(active.nextRequest).catch(() => {});
      // Background Chrome can delay JS timers past the normal heartbeat
      // deadline. A paused tab renews its lease while open. Closing the tab
      // still stops immediately, and a crashed browser cannot pin it forever.
      // A title-page session only lives while that page keeps asking for it.
      const lease = active.warm && active.preparing
        ? 45000
        : active.paused ? Math.max(ttl, 15 * 60000) : active.hidden || active.travel ? Math.max(ttl, 150000) : ttl;
      if (Date.now() - active.used > lease || Date.now() > active.until) stop().catch(() => {});
    },
    Math.min(5000, ttl),
  ).unref();
  function list(rows, caps) {
    return rows.map((row) => {
      const { key, label, quality, manual, cut } = row;
      return { key, label, quality, manual, cut, ...health.check(row, caps) };
    });
  }
  async function find(media, signal, traceId, refresh = false, early) {
    const id = progressKey(media);
    const complete = storage().candidates(media);
    if (media.direct) return complete.length ? complete : [media.candidate];
    const combine = (sources) => [
      ...complete,
      ...sources.filter((r) => !complete.some((c) => c.key === r.key)),
    ];
    if (refresh || last?.id !== id || last.until <= Date.now()) {
      const reports = [];
      const started = Date.now();
      const first = Promise.withResolvers();
      let snapshot, timer;
      const offer = (read) => {
        snapshot = read;
        if (timer) return;
        timer = setTimeout(
          () => {
            timer = null;
            if (signal.aborted) return;
            const batch = combine(snapshot());
            early.latest = batch;
            if (early.accept(batch)) first.resolve(batch);
          },
          Math.max(0, started + 350 - Date.now()),
        );
      };
      const full = discover(
        media,
        config,
        signal,
        (report) => {
          reports.push(report);
          health.trace(traceId, 'provider', report);
        },
        early && offer,
      )
        .then((rows) => {
          const failed = reports.length > 0 && reports.every((r) => r.failure);
          const total = reports.reduce((n, r) => n + r.accepted, 0);
          health.trace(traceId, 'normalized', {
            imdb: media.imdb,
            year: media.year,
            season: media.season,
            episode: media.episode,
            count: rows.length,
            duplicates: Math.max(0, total - rows.length),
          });
          last = { id, rows, failed, until: Date.now() + (failed ? 5000 : rows.length ? 120000 : 15000) };
          const all = combine(rows);
          if (early) early.all = all;
          return all;
        })
        .finally(() => clearTimeout(timer));
      if (!early) return full;
      // Never wait on a slow directory before trying a usable batch. Keep
      // gathering late alternatives, but never start two media engines.
      early.full = full;
      if (complete.length && early.accept(complete)) first.resolve(complete);
      const result = await Promise.race([full, first.promise]);
      if (!early.all)
        health.trace(traceId, 'early-results', { count: result.length, ms: Date.now() - started });
      return result;
    }
    return combine(last.rows);
  }
  const cacheView = () => {
    const s = active?.preparing ? active : null;
    const privateData = protectData ? privateStorage(directory) : undefined;
    if (privateData) storage().protectPrivate(privateData);
    const status = storage().status();
    const automatic = sync?.info();
    if (job?.status === 'ready' && !status.items.some((i) => i.complete && i.key === job.key)) {
      job = null;
      jobMessage = '';
    }
    return {
      ...status,
      syncMessage: automatic?.syncMessage,
      watching:
        active && !s
          ? {
              id: active.media.id,
              season: active.media.season,
              episode: active.media.episode,
              quality: active.quality,
              ...active.cache.status(),
            }
          : null,
      job: opening?.selection && !s
        ? { request: opening.request, status: 'working' }
        : job ? { request: job.request, status: job.status } : null,
      privateData,
      message: opening?.selection && !s ? '' : jobMessage,
      preparation: s
        ? {
            id: s.media.id,
            season: s.media.season,
            episode: s.media.episode,
            quality: s.quality,
            background: s.background,
            resumeOnStartup: s.resumeOnStartup,
            ...s.cache.status(),
          }
        : (pending ?? opening?.selection ?? automatic?.preparation ?? null),
    };
  };
  function fill(s, stamp, req) {
    jobMessage = '';
    const background = req.background === true;
    pending = null;
    if (background && req.resumeOnStartup === true) {
      const ticket =
        req[restoring] ||
        record?.save({ key: s.key, identity: s.identity, fallback: s.provider === 'RuTor' });
      s.resumeOnStartup = Boolean(ticket);
      if (!ticket) jobMessage = 'Preparing now. Could not save this job for startup.';
      else s.attempts = ticket.attempts;
    }
    job = { request: s.request, key: s.key, status: 'working' };
    s.background = background;
    s.until = Date.now() + 4 * 3600000;
    if (background) s.used = s.until;
    let window;
    if (req.warm === true) {
      // Opening a title fetches about a minute of video, never the whole
      // file. The source then stays connected for Play for up to ten minutes.
      const { total } = s.cache.status();
      window = Math.min(768 * 1024 ** 2, Math.max(72 * 1024 ** 2, Math.ceil((75 * total) / s.duration)));
      s.warm = {
        quality: req.quality,
        picture: req.picture ?? 'auto',
        sound: req.sound ?? 'auto',
        englishOnly: req.englishOnly === true,
      };
      s.until = Date.now() + 10 * 60000;
    }
    s.cache
      .prepare(stamp, window)
      .then((result) => {
        if (active !== s || !s.preparing) return;
        s.done = true;
        job.status = result.complete ? 'ready' : 'partial';
        if (!result.complete && result.warning) job.reason = 'space';
        jobMessage = result.complete
          ? 'Ready on this PC.'
          : result.warning || 'Partially cached. More space is needed for the entire file.';
        trace(s, 'prepared', { bytes: result.bytes, complete: result.complete });
      })
      .catch((error) => {
        if (active !== s || !s.preparing) return;
        s.done = true;
        s.interrupted = true;
        s.retryPrepare = s.resumeOnStartup && s.attempts < 3 && classify(error, 'DELIVERY') === 'DELIVERY';
        job.status = s.retryPrepare ? 'working' : 'failed';
        job.reason = error.code === 'CACHE_FULL' ? 'space' :
          error.code === 'CACHE_IDENTITY' ? 'identity' : 'delivery';
        jobMessage = 'Preparation interrupted. Verified data was retained. Press Prepare to retry.';
        trace(s, 'prepare-error', { code: classify(error, 'DELIVERY') });
      })
      .finally(async () => {
        if (active !== s || !s.preparing) return;
        if (s.warm && !s.interrupted) return;
        await stop(s);
        if (s.retryPrepare) {
          if (active || opening) return forget();
          restore(30000);
          if (pending) jobMessage = '';
        }
      })
      .catch(() => {});
    return { session: s.session, background, resumeOnStartup: s.resumeOnStartup };
  }
  // A handoff code is distinct from the media session and only valid for
  // that occupant. Never hand out the other viewer's save/stop capability.
  const moved = new Set();
  const movedError = () => Object.assign(
    new Conflict('Playback moved to another screen. Your last saved position is on the PC.'),
    { code: 'SESSION_MOVED' },
  );
  function handoff(req, preparing) {
    const s = active;
    if (!s || s.preparing || req.previous === s.session) return;
    // Never let an automatic retry, a delayed source change or an episode
    // countdown interrupt the new viewer, even if the new tab is paused.
    if (req.recover || req.previous || req.fromEpisode || shared || req[restoring]) throw movedError();
    const idleMs = Date.now() - Math.max(s.used, s.lastMediaAt || 0);
    const confirmed = s.handoff && req.takeover === s.handoff;
    if (!confirmed && (preparing || req.takeover || idleMs < ttl)) {
      const message = s.paused ? 'Playback is paused on another screen.' : 'Another screen has the PC player.';
      s.handoff ??= token();
      throw Object.assign(new Conflict(message), { code: 'PLAYER_BUSY', takeover: s.handoff });
    }
    // Keep long pause leases while nobody else wants to play. A new Play
    // can reclaim an abandoned one after a whole normal lease of silence.
    moved.add(s.session);
    if (moved.size > 64) moved.delete(moved.values().next().value);
    trace(s, 'handoff', { ms: Math.max(0, idleMs), mode: confirmed ? 'confirmed' : 'inactive' });
    return s;
  }
  async function open(media, req, signal, preparing, chain) {
    signal.throwIfAborted();
    const displaced = handoff(req, preparing);
    if (displaced) await stop(displaced);
    if (!media.direct && !preparing && !shared && !active && sync && !req.recover && req.trackerOnly !== true) {
      // The title page may already have this film checked and connected.
      // Play continues on that live source instead of connecting again.
      const warmed = await sync.claim(media, req, signal);
      if (warmed && (active || signal.aborted)) await dispose(warmed);
      else if (warmed) active = warmed;
      signal.throwIfAborted();
    }
    if (sync?.busy) await sync.stop();
    signal.throwIfAborted();
    if (active?.preparing && progressKey(active.media) !== progressKey(media)) await stop();
    const previous = active,
      saved = db.progress(media);
    const same = previous && progressKey(previous.media) === progressKey(media);
    // A track switch can immediately follow a completed seek. Carry that requested
    // position to the identical file only. It is never a progress write.
    const trackChange =
      same &&
      req.key === previous.key &&
      req.audio != null &&
      !req.recover &&
      Number.isFinite(req.position) &&
      req.position >= 0 &&
      req.position < previous.duration;
    const stamp = req.restart
      ? 0
      : trackChange
        ? req.position
        : same && previous.played > 0
          ? previous.played
          : saved?.position < saved?.duration
            ? saved.position
            : 0;
    const resume = trackChange || (same && previous.played > 0) ? previous : saved;
    if (!['720p', '1080p', '4k', 'auto'].includes(req.quality)) throw fault('QUALITY');
    const { picture = 'auto', sound = 'auto', englishOnly = false, capabilities = {} } = req;
    if (
      !['auto', 'sdr', 'hdr', 'hdr10', 'hlg', 'dv'].includes(picture) ||
      !['auto', 'dolby', 'ac3', 'eac3', 'truehd'].includes(sound) ||
      typeof englishOnly !== 'boolean'
    )
      throw fault('FILTER');
    const format = { hdr10: 'pq', hlg: 'hlg', dv: 'dv' }[picture];
    if (
      (picture === 'hdr' && !capabilities.hdr) ||
      (format && (!capabilities.hdr || !capabilities.hdrCodecs?.[format]?.length))
    ) {
      if (same) await stop();
      throw fault('DISPLAY');
    }
    if (!req.language && req.audio == null && saved?.language) req.language = saved.language;
    const traceId = chain.trace;
    activity = { stage: stages.provider, n: 0 };
    const bridge = same && req.key === previous.key && req.recover && req.bridge;
    const automatic = !req.key || bridge;
    const legacy = Boolean(stamp && resume && !resume.identity && !resume.sample);
    const skipSaved = resume?.key && health.deferred({ key: resume.key }, capabilities);
    const trackerOnly = req.trackerOnly === true && automatic && !bridge;
    if (
      preparing && previous?.preparing && previous.background && !trackerOnly && same &&
      (!req.key || req.key === previous.key) && (req.quality === 'auto' || req.quality === previous.quality) &&
      picture === 'auto' && sound === 'auto' && !englishOnly
    ) {
      // Reopening Prepare must not reset its transfer or let an old tab's
      // delayed Stop message tear down the reattached job.
      if (req.resumeOnStartup === true && !previous.resumeOnStartup) {
        previous.resumeOnStartup = Boolean(record?.save({
          key: previous.key, identity: previous.identity, fallback: previous.provider === 'RuTor',
        }));
      }
      previous.session = token();
      previous.request = typeof req.request === 'string' && req.request.length <= 100 ? req.request : undefined;
      job.request = previous.request;
      return { session: previous.session, background: true, resumeOnStartup: previous.resumeOnStartup };
    }
    // Explicit source choices, tracker searches and recovery exclusions
    // take precedence over automatic reuse.
    const preferred =
      !trackerOnly && !chain.checkOnly && !req.recover && (!previous || previous.preparing) &&
      storage().preferred(media, req.quality, stamp && !previous?.preparing ? resume : null);
    const warmed = !preparing && previous?.warm && previous.preparing ? previous : null;
    const pin = warmed
      ? { key: warmed.key, identity: warmed.identity }
      : preferred && (!req.key || req.key === preferred.key) ? preferred : null;
    const early = {
      accept: (batch) => {
        if (pin) return batch.some((row) => row.key === pin.key);
        return batch.some(
          (row) =>
            (!stamp || !resume?.key || skipSaved || row.key === resume.key) &&
            !row.manual &&
            (req.quality !== 'auto' || row.quality !== '720p' || resume?.key === row.key) &&
            !chain.excluded.includes(row.key) &&
            (!row.quality || req.quality === 'auto' || row.quality === req.quality) &&
            !health.deferred(row, capabilities),
        );
      },
    };
    const providerReport = (report) => health.trace(traceId, 'provider', report);
    let rows;
    if (media.direct) rows = await find(media);
    else if (pin) {
      const known = previous?.rows || (last?.id === progressKey(media) ? last.rows : []);
      const options = new Map(known.map((row) => [row.key, row]));
      if (pin.candidate) options.set(pin.key, pin.candidate);
      for (const row of storage().candidates(media)) {
        if (row.key !== pin.key || row.cacheId === pin.identity) options.set(row.key, row);
      }
      if (!options.has(pin.key) || (!previous && config.sources?.length)) {
        // Cold partial entries only store digests. Resolve the original key
        // from trusted configuration first, then the normal provider list.
        for (const row of await discover(media, { ...config, addons: [] }, signal)) {
          if (!options.has(row.key)) options.set(row.key, row);
        }
      }
      if (options.has(pin.key)) rows = [...options.values()];
    }
    let moreSources = !media.direct && Boolean(rows);
    rows ??= trackerOnly
      ? await trackerOptions(media, config, signal, providerReport)
      : same && req.key === previous.key
        ? bridge && last?.id === progressKey(media) && last.rows.length
          ? [
              ...previous.rows.filter((c) => c.key === previous.key || c.cacheId),
              ...last.rows.filter(
                (c) => c.key !== previous.key && !previous.rows.some((r) => r.cacheId && r.key === c.key),
              ),
            ]
          : previous.rows
        : await find(media, signal, traceId, false, automatic ? early : undefined);
    const ticket = req[restoring];
    const target = ticket || pin;
    if (!media.direct && target && !rows.some((c) => c.key === target.key)) {
      const more =
        target.fallback && config.rutor === true && media.type === 'movie'
          ? await fallbackMovies(media, signal, providerReport)
          : await trackerOptions(media, config, signal, providerReport);
      const exact = more.filter((c) => c.key === target.key);
      rows = ticket ? exact : [...rows, ...exact];
    }
    const match = pin && rows.find((row) => row.key === pin.key);
    let tryingPin = Boolean(
      match && (req.key || previous?.preparing || !health.deferred(match, capabilities)),
    );
    if (!tryingPin && moreSources) {
      rows = await find(media, signal, traceId, false, early);
      moreSources = false;
    }
    if (trackerOnly && rows.length) {
      // Keep the focused results addressable for audio, timeline and source changes.
      last = {
        id: progressKey(media),
        rows: combineMovies(last?.id === progressKey(media) ? last.rows : [], rows),
        until: Date.now() + 120000,
      };
    }
    const partial = new Set(
      storage()
        .status()
        // A season pack can use the same source key for different files.
        // Never promote a metadata probe from this or another episode.
        .items.filter((i) => progressKey(i) === progressKey(media) && i.quality &&
          (i.prepared || i.complete || i.key === resume?.key ||
            i.contiguous >= Math.min(64 * 1024 ** 2, Math.max(8 * 1024 ** 2, i.total * .1))))
        .map((i) => i.key),
    );
    // Reserve one late batch for sources that only missed a quick connection
    // deadline. No duplicate transfers within either pass. Both use the same
    // overall attempt count and wall-clock deadline, even across recoveries.
    const slow = new Set();
    let secondPass;
    // Prepare waits for slow sources. A title-page check races like Play does.
    const patient = preparing && req.warm !== true;
    const noteTimeout = (row, code, timedOut, deep) => {
      if (!automatic || patient || custom || deep || !timedOut || !row.infoHash) return false;
      if (!['METADATA', 'DELIVERY'].includes(code)) return false;
      slow.add(row.transferKey);
      return true;
    };
    const skipped = new Set();
    const queue = () => {
      const order = (revisit) =>
        prioritize(
          rows.filter((c) =>
            (!chain.checkOnly || (c.infoHash && c.quality === req.quality)) &&
            !chain.transfers.has(c.transferKey) &&
            !(chain.engineUnavailable && c.infoHash)
          ),
          {
            ...req,
            key: bridge ? undefined : req.key,
            exclude: chain.excluded,
            origins: chain.origins,
            deepCheck: patient,
            revisit,
          },
          health,
          stamp ? resume : null,
          partial,
          chain.limit - chain.used,
          skipped,
        );
      const fresh = order(false);
      // Someone is waiting on this Play. When every remaining source is only
      // resting after a timeout, check those again instead of refusing.
      if (fresh.length || !skipped.size || !automatic || preparing || chain.checkOnly) return fresh;
      return order(true);
    };
    let attempts = queue();
    // Keep the normal source list and skipped-source diagnostics, but isolate
    // the preferred release from the multi-source metadata race.
    if (tryingPin) attempts = [match];
    if (bridge) {
      const current = rows.find((row) => row.key === previous.key);
      if (current) attempts = [current, ...attempts.filter((c) => c.key !== current.key)];
    }
    health.trace(traceId, 'queue', {
      count: attempts.length,
      skipped: skipped.size,
      excluded: chain.excluded.length,
      limit: chain.limit,
    });
    let code =
        last?.failed && !rows.length
          ? 'PROVIDER'
          : !attempts.length && rows.length
            ? skipped.size
              ? 'COOLING'
              : 'LIMIT'
            : 'EMPTY',
      restartKey,
      mismatches = 0,
      filtered = false;
    let extra, found;
    const searchExtra = () => {
      if (
        media.direct ||
        !automatic ||
        chain.checkOnly ||
        trackerOnly ||
        chain.engineUnavailable ||
        chain.fallback ||
        (last?.id === progressKey(media) && last.fallback)
      )
        return;
      chain.fallback = true;
      const supplemental = [trackerOptions(media, config, signal, providerReport)];
      if (config.rutor === true && media.type === 'movie')
        supplemental.push(fallbackMovies(media, signal, providerReport));
      extra = Promise.all(supplemental.map((p) => p.catch(() => []))).then(
        (groups) => (found = groups.flat()),
      );
    };
    const groupable = (row) =>
      Boolean(row.infoHash) &&
      (!stamp || row.key !== resume?.key) &&
      !fixtures?.has(row.infoHash) &&
      !chain.single &&
      typeof EngineClass.prototype.openMany === 'function';
    // Only compare the file lists of a few magnets in one engine.
    const shortlist = (first, rest, room) => {
      const found = [first];
      for (const other of rest) {
        if (found.length >= SHORTLIST || found.length >= room || !other.infoHash) break;
        if ((first.quality === '720p') !== (other.quality === '720p')) break;
        if (fixtures?.has(other.infoHash) || found.some((row) => row.infoHash === other.infoHash)) continue;
        found.push(other);
      }
      return found;
    };
    // A matched slow starter can receive a longer first check on the next
    // visit. Unknown sources still race within the short initial deadline.
    const slowStarter = (row) => {
      const observed = health.lookup(row, capabilities);
      return (
        !observed?.code &&
        (observed?.selection?.metadataMs >= metadataMs || (observed?.sustained && observed.firstByteMs >= 9500))
      );
    };
    // While one attempt races or waits for its first bytes, the next
    // shortlist fetches its file lists in a second engine, so a failed
    // attempt does not cost a new race. The losers of that race still send
    // nothing. Only its winner is asked for one first block, so a silent
    // release is known by the time the engine is needed, and a release that
    // does deliver can go ahead of an equal one that stays silent.
    const startStandby = (list, windowMs) => {
      const controller = new AbortController();
      const engine = new EngineClass({
        gst: true,
        trackers: config.trackers || [],
        ...engineOptions,
        localOnly: Boolean(fixtures),
      });
      const standby = { rows: list, windowMs, engine, controller, at: Date.now(), started: false };
      standby.result = engine.openMany(
        list.map((row) => ({ hash: row.infoHash })),
        controller.signal,
        () => {
          standby.started = true;
          standby.onReady?.();
        },
        (i, files) => selectFile(media, list[i], files),
        windowMs,
      );
      standby.result
        .then(async (result) => {
          standby.outcome = result;
          if (result.index === null || controller.signal.aborted || typeof engine.stream !== 'function') return;
          const file = selectFile(media, list[result.index], result.files);
          const { url, headers } = engine.stream(file.id);
          standby.asked = Date.now();
          const response = await fetch(url, {
            headers: { ...headers, Range: 'bytes=0-65535' },
            redirect: 'error',
            signal: controller.signal,
          });
          const first = await response.arrayBuffer();
          if (!response.ok || !first.byteLength || controller.signal.aborted) return;
          standby.delivered = Date.now();
          health.trace(traceId, 'standby-first', { elapsedMs: standby.delivered - standby.at });
        })
        .catch(() => {});
      standby.drop = () => {
        if (chain.standby === standby) chain.standby = null;
        if (backup === standby) backup = null;
        clearTimeout(standby.timer);
        controller.abort();
        return Promise.resolve()
          .then(() => engine.stop())
          .catch(() => {});
      };
      // It must never outlive the attempt it was started for by long.
      standby.timer = setTimeout(standby.drop, windowMs + 45000);
      standby.timer.unref?.();
      chain.standby = backup = standby;
      health.trace(traceId, 'standby', { batch: list.length, metadataMs: windowMs });
    };
    while (chain.used < chain.limit) {
      signal.throwIfAborted();
      if (Date.now() >= chain.until) break;
      if (tryingPin && attempts[0] !== match) {
        if (!automatic) break;
        // A failed pin consumes a normal attempt. Only now request other
        // providers, retaining all exclusions and the original deadline.
        tryingPin = false;
        if (moreSources) {
          moreSources = false;
          rows = await find(media, signal, traceId, false, early);
        }
        attempts = queue();
      }
      // Feed late arrivals into the *next* attempt without waiting on the
      // slowest directory. The current engine, cache pin and exclusions win.
      if (!tryingPin && early.full && !early.all && early.latest && rows !== early.latest) {
        rows = early.latest;
        attempts = queue();
      }
      if (
        !tryingPin && early.full &&
        (!attempts.length || attempts[0]?.quality === '720p' || (early.all && rows !== early.all))
      ) {
        rows = await early.full;
        early.full = null;
        attempts = queue();
      }
      if (
        !tryingPin &&
        (!attempts.length || chain.excluded.length + skipped.size >= 2 || attempts[0]?.quality === '720p')
      ) searchExtra();
      if (
        extra &&
        (!early.full || early.all) &&
        (found || !attempts.length || attempts[0]?.quality === '720p')
      ) {
        const more = await extra;
        extra = null;
        signal.throwIfAborted();
        if (more.length) {
          const originals = rows.filter((c) => !c.cacheId);
          const unique = combineMovies(originals, more);
          const local = rows.filter((c) => c.cacheId);
          rows = [...local, ...unique.filter((c) => !local.some((l) => l.key === c.key))];
          if (last?.id === progressKey(media)) {
            last.rows = unique;
            last.fallback = true;
          }
          early.all = rows;
          attempts = queue();
        }
      }
      // A long search can outlive a provider snapshot. Refresh once while
      // checking the next release, keeping the same budget and exclusions.
      if (
        automatic &&
        !trackerOnly && !media.direct &&
        !chain.refreshed &&
        !chain.engineUnavailable &&
        config.addons?.length &&
        chain.used >= Math.max(4, Math.floor(chain.limit / 2)) &&
        Date.now() - chain.start > 20000
      ) {
        chain.refreshed = true;
        early.full = find(media, signal, traceId, true).then((fresh) => {
          const local = fresh.filter((c) => c.cacheId);
          const unique = combineMovies(
            fresh.filter((c) => !c.cacheId),
            rows.filter((c) => !c.cacheId),
          );
          if (last?.id === progressKey(media)) last.rows = unique;
          return (early.all = [...local, ...unique.filter((c) => !local.some((l) => l.key === c.key))]);
        });
        early.full.catch(() => {});
        if (!attempts.length || attempts[0]?.quality === '720p') continue;
      }
      if (
        !secondPass && slow.size && !chain.engineUnavailable &&
        (!attempts.length || attempts[0]?.quality === '720p' ||
          chain.limit - chain.used <= Math.min(SHORTLIST, slow.size) + 2 ||
          chain.until - Date.now() < 65000)
      ) {
        secondPass = prioritize(
          rows.filter((row) => slow.has(row.transferKey) && !row.cacheId),
          { ...req, key: undefined, deepCheck: true },
          health,
          stamp ? resume : null,
          partial,
          Math.min(SHORTLIST, chain.limit - chain.used),
        );
        health.trace(traceId, 'recheck', { count: secondPass.length, remaining: chain.limit - chain.used });
      }
      const delayed = Boolean(secondPass?.length);
      const pendingRows = delayed ? secondPass : attempts;
      if (chain.standby?.ahead) {
        // These releases have had a head start in the second engine, beside
        // alike ones that never answered. Race them first. Only the winner
        // moves up: the others return to their place in `order`.
        const lead = chain.standby.rows.map((row) => pendingRows.find((other) => other.infoHash === row.infoHash));
        if (lead.every(Boolean)) {
          chain.standby.order = [...pendingRows];
          pendingRows.splice(0, pendingRows.length, ...lead, ...pendingRows.filter((row) => !lead.includes(row)));
        }
      }
      let c = pendingRows.shift();
      if (!c) break;
      if (chain.engineUnavailable && c.infoHash) continue;
      chain.origins.add(c.indexer || c.provider);
      const reuse = !preparing && same && active === previous && active.key === c.key;
      const promote = reuse && previous.preparing;
      if (!reuse) await stop();
      // Track numbers belong to one file. Carry language intent to another.
      const choice =
        bridge && !reuse
          ? {
              ...req,
              key: undefined,
              bridge: false,
              repair: false,
              audio: undefined,
              language: req.language || previous.language,
            }
          : req;
      const controller = new AbortController();
      const s = reuse
        ? active
        : {
            controller,
            signal: controller.signal,
            media,
            workers: new Set(),
            key: c.key,
            cut: c.cut,
            captions: [],
          };
      if (reuse) active = null;
      if (promote) {
        // Keep the same transfer. Its completion handler must no longer close
        // the player, nor may an old phone request cancel the new session.
        if (s.resumeOnStartup) forget();
        job = null;
        jobMessage = '';
        s.background = s.resumeOnStartup = false;
        delete s.until;
        delete s.warm;
        s.cache.saved = false;
      }
      Object.assign(s, {
        caps: req.capabilities || {},
        trace: traceId,
        chain,
        n: ++chain.used,
        started: Date.now(),
        provider: c.provider,
        indexer: c.indexer,
        transferKey: c.transferKey,
        preparing,
      });
      let stage = 'ENGINE',
        stageStart = Date.now(),
        stageTimer;
      const abort = () => s.controller.abort();
      const fastCheck = automatic && !reuse && pendingRows.length > 0;
      const reconnect = !preparing && !reuse && partial.has(c.key) && storage().reconnect(media, c);
      const deep = Boolean(c.infoHash && !custom && (media.direct || delayed || patient || reconnect || slowStarter(c)));
      s.deepCheck = deep;
      const metadataWindow = deep ? (preparing ? 45000 : 40000) : metadataMs;
      // Never interrupt a cached or exact resume opportunity for a faster alternate.
      const race = fastCheck && !reconnect && groupable(c);
      let batch = race ? shortlist(c, pendingRows, chain.limit - chain.used + 1) : [c];
      // This shortlist may already be racing in the standby engine. Take it
      // over only for exactly these releases and this deadline.
      let adopted = null;
      if (chain.standby) {
        const { rows: racing, windowMs: raced } = chain.standby;
        const same = racing
          .slice(1)
          .map((row) => pendingRows.find((other) => other.infoHash === row.infoHash));
        if (race && racing[0].infoHash === c.infoHash && raced === metadataWindow && same.every(Boolean)) {
          adopted = chain.standby;
          chain.standby = null;
          if (backup === adopted) backup = null;
          clearTimeout(adopted.timer);
          // From here this attempt owns the engine and stops it like its own.
          s.engine = adopted.engine;
          batch = [c, ...same];
        } else chain.standby.drop();
      }
      const grouped = batch.length > 1;
      // `queue` is what the next attempt would start from, `room` how many tries it may use.
      const standbyNext = (queue, room) => {
        if (config.playback?.standby === false) return;
        // A background preparation is in no hurry and keeps to one engine.
        if (!fastCheck || patient || reconnect || tryingPin || chain.checkOnly || chain.engineUnavailable || c.cacheId)
          return;
        const [first, ...others] = queue;
        if (!first || !groupable(first) || partial.has(first.key) || room < 2 || chain.until - Date.now() < 15000)
          return;
        const next = shortlist(first, others, room);
        if (next.length < 2) return;
        const longer = !custom && (delayed || slowStarter(first));
        startStandby(next, longer ? (preparing ? 45000 : 40000) : metadataMs);
      };
      const windowMs = grouped || fastCheck || deep ? metadataWindow : 30000;
      s.stage = (name) => {
        clearTimeout(stageTimer);
        const stageMs = Date.now() - stageStart;
        stageStart = Date.now();
        stage = name.toUpperCase();
        activity = { n: s.n, limit: chain.limit, stage: stages[name], skipped: skipped.size };
        trace(s, name, { stageMs });
        if (automatic && !reuse && name === 'metadata' && !grouped && fastCheck)
          stageTimer = setTimeout(abort, metadataWindow);
        if (grouped && name === 'metadata') activity.stage = 'Checking ' + batch.length + ' file lists';
        if (deep && name === 'metadata') activity.stage = 'Giving slower sources time to connect';
        if (fastCheck && !deep && name === 'delivery' && c.infoHash) {
          // A standby winner has already been asked for its first block.
          const limit = Math.max(2500, 9500 - (adopted?.asked ? Date.now() - adopted.asked : 0));
          const began = Date.now();
          const watch = () => {
            const state = s.cache?.status();
            if (!state || state.networkBytes || state.bytes) return;
            const waited = Date.now() - began;
            // First to deliver wins among equals: the second engine's winner
            // has sent its first block while this one has sent nothing.
            const other = chain.standby;
            const rival = other?.delivered && other.rows[other.outcome.index];
            if (rival && alike(rival, c) && waited >= 1500) {
              s.overtaken = other.ahead = true;
              trace(s, 'overtaken', { elapsedMs: waited });
              return abort();
            }
            if (waited >= limit) return abort();
            stageTimer = setTimeout(watch, Math.min(500, limit - waited));
          };
          stageTimer = setTimeout(watch, Math.min(500, limit));
        }
      };
      const allowance = deep ? 100000 : req.key ? Math.max(35000, timeoutMs) : timeoutMs;
      const ms = Math.min(allowance, chain.until - Date.now());
      const timeout = setTimeout(abort, ms);
      signal.addEventListener('abort', abort, { once: true });
      try {
        signal.throwIfAborted();
        trace(s, 'attempt', {
          key: c.key.slice(0, 16),
          providers: c.providers ?? [c.provider],
          provider: c.provider,
          indexer: c.indexer,
          seedHint: c.seedHint,
          hint: c.quality,
          cached: Boolean(c.cacheId || reconnect),
          deepCheck: deep,
          metadataMs: c.infoHash ? windowMs : undefined,
        });
        // With episode prefetch enabled keep reads on the cache gateway.
        // Native HLS reads from the engine separately, outside its runway.
        // An offline library with no subsequent source has nothing to fetch.
        // Keep the native path for those episodes and for unnumbered specials.
        const canQueue = media.type === 'series' && media.season > 0 && (
          catalogSearch || (Array.isArray(config.sources) && config.sources.some(row =>
            row?.id === media.id && row.season === media.season && row.episode === media.episode + 1))
        );
        const gateway = canQueue && (req.prefetch === true || storage().downloadMode === 'saved');
        if (promote) {
          // Startup restorations have a lease but no browser probe yet.
          const options = { ...choice, bridge: true, deferSample: !stamp };
          if (s.probe) await startPrepared(s, options);
          else await prepare(s, s.cache.source, options);
        } else if (reuse) {
          await chooseTransport(s, gateway || s.reconnecting ? { ...choice, bridge: true } : choice);
        } else {
          let source = { url: c.url };
          if (c.provider === 'Commons')
            source.headers = {
              'User-Agent': 'GosterMovies/1.0 (https://github.com/StefanGoster/GosterMovies)',
            };
          if (c.infoHash) {
            s.stage('engine');
            const inspected = media.direct && torrents.claim(media);
            s.engine = inspected?.engine ?? adopted?.engine ?? makeEngine();
            const openFiles = (notify, ms) => {
              if (inspected?.engine) {
                notify();
                return Promise.resolve(inspected.files);
              }
              const torrent = fixtures?.get(c.infoHash);
              return s.engine.open({
                hash: c.infoHash, torrent,
                info: torrent || !media.direct ? undefined : inspected?.raw ?? torrents.storedInfo(media),
              }, s.signal, notify, ms);
            };
            const ready = () => {
              trace(s, 'engine-ready', s.engine.startup);
              s.stage('metadata');
            };
            let files;
            if (reconnect) {
              // Match the media key and selected-file digest before attaching
              // any new bytes. Until then only hashed local blocks can play.
              s.file = reconnect;
              s.reconnecting = true;
              const live = openFiles(() => trace(s, 'engine-ready', s.engine.startup), metadataWindow).then((list) => {
                s.signal.throwIfAborted();
                const file = selectVideo(media, c, list);
                if (!reconnect.matches(file)) throw fault('FILE');
                s.file = file;
                s.captions = captions(s, list);
                s.reconnecting = false;
                trace(s, 'reconnected', { count: list.length, fileIndex: file.id });
                return s.engine.stream(file.id);
              });
              live.catch(() => {
                if (!s.signal.aborted) trace(s, 'reconnect-miss');
              });
              source = { connect: () => live };
            } else if (grouped) {
              let racing;
              if (adopted) {
                // This race began in the standby engine during the last attempt.
                const end = () => adopted.controller.abort();
                s.signal.addEventListener('abort', end, { once: true });
                if (s.signal.aborted) end();
                trace(s, 'adopted', { batch: batch.length, elapsedMs: Date.now() - adopted.at });
                if (adopted.started) ready();
                else adopted.onReady = ready;
                racing = adopted.result;
              } else
                racing = s.engine.openMany(
                  batch.map((row) => ({ hash: row.infoHash })),
                  s.signal,
                  ready,
                  (i, list) => selectFile(media, batch[i], list),
                  metadataWindow,
                );
              // Assume every release of this race uses up one try. A race
              // already won with others still pending gets its standby below.
              const known = adopted?.outcome;
              if (!known || known.index === null || !known.pending.length)
                standbyNext(
                  pendingRows.filter((row) => !batch.includes(row)),
                  chain.limit - chain.used - batch.length + 1,
                );
              const result = await racing;
              signal.throwIfAborted();
              s.signal.throwIfAborted();
              trace(s, 'shortlist', {
                batch: batch.length,
                pending: result.pending.length,
                rejected: result.rejected.length,
              });
              // Pending peers lost the race. They are not failed transfers and can be used later.
              const keep = result.index ?? result.rejected[0].index;
              const finished = new Set([keep, ...result.rejected.map((r) => r.index)]);
              const lost = result.pending.map((i) => batch[i]);
              const remaining = adopted?.order
                ? adopted.order.filter((row) => (batch.includes(row) ? lost.includes(row) : pendingRows.includes(row)))
                : [...lost, ...pendingRows.filter((row) => !batch.includes(row))];
              if (delayed) secondPass = remaining;
              else attempts = remaining;
              for (const i of finished) chain.origins.add(batch[i].indexer || batch[i].provider);
              for (const { index, code: failure, matches } of result.rejected) {
                if (index === keep) continue;
                const row = batch[index];
                const rejected = {
                  ...s,
                  provider: row.provider,
                  indexer: row.indexer,
                  key: row.key,
                  transferKey: row.transferKey,
                };
                const quickTimeout = noteTimeout(row, failure, failure === 'METADATA', deep);
                trace(rejected, 'failed', {
                  quickTimeout,
                  deepCheck: deep,
                  code: failure,
                  stage: failure,
                  provider: row.provider,
                  indexer: row.indexer,
                  matches,
                  timedOut: failure === 'METADATA',
                });
                health.observe(rejected, 'failure', {
                  quickTimeout,
                  code: failure,
                  provider: row.provider,
                  indexer: row.indexer,
                });
                if (!chain.excluded.includes(row.key)) chain.excluded.push(row.key);
                chain.transfers.add(row.transferKey);
                s.n = ++chain.used;
              }
              c = batch[keep];
              Object.assign(s, {
                key: c.key,
                cut: c.cut,
                transferKey: c.transferKey,
                provider: c.provider,
                indexer: c.indexer,
              });
              trace(s, 'selected', {
                key: c.key.slice(0, 16),
                provider: c.provider,
                indexer: c.indexer,
                hint: c.quality,
              });
              if (result.index !== null && result.pending.length) {
                // The releases that lost this race stay next in line. When
                // the standby engine has an answer from a release like the
                // best of them, or is racing only such releases, let it go
                // on: it has a head start. Otherwise race the losers there
                // now, while the winner is tried.
                const kept = chain.standby;
                const answered = kept?.outcome && kept.rows[kept.outcome.index];
                if (
                  kept &&
                  kept.rows.every((row) => remaining.includes(row)) &&
                  (kept.outcome ? answered && alike(answered, lost[0]) : kept.rows.every((row) => alike(row, lost[0])))
                )
                  kept.ahead = true;
                else {
                  kept?.drop();
                  standbyNext(remaining, chain.limit - chain.used);
                }
              }
              if (result.index === null)
                throw fault(result.rejected[0].code, { matches: result.rejected[0].matches });
              files = result.files;
            } else {
              const opening = openFiles(ready, windowMs);
              opening.catch(() => {});
              standbyNext(pendingRows, chain.limit - chain.used);
              files = await opening;
            }
            if (!reconnect) {
              const elapsed = Date.now() - stageStart;
              s.stage('file');
              trace(s, 'files', { count: files.length, indexHint: c.fileIdx, metadataMs: elapsed });
              s.file = selectVideo(media, c, files);
              signal.throwIfAborted();
              s.signal.throwIfAborted();
              health.observe(s, 'selection', { provider: c.provider, indexer: c.indexer, metadataMs: elapsed });
              trace(s, 'unique', { fileIndex: s.file.id, bytes: s.file.length });
              if (chain.checkOnly) {
                // Never issue a stream URL, allocate cache space or alter
                // saved progress during an idle, metadata-only check.
                await dispose(s);
                trace(s, 'matched', { deepCheck: deep, hint: c.quality });
                return { matched: true };
              }
              s.captions = captions(s, files);
              source = s.engine.stream(s.file.id);
            }
            if (deep) source.deepCheck = true;
          }
          s.stage(c.infoHash || c.cacheId ? 'cache' : 'delivery');
          s.cache = await storage().open({
            media,
            candidate: c,
            file: s.file,
            source,
            signal: s.signal,
            probing: !ticket,
            saved: Boolean(shared),
            // Only the PC's own worker saves into the offline space.
            offline: Boolean(shared && preparing && req.offline === true),
            limitBytes: req.limitBytes,
          });
          s.identity = s.cache.identity;
          if (tryingPin && s.identity !== pin.identity) throw fault('CACHE');
          if (ticket) {
            // No browser, decoder probe or saved request parameters are needed:
            // only the very same validated bytes can continue an old job.
            if (s.identity !== ticket.identity || s.key !== ticket.key) throw fault('CACHE');
            signal.throwIfAborted();
            s.session = token();
            s.rows = rows;
            s.quality = req.quality;
            s.cache.describe({ quality: s.quality, transport: 'prepare', candidate: c });
            active = s;
            trace(s, 'preparing', { recoveredFrom: 'startup' });
            return fill(s, resume?.key === s.key ? stamp : 0, req);
          }
          const prior = s.cache.status();
          // Let a prepared window feed the decoder directly on a new session.
          await prepare(s, s.cache.source, {
            ...choice,
            bridge: gateway || Boolean(reconnect) || prior.bytes >= 16 * 1024 ** 2 || choice.bridge,
            deferSample: !stamp && !preparing,
          });
          if (preparing && !s.cache.status().cacheable) throw fault('CACHE');
        }
        s.signal.throwIfAborted();
        s.language = s.audio.find((t) => t.id === s.selectedAudio).language;
        s.checkedAt = clock();
        const known = reuse && s.rows?.find(row => row.key === s.key && !row.cacheId);
        s.rows = early.all ?? early.latest ?? rows;
        // A completed cache entry can replace the catalog row between two
        // playback settings changes. Keep the label of the exact live file.
        if (known && s.identity)
          s.rows = s.rows.map(row => row.key === s.key && row.cacheId === s.identity
            ? { ...row, label: known.label + ' · On this PC' } : row);
        s.moreSources = moreSources || (reuse && s.moreSources);

        const stats = s.reconnecting ? null : await s.engine?.status().catch(() => null);
        if (stats) {
          s.peers = stats.peers;
          s.swarmMbps = stats.speed == null ? null : (stats.speed * 8) / 1e6;
        }
        const metrics = data(s);
        trace(s, 'verified', {
          ...metrics,
          width: s.width,
          height: s.height,
          audioTracks: s.audio.map((a) => a.language),
          captions: s.captions.map((t) => t.language),
        });
        health.observe(s, 'probe', metrics);

        if (stamp && !preparing) s.stage('alignment');
        const resolution = preparing
          ? { position: stamp && resume?.key === c.key ? stamp : 0 }
          : await timelines.resolve(resume, s, stamp, choice);
        if (!resolution) {
          restartKey ??= c.key;
          chain.available = {
            restartKey,
            restartRequired: true,
            unverifiedResume: legacy,
            resumePosition: stamp,
            sources: list(early.all ?? early.latest ?? rows, capabilities),
          };
          throw fault('TIMELINE');
        }
        s.signal.throwIfAborted();
        signal.throwIfAborted();
        // A source can pass the decoder but fail to match the resume point.
        // Only the chosen release gets to write new probe blocks to disk.
        await s.cache.describe({
          candidate: c,
          duration: s.duration,
          quality: s.inputQuality || s.quality,
          // Only an explicit Prepare marks its copy as the viewer's choice.
          transport: preparing ? (req.warm === true ? 'warm' : 'prepare') : mode(s),
        });
        s.signal.throwIfAborted();
        signal.throwIfAborted();
        const { position, ...details } = resolution;
        if (delayed) {
          chain.excluded = chain.excluded.filter((key) => key !== c.key);
          chain.transfers.delete(c.transferKey);
        }
        trace(s, preparing ? 'preparing' : 'ready', { ...details, deepCheck: deep });
        s.session = token();
        delete s.handoff;
        delete s.lastMediaAt;
        s.request = typeof req.request === 'string' && req.request.length <= 100 ? req.request : undefined;
        s.used = Date.now();
        s.paused = s.hidden = false;
        s.played = 0;
        s.reported = new Set();
        active = s;
        if (preparing) return fill(s, position, req);
        if (s.media.episode) {
          s.nextRequest = token();
          s.prefetch = req.prefetch === true;
          s.playerBuffer = 0;
          s.filters = { quality: req.quality, picture, sound, englishOnly };
        }
        s.cache.progress(position);
        return {
          ...view(
            s,
            list(s.rows, capabilities),
            Math.min(Math.max(position, 0), s.duration),
            saved?.revision ?? 0,
          ),
          skipped: skipped.size,
          excluded: chain.excluded,
          remaining: chain.limit - chain.used,
          resume: resolution.method,
        };
      } catch (error) {
        if (active === s) active = null;
        code = signal.aborted
          ? signal.reason?.name === 'TimeoutError'
            ? 'LIMIT'
            : 'CANCEL'
          : classify(error, stage);
        const timedOut = !signal.aborted && (
          s.signal.aborted || error.name === 'TimeoutError' || (grouped && code === 'METADATA')
        );
        const quickTimeout = noteTimeout(c, code, timedOut, deep);
        if (!Object.hasOwn(messages, code)) code = stage === 'TRANSPORT' ? 'CONVERT' : 'PROBE';
        if (code === 'TIMELINE') {
          restartKey ??= c.key;
          mismatches++;
        }
        if (code === 'ENGINE' && error.retryable === false) code = 'INSTALL';
        const stageMs = Date.now() - stageStart;
        const metrics = data(s);
        await dispose(s);
        const video = s.probe?.streams?.find((t) => t.codec_type === 'video' && !t.disposition?.attached_pic);
        if (code === 'QUALITY' && video && !qualityFor(video.width, video.height)) code = 'BELOW_FLOOR';
        trace(s, 'failed', {
          code,
          quickTimeout,
          deepCheck: deep,
          width: video?.width,
          height: video?.height,
          stage,
          stageMs,
          timedOut,
          engineReason: error.engineReason,
          // Which format check refused it, so a wrong answer from a device can be told from a real limit.
          reason:
            code === 'CODEC'
              ? [
                  [/Smooth 4K/, 'uhd-codec'],
                  [/Dolby Vision/, 'dolby-vision'],
                  [/HDR/, 'hdr-display'],
                  [/remux/, 'remux'],
                  [/decode/, 'decode'],
                ].find(([pattern]) => pattern.test(error.message || ''))?.[1]
              : undefined,
          retryable: error.retryable,
          transferCode: s.cache?.errorCode,
          matches: error.matches,
          workers: s.workers.size,
          ...metrics,
        });
        signal.throwIfAborted();
        if (!chain.excluded.includes(c.key)) chain.excluded.push(c.key);
        if (c.transferKey) chain.transfers.add(c.transferKey);
        if (code === 'FILTER') filtered = true;
        // A release that was only overtaken has not shown that it is dead.
        if (code !== 'TIMELINE' && code !== 'FILTER' && !s.overtaken) {
          health.observe(s, 'failure', { ...metrics, code, quickTimeout });
        }
        if (grouped && code === 'ENGINE' && error.engineReason === 'shortlist') {
          // A build that cannot isolate peers still supports ordinary single-source playback.
          chain.single = true;
          chain.excluded = chain.excluded.filter((key) => key !== c.key);
          chain.transfers.delete(c.transferKey);
          attempts = queue();
          continue;
        }
        if (code === 'INSTALL' || (code === 'ENGINE' && ++chain.engineErrors >= 2)) {
          // A local fault does not mean every release failed. Continue with
          // any verified offline or direct HTTPS options, even below the cut.
          chain.engineUnavailable = true;
          attempts = queue();
        }

        if (code === 'CONVERT' || mismatches >= (legacy ? 1 : 2)) break;
      } finally {
        clearTimeout(stageTimer);
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
      }
    }
    if (active && active === previous) await stop();
    if (last?.id === progressKey(media)) {
      // Keep the chosen source addressable for an explicit timeline decision,
      // even if a long search used up the original discovery TTL.
      if (restartKey) last.until = Date.now() + 120000;
      else if (automatic) last.until = 0;
    }
    throw fault(restartKey ? 'TIMELINE' : filtered ? 'FILTER' : code, {
      restartRequired: Boolean(restartKey),
      restartKey,
      unverifiedResume: Boolean(restartKey && legacy),
      resumePosition: restartKey ? stamp : undefined,
      sources: list(early.all ?? early.latest ?? rows, capabilities),
    });
  }

  function report(s, body) {
    let { event } = body;
    if (event === 'interruption') {
      const reasons = ['video', 'clock', 'waiting', 'network', 'error', 'early-end', 'replay', 'expired'];
      if (!reasons.includes(body.reason)) return;
      if (s.lastInterruption && Date.now() - s.lastInterruption < 500) return;
      s.lastInterruption = Date.now();
      const details = { ...data(s), reason: body.reason };
      for (const key of ['stageMs', 'buffer', 'dropped', 'frames', 'startMs', 'mediaError', 'playerError']) {
        const value = body[key];
        if (Number.isFinite(value) && value >= 0 && value < 1e8) details[key] = value;
      }
      trace(s, event, details);
      return;
    }
    if (
      !['loaded', 'first', 'sustained', 'stall', 'failure', 'seek', 'audio', 'gap', 'clock-stall'].includes(
        event,
      )
    )
      return;
    if (s.reported.has(event) && !['stall', 'seek', 'gap', 'clock-stall'].includes(event)) return;
    s.reported.add(event);
    const values = data(s);
    if (event === 'gap' && s.reported.has('first') && (!s.lastGap || Date.now() - s.lastGap > 1000)) {
      s.lastGap = Date.now();
      health.observe(s, 'stall', values);
    }
    if (event === 'first' && storage().active) releaseWatched(storage(), db, s.media);
    if (event === 'first' && s.finishSample) {
      s.finishSample().catch(() => {});
      s.finishSample = null;
    }
    if (event === 'seek') values.userSeek = body.userSeek === true;
    for (const k of ['buffer', 'dropped', 'frames', 'startMs']) {
      if (Number.isFinite(body[k]) && body[k] >= 0 && body[k] < 1e8) values[k] = body[k];
    }
    if (event === 'failure')
      values.code = ['DECODE', 'LOAD', 'STALL', 'QUALITY', 'CONVERT'].includes(body.code)
        ? body.code
        : 'LOAD';
    trace(s, event, values);
    if (!['loaded', 'seek', 'audio', 'gap', 'clock-stall'].includes(event)) {
      // The client timer includes time spent rejecting earlier releases.
      // Charge each source only for its own startup in future rankings.
      health.observe(s, event, event === 'first' ? { ...values, startMs: Date.now() - s.started } : values);
    }
  }
  async function cancel() {
    const task = opening;
    task?.controller.abort();
    await task?.done?.catch(() => {});
  }
  const player = {
    restore,
    async cancelPreparation() {
      if (opening?.preparing) await cancel();
      if (active?.preparing) await stop();
    },
    get active() {
      return active;
    },
    get preparationResult() {
      return job && { request: job.request, status: job.status, reason: job.reason };
    },
    get activity() {
      return activity;
    },
    // Hand a connected title-page session to the foreground player as it is.
    release(id, req = {}) {
      const s = active;
      if (!shared || !s?.warm || !s.preparing || opening || closing || progressKey(s.media) !== id) return null;
      const { quality = 'auto', picture = 'auto', sound = 'auto', englishOnly = false, key } = req;
      if (
        (key && key !== s.key) ||
        (quality !== 'auto' && quality !== (s.inputQuality || s.quality)) ||
        picture !== s.warm.picture || sound !== s.warm.sound || englishOnly !== s.warm.englishOnly
      )
        return null;
      active = null;
      return s;
    },
    get busy() {
      return Boolean(active || opening || closing || pending || sync?.busy || torrents?.busy);
    },
    async api(path, body, signal = new AbortController().signal) {
      if (path === 'torrents' && torrents) {
        if (body.action === 'forget' && [active?.media.id, opening?.directId, opening?.selection?.id, pending?.id].includes(body.id))
          throw new Conflict('Stop watching or preparing this file before removing it.');
        return torrents.command(body, signal);
      }
      if (path === 'catalog') {
        if (body) db.registerCatalog(body.entries);
        return { entries: db.catalog(), identities };
      }
      if (path === 'archive') return body ? db.sync(body) : db.snapshot();
      if (path === 'progress' && (!body || body.action === 'continue')) {
        if (body) db.setContinueHidden(body);
        return { items: db.items({ shelf: true }).map(({ timeline, key, identity, sample, fileIndex, ...entry }) => entry) };
      }
      if (path === 'activity') return activity ? { ...activity, ...upcoming() } : sync?.activity() || {};
      if (path === 'warm' && !shared) {
        // Opening a title lets the PC find and connect a source before Play.
        if (config.playback?.warm === false || !storage().active) return { disabled: true };
        if (shuttingDown || active || opening || pending || closing) return { busy: true };
        const { quality = 'auto', picture = 'auto', sound = 'auto', englishOnly = false } = body ?? {};
        let media;
        try {
          media = lookup(body, db.catalog());
        } catch {
          return {};
        }
        if (
          !['720p', '1080p', '4k', 'auto'].includes(quality) ||
          !['auto', 'sdr', 'hdr', 'hdr10', 'hlg', 'dv'].includes(picture) ||
          !['auto', 'dolby', 'ac3', 'eac3', 'truehd'].includes(sound) ||
          typeof englishOnly !== 'boolean'
        )
          return {};
        const saved = db.progress(media);
        const resume = saved?.position > 0 && saved.position < saved.duration ? saved : null;
        const { id, season, episode } = media;
        return downloads().warm({
          request: body.request,
          capabilities: body.capabilities,
          selected: { id, season, episode },
          filters: { quality, picture, sound, englishOnly },
          cached: () => Boolean(storage().hint(media, resume, quality)),
        });
      }
      if (path === 'next-episode' && !shared) {
        const s = active;
        if (!s || s.preparing || s.session !== body?.session) throw new Unavailable('Session expired.');
        if (!s.media.episode || !s.media.season) return { next: null };
        if (typeof body.prefetch === 'boolean') {
          s.prefetch = body.prefetch;
          if (!s.prefetch && storage().downloadMode !== 'saved') await sync?.stop(s.nextRequest);
        }
        const next = await nextEpisode(s);
        signal.throwIfAborted();
        if (s !== active || s.session !== body.session) throw new Unavailable('Session expired.');
        if (!next) return { next: null };
        if (body.prefetch === true) prefetchNext(s).catch(() => {});
        return { next: nextStatus(s, next) };
      }
      if (path === 'sync-downloads' && !shared) {
        if (shuttingDown || !storage().active || storage().downloadMode !== 'saved') return { disabled: true };
        if (active?.nextRequest && !active.preparing) return prefetchNext(active);
        return downloads().pulse(body, signal);
      }
      if (path === 'offline-pulse' && !shared) {
        // The PC fills the offline list by itself, with or without an open tab.
        if (shuttingDown || !storage().active) return {};
        clearWatched(storage(), db, offline);
        offline?.balance(storage());
        if (!offline?.wanted().length) return {};
        return downloads().pulse({ request: 'offline-library', capabilities: OFFLINE }, signal);
      }
      if (path === 'offline' && !shared) {
        // Even a read balances the list against cached films and may save it.
        if (!offline || (!body?.action && !storage().active)) return { unavailable: true };
        requireCache();
        if (['pause', 'remove'].includes(body?.action) && sync?.busy) await sync.stop('offline-library');
        const job = sync?.info().preparation;
        // Adding the title on screen ends its quick check, so saving can start.
        if (body?.action === 'add' && job?.warm && progressKey(job) === progressKey(body)) await sync.stop();
        return offline.command(body, { storage: storage(), job });
      }
      if (path === 'cancel') {
        if (typeof body.request === 'string' && sync) await sync.stop(body.request);
        if (body.request && opening?.joining?.request === body.request) opening.joining.cancel();
        if (body.request && opening?.request === body.request) await cancel();
        if (body.request && active?.request === body.request) await stop();
        return {};
      }
      if (path === 'cache') {
        if (body?.action === 'hint') {
          let media;
          try {
            media = resolveMedia(body);
          } catch {
            return {};
          }
          const preparing = active?.preparing || pending || opening?.selection || sync?.busy;
          const job = preparing && cacheView().preparation;
          if (job && progressKey(job) === progressKey(media)) return { item: job, preparing: true };
          const saved = db.progress(media);
          const resume = saved?.position > 0 && saved.position < saved.duration ? saved : null;
          const item = storage().hint(media, resume);
          return { item, unavailable: (!item && sync?.unavailable(media)) || undefined };
        }
        if (body && body.action !== 'cancel') requireCache();
        if (body) jobMessage = '';
        if (body?.action === 'downloads') {
          storage().downloads(body.mode);
          if (body.mode !== 'saved') {
            if (active) active.prefetch = false;
            await sync?.stop();
          }
          return cacheView();
        }
        if ((body?.action === 'cancel' && sync?.busy) || body?.action === 'clear') {
          if (sync?.info().preparation?.offline) await offline?.command({ action: 'pause' }, { storage: storage() });
          if (active) active.prefetch = false;
          if (storage().downloadMode === 'saved') storage().downloads('prepare');
          await sync?.stop();
        }
        if (pending && ['cancel', 'clear'].includes(body?.action)) {
          job.status = 'cancelled';
          jobMessage = 'Preparation stopped.';
          forget();
          if (opening?.preparing) await cancel();
        }
        if (body?.action === 'cancel') {
          if (opening?.preparing) await cancel();
          if (active?.preparing) await stop();
        } else if (body?.action === 'clear') storage().clear();
        else if (body?.action === 'retention') storage().retention(body.days);
        else if (body) throw fault('CACHE');
        return cacheView();
      }
      if (path === 'discover') {
        const sources = list(
          await find(lookup(body, db.catalog()), signal, token().slice(0, 12), true),
          body.capabilities,
        );
        return {
          sources,
          message: sources.length ? undefined : messages[last.failed ? 'PROVIDER' : 'EMPTY'],
        };
      }
      if (path === 'free-options') {
        const catalog = db.catalog();
        let media;
        try {
          media = lookup(body, catalog);
        } catch {
          if (body.season != null || body.episode != null) throw fault('IDENTITY');
          try {
            // Show details can be opened before an episode has been selected.
            media = lookup({ ...body, type: 'series', season: 1, episode: 1 }, catalog);
            delete media.season;
            delete media.episode;
          } catch {
            throw fault('IDENTITY');
          }
        }
        try {
          return await freeOptions(media, signal);
        } catch {
          throw fault(signal.aborted ? 'CANCEL' : 'PROVIDER');
        }
      }
      const checkOnly = Boolean(shared && path === 'check-saved');
      if (path === 'play' || path === 'prepare' || checkOnly) {
        const preparing = checkOnly || path === 'prepare';
        if (!validStreamMode(body?.streamMode)) throw fault('FILTER');
        if (body?.streamMode && preparing) delete body.streamMode;
        // Only the PC's own worker may ask for a title-page check.
        const warm = Boolean(shared && preparing && body?.warm === true);
        if (body && !warm) delete body.warm;
        let media;
        try {
          media = resolveMedia(body);
          if (media.direct) {
            if (body.trackerOnly || (body.key && body.key !== media.candidate.key)) throw fault('IDENTITY');
            body.key = media.candidate.key;
          }
        } catch {
          throw fault('IDENTITY');
        }
        if (preparing) requireCache();
        // Delayed recovery traffic must not cancel a newer preparation.
        if (moved.has(body.previous) || moved.has(body.fromEpisode)) throw movedError();
        if (body.takeover && (pending || opening?.preparing || active?.preparing))
          throw new Conflict('Preparation has started. Check the PC cache and retry.');
        if (
          // An imported video always carries the one exact source key, even
          // on Auto. A second screen must join that pending job as well.
          opening?.selection && (!body.key || media.direct) && !body.trackerOnly &&
          progressKey(opening.selection) === progressKey(media)
        ) {
          // A phone can leave during the first provider check. Let a second
          // device join that job. Cancelling the waiter leaves the original
          // background job alive and cancellable under its own request ID.
          const prior = opening;
          if (prior.joining) throw new Conflict('Another device is already joining this preparation.');
          const wait = Promise.withResolvers();
          prior.joining = { request: body.request, cancel: () => wait.reject(fault('CANCEL')) };
          signal.addEventListener('abort', prior.joining.cancel, { once: true });
          try {
            if (signal.aborted) throw fault('CANCEL');
            await Promise.race([prior.done, wait.promise]);
          } catch (error) {
            if (prior.controller.signal.aborted) throw fault('CANCEL');
            throw error;
          } finally {
            signal.removeEventListener('abort', prior.joining.cancel);
            delete prior.joining;
          }
        } else if (opening?.preparing) await cancel();
        if (opening) throw new Conflict('A source is already being checked. Please retry shortly.');
        if (!body[restoring] && pending) {
          job.status = 'cancelled';
          forget();
        }
        const continuation =
          active &&
          body.previous === active.session &&
          body.recover === true &&
          progressKey(media) === progressKey(active.media);
        const requestBudget = checkOnly
          ? Math.min(60000, prepareBudget)
          : preparing && !warm ? prepareBudget : budget;
        const chain = continuation
          ? active.chain
          : {
              used: 0,
              start: Date.now(),
              limit: checkOnly ? Math.min(3, maxAttempts) : maxAttempts,
              trace: token().slice(0, 12),
              checkOnly,
              until: Date.now() + requestBudget,
              excluded: [],
              origins: new Set(),
              transfers: new Set(),
              engineErrors: 0,
            };
        health.trace(chain.trace, 'request', {
          mode: checkOnly ? 'precheck' : warm ? 'warm' : preparing ? 'prepare' : 'play',
          automatic: !body.key || Boolean(body.recover),
          quality: body.quality,
          recover: Boolean(body.recover),
        });
        // A failure following sustained playback gets a fresh, bounded recovery budget.
        if (continuation && active.reported.has('sustained')) {
          chain.used = 0;
          chain.start = Date.now();
          chain.until = Date.now() + budget;
          chain.engineErrors = 0;
          chain.engineUnavailable = false;
        }
        if (continuation && !body.bridge && !body.renew && !chain.excluded.includes(active.key)) {
          chain.excluded.push(active.key);
          if (active.transferKey) chain.transfers.add(active.transferKey);
        }
        const finish = (error) => {
          health.trace(chain.trace, 'ended', {
            code: error.code,
            n: chain.used,
            totalMs: Date.now() - chain.start,
          });
          if (error.status === 422 && !['TIMELINE', 'CANCEL'].includes(error.code))
            error.message += ' Log ' + chain.trace + '.';
          return error;
        };
        if (chain.used >= chain.limit || chain.until <= Date.now()) {
          const sources = list(active?.rows || [], body.capabilities);
          if (continuation) await stop();
          throw finish(fault('LIMIT', { sources }));
        }
        const controller = new AbortController();
        delete chain.available;
        const replacing = body.previous && body.previous === active?.session ? active : null;
        const task = (opening = { controller, request: body.request, preparing, directId: media.direct && media.id });
        if (preparing && body.background === true) {
          const { id, season, episode } = media;
          task.selection = {
            id, season, episode, selecting: true, background: true, resumeOnStartup: body.resumeOnStartup === true,
            message: 'Checking sources for preparation…',
          };
        }
        const deadline = AbortSignal.timeout(Math.max(1, chain.until - Date.now()));
        const linked = AbortSignal.any([signal, controller.signal, deadline]);
        try {
          task.done = open(media, body, linked, preparing, chain).finally(() => {
            // The search is over either way. Its standby race has no further use.
            chain.standby?.drop();
          });
          const result = await task.done;
          return result;
        } catch (error) {
          if (linked.aborted) {
            if (replacing && replacing === active) await stop(replacing);
            if (deadline.aborted && !signal.aborted && !controller.signal.aborted && chain.available)
              throw finish(fault('TIMELINE', chain.available));
            if (last?.id === progressKey(media)) last.until = 0;
            throw finish(
              fault(deadline.aborted ? 'LIMIT' : 'CANCEL', {
                sources: list(last?.id === progressKey(media) ? last.rows : [], body.capabilities),
              }),
            );
          }
          throw finish(error);
        } finally {
          if (opening === task) {
            opening = null;
            activity = null;
          }
        }
      }
      if (['heartbeat', 'stop', 'event'].includes(path)) {
        const s = active;
        if (!s || s.session !== body.session) {
          if (path === 'stop') return {};
          if (moved.has(body.session)) throw movedError();
          throw new Unavailable('Session expired.');
        }
        if (!s.background) s.used = Date.now();
        if (path === 'heartbeat' && !s.preparing) {
          s.paused = body.paused === true;
          s.hidden = body.hidden === true;
        }
        if (path === 'heartbeat' && Date.now() - (s.sampledAt ?? s.started) >= 30000) {
          s.sampledAt = Date.now();
          const snapshot = (stats) => {
            if (active !== s || s.signal.aborted) return;
            if (stats) {
              s.peers = stats.peers;
              s.swarmMbps = stats.speed == null ? null : (stats.speed * 8) / 1e6;
            }
            const statsNow = data(s);
            trace(s, 'network', { ...statsNow, transferCode: s.cache?.errorCode });
            if (s.reported.has('first')) health.observe(s, 'network', statsNow);
          };
          if (s.engine && !s.reconnecting)
            s.engine
              .status()
              .then(snapshot, () => snapshot(null))
              .catch(() => {});
          else snapshot(null);
        }
        try {
          if (s.preparing) return {};
          if (path === 'event') {
            report(s, body);
            return {};
          }
          let revision = db.progress(s.media)?.revision ?? 0;
          if (body.position != null) {
            revision = db.remember(s.media, s, body.position, body.revision);
            s.played = body.position;
            s.cache.progress(s.played);
            timelines.record(s, body.position, body.frames);
          }
          if (path === 'heartbeat' && s.reported.has('first')) {
            s.cache.ahead?.({ paused: s.paused, buffer: body.buffer, position: body.playhead });
            if (s.nextRequest && (s.prefetch || storage().downloadMode === 'saved')) {
              s.playerBuffer = Number.isFinite(body.buffer) ? body.buffer : 0;
              const focused = s.prefetch && storage().downloadMode === 'prepare' &&
                !s.reconnecting && !s.native &&
                (s.paused || (s.playerBuffer < 2 && s.reported.has('sustained'))) &&
                !s.cache.status().complete && s.cache.status().runway < 15;
              (focused ? repairBeforeNext(s) : prefetchNext(s)).catch(() => {});
            }
          }
          const result = { revision, buffer: s.cache.status() };
          if (path === 'heartbeat' && s.nextLookup?.result)
            result.next = nextStatus(s, s.nextLookup.result);
          return result;
        } finally {
          if (path === 'stop') await stop(s);
        }
      }
      throw new Unavailable('Unknown playback request.');
    },
    async send(id, name, req, res) {
      const s = active;
      if (!s || s.session !== id) return res.writeHead(410).end();
      const sub = /^sub-(\d+)\.vtt$/.exec(name);
      if (sub) return caption(s, +sub[1], res);
      const cc = /^cc-(\d{1,3})-(\d{1,6})\.json$/.exec(name);
      if (cc) return cueWindow(s, +cc[1], +cc[2], res);
      s.lastMediaAt = Date.now();
      return output(s, name, req, res);
    },
    async close() {
      shuttingDown = true;
      clearTimeout(resumeTimer);
      clearInterval(timer);
      await torrents?.close();
      await sync?.close();
      await cancel();
      await stop();
      await cache?.close();
    },
  };
  return player;
}
