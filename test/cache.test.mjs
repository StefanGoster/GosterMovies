import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { MediaCache, cacheLocation, CACHE_QUOTA, OFFLINE_QUOTA, privateStorage, DATA_ALLOWANCE } from '../server/cache.mjs';
import { existsSync, linkSync, mkdirSync, symlinkSync, utimesSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { sample, seed } from './seed.mjs';
import { Engine } from '../server/engine.mjs';

function dir(t) {
  const root = mkdtempSync(join(tmpdir(), 'gm-media-'));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 3 }));
  return root;
}
async function fixture(t, settings = {}) {
  const root = dir(t);
  const state = { data: Buffer.from('0123456789abcdef'), etag: '"contentA"', requests: [], delay: 0 };
  const srv = http.createServer(async (req, res) => {
    const [start, end] = req.headers.range.slice(6).split('-').map(Number);
    state.requests.push([start, end, req.headers['if-match']]);
    if (state.hold && start !== end) {
      const { started, release } = state.hold;
      state.hold = null;
      started.resolve();
      await release.promise;
    }
    if (state.delay) await wait(state.delay);
    if (state.busy > 0 && end - start > 0) {
      state.busy--;
      return res.writeHead(429, { 'retry-after': '1' }).end();
    }
    if (state.etag) res.setHeader('ETag', state.etag);
    if (req.headers['if-match'] && req.headers['if-match'] !== state.etag) return res.writeHead(412).end();
    if (state.redirect) return res.writeHead(302, { location: 'http://127.0.0.1:1/' }).end();
    const bytes = state.data.subarray(start, end + 1);
    res.writeHead(206, {
      'Content-Range': 'bytes ' + (state.wrongRange ? 0 : start) + '-' + end + '/' + state.data.length,
      'Content-Length': bytes.length,
      'Accept-Ranges': 'bytes',
    });
    if (state.cut && bytes.length > 8) {
      state.cut = false;
      res.write(bytes.subarray(0, 9));
      return setTimeout(() => res.destroy(), 60);
    }
    res.end(bytes);
  });
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  t.after(() => {
    srv.closeAllConnections();
    srv.close();
  });
  const media = { id: 'series', season: 1, episode: 2, imdb: 'tt0000001' };
  const source = { url: 'http://127.0.0.1:' + srv.address().port + '/fixture?private=example' };
  const args = { media, source, candidate: { key: 'one', cut: '', url: source.url } };
  function make(opts = settings) {
    const cache = new MediaCache(root, { quotaBytes: 64, blockBytes: 4, reserveBytes: 0, ...opts });
    t.after(() => cache.close());
    return cache;
  }
  return { root, state, media, args, make, cache: make() };
}
async function get(lease, start, end) {
  const r = await fetch(lease.source.url, { headers: { Range: 'bytes=' + start + '-' + end } });
  assert.equal(r.status, 206);
  return Buffer.from(await r.arrayBuffer());
}
function blocks(root) {
  return readdirSync(root)
    .filter((n) => n.endsWith('.block'))
    .map((n) => join(root, n));
}

test('only the installed PC reads a valid cache drive assignment, with no fallback on bad settings', (t) => {
  const root = dir(t);
  const setting = join(root, 'cache-drive.json');
  const owner = 'f'.repeat(24);
  assert.deepEqual(cacheLocation(root, true), { cacheDirectory: join(homedir(), 'GosterMovies-Cache') });
  for (const drive of ['D:', 'C', 'D:/files', '//server', '../', null, ['D'], 3]) {
    writeFileSync(setting, JSON.stringify({ drive, owner }));
    assert.ok(cacheLocation(root, true, 'win32').cacheUnavailable);
  }
  for (const bad of ['{', 'null', JSON.stringify({ drive: 'D', owner: [owner] }), ' '.repeat(8193)]) {
    writeFileSync(setting, bad);
    assert.ok(cacheLocation(root, true, 'win32').cacheUnavailable);
  }
  writeFileSync(setting, JSON.stringify({ drive: 'D', owner }));
  assert.deepEqual(cacheLocation(root, false, 'win32'), { cacheDirectory: join(root, 'test-cache') });
  assert.ok(cacheLocation(root, true, 'linux').cacheUnavailable);
  assert.deepEqual(cacheLocation(root, true, 'win32'), {
    cacheDirectory: 'D:\\GosterMovies-Cache', cacheOwner: owner,
  });
  linkSync(setting, join(root, 'other'));
  assert.ok(cacheLocation(root, true, 'win32').cacheUnavailable);
});

