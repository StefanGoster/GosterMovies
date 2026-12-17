import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { createUpdater, clean, git, validateLock, relation, validCommit } from '../server/updates.mjs';
import { backup, healthy, start, switchAndRestart, validateState } from '../tools/update-runner.mjs';
import { startHost } from '../server/main.mjs';

const root = resolve(import.meta.dirname, '..');
const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
const write = (path, value) => writeFileSync(path, JSON.stringify(value));
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), 'goster-update-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  return dir;
}
const original = {
  version: 1,
  revision: 2,
  appliedUpdates: ['marker'],
  catalogAdditions: [],
  entries: {
    'insomnia-2002': {
      revision: 1,
      value: {
        status: 'possible',
        watchlist: true,
        rating: null,
        note: 'test',
        inspo: true,
        inspoNote: 'test',
        inspoTags: ['lighting'],
      },
    },
  },
  progress: { 'insomnia-2002//': { id: 'insomnia-2002', position: 13, duration: 2000, revision: 2 } },
};
test('version and package validation rejects arbitrary source URLs and unpinned dependencies', () => {
  const pkg = load(join(root, 'package.json')),
    lock = load(join(root, 'package-lock.json'));
  validateLock(pkg, lock);
  lock.packages['node_modules/shaka-player'].resolved = 'https://example.invalid/file.tgz';
  assert.throws(() => validateLock(pkg, lock));
  assert.ok(!validCommit('main'));
  assert.ok(!validCommit('https://example.invalid/'));
  assert.ok(!validCommit('a'.repeat(40) + ' -c user.name=no'));
});

test('a staged application must preserve history, Inspo, catalog, progress and settings before a restart', async (t) => {
  const dir = temporary(t);
  write(join(dir, 'library.json'), original);
  write(join(dir, 'config.json'), { addons: [] });
  write(join(dir, 'source-health-v1.json'), { private: true });
  write(join(dir, 'scene-anchors.json'), { private: true });
  mkdirSync(join(dir, 'media-cache'));
  write(join(dir, 'media-cache', 'fragment'), [1, 2, 3]);
  const snapshot = backup(dir, 'a'.repeat(40), 'b'.repeat(40));
  assert.deepEqual(snapshot.entries.sort(), ['config.json', 'library.json']);
  await validateState(root, snapshot);
  assert.deepEqual(load(join(snapshot.dir, 'library.json')), original);
  const broken = temporary(t);
  mkdirSync(join(broken, 'server'));
  writeFileSync(join(broken, 'server/library.mjs'), 'export function library(){return {snapshot:()=>({})}}');
  await assert.rejects(validateState(broken, snapshot), /compatibility/);
  assert.deepEqual(load(join(dir, 'library.json')), original);
  assert.equal(existsSync(join(snapshot.dir, 'media-cache')), false);
});

test('unavailable checks leave the host running, provider parameters never set an update target', async (t) => {
  const directory = temporary(t);
  let staged = false;
  const manager = createUpdater(
    { directory, enabled: true, busy: () => false },
    {
      inspect: async () => {
        throw Error('sensitive message');
      },
      stage: async () => {
        staged = true;
      },
    },
  );
  t.after(() => manager.close());
  await wait(5);
  assert.equal(manager.status().phase, 'error');
  assert.ok(!manager.status().message.includes('sensitive'));
  await manager.command({ action: 'apply', target: 'b'.repeat(40), url: 'https://example.invalid' });
  assert.equal(staged, false);
  assert.equal(manager.switching, false);
});

test('automatic application is opt-in and waits both before and after staging for an idle player', async (t) => {
  const directory = temporary(t);
  let active = true,
    attempts = 0,
    activated = 0;
  const sha = 'a'.repeat(40);
  const manager = createUpdater(
    { directory, enabled: true, busy: () => active },
    {
      inspect: async () => ({ latest: sha, available: true }),
      stage: async (id) => {
        assert.equal(id, sha);
        attempts++;
        active = true;
        return 'stage';
      },
      handoff: async (folder, id) => {
        assert.equal(id, sha);
        assert.equal(folder, 'stage');
        assert.equal(active, false);
        activated++;
      },
    },
  );
  t.after(() => manager.close());
  await wait(5);
  assert.equal(manager.status().auto, false);
  assert.equal(attempts, 0);
  await manager.command({ action: 'auto', auto: true });
  assert.equal(manager.status().phase, 'waiting');
  assert.equal(attempts, 0);
  active = false;
  await wait(2700);
  assert.equal(attempts, 1);
  assert.equal(activated, 0);
  assert.equal(manager.status().phase, 'waiting');
  active = false;
  await wait(2600);
  assert.equal(activated, 1);
  assert.equal(attempts, 1);
  assert.equal(manager.switching, true);
});

test('the running host, authenticated status and served browser assets match this checkout', async (t) => {
  const host = await startHost({ directory: temporary(t), port: 0, config: {} });
  t.after(() => host.close());
  await healthy(root, createUpdater({ directory: tmpdir(), enabled: false }).installed, host.origin);
});

