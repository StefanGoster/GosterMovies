import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost } from '../server/main.mjs';
import { movies } from '../server/library.mjs';

test('redesigned PC assets, store registration, history and identity lookup work together', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'gm-ui-'));
  const host = await startHost({ directory, port: 0, config: {} });
  t.after(async () => { await host.close(); rmSync(directory, { recursive: true, force: true }); });
  const page = await fetch(host.origin);
  const cookie = page.headers.get('set-cookie').split(';')[0];
  const html = await page.text();
  assert.ok(html.includes('data-pc-host src="host.js"'));
  for (const id of ['playerDialog', 'tonightDialog', 'videoStoreScreen', 'detailInspo', 'detailPCLaunch', 'detailPCLink', 'syncNotice'])
    assert.ok(html.includes('id="' + id + '"'), 'Missing PC/UI control: ' + id);
  const assets = [...new Set([...html.matchAll(/<(?:script|link|img)\b[^>]*(?:src|href)="([^"#]+\.(?:js|css|svg))"/g)].map((m) => m[1]).concat('brand-gostbusters.svg'))];
  assert.ok(assets.includes('catalog.js') && assets.includes('video-store-3d.js') && assets.includes('video-store.css'));
  const responses = await Promise.all(assets.map(async (name) => [name, await fetch(host.origin + '/' + name, { headers: { cookie } })]));
  for (const [name, response] of responses) {
    assert.equal(response.status, 200, 'PC host must serve ' + name);
    assert.match(response.headers.get('content-type'), name.endsWith('.svg') ? /image\/svg\+xml/ : /text\/(?:javascript|css)/);
    await response.arrayBuffer();
  }
  const call = async (path, body) => {
    const response = await fetch(host.origin + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { cookie, Origin: host.origin, 'X-GosterMovies': '1', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: response.status, value: await response.json() };
  };
  const original = movies[0].id;
  assert.equal((await call('archive', { entries: [{ id: original, revision: 0, status: 'watched', watchlist: false, rating: 'liked', note: 'Synthetic original history' }] })).status, 200);
  const candidate = { id: 'imdb-tt0114709', imdbId: 'tt0114709', title: 'Toy Story', year: 1995, type: 'movie', poster: '', description: 'Synthetic catalog fixture', genres: ['Adventure'] };
  const registered = await call('catalog', { entries: [candidate] });
  assert.equal(registered.status, 200);
  assert.equal(registered.value.entries[0].id, candidate.id);
  const unchanged = await call('archive');
  assert.equal(unchanged.value.entries[original].value.status, 'watched');
  assert.equal(unchanged.value.entries[candidate.id], undefined, 'Registering metadata must not mark a title watched');
  const creative = await call('archive', { entries: [{ id: candidate.id, revision: 0, status: 'unmarked', watchlist: false, rating: null, inspo: true, inspoNote: 'Synthetic lighting reference', inspoTags: ['lighting'] }] });
  assert.equal(creative.status, 200);
  assert.equal(creative.value.entries[candidate.id].value.watchlist, false);
  assert.equal(creative.value.entries[candidate.id].value.inspo, true);
  assert.equal(creative.value.catalogAdditions[0].id, candidate.id);
  const discovery = await call('discover', { id: candidate.id });
  assert.equal(discovery.status, 200, 'Registered custom identity must reach the existing source resolver');
  assert.deepEqual(discovery.value.sources, [], 'No sources are configured for this isolated fixture');
  assert.equal((await call('discover', { id: candidate.id, imdb: 'tt9999999' })).status, 400);
  assert.equal((await call('discover', { id: 'imdb-tt9999999' })).status, 400);
  assert.equal((await call('archive')).value.entries[original].value.note, 'Synthetic original history');
});