test('missing, foreign, redirected and busy cache roots leave direct streaming available without writing', async (t) => {
  const root = dir(t);
  const expectedOwner = 'b'.repeat(24);
  const target = join(root, 'target');
  const alias = join(root, 'alias');
  const source = { url: 'http://127.0.0.1:1/fixture' };
  async function direct(path) {
    const cache = new MediaCache(path, { expectedOwner });
    assert.equal(cache.active, false);
    const lease = await cache.open({ source });
    assert.equal(lease.source, source);
    assert.equal(lease.status().cacheable, false);
    assert.ok(lease.status().warning);
    await cache.close();
  }
  await direct(target);
  assert.equal(existsSync(target), false);
  mkdirSync(target);
  await direct(target);
  assert.deepEqual(readdirSync(target), []);
  const mark = join(target, '.goster-cache-v1');
  writeFileSync(mark, JSON.stringify({ owner: expectedOwner }));
  symlinkSync(target, alias, 'junction');
  await direct(alias);
  assert.deepEqual(readdirSync(target), ['.goster-cache-v1']);
  const writer = new MediaCache(target, { expectedOwner });
  assert.equal(writer.active, true);
  await direct(target);
  assert.equal(JSON.parse(readFileSync(writer.writer)).pid, process.pid);
  await writer.close();
  linkSync(mark, join(target, 'linked'));
  await direct(target);
});

test('assigned cache writes full and tail blocks, then serves a cross-block seek after restart', async (t) => {
  const { cache, root, state, args, media } = await fixture(t);
  await cache.close();
  const expectedOwner = JSON.parse(readFileSync(join(root, '.goster-cache-v1'))).owner;
  const block = 2 * 1024 ** 2;
  state.data = Buffer.alloc(block * 2 + 127, 0x55);
  state.data.fill(0x71, block, 2 * block);
  const first = new MediaCache(root, { expectedOwner });
  t.after(() => first.close());
  const lease = await first.open(args);
  lease.describe({ duration: 120, quality: '1080p' });
  await lease.prepare();
  assert.equal(lease.status().complete, true);
  await first.close();
  assert.deepEqual(blocks(root).map((p) => statSync(p).size).sort((a, b) => a - b), [127, block, block]);
  assert.ok(!readdirSync(root).some((n) => n.endsWith('.part')));
  const next = new MediaCache(root, { expectedOwner });
  t.after(() => next.close());
  const before = state.requests.length;
  const local = await next.open({ media, candidate: next.candidates(media)[0] });
  assert.deepEqual(await get(local, block - 14, block + 30), state.data.subarray(block - 14, block + 31));
  assert.equal(state.requests.length, before);
});

test('rejected probes stay in memory, even after repeated seeks', async (t) => {
  const { cache, root, args, state } = await fixture(t);
  state.data = Buffer.from('abcdefghijklmnopqrstuvwxyz');
  const before = readdirSync(root);
  const probe = await cache.open({ ...args, probing: true, saved: true });
  assert.deepEqual(await get(probe, 0, 23), state.data.subarray(0, 24));
  const requests = state.requests.length;
  assert.deepEqual(await get(probe, 0, 7), state.data.subarray(0, 8));
  assert.equal(state.requests.length, requests);
  assert.equal(probe.probe.size, 4);
  assert.equal(probe.probePrefix(), 16);
  assert.equal(probe.status().contiguous, 0);
  assert.deepEqual(readdirSync(root), before);
  assert.equal(cache.status().used, 0);
  await probe.close();
  assert.equal(cache.records.size, 0);
  assert.deepEqual(readdirSync(root), before);
});

test('a rejected offline check cannot reclassify a previous partial download', async (t) => {
  const { cache, root, args } = await fixture(t);
  const first = await cache.open(args);
  await get(first, 0, 3);
  await first.close();
  const index = join(root, readdirSync(root).find((name) => name.endsWith('.json')));
  const original = readFileSync(index);
  const probe = await cache.open({ ...args, probing: true, saved: true, offline: true });
  await get(probe, 4, 15);
  assert.equal(probe.probePrefix(), 16);
  await probe.close();
  assert.equal(cache.status().offline.used, 0);
  assert.equal(cache.status().used, 4);
  assert.deepEqual(readFileSync(index), original);
});

test('accepted probe promotes verified blocks, uses the offline quota and avoids a second request', async (t) => {
  const { cache, root, args, state, make, media } = await fixture(t);
  const lease = await cache.open({ ...args, probing: true, saved: true, offline: true });
  await get(lease, 0, 7);
  assert.equal(blocks(root).length, 0);
  const requests = state.requests.length;
  await Promise.all([
    lease.describe({ duration: 20, quality: '1080p', transport: 'prepare' }),
    get(lease, 0, 7),
  ]);
  assert.equal(state.requests.length, requests);
  assert.equal(cache.status().offline.used, 8);
  assert.equal(cache.status().used, 0);
  assert.equal(cache.status().reserved, 0);
  await lease.prepare();
  await cache.close();
  assert.ok(!readdirSync(root).some((n) => n.endsWith('.part')));
  const next = make();
  const stored = await next.open({ media, candidate: next.candidates(media)[0], probing: true });
  assert.deepEqual(await get(stored, 0, state.data.length - 1), state.data);
  assert.equal(next.status().offline.used, state.data.length);
});

