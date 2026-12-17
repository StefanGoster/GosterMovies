import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const WIDTH = 16,
  HEIGHT = 12,
  SIZE = WIDTH * HEIGHT;
const RATE = 4,
  SEARCH = 30,
  DEPTH = 20,
  MAX_FRAMES = (DEPTH + 2 * SEARCH + 2) * RATE;
const BITS = 128,
  WORDS = BITS / 32;
const BUDGET = 64 * 1024 ** 2;
const LIMIT_MS = 5000;

// SimHash. Each bit retains only the sign of a fixed, independent contrast
// projection. No luma grids, stills, audio or raw sample series are persisted.
// A perceptual digest is sensitive metadata and is kept private by the host.
const kernels = (() => {
  let seed = 0x5c4f82a1;
  return Int8Array.from({ length: SIZE * BITS }, () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed < 0 ? -1 : 1;
  });
})();
const pop = (val) => {
  val -= (val >>> 1) & 0x55555555;
  val = (val & 0x33333333) + ((val >>> 2) & 0x33333333);
  return (((val + (val >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
};
function distance(a, b) {
  let bits = 0;
  for (let i = 0; i < WORDS; i++) bits += pop(a[i] ^ b[i]);
  return bits / BITS;
}
function bounds(grid) {
  // Trim symmetric black sidebars and letterboxing, at most a quarter
  // from any edge. Suppress dark shots, blank frames and smooth fades.
  function dark(index, length, stride) {
    for (let i = 0; i < length; i++) if (grid[index + i * stride] > 22) return false;
    return true;
  }
  let x = 0,
    y = 0;
  while (y < 3 && dark(y * WIDTH, WIDTH, 1) && dark((HEIGHT - y - 1) * WIDTH, WIDTH, 1)) y++;
  while (x < 4 && dark(x, HEIGHT, WIDTH) && dark(WIDTH - 1 - x, HEIGHT, WIDTH)) x++;
  let count = 0,
    sum = 0,
    square = 0,
    edges = 0;
  for (let j = y; j < HEIGHT - y; j++)
    for (let i = x; i < WIDTH - x; i++) {
      const k = j * WIDTH + i,
        v = grid[k];
      sum += v;
      square += v * v;
      count++;
      if (i > x && Math.abs(v - grid[k - 1]) > 12) edges++;
      if (j > y && Math.abs(v - grid[k - WIDTH]) > 12) edges++;
    }
  const mean = sum / count;
  if (mean < 20 || mean > 235 || square / count - mean * mean < 144 || edges < count * 0.1) return null;
  return { x, y };
}
function axis(size, border, scale) {
  return Array.from({ length: size }, (_, i) => {
    const p = Math.max(
      border,
      Math.min(
        size - 1 - border,
        (size - 1) * 0.5 + ((i - (size - 1) * 0.5) * scale * (size - 2 * border)) / size,
      ),
    );
    const a = Math.floor(p);
    return [a, Math.min(size - 1 - border, a + 1), p - a];
  });
}
function signature(grid, box, xScale = 1, yScale = 1) {
  const cols = axis(WIDTH, box.x, xScale),
    rows = axis(HEIGHT, box.y, yScale);
  const shape = new Float32Array(SIZE);
  let total = 0,
    k = 0;
  for (const [a, b, t] of rows)
    for (const [c, d, u] of cols) {
      const p = grid[a * WIDTH + c] * (1 - u) + grid[a * WIDTH + d] * u;
      const q = grid[b * WIDTH + c] * (1 - u) + grid[b * WIDTH + d] * u;
      total += shape[k++] = p * (1 - t) + q * t;
    }
  const mean = total / SIZE;
  for (let i = 0; i < SIZE; i++) shape[i] -= mean;
  const bits = new Uint32Array(WORDS);
  let index = 0;
  for (let bit = 0; bit < BITS; bit++) {
    let v = 0;
    for (let i = 0; i < SIZE; i++) v += shape[i] * kernels[index++];
    if (v >= 0) bits[bit >> 5] |= 1 << (bit & 31);
  }
  return bits;
}
function useful(points, position) {
  if (points.length < 5 || points.length > 8 || !Number.isFinite(position)) return false;
  const first = points[0].t,
    last = points.at(-1).t;
  if (
    first < Math.max(0, position - DEPTH) ||
    last > position + 0.05 ||
    position - last > 3 ||
    last - first < 6
  )
    return false;
  const shapes = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!Number.isFinite(p.t) || (i && (p.t - points[i - 1].t < 0.65 || p.t - points[i - 1].t > 4.5)))
      return false;
    if (shapes.every((h) => distance(p.bits, h) > 0.15)) shapes.push(p.bits);
  }
  // A shared logo or repeated still, even if perfectly sharp, is not evidence.
  return shapes.length >= 4;
}
export function compact(frames, position) {
  if (!Array.isArray(frames) || frames.length > 8) return [];
  const points = [];
  for (const sample of frames) {
    const t = sample?.t,
      grid = sample?.v;
    if (
      !Number.isFinite(t) ||
      !Array.isArray(grid) ||
      grid.length !== SIZE ||
      grid.some((v) => !Number.isInteger(v) || v < 0 || v > 255)
    )
      return [];
    const box = bounds(grid);
    if (box) points.push({ t, bits: signature(grid, box) });
  }
  if (!useful(points, position)) return [];
  return points.map(({ t, bits }) => ({
    t,
    h: Array.from(bits, (n) => n.toString(16).padStart(8, '0')).join(''),
  }));
}
function unpack(anchors, position) {
  if (!Array.isArray(anchors) || anchors.length > 8) return null;
  const points = [];
  for (const anchor of anchors) {
    if (typeof anchor?.h !== 'string' || !/^[0-9a-f]{32}$/.test(anchor.h)) return null;
    points.push({ t: anchor.t, bits: Uint32Array.from(anchor.h.match(/.{8}/g), (str) => parseInt(str, 16)) });
  }
  return useful(points, position) ? points : null;
}
function samples(s, start, duration) {
  return new Promise((resolve) => {
    const child = spawn(
      'ffmpeg',
      [
        '-nostdin',
        '-v',
        'error',
        '-threads',
        '2',
        '-filter_threads',
        '1',
        '-protocol_whitelist',
        'http,tcp',
        '-format_whitelist',
        'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mpegts',
        '-analyzeduration',
        '1000000',
        '-probesize',
        '1500000',
        '-rw_timeout',
        '3500000',
        '-ss',
        String(start),
        '-i',
        s.input,
        '-t',
        String(duration),
        '-map',
        '0:V:0',
        '-an',
        '-sn',
        '-dn',
        '-vf',
        'fps=' + RATE + ',scale=' + WIDTH + ':' + HEIGHT + ':flags=area,format=gray',
        '-threads',
        '1',
        '-frames:v',
        String(MAX_FRAMES),
        '-f',
        'rawvideo',
        'pipe:1',
      ],
      { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], signal: s.signal },
    );
    s.workers.add(child);
    let total = 0,
      invalid = false;
    const parts = [];
    const timer = setTimeout(() => {
      invalid = true;
      child.kill();
    }, LIMIT_MS);
    child.stdout.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_FRAMES * SIZE) {
        invalid = true;
        child.kill();
      } else parts.push(chunk);
    });
    child.once('error', () => {
      invalid = true;
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      s.workers.delete(child);
      resolve(!invalid && code === 0 && total > 0 && total % SIZE === 0 ? Buffer.concat(parts) : null);
    });
  });
}

