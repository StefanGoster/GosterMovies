/* PC-only title search. The local collection renders synchronously as before.
 * Only the query, format and page, or one IMDb ID and format, go to search. */
(() => {
  'use strict';
  const node = (tag, text, name) => {
    const el = document.createElement(tag);
    if (name) el.className = name;
    if (text) el.textContent = text;
    if (tag === 'button') el.type = 'button';
    return el;
  };
  const facts = (title) => title.year + ' · ' + (title.type === 'series' ? 'TV series' : 'Movie');

  function mount({ openFilm, posterURL, save, getState }) {
    const extras = window.GosterTitleExtras?.mount({ preview, poster, getState });
    const collection = document.getElementById('collection');
    const panel = node('section');
    panel.id = 'catalogDiscovery';
    panel.hidden = true;
    panel.dataset.tvGroup = 'catalog';
    const heading = node('h2', 'Beyond your library');
    const caption = node('p', '', 'catalog-caption');
    caption.setAttribute('role', 'status');
    const headingRow = node('div', '', 'catalog-heading');
    const more = node('button', 'More titles', 'catalog-page');
    const back = node('button', 'Previous', 'catalog-page');
    const controls = node('div');
    const byCast = node('button', 'Search by actor', 'catalog-page');
    byCast.hidden = !extras;
    byCast.onclick = () => extras.filmography(query, {});
    controls.append(byCast, back, more);
    headingRow.append(heading, controls);
    const rail = node('div', '', 'catalog-rail');
    panel.append(headingRow, caption, rail);
    collection.before(panel);

    const dialog = node('dialog', '', 'dialog');
    dialog.id = 'catalogPreview';
    dialog.setAttribute('aria-labelledby', 'catalogTitle');
    const close = node('button', 'Close', 'catalog-page');
    close.dataset.close = '';
    const name = node('h2');
    name.id = 'catalogTitle';
    const meta = node('p', '', 'catalog-caption');
    const description = node('p');
    description.setAttribute('role', 'status');
    const cast = node('p', '', 'catalog-caption');
    const home = node('button', 'Take home', 'catalog-page');
    home.id = 'catalogTakeHome';
    const inspo = node('button', 'Save for Inspo', 'catalog-page');
    inspo.id = 'catalogInspo';
    const actions = node('div', '', 'catalog-actions');
    actions.append(home, inspo);
    const credit = node('p', 'Cinemeta · Availability is checked on Play or Prepare.', 'catalog-caption');
    const cover = node('div');
    const copy = node('div', '', 'catalog-copy');
    copy.append(meta, name, description, cast, actions, credit);
    const details = node('div', '', 'catalog-details');
    details.append(cover, copy);
    dialog.append(close, details);
    document.body.append(dialog);

    let timer, resultRequest, detailRequest, current, key, query, type, page;
    function poster(title, lazy = false) {
      const image = node('img');
      if (lazy) image.loading = 'lazy';
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      image.src = posterURL(title);
      image.addEventListener('error', () => {
        if (window.GosterArtwork?.retryCached?.(image, title)) return;
        const fallback = node('div', title.title, 'catalog-print');
        fallback.setAttribute('aria-hidden', 'true');
        image.replaceWith(fallback);
      });
      return image;
    }
    function cancelPreview() {
      detailRequest?.abort();
      detailRequest = current = null;
    }
    dialog.addEventListener('close', () => {
      if (!dialog.open) cancelPreview();
    });
    async function preview(title) {
      const existing = window.GosterCatalog.match(title);
      if (existing) {
        if (dialog.open) dialog.close();
        return openFilm(existing.id);
      }
      cancelPreview();
      const { signal } = (detailRequest = new AbortController());
      home.disabled = inspo.disabled = true;
      name.textContent = title.title;
      meta.textContent = facts(title);
      description.textContent = 'Loading title details…';
      cast.textContent = '';
      cover.replaceChildren(poster(title));
      dialog.querySelectorAll('.title-extras,.title-related').forEach((el) => el.remove());
      if (!dialog.open) dialog.showModal();
      else close.focus();
      try {
        const { item } = await window.gmApi('search', { imdbId: title.imdbId, type: title.type }, signal);
        if (signal.aborted || !dialog.open) return;
        current = window.GosterCatalog.match(item) || window.GosterCatalog.validate(item);
        name.textContent = current.title;
        meta.textContent = [facts(current), ...(current.genres || []).slice(0, 3)].join(' · ');
        description.textContent = current.description || 'No synopsis available.';
        if (extras) extras.show(current, dialog);
        else cast.textContent = (current.cast || []).slice(0, 5).join(', ');
        home.disabled = inspo.disabled = false;
      } catch (error) {
        if (!signal.aborted) description.textContent = error.message || 'Could not verify this title.';
      }
    }
    async function add(inspiration) {
      if (!current || home.disabled) return;
      const request = detailRequest;
      home.disabled = inspo.disabled = true;
      const result = await save(current, inspiration);
      if (!dialog.open || request !== detailRequest) return;
      if (!result.success) {
        description.textContent = result.message;
        home.disabled = inspo.disabled = false;
        return;
      }
      dialog.close();
      if (collection.querySelector('[data-movie-id="' + CSS.escape(result.entry.id) + '"]')) {
        rail.querySelector('[data-imdb="' + window.GosterCatalog.imdbId(result.entry) + '"]')?.remove();
        if (!rail.childElementCount) caption.textContent = 'These matches are already in your library.';
      }
      openFilm(result.entry.id);
    }
    home.onclick = () => add(false);
    inspo.onclick = () => add(true);

    function card(title) {
      const existing = window.GosterCatalog.match(title);
      // An alias may match the provider but not the local search index.
      if (existing && collection.querySelector('[data-movie-id="' + CSS.escape(existing.id) + '"]')) return;
      const movie = existing || title;
      const button = node('button', '', 'catalog-card');
      button.dataset.imdb = title.imdbId;
      button.append(
        poster(movie),
        node('strong', movie.title),
        node('span', facts(movie) + (existing ? ' · In library' : '')),
      );
      button.onclick = () => preview(title);
      rail.append(button);
    }
    async function load(next, focus = true) {
      resultRequest?.abort();
      const { signal } = (resultRequest = new AbortController());
      rail.replaceChildren();
      back.disabled = more.disabled = true;
      caption.textContent = 'Searching Cinemeta…';
      try {
        const result = await window.gmApi('search', { query, type, page: next }, signal);
        if (signal.aborted) return;
        page = next;
        for (const movie of result.items) card(movie);
        back.hidden = !page;
        more.hidden = result.nextPage == null;
        more.textContent = 'More titles';
        more.onclick = () => load(result.nextPage);
        let message = rail.childElementCount
          ? 'Cinemeta · Availability is checked on Play or Prepare.'
          : result.items.length
            ? 'These matches are already in your library.'
            : 'No further matches on Cinemeta.';
        if (result.partial) message += ' Some results are unavailable.';
        caption.textContent = message;
      } catch (error) {
        if (signal.aborted) return;
        caption.textContent = error.message || 'Online search is unavailable.';
        more.textContent = 'Retry';
        more.hidden = false;
        more.onclick = () => load(next);
      }
      back.disabled = more.disabled = false;
      if (focus) (rail.firstElementChild || (!more.hidden ? more : back)).focus();
    }
    back.onclick = () => load(page - 1);

    function update(view) {
      const input = view.query.trim();
      const include =
        view.shelf === 'all' &&
        view.category === 'all' &&
        view.reaction === 'all' &&
        input.length >= 2 &&
        input.length <= 120;
      const id = include ? [view.type, input].join('|') : '';
      if (id === key) return include;
      key = id;
      clearTimeout(timer);
      resultRequest?.abort();
      cancelPreview();
      if (dialog.open) dialog.close();
      panel.hidden = !include;
      rail.replaceChildren();
      if (include) {
        query = input;
        type = view.type;
        page = 0;
        back.hidden = more.hidden = true;
        caption.textContent = 'Searching Cinemeta…';
        timer = setTimeout(() => load(0, false), 420);
      }
      return include;
    }
    return { update, details: extras?.show };
  }
  window.GosterCatalogSearch = { mount };
})();
