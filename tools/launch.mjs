import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const origin = 'http://127.0.0.1:8080';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
async function ready() {
  try {
    const response = await fetch(origin, { redirect: 'error', signal: AbortSignal.timeout(800) });
    const html = await response.text();
    if (!response.ok || !html.includes('data-pc-host src="host.js"'))
      throw Error('Another application is using port 8080.');
    return true;
  } catch (error) {
    if (error.cause?.code === 'ECONNREFUSED') return false;
    throw error;
  }
}
if (!(await ready())) {
  for (const path of [
    '.runtime/EngineJob.exe',
    '.runtime/TorrServer-gst-windows-amd64.exe',
    'node_modules/shaka-player/dist/shaka-player.compiled.js',
  ]) {
    if (!existsSync(path)) throw Error('GosterMovies needs installation. See docs/PC.md.');
  }
  for (const name of ['ffmpeg', 'ffprobe']) {
    if (spawnSync(name, ['-version'], { windowsHide: true, stdio: 'ignore' }).status !== 0)
      throw Error(name + ' is missing from your Windows PATH.');
  }
  const child = spawn(process.execPath, ['server/main.mjs'], {
    windowsHide: true,
    detached: true,
    stdio: 'ignore',
  });
  child.unref();
  for (let i = 0; i < 50; i++) {
    await delay(150);
    if (await ready()) break;
    if (child.exitCode != null || i === 49)
      throw Error('The PC host failed to start. Run npm start to diagnose it.');
  }
}
console.log('GosterMovies is ready at ' + origin);
if (!process.argv.includes('--no-browser')) {
  const browser = spawn('explorer.exe', [origin], { detached: true, stdio: 'ignore', windowsHide: true });
  browser.unref();
}
