import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '../test/browser.mjs';
import { withoutPads } from '../test/no-pad.mjs';
const browser = withoutPads(await chromium.launch({ channel: 'chrome', headless: true, args:['--mute-audio'] }));
try {
  const page = await browser.newPage();
  await page.route('**/*', (r) => r.abort());
  const marks=process.argv.includes('--home-only') ? [['GosterHomeAmber','home']] :
    [['GosterMovies','mark'],['GosterHome','home'],['GosterHomeAmber','home']];
  for (const [name,mark] of marks) {
    const logo = readFileSync(new URL('../dist/brand-'+mark+'.svg', import.meta.url), 'utf8');
    const images = [];
    for (const size of [16, 24, 32, 48, 64, 96, 128, 256]) {
      const data = await page.evaluate(
        async ({ size, logo }) => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext('2d');
          const img = new Image();
          img.src = 'data:image/svg+xml,' + encodeURIComponent(logo);
          await img.decode();
          ctx.drawImage(img, 0, 0, size, size);
          return canvas.toDataURL('image/png').split(',')[1];
        },
        { size, logo },
      );
      images.push({ size, png: Buffer.from(data, 'base64') });
    }
    const header = Buffer.alloc(6 + 16 * images.length);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    let at = header.length;
    for (const [i, { size, png }] of images.entries()) {
      const pos = 6 + i * 16;
      header[pos] = header[pos + 1] = size % 256;
      header.writeUInt16LE(1, pos + 4);
      header.writeUInt16LE(32, pos + 6);
      header.writeUInt32LE(png.length, pos + 8);
      header.writeUInt32LE(at, pos + 12);
      at += png.length;
    }
    writeFileSync(
      new URL('../.runtime/'+name+'.ico', import.meta.url),
      Buffer.concat([header, ...images.map((i) => i.png)]),
    );
  }
} finally {
  await browser.close();
}
