import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { broker } from '../server/broker.mjs';
import { CACHE_QUOTA, OFFLINE_QUOTA } from '../server/cache.mjs';
import { offlineLibrary } from '../server/offline.mjs';
import { preparationRecord } from '../server/prepare-resume.mjs';

const id = 'charade-1963';
const owner = 'a'.repeat(24);
const db = { catalog: () => [], items: () => [], progress: () => null };
const sha = (data) => createHash('sha256').update(data).digest('hex');

function setup(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-cache-status-'));
  const cacheDirectory = join(directory, 'media');
  const list = join(directory, 'offline-v1.json');
  // A previously completed automatic pick survives turning off new picks.
  // Balancing against a missing cache would mistakenly remove it.
  writeFileSync(list, JSON.stringify({
    version: 1, classics: false, paused: false, skipped: [], titles: [{ id, auto: true, added: 1 }],
  }));
  const offline = offlineLibrary(directory, join(directory, 'covers'), db);
  let player;
  t.after(async () => {
    await player?.close();
    offline.close();
    rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
  });
  return {
    directory, cacheDirectory,
    start(options) {
      player = broker({}, db, { directory, offline, protectData: true, resumeDelayMs: 60000, ...options });
      player.restore();
      return player;
    },
  };
}

for (const mode of ['missing drive', 'wrong owner']) {
  test(mode + ' leaves preparation and offline records intact during startup and background checks', async (t) => {
    const { directory, cacheDirectory, start } = setup(t);
    const cacheUnavailable = 'The assigned media drive is unavailable.';
    const options = mode === 'missing drive' ? { cacheUnavailable } : { cacheDirectory, cacheOwner: 'b'.repeat(24) };
    if (options.cacheDirectory) {
      mkdirSync(cacheDirectory);
      writeFileSync(join(cacheDirectory, '.goster-cache-v1'), JSON.stringify({ owner }));
      writeFileSync(join(cacheDirectory, owner + '-preferences.json'), JSON.stringify({ days: 7, downloadMode: 'saved' }));
    }
    assert.ok(preparationRecord(directory).save({ key: '1'.repeat(64), identity: '2'.repeat(64) }));
    const snapshot = () => readdirSync(directory, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name)).sort()
      .map((path) => [path, readFileSync(path)]);
    const before = snapshot();
    const player = start(options);
    const status = await player.api('cache');
    assert.ok(status.warning);
    if (options.cacheUnavailable) assert.equal(status.warning, cacheUnavailable);
    assert.equal(status.quota, CACHE_QUOTA);
    assert.equal(status.offline.quota, OFFLINE_QUOTA);
    assert.equal(status.available, 0);
    assert.equal(status.offline.available, 0);
    assert.equal(status.preparation, null);
    assert.equal((await player.api('offline', { list: true })).unavailable, true);
    await player.api('offline-pulse', {});
    assert.equal((await player.api('warm', { id })).disabled, true);
    assert.equal((await player.api('sync-downloads', {})).disabled, true);
    await assert.rejects(player.api('offline', { action: 'remove', id }), { code: 'CACHE' });
    await assert.rejects(player.api('cache', { action: 'clear' }), { code: 'CACHE' });
    await assert.rejects(player.api('prepare', { id, background: true, resumeOnStartup: true }), { code: 'CACHE' });
    assert.equal(player.busy, false);
    assert.deepEqual(snapshot(), before);
  });
}

test('the assigned cache protects listed films before the first retention pass', async (t) => {
  const { cacheDirectory, start } = setup(t);
  mkdirSync(cacheDirectory);
  writeFileSync(join(cacheDirectory, '.goster-cache-v1'), JSON.stringify({ owner }));
  const file = (name) => join(cacheDirectory, owner + '-' + name);
  writeFileSync(file('preferences.json'), JSON.stringify({ days: 7, downloadMode: 'current' }));
  const data = Buffer.from('test');
  const reference = '3'.repeat(64);
  const identity = sha(JSON.stringify([[id, null, null, null], reference, null, data.length, data.length]));
  writeFileSync(file(identity + '.json'), JSON.stringify({
    version: 1, id, identity, reference, fileIndex: null, total: data.length, block: data.length,
    key: '4'.repeat(64), cut: '', quality: '1080p', offline: true, preparedAt: 1, updatedAt: 1,
  }));
  writeFileSync(file(identity + '-0-' + sha(data) + '.block'), data);
  const player = start({ cacheDirectory, cacheOwner: owner });
  const status = await player.api('cache');
  assert.equal(status.warning, '');
  assert.equal(status.retentionDays, 7);
  assert.equal(status.downloadMode, 'current');
  assert.equal(status.offline.used, data.length);
  const { items } = await player.api('offline', { list: true });
  assert.equal(items.length, 1);
  assert.equal(items[0].id, id);
  assert.equal(items[0].complete, true);
});