test('90 GB ownership, unrelated files, second writer, closed cache and unsafe roots', (t) => {
  const d = dir(t);
  const cache = new MediaCache(d);
  assert.equal(cache.status().quota, 90_000_000_000);
  assert.throws(() => new MediaCache(d, { quotaBytes: CACHE_QUOTA + 1 }), RangeError);
  assert.equal(CACHE_QUOTA, cache.status().quota);
  const busy = new MediaCache(d);
  assert.equal(busy.active, false);
  writeFileSync(join(d, 'not-owned.part'), 'must survive');
  cache.clear();
  assert.equal(readFileSync(join(d, 'not-owned.part'), 'utf8'), 'must survive');
  const foreign = dir(t);
  writeFileSync(join(foreign, 'private.json'), 'private');
  const refused = new MediaCache(foreign);
  assert.equal(refused.active, false);
  refused.clear();
  assert.deepEqual(readdirSync(foreign), ['private.json']);
  return Promise.all([busy.close(), cache.close(), refused.close()]);
});

test('Increasing the quota retains ownership, preferences and interrupted transfer identity', async (t) => {
  const { cache, root, args, state } = await fixture(t, { quotaBytes: 30_000_000_000 });
  const marker = join(root, '.goster-cache-v1');
  const owner = readFileSync(marker, 'utf8');
  cache.retention(7);
  const lease = await cache.open(args);
  lease.describe({ duration: 8, quality: '1080p' });
  await get(lease, 0, 3);
  await cache.close();
  const previous = blocks(root);
  const expanded = new MediaCache(root, { blockBytes: 4, freeBytes: () => 120_000_000_000 });
  t.after(() => expanded.close());
  assert.equal(expanded.status().available, 90_000_000_000 - 4);
  assert.equal(expanded.status().retentionDays, 7);
  assert.equal(readFileSync(marker, 'utf8'), owner);
  assert.deepEqual(blocks(root), previous);
  assert.equal(expanded.interrupted({ key: args.candidate.key, identity: lease.identity }).bytes, 4);
  const resumed = await expanded.open(args);
  assert.equal(resumed.identity, lease.identity);
  assert.deepEqual(await get(resumed, 0, 3), state.data.subarray(0, 4));
  assert.equal(resumed.status().networkBytes, 0);
});

test('Legacy partials prefer a substantial exact prefix. Prepare persists no provider credentials', async (t) => {
  const MiB = 1024 ** 2;
  const options = { quotaBytes: 16 * MiB, blockBytes: MiB };
  const { cache, state, args, media, make, root } = await fixture(t, options);
  state.data = Buffer.alloc(12 * MiB, 1);
  const lease = await cache.open(args);
  lease.describe({ quality: '1080p', transport: 'direct' });
  await get(lease, 0, 4 * MiB - 1);
  assert.equal(cache.preferred(media, 'auto'), undefined, 'probe alone is not a legacy preparation');
  await get(lease, 4 * MiB, 9 * MiB - 1);
  await cache.close();
  const recovered = make();
  assert.equal(recovered.status().items[0].prepared, false);
  assert.equal(recovered.preferred(media, 'auto').identity, lease.identity);
  assert.equal(recovered.preferred(media, '720p'), undefined);
  assert.equal(recovered.preferred({ ...media, episode: 3 }, 'auto'), undefined);
  assert.equal(recovered.preferred({ ...media, imdb: 'tt0000002' }, 'auto'), undefined);
  const partial = await recovered.open(args);
  partial.describe({ quality: '1080p', transport: 'prepare', candidate: args.candidate });
  assert.equal(recovered.preferred(media, 'auto').candidate, args.candidate);
  const later = { key: 'two', updatedAt: new Date(Date.now() + 1000).toISOString() };
  assert.equal(recovered.preferred(media, 'auto', later), undefined, 'honor a newer release choice');
  await recovered.close();
  const final = make();
  assert.equal(final.status().items[0].prepared, true);
  assert.equal(final.preferred(media, 'auto').candidate, undefined);
  for (const name of readdirSync(root).filter((name) => name.endsWith('.json')))
    assert.doesNotMatch(readFileSync(join(root, name), 'utf8'), /private=|127\.0\.0\.1|fixture|https?:/);
  final.clear();
  assert.equal(final.preferred(media, 'auto'), undefined);
});

test('Download mode defaults safely for legacy preferences and persists alongside retention', async (t) => {
  const { cache, make, root } = await fixture(t);
  const prefs = cache.path('preferences.json');
  assert.equal(cache.downloadMode, 'prepare');
  await cache.close();
  writeFileSync(prefs, JSON.stringify({ days: 7 }));
  const legacy = make();
  assert.equal(legacy.status().downloadMode, 'prepare');
  assert.equal(legacy.downloads('current').retentionDays, 7);
  await legacy.close();
  const current = make();
  assert.equal(current.downloadMode, 'current');
  assert.equal(current.retention(17).downloadMode, 'current');
  assert.equal(current.downloads('saved').retentionDays, 17);
  assert.throws(() => current.downloads('anything'));
  await current.close();
  const saved = make();
  assert.equal(saved.downloadMode, 'saved');
  assert.equal(saved.status().retentionDays, 17);
  saved.downloads('prepare');
  await saved.close();
  assert.equal(make().downloadMode, 'prepare');
  assert.ok(!readdirSync(root).some((f) => f.endsWith('.part')));
});

