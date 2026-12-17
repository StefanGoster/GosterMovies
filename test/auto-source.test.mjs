import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { discover, lookup, selectFile, freeOptions } from '../server/sources.mjs';
import { Health } from '../server/health.mjs';
import { analyze } from '../server/media.mjs';
import { broker, prioritize } from '../server/broker.mjs';

const movie = lookup({ id: 'insomnia-2002' });
const hash = 'a'.repeat(40);
const index = { name: 'Archive', baseUrl: 'https://archive.example/manifest.json' };
const media = (path, id = 1) => ({ path, id, length: 1024 });

test('Bilingual source needs a paired release, unique file and correct year', async (t) => {
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      streams: [
        {
          infoHash: hash,
          title: 'Бессонница / Insomnia [2002 BDRemux 1080p] · RuTracker\n🇬🇧 / 🇷🇺',
          behaviorHints: { filename: 'Insomnia.mkv' },
        },
        { infoHash: hash, description: '👥 23 seeders · RuTracker' },
        { infoHash: 'b'.repeat(40), title: 'Бессонница / Insomnia (1997) 1080p RuTor' },
      ],
    }),
  );
  const [row, ...others] = await discover(movie, { addons: [index] });
  assert.equal(others.length, 0);
  assert.equal(row.seedHint, 23);
  assert.match(row.label, /RuTracker/);
  assert.equal(row.english, true);
  const valid = media('Бессонница.2002.1080p.mkv');
  const wrong = [
    'Бессонница.1997.mkv',
    'Бессонница.2002.трейлер.mkv',
    'Other.mkv',
    'Бессонница.2002.S01E01.mkv',
  ].map(media);
  assert.equal(selectFile(movie, row, [...wrong, valid]), valid);
  assert.throws(() => selectFile(movie, row, wrong));
  assert.throws(() => selectFile(movie, row, [valid, media('Insomnia.mkv')]));
  assert.throws(() => selectFile(movie, {}, [media('Insomnia.mkv')]));
  assert.equal(selectFile(movie, row, [media('Insomnia.mkv')]).id, 1);
});

test('WatchHub filters out subscriptions, other domains, credentials and unsafe redirects', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      streams: [
        { title: 'SUB', externalUrl: 'https://tubitv.com/movies/999' },
        { title: 'ADS', externalUrl: 'https://tubitv.com.evil.example/movies/2' },
        { title: 'ADS', externalUrl: 'https://test:pass@tubitv.com/movies/2' },
        { title: 'ADS', externalUrl: 'https://www.youtube.com/redirect?q=untrusted' },
        { title: 'ADS', externalUrl: 'https://tubitv.com/movies/1' },
        { title: 'FREE', externalUrl: 'https://watch.plex.tv/movie/film' },
      ],
    }),
  );
  const result = await freeOptions(lookup({ id: 'breaking-bad-2008-series', season: 1, episode: 2 }));
  assert.equal(
    fetch.mock.calls[0].arguments[0].href,
    'https://watchhub.strem.io/stream/series/tt0903747:1:2.json',
  );
  assert.deepEqual(
    result.options.map((x) => [x.name, x.ads]),
    [
      ['Tubi', true],
      ['Plex', false],
    ],
  );
});

test('Direct open films are opt-in, canonical, HD and distinct from arbitrary catalogue entries', async () => {
  const film = {
    imdb: 'tt0063350',
    id: 'imdb-tt0063350',
    type: 'movie',
    title: 'Night of the Living Dead',
    year: 1968,
  };
  const config = { commons: true };
  const [row] = await discover(film, config);
  assert.equal(new URL(row.url).origin, 'https://upload.wikimedia.org');
  assert.equal(row.quality, '1080p');
  assert.deepEqual(await discover({ ...film, year: 1990 }, config), []);
  assert.deepEqual(await discover(film, {}), []);
});

const video = {
  codec_type: 'video',
  codec_name: 'hevc',
  index: 0,
  width: 3840,
  height: 2160,
  pix_fmt: 'yuv420p10le',
  color_transfer: 'smpte2084',
  color_primaries: 'bt2020',
};
const english = { codec_type: 'audio', codec_name: 'eac3', index: 1, channels: 6, tags: { language: 'eng' } };
const input = { streams: [video, english], format: { duration: 45, format_name: 'mov,mp4' } };
const caps = {
  hevc10: true,
  uhd: true,
  hdrDisplay: true,
  hdr: true,
  hdrCodecs: { pq: ['hevc10'], hlg: ['hevc10'], dv: [] },
};

