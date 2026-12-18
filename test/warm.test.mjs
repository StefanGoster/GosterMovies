import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { sample } from './seed.mjs';
import { broker, prioritize } from '../server/broker.mjs';
import { Health } from '../server/health.mjs';
import { lookup, discover } from '../server/sources.mjs';

const film = { id: 'imdb-tt9999999901', imdbId: 'tt9999999901', type: 'movie', title: 'Sooner', year: 2021 };
const media = lookup({ id: film.id }, [film]);
const capabilities = { h264: true, uhd: true };
const body = { id: film.id, quality: 'auto', capabilities };
const db = {
  catalog: () => [film],
  progress: () => null,
  items: () => [],
  snapshot: () => ({ entries: {} }),
};
const source = { id: film.id, label: '1080p English', infoHash: 'a'.repeat(40) };
const request = 'title-page-0001';
const media_only = {
  skip: process.platform !== 'win32' && process.env.GM_MEDIA_TEST !== '1' && 'Windows FFmpeg host only',
  timeout: 60000,
};
function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-warm-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 4 }));
  return directory;
}
async function until(read, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > end) throw Error('Timed out waiting for the title-page check');
    await delay(40);
  }
}
// One generated clip behind a counted stand-in engine.
async function stage(t, gate) {
  const directory = temp(t);
  const data = await sample({ duration: 28, tracks: ['eng'], ac3: false });
  const file = { id: 1, path: 'Sooner.2021.1080p.mkv', length: data.length };
  const origin = createServer((req, res) => {
    const [start, end] = req.headers.range.slice(6).split('-').map(Number);
    res.writeHead(206, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length });
    res.end(data.subarray(start, end + 1));
  });
  origin.listen(0, '127.0.0.1');
  await once(origin, 'listening');
  t.after(() => origin.close());
  const seen = { engines: 0, stopped: 0 };
  class Engine {
    constructor() {
      seen.engines++;
    }
    async open(input, signal, ready) {
      ready();
      await gate?.promise;
      signal.throwIfAborted();
      return [file];
    }
    stream() {
      return { url: 'http://127.0.0.1:' + origin.address().port };
    }
    async status() {
      return { peers: 3, speed: 4e6 };
    }
    async stop() {
      seen.stopped++;
    }
  }
  const player = broker({ sources: [source] }, db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  const hint = () => player.api('cache', { action: 'hint', id: film.id });
  const modes = () => new Health(directory).log.filter((r) => r.event === 'request').map((r) => r.mode);
  return { player, seen, hint, modes, directory };
}

test('Play takes over the source a title page already connected', media_only, async (t) => {
  const { player, seen, hint, modes } = await stage(t);
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { warming: true });
  const ready = await until(async () => {
    const state = await hint();
    return state.item?.quality && state;
  });
  assert.equal(ready.preparing, true);
  assert.equal(ready.item.warm, true);
  assert.equal(ready.item.quality, '1080p');
  // Asking again keeps the same source and starts nothing new.
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { warming: true, ready: true });
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request: 'another-page-0002' }), { busy: true });
  assert.equal(seen.engines, 1);
  const { session } = await player.api('play', body, AbortSignal.timeout(10000));
  assert.equal(seen.engines, 1, 'Play connected a second time');
  assert.equal(seen.stopped, 0);
  assert.equal(player.active.session, session);
  assert.equal(player.active.preparing, false);
  assert.equal(player.active.warm, undefined);
  assert.equal(player.active.cache.saved, false);
  assert.deepEqual(modes(), ['warm', 'play']);
  // The page's own late goodbye must not stop the film it handed over.
  await player.api('cancel', { request });
  assert.equal(player.active?.session, session);
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { busy: true });
  await player.api('stop', { session });
  assert.equal(seen.stopped, 1);
  await until(() => !player.busy);
  // What it fetched stays on the PC.
  assert.ok((await player.api('cache')).items.some((item) => item.bytes > 0));
});

test('Play waits for a title-page check that is still choosing a source', media_only, async (t) => {
  const gate = Promise.withResolvers();
  const { player, seen, modes } = await stage(t, gate);
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { warming: true });
  await until(() => seen.engines === 1);
  const playing = player.api('play', body, AbortSignal.timeout(15000));
  await delay(300);
  assert.equal(seen.engines, 1);
  assert.equal((await player.api('activity')).n, 1);
  gate.resolve();
  const { session } = await playing;
  assert.equal(seen.engines, 1, 'Play searched again instead of joining');
  assert.equal(player.active.session, session);
  assert.deepEqual(modes(), ['warm', 'play']);
  await player.api('stop', { session });
});

test('Leaving the title lets the connected source go', media_only, async (t) => {
  const { player, seen, hint } = await stage(t);
  await player.api('warm', { id: film.id, capabilities, request });
  await until(async () => (await hint()).item?.complete);
  // Another page cannot release it. The page that asked can.
  await player.api('cancel', { request: 'another-page-0002' });
  assert.equal(player.busy, true);
  await player.api('cancel', { request });
  assert.equal(seen.stopped, 1);
  assert.equal(player.busy, false);
  // The opening it fetched stays, so nothing needs checking next time.
  const later = await hint();
  assert.equal(later.preparing, undefined);
  assert.ok(later.item.bytes > 0);
  assert.equal(later.item.warm, undefined);
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { cached: true });
  assert.equal(seen.engines, 1);
});

