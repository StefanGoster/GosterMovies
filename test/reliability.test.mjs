import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as wait } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { prioritize } from '../server/broker.mjs';
import { Timelines } from '../server/resume.mjs';
import { Health } from '../server/health.mjs';
import { following } from '../server/auto-downloads.mjs';
import { library } from '../server/library.mjs';
import { sample, seed } from './seed.mjs';

const episode = { id: 'breaking-bad-2008-series', season: 1, episode: 2 };
const caps = { h264: true };
const request = { ...episode, capabilities: caps, quality: 'auto' };
const hostTest = {
  skip: process.platform !== 'win32' && process.env.GM_MEDIA_TEST !== '1' && 'Run on the Windows FFmpeg host',
  timeout: 40_000,
};

function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-reliability-'));
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 3 }));
  return directory;
}
async function launch(t, directory, config, testing = {}) {
  const host = await startHost({ directory, port: 0, config, testing });
  t.after(() => host.close());
  const page = await fetch(host.origin);
  const cookie = page.headers.get('set-cookie').split(';')[0];
  await page.arrayBuffer();
  async function api(path, body, expected = 200) {
    const response = await fetch(host.origin + '/api/' + path, {
      headers: {
        Cookie: cookie,
        Origin: host.origin,
        'X-GosterMovies': '1',
        'Content-Type': 'application/json',
      },
      method: body ? 'POST' : 'GET',
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    assert.equal(response.status, expected, path + ': ' + data.message);
    return data;
  }
  async function read(path) {
    const response = await fetch(host.origin + path, {
      headers: { Cookie: cookie },
      signal: AbortSignal.timeout(12000),
    });
    assert.equal(response.status, 200);
    return Buffer.from(await response.arrayBuffer());
  }
  return { host, api, read };
}
let fixture;
async function source(t, paths) {
  const video = await (fixture ??= sample({ duration: 36 }));
  const state = { delay: 0, requests: [], ranges: [], etag: '"v1"', offline: false };
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0];
    state.requests.push(path);
    state.ranges.push(req.headers.range);
    if (state.offline || path === '/gone') return res.writeHead(404).end();
    if (state.delay) await wait(state.delay);
    const body = path === '/bad' ? Buffer.alloc(256) : video;
    const [start, end] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const lo = Number(start),
      hi = end ? Math.min(Number(end), body.length - 1) : body.length - 1;
    if (path === '/stall' && hi > 0) return;
    if (lo >= body.length) return res.writeHead(416).end();
    res.writeHead(206, {
      'Accept-Ranges': 'bytes',
      'Content-Length': hi - lo + 1,
      'Content-Range': 'bytes ' + lo + '-' + hi + '/' + body.length,
      ETag: state.etag,
    });
    if (path === '/edition' && hi === body.length - 1) {
      const changed = Buffer.from(body.subarray(lo, hi + 1));
      changed[changed.length - 1] ^= 1;
      res.end(changed);
    } else res.end(body.subarray(lo, hi + 1));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address();
  const base = 'http://127.0.0.1:' + port;
  // A range sent by the first host may still be queued on a loopback
  // socket after that host closes. Keep the exact same source identity,
  // but give the restarted host a listener with no previous connections.
  async function reopenSource() {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
    assert.equal(server.address().port, port);
  }
  const config = {
    localOrigins: [base],
    playback: { attemptMs: 2200, budgetMs: 12000 },
    sources: paths.map((path, i) => ({
      ...episode,
      label: (i === 0 ? 'BluRay English ' : '') + '1080p ' + i,
      url: base + path + '?opaque=synthetic',
    })),
  };
  return { config, video, state, reopenSource };
}
async function until(fn, timeout = 8000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = await fn();
    if (value) return value;
    await wait(25);
  }
  assert.fail('Timed out waiting for the host to reach a stable state');
}

test(
  'A stalled first transfer is retired once. A distinct 1080p source plays and resumes after Stop',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const { config, state } = await source(t, ['/stall', '/stall', '/ok']);
    const { host, api, read } = await launch(t, directory, config);
    const before = await api('archive');
    const play = await api('play', request);
    assert.equal(play.sources.length, 2);
    assert.equal(play.excluded.length, 1);
    assert.notEqual(play.key, play.excluded[0]);
    assert.equal(play.height, 1080);
    assert.equal(play.selectedAudio, 2);
    assert.equal(play.transport, 'bridge');
    assert.match((await read(play.url)).toString(), /#EXTM3U/);
    assert.ok((await read(play.url.replace('index.m3u8', '0.ts'))).length > 4096);
    const { session } = play;
    for (const event of ['first', 'first', 'seek', 'sustained'])
      await api('event', { session, event, startMs: 1250, buffer: 8 });
    const running = host.player.active;
    await api('stop', { session, position: 4, revision: play.revision });
    assert.equal(host.player.busy, false);
    assert.equal(running.workers.size, 0);
    assert.equal(running.gateway.listening, false);
    const checks = new Health(directory);
    assert.equal(checks.get(play.excluded[0], caps).code, 'DELIVERY');
    assert.equal(checks.get(play.key, caps).starts, 1);
    assert.equal(checks.get(play.key, caps).sustained, 1);
    assert.equal(checks.log.filter((r) => r.event === 'attempt').length, 2);
    assert.doesNotMatch(JSON.stringify(checks), /opaque=synthetic|127\.0\.0\.1/);
    const requests = state.requests.filter((p) => p === '/stall').length;
    const continued = await api('play', request);
    assert.equal(continued.position, 4);
    assert.equal(continued.resume, 'exact');
    assert.equal(state.requests.filter((p) => p === '/stall').length, requests);
    await api('stop', { session: continued.session });
    const { items } = await api('progress');
    assert.equal(items.length, 1);
    assert.equal(items[0].episode, 2);
    assert.equal(items[0].position, 4);
    assert.ok(!('sample' in items[0]) && !('identity' in items[0]));
    assert.deepEqual((await api('archive')).entries, before.entries);
  },
);

test(
  'All transfers fail with distinct stages. No episode progress or archive edits are recorded',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const { config } = await source(t, ['/gone', '/bad']);
    const { host, api } = await launch(t, directory, config);
    const before = await api('archive');
    const failed = await api('play', request, 422);
    assert.equal(failed.code, 'PROBE');
    assert.equal(host.player.busy, false);
    const checks = new Health(directory);
    const failures = checks.log.filter((r) => r.event === 'failed');
    assert.deepEqual(
      failures.map((r) => r.code),
      ['DELIVERY', 'PROBE'],
    );
    assert.ok(failures.every((r) => r.workers === 0));
    const missing = await api('play', { ...request, episode: 3 }, 422);
    assert.equal(missing.code, 'EMPTY');
    const conflict = await api('play', { ...request, imdb: 'tt0000001' }, 422);
    assert.equal(conflict.code, 'IDENTITY');
    assert.deepEqual(await api('progress'), { items: [] });
    assert.deepEqual(await api('archive'), before);
  },
);

