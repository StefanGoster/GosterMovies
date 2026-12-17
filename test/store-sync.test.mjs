import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const State = require('../dist/state.js');
const Store = require('../dist/store.js');
const movies = [{ id: 'a', title: 'A', year: 2000 }, { id: 'b', title: 'B', year: 2001 }];
const K = Store.keys;
class Memory {
  constructor() { this.data = new Map(); this.writes = []; }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.writes.push(key); this.data.set(key, value); }
}
const make = (storage) => Store.create({ storage, movies, stateAPI: State });

test('PC replace retains the import restore, Inspiration and update markers', () => {
  const storage = new Memory();
  const store = make(storage);
  store.load();
  store.change('a', { status: 'watched', inspo: true, inspoNote: 'Light', inspoTags: ['lighting'] });
  storage.data.set(K.restore, 'existing restore must remain untouched');
  const next = State.clone(store.snapshot().state);
  next.b.watchlist = true;
  delete next.a.inspo;
  delete next.a.inspoNote;
  delete next.a.inspoTags;
  const result = store.replace(next, { pcSync: true, appliedUpdates: ['pc-marker'] });
  assert.equal(result.canSave, true);
  assert.equal(result.source, 'v2');
  assert.equal(result.state.a.inspoNote, 'Light');
  assert.equal(result.state.b.watchlist, true);
  assert.equal(storage.getItem(K.restore), 'existing restore must remain untouched');
  assert.deepEqual(result.appliedUpdates, ['pc-marker']);
});

test('PC replace rejects a pending change from another tab without overwriting either copy', () => {
  const storage = new Memory();
  const a = make(storage), b = make(storage);
  a.load(); b.load();
  const before = a.snapshot();
  const incoming = State.clone(before.state);
  incoming.b.status = 'watched';
  b.change('a', { inspo: true, inspoNote: 'Other tab' });
  const raw = storage.getItem(K.current);
  assert.throws(() => a.replace(incoming, { pcSync: true }), /another tab/);
  assert.deepEqual(a.snapshot().state, before.state);
  assert.equal(storage.getItem(K.current), raw);
});

test('isCurrent is read-only and understands protected Inspiration missing from old canonical JSON', () => {
  const storage = new Memory();
  const store = make(storage);
  assert.equal(store.isCurrent(), false);
  assert.equal(storage.writes.length, 0);
  store.load();
  store.change('a', { inspo: true, inspoNote: 'Keep me' });
  const old = JSON.parse(storage.getItem(K.current));
  for (const entry of old.entries) { delete entry.inspo; delete entry.inspoNote; delete entry.inspoTags; }
  storage.data.set(K.current, JSON.stringify(old));
  const writes = storage.writes.length;
  const before = store.snapshot();
  assert.equal(store.isCurrent(), true);
  assert.deepEqual(store.snapshot(), before);
  assert.equal(storage.writes.length, writes);
  const sidecar = JSON.parse(storage.getItem(K.inspo));
  sidecar.entries[0].inspoNote = 'Changed before event';
  storage.data.set(K.inspo, JSON.stringify(sidecar));
  assert.equal(store.isCurrent(), false);
  assert.deepEqual(store.snapshot(), before);
  storage.data.set(K.inspo, '{bad');
  assert.equal(store.isCurrent(), false);
  assert.deepEqual(store.snapshot(), before);
  assert.equal(storage.writes.length, writes);
});

test('catalog extension preserves current selections and accepts a later archive event with a new title', () => {
  const storage = new Memory();
  const aMovies = structuredClone(movies), bMovies = structuredClone(movies);
  const a = Store.create({ storage, movies: aMovies, stateAPI: State });
  const b = Store.create({ storage, movies: bMovies, stateAPI: State });
  a.load();
  a.change('a', { status: 'watched', rating: 'liked', inspo: true, inspoNote: 'Keep this idea' });
  b.load();
  const addition = { id: 'c', title: 'C', year: 2002 };
  bMovies.push(addition);
  b.extendCatalog();
  b.change('c', { watchlist: true });
  aMovies.push(addition);
  const before = a.snapshot();
  const writes = storage.writes.length;
  const expanded = a.extendCatalog();
  assert.deepEqual(expanded.state.a, before.state.a);
  assert.equal(expanded.state.c.status, 'unmarked');
  assert.equal(storage.writes.length, writes);
  const result = a.externalChange(K.current, storage.getItem(K.current));
  assert.equal(result.canSave, true);
  assert.equal(result.state.c.watchlist, true);
  assert.equal(result.state.a.inspoNote, 'Keep this idea');
  assert.equal(result.state.a.status, 'watched');
  const raw = storage.getItem(K.current);
  aMovies.splice(0, 1);
  assert.throws(() => a.extendCatalog(), /cannot be removed/);
  assert.equal(storage.getItem(K.current), raw);
});
