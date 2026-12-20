import { chromium } from 'playwright-core';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { startHost } from '../server/main.mjs';
import { sample, seed } from './seed.mjs';
import { withoutPads } from './no-pad.mjs';

const temp = mkdtempSync('.runtime/qa-');
const id = 'breaking-bad-2008-series';
const series = { id, season: 1, episode: 2, cut: 'theatrical' };
const movie = { id: 'insomnia-2002' };
const video = await sample({ duration: 135 });
const torrent = await seed(
  {
    'Breaking.Bad.S01E01.1080p.mkv': Buffer.alloc(video.length + 1024),
    'Breaking.Bad.S01E02.1080p.mkv': video,
    'Breaking.Bad.S01E02.1080p.en.srt': Buffer.from(
      '1\n00:00:01,000 --> 00:00:20,000\nThis is episode two.\n\n',
    ),
  },
  { metadata: true },
);
const media = new Map([['/alternate', video]]);
const srv = createServer((req, res) => {
  const data = media.get(req.url);
  if (!data) return res.writeHead(404).end();
  const [a, b] = (req.headers.range || 'bytes=0-').slice(6).split('-').map(Number);
  const end = Math.min(b || data.length - 1, data.length - 1);
  res.writeHead(206, {
    'Content-Length': end - a + 1,
    'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + a + '-' + end + '/' + data.length,
  });
  res.end(data.subarray(a, end + 1));
});
srv.listen(0, '127.0.0.1');
await once(srv, 'listening');
const local = 'http://127.0.0.1:' + srv.address().port;
const config = {
  localOrigins: [local],
  sources: [
    { ...series, label: 'Primary 1080p BluRay English', infoHash: torrent.hash },
    { ...series, label: 'Alternate 1080p', url: local + '/alternate' },
    { id: 'the-pledge-2001', label: 'UHD 4K', url: local + '/uhd' },
    { id: 'the-pledge-2001', label: 'Standard 1080p', url: local + '/mp4' },
    ...Array.from({ length: 5 }, (_, i) => ({
      ...movie,
      label: 'Unreachable 1080p BluRay ' + i,
      url: local + '/gone' + i,
    })),
    { ...movie, label: 'Mislabelled 1080p BluRay', url: local + '/small' },
    { id: 'se7en-1995', label: '1080p RUS', url: local + '/rus' },
    { id: 'se7en-1995', label: 'Fallback 720p English', url: local + '/hd' },
    { id: 'fight-club-1999', label: 'Fallback 720p English', url: local + '/hd' },
    { ...movie, label: 'Other 1080p', url: local + '/mp4' },
    { ...movie, label: 'Mirror 1080p', url: local + '/mirror' },
  ],
};
const host = await startHost({
  port: 0,
  directory: temp,
  config,
  testing: { fixtures: new Map(), engineOptions: { trackers: [torrent.announce] } },
});
let browser, page;
const state = () =>
  page.evaluate(() => {
    const v = document.querySelector('video');
    return {
      width: v.videoWidth,
      height: v.videoHeight,
      position: v.currentTime,
      frames: v.getVideoPlaybackQuality().totalVideoFrames,
      status: document.querySelector('#playerStatus').textContent,
      audio: document.querySelector('#playerAudio').selectedOptions[0]?.text,
      source: document.querySelector('#playerSource').selectedOptions[0]?.text,
    };
  });
