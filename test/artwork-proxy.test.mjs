import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchArtwork, ARTWORK_MAX_BYTES } from '../server/artwork.mjs';
import { startHost } from '../server/main.mjs';

// A tiny PNG fixture; tests never contact the image provider.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+nmP8AAAAASUVORK5CYII=', 'base64');
const imdb = 'tt0114709';
const provider = 'https://images.metahub.space/poster/large/' + imdb + '/img';
const image = () => new Response(png, { headers: { 'content-type': 'image/png', 'content-length': String(png.length) } });

async function host(t, artworkFetch) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-artwork-'));
  const server = await startHost({ directory, port: 0, config: {}, testing: { artworkFetch } });
  t.after(async () => { await server.close(); rmSync(directory, { recursive: true, force: true }); });
  const visit = await fetch(server.origin + '/');
  const cookie = visit.headers.get('set-cookie').split(';')[0];
  await visit.arrayBuffer();
  return { ...server, directory, cookie };
}

test('artwork is authenticated, same-origin, and does not grant an image session', async (t) => {
  let calls = 0;
  const h = await host(t, async () => { calls++; return image(); });
  const path = h.origin + '/artwork/' + imdb + '.jpg';
  for (const [headers, expected] of [
    [{}, 401],
    [{ cookie: 'gm_session=wrong' }, 401],
    [{ cookie: h.cookie, Origin: 'https://outside.example' }, 403],
    [{ cookie: h.cookie, 'Sec-Fetch-Site': 'cross-site' }, 403],
  ]) {
    const response = await fetch(path, { headers });
    assert.equal(response.status, expected, Object.keys(headers).join(', '));
    assert.equal(response.headers.get('set-cookie'), null);
    await response.arrayBuffer();
  }
  const wrongHost = await new Promise((resolve, reject) => {
    const request = http.get(path, { headers: { cookie: h.cookie, Host: 'outside.example' } }, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
  });
  assert.equal(wrongHost, 403);
  assert.equal(calls, 0);
  const response = await fetch(path, { headers: { cookie: h.cookie } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/png');
  assert.equal(response.headers.get('cross-origin-resource-policy'), 'same-origin');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('cache-control'), 'no-store, private');
  assert.equal(response.headers.get('set-cookie'), null);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  assert.equal(calls, 1);
  assert.deepEqual(readdirSync(h.directory), [], 'no artwork or private-library file was written');
});

test('artwork accepts only an exact IMDb image route and GET', async (t) => {
  let calls = 0;
  const h = await host(t, async () => { calls++; return image(); });
  for (const path of [
    '/artwork/https://outside.example/image.jpg', '/artwork/tt1.jpg',
    '/artwork/tt12345678901.jpg', '/artwork/tt0114709.svg',
    '/artwork/%74t0114709.jpg', '/artwork/tt0114709.jpg/extra',
    '/artwork/tt0114709.jpg?url=https://outside.example/image.jpg',
    '/artwork/tt0114709.jpg?size=original',
  ]) {
    const response = await fetch(h.origin + path, { headers: { cookie: h.cookie } });
    assert.equal(response.status, 404, path);
    await response.arrayBuffer();
  }
  for (const method of ['POST', 'HEAD']) {
    const response = await fetch(h.origin + '/artwork/' + imdb + '.jpg', {
      method, headers: { cookie: h.cookie, Origin: h.origin },
    });
    assert.equal(response.status, 405);
    await response.arrayBuffer();
  }
  assert.equal(calls, 0);
});

test('upstream artwork URL is derived, credential-free, and never redirect-following', async () => {
  let request;
  const result = await fetchArtwork(imdb, { fetchImpl: async (url, options) => {
    request = { url, options }; return image();
  } });
  assert.equal(request.url, provider);
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.credentials, 'omit');
  assert.equal(request.options.redirect, 'manual');
  assert.equal(request.options.headers.Cookie, undefined);
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(result.bytes, png);
  assert.equal(result.contentType, 'image/png');
  for (const id of ['tt1', 'tt12345678901', '../tt0114709', 'https://outside.example', imdb + '?url=x']) {
    await assert.rejects(fetchArtwork(id, { fetchImpl: () => assert.fail('invalid identity reached upstream') }), { status: 404 });
  }
});

test('redirects, changed final origins, non-images and mismatched image signatures are rejected', async () => {
  const responses = [
    new Response(null, { status: 302, headers: { Location: 'http://127.0.0.1/private' } }),
    new Response(null, { status: 307, headers: { Location: provider } }),
    new Response(png, { headers: { 'content-type': 'text/html' } }),
    new Response('<svg xmlns="http://www.w3.org/2000/svg"/>', { headers: { 'content-type': 'image/svg+xml' } }),
    new Response('<html>not a picture</html>', { headers: { 'content-type': 'image/jpeg' } }),
    new Response(png, { headers: { 'content-type': 'image/jpeg' } }),
  ];
  const redirected = image(); Object.defineProperty(redirected, 'redirected', { value: true }); responses.push(redirected);
  const wrongOrigin = image(); Object.defineProperty(wrongOrigin, 'url', { value: 'https://outside.example/image.png' }); responses.push(wrongOrigin);
  for (const response of responses) {
    let signal, count = 0;
    await assert.rejects(fetchArtwork(imdb, { fetchImpl: async (_url, options) => {
      signal = options.signal; count++; return response;
    } }), { status: 502 });
    assert.equal(count, 1);
    assert.equal(signal.aborted, true);
  }
});

test('declared and streamed image sizes are bounded and rejected bodies are cancelled', async () => {
  let cancelled = false;
  const body = new ReadableStream({ cancel() { cancelled = true; } });
  await assert.rejects(fetchArtwork(imdb, { fetchImpl: async () => new Response(body, {
    headers: { 'content-type': 'image/png', 'content-length': String(ARTWORK_MAX_BYTES + 1) },
  }) }), /image limit/);
  await Promise.resolve();
  assert.equal(cancelled, true);
  let streamedSignal;
  await assert.rejects(fetchArtwork(imdb, { maxBytes: 32, fetchImpl: async (_url, options) => {
    streamedSignal = options.signal;
    return new Response(new ReadableStream({
      start(controller) { controller.enqueue(png.subarray(0, 25)); controller.enqueue(png.subarray(25)); controller.close(); },
    }), { headers: { 'content-type': 'image/png' } });
  } }), /image limit/);
  assert.equal(streamedSignal.aborted, true);
});

test('deadline bounds both response headers and a stalled image body', async () => {
  let headerSignal;
  await assert.rejects(fetchArtwork(imdb, { timeoutMs: 20, fetchImpl: (_url, options) => {
    headerSignal = options.signal;
    return new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  } }), { status: 504 });
  assert.equal(headerSignal.aborted, true);
  let cancelled = false;
  await assert.rejects(fetchArtwork(imdb, { timeoutMs: 20, fetchImpl: async () => new Response(new ReadableStream({
    pull() { return new Promise(() => {}); }, cancel() { cancelled = true; },
  }), { headers: { 'content-type': 'image/png' } }) }), { status: 504 });
  await Promise.resolve();
  assert.equal(cancelled, true);
});

test('closing the authenticated client aborts its upstream image request', { timeout: 5000 }, async (t) => {
  let started, stopped;
  const didStart = new Promise(resolve => { started = resolve; });
  const didStop = new Promise(resolve => { stopped = resolve; });
  const h = await host(t, (_url, options) => new Promise((_, reject) => {
    started();
    options.signal.addEventListener('abort', () => { stopped(); reject(options.signal.reason); }, { once: true });
  }));
  const request = http.get(h.origin + '/artwork/' + imdb + '.jpg', { headers: { cookie: h.cookie } });
  request.on('error', () => {});
  t.after(() => request.destroy());
  await didStart;
  request.destroy();
  await didStop;
});
