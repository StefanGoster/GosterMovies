import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { sample } from './seed.mjs';
import { broker, prioritize } from '../server/broker.mjs';
import { Health } from '../server/health.mjs';
import { MediaCache } from '../server/cache.mjs';
import { lookup, discover } from '../server/sources.mjs';

const film = { id: 'imdb-tt9999999900', imdbId: 'tt9999999900', type: 'movie', title: 'Later', year: 2020 };
const media = lookup({ id: film.id }, [film]);
const capabilities = { h264: true, uhd: true };
const body = { id: film.id, quality: 'auto', capabilities };
const db = {
  catalog: () => [film],
  progress: () => null,
  items: () => [],
  snapshot: () => ({ entries: { [film.id]: { value: { watchlist: true }, revision: 1 } } }),
};
const config = {
  sources: ['a', 'b', 'c'].map((letter) => ({
    id: film.id, label: '4k English', infoHash: letter.repeat(40),
  })),
};
const MiB = 1024 ** 2;
function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-slow-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 4 }));
  return directory;
}

test('Play makes one longer pass, revisits only timeouts next time and never rechecks a wrong file', async (t) => {
  const directory = temp(t);
  const calls = [];
  class Engine {
    async openMany(rows, signal, ready, accept, ms) {
      ready();
      calls.push([ms, ...rows.map((r) => r.hash[0])]);
      return {
        index: null, pending: [],
        rejected: rows.map((r, index) => ({ index, code: r.hash.startsWith('b') ? 'FILE' : 'METADATA' })),
      };
    }
    async stop() {}
  }
  const player = broker(config, db, { directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine });
  t.after(() => player.close());
  await assert.rejects(player.api('play', body), { code: 'METADATA' });
  assert.deepEqual(calls, [[20000, 'a', 'b', 'c'], [40000, 'a', 'c']]);
  assert.equal(player.busy, false);
  const h = new Health(directory);
  const failures = h.log.filter((r) => r.event === 'failed');
  assert.equal(failures.length, 5);
  assert.equal(failures.filter((r) => r.quickTimeout).length, 2);
  assert.equal(failures.filter((r) => r.deepCheck).length, 2);
  assert.equal(failures.filter((r) => r.code === 'FILE').length, 1);
  // A second Play is a person waiting, not a background check. It looks at
  // the timed-out sources again and still leaves the wrong file alone.
  await assert.rejects(player.api('play', body), { code: 'METADATA' });
  assert.deepEqual(calls.slice(2), [[20000, 'a', 'c'], [40000, 'a', 'c']]);
});

test('Background checks keep skipping sources that are resting after a timeout', async (t) => {
  const directory = temp(t);
  const rows = await discover(media, config);
  const h = new Health(directory);
  for (const row of rows) h.observe({ ...row, caps: capabilities }, 'failure', { code: 'METADATA' });
  const reloaded = new Health(directory);
  assert.deepEqual(prioritize(rows, body, reloaded, null, new Set(), 3), []);
  assert.equal(prioritize(rows, { ...body, revisit: true }, reloaded, null, new Set(), 3).length, 3);
  const wrong = new Health(temp(t));
  for (const row of rows) wrong.observe({ ...row, caps: capabilities }, 'failure', { code: 'FILE' });
  assert.deepEqual(prioritize(rows, { ...body, revisit: true }, wrong, null, new Set(), 3), []);
  const calls = [];
  class Engine {
    async open() { calls.push('open'); throw Error('unexpected'); }
    async openMany() { calls.push('many'); throw Error('unexpected'); }
    async stop() {}
  }
  const player = broker(config, db, { directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine });
  t.after(() => player.close());
  await assert.rejects(player.api('prepare', body), { code: 'COOLING' });
  assert.deepEqual(calls, []);
});

test('One engine start checks up to six file lists before moving to the next group', async (t) => {
  const directory = temp(t);
  const letters = ['a', 'b', 'c', 'd', 'e', 'f', '1', '2'];
  const wide = {
    sources: letters.map((letter) => ({ id: film.id, label: '4k English', infoHash: letter.repeat(40) })),
  };
  const calls = [];
  class Engine {
    async openMany(rows, signal, ready, accept, ms) {
      ready();
      calls.push([ms, ...rows.map((r) => r.hash[0])]);
      return { index: null, pending: [], rejected: rows.map((_, index) => ({ index, code: 'METADATA' })) };
    }
    async stop() {}
  }
  const player = broker(wide, db, { directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine });
  t.after(() => player.close());
  await assert.rejects(player.api('play', body), { code: 'METADATA' });
  assert.deepEqual(calls[0], [20000, ...letters.slice(0, 6)]);
  assert.deepEqual(calls[1], [20000, ...letters.slice(6)]);
  // The single longer pass still follows, and no source is opened twice in it.
  assert.equal(calls[2][0], 40000);
  assert.equal(new Set(calls[2].slice(1)).size, calls[2].length - 1);
  assert.ok(calls[2].length - 1 <= 6);
});

