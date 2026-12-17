import test from 'node:test';
import assert from 'node:assert/strict';
import { rutorStreams } from '../server/rutor.mjs';

const movie = { type: 'movie', title: 'Sun & Moon', year: 1999, imdb: 'tt0000001' };
const hash = 'A'.repeat(40);
const heading = 'Луна / Sun &amp; Moon (1999) BDRip 1080p | Rus, Eng';
function row(title = heading, id = hash) {
  return (
    '<tr class="gai"><td>date</td><td colspan="2">' +
    '<a class="downgif" href="https://example.invalid/file"><img /></a>' +
    '<a href="magnet:?xt=urn:btih:' +
    id +
    '&amp;dn=ignored&amp;tr=https://example.invalid/foo"><img /></a>' +
    '<a href="/torrent/100/sample">' +
    title +
    '</a></td>' +
    '<td><span class="green"><img alt="S" />&nbsp;23</span></td></tr>'
  );
}
function html(body, headers = {}) {
  return new Response(body, { headers: { 'content-type': 'text/html; charset=UTF-8', ...headers } });
}

test('one anonymous fixed-host query returns only distinct verified hashes and descriptive hints', async (t) => {
  const page =
    row() +
    row(heading, hash.toLowerCase()) +
    row('Sun &amp; Moon (1999) 720p', 'b'.repeat(40)) +
    row('Sun &amp; Moon (1999) 2160p | 4K', 'c'.repeat(40));
  const fetch = t.mock.method(globalThis, 'fetch', async () => html(page));
  const report = {};
  const results = await rutorStreams(movie, undefined, report);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.href, 'https://rutor.info/search/Sun%20%26%20Moon%201999');
  assert.equal(options.redirect, 'error');
  assert.equal(options.credentials, 'omit');
  assert.deepEqual(options.headers, { Accept: 'text/html' });
  assert.ok(options.signal instanceof AbortSignal);
  assert.deepEqual(report, { http: 200, received: 4 });
  assert.equal(results.length, 3);
  assert.deepEqual(results[0], {
    infoHash: hash.toLowerCase(),
    title: 'Луна / Sun & Moon (1999) BDRip 1080p | Rus, Eng\n👤 23 ⚙️ RuTor',
  });
  assert.doesNotMatch(JSON.stringify(results), /example|magnet|ignored/);
});

test('no keyword requests for series, invalid catalog data or cancelled lookups', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => html(row()));
  for (const change of [
    { type: 'series', season: 1, episode: 2 },
    { episode: 2 },
    { year: null },
    { imdb: 'somewhere' },
    { title: '' },
    { title: '../path' },
    { title: 'a'.repeat(151) },
  ])
    assert.deepEqual(await rutorStreams({ ...movie, ...change }), []);
  await assert.rejects(rutorStreams(movie, AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('titles, editions and hash evidence cannot be borrowed from nearby results', async (t) => {
  const page = [
    row('Sun and Moon II (1999) 1080p'),
    row('Moon (1999) 1080p'),
    row('Sun and Moon 1080p'),
    row('Sun and Moon (2004) 1080p'),
    row('Sun and Moon (1999) trailer 1080p'),
    row('Sun and Moon (1999) S01E01 1080p'),
    row('Sun and Moon (1999) tt0000002 1080p'),
    row('Sun and Moon (1999) 1080p / Other'),
    row('Sun and Moon (1999) 1080p + 720p'),
    row('Sun and Moon (1999) 480p'),
    row('Sun and Moon (1999) (2004) 1080p'),
    row('Other / Sun and Moon (1999) 1080p'),
    row(heading, 'short'),
    row(heading, hash + '&amp;xt=urn:btih:' + 'b'.repeat(40)),
    row().replace('magnet:', 'https://example.invalid/'),
    row().replace('/torrent/', '//example.invalid/'),
    row().replace('<a href="/torrent/', '</td><td><a href="/torrent/'),
    row().replace('Sun', '<em>Sun</em>'),
    row().replace('Eng</a>', 'Eng<em>ignored</em></a>'),
    row().replace('gai', 'ad'),
    row().replace('</tr>', ''),
  ].join('');
  t.mock.method(globalThis, 'fetch', async () => html(page));
  assert.deepEqual(await rutorStreams(movie), []);
});

test('conflicting labels for a shared hash cannot identify a single release', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => html(row() + row('Sun and Moon (1999) 720p')));
  assert.deepEqual(await rutorStreams(movie), []);
});

test('bounded metadata fetch and parser fail closed on unavailable, oversized or invalid responses', async (t) => {
  const replies = [
    [() => new Response('', { status: 403 }), 'HTTP'],
    [() => new Response('', { status: 302 }), 'HTTP'],
    [() => Response.json({}), 'SCHEMA'],
    [() => html(Uint8Array.of(255)), 'SCHEMA'],
    [() => html(row(), { 'content-length': '300000' }), 'SIZE'],
    [() => html(row() + 'x'.repeat(270000)), 'SIZE'],
    [
      () => {
        throw Error('Offline');
      },
      'NETWORK',
    ],
  ];
  const fetch = t.mock.method(globalThis, 'fetch');
  for (const [reply, failure] of replies) {
    fetch.mock.mockImplementation(reply);
    const report = {};
    assert.deepEqual(await rutorStreams(movie, null, report), []);
    assert.equal(report.failure, failure);
  }
  fetch.mock.mockImplementation(() => html(row('Other (1999) 1080p').repeat(64) + row()));
  assert.deepEqual(await rutorStreams(movie), []);
  fetch.mock.mockImplementation(() =>
    html(Array.from({ length: 25 }, (_, i) => row(heading, i.toString(16).padStart(40, '0'))).join('')),
  );
  assert.equal((await rutorStreams(movie)).length, 20);
});

test('aborting the active provider request propagates caller cancellation', async (t) => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async (_url, opts) => {
    controller.abort();
    opts.signal.throwIfAborted();
  });
  await assert.rejects(rutorStreams(movie, controller.signal), { name: 'AbortError' });
});