test('A title-page check that finds nothing says so and rests', async (t) => {
  const directory = temp(t);
  let opens = 0;
  class Engine {
    async open(input, signal, ready) {
      ready();
      opens++;
      return [{ id: 1, path: 'Something.Else.2021.1080p.mkv', length: 1 }];
    }
    async stop() {}
  }
  const player = broker({ sources: [source] }, db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  const hint = () => player.api('cache', { action: 'hint', id: film.id });
  assert.equal((await hint()).unavailable, undefined);
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { warming: true });
  await until(async () => (await hint()).unavailable);
  assert.equal(player.busy, false);
  assert.equal(opens, 1);
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request }), { unavailable: true });
  assert.equal(opens, 1);
  // Unknown titles, odd filters and a missing page id start nothing.
  assert.deepEqual(await player.api('warm', { id: 'imdb-tt0000000', capabilities, request }), {});
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities, request, quality: '8k' }), {});
  assert.deepEqual(await player.api('warm', { id: film.id, capabilities }), {});
  // Only the PC's own worker can ask for the shorter check. A Prepare stays a Prepare.
  const fresh = temp(t);
  const plain = broker({ sources: [source] }, db, {
    directory: fresh, cacheDirectory: join(fresh, 'cache'), EngineClass: Engine,
  });
  t.after(() => plain.close());
  await assert.rejects(plain.api('prepare', { ...body, warm: true }), { code: 'FILE' });
  const modes = new Health(fresh).log.filter((r) => r.event === 'request').map((r) => r.mode);
  assert.deepEqual(modes, ['prepare']);
  const off = broker({ sources: [source], playback: { warm: false } }, db, {
    directory: temp(t), cacheDirectory: join(temp(t), 'cache'), EngineClass: Engine,
  });
  t.after(() => off.close());
  assert.deepEqual(await off.api('warm', { id: film.id, capabilities, request }), { disabled: true });
});

test('Well-shared releases lead within a resolution tier, never across it', async () => {
  const config = {
    sources: [
      ['a', '4k English remux hdr seeders: 3'],
      ['b', '4k English seeders: 400'],
      ['c', '4k English seeders: 40'],
      ['d', '1080p English seeders: 4000'],
    ].map(([letter, label]) => ({ id: film.id, label, infoHash: letter.repeat(40) })),
  };
  const rows = await discover(media, config);
  assert.deepEqual(rows.map((r) => r.seedHint).sort((x, y) => x - y), [3, 40, 400, 4000]);
  const directory = mkdtempSync(join(tmpdir(), 'gm-warm-test-'));
  try {
    const caps = { ...capabilities, hevc: true, hdr: true };
    const order = (quality) => prioritize(rows, { ...body, quality, capabilities: caps },
      new Health(directory), null, new Set(), 4).map((r) => r.infoHash[0]);
    // Three seeders lose to four hundred, even on a remux with HDR.
    assert.deepEqual(order('4k'), ['b', 'c', 'a']);
    // Auto still leads with 4K. Four thousand seeders do not lift 1080p above it.
    assert.deepEqual(order('auto').filter((letter) => letter !== 'd'), ['b', 'c', 'a']);
    assert.equal(order('auto')[0], 'b');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Openings of titles never played make room for the next one, watched copies stay', media_only, async (t) => {
  const directory = temp(t);
  const data = await sample({ duration: 28, tracks: ['eng'], ac3: false });
  const later = { id: 'imdb-tt9999999902', imdbId: 'tt9999999902', type: 'movie', title: 'Later', year: 2022 };
  const third = { id: 'imdb-tt9999999903', imdbId: 'tt9999999903', type: 'movie', title: 'Third', year: 2023 };
  const origin = createServer((req, res) => {
    const [start, end] = req.headers.range.slice(6).split('-').map(Number);
    res.writeHead(206, { 'Content-Range': 'bytes ' + start + '-' + end + '/' + data.length });
    res.end(data.subarray(start, end + 1));
  });
  origin.listen(0, '127.0.0.1');
  await once(origin, 'listening');
  t.after(() => origin.close());
  const names = { a: 'Sooner.2021', b: 'Later.2022', c: 'Third.2023' };
  class Engine {
    async open(input, signal, ready) {
      ready();
      const letter = Object.keys(names).find((l) => JSON.stringify(input).toLowerCase().includes(l.repeat(40)));
      return [{ id: 1, path: names[letter] + '.1080p.mkv', length: data.length }];
    }
    stream() {
      return { url: 'http://127.0.0.1:' + origin.address().port };
    }
    async status() {
      return { peers: 3, speed: 4e6 };
    }
    async stop() {}
  }
  const watched = [];
  const player = broker(
    {
      sources: [
        source,
        { id: later.id, label: '1080p English', infoHash: 'b'.repeat(40) },
        { id: third.id, label: '1080p English', infoHash: 'c'.repeat(40) },
      ],
    },
    { ...db, catalog: () => [film, later, third], items: () => watched },
    {
      directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
      // Room for two of these clips, not three.
      cacheOptions: { quotaBytes: Math.ceil(data.length * 2.5), reserveBytes: 0, blockBytes: 256 * 1024 },
    },
  );
  t.after(() => player.close());
  const held = async () => (await player.api('cache')).items.filter((item) => item.bytes).map((item) => item.id).sort();
  const look = async (id) => {
    assert.deepEqual(await player.api('warm', { id, capabilities, request }), { warming: true });
    await until(async () => (await player.api('cache', { action: 'hint', id })).item?.complete);
    await player.api('cancel', { request });
    await until(() => !player.busy);
  };
  await look(film.id);
  await look(later.id);
  assert.deepEqual(await held(), [film.id, later.id]);
  // The second title has since been watched. Only the first is given up.
  watched.push({ id: later.id });
  await look(third.id);
  assert.deepEqual(await held(), [later.id, third.id]);
});
