import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const stock = require('../dist/store-stock.js');
const { inEra } = require('../dist/video-store.js');
const GENRES = ['action', 'scifi', 'comedy', 'family', 'drama', 'suspense', 'crime', 'horror'];

test('shop stock holds unique films from 1990 through 2012 on real shelves', () => {
  assert.ok(stock.movies.length > 250);
  assert.equal(new Set(stock.movies.map((movie) => movie.imdbId)).size, stock.movies.length);
  for (const movie of stock.movies) {
    assert.match(movie.imdbId, /^tt\d{7,8}$/);
    assert.equal(movie.id, 'imdb-' + movie.imdbId);
    assert.ok(inEra(movie, 'all'), movie.title);
    assert.ok(GENRES.includes(movie.shelf), movie.title);
    assert.ok(movie.title.trim() && movie.stock === true && Object.isFrozen(movie));
    assert.equal(new URL(movie.poster).host, 'images.metahub.space');
  }
});

test('the plan files every film once by genre, A to Z, with recent films on the new-release wall', () => {
  const floor = stock.plan(stock.movies, []);
  assert.equal(GENRES.reduce((sum, name) => sum + floor[name].length, 0), stock.movies.length);
  for (const name of [...GENRES, 'new', 'nineties', 'thousands']) {
    assert.ok(floor[name].length > 0, name);
    assert.deepEqual(floor[name], floor[name].slice().sort(stock.byName), name);
  }
  assert.ok(floor.new.every((movie) => movie.year >= 2010));
  assert.ok(floor.nineties.every((movie) => movie.year < 2000));
  assert.ok(floor.thousands.every((movie) => movie.year >= 2000 && movie.year < 2010));
  assert.equal(stock.plan(stock.movies, [stock.movies[5]]).staff[0], stock.movies[5]);
});

// The public catalog stands on the same shelves.
const sandbox = { window: {} };
runInNewContext(readFileSync(new URL('../dist/data.js', import.meta.url), 'utf8') + '\n;window.films = window.FILM_CATALOG?.movies;', sandbox);
const shop = [...stock.movies, ...sandbox.window.films.filter((movie) => inEra(movie, 'all') && !stock.movies.some((other) => other.title === movie.title && other.year === movie.year))];

test('no film stands twice on a shelf, and every shelf is full', () => {
  // How many cases each run of shelves holds; the new wall also feeds its middle.
  const places = { new: 144, nineties: 108, thousands: 108, staff: 96, ...Object.fromEntries(GENRES.map((name) => [name, 96])) };
  for (const films of [shop, stock.movies.slice(0, 300)]) {
    const floor = stock.plan(films, films.slice(0, 5));
    for (const [name, size] of Object.entries(places)) {
      const row = stock.fill(floor[name], size);
      assert.equal(new Set(row).size, row.length, name);
      assert.equal(new Set(row.map((movie) => movie.title.toLowerCase() + movie.year)).size, row.length, name);
      if (films === shop) assert.equal(row.length, size, name + ' is full');
    }
  }
  const thinned = stock.fill(stock.movies, 20);
  assert.equal(new Set(thinned).size, 20);
  assert.equal(stock.fill(stock.movies.slice(0, 3), 9).length, 3);
  assert.equal(stock.fill([], 5).length, 0);
});

test('unfiled films find a shelf from their genres', () => {
  const film = (...genres) => stock.shelf({ id: 'synthetic', genres });
  assert.equal(film('Drama', 'Horror'), 'horror');
  assert.equal(film('Animation', 'Comedy'), 'family');
  assert.equal(film('Comedy'), 'comedy');
  assert.equal(film('Drama'), 'drama');
  assert.equal(film(), 'suspense');
});

test('every store script is linked by the page and served by the host', () => {
  const page = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const host = readFileSync(new URL('../server/main.mjs', import.meta.url), 'utf8');
  for (const file of ['store-stock.js', 'store-plaza.js', 'store-props.js', 'store-goods.js', 'store-sound.js', 'store-hero.js']) {
    assert.ok(page.includes('src="' + file), file + ' is linked');
    assert.ok(host.includes("'" + file + "'"), file + ' is served');
  }
});
