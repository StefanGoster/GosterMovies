// A private, bounded list of explicit video choices. The browser never
// supplies a stream URL, tracker, filesystem path, engine slot or source key.
import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { fetchTorrent, invalid, magnetHash, maxTorrent, parseTorrent, safePath } from './torrent-input.mjs';

const video = /\.(?:mkv|mp4|m4v|webm|mov|avi|ts|m2ts)$/i;
const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const idOf = ({ hash, path, length }) => 'torrent-' + digest(hash, path, length);
const publicItem = ({ id, path, length }) => {
  const name = path.split('/').pop();
  const title = name.replace(video, '').replace(/[._]+/g, ' ').trim() || name;
  return { id, name, title, length, folder: path.slice(0, -name.length).replace(/\/$/, '') };
};
const allowed = file => safePath(file?.path) && video.test(file.path) &&
  Number.isSafeInteger(file.length) && file.length > 0;
const storageError = () => invalid('Could not read or save the private torrent list. Check PC storage.');
const expired = () => invalid('That file list expired. Open the torrent again.');
const cap = 120;

function choices(hash, files) {
  const rows = new Map();
  for (const { path, length } of files.filter(allowed)) {
    const file = { hash, path, length };
    file.id = idOf(file);
    if (rows.has(file.id)) throw invalid('This torrent has ambiguous file names.');
    rows.set(file.id, file);
    if (rows.size > 512) throw invalid('Choose a smaller pack with up to 512 videos.');
  }
  if (!rows.size) throw invalid('No playable video files found. Try an MKV, MP4 or WebM torrent.');
  return rows;
}

export function exactVideo(media, candidate, files) {
  const { hash, path, length } = media.direct;
  const matches = files.filter(f => f.path === path && f.length === length);
  if (hash !== candidate.infoHash || matches.length !== 1 ||
      files.filter(f => f.id === matches[0].id).length !== 1)
    throw Object.assign(Error('The selected video does not match this torrent.'), { matches: matches.length });
  return matches[0];
}

// Explicitly saved .torrent choices can reuse the original v1 info bytes.
// No announce URLs, web seeds, link parameters or top-level fields survive.
// This is a small, optional index, separate from media blocks and progress.
function localMetadata(directory, budget) {
  const folder=join(directory,'torrent-meta');
  const name=hash=>digest('pack',hash)+'.info';
  const file=hash=>join(folder,name(hash));
  function read(hash) {
    try {
      if(!lstatSync(folder).isDirectory())return;
      const stat=lstatSync(file(hash));
      if(!stat.isFile()||stat.size>maxTorrent)return;
      const bytes=readFileSync(file(hash));
      const pack=parseTorrent(Buffer.concat([Buffer.from('d4:info'),bytes,Buffer.from('e')]));
      if(pack.hash===hash&&pack.raw.equals(bytes))return pack;
    }catch{ /* A miss falls back to peers, never to an unverified file. */ }
  }
  function retain(items,raw){
    try {
      if(raw)mkdirSync(folder,{recursive:true});
      if(!lstatSync(folder).isDirectory())return;
      const keep=new Set();
      let bytes=0;
      // Items are ordered most recently selected first. Several episodes
      // inside one pack share a single metadata copy.
      for(const {hash} of items){
        if(keep.has(name(hash)))continue;
        const writing=raw&&hash===items[0].hash;
        const stat=lstatSync(file(hash),{throwIfNoEntry:false});
        if(stat&&!stat.isFile())continue;
        const size=writing?raw.length:stat?.size;
        if(!size||size>maxTorrent||bytes+size>budget)continue;
        keep.add(name(hash));bytes+=size;
      }
      for(const entry of readdirSync(folder,{withFileTypes:true})){
        if(entry.isFile()&&/^[a-f0-9]{64}\.info$/.test(entry.name)&&!keep.has(entry.name))
          unlinkSync(join(folder,entry.name));
      }
      if(raw&&keep.has(name(items[0].hash))){
        const target=file(items[0].hash),tmp=target+'.'+randomBytes(8).toString('hex')+'.tmp';
        try {
          writeFileSync(tmp,raw,{flag:'wx',mode:0o600,flush:true});
          renameSync(tmp,target);
        }finally{try{unlinkSync(tmp);}catch{}}
      }
    }catch{ /* A read-only or full disk must not invalidate the shortcut. */ }
  }
  return {read,retain};
}

