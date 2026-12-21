// Exercise the complete PC input path with a disposable library and a private
// test pipe. Only the tray app is simulated. No real desktop input is sent.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-sense-'));
const sensePipe = process.platform === 'win32'
  ? '\\\\.\\pipe\\gm-sense-' + randomUUID() : join(directory, 'right.sock');
const clients = new Set(), errors = [];
let yaw = 0, frame = null, pulses = 0;
function send(buttons = 0, y = 0) { frame = [yaw, 0, 0, y, buttons]; }
const tray = createServer(socket => {
  clients.add(socket);
  let timer;
  socket.on('data', bytes => {
    if (!/^W+$/.test(bytes.toString())) errors.push('Unexpected pipe request');
    pulses += bytes.length;
    if (timer) return;
    socket.write('null\n');
    timer = setInterval(() => {
      if (frame !== undefined && socket.writable) socket.write(JSON.stringify(frame) + '\n');
    }, 16);
  });
  socket.on('error', e => { if (!['EPIPE', 'ECONNRESET'].includes(e.code)) errors.push(e.message); });
  socket.on('close', () => { clearInterval(timer); clients.delete(socket); });
});
async function released() {
  for (let i = 0; i < 80 && clients.size; i++) await delay(25);
  assert.equal(clients.size, 0, 'The air mouse owns the controller again');
}

let browser, host;
try {
  tray.listen(sensePipe);
  await once(tray, 'listening');
  host = await startHost({ directory, port: 0, config: { sources: [] },
    testing: { sensePipe, catalogSearch: async () => ({}) } });
  browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  await noPad(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === host.origin && !url.pathname.startsWith('/artwork/') ? route.continue() : route.abort();
  });
  await page.goto(host.origin, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gmSynced && window.gmFakeLock);
  assert.equal(clients.size, 0, 'Browsing the library leaves Sense alone');
  await page.locator('[data-shelf=store]').first().evaluate(node => node.click());
  await page.waitForSelector('.store-scene.is-walking', { timeout: 60000 });
  const connected = page.locator('.store-scene.is-walking.sense-walk');
  const at = () => page.evaluate(() => window.gmStoreWalk.at);
  const settled = async () => {
    await delay(700);
    const pose = await at();
    await delay(250);
    assert.ok((await at()).every((v, i) => Math.abs(v - pose[i]) < .02), 'No stale input');
  };
  async function neutral() {
    send();
    await connected.waitFor();
    await delay(150);
    assert.equal(clients.size, 1);
  }
  await neutral();
  await page.waitForFunction(() => !document.pointerLockElement);
  const start = await at();
  send(0, .8);
  await page.waitForFunction(z => gmStoreWalk.at[1] < z - .45, start[1]);
  frame = undefined; // Silent pipe mid-stride. The host is still connected.
  await settled();
  await neutral();
  const ahead = await at();
  send(32, .6);
  await page.waitForFunction(x => gmStoreWalk.at[0] > x + .25, ahead[0]);
  send(32);
  await delay(100);
  send();
  await settled();
  assert.ok(Math.abs((await at())[1] - ahead[1]) < .08, 'Stick click plus up strafes right');
  const controls = page.locator('.store-control-sheet');
  assert.ok(await controls.isHidden(), 'Finishing a strafe does not open Controls');

  const look = (await at())[2];
  for (let i = 0; i < 8; i++) { yaw += 1; send(); await delay(25); }
  await page.waitForFunction(a => gmStoreWalk.at[2] > a + .08, look);
  send(16);
  await delay(120);
  const held = (await at())[2];
  yaw -= 8; send(16);
  await delay(140);
  send();
  await delay(180);
  assert.ok(Math.abs((await at())[2] - held) < .02, 'Returning the wrist under Options causes no jump');
  send(4);
  await page.waitForFunction(() => gmStoreWalk.zoom > 1);
  frame = null; // Right controller went to sleep while squeezing the grip.
  await page.waitForFunction(() => gmStoreWalk.zoom === 1);
  await connected.waitFor({ state: 'hidden' });
  await neutral();

  // A short stick click yields to the desktop pointer for the settings sheet.
  send(32);
  await delay(90);
  send();
  await controls.waitFor();
  await released();
  await controls.getByRole('button', { name: 'New releases' }).click();
  await neutral();
  // The shelf view fits the current viewport and can be out of reach.
  await page.waitForFunction(() => gmStoreWalk.at[1] < -3);
  send(0, .65);
  await page.waitForFunction(() => gmStoreWalk.at[1] < -5.6);
  send();
  await settled();
  // The centre line is between covers. Strafe just past the central upright.
  send(32, .5);
  await page.waitForFunction(() => gmStoreWalk.at[0] > .15);
  send();
  await settled();
  const hover = page.locator('.store-scene-hover:not(.is-person)');
  await hover.waitFor();
  const aimed = await hover.innerText();
  send(8);
  await page.waitForSelector('#storeFilmDialog[open]');
  await released();
  assert.ok(aimed.startsWith(await page.locator('#storeFilmTitle').innerText()));
  send();
  await page.locator('.store-detail-close').click();
  await neutral();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await released();
  const facing = (await at())[2];
  yaw += 32; send(); // Wrist motion outside the game is a new baseline.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await neutral();
  assert.ok(Math.abs((await at())[2] - facing) < .02, 'Refocusing does not replay desktop motion');
  send(2);
  await page.waitForSelector('.store-scene.is-paused');
  await released();
  assert.ok(pulses > 5);
  assert.deepEqual(errors, []);
  console.log('Sense walk, strafe, gyro, clutch, grip, lost input, Controls, trigger pick-up and pause passed');
} finally {
  await browser?.close();
  await host?.close();
  for (const socket of clients) socket.destroy();
  tray.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
