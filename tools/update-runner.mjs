/* Runs as a detached, short-lived child of this installation. Only the
 * running PC host can send the IPC acknowledgement that authorizes a switch. */
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { assertUpdate, clean, git, relation, reason, validCommit, writePrivate } from '../server/updates.mjs';

const root = resolve(import.meta.dirname, '..');
const files = (cwd) =>
  readdirSync(cwd, { withFileTypes: true })
    .filter(
      (f) =>
        f.isFile() &&
        /\.(json|db|key|pem|pfx|crt|ini|env|sqlite)$/i.test(f.name) &&
        !/(?:cache|diagnostic|source-health|fingerprint|anchor|excerpt|update-result|snapshot-manifest)/i.test(
          f.name,
        ),
    )
    .map((f) => f.name);
const same = (a, b) => existsSync(b) && lstatSync(b).isFile() && readFileSync(a).equals(readFileSync(b));

export function backup(directory, from, target) {
  const backups = join(directory, 'update-backups');
  mkdirSync(backups, { recursive: true, mode: 0o700 });
  const dir = mkdtempSync(join(backups, 'before-'));
  const entries = files(directory);
  for (const name of entries) {
    const source = join(directory, name);
    const path = join(dir, name);
    writeFileSync(path, readFileSync(source), { mode: 0o600, flag: 'wx', flush: true });
    assertUpdate(same(source, path), 'Private backup verification failed.');
  }
  const snapshot = { version: 1, from, target, entries, at: new Date().toISOString() };
  writePrivate(join(dir, 'snapshot-manifest.json'), snapshot);
  return { dir, ...snapshot };
}

// The current on-disk schema is version 1. Refuse unknown migrations. Run the
// candidate against a disposable copy, never the only backup or live files.
export async function validateState(stage, snapshot) {
  if (!snapshot.entries.includes('library.json')) return;
  const verify = mkdtempSync(join(dirname(snapshot.dir), 'verify-'));
  const db = join(verify, 'library.json');
  copyFileSync(join(snapshot.dir, 'library.json'), db);
  const check = [
    "import {library} from './server/library.mjs'",
    "import {readFileSync} from 'node:fs'",
    "import assert from 'node:assert/strict'",
    "const data=JSON.parse(readFileSync(process.argv[1]+'/library.json','utf8'))",
    'assert.equal(data.version,1)',
    'const db=library(process.argv[1])',
    'assert.deepEqual(db.snapshot(),{revision:data.revision,entries:data.entries,appliedUpdates:data.appliedUpdates??[],catalogAdditions:data.catalogAdditions??[]})',
    'for(const entry of Object.values(data.progress))assert.deepEqual(db.progress(entry),entry)',
  ].join('\n');
  try {
    await promisify(execFile)(process.execPath, ['--input-type=module', '-e', check, verify], {
      cwd: stage,
      timeout: 15000,
      windowsHide: true,
    });
    assertUpdate(same(db, join(snapshot.dir, 'library.json')), 'Unexpected private library migration.');
  } catch {
    assertUpdate(false, 'Library compatibility failed. Kept the previous build and private backup.');
  } finally {
    rmSync(verify, { recursive: true, force: true });
  }
}
function restore(directory, snapshot) {
  for (const name of snapshot.entries) {
    const source = join(snapshot.dir, name),
      dest = join(directory, name);
    if (!same(source, dest)) {
      if (existsSync(dest)) renameSync(dest, join(snapshot.dir, name + '.failed'));
      copyFileSync(source, dest);
    }
  }
}
const origin = 'http://127.0.0.1:8080';
export async function healthy(cwd, sha, url = origin) {
  const read = async (path, headers) => {
    const r = await fetch(url + path, { headers, redirect: 'error', signal: AbortSignal.timeout(2000) });
    if (!r.ok || r.headers.get('x-gostermovies-build') !== sha) throw Error('Wrong host build');
    return r;
  };
  const page = await read('/');
  const cookie = page.headers.get('set-cookie').split(';')[0];
  const html = await page.text();
  if (!html.includes('data-pc-host src="host.js"') || !html.includes(sha)) throw Error('Wrong UI build');
  const state = await (await read('/api/updates', { cookie, 'X-GosterMovies': '1' })).json();
  if (state.installed !== sha) throw Error('Wrong API version');
  for (const file of ['app.js', 'playback.js', 'host.js', 'vendor/shaka.js']) {
    const bytes = Buffer.from(await (await read('/' + file, { cookie })).arrayBuffer());
    const asset =
      file === 'vendor/shaka.js' ? 'node_modules/shaka-player/dist/shaka-player.compiled.js' : 'dist/' + file;
    if (!bytes.equals(readFileSync(join(cwd, asset)))) throw Error('Wrong asset');
  }
}

