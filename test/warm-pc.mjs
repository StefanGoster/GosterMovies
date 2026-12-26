/* Desktop Chrome + a temporary host. Opening a title lets the PC check and
   connect a source before Play. The status line says so, Play starts on that
   source, leaving the title lets it go and the switch turns the check off for
   this browser. A title with no working source says so before Play is
   pressed. The controller part uses a simulated gamepad, not a physical one. */
import { chromium } from './browser.mjs';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { Health } from '../server/health.mjs';
import { sample } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const clip = await sample({ duration: 45, tracks: ['eng'] });
let slow = 0;
const srv = createServer(async (req, res) => {
  if (req.url !== '/film') return res.writeHead(404).end();
  if (slow) await delay(slow);
  const [first, last] = (req.headers.range || 'bytes=0-').slice(6).split('-');
  const a = +first;
  const end = last === '' ? clip.length - 1 : Math.min(+last, clip.length - 1);
  res.writeHead(206, {
    'Content-Length': end - a + 1,
    'Accept-Ranges': 'bytes',
    ETag: '"fixture-v1"',
    'Content-Range': 'bytes ' + a + '-' + end + '/' + clip.length,
  });
  res.end(clip.subarray(a, end + 1));
});
srv.listen(0, '127.0.0.1');
await once(srv, 'listening');
const local = 'http://127.0.0.1:' + srv.address().port;
const keys = { select: 0, back: 1, up: 12, down: 13 };
const temp = mkdtempSync('.runtime/qa-');
let browser, host;
try {
  host = await startHost({
    port: 0,
    directory: temp,
    config: {
      localOrigins: [local],
      sources: [
        { id: 'insomnia-2002', label: 'Film 1080p', url: local + '/film' },
        { id: 'se7en-1995', label: 'Gone 1080p', url: local + '/gone' },
      ],
    },
    testing: { fixtures: new Map() },
  });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  }));
  const context = await browser.newContext({ viewport: { width: 1500, height: 920 } });
  const page = await context.newPage();
  await page.route('**/*', (r) => (r.request().url().startsWith(host.origin + '/') ? r.continue() : r.abort()));
  page.on('pageerror', (e) => console.error('Page error', e.message));
  const modes = () => new Health(temp).log.filter((r) => r.event === 'request').map((r) => r.mode);
  const line = page.locator('#preparedSource');
  const says = (text, timeout = 30000) =>
    page.waitForFunction(
      (text) => {
        const el = document.getElementById('preparedSource');
        return !el.hidden && el.textContent.includes(text);
      },
      text,
      { timeout },
    );
  const idle = async () => {
    for (let i = 0; i < 100 && host.player.busy; i++) await delay(100);
    assert.equal(host.player.busy, false);
  };
  const view = async (title) => {
    await page.locator('#filmSearch').fill(title);
    await page.locator('[aria-label^="View ' + title + ' ("]:visible').first().click();
  };
  const close = () => page.locator('#filmDialog [data-close]').first().click();

  await page.goto(host.origin);
  // The check is on for a new browser and reachable in the title's options.
  slow = 700;
  await view('Insomnia');
  assert.equal(await page.isChecked('#playWarm'), true);
  await says('Checking sources on the PC');
  slow = 0;
  await says('Ready to start');
  assert.match(await line.innerText(), /1080p/);
  assert.deepEqual(modes(), ['warm']);
  assert.equal(host.player.active, null);
  assert.equal(host.player.busy, true);

  // Leaving the title lets the source go. What it fetched stays on the PC.
  await close();
  await idle();
  await view('Insomnia');
  await says('Auto prefers this copy');
  await delay(2500);
  assert.deepEqual(modes(), ['warm'], 'a cached title was checked again');
  await close();

  // A title with no working source says so while the page is open.
  await view('Se7en');
  await says('No source answered just now. Play will look again.');
  await idle();
  assert.deepEqual(modes(), ['warm', 'warm']);
  await close();

  // Play picks up a check that is still running instead of starting over.
  await host.player.api('cache', { action: 'clear' });
  slow = 500;
  await view('Insomnia');
  await says('Checking sources on the PC');
  const started = Date.now();
  await page.locator('#detailPlay').click();
  slow = 0;
  await page.waitForFunction(
    () => {
      const v = document.querySelector('video');
      return v.currentTime >= 1 && !v.paused && v.readyState >= 2;
    },
    null,
    { timeout: 55000 },
  );
  const seconds = (Date.now() - started) / 1000;
  const s = host.player.active;
  assert.ok(s && !s.preparing && !s.warm);
  assert.equal(modes().filter((mode) => mode === 'play').length, 1);
  assert.equal(modes().filter((mode) => mode === 'warm').length, 3);
  await page.keyboard.press('Escape');
  for (let i = 0; i < 80 && host.player.active; i++) await delay(100);
  await idle();
  // Back on the title page the player has just closed. Nothing starts again by itself.
  await delay(2500);
  assert.equal(host.player.busy, false);
  await close();

  // The switch is remembered by this browser and stops the check.
  await view('Insomnia');
  if (!await page.isVisible('#playWarm')) await page.click('#playSettingsToggle');
  await page.locator('#playWarm').uncheck();
  await close();
  await page.reload();
  await host.player.api('cache', { action: 'clear' });
  const before = modes().length;
  await view('Insomnia');
  assert.equal(await page.isChecked('#playWarm'), false);
  await delay(3500);
  assert.equal(modes().length, before);
  assert.equal(host.player.busy, false);
  assert.equal(await line.isHidden(), true);

  // TV flow: the switch sits below Notify and the controller can reach and set it.
  await page.evaluate(() => {
    const pad = (window.pad = {
      mapping: 'standard',
      connected: true,
      index: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
    });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] });
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  await page.waitForSelector('body.tv-mode');
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const pulse = async (...actions) => {
    for (const action of actions)
      await page.evaluate(async (i) => {
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        const key = window.pad.buttons[i];
        key.pressed = true;
        await frame();
        await frame();
        key.pressed = false;
        await frame();
        await frame();
      }, keys[action]);
  };
  const focused = () => page.evaluate(() => document.activeElement.id);
  if (!await page.isVisible('#notifyReady')) await page.click('#playSettingsToggle');
  await page.locator('#notifyReady').focus();
  await pulse('down');
  assert.equal(await focused(), 'playWarm');
  await pulse('select');
  assert.equal(await page.isChecked('#playWarm'), true);
  await says('Ready to start');
  await pulse('up');
  assert.equal(await focused(), 'notifyReady');
  await pulse('down', 'down');
  assert.notEqual(await focused(), 'playWarm');
  assert.equal(await page.evaluate(() => document.activeElement !== document.body), true);
  await pulse('back');
  await idle();
  console.log(
    'Title-page source check verified in Chrome: status line, Play pickup in ' +
      seconds.toFixed(1) + ' s, release on close, the switch and the simulated controller.',
  );
} finally {
  await browser?.close();
  await host?.close();
  srv.closeAllConnections();
  srv.close();
  await delay(300);
  rmSync(temp, { recursive: true, force: true });
}
