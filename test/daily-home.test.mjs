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

const library = Array.from({ length: 300 }, (_, i) => ({
  id: 'pick-' + i, title: 'Fixture ' + i, type: i % 11 === 0 ? 'series' : 'movie',
  category: ['detectives', 'conspiracies', 'atmospheric', 'twists', 'symbols', 'character'][i % 6],
  year: 1980 + i % 40, cast: ['Performer ' + (i % 13)], recognition: ['Shared clue ' + i]
}));
const selected = plan => [...plan.pool, ...plan.rows.flatMap(row => row.films)].map(movie => movie.id);
const forYou = plan => plan.rows.find(row => row.id === 'for-you').films;

test('Home reserves each recommendation once and protects history, progress, skips and saved titles', () => {
  const state = {
    'pick-0': { status: 'watched', rating: 'liked' },
    'pick-1': { status: 'watched' },
    'pick-2': { status: 'watched', rating: 'okay' },
    'pick-3': { status: 'unmarked', rating: 'disliked' },
    'pick-4': { status: 'possible' },
    'pick-5': { watchlist: true },
    'pick-9': { status: 'watched', rating: 'liked' }
  };
  const options = { movies: library, state, started: ['pick-6'], finished: ['pick-7'], skipped: ['pick-8'],
    day: 20001, visit: 0, stock: Array.from({length: 70}, (_, i) => ({
      id:'rental-' + i, title:'Rental ' + i, year: 1995, shelf:'drama'
    })), shelfOf: m => m.shelf || 'crime' };
  const before = JSON.stringify(options);
  const result = discovery.homePicks(options);
  const all = selected(result);
  assert.ok(all.length >= 170);
  assert.equal(new Set(all).size, all.length);
  assert.equal(result.count, all.length);
  assert.ok(all.every(id => !/^pick-[0-9]$/.test(id)));
  assert.deepEqual(result, discovery.homePicks(options));
  const next = discovery.homePicks({ ...options, visit: 1 });
  assert.notDeepEqual(ids(forYou(next)), ids(forYou(result)));
  assert.equal(next.title, result.title);
  assert.deepEqual(ids(next.films), ids(result.films));
  assert.equal(JSON.stringify(options), before);
  const reasons = result.rows.filter(row => row.id.startsWith('because-'));
  assert.equal(reasons.filter(row => row.title.startsWith('Because you liked')).length, 2);
  assert.ok(reasons.some(row => row.title.startsWith('Because you watched')));
  for (const row of reasons) assert.match(row.title, /Fixture (0|1|7|9)$/);
});

test('Switching likes changes the top recommendations and dislikes pull similar titles down', () => {
  const first = library[0], second = library[1];
  const movies = library.map((m, i) => ({...m, cast: ['Actor ' + (i % 2)], category: i % 2 ? second.category : first.category }));
  const picks = (a, b) => discovery.homePicks({ movies, day: 20003, visit: 0, state: {
    [first.id]: { status: 'watched', rating: a }, [second.id]: { status: 'watched', rating: b }
  }});
  for (const [a, b, expected] of [['liked','disliked',first], ['disliked','liked',second]]) {
    const plan = picks(a, b);
    assert.ok(forYou(plan).every(m => m.category === expected.category));
    assert.ok(plan.rows.some(r => r.title === 'Because you liked ' + expected.title));
    assert.equal(plan.rows.filter(r => r.id.startsWith('because-')).length, 1);
  }
});

test('Home never invents a rating or fills an empty catalog with excluded recommendations', () => {
  const base = { movies: library.slice(0, 5), day: 20100, visit: 0, state: {} };
  const initial = discovery.homePicks(base);
  assert.equal(initial.count, 5);
  assert.equal(initial.rows.some(row => row.id.startsWith('because-')), false);
  assert.equal(discovery.homePicks({...base, started: ids(base.movies)}).count, 0);
  assert.equal(discovery.homePicks({...base, movies: []}).count, 0);
});
