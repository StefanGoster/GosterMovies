// Exercise the optional Home look in disposable desktop and phone profiles.
// The browser sees a local test library, synthetic artwork and no controllers.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-parallax-'));
let host, browser;

async function point(page, x, y) {
  await page.mouse.move(x, y);
  await page.evaluate(async () => {
    for (let n = 0; n < 6; n++) await new Promise(resolve => requestAnimationFrame(resolve));
  });
  return page.evaluate(() => {
    const root = getComputedStyle(document.querySelector('.home-hero'));
    return ['--px', '--py'].map(key => parseFloat(root.getPropertyValue(key)) || 0);
  });
}

async function idleFrame(stage) {
  // Let new textures, easing and case transitions finish. A perpetual render loop must fail.
  const frame = await stage.evaluate(async canvas => {
    const deadline = performance.now() + 5000;
    let last = Number(canvas.dataset.frame), since = performance.now(), samples = 0;
    while (performance.now() < deadline) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const current = Number(canvas.dataset.frame);
      if (current !== last) { last = current; since = performance.now(); samples = 0; }
      else if (++samples >= 5 && performance.now() - since >= 350) return last;
    }
    return 0;
  });
  assert.ok(frame > 0, 'The WebGL stage draws, then stops rendering while idle');
  return frame;
}

