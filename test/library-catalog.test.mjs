import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { library, movies } from '../server/library.mjs';

const title = (number = 1) => ({
  id: 'imdb-tt999000' + number, imdbId: 'tt999000' + number,
  title: 'Synthetic catalog title ' + number, year: 2020, type: 'movie',
  poster: 'https://example.com/poster.jpg', description: 'Synthetic metadata.',
  genres: ['Adventure'], runtimeMinutes: 97,
});
const value = { status: 'watched', rating: 'liked', watchlist: true, note: 'Existing viewing note' };
const inspiration = { inspo: true, inspoNote: 'Synthetic lighting note', inspoTags: ['lighting', 'reel'] };
function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'gm-catalog-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, db: library(dir), path: join(dir, 'library.json') };
}

test('registration is durable, isolated, idempotent, and changes no viewing entries', (t) => {
  const { db, dir, path } = setup(t);
  assert.equal(existsSync(path), false);
  assert.deepEqual(db.catalog(), []);
  const count = movies.length;
  db.sync({ entries: [{ id: movies[0].id, ...value, ...inspiration, revision: 0 }] });
  const history = db.snapshot().entries;
  const registered = db.registerCatalog([title()]);
  assert.equal(registered.length, 1);
  assert.deepEqual(db.snapshot().entries, history);
  assert.equal(movies.length, count);
  const raw = readFileSync(path, 'utf8');
  db.registerCatalog([title()]);
  assert.equal(readFileSync(path, 'utf8'), raw);
  registered[0].title = 'External mutation';
  const snapshot = db.snapshot();
  snapshot.catalogAdditions[0].title = 'Another mutation';
  snapshot.entries[movies[0].id].value.status = 'unmarked';
  assert.equal(db.catalog()[0].title, title().title);
  assert.deepEqual(library(dir).snapshot().entries, history);
  assert.deepEqual(library(dir).catalog(), db.catalog());
});

test('known custom titles sync and survive restart without resetting original history', (t) => {
  const { db, dir } = setup(t);
  db.sync({ entries: [{ id: movies[0].id, ...value, revision: 0 }] });
  const before = db.snapshot().entries[movies[0].id];
  db.registerCatalog([title()]);
  db.sync({ entries: [{ id: title().id, ...value, ...inspiration, revision: 0 }] });
  const result = library(dir).snapshot();
  assert.deepEqual(result.entries[movies[0].id], before);
  assert.deepEqual(result.entries[title().id].value, { ...value, ...inspiration });
  assert.deepEqual(result.catalogAdditions, db.catalog());
});

test('invalid registration and identity changes are atomic and retain exact saved bytes', (t) => {
  const { db, path } = setup(t);
  db.registerCatalog([title()]);
  const raw = readFileSync(path, 'utf8');
  const invalid = [
    [{ ...title(), id: 'different-id' }],
    [{ ...title(), title: 'Changed identity' }],
    [{ ...title(), year: 2021 }],
    [{ ...title(), type: 'series' }],
    [title(2), { ...title(3), poster: 'javascript:alert(1)' }],
    [title(2), title(2)],
    [{ ...title(2), runtimeMinutes: 0 }],
  ];
  for (const entries of invalid) {
    assert.throws(() => db.registerCatalog(entries));
    assert.equal(readFileSync(path, 'utf8'), raw);
  }
  assert.throws(() => db.sync({ entries: [{ id: title(2).id, ...value, revision: 0 }] }));
  assert.equal(readFileSync(path, 'utf8'), raw);
});

