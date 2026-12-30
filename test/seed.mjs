import net from 'node:net';
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A synthetic moving pattern, two identifiable tones and a deliberately non-English first track.
// No real media is read. Only the subtitled clip passes through a temporary file.
export async function sample({
  width = 1920,
  height = 1080,
  duration = 32,
  tracks = ['fra', 'eng'],
  container = 'matroska',
  ac3 = true,
  reordered = false,
} = {}) {
  const args = [
    '-v',
    'error',
    '-nostdin',
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=' + width + 'x' + height + ':rate=24',
  ];
  tracks.forEach((_, i) =>
    args.push('-f', 'lavfi', '-i', 'sine=frequency=' + 440 * (i + 1) + ':sample_rate=48000'),
  );
  args.push('-t', String(duration), '-map', '0:v');
  tracks.forEach((_, i) => args.push('-map', String(i + 1) + ':a'));
  // The reordered variants use a B-pyramid and open GOPs, so a mid-stream
  // start meets leading pictures like a typical x264 or x265 release.
  if (reordered === 'hevc')
    args.push(
      '-c:v',
      'libx265',
      '-preset',
      'ultrafast',
      '-x265-params',
      'log-level=error:keyint=48:min-keyint=48:bframes=4:b-pyramid=1:open-gop=1',
      '-tag:v',
      'hvc1',
    );
  else args.push('-c:v', 'libx264', '-threads', '6', '-preset', 'ultrafast', '-g', '48');
  if (reordered === 'h264') args.push('-bf', '4', '-x264-params', 'b-pyramid=normal:open-gop=1');
  args.push('-pix_fmt', 'yuv420p', '-crf', '30', '-c:a', ac3 ? 'ac3' : 'aac');
  tracks.forEach((lang, i) => args.push('-metadata:s:a:' + i, 'language=' + lang));
  if (container === 'mp4') args.push('-movflags', 'frag_keyframe+empty_moov+default_base_moof');
  else args.push('-metadata', 'DURATION=' + new Date(duration * 1000).toISOString().slice(11, 23) + '000000');
  args.push('-f', container, 'pipe:1');
  const proc = spawn('ffmpeg', args, { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
  const chunks = [];
  proc.stdout.on('data', (chunk) => chunks.push(chunk));
  if ((await once(proc, 'close'))[0] !== 0) throw Error('fixture generation failed');
  return Buffer.concat(chunks);
}

// A clip with text subtitle tracks inside the file. Line i is on screen from
// 4i + 1 to 4i + 3.5 seconds, except during the optional quiet stretch.
// Matroska carries English SubRip ("Line i") and Spanish ASS ("Linea i").
// MP4 carries the English text only, laid out like a finished release with
// its index first. That needs a seekable output, so it passes through a
// temporary file of generated content.
export async function subtitled({
  width = 1920,
  height = 1080,
  duration = 48,
  container = 'matroska',
  quiet = [0, 0],
} = {}) {
  const stamp = (t) => new Date(t * 1000).toISOString().slice(11, 23).replace('.', ',');
  const lines = (word) => {
    let srt = '';
    for (let i = 0; 4 * i + 3.5 < duration; i++) {
      const start = 4 * i + 1;
      if (start >= quiet[0] && start < quiet[1]) continue;
      srt += i + 1 + '\n' + stamp(start) + ' --> ' + stamp(start + 2.5) + '\n' + word + ' ' + i + '\n\n';
    }
    return srt;
  };
  const directory = mkdtempSync(join(tmpdir(), 'gm-subtitles-'));
  try {
    const english = join(directory, 'en.srt');
    const spanish = join(directory, 'es.srt');
    writeFileSync(english, lines('Line'));
    writeFileSync(spanish, lines('Linea'));
    const args = ['-v', 'error', '-nostdin', '-f', 'lavfi', '-i', 'testsrc2=size=' + width + 'x' + height + ':rate=24'];
    args.push('-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000', '-i', english, '-i', spanish);
    args.push('-t', String(duration), '-map', '0:v', '-map', '1:a', '-map', '2:s');
    args.push('-c:v', 'libx264', '-threads', '6', '-preset', 'ultrafast', '-g', '48', '-pix_fmt', 'yuv420p', '-crf', '30');
    args.push('-c:a', 'aac', '-metadata:s:a:0', 'language=eng', '-metadata:s:s:0', 'language=eng');
    if (container === 'mp4')
      args.push('-c:s', 'mov_text', '-movflags', '+faststart');
    else
      args.push(
        '-map', '3:s', '-c:s:0', 'srt', '-c:s:1', 'ass',
        '-metadata:s:s:1', 'language=spa', '-metadata:s:s:1', 'title=Signs',
        '-metadata', 'DURATION=' + new Date(duration * 1000).toISOString().slice(11, 23) + '000000',
      );
    const output = join(directory, 'clip');
    args.push('-f', container, '-y', output);
    const proc = spawn('ffmpeg', args, { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit'] });
    if ((await once(proc, 'close'))[0] !== 0) throw Error('fixture generation failed');
    return readFileSync(output);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

// Reproduce a remux that lost its composition offsets: the same pictures in
// the same order, each stamped with its decode time.
export async function decodeOrderTimes(video) {
  const args = ['-v', 'error', '-i', 'pipe:0', '-map', '0', '-c', 'copy', '-bsf:v', 'setts=pts=DTS'];
  args.push('-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1');
  const proc = spawn('ffmpeg', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] });
  const chunks = [];
  proc.stdout.on('data', (chunk) => chunks.push(chunk));
  proc.stdin.on('error', () => {});
  proc.stdin.end(video);
  if ((await once(proc, 'close'))[0] !== 0) throw Error('fixture generation failed');
  return Buffer.concat(chunks);
}

function bencode(value) {
  if (typeof value === 'number') return Buffer.from('i' + value + 'e');
  if (typeof value === 'string') value = Buffer.from(value);
  if (Buffer.isBuffer(value)) return Buffer.concat([Buffer.from(value.length + ':'), value]);
  const list = Array.isArray(value);
  return Buffer.concat([
    Buffer.from(list ? 'l' : 'd'),
    ...(list
      ? value
      : Object.keys(value)
          .sort()
          .flatMap((k) => [k, value[k]])
    ).map(bencode),
    Buffer.from('e'),
  ]);
}
const sha = (buf) => createHash('sha1').update(buf).digest();
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};
const message = (type, ...parts) => {
  const b = Buffer.concat([Buffer.from([type]), ...parts]);
  return Buffer.concat([u32(b.length), b]);
};
async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

export async function seed(files, { metadata = false, metadataDelayMs = 0, unchokeDelayMs = 0, privateTorrent = true } = {}) {
  const data = Buffer.concat(Object.values(files));
  const size = 256 * 1024,
    pieces = [];
  for (let i = 0; i < data.length; i += size) pieces.push(sha(data.subarray(i, i + size)));
  const info = {
    files: Object.entries(files).map(([path, value]) => ({ length: value.length, path: [path] })),
    name: 'Test',
    'piece length': size,
    pieces: Buffer.concat(pieces),
    private: Number(privateTorrent),
  };
  const raw = bencode(info),
    digest = sha(raw),
    hash = digest.toString('hex'),
    sockets = new Set();
  const bits = Buffer.alloc(Math.ceil(pieces.length / 8));
  pieces.forEach((_, i) => (bits[i >> 3] |= 128 >> i % 8));
  let sent = 0,
    requests = 0,
    closed = false,
    retries = 0,
    metadataBlocks = 0;
  // Dial the engine's advertised loopback port so this small test peer can
  // use the standard unencrypted handshake. Eviction can retire a peer.
  function connect(port) {
    if (closed || sockets.size) return;
    const socket = net.connect({ host: '127.0.0.1', port });
    const reserved = Buffer.alloc(8);
    if (metadata) reserved[5] = 0x10;
    socket.write(Buffer.concat([Buffer.from('\x13BitTorrent protocol'), reserved, digest, randomBytes(20)]));
    sockets.add(socket);
    socket.on('close', () => {
      sockets.delete(socket);
      if (started && !closed && retries++ < 64) setTimeout(() => connect(port), 150).unref();
    });
    socket.on('error', () => {});
    let pending = Buffer.alloc(0),
      started = false,
      remoteID = 0;
    socket.on('data', (bytes) => {
      pending = Buffer.concat([pending, bytes]);
      if (!started) {
        if (pending.length < 68) return;
        if (!pending.subarray(28, 48).equals(digest)) return socket.destroy();
        // Delay unchoking independently of file-list availability.
        if (unchokeDelayMs) {
          socket.write(message(5, bits));
          setTimeout(() => {
            if (!socket.destroyed && !closed) socket.write(message(1));
          }, unchokeDelayMs).unref();
        } else socket.write(Buffer.concat([message(5, bits), message(1)]));
        // BEP 10 extended handshake and BEP 9 metadata. No .torrent is
        // supplied to the engine in hash-only tests.
        if (metadata)
          socket.write(
            message(20, Buffer.from([0]), bencode({ m: { ut_metadata: 3 }, metadata_size: raw.length })),
          );
        pending = pending.subarray(68);
        started = true;
      }
      while (pending.length >= 4) {
        const n = pending.readUInt32BE();
        if (n > 65536) return socket.destroy();
        if (pending.length < n + 4) return;
        const m = pending.subarray(4, 4 + n);
        pending = pending.subarray(4 + n);
        if (metadata && m[0] === 20) {
          const body = m.subarray(2).toString('latin1');
          if (m[1] === 0) remoteID = Number(/11:ut_metadatai(\d+)e/.exec(body)?.[1]);
          else if (remoteID && m[1] === 3 && body.includes('8:msg_typei0e')) {
            const piece = Number(/5:piecei(\d+)e/.exec(body)?.[1]);
            const pos = piece * 16384;
            if (!Number.isSafeInteger(pos) || pos >= raw.length) return socket.destroy();
            const send = () => {
              if (socket.destroyed || closed) return;
              socket.write(
                message(
                  20,
                  Buffer.from([remoteID]),
                  bencode({ msg_type: 1, piece, total_size: raw.length }),
                  raw.subarray(pos, pos + 16384),
                ),
              );
              metadataBlocks++;
            };
            if (metadataDelayMs) setTimeout(send, metadataDelayMs).unref();
            else send();
          }
          continue;
        }
        if (n !== 13 || m[0] !== 6) continue;
        const pos = m.readUInt32BE(1) * size + m.readUInt32BE(5),
          length = m.readUInt32BE(9);
        if (length > 32768 || pos + length > data.length) return socket.destroy();
        socket.write(message(7, m.subarray(1, 9), data.subarray(pos, pos + length)));
        sent += length;
      }
    });
  }
  const route = '/announce/' + randomBytes(20).toString('hex');
  const tracker = http.createServer((req, res) => {
    if (!req.url.startsWith(route + '?')) {
      res.writeHead(404);
      return res.end();
    }
    requests++;
    const q = new URL(req.url, 'http://localhost').searchParams;
    const port = Number(q.get('port'));
    if (
      !sockets.size &&
      q.get('event') !== 'stopped' &&
      Number.isInteger(port) &&
      port > 1023 &&
      port <= 65535
    )
      connect(port);
    res.end(bencode({ complete: 1, incomplete: 0, interval: 15, peers: Buffer.alloc(0) }));
  });
  const announce = 'http://127.0.0.1:' + (await listen(tracker)) + route;
  return {
    hash,
    torrent: bencode({ announce, info }),
    announce,
    stats: () => ({ sent, requests, connections: sockets.size, total: data.length, metadataBlocks }),
    close() {
      closed = true;
      for (const socket of sockets) socket.destroy();
      tracker.closeAllConnections();
      tracker.close();
    },
  };
}
