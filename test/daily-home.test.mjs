import test from 'node:test';
import assert from 'node:assert/strict';
import discovery from '../dist/discovery.js';

const catalog = Array.from({ length: 37 }, (_, i) => ({
  id: 'fixture-' + i, year: i % 2 ? 1995 : 2002,
  type: i % 5 === 0 ? 'series' : 'movie', category: 'detectives'
}));
const ids = titles => titles.map(t => t.id);

test('Home is stable for one visit and opens a fresh set each time, even across wraparound', () => {
  const ordered = Object.freeze([...catalog]);
  const first = discovery.daily(ordered, {}, 20000, 0);
  assert.deepEqual(discovery.daily(ordered, {}, 20000, 0), first);
  assert.equal(first.films.length, 10);
  const seen = new Set();
  let before = [];
  for (let n = 0; n < 28; n++) {
    const { pool, films } = discovery.daily(ordered, {}, 20000, n);
    assert.deepEqual(films, first.films);
    assert.equal(new Set(ids([...pool, ...before, ...films])).size, 14 + before.length);
    pool.forEach(movie => seen.add(movie.id));
    before = pool;
  }
  assert.equal(seen.size, ordered.length - 10);
  assert.deepEqual(ordered, catalog);
});

test('Tomorrow changes the theme and the featured lineup without needing a bigger catalog', () => {
  const today = discovery.daily(catalog, {}, 20700, 0);
  const next = discovery.daily(catalog, {}, 20701, 0);
  assert.notEqual(today.title, next.title);
  assert.notDeepEqual(ids(today.pool), ids(next.pool));
  assert.notDeepEqual(ids(today.films), ids(next.films));
});

test('Short films need a documented duration and no series can get in on episode length', () => {
  const meta = new Map(catalog.map((m, i) => [m.id, {
    runtimeMinutes: i % 2 ? 119 : 120, episodeRuntimeMinutes: 60,
    runtimeSource: i < 5 ? undefined : 'https://example.org/runtime',
  }]));
  const short = Array.from({ length: 9 }, (_, i) => discovery.daily(catalog, meta, 20000 + i, 0))
    .find(row => row.title === 'Under two hours');
  assert.ok(short.films.length >= 4);
  for (const movie of short.films) {
    assert.equal(movie.type, 'movie');
    assert.ok(meta.get(movie.id).runtimeSource);
    assert.equal(meta.get(movie.id).runtimeMinutes, 119);
  }
});

test('Small and empty shelves keep their remaining picks unique and usable', () => {
  for (let count = 0; count < 12; count++) {
    const sample = catalog.slice(0, count);
    const { pool, films } = discovery.daily(sample, {}, 21000, 0);
    assert.equal(pool.length, Math.min(count, 4));
    assert.equal(new Set(ids([...pool, ...films])).size, pool.length + films.length);
    assert.ok([...pool, ...films].every(movie => sample.includes(movie)));
    if (count > 1) assert.notEqual(pool[0], discovery.daily(sample, {}, 21000, 1).pool[0]);
  }
});
