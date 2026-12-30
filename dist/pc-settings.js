/* Only a PC-hosted page has access to the authenticated settings APIs. */
(() => {
  'use strict';
  if (!window.gmApi) return;
  const menu = document.getElementById('toolsMenu');
  const local = location.hostname === '127.0.0.1';
  const build = document.querySelector('meta[name=goster-build]')?.content;
  const node = (name, text = '', cls = '') => {
    const el = document.createElement(name);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const button = (text, onclick, cls = 'button secondary') => {
    const el = node('button', text, cls);
    el.type = 'button';
    el.onclick = onclick;
    return el;
  };
  const row = (...children) => {
    const el = node('div', '', 'pc-row');
    el.append(...children);
    return el;
  };
  const status = () => {
    const el = node('p');
    el.setAttribute('role', 'status');
    return el;
  };
  const meter = (label) => {
    const el = node('progress');
    el.setAttribute('aria-label', label);
    return el;
  };
  const opener = button(local ? 'Cache & updates' : 'Media cache', open, 'menu-action');
  opener.id = 'pcSettings';
  opener.setAttribute('aria-haspopup', 'dialog');
  const badge = node('span', '', 'pc-badge');
  opener.append(badge);
  const group = node('div', '', 'menu-group');
  group.append(opener);
  menu.querySelector('.menu-display').after(group);

  const dialog = node('dialog', '', 'dialog');
  dialog.id = 'pcSettingsDialog';
  const title = node('h2', opener.textContent);
  title.id = 'pcSettingsTitle';
  dialog.setAttribute('aria-labelledby', title.id);
  const header = node('div', '', 'dialog-header');
  header.append(
    title,
    button('Close', () => dialog.close(), 'text-button'),
  );
  const cacheSection = node('section');
  const usage = node('strong', 'Reading storage…');
  const available = node('span');
  const quota = meter('Media cache usage');
  const dataPanel = node('div');
  const dataText = node('strong');
  const dataMeter = meter('Private data usage');
  dataPanel.hidden = true;
  dataPanel.append(
    dataText,
    dataMeter,
    node(
      'p',
      'Your library, notes, Inspo, progress and private backups stay separate. Clear cache never removes them.',
    ),
  );
  const progress = node('div', '', 'pc-job');
  const jobTitle = node('strong');
  const jobMeter = meter('Preparation progress');
  const jobInfo = node('p');
  const cancel = button('Cancel preparation', () => cacheRequest({ action: 'cancel' }));
  progress.hidden = true;
  progress.append(jobTitle, jobMeter, jobInfo, cancel);
  const cacheMessage = status();
  const cacheError = status();
  cacheError.className = 'pc-warning';
  const files = node('details');
  files.hidden = true;
  const summary = node('summary');
  const list = node('ul');
  files.append(summary, list);
  const keep = node('label', 'Keep for ');
  const retention = node('select');
  retention.id = 'cacheRetention';
  retention.disabled = true;
  for (const days of [7, 30, 90, 0])
    retention.add(new Option(days ? days + ' days' : 'Until space is needed', days));
  retention.onchange = () => cacheRequest({ action: 'retention', days: Number(retention.value) });
  keep.append(retention);
  const downloads = node('div', '', 'pc-downloads');
  const downloadLabel = node('label', 'Automatic downloads');
  const downloadMode = node('select');
  downloadMode.id = 'downloadMode';
  downloadMode.disabled = true;
  downloadMode.add(new Option('Prepare only', 'prepare'));
  downloadMode.add(new Option('While watching', 'current'));
  downloadMode.add(new Option('Always sync', 'saved'));
  const explanations = {
    prepare: 'Use Prepare to download ahead. Series can also cache the next episode while you watch. Turn that off in the show’s details.',
    current: 'Download the current file during playback and pauses. Finish it before caching the next episode.',
    saved: 'Finish the current download before caching the next episode. Starting it clears the previous video if 97% watched. When idle, download Saved for later one title at a time.',
  };
  const description = node('p');
  description.id = 'downloadDescription';
  downloadMode.setAttribute('aria-describedby', description.id);
  const sync = status();
  let confirmedMode = 'prepare';
  downloadMode.onchange = () => {
    if (changing) {
      downloadMode.value = confirmedMode;
      return;
    }
    cacheRequest({ action: 'downloads', mode: downloadMode.value });
  };
  downloadLabel.append(downloadMode);
  downloads.append(downloadLabel, description, sync);
  const clear = button('Clear cache', () => {
    confirmClear.hidden = false;
    clear.hidden = true;
    keepMedia.focus();
  });
  clear.disabled = true;
  const keepMedia = button('Keep files', () => {
    confirmClear.hidden = true;
    clear.hidden = false;
    clear.focus();
  });
  const confirmClear = row(
    'Remove inactive media?',
    keepMedia,
    button('Remove files', () => {
      confirmClear.hidden = true;
      clear.hidden = false;
      cacheRequest({ action: 'clear' });
    }),
  );
  confirmClear.hidden = true;
  cacheSection.append(
    row(usage, available),
    quota,
    row(keep, clear),
    confirmClear,
    downloads,
    progress,
    cacheMessage,
    cacheError,
    files,
    dataPanel,
    node(
      'p',
      'Older files may clear sooner to make room. Active media, history, notes and resume points stay protected.',
    ),
  );

  const updateSection = node('section');
  updateSection.hidden = !local;
  const version = node('p');
  const updateMessage = status();
  const check = button('Check for updates', () => updateRequest({ action: 'check' }));
  const apply = button('Update and restart', () => updateRequest({ action: 'apply' }), 'button primary');
  apply.hidden = true;
  const preference = node('label');
  const auto = node('input');
  auto.type = 'checkbox';
  auto.disabled = true;
  auto.onchange = () => updateRequest({ action: 'auto', auto: auto.checked });
  preference.append(auto, 'Install updates automatically when idle');
  updateSection.append(row(node('h3', 'App updates'), version), updateMessage, row(check, apply), preference);
  dialog.append(header, cacheSection, updateSection);
  if (local) setupDevices();
  document.body.append(dialog);

  function setupDevices() {
    const section = node('section');
    const show = button('Connect phone or iPad', reveal);
    const shortcut = button('Connect phone or iPad', () => { open(); reveal(); }, 'menu-action');
    shortcut.id = 'pcPairShortcut';
    shortcut.setAttribute('aria-haspopup', 'dialog');
    shortcut.append(node('span', 'QR', 'pc-badge'));
    group.append(shortcut);
    function openConnection() {
      if (location.hash !== '#connect') return;
      history.replaceState(history.state, '', location.pathname + location.search);
      if (document.querySelector('dialog[open]') ||
          document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) return;
      shortcut.click();
    }
    window.addEventListener('hashchange', openConnection);
    window.addEventListener('DOMContentLoaded', openConnection, { once: true });

    const hide = button('Hide details', () => clear(true));
    const refresh = button('New QR code', reveal, 'button primary');
    const note = status();
    const panel = node('div');
    const heading = row(node('h3', 'Private devices'), show);
    const remembered = node('span');
    const forget = button('Forget all browsers', () => {
      confirm.hidden = false;
      browsers.hidden = true;
      keep.focus();
    }, 'text-button');
    const browsers = row(remembered, forget);
    const keep = button('Cancel', () => {
      confirm.hidden = true;
      browsers.hidden = false;
      forget.focus();
    });
    const remove = button('Forget all', forgetAll);
    const confirm = row('Remove every saved browser login and close pairing?', keep, remove);
    show.id = 'pcPair';
    hide.id = 'pcPairHide';
    note.id = 'pcPairState';
    refresh.id = 'pcPairRefresh';
    forget.id = 'pcPairForget';
    remove.id = 'pcPairConfirmForget';
    panel.id = 'pcPairDetails';
    panel.hidden = browsers.hidden = confirm.hidden = true;
    show.setAttribute('aria-controls', panel.id);
    section.append(heading, note, panel, browsers, confirm);
    dialog.append(section);

    let expiry, poll, ticket, checking, lan = false, generation = 0;
    const active = request => request === generation && dialog.open;
    function end(code) {
      // The page may be closing. Revoke only the QR this tab displayed.
      fetch('/api/devices', {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: { 'X-GosterMovies': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'hide', ticket: code }),
      }).catch(() => {});
    }
    function reset() {
      generation++;
      clearTimeout(expiry);
      clearTimeout(poll);
      ticket = undefined;
      lan = false;
      panel.replaceChildren();
      panel.hidden = browsers.hidden = confirm.hidden = true;
      note.textContent = '';
    }
    function clear(restore = false) {
      if (ticket || lan) end(ticket);
      reset();
      dialog.classList.remove('pc-pairing');
      title.textContent = 'Cache & updates';
      cacheSection.hidden = updateSection.hidden = heading.hidden = false;
      if (restore && dialog.open) show.focus();
    }
    function count(n) {
      remembered.textContent = n === 1 ? '1 remembered browser' : n + ' remembered browsers';
      browsers.hidden = !n;
    }
    function result(message, n) {
      reset();
      note.textContent = message;
      panel.append(row(refresh, hide));
      panel.hidden = false;
      count(n);
      refresh.focus();
    }
    async function forgetAll() {
      if (ticket) end(ticket);
      reset();
      const request = generation;
      note.textContent = 'Removing saved logins…';
      try {
        await gmApi('devices', { action: 'forget' }, AbortSignal.timeout(8000));
        if (active(request)) result('Saved logins removed. Scan a new code to reconnect.', 0);
      } catch {
        if (!active(request)) return;
        result('Could not confirm removal. Open a new code to check saved logins.', 0);
      }
    }
    async function checkPairing(request) {
      if (!active(request) || !ticket || document.hidden || checking === request) return;
      checking = request;
      try {
        const data = await gmApi('devices', { action: 'check', ticket }, AbortSignal.timeout(5000));
        if (!active(request)) return;
        if (data.state === 'used')
          return result('Connected. Bookmark GosterMovies on that device. Use a new code for another device.', data.remembered);
        if (data.state !== 'waiting')
          return result('Pairing closed. Use a new code to connect.', data.remembered);
        note.textContent = 'Waiting for a scan';
      } catch {
        if (!active(request)) return;
        note.textContent = 'Checking the connection to this PC…';
      } finally {
        if (checking === request) checking = undefined;
      }
      poll = setTimeout(() => checkPairing(request), 2000);
    }
    const field = (id, text) => {
      const value = node('code', text);
      value.id = 'pcPair' + id;
      return value;
    };
    function credentials(data) {
      const login = node('div', '', 'pc-pair-login');
      login.append(
        node('span', 'Username'), field('Username', data.username),
        node('span', 'Password'), field('Password', data.password),
      );
      return login;
    }
    function scan(data, until) {
      const grid = node('div', '', 'pc-pair-scan');
      const image = node('img');
      image.id = 'pcPairQr';
      image.alt = 'Single-use QR code for GosterMovies';
      image.draggable = false;
      image.src = data.qr;
      const steps = node('div');
      steps.append(
        node('strong', 'Scan with Camera'),
        node('p', 'Turn on Tailscale with the same account as this PC. Keep the PC awake.'),
        node('p', 'Open the link in a regular browser tab and bookmark GosterMovies.'),
        node('p', 'Stay signed in for up to 180 days. Private tabs forget your login.'),
        node('span', 'Single use · Expires at ' + until),
      );
      grid.append(image, steps);
      const manual = node('details');
      const label = node('summary', 'Show address and password');
      label.id = 'pcPairManual';
      const fields = node('div');
      manual.append(label, fields);
      manual.ontoggle = () => {
        fields.replaceChildren();
        if (manual.open) {
          fields.append(field('Url', data.url), credentials(data));
          manual.scrollIntoView({ block: 'nearest' });
        }
      };
      steps.append(manual);
      panel.append(grid, row(refresh, hide));
      note.textContent = 'Waiting for a scan';
      count(data.remembered);
    }
    async function reveal() {
      if (ticket) end(ticket);
      reset();
      const request = generation;
      dialog.classList.add('pc-pairing');
      title.textContent = show.textContent;
      cacheSection.hidden = updateSection.hidden = heading.hidden = true;
      note.textContent = 'Checking device access…';
      try {
        const data = await gmApi('devices', { action: 'pair' }, AbortSignal.timeout(15000));
        if (!active(request)) {
          if (data.enabled) end(data.ticket);
          return;
        }
        if (!data.enabled) {
          clear(true);
          note.textContent = 'Device access is unavailable. Check Tailscale or your home Wi-Fi on this PC.';
          return;
        }
        ticket = data.ticket;
        lan = !data.tailscale;
        const remaining = data.expires - Date.now();
        if (!(remaining > 0 && Number.isFinite(remaining))) throw Error();
        const until = new Date(data.expires).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        if (data.tailscale) {
          if (!ticket || !data.qr?.startsWith('data:image/svg+xml')) throw Error();
          scan(data, until);
          poll = setTimeout(() => checkPairing(request), 2000);
        } else {
          note.textContent = '';
          panel.append(
            node('strong', '1 · Download the certificate'),
            node('p', 'On the same home Wi-Fi, open this address in Safari. Only the public certificate is available here.'),
            field('Cert', data.certificateUrl),
            node('strong', '2 · Check the fingerprint'),
            node('p', 'In Settings → Profile Downloaded, open the certificate details. Stop if the SHA-256 fingerprint differs from this one.'),
            field('Fingerprint', data.fingerprint),
            node('p', 'After checking, install the profile. Enable it in Settings → General → About → Certificate Trust Settings.'),
            node('strong', '3 · Sign in through Safari'),
            field('Url', data.url),
            credentials(data),
            row(node('span', 'Setup closes at ' + until + '. Keep the PC awake.'), hide),
          );
        }
        panel.hidden = false;
        hide.focus({ preventScroll: true });
        dialog.scrollTop = 0;
        expiry = setTimeout(() => {
          if (active(request)) {
            clear(true);
            note.textContent = 'Pairing expired. Open setup again to connect.';
          }
        }, remaining);
      } catch {
        if (active(request)) {
          clear(true);
          note.textContent = 'Could not open device setup. Reload GosterMovies and try again.';
        }
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (!ticket) return;
      clearTimeout(poll);
      if (document.hidden) {
        const manual = panel.querySelector('details');
        if (manual) manual.open = false;
      } else checkPairing(generation);
    });
    dialog.addEventListener('close', () => clear());
    window.addEventListener('pagehide', () => clear());
  }

  function bytes(n) {
    if (n < 1000) return n + ' B';
    const i = n >= 1e9 ? 3 : n >= 1e6 ? 2 : 1;
    return Number((n / 1000 ** i).toFixed(2)) + [' B', ' KB', ' MB', ' GB'][i];
  }
  function duration(seconds, wait = false) {
    const minutes = wait ? Math.ceil(seconds / 60) : Math.floor(seconds / 60);
    if (seconds < 1) return 'under 1 sec';
    if (seconds < 60) return Math.round(seconds) + ' sec';
    if (minutes < 60) return minutes + ' min';
    const rest = minutes % 60;
    return Math.floor(minutes / 60) + ' hr' + (rest ? ' ' + rest + ' min' : '');
  }
  function mediaName(item) {
    const movie = window.FILM_CATALOG?.movies.find((m) => m.id === item.id);
    const episode = item.episode ? 'S' + item.season + ' E' + item.episode : '';
    const quality = item.quality === '4k' ? '4K' : item.quality;
    return [movie?.title || window.GosterTorrents?.name(item.id) || (item.id?.startsWith('torrent-') ? 'Your torrent' : item.id), episode, quality].filter(Boolean).join(' · ');
  }
  function fraction(item) {
    if (!item.total) return '';
    const pct = item.complete ? 100 : Math.min(99, Math.floor((100 * item.bytes) / item.total));
    const stored = pct + '% · ' + bytes(item.bytes) + ' of ' + bytes(item.total);
    if (item.complete || !Number.isFinite(item.contiguous)) return stored;
    // Sparse blocks after a seek count toward disk usage, not the prefix.
    // Neither percentage measures time. Only the live player knows runway.
    const prefix = Math.min(99, Math.floor(100 * item.contiguous / item.total));
    return stored + ' · ' + (item.contiguous > 0 && prefix === 0 ? '<1' : prefix) + '% continuous from start';
  }
  function renderCache(data) {
    usage.textContent = bytes(data.used) + ' of ' + bytes(data.quota) + ' used' +
      (data.offline?.used ? '. Offline films: ' + bytes(data.offline.used) + ' of ' + bytes(data.offline.quota) : '');
    available.textContent = bytes(data.available) + ' available';
    quota.max = data.quota;
    quota.value = data.used;
    const d = data.privateData;
    dataPanel.hidden = !d;
    if (d) {
      dataText.textContent =
        'Private data · ' +
        (d.used === null ? 'Usage unavailable' : bytes(d.used)) +
        ' / ' +
        bytes(d.allowance) +
        ' allowance';
      dataMeter.max = d.allowance;
      dataMeter.value = d.used || 0;
      dataMeter.hidden = d.used === null;
    }
    retention.disabled = false;
    if (![...retention.options].some((o) => Number(o.value) === data.retentionDays))
      retention.add(new Option(data.retentionDays + ' days', data.retentionDays));
    retention.value = data.retentionDays;
    confirmedMode = Object.hasOwn(explanations, data.downloadMode) ? data.downloadMode : 'prepare';
    downloadMode.value = confirmedMode;
    downloadMode.disabled = !local;
    description.textContent =
      explanations[confirmedMode] + (local ? ' Closing the tab stops downloads except manual background preparations.' : ' Change this setting on the PC.');
    const preparation = data.preparation || data.items.find((item) => item.preparing);
    const job = preparation || data.watching;
    sync.textContent = data.syncMessage && data.syncMessage !== job?.message ? data.syncMessage : '';
    clear.disabled = !data.used;
    progress.hidden = !job;
    if (job) {
      const activity = !preparation
        ? job.complete ? 'Fully cached' : 'Playing'
        : job.saved ? 'Syncing' : job.background ? 'Preparing in background' : 'Preparing';
      jobTitle.textContent = [activity, mediaName(job)].filter(Boolean).join(' · ');
      jobMeter.setAttribute('aria-label', preparation ? 'Preparation progress' : 'Playback cache progress');
      cancel.hidden = !preparation;
      cancel.textContent = job.saved ? 'Stop sync' : 'Cancel preparation';
      if (job.total) {
        jobMeter.max = job.total;
        jobMeter.value = job.bytes;
      } else jobMeter.removeAttribute('value');
      const partial = job.total > data.quota;
      jobInfo.textContent = [
        job.message,
        job.resumeOnStartup && 'Resume after restart enabled',
        fraction(job),
        partial && 'Partial cache only',
        job.runway > 0 && 'About ' + duration(job.runway) + ' buffered ahead',
        !partial && job.waitSeconds > 0 && 'About ' + duration(job.waitSeconds, true) + ' remaining',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    cacheMessage.textContent = data.message && data.message !== sync.textContent ? data.message : '';
    cacheError.textContent = job?.warning || data.warning || '';
    files.hidden = !data.items.length;
    summary.textContent = 'Cached files (' + data.items.length + ')';
    // Present one episode at a time. Variants have independent timelines
    // and validators. Their byte counts must never add up to "ready".
    const expanded = new Set(Array.from(list.querySelectorAll('details[open]'), (e) => e.dataset.versions));
    const groups = new Map();
    for (const item of data.items) {
      const key = item.episode ? JSON.stringify([item.id, item.season, item.episode]) : item;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    const order = (item) => item.pinned ? 4 : item.complete ? 3 : item.prepared ? 2 : 1;
    const detail = (item) => [item.quality === '4k' ? '4K' : item.quality, item.cut,
      item.complete ? 'Fully cached' : item.prepared ? 'Partially prepared' : 'Partial file',
      fraction(item)].filter(Boolean).join(' · ');
    list.replaceChildren(
      ...Array.from(groups.values(), (versions) => {
        versions.sort((a,b) => order(b) - order(a) || b.contiguous / b.total - a.contiguous / a.total);
        const [item, ...others] = versions;
        const entry = node('li');
        const state = item.complete
          ? 'Fully cached'
          : item.total > data.quota
            ? 'Partial cache only'
            : 'Partially cached';
        const pinned = item.preparing ? 'Preparing' : item.pinned ? 'In use' : '';
        entry.append(
          node('strong', mediaName(item)),
          node('p', [pinned, state, fraction(item)].filter(Boolean).join(' · ')),
        );
        if (others.length) {
          const details = node('details');
          details.dataset.versions = JSON.stringify([item.id, item.season, item.episode]);
          details.open = expanded.has(details.dataset.versions);
          const ready = others.filter((copy) => copy.complete).length;
          details.append(node('summary', others.length + ' other ' + (others.length === 1 ? 'copy' : 'copies') +
            (ready ? ' · ' + ready + ' fully cached' : ' · all partial')));
          details.append(node('p', 'Source checks and retries can leave small fragments. Each copy downloads separately.'));
          for (const copy of others) details.append(node('p', detail(copy)));
          entry.append(details);
        }
        return entry;
      }),
    );
  }

  // Commands supersede older reads. Ignore late snapshots and poll only while the panel is visible.
  let cacheTimer,
    cacheRead = 0,
    changing = false;
  async function cacheRequest(body) {
    if (changing) return;
    clearTimeout(cacheTimer);
    const read = ++cacheRead;
    if (body) changing = true;
    let delay = 6000;
    try {
      const result = await gmApi('cache', body, AbortSignal.timeout(12000));
      if (read !== cacheRead) return;
      const previousMode = confirmedMode;
      renderCache(result);
      if (body && confirmedMode !== previousMode && ['downloads', 'cancel'].includes(body.action))
        window.dispatchEvent(new Event('gm-download-mode'));
      if (!progress.hidden) delay = 1500;
    } catch {
      if (body?.action === 'downloads') downloadMode.value = confirmedMode;
      if (read === cacheRead)
        cacheError.textContent = body
          ? 'Could not change the cache. Check the current settings and try again.'
          : 'Could not read the cache. Retrying…';
    } finally {
      if (body) changing = false;
      if (read === cacheRead && dialog.open && !document.hidden) cacheTimer = setTimeout(cacheRequest, delay);
    }
  }

  let updateTimer,
    updateRead = 0,
    submitting = false,
    phase,
    synced = false;
  window.addEventListener('gm-archive', () => {
    synced = false;
  });
  function renderUpdates(data) {
    phase = data.phase;
    const busy = !['idle', 'error'].includes(phase);
    version.textContent =
      'Installed ' + data.installed.slice(0, 9) + (data.latest ? ' · Main ' + data.latest.slice(0, 9) : '');
    version.title = [data.installed, data.latest].filter(Boolean).join(' · ');
    updateMessage.classList.toggle('pc-warning', phase === 'error');
    updateMessage.textContent = data.message || 'Checks run at startup and every six hours.';
    check.disabled = busy;
    apply.hidden = !data.available || busy;
    auto.checked = data.auto;
    auto.disabled = busy;
    badge.textContent = data.available ? (busy ? 'Updating' : 'Available') : '';
    menu.classList.toggle('pc-update', Boolean(data.available));
  }
  async function reconnect() {
    // A new host process issues fresh session cookies only on document navigation.
    // Even a 401 response identifies its build. Rollback can also restart the same build.
    try {
      const response = await fetch('/host.js', {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(4000),
      });
      const current = response.headers.get('X-GosterMovies-Build');
      if (!current || (current === build && !(response.status === 401 && phase))) return false;
      updateMessage.textContent = 'The PC restarted. Reload when your library changes are saved.';
      if (
        !document.hidden &&
        !document.querySelector('dialog[open]:not(#pcSettingsDialog)') &&
        !document.activeElement.matches('textarea,input:not([type=checkbox]),[contenteditable=true]') &&
        (window.gmSynced || synced) &&
        window.gmArchive?.isCurrent() &&
        window.gmArchive.read().canSave
      )
        location.reload();
      return true;
    } catch {
      return false;
    }
  }
  async function updateRequest(body) {
    if (!local || submitting) return;
    clearTimeout(updateTimer);
    const read = ++updateRead;
    if (body) submitting = true;
    if (window.gmSynced) synced = true;
    try {
      const result = await gmApi('updates', body, AbortSignal.timeout(8000));
      if (read !== updateRead) return;
      if (build && result.installed !== build && (await reconnect())) return;
      renderUpdates(result);
    } catch {
      if (read !== updateRead || (await reconnect())) return;
      updateMessage.textContent = ['staging', 'restarting'].includes(phase)
        ? 'Waiting for the PC to restart…'
        : 'Could not reach the PC. Try checking again.';
      check.disabled = false;
    } finally {
      if (body) submitting = false;
      const active = phase && !['idle', 'error', 'waiting'].includes(phase);
      if (read === updateRead && !document.hidden)
        updateTimer = setTimeout(
          updateRequest,
          active ? 1500 : dialog.open || phase === 'waiting' ? 6000 : 60000,
        );
    }
  }
  function open() {
    menu.open = false;
    if (!dialog.open) dialog.showModal();
    cacheRequest();
    updateRequest();
  }
  dialog.addEventListener('close', () => {
    clearTimeout(cacheTimer);
    confirmClear.hidden = true;
    clear.hidden = false;
    files.open = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      if (dialog.open) cacheRequest();
      updateRequest();
    }
  });
  window.gmSettings = { open };
  updateRequest();
})();
