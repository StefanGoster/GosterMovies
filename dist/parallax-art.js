// Local print masters for the Parallax cases. Each canvas is baked once per texture.
const palettes = [
  ['#261d16', '#83623c', '#f5d2a7', '#ffbb68'],
  ['#271513', '#814132', '#ff9773', '#ffdda3'],
  ['#172118', '#576b44', '#dfd397', '#ffefcd'],
  ['#241914', '#775647', '#ffbb74', '#ff7366'],
  ['#24180e', '#96622d', '#ceab67', '#f6e19f'],
  ['#221315', '#743435', '#f09284', '#ffe8cf'],
];
const palette = index => palettes[Math.abs(index | 0) % palettes.length];
const tau = Math.PI * 2;

function paper(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d', { alpha: false });
}

// Grain is independent of the design. Print it as a repeatable ink pass
// instead of making the browser read every cover back from the GPU.
let grain;
function inkGrain(ctx, opacity) {
  if (!grain) {
    const c = paper(193, 233), image = c.createImageData(193, 233);
    let seed = 17;
    for (let i = 0; i < image.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      image.data.fill(seed >>> 24, i, i+3);
      image.data[i+3] = 255;
    }
    c.putImageData(image, 0, 0);
    grain = c.canvas;
  }
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = ctx.createPattern(grain, 'repeat');
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.restore();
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
  inkGrain(c, .05);
  return c.canvas;
}

// Three more original print plates for the collection rooms. Keep text
// live until upload so a title without usable artwork is still identifiable.
function imprint(c, title, centerY, size, font, color, left = false) {
  const words = String(title || 'Untitled').trim().split(/\s+/);
  const lines = [];
  for (; size > 0; size -= 2) {
    c.font = font.replace('$', size);
    lines.length = 0;
    let run = '';
    for (const word of words) {
      if (run && c.measureText(run + ' ' + word).width > 454) {
        lines.push(run);
        run = '';
      }
      run += (run ? ' ' : '') + word;
    }
    lines.push(run);
    if (size * lines.length < 183 || size <= 30) break;
  }
  c.fillStyle = color;
  c.textAlign = left ? 'left' : 'center';
  c.textBaseline = 'middle';
  const step = Math.min(177 / lines.length, size);
  lines.forEach((line, i) => c.fillText(line, left ? 29 : 256, centerY + (i - (lines.length - 1) / 2) * step, 454));
}

function block(c, color, ...points) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function midnight(c, title, random) {
  // Pools of sodium light continue down the wet avenue. High-rise windows
  // get smaller towards the vanishing point between the buildings.
  c.fillStyle = blend(c.createLinearGradient(0,0,0,485), '#071027','#153952','#fc6426','#ffdd74');
  c.fillRect(0,0,512,485);
  c.fillStyle = blend(c.createLinearGradient(0,476,0,726), '#762b17','#2f1320','#090d22','#060a19');
  c.fillRect(0,476,512,292);
  for (let row = 0; row < 3; row++) {
    const size = 22 + row * 21;
    for (let x = -12; x < 512; x += size) {
      const distance = Math.abs(x + size / 2 - 285);
      const roof = Math.floor(382 - distance * (1.12 + .27 * row) - random() * 123);
      if (distance < row * 78 + 31) continue;
      c.fillStyle = ['#8e3a36','#342035','#070f23'][row];
      c.fillRect(x, roof, size - 1, 479 - roof);
      c.fillRect(x + size*.3, roof-18, size*.3, 19);
      c.fillRect(x + size*.44, roof-72, 2, 55);
      for (let bx=x+4;bx<x+size-4;bx+=5+row) for(let by=roof+6;by<460;by+=9+row*3) {
        if (random() > .44) continue;
        c.fillStyle = random() > .28 ? '#ffbf58' : '#7fabb8';
        c.globalAlpha = .2 + .65*random();
        c.fillRect(bx,by,2.5+row,3+row);
      }
      c.globalAlpha = 1;
    }
  }
  for (let i=0; i<1800; i++) {
    const depth = random() ** 2;
    const x = 280 + (random()-.5) * (136 + depth*590);
    c.fillStyle = i%3 ? '#f9a64f85' : '#fff0ae80';
    c.fillRect(x,476 + depth*111,random()*17, .74 + depth);
  }
  // A single figure under a vermilion umbrella.
  const ink = '#050919';
  block(c,ink,259,384,282,387,293,418,303,462,284,464,279,505,273,506,268,462,254,509,247,509,254,460,236,456,252,403);
  ring(c,270,382,14,ink);
  c.strokeStyle=ink; c.lineWidth=3;
  c.beginPath(); c.moveTo(260,330); c.lineTo(251,419); c.stroke();
  c.fillStyle = blend(c.createLinearGradient(0,323,0,386),'#ff8d38','#fe1722','#980520');
  c.beginPath(); c.moveTo(160,359); c.bezierCurveTo(193,292,326,308,351,385);
  for (const x of [310,266,210,160]) c.quadraticCurveTo(x+20,330+(x-160)*.15,x,359+(x-160)*.14);
  c.fill();
  c.strokeStyle='#fff4c254'; c.lineWidth=.9; c.beginPath();
  for(let i=0;i<750;i++){
    const x = random()*540, y = random()*545;
    c.moveTo(x,y); c.lineTo(x-4,y+random()*24);
  }
  c.stroke();
  c.fillStyle = blend(c.createLinearGradient(0,502,0,611),'#060a1900','#060a19');
  c.fillRect(0,502,512,266);
  imprint(c,title.toUpperCase(),617,104,'italic 900 $px "Arial Black", Arial, sans-serif','#ffcf63');
}

