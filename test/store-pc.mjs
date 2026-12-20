// The video store as a full window: room size, walking, picking up a case,
// touch, a simulated controller and the plain shelves without 3D graphics.
// Needs Windows Chrome. Only the public catalog and generated jackets are used.
import { chromium } from './browser.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startHost } from '../server/main.mjs';
import { noPad } from './no-pad.mjs';
import { storeFigure } from './store-figure.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-store-'));
const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
let host, browser;

async function open(options = {}, graphics = true) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, ...options });
  // He greets night owls differently, so the checks always run in the evening.
  await page.addInitScript(() => { Date.prototype.getHours = () => 20; });
  page.setDefaultTimeout(15000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  await noPad(page);
  await hear(page);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    const own = url.origin === host.origin && !url.pathname.startsWith('/artwork/') && (graphics || !url.pathname.startsWith('/vendor/three'));
    if (own) return route.continue();
    return route.abort();
  });
  await page.addInitScript(() => document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) window.gmLocks = (window.gmLocks || 0) + 1; }));
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced);
  assert.ok(await page.evaluate(() => window.gmFakeLock), 'The real mouse is never fenced by a test');
  return page;
}
// The store opens in walking mode. Most checks start from the buttons instead.
async function enter(page, walking = false) {
  await page.locator('[data-shelf=store]').first().evaluate((el) => el.click());
  await page.waitForSelector('.store-scene-stage.is-three-ready');
  await page.waitForSelector('.store-scene.is-walking');
  if (walking) return;
  await page.evaluate(() => document.querySelector('.store-walk-stop').click());
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
}
// Real audio contexts, kept where the checks can read them.
const hear = (page) => page.addInitScript(() => {
  const Real = window.AudioContext;
  window.AudioContext = class extends Real { constructor(...all) { super(...all); window.shopAudio = this; } };
});
const at = (page) => page.evaluate(() => window.gmStoreWalk.at);
const hold = async (page, code, ms) => {
  await page.keyboard.down(code);
  await page.waitForTimeout(ms);
  await page.keyboard.up(code);
  await page.waitForTimeout(250);
};
// Face a shelf at reading distance, then pick up what is in the sight.
async function reachShelf(page) {
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(1700);
  await hold(page, 'KeyW', 1500);
  for (let i = 0; i < 8 && (await page.locator('.store-scene-hover').isHidden()); i++) await hold(page, 'KeyD', 60);
  assert.ok(await page.locator('.store-scene-hover').isVisible(), 'A cover comes into the sight at the shelf');
}

