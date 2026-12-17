import identities from './ids.json' with { type: 'json' };
import { randomBytes } from 'node:crypto';
import { lookup, discover, selectFile } from './sources.mjs';
import { Engine } from './engine.mjs';
import { prepare, chooseTransport, qualityFor, output, dispose, Unavailable } from './media.mjs';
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
    audio,
    selectedAudio,
    duration,
    cut,
    checkedAt,
    transport: s.direct ? 'direct' : s.native ? 'native' : 'bridge',
    position,
    revision,
    sources,
    start: 0,
    url: base(s) + (s.direct ? 'video.mp4' : 'index.m3u8'),
    mime: s.direct ? 'video/mp4' : 'application/vnd.apple.mpegurl',
    subtitles: s.captions.map(({ language, label }, i) => ({
      language,
      label,
      url: base(s) + 'sub-' + i + '.vtt',
    })),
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
    quality: s.quality,
    audio: s.language,
    transport: s.quality ? mode(s) : undefined,
  };
}

export function prioritize(rows, req, health, resume, partial, limit) {
  const caps = req.capabilities || {};
  const preferred = req.quality === 'auto' ? (caps.uhd ? '4k' : '1080p') : req.quality;
  const exclude = new Set(Array.isArray(req.exclude) ? req.exclude : []);
  const options = rows.filter((c) =>
    req.key
      ? c.key === req.key
      : (!c.manual || resume?.key === c.key) &&
        !exclude.has(c.key) &&
        (!c.quality || req.quality === 'auto' || c.quality === req.quality) &&
        (c.cacheId || !(health.get(c.key, caps)?.cooldown > Date.now())),
  );
  function rank(c) {
    const unsupported =
      (c.hdrHint && !caps.hdr) ||
      (c.codecHint && caps[c.codecHint] === false) ||
      (c.quality === '4k' && !caps.uhd);
    return (
      (resume?.key === c.key ? 1200 : 0) +
      (partial.has(c.key) ? 35 : 0) +
      (preferred === c.quality ? 55 : 0) -
      (unsupported ? 145 : 0) +
      health.rank(c, caps) +
      c.score
    );
  }
  options.sort((a, b) => rank(b) - rank(a));
  const attempts = options.slice(0, limit);
  if (
    !req.key &&
    req.quality === 'auto' &&
    attempts.length >= 3 &&
    attempts.slice(0, 3).every((c) => c.quality !== '1080p')
  ) {
    const fallback = options.find((c) => c.quality === '1080p');
    if (fallback) {
      const idx = attempts.indexOf(fallback);
      if (idx > 2) attempts[idx] = attempts[2];
      attempts[2] = fallback;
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
    cacheOptions,
    protectData = false,
    EngineClass = Engine,
  } = {},
) {
  let active = null,
    opening,
    last,
    closing,
    cache,
    activity,
    jobMessage = '';
  const health = new Health(directory),
    timelines = new Timelines(directory),
    checks = new Map();
  const storage = () => {
    if (!cache) {
      cache = new MediaCache(cacheDirectory, cacheOptions);
      if (protectData) cache.protectPrivate(privateStorage(directory));
    }
    return cache;
  };
  const maxAttempts = clamp(config.playback?.attempts, 5, 1, 8);
  const budget = clamp(config.playback?.budgetMs, 95000, 5000, 180000);
  const timeoutMs = clamp(config.playback?.attemptMs, 20000, 1000, 45000);
  const trace = (s, event, details = {}) =>
    health.trace(s.trace, event, { n: s.n, ms: Date.now() - s.started, ...details });
  async function stop(s = active) {
    if (s && active === s) {
      active = null;
      if (s.preparing && !s.done) jobMessage = 'Preparation stopped. Verified data stays on this PC.';
      const done = dispose(s).then(() => trace(s, 'released', { workers: s.workers.size }));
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
      if (active && (Date.now() - active.used > ttl || Date.now() > active.until)) stop().catch(() => {});
    },
    Math.min(5000, ttl),
  ).unref();
  function list(rows) {
    return rows.map(({ key, label, quality, manual, cut }) => ({
      key,
      label,
      quality,
      manual,
      cut,
      ...checks.get(key),
    }));
  }
  async function find(media, signal, traceId, refresh = false) {
    const id = progressKey(media);
    const complete = storage().candidates(media);
    if (refresh || last?.id !== id || last.until <= Date.now()) {
      const reports = [];
      const rows = await discover(media, config, signal, (report) => {
        reports.push(report);
        health.trace(traceId, 'provider', report);
      });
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
    }
    return [...complete, ...last.rows.filter((r) => !complete.some((c) => c.key === r.key))];
  }
  const cacheView = () => {
    const s = active?.preparing ? active : null;
    const privateData = protectData ? privateStorage(directory) : undefined;
    if (privateData) storage().protectPrivate(privateData);
    return {
      ...storage().status(),
      privateData,
      message: jobMessage,
      preparation: s
        ? {
            id: s.media.id,
            season: s.media.season,
            episode: s.media.episode,
            quality: s.quality,
            background: s.background,
            ...s.cache.status(),
          }
        : null,
    };
  };
  function fill(s, stamp, background) {
    jobMessage = '';
    s.background = background;
    s.until = Date.now() + 4 * 3600000;
    if (background) s.used = s.until;
    s.cache
      .prepare(stamp)
      .then((result) => {
        if (active !== s) return;
        s.done = true;
        jobMessage = result.complete
          ? 'Ready on this PC.'
          : result.warning || 'Partially cached. More space is needed for the entire file.';
        trace(s, 'prepared', { bytes: result.bytes, complete: result.complete });
      })
      .catch((error) => {
        if (active !== s) return;
        s.done = true;
        jobMessage = 'Preparation interrupted. Verified data was retained. Press Prepare to retry.';
        trace(s, 'prepare-error', { code: classify(error, 'DELIVERY') });
      })
      .finally(() => stop(s))
      .catch(() => {});
    return { session: s.session, background };
  }
  async function open(media, req, signal, preparing, chain) {
    if (active?.preparing) await stop();
    if (active && req.previous !== active.session)
      throw new Conflict('The PC player is busy. Stop the current session before starting another.');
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
    if (!['1080p', '4k', 'auto'].includes(req.quality)) throw fault('QUALITY');
    if (!req.language && req.audio == null && saved?.language) req.language = saved.language;
    const traceId = chain.trace;
    activity = { stage: stages.provider, n: 0 };
    const rows = same && req.key === previous.key ? previous.rows : await find(media, signal, traceId);
    const partial = new Set(
      storage()
        .status()
        .items.filter((i) => i.bytes > 0 && i.quality)
        .map((i) => i.key),
    );
    const attempts = prioritize(
      rows,
      { ...req, exclude: chain.excluded },
      health,
      stamp ? resume : null,
      partial,
      chain.limit - chain.used,
    );
    let code =
        last?.failed && !rows.length ? 'PROVIDER' : !attempts.length && rows.length ? 'LIMIT' : 'EMPTY',
      restartKey;
    for (const c of attempts) {
      signal.throwIfAborted();
      if (Date.now() >= chain.until) break;
      const reuse = same && active === previous && active.key === c.key;
      if (!reuse) await stop();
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
      Object.assign(s, {
        caps: req.capabilities || {},
        trace: traceId,
        chain,
        n: ++chain.used,
        started: Date.now(),
        provider: c.provider,
        preparing,
      });
      let stage = 'ENGINE';
      s.stage = (name) => {
        stage = name.toUpperCase();
        activity = { n: s.n, limit: chain.limit, stage: stages[name] };
        trace(s, name);
      };
      const abort = () => s.controller.abort();
      const ms = Math.min(req.key ? Math.max(35000, timeoutMs) : timeoutMs, chain.until - Date.now());
      const timeout = setTimeout(abort, ms);
      signal.addEventListener('abort', abort, { once: true });
      try {
        signal.throwIfAborted();
        trace(s, 'attempt', {
          key: c.key.slice(0, 16),
          providers: c.providers ?? [c.provider],
          hint: c.quality,
          cached: Boolean(c.cacheId),
        });
        if (reuse) {
          await chooseTransport(s, req);
        } else {
          let source = { url: c.url };
          if (c.infoHash) {
            s.stage('engine');
            s.engine = new EngineClass({
              gst: true,
              trackers: config.trackers || [],
              ...engineOptions,
              localOnly: Boolean(fixtures),
            });
            const files = await s.engine.open(
              { hash: c.infoHash, torrent: fixtures?.get(c.infoHash) },
              s.signal,
              () => s.stage('metadata'),
            );
            s.stage('file');
            trace(s, 'files', { count: files.length, indexHint: c.fileIdx });
            s.file = selectFile(media, c, files);
            trace(s, 'unique', { fileIndex: s.file.id, bytes: s.file.length });
            s.captions = captions(s, files);
            source = s.engine.stream(s.file.id);
          }
          s.stage(c.infoHash || c.cacheId ? 'cache' : 'delivery');
          s.cache = await storage().open({ media, candidate: c, file: s.file, source, signal: s.signal });
          s.identity = s.cache.identity;
          const prior = s.cache.status();
          // Let a prepared window feed the decoder directly on a new session.
          await prepare(s, s.cache.source, prior.bytes >= 16 * 1024 ** 2 ? { ...req, bridge: true } : req);
          if (preparing && !s.cache.status().cacheable) throw fault('CACHE');
        }
        s.signal.throwIfAborted();
        s.cache.describe({
          duration: s.duration,
          quality: s.quality,
          transport: preparing ? 'prepare' : mode(s),
        });
        s.language = s.audio.find((t) => t.id === s.selectedAudio).language;
        s.checkedAt = clock();
        s.rows = rows;
        const stats = await s.engine?.status().catch(() => null);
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
        checks.set(c.key, {
          status: 'Checked',
          checkedAt: s.checkedAt,
          quality: s.quality,
          videoCodec: s.videoCodec,
        });
        const resolution = preparing
          ? { position: stamp && resume?.key === c.key ? stamp : 0 }
          : await timelines.resolve(resume, s, stamp, req);
        if (!resolution) {
          restartKey ??= c.key;
          throw fault('TIMELINE');
        }
        s.signal.throwIfAborted();
        signal.throwIfAborted();
        const { position, ...details } = resolution;
        trace(s, preparing ? 'preparing' : 'ready', details);
        s.session = token();
        s.used = Date.now();
        s.played = 0;
        s.reported = new Set();
        active = s;
        if (preparing) return fill(s, position, req.background === true);
        s.cache.progress(position);
        return {
          ...view(s, list(rows), Math.min(Math.max(position, 0), s.duration), saved?.revision ?? 0),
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
        const timedOut = s.signal.aborted && !signal.aborted;
        if (!Object.hasOwn(messages, code)) code = stage === 'TRANSPORT' ? 'CONVERT' : 'PROBE';
        if (code === 'TIMELINE') restartKey ??= c.key;
        const metrics = data(s);
        await dispose(s);
        trace(s, 'failed', {
          code,
          stage,
          timedOut,
          matches: error.matches,
          workers: s.workers.size,
          ...metrics,
        });
        signal.throwIfAborted();
        chain.excluded.push(c.key);
        const video = s.probe?.streams?.find((t) => t.codec_type === 'video' && !t.disposition?.attached_pic);
        if (code === 'QUALITY' && video && !qualityFor(video.width, video.height)) code = 'BELOW_FLOOR';
        if (code !== 'TIMELINE') {
          checks.set(c.key, { status: messages[code], checkedAt: clock() });
          health.observe(s, 'failure', { ...metrics, code });
        }
        if (code === 'ENGINE' || code === 'CONVERT') break;
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
        if (checks.size > 500) checks.delete(checks.keys().next().value);
      }
    }
    if (active && active === previous) await stop();
    throw fault(restartKey ? 'TIMELINE' : code, {
      restartRequired: Boolean(restartKey),
      restartKey,
      sources: list(rows),
    });
  }

  function report(s, body) {
    let { event } = body;
    if (!['loaded', 'first', 'sustained', 'stall', 'failure', 'seek', 'audio'].includes(event)) return;
    if (s.reported.has(event) && !['stall', 'seek'].includes(event)) return;
    s.reported.add(event);
    const values = data(s);
    for (const k of ['buffer', 'dropped', 'frames', 'startMs']) {
      if (Number.isFinite(body[k]) && body[k] >= 0 && body[k] < 1e8) values[k] = body[k];
    }
    if (event === 'failure')
      values.code = ['DECODE', 'LOAD', 'STALL', 'QUALITY', 'CONVERT'].includes(body.code)
        ? body.code
        : 'LOAD';
    trace(s, event, values);
    if (!['loaded', 'seek', 'audio'].includes(event)) health.observe(s, event, values);
  }
  async function cancel() {
    const task = opening;
    task?.controller.abort();
    await task?.done?.catch(() => {});
  }
  return {
    get active() {
      return active;
    },
    get busy() {
      return Boolean(active || opening || closing);
    },
    async api(path, body, signal = new AbortController().signal) {
      if (path === 'catalog') {
        if (body) db.registerCatalog(body.entries);
        return { entries: db.catalog(), identities };
      }
      if (path === 'archive') return body ? db.sync(body) : db.snapshot();
      if (path === 'progress' && !body)
        return { items: db.items().map(({ timeline, key, identity, sample, fileIndex, ...entry }) => entry) };
      if (path === 'activity') return activity || {};
      if (path === 'cancel') {
        if (body.request && opening?.request === body.request) await cancel();
        if (body.request && active?.request === body.request) await stop();
        return {};
      }
      if (path === 'cache') {
        if (body) jobMessage = '';
        if (body?.action === 'cancel') {
          if (opening?.preparing) await cancel();
          if (active?.preparing) await stop();
        } else if (body?.action === 'clear') storage().clear();
        else if (body?.action === 'retention') storage().retention(body.days);
        else if (body) throw fault('CACHE');
        return cacheView();
      }
      if (path === 'discover') {
        const sources = list(await find(lookup(body, db.catalog()), signal, token().slice(0, 12), true));
        return {
          sources,
          message: sources.length ? undefined : messages[last.failed ? 'PROVIDER' : 'EMPTY'],
        };
      }
      if (path === 'play' || path === 'prepare') {
        const preparing = path === 'prepare';
        if (opening?.preparing) await cancel();
        if (opening) throw new Conflict('A source is already being checked. Please retry shortly.');
        let media;
        try {
          media = lookup(body, db.catalog());
        } catch {
          throw fault('IDENTITY');
        }
        const continuation =
          active &&
          body.previous === active.session &&
          body.recover === true &&
          progressKey(media) === progressKey(active.media);
        const chain = continuation
          ? active.chain
          : {
              used: 0,
              limit: maxAttempts,
              trace: token().slice(0, 12),
              until: Date.now() + budget,
              excluded: [],
            };
        // A failure following sustained playback gets a fresh, bounded recovery budget.
        if (continuation && active.reported.has('sustained')) {
          chain.used = 0;
          chain.until = Date.now() + budget;
        }
        if (continuation && !body.bridge && !chain.excluded.includes(active.key))
          chain.excluded.push(active.key);
        if (chain.used >= chain.limit || chain.until <= Date.now()) {
          const sources = list(active?.rows || []);
          if (continuation) await stop();
          throw fault('LIMIT', { sources });
        }
        const controller = new AbortController();
        const task = (opening = { controller, request: body.request, preparing });
        const deadline = AbortSignal.timeout(Math.max(1, chain.until - Date.now()));
        const linked = AbortSignal.any([signal, controller.signal, deadline]);
        try {
          task.done = open(media, body, linked, preparing, chain);
          const result = await task.done;
          if (active?.session === result.session) active.request = body.request;
          return result;
        } catch (error) {
          if (linked.aborted)
            throw fault(deadline.aborted ? 'LIMIT' : 'CANCEL', { sources: list(last?.rows || []) });
          throw error;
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
          throw new Unavailable('Session expired.');
        }
        if (!s.background) s.used = Date.now();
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
          return { revision, buffer: s.cache.status() };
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
      return output(s, name, req, res);
    },
    async close() {
      clearInterval(timer);
      await cancel();
      await stop();
      await cache?.close();
    },
  };
}
