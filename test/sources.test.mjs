import test from 'node:test';
import assert from 'node:assert/strict';
import { movies } from '../server/library.mjs';
import ids from '../server/ids.json' with { type: 'json' };
import { combineMovies, discover, lookup, selectFile, trackerOptions, withBackups } from '../server/sources.mjs';

const movie = lookup({ id: 'insomnia-2002' });
const series = lookup({ id: 'breaking-bad-2008-series', season: 1, episode: 2 });
const addon = { name: 'Archive', baseUrl: 'https://addon.example/mine/manifest.json' };
const hash = 'a'.repeat(40);
const file = (path, id = 1) => ({ path, id, length: 100 * id });

test('every stable ID has a distinct IMDb match and resolves its canonical filename', () => {
  assert.equal(Object.keys(ids).length, movies.length);
  assert.equal(new Set(Object.values(ids)).size, movies.length);
  for (const item of movies) {
    const tv = item.type === 'series';
    const media = lookup({ ...item, ...(tv && { season: 1, episode: 2 }) });
    const expected = file(item.title + ' (' + item.year + ')' + (tv ? '.S01E02' : '') + '.1080p.mkv');
    assert.equal(selectFile(media, {}, [expected]), expected);
  }
  assert.equal(movie.imdb, 'tt0278504');
  assert.notEqual(lookup({ id: 'insomnia-1997' }).imdb, movie.imdb);
  assert.equal(series.imdb, 'tt0903747');
});

test('catalog entries that carry an IMDb identity agree with the identity list and name their artwork by it', () => {
  const carried = movies.filter((item) => item.imdbId);
  assert.ok(carried.length);
  for (const item of carried) {
    assert.equal(item.imdbId, ids[item.id]);
    assert.equal(item.poster, 'https://images.metahub.space/poster/small/' + item.imdbId + '/img');
    assert.equal(item.posterSource, 'https://v3-cinemeta.strem.io/meta/' + item.type + '/' + item.imdbId + '.json');
    assert.ok(item.description && item.cast.length && item.recognition.length === 3);
  }
});

test('reject invented IDs, remakes and missing or malformed episodes', () => {
  for (const invalid of [
    { id: '__proto__' },
    { ...movie, year: 1997 },
    { ...movie, type: 'series' },
    { ...movie, episode: 1 },
    { ...movie, imdb: series.imdb },
    { id: series.id },
    { ...series, season: -1 },
    { ...series, episode: '2' },
    { ...series, episode: 0 },
  ]) {
    assert.throws(() => lookup(invalid));
  }
});

test('do not infer the movie from folder, sample, wrong year or unverified index', () => {
  const expected = file('Test/Insomnia.2002.1080p.mkv', 2);
  const others = [
    'Insomnia.1997.1080p.mkv',
    'Insomnia (2002)/Other.Title.mkv',
    'Insomnia.2002.1080p.sample.mkv',
    'Insomnia.2002.trailer.mp4',
    'Insomnia.2002.mkv.exe',
    'Insomnia.2002.S01E02.mkv',
    'Insomnia.2002.tt0903747.mkv',
    'Insomnia.2002.extended.mkv',
  ].map((p, i) => file(p, i + 3));
  assert.equal(selectFile(movie, { fileIdx: 0 }, [...others, expected]), expected);
  assert.throws(() => selectFile(movie, {}, others));
  assert.throws(() => selectFile(movie, {}, [expected, { ...expected, id: 3 }]));
  assert.equal(selectFile(movie, { cut: 'extended' }, others), others.at(-1));
});

test('select exact episode in TorrServer order despite larger files and wrong Stremio index', () => {
  const expected = file('Test/Breaking.Bad.S01E02.1080p.mkv', 2);
  const list = [
    file('Test/Breaking.Bad.S01E01.1080p.mkv'),
    expected,
    file('Test/Breaking.Bad.S01E20.1080p.mkv', 3),
    file('Test/Breaking.Bad.S02E02.1080p.mkv', 4),
  ];
  assert.equal(selectFile(series, {}, list), expected);
  assert.equal(selectFile(series, { fileIdx: 0 }, list), expected);
  for (const name of [
    'Breaking Bad (2008)/Season 1/S01E02.mp4',
    'Breaking Bad 1x02.1080p.mkv',
    'Breaking.Bad.2008.Season.1.Episode.2.webm',
    'Breaking Bad/Season 1/S01E02.mp4',
    'Breaking.Bad.S01E02.x264.mkv',
  ]) {
    assert.equal(selectFile(series, {}, [file(name)]).path, name);
  }
  for (const name of [
    'Breaking.Bad.2011.S01E02',
    'Breaking.Bad.S01E02E03',
    'Breaking.Bad.S01E02-03',
    'Breaking.Bad.S01E02-E03',
    'Breaking.Bad.S01E02+S01E03',
    'S01E02',
    'Other.Show.S01E02',
    'Breaking.Bad.S01E02/Other.Show.S01E02',
    'Breaking.Bad/Season.2/S01E02',
    'Breaking.Bad.S01E02.Sample',
    'Breaking.Bad.Season.1',
  ]) {
    assert.throws(() => selectFile(series, {}, [file(name + '.mkv')]), name);
  }
});

