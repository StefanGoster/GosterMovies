// Public BitTorrent v1 metadata. No URL, announce list, web seed, credentials
// or path supplied by the browser goes to the network or filesystem directly.
import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';

export const maxTorrent = 2 * 1024 * 1024;
export function invalid(message = 'Choose a valid public BitTorrent v1 file up to 2 MB.') {
  return Object.assign(Error(message), { status: 422, code: 'TORRENT' });
}

export function magnetHash(value) {
  if (typeof value !== 'string' || value.length > 16384) throw invalid();
  let hash = value.trim();
  if (/^magnet:\?/i.test(hash)) {
    const xt = new URLSearchParams(hash.slice(8)).getAll('xt').filter(t => /^urn:btih:/i.test(t));
    if (xt.length !== 1) throw invalid('Use a magnet with one BitTorrent v1 info hash.');
    hash = xt[0].slice(9);
  }
  if (/^[a-f\d]{40}$/i.test(hash)) return hash.toLowerCase();
  if (!/^[a-z2-7]{32}$/i.test(hash)) throw invalid('Paste a magnet link, a public HTTPS .torrent link or a v1 info hash.');
  let bits = 0, count = 0;
  const bytes = [];
  for (const ch of hash.toUpperCase()) {
    bits = (bits << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(ch);
    count += 5;
    if (count >= 8) bytes.push((bits >> (count -= 8)) & 255);
  }
  return Buffer.from(bytes).toString('hex');
}

export function safePath(path) {
  return typeof path === 'string' && path.length > 0 && path.length <= 1536 &&
    !/[\\:\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(path) &&
    path.split('/').every(part => part.trim() && part !== '.' && part !== '..' && part.length <= 255);
}

const utf8 = new TextDecoder('utf-8', { fatal: true });
function component(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 1024) throw invalid();
  let name;
  try { name = utf8.decode(bytes); } catch { throw invalid('Torrent file names must use UTF-8.'); }
  if (!safePath(name) || name.includes('/')) throw invalid();
  return name;
}

// BEP 3 hashes the original info bytes. Bound depth, tokens and integers,
// validate unique dictionary keys and never copy a top-level URL.
export function parseTorrent(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > maxTorrent) throw invalid();
  let i = 0, tokens = 0, raw;
  function number(delimiter, signed = false) {
    const start = i;
    while (i < bytes.length && bytes[i] !== delimiter && i - start <= 17) i++;
    if (bytes[i] !== delimiter) throw invalid();
    const text = bytes.toString('latin1', start, i++);
    if (!/^(0|-?[1-9]\d*)$/.test(text) || !Number.isSafeInteger(+text) || (!signed && +text < 0)) throw invalid();
    return +text;
  }
  function read(depth) {
    if (depth > 24 || ++tokens > 75000 || i >= bytes.length) throw invalid();
    const type = bytes[i];
    if (type === 105) { i++; return number(101, true); }
    if (type === 108 || type === 100) {
      i++;
      const value = type === 108 ? [] : Object.create(null);
      while (bytes[i] !== 101) {
        if (type === 108) value.push(read(depth + 1));
        else {
          if (!(bytes[i] >= 48 && bytes[i] <= 57)) throw invalid();
          const key = read(depth + 1).toString('latin1');
          if (key.length > 256 || Object.hasOwn(value, key)) throw invalid();
          const start = i;
          value[key] = read(depth + 1);
          if (depth === 0 && key === 'info') raw = bytes.subarray(start, i);
        }
      }
      i++;
      return value;
    }
    const length = number(58);
    if (i + length > bytes.length) throw invalid();
    return bytes.subarray(i, i += length);
  }
  const info = read(0)?.info;
  if (i !== bytes.length || !raw || !info) throw invalid();
  if (info['meta version'] != null || info['file tree'] != null)
    throw invalid('Choose a v1 torrent. Hybrid and v2 file trees are not supported.');
  if (info.private != null && info.private !== 0)
    throw invalid('Private tracker torrents require their own client. Choose a public torrent.');
  const piece = info['piece length'];
  if (!Buffer.isBuffer(info.pieces) || !Number.isSafeInteger(piece) || piece < 1 || piece > 64 * 1024 ** 2)
    throw invalid('This player needs a torrent with BitTorrent v1 pieces.');
  const name = component(info['name.utf-8'] ?? info.name);
  if (info.name) component(info.name);
  if ((info.files == null) === (info.length == null)) throw invalid();
  const list = info.files ?? [info];
  if (!Array.isArray(list) || !list.length || list.length > 4096) throw invalid();
  let total = 0;
  const paths = new Set();
  const files = list.map(f => {
    if (!Number.isSafeInteger(f?.length) || f.length < 0 || f['symlink path'] || f.attr?.includes?.(108)) throw invalid();
    const parts = info.files ? f['path.utf-8'] ?? f.path : [];
    if (!Array.isArray(parts) || (info.files && !parts.length) || parts.length > 32) throw invalid();
    if (info.files && f.path !== parts) {
      if (!Array.isArray(f.path)) throw invalid();
      f.path.forEach(component);
    }
    const path = [name, ...parts.map(component)].join('/');
    if (!safePath(path) || paths.has(path)) throw invalid();
    paths.add(path);
    total += f.length;
    return { path, length: f.length };
  });
  if (!Number.isSafeInteger(total) || !total || 20 * Math.ceil(total / piece) !== info.pieces.length) throw invalid();
  const hash = createHash('sha1').update(raw).digest('hex');
  return { hash, files, raw };
}

