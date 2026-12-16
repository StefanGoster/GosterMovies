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
  function createRepeater(delay, interval) {
    delay = delay === undefined ? 280 : delay;
    interval = interval === undefined ? 120 : interval;
    var held = null;
    var nextAt = 0;
    return {
      next: function (key, now) {
        if (!key) { held = null; nextAt = 0; return false; }
        if (key !== held) { held = key; nextAt = now + delay; return true; }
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
    var actions = [[0, 'select'], [1, 'back'], [2, 'bookmark'], [3, 'search'], [4, 'previousShelf'], [5, 'nextShelf'], [9, 'tv']]
      .filter(function (item) { return pressed(item[0]); }).map(function (item) { return item[1]; });
    return {direction: direction, actions: actions};
  }
  // Pure helpers allow deterministic geometry/input tests without claiming physical-controller coverage.
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {spatialIndex: spatialIndex, inRailView: inRailView, createRepeater: createRepeater, createButtonEdges: createButtonEdges, editSearchText: editSearchText, standardInput: standardInput};
    return;
  }
  if (typeof document === 'undefined') return;

  function init() {
    var preferenceKey = 'gostermovies:display:v1';
    var selector = 'button,a[href],input:not([type="hidden"]),select,textarea,summary,[tabindex]:not([tabindex="-1"]),[contenteditable="true"]';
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
    var hoveredCard = null;
    var repairFrame = null;
    var dialogReturns = new WeakMap();
    var searchDialog = null;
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
      if (!enabled && ring) ring.classList.remove('tv-focus');
      if (save) {
        explicitPreference = enabled;
        try { window.localStorage.setItem(preferenceKey, JSON.stringify({version: 1, tv: enabled})); }
        catch (_) { say('TV display changed for this tab; this browser could not save the setting.'); }
      }
      if (enabled) repairFocus();
    }
    function automaticMode() { var automatic = largeScreen.matches || connected; if (explicitPreference === null && enabled !== automatic) setMode(automatic, false); }
    function visible(node) {
      if (!node || !node.isConnected || node.disabled || node.getAttribute('aria-disabled') === 'true' || node.closest('[hidden],[inert],[aria-hidden="true"]')) return false;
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
      return row ? row.dataset.rowId || row.dataset.homeRow || row.id || 'row-' + Array.from(document.querySelectorAll('.home-row')).indexOf(row) : null;
    }
    function railVisible(node) {
      var rail = node.closest('.home-rail');
      return !rail || inRailView(node.getBoundingClientRect(), rail.getBoundingClientRect(), window.innerWidth);
    }
    function describe(node) {
      var card = node.closest('.movie-card,.home-hero');
      var dialog = node.closest('dialog');
      return {node: node, id: node.id, movieId: card && card.dataset.movieId,
        row: rowKey(node), action: node.dataset.action, rating: node.dataset.rating, dialog: dialog, rect: node.getBoundingClientRect()};
    }
    function focus(node) {
      if (!permitted(node)) return false;
      node.focus({preventScroll: true});
      if (document.activeElement !== node) return false;
      if (ring && ring !== node) ring.classList.remove('tv-focus');
      ring = node;
      if (enabled) ring.classList.add('tv-focus');
      node.scrollIntoView({block: 'nearest', inline: 'nearest', behavior: 'instant'});
      lastFocus = describe(node);
      return true;
    }
    function firstControl(container) {
      container = container || scope();
      var candidates = controls(container);
      if (container === document) {
        var feature = $('homeFeaturePlay') || $('homeFeatureDetails');
        if (permitted(feature)) {
          var featureRect = feature.getBoundingClientRect();
          if (featureRect.bottom > 0 && featureRect.top < window.innerHeight) return feature;
        }
        var posters = candidates.filter(function (node) { return node.classList.contains('poster-button'); });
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
        var matches = candidates.filter(function (node) {
          var card = node.closest('.movie-card');
          var sameMovie = container !== document || (card && card.dataset.movieId === description.movieId);
          return sameMovie && description.action && node.dataset.action === description.action && (!description.rating || node.dataset.rating === description.rating);
        });
        var matching = matches.find(function (node) { return rowKey(node) === description.row; }) || matches[0];
        if (matching) return matching;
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
      if (!enabled || !pageActive() || !lastFocus || !lostFocus() || repairFrame !== null) return;
      repairFrame = requestAnimationFrame(function () {
        repairFrame = null;
        if (!enabled || !lostFocus()) return;
        var description = lastFocus;
        if (description.dialog && !description.dialog.open) description = dialogReturns.get(description.dialog) || null;
        focus(locate(description));
      });
    }
    function navigate(direction) {
      var candidates = controls();
      if (!candidates.length) return;
      var current = document.activeElement;
      if (!candidates.includes(current)) { focus(firstControl()); return; }
      if (current.matches('#playerDialog input[type=range], #detailPlayback input[type=number]') && (direction === 'left' || direction === 'right') === (current.id === 'playerSeek')) {
        var amount = current.id === 'playerSeek' ? 10 : 1;
        if (direction === 'left' || direction === 'down') current.stepDown(amount);
        else current.stepUp(amount);
        current.dispatchEvent(new Event('input', {bubbles: true}));
        current.dispatchEvent(new Event('change', {bubbles: true}));
        return;
      }
      var rail = current.closest('.home-rail');
      if (rail && (direction === 'left' || direction === 'right')) {
        // Include clipped cards here: focusing the adjacent poster scrolls it into view.
        var posters = Array.from(rail.querySelectorAll('.poster-button')).filter(visible);
        var card = current.closest('.movie-card');
        var position = posters.findIndex(function (node) { return node.closest('.movie-card') === card; });
        var adjacent = posters[position + (direction === 'left' ? -1 : 1)];
        if (position >= 0 && adjacent) focus(adjacent);
        return;
      }
      var targets = candidates.filter(function (node) { return node !== current; });
      if (direction === 'up' || direction === 'down') {
        targets = targets.filter(function (node) {
          var targetRail = node.closest('.home-rail');
          return !targetRail || (targetRail !== rail && node.classList.contains('poster-button') && railVisible(node));
        });
      }
      var index = spatialIndex(current.getBoundingClientRect(), targets.map(function (node) { return node.getBoundingClientRect(); }), direction);
      if (index >= 0) focus(targets[index]);
    }
    function typing(node) { return Boolean(node && (['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName) || node.isContentEditable)); }
    function select() {
      var current = document.activeElement;
      if (!permitted(current) || current === document.body) { focus(firstControl()); return; }
      if (current.id === 'filmSearch') { openSearch(false); return; }
      if (current.tagName === 'SELECT') {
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
      if (dialog) { dialog.close(); return; }
      var menu = $('toolsMenu');
      if (menu && menu.open) { menu.open = false; focus(menu.querySelector('summary')); return; }
      if (typing(document.activeElement)) { focus(firstControl()); return; }
      var navigation = window.GosterMoviesNavigation;
      if (navigation && typeof navigation.goHome === 'function' && typeof navigation.isHome === 'function' && !navigation.isHome()) navigation.goHome();
      if (permitted($('homeFeatureDetails'))) focus($('homeFeatureDetails'));
    }
    function bookmark() {
      var dialog = topDialog();
      if (dialog) {
        if (dialog.id === 'filmDialog' && permitted($('detailWatchlist'))) $('detailWatchlist').click();
        return;
      }
      var active = document.activeElement;
      if (active && active.closest('.home-hero') && permitted($('homeFeatureWatchlist'))) { $('homeFeatureWatchlist').click(); return; }
      var card = active && active.closest('.movie-card');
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
    function node(tag, className, text) {
      var element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = text;
      if (tag === 'button') element.type = 'button';
      return element;
    }
    function makeSearch() {
      searchDialog = node('dialog', 'dialog tv-search-dialog');
      searchDialog.id = 'tvSearchDialog';
      searchDialog.setAttribute('aria-labelledby', 'tvSearchTitle');
      var header = node('div', 'dialog-header');
      var title = node('h2', '', 'Search your library'); title.id = 'tvSearchTitle';
      var close = node('button', 'button secondary', 'Close'); close.setAttribute('aria-label', 'Close on-screen search');
      close.addEventListener('click', function () { searchDialog.close(); });
      header.append(title, close);
      var label = node('label', 'sr-only', 'Search titles, actors, or story details'); label.htmlFor = 'tvSearchProxy';
      var input = node('input', 'tv-keyboard-input'); input.id = 'tvSearchProxy'; input.type = 'search'; input.autocomplete = 'off'; input.spellcheck = false;
      input.placeholder = 'Title, actor, or a detail you remember';
      var keyboard = node('div', 'tv-keyboard'); keyboard.setAttribute('role', 'group'); keyboard.setAttribute('aria-label', 'On-screen keyboard');
      // Six columns are also declared here, so the keyboard remains usable if custom CSS is unavailable.
      keyboard.style.display = 'grid'; keyboard.style.gridTemplateColumns = 'repeat(6, minmax(0, 1fr))';
      var sync = function () { var target = $('filmSearch'); if (target) { target.value = input.value; target.dispatchEvent(new Event('input', {bubbles: true})); } };
      function edit(value) {
        var start = input.selectionStart === null ? input.value.length : input.selectionStart;
        var end = input.selectionEnd === null ? start : input.selectionEnd;
        var edited = editSearchText(input.value, start, end, value);
        input.value = edited.value;
        input.setSelectionRange(edited.caret, edited.caret); sync();
      }
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('').forEach(function (character) {
        var key = node('button', 'tv-key', character); key.addEventListener('click', function () { edit(character.toLowerCase()); }); keyboard.append(key);
      });
      var actions = node('div', 'tv-key-actions tv-keyboard-actions');
      [['Space', ' '], ['Backspace', 'backspace'], ['Clear', 'clear']].forEach(function (item) {
        var key = node('button', 'button secondary tv-key-action', item[0]); key.addEventListener('click', function () { edit(item[1]); }); actions.append(key);
      });
      var done = node('button', 'button primary tv-key-action', 'Done');
      done.addEventListener('click', function () { searchDone = true; searchDialog.close(); }); actions.append(done);
      input.addEventListener('input', sync);
      input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); searchDone = true; searchDialog.close(); } });
      searchDialog.addEventListener('click', function (event) {
        if (event.target !== searchDialog) return;
        var rect = searchDialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) searchDialog.close();
      });
      searchDialog.append(header, label, input, keyboard, actions);
      document.body.append(searchDialog);
    }
    function openSearch(keyboardTyping) {
      if (!$('filmSearch')) return;
      var dialog = topDialog();
      if (dialog && dialog.id !== 'filmDialog' && dialog !== searchDialog) { say('Close this panel before searching the library.'); return; }
      if (dialog && dialog.id === 'filmDialog') dialog.close();
      if (!searchDialog) makeSearch();
      if (searchDialog.open) { focus(keyboardTyping ? $('tvSearchProxy') : searchDialog.querySelector('.tv-key')); return; }
      dialogReturns.set(searchDialog, lastFocus);
      var input = $('tvSearchProxy'); input.value = $('filmSearch').value; input.setSelectionRange(input.value.length, input.value.length);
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
      connected = list.length > 0;
      if (list.some(function (pad) { return pad.mapping === 'standard'; })) controllerText = 'Controller connected · A select · B back';
      else if (list.length) controllerText = 'Controller detected; standard mapping unavailable · Use keyboard';
      else if (typeof navigator.getGamepads === 'function' && !controllerText.includes('access unavailable')) controllerText = 'Controller: press a button to connect';
      status(); automaticMode();
    }
    function runAction(action) {
      if ($('playerDialog').open) {
        var shortcuts = {previousShelf: 'playerBack', nextShelf: 'playerAhead', bookmark: 'playerToggle', search: 'playerFullscreen'};
        if (shortcuts[action]) {
          var control = $(shortcuts[action]);
          if (permitted(control)) control.click();
          return;
        }
      }
      if (action === 'back') back();
      else if (action === 'search') openSearch(false);
      else if (action === 'select') select();
      else if (action === 'bookmark') bookmark();
      else if (action === 'previousShelf') shelf(-1);
      else if (action === 'nextShelf') shelf(1);
      else if (action === 'tv') setMode(!enabled, true);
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
        var priority = ['back', 'search', 'tv', 'previousShelf', 'nextShelf', 'bookmark', 'select'];
        var action = priority.find(function (item) { return edges.includes(item); });
        if (action) runAction(action);
        if (repeater.next(input.direction, now) && !action) navigate(input.direction);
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
      if (enabled) ring.classList.add('tv-focus');
    });
    document.addEventListener('pointerover', function (event) { hoveredCard = event.target.closest && event.target.closest('.movie-card'); });
    document.addEventListener('close', function (event) {
      if (!event.target.matches || !event.target.matches('dialog')) return;
      var dialog = event.target;
      var returnTo = dialogReturns.get(dialog);
      var results = dialog === searchDialog && searchDone;
      dialogReturns.delete(dialog);
      setTimeout(function () {
        if (results && !topDialog()) focus(firstControl());
        else if (lostFocus()) focus(locate(returnTo));
      }, 0);
    }, true);
    document.addEventListener('keydown', function (event) {
      if (!enabled || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      var active = document.activeElement;
      var direction = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right'}[event.key];
      if (direction && (active.matches('#playerDialog input, #detailPlayback input') ||
          (active.matches('#playerDialog select, #detailPlayback select') && (direction === 'left' || direction === 'right')))) {
        event.preventDefault(); event.stopImmediatePropagation(); navigate(direction); return;
      }
      if (direction && !typing(active)) {
        event.preventDefault(); event.stopImmediatePropagation(); navigate(direction); return;
      }
      if (event.key === 'Enter' && active && active.id === 'filmSearch') {
        event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) openSearch(false); return;
      }
      if (event.key === 'Enter' && !typing(active)) {
        event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) select(); return;
      }
      var backKey = event.key === 'Escape' || event.key === 'BrowserBack' || (event.key === 'Backspace' && !typing(active));
      if (backKey && active && active.tagName !== 'SELECT' && (topDialog() || !typing(active))) {
        event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) back();
      }
    }, true);
    if ($('tvModeToggle')) $('tvModeToggle').addEventListener('click', function () { setMode(!enabled, true); });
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
      if (!enabled || topDialog() || typing(document.activeElement)) return;
      if ((event.detail && event.detail.home) || lostFocus()) focus(firstControl());
    });
    window.addEventListener('storage', function (event) {
      if (event.key !== preferenceKey && event.key !== null) return;
      explicitPreference = event.key === null ? null : parsePreference(event.newValue);
      setMode(explicitPreference === null ? largeScreen.matches || connected : explicitPreference, false);
    });
    if (largeScreen.addEventListener) largeScreen.addEventListener('change', automaticMode);
    else largeScreen.addListener(automaticMode);
    var observer = new MutationObserver(function () { repairFocus(); });
    observer.observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'open']});
    setMode(explicitPreference === null ? largeScreen.matches : explicitPreference, false);
    fullscreenLabel(); wake();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})();
