import { createHash } from 'node:crypto';
import { isIP } from 'node:net';
import { movies } from './library.mjs';
import ids from './ids.json' with { type: 'json' };

// ids.json joins stable archive IDs to IMDb title IDs. Verified 2026-12-16
// against https://datasets.imdbws.com/title.basics.tsv.gz (title, year, type).
// Mother and The Beach exclude same-year documentaries. Alternate titles:
// https://www.imdb.com/title/tt0337103/ (Crimson Rivers II)
// https://www.imdb.com/title/tt2438644/ (The Keeper of Lost Causes)
// https://www.imdb.com/title/tt9243946/ (El Camino)
const titles = new Map(
  movies.map(({ id, title, year, type = 'movie' }) => [id, { id, title, year, type, imdb: ids[id] }]),
);
const aliases = {
  tt0337103: [
    'Crimson Rivers 2',
    'Crimson Rivers 2 Angels of the Apocalypse',
    'Crimson Rivers II Angels of the Apocalypse',
  ],
  tt2438644: ['Department Q The Keeper of Lost Causes'],
  tt9243946: ['El Camino'],
  tt0114369: ['Seven'],
};

export function lookup({ id, season, episode, type, year, imdb } = {}, catalog = []) {
  // Added titles come only from the private library's validated catalog.
  // Request-supplied names, IDs and years cannot create a playable identity.
  const added = catalog.find((entry) => entry.id === id);
  const media =
    titles.get(id) ||
    (added && {
      id: added.id,
      title: added.title,
      year: added.year,
      type: added.type,
      imdb: added.imdbId,
    });
  if (
    !media ||
    !/^tt\d{7,10}$/.test(media.imdb) ||
    (type != null && type !== media.type) ||
    (year != null && year !== media.year) ||
    (imdb != null && imdb !== media.imdb)
  )
    throw Error('Unknown or conflicting catalog identity.');
  if (media.type === 'movie') {
    if (season != null || episode != null) throw Error('Unexpected episode for a movie.');
    return { ...media };
  }
  if (
    !Number.isInteger(season) ||
    season < 0 ||
    season > 999 ||
    !Number.isInteger(episode) ||
    episode < 1 ||
    episode > 9999
  )
    throw Error('Choose a season and episode.');
  return { ...media, season, episode };
}

function words(value) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}|['’]/gu, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function episodeTags(text) {
  const pattern =
    /(?:^|[^a-z0-9])(?:s(?:eason)?[ ._-]*(\d{1,3})[ ._-]*e(?:pisode)?[ ._-]*(\d{1,4})|(\d{1,2})x(\d{1,3}))(?!\d)/gi;
  return [...text.matchAll(pattern)].map((m) => {
    // Avoid ranges and double episodes such as S01E02E03 or 1x02-03.
    const tail = text.slice(m.index + m[0].length);
    const multiple =
      /^[a-z0-9]/i.test(tail) ||
      /^[ ._-]*e(?:p(?:isode)?)?\d/i.test(tail) ||
      /^[ .]*(?:[-+&,]|to|and)[ .]*(?:[es])?\d{1,3}(?!\d)/i.test(tail) ||
      /^\.\d{1,3}(?:\.|$)/.test(tail);
    return { season: Number(m[1] ?? m[3]), episode: Number(m[2] ?? m[4]), multiple };
  });
}

function conflicting(media, text) {
  if ([...text.matchAll(/\btt\d{7,10}\b/gi)].some((m) => m[0].toLowerCase() !== media.imdb)) return true;
  const name = words(media.title) + ' ';
  if (
    text.split(/[\n\\/]/).some((line) => {
      const release = words(line);
      if (!release.startsWith(name)) return false;
      const year = /^(?:19|20)\d\d\b/.exec(release.slice(name.length));
      return year && Number(year[0]) !== media.year;
    })
  )
    return true;
  if (
    media.type === 'series' &&
    [...text.matchAll(/(?:^|[^\w]|_)s(?:eason)?[ ._-]*(\d{1,3})\b/gi)].some(
      (m) => Number(m[1]) !== media.season,
    )
  )
    return true;
  return episodeTags(text).some(
    (tag) => tag.multiple || tag.season !== media.season || tag.episode !== media.episode,
  );
}

