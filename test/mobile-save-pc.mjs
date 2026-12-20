// Exercise the actual store buttons, local archive and PC sync through a fresh mobile context.
import { chromium } from 'playwright-core';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startHost } from '../server/main.mjs';
import { library } from '../server/library.mjs';
import { withoutPads } from './no-pad.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-mobile-save-'));
const title = {
  id: 'tt9988123', type: 'movie', name: 'Window to Winter', year: 1999,
  poster: 'https://example.invalid/poster.jpg', cast: ['Casey Example'],
  runtime: '122 min', genres: ['Action', 'Fantasy', 'Horror']
};
const id = 'imdb-' + title.id;
let host, browser;
try {
  host = await startHost({ directory, port: 0, config: {}, testing: {
    catalogFetch: async () => Response.json({ meta: title, metas: [] }), fixtures: new Map()
  } });
  browser = withoutPads(await chromium.launch({ channel: 'chrome', headless: true }));
  const errors = [];
  async function launch(mobile) {
    const page = await browser.newPage(mobile ? { isMobile: true, hasTouch: true, viewport: {width:390,height:844} } : {});
    page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === 'https://v3-cinemeta.strem.io') {
        if (url.pathname.startsWith('/meta/') && !url.pathname.includes(title.id)) return route.abort();
        const json = url.pathname === '/manifest.json' ? { catalogs: [{id:'search',type:'movie',extraSupported:['search']}] }
          : url.pathname.includes('/meta/') ? {meta:title} : {metas:[title]};
        return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } });
      }
      if (url.origin !== host.origin || url.pathname.startsWith('/artwork/')) return route.abort();
      return route.continue();
    });
    await page.goto(host.origin, {waitUntil:'domcontentloaded'});
    await page.waitForFunction(() => window.gmSynced);
    return page;
  }
  const page = await launch(true);
  await page.locator('[data-shelf=store]').first().evaluate(el => el.click());
  await page.tap('.store-search-toggle');
  await page.fill('#storeSearch', title.name);
  await page.tap('#storeSearchButton');
  await page.locator('.store-case').filter({hasText:title.name}).first().tap();
  await page.tap('.store-take-home');
  await page.waitForSelector('.store-take-home:text("In your library")');
  assert.equal(await page.locator('.store-take-home').innerText(), 'In your library');
  await page.tap('.store-inspo');
  await page.waitForSelector('.store-inspo:text("Saved for Inspo")');
  assert.equal(await page.locator('.store-inspo').innerText(), 'Saved for Inspo');
  await page.waitForFunction(id => window.gmSynced && gmArchive.read().state[id]?.inspo, id);
  const snap = library(directory).snapshot();
  assert.ok(snap.entries[id]?.value.watchlist && snap.entries[id]?.value.inspo);
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  const desktop = await launch(false);
  for (const p of [page, desktop]) {
    const item = await p.evaluate(id => gmArchive.read().state[id], id);
    assert.equal(item.watchlist, true);
    assert.equal(item.inspo, true);
  }
  // Simulate a phone that can reach the server but refuses local archive writes.
  await page.addInitScript(() => {
    localStorage.clear();
    Storage.prototype.setItem = () => { throw new DOMException('Blocked', 'QuotaExceededError'); };
  });
  await page.reload();
  await page.waitForFunction(() => window.gmArchive && !gmArchive.read().canSave);
  await page.locator('[data-shelf=store]').first().evaluate(el => el.click());
  const card = page.locator('.store-case').first();
  const known = await card.getAttribute('data-store-id');
  await card.tap();
  await page.tap('.store-take-home');
  await page.waitForSelector('.store-take-home:text("In your library")');
  await page.tap('.store-inspo');
  await page.waitForSelector('.store-inspo:text("Saved for Inspo")');
  const record = library(directory).snapshot().entries[known];
  assert.ok(record.value.watchlist && record.value.inspo);
  assert.deepEqual(errors, []);
  console.log('Mobile Take home + Inspo, reload and fresh desktop sync passed');
} finally {
  await browser?.close();
  await host?.close();
  rmSync(directory, { recursive:true, force:true });
}