test('Filters check actual transfer, source audio and English on the same track', () => {
  const format = { picture: 'hdr10', sound: 'dolby', englishOnly: true };
  const accepted = analyze(input, caps, '4k', format);
  assert.equal(accepted.range, 'HDR10');
  assert.equal(accepted.direct, false);
  assert.equal(analyze(input, { ...caps, eac3: true }, 'auto', format).direct, true);
  for (const choice of [{ picture: 'hlg' }, { picture: 'sdr' }, { sound: 'ac3' }, { sound: 'truehd' }])
    assert.throws(() => analyze(input, caps, 'auto', choice), { code: 'FILTER' });
  assert.throws(() => analyze(input, { ...caps, hdrDisplay: false }, 'auto'), /HDR/);
  const mixed = {
    ...input,
    streams: [video, { ...english, codec_name: 'aac' }, { ...english, index: 2, tags: { language: 'fra' } }],
  };
  assert.throws(() => analyze(mixed, caps, 'auto', format), { code: 'FILTER' });
  assert.equal(analyze(mixed, caps, 'auto', { sound: 'dolby' }).selectedAudio, 2);
});

test('DV requires exact native profile or a verified HDR compatible base layer', () => {
  const dv = {
    side_data_type: 'DOVI configuration record',
    dv_profile: 5,
    dv_level: 6,
    bl_present_flag: 1,
    rpu_present_flag: 1,
  };
  const clip = { ...input, streams: [{ ...video, codec_tag_string: 'dvh1', side_data_list: [dv] }, english] };
  assert.throws(() => analyze(clip, caps, 'auto'), /Dolby Vision/);
  const direct = { ...caps, eac3: true, hdrCodecs: { ...caps.hdrCodecs, dv: ['dvh1.05.06'] } };
  assert.equal(analyze(clip, direct, 'auto', { picture: 'dv' }).range, 'Dolby Vision');
  dv.dv_profile = 8;
  assert.throws(() => analyze(clip, direct, 'auto'), /Dolby Vision/);
  dv.dv_bl_signal_compatibility_id = 1;
  assert.equal(analyze(clip, direct, 'auto').stripDV, true);
  assert.throws(() => analyze(clip, direct, 'auto', { picture: 'dv' }), { code: 'FILTER' });
  dv.dv_bl_signal_compatibility_id = 4;
  clip.streams[0].color_transfer = 'arib-std-b67';
  assert.equal(analyze(clip, direct, 'auto').range, 'HLG');
});

test('Automatic checks include alternative indexes and HD, while respecting explicit 4K', () => {
  const uhd = Array.from({ length: 20 }, (_, i) => ({
    key: String(i),
    quality: '4k',
    provider: 'Main',
    score: 50 - i / 2,
  }));
  const hd = Array.from({ length: 5 }, (_, i) => ({
    key: 'h' + i,
    provider: 'Second',
    quality: '1080p',
    score: 15 - i / 2,
  }));
  const rows = [
    ...uhd,
    ...hd,
    { key: 'another', quality: '4k', provider: 'Main', indexer: 'RuTor', score: 44 },
  ];
  const rank = (quality) =>
    prioritize(rows, { capabilities: caps, quality }, new Health(), null, new Set(), 16);
  const auto = rank('auto');
  assert.equal(auto[0].key, '0');
  assert.equal(auto[1].indexer, 'RuTor');
  assert.equal(auto[2].quality, '1080p');
  assert.equal(new Set(auto.map((r) => r.key)).size, 16);
  assert.equal(
    rank('4k').every((c) => c.quality === '4k'),
    true,
  );
});

function temporary(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-auto-'));
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 4 }));
  return directory;
}

test('Private playback journal rotates, omits raw details and never learns local installation errors', (t) => {
  const dir = temporary(t);
  const health = new Health(dir);
  const file = join(dir, 'playback.log');
  writeFileSync(file, 'x'.repeat(1024 * 1024));
  health.trace('synthetic', 'failed', {
    code: 'ENGINE',
    engineReason: 'loopback',
    key: 'secret',
    provider: 'secret',
    url: 'https://secret.example/',
    imdb: 'tt0123456',
    path: 'secret',
    raw: 'secret',
  });
  assert.equal(statSync(file + '.previous.log').size, 1024 * 1024);
  const raw = readFileSync(file, 'utf8');
  assert.doesNotMatch(raw, /secret|tt0123456/);
  assert.equal(JSON.parse(raw).engineReason, 'loopback');
  for (const code of ['FILTER', 'DISPLAY', 'ENGINE', 'INSTALL'])
    health.observe({ key: 'x', caps }, 'failure', { code });
  assert.equal(health.get('x', caps), null);
});

