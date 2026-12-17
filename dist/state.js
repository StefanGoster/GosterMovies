(function (root) {
  'use strict';
  var statuses = ['unmarked', 'unwatched', 'possible', 'watched'];
  var ratings = [null, 'liked', 'okay', 'disliked'];
  var inspoTags = ['lighting', 'style', 'composition', 'world', 'sound', 'reel'];
  var initialWatched = [];
  function blank(movies, seed) {
    return Object.fromEntries(movies.map(function (movie) {
      return [movie.id, {status: seed && initialWatched.includes(movie.id) ? 'watched' : 'unmarked', watchlist: false, rating: null}];
    }));
  }
  function clone(state) {
    return Object.fromEntries(Object.entries(state).map(function (pair) {
      var item = Object.assign({}, pair[1]);
      if (Array.isArray(item.inspoTags)) item.inspoTags = item.inspoTags.slice();
      return [pair[0], item];
    }));
  }
  function parse(value, movies) {
    if (!value || value.schema !== 'stefan-film-archive' || ![1, 2].includes(value.version) || !Array.isArray(value.entries)) {
      throw new Error('Choose a backup exported from your film archive.');
    }
    var byId = new Map(movies.map(function (movie) { return [movie.id, movie]; }));
    var seen = new Set();
    var state = blank(movies, false);
    for (var entry of value.entries) {
      if (!entry || typeof entry.id !== 'string' || !byId.has(entry.id) || seen.has(entry.id)) {
        throw new Error('The backup contains an unknown or repeated film. Your saved list has not changed.');
      }
      var movie = byId.get(entry.id);
      if ((entry.title !== undefined && entry.title !== movie.title) || (entry.year !== undefined && entry.year !== movie.year)) {
        throw new Error('A film title or year does not match this collection.');
      }
      if (typeof entry.watchlist !== 'boolean') throw new Error('The backup contains an invalid watchlist selection.');
      var status;
      if (value.version === 1) {
        if (typeof entry.watched !== 'boolean' || ![null, 'liked', 'disliked'].includes(entry.rating)) {
          throw new Error('The original backup contains an invalid watched selection or reaction.');
        }
        if (entry.rating && !entry.watched) throw new Error('The original backup rates an unmarked film.');
        status = entry.watched ? 'watched' : 'unmarked';
      } else {
        if (!statuses.includes(entry.status) || !ratings.includes(entry.rating)) throw new Error('The backup contains an invalid status or reaction.');
        status = entry.status;
      }
      state[entry.id] = {status: status, watchlist: entry.watchlist, rating: entry.rating};
      if (entry.note !== undefined) {
        if (typeof entry.note !== 'string' || entry.note.length > 2000) throw new Error('The backup contains an invalid personal note.');
        state[entry.id].note = entry.note;
      }
      // Optional fields extend v2 without migrating or resetting viewing history.
      if (entry.inspo !== undefined) {
        if (typeof entry.inspo !== 'boolean') throw new Error('The backup contains an invalid inspiration selection.');
        state[entry.id].inspo = entry.inspo;
      }
      if (entry.inspoNote !== undefined) {
        if (typeof entry.inspoNote !== 'string' || entry.inspoNote.length > 2000) throw new Error('An inspiration note must contain no more than 2,000 characters.');
        state[entry.id].inspoNote = entry.inspoNote;
      }
      if (entry.inspoTags !== undefined) {
        if (!Array.isArray(entry.inspoTags) || entry.inspoTags.length > inspoTags.length || new Set(entry.inspoTags).size !== entry.inspoTags.length || entry.inspoTags.some(function (tag) { return !inspoTags.includes(tag); })) throw new Error('The backup contains invalid inspiration tags.');
        state[entry.id].inspoTags = entry.inspoTags.slice();
      }
      seen.add(entry.id);
    }
    return state;
  }
  function archive(state, movies) {
    return {
      schema: 'stefan-film-archive',
      version: 2,
      savedAt: new Date().toISOString(),
      entries: movies.map(function (movie) {
        var item = state[movie.id];
        var entry = {id: movie.id, title: movie.title, year: movie.year, status: item.status, watched: item.status === 'watched', watchlist: item.watchlist, rating: item.rating};
        if (typeof item.note === 'string') entry.note = item.note;
        if (typeof item.inspo === 'boolean') entry.inspo = item.inspo;
        if (typeof item.inspoNote === 'string') entry.inspoNote = item.inspoNote;
        if (Array.isArray(item.inspoTags)) entry.inspoTags = item.inspoTags.slice();
        return entry;
      })
    };
  }
  function counts(state) {
    var result = {all: 0, watched: 0, possible: 0, unwatched: 0, unmarked: 0, confirmedUnwatched: 0, watchlist: 0, liked: 0, okay: 0, disliked: 0};
    for (var entry of Object.values(state)) {
      result.all++;
      if (entry.status === 'watched') result.watched++;
      else if (entry.status === 'possible') result.possible++;
      else {
        result.unwatched++;
        if (entry.status === 'unmarked') result.unmarked++;
        else result.confirmedUnwatched++;
      }
      if (entry.watchlist) result.watchlist++;
      if (entry.status === 'watched' && entry.rating) result[entry.rating]++;
    }
    return result;
  }
  var api = {blank: blank, clone: clone, parse: parse, archive: archive, counts: counts, initialWatched: initialWatched, inspoTags: inspoTags};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FilmArchiveState = api;
})(typeof window !== 'undefined' ? window : {});
