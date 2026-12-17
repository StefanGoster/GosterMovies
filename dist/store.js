/* Persistence boundary for the archive. It never deletes keys or writes to the legacy v1 keys. */
(function (root) {
  'use strict';
  var keys = Object.freeze({
    current: 'stefan-film-archive:v2',
    legacy: 'stefan-film-archive:v1',
    migration: 'stefan-film-archive:migration-backup:v1',
    restore: 'stefan-film-archive:before-import:v2',
    legacyRestore: 'stefan-film-archive:before-import:v1',
    inspo: 'gostermovies:inspo:v1'
  });
  var definitions = [
    {key: keys.current, label: 'Current saved list'},
    {key: keys.legacy, label: 'Original list from before the update'},
    {key: keys.migration, label: 'Original migration backup'},
    {key: keys.restore, label: 'Before the last import'},
    {key: keys.legacyRestore, label: 'Before an earlier import'}
  ];
  var knownKeys = definitions.map(function (item) { return item.key; }).concat(keys.inspo);
  var inspoFields = ['inspo', 'inspoNote', 'inspoTags'];
  var own = function (object, key) { return Object.prototype.hasOwnProperty.call(object, key); };

  function create(options) {
    options = options || {};
    var storage = options.storage;
    var movies = options.movies;
    var api = options.stateAPI;
    if (!Array.isArray(movies) || !api || !api.parse || !api.archive || !api.clone) {
      throw new Error('The archive needs its catalog and state API.');
    }
    var ids = new Set(movies.map(function (movie) { return movie.id; }));
    if (ids.size !== movies.length) throw new Error('The catalog contains repeated film IDs.');
    var state = blank(false);
    var appliedUpdates = [];
    var pendingUpdates = new Set();
    var loaded = false;
    var dirty = false;
    var canSave = false;
    var allowAbsent = false;
    var warning = '';
    var notice = '';
    var source = 'memory';
    var restoreAvailable = false;
    var recoveryAvailable = false;
    var inspoRaw = null;
    var inspoData = Object.create(null);
    var inspoSeen = false;

    function blank(seed) {
      var result = api.parse({schema: 'stefan-film-archive', version: 2, entries: []}, movies);
      if (seed) (api.initialWatched || []).forEach(function (id) {
        if (result[id]) result[id].status = 'watched';
      });
      return result;
    }
    function snapshot() {
      return {state: api.clone(state), canSave: canSave, warning: warning, notice: notice,
        source: source, restoreAvailable: restoreAvailable, recoveryAvailable: recoveryAvailable,
        appliedUpdates: appliedUpdates.slice()};
    }
    function extendCatalog() {
      var nextIds = new Set();
      movies.forEach(function (movie) {
        if (!movie || typeof movie.id !== 'string' || !movie.id || nextIds.has(movie.id)) throw new Error('The catalog contains an invalid or repeated film ID.');
        nextIds.add(movie.id);
      });
      ids.forEach(function (id) { if (!nextIds.has(id)) throw new Error('An existing catalog title cannot be removed.'); });
      var defaults = blank(false);
      var expanded = api.clone(state);
      nextIds.forEach(function (id) { if (!ids.has(id)) expanded[id] = defaults[id]; });
      state = expanded;
      ids = nextIds;
      // Metadata arrives before another tab's archive event. Extending the
      // vocabulary must not save, discard unsaved edits, or change selections.
      return snapshot();
    }
    function union() {
      return Array.from(new Set([].concat.apply([], arguments)));
    }
    function read(key) {
      if (!storage || typeof storage.getItem !== 'function') throw new Error('Browser storage is unavailable.');
      var raw = storage.getItem(key);
      if (raw !== null && typeof raw !== 'string') throw new Error('Browser storage returned an invalid value.');
      return raw;
    }
    function write(key, raw) {
      if (!storage || typeof storage.setItem !== 'function') throw new Error('Browser storage is unavailable.');
      storage.setItem(key, raw);
      if (read(key) !== raw) throw new Error('The saved copy could not be verified.');
    }
    function inspoEntry(item) {
      return {inspo: item.inspo === true, inspoNote: typeof item.inspoNote === 'string' ? item.inspoNote : '',
        inspoTags: Array.isArray(item.inspoTags) ? item.inspoTags.slice() : []};
    }
    function projectInspo(value) {
      var result = Object.create(null);
      movies.forEach(function (movie) {
        var item = value[movie.id];
        if (item && inspoFields.some(function (key) { return own(item, key); })) result[movie.id] = inspoEntry(item);
      });
      return result;
    }
    function withInspo(value, data) {
      var result = api.clone(value);
      Object.keys(data).forEach(function (id) {
        if (ids.has(id) && result[id]) Object.assign(result[id], inspoEntry(data[id]));
      });
      return result;
    }
    function inspoSignature(data) {
      return JSON.stringify(Object.keys(data).sort().map(function (id) { return [id, data[id]]; }));
    }
    function decodeInspo(raw) {
      var value = JSON.parse(raw);
      if (!value || value.schema !== 'gostermovies-inspo' || value.version !== 1 || !Array.isArray(value.entries) ||
        Object.keys(value).some(function (key) { return !['schema', 'version', 'savedAt', 'entries'].includes(key); })) {
        throw new Error('The inspiration copy is invalid.');
      }
      var data = Object.create(null);
      var allowedTags = api.inspoTags || ['lighting', 'style', 'composition', 'world', 'sound', 'reel'];
      value.entries.forEach(function (item) {
        if (!item || typeof item.id !== 'string' || !item.id || own(data, item.id) ||
          Object.keys(item).some(function (key) { return key !== 'id' && !inspoFields.includes(key); }) ||
          !inspoFields.some(function (key) { return own(item, key); }) ||
          (own(item, 'inspo') && typeof item.inspo !== 'boolean') ||
          (own(item, 'inspoNote') && (typeof item.inspoNote !== 'string' || item.inspoNote.length > 2000)) ||
          (own(item, 'inspoTags') && (!Array.isArray(item.inspoTags) || item.inspoTags.length > allowedTags.length ||
            new Set(item.inspoTags).size !== item.inspoTags.length || item.inspoTags.some(function (tag) { return !allowedTags.includes(tag); })))) {
          throw new Error('The inspiration copy contains an invalid entry.');
        }
        // A newer catalog may contain IDs this tab has not loaded. Keep their
        // validated creative metadata; never invent or overwrite their history.
        data[item.id] = inspoEntry(item);
      });
      return {data: data, raw: raw, value: value};
    }
    function readInspo() {
      var raw = read(keys.inspo);
      if (raw === null) {
        if (inspoSeen) throw new Error('The inspiration copy was removed.');
        return {data: Object.create(null), raw: null, value: null};
      }
      return decodeInspo(raw);
    }
    function rememberInspo(copy) {
      inspoRaw = copy.raw;
      inspoData = copy.data;
      if (copy.raw !== null) inspoSeen = true;
    }
    function protectInspo(candidate, expectedRaw) {
      var previous = readInspo();
      if (previous.raw !== expectedRaw) throw new Error('The inspiration copy changed in another tab.');
      var data = projectInspo(candidate);
      Object.keys(previous.data).forEach(function (id) { if (!ids.has(id)) data[id] = inspoEntry(previous.data[id]); });
      if (inspoSignature(data) !== inspoSignature(previous.data)) {
        var value = {schema: 'gostermovies-inspo', version: 1, savedAt: new Date().toISOString(),
          entries: Object.keys(data).sort().map(function (id) { return Object.assign({id: id}, inspoEntry(data[id])); })};
        var raw = JSON.stringify(value);
        write(keys.inspo, raw);
        rememberInspo({data: data, raw: raw, value: value});
      } else rememberInspo(previous);
      // No sidecar is created for a history that has never contained Inspo fields.
      return withInspo(candidate, data);
    }
    function preserveImportedInspo(candidate, previous) {
      var data = projectInspo(previous);
      var imported = projectInspo(candidate);
      Object.keys(imported).forEach(function (id) { data[id] = imported[id]; });
      return withInspo(candidate, data);
    }
    function beforeImportRaw(base, candidate) {
      var data = projectInspo(base.state);
      Object.keys(projectInspo(candidate)).forEach(function (id) {
        if (!own(data, id)) data[id] = inspoEntry({});
      });
      var previous = withInspo(base.state, data);
      // Preserve exact canonical bytes whenever they already contain the restore
      // state. Otherwise include protected Inspo and explicit empty tombstones.
      return same(previous, decode(base.raw, 2).state) ? base.raw : JSON.stringify(archive(previous, base.appliedUpdates));
    }
    function markers(value) {
      if (value === undefined) return [];
      if (!Array.isArray(value) || value.some(function (id) { return typeof id !== 'string' || !id.trim(); })) {
        throw new Error('The backup contains invalid update metadata.');
      }
      return union(value);
    }
    function decode(raw, expectedVersion) {
      var value = JSON.parse(raw);
      if (expectedVersion && (!value || value.version !== expectedVersion)) throw new Error('Unexpected archive version.');
      var parsed = api.parse(value, movies);
      return {state: parsed, appliedUpdates: markers(value.appliedUpdates), value: value, raw: raw};
    }
    function tryDecode(raw, expectedVersion) {
      if (raw === null) return null;
      try { return decode(raw, expectedVersion); } catch (_) { return null; }
    }
    function signature(value) {
      return JSON.stringify(movies.map(function (movie) { return value[movie.id]; }));
    }
    function same(a, b) { return signature(a) === signature(b); }
    function archive(value, updates) {
      var result = api.archive(value, movies);
      result.appliedUpdates = (updates || appliedUpdates).slice();
      return result;
    }
    function pause(message) {
      canSave = false;
      warning = message + ' Saving is paused. Your current list stays in this tab; export a backup before closing it.';
    }
    function scanCopies() {
      var records = [];
      var byKey = {};
      var signatures = new Set();
      var anyRaw = false;
      var unreadableKeys = [];
      var inspoProblem = false;
      var ordered = definitions.slice().sort(function (a, b) {
        var rank = function (item) { return item.key === keys.restore ? 0 : item.key === keys.legacyRestore ? 1 : 2; };
        return rank(a) - rank(b);
      });
      ordered.forEach(function (definition) {
        var raw;
        try { raw = read(definition.key); } catch (_) { unreadableKeys.push(definition.key); return; }
        if (raw === null) return;
        anyRaw = true;
        var decoded = tryDecode(raw);
        if (!decoded) return;
        byKey[definition.key] = decoded;
        // Metadata is part of identity: a batch marker can protect a later user correction.
        var identity = signature(decoded.state) + JSON.stringify(decoded.appliedUpdates.slice().sort());
        if (signatures.has(identity)) return;
        signatures.add(identity);
        var savedAt = typeof decoded.value.savedAt === 'string' && Number.isFinite(Date.parse(decoded.value.savedAt)) ? decoded.value.savedAt : null;
        records.push({key: definition.key, label: definition.label, state: api.clone(decoded.state), savedAt: savedAt,
          appliedUpdates: decoded.appliedUpdates.slice()});
      });
      try {
        var raw = read(keys.inspo);
        if (raw !== null) {
          anyRaw = true;
          var inspiration = decodeInspo(raw);
          byKey[keys.inspo] = inspiration;
          var base = loaded ? state : (byKey[keys.current] || byKey[keys.legacy] || {}).state || state;
          var combined = withInspo(base, inspiration.data);
          var updates = loaded ? appliedUpdates : (byKey[keys.current] || byKey[keys.legacy] || {}).appliedUpdates || [];
          var identity = signature(combined) + JSON.stringify(updates.slice().sort());
          if (!signatures.has(identity)) {
            records.push({key: keys.inspo, label: 'Saved inspiration with current viewing history', state: combined,
              savedAt: typeof inspiration.value.savedAt === 'string' && Number.isFinite(Date.parse(inspiration.value.savedAt)) ? inspiration.value.savedAt : null,
              appliedUpdates: updates.slice()});
          }
        } else if (inspoSeen) inspoProblem = true;
      } catch (_) { inspoProblem = true; unreadableKeys.push(keys.inspo); }
      return {records: records, byKey: byKey, anyRaw: anyRaw, unreadableKeys: unreadableKeys, inspoProblem: inspoProblem};
    }
    function refresh() {
      var copies = scanCopies();
      restoreAvailable = Boolean(copies.byKey[keys.restore] || copies.byKey[keys.legacyRestore]);
      recoveryAvailable = copies.records.length > 0 || Boolean(copies.byKey[keys.inspo]);
      if (copies.inspoProblem) pause('The separate inspiration copy was removed or could not be read. Existing data has been kept.');
      return copies;
    }
    function adopt(decoded, origin) {
      state = withInspo(decoded.state, inspoData);
      appliedUpdates = union(appliedUpdates, decoded.appliedUpdates);
      source = origin;
      dirty = false;
      allowAbsent = false;
      canSave = true;
      warning = '';
    }
    function commit(candidate, expectedRaw, updates, expectedInspoRaw) {
      // Detect changes observed since the last read; localStorage itself has no compare-and-swap.
      if (read(keys.current) !== expectedRaw) throw new Error('The current archive changed in another tab.');
      candidate = protectInspo(candidate, expectedInspoRaw === undefined ? inspoRaw : expectedInspoRaw);
      if (read(keys.current) !== expectedRaw) throw new Error('The current archive changed in another tab.');
      var raw = JSON.stringify(archive(candidate, updates));
      write(keys.current, raw);
      state = api.clone(candidate);
      appliedUpdates = updates.slice();
      dirty = false;
      allowAbsent = false;
      canSave = true;
      warning = '';
    }
    function loadArchive() {
      // Loading twice must not discard unsaved edits or an in-memory import.
      if (loaded) return snapshot();
      loaded = true;
      var currentRaw = null;
      var currentError = false;
      try { currentRaw = read(keys.current); } catch (_) { currentError = true; }
      var current = currentError ? null : tryDecode(currentRaw, 2);
      if (current) {
        adopt(current, 'v2');
        refresh();
        return snapshot();
      }
      var legacyRaw = null;
      var legacyError = false;
      try { legacyRaw = read(keys.legacy); } catch (_) { legacyError = true; }
      var legacy = legacyError ? null : tryDecode(legacyRaw, 1);
      if (legacy) {
        state = withInspo(legacy.state, inspoData);
        appliedUpdates = legacy.appliedUpdates.slice();
        source = 'v1';
        if (currentError || currentRaw !== null) {
          pause('The current archive could not be read. The original v1 copy is shown and the existing data has been kept.');
          refresh();
          return snapshot();
        }
        try {
          rememberInspo(readInspo());
          state = withInspo(state, inspoData);
          var existingBackup = read(keys.migration);
          // A different earlier backup may contain unique history. Never replace it silently.
          if (existingBackup !== null && existingBackup !== legacyRaw) throw new Error('A different original backup already exists.');
          if (existingBackup === null) write(keys.migration, legacyRaw);
          if (read(keys.legacy) !== legacyRaw) throw new Error('The original list changed during migration.');
          var nowRaw = read(keys.current);
          if (nowRaw !== null) {
            var now = tryDecode(nowRaw, 2);
            if (!now) throw new Error('Another tab created unreadable archive data.');
            adopt(now, 'v2');
            notice = 'The current list from another tab was loaded. The original copy was kept.';
          } else {
            commit(state, null, appliedUpdates);
            notice = 'Your original selections were restored. The original data and an exact migration backup were kept.';
          }
        } catch (_) {
          pause('The original list is available, but its safe migration could not be completed. Existing copies have been kept.');
        }
        refresh();
        return snapshot();
      }
      if (currentError || legacyError || currentRaw !== null || legacyRaw !== null) {
        pause('Saved archive data exists or could not be read. It has not been replaced, and no movies were preselected.');
        refresh();
        return snapshot();
      }
      var copies = refresh();
      if (copies.anyRaw || copies.unreadableKeys.length) {
        // Even orphaned recovery data prevents the appearance of a fresh three-film reset.
        allowAbsent = true;
        canSave = copies.unreadableKeys.length === 0;
        notice = 'No current list was found. Existing archive copies were kept and nothing was preselected.';
        if (!canSave) pause('Some saved copies could not be read. Nothing was preselected.');
        return snapshot();
      }
      state = blank(true);
      source = 'new';
      allowAbsent = true;
      canSave = true;
      try { commit(state, null, []); }
      catch (_) { pause('The initial list could not be saved in this browser.'); }
      refresh();
      return snapshot();
    }
    function load() {
      if (loaded) return snapshot();
      var inspoError = false;
      try { rememberInspo(readInspo()); } catch (_) { inspoError = true; }
      loadArchive();
      if (inspoError) {
        pause('The separate inspiration copy could not be read. Existing data has been kept.');
      } else {
        try {
          rememberInspo(readInspo());
          state = withInspo(state, inspoData);
          if (canSave) state = protectInspo(state, inspoRaw);
        } catch (_) { pause('Your inspiration could not be safely preserved. Existing copies have been kept.'); }
      }
      refresh();
      return snapshot();
    }
    function ensureLoaded() { if (!loaded) load(); }
    function latest(readOnly) {
      var raw = read(keys.current);
      var inspiration = readInspo();
      if (!readOnly) rememberInspo(inspiration);
      if (raw === null) {
        if (allowAbsent) return {state: withInspo(state, inspiration.data), appliedUpdates: appliedUpdates.slice(), raw: null, inspoRaw: inspiration.raw};
        throw new Error('The current archive was removed.');
      }
      var decoded = decode(raw, 2);
      decoded.appliedUpdates = union(appliedUpdates, decoded.appliedUpdates);
      decoded.state = withInspo(decoded.state, inspiration.data);
      decoded.inspoRaw = inspiration.raw;
      return decoded;
    }
    // The PC bridge must compare against the preserved inspiration overlay,
    // not just an older tab's canonical JSON. This check never changes storage
    // or the working copy; a queued external change simply returns false.
    function isCurrent() {
      if (!loaded || !canSave || dirty) return false;
      try {
        var current = latest(true);
        return same(state, current.state) && JSON.stringify(appliedUpdates) === JSON.stringify(current.appliedUpdates);
      } catch (_) { return false; }
    }
    function normalizeState(value) {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(function (id) { return !ids.has(id); })) {
        throw new Error('The replacement list is invalid.');
      }
      var entries = movies.map(function (movie) {
        var item = value[movie.id];
        if (!own(value, movie.id) || !item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).some(function (key) { return !['status', 'watchlist', 'rating', 'note', 'inspo', 'inspoNote', 'inspoTags'].includes(key); })) {
          throw new Error('The replacement list contains an invalid or missing film.');
        }
        return Object.assign({id: movie.id}, item);
      });
      return api.parse({schema: 'stefan-film-archive', version: 2, entries: entries}, movies);
    }
    function normalizePatch(id, patch, base) {
      if (!ids.has(id) || !patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Choose a known film and a valid change.');
      if (Object.keys(patch).some(function (key) { return !['status', 'watchlist', 'rating', 'note', 'inspo', 'inspoNote', 'inspoTags'].includes(key); })) throw new Error('The change contains an unsupported field.');
      if (own(patch, 'note') && (typeof patch.note !== 'string' || patch.note.length > 2000)) throw new Error('A note must be text of no more than 2,000 characters.');
      if (inspoFields.some(function (key) { return own(patch, key) && patch[key] === undefined; })) throw new Error('An inspiration change must have an explicit value.');
      var item = Object.assign({}, base[id], patch, {id: id});
      return api.parse({schema: 'stefan-film-archive', version: 2, entries: [item]}, movies)[id];
    }
    function change(id, patch) {
      // Validate before loading: a malformed call must not trigger even an initial storage write.
      normalizePatch(id, patch, state);
      ensureLoaded();
      notice = '';
      var before = api.clone(state);
      var base = {state: api.clone(state), appliedUpdates: appliedUpdates.slice(), raw: null, inspoRaw: inspoRaw};
      if (canSave) {
        try { base = latest(); appliedUpdates = base.appliedUpdates.slice(); }
        catch (_) { pause('The current saved list changed, was removed, or could not be read.'); }
      }
      var candidate = api.clone(base.state);
      candidate[id] = normalizePatch(id, patch, base.state);
      state = candidate;
      if (canSave && same(candidate, base.state)) {
        dirty = false;
        refresh();
        return snapshot();
      }
      dirty = dirty || !same(candidate, before);
      if (canSave) {
        try { commit(candidate, base.raw, base.appliedUpdates, base.inspoRaw); notice = 'Change saved.'; }
        catch (_) { pause('Your change could not be safely saved.'); }
      }
      if (!canSave) notice = 'Change kept in this tab only.';
      refresh();
      return snapshot();
    }
    function replace(nextState, metadata) {
      var candidate = normalizeState(nextState);
      if (metadata != null && (typeof metadata !== 'object' || Array.isArray(metadata))) throw new Error('The replacement metadata is invalid.');
      var syncing = metadata && metadata.pcSync === true;
      var importedUpdates = markers(metadata && metadata.appliedUpdates);
      ensureLoaded();
      notice = '';
      var base = {state: api.clone(state), appliedUpdates: appliedUpdates.slice(), raw: null, inspoRaw: inspoRaw};
      if (canSave) {
        try { base = latest(); }
        catch (_) { pause('The current saved list changed, was removed, or could not be read.'); }
      }
      if (syncing && (!canSave || !same(base.state, state))) throw new Error('The list changed in another tab while syncing.');
      candidate = preserveImportedInspo(candidate, base.state);
      var updates = union(appliedUpdates, base.appliedUpdates, importedUpdates);
      state = api.clone(candidate);
      appliedUpdates = updates.slice();
      source = syncing ? 'v2' : 'import';
      dirty = true;
      if (canSave && same(candidate, base.state) && JSON.stringify(updates) === JSON.stringify(base.appliedUpdates)) {
        dirty = false;
        notice = syncing ? '' : 'This backup already matches the current list. No saved data was changed.';
        refresh();
        return snapshot();
      }
      if (canSave) {
        try {
          if (!syncing && base.raw !== null) {
            var priorRestore = read(keys.restore);
            if (priorRestore !== null && !tryDecode(priorRestore, 2)) throw new Error('The existing restore copy is unreadable.');
            if (read(keys.current) !== base.raw) throw new Error('The current archive changed before import.');
            write(keys.restore, beforeImportRaw(base, candidate));
          }
          commit(candidate, base.raw, updates, base.inspoRaw);
          notice = syncing ? '' : base.raw === null ? 'Backup imported and saved.' : 'Backup imported and saved. The previous saved list is available to restore.';
        } catch (_) { pause(syncing ? 'PC changes could not be safely saved.' : 'The import could not be safely saved. Existing original data has been kept.'); }
      }
      if (!canSave) notice = syncing ? 'PC changes are held in this tab only.' : 'Backup opened in this tab only; it has not replaced the saved list.';
      refresh();
      return snapshot();
    }
    function applyConfirmed(entries, batchId) {
      if (typeof batchId !== 'string' || !batchId.trim() || (!Array.isArray(entries) || entries.length === 0)) throw new Error('The confirmed update batch is invalid.');
      var seen = new Set();
      var changes = entries.map(function (entry) {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !ids.has(entry.id) || seen.has(entry.id)) throw new Error('A confirmed update contains an unknown or repeated film.');
        if (Object.keys(entry).some(function (key) { return !['id', 'status', 'rating', 'watchlist', 'note'].includes(key); })) throw new Error('A confirmed update contains an unsupported field.');
        if (own(entry, 'note') && typeof entry.note !== 'string') throw new Error('A confirmed update note is invalid.');
        var patch = {};
        ['status', 'rating', 'watchlist', 'note'].forEach(function (key) { if (own(entry, key)) patch[key] = entry[key]; });
        if (!Object.keys(patch).length) throw new Error('A confirmed update has no selection changes.');
        normalizePatch(entry.id, patch, state);
        seen.add(entry.id);
        return {id: entry.id, patch: patch};
      });
      ensureLoaded();
      notice = '';
      var base = {state: api.clone(state), appliedUpdates: appliedUpdates.slice(), raw: null, inspoRaw: inspoRaw};
      if (canSave) {
        try { base = latest(); appliedUpdates = base.appliedUpdates.slice(); }
        catch (_) { pause('The current saved list changed, was removed, or could not be read.'); }
      }
      if (appliedUpdates.includes(batchId)) {
        if (canSave && !dirty) state = api.clone(base.state);
        refresh();
        return snapshot();
      }
      if (!canSave && pendingUpdates.has(batchId)) return snapshot();
      var candidate = api.clone(base.state);
      changes.forEach(function (change) { candidate[change.id] = normalizePatch(change.id, change.patch, candidate); });
      state = candidate;
      dirty = true;
      var updates = union(base.appliedUpdates, [batchId]);
      if (canSave) {
        try {
          commit(candidate, base.raw, updates, base.inspoRaw);
          pendingUpdates.delete(batchId);
          notice = 'Your confirmed selections were added and saved.';
        } catch (_) { pause('Your confirmed selections could not be safely saved.'); }
      }
      if (!canSave) {
        pendingUpdates.add(batchId);
        notice = 'Your confirmed selections are kept in this tab only. This update has not been marked as saved.';
      }
      refresh();
      return snapshot();
    }
    function externalChange(key, newValue) {
      if (key !== null && !knownKeys.includes(key)) return snapshot();
      ensureLoaded();
      notice = '';
      if (key !== keys.current && key !== keys.inspo && key !== null) {
        // Recovery copies never replace the active list automatically.
        if (newValue === null || !tryDecode(newValue)) pause('A saved archive copy was removed or became unreadable in another tab.');
        refresh();
        return snapshot();
      }
      try {
        // An event can be queued behind a newer update. The latest stored value wins.
        var decoded = latest();
        if (dirty && !same(state, decoded.state)) {
          pause('Another tab saved a different list while this tab has unsaved changes. Neither list was overwritten.');
        } else {
          adopt(decoded, 'v2');
          notice = 'The current saved list was updated from another tab.';
        }
      } catch (_) { pause('The current saved list or its inspiration copy was removed or became unreadable in another tab.'); }
      refresh();
      return snapshot();
    }
    function copies() { return scanCopies().records; }
    function rawBackup() {
      var raw = {};
      var unreadableKeys = [];
      knownKeys.forEach(function (key) {
        try { var value = read(key); if (value !== null) raw[key] = value; }
        catch (_) { unreadableKeys.push(key); }
      });
      return {schema: 'stefan-film-archive-recovery', version: 1, exportedAt: new Date().toISOString(),
        raw: raw, inMemory: archive(state, appliedUpdates), unreadableKeys: unreadableKeys};
    }
    return {load: load, snapshot: snapshot, isCurrent: isCurrent, extendCatalog: extendCatalog, change: change, replace: replace, applyConfirmed: applyConfirmed,
      externalChange: externalChange, copies: copies, rawBackup: rawBackup};
  }
  var exported = {create: create, keys: keys};
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  else root.FilmArchiveStore = exported;
})(typeof window !== 'undefined' ? window : {});
