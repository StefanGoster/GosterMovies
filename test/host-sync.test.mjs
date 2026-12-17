import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const State = require('../dist/state.js');
const Store = require('../dist/store.js');
const hostSource = readFileSync(new URL('../dist/host.js', import.meta.url), 'utf8');
const movies = [{ id: 'a', title: 'Synthetic title', year: 2000 }];
const revisionKey = 'gostermovies:pc-revisions:v1';
const clone = (value) => JSON.parse(JSON.stringify(value));
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

function harness({ local = State.blank(movies, false), prior, archive, post } = {}) {
  const data = new Map([[Store.keys.current, JSON.stringify(State.archive(local, movies))]]);
  if (prior) data.set(revisionKey, JSON.stringify(prior));
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
  };
  const store = Store.create({ storage, movies, stateAPI: State });
  store.load();
  const elements = new Map();
  function element() {
    const children = new Map();
    return {
      textContent: '', hidden: false, disabled: false, clicks: 0,
      querySelector(selector) {
        if (!children.has(selector)) children.set(selector, element());
        return children.get(selector);
      },
      append() {}, after() {}, click() { this.clicks++; },
    };
  }
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const events = new Map(), queued = [], intervals = [], requests = [];
  let consumer;
  const current = archive || { revision: 0, entries: {}, appliedUpdates: [], catalogAdditions: [] };
  const sandbox = {
    document: {
      currentScript: { hasAttribute: (name) => name === 'data-pc-host' },
      getElementById: get, createElement: element, hidden: false,
    },
    localStorage: storage, navigator: {},
    FilmArchiveStore: Store, FilmArchiveState: State, FILM_CATALOG: { movies },
    gmArchive: {
      read: () => store.snapshot(), isCurrent: () => store.isCurrent(),
      replace: (next, metadata) => store.replace(next, metadata),
      registerCatalog: () => { throw Error('Unexpected catalog hydration in this fixture'); },
    },
    GosterCatalog: { entries: () => [] },
    GosterMoviesLibraryBridge: { registerConsumer: (handler) => { consumer = handler; } },
    AbortSignal: { timeout: () => undefined },
    setInterval: (callback) => { intervals.push(callback); },
    queueMicrotask: (callback) => { queued.push(callback); },
    addEventListener(name, handler) {
      if (!events.has(name)) events.set(name, []);
      events.get(name).push(handler);
    },
    async fetch(url, options) {
      const body = options.body ? JSON.parse(options.body) : undefined;
      requests.push({ url, method: options.method, body });
      let result;
      if (url === '/api/catalog') result = { entries: [] };
      else if (url === '/api/archive') result = body && post ? await post(body) : current;
      else throw Error('Unexpected request: ' + url);
      return { status: 200, ok: true, json: async () => clone(result) };
    },
  };
  sandbox.window = sandbox;
  runInNewContext(hostSource, sandbox, { filename: 'dist/host.js' });
  return {
    store, window: sandbox, get, queued, intervals, requests,
    consumer: () => consumer,
    emit: (name) => { for (const handler of events.get(name) || []) handler(); },
    async until(predicate) {
      for (let attempt = 0; attempt < 30; attempt++) {
        if (predicate()) return;
        await new Promise(setImmediate);
      }
      assert.ok(predicate(), 'The expected host transition did not occur');
    },
  };
}

test('a queued custom title stays unacknowledged when its catalog metadata is missing', async () => {
  const h = harness();
  h.emit('DOMContentLoaded');
  const pending = [{ id: 'imdb-tt9990001', title: 'Synthetic queued title' }];
  let acknowledged = false;
  // The catalog queue removes an item only after this callback succeeds.
  await assert.rejects(async () => {
    const result = await h.consumer()(pending[0]);
    if (result?.success === true) { acknowledged = true; pending.shift(); }
  }, /Catalog metadata is not ready/);
  await h.until(() => h.window.gmSynced === true);
  assert.equal(acknowledged, false);
  assert.equal(pending.length, 1);
  assert.equal(pending[0].id, 'imdb-tt9990001');
  assert.equal(h.requests.some((request) => request.method === 'POST'), false);
  assert.deepEqual(h.store.snapshot().state, State.blank(movies, false));
});

test('retained Inspiration is posted immediately and is not labelled saved on PC before acknowledgement', async () => {
  const viewing = { status: 'watched', watchlist: false, rating: 'liked' };
  const idea = { inspo: true, inspoNote: 'Synthetic lighting idea', inspoTags: ['lighting'] };
  const pcValue = { ...viewing, status: 'possible' };
  const oldPC = { revision: 2, entries: { a: { revision: 2, value: pcValue } }, appliedUpdates: [], catalogAdditions: [] };
  const started = deferred(), acknowledge = deferred();
  let uploaded;
  const h = harness({
    local: { a: { ...viewing, ...idea } },
    prior: { revision: 1, entries: { a: { revision: 1, value: viewing } }, appliedUpdates: [] },
    archive: oldPC,
    async post(body) {
      uploaded = body;
      started.resolve();
      await acknowledge.promise;
      const accepted = State.parse({ schema: 'stefan-film-archive', version: 2, entries: body.entries }, movies);
      return { revision: 3, entries: { a: { revision: 3, value: accepted.a } }, appliedUpdates: body.appliedUpdates, catalogAdditions: [] };
    },
  });
  // Resolve a viewing-history conflict using an older PC record that has no
  // Inspiration fields. The real store deliberately retains those local fields.
  h.get('syncResolve').onclick();
  await h.until(() => h.queued.length === 1);
  assert.equal(h.get('exportList').clicks, 1);
  assert.deepEqual(h.store.snapshot().state.a, { ...pcValue, ...idea });
  assert.equal(h.window.gmSynced, false);
  assert.equal(h.get('saveStatus').textContent, 'Saved in this browser');
  assert.equal(h.requests.filter((request) => request.method === 'POST').length, 0);

  // Run the queued microtask, without firing the 30-second timer or a user
  // event. Keep the network acknowledgement pending while checking the label.
  const followUp = h.queued.shift()();
  await started.promise;
  assert.equal(uploaded.entries.length, 1);
  assert.deepEqual(uploaded.entries[0], { id: 'a', ...pcValue, ...idea, revision: 2 });
  assert.equal(h.window.gmSynced, false);
  assert.equal(h.get('saveStatus').textContent, 'Saved in this browser');
  acknowledge.resolve();
  await followUp;
  assert.equal(h.window.gmSynced, true);
  assert.equal(h.get('saveStatus').textContent, 'Saved on this PC');
  assert.equal(h.queued.length, 0);
  assert.equal(h.requests.filter((request) => request.method === 'POST').length, 1);
});
