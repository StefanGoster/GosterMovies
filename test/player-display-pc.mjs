// The real player UI runs in a throwaway touch profile. All requests are
// fulfilled in process, with no host, source lookup, decoder or media file.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from './browser.mjs';
import { noPad } from './no-pad.mjs';

const origin = 'https://picture.invalid';
const dist = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const html = dist('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, tag =>
  tag.includes('src="playback.js"') ? tag : '');
const key = 'gostermovies:picture:v1';
const tvKey = 'gostermovies:display:v1';
const tvPreference = JSON.stringify({ version: 1, tv: false });
const portrait = { width: 820, height: 1180 };
const landscape = { width: 1180, height: 820 };

function mockPlayer() {
  window.opens = 0;
  window.gmApi = async action => {
    if (action === 'progress') return { items: [] };
    if (action !== 'play') return {};
    window.opens++;
    return {
      session: 'test', key: 'mock', url: '/never-loaded', width: 1920, height: 1080,
      duration: 4200, videoCodec: 'h264', quality: '1080p', dynamicRange: window.testRange,
      audio: [{ id: 0, label: 'English' }, { id: 1, label: 'French' }], selectedAudio: 0,
      subtitles: [{ label: 'English', url: '/never-loaded' }],
      sources: [{ key: 'mock', label: 'Synthetic title' }],
    };
  };
  window.shaka = {
    polyfill: { installAll() {} },
    Player: class extends EventTarget {
      static isBrowserSupported() { return true; }
      configure() {}
      async attach() {}
      async load() {}
      async destroy() {}
    },
  };
  // Simulate an autoplay refusal and a paused frame, including the player's
  // own still canvas. Never assign a media source or enter real fullscreen.
  HTMLMediaElement.prototype.play = async () => { throw new DOMException('Paused', 'NotAllowedError'); };
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
    if (image instanceof HTMLVideoElement) return this.fillRect(0, 0, this.canvas.width, this.canvas.height);
    return draw.call(this, image, ...args);
  };
}

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: landscape, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await noPad(page);
  await page.addInitScript(mockPlayer);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname === '/never-loaded') errors.push('Unexpected request ' + url.pathname);
    else if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: html });
    else if (/^\/[a-z0-9-]+\.css$/.test(url.pathname))
      return route.fulfill({ contentType: 'text/css', body: dist(url.pathname.slice(1)) });
    else if (url.pathname === '/playback.js' || url.pathname === '/vendor/shaka.js')
      return route.fulfill({ contentType: 'text/javascript', body: url.pathname === '/playback.js' ? dist('playback.js') : '' });
    return route.abort();
  });
  const panel = page.locator('#playerDisplayPanel');
  const picture = page.locator('#playerDisplay');
  const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const choose = (field, value) => panel.locator('[data-' + field + '="' + value + '"]').tap();
  async function open(range) {
    await page.evaluate(dynamicRange => {
      window.testRange = dynamicRange;
      const video = document.getElementById('playerVideo');
      Object.defineProperties(video, { videoWidth: { value: 1920 }, videoHeight: { value: 1080 }, readyState: { value: 2 } });
      window.GosterPlayback.init(() => {});
      window.GosterPlayback.play({ id: 'stub', title: 'Picture controls', year: 1999 });
    }, range);
    await page.locator('#playerDialog.ready[open]').waitFor();
    await page.locator('#playerVideo').dispatchEvent('pause');
    await page.locator('#playerStill').waitFor();
  }
  async function state(profile, fit, detail) {
    for (const [field, value] of Object.entries({ profile, fit, detail })) {
      const selected = panel.locator('[data-' + field + '][aria-pressed=true]');
      assert.equal(await selected.getAttribute('data-' + field), String(value));
    }
  }
  async function surface(fit, filter) {
    const style = id => page.locator(id).evaluate(node => {
      const { objectFit, filter } = getComputedStyle(node);
      return { objectFit, filter };
    });
    const video = await style('#playerVideo');
    assert.equal(video.objectFit, fit);
    assert.match(video.filter, filter);
    assert.deepEqual(await style('#playerStill'), video, 'Paused frames match the inline picture');
    return video.filter;
  }
  async function layout() {
    assert.ok(await panel.evaluate(dialog => {
      const buttons = [...dialog.querySelectorAll('button')].filter(button => button.getClientRects().length);
      return dialog.scrollWidth <= dialog.clientWidth + 1 && buttons.length >= 11 && buttons.every(button => {
        const r = button.getBoundingClientRect();
        return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.top >= 0 &&
          r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 &&
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === button;
      });
    }), 'Touch targets are visible and unobstructed without horizontal scrolling');
  }

  async function checkSharpness() {
    await page.locator('#playerStill').evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#c0c0c0';
      ctx.fillRect(canvas.width / 2, 0, canvas.width / 2, canvas.height);
    });
    // Sample the composited picture above the status and left of the panel.
    // Reading the still canvas directly would miss the browser's SVG filter.
    const clip = { x: landscape.width / 2 - 16, y: 280, width: 32, height: 1 };
    const edges = [];
    for (const detail of [0, 1, 2]) {
      await choose('detail', detail);
      await state('original', 'contain', detail);
      const png = await page.screenshot({ clip, scale: 'css' });
      const pixels = await page.evaluate(async bytes => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(bytes)], { type: 'image/png' }));
        const ctx = new OffscreenCanvas(image.width, 1).getContext('2d');
        ctx.drawImage(image, 0, 0);
        image.close();
        return [...ctx.getImageData(0, 0, ctx.canvas.width, 1).data].filter((_, i) => i % 4 === 0);
      }, [...png]);
      assert.ok(Math.abs(pixels[0] - 64) <= 1 && Math.abs(pixels.at(-1) - 192) <= 1,
        'Sharpness preserves the flat tones on both sides of the edge');
      edges.push(Math.max(...pixels) - Math.min(...pixels));
    }
    assert.ok(edges[0] < edges[1] && edges[1] < edges[2], 'Off, Light and Crisp edge contrasts: ' + edges);
    console.log('Rendered edge contrast for Off, Light and Crisp', edges);
  }

  await page.goto(origin);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [tvKey, tvPreference]);
  await open('SDR');
  await surface('contain', /^none$/);
  await picture.tap();
  await state('original', 'contain', 0);
  assert.equal(await saved(), null, 'Picture profiles are opt-in');
  await layout();
  await checkSharpness();
  await choose('profile', 'ipad');
  await state('ipad', 'cover', 1);
  assert.match(await panel.locator('#playerDisplayInfo').textContent(), /crop/i);
  const tablet = await surface('cover', /playerDetail1/);
  assert.match(tablet, /contrast\(/);
  assert.match(tablet, /saturate\(/);
  await page.setViewportSize(portrait);
  await layout();
  await choose('fit', 'contain');
  await choose('detail', 2);
  await state('ipad', 'contain', 2);
  const enhanced = await surface('contain', /playerDetail2/);
  await panel.locator('#playerDisplayDone').tap();
  await panel.waitFor({ state: 'hidden' });
  await page.evaluate(() => {
    window.screenRequests = [];
    Object.defineProperty(document, 'fullscreenEnabled', { value: true });
    document.documentElement.requestFullscreen = async () => window.screenRequests.push('inline');
    document.getElementById('playerVideo').webkitEnterFullscreen = () => window.screenRequests.push('native');
  });
  await page.locator('#playerFullscreen').tap();
  assert.deepEqual(await page.evaluate(() => window.screenRequests), ['inline']);
  await page.evaluate(() => {
    document.documentElement.requestFullscreen = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.locator('#playerFullscreen').tap();
  assert.deepEqual(await page.evaluate(() => window.screenRequests), ['inline', 'native']);
  assert.equal(await page.evaluate(() => window.opens), 1, 'Picture changes do not reopen a session');
  assert.deepEqual(await saved(), { profile: 'ipad', fit: 'contain', detail: 2 });
  await page.reload();
  await open('SDR');
  assert.equal(await surface('contain', /playerDetail2/), enhanced);
  await page.locator('#playerVideo').dispatchEvent('webkitbeginfullscreen');
  await surface('contain', /^none$/);
  await page.locator('#playerVideo').dispatchEvent('webkitendfullscreen');
  assert.equal(await surface('contain', /playerDetail2/), enhanced);
  await picture.tap();
  await state('ipad', 'contain', 2);
  await choose('profile', 'hdr');
  const boosted = await surface('contain', /contrast\(/);
  assert.match(boosted, /playerTone/);
  assert.match(boosted, /saturate\(/);
  assert.ok(parseFloat(boosted.split('contrast(')[1]) > parseFloat(tablet.split('contrast(')[1]));
  await choose('profile', 'night');
  await state('night', 'contain', 2);
  const night = await surface('contain', /brightness\(/);
  assert.match(night, /sepia\(/);
  assert.ok(parseFloat(night.split('brightness(')[1]) < 1);
  await choose('fit', 'cover');
  await choose('detail', 0);
  assert.doesNotMatch(await surface('cover', /brightness\(/), /playerDetail/);
  await choose('profile', 'original');
  await surface('cover', /^none$/);
  await choose('profile', 'ipad');
  await panel.locator('#playerDisplayDone').tap();
  for (const range of ['HDR10', null]) {
    await page.reload();
    await open(range);
    await surface('cover', /^none$/);
    assert.equal((await saved()).profile, 'ipad', 'HDR and unknown sources preserve saved SDR preferences');
  }
  await page.reload();
  await open('SDR');
  assert.equal(await surface('cover', /playerDetail1/), tablet);
  await picture.tap();
  await panel.locator('#playerDisplayReset').tap();
  await state('original', 'contain', 0);
  await surface('contain', /^none$/);
  assert.equal(await saved(), null);
  assert.equal(await page.evaluate(k => localStorage.getItem(k), tvKey), tvPreference);
  assert.deepEqual(errors, []);
  console.log('Picture profiles, fit, detail, persistence, reset and touch layout passed with a stub player');
} finally {
  await browser.close();
}
