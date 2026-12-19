import { randomBytes } from 'node:crypto';
import { createConnection } from 'node:net';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { progressKey } from './library.mjs';
import { lookup } from './sources.mjs';

// Titles the owner wants on this PC for a day without a network, and the
// covers that go with them. The list is private. Film files stay in the media
// cache, where a listed title is never cleared to make room.
const GB = 1024 ** 3;
export const LIMITS = { movie: 4 * GB, episode: 2 * GB };
const MOST = 60;
const hosts = [
  /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w342|w500|w600_and_h900_face)\/[A-Za-z0-9]{8,64}\.(?:jpg|png|webp)$/,
  /^https:\/\/images\.metahub\.space\/poster\/(?:small|medium|large)\/tt\d{7,10}\/img$/,
];
const coverName = (id) => (typeof id === 'string' && /^[a-z0-9][a-z0-9-]{0,119}$/i.test(id) ? id + '.img' : null);

export function imageType(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]))) return 'image/png';
  if (bytes.subarray(0, 4).toString('latin1') === 'RIFF' && bytes.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

// A quick look at whether the outside world answers at all.
function reachable(host = 'v3-cinemeta.strem.io', ms = 2500) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port: 443 });
    const done = (answer) => { socket.destroy(); resolve(answer); };
    socket.setTimeout(ms, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  });
}

export function offlineLibrary(directory, pictures, db, { fetchImpl = fetch, probe = reachable } = {}) {
  const path = join(directory, 'offline-v1.json');
  let titles = [], paused = false;
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st?.isFile() && st.size < 64 * 1024) {
      const saved = JSON.parse(readFileSync(path, 'utf8'));
      if (saved.version === 1 && Array.isArray(saved.titles)) {
        paused = saved.paused === true;
        titles = saved.titles.filter(known).slice(0, MOST).map(only);
      }
    }
  } catch { /* A damaged list starts empty. The films themselves are untouched. */ }
  function only({ id, season, episode, added }) {
    return { id, ...(episode ? { season, episode } : {}), added: Number.isFinite(added) ? added : Date.now() };
  }
  function media(title) {
    try { return lookup(title, db.catalog()); } catch { return null; }
  }
  function known(title) {
    return Boolean(title && typeof title.id === 'string' && media(title));
  }
  function save() {
    const tmp = path + '.' + randomBytes(6).toString('hex') + '.tmp';
    writeFileSync(tmp, JSON.stringify({ version: 1, paused, titles }), { flag: 'wx', mode: 0o600, flush: true });
    renameSync(tmp, path);
  }
  const has = (entry) => titles.some((title) => progressKey(title) === progressKey(entry));

  // --- Covers ---------------------------------------------------------------
  const waiting = new Map();
  let running = 0, stopped = false;
  const held = () => { try { return new Set(readdirSync(pictures).filter((name) => name.endsWith('.img')).map((name) => name.slice(0, -4))); } catch { return new Set(); } };
  let covers = held();
  async function next() {
    if (running >= 4 || stopped) return;
    const job = waiting.entries().next().value;
    if (!job) return;
    const [id, address] = job;
    waiting.delete(id);
    running++;
    try {
      const response = await fetchImpl(address, { redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15000) });
      const bytes = response.ok ? Buffer.from(await response.arrayBuffer()) : Buffer.alloc(0);
      if (bytes.length > 500 && bytes.length < 2 * 1024 * 1024 && imageType(bytes)) {
        mkdirSync(pictures, { recursive: true });
        const file = join(pictures, coverName(id)), tmp = file + '.' + randomBytes(4).toString('hex');
        writeFileSync(tmp, bytes, { flag: 'wx' });
        renameSync(tmp, file);
        covers.add(id);
      }
    } catch { /* A missing cover keeps its drawn stand-in. */ } finally {
      running--;
      next();
    }
  }

  return {
    paused: () => paused,
    // The cache asks before it clears anything.
    keeps: (meta) => Boolean(meta.preparedAt) && has(meta),
    wanted: () => (paused ? [] : titles.map((title) => ({ ...title, limitBytes: title.episode ? LIMITS.episode : LIMITS.movie }))),
    cover(id) {
      const name = coverName(id);
      if (!name || !covers.has(id)) return null;
      const bytes = readFileSync(join(pictures, name)), type = imageType(bytes);
      return type && { bytes, type };
    },
    async command(body, { storage, job }) {
      const action = body?.action;
      if (action === 'add') {
        const title = only(body);
        if (!known(title)) throw Error('Unknown title.');
        if (!has(title)) {
          if (titles.length >= MOST) throw Error('The offline list is full.');
          titles.push(title);
          save();
        }
      } else if (action === 'remove') {
        const key = progressKey(only(body));
        const before = titles.length;
        titles = titles.filter((title) => progressKey(title) !== key);
        if (titles.length !== before) save();
        // Its file goes back to being ordinary cache, and is freed on request.
        if (body.free === true) for (const r of storage.records.values()) if (progressKey(r.meta) === key) storage.evict(r);
      } else if (action === 'pause' || action === 'resume') {
        paused = action === 'pause';
        save();
      } else if (action === 'covers') {
        if (!Array.isArray(body.items) || body.items.length > 4000) throw Error('Invalid covers.');
        covers = held();
        for (const item of body.items) if (coverName(item?.id) && !covers.has(item.id) && typeof item.url === 'string' && hosts.some((host) => host.test(item.url))) waiting.set(item.id, item.url);
        for (let i = 0; i < 4; i++) next();
      } else if (action) throw Error('Unknown request.');
      const items = titles.map((title) => {
        const copies = storage.status().items.filter((item) => progressKey(item) === progressKey(title));
        const best = copies.sort((a, b) => Number(b.complete) - Number(a.complete) || b.bytes - a.bytes)[0];
        const active = job && progressKey(job) === progressKey(title);
        return { ...title, complete: Boolean(best?.complete), bytes: best?.bytes || 0, total: best?.total || 0, quality: best?.quality, active: Boolean(active), eta: active ? job.eta : undefined, mbps: active ? job.mbps : undefined };
      });
      // Anything else that is complete also plays without a network.
      const other = storage.status().items.filter((item) => item.complete && !has(item)).map(({ id, season, episode, total, quality }) => ({ id, season, episode, total, quality, complete: true }));
      return {
        paused, items, other, coverCount: covers.size, coversWaiting: waiting.size + running,
        covers: body?.list === true ? [...covers] : undefined,
        online: body?.probe === true ? await probe() : undefined,
      };
    },
    close() { stopped = true; waiting.clear(); },
  };
}
