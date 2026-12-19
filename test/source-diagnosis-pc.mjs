// Windows only. Run `node test/source-diagnosis-pc.mjs` for a local delayed-peer control.
// Append --public to also sample the current official Arch Linux ISO with fresh
// TorrServer processes. This exposes the test PC's public IP to peers. No user
// library, private config, settings, saved torrents or installed host are used.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { noPad } from './no-pad.mjs';
import { Engine } from '../server/engine.mjs';
import { Health } from '../server/health.mjs';
import { library } from '../server/library.mjs';
import { startHost } from '../server/main.mjs';
import { sample, seed } from './seed.mjs';

const runtime = join(import.meta.dirname, '..', '.runtime');
const film = {
  id: 'imdb-tt9999999996',
  imdbId: 'tt9999999996',
  type: 'movie',
  title: 'Slow Peer',
  year: 2020,
};
const byteLimit = 8 * 1024 ** 2;
const peerDelay = 11000;
const prepareDelay = 33000;
const unchokeDelay = 20000;

async function measure({ hash, trackers, localOnly, name, label }) {
  const engine = new Engine({ gst: true, trackers, localOnly });
  const t0 = performance.now();
  const stats = { label };
  let stage = 'engine';
  try {
    const files = await engine.open({ hash }, AbortSignal.timeout(30000), () => {
      stats.launchMs = Math.round(performance.now() - t0);
      stage = 'metadata';
    });
    stats.metadataMs = Math.round(performance.now() - t0) - stats.launchMs;
    const file = files.find((f) => f.name === name && f.size > byteLimit);
    assert.ok(file, 'Expected test file missing');
    stage = 'delivery';
    const { url, headers } = engine.stream(file.id);
    const start = performance.now();
    const response = await fetch(url, {
      headers: { ...headers, Range: 'bytes=0-' + (byteLimit - 1) },
      signal: AbortSignal.timeout(25000),
      redirect: 'error',
    });
    assert.equal(response.status, 206);
    const digest = createHash('sha256');
    let bytes = 0;
    for await (const chunk of response.body) {
      stats.firstByteMs ??= Math.round(performance.now() - start);
      digest.update(chunk);
      bytes += chunk.length;
      if (bytes >= byteLimit) break;
    }
    assert.equal(bytes, byteLimit);
    stats.rangeMs = Math.round(performance.now() - start);
    stats.rangeMbps = Math.round((bytes * 8) / (100 * Math.max(stats.rangeMs, 1))) / 10;
    stats.peers = (await engine.status()).peers;
    return digest.digest('hex');
  } catch (error) {
    stats.failedStage = stage;
    stats.reason = error.engineReason || error.name;
    if (localOnly || error.name === 'AssertionError') throw error;
  } finally {
    await engine.stop();
    console.log(stats);
  }
}

