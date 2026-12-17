import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createRequire } from 'node:module';
import { createSearch } from '../server/discovery.mjs';
import { movies } from '../server/library.mjs';
import ids from '../server/ids.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const Discovery = require('../dist/discovery.js');
const title = (id, type = 'movie', extra = {}) => ({
  id,
  type,
  name: 'Synthetic ' + id,
  year: type === 'series' ? '2024–2025' : 1970,
  poster: 'https://images.metahub.space/poster/small/' + id + '/img',
  ...extra,
});

test('A verified title and its ordered episode guide share one metadata request', async () => {
  let calls = 0;
  const imdbId = 'tt9998881',
    type = 'series';
  const search = createSearch({
    now: () => Date.parse('2026-01-01'),
    fetchImpl: async () => {
      calls++;
      return Response.json({
        meta: title(imdbId, type, {
          videos: [
            { season: 1, episode: 2 },
            { season: 1, episode: 1, released: '2025-01-01' },
            { season: 1, episode: 3, released: '2027-01-01' },
            { season: 0, episode: 1 },
            null,
          ],
        }),
      });
    },
  });
  assert.equal((await search({ imdbId, type })).item.imdbId, imdbId);
  assert.deepEqual((await search({ imdbId, type, guide: true })).episodes, [
    { season: 1, episode: 1 },
    { season: 1, episode: 2 },
  ]);
  assert.equal(calls, 1);
});

test('normal search merges movies and shows, pages an expiring snapshot and sends only a query to Cinemeta', async () => {
  let now = 0;
  const calls = [];
  const search = createSearch({
    now: () => now,
    fetchImpl: async (url, options) => {
      calls.push(url);
      assert.match(
        url,
        /^https:\/\/v3-cinemeta\.strem\.io\/catalog\/(movie|series)\/top\/search=Sky%20%26%20sea\.json$/,
      );
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      const type = url.includes('/movie/') ? 'movie' : 'series';
      const metas = Array.from({ length: 8 }, (_, i) =>
        title('tt9990' + (type === 'series' ? 100 + i : 200 + i), type, { name: 'Synthetic ' + i }),
      );
      return Response.json({ metas: [metas[0], ...metas] });
    },
  });
  const query = 'Sky & sea';
  const first = await search({ query, notes: 'Do not send', watched: ['private'] });
  assert.equal(first.items.length, 10);
  assert.equal(first.nextPage, 1);
  assert.deepEqual(
    first.items.slice(0, 2).map((m) => [m.type, m.year]),
    [
      ['movie', 1970],
      ['series', 2024],
    ],
  );
  assert.equal(first.items[0].sources, undefined);
  const second = await search({ query, page: first.nextPage });
  assert.equal(second.nextPage, null);
  assert.equal(new Set([...first.items, ...second.items].map((m) => m.imdbId)).size, 16);
  assert.equal(calls.length, 2);
  now += 601_000;
  await search({ query, type: 'movie' });
  assert.equal(calls.length, 3);
});

test('the curated identity, description and year win on a matching IMDb id despite a shifted date or localized name', async () => {
  const known = movies.find((m) => m.id === 'insomnia-2002');
  const match = title('tt0278504', 'movie', { name: 'Localized title', year: 2003, description: 'Changed' });
  const search = createSearch({
    fetchImpl: async () => Response.json({ metas: [match, { ...match, year: 2002 }] }),
  });
  const { items } = await search({ query: 'Insomnia', type: 'movie' });
  assert.equal(items.length, 1);
  assert.equal(items[0].id, known.id);
  assert.equal(items[0].year, known.year);
  assert.equal(items[0].description, known.description);

  const window = { FILM_CATALOG: { movies: structuredClone(movies) }, localStorage: { getItem: () => null } };
  runInNewContext(readFileSync(new URL('../dist/catalog.js', import.meta.url), 'utf8'), { window, URL });
  window.GosterCatalog.setIdentities(ids);
  assert.equal(window.GosterCatalog.match({ imdbId: match.id, title: match.name, year: 2003 }).id, known.id);
  assert.equal(window.GosterCatalog.match({ title: 'Insomnia', year: 1997 }).id, 'insomnia-1997');
  assert.equal(window.GosterCatalog.match({ title: 'Insomnia', year: 1997, type: 'series' }), null);
});

