(() => {
  'use strict';

  const catalog = window.FILM_CATALOG || {};
  const movies = Array.isArray(catalog.movies) ? catalog.movies : [];
  const categories = Array.isArray(catalog.categories) ? catalog.categories : [];
  const State = window.FilmArchiveState;
  const Store = window.FilmArchiveStore;
  const playback = window.GosterPlayback;
  let linkedTitle = new URLSearchParams(window.location.hash.slice(1)).get('title');
  const byId = new Map(movies.map(movie => [movie.id, movie]));
  const categoryMap = new Map(categories.map(category => [category.id, category]));
  const discoveryMetadata = window.GOSTER_DISCOVERY_DATA || {};
  const Discovery = window.GosterDiscovery;
  const ExtraCatalog = window.GosterCatalog;
  const inspoTagLabels = { lighting: 'Lighting', style: 'Style', composition: 'Composition', world: 'World & mood', sound: 'Sound', reel: 'Reel idea' };
  const $ = id => document.getElementById(id);
  const statusLabels = { unmarked: 'Not sorted yet', unwatched: 'Not watched', possible: 'Possibly watched', watched: 'Watched' };
  const statusIcons = { unmarked: 'film', unwatched: 'circle', possible: 'maybe', watched: 'check' };
  const reactions = [
    { value: 'liked', short: 'Liked', label: 'Liked it', icon: 'like' },
    { value: 'okay', short: 'Okay', label: 'It was okay', icon: 'okay' },
    { value: 'disliked', short: 'Disliked', label: 'Didn’t like it', icon: 'dislike' }
  ];
  const shelfCopy = {
    home: ['MAKE A NIGHT OF IT', 'Find your next story.', 'A few good places to get lost.'],
    all: ['YOUR MOVIE LIBRARY', 'Your collection.', 'Every story has its place. Keep what you’ve seen, what sounds familiar, and what’s next on separate shelves.'],
    watched: ['THE STORIES YOU KNOW', 'Watched.', 'The films you’ve already seen. A quick reaction helps the next recommendation feel more like you.'],
    possible: ['A FAMILIAR FEELING', 'Possibly watched.', 'You remember something. Open a cover for the setup, the cast, and a few details that might bring it back.'],
    unwatched: ['SOMETHING FOR TONIGHT', 'Not watched.', 'Films you’ve confirmed you haven’t seen. Save the promising ones for another night.'],
    unmarked: ['PUT A NAME TO THE MEMORY', 'Not sorted yet.', 'These films haven’t been checked yet. Use the covers and story reminders to place each one.'],
    watchlist: ['FOR ANOTHER NIGHT', 'Your watchlist.', 'The films you’ve saved for later, including any you want to revisit.'],
    inspo: ['THE START OF SOMETHING', 'Saved for Inspo.', 'A colour, a frame, a feeling. Keep the stories that make you want to create.'],
    store: ['FRIDAY NIGHT, FOREVER', 'GOSTBUSTERS.', 'A video store caught somewhere around the year 2000.'],
    comedy: ['COMEDY', 'Comedy night.', 'Spoofs, buddy cops and classic rentals.'],
    ru: ['RU', 'Russian cinema', 'Movies, series and documentaries.'],
    vibe: ['VIBE', 'What’s your mood?', 'Choose a cloud to find your next movie.'],
    offline: ['OFFLINE', 'Offline', 'Saved films and the survival guide.'],
    new: ['MORE OF YOUR KIND OF MYSTERY', 'New discoveries.', 'More mysteries, clever investigations, and adventures selected around your favourites, now including TV shows.']
  };
  const shelfHints = {
    watched: 'Confirmed seen. Add a reaction whenever you remember.',
    possible: 'Familiar, but you’re not quite sure.',
    unwatched: 'You’ve confirmed these are still to watch.',
    unmarked: 'An unchecked film is still an open question.'
  };
  const view = { shelf: 'home', category: 'all', type: 'all', reaction: 'all', sort: 'for-you', query: '', detailed: false, inspoTag: 'all' };
  const tonight = { mood: 'any', time: 'any', skipped: new Set(), choices: [] };
  const personalUpdates = Array.isArray(window.GOSTER_CONFIRMED_UPDATES) ? window.GOSTER_CONFIRMED_UPDATES : [];
  const personalNotes = new Map(personalUpdates.flatMap(batch => (batch.entries || []).filter(entry => entry.note).map(entry => [entry.id, entry.note])));
  const cards = new Map();
  const searchIndex = new Map();
  let store;
  let saved;
  let state;
  let visibleIds = [];
  let renderKey = '';
  let activeFilm = null;
  let ratingsRevealed = false;
  let filmSequence = [];
  let pendingImport = null;
  let pendingAppliedUpdates = [];
  let importMode = 'import';
  let recoveryCopies = [];
  let undoAction = null;
  let toastTimer = 0;
  let announcementTimer = 0;
  let migrated = false;
  let migrationDismissed = false;
  let homeRenderKey = '';
  let featuredId = null;
  let homeFeaturePool = [];
  let comedyCycle = 0;
  let edition;
  const homeCards = new Map();
  // Resizing a shelf or changing card formats can make its hidden end reachable.
  // Measure the first card too, since the row itself may stay the same width.
  function refreshRail(rail) {
    const controls = rail.parentElement.querySelector('.home-row-controls');
    controls.firstElementChild.disabled = rail.scrollLeft <= 2;
    controls.lastElementChild.disabled = rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2;
  }
  const railObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
    const rails = new Set(entries.map(entry => entry.target.closest('.home-rail')));
    for (const rail of rails) if (rail?.isConnected) refreshRail(rail);
  }) : null;
  let inspoSaveTimer = 0;
  let inspoDraftId = null;
  let inspoDraftDirty = false;
  let videoStore = null;
  let vibe = null, ru = null, offline = null, offlineTab = null, offlineTopic = null;
  const registeredPreviews = new Set();
  let catalogSearch = null;
  let pendingCatalog = [];

  function normalized(value) {
    return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(className, label) {
    const node = el('button', className, label);
    node.type = 'button';
    return node;
  }

  function svg(name) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.classList.add('icon');
    node.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#i-' + name);
    node.append(use);
    return node;
  }

  function safeLink(node, value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') throw new Error('Invalid link');
      node.href = url.href;
      node.hidden = false;
    } catch (_) {
      node.removeAttribute('href');
      node.hidden = true;
    }
  }

  function posterURL(movie) {
    const url = window.GosterArtwork?.poster?.(movie) || movie.poster || '';
    return (window.GosterOffline?.active() && window.GosterOffline.local(url)) || url;
  }

  function primewireURL(movie) {
    return 'https://primewire.channel/filter?' + (movie.type === 'series' ? '' : 'type=movie&') + 's=' + encodeURIComponent(movie.title);
  }

  function poster(movie, eager = false) {
    const fragment = document.createDocumentFragment();
    const fallback = el('div', 'poster-fallback');
    fallback.setAttribute('aria-hidden', 'true');
    fallback.append(svg('film'), el('strong', '', movie.title), el('span', '', String(movie.year)), el('small', '', 'Cover unavailable'));
    fragment.append(fallback);
    const cover = posterURL(movie);
    if (cover) {
      const image = el('img', 'poster-image');
      image.dataset.artId = movie.id;
      const local = window.GosterArtwork?.cachePath?.(movie);
      const responsive = window.GosterArtwork?.srcset?.(movie);
      const full = () => {
        if (responsive && !cover.startsWith('/covers/')) {
          image.sizes = eager ? '(min-width: 1100px) 40vw, 80vw' : '(min-width: 1100px) 25vw, 50vw';
          image.srcset = responsive;
        }
        image.src = cover;
      };
      image.alt = movie.title + ' (' + movie.year + ') poster';
      image.width = 400;
      image.height = 600;
      image.loading = eager ? 'eager' : 'lazy';
      image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      if (movie.posterFit === 'contain') image.classList.add('poster-contain');
      // Even before the inventory arrives, try the PC for verified artwork.
      // Upgrade a large print only after its sharper copy has decoded.
      let fallbackTried = false;
      image.addEventListener('error', () => {
        if (image.getAttribute('src') === local) {
          image.dataset.kept = '1';
          if (window.GosterOffline?.active() || local === cover) { image.remove(); return; }
          if (!image.dataset.full) { image.dataset.full = '1'; full(); return; }
        }
        if (window.GosterArtwork?.retryCached?.(image, movie)) return;
        if (!fallbackTried && movie.poster && movie.poster !== cover && /^https:\/\//.test(movie.poster)) {
          fallbackTried = true;
          image.removeAttribute('srcset');
          image.src = movie.poster;
        } else {
          const bridge = window.GosterArtwork?.jacketURLs?.(movie,image).find(url => url.startsWith('/artwork/'));
          if (!bridge || image.dataset.bridge) { image.remove(); return; }
          image.dataset.bridge = '1';
          image.removeAttribute('srcset');
          image.src = bridge;
        }
      });
      if (local) {
        image.src = local;
        if (eager && local !== cover) image.addEventListener('load', () => {
          if (image.getAttribute('src') !== local || !image.isConnected || window.GosterOffline?.active() ||
              image.clientWidth * devicePixelRatio < image.naturalWidth * 1.15) return;
          const sharp = new Image();
          sharp.referrerPolicy = 'no-referrer';
          sharp.src = cover;
          sharp.decode().then(() => {
            if (image.isConnected && image.getAttribute('src') === local &&
                sharp.naturalWidth > image.naturalWidth) image.src = cover;
          }).catch(() => {});
        }, {once:true});
      } else full();
      fragment.append(image);
    }
    return fragment;
  }

  function ratingButtons(movie, full = false) {
    return reactions.map(reaction => {
      const node = button('rating-control');
      node.dataset.action = 'rating';
      node.dataset.movieId = movie.id;
      node.dataset.rating = reaction.value;
      node.setAttribute('aria-label', movie.title + ', ' + reaction.label);
      node.setAttribute('aria-pressed', 'false');
      node.title = reaction.label;
      node.append(svg(reaction.icon), el('span', '', full ? reaction.label : reaction.short));
      return node;
    });
  }

  function createCard(movie, index) {
    const node = el('li', 'movie-card');
    node.dataset.movieId = movie.id;
    const artwork = el('div', 'poster-wrap');
    const open = button('poster-button');
    open.dataset.action = 'details';
    open.dataset.movieId = movie.id;
    open.setAttribute('aria-label', 'View ' + movie.title + ' (' + movie.year + ') story details');
    open.append(poster(movie, index < 4), el('span', 'poster-gradient'));
    const openLabel = el('span', 'poster-view-label');
    openLabel.append(svg('info'), document.createTextNode('Story & memory cues'));
    open.append(openLabel);
    const badge = el('span', 'poster-status');
    badge.setAttribute('aria-hidden', 'true');
    const bookmark = button('bookmark-button');
    bookmark.dataset.action = 'watchlist';
    bookmark.dataset.movieId = movie.id;
    bookmark.setAttribute('aria-label', movie.title + ', save to watchlist');
    bookmark.append(svg('bookmark'));
    artwork.append(open, badge, bookmark);
    if (movie.added) artwork.append(el('span', 'new-badge', 'NEW ADDITION'));

    const body = el('div', 'card-body');
    const heading = el('div', 'card-heading');
    heading.append(el('h3', 'movie-title', movie.title), el('span', 'movie-year', String(movie.year)));
    if (movie.type === 'series') heading.append(el('span', 'movie-format', 'TV show'));
    const cast = el('p', 'movie-cast', (movie.cast || []).slice(0, 3).join(' · '));
    const description = el('p', 'movie-description', movie.description || '');
    const cues = el('div', 'card-cues');
    for (const cue of movie.recognition || []) cues.append(el('span', '', cue));
    const story = button('card-story', 'Story details');
    story.dataset.action = 'details';
    story.dataset.movieId = movie.id;
    story.setAttribute('aria-label', 'Read ' + movie.title + ' story details');
    story.append(svg('next'));
    body.append(heading, cast);
    const personalNote = el('p', 'personal-note');
    body.append(personalNote);
    body.append(description, cues, story);
    const inspiration = el('div', 'inspo-card-content');
    const inspirationTags = el('div', 'inspo-card-tags');
    const inspirationNote = el('p', 'inspo-card-note');
    const inspirationAction = button('text-button inspo-card-action', 'Open inspiration');
    inspirationAction.dataset.action = 'details';
    inspirationAction.dataset.movieId = movie.id;
    inspiration.append(inspirationTags, inspirationNote, inspirationAction);
    body.append(inspiration);

    const bottom = el('div', 'card-bottom');
    const field = el('label', 'status-select select-field');
    const select = el('select');
    select.dataset.action = 'status';
    select.dataset.movieId = movie.id;
    select.setAttribute('aria-label', movie.title + ' (' + movie.year + '), viewing status');
    for (const [value, label] of Object.entries(statusLabels)) {
      const option = el('option', '', label);
      option.value = value;
      select.append(option);
    }
    field.append(select, svg('chevron'));
    const ratings = el('div', 'rating-controls');
    ratings.setAttribute('role', 'group');
    ratings.setAttribute('aria-label', 'Your reaction to ' + movie.title);
    const ratingControls = ratingButtons(movie);
    ratings.append(...ratingControls);
    const search = el('a', 'primewire-link');
    search.href = primewireURL(movie);
    search.target = '_blank';
    search.rel = 'noopener noreferrer';
    search.setAttribute('aria-label', 'Search for ' + movie.title + ' (' + movie.year + ') on PrimeWire, opens a new tab');
    search.append(svg('search'), document.createTextNode('Search on PrimeWire'));
    bottom.append(field, ratings, search);
    node.append(artwork, body, bottom);
    return { node, badge, bookmark, select, field, ratings, ratingControls, personalNote, inspirationTags, inspirationNote };
  }

  function updateCard(movie) {
    const card = cards.get(movie.id);
    const entry = state[movie.id];
    card.node.dataset.status = entry.status;
    card.personalNote.textContent = entry.note ?? personalNotes.get(movie.id) ?? '';
    card.personalNote.hidden = true;
    card.select.value = entry.status;
    card.field.dataset.status = entry.status;
    card.badge.dataset.status = entry.status;
    card.badge.hidden = entry.status === 'unmarked';
    card.badge.replaceChildren(svg(statusIcons[entry.status]), document.createTextNode(statusLabels[entry.status]));
    card.bookmark.setAttribute('aria-pressed', String(entry.watchlist));
    card.bookmark.setAttribute('aria-label', movie.title + (entry.watchlist ? ', remove from watchlist' : ', save to watchlist'));
    card.bookmark.title = entry.watchlist ? 'Remove from watchlist' : 'Save for later';
    card.ratings.hidden = true;
    card.node.dataset.inspo = String(Boolean(entry.inspo));
    card.inspirationNote.textContent = entry.inspoNote || 'What caught your eye? Open this title to save the thought.';
    card.inspirationTags.replaceChildren(...(entry.inspoTags || []).map(tag => el('span', '', inspoTagLabels[tag])));
    for (const control of card.ratingControls) {
      control.setAttribute('aria-pressed', String(entry.status === 'watched' && entry.rating === control.dataset.rating));
    }
  }

  function adopt(result) {
    saved = result;
    state = result.state;
    if (window.gmArchive) window.dispatchEvent(new Event('gm-archive'));
  }

  function createStore() {
    return Store.create({ movies, stateAPI: State, storage: {
      getItem: key => window.localStorage.getItem(key),
      setItem: (key, value) => window.localStorage.setItem(key, value),
      removeItem: key => window.localStorage.removeItem(key)
    }});
  }

  function indexCatalogAdditions() {
    let changed = false;
    for (const movie of movies) {
      if (byId.has(movie.id)) continue;
      changed = true;
      byId.set(movie.id, movie);
      editorialBaseline.set(movie.id, 25);
      searchIndex.set(movie.id, normalized([movie.title, movie.year, ...(movie.cast || []), movie.description, ...(movie.recognition || []), categoryMap.get(movie.category)?.name].join(' ')));
    }
    if (changed) {
      adopt(store.extendCatalog());
      homeRenderKey = '';
    }
  }

  function registerCatalogEntries(entries) {
    if (!ExtraCatalog) throw new Error('Catalog additions are unavailable. Reload and try again.');
    if (!saved.canSave) throw new Error('Export your current changes before adding a new title; browser saving is paused.');
    saveInspoDraft();
    if (!saved.canSave) throw new Error('Your latest note could not be saved. Export a backup before adding a title.');
    const registered = ExtraCatalog.addMany(entries);
    indexCatalogAdditions();
    return registered;
  }

  async function takeHome(candidate, inspiration = false, fromStore = true) {
    try {
      if (fromStore && ((candidate.type || 'movie') !== 'movie' || !Number.isInteger(candidate.year) || candidate.year < 1990 || candidate.year > 2012)) throw new Error('GOSTBUSTERS stocks movies from 1990 through 2012.');
      let movie = ExtraCatalog?.match(candidate) || (candidate.id && byId.get(candidate.id));
      if (fromStore && window.gmApi) {
        // The store receipt confirms an atomic PC write, even when Safari
        // can't update its local archive. Refresh via normal revision checks.
        const entry = movie || ExtraCatalog.validate(candidate);
        const field = inspiration ? 'inspo' : 'watchlist';
        const receipt = await window.gmApi('store-pick', {
          id: entry.id, field, title: entry.custom ? entry : undefined
        }, AbortSignal.timeout?.(12000));
        if (!receipt.saved || receipt.id !== entry.id || receipt.field !== field)
          throw new Error('The PC did not confirm this save. Check your connection and try again.');
        window.gmSyncLibrary?.();
        return { success: true, saved: true, entry };
      }
      if (!saved.canSave) throw new Error('Your changes are currently kept only in this tab. Export a backup before adding a title.');
      if (!movie) movie = registerCatalogEntries([candidate])[0];
      changeMovie(movie.id, inspiration ? { inspo: true } : { watchlist: true }, movie.title + (inspiration ? ' saved for Inspo.' : ' is coming home with you.'));
      if (!saved.canSave) return { success: false, message: 'This title is visible in this tab, but browser saving failed. Export a backup to keep it.' };
      try { ExtraCatalog?.enqueue(Object.assign({}, movie, { imdbId: ExtraCatalog.imdbId(movie) || candidate.imdbId })); }
      catch (_) { toast('Saved to your library. PC preparation could not be queued; your backup still includes this title.'); }
      return { success: true, entry: movie, saved: true };
    } catch (error) {
      const message = error.message || 'This title could not be safely added.';
      toast(message);
      return { success: false, message };
    }
  }

  function renderVideoStore() {
    const target = $('videoStoreScreen');
    if (!target || !window.GosterVideoStore) return;
    if (!videoStore) videoStore = window.GosterVideoStore.mount({
      container: target, catalog: movies, getState: () => state,
      getPoster: posterURL,
      showExtras: catalogSearch?.details,
      logoUrl: 'brand-gostbusters.svg',
      onTakeHome: candidate => takeHome(candidate),
      onInspo: candidate => takeHome(candidate, true)
    });
    videoStore.refresh?.(movies);
    videoStore.show?.();
  }

  // Editorial ordering supports the user's tastes; these are not public review scores.
  const curatedIds = [
    'national-treasure-2004', 'the-mummy-1999', 'sherlock-2010-series',
    'the-mentalist-2008-series', 'white-collar-2009-series', 'better-call-saul-2015-series',
    'national-treasure-book-of-secrets-2007', 'the-prestige-2006', 'the-game-1997',
    'sneakers-1992', 'angels-demons-2009', 'the-da-vinci-code-2006',
    'the-librarians-2014-series', 'the-night-manager-2016-series', 'hustle-2004-series',
    'deceiver-1997', 'the-spanish-prisoner-1997', 'burn-notice-2007-series',
    'numb3rs-2005-series', 'elementary-2012-series', 'the-adventures-of-tintin-2011',
    'romancing-the-stone-1984', 'a-simple-plan-1998', 'memento-2000',
    'the-usual-suspects-1995', 'the-illusionist-2006', 'the-sixth-sense-1999',
    'shutter-island-2010', 'zodiac-2007', 'red-rock-west-1993',
    'the-lookout-2007', 'the-ninth-gate-1999', 'sahara-2005', 'zero-effect-1998'
  ];
  const curatedRank = new Map(curatedIds.filter(id => byId.has(id)).map((id, index) => [id, curatedIds.length - index]));

  // Broad editorial starting points, not review ratings. Every title receives a
  // baseline; taste and the viewer's own reactions can move it above that group.
  const editorialGroups = [
    [40, `the-prestige-2006 se7en-1995 zodiac-2007 the-silence-of-the-lambs-1991
      l-a-confidential-1997 memories-of-murder-2003 memento-2000 the-sixth-sense-1999
      the-usual-suspects-1995 the-secret-in-their-eyes-2009 the-fugitive-1993
      the-bourne-identity-2002 the-bourne-ultimatum-2007 michael-clayton-2007
      inside-man-2006 the-departed-2006 collateral-2004 heat-1995 rear-window-1954
      the-truman-show-1998 stand-by-me-1986 the-grand-budapest-hotel-2014 knives-out-2019
      prisoners-2013 mystic-river-2003 no-country-for-old-men-2007 fargo-1996
      the-conversation-1974 the-insider-1999 hot-fuzz-2007 the-nice-guys-2016 in-bruges-2008
      raiders-of-the-lost-ark-1981 indiana-jones-and-the-last-crusade-1989
      breaking-bad-2008-series better-call-saul-2015-series the-night-of-2016-series`],
    [32, `insomnia-2002 a-history-of-violence-2005 wind-river-2017 the-dry-2020
      winter-s-bone-2010 the-name-of-the-rose-1986 the-others-2001 the-illusionist-2006
      the-mummy-1999 dirty-pretty-things-2002 gone-baby-gone-2007 manhunter-1986
      the-girl-with-the-dragon-tattoo-2009 the-girl-with-the-dragon-tattoo-2011
      primal-fear-1996 shutter-island-2010 the-game-1997 fight-club-1999
      the-talented-mr-ripley-1999 unbreakable-2000 gone-girl-2014 the-bourne-supremacy-2004
      the-ghost-writer-2010 brick-2005 the-kid-detective-2020 the-vast-of-night-2019 searching-2018
      a-simple-plan-1998 red-rock-west-1993 breakdown-1997 the-lookout-2007 lantana-2001
      insomnia-1997 marshland-2014 blood-simple-1984 the-devil-s-backbone-2001
      the-orphanage-2007 dark-city-1998 tell-no-one-2006 mother-2009 the-chaser-2008
      devil-in-a-blue-dress-1995 the-interview-1998 zero-effect-1998 presumed-innocent-1990
      timecrimes-2007 the-last-seduction-1994 the-spanish-prisoner-1997 sneakers-1992
      breach-2007 the-constant-gardener-2005 blow-out-1981 the-parallax-view-1974
      ronin-1998 kiss-kiss-bang-bang-2005 shallow-grave-1994 matchstick-men-2003 bound-1996
      before-the-devil-knows-you-re-dead-2007 sherlock-2010-series the-mentalist-2008-series
      white-collar-2009-series the-night-manager-2016-series hustle-2004-series
      romancing-the-stone-1984 the-adventures-of-tintin-2011 the-mask-of-zorro-1998`],
    [19, `the-night-listener-2006 the-mothman-prophecies-2002 the-ice-harvest-2005
      disappearance-at-clifton-hill-2019 cold-weather-2010 the-village-2004 hold-the-dark-2018
      the-ninth-gate-1999 eyes-wide-shut-1999 from-hell-2001 as-above-so-below-2014
      hannibal-2001 8mm-1999 the-black-dahlia-2006 the-cell-2000 the-machinist-2004
      the-butterfly-effect-2004 the-jacket-2005 donnie-darko-2001 the-lovely-bones-2009
      the-beach-2000 the-chambermaid-lynn-2014 the-double-2013 cure-1997 blue-velvet-1986
      the-salton-sea-2002 angel-heart-1987 the-wicker-man-1973 the-empty-man-2020
      in-the-mouth-of-madness-1994 the-nameless-1999 in-the-electric-mist-2009
      jacob-s-ladder-1990 mulholland-drive-2001 lost-highway-1997 session-9-2001
      triangle-2009 the-thirteenth-floor-1999 the-brothers-bloom-2008 da-vinci-s-demons-2013-series`],
    [12, `the-vanishing-1993 the-frozen-ground-2013 inferno-2016 the-oxford-murders-2008
      crimson-rivers-ii-2004 the-order-2003 the-skulls-2000 stigmata-1999 end-of-days-1999
      taking-lives-2004 along-came-a-spider-2001 twisted-2004 the-little-things-2021
      the-general-s-daughter-1999 the-watcher-2000 untraceable-2008 gothika-2003
      the-forgotten-2004 the-number-23-2007 before-i-go-to-sleep-2014 the-devil-s-own-1997
      the-lake-house-2006 the-life-of-david-gale-2003 the-lost-symbol-2021-series
      indiana-jones-and-the-kingdom-of-the-crystal-skull-2008
      indiana-jones-and-the-dial-of-destiny-2023 uncharted-2022
      lara-croft-tomb-raider-2001 lara-croft-tomb-raider-the-cradle-of-life-2003`]
  ];
  const editorialBaseline = new Map(movies.map(movie => [movie.id, 25]));
  for (const [weight, ids] of editorialGroups) {
    for (const id of ids.trim().split(/\s+/)) if (byId.has(id)) editorialBaseline.set(id, weight);
  }

  function personalOrdering() {
    const affinity = Discovery.preferences(movies, state);
    const scores = new Map();
    for (const movie of movies) {
      const entry = state[movie.id];
      let score = editorialBaseline.get(movie.id) + (curatedRank.get(movie.id) || 0) * 0.3 + affinity(movie);
      if (movie.type !== 'series' && movie.year >= 1990 && movie.year <= 2012) score += 4;
      if (entry.watchlist) score += 6;
      if (entry.status === 'watched') {
        score += entry.rating === 'liked' ? 600 : entry.rating === 'okay' ? 100 : entry.rating === 'disliked' ? -300 : 200;
        if (entry.rating === 'liked' && /all-time|favourite|favorite/i.test(entry.note || '')) score += 200;
        else if (entry.rating === 'liked' && /loved/i.test(entry.note || '')) score += 100;
      }
      scores.set(movie.id, score);
    }
    return scores;
  }

  function localDay(date) {
    return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
  }

  function startEdition(date) {
    const day = localDay(date);
    const key = 'gm-home-edition-v1';
    let visit = edition?.day === day ? edition.visit + 1 : 0;
    try {
      const last = JSON.parse(localStorage.getItem(key));
      if (last?.day === day && Number.isSafeInteger(last.visit) && last.visit >= 0) visit = Math.max(visit, last.visit + 1);
      localStorage.setItem(key, JSON.stringify({ day, visit }));
    } catch { /* Private browsing can restrict storage. Keep the in-page shuffle working. */ }
    edition = { day, visit, date };
    featuredId = null;
  }

  function refreshEdition() {
    if (document.hidden || view.shelf !== 'home' || document.querySelector('dialog[open]')) return;
    if (edition?.day !== localDay(new Date())) renderHome();
  }

  // Rental previews are public catalog cards. Only an explicit save or play
  // uses the same registration path as a title selected on the RU page.
  const rentalPreviews = new Map();
  const rentalGenres = { crime: 'Crime', action: 'Action', drama: 'Drama', family: 'Family',
    comedy: 'Comedy', horror: 'Horror', scifi: 'Sci-Fi', suspense: 'Thriller' };
  function preview(id) {
    return ru?.find(id) || rentalPreviews.get(id);
  }
  function rentals() {
    if (!ExtraCatalog || !window.GosterStoreStock) return [];
    const identity = m => m.year + '|' + normalized(m.title).replace(/[^\p{L}\p{N}]/gu, '');
    const known = new Set(movies.map(m => ExtraCatalog.imdbId(m)));
    const titles = new Set(movies.filter(m => m.type !== 'series').map(identity));
    return window.GosterStoreStock.movies.filter(m => !known.has(m.imdbId) && !titles.has(identity(m)));
  }
  function rentalCard(movie) {
    if (!rentalPreviews.has(movie.id)) {
      const data = ExtraCatalog.validate({ ...movie, genres: [rentalGenres[movie.shelf]] });
      rentalPreviews.set(movie.id, data);
    }
    return rentalPreviews.get(movie.id);
  }

  function homeModel(personal = false) {
    const now = new Date();
    if (edition?.day !== localDay(now)) startEdition(now);
    if (!personal && view.shelf === 'comedy') {
      const index = new Map(movies.map(movie => [ExtraCatalog.imdbId(movie), movie]));
      const model = window.GosterComedy.program({
        stock: window.GosterStoreStock.movies, state, cycle: comedyCycle,
        resolve: film => index.get(film.imdbId) || rentalCard(film)
      });
      model.feature = model.pool.find(f => f.id === featuredId) || model.pool[0];
      return model;
    }
    const scores = personalOrdering();
    const ordered = [...movies].sort((a, b) => scores.get(b.id) - scores.get(a.id) || a.title.localeCompare(b.title));
    const recent = playback?.recent(state) || [];
    const picks = Discovery.homePicks({
      movies, state, scores, metadata: discoveryMetadata, day: edition.day, visit: edition.visit,
      started: playback?.recent(), finished: playback?.finished(), skipped: tonight.skipped,
      stock: rentals(), shelfOf: window.GosterStoreStock?.shelf
    });
    for (const row of picks.rows) {
      if (row.id === 'rentals' || row.id === 'vault') row.films = row.films.map(rentalCard);
    }
    const pool = picks.pool;
    const feature = pool.find(movie => movie.id === featuredId) || pool[0];
    const rows = [
      { id: 'continue', title: 'Continue Watching', description: 'Open a cover for details or press ▶ to resume.', films: recent.map(id => byId.get(id)).filter(Boolean) },
      ...picks.rows.slice(0, 2),
      { id: 'watchlist', title: 'Saved for later', description: 'Your shortlist, ready when you are.', films: ordered.filter(movie => state[movie.id].watchlist).slice(0, 24) },
      ...picks.rows.slice(2),
      { id: 'possible', title: 'Does this ring a bell?', description: 'You remember something. See if the story brings it back.', films: ordered.filter(movie => state[movie.id].status === 'possible').slice(0, 10) },
      { id: 'inspo', title: 'Keep the spark', description: 'Your references for the next thing you create.', films: ordered.filter(movie => state[movie.id].inspo).slice(0, 10) }
    ].filter(row => row.films.length);
    if (!pool.length) {
      const revisits = ordered.filter(movie => state[movie.id].status === 'watched' && state[movie.id].rating !== 'disliked');
      if (revisits.length) rows.push({ id: 'revisit', title: 'From your watched library', description: 'A familiar story can still make a good night.', films: revisits.slice(0, 12) });
    }
    return { feature, pool, rows, discoveryCount: picks.count };
  }

  function createHomeCard(movie, rowId) {
    const node = el('li', 'movie-card home-card');
    node.dataset.movieId = movie.id;
    const artwork = el('div', 'poster-wrap');
    const open = button('poster-button');
    open.dataset.action = 'details';
    open.dataset.movieId = movie.id;
    open.setAttribute('aria-label', 'View ' + movie.title + ' (' + movie.year + ') story details');
    open.append(poster(movie), el('span', 'poster-gradient'));
    artwork.append(open);
    if (rowId === 'continue') {
      const resume = button('resume-strip');
      resume.dataset.action = 'play';
      resume.dataset.movieId = movie.id;
      resume.setAttribute('aria-label', 'Resume ' + movie.title + ' · ' + playback.caption(movie.id));
      const meter = el('progress');
      meter.max = 1;
      meter.value = playback.fraction(movie.id);
      resume.append(svg('play'), el('span', '', playback.caption(movie.id)), meter);
      artwork.append(resume);
    }
    const badge = el('span', 'poster-status');
    badge.setAttribute('aria-hidden', 'true');
    const bookmark = button('bookmark-button');
    bookmark.dataset.action = 'watchlist';
    bookmark.dataset.movieId = movie.id;
    bookmark.append(svg('bookmark'));
    artwork.append(badge, bookmark);
    const body = el('div', 'card-body');
    const heading = el('div', 'card-heading');
    heading.append(el('h3', 'movie-title', movie.title), el('span', 'movie-year', String(movie.year)));
    if (movie.type === 'series') heading.append(el('span', 'movie-format', 'TV show'));
    body.append(heading);
    if (rowId === 'inspo') body.append(el('p', 'home-inspo-note', state[movie.id].inspoNote || 'Saved for creative inspiration'));
    else if (runtimeText(movie)) body.append(el('p', 'home-card-meta', runtimeText(movie)));
    node.append(artwork, body);
    const card = { node, bookmark, badge, movieId: movie.id };
    homeCards.set(rowId + ':' + movie.id, card);
    return card;
  }

  function createHomeHero(movie, discoveryCount) {
    const hero = el('article', 'home-hero');
    hero.dataset.movieId = movie.id;
    hero.setAttribute('aria-labelledby', 'homeFeatureTitle');
    const ambient = el('div', 'home-hero-ambient');
    ambient.setAttribute('aria-hidden', 'true');
    const backdrop = discoveryMetadata[movie.id]?.backdrop;
    const cover = posterURL(movie);
    if (backdrop && /^https:\/\//.test(backdrop)) hero.classList.add('has-backdrop');
    if (backdrop || cover) {
      const image = el('img');
      image.src = backdrop || cover;
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      image.decoding = 'async';
      image.addEventListener('error', () => {
        hero.classList.remove('has-backdrop');
        if (backdrop && cover && backdrop !== cover) {
          image.addEventListener('error', () => image.remove(), { once: true });
          image.src = cover;
        } else image.remove();
      }, { once: true });
      ambient.append(image);
    }
    const copy = el('div', 'home-hero-copy');
    const title = el('h1', '', movie.title);
    title.id = 'homeFeatureTitle';
    const actions = el('div', 'home-hero-actions');
    if (playback) {
      const play = button('button primary', playback.caption(movie.id) ? 'Resume' : 'Play');
      play.id = 'homeFeaturePlay';
      play.dataset.action = 'play';
      play.dataset.movieId = movie.id;
      play.prepend(svg('play'));
      actions.append(play);
    }
    const details = button(playback ? 'button secondary' : 'button primary', 'Explore title');
    details.id = 'homeFeatureDetails';
    details.dataset.action = 'details';
    details.dataset.movieId = movie.id;
    details.prepend(svg('info'));
    const save = button('button secondary');
    save.id = 'homeFeatureWatchlist';
    save.dataset.action = 'watchlist';
    save.dataset.movieId = movie.id;
    save.append(svg('bookmark'), el('span', '', 'Save for later'));
    const choose = button('button secondary', 'Help me choose');
    choose.id = 'homeChooseTonight';
    choose.dataset.action = 'choose';
    choose.dataset.mood = 'any';
    choose.prepend(svg('film'));
    const surprise = button('text-button home-surprise', 'New picks');
    surprise.prepend(svg('shuffle'));
    surprise.id = 'homeFeatureNext';
    surprise.dataset.action = 'feature-next';
    surprise.disabled = homeFeaturePool.length < 2;
    actions.append(details);
    if (!playback) actions.append(choose);
    actions.append(save);
    if (discoveryCount > homeFeaturePool.length) {
      const browse = button('text-button home-browse', 'Browse ' + discoveryCount + ' picks');
      browse.id = 'homeBrowsePicks';
      browse.dataset.action = 'browse-picks';
      browse.append(svg('chevron'));
      actions.append(browse);
    }
    let description = movie.description || '';
    if (description.length > 230) description = description.slice(0, 227).replace(/\s+\S*$/, '') + '…';
    const metadata = [movie.year, movie.type === 'series' ? 'Series' : runtimeText(movie) || 'Movie'];
    const finish = finishTime(movie);
    if (finish) metadata.push(finish);
    const metaLine = el('p', 'home-hero-meta', metadata.join(' · '));
    metaLine.dataset.runtimeMovie = movie.id;
    metaLine.title = 'Approximate finish time if you start now. Different cuts may have different runtimes.';
    const eyebrow = el('p', 'home-eyebrow', view.shelf === 'comedy' ? 'Comedy night' : discoveryCount ? 'Daily picks' : 'Your collection');
    const stamp = el('time', '', edition.date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
    stamp.dateTime = new Date(edition.day * 86400000).toISOString().slice(0, 10);
    eyebrow.append(stamp);
    copy.append(eyebrow, title,
      metaLine,
      el('p', 'home-hero-note', featureReason(movie)),
      el('p', 'home-hero-description', description), actions);
    const art = el('div', 'home-hero-art');
    art.append(poster(movie, true));
    const switcher = el('div', 'home-feature-switcher');
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', 'Choose a featured title');
    switcher.dataset.tvGroup = 'feature-switcher';
    for (const candidate of homeFeaturePool) {
      const pick = button('feature-switch');
      pick.dataset.action = 'feature-select';
      pick.dataset.movieId = candidate.id;
      pick.setAttribute('aria-pressed', String(candidate.id === movie.id));
      pick.setAttribute('aria-label', 'Feature ' + candidate.title);
      const thumbnail = el('span', 'feature-switch-art');
      thumbnail.append(poster(candidate));
      const words = el('span', 'feature-switch-copy');
      words.append(el('strong', '', candidate.title), el('small', '', String(candidate.year)));
      pick.append(thumbnail, words);
      switcher.append(pick);
    }
    switcher.append(surprise);
    if (window.gmApi) switcher.append(roomControls());
    hero.append(ambient, copy, art, switcher);
    return hero;
  }

  function runtimeText(movie) {
    const metadata = discoveryMetadata[movie.id] || movie;
    const minutes = metadata?.runtimeMinutes;
    if (movie.type === 'series' || !metadata?.runtimeSource || !Number.isFinite(minutes) || minutes <= 0) return '';
    return (minutes >= 60 ? Math.floor(minutes / 60) + 'h' : '') + (minutes % 60 ? (minutes >= 60 ? ' ' : '') + minutes % 60 + 'm' : '');
  }

  function finishTime(movie) {
    if (!runtimeText(movie)) return '';
    const end = new Date(Date.now() + (discoveryMetadata[movie.id] || movie).runtimeMinutes * 60000);
    return 'Ends around ' + end.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  function featureReason(movie) {
    if (movie.custom) return (movie.genres || []).slice(0, 3).join(' · ') || 'Added to your library.';
    return ({ symbols: 'Hidden clues. Old secrets. A world worth getting lost in.', atmospheric: 'For that quiet-town, something-is-off feeling.', detectives: 'Sharp minds, small details, and a case to get pulled into.', twists: 'A story that keeps you questioning what you know.', conspiracies: 'Follow the thread. See how far the cover-up goes.', character: 'Come for the mystery. Stay for the people and the place.' })[movie.category] || 'A different world for the evening.';
  }

  function createDiscoveryBar(rows) {
    const section = el('section', 'home-discovery-bar');
    section.setAttribute('aria-labelledby', 'homeDiscoveryTitle');
    const copy = el('div', 'discovery-copy');
    const heading = el('h2', '', 'Pick a mood');
    heading.id = 'homeDiscoveryTitle';
    copy.append(heading, el('p', '', 'Pick a feeling. Get three good places to start.'));
    const controls = el('div', 'discovery-controls');
    controls.dataset.tvGroup = 'home-moods';
    if (view.shelf === 'comedy') {
      heading.textContent = 'Jump to';
      copy.querySelector('p').remove();
      for (const row of rows) {
        const control = button('mood-card');
        control.dataset.action = 'comedy-row';
        control.dataset.mood = row.id;
        control.append(el('strong', '', row.label));
        controls.append(control);
      }
      section.append(copy, controls);
      return section;
    }
    const moods = [
      ['any', 'film', 'Follow a hunch', 'A little of everything'],
      ['adventure', 'home', 'Go on an adventure', 'Clues, relics, escape'],
      ['puzzle', 'search', 'Unravel a mystery', 'One more piece of the puzzle'],
      ['people', 'maybe', 'Read between the lies', 'Clever people, hidden motives'],
      ['atmosphere', 'circle', 'Feel the atmosphere', 'Quiet places, uneasy stories']
    ];
    for (const [mood, icon, label, hint] of moods) {
      const control = button('mood-card');
      control.dataset.action = 'choose';
      control.dataset.mood = mood;
      const words = el('span');
      words.append(el('strong', '', label), el('small', '', hint));
      control.append(svg(icon), words);
      controls.append(control);
    }
    section.append(copy, controls);
    return section;
  }

  function openTonight(mood = 'any') {
    tonight.mood = mood;
    renderTonight(false);
    openDialog($('tonightDialog'));
  }

  function renderTonight(retainFocus = true) {
    if (!Discovery || !$('tonightResults')) return;
    const focused = document.activeElement;
    const previousRole = focused.closest?.('[data-discovery-role]')?.dataset.discoveryRole;
    const previousAction = focused.dataset?.action;
    const previousMovie = focused.dataset?.movieId;
    const result = Discovery.choose({ movies, state, scoreMap: personalOrdering(), metadata: discoveryMetadata,
      mood: tonight.mood, format: 'all', time: tonight.time, skipped: tonight.skipped });
    tonight.choices = result.choices;
    for (const control of document.querySelectorAll('[data-tonight-mood]')) control.setAttribute('aria-pressed', String(control.dataset.tonightMood === tonight.mood));
    for (const control of document.querySelectorAll('[data-tonight-time]')) control.setAttribute('aria-pressed', String(control.dataset.tonightTime === tonight.time));
    const fragment = document.createDocumentFragment();
    const labels = { safe: 'In your element', stretch: 'A different angle', wildcard: 'A little unexpected' };
    for (const choice of result.choices) {
      const movie = byId.get(choice.id);
      if (!movie) continue;
      const card = el('article', 'tonight-card discovery-card');
      card.dataset.movieId = movie.id;
      card.dataset.discoveryRole = choice.role;
      const route = el('p', 'tonight-route', labels[choice.role] || choice.label);
      const art = button('tonight-art');
      art.dataset.action = 'details';
      art.dataset.movieId = movie.id;
      art.setAttribute('aria-label', 'Explore ' + movie.title);
      art.append(poster(movie, true));
      const body = el('div', 'tonight-card-body');
      body.append(el('h3', '', movie.title));
      const meta = [movie.year, movie.type === 'series' ? 'Series' : runtimeText(movie) || 'Movie'];
      const finish = finishTime(movie);
      if (finish) meta.push(finish);
      const metaLine = el('p', 'tonight-meta', meta.join(' · '));
      metaLine.dataset.runtimeMovie = movie.id;
      metaLine.title = 'Approximate finish time if you start now. Different cuts may have different runtimes.';
      body.append(metaLine, el('p', 'tonight-reason', choice.reason));
      body.append(el('p', 'tonight-status', state[movie.id].status === 'unwatched' ? 'You marked this not watched' : 'Viewing status not checked yet'));
      const actions = el('div', 'tonight-actions');
      const detail = button('button primary', 'Explore title');
      detail.dataset.action = 'details';
      const save = button('button secondary');
      save.dataset.action = 'watchlist';
      save.setAttribute('aria-pressed', String(state[movie.id].watchlist));
      save.append(svg('bookmark'), el('span', '', state[movie.id].watchlist ? 'Saved' : 'Save'));
      const skip = button('text-button', 'Not tonight');
      skip.dataset.action = 'skip';
      for (const control of [detail, save, skip]) control.dataset.movieId = movie.id;
      actions.append(detail, save, skip);
      body.append(actions);
      card.append(route, art, body);
      fragment.append(card);
    }
    if (!result.choices.length) {
      const empty = el('div', 'tonight-empty');
      empty.append(el('h3', '', 'Let’s widen the search.'), el('p', '', result.emptyReason || 'Nothing fits these choices right now. Try another mood or a little more time.'));
      const reset = button('button primary', 'Show all directions');
      reset.dataset.action = 'reset-tonight';
      empty.append(reset);
      fragment.append(empty);
    }
    $('tonightResults').replaceChildren(fragment);
    $('tonightSummary').textContent = result.eligibleCount + ' matching ' + (result.eligibleCount === 1 ? 'title' : 'titles') + (tonight.time === 'under120' || tonight.time === 'under100' ? ' · Timed picks use verified film runtimes.' : ' · Your watched and possibly watched titles stay out.') + (tonight.skipped.size ? ' ' + tonight.skipped.size + ' set aside for this visit.' : '');
    $('tonightReset').hidden = tonight.skipped.size === 0;
    $('tonightRefresh').disabled = result.eligibleCount <= result.choices.length;
    if (retainFocus && previousRole && !focused.isConnected && $('tonightDialog').open && !$('filmDialog').open) {
      const candidates = [...$('tonightResults').querySelectorAll('[data-action]')];
      const exact = candidates.find(node => node.dataset.movieId === previousMovie && node.dataset.action === previousAction);
      const sameRole = candidates.find(node => node.closest('[data-discovery-role]')?.dataset.discoveryRole === previousRole && node.dataset.action === previousAction);
      const fallback = $('tonightResults').querySelector('[data-action="reset-tonight"]') || candidates.find(node => !node.disabled) || (!$('tonightReset').hidden ? $('tonightReset') : $('tonightDialog').querySelector('[data-close]'));
      (exact || sameRole || fallback)?.focus({ preventScroll: true });
    }
  }

  function skipTonight(id) {
    if (!byId.has(id)) return;
    tonight.skipped.add(id);
    render({ retainFocus: true });
    toast('Set aside for this visit. Your viewing history hasn’t changed.', () => {
      tonight.skipped.delete(id);
      render({ retainFocus: true });
    });
  }

  let shelfRows = [];
  async function browseShelf(trigger = document.activeElement) {
    const home = !$('homeScreen').hidden;
    if (!window.gmApi || (!home && $('libraryScreen').hidden)) return;
    const row = trigger?.closest('.home-row')?.dataset.rowId;
    const initial = trigger?.closest('.movie-card')?.dataset.movieId;
    const groups = shelfRows.filter(group => group.films.length);
    if (!groups.length) return;
    const index = Math.max(0, groups.findIndex(group => group.id === row || (!row && group.films.some(m => m.id === initial))));
    try {
      const {openShelf} = await import('./screening.js');
      openShelf({groups,index,initial,trigger,poster,details:openFilm,
        play: playback && (movie => playback.play(movie)),saved:id=>state[id]?.watchlist,
        bookmark:toggleWatchlist,caption:id=>playback?.caption(id),minutes:runtimeText});
    } catch { toast('The 3D shelf could not open. You can still browse the covers here.'); }
  }
  function shelfButton(short = false) {
    const b = button('shelf-trigger' + (short ? ' compact' : ''), '3D shelf');
    b.prepend(svg('shelf'));
    b.dataset.action = 'cabinet';
    b.setAttribute('aria-haspopup', 'dialog');
    return b;
  }
  function roomControls() {
    const bar = el('div','studio-shortcuts');
    const browse = shelfButton();
    browse.id = 'homeShelf';
    const rooms = button('shelf-trigger','Rooms');
    rooms.dataset.action = 'rooms';
    rooms.prepend(svg('grid'));
    const torrent = button('shelf-trigger','Open torrent');
    torrent.dataset.action = 'torrent';
    torrent.prepend(svg('plus'));
    bar.append(browse,rooms,torrent);
    return bar;
  }
  window.gmBrowseShelf = browseShelf;
  if (document.querySelector('meta[name="goster-desktop"]')) {
    window.gmHomeLibrary = {
      rows: () => homeModel(true).rows, details: openFilm, poster,
      minutes:runtimeText, play:movie=>playback?.play(movie),
      caption: id => playback?.caption(id), saved: id => state[id]?.watchlist,
      bookmark: toggleWatchlist,
    };
  }
  function renderHome() {
    const model = homeModel();
    shelfRows = model.rows;
    featuredId = model.feature?.id || null;
    homeFeaturePool = model.pool;
    const screen = $('homeScreen');
    const focused = document.activeElement;
    const oldFocus = screen.contains(focused) ? {
      id: focused.id,
      row: focused.closest('[data-row-id]')?.dataset.rowId,
      movie: focused.dataset.movieId,
      action: focused.dataset.action,
      mood: focused.dataset.mood
    } : null;
    const key = JSON.stringify([edition.day, homeFeaturePool.map(movie => movie.id),
      model.rows.map(row => [row.id, row.title, row.description, row.films.map(movie => movie.id)])]);
    visibleIds = [...new Set([featuredId, ...model.rows.flatMap(row => row.films.map(movie => movie.id))].filter(Boolean))];
    if (key !== homeRenderKey) {
      const scrollPositions = new Map([...screen.querySelectorAll('.home-row')].map(row => [row.dataset.rowId, row.querySelector('.home-rail')?.scrollLeft || 0]));
      const fragment = document.createDocumentFragment();
      homeCards.clear();
      railObserver?.disconnect();
      if (model.feature) fragment.append(createHomeHero(model.feature, model.discoveryCount));
      fragment.append(createDiscoveryBar(model.rows));
      for (const row of model.rows) {
        const section = el('section', 'home-row');
        section.id = 'home-row-' + row.id;
        section.dataset.homeRow = row.id;
        section.dataset.rowId = row.id;
        const heading = el('div', 'home-row-heading');
        const copy = el('div');
        const title = el('h2', '', row.title);
        title.id = section.id + '-title';
        title.append(el('span', 'home-pick-count', String(row.films.length)));
        copy.append(title, el('p', '', row.description));
        const controls = el('div', 'home-row-controls');
        const previous = button('icon-button');
        const next = button('icon-button');
        for (const [control, direction, icon] of [[previous, -1, 'back'], [next, 1, 'next']]) {
          control.dataset.action = 'row-scroll';
          control.dataset.direction = String(direction);
          control.setAttribute('aria-label', (direction < 0 ? 'Previous' : 'Next') + ' titles in ' + row.title);
          control.append(svg(icon));
        }
        controls.append(previous, next);
        if (window.gmApi) controls.insertBefore(shelfButton(true), next);
        heading.append(copy, controls);
        const rail = el('ul', 'home-rail');
        rail.setAttribute('aria-labelledby', title.id);
        for (const movie of row.films) rail.append(createHomeCard(movie, row.id).node);
        section.append(heading, rail);
        fragment.append(section);
        const updateArrows = () => refreshRail(rail);
        rail.addEventListener('scroll', updateArrows, { passive: true });
        railObserver?.observe(rail);
        if (rail.firstElementChild) railObserver?.observe(rail.firstElementChild);
        requestAnimationFrame(() => { rail.scrollLeft = scrollPositions.get(row.id) || 0; updateArrows(); });
      }
      screen.replaceChildren(fragment);
      window.GosterLooks?.prepareRows(screen);
      homeRenderKey = key;
    } else if (model.feature && screen.querySelector('.home-hero')?.dataset.movieId !== featuredId) {
      // Changing the feature must not rebuild several hundred covers.
      screen.querySelector('.home-hero').replaceWith(createHomeHero(model.feature, model.discoveryCount));
      window.GosterLooks?.prepareRows(screen);
    }
    for (const card of homeCards.values()) {
      const movie = byId.get(card.movieId) || preview(card.movieId);
      const entry = state[card.movieId] || { status: 'unmarked', watchlist: false };
      card.node.dataset.status = entry.status;
      card.bookmark.setAttribute('aria-pressed', String(entry.watchlist));
      card.bookmark.setAttribute('aria-label', movie.title + (entry.watchlist ? ', remove from watchlist' : ', save to watchlist'));
      card.badge.hidden = entry.status === 'unmarked';
      card.badge.dataset.status = entry.status;
      card.badge.replaceChildren(svg(statusIcons[entry.status]), document.createTextNode(statusLabels[entry.status]));
      const inspiration = card.node.querySelector('.home-inspo-note');
      if (inspiration) inspiration.textContent = entry.inspoNote || 'Saved for creative inspiration';
    }
    const featureSave = $('homeFeatureWatchlist');
    if (featureSave && featuredId) {
      featureSave.setAttribute('aria-pressed', String(Boolean(state[featuredId]?.watchlist)));
      featureSave.querySelector('span').textContent = state[featuredId]?.watchlist ? 'Saved for later' : 'Save for later';
    }
    if (oldFocus && !focused.isConnected) {
      const row = oldFocus.row && $('home-row-' + oldFocus.row);
      const target = (oldFocus.id && $(oldFocus.id)) || [...(row || screen).querySelectorAll('[data-action]')].find(control => control.dataset.movieId === oldFocus.movie && control.dataset.action === oldFocus.action && (!oldFocus.mood || control.dataset.mood === oldFocus.mood));
      (target || $('homeFeatureDetails'))?.focus({ preventScroll: true });
    }
  }

  function goHome() {
    view.shelf = 'home';
    view.query = '';
    view.category = 'all';
    view.type = 'all';
    view.reaction = 'all';
    $('filmSearch').value = '';
    render({ announce: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    window.dispatchEvent(new CustomEvent('gostermovies:navigate', { detail: { home: true } }));
  }

  function surpriseFeature() {
    if (homeFeaturePool.length < 2) return;
    if (view.shelf === 'comedy') { comedyCycle++; featuredId = null; }
    else startEdition(new Date());
    render({ retainFocus: true });
    $('resultAnnouncement').textContent = 'Now featuring ' + (byId.get(featuredId) || preview(featuredId)).title + '. Explore title for the story.';
  }

  function filteredMovies() {
    const words = normalized(view.query.trim()).split(/\s+/).filter(Boolean);
    const result = movies.filter(movie => {
      const entry = state[movie.id];
      const shelfMatch = view.shelf === 'all'
        || view.shelf === entry.status
        || (view.shelf === 'watchlist' && entry.watchlist)
        || (view.shelf === 'inspo' && entry.inspo)
        || (view.shelf === 'new' && movie.added && Discovery.recommendable(entry));
      return shelfMatch
        && (view.category === 'all' || (view.category === 'from-store' ? movie.custom : !movie.custom && view.category === movie.category))
        && (view.type === 'all' || view.type === (movie.type || 'movie'))
        && (view.reaction === 'all' || (entry.status === 'watched' && entry.rating === view.reaction))
        && (view.shelf !== 'inspo' || view.inspoTag === 'all' || (entry.inspoTags || []).includes(view.inspoTag))
        && words.every(word => (searchIndex.get(movie.id) + (view.shelf === 'inspo' ? ' ' + normalized(entry.inspoNote || '') + ' ' + (entry.inspoTags || []).map(tag => normalized(inspoTagLabels[tag])).join(' ') : '')).includes(word));
    });
    if (view.sort === 'for-you') { const ranks = personalOrdering(); result.sort((a, b) => ranks.get(b.id) - ranks.get(a.id) || a.title.localeCompare(b.title) || b.year - a.year); }
    if (view.sort === 'title') result.sort((a, b) => a.title.localeCompare(b.title));
    if (view.sort === 'newest') result.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
    if (view.sort === 'oldest') result.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
    return result;
  }

  function render({ retainFocus = false, announce = false } = {}) {
    const focused = retainFocus ? document.activeElement : null;
    const focusId = focused?.dataset?.movieId;
    const focusAction = focused?.dataset?.action;
    const focusRating = focused?.dataset?.rating;
    const oldIndex = focusId ? visibleIds.indexOf(focusId) : -1;
    const counts = State.counts(state);
    counts.inspo = movies.filter(movie => state[movie.id].inspo).length;
    counts.new = movies.filter(movie => movie.added && Discovery.recommendable(state[movie.id])).length;
    for (const node of document.querySelectorAll('[data-count]')) node.textContent = String(counts[node.dataset.count] || 0);
    for (const node of $('shelfNav').querySelectorAll('[data-shelf]')) {
      const active = node.dataset.shelf === view.shelf;
      node.classList.toggle('active', active);
      if (active) node.setAttribute('aria-current', 'page');
      else node.removeAttribute('aria-current');
    }
    // On a narrow screen the menu scrolls sideways. Keep the open page in sight.
    const here = $('shelfNav').querySelector('.primary-shelves .active'), row = here?.parentElement;
    if (row && row.scrollWidth > row.clientWidth + 1) row.scrollLeft = here.offsetLeft - row.offsetLeft - (row.clientWidth - here.offsetWidth) / 2;
    const copy = shelfCopy[view.shelf];
    $('pageEyebrow').textContent = copy[0];
    $('pageTitle').textContent = copy[1];
    $('pageDescription').textContent = copy[2];
    $('totalCount').textContent = String(movies.length);
    $('clearSearch').hidden = !view.query;
    $('clearFilters').hidden = !view.query && view.category === 'all' && view.reaction === 'all' && view.type === 'all' && (view.shelf !== 'inspo' || view.inspoTag === 'all');
    $('typeFilter').value = view.type;
    $('categoryFilter').value = view.category;
    $('reactionFilter').value = view.reaction;
    $('filmSort').value = view.sort;
    if ($('inspoFilter')) $('inspoFilter').value = view.inspoTag;
    if ($('inspoFilterField')) $('inspoFilterField').hidden = view.shelf !== 'inspo';
    $('gridView').setAttribute('aria-pressed', String(!view.detailed));
    $('listView').setAttribute('aria-pressed', String(view.detailed));
    $('collection').classList.toggle('detailed', view.detailed);
    $('saveStatus').textContent = saved.canSave ? (window.gmSynced ? 'Saved on this PC' : 'Saved in this browser') : 'Export to keep your changes';
    $('saveStatus').closest('.saved-indicator').classList.toggle('is-warning', !saved.canSave);
    $('storageWarning').hidden = !saved.warning;
    $('storageWarning').textContent = saved.warning || '';
    $('historyNotice').hidden = !saved.notice || saved.notice === 'Change saved.' || (migrated && !migrationDismissed);
    $('historyNotice').textContent = saved.notice || '';
    $('restoreList').hidden = !saved.restoreAvailable;
    $('recoveryExport').hidden = saved.canSave;
    $('migrationNotice').hidden = !migrated || migrationDismissed;
    if (migrated && !migrationDismissed) {
      $('migrationNotice').querySelector('span').textContent = 'Your existing history was loaded: ' + counts.watched + ' watched, ' + counts.watchlist + ' on your watchlist. The original saved copy is still available.';
    }
    const home = view.shelf === 'home' || view.shelf === 'comedy';
    document.body.classList.toggle('comedy-view', view.shelf === 'comedy');
    const inStore = view.shelf === 'store';
    const inVibe = view.shelf === 'vibe';
    const inRU = view.shelf === 'ru';
    const inOffline = view.shelf === 'offline';
    const searching = catalogSearch?.update(view);
    $('homeScreen').hidden = !home;
    window.GosterLooks?.followSection?.(view.shelf);
    $('libraryScreen').hidden = home || inStore || inVibe || inRU || inOffline;
    $('ruScreen').hidden = !inRU;
    document.body.classList.toggle('ru-view', inRU);
    $('offlineScreen').hidden = !inOffline;
    document.body.classList.toggle('offline-view', inOffline);
    if (!inOffline) offline?.hide();
    $('vibeScreen').hidden = !inVibe;
    if ($('videoStoreScreen')) $('videoStoreScreen').hidden = !inStore;
    document.body.classList.toggle('home-view', home);
    document.body.classList.toggle('inspo-view', view.shelf === 'inspo');
    document.body.classList.toggle('store-view', inStore);
    document.body.classList.toggle('vibe-view', inVibe);
    if (!inVibe) vibe?.hide();
    if (!inStore) videoStore?.hide?.();
    if ($('tonightDialog')?.open) renderTonight();
    if (inRU) {
      ru ??= window.GosterRUScreen.mount($('ruScreen'), {
        getState: () => state,
        open(id, ids) {
          visibleIds = ids;
          openFilm(id);
        },
        browse(query) {
          $('shelfNav').querySelector('[data-shelf=all]').click();
          if (query) {
            $('filmSearch').value = query;
            $('filmSearch').dispatchEvent(new Event('input', { bubbles: true }));
          }
        },
      });
      ru.show();
      if (activeFilm && $('filmDialog').open) updateFilmState();
      if (announce) $('resultAnnouncement').textContent = 'RU. Russian movies, series and documentaries.';
      return;
    }
    if (inOffline) {
      offline ??= window.GosterOffline.mount($('offlineScreen'), {
        find: (id) => byId.get(id) || preview(id),
        poster: posterURL,
        open: (id, selection) => openFilm(id, false, selection),
        browse: () => $('shelfNav').querySelector('[data-shelf=all]').click(),
        suggest: () => {
          const scores = personalOrdering(), films = movies.filter(movie => movie.type !== 'series' && state[movie.id].status !== 'watched');
          const saved = films.filter(movie => state[movie.id].watchlist), ids = new Set(saved.map(movie => movie.id));
          const fits = films.filter(movie => !ids.has(movie.id) && Discovery.recommendable(state[movie.id]));
          const best = (list, why) => list.sort((a, b) => scores.get(b.id) - scores.get(a.id) || a.title.localeCompare(b.title)).map(movie => ({id: movie.id, why}));
          return [...best(saved, 'saved for later'), ...best(fits, 'fits your taste')].slice(0, 40);
        },
      });
      offline.show(offlineTab, offlineTopic);
      offlineTab = offlineTopic = null;
      if (activeFilm && $('filmDialog').open) updateFilmState();
      if (announce) $('resultAnnouncement').textContent = 'Offline. Saved films and the survival guide.';
      return;
    }
    if (inStore) { renderVideoStore(); return; }
    if (inVibe) {
      vibe ??= window.GosterVibe.mount($('vibeScreen'), {
        movies, getState: () => state, metadata: discoveryMetadata, openFilm, posterURL,
        browse: () => $('shelfNav').querySelector('[data-shelf="all"]').click()
      });
      vibe.show();
      if (activeFilm && $('filmDialog').open) updateFilmState();
      if (announce) $('resultAnnouncement').textContent = 'VIBE. Choose a cloud to find a movie.';
      return;
    }
    if (home) {
      renderHome();
      if (activeFilm && $('filmDialog').open) updateFilmState();
      if (announce) $('resultAnnouncement').textContent = (view.shelf === 'comedy' ? 'Comedy night. ' : 'Home. ') +
        'Featured film is ' + ((byId.get(featuredId) || preview(featuredId))?.title || 'your collection') + '.';
      return;
    }
    const displayed = filteredMovies();
    // Home has its own lightweight posters. Build full library cards with
    // their status editors only when the corresponding titles are in view.
    displayed.forEach((movie, index) => {
      if (!cards.has(movie.id)) cards.set(movie.id, createCard(movie, index));
      updateCard(movie);
    });
    const grouped = view.shelf === 'all';
    const sections = grouped
      ? ['watched', 'possible', 'unwatched', 'unmarked'].map(status => ({ status, films: displayed.filter(movie => state[movie.id].status === status) }))
      : [{ status: view.shelf, films: displayed }];
    $('libraryShelf').hidden = !window.gmApi;
    $('libraryShelf').disabled = !displayed.length;
    shelfRows = sections.map(({status,films}) => ({id:status,title:statusLabels[status] || $('pageTitle').textContent,films}));
    const hasFilter = Boolean(view.query || view.category !== 'all' || view.reaction !== 'all' || view.type !== 'all' || (view.shelf === 'inspo' && view.inspoTag !== 'all'));
    const nextKey = JSON.stringify([view.shelf, hasFilter, sections.map(section => [section.status, section.films.map(movie => movie.id)])]);
    visibleIds = sections.flatMap(section => section.films.map(movie => movie.id));
    if (nextKey !== renderKey) {
      const fragment = document.createDocumentFragment();
      for (const section of sections) {
        if (!section.films.length && (!grouped || hasFilter)) continue;
        const wrapper = el('section', 'shelf-section');
        wrapper.dataset.status = section.status;
        if (grouped) {
          const heading = el('div', 'shelf-heading');
          const icon = el('span', 'shelf-icon');
          icon.append(svg(statusIcons[section.status]));
          const text = el('div');
          const title = el('h2', '', statusLabels[section.status]);
          title.append(el('span', 'section-count', String(section.films.length)));
          text.append(title, el('p', '', shelfHints[section.status]));
          heading.append(icon, text);
          wrapper.append(heading);
        }
        if (section.films.length) {
          const grid = el('ul', 'movie-grid');
          grid.setAttribute('aria-label', statusLabels[section.status] || shelfCopy[view.shelf][1].replace(/\.$/, ''));
          for (const movie of section.films) grid.append(cards.get(movie.id).node);
          wrapper.append(grid);
        } else {
          const emptyCopy = {
            watched: 'Mark a film Watched to start building your history.',
            possible: 'Choose Possibly watched when a title sounds familiar.',
            unwatched: 'Choose Not watched for a film you know you haven’t seen.',
            unmarked: 'Every film has a place. Nice and organized.'
          };
          wrapper.append(el('p', 'shelf-empty', emptyCopy[section.status]));
        }
        fragment.append(wrapper);
      }
      $('collection').replaceChildren(fragment);
      renderKey = nextKey;
    }
    const shownCounts = State.counts(Object.fromEntries(displayed.map(movie => [movie.id, state[movie.id]])));
    $('resultsCount').textContent = displayed.length + ' ' + (displayed.length === 1 ? 'title' : 'titles') + (view.shelf === 'all' ? ' · ' + shownCounts.watched + ' watched · ' + shownCounts.possible + ' possibly watched' : '');
    $('emptyState').hidden = Boolean(searching) || displayed.length > 0 || (grouped && !hasFilter);
    if (!displayed.length) {
      $('emptyTitle').textContent = hasFilter ? 'No matching films.' : 'Nothing on this shelf yet.';
      $('emptyDescription').textContent = hasFilter
        ? 'Try a different title, actor, story detail, or filter.'
        : view.shelf === 'watchlist' ? 'Tap the bookmark on a cover to save it for later.'
        : view.shelf === 'inspo' ? 'Open a title and choose Save for Inspo. Keep the lighting, styling, scenes, and ideas you want to come back to.'
        : view.shelf === 'possible' ? 'Choose Possibly watched on any film that sounds familiar.'
        : view.shelf === 'unwatched' ? 'Choose Not watched on films you know you haven’t seen. Unchecked films stay under Not sorted yet.'
        : 'Choose a viewing status on a film to place it here.';
    }
    if (retainFocus && focusId && focusAction && !focused.isConnected) {
      const nextId = visibleIds.includes(focusId) ? focusId : visibleIds[Math.min(Math.max(oldIndex, 0), visibleIds.length - 1)];
      let selector = '[data-action="' + focusAction + '"]';
      if (focusRating) selector += '[data-rating="' + focusRating + '"]';
      const target = nextId && cards.get(nextId)?.node.querySelector(selector);
      (target || $('filmSearch')).focus({ preventScroll: true });
    }
    if (activeFilm && $('filmDialog').open) updateFilmState();
    if (announce) {
      clearTimeout(announcementTimer);
      announcementTimer = setTimeout(() => {
        $('resultAnnouncement').textContent = displayed.length + ' titles shown. ' + shownCounts.watched + ' watched, ' + shownCounts.possible + ' possibly watched.';
      }, 180);
    }
  }

  function changeMovie(id, patch, message) {
    if (!state[id]) return;
    const optionalDefaults = { inspo: false, inspoNote: '', inspoTags: [] };
    const before = Object.fromEntries(Object.keys(patch).map(key => [key, state[id][key] === undefined && Object.hasOwn(optionalDefaults, key) ? optionalDefaults[key] : state[id][key]]));
    adopt(store.change(id, patch));
    render({ retainFocus: true, announce: true });
    toast(message + (saved.canSave ? '' : ' Export a backup to keep this change.'), () => {
      adopt(store.change(id, before));
      render({ retainFocus: true, announce: true });
      toast('Change undone.' + (saved.canSave ? '' : ' This tab is not saving to your browser.'));
    });
  }

  // A shelf preview stays outside the archive until the viewer takes an
  // action. Use the same catalog registration as search, including PC sync.
  function ensureEntry(id) {
    if (state[id]) return true;
    const entry = preview(id);
    if (!entry) return false;
    try {
      registerCatalogEntries([entry]);
      return Boolean(state[id]);
    } catch (error) {
      toast(error.message);
      return false;
    }
  }

  function setStatus(id, status) {
    if (!Object.hasOwn(statusLabels, status) || !ensureEntry(id)) return;
    changeMovie(id, { status }, byId.get(id).title + ' → ' + statusLabels[status] + '.');
  }

  function toggleWatchlist(id) {
    if (!ensureEntry(id)) return;
    const next = !state[id].watchlist;
    changeMovie(id, { watchlist: next }, byId.get(id).title + (next ? ' saved for later.' : ' removed from your watchlist.'));
  }

  function toggleInspo(id) {
    if (!ensureEntry(id)) return;
    saveInspoDraft();
    const next = !state[id].inspo;
    changeMovie(id, { inspo: next }, byId.get(id).title + (next ? ' saved for Inspo.' : ' removed from Inspo.'));
    if (next && activeFilm === id) $('inspoNoteStatus').textContent = 'Add a thought or a tag. Your viewing status stays the same.';
  }

  function saveInspoDraft() {
    clearTimeout(inspoSaveTimer);
    if (!inspoDraftDirty || !inspoDraftId || !state[inspoDraftId] || !$('inspoNote')) return;
    const id = inspoDraftId;
    const note = $('inspoNote').value.slice(0, 2000);
    inspoDraftDirty = false;
    if (note !== (state[id].inspoNote || '')) {
      adopt(store.change(id, { inspoNote: note }));
      render({ retainFocus: true });
    }
    if ($('inspoNoteStatus')) $('inspoNoteStatus').textContent = saved.canSave ? 'Note saved in this browser.' : 'Note kept in this tab. Export a backup to keep it.';
  }

  function toggleInspoTag(tag) {
    if (!activeFilm || !Object.hasOwn(inspoTagLabels, tag)) return;
    saveInspoDraft();
    const tags = [...(state[activeFilm].inspoTags || [])];
    const next = tags.includes(tag) ? tags.filter(value => value !== tag) : [...tags, tag];
    changeMovie(activeFilm, { inspoTags: next }, 'Inspiration tags updated.');
  }

  function toggleRating(id, rating) {
    if (!state[id] || !reactions.some(reaction => reaction.value === rating)) return;
    const next = state[id].rating === rating ? null : rating;
    const patch = { rating: next };
    if (next) patch.status = 'watched';
    changeMovie(id, patch, next ? 'Reaction saved for ' + byId.get(id).title + '.' : 'Reaction cleared for ' + byId.get(id).title + '.');
  }

  function toast(message, undo = null) {
    clearTimeout(toastTimer);
    undoAction = undo;
    $('toastMessage').textContent = message;
    $('toastUndo').hidden = !undo;
    $('toast').hidden = false;
    toastTimer = setTimeout(hideToast, undo ? 9000 : 6500);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    $('toast').hidden = true;
    undoAction = null;
  }

  function openDialog(dialog) {
    $('toolsMenu').open = false;
    hideToast();
    if (!dialog.open) dialog.showModal();
  }

  function openFilm(id, keepSequence = false, selection) {
    const movie = byId.get(id) || preview(id);
    if (!movie) return;
    const entry = state[id] || State.blank([movie], false)[id];
    saveInspoDraft();
    if (!keepSequence) filmSequence = visibleIds.includes(id) ? [...visibleIds] : [id];
    activeFilm = id;
    $('continueMessage').textContent = '';
    inspoDraftId = id;
    inspoDraftDirty = false;
    ratingsRevealed = false;
    $('detailPoster').replaceChildren(poster(movie, true));
    $('detailTheme').textContent = movie.custom ? (movie.genres || []).slice(0, 3).join(' · ') || 'Added to your library' : categoryMap.get(movie.category)?.name || '';
    const russian = view.shelf === 'ru' && ru?.label(id);
    $('filmTitle').textContent = russian || movie.title;
    $('detailMeta').textContent = [...(russian && russian !== movie.title ? [movie.title] : []), (russian && ru.year(id)) || movie.year, movie.type === 'series' ? 'TV show' : runtimeText(movie) || 'Movie', ...(catalogSearch?.details ? [] : movie.cast || [])].join(' · ');
    if ($('detailRecognition')) $('detailRecognition').open = Boolean(playback?.caption(id)) || entry.status === 'possible' || ['possible', 'unmarked'].includes(view.shelf);
    let note = $('filmPersonalNote');
    if (!note) { note = el('p', 'personal-note'); note.id = 'filmPersonalNote'; $('detailMeta').after(note); }
    note.textContent = entry.note ?? personalNotes.get(movie.id) ?? '';
    note.hidden = true;
    $('detailDescription').textContent = movie.description || '';
    $('detailCues').replaceChildren(...(movie.recognition || []).map(cue => el('span', '', cue)));
    $('detailRatings').replaceChildren(...ratingButtons(movie, true));
    $('detailPrimewire').href = primewireURL(movie);
    $('detailPrimewire').classList.replace('primary', 'secondary');
    $('detailPCLaunch').hidden = Boolean(playback);
    $('detailPCLink').href = 'http://127.0.0.1:8080/' + (movie.custom ? '' : '#title=' + encodeURIComponent(movie.id));
    playback?.details(movie, false, selection);
    if (playback) window.GosterOffline?.detail(movie);
    safeLink($('filmSource'), movie.descriptionSource || movie.source);
    safeLink($('posterSource'), window.GosterArtwork?.source?.(movie) || movie.posterSource || movie.source);
    let runtimeSource = $('runtimeSource');
    if (!runtimeSource) {
      runtimeSource = el('a'); runtimeSource.id = 'runtimeSource'; runtimeSource.target = '_blank'; runtimeSource.rel = 'noopener noreferrer'; runtimeSource.textContent = 'Runtime reference'; $('filmSource').parentElement.append(runtimeSource);
    }
    safeLink(runtimeSource, discoveryMetadata[id]?.runtimeSource);
    updateFilmState();
    openDialog($('filmDialog'));
    catalogSearch?.details?.(movie, $('filmDialog'));
    $('filmDialog').scrollTop = 0;
    if (playback && !keepSequence) $('detailPlay').focus({ preventScroll: true });
  }

  function openLinkedTitle() {
    if (!linkedTitle) return;
    // A desktop link may point at stock outside the personal archive.
    // Reuse the catalogue preview. Browsing never saves a title.
    if (!byId.has(linkedTitle) && !preview(linkedTitle) && ExtraCatalog && /^imdb-tt\d{7,10}$/.test(linkedTitle)) {
      const stock = window.GosterComedy?.movies.find(m => m.id === linkedTitle)
        || window.GosterStoreStock?.movies.find(m => m.id === linkedTitle);
      const russian = window.GosterRU?.find(m => 'imdb-' + m.imdbId === linkedTitle);
      try {
        if (stock) rentalCard(stock);
        else if (russian) rentalPreviews.set(linkedTitle, ExtraCatalog.validate({
          ...russian, poster: 'https://images.metahub.space/poster/small/' + russian.imdbId + '/img',
        }));
      } catch { return; }
    }
    if (!byId.has(linkedTitle) && !preview(linkedTitle)) return;
    const id = linkedTitle;
    linkedTitle = null;
    openFilm(id);
  }

  async function changeContinue() {
    const id = activeFilm;
    if (!id || !playback || playback.shelfBusy(id)) return;
    const message = $('continueMessage');
    message.className = 'sr-only';
    message.textContent = '';
    $('detailContinue').setAttribute('aria-busy', 'true');
    try {
      const removing = await playback.changeShelf(id);
      if (activeFilm === id) message.textContent = removing
        ? 'Removed from Continue Watching. Your place and viewing status are saved.'
        : 'Restored to Continue Watching.';
    } catch (error) {
      if (activeFilm === id) {
        message.className = 'continue-error';
        message.textContent = error.status === 409 ? 'Your place changed on another device. Check it and try again.'
          : 'Couldn’t confirm the change with the PC. Please try again.';
      }
    } finally {
      if (activeFilm === id) $('detailContinue').setAttribute('aria-busy', 'false');
    }
  }

  function updateFilmState() {
    const entry = state[activeFilm] || (preview(activeFilm) && { status: 'unmarked', watchlist: false });
    if (!entry) return;
    $('detailStatus').value = entry.status;
    const mark = $('detailMarkWatched');
    mark.hidden = !playback?.caption(activeFilm);
    mark.setAttribute('aria-pressed', String(entry.status === 'watched'));
    mark.querySelector('span').textContent = entry.status === 'watched' ? 'Watched' :
      byId.get(activeFilm)?.type === 'series' ? 'Mark series watched' : 'Mark watched';
    const shelf = playback?.shelfState(activeFilm, entry.status);
    const removed = shelf === 'removed';
    $('detailContinue').hidden = !shelf;
    $('detailContinue').classList.toggle('removed', removed);
    $('detailContinue').setAttribute('aria-busy', String(Boolean(playback?.shelfBusy(activeFilm))));
    $('continueAction').textContent = removed ? 'Restore to Continue Watching' : 'Remove from Continue Watching';
    $('continueHint').textContent = removed ? 'Removed · Your place is saved' : 'Keep my place and status';
    for (const control of document.querySelectorAll('[data-detail-status]')) control.setAttribute('aria-pressed', String(control.dataset.detailStatus === entry.status));
    $('detailStatus').closest('.detail-status-block').dataset.status = entry.status;
    $('detailRatingBlock').hidden = entry.status !== 'watched' || !ratingsRevealed;
    $('revealRatings').hidden = entry.status !== 'watched';
    $('revealRatings').setAttribute('aria-expanded', String(ratingsRevealed));
    $('revealRatings').textContent = ratingsRevealed ? 'Hide my rating' : 'Reveal my rating';
    const note = $('filmPersonalNote');
    if (note) { note.textContent = entry.note ?? personalNotes.get(activeFilm) ?? ''; note.hidden = !ratingsRevealed || !note.textContent; }
    for (const control of $('detailRatings').querySelectorAll('[data-rating]')) {
      control.setAttribute('aria-pressed', String(entry.status === 'watched' && entry.rating === control.dataset.rating));
    }
    $('detailWatchlist').setAttribute('aria-pressed', String(entry.watchlist));
    $('detailWatchlist').querySelector('span').textContent = entry.watchlist ? 'Saved for later' : 'Save for later';
    const inspiration = $('detailInspo');
    if (inspiration) {
      inspiration.setAttribute('aria-pressed', String(Boolean(entry.inspo)));
      inspiration.replaceChildren(svg('inspo'), el('span', '', entry.inspo ? 'Saved for Inspo' : 'Save for Inspo'));
      $('detailInspoEditor').hidden = !entry.inspo;
      if (!inspoDraftDirty || inspoDraftId !== activeFilm) $('inspoNote').value = entry.inspoNote || '';
      for (const tag of $('inspoTags').querySelectorAll('[data-inspo-tag]')) tag.setAttribute('aria-pressed', String((entry.inspoTags || []).includes(tag.dataset.inspoTag)));
      if (!inspoDraftDirty) $('inspoNoteStatus').textContent = saved.canSave ? 'Notes save automatically in this browser.' : 'Export a backup to keep changes from this tab.';
    }
    const index = filmSequence.indexOf(activeFilm);
    $('detailPosition').textContent = (index + 1) + ' of ' + filmSequence.length + ' in this view';
    $('previousFilm').disabled = index <= 0;
    $('nextFilm').disabled = index >= filmSequence.length - 1;
  }

  function moveFilm(direction) {
    const index = filmSequence.indexOf(activeFilm) + direction;
    if (index >= 0 && index < filmSequence.length) {
      openFilm(filmSequence[index], true);
      $('filmDialog').scrollTop = 0;
    }
  }

  function movieLine(movie) { return movie.title + ' (' + movie.year + (movie.type === 'series' ? ', TV show' : '') + ')'; }

  function buildSummary() {
    const watched = movies.filter(movie => state[movie.id].status === 'watched');
    const possible = movies.filter(movie => state[movie.id].status === 'possible');
    const unseen = movies.filter(movie => state[movie.id].status === 'unwatched');
    const watchlist = movies.filter(movie => state[movie.id].watchlist);
    const lines = ['Use this as my movie history for recommendations in this conversation.', '', 'CONFIRMED WATCHED (' + watched.length + '):'];
    lines.push(...(watched.length ? watched.map(movie => '- ' + movieLine(movie)) : ['No films are currently confirmed watched.']));
    for (const reaction of reactions) {
      const matches = watched.filter(movie => state[movie.id].rating === reaction.value);
      if (matches.length) lines.push('', reaction.label.toUpperCase() + ':', ...matches.map(movie => '- ' + movieLine(movie)));
    }
    if (possible.length) lines.push('', 'POSSIBLY WATCHED — STATUS UNCERTAIN (' + possible.length + '):', ...possible.map(movie => '- ' + movieLine(movie)));
    if (unseen.length) lines.push('', 'CONFIRMED NOT WATCHED (' + unseen.length + '):', ...unseen.map(movie => '- ' + movieLine(movie)));
    if (watchlist.length) lines.push('', 'WATCHLIST — SAVED FOR LATER (may include rewatches):', ...watchlist.map(movie => '- ' + movieLine(movie) + ' [' + statusLabels[state[movie.id].status] + ']'));
    const inspiration = movies.filter(movie => state[movie.id].inspo);
    if (inspiration.length) lines.push('', 'SAVED FOR INSPO — CREATIVE REFERENCES:', ...inspiration.map(movie => {
      const entry = state[movie.id];
      return '- ' + movieLine(movie) + ((entry.inspoTags || []).length ? ' [' + entry.inspoTags.map(tag => inspoTagLabels[tag]).join(', ') + ']' : '') + (entry.inspoNote ? ': ' + entry.inspoNote : '');
    }));
    const notes = movies.filter(movie => (state[movie.id].note || personalNotes.has(movie.id)) && ['watched', 'possible'].includes(state[movie.id].status));
    if (notes.length) lines.push('', 'MY NOTES:', ...notes.map(movie => '- ' + movieLine(movie) + ': ' + (state[movie.id].note ?? personalNotes.get(movie.id))));
    lines.push('', 'Avoid recommending confirmed-watched films unless I ask to revisit them. Check with me before recommending something in Possibly watched. Films I have not sorted are unconfirmed; do not assume I have never seen them.', '', 'My interests: atmospheric mysteries, intelligent detectives, symbolism, secret societies, conspiracies, and plot twists. I tend to prefer the look and feel of films from about 1990–2010. Use my reactions above to refine the suggestions.', '', 'Copied from GosterMovies.');
    return lines.join('\n');
  }

  function statChips(target, value) {
    const counts = State.counts(value);
    target.replaceChildren(...[
      counts.watched + ' watched',
      counts.possible + ' possibly watched',
      counts.confirmedUnwatched + ' not watched',
      counts.watchlist + ' on watchlist',
      Object.values(value).filter(entry => entry.inspo).length + ' saved for Inspo'
    ].map(label => el('span', 'stat-chip', label)));
  }

  function openSummary() {
    saveInspoDraft();
    $('shareText').value = buildSummary();
    statChips($('shareStats'), state);
    $('copySummary').textContent = 'Copy for ChatGPT';
    $('copyNote').textContent = 'Paste this list into ChatGPT to use your current history. Changes on this page do not automatically update your chat.';
    openDialog($('shareDialog'));
  }

  function selectSummary() {
    $('shareText').focus();
    $('shareText').select();
    $('shareText').setSelectionRange(0, $('shareText').value.length);
  }

  async function copySummary() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText($('shareText').value);
      $('copySummary').textContent = 'Copied';
      $('copyNote').textContent = 'Copied. Paste it into your ChatGPT conversation.';
    } catch (_) {
      selectSummary();
      $('copyNote').textContent = 'The text is selected. Use your device’s Copy command, then paste it into chat.';
    }
  }

  function downloadJSON(value, filename) {
    $('toolsMenu').open = false;
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const link = el('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  function exportBackup() {
    saveInspoDraft();
    const archive = State.archive(state, movies);
    archive.appliedUpdates = [...(saved.appliedUpdates || [])];
    archive.catalogAdditions = ExtraCatalog?.entries() || [];
    downloadJSON(archive, 'GosterMovies-Backup-' + new Date().toISOString().slice(0, 10) + '.json');
    toast('Backup download started. Keep the JSON file to restore your history.');
  }

  function exportRecovery() {
    saveInspoDraft();
    const recovery = store.rawBackup();
    recovery.catalogAdditions = ExtraCatalog?.entries() || [];
    downloadJSON(recovery, 'GosterMovies-Recovery-' + new Date().toISOString().slice(0, 10) + '.json');
    toast('Recovery download started. It includes the saved archive copies available in this browser.');
  }

  function showImportPreview(nextState, mode, label, appliedUpdates = [], catalogEntries = []) {
    pendingImport = State.clone(nextState);
    pendingCatalog = catalogEntries;
    pendingAppliedUpdates = Array.isArray(appliedUpdates) ? appliedUpdates.filter(value => typeof value === 'string') : [];
    importMode = mode;
    $('importTitle').textContent = mode === 'import' ? 'Import this movie history?' : 'Restore this saved copy?';
    const current = State.counts(state);
    const next = State.counts(nextState);
    $('importDescription').textContent = (label ? label + '. ' : '') + 'This replaces the current selections (' + current.watched + ' watched) with the history below (' + next.watched + ' watched). Your current list is kept as a restore point when browser saving is available.';
    $('confirmImport').textContent = mode === 'import' ? 'Import history' : 'Restore this copy';
    $('importNote').textContent = saved.canSave ? 'Preview only. Nothing changes until you choose the button below.' : 'Browser saving is blocked. This copy will work in this tab only; export a normal backup to keep it.';
    statChips($('importPreview'), nextState);
    if ($('recoveryDialog').open) $('recoveryDialog').close();
    openDialog($('importDialog'));
  }

  async function readImport(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('Choose a GosterMovies JSON backup under 2 MB.'); return; }
    try {
      const archive = JSON.parse(await file.text());
      const additions = Array.isArray(archive.catalogAdditions) ? archive.catalogAdditions.map(entry => ExtraCatalog.validate(entry)) : [];
      const prospective = [...movies, ...additions.filter(entry => !byId.has(entry.id))];
      const parsed = State.parse(archive, prospective);
      showImportPreview(parsed, 'import', file.name, archive.appliedUpdates, additions);
    } catch (error) {
      toast(error instanceof SyntaxError ? 'This file is not valid JSON. Your list has not changed.' : error.message || 'This backup could not be read. Your list has not changed.');
    }
  }

  function confirmImport() {
    if (!pendingImport) return;
    if (pendingCatalog.length) {
      try { registerCatalogEntries(pendingCatalog); }
      catch (error) { toast(error.message || 'The imported catalog could not be saved. Your history has not been replaced.'); return; }
    }
    adopt(store.replace(pendingImport, { appliedUpdates: pendingAppliedUpdates }));
    pendingImport = null;
    pendingCatalog = [];
    migrated = false;
    $('importDialog').close();
    render({ announce: true });
    toast(saved.canSave ? (importMode === 'import' ? 'Movie history imported. The previous list is in saved copies.' : 'Saved copy restored. The previous list is in saved copies.') : 'History loaded into this tab. Export a backup before leaving.');
  }

  function showRecovery() {
    recoveryCopies = store.copies();
    $('savedCopies').replaceChildren();
    for (const [index, copy] of recoveryCopies.entries()) {
      const counts = State.counts(copy.state);
      const row = el('section', 'recovery-copy');
      const body = el('div');
      body.append(el('h3', '', copy.label), el('p', '', counts.watched + ' watched · ' + counts.possible + ' possibly watched · ' + counts.watchlist + ' saved for later'));
      if (copy.savedAt) {
        const date = new Date(copy.savedAt);
        if (Number.isFinite(date.getTime())) body.append(el('small', '', 'Saved ' + date.toLocaleString()));
      }
      const preview = button('button secondary', 'Preview');
      preview.dataset.copyIndex = String(index);
      row.append(body, preview);
      $('savedCopies').append(row);
    }
    if (!recoveryCopies.length) $('savedCopies').append(el('p', 'shelf-empty', 'No readable saved copy was found in this browser. A backup from the browser where you checked the films can restore them here.'));
    $('recoveryNote').textContent = 'Recovery data preserves the available raw archive copies for troubleshooting. Export a normal backup from the menu when your current list is correct.';
    openDialog($('recoveryDialog'));
  }

  function undoLastImport() {
    const copies = store.copies();
    const previous = copies.find(copy => copy.key === 'stefan-film-archive:before-import:v2')
      || copies.find(copy => copy.key === 'stefan-film-archive:before-import:v1');
    if (previous) showImportPreview(previous.state, 'restore', previous.label, previous.appliedUpdates);
    else toast('No previous import copy is available in this browser.');
  }

  function clearFilters(resetShelf = false) {
    if (resetShelf) view.shelf = 'all';
    view.query = '';
    view.category = 'all';
    view.type = 'all';
    view.reaction = 'all';
    view.inspoTag = 'all';
    $('filmSearch').value = '';
    render({ announce: true });
  }

  function init() {
    if (!State || !Store || !movies.length || byId.size !== movies.length) {
      $('storageWarning').hidden = false;
      $('storageWarning').textContent = 'The archive did not load completely. Reload the page before making changes. Your saved list has not been changed.';
      $('resultsCount').textContent = 'Your saved history has not been opened.';
      for (const control of document.querySelectorAll('button, input, select')) control.disabled = true;
      return;
    }
    store = createStore();
    adopt(store.load());
    if (ExtraCatalog?.warning()) saved.warning = (saved.warning ? saved.warning + ' ' : '') + ExtraCatalog.warning();
    migrated = saved.source === 'v1';
    for (const batch of personalUpdates) {
      try { adopt(store.applyConfirmed(batch.entries, batch.batchId)); }
      catch (_) { saved.warning = (saved.warning ? saved.warning + ' ' : '') + 'A named-title update could not be applied. Your existing history is still loaded.'; }
    }
    window.gmArchive = {
      read: () => saved,
      isCurrent: () => store.isCurrent(),
      async ensureTitle(id) {
        if (registeredPreviews.has(id) || !preview(id) || !id.startsWith('imdb-') || !window.gmApi) return;
        // Wait for the PC to accept this identity before asking it to resolve
        // the episode, even when the normal cross-device sync is still busy.
        const entry = byId.get(id) || preview(id);
        await window.gmApi('catalog', { entries: [entry] }, AbortSignal.timeout(12000));
        registeredPreviews.add(id);
        ensureEntry(id);
      },
      registerCatalog(entries) {
        const result = registerCatalogEntries(entries);
        homeRenderKey = '';
        render({ retainFocus: true });
        openLinkedTitle();
        return result;
      },
      replace(next, metadata) {
        adopt(store.replace(next, metadata));
        render({ retainFocus: true });
      }
    };
    if (window.gmApi && ExtraCatalog) {
      catalogSearch = window.GosterCatalogSearch?.mount({
        openFilm, posterURL, getState: () => state,
        save: (title, inspo) => takeHome(title, inspo, false)
      });
    }
    for (const category of categories) {
      const option = el('option', '', category.name);
      option.value = category.id;
      $('categoryFilter').append(option);
    }
    const storeFilter = el('option', '', 'Added to your library');
    storeFilter.value = 'from-store';
    $('categoryFilter').append(storeFilter);
    movies.forEach(movie => {
      searchIndex.set(movie.id, normalized([movie.title, movie.year, ...(movie.cast || []), movie.description, ...(movie.recognition || []), categoryMap.get(movie.category)?.name].join(' ')));
    });
    $('collection').addEventListener('click', event => {
      const control = event.target.closest('button[data-action]');
      if (!control) return;
      const { action, movieId, rating } = control.dataset;
      if (action === 'details') openFilm(movieId);
      if (action === 'watchlist') toggleWatchlist(movieId);
      if (action === 'rating') toggleRating(movieId, rating);
    });
    $('collection').addEventListener('change', event => {
      const control = event.target.closest('select[data-action="status"]');
      if (control) setStatus(control.dataset.movieId, control.value);
    });
    $('homeScreen').addEventListener('click', event => {
      const control = event.target.closest('button[data-action]');
      if (!control) return;
      const { action, movieId } = control.dataset;
      if (action === 'play') playback?.play(byId.get(movieId) || preview(movieId));
      if (action === 'details') openFilm(movieId);
      if (action === 'watchlist') toggleWatchlist(movieId);
      if (action === 'cabinet') browseShelf(control);
      if (action === 'rooms') control.dispatchEvent(new Event('gm-rooms', {bubbles: true}));
      if (action === 'torrent') window.GosterTorrents?.open();
      if (action === 'feature-next') surpriseFeature();
      if (action === 'browse-picks' || action === 'comedy-row') {
        const row = view.shelf === 'comedy' ? $('home-row-' + (control.dataset.mood || 'comedy-spoofs')) : $('home-row-for-you') || $('home-row-tonight') || $('home-row-rentals');
        const first = row?.querySelector('.poster-button');
        if (first) {
          first.closest('.home-rail').scrollLeft = 0;
          if (!window.gmTvReveal?.(first)) {
            first.focus({ preventScroll: true });
            row.scrollIntoView({ block: 'start', behavior: 'instant' });
          }
        }
      }
      if (action === 'feature-select') {
        if (homeFeaturePool.some(movie => movie.id === movieId)) { featuredId = movieId; render({ retainFocus: true }); }
      }
      if (action === 'choose') openTonight(control.dataset.mood || 'any');
      if (action === 'row-scroll') {
        const rail = control.closest('.home-row').querySelector('.home-rail');
        const [first, second] = rail.children;
        if (!second) return;
        const stride = second.offsetLeft - first.offsetLeft;
        if (stride <= 0) return;
        const style = getComputedStyle(rail);
        const width = rail.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const count = 1 + Math.floor((width - first.offsetWidth + 2) / stride);
        const start = Math.round(rail.scrollLeft / stride);
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        rail.scrollTo({ left: (start + Number(control.dataset.direction) * Math.max(1, count)) * stride, behavior: reduced ? 'instant' : 'smooth' });
      }
    });
    $('shelfNav').addEventListener('click', event => {
      const control = event.target.closest('[data-shelf]');
      if (!control) return;
      if (control.dataset.shelf === 'home') { goHome(); return; }
      if (control.closest('.primary-shelves')) {
        view.query = ''; view.category = 'all'; view.type = 'all'; view.reaction = 'all';
        $('filmSearch').value = '';
      }
      view.shelf = control.dataset.shelf;
      view.inspoTag = 'all';
      render({ announce: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
      window.dispatchEvent(new CustomEvent('gostermovies:navigate', { detail: { home: false } }));
    });
    $('filmSearch').addEventListener('input', event => {
      view.query = event.target.value;
      if (['home', 'store', 'vibe', 'ru', 'offline', 'comedy'].includes(view.shelf) && view.query.trim()) view.shelf = 'all';
      render({ announce: true });
    });
    $('filmSearch').addEventListener('keydown', event => {
      if (event.key === 'Escape' && view.query) {
        event.preventDefault();
        view.query = '';
        event.target.value = '';
        render({ announce: true });
      }
    });
    $('clearSearch').addEventListener('click', () => { view.query = ''; $('filmSearch').value = ''; render({ announce: true }); $('filmSearch').focus(); });
    $('categoryFilter').addEventListener('change', event => { view.category = event.target.value; render({ announce: true }); });
    $('typeFilter').addEventListener('change', event => { view.type = event.target.value; render({ announce: true }); });
    $('reactionFilter').addEventListener('change', event => { view.reaction = event.target.value; render({ announce: true }); });
    $('inspoFilter')?.addEventListener('change', event => { view.inspoTag = event.target.value; render({ announce: true }); });
    $('filmSort').addEventListener('change', event => { view.sort = event.target.value; render({ announce: true }); });
    $('libraryShelf').addEventListener('click', e => browseShelf(e.currentTarget));
    $('gridView').addEventListener('click', () => { view.detailed = false; render(); });
    $('listView').addEventListener('click', () => { view.detailed = true; render(); });
    $('clearFilters').addEventListener('click', () => clearFilters());
    $('showAll').addEventListener('click', () => clearFilters(true));
    $('homeLink').addEventListener('click', event => { event.preventDefault(); goHome(); });
    $('shareList').addEventListener('click', openSummary);
    $('copySummary').addEventListener('click', copySummary);
    $('selectShareText').addEventListener('click', selectSummary);
    $('detailContinue').addEventListener('click', changeContinue);
    $('detailMarkWatched').addEventListener('click', () => {
      if (state[activeFilm]?.status !== 'watched') {
        setStatus(activeFilm, 'watched');
        return;
      }
      // A second tap opens all status choices without guessing the previous one.
      $('detailRecognition').open = true;
      (document.body.classList.contains('tv-mode')
        ? $('detailStatusButtons').querySelector('[aria-pressed=true]') : $('detailStatus')).focus();
    });
    $('detailStatus').addEventListener('change', event => setStatus(activeFilm, event.target.value));
    $('detailStatusButtons')?.addEventListener('click', event => { const control = event.target.closest('[data-detail-status]'); if (control) setStatus(activeFilm, control.dataset.detailStatus); });
    $('detailWatchlist').addEventListener('click', () => toggleWatchlist(activeFilm));
    $('detailInspo')?.addEventListener('click', () => toggleInspo(activeFilm));
    $('inspoNote')?.addEventListener('input', () => {
      inspoDraftId = activeFilm;
      inspoDraftDirty = true;
      $('inspoNoteStatus').textContent = 'Saving your thought…';
      clearTimeout(inspoSaveTimer);
      inspoSaveTimer = setTimeout(saveInspoDraft, 700);
    });
    $('inspoNote')?.addEventListener('blur', saveInspoDraft);
    $('saveInspoNote')?.addEventListener('click', saveInspoDraft);
    $('inspoTags')?.addEventListener('click', event => { const control = event.target.closest('[data-inspo-tag]'); if (control) toggleInspoTag(control.dataset.inspoTag); });
    $('revealRatings').addEventListener('click', () => { ratingsRevealed = !ratingsRevealed; updateFilmState(); });
    $('detailRatings').addEventListener('click', event => {
      const control = event.target.closest('[data-rating]');
      if (control) toggleRating(activeFilm, control.dataset.rating);
    });
    $('previousFilm').addEventListener('click', () => moveFilm(-1));
    $('nextFilm').addEventListener('click', () => moveFilm(1));
    $('filmDialog').addEventListener('close', () => { saveInspoDraft(); activeFilm = null; inspoDraftId = null; });
    $('tonightDialog')?.addEventListener('click', event => {
      const control = event.target.closest('button');
      if (!control) return;
      if (control.hasAttribute('data-tonight-mood')) { tonight.mood = control.dataset.tonightMood; renderTonight(); return; }
      if (control.hasAttribute('data-tonight-time')) { tonight.time = control.dataset.tonightTime; renderTonight(); return; }
      const { action, movieId } = control.dataset;
      if (action === 'details') { filmSequence = tonight.choices.map(choice => choice.id); openFilm(movieId, true); }
      if (action === 'watchlist') toggleWatchlist(movieId);
      if (action === 'skip') skipTonight(movieId);
      if (action === 'reset-tonight') { tonight.mood = 'any'; tonight.time = 'any'; tonight.skipped.clear(); render({ retainFocus: true }); }
    });
    $('tonightRefresh')?.addEventListener('click', () => {
      for (const choice of tonight.choices) tonight.skipped.add(choice.id);
      render({ retainFocus: true });
    });
    $('tonightReset')?.addEventListener('click', () => { tonight.skipped.clear(); render({ retainFocus: true }); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) saveInspoDraft(); else refreshEdition(); });
    window.addEventListener('focus', refreshEdition);
    $('exportList').addEventListener('click', exportBackup);
    $('importList').addEventListener('click', () => { $('toolsMenu').open = false; $('importFile').click(); });
    $('importFile').addEventListener('change', readImport);
    $('confirmImport').addEventListener('click', confirmImport);
    $('importDialog').addEventListener('close', () => { pendingImport = null; pendingCatalog = []; });
    $('restoreList').addEventListener('click', undoLastImport);
    $('reviewCopies').addEventListener('click', showRecovery);
    $('recoveryDownload').addEventListener('click', exportRecovery);
    $('recoveryExport').addEventListener('click', exportRecovery);
    $('savedCopies').addEventListener('click', event => {
      const control = event.target.closest('[data-copy-index]');
      if (!control) return;
      const copy = recoveryCopies[Number(control.dataset.copyIndex)];
      if (copy) showImportPreview(copy.state, 'recovery', copy.label, copy.appliedUpdates);
    });
    for (const id of ['aboutArchive', 'sidebarAbout', 'footerAbout']) $(id).addEventListener('click', () => openDialog($('aboutDialog')));
    $('dismissMigration').addEventListener('click', () => { migrationDismissed = true; render(); });
    $('toastUndo').addEventListener('click', () => { const action = undoAction; hideToast(); action?.(); });
    $('dismissToast').addEventListener('click', hideToast);
    for (const dialog of document.querySelectorAll('dialog')) {
      for (const close of dialog.querySelectorAll('[data-close]')) close.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return;
        const bounds = dialog.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
      });
    }
    document.addEventListener('click', event => { if (!$('toolsMenu').contains(event.target)) $('toolsMenu').open = false; });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') $('toolsMenu').open = false;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if (event.key === '/' && !typing && !document.querySelector('dialog[open]')) { event.preventDefault(); $('filmSearch').focus(); }
      if ($('filmDialog').open && !document.querySelector('dialog[open]:not(#filmDialog)') && !document.body.classList.contains('tv-mode') && !typing && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
        moveFilm(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    window.addEventListener('storage', event => {
      if (event.key !== null && !event.key.startsWith('stefan-film-archive:') && event.key !== Store.keys.inspo && event.key !== ExtraCatalog?.key) return;
      hideToast();
      try { ExtraCatalog?.refresh(); indexCatalogAdditions(); }
      catch (_) { toast('Catalog changes could not be read. Existing selections remain available; export a backup before reloading.'); }
      adopt(store.externalChange(event.key, event.newValue));
      render({ retainFocus: true, announce: true });
    });
    window.GosterMoviesNavigation = {
      goHome, isHome: () => view.shelf === 'home',
      offline(tab, topic) { offlineTab = tab; offlineTopic = topic; $('shelfNav').querySelector('[data-shelf=offline]').click(); },
    };
    setInterval(() => {
      if (document.hidden) return;
      refreshEdition();
      for (const line of document.querySelectorAll('[data-runtime-movie]')) {
        const movie = byId.get(line.dataset.runtimeMovie);
        if (!movie) continue;
        const parts = [movie.year, movie.type === 'series' ? 'Series' : runtimeText(movie) || 'Movie'];
        const finish = finishTime(movie);
        if (finish) parts.push(finish);
        line.textContent = parts.join(' · ');
      }
    }, 60000);
    render();
    openLinkedTitle();
    window.addEventListener('hashchange', () => {
      linkedTitle = new URLSearchParams(window.location.hash.slice(1)).get('title');
      openLinkedTitle();
    });
    if (playback) window.GosterOffline?.init();
    playback?.init(() => {
      homeRenderKey = '';
      if (['home','comedy'].includes(view.shelf)) renderHome();
      if (activeFilm) {
        playback.details(byId.get(activeFilm) || preview(activeFilm), true);
        updateFilmState();
      }
    });
  }

  init();
})();

