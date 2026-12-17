// Browser textures need CORS. This bridge reads only the fixed MetaHub poster
// endpoint, holds a bounded image in memory, and never stores covers on disk.
export const ARTWORK_MAX_BYTES = 5 * 1024 * 1024;
export const ARTWORK_TIMEOUT_MS = 12000;
const identity = /^tt\d{7,10}$/;
const types = new Set(['image/jpeg', 'image/png', 'image/webp']);

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

function imageSignature(bytes, type) {
  if (type === 'image/jpeg')
    return bytes.length >= 12 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
      bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  if (type === 'image/png')
    return bytes.length >= 33 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      bytes.toString('ascii', 12, 16) === 'IHDR';
  if (type === 'image/webp')
    return bytes.length >= 16 && bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP' &&
      ['VP8 ', 'VP8L', 'VP8X'].includes(bytes.toString('ascii', 12, 16)) &&
      bytes.readUInt32LE(4) + 8 === bytes.length;
  return false;
}

export async function fetchArtwork(imdbId, {
  fetchImpl = globalThis.fetch,
  signal,
  maxBytes = ARTWORK_MAX_BYTES,
  timeoutMs = ARTWORK_TIMEOUT_MS,
} = {}) {
  if (typeof imdbId !== 'string' || !identity.test(imdbId)) throw failure('Invalid artwork identity.', 404);
  // Optional smaller bounds support deterministic tests. Production limits
  // cannot be widened through an injected caller or a URL parameter.
  const limit = Number.isSafeInteger(maxBytes) && maxBytes > 0 ? Math.min(ARTWORK_MAX_BYTES, maxBytes) : ARTWORK_MAX_BYTES;
  const deadline = Number.isSafeInteger(timeoutMs) && timeoutMs > 0 ? Math.min(ARTWORK_TIMEOUT_MS, timeoutMs) : ARTWORK_TIMEOUT_MS;
  const path = '/poster/large/' + imdbId + '/img';
  const primary = 'https://images.metahub.space' + path;
  const mirror = 'https://live.metahub.space' + path;
  const controller = new AbortController();
  const abortFromClient = () => controller.abort(signal.reason || failure('Artwork request was closed.', 499));
  if (signal?.aborted) abortFromClient();
  else signal?.addEventListener('abort', abortFromClient, { once: true });
  const timer = setTimeout(() => controller.abort(failure('Artwork request timed out.', 504)), deadline);
  let response, reader, abortListener, succeeded = false;
  const aborted = new Promise((_, reject) => {
    abortListener = () => reject(controller.signal.reason || failure('Artwork request was cancelled.'));
    if (controller.signal.aborted) abortListener();
    else controller.signal.addEventListener('abort', abortListener, { once: true });
  });
  const bounded = promise => Promise.race([promise, aborted]);
  try {
    // Some titles have moved to the provider's live host. Both URLs are
    // built locally. Never fetch a user-provided or upstream Location value.
    const request = url => bounded(Promise.resolve().then(() => {
      controller.signal.throwIfAborted();
      return fetchImpl(url, {
        method: 'GET', redirect: 'manual', credentials: 'omit', cache: 'no-store',
        headers: { Accept: 'image/jpeg, image/png, image/webp', 'Accept-Encoding': 'identity' },
        signal: controller.signal,
      });
    }));
    let url = primary;
    response = await request(url);
    if (response.status === 307 && !response.redirected && (!response.url || response.url === primary) &&
        response.headers.get('location') === mirror) {
      await bounded(response.body?.cancel());
      url = mirror;
      response = await request(url);
    }
    if (response.status !== 200 || response.redirected || response.headers.get('location') ||
      (response.url && response.url !== url)) throw failure('Artwork provider response was rejected.');
    const contentType = (response.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
    if (!types.has(contentType)) throw failure('Artwork is not a supported image.');
    const declared = response.headers.get('content-length');
    if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > limit))
      throw failure('Artwork exceeds the image limit.');
    if (!response.body || typeof response.body.getReader !== 'function') throw failure('Artwork has no image body.');
    reader = response.body.getReader();
    const chunks = [];
    let length = 0;
    while (true) {
      const { done, value } = await bounded(reader.read());
      controller.signal.throwIfAborted();
      if (done) break;
      if (!(value instanceof Uint8Array)) throw failure('Artwork has an invalid image body.');
      length += value.byteLength;
      if (length > limit) throw failure('Artwork exceeds the image limit.');
      chunks.push(Buffer.from(value));
    }
    const bytes = Buffer.concat(chunks, length);
    if (!imageSignature(bytes, contentType)) throw failure('Artwork image signature did not match.');
    succeeded = true;
    return { bytes, contentType };
  } catch (error) {
    controller.abort(error);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromClient);
    controller.signal.removeEventListener('abort', abortListener);
    // Do not wait for a faulty upstream cancellation after a bounded timeout.
    if (!succeeded) {
      try {
        const cancel = reader ? reader.cancel() : response?.body?.cancel();
        cancel?.catch(() => {});
      } catch (_) { /* The fetch may already have aborted its reader. */ }
    }
    try { reader?.releaseLock(); } catch (_) { /* An aborted read may still be settling. */ }
  }
}
