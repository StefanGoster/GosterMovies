/* PC title details. External viewing options are checked only on request. */
(() => {
  'use strict';
  const node = (tag, label, className) => {
    const value = document.createElement(tag);
    value.className = className || '';
    if (label) value.textContent = label;
    if (tag === 'button') value.type = 'button';
    return value;
  };
  const key = (name) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const format = (movie) => (movie.type === 'series' ? 'Series' : 'Movie');
  const storeEra = (movie) => movie.type !== 'series' && movie.year >= 1990 && movie.year <= 2012;

  function freeButton(selection, style = 'catalog-page') {
    const button = node('button', 'Where to watch free', style + ' title-free');
    button.setAttribute('aria-haspopup', 'dialog');
    button.onclick = () => {
      const media = selection();
      if (media) freeOptions(media);
    };
    return button;
  }

  async function freeOptions({ id, title, season, episode }) {
    const dialog = node('dialog', '', 'dialog');
    dialog.id = 'freeOptions';
    dialog.setAttribute('aria-labelledby', 'freeHeading');
    const heading = node('h2', title + (season == null ? '' : ' · S' + season + ' E' + episode));
    heading.id = 'freeHeading';
    const back = node('button', '← Back', 'catalog-page');
    back.onclick = () => dialog.close();
    const header = node('header', '', 'catalog-heading');
    header.append(node('p', 'Free streaming', 'eyebrow'), back);
    const status = node('p', 'Checking providers in your region…', 'catalog-caption');
    status.setAttribute('role', 'status');
    const list = node('div', '', 'free-sites');
    dialog.append(header, heading, status, list);
    document.body.append(dialog);
    const controller = new AbortController();
    dialog.addEventListener(
      'close',
      () => {
        controller.abort();
        dialog.remove();
      },
      { once: true },
    );
    dialog.showModal();
    back.focus();
    const unsynced = 'Save this title to your library and let it sync to your PC, then try again.';
    if (!id) {
      status.textContent = unsynced;
      return;
    }
    try {
      const { options } = await window.gmApi(
        'free-options',
        { id, season, episode },
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      );
      if (!dialog.open) return;
      for (const item of options) {
        if (!item?.name || typeof item.url !== 'string' || typeof item.ads !== 'boolean') continue;
        let url;
        try {
          url = new URL(item.url);
        } catch {
          continue;
        }
        if (url.protocol !== 'https:' || url.username || url.password) continue;
        const link = node('a', '', 'catalog-page');
        link.href = url.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.append(node('strong', item.name), node('span', item.ads ? 'Free with ads ↗' : 'Free ↗'));
        list.append(link);
      }
      status.textContent = list.childElementCount
        ? 'Opens the provider’s website in a new tab. Each provider sets video quality and ads.'
        : 'No free options are listed in your region right now.';
    } catch (error) {
      if (dialog.open)
        status.textContent =
          error.code === 'IDENTITY' ? unsynced : 'Couldn’t check free streaming. Try again later.';
    }
  }

  // No external player document exists until the user chooses Watch trailer.
  // Keep controller focus in the host and remove the full frame on Back.
  function trailerPlayer() {
    const dialog = node('dialog', '', 'dialog');
    dialog.id = 'trailerDialog';
    dialog.setAttribute('aria-labelledby', 'trailerHeading');
    const header = node('header');
    const back = node('button', '← Back', 'catalog-page');
    back.id = 'trailerBack';
    back.onclick = () => dialog.close();
    const heading = node('h2');
    heading.id = 'trailerHeading';
    const external = node('a', 'Open on YouTube ↗', 'catalog-page');
    external.target = '_blank';
    external.rel = 'noopener noreferrer';
    header.append(back, heading, external);
    dialog.append(header);
    document.body.append(dialog);
    let frame;
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      frame?.remove();
      frame = null;
    });
    return (movie, id, signal) => {
      if (signal.aborted || dialog.open || !/^[\w-]{11}$/.test(id)) return;
      frame?.remove();
      heading.textContent = movie.title + ' · Trailer';
      external.href = 'https://www.youtube.com/watch?v=' + id;
      frame = node('iframe');
      frame.title = heading.textContent;
      frame.tabIndex = -1;
      frame.referrerPolicy = 'origin';
      frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
      dialog.append(frame);
      dialog.showModal();
      back.focus({ preventScroll: true });
      const close = () => dialog.close();
      signal.addEventListener('abort', close, { once: true });
      dialog.addEventListener('close', () => signal.removeEventListener('abort', close), { once: true });
    };
  }

  function mount({ preview, posterURL, getState }) {
    const watchTrailer = trailerPlayer();
    const panel = node('dialog', '', 'dialog');
    panel.id = 'castFilms';
    panel.setAttribute('aria-labelledby', 'castFilmsHeading');
    const name = node('h2');
    name.id = 'castFilmsHeading';
    const close = node('button', 'Close', 'catalog-page');
    close.onclick = () => panel.close();
    const row = node('div', '', 'catalog-heading');
    row.append(name, close);
    const caption = node('p', '', 'catalog-caption');
    caption.setAttribute('role', 'status');
    const results = node('div', '', 'cast-result-grid');
    const next = node('button', 'More credits', 'catalog-page');
    panel.append(row, caption, results, next);
    document.body.append(panel);
    let credits;
    panel.addEventListener('close', () => {
      if (!panel.open) credits?.abort();
    });

    function card(movie, select) {
      const button = node('button', '', 'catalog-card');
      const image = node('img');
      image.alt = '';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.src = posterURL(movie);
      image.onerror = () => image.classList.add('catalog-unavailable');
      button.append(image, node('strong', movie.title), node('span', movie.year + ' · ' + format(movie)));
      button.onclick = () => select(movie);
      return button;
    }

    function filmography(actor, selected, openStore) {
      credits?.abort();
      credits = new AbortController();
      const { signal } = credits;
      const seen = new Set([selected.id]);
      name.textContent = actor;
      results.replaceChildren();
      function append(movie) {
        movie = window.GosterCatalog.match(movie) || movie;
        if (seen.has(movie.id) || (openStore && !storeEra(movie))) return;
        seen.add(movie.id);
        results.append(
          card(movie, (title) => {
            panel.close();
            (openStore || preview)(title);
          }),
        );
      }
      window.FILM_CATALOG.movies
        .filter((movie) => movie.cast?.some((member) => key(member) === key(actor)))
        .sort((a, b) => b.year - a.year)
        .forEach(append);
      next.hidden = true;
      panel.showModal();
      async function load(page) {
        const start = results.childElementCount;
        next.disabled = true;
        caption.textContent = 'Checking cast credits on Cinemeta…';
        try {
          const data = await window.gmApi(
            'search',
            { actor, page, type: openStore ? 'movie' : 'all' },
            signal,
          );
          if (signal.aborted) return;
          data.items.forEach(append);
          const count = results.childElementCount;
          caption.textContent =
            (count ? 'Selected credits · Library and Cinemeta' : 'No other matching credits found yet.') +
            (openStore ? ' · Movies from 1990–2012' : '') +
            (data.partial ? ' · Some results unavailable' : '');
          next.textContent = 'More credits';
          next.hidden = data.nextPage == null;
          next.onclick = () => load(data.nextPage);
          if (page > 0) (results.children[start] || (!next.hidden ? next : close)).focus();
        } catch {
          if (signal.aborted) return;
          caption.textContent = 'Online credits unavailable. Showing library matches.';
          next.textContent = 'Retry';
          next.hidden = false;
          next.onclick = () => load(page);
        } finally {
          if (!signal.aborted) next.disabled = false;
        }
      }
      load(0);
    }

    const controllers = new WeakMap();
    function show(movie, dialog, openStore) {
      controllers.get(dialog)?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      controllers.set(dialog, controller);
      dialog.addEventListener(
        'close',
        () => {
          if (!dialog.open) controller.abort();
        },
        { signal },
      );
      dialog.querySelectorAll('.title-extras,.title-related').forEach((el) => el.remove());
      const extras = node('div', '', 'title-extras');
      const trailer = node('a', 'Find trailer ↗', 'catalog-page title-trailer');
      trailer.href =
        'https://www.youtube.com/results?search_query=' +
        encodeURIComponent(movie.title + ' ' + movie.year + ' ' + format(movie) + ' official trailer');
      trailer.target = '_blank';
      trailer.rel = 'noopener noreferrer';
      trailer.title = 'Search YouTube for this trailer';
      const actors = node('div', '', 'title-cast');
      actors.setAttribute('aria-label', 'Browse titles by cast');
      const cast = new Set();
      function addCast(names) {
        for (const member of names || []) {
          if (cast.has(key(member)) || cast.size >= 8) continue;
          cast.add(key(member));
          const actor = node('button', member, 'actor-credit');
          actor.title = 'More with ' + member;
          actor.onclick = () => filmography(member, movie, openStore);
          actors.append(actor);
        }
      }
      addCast(movie.cast);
      const free = freeButton(() => {
        const season = dialog.querySelector('#playSeason');
        const episode = dialog.querySelector('#playEpisode');
        if (movie.type !== 'series' || !season || !episode) return movie;
        if (!season.reportValidity() || !episode.reportValidity()) return;
        return { ...movie, season: season.valueAsNumber, episode: episode.valueAsNumber };
      });
      extras.append(trailer, free, actors);
      const actions = dialog.querySelector('.detail-links,.store-detail-actions,.catalog-actions');
      actions.before(extras);
      function recommendations(anchor) {
        const items = openStore ? window.FILM_CATALOG.movies.filter(storeEra) : window.FILM_CATALOG.movies;
        const related = window.GosterDiscovery.related(
          anchor,
          items,
          getState(),
          window.GOSTER_DISCOVERY_DATA,
        );
        if (!related.length) return;
        const section = node('section', '', 'title-related');
        const list = node('div', '', 'catalog-rail');
        for (const title of related) list.append(card(title, openStore || preview));
        section.append(node('h3', 'Similar vibe'), list);
        (dialog.querySelector('#detailRecognition,.store-detail-status') || actions).after(section);
      }
      if (movie.category) recommendations(movie);
      const imdbId = window.GosterCatalog.imdbId(movie);
      if (!imdbId) return;
      const timer = setTimeout(async () => {
        try {
          const data = await window.gmApi(
            'search',
            { type: movie.type || 'movie', imdbId, trailer: true },
            signal,
          );
          if (signal.aborted || data.item.imdbId !== imdbId) return;
          addCast(data.item.cast);
          const synopsis = dialog.querySelector('#detailDescription');
          if (synopsis && !synopsis.textContent && data.item.description) {
            synopsis.textContent = data.item.description;
            // Keep the verified details if this preview is later saved.
            if (movie.custom && !window.FILM_CATALOG.movies.includes(movie)) {
              movie.description = data.item.description;
              movie.cast = data.item.cast || [];
            }
          }
          if (typeof data.trailer === 'string' && /^[\w-]{11}$/.test(data.trailer)) {
            trailer.href = 'https://www.youtube.com/watch?v=' + data.trailer;
            trailer.textContent = 'Watch trailer';
            trailer.title = 'Watch the YouTube trailer in GosterMovies';
            trailer.onclick = (event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              watchTrailer(movie, data.trailer, signal);
            };
          }
          // Newly discovered cases may have only a title and year until
          // their detail response supplies enough context to match a theme.
          if (!movie.category) recommendations(window.GosterCatalog.validate(data.item));
        } catch {
          /* Keep the clearly labelled search fallback and local cast. */
        }
      }, 180);
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    }
    return { show, filmography };
  }
  window.GosterTitleExtras = { mount, freeButton };
})();
