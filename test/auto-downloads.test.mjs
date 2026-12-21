import assert from 'node:assert/strict';
import test from 'node:test';
import { autoDownloads } from '../server/auto-downloads.mjs';

const one = { id: 'queue-test', season: 1, episode: 1 };
const two = { ...one, episode: 2 };
const three = { ...one, episode: 3, limitBytes: 1000 };
const tab = 'saved-download-tab';
const pc = 'offline-library';

function fixture() {
  const calls = [], items = [], wanted = [three];
  const session = { media: one, nextRequest: 'next-fixture-1234', prefetch: false, filters: { quality: '720p' } };
  const view = { watching: null, busy: false };
  const status = { available: 3000, offline: { available: 3000 }, items };
  const cache = { status: () => status, downloadMode: 'prepare', block: 100,
    candidates: media => items.filter(item => item.complete && item.episode === media.episode) };
  let lookups = 0;
  const worker = {
    async api(path, request) {
      calls.push({ path, ...request });
      this.active = { used: 0, quality: request.quality, cache: { status: () => ({}) } };
    },
    async cancelPreparation() { this.active = null; },
    get busy() { return Boolean(this.active); },
  };
  const db = {
    catalog: () => [{ id: one.id, type: 'series', year: 1999, title: 'Series', imdbId: 'tt0000001' }],
    items: () => [one], progress: () => undefined,
    snapshot: () => ({ entries: { [one.id]: { revision: 1, value: { watchlist: true } } } }),
  };
  const queue = autoDownloads({ storage: () => cache, worker, offline: { wanted: () => wanted },
    foreground: () => view, nextEpisode: async () => { lookups++; return two; },
    guide: async () => { lookups++; return { episodes: [one, two] }; }, db });
  const pulse = (request, lease) => queue.pulse({ request }, new AbortController().signal, lease);
  const finish = (status, reason) => {
    worker.preparationResult = { request: calls.at(-1).request, status, reason };
    worker.active = null;
  };
  return { queue, session, pulse, finish, view, calls, worker, wanted, items, cache, status, lookups: () => lookups };
}

test('offline timers cannot start, renew, replace or stop the active player’s successor', async () => {
  const { session, pulse, view, calls, worker, queue, cache, lookups } = fixture();
  view.watching = session;
  await pulse(pc);
  await pulse(session.nextRequest, session);
  cache.downloadMode = 'saved';
  await pulse(tab);
  await pulse(pc);
  await pulse(pc, session);
  await pulse(session.nextRequest, { ...session });
  assert.equal(lookups(), 0);
  assert.equal(calls.length, 0);
  session.prefetch = true;
  await pulse(session.nextRequest, session);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].episode, two.episode);
  assert.equal(calls[0].quality, '720p');
  await pulse(pc);
  await queue.stop(pc);
  assert.equal(worker.active.used, 0);
  await pulse(session.nextRequest, session);
  assert.ok(worker.active.used > 0);
  await queue.stop(session.nextRequest);
  assert.equal(worker.active, null);
});

test('an idle PC owns explicit 1080p SDR requests, never an unrelated watchlist or guide lookup', async () => {
  const { pulse, calls, cache, queue, worker, wanted, lookups, finish, session } = fixture();
  cache.downloadMode = 'saved';
  await pulse(tab);
  assert.equal(calls.length, 0);
  await pulse(pc);
  assert.equal(lookups(), 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].offline, true);
  assert.equal(calls[0].quality, '1080p');
  assert.equal(calls[0].picture, 'sdr');
  assert.equal(calls[0].limitBytes, three.limitBytes);
  assert.equal(calls[0].episode, three.episode);
  await queue.stop(tab);
  assert.ok(worker.active);
  assert.deepEqual(await queue.warm({ selected: one, request: tab, cached: () => false }), { busy: true });
  finish('ready');
  wanted.length = 0;
  await pulse(pc);
  assert.equal(calls.length, 1);
  await pulse(tab);
  assert.equal(calls[1].episode, two.episode);
  assert.equal(calls[1].offline, undefined);
  await queue.stop(tab);
  cache.downloadMode = 'prepare';
  await pulse(tab);
  await pulse(pc);
  await pulse(session.nextRequest, session);
  assert.equal(calls.length, 2);
});

test('worker failures back off per episode, while cancellation and a newly fitting tail resume immediately', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const { pulse, calls, items, status, finish, queue } = fixture();
  items.push({ ...three, bytes: 200, total: 209, offline: true, complete: false });
  await pulse(pc);
  finish('failed', 'delivery');
  await pulse(pc);
  assert.match(queue.info().syncMessage, /interrupted/);
  t.mock.timers.tick(29999);
  await pulse(pc);
  assert.equal(calls.length, 1);
  t.mock.timers.tick(1);
  await pulse(pc);
  assert.equal(calls.length, 2);
  finish('failed', 'delivery');
  await pulse(pc);
  t.mock.timers.tick(59000);
  await pulse(pc);
  assert.equal(calls.length, 2);
  t.mock.timers.tick(1000);
  await pulse(pc);
  assert.equal(calls.length, 3);
  finish('cancelled');
  await pulse(pc);
  assert.equal(calls.length, 4);
  finish('partial', 'space');
  status.offline.available = 8;
  await pulse(pc);
  assert.match(queue.info().syncMessage, /space/);
  assert.equal(calls.length, 4);
  status.offline.available = 9;
  await pulse(pc);
  assert.equal(calls.length, 5);
  finish('ready');
  Object.assign(items[0], { bytes: 209, complete: true });
  await pulse(pc);
  assert.equal(calls.length, 5);
});

test('a stalled episode yields to another explicit episode, never to the saved queue on an offline pulse', async () => {
  const { pulse, calls, wanted, cache, finish } = fixture();
  cache.downloadMode = 'saved';
  wanted.push(two);
  await pulse(pc);
  finish('failed', 'delivery');
  await pulse(pc);
  assert.deepEqual(calls.map(c => c.episode), [3, 2]);
  finish('failed', 'delivery');
  await pulse(pc);
  assert.equal(calls.length, 2);
});

test('a pulse being selected yields if playback starts before the transfer', async () => {
  const { pulse, calls, view, session } = fixture();
  const selecting = pulse(pc);
  view.watching = session;
  await selecting;
  assert.equal(calls.length, 0);
  view.watching = null;
  await pulse(pc);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].episode, three.episode);
});