test(
  'Cancellation during torrent metadata releases the peer session before any next attempt',
  { timeout: 10000 },
  async (t) => {
    const directory = temp(t);
    const started = Promise.withResolvers();
    let opened = 0,
      stopped = 0;
    class WaitingEngine {
      async open(input, signal, stage) {
        opened++;
        stage();
        started.resolve();
        await once(signal, 'abort');
        signal.throwIfAborted();
      }
      async stop() {
        stopped++;
      }
    }
    const config = {
      sources: ['1', '2'].map((n) => ({ ...episode, label: '1080p', infoHash: n.repeat(40) })),
    };
    const { host, api } = await launch(t, directory, config, { EngineClass: WaitingEngine });
    const opening = api('play', { ...request, request: 'one' }, 422);
    await started.promise;
    assert.match((await api('activity')).stage, /file list/i);
    await api('cancel', { request: 'unrelated' });
    assert.equal(stopped, 0);
    await api('cancel', { request: 'one' });
    assert.equal((await opening).code, 'CANCEL');
    assert.equal(host.player.busy, false);
    assert.equal(stopped, 1);
    assert.equal(opened, 1);
    assert.deepEqual(new Health(directory).rows, {});
    assert.deepEqual(await api('progress'), { items: [] });
  },
);

test(
  'Cancel Prepare, restart the host twice, and seek the exact episode offline without losing progress',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const { config, video, state } = await source(t, ['/cached']);
    const testing = { cacheOptions: { blockBytes: 512 * 1024, quotaBytes: video.length + 1 } };
    config.playback.attemptMs = 10000;
    state.delay = 22;
    const first = await launch(t, directory, config, testing);
    await first.api('prepare', { ...request, request: 'buffer-first' });
    const filling = await first.api('cache');
    assert.deepEqual(filling.job, { request: 'buffer-first', status: 'working' });
    assert.equal(filling.preparation.episode, 2);
    assert.ok(filling.items[0].pinned);
    assert.ok(filling.used > 0 && filling.used < video.length);
    const pinned = await first.api('cache', { action: 'clear' });
    assert.ok(pinned.used >= filling.used);
    assert.match(pinned.warning, /protected/);
    const stopped = await first.api('cache', { action: 'cancel' });
    assert.deepEqual(stopped.job, { request: 'buffer-first', status: 'cancelled' });
    assert.equal(stopped.preparation, null);
    assert.equal(stopped.reserved, 0);
    assert.ok(!stopped.items[0].pinned);
    assert.ok(stopped.used > 0 && stopped.used < video.length);
    assert.equal(first.host.player.busy, false);
    assert.deepEqual(await first.api('progress'), { items: [] });
    await first.host.close();
    state.delay = 0;
    const second = await launch(t, directory, config, testing);
    assert.equal((await second.api('cache')).used, stopped.used);
    await second.api('prepare', { ...request, request: 'buffer-next' });
    await until(() => !second.host.player.busy);
    const complete = await second.api('cache');
    assert.deepEqual(complete.job, { request: 'buffer-next', status: 'ready' });
    assert.equal(complete.used, video.length);
    assert.equal(complete.items[0].complete, true);
    assert.equal(complete.available, 1);
    const played = await second.api('play', request);
    await second.api('stop', { session: played.session, revision: played.revision, position: 16 });
    await second.host.close();
    state.offline = true;
    const count = state.requests.length;
    const third = await launch(t, directory, {}, testing);
    const local = await third.api('play', request);
    assert.equal(local.key, played.key);
    assert.equal(local.position, 16);
    assert.equal(local.resume, 'exact');
    assert.equal(third.host.player.active.cache.status().networkBytes, 0);
    assert.ok((await third.read(local.url.replace('index.m3u8', '2.ts'))).length > 4096);
    await third.api('stop', { session: local.session });
    assert.equal(state.requests.length, count);
    const saved = await third.api('progress');
    assert.equal(saved.items[0].position, 16);
    assert.equal((await third.api('cache', { action: 'clear' })).used, 0);
    assert.deepEqual(await third.api('progress'), saved);
  },
);

test(
  'An empty general index automatically finds the highest ranked RuTracker match and plays the exact episode',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const video = await (fixture ??= sample({ duration: 36 }));
    const peer = await seed({ 'Breaking.Bad.S01E02.1080p.mkv': video }, { metadata: true });
    t.after(() => peer.close());
    const baseUrl = 'https://torrentio.strem.fun';
    const nativeFetch = globalThis.fetch;
    const calls = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (new URL(url).origin !== baseUrl) return nativeFetch(url, options);
      calls.push(url.pathname);
      return Response.json({
        streams: url.pathname.includes('providers=rutracker')
          ? [
              {
                infoHash: 'a'.repeat(40),
                name: '720p',
                title: 'Breaking.Bad.S01E02\n👤 400 ⚙️ RuTracker\nEnglish',
              },
              { infoHash: 'b'.repeat(40), name: '1080p', title: 'Breaking.Bad.S01E03\n👤 99 ⚙️ RuTracker' },
              {
                infoHash: peer.hash,
                name: '1080p',
                title: 'Breaking.Bad.S01E02\n👤 12 ⚙️ RuTracker\nEnglish',
              },
            ]
          : [],
      });
    });
    const { api, host, read } = await launch(
      t,
      directory,
      { addons: [{ name: 'Torrentio', baseUrl }] },
      {
        fixtures: new Map(),
        engineOptions: { trackers: [peer.announce] },
      },
    );
    const result = await api('play', request);
    assert.equal(calls.length, 2);
    assert.equal(calls[1], '/providers=rutracker/stream/series/tt0903747:1:2.json');
    assert.equal(result.quality, '1080p');
    assert.equal(result.selectedAudio, 2);
    assert.equal(host.player.active.indexer, 'RuTracker');
    assert.equal(host.player.active.media.episode, 2);
    assert.match((await read(result.url)).toString(), /#EXTM3U/);
    await api('stop', { session: result.session });
    assert.equal(host.player.busy, false);
  },
);

test('Episode advance crosses a verified season boundary, skips no gaps and stops at the finale', async () => {
  const guide = async () => ({
    episodes: [
      { season: 1, episode: 2 },
      { season: 2, episode: 1 },
    ],
  });
  const signal = new AbortController().signal;
  const next = await following(episode, guide, signal);
  assert.deepEqual(next, { ...episode, season: 2, episode: 1 });
  assert.ok(!(await following(next, guide, signal)));
  assert.ok(
    !(await following(episode, async () => ({ episodes: [episode, { season: 1, episode: 4 }] }), signal)),
  );
  assert.deepEqual(await following(episode, null, signal), { ...episode, episode: 3 });
});

