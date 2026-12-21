// All looks: one size for every control in the header, nothing outside the
// window, a choice that stays, and all of it within reach of a controller.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-looks-'));
const host = await startHost({ port: 0, directory, testing: {
  catalogSearch: async () => ({}),
  offline: { probe: async () => true, fetchImpl: async () => { throw Error('No remote covers in layout tests'); } },
}, config: { sources: [] } });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
const LOOKS = ['cinema', 'glass', 'side', 'magazine', 'rental', 'blackout', 'premiere', 'panorama', 'lineup', 'parallax'];

async function open(options, { tv = false, look, art = false, webgl = false } = {}) {
  const page = await browser.newPage(options);
  page.setDefaultTimeout(15000);
  page.errors = [];
  page.on('pageerror', (error) => page.errors.push(error.message));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin === host.origin && !url.pathname.startsWith('/artwork/')) return route.continue();
    if (art && route.request().resourceType() === 'image') return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#3674a4"/></svg>',
    });
    return route.abort();
  });
  await page.addInitScript(([big, name, enableStage]) => {
    // Parallel layout checks don't need WebGL contexts. Exercise the renderer with the pad instead.
    if (!enableStage) {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type === 'webgl2' ? null : getContext.call(this, type, ...options);
      };
    }
    // Only the controller made here reaches the page.
    const pad = (window.pad = { mapping: 'standard', connected: true, index: 0, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) });
    window.padOn = false;
    Object.defineProperty(navigator, 'getGamepads', { value: () => (window.padOn ? [pad] : []) });
    if (big && !localStorage.getItem('gostermovies:display:v1')) localStorage.setItem('gostermovies:display:v1', JSON.stringify({ version: 1, tv: true }));
    if (name && !localStorage.getItem('gm-look-v1')) localStorage.setItem('gm-look-v1', name);
  }, [tv, look, webgl]);
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
  return page;
}

const header = (page) => page.evaluate(() => {
  const shown = (node) => node.offsetWidth && getComputedStyle(node).visibility !== 'hidden';
  const box = (node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: getComputedStyle(node).borderTopLeftRadius, name: node.getAttribute('aria-label') || node.textContent.trim().slice(0, 20) }; };
  return {
    bar: box(document.querySelector('.topbar')), wide: document.documentElement.scrollWidth - innerWidth,
    items: [...document.querySelectorAll('.topbar .primary-shelves .nav-item, .topbar .top-actions > :is(button, details) , .topbar .top-actions summary')].filter(shown).map(box),
  };
});

async function sizes() {
  await Promise.all([[{ viewport: { width: 1920, height: 1080 } }, true], [{ viewport: { width: 1500, height: 900 } }, false]].flatMap(([options, tv]) => LOOKS.map(async (look) => {
    const page = await open(options, { tv, look }), where = look + (tv ? ' on a TV' : ' on a PC');
    for (const shelf of ['home', 'all']) {
      await page.evaluate((name) => document.querySelector('[data-shelf=' + name + ']').click(), shelf);
      await page.waitForTimeout(350);
      const { bar, items, wide } = await header(page);
      assert.ok(items.length >= 7, where + ' shows its menu');
      assert.ok(wide <= 0, where + ' scrolls sideways');
      const tall = items.map((item) => item.h);
      assert.ok(Math.max(...tall) - Math.min(...tall) <= 1.5, where + ' has controls of different heights: ' + JSON.stringify(items.map((item) => [item.name, Math.round(item.h)])));
      for (const item of items) assert.ok(item.x >= bar.x - 1 && item.x + item.w <= bar.x + bar.w + 1 && item.y >= bar.y - 1 && item.y + item.h <= bar.y + bar.h + 1, where + ': ' + item.name + ' leaves the bar');
      if (look !== 'side') for (const item of items) assert.ok(Math.abs(item.y + item.h / 2 - (bar.y + bar.h / 2)) <= 1.5, where + ': ' + item.name + ' is not centred');
    }
    assert.deepEqual(page.errors, []);
    await page.close();
  })));
  const phone = await open({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  for (const look of LOOKS) {
    await phone.evaluate((name) => window.GosterLooks.use(name), look);
    await phone.waitForTimeout(120);
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), look + ' scrolls sideways on a phone');
  }
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await phone.setViewportSize({ width, height });
    await phone.locator('[data-shelf=all]').tap();
    await phone.locator('[data-shelf=watched]').tap();
    await phone.locator('[data-shelf=new]').tap();
    assert.equal(await phone.locator('[data-shelf=new]').getAttribute('aria-current'), 'page');
    await phone.locator('#filmSearch').tap();
    await phone.keyboard.type('story');
    const search = await phone.locator('#filmSearch').boundingBox();
    const nav = await phone.locator('.primary-shelves').boundingBox();
    assert.ok(search.width >= 100, 'Search expands beyond the icon track');
    if (height > width) assert.ok(search.y + search.height <= nav.y + 1, 'The expanded search stays above navigation');
    await phone.locator('#clearSearch').tap();
    await phone.locator('#filmSearch').blur();
    await phone.locator('[data-shelf=home]').tap();
  }
  assert.deepEqual(phone.errors, []);
  await phone.close();
  console.log(LOOKS.length + ' looks: equal, centred controls on TV and PC, no sideways scrolling');
}