test('host entries require explicit title, episode and loopback origin', async () => {
  const local = 'http://127.0.0.1:8432';
  const url = local + '/fixture.mp4';
  const sources = [
    { id: series.id, url },
    { ...series, url, episode: 3 },
    { ...series, url: 'http://127.0.0.1:8888/movie.mp4' },
    { ...series, url: 'http://host.example/m' },
    { ...series, url },
    { ...series, url },
    { ...series, infoHash: hash },
  ];
  assert.equal((await discover(series, { sources })).length, 1);
  const available = await discover(series, { sources, localOrigins: [local] });
  assert.equal(available.length, 2);
  assert.equal(available[0].url, url);
  assert.equal(available[1].infoHash, hash);
  assert.deepEqual(await discover(movie, { sources, localOrigins: [local] }), []);
});

test('Stremio uses exact series requests and returns ranked, redacted, unique candidates', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      streams: [
        { infoHash: hash, name: 'Archive 1080p', title: 'Breaking.Bad.S01E02.mkv', fileIdx: 0 },
        { infoHash: hash.toUpperCase(), title: 'duplicate' },
        {
          infoHash: 'b'.repeat(40),
          description: '2160p BluRay REMUX English / secretUrl',
          sources: ['tracker:udp://other.example'],
        },
        { infoHash: 'c'.repeat(40), title: "Director's Cut 4K" },
        { infoHash: 'd'.repeat(40), title: 'Breaking.Bad.S01E03.2160p.mkv' },
        { infoHash: 'e'.repeat(40), name: '720p' },
        { infoHash: '0'.repeat(40), name: '480p' },
        { infoHash: 'f'.repeat(40), fileIdx: -1 },
        { infoHash: 'not-a-hash' },
        { infoHash: hash, url: 'https://host.example' },
        null,
        { externalUrl: 'https://unknown.example' },
      ],
    }),
  );
  const rows = await discover(series, { addons: [addon] });
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.href, 'https://addon.example/mine/stream/series/tt0903747:1:2.json');
  assert.equal(options.redirect, 'error');
  assert.equal(rows.length, 4);
  assert.equal(rows[0].provider, 'Archive');
  assert.equal(rows[0].quality, '4k');
  assert.doesNotMatch(rows[0].label, /secretUrl|other\.example/);
  assert.ok(!('sources' in rows[0]));
  assert.equal(rows[1].fileIdx, 0);
  assert.equal(rows[2].quality, '720p');
  assert.equal(rows[3].manual, true);
  assert.equal(rows[3].cut, 'directors cut');
  assert.equal(new Set(rows.map((row) => row.key)).size, 4);
});

test('direct addon URLs need independently matched media and an explicit exact HTTPS host', async (t) => {
  const valid = {
    url: 'https://video.example/movie',
    behaviorHints: { filename: 'Insomnia.2002.1080p.mp4' },
  };
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      streams: [
        valid,
        { ...valid, url: 'https://video.example.evil.test/file' },
        { ...valid, url: 'https://user:pwd@video.example/movie' },
        { ...valid, url: 'https://video.example:4443/file' },
        { ...valid, url: 'http://127.0.0.1:8888/file' },
        { ...valid, url: 'file:///movie' },
        { ...valid, url: 'https://video.example/Insomnia.1997.mp4' },
        {
          ...valid,
          url: 'https://video.example/other',
          behaviorHints: { filename: 'Insomnia.1997.1080p.mkv' },
        },
        { url: 'https://video.example/unidentified', name: '4K' },
      ],
    }),
  );
  assert.deepEqual(await discover(movie, { addons: [addon] }), []);
  const rows = await discover(movie, {
    addons: [{ ...addon, directHosts: ['video.example'] }],
    localOrigins: ['http://127.0.0.1:8888'],
  });
  assert.equal(fetch.mock.calls[0].arguments[0].pathname, '/mine/stream/movie/tt0278504.json');
  assert.deepEqual(
    rows.map((row) => row.url),
    [valid.url],
  );
});

