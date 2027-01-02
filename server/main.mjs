import { identity, privateDevices, proxyPort } from './tailscale.mjs';
import { homeHTTPS } from './home-https.mjs';
import { wallpaperDesk } from './wallpaper.mjs';
import { exitMarker } from '../tools/home-options.mjs';
import { cacheLocation } from './cache.mjs';
import { createUpdater } from './updates.mjs';
import http from 'node:http';
import qrcode from 'qrcode-generator';
import https from 'node:https';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, lstatSync } from 'node:fs';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import { broker } from './broker.mjs';
import { withBackups } from './sources.mjs';
import { library } from './library.mjs';
import { windowsHome } from './desktop.mjs';
import { shotNotebook } from './shots.mjs';
import { cleanupEngines } from './engine.mjs';
import { createSearch, searchCatalog } from './discovery.mjs';
import { fetchArtwork } from './artwork.mjs';
import { sleeve } from './sleeves.mjs';
import { studioMaterial } from './materials.mjs';
import { offlineLibrary } from './offline.mjs';
import { senseStream } from './sense.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const compress = promisify(gzip);
const acceptsGzip = header => (header || '').split(',').some(entry => {
  const match = /^\s*gzip(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?\s*$/i.exec(entry);
  return match && (match[1] === undefined || Number(match[1]) > 0);
});
const allowed = new Set([
  'index.html',
  'data.js',
  'app.js',
  'personal-updates.js',
  'store.js',
  'state.js',
  'tv.js',
  'styles.css',
  'playback.js',
  'playback.css',
  'pc-settings.css',
  'title-extras.js',
  'clerk.js',
  'pad-choices.js',
  'vibe-sky.js',
  'vibe.js',
  'ru-data.js',
  'ru.js',
  'ru.css',
  'vibe.css',
  'lucky.js',
  'lucky.css',
  'pc-settings.js',
  'torrents.js',
  'host.js',
  'looks.js',
  'looks.css',
  'parallax-controls.css',
  'parallax-room.js',
  'parallax-art.js',
  'parallax-gallery.webp',
  'collection.css',
  'collection.js',
  'worlds.css',
  'worlds.js',
  'world-cases.js',
  'set-art.js',
  'studio-sets.js',
  'feature-rail.js',
  'screening.js',
  'shelf-stage.js',
  'case-motion.js',
  'lens.js',
  'studio-light.js',
  'listening-room.js',
  'record.js',
  'classic-player.js',
  'classic-face.js',
  'room-details.js',
  'room-layout.js',
  'hifi.js',
  'rigid-parts.js',
  'cabinet-room.js',
  'disc-case.js',
  'sleeves.js',
  'finish.css',
  ...['reading', 'kowloon', 'punchline', 'dossier', 'north', 'cirrus'].map(name => 'set-' + name + '.webp'),
  ...['drift','bloom','metro','prism','motor','ripple','vault','polaroid','fold','drive']
    .flatMap(name => ['world-' + name + '.js', 'world-' + name + '.webp']),
  ...['pressing', 'orbit', 'splice', 'alcove', 'passage', 'tuner', 'mirage', 'helix', 'folio', 'marquee']
    .flatMap(name => ['scene-' + name + '.js', 'scene-' + name + '.webp']),
  'offline.js',
  'offline.css',
  'survival.js',
  'store-news.js',
  'store-doors.js',
  'store-logo.js',
  'catalog-search.js',
  'catalog-search.css',
  'shots.js',
  'shots.css',
  'catalog.js',
  'discovery.js',
  'discovery-data.js',
  'artwork.js',
  'comedy.js',
  'video-store.js',
  'store-surfaces.js', 'store-materials.js',
  'store-plaza.js',
  'cedar-dining.js',
  'cedar-workshops.js',
  'cedar-tenants.js',
  'cedar-motors.js',
  'cedar-coffee.js',
  'cedar-market.js',
  'cedar-shops.js',
  'cedar-cabin.js',
  'cedar-opening.js',
  'cedar-wheels.js',
  'cedar-people.js',
  'cedar-staff.js',
  'cedar-service.js',
  'store-graphics.js',
  'store-sense.js',
  'cedar-props.js',
  'cedar-windshield.js',
  'cedar-returns.js',
  'cedar-picks.css',
  'cedar-story.js',
  'cedar-river.js',
  'cedar-river.css',
  'store-stock.js',
  'store-props.js',
  'store-goods.js', 'store-cases.js',
  'store-sound.js',
  'store-finish.js',
  'store-hero.js',
  'store-models.js',
  'video-store-3d.js',
  'cinema.js',
  'video-store.css',
  'desktop.css',
  'desktop.js',
  'desk-audio.js',
  'desktop-deck.js',
  'player-motion.js',
  'release-scene.js',
  'brand-home.svg',
  'library-mark.svg',
  'brand-goster.svg',
  'brand-gostbusters.svg',
  'brand-vibe.svg',
  'brand-ru.svg',
  'brand-mark.svg',
  'vendor/shaka.js',
  'vendor/three.module.js',
  'vendor/three.core.min.js',
]);
// Libraries come from this PC, so every page works without a network.
const vendor = {
  'vendor/shaka.js': 'node_modules/shaka-player/dist/shaka-player.compiled.js',
  'vendor/three.module.js': 'node_modules/three/build/three.module.min.js',
  'vendor/three.core.min.js': 'node_modules/three/build/three.core.min.js',
};
const digest = (s) => createHash('sha256').update(s).digest();
async function json(req, maxBytes = 3 * 1024 * 1024) {
  if (req.headers['content-type'] !== 'application/json') throw Error();
  const parts = [];
  let length = 0;
  for await (const chunk of req) {
    if ((length += chunk.length) > maxBytes) throw Error();
    parts.push(chunk);
  }
  const body = JSON.parse(Buffer.concat(parts).toString());
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error();
  return body;
}
// The page is read once, at launch. Changing files in the checkout can then
// never mix a newer page with the older app that is still running.
const page = () => new Map([...allowed].map((name) => [name, readFileSync(join(root, vendor[name] ?? join('dist', name)))]));
export async function startHost({ directory = join(root, '.private'), port = 8080, config, testing } = {}) {
  const settings = join(directory, 'config.json');
  config ??= existsSync(settings) ? withBackups(JSON.parse(readFileSync(settings, 'utf8'))) : {};
  const files = page();
  await cleanupEngines();
  const db = library(directory);
  const catalogSearch = testing?.catalogFetch
    ? createSearch({ fetchImpl: testing.catalogFetch })
    : searchCatalog;
  const local = !testing && port === 8080 && directory === join(root, '.private');
  const home = local && process.platform === 'win32' ? windowsHome(directory) : testing?.desktop;
  const sense = senseStream(local && process.platform === 'win32'
    ? '\\\\.\\pipe\\GOSTLUM.Sense.Cedar.v1' : testing?.sensePipe);
  const offline = offlineLibrary(directory, join(local ? join(root, '.runtime') : directory, 'covers'), db, testing?.offline);
  const player = broker(config, db, {
    directory,
    catalogSearch: config.addons?.length || testing?.catalogFetch ? catalogSearch : undefined,
    protectData: local,
    resumeDelayMs: local ? 8000 : undefined,
    ...cacheLocation(directory, local),
    ...testing,
    offline,
  });
  const updates = createUpdater({
    directory,
    enabled: local,
    busy: () => player.busy || Boolean(home?.busy),
    shutdown: async () => {
      await close();
      process.exit(0);
    },
  });
  // The shot notebook is optional. A damaged index never keeps the films from playing.
  let shots = null;
  try {
    shots = shotNotebook(directory, {
      catalog: () => db.catalog(),
      exportDirectory: config.shots?.exportDirectory,
      ...testing?.shots,
    });
  } catch { /* Left as it is on disk. The page reports the notebook as unavailable. */ }
  const wall = home && (local || testing?.wallpaper)
    ? wallpaperDesk({ directory, home, offline, db, player, updates, companion: local, session: local ? exitMarker : null, ...testing?.wallpaper })
    : null;
  // This maintenance flag belongs to this host only. A subsequent in-app
  // update must honor the latest user choice even after a manual reopen.
  if (local) delete process.env.GOSTER_HOME_START_CLOSED;
  let devices, tail;
  const servers = [];
  async function listen(tls, proxy = false) {
    const remote = Boolean(tls);
    // Bound the cache to this listener's static allowlist. Never compress
    // pairing responses, personal data, API payloads or media this way.
    const compressed = new Map();
    const password = tls?.password;
    if (
      remote &&
      (!tls.host || !tls.bind || !tls.port || typeof password !== 'string' || password.length < 24)
    )
      throw Error('Device access needs a private host, TLS certificate and a strong password.');
    const server = remote && !proxy
      ? https.createServer({
          cert: readFileSync(tls.cert),
          key: readFileSync(tls.key),
          minVersion: 'TLSv1.2',
        })
      : http.createServer();
    const cookie = 'gm_session=' + randomBytes(32).toString('hex');
    if (tls?.allow)
      server.prependListener('connection', (socket) => {
        if (!socket.remoteAddress?.startsWith(tls.bind.slice(0, tls.bind.lastIndexOf('.') + 1)))
          socket.destroy();
      });
    let origin, hostname;
    server.on('request', async (req, res) => {
      res.setHeader('X-GosterMovies-Build', updates.installed);
      if (proxy) res.setHeader('X-GosterMovies-Listener', 'private-device');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; frame-src https://www.youtube-nocookie.com/embed/; img-src 'self' data: https:; script-src 'self' https://cdn.jsdelivr.net/npm/three@0.180.0/build/; style-src 'self' 'unsafe-inline'; media-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob: https://v3-cinemeta.strem.io",
      );
      const fail = (code) => res.writeHead(code).end();
      try {
        if (tls?.allow && !(await tls.allow(req.socket.remoteAddress))) return fail(403);
        const h = req.headers;
        // Keep all reverse proxies away from desktop-only actions. Serve
        // sends the original Host and replaces the forwarding headers.
        if (!remote && Object.keys(h).some(k => k === 'forwarded' || k.startsWith('x-forwarded-') || k.startsWith('tailscale-')))
          return fail(403);
        const navigation =
          req.method === 'GET' &&
          h['sec-fetch-dest'] === 'document' &&
          (req.url === '/' || req.url === '/index.html' || (proxy && req.url === '/pair'));
        if (
          h.host !== hostname ||
          (h.origin && h.origin !== origin) ||
          (!navigation && h['sec-fetch-site'] && !['none', 'same-origin'].includes(h['sec-fetch-site']))
        )
          return fail(403);
        const access = proxy ? await tls.authorize(req) : null;
        if (access?.bootstrap) {
          if (h['sec-fetch-dest'] && h['sec-fetch-dest'] !== 'document') return fail(403);
          const nonce = randomBytes(20).toString('base64');
          res.setHeader('Content-Security-Policy',
            "default-src 'none'; script-src 'nonce-" + nonce + "'; style-src 'nonce-" + nonce +
            "'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.end(readFileSync(join(root, 'dist', 'pair.html'), 'utf8').replaceAll('PAIR_NONCE', nonce));
        }
        if (access?.redeem) {
          if (h.origin !== origin || h['x-gostermovies'] !== '1' || updates.switching) return fail(403);
          const login = access.redeem((await json(req, 256)).code);
          if (!login) return fail(403);
          res.setHeader('Set-Cookie', login);
          res.setHeader('Content-Type', 'application/json');
          return res.end('{"ok":true}');
        }
        if (proxy && !access?.allowed) {
          if (navigation && access?.needsPairing) {
            res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
            return res.end('On the PC, open Connect phone or iPad in the GosterMovies menu. Scan the QR code with your camera to sign in.');
          }
          return fail(403);
        }
        if (
          remote && !access?.session &&
          !timingSafeEqual(
            digest(h.authorization || ''),
            digest('Basic ' + Buffer.from('goster:' + password).toString('base64')),
          )
        ) {
          // Background requests should never open a system password prompt.
          if (!proxy || (req.method === 'GET' && ['/', '/index.html'].includes(req.url)))
            res.setHeader('WWW-Authenticate', 'Basic realm="GosterMovies"');
          return fail(401);
        }
        const url = new URL(req.url, origin);
        const name = url.pathname.slice(1) || 'index.html';
        const session = access?.session ? 'gm_session=' + access.session : cookie;
        const authenticated = h.cookie?.split(/;\s*/).includes(session);
        if (name === 'index.html' && req.method === 'GET') {
          // Only a top-level visit to this exact PC origin grants a browser session.
          if (h['sec-fetch-dest'] && h['sec-fetch-dest'] !== 'document') return fail(403);
          access?.pair?.();
          res.setHeader(
            'Set-Cookie',
            session + '; HttpOnly; SameSite=Strict; Path=/' + (remote ? '; Secure' : ''),
          );
        } else if (!authenticated) return fail(401);
        // This capability is never delegated to a Wi-Fi or Tailscale listener.
        // A reverse proxy can also originate on loopback, so check the listener.
        const desktop = home && !remote && !proxy && req.socket.remoteAddress === '127.0.0.1';
        if (name.startsWith('pc-art/')) {
          if (!desktop) return fail(403);
          const gameAsset=/^\/pc-art\/([a-f0-9]{64})(?:\/(reverse|logo))?$/.exec(req.url);
          if (req.method !== 'GET' || !gameAsset) return fail(404);
          const art = await home.art(gameAsset[1],gameAsset[2]);
          if (!art) return fail(404);
          res.setHeader('Content-Type', art.type);
          return res.end(art.bytes);
        }
        // A fixed public destination. This never contains a pairing ticket, host address or session.
        if (req.url === '/api/store-shop-qr' && req.method === 'GET') {
          const shop = qrcode(0, 'M');
          shop.addData('https://gostlum.com/', 'Byte');
          shop.make();
          res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
          return res.end(shop.createSvgTag({ cellSize: 8, margin: 32 }));
        }
        // One private store figure, behind the same device, origin and session gates as the room.
        if (req.url === '/clerk.glb' && req.method === 'GET' && (!remote || proxy || tls.allow)) {
          const file = join(testing ? directory : join(root, '.runtime'), 'clerk.glb');
          const info = lstatSync(file, { throwIfNoEntry: false });
          if (!info?.isFile() || info.size > 24 * 1024 * 1024) return fail(404);
          res.setHeader('Content-Length', info.size);
          res.setHeader('Content-Type', 'model/gltf-binary');
          return res.end(readFileSync(file));
        }
        // Private scenery for the store: a list, or one listed file.
        if (name.startsWith('lot/') && req.method === 'GET' && (!remote || proxy || tls.allow)) {
          const folder = join(testing ? directory : join(root, '.runtime'), 'lot'), wanted = name.slice(4);
          const files = existsSync(folder) ? readdirSync(folder).filter((file) => /^[a-z0-9-]{1,40}\.(glb|webp|ogg)$/.test(file)) : [];
          if (!wanted) {
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(files));
          }
          const info = files.includes(wanted) && lstatSync(join(folder, wanted), { throwIfNoEntry: false });
          if (!info || !info.isFile() || info.size > 24 * 1024 * 1024) return fail(404);
          res.setHeader('Content-Length', info.size);
          res.setHeader('Content-Type', { glb: 'model/gltf-binary', webp: 'image/webp', ogg: 'audio/ogg' }[wanted.split('.').pop()]);
          return res.end(readFileSync(join(folder, wanted)));
        }
        // Saved frames are private, behind the same gates as the rest of the library.
        if (name.startsWith('shots/') && req.method === 'GET') {
          const picture = shots?.picture(name.slice(6));
          if (!picture) return fail(404);
          res.setHeader('Content-Length', picture.length);
          res.setHeader('Content-Type', 'image/jpeg');
          res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
          return res.end(picture);
        }
        if (files.has(name) && req.method === 'GET') {
          let data = files.get(name);
          if (name === 'index.html')
            data = data
              .toString()
              .replace('<head>', '<head><meta name="goster-build" content="' + updates.installed + '">' +
                (desktop ? '<meta name="goster-desktop" content="windows">' : ''))
              .replace('src="host.js"', 'data-pc-host src="host.js"');
          res.setHeader(
            'Content-Type',
            name.endsWith('.webp') ? 'image/webp' : (name.endsWith('.html')
              ? 'text/html'
              : name.endsWith('.js')
                ? 'text/javascript'
                : name.endsWith('.svg')
                  ? 'image/svg+xml'
                  : 'text/css') + '; charset=utf-8',
          );
          if (remote && data.length > 1024 && /\.(?:js|css|html|svg)$/.test(name) && name !== 'personal-updates.js') {
            res.setHeader('Vary', 'Accept-Encoding');
            if (acceptsGzip(h['accept-encoding'])) {
              if (!compressed.has(name)) {
                compressed.set(name, compress(data, { level: 5 }).catch(() => {
                  compressed.delete(name);
                  return null;
                }));
              }
              const bytes = await compressed.get(name);
              if (bytes) {
                res.setHeader('Content-Encoding', 'gzip');
                return res.end(bytes);
              }
            }
          }
          return res.end(data);
        }
        if (name.startsWith('studio/')) {
          if(req.method!=='GET'||req.url!=='/'+name)return fail(404);
          const bytes=await studioMaterial(testing?directory:join(root,'.runtime'),name.slice(7));
          if(!bytes)return res.writeHead(204).end();
          res.setHeader('Content-Type',name.endsWith('.png')?'image/png':'image/jpeg');
          res.setHeader('Content-Length',bytes.length);
          res.setHeader('Cache-Control','private, max-age=86400');
          return res.end(bytes);
        }
        if (name.startsWith('sleeves/')) {
          const key=/^sleeves\/(tt\d{7,10})\.jpg$/.exec(name);
          if (!desktop || !key || req.method!=='GET' || req.url !== '/'+name) return fail(404);
          const bytes=await sleeve(testing?directory:join(root,'.runtime'),key[1]);
          if(!bytes)return res.writeHead(204).end();
          res.setHeader('Content-Type','image/jpeg');
          res.setHeader('Content-Length',bytes.length);
          return res.end(bytes);
        }
        if (name.startsWith('covers/') && req.method === 'GET') {
          const cover = offline.cover(decodeURIComponent(name.slice(7)));
          if (!cover) return fail(404);
          res.setHeader('Content-Type', cover.type);
          res.setHeader('Content-Length', cover.bytes.length);
          return res.end(cover.bytes);
        }
        if (name.startsWith('artwork/')) {
          const image = /^artwork\/(tt\d{7,10})\.jpg$/.exec(name);
          if (!image || url.search || url.hash || req.url !== '/' + name) return fail(404);
          if (req.method !== 'GET') return fail(405);
          const abort = new AbortController();
          const disconnected = () => {
            if (!res.writableFinished) abort.abort();
          };
          res.once('close', disconnected);
          try {
            const artwork = await fetchArtwork(image[1], {
              signal: abort.signal,
              fetchImpl: testing?.artworkFetch,
            });
            if (abort.signal.aborted || res.destroyed) return;
            res.setHeader('Content-Type', artwork.contentType);
            res.setHeader('Content-Length', artwork.bytes.length);
            return res.end(artwork.bytes);
          } catch (error) {
            if (!res.destroyed) return fail(error.status === 504 ? 504 : 502);
          } finally {
            res.removeListener('close', disconnected);
          }
          return;
        }
        if (name.startsWith('api/')) {
          if (
            h['x-gostermovies'] !== '1' ||
            !['GET', 'POST'].includes(req.method) ||
            (req.method === 'POST' && h.origin !== origin)
          )
            return fail(403);
          const path = name.slice(4);
          if (path === 'desktop') {
            if (!desktop) return fail(403);
            if (req.method !== 'POST') return fail(405);
            if (req.url !== '/api/desktop') return fail(400);
            if (updates.switching) return fail(503);
            const body = await json(req, 512);
            if (updates.switching || res.destroyed) return fail(503);
            const data = wall && body?.action === 'wallpaper' && Object.keys(body).length === 1
              ? wall.report() : await home.command(body);
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(data));
          }
          if (path === 'sense') {
            if (remote || proxy || req.socket.remoteAddress !== '127.0.0.1') return fail(403);
            if (req.method !== 'GET') return fail(405);
            if (req.url !== '/api/sense') return fail(400);
            return sense(res);
          }
          if (
            req.method === 'GET' &&
            !['archive', 'progress', 'catalog', 'cache', 'updates', 'activity', 'shots', 'offline'].includes(path)
          )
            return fail(405);
          const abort = new AbortController();
          res.once('close', () => {
            if (!res.writableFinished) abort.abort();
          });
          const body = req.method === 'GET' ? undefined : await json(req);
          if (
            remote &&
            (path === 'devices' ||
              path === 'updates' ||
              path === 'sync-downloads' ||
              (path === 'cache' && body?.action === 'downloads'))
          )
            return fail(403);
          if (updates.switching && body) return fail(503);
          if (path === 'shots') {
            // Saving reads the frame from the session that is playing. Export is the PC's alone.
            const answer = !shots
              ? { unavailable: true }
              : body
                ? await shots.command(body, { session: player.active, local: !remote, signal: abort.signal })
                : shots.list();
            if (abort.signal.aborted) return;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(answer));
          }
          if (path === 'store-pick') {
            const receipt = db.savePick(body);
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify(receipt));
          }
          // Explicit background preparation belongs to the PC from the moment
          // the request arrives, including discovery. Cancel still goes through the broker.
          const background = path === 'prepare' && body?.background === true;
          const result =
            path === 'devices'
              ? await (tail ?? devices)?.command(body) ?? { enabled: false }
              : path === 'updates'
                ? body
                  ? await updates.command(body)
                  : updates.status()
                : path === 'search'
                  ? await catalogSearch(body, abort.signal)
                  : await player.api(path, body, background ? undefined : abort.signal);
          if (abort.signal.aborted) {
            if (!background && result.session) await player.api('stop', { session: result.session });
            return;
          }
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(result));
        }
        const media = /^media\/([0-9a-f]{48})\/((?:seg\/)?[a-z0-9.-]+)$/.exec(name);
        if (media && ['GET', 'HEAD'].includes(req.method))
          return await player.send(media[1], media[2], req, res);
        fail(404);
      } catch (error) {
        if (res.destroyed) return;
        if (res.headersSent) return res.destroy();
        const status = [409, 422].includes(error.status) ? error.status : 400;
        res.writeHead(status, { 'Content-Type': 'application/json' });
        const { restartRequired, restartKey, unverifiedResume, resumePosition, sources } = error;
        res.end(
          JSON.stringify({
            code: (status === 422 && typeof error.code === 'string') ||
                (status === 409 && ['PLAYER_BUSY', 'SESSION_MOVED'].includes(error.code))
              ? error.code : undefined,
            takeover: status === 409 && error.code === 'PLAYER_BUSY' ? error.takeover : undefined,
            message: status === 400 ? 'Request failed. Check your selection and try again.' : error.message,
            restartRequired,
            restartKey,
            unverifiedResume,
            resumePosition,
            sources,
          }),
        );
      }
    });
    server.listen(proxy ? (testing?.tailStatus ? 0 : proxyPort) : remote ? tls.port : port, remote ? tls.bind : '127.0.0.1');
    await once(server, 'listening');
    servers.push(server);
    hostname = remote
      ? tls.host + (tls.port === 443 ? '' : ':' + tls.port)
      : '127.0.0.1:' + server.address().port;
    origin = (remote ? 'https://' : 'http://') + hostname;
    return origin;
  }
  // Fills the offline list while nobody is watching.
  const filler = setInterval(() => player.api('offline-pulse', {}).catch(() => {}), testing?.offline?.pulseMs ?? 15000).unref();
  async function close() {
    clearInterval(filler);
    offline.close();
    wall?.close();
    home?.close?.();
    await devices?.close();
    for (const srv of servers) {
      srv.close();
      srv.closeAllConnections();
    }
    updates.close();
    await player.close();
  }
  try {
    const origin = await listen();
    if (config.tls) await listen(config.tls);
    else if (local) devices = homeHTTPS(directory, listen);
    // Bind an isolated device listener even when the legacy LAN host is
    // retired. A missing VPN or a port conflict cannot take down localhost.
    if (local || testing?.tailStatus) {
      try {
        const settings = identity(join(directory, 'tailscale-device.json'));
        if (settings) {
          const access = privateDevices(directory, settings, testing?.tailStatus);
          await listen({ ...access, bind:'127.0.0.1', port:443 }, true);
          tail = access;
        }
      } catch {
        console.warn('Private device listener unavailable. Check setup and the loopback port.');
      }
    }
    player.restore();
    wall?.start();
    return { origin, close, player, testProxyPort: testing?.tailStatus && tail ? servers.at(-1).address().port : undefined };
  } catch (error) {
    await close();
    throw error;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = await startHost();
  console.log('GosterMovies is ready at ' + host.origin);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK'])
    process.once(signal, async () => {
      await host.close();
      process.exit(0);
    });
}
