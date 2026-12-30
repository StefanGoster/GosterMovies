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
const LOOKS = ['cinema', 'glass', 'side', 'magazine', 'rental', 'blackout', 'premiere', 'panorama', 'lineup', 'parallax',
  'pressing', 'orbit', 'splice', 'alcove', 'passage', 'tuner', 'mirage', 'helix', 'folio', 'marquee',
  'drift', 'bloom', 'metro', 'prism', 'motor', 'ripple', 'vault', 'polaroid', 'fold', 'drive',
  'reading', 'kowloon', 'punchline', 'dossier', 'north', 'cirrus'];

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
    // Layout checks don't need WebGL contexts. Exercise the renderer with the pad instead.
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

// Exercise live look changes on both shelves without starting a new browser
// context for every combination. Wait for a paint after the resize handlers.
async function applyLook(page, look) {
  await page.evaluate(async name => {
    window.GosterLooks.use(name);
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  }, look);
  assert.equal(await page.locator('html').getAttribute('data-look'), look);
}

async function sizes() {
  for (const [width, height, tv] of [[1920, 1080, true], [1500, 900, false]]) {
    const page = await open({ viewport: { width, height } }, { tv });
    for (const shelf of ['home', 'all']) {
      const button = page.locator('[data-shelf=' + shelf + ']');
      await button.click();
      await page.locator('[data-shelf=' + shelf + '][aria-current=page]').waitFor();
      for (const look of LOOKS) {
        const where = look + ' on ' + (tv ? 'TV' : 'PC') + ' (' + shelf + ')';
        await applyLook(page, look);
        const { bar, items, wide } = await header(page);
        assert.ok(items.length >= 7, where + ' shows its menu');
        assert.ok(wide <= 0, where + ' scrolls sideways');
        const tall = items.map(item => item.h);
        assert.ok(Math.max(...tall) - Math.min(...tall) <= 1.5, where + ' has controls of different heights: ' +
          JSON.stringify(items.map(item => [item.name, Math.round(item.h)])));
        for (const item of items) {
          assert.ok(item.x >= bar.x - 1 && item.x + item.w <= bar.x + bar.w + 1 &&
            item.y >= bar.y - 1 && item.y + item.h <= bar.y + bar.h + 1, where + ': ' + item.name + ' leaves the bar');
          if (look !== 'side') assert.ok(Math.abs(item.y + item.h / 2 - (bar.y + bar.h / 2)) <= 1.5,
            where + ': ' + item.name + ' is not centred');
        }
        assert.deepEqual(page.errors, [], where);
      }
    }
    await page.close();
  }
  const phone = await open({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  for (const look of LOOKS) {
    await applyLook(phone, look);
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
  const connect = () => page.evaluate(async () => {
    window.padOn = true;
    window.dispatchEvent(new Event('gamepadconnected'));
    // The first poll ignores buttons held while connecting.
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  const press = button => page.evaluate(async i => {
    // Hold for one poll, even when rendering a scene takes longer than the repeat delay.
    for (const pressed of [true, false]) {
      window.pad.buttons[i] = { pressed, value: Number(pressed) };
      window.pad.timestamp++;
      await new Promise(done => requestAnimationFrame(done));
    }
  }, button);
  const hasFocus = selector => page.evaluate(s => document.activeElement?.matches(s + ':focus.tv-focus'), selector);
  const walk = async (button, selector, limit) => {
    const way = [];
    for (let i = 0; i < limit && !await hasFocus(selector); i++) {
      await press(button);
      way.push(await page.evaluate(() => {
        const el = document.activeElement;
        return el.id || el.dataset.look || el.getAttribute('aria-label') || el.textContent.trim().slice(0, 24);
      }));
    }
    assert.ok(await hasFocus(selector), 'D-pad did not reach ' + selector + ' via ' + way.join(' > '));
  };
  const openLooks = async () => {
    await page.focus('#toolsMenu summary');
    await press(0);
    await walk(13, '#lookOpen', 30);
    await press(0);
    await page.waitForSelector('#lookDialog[open]');
    assert.ok(await hasFocus('.look-card[aria-pressed=true]'), 'Picker starts on the selected look');
  };
  await connect();
  await openLooks();
  assert.equal(await page.locator('.look-card').count(), LOOKS.length);
  const groups = ['classic', 'scene', 'world', 'set'];
  const tabs = page.locator('.look-groups button:visible');
  assert.deepEqual(await tabs.evaluateAll(ns => ns.map(n => n.dataset.group)), groups);
  assert.deepEqual(await tabs.allTextContents(), ['Classic', '3D looks', 'Worlds', 'Rooms']);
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
  // Parallax is directly below Premiere.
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
  await connect();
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

  // From the classic selection, switch groups, choose a 3D look, and use
  // the on-screen dial. No clicks or manual focus changes after opening.
  await openLooks();
  const visibleLooks = () => page.locator('.look-card:visible').evaluateAll(cards => cards.map(card => card.dataset.look));
  assert.deepEqual(await visibleLooks(), LOOKS.slice(0, 10));
  const changeGroup = async group => {
    // Up reaches the nearest category tab or the close button to its right.
    await walk(12, '#lookDialog .dialog-header button', 5);
    const from = await page.evaluate(() => document.activeElement.dataset.group);
    const index = groups.indexOf(group);
    const direction = index < (from ? groups.indexOf(from) : groups.length) ? 14 : 15;
    const tab = '.look-groups button[data-group=' + group + ']';
    await walk(direction, tab, 4);
    await press(0);
    assert.equal(await page.locator(tab).getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await visibleLooks(), LOOKS.slice(index * 10, index * 10 + 10));
    assert.ok(await hasFocus('.look-card[data-look=' + LOOKS[index * 10] + ']'));
  };
  await changeGroup('scene');
  await press(0);
  await page.locator('#lookDialog').waitFor({ state: 'hidden' });
  const sceneReady = async (name, movieId) => {
    await page.locator('.home-hero.collection-ready .collection-stage[data-scene=' + name + '][data-frame]').waitFor();
    if (LOOKS.indexOf(name) >= 20) {
      await page.locator('body > canvas.world-screen[data-world=' + name + '][data-frame]').waitFor();
      assert.equal(await page.locator('canvas.world-screen').count(), 1, 'One shared viewport draws the world');
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('gm-look-v1')), name);
    assert.equal(await page.locator('.scene-dial button').nth(1).textContent(), name[0].toUpperCase() + name.slice(1));
    assert.equal(await page.locator('.feature-switch[aria-pressed=true]').getAttribute('data-movie-id'), movieId);
    assert.equal(await page.locator('.home-hero').getAttribute('data-movie-id'), movieId);
  };
  await sceneReady('pressing', nextId);
  assert.ok(await hasFocus('#toolsMenu summary'), 'Closing the picker restores menu focus');
  await press(1);
  await walk(13, '.feature-switch', 2);
  if (await hasFocus('.feature-switch[aria-pressed=true]')) await press(15);
  assert.ok(await hasFocus('.feature-switch[aria-pressed=false]'));
  const selectedId = await page.locator('.feature-switch:focus').getAttribute('data-movie-id');
  assert.notEqual(selectedId, nextId);
  await press(0);
  await sceneReady('pressing', selectedId);
  assert.ok(await hasFocus('.feature-switch[aria-pressed=true]'), 'Focus follows the new daily pick');
  await walk(15, '.scene-dial button[aria-label="Previous 3D look"]', 6);
  const dialCenter = '.scene-dial button[aria-label="Choose a 3D look"]';
  const dialNext = '.scene-dial button[aria-label="Next 3D look"]';
  await press(15);
  assert.ok(await hasFocus(dialCenter));
  await press(15);
  assert.ok(await hasFocus(dialNext));
  await press(0);
  await sceneReady('orbit', selectedId);
  assert.ok(await hasFocus(dialNext), 'Changing the scene keeps focus on the dial');
  await press(14);
  assert.ok(await hasFocus(dialCenter));
  await press(0);
  await page.waitForSelector('#lookDialog[open]');
  assert.ok(await hasFocus('.look-card[data-look=orbit][aria-pressed=true]'));
  await changeGroup('world');
  await press(0);
  await page.locator('#lookDialog').waitFor({ state: 'hidden' });
  await sceneReady('drift', selectedId);
  assert.ok(await hasFocus(dialCenter), 'Selecting a world restores the dial');
  await press(15);
  assert.ok(await hasFocus(dialNext));
  await press(0);
  await sceneReady('bloom', selectedId);
  assert.ok(await hasFocus(dialNext), 'Changing worlds keeps focus on the dial');
  await press(14);
  assert.ok(await hasFocus(dialCenter));
  await press(0);
  await page.waitForSelector('#lookDialog[open]');
  assert.deepEqual(await visibleLooks(), LOOKS.slice(20, 30));
  assert.ok(await hasFocus('.look-card[data-look=bloom][aria-pressed=true]'));
  await changeGroup('classic');
  await walk(15, '.look-card[data-look=side]', 2);
  await press(0);
  await press(1);
  await page.locator('#lookDialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('html').getAttribute('data-look'), 'side');
  assert.equal(await page.locator('.scene-dial, .collection-stage, .world-screen').count(), 0, 'Classic layout removes the dial and canvas');
  // The side menu can be walked from top to bottom.
  await page.focus('.topbar [data-shelf=home]');
  const seen = new Set();
  for (let i = 0; i < 12; i++) { await press(13); seen.add(await page.evaluate(() => document.activeElement?.dataset.shelf || '')); }
  for (const shelf of ['all', 'store', 'offline']) assert.ok(seen.has(shelf), 'Down reaches ' + shelf + ' in the side menu: ' + [...seen]);
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Simulated controller selected Parallax, Pressing, Orbit, Drift and Bloom, then returned to Classic via the dial');
}

try {
  // Controller polling requires a focused document.
  await choosing();
  await sizes();
  await layouts();
} finally {
  await browser.close();
  await host.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
}
process.exit(0);