test('A verified slow file-list response earns a longer first check after restart', async (t) => {
  const directory = temp(t);
  const [candidate] = await discover(media, config);
  const h = new Health(directory);
  const s = { ...candidate, caps: capabilities, file: { id: 1, length: 12 * MiB } };
  h.observe(s, 'selection', { metadataMs: 21000 });
  const calls = [];
  class Engine {
    async openMany(rows, signal, ready, accept, ms) {
      ready();
      calls.push(ms);
      return { index: null, pending: [], rejected: rows.map((_, index) => ({ index, code: 'METADATA' })) };
    }
    async stop() {}
  }
  const player = broker(config, db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  await assert.rejects(player.api('play', body), { code: 'METADATA' });
  assert.deepEqual(calls, [40000]);
});

test('Prepare can bypass only a short peer deadline across restarts', async (t) => {
  const directory = temp(t);
  const [a, b, c] = await discover(media, config);
  const h = new Health(directory);
  h.observe({ ...a, caps: capabilities }, 'failure', { code: 'DELIVERY', quickTimeout: true });
  h.observe({ ...b, caps: capabilities }, 'failure', { code: 'METADATA' });
  h.observe({ ...c, caps: capabilities }, 'failure', { code: 'FILE', quickTimeout: true });
  const reloaded = new Health(directory);
  assert.deepEqual(prioritize([a, b, c], body, reloaded, null, new Set(), 3), []);
  const retry = prioritize([a, b, c], { ...body, deepCheck: true }, reloaded, null, new Set(), 3);
  assert.deepEqual(retry, [a]);
  const calls = [];
  class Engine {
    async open({ hash }, signal, ready, ms) {
      ready();
      calls.push([hash[0], ms]);
      return [{ id: 1, path: 'Wrong.2020.4k.mkv', length: 1 }];
    }
    async stop() {}
  }
  const player = broker(config, db, { directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine });
  t.after(() => player.close());
  await assert.rejects(player.api('prepare', body), { code: 'FILE' });
  assert.deepEqual(calls, [['a', 45000]]);
});

async function partial(directory, total) {
  const cache = new MediaCache(directory, { reserveBytes: 0 });
  const [candidate] = await discover(media, config);
  const file = { id: 1, length: total, path: 'Later.2020.1080p.mkv' };
  const lease = await cache.open({ media, candidate, file, source: {} });
  lease.describe({ duration: 40, quality: '1080p' });
  for (let n = 0; n < 2; n++) {
    await cache.store(lease.record, n, Buffer.alloc(2 * MiB, n + 1), lease.signal);
  }
  await lease.close();
  await cache.close();
  return { candidate, file };
}

test('Hashed cache hits serve immediately while new ranges wait for an exact file digest', async (t) => {
  const directory = temp(t);
  const { candidate, file } = await partial(directory, 8 * MiB);
  const cache = new MediaCache(directory, { reserveBytes: 0 });
  t.after(() => cache.close());
  const reconnect = cache.reconnect(media, candidate);
  assert.ok(reconnect.matches(file));
  assert.equal(reconnect.matches({ ...file, id: 2 }), false);
  assert.equal(reconnect.matches({ ...file, path: 'Other.2020.1080p.mkv' }), false);
  assert.equal(reconnect.matches({ ...file, length: file.length - 1 }), false);
  assert.equal(cache.reconnect({ ...media, episode: 2 }, candidate), undefined);
  assert.equal(cache.reconnect(media, { ...candidate, key: 'different' }), undefined);
  let requests = 0;
  const lease = await cache.open({
    media, candidate, file: reconnect,
    source: { connect() { requests++; throw Error('mismatched selection'); } },
  });
  const get = (start) => fetch(lease.source.url, { headers: { Range: 'bytes=' + start + '-' + (start + 9) } });
  const hit = await get(0);
  assert.equal(hit.status, 206);
  assert.deepEqual(Buffer.from(await hit.arrayBuffer()), Buffer.alloc(10, 1));
  assert.equal(requests, 0);
  const miss = await get(4 * MiB);
  assert.equal(miss.status, 502);
  assert.equal(requests, 1);
  assert.equal(lease.status().networkBytes, 0);
  assert.equal(lease.status().bytes, 4 * MiB);
});

test(
  'The broker opens a verified cached prefix before metadata returns and refreshes only matching ranges',
  {
    skip: process.platform !== 'win32' && process.env.GM_MEDIA_TEST !== '1' && 'Windows FFmpeg host only',
    timeout: 30000,
  },
  async (t) => {
    const directory = temp(t);
    const cacheDirectory = join(directory, 'cache');
    const data = await sample({ duration: 28, tracks: ['eng'], ac3: false });
    assert.ok(data.length > 16 * MiB);
    const [candidate] = await discover(media, config);
    const file = { id: 1, path: 'Later.2020.1080p.mkv', length: data.length };
    const cache = new MediaCache(cacheDirectory);
    const lease = await cache.open({ media, candidate, file, source: {} });
    lease.describe({ duration: 28, quality: '1080p' });
    for (let i = 0; i < 8; i++) {
      await cache.store(lease.record, i, data.subarray(i * 2 * MiB, (i + 1) * 2 * MiB), lease.signal);
    }
    await cache.close();
    const requests = [];
    const origin = createServer((req, res) => {
      const [start, end] = req.headers.range.slice(6).split('-').map(Number);
      requests.push(start);
      res.writeHead(206, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length });
      res.end(data.subarray(start, end + 1));
    });
    origin.listen(0, '127.0.0.1');
    await once(origin, 'listening');
    t.after(() => origin.close());
    const list = Promise.withResolvers();
    class Engine {
      async open(input, signal, ready) {
        ready();
        return list.promise;
      }
      stream() { return { url: 'http://127.0.0.1:' + origin.address().port }; }
      async stop() { list.resolve([file]); }
    }
    const player = broker({ sources: [config.sources[0]] }, db, { directory, cacheDirectory, EngineClass: Engine });
    t.after(() => player.close());
    const { session } = await player.api('play', body, AbortSignal.timeout(7000));
    assert.equal(player.active.cache.status().networkBytes, 0);
    assert.equal(player.active.reconnecting, true);
    assert.deepEqual(requests, []);
    list.resolve([file]);
    const at = 16 * MiB;
    const range = await fetch(player.active.cache.source.url, { headers: { Range: 'bytes=' + at + '-' + (at + 49) } });
    assert.equal(range.status, 206);
    assert.deepEqual(Buffer.from(await range.arrayBuffer()), data.subarray(at, at + 50));
    assert.deepEqual(requests, [at]);
    await player.api('event', { session, event: 'first' });
    await player.api('event', { session, event: 'gap' });
    await player.api('event', { session, event: 'interruption', reason: 'secret' });
    await player.api('event', {
      session, event: 'interruption', reason: 'video', mediaError: 3, stageMs: 123, playerError: 'secret',
    });
    await player.api('stop', { session });
    const health = new Health(directory);
    const entries = health.log.filter((entry) => entry.event === 'interruption');
    assert.equal(entries.length, 1);
    assert.equal(entries[0].mediaError, 3);
    assert.equal(entries[0].reason, 'video');
    assert.equal(entries[0].stageMs, 123);
    assert.equal(health.lookup(candidate, capabilities).stalls, 1);
    assert.doesNotMatch(readFileSync(join(directory, 'playback.log'), 'utf8'), /secret/);
  },
);

