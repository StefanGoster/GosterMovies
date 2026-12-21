import { progressKey } from './library.mjs';
import { lookup } from './sources.mjs';

const complete = (p) => p && p.duration > 0 && p.position >= p.duration * 0.97;
const same = (a, b) => a?.season === b.season && a?.episode === b.episode;

export async function following(media, guide, signal, verifyOffline) {
  if (!media.season || !media.episode) return;
  if (guide) {
    try {
      const { episodes, upcoming = [] } = await guide({ type: 'series', imdbId: media.imdb, guide: true }, signal);
      if (episodes?.length || upcoming.length) {
        if (!episodes?.some((e) => same(e, media))) return;
        const later = (e) => e.season === media.season && e.episode > media.episode;
        // Do not skip a missing episode or jump to a different show.
        const next =
          episodes.find((e) => e.season === media.season && e.episode === media.episode + 1) ??
          (!episodes.some(later) && !upcoming.some(later)
            ? episodes.find((e) => e.season === media.season + 1 && e.episode === 1)
            : null);
        if (!next || upcoming.some((e) => same(e, next))) return;
        return { id: media.id, season: next.season, episode: next.episode };
      }
    } catch {
      signal.throwIfAborted();
    }
  }
  // An active player needs evidence of this exact episode even when
  // the guide is offline. Never infer a season boundary from filenames.
  if (media.episode < 9999) {
    const next = { id: media.id, season: media.season, episode: media.episode + 1 };
    return !verifyOffline || (await verifyOffline(next)) ? next : undefined;
  }
}

export function releaseWatched(storage, db, media) {
  if (storage.downloadMode !== 'saved' || media.type !== 'series') return;
  const prior = db
    .items()
    .filter(
      (p) =>
        p.id === media.id &&
        p.season > 0 &&
        (p.season < media.season || (p.season === media.season && p.episode < media.episode)),
    )
    .sort((a, b) => b.season - a.season || b.episode - a.episode)[0];
  if (
    !complete(prior) ||
    !(prior.season === media.season
      ? prior.episode === media.episode - 1
      : prior.season === media.season - 1 && media.episode === 1)
  )
    return;
  for (const entry of storage.records.values()) {
    if (entry.meta.id === media.id && same(entry.meta, prior)) storage.evict(entry);
  }
}

// An episode watched to the end leaves the PC an hour later. Somebody who goes
// on to a later episode during the credits has finished the earlier one too.
// A copy prepared or listed again after that stays until it is watched again.
export const WATCHED_GRACE = 3600_000;
export function clearWatched(storage, db, offline, now = Date.now()) {
  const items = db.items();
  let cleared = 0;
  for (const r of [...storage.records.values()]) {
    const { id, season, episode, preparedAt = 0 } = r.meta;
    if (!episode || !r.bytes || r.pins) continue;
    const p = db.progress(r.meta);
    const at = Date.parse(p?.updatedAt);
    if (!Number.isFinite(at) || now - at < WATCHED_GRACE || preparedAt > at) continue;
    const later = (e) =>
      e.id === id && (e.season > season || (e.season === season && e.episode > episode)) && Date.parse(e.updatedAt) > at;
    if (!complete(p) && !(p.duration > 0 && p.position >= p.duration * 0.9 && items.some(later))) continue;
    if (offline?.watched(r.meta, at) === false) continue;
    if (storage.evict(r)) cleared++;
  }
  return cleared;
}

