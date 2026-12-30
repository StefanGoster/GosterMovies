/* Hosted playback is separate from the archive. Only broker session URLs reach the player. */
(() => {
  'use strict';
  const api = window.gmApi;
  if (!api) return;
  const $ = (id) => document.getElementById(id);
  const dialog = $('playerDialog'),
    video = $('playerVideo');
  const audio = $('playerAudio'),
    captions = $('playerSubtitles'),
    source = $('playerSource');
  const quality = $('playerQuality'),
    seek = $('playerSeek'),
    status = $('playerStatus');
  const data = $('playData'), playerData = $('playerData');
  const dataKey = 'gm-stream-mode-v1';
  const dataNotes = {
    travel: 'Travel auto starts small and adapts between 240p and 540p.',
    weak: 'Weak LTE uses up to 240p. Allow about 120 MB per hour.',
    saver: 'Saver uses up to 360p. Allow about 250 MB per hour.',
    balanced: 'Balanced uses up to 540p. Allow about 550 MB per hour.',
  };
  function showDataMode(value) {
    const limited = Object.hasOwn(dataNotes, value);
    for (const field of [data, playerData]) {
      field.value = limited ? value : 'original';
      field.toggleAttribute('data-limited', limited);
    }
    const hint = $('playDataHint');
    hint.hidden = !limited;
    hint.textContent = limited
      ? dataNotes[value] + ' This browser gets SDR and stereo. The PC keeps the original.'
      : '';
  }
  function initDataMode() {
    playerData.replaceChildren(...Array.from(data.options, option => option.cloneNode(true)));
    let saved;
    try { saved = localStorage.getItem(dataKey); } catch {}
    showDataMode(saved);
    data.onchange = playerData.onchange = event => {
      showDataMode(event.target.value);
      try { localStorage.setItem(dataKey, data.value); } catch {}
      if (event.target !== playerData || !current?.ready || !current.session) return;
      // A data switch is a transport change, never a new source search.
      const { key, selectedAudio } = current.session;
      if (video.paused) current.held = true;
      start(current.request, { key, audio: selectedAudio, manual: current.manual });
    };
  }
  const season = $('playSeason'),
    episode = $('playEpisode');
  const automaticFilters = { quality: 'auto', picture: 'auto', sound: 'auto', englishOnly: false };
  const formats = { quality: $('playQuality'), picture: $('playPicture'), sound: $('playSound') };
  const clock = (time) => {
    const s = Math.max(0, Math.floor(time || 0));
    const pad = (n) => String(n).padStart(2, '0');
    const m = Math.floor(s / 60) % 60;
    return (s >= 3600 ? Math.floor(s / 3600) + ':' + pad(m) : m) + ':' + pad(s % 60);
  };
  const episodeLabel = (item) => (item.season != null ? 'S' + item.season + ' E' + item.episode : '');
  const describe = (parts) => parts.filter(Boolean).join(' · ');
  const skipped = (n) =>
    Number.isSafeInteger(n) && n > 0
      ? 'Auto skipped ' + n + ' recently failed source' + (n === 1 ? '' : 's')
      : '';
  const sameEpisode = (a, b) => a.season == null || (a.season === b.season && a.episode === b.episode);
  const recent = new Map();
  const finished = new Set();
  let repaint, detailMovie, editedEpisode, library, current, hideTimer, free;
  let cleanup = Promise.resolve();

  const notify = $('notifyReady');
  const notifyKey = 'gostermovies:notify-ready:v1';
  const optedIn = () => notify.checked && window.Notification?.permission === 'granted';
  let readyAlert;

  function closeAlert() {
    if (!readyAlert) return;
    readyAlert.onclick = null;
    readyAlert.close();
    readyAlert = null;
  }

  function initAlerts() {
    const hint = $('notifyHint');
    if (!window.isSecureContext || !window.Notification?.requestPermission) {
      notify.disabled = true;
      hint.textContent = 'Unavailable in this browser.';
      return;
    }
    function sync() {
      let saved = false;
      try {
        saved = localStorage.getItem(notifyKey) === 'yes';
      } catch {}
      notify.checked = saved && Notification.permission === 'granted';
      hint.textContent =
        Notification.permission === 'denied'
          ? 'Blocked in browser site settings.'
          : 'Keep this tab open. Play waits while you’re away.';
      if (!notify.checked) closeAlert();
    }
    sync();
    window.addEventListener('storage', (event) => {
      if (event.key === notifyKey || !event.key) sync();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        closeAlert();
        if (Notification.permission !== 'granted') sync();
      }
    });
    notify.onchange = async () => {
      if (notify.checked && Notification.permission === 'default') {
        // A gamepad press may not count as browser permission activation.
        if (!navigator.userActivation?.isActive) {
          notify.checked = false;
          hint.textContent = 'Click or press Space here once to allow notifications.';
          return;
        }
        try {
          await Notification.requestPermission();
        } catch {}
      }
      notify.checked = optedIn();
      try {
        localStorage.setItem(notifyKey, notify.checked ? 'yes' : 'no');
      } catch {}
      hint.textContent =
        Notification.permission === 'granted'
          ? 'Keep this tab open. Play waits while you’re away.'
          : 'Allow notifications in browser site settings to use alerts.';
      if (!notify.checked) closeAlert();
    };
  }

  function showReady(body) {
    if (!optedIn() || !document.hidden) return;
    closeAlert();
    try {
      // Never expose a title, session token or watch position on the desktop.
      const alert = new Notification('GosterMovies', {
        body,
        tag: 'gostermovies-ready',
        icon: '/brand-mark.svg',
      });
      readyAlert = alert;
      alert.onclick = () => {
        if (readyAlert !== alert) return;
        window.focus();
        closeAlert();
      };
    } catch {
      $('notifyHint').textContent = 'The browser could not display notifications.';
    }
  }

  let syncedTitles = {};
  // A later viewing of a watched title is a rewatch. Older records use
  // their original library revision without requiring a storage migration.
  function rewatch(id, entries) {
    const title = entries[id];
    return title?.value.status === 'watched' &&
      recent.get(id).revision > (title.watchedRevision ?? title.revision);
  }

  function shelfState(id, status) {
    const item = recent.get(id);
    if (!item || (status === 'watched' && !rewatch(id, syncedTitles))) return null;
    return item.hiddenFromContinue ? 'removed' : 'visible';
  }

  let progressRequest = 0;
  const changingShelf = new Set();
  function acceptProgress(items) {
    const snapshot = () => JSON.stringify([[...recent.values()], [...finished]]);
    const before = snapshot();
    recent.clear();
    finished.clear();
    // Choose the latest unfinished episode before applying any shelf filter.
    for (const item of items.sort((a, b) => b.revision - a.revision || new Date(b.updatedAt) - new Date(a.updatedAt))) {
      if (item.duration > 0 && item.position >= item.duration) finished.add(item.id);
      if (item.position > 0 && item.duration > item.position && !recent.has(item.id))
        recent.set(item.id, item);
    }
    if (before !== snapshot()) repaint();
  }

  async function refresh() {
    if (changingShelf.size) return;
    const request = ++progressRequest;
    try {
      const { items } = await api('progress');
      if (!dialog.open && request === progressRequest) acceptProgress(items);
    } catch (_) {
      /* Browsing remains available if the PC goes offline. */
    }
  }

  async function changeShelf(id) {
    const item = recent.get(id);
    if (!item || changingShelf.has(id)) throw Error('Shelf selection unavailable.');
    changingShelf.add(id);
    ++progressRequest;
    const hidden = !item.hiddenFromContinue;
    try {
      const { items } = await api('progress', {
        action: 'continue', id, revision: item.revision, hidden,
      }, AbortSignal.timeout(8000));
      acceptProgress(items);
      if (detailMovie?.id === id && hidden) leaveWarm();
      return hidden;
    } finally {
      changingShelf.delete(id);
      if (!changingShelf.size) refresh();
    }
  }

  function filters() {
    return {
      quality: formats.quality.value,
      picture: formats.picture.value,
      sound: formats.sound.value,
      englishOnly: $('playEnglish').checked,
    };
  }

  function filterLabel(request) {
    const parts = [];
    for (const [name, select] of Object.entries(formats)) {
      if (request[name] === 'auto') continue;
      parts.push([...select.options].find((option) => option.value === request[name])?.text);
    }
    if (request.englishOnly) parts.push('English only');
    return describe(parts);
  }

  function summarizeFilters() {
    const active = filterLabel(filters());
    $('playFilterSummary').textContent = active || 'Auto';
    $('playFilters').classList.toggle('filtered', Boolean(active));
  }

  function resetFilters() {
    for (const select of Object.values(formats)) select.value = 'auto';
    $('playEnglish').checked = false;
    summarizeFilters();
  }

  // With the viewer's consent, an open title lets the PC find and connect a
  // source before Play. Repeating the request keeps that source connected.
  // Leaving the title lets it go. Play takes it over.
  const warm = $('playWarm');
  let warmKey, warmTimer, warmRequest, refreshHint;
  function leaveWarm(release = true) {
    clearTimeout(warmTimer);
    if (warmKey && release) api('cancel', { request: warmRequest }).catch(() => {});
    warmKey = warmTimer = null;
  }
  function warmUp(query) {
    const request = { ...query, ...filters() };
    delete request.action;
    const key = JSON.stringify(request);
    // The title's own dialog opens a moment after its details are filled in.
    if (!warm.checked || dialog.open || window.GosterOffline?.active()) return leaveWarm(!dialog.open);
    if (warmKey === key) return;
    leaveWarm();
    warmKey = key;
    // A late cancel or response for the previous episode must never
    // retire or renew its replacement, including A → B → A edits.
    const token = warmRequest = crypto.randomUUID();
    const ask = async () => {
      if (warmRequest !== token || warmKey !== key) return;
      if (!warm.checked || !$('filmDialog').open || dialog.open || document.hidden) return leaveWarm(!dialog.open);
      let next = 15000;
      try {
        const body = { ...request, capabilities: await capabilities(), request: token };
        // The PC checks the full-size source. A tablet in data saver mode
        // only receives the smaller output after Play.
        if (data.value !== 'original') body.capabilities.mbps = null;
        if (warmRequest !== token || warmKey !== key) return;
        const result = await api('warm', body, AbortSignal.timeout(8000));
        if (warmRequest !== token || warmKey !== key) return;
        if (result.warming || result.unavailable) refreshHint?.();
        // Nothing to hold when a copy is cached, the check found nothing or it is switched off on the PC.
        if (result.cached || result.unavailable || result.disabled) next = 0;
      } catch { /* The check is optional. Play still searches. */ }
      if (warmRequest === token && warmKey === key && next) warmTimer = setTimeout(ask, next);
    };
    warmTimer = setTimeout(ask, 1200);
  }

  // The status line only reads what the PC already holds or is checking.
  let cacheCheck, cacheTimer;
  function showPrepared(movie, look = true) {
    clearTimeout(cacheTimer);
    cacheCheck?.abort();
    const line = $('preparedSource');
    line.hidden = true;
    const check = cacheCheck = new AbortController();
    const series = movie.type === 'series';
    if (series && (!season.validity.valid || !episode.validity.valid)) {
      leaveWarm();
      return;
    }
    const query = {
      action: 'hint', id: movie.id,
      ...(series && { season: +season.value, episode: +episode.value }),
    };
    const update = async () => {
      clearTimeout(cacheTimer);
      if (check.signal.aborted || !$('filmDialog').open || dialog.open || document.hidden) return;
      try {
        const { item, preparing, unavailable } = await api('cache', query,
          AbortSignal.any([check.signal, AbortSignal.timeout(6000)]));
        if (check.signal.aborted) return;
        if (!item) {
          line.textContent = 'No source answered just now. Play will look again.';
          line.hidden = !unavailable;
          return;
        }
        const quality = item.quality === '4k' ? '4K' : item.quality;
        if (item.warm) {
          line.textContent = describe([
            item.quality ? 'Ready to start' : 'Checking sources on the PC…', episodeLabel(item), quality,
          ]);
        } else {
          const amount = item.total ? Math.floor(item.bytes * 100 / item.total) + '%' : '';
          const state = item.selecting ? 'Finding a source on the PC…' : preparing ? 'Preparing' :
            item.complete ? 'Ready on this PC' : 'Partially cached';
          line.textContent = describe([
            state, episodeLabel(item), quality,
            !item.complete && amount, !item.selecting && 'Auto prefers this copy',
          ]);
        }
        line.hidden = false;
        if (preparing) cacheTimer = setTimeout(update, item.warm && !item.quality ? 2000 : 4000);
      } catch { /* The cache hint is optional. Play can still reconnect. */ }
    };
    refreshHint = update;
    cacheTimer = setTimeout(update, 120);
    if (look) warmUp(query);
  }

  // Keep the viewer's choices per browser. A phone may have a different
  // preference from a TV using the same private PC library.
  const autoplay = $('playAutoplay');
  const prefetch = $('playPrefetch');
  const nextButton = $('playerNextEpisode');
  const previousButton = $('playerPrevEpisode');
  const nextCard = $('playerNextCard');
  const canPrefetch = () => prefetch.checked && !window.GosterOffline?.active();
  const availableNext = next => Boolean(next) &&
    (!window.GosterOffline?.active() || window.GosterOffline.has(next));
  function episodePreferences() {
    for (const input of [autoplay, prefetch, warm]) {
      const key = 'gostermovies:' + input.id + ':v1';
      try {
        input.checked = localStorage.getItem(key) !== 'off';
      } catch {}
      input.onchange = () => {
        try {
          localStorage.setItem(key, input.checked ? 'on' : 'off');
        } catch {}
      };
    }
  }

  // Only the broker knows whether the next numbered episode or season
  // exists. Never infer a successor from a playlist, filename or title.
  function showNext(state, next) {
    const request = state.request;
    if (next?.id !== request.id || !(
      (next.season === request.season && next.episode === request.episode + 1) ||
      (next.season === request.season + 1 && next.episode === 1)
    )) return;
    state.next = next;
    const percent = next.bytes && next.total ? Math.min(99, Math.floor(100 * next.bytes / next.total)) + '%' : '';
    const cache = next.complete ? 'Ready on this PC' :
      percent ? percent + ' cached' : next.preparing ? 'Preparing on this PC' : '';
    $('playerNextHint').textContent = describe([episodeLabel(next), next.complete ? 'Ready' : percent]);
    $('playerNextTitle').textContent = episodeLabel(next);
    $('playerNextCache').textContent = cache;
    const label = describe(['Next episode', episodeLabel(next), cache]);
    nextButton.title = label;
    nextButton.setAttribute('aria-label', label);
    nextButton.hidden = Boolean(state.ending) || !availableNext(next);
  }

  async function checkNext(state) {
    const { session, controller } = state;
    try {
      const { next } = await api('next-episode', { session: session.session, prefetch: canPrefetch() },
        AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]));
      if (state === current && !controller.signal.aborted) showNext(state, next);
    } catch {
      // A guide outage must never interrupt the current video.
    }
  }

  // The episode before this one in the same season. Somebody who fell
  // asleep can go back from the player without retyping the numbers.
  // The PC resumes it where it stopped, or from the start once finished.
  const previousOf = request => request.type === 'series' && request.season > 0 && request.episode > 1
    ? { id: request.id, season: request.season, episode: request.episode - 1 } : null;
  function showPrevious(state) {
    const before = previousOf(state.request);
    previousButton.hidden = !before || Boolean(state.ending);
    if (!before) return;
    $('playerPrevHint').textContent = episodeLabel(before);
    const label = describe(['Previous episode', episodeLabel(before)]);
    previousButton.title = label;
    previousButton.setAttribute('aria-label', label);
  }
  function playPrevious(state) {
    const before = state && previousOf(state.request);
    if (!before || current !== state || !dialog.open || state.controller.signal.aborted) return;
    if (window.GosterOffline?.active() && !window.GosterOffline.has(before)) {
      window.GosterOffline.blocks(before);
      return;
    }
    const request = { ...state.request, season: before.season, episode: before.episode };
    current = null;
    release(state);
    if ($('filmDialog').open && detailMovie?.id === request.id) {
      editedEpisode = true;
      season.value = before.season;
      episode.value = before.episode;
      details(detailMovie, true);
      window.GosterOffline?.detail(detailMovie);
    }
    start(request, { language: state.language, fromEpisode: state.session.session });
  }

  function playNext(state) {
    if (!state?.next || current !== state || !dialog.open || state.controller.signal.aborted) return;
    // The network or local copy can disappear during the countdown.
    // A manual skip must not tear down a working player in that case.
    if (!availableNext(state.next)) {
      nextButton.hidden = true;
      if (state.ending) finishEpisode();
      window.GosterOffline?.blocks(state.next);
      return;
    }
    const { season: s, episode: e, watched } = state.next;
    const request = { ...state.request, season: s, episode: e };
    // This is a new timeline, unlike a source or audio switch. Persist only
    // actual elapsed time on a manual skip and release the old lease first.
    current = null;
    release(state);
    if ($('filmDialog').open && detailMovie?.id === request.id) {
      editedEpisode = true;
      season.value = s;
      episode.value = e;
      details(detailMovie, true);
      window.GosterOffline?.detail(detailMovie);
    }
    start(request, {
      language: state.language, restart: watched === true, fromEpisode: state.session.session,
    });
  }

  function finishEpisode() {
    stop();
    dialog.close();
  }

  async function upNext(state) {
    const { session } = state;
    state.ending = true;
    session.paused = true;
    clearTimeout(state.timeout);
    session.leaveFullscreen?.();
    $('padChoices')?.close();
    confirmation(true);
    dialog.classList.add('up-next');
    nextButton.hidden = previousButton.hidden = true;
    status.textContent = 'Checking the next episode…';
    wake();
    beat(session);
    await state.nextCheck;
    if (current !== state || !dialog.open || state.controller.signal.aborted) return;
    if (!availableNext(state.next)) return finishEpisode();
    status.textContent = '';
    nextCard.hidden = false;
    const count = $('playerNextSeconds');
    let seconds = 5;
    count.textContent = seconds + 's';
    $('playerNext').focus();
    state.nextTimer = setInterval(() => {
      if (state !== current || !dialog.open || document.hidden || videoFullscreen(state)) return;
      if (--seconds > 0) count.textContent = seconds + 's';
      else playNext(state);
    }, 1000);
  }

  function details(movie, refreshOnly = false, selection) {
    const series = movie.type === 'series';
    autoplay.parentElement.hidden = prefetch.parentElement.hidden = !series;
    $('detailPrepare').textContent = series ? 'Prepare episode' : 'Prepare movie';
    const saved = recent.get(movie.id);
    if (!refreshOnly) {
      editedEpisode = false;
      $('prepareResume').checked = false;
      resetFilters();
      $('playFilters').open = false;
      $('playSettings').open = !saved;
    }
    $('playSettingsToggle').hidden = !saved;
    if (!saved) $('playSettings').open = true;
    $('detailPlayback').classList.toggle('has-progress', Boolean(saved));
    $('continueProgress').hidden = !saved;
    if (saved) {
      const seconds = Math.ceil(saved.duration - saved.position);
      const mins = Math.ceil(seconds / 60);
      const left = seconds < 60 ? seconds + ' sec' :
        mins < 60 ? mins + ' min' : Math.floor(mins / 60) + ' hr' + (mins % 60 ? ' ' + mins % 60 + ' min' : '');
      const ratio = saved.position / saved.duration;
      $('continueLabel').textContent = describe([episodeLabel(saved), Math.floor(ratio * 100) + '% played']);
      $('continueRemaining').textContent = left + ' left';
      $('continueMeter').value = ratio;
    }
    if (!editedEpisode) {
      detailMovie = movie;
      // A late progress refresh must not replace a deliberate row selection.
      const target = series && selection ? selection : saved;
      season.value = target?.season ?? 1;
      episode.value = target?.episode ?? 1;
      editedEpisode = Boolean(series && selection);
      season.parentElement.hidden = episode.parentElement.hidden = !series;
      $('detailPlayback').hidden = false;
      $('detailPrimewire').classList.replace('primary', 'secondary');
    }
    showPrepared(movie);
    window.GosterShots?.title(movie);
    const resume = saved && sameEpisode(saved, { season: +season.value, episode: +episode.value });
    $('detailPlay').querySelector('span').textContent = resume ? 'Resume ' + clock(saved.position) : 'Play';
  }

  function shakaLibrary() {
    if (!library)
      library = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/vendor/shaka.js';
        script.onload = () => {
          const shaka = window.shaka;
          shaka?.polyfill.installAll();
          if (shaka?.Player.isBrowserSupported()) resolve(shaka);
          else reject(new Error('This browser cannot run the player.'));
        };
        script.onerror = () =>
          reject(new Error('The PC player could not load. Check the host installation.'));
        document.head.append(script);
      }).catch((error) => {
        library = null;
        throw error;
      });
    return library;
  }

  async function capabilities() {
    // Chrome caps downlink estimates. The PC broker checks actual source throughput.
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    // Recheck at each Play. Moving to another screen or changing Windows
    // HDR can change the output even though the decoder stays the same.
    const hdrDisplay = matchMedia('(video-dynamic-range: standard)').matches
      ? matchMedia('(video-dynamic-range: high)').matches
      : matchMedia('(dynamic-range: high)').matches;
    const caps = {
      hdrDisplay,
      mbps: local ? null : navigator.connection?.downlink || null,
    };
    const codecs = {
      h264: 'avc1.640033',
      hevc: 'hvc1.1.6.L153.B0',
      hevc10: 'hvc1.2.4.L153.B0',
      av1: 'av01.0.13M.08',
      vp9: 'vp09.00.51.08',
    };
    const mediaSource = window.ManagedMediaSource || window.MediaSource;
    const mime = (kind, codec) => kind + '/mp4; codecs="' + codec + '"';
    for (const [name, codec] of Object.entries(codecs)) {
      const contentType = mime('video', codec);
      caps[name] = Boolean(
        mediaSource?.isTypeSupported?.(contentType) || video.canPlayType(contentType),
      );
    }
    const uhd = { width: 3840, height: 2160, bitrate: 45000000, framerate: 24 };
    // One measurement of what this screen and its decoders play smoothly,
    // with a time limit so that Play is never held up for long. `late` tells
    // a question that was not answered in time from an answer of no.
    async function measure(ms) {
      let timer,
        late = false;
      const deadline = new Promise((resolve) => {
        timer = setTimeout(resolve, ms, null);
      });
      async function smooth(type, kind, codec, format, required = {}) {
        try {
          const contentType = mime(kind, codec);
          const available =
            type === 'file'
              ? video.canPlayType(contentType) === 'probably'
              : mediaSource?.isTypeSupported?.(contentType);
          if (!available) return false;
          const track = { contentType, ...format };
          // Older engines can silently ignore unknown dictionary fields and
          // return success for plain HEVC. Verify HDR and channel fields were read.
          const unread = new Set(Object.keys(required));
          for (const key of unread) {
            Object.defineProperty(track, key, {
              enumerable: true,
              get() {
                unread.delete(key);
                return required[key];
              },
            });
          }
          const info = await Promise.race([
            navigator.mediaCapabilities.decodingInfo({ type, [kind]: track }),
            deadline,
          ]);
          if (info === null) late = true;
          // The browser's "smooth" is learned from earlier playback, so one
          // evening of dropped frames under a busy graphics card turns it
          // off. A hardware decoder for this format still counts.
          const able = info?.smooth || (kind === 'video' && info?.powerEfficient);
          return !unread.size && Boolean(info?.supported && able);
        } catch (_) {
          return false;
        }
      }
      async function supported(profiles, check) {
        const entries = Array.isArray(profiles) ? profiles.map((p) => [p, p]) : Object.entries(profiles);
        const results = await Promise.all(
          entries.map(async ([name, codec]) => ((await check(codec)) ? name : null)),
        );
        return results.filter(Boolean);
      }
      function hdrProfiles(transferFunction) {
        if (!hdrDisplay) return [];
        const pq = transferFunction === 'pq';
        const transfer = pq ? '16' : '18';
        const hdr = { colorGamut: 'rec2020', transferFunction, ...(pq && { hdrMetadataType: 'smpteSt2086' }) };
        // Include transfer and primaries in the AV1/VP9 codec strings. The
        // shortened form defaults to SDR even with an HDR configuration.
        return supported(
          {
            hevc10: codecs.hevc10,
            av1: 'av01.0.13M.10.0.110.09.' + transfer + '.09.0',
            vp9: 'vp09.02.51.10.01.09.' + transfer + '.09.00',
          },
          async (codec) =>
            (await smooth('file', 'video', codec, uhd, hdr)) &&
            smooth('media-source', 'video', codec, uhd, hdr),
        );
      }
      // Direct MP4 only. A codec query cannot establish Atmos passthrough or
      // how many speakers the operating system is driving.
      const surround = { channels: '6', samplerate: 48000 };
      const vision = ['dvhe.05.06', 'dvh1.05.06', 'dvhe.08.06', 'dvh1.08.06'];
      const [uhdCodecs, pq, hlg, dv, ac3, eac3] = await Promise.all([
        supported(codecs, (codec) => smooth('media-source', 'video', codec, uhd)),
        hdrProfiles('pq'),
        hdrProfiles('hlg'),
        hdrDisplay
          ? supported(vision, (codec) =>
              smooth('file', 'video', codec, uhd, {
                colorGamut: 'rec2020',
                transferFunction: 'pq',
                hdrMetadataType: 'smpteSt2094-10',
              }),
            )
          : [],
        smooth('file', 'audio', 'ac-3', { bitrate: 640000 }, surround),
        smooth('file', 'audio', 'ec-3', { bitrate: 768000 }, surround),
      ]);
      clearTimeout(timer);
      return { late, uhdCodecs, pq, hlg, dv, ac3, eac3 };
    }
    // A busy PC can miss the limit, and a 4K release would then be refused
    // as unplayable. Use the last complete answer for this browser and
    // screen instead, or ask once more with more time.
    const memory = 'gm-capabilities-v1';
    const lists = ['uhdCodecs', 'pq', 'hlg', 'dv'];
    let found = await measure(1200);
    if (found.late) {
      let kept = null;
      try {
        kept = JSON.parse(localStorage.getItem(memory));
      } catch (_) {}
      const usable =
        kept &&
        kept.agent === navigator.userAgent &&
        kept.hdrDisplay === hdrDisplay &&
        lists.every((k) => Array.isArray(kept[k]) && kept[k].every((v) => typeof v === 'string'));
      found = usable ? { ...kept, late: false } : await measure(3500);
    }
    if (!found.late) {
      try {
        const { late, ...answer } = found;
        localStorage.setItem(memory, JSON.stringify({ ...answer, agent: navigator.userAgent, hdrDisplay }));
      } catch (_) {}
    }
    const { uhdCodecs, pq, hlg, dv } = found;
    caps.ac3 = found.ac3 === true;
    caps.eac3 = found.eac3 === true;
    caps.hdrCodecs = { pq, hlg, dv };
    caps.hdr = Boolean(pq.length || hlg.length || dv.length);
    caps.uhdCodecs = uhdCodecs;
    caps.uhd = caps.uhdCodecs.length > 0;
    return caps;
  }

  function dimensions(width, height) {
    if ((width >= 3600 && height >= 1300) || (width >= 2880 && height >= 2160)) return '4k';
    if ((width >= 1800 && height >= 650) || (width >= 1440 && height >= 1080)) return '1080p';
    if ((width >= 1200 && height >= 440) || (width >= 960 && height >= 720)) return '720p';
    return null;
  }

  function notice(message) {
    $('playerNotice').textContent = message;
    $('playerNotice').hidden = !message;
  }

  // Display preferences are local to this browser. They never enter a source
  // request, the shot notebook, the decoder or the subtitle track selection.
  let display;
  function initDisplay() {
    const key = 'gostermovies:picture:v1';
    const profiles = {
      original: ['', 'Original', 'Source colours'],
      ipad: ['contrast(1.035) saturate(1.035)', 'iPad Air M2', 'Fill · fine contrast'],
      hdr: ['contrast(1.06) saturate(1.06)', 'HDR-like', 'Simulated on SDR'],
      night: ['brightness(.82) contrast(.96) sepia(.12) saturate(.94)', 'Night', 'Warm · low light'],
    };
    const defaults = { profile: 'original', fit: 'contain', detail: 0 };
    let settings = { ...defaults };
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (typeof saved?.profile === 'string' && Object.hasOwn(profiles, saved.profile) && ['contain', 'cover'].includes(saved.fit) &&
          [0, 1, 2].includes(saved.detail))
        settings = { profile: saved.profile, fit: saved.fit, detail: saved.detail };
    } catch {} // Private browsing can keep the controls session-only.

    $('playerShot').insertAdjacentHTML('beforebegin', `
      <button type="button" id="playerDisplay" aria-label="Picture" title="Picture" aria-haspopup="dialog" aria-controls="playerDisplayPanel">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7h4m6 0h8M3 17h9m6 0h3"/><circle cx="10" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
        </svg><span>Picture</span>
      </button>`);
    const button = $('playerDisplay');
    const panel = document.createElement('dialog');
    panel.id = 'playerDisplayPanel';
    panel.setAttribute('aria-labelledby', 'playerDisplayTitle');
    panel.innerHTML = `
      <header><h2 id="playerDisplayTitle">Picture</h2><button id="playerDisplayReset">Reset</button></header>
      <div role="group" aria-label="Display profile" class="display-profiles">
        ${Object.entries(profiles).map(([id, [, name, hint]]) =>
          `<button data-profile="${id}">${name}<small>${hint}</small></button>`).join('')}
      </div>
      <h3>Frame</h3>
      <div role="group" aria-label="Frame">
        <button data-fit="contain">Fit</button><button data-fit="cover">Fill</button>
      </div>
      <h3>Sharpness</h3>
      <div role="group" aria-label="Sharpness">
        <button data-detail="0">Off</button><button data-detail="1">Light</button><button data-detail="2">Crisp</button>
      </div>
      <p role="status" id="playerDisplayInfo"></p>
      <button id="playerDisplayDone">Done</button>`;
    document.body.append(panel);

    // Unit-gain 3×3 sharpening. No video readback, frame loop or extra decoder.
    const detailAvailable = !!window.SVGFEConvolveMatrixElement && CSS.supports('filter', 'url("#playerDetail1")');
    if (!detailAvailable) settings.detail = 0;
    else {
      // A mild S-curve with headroom at both ends. The matching contrast
      // pass takes 0.04–0.96 back to 0–1 without clipping near-white detail.
      const curve = '0.04 0.093 0.177 0.279 0.397 0.518 0.637 0.751 0.846 0.916 0.96';
      profiles.hdr[0] = 'url("#playerTone") contrast(1.0869565) saturate(1.055)';
      document.body.insertAdjacentHTML('beforeend', `
        <svg class="svg-sprite" width="0" height="0" aria-hidden="true"><defs>
          <filter id="playerTone" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
            <feComponentTransfer>
              <feFuncR type="table" tableValues="${curve}"/>
              <feFuncG type="table" tableValues="${curve}"/>
              <feFuncB type="table" tableValues="${curve}"/>
            </feComponentTransfer>
          </filter>
          ${[16, 8].map((d, i) => `
            <filter id="playerDetail${i + 1}" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
              <feConvolveMatrix order="3" kernelMatrix="0 -1 0 -1 ${d + 4} -1 0 -1 0"
                divisor="${d}" edgeMode="duplicate" preserveAlpha="true"/>
            </filter>`).join('')}
        </defs></svg>`);
    }

    function apply() {
      const { profile, fit, detail } = settings;
      const range = current?.session?.dynamicRange;
      const native = videoFullscreen(current) || video.webkitPresentationMode === 'picture-in-picture' ||
        document.pictureInPictureElement === video;
      const enabled = current?.ready && !native && range === 'SDR';
      const sharpen = detailAvailable && detail ? 'url("#playerDetail' + detail + '")' : '';
      const effects = enabled && [sharpen, profiles[profile][0]].filter(Boolean).join(' ');
      dialog.style.setProperty('--picture-filter', effects || 'none');
      dialog.style.setProperty('--picture-fit', native ? 'contain' : fit);
      button.classList.toggle('adjusted', !!effects || fit === 'cover');
      for (const option of panel.querySelectorAll('[data-profile], [data-fit], [data-detail]')) {
        const [name, value] = Object.entries(option.dataset)[0];
        option.setAttribute('aria-pressed', String(settings[name]) === value ? 'true' : 'false');
        if (name === 'detail' && value !== '0') option.disabled = !detailAvailable;
      }
      $('playerDisplayInfo').textContent = [
        range !== 'SDR' && 'Colour and sharpness only apply to SDR. This source keeps its original output.',
        fit === 'cover' && 'Fill crops the edges. Choose Fit to see the full frame.',
        !detailAvailable && 'Sharpening is unavailable in this browser.',
        fullscreenOnVideo && 'Native full screen uses the system picture controls.',
        'Changes apply on this device only.',
      ].filter(Boolean).join(' ');
    }
    button.onclick = () => {
      apply();
      panel.showModal();
      panel.querySelector('[data-profile][aria-pressed=true]').focus();
      wake();
    };
    panel.addEventListener('close', wake);
    panel.onclick = (event) => {
      const target = event.target.closest('button');
      if (!target) return;
      if (target.id === 'playerDisplayDone') return panel.close();
      const { profile, fit, detail } = target.dataset;
      if (profile) {
        settings.profile = profile;
        if (profile === 'original') settings.detail = 0;
        if (profile === 'ipad' && detailAvailable) settings.detail = 1;
        if (profile === 'ipad') settings.fit = 'cover';
      } else if (fit) settings.fit = fit;
      else if (detail != null) settings.detail = Number(detail);
      else settings = { ...defaults };
      try {
        if (target.id === 'playerDisplayReset') localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify(settings));
      } catch {}
      apply();
    };
    return { panel, apply, adjusted: () => button.classList.contains('adjusted') };
  }

  const isTorrent = state => state?.request?.id?.startsWith('torrent-') === true;
  function controls(ready, busy = false) {
    confirmation(false);
    display.apply();
    dialog.classList.toggle('buffering', busy);
    dialog.classList.toggle('ready', ready);
    dialog.querySelector('.player-transport').hidden = dialog.querySelector('.player-timeline').hidden =
      !ready;
    audio.parentElement.hidden = !ready || !audio.length;
    captions.parentElement.hidden = !ready || captions.length < 2;
    source.parentElement.hidden = !source.length || isTorrent(current);
    quality.parentElement.hidden = isTorrent(current);
    source.disabled = quality.disabled = playerData.disabled = busy;
    $('playerResolution').hidden = !ready;
    $('playerFullscreen').disabled = fullscreenOnVideo && !ready;
    if (busy) {
      $('playerRetry').hidden = $('playerKeep').hidden = true;
      notice('');
    }
    wake();
  }

  function confirmation(visible) {
    if (visible) display.panel.close();
    $('playerTakeover').hidden = $('playerStay').hidden = true;
    $('playerTakeover').onclick = null;
    $('playerStopLabel').textContent = 'Stop';
    $('playerApproximate').hidden = true;
    $('playerReset').hidden = true;
    $('playerTracker').hidden = true;
    if (free) free.hidden = true;
    dialog.classList.toggle('confirming', visible);
    dialog.querySelector('.player-controls').inert = visible;
  }

  function wake() {
    clearTimeout(hideTimer);
    dialog.classList.remove('idle');
    if (!dialog.open || video.paused || status.textContent || display.panel.open) return;
    hideTimer = setTimeout(() => {
      if (!video.paused && !status.textContent && !dialog.querySelector('select:focus'))
        dialog.classList.add('idle');
    }, 3700);
  }

  function sourceList(state) {
    source.replaceChildren();
    if (!state.sources.length || isTorrent(state)) return;
    const automatic = new Option('Automatic', '');
    source.add(automatic);
    const active = state.session;
    const today = new Date().toDateString();
    for (const item of state.sources) {
      const selected = active?.key === item.key;
      const stamp = selected ? active.checkedAt : item.checkedAt;
      const checked = new Date(stamp);
      const when =
        stamp &&
        Number.isFinite(checked.getTime()) &&
        checked.toLocaleString([], {
          ...(checked.toDateString() !== today && { month: 'short', day: 'numeric' }),
          hour: '2-digit',
          minute: '2-digit',
        });
      const tier = selected ? active.quality : item.quality;
      const details = [
        tier === '4k' ? '4K' : tier,
        (selected ? active.videoCodec : item.videoCodec)?.toUpperCase(),
        item.cut,
      ].filter((part) => part && !item.label.toLowerCase().includes(part.toLowerCase()));
      const name = describe([
        item.label,
        ...details,
        selected ? 'Checked' : item.status || (item.manual ? 'Choose manually' : 'Unchecked'),
        when,
      ]);
      // A release selected by the broker is still Auto. Keep the chosen
      // release visible and the next controller step on a different one.
      if (selected && !state.manual) automatic.text = 'Automatic · ' + name;
      else source.add(new Option(name, item.key));
    }
    if (active && !state.discovered && (active.moreSources || state.sources.length === 1))
      source.add(new Option('Find alternatives…', 'discover'));
    source.value = state.manual && active ? active.key : '';
    source.title = source.selectedOptions[0]?.text || '';
    source.parentElement.hidden = !source.length;
  }

  function mediaURL(value) {
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin) throw new Error('Invalid playback address.');
    return url.href;
  }

  function timeline() {
    if (seek.matches(':active')) return;
    seek.value = video.currentTime;
    seek.setAttribute('aria-valuetext', clock(video.currentTime));
    $('playerTime').textContent = clock(video.currentTime);
  }

  function syncToggle() {
    $('playerToggle')
      .querySelector('use')
      .setAttribute('href', video.paused ? '#i-play' : '#i-pause');
    $('playerToggle').setAttribute('aria-label', video.paused ? 'Play' : 'Pause');
    // A new 'playing' event can be a clock recovery between two chunks.
    // Keep the overlay hidden until real input, pause, or initial playback.
    if (video.paused || !dialog.classList.contains('idle')) wake();
  }

  function secondsAhead() {
    for (let i = 0; i < video.buffered.length; i++)
      if (video.currentTime >= video.buffered.start(i) && video.currentTime <= video.buffered.end(i))
        return Math.max(0, video.buffered.end(i) - video.currentTime);
    return 0;
  }
  function qualityStats() {
    try {
      return video.getVideoPlaybackQuality?.() || {};
    } catch {
      // Some WebKit builds expose the API only while the surface is attached.
      return {};
    }
  }
  function report(state, event, code, reason, stageMs) {
    if (state !== current || !state.session) return;
    const q = qualityStats();
    const payload = {
      reason,
      stageMs,
      mediaError: event === 'interruption' ? video.error?.code : undefined,
      playerError: event === 'interruption' ? state.playerError : undefined,
      session: state.session.session,
      userSeek: event === 'seek' ? Boolean(state.userSeek) : undefined,
      event,
      code,
      frames: q.totalVideoFrames,
      dropped: q.droppedVideoFrames,
      startMs: Math.round(performance.now() - state.started),
      buffer: secondsAhead(),
    };
    // A diagnostic upload cannot hold the replacement session open forever.
    return api('event', payload, AbortSignal.timeout(3500)).catch(() => {});
  }
  function canvas(w, h) {
    const node = document.createElement('canvas');
    node.width = w;
    node.height = h;
    const context = node.getContext('2d', { willReadFrequently: true });
    context.imageSmoothingQuality = 'high';
    return context;
  }
  function captureAnchor(s) {
    if (s.noCapture || video.paused || video.ended || video.seeking) return;
    const t = s.progress;
    if (t < s.lastCapture || t > s.lastCapture + 3) s.frames = [];
    if (t >= s.lastCapture && t - s.lastCapture < 1.5) return;
    try {
      s.lastCapture = t;
      const mid = (s.mid ??= canvas(64, 48)),
        tiny = (s.tiny ??= canvas(16, 12));
      mid.drawImage(video, 0, 0, 64, 48);
      tiny.drawImage(mid.canvas, 0, 0, 16, 12);
      const pixels = tiny.getImageData(0, 0, 16, 12).data;
      const v = [];
      for (let i = 0; i < pixels.length; i += 4)
        v.push(Math.round(0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2]));
      s.frames.push({ t, v });
      if (s.frames.length > 8) s.frames.shift();
    } catch {
      s.noCapture = true;
    }
  }
  let preparing;
  function leavePreparation(cancel = true) {
    if (!preparing) return;
    clearInterval(preparing.timer);
    clearTimeout(preparing.watch);
    if (cancel && !preparing.background) api('cancel', { request: preparing.request }).catch(() => {});
    preparing = null;
  }
  async function watchPreparation(entry) {
    if (preparing !== entry || !optedIn()) return;
    try {
      const { job } = await api('cache', null, AbortSignal.timeout(8000));
      if (preparing !== entry) return;
      if (job?.request !== entry.request || job.status !== 'working') {
        leavePreparation(false);
        if (job?.request === entry.request && job.status === 'ready')
          showReady('Preparation complete. Return to GosterMovies to watch.');
        return;
      }
    } catch {
      // The host may be briefly unavailable during a reconnect.
    }
    if (preparing === entry && Date.now() < entry.until)
      entry.watch = setTimeout(() => watchPreparation(entry), 3500);
  }
  function monitor(state) {
    let polling = false;
    state.poll = setInterval(async () => {
      if (polling || current !== state || state.session) return;
      polling = true;
      try {
        const task = await api('activity', null, state.controller.signal);
        if (current === state && state.opening && task.stage)
          status.textContent =
            describe([
              state.manual ? 'Selected source' : skipped(task.skipped) || 'Auto',
              !state.manual && task.n && 'Source ' + task.n,
              task.stage,
              // What the second engine has lined up behind this source.
              task.next === 'ready'
                ? 'next source ready'
                : task.next === 'answered'
                  ? 'next source answering'
                  : task.next === 'checking' && task.more + ' more connecting',
            ]) + '…';
      } catch {
      } finally {
        polling = false;
      }
    }, 800);
  }
  // Keep one bounded, memory-only copy of the displayed frame through
  // tab suspension. A browser may discard the underlying video surface.
  function discardStill(session) {
    if (!session.still) return;
    session.still.remove();
    session.still.width = session.still.height = 0;
    session.still = null;
  }
  function holdFrame(session) {
    if (
      !video.paused ||
      video.seeking ||
      video.ended ||
      !video.videoWidth ||
      video.readyState < 2 ||
      session.still
    )
      return;
    const scale = Math.min(1, 1920 / video.videoWidth, 1080 / video.videoHeight);
    const frame = document.createElement('canvas');
    frame.width = Math.max(1, Math.round(video.videoWidth * scale));
    frame.height = Math.max(1, Math.round(video.videoHeight * scale));
    frame.id = 'playerStill';
    frame.setAttribute('aria-hidden', 'true');
    try {
      frame.getContext('2d').drawImage(video, 0, 0, frame.width, frame.height);
      session.still = frame;
      video.after(frame);
    } catch {} // The video itself remains visible if capture is unavailable.
  }

  // Serialize saves per session so each revision acknowledges a single playhead update.
  function beat(session) {
    session.pending = session.pending
      .then(async () => {
        const body = { session: session.session, paused: Boolean(session.paused), hidden: document.hidden };
        if (session === current?.session && current.ready) {
          body.buffer = secondsAhead();
          body.playhead = video.currentTime;
        }
        const position = session.progress;
        if (position > 0 && position !== session.saved && !session.conflict) {
          Object.assign(body, { position, revision: session.revision, frames: session.frames });
        }
        const result = await api('heartbeat', body, AbortSignal.timeout(6000));
        if (current?.session === session && current.ready) {
          if (current.sustained && performance.now() - current.started > 90000) current.renewed = false;
          if (session.failures && !session.conflict) notice('');
          if (result.next) showNext(current, result.next);
          const t = result.buffer;
          $('playerBuffer').textContent = describe([
            Math.floor(secondsAhead()) + 's buffered',
            t?.cacheable ? Math.floor(t.bytes / 1e6) + ' MB cached' : '',
            t?.cacheable && t.total && current.request.episode
              ? (t.complete ? 'Episode ready' : Math.min(99, Math.floor(t.bytes * 100 / t.total)) + '% of this episode') : '',
            t?.warning,
          ]);
        }
        session.failures = 0;
        if (body.position) {
          session.saved = position;
          session.revision = result.revision;
        }
      })
      .catch((error) => {
        if (current?.session !== session) return;
        if (error.code === 'SESSION_MOVED') {
          if (!current.recovering) fail(current, error.message);
          return;
        }
        if (error.status === 409 || /revision|conflict|newer/i.test(error.message)) {
          session.conflict = true;
          notice('Another device has newer progress. Your position here won’t replace it.');
        } else if (session.travel && error.status !== 422 && secondsAhead() > 1 && !video.error) {
          // A slow heartbeat must not throw away pictures already on the tablet.
          session.failures++;
          if (!document.hidden && !session.paused) notice('Signal lost. Playing from the buffer…');
        } else if (++session.failures >= 2 && !session.paused && !document.hidden) {
          recover(current, 'LOAD', error.status === 422 ? 'expired' : 'network');
        } else if (!session.paused && !document.hidden) {
          notice('Connection interrupted. Retrying…');
          wake();
        }
      });
    return session.pending;
  }

  // Submit the final keepalive before page teardown. A subsequent .then may never run.
  function stopNow(session) {
    const final = { session: session.session };
    if (session.progress && session.progress !== session.saved && !session.conflict)
      Object.assign(final, {
        position: session.progress,
        revision: session.revision,
        frames: session.frames,
      });
    return api('stop', final, AbortSignal.timeout(5000)).catch(() => {});
  }

  // Explicit Stop can be followed immediately by a navigation while the
  // previous save is pending. Keep the session reachable until Stop is sent.
  const stopping = new Set();
  function finishSave(session) {
    stopping.add(session);
    return session.pending.then(() => stopNow(session)).finally(() => stopping.delete(session));
  }

  function release(state, replacing = false, leaving = false) {
    display.panel.close();
    closeAlert();
    clearCues();
    if (dialog.open) $('padChoices')?.close();
    clearTimeout(state.timeout);
    clearTimeout(state.reconnect);
    clearInterval(state.poll);
    clearInterval(state.nextTimer);
    nextButton.hidden = nextCard.hidden = previousButton.hidden = true;
    dialog.classList.remove('up-next');
    state.detachedPrepare = leaving && state.request.preparing && state.request.background;
    state.controller.abort();
    const session = state.session;
    if (!session) {
      if (state.opening && !state.detachedPrepare)
        cleanup = Promise.all([
          cleanup, api('cancel', { request: state.id }, AbortSignal.timeout(5000)).catch(() => {}),
        ]);
      // During a switch, the previous session remains active until the
      // replacement opens. On refresh its async error handler may never run.
      if (state.previous) {
        cleanup = Promise.all([cleanup, stopNow(state.previous)]);
        state.previous = null;
      }
      return cleanup;
    }
    clearInterval(session.timer);
    clearInterval(session.watchdog);
    session.leaveFullscreen?.();
    clearTimeout(session.seekTimeout);
    discardStill(session);
    if (state.ready && !video.paused && !video.ended) captureProgress(session);
    video.pause();
    const player = state.player;
    cleanup = Promise.all([
      player?.destroy().catch(() => {}),
      leaving ? stopNow(session) : replacing ? beat(session) : finishSave(session),
    ]);
    return cleanup;
  }

  function stop(event) {
    if (!current) return;
    const old = current;
    current = null;
    clearTimeout(hideTimer);
    if (event?.type === 'pagehide') release(old, false, true);
    else release(old).then(refresh);
  }

  function retry(state, message) {
    status.textContent = message;
    if (free) free.hidden = isTorrent(state);
    $('playerKeep').hidden = true;
    const filtered = Boolean(filterLabel(state.request));
    $('playerReset').hidden = !filtered;
    $('playerReset').onclick = () => {
      resetFilters();
      start({ ...state.request, ...automaticFilters });
    };
    $('playerRetry').textContent = state.request.preparing
      ? 'Retry preparation'
      : filtered
        ? 'Retry with filters'
        : 'Retry automatically';
    $('playerRetry').hidden = false;
    $('playerRetry').onclick = () => start(state.request);
    $('playerRetry').focus();
  }

  function fail(state, message) {
    if (state !== current) return;
    release(state);
    state.session = null;
    state.ready = false;
    sourceList(state);
    controls(false);
    retry(state, message);
  }

  function offerHandoff(state, error, choice) {
    confirmation(true);
    $('playerRetry').hidden = true;
    $('playerStopLabel').textContent = 'Back';
    const button = $('playerTakeover');
    button.textContent = state.request.preparing ? 'Stop and prepare' : 'Play here';
    status.textContent = error.message + ' Switching here stops that session and keeps its last saved position.';
    button.hidden = $('playerStay').hidden = false;
    button.onclick = () => {
      if (current !== state || !dialog.open) return;
      start(state.request, { ...choice, manual: state.manual, takeover: error.takeover });
    };
    button.focus();
  }

  function recover(state, code, reason = 'error', stageMs) {
    if (state !== current || !state.session || state.recovering) return;
    const session = state.session;
    // A native decoder can report its error just after its automatic pause.
    // Respect explicit pauses, background suspension and the Ready prompt.
    if (
      video.error && !document.hidden && !state.held && !session.explicitPause &&
      performance.now() - session.autoPausedAt < 750
    )
      session.paused = false;
    if (state.ready && (session.paused || document.hidden)) {
      // Don't autoplay a paused clip or replace a suspended media surface.
      session.deferredRecovery = { code, reason, stageMs };
      if (!document.hidden) {
        session.leaveFullscreen?.();
        status.textContent = 'Playback interrupted. Press Play to reconnect.';
        wake();
      }
      return;
    }
    state.recovering = true;
    const now = performance.now();
    report(state, 'interruption', undefined, reason, stageMs);
    // The broker bounds failed starts. Also bound repeated losses after a
    // successful start, which get a fresh broker budget on each recovery.
    const interruptions = state.interruptions.filter((at) => now - at < 90000);
    if (interruptions.length >= 3)
      return fail(state, 'Playback keeps dropping. Check the PC connection and retry.');
    interruptions.push(now);
    state.interruptions = interruptions;
    const disconnected = reason === 'expired' || reason === 'network' ||
      (session.travel && (session.failures > 0 || video.error?.code === 2));
    if (disconnected && state.renewed)
      return fail(state, 'The PC connection was lost. Please reconnect and retry.');
    const repair =
      state.mobile &&
      state.avc &&
      !session.repair && !session.travel &&
      session.videoCodec === 'hevc' &&
      session.dynamicRange === 'SDR' &&
      state.request.quality !== '4k' &&
      ['DECODE', 'LOAD'].includes(code) &&
      !disconnected;
    const localRetry = state.first && (state.mobile || reason !== 'error') && !state.renewed;
    if (disconnected || repair || (localRetry && code !== 'QUALITY' && session.transport !== 'native')) {
      // Keep the verified timeline and audio track. A lost decoder or Wi-Fi
      // interruption is not evidence against this release's peer health.
      return start(state.request, {
        key: session.key,
        audio: session.selectedAudio,
        recover: true,
        renew: true,
        repair: repair || session.repair,
      });
    }
    const event = report(state, 'failure', code);
    session.pending = Promise.all([session.pending, event]);
    // The host owns the deadline, exclusions and retry count. A stale
    // dropdown cannot tell us what remains after a fresh provider lookup.
    if (state.session.transport === 'native' && !state.bridge && code !== 'QUALITY') {
      return start(state.request, {
        key: state.session.key,
        audio: state.session.selectedAudio,
        bridge: true,
        recover: true,
      });
    }
    start(state.request, { recover: true });
  }

  // A seek or a paused video never creates progress. Record only time actually played.
  function captureProgress(session) {
    if (video.seeking || video.readyState < 2) return;
    if (session.pictureStale?.()) {
      // Don't let continuing audio push resume past the last displayed frame.
      if (session.lastDisplayed > 0 && session.progress > session.lastDisplayed)
        session.progress = session.lastDisplayed;
      return;
    }
    const played = video.played;
    for (let i = 0; i < played.length; i++) {
      if (
        played.end(i) - played.start(i) >= 0.2 &&
        video.currentTime >= played.start(i) &&
        video.currentTime <= played.end(i) + 0.1
      ) {
        session.progress = Math.min(video.currentTime, session.duration);
        captureAnchor(session);
        break;
      }
    }
  }

  // A decoder can stop presenting video while audio and currentTime keep
  // moving. Use actual frame delivery where available and never treat an
  // unsupported or permanently zero playback-quality counter as a stall.
  function watchPicture(state) {
    const session = state.session;
    const signal = state.controller.signal;
    let tick, picture, time, lastFrames, frameId, usingFrames = false;
    function cancelFrame() {
      if (frameId == null) return;
      try {
        video.cancelVideoFrameCallback?.(frameId);
      } catch {}
      frameId = undefined;
    }
    function refresh() {
      // WebKit can drop callbacks tied to a previous presentation surface.
      cancelFrame();
      tick = picture = performance.now();
      time = video.currentTime;
    }
    refresh();
    const visible = () => !document.hidden && !video.paused && !video.ended;
    const onSurface = () =>
      !nativeFullscreen(state) && document.pictureInPictureElement !== video;
    const frame = () => {
      frameId = undefined;
      if (signal.aborted) return;
      usingFrames = true;
      if (visible() && !video.seeking) session.lastDisplayed = video.currentTime;
      picture = performance.now();
    };
    // Sample sparsely. On mobile keep the last confirmed picture within
    // half a second of an interruption without running JS on every frame.
    function observe() {
      if (frameId == null && video.requestVideoFrameCallback) {
        try {
          frameId = video.requestVideoFrameCallback(frame);
        } catch {}
      }
      if (frameId == null) {
        const frames = qualityStats().totalVideoFrames;
        if (Number.isFinite(frames) && frames > 0 && frames !== lastFrames) {
          if (lastFrames > 0) usingFrames = true;
          lastFrames = frames;
          if (!video.seeking) session.lastDisplayed = video.currentTime;
          picture = performance.now();
        }
      }
    }
    signal.addEventListener('abort', cancelFrame, { once: true });
    session.pictureStale = () => usingFrames && onSurface() && performance.now() - picture > 2200;
    session.watchdog = setInterval(() => {
      if (!state.ready || !visible()) return refresh();
      observe();
      const now = performance.now();
      if (Math.abs(video.currentTime - time) >= 0.04) {
        tick = now;
        time = video.currentTime;
      }
      const clockFrozen = now - tick;
      const videoFrozen = now - picture;
      if (video.seeking) return;
      if (session.pictureStale() && clockFrozen < 2000 && videoFrozen >= 9000)
        return recover(state, 'DECODE', 'video', videoFrozen);
      if (clockFrozen >= 10000 && secondsAhead() > 4)
        return recover(state, 'DECODE', 'clock', clockFrozen);
      if (clockFrozen >= 20000) recover(state, 'STALL', 'waiting', clockFrozen);
    }, state.mobile ? 333 : 1000);
    return refresh;
  }

  function track(state) {
    const session = state.session;
    const refreshPicture = watchPicture(state);
    session.leaveFullscreen = () => {
      if (videoFullscreen(state)) leaveVideoFullscreen();
    };
    const on = (name, fn) => video.addEventListener(name, fn, { signal: state.controller.signal });
    const check = () => {
      if (!video.videoWidth) return;
      if (session.travel) {
        const known = session.travel.variants.some(v =>
          v.width === video.videoWidth && v.height === video.videoHeight);
        if (!known || (state.request.quality !== 'auto' && state.request.quality !== session.quality))
          return recover(state, 'QUALITY');
        $('playerResolution').textContent = video.videoHeight + 'p';
        return;
      }
      const actual = dimensions(video.videoWidth, video.videoHeight);
      if (
        !actual ||
        actual !== dimensions(session.width, session.height) ||
        (state.request.quality !== 'auto' && state.request.quality !== actual)
      ) {
        recover(state, 'QUALITY');
      }
    };
    // Native playback can suspend frame callbacks. Give the inline decoder
    // a fresh interval on return without seeking, reloading or forcing Play.
    const presentation = (event) => {
      if (event.type === 'webkitbeginfullscreen') state.nativeFullscreen = true;
      if (event.type === 'webkitendfullscreen') state.nativeFullscreen = false;
      if (event.type === 'fullscreenchange') video.controls = document.fullscreenElement === video;
      display.apply();
      refreshPicture();
      wake();
    };
    on('webkitbeginfullscreen', presentation);
    on('webkitendfullscreen', presentation);
    on('webkitpresentationmodechanged', presentation);
    on('enterpictureinpicture', presentation);
    on('leavepictureinpicture', presentation);
    document.addEventListener('fullscreenchange', presentation, { signal: state.controller.signal });
    on('loadedmetadata', check);
    on('resize', check);
    on('timeupdate', () => {
      timeline();
      feedCues();
      if (!video.paused) {
        captureProgress(session);
        if (session.progress && !state.first) {
          state.first = performance.now();
          report(state, 'first');
          // A saved shot asked for its own moment. Go there as a viewer's seek
          // would, and keep the resume scene out of sight until it arrives.
          const shown = () => dialog.classList.remove('to-shot');
          if (state.from != null && state.from < session.duration - 2 && Math.abs(state.from - video.currentTime) > 2) {
            state.userSeek = true;
            video.addEventListener('seeked', shown, { once: true });
            setTimeout(shown, 5000);
            video.currentTime = state.from;
          } else shown();
          state.from = null;
          if (state.request.type === 'series' && state.request.season > 0)
            state.nextCheck = checkNext(state);
          showPrevious(state);
        }
        if (
          !state.sustained &&
          state.first &&
          performance.now() - state.first > 8000 &&
          video.played.length &&
          Array.from(
            { length: video.played.length },
            (_, i) => video.played.end(i) - video.played.start(i),
          ).some((d) => d >= 6)
        ) {
          state.sustained = true;
          report(state, 'sustained');
        }
      }
    });
    const visibility = () => {
      if (state !== current || !state.ready) return;
      refreshPicture();
      if (session.paused) holdFrame(session);
      if (!document.hidden && session.deferredRecovery) {
        const { code, reason, stageMs } = session.deferredRecovery;
        if (!session.paused) return recover(state, code, reason, stageMs);
        session.leaveFullscreen();
        status.textContent = 'Playback interrupted. Press Play to reconnect.';
        wake();
      }
      beat(session);
    };
    window.addEventListener('online', visibility, { signal: state.controller.signal });
    document.addEventListener('visibilitychange', visibility, { signal: state.controller.signal });
    document.addEventListener('freeze', visibility, { signal: state.controller.signal });
    on('seeked', () => {
      clearTimeout(session.seekTimeout);
      refreshPicture();
      if (session.paused) holdFrame(session);
    });
    on('seeking', () => {
      // Lines for the old position are no longer the ones to wait for.
      if (cc.busy) {
        cc.abort.abort();
        cc.busy = false;
      }
      cc.wait = 0;
      clearTimeout(session.seekTimeout);
      session.seekTimeout = setTimeout(() => {
        if (video.seeking && !video.paused) recover(state, 'STALL', 'waiting', 25000);
      }, 25000);
      discardStill(session);
      session.lastDisplayed = undefined;
      session.frames = [];
      session.lastCapture = undefined;
      report(state, 'seek');
      state.userSeek = false;
    });
    on('waiting', () => {
      if (video.paused) return;
      if (state.first && !video.seeking) report(state, 'stall');
      status.textContent = 'Buffering…';
      clearTimeout(state.timeout);
      state.timeout = setTimeout(() => recover(state, 'STALL', 'waiting', 25000), 25000);
    });
    on('play', () => {
      if (video.paused) return;
      session.explicitPause = false;
      session.autoPausedAt = undefined;
      if (session.paused) {
        session.paused = false;
        refreshPicture();
        beat(session);
      }
    });
    on('playing', () => {
      if (video.paused) return;
      if (session.deferredRecovery?.reason === 'waiting') session.deferredRecovery = null;
      if (session.paused) refreshPicture();
      discardStill(session);
      if (session.paused) {
        session.paused = false;
        beat(session);
      }
      clearTimeout(state.timeout);
      status.textContent = '';
      syncToggle();
    });
    on('pause', () => {
      syncToggle();
      if (state.ready && !video.ended && video.paused) {
        // WebKit can pause the element before firing its decode error.
        // Leave that failure recoverable unless the user had already paused.
        session.autoPausedAt = !session.explicitPause && !document.hidden ? performance.now() : undefined;
        if (video.error && !session.paused && !session.explicitPause) return recover(state, 'DECODE');
        captureProgress(session);
        clearTimeout(state.timeout);
        session.paused = true;
        holdFrame(session);
        beat(session);
      }
    });
    on('ended', () => {
      if (!video.ended || state.ending || state.recovering || !state.ready) return;
      // A prematurely closed media source must not mark the title finished.
      if (state.first && video.currentTime + 3 < session.duration)
        return recover(state, 'STALL', 'early-end');
      if (session.progress && session.progress + 3 >= session.duration) {
        session.progress = session.duration;
        if (autoplay.checked && state.nextCheck) return upNext(state);
      }
      finishEpisode();
    });
    on('error', () => recover(state, 'DECODE'));
    session.timer = setInterval(() => {
      if (!session.sending) {
        session.sending = true;
        beat(session).finally(() => {
          session.sending = false;
        });
      }
    }, 6000);
  }

  // Touch devices prefer native video unless custom framing or an SDR
  // filter needs the inline surface. Native controls own their own picture.
  const fullscreenOnVideo =
    !document.fullscreenEnabled ||
    (navigator.maxTouchPoints > 0 && (typeof video.webkitEnterFullscreen === 'function' ||
      matchMedia('(pointer: coarse)').matches));

  function nativeFullscreen(state) {
    return state?.nativeFullscreen || video.webkitDisplayingFullscreen ||
      video.webkitPresentationMode === 'fullscreen';
  }

  function videoFullscreen(state) {
    return document.fullscreenElement === video || nativeFullscreen(state);
  }

  // Exit before detaching a failed decoder so that retry prompts are visible.
  async function leaveVideoFullscreen() {
    video.controls = false;
    try {
      if (document.fullscreenElement === video) await document.exitFullscreen();
      else video.webkitExitFullscreen?.();
    } catch {} // WebKit can already be closing the native surface.
  }

  async function toggleFullscreen() {
    try {
      if (videoFullscreen(current)) return leaveVideoFullscreen();
      if (document.fullscreenElement) return await document.exitFullscreen();
      if (!fullscreenOnVideo) return await document.documentElement.requestFullscreen();
      if (!current?.ready) return;
      if (display.adjusted() && document.fullscreenEnabled && document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
          return;
        } catch {} // An embedded browser can expose but deny document fullscreen.
      }
      if (video.webkitEnterFullscreen && video.webkitSupportsFullscreen !== false) {
        // Invoke synchronously inside the tap while user activation is valid.
        try {
          await video.webkitEnterFullscreen();
          return;
        } catch {} // Some iPad browsers expose but decline native presentation.
      }
      await video.requestFullscreen({ navigationUI: 'hide' });
    } catch {
      notice('Full screen is unavailable.');
      wake();
    }
  }

  async function toggle() {
    const state = current;
    if (!state?.ready || dialog.classList.contains('confirming')) return;
    if (!video.paused && !state.session.deferredRecovery) {
      state.session.explicitPause = true;
      return video.pause();
    }
    state.held = false;
    closeAlert();
    const session = state.session;
    if (session.paused && (session.deferredRecovery || session.failures)) {
      await beat(session);
      if (current !== state || !session.paused) return;
      session.paused = false;
      if (session.failures && !(session.travel && secondsAhead() > 1)) return recover(state, 'LOAD', 'network');
      if (session.deferredRecovery) {
        const { code, reason, stageMs } = session.deferredRecovery;
        return recover(state, code, reason, stageMs);
      }
    }
    try {
      await video.play();
    } catch (error) {
      if (current !== state || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        clearTimeout(state.timeout);
        state.timeout = setTimeout(() => fail(state, 'The player timed out. Retry to reconnect.'), 120000);
        status.textContent = 'Press Play to start.';
        $('playerToggle').focus();
      } else recover(state, 'LOAD');
    }
  }

  // A loaded manifest alone does not prove that a movie is playable.
  function waitForPicture(signal) {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (video.seeking || video.readyState < 3 || !video.videoWidth) return;
        video.removeEventListener('canplay', check);
        video.removeEventListener('seeked', check);
        resolve();
      };
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      video.addEventListener('canplay', check, { signal });
      video.addEventListener('seeked', check, { signal });
      check();
    });
  }

  async function attach(state, shaka) {
    const session = state.session;
    const player = (state.player = new shaka.Player());
    const check = () => state.controller.signal.throwIfAborted();
    player.addEventListener('error', (event) => {
      if (state === current && event.detail.severity === shaka.util.Error.Severity.CRITICAL) {
        state.playerError = event.detail.code;
        if (session.travel && event.detail.category === shaka.util.Error.Category.NETWORK) {
          // Keep decoding buffered pictures during a dead spot. Shaka stops
          // fetching VOD on a failed segment unless it is explicitly retried.
          if (state.ready && !video.paused && secondsAhead() > 1 && player.retryStreaming(2)) return;
          return recover(state, 'LOAD', 'network');
        }
        recover(state, 'LOAD');
      }
    });
    for (const [event, name] of [
      ['gapjumped', 'gap'],
      ['stalldetected', 'clock-stall'],
    ]) {
      player.addEventListener(event, () => report(state, name));
    }
    const travel = session.travel;
    status.textContent = describe([skipped(session.skipped), travel ? 'Buffering for travel…' : 'Buffering…']);
    state.timeout = setTimeout(() => recover(state, 'LOAD'), travel ? 60000 : 35000);
    // A 540p segment already in flight can take 12–16 seconds after a
    // sudden LTE drop. Finish that sample so ABR can learn the new speed.
    const retryParameters = travel
      ? { maxAttempts: 5, timeout: 30000, connectionTimeout: 20000, stallTimeout: 20000, baseDelay: 500, backoffFactor: 1.6 }
      : { maxAttempts: 2, timeout: 18000, stallTimeout: 9000 };
    player.configure({
      abr: travel?.mode === 'travel' ? {
        enabled: true, useNetworkInformation: false, defaultBandwidthEstimate: 250000,
        switchInterval: 10, bandwidthUpgradeTarget: 0.65, bandwidthDowngradeTarget: 0.85,
      } : { enabled: false },
      restrictions: travel ? {} : { minWidth: session.width, minHeight: session.height },
      streaming: {
        bufferingGoal: travel ? 120 : state.mobile ? 24 : 16,
        // Keep same-origin segment requests in the authenticated browser
        // when MediaSource or ManagedMediaSource is available.
        preferNativeHls: false,
        rebufferingGoal: travel ? 4 : 2,
        // Evicting inside the active GOP can remove up to its next keyframe.
        // Keep two long keyframe intervals behind the playhead on the bridge.
        // A computer's browser frees old video by itself and never cuts into
        // the interval on screen. After one full buffer Shaka would shorten
        // this for the rest of the film and delete pictures about to be shown.
        bufferBehind: !state.mobile ? 3600 : session.transport === 'bridge' ? 24 : 8,
        processSrcEqualMetadata: false,
        retryParameters,
      },
      manifest: {
        retryParameters,
        // FFmpeg copies video and cuts at real keyframes. On this route
        // EXTINF is a seek estimate. Re-anchoring every segment to that
        // estimate creates gaps or overlaps even when media PTS is continuous.
        ...(session.transport === 'bridge' && {
          hls: { sequenceMode: false, ignoreManifestTimestampsInSegmentsMode: true },
        }),
      },
    });
    if (session.split) measurePieces(state, player, shaka);
    await player.attach(video, false);
    check();
    track(state);
    video.preload = optedIn() ? 'auto' : 'metadata';
    await player.load(mediaURL(session.url), session.position || 0, session.mime);
    check();
    if (optedIn()) await waitForPicture(state.controller.signal);
    check();
    report(state, 'loaded');
    sourceList(state);
    const options = session.audio.map(
      (item, i) => new Option(item.label || item.language || 'Track ' + (i + 1), item.id),
    );
    audio.replaceChildren(...options);
    audio.value = session.selectedAudio;
    audio.disabled = audio.length < 2;
    clearCues();
    captions.replaceChildren(new Option('Off', ''));
    for (const item of session.subtitles || [])
      captions.add(new Option(item.label || item.language, item.url || item.cues));
    // A new source or audio track reopens the stream. Keep the viewer's
    // subtitle choice when the reopened file offers the same one.
    const kept = state.subtitle && [...captions.options].find((option) => option.value && option.text === state.subtitle);
    if (kept) {
      captions.value = kept.value;
      chooseSubtitle();
    }
    seek.max = session.duration;
    $('playerDuration').textContent = clock(session.duration);
    $('playerInfo').textContent = describe([
      episodeLabel(state.request),
      travel ? playerData.selectedOptions[0].text + ' · SDR' :
        session.repair ? 'H.264 · PC compatibility mode' : session.videoCodec?.toUpperCase(),
      !travel && session.dynamicRange && session.dynamicRange !== 'SDR' && session.dynamicRange,
      session.audioOutput,
      session.cut,
      skipped(session.skipped),
    ]);
    const resolution = dimensions(session.width, session.height);
    $('playerResolution').textContent = travel
      ? (video.videoHeight || travel.variants[0].height) + 'p'
      : resolution === '4k' ? '4K' : resolution;
    state.ready = true;
    clearTimeout(state.reconnect);
    controls(true);
    timeline();
    $('playerToggle').focus();
    if (state.held || (optedIn() && document.hidden)) {
      state.held = true;
      clearTimeout(state.timeout);
      session.paused = true;
      holdFrame(session);
      beat(session);
      status.textContent = 'Ready. Press Play to start.';
      syncToggle();
      showReady('Ready to watch. Return and press Play to start.');
      return;
    }
    await toggle();
  }

  // Chrome refuses video past about 150 MB. Stay below that by size: busy
  // scenes of a heavy film hold several times the data of quiet ones.
  const PIECE = 2, ROOM = 130e6, KEPT = 10, AHEAD = 16;
  function measurePieces(state, player, shaka) {
    const { signal } = state.controller;
    const sizes = new Map();
    const net = player.getNetworkingEngine();
    const { SEGMENT } = shaka.net.NetworkingEngine.RequestType;
    const number = (uri) => Number(/\/(\d+)\.ts(?:\?|$)/.exec(uri)?.[1] ?? NaN);
    let goal = AHEAD;
    const fit = () => {
      if (signal.aborted || state !== current) return;
      const from = video.currentTime - KEPT;
      let held = 0, recent = 0;
      for (const [n, size] of sizes) {
        if ((n + 1) * PIECE < from) sizes.delete(n);
        else held += size;
        recent = size;
      }
      const next = held + recent > ROOM ? PIECE : AHEAD;
      if (next !== goal) player.configure('streaming.bufferingGoal', (goal = next));
    };
    const spans = (time, before = 0, after = 0) => {
      for (let i = 0; i < video.buffered.length; i++)
        if (time >= video.buffered.start(i) - before && time <= video.buffered.end(i) + after) return true;
      return false;
    };
    // A piece continues the one before it. After a jump out of the buffer
    // Shaka starts empty, and the PC has to begin at a keyframe again. Never
    // ask for that while the piece before is still on its way in: sending the
    // interval on screen twice freezes the picture until the next one.
    let latest = null, empty = true;
    video.addEventListener('seeking', () => {
      if (!spans(video.currentTime)) empty = true;
    }, { signal });
    net.registerRequestFilter(async (type, request) => {
      const n = number(request.uris[0]);
      if (type !== SEGMENT || !Number.isFinite(n)) return;
      const follows = n === latest || n === latest + 1;
      const arrived = () => spans(n * PIECE, 0, 1.5);
      if (empty && latest != null && n === latest + 1)
        for (let i = 0; i < 6 && !arrived(); i++) await new Promise((done) => setTimeout(done, 50));
      const fresh = latest == null || (empty ? !arrived() : !follows && !arrived());
      latest = n;
      empty = false;
      if (!fresh) return;
      sizes.clear();
      request.uris = request.uris.map((uri) => uri.split('?')[0] + '?fresh=1');
    });
    net.registerResponseFilter((type, response) => {
      const n = number(response.uri);
      if (type !== SEGMENT || !Number.isFinite(n)) return;
      sizes.delete(n);
      sizes.set(n, response.data.byteLength);
      fit();
    });
    const timer = setInterval(fit, 500);
    signal.addEventListener('abort', () => clearInterval(timer), { once: true });
  }

  async function start(request, { manual, ...choice } = {}) {
    const old = current;
    const previous = old?.session?.session;
    if (previous && old.session.key === choice.key) {
      if (old.bridge) choice.bridge = true;
      if (old.session.repair) choice.repair = true;
    }
    const state = {
      id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      started: performance.now(),
      request,
      previous: old?.session,
      controller: new AbortController(),
      sources: old?.sources || [],
      manual: manual ?? (choice.key && old?.manual),
      bridge: choice.bridge,
      language: choice.language || old?.language,
      subtitle: old?.request.id === request.id ? old.subtitle : '',
      renewed: choice.renew,
      interruptions: choice.recover ? old?.interruptions || [] : [],
      mobile: navigator.maxTouchPoints > 0 || Boolean(window.ManagedMediaSource),
      held: previous && old.held,
      // Kept across a retry of the same request, until the first picture.
      from: startAt ?? (old?.request === request ? old.from : null),
    };
    startAt = null;
    current = state;
    if (previous && choice.audio !== undefined && choice.audio !== old.session.selectedAudio) {
      state.language = old.session.audio.find((item) => item.id === choice.audio)?.language;
    }
    if (state.language && choice.audio === undefined) choice.language = state.language;
    const position =
      previous && !choice.restart
        ? choice.audio != null && !choice.recover && old.ready && !video.seeking
          ? video.currentTime
          : old.session.progress
        : undefined;
    const signal = state.controller.signal;
    if (old) release(old, true);
    // No late title hint or scheduled warm-up during foreground playback.
    leaveWarm(false);
    clearTimeout(cacheTimer);
    cacheCheck?.abort();
    if (!dialog.open) dialog.showModal();
    status.textContent = choice.repair
      ? 'Restoring this scene with H.264…'
      : choice.renew
        ? 'Reconnecting to the PC…'
        : state.bridge
          ? 'Retrying with FFmpeg…'
          : choice.trackerOnly
            ? 'Checking RuTracker matches…'
            : choice.recover
              ? 'Trying another source…'
              : !old && !$('preparedSource').hidden && $('filmDialog').open
                ? 'Checking the prepared copy…'
                : 'Checking sources…';
    $('playerBuffer').textContent = '';
    quality.value = request.quality;
    source.replaceChildren();
    const activeFilters = filterLabel(request);
    $('playerInfo').textContent = describe([
      request.preparing && 'Preparing',
      episodeLabel(request),
      isTorrent(state) ? 'Your torrent · Selected file' : activeFilters ? 'Filters · ' + activeFilters : 'Auto · 4K or 1080p preferred · 720p fallback',
    ]);
    controls(false, true);
    $('playerStop').focus();
    if (choice.renew) {
      state.reconnect = setTimeout(() => {
        if (!state.ready) fail(state, 'The PC did not reconnect. Check the connection and retry.');
      }, 45000);
    }
    try {
      const [shaka, caps] = await Promise.all([
        shakaLibrary(), capabilities(), cleanup, window.gmArchive?.ensureTitle?.(request.id),
      ]);
      signal.throwIfAborted();
      state.capabilities = caps;
      state.avc = caps.h264;
      const body = { ...request, capabilities: caps, request: state.id };
      if (!request.preparing && data.value !== 'original') body.streamMode = data.value;
      if (!state.mobile) body.split = true;
      if (request.type === 'series' && request.season > 0 && !request.preparing)
        body.prefetch = canPrefetch();
      state.opening = true;
      monitor(state);
      const session = await api(
        request.preparing ? 'prepare' : 'play',
        { ...body, ...choice, position, previous },
        signal,
      );
      state.opening = false;
      clearInterval(state.poll);
      if (signal.aborted) {
        if (!state.detachedPrepare) await api('stop', { session: session.session }).catch(() => {});
        return;
      }
      state.previous = null;
      if (request.preparing) {
        current = null;
        dialog.close();
        leavePreparation();
        preparing = { ...session, request: state.id, until: Date.now() + 4 * 3600000 };
        watchPreparation(preparing);
        if (!session.background)
          preparing.timer = setInterval(() => {
            api('heartbeat', { session: session.session }).catch((error) => {
              if (preparing?.session !== session.session) return;
              if (!optedIn()) leavePreparation();
              else if (error.status === 422) clearInterval(preparing.timer);
            });
          }, 12000);
        window.gmSettings.open();
        return;
      }
      if (session.key !== choice.key) state.bridge = state.manual = false;
      state.sources = session.sources || state.sources;
      state.session = Object.assign(session, { pending: Promise.resolve(), failures: 0, frames: [] });
      await attach(state, shaka);
    } catch (error) {
      // A lost HTTP reply can leave a fully opened session on the PC. Cancel
      // by this exact request ID only. A background Prepare owns its own lease.
      if (state.opening && !error.status && !signal.aborted &&
          !(request.preparing && request.background))
        cleanup = Promise.all([cleanup, api('cancel', { request: state.id }, AbortSignal.timeout(5000)).catch(() => {})]);
      state.opening = false;
      if (state !== current || signal.aborted) return;
      if (state.session) return recover(state, 'LOAD');
      if (error.sources) state.sources = error.sources;

      fail(state, error.message || 'Couldn’t reach the PC. Check the host and retry.');
      if (error.code === 'PLAYER_BUSY' && error.takeover) {
        offerHandoff(state, error, choice);
      } else if (error.restartRequired && error.restartKey) {
        source.value = error.restartKey;
        askTimeline(state, error);
      } else if (
        !isTorrent(state) && (!choice.key || choice.recover) &&
        [
          'EMPTY',
          'COOLING',
          'LIMIT',
          'PROVIDER',
          'METADATA',
          'FILE',
          'DELIVERY',
          'SLOW',
          'PROBE',
          'BELOW_FLOOR',
          'QUALITY',
          'CODEC',
          'AUDIO',
          'FILTER',
          'LOAD',
          'DECODE',
          'STALL',
        ].includes(error.code)
      ) {
        $('playerTracker').hidden = false;
      }
    }
  }

  function play(movie, custom = false, prepare = false, selection) {
    if (dialog.open) return;
    const saved = selection || recent.get(movie.id);
    const request = {
      id: movie.id,
      type: movie.type || 'movie',
      year: movie.year,
      ...(custom ? filters() : automaticFilters),
    };
    if (movie.type === 'series') {
      request.season = custom ? +season.value : (saved?.season ?? 1);
      request.episode = custom ? +episode.value : saved?.episode || 1;
    }
    if (window.GosterOffline?.blocks(request)) return;
    closeAlert();
    // Let the broker hand an existing lease to Play. A blocked attempt
    // must not abandon the currently running preparation or its heartbeat.
    leavePreparation(false);
    $('playerTitle').textContent = movie.title;
    if (prepare) {
      Object.assign(request, {
        preparing: true,
        background: movie.id.startsWith('torrent-') || $('prepareBackground').checked,
        resumeOnStartup: movie.id.startsWith('torrent-') ? selection?.resumeOnStartup === true : $('prepareResume').checked,
      });
      // Permission to reconnect on startup is for this one job only.
      if (!movie.id.startsWith('torrent-')) $('prepareResume').checked = false;
    }
    start(request);
  }

  async function alternatives(state) {
    const { signal } = state.controller;
    source.value = state.manual ? state.session.key : '';
    source.disabled = true;
    notice('Checking other sources…');
    try {
      const result = await api('discover', { ...state.request, capabilities: state.capabilities },
        AbortSignal.any([signal, AbortSignal.timeout(20000)]));
      if (signal.aborted || current !== state) return;
      const known = new Map(state.sources.map(item => [item.key, item]));
      for (const item of result.sources) if (!known.has(item.key)) known.set(item.key, item);
      const added = known.size - state.sources.length;
      state.sources = [...known.values()];
      state.discovered = added > 0;
      sourceList(state);
      notice(added ? 'More choices available in Source.' : 'No additional sources found. Try again later.');
    } catch {
      if (!signal.aborted && current === state) notice('Couldn’t check alternatives. Try again later.');
    } finally {
      if (!signal.aborted && current === state) {
        source.disabled = false;
        wake();
      }
    }
  }

  function chooseSource() {
    if (source.value === 'discover') return alternatives(current);
    const key = source.value || undefined;
    start(current.request, { key, manual: Boolean(key) });
  }
  function askTimeline(state, { restartKey: key, unverifiedResume, resumePosition }) {
    const label = state.sources.find((item) => item.key === key)?.label || 'This source';
    const savedAt =
      Number.isFinite(resumePosition) && resumePosition > 0 ? ' at ' + clock(resumePosition) : '';
    confirmation(true);
    status.textContent =
      label +
      ' · ' +
      (unverifiedResume
        ? 'This release is verified. Your older save' +
          savedAt +
          ' has no scene reference, so we can’t confirm the same scene.'
        : 'We couldn’t match your last scene. Your saved position' + savedAt + ' is safe.');
    $('playerRetry').hidden = $('playerKeep').hidden = $('playerApproximate').hidden = false;
    $('playerRetry').textContent = 'Start over';
    $('playerRetry').onclick = () => start(state.request, { key, restart: true });
    $('playerApproximate').onclick = () => start(state.request, { key, approximate: true });
    $('playerKeep').textContent = 'Keep my place';
    $('playerKeep').onclick = () => {
      confirmation(false);
      source.value = '';
      retry(state, 'Your position' + savedAt + ' is saved. Retry to check for a matching version.');
    };
    $('playerKeep').focus();
  }
  // Subtitles stored inside the file arrive a short window at a time, close
  // to the playback position, and are drawn by the browser's own captions.
  const cc = { item: null, loaded: new Set(), seen: new Set(), failures: 0, busy: false, wait: 0 };
  function clearCues() {
    cc.abort?.abort();
    cc.item = cc.abort = null;
    cc.busy = false;
    cc.failures = cc.wait = 0;
    cc.loaded.clear();
    cc.seen.clear();
    if (!cc.track) return;
    cc.track.mode = 'hidden';
    for (const cue of [...(cc.track.cues || [])]) cc.track.removeCue(cue);
    cc.track.mode = 'disabled';
  }
  async function feedCues() {
    const state = current;
    const item = cc.item;
    if (!item || cc.busy || !state?.ready || !state.session?.subtitles.includes(item) || Date.now() < cc.wait)
      return;
    const size = item.window;
    const at = video.currentTime;
    const first = Math.floor(at / size);
    // The window being watched, then the next one shortly before it starts.
    const n = [first, first + 1].find(
      (n) => !cc.loaded.has(n) && n * size < state.session.duration && (n === first || at >= n * size - 12),
    );
    if (n == null) return;
    cc.busy = true;
    const abort = (cc.abort = new AbortController());
    try {
      const response = await fetch(mediaURL(item.cues + n * size + '.json'), {
        signal: abort.signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Subtitles unavailable');
      const body = await response.json();
      if (cc.item !== item || abort.signal.aborted) return;
      for (const [start, end, text] of body.cues) {
        const key = start + '|' + end + '|' + text;
        if (cc.seen.has(key)) continue;
        cc.seen.add(key);
        const cue = new VTTCue(start, end, text);
        // Sit a little above the bottom edge, clear of the player controls.
        cue.line = -Math.max(3, text.split('\n').length + 1);
        cc.track.addCue(cue);
      }
      cc.loaded.add(n);
      cc.failures = 0;
    } catch (_) {
      if (cc.item !== item || abort.signal.aborted) return;
      if (++cc.failures >= 4) {
        captions.value = '';
        state.subtitle = '';
        clearCues();
        notice('These subtitles couldn’t load.');
        return;
      }
      cc.wait = Date.now() + 4000;
    } finally {
      if (cc.abort === abort) cc.busy = false;
    }
    feedCues();
  }
  async function chooseSubtitle() {
    const state = current;
    const url = captions.value;
    const item = state.session.subtitles.find((subtitle) => (subtitle.url || subtitle.cues) === url);
    state.player.selectTextTrack(null);
    clearCues();
    state.subtitle = item ? captions.selectedOptions[0].text : '';
    if (!item) return;
    if (item.cues) {
      cc.track ||= video.addTextTrack('subtitles', 'CC', 'und');
      cc.track.mode = 'showing';
      cc.item = item;
      feedCues();
      return;
    }
    try {
      item.track ||= await state.player.addTextTrackAsync(
        mediaURL(url),
        item.language || 'und',
        'subtitles',
        'text/vtt',
        '',
        item.label,
      );
      if (current === state && captions.value === url) state.player.selectTextTrack(item.track);
    } catch (_) {
      if (current !== state || captions.value !== url) return;
      captions.value = '';
      notice('These subtitles couldn’t load.');
    }
  }

  function skip(seconds) {
    if (current?.ready && !dialog.classList.contains('confirming')) {
      current.userSeek = true;
      video.currentTime = Math.max(0, Math.min(video.currentTime + seconds, +seek.max));
    }
  }

  function syncWhileOpen() {
    if (location.hostname !== '127.0.0.1') return;
    const request = crypto.randomUUID();
    let timer,
      pending,
      lastCaps,
      changed = true,
      enabled = false,
      closed = false;
    async function pulse() {
      if (closed || pending) return;
      clearTimeout(timer);
      pending = new AbortController();
      const { signal } = pending;
      try {
        if (!window.gmSynced) return;
        if (changed || !enabled) {
          changed = false;
          enabled = (await api('cache', null, signal)).downloadMode === 'saved';
          lastCaps = null;
        }
        if (!enabled || signal.aborted) return;
        if (!lastCaps || Date.now() - lastCaps.at > 60000)
          lastCaps = { at: Date.now(), value: await capabilities() };
        if (!signal.aborted) {
          const result = await api('sync-downloads', { request, capabilities: lastCaps.value }, signal);
          if (result.disabled) enabled = false;
        }
      } catch {
      } finally {
        pending = null;
        if (!closed) timer = setTimeout(pulse, changed || !window.gmSynced ? 1500 : enabled ? 6500 : 60000);
      }
    }
    window.addEventListener('gm-download-mode', () => {
      changed = true;
      pulse();
    });
    window.addEventListener('pagehide', () => {
      closed = true;
      clearTimeout(timer);
      pending?.abort();
      if (enabled) api('cancel', { request }).catch(() => {});
    });
    window.addEventListener('pageshow', () => {
      closed = false;
      changed = true;
      pulse();
    });
    timer = setTimeout(pulse, 1500);
  }

  function init(callback) {
    repaint = callback;
    initDataMode();
    display = initDisplay();
    syncWhileOpen();
    initAlerts();
    episodePreferences();
    nextButton.onclick = $('playerNext').onclick = () => playNext(current);
    previousButton.onclick = () => playPrevious(current);
    for (const field of [...Object.values(formats), $('playEnglish')])
      field.onchange = () => {
        summarizeFilters();
        if (detailMovie && $('filmDialog').open && !dialog.open) showPrepared(detailMovie);
      };
    warm.addEventListener('change', () => {
      if (detailMovie && $('filmDialog').open && !dialog.open) showPrepared(detailMovie);
    });
    // Play owns the source once the player is open, whatever closes next.
    $('filmDialog').addEventListener('close', () => leaveWarm(!dialog.open));
    window.addEventListener('pagehide', () => leaveWarm());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) leaveWarm();
    });
    $('playReset').onclick = () => {
      resetFilters();
      if (detailMovie && $('filmDialog').open && !dialog.open) showPrepared(detailMovie);
    };
    free = window.GosterTitleExtras?.freeButton(
      () => current && { ...current.request, title: $('playerTitle').textContent },
      'button secondary',
    );
    if (free) {
      free.hidden = true;
      $('playerTracker').before(free);
    }
    $('playerTracker').onclick = () => {
      if (!current || $('playerTracker').hidden || !dialog.open) return;
      start(current.request, { trackerOnly: true });
    };
    refresh();
    setInterval(() => {
      if (!document.hidden && !dialog.open) refresh();
    }, 30000);
    window.addEventListener('focus', () => {
      if (!dialog.open) refresh();
    });
    window.addEventListener('pagehide', (event) => {
      closeAlert();
      leavePreparation();
      for (const session of stopping) stopNow(session);
      stop(event);
      if (dialog.open) dialog.close();
    });
    const checkDetails = () => {
      if (detailMovie && $('filmDialog').open && !dialog.open && !document.hidden) showPrepared(detailMovie);
    };
    window.GosterOffline?.onChange(on => {
      if (on) leaveWarm(!dialog.open);
      if (current?.next) showNext(current, current.next);
    });
    $('pcSettingsDialog')?.addEventListener('close', checkDetails);
    document.addEventListener('visibilitychange', checkDetails);
    // After the player closes, show what is on the PC without looking again.
    dialog.addEventListener('close', () => {
      if (detailMovie && $('filmDialog').open && !document.hidden) showPrepared(detailMovie, false);
    });
    $('detailPlay').onclick = () => {
      if (detailMovie.type === 'series' && (!season.reportValidity() || !episode.reportValidity())) return;
      play(detailMovie, true);
    };
    $('prepareResume').onchange = () => {
      if ($('prepareResume').checked) $('prepareBackground').checked = true;
    };
    $('prepareBackground').onchange = () => {
      if (!$('prepareBackground').checked) $('prepareResume').checked = false;
    };
    $('detailPrepare').onclick = () => {
      if (detailMovie.type === 'series' && (!season.reportValidity() || !episode.reportValidity())) return;
      play(detailMovie, true, true);
    };
    season.oninput = episode.oninput = () => {
      editedEpisode = true;
      details(detailMovie, true);
    };
    dialog.addEventListener('close', stop);
    dialog.addEventListener('close', () => dialog.classList.remove('to-shot'));
    dialog.onpointermove = dialog.onfocusin = dialog.onkeydown = wake;
    dialog.addEventListener('keydown', (event) => {
      if (videoFullscreen(current)) return;
      if (event.target.tagName === 'SELECT' || event.altKey || event.ctrlKey || event.metaKey) return;
      // A note is being typed. Its letters and spaces are not player keys.
      if (event.target.matches('input[type="text"], textarea')) return;
      if ((event.code === 'Space' && event.target.tagName !== 'BUTTON') || event.key === 'k') {
        event.preventDefault();
        if (!event.repeat) toggle();
      }
      if (event.key === 'j' || event.key === 'l') skip(event.key === 'j' ? -10 : 10);
      if (
        !document.body.classList.contains('tv-mode') &&
        event.target.tagName !== 'INPUT' &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      )
        skip(event.key === 'ArrowLeft' ? -10 : 10);
    });
    $('playerToggle').onclick = toggle;
    video.onclick = (event) => {
      if (videoFullscreen(current)) return;
      if (event.pointerType === 'touch' && dialog.classList.contains('idle')) return wake();
      toggle();
    };
    $('playerBack').onclick = () => skip(-10);
    $('playerAhead').onclick = () => skip(10);
    seek.oninput = () => {
      $('playerTime').textContent = clock(+seek.value);
    };
    seek.onchange = () => {
      if (current) current.userSeek = true;
      video.currentTime = +seek.value;
    };
    $('playerVolume').oninput = (event) => {
      video.volume = +event.target.value;
      video.muted = false;
    };
    $('playerMute').onclick = () => {
      if (video.volume === 0) {
        video.volume = 0.5;
        video.muted = false;
      } else video.muted = !video.muted;
    };
    video.onvolumechange = () => {
      const silent = video.muted || !video.volume;
      $('playerMute')
        .querySelector('use')
        .setAttribute('href', silent ? '#i-mute' : '#i-volume');
      $('playerMute').setAttribute('aria-label', silent ? 'Unmute' : 'Mute');
      $('playerVolume').value = video.muted ? 0 : video.volume;
    };
    $('playerFullscreen').hidden =
      !document.fullscreenEnabled && typeof video.webkitEnterFullscreen !== 'function';
    $('playerFullscreen').onclick = toggleFullscreen;
    quality.onchange = () => {
      if ($('filmDialog').open && detailMovie?.id === current.request.id) {
        formats.quality.value = quality.value;
        summarizeFilters();
      }
      start({ ...current.request, quality: quality.value });
    };
    audio.onchange = () => start(current.request, { key: current.session.key, audio: +audio.value });
    captions.onchange = chooseSubtitle;
    source.onchange = chooseSource;
  }

  // Start a title at a moment saved in the shot notebook, through ordinary Play.
  let startAt = null;
  function playAt(movie, { season: s, episode: e, position }) {
    if (dialog.open || !Number.isFinite(position)) return;
    const request = { id: movie.id, type: movie.type || 'movie', year: movie.year, ...automaticFilters };
    if (request.type === 'series') Object.assign(request, { season: s, episode: e });
    if (window.GosterOffline?.blocks(request)) return;
    closeAlert();
    leavePreparation(false);
    $('playerTitle').textContent = movie.title;
    startAt = position;
    dialog.classList.add('to-shot');
    start(request);
  }
  window.GosterPlayback = {
    init,
    details,
    play,
    playEpisode(movie, selection) {
      if (movie.type !== 'series' || !Number.isSafeInteger(selection?.season) || selection.season < 0 ||
          !Number.isSafeInteger(selection.episode) || selection.episode < 1) return;
      play(movie, false, false, selection);
    },
    playAt,
    // The moment on screen, while a title is really playing.
    now() {
      const session = current?.session;
      if (!session?.session || !current.first || !dialog.open || !dialog.classList.contains('ready')) return null;
      return { session: session.session, position: Math.min(video.currentTime, session.duration) };
    },
    syncWatched(entries) {
      const changed = [...recent.keys()].some(id => rewatch(id, entries) !== rewatch(id, syncedTitles));
      syncedTitles = entries;
      if (changed) repaint?.();
    },
    changeShelf,
    shelfState,
    shelfBusy: id => changingShelf.has(id),
    finished: () => [...finished],
    recent: (state) => [...recent.keys()].filter(id => !state || shelfState(id, state[id]?.status) === 'visible'),
    fraction: (id) => recent.get(id).position / recent.get(id).duration,
    caption(id) {
      const item = recent.get(id);
      return item ? describe([episodeLabel(item), clock(item.position)]) : '';
    },
  };
})();