// Only the info dictionary can cross the engine boundary. Recheck its digest
// and rebuild the envelope with the same host-approved trackers as a magnet.
export function forEngine(raw, hash, trackers) {
  if (!Buffer.isBuffer(raw) || raw.length > maxTorrent) throw invalid();
  const str = value => Buffer.byteLength(value) + ':' + value;
  const announce = trackers.length ? '8:announce' + str(trackers[0]) +
    '13:announce-listl' + trackers.map(t => 'l' + str(t) + 'e').join('') + 'e' : '';
  const bytes = Buffer.concat([Buffer.from('d' + announce + '4:info'), raw, Buffer.from('e')]);
  const parsed = parseTorrent(bytes);
  if (parsed.hash !== hash || !parsed.raw.equals(raw)) throw invalid();
  return bytes;
}

export function publicAddress(address) {
  if (isIP(address) !== 4) return false;
  const [a,b,c] = address.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168 || (b === 88 && c === 99))) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113));
}

// One direct, cookie-free HTTPS GET. Pin a validated address to the TLS
// request, keep hostname verification, never follow redirects, even to HTTPS.
export async function fetchTorrent(input, signal, resolve = lookup, request = get) {
  const fail = () => invalid('Use a direct public HTTPS .torrent link, or download the file and open it here.');
  if (typeof input !== 'string' || input.length > 4096) throw fail();
  let url;
  try { url = new URL(input); } catch { throw fail(); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || /\.(?:local|internal|localhost|home|lan|onion)$/i.test(url.hostname) ||
      !/\.torrent$/i.test(url.pathname)) throw fail();
  const limit = AbortSignal.any([signal, AbortSignal.timeout(12500)]);
  limit.throwIfAborted();
  try {
    const addresses = await Promise.race([
      resolve(url.hostname + '.', { family: 4, all: true }),
      new Promise((_, reject) => limit.addEventListener('abort', () => reject(fail()), {once: true})),
    ]);
    limit.throwIfAborted();
    if (!addresses.length || addresses.some(a => !publicAddress(a.address))) throw fail();
    const address = addresses[0].address;
    return await new Promise((done, reject) => {
      const req = request(url, {
        agent: false, family: 4, signal: limit,
        lookup: (_, opts, callback) => opts.all ? callback(null, [{address, family: 4}]) : callback(null, address, 4),
        headers: { Accept: 'application/x-bittorrent, application/octet-stream', 'Accept-Encoding': 'identity' },
      }, async response => {
        try {
          if (response.statusCode !== 200 || response.headers.location ||
              Number(response.headers['content-length']) > maxTorrent ||
              !['', 'identity'].includes(response.headers['content-encoding'] || '')) throw fail();
          const parts = [];
          let size = 0;
          for await (const chunk of response) {
            if ((size += chunk.length) > maxTorrent) throw fail();
            parts.push(chunk);
          }
          done(Buffer.concat(parts));
        } catch { response.destroy(); reject(fail()); }
      });
      req.on('error', () => reject(fail()));
    });
  } catch { throw fail(); }
}
