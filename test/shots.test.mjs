import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { shotNotebook, stamp } from '../server/shots.mjs';

const media_only = {
  skip: process.platform !== 'win32' && process.env.GM_MEDIA_TEST !== '1' && 'Windows FFmpeg host only',
  timeout: 120000,
};
function temp(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-shots-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 4 }));
  return directory;
}
const ffmpeg = (args, options) => execFileSync('ffmpeg', ['-v', 'error', '-nostdin', ...args], { maxBuffer: 64e6, ...options });
// Two seconds of one flat colour, then two of another, as an ordinary release would carry them.
function clip(directory, { hdr = false, wide = false } = {}) {
  const file = join(directory, 'clip.' + (hdr ? 'mkv' : 'mp4'));
  const size = wide ? '480x360' : '640x360';
  const source = ['-f', 'lavfi', '-i', 'color=c=0xC83232:s=' + size + ':r=24:d=2', '-f', 'lavfi', '-i', 'color=c=0x3250C8:s=' + size + ':r=24:d=2'];
  if (hdr)
    ffmpeg([
      ...source, '-filter_complex',
      '[0][1]concat=n=2:v=1,format=gbrp,zscale=pin=bt709:tin=iec61966-2-1:rin=full:p=bt2020:t=smpte2084:m=bt2020nc:r=limited:npl=100,format=yuv420p10le',
      '-c:v', 'libx265', '-preset', 'ultrafast', '-x265-params', 'log-level=error:colorprim=bt2020:transfer=smpte2084:colormatrix=bt2020nc',
      '-color_primaries', 'bt2020', '-color_trc', 'smpte2084', '-colorspace', 'bt2020nc', '-y', file,
    ]);
  else
    ffmpeg([
      ...source, '-filter_complex',
      '[0][1]concat=n=2:v=1,format=gbrp,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' + (wide ? ',setsar=4/3' : ''),
      '-c:v', 'libx264', '-preset', 'ultrafast', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      '-movflags', '+faststart', '-y', file,
    ]);
  return readFileSync(file);
}
async function playing(t, data, range = 'SDR') {
  const srv = createServer((req, res) => {
    const [first, last] = (req.headers.range || 'bytes=0-').slice(6).split('-');
    const end = last === '' ? data.length - 1 : Math.min(+last, data.length - 1);
    res.writeHead(206, {
      'Content-Length': end - first + 1, 'Accept-Ranges': 'bytes',
      'Content-Range': 'bytes ' + +first + '-' + end + '/' + data.length,
    });
    res.end(data.subarray(+first, end + 1));
  });
  srv.listen(0, '127.0.0.1');
  await once(srv, 'listening');
  t.after(() => srv.close());
  const input = 'http://127.0.0.1:' + srv.address().port + '/clip';
  // The clip is served by this process, so the reader must not block it.
  const probe = JSON.parse((await promisify(execFile)('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', input])).stdout);
  return {
    session: 'a'.repeat(48),
    media: { id: 'insomnia-2002', type: 'movie' },
    input, probe, range,
    videoIndex: probe.streams.find((s) => s.codec_type === 'video').index,
    duration: 4,
    signal: new AbortController().signal,
  };
}
// The colour in the middle of a saved picture.
function middle(image) {
  const raw = ffmpeg(['-f', 'jpeg_pipe', '-i', 'pipe:0', '-vf', 'crop=8:8', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { input: image });
  return [0, 1, 2].map((c) => Math.round(raw.filter((_, i) => i % 3 === c).reduce((a, b) => a + b, 0) / (raw.length / 3)));
}
const near = (actual, expected, slack) => actual.every((value, i) => Math.abs(value - expected[i]) <= slack);

test('a shot is the frame at that moment, in the colours of the film', media_only, async (t) => {
  const directory = temp(t);
  const s = await playing(t, clip(directory));
  const book = shotNotebook(join(directory, 'private'));
  const save = (position, extra) => book.command({ action: 'save', session: s.session, position, ...extra }, { session: s });
  const first = await save(1, { note: '  Red room.\r\n', tags: ['reel', 'lighting'] });
  const second = await save(3.2);
  assert.equal(first.revision, 1);
  assert.equal(second.revision, 2);
  assert.deepEqual(
    { ...first.shot, id: 0, createdAt: 0 },
    {
      id: 0, title: 'insomnia-2002', season: undefined, episode: undefined, position: 1, note: 'Red room.',
      tags: ['lighting', 'reel'], width: 640, height: 360, range: 'SDR', from: 'file', createdAt: 0, revision: 1,
      name: 'Insomnia', year: 2002, type: 'movie', time: '0:00:01',
    },
  );
  const red = middle(book.picture(first.shot.id + '.jpg'));
  const blue = middle(book.picture(second.shot.id + '.jpg'));
  assert.ok(near(red, [200, 50, 50], 8), 'red came back as ' + red);
  assert.ok(near(blue, [50, 80, 200], 8), 'blue came back as ' + blue);
  // The small picture is the same frame.
  assert.ok(near(middle(book.picture(first.shot.id + '.thumb.jpg')), [200, 50, 50], 10));
  assert.ok(book.picture(first.shot.id + '.thumb.jpg').length < book.picture(first.shot.id + '.jpg').length + 1);
});

test('an HDR frame is mapped to ordinary colours and a wide pixel shape is squared', media_only, async (t) => {
  const directory = temp(t);
  const book = shotNotebook(join(directory, 'private'));
  const hdr = await playing(t, clip(directory, { hdr: true }), 'HDR10');
  const one = await book.command({ action: 'save', session: hdr.session, position: 1 }, { session: hdr });
  assert.equal(one.shot.range, 'HDR10');
  const [r, g, b] = middle(book.picture(one.shot.id + '.jpg'));
  // Unmapped PQ comes out grey and dim. A mapped frame keeps the red.
  assert.ok(r > 170 && r < 228 && g < 90 && b < 90, 'HDR red came back as ' + [r, g, b]);
  const wide = await playing(t, clip(directory, { wide: true }));
  const two = await book.command({ action: 'save', session: wide.session, position: 1 }, { session: wide });
  assert.deepEqual([two.shot.width, two.shot.height], [640, 360]);
});

test('the notebook keeps its own revisions and checks what it is given', async (t) => {
  const directory = temp(t);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.alloc(400, 7)]);
  let wanted = true;
  const capture = async (s, position, target) => {
    if (!wanted) return false;
    writeFileSync(target + '.jpg', jpeg);
    writeFileSync(target + '.thumb.jpg', jpeg.subarray(0, 300));
    return true;
  };
  const s = { session: 'b'.repeat(48), media: { id: 'se7en-1995', type: 'movie' }, duration: 100, range: 'SDR' };
  const episode = { session: 'c'.repeat(48), media: { id: 'not-in-the-catalog', season: 2, episode: 5 }, duration: 50 };
  let book = shotNotebook(directory, { capture });
  assert.deepEqual(book.list(), { revision: 0, tags: ['lighting', 'style', 'composition', 'world', 'sound', 'reel'], shots: [] });
  const save = (body, session = s, signal) => book.command({ action: 'save', session: session.session, ...body }, { session, signal });
  await assert.rejects(book.command({ action: 'save', session: 'x', position: 1 }, { session: s }), /Nothing is playing/);
  await assert.rejects(book.command({ action: 'save', session: s.session, position: 1 }, {}), /Nothing is playing/);
  await assert.rejects(save({ position: 1 }, { ...s, preparing: true }), /Nothing is playing/);
  for (const position of [-1, 101, NaN, '5']) await assert.rejects(save({ position }), /outside this title/);
  await assert.rejects(save({ position: 1, tags: ['lighting', 'gossip'] }), /Unknown tag/);
  await assert.rejects(save({ position: 1, note: 5 }), /note/);
  assert.equal(book.list().revision, 0);
  const a = await save({ position: 12.3456, note: 'x'.repeat(900) });
  assert.equal(a.shot.position, 12.346);
  assert.equal(a.shot.note.length, 600);
  const b = await save({ position: 49, tags: ['sound'] }, episode);
  assert.deepEqual([b.shot.name, b.shot.type, b.shot.season, b.shot.episode], ['Unknown title', 'series', 2, 5]);
  // No frame from the file: the browser is asked for the picture it showed.
  wanted = false;
  assert.deepEqual(await save({ position: 20 }), { needsImage: true });
  await assert.rejects(save({ position: 20, image: Buffer.from('not a picture at all'.repeat(40)).toString('base64') }), /could not be read/);
  await assert.rejects(save({ position: 20, image: 'data:image/jpeg;base64,AAAA' }), /could not be read/);
  await assert.rejects(save({ position: 20, image: Buffer.concat([jpeg, Buffer.alloc(3 * 1024 ** 2)]).toString('base64') }), /could not be read/);
  const c = await save({ position: 20, image: jpeg.toString('base64') });
  assert.equal(c.shot.from, 'browser');
  assert.deepEqual(book.picture(c.shot.id + '.jpg'), jpeg);
  assert.deepEqual(book.picture(c.shot.id + '.thumb.jpg'), jpeg, 'the full picture stands in for a missing small one');
  assert.equal(book.list().revision, 3);

  const edited = await book.command({ action: 'update', id: a.shot.id, note: 'Window light', tags: ['style', 'lighting'] });
  assert.deepEqual([edited.revision, edited.shot.note, edited.shot.tags], [4, 'Window light', ['lighting', 'style']]);
  assert.equal((await book.command({ action: 'update', id: a.shot.id, tags: [] })).shot.note, 'Window light');
  await assert.rejects(book.command({ action: 'update', id: 'f'.repeat(16), note: '' }), /no longer here/);
  await assert.rejects(book.command({ action: 'update', id: '../library', note: '' }), /no longer here/);
  await assert.rejects(book.command({ action: 'shred' }), /Unknown request/);
  for (const name of ['../library.json', a.shot.id, a.shot.id + '.jpg/', 'f'.repeat(16) + '.jpg', '.' + a.shot.id + '.jpg'])
    assert.equal(book.picture(name), null);

  // Reopening reads the same notebook. A removed shot takes its pictures along.
  book = shotNotebook(directory, { capture });
  assert.deepEqual(book.list().shots.map((shot) => shot.id), [a.shot.id, b.shot.id, c.shot.id]);
  assert.equal((await book.command({ action: 'delete', id: b.shot.id })).revision, 6);
  assert.equal((await book.command({ action: 'delete', id: b.shot.id })).revision, 6);
  assert.equal(book.picture(b.shot.id + '.jpg'), null);
  assert.deepEqual(readdirSync(join(directory, 'shots')).sort(), [a.shot.id + '.jpg', a.shot.id + '.thumb.jpg', c.shot.id + '.jpg'].sort());
  assert.deepEqual(readdirSync(directory).sort(), ['shots', 'shots.json']);

  // A damaged index is left alone and nothing is opened over it.
  const other = temp(t);
  writeFileSync(join(other, 'shots.json'), '{"version":1,"revision":2,"shots":[{"id":"nope"}]}');
  assert.throws(() => shotNotebook(other), /Existing data retained/);
  assert.equal(readFileSync(join(other, 'shots.json'), 'utf8'), '{"version":1,"revision":2,"shots":[{"id":"nope"}]}');
});