async function layouts() {
  const page = await open({ viewport: { width: 1366, height: 768 } }, { look: 'premiere', art: true });
  assert.deepEqual(await page.evaluate(() => window.GosterLooks.names), LOOKS);
  const rank = page.locator('[data-row-id=tonight] .home-card').first();
  assert.ok(await rank.evaluate(n => parseFloat(getComputedStyle(n).paddingLeft) > 30), 'Premiere leaves space for rank numbers');
  assert.equal(await page.locator('.look-still').count(), 0);
  await page.evaluate(() => window.GosterLooks.use('panorama'));
  const still = page.locator('.look-still').first();
  await still.scrollIntoViewIfNeeded();
  await page.waitForSelector('.look-still.ready');
  const frame = await rank.locator('.poster-wrap').boundingBox();
  assert.ok(Math.abs(frame.width / frame.height - 16 / 9) < .01, 'Panorama uses wide cards');
  await page.evaluate(() => { window.scrollTo({top: 0, behavior: 'instant'}); window.GosterLooks.use('lineup'); });
  assert.equal(await page.locator('.look-still').count(), 0, 'Panorama art leaves with the look');
  const feature = page.locator('.home-feature-switcher');
  assert.ok((await feature.boundingBox()).x > (await page.locator('.home-hero-copy').boundingBox()).x + 400);
  const pick = feature.locator('.feature-switch').nth(1);
  const movie = await pick.getAttribute('data-movie-id');
  await pick.click();
  assert.equal(await page.locator('.home-hero').getAttribute('data-movie-id'), movie);
  await page.evaluate(() => window.GosterLooks.use('unknown'));
  assert.equal(await page.evaluate(() => window.GosterLooks.current()), 'cinema');
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Ranked picks, wide stills, quick picks and fallback verified with synthetic images');
}