test('A live episode can prefetch its verified successor across seasons with no watchlist loop', hostTest, async (t) => {
  const { config, state, video } = await source(t, ['/current', '/next', '/wrong', '/saved']);
  const next = { id: episode.id, season: 2, episode: 1 };
  Object.assign(config.sources[1], next);
  config.sources[2].episode++;
  const film = { id: 'insomnia-2002' };
  config.sources[3] = { ...film, url: config.localOrigins[0] + '/saved', label: '1080p' };
  const calls = [];
  const { host, api } = await launch(t, temp(t), config, {
    catalogSearch: async (query) => {
      calls.push(query);
      return { episodes: [episode, next] };
    },
  });
  const before = await api('archive', {
    entries: [{ ...film, revision: 0, watchlist: true, status: 'unmarked', rating: null }],
  });
  await api('prepare', request);
  await until(() => !host.player.busy);
  const { session } = await api('play', request);
  await api('next-episode', { session: 'expired', prefetch: true }, 422);
  assert.equal(calls.length, 0);
  // The browser's proposed identity cannot cause a different episode or title to be downloaded.
  const hint = await api('next-episode', { session, id: film.id, episode: 3, prefetch: true });
  assert.deepEqual(hint.next, { ...next, complete: false, watched: false, preparing: false, bytes: 0, total: 0 });
  assert.equal((await api('cache')).preparation, null, 'first frame required');
  await api('event', { session, event: 'first' });
  await api('heartbeat', { session, buffer: 14 });
  await until(async () => (await api('next-episode', { session })).next.complete);
  assert.deepEqual(calls, [{ type: 'series', imdbId: 'tt0903747', guide: true }]);
  const ready = (await api('next-episode', { session })).next;
  assert.equal(ready.bytes, video.length);
  const heartbeat = await api('heartbeat', { session, buffer: 14 });
  assert.deepEqual(heartbeat.next, ready);
  assert.doesNotMatch(JSON.stringify(ready), /opaque|127\.0|identity|key|url/);
  assert.equal((await api('cache')).downloadMode, 'prepare');
  assert.deepEqual([...new Set(state.requests)], ['/current', '/next']);
  assert.deepEqual((await api('archive')).entries, before.entries);
  assert.deepEqual(await api('progress'), { items: [] });
  await api('stop', { session, position: 36, revision: 0 });
  assert.equal(host.player.busy, false);
  await api('next-episode', { session }, 422);
  state.offline = true;
  const count = state.requests.length;
  const play = await api('play', { ...request, ...next });
  assert.equal(state.requests.length, count);
  assert.deepEqual(await api('next-episode', { session: play.session, prefetch: true }), { next: null });
  await api('stop', { session: play.session, position: 35.95, revision: 0 });
  const again = await api('play', request);
  assert.equal((await api('next-episode', { session: again.session })).next.watched, true);
  await api('stop', { session: again.session });
});

test('Scoped next-episode prefetch yields to a low buffer, opt-out and Stop while preserving bytes', hostTest, async (t) => {
  const { config, state } = await source(t, ['/current', '/next']);
  config.sources[1].episode++;
  config.playback.attemptMs = 12000;
  const { host, api } = await launch(t, temp(t), config, {
    cacheOptions: { blockBytes: 512 * 1024 },
    catalogSearch: async () => { throw Error('Offline guide'); },
  });
  const { session } = await api('play', request);
  await api('event', { session, event: 'first' });
  const prefix = (await api('cache')).items[0];
  assert.equal(prefix.complete, false);
  const hint = await api('next-episode', { session, prefetch: true });
  assert.equal(hint.next.episode, 3, 'same-season verified local source works offline');
  await api('heartbeat', { session, buffer: 2 });
  assert.ok(!state.requests.includes('/next'));
  state.delay = 40;
  // Hold the synthetic link's delivery measurement steady to vary only
  // the foreground buffer while real media blocks cross the test host.
  const lease = host.player.active.cache;
  const measured = lease.status.bind(lease);
  t.mock.method(lease, 'status', () => ({ ...measured(), mbps: 500, runway: 25 }));
  const warm = async () => {
    await api('heartbeat', { session, buffer: 17 });
    await until(async () => (await api('cache')).preparation?.bytes > 0);
  };
  const retained = async () => {
    // A low-buffer heartbeat clears the preparation before the last cache
    // write settles. Check both conditions in the same status snapshot.
    const copy = await until(async () => {
      const { preparation, items } = await api('cache');
      const item = items.find((row) => row.episode === 3);
      return !preparation && item && !item.pinned ? item : null;
    });
    assert.ok(copy.bytes > 0 && !copy.pinned && !copy.complete);
    return copy;
  };
  await warm();
  await api('heartbeat', { session, buffer: 1 });
  const first = await retained();
  await warm();
  await api('next-episode', { session, prefetch: false });
  assert.equal((await retained()).key, first.key);
  const stopped = state.requests.length;
  await api('heartbeat', { session, paused: true });
  await wait(150);
  assert.equal(state.requests.length, stopped);
  await api('next-episode', { session, prefetch: true });
  await warm();
  await api('stop', { session });
  const last = await retained();
  assert.equal(last.key, first.key);
  assert.ok(last.bytes >= first.bytes);
  assert.equal(host.player.busy, false);
  assert.deepEqual(await api('progress'), { items: [] });
});

test('Always sync renews next from remote playback heartbeats without a PC tab', hostTest, async (t) => {
  const { config, state } = await source(t, ['/current', '/next']);
  config.sources[1].episode++;
  const { host, api } = await launch(t, temp(t), config);
  await api('prepare', request);
  await until(() => !host.player.busy);
  await api('cache', { action: 'downloads', mode: 'saved' });
  const { session } = await api('play', request);
  await api('event', { session, event: 'first' });
  await api('next-episode', { session, prefetch: false });
  await api('heartbeat', { session, buffer: 16 });
  await until(async () => (await api('next-episode', { session })).next.complete);
  assert.deepEqual([...new Set(state.requests)], ['/current', '/next']);
  await api('stop', { session });
  assert.equal(host.player.busy, false);
});

test('While watching downloads the active episode before its successor, including on pause', hostTest, async (t) => {
  const { config, state } = await source(t, ['/current', '/next']);
  config.sources[1].episode++;
  config.playback.attemptMs = 12000;
  const { host, api } = await launch(t, temp(t), config, { cacheOptions: { blockBytes: 524288 } });
  await api('cache', { action: 'downloads', mode: 'current' });
  const { session } = await api('play', { ...request, prefetch: true });
  await api('event', { session, event: 'first' });
  await api('next-episode', { session, prefetch: true });
  const lease = host.player.active.cache;
  assert.equal(lease.status().complete, false);
  await api('heartbeat', { session, paused: true, buffer: 35 });
  assert.ok(!state.requests.includes('/next'));
  await until(() => lease.status().complete, 15000);
  await api('heartbeat', { session, paused: true });
  await until(() => state.requests.includes('/next'));
  assert.equal(host.player.active.session, session);
  await api('stop', { session });
});

test('Real loopback TorrServer plays one episode and caches its successor for offline handoff', hostTest, async (t) => {
  const video = await (fixture ??= sample({ duration: 36 }));
  const peers = [];
  t.after(() => peers.forEach((peer) => peer.close()));
  for (const n of [2, 3]) peers.push(await seed({ ['Breaking.Bad.S01E0' + n + '.1080p.mkv']: video }));
  const config = {
    sources: peers.map((peer, i) => ({
      ...episode, episode: 2 + i, infoHash: peer.hash, label: '1080p English',
    })),
  };
  const { api, host, read } = await launch(t, temp(t), config, {
    fixtures: new Map(peers.map((peer) => [peer.hash, peer.torrent])),
  });
  const { session, transport, url } = await api('play', { ...request, prefetch: true });
  assert.equal(transport, 'bridge');
  const segment = (path) => path.replace('index.m3u8', '0.ts');
  assert.ok((await read(segment(url))).length > 4096);
  await api('event', { session, event: 'first' });
  await api('next-episode', { session, prefetch: true });
  await api('heartbeat', { session, paused: true });
  await until(async () => (await api('next-episode', { session })).next.complete, 15000);
  assert.equal(host.player.active.session, session);
  assert.ok(peers.every((peer) => peer.stats().sent > 0));
  assert.deepEqual(await api('progress'), { items: [] });
  await api('stop', { session });
  peers.splice(0).forEach((peer) => peer.close());
  const next = await api('play', { ...request, episode: 3 });
  assert.ok((await read(segment(next.url))).length > 4096);
  assert.equal(host.player.active.cache.status().networkBytes, 0);
  await api('stop', { session: next.session });
  assert.equal(host.player.busy, false);
});