async function publicControl() {
  const page = await fetch('https://archlinux.org/download/', {
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(page.status, 200);
  const link =
    /magnet:\?xt=urn:btih:([a-f0-9]{40})(?:&amp;|&)dn=(archlinux-[\d.]+-x86_64\.iso)/i.exec(
      await page.text(),
    );
  assert.ok(link, 'Could not identify an official Arch Linux ISO');
  const target = { hash: link[1], name: link[2], localOnly: false };
  const { trackers } = JSON.parse(readFileSync(join(import.meta.dirname, '../tools/free-sources.json')));
  const stock = await measure({ ...target, trackers, label: 'Arch Linux + stock trackers' });
  const dht = await measure({ ...target, trackers: [], label: 'Arch Linux without added trackers' });
  if (stock && dht) assert.equal(stock, dht);
  else process.exitCode = 1;
}

async function localControl() {
  const media = await sample({ duration: 30, tracks: ['eng'], ac3: false });
  const expected = createHash('sha256').update(media.subarray(0, byteLimit)).digest('hex');
  const names = [1, 2, 3].map((i) => 'Slow.Peer.2020.1080p.v' + i + '.mkv');
  const makePeer = (name, metadataDelayMs = peerDelay, unchokeDelayMs = 0) =>
    seed({ [name]: media }, { metadata: true, metadataDelayMs, unchokeDelayMs });
  const peer = await makePeer(names[0]);
  try {
    const digest = await measure({
      hash: peer.hash,
      trackers: [peer.announce],
      localOnly: true,
      name: names[0],
      label: 'Direct delayed peer',
    });
    assert.equal(digest, expected);
  } finally {
    peer.close();
  }
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  });

  async function check(label, playback, prepare = false, metadataMs = peerDelay, unchokeMs = 0) {
    const directory = mkdtempSync(join(runtime, 'qa-source-delay-'));
    const peers = [];
    let host, page;
    try {
      for (const name of prepare ? names.slice(0, 1) : names)
        peers.push(await makePeer(name, metadataMs, unchokeMs));
      const sources = peers.map((p) => ({ id: film.id, label: '1080p English', infoHash: p.hash }));
      library(directory).registerCatalog([film]);
      host = await startHost({
        port: 0,
        directory,
        config: { sources, playback },
        testing: { fixtures: new Map(), engineOptions: { trackers: peers.map((p) => p.announce) } },
      });
      const begin = performance.now();
      const result = { label, metadataMs, unchokeMs };
      if (prepare) {
        await host.player.api(
          'prepare',
          { id: film.id, quality: 'auto', capabilities: { h264: true } },
          AbortSignal.timeout(60000),
        );
        while (!(await host.player.api('cache')).items.some((i) => i.complete)) {
          assert.ok(performance.now() - begin < 65000, 'Prepare timed out');
          await delay(100);
        }
        result.completeMs = Math.round(performance.now() - begin);
      } else {
        page = await browser.newPage();
        await noPad(page);
        await page.route('**/*', (route) => {
          const url = new URL(route.request().url());
          if (
            url.origin !== host.origin ||
            /^\/(?:artwork\/|api\/(?:search|discover|free-options))/.test(url.pathname)
          )
            return route.abort();
          return route.continue();
        });
        await page.goto(host.origin);
        const opened = performance.now();
        const response = page.waitForResponse(host.origin + '/api/play', { timeout: 75000 });
        await page.evaluate((film) => {
          const video = document.getElementById('playerVideo');
          const opened = performance.now();
          window.sampleTiming = { waits: 0 };
          video.requestVideoFrameCallback(() => {
            window.sampleTiming.firstFrameMs = Math.round(performance.now() - opened);
            video.addEventListener('waiting', () => window.sampleTiming.waits++);
          });
          window.GosterPlayback.play(film);
        }, film);
        const play = await response;
        result.replyMs = Math.round(performance.now() - opened);
        if (play.ok()) {
          await page.waitForFunction(
            () => window.sampleTiming.firstFrameMs && document.getElementById('playerVideo').currentTime >= 10,
            undefined,
            { timeout: 22000 },
          );
          Object.assign(
            result,
            await page.evaluate(() => ({
              ...window.sampleTiming,
              secondsPlayed: Math.round(document.getElementById('playerVideo').currentTime),
            })),
          );
        } else result.error = (await play.json()).code;
      }
      const events = new Health(directory).log;
      result.timeoutEvents = events.filter((e) => e.event === 'failed' && e.code === 'METADATA').length;
      result.engineStarts = events.filter((e) => e.event === 'engine-ready').length;
      const verified = events.find((e) => e.event === 'verified');
      if (verified?.firstByteMs != null) result.firstByteMs = Math.round(verified.firstByteMs);
      const sustained = events.find((e) => e.event === 'sustained');
      if (sustained) {
        result.bitrateMbps = +sustained.bitrate.toFixed(2);
        result.droppedFrames = sustained.dropped;
        result.bufferSeconds = Math.round(sustained.buffer);
      }
      console.log(result);
      return result;
    } finally {
      await page?.close();
      await host?.close();
      peers.forEach((p) => p.close());
      rmSync(directory, { recursive: true, force: true, maxRetries: 4 });
    }
  }
  try {
    const quick = await check('Play with 8 s metadata limit', { metadataMs: 8000, attempts: 3 });
    assert.equal(quick.error, 'METADATA');
    assert.equal(quick.timeoutEvents, 3);
    const auto = await check('Play with current defaults', {});
    assert.ok(auto.secondsPlayed >= 10, 'A late peer should remain usable');
    const prepare = await check('Prepare with delayed metadata', {}, true, prepareDelay);
    assert.ok(prepare.completeMs >= prepareDelay);
    const delivery = await check('Prepare with delayed data', {}, true, 0, unchokeDelay);
    assert.ok(delivery.completeMs >= unchokeDelay && delivery.firstByteMs > 15000);
  } finally {
    await browser.close();
  }
}

await localControl();
if (process.argv.includes('--public')) await publicControl();
assert.ok(!readdirSync(join(runtime, 'engine-sessions')).some((name) => name.startsWith(process.pid + '-')));
