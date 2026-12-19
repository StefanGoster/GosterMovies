// The Long Signal in Windows Chrome: keyboard, a simulated controller, touch
// and reduced motion, on a library of its own and without private scenery.
import { chromium } from 'playwright-core';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { startHost } from '../server/main.mjs';
import { noPad } from './no-pad.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-game-'));
let host, browser;
async function open(options = {}, pad = false) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  page.setDefaultTimeout(30000);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) page.errors.push(m.text()); });
  await noPad(page);
  if (pad) await page.addInitScript(() => {
    window.testPad = { id: 'Test', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 0 };
    navigator.getGamepads = () => [window.testPad];
  });
  await page.route('**/*', (route) => { const url = new URL(route.request().url()); return url.origin === host.origin && !url.pathname.startsWith('/artwork/') ? route.continue() : route.abort(); });
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced);
  assert.equal(await page.evaluate(() => [...document.scripts].filter((s) => /valley-view/.test(s.src)).length), 0, 'the game is only fetched when it is wanted');
  await page.evaluate(() => GosterMoviesNavigation.offline('game'));
  await page.waitForSelector('#gameStart');
  return page;
}
const now = (page) => page.evaluate(() => { const g = GosterGame.now, p = g.mode === 'foot' ? g.foot.p : g.mode === 'board' ? g.board.p : g.car.p; return { mode: g.mode, state: p.state, x: p.x, y: p.y, z: p.z, speed: p.speed || 0, paused: g.paused, playing: g.playing, task: g.task?.id }; });
const until = (page, check, arg) => page.waitForFunction(check, arg);
const ready = (page) => until(page, () => window.GosterGame?.now?.ready && document.querySelector('#valleyPlay'));
const settled = (page) => until(page, () => GosterGame.now.playing && GosterGame.now.task && !GosterGame.now.pending && !GosterGame.now.busy && !document.querySelector('.vg-card:not([hidden])'));
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
async function clean(page, name) { assert.deepEqual(page.errors, []); await page.close(); console.log(name + ' passed'); }

async function keyboard() {
  const page = await open();
  await page.locator('#gameStart').focus();
  await page.keyboard.press('Enter');
  await ready(page);
  await page.keyboard.press('Enter');
  await settled(page);
  const start = await now(page);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(900);
  const walked = await now(page);
  await page.keyboard.down('ShiftLeft'); await page.waitForTimeout(700);
  const ran = await now(page);
  assert.ok(far(start, walked) > 1.5 && ran.speed > walked.speed + 0.8, 'W walks and Shift sprints ' + JSON.stringify([start, walked, ran]));
  await page.keyboard.press('Space');
  await until(page, () => GosterGame.now.foot.p.state !== 'ground');
  await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  await until(page, () => GosterGame.now.foot.p.state === 'ground');
  await page.evaluate(() => GosterGame.now.foot.reset(0, 5.2, 380, 0));
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyQ');
  await until(page, () => GosterGame.now.mode === 'board');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1200); await page.keyboard.up('KeyW');
  assert.ok((await now(page)).speed > 2, 'pushing moves the board');
  await page.keyboard.press('Space');
  await until(page, () => GosterGame.now.board.p.state === 'air');
  await until(page, () => GosterGame.now.board.p.state === 'roll');
  await page.keyboard.press('KeyQ');
  await until(page, () => GosterGame.now.mode === 'foot');
  // Into the car, down the street and out again.
  await page.evaluate(() => { const c = GosterGame.now.car.p; GosterGame.now.foot.reset(c.x + 1.8, c.y + 0.3, c.z, 0); });
  await until(page, () => document.querySelector('.vg-ask')?.textContent.includes('Drive'));
  await page.keyboard.press('KeyE');
  await until(page, () => GosterGame.now.mode === 'car');
  await page.waitForTimeout(400);
  const parked = await now(page);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW');
  assert.ok(far(parked, await now(page)) > 4, 'the car drives');
  await page.keyboard.down('KeyS'); await until(page, () => Math.abs(GosterGame.now.car.p.speed) < 2); await page.keyboard.up('KeyS');
  await until(page, () => document.querySelector('.vg-ask')?.textContent.includes('Get out'));
  await page.keyboard.press('KeyE');
  await until(page, () => GosterGame.now.mode === 'foot');
  // Every page of the pause menu, the arrow keys, and back into the game.
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForSelector('#valleyResume');
  for (const name of ['Runs', 'Tapes', 'Controls', 'Settings']) {
    await page.keyboard.press('KeyE');
    await page.waitForSelector(`.vg-tabs [aria-selected=true]:text-is("${name}")`);
  }
  await page.keyboard.press('Escape');
  await until(page, () => !GosterGame.now.paused);
  await page.keyboard.press('KeyM');
  await page.waitForSelector('#valleyResume');
  await page.click('#valleyLeave');
  await until(page, () => !document.querySelector('#valleyGame') && document.activeElement?.id === 'gameStart');
  // A finished chapter comes back, and the store's own keys still work after.
  await page.evaluate(() => localStorage.setItem('gm-valley-v1', JSON.stringify({ v: 1, step: 3, tapes: [2], best: {}, mood: 'rain', played: 60, done: false })));
  await page.click('#gameStart');
  await ready(page);
  assert.match(await page.locator('#valleyPlay').innerText(), /Continue/i);
  await page.keyboard.press('Escape');
  await until(page, () => !document.querySelector('#valleyGame'));
  assert.equal(await page.locator('#gameStart').innerText(), 'Continue');
  await clean(page, 'Keyboard');
}