test('Episode repair fills a bounded hole at the paused playhead once without a full download', async (t) => {
  const { cache, args, state } = await fixture(t);
  const lease = await cache.open(args);
  lease.describe({ duration: 80, quality: '1080p' });
  await get(lease, 0, 3);
  assert.equal(lease.status().runway, 20);
  lease.ahead({ paused: true, position: 42 });
  assert.equal(lease.status().runway, 0);
  const repair = lease.runway();
  assert.equal(lease.runway(42), undefined);
  await repair;
  assert.equal(lease.status().runway, 20); // One whole 4-byte block at 0.2 bytes/s.
  assert.equal(lease.status().contiguous, 4);
  assert.equal(lease.status().complete, false);
  await lease.runway(42);
  assert.deepEqual(state.requests.slice(1).map(([lo]) => lo), [0, 8]);
});

test('High bitrate paused repairs advance the per-pulse byte budget on subsequent heartbeats', async (t) => {
  const MiB = 1024 ** 2;
  const { cache, args, state } = await fixture(t, { blockBytes: 2 * MiB, quotaBytes: 64 * MiB });
  state.data = Buffer.alloc(48 * MiB, 7);
  const lease = await cache.open(args);
  lease.describe({ duration: 24, quality: '4k' });
  await lease.runway(0);
  assert.equal(lease.status().contiguous, 32 * MiB);
  await lease.runway(0);
  assert.equal(lease.status().runway, 18);
  assert.equal(lease.status().complete, false);
});

test('A torn response retries the same validated episode block without opening another release', async (t) => {
  const { cache, args, state } = await fixture(t, { blockBytes: 16 });
  const lease = await cache.open(args);
  state.cut = true;
  assert.deepEqual(await get(lease, 0, 15), state.data);
  assert.deepEqual(state.requests.slice(1).map(([lo,hi]) => [lo,hi]), [[0,15],[0,15]]);
  assert.equal(lease.status().complete, true);
  assert.equal(cache.status().items.length, 1);
});

test('Larger episode prefix beats a newer small probe without overriding progress or quality', async (t) => {
  const MiB = 1024 ** 2;
  const { cache, args, media, state } = await fixture(t, { blockBytes: MiB, quotaBytes: 48 * MiB });
  state.data = Buffer.alloc(20 * MiB, 9);
  const first = await cache.open(args);
  first.describe({ quality: '4k' });
  await get(first, 0, 14 * MiB - 1);
  const second = await cache.open({
    ...args, source: { url: args.source.url + '&other' }, candidate: { ...args.candidate, key: 'small' },
  });
  second.describe({ quality: '1080p' });
  await get(second, 0, 9 * MiB - 1);
  assert.equal(cache.preferred(media, 'auto').identity, first.identity);
  assert.equal(cache.preferred(media, '1080p').identity, second.identity);
  assert.equal(cache.preferred(media, 'auto', {identity:second.identity, updatedAt:new Date().toISOString()}).identity, second.identity);
});

test('Current-title fill runs once from the playhead, wraps and respects verified blocks', async (t) => {
  const { cache, args, state } = await fixture(t);
  const lease = await cache.open(args);
  lease.describe({ duration: 8, quality: '1080p' });
  await get(lease, 4, 7);
  await lease.ahead({ paused: true });
  assert.equal(lease.status().bytes, 4);
  cache.downloads('current');
  lease.progress(4);
  await lease.ahead({ buffer: 2 });
  assert.equal(lease.status().bytes, 4);
  const run = lease.ahead({ buffer: 16 });
  assert.equal(lease.ahead({ buffer: 16 }), run);
  await run;
  assert.equal(lease.status().complete, true);
  assert.equal(lease.status().preparing, false);
  assert.deepEqual(state.requests.slice(1).map(([lo]) => lo), [4, 8, 12, 0]);
  await lease.ahead({ paused: true });
  assert.equal(state.requests.length, 5);
});

test('Paused fill follows seeks, shares foreground reads and backs off when playback resumes', async (t) => {
  const { cache, args, state } = await fixture(t);
  cache.downloads('saved');
  const lease = await cache.open(args);
  lease.describe({ duration: 8, quality: '1080p' });
  state.delay = 30;
  const run = lease.ahead({ paused: true, position: 0 });
  const foreground = get(lease, 0, 3);
  lease.ahead({ paused: true, position: 6 });
  assert.deepEqual(await foreground, state.data.subarray(0, 4));
  await run;
  assert.deepEqual(state.requests.slice(1).map(([lo]) => lo), [0, 12, 4, 8]);
  await lease.close();
  const next = await cache.open({ ...args, media: { ...args.media, episode: 3 } });
  next.describe({ duration: 8, quality: '1080p' });
  const paused = next.ahead({ paused: true });
  next.ahead({ paused: false, buffer: 0 });
  await paused;
  assert.equal(next.status().bytes, 4);
  const more = next.ahead({ paused: true });
  cache.downloads('prepare');
  await more;
  assert.equal(next.status().bytes, 8);
});