export async function start(cwd, sha, confirm, url = origin) {
  assertUpdate(/^http:\/\/127\.0\.0\.1:\d+$/.test(url), 'The update health check must use the local PC.');
  const host = spawn(process.execPath, ['server/main.mjs'], {
    cwd,
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
    env: { ...process.env, GM_UPDATE_TRIAL: '1' },
  });
  host.on('error', () => {});
  try {
    const end = Date.now() + 20000;
    while (Date.now() < end && host.exitCode === null && host.connected) {
      await sleep(250);
      try {
        await healthy(cwd, sha, url);
      } catch {
        continue;
      }
      confirm();
      const ready = once(host, 'message', { signal: AbortSignal.timeout(3000) });
      host.send('accept');
      const [reply] = await ready;
      if (reply !== 'ready') break;
      host.disconnect();
      host.unref();
      return;
    }
    throw Error('Startup timeout');
  } catch (error) {
    if (host.exitCode === null && host.pid) {
      const done = once(host, 'exit', { signal: AbortSignal.timeout(5000) }).catch(() => {});
      host.kill();
      await done;
    }
    throw error;
  }
}

// Tests supply a temporary checkout and an isolated startup probe.
export async function switchAndRestart(cwd, work, snapshot, launch = start) {
  const { from, target } = snapshot;
  const directory = join(cwd, '.private');
  const previous = join(work, 'previous-modules');
  const next = join(work, 'candidate', 'node_modules');
  const modules = join(cwd, 'node_modules');
  const result = join(directory, 'update-result.json');
  const verify = () => {
    for (const name of snapshot.entries)
      assertUpdate(
        same(join(snapshot.dir, name), join(directory, name)),
        'A private file changed during startup.',
      );
  };
  let switched = false,
    saved = false,
    moved = false;
  try {
    await clean(cwd, from);
    verify();
    // Do not fast-forward, reset, or rewrite the user's local branch. A durable
    // reference also protects the prior commit after successive detached updates.
    await git(cwd, 'update-ref', 'refs/gostermovies/previous/' + from, from);
    await git(cwd, 'checkout', '--quiet', '--detach', '--no-overwrite-ignore', target);
    switched = true;
    renameSync(modules, previous);
    saved = true;
    renameSync(next, modules);
    moved = true;
    writePrivate(result, { previous: from, installed: target, stage: work, backup: snapshot.dir });
    await launch(cwd, target, verify);
    return true;
  } catch (error) {
    if (moved) renameSync(modules, next);
    if (saved) renameSync(previous, modules);
    if (switched) {
      await git(cwd, 'checkout', '--quiet', '--detach', '--no-overwrite-ignore', from);
      restore(directory, snapshot);
    }
    writePrivate(result, {
      failed: from,
      target,
      stage: work,
      backup: snapshot.dir,
      message: reason(error, 'Update startup failed. Restored the previous version.'),
    });
    await launch(cwd, from, () => {});
    return false;
  }
}

async function run() {
  const [stage, from, target] = process.argv.slice(2);
  try {
    assertUpdate(
      validCommit(from) && validCommit(target) && /^update-[a-z0-9]{6}$/i.test(stage),
      'Invalid update.',
    );
    const work = join(root, '.runtime', stage);
    const candidate = join(work, 'candidate');
    assertUpdate(
      lstatSync(work).isDirectory() && lstatSync(candidate).isDirectory(),
      'Invalid update folder.',
    );
    await clean(root, from);
    await clean(candidate, target);
    assertUpdate((await relation(root, from, target)).available, 'Unverified update blocked.');
    const snapshot = backup(join(root, '.private'), from, target);
    await validateState(candidate, snapshot);
    const parent = process.ppid;
    const decision = once(process, 'message', { signal: AbortSignal.timeout(15000) });
    process.send({ ok: true });
    const [ack] = await decision;
    if (ack !== 'switch') return;
    await new Promise((resolve) => process.send('armed', resolve));
    process.disconnect();
    for (let i = 0; i < 150; i++) {
      try {
        process.kill(parent, 0);
      } catch (error) {
        if (error.code === 'ESRCH') await switchAndRestart(root, work, snapshot);
        return;
      }
      await sleep(100);
    }
  } catch (error) {
    if (process.connected)
      process.send({ ok: false, message: reason(error, 'Could not validate the staged version.') });
  }
}
if (process.send && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await run();