export function torrentShelf(directory, createEngine, {
  ttl = 90000, fileTtl = 15 * 60000, metaBytes = 16 * 1024 ** 2, loadLink = fetchTorrent,
} = {}) {
  const metadata = localMetadata(directory, metaBytes);
  const path = join(directory, 'torrent-shelf.json');
  let saved, pending, preview, closed = false;
  function index() {
    if (saved) return saved;
    try {
      const stat = lstatSync(path, { throwIfNoEntry: false });
      if (!stat) return saved = new Map();
      if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw storageError();
      const items = JSON.parse(readFileSync(path, 'utf8'));
      if (!Array.isArray(items) || items.length > cap || items.some(f =>
        !allowed(f) || !/^[a-f0-9]{40}$/.test(f.hash) || idOf(f) !== f.id)) throw storageError();
      return saved = new Map(items.map(f => [f.id, f]));
    } catch { throw storageError(); }
  }
  function write(items, raw) {
    const tmp = path + '.' + randomBytes(12).toString('hex') + '.tmp';
    try {
      writeFileSync(tmp, JSON.stringify(items), { flag: 'wx', mode: 0o600, flush: true });
      renameSync(tmp, path);
      saved = new Map(items.map(f => [f.id, f]));
      metadata.retain(items, raw);
    } catch {
      try { unlinkSync(tmp); } catch {}
      throw storageError();
    }
  }
  async function discard() {
    const old = preview;
    if (!old) return;
    preview = null;
    clearTimeout(old.timer);
    await old.engine?.stop();
  }
  function expire(p) {
    clearTimeout(p.timer);
    p.timer = setTimeout(() => { if (preview === p) discard().catch(() => {}); }, p.engine ? ttl : fileTtl).unref();
  }
  async function inspect(body, signal) {
    if (pending) throw invalid('Another torrent is being checked. Try again shortly.');
    const controller = new AbortController();
    const linked = AbortSignal.any([signal, controller.signal]);
    const done = Promise.withResolvers();
    pending = { controller, done: done.promise };
    let engine;
    try {
      await discard();
      linked.throwIfAborted();
      let hash, files, raw;
      if ([body.file, body.link, body.id].filter(x => x != null).length !== 1) throw invalid();
      if (body.file != null || /^https:/i.test(body.link)) {
        let bytes;
        if (body.file != null) {
          if (typeof body.file !== 'string' || body.file.length > Math.ceil(maxTorrent / 3) * 4 ||
              !/^[a-z0-9+/]+=*$/i.test(body.file)) throw invalid();
          bytes = Buffer.from(body.file, 'base64');
          if (bytes.toString('base64') !== body.file) throw invalid();
        } else bytes = await loadLink(body.link, linked);
        ({ hash, files, raw } = parseTorrent(bytes));
      } else {
        hash = body.id ? index().get(body.id)?.hash : magnetHash(body.link);
        if (!hash) throw expired();
        const disk = body.id && metadata.read(hash);
        if (disk) ({ files, raw } = disk);
        else {
          engine = createEngine();
          try { files = await engine.open({ hash }, linked, undefined, 32000); }
          catch {
            throw invalid('No file list from peers yet. Retry later or open the .torrent file directly.');
          }
        }
      }
      linked.throwIfAborted();
      const entries = choices(hash, files);
      const ticket = randomBytes(24).toString('hex');
      const videos = [...entries.values()].map(publicItem).sort((a, b) =>
        a.folder.localeCompare(b.folder, undefined, { numeric: true }) ||
        a.name.localeCompare(b.name, undefined, { numeric: true }));
      preview = { ticket, entries, hash, engine, raw, files };
      expire(preview);
      engine = null;
      return { ticket, videos };
    } finally {
      try { await engine?.stop(); } finally { pending = null; done.resolve(); }
    }
  }
  return {
    get busy() { return Boolean(pending || preview?.engine); },
    async command(body, signal) {
      if (closed) throw expired();
      const { action, id, ticket } = body;
      if (action === 'inspect') return inspect(body, signal);
      if (action === 'dismiss') {
        if (preview && ticket === preview.ticket) await discard();
        return {};
      }
      if (action === 'list') return { items: [...index().values()].map(publicItem) };
      if (action === 'forget') {
        if (!index().has(id)) throw expired();
        write([...index().values()].filter(f => f.id !== id));
        return {};
      }
      if (action !== 'choose' || !preview || ticket !== preview.ticket || !preview.entries.has(id)) throw expired();
      const chosen = preview.entries.get(id);
      const others = [...index().values()].filter(f => f.id !== id);
      if (others.length >= cap) throw invalid('Your torrent list is full. Remove an old entry to save this one.');
      write([chosen, ...others], preview.raw);
      expire(preview);
      return publicItem(chosen);
    },
    media({ id, season, episode }) {
      const direct = index().get(id);
      if (!direct || season != null || episode != null) throw expired();
      const key = digest(id, direct.hash);
      const provider = 'Your torrent';
      const candidate = {
        key, transferKey: key, infoHash: direct.hash, provider, providers: [provider],
        label: provider, cut: '', score: 0, sizeHint: direct.length,
      };
      return { id, title: publicItem(direct).title, type: 'movie', direct, candidate };
    },
    storedInfo(media) {
      return media?.direct && metadata.read(media.direct.hash)?.raw;
    },
    claim(media) {
      if (!preview || preview.hash !== media.direct?.hash || !preview.entries.has(media.id)) return;
      const { engine, raw, files, timer } = preview;
      clearTimeout(timer);
      preview = null;
      return { engine, raw, files };
    },
    async close() {
      closed = true;
      pending?.controller.abort();
      await pending?.done;
      await discard();
    },
  };
}