test('Speculative fill pauses for slow delivery and does not take over a foreground request', async (t) => {
  const { cache, args, state } = await fixture(t);
  cache.downloads('current');
  const lease = await cache.open(args);
  lease.describe({ duration: 0.01, quality: '1080p' });
  state.delay = 25;
  const foreground = lease.piece(0);
  await lease.ahead({ buffer: 16 });
  await foreground;
  await lease.ahead({ buffer: 16 });
  assert.equal(lease.status().bytes, 4);
  await lease.ahead({ paused: true });
  assert.equal(lease.status().complete, true);
});

test('Saved jobs never evict other media while filling or reading through the probe gateway', async (t) => {
  const { cache, args, state } = await fixture(t, { quotaBytes: 8 });
  const existing = await cache.open(args);
  await get(existing, 0, 3);
  await existing.close();
  const job = await cache.open({ ...args, media: { ...args.media, episode: 3 }, saved: true });
  const result = await job.prepare();
  assert.equal(result.bytes, 4);
  assert.match(result.warning, /Storage limit/);
  const requests = state.requests.length;
  await assert.rejects(job.piece(1), { code: 'CACHE_FULL' });
  assert.equal(state.requests.length, requests);
  await job.close();
  assert.equal(cache.status().items.length, 2);
  const foreground = await cache.open({ ...args, media: { ...args.media, episode: 5 } });
  await get(foreground, 0, 3);
  assert.equal(foreground.status().bytes, 4);
  assert.equal(cache.status().used, 8);
});

test('Saved transfers yield if playback takes the last available block mid-download', { timeout: 8000 }, async (t) => {
  const { cache, args, state } = await fixture(t, { quotaBytes: 4 });
  const job = await cache.open({ ...args, saved: true });
  const foreground = await cache.open({ ...args, media: { ...args.media, episode: 3 } });
  const started = Promise.withResolvers();
  const release = Promise.withResolvers();
  state.hold = { started, release };
  const filling = job.prepare();
  try {
    await started.promise;
    await get(foreground, 0, 3);
    await foreground.close();
  } finally {
    release.resolve();
  }
  const result = await filling;
  assert.equal(result.bytes, 0);
  assert.match(result.warning, /Storage limit/);
  await job.close();
  assert.deepEqual(cache.status().items.map((i) => i.episode), [3]);
  assert.equal(cache.status().reserved, 0);
});

test('HTTP strong identity, playback from a partial, restart, resume, offline, and no stored URL', async (t) => {
  const { cache, root, make, args, state, media } = await fixture(t);
  const first = await cache.open(args);
  first.describe({ duration: 8, quality: '1080p', transport: 'direct' });
  assert.deepEqual(await get(first, 1, 4), state.data.subarray(1, 5));
  assert.equal(first.status().bytes, 8);
  assert.equal(first.status().runway, 4);
  assert.equal(first.status().complete, false);
  assert.deepEqual(cache.candidates(media), []);
  await first.close();
  await cache.close();
  const next = make();
  assert.equal(next.status().used, 8);
  const resumed = await next.open(args);
  assert.equal(resumed.identity, first.identity);
  assert.deepEqual(await get(resumed, 0, 5), state.data.subarray(0, 6));
  assert.equal(resumed.status().networkBytes, 0);
  await resumed.prepare();
  assert.deepEqual(
    state.requests.filter((r) => r[2]),
    [
      [0, 3, state.etag],
      [4, 7, state.etag],
      [8, 11, state.etag],
      [12, 15, state.etag],
    ],
  );
  assert.equal(resumed.status().complete, true);
  await resumed.close();
  await next.close();
  for (const name of readdirSync(root).filter((n) => n.endsWith('.json')))
    assert.doesNotMatch(readFileSync(join(root, name), 'utf8'), /127\.0\.0\.1|private=example|contentA/);
  const offline = make();
  const [candidate] = offline.candidates(media);
  assert.equal(candidate.key, args.candidate.key);
  assert.deepEqual(offline.candidates({ ...media, episode: 3 }), []);
  const before = state.requests.length;
  const local = await offline.open({ media, candidate });
  assert.deepEqual(await get(local, 0, 15), state.data);
  assert.equal(state.requests.length, before);
  await local.close();
  assert.equal(offline.clear().used, 0);
});

