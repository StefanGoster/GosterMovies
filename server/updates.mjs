/* The updater has no input path from catalog, playback, metadata or providers.
 * Only a descendant of this installation on the fixed upstream main is eligible. */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const devNull = '/dev/null';
const root = resolve(import.meta.dirname, '..');
const repo = 'https://github.com/StefanGoster/GosterMovies.git';
const everySixHours = 6 * 60 * 60 * 1000;
const getOutput = promisify(execFile);
const childOptions = { windowsHide: true, timeout: 30000, maxBuffer: 2 * 1024 ** 2 };
const gitOptions = [
  '-c',
  'core.hooksPath=' + devNull,
  '-c',
  'http.followRedirects=false',
  '-c',
  'credential.helper=',
  '-c',
  'fetch.recurseSubmodules=false',
  '-c',
  'protocol.ext.allow=never',
];

export function validCommit(value) {
  return typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
}
export function assertUpdate(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { updateError: true });
}
export function reason(error, otherwise) {
  // Never return raw URLs, environment data, paths or process output to the browser.
  return error.updateError ? error.message : otherwise;
}
export async function git(cwd, ...args) {
  const env = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: devNull,
  };
  for (const name of [
    'GIT_DIR',
    'GIT_INDEX_FILE',
    'GIT_WORK_TREE',
    'GIT_CONFIG_COUNT',
    'GIT_CONFIG_PARAMETERS',
  ])
    delete env[name];
  return (await getOutput('git', [...gitOptions, ...args], { ...childOptions, cwd, env })).stdout.trim();
}
function commitAtLaunch() {
  try {
    const commit = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], {
      cwd: root,
      windowsHide: true,
      timeout: 2000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    if (validCommit(commit)) return commit;
  } catch {}
  return 'unknown';
}
const installed = commitAtLaunch();

async function contains(cwd, ancestor, descendant) {
  try {
    await git(cwd, 'merge-base', '--is-ancestor', ancestor, descendant);
    return true;
  } catch (error) {
    if (error.code === 1) return false;
    throw error;
  }
}

export async function relation(cwd, from, latest) {
  assertUpdate(validCommit(from) && validCommit(latest), 'Cannot verify the application version.');
  if (latest === from || (await contains(cwd, latest, from)))
    return {
      latest,
      available: false,
      message: latest === from ? 'Up to date.' : 'This build already includes main.',
    };
  if (!(await contains(cwd, from, latest)))
    return { latest, available: false, message: 'Local work differs from main. Merge it before updating.' };
  return { latest, available: true, message: 'An update is available.' };
}

async function inspect() {
  assertUpdate(validCommit(installed), 'Open the installed Git checkout to use updates.');
  assertUpdate(
    (await git(root, 'ls-remote', '--get-url', repo)) === repo,
    'Repository URL override blocked.',
  );
  // Resolve main to an immutable commit. Do not change branches or tracking refs on a check.
  const latest = (await git(root, 'ls-remote', '--exit-code', '--refs', repo, 'refs/heads/main')).split(
    /\s+/,
  )[0];
  assertUpdate(validCommit(latest), 'Unable to verify the published version.');
  try {
    await git(root, 'cat-file', '-e', latest + '^{commit}');
  } catch {
    await git(root, 'fetch', '--no-tags', '--no-write-fetch-head', repo, latest);
  }
  return relation(root, installed, latest);
}

export async function clean(cwd, expected) {
  const head = await git(cwd, 'rev-parse', '--verify', 'HEAD');
  assertUpdate(
    head === expected && !(await git(cwd, 'status', '--porcelain', '--untracked-files=normal')),
    'Local changes detected. Your work is untouched. Commit or set it aside before updating.',
  );
}

export function validateLock(pkg, lock) {
  assertUpdate(
    pkg.name === 'goster-movies' &&
      pkg.private === true &&
      lock.name === pkg.name &&
      lock.lockfileVersion === 3 &&
      lock.packages?.['node_modules/shaka-player']?.version === pkg.dependencies?.['shaka-player'] &&
      /^\d+\.\d+\.\d+$/.test(pkg.dependencies?.['shaka-player']),
    'Unexpected package or lockfile.',
  );
  for (const [key, item] of Object.entries(lock.packages)) {
    if (!key) continue;
    assertUpdate(
      /^node_modules\/[a-zA-Z0-9_.@\/-]+$/.test(key) &&
        !key.includes('..') &&
        /^https:\/\/registry\.npmjs\.org\/[a-zA-Z0-9_@.\/-]+\.tgz$/.test(item.resolved) &&
        /^sha512-[A-Za-z0-9+/]{86}==$/.test(item.integrity) &&
        !item.link,
      'Unpinned update dependency.',
    );
  }
}