async function desktop() {
  const page = await open();
  await enter(page);
  const stage = await page.locator('.store-scene-stage').boundingBox();
  assert.deepEqual([stage.x, stage.y, stage.width, stage.height].map(Math.round), [0, 0, await page.evaluate(() => document.documentElement.clientWidth), 900]);
  // Search, aisles and spots all stay inside the window, clear of each other.
  const sign = await page.locator('.store-sign').boundingBox();
  for (const selector of ['#storeSearch', '.lucky-draw', '.store-aisle', '.store-year', '.store-camera-button']) {
    for (const node of await page.locator(selector).all()) {
      if (await node.isHidden()) continue;
      const box = await node.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= 1600 && box.y >= 0 && box.y + box.height <= 900, selector + ' is on screen');
    }
  }
  await page.click('[data-store-camera="1"]');
  await page.waitForTimeout(1700);
  const rows = await page.locator('.store-shelf-button').evaluateAll((list) => list.map((b) => b.getBoundingClientRect()).map((r) => [r.top, r.bottom]));
  const spots = await page.locator('.store-scene-controls').boundingBox();
  assert.equal(rows.length, 24);
  assert.ok(rows.every(([top, bottom]) => top > sign.y + sign.height && bottom < spots.y + 4), 'Three shelf rows fit between sign and buttons');

  await page.click('.store-walk');
  await page.waitForSelector('.store-scene.is-walking');
  assert.equal(await page.locator('.store-sign').isVisible(), false);
  assert.equal(await page.locator('.topbar').isVisible(), false);
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(1700);
  const start = await at(page);
  await hold(page, 'KeyW', 900);
  const ahead = await at(page);
  assert.ok(ahead[1] < start[1] - 0.9, 'W walks into the store');
  assert.ok(Math.abs(ahead[0] - start[0]) < 0.6);
  await hold(page, 'ArrowLeft', 400);
  assert.ok((await at(page))[2] > ahead[2] + 0.4, 'The left arrow turns left');
  // Nothing in the room can be walked through, whatever the direction.
  await page.keyboard.down('ShiftLeft');
  const solid = [[-5.1, 0.57], [-2.05, 0.57], [2.05, 0.57], [5.1, 0.57]];
  // A diagonal sprint can reach the open front door. Sample every frame
  // so a skipped threshold or a trip through the glass still fails.
  await page.evaluate(() => {
    const points = [];
    function sample() {
      points.push([...gmStoreWalk.at, gmStoreWalk.door]);
      frame = requestAnimationFrame(sample);
    }
    let frame = requestAnimationFrame(sample);
    window.finishSprint = () => { cancelAnimationFrame(frame); return points; };
  });
  for (const code of ['KeyA', 'KeyW', 'KeyD', 'KeyS', 'KeyA']) {
    await page.keyboard.down(code);
    await page.waitForTimeout(960);
    await page.keyboard.up(code);
  }
  await page.keyboard.up('ShiftLeft');
  const path = await page.evaluate(() => window.finishSprint());
  assert.ok(path.length > 40, 'Sprint sampled throughout');
  let throughDoor = false;
  for (const [x, z, , opening] of path) {
    assert.ok(Math.abs(x) < 7.5 && z > -6.9, 'Inside side and rear walls');
    if (z >= 7.72 && z <= 8.38) {
      assert.ok(Math.abs(x) < 0.62 && opening > 0.7, 'Cross the front wall only through the open doors');
      throughDoor = true;
    } else if (z > 8.38) {
      assert.ok(throughDoor, 'No shortcuts through the windows');
    } else {
      throughDoor = false;
    }
    assert.ok(!solid.some(([c, w]) => Math.abs(x - c) < w && z > -4.6 && z < 2.1), 'Outside the racks');
    assert.ok(!(x > 2.9 && x < 7 && z > 3.6 && z < 4.95), 'Outside the counter');
    assert.ok(!(x < -7 && z > 3.72 && z < 4.48) && !(x > 3.28 && x < 3.96 && z > 7.02 && z < 7.72) && !(x > -4.08 && x < -3.03 && z > -5.36 && z < -4.88), 'Outside the cooler, the cabinet and the trolley');
  }

  await reachShelf(page);
  const name = (await page.locator('.store-scene-hover').innerText()).split(' · ')[0];
  await page.keyboard.press('KeyE');
  await page.waitForSelector('#storeFilmDialog[open]');
  assert.equal(await page.locator('#storeFilmTitle').innerText(), name);
  const before = await at(page);
  await page.keyboard.press('KeyS');
  await page.locator('.store-detail-close').click();
  await page.waitForSelector('#storeFilmDialog', { state: 'hidden' });
  assert.ok(await page.locator('.store-scene.is-walking').count(), 'Putting a case back continues the walk');
  assert.deepEqual((await at(page)).slice(0, 2).map((n) => n.toFixed(2)), before.slice(0, 2).map((n) => n.toFixed(2)));
  if (await page.locator('.store-scene.is-walking').count()) await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
  assert.ok(await page.locator('.store-sign').isVisible());
  assert.ok(await page.locator('.store-walk').evaluate((el) => el === document.activeElement));

  // Walking goes on after a pause, from the same place: with a key, or a click in the room.
  const paused = await at(page);
  await hold(page, 'KeyS', 500);
  assert.ok(await page.locator('.store-scene.is-walking').count(), 'A walking key carries on after a pause');
  assert.ok(Math.hypot((await at(page))[0] - paused[0], (await at(page))[1] - paused[1]) < 1.6);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
  await page.click('[data-store-camera="0"]');
  await page.waitForTimeout(1700);
  await page.mouse.click(800, 620);
  await page.waitForSelector('.store-scene.is-walking');
  assert.equal(await page.locator('#storeFilmDialog[open]').count(), 0);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));

  // Dragging looks around. A short click picks up a case.
  await page.click('[data-store-camera="0"]');
  await page.waitForTimeout(1700);
  const yaw = (await at(page))[2];
  await page.mouse.move(800, 620); await page.mouse.down(); await page.mouse.move(1100, 620, { steps: 6 }); await page.mouse.up();
  assert.ok((await at(page))[2] > yaw + 0.15);
  assert.equal(await page.locator('#storeFilmDialog[open]').count(), 0);
  // Typing in the search field never moves anybody.
  const still = await at(page);
  await page.fill('#storeSearch', ''); await page.locator('#storeSearch').pressSequentially('wasd');
  assert.deepEqual(await at(page), still);
  // The case-by-case shelves remain one click below.
  await page.click('.store-browse-cases');
  assert.ok(await page.locator('.store-case').first().evaluate((el) => el === document.activeElement));
  // Leaving the store while walking restores the page.
  await page.evaluate(() => scrollTo(0, 0));
  await page.click('.store-walk');
  await page.waitForSelector('.store-scene.is-walking');
  await page.evaluate(() => document.querySelector('[data-shelf=all], [data-shelf=home], .nav-item')?.click());
  await page.waitForFunction(() => !document.body.classList.contains('store-walking'));
  assert.ok(await page.locator('.topbar').isVisible());
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Full window, shelf fit, walking, collisions, pick-up, drag look and shelves passed');
}

