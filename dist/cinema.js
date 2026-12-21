/* Event-driven light and finite backdrop transitions. No archive-state access
   and no rendering work while the pointer, page and featured title are idle. */
(function () {
  'use strict';
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var frame = 0;
  var point = null;
  var activeHero = null;
  var activeCard = null;
  var heroBounds = null;
  var cardBounds = null;
  var hintTimer = 0;
  var currentBackdrop = null;
  var outgoing = null;
  var startTimer = 0;
  var removalTimer = 0;
  var pendingImage = null;
  var readyListener = null;
  var heroVisible = true;
  var observedHero = null;
  var home = document.getElementById('homeScreen');
  var lastScrolled = null;

  function reset(node, properties) {
    if (node) properties.forEach(function (name) { node.style.removeProperty(name); });
  }
  function clearDepth() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    point = null;
    reset(activeHero, ['--scene-x', '--scene-y', '--px', '--py']);
    reset(activeCard, ['--tilt-x', '--tilt-y', '--glow-x', '--glow-y']);
    if (activeHero) activeHero.classList.remove('cinema-depth');
    activeHero = activeCard = heroBounds = cardBounds = null;
  }
  function clamp(value) { return Math.max(0, Math.min(1, value)); }
  function paint() {
    frame = 0;
    if (!point || motion.matches || !pointer.matches || document.hidden) { clearDepth(); return; }
    var hero = point.hero && point.hero.isConnected ? point.hero : null;
    var card = point.card && point.card.isConnected ? point.card : null;
    var surface = card && (card.querySelector('.poster-wrap,.tonight-art,.feature-switch-art') || card);
    // Read geometry only when the target changes. All reads precede writes.
    var nextHeroBounds = hero ? hero === activeHero && heroBounds || hero.getBoundingClientRect() : null;
    var nextCardBounds = card ? card === activeCard && cardBounds || surface.getBoundingClientRect() : null;
    if (activeHero !== hero) {
      reset(activeHero, ['--scene-x', '--scene-y', '--px', '--py']);
      if (activeHero) activeHero.classList.remove('cinema-depth');
      if (hero) hero.classList.add('cinema-depth');
    }
    if (activeCard !== card) reset(activeCard, ['--tilt-x', '--tilt-y', '--glow-x', '--glow-y']);
    activeHero = hero; activeCard = card;
    heroBounds = nextHeroBounds; cardBounds = nextCardBounds;
    if (hero) {
      var sceneX = clamp((point.x - heroBounds.left) / Math.max(1, heroBounds.width)) - 0.5;
      var sceneY = clamp((point.y - heroBounds.top) / Math.max(1, heroBounds.height)) - 0.5;
      if (document.documentElement.dataset.look === 'parallax') {
        hero.style.setProperty('--px', (sceneX * 2).toFixed(3));
        hero.style.setProperty('--py', (sceneY * 2).toFixed(3));
      }
      hero.style.setProperty('--scene-x', (sceneX * -8).toFixed(2) + 'px');
      hero.style.setProperty('--scene-y', (sceneY * -5).toFixed(2) + 'px');
    }
    if (card) {
      var x = clamp((point.x - cardBounds.left) / Math.max(1, cardBounds.width));
      var y = clamp((point.y - cardBounds.top) / Math.max(1, cardBounds.height));
      card.style.setProperty('--tilt-x', ((0.5 - y) * 1.4).toFixed(2) + 'deg');
      card.style.setProperty('--tilt-y', ((x - 0.5) * 1.8).toFixed(2) + 'deg');
      card.style.setProperty('--glow-x', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--glow-y', (y * 100).toFixed(1) + '%');
    }
  }
  document.addEventListener('pointermove', function (event) {
    if (motion.matches || !pointer.matches || document.hidden || !event.target.closest) return;
    var hero = event.target.closest('.home-hero');
    var card = event.target.closest('.feature-switch,.movie-card,.tonight-card');
    if (!card && (document.documentElement.dataset.look === 'parallax' || document.documentElement.hasAttribute('data-scene'))) {
      card = event.target.closest('.catalog-card,.detail-poster,.ru-card');
    }
    if (!hero && !card) { if (activeHero || activeCard || frame) clearDepth(); return; }
    point = { x: event.clientX, y: event.clientY, hero: hero, card: card };
    if (!frame) frame = requestAnimationFrame(paint);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', clearDepth);
  window.addEventListener('blur', clearDepth);
  window.addEventListener('resize', clearDepth, { passive: true });
  pointer.addEventListener('change', clearDepth);

  function clearBackdrop() {
    clearTimeout(startTimer);
    clearTimeout(removalTimer);
    startTimer = removalTimer = 0;
    if (pendingImage && readyListener) {
      pendingImage.removeEventListener('load', readyListener);
      pendingImage.removeEventListener('error', readyListener);
    }
    pendingImage = readyListener = null;
    if (outgoing) outgoing.remove();
    outgoing = null;
  }
  var visibility = typeof IntersectionObserver === 'function' ? new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.target !== observedHero) return;
      heroVisible = entry.isIntersecting;
      if (!heroVisible) { clearBackdrop(); if (activeHero === entry.target) clearDepth(); }
    });
  }, { threshold: 0.02 }) : null;

  function reconcileBackdrop() {
    if (!home) return;
    var hero = home.querySelector('.home-hero');
    var image = hero && hero.querySelector('.home-hero-ambient img,.home-hero-atmosphere img');
    var source = image && (image.currentSrc || image.src);
    if (currentBackdrop && currentBackdrop.hero === hero && currentBackdrop.image === image && currentBackdrop.source === source) return;
    var previous = currentBackdrop;
    clearBackdrop();
    if (visibility && observedHero !== hero) {
      if (observedHero) visibility.unobserve(observedHero);
      observedHero = hero;
      if (hero) visibility.observe(hero);
    }
    currentBackdrop = hero && image ? { hero: hero, image: image, source: source, landscape: hero.classList.contains('has-backdrop') } : null;
    if (!previous || !currentBackdrop || previous.source === source || !previous.image.complete || !previous.image.naturalWidth || motion.matches || !pointer.matches || document.hidden || home.hidden || !heroVisible) return;

    var layer = document.createElement('div');
    layer.className = 'cinema-backdrop-outgoing' + (previous.landscape ? ' is-landscape' : '');
    layer.setAttribute('aria-hidden', 'true');
    var oldImage = document.createElement('img');
    oldImage.alt = '';
    oldImage.src = previous.source;
    oldImage.decoding = 'async';
    oldImage.referrerPolicy = 'no-referrer';
    layer.append(oldImage);
    var ambient = image.parentElement;
    ambient.insertAdjacentElement('afterend', layer);
    outgoing = layer;
    var started = false;
    readyListener = function () {
      if (started || outgoing !== layer) return;
      started = true;
      clearTimeout(startTimer);
      layer.classList.add('is-leaving');
      removalTimer = setTimeout(function () { if (outgoing === layer) clearBackdrop(); }, 560);
    };
    pendingImage = image;
    layer.addEventListener('animationend', function () { if (outgoing === layer) clearBackdrop(); }, { once: true });
    if (image.complete) readyListener();
    else {
      image.addEventListener('load', readyListener, { once: true });
      image.addEventListener('error', readyListener, { once: true });
      // A slow image never leaves the previous title's scene on screen.
      startTimer = setTimeout(readyListener, 320);
    }
  }
  if (home) {
    new MutationObserver(reconcileBackdrop).observe(home, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'hidden'] });
    reconcileBackdrop();
  }
  motion.addEventListener('change', function () { clearDepth(); clearBackdrop(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearDepth(); clearBackdrop(); }
  });
  window.addEventListener('gostermovies:navigate', function () { clearDepth(); clearBackdrop(); reconcileBackdrop(); });

  function updateScroll() {
    var scrolled = window.scrollY > 20;
    if (scrolled !== lastScrolled) {
      document.body.classList.toggle('ui-scrolled', scrolled);
      lastScrolled = scrolled;
    }
    if (activeHero || activeCard || frame) clearDepth();
  }
  window.addEventListener('scroll', updateScroll, { passive: true });
  updateScroll();
  function showHints() {
    if (!document.body.classList.contains('tv-mode')) return;
    document.body.classList.add('controls-visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { document.body.classList.remove('controls-visible'); }, 4200);
  }
  document.addEventListener('keydown', function (event) {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'Escape'].includes(event.key)) showHints();
  });
  document.addEventListener('focusin', function (event) {
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) && !event.target.isContentEditable) showHints();
  });
  window.addEventListener('gamepadconnected', showHints);
})();
