// A synthetic store and the fake pointer lock. No connected input device,
// private library, remote artwork or live store host is used here.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-controls-'));
let host, browser;
try {
  host = await startHost({ directory, port: 0, config: { sources: [] }, testing: { catalogSearch: async () => ({}) } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const errors = [];
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => errors.push(error.message));
  await noPad(page);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === host.origin && !url.pathname.startsWith('/artwork/') ? route.continue() : route.abort();
  });
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced && window.gmFakeLock);
  await page.locator('[data-shelf=store]').first().evaluate(node => node.click());
  await page.waitForSelector('.store-scene.is-walking.touch-walk');
  const at = () => page.evaluate(() => window.gmStoreWalk.at);
  const move = page.locator('.store-stick'), look = page.locator('.store-look');
  const center = async (node, id) => {
    const { x, y, width, height } = await node.boundingBox();
    return { x: x + width / 2, y: y + height / 2, id };
  };
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const left = await center(move, 1), right = await center(look, 2);
  const forward = { ...left, y: left.y - 86 }, turn = { ...right, x: right.x - 47 };
  const start = await at();
  await touch('touchStart', left, right);
  await touch('touchMove', forward, turn);
  await page.waitForSelector('.store-stick.is-hurrying');
  await page.waitForFunction(([x, z, yaw]) => {
    const [a, b, c] = window.gmStoreWalk.at;
    return Math.hypot(x - a, z - b) > 0.5 && c > yaw + 0.28;
  }, start);
  await touch('touchCancel');
  const settled = async () => {
    await page.waitForTimeout(650);
    const before = await at();
    await page.waitForTimeout(300);
    const after = await at();
    assert.ok(after.every((v, i) => Math.abs(v - before[i]) < 0.025), 'No movement after cancellation');
  };
  await settled();
  assert.equal(await page.locator('.is-held,.is-hurrying').count(), 0);
  // The first swipe after leaving the Look stick must keep aiming in
  // the same direction. Start from rest and stay clear of the HUD.
  const stickHeading = (await at())[2];
  const drag = { x: 184, y: 394, id: 1 };
  await touch('touchStart', drag);
  await touch('touchMove', { ...drag, x: drag.x - 48 });
  await touch('touchEnd');
  assert.ok((await at())[2] > stickHeading + .04, 'A left swipe should continue the left turn');
  await touch('touchStart', left);
  await touch('touchMove', forward);
  await page.waitForSelector('.store-stick.is-hurrying');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await touch('touchEnd');
  await settled();

  const panel = page.locator('.store-control-sheet');
  const open = () => page.locator('.store-walk-adjust').tap();
  const close = () => panel.getByRole('button', { name: 'Done' }).tap();
  await open();
  for (const key of ['speed', 'swap', 'invert', 'steady']) await panel.locator('[data-control=' + key + ']').tap();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('gm-store-controls'))), { speed: 1.35, swap: true, invert: true, steady: true });
  await close();
  await page.waitForSelector('.store-scene.swap-sticks');
  assert.ok((await center(move)).x > (await center(look)).x);
  await open();
  await panel.getByRole('button', { name: 'Outside' }).tap();
  await page.waitForFunction(() => window.gmStoreWalk.at[1] > 10);
  await page.keyboard.press('Digit1');
  await page.waitForFunction(() => window.gmStoreWalk.at[1] < 7);
  await page.keyboard.press('Digit5');
  await page.waitForFunction(() => window.gmStoreWalk.at[1] > 10);
  await page.locator('.river-clock').waitFor();
  const zoom = () => page.evaluate(() => window.gmStoreWalk.zoom);
  const exit = page.locator('.store-zoom-done');
  const unchanged = await at();
  await touch('touchStart', { x: 150, y: 360, id: 1 }, { x: 230, y: 360, id: 2 });
  await touch('touchMove', { x: 110, y: 360, id: 1 }, { x: 270, y: 360, id: 2 });
  await touch('touchEnd');
  await exit.waitFor();
  assert.equal(await zoom(), 2);
  assert.deepEqual(await at(), unchanged);
  await exit.tap();
  await page.waitForFunction(() => window.gmStoreWalk.zoom === 1);
  for (const [width, height] of [[320, 568], [844, 340], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(200);
    const boxes = await page.locator('.store-stick,.store-look,.store-walk-tools button,.river-clock:visible').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    for (const [i, b] of boxes.entries()) {
      assert.ok(b.left >= 0 && b.top >= 0 && b.right <= width && b.bottom <= height && b.height >= 44, JSON.stringify(b));
      assert.ok(boxes.slice(0, i).every(a => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));
    }
    await open();
    assert.ok(await panel.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await close();
    await page.locator('.store-inspect').tap();
    await exit.waitFor();
    assert.equal(await zoom(), 3);
    assert.ok(await move.isHidden() && await look.isHidden() && await page.locator('.river-clock').isHidden());
    const bar = await page.locator('.store-zoom-tools').boundingBox();
    assert.ok(bar.x >= 0 && bar.x + bar.width <= width && bar.y >= 0 && bar.height >= 44);
    await page.getByRole('button', { name: 'Zoom in', exact: true }).tap();
    assert.equal(await zoom(), 3.5);
    await exit.tap();
    assert.equal(await zoom(), 1);
  }
  await open();
  await panel.getByRole('button', { name: 'New releases' }).tap();
  await page.waitForFunction(() => window.gmStoreWalk.at[1] < -3);
  // Keep one thumb moving while picking up a film with the other.
  const moving = await center(move, 1);
  await touch('touchStart', moving);
  await touch('touchMove', { ...moving, y: moving.y - 62 });
  await page.waitForFunction(() => window.gmStoreWalk.at[1] < -6.65);
  // The central upright is between two cases. Nudge the stick sideways.
  await touch('touchMove', { ...moving, x: moving.x + 16, y: moving.y - 62 });
  await page.waitForSelector('.store-look.has-target');
  await touch('touchMove', { ...moving, y: moving.y - 62 });
  await page.waitForTimeout(120);
  const aimed = await page.locator('.store-scene-hover').innerText();
  await touch('touchStart', { ...moving, y: moving.y - 62 }, await center(look, 2));
  await touch('touchEnd');
  await page.waitForSelector('#storeFilmDialog[open]');
  await page.keyboard.press('KeyZ');
  assert.equal(await zoom(), 1);
  assert.ok(aimed.startsWith(await page.locator('#storeFilmTitle').innerText()));
  await page.keyboard.press('Escape');
  await settled();
  await page.keyboard.press('Digit1');
  const before = await at();
  await page.keyboard.press('KeyZ');
  assert.equal(await zoom(), 3);
  await page.keyboard.press('Equal');
  assert.equal(await zoom(), 3.5);
  for (let i = 0; i < 7; i++) await page.keyboard.press('Equal');
  assert.equal(await zoom(), 6);
  await page.keyboard.press('Escape');
  assert.equal(await zoom(), 1);
  assert.deepEqual(await at(), before);
  await page.keyboard.press('KeyQ');
  assert.ok(Math.abs((await at())[2] - before[2] - Math.PI) < 0.01);
  await page.keyboard.press('KeyH');
  await panel.waitFor();
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.evaluate(() => window.gmStoreWalk.act('audio'));
  assert.ok(Math.abs((await at())[2] - before[2] - 2 * Math.PI) < 0.01);
  await page.evaluate(() => window.gmStoreWalk.drive({ buttons: { 6: { pressed: true } } }));
  assert.equal(await zoom(), 3);
  await page.evaluate(() => window.gmStoreWalk.act('nextShelf'));
  assert.equal(await zoom(), 3.5);
  await page.evaluate(() => window.gmStoreWalk.drive(null));
  assert.equal(await zoom(), 1);
  await page.evaluate(() => window.gmStoreWalk.drive({ axes: [0.1, 0.1, -0.1, -0.1] }));
  await settled();
  await page.evaluate(() => window.gmStoreWalk.act('search'));
  await panel.waitFor();
  assert.match(await panel.innerText(), /RT to hurry/);
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  await page.keyboard.press('Slash');
  await page.waitForFunction(() => document.activeElement.id === 'storeSearch' && !window.gmStoreWalk.on);
  assert.deepEqual(errors, []);
  console.log('Multi-touch movement, interruption, settings, Outside, pinch zoom, interaction, keys and simulated controller passed');
} finally {
  await browser?.close();
  await host?.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
