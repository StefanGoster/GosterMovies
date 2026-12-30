import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Artwork = require('../dist/artwork.js');
const identities = require('../server/ids.json');

test('verified artwork uses one remote CDN and recorded native dimensions', () => {
  assert.ok(Artwork.coverage.verified > 0);
  assert.equal(Artwork.coverage.verified, Object.keys(Artwork.entries).length);
  for (const [id, entry] of Object.entries(Artwork.entries)) {
    assert.equal(entry.imdbId, identities[id]);
    assert.match(entry.poster, /^https:\/\/image\.tmdb\.org\/t\/p\/original\/[\w.-]+$/);
    assert.match(entry.texture, /^https:\/\/image\.tmdb\.org\/t\/p\/[\w-]+\/[\w.-]+$/);
    assert.match(entry.source, /^https:\/\/www\.themoviedb\.org\/(movie|tv)\/\d+$/);
    assert.ok(Number.isInteger(entry.width) && entry.width > 0);
    assert.ok(Number.isInteger(entry.height) && entry.height > 0);
    assert.ok(Artwork.srcset({ id }).includes(entry.poster + ' ' + entry.width + 'w'));
    assert.equal(Artwork.poster({ id }), entry.poster);
  }
});

test('IMDb aliases share verified artwork and unknown titles retain their existing source', () => {
  const [id, entry] = Object.entries(Artwork.entries)[0];
  assert.equal(Artwork.poster({ id: 'imdb-' + entry.imdbId, imdbId: entry.imdbId }), entry.poster);
  assert.equal(Artwork.source({ id }), entry.source);
  assert.equal(Artwork.texture({ id }), entry.width < 600 ? entry.poster : entry.texture);
  const unknown = { id: 'unknown-title', poster: 'https://example.com/verified.jpg', posterSource: 'https://example.com/title' };
  assert.equal(Artwork.poster(unknown), unknown.poster);
  assert.equal(Artwork.texture(unknown), unknown.poster);
  assert.equal(Artwork.srcset(unknown), '');
  assert.equal(Artwork.source(unknown), unknown.posterSource);
  assert.equal(Artwork.poster({ id: '__proto__' }), '');
  assert.equal(Artwork.poster(null), '');
});

test('new MetaHub titles use verified larger routes only when the IMDb identity matches', () => {
  const movie = { id: 'imdb-tt0114709', imdbId: 'tt0114709', poster: 'https://images.metahub.space/poster/small/tt0114709/img' };
  assert.equal(Artwork.poster(movie), 'https://images.metahub.space/poster/original/tt0114709/img');
  assert.equal(Artwork.texture(movie), 'https://images.metahub.space/poster/large/tt0114709/img');
  assert.equal(Artwork.srcset(movie), '');
  assert.equal(Artwork.poster({ ...movie, imdbId: 'tt9999999' }), movie.poster);
  const other = { ...movie, poster: 'https://example.com/poster/small/tt0114709/img' };
  assert.equal(Artwork.poster(other), other.poster);
});

test('only matching MetaHub textures use the authenticated PC route when the PC API is active', (t) => {
  const before = globalThis.window;
  globalThis.window = { gmApi() {} };
  t.after(() => { if (before === undefined) delete globalThis.window; else globalThis.window = before; });
  const movie = { id: 'imdb-tt0114709', imdbId: 'tt0114709', poster: 'https://images.metahub.space/poster/small/tt0114709/img' };
  assert.equal(Artwork.texture(movie), '/artwork/tt0114709.jpg');
  assert.equal(Artwork.poster(movie), 'https://images.metahub.space/poster/original/tt0114709/img');
  assert.equal(Artwork.texture({ ...movie, imdbId: 'tt9999999' }), movie.poster);
  const [id, entry] = Object.entries(Artwork.entries)[0];
  assert.equal(Artwork.texture({ id }), entry.width < 600 ? entry.poster : entry.texture);
  delete globalThis.window.gmApi;
  assert.equal(Artwork.texture(movie), 'https://images.metahub.space/poster/large/tt0114709/img');
});

test('real jackets render locally first, share one decode and upgrade only when asked', async t => {
  const original = {window:globalThis.window, Image:globalThis.Image};
  t.after(() => {
    for (const [name,value] of Object.entries(original)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  let offline = false;
  globalThis.window = {gmApi(){},GosterOffline:{active:()=>offline}};
  const requests = [];
  globalThis.Image = class {
    set src(url) {
      assert.equal(this.crossOrigin, 'anonymous');
      assert.equal(this.referrerPolicy, 'no-referrer');
      requests.push(url);
      queueMicrotask(() => {
        if (url.includes('tt0000003') || (url.includes('tt0000002') && url.startsWith('/covers/'))) {
          this.onerror();
          return;
        }
        this.naturalWidth = url.startsWith('/covers/') ? 300 : 600;
        this.naturalHeight = this.naturalWidth * 1.5;
        this.onload();
      });
    }
  };
  const nextFrame = () => new Promise(resolve => setImmediate(resolve));
  const movie = n => ({id:'imdb-tt000000'+n,imdbId:'tt000000'+n,poster:'https://images.metahub.space/poster/small/tt000000'+n+'/img'});
  const deliveries = [],failures = [];
  const ask = (n,options) => Artwork.jacket(movie(n),null,img=>deliveries.push(img.naturalWidth),()=>failures.push(n),options);
  ask(1);
  ask(1);
  const cancel = ask(1);
  cancel();
  await nextFrame();
  assert.deepEqual(requests, ['/covers/tt0000001']);
  assert.deepEqual(deliveries, [300,300]);
  ask(1,{upgrade:true});
  await nextFrame();
  assert.deepEqual(deliveries, [300,300,300,600]);
  assert.deepEqual(requests, ['/covers/tt0000001','/artwork/tt0000001.jpg']);
  ask(2);
  await nextFrame();
  assert.equal(deliveries.at(-1),600);
  assert.deepEqual(requests.slice(-2), ['/covers/tt0000002','/artwork/tt0000002.jpg']);
  offline=true;
  const before=requests.length;
  ask(3);
  ask(1,{upgrade:true});
  await nextFrame();
  assert.deepEqual(requests.slice(before),['/covers/tt0000003']);
  assert.deepEqual(failures,[3]);
  assert.equal(deliveries.at(-1),300);
});
