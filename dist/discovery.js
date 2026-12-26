/* Deterministic editorial choices. Callers inject catalog, archive state and ordering.
 * This module never reads browser storage or changes viewing history.
 * Runtime metadata is keyed by catalog ID; numeric minutes require a source URL.
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GosterDiscovery = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var moods = ['any', 'adventure', 'puzzle', 'people', 'atmosphere'];
  var formats = ['all', 'movie', 'series'];
  var times = ['any', 'under120', 'under100', 'episode'];
  var labels = {safe: 'The easy choice', stretch: 'A different direction', wildcard: 'The wildcard'};
  var categoryCopy = {
    atmospheric: 'Atmospheric mystery',
    symbols: 'Hidden knowledge and historical clues',
    detectives: 'Detectives and investigations',
    twists: 'Shifting perspectives and suspicions',
    conspiracies: 'Thrillers and conspiracies',
    character: 'Distinctive characters and unusual mysteries'
  };

  // Narrow editorial groupings from the existing catalog. Optional metadata.moods
  // overrides them; an occult mystery is not an adventure merely because it has symbols.
  var adventureIds = new Set([
    'national-treasure-2004', 'national-treasure-book-of-secrets-2007', 'the-mummy-1999',
    'raiders-of-the-lost-ark-1981', 'indiana-jones-and-the-temple-of-doom-1984',
    'indiana-jones-and-the-last-crusade-1989', 'indiana-jones-and-the-kingdom-of-the-crystal-skull-2008',
    'indiana-jones-and-the-dial-of-destiny-2023', 'uncharted-2022', 'romancing-the-stone-1984',
    'sahara-2005', 'young-sherlock-holmes-1985', 'the-adventures-of-tintin-2011',
    'the-mask-of-zorro-1998', 'lara-croft-tomb-raider-2001',
    'lara-croft-tomb-raider-the-cradle-of-life-2003', 'tomb-raider-2018',
    'the-librarians-2014-series', 'da-vinci-s-demons-2013-series'
  ]);
  var peopleIds = new Set([
    'the-mentalist-2008-series', 'white-collar-2009-series', 'sherlock-2010-series',
    'elementary-2012-series', 'hustle-2004-series', 'lie-to-me-2009-series',
    'deceiver-1997', 'the-interview-1998', 'under-suspicion-2000', 'the-usual-suspects-1995',
    'matchstick-men-2003', 'the-spanish-prisoner-1997', 'sneakers-1992',
    'primal-fear-1996', 'the-prestige-2006'
  ]);

  function get(collection, id) {
    if (!collection) return undefined;
    if (typeof collection.get === 'function') return collection.get(id);
    return Object.prototype.hasOwnProperty.call(collection, id) ? collection[id] : undefined;
  }
  function formatOf(movie) { return movie.type === 'series' ? 'series' : 'movie'; }
  function option(value, allowed, fallback) { return allowed.includes(value) ? value : fallback; }
  function normalizeFilters(input) {
    return {
      mood: option(input.mood, moods, 'any'),
      format: option(input.format, formats, 'all'),
      time: option(input.time, times, 'any')
    };
  }
  function idSet(value) {
    var values = Array.isArray(value) ? value : value instanceof Set ? Array.from(value) : [];
    return new Set(values.filter(function (id) { return typeof id === 'string' && id.length > 0; }));
  }
  function verifiedMinutes(value, source) {
    return typeof value === 'number' && Number.isFinite(value) && value > 0 &&
      typeof source === 'string' && /^https?:\/\/[^\s/]+(?:\/|$)/i.test(source) ? value : null;
  }
  function runtime(movie, meta) {
    var series = formatOf(movie) === 'series';
    var minutes = series ? verifiedMinutes(meta.episodeRuntimeMinutes, meta.episodeRuntimeSource || meta.runtimeSource) :
      verifiedMinutes(meta.runtimeMinutes, meta.runtimeSource);
    return {minutes: minutes, label: minutes === null ? '' : minutes + (series ? ' min per episode' : ' min')};
  }
  function moodsFor(movie, meta) {
    if (Array.isArray(meta.moods)) {
      return Array.from(new Set(meta.moods.filter(function (mood) { return mood !== 'any' && moods.includes(mood); })));
    }
    var result = [];
    if (movie.custom) {
      var genres = (movie.genres || []).map(function (genre) { return String(genre).toLowerCase(); });
      if (genres.some(function (genre) { return ['adventure', 'fantasy', 'animation'].includes(genre); })) result.push('adventure');
      if (genres.some(function (genre) { return ['mystery', 'crime', 'thriller'].includes(genre); })) result.push('puzzle');
      if (genres.some(function (genre) { return ['drama', 'comedy', 'romance'].includes(genre); })) result.push('people');
      if (genres.includes('horror')) result.push('atmosphere');
      return result;
    }
    if (adventureIds.has(movie.id)) result.push('adventure');
    if (['detectives', 'twists', 'symbols', 'conspiracies'].includes(movie.category)) result.push('puzzle');
    if (movie.category === 'character' || peopleIds.has(movie.id)) result.push('people');
    if (movie.category === 'atmospheric') result.push('atmosphere');
    return result;
  }
  function compareText(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function compareCandidates(a, b) {
    return b.score - a.score || compareText(String(a.movie.title || '').toLowerCase(), String(b.movie.title || '').toLowerCase()) ||
      compareText(a.movie.id, b.movie.id);
  }
  function hash(value) {
    var result = 2166136261;
    for (var index = 0; index < value.length; index++) result = Math.imul(result ^ value.charCodeAt(index), 16777619);
    return result >>> 0;
  }
  function decade(movie) { return Number.isFinite(movie.year) ? Math.floor(movie.year / 10) : null; }

  const programs = [
    ['After dark', 'Slow burns and strange encounters for the late show.', (m, meta) => moodsFor(m, meta).includes('atmosphere')],
    ['Back to the ’90s', 'A trip down the video store aisles, from 1990 to 1999.', m => decade(m) === 199],
    ['Crack the case', 'Watch closely. Everyone has a different version of events.', m => m.category === 'detectives'],
    ['Under two hours', 'A whole movie before the evening gets away from you.', (m, meta) =>
      formatOf(m) !== 'series' && (runtime(m, meta).minutes ?? Infinity) < 120],
    ['The long con', 'Cover-ups, secret deals and stories that go all the way up.', m => m.category === 'conspiracies'],
    ['Turn of the millennium', 'Revisit the big screen and small screen of the 2000s.', m => decade(m) === 200],
    ['Hidden in plain sight', 'Codes, lost artifacts and mysteries with a long history.', m => m.category === 'symbols'],
    ['Second guesses', 'Stories that keep you rethinking the opening scene.', m => m.category === 'twists'],
    ['People worth meeting', 'Character studies for a quieter evening.', (m, meta) => moodsFor(m, meta).includes('people')]
  ];

  // The caller supplies eligible titles in personal preference order. Keep the
  // day's shelf stable while paging independently through the feature deck.
  function daily(ordered, metadata, day, visit) {
    const ranked = ordered.map((movie, index) => {
      const meta = get(metadata, movie.id) || {};
      const score = hash(day + '|' + movie.id) / 4294967296 + .38 * (1 - index / ordered.length);
      return { movie, meta, score };
    }).sort((a, b) => b.score - a.score);
    const available = programs.map(([title, description, match]) => ({
      title, description, items: ranked.filter(({movie, meta}) => match(movie, meta))
    })).filter(program => program.items.length >= 4);
    const program = available[day % available.length] ||
      {title: 'On tonight', description: 'A few more picks from your collection.', items: ranked};
    // Leave at least two complete sets for the switcher when possible.
    const films = program.items.slice(0, Math.min(10, Math.max(0, ranked.length - 8))).map(item => item.movie);
    const reserved = new Set(films);
    const deck = ranked.filter(item => !reserved.has(item.movie))
      .sort((a, b) => (b.score + (b.meta.backdrop ? .45 : 0)) - (a.score + (a.meta.backdrop ? .45 : 0)))
      .map(item => item.movie);
    const step = deck.length >= 8 ? 4 : 1;
    const pool = deck.slice(0, 4).map((_, i) => deck[(visit * step + i) % deck.length]);
    return { pool, title: program.title, description: program.description, films };
  }
  // Home runs entirely on the local catalog. One set reserves a title for
  // exactly one recommendation, including all four featured covers.
  function homePicks({ movies, state, metadata = {}, scores, started = [], finished = [],
    skipped = [], stock = [], shelfOf, day, visit }) {
    const played = new Set(started), completed = new Set(finished), skip = new Set(skipped);
    const signals = new Map(), seeds = [], available = [];
    const entry = m => get(state, m.id) || {};
    const shuffle = (id, key) => hash(day + '|' + key + '|' + id) / 4294967296;
    const traits = m => {
      const keys = new Set(['format:' + formatOf(m)]);
      if (m.category) keys.add('category:' + m.category);
      if (decade(m)) keys.add('era:' + decade(m));
      if (shelfOf) keys.add('shelf:' + shelfOf(m));
      for (const name of (m.cast || []).slice(0, 6)) keys.add('cast:' + name.toLowerCase());
      for (const mood of moodsFor(m, get(metadata, m.id) || {})) keys.add('mood:' + mood);
      for (const genre of m.genres || []) keys.add('genre:' + genre.toLowerCase());
      for (const word of (m.recognition || []).join(' ').toLowerCase().match(/\p{L}{5,}/gu) || []) keys.add('cue:' + word);
      return keys;
    };
    for (const movie of movies) {
      const record = entry(movie);
      const seen = record.status === 'watched' || record.watched || completed.has(movie.id);
      if (seen || record.rating === 'disliked') {
        const weight = ({ liked: 1, okay: .08, disliked: -1 })[record.rating] ?? .23;
        const keys = traits(movie);
        for (const key of keys) {
          const signal = signals.get(key) || { total: 0, count: 0 };
          signal.total += weight;
          signal.count++;
          signals.set(key, signal);
        }
        if (record.rating === 'liked' || !record.rating) seeds.push({ movie, keys, liked: record.rating === 'liked' });
      } else if (recommendable(record) && !record.watchlist && !played.has(movie.id) && !skip.has(movie.id)) {
        available.push(movie);
      }
    }
    const weights = { category: 25, cast: 25, mood: 9, genre: 12, era: 10, format: 4, cue: 10, shelf: 12 };
    function rank(movie) {
      const keys = traits(movie);
      let score = 0;
      for (const key of keys) {
        const signal = signals.get(key);
        if (signal) score += weights[key.split(':')[0]] * signal.total / (signal.count + 2);
      }
      const base = Math.max(0, Math.min(70, get(scores, movie.id) || 0));
      return { movie, keys, score: score + base * .22 };
    }
    const ranked = available.map(rank).sort(compareCandidates);
    const feature = daily(ranked.map(r => r.movie), metadata, day, visit);
    const used = new Set([...feature.pool, ...feature.films].map(m => m.id));
    const rows = [];
    function add(id, title, description, count, pool = ranked, match = () => true, minimum = 1) {
      const list = pool.filter(r => !used.has(r.movie.id) && match(r))
        .map(r => ({ movie: r.movie, score: r.score + 16 * shuffle(r.movie.id, visit + '|' + id) }))
        .sort(compareCandidates).slice(0, count).map(r => r.movie);
      if (list.length < minimum) return false;
      list.forEach(m => used.add(m.id));
      rows.push({ id, title, description, films: list });
      return true;
    }
    const liked = seeds.filter(s => s.liked);
    add('for-you', seeds.length ? 'Top picks for you' : 'Start here',
      liked.length ? 'Stories, casts and eras that match your likes and watch history.' :
      seeds.length ? 'More of the themes and familiar faces you’ve watched.' : 'A mix of movies and shows to try tonight.',
      Math.min(18, Math.ceil(ranked.length / 4)));
    const seedOrder = (a, b) => shuffle(a.movie.id, 'seeds') - shuffle(b.movie.id, 'seeds');
    function inspiredBy(sources, count, kind) {
      const featuredThemes = new Set();
      const list = [...sources].sort(seedOrder);
      if (!list.length) return;
      const offset = visit * count % list.length;
      const rotated = list.slice(offset).concat(list.slice(0, offset));
      let shown = 0;
      for (const seed of rotated) {
        const m = seed.movie;
        if (featuredThemes.has(m.category) && rotated.some(s => !featuredThemes.has(s.movie.category))) continue;
        const similar = [];
        for (const r of ranked) {
          if (used.has(r.movie.id)) continue;
          let overlap = 0;
          for (const key of r.keys) {
            if (!seed.keys.has(key)) continue;
            if (key.startsWith('cast:')) overlap += 24;
            if (key.startsWith('cue:')) overlap += 12;
            if (key.startsWith('genre:')) overlap += 9;
            if (key.startsWith('category:')) overlap += 10;
            if (key.startsWith('mood:')) overlap += 4;
          }
          if (overlap < 9) continue;
          similar.push({ movie: r.movie, score: r.score + overlap * 2 + 6 / (1 + Math.abs(m.year - r.movie.year)) });
        }
        if (add('because-' + kind + '-' + shown, 'Because you ' + kind + ' ' + m.title,
          'Related stories, themes or cast members.', 12, similar, undefined, 4)) {
          featuredThemes.add(m.category);
          if (++shown === count) break;
        }
      }
    }
    inspiredBy(liked, 2, 'liked');
    if (feature.films.length) rows.push({ id: 'tonight', title: feature.title, description: feature.description, films: feature.films });
    inspiredBy(seeds.filter(s => !s.liked), 1, 'watched');
    add('store-finds', 'Brought home', 'Your finds from search and GOSTBUSTERS.', 12, ranked, r => r.movie.custom);
    add('series', 'Stay a little longer', 'Series to get into, picked for you.', 16, ranked, r => formatOf(r.movie) === 'series');
    const rentals = stock.filter(m => !skip.has(m.id) && !played.has(m.id) && !completed.has(m.id) &&
      !entry(m).watchlist && recommendable(entry(m))).map(rank);
    add('rentals', 'From the GOSTBUSTERS shelves', 'Video store picks from the genres and decades you watch.', 18, rentals);
    add('faces', 'Familiar faces', 'More roles for actors from your likes.', 12, ranked,
      r => [...r.keys].some(key => key.startsWith('cast:') && signals.get(key)?.total > 0 &&
        liked.some(seed => seed.keys.has(key))), 4);
    add('short', 'Under 100 minutes', 'A full movie with time left in your evening.', 14, ranked, r =>
      formatOf(r.movie) === 'movie' && (runtime(r.movie, get(metadata, r.movie.id) || {}).minutes ?? Infinity) < 100);
    const themes = [
      ['detectives', 'On the case', 'Unsolved murders, missing people and detectives who won’t let go.'],
      ['symbols', 'Follow the symbols', 'Hidden worlds, ancient clues and a mystery to solve.'],
      ['twists', 'Trust no one', 'Unreliable witnesses, double lives and stories that change shape.'],
      ['atmospheric', 'Something feels off', 'Quiet places, uneasy stories and a creeping sense of danger.'],
      ['conspiracies', 'Behind closed doors', 'Secrets, spies and cover-ups that reach the top.'],
      ['character', 'Unlikely company', 'Unusual people and the trouble they get into.']
    ];
    const strength = key => {
      const signal = signals.get('category:' + key);
      return signal ? signal.total / (signal.count + 2) : 0;
    };
    for (const [category, title, description] of themes.sort((a,b) => strength(b[0]) - strength(a[0]))) {
      add(category, title, description, 14, ranked, r => r.movie.category === category);
    }
    add('vault', 'One more aisle', 'More rentals from the ’90s and early 2000s.', 18, rentals);
    return { ...feature, rows, count: used.size };
  }

  function wildcard(remaining, chosen, filters) {
    if (!remaining.length) return null;
    var categories = new Set(chosen.map(function (item) { return item.movie.category; }));
    var types = new Set(chosen.map(function (item) { return formatOf(item.movie); }));
    var decades = new Set(chosen.map(function (item) { return decade(item.movie); }));
    var seed = [filters.mood, filters.format, filters.time].concat(chosen.map(function (item) { return item.movie.id; })).join('|');
    // Preserve the supplied ordering's strongest remaining choices, then favour
    // variety in category, format and era. The tie-break is stable, never random.
    return remaining.slice(0, 12).map(function (item) {
      return {item: item, variety: (categories.has(item.movie.category) ? 0 : 4) +
        (types.has(formatOf(item.movie)) ? 0 : 2) + (decade(item.movie) !== null && !decades.has(decade(item.movie)) ? 1 : 0),
      tie: hash(seed + '|' + item.movie.id)};
    }).sort(function (a, b) { return b.variety - a.variety || a.tie - b.tie || compareCandidates(a.item, b.item); })[0].item;
  }
  function cleanCue(value) { return typeof value === 'string' ? value.trim().replace(/[.!?]+$/, '') : ''; }
  function choice(item, role) {
    var movie = item.movie;
    var cue = cleanCue(item.meta.cue);
    if (!cue && Array.isArray(movie.recognition)) cue = movie.recognition.map(cleanCue).find(Boolean) || '';
    var category = movie.custom ? (movie.genres || []).slice(0, 2).join(' · ') || 'From the video store' : categoryCopy[movie.category] || (formatOf(movie) === 'series' ? 'TV series' : 'Movie');
    if (movie.custom) cue = 'From your added titles';
    return {
      id: movie.id,
      role: role,
      label: labels[role],
      reason: category + (cue ? ' · ' + cue : ''),
      runtimeLabel: item.runtime.label,
      status: item.status
    };
  }
  function emptyReason(filters, beforeSkipping, eligibleCount) {
    if (eligibleCount) return '';
    if (beforeSkipping) return 'These matches are set aside for this session. Reset Not tonight to bring them back.';
    if (filters.time === 'episode' && filters.format === 'movie') return 'Choose all formats or TV shows for an episode.';
    if (['under100', 'under120'].includes(filters.time)) {
      if (filters.format === 'series') return 'Choose all formats or movies for a timed film.';
      return 'No films with a verified runtime under ' + (filters.time === 'under100' ? '100' : '120') + ' minutes match these choices.';
    }
    return 'No titles match these choices. Try another mood or format.';
  }

  function recommendable(entry) {
    return ['unmarked', 'unwatched'].includes(entry.status ?? 'unmarked') &&
      entry.rating !== 'disliked' && entry.watched !== true;
  }

  // A weak watched signal, stronger reactions and diminishing returns for
  // repeated themes/performers. Nothing from the archive leaves the browser.
  function preferences(movies, state) {
    const signals = new Map();
    function traits(movie) {
      const names = (movie.cast || []).slice(0, 5).map(name => 'cast ' + name.toLowerCase());
      return new Set([movie.category, ...names]);
    }
    for (const movie of movies) {
      const entry = get(state, movie.id);
      if (entry?.status !== 'watched') continue;
      const weight = entry.rating === 'liked' ? 1 : entry.rating === 'disliked' ? -0.75 : entry.rating === 'okay' ? 0.15 : 0.1;
      for (const key of traits(movie)) {
        const signal = signals.get(key) || { count: 0, total: 0 };
        signal.total += weight;
        signal.count++;
        signals.set(key, signal);
      }
    }
    return function affinity(movie) {
      let score = 0;
      for (const key of traits(movie)) {
        const signal = signals.get(key);
        if (signal) score += (key === movie.category ? 26 : 6) * signal.total / (signal.count + 2);
      }
      return score;
    };
  }

  function related(selected, movies, state, metadata) {
    const terms = movie => new Set([
      ...(movie.description || '').toLowerCase().match(/\p{L}{5,}/gu) || [],
      ...(movie.recognition || []).map(cue => cue.toLowerCase())
    ]);
    const anchor = terms(selected);
    const themes = new Set(moodsFor(selected, get(metadata, selected.id) || {}));
    const cast = new Set(selected.cast || []);
    const genres = new Set(selected.genres || []);
    const scores = preferences(movies, state);
    const candidates = [];
    for (const movie of movies) {
      if (movie.id === selected.id || !recommendable(get(state, movie.id) || {})) continue;
      const common = (values, set) => Array.from(values || []).filter(value => set.has(value)).length;
      const mood = common(moodsFor(movie, get(metadata, movie.id) || {}), themes);
      const category = selected.category && movie.category === selected.category;
      const genre = common(movie.genres, genres);
      if (!mood && !category && !genre) continue;
      const score = (category ? 6 : 0) + mood * 3 + genre * 2 + common(movie.cast, cast) * 2 +
        Math.min(6, common(terms(movie), anchor)) + (formatOf(movie) === formatOf(selected) ? 1 : 0) +
        1/(1+Math.abs(movie.year-selected.year)) + scores(movie)/12;
      candidates.push({movie,score});
    }
    return candidates.sort(compareCandidates).slice(0,8).map(item => item.movie);
  }

  /** choose({movies,state,scoreMap,metadata,mood,format,time,skipped}) is pure.
   * Excluded titles are never brought back to fill a slot. Fewer than three
   * matches produces fewer choices; an unmarked title stays unmarked.
   */
  function choose(input) {
    input = input || {};
    var filters = normalizeFilters(input);
    var skipped = idSet(input.skipped);
    var seen = new Set();
    var matched = [];
    var skippedCount = 0;
    (Array.isArray(input.movies) ? input.movies : []).forEach(function (movie) {
      if (!movie || typeof movie.id !== 'string' || !movie.id || seen.has(movie.id)) return;
      seen.add(movie.id);
      if (skipped.has(movie.id)) skippedCount++;
      var entry = get(input.state, movie.id) || {};
      var status = entry.status === undefined ? 'unmarked' : entry.status;
      if (!recommendable(entry)) return;
      var meta = get(input.metadata, movie.id) || {};
      var type = formatOf(movie);
      if (filters.format !== 'all' && type !== filters.format) return;
      if (filters.mood !== 'any' && !moodsFor(movie, meta).includes(filters.mood)) return;
      var duration = runtime(movie, meta);
      if (filters.time === 'episode' && type !== 'series') return;
      if (filters.time === 'under100' || filters.time === 'under120') {
        var ceiling = filters.time === 'under100' ? 100 : 120;
        if (type !== 'movie' || duration.minutes === null || duration.minutes >= ceiling) return;
      }
      var score = get(input.scoreMap, movie.id);
      matched.push({movie: movie, meta: meta, status: status, runtime: duration,
        score: typeof score === 'number' && Number.isFinite(score) ? score : 0});
    });
    var eligible = matched.filter(function (item) { return !skipped.has(item.movie.id); }).sort(compareCandidates);
    var chosen = [];
    if (eligible.length) chosen.push(eligible[0]);
    if (eligible.length > 1) chosen.push(eligible.find(function (item) {
      return item.movie.id !== chosen[0].movie.id && item.movie.category !== chosen[0].movie.category;
    }) || eligible[1]);
    var used = new Set(chosen.map(function (item) { return item.movie.id; }));
    var third = wildcard(eligible.filter(function (item) { return !used.has(item.movie.id); }), chosen, filters);
    if (third) chosen.push(third);
    return {
      choices: chosen.map(function (item, index) { return choice(item, ['safe', 'stretch', 'wildcard'][index]); }),
      eligibleCount: eligible.length,
      skippedCount: skippedCount,
      filters: filters,
      emptyReason: emptyReason(filters, matched.length, eligible.length)
    };
  }

  /** Optional in-memory wrapper. Resetting the page starts a fresh session. */
  function createSession() {
    var skipped = new Set();
    return {
      choose: function (input) {
        var extra = idSet(input && input.skipped);
        return choose(Object.assign({}, input, {skipped: new Set(Array.from(skipped).concat(Array.from(extra)))}));
      },
      skip: function (id) { if (typeof id === 'string' && id) skipped.add(id); return Array.from(skipped); },
      reset: function () { skipped.clear(); return []; },
      skipped: function () { return Array.from(skipped); }
    };
  }

  return {choose, createSession, recommendable, preferences, related, moodsFor, daily, homePicks};
});