// One transform must work over the entire sequence. Restrict the time scale to
// plausible frame-rate conversions. A good local score is insufficient when a
// second position also matches, for example in an opening montage or recap.
function match(raw, points, start, position, duration) {
  const frames = [];
  for (let i = 0; i < raw.length; i += SIZE) {
    const grid = raw.subarray(i, i + SIZE);
    const box = bounds(grid);
    frames.push(box ? { grid, box } : null);
  }
  const costs = new Map();
  for (const [x, y] of [
    [1, 1],
    [0.92, 0.92],
    [1.08, 1.08],
    [1, 0.86],
    [1, 1.16],
    [0.88, 1],
    [1.14, 1],
  ]) {
    const hashes = frames.map((frame) => frame && signature(frame.grid, frame.box, x, y));
    for (const rate of [1, 24 / 25, 25 / 24, 0.98, 1.02]) {
      const indexes = points.map((p) => Math.round((position - start + (p.t - position) * rate) * RATE));
      for (let delta = -SEARCH * RATE; delta <= SEARCH * RATE; delta++) {
        const target = position + delta / RATE;
        if (target <= 0 || target >= duration) continue;
        let sum = 0,
          valid = true;
        for (let i = 0; i < indexes.length; i++) {
          const h = hashes[indexes[i] + delta];
          if (!h) {
            valid = false;
            break;
          }
          const d = distance(points[i].bits, h);
          if (d > 0.245) {
            valid = false;
            break;
          }
          sum += d;
        }
        if (valid && (!costs.has(delta) || sum < costs.get(delta))) costs.set(delta, sum);
      }
    }
  }
  const ranked = [...costs.entries()].sort((a, b) => a[1] - b[1]);
  const best = ranked[0];
  if (!best || best[1] / points.length > 0.145) return null;
  const other = ranked.find(([n]) => Math.abs(n - best[0]) > RATE * 1.25);
  if (other && (other[1] - best[1]) / points.length < 0.055) return null;
  const offset = best[0] / RATE;
  return { position: position + offset, offset, matched: points.length };
}

export async function align(s, anchors, position) {
  const points = unpack(anchors, position);
  if (
    !points ||
    !Number.isFinite(s.duration) ||
    s.duration <= 0 ||
    s.signal?.aborted ||
    s.analysisBudget ||
    !/^http:\/\/127\.0\.0\.1:\d{1,5}\/[a-z0-9_-]+$/i.test(s.input)
  )
    return null;
  const start = Math.max(0, Math.floor(points[0].t - SEARCH - 1));
  const duration = Math.min(s.duration, position + SEARCH + 1) - start;
  if (duration < 6 || duration > MAX_FRAMES / RATE) return null;
  const begin = performance.now();
  s.analysisBudget = { remaining: BUDGET };
  try {
    const raw = await samples(s, start, duration);
    if (!raw || s.signal?.aborted || s.analysisBudget.remaining <= 0) return null;
    const result = match(raw, points, start, position, s.duration);
    if (!result || s.signal?.aborted) return null;
    return { ...result, elapsedMs: Math.round(performance.now() - begin) };
  } catch {
    return null;
  } finally {
    delete s.analysisBudget;
  }
}
