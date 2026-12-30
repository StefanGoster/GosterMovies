import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { isIP } from 'node:net';
import { rutorStreams } from './rutor.mjs';

// How many configured feeds are asked for one title.
const FEEDS = 12;
// Existing PCs keep their exact local configuration. Extend the original
// five-feed preset in memory only. Opt-outs and custom lists stay untouched.
const stock = [
  'https://torrentio.strem.fun/manifest.json',
  'https://pipe.boringways.workers.dev/manifest.json',
  'https://cometfortheweebs.midnightignite.me/manifest.json',
  'https://meteorfortheweebs.midnightignite.me/stremio/manifest.json',
  'https://torrentsdb.com/manifest.json',
];
export function withBackups(config) {
  const addons = config.addons;
  if (config.publicBackups === false || !Array.isArray(addons) || addons.length !== stock.length ||
      !stock.every((url, i) => addons[i]?.baseUrl === url && Object.keys(addons[i]).every(k => ['name','baseUrl'].includes(k))))
    return config;
  return { ...config, addons: [...addons,
    { name: 'MediaFusion', baseUrl: 'https://mediafusion.forthewizards.uk/manifest.json', torrentsOnly: true },
    { name: 'Peerflix', baseUrl: 'https://peerflix.mov/manifest.json', torrentsOnly: true },
  ] };
}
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

// Only the shipped RU list can supply an original title and premiere year.
// A different cut, type, IMDb ID or unrelated same-name remake still fails.
const ru = { window: {} };
runInNewContext(readFileSync(new URL('../dist/ru-data.js', import.meta.url), 'utf8'), ru);
const russianTitles = new Map(ru.window.GosterRU.map(row => [row.imdbId, row]));
function original(media) {
  const row = russianTitles.get(media.imdb);
  if (row && row.type === media.type && (row.year === media.year || row.originalYear === media.year)) return row;
}
function validYear(media, year) {
  if (year === media.year) return true;
  const entry = original(media);
  return entry && (entry.year === year || entry.originalYear === year);
}
function names(media) {
  const row = original(media);
  return [media.title, ...(aliases[media.imdb] || []), ...(row ? [row.ru, row.title] : [])];
}

function validEpisode(season, episode) {
  return (
    Number.isInteger(season) &&
    season >= 0 &&
    season <= 999 &&
    Number.isInteger(episode) &&
    episode >= 1 &&
    episode <= 9999
  );
}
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
  if (!validEpisode(season, episode)) throw Error('Choose a season and episode.');
  return { ...media, season, episode };
}

