import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { Engine } from '../server/engine.mjs';
import { selectFile } from '../server/sources.mjs';
import { seed } from './seed.mjs';

const runtime = join(import.meta.dirname, '..', '.runtime');
const pc = {
  skip:
    (process.platform !== 'win32' || !existsSync(join(runtime, 'EngineJob.exe'))) && 'Windows engine only',
  timeout: 20000,
};
const media = { type: 'series', title: 'Example', year: 2020, season: 1, episode: 2 };
const accept = (_, files) => selectFile(media, {}, files);
const ready = () => {};

test('shortlist accepts only two to six distinct hashes and trusted tracker settings', async () => {
  const one = { hash: 'a'.repeat(40) };
  const two = { hash: 'b'.repeat(40) };
  for (const inputs of [
    [one],
    [one, two, one, two],
    Array.from({ length: 7 }, (_, i) => ({ hash: String(i).repeat(40) })),
    [one, { hash: one.hash.toUpperCase() }],
    [one, { hash: 'invalid' }],
    [one, { ...two, torrent: Buffer.alloc(4) }],
  ]) {
    const engine = new Engine();
    await assert.rejects(engine.openMany(inputs, undefined, ready, accept));
    assert.equal(engine.pid, undefined);
  }
  const isolated = new Engine({ localOnly: true, trackers: ['https://example.org', 'https://example.org'] });
  await assert.rejects(isolated.openMany([one, two], undefined, ready, accept));
  assert.equal(isolated.pid, undefined);
});

async function setup(t, episodes) {
  const peers = [];
  t.after(() => peers.forEach((peer) => peer.close()));
  for (const [n, episode] of episodes.entries()) {
    const file = 'Example.2020.S01E0' + (episode || 2) + '.1080p.mp4';
    peers.push(await seed({ [file]: Buffer.alloc(2 ** 20, n + 1) }, { metadata: Boolean(episode) }));
  }
  const entries = peers.map(({ hash }) => ({ hash }));
  const engine = new Engine({ localOnly: true, trackers: peers.map(({ announce }) => announce) });
  t.after(() => engine.stop());
  return { peers, entries, engine };
}

function closed(engine) {
  assert.throws(() => process.kill(engine.pid, 0), { code: 'ESRCH' });
  assert.throws(() => engine.stream(1));
  const sessions = readdirSync(join(runtime, 'engine-sessions'));
  assert.ok(!sessions.some((name) => name.startsWith(process.pid + '-')));
}

test('one Job checks six file lists and keeps the best ranked match', pc, async (t) => {
  // Silent, wrong, wrong, silent, right, right: the fifth is the best match.
  const { peers, entries, engine } = await setup(t, [null, 1, 1, null, 2, 2]);
  const result = await engine.openMany(entries, undefined, ready, accept, 5000);
  assert.equal(result.index, 4);
  assert.deepEqual(result.pending, [0, 3, 5].filter((n) => !result.rejected.some((r) => r.index === n)));
  assert.deepEqual(
    result.rejected.filter((r) => r.code === 'FILE').map((r) => r.index).sort(),
    [1, 2],
  );
  assert.ok(peers.every((peer) => !peer.stats().sent));
  assert.ok(accept(4, result.files).id > 0);
});

test('one Job rejects the wrong episode and drops losing peers before any byte request', pc, async (t) => {
  const { peers, entries, engine } = await setup(t, [null, 1, 2]);
  let launches = 0;
  const result = await engine.openMany(entries, undefined, () => launches++, accept, 5000);
  assert.equal(launches, 1);
  assert.equal(result.index, 2);
  assert.deepEqual(result.pending, [0]);
  assert.deepEqual(result.rejected, [{ index: 1, code: 'FILE', matches: 0 }]);
  assert.ok(peers[1].stats().metadataBlocks && peers[2].stats().metadataBlocks);
  assert.ok(peers.every((peer) => !peer.stats().sent));
  const { url, headers } = engine.stream(accept(2, result.files).id);
  const list = await fetch(new URL('/torrents', url), {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'list' }),
    signal: AbortSignal.timeout(2000),
  });
  assert.deepEqual(
    (await list.json()).map((row) => row.hash),
    [entries[2].hash],
  );
  const range = await fetch(url, {
    headers: { ...headers, Range: 'bytes=0-65535' },
    signal: AbortSignal.timeout(5000),
  });
  assert.equal(range.status, 206);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), Buffer.alloc(65536, 3));
  for (const loser of peers.slice(0, 2)) {
    assert.equal(loser.stats().sent, 0);
    assert.equal(loser.stats().connections, 0);
  }
  await engine.stop();
  closed(engine);
});

test(
  'a higher ranked file arriving within the grace period wins without penalizing an alternate',
  pc,
  async (t) => {
    const { entries, engine, peers } = await setup(t, [2, 2]);
    const real = globalThis.fetch;
    let secondReady = false;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      const response = await real(url, options);
      if (secondReady || !url.endsWith('/torrents')) return response;
      const result = await response.json();
      // Hide the first peer's metadata from the client for one poll only.
      for (const row of Array.isArray(result) ? result : [result]) {
        if (row.hash === entries[0].hash) delete row.file_stats;
        if (row.hash === entries[1].hash && row.file_stats?.length) secondReady = true;
      }
      return Response.json(result);
    });
    const order = [];
    const result = await engine.openMany(
      entries,
      undefined,
      ready,
      (index, files) => {
        order.push(index);
        return accept(index, files);
      },
      5000,
    );
    assert.deepEqual(order, [1, 0]);
    assert.equal(result.index, 0);
    assert.deepEqual(result.rejected, []);
    assert.deepEqual(result.pending, [1]);
    assert.ok(peers.every((peer) => !peer.stats().sent));
    await engine.stop();
    closed(engine);
  },
);

test('metadata-only timeout reports missing file lists and releases all workers', pc, async (t) => {
  const { peers, entries, engine } = await setup(t, [null, null]);
  const result = await engine.openMany(entries, undefined, ready, accept, 600);
  assert.deepEqual(result, {
    index: null,
    files: null,
    pending: [],
    rejected: [
      { index: 0, code: 'METADATA' },
      { index: 1, code: 'METADATA' },
    ],
  });
  assert.ok(peers.every((peer) => !peer.stats().sent));
  closed(engine);
});

test('Stop cancels an unfinished shortlist and does not classify the peers as failed', pc, async (t) => {
  const { entries, engine } = await setup(t, [null, null]);
  const started = Promise.withResolvers();
  const opening = engine.openMany(entries, undefined, started.resolve, accept, 5000);
  const rejected = assert.rejects(opening, { name: 'AbortError' });
  await started.promise;
  await delay(75);
  await Promise.all([engine.stop(), rejected]);
  closed(engine);
});

test('a false drop acknowledgement shuts down the whole Job without exposing a stream', pc, async (t) => {
  const { entries, engine, peers } = await setup(t, [2, 2]);
  const real = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.endsWith('/torrents') && JSON.parse(options.body).action === 'drop') return Response.json({});
    return real(url, options);
  });
  await assert.rejects(engine.openMany(entries, undefined, ready, accept, 5000), {
    code: 'ENGINE',
    engineReason: 'shortlist',
  });
  assert.ok(peers.every((peer) => !peer.stats().sent));
  closed(engine);
});
