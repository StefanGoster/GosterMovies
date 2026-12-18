// The shot notebook: single frames kept as creative references, each with
// its place in the title, an optional note and tags. It is a private store of
// its own with its own revisions. Nothing here reads or writes the archive,
// progress or the watchlist, and nothing here looks for a source.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import {
  existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { input, Unavailable } from './media.mjs';
import { lookup } from './sources.mjs';

export const SHOT_TAGS = ['lighting', 'style', 'composition', 'world', 'sound', 'reel'];
const LABELS = {
  lighting: 'Lighting', style: 'Style', composition: 'Composition', world: 'World & mood', sound: 'Sound', reel: 'Reel idea',
};
const NOTE = 600;
const MOST = 5000;
const FULL = 24 * 1024 ** 2;
const FROM_BROWSER = 2.5 * 1024 ** 2;
const ID = /^[a-f0-9]{16}$/;
const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isJpeg = (b) => b?.length > 256 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export function stamp(seconds) {
  const t = Math.max(0, Math.floor(seconds));
  const two = (n) => String(n).padStart(2, '0');
  return Math.floor(t / 3600) + ':' + two(Math.floor(t / 60) % 60) + ':' + two(t % 60);
}
function cleanNote(note) {
  if (note == null) return '';
  if (typeof note !== 'string') throw new Unavailable('The note could not be read.');
  return note.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').trim().slice(0, NOTE);
}
function cleanTags(tags) {
  if (tags == null) return [];
  if (!Array.isArray(tags) || tags.some((tag) => !SHOT_TAGS.includes(tag)))
    throw new Unavailable('Unknown tag.');
  return SHOT_TAGS.filter((tag) => tags.includes(tag));
}

// The picture as the file holds it, in square pixels. HDR is mapped to SDR so
// a JPEG shows the colours of the film, which a browser canvas cannot promise.
// Tones up to about 60 nits stay as they are and highlights up to 1,000 nits
// roll off above that. A JPEG is read as full-range BT.601, so every path ends there.
function chain(video, range) {
  const steps = [];
  const [sx, sy] = String(video.sample_aspect_ratio || '1:1').split(':').map(Number);
  if (sx > 0 && sy > 0 && sx !== sy) steps.push('scale=trunc(iw*' + sx + '/' + sy + '/2)*2:ih', 'setsar=1');
  const transfer =
    video.color_transfer === 'arib-std-b67' || range === 'HLG'
      ? 'arib-std-b67'
      : video.color_transfer === 'smpte2084' || /^(HDR|DV|Dolby)/i.test(range || '')
        ? 'smpte2084'
        : null;
  if (transfer)
    steps.push(
      'zscale=tin=' + transfer + ':min=bt2020nc:pin=bt2020:rin=tv:t=linear:npl=100',
      'format=gbrpf32le',
      'zscale=p=bt709',
      'tonemap=tonemap=mobius:param=0.6:peak=10',
      'zscale=t=bt709:m=bt709:r=tv',
      'format=yuv444p',
      'scale=in_color_matrix=bt709:in_range=tv:out_color_matrix=bt601:out_range=pc:flags=accurate_rnd+full_chroma_int',
    );
  else {
    const matrix =
      { bt709: 'bt709', smpte170m: 'bt601', bt470bg: 'bt601' }[video.color_space] ||
      (video.height >= 700 || video.width >= 1200 ? 'bt709' : 'bt601');
    steps.push(
      'scale=in_color_matrix=' + matrix + ':in_range=' + (video.color_range === 'pc' ? 'pc' : 'tv') +
        ':out_color_matrix=bt601:out_range=pc:flags=accurate_rnd+full_chroma_int',
    );
  }
  steps.push('format=yuvj444p');
  return steps.join(',');
}
async function run(args, { signal, stdin } = {}) {
  const child = spawn('ffmpeg', args, {
    windowsHide: true,
    stdio: [stdin ? 'pipe' : 'ignore', 'ignore', 'ignore'],
    signal,
  });
  child.on('error', () => {});
  if (stdin) {
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
  }
  const [code] = await once(child, 'close');
  return code === 0;
}
const smaller = 'scale=480:-2:flags=bicubic';

