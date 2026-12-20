/* Desktop Chrome + a temporary host. Generated clips carry text subtitle
   tracks inside the file. The player offers them, shows the right line at the
   right time from the start and after a seek, and turns them off again. The
   Matroska clip is converted for the browser and the MP4 clip plays directly.
   The controller part uses a simulated gamepad, not a physical one. */
import { chromium } from 'playwright-core';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { subtitled } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const clips = {
  '/matroska': await subtitled({ container: 'matroska' }),
  '/mp4': await subtitled({ container: 'mp4' }),
};
const srv = createServer((req, res) => {
  const clip = clips[req.url];
  if (!clip) return res.writeHead(404).end();
  const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-').map(Number);
  const end = Math.min(b || clip.length - 1, clip.length - 1);
  res.writeHead(206, {
    'Content-Length': end - a + 1,
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + a + '-' + end + '/' + clip.length,
  });
  res.end(clip.subarray(a, end + 1));
});
srv.listen(0, '127.0.0.1');
await once(srv, 'listening');
const local = 'http://127.0.0.1:' + srv.address().port;
const keys = { select: 0, back: 1, subtitles: 11, up: 12, down: 13 };
let browser;

// Line i is on screen from 4i + 1 to 4i + 3.5 seconds.
const expected = (t) => {
  const i = Math.floor((t - 1) / 4);
  return i >= 0 && t >= 4 * i + 1.15 && t <= 4 * i + 3.35 ? i : null;
};
async function run(path, wanted) {
  const temp = mkdtempSync('.runtime/qa-');
  const host = await startHost({
    port: 0,
    directory: temp,
    config: { localOrigins: [local], sources: [{ id: 'insomnia-2002', label: 'Subtitled 1080p', url: local + path }] },
    testing: { fixtures: new Map() },
  });
  const page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
  const playing = (position) =>
    page.waitForFunction(
      (p) => {
        const v = document.querySelector('video');
        return v.currentTime >= p && !v.paused && !v.seeking && v.readyState >= 2;
      },
      position,
      { timeout: 55000 },
    );
  const shown = () =>
    page.evaluate(() => {
      const v = document.querySelector('video');
      const lines = [];
      for (const track of v.textTracks)
        if (track.mode === 'showing') for (const cue of track.activeCues || []) lines.push(cue.text);
      return { at: v.currentTime, lines };
    });
  // Sample for a while. Every sample inside a line's time must show that
  // line, with Language naming the track that was chosen.
  const follow = async (word, ms, least) => {
    const seen = new Set();
    for (const until = Date.now() + ms; Date.now() < until; await delay(120)) {
      const { at, lines } = await shown();
      const i = expected(at);
      if (i === null) continue;
      assert.deepEqual(lines, [word + ' ' + i], 'wrong line at ' + at.toFixed(2) + ' s');
      seen.add(i);
    }
    assert.ok(seen.size >= least, 'too few lines were checked: ' + seen.size);
    return seen;
  };
  // Lines arrive shortly after a choice or a seek. Wait for the ones that
  // belong to this part of the clip before holding every sample to account.
  const arrived = (from) =>
    page.waitForFunction(
      (from) =>
        [...document.querySelector('video').textTracks].some(
          (track) => track.mode === 'showing' && [...(track.cues || [])].some((cue) => cue.startTime >= from),
        ),
      from,
      { timeout: 20000 },
    );
  const silent = async (ms) => {
    for (const until = Date.now() + ms; Date.now() < until; await delay(150))
      assert.deepEqual((await shown()).lines, []);
  };
  const seek = (to) =>
    page.locator('#playerSeek').evaluate((el, value) => {
      el.value = value;
      el.dispatchEvent(new Event('change'));
    }, to);
  try {
    await page.route('**/*', (r) => (r.request().url().startsWith(host.origin + '/') ? r.continue() : r.abort()));
    page.on('pageerror', (e) => console.error('Page error', e.message));
    await page.goto(host.origin);
    await page.locator('#filmSearch').fill('Insomnia');
    await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
    await page.locator('#detailPlay').click();
    await playing(1);
    const s = host.player.active;
    const transport = s.direct ? 'direct' : s.native ? 'native' : 'bridge';
    assert.equal(transport, wanted);
    const menu = page.locator('#playerSubtitles');
    assert.equal(await menu.locator('xpath=..').isHidden(), false);
    const labels = await menu.locator('option').allInnerTexts();
    assert.deepEqual(labels, path === '/mp4' ? ['Off', 'English'] : ['Off', 'English', 'Spanish · Signs']);
    await silent(700);

    await menu.selectOption({ label: 'English' });
    await arrived(0);
    await follow('Line', 6500, 2);
    // Past the first window and into the next one.
    await seek(34);
    await playing(34.5);
    await arrived(33);
    const late = await follow('Line', 6000, 1);
    assert.ok([...late].every((i) => i >= 8));
    await seek(6);
    await playing(6.5);
    await follow('Line', 4500, 1);

    if (path === '/matroska') {
      await menu.selectOption({ label: 'Spanish · Signs' });
      await arrived(0);
      await follow('Linea', 5500, 1);
    }
    await menu.selectOption({ label: 'Off' });
    await silent(1500);

    // TV flow: the controller's subtitle button opens the same choices.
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
    await pulse('subtitles');
    await page.waitForSelector('#padChoices[open]');
    assert.equal(await page.locator('#padChoiceTitle').innerText(), 'Subtitles');
    assert.deepEqual(await page.locator('#padChoices button[aria-pressed]').allInnerTexts(), labels);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Off');
    await pulse('down', 'select');
    await page.waitForSelector('#padChoices:not([open])', { state: 'attached' });
    assert.equal(await menu.evaluate((el) => el.selectedOptions[0].text), 'English');
    if ((await page.locator('video').evaluate((v) => v.paused)) === true) await page.locator('video').evaluate((v) => v.play());
    await arrived(0);
    await follow('Line', 6500, 1);

    await page.keyboard.press('Escape');
    for (let i = 0; i < 80 && host.player.active; i++) await delay(100);
    assert.equal(host.player.active, null);
    assert.equal(s.workers.size, 0);
    console.log(path.slice(1) + ' (' + transport + '): lines matched from the start, after seeks and from the controller');
  } finally {
    await page.close();
    await host.close();
    await delay(300);
    rmSync(temp, { recursive: true, force: true });
  }
}
try {
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  }));
  await run('/matroska', 'bridge');
  await run('/mp4', 'direct');
  console.log('Embedded subtitles verified in Chrome on both playback paths.');
} finally {
  await browser?.close();
  srv.closeAllConnections();
  srv.close();
}
