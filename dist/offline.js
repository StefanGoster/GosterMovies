/* Everything that keeps working without a network. One page holds the films
   saved on the PC and the survival guide. The same module knows
   whether the outside world answers, swaps missing covers for the copies on
   the PC, and stops a title that is not saved from searching for a source. */
(() => {
  'use strict';
  const api = window.gmApi;
  const $ = (id) => document.getElementById(id);
  const el = (tag, name, text) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return node;
  };
  const SWITCH = 'gm-offline-mode', ASKED = 'gm-offline-covers';
  const saved = (key, value) => {
    try {
      if (value === undefined) return localStorage.getItem(key);
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* Private browsing keeps the choice for this page only. */ }
    return null;
  };
  let chosen = saved(SWITCH) === '1', reached = true, state = null, root = null, context = null, tab = 'films', timer, busy = false;
  const covers = new Set(), listeners = new Set();
  const active = () => chosen || !reached || navigator.onLine === false;

  // --- Covers ---------------------------------------------------------------
  // Each saved cover is filed under its IMDb number.
  let files = null;
  function index() {
    if (files) return files;
    files = new Map();
    for (const item of Object.values(window.GosterArtwork?.entries || {}))
      for (const url of [item.poster, item.texture, item.small]) if (url && item.imdbId) files.set(url.split('/').pop(), item.imdbId);
    return files;
  }
  function number(url) {
    const meta = /^https:\/\/images\.metahub\.space\/(?:poster|background|logo)\/\w+\/(tt\d{7,10})\/img/.exec(url) || /\/artwork\/(tt\d{7,10})\.jpg/.exec(url);
    if (meta) return /background|logo/.test(url) ? null : meta[1];
    return /^https:\/\/image\.tmdb\.org\//.test(url) ? index().get(url.split('/').pop()) || null : null;
  }
  const local = (url) => {
    const id = typeof url === 'string' && url ? number(url) : null;
    return id && covers.has(id) ? '/covers/' + id : null;
  };
  // Runs before the page's own handler, which would remove the picture.
  window.addEventListener('error', (event) => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || image.dataset.kept) return;
    const copy = local(image.currentSrc || image.src);
    if (!copy) return;
    event.stopImmediatePropagation();
    image.dataset.kept = '1';
    image.removeAttribute('srcset');
    image.src = copy;
  }, true);
  function keepCovers() {
    const stamp = 'rooms-' + new Date().toISOString().slice(0, 10);
    if (active() || saved(ASKED) === stamp || !['localhost', '127.0.0.1'].includes(location.hostname)) return;
    const items = new Map();
    const add = (id, url) => { if (/^tt\d{7,10}$/.test(id || '') && url) items.set(id, url); };
    for (const item of window.GosterRU || []) add(item.imdbId, 'https://images.metahub.space/poster/small/' + item.imdbId + '/img');
    for (const movie of [...(window.GosterComedy?.movies || []), ...(window.GosterStoreStock?.movies || []), ...(window.FILM_CATALOG?.movies || [])]) {
      const item = window.GosterArtwork?.entries?.[movie.id], meta = /\/(tt\d{7,10})\/img$/.exec(movie.poster || '');
      if (item) add(item.imdbId, (item.texture || item.poster).replace(/\/t\/p\/w\d+\//, '/t/p/w342/'));
      else if (meta) add(meta[1], movie.poster);
    }
    api('offline', { action: 'covers', items: [...items].map(([id, url]) => ({ id, url })) }).then(() => saved(ASKED, stamp)).catch(() => {});
  }

  // --- State ----------------------------------------------------------------
  const key = (item) => [item.id, item.season ?? '', item.episode ?? ''].join('/');
  const copies = () => [...(state?.items || []).filter((item) => item.complete), ...(state?.other || []).filter(item => item.complete !== false)];
  const has = (item) => copies().some((copy) => key(copy) === key(item));
  const find = (id) => context?.find?.(id) || window.FILM_CATALOG?.movies.find((movie) => movie.id === id) || null;
  const label = (item) => (find(item.id)?.title || 'A saved title') + (item.episode ? ' · S' + item.season + ' E' + item.episode : '');
  const gigabytes = (bytes) => (bytes / 1e9).toFixed(bytes % 1e9 && bytes < 1e11 ? 1 : 0);
  const size = (bytes) => (bytes / 1024 ** 3).toFixed(bytes < 10 * 1024 ** 3 ? 1 : 0) + ' GB';

  function announce() {
    const on = active();
    document.body.classList.toggle('is-offline', on);
    const pill = $('offlinePill');
    if (pill) { pill.hidden = !on; pill.textContent = chosen ? 'Offline mode' : 'No network'; }
    const entry = $('offlineToggle');
    if (entry) { entry.setAttribute('aria-pressed', String(chosen)); entry.querySelector('span').textContent = chosen ? 'Leave offline mode' : 'Offline mode'; }
    for (const listener of listeners) listener(on);
    paint();
  }
  function choose(on) {
    chosen = on;
    saved(SWITCH, on ? '1' : null);
    if (on) toast('Offline mode is on. Only films saved on this PC will play.');
    else { toast('Offline mode is off.'); refresh(true); }
    announce();
  }
  let notice;
  function toast(text) {
    if (!notice) { notice = el('div', 'offline-toast'); notice.setAttribute('role', 'status'); document.body.append(notice); }
    const dialog = [...document.querySelectorAll('dialog[open]')].pop();
    (dialog || document.body).append(notice);
    notice.textContent = text;
    notice.classList.add('show');
    clearTimeout(notice.timer);
    notice.timer = setTimeout(() => notice.classList.remove('show'), 5200);
  }
  async function refresh(probe = false) {
    if (!api || busy) return;
    busy = true;
    try {
      const next = await api('offline', { probe: probe || undefined, list: !covers.size || undefined }, AbortSignal.timeout(9000));
      if (next.unavailable) return;
      take(next);
    } catch { /* The host is restarting, or this device lost it. */ } finally {
      busy = false;
    }
  }
  function take(next) {
    state = next;
    for (const id of next.covers || []) covers.add(id);
    const before = active();
    if (typeof next.online === 'boolean') reached = next.online;
    if (before !== active()) announce();
    else paint();
    button();
  }
  const send = async (body) => {
    try { take(await api('offline', body)); return true; }
    catch (error) { toast(error.message || 'The PC could not change the list.'); return false; }
  };

  // --- The button on a title ------------------------------------------------
  let title = null;
  const picked = () => (title ? { id: title.id, ...(title.type === 'series' ? { season: Number($('playSeason').value), episode: Number($('playEpisode').value) } : {}) } : null);
  function button() {
    const control = $('detailOffline'), item = picked();
    if (!control || !item) return;
    // A film the PC picked can still make room. Pressing the button keeps it for good.
    const row = state?.items.find((entry) => key(entry) === key(item)), done = has(item), own = row && !row.auto;
    control.disabled = !state || (title.type === 'series' && (!$('playSeason').validity.valid || !$('playEpisode').validity.valid));
    control.classList.toggle('is-kept', Boolean(own));
    control.setAttribute('aria-pressed', String(Boolean(own)));
    control.textContent = row?.auto && row.complete ? 'Keep for offline' : row ? (row.complete ? 'Saved for offline ✓' : row.total ? 'Saving ' + Math.floor((row.bytes / row.total) * 100) + '%' : 'On the offline list') : done ? 'Keep for offline' : 'Save for offline';
  }
  function detail(movie) {
    title = movie;
    if (!$('detailOffline')) {
      const control = el('button', 'button secondary');
      control.id = 'detailOffline';
      control.onclick = async () => {
        const item = picked(), row = state?.items.find((entry) => key(entry) === key(item) && !entry.auto);
        // A preview has no PC identity until the viewer takes an action.
        if (!row) {
          try { await window.gmArchive?.ensureTitle?.(item.id); }
          catch { toast('The PC could not save this title. Please try again.'); return; }
        }
        if (await send({ action: row ? 'remove' : 'add', ...item })) toast(row ? 'Taken off the offline list.' : 'On the offline list. The PC saves it at 1080p while nothing is playing.');
      };
      $('detailPrepare').after(control);
      for (const id of ['playSeason', 'playEpisode']) $(id).addEventListener('input', button);
    }
    button();
  }
  // Play asks first. Without a network only a finished copy can start.
  function blocks(request) {
    if (!active() || has(request)) return false;
    toast('This one is not saved on the PC. Open Offline to see what is ready to watch.');
    return true;
  }

  // --- The page -------------------------------------------------------------
  const TABS = [['films', 'Saved films'], ['guide', 'Survival guide']];
  const parts = {};
  function poster(id) {
    const frame = el('span', 'offline-poster'), movie = find(id);
    const url = movie && (context?.poster?.(movie) || movie.poster);
    if (url) {
      const image = el('img');
      image.alt = ''; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      image.onerror = () => image.remove();
      image.src = (active() && local(url)) || url;
      frame.append(image);
    }
    return frame;
  }
  function row(item, listed) {
    const node = el('li', 'offline-row' + (item.complete ? ' is-ready' : '') + (item.active ? ' is-active' : ''));
    const movie = find(item.id), share = item.total ? Math.min(1, item.bytes / item.total) : 0;
    const open = el('button', 'offline-open');
    open.append(poster(item.id));
    const copy = el('span', 'offline-copy');
    copy.append(el('strong', '', label(item)));
    const left = item.eta > 0 ? ', about ' + (item.eta < 90 ? 'a minute' : Math.round(item.eta / 60) + ' min') + ' left' : '';
    copy.append(el('span', '', [movie?.year, item.complete ? (item.quality || 'Saved') + ', ' + size(item.total) + ', ready' :
      item.total ? Math.floor(share * 100) + '% of ' + size(item.total) + (item.active ? left : ', waiting') : item.active ? 'Finding a source' : item.waiting ? 'No room yet' : state.paused ? 'Paused' : 'Waiting its turn', item.auto ? 'Old free film' : ''].filter(Boolean).join(' · ')));
    if (!item.complete) { const bar = el('span', 'offline-bar'); bar.style.setProperty('--share', share); copy.append(bar); }
    open.append(copy);
    open.setAttribute('aria-label', label(item) + '. Open');
    // The saved file belongs to an episode. A series title alone would
    // reopen the most recent playhead or the pilot, even for a complete row.
    const selection = item.episode == null ? undefined : { season: item.season, episode: item.episode };
    open.onclick = () => context?.open?.(item.id, selection);
    node.append(open);
    if (item.complete) {
      const play = el('button', 'button primary offline-play', 'Play');
      play.setAttribute('aria-label', 'Play ' + label(item));
      play.onclick = () => {
        if (!movie) return open.onclick();
        if (selection) return window.GosterPlayback?.playEpisode(movie, selection);
        window.GosterPlayback?.play(movie);
      };
      node.append(play);
    }
    const change = el('button', 'button secondary', listed ? 'Remove' : 'Keep');
    change.setAttribute('aria-label', (listed ? 'Remove ' : 'Keep ') + label(item));
    change.onclick = () => send({ action: listed ? 'remove' : 'add', id: item.id, season: item.season, episode: item.episode });
    node.append(change);
    return node;
  }
  // Films for this library's own taste: saved for later first, then what fits best.
  // Nothing is fetched until somebody presses Save.
  function taste(holder, all) {
    const taken = new Set([...all.filter((item) => !item.auto), ...(state.other || [])].map((item) => item.id));
    const list = (context?.suggest?.() || []).filter((entry) => !taken.has(entry.id)).slice(0, 12);
    if (list.length) {
      holder.append(el('h2', '', 'Picked for your taste'), el('p', 'offline-note', 'From your saved list, then the films that fit what you liked. Press Save and the PC fetches it at 1080p. Nothing is saved until you choose it.'));
      const rows = el('ul', 'offline-list offline-taste');
      for (const entry of list) {
        const movie = find(entry.id), name = movie?.title || entry.id, node = el('li', 'offline-row is-pick'), open = el('button', 'offline-open'), copy = el('span', 'offline-copy');
        copy.append(el('strong', '', name), el('span', '', [movie?.year, entry.why].filter(Boolean).join(', ')));
        open.append(poster(entry.id), copy);
        open.setAttribute('aria-label', name + '. Open');
        open.onclick = () => context?.open?.(entry.id);
        const save = el('button', 'button secondary offline-save', 'Save');
        save.setAttribute('aria-label', 'Save ' + name);
        save.onclick = async () => { save.disabled = true; if (await send({ action: 'add', id: entry.id })) toast(name + ' is on the list.'); else save.disabled = false; };
        node.append(open, save);
        rows.append(node);
      }
      holder.append(rows);
    }
    const picks = all.filter((item) => item.auto);
    const free = el('div', 'offline-tools offline-free');
    const pack = el('button', 'button secondary', state.filling ? 'Stop adding old free films' : 'Fill spare room with old free films');
    pack.id = 'offlineFill';
    pack.setAttribute('aria-pressed', String(Boolean(state.filling)));
    pack.onclick = () => send({ action: 'fill', on: !state.filling }).then((done) => { if (done) toast(state.filling ? 'The PC fills the free space with public-domain classics.' : 'The PC stops picking films. Saved ones stay.'); });
    free.append(pack);
    if (picks.length) {
      const away = el('button', 'button secondary', 'Delete the ' + picks.length + ' old free films');
      away.id = 'offlineClear';
      // A second press confirms, so one slip deletes nothing.
      away.onclick = () => {
        if (!clearing) { clearing = setTimeout(() => { clearing = 0; paint(true); }, 6000); away.textContent = 'Press again to delete them'; return; }
        clearTimeout(clearing); clearing = 0;
        send({ action: 'clear-picks' }).then((done) => { if (done) toast('The old free films are gone. Your own stay.'); });
      };
      free.append(away);
    }
    holder.append(free);
  }
  let clearing = 0;
  function films(holder) {
    const ready = state?.items.filter((item) => item.complete) || [], all = state?.items || [];
    const bar = el('div', 'offline-tools');
    const summary = el('p', 'offline-sum', !state ? 'Asking the PC…' : all.length ? ready.length + ' of ' + all.length + ' ready to watch. ' + gigabytes(state.space.used) + ' of ' + gigabytes(state.space.quota) + ' GB used.' : 'Nothing is on the list yet.');
    bar.append(summary);
    if (all.some((item) => !item.complete)) {
      const pause = el('button', 'button secondary', state.paused ? 'Resume saving' : 'Pause saving');
      pause.onclick = () => send({ action: state.paused ? 'resume' : 'pause' });
      bar.append(pause);
    }
    const browse = el('button', 'button secondary', 'Choose from the library');
    browse.onclick = () => context?.browse?.();
    bar.append(browse);
    holder.append(bar);
    const list = el('ul', 'offline-list');
    list.append(...[...all].sort((a, b) => Number(b.complete) - Number(a.complete) || Number(b.active) - Number(a.active) || a.added - b.added).map((item) => row(item, true)));
    holder.append(list);
    if (state) taste(holder, all);
    if (state?.other?.length) {
      holder.append(el('h2', '', 'Also complete on this PC'), el('p', 'offline-note', 'These play offline today. Press Keep to stop them being cleared when space runs low.'));
      const more = el('ul', 'offline-list');
      more.append(...state.other.map((item) => row(item, false)));
      holder.append(more);
    }
    holder.append(el('p', 'offline-note', 'Open any title and press Save for offline. The PC fetches one title at a time at 1080p while nothing is playing, up to about 4 GB a film. Your own choices come first, and old free films make room for them. Episodes are cleared an hour after you finish them. A phone or iPad needs to reach this PC over your home network.'));
  }
  let drawn = '';
  function paint(force = false) {
    if (!root || root.hidden) return;
    const on = active();
    parts.state.textContent = chosen ? 'Offline mode is on. The app uses only what is on this PC.' : !on ? 'The network is up. Anything saved here also plays without it.' : 'No network found. Saved films, the guide and the video store all still work.';
    parts.toggle.textContent = chosen ? 'Leave offline mode' : 'Go offline';
    parts.toggle.setAttribute('aria-pressed', String(chosen));
    parts.lamp.classList.toggle('is-lit', on);
    for (const [name, control] of parts.tabs) control.setAttribute('aria-selected', String(name === tab));
    if (tab !== 'films') return;
    const next = JSON.stringify([state, on, context?.suggest?.().map((entry) => entry.id)]);
    if (!force && (next === drawn || clearing)) return;
    drawn = next;
    // Keep the place of somebody working through the list.
    const held = parts.body.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') || document.activeElement.textContent : null;
    const body = el('div', 'offline-films');
    films(body);
    parts.body.replaceChildren(body);
    if (held) [...body.querySelectorAll('button')].find((node) => (node.getAttribute('aria-label') || node.textContent) === held)?.focus({ preventScroll: true });
  }
  function show(name, topic) {
    tab = name;
    drawn = '';
    parts.body.replaceChildren();
    parts.body.dataset.tab = name;
    if (name === 'guide') window.GosterSurvival?.mount(parts.body, topic);
    paint(true);
  }
  function mount(target, options) {
    root = target;
    context = options;
    const head = el('header', 'offline-head');
    parts.lamp = el('span', 'offline-lamp');
    parts.lamp.setAttribute('aria-hidden', 'true');
    const copy = el('div', 'offline-intro');
    copy.append(el('h1', '', 'Offline'));
    parts.state = el('p', 'offline-state');
    parts.state.setAttribute('role', 'status');
    copy.append(parts.state);
    parts.toggle = el('button', 'button primary offline-switch');
    parts.toggle.id = 'offlineSwitch';
    parts.toggle.onclick = () => choose(!chosen);
    head.append(parts.lamp, copy, parts.toggle);
    const tabs = el('div', 'offline-tabs');
    tabs.setAttribute('role', 'tablist');
    parts.tabs = TABS.map(([name, text]) => {
      const control = el('button', '', text);
      control.setAttribute('role', 'tab');
      control.dataset.offlineTab = name;
      control.onclick = () => show(name);
      tabs.append(control);
      return [name, control];
    });
    parts.body = el('div', 'offline-body');
    root.replaceChildren(head, tabs, parts.body);
    return {
      show(name, topic) {
        show(name || tab, topic);
        refresh(true);
        clearInterval(timer);
        timer = setInterval(() => { if (!document.hidden && !root.hidden) refresh(); }, 4000);
      },
      hide() { clearInterval(timer); },
    };
  }
  function init() {
    if (!api) return;
    const menu = $('offlineToggle');
    if (menu) { menu.hidden = false; menu.onclick = () => { $('toolsMenu').open = false; choose(!chosen); if (chosen) context?.go?.() ?? document.querySelector('[data-shelf=offline]')?.click(); }; }
    document.querySelector('[data-shelf=offline]').hidden = false;
    $('offlinePill')?.addEventListener('click', () => document.querySelector('[data-shelf=offline]').click());
    announce();
    refresh(true).then(() => {
      // Opening the app with no network lands where something can be watched.
      if (active() && document.body.classList.contains('home-view') && !document.querySelector('dialog[open]')) document.querySelector('[data-shelf=offline]').click();
      setTimeout(keepCovers, 12000);
    });
    addEventListener('online', () => { refresh(true); announce(); });
    addEventListener('offline', announce);
    setInterval(() => { if (!document.hidden && !chosen) refresh(true); }, 60000);
  }
  window.GosterOffline = Object.freeze({ active, local, mount, detail, blocks, has, init, toast, choose, onChange: (listener) => listeners.add(listener) });
})();
