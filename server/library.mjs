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
const empty = Archive.blank(movies, false);
export const progressKey = (m) => [m.id, m.season, m.episode].join('/');
export class Conflict extends Error {
  status = 409;
}

export function library(directory) {
  mkdirSync(directory, { recursive: true });
  const path = join(directory, 'library.json');
  const fresh = { version: 1, revision: 0, entries: {}, progress: {}, appliedUpdates: [] };
  let db = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fresh;
  if (db.version !== 1 || !db.entries || !db.progress || !Number.isSafeInteger(db.revision))
    throw Error('Cannot open private library. Existing data retained.');
  function save(next) {
    const raw = JSON.stringify(next);
    writeFileSync(path + '.tmp', raw, { mode: 0o600, flush: true });
    renameSync(path + '.tmp', path);
    db = next;
  }
  function snapshot() {
    return { revision: db.revision, entries: db.entries, appliedUpdates: db.appliedUpdates };
  }
  function sync({ entries = [], appliedUpdates = [] }) {
    if (
      !Array.isArray(entries) ||
      !Array.isArray(appliedUpdates) ||
      appliedUpdates.some((x) => typeof x !== 'string' || !x.trim() || x.length > 256)
    )
      throw Error('Invalid saved list');
    const parsed = Archive.parse({ schema: 'stefan-film-archive', version: 2, entries }, movies);
    const next = {
      ...db,
      entries: { ...db.entries },
      appliedUpdates: [...new Set([...db.appliedUpdates, ...appliedUpdates])],
    };
    for (const { id, revision } of entries) {
      const prev = db.entries[id];
      if (isDeepStrictEqual(prev?.value ?? empty[id], parsed[id])) continue;
      if (revision !== (prev?.revision ?? 0))
        throw new Conflict(
          'A newer selection is saved on the PC. Export this tab before resolving the conflict.',
        );
      next.entries[id] = { value: parsed[id], revision: ++next.revision };
    }
    if (next.revision !== db.revision || next.appliedUpdates.length !== db.appliedUpdates.length) save(next);
    return snapshot();
  }
  return {
    sync,
    snapshot,
    importBackup(raw) {
      if (existsSync(path)) throw Error('Refusing to replace the existing library.');
      const archive = JSON.parse(raw),
        records = Archive.parse(archive, movies);
      const backup = join(
        directory,
        'before-import-' + createHash('sha256').update(raw).digest('hex') + '.json',
      );
      if (!existsSync(backup)) writeFileSync(backup, raw, { flag: 'wx', mode: 0o600, flush: true });
      if (readFileSync(backup, 'utf8') !== raw) throw Error('Backup verification failed');
      sync({
        entries: movies.map(({ id }) => ({ id, ...records[id], revision: 0 })),
        appliedUpdates: archive.appliedUpdates,
      });
      for (const { id } of movies)
        if (!isDeepStrictEqual(records[id], db.entries[id]?.value ?? empty[id]))
          throw Error('History verification failed');
      return Archive.counts(records);
    },
    progress(media) {
      return db.progress[progressKey(media)];
    },
    items() {
      return Object.values(db.progress).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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
        language: session.language,
        position: Math.min(position, session.duration),
        duration: session.duration,
        revision: db.revision + 1,
        updatedAt: new Date().toISOString(),
      };
      save({ ...db, progress: { ...db.progress, [key]: record }, revision: record.revision });
      return record.revision;
    },
  };
}
