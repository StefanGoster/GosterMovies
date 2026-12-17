// Summarize the local checkpoint without opening .private or printing filenames.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const cwd = resolve(import.meta.dirname, '..');
const git = (...args) => execFileSync('git', args, {cwd, encoding:'utf8', windowsHide:true, stdio:['ignore','pipe','ignore']}).trim();
const head = git('rev-parse', '--verify', 'HEAD');
const branch = git('branch', '--show-current');
const pending = git('status', '--porcelain', '--untracked-files=normal').split('\n').filter(Boolean).length;
let upstream = 'No upstream configured';
try {
  const [ahead,behind] = git('rev-list', '--left-right', '--count', 'HEAD...@{u}').split(/\s+/);
  upstream = ahead + ' ahead, ' + behind + ' behind last fetch';
} catch {}
console.log('Branch',branch || '(detached)');
console.log('Checkout',head);
console.log('Tracking',upstream);
console.log('Pending paths',pending);
try {
  const r = await fetch('http://127.0.0.1:8080/',{redirect:'error',signal:AbortSignal.timeout(2500)});
  const installed=r.headers.get('x-gostermovies-build');
  await r.body?.cancel();
  if(!r.ok || !/^[a-f0-9]{40}$/.test(installed)) throw Error();
  console.log('PC host',installed,installed===head && !pending?'(matches clean checkout)':'(check deployment)');
} catch {
  console.log('PC host unavailable or unrecognized');
}
console.log('Read AGENTS.md and docs/CONTINUITY.md. Keep private data local.');
