(function (global) {
  'use strict';

  const BASE = 'https://v3-cinemeta.strem.io';
  const ERA = { first: 1990, last: 2012, coreFirst: 1995, coreLast: 2005 };
  const YEARS = [2000, 1999, 2001, 1998, 2002, 1997, 2003, 1996, 2004, 1995, 2005, 1994, 2006, 1993, 2007, 1992, 2008, 1991, 2009, 1990, 2010, 2011, 2012];
  const NEW_FROM = 2010;
  const AISLES = [['for-you', 'Staff picks'], ['new', 'New releases'], ['action', 'Action'], ['scifi', 'Sci-fi & fantasy'], ['comedy', 'Comedy'], ['family', 'Family'], ['drama', 'Drama'], ['suspense', 'Suspense'], ['crime', 'Crime'], ['horror', 'Horror'], ['discover', 'Find more films']];
  const NO_STOCK = { movies: [], shelf: movie => movie.shelf || 'suspense', byName: (a, b) => String(a.title).localeCompare(String(b.title)), plan: null };
  const ERA_SHELVES = [
    { id: 'all', label: 'All years', first: 1990, last: 2012 },
    { id: 'core', label: '1995–2005', first: 1995, last: 2005 },
    { id: 'early', label: '1990–1994', first: 1990, last: 1994 },
    { id: 'late', label: '2006–2012', first: 2006, last: 2012 }
  ];
  const STAFF_IDS = ['the-prestige-2006', 'national-treasure-2004', 'the-mummy-1999', 'the-game-1997', 'sneakers-1992', 'memento-2000', 'zodiac-2007', 'the-ninth-gate-1999', 'the-illusionist-2006', 'the-usual-suspects-1995', 'a-simple-plan-1998', 'red-rock-west-1993'];
  const instances = new WeakMap();
  const cache = new Map();

  function text(value, limit) {
    return typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit || 2400) : '';
  }

  function https(value) {
    if (typeof value !== 'string' || value.length > 3000) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch (_) { return ''; }
  }

  function titleKey(value) {
    return text(value, 250).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }

  function eligible(movie) {
    return movie && (movie.type || 'movie') === 'movie' && Number.isInteger(movie.year) && movie.year >= ERA.first && movie.year <= ERA.last;
  }

  function inEra(movie, selectedEra) {
    const shelf = ERA_SHELVES.find(item => item.id === selectedEra);
    return Boolean(eligible(movie) && shelf && movie.year >= shelf.first && movie.year <= shelf.last);
  }

  function returnFocusTarget(opener, storeId, index, cases, fallback) {
    const usable = node => node && node.isConnected && !node.disabled && !node.hidden && typeof node.focus === 'function';
    if (usable(opener)) return opener;
    const available = Array.from(cases || []).filter(usable);
    const replacement = available.find(node => node.dataset && node.dataset.storeId === storeId);
    if (replacement) return replacement;
    if (available.length) return available[Math.min(Math.max(Number.isInteger(index) ? index : 0, 0), available.length - 1)];
    return usable(fallback) ? fallback : null;
  }

  function runtime(value) {
    if (Number.isInteger(value) && value > 0 && value <= 400) return value;
    if (typeof value !== 'string') return null;
    let match = value.match(/^\s*(\d{1,3})\s*(?:m|min|mins|minutes)\s*$/i);
    if (match) return runtime(Number(match[1]));
    match = value.match(/^\s*(\d{1,2})\s*h(?:ours?)?\s*(?:(\d{1,2})\s*(?:m|min|mins|minutes))?\s*$/i);
    return match ? runtime(Number(match[1]) * 60 + Number(match[2] || 0)) : null;
  }

  function normalize(raw, expectedType) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const imdbId = text(raw.imdbId || raw.imdb_id || raw.id, 30);
    if (!/^tt\d{7,10}$/.test(imdbId)) return null;
    const kind = raw.type || expectedType || 'movie';
    if (!['movie', 'series'].includes(kind)) return null;
    const title = text(raw.name || raw.title, 200);
    const yearText = String(raw.year || raw.releaseInfo || raw.released || '');
    const match = yearText.match(/^(\d{4})(?:\D|$)/);
    const year = match ? Number(match[1]) : NaN;
    const poster = https(raw.poster);
    if (!title || !Number.isInteger(year) || year < 1880 || year > 2200 || !poster) return null;
    const source = BASE + '/meta/' + kind + '/' + imdbId + '.json';
    const cast = Array.isArray(raw.cast) ? raw.cast.map(value => text(value, 100)).filter(Boolean).slice(0, 8) : [];
    const genres = Array.isArray(raw.genres) ? [...new Set(raw.genres.map(value => text(value, 50)).filter(Boolean))].slice(0, 12) : [];
    const movie = {
      id: 'imdb-' + imdbId, imdbId, type: kind, title, name: title, year, poster,
      description: text(raw.description), descriptionSource: source,
      cast, genres, recognition: genres.slice(0, 3), source, posterSource: source, added: true
    };
    const background = https(raw.background || raw.backdrop);
    if (background) { movie.background = background; movie.backdrop = background; }
    const minutes = runtime(raw.runtimeMinutes || raw.runtime);
    if (minutes && kind === 'movie') { movie.runtimeMinutes = minutes; movie.runtimeSource = source; }
    if (typeof raw.runtime === 'string') movie.runtime = text(raw.runtime, 60);
    return movie;
  }

  function supported(catalog, name) {
    return (catalog.extraSupported || []).includes(name) || (catalog.extra || []).some(extra => extra.name === name);
  }

  function catalogURL(catalog, extras) {
    if (!catalog || catalog.type !== 'movie' || !/^[a-zA-Z0-9_-]+$/.test(catalog.id)) throw new Error('This catalog is unavailable.');
    const parts = Object.entries(extras || {}).map(([name, value]) => {
      if (!supported(catalog, name)) throw new Error('The catalog does not support this filter.');
      return encodeURIComponent(name) + '=' + encodeURIComponent(String(value));
    });
    return BASE + '/catalog/movie/' + encodeURIComponent(catalog.id) + (parts.length ? '/' + parts.join('&') : '') + '.json';
  }

  function movieKey(movie) { return (movie.type || 'movie') + ':' + titleKey(movie.title || movie.name) + ':' + movie.year; }

  function inferredIMDb(movie) {
    const explicit = global.GosterCatalog?.imdbId(movie) || movie.imdbId || (/^imdb-(tt\d{7,10})$/.exec(movie.id || '') || [])[1];
    if (/^tt\d{7,10}$/.test(explicit || '')) return explicit;
    const meta = (global.GOSTER_DISCOVERY_DATA || {})[movie.id] || {};
    const match = /\/meta\/movie\/(tt\d{7,10})\.json$/.exec(meta.backdropSource || '');
    return match ? match[1] : null;
  }

  function mount(options) {
    options = options || {};
    const container = options.container;
    if (!container || typeof container.append !== 'function') throw new TypeError('A store container is required.');
    if (instances.has(container)) return instances.get(container);
    const doc = container.ownerDocument;
    // Well-known rentals stand beside the library. They join it only when taken home.
    const shop = global.GosterStoreStock || NO_STOCK;
    let catalog = [];
    let byId = new Map(), byIMDb = new Map(), byTitle = new Map();
    let visible = false, destroyed = false, scene = null, scenePromise = null, sceneFailed = false;
    let sceneMovies = [], rows = [], shown = 24, aisle = 'for-you', searchMode = false, query = '', selectedEra = 'all';
    let receipt = null;
    let browseVersion = 0, browseController = null, detailController = null, detailVersion = 0;
    let remoteCursor = 0, remotePool = [], manifest = null, busy = false;
    let selected = null, opener = null, openerStoreId = null, openerIndex = 0, pendingSave = false, detailLoading = false, selectionBlocked = false;
    const confirmed = new Set();
    const unconfirmed = new Set();
    const confirmedInspo = new Set();
    const unconfirmedInspo = new Set();

    function el(tag, className, content) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (content !== undefined) node.textContent = content;
      return node;
    }
    function button(label, className, action) {
      const node = el('button', className, label);
      node.type = 'button';
      if (action) node.addEventListener('click', action);
      return node;
    }
    function state() { try { return typeof options.getState === 'function' ? options.getState() || {} : {}; } catch (_) { return {}; } }
    function setCatalog(next) {
      catalog = (Array.isArray(next) ? next : next && Array.isArray(next.movies) ? next.movies : []).filter(movie => movie && typeof movie.id === 'string');
      byId = new Map(catalog.map(movie => [movie.id, movie]));
      byIMDb = new Map(); byTitle = new Map();
      catalog.forEach(movie => { const id = inferredIMDb(movie); if (id) byIMDb.set(id, movie); byTitle.set(movieKey(movie), movie); });
    }
    function existing(movie) { return byId.get(movie.id) || (movie.imdbId && byIMDb.get(movie.imdbId)) || byTitle.get(movieKey(movie)) || null; }
    function canonical(movie) {
      const known = existing(movie);
      const result = known ? Object.assign({}, movie, known) : Object.assign({}, movie);
      result.type = result.type || 'movie';
      result.name = result.title;
      result.imdbId = (known && inferredIMDb(known)) || result.imdbId || inferredIMDb(result);
      const facts = (global.GOSTER_DISCOVERY_DATA || {})[result.id] || {};
      if (!result.runtimeMinutes && facts.runtimeMinutes) { result.runtimeMinutes = facts.runtimeMinutes; result.runtimeSource = facts.runtimeSource; }
      if (!result.background && facts.backdrop) { result.background = facts.backdrop; result.backdrop = facts.backdrop; }
      return result;
    }
    function poster(movie) {
      try { if (typeof options.getPoster === 'function') { const value = https(options.getPoster(movie)); if (value) return value; } } catch (_) { /* Use the source URL. */ }
      return https(movie.poster);
    }
    function isHome(movie) {
      if (unconfirmed.has(movieKey(movie))) return false;
      const known = existing(movie);
      return confirmed.has(movie.id) || confirmed.has(movie.imdbId) || Boolean(known && state()[known.id] && state()[known.id].watchlist);
    }
    function isInspo(movie) {
      if (unconfirmedInspo.has(movieKey(movie))) return false;
      const known = existing(movie);
      return confirmedInspo.has(movie.id) || confirmedInspo.has(movie.imdbId) || Boolean(known && state()[known.id] && state()[known.id].inspo);
    }
    function genreMatch(movie, value) {
      if (['for-you', 'discover'].includes(value)) return true;
      return value === 'new' ? movie.year >= NEW_FROM : shop.shelf(movie) === value;
    }
    function sorted(values, allEras) {
      const seen = new Set();
      const seenIds = new Set();
      const saved = state();
      const unique = values.map(canonical).filter(movie => {
        if (!allEras && !searchMode && aisle === 'discover' && saved[movie.id]?.status === 'watched') return false;
        if (!eligible(movie) || (!allEras && !inEra(movie, selectedEra)) || !https(movie.poster) || seen.has(movieKey(movie)) || seenIds.has(movie.imdbId || movie.id)) return false;
        seenIds.add(movie.imdbId || movie.id);
        seen.add(movieKey(movie)); return true;
      });
      return unique.sort((a, b) => {
        const coreA = a.year >= ERA.coreFirst && a.year <= ERA.coreLast ? 0 : 1;
        const coreB = b.year >= ERA.coreFirst && b.year <= ERA.coreLast ? 0 : 1;
        if (coreA !== coreB) return coreA - coreB;
        const watchedA = saved[a.id] && saved[a.id].status === 'watched' ? 1 : 0;
        const watchedB = saved[b.id] && saved[b.id].status === 'watched' ? 1 : 0;
        if (!searchMode && watchedA !== watchedB) return watchedA - watchedB;
        const rankA = STAFF_IDS.indexOf(a.id), rankB = STAFF_IDS.indexOf(b.id);
        return (rankA < 0 ? 100 : rankA) - (rankB < 0 ? 100 : rankB);
      });
    }

    // Genre shelves run from A to Z. Staff picks keep their own order.
    function shelfRows() {
      const own = aisle === 'discover' ? [] : aisle === 'for-you' ? catalog : catalog.concat(shop.movies);
      const found = sorted(own.concat(remotePool).filter(movie => eligible(movie) && genreMatch(movie, aisle)));
      return ['for-you', 'discover'].includes(aisle) ? found : found.sort(shop.byName);
    }
    // The whole floor, whichever aisle is open.
    let floor = null, floorKey = '';
    function shopFloor() {
      if (!shop.plan) return null;
      const all = sorted(catalog.concat(shop.movies), true);
      const key = all.map(movie => movie.id).sort().join();
      if (key !== floorKey) {
        floorKey = key;
        const ready = all.map(movie => Object.assign({}, movie, { poster: poster(movie) }));
        const known = new Set(catalog.map(movie => movie.id));
        floor = shop.plan(ready, ready.filter(movie => known.has(movie.id)));
      }
      return floor;
    }

    const root = el('section', 'video-store');
    root.setAttribute('aria-label', 'GOSTBUSTERS video store');
    const header = el('header', 'store-header');
    const brand = el('div', 'store-brand');
    const heading = el('h1', 'store-title', 'GOSTBUSTERS');
    brand.append(heading, el('span', 'store-brand-subtitle', 'VIDEO CLUB'));
    if (typeof options.logoUrl === 'string') {
      try {
        const base = new URL(doc.baseURI);
        const url = new URL(options.logoUrl, base);
        if (['https:', 'http:'].includes(url.protocol) && url.origin === base.origin && !url.username && !url.password) {
          const logo = el('img', 'store-brand-image'); logo.alt = ''; logo.hidden = true; logo.decoding = 'async';
          logo.addEventListener('load', () => { logo.hidden = false; brand.classList.add('has-logo'); });
          logo.addEventListener('error', () => { logo.hidden = true; brand.classList.remove('has-logo'); });
          logo.src = url.href; brand.prepend(logo);
        }
      } catch (_) { /* The original ticket lettering remains available. */ }
    }
    header.append(brand);
    const counter = el('div', 'store-counter');
    const controls = el('form', 'store-controls');
    const label = el('label', 'sr-only', 'Search the video store'); label.htmlFor = 'storeSearch';
    const input = el('input', 'store-search'); input.id = 'storeSearch'; input.type = 'search'; input.maxLength = 120; input.placeholder = 'What are we watching tonight?'; input.autocomplete = 'off';
    const searchButton = button('Search', 'store-search-button'); searchButton.id = 'storeSearchButton'; searchButton.type = 'submit';
    controls.append(label, input, searchButton);
    counter.append(controls);
    global.GmLucky?.mount({ counter, options: () => sorted([...catalog, ...remotePool], true), state, open: openDetail });
    const filters = el('div', 'store-filter-board');
    const aisles = el('nav', 'store-aisles'); aisles.setAttribute('aria-label', 'Video store aisles');
    const aisleButtons = new Map();
    AISLES.forEach(([value, name]) => { const node = button(name, 'store-aisle', () => chooseAisle(value)); node.dataset.storeAisle = value; node.setAttribute('aria-pressed', String(value === aisle)); aisleButtons.set(value, node); aisles.append(node); });
    const eras = el('nav', 'store-year-shelves'); eras.setAttribute('aria-label', 'Choose a year shelf');
    const eraButtons = new Map();
    ERA_SHELVES.forEach(item => {
      const node = button(item.label, 'store-year', () => chooseEra(item.id));
      node.dataset.storeEra = item.id; node.setAttribute('aria-pressed', String(item.id === selectedEra));
      eraButtons.set(item.id, node); eras.append(node);
    });
    filters.append(aisles, eras);
    const shelfInfo = el('div', 'store-floor-header');
    const status = el('p', 'store-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const caseCount = el('span', 'store-case-count'); caseCount.setAttribute('aria-hidden', 'true');
    shelfInfo.append(status, caseCount);
    const room = el('div', 'store-room');
    const stage = el('div', 'store-scene-stage'); stage.setAttribute('aria-label', 'Explore the video store shelves');
    const shelves = el('div', 'store-shelves');
    room.append(stage, shelves);
    const more = button('Browse another shelf', 'store-load-more', () => loadMore());
    const discoverMore = button('Find more films from this era', 'store-discover-more', () => discover());
    const footer = el('div', 'store-footer'); footer.append(more, discoverMore);
    // The room fills the window. Search and aisles sit on it as a shop sign.
    const front = el('div', 'store-front');
    const sign = el('div', 'store-sign');
    // On a phone the search field waits behind this button.
    const finder = el('button', 'store-search-toggle'); finder.type = 'button';
    finder.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
    const openSearch = (open) => {
      sign.classList.toggle('is-searching', open);
      finder.setAttribute('aria-expanded', String(open));
      finder.setAttribute('aria-label', open ? 'Back to the aisles' : 'Search the video store');
      if (open) input.focus();
    };
    openSearch(false);
    finder.addEventListener('click', () => openSearch(!sign.classList.contains('is-searching')));
    sign.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !sign.classList.contains('is-searching') || !finder.offsetParent) return;
      event.stopPropagation(); openSearch(false); finder.focus();
    });
    sign.append(finder, header, counter, filters);
    front.append(sign, shelfInfo);
    root.append(front, room, footer); container.append(root);

    const dialog = el('dialog', 'dialog store-detail'); dialog.id = 'storeFilmDialog'; dialog.setAttribute('aria-labelledby', 'storeFilmTitle');
    const close = button('Close', 'store-detail-close', () => closeDetail()); close.setAttribute('aria-label', 'Close film details');
    const layout = el('div', 'store-detail-layout');
    const detailPoster = el('img', 'store-detail-poster'); detailPoster.alt = ''; detailPoster.decoding = 'async';
    const detailSleeve = el('div', 'store-detail-sleeve');
    detailSleeve.append(el('span', 'store-detail-format', 'GOSTBUSTERS · MOVIE NIGHT'), detailPoster);
    const body = el('div', 'store-detail-body');
    const detailTitle = el('h2'); detailTitle.id = 'storeFilmTitle';
    const detailMeta = el('p', 'store-detail-meta');
    const detailDescription = el('p', 'store-detail-description');
    const detailCast = el('p', 'store-detail-cast');
    const actions = el('div', 'store-detail-actions');
    const takeHome = button('Take home', 'button primary store-take-home', () => saveSelected());
    const inspo = button('Save for Inspo', 'button secondary store-inspo', () => saveInspo());
    const source = el('a', 'store-source', 'Title source'); source.target = '_blank'; source.rel = 'noopener noreferrer';
    const detailStatus = el('p', 'store-detail-status'); detailStatus.setAttribute('role', 'status'); detailStatus.setAttribute('aria-live', 'polite');
    const receiptCard = el('div', 'store-receipt'); receiptCard.hidden = true;
    const receiptTitle = el('strong', 'store-receipt-title');
    const receiptText = el('span', 'store-receipt-text');
    receiptCard.append(el('span', 'store-receipt-label', 'GOSTBUSTERS · YOUR PICK'), receiptTitle, receiptText, button('Back to the shelves', 'store-receipt-back', () => closeDetail()));
    actions.append(takeHome, inspo); body.append(el('p', 'store-detail-eyebrow', 'READ THE BACK'), detailTitle, detailMeta, detailDescription, detailCast, actions, detailStatus, receiptCard, source);
    layout.append(detailSleeve, body); dialog.append(close, layout); doc.body.append(dialog);

    async function json(url, signal) {
      const stored = cache.get(url);
      if (stored && Date.now() - stored.time < 300000) return stored.data;
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (signal) { if (signal.aborted) controller.abort(); else signal.addEventListener('abort', abort, { once: true }); }
      const timeout = setTimeout(abort, 18000);
      try {
        const response = await global.fetch(url, { signal: controller.signal, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error('The catalog is temporarily unavailable. Please try again.');
        const data = await response.json();
        if (!data || typeof data !== 'object') throw new Error('The catalog returned an invalid response.');
        cache.set(url, { time: Date.now(), data });
        if (cache.size > 48) cache.delete(cache.keys().next().value);
        return data;
      } finally { clearTimeout(timeout); if (signal) signal.removeEventListener('abort', abort); }
    }
    async function getManifest(signal) {
      if (!manifest) {
        const value = await json(BASE + '/manifest.json', signal);
        if (!Array.isArray(value.catalogs)) throw new Error('The catalog is unavailable.');
        manifest = value;
      }
      return manifest;
    }
    function metas(data) { return Array.isArray(data.metas) ? data.metas.map(value => normalize(value, 'movie')).filter(movie => eligible(movie)) : []; }
    function setBusy(value, message) { busy = value; root.setAttribute('aria-busy', String(value)); more.disabled = value; discoverMore.disabled = value; if (message !== undefined) status.textContent = message; }
    function beginBrowse(message) { if (browseController) browseController.abort(); browseController = new AbortController(); const version = ++browseVersion; setBusy(true, message); return { version, signal: browseController.signal }; }

    function updateScene() {
      // The room pages independent banks of cases. The accessible grid still
      // creates only the visible shelf buttons, deferring additional images.
      sceneMovies = rows.slice(0, 240).map(movie => Object.assign({}, movie, { poster: poster(movie) }));
      if (!visible || destroyed || sceneFailed) return;
      if (scene) { try { scene.update(sceneMovies, shopFloor()); if (scene.setActive) scene.setActive(true); } catch (_) { sceneFailed = true; stage.hidden = true; root.classList.add('no-room'); } return; }
      if (scenePromise || !global.GosterStoreScene || typeof global.GosterStoreScene.mount !== 'function') return;
      scenePromise = Promise.resolve().then(() => global.GosterStoreScene.mount(stage, { movies: sceneMovies, floor: shopFloor(), onSelect: movie => openDetail(movie), getPoster: poster })).then(value => {
        if (!value || typeof value.update !== 'function') throw new Error('Scene unavailable');
        if (destroyed) { value.destroy(); return; }
        scene = value; scene.update(sceneMovies, shopFloor()); if (scene.setActive) scene.setActive(visible);
      }).catch(() => { if (!destroyed) { sceneFailed = true; stage.hidden = true; root.classList.add('no-room'); } }).finally(() => { scenePromise = null; });
    }

    function render() {
      if (destroyed) return;
      const focusedId = doc.activeElement && shelves.contains(doc.activeElement) ? doc.activeElement.dataset.storeId : null;
      shelves.replaceChildren();
      aisleButtons.forEach((node, value) => node.setAttribute('aria-pressed', String(!searchMode && value === aisle)));
      eraButtons.forEach((node, value) => node.setAttribute('aria-pressed', String(value === selectedEra)));
      root.dataset.era = selectedEra;
      caseCount.textContent = rows.length + (rows.length === 1 ? ' case on this shelf' : ' cases on these shelves');
      const selectedRows = rows.slice(0, shown);
      for (let index = 0; index < selectedRows.length; index += 8) {
        const shelf = el('section', 'store-shelf');
        const heading = searchMode ? 'Your search' : aisle === 'discover' ? 'From the back catalogue' : AISLES.find(item => item[0] === aisle)[1];
        const shelfLabel = el('div', 'store-shelf-heading');
        const range = String(index + 1).padStart(2, '0') + '—' + String(Math.min(index + 8, selectedRows.length)).padStart(2, '0');
        shelfLabel.append(el('h3', 'store-shelf-title', heading), el('span', 'store-shelf-range', range));
        shelf.append(shelfLabel);
        const cases = el('div', 'store-cases');
        selectedRows.slice(index, index + 8).forEach(movie => {
          const card = button('', 'store-case', () => openDetail(movie, card));
          card.dataset.storeId = movie.id; card.setAttribute('aria-label', movie.title + ', ' + movie.year + ', view details');
          const jacket = el('span', 'store-case-jacket');
          const format = el('span', 'store-case-format', 'MOVIE'); format.setAttribute('aria-hidden', 'true');
          const image = el('img', 'store-cover'); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
          const url = poster(movie); if (url) image.src = url;
          image.addEventListener('error', () => { image.hidden = true; card.classList.add('store-cover-missing'); }, { once: true });
          jacket.append(format, image);
          const label = el('span', 'store-case-label');
          label.append(el('span', 'store-case-title', movie.title), el('span', 'store-case-meta', String(movie.year)));
          card.append(jacket, label);
          const entry = state()[movie.id];
          const badge = isHome(movie) ? 'Taken home' : entry && entry.status === 'watched' ? 'Watched' : entry && entry.status === 'possible' ? 'Possibly watched' : '';
          if (badge) jacket.append(el('span', 'store-library-badge', badge));
          cases.append(card);
        });
        shelf.append(cases); shelves.append(shelf);
      }
      if (!selectedRows.length && !busy) shelves.append(el('p', 'store-empty', searchMode ? 'No matching films on this year shelf. Try All years or another title.' : 'This shelf is empty. Try another aisle or find more films from these years.'));
      more.hidden = rows.length <= shown && (searchMode || remoteCursor >= activeYears().length || aisle !== 'discover');
      discoverMore.hidden = searchMode || remoteCursor >= activeYears().length;
      if (focusedId) {
        const replacement = Array.from(shelves.querySelectorAll('.store-case')).find(node => node.dataset.storeId === focusedId);
        if (replacement) replacement.focus({ preventScroll: true });
      }
      updateScene();
    }

    function activeYears() { return YEARS.filter(year => inEra({ type: 'movie', year }, selectedEra)); }
    function eraLabel() { const value = ERA_SHELVES.find(item => item.id === selectedEra); return value.first + '–' + value.last; }
    function chooseEra(value) {
      if (!ERA_SHELVES.some(item => item.id === value) || value === selectedEra) return;
      selectedEra = value; remoteCursor = 0; shown = 24;
      if (browseController) browseController.abort(); ++browseVersion; setBusy(false);
      if (searchMode && input.value.trim()) { search(); return; }
      rows = shelfRows();
      status.textContent = 'Browsing ' + eraLabel() + '. Pick a case that takes you back.';
      render(); if (aisle === 'discover' && !rows.length) discover();
    }
    function chooseAisle(value) {
      aisle = value; searchMode = false; query = ''; input.value = ''; shown = 24;
      if (browseController) browseController.abort(); ++browseVersion; setBusy(false);
      rows = shelfRows();
      status.textContent = value === 'discover' ? 'More films from the same era, ready to take home.' : 'Pick up a case. Read the back. Make it a movie night.';
      render(); if (value === 'discover' && !remotePool.length) discover();
    }

    async function discover() {
      const request = beginBrowse('Checking another shelf from ' + eraLabel() + '…');
      const genre = aisle;
      try {
        const info = await getManifest(request.signal);
        const yearCatalog = info.catalogs.find(value => value.type === 'movie' && value.id === 'year' && supported(value, 'genre'));
        if (!yearCatalog) throw new Error('This catalog does not offer the requested era.');
        const allowedYears = new Set((yearCatalog.genres || ((yearCatalog.extra || []).find(extra => extra.name === 'genre') || {}).options || []).map(String));
        const years = activeYears().slice(remoteCursor, remoteCursor + 2).filter(year => allowedYears.has(String(year)));
        if (!years.length) { status.textContent = 'You have reached the end of this era’s shelves.'; remoteCursor = activeYears().length; return; }
        const results = await Promise.all(years.map(year => json(catalogURL(yearCatalog, { genre: year }), request.signal)));
        if (destroyed || request.version !== browseVersion) return;
        remoteCursor += 2; remotePool = sorted(remotePool.concat(...results.map(metas)), true);
        searchMode = false;
        if (genre === 'for-you') aisle = 'discover';
        rows = shelfRows();
        shown = Math.max(shown, 24);
        status.textContent = rows.length ? 'Real films from the era. Take one home to add it to your library.' : 'No matching films on this shelf. Try the next shelf.';
      } catch (error) {
        if (!destroyed && request.version === browseVersion) status.textContent = error.name === 'AbortError' ? 'The catalog took too long. Try this shelf again.' : text(error.message, 200);
      } finally { if (!destroyed && request.version === browseVersion) { setBusy(false); render(); } }
    }

    async function search() {
      const value = input.value.trim().slice(0, 120);
      if (!value) { chooseAisle('for-you'); return; }
      query = value; searchMode = true; shown = 24;
      const request = beginBrowse('Looking for “' + value + '”…');
      const local = catalog.concat(shop.movies).filter(movie => eligible(movie) && titleKey(movie.title).includes(titleKey(value)));
      rows = sorted(local); render();
      try {
        const info = await getManifest(request.signal);
        const searchCatalog = info.catalogs.find(item => item.type === 'movie' && supported(item, 'search'));
        if (!searchCatalog) throw new Error('Search is temporarily unavailable.');
        const results = await json(catalogURL(searchCatalog, { search: value }), request.signal);
        if (destroyed || request.version !== browseVersion) return;
        rows = sorted(local.concat(metas(results)));
        status.textContent = rows.length + (rows.length === 1 ? ' film' : ' films') + ' from ' + eraLabel() + ' found for “' + value + '”.';
      } catch (error) {
        if (!destroyed && request.version === browseVersion) status.textContent = rows.length ? 'Showing matches from your curated collection. Online search is unavailable right now.' : error.name === 'AbortError' ? 'Search took too long. Please try again.' : text(error.message, 200);
      } finally { if (!destroyed && request.version === browseVersion) { setBusy(false); render(); } }
    }

    function loadMore() { if (shown < rows.length) { shown += 24; render(); } else if (!searchMode) discover(); }
    function paintDetail(movie, message) {
      selected = canonical(movie);
      detailTitle.textContent = selected.title;
      const bits = [selected.year, selected.runtimeMinutes ? selected.runtimeMinutes + ' min' : '', (selected.genres || []).slice(0, 3).join(' · ')].filter(Boolean);
      detailMeta.textContent = bits.join(' · ');
      detailDescription.textContent = selected.description || 'A story summary is not available for this title yet.';
      detailCast.textContent = Array.isArray(selected.cast) && selected.cast.length ? selected.cast.slice(0, 5).join(' · ') : '';
      detailCast.hidden = Boolean(options.showExtras) || !detailCast.textContent;
      const image = poster(selected); detailPoster.hidden = !image; if (image) detailPoster.src = image;
      const sourceURL = https(selected.source || selected.descriptionSource); source.hidden = !sourceURL; if (sourceURL) source.href = sourceURL;
      takeHome.textContent = isHome(selected) ? 'In your library' : 'Take home';
      takeHome.disabled = pendingSave || detailLoading || selectionBlocked || isHome(selected) || !eligible(selected) || typeof options.onTakeHome !== 'function';
      inspo.hidden = typeof options.onInspo !== 'function';
      inspo.textContent = isInspo(selected) ? 'Saved for Inspo' : 'Save for Inspo';
      inspo.disabled = pendingSave || detailLoading || selectionBlocked || isInspo(selected) || !eligible(selected);
      detailStatus.textContent = message || (isHome(selected) ? 'Saved for your next movie night.' : 'Adds the title to your library and saves it for later.');
      const savedReceipt = receipt && receipt.key === movieKey(selected);
      receiptCard.hidden = !savedReceipt;
      if (savedReceipt) {
        receiptTitle.textContent = selected.title;
        receiptText.textContent = receipt.kind === 'inspo' ? 'Saved for Inspo. Make it part of your next idea.' : 'Taken home. Saved for your next movie night.';
      }
    }
    async function openDetail(movie, sourceNode) {
      if (destroyed || !eligible(movie)) return;
      if (detailController) detailController.abort(); detailController = new AbortController();
      const version = ++detailVersion; opener = sourceNode || doc.activeElement; pendingSave = false; detailLoading = true; selectionBlocked = false; receipt = null;
      openerStoreId = opener && opener.dataset && opener.dataset.storeId || movie.id;
      openerIndex = Array.from(shelves.querySelectorAll('.store-case')).indexOf(opener);
      paintDetail(movie, 'Checking the title details…');
      if (!dialog.open) { if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', ''); }
      options.showExtras?.(selected, dialog, title => openDetail(title, opener));
      dialog.scrollTop = 0;
      close.focus();
      try {
        let candidate = canonical(movie);
        if (!candidate.imdbId) {
          const info = await getManifest(detailController.signal);
          const searchCatalog = info.catalogs.find(item => item.type === 'movie' && supported(item, 'search'));
          if (searchCatalog) {
            const data = await json(catalogURL(searchCatalog, { search: candidate.title }), detailController.signal);
            const matches = metas(data).filter(item => movieKey(item) === movieKey(candidate));
            if (matches.length === 1) candidate = canonical(matches[0]);
          }
        }
        if (candidate.imdbId) {
          const data = await json(BASE + '/meta/movie/' + candidate.imdbId + '.json', detailController.signal);
          const full = normalize(data.meta, 'movie');
          if (!full || full.imdbId !== candidate.imdbId || !eligible(full)) {
            const error = new Error('This title could not be confirmed within the store’s 1990–2012 collection.');
            error.blockTitle = true; throw error;
          }
          candidate = canonical(Object.assign({}, full, { id: candidate.id }));
        }
        if (!destroyed && version === detailVersion && dialog.open) { detailLoading = false; paintDetail(candidate); }
      } catch (error) {
        if (!destroyed && version === detailVersion && dialog.open) {
          detailLoading = false; selectionBlocked = Boolean(error.blockTitle);
          paintDetail(movie, selectionBlocked ? error.message : error.name === 'AbortError' ? 'Details took too long. The available title information is shown.' : 'The available title information is shown. Extra details are unavailable right now.');
        }
      }
    }
    function closeDetail() {
      if (detailController) detailController.abort(); ++detailVersion;
      if (dialog.open && typeof dialog.close === 'function') dialog.close(); else { dialog.removeAttribute('open'); restoreDetailFocus(); }
    }
    function restoreDetailFocus() {
      if (!visible || destroyed) return;
      const target = returnFocusTarget(opener, selected && selected.id || openerStoreId, openerIndex, shelves.querySelectorAll('.store-case'), input);
      if (target) target.focus({ preventScroll: true });
    }
    async function saveSelected() {
      if (!selected || pendingSave || detailLoading || selectionBlocked || !eligible(selected) || typeof options.onTakeHome !== 'function') return;
      const movie = selected; const version = detailVersion;
      unconfirmed.add(movieKey(movie));
      pendingSave = true; takeHome.disabled = true; inspo.disabled = true; takeHome.textContent = 'Taking home…'; detailStatus.textContent = 'Adding this title to your library…';
      try {
        const result = await options.onTakeHome(Object.assign({}, movie, { poster: poster(movie) || movie.poster, shelf: undefined, stock: undefined }));
        if (!result || result.success !== true || result.saved !== true || !result.entry || typeof result.entry.id !== 'string') throw new Error(result?.message || 'The title was not saved. Please try again.');
        const entry = result.entry;
        setCatalog(catalog.filter(item => item.id !== entry.id).concat(entry));
        unconfirmed.delete(movieKey(movie));
        confirmed.add(entry.id); if (movie.imdbId) confirmed.add(movie.imdbId);
        receipt = { key: movieKey(Object.assign({}, movie, entry)), kind: 'home' };
        if (scene && scene.sale) scene.sale();
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(Object.assign({}, movie, entry), 'In your library. Ready for your next movie night.'); }
        render();
      } catch (error) {
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(movie, text(error.message, 220) || 'The title was not saved. Please try again.'); }
      } finally { if (version === detailVersion) pendingSave = false; }
    }
    async function saveInspo() {
      if (!selected || pendingSave || detailLoading || selectionBlocked || !eligible(selected) || typeof options.onInspo !== 'function') return;
      const movie = selected; const version = detailVersion;
      unconfirmedInspo.add(movieKey(movie)); pendingSave = true;
      takeHome.disabled = true; inspo.disabled = true; inspo.textContent = 'Saving inspiration…'; detailStatus.textContent = 'Adding this title to your inspiration…';
      try {
        const result = await options.onInspo(Object.assign({}, movie, { poster: poster(movie) || movie.poster, shelf: undefined, stock: undefined }));
        if (!result || result.success !== true || result.saved !== true || !result.entry || typeof result.entry.id !== 'string') throw new Error(result?.message || 'The inspiration was not saved. Please try again.');
        const entry = result.entry;
        setCatalog(catalog.filter(item => item.id !== entry.id).concat(entry));
        unconfirmedInspo.delete(movieKey(movie)); confirmedInspo.add(entry.id); if (movie.imdbId) confirmedInspo.add(movie.imdbId);
        receipt = { key: movieKey(Object.assign({}, movie, entry)), kind: 'inspo' };
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(Object.assign({}, movie, entry), 'Saved for Inspo. Add a note or tags in your Inspo collection.'); }
        render();
      } catch (error) {
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(movie, text(error.message, 220) || 'The inspiration was not saved. Please try again.'); }
      } finally { if (version === detailVersion) pendingSave = false; }
    }
    controls.addEventListener('submit', event => { event.preventDefault(); search(); });
    dialog.addEventListener('close', () => { if (detailController) detailController.abort(); ++detailVersion; restoreDetailFocus(); });
    detailPoster.addEventListener('error', () => { detailPoster.hidden = true; });

    const api = {
      show(nextCatalog) {
        if (destroyed) return;
        if (Array.isArray(nextCatalog) || nextCatalog && Array.isArray(nextCatalog.movies)) api.refresh(nextCatalog);
        visible = true; root.hidden = false; if (scene && scene.setActive) scene.setActive(true);
        global.requestAnimationFrame ? global.requestAnimationFrame(updateScene) : updateScene();
      },
      hide() { visible = false; root.hidden = true; closeDetail(); if (scene && scene.setActive) scene.setActive(false); },
      refresh(nextCatalog) {
        if (destroyed) return;
        if (nextCatalog) setCatalog(nextCatalog);
        if (!searchMode) rows = shelfRows();
        else rows = sorted(rows);
        render(); if (selected && dialog.open) paintDetail(selected);
      },
      focusSearch() { if (finder.offsetParent) openSearch(true); else input.focus(); },
      destroy() {
        destroyed = true; ++browseVersion; ++detailVersion;
        if (browseController) browseController.abort(); if (detailController) detailController.abort();
        if (scene && scene.destroy) scene.destroy(); closeDetail(); dialog.remove(); root.remove(); instances.delete(container);
      }
    };
    setCatalog(options.catalog); rows = shelfRows(); status.textContent = 'Pick up a case. Read the back. Make it a movie night.'; render(); root.hidden = true;
    instances.set(container, api); return api;
  }

  const publicAPI = { mount };
  global.GosterVideoStore = publicAPI;
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount, normalize, eligible, inEra, returnFocusTarget, runtime, catalogURL, titleKey, ERA, ERA_SHELVES };
})(typeof window !== 'undefined' ? window : globalThis);
