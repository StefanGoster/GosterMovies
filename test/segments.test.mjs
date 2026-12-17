import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { chooseTransport, output } from '../server/media.mjs';

test('short FFmpeg POSTs wait for their own segment reads and reset together', { timeout: 3000 }, async (t) => {
  const session = {
    signal: new AbortController().signal,
    probe: {
      format: { format_name: 'matroska', duration: 90 },
      streams: [
        { index: 0, codec_type: 'video', codec_name: 'h264', width: 1920, height: 1080, has_b_frames: 2 },
        { index: 1, codec_type: 'audio', codec_name: 'ac3', channels: 6 },
      ],
    },
  };
  await chooseTransport(session, { capabilities: { h264: true }, quality: 'auto' });
  const sink = session.segments;
  t.after(() => sink.reset());
  // Simulate an existing FFmpeg process. No subprocess, network or timers
  // determine the order in which the two writes reach the gateway.
  const serial = 'a'.repeat(24);
  sink.next = 0;
  sink.serial = serial;
  sink.start = () => assert.fail('unexpected restart of the encoder');
  function post(n, body) {
    const req = new PassThrough();
    const res = new PassThrough();
    req.method = 'POST';
    if (body !== undefined) req.end(body);
    return { req, res, accepted: sink.receive(req, res, serial, n) };
  }
  async function read(n, expected) {
    const res = new PassThrough();
    res.writeHead = (code, headers) => {
      assert.equal(code, 200);
      assert.equal(headers['Content-Length'], Buffer.byteLength(expected));
    };
    await output(session, n + '.ts', {}, res);
    assert.equal(res.read().toString(), expected);
  }

  const first = post(0, 'first');
  const second = post(1, 'second');
  assert.equal(second.req.destroyed, false);
  assert.equal(second.req.readableLength, 6);
  await read(0, 'first');
  assert.equal(first.res.writableEnded, true);
  assert.equal(second.res.writableEnded, false);
  await read(1, 'second');
  await Promise.all([first.accepted, second.accepted]);
  assert.equal(second.res.writableEnded, true);
  await read(1, 'second'); // A repeated browser request uses the last segment.

  const partial = post(2);
  const queued = post(3, 'queued');
  const interrupted = assert.rejects(sink.get(2), /Read interrupted/);
  sink.reset();
  await Promise.all([interrupted, partial.accepted, queued.accepted]);
  assert.ok(partial.req.destroyed && queued.req.destroyed);
  assert.equal(sink.incoming.size, 0);
  assert.equal(sink.last, null);
  const stale = post(2, 'late');
  await stale.accepted;
  assert.ok(stale.req.destroyed);
});
