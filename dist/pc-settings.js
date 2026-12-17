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
  retention.disabled = true;
  for (const days of [7, 30, 90, 0])
    retention.add(new Option(days ? days + ' days' : 'Until space is needed', days));
  retention.onchange = () => cacheRequest({ action: 'retention', days: Number(retention.value) });
  keep.append(retention);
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
    progress,
    cacheMessage,
    cacheError,
    files,
    row(keep, clear),
    confirmClear,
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
  document.body.append(dialog);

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
    clear.disabled = !data.used;
    const job = data.preparation || data.items.find((item) => item.preparing);
    progress.hidden = !job;
    if (job) {
      jobTitle.textContent = [job.background ? 'Preparing in background' : 'Preparing', mediaName(job)]
        .filter(Boolean)
        .join(' · ');
      if (job.total) {
        jobMeter.max = job.total;
        jobMeter.value = job.bytes;
      } else jobMeter.removeAttribute('value');
      const partial = job.total > data.quota;
      jobInfo.textContent = [
        job.message,
        fraction(job),
        partial && 'Partial cache only',
        job.runway > 0 && 'About ' + duration(job.runway) + ' buffered ahead',
        !partial && job.waitSeconds > 0 && 'About ' + duration(job.waitSeconds, true) + ' remaining',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    cacheMessage.textContent = data.message || '';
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
      renderCache(result);
      if (!progress.hidden) delay = 1500;
    } catch {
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
