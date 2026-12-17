// Two isolated browser profiles on a throwaway PC host. No user profile or
// real host configuration is opened. Run with node test/sync.mjs.
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';

const dir = await mkdtemp(join(tmpdir(), 'goster-sync-'));
const host = await startHost({ port: 0, directory: dir, config: {} });
const id = 'sherlock-2010-series';
const second = 'breaking-bad-2008-series';
const entry = { status: 'watched', watchlist: true, rating: 'liked', note: 'Sync fixture' };
const errors = [];
let browser;

async function open() {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) =>
    route
      .request()
      .url()
      .startsWith(host.origin + '/')
      ? route.continue()
      : route.abort(),
  );
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
  return page;
}

async function edit(page, id, patch, updates = []) {
  await page.evaluate(
    ({ id, patch, updates }) => {
      const state = structuredClone(gmArchive.read().state);
      Object.assign(state[id], patch);
      gmArchive.replace(state, { appliedUpdates: updates });
    },
    { id, patch, updates },
  );
}
const read = (page, id) => page.evaluate((id) => gmArchive.read().state[id], id);
const server = (page) => page.evaluate(() => gmApi('archive'));
const saved = (page) => page.waitForFunction(() => window.gmSynced);
const checkpoint = (page) => page.evaluate(() => localStorage.getItem(FilmArchiveStore.keys.restore));
async function refresh(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
}

try {
  browser = await chromium.launch({ channel: process.env.GM_BROWSER || 'chrome', headless: true });
  const a = await open(),
    b = await open();
  assert.equal((await server(a)).revision, 0);
  await edit(a, id, entry);
  await saved(a);
  await refresh(b);
  await b.waitForFunction((id) => gmArchive.read().state[id].note === 'Sync fixture', id);
  assert.deepEqual(await read(b, id), entry);
  await edit(a, id, { status: 'possible', rating: null });
  await saved(a);
  await edit(b, second, entry);
  await saved(b);
  const restore = await checkpoint(a);
  assert.ok(restore);
  await refresh(a);
  await a.waitForFunction((id) => gmArchive.read().state[id].watchlist, second);
  assert.equal(await checkpoint(a), restore);
  assert.equal((await read(b, id)).status, 'possible');
  assert.deepEqual(await read(a, second), entry);
  await edit(a, second, {}, ['marker-only']);
  await saved(a);
  assert.deepEqual((await server(a)).appliedUpdates, ['marker-only']);

  // An old profile cannot overwrite a newer explicit choice. Conflict resolution
  // exports this profile first and retains edits to unrelated titles.
  await edit(a, id, { status: 'unwatched' });
  await saved(a);
  await edit(b, id, { status: 'watched' });
  await b.waitForSelector('#syncResolve');
  assert.equal((await server(a)).entries[id].value.status, 'unwatched');
  assert.equal((await read(b, id)).status, 'watched');
  await edit(b, second, { note: 'Retain me' });
  assert.ok(await b.isVisible('#syncResolve'));
  const download = b.waitForEvent('download');
  await b.click('#syncResolve');
  const exported = await download;
  assert.match(exported.suggestedFilename(), /^GosterMovies-Backup-/);
  assert.equal(await exported.failure(), null);
  await saved(b);
  assert.equal((await read(b, id)).status, 'unwatched');
  assert.equal((await server(a)).entries[second].value.note, 'Retain me');

  // Slow response arriving while a local edit is made. The local change must
  // not be assigned an unobserved newer revision on the next queued sync.
  const c = await open();
  await edit(a, id, { status: 'possible' });
  await saved(a);
  const held = Promise.withResolvers(),
    go = Promise.withResolvers();
  await c.route(
    '**/api/archive',
    async (route) => {
      const response = await route.fetch();
      held.resolve();
      await go.promise;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  await refresh(c);
  await held.promise;
  await edit(c, id, { status: 'watched' });
  go.resolve();
  await c.waitForSelector('#syncResolve');
  assert.equal((await server(a)).entries[id].value.status, 'possible');
  assert.equal((await read(c, id)).status, 'watched');
  assert.deepEqual(errors, []);
  console.log(
    'PC sync passed. Separate profiles, revisions, conflicts, backup, markers and delayed responses checked.',
  );
} finally {
  await browser?.close();
  await host.close();
  // The settings panel also creates a private test-cache marker.
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
}