function cutPaper(c, title) {
  const ink = '#151919', stock = '#f4e7ca', red = '#ed391c';
  c.fillStyle=stock;
  c.fillRect(0,0,512,768);
  c.fillStyle=ink;
  c.fillRect(28,27,456,7);
  imprint(c,title,139,110,'900 $px "Arial Black", Arial, sans-serif',ink,true);
  c.save();
  c.beginPath(); c.rect(0,239,512,448); c.clip();
  c.translate(256,453);
  c.rotate(-.51);
  ring(c,0,0,219,red);
  // Optical slits alternate ink and negative space at the edge of the iris.
  c.fillStyle=ink;
  for(let i=-11;i<=11;i++) {
    const d = Math.abs(i)*11;
    c.fillRect(-365, i*13, 348 - d, 8);
    c.fillRect(17+d, i*13, 348 - d, 8);
  }
  c.beginPath();
  c.moveTo(-232,0); c.quadraticCurveTo(0,-247,232,0); c.quadraticCurveTo(0,247,-232,0);
  c.fillStyle=stock; c.fill();
  ring(c,0,0,115,ink);
  ring(c,0,0,68,red);
  ring(c,0,0,43,ink);
  ring(c,30,-26,21,stock);
  c.restore();
  c.fillStyle=ink;
  c.fillRect(28,699,456,3);
}

function beacon(c,title,random) {
  const ink='#101233';
  c.fillStyle=blend(c.createLinearGradient(0,0,0,403),'#161634','#534276','#ba6492','#ffb89a');
  c.fillRect(0,0,512,403);
  for(let i=0;i<175;i++) ring(c,random()*512,random()*280,.3+random(), '#fbeaffbb');
  ring(c,149,188,88,'#ffedba');
  const glow=blend(c.createRadialGradient(149,188,72,149,188,203),'#ffd3a845','#ffab9b00');
  c.fillStyle=glow; c.fillRect(0,0,512,395);
  for(let i=0;i<54;i++){
    const x=random()*540-50,y=205+random()*156;
    c.fillStyle='#ffd9ca44'; c.fillRect(x,y,random()*193,1+random()*5);
  }
  c.fillStyle=blend(c.createLinearGradient(0,403,0,718),'#66427c','#251d54',ink);
  c.fillRect(0,403,512,365);
  for(let i=0;i<1100;i++) {
    const t=random()**2;
    const x=i%2 ? random()*512 : 149+(random()-.5)*(70+200*t);
    c.fillStyle=i%2?'#d6b3ff4f':'#ffd4a886';
    c.fillRect(x,403+168*t,random()*26,1+2*t);
  }
  block(c,ink,512,335,479,357,450,351,431,375,364,359,321,393,301,394,254,449,239,457,210,498,512,543);
  block(c,'#f7c8ab',358,369,378,211,397,211,415,371);
  block(c,'#63355a',381,213,398,213,416,377,387,377);
  block(c,ink,367,223,367,213,409,213,409,223);
  block(c,ink,360,185,385,166,387,145,390,166,414,185);
  c.fillStyle=ink; c.fillRect(370,184,35,30);
  c.fillStyle='#fff4b4'; c.fillRect(374,187,25,24);
  block(c,blend(c.createLinearGradient(374,0,0,0),'#fffcc2d4','#fffcc203'),374,190,374,208,0,371,0,261);
  ring(c,387,199,67,blend(c.createRadialGradient(387,199,3,387,199,67),'#fffdddca','#ffffcc00'));
  c.strokeStyle=ink; c.lineWidth=3;
  for(const [x,y,r] of [[80,309,11],[101,296,7],[126,321,15],[166,281,6]]) {
    c.beginPath(); c.moveTo(x-r,y-r*.4); c.lineTo(x,y); c.lineTo(x+r,y-r*.6); c.stroke();
  }
  c.fillStyle=blend(c.createLinearGradient(0,463,0,567),'#10123300',ink);
  c.fillRect(0,463,512,305);
  imprint(c,title,616,106,'italic $px Georgia, serif','#fce3c4');
}

export function collectionPrint(title, year, index, image) {
  const plate = Math.abs(index | 0) % 4;
  if (image?.naturalWidth && image.naturalHeight || plate === 0) return coverPrint(title,year,index,image);
  const c = paper(512,768);
  let seed = 83;
  for (const ch of String(title)) seed = (Math.imul(seed,31)+ch.codePointAt(0)) >>> 0;
  const random = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
  [null,midnight,cutPaper,beacon][plate](c,String(title || 'Untitled'),random);
  c.fillStyle = ['','#f9bc64','#14191a','#f4b4ae'][plate];
  c.font='bold 17px Arial, sans-serif';
  c.textAlign='left';
  c.fillText('G O S T E R    /    E D .   0'+(plate+1),30,731);
  c.font='bold 28px Arial, sans-serif';
  c.textAlign='right';
  c.fillText(String(year || ''),482,731,170);
  inkGrain(c, .08);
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
