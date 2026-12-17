// All request headers, peer identities, logins and library state are disposable fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jsQR from 'jsqr';
import { startHost } from '../server/main.mjs';

const owner = 'tester@example.invalid';
const host = 'pc.example.ts.net';
const origin = 'https://' + host;
const phone = '100.89.0.2';
const tablet = '100.89.0.3';
const phoneV6 = 'fd7a:115c:a1e0::2';
const api = { origin, 'x-gostermovies': '1', 'content-type': 'application/json' };
const navigation = { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'cross-site' };
const deviceName = '__Host-gm_device=';
const settings = {
  host, ownerHash: createHash('sha256').update(owner).digest('hex'),
  pc: 'nPC', password: randomBytes(25).toString('hex'),
};
const tailStatus = async () => ({
  BackendState: 'Running',
  Self: { UserID: 1, ID: settings.pc, DNSName: host + '.', TailscaleIPs: ['100.89.0.1'] },
  Peer: {
    phone: { UserID: 1, ID: 'nPhone', TailscaleIPs: [phone, phoneV6] },
    tablet: { UserID: 1, ID: 'nTablet', TailscaleIPs: [tablet] },
    guest: { UserID: 2, ID: 'nGuest', TailscaleIPs: ['100.89.0.4'] },
    server: { UserID: 1, ID: 'nTagged', Tags: ['tag:server'], TailscaleIPs: ['100.89.0.5'] },
    old: { UserID: 1, ID: 'nOld', Expired: true, TailscaleIPs: ['100.89.0.6'] },
  },
});

// Rasterize the square modules emitted by qrcode-generator's createSvgTag.
// Read the same local image as the camera without a plaintext hook in the host.
function scan(data) {
  const prefix = 'data:image/svg+xml;base64,';
  assert.ok(data?.startsWith(prefix));
  const svg = Buffer.from(data.slice(prefix.length), 'base64').toString();
  const size = Number(svg.match(/viewBox="0 0 (\d+) \d+"/)?.[1]);
  assert.ok(size > 0 && size <= 1024, 'Expected a square QR image');
  const pixels = new Uint8ClampedArray(size * size * 4).fill(255);
  for (const match of svg.matchAll(/M(\d+),(\d+)l(\d+),0/g)) {
    const [left, top, width] = match.slice(1).map(Number);
    for (let y = top; y < top + width; y++) {
      for (let x = left; x < left + width; x++) {
        const i = 4 * (y * size + x);
        pixels.fill(0, i, i + 3);
      }
    }
  }
  const result = jsQR(pixels, size, size);
  assert.ok(result, 'QR code was unreadable');
  return new URL(result.data);
}

function cookieHeader(response, name) {
  const header = response.headers['set-cookie']?.find(value => value.startsWith(name));
  assert.ok(header, 'Missing ' + name + ' cookie');
  return header;
}
const cookie = (response, name) => cookieHeader(response, name).split(';')[0];
function denied(response) {
  assert.ok(response.status >= 400 && response.status < 500, 'Unexpected status ' + response.status);
  assert.ok(!response.headers['set-cookie']);
}