const pins = {
  'TorrServer-windows-amd64.exe': 'aaedd084184a25356f2c2b8aaaff411a3106f63919c8ff3203dd4b52a12b3d74',
  'TorrServer-gst-windows-amd64.exe': '608998b91c8e726987ea799d8b943c8c0a2092a83ee7674e5a2484b1a9e2ae82',
};
function fileDigest(path) {
  assertUpdate(lstatSync(path).isFile(), 'Expected regular installed files.');
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

async function stage(latest) {
  await clean(root, installed);
  assertUpdate((await relation(root, installed, latest)).available, 'This update cannot be applied safely.');
  const list = await git(root, 'ls-tree', '-r', '-z', latest);
  for (const row of list.split('\0').filter(Boolean)) {
    const [, path] = row.split('\t');
    assertUpdate(
      /^100(644|755) blob /.test(row) &&
        !!path &&
        !/(^|\/)(\.private|\.runtime|\.git|\.npmrc|node_modules)(\/|$)/i.test(path) &&
        !/[\\:]/.test(path),
      'Unsupported or protected files in the update.',
    );
  }
  const dir = mkdtempSync(join(root, '.runtime', 'update-'));
  const candidate = join(dir, 'candidate');
  mkdirSync(candidate);
  await git(candidate, 'init', '--quiet');
  await git(candidate, 'fetch', '--no-tags', root, latest);
  await git(candidate, 'checkout', '--quiet', '--detach', latest);
  const excludes = readFileSync(join(candidate, '.gitignore'), 'utf8').split(/\r?\n/);
  assertUpdate(
    ['.private/', '.runtime/', 'node_modules/', '.env', '*.torrent'].every((x) => excludes.includes(x)),
    'The candidate does not protect private application files.',
  );
  for (const name of [
    'server/main.mjs',
    'server/updates.mjs',
    'server/engine.mjs',
    'server/library.mjs',
    'server/broker.mjs',
    'dist/index.html',
    'dist/host.js',
    'dist/playback.js',
    'dist/video-store-3d.js',
    'tools/launch.mjs',
    'tools/update-runner.mjs',
    'test/ui-integration.test.mjs',
    'test/updates.test.mjs',
  ])
    assertUpdate(existsSync(join(candidate, name)), 'Update is missing required PC application files.');
  const read = (name) => JSON.parse(readFileSync(join(candidate, name), 'utf8'));
  validateLock(read('package.json'), read('package-lock.json'));
  const engineChanges = await git(
    root,
    'diff',
    '--name-only',
    installed,
    latest,
    '--',
    'tools/install-engine.ps1',
    'server/EngineJob.cs',
  );
  assertUpdate(!engineChanges, 'Engine change requires a verified manual install.');
  mkdirSync(join(candidate, '.runtime'));
  for (const name of [...Object.keys(pins), 'EngineJob.exe']) {
    const file = join(root, '.runtime', name);
    if (pins[name])
      assertUpdate(
        fileDigest(file) === pins[name],
        'Pinned engine checksum mismatch. Repair the PC installation.',
      );
    copyFileSync(file, join(candidate, '.runtime', name));
  }
  const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
  const run = (args) =>
    getOutput(process.execPath, args, { ...childOptions, cwd: candidate, timeout: 240000 });
  try {
    await run([
      npm,
      'ci',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
      '--prefer-offline',
      '--include=dev',
      '--registry=https://registry.npmjs.org/',
    ]);
  } catch {
    assertUpdate(false, 'Dependency installation failed. The running version is unchanged.');
  }
  try {
    await run(['--test', 'test/*.test.mjs']);
  } catch {
    assertUpdate(false, 'The candidate failed the PC regression suite. The current version is unchanged.');
  }
  await clean(candidate, latest);
  return dir;
}

export function writePrivate(path, value) {
  writeFileSync(path + '.tmp', JSON.stringify(value), { mode: 0o600, flush: true });
  renameSync(path + '.tmp', path);
}

async function handoff(dir, latest, shutdown) {
  const child = spawn(process.execPath, ['tools/update-runner.mjs', basename(dir), installed, latest], {
    cwd: root,
    windowsHide: true,
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  const signal = AbortSignal.timeout(30000);
  try {
    const [ready] = await once(child, 'message', { signal });
    if (!ready.ok) assertUpdate(false, ready.message);
    const armed = once(child, 'message', { signal });
    child.send('switch');
    const [reply] = await armed;
    assertUpdate(reply === 'armed', 'Restart helper did not confirm the update.');
    child.unref();
    await shutdown();
  } catch (error) {
    if (child.connected) child.disconnect();
    throw error;
  }
}

// Injected operations are used only by isolated unit tests, never supplied by HTTP.
export function createUpdater({ directory, enabled, busy, shutdown }, operations = {}) {
  const preferences = join(directory, 'update-settings.json');
  const result = join(directory, 'update-result.json');
  let auto = false,
    prior;
  if (enabled) {
    try {
      auto = JSON.parse(readFileSync(preferences, 'utf8')).auto === true;
    } catch {}
    try {
      prior = JSON.parse(readFileSync(result, 'utf8'));
    } catch {}
  }
  let trial = enabled && process.send && process.env.GM_UPDATE_TRIAL === '1';
  const state = {
    installed,
    latest: null,
    available: false,
    auto,
    phase: 'idle',
    checkedAt: null,
    message: prior?.failed === installed ? prior.message : '',
  };
  const status = () => ({ ...state });
  let closed = false,
    interval,
    pending,
    running = false;
  function failure(error, fallback) {
    state.phase = 'error';
    state.message = reason(error, fallback);
  }
  async function apply() {
    if (closed || running || trial || !state.available) return;
    if (busy()) {
      state.phase = 'waiting';
      state.message = 'Queued until playback and preparation finish.';
      return;
    }
    running = true;
    state.phase = 'staging';
    state.message = 'Validating the update in a separate folder…';
    try {
      pending ??= await (operations.stage ?? stage)(state.latest);
      if (closed) return;
      if (busy()) {
        state.phase = 'waiting';
        state.message = 'Update ready. Waiting for the player to become idle.';
        return;
      }
      state.phase = 'restarting';
      state.message = 'Backing up the library and restarting…';
      await (operations.handoff ?? handoff)(pending, state.latest, shutdown);
    } catch (error) {
      failure(error, 'Update could not start. The current installation is unchanged.');
    } finally {
      running = false;
    }
  }
  async function check() {
    if (closed || trial || !['idle', 'error'].includes(state.phase)) return;
    state.phase = 'checking';
    state.message = 'Checking for updates…';
    try {
      const info = await (operations.inspect ?? inspect)();
      if (info.latest !== state.latest) pending = undefined;
      Object.assign(state, info, { phase: 'idle', checkedAt: new Date().toISOString() });
      if (prior?.failed === installed && prior.target === info.latest) {
        state.message = prior.message;
        state.phase = 'error';
      } else if (state.auto && state.available) await apply();
    } catch (error) {
      state.available = false;
      failure(error, 'Could not check GitHub. You can keep watching and try again.');
    }
  }
  function launch() {
    if (!enabled || closed) return;
    check();
    const checks = setInterval(check, everySixHours).unref();
    const retry = setInterval(() => {
      if (state.phase === 'waiting') apply();
    }, 2500).unref();
    interval = () => {
      clearInterval(checks);
      clearInterval(retry);
    };
  }
  if (trial) {
    process.once('message', (msg) => {
      if (msg !== 'accept') return;
      trial = false;
      process.send('ready');
      launch();
    });
  } else launch();
  return {
    installed,
    status,
    get switching() {
      return Boolean(trial || state.phase === 'restarting');
    },
    close() {
      closed = true;
      interval?.();
    },
    async command(body) {
      if (!enabled || trial || closed || state.phase === 'restarting') return status();
      switch (body?.action) {
        case 'check':
          check();
          break;
        case 'apply':
          if (['idle', 'error'].includes(state.phase)) apply();
          break;
        case 'auto':
          if (typeof body.auto === 'boolean') {
            writePrivate(preferences, { auto: body.auto });
            state.auto = body.auto;
            if (state.auto && state.phase === 'idle') apply();
          }
          break;
        default:
          break;
      }
      return status();
    },
  };
}
