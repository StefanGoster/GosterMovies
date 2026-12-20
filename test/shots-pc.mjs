/* Desktop Chrome + a temporary host. While a generated clip plays, Save shot
   keeps the frame without stopping the film, by button and by keyboard. The
   title view lists the shots, opens one large, edits its note and tags, plays
   from that moment and deletes with a confirmation. The Inspo shelf opens
   every shot, filters by tag and exports to a folder, adding only. Nothing
   here may change the archive or start a source request. The controller part
   uses a simulated gamepad, not a physical one. */
import { chromium } from 'playwright-core';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { Health } from '../server/health.mjs';
import { sample } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const clip = await sample({ width: 1280, height: 720, duration: 45, tracks: ['eng'] });
const srv = createServer((req, res) => {
  if (req.url !== '/film') return res.writeHead(404).end();
  const [first, last] = (req.headers.range || 'bytes=0-').slice(6).split('-');
  const end = last === '' ? clip.length - 1 : Math.min(+last, clip.length - 1);
  res.writeHead(206, {
    'Content-Length': end - first + 1,
    'Accept-Ranges': 'bytes',
    ETag: '"fixture-v1"',
    'Content-Range': 'bytes ' + +first + '-' + end + '/' + clip.length,
  });
  res.end(clip.subarray(+first, end + 1));
});
srv.listen(0, '127.0.0.1');
await once(srv, 'listening');
const local = 'http://127.0.0.1:' + srv.address().port;
const keys = { select: 0, back: 1, up: 12, down: 13, left: 14, right: 15 };
const temp = mkdtempSync('.runtime/qa-');
const vault = resolve(temp, 'Idea Vault', 'Shots');
let browser, host;
try {
  host = await startHost({
    port: 0,
    directory: temp,
    config: { localOrigins: [local], sources: [{ id: 'insomnia-2002', label: 'Film 720p', url: local + '/film' }] },
    testing: { fixtures: new Map(), shots: { exportDirectory: vault } },
  });
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  }));
  const page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
  await page.route('**/*', (r) => (r.request().url().startsWith(host.origin + '/') ? r.continue() : r.abort()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const requests = () => new Health(temp).log.filter((r) => r.event === 'request').length;
  const shots = () => page.evaluate(() => gmApi('shots'));
  // Watched states, the watchlist, Inspo and added titles. Playback itself moves the library revision.
  const archive = () => page.evaluate(() => gmApi('archive').then((a) => JSON.stringify([a.entries, a.catalogAdditions])));
  const at = () => page.locator('video').evaluate((v) => v.currentTime);
  const playing = (from, to = 1e9) =>
    page.waitForFunction(
      ([from, to]) => {
        const v = document.querySelector('video');
        return v.currentTime >= from && v.currentTime <= to && !v.paused && !v.seeking && v.readyState >= 2;
      },
      [from, to],
      { timeout: 55000 },
    );
  const saved = (n) => page.waitForFunction((n) => document.getElementById('playerShotStatus').textContent.startsWith('Shot saved') && window.__shots !== n, n);
  const count = async (n) => {
    for (let i = 0; i < 60 && (await shots()).shots.length !== n; i++) await delay(100);
    assert.equal((await shots()).shots.length, n);
  };
  const stopped = async () => {
    for (let i = 0; i < 80 && host.player.active; i++) await delay(100);
    assert.equal(host.player.active, null);
  };

  await page.goto(host.origin);
  await page.locator('#playWarm').uncheck({ force: true }).catch(() => {});
  await page.locator('#filmSearch').fill('Insomnia');
  await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
  assert.equal(await page.locator('#detailShots').isHidden(), true);
  await page.locator('#detailPlay').click();
  await playing(2);
  const before = { archive: await archive(), requests: requests() };

  // Save by button. The film keeps running while the PC reads the frame.
  assert.equal(await page.locator('#playerShot').isVisible(), true);
  const first = await at();
  await page.locator('#playerShot').click();
  await page.waitForFunction(() => document.getElementById('playerShotStatus').textContent.startsWith('Shot saved'));
  assert.equal(await page.locator('video').evaluate((v) => v.paused), false);
  await playing(first + 0.5);
  assert.equal(await page.locator('#playerShotThumb').evaluate((img) => img.decode().then(() => img.naturalWidth)), 480);
  // Tag and note it from the player. Typing is not a player shortcut.
  await page.locator('#playerShotTags [data-shot-tag="lighting"]').click();
  await page.locator('#playerShotTags [data-shot-tag="lighting"][aria-pressed="true"]').waitFor();
  await page.locator('#playerShotNote').click();
  await page.keyboard.type('glass kills sound');
  assert.equal(await page.locator('#playerShotNote').inputValue(), 'glass kills sound');
  assert.equal(await page.locator('video').evaluate((v) => v.paused), false);
  await page.keyboard.press('Enter');
  await page.locator('#playerShotPanel').waitFor({ state: 'hidden' });
  await count(1);
  let book = await shots();
  assert.deepEqual(
    [book.shots[0].note, book.shots[0].tags, book.shots[0].name, book.shots[0].from, book.shots[0].width, book.shots[0].height],
    ['glass kills sound', ['lighting'], 'Insomnia', 'file', 1280, 720],
  );
  assert.ok(Math.abs(book.shots[0].position - first) < 1.5, 'saved ' + book.shots[0].position + ' for ' + first);

  // Save by keyboard, later in the film.
  await playing(8);
  await page.locator('#playerVideo').focus().catch(() => {});
  await page.keyboard.press('s');
  await count(2);
  await page.waitForFunction(() => document.getElementById('playerShotStatus').textContent.startsWith('Shot saved'));
  await page.locator('#playerShotDone').click();
  await page.locator('#playerShotPanel').waitFor({ state: 'hidden' });
  // Saving shots is not a library change and asks no source for anything.
  assert.equal(await archive(), before.archive);
  assert.equal(requests(), before.requests);

  // Leave the film further on, so its resume point is far from both shots.
  await page.locator('#playerSeek').evaluate((el) => {
    el.value = 30;
    el.dispatchEvent(new Event('change'));
  });
  await playing(31);
  await page.keyboard.press('Escape');
  await stopped();

  // The title view lists this title's shots in order.
  const tiles = page.locator('#detailShotsGrid .shot-tile');
  await tiles.nth(1).waitFor();
  assert.equal(await page.locator('#detailShotsCount').innerText(), '2 shots');
  book = await shots();
  const [one, two] = [...book.shots].sort((a, b) => a.position - b.position);
  assert.deepEqual(await tiles.evaluateAll((nodes) => nodes.map((n) => n.dataset.shot)), [one.id, two.id]);
  await tiles.nth(0).click();
  await page.locator('#shotDialog[open]').waitFor();
  assert.equal(await page.locator('#shotTitle').innerText(), 'Insomnia');
  assert.match(await page.locator('#shotMeta').innerText(), /^0:0\d · 2002 · 1280 × 720$/);
  assert.equal(await page.locator('#shotImage').evaluate((img) => img.decode().then(() => img.naturalWidth)), 1280);
  assert.equal(await page.locator('#shotNote').inputValue(), 'glass kills sound');
  assert.equal(await page.locator('#shotPosition').innerText(), '1 of 2');
  // Edit afterwards.
  await page.locator('#shotNote').fill('Glass kills the sound');
  await page.locator('#shotTags [data-shot-tag="sound"]').click();
  await page.waitForFunction(() => document.getElementById('shotStatus').textContent === 'Tags saved.');
  book = await shots();
  assert.deepEqual([book.shots.find((s) => s.id === one.id).note, book.shots.find((s) => s.id === one.id).tags], ['Glass kills the sound', ['lighting', 'sound']]);
  await page.locator('#shotNext').click();
  assert.equal(await page.locator('#shotPosition').innerText(), '2 of 2');
  assert.equal(await page.locator('#shotNote').inputValue(), '');
  assert.equal(await page.locator('#shotNext').isDisabled(), true);
  await page.locator('#shotPrevious').click();

  // Play from here goes through ordinary Play and lands on the shot, not on the resume point.
  await page.locator('#shotPlay').click();
  await playing(Math.max(0, one.position - 0.5), one.position + 12);
  assert.equal(host.player.active.media.id, 'insomnia-2002');
  await page.keyboard.press('Escape');
  await stopped();
  assert.equal(await page.locator('#shotDialog').evaluate((d) => d.open), false);

  // Delete asks first.
  await tiles.nth(1).click();
  await page.locator('#shotDelete').click();
  assert.equal(await page.locator('#shotDelete').innerText(), 'Delete it for good');
  await page.locator('#shotKeep').click();
  assert.equal(await page.locator('#shotDelete').innerText(), 'Delete shot');
  await count(2);
  await page.locator('#shotDelete').click();
  await page.locator('#shotDelete').click();
  await count(1);
  await page.waitForFunction(() => document.querySelectorAll('#detailShotsGrid .shot-tile').length === 1);
  assert.equal(await page.locator('#shotPosition').innerText(), '');
  await page.locator('#shotDialog [data-close]').click();
  assert.equal(existsSync(join(temp, 'shots', two.id + '.jpg')), false);
  assert.equal(existsSync(join(temp, 'shots', one.id + '.jpg')), true);
  await page.locator('#filmDialog [data-close]').first().click();

  // The Inspo shelf opens every shot, filtered by tag, and the PC exports them.
  assert.equal(await page.locator('#openShots').isVisible(), false);
  await page.locator('[data-shelf="inspo"]').first().click();
  await page.locator('#openShots').click();
  await page.locator('#shotsDialog[open]').waitFor();
  await page.locator('#shotsGrid .shot-tile').first().waitFor();
  assert.equal(await page.locator('#shotsSummary').innerText(), '1 shot from 1 title');
  assert.match(await page.locator('#shotsGrid .shot-tile').first().innerText(), /Insomnia/);
  await page.locator('#shotsFilter [data-shot-tag="style"]').click();
  assert.equal(await page.locator('#shotsGrid .shot-tile').count(), 0);
  assert.equal(await page.locator('#shotsSummary').innerText(), '1 shot from 1 title · 0 tagged Style');
  await page.locator('#shotsFilter [data-shot-tag="sound"]').click();
  assert.equal(await page.locator('#shotsGrid .shot-tile').count(), 1);
  await page.locator('#shotsExport').waitFor();
  assert.equal(existsSync(vault), false);
  await page.locator('#shotsExport').click();
  await page.waitForFunction(() => document.getElementById('shotsExportStatus').textContent.startsWith('Added 1 shot.'));
  const exported = readdirSync(vault).sort();
  assert.equal(exported.length, 3);
  assert.deepEqual([exported[0], exported[2]], ['.gitignore', 'Shots.json']);
  assert.match(exported[1], /^Insomnia \(2002\) 0-00-0\d [a-f0-9]{16}\.jpg$/);
  const listed = JSON.parse(readFileSync(join(vault, 'Shots.json'), 'utf8')).shots;
  assert.deepEqual(
    [listed.length, listed[0].title, listed[0].year, listed[0].note, listed[0].tags, listed[0].file],
    [1, 'Insomnia', 2002, 'Glass kills the sound', ['lighting', 'sound'], exported[1]],
  );
  assert.deepEqual(readFileSync(join(vault, exported[1])), readFileSync(join(temp, 'shots', one.id + '.jpg')));
  await page.locator('#shotsExport').click();
  await page.waitForFunction(() => document.getElementById('shotsExportStatus').textContent.startsWith('Nothing new to add.'));
  assert.equal(readdirSync(vault).length, 3);
  assert.equal(await archive(), before.archive);

  // TV flow: the same controls by controller.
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
  const focused = () =>
    page.evaluate(() => {
      const { id, dataset, classList } = document.activeElement;
      return id || dataset.shotTag || classList[0];
    });
  // In the notebook: open a shot, tag it, go back.
  await page.locator('#shotsFilter [data-shot-tag="all"]').focus();
  // The tag row can wrap. The grid is below it either way.
  for (let i = 0; i < 3 && (await focused()) !== 'shot-tile'; i++) await pulse('down');
  assert.equal(await focused(), 'shot-tile');
  await pulse('select');
  await page.locator('#shotDialog[open]').waitFor();
  await page.locator('#shotTags [data-shot-tag="reel"]').focus();
  await pulse('select');
  await page.waitForFunction(() => document.getElementById('shotStatus').textContent === 'Tags saved.');
  assert.equal(await focused(), 'reel');
  await pulse('down');
  assert.ok(['shotDelete', 'shotPlay'].includes(await focused()), 'below the tags: ' + (await focused()));
  // The note opens the on-screen keyboard and saves what was typed there.
  await page.locator('#shotNote').focus();
  await pulse('select');
  await page.locator('#tvSearchDialog[open]').waitFor();
  assert.equal(await focused(), 'tv-key');
  await pulse('select');
  await page.locator('#tvSearchDialog .tv-key-action.primary').focus();
  await pulse('select');
  await page.waitForSelector('#tvSearchDialog', { state: 'hidden' });
  for (let i = 0; i < 50 && (await shots()).shots[0].note !== 'Glass kills the sounda'; i++) await delay(100);
  assert.equal((await shots()).shots[0].note, 'Glass kills the sounda');
  assert.equal(await page.locator('#shotDialog').evaluate((d) => d.open), true);
  // Play from here, then save a shot with the controller while it plays.
  await page.locator('#shotPlay').focus();
  await pulse('select');
  await playing(Math.max(0, one.position - 0.5), one.position + 12);
  assert.equal(await page.locator('#playerDialog').evaluate((d) => d.classList.contains('to-shot')), false);
  await page.locator('#playerFullscreen').focus();
  await pulse('left');
  assert.equal(await focused(), 'playerShot');
  await pulse('select');
  await count(2);
  await page.waitForFunction(() => document.getElementById('playerShotStatus').textContent.startsWith('Shot saved'));
  assert.equal(await page.locator('video').evaluate((v) => v.paused), false);
  // Its tags are within reach above the button.
  let reached = '';
  for (let i = 0; i < 4 && !tagged(reached); i++) {
    await pulse('up');
    reached = await focused();
  }
  function tagged(name) {
    return ['lighting', 'style', 'composition', 'world', 'sound', 'reel'].includes(name);
  }
  assert.ok(tagged(reached), 'the controller reached ' + reached);
  await pulse('select');
  for (let i = 0; i < 50 && !(await shots()).shots.some((s) => s.tags.length === 1 && s.tags[0] === reached); i++) await delay(100);
  assert.ok((await shots()).shots.some((s) => s.tags.length === 1 && s.tags[0] === reached));
  await pulse('back');
  await stopped();
  assert.deepEqual(errors, []);
  console.log('Shot notebook verified in Chrome: save by button, keyboard and simulated controller without pausing, title grid, edit, play from here, delete, tag filter and additive export.');
} finally {
  await browser?.close();
  await host?.close();
  srv.closeAllConnections();
  srv.close();
  await delay(300);
  rmSync(temp, { recursive: true, force: true });
}
