/* TV controls use the application's real DOM controls. Viewing history is never read or written here.
 * Gamepad API: https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API
 * Standard layout: https://w3c.github.io/gamepad/#remapping
 */
(function () {
  'use strict';

  function spatialIndex(origin, rectangles, direction) {
    var horizontal = direction === 'left' || direction === 'right';
    var sign = direction === 'left' || direction === 'up' ? -1 : 1;
    var ox = (origin.left + origin.right) / 2;
    var oy = (origin.top + origin.bottom) / 2;
    var best = -1;
    var bestScore = Infinity;
    rectangles.forEach(function (rect, index) {
      var dx = (rect.left + rect.right) / 2 - ox;
      var dy = (rect.top + rect.bottom) / 2 - oy;
      var forward = (horizontal ? dx : dy) * sign;
      if (forward <= 2) return;
      var cross = Math.abs(horizontal ? dy : dx);
      var crossGap = horizontal ? Math.max(0, origin.top - rect.bottom, rect.top - origin.bottom) : Math.max(0, origin.left - rect.right, rect.left - origin.right);
      var gap = direction === 'right' ? Math.max(0, rect.left - origin.right) : direction === 'left' ? Math.max(0, origin.left - rect.right) : direction === 'down' ? Math.max(0, rect.top - origin.bottom) : Math.max(0, origin.top - rect.bottom);
      var score = gap + forward * 0.35 + cross * 1.6 + crossGap * 4 + (crossGap > 0 ? 500 : 0);
      if (score < bestScore) { bestScore = score; best = index; }
    });
    return best;
  }
  function inRailView(rect, rail, viewportWidth) {
    // A rail may contain laid-out cards beyond its clipped horizontal viewport.
    return Math.min(rect.right, rail.right, viewportWidth) - Math.max(rect.left, rail.left, 0) > 0;
  }
  function focusMatchIndex(saved, candidates) {
    if (!saved) return -1;
    function preferred(matches) {
      var sameRow = matches.find(function (index) { return candidates[index].row === saved.row; });
      return sameRow === undefined ? (matches.length ? matches[0] : -1) : sameRow;
    }
    function indexes(predicate) {
      return candidates.reduce(function (result, candidate, index) { if (predicate(candidate)) result.push(index); return result; }, []);
    }
    if (saved.filter) return preferred(indexes(function (candidate) {
      return candidate.filter === saved.filter && candidate.value === saved.value;
    }));
    if (!saved.action) return -1;
    var actions = indexes(function (candidate) {
      return candidate.action === saved.action && ['rating', 'direction', 'mood'].every(function (key) {
        return saved[key] === undefined || saved[key] === candidate[key];
      });
    });
    if (saved.movieId) {
      var sameMovie = actions.filter(function (index) { return candidates[index].movieId === saved.movieId; });
      if (sameMovie.length) return preferred(sameMovie);
      // A skipped choice can be replaced in the same column while retaining its action.
      return saved.choiceRole ? preferred(actions.filter(function (index) { return candidates[index].choiceRole === saved.choiceRole; })) : -1;
    }
    return preferred(actions);
  }
  function createRepeater(delay, interval) {
    delay = delay === undefined ? 280 : delay;
    interval = interval === undefined ? 120 : interval;
    var held = null;
    var nextAt = 0;
    var seen = 0;
    return {
      next: function (key, now) {
        if (!key) { held = null; nextAt = 0; return false; }
        // A page that stood still cannot tell a tap from a held direction.
        var stalled = now - seen > 200;
        seen = now;
        if (key !== held) { held = key; nextAt = now + delay; return true; }
        if (stalled) { nextAt = Math.max(nextAt, now + interval); return false; }
        if (now >= nextAt) { nextAt = now + interval; return true; }
        return false;
      },
      reset: function () { held = null; nextAt = 0; }
    };
  }
  function createButtonEdges() {
    var previous = new Set();
    return {
      prime: function (actions) { previous = new Set(actions); },
      next: function (actions) { var edges = actions.filter(function (action) { return !previous.has(action); }); previous = new Set(actions); return edges; },
      reset: function () { previous.clear(); }
    };
  }
  function editSearchText(value, start, end, key) {
    var prefix = value.slice(0, start);
    var suffix = value.slice(end);
    if (key === 'clear') return {value: '', caret: 0};
    if (key === 'backspace') {
      if (start === end) prefix = Array.from(prefix).slice(0, -1).join('');
      return {value: prefix + suffix, caret: prefix.length};
    }
    return {value: prefix + key + suffix, caret: prefix.length + key.length};
  }
  function standardInput(pad, deadzone) {
    if (!pad || pad.connected === false || pad.mapping !== 'standard') return null;
    deadzone = deadzone === undefined ? 0.55 : deadzone;
    var pressed = function (index) {
      var button = pad.buttons && pad.buttons[index];
      return Boolean(button && (button.pressed || button.value > 0.5));
    };
    var x = Number(pad.axes && pad.axes[0]) || 0;
    var y = Number(pad.axes && pad.axes[1]) || 0;
    var horizontal = Number(pressed(15)) - Number(pressed(14));
    var vertical = Number(pressed(13)) - Number(pressed(12));
    var direction = null;
    if (horizontal || vertical) direction = vertical ? (vertical > 0 ? 'down' : 'up') : (horizontal > 0 ? 'right' : 'left');
    else if (Math.max(Math.abs(x), Math.abs(y)) >= deadzone) direction = Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
    var actions = [[0, 'select'], [1, 'back'], [2, 'bookmark'], [3, 'search'], [4, 'previousShelf'], [5, 'nextShelf'],
      [6, 'previousPage'], [7, 'nextPage'], [8, 'help'], [9, 'tv'], [10, 'audio'], [11, 'subtitles']]
      .filter(function (item) { return pressed(item[0]); }).map(function (item) { return item[1]; });
    return {direction: direction, actions: actions};
  }
  // Clamp incomplete shelves to their last title and don't wrap horizontally.
  function caseDestination(index, count, columns, direction) {
    if (direction === 'left') return index % columns === 0 ? index : index - 1;
    if (direction === 'right') return (index + 1) % columns === 0 || index === count-1 ? index : index + 1;
    if (direction === 'up') return index - columns;
    return (Math.floor(index / columns) + 1) * columns >= count ? count : Math.min(index + columns, count - 1);
  }
  // Pure helpers allow deterministic geometry/input tests without claiming physical-controller coverage.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {caseDestination, spatialIndex: spatialIndex, inRailView: inRailView, focusMatchIndex: focusMatchIndex, createRepeater: createRepeater, createButtonEdges: createButtonEdges, editSearchText: editSearchText, standardInput: standardInput};
    return;
  }
  if (typeof document === 'undefined') return;

  function init() {
    var preferenceKey = 'gostermovies:display:v1';
    var selector = 'button,a[href],input:not([type="hidden"]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
    var cardSelector = '.movie-card,.home-hero,.tonight-card,.discovery-card';
    var largeScreen = window.matchMedia('(min-width: 1100px)');
    var explicitPreference = null;
    var enabled = false;
    var connected = false;
    var frame = null;
    var padIndex = null;
    var priming = true;
    var buttonEdges = createButtonEdges();
    var repeater = createRepeater();
    var lastFocus = null;
    var ring = null;
    var usingPad = false;
    var hintTimer, tipTimer, shortcuts;
    var hoveredCard = null;
    var repairFrame = null;
    var dialogReturns = new WeakMap();
    var searchDialog = null;
    var searchTarget = null;
    var searchDone = false;
    var controllerText = 'Controller: press a button to connect';
    var feedback = '';
    var feedbackTimer = null;
    var $ = function (id) { return document.getElementById(id); };

    function parsePreference(raw) {
      try { var value = JSON.parse(raw); return typeof value === 'boolean' ? value : value && typeof value.tv === 'boolean' ? value.tv : null; }
      catch (_) { return null; }
    }
    try { explicitPreference = parsePreference(window.localStorage.getItem(preferenceKey)); } catch (_) { /* Display preference is optional. */ }
    function status() {
      var node = $('tvControllerStatus');
      var text = feedback || controllerText;
      if (node && node.textContent !== text) node.textContent = text;
    }
    function say(message) {
      feedback = message;
      clearTimeout(feedbackTimer);
      status();
      feedbackTimer = setTimeout(function () { feedback = ''; status(); }, 4000);
    }
    function setMode(value, save) {
      enabled = Boolean(value);
      document.documentElement.classList.toggle('tv-mode', enabled);
      document.body.classList.toggle('tv-mode', enabled);
      var toggle = $('tvModeToggle');
      if (toggle) {
        toggle.setAttribute('aria-pressed', String(enabled));
        toggle.setAttribute('aria-label', enabled ? 'Turn off TV mode' : 'Turn on TV mode');
        toggle.title = enabled ? 'Switch to compact browsing' : 'Use large TV controls';
        var label = toggle.querySelector('[data-tv-label],span');
        if (label) label.textContent = enabled ? 'TV mode: On' : 'TV mode: Off';
        else toggle.textContent = enabled ? 'TV mode: On' : 'TV mode: Off';
      }
      if (ring) ring.classList.toggle('tv-focus', enabled || usingPad);
      if ($('tvQuickMode')) $('tvQuickMode').textContent = enabled ? 'Switch to desktop' : 'Switch to TV mode';
      if (save) {
        explicitPreference = enabled;
        try { window.localStorage.setItem(preferenceKey, JSON.stringify({version: 1, tv: enabled})); }
        catch (_) { say('TV display changed for this tab; this browser could not save the setting.'); }
      }
      if (enabled || usingPad) repairFocus();
    }
    function toggleMode() {
      var active = document.activeElement;
      setMode(!enabled, true);
      if (active !== document.body && permitted(active)) focus(active);
      else if (usingPad) focus(firstControl());
      tell(enabled ? 'TV mode on' : 'Desktop mode');
    }
    function tell(message) {
      // The player and nested dialogs are in the browser's top layer.
      var tip = $('tvTip') || node('div', '', '');
      tip.id = 'tvTip';
      tip.setAttribute('role', 'status');
      (topDialog() || document.body).append(tip);
      tip.textContent = message;
      clearTimeout(tipTimer);
      tipTimer = setTimeout(() => tip.remove(), 1700);
    }
    function padHints() {
      document.body.classList.add('pad-hints');
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => document.body.classList.remove('pad-hints'), 4300);
    }
    // A high-resolution PC monitor is not by itself a reason to enlarge the UI.
    function defaultMode() { return connected || (!window.gmApi && largeScreen.matches); }
    function automaticMode() { var automatic = defaultMode(); if (explicitPreference === null && enabled !== automatic) setMode(automatic, false); }
    function visible(node) {
      if (!node || !node.isConnected || node.disabled || node.getAttribute('aria-disabled') === 'true' || node.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
      // Closed <details> descendants can still have measurable boxes.
      const closed = node.closest('details:not([open])');
      if (closed && node !== closed.querySelector(':scope > summary')) return false;
      if (!node.getClientRects().length) return false;
      var style = window.getComputedStyle(node);
      return style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse';
    }
    function topDialog() {
      var dialogs = Array.from(document.querySelectorAll('dialog[open]'));
      if (!dialogs.length) return null;
      var active = document.activeElement && document.activeElement.closest('dialog[open]');
      return active || dialogs[dialogs.length - 1];
    }
    function scope() { return topDialog() || document; }
    function controls(container) { return Array.from((container || scope()).querySelectorAll(selector)).filter(visible); }
    function permitted(node) {
      var modal = topDialog();
      return visible(node) && (!modal || modal.contains(node));
    }
    function rowKey(node) {
      var row = node && node.closest('.home-row');
      if (row) return row.dataset.rowId || row.dataset.homeRow || row.id || 'row-' + Array.from(document.querySelectorAll('.home-row')).indexOf(row);
      var group = node && node.closest('[data-tv-group]');
      return group ? 'group:' + (group.dataset.tvGroup || group.id || Array.from(document.querySelectorAll('[data-tv-group]')).indexOf(group)) : null;
    }
    function railVisible(node) {
      var rail = node.closest('.home-rail,.catalog-rail');
      return !rail || inRailView(node.getBoundingClientRect(), rail.getBoundingClientRect(), window.innerWidth);
    }
    function describe(node) {
      var card = node.closest(cardSelector);
      var dialog = node.closest('dialog');
      var filter = node.dataset.discoveryFilter || (node.hasAttribute('data-tonight-mood') ? 'mood' : node.hasAttribute('data-tonight-time') ? 'time' : undefined);
      var value = node.dataset.value;
      if (value === undefined) value = filter === 'mood' ? node.dataset.tonightMood : filter === 'time' ? node.dataset.tonightTime : undefined;
      return {node: node, id: node.id, movieId: (card && card.dataset.movieId) || node.dataset.movieId,
        row: rowKey(node), action: node.dataset.action, rating: node.dataset.rating,
        direction: node.dataset.direction, mood: node.dataset.mood, filter: filter, value: value,
        choiceRole: card && card.dataset.discoveryRole, dialog: dialog, rect: node.getBoundingClientRect()};
    }
    function revealCase(node) {
      // The fixed TV header and help strip are not part of the scrollport.
      // Center a whole row once, without re-scrolling between adjacent cases.
      // A menu that stands at the side covers nothing at the top.
      var bar = document.querySelector('.topbar')?.getBoundingClientRect();
      var top = bar && bar.height < innerHeight / 2 ? bar.bottom : 0;
      var bottom = document.querySelector('.tv-control-help')?.getBoundingClientRect().top || innerHeight;
      var rect = node.getBoundingClientRect();
      if (rect.top < top + 12 || rect.bottom > bottom - 12) {
        window.scrollBy({top: Math.round((rect.top + rect.bottom - top - bottom) / 2), behavior: 'instant'});
      }
    }
    // Keep the caption, progress and focus ring in the same safe area as the
    // cover. scrollIntoView on the button alone leaves all three under the HUD.
    function revealPoster(node) {
      const card = node.closest('.movie-card');
      const rail = card.closest('.home-rail');
      const rect = card.getBoundingClientRect();
      const bar = document.querySelector('.topbar')?.getBoundingClientRect();
      const top = bar && bar.height < innerHeight / 2 ? bar.bottom : 0;
      const bottom = innerHeight - (document.querySelector('.tv-control-help')?.offsetHeight || 0);
      let start = rect.top;
      if (rail) {
        const bounds = rail.getBoundingClientRect();
        const style = getComputedStyle(rail);
        const left = bounds.left + parseFloat(style.paddingLeft);
        const right = bounds.right - parseFloat(style.paddingRight);
        const dx = rect.left < left - 2 ? rect.left - left : rect.right > right + 2 ? rect.right - right : 0;
        if (dx) rail.scrollBy({left: dx, behavior: 'instant'});
        const head = rail.closest('.home-row').getBoundingClientRect().top;
        if (rect.bottom - head < bottom - top - 24) start = head;
      }
      if (start < top + 9 || rect.bottom > bottom - 9) {
        const shift = (start + rect.bottom - top - bottom) / 2;
        window.scrollBy({top: Math.round(shift), behavior: 'instant'});
      }
    }
    window.gmTvReveal = node => (enabled || usingPad) && focus(node);
    function nearestColumn(from, options) {
      const bounds = from.getBoundingClientRect();
      const x = bounds.left + bounds.width / 2;
      let best, distance = Infinity;
      for (const option of options) {
        const r = option.getBoundingClientRect();
        if (!r.width) continue;
        const d = Math.abs(r.left + r.width / 2 - x);
        if (d < distance) { distance = d; best = option; }
      }
      return best;
    }
    // Home can contain hundreds of posters. Only measure the adjacent row.
    // Pointer arrows and overlaid bookmarks are not stops between shelves.
    function homeStep(current, direction) {
      const row = current.closest('.home-row');
      const vertical = direction === 'up' || direction === 'down';
      if (row && current.closest('.movie-card')) {
        if (!vertical) {
          const card = current.closest('.movie-card');
          const next = direction === 'left' ? card.previousElementSibling : card.nextElementSibling;
          focus(next?.querySelector('.poster-button'));
          return true;
        }
        const next = direction === 'up' ? row.previousElementSibling : row.nextElementSibling;
        if (next?.matches('.home-row')) {
          focus(nearestColumn(current, next.querySelectorAll('.poster-button')));
          return true;
        }
        if (direction === 'up' && focus(nearestColumn(current, document.querySelectorAll('#homeScreen .mood-card')))) return true;
        return direction === 'down';
      }
      if (!vertical && current.matches('.mood-card')) {
        const next = direction === 'left' ? current.previousElementSibling : current.nextElementSibling;
        if (next?.matches('.mood-card')) return focus(next);
      }
      if (direction === 'down' && current.matches('.mood-card')) {
        const first = $('homeScreen')?.querySelector('.home-rail');
        if (first) return focus(nearestColumn(current, first.querySelectorAll('.poster-button')));
      }
      return false;
    }
    function menuStep(current, direction) {
      const menu = $('toolsMenu');
      if (!menu?.open) return false;
      if (direction === 'left') { menu.open = false; focus(menu.querySelector('summary')); return true; }
      const list = controls(menu);
      const at = list.indexOf(current);
      if (at < 0) focus(list[1] || list[0]);
      else if (direction === 'down' || direction === 'up') focus(list[at + (direction === 'down' ? 1 : -1)]);
      return true;
    }
    function focus(node) {
      if (!permitted(node)) return false;
      node.focus({preventScroll: true});
      if (document.activeElement !== node) return false;
      if (ring && ring !== node) ring.classList.remove('tv-focus');
      ring = node;
      if (enabled || usingPad) ring.classList.add('tv-focus');
      if ((enabled || usingPad) && node.matches('.poster-button') && node.closest('.movie-card')) revealPoster(node);
      else if ((enabled || usingPad) && node.matches('.store-case,.ru-card')) revealCase(node);
      else if ((enabled || usingPad) && node.matches('.store-camera-button,.store-shelf-button')) {
        var stage = node.closest('.store-scene-stage');
        var rect = stage.getBoundingClientRect();
        if (rect.top < 0 || rect.bottom > innerHeight - 120) stage.scrollIntoView({block:'center',behavior:'instant'});
        if (node.matches('.store-shelf-button')) return true;
        var strip = node.parentElement;
        var bounds = strip.getBoundingClientRect(), button = node.getBoundingClientRect();
        if (button.right > bounds.right - 10) strip.scrollLeft += button.right - bounds.right + 10;
        if (button.left < bounds.left + 10) strip.scrollLeft -= bounds.left - button.left + 10;
      }
      else node.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
      lastFocus = describe(node);
      return true;
    }
    function firstControl(container) {
      container = container || scope();
      var candidates = controls(container);
      if (container === document) {
        if (permitted($('ruOpen'))) return $('ruOpen');
        if (document.body.classList.contains('ru-view')) return candidates.find(node => node.matches('.ru-card')) || $('ruSearch');
        var mood = candidates.find(node => node.matches('.vibe-cloud[aria-pressed=true]'));
        if (mood) return mood;
        var feature = [$('homeFeaturePlay'), $('homeChooseTonight'), $('homeFeatureDetails')].find(function (node) {
          if (!permitted(node)) return false;
          var rect = node.getBoundingClientRect();
          return rect.bottom > 0 && rect.top < window.innerHeight;
        });
        if (feature) return feature;
        var posters = candidates.filter(function (node) { return node.matches('.poster-button,.store-case,.catalog-card,.ru-card'); });
        var onScreen = posters.find(function (node) { var r = node.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight && railVisible(node); });
        return onScreen || posters[0] || candidates[0];
      }
      return candidates[0];
    }
    function locate(description) {
      var container = scope();
      var candidates = controls(container);
      if (description) {
        if (description.id) { var byId = $(description.id); if (permitted(byId)) return byId; }
        if (permitted(description.node)) return description.node;
        var matchingIndex = focusMatchIndex(description, candidates.map(describe));
        if (matchingIndex >= 0) return candidates[matchingIndex];
        if (description.rect) {
          var center = description.rect;
          return candidates.sort(function (a, b) {
            var distance = function (node) { var r = node.getBoundingClientRect(); return Math.hypot((r.left + r.right - center.left - center.right) / 2, (r.top + r.bottom - center.top - center.bottom) / 2); };
            return distance(a) - distance(b);
          })[0];
        }
      }
      return firstControl(container);
    }
    function lostFocus() {
      var active = document.activeElement;
      return !active || active === document.body || active === document.documentElement || !permitted(active);
    }
    function pageActive() { return !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus()); }
    function repairFocus() {
      if ((!enabled && !usingPad) || !pageActive() || !lastFocus || !lostFocus() || repairFrame !== null || globalThis.gmStoreWalk?.on) return;
      repairFrame = requestAnimationFrame(function () {
        repairFrame = null;
        if ((!enabled && !usingPad) || !lostFocus()) return;
        var description = lastFocus;
        if (description.dialog && !description.dialog.open) description = dialogReturns.get(description.dialog) || null;
        focus(locate(description));
      });
    }
    function torrentStep(current, direction) {
      const panel = $('torrentDialog');
      const choices = controls(panel);
      const rows = choices.filter(n => n.matches('.torrent-row'));
      const options = choices.filter(n => n.matches('.torrent-actions button'));
      const left = direction === 'left', down = direction === 'down';
      const at = rows.indexOf(current);
      const chosen = rows.find(n => n.getAttribute('aria-pressed') === 'true') || rows[0];
      if (at >= 0) {
        if (direction === 'up') focus(rows[at-1] || options[0] || (permitted($('torrentBack')) ? $('torrentBack') : $('torrentBrowse')));
        else if (down) focus(rows[at+1]);
        else if (left && options.length) focus(options[0]);
        return;
      }
      if (options.includes(current)) {
        if (direction === 'up') focus($('torrentBack'));
        else if (down) focus(chosen);
        else focus(options[options.indexOf(current) + (left ? -1 : 1)]);
        return;
      }
      if (current.id === 'torrentBack') return focus(down ? options[0] || chosen : $('torrentClose'));
      if (current.id === 'torrentClose') return focus(choices[1]);
      if (current.id === 'torrentBrowse') return focus(down ? rows[0] : $('torrentLink'));
      if (down) return focus($('torrentBrowse'));
      if (direction === 'up') return focus($('torrentClose'));
      focus($(left ? 'torrentLink' : 'torrentCheck'));
    }
    function navigate(direction) {
      var current = document.activeElement;
      if (topDialog()?.id === 'gosterHome') return $('gosterHome').direction(direction);
      if (topDialog()?.id === 'cabinet') return $('cabinet').direction(direction);
      if (topDialog()?.id === 'torrentDialog') return torrentStep(current, direction);
      if (!topDialog() && (menuStep(current, direction) || homeStep(current, direction))) return;
      var candidates = controls();
      if (!candidates.length) return;
      if (!candidates.includes(current)) { focus(firstControl()); return; }
      if (document.body.classList.contains('ru-view') && !topDialog()) {
        var tab = document.querySelector('.ru-tab[aria-pressed=true]');
        var ruActions = candidates.filter(node => node.matches('.ru-actions button'));
        var ruTools = candidates.filter(node => node.matches('.ru-tab,#ruSearch,.ru-sort'));
        if (current.matches('.topbar *') && direction === 'down' && focus(ruActions[0] || tab)) return;
        if (ruActions.includes(current) && direction === 'up' && focus(document.querySelector('[data-shelf=ru]'))) return;
        if (ruActions.includes(current) && direction === 'down' && focus(tab)) return;
        if (ruTools.includes(current)) {
          if (direction === 'up' && focus(ruActions[0] || document.querySelector('[data-shelf=ru]'))) return;
          if (direction === 'down' && focus(document.querySelector('.ru-card') || document.querySelector('.ru-browse'))) return;
          if ((direction === 'left' || direction === 'right') && focus(ruTools[ruTools.indexOf(current) + (direction === 'left' ? -1 : 1)])) return;
        }
        if (current.matches('.ru-card')) {
          var ruGroup = current.closest('.ru-group');
          var ruCards = Array.from(ruGroup.querySelectorAll('.ru-card'));
          var cols = getComputedStyle(current.parentElement).gridTemplateColumns.split(' ').length;
          var slot = caseDestination(ruCards.indexOf(current), ruCards.length, cols, direction);
          var prev = ruGroup.previousElementSibling?.querySelectorAll('.ru-card');
          if (slot < 0) {
            focus(ruGroup.querySelector('.ru-more') || (prev && prev[Math.max(0, prev.length + slot)]) || tab);
          } else if (slot >= ruCards.length) {
            var after = ruGroup.nextElementSibling;
            focus(after?.querySelector('.ru-more') || after?.querySelector('.ru-card') || after);
          } else focus(ruCards[slot]);
          return;
        }
        if (current.matches('.ru-more')) {
          var parent = current.closest('.ru-group');
          if (direction === 'up' && focus(parent.previousElementSibling?.querySelector('.ru-card') || tab)) return;
          if (direction === 'down' && focus(parent.querySelector('.ru-card'))) return;
        }
      }
      if (document.body.classList.contains('vibe-view') && !topDialog()) {
        var clouds = candidates.filter(node => node.matches('.vibe-cloud'));
        var selected = clouds.find(node => node.getAttribute('aria-pressed') === 'true');
        var moodActions = candidates.filter(node => node.matches('.vibe-actions button'));
        if (current.matches('.topbar *') && direction === 'down' && focus(selected)) return;
        if (clouds.includes(current)) {
          var width = matchMedia('(max-width:700px)').matches ? 2 : 3;
          var destination = caseDestination(clouds.indexOf(current), clouds.length, width, direction);
          if (destination < 0) focus(document.querySelector('.primary-shelves [data-shelf=vibe]'));
          else if (destination >= clouds.length) focus(moodActions[0]);
          else focus(clouds[destination]);
          return;
        }
        if (moodActions.includes(current)) {
          if (direction === 'up') focus(selected);
          if (direction === 'left' || direction === 'right')
            focus(moodActions[moodActions.indexOf(current) + (direction === 'right' ? 1 : -1)]);
          return;
        }
      }
      var ticket = current.closest('.lucky-ticket');
      if (ticket) {
        var actions = candidates.filter(node => node.matches('footer button'));
        if (direction === 'down' && current.matches('select')) focus(actions[0]);
        if (direction === 'up' && current.matches('button')) focus(ticket.querySelector('select'));
        if (direction === 'left' || direction === 'right') {
          var action = actions.indexOf(current);
          if (action >= 0) focus(actions[action + (direction === 'right' ? 1 : -1)]);
        }
        return;
      }
      // A layered 3D stage has a visual order that spatial distances alone
      // cannot describe. Keep D-pad/stick moves within the row of camera controls.
      var cameras = candidates.filter(node => node.matches('.store-camera-button'));
      var cases = candidates.filter(node => node.matches('.store-case'));
      var shelves = candidates.filter(node => node.matches('.store-shelf-button'));
      var browse = cameras.find(node => node.matches('.store-browse-cases'));
      if (current.id === 'storeSearchButton' && direction === 'right' && focus(document.querySelector('.lucky-draw'))) return;
      if (current.matches('.lucky-draw')) {
        if (direction === 'left' && focus($('storeSearchButton'))) return;
        if (direction === 'down' && focus(document.querySelector('.store-year[aria-pressed=true]'))) return;
      }
      if (current.matches('.store-aisle,.store-year') && (direction === 'left' || direction === 'right')) {
        var filters = candidates.filter(node => node.matches('.store-aisle,.store-year'));
        focus(filters[filters.indexOf(current) + (direction === 'right' ? 1 : -1)]);
        return;
      }
      function shelfButton(row, column) {
        return shelves.find(node => Number(node.dataset.row) === row && Number(node.dataset.column) === column);
      }
      if (current.matches('.store-shelf-button')) {
        var row = Number(current.dataset.row);
        var column = Number(current.dataset.column);
        if (direction === 'left' || direction === 'right') {
          if (!focus(shelfButton(row,column + (direction === 'left' ? -1 : 1))))
            focus(cameras.find(node => node.dataset.page === (direction === 'left' ? 'prev' : 'next')));
        } else if (direction === 'up') {
          if (!focus(shelfButton(row-1,column))) focus(document.querySelector('.store-year[aria-pressed=true]'));
        } else if (!focus(shelfButton(row+1,column))) focus(cameras.find(node => node.dataset.storeCamera === '1') || browse);
        return;
      }
      if (current.matches('.store-case')) {
        var columns = getComputedStyle(current.parentElement).gridTemplateColumns.split(' ').length;
        var next = caseDestination(cases.indexOf(current), cases.length, columns, direction);
        if (next < 0) focus(browse || document.querySelector('.store-year[aria-pressed=true]'));
        else if (next >= cases.length) focus(candidates.find(node => node.closest('.store-footer')));
        else focus(cases[next]);
        return;
      }
      if (current.closest('.store-footer') && direction === 'up' && focus(cases[cases.length-1])) return;
      if (cameras.length) {
        var activeCamera = cameras.indexOf(current);
        if (activeCamera >= 0) {
          if (direction === 'left' || direction === 'right') {
            focus(cameras[activeCamera + (direction === 'right' ? 1 : -1)]);
            return;
          }
          if (direction === 'down' && focus(cases[0])) return;
          if (direction === 'up' && shelves.length && focus(shelfButton(2, Math.min(7,activeCamera)) || shelves.at(-1))) return;
          if (direction === 'up' && focus(document.querySelector('.store-year[aria-pressed=true]'))) return;
        }
        if (current.matches('.store-year,.store-aisle') && direction === 'down' && focus(shelves[0] || cameras[0])) return;
      }
      // The full-width filter summary's center is farther from Play than
      // the checkbox below it. Keep each step in the visible filter rows.
      if (current.closest('#detailPlayback')) {
        var expanded = $('playFilters').open, stacked = matchMedia('(max-width:470px)').matches;
        var filterPath = {
          detailPlay: {down: 'playFilterToggle'},
          detailPrepare: {left: 'playData', down: 'playFilterToggle'},
          playQuality: {right: 'playData', down: 'playFilterToggle'},
          playData: {left: 'playQuality', right: 'detailPrepare', down: 'playFilterToggle'},
          playFilterToggle: {up: 'detailPlay', down: expanded ? 'playPicture' : 'prepareBackground'},
          playPicture: {up: 'playFilterToggle', right: 'playSound', down: stacked ? 'playSound' : 'playEnglish'},
          playSound: {up: stacked ? 'playPicture' : 'playFilterToggle', left: 'playPicture', down: stacked ? 'playEnglish' : 'playReset'},
          playEnglish: {up: stacked ? 'playSound' : 'playPicture', right: 'playReset', down: stacked ? 'playReset' : 'prepareBackground'},
          playReset: {up: stacked ? 'playEnglish' : 'playSound', left: 'playEnglish', down: 'prepareBackground'},
          prepareBackground: {up: expanded ? (stacked ? 'playReset' : 'playEnglish') : 'playFilterToggle', down: 'prepareResume'},
          prepareResume: {up: 'prepareBackground', down: 'notifyReady'},
          notifyReady: {up: 'prepareResume', down: 'playWarm'},
          playWarm: {up: 'notifyReady'}
        };
        if (permitted($('detailMarkWatched'))) {
          const mark = $('detailMarkWatched');
          const below = mark.getBoundingClientRect().top >= $('detailPlay').getBoundingClientRect().bottom;
          filterPath.detailPlay[below ? 'down' : 'right'] = mark.id;
          filterPath.detailMarkWatched = { [below ? 'up' : 'left']: 'detailPlay', down: 'playFilterToggle' };
          if (below) filterPath.playFilterToggle.up = mark.id;
          if (permitted($('detailContinue'))) {
            if (!below) filterPath.detailPlay.down = 'detailContinue';
            filterPath.detailMarkWatched.down = 'detailContinue';
            filterPath.detailContinue = { up: below ? mark.id : 'detailPlay', down: permitted($('playSeason')) ? 'playSeason' : 'playQuality' };
            filterPath.playQuality.up = filterPath.playData.up = filterPath.detailPrepare.up = 'detailContinue';
            filterPath.detailOffline = { up: 'detailContinue', down: 'playFilterToggle' };
            filterPath.playFilterToggle.up = 'playQuality';
          }
        }
        if (permitted($('playAutoplay'))) {
          filterPath.playAutoplay = {up: filterPath.prepareBackground.up, down: 'playPrefetch'};
          filterPath.playPrefetch = {up: 'playAutoplay', down: 'prepareBackground'};
          filterPath.prepareBackground.up = 'playPrefetch';
          for (var row of Object.values(filterPath)) {
            if (row.down === 'prepareBackground' && row !== filterPath.playPrefetch) row.down = 'playAutoplay';
          }
        }
        if (permitted($('playSettingsToggle'))) {
          const settingsOpen = $('playSettings').open;
          for (const row of Object.values(filterPath)) {
            if (row.down === 'prepareBackground') row.down = 'playSettingsToggle';
          }
          filterPath.playSettingsToggle = {
            up: filterPath.prepareBackground.up,
            down: settingsOpen ? 'prepareBackground' : null
          };
          filterPath.prepareBackground.up = 'playSettingsToggle';
        }
        var stepTo = filterPath[current.id]?.[direction];
        if (stepTo && focus($(stepTo))) return;
        if (current.id === 'playWarm' && direction === 'down' && focus($('filmDialog').querySelector('.title-trailer'))) return;
      }
      if (current.matches('#playerDialog input[type=range], #detailPlayback input[type=number]') && (direction === 'left' || direction === 'right') === (current.id === 'playerSeek')) {
        var amount = current.id === 'playerSeek' ? 10 : 1;
        if (direction === 'left' || direction === 'down') current.stepDown(amount);
        else current.stepUp(amount);
        current.dispatchEvent(new Event('input', {bubbles: true}));
        current.dispatchEvent(new Event('change', {bubbles: true}));
        return;
      }
      if (current.matches('.catalog-card') && (direction === 'left' || direction === 'right')) {
        var neighbour = direction === 'left' ? current.previousElementSibling : current.nextElementSibling;
        if (neighbour && neighbour.matches('.catalog-card') && focus(neighbour)) return;
      }
      var rail = current.closest('.home-rail');
      var targets = candidates.filter(function (node) { return node !== current; });
      if (direction === 'up' || direction === 'down') {
        targets = targets.filter(function (node) {
          var targetRail = node.closest('.home-rail,.catalog-rail');
          return !targetRail || (targetRail !== rail && node.matches('.poster-button,.catalog-card') && railVisible(node));
        });
      }
      var index = spatialIndex(current.getBoundingClientRect(), targets.map(function (node) { return node.getBoundingClientRect(); }), direction);
      if (index >= 0) focus(targets[index]);
    }
    function typing(node) { return Boolean(node && (['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName) || node.isContentEditable)); }
    function select() {
      var current = document.activeElement;
      if (!permitted(current) || current === document.body) { focus(firstControl()); return; }
      if (current.matches('#toolsMenu > summary')) {
        current.click();
        if ($('toolsMenu').open) focus(controls($('toolsMenu'))[1]);
        return;
      }
      if (current.matches('#torrentLink,#hName,#hURL') && usingPad) return openSearch(false,current);
      if (current.id === 'filmSearch' || current.id === 'storeSearch' || current.id === 'ruSearch') { openSearch(false, current); return; }
      if (current.matches('#filmDialog textarea:not([readonly]), #shotDialog textarea')) { openSearch(false,current); return; }
      if (current.tagName === 'SELECT') {
        if (globalThis.gmPadChoice?.(current)) return;
        var options = Array.from(current.options).filter(function (option) { return !option.disabled && !(option.parentElement.tagName === 'OPTGROUP' && option.parentElement.disabled); });
        if (!options.length) return;
        var index = options.findIndex(function (option) { return option.value === current.value; });
        current.value = options[(index + 1) % options.length].value;
        current.dispatchEvent(new Event('input', {bubbles: true}));
        current.dispatchEvent(new Event('change', {bubbles: true}));
        return;
      }
      if (current.matches('button,a[href],summary,input[type="checkbox"],input[type="radio"],[role="button"]')) current.click();
      else current.focus();
    }
    function back() {
      var dialog = topDialog();
      if (dialog?.id === 'gosterHome') return dialog.back();
      if (dialog?.id === 'cabinet') return dialog.back();
      if (dialog?.id === 'torrentDialog') return globalThis.GosterTorrents.back();
      if (dialog) { dialog.close(); return; }
      var menu = $('toolsMenu');
      if (menu && menu.open) { menu.open = false; focus(menu.querySelector('summary')); return; }
      if (typing(document.activeElement)) { focus(firstControl()); return; }
      var navigation = window.GosterMoviesNavigation;
      if (navigation && typeof navigation.goHome === 'function' && typeof navigation.isHome === 'function' && !navigation.isHome()) navigation.goHome();
      var homeControl = [$('homeChooseTonight'), $('homeFeatureDetails')].find(permitted);
      if (homeControl) focus(homeControl);
    }
    function bookmark() {
      var dialog = topDialog();
      if (dialog) {
        if (dialog.id === 'filmDialog' && permitted($('detailWatchlist'))) $('detailWatchlist').click();
        else {
          var choiceCard = document.activeElement && document.activeElement.closest('.tonight-card,.discovery-card');
          var choiceSave = choiceCard && choiceCard.querySelector('button[data-action="watchlist"]');
          if (choiceSave && dialog.contains(choiceSave) && permitted(choiceSave)) choiceSave.click();
        }
        return;
      }
      var active = document.activeElement;
      if (active?.matches('.ru-card,#ruOpen')) {
        active.click();
        if (permitted($('detailWatchlist'))) $('detailWatchlist').click();
        return;
      }
      if (active && active.closest('.home-hero') && permitted($('homeFeatureWatchlist'))) { $('homeFeatureWatchlist').click(); return; }
      var card = active && active.closest('.movie-card,.tonight-card,.discovery-card');
      if (!card && hoveredCard && visible(hoveredCard)) card = hoveredCard;
      var control = card && card.querySelector('button[data-action="watchlist"]');
      if (control && !control.disabled && visible(card)) control.click();
      else say('Focus a title, then press X to save it for later.');
    }
    function shelf(step) {
      if (topDialog()) return;
      var nav = $('shelfNav');
      var buttons = nav ? Array.from(nav.querySelectorAll('button[data-shelf]')).filter(visible) : [];
      if (!buttons.length) return;
      var index = buttons.findIndex(function (button) { return button.getAttribute('aria-current') === 'page' || button.classList.contains('active'); });
      var next = buttons[(Math.max(index, 0) + step + buttons.length) % buttons.length];
      next.click(); focus(next);
    }
    function pageJump(step) {
      var current = document.activeElement;
      if (current.matches('.store-shelf-button,.store-camera-button')) {
        var button = document.querySelector('.store-camera-button[data-page=' + (step < 0 ? 'prev' : 'next') + ']');
        if (permitted(button)) {
          // Changing the bank reuses the same cover buttons. Refocus the
          // slot afterwards so the 3D selection highlights its new movie.
          if (current.matches('.store-shelf-button')) button.focus({preventScroll: true});
          button.click();
          focus(permitted(current) ? current : document.querySelector('.store-shelf-button:not([hidden])') || button);
          return;
        }
      }
      var rail = current.closest('.home-rail,.catalog-rail');
      var grid = current.closest('.movie-grid,.store-shelves,.ru-grid');
      var item = current.closest('.movie-card')?.querySelector('.poster-button') || current;
      if (!rail && !grid) {
        // From the header or feature, enter the first shelf directly.
        var first = controls().find(el => el.matches('.poster-button,.store-case,.catalog-card,.ru-card'));
        if (step > 0) focus(first);
        else if (first) focus(firstControl());
        return;
      }
      var items = Array.from((rail || grid).querySelectorAll('.poster-button,.catalog-card,.store-case,.ru-card')).filter(visible);
      var index = items.indexOf(item);
      if (index < 0 || items.length < 2) return;
      var start = items[0].getBoundingClientRect();
      var count;
      if (rail) {
        var stride = Math.abs(items[1].getBoundingClientRect().left - start.left);
        const style = getComputedStyle(rail);
        const usable = rail.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        count = Math.max(1, 1 + Math.floor((usable - start.width + 2) / (stride || start.width)));
      } else {
        var columns = items.findIndex(el => el.getBoundingClientRect().top > start.top + start.height / 2);
        if (columns < 1) return;
        var row = items[columns].getBoundingClientRect().top - start.top;
        count = columns * Math.max(1, Math.floor((innerHeight - 160) / row));
      }
      focus(items[Math.max(0, Math.min(items.length - 1, index + count * step))]);
    }
    function node(tag, className, text) {
      var element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      if (tag === 'button') element.type = 'button';
      return element;
    }
    function toggleShortcuts() {
      if (shortcuts.open) { shortcuts.close(); return; }
      var menu = $('toolsMenu');
      if (menu?.open) {
        menu.open = false;
        focus(menu.querySelector('summary'));
      }
      shortcuts.showModal();
      focus($('tvHelpDone'));
    }
    function setupShortcuts() {
      var link = node('button', 'menu-action', 'Controller shortcuts');
      link.id = 'tvHelp';
      link.append(node('kbd', '', '?'));
      link.onclick = toggleShortcuts;
      $('tvFullscreen')?.after(link);
      for (var [key, text] of [['Menu', 'TV mode'], ['View', 'Shortcuts']]) {
        var hint = node('span');
        hint.append(node('kbd', '', key), text);
        document.querySelector('.tv-control-keys')?.append(hint);
      }
      shortcuts = node('dialog', 'dialog');
      shortcuts.id = 'tvShortcuts';
      shortcuts.setAttribute('aria-labelledby', 'tvHelpTitle');
      var heading = node('h2', '', 'Controller shortcuts');
      heading.id = 'tvHelpTitle';
      var groups = node('div', 'tv-help-grid');
      function group(title, rows) {
        var section = node('section');
        section.append(node('h3', '', title));
        for (var [key, label] of rows) {
          var item = node('div');
          item.append(node('kbd', '', key), label);
          section.append(item);
        }
        groups.append(section);
      }
      group('Browse', [
        ['A / B', 'Select / back'], ['X', 'Toggle watchlist'], ['Y', 'Search'],
        ['LB / RB', 'Shelves or adjacent titles'], ['LT / RT', 'Page through covers'], ['L3 / R3', 'Open torrent / 3D shelf']
      ]);
      group('Player', [
        ['X', 'Play / pause'], ['Y', 'Full screen'], ['LB / RB', 'Skip 10 seconds'],
        ['LT / RT', 'Volume down / up'], ['L3 / R3', 'Audio / subtitles if available']
      ]);
      group('Always available', [['Menu / Start', 'Toggle TV mode'], ['View / Select', 'Show or hide shortcuts']]);
      group('On-screen keyboard', [['X / Y', 'Delete / space'], ['RT', 'Done or save note']]);
      var footer = node('footer');
      if (globalThis.GosterTorrents) {
        const direct = node('button','button secondary','Open torrent');
        direct.id = 'tvTorrent';
        direct.onclick = () => { shortcuts.close(); globalThis.GosterTorrents.open(); };
        footer.append(direct);
      }
      var mode = node('button', 'button secondary');
      mode.id = 'tvQuickMode';
      mode.onclick = toggleMode;
      var done = node('button', 'button primary', 'Done');
      done.id = 'tvHelpDone';
      done.onclick = () => shortcuts.close();
      footer.append(mode, done);
      shortcuts.append(heading, node('p', '', 'Move with the D-pad or left stick. Click a stick for L3 or R3.'), groups, footer);
      document.body.append(shortcuts);
    }
    function searchInput() {
      if (document.body.classList.contains('ru-view') && $('ruSearch')) return $('ruSearch');
      return document.body.classList.contains('store-view') && $('storeSearch') ? $('storeSearch') : $('filmSearch');
    }
    function makeSearch() {
      searchDialog = node('dialog', 'dialog tv-search-dialog');
      searchDialog.id = 'tvSearchDialog';
      searchDialog.setAttribute('aria-labelledby', 'tvSearchTitle');
      var header = node('div', 'dialog-header');
      var title = node('h2', '', 'Search your library'); title.id = 'tvSearchTitle';
      var close = node('button', 'button secondary', 'Close'); close.setAttribute('aria-label', 'Close on-screen keyboard');
      close.addEventListener('click', function () { searchDialog.close(); });
      header.append(title, close);
      var label = node('label', 'sr-only', 'Search titles, actors, or story details'); label.htmlFor = 'tvSearchProxy'; label.id = 'tvSearchPrompt';
      var input = node('input', 'tv-keyboard-input'); input.id = 'tvSearchProxy'; input.type = 'search'; input.autocomplete = 'off'; input.spellcheck = false;
      input.placeholder = 'Title, actor, or a detail you remember';
      var field = input;
      var note = node('textarea','tv-keyboard-input');
      note.id = 'tvNoteProxy'; note.rows = 2; note.hidden = true;
      var punctuation = node('div','tv-keyboard-actions');
      punctuation.hidden = true;
      var upper = false;
      searchDialog.prepare = function (editing, playlist) {
        note.hidden = !editing;
        punctuation.hidden = !editing && !playlist;
        for (const item of punctuation.children) if (item !== shift)
          item.hidden = item.hasAttribute('data-playlist') ? !playlist : !editing;
        field.hidden = editing;
        input = editing ? note : field;
        label.htmlFor = input.id;
        upper = false;
        shift.setAttribute('aria-pressed','false');
        done.textContent = editing ? 'Save note' : 'Done';
        return input;
      };
      var keyboard = node('div', 'tv-keyboard'); keyboard.setAttribute('role', 'group'); keyboard.setAttribute('aria-label', 'On-screen keyboard');
      // Six columns are also declared here, so the keyboard remains usable if custom CSS is unavailable.
      keyboard.style.display = 'grid'; keyboard.style.gridTemplateColumns = 'repeat(6, minmax(0, 1fr))';
      var sync = function (finished) {
        if (searchTarget && searchTarget.isConnected) {
          // Typing with a controller is slow. Send just the completed query.
          if (finished !== true && (input === note || (window.gmApi && searchTarget.id === 'filmSearch'))) return;
          searchTarget.value = input.value;
          searchTarget.dispatchEvent(new Event('input', {bubbles: true}));
        }
      };
      function edit(value) {
        var start = input.selectionStart === null ? input.value.length : input.selectionStart;
        var end = input.selectionEnd === null ? start : input.selectionEnd;
        var edited = editSearchText(input.value, start, end, value);
        input.value = input.maxLength >= 0 ? edited.value.slice(0, input.maxLength) : edited.value;
        var caret = Math.min(edited.caret, input.value.length);
        input.setSelectionRange(caret, caret); sync();
      }
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').forEach(function (character) {
        var key = node('button', 'tv-key', character); key.addEventListener('click', function () { edit(upper ? character : character.toLowerCase()); }); keyboard.append(key);
      });
      var shift = node('button','button secondary','Shift');
      shift.onclick = function () { upper = !upper; shift.setAttribute('aria-pressed',String(upper)); };
      punctuation.append(shift);
      [['.', '.'],[',', ','],['New line','\n']].forEach(function (item) {
        var key = node('button','button secondary',item[0]);
        key.onclick = function () { edit(item[1]); };
        punctuation.append(key);
      });
      for(const mark of ['-', '_']) {
        const key = node('button','button secondary',mark);
        key.setAttribute('data-playlist','');
        key.onclick = () => edit(mark);
        punctuation.append(key);
      }
      var actions = node('div', 'tv-key-actions tv-keyboard-actions');
      [['Space', ' '], ['Backspace', 'backspace'], ['Clear', 'clear']].forEach(function (item) {
        var key = node('button', 'button secondary tv-key-action', item[0]); key.addEventListener('click', function () { edit(item[1]); }); actions.append(key);
      });
      var done = node('button', 'button primary tv-key-action', 'Done');
      function finish() {
        sync(true);
        // Store search reaches a remote catalog. Submit once, after typing,
        // instead of making a request for each on-screen keyboard character.
        if (searchTarget && searchTarget.id === 'storeSearch' && searchTarget.isConnected) {
          var form = searchTarget.form || searchTarget.closest('form');
          if (form) {
            if (typeof form.requestSubmit === 'function') form.requestSubmit();
            else form.dispatchEvent(new Event('submit', {bubbles: true, cancelable: true}));
          }
        }
        if (input === note && searchTarget.id === 'inspoNote') $('saveInspoNote').click();
        searchDone = input !== note;
        searchDialog.close();
      }
      done.addEventListener('click', finish); actions.append(done);
      searchDialog.shortcut = function (action) {
        if (action === 'bookmark') edit('backspace');
        else if (action === 'search') edit(' ');
        else if (action === 'nextPage') finish();
      };
      input.addEventListener('input', sync);
      input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); finish(); } });
      note.addEventListener('keydown', function (event) { if (event.key === 'Enter' && event.ctrlKey) { event.preventDefault(); finish(); } });
      searchDialog.addEventListener('click', function (event) {
        if (event.target !== searchDialog) return;
        var rect = searchDialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) searchDialog.close();
      });
      searchDialog.append(header, label, input, note, keyboard, punctuation, actions);
      document.body.append(searchDialog);
    }
    function openSearch(keyboardTyping, explicitInput) {
      var target = explicitInput || searchInput();
      if (!target) return;
      var editing = target.tagName === 'TEXTAREA';
      var dialog = topDialog();
      if (dialog && dialog.id !== 'filmDialog' && dialog !== searchDialog && !target.matches('#torrentLink,#hName,#hURL') && !(editing && dialog.id === 'shotDialog')) { say('Close this panel before searching.'); return; }
      if (dialog && dialog.id === 'filmDialog' && !editing) dialog.close();
      if (!searchDialog) makeSearch();
      if (searchDialog.open) { focus(keyboardTyping ? $('tvSearchProxy') : searchDialog.querySelector('.tv-key')); return; }
      dialogReturns.set(searchDialog, lastFocus);
      searchTarget = target;
      var inStore = target.id === 'storeSearch';
      $('tvSearchTitle').textContent = editing ? 'Edit your note' : inStore ? 'Search GOSTBUSTERS' : 'Search your library';
      $('tvSearchPrompt').textContent = editing ? 'Movie note' : inStore ? 'Find a film from 1990–2012' : 'Search titles, actors, or story details';
      var input = searchDialog.prepare(editing, target.matches('#hURL,#hName'));
      input.placeholder = editing ? target.placeholder : inStore ? 'Find a film from back then' : 'Title, actor, or a detail you remember';
      if (target.id === 'torrentLink') {
        $('tvSearchTitle').textContent = 'Enter info hash';
        $('tvSearchPrompt').textContent = input.placeholder = '40 letters and numbers, or paste a magnet link';
      }
      if (target.matches('#hName,#hURL')) {
        $('tvSearchTitle').textContent = 'Pin a playlist';
        $('tvSearchPrompt').textContent = input.placeholder = target.id==='hURL' ? 'Playlist ID (starts with PL, RD, OLAK, UU or VL)' : target.placeholder;
      }
      if (target.id === 'ruSearch') {
        $('tvSearchTitle').textContent = 'Search RU';
        $('tvSearchPrompt').textContent = input.placeholder = 'English title, transliteration, year or genre';
      }
      if (target.maxLength >= 0) input.maxLength = target.maxLength;
      else input.removeAttribute('maxlength');
      input.value = target.value; input.setSelectionRange(input.value.length, input.value.length);
      searchDone = false;
      searchDialog.showModal();
      focus(keyboardTyping ? input : searchDialog.querySelector('.tv-key'));
    }
    async function fullscreen() {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
        else say('This browser does not offer full screen. TV mode still works.');
      } catch (_) { say('Full screen was not allowed. TV mode still works.'); }
    }
    function fullscreenLabel() {
      var button = $('tvFullscreen'); if (!button) return;
      var active = Boolean(document.fullscreenElement);
      button.setAttribute('aria-pressed', String(active));
      button.setAttribute('aria-label', active ? 'Exit full screen' : 'Enter full screen');
      var label = button.querySelector('span');
      if (label) label.textContent = active ? 'Exit full screen' : 'Full screen';
    }
    function pads() {
      if (typeof navigator.getGamepads !== 'function') { controllerText = 'Controller API unavailable · Keyboard controls work'; status(); return []; }
      try { return Array.from(navigator.getGamepads() || []).filter(function (pad) { return pad && pad.connected !== false; }); }
      catch (_) { controllerText = 'Controller access unavailable · Keyboard controls work'; status(); return []; }
    }
    function stopPolling() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null; priming = true; buttonEdges.reset(); repeater.reset();
    }
    function updatePadStatus(list) {
      var wasConnected = connected;
      connected = list.length > 0;
      if (list.some(function (pad) { return pad.mapping === 'standard'; })) {
        controllerText = 'Controller connected';
        if (!wasConnected) padHints();
      }
      else if (list.length) controllerText = 'Controller detected; standard mapping unavailable · Use keyboard';
      else if (typeof navigator.getGamepads === 'function' && !controllerText.includes('access unavailable')) controllerText = 'Controller: press a button to connect';
      status(); automaticMode();
    }
    function runAction(action) {
      var dialog = topDialog();
      if (action === 'tv') return toggleMode();
      if (action === 'help') return toggleShortcuts();
      if (dialog?.id === 'gosterHome' && dialog.gamepad(action)) return;
      if (dialog?.id === 'cabinet' && dialog.gamepad(action)) return;
      if (!dialog && action === 'subtitles' && window.gmBrowseShelf) return window.gmBrowseShelf();
      if (dialog && dialog === searchDialog && !['back','select'].includes(action)) return dialog.shortcut(action);
      if (dialog && dialog.id === 'playerDialog') {
        if (['previousPage','nextPage','audio','subtitles'].includes(action)) {
          if (!dialog.classList.contains('ready') || dialog.classList.contains('confirming')) return;
          if (action === 'audio' || action === 'subtitles') {
            var track = $(action === 'audio' ? 'playerAudio' : 'playerSubtitles');
            if (permitted(track)) globalThis.gmPadChoice?.(track);
            else tell(action === 'audio' ? 'No alternate audio for this release' : 'No subtitles for this release');
          } else {
            var volume = $('playerVolume');
            if (!permitted(volume)) return;
            if (action === 'nextPage') volume.stepUp();
            else volume.stepDown();
            volume.dispatchEvent(new Event('input', { bubbles: true }));
            tell('Volume ' + Math.round(volume.value * 100) + '%');
          }
          return;
        }
        var playerKeys = {previousShelf: 'playerBack', nextShelf: 'playerAhead', bookmark: 'playerToggle', search: 'playerFullscreen'};
        if (playerKeys[action]) {
          var control = $(playerKeys[action]);
          if (permitted(control)) control.click();
          return;
        }
      }
      if (dialog?.id === 'filmDialog' && (action === 'previousShelf' || action === 'nextShelf')) {
        var adjacent = $(action === 'previousShelf' ? 'previousFilm' : 'nextFilm');
        if (permitted(adjacent) && !typing(document.activeElement)) adjacent.click();
        return;
      }
      if (!dialog && action === 'audio' && globalThis.GosterTorrents) return globalThis.GosterTorrents.open();
      if (!dialog && (action === 'previousPage' || action === 'nextPage')) return pageJump(action === 'nextPage' ? 1 : -1);
      if (action === 'back') back();
      else if (action === 'search') openSearch(false);
      else if (action === 'select') select();
      else if (action === 'bookmark') bookmark();
      else if (action === 'previousShelf') shelf(-1);
      else if (action === 'nextShelf') shelf(1);
    }
    function poll(now) {
      frame = null;
      if (!pageActive()) { stopPolling(); return; }
      var list = pads(); updatePadStatus(list);
      var usable = list.filter(function (pad) { return pad.mapping === 'standard'; });
      var pad = usable.find(function (item) { return item.index === padIndex; }) || usable[0];
      if (!pad) { stopPolling(); return; }
      if (pad.index !== padIndex) { padIndex = pad.index; priming = true; repeater.reset(); }
      var input = standardInput(pad);
      if (priming) {
        buttonEdges.prime(input.actions); repeater.next(input.direction, now); priming = false;
      } else {
        var edges = buttonEdges.next(input.actions);
        var priority = ['back', 'help', 'tv', 'search', 'previousShelf', 'nextShelf', 'previousPage', 'nextPage', 'audio', 'subtitles', 'bookmark', 'select'];
        var action = priority.find(function (item) { return edges.includes(item); });
        var move = repeater.next(input.direction, now);
        if (move || action) {
          usingPad = true;
          if (ring) ring.classList.add('tv-focus');
          if (!topDialog()) padHints();
        }
        // Walking in the video store uses both sticks directly.
        var stroll = globalThis.gmStoreWalk;
        if (stroll && stroll.on && !topDialog() && action !== 'tv' && action !== 'help') {
          stroll.drive(pad);
          if (action) stroll.act(action);
        } else {
          if (stroll) stroll.drive(null);
          if (action) runAction(action);
          else if (move) navigate(input.direction);
        }
      }
      frame = requestAnimationFrame(poll);
    }
    function wake() {
      if (!pageActive()) { stopPolling(); return; }
      var list = pads(); updatePadStatus(list);
      if (list.some(function (pad) { return pad.mapping === 'standard'; }) && frame === null) {
        priming = true; frame = requestAnimationFrame(poll);
      } else if (!list.some(function (pad) { return pad.mapping === 'standard'; })) stopPolling();
    }

    document.addEventListener('focusin', function (event) {
      var target = event.target;
      if (!target.matches || !target.matches(selector)) return;
      var dialog = target.closest('dialog[open]');
      if (dialog && (!lastFocus || lastFocus.dialog !== dialog) && !dialogReturns.has(dialog)) dialogReturns.set(dialog, lastFocus);
      lastFocus = describe(target);
      if (ring && ring !== target) ring.classList.remove('tv-focus');
      ring = target;
      if (enabled || usingPad) ring.classList.add('tv-focus');
      if ((enabled || usingPad) && target.matches('.store-case,.ru-card')) revealCase(target);
      if ((enabled || usingPad) && target.matches('.home-card .poster-button')) {
        const row = target.closest('.home-row');
        const cards = row.querySelectorAll('.home-card');
        const label = row.querySelector('.home-pick-count');
        if (label) label.textContent = (Array.prototype.indexOf.call(cards, target.closest('.home-card')) + 1) + ' / ' + cards.length;
      }
    });
    document.addEventListener('focusout', function (event) {
      const row = event.target.closest('.home-row');
      if (row && !row.contains(event.relatedTarget)) {
        const label = row.querySelector('.home-pick-count');
        if (label) label.textContent = row.querySelectorAll('.home-card').length;
      }
    });
    document.addEventListener('pointerdown', function () {
      usingPad = false;
      if (!enabled && ring) ring.classList.remove('tv-focus');
    });
    document.addEventListener('pointerover', function (event) { hoveredCard = event.target.closest && event.target.closest('.movie-card,.tonight-card,.discovery-card'); });
    document.addEventListener('close', function (event) {
      if (!event.target.matches || !event.target.matches('dialog')) return;
      var dialog = event.target;
      var returnTo = dialogReturns.get(dialog);
      var results = dialog === searchDialog && searchDone;
      var searchedStore = results && searchTarget && searchTarget.id === 'storeSearch';
      dialogReturns.delete(dialog);
      setTimeout(function () {
        if (results && !topDialog()) {
          if (searchTarget?.id === 'ruSearch' && focus(document.querySelector('.ru-card') || $('ruSearch'))) return;
          var storeResult = searchedStore && Array.from(document.querySelectorAll('#videoStoreScreen .store-case')).find(permitted);
          focus(storeResult || (searchedStore && permitted($('storeSearch')) ? $('storeSearch') : firstControl()));
        }
        else if (lostFocus() && !globalThis.gmStoreWalk?.on) focus(locate(returnTo));
      }, 0);
    }, true);
    document.addEventListener('keydown', function (event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      var active = document.activeElement;
      if (globalThis.gmStoreWalk?.on && !topDialog()) return;
      if (event.key === '?' && !typing(active)) {
        event.preventDefault(); event.stopImmediatePropagation();
        if (!event.repeat) toggleShortcuts();
        return;
      }
      if (!enabled) return;
      var direction = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right'}[event.key];
      if (direction && active && (active.matches('#playerDialog input, #detailPlayback input') ||
          (active.matches('#playerDialog select, #detailPlayback select') && (direction === 'left' || direction === 'right')))) {
        event.preventDefault(); event.stopImmediatePropagation(); navigate(direction); return;
      }
      if (active?.matches('#torrentLink,#hName,#hURL') && ['up','down'].includes(direction)) {
        event.preventDefault(); event.stopImmediatePropagation(); navigate(direction); return;
      }
      if (direction && !typing(active)) {
        event.preventDefault(); event.stopImmediatePropagation(); navigate(direction); return;
      }
      if (event.key === 'Enter' && active && (active.id === 'filmSearch' || active.id === 'storeSearch' || active.id === 'ruSearch')) {
        event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) openSearch(false, active); return;
      }
      if (event.key === 'Enter' && !typing(active)) {
        event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) select(); return;
      }
      var backKey = event.key === 'Escape' || event.key === 'BrowserBack' || (event.key === 'Backspace' && !typing(active));
      if (backKey && active && active.tagName !== 'SELECT' && (topDialog() || !typing(active))) {
        event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) back();
      }
    }, true);
    globalThis.gmPadActive = () => usingPad;
    setupShortcuts();
    if ($('tvModeToggle')) $('tvModeToggle').addEventListener('click', toggleMode);
    if ($('tvFullscreen')) $('tvFullscreen').addEventListener('click', fullscreen);
    document.addEventListener('fullscreenchange', fullscreenLabel);
    window.addEventListener('gamepadconnected', wake);
    window.addEventListener('gamepaddisconnected', function () { priming = true; wake(); });
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('blur', stopPolling);
    window.addEventListener('pagehide', stopPolling);
    window.addEventListener('gostermovies:navigate', function (event) {
      hoveredCard = null;
      if ((!enabled && !usingPad) || topDialog() || typing(document.activeElement)) return;
      if ((event.detail && event.detail.home) || lostFocus()) focus(firstControl());
    });
    window.addEventListener('storage', function (event) {
      if (event.key !== preferenceKey && event.key !== null) return;
      explicitPreference = event.key === null ? null : parsePreference(event.newValue);
      setMode(explicitPreference === null ? defaultMode() : explicitPreference, false);
    });
    if (largeScreen.addEventListener) largeScreen.addEventListener('change', automaticMode);
    else largeScreen.addListener(automaticMode);
    var observer = new MutationObserver(function () { repairFocus(); });
    observer.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open']});
    setMode(explicitPreference === null ? defaultMode() : explicitPreference, false);
    fullscreenLabel(); wake();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