test('an old client omitting creative fields cannot erase them or cause a false no-op conflict', (t) => {
  const { db } = setup(t);
  const id = movies[0].id;
  db.sync({ entries: [{ id, ...value, revision: 0 }] });
  const first = db.snapshot().entries[id].revision;
  db.sync({ entries: [{ id, ...value, ...inspiration, revision: first }] });
  const current = db.snapshot();
  db.sync({ entries: [{ id, ...value, revision: first }] });
  assert.deepEqual(db.snapshot(), current);
  assert.throws(() => db.sync({ entries: [{ id, ...value, status: 'possible', revision: first }] }), { status: 409 });
  db.sync({ entries: [{ id, ...value, status: 'possible', revision: current.entries[id].revision }] });
  assert.deepEqual(db.snapshot().entries[id].value, { ...value, ...inspiration, status: 'possible' });
  const revision = db.snapshot().entries[id].revision;
  db.sync({ entries: [{ id, ...value, inspo: false, inspoNote: '', inspoTags: [], revision }] });
  assert.equal(db.snapshot().entries[id].value.inspo, false);
  assert.equal(db.snapshot().entries[id].value.inspoNote, '');
});

test('a multi-title revision conflict commits none of the requested changes', (t) => {
  const { db, path } = setup(t);
  db.sync({ entries: [{ id: movies[0].id, ...value, revision: 0 }] });
  const raw = readFileSync(path, 'utf8');
  assert.throws(() => db.sync({ entries: [
    { id: movies[1].id, ...value, revision: 0 },
    { id: movies[0].id, ...value, status: 'unwatched', revision: 0 },
  ] }), { status: 409 });
  assert.equal(readFileSync(path, 'utf8'), raw);
});

test('old libraries load without a migration write and malformed custom metadata is retained untouched', (t) => {
  const { dir, path } = setup(t);
  const old = JSON.stringify({ version: 1, revision: 1, entries: { [movies[0].id]: { value, revision: 1 } }, progress: {}, appliedUpdates: [] }, null, 2);
  writeFileSync(path, old);
  assert.deepEqual(library(dir).snapshot().entries[movies[0].id].value, value);
  assert.equal(readFileSync(path, 'utf8'), old);
  const invalid = JSON.stringify({ ...JSON.parse(old), catalogAdditions: [{ ...title(), imdbId: 'invalid' }] });
  writeFileSync(path, invalid);
  assert.throws(() => library(dir), /Existing data retained/);
  assert.equal(readFileSync(path, 'utf8'), invalid);
});

test('a backup with custom catalog and Inspiration is preserved byte-exact before import', (t) => {
  const { db, dir } = setup(t);
  const raw = JSON.stringify({ schema: 'stefan-film-archive', version: 2,
    catalogAdditions: [title()], appliedUpdates: ['synthetic-update'],
    entries: [{ id: title().id, ...value, ...inspiration }],
  }, null, 2);
  const counts = db.importBackup(raw);
  assert.equal(counts.watched, 1);
  assert.equal(counts.watchlist, 1);
  assert.deepEqual(db.snapshot().entries[title().id].value, { ...value, ...inspiration });
  const backup = readdirSync(dir).find((name) => name.startsWith('before-import-'));
  assert.equal(readFileSync(join(dir, backup), 'utf8'), raw);
  assert.deepEqual(library(dir).catalog(), db.catalog());
  assert.throws(() => db.importBackup(raw));
});

test('store picks add flags to current PC state and validate new IDs before a single write', (t) => {
  const { db, dir, path } = setup(t);
  const id = movies.find(m => (m.type || 'movie') === 'movie' && m.year === 1999).id;
  const original = { ...value, watchlist: false, ...inspiration, inspo: false };
  db.sync({ entries: [{ id, ...original, revision: 0 }] });
  for (const field of ['watchlist', 'inspo']) {
    const input = { id, field, status: 'unmarked', note: 'ignored' };
    assert.deepEqual(db.savePick(input), { saved: true, id, field });
    const raw = readFileSync(path);
    db.savePick(input);
    assert.deepEqual(readFileSync(path), raw);
  }
  assert.deepEqual(library(dir).snapshot().entries[id].value, { ...value, ...inspiration });
  const added = { ...title(), year: 1999 };
  const pick = { id: added.id, title: added, field: 'inspo' };
  for (const invalid of [{ ...pick, field:'status' }, { ...pick, id: 'bad' }, { ...pick, title: title() }])
    assert.throws(() => db.savePick(invalid));
  assert.equal(db.catalog().length, 0);
  db.savePick(pick);
  const copy = library(dir);
  assert.equal(copy.catalog()[0].id, added.id);
  assert.equal(copy.snapshot().entries[added.id].value.inspo, true);
});

