/* A separate shelf backed by curated identities. Looking through it never adds
   a title to the private catalog or requests a media source. */
(() => {
  'use strict';
  const groups = [
    ['film', 'Movies', 'Фильмы'], ['series', 'Series', 'Сериалы'],
    ['doc', 'Documentaries', 'Документальное кино'], ['animation', 'Animation', 'Анимация'],
    ['world', 'World cinema', 'Другой взгляд'],
  ];
  const latin = 'a b v g d e zh z i y k l m n o p r s t u f kh ts ch sh shch _ y _ e yu ya'.split(' ');
  const normalize = value => value.toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9]+/g, ' ').trim();
  const translit = value => value.replace(/[а-я]/g, ch => latin[ch.charCodeAt(0) - 1072]).replaceAll('_', '');
  const element = (tag, style, text) => {
    const node = document.createElement(tag);
    node.className = style;
    if (tag === 'button') node.type = 'button';
    if (text) node.textContent = text;
    return node;
  };
  const picture = (row, backdrop = false) => {
    const img = element('img', backdrop ? 'ru-still' : 'ru-poster');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.loading = backdrop ? 'eager' : 'lazy';
    img.decoding = 'async';
    img.onload = () => img.classList.add('loaded');
    img.onerror = () => {
      if (backdrop && !img.classList.contains('fallback')) {
        img.classList.add('fallback');
        img.src = row.poster;
      } else img.remove();
    };
    img.src = backdrop ? 'https://images.metahub.space/background/large/' + row.imdbId + '/img' : row.poster;
    return img;
  };

  function mount(root, { getState, open, browse }) {
    const api = window.GosterCatalog;
    const bar = document.querySelector('.topbar');
    const layout = () => root.style.setProperty('--ru-top', Math.ceil(bar.getBoundingClientRect().bottom + 18) + 'px');
    if (window.ResizeObserver) new ResizeObserver(layout).observe(bar);
    layout();
    const rows = window.GosterRU.map(item => {
      const words = normalize([item.ru, item.title, item.year, item.originalYear, ...item.genres].join(' '));
      const poster = 'https://images.metahub.space/poster/small/' + item.imdbId + '/img';
      const preview = api.validate({ ...item, poster });
      return { ...item, poster, preview, words: words + ' ' + translit(words) };
    });
    const sections = groups.filter(([key]) => rows.some(item => item.section === key));
    const titles = new Map();
    const tabs = element('div', 'ru-tabs');
    const content = element('div', 'ru-content');
    const status = element('span', 'sr-only');
    status.setAttribute('role', 'status');
    let category = 'all', sort = 'picks', feature, signature, ordered = [], suggestions = [];
    const record = row => row.known || row.preview;
    const id = row => record(row).id;
    function choose(row) {
      const sequence = ordered.includes(row) ? ordered : [row, ...ordered];
      open(id(row), sequence.map(id));
    }
    const featurePanel = element('section', 'ru-feature');
    const imageSlot = element('div', 'ru-backdrop');
    const copy = element('div', 'ru-copy');
    const kicker = element('div', 'ru-kicker');
    kicker.append(element('span', 'ru-stamp', 'RU'), element('span', '', 'Russian cinema'));
    const title = element('h1', 'ru-title');
    title.lang = 'ru';
    const subtitle = element('p', 'ru-en');
    const facts = element('p', 'ru-meta');
    const actions = element('div', 'ru-actions');
    const details = element('button', 'ru-open', 'View title');
    details.id = 'ruOpen';
    details.onclick = () => choose(feature);
    const another = element('button', 'ru-another', 'Surprise me');
    another.onclick = () => {
      const other = suggestions.filter(row => row !== feature);
      if (other.length) selectFeature(other[Math.floor(Math.random() * other.length)]);
    };
    actions.append(details, another);
    copy.append(kicker, title, subtitle, facts, actions);
    featurePanel.append(imageSlot, copy);
    function selectFeature(row) {
      feature = row;
      title.textContent = row.ru;
      title.classList.toggle('long', row.ru.length > 22);
      subtitle.textContent = row.title === row.ru ? '' : row.title;
      facts.textContent = [row.originalYear || row.year,
        row.type === 'series' ? 'Series' : 'Movie', ...row.genres.slice(0, 2)].join('   ·   ');
      imageSlot.replaceChildren(picture(row, true));
      details.setAttribute('aria-label', 'View ' + row.title);
      status.textContent = row.title + ' · ' + row.ru;
    }
    const tools = element('div', 'ru-tools');
    const search = element('input', 'ru-search');
    search.type = 'search';
    search.id = 'ruSearch';
    search.maxLength = 100;
    search.placeholder = 'Название, title or genre';
    search.autocomplete = 'off';
    search.setAttribute('aria-label', 'Search Russian cinema by title, genre or year');
    const sortBy = element('select', 'ru-sort');
    sortBy.setAttribute('aria-label', 'Sort Russian titles');
    for (const [value, name] of [['picks', 'Our picks'], ['new', 'Newest'], ['old', 'Oldest'], ['title', 'А — Я']])
      sortBy.add(new Option(name, value));
    sortBy.onchange = () => { sort = sortBy.value; refresh(); };
    search.oninput = () => refresh();
    search.onkeydown = event => {
      if (event.key === 'Escape' && search.value) {
        event.stopPropagation();
        event.preventDefault();
        search.value = '';
        refresh();
      }
    };
    tools.append(tabs, search, sortBy);
    root.append(featurePanel, tools, status, content);
    function setCategory(key) {
      category = key;
      refresh();
      const active = tabs.querySelector('[aria-pressed=true]');
      active.focus({ preventScroll: true });
      const bounds = active.getBoundingClientRect();
      if (bounds.top < bar.getBoundingClientRect().bottom + 5 || bounds.bottom > innerHeight)
        active.scrollIntoView({ inline: 'nearest', block: 'start', behavior: 'instant' });
      else active.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
    for (const [key, name] of [['all', 'All'], ...sections]) {
      const btn = element('button', 'ru-tab', name);
      btn.dataset.section = key;
      btn.onclick = () => setCategory(key);
      tabs.append(btn);
    }
    function card(row) {
      const button = element('button', 'ru-card');
      button.dataset.ru = row.imdbId;
      const cover = element('span', 'ru-cover');
      const fallback = element('span', 'ru-type', row.ru);
      fallback.lang = 'ru';
      cover.append(fallback, picture(row), element('span', 'ru-badge'));
      const name = element('strong', '', row.ru);
      name.lang = 'ru';
      const year = row.originalYear || row.year;
      button.append(cover, name, element('span', 'ru-caption', year + ' · ' + row.title));
      button.setAttribute('aria-label', row.ru + ' · ' + row.title + ' · ' + year);
      button.onclick = () => choose(row);
      return button;
    }
    function badges() {
      const state = getState();
      for (const card of content.querySelectorAll('[data-ru]')) {
        const item = state[id(byImdb.get(card.dataset.ru))];
        const badge = card.querySelector('.ru-badge');
        badge.textContent = item?.status === 'watched' ? 'Watched' : item?.watchlist ? 'Saved' : item?.inspo ? 'Inspo' : '';
      }
    }
    const byImdb = new Map(rows.map(row => [row.imdbId, row]));
    function refresh() {
      const query = normalize(search.value);
      const key = JSON.stringify([category, query, sort]);
      if (key === signature) return badges();
      signature = key;
      const terms = query.split(' ');
      for (const btn of tabs.children) btn.setAttribute('aria-pressed', String(btn.dataset.section === category));
      const available = rows.filter(row => (category === 'all' || row.section === category) &&
        terms.every(term => row.words.includes(term)));
      const year = r => r.originalYear || r.year;
      if (sort === 'new') available.sort((a,b) => year(b) - year(a));
      if (sort === 'old') available.sort((a,b) => year(a) - year(b));
      if (sort === 'title') available.sort((a,b) => a.ru.localeCompare(b.ru, 'ru'));
      const overview = category === 'all' && !query && sort === 'picks';
      content.replaceChildren();
      featurePanel.hidden = Boolean(query);
      suggestions = available.filter(row => category !== 'all' || row.section !== 'world');
      if (!query && available.length) {
        const pool = available.filter(row => row.featured && (category !== 'all' || row.section !== 'world'));
        const picks = pool.length ? pool : available;
        const daily = Math.floor(Date.now() / 86400000) % picks.length;
        if (!feature || !available.includes(feature) || (category === 'all' && feature.section === 'world'))
          selectFeature(picks[daily]);
        another.disabled = available.length < 2;
      }
      ordered = [];
      function block(label, second, subset, allKey) {
        const group = element('section', 'ru-group');
        const heading = element('div', 'ru-heading');
        const name = element('h2', '', label);
        const extra = element('span', '', second);
        heading.append(name, extra);
        if (allKey && subset.length > 6) {
          const more = element('button', 'ru-more', 'See all ' + subset.length + '  →');
          more.setAttribute('aria-label', 'See all ' + label);
          more.onclick = () => setCategory(allKey);
          heading.append(more);
        }
        const grid = element('div', 'ru-grid');
        grid.dataset.tvGroup = 'ru-' + (allKey || 'matches');
        const items = allKey ? subset.slice(0, 6) : subset;
        ordered.push(...items);
        grid.append(...items.map(card));
        group.append(heading, grid);
        content.append(group);
      }
      if (overview) {
        // Keep documentary and series picks one row away from the film selection.
        for (const [key, name, original] of sections)
          block(name, original, available.filter(row => row.section === key), key);
      } else {
        const label = sections.find(([key]) => key === category)?.[1] || 'All titles';
        block(label, available.length + (available.length === 1 ? ' title' : ' titles'), available);
      }
      if (!available.length) content.append(element('p', 'ru-empty', 'No match here. Try a shorter title or another category.'));
      const browseAll = element('button', 'ru-browse', query ? 'Search the full catalog  →' : 'Browse the full catalog  →');
      browseAll.onclick = () => browse(search.value.trim());
      content.append(browseAll);
      status.textContent = available.length + ' titles';
      badges();
    }
    return {
      show() {
        layout();
        titles.clear();
        for (const row of rows) {
          const match = api.match(row.preview);
          row.known = match && api.imdbId(match) === row.imdbId ? match : null;
          titles.set(id(row), row);
        }
        refresh();
      },
      find(key) { return titles.get(key)?.preview; },
      label(key) { return titles.get(key)?.ru; },
      year(key) { return titles.get(key)?.originalYear; },
    };
  }
  window.GosterRUScreen = { mount };
})();
