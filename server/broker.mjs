import { randomBytes, createHash } from 'node:crypto';
import { lookup, discover, selectFile } from './sources.mjs';
import { Engine } from './engine.mjs';
import { prepare, chooseTransport, output, dispose, Unavailable } from './media.mjs';
import { Conflict, progressKey } from './library.mjs';

const token = () => randomBytes(24).toString('hex');
const clock = () => new Date().toISOString();
const base = (s) => '/media/' + s.session + '/';
const encode = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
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

// Unknown cuts only resume on the same resource. Cross-source timestamps require
// an explicit edition and matching runtime, timebase and video frame cadence.
function sameTimeline(old, s) {
  if (!old || Math.abs(old.duration - s.duration) > 0.5) return false;
  return old.key === s.key || Boolean(s.cut && old.cut === s.cut && old.timeline === s.timeline);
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
export function broker(config, db, { fixtures, ttl = 45000, engineOptions = {} } = {}) {
  let active, opening, last, closing;
  const checks = new Map();
  async function stop(s = active) {
    if (s && active === s) {
      active = null;
      closing = dispose(s);
    }
    await closing;
  }
  const timer = setInterval(
    () => {
      if (active && Date.now() - active.used > ttl) stop().catch(() => {});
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
  async function find(media, signal, refresh = false) {
    const id = progressKey(media);
    if (!refresh && last?.id === id && last.until > Date.now()) return last.rows;
    const rows = await discover(media, config, signal);
    last = { id, rows, until: Date.now() + 120000 };
    return rows;
  }
  async function open(media, req, signal) {
    if (active && req.previous !== active.session)
      throw new Conflict('The PC player is busy. Stop the current session before starting another.');
    const previous = active;
    const saved = db.progress(media);
    const resume = previous && progressKey(previous.media) === progressKey(media) ? previous : saved;
    const stamp = req.restart
      ? 0
      : previous && resume === previous && Number.isFinite(req.position)
        ? req.position
        : saved?.position < saved?.duration
          ? saved.position
          : 0;
    const rows =
      previous &&
      previous.key === req.key &&
      previous.media.id === media.id &&
      progressKey(previous.media) === progressKey(media)
        ? previous.rows
        : await find(media, signal);
    const choice = req.quality;
    if (!req.language && req.audio == null && saved?.language) req.language = saved.language;
    if (!['1080p', '4k', 'auto'].includes(choice)) throw new Unavailable('Invalid quality setting.');
    const preferred = choice === 'auto' ? (req.capabilities?.uhd ? '4k' : '1080p') : choice;
    const options = rows.filter((c) =>
      req.key ? c.key === req.key : !c.manual && !req.exclude?.includes(c.key),
    );
    function rank(c) {
      return (
        (stamp > 0 && c.key === resume.key ? 1000 : 0) +
        (c.quality === preferred ? 100 : c.quality ? 0 : 50) +
        (checks.get(c.key)?.status === 'Unavailable' ? -60 : 0) +
        c.score
      );
    }
    options.sort((a, b) => rank(b) - rank(a));
    let reason = 'No usable automatic match. Choose an alternative source.',
      restartKey;
    const attempts = options.slice(0, 4);
    if (!req.key && attempts.length >= 3 && attempts.every((c) => c.provider === attempts[0].provider)) {
      const other = options.find((c) => c.provider !== attempts[0].provider && c.quality === preferred);
      if (other) attempts[1] = other;
    }
    // Reserve one fallback slot at the floor when the first several UHD peers fail.
    if (
      !req.key &&
      choice === 'auto' &&
      attempts.length === 4 &&
      !attempts.some((c) => c.quality === '1080p')
    ) {
      const fallback = options.find((c) => c.quality === '1080p');
      if (fallback) attempts[2] = fallback;
    }
    if (!attempts.length) {
      await stop();
      throw new Unavailable(reason);
    }
    for (const c of attempts) {
      signal.throwIfAborted();
      const reuse = active && active.key === c.key;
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
      const abort = () => s.controller.abort();
      const timeout = setTimeout(abort, attempts.length === 1 ? 35000 : 21500);
      signal.addEventListener('abort', abort, { once: true });
      try {
        signal.throwIfAborted();
        if (reuse) {
          active = null;
          await chooseTransport(s, req);
        } else {
          let source = { url: c.url };
          if (c.infoHash) {
            const torrent = fixtures?.get(c.infoHash);
            s.engine = new Engine({
              gst: true,
              trackers: config.trackers || [],
              ...engineOptions,
              localOnly: Boolean(fixtures),
            });
            const files = await s.engine.open({ hash: c.infoHash, torrent }, s.signal);
            s.file = selectFile(media, c, files);
            s.captions = captions(s, files);
            source = s.engine.stream(s.file.id);
          }
          await prepare(s, source, req);
        }
        s.signal.throwIfAborted();
        const track = s.probe.streams.find((t) => t.index === s.videoIndex);
        s.timeline = encode([
          progressKey(media),
          s.cut,
          track.avg_frame_rate,
          Number(track.start_time || 0).toFixed(1),
          track.nb_frames,
        ]);
        s.language = s.audio.find((t) => t.id === s.selectedAudio).language;
        s.checkedAt = clock();
        s.rows = rows;
        checks.set(c.key, {
          status: 'Checked',
          checkedAt: s.checkedAt,
          quality: s.quality,
          videoCodec: s.videoCodec,
        });
        if (stamp > 0 && !sameTimeline(resume, s)) {
          restartKey ??= c.key;
          throw new Conflict('Different edition');
        }
        s.session = token();
        s.used = Date.now();
        active = s;
        return view(s, list(rows), Math.min(Math.max(stamp, 0), s.duration), saved?.revision ?? 0);
      } catch (error) {
        await dispose(s);
        signal.throwIfAborted();
        if (!(error instanceof Conflict)) {
          checks.set(c.key, { status: 'Unavailable', checkedAt: clock() });
          reason =
            error instanceof Unavailable
              ? error.message
              : 'Source unavailable or episode ambiguous. Try another source.';
        }
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
        if (checks.size > 500) checks.delete(checks.keys().next().value);
      }
    }
    if (restartKey) reason = 'This edition may have a different timeline. Choose a source and start over.';
    throw Object.assign(new Unavailable(reason), {
      restartRequired: Boolean(restartKey),
      restartKey,
      sources: list(rows),
    });
  }
  return {
    get active() {
      return active;
    },
    async api(path, body, signal) {
      if (path === 'catalog') {
        if (body) db.registerCatalog(body.entries);
        return { entries: db.catalog() };
      }
      if (path === 'archive') return body ? db.sync(body) : db.snapshot();
      if (path === 'progress' && !body)
        return { items: db.items().map(({ timeline, key, ...publicEntry }) => publicEntry) };
      if (path === 'discover') {
        const sources = list(await find(lookup(body, db.catalog()), signal, true));
        return {
          sources,
          message: sources.length
            ? undefined
            : 'No exact source is available. Check the episode or try again later.',
        };
      }
      if (path === 'play') {
        if (opening) throw new Conflict('A source is already being checked. Please retry shortly.');
        const cancel = new AbortController();
        opening = cancel;
        try {
          return await open(
            lookup(body, db.catalog()),
            body,
            AbortSignal.any([signal, cancel.signal, AbortSignal.timeout(90000)]),
          );
        } finally {
          opening = null;
        }
      }
      if (path === 'stop' || path === 'heartbeat') {
        const s = active;
        if (!s || s.session !== body.session) {
          if (path === 'stop') return {};
          throw new Unavailable('Session expired.');
        }
        s.used = Date.now();
        try {
          const revision =
            body.position != null
              ? db.remember(s.media, s, body.position, body.revision)
              : (db.progress(s.media)?.revision ?? 0);
          return { revision };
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
      opening?.abort();
      await stop();
    },
  };
}
