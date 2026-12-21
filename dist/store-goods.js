/* Candy, snacks and cold drinks for GOSTBUSTERS. Every pack is a real shape:
   boxes with printed edges, bags that bulge, bottles and cans turned from
   their own outline. The printing comes from one sheet of product photographs
   on this PC, or is lettered in plain type when there is none. */
(() => {
  'use strict';

  // Where each product is on the 2048 pixel sheet, then its size in
  // centimetres. Flat packs add a depth and 0 for a box or 1 for a bag.
  // Round ones add their outline from top to bottom, as a share of the width.
  const SHEET = 2048;
  const GOODS = {
    evian: [3, 3, 151, 438, 8.61, 25, [0.358, 0.398, 0.389, 0.525, 0.781, 0.966, 0.976, 0.979, 0.982, 0.964, 0.91, 0.913, 0.994, 0.957, 0.861]],
    jellyjar: [160, 3, 256, 420, 14.64, 24, [0.743, 0.826, 0.836, 0.942, 1.0, 0.951, 0.95, 0.943, 0.936, 0.926, 0.92, 0.91, 0.93, 0.916, 0.825]],
    cheetos: [422, 3, 294, 418, 15.5, 22, 5, 1],
    sprite: [722, 3, 114, 411, 6.51, 23.5, [0.497, 0.552, 0.5, 0.631, 0.89, 0.996, 0.983, 0.979, 0.942, 0.899, 0.862, 0.905, 0.793, 0.948, 0.853]],
    coke: [842, 3, 117, 402, 6.7, 23, [0.282, 0.313, 0.348, 0.348, 0.88, 0.983, 1.0, 0.996, 0.996, 0.973, 0.922, 0.921, 1.0, 0.965, 0.869]],
    cokeold: [965, 3, 113, 402, 6.46, 23, [0.42, 0.467, 0.464, 0.685, 0.923, 0.972, 0.972, 0.972, 0.998, 0.941, 0.866, 0.843, 0.994, 0.964, 0.868]],
    dew: [1084, 3, 130, 402, 7.43, 23, [0.43, 0.477, 0.485, 0.884, 0.994, 0.994, 0.989, 0.989, 0.977, 0.864, 0.804, 0.847, 1.0, 0.966, 0.869]],
    dewred: [1220, 3, 134, 402, 7.65, 23, [0.364, 0.404, 0.423, 0.915, 0.959, 0.959, 0.959, 1.0, 0.897, 0.836, 0.805, 0.843, 0.995, 0.979, 0.882]],
    mug: [1360, 3, 135, 402, 7.72, 23, [0.375, 0.416, 0.508, 0.879, 0.996, 0.996, 0.992, 0.992, 0.992, 0.908, 0.839, 0.852, 0.987, 0.953, 0.858]],
    pepsi: [1501, 3, 116, 402, 6.66, 23, [0.232, 0.258, 0.779, 0.987, 0.996, 0.996, 0.996, 0.993, 0.913, 0.92, 0.905, 0.919, 0.996, 0.938, 0.844]],
    crush: [1623, 3, 136, 402, 7.8, 23, [0.361, 0.401, 0.51, 0.867, 0.994, 0.991, 0.991, 0.988, 0.994, 0.897, 0.811, 0.84, 0.991, 0.924, 0.832]],
    fanta: [1765, 3, 115, 402, 6.6, 23, [0.229, 0.255, 0.71, 0.949, 0.958, 0.948, 0.958, 1.0, 0.892, 0.792, 0.981, 0.957, 0.981, 0.91, 0.819]],
    redvines: [3, 447, 362, 402, 20.73, 23, [0.285, 0.316, 0.85, 0.986, 0.954, 0.95, 0.913, 0.906, 0.899, 0.889, 0.878, 0.868, 0.856, 0.743, 0.669]],
    pringles: [371, 447, 133, 402, 7.6, 23, [0.97, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]],
    doritos: [510, 447, 294, 399, 15.5, 21, 5, 1],
    pepsiglass: [810, 447, 111, 385, 6.36, 22, [0.434, 0.483, 0.407, 0.512, 0.593, 0.884, 0.988, 0.962, 0.962, 0.962, 0.962, 0.962, 0.966, 0.977, 0.879]],
    popsecret: [927, 447, 266, 380, 14, 20, 5, 0],
    orville: [1199, 447, 266, 353, 14, 18.6, 5, 0],
    arizona: [1471, 447, 125, 340, 7.14, 19.4, [0.84, 0.933, 0.996, 0.993, 0.989, 0.989, 0.985, 0.981, 0.981, 0.978, 0.974, 0.974, 0.97, 0.967, 0.87]],
    arizona2: [1602, 447, 116, 340, 6.63, 19.4, [0.849, 0.943, 0.883, 0.911, 0.934, 0.994, 0.981, 0.997, 0.994, 0.994, 0.981, 0.988, 0.981, 0.981, 0.883]],
    snapple: [1724, 447, 123, 332, 7.03, 19, [0.438, 0.486, 0.619, 0.871, 0.959, 0.884, 1.0, 0.982, 0.98, 0.98, 0.977, 0.982, 0.98, 0.992, 0.893]],
    reesesjar: [1853, 447, 181, 280, 10.36, 16, [0.839, 0.932, 0.966, 0.969, 0.999, 0.984, 0.968, 0.954, 0.938, 0.931, 0.918, 0.905, 0.821, 0.647, 0.583]],
    juicy: [3, 855, 360, 259, 15, 10.8, 2, 0],
    whoppers: [369, 855, 163, 258, 8.6, 13.6, 4, 0],
    fantacan: [538, 855, 103, 254, 5.86, 14.5, [0.841, 0.934, 1.0, 0.997, 0.997, 0.991, 0.991, 0.988, 0.985, 0.985, 0.979, 0.979, 0.976, 0.955, 0.859]],
    actii: [647, 855, 323, 247, 17, 13, 5, 0],
    peanut: [976, 855, 384, 240, 16, 10, 3, 1],
    redbull: [1366, 855, 82, 234, 4.71, 13.4, [0.871, 0.968, 0.965, 0.996, 0.961, 0.992, 0.996, 0.996, 0.98, 0.976, 0.996, 1.0, 0.996, 0.969, 0.872]],
    nerds: [1454, 855, 396, 216, 16.5, 9, 2.2, 0],
    tamales: [3, 1120, 384, 216, 16, 9, 2.2, 0],
    drp: [393, 1120, 112, 214, 6.4, 12.2, [0.771, 0.857, 0.984, 0.996, 0.994, 0.994, 0.994, 0.996, 0.992, 0.995, 0.99, 0.99, 0.99, 0.942, 0.848]],
    mugcan: [511, 1120, 113, 214, 6.44, 12.2, [0.779, 0.866, 0.991, 0.991, 0.996, 0.996, 0.991, 0.996, 1.0, 1.0, 0.996, 1.0, 1.0, 0.935, 0.841]],
    pepsican: [630, 1120, 114, 214, 6.48, 12.2, [0.733, 0.814, 0.945, 1.0, 0.994, 0.992, 0.986, 0.981, 0.981, 0.978, 0.972, 0.967, 0.967, 0.814, 0.733]],
    pepsinew: [750, 1120, 107, 214, 6.12, 12.2, [0.836, 0.929, 0.993, 0.997, 0.994, 0.997, 0.997, 0.997, 0.997, 0.997, 1.0, 0.997, 0.993, 0.989, 0.89]],
    diet: [863, 1120, 109, 214, 6.22, 12.2, [0.743, 0.825, 0.962, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0.958, 0.863]],
    cokecan: [978, 1120, 116, 214, 6.6, 12.2, [0.82, 0.95, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.95, 0.85]],
    mints: [1100, 1120, 384, 206, 16, 8.6, 2.2, 0],
    skittles: [1490, 1120, 396, 206, 16.5, 8.6, 2.8, 1],
    mike: [3, 1342, 360, 202, 15, 8.4, 2.2, 0],
    raisinets: [369, 1342, 336, 192, 14, 8, 2.2, 0],
    reeses: [711, 1342, 348, 192, 14.5, 8, 2.2, 0],
    sour: [1065, 1342, 384, 187, 16, 7.8, 2.4, 1],
    duds: [1455, 1342, 396, 178, 16.5, 7.4, 2.2, 0],
    twizzlers: [3, 1550, 408, 173, 17, 7.2, 2.4, 1],
    dots: [417, 1550, 396, 168, 16.5, 7, 2.2, 0],
    mms: [819, 1550, 360, 168, 15, 7, 2.4, 1],
    plenty: [1185, 1550, 396, 158, 16.5, 6.6, 2.2, 0],
    hersheys: [1587, 1550, 360, 144, 15, 6, 1, 1],
    kitkat: [3, 1729, 336, 144, 14, 6, 1.3, 1],
    butterfinger: [345, 1729, 408, 110, 17, 4.6, 1.8, 1],
    twix: [759, 1729, 312, 110, 13, 4.6, 1.8, 1],
    snickers: [1077, 1729, 336, 101, 14, 4.2, 2, 1],
    starburst: [1419, 1729, 360, 72, 15, 3, 2, 1]
  };
  const COLORS = { coke: '#b3161b', pepsi: '#1c4fa8', sprite: '#1f8f4a', dew: '#6fb52a', fanta: '#e8701a', crush: '#e8701a', evian: '#cfe2ee', mug: '#4a2517', drp: '#6d1a24' };

  // Plain lettering in every place of the sheet.
  function lettered(ctx, w) {
    const k = w / SHEET;
    ctx.fillStyle = '#3c3c42'; ctx.fillRect(0, 0, w, w);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    Object.entries(GOODS).forEach(([name, [x, y, wide, tall]], i) => {
      ctx.fillStyle = COLORS[name] || 'hsl(' + (i * 47) % 360 + ' 62% 38%)'; ctx.fillRect(x * k, y * k, wide * k, tall * k);
      ctx.fillStyle = '#fff6d8'; ctx.font = 'italic 900 ' + Math.min(wide / 3.4, tall / 2.4) * k + 'px Arial';
      ctx.fillText(name.toUpperCase(), (x + wide / 2) * k, (y + tall / 2) * k, wide * 0.86 * k);
    });
  }

  function pile(THREE) {
    const position = [], normal = [], uv = [], index = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    // Local axes: x to the right of the print, y up, z out of the front.
    const frame = (x, y, z, turn, lean) => {
      const s = Math.sin(turn), k = Math.cos(turn), ls = Math.sin(lean), lk = Math.cos(lean);
      return (u, v, d, point) => { const up = v * lk - d * ls, out = v * ls + d * lk; return [k * u + s * out + (point ? x : 0), up + (point ? y : 0), -s * u + k * out + (point ? z : 0)]; };
    };
    const spot = (g, u, v) => [(g[0] + g[2] * u) / SHEET, 1 - (g[1] + g[3] * (1 - v)) / SHEET];
    function grid(at, g, points, uvs, columns, rows, closed) {
      const base = position.length / 3;
      for (let i = 0; i < points.length; i++) { position.push(...at(...points[i], true)); uv.push(...spot(g, ...uvs[i])); }
      const first = index.length;
      for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) { const p = base + j * (columns + 1) + i, q = p + columns + 1; index.push(p, p + 1, q + 1, p, q + 1, q); }
      // Smooth normals inside one surface.
      const sums = new Float32Array(points.length * 3);
      for (let i = first; i < index.length; i += 3) {
        const [p, q, r] = [index[i], index[i + 1], index[i + 2]];
        a.fromArray(position, p * 3); b.fromArray(position, q * 3).sub(a); c.fromArray(position, r * 3).sub(a); b.cross(c);
        for (const n of [p, q, r]) { sums[(n - base) * 3] += b.x; sums[(n - base) * 3 + 1] += b.y; sums[(n - base) * 3 + 2] += b.z; }
      }
      for (let i = 0; i < points.length; i++) { a.fromArray(sums, i * 3).normalize(); normal.push(a.x, a.y, a.z); }
      return closed;
    }
    function pack(name, x, y, z, turn = 0, lean = 0, scale = 1, whole = false) {
      const g = GOODS[name];
      if (!g) return;
      const w = g[4] * scale / 100, h = g[5] * scale / 100, at = frame(x, y, z, turn, lean);
      if (Array.isArray(g[6])) {
        // A half turn is enough: nobody sees the back of the shelf.
        const points = [], uvs = [], outline = g[6], turns = whole ? 24 : 10, r = w / 2, sweep = Math.PI * (whole ? 2 : 1.1);
        outline.slice().reverse().forEach((part, j) => {
          const v = j / (outline.length - 1);
          for (let i = 0; i <= turns; i++) { const t = (i / turns - 0.5) * sweep, s = Math.sin(t); points.push([s * r * part, v * h, Math.cos(t) * r * part]); uvs.push([0.5 + s * part * 0.455, 0.006 + v * 0.988]); }
        });
        // A lid, seen from above.
        grid(at, g, points, uvs, turns, outline.length - 1);
        const lid = [], flat = [];
        for (const part of [outline[0], 0]) for (let i = 0; i <= turns; i++) { const t = (i / turns - 0.5) * sweep; lid.push([Math.sin(t) * r * part, h, Math.cos(t) * r * part]); flat.push([0.5 + Math.sin(t) * part * 0.2, 0.972 + Math.cos(t) * part * 0.008]); }
        grid(at, g, lid, flat, turns, 1);
        return;
      }
      const d = g[6] * scale / 100, e = d / 2;
      if (g[7]) {
        const columns = 8, rows = 5, front = [], back = [], uvs = [];
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) {
          const u = i / columns, v = j / rows, p = Math.abs(u * 2 - 1), q = Math.abs(v * 2 - 1), full = Math.pow((1 - p ** 3) * (1 - q ** 4), 0.6);
          const crease = Math.sin(u * 31 + name.length) * Math.sin(v * 23) * d * 0.045 * full;
          front.push([(u - 0.5) * w, v * h, e * full + crease]); back.push([(0.5 - u) * w, v * h, -e * full]); uvs.push([0.004 + u * 0.992, 0.006 + v * 0.988]);
        }
        grid(at, g, front, uvs, columns, rows); grid(at, g, back, uvs, columns, rows);
        return;
      }
      const face = (corners, uvs) => grid(at, g, corners, uvs, 1, 1), l = -w / 2, r = w / 2;
      face([[l, 0, e], [r, 0, e], [l, h, e], [r, h, e]], [[0.004, 0.006], [0.996, 0.006], [0.004, 0.994], [0.996, 0.994]]);
      // The edges carry on the print around the corner.
      face([[r, 0, e], [r, 0, -e], [r, h, e], [r, h, -e]], [[0.99, 0.01], [0.955, 0.01], [0.99, 0.99], [0.955, 0.99]]);
      face([[l, 0, -e], [l, 0, e], [l, h, -e], [l, h, e]], [[0.045, 0.01], [0.01, 0.01], [0.045, 0.99], [0.01, 0.99]]);
      face([[l, h, e], [r, h, e], [l, h, -e], [r, h, -e]], [[0.01, 0.985], [0.99, 0.985], [0.01, 0.93], [0.99, 0.93]]);
    }
    const mesh = (mat, own) => {
      const geometry = own(new THREE.BufferGeometry());
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(index);
      return new THREE.Mesh(geometry, mat);
    };
    return { pack, mesh };
  }

  function build({ THREE, scene, own, box, sheet, texture, pictured, basic, dice, mats }) {
    const random = dice(64), { blue, rack, cream } = mats, WEST = -Math.PI / 2, EAST = Math.PI / 2;
    const print = pictured('goods', 1024, 1024, lettered), jitter = (much) => (random() - 0.5) * much;
    const tags = (words, w = 1024) => basic(texture(w, 48, (ctx, wide, tall) => {
      ctx.fillStyle = '#16407f'; ctx.fillRect(0, 0, wide, tall);
      const step = wide / words.length;
      words.forEach((word, i) => {
        const x = step * (i + 0.5); ctx.fillStyle = '#fbf3d6'; ctx.fillRect(x - 46, 5, 92, 38); ctx.fillStyle = '#b3161b'; ctx.fillRect(x - 46, 5, 92, 5);
        ctx.fillStyle = '#16253f'; ctx.font = '900 27px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(word, x, 28);
      });
    }), { color: '#d8d2c8' });

    // --- The candy rack, facing the aisle ---------------------------------
    const shelf = pile(THREE), rows = [
      ['actii', 'orville', 'popsecret', 'doritos', 'cheetos'],
      ['skittles', 'peanut', 'sour', 'twizzlers', 'mms'],
      ['mike', 'tamales', 'raisinets', 'dots', 'whoppers'],
      ['nerds', 'duds', 'mints', 'reeses', 'plenty'],
    ];
    const prices = [['1.99', '2.49', '2.29', '1.79', '1.79'], ['99¢', '1.29', '99¢', '99¢', '89¢'], ['99¢', '1.19', '1.19', '99¢', '1.29'], ['1.19', '1.19', '1.29', '1.19', '99¢']];
    rows.forEach((row, level) => {
      const y = 0.17 + level * 0.25;
      box(2.63, y, 3.49, 0.43, 0.025, 0.9, rack);
      box(2.415, y + 0.02, 3.49, 0.015, 0.057, 0.9, blue);
      for(let i=0;i<=5;i++)box(2.595,y+.031,3.06+i*.172,.304,.033,.004,mats.steel);
      for(const dz of [-.434,.434])box(2.613,y+.059,3.49+dz,.382,.095,.011,blue);
      box(2.414,y+.051,3.49,.011,.004,.888,mats.steel);
      sheet(2.4065, y + 0.02, 3.49, 0.88, 0.044, tags(prices[level]), WEST);
      row.forEach((name, i) => {
        const [, , , , , tall, depth] = GOODS[name] || [0, 0, 0, 0, 0, 10, 2], z = 3.146 + i * 0.172, high = tall < 10 && level === 3 || tall < 9.5 && level === 2 ? 2 : 1;
        const deep = Math.max(1, Math.min(5, Math.floor(0.3 / (depth / 100 + 0.012)))), gap = 0.3 / deep;
        for (let d = deep - 1; d >= 0; d--) for (let k = 0; k < high; k++) {
          if(level===3&&i===2&&d<2)continue;
          // Somebody already took one here and there.
          if (d === 0 && k === high - 1 && random() > 0.86) continue;
          const bag = level === 1;
          shelf.pack(name, 2.435 + depth / 200 + d * gap + (bag ? 0.02 : 0), y + 0.0135 + k * (tall / 100 + 0.001), z + jitter(0.006), WEST + jitter(bag ? 0.1 : 0.05), bag ? -0.12 + jitter(0.06) : 0, 0.985);
        }
      });
    });

    // --- Chocolate bars by the till, tilted towards the customer ------------
    const top = 1.184, cx = 4.3, cz = 4.66;
    for (let step = 0; step < 2; step++) {
      const y = top + step * 0.075, z = cz + 0.06 - step * 0.115;
      box(cx, y + 0.006, z, 0.66, 0.012, 0.12, blue); box(cx, y + 0.022, z + 0.058, 0.66, 0.034, 0.006, blue);
      for (const side of [-0.333, 0.333]) box(cx + side, y + 0.03, z, 0.006, 0.06, 0.12, blue);
      // A support bracket at each end carries the rear row off the
      // laminate. Label rails, card dividers and a retaining wire.
      if(step){
        for(const side of [-1,1])box(cx+.317*side,top+.037,z,.013,.075,.107,mats.navy);
        box(cx,top+.037,z-.05,.633,.075,.008,mats.navy);
      }
      for(const d of [-.166,0,.166])box(cx+d,y+.024,z,.002,.034,.11,mats.rack);
      box(cx,y+.04,z+.058,.663,.003,.005,mats.steel);
      box(cx,y+.039,z-.057,.66,.071,.006,mats.navy);
      ['hersheys', 'snickers', 'twix', 'butterfinger', 'kitkat', 'starburst', 'juicy', 'hersheys'].slice(step * 4, step * 4 + 4).forEach((name, i) => {
        const [, , , , , tall] = GOODS[name] || [0, 0, 0, 0, 0, 5];
        if (!step && i===2) {box(cx+.083,y+.014,z,.153,.002,.102,rack);return;}
        for (let k = 0; k < (step&&i===1?1:3); k++) shelf.pack(name, cx - 0.249 + i * 0.166 + jitter(0.005), y + 0.014, z - 0.022 + k * 0.024 + (step&&i===1?.047:0), jitter(0.07)+(step&&i===1?.12:0), -0.3, (name === 'juicy' ? 0.8 : 0.94) * Math.min(1, 9 / tall));
      });
    }
    sheet(cx, top + 0.022, cz + 0.1215, 0.65, 0.032, tags(['59¢', '59¢', '59¢', '65¢']));
    sheet(cx, top + 0.097, cz + 0.0065, 0.65, 0.032, tags(['55¢', '49¢', '35¢', '59¢']));
    // Tubs to share.
    for (const [name, x, z, turn] of [['redvines', 6.727, 4.679, 0.1], ['jellyjar', 6.533, 4.709, -0.2], ['reesesjar', 6.526, 4.556, 0.15]]) shelf.pack(name, x, top, z, turn, 0, 1, true);
    const stock = shelf.mesh(own(new THREE.MeshStandardMaterial({ map: print, roughness: 0.36, envMapIntensity: 0.9 })), own);
    stock.castShadow = stock.receiveShadow = true;
    scene.add(stock);

    // --- The drinks cooler: a lit cabinet with room inside -------------------
    const x = -7.36, z = 4.1, cold = pile(THREE), inside = own(new THREE.MeshBasicMaterial({ color: '#cfdde6' })), shade = own(new THREE.MeshBasicMaterial({ color: '#8fa3b2' })), glow = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4fbff').multiplyScalar(1.5) }));
    box(x - 0.31, 1.02, z, 0.04, 1.94, 0.72, cream); box(x, 0.13, z, 0.66, 0.16, 0.72, cream); box(x, 1.885, z, 0.66, 0.21, 0.72, cream);
    for (const dz of [-0.345, 0.345]) box(x, 1.0, z + dz, 0.66, 1.6, 0.03, cream);
    sheet(x - 0.286, 1.0, z, 0.66, 1.58, inside, EAST);
    sheet(x, 1.0, z - 0.328, 0.6, 1.58, shade, 0); sheet(x, 1.0, z + 0.328, 0.6, 1.58, shade, Math.PI);
    sheet(x, 1.778, z, 0.6, 0.66, inside, 0, Math.PI / 2);
    for (const dz of [-0.318, 0.318]) box(x + 0.27, 1.0, z + dz, 0.022, 1.52, 0.014, glow);
    const levels = [
      ['evian', 'evian', 'snapple', 'snapple', 'arizona', 'arizona', 'arizona2', 'arizona2'],
      ['sprite', 'sprite', 'sprite', 'crush', 'crush', 'fanta', 'fanta'],
      ['coke', 'coke', 'cokeold', 'cokeold', 'pepsi', 'pepsi', 'pepsi', 'pepsi'],
      ['dew', 'dew', 'dew', 'dewred', 'dewred', 'mug', 'mug'],
      ['cokecan', 'cokecan', 'pepsican', 'pepsican', 'diet', 'drp', 'drp', 'mugcan'],
    ], wire = own(new THREE.MeshBasicMaterial({ color: '#9fb0bc' }));
    levels.forEach((level, j) => {
      const y = 0.215 + j * 0.315, wide = 0.62 / level.length;
      for(const s of [-1,1]){
        box(x,y+.045,z+s*.313,.55,.005,.006,mats.steel);
        box(x-.172,y+.023,z+s*.313,.008,.045,.007,wire);
      }
      box(x, y, z, 0.56, 0.008, 0.65, wire); box(x + 0.282, y + 0.012, z, 0.008, 0.036, 0.65, wire);
      sheet(x + 0.2875, y + 0.012, z, 0.64, 0.032, tags(level.length > 7 ? ['99¢', '1.09', '99¢', '1.09'] : ['1.09', '1.09', '1.19'], 640), EAST);
      for (let d = 2; d >= 0; d--) level.forEach((name, i) => {
        if (d === 0 && random() > 0.9) return;
        const at = z + 0.31 - wide * (i + 0.5);
        cold.pack(name, x + 0.225 - d * 0.085, y + 0.005, at + jitter(0.006), EAST + jitter(0.5), 0, 1, d===0);
        if (j === 4) cold.pack(name, x + 0.225 - d * 0.085, y + 0.128, at + jitter(0.006), EAST + jitter(0.5),0,1,d===0);
      });
    });
    // Keep the labels luminous in the cabinet while retaining shape
    // around each shoulder. A basic unlit material erases the curved edges.
    const bottles=cold.mesh(own(new THREE.MeshStandardMaterial({
      map:print,color:'#778999',emissiveMap:print,emissive:'#839baa',emissiveIntensity:.92,
      metalness:.035,roughness:.318,envMapIntensity:.58
    })),own);
    bottles.name='Chilled drinks';scene.add(bottles);
    const mist=texture(384,768,(c,w,h)=>{
      const seed=dice(1838);
      c.fillStyle='#e0f4ff12';c.fillRect(0,0,w,h);
      for(const side of [-1,1]){
        const g=c.createLinearGradient(side<0?0:w,0,side<0?59:w-59,0);
        g.addColorStop(0,'#d0e6e85f');g.addColorStop(1,'#d4dfe500');
        c.fillStyle=g;c.fillRect(0,0,w,h);
      }
      for(let i=0;i<1280;i++){
        const x=seed()*w,y=seed()*h,r=.22+seed()**3*1.76;
        if(Math.min(x,w-x)>67&&seed()>.14)continue;
        c.fillStyle='#374d5533';c.beginPath();c.ellipse(x,y,r,r*1.3,0,0,Math.PI*2);c.fill();
        c.fillStyle='#fffdf0a1';c.fillRect(x-r*.47,y-r*.59,r*.75,r*.64);
      }
    });
    const pane=sheet(x+.338,.98,z,.62,1.54,own(new THREE.MeshStandardMaterial({
      color:'#d5e8ec',map:mist,transparent:true,opacity:.72,roughness:.13,envMapIntensity:1.44,depthWrite:false
    })),EAST);
    pane.receiveShadow = false; pane.renderOrder = 3;
  }

  window.GosterStoreGoods = Object.freeze({ build, GOODS });
})();