test('export only adds, only on the PC, and keeps the frames out of Git', async (t) => {
  const directory = temp(t);
  const out = join(temp(t), 'Idea Vault', 'Shots');
  let n = 0;
  const picture = () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.alloc(400, ++n)]);
  const capture = async (s, position, target) => (writeFileSync(target + '.jpg', picture()), true);
  const book = shotNotebook(directory, { capture, exportDirectory: out });
  const film = { session: 'd'.repeat(48), media: { id: 'se7en-1995', type: 'movie' }, duration: 9000 };
  const show = { session: 'e'.repeat(48), media: { id: 'not-in-the-catalog', season: 1, episode: 12 }, duration: 3000 };
  const save = (s, body) => book.command({ action: 'save', session: s.session, ...body }, { session: s });
  const a = (await save(film, { position: 3725.4, note: 'Rain on glass', tags: ['world', 'lighting'] })).shot;
  const b = (await save(show, { position: 61 })).shot;
  await assert.rejects(book.command({ action: 'export' }), /done on the PC/);
  await assert.rejects(book.command({ action: 'export' }, { local: false }), /done on the PC/);
  assert.deepEqual(await book.command({ action: 'folder' }), {});
  assert.deepEqual(await book.command({ action: 'folder' }, { local: true }), { folder: out });
  assert.equal(existsSync(out), false);

  assert.deepEqual(await book.command({ action: 'export' }, { local: true }), { folder: out, added: 2, already: 0, total: 2 });
  const names = ['Se7en (1995) 1-02-05 ' + a.id + '.jpg', 'Unknown title S01E12 0-01-01 ' + b.id + '.jpg'];
  assert.deepEqual(readdirSync(out).sort(), ['.gitignore', 'Shots.json', ...names].sort());
  assert.equal(readFileSync(join(out, '.gitignore'), 'utf8'), '*\n');
  const listed = JSON.parse(readFileSync(join(out, 'Shots.json'), 'utf8'));
  assert.deepEqual(
    listed.shots.map(({ savedAt, ...shot }) => shot),
    [
      {
        id: a.id, file: names[0], title: 'Se7en', year: 1995, type: 'movie', season: null, episode: null,
        position: 3725.4, timestamp: '1:02:05', note: 'Rain on glass', tags: ['lighting', 'world'],
        tagLabels: ['Lighting', 'World & mood'], width: null, height: null,
      },
      {
        id: b.id, file: names[1], title: 'Unknown title', year: null, type: 'series', season: 1, episode: 12,
        position: 61, timestamp: '0:01:01', note: '', tags: [], tagLabels: [], width: null, height: null,
      },
    ],
  );
  assert.deepEqual(readFileSync(join(out, names[0])), book.picture(a.id + '.jpg'));

  // The vault is the owner's from here. Edits there, and edits or deletions here, never reach back into it.
  writeFileSync(join(out, names[0]), 'graded by hand');
  writeFileSync(join(out, 'Moodboard.txt'), 'mine');
  writeFileSync(join(out, '.gitignore'), '*\n!Moodboard.txt\n');
  listed.shots[0].note = 'Edited in the vault';
  listed.reel = 'Winter';
  writeFileSync(join(out, 'Shots.json'), JSON.stringify(listed));
  await book.command({ action: 'update', id: a.id, note: 'Changed later' });
  await book.command({ action: 'delete', id: b.id });
  const c = (await save(film, { position: 10, tags: ['reel'] })).shot;
  assert.deepEqual(await book.command({ action: 'export' }, { local: true }), { folder: out, added: 1, already: 1, total: 3 });
  const again = JSON.parse(readFileSync(join(out, 'Shots.json'), 'utf8'));
  assert.deepEqual(again.shots.map((shot) => [shot.id, shot.note]), [[a.id, 'Edited in the vault'], [b.id, ''], [c.id, '']]);
  assert.equal(again.reel, 'Winter');
  assert.equal(readFileSync(join(out, names[0]), 'utf8'), 'graded by hand');
  assert.equal(readFileSync(join(out, 'Moodboard.txt'), 'utf8'), 'mine');
  assert.equal(readFileSync(join(out, '.gitignore'), 'utf8'), '*\n!Moodboard.txt\n');
  assert.equal(existsSync(join(out, names[1])), true);
  assert.equal(readdirSync(out).length, 6);
  // Nothing new: nothing is written at all.
  const before = readFileSync(join(out, 'Shots.json'), 'utf8');
  assert.deepEqual(await book.command({ action: 'export' }, { local: true }), { folder: out, added: 0, already: 2, total: 3 });
  assert.equal(readFileSync(join(out, 'Shots.json'), 'utf8'), before);

  // A Shots.json from somewhere else is not ours to extend.
  writeFileSync(join(out, 'Shots.json'), '{"shots":"other tool"}');
  await assert.rejects(book.command({ action: 'export' }, { local: true }), /Nothing was changed/);
  assert.equal(readFileSync(join(out, 'Shots.json'), 'utf8'), '{"shots":"other tool"}');
  const loose = shotNotebook(temp(t), { capture, exportDirectory: 'Shots' });
  await assert.rejects(loose.command({ action: 'export' }, { local: true }), /not set up/);
  assert.equal(stamp(86399.9), '23:59:59');
});