// A local tab owns idle watchlist work. An active playback session can
// lease this same worker for one verified successor, never the watchlist.
export function autoDownloads({ offline, storage, db, guide, worker, foreground, nextEpisode }) {
  const retry = new Map();
  const failures = new Map();
  // A lease can end normally, be revoked by Play, or fail after the search
  // succeeded. Only delivery failures need a source retry. Bound repeated
  // stalls without sidelining an interrupted, resumable episode for ten minutes.
  function finishTarget() {
    const key = progressKey(target);
    const result = worker.preparationResult;
    const ours = result && result.request === owner;
    if (ours && result.status === 'failed') {
      const attempts = Math.min(6, (failures.get(key) || 0) + 1);
      failures.set(key, attempts);
      retry.set(key, Date.now() + Math.min(600, 30 * 2 ** (attempts - 1)) * 1000);
    } else {
      failures.delete(key);
      retry.delete(key);
      // Partial is normally a space warning. Recheck capacity at the next
      // pulse. Avoid looping on a damaged index if there is still room.
      if (ours && result.status === 'partial' && result.reason !== 'space')
        retry.set(key, Date.now() + 60000);
    }
    target = undefined;
  }
  function fits(title, status, offline) {
    const room = offline ? status.offline.available : status.available;
    if (room >= storage().block) return true;
    // A file's last verified block may need less space than a normal block.
    return room > 0 && status.items.some((item) =>
      Boolean(item.offline) === offline && progressKey(item) === progressKey(title) &&
      item.total > item.bytes && item.total - item.bytes <= room);
  }
  // Title-page checks that found no source, by title and until when.
  const verdicts = new Map();
  // Openings fetched for titles that were then never played. A second look
  // starts at once, but only a few gigabytes of them are kept.
  const openings = new Set();
  function trim(keep = 4 * 1024 ** 3) {
    const cache = storage();
    // Anything since prepared or watched belongs to the viewer and stays.
    const watched = new Set(db.items().map(progressKey));
    let held = 0;
    for (const identity of [...openings].reverse()) {
      const r = cache.records.get(identity);
      if (!r?.bytes || r.meta.preparedAt || watched.has(progressKey(r.meta))) openings.delete(identity);
      else if (!r.pins && (held += r.bytes) > keep && cache.evict(r)) openings.delete(identity);
    }
  }
  let owner,
    controller,
    task,
    target,
    state = '';
  function enabled(session) {
    return storage().downloadMode === 'saved' || session?.prefetch === true || (!session && missing().length > 0);
  }
  // Titles from the offline list without a complete copy yet.
  function missing() {
    return (offline?.wanted() ?? []).filter((title) => {
      const media = mediaFor(title.id, title);
      return media && !storage().candidates(media).length;
    });
  }
  function settle() {
    if (!target?.warm || task) return;
    if (worker.active) return void openings.add(worker.active.identity);
    target = undefined;
    state = '';
  }
  function info() {
    settle();
    if (!enabled() && !target) return {};
    const current = worker.active;
    return {
      syncMessage: state,
      preparation: target && (task || current)
        ? {
            ...target,
            saved: enabled(),
            offline: target.offline === true,
            message: target.offline ? (current ? 'Saving for offline' : 'Finding a source…') : target.warm
              ? current ? 'Ready to start' : 'Checking sources…'
              : current ? (foreground().watching ? 'Next episode' : 'Saved for Later') : 'Finding a source…',
            quality: current?.quality,
            ...current?.cache.status(),
          }
        : null,
    };
  }
  async function stop(request) {
    if (request && request !== owner) return;
    owner = undefined;
    controller?.abort();
    const active = task;
    if (active) await active.catch(() => {});
    await worker.cancelPreparation();
    target = undefined;
    state = '';
  }
  function mediaFor(id, episode) {
    const catalog = db.catalog();
    try {
      return lookup({ id }, catalog);
    } catch {
      try {
        return lookup({ id, season: episode?.season ?? 1, episode: episode?.episode ?? 1 }, catalog);
      } catch {
        return null;
      }
    }
  }
  async function pick(watching, signal, capabilities, offlineOnly) {
    function waitingToRetry(key) {
      if (!(retry.get(key) > Date.now())) return false;
      state = failures.has(key)
        ? 'Download interrupted. Keeping verified data for the next attempt.'
        : 'Waiting to retry an unavailable source.';
      return true;
    }
    if (!watching) {
      // The PC owns the offline list. A browsing tab may close at any time,
      // so its Saved for Later lease must never own an offline transfer.
      const waiting = missing();
      if (waiting.length) {
        const status = storage().status();
        for (const title of waiting) {
          if (waitingToRetry(progressKey(title))) continue;
          if (!fits(title, status, true)) {
            state = 'Waiting for space in the offline library.';
            continue;
          }
          if (!offlineOnly) {
            state = 'Waiting for offline downloads.';
            return [];
          }
          const { id, season, episode, limitBytes } = title;
          return [{ id, season, episode, limitBytes, quality: '1080p', picture: 'sdr', offline: true }];
        }
      }
      if (offlineOnly || storage().downloadMode !== 'saved') return [];
    }
    const progress = db.items();
    const entries = db.snapshot().entries;
    const current = watching?.media ?? progress[0];
    const seen = new Set();
    const queue = [];
    let preview;
    function offer(m) {
      if (!m || (!watching?.prefetch && m.episode && complete(db.progress(m)))) return;
      const key = progressKey(m);
      if (seen.has(key) || waitingToRetry(key)) return;
      seen.add(key);
      const tier = watching?.filters?.quality;
      const cached = storage().candidates(m).filter((item) => !tier || tier === 'auto' || item.quality === tier);
      const target = { id: m.id, season: m.season, episode: m.episode };
      if (!cached.length) {
        queue.push(target);
        return;
      }
      // Only when saved titles are prepared and playback is idle. Check
      // higher tiers without evicting or replacing a ready-to-play file.
      const quality = capabilities?.uhd ? '4k' : '1080p';
      if (
        !preview &&
        !watching &&
        entries[m.id]?.value.watchlist &&
        !cached.some((row) => row.quality === quality || row.quality === '4k') &&
        (retry.get('check:' + key) || 0) <= Date.now()
      ) preview = { ...target, quality, check: true };
    }
    if (current?.episode) {
      const series = mediaFor(current.id, current);
      if (series && (watching || entries[series.id]?.value.watchlist || current === progress[0])) {
        const next = watching ? await nextEpisode(watching) : await following(series, guide, signal);
        if (next) offer(mediaFor(next.id, next));
      }
    }
    if (watching) return queue;
    const saved = Object.entries(entries)
      .filter(([, entry]) => entry.value.watchlist)
      .sort((a, b) => b[1].revision - a[1].revision);
    for (const [id] of saved) {
      const last = progress.find((p) => p.id === id);
      const media = mediaFor(id, last);
      if (!media) continue;
      if (media.type === 'movie' || !complete(last)) offer(media);
      if (media.type === 'series' && (last || storage().candidates(media).length) && !queue.length) {
        const next = await following(media, guide, signal);
        if (next) offer(mediaFor(id, next));
      }
      if (queue.length >= 16) break;
    }
    if (!queue.length && preview) queue.push(preview);
    return queue;
  }
  async function run({ request, capabilities }, signal, session) {
    const { busy, watching } = foreground();
    if ((session ?? null) !== (watching ?? null)) return;
    if (busy) {
      state = 'Waiting for playback or preparation.';
      return;
    }
    state = '';
    const queue = await pick(watching, signal, capabilities, request === 'offline-library');
    signal.throwIfAborted();
    const selected = queue[0];
    if (!selected) {
      state ||= watching ? 'No further episode queued.' : 'No downloads waiting.';
      return;
    }
    if (!selected.offline && !selected.check && !fits(selected, storage().status(), false)) {
      state = 'Sync paused. No space left in the media cache.';
      return;
    }
    if (!enabled(session) || foreground().busy || foreground().watching !== watching) return;
    if (selected.check) {
      const key = 'check:' + progressKey(selected);
      state = 'Checking higher-quality file lists…';
      try {
        await worker.api('check-saved', { ...selected, capabilities, request }, signal);
        retry.set(key, Date.now() + 6 * 3600000);
        state = 'Found a possible upgrade. Quality is checked at playback.';
      } catch {
        if (!signal.aborted) {
          retry.set(key, Date.now() + 30 * 60000);
          state = 'No higher-quality match yet. Your saved copy is unchanged.';
        }
      }
      return;
    }
    target = selected;
    state = selected.offline ? 'Saving a title for offline.' : selected.episode ? 'Syncing an episode.' : 'Syncing Saved for Later.';
    try {
      await worker.api('prepare', {
        quality: 'auto', ...selected, ...session?.filters, capabilities, request,
      }, signal);
    } catch {
      if (!signal.aborted) {
        retry.set(progressKey(selected), Date.now() + 10 * 60000);
        state = 'Source unavailable. Will check again later.';
      }
      target = undefined;
    }
  }
  // An open title page leases the worker to find and connect one source, so
  // Play can start on it at once. Repeating the call keeps the lease.
  async function warm({ request, capabilities, selected, filters, cached }) {
    settle();
    if (typeof request !== 'string' || !/^[a-z0-9-]{12,80}$/i.test(request)) return {};
    const key = progressKey(selected);
    // A title waiting on the offline list is fetched whole, not just opened.
    if (missing().some((title) => progressKey(title) === key && (retry.get(key) || 0) <= Date.now())) return { busy: true };
    if (task || worker.busy) {
      if (target?.warm) {
        if (owner !== request || progressKey(target) !== key) return { busy: true };
        if (worker.active) worker.active.used = Date.now();
        return { warming: true, ready: Boolean(worker.active) };
      }
      // The title in front of the viewer goes before the Saved for Later
      // queue, which carries on at its next turn. A next episode keeps its place.
      if (owner === 'offline-library' || foreground().busy || foreground().watching || verdicts.get(key) > Date.now() || cached())
        return { busy: true };
      await stop();
      if (task || worker.busy) return { busy: true };
    }
    if (verdicts.get(key) > Date.now()) return { unavailable: true };
    const { busy, watching } = foreground();
    if (busy || watching) return { busy: true };
    if (cached()) return { cached: true };
    trim();
    // Too little room for a useful opening. Give the older ones up first.
    if (storage().status().available < Math.min(96 * 1024 ** 2, storage().quota / 4)) trim(0);
    if (storage().status().available < storage().block) return { busy: true };
    owner = request;
    controller = new AbortController();
    const { signal } = controller;
    target = { ...selected, warm: true };
    state = 'Getting a title ready to play.';
    const run = worker
      .api('prepare', { ...selected, ...filters, capabilities, request, warm: true }, signal)
      .then(
        () => verdicts.delete(key),
        (error) => {
          // Only a search that came back empty is worth telling the viewer about.
          if (signal.aborted || /^CACHE/.test(error?.code)) return;
          if (verdicts.size > 200) verdicts.clear();
          verdicts.set(key, Date.now() + 10 * 60000);
        },
      )
      .finally(() => {
        if (task === run) task = null;
      });
    task = run;
    return { warming: true };
  }
  // Play for the same title takes over the connected source. While the check
  // is still choosing one, wait for it instead of starting a second search.
  async function claim(media, req, signal) {
    const key = progressKey(media);
    if (!target?.warm || progressKey(target) !== key) return null;
    if (task) {
      const left = Promise.withResolvers();
      signal.addEventListener('abort', left.resolve, { once: true });
      try {
        await Promise.race([task, left.promise]);
      } finally {
        signal.removeEventListener('abort', left.resolve);
      }
      if (signal.aborted || !target?.warm || progressKey(target) !== key) return null;
    }
    const s = worker.release(key, req);
    if (!s) return null;
    // A played copy is the viewer's from here on.
    openings.delete(s.identity);
    owner = target = undefined;
    state = '';
    return s;
  }
  async function pulse(body, signal, session) {
    settle();
    // Only the live player can request or renew a successor. In particular
    // a timer for the offline list has no lease on that playback session.
    if ((foreground().watching ?? null) !== (session ?? null)) return {};
    if (session && session.nextRequest !== body.request) return {};
    if (!enabled(session) || !/^[a-z0-9-]{12,80}$/i.test(body.request)) return {};
    if (worker.active) {
      if (owner === body.request) worker.active.used = Date.now();
      return {};
    }
    if (task || worker.busy) return {};
    if (target) finishTarget();
    owner = body.request;
    controller = new AbortController();
    const linked = AbortSignal.any([signal, controller.signal]);
    task = run(body, linked, session);
    try {
      await task;
    } catch {
      if (!linked.aborted) state = 'Sync paused. Will retry shortly.';
    } finally {
      task = null;
    }
    return {};
  }
  return {
    get busy() {
      return Boolean(task || worker.busy);
    },
    info,
    stop,
    pulse,
    warm,
    claim,
    activity: () => (target?.warm && task ? worker.activity : null),
    unavailable: (media) => verdicts.get(progressKey(media)) > Date.now(),
    async close() {
      await stop();
      await worker.close();
    },
  };
}