function titleMatch(media, filename) {
  const release = words(filename.replace(/^\[[^\]]{1,50}\]\s*/, ''));
  return [media.title, ...(aliases[media.imdb] || [])].some((title) => {
    const name = words(title);
    if (!release.startsWith(name + ' ')) return false;
    const suffix = release.slice(name.length + 1);
    if (media.type === 'movie') return suffix === String(media.year) || suffix.startsWith(media.year + ' ');
    // The series IMDb ID identifies the show even when its filename has no
    // premiere year. A contradictory year or a sequel title is not a match.
    if (suffix === String(media.year)) return true;
    const rest = suffix.replace(new RegExp('^' + media.year + ' '), '');
    return /^(?:s(?:eason)? *\d{1,3}(?:e\d+|\b)|\d{1,2}x\d{1,3}\b|complete\b)/.test(rest);
  });
}

function matches(media, path) {
  if (typeof path !== 'string' || path.length > 2048 || conflicting(media, path)) return false;
  const parts = path.split(/[\\/]/);
  const file = parts.pop();
  if (media.type === 'movie') return titleMatch(media, file);
  const tags = episodeTags(file);
  if (tags.length !== 1) return false;
  return (
    titleMatch(media, file) ||
    (/^(?:s(?:eason)?[ ._-]*\d|[0-9]{1,2}x\d)/i.test(file) &&
      parts.some((part) => titleMatch(media, part) || words(part) === words(media.title)))
  );
}

function extra(text) {
  return /\b(?:sample|trailer|extras?|bonus|featurettes?|deleted scenes?|behind the scenes|teaser|preview|recap|interviews|making of|outtakes?|cd *\d+|disc *\d+|part *\d+)\b/.test(
    words(text),
  );
}

function edition(text) {
  const tags = words(text).match(
    /\b(?:directors? cut|extended|theatrical|unrated|uncut|alternate|alternative|fan edit|special edition|final cut|redux|international cut|tv cut|open matte)\b/g,
  );
  return [...new Set(tags)].join(' + ');
}

// MatriX.152 sorts file_stats by path, then assigns one-based IDs. Stremio's
// zero-based fileIdx refers to the original metainfo order. Never translate it
// arithmetically, nor fall back to a large file or the adjacent episode.
export function selectFile(media, candidate, files) {
  const matchesFound = files.filter((file) => {
    const path = file?.path;
    if (
      typeof path !== 'string' ||
      path.length > 2048 ||
      !/\.(?:mkv|mp4|m4v|webm|mov|avi|ts|m2ts)$/i.test(path) ||
      extra(path) ||
      !matches(media, path)
    )
      return false;
    const cut = edition(path);
    return (
      (!cut || cut === candidate.cut) &&
      (!candidate.fileName || candidate.fileName === path.split(/[\\/]/).pop())
    );
  });
  if (matchesFound.length !== 1)
    throw Object.assign(Error('Cannot identify one exact title, episode and edition.'), {
      matches: matchesFound.length,
    });
  return matchesFound[0];
}

function webURL(value) {
  if (typeof value !== 'string' || value.length > 4096 || /[\u0000-\u0020\\]/.test(value)) return;
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.hash) return;
  return url;
}

function publicHTTPS(url) {
  return (
    url?.protocol === 'https:' &&
    !isIP(url.hostname) &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) &&
    !/\.(?:localhost|local|internal|home|lan)$/i.test(url.hostname)
  );
}

function directURL(value, addon, config) {
  const url = webURL(value);
  if (!url) return;
  if (addon) {
    // Only explicitly named HTTPS origins. Never follow a redirect or honor
    // addon-provided proxy headers, executable regexes, trackers or credentials.
    if (publicHTTPS(url) && Array.isArray(addon.directHosts) && addon.directHosts.includes(url.host))
      return url.href;
  } else if (
    publicHTTPS(url) ||
    (url.protocol === 'http:' &&
      url.hostname === '127.0.0.1' &&
      url.port &&
      Array.isArray(config.localOrigins) &&
      config.localOrigins.includes(url.origin))
  ) {
    return url.href;
  }
}

