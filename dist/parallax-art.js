// Local print masters for the Parallax cases. Each canvas is baked once per texture.
const palettes = [
  ['#051622', '#247578', '#9ce8cf', '#ffbb68'],
  ['#160e23', '#814053', '#ff9773', '#ffdda3'],
  ['#06112d', '#294894', '#91deed', '#a4ffe4'],
  ['#121425', '#485369', '#ffbb74', '#ff7366'],
  ['#04191f', '#185455', '#62bdab', '#f6e19f'],
  ['#111327', '#664985', '#f0929b', '#a0f5ed'],
];
const palette = index => palettes[Math.abs(index | 0) % palettes.length];
const tau = Math.PI * 2;

function paper(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { alpha: false });
}

function blend(gradient, ...colors) {
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function ring(c, x, y, radius, color, width = 0) {
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  if (width) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}

function lettering(c, title) {
  const words = String(title || 'Untitled').trim().toUpperCase().split(/\s+/);
  let lines, size;
  for (size = 82; size >= 28; size -= 3) {
    c.font = 'bold ' + size + 'px Georgia, serif';
    lines = [''];
    for (const word of words) {
      const joined = (lines[lines.length - 1] + ' ' + word).trim();
      if (lines[lines.length - 1] && c.measureText(joined).width > 428) lines.push(word);
      else lines[lines.length - 1] = joined;
    }
    if (lines.length * size <= 180 || size === 28) break;
  }
  const step = Math.min(size, 180 / lines.length);
  c.fillStyle = '#fff6df';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((line, i) => c.fillText(line, 256, 139 + (i - (lines.length - 1) / 2) * step, 428));
}

export function coverPrint(title, year, index, image) {
  const c = paper(512, 768);
  const [ink, sky, mist, foil] = palette(index);
  if (image?.naturalWidth && image.naturalHeight) {
    const scale = Math.min(512 / image.naturalWidth, 768 / image.naturalHeight);
    const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
    c.fillStyle = ink;
    c.fillRect(0, 0, 512, 768);
    c.imageSmoothingQuality = 'high';
    c.drawImage(image, (512 - w) / 2, (768 - h) / 2, w, h);
    return c.canvas;
  }

  // Keep the skyline and the ink grain fixed when the focus moves.
  let seed = (index | 0) + 1531;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const horizon = 540, x = 164 + random() * 184, y = 357 + 56 * random();
  const radius = 68 + random() * 37;
  c.fillStyle = blend(c.createLinearGradient(0, 105, 0, horizon), ink, sky, mist);
  c.fillRect(0, 0, 512, horizon);
  for (let i = 0; i < 150; i++) {
    ring(c, 512 * random(), 440 * random(), 0.3 + random(), '#fffde272');
  }
  c.fillStyle = blend(c.createRadialGradient(x, y, radius, x, y, 296), foil + '9f', foil + '00');
  c.fillRect(0, 0, 512, horizon);
  for (const r of [1.1, 1.17, 1.85, 1.9]) ring(c, x, y, r * radius, foil + 'a0', 1);
  ring(c, x, y, radius, blend(c.createLinearGradient(0, y - radius, 0, y + radius), '#fffbe0', foil));
  ring(c, x, y - radius * 0.2, radius * 0.8, blend(c.createLinearGradient(0, y - radius, 0, y + radius), ink, sky));
  for (let i = 0; i < 9; i++) {
    const t = (i - 4) * 0.11;
    c.fillStyle = foil + '86';
    const base = y - radius * 1.03;
    c.fillRect(x + radius * 0.97 * t, base, 1, Math.max(232 - base, -39 - 64 * (1 - Math.abs(t) * 2)));
  }

  // Four receding ridgelines cut a channel for the reflection.
  for (let layer = 0; layer < 4; layer++) {
    c.beginPath();
    c.moveTo(0, horizon);
    for (let i = 0; i <= 32; i++) {
      const px = i * 16, d = Math.abs(px - x) / 256;
      const ridge = Math.sin(px * 0.031 + layer * 3 + (index | 0)) * 28 + random() * 18;
      c.lineTo(px, horizon - 74 + layer * 25 - d * (88 + ridge));
    }
    c.lineTo(512, horizon);
    c.closePath();
    c.fillStyle = blend(c.createLinearGradient(0, 380, 0, horizon), sky, ink);
    c.globalAlpha = 0.4 + 0.2 * layer;
    c.fill();
  }
  c.globalAlpha = 1;
  c.fillStyle = blend(c.createLinearGradient(0, horizon, 0, 692), sky, ink);
  c.fillRect(0, horizon, 512, 768 - horizon);
  for (let i = 0; i < 440; i++) {
    const depth = random() ** 2;
    const px = i % 3 ? x + (random() - 0.5) * (36 + depth * 150) : 512 * random();
    c.fillStyle = i % 3 ? foil + '88' : mist + '44';
    c.fillRect(px, horizon + 154 * depth, (random() - 0.5) * (27 + 48 * depth), 1);
  }
  c.strokeStyle = foil + 'a6';
  c.lineWidth = 1.5;
  c.strokeRect(21, 21, 470, 726);
  lettering(c, title);
  c.font = 'bold 29px Arial, sans-serif';
  c.fillStyle = foil;
  c.fillText(String(year || '').split('').join(' '), 256, 712, 160);
  for (const dx of [44, 344]) c.fillRect(dx, 711, 124, 2);
  const grain = c.getImageData(0, 0, 512, 768);
  for (let i = 0; i < grain.data.length; i += 4) {
    const noise = (random() - 0.5) * 13;
    grain.data[i] += noise;
    grain.data[i + 1] += noise;
    grain.data[i + 2] += noise;
  }
  c.putImageData(grain, 0, 0);
  return c.canvas;
}

export function spinePrint(title, year, index) {
  const c = paper(96, 864);
  const [ink, sky, , foil] = palette(index);
  c.fillStyle = blend(c.createLinearGradient(0, 0, 0, 864), sky, ink, ink, sky);
  c.fillRect(0, 0, 96, 864);
  c.fillStyle = foil;
  for (const y of [11, 85, 771, 851]) c.fillRect(12, y, 72, 2);
  ring(c, 48, 49, 21, foil, 2);
  ring(c, 48, 49, 15, foil);
  ring(c, 48, 44, 11, ink);
  c.font = 'bold 28px Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(year || ''), 48, 814, 73);
  c.fillStyle = blend(c.createLinearGradient(0, 0, 96, 0), '#0008', '#fff2', '#fff0', '#0001', '#0008');
  c.fillRect(0, 0, 96, 864);
  c.translate(48, 428);
  c.rotate(Math.PI / 2);
  c.fillStyle = '#fffae9';
  c.font = 'bold 51px Arial, sans-serif';
  c.fillText(String(title || 'Untitled').toUpperCase(), 0, 0, 636);
  return c.canvas;
}

export function discPrint() {
  const c = paper(768, 768);
  const spectrum = ['#102534', '#152d44', '#376789', '#9082ad', '#efaa8f', '#ffe0a4',
    '#98ddc4', '#73d2dc', '#325481', '#293052', '#182738', '#233f4f'];
  c.fillStyle = blend(c.createConicGradient(-0.29, 384, 384), ...spectrum, ...spectrum, spectrum[0]);
  c.fillRect(0, 0, 768, 768);
  const line = (r, color, width) => ring(c, 384, 384, r, color, width);
  line(384, blend(c.createRadialGradient(384, 384, 86, 384, 384, 384),
    '#031522df', '#03162465', '#a8eee911', '#0a1a3899', '#07162133'));
  for (let r = 117; r < 371; r += 1.95) line(r, '#b8fffb2e', 0.65);
  for (const r of [122, 179, 181, 266, 322, 362, 369]) line(r, '#050a243d', 1.6);
  line(378, '#d5f8ff8c', 9);
  line(374, '#152431', 4);
  line(115, '#acf3ed99', 3);
  line(104, '#031621a0', 13);
  line(92, '#b3fff398', 5);
  line(84, '#102535');
  line(76, '#83c3ca', 2);
  line(57, '#d5faff88', 5);
  return c.canvas;
}
