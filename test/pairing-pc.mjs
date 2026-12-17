// Disposable Chrome profiles + a loopback stand-in for Serve's TLS and identity headers.
// Decode the rendered PC image, then exercise the mobile page without Basic credentials.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import jsQR from 'jsqr';
import { startHost } from '../server/main.mjs';

const directory = mkdtempSync(join(tmpdir(), 'gm-pair-chrome-'));
const host = 'example.test.ts.net';
const owner = 'pc@example.invalid';
const origin = 'https://' + host;
const phone = '100.88.1.2';
const tablet = '100.88.1.3';
const errors = [];
let app, proxy, browser;

const start = () => startHost({
  port: 0, directory, config: {},
  testing: {
    tailStatus: async () => ({
      BackendState: 'Running',
      Self: { ID: 'pc', UserID: 1, DNSName: host + '.', TailscaleIPs: ['100.88.1.1'] },
      Peer: {
        phone: { ID: 'phone', UserID: 1, TailscaleIPs: [phone] },
        tablet: { ID: 'tablet', UserID: 1, TailscaleIPs: [tablet] },
      },
    }),
  },
});

async function scan(desktop) {
  await desktop.waitForFunction(() => document.querySelector('#pcPairQr')?.naturalWidth > 0);
  const { pixels, size, visible } = await desktop.evaluate(() => {
    const image = document.querySelector('#pcPairQr');
    const r = image.getBoundingClientRect();
    const size = Math.floor(r.width);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, size, size);
    return { pixels: Array.from(context.getImageData(0, 0, size, size).data), size,
      visible: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth };
  });
  assert.ok(visible && size >= 190);
  const result = jsQR(Uint8ClampedArray.from(pixels), size, size);
  assert.ok(result && result.data.startsWith(origin + '/pair#'), 'Camera could not read the rendered QR');
  assert.equal(await desktop.locator('#pcPairPassword').count(), 0);
  return result.data;
}

async function pageFor(address) {
  const desktop = !address;
  const viewport = desktop ? { width: 1280, height: 720 } :
    address === phone ? { width: 390, height: 844 } : { width: 834, height: 1112 };
  const page = await browser.newPage({
    viewport, isMobile: !desktop, hasTouch: !desktop, ignoreHTTPSErrors: !desktop,
    extraHTTPHeaders: desktop ? {} : { 'x-test-device': address },
  });
  page.setDefaultTimeout(10000);
  page.on('pageerror', err => errors.push(err.name));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== (desktop ? app.origin : origin) || url.pathname.startsWith('/artwork/'))
      return route.abort();
    return route.continue();
  });
  return page;
}

async function connect(page, url) {
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForURL(origin + '/');
  await page.waitForFunction(() => window.gmSynced);
  assert.equal(await page.locator('#pcPairShortcut').count(), 0);
  assert.equal(await page.evaluate(() => document.cookie.includes('gm_device')), false);
  assert.ok((await page.context().cookies()).some(c => c.name === '__Host-gm_device' && c.secure && c.httpOnly));
}

try {
  writeFileSync(join(directory, 'tailscale-device.json'), JSON.stringify({
    pc: 'pc', host, ownerHash: createHash('sha256').update(owner).digest('hex'),
    password: randomBytes(25).toString('hex'),
  }));
  const key = join(directory, 'key.pem');
  const cert = join(directory, 'cert.pem');
  execFileSync('C:/Program Files/Git/usr/bin/openssl.exe', [
    'req', '-new', '-newkey', 'rsa:2048', '-x509', '-nodes', '-days', '1',
    '-keyout', key, '-out', cert, '-subj', '/CN=' + host,
  ], { windowsHide: true, stdio: 'ignore' });
  app = await start();
  proxy = https.createServer({ cert: readFileSync(cert), key: readFileSync(key) }, (req, res) => {
    const upstream = http.request({
      host: '127.0.0.1', port: app.testProxyPort, method: req.method, path: req.url,
      headers: { ...req.headers, host, 'x-forwarded-host': host, 'x-forwarded-proto': 'https',
        'x-forwarded-for': req.headers['x-test-device'], 'tailscale-user-login': owner },
    }, reply => {
      res.writeHead(reply.statusCode, reply.headers);
      reply.pipe(res);
    });
    upstream.on('error', () => res.destroy());
    req.pipe(upstream);
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--no-proxy-server', '--host-resolver-rules=MAP ' + host + ' 127.0.0.1:' + proxy.address().port] });
  const desktop = await pageFor();
  await desktop.goto(app.origin + '/#connect');
  const first = await scan(desktop);
  const iphone = await pageFor(phone);
  await connect(iphone, first);
  await desktop.waitForFunction(() => document.querySelector('#pcPairState').textContent.startsWith('Connected'));
  assert.equal(await desktop.locator('#pcPairQr').count(), 0);
  console.log('Phone viewport redeemed a rendered code and opened the library without a password');
  await desktop.click('#pcPairRefresh');
  const second = await scan(desktop);
  assert.ok(second !== first);
  const ipad = await pageFor(tablet);
  await ipad.goto(first);
  await ipad.getByRole('heading', { name: 'Scan a fresh code' }).waitFor();
  assert.equal(new URL(ipad.url()).hash, '');
  await connect(ipad, second);
  console.log('Tablet rejected a used code, then paired independently');
  await desktop.close();
  await app.close();
  app = await start();
  for (const page of [iphone, ipad]) {
    assert.equal(await page.evaluate(async () => !!(await gmApi('archive')).entries), true);
    await page.context().clearCookies({ name: 'gm_session' });
    await page.goto(origin);
    await page.waitForFunction(() => window.gmSynced);
  }
  console.log('Both profiles resumed after host restart and a fresh browser session');
  const pc = await pageFor();
  await pc.goto(app.origin);
  await pc.evaluate(() => document.body.classList.add('tv-mode'));
  await pc.locator('#toolsMenu summary').first().click();
  await pc.locator('#pcPairShortcut').focus();
  await pc.keyboard.press('Enter');
  await scan(pc);
  await pc.click('#pcPairForget');
  await pc.click('#pcPairConfirmForget');
  await pc.waitForFunction(() => document.querySelector('#pcPairState').textContent.startsWith('Saved logins removed'));
  for (const page of [iphone, ipad]) {
    const status = await page.evaluate(async () =>
      (await fetch('/api/archive', { headers: { 'x-gostermovies': '1' } })).status);
    assert.equal(status, 401);
  }
  assert.deepEqual(errors, []);
  console.log('TV shortcut, QR size, and confirmed revocation for both browsers passed');
} finally {
  await browser?.close();
  proxy?.close();
  proxy?.closeAllConnections();
  await app?.close();
  rmSync(directory, { recursive: true, force: true });
}
