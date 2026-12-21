// One on-demand renderer. A film selection replaces the hero DOM, but not the
// meshes or the camera. The four original buttons remain the accessible controls.
import * as T from './vendor/three.module.js';
import { collectionPrint } from './parallax-art.js';

const scenes = {
  pressing: () => import('./scene-pressing.js'),
  orbit: () => import('./scene-orbit.js'),
  splice: () => import('./scene-splice.js'),
  alcove: () => import('./scene-alcove.js'),
  passage: () => import('./scene-passage.js'),
  tuner: () => import('./scene-tuner.js'),
  mirage: () => import('./scene-mirage.js'),
  helix: () => import('./scene-helix.js'),
  folio: () => import('./scene-folio.js'),
  marquee: () => import('./scene-marquee.js'),
};

export function releases(scene, items = []) {
  const resources = new Set(items.map(item => item.map));
  for (const item of items) item.cancel();
  scene?.traverse(object => {
    if (object.isInstancedMesh) resources.add(object);
    if (object.geometry) resources.add(object.geometry);
    for (const mat of [object.material].flat()) {
      if (!mat || resources.has(mat)) continue;
      resources.add(mat);
      for (const value of Object.values(mat)) if (value?.isTexture) resources.add(value);
      for (const uniform of Object.values(mat.uniforms || {})) {
        if (uniform.value?.isTexture) resources.add(uniform.value);
      }
    }
  });
  resources.forEach(resource => resource.dispose());
}

function print(button, index, redraw) {
  const words = button.querySelector('.feature-switch-copy');
  const title = words.querySelector('strong').textContent;
  const year = words.querySelector('small').textContent;
  const map = new T.CanvasTexture(collectionPrint(title, year, index));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.referrerPolicy = 'no-referrer';
  image.onload = () => {
    map.image = collectionPrint(title, year, index, image);
    map.needsUpdate = true;
    redraw();
  };
  const thumb = button.querySelector('img');
  // The small DOM thumbnail is lazy and hidden in this layout. Ask for the
  // bounded jacket rendition directly, preserving local/offline cover paths.
  const local = thumb?.getAttribute('src')?.startsWith('/');
  const texture = window.GosterArtwork?.texture(button.dataset.movieId);
  const url = local ? thumb.src : window.GosterOffline?.active() ? '' : texture || thumb?.currentSrc || thumb?.src;
  if (url) {
    const cached = window.GosterArtwork?.cachePath(button.dataset.movieId);
    if (!local && cached) image.onerror = () => { image.onerror = null; image.src = cached; };
    image.src = url;
  }
  return { title, year, index, map, id:button.dataset.movieId, redraw, cancel() {
    image.onload = image.onerror = null;
  } };
}

const clamp = n => Math.max(-1, Math.min(1, n));
const wrap = (n, count) => ((n % count) + count) % count;