async function controller() {
  const page = await open({ viewport: { width: 1920, height: 1080 } });
  await page.evaluate(() => {
    const pad = (window.pad = { mapping: 'standard', connected: true, index: 0, axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await page.waitForSelector('body.tv-mode');
  const press = (button) => page.evaluate(async (i) => {
    const frames = async () => { for (let n = 0; n < 3; n++) await new Promise((r) => requestAnimationFrame(r)); };
    window.pad.buttons[i].pressed = true; await frames(); window.pad.buttons[i].pressed = false; await frames();
  }, button);
  const push = async (axis, value, ms) => {
    await page.evaluate(([a, v]) => { window.pad.axes[a] = v; }, [axis, value]);
    await page.waitForTimeout(ms);
    await page.evaluate((a) => { window.pad.axes[a] = 0; }, axis);
    await page.waitForTimeout(250);
  };
  await enter(page);
  const sign = await page.locator('.store-sign').boundingBox();
  assert.ok(sign.x >= 0 && sign.x + sign.width <= 1920 && sign.y + sign.height < 500);
  // D-pad: an aisle, down to the spots, along to Keep walking, then A.
  await page.focus('.store-year[aria-pressed=true]');
  await press(13);
  assert.ok(await page.locator('.store-camera-button:focus').count());
  for (let i = 0; i < 4; i++) await press(15);
  assert.equal(await page.locator(':focus').innerText(), 'Keep walking');
  await press(0);
  await page.waitForSelector('.store-scene.is-walking');
  assert.match(await page.locator('.store-walk-hint').innerText(), /Left stick/);
  const start = await at(page);
  await push(1, -1, 900);
  assert.ok((await at(page))[1] < start[1] - 0.9, 'The left stick walks');
  await push(2, 1, 400);
  assert.ok((await at(page))[2] < start[2] - 0.4, 'The right stick looks');
  await press(5);
  await page.waitForTimeout(1700);
  for (let i = 0; i < 3; i++) if ((await at(page))[1] > -3) { await press(5); await page.waitForTimeout(1700); }
  await press(4); await page.waitForTimeout(1700);
  await page.keyboard.press('Digit2'); await page.waitForTimeout(1700);
  await push(1, -1, 1300);
  for (let i = 0; i < 8 && (await page.locator('.store-scene-hover').isHidden()); i++) await push(0, 0.8, 80);
  await press(0);
  await page.waitForSelector('#storeFilmDialog[open]');
  await press(1);
  await page.waitForSelector('#storeFilmDialog', { state: 'hidden' });
  assert.ok(await page.locator('.store-scene.is-walking').count());
  await press(1);
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
  assert.equal(await page.locator(':focus').innerText(), 'Keep walking');
  // After a pause, A carries on and B pauses again.
  await press(0);
  await page.waitForSelector('.store-scene.is-walking');
  await press(1);
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
  await press(14);
  assert.equal(await page.locator(':focus').innerText(), 'Counter');
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Simulated controller: focus path, both sticks, pick-up and Back passed');
}

async function sections() {
  const page = await open();
  await enter(page);
  // Every genre shelf opens on the middle of the back wall, from A to Z.
  const heading = page.locator('.store-scene-heading');
  await page.click('[data-store-camera="1"]');
  await page.waitForTimeout(1700);
  const names = () => page.locator('.store-shelf-button:not([hidden])').evaluateAll((list) => list.map((b) => b.getAttribute('aria-label')));
  const plain = (title) => title.replace(/^(the|an|a)\s+/i, '');
  let last = '';
  for (const aisle of ['new', 'action', 'scifi', 'comedy', 'family', 'drama', 'suspense', 'crime', 'horror']) {
    await page.click('[data-store-aisle="' + aisle + '"]');
    const shown = await names();
    assert.equal(shown.length, 24, aisle + ' fills the shelf');
    assert.notEqual(shown.join(), last, aisle + ' changes the shelf');
    last = shown.join();
    const titles = shown.map((label) => plain(label.slice(0, label.lastIndexOf(' · '))));
    assert.deepEqual(titles, titles.slice().sort((a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })), aisle + ' runs from A to Z');
    const years = shown.map((label) => Number(label.slice(-4)));
    assert.ok(years.every((year) => year >= (aisle === 'new' ? 2010 : 1990) && year <= 2012), aisle + ' stays in its years');
  }
  await page.click('[data-page=next]');
  assert.match(await heading.innerText(), /SHELF 2 OF/);
  assert.notEqual((await names()).join(), last);
  // Shop stock joins the library only when somebody takes it home.
  const before = await page.evaluate(() => [localStorage.length, window.FILM_CATALOG.movies.length]);
  await page.locator('.store-shelf-button:not([hidden])').first().click();
  await page.waitForSelector('#storeFilmDialog[open]');
  await page.locator('.store-detail-close').click();
  assert.deepEqual(await page.evaluate(() => [localStorage.length, window.FILM_CATALOG.movies.length]), before);
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Genre shelves, order, years and shelf paging passed');
}

async function sounds() {
  const page = await open();
  // Scripted calls count as a gesture in Chrome, so the page is told otherwise.
  await page.evaluate(() => { window.acted = { hasBeenActive: false }; Object.defineProperty(navigator, 'userActivation', { value: window.acted }); });
  await enter(page);
  assert.equal(await page.evaluate(() => Boolean(window.shopAudio)), false, 'Nothing sounds before the first click');
  await page.evaluate(() => {
    window.acted.hasBeenActive = true;
    window.songs = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (!this.loop && this.buffer?.duration > 30) window.songs.push(this);
      return start.apply(this,args);
    };
    const render = OfflineAudioContext.prototype.startRendering;
    window.rendered = 0;
    OfflineAudioContext.prototype.startRendering = async function () {
      const buffer = await render.call(this);
      if (buffer.duration > 30) window.rendered++;
      return buffer;
    };
  });
  const button = page.locator('.store-sound');
  const state = () => page.evaluate(() => window.shopAudio?.state);
  assert.equal(await button.innerText(), 'Sound on');
  await page.click('[data-store-camera="2"]');
  await page.waitForFunction(() => window.shopAudio?.state === 'running');
  // Finish the first tune after the real pre-render has run. A cached
  // promise assigned directly to source.buffer would silence the shop.
  await page.waitForFunction(() => window.rendered >= 2 && window.songs.length === 1);
  await page.evaluate(() => window.songs[0].stop());
  await page.waitForFunction(() => window.songs.length === 2);
  assert.ok(await page.evaluate(() => window.songs[1].buffer instanceof AudioBuffer && window.songs[0].buffer !== window.songs[1].buffer));
  await button.click();
  assert.equal(await button.innerText(), 'Sound off');
  await page.waitForFunction(() => window.shopAudio.state === 'suspended');
  await page.reload();
  await page.waitForFunction(() => window.gmSynced);
  await enter(page);
  assert.equal(await button.innerText(), 'Sound off', 'The choice is remembered');
  await page.click('[data-store-camera="2"]');
  await page.waitForTimeout(500);
  assert.equal(await state(), undefined, 'A silent shop starts no audio');
  // M works while walking.
  await page.click('.store-walk');
  await page.waitForSelector('.store-scene.is-walking');
  await page.keyboard.press('KeyM');
  await page.waitForFunction(() => window.shopAudio?.state === 'running');
  await hold(page, 'KeyW', 500);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
  // A film has the room to itself, and leaving the shop ends its sound.
  await page.evaluate(async () => {
    const rate = 8000, data = new DataView(new ArrayBuffer(44 + rate * 4));
    [...'RIFF'].forEach((c, i) => data.setUint8(i, c.charCodeAt())); data.setUint32(4, 36 + rate * 4, true);
    [...'WAVEfmt '].forEach((c, i) => data.setUint8(8 + i, c.charCodeAt()));
    data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 1, true); data.setUint32(24, rate, true);
    data.setUint32(28, rate * 2, true); data.setUint16(32, 2, true); data.setUint16(34, 16, true);
    [...'data'].forEach((c, i) => data.setUint8(36 + i, c.charCodeAt())); data.setUint32(40, rate * 4, true);
    const film = document.createElement('audio');
    film.id = 'film'; film.src = URL.createObjectURL(new Blob([data], { type: 'audio/wav' }));
    document.body.append(film); await film.play();
  });
  await page.waitForFunction(() => window.shopAudio.state === 'suspended');
  await page.evaluate(() => document.querySelector('#film').pause());
  await page.waitForFunction(() => window.shopAudio.state === 'running');
  await page.evaluate(() => document.querySelector('[data-shelf=all], [data-shelf=home], .nav-item')?.click());
  await page.waitForFunction(() => window.shopAudio.state === 'suspended');
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Shop sound: first click, switch, memory, M while walking, films and leaving passed');
}

async function phone() {
  const page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await enter(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  const stage = await page.locator('.store-scene-stage').boundingBox();
  assert.equal(Math.round(stage.height), 844);
  const fits = async (selector, tall, wide = 390) => {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= wide && box.height >= tall, selector);
  };
  // Search waits behind a button and opens in place of the aisles.
  await fits('.store-search-toggle', 40); await fits('.lucky-draw', 36);
  assert.equal(await page.locator('#storeSearch').isVisible(), false);
  await page.locator('.store-search-toggle').tap();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'storeSearch');
  await fits('#storeSearch', 40); await fits('#storeSearchButton', 40);
  await page.locator('.store-search-toggle').tap();
  assert.equal(await page.locator('#storeSearch').isVisible(), false);
  // Upright or on its side, the bars leave most of the room in view.
  const free = () => page.evaluate(() => {
    const box = (s) => document.querySelector(s).getBoundingClientRect(), bar = box('.topbar');
    const parts = [...document.querySelectorAll('.topbar :is(.brand,.app-navigation,.search-box,.top-actions)')].map((e) => e.getBoundingClientRect());
    const over = parts.some((a, i) => parts.slice(i + 1).some((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1));
    const open = box('.primary-shelves .active'), row = box('.primary-shelves');
    return { over, header: bar.bottom, room: (box('.store-scene-controls').top - box('.store-sign').bottom) / innerHeight, seen: open.left >= row.left - 1 && open.right <= row.right + 1, wide: document.documentElement.scrollWidth - innerWidth };
  });
  const upright = await free();
  assert.ok(!upright.over && upright.seen && upright.wide === 0 && upright.header <= 100 && upright.room > 0.7, JSON.stringify(upright));
  await page.setViewportSize({ width: 844, height: 340 });
  await page.waitForTimeout(400);
  const side = await free();
  assert.ok(!side.over && side.seen && side.wide === 0 && side.header <= 50 && side.room > 0.5, JSON.stringify(side));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  // Safari stops drawing when a page holds too many picture points.
  const points = await page.evaluate(() => window.gmStoreWalk?.sheet ?? 0);
  assert.ok(points > 0 && points < 16e6, 'The cover sheet stays inside the limit of a phone: ' + points);
  await page.locator('.store-walk').tap();
  await page.waitForSelector('.store-scene.is-walking');
  const start = await at(page);
  const stick = await page.locator('.store-stick').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const cx = stick.x + stick.width / 2, cy = stick.y + stick.height / 2;
  await touch('touchStart', cx, cy); await touch('touchMove', cx, cy - 55); await page.waitForTimeout(900); await touch('touchEnd');
  await page.waitForTimeout(250);
  const ahead = await at(page);
  assert.ok(ahead[1] < start[1] - 0.8, 'The touch stick walks');
  await touch('touchStart', 250, 400);
  for (let x = 240; x > 120; x -= 20) await touch('touchMove', x, 400);
  await touch('touchEnd');
  // Chrome ignores a tap that follows a drag at once.
  await page.waitForTimeout(700);
  assert.ok(Math.abs((await at(page))[2] - ahead[2]) > 0.15, 'Dragging looks around');
  await page.locator('.store-walk-stop').tap();
  await page.waitForFunction(() => !document.querySelector('.store-scene.is-walking'));
  await page.locator('.store-case').first().scrollIntoViewIfNeeded();
  await page.locator('.store-case').first().tap();
  await page.waitForSelector('#storeFilmDialog[open]');
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Phone layout, touch stick, drag look and shelves passed');
}

// Talk to the figure at the counter: keys, a controller and touch.
async function talking() {
  const told = (page) => page.evaluate(() => window.gmStoreWalk.hero);
  const finished = (page) => page.waitForFunction(() => window.gmStoreWalk.hero.done);
  const page = await open();
  await enter(page, true);
  await page.waitForFunction(() => window.gmStoreWalk.hero);
  await page.keyboard.press('Digit4');
  await page.waitForTimeout(1700);
  // Turn to him and come closer, until the prompt shows.
  const name = page.locator('.store-scene-hover');
  const meet = async () => {
    for (let i = 0; i < 30; i++) {
      if (await name.isVisible() && /^Talk to /.test(await name.innerText())) return;
      // Walking off can end behind the candy rack: start again from the counter.
      if (i === 12) { await page.keyboard.press('Digit4'); await page.waitForTimeout(1700); }
      const [x, z, yaw] = await at(page);
      const off = Math.atan2(-(4.2 - x), -(3.04 - z)) - yaw, turn = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(turn) > 0.07) await hold(page, turn > 0 ? 'ArrowLeft' : 'ArrowRight', Math.min(400, Math.abs(turn) * 420));
      else await hold(page, 'KeyW', 160);
    }
    assert.fail('He is within reach of the counter, from ' + (await at(page)).map((n) => n.toFixed(2)) + ', ' + (await page.evaluate(() => document.querySelector('.store-scene').className + ' ' + document.body.className)));
  };
  await meet();
  await page.keyboard.press('KeyE');
  await page.waitForSelector('.store-talk:not([hidden])');
  assert.match((await told(page)).text, /GOSTBUSTERS/);
  // A second press shows the whole line at once.
  await page.keyboard.press('KeyE');
  assert.equal((await told(page)).done, true);
  const choices = page.locator('.store-talk-choice');
  assert.equal(await choices.count(), 4);
  await page.keyboard.press('Digit1');
  await finished(page);
  const before = await at(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await finished(page);
  assert.deepEqual((await at(page)).slice(0, 2), before.slice(0, 2), 'Arrows choose and do not walk while he talks');
  assert.match(await choices.first().innerText(), /Let me see it/);
  const line = (await told(page)).text;
  await page.keyboard.press('Digit1');
  await page.waitForSelector('#storeFilmDialog[open]');
  const title = await page.locator('#storeFilmDialog h2').first().innerText();
  assert.ok(line.includes(title), 'The film he named opens');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#storeFilmDialog', { state: 'hidden' });
  await meet();
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.gmStoreWalk.hero.open);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.gmStoreWalk.hero.open);
  assert.ok(await page.locator('.store-scene.is-walking').count(), 'Leaving the talk stays in the store');
  // Two more ways out: the Leave button, and walking off.
  for (const leave of [() => page.click('.store-talk-leave'), () => page.keyboard.press('KeyS')]) {
    await meet();
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.gmStoreWalk.hero.open);
    await page.waitForTimeout(450);
    await leave();
    await page.waitForFunction(() => !window.gmStoreWalk.hero.open);
    assert.ok(await page.locator('.store-scene.is-walking').count());
  }
  // With the mouse held by the view, talking sets it free to click any answer.
  await meet();
  const middle = await page.locator('.store-scene canvas').boundingBox();
  await page.mouse.click(middle.x + middle.width / 2, middle.y + middle.height / 2);
  await page.waitForTimeout(250);
  if (!(await page.evaluate(() => window.gmStoreWalk.hero.open))) await page.keyboard.press('KeyE');
  await page.waitForFunction(() => window.gmStoreWalk.hero.open && !document.pointerLockElement);
  assert.ok(await page.evaluate(() => window.gmLocks > 0), 'the view held the mouse before the talk');
  await finished(page);
  const asked = (await told(page)).text;
  await page.mouse.click(middle.x + 60, middle.y + middle.height / 2);
  await page.waitForTimeout(200);
  assert.equal((await told(page)).text, asked, 'a click beside the answers chooses nothing');
  const third = choices.nth(2), wish = await third.innerText();
  await third.hover();
  assert.ok(await third.evaluate((b) => b.classList.contains('is-chosen')), wish);
  await third.click();
  await page.waitForFunction((old) => window.gmStoreWalk.hero.text !== old, asked);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !window.gmStoreWalk.hero.open);
  assert.ok(await page.locator('.store-scene.is-walking').count());
  // The same with a controller.
  await page.evaluate(() => {
    const pad = (window.pad = { mapping: 'standard', connected: true, index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })) });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await page.waitForSelector('body.tv-mode');
  const press = (button) => page.evaluate(async (i) => {
    const frames = async () => { for (let n = 0; n < 3; n++) await new Promise((r) => requestAnimationFrame(r)); };
    window.pad.buttons[i].pressed = true; await frames(); window.pad.buttons[i].pressed = false; await frames();
  }, button);
  await page.waitForTimeout(300);
  await meet();
  await press(0);
  await page.waitForFunction(() => window.gmStoreWalk.hero.open);
  await press(0);
  await finished(page);
  const picked = () => choices.evaluateAll((list) => list.findIndex((b) => b.classList.contains('is-chosen')));
  const first = await picked();
  await press(15);
  assert.notEqual(await picked(), first, 'The D-pad moves between answers');
  const box = await page.locator('.store-talk').boundingBox();
  assert.ok(box.x >= 0 && box.y + box.height <= 900);
  await press(1);
  await page.waitForFunction(() => !window.gmStoreWalk.hero.open);
  // Holding the stick walks off as well.
  await meet();
  await press(0);
  await page.waitForFunction(() => window.gmStoreWalk.hero.open);
  await page.waitForTimeout(450);
  await page.evaluate(() => { window.pad.axes[1] = 1; });
  await page.waitForFunction(() => !window.gmStoreWalk.hero.open);
  await page.evaluate(() => { window.pad.axes[1] = 0; });
  assert.deepEqual(page.errors, []);
  await page.close();
  // Touch: a tap on him, then a tap on an answer.
  const small = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await enter(small);
  await small.waitForFunction(() => window.gmStoreWalk.hero);
  await small.locator('[data-store-camera="3"]').tap();
  await small.waitForTimeout(1900);
  const spot = await small.evaluate(() => window.gmStoreWalk.heroOnScreen);
  assert.ok(spot, 'He is in view from the counter');
  await small.touchscreen.tap(...spot);
  await small.waitForFunction(() => window.gmStoreWalk.hero.open);
  await small.waitForFunction(() => window.gmStoreWalk.hero.done);
  const answer = small.locator('.store-talk-choice').first(), size = await answer.boundingBox();
  assert.ok(size.height >= 40 && size.x >= 0 && size.x + size.width <= 390, 'Answers fit a thumb');
  const heard = (await told(small)).text;
  await answer.tap();
  await small.waitForFunction((old) => window.gmStoreWalk.hero.text !== old, heard);
  assert.deepEqual(small.errors, []);
  await small.close();
  console.log('Talking: keys, simulated controller and touch passed');
}