// Read one picture from the source the session is already playing. Only the
// bytes around that position are read, through the session's own gateway.
export async function frame(s, position, target, signal) {
  const video = s.probe?.streams?.find((t) => t.index === s.videoIndex);
  if (!s.input || !video) return false;
  const stop = AbortSignal.any([s.signal, AbortSignal.timeout(30000), ...(signal ? [signal] : [])]);
  if (stop.aborted) return false;
  try {
    return await run(
      [
        '-nostdin', ...input, '-ss', position.toFixed(3), '-i', s.input,
        '-filter_complex',
        '[0:' + s.videoIndex + ']' + chain(video, s.range) + ',split[full][small];[small]' + smaller + '[thumb]',
        '-map', '[full]', '-frames:v', '1', '-c:v', 'mjpeg', '-pix_fmt', 'yuvj444p', '-q:v', '2', '-f', 'image2', '-y', target + '.jpg',
        '-map', '[thumb]', '-frames:v', '1', '-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p', '-q:v', '4', '-f', 'image2', '-y', target + '.thumb.jpg',
      ],
      { signal: stop },
    );
  } catch {
    return false;
  }
}
// A picture the browser drew itself, for when the PC cannot read the frame.
async function fromBrowser(image, target) {
  writeFileSync(target + '.jpg', image, { mode: 0o600, flush: true });
  try {
    await run(
      [
        '-nostdin', '-v', 'error', '-f', 'jpeg_pipe', '-i', 'pipe:0', '-vf', smaller,
        '-frames:v', '1', '-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p', '-q:v', '4', '-f', 'image2', '-y', target + '.thumb.jpg',
      ],
      { stdin: image, signal: AbortSignal.timeout(15000) },
    );
  } catch { /* The full picture stands in for a missing small one. */ }
  return true;
}
function size(file) {
  // SOF0 to SOF15, without the DHT, JPG and DAC markers in that range.
  const b = readFileSync(file);
  for (let i = 2; i + 9 < b.length && b[i] === 0xff; ) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return {};
}

