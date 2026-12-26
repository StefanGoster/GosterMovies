import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { runInNewContext } from 'node:vm';

const require = createRequire(import.meta.url);
const Archive = require('../dist/state.js');
const context = { window: {} };
runInNewContext(readFileSync(new URL('../dist/data.js', import.meta.url), 'utf8'), context);
export const movies = structuredClone(context.window.FILM_CATALOG.movies);
const identities = require('./ids.json');
const categories = ['atmospheric', 'symbols', 'detectives', 'twists', 'conspiracies', 'character'];
const optionalFields = ['note', 'inspo', 'inspoNote', 'inspoTags'];
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value);
const normal = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sameTitle = (a, b) => normal(a.title) === normal(b.title) && a.year === b.year && (a.type || 'movie') === (b.type || 'movie');

function text(value, max, required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw Error('Invalid catalog text.');
  return value.trim();
}
function url(value) {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' || value.length > 4096) throw Error('Invalid catalog image or source URL.');
  const parsed = new URL(value);
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw Error('Catalog URLs must use HTTPS.');
  return parsed.href;
}
function strings(value, count, length) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > count) throw Error('Invalid catalog metadata.');
  return value.map((item) => text(item, length, true));
}
// Public metadata only. Catalog registration never accepts selections, source
// URLs for playback, or a request-supplied identity outside this fixed form.
function validateTitle(value) {
  if (!plain(value)) throw Error('Invalid catalog title.');
  const imdbId = value.imdbId;
  if (typeof imdbId !== 'string' || !/^tt\d{5,12}$/.test(imdbId) || value.id !== 'imdb-' + imdbId)
    throw Error('Catalog titles need a matching IMDb identity.');
  const title = text(value.title, 220, true);
  const year = value.year;
  const type = value.type;
  if (!Number.isInteger(year) || year < 1870 || year > 2100 || !['movie', 'series'].includes(type))
    throw Error('Invalid catalog year or format.');
  const genres = strings(value.genres, 8, 40);
  const category = categories.includes(value.category) ? value.category
    : genres.some((genre) => /adventure|fantasy/i.test(genre)) ? 'symbols'
    : genres.some((genre) => /crime/i.test(genre)) ? 'detectives'
    : genres.some((genre) => /mystery|horror/i.test(genre)) ? 'atmospheric'
    : genres.some((genre) => /thriller/i.test(genre)) ? 'conspiracies' : 'character';
  const source = 'https://v3-cinemeta.strem.io/meta/' + type + '/' + imdbId + '.json';
  const result = {
    id: 'imdb-' + imdbId, imdbId, title, year, type, category,
    poster: url(value.poster), description: text(value.description, 2500),
    cast: strings(value.cast, 10, 100), genres,
    recognition: strings(value.recognition ?? genres.slice(0, 4), 4, 150),
    source: 'https://www.imdb.com/title/' + imdbId + '/',
    descriptionSource: source, posterSource: source, added: true, custom: true,
  };
  const backdrop = url(value.backdrop || value.background);
  if (backdrop) Object.assign(result, { backdrop, backdropSource: source });
  if (value.runtimeMinutes != null) {
    if (type !== 'movie' || !Number.isInteger(value.runtimeMinutes) || value.runtimeMinutes <= 0 || value.runtimeMinutes >= 600)
      throw Error('Invalid catalog runtime.');
    Object.assign(result, { runtimeMinutes: value.runtimeMinutes, runtimeSource: url(value.runtimeSource) || source });
  }
  return result;
}
function validAdditions(entries) {
  if (!Array.isArray(entries) || entries.length > 1000) throw Error('Invalid catalog additions.');
  const result = entries.map(validateTitle);
  const seen = new Set();
  for (const movie of result) {
    if (seen.has(movie.id)) throw Error('Repeated catalog identity.');
    seen.add(movie.id);
  }
  return result;
}
function markers(values) {
  if (!Array.isArray(values) || values.some((value) => typeof value !== 'string' || !value.trim() || value.length > 256))
    throw Error('Invalid saved update markers.');
  return [...new Set(values)];
}
export const progressKey = (m) => [m.id, m.season, m.episode].join('/');
export class Conflict extends Error {
  status = 409;
}