async function motion(page, stage) {
  const layers = () => page.evaluate(() => {
    const style = (selector, pseudo) => getComputedStyle(document.querySelector(selector), pseudo);
    return [
      style('.parallax-room').transform,
      style('.parallax-case[aria-pressed=true] .parallax-shell').transform,
      style('.parallax-case[aria-pressed=true]', '::after').transform,
      style('.parallax-case[aria-pressed=true] .feature-switch-art', '::after').backgroundPosition,
    ];
  });
  // Aim at opposite edges of the feature, away from hoverable controls.
  const positions = () => page.evaluate(() => ['.topbar', '#homeFeaturePlay', '#homeFeatureDetails',
    '#homeFeatureWatchlist', '#homeFeatureNext'].map(selector => {
    const { x, y, width, height } = document.querySelector(selector).getBoundingClientRect();
    return [x, y, width, height];
  }));
  const start = await point(page, 16, 160);
  if (!stage) await page.waitForTimeout(380);
  const far = stage ? await idleFrame(stage) : await layers();
  const before = await positions();
  const end = await point(page, 1340, 553);
  if (stage) {
    assert.ok(await idleFrame(stage) > far, 'Moving the pointer renders a new frame');
  } else {
    await page.waitForTimeout(380);
    assert.ok((await layers()).every((v, i) => v !== far[i]), 'Room, sleeve, disc and highlight each respond');
  }
  const after = await positions();
  if (!stage) assert.ok(start.every((axis, i) => Math.abs(axis - end[i]) > .01), 'Pointer moves both depth axes');
  assert.ok(before.every((box, i) => box.every((v, j) => Math.abs(v - after[i][j]) < .5)),
    'Navigation, Play, details, save and New picks stay put');

  await page.locator('html').dispatchEvent('pointerleave', { pointerType: 'mouse' });
  await page.waitForFunction(() => {
    const root = getComputedStyle(document.querySelector('.home-hero'));
    return ['--px', '--py'].every(key => Math.abs(parseFloat(root.getPropertyValue(key)) || 0) < .01);
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (!stage) await page.waitForTimeout(380);
  const still = stage ? await idleFrame(stage) : await layers();
  await point(page, 16, 160);
  await point(page, 1340, 553);
  assert.deepEqual(stage ? await idleFrame(stage) : await layers(), still, 'Reduced motion ignores pointing');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

async function visit(width, height, { fallback = false } = {}) {
  const phone = width === 390;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone,
    reducedMotion: 'no-preference' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await noPad(page);
  if (fallback) await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...options) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...options);
    };
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === host.origin && !/^\/(artwork|covers)\//.test(url.pathname)) return route.continue();
    if (fallback) return route.abort();
    if (route.request().resourceType() === 'image') return route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="#3674a4"/></svg>',
    });
    return route.abort();
  });
  const press = node => phone ? node.tap() : node.click();
  async function choose(name) {
    await press(page.locator('#toolsMenu summary'));
    await press(page.locator('#lookOpen'));
    const card = page.locator('#lookDialog .look-card[data-look=' + name + ']');
    await press(card);
    assert.equal(await card.getAttribute('aria-pressed'), 'true');
    await press(page.locator('#lookDialog [aria-label="Close looks"]'));
    assert.equal(await page.locator('html').getAttribute('data-look'), name);
  }
  const fits = async () => assert.ok(await page.evaluate(() =>
    document.documentElement.scrollWidth <= innerWidth), 'Fits ' + width + 'px without sideways scrolling');
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced);
  assert.equal(await page.locator('html').getAttribute('data-look'), 'cinema', 'Parallax is opt-in');
  const canvas = page.locator('body > canvas.case-stage');
  assert.equal(await canvas.count(), 0);
  await choose('parallax');
  const hero = page.locator('.home-hero');
  const cases = hero.locator('.parallax-showcase button.parallax-case.feature-switch');
  await cases.first().waitFor();
  assert.equal(await cases.count(), 4);
  const group = await cases.evaluateAll(nodes => nodes.map(node => node.dataset.movieId));
  assert.equal(new Set(group.filter(Boolean)).size, 4);
  assert.equal(await hero.locator('[data-action=feature-select]').count(), 4, 'One switch per title');
  assert.ok(await cases.evaluateAll(nodes => nodes.every(node => node.tabIndex === 0 && !node.disabled &&
    node.getAttribute('aria-label')?.includes(node.querySelector('.feature-switch-copy strong').textContent))));
  if (!fallback) {
    await hero.locator('.parallax-showcase.has-stage').waitFor();
    await canvas.waitFor();
    assert.ok(await canvas.evaluate(node => {
      const gl = node.getContext('webgl2');
      return gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0;
    }), 'WebGL2 is active at ' + width + 'px');
  }
  await fits();
  if (!phone) await motion(page, fallback ? null : canvas);
  if (fallback) {
    assert.equal(await hero.locator('.parallax-showcase.has-stage').count(), 0);
    assert.equal(await canvas.count(), 0);
  }

  async function selected(id) {
    assert.equal(await hero.getAttribute('data-movie-id'), id);
    assert.equal(await hero.locator('.parallax-case[aria-pressed=true]').getAttribute('data-movie-id'), id);
    assert.equal(await hero.locator('#homeFeatureDetails').getAttribute('data-movie-id'), id);
  }
  const pick = hero.locator('.parallax-case[aria-pressed=false]').first();
  const id = await pick.getAttribute('data-movie-id');
  const beforePick = fallback ? null : await idleFrame(canvas);
  await press(pick);
  await selected(id);
  const active = hero.locator('.parallax-case[aria-pressed=true]');
  if (fallback) {
    assert.equal(await active.locator('.parallax-shell').evaluate(el => getComputedStyle(el).animationName), 'case-forward');
    assert.equal(await active.evaluate(el => getComputedStyle(el, '::after').animationName), 'slide-disc');
    await page.waitForFunction(() => document.querySelector('.parallax-showcase')
      .getAnimations({ subtree: true }).every(animation => animation.playState !== 'running'));
  } else {
    assert.ok(await idleFrame(canvas) > beforePick, 'Choosing another case redraws the stage');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedFrame = fallback ? null : await idleFrame(canvas);
  await press(hero.locator('.parallax-case[data-depth="1"]'));
  if (fallback) assert.equal(await active.locator('.parallax-shell').evaluate(el => getComputedStyle(el).animationName), 'none');
  else assert.ok(await idleFrame(canvas) > reducedFrame, 'Reduced motion still redraws on selection');
  await press(hero.locator('.parallax-case[data-movie-id="' + id + '"]'));
  await selected(id);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await fits();
  const original = fallback ? null : await canvas.elementHandle();
  await press(page.locator('[data-shelf=all]'));
  await page.locator('#homeScreen').waitFor({ state: 'hidden' });
  if (original) assert.ok(await canvas.evaluate((node, prior) => node === prior, original), 'Browse keeps the shared stage');
  await fits();
  await press(page.locator('[data-shelf=home]'));
  await cases.first().waitFor();
  if (original) {
    await hero.locator('.parallax-showcase.has-stage').waitFor();
    assert.ok(await canvas.evaluate((node, prior) => node === prior, original), 'Home reuses the stage');
    await original.dispose();
  }
  await selected(id);
  if (!phone) {
    const from = (await cases.nth(1).getAttribute('data-movie-id')) === id ? 1 : 0;
    await cases.nth(from).focus();
    await page.keyboard.press('Tab');
    const next = cases.nth(from + 1);
    assert.ok(await next.evaluate(node => node.matches(':focus-visible')), 'One Tab visibly focuses the next case');
    if (fallback) {
      const art = next.locator('.feature-switch-art[data-spine]');
      await art.locator('.poster-image').waitFor({ state: 'detached' });
      assert.ok(await art.locator('.poster-fallback').isVisible());
      assert.ok(await art.evaluate(node => {
        const spine = getComputedStyle(node, '::before');
        const title = node.closest('button').querySelector('.feature-switch-copy strong').textContent;
        return title && node.dataset.spine === title && !['none', 'normal', '""'].includes(spine.content)
          && spine.visibility === 'visible' && Number(spine.opacity) > 0 && parseFloat(spine.height) > 0
          && parseFloat(spine.width) > 0 && parseFloat(getComputedStyle(node).outlineWidth) > 0;
      }), 'A focused case without a poster shows its title spine and a focus outline');
    }
    const nextId = await next.getAttribute('data-movie-id');
    assert.notEqual(nextId, id);
    await page.keyboard.press('Enter');
    await selected(nextId);
  }
  await press(page.locator('#homeFeatureNext'));
  assert.ok(await cases.evaluateAll((nodes, old) => nodes.length === 4 &&
    nodes.every(node => !old.includes(node.dataset.movieId)), group), 'Fresh picks replace the four cases');
  await fits();
  await choose('cinema');
  await canvas.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.parallax-shell,.parallax-case,.parallax-room,[data-spine]').count(), 0);
  assert.equal(await hero.locator('.feature-switch > .feature-switch-art').count(), 4);
  if (!phone) {
    assert.deepEqual(await point(page, 16, 160), await point(page, 1340, 553),
      'Leaving Parallax disables pointer tracking for the look');
  }
  assert.deepEqual(errors, []);
  await page.close();
}

try {
  host = await startHost({ port: 0, directory, config: { sources: [] }, testing: {
    catalogSearch: async () => ({}),
    offline: { probe: async () => true, fetchImpl: async () => { throw Error('No live artwork'); } },
  } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--enable-unsafe-swiftshader'] });
  await visit(1366, 768);
  await visit(390, 844);
  await visit(1366, 768, { fallback: true });
  console.log('Parallax WebGL and CSS fallback, case selection, pointer motion, idle rendering, reduced motion and phone layout passed');
} finally {
  await browser?.close();
  await host?.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