async function controller() {
  const page = await open({}, true), PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, rt: 7, start: 9, up: 12, down: 13 };
  const press = async (name, ms = 120) => { await page.evaluate((i) => { testPad.buttons[i] = { pressed: true, value: 1 }; }, PAD[name]); await page.waitForTimeout(ms); await page.evaluate((i) => { testPad.buttons[i] = { pressed: false, value: 0 }; }, PAD[name]); await page.waitForTimeout(120); };
  const stick = (x, y) => page.evaluate(([a, b]) => { testPad.axes[0] = a; testPad.axes[1] = b; }, [x, y]);
  await page.evaluate(() => { const event = new Event('gamepadconnected'); event.gamepad = testPad; window.dispatchEvent(event); });
  await page.waitForTimeout(300);
  await page.locator('#gameStart').focus();
  await press('a');
  await ready(page);
  await page.waitForTimeout(300);
  // Down the list and back up, then play.
  const first = await page.evaluate(() => document.activeElement.id);
  await press('down');
  assert.notEqual(await page.evaluate(() => document.activeElement.id), first);
  await press('up');
  assert.equal(await page.evaluate(() => document.activeElement.id), first);
  await press('a');
  await settled(page);
  const start = await now(page);
  await stick(0, -1); await page.waitForTimeout(900);
  assert.ok(far(start, await now(page)) > 1.5, 'the left stick walks');
  await page.evaluate(() => { testPad.buttons[0] = { pressed: true, value: 1 }; });
  await until(page, () => GosterGame.now.foot.p.state !== 'ground');
  await page.evaluate(() => { testPad.buttons[0] = { pressed: false, value: 0 }; });
  await stick(0, 0);
  await page.evaluate(() => GosterGame.now.foot.reset(0, 5.2, 380, 0));
  await page.waitForTimeout(300);
  await press('y');
  await until(page, () => GosterGame.now.mode === 'board');
  await press('y');
  await until(page, () => GosterGame.now.mode === 'foot');
  await press('start');
  await page.waitForSelector('#valleyResume');
  await press('rb');
  await page.waitForSelector('.vg-tabs [aria-selected=true]:text-is("Runs")');
  await press('lb');
  await press('b');
  await until(page, () => !GosterGame.now.paused);
  assert.equal(await page.locator('#valleyGame').evaluate((d) => d.open), true, 'B in the menu only resumes');
  // A timed run starts from its list.
  await page.evaluate(() => { GosterGame.now.race('lap'); });
  await until(page, () => GosterGame.now.run && GosterGame.now.mode === 'car' && !GosterGame.now.run.wait);
  await page.evaluate(() => { testPad.buttons[7] = { pressed: true, value: 1 }; });
  await until(page, () => GosterGame.now.car.p.speed > 8);
  await clean(page, 'Simulated controller');
}

async function phone() {
  const page = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await page.locator('#gameStart').scrollIntoViewIfNeeded();
  await page.tap('#gameStart');
  await ready(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await page.tap('#valleyPlay');
  await settled(page);
  const boxes = await page.locator('.vg-touch button').evaluateAll((list) => list.map((b) => b.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
  assert.equal(boxes.length, 6);
  for (const [l, t, r, b] of boxes) assert.ok(l >= 0 && t >= 0 && r <= 844 && b <= 390 && r - l >= 44 && b - t >= 44, 'touch buttons fit and are large enough');
  for (let i = 0; i < boxes.length; i++) for (let k = i + 1; k < boxes.length; k++) assert.ok(boxes[i][2] <= boxes[k][0] + 1 || boxes[k][2] <= boxes[i][0] + 1 || boxes[i][3] <= boxes[k][1] + 1 || boxes[k][3] <= boxes[i][1] + 1, 'touch buttons stay apart');
  const start = await now(page), finger = await page.context().newCDPSession(page);
  const touch = (type, x, y) => finger.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 150, 260); await touch('touchMove', 150, 200); await page.waitForTimeout(1200);
  assert.ok(far(start, await now(page)) > 1.5, 'the left thumb walks ' + JSON.stringify([start, await now(page)]));
  await touch('touchEnd');
  await page.tap('.vg-touch button:text-is("Pause")');
  await page.waitForSelector('#valleyResume');
  await page.locator('#valleyLeave').scrollIntoViewIfNeeded();
  await page.tap('#valleyLeave');
  await until(page, () => !document.querySelector('#valleyGame'));
  await clean(page, 'Touch');
}

async function calm() {
  const page = await open({ reducedMotion: 'reduce' });
  // The menu opens under a resting mouse: Play stays chosen, and every item can be read.
  await page.click('#gameStart');
  await ready(page);
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'valleyPlay');
  const alike = () => page.evaluate(() => [...document.querySelectorAll('.vg-item')].filter((b) => { const s = getComputedStyle(b), sum = (c) => c.match(/[\d.]+/g).slice(0, 3).reduce((a, v) => a + Number(v), 0); return Math.abs(sum(s.color) - sum(s.backgroundColor)) < 200; }).map((b) => b.innerText));
  assert.deepEqual(await alike(), []);
  await page.hover('.vg-item:has-text("Credits")');
  assert.match(await page.evaluate(() => document.activeElement.innerText), /Credits/);
  assert.deepEqual(await alike(), []);
  await page.click('#valleyPlay');
  await settled(page);
  // The other weathers draw without a shader complaint.
  for (const mood of ['day', 'night', 'storm']) { await page.evaluate((name) => GosterGame.now.view.setMood(name), mood); await page.waitForTimeout(400); }
  await page.keyboard.press('Escape');
  await page.waitForSelector('#valleyResume');
  await clean(page, 'Reduced motion');
}

try {
  host = await startHost({ directory, port: 0, config: { sources: [] }, testing: { catalogSearch: async () => ({}) } });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const only = process.argv[2];
  for (const check of [keyboard, controller, phone, calm]) if (!only || check.name === only) await check();
} finally {
  await browser?.close();
  await host?.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
