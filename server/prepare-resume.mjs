import { randomBytes } from 'node:crypto';
import { lstatSync, readFileSync, writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

// One explicit, time-limited download. The cache owns the title, episode and
// byte ranges. Never serialize a provider response, URL or client request.
const lifetime = 48 * 3600000;
const digest = (value) => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

export function preparationRecord(directory) {
  const path = join(directory, 'prepare-v1.json');
  function clear() {
    try {
      unlinkSync(path);
      return true;
    } catch (error) {
      return error.code === 'ENOENT';
    }
  }
  function save({ key, identity, fallback, expires = Date.now() + lifetime, attempts = 0 }) {
    if (!digest(key) || !digest(identity)) return;
    const record = { version: 1, key, identity, fallback: fallback === true, expires, attempts };
    const tmp = path + '.' + randomBytes(8).toString('hex') + '.tmp';
    try {
      writeFileSync(tmp, JSON.stringify(record), { flag: 'wx', mode: 0o600, flush: true });
      renameSync(tmp, path);
      return record;
    } catch {
      try {
        unlinkSync(tmp);
      } catch {}
    }
  }
  function load() {
    try {
      const st = lstatSync(path);
      if (st.isFile() && st.size <= 512 && st.nlink === 1) {
        const { version, key, identity, expires, attempts, fallback } = JSON.parse(
          readFileSync(path, 'utf8'),
        );
        if (
          version === 1 &&
          digest(key) &&
          digest(identity) &&
          Number.isSafeInteger(expires) &&
          expires > Date.now() &&
          expires <= Date.now() + lifetime &&
          Number.isInteger(attempts) &&
          attempts >= 0 &&
          attempts < 3
        ) {
          return { key, identity, expires, attempts, fallback: fallback === true };
        }
      }
    } catch (error) {
      if (error.code === 'ENOENT') return;
    }
    clear();
  }
  return { save, load, clear };
}
