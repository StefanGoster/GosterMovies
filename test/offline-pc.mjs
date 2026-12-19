/* Run with node test/offline-pc.mjs on the Windows player host.
   A temporary library saves one generated film, then every page has to work
   with all other addresses blocked: Play, the guide, the store and the cabin. */
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { noPad } from './no-pad.mjs';
import { sample } from './seed.mjs';

const video = await sample({ duration: 24 });
const directory = mkdtempSync(join(tmpdir(), 'gm-offline-ui-'));
const errors = [];
let online = true, served = 0, host, browser;
const source = createServer((req, res) => {
  if (!online) return res.destroy();
  served++;
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, { 'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes', ETag: '"offline-v1"', 'Content-Range': 'bytes ' + lo + '-' + hi + '/' + video.length });
  res.end(video.subarray(lo, hi + 1));
});
async function until(check, message, ms = 20000) {
  for (const end = Date.now() + ms; Date.now() < end; ) { if (await check()) return; await new Promise((done) => setTimeout(done, 100)); }
  assert.fail(message);
}
try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({ port: 0, directory, testing: { cacheOptions: { blockBytes: 512 * 1024 }, offline: { probe: async () => online, pulseMs: 400, fetchImpl: async () => { throw Error('No covers here'); } } },
    config: { localOrigins: [origin], sources: [{ id: 'insomnia-2002', label: 'Movie 1080p', url: origin + '/movie' }] } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const open = async (options) => {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(20000);
    page.on('pageerror', (error) => errors.push(error.stack || String(error)));
    await noPad(page);
    await page.route('**/*', (route) => (route.request().url().startsWith(host.origin + '/') || /^(blob|data):/.test(route.request().url()) ? route.continue() : route.abort()));
    await page.goto(host.origin);
    await page.waitForFunction(() => window.gmSynced);
    return page;
  };
  let page = await open({ viewport: { width: 1500, height: 900 } });

  // A title goes on the list from its own page, and the PC fetches it alone.
  await page.locator('#filmSearch').fill('Insomnia');
  await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
  await page.waitForFunction(() => document.querySelector('#detailOffline')?.textContent === 'Save for offline');
  await page.click('#detailOffline');
  await page.waitForFunction(() => document.querySelector('#detailOffline').getAttribute('aria-pressed') === 'true');
  await page.close();
  const state = () => host.player.api('offline', {});
  await until(async () => (await state()).items[0]?.complete, 'the PC did not save the listed film without a tab');
  assert.ok(served > 0);
  console.log('saved with no page open');

  // No network: the app opens on the saved films, and the film plays from disk.
  online = false;
  page = await open({ viewport: { width: 1500, height: 900 } });
  await page.waitForSelector('body.offline-view .offline-row.is-ready');
  assert.equal(await page.locator('#offlinePill').isVisible(), true);
  await page.getByRole('button', { name: 'Play Insomnia' }).click();
  await page.waitForFunction(() => document.querySelector('#playerDialog[open] video')?.currentTime > 1);
  console.log('plays with the network gone');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#playerDialog', { state: 'hidden' });

  // Anything that is not saved says so instead of searching.
  await page.evaluate(() => document.querySelector('[data-shelf=all]').click());
  await page.locator('#filmSearch').fill('Memento');
  await page.locator('[aria-label^="View Memento ("]:visible').first().click();
  await page.click('#detailPlay');
  await page.waitForFunction(() => /not saved on the PC/.test(document.querySelector('.offline-toast.show')?.textContent));
  assert.equal(await page.locator('#playerDialog[open]').count(), 0);
  await page.evaluate(() => document.querySelector('#filmDialog').close());

  // The guide, its checklist and the topic links.
  await page.evaluate(() => GosterMoviesNavigation.offline('guide', 'water'));
  await page.waitForSelector('[data-offline-tab=guide][aria-selected=true]');
  assert.match(await page.locator('#offlineScreen').innerText(), /8 drops/);
  const box = page.locator('#offlineScreen input[type=checkbox]').first();
  await box.check();
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await page.evaluate(() => GosterMoviesNavigation.offline('guide'));
  await page.waitForFunction(() => document.querySelector('#offlineScreen input[type=checkbox]')?.checked);
  await page.evaluate(() => { window.print = () => dispatchEvent(new Event('beforeprint')); });
  await page.getByRole('button', { name: /Print the guide/ }).click();
  await page.emulateMedia({ media: 'print' });
  assert.equal(await page.locator('.topbar').isVisible(), false);
  assert.match(await page.locator('#offlineScreen').innerText(), /rolling boil/i);
  await page.emulateMedia({ media: 'screen' });
  console.log('guide works and prints');

  // The store and the cabin both start from this PC's own 3D library.
  await page.evaluate(() => document.querySelector('[data-shelf=store]').click());
  await page.waitForSelector('.is-three-ready', { timeout: 40000 });
  await page.waitForFunction(() => window.gmStoreWalk?.on);
  await page.evaluate(() => { gmStoreWalk.act('back'); GosterMoviesNavigation.offline('cabin'); });
  await page.click('#cabinStart');
  for (const thing of ['water', 'cans', 'opener', 'crank', 'aid', 'bags', 'alarm', 'light']) await page.click('[data-thing=' + thing + ']');
  assert.equal(await page.locator('[data-thing=tapes]').getAttribute('aria-pressed'), 'false');
  await page.click('[data-thing=tapes]');
  assert.equal(await page.locator('[data-thing=tapes]').getAttribute('aria-pressed'), 'false', 'a full trunk takes nothing more');
  await page.getByRole('button', { name: 'Close the trunk' }).click();
  await page.getByRole('button', { name: 'Let’s do it' }).click();
  await page.locator('.cabin-pick').nth(1).waitFor();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Keep going' }).click();
  assert.equal(await page.locator('#cabinGame[open]').count(), 1);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Leave the cabin' }).click();
  await page.waitForFunction(() => !document.querySelector('#cabinGame') && document.activeElement?.id === 'cabinStart');
  console.log('store and cabin open offline');
  await page.close();

  // A phone has no sideways scroll and can reach every tab.
  page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.waitForSelector('body.offline-view');
  for (const tab of ['guide', 'cabin', 'films']) {
    await page.tap('[data-offline-tab=' + tab + ']');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tab + ' scrolls sideways on a phone');
  }
  console.log('phone layout holds');

  // Back online, the PC fills its own space with a mix, and stops when asked.
  online = true;
  page = await open({ viewport: { width: 1500, height: 900 } });
  await page.evaluate(() => GosterMoviesNavigation.offline('films'));
  await page.click('#offlineFill[aria-pressed=false]');
  await page.waitForSelector('#offlineFill[aria-pressed=true]');
  await page.waitForFunction(() => [...document.querySelectorAll('.offline-row')].filter((row) => /Picked for you/.test(row.textContent)).length > 10);
  assert.match(await page.locator('.offline-sum').innerText(), /^1 of \d+ ready to watch\. [\d.]+ of 20 GB used\.$/);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('#offlineFill');
  await page.waitForSelector('#offlineFill[aria-pressed=false]');
  await page.close();
  for (const item of (await state()).items) if (item.auto) await host.player.api('offline', { action: 'remove', id: item.id });
  console.log('the PC picks a mix');

  // Taken off the list, and its file freed.
  await host.player.api('offline', { action: 'remove', id: 'insomnia-2002', free: true });
  assert.equal((await state()).items.length, 0);
  assert.deepEqual(errors, []);
  console.log('offline: all checks passed');
} finally {
  await browser?.close();
  await host?.close();
  source.close();
  rmSync(directory, { recursive: true, force: true });
}
process.exit(0);
