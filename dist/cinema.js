/* Small, event-driven depth effects. No continuous render loop or viewing-state access. */
(function () {
  'use strict';
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var pointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  var frame = 0;
  var activeHero = null;
  var activeCard = null;
  var lastPoint = null;
  var hintTimer = 0;

  function reset(node, properties) {
    if (!node) return;
    properties.forEach(function (name) { node.style.removeProperty(name); });
  }
  function clearDepth() {
    reset(activeHero, ['--scene-x', '--scene-y']);
    reset(activeCard, ['--tilt-x', '--tilt-y', '--glow-x', '--glow-y']);
    activeHero = activeCard = null;
  }
  function paint() {
    frame = 0;
    if (!lastPoint || motion.matches || !pointer.matches || document.hidden) { clearDepth(); return; }
    var target = lastPoint.target;
    if (!target || !target.isConnected) { clearDepth(); return; }
    var hero = target.closest('.home-hero');
    var card = target.closest('.feature-switch,.movie-card,.tonight-card');
    if (activeHero !== hero) reset(activeHero, ['--scene-x', '--scene-y']);
    if (activeCard !== card) reset(activeCard, ['--tilt-x', '--tilt-y', '--glow-x', '--glow-y']);
    activeHero = hero; activeCard = card;
    if (hero) {
      var scene = hero.getBoundingClientRect();
      var sceneX = (lastPoint.x - scene.left) / Math.max(1, scene.width) - 0.5;
      var sceneY = (lastPoint.y - scene.top) / Math.max(1, scene.height) - 0.5;
      hero.style.setProperty('--scene-x', (sceneX * -12).toFixed(2) + 'px');
      hero.style.setProperty('--scene-y', (sceneY * -8).toFixed(2) + 'px');
    }
    if (card) {
      var bounds = card.getBoundingClientRect();
      var x = Math.max(0, Math.min(1, (lastPoint.x - bounds.left) / Math.max(1, bounds.width)));
      var y = Math.max(0, Math.min(1, (lastPoint.y - bounds.top) / Math.max(1, bounds.height)));
      card.style.setProperty('--tilt-x', ((0.5-y)*3).toFixed(2) + 'deg');
      card.style.setProperty('--tilt-y', ((x-0.5)*4).toFixed(2) + 'deg');
      card.style.setProperty('--glow-x', (x*100).toFixed(1) + '%');
      card.style.setProperty('--glow-y', (y*100).toFixed(1) + '%');
    }
  }
  document.addEventListener('pointermove', function (event) {
    if (!pointer.matches || motion.matches) return;
    lastPoint = {x:event.clientX,y:event.clientY,target:event.target};
    if (!frame) frame = requestAnimationFrame(paint);
  }, {passive:true});
  document.addEventListener('pointerleave', clearDepth);
  window.addEventListener('blur', clearDepth);
  document.addEventListener('visibilitychange', function () { if (document.hidden) clearDepth(); });
  motion.addEventListener('change', clearDepth);
  function updateScroll() { document.body.classList.toggle('ui-scrolled', window.scrollY > 28); }
  window.addEventListener('scroll', updateScroll, {passive:true});
  updateScroll();
  function showHints() {
    document.body.classList.add('controls-visible');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { document.body.classList.remove('controls-visible'); }, 4200);
  }
  document.addEventListener('keydown', function (event) {
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape'].includes(event.key)) showHints();
  });
  document.addEventListener('focusin', function (event) {
    if (document.body.classList.contains('tv-mode') && !['INPUT','TEXTAREA'].includes(event.target.tagName)) showHints();
  });
  window.addEventListener('gamepadconnected', showHints);
})();
