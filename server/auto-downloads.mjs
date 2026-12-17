import { progressKey } from './library.mjs';
import { lookup } from './sources.mjs';

const complete = (p) => p && p.duration > 0 && p.position >= p.duration * 0.97;
const same = (a, b) => a?.season === b.season && a?.episode === b.episode;

export async function following(media, guide, signal) {
  if (media.season === 0) return;
  if (guide) {
    try {
      const { episodes } = await guide({ type: 'series', imdbId: media.imdb, guide: true }, signal);
      if (episodes?.some((e) => same(e, media))) {
        // Do not skip a missing episode or jump to a different show.
        const next =
          episodes.find((e) => e.season === media.season && e.episode === media.episode + 1) ??
          (!episodes.some((e) => e.season === media.season && e.episode > media.episode)
            ? episodes.find((e) => e.season === media.season + 1 && e.episode === 1)
            : null);
        return next && { id: media.id, season: next.season, episode: next.episode };
      }
    } catch {
      signal.throwIfAborted();
    }
  }
  // With no season guide, try the immediate successor only. Normal episode
  // verification still applies. Never guess a season boundary from a filename.
  if (media.episode < 9999) return { id: media.id, season: media.season, episode: media.episode + 1 };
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

// Only a live local tab can renew a sync job. This worker shares cache
// reservations and source history with the player, never its progress writer.
export function autoDownloads({ storage, db, guide, worker, foreground }) {
  const retry = new Map();
  let owner,
    controller,
    task,
    target,
    state = '';
  function enabled() {
    return storage().downloadMode === 'saved';
  }
  function info() {
    if (!enabled()) return {};
    const current = worker.active;
    return {
      syncMessage: state,
      preparation: target
        ? {
            ...target,
            saved: true,
            message: current ? 'Saved for Later' : 'Finding a source…',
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
  async function pick(watching, signal, capabilities) {
    const progress = db.items();
    const entries = db.snapshot().entries;
    const current = watching?.media ?? progress[0];
    const seen = new Set();
    const queue = [];
    let preview;
    function offer(m) {
      if (!m || (complete(db.progress(m)) && m.episode)) return;
      const key = progressKey(m);
      if (seen.has(key) || (retry.get(key) || 0) > Date.now()) return;
      seen.add(key);
      const cached = storage().candidates(m);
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
        const next = await following(series, guide, signal);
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
  async function run({ request, capabilities }, signal) {
    const { busy, watching } = foreground();
    if (busy) {
      state = 'Waiting for playback or preparation.';
      return;
    }
    if (storage().status().available < storage().block) {
      state = 'Sync paused. No space left in the media cache.';
      return;
    }
    const queue = await pick(watching, signal, capabilities);
    signal.throwIfAborted();
    const selected = queue[0];
    if (!selected) {
      state = watching ? 'No further episode queued.' : 'No downloads waiting.';
      return;
    }
    if (!enabled() || foreground().busy || foreground().watching !== watching) return;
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
    state = selected.episode ? 'Syncing an episode.' : 'Syncing Saved for Later.';
    try {
      await worker.api('prepare', { ...selected, quality: 'auto', capabilities, request }, signal);
    } catch {
      if (!signal.aborted) {
        retry.set(progressKey(selected), Date.now() + 10 * 60000);
        state = 'Source unavailable. Will check again later.';
      }
      target = undefined;
    }
  }
  async function pulse(body, signal) {
    if (!enabled() || !/^[a-z0-9-]{12,80}$/i.test(body.request)) return {};
    if (worker.active) {
      if (owner === body.request) worker.active.used = Date.now();
      return {};
    }
    if (task || worker.busy) return {};
    if (target) {
      if (
        !storage()
          .status()
          .items.some((m) => progressKey(m) === progressKey(target) && m.complete)
      )
        retry.set(progressKey(target), Date.now() + 10 * 60000);
      target = undefined;
    }
    owner = body.request;
    controller = new AbortController();
    const linked = AbortSignal.any([signal, controller.signal]);
    task = run(body, linked);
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
    async close() {
      await stop();
      await worker.close();
    },
  };
}
