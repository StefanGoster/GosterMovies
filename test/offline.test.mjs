import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import test from 'node:test';
import vm from 'node:vm';
import { prioritize } from '../server/broker.mjs';
import { startHost } from '../server/main.mjs';
import { Health } from '../server/health.mjs';
import { LIMITS, offlineLibrary } from '../server/offline.mjs';

const db = { catalog: () => [] };
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), Buffer.alloc(900, 7)]);
const shelf = (items = []) => ({ records: new Map(), status: () => ({ items }), evict: () => true });
const folder = (t) => {
  const path = mkdtempSync(join(tmpdir(), 'gm-offline-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
};

test('the offline list survives a restart, refuses unknown titles and keeps its films', async (t) => {
  const directory = folder(t), storage = shelf([{ id: 'insomnia-2002', complete: true, bytes: 9, total: 9, quality: '1080p' }]);
  let list = offlineLibrary(directory, join(directory, 'covers'), db);
  await assert.rejects(list.command({ action: 'add', id: 'no-such-film' }, { storage }), /Unknown title/);
  await list.command({ action: 'add', id: 'insomnia-2002' }, { storage });
  await list.command({ action: 'add', id: 'insomnia-2002' }, { storage });
  const view = await list.command({ action: 'add', id: 'breaking-bad-2008-series', season: 1, episode: 2 }, { storage });
  assert.deepEqual(view.items.map(({ id, complete }) => [id, complete]), [['insomnia-2002', true], ['breaking-bad-2008-series', false]]);
  list.close();
  list = offlineLibrary(directory, join(directory, 'covers'), db);
  assert.deepEqual(list.wanted().map((item) => item.limitBytes), [LIMITS.movie, LIMITS.episode]);
  assert.equal(list.keeps({ id: 'insomnia-2002', preparedAt: 5 }), true);
  assert.equal(list.keeps({ id: 'insomnia-2002' }), false, 'an ordinary partial copy is not protected');
  assert.equal(list.keeps({ id: 'breaking-bad-2008-series', season: 1, episode: 3, preparedAt: 5 }), false);
  await list.command({ action: 'pause' }, { storage });
  assert.deepEqual(list.wanted(), []);
  await list.command({ action: 'resume' }, { storage });
  await list.command({ action: 'remove', id: 'insomnia-2002' }, { storage });
  assert.equal(list.keeps({ id: 'insomnia-2002', preparedAt: 5 }), false);
  list.close();
});

test('a damaged offline list starts empty', async (t) => {
  const directory = folder(t);
  writeFileSync(join(directory, 'offline-v1.json'), '{"version":1,"titles":[{"id":"../../x"},{"id":7},');
  const list = offlineLibrary(directory, join(directory, 'covers'), db);
  assert.deepEqual((await list.command({}, { storage: shelf() })).items, []);
  list.close();
});

test('covers come only from the exact picture hosts and must be pictures', async (t) => {
  const directory = folder(t), asked = [];
  const list = offlineLibrary(directory, join(directory, 'covers'), db, {
    fetchImpl: async (url) => { asked.push(url); return new Response(url.includes('tt0000002') ? Buffer.from('<html>'.repeat(200)) : png); },
  });
  const good = 'https://images.metahub.space/poster/medium/tt0278504/img', page = 'https://images.metahub.space/poster/medium/tt0000002/img';
  await list.command({ action: 'covers', items: [
    { id: 'tt0278504', url: good }, { id: 'tt0000002', url: page }, { id: 'tt0000003', url: 'https://example.com/poster/medium/tt0000003/img' },
    { id: 'tt0000004', url: 'http://127.0.0.1:8080/' }, { id: '../escape', url: good },
  ] }, { storage: shelf() });
  for (let i = 0; i < 60 && !list.cover('tt0278504'); i++) await wait(10);
  await wait(30);
  assert.deepEqual(asked.sort(), [page, good].sort());
  assert.equal(list.cover('tt0278504').type, 'image/png');
  for (const id of ['tt0000002', 'tt0000003', '../escape', '..\\x', '']) assert.equal(list.cover(id), null);
  list.close();
});

test('a film above its share of the disk is never chosen for the offline list', () => {
  const rows = [{ key: 'big', quality: '1080p', sizeHint: 9 * 1024 ** 3 }, { key: 'small', quality: '1080p', sizeHint: 2 * 1024 ** 3 }, { key: 'unknown', quality: '1080p' }]
    .map((row) => ({ name: row.key, seeders: 50, ...row }));
  const health = new Health(), keys = (limitBytes) => prioritize(rows, { quality: '1080p', limitBytes, capabilities: {} }, health, null, new Set(), 16).map((c) => c.key).sort();
  assert.deepEqual(keys(LIMITS.movie), ['small', 'unknown']);
  assert.deepEqual(keys(0), ['big', 'small', 'unknown']);
});

test('private scenery and covers are served by exact name only, and 3D needs no other site', async (t) => {
  const directory = folder(t);
  mkdirSync(join(directory, 'lot'));
  writeFileSync(join(directory, 'lot', 'road.webp'), png);
  writeFileSync(join(directory, 'lot', 'notes.txt'), 'private');
  const host = await startHost({ port: 0, directory, config: { sources: [] }, testing: {} });
  t.after(() => host.close());
  const page = await (await fetch(host.origin)).text(), cookie = (await fetch(host.origin)).headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const get = (path) => fetch(host.origin + path, { headers: { cookie } });
  assert.match(page, /cabin\.js/);
  assert.deepEqual(await (await get('/lot/')).json(), ['road.webp']);
  assert.equal((await get('/lot/road.webp')).status, 200);
  for (const path of ['/lot/notes.txt', '/lot/..%2Fconfig.json', '/lot/missing.webp', '/covers/tt0278504', '/covers/..%2F..%2Fconfig.json']) assert.equal((await get(path)).status, 404, path);
  for (const path of ['/vendor/three.module.js', '/vendor/three.core.min.js', '/cabin.js', '/survival.js', '/store-news.js', '/offline.js', '/offline.css', '/store-models.js']) assert.equal((await get(path)).status, 200, path);
});

// --- The cabin ------------------------------------------------------------
function page(files) {
  const window = {}, context = vm.createContext({ window, addEventListener() {}, document: { querySelector: () => null }, localStorage: { getItem: () => null, setItem() {} }, console });
  for (const file of files) vm.runInContext(readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8'), context);
  return window;
}
test('every question in the cabin has one safe answer, a plain fact and a topic in the guide', () => {
  const { GosterCabin: cabin, GosterSurvival: guide } = page(['survival.js', 'cabin.js']);
  const topics = new Set(guide.TOPICS.map((topic) => topic.id ?? topic[0]));
  assert.equal(cabin.EVENTS.length, 9);
  for (const event of cabin.EVENTS) {
    assert.ok(topics.has(event.topic), event.topic);
    assert.ok(event.fact.length > 40);
    assert.equal(event.answers.length, 3);
    assert.ok((event.answers[0][2].health ?? 0) >= 0, 'the right answer never hurts: ' + event.text);
    const cost = ([, , change]) => Object.values(change).reduce((sum, value) => sum + value, 0);
    for (const wrong of event.answers.slice(1)) assert.ok(cost(wrong) < cost(event.answers[0]), wrong[0]);
  }
});
test('a careful run in the cabin goes well, and doing nothing useful does not', () => {
  const { GosterCabin: { rules, EVENTS, ITEMS, ACTS } } = page(['survival.js', 'cabin.js']);
  const play = (packed, answer, plan) => {
    const state = rules.begin(new Set(packed));
    for (state.turn = 0; state.turn < 9 && state.health > 0; state.turn++) {
      state.done = new Set();
      rules.apply(state, EVENTS[state.turn].answers[answer][2]);
      state.answers.push({ right: answer === 0 });
      for (let i = 0; i < 2; i++) rules.act(state, plan(state).find((name) => !rules.blocked(state, name)));
      rules.pass(state);
    }
    return rules.judge(state, true);
  };
  const best = play(['water', 'cans', 'opener', 'crank', 'aid', 'bags', 'alarm', 'bank'], 0, (s) => [...(s.water < 6 ? ['boil'] : []), ...(s.warmth < 60 ? ['stove'] : []), ...(s.wood < 2 ? ['axe'] : []), ...(s.food < 4 ? ['line'] : []), 'tape', 'bunk', 'radio']);
  const worst = play(['heater', 'grill', 'pizza', 'tv', 'tapes', 'cash', 'bank', 'light'], 1, () => ['radio', 'tape', 'bunk', ...Object.keys(ACTS)]);
  assert.ok(best.lived && best.score >= 88, String(best.score));
  assert.ok(worst.score < 45, String(worst.score));
  assert.ok(Object.keys(ITEMS).length >= 16);
});
test('the news on the shop television says it is a story and gives sound advice', () => {
  const source = readFileSync(new URL('../dist/store-news.js', import.meta.url), 'utf8');
  assert.match(source, /Not a real alert/);
  assert.doesNotMatch(source, /Emergency Alert System|\bEAS\b|853|960/);
});
