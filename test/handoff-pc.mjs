// Two disposable Chrome profiles, one local player and a synthetic 1080p movie.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { startHost } from '../server/main.mjs';
import { sample } from './seed.mjs';
import { noPad } from './no-pad.mjs';

const bytes = await sample({ duration: 35, tracks: ['eng'] });
const directory = mkdtempSync(join(tmpdir(), 'gm-handoff-'));
const source = createServer((req, res) => {
  const [lo, hi] = req.headers.range.slice(6).split('-').map(Number);
  res.writeHead(206, {
    'Content-Length': hi - lo + 1, 'Accept-Ranges': 'bytes', ETag: '"handoff"',
    'Content-Range': 'bytes ' + lo + '-' + hi + '/' + bytes.length,
  });
  res.end(bytes.subarray(lo, hi + 1));
});
let host, browser;
const errors = [];

async function device(touch) {
  const page = await browser.newPage({
    isMobile: touch, hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1540, height: 910 },
  });
  page.setDefaultTimeout(15000);
  await noPad(page);
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === host.origin && !url.pathname.startsWith('/artwork/') ? route.continue() : route.abort();
  });
  await page.goto(host.origin);
  await page.waitForFunction(() => window.gmSynced);
  if (!touch) {
    await page.click('#toolsMenu>summary');
    await page.click('#tvModeToggle');
    await page.waitForSelector('body.tv-mode');
  }
  await page.fill('#filmSearch', 'Insomnia');
  await page.locator('[aria-label^="View Insomnia ("]:visible').first().click();
  await page.waitForSelector('#detailPlay');
  return page;
}
const playing = (page, from) => page.waitForFunction(t =>
  !playerVideo.paused && !playerVideo.seeking && playerVideo.videoHeight === 1080 &&
    playerVideo.currentTime > t && playerVideo.getVideoPlaybackQuality().totalVideoFrames > 8, from);
const progress = async () => (await host.player.api('progress')).items[0];

try {
  source.listen(0, '127.0.0.1');
  await once(source, 'listening');
  const origin = 'http://127.0.0.1:' + source.address().port;
  host = await startHost({
    directory, port: 0, config: {
      localOrigins: [origin],
      sources: [{ id: 'insomnia-2002', label: '1080p', url: origin + '/movie' }],
    },
  });
  browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
  const tv = await device(false);
  const phone = await device(true);
  await tv.click('#detailPlay');
  await playing(tv, 0.8);
  const old = host.player.active.session;
  await tv.evaluate(() => { playerVideo.currentTime = 8; });
  await playing(tv, 8.6);
  const save = tv.waitForResponse(r => r.url().endsWith('/api/heartbeat') && r.request().postDataJSON().paused);
  await tv.click('#playerToggle');
  assert.ok((await save).ok());
  const saved = await progress();
  assert.ok(saved.position > 8);
  await tv.click('#playerToggle');
  await playing(tv, saved.position + 0.3);

  await phone.tap('#detailPlay');
  await phone.waitForSelector('#playerTakeover:visible');
  assert.match(await phone.innerText('#playerTakeover'), /Play here/i);
  assert.equal(await phone.innerText('#playerStop'), 'Back');
  assert.ok(await phone.isVisible('#playerStay'));
  assert.ok(await phone.evaluate(() => playerDialog.scrollWidth <= playerDialog.clientWidth));
  await phone.tap('#playerStop');
  await phone.waitForSelector('#playerDialog', { state: 'hidden' });
  await playing(tv, saved.position + 1);
  assert.equal(host.player.active.session, old);
  console.log('Declining on mobile kept the TV session playing');

  await phone.tap('#detailPlay');
  const handoff = phone.waitForResponse(r => r.url().endsWith('/api/play') && r.ok());
  await phone.tap('#playerTakeover');
  const next = await (await handoff).json();
  assert.notEqual(next.session, old);
  assert.ok(next.position >= saved.position - 0.1);
  await playing(phone, next.position + 0.5);
  const stale = { session: old, revision: (await progress()).revision, position: 1 };
  await assert.rejects(host.player.api('heartbeat', stale), { status: 409, code: 'SESSION_MOVED' });
  await host.player.api('stop', stale);
  await tv.close();
  await playing(phone, next.position + 1);
  assert.equal(host.player.active.session, next.session);
  assert.ok((await progress()).position >= saved.position);
  console.log('Play here resumed the same movie and rejected stale TV saves and Stop');

  const other = await device(false);
  await other.click('#detailPlay');
  await other.waitForSelector('#playerTakeover:visible');
  assert.equal(await other.evaluate(() => document.activeElement.id), 'playerTakeover');
  await other.locator('#playerStay').press('Enter');
  await other.waitForSelector('#playerDialog', { state: 'hidden' });
  assert.equal(host.player.active.session, next.session);

  // Keep a pause save in flight while the user presses Stop and immediately leaves.
  // The teardown must reach the PC even if this promise never gets to settle.
  await phone.evaluate(() => {
    const fetch = window.fetch;
    window.fetch = (url, options) => {
      if (url === '/api/heartbeat') {
        window.blockedSave = true;
        return new Promise(() => {});
      }
      return fetch(url, options);
    };
  });
  await phone.tap('#playerToggle');
  await phone.waitForFunction(() => window.blockedSave && playerVideo.paused);
  await phone.tap('#playerStop');
  await phone.waitForSelector('#playerDialog', { state: 'hidden' });
  await phone.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  for (let i = 0; i < 60 && host.player.busy; i++) await wait(50);
  assert.equal(host.player.busy, false);
  assert.ok((await progress()).position >= saved.position);
  console.log('Stop plus pagehide released the player despite an unacknowledged save');

  // Lose the Play response after the broker has already accepted the request.
  let opened;
  await other.route('**/api/play', async route => {
    const response = await route.fetch();
    if (response.ok()) opened = host.player.active?.request;
    return route.abort();
  }, { times: 1 });
  const cancelled = other.waitForResponse(r => r.url().endsWith('/api/cancel'));
  await other.click('#detailPlay');
  const reply = await cancelled;
  assert.ok(opened && reply.ok());
  assert.equal(reply.request().postDataJSON().request, opened);
  assert.equal(host.player.busy, false);
  assert.deepEqual(errors, []);
  console.log('Losing a successful Play response released the exact abandoned request');
} finally {
  await browser?.close();
  await host?.close();
  source.closeAllConnections();
  source.close();
  rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
}