test('The verified guide blocks gaps, future episodes and an unverified season jump', async () => {
  const signal = new AbortController().signal;
  const rollover = { season: 2, episode: 1 };
  const missing = { season: 1, episode: 3 };
  const assumeLocal = () => true;
  for (const guide of [
    { episodes: [episode, rollover], upcoming: [missing] },
    { episodes: [missing, rollover] },
    { episodes: [episode], upcoming: [rollover] },
    { episodes: [episode, { season: 1, episode: 4 }, rollover] },
    { episodes: [episode, { season: 3, episode: 1 }] },
  ]) assert.ok(!(await following(episode, async () => guide, signal, assumeLocal)));
  assert.ok(!(await following(episode, undefined, signal, () => false)));
  assert.ok(!(await following({ ...episode, season: 0 }, undefined, signal, assumeLocal)));
});

test(
  'Always sync prepares only the immediate next episode during cached playback and safely retires watched media',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const { config, video, state } = await source(t, ['/current']);
    config.sources.push(
      ...[3, 4].map((n) => ({
        ...episode,
        episode: n,
        url: config.localOrigins[0] + '/' + n,
        label: '1080p English',
      })),
    );
    const { api, host } = await launch(t, directory, config);
    const pulse = () => api('sync-downloads', { request: 'watchlist-test', capabilities: caps });
    assert.equal((await api('cache')).downloadMode, 'prepare');
    await api('prepare', { ...request, background: true });
    await until(() => !host.player.busy);
    const first = await api('play', request);
    await api('event', { session: first.session, event: 'first' });
    await pulse();
    assert.deepEqual([...new Set(state.requests)], ['/current']);
    await api('cache', { action: 'downloads', mode: 'saved' });
    await pulse();
    await until(async () => (await api('cache')).items.some((i) => i.episode === 3 && i.complete));
    assert.equal(host.player.active.session, first.session);
    assert.deepEqual((await api('progress')).items, []);
    await pulse();
    assert.deepEqual([...new Set(state.requests)], ['/current', '/3']);
    assert.equal((await api('cache')).used, video.length * 2);
    await api('stop', { session: first.session, position: 35.95, revision: 0 });
    const prior = await api('progress');
    const next = await api('play', { ...request, episode: 3 });
    assert.equal((await api('cache')).items.length, 2);
    await api('event', { session: next.session, event: 'first' });
    assert.deepEqual(
      (await api('cache')).items.map((i) => i.episode),
      [3],
    );
    assert.deepEqual(await api('progress'), prior);
    await api('stop', { session: next.session });
  },
);

test(
  'Play preempts Saved for Later, and cancelling sync leaves a resumable part and the archive intact',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const { config, state } = await source(t, ['/current']);
    const film = { id: 'insomnia-2002' };
    config.sources.push({ ...film, url: config.localOrigins[0] + '/movie', label: '1080p' });
    const { host, api } = await launch(t, directory, config, { cacheOptions: { blockBytes: 512 * 1024 } });
    const before = await api('archive', {
      entries: [{ ...film, revision: 0, watchlist: true, status: 'unmarked', rating: null }],
    });
    await api('cache', { action: 'downloads', mode: 'saved' });
    state.delay = 35;
    const body = { request: 'saved-fixture-1', capabilities: caps };
    await api('sync-downloads', body);
    assert.equal((await api('cache')).preparation.saved, true);
    const play = await api('play', request);
    await api('sync-downloads', body);
    assert.equal(host.player.active.session, play.session);
    assert.equal((await api('cache')).preparation, null);
    await api('stop', { session: play.session });
    await api('sync-downloads', body);
    assert.equal((await api('cache')).preparation.id, film.id);
    const result = await api('cache', { action: 'cancel' });
    assert.equal(result.downloadMode, 'prepare');
    assert.equal(host.player.busy, false);
    assert.ok(result.items.some((i) => i.id === film.id && i.bytes > 0 && !i.complete && !i.pinned));
    assert.deepEqual((await api('archive')).entries, before.entries);
    assert.deepEqual((await api('progress')).items, []);
  },
);

test('Play joins the first provider check and alternatives stay available on demand', hostTest, async (t) => {
  const directory = temp(t);
  const { config, state } = await source(t, ['/chosen']);
  state.delay = 30;
  config.playback.attemptMs = 12000;
  const baseUrl = 'https://torrentio.strem.fun';
  config.addons = [{ name: 'Torrentio', baseUrl }];
  const nativeFetch = globalThis.fetch;
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (new URL(url).origin !== baseUrl) return nativeFetch(url, options);
    calls++;
    return Response.json({ streams: [] });
  });
  const { api, host } = await launch(t, directory, config, { cacheOptions: { blockBytes: 524288 } });
  const preparing = api('prepare', { ...request, background: true, request: 'phone' });
  await until(async () => (await api('cache')).preparation?.selecting);
  const [job, play] = await Promise.all([preparing, api('play', { ...request, request: 'tablet' })]);
  assert.notEqual(play.session, job.session);
  assert.equal(play.moreSources, true);
  assert.equal(calls, 1);
  assert.equal(state.ranges.filter((range) => range === 'bytes=0-0').length, 1);
  assert.ok((await api('discover', request)).sources.some((row) => row.key === play.key));
  assert.equal(calls, 2);
  assert.equal(host.player.active.session, play.session);
  await api('stop', { session: play.session });
});

test('Play joins the exact background preparation, without a second transfer or source race', hostTest, async (t) => {
  const directory = temp(t);
  const { config, state } = await source(t, ['/competing', '/chosen']);
  config.playback.attemptMs = 12000;
  state.delay = 45;
  const { host, api, read } = await launch(t, directory, config, { cacheOptions: { blockBytes: 524288 } });
  const { sources } = await api('discover', request);
  const key = sources.find((row) => row.label.endsWith(' 1')).key;
  const opened = await api('prepare', { ...request, key, background: true, resumeOnStartup: true, request: 'phone' });
  const lease = host.player.active.cache;
  assert.equal(lease.status().complete, false);
  const play = await api('play', { ...request, request: 'tablet' });
  assert.equal(play.key, key);
  assert.notEqual(play.session, opened.session);
  assert.ok(host.player.active.cache === lease, 'keep the live transfer, gateway and validated blocks');
  assert.equal(state.ranges.filter((value) => value === 'bytes=0-0').length, 1);
  assert.equal((await api('cache')).preparation, null);
  assert.equal(existsSync(join(directory, 'prepare-v1.json')), false);
  await api('cancel', { request: 'phone' });
  await until(() => lease.status().complete);
  assert.ok((await read(play.url.replace('index.m3u8', '0.ts'))).length > 4096);
  assert.deepEqual([...new Set(state.requests)], ['/chosen']);
  await api('stop', { session: play.session });
  assert.equal(host.player.busy, false);
});

