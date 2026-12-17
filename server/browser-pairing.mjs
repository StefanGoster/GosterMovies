// A code is a one-use alternative to the app password, not a public share.
// The Serve identity and stable same-owner node ID are checked on every use.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import qrcode from 'qrcode-generator';

const cookieName = '__Host-gm_device=';
const lifetime = 180 * 86400;
const secret = () => randomBytes(32).toString('base64url');
const valid = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export function browserPairing(directory, { host, password, ownerHash, pc }, now) {
  const file = join(directory, 'paired-browsers.json');
  let saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  if (!Array.isArray(saved) || saved.length > 32 ||
      !saved.every(row => valid(row?.key) && Number.isSafeInteger(row.until)))
    throw Error('Invalid saved browser settings.');

  let pending;
  const sign = (purpose, id, value) => createHmac('sha256', password)
    .update(JSON.stringify([purpose, host, ownerHash, pc, id, value])).digest('base64url');
  const active = () => saved.filter(row => row.until > now());
  const open = () => pending?.expires > now() && !pending.used;
  function write(rows) {
    writeFileSync(file + '.tmp', JSON.stringify(rows), { mode: 0o600, flush: true });
    renameSync(file + '.tmp', file);
    saved = rows;
  }

  return {
    open,
    issue() {
      const code = secret();
      const image = qrcode(0, 'M');
      image.addData('https://' + host + '/pair#' + code, 'Byte');
      image.make();
      const svg = image.createSvgTag({ cellSize: 6, margin: 24 });
      const qr = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
      const ticket = randomBytes(16).toString('hex');
      const expires = now() + 600000;
      pending = { ticket, expires, code };
      return { qr, ticket, expires, remembered: active().length };
    },
    check(ticket) {
      const current = pending && pending.ticket === ticket && pending.expires > now();
      return { state: current ? (pending.used ? 'used' : 'waiting') : 'closed', remembered: active().length };
    },
    close(ticket) {
      if (ticket === undefined || pending?.ticket === ticket) pending = undefined;
    },
    forget() {
      pending = undefined;
      write([]);
      return { remembered: 0 };
    },
    // Use a distinct Strict session value per remembered browser. A tab
    // already open on iOS can keep its session across an idle PC restart.
    session(id, header) {
      const value = header?.split(/;\s*/).find(c => c.startsWith(cookieName))?.slice(cookieName.length);
      if (!valid(value)) return;
      const key = sign('browser', id, value);
      if (saved.some(row => row.until > now() && row.key === key)) return sign('session', id, value);
    },
    redeem(id, code, pairNode) {
      if (!open() || !valid(code) || !timingSafeEqual(Buffer.from(code), Buffer.from(pending.code))) return;
      // Consume before any write. A second request, even from another device,
      // cannot redeem this code while the browser record is being committed.
      pending.used = true;
      delete pending.code;
      const token = secret();
      try {
        pairNode();
        write([...active().slice(-31), { key: sign('browser', id, token), until: now() + lifetime * 1000 }]);
      } catch (error) {
        pending = undefined;
        throw error;
      }
      return cookieName + token + '; Path=/; Max-Age=' + lifetime + '; Secure; HttpOnly; SameSite=Lax';
    },
  };
}
