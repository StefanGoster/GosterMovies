/* The PC host activates this script with an attribute in its HTML response.
   A plain static copy continues to use the original local-only store. */
(() => {
  if (!document.currentScript?.hasAttribute('data-pc-host')) return;
  const api = (window.gmApi = async (path, body, signal) => {
    const response = await fetch('/api/' + path, {
      method: body == null ? 'GET' : 'POST',
      headers: { 'X-GosterMovies': '1', 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      cache: 'no-store',
      body: body == null ? undefined : JSON.stringify(body),
      signal,
      keepalive: ['stop', 'heartbeat', 'cancel'].includes(path) || (path === 'event' && body?.event === 'failure'),
    });
    if (response.status === 401) throw new Error('Reload GosterMovies to reconnect to the PC.');
    const result = await response.json();
    if (!response.ok)
      throw Object.assign(new Error(result.message || 'The PC could not complete this request.'), {
        status: response.status,
        sources: result.sources,
        code: result.code,
        takeover: result.takeover,
        restartRequired: result.restartRequired,
        restartKey: result.restartKey,
        unverifiedResume: result.unverifiedResume,
        resumePosition: result.resumePosition,
      });
    return result;
  });

  // Compare only against revisions this profile has actually observed. Never
  // label an in-flight edit with a revision fetched after that edit was made.
  const key = 'gostermovies:pc-revisions:v1';
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const empty = { revision: 0, value: { status: 'unmarked', watchlist: false, rating: null } };
  const $ = (id) => document.getElementById(id);
  const changed = () => Object.assign(new Error('Conflicting selections'), { status: 409 });
  let applying = false,
    busy = false,
    again = false,
    conflict = false;

  // The store creates an empty archive on first visit. Missing local data
  // (e.g. a removed browser key) must not be uploaded as an intentional reset.
  let fresh = false;
  try {
    fresh = localStorage.getItem(FilmArchiveStore.keys.current) == null;
  } catch (_) {
    /* The archive will pause saving if storage is unavailable. */
  }

  function saved(onPC) {
    window.gmSynced = onPC;
    if (gmArchive.read().canSave)
      $('saveStatus').textContent = onPC ? 'Saved on this PC' : 'Saved in this browser';
  }

  function hydrateCatalog(entries) {
    if (!Array.isArray(entries) || !entries.length || !window.GosterCatalog || !window.gmArchive) return;
    const missing = entries.filter((entry) => !FILM_CATALOG.movies.some((movie) => movie.id === entry.id));
    if (!missing.length) return;
    applying = true;
    try {
      gmArchive.registerCatalog(missing);
    } finally {
      applying = false;
    }
  }

  async function exchange(resolving) {
    // Title metadata must be known on both sides before the history parser
    // sees a new ID. This also restores taken-home titles in another browser.
    const additions = window.GosterCatalog?.entries() || [];
    const catalog = await api('catalog', additions.length ? { entries: additions } : undefined,
      AbortSignal.timeout?.(12000));
    window.GosterCatalog?.setIdentities?.(catalog.identities);
    hydrateCatalog(catalog.entries);
    const { state, appliedUpdates, canSave } = gmArchive.read();
    if (!canSave) return;
    // A different tab can commit its local changes before our queued storage
    // event runs. Wait for the store to adopt them before calculating a delta.
    if (!gmArchive.isCurrent()) return;
    const prior = fresh ? {} : JSON.parse(localStorage.getItem(key) || '{}');
    const previous = prior.entries || {};
    const entries = [];
    for (const [id, value] of Object.entries(state)) {
      const base = previous[id] || empty;
      if (!equal(value, base.value)) entries.push({ id, ...value, revision: base.revision });
    }
    const newMarkers = appliedUpdates.some((value) => !prior.appliedUpdates?.includes(value));
    const write = !resolving && (entries.length || newMarkers);
    const result = await api(
      'archive',
      write ? { entries, appliedUpdates } : undefined,
      AbortSignal.timeout?.(12000),
    );
    hydrateCatalog(result.catalogAdditions);
    const latest = gmArchive.read();
    if (!latest.canSave) return;
    const next = {};
    for (const [id, value] of Object.entries(latest.state)) {
      const host = result.entries[id] || empty;
      const base = previous[id] || empty;
      if (host.revision < base.revision) throw Error('The PC library is older than this browser.');
      const observed = state[id] || empty.value;
      const edited = !equal(value, observed);
      if (edited && !equal(host.value, observed) && !equal(host.value, value)) throw changed();
      const unsent = resolving && !equal(value, base.value) && host.revision === base.revision;
      next[id] = edited || unsent ? value : host.value;
      if (!equal(next[id], host.value)) again = true;
    }
    const markers = [...new Set([...latest.appliedUpdates, ...result.appliedUpdates])];
    if (!equal(latest.state, next) || !equal(latest.appliedUpdates, markers)) {
      applying = true;
      try {
        gmArchive.replace(next, { appliedUpdates: markers, pcSync: true });
      } finally {
        applying = false;
      }
      if (!gmArchive.read().canSave) return;
    }
    // The store can preserve Inspiration that an older PC snapshot omitted.
    // Recheck the accepted value so that retained fields are sent immediately
    // and the save label does not claim an acknowledgement the PC never made.
    const accepted = gmArchive.read();
    for (const [id, value] of Object.entries(accepted.state)) {
      if (!equal(value, (result.entries[id] || empty).value)) again = true;
    }
    if (accepted.appliedUpdates.some((value) => !result.appliedUpdates.includes(value))) again = true;
    localStorage.setItem(key, JSON.stringify(result));
    window.GosterPlayback?.syncWatched?.(result.entries);
    fresh = false;
    conflict = false;
    $('syncNotice').hidden = true;
    saved(!again);
  }

  async function sync(resolving = false) {
    if (applying || !window.gmArchive || (conflict && !resolving)) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    $('syncResolve').disabled = $('syncRetry').disabled = true;
    try {
      if (navigator.locks) await navigator.locks.request(key, () => exchange(resolving));
      else await exchange(resolving);
    } catch (error) {
      conflict ||= error.status === 409;
      saved(false);
      $('syncNotice').hidden = false;
      $('syncResolve').hidden = !conflict;
      $('syncRetry').hidden = conflict;
      $('syncMessage').textContent = conflict
        ? 'This browser and the PC changed the same title. Sync is paused. You can export this list and keep the PC version of conflicting titles.'
        : 'PC sync paused. Changes are kept in this browser.';
    } finally {
      busy = false;
      $('syncResolve').disabled = $('syncRetry').disabled = false;
      if (again) {
        again = false;
        queueMicrotask(sync);
      }
    }
  }

  window.gmSyncLibrary = () => sync();
  const help = $('archiveStorageHelp');
  help.querySelector('h3').textContent = 'Your library lives on the PC.';
  help.querySelector('p').textContent =
    'Selections sync from this browser to your PC. Export a backup to keep a separate copy. Continue Watching saves playback progress separately and leaves your watched status up to you.';
  const playbackHelp = document.createElement('section');
  const heading = document.createElement('h3');
  heading.textContent = 'Playing from the PC';
  const instructions = document.createElement('p');
  instructions.textContent =
    'Auto prefers supported 4K and 1080p, with 720p as a fallback. Choose a specific quality to require it. Choose Source for alternatives or Audio to switch languages. Play and Prepare send the title ID and episode to the configured providers. The free preset can also search RuTor by movie title and year after failed checks. Direct torrents expose your IP address to peers. Stop disconnects peers. The PC keeps verified video within a 90 GB limit. Use Prepare to fetch ahead, or Cache & updates to manage it.';
  playbackHelp.append(heading, instructions);
  help.after(playbackHelp);
  $('syncResolve').onclick = () => {
    $('exportList').click();
    sync(true);
  };
  $('syncRetry').onclick = () => sync();
  window.addEventListener('gm-archive', () => {
    if (!applying) {
      saved(false);
      sync();
    }
  });
  window.addEventListener('DOMContentLoaded', () => {
    window.GosterMoviesLibraryBridge?.registerConsumer(async (record) => {
      // Catalog registration prepares an identity, never starts a download.
      // Only acknowledge the queue once the PC has durably accepted it.
      const title = window.GosterCatalog?.entries().find((entry) => entry.id === record.id);
      if (!title && record.id.startsWith('imdb-')) throw Error('Catalog metadata is not ready.');
      if (title) await api('catalog', { entries: [title] }, AbortSignal.timeout?.(12000));
      sync();
      return { success: true };
    });
    sync();
  });
  window.addEventListener('focus', () => sync());
  setInterval(() => {
    if (!document.hidden) sync();
  }, 30000);
})();