test('A changed ETag, redirect or content-range cannot splice releases. A weak validator streams only.', async (t) => {
  const { cache, args, state } = await fixture(t);
  const first = await cache.open(args);
  await get(first, 0, 3);
  state.etag = '"contentB"';
  state.data = Buffer.alloc(16, 97);
  await assert.rejects(first.prepare(), { code: 'CACHE_IDENTITY' });
  await first.close();
  const second = await cache.open(args);
  assert.notEqual(second.identity, first.identity);
  assert.deepEqual(await get(second, 0, 3), Buffer.alloc(4, 97));
  state.wrongRange = true;
  await assert.rejects(second.prepare(), { code: 'CACHE_RANGE' });
  state.wrongRange = false;
  state.redirect = true;
  await assert.rejects(second.prepare(), { code: 'CACHE_RANGE' });
  await second.close();
  state.redirect = false;
  state.etag = 'W/"contentB"';
  const weak = await cache.open(args);
  assert.equal(weak.source.url, args.source.url);
  assert.equal(weak.identity, null);
  assert.equal(weak.status().cacheable, false);
  await assert.rejects(weak.prepare(), { code: 'CACHE_VALIDATOR' });
});

test('TorrServer identity binds hash, chosen file index, path, size, title and episode', async (t) => {
  const { cache, args, state } = await fixture(t);
  const torrent = {
    ...args,
    file: { id: 2, path: 'test/S01E02.mkv', length: 16 },
    candidate: { key: 'abc', infoHash: 'a'.repeat(40) },
  };
  const a = await cache.open(torrent);
  await get(a, 0, 3);
  await a.close();
  assert.equal(state.requests.length, 1);
  for (const patch of [
    { file: { ...torrent.file, id: 3 } },
    { file: { ...torrent.file, path: 'test/Other.S01E02.mkv' } },
    { file: { ...torrent.file, length: 17 } },
    { candidate: { ...torrent.candidate, infoHash: 'f'.repeat(40) } },
    { media: { ...args.media, episode: 3 } },
    { media: { ...args.media, id: 'another' } },
  ]) {
    const b = await cache.open({ ...torrent, ...patch });
    assert.notEqual(b.identity, a.identity);
    assert.equal(b.status().bytes, 0);
    await b.close();
  }
  const c = await cache.open(torrent);
  assert.deepEqual(await get(c, 0, 3), state.data.subarray(0, 4));
  assert.equal(state.requests.length, 1);
});

test('Quota is global, concurrent requests reserve space, overflow is partial, Clear respects pins', async (t) => {
  const { cache, root, args, state } = await fixture(t, { quotaBytes: 8 });
  const first = await cache.open(args);
  const second = await cache.open({ ...args, media: { ...args.media, episode: 3 } });
  const reads = await Promise.all([get(first, 0, 3), get(first, 4, 7), get(second, 0, 3), get(second, 4, 7)]);
  assert.deepEqual(reads[0], state.data.subarray(0, 4));
  assert.equal(cache.status().used, 8);
  assert.equal(cache.status().reserved, 0);
  assert.ok(blocks(root).reduce((n, path) => n + statSync(path).size, 0) <= 8);
  assert.equal(cache.clear().used, 8);
  assert.match(cache.status().warning, /protected/);
  assert.equal((await first.prepare()).complete, false);
  assert.match(first.status().warning, /partially/);
  await first.close();
  await second.close();
  assert.equal(cache.clear().used, 0);
  const large = await cache.open(args);
  large.describe({ duration: 8, quality: '4k' });
  const partial = await large.prepare(4);
  assert.equal(partial.complete, false);
  assert.equal(partial.bytes, 8);
  assert.equal(partial.contiguous, 0);
  assert.equal(partial.runway, 4);
});
test('Offline films have their own space, and neither side clears the other', async (t) => {
  const { cache, args, make } = await fixture(t, { quotaBytes: 16, offlineBytes: 20 });
  assert.equal(OFFLINE_QUOTA, 20_000_000_000);
  assert.throws(() => new MediaCache(dir(t), { offlineBytes: OFFLINE_QUOTA + 1 }), RangeError);
  const save = async (episode, offline, extra) => {
    const lease = await cache.open({ ...args, ...extra, media: { ...args.media, episode }, saved: offline, offline });
    lease.describe({ duration: 8, quality: '1080p', transport: 'prepare' });
    const result = await lease.prepare();
    await lease.close();
    return result;
  };
  assert.equal((await save(1, false)).complete, true);
  assert.equal((await save(2, true)).complete, true, 'a full streaming cache does not stop it');
  let now = cache.status();
  assert.deepEqual([now.used, now.available, now.offline], [16, 0, { used: 16, quota: 20, available: 4 }]);
  const third = await save(3, true);
  assert.equal(third.complete, false);
  assert.match(third.warning, /offline films is full/);
  assert.equal((await save(4, false)).complete, true, 'streaming replaces its own oldest copy');
  now = cache.status();
  assert.deepEqual(now.items.filter((item) => item.bytes).map((item) => item.episode).sort(), [2, 3, 4]);
  assert.deepEqual([now.used, now.offline.used], [16, 20]);
  await assert.rejects(save(5, true, { limitBytes: 15 }), { code: 'FILTER' });
  assert.ok(![...cache.records.values()].some((r) => r.meta.episode === 5));
  await cache.close();
  now = make().status();
  assert.deepEqual([now.used, now.offline.used], [16, 20], 'the two spaces survive a restart');
});