test('Partial and complete prepared editions survive restarts, with manual override and episode isolation', hostTest, async (t) => {
  const directory = temp(t);
  const { config, state } = await source(t, ['/other', '/chosen', '/next']);
  config.sources[1].label = 'Extended 1080p 1';
  config.sources[2].episode++;
  config.playback.attemptMs = 12000;
  state.delay = 35;
  const testing = { cacheOptions: { blockBytes: 524288 } };
  const first = await launch(t, directory, config, testing);
  const { sources } = await first.api('discover', request);
  const other = sources.find((row) => row.label.endsWith(' 0')).key;
  const selected = sources.find((row) => row.label.endsWith(' 1'));
  assert.ok(selected.manual);
  await first.api('prepare', { ...request, key: selected.key, background: true });
  const before = await first.api('cache');
  assert.ok(before.used && !before.items[0].complete);
  await first.host.close();
  state.delay = 0;
  const second = await launch(t, directory, config, testing);
  await second.api('prepare', request);
  await until(() => !second.host.player.busy);
  assert.deepEqual([...new Set(state.requests)], ['/chosen']);
  const cached = await second.api('cache');
  assert.ok(cached.items[0].complete && cached.items[0].prepared);
  await second.host.close();
  const third = await launch(t, directory, config, testing);
  const previous = state.requests.length;
  const play = await third.api('play', request);
  assert.equal(play.key, selected.key);
  assert.equal(state.requests.length, previous);
  const switched = await third.api('play', { ...request, key: other, previous: play.session });
  assert.equal(switched.key, other);
  await third.api('stop', { session: switched.session });
  const next = await third.api('play', { ...request, episode: 3 });
  assert.notEqual(next.key, selected.key);
  assert.equal(state.requests.at(-1), '/next');
  await third.api('stop', { session: next.session });
});

test('Background selection is visible and cancel-by-ID distinguishes the joining device', { timeout: 10000 }, async (t) => {
  const directory = temp(t);
  const started = Promise.withResolvers();
  let stopped = 0;
  class WaitingEngine {
    async open(input, signal, stage) {
      stage();
      started.resolve();
      await once(signal, 'abort');
      signal.throwIfAborted();
    }
    async stop() { stopped++; }
  }
  const config = { sources: [{ ...episode, label: '1080p', infoHash: 'a'.repeat(40) }] };
  const { host, api } = await launch(t, directory, config, { EngineClass: WaitingEngine });
  const preparing = api('prepare', { ...request, request: 'first', background: true }, 422);
  await started.promise;
  const cache = await api('cache');
  assert.equal(cache.preparation.selecting, true);
  assert.equal(cache.preparation.episode, episode.episode);
  assert.deepEqual(cache.job, { request: 'first', status: 'working' });
  const joining = assert.rejects(host.player.api('play', { ...request, request: 'second' }), { code: 'CANCEL' });
  await api('cancel', { request: 'second' });
  await joining;
  assert.equal(stopped, 0);
  assert.equal((await api('cache')).preparation.selecting, true);
  await api('cancel', { request: 'first' });
  assert.equal((await preparing).code, 'CANCEL');
  assert.equal((await api('cache')).preparation, null);
  assert.equal(stopped, 1);
  assert.equal(host.player.busy, false);
});

test('Unavailable prepared bytes are never mixed with a changed version, then Auto falls back', hostTest, async (t) => {
  const directory = temp(t);
  const { config, state } = await source(t, ['/fallback', '/chosen']);
  config.playback.attemptMs = 12000;
  state.delay = 35;
  const { host, api } = await launch(t, directory, config, { cacheOptions: { blockBytes: 524288 } });
  const { sources } = await api('discover', request);
  const key = sources.find((row) => row.label.endsWith(' 1')).key;
  await api('prepare', { ...request, key, background: true });
  const lease = host.player.active.cache;
  await api('prepare', { ...request, background: true, request: 'return' });
  assert.ok(host.player.active.cache === lease);
  await api('cancel', { request: 'return' });
  const before = await api('cache');
  state.delay = 0;
  state.requests.length = state.ranges.length = 0;
  state.etag = '"v2"';
  const play = await api('play', request);
  assert.deepEqual(play.excluded, [key]);
  assert.notEqual(play.key, key);
  assert.equal(state.requests[0], '/chosen');
  assert.equal(state.ranges[0], 'bytes=0-0');
  assert.ok(state.requests.slice(1).every((path) => path === '/fallback'));
  const after = await api('cache');
  assert.equal(after.items.find((row) => row.key === key).bytes, before.used);
  await api('stop', { session: play.session });
});

async function interruptPrepare(t, { optIn = true, cancel = false } = {}) {
  const directory = temp(t);
  const record = join(directory, 'prepare-v1.json');
  const { config, video, state, reopenSource } = await source(t, ['/original']);
  const testing = {
    resumeDelayMs: 30,
    cacheOptions: { blockBytes: 512 * 1024, quotaBytes: video.length + 1 },
  };
  config.playback.attemptMs = 10000;
  state.delay = 30;
  library(directory).remember(episode, { key: 'old', duration: 36, language: 'eng' }, 14, 0);
  const first = await launch(t, directory, config, testing);
  const progress = await first.api('progress');
  await first.api('prepare', {
    ...request,
    request: 'prepare-fixture',
    background: true,
    ...(optIn && { resumeOnStartup: true }),
    arbitrary: 'https://example.invalid/private',
  });
  const filling = await first.api('cache');
  assert.equal(filling.preparation.background, true);
  assert.ok(filling.items[0].contiguous >= testing.cacheOptions.blockBytes);
  assert.ok(filling.used < video.length);
  const { key, identity } = first.host.player.active;
  if (cancel) await first.api('cache', { action: 'cancel' });
  await first.host.close();
  assert.equal(existsSync(record), optIn && !cancel);
  if (optIn && !cancel) {
    const saved = readFileSync(record, 'utf8');
    assert.ok(saved.includes(key) && saved.includes(identity));
    assert.doesNotMatch(saved, /https?:|127\.0\.0\.1|opaque|synthetic|example\.invalid|arbitrary|\/original/);
  }
  await reopenSource();
  state.delay = 0;
  state.requests.length = state.ranges.length = 0;
  const restart = (resumeDelayMs = testing.resumeDelayMs) =>
    launch(t, directory, config, { ...testing, resumeDelayMs });
  return { state, config, restart, record, progress, key, size: video.length, used: filling.used };
}