test('detached trial host confirms build and exact asset bytes before accepting requests', async (t) => {
  const cwd = temporary(t);
  const probe = createServer();
  probe.listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  const sha = 'b'.repeat(40);
  const player = 'node_modules/shaka-player/dist/shaka-player.compiled.js';
  for (const dir of ['node_modules/shaka-player/dist', 'dist', 'server'])
    mkdirSync(join(cwd, dir), { recursive: true });
  for (const asset of ['dist/app.js', 'dist/playback.js', 'dist/host.js', player])
    write(join(cwd, asset), asset);
  writeFileSync(
    join(cwd, 'server/main.mjs'),
    [
      "import {createServer} from 'node:http'",
      "import {readFileSync} from 'node:fs'",
      'const sha=' + JSON.stringify(sha),
      "if(process.env.GM_UPDATE_TRIAL!=='1')throw Error('not a trial')",
      'const host=createServer((req,res)=>{',
      "res.setHeader('X-GosterMovies-Build',sha)",
      "if(req.url==='/'){res.setHeader('Set-Cookie','gm_session=trial');return res.end('data-pc-host src=\"host.js\"'+sha)}",
      "if(req.headers.cookie!=='gm_session=trial')return res.writeHead(401).end()",
      "if(req.url==='/api/updates')return res.end(JSON.stringify({installed:sha}))",
      "res.end(readFileSync(req.url==='/vendor/shaka.js'?" + JSON.stringify(player) + ":'dist'+req.url))",
      '})',
      'host.listen(' + port + ",'127.0.0.1')",
      "process.on('message',m=>{if(m==='accept')process.send('ready')})",
      "process.on('disconnect',()=>{host.closeAllConnections();process.exit(0)})",
      'setTimeout(()=>process.exit(1),5000).unref()',
    ].join('\n'),
  );
  let verified = false;
  await start(
    cwd,
    sha,
    () => {
      verified = true;
    },
    'http://127.0.0.1:' + port,
  );
  await wait(250);
  assert.ok(verified);
});

// Real Git operations in a fresh disposable repo. No application checkout,
// configured remote, live media, or user's private directories are accessed.
async function fixture(t) {
  const cwd = temporary(t);
  await git(cwd, 'init', '--quiet');
  writeFileSync(join(cwd, '.gitignore'), '.private/\n.runtime/\nnode_modules/\n');
  async function version(n) {
    write(join(cwd, 'source.json'), n);
    await git(cwd, 'add', '--', '.gitignore', 'source.json');
    await git(
      cwd,
      '-c',
      'user.name=Update test',
      '-c',
      'user.email=fixture@example.invalid',
      'commit',
      '-qm',
      'Fixture ' + n,
    );
    return git(cwd, 'rev-parse', 'HEAD');
  }
  const from = await version(1),
    target = await version(2);
  await git(cwd, 'checkout', '--quiet', '--detach', from);
  const directory = join(cwd, '.private');
  const work = join(cwd, '.runtime', 'update-123456');
  mkdirSync(directory);
  mkdirSync(join(work, 'candidate', 'node_modules'), { recursive: true });
  mkdirSync(join(cwd, 'node_modules'));
  write(join(directory, 'library.json'), original);
  write(join(cwd, 'node_modules', 'dependency.json'), 1);
  write(join(work, 'candidate', 'node_modules', 'dependency.json'), 2);
  return { cwd, work, snapshot: backup(directory, from, target), directory, from, target };
}
test('main behind the local build cannot downgrade it, dirty edits survive and block switching', async (t) => {
  const { cwd, from, target } = await fixture(t);
  assert.equal((await relation(cwd, from, from)).available, false);
  assert.equal((await relation(cwd, target, from)).available, false);
  assert.equal((await relation(cwd, from, target)).available, true);
  write(join(cwd, 'source.json'), 'edited');
  await assert.rejects(clean(cwd, from), /Local changes/);
  assert.equal(load(join(cwd, 'source.json')), 'edited');
});
for (const fail of [false, true])
  test(
    fail
      ? 'startup failure rolls code, dependencies and private state back'
      : 'successful staged switch retains previous code and dependencies',
    async (t) => {
      const { cwd, work, snapshot, directory, from, target } = await fixture(t);
      const launches = [];
      const success = await switchAndRestart(cwd, work, snapshot, async (path, id, confirm) => {
        launches.push(id);
        if (fail && id === target) {
          write(join(directory, 'library.json'), { broken: true });
          throw Error('synthetic startup failure');
        }
        confirm();
      });
      assert.equal(success, !fail);
      assert.deepEqual(launches, fail ? [target, from] : [target]);
      assert.equal(await git(cwd, 'rev-parse', 'HEAD'), fail ? from : target);
      assert.equal(load(join(cwd, 'source.json')), fail ? 1 : 2);
      assert.equal(load(join(cwd, 'node_modules', 'dependency.json')), fail ? 1 : 2);
      assert.deepEqual(load(join(directory, 'library.json')), original);
      assert.deepEqual(load(join(snapshot.dir, 'library.json')), original);
      assert.equal(await git(cwd, 'rev-parse', 'refs/gostermovies/previous/' + from), from);
      if (!fail) assert.equal(load(join(work, 'previous-modules', 'dependency.json')), 1);
    },
  );