test('independent adapters retain distinct alternatives, deduplicate identical hashes and reject remake hints', async (t) => {
  const secondary = { name: 'Secondary', baseUrl: 'https://second.example' };
  t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json({
      streams: [
        { infoHash: hash, name: '1080p' },
        { infoHash: '9'.repeat(40), title: 'Insomnia.1997.4k' },
        ...(url.host === 'second.example'
          ? [
              {
                infoHash: 'b'.repeat(40),
                name: '1080p',
                behaviorHints: { filename: 'Insomnia.2002.1080p.mkv' },
              },
            ]
          : []),
      ],
    }),
  );
  const rows = await discover(movie, { addons: [addon, secondary] });
  assert.deepEqual(
    rows.map((row) => row.provider),
    ['Secondary', 'Archive'],
  );
  assert.equal(rows[1].infoHash, hash);
});

test('failed, oversized and untrusted adapters cannot block independent sources', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.hostname === 'error.example') throw Error('offline');
    if (url.hostname === 'size.example')
      return Response.json({ streams: [{ infoHash: hash }], padding: 'x'.repeat(600000) });
    return new Response('invalid JSON');
  });
  const config = {
    sources: [{ id: movie.id, infoHash: '1'.repeat(40) }],
    addons: [
      'https://error.example',
      'https://size.example',
      'https://invalid.example',
      'https://localhost',
      'https://127.0.0.1',
      'http://evil.example',
    ].map((baseUrl) => ({ baseUrl })),
  };
  assert.equal((await discover(movie, config)).length, 1);
  assert.equal(fetch.mock.calls.length, 3);
  await assert.rejects(discover(movie, config, AbortSignal.abort()), { name: 'AbortError' });
});

const stock = { addons: [{ name: 'Torrentio', baseUrl: 'https://torrentio.strem.fun/manifest.json' }] };
const release = {
  infoHash: hash,
  name: 'Torrentio\n1080p',
  title: 'Бессонница / Insomnia (2002) BluRay Rus Eng\n👤 21 💾 7.13 GB ⚙️ Rutracker\n🇷🇺 / 🇬🇧',
};

test('RuTracker uses one provider-filtered request and verifies the reported origin before merging', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      streams: [
        release,
        { ...release, infoHash: hash.toUpperCase() },
        { ...release, infoHash: 'b'.repeat(40), title: 'Insomnia.2002.rutracker.org\n👤 64 ⚙️ RuTor' },
        { ...release, infoHash: 'c'.repeat(40), title: release.title.replace('2002', '1997') },
        { ...release, infoHash: 'd'.repeat(40), title: release.title + '\n👤 55 ⚙️ Other' },
        { ...release, infoHash: 'e'.repeat(40), title: 'Insomnia (2002) RuTracker' },
        { ...release, infoHash: 'f'.repeat(40), name: 'Torrentio\n480p' },
        { ...release, infoHash: undefined, url: 'https://example.invalid/Insomnia.2002.mp4' },
      ],
    }),
  );
  const reports = [];
  const rows = await trackerOptions(movie, stock, undefined, (v) => reports.push(v));
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url.href, 'https://torrentio.strem.fun/providers=rutracker/stream/movie/tt0278504.json');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.deepEqual(options.headers, { Accept: 'application/json' });
  assert.ok(options.signal instanceof AbortSignal);
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert.equal(row.provider, 'Torrentio');
  assert.equal(row.indexer, 'RuTracker');
  assert.equal(row.seedHint, 21);
  assert.equal(row.quality, '1080p');
  assert.ok(row.english && row.russian);
  assert.match(row.label, /RuTracker/);
  assert.doesNotMatch(row.label, /Insomnia|Бессонница/);
  assert.equal(reports[0].accepted, 1);
  assert.equal(reports[0].rejected, 6);
  assert.equal(reports[0].duplicates, 1);
  assert.doesNotMatch(JSON.stringify(reports), /Insomnia|https:|[a-f\d]{40}/);
  const primary = await discover(movie, stock);
  assert.equal(combineMovies(primary, rows).length, primary.length);
  assert.equal(primary.find((v) => v.transferKey === row.transferKey).key, row.key);
});