// The local news on a hanging set, and the front door to the car park.
async function news() {
  const page = await open();
  await enter(page);
  const spot = await page.waitForFunction(() => gmStoreWalk.setOnScreen).then((handle) => handle.jsonValue());
  await page.mouse.move(...spot);
  await page.waitForFunction(() => document.querySelector('.store-scene-hover').textContent === 'Turn up the news');
  await page.mouse.click(...spot);
  await page.waitForSelector('#storeNews[open]');
  assert.match(await page.locator('#storeNews').innerText(), /Not a real alert/);
  await page.getByRole('button', { name: 'Turn it off' }).click();
  await page.waitForFunction(() => !document.querySelector('#storeNews'));
  await page.mouse.click(...spot);
  // One press for each line, and the last one leads back to the same spot.
  const lines = await page.evaluate(() => GosterStoreNews.LINES.length), before = await at(page);
  for (let i = 0; i < lines; i++) await page.locator('.news-next').click();
  await page.waitForFunction(() => !document.querySelector('#storeNews'));
  assert.deepEqual(await at(page), before);
  assert.equal(await page.evaluate(() => gmStoreWalk.hero.open), false, 'the news starts nothing else');
  // The door opens for whoever walks up to it, lets them out and back in.
  await page.evaluate(() => document.querySelector('.store-walk').click());
  await page.waitForSelector('.store-scene.is-walking');
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(1700);
  for (let i = 0; i < 40 && Math.abs(Math.sin((await at(page))[2])) > 0.06 || Math.cos((await at(page))[2]) > 0; i++) await hold(page, 'ArrowLeft', 60);
  await page.waitForFunction(() => gmStoreWalk.door > 1.3);
  for (let i = 0; i < 16 && Math.abs((await at(page))[0]) > 0.16; i++) await hold(page, (await at(page))[0] > 0 ? 'KeyD' : 'KeyA', 40);
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => gmStoreWalk.at[1] > 9.2);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyS');
  await page.waitForFunction(() => gmStoreWalk.at[1] < 5.4);
  await page.keyboard.up('KeyS');
  await page.waitForFunction(() => gmStoreWalk.door < 0.1);
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('The local news, and out of the front door and back passed');
}