test('Opted-in Prepare resumes once, reuses verified blocks and preserves progress', hostTest, async (t) => {
  const { restart, record, state, progress, key, size } = await interruptPrepare(t);
  const second = await restart();
  const complete = await until(async () => {
    const view = await second.api('cache');
    return view.job?.status === 'ready' && !second.host.player.busy && view;
  }, 12000);
  assert.equal(complete.used, size);
  assert.equal(complete.reserved, 0);
  assert.equal(complete.items.length, 1);
  assert.equal(complete.items[0].key, key);
  assert.equal(complete.items[0].episode, episode.episode);
  assert.ok(complete.items[0].complete && !complete.items[0].pinned);
  assert.deepEqual([...new Set(state.requests)], ['/original']);
  assert.ok(state.ranges.includes('bytes=0-0'), 'Revalidate the same HTTP representation');
  assert.ok(
    state.ranges.some((range) => range !== 'bytes=0-0'),
    'Fetch remaining blocks',
  );
  assert.ok(!state.ranges.some((range) => /^bytes=0-[1-9]/.test(range)), 'Reuse the verified first block');
  assert.deepEqual(await second.api('progress'), progress);
  assert.equal(existsSync(record), false);
  await second.host.close();
  state.requests.length = 0;
  const third = await restart();
  await wait(250);
  assert.equal((await third.api('cache')).job, null);
  assert.equal(third.host.player.busy, false);
  assert.deepEqual(state.requests, []);
  assert.deepEqual(await third.api('progress'), progress);
});

for (const [name, options] of [
  ['ordinary background without opt-in', { optIn: false }],
  ['active job cancelled before shutdown', { cancel: true }],
  ['pending job cancelled before the startup delay elapses', {}],
]) {
  test('Prepare does not restart after ' + name, hostTest, async (t) => {
    const { restart, state, record, progress, used } = await interruptPrepare(t, options);
    if (existsSync(record)) {
      const pending = await restart(1000);
      await pending.api('cache', { action: 'cancel' });
      assert.equal(existsSync(record), false);
      await wait(1100);
      assert.equal(pending.host.player.busy, false);
      await pending.host.close();
    }
    const next = await restart();
    await wait(250);
    const cached = await next.api('cache');
    assert.equal(next.host.player.busy, false);
    assert.ok(cached.used >= used && !cached.items[0].complete && !cached.items[0].pinned);
    assert.equal(cached.reserved, 0);
    assert.deepEqual(state.requests, []);
    assert.deepEqual(await next.api('progress'), progress);
  });
}

for (const change of ['release', 'validator']) {
  test('Startup Prepare fails closed on a changed ' + change, hostTest, async (t) => {
    const { restart, config, state, progress, key, used } = await interruptPrepare(t);
    if (change === 'validator') state.etag = '"v2"';
    else config.sources[0].url = config.sources[0].url.replace('/original', '/replacement');
    const next = await restart();
    if (change === 'validator') await until(() => state.requests.length > 0);
    else await wait(250);
    await until(() => !next.host.player.busy);
    assert.deepEqual(state.ranges, change === 'validator' ? ['bytes=0-0'] : []);
    const cached = await next.api('cache');
    assert.equal(cached.items.length, 1);
    assert.equal(cached.items[0].key, key);
    assert.ok(cached.used >= used && !cached.items[0].complete && !cached.items[0].pinned);
    assert.equal(cached.reserved, 0);
    assert.deepEqual(await next.api('progress'), progress);
  });
}

test('Unknowns, cooldowns, recovery, profile isolation, expiry, and bounded history', (t) => {
  const directory = temp(t);
  let now = Date.now();
  const session = { key: 'candidate', caps };
  const health = new Health(directory, () => now);
  assert.equal(health.rank(session, caps), 0);
  for (const code of ['CANCEL', 'CACHE', 'ENGINE', 'CONVERT']) health.observe(session, 'failure', { code });
  assert.equal(health.get(session.key, caps), null);
  health.observe(session, 'failure', { code: 'DELIVERY' });
  assert.ok(health.get(session.key, caps).cooldown > now);
  assert.ok(health.rank(session, caps) < 0);
  assert.equal(health.get(session.key, { ...caps, hevc: true }), null);
  const candidate = { key: session.key, quality: '1080p', score: 1 };
  assert.deepEqual(prioritize([candidate], request, health, null, new Set(), 4), []);
  assert.equal(
    prioritize([candidate], { ...request, key: session.key }, health, null, new Set(), 4).length,
    1,
  );
  now = health.get(session.key, caps).cooldown + 1;
  assert.equal(health.rank(session, caps), 0);
  health.observe(session, 'probe', { mbps: 12, bitrate: 8, jitterMs: 30, runway: 7 });
  health.observe(session, 'first', { startMs: 1200 });
  health.observe(session, 'sustained');
  const loaded = new Health(directory, () => now);
  assert.equal(loaded.get(session.key, caps).failures, 0);
  assert.equal(loaded.get(session.key, caps).samples, 2);
  assert.ok(loaded.rank(session, caps) > 0);
  const slow = { key: 'slow', caps };
  loaded.observe(slow, 'probe', { mbps: 6, bitrate: 8 });
  assert.ok(loaded.rank(slow, caps) < loaded.rank(session, caps));
  now += 15 * 86400000;
  assert.equal(loaded.get(session.key, caps), null);
  const memory = new Health();
  for (let i = 0; i < 510; i++) {
    memory.observe({ key: 's' + i, caps }, 'probe');
    memory.trace('attempt', 'probe', { i });
  }
  assert.equal(Object.keys(memory.rows).length, 500);
  assert.equal(memory.log.length, 300);
});

test('Cross-release matching stores only a local scene mapping and never crosses an episode boundary', async (t) => {
  const directory = temp(t);
  const stamp = 32;
  const old = { media: episode, key: 'one', identity: 'from', duration: 300 };
  const target = { ...old, key: 'two', identity: 'to', signal: new AbortController().signal, stage() {} };
  let calls = 0;
  const timelines = new Timelines(directory, async (s, points, at) => {
    calls++;
    assert.equal(points.length, 8);
    assert.equal(at, stamp);
    return { position: at + 5, offset: 5, matched: 8, elapsedMs: 75 };
  });
  assert.deepEqual(await timelines.resolve(old, { ...old }, stamp), { position: stamp, method: 'exact' });
  assert.equal(await timelines.resolve(old, target, stamp), null);
  assert.equal(await timelines.resolve(old, target, stamp, { approximate: true, key: 'unrelated' }), null);
  assert.equal(
    (await timelines.resolve(old, target, stamp, { approximate: true, key: 'two' })).method,
    'explicit',
  );
  const legacy = { ...old, identity: undefined, fileIndex: 2 };
  assert.equal((await timelines.resolve(legacy, { ...old, file: { id: 2 } }, stamp)).method, 'exact');
  assert.equal(await timelines.resolve(legacy, { ...old, file: { id: 3 } }, stamp), null);
  const offline = { ...old, cache: { status: () => ({ fileIndex: 2 }) } };
  assert.equal((await timelines.resolve(legacy, offline, stamp)).method, 'exact');
  assert.equal(await timelines.resolve({ ...legacy, fileIndex: 3 }, offline, stamp), null);
  let seed = 3911;
  const frames = Array.from({ length: 8 }, (_, i) => ({
    t: stamp - 11 + i * 1.5,
    v: Array.from({ length: 192 }, () => (seed = Math.imul(seed, 1664525) + 1013904223) >>> 24),
  }));
  timelines.record(old, stamp, frames);
  const wrong = { ...target, media: { ...episode, episode: 3 } };
  assert.equal(await timelines.resolve(old, wrong, stamp), null);
  assert.equal(calls, 0);
  const scene = await timelines.resolve(old, target, stamp);
  assert.equal(scene.method, 'scene');
  assert.equal(scene.position, stamp + 4);
  assert.equal(calls, 1);
  const persisted = readFileSync(join(directory, 'timeline-v1.json'), 'utf8');
  assert.doesNotMatch(persisted, /"v":|frame|source|http:/);
  const loaded = new Timelines(directory, () => assert.fail('Verified mappings should not restart analysis'));
  assert.deepEqual(await loaded.resolve(old, target, stamp), { method: 'mapped', position: stamp + 4 });
  assert.deepEqual(await loaded.resolve(target, old, stamp + 5), { method: 'mapped', position: stamp - 1 });
  assert.equal(await loaded.resolve(old, target, stamp + 60), null);
  assert.equal(await loaded.resolve(old, wrong, stamp), null);
  const uncertain = new Timelines(directory, async () => null);
  assert.equal(await uncertain.resolve(old, { ...target, identity: 'uncertain' }, stamp), null);
  assert.equal(uncertain.data.pairs.length, 2);
});