export function library(directory) {
  mkdirSync(directory, { recursive: true });
  const path = join(directory, 'library.json');
  const fresh = { version: 1, revision: 0, entries: {}, progress: {}, appliedUpdates: [], catalogAdditions: [] };
  let db = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fresh;
  try {
    if (!plain(db) || db.version !== 1 || !plain(db.entries) || !plain(db.progress) || !Number.isSafeInteger(db.revision) || db.revision < 0)
      throw Error('Invalid library.');
    const additions = validAdditions(db.catalogAdditions ?? []);
    const complete = [...movies, ...additions];
    const values = Object.entries(db.entries).map(([id, record]) => {
      if (!plain(record) || !plain(record.value) || !Number.isSafeInteger(record.revision) || record.revision < 1 || record.revision > db.revision)
        throw Error('Invalid library revision.');
      return { id, ...record.value };
    });
    Archive.parse({ schema: 'stefan-film-archive', version: 2, entries: values }, complete);
    db = { ...db, appliedUpdates: markers(db.appliedUpdates ?? []), catalogAdditions: additions };
  } catch (_) { throw Error('Cannot open private library. Existing data retained.'); }
  function save(next) {
    const raw = JSON.stringify(next);
    writeFileSync(path + '.tmp', raw, { mode: 0o600, flush: true });
    renameSync(path + '.tmp', path);
    db = next;
  }
  function snapshot() {
    return structuredClone({ revision: db.revision, entries: db.entries, appliedUpdates: db.appliedUpdates, catalogAdditions: db.catalogAdditions });
  }
  function catalog() { return structuredClone(db.catalogAdditions); }
  function combinedCatalog(entries) {
    const incoming = validAdditions(entries);
    const combined = new Map(db.catalogAdditions.map((movie) => [movie.id, movie]));
    for (const movie of incoming) {
      const existing = combined.get(movie.id);
      if (existing && (existing.title !== movie.title || existing.year !== movie.year || existing.type !== movie.type))
        throw Error('An existing catalog identity cannot be changed.');
      const original = movies.find((item) => identities[item.id] === movie.imdbId || sameTitle(item, movie));
      if (original) {
        if (identities[original.id] === movie.imdbId && !sameTitle(original, movie))
          throw Error('The title conflicts with the original catalog identity.');
        continue;
      }
      if ([...combined.values()].some((item) => item.id !== movie.id && sameTitle(item, movie)))
        throw Error('The same title already has a different catalog identity.');
      combined.set(movie.id, movie);
    }
    if (combined.size > 1000) throw Error('The private catalog has reached its title limit.');
    return [...combined.values()];
  }
  function registerCatalog(entries) {
    const additions = combinedCatalog(entries);
    if (!isDeepStrictEqual(additions, db.catalogAdditions))
      save({ ...db, catalogAdditions: additions, revision: db.revision + 1 });
    return catalog();
  }
  function applySync({ entries = [], appliedUpdates = [] }, additions = db.catalogAdditions) {
    if (!Array.isArray(entries)) throw Error('Invalid saved list');
    appliedUpdates = markers(appliedUpdates);
    const complete = [...movies, ...additions];
    const empty = Archive.blank(complete, false);
    const parsed = Archive.parse({ schema: 'stefan-film-archive', version: 2, entries }, complete);
    const next = {
      ...db,
      entries: { ...db.entries },
      appliedUpdates: [...new Set([...db.appliedUpdates, ...appliedUpdates])],
      catalogAdditions: additions,
    };
    for (const { id, revision } of entries) {
      const prev = db.entries[id];
      // Older clients do not know optional creative fields. Their omission is
      // not a request to erase them; explicit false/empty values still clear.
      for (const field of optionalFields)
        if (!own(parsed[id], field) && prev && own(prev.value, field)) parsed[id][field] = structuredClone(prev.value[field]);
      if (isDeepStrictEqual(prev?.value ?? empty[id], parsed[id])) continue;
      if (revision !== (prev?.revision ?? 0))
        throw new Conflict(
          'A newer selection is saved on the PC. Export this tab before resolving the conflict.',
        );
      const entry = next.entries[id] = { value: parsed[id], revision: ++next.revision };
      // The shelf compares the watched change with playback, not with later
      // reactions, notes or watchlist edits. Never rewrite a saved playhead.
      if (entry.value.status === 'watched') {
        entry.watchedRevision = prev?.value.status === 'watched'
          ? prev.watchedRevision ?? prev.revision : entry.revision;
      }
    }
    if (next.revision !== db.revision || next.appliedUpdates.length !== db.appliedUpdates.length || !isDeepStrictEqual(additions, db.catalogAdditions)) save(next);
    return snapshot();
  }
  return {
    sync: (input) => applySync(input),
    snapshot,
    catalog,
    registerCatalog,
    // Add exactly one flag to the latest record. A phone with no writable
    // local storage must never submit a stale copy of the whole archive.
    savePick({ id, field, title }) {
      if (typeof id !== 'string' || !['watchlist', 'inspo'].includes(field)) throw Error('Invalid selection.');
      const known = movies.find(m => m.id === id) || db.catalogAdditions.find(m => m.id === id);
      let additions = db.catalogAdditions;
      if (!known) {
        if (!title || title.id !== id) throw Error('Unknown selection.');
        additions = combinedCatalog([title]);
      }
      const movie = known || additions.find(m => m.id === id);
      if (!movie || (movie.type || 'movie') !== 'movie' || movie.year < 1990 || movie.year > 2012)
        throw Error('Unknown store title.');
      const prev = db.entries[id];
      const value = prev?.value ?? { status: 'unmarked', rating: null, watchlist: false };
      applySync({ entries: [{ id, ...value, [field]: true, revision: prev?.revision ?? 0 }] }, additions);
      return { saved: db.entries[id]?.value[field] === true, id, field };
    },
    importBackup(raw) {
      if (existsSync(path)) throw Error('Refusing to replace the existing library.');
      const archive = JSON.parse(raw),
        additions = combinedCatalog(archive.catalogAdditions ?? []),
        complete = [...movies, ...additions],
        empty = Archive.blank(complete, false),
        records = Archive.parse(archive, complete);
      markers(archive.appliedUpdates ?? []);
      const backup = join(
        directory,
        'before-import-' + createHash('sha256').update(raw).digest('hex') + '.json',
      );
      if (!existsSync(backup)) writeFileSync(backup, raw, { flag: 'wx', mode: 0o600, flush: true });
      if (readFileSync(backup, 'utf8') !== raw) throw Error('Backup verification failed');
      applySync({
        entries: complete.map(({ id }) => ({ id, ...records[id], revision: 0 })),
        appliedUpdates: archive.appliedUpdates,
      }, additions);
      for (const { id } of complete)
        if (!isDeepStrictEqual(records[id], db.entries[id]?.value ?? empty[id]))
          throw Error('History verification failed');
      return Archive.counts(records);
    },
    progress(media) {
      return db.progress[progressKey(media)];
    },
    items({ shelf = false } = {}) {
      const rows = Object.values(db.progress).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      if (!shelf || !db.continueHidden) return rows;
      return rows.map(row => db.continueHidden[row.id] === row.revision
        ? { ...row, hiddenFromContinue: true } : row);
    },
    setContinueHidden({ id, revision, hidden }) {
      if (typeof id !== 'string' || typeof hidden !== 'boolean' || !Number.isSafeInteger(revision) || revision < 1)
        throw Error('Invalid Continue Watching change.');
      // Match the newest unfinished episode. An old tab must never hide a newer viewing.
      const latest = Object.values(db.progress).filter(row =>
        row.id === id && row.position > 0 && row.position < row.duration)
        .sort((a, b) => b.revision - a.revision)[0];
      if (latest?.revision !== revision)
        throw new Conflict('Your place changed on another device. Check the new position and try again.');
      const continueHidden = { ...db.continueHidden };
      if ((continueHidden[id] === revision) === hidden) return;
      if (hidden) continueHidden[id] = revision;
      else delete continueHidden[id];
      save({ ...db, continueHidden, revision: db.revision + 1 });
    },
    remember(media, session, position, revision) {
      const key = progressKey(media);
      if (revision !== (db.progress[key]?.revision ?? 0))
        throw new Conflict('Progress changed on another device. Reopen the player.');
      if (!Number.isFinite(position) || position <= 0 || position > session.duration + 1)
        throw Error('Invalid playback position');
      const { id, season, episode } = media;
      const record = {
        id,
        season,
        episode,
        cut: session.cut,
        key: session.key,
        timeline: session.timeline,
        identity: session.identity, sample:session.sample,
        fileIndex:session.file?.id??session.cache?.status().fileIndex,
        language: session.language,
        position: Math.min(position, session.duration),
        duration: session.duration,
        revision: db.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      const next = { ...db, progress: { ...db.progress, [key]: record }, revision: record.revision };
      if (Object.hasOwn(db.continueHidden ?? {}, id)) {
        next.continueHidden = { ...db.continueHidden };
        delete next.continueHidden[id];
      }
      save(next);
      return record.revision;
    },
  };
}
