import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { normalize, eligible, inEra, returnFocusTarget, runtime, catalogURL, titleKey } = require('../dist/video-store.js');
const candidate = (overrides = {}) => ({
  id: 'tt1234567', type: 'movie', name: 'Synthetic Movie', releaseInfo: '2000',
  poster: 'https://example.com/poster.jpg', ...overrides,
});

test('store accepts only known movie years from 1990 through 2012', () => {
  for (const year of [1990, 1995, 2000, 2005, 2010, 2012]) {
    assert.equal(eligible(normalize(candidate({ releaseInfo: String(year) }))), true);
  }
  for (const year of [1989, 2013, 2025]) {
    assert.equal(eligible(normalize(candidate({ releaseInfo: String(year) }))), false);
  }
  assert.equal(normalize(candidate({ releaseInfo: '' })), null);
  assert.equal(Boolean(eligible(normalize(candidate({ type: 'series' })))), false);
  assert.equal(Boolean(eligible({ type: 'movie', year: '2000' })), false);
});

test('year shelves keep their exact boundaries and never admit unknown or out-of-era titles', () => {
  const movie = (year) => ({ type: 'movie', year });
  for (const [shelf, first, last] of [['all', 1990, 2012], ['early', 1990, 1994], ['core', 1995, 2005], ['late', 2006, 2012]]) {
    assert.equal(inEra(movie(first), shelf), true);
    assert.equal(inEra(movie(last), shelf), true);
    assert.equal(inEra(movie(first - 1), shelf), false);
    assert.equal(inEra(movie(last + 1), shelf), false);
    assert.equal(inEra({ type: 'series', year: first }, shelf), false);
    assert.equal(inEra({ type: 'movie' }, shelf), false);
  }
  assert.equal(inEra(movie(2000), 'unknown-shelf'), false);
});

test('closing a saved case restores its replacement button after shelf rendering', () => {
  const node = (id, overrides = {}) => ({ isConnected: true, disabled: false, hidden: false, dataset: { storeId: id }, focus() {}, ...overrides });
  const detached = node('saved-title', { isConnected: false });
  const first = node('first-title');
  const replacement = node('saved-title');
  const last = node('last-title');
  const search = node('search');
  assert.equal(returnFocusTarget(detached, 'saved-title', 0, [first, replacement, last], search), replacement);
  assert.equal(returnFocusTarget(detached, 'removed-title', 2, [first, last], search), last);
  assert.equal(returnFocusTarget(detached, 'removed-title', 0, [], search), search);
  assert.equal(returnFocusTarget(detached, 'saved-title', 0, [node('saved-title', { disabled: true }), first], search), first);
  const sceneControl = node('camera-control');
  assert.equal(returnFocusTarget(sceneControl, 'saved-title', 0, [replacement], search), sceneControl);
});

test('remote metadata produces a canonical identity and sourced detail facts', () => {
  const value = normalize(candidate({
    description: '<b>A synthetic premise.</b>', cast: ['First Actor', 'Second Actor'],
    genres: ['Mystery', 'Mystery', 'Crime'], runtime: '1h 40min',
    background: 'https://example.com/background.jpg',
  }));
  assert.equal(value.id, 'imdb-tt1234567');
  assert.equal(value.imdbId, 'tt1234567');
  assert.equal(value.title, 'Synthetic Movie');
  assert.equal(value.year, 2000);
  assert.equal(value.description, 'A synthetic premise.');
  assert.deepEqual(value.genres, ['Mystery', 'Crime']);
  assert.deepEqual(value.cast, ['First Actor', 'Second Actor']);
  assert.equal(value.runtimeMinutes, 100);
  assert.equal(value.runtimeSource, 'https://v3-cinemeta.strem.io/meta/movie/tt1234567.json');
  assert.equal(value.source, value.descriptionSource);
  assert.equal(value.poster, 'https://example.com/poster.jpg');
  assert.equal(value.backdrop, 'https://example.com/background.jpg');
  for (const privateField of ['status', 'rating', 'watchlist', 'note', 'inspo', 'inspoNote']) {
    assert.equal(Object.hasOwn(value, privateField), false);
  }
});

test('untrusted candidates cannot create malformed identities or unsafe artwork URLs', () => {
  for (const id of ['1234567', 'tt123', '../tt1234567', 'tt1234567?token=x']) {
    assert.equal(normalize(candidate({ id })), null);
  }
  for (const poster of ['javascript:alert(1)', 'http://example.com/poster.jpg',
    'https://name:secret@example.com/poster.jpg', '/poster.jpg']) {
    assert.equal(normalize(candidate({ poster })), null);
  }
  assert.equal(normalize(candidate({ name: '' })), null);
  assert.equal(normalize(candidate({ type: 'person' })), null);
  assert.equal(normalize([]), null);
  const value = normalize(candidate({ background: 'javascript:alert(1)', status: 'watched' }));
  assert.equal(Object.hasOwn(value, 'background'), false);
  assert.equal(Object.hasOwn(value, 'status'), false);
});

test('time filters receive exact film runtimes, never guessed cuts or episode ranges', () => {
  assert.equal(runtime('95 min'), 95);
  assert.equal(runtime('2h 10min'), 130);
  assert.equal(runtime('2 hours'), 120);
  for (const value of ['91 / 94 minutes', '42–60 min', 'unknown', '', -1, 0, 401]) {
    assert.equal(runtime(value), null);
  }
  assert.equal(Object.hasOwn(normalize(candidate({ runtime: '91 / 94 minutes' })), 'runtimeMinutes'), false);
  assert.equal(Object.hasOwn(normalize(candidate({ type: 'series', runtime: '45 min' })), 'runtimeMinutes'), false);
});

test('catalog requests use declared manifest extras and encode search input', () => {
  const search = { type: 'movie', id: 'top', extra: [{ name: 'search' }] };
  assert.equal(catalogURL(search, { search: 'A & B/1999' }),
    'https://v3-cinemeta.strem.io/catalog/movie/top/search=A%20%26%20B%2F1999.json');
  const byYear = { type: 'movie', id: 'year', extraSupported: ['genre'] };
  assert.equal(catalogURL(byYear, { genre: 2000 }),
    'https://v3-cinemeta.strem.io/catalog/movie/year/genre=2000.json');
  assert.throws(() => catalogURL(search, { skip: 100 }), /does not support/);
  assert.throws(() => catalogURL({ ...search, id: '../top' }, {}), /unavailable/);
  assert.throws(() => catalogURL({ ...search, type: 'series' }, {}), /unavailable/);
});

test('title matching tolerates punctuation and accents without altering display titles', () => {
  assert.equal(titleKey('Amélie: A Test!'), titleKey('Amelie — A Test'));
  const value = normalize(candidate({ name: 'Amélie: A Test!' }));
  assert.equal(value.title, 'Amélie: A Test!');
});