test(
  'A same-length alternate with changed bytes preserves the previous resume until a choice is made',
  hostTest,
  async (t) => {
    const { config } = await source(t, ['/good', '/edition']);
    const { api, host } = await launch(t, temp(t), config);
    const current = await api('play', request);
    const alternate = current.sources.find((c) => c.key !== current.key);
    await api('stop', { session: current.session, position: 14, revision: current.revision });
    const before = await api('progress');
    const uncertain = await api('play', { ...request, key: alternate.key }, 422);
    assert.equal(uncertain.code, 'TIMELINE');
    assert.equal(uncertain.restartKey, alternate.key);
    assert.equal(host.player.busy, false);
    assert.deepEqual(await api('progress'), before);
    const explicit = await api('play', { ...request, key: alternate.key, approximate: true });
    assert.equal(explicit.position, 14);
    assert.equal(explicit.resume, 'explicit');
    await api('stop', { session: explicit.session });
    assert.deepEqual(await api('progress'), before);
  },
);

test(
  'A failed browser load gets a distinct candidate and a finite shared retry budget',
  hostTest,
  async (t) => {
    const { config, state } = await source(t, ['/one', '/two', '/three']);
    config.playback.attempts = 2;
    const { api, host } = await launch(t, temp(t), config);
    const current = await api('play', request);
    const first = host.player.active;
    await api('event', { session: current.session, event: 'failure', code: 'LOAD' });
    const next = await api('play', { ...request, previous: current.session, recover: true });
    assert.notEqual(next.key, current.key);
    assert.deepEqual(next.excluded, [current.key]);
    assert.equal(next.remaining, 0);
    assert.equal(first.workers.size, 0);
    assert.equal(first.gateway.listening, false);
    await api('event', { session: next.session, event: 'failure', code: 'LOAD' });
    const failed = await api('play', { ...request, previous: next.session, recover: true }, 422);
    assert.equal(failed.code, 'LIMIT');
    assert.ok(!state.requests.includes('/three'));
    assert.equal(host.player.busy, false);
    assert.deepEqual(await api('progress'), { items: [] });
  },
);
test('An installation failure skips other torrents and still plays verified HTTP', hostTest, async (t) => {
  const directory = temp(t);
  const { config } = await source(t, ['/good']);
  config.sources[0].label = '1080p';
  let launches = 0;
  class Broken {
    async open() {
      launches++;
      throw Object.assign(Error('non-public detail'), {
        code: 'ENGINE',
        engineReason: 'integrity',
        retryable: false,
      });
    }
    async stop() {}
  }
  for (const n of ['1', '2'])
    config.sources.unshift({ ...episode, label: '1080p BluRay English', infoHash: n.repeat(40) });
  const { api, host } = await launch(t, directory, config, { EngineClass: Broken });
  const play = await api('play', request);
  assert.equal(launches, 1);
  assert.equal(play.height, 1080);
  assert.equal(play.excluded.length, 1);
  assert.equal(new Health(directory).get(play.excluded[0], caps), null);
  const log = readFileSync(join(directory, 'playback.log'), 'utf8');
  assert.match(log, /"engineReason":"integrity"/);
  assert.doesNotMatch(log, /non-public|opaque|http:|Breaking/);
  await api('stop', { session: play.session });
  assert.equal(host.player.busy, false);
});

test(
  'Failed remux recovery releases the old file and drops its audio index for the next source',
  hostTest,
  async (t) => {
    const { config } = await source(t, ['/one', '/two']);
    const { api, host } = await launch(t, temp(t), config);
    const first = await api('play', request);
    const old = host.player.active;
    const next = await api('play', {
      ...request,
      previous: first.session,
      recover: true,
      bridge: true,
      key: first.key,
      audio: 99,
    });
    assert.notEqual(first.key, next.key);
    assert.equal(next.selectedAudio, 2);
    assert.equal(old.gateway.listening, false);
    assert.equal(next.excluded.length, 1);
    await api('stop', { session: next.session });
  },
);

test(
  'A refresh and host restart skip the same unavailable transfer even after display/label changes',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const { config, state } = await source(t, ['/gone', '/good']);
    const first = await launch(t, directory, config);
    const played = await first.api('play', request);
    const key = played.excluded[0];
    assert.ok(key);
    const count = state.requests.filter((p) => p === '/gone').length;
    await first.api('stop', { session: played.session });
    await first.host.close();
    const second = await launch(t, directory, config);
    const hdr = { ...request, capabilities: { ...caps, hdr: true } };
    const next = await second.api('play', hdr);
    assert.equal(next.skipped, 1);
    const failed = next.sources.find((s) => s.key === key);
    assert.match(failed.status, /Skipped/);
    assert.ok(failed.checkedAt > 0);
    assert.equal(state.requests.filter((p) => p === '/gone').length, count);
    await second.api('stop', { session: next.session });
    await second.api('play', { ...hdr, key }, 422);
    assert.ok(state.requests.filter((p) => p === '/gone').length > count);
  },
);

test('Recent failures outlast a search, follow aliases, respect device boundaries and allow verified recovery', (t) => {
  const directory = temp(t);
  let now = Date.now();
  const s = { key: 'first', transferKey: 'file', caps };
  const alias = { ...s, key: 'second' };
  const other = { ...caps, hevc: true };
  const before = new Health(directory, () => now);
  before.observe(s, 'failure', { code: 'METADATA' });
  const row = before.get(s.key, caps);
  // A short cooldown from a previous version must be upgraded on reload.
  row.cooldown = now + 20000;
  delete row.checkedAt;
  before.save();
  now += 151000;
  const loaded = new Health(directory, () => now);
  assert.ok(loaded.deferred(alias, other));
  assert.ok(!loaded.deferred({ ...s, cacheId: 'complete' }, caps));
  assert.ok(!loaded.deferred({ key: 'unrelated', transferKey: 'other-episode' }, caps));
  loaded.observe({ ...alias, caps: other }, 'probe', { quality: '1080p' });
  assert.ok(!loaded.deferred(s, caps));
  loaded.observe(s, 'failure', { code: 'CODEC' });
  assert.ok(!loaded.deferred(alias, other));
  assert.ok(loaded.deferred({ ...alias, cacheId: 'complete' }, caps));
  now += 86400001;
  assert.ok(!loaded.deferred(alias, caps));
});

