// Tailscale terminates TLS on the PC. Never proxy to the desktop listener.
// Check the Serve identity before accepting either a QR code or the app password.
import { browserPairing } from './browser-pairing.mjs';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { isIP } from 'node:net';

const run = promisify(execFile);
const hash = s => createHash('sha256').update(s).digest('hex');
const nodeID = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id);
export const proxyPort = 18443;
export function identity(file) {
  if (!existsSync(file)) return;
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (!/^[a-z0-9-]+\.[a-z0-9.-]+\.ts\.net$/.test(data.host) ||
      !/^[0-9a-f]{64}$/.test(data.ownerHash) || !nodeID(data.pc) ||
      !/^[A-Za-z0-9_-]{24,96}$/.test(data.password))
    throw Error('Invalid private device settings.');
  return data;
}
async function status() {
  const cli = join(process.env.ProgramFiles, 'Tailscale', 'tailscale.exe');
  const { stdout } = await run(cli, ['status', '--json'], { windowsHide: true, timeout: 5000, maxBuffer: 4194304 });
  return JSON.parse(stdout);
}
export function privateDevices(directory, settings, readStatus = status, now = Date.now) {
  const { host, ownerHash, password, pc } = settings;
  const path = join(directory, 'paired-nodes.json');
  const saved = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  if (!Array.isArray(saved) || !saved.every(nodeID)) throw Error('Invalid pairing list.');
  const paired = new Set(saved);
  const browsers = browserPairing(directory, settings, now);
  function pairNode(id) {
    if (id === pc || paired.has(id)) return;
    writeFileSync(path + '.tmp', JSON.stringify([...paired, id]), { mode: 0o600, flush: true });
    renameSync(path + '.tmp', path);
    paired.add(id);
  }
  let until = 0, refreshing, addresses = new Map();
  async function lookup(ip) {
    if (now() >= until || !addresses.has(ip)) {
      refreshing ??= readStatus().then(s => {
        if (s.BackendState !== 'Running' || s.Self?.ID !== pc ||
            s.Self.DNSName?.toLowerCase() !== host + '.') throw Error();
        const next = new Map();
        for (const device of [s.Self, ...Object.values(s.Peer ?? {})]) {
          if (!nodeID(device.ID) || !s.Self.UserID || device.UserID !== s.Self.UserID ||
              device.Expired || device.Tags?.length) continue;
          for (const address of device.TailscaleIPs ?? []) next.set(address, device.ID);
        }
        addresses = next;
        until = now() + 30000;
      }).finally(() => { refreshing = undefined; });
      await refreshing;
    }
    return addresses.get(ip);
  }
  return {
    host, password,
    async authorize(req) {
      const h = req.headers;
      if (req.socket.remoteAddress !== '127.0.0.1' ||
          h['x-forwarded-host'] !== host || h['x-forwarded-proto'] !== 'https' ||
          h['tailscale-funnel-request'] !== undefined ||
          !h['tailscale-user-login'] || hash(h['tailscale-user-login']) !== ownerHash ||
          !isIP(h['x-forwarded-for'] || '')) return;
      const id = await lookup(h['x-forwarded-for']).catch(() => undefined);
      if (!id) return;
      if (req.method === 'GET' && req.url === '/pair') return { bootstrap: true };
      if (req.method === 'POST' && req.url === '/api/pair')
        return { redeem: code => browsers.redeem(id, code, () => pairNode(id)) };
      if (id === pc || paired.has(id)) return { allowed: true, session: browsers.session(id, h.cookie) };
      if (req.method !== 'GET' || !['/', '/index.html'].includes(req.url)) return;
      if (!browsers.open()) return { needsPairing: true };
      // The listener calls this only after checking the app password.
      return { allowed: true, pair() {
        if (!browsers.open()) throw Error();
        pairNode(id);
      } };
    },
    command({ action, ticket }) {
      if (action === 'hide') { browsers.close(ticket); return {}; }
      if (action === 'check') return browsers.check(ticket);
      if (action === 'forget') return browsers.forget();
      if (action !== 'pair') throw Error();
      return {
        enabled: true, tailscale: true, url: 'https://' + host + '/', username: 'goster',
        password, paired: paired.size, ...browsers.issue(),
      };
    },
  };
}