function words(value) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}|['’]/gu, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9а-я]+/g, ' ')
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
  const prefixes = names(media).map(name => words(name) + ' ');
  if (
    text.split(/[\n\\/]/).some((line) => {
      const release = words(line);
      const name = prefixes.find(prefix => release.startsWith(prefix));
      if (!name) return false;
      const year = /^(?:19|20)\d\d\b/.exec(release.slice(name.length));
      return year && !validYear(media, Number(year[0]));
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
  return names(media).some((title) => {
    const name = words(title);
    if (!release.startsWith(name + ' ')) return false;
    const suffix = release.slice(name.length + 1);
    const year = /^(?:19|20)\d\d(?= |$)/.exec(suffix)?.[0];
    if (media.type === 'movie') return Boolean(year && validYear(media, Number(year)));
    // The series IMDb ID identifies the show even when its filename has no
    // premiere year. A contradictory year or a sequel title is not a match.
    if (year && !validYear(media, Number(year))) return false;
    if (suffix === year) return true;
    const rest = year ? suffix.slice(5) : suffix;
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
      parts.some((part) => titleMatch(media, part) || names(media).some(name => words(part) === words(name))))
  );
}

function extra(text) {
  return (
    /(?:^|[^\p{L}])(?:сэмпл|семпл|трейлер|бонусы?|дополнительные материалы|интервью|отрывок|тизер)(?!\p{L})/iu.test(
      text,
    ) ||
    /\b(?:sample|trailer|extras?|bonus|featurettes?|deleted scenes?|behind the scenes|teaser|preview|recap|interviews|making of|outtakes?|cd *\d+|disc *\d+|part *\d+)\b/.test(
      words(text),
    )
  );
}

// Some bilingual indexes name a release "local title / canonical title (year)"
// but the file itself only has the local title. Accept the translation only
// from that paired line on this hash. It is never a global catalogue alias.
function localTitle(media, text) {
  for (const line of text.split(/\r?\n/)) {
    const pair = /^(?:📄\s*)?([\p{Script=Cyrillic}\d .,:!?'-]{2,120})\s+\/\s+([^/]+)$/u.exec(line.trim());
    if (!pair || !/\p{Script=Cyrillic}/u.test(pair[1]) || !titleMatch(media, pair[2])) continue;
    return pair[1]
      .trim()
      .toLowerCase()
      .replace(/[\s.,:!?'-]+/g, ' ');
  }
}

function pairedFile(media, candidate, path) {
  if (!candidate.infoHash || conflicting(media, path)) return false;
  const file = path.split(/[\\/]/).pop();
  const stem = file.replace(/\.[^.]+$/, '');
  // A missing year only qualifies with an exact provider filename, canonical
  // basename, and separate exact title/year evidence on the release.
  if (media.type === 'movie' && candidate.yearless === file && words(stem) === words(media.title))
    return true;
  if (!candidate.localTitle) return false;
  const name = stem
    .toLowerCase()
    .replace(/[\s.,:!?'\[\]()_-]+/g, ' ')
    .trim();
  if (!name.startsWith(candidate.localTitle + ' ')) return false;
  const suffix = name.slice(candidate.localTitle.length + 1);
  if (media.type === 'movie') return validYear(media, Number(suffix.split(' ')[0]));
  return episodeTags(file).length === 1 && titleMatch(media, media.title + ' ' + suffix);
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
      (!matches(media, path) && !pairedFile(media, candidate, path))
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
  if (/\b720p?\b/.test(tags)) return '720p';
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
    if (addon?.torrentsOnly || stream.infoHash != null || stream.fileIdx != null) return;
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
  if (addon && item.infoHash) {
    item.localTitle = localTitle(media, text);
    const file = stream.behaviorHints?.filename;
    if (
      media.type === 'movie' &&
      file &&
      !/[\\/]/.test(file) &&
      words(file.replace(/\.[^.]+$/, '')) === words(media.title) &&
      [stream.title, stream.description].some((v) =>
        v?.split(/[\n/]/).some((line) => titleMatch(media, line.trim())),
      )
    )
      item.yearless = file;
  }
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
  if (addon && !quality && /\b(?:360|480|576)p\b/.test(tags)) return;
  const disc = /\b(?:remux|blu ?ray|bdremux)\b/.test(tags);
  const english = /\b(?:eng|english|ruseng|engrus)\b/.test(tags) || /🇬🇧|🇺🇸|английск/iu.test(text);
  const russian = /\b(?:rus|russian|ruseng|engrus)\b/.test(tags) || /🇷🇺|русск/iu.test(text);
  const multi = /\b(?:multi|dual audio)\b/.test(tags);
  const indexer = /\brutracker\b/i.test(text) ? 'RuTracker' : /\brutor\b/i.test(text) ? 'RuTor' : null;
  const cut = !addon && typeof stream.cut === 'string' ? words(stream.cut).slice(0, 60) : edition(text);
  const manual =
    Boolean((addon || !stream.cut) && cut && cut !== 'theatrical') ||
    Boolean(addon && /\b(?:upscaled?|upscaling)\b/.test(tags));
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
  const hintCount = /(?:👤|👥|seeders?:?)\s*(\d{1,8})/i.exec(text);
  const seedHint = hintCount ? Number(hintCount[1]) : null;
  const sized = /(?:💾|size:?)\s*(\d{1,4}(?:[.,]\d{1,3})?)\s*(GB|MB|GiB|MiB)/i.exec(text);
  const sizeHint = sized ? Number(sized[1].replace(',', '.')) * (/^g/i.test(sized[2]) ? 1024 ** 3 : 1024 ** 2) : null;
  const codecHint = /\b(hevc|h ?265|x265)\b/.test(tags) ? 'hevc' : /\bav1\b/.test(tags) ? 'av1' : null;
  const dvHint = /\b(dolby vision|dovi|dv)\b/.test(tags);
  const hdrHint = dvHint || /\b(hdr|hdr10|hlg)\b/.test(tags);
  const audioHints = [];
  if (/\b(?:ac ?3|dd|dolby digital)\b/.test(tags)) audioHints.push('ac3');
  if (/\b(?:e ?ac ?3|ddp|dolby digital plus)\b/.test(tags) || /dd\+/i.test(text)) audioHints.push('eac3');
  if (/\btrue ?hd\b/.test(tags)) audioHints.push('truehd');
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
    indexer,
    english,
    russian,
    multi,
    disc,
    seedHint,
    sizeHint,
    codecHint,
    hdrHint,
    dvHint,
    audioHints,
    transferKey,
    label: label.slice(0, 100),
    key,
    quality,
    cut,
    manual,
    score,
  };
}

async function streams(media, addon, signal, report, timeoutMs = 6500) {
  const url = webURL(addon?.baseUrl);
  if (!publicHTTPS(url) || url.search || (addon.name && typeof addon.name !== 'string')) return [];
  const video =
    media.type === 'movie' || media.season == null
      ? media.imdb
      : [media.imdb, media.season, media.episode].join(':');
  url.pathname =
    url.pathname.replace(/(?:\/manifest\.json)?\/?$/, '') + '/stream/' + media.type + '/' + video + '.json';
  const timeout = AbortSignal.timeout(timeoutMs);
  const response = await fetch(url, {
    ...(addon === trackerFeed && { credentials: 'omit' }),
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
  // Some compact lists exceed 500 records within the existing 512 KiB cap.
  return list.slice(0, 1000);
}

function providerFailure(error, signal) {
  if (signal?.aborted) return 'CANCEL';
  if (error.name === 'TimeoutError') return 'TIMEOUT';
  return error.name === 'SyntaxError' ? 'SCHEMA' : 'NETWORK';
}

// Only supplement the stock anonymous source. Never derive an endpoint from
// an account URL, copy a token, or undo a user's custom provider selection.
const trackerFeed = {
  name: 'Torrentio',
  baseUrl: 'https://torrentio.strem.fun/providers=rutracker/manifest.json',
};
const publicTorrentio = new Set([
  'https://torrentio.strem.fun',
  'https://torrentio.strem.fun/',
  'https://torrentio.strem.fun/manifest.json',
  trackerFeed.baseUrl,
]);
export async function trackerOptions(media, config = {}, signal, trace = () => {}) {
  signal?.throwIfAborted();
  if (
    config.rutracker === false ||
    !Array.isArray(config.addons) ||
    !config.addons.slice(0, FEEDS).some((addon) => publicTorrentio.has(addon?.baseUrl)) ||
    !/^tt\d{7,10}$/.test(media?.imdb) ||
    typeof media.title !== 'string' ||
    !Number.isInteger(media.year)
  )
    return [];
  const { type, season, episode } = media;
  if (type === 'movie') {
    if (season != null || episode != null) return [];
  } else if (type !== 'series' || !validEpisode(season, episode)) return [];

  const start = Date.now();
  const report = { provider: trackerFeed.name, indexer: 'RuTracker' };
  const rows = await streams(media, trackerFeed, signal, report, 4000).catch((error) => {
    report.failure = providerFailure(error, signal);
    return [];
  });
  signal?.throwIfAborted();
  const accepted = [];
  for (const [i, row] of rows.entries()) {
    // A release name can mention another site. Require Torrentio's actual
    // indexer field too, in case a feed ignores the providers filter.
    if (typeof row?.title !== 'string' || row.title.length > 2048) continue;
    const labels = row.title.split(/\r?\n/).filter((line) => line.includes('⚙'));
    if (labels.length !== 1 || !/^👤\s*\d{1,8}[^⚙]*⚙️?\s*RuTracker\s*$/iu.test(labels[0])) continue;
    const item = candidate(media, row, {}, trackerFeed, i);
    if (item?.infoHash && item.indexer === 'RuTracker') accepted.push(item);
  }
  const options = merge([], [accepted]);
  trace({
    ...report,
    ms: Date.now() - start,
    accepted: options.length,
    rejected: rows.length - accepted.length,
    duplicates: accepted.length - options.length,
  });
  return options;
}

// WatchHub offers are external. Never send these through FFmpeg, follow
// redirects on the PC host, or copy a provider's app intents or subscription links.
const freeSites = new Map([
  ['tubitv.com', 'Tubi'],
  ['www.tubitv.com', 'Tubi'],
  ['watch.plex.tv', 'Plex'],
  ['www.cineverse.com', 'Cineverse'],
  ['streaming.cineverse.com', 'Cineverse'],
  ['pluto.tv', 'Pluto TV'],
  ['www.crunchyroll.com', 'Crunchyroll'],
  ['www.ctv.ca', 'CTV'],
  ['gem.cbc.ca', 'CBC Gem'],
  ['www.nfb.ca', 'NFB'],
  ['www.kanopy.com', 'Kanopy'],
  ['www.hoopladigital.com', 'Hoopla'],
  ['www.youtube.com', 'YouTube'],
  ['www.filmzie.com', 'Filmzie'],
  ['filmzie.com', 'Filmzie'],
  ['www.justwatch.com', 'JustWatch TV'],
  ['therokuchannel.roku.com', 'The Roku Channel'],
]);
export async function freeOptions(media, signal) {
  const report = {};
  const offers = await streams(media, { baseUrl: 'https://watchhub.strem.io/manifest.json' }, signal, report);
  if (report.failure) throw Error('Provider unavailable');
  const accepted = new Map();
  for (const offer of offers) {
    if (typeof offer?.title !== 'string' || !/^(?:ADS|FREE)$/i.test(offer.title)) continue;
    const url = webURL(offer.externalUrl);
    if (!publicHTTPS(url) || url.port || !freeSites.has(url.hostname)) continue;
    const name = freeSites.get(url.hostname);
    if (
      name === 'YouTube' &&
      (url.pathname !== '/watch' || !/^[\w-]{11}$/.test(url.searchParams.get('v') || ''))
    )
      continue;
    if (name === 'JustWatch TV' && !/^\/[a-z]{2}\/(?:movie|tv-show)\//.test(url.pathname)) continue;
    if (!accepted.has(name))
      accepted.set(name, { name, url: url.href, ads: offer.title.toUpperCase() === 'ADS' });
  }
  return { options: [...accepted.values()] };
}

// Hand-verified public-domain and freely licensed films with seekable 1080p
// renditions. These exact mappings do not permit arbitrary remote file URLs.
const commons = {
  tt0063350: ['Night of the Living Dead', 1968, '2/24/Night_of_the_Living_Dead_%281968%29.webm'],
  tt0058700: ['The Last Man on Earth', 1964, '9/9d/The_Last_Man_on_Earth_%281964%29_by_Ubaldo_Ragona_and_Sidney_Salkow.webm'],
  tt0055830: ['Carnival of Souls', 1962, '6/69/Carnival_of_Souls_%281962%29_by_Herk_Harvey.webm'],
  tt0056923: ['Charade', 1963, 'e/ef/Charade_%28Stanley_Donen%2C_1963%29.webm'],
  tt0047878: ['The Big Combo', 1955, 'e/e0/The_Big_Combo_1955.webm'],
  tt0054033: ['The Little Shop of Horrors', 1960, '9/95/The_Little_Shop_of_Horrors_%281960%29_%28Blu-Ray_Edition%29.webm'],
  tt0013442: ['Nosferatu', 1922, '7/78/Nosferatu_%281922%29.webm'],
  tt0010323: ['The Cabinet of Dr. Caligari', 1920, 'b/ba/Das_Cabinet_des_Dr._Caligari.webm'],
  tt0019421: ['Steamboat Bill, Jr.', 1928, '9/92/Steamboat_Bill_Jr._%281928%29_by_Charles_Riesner.webm'],
  tt0052077: ['Plan 9 from Outer Space', 1959, 'e/e8/Plan_9_from_Outer_Space_%281959_film%29.webm'],
  tt0020629: ['All Quiet on the Western Front', 1930, '5/55/All_Quiet_on_the_Western_Front_%281930%2C_sound_version%29.webm'],
  tt0029606: ['A Star Is Born', 1937, 'b/be/A_Star_Is_Born_%281937%29.webm'],
  tt0016039: ['The Lost World', 1925, '2/2e/The_Lost_World_%281925%29.webm'],
  tt0038991: ['The Stranger', 1946, 'b/bd/The_Stranger_%28Orson_Welles%2C_1946%29.webm'],
  tt0045877: ['The Hitch-Hiker', 1953, 'f/fa/The_Hitch-Hiker.webm'],
  tt0031397: ['Gulliver’s Travels', 1939, 'b/bb/Gulliver%27s_Travels_%281939%29.webm'],
  tt0011439: ['The Mark of Zorro', 1920, '7/78/The_Mark_of_Zorro_1920.webm'],
  tt0015324: ['Sherlock Jr.', 1924, '9/95/Sherlock_Jr._%281924%29.webm'],
  tt0015648: ['Battleship Potemkin', 1925, '7/74/Battleship_Potemkin_%281925%29_by_Sergei_Eisenstein.webm'],
  tt0043526: ['Father’s Little Dividend', 1951, '3/34/Father%27s_Little_Dividend_%281951%29_by_Vincente_Minnelli.webm'],
  tt0011541: ['One Week', 1920, 'f/ff/One_Week_%281920%29_by_Eddie_Cline_and_Buster_Keaton.webm'],
  tt0013427: ['Nanook of the North', 1922, '8/8a/Nanook_of_the_North_%281922%29_by_Robert_J._Flaherty_4K.webm'],
  tt1727587: ['Sintel', 2010, 'f/f1/Sintel_movie_4K.webm'],
  tt0057569: ['The Terror', 1963, 'e/e7/The_Terror_%281963%29.webm'],
  tt0037638: ['Detour', 1945, 'b/b7/Detour_%281945%29_by_Edgar_G._Ulmer.webm'],
  tt0807840: ['Elephants Dream', 2006, 'a/a2/Elephants_Dream_%282006%29.webm'],
  tt1254207: ['Big Buck Bunny', 2008, 'c/c0/Big_Buck_Bunny_4K.webm'],
};
function commonsSource(media) {
  const film = commons[media.imdb];
  if (!film || media.type !== 'movie' || media.year !== film[1] || words(media.title) !== words(film[0]))
    return;
  const url =
    'https://upload.wikimedia.org/wikipedia/commons/transcoded/' +
    film[2] +
    '/' +
    film[2].split('/').pop() +
    '.1080p.vp9.webm';
  const row = candidate(media, { id: media.id, url, label: 'Wikimedia Commons · 1080p' }, {}, null, 0);
  return { ...row, provider: 'Commons', providers: ['Commons'], score: 65, codecHint: 'vp9' };
}

export async function discover(media, config = {}, signal, trace = () => {}, onBatch) {
  signal?.throwIfAborted();
  const addons = Array.isArray(config.addons) ? config.addons.slice(0, FEEDS) : [];
  const local = Array.isArray(config.sources) ? config.sources : [];
  const groups = [];
  const host = local.map((s, i) => candidate(media, s, config, null, i)).filter(Boolean);
  if (config.commons === true) {
    const film = commonsSource(media);
    if (film) host.push(film);
  }
  if (onBatch && host.length) onBatch(() => merge(host, groups));
  await Promise.all(
    addons.map(async (addon, group) => {
      const start = Date.now();
      const report = { provider: String(addon?.name || 'Provider').slice(0, 35) };
      const rows = await streams(media, addon, signal, report).catch((error) => {
        report.failure = providerFailure(error, signal);
        return [];
      });
      const normalized = rows.map((row, i) => candidate(media, row, config, addon, i)).filter(Boolean);
      trace({
        ...report,
        ms: Date.now() - start,
        accepted: normalized.length,
        rejected: rows.length - normalized.length,
      });
      groups[group] = normalized;
      if (normalized.length && onBatch && !signal?.aborted) onBatch(() => merge(host, groups));
    }),
  );
  signal?.throwIfAborted();
  return merge(host, groups);
}

// This opt-in movie search is requested once, only when Auto has run out
// of choices or multiple candidates have failed. Reuse the normal checks.
export async function fallbackMovies(media, signal, trace) {
  const started = Date.now();
  const addon = { name: 'RuTor' };
  const report = { provider: addon.name };
  const found = await rutorStreams(media, signal, report);
  const rows = found.map((item, i) => candidate(media, item, {}, addon, i)).filter(Boolean);
  trace({ ...report, ms: Date.now() - started, accepted: rows.length, rejected: found.length - rows.length });
  return rows;
}
export function combineMovies(rows, extra) {
  return merge(rows, [extra]);
}
function merge(host, groups) {
  const found = new Map();
  for (const row of [...host, ...groups.flat()]) {
    if (!row) continue;
    const existing = found.get(row.transferKey);
    if (!existing) {
      found.set(row.transferKey, { ...row, providers: [...row.providers] });
      continue;
    }
    if (!existing.providers.includes(row.provider)) existing.providers.push(row.provider);
    existing.indexer ||= row.indexer;
    existing.localTitle ||= row.localTitle;
    existing.yearless ||= row.yearless;
    existing.english ||= row.english;
    existing.russian ||= row.russian;
    existing.multi ||= row.multi;
    existing.disc ||= row.disc;
    existing.quality ||= row.quality;
    existing.codecHint ||= row.codecHint;
    existing.sizeHint ||= row.sizeHint;
    existing.hdrHint ||= row.hdrHint;
    existing.dvHint ||= row.dvHint;
    existing.audioHints = [...new Set([...existing.audioHints, ...row.audioHints])];
    existing.manual ||= row.manual;
    if (existing.cut !== row.cut && row.cut) existing.manual = true;
    existing.score = Math.max(existing.score, row.score);
    if (row.seedHint != null) existing.seedHint = Math.max(existing.seedHint || 0, row.seedHint);
  }
  const rows = [...found.values()];
  for (const row of rows)
    if (row.indexer && !row.label.includes(row.indexer)) row.label += ' · ' + row.indexer;
  return rows.sort((a, b) => Number(a.manual) - Number(b.manual) || b.score - a.score);
}
