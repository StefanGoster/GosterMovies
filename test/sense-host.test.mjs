import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost } from '../server/main.mjs';

// Real HTTP requests and a disposable mock tray. Never open the installed pipe.
async function fixture(t, options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'gm-sense-'));
  const sensePipe = process.platform === 'win32'
    ? '\\\\.\\pipe\\gm-test-' + randomUUID() : join(directory, 'sense.sock');
  const tray = createServer();
  let host;
  t.after(async () => {
    await host?.close();
    if (tray.listening) tray.close();
    rmSync(directory, { recursive: true, force: true });
  });
  const testing = { sensePipe };
  if (options.proxy) {
    const { host, owner, password, ip } = options.proxy;
    const ownerHash = createHash('sha256').update(owner).digest('hex');
    writeFileSync(join(directory, 'tailscale-device.json'), JSON.stringify({ host, ownerHash, password, pc: 'testPC' }));
    testing.tailStatus = async () => ({
      BackendState: 'Running', Self: { UserID: 1, ID: 'testPC', DNSName: host + '.', TailscaleIPs: [ip] }
    });
  }
  host = await startHost({ directory, port: 0, config: {}, testing });
  const cookie = (await fetch(host.origin)).headers.get('set-cookie').split(';')[0];
  const headers = { 'x-gostermovies': '1', cookie };
  const get = (init) => fetch(host.origin + '/api/sense', { headers, ...init });
  async function listen() {
    tray.listen(sensePipe);
    await once(tray, 'listening');
  }
  async function open() {
    const next = once(tray, 'connection');
    const res = await get();
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/x-ndjson');
    assert.match(res.headers.get('cache-control'), /no-store/);
    const [pipe] = await next;
    const closed = new Promise(resolve => pipe.once('close', resolve));
    pipe.on('error', () => {}); // A cancelled request can reset the pipe.
    pipe.resume(); // Consume heartbeat bytes even in tests that only observe closure.
    return { res, pipe, closed };
  }
  return { host, headers, get, listen, open };
}

test('Sense needs a same-origin desktop session and accepts no pipe selector', async t => {
  const { host, get, headers } = await fixture(t);
  assert.equal((await get({ headers: { 'x-gostermovies': '1' } })).status, 401);
  assert.equal((await get({ headers: { cookie: headers.cookie } })).status, 403);
  assert.equal((await get({ headers: { ...headers, origin: 'https://other.invalid' } })).status, 403);
  assert.equal((await get({ headers: { ...headers, 'x-forwarded-for': '127.0.0.1' } })).status, 403);
  assert.equal((await get({ method: 'POST', headers: { ...headers, origin: host.origin } })).status, 405);
  assert.equal((await fetch(host.origin + '/api/sense?pipe=test', { headers })).status, 400);
  assert.equal((await get()).status, 204);
});

test('an authenticated private-device listener cannot claim the desktop controller', async t => {
  const proxy = { host: 'sense.example.ts.net', owner: 'test@example.invalid', password: randomUUID(), ip: '100.88.0.1' };
  const { host } = await fixture(t, { proxy });
  const headers = {
    host: proxy.host, 'x-forwarded-host': proxy.host, 'x-forwarded-proto': 'https', 'x-forwarded-for': proxy.ip,
    'tailscale-user-login': proxy.owner, authorization: 'Basic ' + Buffer.from('goster:' + proxy.password).toString('base64')
  };
  const remote = path => new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: host.testProxyPort, path, headers }, res => {
      res.resume();
      resolve(res);
    }).on('error', reject);
  });
  const page = await remote('/');
  assert.equal(page.statusCode, 200);
  headers.cookie = page.headers['set-cookie'][0].split(';')[0];
  headers['x-gostermovies'] = '1';
  assert.equal((await remote('/api/archive')).statusCode, 200);
  assert.equal((await remote('/api/sense')).statusCode, 403);
});

test('Sense renews one lease, passes split reports and reset, releases on blur and allows resume', { timeout: 10000 }, async t => {
  const { get, listen, open } = await fixture(t);
  await listen();
  const { res, pipe, closed } = await open();
  assert.equal((await get()).status, 204, 'a second tab cannot claim the controller');
  assert.match(String((await once(pipe, 'data'))[0]), /^W+$/);
  assert.match(String((await once(pipe, 'data'))[0]), /^W+$/);
  pipe.write('null\n[0,2.25,-1,1,1');
  pipe.write('27]\r\n[-1,0.1,0,0,0]\nnull\n');
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let data = '';
  while (data.split('\n').length < 5) {
    const next = await reader.read();
    assert.ok(!next.done);
    data += decoder.decode(next.value);
  }
  assert.equal(data, 'null\n[0,2.25,-1,1,127]\n[-1,0.1,0,0,0]\nnull\n');
  await reader.cancel();
  await closed;
  const second = await open();
  second.pipe.end('[23,0,0,0,8]\n');
  assert.equal(await second.res.text(), '[23,0,0,0,8]\n');
  await second.closed;
});

test('invalid, oversized or excessive Sense input ends the lease and never reaches the browser', { timeout: 10000 }, async t => {
  const { open, listen } = await fixture(t);
  await listen();
  for (const data of [
    '[]\n', 'bad\n', '{}\n', '[1e999,0,0,0,0]\n', '[0,0,-1.1,0,0]\n',
    '[0,0,0,0,"8"]\n', '[0,0,0,0,128]\n', 'x'.repeat(129)
  ]) {
    const { res, pipe, closed } = await open();
    pipe.write(data);
    assert.equal(await res.text(), '');
    await closed;
  }
  const { res, pipe, closed } = await open();
  pipe.write('null\n'.repeat(100));
  assert.ok((await res.text()).length <= 64 * 5);
  await closed;
});

test('host shutdown releases the active Sense pipe', { timeout: 10000 }, async t => {
  const { host, listen, open } = await fixture(t);
  await listen();
  const { closed } = await open();
  await host.close();
  await closed;
});