function hint(text) {
  const tags = words(text);
  if (/\b(?:2160p?|4k|uhd)\b/.test(tags)) return '4k';
  if (/\b1080p?\b/.test(tags)) return '1080p';
  return null;
}

function candidate(media, stream, config, addon, index) {
  if (!stream || typeof stream !== 'object' || Array.isArray(stream)) return;
  if (stream.infoHash != null && stream.url != null) return;
  if (['season', 'episode', 'imdb', 'type', 'year'].some((k) => stream[k] != null && stream[k] !== media[k]))
    return;
  const item = {};
  if (typeof stream.infoHash === 'string' && /^[0-9a-f]{40}$/i.test(stream.infoHash)) {
    item.infoHash = stream.infoHash.toLowerCase();
    if (stream.fileIdx != null) {
      if (!Number.isSafeInteger(stream.fileIdx) || stream.fileIdx < 0) return;
      item.fileIdx = stream.fileIdx;
    }
  } else {
    if (stream.infoHash != null || stream.fileIdx != null) return;
    item.url = directURL(stream.url, addon, config);
    if (!item.url) return;
  }

  if (!addon) {
    // A host entry explicitly binds one known resource to a catalog item.
    if (
      media.id !== stream.id ||
      (media.type === 'series' && stream.episode == null) ||
      (media.type === 'series' && stream.season == null)
    )
      return;
    if (stream.fileName != null) {
      if (typeof stream.fileName !== 'string' || !stream.fileName || stream.fileName.length > 255) return;
      item.fileName = stream.fileName;
    }
  }

  const fields = addon
    ? [stream.behaviorHints?.filename, stream.description, stream.title, stream.name]
    : [stream.label, stream.fileName];
  if (fields.some((x) => x != null && (typeof x !== 'string' || x.length > 2048))) return;
  const text = fields.filter(Boolean).join('\n');
  if (addon && (conflicting(media, text) || extra(text))) return;
  // A hash has an independent mandatory file-list check. A direct stream
  // requires an exact release identity up front, in addition to the IMDb request.
  let exact = text.split(/\r?\n/).some((line) => matches(media, line.trim()));
  if (addon && item.url) {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(item.url).pathname);
    } catch {
      return;
    }
    if (extra(pathname) || conflicting(media, pathname)) return;
    const filename = stream.behaviorHints?.filename;
    exact = filename ? matches(media, filename) : exact || matches(media, pathname);
    if (!exact) return;
  }
  const quality = hint(text);
  const tags = words(text);
  if (addon && !quality && /\b(?:360|480|576|720)p\b/.test(tags)) return;
  const disc = /\b(?:remux|blu ?ray|bdremux)\b/.test(tags);
  const english = /\b(?:eng|english|multi|dual audio)\b/.test(tags);
  const cut = !addon && typeof stream.cut === 'string' ? words(stream.cut).slice(0, 60) : edition(text);
  const manual = Boolean((addon || !stream.cut) && cut && cut !== 'theatrical');
  // The display label never contains third-party release text or endpoint data.
  const provider = addon ? addon.name || 'Source' : 'Host';
  const label = addon
    ? [provider, '#' + (index + 1), disc && (/\b(?:bd)?remux\b/.test(tags) ? 'Remux' : 'Blu-ray'), cut]
        .filter(Boolean)
        .join(' · ')
    : stream.label || 'Host source ' + (index + 1);
  const key = createHash('sha256')
    .update(
      JSON.stringify([media.id, media.season, media.episode, item.infoHash ?? item.url, cut, item.fileName]),
    )
    .digest('hex');
  // Only a discovery order. The broker checks actual dimensions, codecs and
  // delivery before playing, including for 4K/remux and English claims.
  const hintCount = /(?:👤|seeders?:?)\s*(\d{1,8})/i.exec(text);
  const seedHint = hintCount ? Number(hintCount[1]) : null;
  const codecHint = /\b(hevc|h ?265|x265)\b/.test(tags) ? 'hevc' : /\bav1\b/.test(tags) ? 'av1' : null;
  const hdrHint = /\b(hdr|hdr10|dolby vision|dovi|dv)\b/.test(tags);
  const transferKey = createHash('sha256')
    .update(
      JSON.stringify([media.imdb, media.season, media.episode, item.infoHash ?? item.url, item.fileName]),
    )
    .digest('hex');
  const score =
    (quality === '4k' ? 35 : quality ? 15 : 0) +
    (disc ? 4 : 0) +
    (english ? 2 : 0) +
    (addon ? 0 : 5) +
    (item.url ? 1 : 0) +
    (exact ? 3 : 0) +
    (seedHint === null ? 0 : Math.min(12, 2 * Math.log2(seedHint + 1)) - (seedHint === 0 ? 5 : 0));
  return {
    ...item,
    provider,
    providers: [provider],
    seedHint,
    codecHint,
    hdrHint,
    transferKey,
    label: label.slice(0, 100),
    key,
    quality,
    cut,
    manual,
    score,
  };
}