test('A bare content checksum is not a validator for an ordinary host', async (t) => {
  const { cache, args, state } = await fixture(t);
  state.etag = '40d76762550e0abc8b711ed9097023f5';
  const lease = await cache.open(args);
  assert.equal(lease.identity, null);
  assert.match(lease.status().warning, /no strong validator/);
  await lease.close();
});

test('A long save rides out a busy server, but never a changed file', async (t) => {
  const { cache, args, state } = await fixture(t, { quotaBytes: 64 });
  state.busy = 2;
  const lease = await cache.open({ ...args, saved: true });
  lease.describe({ duration: 8, quality: '1080p', transport: 'prepare' });
  assert.equal((await lease.prepare()).complete, true);
  assert.equal(state.busy, 0);
  await lease.close();
  // A film for the offline list comes in one long request, picked up where it broke off.
  const asking = state.requests.length;
  state.cut = true;
  const film = await cache.open({ ...args, media: { ...args.media, episode: 8 }, saved: true, offline: true });
  film.describe({ duration: 8, quality: '1080p', transport: 'prepare' });
  assert.equal((await film.prepare()).complete, true);
  assert.deepEqual(state.requests.slice(asking).map(([start, end]) => [start, end]), [[0, 0], [0, 15], [8, 15]]);
  assert.deepEqual(await get(film, 0, 15), state.data);
  await film.close();
  state.data = Buffer.from('fedcba9876543210');
  const changed = await cache.open({ ...args, media: { ...args.media, episode: 9 }, saved: true });
  state.etag = '"contentB"';
  const asked = state.requests.length;
  await assert.rejects(changed.prepare(), { code: 'CACHE_IDENTITY' });
  assert.equal(state.requests.length, asked + 1);
  await changed.close();
});

test('Completed titles evicted before unfinished, age setting persists, low space preserves streaming', async (t) => {
  let free = 100;
  const { cache, args, state, make } = await fixture(t, {
    quotaBytes: 8,
    reserveBytes: 10,
    freeBytes: () => free,
  });
  for (const episode of [1, 2, 3]) {
    const lease = await cache.open({ ...args, media: { ...args.media, episode } });
    lease.describe({ duration: 8, quality: '1080p' });
    lease.progress(episode === 2 ? 8 : 3);
    await get(lease, 0, 3);
    await lease.close();
  }
  assert.deepEqual(
    cache
      .status()
      .items.map((r) => r.episode)
      .sort(),
    [1, 3],
  );
  free = 11;
  const s = await cache.open(args);
  assert.deepEqual(await get(s, 4, 7), state.data.subarray(4, 8));
  assert.equal(s.status().bytes, 0);
  assert.match(s.status().warning, /Low disk/);
  await s.close();
  cache.retention(7);
  await cache.close();
  const again = make();
  assert.equal(again.status().retentionDays, 7);
  assert.throws(() => again.retention(-1));
});
test('Interrupted staging and stale lock reclaimed; bad block digest re-fetched before playback', async (t) => {
  const { cache, root, args, state, make } = await fixture(t);
  const s = await cache.open(args);
  await get(s, 0, 3);
  await s.close();
  await cache.close();
  const [path] = blocks(root);
  writeFileSync(path, 'FAIL');
  writeFileSync(path + '.part', 'crash');
  const { owner } = JSON.parse(readFileSync(join(root, '.goster-cache-v1')));
  writeFileSync(join(root, owner + '-writer'), JSON.stringify({ pid: 2_000_000_000 }));
  const next = make();
  assert.equal(next.active, true);
  assert.equal(next.status().used, 4);
  assert.deepEqual(
    readdirSync(root).filter((n) => n.endsWith('.part')),
    [],
  );
  const resumed = await next.open(args);
  assert.deepEqual(await get(resumed, 0, 3), state.data.subarray(0, 4));
  assert.equal(resumed.status().networkBytes, 4);
});
test('Prepare cancellation releases pins and reservations while retaining previous verified blocks', async (t) => {
  const { cache, args, state } = await fixture(t);
  const abort = new AbortController();
  const lease = await cache.open({ ...args, signal: abort.signal });
  await get(lease, 0, 3);
  state.delay = 200;
  const preparing = lease.prepare();
  await assert.rejects(lease.prepare(), { code: 'CACHE_BUSY' });
  await wait(20);
  abort.abort();
  await assert.rejects(preparing);
  await lease.close();
  assert.equal(cache.status().used, 4);
  assert.equal(cache.status().reserved, 0);
  assert.equal(cache.status().items[0].pinned, false);
  const count = state.requests.length;
  await wait(250);
  assert.equal(state.requests.length, count);
});

