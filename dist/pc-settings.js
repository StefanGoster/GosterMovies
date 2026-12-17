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
    current: 'Download the rest of the movie or episode during playback and pauses.',
    saved: 'Download while watching and queue the next episode. Starting it clears the previous video if 97% watched. When idle, download Saved for later one title at a time.',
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
    const hide = button('Hide details', () => clear(true));
    const note = status();
    const panel = node('div');
    show.id = 'pcPair';
    hide.id = 'pcPairHide';
    panel.id = 'pcPairDetails';
    panel.hidden = true;
    show.setAttribute('aria-controls', panel.id);
    section.append(row(node('h3', 'Private devices'), show), note, panel);
    dialog.append(section);
    let expiry, generation = 0;

    function clear(restore = false) {
      const open = !panel.hidden || show.disabled;
      generation++;
      clearTimeout(expiry);
      panel.hidden = true;
      panel.replaceChildren();
      note.textContent = '';
      show.hidden = show.disabled = false;
      if (open) gmApi('devices', { action: 'hide' }, AbortSignal.timeout(5000)).catch(() => {});
      if (restore && dialog.open) show.focus();
    }
    const field = (id, text) => {
      const value = node('code', text);
      value.id = 'pcPair' + id;
      return value;
    };
    async function reveal() {
      const request = ++generation;
      show.disabled = true;
      note.textContent = 'Checking device access…';
      try {
        const data = await gmApi('devices', { action: 'pair' }, AbortSignal.timeout(15000));
        if (request !== generation || !dialog.open) return;
        if (!data.enabled) {
          note.textContent = 'Home access is unavailable. Check the PC setup and Wi-Fi connection.';
          return;
        }
        const remaining = data.expires - Date.now();
        if (!(remaining > 0 && Number.isFinite(remaining))) throw Error();
        const until = new Date(data.expires).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const credentials = node('div', '', 'pc-pair-login');
        credentials.append(
          node('span', 'Username'), field('Username', data.username),
          node('span', 'Password'), field('Password', data.password),
        );
        if (data.tailscale) {
          panel.append(
            node('strong', '1 · Connect Tailscale'),
            node('p', 'Use the same personal account on this PC and your iPhone or iPad. Turn on the VPN.'),
            node('strong', '2 · Open in Safari'),
            field('Url', data.url),
            node('p', 'Use the address above on Wi-Fi or cellular. No certificate profile is needed.'),
            credentials,
            node('p', 'Open this panel for each new device. Paired devices stay connected after setup closes. Keep the PC awake.'),
            row(node('span', 'Pairing closes at ' + until + '.'), hide),
          );
        } else panel.append(
          node('strong', '1 · Download the certificate'),
          node('p', 'On the same home Wi-Fi, open this address in Safari. Only the public certificate is available here.'),
          field('Cert', data.certificateUrl),
          node('strong', '2 · Check the fingerprint'),
          node('p', 'In Settings → Profile Downloaded, open the certificate details. Stop if the SHA-256 fingerprint differs from this one.'),
          field('Fingerprint', data.fingerprint),
          node('p', 'After checking, install the profile. Enable it in Settings → General → About → Certificate Trust Settings.'),
          node('strong', '3 · Sign in through Safari'),
          field('Url', data.url),
          credentials,
          row(node('span', 'Setup closes at ' + until + '. Keep the PC awake.'), hide),
        );
        note.textContent = '';
        show.hidden = true;
        panel.hidden = false;
        hide.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'center', behavior: 'instant' });
        expiry = setTimeout(() => clear(panel.contains(document.activeElement)), remaining);
      } catch {
        if (request === generation) {
          clear();
          note.textContent = 'Could not open device setup. Try again while connected to your home network.';
        }
      } finally {
        if (request === generation) show.disabled = false;
      }
    }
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
    return [movie?.title || item.id, episode, quality].filter(Boolean).join(' · ');
  }
  function fraction(item) {
    if (!item.total) return '';
    const pct = item.complete ? 100 : Math.min(99, Math.floor((100 * item.bytes) / item.total));
    return pct + '% · ' + bytes(item.bytes) + ' of ' + bytes(item.total);
  }
  function renderCache(data) {
    usage.textContent = bytes(data.used) + ' of ' + bytes(data.quota) + ' used';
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
    list.replaceChildren(
      ...data.items.map((item) => {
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