test('Watched only dismisses older progress and preserves a later rewatch across other edits', t => {
  const { db, dir } = setup(t);
  const media = { id: movies[0].id };
  const session = { duration: 110, language: 'eng' };
  const first = db.remember(media, session, 23, 0);
  const saved = structuredClone(db.progress(media));
  let entry = db.sync({ entries: [{ ...media, ...value, ...inspiration, revision: 0 }] }).entries[media.id];
  assert.ok(entry.watchedRevision > first);
  assert.deepEqual(db.progress(media), saved);
  const rewatch = db.remember(media, session, 44, first);
  const edited = db.sync({ entries: [
    { ...media, ...entry.value, watchlist: false, revision: entry.revision },
  ] }).entries[media.id];
  assert.equal(edited.watchedRevision, entry.watchedRevision);
  assert.ok(edited.watchedRevision < rewatch && rewatch < edited.revision);
  const reopened = library(dir);
  assert.deepEqual(reopened.snapshot().entries[media.id], edited);
  assert.equal(reopened.progress(media).position, 44);
  entry = reopened.sync({ entries: [
    { ...media, ...edited.value, status: 'possible', revision: edited.revision },
  ] }).entries[media.id];
  assert.equal(entry.watchedRevision, undefined);
  assert.equal(entry.value.inspoNote, inspiration.inspoNote);
  assert.equal(entry.value.note, value.note);
  assert.equal(entry.value.rating, value.rating);
});

test('Continue Watching removal is reversible, durable and independent of history and playback', t => {
  const { db, dir } = setup(t);
  const id = movies[0].id;
  const media = { id };
  const session = { duration: 110, language: 'eng', key: 'fixture-key', timeline: { offset: 1 } };
  const revision = db.remember(media, session, 19, 0);
  db.sync({ entries: [{ id, ...value, ...inspiration, revision: 0 }] });
  const before = JSON.parse(JSON.stringify(db.items())), history = db.snapshot().entries;
  db.setContinueHidden({ id, revision, hidden: true });
  const once = db.snapshot().revision;
  db.setContinueHidden({ id, revision, hidden: true });
  assert.equal(db.snapshot().revision, once);
  const reopened = library(dir);
  assert.deepEqual(reopened.snapshot().entries, history);
  assert.deepEqual(reopened.items(), before);
  assert.equal(reopened.items({ shelf: true })[0].hiddenFromContinue, true);
  reopened.setContinueHidden({ id, revision, hidden: false });
  assert.deepEqual(reopened.items({ shelf: true }), before);
  reopened.setContinueHidden({ id, revision, hidden: true });
  reopened.remember(media, session, 23, revision);
  assert.equal(reopened.items({ shelf: true })[0].hiddenFromContinue, undefined);
  assert.throws(() => reopened.setContinueHidden({ id, revision, hidden: true }), { status: 409 });
  assert.throws(() => reopened.setContinueHidden({ id, revision, hidden: 'yes' }));
  assert.deepEqual(reopened.snapshot().entries, history);
});

test('Continue Watching follows the newest unfinished episode without hiding or deleting older playheads', t => {
  const { db } = setup(t);
  const id = movies.find(m => m.type === 'series').id;
  const session = { duration: 45 };
  const first = { id, season: 1, episode: 1 }, second = { ...first, episode: 2 };
  const a = db.remember(first, session, 7, 0), b = db.remember(second, session, 18, 0);
  assert.throws(() => db.setContinueHidden({ id, revision: a, hidden: true }), { status: 409 });
  db.setContinueHidden({ id, revision: b, hidden: true });
  assert.equal(db.items({ shelf: true }).find(p => p.revision === b).hiddenFromContinue, true);
  db.remember(first, session, 13, a);
  assert.equal(db.items({ shelf: true }).some(p => p.hiddenFromContinue), false);
  assert.equal(db.progress(second).position, 18);
});