test('Always sync alone can precheck higher tiers with no new media or saved-copy replacement', async (t) => {
  const directory = temp(t);
  const cacheDirectory = join(directory, 'cache');
  await partial(cacheDirectory, 4 * MiB);
  const calls = [];
  class Engine {
    async open({ hash }, signal, ready, ms) {
      ready();
      calls.push([hash[0], ms]);
      return [{ id: 2, path: 'Later.2020.2160p.mkv', length: 100 * MiB }];
    }
    stream() { assert.fail('Precheck attempted to stream bytes'); }
    async stop() { calls.push('stopped'); }
  }
  const player = broker({ sources: config.sources.slice(0, 2) }, db, { directory, cacheDirectory, EngineClass: Engine });
  t.after(() => player.close());
  const pulse = () => player.api('sync-downloads', { request: 'saved-fixture-1', capabilities });
  const before = await player.api('cache');
  assert.equal((await pulse()).disabled, true);
  await player.api('cache', { action: 'downloads', mode: 'current' });
  assert.equal((await pulse()).disabled, true);
  await player.api('cache', { action: 'downloads', mode: 'saved' });
  await pulse();
  await pulse();
  assert.deepEqual(calls, [['b', 45000], 'stopped']);
  assert.deepEqual((await player.api('cache')).items, before.items);
  assert.equal(player.busy, false);
  const h = new Health(directory);
  const [, b] = await discover(media, config);
  assert.equal(h.check(b, capabilities).status, 'File matched');
  assert.equal(h.lookup(b, capabilities).selection.fileIndex, 2);
  assert.equal(h.lookup(b, capabilities).starts, 0);
  assert.doesNotMatch(readFileSync(join(directory, 'source-health-v1.json'), 'utf8'), /Later\.2020|magnet:|b{40}/);
});

test('Closing the browsing tab cancels an idle precheck and leaves no source failure', async (t) => {
  const directory = temp(t);
  const cacheDirectory = join(directory, 'cache');
  await partial(cacheDirectory, 4 * MiB);
  let stopped = false;
  const started = Promise.withResolvers();
  class Engine {
    async open({ hash }, signal, ready) {
      ready();
      started.resolve();
      await once(signal, 'abort');
      signal.throwIfAborted();
    }
    async stop() { stopped = true; }
  }
  const player = broker({ sources: config.sources.slice(0, 2) }, db, { directory, cacheDirectory, EngineClass: Engine });
  t.after(() => player.close());
  await player.api('cache', { action: 'downloads', mode: 'saved' });
  const request = 'saved-fixture-1';
  const sync = player.api('sync-downloads', { request, capabilities });
  await started.promise;
  await player.api('cancel', { request });
  await sync;
  assert.ok(stopped);
  assert.equal(player.busy, false);
  assert.deepEqual(new Health(directory).rows, {});
});