async function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-qr-'));
  let app, desktopCookie;
  t.after(async () => {
    await app?.close();
    rmSync(directory, { recursive: true, force: true });
  });
  writeFileSync(join(directory, 'tailscale-device.json'), JSON.stringify(settings));
  async function restart() {
    await app?.close();
    app = await startHost({ directory, port: 0, config: {}, testing: { tailStatus } });
    desktopCookie = (await fetch(app.origin)).headers.get('set-cookie').split(';')[0];
  }
  await restart();
  async function desktop(action, ticket) {
    const response = await fetch(app.origin + '/api/devices', {
      method: 'POST', headers: { ...api, origin: app.origin, cookie: desktopCookie },
      body: JSON.stringify({ action, ticket }),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  async function issue() {
    const result = await desktop('pair');
    const pairingUrl = scan(result.qr);
    assert.ok(result.ticket);
    assert.equal(pairingUrl.origin, origin);
    assert.equal(pairingUrl.pathname, '/pair');
    assert.ok(!pairingUrl.search && !pairingUrl.username && !pairingUrl.password);
    const code = pairingUrl.hash.slice(1);
    assert.ok(/^[\w-]{32,}$/.test(code) && !code.includes(settings.password));
    assert.ok(!JSON.stringify(result).includes(code), 'Never expose the raw token in desktop JSON');
    return { ticket: result.ticket, code };
  }
  function request(path, extra = {}, body) {
    const headers = {
      host, 'x-forwarded-host': host, 'x-forwarded-proto': 'https',
      'x-forwarded-for': phone, 'tailscale-user-login': owner, ...extra,
    };
    return new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1', port: app.testProxyPort, method: body ? 'POST' : 'GET', path, headers,
      }, res => {
        let text = '';
        res.setEncoding('utf8');
        res.on('data', part => { text += part; });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
      });
      req.on('error', reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  const redeem = (code, extra) => request('/api/pair', { ...api, ...extra }, { code });
  return { directory, restart, desktop, issue, request, redeem };
}

test('Camera navigation only bootstraps pairing. A single same-owner redemption wins the race', async t => {
  const { request, redeem, issue, desktop } = await fixture(t);
  const { ticket, code } = await issue();
  const preview = await request('/pair', navigation);
  assert.equal(preview.status, 200);
  assert.match(preview.headers['content-type'], /text\/html/);
  assert.match(preview.headers['cache-control'], /no-store/);
  assert.equal(preview.headers['referrer-policy'], 'no-referrer');
  assert.ok(!preview.headers['set-cookie'] && !preview.headers['www-authenticate']);
  assert.ok(!preview.text.includes(settings.password) && !preview.text.includes(code));
  for (const headers of [
    { origin: 'https://other.invalid' }, { origin: '' }, { 'x-gostermovies': '' },
    { 'sec-fetch-site': 'cross-site' }, { 'tailscale-user-login': 'other@example.invalid' },
    { 'tailscale-funnel-request': '1' }, { 'x-forwarded-proto': 'http' },
    { 'x-forwarded-for': '100.89.0.4' }, { 'x-forwarded-for': '100.89.0.5' },
    { 'x-forwarded-for': '100.89.0.6' },
  ]) denied(await redeem(code, headers));
  denied(await redeem(ticket));
  assert.equal((await desktop('check', ticket)).state, 'waiting');
  const results = await Promise.all([redeem(code), redeem(code, { 'x-forwarded-for': tablet })]);
  assert.equal(results.filter(r => r.status === 200).length, 1);
  denied(results.find(r => r.status !== 200));
  denied(await redeem(code));
  const report = await desktop('check', ticket);
  assert.equal(report.state, 'used');
  assert.equal(report.remembered, 1);
});

test('Remembered login survives a restart and IPv6, stays bound to its device and can be revoked', async t => {
  const { directory, issue, request, redeem, restart, desktop } = await fixture(t);
  const { code } = await issue();
  const login = await redeem(code);
  assert.equal(login.status, 200);
  const header = cookieHeader(login, deviceName);
  for (const attribute of ['Secure', 'HttpOnly', 'SameSite=Lax', 'Path=/', 'Max-Age=15552000'])
    assert.ok(header.split(/;\s*/).includes(attribute), 'Missing ' + attribute);
  assert.ok(!/;\s*domain=/i.test(header));
  const device = cookie(login, deviceName);
  const token = device.slice(deviceName.length);
  assert.ok(token.length >= 32 && token !== code && !login.text.includes(token));
  for (const name of readdirSync(directory).filter(name => name.endsWith('.json'))) {
    const file = readFileSync(join(directory, name), 'utf8');
    assert.ok(!file.includes(token) && !file.includes(code), 'Do not save bearer credentials in clear text');
  }
  const home = await request('/', { ...navigation, cookie: device });
  assert.equal(home.status, 200);
  assert.ok(!home.headers['www-authenticate']);
  assert.match(cookieHeader(home, 'gm_session='), /SameSite=Strict/);
  const both = device + '; ' + cookie(home, 'gm_session=');
  denied(await request('/api/archive', { ...api, cookie: device }));
  assert.equal((await request('/api/archive', { ...api, cookie: both })).status, 200);
  denied(await request('/api/devices', { ...api, cookie: both }, { action: 'pair' }));
  const tabletLogin = await redeem((await issue()).code, { 'x-forwarded-for': tablet });
  assert.equal(tabletLogin.status, 200);
  denied(await request('/api/archive', { ...api, cookie: both, 'x-forwarded-for': tablet }));
  await restart();
  // A still-open tab sends its existing cookies before the next document navigation.
  assert.equal((await request('/api/archive', { ...api, cookie: both })).status, 200);
  const v6 = { 'x-forwarded-for': phoneV6 };
  const reopened = await request('/', { ...v6, ...navigation, cookie: device });
  assert.equal(reopened.status, 200);
  const fresh = { ...v6, ...api, cookie: device + '; ' + cookie(reopened, 'gm_session=') };
  assert.equal((await request('/api/archive', fresh)).status, 200);
  const pending = await issue();
  assert.equal((await desktop('check', pending.ticket)).remembered, 2);
  assert.equal((await desktop('forget')).remembered, 0);
  denied(await request('/api/archive', fresh));
  denied(await request('/', { cookie: cookie(tabletLogin, deviceName), 'x-forwarded-for': tablet }));
  denied(await redeem(pending.code));
  await restart();
  denied(await request('/api/archive', fresh));
  denied(await request('/', { cookie: cookie(tabletLogin, deviceName), 'x-forwarded-for': tablet }));
  const authorization = 'Basic ' + Buffer.from('goster:' + settings.password).toString('base64');
  assert.equal((await request('/', { authorization })).status, 200);
});

test('Replacement, hide, expiry and restart invalidate unused QR codes and expired logins fail closed', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { issue, desktop, request, redeem, restart } = await fixture(t);
  const old = await issue();
  const current = await issue();
  denied(await redeem(old.code));
  await desktop('hide', old.ticket);
  assert.equal((await desktop('check', current.ticket)).state, 'waiting');
  await desktop('hide', current.ticket);
  denied(await redeem(current.code));
  const expires = await issue();
  t.mock.timers.tick(600001);
  assert.equal((await desktop('check', expires.ticket)).state, 'closed');
  denied(await redeem(expires.code));
  const lost = await issue();
  await restart();
  denied(await redeem(lost.code));
  const login = await redeem((await issue()).code);
  const device = cookie(login, deviceName);
  t.mock.timers.tick(180 * 86400000 + 1);
  denied(await request('/', { cookie: device }));
});
