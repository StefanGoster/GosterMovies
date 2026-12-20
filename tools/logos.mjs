// Draws the three signs of the main menu: the GOSTBUSTERS ticket, VIBE and RU.
// Every letter is laid out here on a grid, so no font or outside artwork is
// needed. Run `node tools/logos.mjs` after a change. It writes the SVG files
// and dist/store-logo.js, which paints the same ticket on the signs in the shop.
import { writeFileSync } from 'node:fs';

// Block letters with cut corners, 100 high.
const LETTERS = {
  G: [62, [[62, 36], [62, 14], [48, 0], [14, 0], [0, 14], [0, 86], [14, 100], [48, 100], [62, 86], [62, 46], [32, 46], [32, 63], [41, 63], [41, 76], [37, 80], [25, 80], [21, 76], [21, 24], [25, 20], [37, 20], [41, 24], [41, 36]]],
  O: [62, [[14, 0], [48, 0], [62, 14], [62, 86], [48, 100], [14, 100], [0, 86], [0, 14]], [[25, 20], [21, 24], [21, 76], [25, 80], [37, 80], [41, 76], [41, 24], [37, 20]]],
  S: [62, [[62, 33], [62, 14], [48, 0], [14, 0], [0, 14], [0, 46], [12, 59], [37, 59], [41, 63], [41, 76], [37, 80], [25, 80], [21, 76], [21, 67], [0, 67], [0, 86], [14, 100], [48, 100], [62, 86], [62, 53], [50, 40], [25, 40], [21, 36], [21, 24], [25, 20], [37, 20], [41, 24], [41, 33]]],
  T: [58, [[0, 0], [58, 0], [58, 21], [39.5, 21], [39.5, 100], [18.5, 100], [18.5, 21], [0, 21]]],
  B: [62, [[0, 0], [48, 0], [61, 13], [61, 41], [53, 49], [62, 58], [62, 86], [48, 100], [0, 100]], [[21, 20], [21, 40], [36, 40], [40, 36], [40, 24], [36, 20]], [[21, 59], [21, 80], [37, 80], [41, 76], [41, 63], [37, 59]]],
  U: [62, [[0, 0], [21, 0], [21, 76], [25, 80], [37, 80], [41, 76], [41, 0], [62, 0], [62, 86], [48, 100], [14, 100], [0, 86]]],
  E: [54, [[0, 0], [54, 0], [54, 20], [21, 20], [21, 40], [47, 40], [47, 59], [21, 59], [21, 80], [54, 80], [54, 100], [0, 100]]],
  R: [63, [[0, 0], [48, 0], [62, 14], [62, 46], [52, 57], [63, 100], [41, 100], [32, 61], [21, 61], [21, 100], [0, 100]], [[21, 20], [21, 42], [37, 42], [41, 38], [41, 24], [37, 20]]],
  V: [62, [[0, 0], [21, 0], [31, 64], [41, 0], [62, 0], [43, 100], [19, 100]]],
  I: [21, [[0, 0], [21, 0], [21, 100], [0, 100]]],
  D: [62, [[0, 0], [46, 0], [62, 16], [62, 84], [46, 100], [0, 100]], [[21, 20], [21, 80], [36, 80], [41, 75], [41, 25], [36, 20]]],
  C: [62, [[62, 36], [62, 14], [48, 0], [14, 0], [0, 14], [0, 86], [14, 100], [48, 100], [62, 86], [62, 64], [41, 64], [41, 76], [37, 80], [25, 80], [21, 76], [21, 24], [25, 20], [37, 20], [41, 24], [41, 36]]],
  L: [52, [[0, 0], [21, 0], [21, 80], [52, 80], [52, 100], [0, 100]]],
  ' ': [34],
};
const round = (n) => +n.toFixed(1);
// A word as one path. `bend` moves each point, so edges are cut finely first.
function word(text, { gap = 6, bend = (x, y) => [x, y] } = {}) {
  let x = 0, d = '';
  for (const letter of text) {
    const [width, ...rings] = LETTERS[letter];
    for (const ring of rings) {
      const points = [];
      ring.forEach(([ax, ay], i) => {
        const [bx, by] = ring[(i + 1) % ring.length], steps = Math.max(1, Math.ceil(Math.abs(bx - ax) / 12));
        for (let k = 0; k < steps; k++) points.push([x + ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps]);
      });
      d += 'M' + points.map(([px, py]) => bend(px, py).map(round).join(' ')).join('L') + 'Z';
    }
    x += width + gap;
  }
  return { d, width: x - gap };
}
const { width: plain } = word('GOSTBUSTERS');