async function play(title) {
  await page.locator('#filmSearch').fill(title);
  await page
    .locator('[aria-label^="View ' + title + ' ("]:visible')
    .first()
    .click();
  if (title === 'Breaking Bad') await page.locator('#playEpisode').fill('2');
  await page.locator('#detailPlay').click();
}
async function playing(position = 0.4) {
  await page.waitForFunction(
    (p) => {
      const v = document.querySelector('video');
      return (
        v.currentTime >= p &&
        !v.paused &&
        !v.seeking &&
        v.readyState >= 2 &&
        v.getVideoPlaybackQuality().totalVideoFrames >= 6
      );
    },
    position,
    { timeout: 55000 },
  );
  console.log(await state());
}
async function tone(expected) {
  const freq = await page.evaluate(async () => {
    if (!window.analyser) {
      const ctx = (window.ctx = new AudioContext());
      await ctx.resume();
      const a = (window.analyser = ctx.createAnalyser());
      a.fftSize = 8192;
      ctx.createMediaElementSource(document.querySelector('video')).connect(a);
      a.connect(ctx.destination);
    }
    const buf = new Float32Array(analyser.frequencyBinCount);
    await new Promise((resolve) => setTimeout(resolve, 650));
    analyser.getFloatFrequencyData(buf);
    return (buf.indexOf(Math.max(...buf)) * ctx.sampleRate) / analyser.fftSize;
  });
  console.log('Measured audio Hz', freq);
  assert.ok(Math.abs(freq - expected) < 10);
}
async function stopped() {
  await page.locator('#playerStop').click();
  for (let i = 0; i < 80 && (host.player.active || torrent.stats().connections); i++) await delay(100);
  assert.equal(host.player.active, null);
  assert.equal(torrent.stats().connections, 0);
}
try {
  assert.equal((await fetch(host.origin + '/api/archive')).status, 401);
  browser = withoutPads(await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
  }));
  page = await browser.newPage({ viewport: { width: 1500, height: 920 } });
  await page.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(host.origin + '/')
      ? r.continue()
      : r.abort(),
  );
  page.on('pageerror', (e) => console.error('Page error', e.message));
  page.on('response', async (r) => {
    if (r.url().includes('/api/play'))
      console.log(
        'Play',
        r.status(),
        host.player.active?.native ? 'native' : host.player.active?.direct ? 'direct' : 'bridge',
      );
    if (r.status() >= 400) console.log('HTTP', r.status(), r.url().split('/').at(-1));
  });
  page.on('console', (m) => {
    if (!m.text().includes('Failed to load resource') && m.type() !== 'debug')
      console.log(m.text().slice(0, 240));
  });
  await page.goto(host.origin);
  assert.equal((await page.evaluate(() => gmApi('progress'))).items.length, 0);
  await play('Breaking Bad');
  await playing();
  const s = host.player.active;
  assert.ok(s.file.path.includes('S01E02'));
  assert.equal(s.selectedAudio, 2);
  assert.equal((await state()).height, 1080);
  console.log('TorrServer', await s.engine.status(), torrent.stats());
  assert.ok(s.native);
  assert.ok(torrent.stats().metadataBlocks > 0);
  assert.ok(torrent.stats().sent < video.length, 'must not download the entire selected episode at startup');
  await tone(880);
  assert.equal(await page.locator('#playerSubtitles option').count(), 2);
  await page.locator('#playerSubtitles').selectOption({ index: 1 });
  await page.waitForFunction(
    () => Array.from(document.querySelector('video').textTracks).some((t) => t.cues?.length > 0),
    undefined,
    { timeout: 4000 },
  );
  await page.locator('#playerSeek').evaluate((el) => {
    el.value = 32;
    el.dispatchEvent(new Event('change'));
  });
  await playing(32.4);
  await page.locator('#playerAudio').selectOption('1');
  await page.waitForFunction(
    () =>
      document.querySelector('#playerAudio').value === '1' &&
      document.querySelector('#playerDialog').classList.contains('ready'),
  );
  await playing(33);
  await tone(440);
  console.log('After seek', torrent.stats());
  assert.equal(await page.locator('#playerSource').inputValue(), '');
  const alternate = page.locator('#playerSource option').filter({ hasText: 'Alternate' });
  await page.locator('#playerSource').selectOption(await alternate.getAttribute('value'));
  await page.waitForFunction(
    () =>
      document.querySelector('#playerSource').selectedOptions[0]?.text.includes('Alternate') &&
      document.querySelector('#playerDialog').classList.contains('ready'),
  );
  await playing(34);
  assert.ok(host.player.active.segments);
  await tone(440);
  await stopped();
  const progress = await page.evaluate(() => gmApi('progress'));
  assert.equal(progress.items.length, 1);
  assert.ok(progress.items[0].position >= 34 && progress.items[0].episode === 2);
  assert.equal(
    (
      await page.evaluate(() =>
        Object.keys(gmArchive.read().state).filter((id) => gmArchive.read().state[id].status === 'watched'),
      )
    ).length,
    0,
  );
  await page.locator('#detailPlay').click();
  await playing(34);
  assert.equal(host.player.active.language, 'fra');
  await stopped();
  console.log('Resume and closed sockets verified');
  await page.keyboard.press('Escape');
  media.set('/small', await sample({ duration: 10, width: 854, height: 480 }));
  media.set('/mp4', await sample({ duration: 18, container: 'mp4', tracks: ['spa'], ac3: false }));
  media.set('/mirror', media.get('/mp4'));
  // Simulate a client with a stale list. The broker still has a valid
  // alternative and owns both the retry budget and the timeline check.
  const searches = [];
  const record = (request) => {
    if (request.url().endsWith('/api/play')) searches.push(request.postDataJSON());
  };
  page.on('request', record);
  await page.route(
    '**/api/play',
    async (route) => {
      const response = await route.fetch();
      const info = await response.json();
      if (response.ok()) {
        info.sources = info.sources.filter((s) => s.key === info.key);
        info.remaining = 0;
      }
      await route.fulfill({ response, json: info });
    },
    { times: 1 },
  );
  await play('Insomnia');
  await playing(1);
  assert.equal((await state()).height, 1080);
  assert.equal(host.player.active.audio[0].language, 'spa');
  assert.ok(host.player.active.direct);
  assert.equal(host.player.active.chain.excluded.length, 6);
  assert.equal(searches.length, 1);
  const previous = host.player.active.session;
  await page.locator('#playerVideo').evaluate((video) => {
    video.dispatchEvent(new Event('error'));
    video.dispatchEvent(new Event('error'));
  });
  await page.waitForFunction(() =>
    document.querySelector('#playerSource').selectedOptions[0]?.text.includes('Mirror'),
  );
  await playing(1.4);
  assert.equal(searches.length, 2);
  assert.equal(searches[1].recover, true);
  assert.equal(searches[1].previous, previous);
  assert.equal(searches[1].key, undefined);
  assert.equal(await page.locator('#playerSource').inputValue(), '');
  page.off('request', record);
  console.log('Automatic 1080p after six rejected sources and one recovery for duplicate decoder errors');
  await stopped();
  await page.keyboard.press('Escape');
  media.set(
    '/uhd',
    await sample({ duration: 12, width: 3840, height: 2160, container: 'mp4', tracks: ['eng'], ac3: false }),
  );
  await play('The Pledge');
  await playing();
  assert.equal((await state()).height, 2160);
  await playing(2);
  await page.locator('#playerSeek').evaluate((el) => {
    el.value = 7;
    el.dispatchEvent(new Event('change'));
  });
  await playing(8);
  await stopped();
  await page.keyboard.press('Escape');
  media.set(
    '/hd',
    await sample({ duration: 20, width: 1280, height: 720, tracks: ['rus', 'eng'], ac3: false }),
  );
  await play('Fight Club');
  await playing(1);
  assert.equal((await state()).height, 720);
  assert.equal(host.player.active.language, 'eng');
  assert.equal(await page.locator('#playerResolution').textContent(), '720p');
  await stopped();
  await page.keyboard.press('Escape');
  media.set('/rus', await sample({ duration: 20, tracks: ['fra', 'rus'], ac3: false }));
  await play('Se7en');
  await playing(1);
  assert.equal((await state()).height, 1080);
  assert.equal(host.player.active.language, 'rus');
  await stopped();
  console.log('720p English fallback, Russian on 1080p without English, direct playback and UHD verified.');
} catch (error) {
  if (page) console.error(await state().catch(() => {}));
  throw error;
} finally {
  await browser?.close();
  await host.close();
  torrent.close();
  srv.closeAllConnections();
  srv.close();
  await delay(500);
  const leftovers = readdirSync('.runtime/engine-sessions').filter((f) => f.startsWith(process.pid + '-'));
  console.log('Remaining test engine sessions', leftovers.length);
  assert.deepEqual(leftovers, []);
  rmSync(temp, { recursive: true, force: true });
}