test(
  'A legacy save offers the first verified alternative and never writes an unconfirmed position',
  hostTest,
  async (t) => {
    const directory = temp(t);
    library(directory).remember(episode, { key: 'retired', file: { id: 2 }, duration: 36 }, 14, 0);
    const { config, state } = await source(t, ['/good', '/edition', '/unused']);
    const { api, host } = await launch(t, directory, config);
    const before = await api('progress');
    const warning = await api('play', request, 422);
    assert.equal(warning.code, 'TIMELINE');
    assert.equal(warning.unverifiedResume, true);
    assert.equal(warning.resumePosition, 14);
    assert.ok(warning.restartKey);
    assert.deepEqual([...new Set(state.requests)], ['/good']);
    assert.equal(host.player.busy, false);
    assert.deepEqual(await api('progress'), before);
    assert.equal(new Health(directory).deferred({ key: warning.restartKey }, caps), false);
    const choice = await api('play', { ...request, approximate: true, key: warning.restartKey });
    assert.equal(choice.position, 14);
    assert.equal(choice.resume, 'explicit');
    await api('stop', { session: choice.session });
    assert.deepEqual(await api('progress'), before);
  },
);

test(
  'Auto races file lists in one job, rejects the wrong episode and delivers only the winner',
  hostTest,
  async (t) => {
    const directory = temp(t);
    const movie = await (fixture ??= sample({ duration: 36 }));
    const peers = [];
    t.after(() => peers.forEach((p) => p.close()));
    for (const n of [0, 1, 2])
      peers.push(
        await seed(
          { ['Breaking.Bad.S01E0' + (n || 2) + '.1080p.mkv']: n === 2 ? movie : Buffer.alloc(2 ** 20, n) },
          { metadata: n > 0 },
        ),
      );
    const config = {
      sources: peers.map((peer) => ({ ...episode, label: '1080p English', infoHash: peer.hash })),
      playback: { attempts: 3 },
    };
    const { api, host } = await launch(t, directory, config, {
      fixtures: new Map(),
      engineOptions: { trackers: peers.map((p) => p.announce) },
    });
    const play = await api('play', request);
    const stats = new Health(directory);
    assert.equal(play.key, play.sources[2].key);
    assert.equal(play.quality, '1080p');
    assert.equal(play.selectedAudio, 2);
    assert.deepEqual(play.excluded, [play.sources[1].key]);
    assert.equal(play.remaining, 1);
    assert.equal(stats.log.filter((r) => r.event === 'engine-ready').length, 1);
    assert.equal(stats.get(play.sources[0].key, caps), null);
    assert.equal(stats.get(play.sources[1].key, caps).code, 'FILE');
    assert.equal(peers[0].stats().sent + peers[1].stats().sent, 0);
    await api('stop', { session: play.session });
    assert.ok(!host.player.busy);
  },
);

test('A silent paused player yields to Play, while live media and the long pause lease are respected', hostTest, async (t) => {
  const directory = temp(t);
  const { config } = await source(t, ['/ok']);
  const { api, host, read } = await launch(t, directory, config);
  const first = await api('play', request);
  await api('heartbeat', { session: first.session, paused: true, hidden: true, position: 5, revision: first.revision });
  const old = host.player.active;
  // Simulate a mobile browser which paused and never delivered pagehide.
  old.used = Date.now() - 90000;
  await read(first.url);
  const busy = await api('play', request, 409);
  assert.equal(busy.code, 'PLAYER_BUSY');
  assert.match(busy.takeover, /^[0-9a-f]{48}$/);
  assert.ok(!JSON.stringify(busy).includes(first.session));
  assert.ok(!JSON.stringify(await api('cache')).includes(busy.takeover));
  assert.equal(host.player.active, old);
  old.lastMediaAt = Date.now() - 60000;
  assert.equal((await api('prepare', request, 409)).code, 'PLAYER_BUSY');
  assert.equal((await api('play', { ...request, fromEpisode: 'other' }, 409)).code, 'SESSION_MOVED');
  assert.equal(host.player.active, old);
  const next = await api('play', request);
  assert.notEqual(next.session, first.session);
  assert.equal(next.position, 5);
  assert.equal(old.workers.size, 0);
  assert.equal(old.gateway.listening, false);
  assert.ok(new Health(directory).log.some(row => row.event === 'handoff' && row.mode === 'inactive'));
  await api('stop', { session: next.session });
  assert.equal(host.player.busy, false);
});

test('Move playback only from the confirmed screen and ignore late saves, retries and Stop', hostTest, async (t) => {
  const directory = temp(t);
  const { config } = await source(t, ['/ok']);
  const { api, host } = await launch(t, directory, config);
  const first = await api('play', { ...request, request: 'old' });
  const prompt = await api('play', request, 409);
  assert.equal(prompt.code, 'PLAYER_BUSY');
  assert.equal((await api('play', { ...request, takeover: true }, 409)).code, 'PLAYER_BUSY');
  assert.equal(host.player.active.session, first.session);
  await api('heartbeat', { session: first.session, position: 6, revision: first.revision });
  const next = await api('play', { ...request, takeover: prompt.takeover, request: 'new' });
  assert.equal(next.position, 6);
  assert.equal((await api('play', { ...request, takeover: prompt.takeover }, 409)).code, 'PLAYER_BUSY');
  const late = { session: first.session, position: 1, revision: next.revision };
  assert.equal((await api('heartbeat', late, 409)).code, 'SESSION_MOVED');
  await api('stop', late);
  await api('cancel', { request: 'old' });
  const reconnect = { ...request, previous: first.session, recover: true, renew: true };
  assert.equal((await api('play', reconnect, 409)).code, 'SESSION_MOVED');
  assert.equal(host.player.active.session, next.session);
  await api('stop', { session: next.session, position: 9, revision: next.revision });
  assert.equal((await api('play', reconnect, 409)).code, 'SESSION_MOVED');
  assert.equal((await api('play', { ...request, fromEpisode: first.session }, 409)).code, 'SESSION_MOVED');
  assert.equal((await api('progress')).items[0].position, 9);
  assert.equal(host.player.busy, false);
  const health = new Health(directory);
  assert.ok(health.log.some(row => row.event === 'handoff' && row.mode === 'confirmed'));
  assert.ok(!JSON.stringify(health.log).includes(prompt.takeover));
});

test('a proven stream keeps more weight than a brief start after several days, until it fails',t=>{
  const dir=temp(t);
  let now=Date.now();
  const health=new Health(dir,()=>now);
  const proven={key:'proven',caps},brief={key:'brief',caps};
  for(const source of [proven,brief]){
    health.observe(source,'probe',{mbps:20,bitrate:8,runway:10});
    health.observe(source,'first',{startMs:1300});
  }
  health.observe(proven,'sustained');
  now+=4*86400000;
  const loaded=new Health(dir,()=>now);
  assert.ok(loaded.rank(proven,caps)>55);
  assert.ok(loaded.rank(brief,caps)<15);
  loaded.observe(proven,'failure',{code:'DELIVERY'});
  assert.ok(loaded.rank(proven,caps)<0);
});