async function plain() {
  const page = await open({}, false);
  await page.locator('[data-shelf=store]').first().evaluate((el) => el.click());
  await page.waitForSelector('.video-store.no-room');
  const sign = await page.locator('.store-sign').boundingBox(), first = await page.locator('.store-case').first().boundingBox();
  assert.ok(first.y > sign.y + sign.height, 'The shelves start below the sign');
  await page.locator('.store-case').first().click();
  await page.waitForSelector('#storeFilmDialog[open]');
  const contrast = await page.locator('#storeFilmDialog').evaluate((dialog) => {
    function luminance(rgb) {
      const channels = rgb.match(/[\d.]+/g).slice(0, 3).map((raw) => {
        const c = Number(raw) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    }
    const values = [];
    for (const look of GosterLooks.names) {
      GosterLooks.use(look);
      const paper = luminance(getComputedStyle(dialog).backgroundColor);
      for (const selector of ['h2', '.store-staff-note', '.store-detail-description', '.store-detail-meta', '.store-detail-status']) {
        const ink = luminance(getComputedStyle(dialog.querySelector(selector)).color);
        values.push({ look, selector, ratio: (Math.max(ink, paper) + .05) / (Math.min(ink, paper) + .05) });
      }
    }
    return values;
  });
  for (const { look, selector, ratio } of contrast) assert.ok(ratio >= 4.5, look + ' ' + selector + ' contrast ' + ratio);
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Shelves without the room and rental insert contrast across looks passed');
}

async function calm() {
  // Reduced motion: spots change at once, and turning continues from there.
  const page = await open({ reducedMotion: 'reduce' });
  await enter(page);
  await page.click('.store-walk');
  await page.waitForSelector('.store-scene.is-walking');
  await page.keyboard.press('Digit4');
  await page.waitForTimeout(150);
  const counter = await at(page);
  assert.ok(Math.abs(counter[0] - 0.9) < 0.05 && Math.abs(counter[1] - 4.9) < 0.05);
  await hold(page, 'ArrowRight', 60);
  assert.ok(Math.abs((await at(page))[2] - counter[2]) < 0.6);
  assert.deepEqual(page.errors, []);
  await page.close();
  console.log('Reduced motion passed');
}

try {
  writeFileSync(join(directory, 'clerk.glb'), storeFigure());
  host = await startHost({ directory, port: 0, config: { sources: [] }, testing: { catalogSearch: async () => ({}) } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: gpu });
  const only = process.argv[2];
  for (const check of [desktop, sections, sounds, controller, talking, news, phone, plain, calm]) if (!only || check.name === only) await check();
} finally {
  await browser?.close();
  await host?.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
