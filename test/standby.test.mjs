/* While one attempt races or waits for its first bytes, the next shortlist
   fetches its file lists in a second engine. These tests drive the broker
   with engine doubles: no network, generated media only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { sample } from './seed.mjs';
import { broker } from '../server/broker.mjs';
import { Health } from '../server/health.mjs';

const film = { id: 'imdb-tt9999999901', imdbId: 'tt9999999901', type: 'movie', title: 'Later', year: 2020 };
const capabilities = { h264: true, uhd: true };
const body = { id: film.id, quality: 'auto', capabilities };
const db = {
  catalog: () => [film],
  progress: () => null,
  items: () => [],
  snapshot: () => ({ entries: { [film.id]: { value: { watchlist: true }, revision: 1 } } }),
};
const sources = (letters) => ({
  sources: [...letters].map((letter) => ({ id: film.id, label: '4k English', infoHash: letter.repeat(40) })),
});
function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-standby-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 4 }));
  return directory;
}
// Every engine the broker makes, with what it raced, when, and whether it was stopped.
function engines(race, stream) {
  const made = [];
  class Engine {
    constructor() {
      this.stopped = false;
      made.push(this);
    }
    async openMany(rows, signal, ready, accept, ms) {
      Object.assign(this, { rows: rows.map((row) => row.hash[0]).join(''), ms, at: performance.now() });
      ready();
      try {
        return await race(this, rows, signal, accept);
      } finally {
        this.done = performance.now();
      }
    }
    stream() {
      return stream(this);
    }
    async status() {
      return { peers: 1, speed: 1 };
    }
    async stop() {
      this.stopped = true;
    }
  }
  return { Engine, made };
}
const nobody = (ms) => async (engine, rows, signal) => {
  await delay(ms, undefined, { signal });
  return { index: null, pending: [], rejected: rows.map((_, index) => ({ index, code: 'METADATA' })) };
};
const events = (directory, name) => new Health(directory).log.filter((row) => row.event === name);

test('The next shortlist races in a second engine and is taken over without a new race', async (t) => {
  const directory = temp(t);
  const { Engine, made } = engines(nobody(400));
  const player = broker(sources('abcdef12345678'), db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  await assert.rejects(player.api('play', body), { code: 'METADATA' });
  // First pass: three shortlists, each raced exactly once. The second ran beside the first.
  assert.deepEqual(made.slice(0, 3).map((engine) => [engine.rows, engine.ms]), [
    ['abcdef', 20000], ['123456', 20000], ['78', 20000],
  ]);
  assert.ok(made[1].at < made[0].done, 'the standby race began while the first was still running');
  // Then the one longer pass, as before, in a single engine.
  assert.equal(made.length, 4);
  assert.equal(made[3].ms, 40000);
  assert.equal(events(directory, 'standby').length, 2);
  assert.deepEqual(events(directory, 'adopted').map((row) => row.batch), [6, 2]);
  assert.equal(events(directory, 'failed').length, 14 + made[3].rows.length);
  await delay(20);
  assert.ok(made.every((engine) => engine.stopped));
  assert.equal(player.busy, false);
});

test('A background preparation keeps to one engine', async (t) => {
  const directory = temp(t);
  const { Engine, made } = engines(nobody(60));
  const player = broker(sources('abcdef12345678'), db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  await assert.rejects(player.api('prepare', body), { code: 'METADATA' });
  assert.ok(made.length >= 3);
  for (let n = 1; n < made.length; n++) assert.ok(made[n].at >= made[n - 1].done);
  assert.equal(events(directory, 'standby').length, 0);
});

test('Cancelling a search stops the standby engine too', async (t) => {
  const directory = temp(t);
  const { Engine, made } = engines((engine, rows, signal) => delay(60000, undefined, { signal }));
  const player = broker(sources('abcdef12345678'), db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  const cancel = new AbortController();
  const playing = player.api('play', body, cancel.signal);
  await delay(80);
  assert.deepEqual(made.map((engine) => engine.rows), ['abcdef', '123456']);
  cancel.abort();
  await assert.rejects(playing);
  await delay(20);
  assert.ok(made.every((engine) => engine.stopped));
  assert.equal(made.length, 2);
});

// A generated clip behind three addresses: one plays, one is refused at once, one never answers.
async function clip(t) {
  const data = await sample({ duration: 12, tracks: ['eng'], ac3: false });
  const served = [], early = [];
  const origin = createServer((req, res) => {
    served.push(req.url);
    if (req.url === '/hang') return;
    if (req.headers.range === 'bytes=0-65535') early.push(req.url);
    if (req.url !== '/good') return res.writeHead(404).end();
    const [first, last] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const end = last === '' ? data.length - 1 : Math.min(+last, data.length - 1);
    res.writeHead(206, {
      'Content-Length': end - first + 1,
      'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + +first + '-' + end + '/' + data.length,
    });
    res.end(data.subarray(+first, end + 1));
  });
  origin.listen(0, '127.0.0.1');
  await once(origin, 'listening');
  t.after(() => {
    origin.closeAllConnections();
    origin.close();
  });
  return {
    served, early,
    file: { id: 1, path: 'Later.2020.1080p.mkv', length: data.length },
    url: (path) => ({ url: 'http://127.0.0.1:' + origin.address().port + path }),
  };
}
// A race that the first release of the shortlist wins, for shortlists that begin with one of `letters`.
const winners = (letters, file) => async (engine, rows, signal) => {
  if (!letters.includes(engine.rows[0])) return delay(60000, undefined, { signal });
  await delay(engine.rows[0] === 'a' ? 5 : 40, undefined, { signal });
  return { index: 0, files: [file], rejected: [], pending: rows.slice(1).map((_, n) => n + 1) };
};
const media = { skip: process.platform !== 'win32' && process.env.GM_MEDIA_TEST !== '1' && 'Windows FFmpeg host only', timeout: 60000 };

test('When the winner of a race cannot deliver, the race in the second engine is taken over and plays', media, async (t) => {
  const directory = temp(t);
  const { served, early, file, url } = await clip(t);
  // Two shortlists answer: the first six, and the next six in the second engine.
  const { Engine, made } = engines(winners('a1', file), (engine) => url(engine.rows[0] === '1' ? '/good' : '/dead'));
  const player = broker(sources('abcdef123456'), db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  const { session } = await player.api('play', body, AbortSignal.timeout(45000));
  assert.ok(session);
  // The second engine was racing releases like the ones that lost the first
  // race, so it was left to go on instead of starting over.
  assert.deepEqual(made.slice(0, 2).map((engine) => engine.rows), ['abcdef', '123456']);
  assert.equal(player.active.engine, made[1]);
  assert.deepEqual(events(directory, 'adopted').map((row) => row.batch), [6]);
  assert.equal(events(directory, 'failed').length, 1);
  assert.ok(served.includes('/dead') && served.includes('/good'));
  // Only the standby winner was asked for a first block ahead of its turn.
  assert.deepEqual(early, ['/good']);
  // Only that winner moved up. The releases that lost the first race are
  // next again, ahead of the ones that lost the second.
  await delay(30);
  assert.equal(made.length, 3);
  assert.ok(made[2].rows.startsWith('bcdef'), made[2].rows);
  assert.deepEqual(made.filter((engine) => !engine.stopped), [made[1]]);
  await player.api('stop', { session });
});

test('A release that delivers goes ahead of a like one that stays silent', media, async (t) => {
  const directory = temp(t);
  const { file, url } = await clip(t);
  const { Engine, made } = engines(winners('a1', file), (engine) => url(engine.rows[0] === '1' ? '/good' : '/hang'));
  const player = broker(sources('abcdef123456'), db, {
    directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine,
  });
  t.after(() => player.close());
  const started = performance.now();
  const seen = new Set();
  const poll = setInterval(() => player.api('activity').then((task) => seen.add(task.next), () => {}), 50);
  t.after(() => clearInterval(poll));
  const { session } = await player.api('play', body, AbortSignal.timeout(45000));
  clearInterval(poll);
  // Well inside the 9.5 seconds a silent release is otherwise given.
  assert.ok(performance.now() - started < 8000, 'took ' + Math.round(performance.now() - started) + ' ms');
  assert.equal(player.active.engine, made[1]);
  assert.equal(events(directory, 'overtaken').length, 1);
  assert.deepEqual(events(directory, 'failed').map((row) => row.code), ['DELIVERY']);
  // The silent release was only overtaken. It is not remembered as dead.
  assert.equal(new Health(directory).lookup({ infoHash: 'a'.repeat(40), key: undefined }, capabilities)?.code, undefined);
  // The status line could say what the second engine had found.
  assert.ok(seen.has('ready'), [...seen].join());
  await player.api('stop', { session });
});

test('A lesser release that delivers does not go ahead', media, async (t) => {
  const directory = temp(t);
  const { file, url } = await clip(t);
  // The second engine's shortlist answers and delivers, but it has no English
  // track, behind releases that have one. The race of those stays silent.
  const { Engine, made } = engines(winners('a1', file), (engine) => url(engine.rows[0] === '1' ? '/good' : '/hang'));
  const mixed = {
    sources: [...'abcdef123456'].map((letter) => ({
      id: film.id, label: /\d/.test(letter) ? '4k' : '4k English', infoHash: letter.repeat(40),
    })),
  };
  const player = broker(mixed, db, { directory, cacheDirectory: join(directory, 'cache'), EngineClass: Engine });
  t.after(() => player.close());
  await assert.rejects(player.api('play', body, AbortSignal.timeout(3500)));
  await delay(30);
  assert.deepEqual(made.map((engine) => engine.rows), ['abcdef', '123456', 'bcdef1']);
  assert.equal(events(directory, 'overtaken').length, 0);
  assert.ok(made.every((engine) => engine.stopped));
});