export function shotNotebook(directory, { catalog = () => [], exportDirectory, capture = frame } = {}) {
  mkdirSync(directory, { recursive: true });
  const index = join(directory, 'shots.json');
  const folder = join(directory, 'shots');
  let db = { version: 1, revision: 0, shots: [] };
  if (existsSync(index)) {
    try {
      const saved = JSON.parse(readFileSync(index, 'utf8'));
      if (
        !plain(saved) || saved.version !== 1 || !Number.isSafeInteger(saved.revision) || saved.revision < 0 ||
        !Array.isArray(saved.shots) ||
        saved.shots.some(
          (shot) =>
            !plain(shot) || !ID.test(shot.id) || typeof shot.title !== 'string' ||
            !Number.isFinite(shot.position) || typeof shot.note !== 'string' || !Array.isArray(shot.tags),
        )
      )
        throw Error();
      db = saved;
    } catch {
      throw Error('Cannot open the private shot notebook. Existing data retained.');
    }
  }
  function save(next) {
    writeFileSync(index + '.tmp', JSON.stringify(next), { mode: 0o600, flush: true });
    renameSync(index + '.tmp', index);
    db = next;
  }
  const file = (id, small) => join(folder, id + (small ? '.thumb.jpg' : '.jpg'));
  const named = (shot) => {
    try {
      const { title, year, type } = lookup({ id: shot.title }, catalog());
      return { name: title, year, type };
    } catch {
      return { name: 'Unknown title', year: null, type: shot.season ? 'series' : 'movie' };
    }
  };
  const view = (shot) => ({ ...shot, ...named(shot), time: stamp(shot.position) });
  function list() {
    return { revision: db.revision, tags: SHOT_TAGS, shots: db.shots.map(view) };
  }
  // session is the playing session, or nothing when no film is on.
  async function add(s, { position, note, tags, image }, signal) {
    if (!s || s.preparing || !s.media) throw new Unavailable('Nothing is playing.');
    if (!Number.isFinite(position) || position < 0 || !(position <= s.duration))
      throw new Unavailable('That moment is outside this title.');
    note = cleanNote(note);
    tags = cleanTags(tags);
    if (db.shots.length >= MOST) throw new Unavailable('The shot notebook is full. Delete some shots first.');
    const { id: title, season, episode } = s.media;
    mkdirSync(folder, { recursive: true });
    const id = randomBytes(8).toString('hex');
    const pending = join(folder, '.' + id);
    const discard = () => {
      for (const part of ['.jpg', '.thumb.jpg']) rmSync(pending + part, { force: true });
    };
    let from = 'file';
    try {
      let made = false;
      if (image == null) made = await capture(s, position, pending, signal);
      else {
        const data = typeof image === 'string' && /^[A-Za-z0-9+/]+=*$/.test(image) ? Buffer.from(image, 'base64') : null;
        if (!isJpeg(data) || data.length > FROM_BROWSER) throw new Unavailable('That picture could not be read.');
        from = 'browser';
        made = await fromBrowser(data, pending);
      }
      const info = made ? lstatSync(pending + '.jpg', { throwIfNoEntry: false }) : null;
      if (!info?.isFile() || info.size > FULL || !isJpeg(readFileSync(pending + '.jpg'))) {
        discard();
        // The browser kept the picture it was showing and may send that.
        if (image == null) return { needsImage: true };
        throw new Unavailable('That picture could not be saved.');
      }
      signal?.throwIfAborted();
      const { width, height } = size(pending + '.jpg');
      const shot = {
        id, title, season, episode,
        position: Math.round(position * 1000) / 1000,
        note, tags, width, height,
        range: s.range || 'SDR',
        from,
        createdAt: new Date().toISOString(),
        revision: db.revision + 1,
      };
      renameSync(pending + '.jpg', file(id));
      if (existsSync(pending + '.thumb.jpg')) renameSync(pending + '.thumb.jpg', file(id, true));
      save({ ...db, revision: db.revision + 1, shots: [...db.shots, shot] });
      return { revision: db.revision, shot: view(shot) };
    } catch (error) {
      discard();
      throw error;
    }
  }
  function update({ id, note, tags }) {
    const old = db.shots.find((shot) => shot.id === id);
    if (!old) throw new Unavailable('That shot is no longer here.');
    const shot = {
      ...old,
      note: note === undefined ? old.note : cleanNote(note),
      tags: tags === undefined ? old.tags : cleanTags(tags),
      revision: db.revision + 1,
    };
    save({ ...db, revision: db.revision + 1, shots: db.shots.map((item) => (item === old ? shot : item)) });
    return { revision: db.revision, shot: view(shot) };
  }
  function remove({ id }) {
    if (!db.shots.some((shot) => shot.id === id)) return { revision: db.revision };
    // The index goes first. A leftover picture is harmless, a listed shot without one is not.
    save({ ...db, revision: db.revision + 1, shots: db.shots.filter((shot) => shot.id !== id) });
    for (const small of [false, true]) rmSync(file(id, small), { force: true });
    return { revision: db.revision };
  }
  function picture(name) {
    const match = /^([a-f0-9]{16})(\.thumb)?\.jpg$/.exec(name);
    if (!match || !db.shots.some((shot) => shot.id === match[1])) return null;
    for (const small of match[2] ? [true, false] : [false]) {
      const path = file(match[1], small);
      const info = lstatSync(path, { throwIfNoEntry: false });
      if (info?.isFile() && info.size <= FULL) return readFileSync(path);
    }
    return null;
  }
  const target = () => exportDirectory || join(homedir(), 'Downloads', 'GosterMovies Shots');
  // Copies what is not there yet. Nothing in the folder is replaced or removed,
  // and a file that is already listed stays exactly as it was written.
  function exportAll() {
    const to = target();
    if (typeof to !== 'string' || !isAbsolute(to)) throw new Unavailable('The export folder is not set up.');
    mkdirSync(to, { recursive: true });
    if (!statSync(to).isDirectory()) throw new Unavailable('The export folder is not a folder.');
    // The frames are private references. Keep them out of any repository around the folder.
    try {
      writeFileSync(join(to, '.gitignore'), '*\n', { flag: 'wx' });
    } catch { /* Already there, and then it is the owner's. */ }
    const list = join(to, 'Shots.json');
    let listed = { schema: 'gostermovies-shots', version: 1, shots: [] };
    if (existsSync(list)) {
      try {
        listed = JSON.parse(readFileSync(list, 'utf8'));
        if (!plain(listed) || listed.schema !== 'gostermovies-shots' || !Array.isArray(listed.shots)) throw Error();
      } catch {
        throw new Unavailable('Shots.json in the export folder is not one of ours. Nothing was changed.');
      }
    }
    const known = new Set(listed.shots.map((shot) => shot?.id));
    const taken = new Set(readdirSync(to).map((name) => name.toLowerCase()));
    const added = [];
    for (const shot of db.shots) {
      if (known.has(shot.id)) continue;
      const source = file(shot.id);
      if (!existsSync(source)) continue;
      const { name, year, type } = named(shot);
      const label = [
        name.normalize('NFKC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80) || 'Title',
        year ? '(' + year + ')' : '',
        shot.season ? 'S' + String(shot.season).padStart(2, '0') + 'E' + String(shot.episode).padStart(2, '0') : '',
        stamp(shot.position).replaceAll(':', '-'),
        shot.id,
      ].filter(Boolean).join(' ') + '.jpg';
      if (taken.has(label.toLowerCase())) continue;
      try {
        writeFileSync(join(to, label), readFileSync(source), { flag: 'wx' });
      } catch {
        continue;
      }
      taken.add(label.toLowerCase());
      added.push({
        id: shot.id,
        file: label,
        title: name,
        year,
        type,
        season: shot.season ?? null,
        episode: shot.episode ?? null,
        position: shot.position,
        timestamp: stamp(shot.position),
        note: shot.note,
        tags: shot.tags,
        tagLabels: shot.tags.map((tag) => LABELS[tag]),
        width: shot.width ?? null,
        height: shot.height ?? null,
        savedAt: shot.createdAt,
      });
    }
    if (added.length || !existsSync(list)) {
      const next = { ...listed, exportedAt: new Date().toISOString(), shots: [...listed.shots, ...added] };
      writeFileSync(list + '.tmp', JSON.stringify(next, null, 2), { flush: true });
      renameSync(list + '.tmp', list);
    }
    return { folder: to, added: added.length, already: db.shots.length - added.length, total: listed.shots.length + added.length };
  }
  return {
    list,
    picture,
    // local is true only for the PC's own browser.
    async command(body, { session, local = false, signal } = {}) {
      if (!plain(body)) throw new Unavailable('Unknown request.');
      if (body.action === 'save') {
        if (!session || typeof body.session !== 'string' || body.session !== session.session)
          throw new Unavailable('Nothing is playing.');
        return add(session, body, signal);
      }
      if (body.action === 'update' || body.action === 'delete') {
        if (!ID.test(body.id)) throw new Unavailable('That shot is no longer here.');
        return body.action === 'update' ? update(body) : remove(body);
      }
      if (body.action === 'export') {
        if (!local) throw new Unavailable('Export is done on the PC.');
        return exportAll();
      }
      if (body.action === 'folder') return local ? { folder: target() } : {};
      throw new Unavailable('Unknown request.');
    },
  };
}