async function streams(media, addon, signal, report) {
  const url = webURL(addon?.baseUrl);
  if (!publicHTTPS(url) || url.search || (addon.name && typeof addon.name !== 'string')) return [];
  const video = media.type === 'movie' ? media.imdb : [media.imdb, media.season, media.episode].join(':');
  url.pathname =
    url.pathname.replace(/(?:\/manifest\.json)?\/?$/, '') + '/stream/' + media.type + '/' + video + '.json';
  const timeout = AbortSignal.timeout(6500);
  const response = await fetch(url, {
    redirect: 'error',
    headers: { Accept: 'application/json' },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  report.http = response.status;
  const limit = 512 * 1024;
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    report.failure = response.ok ? 'SIZE' : 'HTTP';
    await response.body?.cancel();
    return [];
  }
  let length = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > limit) {
      report.failure = 'SIZE';
      return [];
    }
    chunks.push(chunk);
  }
  const list = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.streams;
  if (!Array.isArray(list)) {
    report.failure = 'SCHEMA';
    return [];
  }
  report.received = list.length;
  return list.slice(0, 250);
}

export async function discover(media, config = {}, signal, trace = () => {}) {
  signal?.throwIfAborted();
  const addons = Array.isArray(config.addons) ? config.addons.slice(0, 8) : [];
  const local = Array.isArray(config.sources) ? config.sources : [];
  const groups = await Promise.all(
    addons.map(async (addon) => {
      const start = Date.now();
      const report = { provider: String(addon?.name || 'Provider').slice(0, 35) };
      const rows = await streams(media, addon, signal, report).catch((e) => {
        report.failure = signal?.aborted
          ? 'CANCEL'
          : e.name === 'TimeoutError'
            ? 'TIMEOUT'
            : e.name === 'SyntaxError'
              ? 'SCHEMA'
              : 'NETWORK';
        return [];
      });
      const normalized = rows.map((row, i) => candidate(media, row, config, addon, i)).filter(Boolean);
      trace({
        ...report,
        ms: Date.now() - start,
        accepted: normalized.length,
        rejected: rows.length - normalized.length,
      });
      return normalized;
    }),
  );
  signal?.throwIfAborted();
  const found = new Map();
  for (const row of [...local.map((s, i) => candidate(media, s, config, null, i)), ...groups.flat()]) {
    if (!row) continue;
    const existing = found.get(row.transferKey);
    if (!existing) {
      found.set(row.transferKey, row);
      continue;
    }
    if (!existing.providers.includes(row.provider)) existing.providers.push(row.provider);
    if (existing.cut !== row.cut && row.cut) existing.manual = true;
    existing.score = Math.max(existing.score, row.score);
    if (row.seedHint != null) existing.seedHint = Math.max(existing.seedHint || 0, row.seedHint);
  }
  return [...found.values()].sort((a, b) => Number(a.manual) - Number(b.manual) || b.score - a.score);
}
