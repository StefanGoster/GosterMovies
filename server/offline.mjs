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
// What the PC picks by itself: free films of many kinds, with the size of the
// 1080p copy that server/sources.mjs names. One of each kind goes first.
const MB = 1e6;
export const MIX = [
  ['charade-1963', 'thriller', 2560], ['sherlock-jr-1924', 'comedy', 755], ['night-of-the-living-dead-1968', 'horror', 2070],
  ['the-last-man-on-earth-1964', 'science fiction', 1700], ['gullivers-travels-1939', 'animation', 1255], ['the-hitch-hiker-1953', 'noir', 1095],
  ['the-mark-of-zorro-1920', 'adventure', 1325], ['all-quiet-on-the-western-front-1930', 'war', 2730], ['a-star-is-born-1937', 'drama', 2195],
  ['nanook-of-the-north-1922', 'documentary', 1485], ['sintel-2010', 'short', 255], ['the-little-shop-of-horrors-1960', 'comedy', 1395],
  ['big-buck-bunny-2008', 'short', 305], ['elephants-dream-2006', 'short', 225], ['one-week-1920', 'comedy', 530],
  ['the-stranger-1946', 'noir', 2285], ['the-lost-world-1925', 'adventure', 1945], ['nosferatu-1922', 'horror', 2185],
  ['battleship-potemkin-1925', 'war', 2245], ['plan-9-from-outer-space-1959', 'science fiction', 1235],
  ['the-big-combo-1955', 'noir', 1785], ['fathers-little-dividend-1951', 'comedy', 1595], ['carnival-of-souls-1962', 'horror', 1535],
  ['detour-1945', 'noir', 1085], ['the-terror-1963', 'horror', 1565], ['steamboat-bill-jr-1928', 'comedy', 1675], ['the-cabinet-of-dr-caligari-1920', 'horror', 1425],
].map(([id, kind, megabytes]) => ({ id, kind, bytes: megabytes * MB }));
const mixed = new Map(MIX.map((film) => [film.id, film]));
// Until its source is known, a chosen title is expected to be about this big.
const GUESS = { movie: 2.2 * GB, episode: 1 * GB };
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
  let titles = [], paused = false, filling = false, skipped = new Set();
  try {
    const st = lstatSync(path, { throwIfNoEntry: false });
    if (st?.isFile() && st.size < 64 * 1024) {
      const saved = JSON.parse(readFileSync(path, 'utf8'));
      if (saved.version === 1 && Array.isArray(saved.titles)) {
        paused = saved.paused === true;
        // The first version filled the space unasked for by taste. That choice is not carried over.
        filling = saved.classics === true;
        skipped = new Set((Array.isArray(saved.skipped) ? saved.skipped : []).filter((id) => mixed.has(id)));
        titles = saved.titles.filter(known).slice(0, MOST).map(only);
      }
    }
  } catch { /* A damaged list starts empty. The films themselves are untouched. */ }
  function only({ id, season, episode, added, auto }) {
    return { id, ...(episode ? { season, episode } : {}), ...(auto === true && mixed.has(id) ? { auto: true } : {}), added: Number.isFinite(added) ? added : Date.now() };
  }
  function media(title) {
    try { return lookup(title, db.catalog()); } catch { return null; }
  }
  function known(title) {
    return Boolean(title && typeof title.id === 'string' && media(title));
  }
  function save() {
    const tmp = path + '.' + randomBytes(6).toString('hex') + '.tmp';
    writeFileSync(tmp, JSON.stringify({ version: 1, paused, classics: filling, skipped: [...skipped], titles }), { flag: 'wx', mode: 0o600, flush: true });
    renameSync(tmp, path);
  }
  const has = (entry) => titles.some((title) => progressKey(title) === progressKey(entry));

  // --- Space ----------------------------------------------------------------
  // The most each listed title may take. A title without room waits its turn.
  let allowed = new Map();
  const records = (storage, title) => [...storage.records.values()].filter((r) => progressKey(r.meta) === progressKey(title));
  function cost(storage, title) {
    const copies = records(storage, title), own = copies.filter((r) => r.meta.offline === true).sort((a, b) => b.bytes - a.bytes)[0];
    if (own) return own.meta.total;
    // A copy that streaming already kept stays in that space.
    if (copies.some((r) => r.bytes === r.meta.total)) return 0;
    return title.auto ? mixed.get(title.id).bytes : GUESS[title.episode ? 'episode' : 'movie'];
  }
  // Clears a title that was saved here. One being watched is left alone.
  function clear(storage, title) {
    const mine = records(storage, title).filter((r) => r.meta.offline === true);
    if (mine.some((r) => r.pins)) return false;
    for (const r of mine) storage.evict(r);
    return true;
  }
  function balance(storage) {
    const { quota, used } = storage.status().offline;
    let changed = false;
    const take = (title) => { titles = titles.filter((row) => row !== title); changed = true; };
    const total = () => titles.reduce((sum, title) => sum + cost(storage, title), 0);
    // Picks that were never fetched go when filling is off. Saved ones stay until room is needed.
    if (!filling) for (const title of titles.filter((row) => row.auto)) if (!records(storage, title).some((r) => r.bytes === r.meta.total || r.pins)) take(title);
    // The owner's own choices come first. The newest picks of the PC make room.
    const chosen = () => titles.filter((title) => !title.auto).reduce((sum, title) => sum + cost(storage, title), 0);
    for (const title of titles.filter((row) => row.auto).reverse()) {
      if (total() <= quota) break;
      if (chosen() === 0) break;
      take(title);
      if (!clear(storage, title)) titles.push(title);
    }
    if (filling) {
      for (;;) {
        const room = quota - Math.max(total(), used), kinds = new Map();
        for (const title of titles) if (title.auto) kinds.set(mixed.get(title.id).kind, (kinds.get(mixed.get(title.id).kind) || 0) + 1);
        const next = MIX.filter((film) => film.bytes <= room && !skipped.has(film.id) && !has(film) && known(film))
          .sort((a, b) => (kinds.get(a.kind) || 0) - (kinds.get(b.kind) || 0))[0];
        if (!next || titles.length >= MOST) break;
        titles.push({ id: next.id, auto: true, added: Math.max(Date.now(), ...titles.map((title) => title.added + 1)) });
        changed = true;
      }
    }
    allowed = new Map();
    let left = quota;
    for (const title of order()) {
      const need = cost(storage, title), most = title.episode ? LIMITS.episode : LIMITS.movie;
      // A pick of the PC keeps to its expected size, so the plan still fits.
      const share = title.auto ? Math.min(most, Math.ceil(mixed.get(title.id).bytes * 1.05)) : Math.min(most, left);
      if (need <= left) allowed.set(progressKey(title), Math.max(share, need));
      left -= Math.min(left, need);
    }
    if (changed) save();
  }
  const order = () => [...titles].sort((a, b) => Number(Boolean(a.auto)) - Number(Boolean(b.auto)) || a.added - b.added);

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
    balance,
    wanted: () => (paused ? [] : order().filter((title) => allowed.has(progressKey(title))).map(({ auto, ...title }) => ({ ...title, limitBytes: allowed.get(progressKey(title)) }))),
    // An episode watched to the end leaves the list, unless it was saved again since.
    watched(meta, at) {
      const title = titles.find((row) => progressKey(row) === progressKey(meta));
      if (!title) return true;
      if (title.added > at) return false;
      titles = titles.filter((row) => row !== title);
      save();
      return true;
    },
    hasCover(id) { return !!coverName(id) && covers.has(id); },
    cover(id) {
      const name = coverName(id);
      if (!name || !covers.has(id)) return null;
      const bytes = readFileSync(join(pictures, name)), type = imageType(bytes);
      return type && { bytes, type };
    },
    async command(body, { storage, job }) {
      const action = body?.action;
      if (action === 'add') {
        const title = only({ ...body, auto: false, added: undefined });
        if (!known(title)) throw Error('Unknown title.');
        const pick = titles.find((row) => row.auto && progressKey(row) === progressKey(title));
        if (pick) {
          // Asking for a film the PC had picked makes it the owner's.
          delete pick.auto;
          save();
        } else if (!has(title)) {
          if (titles.length >= MOST) throw Error('The offline list is full.');
          titles.push(title);
          save();
        }
      } else if (action === 'remove') {
        const key = progressKey(only(body)), title = titles.find((row) => progressKey(row) === key);
        if (title) {
          if (records(storage, title).some((r) => r.meta.offline === true && r.pins)) throw Error('This title is playing. Remove it afterwards.');
          titles = titles.filter((row) => row !== title);
          // The PC does not pick a film again that was taken off.
          if (mixed.has(title.id)) skipped.add(title.id);
          save();
          clear(storage, title);
        }
        // A copy that streaming had kept goes back to being ordinary cache, and is freed on request.
        if (body.free === true) for (const r of storage.records.values()) if (progressKey(r.meta) === key) storage.evict(r);
      } else if (action === 'pause' || action === 'resume') {
        paused = action === 'pause';
        save();
      } else if (action === 'fill') {
        filling = body.on === true;
        if (filling) skipped.clear();
        save();
      } else if (action === 'clear-picks') {
        // Only films the PC picked, and never one that is playing.
        filling = false;
        titles = titles.filter((title) => !title.auto || !clear(storage, title));
        save();
      } else if (action === 'covers') {
        if (!Array.isArray(body.items) || body.items.length > 4000) throw Error('Invalid covers.');
        covers = held();
        for (const item of body.items) if (coverName(item?.id) && !covers.has(item.id) && typeof item.url === 'string' && hosts.some((host) => host.test(item.url))) waiting.set(item.id, item.url);
        for (let i = 0; i < 4; i++) next();
      } else if (action) throw Error('Unknown request.');
      balance(storage);
      const now = storage.status();
      const items = order().map((title) => {
        const copies = now.items.filter((item) => progressKey(item) === progressKey(title));
        const best = copies.sort((a, b) => Number(b.complete) - Number(a.complete) || b.bytes - a.bytes)[0];
        const active = job && progressKey(job) === progressKey(title);
        return { ...title, waiting: !allowed.has(progressKey(title)) || undefined, complete: Boolean(best?.complete), bytes: best?.bytes || 0, total: best?.total || 0, quality: best?.quality, active: Boolean(active), eta: active ? job.eta : undefined, mbps: active ? job.mbps : undefined };
      });
      // Anything else that is complete also plays without a network.
      const other = now.items.filter((item) => item.complete && !has(item)).map(({ id, season, episode, total, quality }) => ({ id, season, episode, total, quality, complete: true }));
      return {
        paused, filling, items, other, space: { used: now.offline.used, quota: now.offline.quota }, coverCount: covers.size, coversWaiting: waiting.size + running,
        covers: body?.list === true ? [...covers] : undefined,
        online: body?.probe === true ? await probe() : undefined,
      };
    },
    close() { stopped = true; waiting.clear(); },
  };
}