test('unverified results, cross-format injection, invalid artwork, mismatched details and invalid requests fail safely', async () => {
  const entry = title('tt9990555');
  let hits = 0;
  const search = createSearch({
    fetchImpl: async (url) => {
      hits++;
      if (url.includes('/series/')) throw Error('provider failed');
      if (url.includes('/meta/')) return Response.json({ meta: entry });
      return Response.json({
        metas: [
          { ...entry, type: 'series' },
          { ...entry, imdb_id: 'tt9990556' },
          { ...entry, year: 'unverified' },
          { ...entry, poster: 'https://images.metahub.space@invalid.test/poster/small/tt9990555/img' },
          title('tt9990556', 'movie', { poster: entry.poster }),
          { ...entry, poster: 'http://127.0.0.1/cover' },
          entry,
        ],
      });
    },
  });
  for (const body of [
    { query: 'x' },
    { query: 'ok', page: 12 },
    { query: 'ok', type: 'other' },
    { type: 'movie', imdbId: '../meta' },
  ])
    await assert.rejects(search(body), { status: 422 });
  assert.equal(hits, 0);
  const { items, partial } = await search({ query: 'Synthetic' });
  assert.equal(partial, true);
  assert.deepEqual(
    items.map((i) => i.imdbId),
    [entry.id],
  );
  await assert.rejects(search({ type: 'movie', imdbId: 'tt9990556' }), { status: 422 });
  const oversized = createSearch({
    fetchImpl: async () => Response.json({ metas: [entry], ignored: 'x'.repeat(524288) }),
  });
  await assert.rejects(oversized({ query: 'Synthetic', type: 'movie' }), { status: 422 });
});

test('detail verification caches bounded, normalized metadata for a specific identity, never a playback link', async () => {
  const meta = title('tt9990700', 'movie', {
    description: '<b>A story</b>',
    cast: ['Actor', 'Actor'],
    genres: ['Drama'],
    runtime: '98 min',
    background: 'https://images.metahub.space/background/medium/tt9990700/img',
    magnet: 'ignore',
    sources: ['ignore'],
  });
  let requests = 0;
  const search = createSearch({
    fetchImpl: async (url) => {
      requests++;
      assert.equal(url, 'https://v3-cinemeta.strem.io/meta/movie/tt9990700.json');
      return Response.json({ meta });
    },
  });
  const body = { imdbId: meta.id, type: 'movie' };
  const { item } = await search(body);
  assert.equal(item.id, 'imdb-' + meta.id);
  assert.equal(item.description, 'A story');
  assert.equal(item.runtimeMinutes, 98);
  assert.deepEqual(item.cast, ['Actor']);
  assert.equal(item.backdrop, meta.background);
  assert.ok(!('magnet' in item || 'sources' in item));
  await search(body);
  assert.equal(requests, 1);
});

test('aborting a search cancels both requests and does not populate the cache', async () => {
  const controller = new AbortController();
  let requests = 0,
    aborted = 0;
  const search = createSearch({
    fetchImpl: async (_, { signal }) => {
      requests++;
      if (requests > 2) return Response.json({ metas: [] });
      return new Promise((resolve, reject) =>
        signal.addEventListener('abort', () => {
          aborted++;
          reject(signal.reason);
        }),
      );
    },
  });
  const pending = search({ query: 'Synthetic' }, controller.signal);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(aborted, 2);
  await search({ query: 'Synthetic' });
  assert.equal(requests, 4);
});

test('recommendations use liked themes and casts while excluding watched, possible and disliked entries from discovery', () => {
  const titles = [
    { id: 'good', category: 'detectives', cast: ['Actor A'] },
    { id: 'bad', category: 'twists' },
    { id: 'maybe', category: 'character' },
    { id: 'new', category: 'detectives', cast: ['Actor A'] },
    { id: 'newer', category: 'detectives' },
    { id: 'another', category: 'twists' },
  ];
  const state = {
    good: { status: 'watched', rating: 'liked' },
    bad: { status: 'watched', rating: 'disliked' },
    maybe: { status: 'possible' },
  };
  const preference = Discovery.preferences(titles, state);
  assert.ok(preference(titles[3]) > preference(titles[4]));
  assert.ok(preference(titles[4]) > preference(titles[5]));
  const scoreMap = new Map(titles.map((t) => [t.id, preference(t)]));
  const result = Discovery.choose({ movies: titles, state, scoreMap });
  assert.equal(result.choices[0].id, 'new');
  assert.deepEqual(new Set(result.choices.map((c) => c.id)), new Set(['new', 'newer', 'another']));
});

