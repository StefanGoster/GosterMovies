// Only public metadata crosses this boundary. Search never opens a playback session.
// https://v3-cinemeta.strem.io/manifest.json lists top/search for movies and series.
// Its live search returns a bounded list per type and no second page via skip.
// Page the merged snapshot locally to avoid repeating or losing results on retries.
import ids from './ids.json' with { type: 'json' };
import { movies } from './library.mjs';

const provider = 'https://v3-cinemeta.strem.io';
const kinds = ['movie', 'series'];
const imdb = /^tt\d{7,10}$/;
const curated = new Map(movies.map((m) => [ids[m.id], m]));
const pageSize = 10;
const fail = (message) => Object.assign(new Error(message), { status: 422 });
const clean = (v, n) =>
  typeof v === 'string'
    ? v
        .replace(/<[^>]*>|[\u0000-\u001f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, n)
    : '';
const list = (v, n, length) =>
  Array.isArray(v) ? [...new Set(v.map((x) => clean(x, length)).filter(Boolean))].slice(0, n) : [];
const titleKey = (t) =>
  t
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const titleIdentity = (t) => [titleKey(t.title), t.year, t.type || 'movie'].join('|');
const byTitle = new Map(movies.map((m) => [titleIdentity(m), m]));

function trailerIds(raw) {
  if (!Array.isArray(raw.trailers)) return [];
  return [
    ...new Set(
      raw.trailers
        .slice(0, 12)
        .filter((t) => t?.type === 'Trailer' && typeof t.source === 'string' && /^[\w-]{11}$/.test(t.source))
        .map((t) => t.source),
    ),
  ].slice(0, 2);
}

function artwork(url, id, type) {
  if (typeof url !== 'string' || url.length > 256) return '';
  const parsed = URL.parse(url);
  if (
    !['https://images.metahub.space', 'https://live.metahub.space'].includes(parsed?.origin) ||
    parsed.username ||
    parsed.password ||
    parsed.hash ||
    parsed.search
  )
    return '';
  const parts = parsed.pathname.split('/');
  return parts.length === 5 &&
    parts[1] === type &&
    ['small', 'medium', 'large'].includes(parts[2]) &&
    parts[3] === id &&
    parts[4] === 'img'
    ? 'https://images.metahub.space' + parsed.pathname
    : '';
}

function normalize(raw, type, expectedId) {
  const id = raw?.id;
  if (
    typeof id !== 'string' ||
    !imdb.test(id) ||
    raw.type !== type ||
    (expectedId && id !== expectedId) ||
    (raw.imdb_id != null && raw.imdb_id !== id)
  )
    return null;
  const title = clean(raw.name, 220);
  const year = Number(/^(\d{4})(?:\D|$)/.exec(String(raw.year ?? raw.releaseInfo ?? raw.released))?.[1]);
  const poster = artwork(raw.poster, id, 'poster');
  if (!title || !poster || !Number.isInteger(year) || year < 1870 || year > 2100) return null;
  const result = {
    id: 'imdb-' + id,
    imdbId: id,
    title,
    year,
    type,
    poster,
    source: provider + '/meta/' + type + '/' + id + '.json',
  };
  const existing = curated.get(id) || byTitle.get(titleIdentity(result));
  if (existing) {
    if ((existing.type || 'movie') !== type) return null;
    if (!expectedId) return { ...result, ...existing, type, imdbId: ids[existing.id] };
    if (id !== ids[existing.id]) return null;
  }
  if (expectedId) {
    result.description = clean(raw.description, 2500);
    result.genres = list(raw.genres, 8, 40);
    result.cast = list(raw.cast, 10, 100);
    result.trailers = trailerIds(raw);
    result.backdrop = artwork(raw.background, id, 'background');
    const minutes = Number(/^(\d{1,3})\s*min$/i.exec(raw.runtime)?.[1]);
    if (type === 'movie' && minutes > 0 && minutes < 600) result.runtimeMinutes = minutes;
  }
  return existing
    ? {
        ...result,
        ...existing,
        type,
        imdbId: id,
        cast: [...new Set([...(existing.cast || []), ...result.cast])].slice(0, 12),
      }
    : result;
}

export function createSearch({ fetchImpl = fetch, now = Date.now } = {}) {
  const cache = new Map();
  let inFlight = 0;
  async function read(path, signal, parse, detail = false) {
    signal?.throwIfAborted();
    const prior = cache.get(path);
    if (prior?.until > now()) return prior.value;
    if (inFlight >= 6) throw fail('Catalog search is busy. Try again shortly.');
    inFlight++;
    let response;
    try {
      const oembed = path.startsWith('/oembed?');
      const timeout = AbortSignal.timeout(oembed ? 2400 : 6500);
      const guard = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const url = (oembed ? 'https://www.youtube.com' : provider) + path;
      response = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        credentials: 'omit',
        redirect: 'error',
        signal: guard,
      });
      const max = oembed ? 32 * 1024 : detail ? 4 * 1024 * 1024 : 512 * 1024;
      if (
        !response.ok ||
        response.redirected ||
        (response.url && response.url !== url) ||
        !/^application\/json\b/i.test(response.headers.get('content-type') || '') ||
        Number(response.headers.get('content-length')) > max
      )
        throw Error('Invalid catalog response.');
      let size = 0;
      const chunks = [];
      for await (const chunk of response.body) {
        guard.throwIfAborted();
        if ((size += chunk.length) > max) throw Error('Catalog response too large.');
        chunks.push(chunk);
      }
      guard.throwIfAborted();
      const value = parse(JSON.parse(Buffer.concat(chunks).toString()));
      cache.delete(path);
      cache.set(path, { value, until: now() + (detail ? 3600000 : 600000) });
      if (cache.size > 96) cache.delete(cache.keys().next().value);
      return value;
    } finally {
      inFlight--;
      if (response && !response.bodyUsed) response.body?.cancel().catch(() => {});
    }
  }
  async function trailer(item, signal) {
    for (const id of item.trailers) {
      // A trailer listed by Cinemeta may have been removed. Check the public
      // oEmbed endpoint without loading the video or accepting embed HTML.
      try {
        const path =
          '/oembed?url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id) + '&format=json';
        const available = await read(
          path,
          signal,
          (info) => info?.type === 'video' && info.provider_name === 'YouTube',
        );
        if (available) return id;
      } catch {
        signal?.throwIfAborted();
      }
    }
    return null;
  }
  return async function searchCatalog(body = {}, signal) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Invalid catalog request.');
    const { type = 'all', query, page = 0, imdbId } = body;
    signal?.throwIfAborted();
    if (body.actor != null) {
      if (typeof body.actor !== 'string' || !titleKey(body.actor) || body.actor.length > 100)
        throw fail('Invalid cast name.');
      // Search also finds similarly named titles. Show only exact cast credits.
      const results = await searchCatalog({ query: body.actor, page, type }, signal);
      const timeout = AbortSignal.timeout(10500);
      const guard = signal ? AbortSignal.any([signal, timeout]) : timeout;
      const items = [];
      const actor = titleKey(body.actor);
      for (let i = 0; i < results.items.length; i += 3) {
        const batch = await Promise.allSettled(
          results.items.slice(i, i + 3).map(({ type, imdbId }) => searchCatalog({ type, imdbId }, guard)),
        );
        signal?.throwIfAborted();
        for (const match of batch) {
          if (match.status === 'rejected') {
            results.partial = true;
            continue;
          }
          const { item } = match.value;
          if (item.cast.some((name) => titleKey(name) === actor)) items.push(item);
        }
        if (guard.aborted) break;
      }
      return { ...results, items };
    }
    if (imdbId != null) {
      if (!kinds.includes(type) || typeof imdbId !== 'string' || !imdb.test(imdbId))
        throw fail('Unknown catalog identity.');
      try {
        const { item, episodes, upcoming } = await read(
          '/meta/' + type + '/' + imdbId + '.json',
          signal,
          (data) => {
            const full = normalize(data?.meta, type, imdbId);
            if (!full) throw Error('Catalog identity mismatch.');
            const episodes = [], upcoming = [];
            if (type === 'series' && Array.isArray(data.meta.videos)) {
              for (const video of data.meta.videos.slice(0, 10000)) {
                const { season, episode, released } = video ?? {};
                if (
                  Number.isInteger(season) &&
                  season > 0 &&
                  season <= 999 &&
                  Number.isInteger(episode) &&
                  episode > 0 &&
                  episode <= 9999
                ) {
                  // Preserve the position of future entries so a temporarily
                  // missing episode cannot be mistaken for a season finale.
                  if (!released || Date.parse(released) <= now()) episodes.push({ season, episode });
                  else upcoming.push({ season, episode });
                }
              }
              episodes.sort((a, b) => a.season - b.season || a.episode - b.episode);
            }
            return { item: full, episodes, upcoming };
          },
          true,
        );
        if (body.guide === true) return { episodes, upcoming };
        if (body.trailer === true) return { item, trailer: await trailer(item, signal) };
        return { item };
      } catch {
        signal?.throwIfAborted();
        throw fail('Title information could not be verified. Please retry.');
      }
    }
    if (
      typeof query !== 'string' ||
      query.trim().length < 2 ||
      query.length > 120 ||
      /[\u0000-\u001f]/.test(query) ||
      !['all', ...kinds].includes(type) ||
      !Number.isInteger(page) ||
      page < 0 ||
      page >= 12
    )
      throw fail('Search by a movie or series title, using 2 to 120 characters.');
    const cleanQuery = query.trim().replace(/\s+/g, ' ');
    const types = type === 'all' ? kinds : [type];
    const results = await Promise.allSettled(
      types.map((kind) =>
        read(
          '/catalog/' + kind + '/top/search=' + encodeURIComponent(cleanQuery) + '.json',
          signal,
          (data) => {
            if (!Array.isArray(data?.metas)) throw Error('Invalid result list.');
            return data.metas
              .slice(0, 60)
              .map((m) => normalize(m, kind))
              .filter(Boolean);
          },
        ),
      ),
    );
    signal?.throwIfAborted();
    const groups = results.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    if (!groups.length) throw fail('Online search is unavailable. Your library is still searchable.');
    const seen = new Set(),
      titles = new Set(),
      merged = [];
    for (let i = 0; i < Math.max(...groups.map((g) => g.length)); i++) {
      for (const group of groups) {
        const candidate = group[i];
        if (!candidate || seen.has(candidate.imdbId) || titles.has(titleIdentity(candidate))) continue;
        seen.add(candidate.imdbId);
        titles.add(titleIdentity(candidate));
        merged.push(candidate);
      }
    }
    const key = titleKey(cleanQuery);
    merged.sort((a, b) => Number(titleKey(b.title) === key) - Number(titleKey(a.title) === key));
    const start = page * pageSize;
    return {
      items: merged.slice(start, start + pageSize),
      nextPage: start + pageSize < merged.length ? page + 1 : null,
      partial: groups.length !== types.length,
    };
  };
}
export const searchCatalog = createSearch();