test('An eligible early batch starts before a delayed directory, consumes its late alternative and stops', async (t) => {
  const dir = temporary(t);
  const delayed = Promise.withResolvers();
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.host === 'late.example') await delayed.promise;
    return Response.json({
      streams: [{ infoHash: url.host === 'late.example' ? 'b'.repeat(40) : hash, name: '1080p' }],
    });
  });
  class Engine {
    async open({ hash }, signal, ready) {
      calls.push(hash[0]);
      ready();
      delayed.resolve();
      return [{ path: 'Wrong.2001.mkv', id: 1 }];
    }
    async stop() {
      calls.push('stop');
    }
  }
  const player = broker(
    { addons: [index, { name: 'Late', baseUrl: 'https://late.example' }], playback: { budgetMs: 5000 } },
    { catalog: () => [], progress: () => null },
    { directory: dir, cacheDirectory: join(dir, 'cache'), EngineClass: Engine },
  );
  t.after(() => player.close());
  await assert.rejects(player.api('play', { id: movie.id, quality: 'auto' }), { code: 'FILE' });
  assert.deepEqual(calls, ['a', 'stop', 'b', 'stop']);
  assert.equal(player.busy, false);
  assert.ok(new Health(dir).log.find((r) => r.event === 'early-results').ms < 2500);
});
test('Quality preferences include HD fallback and rank proven English playback above untested labels', () => {
  const health = new Health();
  const options = [
    { key: 'tested', quality: '1080p', provider: 'Second', indexer: 'RuTracker', russian: true, score: 15 },
    ...Array.from({ length: 20 }, (_, i) => ({ key: String(i), quality: '4k', provider: 'Main', score: 35 })),
    {
      key: 'rich',
      quality: '4k',
      provider: 'Main',
      english: true,
      russian: true,
      hdrHint: true,
      audioHints: ['eac3'],
      disc: true,
      score: 35,
    },
    { key: 'hd', quality: '720p', provider: 'Main', english: true, score: 0 },
  ];
  const rank = (quality = 'auto') =>
    prioritize(options, { capabilities: caps, quality }, health, null, new Set(), 16);
  assert.equal(rank()[0].key, 'rich');
  assert.equal(rank()[2].key, 'tested');
  assert.equal(rank().at(-1).key, 'hd');
  assert.equal(
    prioritize(
      [{ ...options.at(-1), score: 500, cacheId: 'full' }, options[0]],
      { capabilities: caps, quality: 'auto' },
      health,
      null,
      new Set(),
      16,
    )[0].quality,
    '1080p',
  );
  assert.deepEqual(
    rank('720p').map((x) => x.key),
    ['hd'],
  );
  assert.ok(rank('1080p').every((x) => x.quality === '1080p'));
  const s = { ...options[0], caps };
  health.observe(s, 'probe', {
    indexer: s.indexer,
    hasEnglish: true,
    mbps: 42,
    bitrate: 6,
    quality: '1080p',
    codec: 'h264',
  });
  health.observe(s, 'first', { startMs: 500 });
  health.observe(s, 'sustained', { buffer: 20 });
  assert.equal(rank()[0].key, 'tested');
  health.observe(s, 'failure', { code: 'STALL' });
  assert.ok(!rank().some((x) => x.key === s.key));
});

test('A single movie keyword lookup supplements exhausted indexes and duplicates never replay', async (t) => {
  const dir = temporary(t);
  let searches = 0;
  const calls = [];
  const mock = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.origin, 'https://rutor.info');
    assert.equal(url.pathname, '/search/Insomnia%202002');
    searches++;
    const listing = (h) =>
      '<tr class="gai"><td><a href="magnet:?xt=urn:btih:' +
      h.repeat(40) +
      '"><img alt="S"></a><a href="/torrent/13/test">Бессонница / Insomnia (2002) BDRip 1080p | Rus, Eng</a></td></tr>';
    return new Response(listing('a') + listing('c'), { headers: { 'content-type': 'text/html' } });
  });
  class TestEngine {
    async open({ hash }, signal, ready) {
      ready();
      calls.push(hash[0]);
      return [{ path: 'Wrong.2000.mkv', id: 1 }];
    }
    async stop() {}
  }
  const player = broker(
    {
      rutor: true,
      sources: ['a', 'b'].map((n) => ({ id: movie.id, label: '1080p', infoHash: n.repeat(40) })),
    },
    { catalog: () => [], progress: () => null },
    { directory: dir, cacheDirectory: join(dir, 'cache'), EngineClass: TestEngine },
  );
  t.after(() => player.close());
  const body = { id: movie.id, quality: 'auto' };
  await player.api('discover', body);
  assert.equal(mock.mock.callCount(), 0);
  await assert.rejects(player.api('play', body), { code: 'FILE' });
  assert.equal(searches, 1);
  assert.deepEqual(calls, ['a', 'b', 'c']);
  const failed = new Health(dir).log.filter((e) => e.event === 'failed');
  assert.equal(failed[2].indexer, 'RuTor');
  assert.equal(player.busy, false);
});