test('only typed, validated Cinemeta trailers that still resolve on YouTube are offered directly', async () => {
  const meta = title('tt9990991', 'movie', {
    trailers: [
      { type: 'Clip', source: 'IgnoredID01' },
      { type: 'Trailer', source: 'https://invalid.test/' },
      { type: 'Trailer', source: 'ExpiredID01' },
      { type: 'Trailer', source: 'WorkingID01' },
    ],
  });
  const calls = [];
  const search = createSearch({
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.includes('/meta/')) return Response.json({ meta });
      const target = new URL(url);
      assert.equal(target.origin, 'https://www.youtube.com');
      assert.equal(target.pathname, '/oembed');
      assert.match(
        target.searchParams.get('url'),
        /^https:\/\/www.youtube.com\/watch\?v=(Working|Expired)ID01$/,
      );
      if (url.includes('Expired')) return new Response('Gone', { status: 404 });
      return Response.json({ provider_name: 'YouTube', type: 'video', html: 'never send embed HTML' });
    },
  });
  const body = { imdbId: meta.id, type: 'movie' };
  await search(body);
  assert.equal(calls.length, 1, 'metadata alone never contacts YouTube');
  const result = await search({ ...body, trailer: true });
  assert.equal(calls.length, 3);
  assert.equal(result.trailer, 'WorkingID01');
  assert.equal(JSON.stringify(result).includes('embed HTML'), false);
});

test('cast results require a credit and omit similarly named titles even when search returned them', async () => {
  const good = title('tt9990910', 'movie', { cast: ['Éva Example'] });
  const bad = title('tt9990911', 'movie', { name: 'Eva Example', cast: ['Other Person'] });
  const search = createSearch({
    fetchImpl: async (url) =>
      Response.json(
        url.includes('/catalog/') ? { metas: [good, bad] } : { meta: url.includes(good.id) ? good : bad },
      ),
  });
  const response = await search({ actor: 'Eva Example', type: 'movie' });
  assert.deepEqual(
    response.items.map((m) => m.imdbId),
    [good.id],
  );
});

test('similar titles share a theme and skip the current title and watched entries', () => {
  const anchor = { id: 'a', category: 'detectives', year: 2000, cast: ['Test Actor'] };
  const titles = [
    anchor,
    { ...anchor, id: 'b' },
    { ...anchor, id: 'c' },
    { id: 'd', category: 'character', year: 2000 },
  ];
  const result = Discovery.related(anchor, titles, { c: { status: 'watched' } }, {});
  assert.deepEqual(
    result.map((m) => m.id),
    ['b'],
  );
});

test('controller vertical steps keep the same case column and horizontal steps never jump to the next row', () => {
  const { caseDestination } = require('../dist/tv.js');
  assert.equal(caseDestination(3, 24, 4, 'right'), 3);
  assert.equal(caseDestination(4, 24, 4, 'left'), 4);
  assert.equal(caseDestination(10, 24, 4, 'up'), 6);
  assert.equal(caseDestination(10, 24, 4, 'down'), 14);
  assert.equal(caseDestination(7, 10, 4, 'down'), 9);
  assert.equal(caseDestination(9, 10, 4, 'down'), 10);
  assert.ok(caseDestination(2, 24, 4, 'up') < 0);
});

test('VIBE has six distinct movie pools and keeps horror out of adventure picks', () => {
  const { recommendations } = require('../dist/vibe.js');
  const groups = recommendations(movies, {});
  assert.equal(groups.length, 6);
  const all = groups.flatMap((g) => g.picks.map((p) => p.movie));
  assert.equal(new Set(all.map((m) => m.id)).size, all.length);
  assert.ok(all.every((m) => m.type !== 'series'));
  const adventures = groups[0].picks.map((p) => p.movie.title);
  assert.ok(adventures.includes('National Treasure'));
  assert.ok(!adventures.includes('From Hell'));
  assert.ok(groups.every((g) => g.picks.length > 0));
});

test('VIBE uses local reactions, watchlist and cast without offering repeats or changing state', () => {
  const { recommendations, draw } = require('../dist/vibe.js');
  const film = (id, cast = []) => ({ id, title: id, year: 1998, category: 'detectives', cast });
  const films = [
    film('liked', ['Actor']),
    film('uncertain'),
    film('later'),
    film('shared', ['Actor']),
    film('new'),
  ];
  const state = {
    liked: { status: 'watched', rating: 'liked' },
    uncertain: { status: 'possible' },
    later: { status: 'unwatched', watchlist: true },
  };
  const before = structuredClone(state);
  const picks = recommendations(films, state)[1].picks;
  assert.deepEqual(
    picks.map((p) => p.movie.id),
    ['later', 'shared', 'new'],
  );
  assert.match(picks[1].reason, /cast member/);
  const seen = new Set();
  assert.equal(new Set(picks.map(() => draw(picks, seen, () => 0).movie.id)).size, 3);
  assert.equal(draw([], seen), null);
  assert.deepEqual(state, before);
});