test(
  'Windows real magnet → partial → close → full Prepare → offline decode without peers',
  {
    skip: process.platform !== 'win32' || !existsSync(new URL('../.runtime/EngineJob.exe', import.meta.url)),
    timeout: 60000,
  },
  async (t) => {
    const root = dir(t);
    const buffer = await sample({ duration: 12 });
    const seedPeer = await seed(
      {
        'Series.S01E01.1080p.mkv': Buffer.alloc(32 * 1024 ** 2),
        'Series.S01E02.1080p.mkv': buffer,
      },
      { metadata: true },
    );
    const engine = new Engine({ localOnly: true, trackers: [seedPeer.announce] });
    const media = { id: 'series', season: 1, episode: 2 };
    const candidate = { key: 'two', infoHash: seedPeer.hash };
    let cache = new MediaCache(root);
    try {
      const files = await engine.open({ hash: seedPeer.hash });
      const file = files.find((f) => f.name.includes('S01E02'));
      const source = engine.stream(file.id);
      const first = await cache.open({ media, candidate, file, source });
      await get(first, 0, 131071);
      assert.ok(first.status().bytes > 0 && first.status().bytes < file.length);
      await cache.close();
      cache = new MediaCache(root);
      const second = await cache.open({ media, candidate, file, source });
      const format = await promisify(execFile)(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'stream=width,height', '-of', 'json', second.source.url],
        { windowsHide: true, timeout: 12000 },
      );
      assert.equal(JSON.parse(format.stdout).streams[0].height, 1080);
      second.describe({ quality: '1080p', duration: 12 });
      const status = await second.prepare();
      assert.equal(status.complete, true);
      assert.equal(status.bytes, buffer.length);
      assert.equal(cache.status().used, buffer.length);
      assert.ok(seedPeer.stats().sent < seedPeer.stats().total);
    } finally {
      await cache.close();
      await engine.stop();
      seedPeer.close();
    }
    const offline = new MediaCache(root);
    try {
      const [candidate] = offline.candidates(media);
      const local = await offline.open({ media, candidate });
      await promisify(execFile)(
        'ffmpeg',
        [
          '-v',
          'error',
          '-nostdin',
          '-ss',
          '6',
          '-i',
          local.source.url,
          '-t',
          '1',
          '-map',
          '0:v:0',
          '-map',
          '0:a:1',
          '-f',
          'null',
          '-',
        ],
        { windowsHide: true, timeout: 12000 },
      );
      assert.equal(local.status().networkBytes, 0);
      assert.ok(local.status().hitBytes > 0);
      assert.equal(seedPeer.stats().connections, 0);
    } finally {
      await offline.close();
    }
  },
);
test('The PC protects a separate 10 GB private allowance before accepting media writes', async (t) => {
  const folder = dir(t);
  const data = join(folder, 'library.json');
  writeFileSync(data, '{}');
  const info = privateStorage(folder);
  assert.equal(info.used, 2);
  assert.equal(DATA_ALLOWANCE, 10_000_000_000);
  const cache = new MediaCache(dir(t), { freeBytes: () => DATA_ALLOWANCE + 2 * 1024 ** 3 + 100 });
  t.after(() => cache.close());
  cache.protectPrivate(info);
  assert.equal(cache.status().available, 102);
  assert.equal(cache.status().quota, 90_000_000_000);
  assert.match(cache.room(103), /Low disk/);
  cache.clear();
  assert.equal(readFileSync(data, 'utf8'), '{}');
});

test('a PID reused after restart does not hide the managed cache or block a future writer', async (t) => {
  const { root, cache, make, args } = await fixture(t);
  const stream = await cache.open(args);
  await get(stream, 0, 3);
  await stream.close();
  await cache.close();
  const { owner } = JSON.parse(readFileSync(join(root, '.goster-cache-v1')));
  const writer = join(root, owner + '-writer');
  writeFileSync(writer, JSON.stringify({ pid: process.pid }), { flag: 'wx' });
  const previousBoot = new Date(performance.timeOrigin - 3600000);
  utimesSync(writer, previousBoot, previousBoot);
  const restored = make();
  assert.ok(restored.active);
  assert.equal(restored.status().used, 4);
  assert.equal(make().active, false);
  await restored.close();
  assert.ok(make().active);
});

test('Windows PID reuse is checked against creation time without stopping a live process',
  { skip: process.platform !== 'win32' }, async t => {
    const root = dir(t);
    const cache = new MediaCache(root);
    await cache.close();
    const { owner } = JSON.parse(readFileSync(join(root, '.goster-cache-v1')));
    const writer = join(root, owner + '-writer');
    writeFileSync(writer, JSON.stringify({ pid: process.ppid }), { flag:'wx' });
    const occupied = new MediaCache(root);
    assert.equal(occupied.active, false);
    await occupied.close();
    utimesSync(writer, new Date(0), new Date(0));
    const recovered = new MediaCache(root);
    assert.ok(recovered.active);
    assert.doesNotThrow(() => process.kill(process.ppid, 0));
    await recovered.close();
  });
