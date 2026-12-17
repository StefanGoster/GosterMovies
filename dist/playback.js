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
  const season = $('playSeason'),
    episode = $('playEpisode');
  const clock = (time) => {
    const s = Math.max(0, Math.floor(time || 0));
    const pad = (n) => String(n).padStart(2, '0');
    const m = Math.floor(s / 60) % 60;
    return (s >= 3600 ? Math.floor(s / 3600) + ':' + pad(m) : m) + ':' + pad(s % 60);
  };
  const episodeLabel = (item) => (item.season != null ? 'S' + item.season + ' E' + item.episode : '');
  const describe = (parts) => parts.filter(Boolean).join(' · ');
  const sameEpisode = (a, b) => a.season == null || (a.season === b.season && a.episode === b.episode);
  const recent = new Map();
  let repaint, detailMovie, editedEpisode, library, current, hideTimer;
  let cleanup = Promise.resolve();

  async function refresh() {
    try {
      const { items } = await api('progress');
      if (dialog.open) return;
      const before = JSON.stringify([...recent.values()]);
      recent.clear();
      for (const item of items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))) {
        if (item.position > 0 && item.duration > item.position && !recent.has(item.id))
          recent.set(item.id, item);
      }
      if (before !== JSON.stringify([...recent.values()])) repaint();
    } catch (_) {
      /* Browsing remains available if the PC goes offline. */
    }
  }

  function details(movie, refreshOnly = false) {
    const series = movie.type === 'series';
    $('detailPrepare').textContent = series ? 'Prepare episode' : 'Prepare movie';
    const saved = recent.get(movie.id);
    if (!refreshOnly) editedEpisode = false;
    if (!editedEpisode) {
      detailMovie = movie;
      season.value = saved?.season ?? 1;
      episode.value = saved?.episode || 1;
      season.parentElement.hidden = episode.parentElement.hidden = !series;
      $('detailPlayback').hidden = false;
      $('detailPrimewire').classList.replace('primary', 'secondary');
    }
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
    const caps = {
      hdr: matchMedia('(dynamic-range: high)').matches,
      uhd: false,
      mbps: local ? null : navigator.connection?.downlink || null,
    };
    const codecs = {
      h264: 'avc1.640033',
      hevc: 'hvc1.1.6.L153.B0',
      hevc10: 'hvc1.2.4.L153.B0',
      av1: 'av01.0.13M.08',
      vp9: 'vp09.00.51.08',
    };
    const uhd = await Promise.all(
      Object.entries(codecs).map(async ([name, codec]) => {
        const contentType = 'video/mp4; codecs="' + codec + '"';
        caps[name] = Boolean(
          window.MediaSource?.isTypeSupported(contentType) || video.canPlayType(contentType),
        );
        if (!caps[name] || !navigator.mediaCapabilities?.decodingInfo) return false;
        try {
          const info = await navigator.mediaCapabilities.decodingInfo({
            type: 'media-source',
            video: { contentType, width: 3840, height: 2160, bitrate: 45000000, framerate: 24 },
          });
          return info.supported && info.smooth;
        } catch (_) {
          return false;
        }
      }),
    );
    caps.uhdCodecs = Object.keys(codecs).filter((_, i) => uhd[i]);
    caps.uhd = caps.uhdCodecs.length > 0;
    return caps;
  }

  function dimensions(width, height) {
    if ((width >= 3840 && height >= 1440) || (width >= 2880 && height >= 2160)) return '4k';
    if ((width >= 1920 && height >= 720) || (width >= 1440 && height >= 1080)) return '1080p';
    return null;
  }

  function notice(message) {
    $('playerNotice').textContent = message;
    $('playerNotice').hidden = !message;
  }

  function controls(ready, busy = false) {
    confirmation(false);
    dialog.classList.toggle('buffering', busy);
    dialog.classList.toggle('ready', ready);
    dialog.querySelector('.player-transport').hidden = dialog.querySelector('.player-timeline').hidden =
      !ready;
    audio.parentElement.hidden = !ready || !audio.length;
    captions.parentElement.hidden = !ready || captions.length < 2;
    source.parentElement.hidden = !source.length;
    source.disabled = quality.disabled = busy;
    $('playerResolution').hidden = !ready;
    if (busy) {
      $('playerRetry').hidden = $('playerKeep').hidden = true;
      notice('');
    }
    wake();
  }

  function confirmation(visible) {
    $('playerApproximate').hidden = true;
    dialog.classList.toggle('confirming', visible);
    dialog.querySelector('.player-controls').inert = visible;
  }

  function wake() {
    clearTimeout(hideTimer);
    dialog.classList.remove('idle');
    if (!dialog.open || video.paused || status.textContent) return;
    hideTimer = setTimeout(() => {
      if (!video.paused && !status.textContent && !dialog.querySelector('select:focus'))
        dialog.classList.add('idle');
    }, 3700);
  }

  function sourceList(state) {
    source.replaceChildren();
    if (!state.sources.length) return;
    source.add(new Option('Automatic', ''));
    const active = state.session;
    for (const item of state.sources) {
      const selected = active?.key === item.key;
      const stamp = selected ? active.checkedAt : item.checkedAt;
      const when = stamp && new Date(stamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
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
      source.add(new Option(name, item.key));
    }
    source.value = active?.key || '';
    source.title = source.selectedOptions[0]?.text || '';
    source.parentElement.hidden = source.length < 2;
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
    wake();
  }

  function secondsAhead() {
    for (let i = 0; i < video.buffered.length; i++)
      if (video.currentTime >= video.buffered.start(i) && video.currentTime <= video.buffered.end(i))
        return Math.max(0, video.buffered.end(i) - video.currentTime);
    return 0;
  }
  function report(state, event, code) {
    if (state !== current || !state.session) return;
    const q = video.getVideoPlaybackQuality();
    const payload = {
      session: state.session.session,
      event,
      code,
      frames: q.totalVideoFrames,
      dropped: q.droppedVideoFrames,
      startMs: Math.round(performance.now() - state.started),
      buffer: secondsAhead(),
    };
    return api('event', payload).catch(() => {});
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
  function leavePreparation() {
    if (!preparing) return;
    clearInterval(preparing.timer);
    if (!preparing.background) api('cancel', { request: preparing.request }).catch(() => {});
    preparing = null;
  }
  function monitor(state) {
    let polling = false;
    state.poll = setInterval(async () => {
      if (polling || current !== state || state.session) return;
      polling = true;
      try {
        const task = await api('activity', null, state.controller.signal);
        if (current === state && !state.session && task.stage)
          status.textContent =
            (task.n ? 'Source ' + task.n + ' of ' + task.limit + ' · ' : '') + task.stage + '…';
      } catch {
      } finally {
        polling = false;
      }
    }, 800);
  }
  // Serialize saves per session so each revision acknowledges a single playhead update.
  function beat(session) {
    session.pending = session.pending
      .then(async () => {
        const body = { session: session.session };
        const position = session.progress;
        if (position > 0 && position !== session.saved && !session.conflict) {
          Object.assign(body, { position, revision: session.revision, frames: session.frames });
        }
        const result = await api('heartbeat', body);
        if (current?.session === session && current.ready) {
          const t = result.buffer;
          $('playerBuffer').textContent = describe([
            Math.floor(secondsAhead()) + 's buffered',
            t?.cacheable ? Math.floor(t.bytes / 1e6) + ' MB cached' : '',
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
        if (error.status === 409 || /revision|conflict|newer/i.test(error.message)) {
          session.conflict = true;
          notice('Another device has newer progress. Your position here won’t replace it.');
        } else if (++session.failures >= 2) {
          if (current.renewed) recover(current, 'The playback session expired.');
          else
            start(
              current.request,
              { key: session.key, audio: session.selectedAudio, exclude: current.exclude },
              true,
            );
        } else notice('Connection interrupted. Retrying…');
      });
    return session.pending;
  }

  function release(state, replacing = false, leaving = false) {
    clearTimeout(state.timeout);
    clearInterval(state.poll);
    state.controller.abort();
    const session = state.session;
    if (!session) {
      if (state.opening)
        cleanup = Promise.all([cleanup, api('cancel', { request: state.id }).catch(() => {})]);
      return cleanup;
    }
    clearInterval(session.timer);
    clearInterval(session.watchdog);
    if (state.ready && !video.paused && !video.ended) captureProgress(session);
    video.pause();
    const player = state.player;
    // Submit the final keepalive before page teardown. A subsequent .then may never run.
    const final = { session: session.session };
    if (session.progress && !session.conflict)
      Object.assign(final, {
        position: session.progress,
        revision: session.revision,
        frames: session.frames,
      });
    cleanup = Promise.all([
      player?.destroy().catch(() => {}),
      (leaving
        ? api('stop', final)
        : beat(session).then(() => (replacing ? null : api('stop', { session: session.session })))
      ).catch(() => {}),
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

  function fail(state, message) {
    if (state !== current) return;
    release(state);
    state.session = null;
    state.ready = false;
    sourceList(state);
    status.textContent = message;
    controls(false);
    $('playerKeep').hidden = true;
    $('playerRetry').textContent = 'Try again';
    $('playerRetry').hidden = false;
    $('playerRetry').onclick = () => start(state.request);
    $('playerRetry').focus();
  }

  function recover(state, message) {
    if (state !== current || !state.session) return;
    if (state.recovering) return;
    state.recovering = true;
    const code = /stall/i.test(message)
      ? 'STALL'
      : /decode|browser/i.test(message)
        ? 'DECODE'
        : /quality/i.test(message)
          ? 'QUALITY'
          : 'LOAD';
    const event = report(state, 'failure', code);
    state.session.pending = Promise.all([state.session.pending, event]);
    if (state.session.remaining <= 0 && !state.sustained) return fail(state, message);
    if (state.session.transport === 'native' && !state.bridge) {
      return start(state.request, {
        key: state.session.key,
        audio: state.session.selectedAudio,
        bridge: true,
        recover: true,
        exclude: state.exclude,
      });
    }
    const exclude = [...state.exclude, state.session.key];

    const remaining = state.sources.filter((item) => !item.manual && !exclude.includes(item.key));
    if (!remaining.length) return fail(state, message);
    start(state.request, { exclude, recover: true });
  }

  // A seek or a paused video never creates progress. Record only time actually played.
  function captureProgress(session) {
    if (video.seeking || video.readyState < 2) return;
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

  function track(state) {
    const session = state.session;
    const on = (name, fn) => video.addEventListener(name, fn, { signal: state.controller.signal });
    const check = () => {
      if (!video.videoWidth) return;
      const actual = dimensions(video.videoWidth, video.videoHeight);
      if (
        !actual ||
        actual !== dimensions(session.width, session.height) ||
        (state.request.quality !== 'auto' && state.request.quality !== actual)
      ) {
        recover(state, 'The decoded video doesn’t meet your quality setting.');
      }
    };
    on('loadedmetadata', check);
    on('resize', check);
    on('timeupdate', () => {
      timeline();
      if (!video.paused) {
        captureProgress(session);
        if (session.progress && !state.first) {
          state.first = performance.now();
          report(state, 'first');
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
    on('seeking', () => {
      session.frames = [];
      session.lastCapture = undefined;
      report(state, 'seek');
    });
    on('waiting', () => {
      if (video.paused) return;
      if (state.first && !video.seeking) report(state, 'stall');
      status.textContent = 'Buffering…';
      clearTimeout(state.timeout);
      state.timeout = setTimeout(() => recover(state, 'The stream stalled. Choose another source.'), 25000);
    });
    on('playing', () => {
      clearTimeout(state.timeout);
      status.textContent = '';
      syncToggle();
    });
    on('pause', () => {
      syncToggle();
      if (state.ready && !video.ended) {
        captureProgress(session);
        clearTimeout(state.timeout);
        state.timeout = setTimeout(
          () => fail(state, 'Paused for five minutes. Start again to resume.'),
          300000,
        );
      }
      if (!video.ended && session.progress) beat(session);
    });
    on('ended', () => {
      if (session.progress) session.progress = session.duration;
      stop();
      dialog.close();
    });
    on('error', () => recover(state, 'This browser couldn’t play that source.'));
    // MSE can lose the playback clock while reporting a full buffer and no
    // waiting event. Do not restart on a deliberate pause or a hidden tab.
    let tick = performance.now(),
      lastFrame = -1;
    session.watchdog = setInterval(() => {
      const now = performance.now();
      const frames = video.getVideoPlaybackQuality().totalVideoFrames;
      if (!state.ready || video.paused || video.ended || document.hidden || frames !== lastFrame) {
        tick = now;
        lastFrame = frames;
      } else if (now - tick > 16000 && now - state.started > 20000) {
        recover(state, secondsAhead() > 4 ? 'The browser decoder stopped.' : 'The stream stalled.');
      }
    }, 1500);
    session.timer = setInterval(() => {
      if (!session.sending) {
        session.sending = true;
        beat(session).finally(() => {
          session.sending = false;
        });
      }
    }, 6000);
  }

  async function toggle() {
    const state = current;
    if (!state?.ready || dialog.classList.contains('confirming')) return;
    if (!video.paused) return video.pause();
    try {
      await video.play();
    } catch (error) {
      if (current !== state || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        clearTimeout(state.timeout);
        state.timeout = setTimeout(
          () => fail(state, 'The player timed out. Press Try again to reconnect.'),
          120000,
        );
        status.textContent = 'Press Play to start.';
        $('playerToggle').focus();
      } else recover(state, 'The video couldn’t start. Try another source.');
    }
  }

  async function attach(state, shaka) {
    const session = state.session;
    const player = (state.player = new shaka.Player());
    const check = () => state.controller.signal.throwIfAborted();
    player.addEventListener('error', (event) => {
      if (state === current && event.detail.severity === shaka.util.Error.Severity.CRITICAL) {
        recover(state, 'Playback failed. Choose another source.');
      }
    });
    status.textContent = 'Buffering…';
    state.timeout = setTimeout(() => recover(state, 'The stream didn’t start in time.'), 35000);
    const retryParameters = { maxAttempts: 2, timeout: 18000, stallTimeout: 9000 };
    player.configure({
      abr: { enabled: false },
      restrictions: { minWidth: session.width, minHeight: session.height },
      streaming: {
        bufferingGoal: 16,
        rebufferingGoal: 2,
        bufferBehind: 8,
        processSrcEqualMetadata: false,
        retryParameters,
      },
      manifest: { retryParameters },
    });
    await player.attach(video, false);
    check();
    track(state);
    await player.load(mediaURL(session.url), session.position || 0, session.mime);
    check();
    report(state, 'loaded');
    sourceList(state);
    const options = session.audio.map(
      (item, i) => new Option(item.label || item.language || 'Track ' + (i + 1), item.id),
    );
    audio.replaceChildren(...options);
    audio.value = session.selectedAudio;
    audio.disabled = audio.length < 2;
    captions.replaceChildren(new Option('Off', ''));
    for (const item of session.subtitles || [])
      captions.add(new Option(item.label || item.language, item.url));
    seek.max = session.duration;
    $('playerDuration').textContent = clock(session.duration);
    $('playerInfo').textContent = describe([
      episodeLabel(state.request),
      session.videoCodec?.toUpperCase(),
      session.cut,
    ]);
    $('playerResolution').textContent = dimensions(session.width, session.height) === '4k' ? '4K' : '1080p';
    state.ready = true;
    controls(true);
    timeline();
    $('playerToggle').focus();
    await toggle();
  }

  async function start(request, choice = {}, renewed = false) {
    const old = current;
    const previous = old?.session?.session;
    if (previous && old.bridge && old.session.key === choice.key) choice.bridge = true;
    const state = {
      id: Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
      started: performance.now(),
      request,
      controller: new AbortController(),
      sources: old?.sources || [],
      exclude: choice.exclude || [],
      bridge: choice.bridge,
      language: old?.language,
      renewed: renewed || old?.renewed,
    };
    current = state;
    if (previous && !renewed && choice.audio !== undefined && choice.audio !== old.session.selectedAudio) {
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
    if (!dialog.open) dialog.showModal();
    status.textContent = state.bridge
      ? 'Retrying with FFmpeg…'
      : state.exclude.length
        ? 'Trying another source…'
        : 'Checking sources…';
    $('playerBuffer').textContent = '';
    quality.value = request.quality;
    source.replaceChildren();
    $('playerInfo').textContent = describe([
      episodeLabel(request),
      request.quality === 'auto' ? 'Auto · 1080p or better' : request.quality.toUpperCase(),
    ]);
    controls(false, true);
    $('playerStop').focus();
    try {
      const [shaka, caps] = await Promise.all([shakaLibrary(), capabilities(), cleanup]);
      signal.throwIfAborted();
      const body = { ...request, capabilities: caps, request: state.id };
      state.opening = true;
      monitor(state);
      const session = await api(
        choice.preparing ? 'prepare' : 'play',
        { ...body, ...choice, position, previous },
        signal,
      );
      state.opening = false;
      clearInterval(state.poll);
      if (signal.aborted) return api('stop', { session: session.session }).catch(() => {});
      if (choice.preparing) {
        current = null;
        dialog.close();
        leavePreparation();
        preparing = { ...session, request: state.id };
        if (!session.background)
          preparing.timer = setInterval(() => {
            api('heartbeat', { session: session.session }).catch(() => {
              if (preparing?.session === session.session) leavePreparation();
            });
          }, 12000);
        window.gmSettings.open();
        return;
      }
      state.exclude = session.excluded || [];
      state.sources = session.sources || state.sources;
      state.session = Object.assign(session, { pending: Promise.resolve(), failures: 0, frames: [] });
      await attach(state, shaka);
    } catch (error) {
      state.opening = false;
      if (previous && !state.session) api('stop', { session: previous }).catch(() => {});
      if (state !== current || signal.aborted) return;
      if (state.session) return recover(state, 'The player could not load this source. Try another.');
      if (error.sources) state.sources = error.sources;

      fail(state, error.message || 'Couldn’t reach the PC. Check the host and retry.');
      if (error.restartRequired && error.restartKey) {
        source.value = error.restartKey;
        askTimeline(state, error.restartKey);
      }
    }
  }

  function play(movie, custom = false, prepare = false) {
    if (dialog.open) return;
    const saved = recent.get(movie.id);
    const request = {
      id: movie.id,
      type: movie.type || 'movie',
      year: movie.year,
      quality: custom ? $('playQuality').value : 'auto',
    };
    if (movie.type === 'series') {
      request.season = custom ? +season.value : (saved?.season ?? 1);
      request.episode = custom ? +episode.value : saved?.episode || 1;
    }
    $('playerTitle').textContent = movie.title;
    start(request, prepare ? { preparing: true, background: $('prepareBackground').checked } : {});
  }

  function chooseSource() {
    const key = source.value || undefined;
    start(current.request, { key });
  }
  function askTimeline(state, key) {
    const label = state.sources.find((item) => item.key === key)?.label || 'This source';
    confirmation(true);
    status.textContent = label + ' · We couldn’t match your last scene. Your saved position is safe.';
    $('playerRetry').hidden = $('playerKeep').hidden = $('playerApproximate').hidden = false;
    $('playerRetry').textContent = 'Start over';
    $('playerRetry').onclick = () => start(state.request, { key, restart: true });
    $('playerApproximate').onclick = () => start(state.request, { key, approximate: true });
    $('playerKeep').textContent = 'Keep my place';
    $('playerKeep').onclick = () => {
      confirmation(false);
      $('playerRetry').hidden = $('playerKeep').hidden = true;
      status.textContent = 'Choose another source or close the player.';
      source.value = '';
      source.focus();
    };
    $('playerKeep').focus();
  }
  async function chooseSubtitle() {
    const state = current;
    const url = captions.value;
    const item = state.session.subtitles.find((subtitle) => subtitle.url === url);
    state.player.selectTextTrack(null);
    if (!item) return;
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
      video.currentTime = Math.max(0, Math.min(video.currentTime + seconds, +seek.max));
    }
  }

  function init(callback) {
    repaint = callback;
    refresh();
    window.addEventListener('focus', () => {
      if (!dialog.open) refresh();
    });
    window.addEventListener('pagehide', (event) => {
      leavePreparation();
      stop(event);
      if (dialog.open) dialog.close();
    });
    $('detailPlay').onclick = () => {
      if (detailMovie.type === 'series' && (!season.reportValidity() || !episode.reportValidity())) return;
      play(detailMovie, true);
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
    dialog.onpointermove = dialog.onfocusin = dialog.onkeydown = wake;
    dialog.addEventListener('keydown', (event) => {
      if (event.target.tagName === 'SELECT' || event.altKey || event.ctrlKey || event.metaKey) return;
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
    video.onclick = $('playerToggle').onclick = toggle;
    $('playerBack').onclick = () => skip(-10);
    $('playerAhead').onclick = () => skip(10);
    seek.oninput = () => {
      $('playerTime').textContent = clock(+seek.value);
    };
    seek.onchange = () => {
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
    $('playerFullscreen').hidden = !document.fullscreenEnabled;
    $('playerFullscreen').onclick = async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch (_) {
        notice('Full screen is unavailable.');
      }
    };
    quality.onchange = () => start({ ...current.request, quality: quality.value });
    audio.onchange = () => start(current.request, { key: current.session.key, audio: +audio.value });
    captions.onchange = chooseSubtitle;
    source.onchange = chooseSource;
  }

  window.GosterPlayback = {
    init,
    details,
    play,
    recent: () => [...recent.keys()],
    fraction: (id) => recent.get(id).position / recent.get(id).duration,
    caption(id) {
      const item = recent.get(id);
      return item ? describe([episodeLabel(item), clock(item.position)]) : '';
    },
  };
})();
