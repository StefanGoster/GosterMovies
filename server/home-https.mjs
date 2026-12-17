import { createHash, X509Certificate } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';
import { once } from 'node:events';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const privateIP = (ip) => isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
export function onSubnet(bind, peer) {
  return (
    privateIP(bind) &&
    privateIP(peer) &&
    peer.slice(0, peer.lastIndexOf('.')) === bind.slice(0, bind.lastIndexOf('.')) &&
    !/\.(0|255)$/.test(peer)
  );
}

async function profileMatches(bind, profile) {
  // An identical RFC1918 address on a different network is not permission.
  if (process.platform !== 'win32') return false;
  const shell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const { stdout } = await run(
    shell,
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$ErrorActionPreference='Stop'; $ip=Get-NetIPAddress -IPAddress $env:GM_HOME_IP -AddressFamily IPv4 -PrefixLength 24 -AddressState Preferred; (Get-NetConnectionProfile -InterfaceIndex $ip.InterfaceIndex).InstanceID",
    ],
    { windowsHide: true, timeout: 7500, env: { ...process.env, GM_HOME_IP: bind } },
  );
  const id = stdout.trim().toLowerCase();
  return Boolean(id) && createHash('sha256').update(id).digest('hex') === profile;
}

// Optional. Never make the loopback host depend on the Wi-Fi adapter, a
// Windows startup race, a remaining certificate lifetime or an available port.
export function homeHTTPS(directory, listen) {
  const file = join(directory, 'home-device.json');
  if (!existsSync(file)) return;
  let settings, root, leaf;
  try {
    settings = JSON.parse(readFileSync(file, 'utf8'));
    if (
      !privateIP(settings.bind) ||
      !/^[a-f0-9]{64}$/.test(settings.profile) ||
      typeof settings.password !== 'string' ||
      settings.password.length < 24
    )
      return;
    root = new X509Certificate(readFileSync(join(directory, 'home.cer')));
    leaf = new X509Certificate(readFileSync(join(directory, 'home.pem')));
    if (!root.ca || leaf.ca || !leaf.checkIP(settings.bind) || !leaf.verify(root.publicKey)) return;
  } catch {
    return;
  }
  const { bind, profile, password } = settings;
  let published,
    checking,
    validUntil = 0,
    valid = false,
    temporary,
    timer,
    expires,
    closed = false;
  async function home() {
    if (closed || Date.now() >= Date.parse(leaf.validTo)) return false;
    if (Date.now() < validUntil) return valid;
    if (!checking)
      checking = profileMatches(bind, profile)
        .catch(() => false)
        .then((result) => {
          valid = result;
          validUntil = Date.now() + (valid ? 30000 : 10000);
          checking = null;
          return !closed && result;
        });
    return checking;
  }
  const allow = async (ip) => onSubnet(bind, ip) && (await home());
  let opening;
  async function connect() {
    if (opening) return opening;
    if (
      closed ||
      published ||
      !Object.values(networkInterfaces())
        .flat()
        .some((i) => i.address === bind && i.cidr === bind + '/24')
    )
      return;
    opening = (async () => {
      if (!(await home()) || closed) return;
      published = await listen({
        bind,
        host: bind,
        port: 8443,
        cert: join(directory, 'home.pem'),
        key: join(directory, 'home.key'),
        password,
        allow,
      });
    })()
      .catch(() => {})
      .finally(() => {
        opening = null;
      });
    return opening;
  }
  const retry = setInterval(() => {
    if (!published) connect();
  }, 30000).unref();
  connect();
  function hide() {
    clearTimeout(timer);
    if (temporary) {
      temporary.close();
      temporary.closeAllConnections();
      temporary = undefined;
    }
    expires = 0;
  }
  async function command({ action }) {
    if (action === 'hide') {
      hide();
      return {};
    }
    if (action !== 'pair') throw Error();
    await connect();
    if (!published || !(await home())) return { enabled: false };
    if (!temporary) {
      // Only the public CA certificate can be downloaded over HTTP. The
      // PC displays its SHA-256 fingerprint for out-of-band verification.
      const server = createServer(async (req, res) => {
        if (
          req.method !== 'GET' ||
          req.url !== '/home.cer' ||
          req.headers.host !== bind + ':8444' ||
          !(await allow(req.socket.remoteAddress)) ||
          Date.now() >= expires ||
          server !== temporary
        )
          return res.writeHead(404).end();
        res.writeHead(200, {
          'Content-Type': 'application/x-x509-ca-cert',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Length': root.raw.length,
        });
        res.end(root.raw);
      });
      temporary = server;
      server.listen(8444, bind);
      try {
        await once(server, 'listening');
      } catch {
        hide();
        return { enabled: false };
      }
    }
    clearTimeout(timer);
    expires = Date.now() + 600000;
    timer = setTimeout(hide, 600000).unref();
    return {
      enabled: true,
      url: published + '/',
      certificateUrl: 'http://' + bind + ':8444/home.cer',
      username: 'goster',
      password,
      fingerprint: root.fingerprint256,
      expires,
    };
  }
  return {
    command,
    async close() {
      closed = true;
      clearInterval(retry);
      hide();
      await opening;
    },
  };
}