test('RuTracker requires an exact episode and still verifies the selected torrent file independently', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      streams: [2, 3].map((n) => ({
        name: 'Torrentio\n720p',
        infoHash: String(n).repeat(40),
        title: 'Breaking.Bad.S01E0' + n + '\n👤 8 ⚙ RuTracker',
      })),
    }),
  );
  const rows = await trackerOptions(series, stock);
  assert.equal(
    fetch.mock.calls[0].arguments[0].href,
    'https://torrentio.strem.fun/providers=rutracker/stream/series/tt0903747:1:2.json',
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].quality, '720p');
  const wrong = file('Breaking.Bad.S01E03.720p.mkv');
  const correct = file('Breaking.Bad.S01E02.720p.mkv', 2);
  assert.throws(() => selectFile(series, rows[0], [wrong]));
  assert.equal(selectFile(series, rows[0], [wrong, correct]), correct);
});

test('focused search never rewrites custom, account-bound or unconfigured feeds', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ streams: [release] }));
  for (const baseUrl of [
    'https://torrentio.strem.fun.invalid/manifest.json',
    'https://account@torrentio.strem.fun/manifest.json',
    'https://torrentio.strem.fun/private/manifest.json',
    'https://torrentio.strem.fun/providers=yts/manifest.json',
    'https://torrentio.strem.fun/manifest.json?private=1',
    'http://torrentio.strem.fun/manifest.json',
  ])
    assert.deepEqual(await trackerOptions(movie, { addons: [{ name: 'Torrentio', baseUrl }] }), []);
  assert.deepEqual(await trackerOptions(movie, { ...stock, rutracker: false }), []);
  assert.deepEqual(await trackerOptions(movie, { rutracker: true }), []);
  assert.deepEqual(await trackerOptions({ ...movie, imdb: 'tt0123456/private' }, stock), []);
  assert.deepEqual(await trackerOptions({ ...movie, season: 1 }, stock), []);
  assert.deepEqual(await trackerOptions({ ...series, episode: undefined }, stock), []);
  await assert.rejects(trackerOptions(movie, stock, AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(fetch.mock.callCount(), 0);
});

test('focused search treats oversized and slow responses as unavailable', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ streams: [release], padding: 'x'.repeat(600000) }),
  );
  const reports = [];
  const check = () => trackerOptions(movie, stock, undefined, (v) => reports.push(v.failure));
  assert.deepEqual(await check(), []);
  fetch.mock.mockImplementation(async () => {
    throw new DOMException('Slow server', 'TimeoutError');
  });
  assert.deepEqual(await check(), []);
  assert.deepEqual(reports, ['SIZE', 'TIMEOUT']);
});

test('the five-feed preset gains two torrent-only backups without rewriting custom configuration',()=>{
  const addons=['torrentio.strem.fun','pipe.boringways.workers.dev','cometfortheweebs.midnightignite.me',
    'meteorfortheweebs.midnightignite.me/stremio','torrentsdb.com'].map((host,i)=>({name:'Feed'+i,baseUrl:'https://'+host+'/manifest.json'}));
  const config={addons};
  const expanded=withBackups(config);
  assert.equal(config.addons.length,5);
  assert.deepEqual(expanded.addons.slice(-2).map(x=>[x.name,x.torrentsOnly]),[['MediaFusion',true],['Peerflix',true]]);
  assert.equal(withBackups(expanded),expanded);
  for(const custom of [{},{addons:[]},{addons,publicBackups:false},{addons:[...addons].reverse()},
    {addons:[{...addons[0],privateOption:true},...addons.slice(1)]}])assert.equal(withBackups(custom),custom);
});

test('late compact sources are considered, duplicates enrich a result and backup URLs stay blocked',async t=>{
  const backup={name:'Extra',baseUrl:'https://next.example/manifest.json',torrentsOnly:true};
  t.mock.method(globalThis,'fetch',async url=>Response.json({streams:url.host==='next.example'?[
    {url:'https://next.example/video.mp4',name:'1080p'},
    ...Array.from({length:530},()=>({name:'no hash'})),
    {infoHash:hash,title:'Insomnia.2002.1080p.HEVC  Size: 6 GiB'},{infoHash:'b'.repeat(40),title:'Insomnia.2002.720p'},
  ]:[{infoHash:hash,title:'Insomnia.2002.1080p'}]}));
  const rows=await discover(movie,{addons:[addon,backup]});
  assert.equal(rows.length,2);
  const merged=rows.find(r=>r.infoHash===hash);
  assert.equal(merged.codecHint,'hevc');
  assert.equal(merged.sizeHint,6*1024**3);
  assert.deepEqual(merged.providers,['Archive','Extra']);
  assert.ok(rows.every(r=>!r.url));
});