export function startStage(world = null) {
  // Worlds share the same camera controls but draw into one fixed viewport.
  // A layout element receives pointer input at the actual sculpture bounds.
  const surface = document.createElement('canvas');
  const canvas = world ? document.createElement('div') : surface;
  const options = { alpha: true, antialias: true, powerPreference: 'low-power' };
  const context = surface.getContext('webgl2', options);
  if (!context) return null;
  const renderer = new T.WebGLRenderer({ ...options, canvas:surface, context });
  canvas.className = 'collection-stage';
  canvas.setAttribute('aria-hidden', 'true');
  const events = new AbortController();
  const listen = (node, name, fn) => node.addEventListener(name, fn, {signal: events.signal, passive: name.startsWith('touch')});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const player = document.getElementById('playerDialog');
  const store = document.getElementById('videoStoreScreen');
  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  let buttons = [], hero, items = [], key, scene, camera, pose, targets, drag, visible = true;
  let frame = 0, last = 0, count = 0, active = 0, cursor = 0, goal = 0, hover = -1;
  let x = 0, y = 0, tx = 0, ty = 0, width = 0, height = 0;
  const paused = () => (!world && (!visible || !pose)) || events.signal.aborted || document.hidden || player?.open || store?.hidden === false;
  function redraw() {
    if (!frame && !paused()) frame = requestAnimationFrame(draw);
  }

  function sync() {
    if (events.signal.aborted) return;
    try { updateStage(); }
    catch { dispose(); }
  }

  function updateStage() {
    const name = document.documentElement.dataset.look;
    const next = document.querySelector('#homeScreen .home-hero');
    world?.select(name);
    if (!next || (!world && !Object.hasOwn(scenes, name))) return;
    if (hero !== next) {
      hero = next;
      drag = null;
      hover = -1;
      canvas.removeAttribute('data-drag');
      hero.append(canvas);
    }
    buttons = [...hero.querySelectorAll('.feature-switch')];
    if (!buttons.length) return;
    active = Math.max(0, buttons.findIndex(b => b.getAttribute('aria-pressed') === 'true'));
    const selection = JSON.stringify([name, ...buttons.map(b => b.dataset.movieId)]);
    if (key === selection) {
      const n = buttons.length;
      goal = active + n * Math.round((cursor - active) / n);
      if (pose) hero.classList.add('collection-ready');
      redraw();
      return;
    }
    key = selection;
    hero.classList.remove('collection-ready');
    releases(scene, items);
    targets = null;
    pose = null;
    scene = new T.Scene();
    camera = new T.PerspectiveCamera(2 * Math.atan(1/3) * 180 / Math.PI, 1, .05, 100);
    camera.position.z = 9;
    width = height = 0;
    goal = cursor = active;
    // Let the camera and highlights settle from a slight angle on entry.
    // This uses the same finite motion as a pointer, including motion opt-out.
    x = reduced.matches ? 0 : -.82;
    y = reduced.matches ? 0 : .4;
    tx = ty = 0;
    hover = -1;
    last = 0;
    items = [];
    buttons.forEach((button, i) => items.push(print(button, i, redraw)));
    (world ? world.load(name) : scenes[name]()).then(module => {
      if (events.signal.aborted || selection !== key || pose) return;
      pose = module.createScene({scene, camera, items});
      canvas.dataset.scene = name;
      redraw();
    }).catch(() => {
      if (selection !== key || events.signal.aborted) return;
      // A failed lazy import must not take the other nine galleries down.
      hero.classList.remove('collection-ready');
      releases(scene, items);
      scene = null;
      items = [];
      canvas.remove();
      hero = null;
      key = null;
    });
  }

  function draw(time) {
    frame = 0;
    if (paused()) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!world && (!w || !h)) return;
    try {
      if (w && h && camera && (width !== w || height !== h)) {
        width = w; height = h;
        const ratio = Math.min(devicePixelRatio, 2, Math.sqrt(2100000 / (w * h)));
        if (!world) renderer.setDrawingBufferSize(w, h, ratio);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const dt = Math.max(1, Math.min(60, time - last));
      last = time;
      const approach = (from, to, ms) => {
        if (reduced.matches || Math.abs(from - to) < .0015) return to;
        return to + (from - to) * Math.exp(-dt / ms);
      };
      x = approach(x, tx, 90); y = approach(y, ty, 90);
      cursor = approach(cursor, goal, drag ? 32 : 122);
      const state = {aspect: camera?.aspect, x, y, cursor, active, hover, reduced: reduced.matches};
      if (world) {
        world.render({time,dt,scene,camera,pose,state,canvas});
        if (!pose || !w || !h) return;
      } else {
        pose(state);
        renderer.render(scene, camera);
      }
      canvas.dataset.frame = ++count;
      hero.classList.add('collection-ready');
      if (cursor !== goal || x !== tx || y !== ty) redraw();
    } catch { dispose(); }
  }

  // Use actual intersections, so a tilted cover is clickable at its visible edges.
  function pick(event) {
    if (paused() || !pose) return -1;
    const rect = canvas.getBoundingClientRect();
    ndc.set(2*(event.clientX - rect.left)/rect.width - 1, 1 - 2*(event.clientY - rect.top)/rect.height);
    ray.setFromCamera(ndc, camera);
    if (!targets) {
      // Selectable roots receive their indices in the first pose. Exclude
      // rain, reflections and architecture from the pointer's triangle tests.
      targets = [];
      const visit = node => {
        if (Number.isInteger(node.userData.pick)) targets.push(node);
        else node.children.forEach(visit);
      };
      visit(scene);
    }
    for (const hit of ray.intersectObjects(targets)) {
      let index = -1, shown = true;
      for (let node = hit.object; node; node = node.parent) {
        if (!node.visible) shown = false;
        if (Number.isInteger(node.userData.pick)) index = node.userData.pick;
      }
      if (shown && buttons[index]) return index;
    }
    return -1;
  }
  function choose(target) {
    const index = wrap(target, buttons.length);
    goal = target;
    if (index !== active) buttons[index].click();
    redraw();
  }
  function reset() {
    if (drag) goal = drag.start;
    drag = null;
    canvas.removeAttribute('data-drag');
    tx = ty = 0;
    hover = -1;
    redraw();
  }
  const distanceFromStart = event => (drag.x - event.clientX) / Math.min(300, Math.max(130, width * .26));
  listen(canvas, 'pointerdown', event => {
    if (drag || event.button !== 0 || !event.isPrimary || paused()) return;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, start:goal};
    canvas.setPointerCapture(event.pointerId);
    canvas.dataset.drag = '';
  });
  listen(document, 'pointermove', event => {
    if (paused() || !hero?.contains(event.target) || (reduced.matches && !drag)) return;
    if (drag && drag.id === event.pointerId) {
      if (!reduced.matches) goal = drag.start + clamp(distanceFromStart(event));
    }
    if (!reduced.matches) {
      const r = hero.getBoundingClientRect();
      tx = clamp((event.clientX - r.left) * 2 / r.width - 1);
      ty = clamp(1 - (event.clientY - r.top) * 2 / r.height);
      hover = event.target === canvas && !drag ? pick(event) : buttons.indexOf(event.target.closest('.feature-switch'));
    }
    redraw();
  });
  listen(canvas, 'pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const {start, x, y} = drag;
    const distance = distanceFromStart(event);
    drag = null;
    canvas.removeAttribute('data-drag');
    if (event.pointerType !== 'mouse') tx = ty = 0;
    hover = -1;
    if (Math.abs(distance) > .18) return choose(start + Math.sign(distance));
    goal = start;
    if (Math.hypot(event.clientX-x, event.clientY-y) < 10) {
      const index = pick(event);
      if (index === active) hero.querySelector('#homeFeatureDetails')?.click();
      else if (index >= 0) buttons[index].click();
    }
    redraw();
  });
  listen(canvas, 'lostpointercapture', () => { if (drag) reset(); });
  listen(canvas, 'pointercancel', reset);
  listen(canvas, 'pointerleave', () => { if (!drag) reset(); });

  // Chrome can consume the first native click after a fling. Complete a
  // stationary single-finger tap on the film controls exactly once. Leave
  // scrolling, pinching and assistive clicks to the browser.
  const home = document.getElementById('homeScreen');
  let tap;
  listen(home, 'touchstart', event => {
    const button = event.target.closest('.home-feature-switcher button');
    tap = button && event.touches.length === 1 ? {button, point:event.touches[0]} : null;
  });
  listen(home, 'touchcancel', () => { tap = null; });
  listen(home, 'touchmove', event => {
    if (!tap) return;
    const p = event.touches[0];
    if (event.touches.length !== 1 || Math.hypot(p.clientX-tap.point.clientX,p.clientY-tap.point.clientY)>9) tap = null;
  });
  home.addEventListener('touchend', event => {
    const pending = tap;
    tap = null;
    if (!pending || event.defaultPrevented || !event.cancelable || event.touches.length) return;
    const {button,point} = pending;
    const p = event.changedTouches[0];
    if (p.identifier !== point.identifier || Math.hypot(p.clientX-point.clientX,p.clientY-point.clientY)>9 ||
        !button.contains(document.elementFromPoint(p.clientX,p.clientY))) return;
    event.preventDefault();
    button.click();
  }, {passive:false,signal:events.signal});

  listen(document, 'keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !buttons.includes(event.target)) return;
    if (!['ArrowRight', 'ArrowLeft'].includes(event.key) || document.body.classList.contains('tv-mode')) return;
    event.preventDefault();
    const next = wrap(buttons.indexOf(event.target) + (event.key === 'ArrowRight' ? 1 : -1), buttons.length);
    buttons[next].click();
    buttons[next].focus({preventScroll:true});
  });
  listen(document, 'focusin', event => {
    if (reduced.matches || paused()) return;
    hover = buttons.indexOf(event.target);
    redraw();
  });
  listen(window, 'blur', reset);
  listen(reduced, 'change', reset);
  listen(document, 'visibilitychange', reset);
  listen(window, 'gostermovies:navigate', sync);
  listen(surface, 'webglcontextlost', dispose);
  const resize = new ResizeObserver(redraw);
  resize.observe(canvas);
  const intersection = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; redraw(); });
  intersection.observe(canvas);
  const visibility = new MutationObserver(redraw);
  if (player) visibility.observe(player, {attributes:true, attributeFilter:['open']});
  if (store) visibility.observe(store, {attributes:true, attributeFilter:['hidden']});
  function dispose() {
    if (events.signal.aborted) return;
    events.abort();
    cancelAnimationFrame(frame);
    resize.disconnect(); intersection.disconnect(); visibility.disconnect();
    hero?.classList.remove('collection-ready');
    canvas.remove();
    world?.dispose();
    releases(scene, items);
    renderer.dispose();
    if (!context.isContextLost()) renderer.forceContextLoss();
  }
  world?.setup({surface,renderer,redraw,signal:events.signal,reduced});
  sync();
  return {sync, dispose, get disposed() { return events.signal.aborted; }};
}
