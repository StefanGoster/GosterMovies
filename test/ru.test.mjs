import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { selectFile, lookup } from '../server/sources.mjs';
import { fetchArtwork } from '../server/artwork.mjs';
import { createSearch } from '../server/discovery.mjs';

const context = { window: {} };
runInNewContext(readFileSync(new URL('../dist/ru-data.js', import.meta.url), 'utf8'), context);
const rows = context.window.GosterRU;
const file = path => ({ id: 1, path, length: 100000 });
const pick = (media, name) => selectFile(media, {}, [file(name + '.1080p.mkv')]);

test('RU shelf has unique, playable catalog identities without seeding private state', () => {
  assert.equal(new Set(rows.map(row => row.imdbId)).size, rows.length);
  for (const section of ['film', 'series', 'doc', 'animation', 'world']) assert.ok(rows.some(row => row.section === section));
  for (const row of rows) {
    assert.ok(row.ru && row.title && row.genres.length);
    const id = 'imdb-' + row.imdbId;
    const request = { id, ...(row.type === 'series' && { season: 1, episode: 1 }) };
    assert.throws(() => lookup(request, []));
    assert.equal(lookup(request, [{ ...row, id }]).imdb, row.imdbId);
  }
});

test('Only exact verified original titles, release years, and individual episodes can be selected', () => {
  const movie = { type: 'movie', title: 'Stalker', year: 1980, imdb: 'tt0079944' };
  assert.ok(pick(movie, 'Сталкер.1979'));
  assert.ok(pick(movie, 'Stalker.1979'));
  assert.ok(pick(movie, 'Сталкер.1980'));
  for (const path of ['Сталкер.1999', 'Сталкер.2.1979', 'Сталкер.1979.трейлер', 'Сталкер.1979.tt9999999'])
    assert.throws(() => pick(movie, path));
  assert.throws(() => pick({ ...movie, imdb: 'tt9999999' }, 'Сталкер.1979'));
  assert.throws(() => pick({ ...movie, year: 2001 }, 'Сталкер.1979'));
  const show = { type: 'series', title: 'The Method', year: 2015, imdb: 'tt5135336', season: 2, episode: 3 };
  assert.ok(pick(show, 'Метод.S02E03'));
  assert.ok(pick(show, 'Метод/S02E03'));
  for (const path of ['Метод.S01E03', 'Метод.S02E04', 'Метод.S02E03E04', 'Метод.2024.S02E03'])
    assert.throws(() => pick(show, path));
});

test('Catalog and artwork accept the exact MetaHub live mirror and reject changed IDs and locations', async () => {
  const id = 'tt9876543';
  const path = '/poster/large/' + id + '/img';
  const publicURL = 'https://images.metahub.space' + path;
  const live = 'https://live.metahub.space' + path;
  const detail = poster => createSearch({
    fetchImpl: async () => Response.json({ meta: { id, poster, name: 'Fixture', type: 'movie', year: 2020 } }),
  })({ type: 'movie', imdbId: id });
  assert.equal((await detail(live)).item.poster, publicURL);
  await assert.rejects(detail(live.replace(id, 'tt9999999')));
  const jpeg = Buffer.from([255,216,255, 0,0,0,0,0,0,0,255,217]);
  const seen = [];
  const options = location => ({ fetchImpl: async (url, init) => {
    assert.equal(init.redirect, 'manual');
    seen.push(url);
    if (url === publicURL) return new Response(null, { status: 307, headers: { Location: location } });
    return new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } });
  } });
  assert.deepEqual((await fetchArtwork(id, options(live))).bytes, jpeg);
  assert.deepEqual(seen, [publicURL, live]);
  for (const path of [live + '?x', live.replace(id, 'tt9999999'), live.replace('space', 'space.example')]) {
    seen.length = 0;
    await assert.rejects(fetchArtwork(id, options(path)));
    assert.deepEqual(seen, [publicURL]);
  }
});
