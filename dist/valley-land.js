/* Alder Pass as numbers: the shape of the land, the roads, and every wall,
   ledge, roof and ladder that a person, a board or a car can touch. Nothing is
   drawn here, so it also runs in the tests. One unit is a metre, x runs east,
   z runs south, and the lake lies at height zero. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.GosterLand = make(); })(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';
  const SIZE = 1536, GRID = 513, STEP = SIZE / (GRID - 1), HALF = SIZE / 2, PI = Math.PI, WEST = PI / 2, EAST = -PI / 2;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
  const fbm = (x, y, n = 4) => { let sum = 0, size = 0.5, all = 0; for (let i = 0; i < n; i++) { sum += noise(x, y) * size; all += size; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; size *= 0.5; } return sum / all; };

  const PLACES = {
    town: { x: 0, z: 420, name: 'Main Street' }, shop: { x: 7, z: 338, name: 'GOSTBUSTERS' }, gas: { x: 62, z: 250, name: 'Chevron' }, cabin: { x: -52, z: -216, name: 'The cabin' },
    mill: { x: -346, z: 40, name: 'Alder Mill' }, walt: { x: 92, z: -252, name: 'Walt’s place' }, ridge: { x: 428, z: -372, name: 'Ridge relay' }, water: { x: 50, z: 408, name: 'Water tower' }, pier: { x: 118, z: 92, name: 'Boat landing' },
  };
  // Level ground: middle, half size, height, how far it takes to blend away.
  const FLAT = [[0, 418, 62, 116, 5, 34], [62, 250, 24, 24, 5.4, 18], [-52, -226, 20, 13, 3.4, 18], [-368, 36, 46, 66, 8, 30], [92, -264, 16, 14, 9, 18], [428, -384, 24, 22, 152, 34]];
  const RING = [[0, 300], [14, 252], [80, 205], [160, 122], [196, 10], [182, -106], [112, -204], [12, -252], [-96, -268], [-204, -232], [-282, -146], [-312, -30], [-300, 92], [-240, 196], [-136, 262], [-46, 288]];
  const RIDGE = [[196, 10], [250, -2], [330, -52], [405, -18], [455, 62], [530, 78], [572, 2], [528, -78], [446, -122], [462, -206], [556, -226], [604, -306], [548, -376], [470, -372], [442, -368]];
  const STREET = [[0, 303], [0, 360], [0, 430], [0, 528]];

  function spline(points, closed, step = 3) {
    const out = [], n = points.length, at = (i) => closed ? points[(i + n) % n] : points[clamp(i, 0, n - 1)];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], parts = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / step);
      for (let k = 0; k < parts; k++) { const t = k / parts, q = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push({ x: q(0), z: q(1), y: 0, s: 0 }); }
    }
    out.push(closed ? { ...out[0] } : { x: points[n - 1][0], z: points[n - 1][1], y: 0, s: 0 });
    for (let i = 1; i < out.length; i++) out[i].s = out[i - 1].s + Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
    return out;
  }

  // The land before anybody built on it.
  function wild(x, z) {
    const out = Math.hypot(x * 0.96, z * 0.92), lake = Math.hypot((x + 52) / 186, (z + 18) / 168) + (fbm(x / 70 + 3, z / 70) - 0.5) * 0.16;
    let y = 7 + (fbm(x / 120, z / 120) - 0.45) * 22 + (fbm(x / 28 + 9, z / 28) - 0.5) * 3.4;
    y += smooth(430, 780, out + (fbm(x / 160 + 40, z / 160) - 0.5) * 220) * (120 + fbm(x / 110 + 7, z / 110 + 3, 5) * 190);
    const peak = Math.hypot((x - 480) / 1.1, z + 330);
    y = Math.max(y, 176 * (1 - smooth(20, 330, peak)) + (fbm(x / 45, z / 45) - 0.5) * 16 * (1 - smooth(120, 330, peak)) + 4);
    return lerp(lerp(-11, -1.2, smooth(0.3, 0.97, lake)), y, smooth(0.95, 1.2, lake));
  }

  function build() {
    const heights = new Float32Array(GRID * GRID), roadAt = new Int32Array(GRID * GRID).fill(-1), roadFar = new Float32Array(GRID * GRID).fill(99), put = (i) => i * STEP - HALF;
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const x = put(i), z = put(j); let y = wild(x, z);
      for (const [cx, cz, hw, hd, level, soft] of FLAT) y = lerp(level, y, smooth(0, soft, Math.hypot(Math.max(0, Math.abs(x - cx) - hw), Math.max(0, Math.abs(z - cz) - hd))));
      heights[j * GRID + i] = y;
    }
    // Height on the same two triangles that the picture is drawn with.
    const grid = (x, z) => {
      const u = clamp((x + HALF) / STEP, 0, GRID - 1.001), v = clamp((z + HALF) / STEP, 0, GRID - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = j * GRID + i;
      const p = heights[at], q = heights[at + 1], r = heights[at + GRID], t = heights[at + GRID + 1];
      return a + b < 1 ? p + (q - p) * a + (r - p) * b : t + (r - t) * (1 - a) + (q - t) * (1 - b);
    };
    const roads = [{ name: 'ring', line: spline(RING, true), half: 3.7 }, { name: 'ridge', line: spline(RIDGE, false), half: 3.2 }, { name: 'street', line: spline(STREET, false), half: 5.4 }], samples = [];
    roads.forEach((road, r) => {
      const { line, name } = road, n = line.length, all = line[n - 1].s, raw = line.map((p) => Math.max(2.2, grid(p.x, p.z)));
      const first = r ? roads[0].line.reduce((m, q) => { const d = Math.hypot(q.x - 196, q.z - 10); return d < m[0] ? [d, q.y] : m; }, [99, 8])[1] : 5;
      if (name === 'ridge') line.forEach((p, i) => { raw[i] = lerp(raw[i], lerp(first, 152, smooth(0, 1, p.s / all) * 0.35 + (p.s / all) * 0.65), 0.86); });
      for (let pass = 0; pass < 5; pass++) { const copy = raw.slice(); for (let i = 0; i < n; i++) { let sum = 0; for (let k = -6; k <= 6; k++) sum += copy[name === 'ring' ? (i + k + n) % n : clamp(i + k, 0, n - 1)]; raw[i] = sum / 13; } }
      line.forEach((p, i) => {
        let y = raw[i];
        if (name === 'ridge') y = lerp(lerp(first, y, smooth(0, 40, p.s)), 152, smooth(all - 50, all - 8, p.s));
        else if (name === 'street') y = 5;
        else y = lerp(5, lerp(8.05, y, smooth(80, 150, Math.hypot(p.x + 308, p.z - 30))), smooth(6, 60, Math.hypot(p.x, p.z - 300)));
        const a = line[name === 'ring' && !i ? n - 2 : Math.max(0, i - 1)], b = line[name === 'ring' && i === n - 1 ? 1 : Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z);
        Object.assign(p, { y, road: r, tx: (b.x - a.x) / l, tz: (b.z - a.z) / l, id: samples.length }); samples.push(p);
      });
    });
    // Press the roads into the land.
    const natural = heights.slice(), reach = 26;
    for (const p of samples) {
      const i0 = Math.max(0, Math.floor((p.x - reach + HALF) / STEP)), i1 = Math.min(GRID - 1, Math.ceil((p.x + reach + HALF) / STEP)), j0 = Math.max(0, Math.floor((p.z - reach + HALF) / STEP)), j1 = Math.min(GRID - 1, Math.ceil((p.z + reach + HALF) / STEP));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(put(i) - p.x, put(j) - p.z), at = j * GRID + i; if (d < roadFar[at]) { roadFar[at] = d; roadAt[at] = p.id; } }
    }
    for (let at = 0; at < heights.length; at++) if (roadAt[at] >= 0) { const p = samples[roadAt[at]]; heights[at] = lerp(p.y - 0.34, natural[at], smooth(roads[p.road].half + 2.4, 25, roadFar[at])); }

    // The nearest piece of road: how far its middle is, on which side, and
    // how high the surface is there.
    function onRoad(x, z) {
      const i = clamp(Math.round((x + HALF) / STEP), 0, GRID - 1), j = clamp(Math.round((z + HALF) / STEP), 0, GRID - 1), id = roadAt[j * GRID + i];
      if (id < 0) return null;
      let best = null;
      for (let k = Math.max(0, id - 3); k < Math.min(samples.length - 1, id + 3); k++) {
        const a = samples[k], b = samples[k + 1];
        if (a.road !== b.road) continue;
        const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)), ex = x - a.x - dx * t, ez = z - a.z - dz * t, d = Math.hypot(ex, ez);
        if (!best || d < best.d) best = { d, side: Math.sign(ex * -a.tz + ez * a.tx) || 1, y: lerp(a.y, b.y, t), s: lerp(a.s, b.s, t), tx: a.tx, tz: a.tz, road: roads[a.road] };
      }
      return best;
    }
    function ground(x, z) {
      const low = grid(x, z), r = onRoad(x, z);
      if (!r || r.d > r.road.half + 2.6) return low;
      const w = r.road.half, top = r.y + 0.05 * (1 - Math.min(1, r.d / w));
      return r.d <= w + 0.7 ? top : Math.max(low, lerp(top, r.y - 0.6, (r.d - w - 0.7) / 1.9));
    }
    function surface(x, z) {
      const r = onRoad(x, z);
      if (r && r.d < r.road.half + 0.1) return 'asphalt';
      if (r && r.d < r.road.half + 1.6) return 'gravel';
      return grid(x, z) < 0.7 ? 'gravel' : 'grass';
    }
    const land = { SIZE, GRID, STEP, HALF, heights, natural, grid, ground, surface, onRoad, roads, roadFar, samples, solids: solids() };
    furnish(land);
    grow(land);
    return land;
  }

  // --- Things with edges ----------------------------------------------------
  // A solid is a box that may be turned. With a rise its top climbs along its
  // own z by that much. hold is a ledge for hands only, ladder is for climbing.
  function solids() {
    const list = [], cells = new Map(), CELL = 8, none = [];
    function add(x, y, z, w, h, d, turn = 0, more = {}) {
      const item = { x, z, c: Math.cos(turn), s: Math.sin(turn), turn, hw: w / 2, hd: d / 2, y0: y, y1: y + h, rise: 0, ...more, id: list.length };
      item.high = item.y1 + Math.max(0, item.rise); item.low = item.y0 + Math.min(0, item.rise);
      list.push(item);
      const rx = Math.abs(item.c) * w / 2 + Math.abs(item.s) * d / 2, rz = Math.abs(item.s) * w / 2 + Math.abs(item.c) * d / 2;
      for (let i = Math.floor((x - rx - 1) / CELL); i <= Math.floor((x + rx + 1) / CELL); i++) for (let j = Math.floor((z - rz - 1) / CELL); j <= Math.floor((z + rz + 1) / CELL); j++) { const key = i + ':' + j; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(item); }
      return item;
    }
    const climb = (o, v) => o.rise ? o.rise * clamp((v + o.hd) / (2 * o.hd)) : 0;
    return {
      list, add, near: (x, z) => cells.get(Math.floor(x / CELL) + ':' + Math.floor(z / CELL)) || none,
      local: (o, x, z) => [(x - o.x) * o.c - (z - o.z) * o.s, (x - o.x) * o.s + (z - o.z) * o.c], world: (o, u, v) => [o.x + u * o.c + v * o.s, o.z - u * o.s + v * o.c],
      top: (o, v) => o.y1 + climb(o, v), under: (o, v) => o.y0 + climb(o, v),
    };
  }

  // Everything people built. One call makes both the picture and the solid, so
  // what is seen is what is touched.
  function furnish(land) {
    const draw = land.draw = [], lights = land.lights = [], signs = land.signs = [], tapes = land.tapes = [], props = land.props = [], cars = land.cars = [], relays = land.relays = [], cables = land.cables = [], S = land.solids, random = dice(4242);
    let ox = 0, oy = 0, oz = 0, ot = 0;
    const spot = (u, v) => [ox + u * Math.cos(ot) + v * Math.sin(ot), oz - u * Math.sin(ot) + v * Math.cos(ot)], at = (u, y, v) => { const [x, z] = spot(u, v); return { x, y: oy + y, z }; };
    const from = (x, y, z, turn = 0) => { ox = x; oy = y; oz = z; ot = turn; };
    function box(look, u, y, v, w, h, d, more = {}) {
      const [x, z] = spot(u, v), turn = ot + (more.turn || 0);
      draw.push({ look, kind: more.kind, x, y: oy + y, z, w, h, d, turn, rise: more.rise || 0, tint: more.tint });
      if (!more.soft) return S.add(x, oy + y, z, w, h, d, turn, { rise: more.rise || 0, hold: more.hold, ladder: more.ladder, kind: more.kind || look });
    }
    const plate = (look, u, y, v, w, h, turn, more = {}) => draw.push({ look, ...at(u, y, v), w, h, d: 0.1, turn: ot + turn, ...more });
    const gable = (look, u, y, v, w, h, d, turn = 0, tint) => draw.push({ look, gable: true, ...at(u, y, v), w, h, d, turn: ot + turn, tint });
    const light = (u, y, v, color, power, far) => lights.push({ ...at(u, y, v), color, power, far });
    const sign = (u, y, v, w, h, text, style = {}, turn = 0) => signs.push({ ...at(u, y, v), w, h, text, turn: ot + turn, ...style });
    const prop = (name, u, y, v, turn = 0, size = 1) => props.push({ name, ...at(u, y, v), turn: ot + turn, size });
    const tape = (u, y, v, title) => tapes.push({ ...at(u, y, v), title });
    // A ladder is climbed from the side that its own z points to.
    const ladder = (u, y, v, h, turn, kind = 'ladder') => box(kind === 'pipe' ? 'metal' : 'ladder', u, y, v, kind === 'pipe' ? 0.13 : 0.5, h, kind === 'pipe' ? 0.13 : 0.1, { turn, ladder: kind, tint: kind === 'pipe' ? 0x70756f : 0xb9463c, kind: 'metal' });
    // Two slopes that meet in a ridge along the frame's x.
    const roof = (look, u, y, v, w, d, up, turn = 0, tint, over = 0.5) => { const run = d / 2 + over, fall = up * run / (d / 2); for (const t of [turn, turn + PI]) box(look, u + Math.sin(t) * run / 2, y + up, v + Math.cos(t) * run / 2, w + over * 2, 0.2, run, { turn: t, rise: -fall, tint, kind: 'roof' }); };

    function house({ x, z, turn, w, d, floors = 2, skin = 'brick', tint, trim = 'stone', shop = null, pitched = 0, storey = 3.2, tall = 4, lit = 0.35 }) {
      from(x, 5.15, z, turn);
      const high = tall + (floors - 1) * storey;
      box(skin, 0, -0.5, 0, w, high + 0.5, d, { tint, kind: 'wall' });
      // Courses round each floor are what makes a wall climbable.
      const course = (y, deep) => { for (const [u, v, a, b] of [[0, d / 2 + deep / 2, w + deep * 2, deep], [0, -d / 2 - deep / 2, w + deep * 2, deep], [w / 2 + deep / 2, 0, deep, d], [-w / 2 - deep / 2, 0, deep, d]]) box(trim, u, y, v, a, 0.2, b, { hold: true, kind: 'ledge' }); };
      course(2.45, 0.12);
      for (let f = 1; f < floors; f++) { course(tall + (f - 1) * storey - 0.1, 0.22); course(tall + (f - 1) * storey + 1.02, 0.13); }
      if (pitched) { roof('shingle', 0, high, 0, w, d, pitched, 0, tint); gable(skin, 0, high, 0, w, pitched, d, 0, tint); }
      else {
        box('tar', 0, high, 0, w - 0.5, 0.06, d - 0.5, { soft: true });
        for (const [u, v, a, b] of [[0, d / 2 - 0.15, w, 0.3], [0, -d / 2 + 0.15, w, 0.3], [w / 2 - 0.15, 0, 0.3, d - 0.6], [-w / 2 + 0.15, 0, 0.3, d - 0.6]]) { box(skin, u, high, v, a, 0.7, b, { tint, kind: 'parapet' }); box(trim, u, high + 0.7, v, a > b ? w + 0.2 : 0.46, 0.12, a > b ? 0.46 : b, { kind: 'parapet' }); }
        course(high - 0.42, 0.28);
      }
      const panes = Math.max(2, Math.round(w / 3)), gap = w / panes, sides = Math.max(1, Math.floor(d / 4.2)), gapD = d / sides;
      const glass = (u, y, v, a, b, side) => plate('window', u, y, v, a, b, side, { lit: random() < lit ? 0.4 + random() * 0.6 : 0 });
      for (let f = shop ? 1 : 0; f < floors; f++) {
        const y = f ? tall + (f - 1) * storey + 1.22 : 1.1, h = f ? 1.45 : 1.3;
        for (let i = 0; i < panes; i++) { const u = (i + 0.5) * gap - w / 2; if (f || i !== Math.floor(panes / 2)) glass(u, y, d / 2, 1.15, h, 0); glass(u, y, -d / 2, 1.1, h, PI); }
        for (let i = 0; i < sides; i++) { const v = (i + 0.5) * gapD - d / 2; glass(w / 2, y, v, 1.05, h, PI / 2); glass(-w / 2, y, v, 1.05, h, -PI / 2); }
      }
      if (shop) {
        const paint = { soft: true, tint: shop.tint };
        plate('shopglass', 0, 0.35, d / 2, w - 1.2, 2.1, 0, { inside: shop.inside, lit: 1 });
        box('painted', 0, 0, d / 2 + 0.06, w - 0.6, 0.34, 0.16, paint);
        for (const u of [-w / 2 + 0.45, w / 2 - 0.45, 1.1, -1.1]) box('painted', u, 0, d / 2 + 0.07, 0.16, 2.6, 0.2, paint);
        box('painted', 0, 2.5, d / 2 + 0.16, w - 0.2, 0.95, 0.34, { tint: shop.tint, hold: true, kind: 'ledge' });
        if (shop.name) sign(0, 2.975, d / 2 + 0.345, Math.min(w - 1, shop.wide || w - 2), 0.78, shop.name, { back: shop.tint, ...shop.style });
        if (shop.awning) box('canvas', 0, 2.6, d / 2 + 1.2, w - 0.6, 0.08, 1.7, { rise: -0.5, tint: shop.awning, kind: 'canvas' });
        light(0, 2.2, d / 2 + 1.4, 0xffd9a6, 5, 9);
      } else { box('painted', 0, 0, d / 2 + 0.04, 1.1, 2.2, 0.14, { soft: true, tint: 0x5a2f22 }); light(0, 2.6, d / 2 + 0.6, 0xffc98a, 2.4, 7); }
      return high;
    }
    const pipe = (u, v, h, turn) => ladder(u, 0, v, h, turn, 'pipe');
    const vent = (u, y, v, turn = 0) => { box('metal', u, y, v, 1.3, 0.95, 1.1, { turn, tint: 0xb9bdb8 }); box('metal', u, y + 0.95, v, 1, 0.06, 0.8, { turn, soft: true, tint: 0x50545a }); };
    const hut = (u, y, v, w = 2.6, d = 3) => { box('brick', u, y, v, w, 2.5, d); box('tar', u, y + 2.5, v, w + 0.3, 0.12, d + 0.3); box('painted', u, y, v + d / 2 + 0.02, 0.95, 2, 0.08, { soft: true, tint: 0x46505a }); light(u, y + 2.2, v + d / 2 + 0.4, 0xffb870, 2, 6); };
    const stack = (u, v, n = 3, size = 0.9) => { for (let i = 0; i < n; i++) box('planks', u + (random() - 0.5) * 0.14, i * size, v + (random() - 0.5) * 0.14, size * 1.15, size, size * 1.15, { turn: (random() - 0.5) * 0.3, kind: 'wood' }); };
    const dumpster = (u, v, turn = 0) => { box('painted', u, 0.12, v, 1.9, 1.15, 1.15, { turn, tint: 0x24503c, kind: 'metal' }); box('painted', u, 1.27, v, 1.96, 0.07, 1.2, { turn, tint: 0x15191c, soft: true }); };
    const square = (look, y, r, w, h, more = {}) => { for (const [u, v, a, b] of [[0, r, r * 2 + w, w], [0, -r, r * 2 + w, w], [r, 0, w, r * 2 - w], [-r, 0, w, r * 2 - w]]) box(look, u, y, v, a, h, b, more); };
    // Planks to walk round a tower, each square smaller than the one below,
    // with a ladder from one to the next that moves on by one side each time.
    function climber(base, levels, top, outer, first, tint) {
      const radius = (i) => outer + 0.4 + (levels.length - 1 - i) * 0.65, side = (i) => first + i;
      levels.forEach((y, i) => square('metal', y, radius(i), 0.5, 0.12, { kind: 'grate', tint }));
      for (let i = 0; i <= levels.length; i++) { const low = i ? levels[i - 1] + 0.12 : base, high = i < levels.length ? levels[i] + 0.12 : top, r = (i < levels.length ? radius(i) + 0.25 : outer) + 0.06, t = side(i) * PI / 2; ladder(Math.sin(t) * r + Math.cos(t) * 0.9, low + 0.1, Math.cos(t) * r - Math.sin(t) * 0.9, high - low - 0.1, t); }
      return side(levels.length);
    }
    // Rails round the top, with a gap where the ladder arrives.
    function railing(y, half, open, tint = 0x59635f) {
      for (let i = 0; i < 4; i++) { const t = i * PI / 2, gap = i === ((open % 4) + 4) % 4; for (const [c, w] of gap ? [[-half / 2 - 0.1, half - 0.4], [half - 0.12, 0.2]] : [[0, half * 2]]) box('metal', Math.sin(t) * half + Math.cos(t) * c, y + 0.1, Math.cos(t) * half - Math.sin(t) * c, w, 0.95, 0.06, { turn: t, kind: 'rail', tint }); }
    }
    const relay = (u, y, v, turn, name, line) => { box('relay', u, y, v, 0.8, 1.7, 0.5, { turn, kind: 'metal' }); relays.push({ ...at(u + Math.sin(turn) * 0.26, y, v + Math.cos(turn) * 0.26), turn: ot + turn, name, line }); };

    // --- Main Street ---
    from(0, 5, 413);
    for (const s of [-1, 1]) { box('paving', s * 11, -0.35, 0, 11, 0.5, 208, { kind: 'stone' }); box('tarmac', s * 38, -0.4, 0, 43, 0.5, 208, { kind: 'stone', tint: 0xa4a4a2 }); box('stone', s * 5.56, -0.35, 0, 0.16, 0.51, 208, { soft: true }); }
    house({ x: -16.5, z: 318, turn: WEST, w: 15, d: 15, skin: 'siding', tint: 0xc9d2c9, pitched: 3, shop: { name: 'True Value', tint: 0xb3201e, style: { font: 'bold', ink: '#fff' }, inside: 'in-hardware', awning: 0x8f1d1a } });
    stack(-8.6, -3, 2); stack(-8.8, -1.6, 1);
    const radio = house({ x: -17, z: 335.5, turn: WEST, w: 12, d: 16, shop: { name: 'RadioShack', tint: 0x1c1c1e, style: { ink: '#ff3a30', font: 'bold' }, inside: 'in-photo' } });
    vent(-3, radio, -3); vent(2.6, radio, 2, 0.4); hut(3.4, radio, -5);
    const diner = house({ x: -18, z: 354.5, turn: WEST, w: 17, d: 18, floors: 1, tall: 4.4, skin: 'plaster', tint: 0xe9dcc0, shop: { name: 'PIZZA HUT', tint: 0xa3170f, style: { ink: '#fff', font: 'heavy' }, inside: 'in-pizza', awning: 0xa3170f } });
    vent(-5, diner, -5); vent(5, diner, -2, 0.2); box('metal', 2, diner, -6.4, 0.5, 2.4, 0.5, { tint: 0x9a9d9c });
    const music = house({ x: -16.5, z: 371, turn: WEST, w: 11, d: 15, floors: 3, skin: 'brick2', shop: { name: 'TOWER RECORDS', tint: 0xf2c21b, style: { ink: '#c01818', font: 'heavy' }, inside: 'in-records' } });
    vent(0, music, -4); hut(-3.2, music, 3); pipe(5.7, -4, music + 0.8, PI / 2); pipe(5.7, 4, music + 0.8, PI / 2);
    const cinema = house({ x: -20, z: 390.5, turn: WEST, w: 19, d: 22, floors: 3, skin: 'plaster', tint: 0xcdb8a0, lit: 0.15, shop: { name: 'ALDER', tint: 0x3a0d12, style: { ink: '#ffd77a', font: 'wide' }, inside: 'in-photo', wide: 8 } });
    box('painted', 0, 3.5, 12.4, 12, 1.15, 2.9, { tint: 0x701018, kind: 'metal' });
    const board = { back: 0xf2ead2, ink: '#151515', font: 'board', glow: 1.5 };
    sign(0, 4.07, 13.87, 11.4, 0.95, 'THE LONG SIGNAL · 9.15', board); for (const s of [1, -1]) sign(s * 6.02, 4.07, 12.4, 2.6, 0.95, 'TONIGHT', { ...board, ink: '#b01515' }, s * PI / 2);
    box('painted', 0, 4.65, 11.6, 0.6, 8.4, 1.7, { tint: 0x8a141c, kind: 'metal' }); for (const s of [1, -1]) sign(s * 0.31, 8.85, 11.6, 1.5, 8, 'ALDER', { back: 0x8a141c, ink: '#ffe9b0', font: 'wide', tall: true, glow: 2 }, s * PI / 2);
    light(0, 3.3, 13, 0xffd48a, 14, 14); vent(-5, cinema, -6); vent(-2.8, cinema, -6.4); hut(5.5, cinema, -5, 3, 4); box('metal', 2, cinema, 2, 2.4, 1.6, 2.4, { tint: 0x8e9290 });
    const hotel = house({ x: -17.5, z: 417.5, turn: WEST, w: 15, d: 17, floors: 4, skin: 'brick3', lit: 0.5 });
    sign(0, 3.1, 8.8, 8, 0.7, 'HALCYON HOTEL', { back: 0x22302c, ink: '#f1dfb0', font: 'wide', glow: 1 }); hut(4.6, hotel, -4); vent(-4, hotel, -2);
    for (const u of [-5, -1.7, 1.7, 5]) box('metal', u, hotel, 6.6, 0.16, 3.4, 0.16, { tint: 0x2b2e31 });
    box('metal', 0, hotel + 1.75, 6.6, 11, 0.12, 0.2, { hold: true, tint: 0x2b2e31 }); box('metal', 0, hotel + 3.3, 6.6, 11, 0.14, 0.4, { tint: 0x2b2e31, kind: 'metal' });
    sign(0, hotel + 2.2, 6.8, 10.6, 1.9, 'HALCYON', { ink: '#ff5347', font: 'wide', neon: true, glow: 3 }); light(0, hotel + 2, 8, 0xff4a3a, 7, 16);
    // Its fire escape, with stairs that fold up the south wall.
    const iron = { tint: 0x2c3034, kind: 'grate' }, bar = { tint: 0x2c3034, kind: 'rail' };
    for (let f = 0; f < 4; f++) {
      const y = 3.5 + f * 3.2;
      box('metal', -8.5, y, -1, 0.66, 0.1, 6, iron); box('metal', -7.84, y, -3.45, 0.66, 0.1, 1.1, iron); box('metal', -7.84, y, 1.85, 0.66, 0.1, 0.4, iron);
      box('metal', -8.82, y + 0.1, -1, 0.05, 0.95, 6, bar); box('metal', -8.2, y + 0.1, -3.97, 1.3, 0.95, 0.05, bar);
      if (f < 3) box('stair', -7.84, y, -0.6, 0.6, 0.1, 4.6, { rise: 3.2, tint: 0x3a3f44, kind: 'grate' });
    }
    ladder(-8.5, 0.5, 2.1, 3.1, 0);
    const arcade = house({ x: -16, z: 435.5, turn: WEST, w: 12, d: 14, skin: 'siding', tint: 0x7f97a8, shop: { name: 'ALDER ARCADE', tint: 0x2b1b52, style: { ink: '#8ff5ff', font: 'wide', glow: 2 }, inside: 'galaga-side' } });
    vent(1, arcade, 1, 0.7); box('planks', 7.5, arcade + 0.84, -2.5, 3.8, 0.09, 0.5, { kind: 'wood' });
    const school = house({ x: -19, z: 459, turn: WEST, w: 22, d: 20, skin: 'brick2', tint: 0xd8c8b8, storey: 3.4, lit: 0.1 });
    sign(0, 3.3, 10.25, 12, 0.8, 'ALDER PASS SCHOOL', { back: 0x3a3a36, ink: '#f1ead2', font: 'bold' }); vent(-6, school, 2); vent(-3, school, 2); vent(6, school, -5, 0.3); hut(2, school, -4, 4, 3);
    house({ x: -16, z: 484, turn: WEST, w: 13, d: 13, skin: 'siding', tint: 0xd9c08f, pitched: 3, lit: 0.6 }); house({ x: -16, z: 502, turn: WEST, w: 13, d: 13, skin: 'siding', tint: 0x9db8a8, pitched: 3, lit: 0.6 });

    const shop = house({ x: 21, z: 338, turn: EAST, w: 26, d: 20, floors: 1, tall: 5, shop: { name: '', tint: 0x14306e, style: { ink: '#f7c92b', font: 'heavy', glow: 2 }, inside: 'store', wide: 15, awning: 0x14306e } });
    box('painted', 0, shop, 9.7, 17, 2.6, 0.5, { tint: 0x14306e, kind: 'metal' }); sign(0, shop + 1.3, 9.97, 15.6, 1.9, 'GOSTBUSTERS', { back: 0x14306e, ink: '#f7c92b', font: 'heavy', glow: 2.6 }); light(0, 4.6, 12.5, 0xffd479, 16, 18);
    vent(-8, shop, -3); vent(-5.4, shop, -3.2); vent(7, shop, 1, 0.6); hut(5, shop, -6); box('metal', 0, shop, -2, 3, 1.1, 2, { tint: 0xa9adab }); dumpster(-8, -11, 0.05); stack(-5, -11, 3); stack(-3.6, -11.2, 2); pipe(13.2, -6, shop + 0.8, PI / 2); dumpster(13.9, 5, PI / 2);
    const bank = house({ x: 18.5, z: 366, turn: EAST, w: 15, d: 17, tall: 4.8, skin: 'stone', lit: 0.1 });
    sign(0, 3.7, 9.86, 9, 0.6, 'FIRST ALDER BANK', { ink: '#2b2a26', back: 0xbdb6a6, font: 'wide' }); for (const u of [-5.4, -2.2, 2.2, 5.4]) box('stone', u, 0, 9.2, 0.62, 4.5, 0.62, { tint: 0xd8d2c2 }); box('stone', 0, 4.5, 9.1, 13, 0.7, 1.5, { tint: 0xd8d2c2 }); vent(3, bank, -3);
    const taco = house({ x: 17, z: 383, turn: EAST, w: 12, d: 14, floors: 1, tall: 4.2, skin: 'plaster', tint: 0xe7cfa6, shop: { name: 'TACO BELL', tint: 0x5b2a86, style: { ink: '#fff', font: 'heavy' }, inside: 'in-taco', awning: 0xc2417c } });
    vent(2, taco, 0); box('planks', 8.9, taco + 0.84, -2, 6.4, 0.09, 0.5, { kind: 'wood' });
    const fire = house({ x: 19.5, z: 404, turn: EAST, w: 18, d: 19, tall: 5, lit: 0.5 });
    for (const u of [-4.6, 0.2]) box('shutter', u, 0, 9.56, 4, 3.9, 0.12, { soft: true, tint: 0xb02a22 }); sign(-2.2, 4.4, 9.75, 10, 0.7, 'ALDER PASS FIRE DEPT', { back: 0x7c1712, ink: '#fff', font: 'bold' }); vent(-5, fire, -4); vent(4, fire, 3);
    box('brick', 6.4, fire, -6, 4, 7, 4); for (const y of [1.8, 3.6, 5.4]) for (const [u, v, a, b] of [[6.4, -3.9, 4.4, 0.2], [6.4, -8.1, 4.4, 0.2], [8.5, -6, 0.2, 4], [4.3, -6, 0.2, 4]]) box('stone', u, fire + y, v, a, 0.16, b, { hold: true, kind: 'ledge' }); box('tar', 6.4, fire + 7, -6, 4.6, 0.2, 4.6);
    const flats = house({ x: 18.5, z: 430, turn: EAST, w: 20, d: 17, floors: 4, skin: 'brick2', lit: 0.6 });
    hut(-5, flats, -3); vent(2, flats, -2); vent(4.4, flats, -2.2); box('metal', 7, flats, 3, 1.8, 2.2, 1.8, { tint: 0x8c6f52 }); pipe(-10.2, -3, flats + 0.8, -PI / 2); pipe(-10.2, 5, flats + 0.8, -PI / 2);
    for (let f = 1; f < 4; f++) for (const u of [-6.6, 0, 6.6]) { const y = 4 + (f - 1) * 3.2; box('slab', u, y - 0.1, 9.25, 3.2, 0.18, 1.5, { kind: 'stone' }); box('metal', u, y + 0.08, 9.96, 3.2, 0.95, 0.06, bar); for (const s of [-1.57, 1.57]) box('metal', u + s, y + 0.08, 9.25, 0.06, 0.95, 1.4, bar); }
    const wash = house({ x: 16.5, z: 450, turn: EAST, w: 13, d: 13, floors: 1, tall: 4.2, skin: 'plaster', tint: 0xbdd3d6, shop: { name: 'LAUNDROMAT', tint: 0x1f6b86, style: { ink: '#fff', font: 'bold', glow: 1.6 }, inside: 'in-laundry' } });
    vent(-2, wash, -2); box('planks', 8.2, wash + 0.84, 1, 4.6, 0.09, 0.5, { kind: 'wood' });
    const market = house({ x: 21, z: 472, turn: EAST, w: 24, d: 22, floors: 1, tall: 4.6, skin: 'cladding', tint: 0xd8d0c0, shop: { name: 'SAFEWAY', tint: 0xb5201c, style: { ink: '#fff', font: 'heavy', glow: 1.6 }, inside: 'in-market', awning: 0xb5201c } });
    vent(-7, market, -4); vent(-4.6, market, -4); vent(5, market, 2); hut(8, market, -6); dumpster(6, -12); stack(3.6, -12, 2);
    house({ x: 16.5, z: 499, turn: EAST, w: 14, d: 13, skin: 'siding', tint: 0xb98c86, pitched: 3, lit: 0.6 });
    from(0, 5.15, 410);
    for (const [x, z, n] of [[-21, -61.6, 2], [-27.4, -56, 3], [-28.4, -2, 2], [-27, 14, 3], [27.6, -34, 2], [31.4, 8, 3], [29.6, 31, 1]]) stack(x, z, n);
    for (const [x, z, t] of [[-25.8, -71, 1.57], [-33, -12, 1.5], [-24.2, 36.6, 0.1], [29.4, -24, 1.57], [30.8, 32, 1.4]]) dumpster(x, z, t);
    for (const [x, z] of [[-7, -86], [7, -93], [-7, -48], [7, -52], [-7, -8], [7, -14], [-7, 30], [7, 26], [-7, 68], [7, 64], [-7, 100], [7, 100]]) { const s = Math.sign(x), post = { tint: 0x23302c }; box('metal', x, 0, z, 0.2, 5.4, 0.2, post); box('metal', x - s * 0.7, 5.3, z, 1.6, 0.1, 0.12, { ...post, soft: true }); plate('bulb', x - s * 1.4, 5.14, z, 0.5, 0.1, 0, { d: 0.26 }); light(x - s * 1.4, 4.95, z, 0xffb25e, 13, 16); }
    for (const [x, z] of [[-6.4, -70], [6.6, -38], [-6.4, 12], [6.4, 48]]) { box('planks', x, 0.42, z, 0.5, 0.07, 1.9, { tint: 0x8a6a48, kind: 'wood' }); for (const s of [-0.7, 0.7]) box('metal', x, 0, z + s, 0.4, 0.42, 0.06, { soft: true, tint: 0x23302c }); }
    for (const [name, x, z, s, color] of [['volvo', -4.2, -80, 1, 0xd8d4c8], ['pickup', -4.2, -58, 1, 0x7a2a22], ['accord', 4.2, -66, -1, 0x5c6f66], ['jeep', 4.2, -28, -1, 0x3f5a46], ['bmw', -4.2, -16, 1, 0x1f2c46], ['caravan', 4.2, 16, -1, 0x8fa0a8], ['toyota', -4.2, 24, 1, 0xb9b3a4], ['civic', 4.2, 46, -1, 0x8a1f1c], ['volvo240', -4.2, 56, 1, 0x394a5c], ['lexus', 4.2, 78, -1, 0xb8bab8]]) cars.push({ name, ...at(x, -0.15, z), turn: s * PI / 2, color });

    // --- The water tower behind the fire house: the first relay ---
    from(50, 5.1, 398);
    const deck = { tint: 0x59635f, kind: 'grate' }, steel = { tint: 0x6c7672 }, beam = { tint: 0x6c7672, kind: 'metal' };
    for (const [u, v] of [[-3.1, -3.1], [3.1, -3.1], [3.1, 3.1], [-3.1, 3.1]]) { box('metal', u, -0.4, v, 0.42, 19.3, 0.42, steel); box('slab', u, -0.4, v, 1.2, 0.7, 1.2, { kind: 'stone' }); }
    for (const y of [4.6, 9.3, 14]) square('metal', y, 3.1, 0.2, 0.2, beam);
    const arrive = climber(0, [4.7, 9.4, 14.1], 19, 3.9, -1, 0x59635f);
    square('metal', 18.88, 3.2, 1.4, 0.12, deck); railing(18.9, 3.87, arrive); draw.push({ look: 'tank', ...at(0, 19, 0), w: 5, h: 5.6, d: 5, turn: 0 }); for (const t of [0, PI / 4]) box('void', 0, 19, 0, 3.9, 5.6, 3.9, { turn: t, kind: 'metal' });
    relay(-3.1, 19, -3.1, PI / 2, 'Water tower', 'one'); light(-2, 21.6, -3.2, 0xffd9a6, 5, 9); light(0, 26, 0, 0xff3426, 9, 26);
    box('planks', -13, 9.1, 3.5, 16.6, 0.12, 0.6, { kind: 'wood' });
    cables.push({ a: at(-4, 21.6, 2.4), b: { x: 22, y: 5.15 + fire + 2.1, z: 399.4 } }, { a: { x: -10.4, y: 5.15 + hotel + 4.1, z: 414 }, b: { x: 14.5, y: 5.15 + shop + 3.6, z: 343.6 } }); box('metal', 40.4 - 50 - 18.4, fire + 0.05, 1.4, 0.16, 2.3, 0.16, steel);
    from(-10.4, 5.15 + hotel, 414); box('metal', 0, 3.4, 0, 0.14, 2, 0.14, steel); from(14.5, 5.15 + shop, 343.6); box('metal', 0, 0, 0, 0.16, 3.7, 0.16, steel);

    // --- Chevron ---
    from(62, 5.4, 250, -2.52);
    const white = { tint: 0xe8e8e4, kind: 'metal' }, blue = 0x0b4f9e, fuel = { back: blue, ink: '#fff', font: 'bold', glow: 2, stripe: '#d5232e' };
    box('tarmac', 0, -0.5, 5, 42, 0.55, 38, { kind: 'stone', tint: 0x9a9a98 });
    for (const u of [-6, 6]) { box('painted', u, 0.05, 4, 0.5, 5.1, 0.5, white); box('slab', u, 0.05, 4, 1.5, 0.16, 5, { kind: 'stone' }); for (const v of [2.4, 5.6]) { box('painted', u, 0.2, v, 0.62, 1.75, 0.5, white); for (const s of [0, PI]) sign(u, 1.6, v + (s ? -0.26 : 0.26), 0.5, 0.42, 'Techron', { ...fuel, stripe: 0, glow: 1.2 }, s); } }
    box('painted', 0, 5.1, 4, 19, 0.85, 10, white); for (const [v, turn] of [[9.02, 0], [-1.02, PI]]) sign(0, 5.52, v, 18.6, 0.75, 'Chevron', fuel, turn); for (const u of [-5, 0, 5]) plate('bulb', u, 5.02, 4, 1.8, 0.1, 0, { d: 0.6, cool: true }); light(0, 4.4, 4, 0xe9f2ff, 24, 18);
    box('plaster', 0, 0, -9, 14, 3.9, 8, { tint: 0xe6e4dc, kind: 'wall' }); plate('shopglass', 0, 0.5, -5, 11, 2.2, 0, { inside: 'in-market', lit: 1 }); box('painted', 0, 2.95, -4.8, 14.3, 0.9, 0.6, { tint: blue, kind: 'metal' }); sign(0, 3.4, -4.48, 8, 0.66, 'FOOD MART', { ink: '#fff', font: 'bold', back: blue, glow: 1.6 }); box('tar', 0, 3.9, -9, 14.2, 0.2, 8.2); vent(3, 4.1, -9); light(0, 2.4, -3.6, 0xfff0d8, 7, 10); stack(8.6, -8, 2, 0.8);
    box('metal', -17, 0, 18, 0.4, 9, 0.4, { tint: 0xd9dcdf }); box('painted', -17, 7, 18, 3.4, 2.4, 0.5, white); for (const s of [0, PI]) sign(-17, 8.2, 18 + (s ? -0.26 : 0.26), 3.1, 2.1, 'Chevron', fuel, s); cars.push({ name: 'taxi', ...at(3.2, 0.05, 4), turn: ot, color: 0xe0b020 });

    // The returns slot beside the shop door.
    from(10.7, 5.15, 344, EAST); box('painted', 0, 0, 0, 0.95, 1.4, 0.5, { tint: 0x14306e, kind: 'metal' }); sign(0, 1.02, 0.27, 0.86, 0.26, 'RETURNS', { back: 0x14306e, ink: '#f7c92b', font: 'heavy', glow: 1.4 }); box('black', 0, 0.8, 0.02, 0.62, 0.09, 0.48, { soft: true }); sign(0, 0.45, 0.27, 0.86, 0.2, 'BE KIND, REWIND', { back: 0x14306e, ink: '#ffffff', font: 'bold', glow: 0.6 });

    // --- The cabin and the dock ---
    from(-52, 3.55, -222);
    const W = 8.4, D = 6.6, H = 2.75, wall = (u, v, w, d, y = 0, h = H) => box('logs', u, y, v, w, h, d, { kind: 'wood' }), timber = { kind: 'wood' };
    box('deck', 0, -0.55, 0, W + 0.5, 0.55, D + 0.5, timber); box('deck', 0, -0.58, D / 2 + 1.75, W + 0.5, 0.55, 3, timber); for (const [v, h] of [[D / 2 + 3.45, 0.36], [D / 2 + 3.85, 0.18]]) box('deck', -0.9, -0.55, v, 2.2, h, 0.42, timber);
    wall(0, -D / 2, W, 0.3); wall(W / 2, 0, 0.3, D - 0.3); for (const [y, h] of [[0, 0.95], [2, 0.75]]) wall(-W / 2, 0, 0.3, D - 0.3, y, h); wall(-W / 2, -2.2, 0.3, 1.9, 0.95, 1.05); wall(-W / 2, 2.15, 0.3, 2, 0.95, 1.05);
    wall(-3, D / 2, 2.4, 0.3); wall(0.75, D / 2, 1.5, 0.3); wall(2.85, D / 2, 2.7, 0.3, 0, 0.9); wall(2.85, D / 2, 2.7, 0.3, 2.05, 0.7); wall(3.95, D / 2, 0.5, 0.3, 0.9, 1.15); wall(-0.9, D / 2, 1.8, 0.3, 2.15, 0.6);
    roof('shingle', 0, H, 0, W, D, 1.9, 0, 0x9a9488, 0.6); gable('logs', 0, H, 0, W, 1.75, D); box('shingle', 0, 2.66, D / 2 + 1.75, W + 0.8, 0.1, 3, { rise: -0.6, tint: 0x9a9488, kind: 'roof' });
    for (const u of [-4, -1.9, 0.2, 4]) box('logs', u, 0, D / 2 + 3, 0.18, 2.1, 0.18, timber); box('logs', 2.1, 0.85, D / 2 + 3, 3.7, 0.1, 0.12, { kind: 'rail' }); box('logs', -2.95, 0.85, D / 2 + 3, 2, 0.1, 0.12, { kind: 'rail' });
    box('stone', 2.9, -0.4, -D / 2 - 0.6, 1.3, 7, 0.9, { tint: 0x8b877d }); light(-0.9, 2.2, D / 2 + 0.5, 0xffb86b, 4, 8); light(1, 2.1, -0.2, 0xffd2a0, 6, 8); land.home = { ...at(0, 0, 0), w: W, d: D, h: H };
    // Inside: a bed, a table, shelves, the stove and a television.
    box('planks', -3, 0, -2.05, 2.05, 0.38, 1.35, { tint: 0x8a6a4a, kind: 'wood' }); box('plaid', -3, 0.38, -2.05, 1.98, 0.2, 1.28, { kind: 'grass' }); box('canvas', -3.72, 0.56, -2.05, 0.42, 0.12, 0.8, { soft: true, tint: 0xe8e0d0 });
    box('planks', -0.2, 0.7, -2.6, 1.5, 0.06, 0.7, { tint: 0x9a7a55, kind: 'wood' }); for (const u of [-0.85, 0.45]) box('planks', u, 0, -2.6, 0.08, 0.7, 0.6, { soft: true, tint: 0x7a5c3e }); box('planks', 3.75, 0, 0.4, 0.5, 0.6, 1.4, { tint: 0x7a5c3e, kind: 'wood' }); box('planks', 3.85, 1.5, 0.3, 0.3, 0.05, 1.9, { soft: true, tint: 0x9a7a55 });
    prop('stove', 2.9, 0, -2.4, 0, 1); box('metal', 2.9, 0.8, -2.5, 0.16, 3, 0.16, { soft: true, tint: 0x1c1c1c }); light(2.8, 0.7, -1.7, 0xff7a2a, 3, 5); plate('tv', 3.5, 0.6, 0.4, 0.62, 0.5, -PI / 2, { d: 0.5, cabin: true });
    sign(3.2, 0.65, 0.4, 0.5, 0.4, 'CH 3', { back: 0x16324a, ink: '#cfe6ff', font: 'bold', glow: 2.4 }, -PI / 2); box('plaid', 0.5, 0.005, 0.5, 2.6, 0.015, 1.7, { soft: true, tint: 0xd8c8b8 });
    box('canvas', -0.35, 0.76, -2.5, 0.34, 0.035, 0.25, { soft: true, turn: 0.3, tint: 0xf0e8d4 }); box('canvas', -0.35, 0.745, -2.5, 0.37, 0.02, 0.28, { soft: true, turn: 0.3, tint: 0x6a1c1c }); box('metal', 0.3, 0.76, -2.7, 0.3, 0.2, 0.14, { soft: true, turn: -0.2, tint: 0x39423c }); box('metal', 0.42, 0.96, -2.7, 0.012, 0.3, 0.012, { soft: true }); box('canvas', 0.1, 0.76, -2.35, 0.08, 0.1, 0.08, { soft: true, tint: 0xd8dcd8 });
    [0xb8442c, 0x2c5a7a, 0xd0b050, 0x4a6a44, 0x8a3048, 0x3c3c50, 0xc89868, 0x2f6a6a, 0xa03a2a].forEach((c, i) => box('canvas', 3.85, 1.55, -0.45 + i * 0.075, 0.18, 0.22 + (i % 3) * 0.03, 0.055 + (i % 2) * 0.01, { soft: true, tint: c })); for (const [v, c] of [[0.6, 0x9aa7a0], [0.8, 0xb0563c], [1, 0x9aa7a0]]) box('metal', 3.85, 1.55, v, 0.12, 0.15, 0.12, { soft: true, tint: c });
    box('log', -6.6, -0.45, 1.5, 0.75, 0.7, 0.75, timber); box('planks', -7.6, -0.4, -2.2, 2.6, 1.5, 1, { tint: 0x8c7a62, kind: 'wood' }); prop('barrel', 5.2, -0.5, 2.2, 0.4);
    const pier = (u, v, w, d) => box('deck', u, -2.92, v, w, 0.14, d, timber); pier(0, 36, 2, 34); pier(3, 52, 8, 2.4); for (let v = 22; v < 54; v += 5) for (const s of [-0.95, 0.95]) box('logs', s, -8, v, 0.2, 5.6, 0.2, timber); for (const u of [-0.6, 6.6]) box('logs', u, -8, 53, 0.22, 5.9, 0.22, timber); light(0.95, -1.4, 52.6, 0xffc27a, 3, 9);
    // Walt's place next door.
    from(92, 9.1, -264, 0.5); const sage = 0xa7b2a2; box('siding', 0, -0.4, 0, 9, 3.4, 7, { tint: sage, kind: 'wall' }); roof('shingle', 0, 3, 0, 9, 7, 1.9, 0, 0x8a8f95); gable('siding', 0, 3, 0, 9, 1.8, 7, 0, sage);
    for (const u of [-2.8, 2.8]) plate('window', u, 0.9, 3.5, 1.3, 1.2, 0, { lit: 1 }); box('painted', 0, -0.1, 3.53, 1, 2.1, 0.12, { soft: true, tint: 0x3d5a4c }); box('deck', 0, -0.5, 4.6, 4.4, 0.42, 2.2, timber); light(0, 2.2, 4.2, 0xffb86b, 4, 8); box('painted', 8.2, -0.2, 4.4, 1.3, 0.9, 0.8, { tint: 0xb83a2c, kind: 'metal' }); stack(-6, 2, 2, 0.8); cars.push({ name: 'pickup', ...at(-9, -0.1, 5), turn: ot + 0.3, color: 0x47604f });

    // --- Alder Mill: the second relay ---
    from(-368, 8.05, 34); const tin = 0xa8b0ae, gold = 0xc2972f;
    box('dirt', 0, -0.5, 0, 92, 0.5, 130, { kind: 'gravel' }); box('dirt', 52, -0.56, 4, 16, 0.52, 9, { kind: 'gravel' });
    box('tin', -20, 0, 18, 26, 7.5, 40, { kind: 'wall', tint: tin }); roof('tin', -20, 7.5, 18, 40, 26, 3, PI / 2, 0x8b928f); gable('tin', -20, 7.5, 18, 40, 2.9, 26, PI / 2, tin);
    for (const y of [2.6, 4.6, 6.4]) box('metal', -6.9, y, 18, 0.2, 0.16, 38, { hold: true, kind: 'ledge', tint: 0x6f5a48 }); box('shutter', -6.94, 0, 18, 0.1, 5, 6, { soft: true, tint: 0x9a6a3a }); sign(-6.9, 5.7, 6, 9, 1.4, 'ALDER MILL', { back: 0xd8d0b8, ink: '#4a2c1c', font: 'wide' }, PI / 2);
    box('tin', 18, 0, -28, 18, 5.2, 24, { kind: 'wall', tint: 0xb59a7c }); box('tar', 18, 5.2, -28, 18.6, 0.24, 24.6); vent(15, 5.44, -32); vent(21, 5.44, -24, 0.3); pipe(18, -15.9, 5.8, 0); for (const y of [1.9, 3.7]) box('metal', 18, y, -15.9, 18, 0.14, 0.18, { hold: true, kind: 'ledge', tint: 0x6f5a48 });
    // A conveyor up to the silo.
    box('belt', 6, 0.6, 3, 1.7, 0.22, 34, { rise: 10.7, turn: PI, kind: 'metal' }); for (const s of [-0.9, 0.9]) box('metal', 6 + s, 0.95, 3, 0.07, 0.1, 34, { rise: 10.7, turn: PI, soft: true, tint: gold }); for (const [v, h] of [[12, 3], [2, 6.2], [-8, 9.3]]) for (const s of [-0.95, 0.95]) box('metal', 6 + s, 0, v, 0.2, h, 0.2, { tint: 0x6b7370 });
    draw.push({ look: 'silo', ...at(6, 0, -18.4), w: 7.4, h: 15, d: 7.4, turn: 0 }); for (const t of [0, PI / 4]) box('void', 6, 0, -18.4, 5.6, 15, 5.6, { turn: t, kind: 'metal' });
    from(-362, 8.05, 15.6); square('metal', 11.2, 4.5, 1.5, 0.12, deck); ladder(0, 11.4, 3.95, 3.8, 0); from(-368, 8.05, 34);
    // The crane over the yard.
    from(-331, 8.05, 57); for (const [u, v] of [[-2.9, -2.9], [2.9, -2.9], [2.9, 2.9], [-2.9, 2.9]]) box('metal', u, 0, v, 0.4, 20, 0.4, { tint: gold }); for (const y of [4, 8, 12, 16]) square('metal', y - 0.1, 2.9, 0.22, 0.2, { tint: gold, kind: 'metal' });
    const up = climber(0, [4, 8, 12, 16], 20, 3.5, 2, 0x59635f); box('metal', 0, 19.88, 0, 7, 0.12, 7, deck); railing(19.9, 3.47, up, gold); box('metal', -20.4, 20.3, 0, 34, 0.5, 0.9, { tint: gold, kind: 'metal' }); box('painted', 1.4, 20, 1.6, 2.2, 2.3, 2.2, { tint: gold, kind: 'metal' }); relay(2.6, 20, -2.4, -PI / 2, 'Mill crane', 'two');
    light(0, 23.4, 0, 0xff3426, 9, 26); light(1, 22, -2, 0xffd9a6, 5, 9); box('metal', -29, 13, 0, 0.06, 7.3, 0.06, { soft: true, tint: 0x222222 }); box('metal', -29, 12.6, 0, 2.6, 0.4, 2.6, { kind: 'metal', tint: 0x7a3a2a }); cables.push({ a: at(-3.6, 22.4, 2.6), b: { x: -386, y: 8.05 + 12.8, z: 46 } });
    from(-368, 8.05, 34); box('metal', -18, 10, 12, 0.14, 2.9, 0.14, { soft: true, tint: 0x6b7370 }); light(-5, 5.6, 18, 0xffc98a, 14, 18); light(10, 5, -15, 0xffc98a, 8, 14);
    const pile = (u, v, n, long, turn = 0) => { for (let r = 0; r < n; r++) for (let i = 0; i < n - r; i++) { const a = (i - (n - r - 1) / 2) * 0.94; box('log', u + a * Math.cos(turn), r * 0.8, v - a * Math.sin(turn), 0.92, 0.92, long, { turn, kind: 'wood' }); } };
    pile(20, 44, 5, 10, PI / 2); pile(20, 56, 4, 10, PI / 2); pile(2, 50, 4, 12); pile(34, -4, 5, 9, 0.2); pile(38, -30, 3, 8, 1.2); stack(-4, -6, 3); stack(-2.6, -6.2, 2); stack(1, -5, 1); stack(26, -10, 2); cars.push({ name: 'cruiser', ...at(14, 0, 34), turn: 0.4, color: 0x8a7a52 });

    // --- The ridge relay ---
    from(428, 152.05, -384); const red = 0xc0483c, cream = 0xd8d4c8;
    box('slab', 0, -0.6, 0, 34, 0.62, 34, { kind: 'stone' }); box('stone', -10, 0, -8, 7, 3, 5.4, { tint: 0xb0aca0, kind: 'wall' }); box('tar', -10, 3, -8, 7.5, 0.2, 5.9); box('painted', -10, 0, -5.26, 1, 2.1, 0.08, { soft: true, tint: 0x8a2a22 }); sign(-10, 2.55, -5.22, 4.6, 0.5, 'ALDER RELAY · CHANNEL 3', { back: 0x2c2f31, ink: '#f2ead2', font: 'bold' }); light(-10, 2.6, -4.6, 0xffc98a, 6, 12); vent(-8, 3.2, -8);
    for (const [u, v] of [[-4, -4], [4, -4], [4, 4], [-4, 4]]) { box('metal', u, -0.4, v, 0.36, 26.8, 0.36, { tint: red }); box('slab', u, 0, v, 1.3, 0.5, 1.3, { kind: 'stone' }); }
    // Stairs fold back and forth inside the frame, then ladders go on.
    for (let n = 0; n < 6; n++) { const s = n % 2 ? -1 : 1, y = n * 4.4; box('stair', s * 1.5, y - (n ? 0.1 : 0.1), 0, 1.2, 0.1, 5, { rise: 4.4, turn: s > 0 ? 0 : PI, tint: 0x6b7370, kind: 'grate' }); if (n < 5) box('metal', 0, y + 4.3, s * 3.05, 4.4, 0.1, 1.14, deck); for (const o of [0.62, -0.62]) box('metal', s * 1.5 + o, y + 0.85, 0, 0.05, 0.06, 5, { rise: 4.4, turn: s > 0 ? 0 : PI, soft: true, tint: 0x59635f }); square('metal', y + 4.2, 4, 0.2, 0.2, { tint: n % 2 ? cream : red, kind: 'metal' }); if (n < 5) box('metal', 0, y + 4.4, s * 3.64, 4.4, 0.95, 0.05, { kind: 'rail', tint: 0x59635f }); }
    box('metal', 1.9, 26.3, 0, 5, 0.1, 8.8, deck); box('metal', -2.5, 26.3, -3.45, 3.8, 0.1, 1.9, deck); box('metal', -3.4, 26.3, 1, 2, 0.1, 7, deck); box('metal', -1.6, 26.3, 3.7, 2, 0.1, 1.4, deck); railing(26.3, 4.4, 9, red);
    for (const [u, v] of [[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]]) box('metal', u, 26.4, v, 0.22, 17.6, 0.22, { tint: cream }); for (const y of [30.5, 34.5, 38.5]) square('metal', y, 1.1, 0.14, 0.14, { tint: red, kind: 'metal' });
    const last = climber(26.4, [30.6, 35, 39.4], 44, 1.8, 0, 0x59635f); box('metal', 0, 43.88, 0, 3.6, 0.12, 3.6, deck); railing(43.9, 1.77, last, red); box('metal', 0, 44, 0, 0.34, 11, 0.34, { tint: cream }); relay(1.2, 44, -1.35, -0.6, 'Ridge relay', 'three');
    light(0, 55.4, 0, 0xff3426, 16, 60); light(0, 46.6, 1, 0xffd9a6, 5, 10); for (const [u, y, v] of [[-2.2, 33, 0], [0, 38, 2.2]]) draw.push({ look: 'dish', ...at(u, y, v), w: 2, h: 2, d: 0.6, turn: u ? -PI / 2 : 0 });
    const low = land.grid(330, -330); cables.push({ a: at(-1.9, 46.4, 1), b: { x: 330, y: low + 4.4, z: -330 } }); from(330, low, -330); box('log', 0, -1, 0, 0.4, 5.6, 0.4, timber);

    // --- The tunnel at the end of Main Street, closed ---
    from(0, 5, 536); box('slab', -9, 0, 0, 6, 8, 12, { kind: 'wall' }); box('slab', 9, 0, 0, 6, 8, 12, { kind: 'wall' }); box('slab', 0, 6.2, 0, 24, 3.4, 12, { kind: 'wall' }); box('black', 0, 0, 1, 12, 6.2, 8); const orange = { back: 0xd9741c, ink: '#151515', font: 'heavy' };
    sign(0, 7.7, -6.06, 10, 1.2, 'ALDER TUNNEL', { back: 0x6d6a62, ink: '#e9e3d0', font: 'wide' }, PI); sign(0, 1.6, -5.42, 3, 1.1, 'ROAD CLOSED', orange, PI); box('painted', 0, 0.5, -5.2, 10.5, 1, 0.2, { tint: 0xd9741c, kind: 'metal' });
    from(118, 0.9, 92, 0.9); box('deck', 0, -0.2, -8, 2.4, 0.16, 24, timber); for (const v of [-18, -12, -6, 0]) for (const s of [-1.1, 1.1]) box('logs', s, -5, v, 0.2, 5.8, 0.2, timber);

    // Guard rails on the steep side of bends. A board can grind them.
    const rails = land.rails = [], height = (x, z) => land.natural[clamp(Math.round((z + HALF) / STEP), 0, GRID - 1) * GRID + clamp(Math.round((x + HALF) / STEP), 0, GRID - 1)];
    for (const [line, half, every] of [[land.roads[1].line, 3.2, 12], [land.roads[0].line, 3.7, 14]]) for (let i = 6; i < line.length - 8; i += every) {
      const p = line[i], sides = [1, -1].map((s) => height(p.x - p.tz * s * 16, p.z + p.tx * s * 16)), side = sides[0] < sides[1] ? 1 : -1, off = (half + 0.9) * side;
      if (p.y - Math.min(...sides) < 3.4) continue;
      for (let k = i; k < Math.min(line.length - 1, i + every); k++) {
        const a = line[k], b = line[k + 1], ax = a.x - a.tz * off, az = a.z + a.tx * off, bx = b.x - b.tz * off, bz = b.z + b.tx * off, long = Math.hypot(bx - ax, bz - az), turn = Math.atan2(bx - ax, bz - az);
        from((ax + bx) / 2, a.y, (az + bz) / 2, turn); draw.push({ look: 'guard', x: ox, y: oy + 0.42, z: oz, w: 0.08, h: 0.32, d: long + 0.04, turn, rise: b.y - a.y }); S.add(ox, oy - 0.4, oz, 0.16, 1.14, long, turn, { rise: b.y - a.y, kind: 'rail' });
        if (k % 2 === 0) draw.push({ look: 'metal', x: ax, y: a.y - 0.5, z: az, w: 0.1, h: 1.2, d: 0.14, turn, rise: 0, tint: 0x6f7370 }); rails.push({ a: { x: ax, y: a.y + 0.76, z: az }, b: { x: bx, y: b.y + 0.76, z: bz } });
      }
    }
    // Power poles on the lake road.
    const poles = land.poles = []; land.roads[0].line.forEach((p, i, line) => { if (i % 15 !== 8 || i > line.length - 5 || Math.hypot(p.x, p.z - 300) < 40) return; const x = p.x + p.tz * 9.4, z = p.z - p.tx * 9.4, y = land.grid(x, z); if (y < 1 || Math.hypot(x - 62, z - 250) < 30) return; from(x, y, z, Math.atan2(p.tx, p.tz)); box('log', 0, -1, 0, 0.3, 10.4, 0.3, timber); box('log', 0, 8.4, 0, 2.2, 0.16, 0.16, { soft: true }); poles.push({ ...at(0, 8.62, 0), turn: ot }); });

    // Tapes that somebody never brought back. Each stands in a place worth
    // reaching.
    from(50, 5.1, 398); tape(0, 24.9, 0, 'Vertigo Summer'); from(-17.5, 5.15, 417.5, WEST); tape(-3, hotel + 3.5, 6.6, 'Night Shift Hotel'); from(19.5, 5.15, 404, EAST); tape(6.4, fire + 7.25, -6, 'Ladder 9'); from(-20, 5.15, 390.5, WEST); tape(0, 13.1, 11.6, 'Coming Attractions'); from(18.5, 5.15, 430, EAST); tape(7, flats + 2.25, 3, 'The Tenants'); from(0, 5, 536); tape(0, 9.65, 0, 'Dead End'); from(62, 5.4, 250, -2.52); tape(0, 6, 4, 'Premium Unleaded');
    from(-368, 8.05, 34); tape(8, 13.05, 23, 'Cutting Edge'); tape(6, 15.05, -18.4, 'Grain'); tape(-20, 10.75, 2, 'Sawdust'); from(-52, 3.55, -222); tape(2.9, 6.65, -3.9, 'Smoke Signal'); tape(6.2, -2.75, 52, 'Gone Fishing'); from(428, 152.05, -384); tape(-10, 3.25, -8, 'Static'); from(92, 9.1, -264, 0.5); tape(0, 5.15, 0, 'The Neighbor'); from(118, 0.9, 92, 0.9); tape(0, 0, -18, 'Low Water');
    land.box = box;
  }
  // The forest, boulders and logs. Those near enough to reach are solid.
  function grow(land) {
    const random = dice(977), trees = land.trees = [], rocks = land.rocks = [], S = land.solids, far = (i, j) => land.roadFar[clamp(j, 0, GRID - 1) * GRID + clamp(i, 0, GRID - 1)];
    const built = (x, z, room) => FLAT.some(([cx, cz, hw, hd]) => Math.abs(x - cx) < hw + room && Math.abs(z - cz) < hd + room) || (Math.abs(x + 52) < 12 && z > -216 && z < -150) || (Math.abs(x - 62) < 34 && Math.abs(z - 228) < 24);
    for (let gx = -HALF + 4; gx < HALF - 4; gx += 7) for (let gz = -HALF + 4; gz < HALF - 4; gz += 7) {
      const x = gx + (random() - 0.5) * 7, z = gz + (random() - 0.5) * 7, pick = random(), size = random(), turn = random() * 6.28, r = Math.hypot(x, z), y = land.grid(x, z);
      if (y < 1.1 || r > 745) continue;
      const e = 2, steep = Math.hypot(land.grid(x + e, z) - land.grid(x - e, z), land.grid(x, z + e) - land.grid(x, z - e)) / (2 * e), thick = fbm(x / 62 + 5, z / 62 + 2, 3), road = far(Math.round((x + HALF) / STEP), Math.round((z + HALF) / STEP));
      const line = land.poles.some((p) => Math.hypot(p.x - x, p.z - z) < 4.5);
      if (road < 11.5 || line || built(x, z, 5)) continue;
      if (steep < 1.9 && pick < clamp((thick - (r > 420 ? 0.2 : 0.31)) * 3.6) * (y > 150 ? 0.35 : 1) * (road < 18 ? 0.6 : 1)) { const tall = 13 + size * size * 19, kind = Math.floor(turn * 7) % 3; trees.push({ x, y: y - 0.25, z, tall, kind, turn }); if (r < 640) { const w = tall * 0.021; S.add(x, y - 1, z, w * 2, 8, w * 2, turn, { kind: 'wood', tree: true }); } }
      else if (pick > 0.972 && steep < 1.1) { const name = ['boulder', 'moss1', 'moss2', 'moss3', 'moss4', 'stump', 'trunk'][Math.floor(size * 7)], big = { boulder: [1.28, 1.01, 1.84], moss1: [2.65, 1.31, 3.26], moss2: [1.81, 1.22, 3], moss3: [1.62, 0.6, 1.01], moss4: [1.57, 0.74, 1.42], stump: [1, 0.57, 1], trunk: [3.05, 0.29, 0.27] }[name], k = name === 'trunk' ? 2 : 0.9 + random() * 0.9; rocks.push({ name, x, y: y - 0.12 * k, z, turn, size: k }); S.add(x, y - 0.5, z, big[0] * k * 0.8, big[1] * k * 0.86 + 0.4, big[2] * k * 0.8, turn, { kind: name === 'stump' || name === 'trunk' ? 'wood' : 'stone' }); }
    }
    // Parked cars can be climbed on: a low box and a smaller one for the roof.
    for (const car of land.cars) { S.add(car.x, car.y, car.z, 1.76, 0.95, 4.3, car.turn - PI / 2, { kind: 'metal', car: true }); S.add(car.x, car.y, car.z, 1.4, 1.42, 2.1, car.turn - PI / 2, { kind: 'metal', car: true }); }
  }
  const SPAWN = { x: 6.4, y: 5.2, z: 339, turn: -PI / 2 }, CAR = { x: 2.6, y: 5.05, z: 330, turn: PI };
  return Object.freeze({ build, PLACES, SPAWN, CAR, noise, fbm, dice, smooth, lerp, clamp, SIZE });
});