// --- The ticket: 600 x 200, torn on the right, with a counterfoil on the left ---
const W = 600, H = 200;
function ticket() {
  let d = 'M22 14H578';
  const teeth = 11;
  for (let i = 0; i < teeth; i++) d += `L${i % 2 ? 590 : 566} ${round(14 + ((i + 0.5) * 172) / teeth)}`;
  d += 'L578 186H22V128A28 28 0 0 0 22 72Z';
  return d;
}
// The same outline as plain points, from -0.5 to 0.5 with y up, for a cut board.
function outline() {
  const teeth = 11, points = [[22, 14], [578, 14]];
  for (let i = 0; i < teeth; i++) points.push([i % 2 ? 590 : 566, 14 + ((i + 0.5) * 172) / teeth]);
  points.push([578, 186], [22, 186], [22, 128]);
  for (let i = 1; i < 12; i++) { const a = Math.PI / 2 - (i / 12) * Math.PI; points.push([22 + Math.cos(a) * 28, 100 + Math.sin(a) * 28]); }
  points.push([22, 72]);
  return points.map(([x, y]) => [+(x / W - 0.5).toFixed(4), +(0.5 - y / H).toFixed(4)]);
}
// The name swells toward both ends, like lettering on a marquee.
const left = 74, right = 548, scale = (right - left) / plain;
const name = word('GOSTBUSTERS', {
  bend(x, y) {
    const t = (x / plain) * 2 - 1, tall = 84 + 34 * t * t;
    return [left + x * scale, 36 + (y / 100) * tall];
  },
}).d;
const club = word('VIDEO CLUB', { gap: 17 });
const clubScale = 0.2, clubAt = (left + right) / 2 - (club.width * clubScale) / 2;
const small = word('VIDEO CLUB', { gap: 17, bend: (x, y) => [clubAt + x * clubScale, 143 + y * clubScale] }).d;
const gostbusters = { W, H, ticket: ticket(), inner: 'M40 27H562M40 173H562', name, club: small };

