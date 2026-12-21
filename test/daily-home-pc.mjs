// Fresh browser profiles and an empty test host. Both sides of Halifax
// midnight are on the same UTC date, so a UTC-based refresh will fail.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-daily-'));
let host, browser;

async function visit(width, height) {
  const mobile = width === 390;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile,
    timezoneId: 'America/Halifax', reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(15000);
  await noPad(page);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === host.origin && !url.pathname.startsWith('/artwork/') ? route.continue() : route.abort();
  });
  const press = locator => mobile ? locator.tap() : locator.click();
  const read = async date => {
    await page.waitForFunction(day => window.gmSynced &&
      document.querySelector('.home-eyebrow time')?.dateTime === day, date);
    const result = await page.evaluate(() => ({
      id: document.querySelector('.home-hero').dataset.movieId,
      heading: document.querySelector('#home-row-tonight h2').textContent.trim(),
      picked: document.querySelector('.feature-switch[aria-pressed=true]')?.dataset.movieId,
      titles: Array.from(document.querySelectorAll('.feature-switch-copy strong'), node => node.textContent.trim()),
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.ok(result.id && result.heading);
    assert.equal(result.picked, result.id, 'The highlighted switch matches the feature');
    assert.equal(result.titles.length, 4);
    assert.equal(new Set(result.titles.filter(Boolean)).size, 4);
    assert.ok(result.overflow <= 0, 'Home fits ' + width + 'px without sideways scrolling');
    return result;
  };
  function fresh(prior, current, when) {
    assert.notEqual(current.id, prior.id, when + ' changes the main feature');
    assert.ok(current.titles.every(title => !prior.titles.includes(title)), when + ' brings four fresh titles');
  }
  const today = '2026-12-21';
  await page.clock.setFixedTime(new Date(today + 'T23:59:00-04:00'));
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  const first = await read(today);
  await page.waitForFunction(() => !document.querySelector('.home-hero.has-backdrop'));
  assert.ok(await page.evaluate(() => document.querySelector('#homeFeatureTitle').getBoundingClientRect().top >=
    document.querySelector('.topbar').getBoundingClientRect().bottom), 'Feature stays below navigation without artwork');
  await page.reload({ waitUntil: 'domcontentloaded' });
  const second = await read(today);
  fresh(first, second, 'Reload');
  await press(page.locator('#homeFeatureNext'));
  const next = await read(today);
  fresh(second, next, 'New picks');

  const pick = page.locator('.feature-switch[aria-pressed=false]').first();
  const chosen = await pick.getAttribute('data-movie-id');
  await press(pick);
  assert.notEqual(chosen, next.id);
  assert.equal((await read(today)).id, chosen);
  await press(page.locator('[data-shelf=all]'));
  await page.locator('#homeScreen').waitFor({ state: 'hidden' });
  await press(page.locator('[data-shelf=home]'));
  await page.locator('#homeScreen').waitFor();
  const returned = await read(today);
  assert.equal(returned.id, chosen, 'Browsing another shelf preserves the chosen feature');

  await page.clock.setFixedTime(new Date('2026-12-22T00:01:00-04:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const tomorrow = await read('2026-12-22');
  assert.notEqual(tomorrow.id, returned.id, 'Local midnight updates the feature');
  assert.notEqual(tomorrow.heading, returned.heading, 'Local midnight updates the recommendations heading');
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  host = await startHost({ port: 0, directory, config: { sources: [] }, testing: {
    catalogSearch: async () => ({}),
    offline: { probe: async () => true, fetchImpl: async () => { throw Error('No remote artwork in Home checks'); } },
  } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  await visit(1366, 768);
  await visit(390, 844);
  console.log('Fresh Home groups, selected title, local midnight and PC/phone widths passed');
} finally {
  await browser?.close();
  await host?.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