async function choosing() {
  const page = await open({ viewport: { width: 1920, height: 1080 } }, { tv: true, webgl: true });
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'cinema');
  await page.evaluate(() => { window.padOn = true; window.dispatchEvent(new Event('gamepadconnected')); });
  const press = async (button) => {
    await page.evaluate(async (i) => {
      const frames = async () => { for (let n = 0; n < 4; n++) await new Promise((r) => requestAnimationFrame(r)); };
      const set = (on) => { window.pad.buttons[i] = { pressed: on, value: Number(on) }; window.pad.timestamp++; };
      set(true); await frames(); set(false); await frames();
    }, button);
  };
  // The first poll ignores buttons held while connecting.
  await page.waitForTimeout(250);
  // Open the menu and walk down to the looks with the D-pad.
  await page.focus('#toolsMenu summary');
  await press(0);
  const way = [];
  for (let i = 0; i < 30 && !(await page.evaluate(() => document.activeElement?.id === 'lookOpen')); i++) { await press(13); way.push(await page.evaluate(() => document.activeElement?.id || document.activeElement?.textContent.trim().slice(0, 24))); }
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'lookOpen', 'The D-pad reaches Choose a look: ' + way.slice(0, 14).join(' > '));
  await press(0);
  await page.waitForSelector('#lookDialog[open]');
  assert.equal(await page.locator('.look-card').count(), LOOKS.length);
  await press(15);
  await press(0);
  await page.waitForFunction(() => document.documentElement.dataset.look === 'glass');
  await press(13);
  await press(0);
  const chosen = await page.evaluate(() => document.documentElement.dataset.look);
  assert.ok(!['cinema', 'glass'].includes(chosen), 'Down moves to the second row');
  await press(13);
  await press(0);
  await page.waitForFunction(() => document.documentElement.dataset.look === 'panorama');
  // Parallax is by itself in the last row, directly below Premiere.
  await press(14);
  await press(13);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.look), 'parallax');
  await press(0);
  await page.waitForFunction(() => document.documentElement.dataset.look === 'parallax');
  await press(1);
  await page.waitForSelector('#lookDialog', { state: 'hidden' });
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'parallax', 'The look stays after a reload');
  await page.locator('.parallax-showcase.has-stage').waitFor();
  await page.locator('body > canvas.case-stage[data-frame]').waitFor();
  await page.evaluate(() => { window.padOn = true; window.dispatchEvent(new Event('gamepadconnected')); });
  await page.waitForTimeout(250);
  const front = page.locator('.parallax-case[aria-pressed=true]');
  const focused = page.locator('.parallax-case:focus');
  const firstId = await front.getAttribute('data-movie-id');
  await front.focus();
  await press(14);
  const nextId = await focused.getAttribute('data-movie-id');
  assert.notEqual(nextId, firstId);
  const left = await focused.boundingBox(), right = await front.boundingBox();
  assert.ok(left.x + left.width <= right.x + 1, 'Left reaches the exposed case beside the front cover');
  assert.ok(await focused.evaluate(node => node.getAttribute('aria-label')?.includes(
    node.querySelector('.feature-switch-copy strong').textContent)), 'Pad focus identifies the title on the 3D stage');
  await press(15);
  assert.equal(await focused.getAttribute('data-movie-id'), firstId, 'Right returns to the front cover');
  await press(14);
  await press(0);
  assert.equal(await page.locator('.home-hero').getAttribute('data-movie-id'), nextId);
  assert.equal(await front.getAttribute('data-movie-id'), nextId);
  assert.equal(await focused.getAttribute('data-movie-id'), nextId, 'Focus follows the newly selected title');
  assert.ok(await focused.evaluate((button, x) => {
    const box = button.getBoundingClientRect();
    return box.left > x && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('button') === button;
  }, left.x), 'Selected case moves to the right and is reachable at its displayed position');
  // The side menu can be walked from top to bottom.
  await page.evaluate(() => window.GosterLooks.use('side'));
  await page.waitForTimeout(300);
  await page.focus('.topbar [data-shelf=home]');
  const seen = new Set();
  for (let i = 0; i < 12; i++) { await press(13); seen.add(await page.evaluate(() => document.activeElement?.dataset.shelf || '')); }
  for (const shelf of ['all', 'store', 'offline']) assert.ok(seen.has(shelf), 'Down reaches ' + shelf + ' in the side menu: ' + [...seen]);
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Looks chosen and kept with a simulated controller');
}

try {
  // Controller polling requires a focused document. Don't race it against
  // the twenty layout tabs opening in the same browser.
  await choosing();
  await sizes();
  await layouts();
} finally {
  await browser.close();
  await host.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
}
process.exit(0);