writeFileSync('dist/brand-gostbusters.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -8 ${W + 12} ${H + 16}" role="img" aria-labelledby="t"><title id="t">GOSTBUSTERS Video Club</title><defs><linearGradient id="b" x2="0" y2="1"><stop stop-color="#2566cf"/><stop offset=".55" stop-color="#1547a0"/><stop offset="1" stop-color="#0d3179"/></linearGradient><linearGradient id="y" x2="0" y2="1"><stop stop-color="#fff0a0"/><stop offset=".45" stop-color="#ffd42e"/><stop offset="1" stop-color="#f5ab12"/></linearGradient></defs><g transform="rotate(-2.5 300 100)"><path d="${gostbusters.ticket}" fill="url(#b)" stroke="#ffce2b" stroke-width="7" stroke-linejoin="round"/><path d="${gostbusters.inner}" stroke="#ffce2b" stroke-width="2.5" opacity=".75"/><path d="${name}" transform="translate(4 5)" fill="#071c49" fill-rule="evenodd"/><path d="${name}" fill="url(#y)" fill-rule="evenodd"/><path d="${small}" fill="#fff" fill-rule="evenodd"/></g></svg>\n`);

writeFileSync('dist/store-logo.js', `/* The GOSTBUSTERS ticket for the signs in the shop. Written by tools/logos.mjs. */
(() => {
  'use strict';
  const W = ${W}, H = ${H};
  const shapes = ${JSON.stringify({ ticket: gostbusters.ticket, inner: gostbusters.inner, name, club: small })};
  const paths = {};
  const path = (name) => (paths[name] ||= new Path2D(shapes[name]));
  // Paint the sign centred on x, y and \`wide\` across. \`flat\` leaves out the
  // ticket and keeps the lettering, for a board that has a colour of its own.
  function paint(ctx, x, y, wide, { flat = false, ink = null, tilt = 0, stretch = 1, club = true } = {}) {
    const scale = wide / (flat ? 474 : W);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(scale, scale * stretch);
    ctx.translate(flat ? -311 : -W / 2, flat ? (club ? -100 : -95) : -H / 2);
    const gradient = (top, middle, bottom) => {
      const fill = ctx.createLinearGradient(0, 20, 0, 175);
      fill.addColorStop(0, top); fill.addColorStop(0.5, middle); fill.addColorStop(1, bottom);
      return fill;
    };
    if (!flat) {
      ctx.fillStyle = gradient('#2566cf', '#1547a0', '#0d3179');
      ctx.fill(path('ticket'));
      ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = '#ffce2b'; ctx.stroke(path('ticket'));
      ctx.lineWidth = 2.5; ctx.globalAlpha = 0.75; ctx.stroke(path('inner')); ctx.globalAlpha = 1;
    }
    if (!ink) {
      ctx.save(); ctx.translate(4, 5); ctx.fillStyle = '#071c49'; ctx.fill(path('name'), 'evenodd'); ctx.restore();
    }
    ctx.fillStyle = ink || gradient('#fff0a0', '#ffd42e', '#f5ab12');
    ctx.fill(path('name'), 'evenodd');
    if (club) { ctx.fillStyle = ink || '#fff'; ctx.fill(path('club'), 'evenodd'); }
    ctx.restore();
  }
  window.GosterStoreLogo = Object.freeze({ W, H, outline: ${JSON.stringify(outline())}, paint });
})();
`);

// --- VIBE: one line of light at dusk, with the evening star over the i ---
const line = 'M8 22L26 66L44 22M62 42V66M82 22V66H98A11.5 11.5 0 0 0 98 43H82M82 43H96A10.5 10.5 0 0 0 96 22H82M148 22H124V66H148M124 44H143';
const star = 'M62 8C63.4 16.6 64.4 17.6 73 19C64.4 20.4 63.4 21.4 62 30C60.6 21.4 59.6 20.4 51 19C59.6 17.6 60.6 16.6 62 8Z';
writeFileSync('dist/brand-vibe.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 156 84" role="img" aria-labelledby="t"><title id="t">VIBE</title><defs><linearGradient id="d" gradientUnits="userSpaceOnUse" x1="6" y1="0" x2="150" y2="30"><stop stop-color="#ffd27a"/><stop offset=".36" stop-color="#ff8f9c"/><stop offset=".7" stop-color="#c58bff"/><stop offset="1" stop-color="#7fb4ff"/></linearGradient><filter id="g" x="-15%" y="-25%" width="130%" height="150%"><feGaussianBlur stdDeviation="3.4"/></filter></defs><path d="${line}" fill="none" stroke="url(#d)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity=".5" filter="url(#g)"/><path d="${line}" fill="none" stroke="url(#d)" stroke-width="6.4" stroke-linecap="round" stroke-linejoin="round"/><path d="${star}" fill="#fff6dc"/><path d="M30 78H126" stroke="url(#d)" stroke-width="2.4" stroke-linecap="round" opacity=".55"/></svg>\n`);

// --- RU: a constructivist poster: red disc, cream block letters, a black bar ---
const ru = word('RU', { gap: 8, bend: (x, y) => [38 + x * 0.62 - y * 0.14, 11 + y * 0.62] }).d;
writeFileSync('dist/brand-ru.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 84" role="img" aria-labelledby="t"><title id="t">RU</title><circle cx="42" cy="42" r="37" fill="#e02a2f"/><path d="M4 68L130 35V45L9 78Z" fill="#f3b53a"/><path d="${ru}" transform="translate(3 3)" fill="#14100f" fill-rule="evenodd"/><path d="${ru}" fill="#fbf0dc" fill-rule="evenodd"/></svg>\n`);
