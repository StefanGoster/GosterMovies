/* GOSTBUSTERS / VIDEO CLUB
   An optional, demand-rendered room around the accessible movie shelves.
   Retail references: Billboard/Retail Merchandiser, 11 Jan 2003, p. YV-8;
   Clark Isenhour's 8 Mar 2010 College Station Blockbuster property photographs.
   Geometry, carpet, labels and fixtures are original. Movie artwork stays remote.
   Frames are drawn on demand: while walking, turning or loading, never at rest. */
(() => {
  'use strict';

  // The PC host serves its own copy, so the room also opens without a network.
  const THREE_URL = document.querySelector('script[data-pc-host]') ? '/vendor/three.module.js' : 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
  // One bank has 3 rows of 8 reachable cases. A ten-bank aisle stays bounded.
  const BANK = 24;
  const MAX_CASES = BANK * 10;
  // Large prints after the bank: framed posters and whatever is in the hand.
  const FRAMES = 12;
  const MAX_IMAGE_LOADS = 3;
  const graphics = window.GosterGraphics;
  let threePromise;

  function loadThree() {
    if (!threePromise) {
      threePromise = import(THREE_URL).catch(error => {
        threePromise = null;
        throw error;
      });
    }
    return threePromise;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function shortlist(movies) {
    const seen = new Set();
    return (Array.isArray(movies) ? movies : []).filter(movie => {
      const year = Number(movie?.year);
      if (!movie || !movie.title || !Number.isInteger(year) || year < 1990 || year > 2012) return false;
      const key = movie.imdbId || movie.id || String(movie.title) + ':' + year;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, MAX_CASES);
  }

  async function mount(stage, options = {}) {
    if (!stage || typeof stage.append !== 'function') throw new Error('A store stage is required.');
    const [THREE] = await Promise.all([loadThree(), window.GosterStoreModels?.prepare()]);
    if (!stage.isConnected) throw new Error('The store is no longer open.');

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    } catch (_) {
      throw new Error('The room is unavailable. The movie shelves are ready below.');
    }

    const resources = new Set();
    const dynamicResources = new Set();
    const listeners = [];
    const batches = new Map();
    const occluders = [];
    const slots = [];
    const imageJobs = [];
    const imageLoads = new Set();
    // Every printed cover on the atlas: film, address, place and state.
    let cells = [];
    let floor = options.floor || null;
    let floorSignature = null;
    let turnCover = null;
    let nearbyCovers;
    let uploadTimer;
    // Finished covers wait here and go to the graphics card one cell at a time.
    const pendingCells = [];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const choice = options.graphics || { value: { preset: 'Auto' } };
    const governor = graphics.governor(coarsePointer.matches);
    const plan = () => graphics.profile(choice.value, coarsePointer.matches, governor.step);
    let filterLevel = Math.min(plan().filter, renderer.capabilities.getMaxAnisotropy() || 1), keyLight;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(61, 1, 0.11, 150);
    const target = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();
    const transform = new THREE.Object3D();
    const stock = new THREE.Group();
    const cube = own(new THREE.BoxGeometry(1, 1, 1));
    const plane = own(new THREE.PlaneGeometry(1, 1));
    const tray = makeTray();
    const caseBodyMaterial = material('#14181e', 0.34);
    const rentalMaterial = material('#ffffff', 0.4);
    const selection = new THREE.Mesh(makeFrame(), own(new THREE.MeshBasicMaterial({
      color: '#ffdb54', toneMapped: false, side: THREE.DoubleSide, depthWrite: false,
    })));
    selection.visible = false;
    selection.renderOrder = 3;
    selection.raycast = () => {};
    scene.add(stock, selection);

    let destroyed = false;
    let clerk;
    let active = true, arrived = false;
    let contextAvailable = true;
    let compiled = false;
    let inViewport = true;
    let frame = 0;
    let transition = null;
    let viewIndex = 0;
    let revision = 0;
    let stockSignature = null;
    let selectedMovies = [];
    let coverMesh = null;
    let placements = [];
    let atlas = null;
    let atlasContext = null;
    let atlasDirty = false;
    let highlighted = null;
    let pendingPointer = null;
    let pointerDown = null;
    let countdown = null, setPicture = null, doors = null;
    let shelved = {};
    let clearance = 130;
    let resizeObserver = null;
    let visibilityObserver = null;

    scene.background = new THREE.Color('#0f2146');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const paint = window.GosterStoreSurfaces;
    let finish = null;
    paint.lamps(THREE, 3.7);
    let environment = null, dusk = null, outside = null;
    const shineOutside = () => { for (const mat of outside?.shiny || []) mat.envMap = dusk?.texture || null; };

    const shell = element('div', 'store-scene');
    const canvas = renderer.domElement;
    canvas.className = 'store-scene-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.tabIndex = -1;
    const heading = element('div', 'store-scene-heading');
    heading.append(element('span', 'store-scene-kicker', 'WELCOME IN'), element('strong', '', 'Inside GOSTBUSTERS.'));
    const hud = element('div', 'store-scene-hud');
    hud.append(heading);
    const controls = element('div', 'store-scene-controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Look around the video store');
    const sound = window.GosterStoreSound?.create() || null;
    const status = element('span', 'sr-only');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const tooltip = element('div', 'store-scene-hover');
    tooltip.hidden = true;
    tooltip.setAttribute('aria-hidden', 'true');

    // All viewpoints stand in real, clear aisles at eye height. Camera travel
    // between the side aisle and the wall uses the front cross-aisle.
    const views = [
      { label: 'Entrance', position: [0.25, 1.7, 6.35], target: [0.1, 1.5, -6.5] },
      { label: 'New releases', position: [0, 1.33, -5.25], target: [0, 1.33, -7.14] },
      { label: 'Aisles', position: [3.55, 1.74, 2.8], target: [3.55, 1.34, -3.65] },
      { label: 'Counter', position: [0.9, 1.68, 4.9], target: [4.7, 1.42, 4.27] },
    ];
    const viewButtons = views.map((view, index) => {
      const control = element('button', 'store-camera-button', view.label);
      control.type = 'button';
      control.dataset.storeCamera = String(index);
      control.setAttribute('aria-pressed', String(index === 0));
      listen(control, 'click', () => move(index));
      controls.append(control);
      return control;
    });
    const browse = element('button', 'store-camera-button store-browse-cases', 'Browse the cases');
    browse.type = 'button';
    listen(browse, 'click', () => {
      const first = stage.closest('.store-room')?.querySelector('.store-case:not([disabled])');
      if (first) {
        first.focus({ preventScroll: true });
        if (!document.body.classList.contains('tv-mode')) first.scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth', block: 'center' });
      }
    });
    const explore = element('button', 'store-camera-button store-walk', 'Keep walking');
    explore.type = 'button';
    listen(explore, 'click', (event) => enterWalk(event.detail > 0));
    const full = element('button', 'store-camera-button store-full-screen', 'Full screen');
    full.type = 'button';
    full.hidden = !document.fullscreenEnabled;
    listen(full, 'click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
      } catch (_) { status.textContent = 'Full screen was not allowed here.'; }
    });
    listen(document, 'fullscreenchange', () => {
      full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    });
    const listenIn = element('button', 'store-camera-button store-sound');
    listenIn.type = 'button';
    listenIn.hidden = !sound?.available;
    const soundLabel = () => {
      listenIn.textContent = sound?.on ? 'Sound on' : 'Sound off';
      listenIn.setAttribute('aria-pressed', String(Boolean(sound?.on)));
    };
    soundLabel();
    const switchSound = () => { sound?.toggle(); soundLabel(); };
    listen(listenIn, 'click', switchSound);
    controls.append(explore, full, listenIn, browse);
    let bank = 0;
    const pageButtons = ['prev', 'next'].map((direction, index) => {
      const button = element('button', 'store-camera-button', index ? 'Next shelf ›' : '‹ Previous shelf');
      button.type = 'button';
      button.dataset.page = direction;
      listen(button, 'click', () => {
        const count = Math.ceil(selectedMovies.length / BANK);
        if (count <= 1) return;
        bank = (bank + (index ? 1 : -1) + count) % count;
        stockBank();
        sound?.slide();
        if (viewIndex !== 1) move(1);
      });
      controls.append(button);
      return button;
    });
    // Project native focus targets onto the actual cover planes. Pointer picking
    // elsewhere in the room still uses the occluded raycaster below.
    const shelfButtons = Array.from({ length: BANK }, (_, i) => {
      const button = element('button', 'store-shelf-button');
      button.type = 'button';
      button.dataset.row = String(Math.floor(i / 8));
      button.dataset.column = String(i % 8);
      button.hidden = true;
      Object.assign(button.style, {
        position: 'absolute',
        zIndex: '2',
        border: '0',
        background: 'transparent',
        padding: '0',
        transform: 'translate(-50%, -50%)',
        cursor: 'pointer',
      });
      const focus = () => {
        finishTransition();
        const slot = bankSlots[i];
        const movie = selectedMovies[bank * BANK + i];
        if (movie) highlight({ slot, movie, placementIndex: -1 - i });
        invalidate();
      };
      listen(button, 'focus', focus);
      listen(button, 'pointerenter', () => {
        if (!transition) focus();
      });
      listen(button, 'blur', unhighlight);
      listen(button, 'pointerleave', unhighlight);
      listen(button, 'click', () => {
        const movie = selectedMovies[bank * BANK + i];
        if (movie) choose(movie);
      });
      shell.append(button);
      return button;
    });
    const bankSlots = [];

    function layoutShelf() {
      const count = Math.ceil(selectedMovies.length / BANK);
      const browsing = viewIndex === 1 && count > 0;
      pageButtons.forEach((button) => {
        button.hidden = count < 2 || !contextAvailable;
      });
      heading.firstElementChild.textContent = browsing ? 'SHELF ' + (bank + 1) + ' OF ' + count : 'WELCOME IN';
      heading.lastElementChild.textContent = browsing
        ? bank * BANK +
          1 +
          '–' +
          Math.min((bank + 1) * BANK, selectedMovies.length) +
          ' of ' +
          selectedMovies.length +
          ' titles'
        : 'Inside GOSTBUSTERS.';
      const view = views[1];
      // Fit the three reachable rows between the shop sign and the buttons.
      const full = stage.clientHeight || 1;
      const top = Math.min(0.5, (clearance + 62) / full), bottom = Math.min(0.25, (controls.offsetHeight + 24) / full);
      const tall = Math.max(1.62 / (1 - top - bottom), 3.18 / camera.aspect);
      const distance = tall / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      view.position[2] = -7.147 + distance;
      view.position[1] = view.target[1] = 1.51 + (tall * (top - bottom)) / 2;
      const height = 2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const width = height * camera.aspect;
      shelfButtons.forEach((button, i) => {
        const slot = bankSlots[i],
          movie = selectedMovies[bank * BANK + i];
        button.hidden = !browsing || !movie || !slot || !contextAvailable;
        if (button.hidden) return;
        button.setAttribute('aria-label', movie.title + ' · ' + movie.year);
        button.style.left = 50 + (100 * slot.x) / width + '%';
        button.style.top = 50 - (100 * (slot.y - view.target[1])) / height + '%';
        button.style.width = (100 * slot.w) / width + '%';
        button.style.height = (100 * slot.h) / height + '%';
      });
    }
    // Shown only while walking.
    const walkHud = element('div', 'store-walk-hud');
    const sight = element('span', 'store-sight');
    sight.setAttribute('aria-hidden', 'true');
    const hint = element('p', 'store-walk-hint');
    const stop = element('button', 'store-walk-stop', 'Pause');
    stop.type = 'button';
    listen(stop, 'click', () => leaveWalk());
    // A browser can drop the click of the first tap after a quick drag.
    listen(stop, 'touchend', event => { event.preventDefault(); leaveWalk(); });
    const preferences = options.walkSettings || { speed: 1 };
    const adjust = element('button', 'store-walk-adjust', 'Controls');
    adjust.type = 'button';
    adjust.hidden = !options.configureWalk;
    adjust.setAttribute('aria-haspopup', 'dialog');
    listen(adjust, 'click', configure);
    listen(adjust, 'touchend', event => { event.preventDefault(); configure(); });
    const tools = element('div', 'store-walk-tools');
    const inspect = element('button', 'store-inspect', 'Zoom');
    inspect.type = 'button';
    inspect.setAttribute('aria-keyshortcuts', 'Z');
    inspect.title = 'Zoom in (Z)';
    listen(inspect, 'click', () => zoomTo(3));
    listen(inspect, 'touchend', event => { event.preventDefault(); zoomTo(3); });
    tools.append(inspect, adjust, stop);
    const zoomTools = element('div', 'store-zoom-tools');
    zoomTools.setAttribute('role', 'group');
    zoomTools.setAttribute('aria-label', 'Inspect details');
    const zoomLabel = element('output', 'store-zoom-value');
    const zoomOut = element('button', '', '−'), zoomIn = element('button', '', '+');
    const zoomDone = element('button', 'store-zoom-done', 'Exit zoom');
    zoomOut.setAttribute('aria-label', 'Zoom out');
    zoomIn.setAttribute('aria-label', 'Zoom in');
    for (const button of [zoomOut, zoomIn, zoomDone]) button.type = 'button';
    listen(zoomOut, 'click', () => zoomBy(-.5));
    listen(zoomIn, 'click', () => zoomBy(.5));
    listen(zoomDone, 'click', () => zoomTo(1));
    listen(zoomDone, 'touchend', event => { event.preventDefault(); zoomTo(1); });
    zoomTools.append(zoomOut, zoomLabel, zoomIn, zoomDone);
    walkHud.append(zoomTools);
    const stick = element('div', 'store-stick');
    stick.setAttribute('aria-hidden', 'true');
    const knob = element('span', 'store-stick-knob', 'Move');
    stick.append(knob);
    const look = element('button', 'store-look');
    look.type = 'button';
    const lookHandle = element('span', 'store-stick-knob', 'Look');
    look.append(lookHandle);
    const almanac = element('button','river-clock'), timeLabel = element('span',''), streetNote = element('div','river-caption');
    almanac.type = 'button';
    almanac.title = 'Wait for the next time of day (T)';
    almanac.append(element('small','','Cedar River  /  Oct 1999'),timeLabel);
    streetNote.setAttribute('role','status');
    almanac.hidden = streetNote.hidden = true;
    let noteTimer, outsideDay, syncTime, terminal, returnSlot, refreshDome, rewindDeck;
    function caption([title,body,receipt],image) {
      streetNote.replaceChildren(element('strong','',title),document.createTextNode(body));
      streetNote.classList.toggle('has-print',Boolean(image));
      streetNote.classList.toggle('has-receipt',Boolean(receipt));
      if (image) { image.setAttribute('aria-label','A print of the payphone, dated October 31, 1999');streetNote.prepend(image); }
      if (receipt) {
        streetNote.append(element('b','',receipt.lead+' '+receipt.line),
          element('strong','','Gost’s pick  /  '+receipt.title),
          document.createTextNode(receipt.reason),
          element('small','',receipt.next+'  •  Tower Records has your film. Use the car again to rewind.'));
      }
      streetNote.hidden = false;
      clearTimeout(noteTimer);
      const readTime = Math.max(7700, body.split(/\s+/).length * 325);
      noteTimer = setTimeout(()=>{streetNote.hidden = true;},receipt?21000:image?12500:readTime);
    }
    listen(almanac, 'click', () => { use('bench'); almanac.blur(); });
    walkHud.append(sight, hint, stick, look, tools, almanac, streetNote);
    // The conversation with the night shift.
    const talkBox = element('section', 'store-talk');
    talkBox.hidden = true;
    talkBox.setAttribute('aria-label', 'Talking at the counter');
    const talkName = element('p', 'store-talk-name', window.GosterStoreHero?.NAME || '');
    const talkText = element('p', 'store-talk-text');
    talkText.setAttribute('aria-hidden', 'true');
    const talkHeard = element('p', 'store-talk-heard');
    talkHeard.setAttribute('aria-live', 'polite');
    const shopLink = element('a', 'store-talk-link');
    shopLink.hidden = true;
    shopLink.href = 'https://gostlum.com/';
    shopLink.target = '_blank';
    shopLink.rel = 'noopener noreferrer';
    const shopCode = element('img', 'store-talk-qr');
    shopCode.alt = 'Visit GOSTLUM in a new tab or scan this QR code';
    shopCode.width = shopCode.height = 144;
    shopLink.append(shopCode);
    const talkList = element('div', 'store-talk-choices');
    // Always one click away, whatever he is saying.
    const talkLeave = element('button', 'store-talk-leave');
    talkLeave.type = 'button';
    talkLeave.append('Leave', element('kbd', '', 'Esc'));
    talkLeave.addEventListener('click', () => { if (walk.locked || walk.quiet) endTalk(); else endTalk(false); });
    talkBox.append(talkLeave, talkName, talkText, talkHeard, shopLink, talkList);
    shell.append(canvas, hud, tooltip, controls, walkHud, talkBox, status);
    stage.append(shell);

    function own(resource, dynamic = false) {
      resources.add(resource);
      if (dynamic) dynamicResources.add(resource);
      return resource;
    }

    function material(color, roughness = 0.8, extras = {}) {
      return own(new THREE.MeshStandardMaterial({ color, roughness, ...extras }));
    }

    // Repeated walls, rails, wires, fluorescent housings, and checkout details
    // share one instanced draw per material rather than thousands of meshes.
    function box(x, y, z, sx, sy, sz, mat, ry = 0, solid = false) {
      let batch = batches.get(mat);
      if (!batch) { batch = []; batches.set(mat, batch); }
      transform.position.set(x, y, z);
      transform.rotation.set(0, ry, 0);
      transform.scale.set(sx, sy, sz);
      transform.updateMatrix();
      batch.push(transform.matrix.clone());
      if (solid) {
        const bounds = new THREE.Box3(
          new THREE.Vector3(-0.5, -0.5, -0.5),
          new THREE.Vector3(0.5, 0.5, 0.5)
        ).applyMatrix4(transform.matrix);
        occluders.push(bounds);
      }
    }

    function flushBatches() {
      for (const [mat, matrices] of batches) {
        const mesh = own(new THREE.InstancedMesh(cube, mat, matrices.length));
        matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingBox();
        mesh.computeBoundingSphere();
        mesh.castShadow = mesh.receiveShadow = Boolean(mat.isMeshStandardMaterial);
        scene.add(mesh);
      }
      batches.clear();
    }

    function sheet(x, y, z, sx, sy, mat, ry = 0, rx = 0) {
      const mesh = new THREE.Mesh(plane, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0);
      mesh.scale.set(sx, sy, 1);
      mesh.receiveShadow = Boolean(mat.isMeshStandardMaterial);
      scene.add(mesh);
      return mesh;
    }

    // Price channels run along every shelf. Their quads share one draw.
    const strips = { position: [], normal: [], uv: [], index: [] };
    function strip(x, y, z, length, ry) {
      const sin = Math.sin(ry), cos = Math.cos(ry), base = strips.position.length / 3;
      const from = (strips.position.length % 7) / 7;
      for (const [u, v] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
        strips.position.push(x + cos * u * length, y + v * 0.052, z - sin * u * length);
        strips.normal.push(sin, 0, cos);
        strips.uv.push(from + (u + 0.5) * length / 1.35, v + 0.5);
      }
      strips.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    function flushStrips() {
      const map = texture(1536, 60, paint.priceStrip);
      map.wrapS = THREE.RepeatWrapping;
      const geometry = own(new THREE.BufferGeometry());
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(strips.position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(strips.normal, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(strips.uv, 2));
      geometry.setIndex(strips.index);
      const mesh = new THREE.Mesh(geometry, material('#ffffff', 0.42, { map }));
      mesh.receiveShadow = true;
      scene.add(mesh);
    }

    // Metal, sleeves and glass reflect this small stand-in for the ceiling
    // grid. It is rendered once and again after a lost graphics context.
    // A photographed evening sky for the reflections outside, when this PC has
    // it: each color is the fourth root of its light, against sixteen.
    function skyDome(set, pieces) {
      const photo = window.GosterStoreModels?.picture('dome');
      if (!photo) return false;
      const map = new THREE.Texture(photo);
      map.flipY = false; map.minFilter = map.magFilter = THREE.LinearFilter; map.generateMipmaps = false; map.needsUpdate = true;
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: map } }, side: THREE.BackSide, depthWrite: false,
        vertexShader: 'varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D map; varying vec3 vWay;
          void main() {
            vec3 way = normalize(vWay);
            vec4 light = textureLod(map, vec2(atan(way.z, way.x) / 6.2831853 + 0.5, 0.5 - asin(clamp(way.y, -1.0, 1.0)) / 3.14159265), 0.0);
            light *= light; light *= light;
            gl_FragColor = vec4(min(light.rgb * 16.0, vec3(6.0)) * vec3(0.158, 0.172, 0.19), 1.0);
          }`,
      });
      const shape = new THREE.SphereGeometry(45, 32, 16), mesh = new THREE.Mesh(shape, mat);
      mesh.renderOrder = -1;
      set.add(mesh);
      pieces.push(mat, map, shape);
      return true;
    }
    function buildEnvironment() {
      const generator = new THREE.PMREMGenerator(renderer);
      let set = new THREE.Scene();
      const pieces = [];
      const piece = (x, y, z, sx, sy, sz, color, strength = 1, side = THREE.FrontSide) => {
        const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side });
        const mesh = new THREE.Mesh(cube, mat);
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, sz);
        set.add(mesh);
        pieces.push(mat);
      };
      piece(0, 0.4, 0, 15, 4, 16, '#cbb79c', 0.62, THREE.BackSide);
      piece(0, -1.5, 0, 14.8, 0.1, 15.8, '#27406f', 0.6);
      piece(0, 1.1, -7.8, 14, 0.5, 0.1, '#f2c12f', 0.9);
      for (const x of [-5.5, -2.75, 0, 2.75, 5.5]) for (const z of [-6.1, -2.8, 0.5, 3.8, 6.6]) piece(x, 2.3, z, 1.6, 0.05, 0.6, '#ffdcae', 5);
      for (const x of [-5.1, -2.05, 2.05, 5.1]) piece(x, -0.6, -1.25, 0.9, 1.7, 6.2, '#4d4a4d', 0.8);
      const next = generator.fromScene(set, 0.02);
      set = new THREE.Scene();
      const dome = skyDome(set, pieces);
      window.GosterStorePlaza?.surroundings?.(piece, THREE.BackSide, dome);
      const beyond = generator.fromScene(set, 0.015);
      generator.dispose();
      pieces.forEach((mat) => mat.dispose());
      environment?.dispose();
      environment = next;
      dusk?.dispose();
      dusk = beyond;
      outside?.resetProbe?.();
      shineOutside();
      scene.environment = next.texture;
      scene.environmentIntensity = 0.46;
    }

    function texture(w, h, draw, dynamic = false) {
      const source = document.createElement('canvas');
      // A phone blanks new pictures once a page holds too many, and shows them
      // black. Paint the large ones at half size there, a quarter of the memory.
      const part = !dynamic && coarsePointer.matches && w * h > 262144 ? 0.5 : 1;
      source.width = Math.round(w * part);
      source.height = Math.round(h * part);
      const context = source.getContext('2d');
      if (!context) throw new Error('The room texture could not be prepared.');
      if (part < 1) context.scale(part, part);
      draw(context, w, h);
      const result = own(new THREE.CanvasTexture(source), dynamic);
      result.colorSpace = THREE.SRGBColorSpace;
      result.anisotropy = filterLevel;
      return result;
    }

    // A photograph from this PC when there is one, otherwise the drawing.
    function pictured(name, w, h, draw) {
      const photo = window.GosterStoreModels?.picture(name);
      return photo ? texture(photo.width, photo.height, (ctx, wide, tall) => ctx.drawImage(photo, 0, 0, wide, tall)) : texture(w, h, draw);
    }

    function basic(map, extras = {}) {
      return own(new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extras }));
    }

    function label(text, width = 1024, height = 128, background = '#ffd23e', color = '#153b76', subtitle = '') {
      return texture(width, height, (ctx, w, h) => {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, w, h);
        // Tube light behind a printed acrylic face, with a thin keyline.
        const tube = ctx.createLinearGradient(0, 0, 0, h);
        tube.addColorStop(0, '#00000012'); tube.addColorStop(0.45, '#ffffff1c'); tube.addColorStop(1, '#00000016');
        ctx.fillStyle = tube;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, h * 0.022);
        ctx.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h * 0.86);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.font = 'italic 900 ' + Math.round(h * (subtitle ? 0.49 : 0.58)) + 'px Arial, sans-serif';
        ctx.fillText(text, w / 2, h * (subtitle ? 0.36 : 0.52), w * 0.91);
        if (subtitle) {
          ctx.font = '700 ' + Math.round(h * 0.19) + 'px Arial, sans-serif';
          ctx.fillText(subtitle, w / 2, h * 0.79, w * 0.87);
        }
      });
    }

    function plaque(text, x, y, z, w, h, ry = 0, reverse = false, subtitle = '') {
      const map = label(text, 1024, subtitle ? 256 : 128,
        reverse ? '#164483' : '#ffd23e', reverse ? '#ffdc56' : '#123973', subtitle);
      sheet(x, y, z, w, h, basic(map), ry);
    }

    // A box without a front. A thin rim runs around the cover instead: a full
    // face a millimetre behind it flickered at a distance.
    function makeTray() {
      const geometry = own(new THREE.BufferGeometry());
      const position = [], normal = [], index = [];
      const face = (points, n) => {
        const base = position.length / 3;
        points.forEach((point) => { position.push(...point); normal.push(...n); });
        index.push(base, base + 1, base + 2, base, base + 2, base + 3);
      };
      const h = 0.5, u = 0.945 / 2, v = 0.948 / 2;
      face([[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]], [1, 0, 0]);
      face([[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]], [-1, 0, 0]);
      face([[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]], [0, 1, 0]);
      face([[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]], [0, -1, 0]);
      face([[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]], [0, 0, -1]);
      face([[-h, -h, h], [h, -h, h], [u, -v, h], [-u, -v, h]], [0, 0, 1]);
      face([[h, -h, h], [h, h, h], [u, v, h], [u, -v, h]], [0, 0, 1]);
      face([[h, h, h], [-h, h, h], [-u, v, h], [u, v, h]], [0, 0, 1]);
      face([[-h, h, h], [-h, -h, h], [-u, -v, h], [-u, v, h]], [0, 0, 1]);
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setIndex(index);
      return geometry;
    }

    function makeFrame() {
      const geometry = own(new THREE.BufferGeometry());
      const outer = 0.535, inner = 0.496;
      geometry.setAttribute('position', new THREE.Float32BufferAttribute([
        -outer, -outer, 0, outer, -outer, 0, outer, outer, 0, -outer, outer, 0,
        -inner, -inner, 0, inner, -inner, 0, inner, inner, 0, -inner, inner, 0,
      ], 3));
      geometry.setIndex([0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
      return geometry;
    }

    // The shop's own sign: a torn ticket cut from board.
    function ticket(x, y, z, w, h, ry = 0) {
      const logo = window.GosterStoreLogo, shape = new THREE.Shape();
      logo.outline.forEach(([px, py], i) => (i ? shape.lineTo(px, py) : shape.moveTo(px, py)));
      shape.closePath();
      const geometry = own(new THREE.ShapeGeometry(shape, 1));
      const map = texture(1536, 512, (ctx, cw, ch) => {
        ctx.fillStyle = '#1547a0'; ctx.fillRect(0, 0, cw, ch);
        logo.paint(ctx, cw / 2, ch / 2, cw);
      });
      const mesh = new THREE.Mesh(geometry, basic(map, { side: THREE.DoubleSide }));
      // ShapeGeometry UVs are local xy; normalize to the ticket's texture.
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i) + 0.5);
      uv.needsUpdate = true;
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      mesh.scale.set(w, h, 1);
      scene.add(mesh);
      // A real board behind the print: its thickness catches light and shadow.
      const board = new THREE.Mesh(own(new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 8 })), material('#d9a81f', 0.5));
      board.position.set(x - Math.sin(ry) * 0.042, y, z - Math.cos(ry) * 0.042);
      board.rotation.y = ry;
      board.scale.set(w, h, 1);
      board.castShadow = board.receiveShadow = true;
      scene.add(board);
    }

    // A place on a shelf: which run it belongs to, and its turn from A to Z.
    function addCase(x, y, z, w, h, ry, zone, order, depth = 0.065, focusIndex = null) {
      const slot = { x, y, z, w, h, ry, zone, order, depth, focusIndex };
      slots.push(slot);
      if (focusIndex !== null) bankSlots[focusIndex] = slot;
    }

    // Small copies of one shape: lamp rims, bulbs and their sockets.
    function many(geometry, mat, places) {
      const mesh = new THREE.InstancedMesh(own(geometry), mat, places.length), spot = new THREE.Object3D();
      places.forEach(([x, y, z, s = 1, rx = 0], i) => { spot.position.set(x, y, z); spot.rotation.x = rx; spot.scale.setScalar(s); spot.updateMatrix(); mesh.setMatrixAt(i, spot.matrix); });
      mesh.computeBoundingSphere();
      scene.add(mesh);
      return mesh;
    }
    // The warm lamps that light the aisles, and a string of bulbs along the
    // windows and over the counter.
    function hangLamps(steel) {
      const { x: lanes, z0, dz, rows, y } = paint.LAMPS, cans = [];
      for (const x of lanes) for (let i = 0; i < rows; i++) cans.push([x, y, z0 + i * dz]);
      many(new THREE.CylinderGeometry(0.098, 0.106, 0.035, 24, 1, true), steel, cans.map(([x, , z]) => [x, 3.302, z]));
      const bright = (color, strength) => own(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) }));
      many(new THREE.CircleGeometry(0.094, 24), bright('#ffc98a', 2.1), cans.map(([x, , z]) => [x, 3.3, z, 1, Math.PI / 2]));
      const bulbs = [], sockets = [], cord = material('#1d241f', 0.7);
      const run = (from, to, sags, drop) => {
        const points = [];
        for (let i = 0; i <= sags * 12; i++) {
          const t = i / (sags * 12), part = (t * sags) % 1;
          points.push(new THREE.Vector3(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - drop * 4 * part * (1 - part), from[2] + (to[2] - from[2]) * t));
          if (i % 2) { const p = points.at(-1); sockets.push([p.x, p.y - 0.016, p.z]); bulbs.push([p.x, p.y - 0.048, p.z]); }
        }
        const mesh = new THREE.Mesh(own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), sags * 24, 0.0045, 5)), cord);
        scene.add(mesh);
      };
      run([-7.55, 2.97, 7.86], [7.5, 2.97, 7.86], 9, 0.15);
      run([7.66, 2.97, 7.7], [7.66, 2.97, 3.95], 3, 0.15);
      run([2.95, 3.2, 4.95], [7.6, 3.2, 4.95], 4, 0.16);
      many(new THREE.CylinderGeometry(0.0105, 0.0105, 0.03, 8), cord, sockets);
      const bulb = new THREE.SphereGeometry(0.0165, 10, 8);
      bulb.scale(1, 1.45, 1);
      many(bulb, bright('#ffb564', 2.5), bulbs);
    }

    let loose = null;
    function buildRoom() {
      const wearMap = texture(512, 512, paint.wear);
      wearMap.colorSpace = THREE.NoColorSpace;
      wearMap.wrapS = wearMap.wrapT = THREE.RepeatWrapping;
      const aged = (color, roughness, extras, wear) => paint.age(material(color, roughness, extras), wearMap, wear);
      const cream = aged('#ded8c6', 0.5, {}, { fine: 0.22, scuff: 0.28, grunge: 0.34, scale: 2.3 });
      const wall = aged('#e6e2d4', 0.92, {}, { fine: 0.105, broad: 0.11, scuff: 0.042, scale: 1.52 });
      const slat = aged('#d9d6ca', 0.6, {}, { scuff: 0.24, slats: 0.085 });
      const blue = aged('#1a4da0', 0.48, {}, { scuff: 0.066, grunge: 0.28, broad: .096, fine: .123, scale: 1.38 });
      const navy = aged('#12305f', 0.62, {}, { scuff: 0.5, grunge: 0.5 });
      const yellow = aged('#f7bd1e', 0.5, {}, { scuff: 0.16 });
      // Flat tops right under the lamps need a deeper yellow, or they glow.
      const gold = aged('#c98f12', 0.55, {}, { scuff: 0.24 });
      const steel = aged('#b9bec1', 0.36, { metalness: 0.72 }, { scuff: 0.3 });
      const frame = aged('#b4babd', 0.36, { metalness: 0.5 }, { scuff: 0.2 });
      const rack = aged('#d5d3c8', 0.46, { metalness: 0.05 }, { scuff: 0.137, broad: 0.13, fine: .165, scale: 2.43 });
      const black = material('#1b1d20', 0.42);
      const pale = aged('#c9c5b4', 0.58, {}, { scuff: 0.2 });
      const white = aged('#dcd8ca', 0.3, {}, { fine: 0.26, scuff: 0.16, scale: 4 });
      const red = aged('#c5322b', 0.36, {}, { scuff: 0.2 });
      const fluorescent = own(new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffdcac').multiplyScalar(1.12), map: texture(384, 144, paint.troffer),
      }));
      const glass = own(new THREE.MeshBasicMaterial({
        color: '#92a9d2', transparent: true, opacity: 0.065, depthWrite: false,
        side: THREE.DoubleSide, toneMapped: false,
      }));

      const fineFloors = !coarsePointer.matches;
      const finishMap = (map,strength) => ({ map,
        ...window.GosterStoreMaterials.relief(THREE,own,map,strength,fineFloors?768:320) });
      const twice = (draw, size) => fineFloors ? texture(size * 2, size * 2, (ctx) => { ctx.scale(2, 2); draw(ctx, size, size); }) : texture(size, size, draw);
      const carpet = twice(paint.carpet, 1024);
      carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
      carpet.repeat.set(5.2, 4.65);
      const floor = { fine: 0.1, broad: 0.42, scuff: 0, grunge: 0, scale: 0.55 };
      sheet(0, 0, -0.95, 15.6, 13.95, aged('#ffffff', 1, { ...finishMap(carpet,.62), envMapIntensity: 0.4 }, floor), 0, -Math.PI / 2);
      const tiles = twice(paint.vinyl, 512);
      tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
      // Whole tiles of one foot, so no row is cut at the carpet or the wall.
      tiles.repeat.set(26, 3.5);
      sheet(0, 0, 7.08, 15.6, 2.12, aged('#ffffff', 0.41, finishMap(tiles,.93), { ...floor, scuff: 0.4, broad: 0.3 }), 0, -Math.PI / 2);
      box(0, 0.004, 6.02, 15.6, 0.012, 0.07, steel);

      // Low suspended ceiling. Its fluorescent grid is the main light.
      const ceilingMap = texture(1024, 1024, paint.ceiling);
      ceilingMap.wrapS = ceilingMap.wrapT = THREE.RepeatWrapping;
      ceilingMap.repeat.set(6.5, 6.75);
      sheet(0, 3.32, 0.1, 15.65, 16.2,
        aged('#ffffff', 0.96, { ...finishMap(ceilingMap,.78), emissive: '#ffd9ab', emissiveMap: ceilingMap, emissiveIntensity: 0.13 }, { scuff: 0, grunge: 0 }),
        0, Math.PI / 2);
      for (const x of [-5.5, -2.75, 0, 2.75, 5.5]) for (const z of [-6.1, -2.8, 0.5, 3.8, 6.6]) {
        box(x, 3.285, z, 1.72, 0.045, 0.69, rack);
        sheet(x, 3.259, z, 1.6, 0.57, fluorescent, 0, Math.PI / 2);
      }
      // Air vents, sprinkler heads and smoke detectors between the lights.
      for (const [x, z] of [[-4.1, -4.45], [4.1, -4.45], [-4.1, 2.15], [4.1, 5.2], [1.35, 5.2]]) {
        box(x, 3.3, z, 0.6, 0.03, 0.6, rack);
        for (let i = -3; i <= 3; i++) box(x, 3.283, z + i * 0.075, 0.5, 0.012, 0.03, black);
      }
      for (const x of [-4.1, -1.35, 1.35, 4.1]) for (const z of [-6.1, -1.1, 3.8]) {
        box(x, 3.29, z, 0.075, 0.04, 0.075, steel);
        box(x, 3.245, z, 0.02, 0.06, 0.02, red);
      }
      hangLamps(steel);
      scene.add(new THREE.HemisphereLight('#ffe9cf', '#a98768', 0.98));
      const overhead = new THREE.DirectionalLight('#ffdcb0', 1.15);
      overhead.position.set(-1.4, 9, 2.2);
      overhead.castShadow = true;
      keyLight = overhead;
      const mapSize = Math.min(plan().shadow,renderer.capabilities.maxTextureSize);
      overhead.shadow.mapSize.set(mapSize, mapSize);
      Object.assign(overhead.shadow.camera, { left: -8.4, right: 8.4, top: 8.8, bottom: -8.8, near: 7.1, far: 12.5 });
      // Fixtures above 2.2 metres stay out of it: tube light is too even there.
      overhead.shadow.radius = 5;
      overhead.shadow.intensity = 0.72;
      overhead.shadow.normalBias = 0.02;
      scene.add(overhead);
      const daylight = new THREE.DirectionalLight('#ffc9a0', 0.5);
      outsideDay = daylight;
      daylight.position.set(-2, 3, 10); scene.add(daylight);

      box(0, 1.65, -7.83, 15.7, 3.3, 0.16, wall, 0, true);
      box(-7.83, 1.65, 0.16, 0.16, 3.3, 16.15, wall, 0, true);
      box(7.83, 1.65, -2.10, 0.16, 3.3, 11.64, wall, 0, true);
      box(7.83, 3.05, 5.915, 0.16, .54, 4.39, cream, 0, true);
      box(7.83, .36, 5.915, .16,.72,4.39,navy,0,true);
      for (const z of [3.77, 5.94, 8.09]) box(7.81,1.75,z,.14,2.16,.072,steel);
      sheet(7.82,1.75,5.92,4.3,2.1,glass,-Math.PI/2);
      // Royal blue above the sign band, with a yellow pinstripe.
      const fascia=aged('#164284',.73,{}, {fine:.138,broad:.14,scuff:.039,scale:1.47});
      box(0, 3.06, -7.735, 15.5, 0.54, 0.02, fascia);
      for (const side of [-1, 1]) box(side * 7.735, 3.06, side < 0 ? 0.15 : -2.1, 0.02, 0.54, side < 0 ? 16 : 11.6, fascia);
      box(0, 2.84, -7.715, 15.5, 0.025, 0.02, yellow);
      for (const side of [-1, 1]) box(side * 7.715, 2.84, side < 0 ? 0.15 : -2.1, 0.02, 0.025, side < 0 ? 16 : 11.6, yellow);
      box(0, 0.16, -7.72, 15.5, 0.32, 0.06, navy);
      box(-7.72, 0.16, 0, 0.06, 0.32, 15.6, navy);
      box(7.72, 0.16, 0, 0.06, 0.32, 15.6, navy);
      box(0, 2.58, -7.67, 15.5, 0.39, 0.08, yellow);
      box(-7.67, 2.58, -1.5, 0.08, 0.39, 12.35, yellow);
      box(7.67, 2.58, -1.5, 0.08, 0.39, 12.35, yellow);
      box(0, 2.365, -7.61, 15.5, 0.045, 0.08, blue);
      box(-7.61, 2.365, -1.5, 0.08, 0.045, 12.35, blue);
      box(7.61, 2.365, -1.5, 0.08, 0.045, 12.35, blue);
      plaque('NEW RELEASES', -4.8, 2.58, -7.615, 4.1, 0.28);
      plaque('NEW RELEASES', 4.8, 2.58, -7.615, 4.1, 0.28);
      plaque('TOP RENTALS OF THE ’90s', -7.615, 2.58, -1.6, 10.0, 0.28, Math.PI / 2);
      plaque('TOP RENTALS OF THE 2000s', 7.615, 2.58, -1.6, 10.0, 0.28, -Math.PI / 2);
      ticket(0, 2.87, -7.54, 2.75, 0.92);

      // Six rear bays, four rows. At the sides the same
      // slat-and-wire construction continues around the perimeter.
      for (let bay = 0; bay < 6; bay++) {
        const cx = -5.75 + bay * 2.3;
        box(cx, 1.24, -7.6, 2.22, 2.25, 0.08, slat, 0, true);
        // Posts stand on the base. Sharing its front plane made them flicker.
        box(cx, 0.10, -7.35, 2.29, 0.20, 0.5, blue);
        for (const edge of [-1.1, 1.1]) box(cx + edge, 1.302, -7.28, 0.045, 2.196, 0.48, rack);
        for (let row = 0; row < 4; row++) {
          const y = 0.25 + row * 0.51;
          box(cx, y, -7.30, 2.22, 0.035, 0.5, rack);
          box(cx, y + 0.026, -7.046, 2.212, 0.022, 0.018, steel);
          box(cx, y - 0.016, -7.04, 2.22, 0.05, 0.022, blue);
          strip(cx, y - 0.012, -7.023, 2.22, 0);
          for (let column = 0; column < 6; column++) {
            const globalColumn = bay * 6 + column;
            const focusIndex = row > 0 && globalColumn >= 14 && globalColumn < 22
              ? (3 - row) * 8 + globalColumn - 14 : null;
            addCase(cx - 0.91 + column * 0.365, y + 0.245, -7.18, 0.313, 0.455, 0,
              'new', bay * 24 + (3 - row) * 6 + column, 0.065, focusIndex);
          }
        }
      }
      for (const side of [-1, 1]) for (let bay = 0; bay < 3; bay++) {
        const cz = -5.2 + bay * 3.55;
        const angle = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        box(side * 7.6, 1.24, cz, 0.08, 2.25, 3.35, slat, 0, true);
        box(side * 7.35, 0.10, cz, 0.5, 0.20, 3.4, blue);
        for (const edge of [-1.66, 1.66]) box(side * 7.28, 1.302, cz + edge, 0.48, 2.196, 0.045, rack);
        // Channel edging, screw caps and shelf adjustment slots. Keep
        // the carrier proud of the end plate without covering any sleeve.
        for(const edge of [-1.66,1.66]){
          const z=cz+edge;
          box(side*7.035,1.303,z,.011,2.193,.042,pale);
          box(side*7.027,1.331,z,.006,2.094,.015,steel);
          for(let slot=0;slot<23;slot++){
            const y=.36+slot*.089;
            box(side*7.023,y,z,.004,.026,.006,navy);
          }
          for(const y of [.316,2.357])box(side*7.022,y,z,.005,.01,.011,black);
          box(side*7.278,2.404,z,.484,.009,.051,pale);
          box(side*7.274,2.355,z+Math.sign(edge)*.024,.437,.006,.004,pale);
        }

        for (let row = 0; row < 4; row++) {
          const y = 0.25 + row * 0.51;
          box(side * 7.3, y, cz, 0.50, 0.035, 3.34, rack);
          box(side * 7.046, y + 0.026, cz, 0.018, 0.022, 3.332, steel);
          box(side * 7.04, y - 0.016, cz, 0.022, 0.05, 3.34, blue);
          strip(side * 7.023, y - 0.012, cz, 3.34, angle);
          for (let column = 0; column < 9; column++) {
            addCase(side * 7.18, y + 0.245, cz - 1.47 + column * 0.3675,
              0.313, 0.455, angle, side < 0 ? 'nineties' : 'thousands',
              side < 0 ? (2 - bay) * 36 + (3 - row) * 9 + 8 - column : bay * 36 + (3 - row) * 9 + column);
          }
        }
      }

      const shadowMap = texture(128, 128, (ctx, w, h) => {
        const gradient = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
        gradient.addColorStop(0, 'rgba(5,13,25,.74)');
        gradient.addColorStop(0.6, 'rgba(5,13,25,.38)');
        gradient.addColorStop(1, 'rgba(5,13,25,0)');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
      });
      const shadowMaterial = basic(shadowMap, { transparent: true, opacity: 0.48, depthWrite: false });
      // Left and right face of each rack, as seen from the doors.
      const faces = [['drama', 'action'], ['scifi', 'comedy'], ['family', 'crime'], ['suspense', 'horror']];
      const titles = { drama: 'DRAMA', action: 'ACTION', scifi: 'SCI-FI & FANTASY', comedy: 'COMEDY', family: 'FAMILY', crime: 'CRIME', suspense: 'SUSPENSE', horror: 'HORROR' };
      const centers = [-5.1, -2.05, 2.05, 5.1];
      centers.forEach((cx, index) => {
        const cz = -1.25;
        sheet(cx, 0.006, cz, 2.0, 7.4, shadowMaterial, 0, -Math.PI / 2);
        box(cx, 0.09, cz, 1.12, 0.18, 6.45, navy, 0, true);
        box(cx, 0.96, cz, 0.08, 1.68, 6.15, slat, 0, true);
        box(cx, 1.83, cz, 1.07, 0.075, 6.66, blue);
        box(cx, 1.874, cz, 1.09, 0.014, 6.68, yellow);
        for (const end of [-3.12, 3.12]) {
          for (const edge of [-0.5, 0.5]) box(cx + edge, 0.936, cz + end, 0.045, 1.71, 0.045, steel);
          // A back for the end shelves, or the hollow rack shows between the cases.
          box(cx, 0.984, cz + end * 0.992, 0.953, 1.616, 0.022, slat);
        }
        for (const side of [-1, 1]) {
          for (let row = 0; row < 4; row++) {
            const y = 0.20 + row * 0.385;
            box(cx + side * 0.28, y, cz, 0.49, 0.028, 6.13, rack);
            box(cx + side * 0.524, y + 0.024, cz, 0.016, 0.02, 6.12, steel);
            box(cx + side * 0.53, y - 0.016, cz, 0.02, 0.05, 6.13, blue);
            strip(cx + side * 0.5455, y - 0.012, cz, 6.13, side > 0 ? Math.PI / 2 : -Math.PI / 2);
            for (let column = 0; column < 24; column++) {
              // Each metre and a half reads from the top shelf down, left to right.
              const along = side > 0 ? 23 - column : column, part = Math.floor(along / 6);
              addCase(cx + side * 0.445, y + 0.193, cz - 2.94 + column * 0.256,
                0.232, 0.344, side > 0 ? Math.PI / 2 : -Math.PI / 2,
                faces[index][side > 0 ? 1 : 0], part * 24 + (3 - row) * 6 + along % 6, 0.054);
            }
          }
        }
        for (const end of [-1, 1]) {
          const z = cz + end * 3.19;
          for (let row = 0; row < 4; row++) {
            const y = 0.20 + row * 0.385;
            box(cx, y, z, 1.08, 0.03, 0.24, rack);
            box(cx, y + 0.026, z + end * 0.118, 1.072, 0.02, 0.018, steel);
            strip(cx, y - 0.012, z + end * 0.1255, 1.08, end > 0 ? 0 : Math.PI);
            for (let column = 0; column < 3; column++) {
              addCase(cx - 0.342 + column * 0.342, y + 0.193, z + end * 0.02,
                0.232, 0.344, end > 0 ? 0 : Math.PI, 'staff',
                (end > 0 ? 0 : 48) + index * 12 + (3 - row) * 3 + (end > 0 ? column : 2 - column), 0.054);
            }
          }
        }
        for (const end of [-1, 1]) {
          const [left, right] = end > 0 ? faces[index] : faces[index].slice().reverse();
          // A real board on two feet, printed on both sides.
          const turn = end > 0 ? 0 : Math.PI, at = cz + end * 3.24;
          box(cx, 2.02, at, 1.15, 0.27, 0.034, navy);
          for (const foot of [-0.4, 0.4]) box(cx + foot, 1.884, at, 0.05, 0.012, 0.12, steel);
          plaque('‹ ' + titles[left] + '   ' + titles[right] + ' ›', cx, 2.02, at + end * 0.0185, 1.13, 0.25, turn, true);
          plaque('‹ ' + titles[right] + '   ' + titles[left] + ' ›', cx, 2.02, at - end * 0.0185, 1.13, 0.25, Math.PI - turn, true);
        }
        // Section boards stand along the top of every rack.
        for (const along of [-1.75, 1.75]) {
          box(cx, 2.0, cz + along, 0.036, 0.235, 1.9, blue);
          for (const foot of [-0.7, 0.7]) box(cx, 1.89, cz + along + foot, 0.06, 0.02, 0.05, steel);
          for (const side of [-1, 1]) plaque(titles[faces[index][side > 0 ? 1 : 0]], cx + side * 0.022, 2.0, cz + along, 1.84, 0.2, side * Math.PI / 2);
        }
      });

      // Flat hanging category cards and suspension rods, not neon signs.
      [['FIND A FAVORITE', -3.55], ['MAKE IT A DOUBLE', 3.55]].forEach(([text, x]) => {
        box(x, 2.62, -1.0, 2.15, 0.42, 0.055, yellow);
        for (const dx of [-0.75, 0.75]) box(x + dx, 2.99, -1.0, 0.014, 0.66, 0.014, steel);
        plaque(text, x, 2.62, -0.965, 2.08, 0.34);
        plaque(text, x, 2.62, -1.035, 2.08, 0.34, Math.PI);
      });

      // Keep the register inside the entrance view, with a clear cross-aisle
      // between its back edge and the gondola endcaps.
      const counterBox = (x, y, z, ...rest) => box(x, y, z - 1, ...rest);
      const counterSheet = (x, y, z, ...rest) => sheet(x, y, z - 1, ...rest);
      const counterPlaque = (text, x, y, z, ...rest) => plaque(text, x, y, z - 1, ...rest);
      const counterTicket = (x, y, z, ...rest) => ticket(x, y, z - 1, ...rest);
      // A small practical checkout area, visible from the entrance.
      counterSheet(4.85, 0.007, 5.25, 4.8, 2.4, shadowMaterial, 0, -Math.PI / 2);
      // Independent front and end chutes terminate on opposite sides of a
      // solid divider. Split the cabinet so neither has cream laminate
      // behind the flap, even when viewed low from the carpet.
      const cabinet=(x0,x1,y0,y1,z0,z1,mat=cream)=>
        box((x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0,mat,0,true);
      cabinet(3.80,6.85,0,1.08,3.65,4.85);
      cabinet(3.25,3.80,0,1.08,3.65,4.52);
      cabinet(3.25,3.30,0,1.08,4.52,4.85);
      cabinet(3.30,3.80,0,.661,4.52,4.85);
      cabinet(3.30,3.80,.819,1.08,4.52,4.85);
      cabinet(2.99,3.25,0,1.08,3.65,4.14);
      cabinet(2.99,3.25,0,1.08,4.64,4.85);
      cabinet(2.99,3.25,0,.601,4.14,4.64);
      cabinet(2.99,3.25,.759,1.08,4.14,4.64);
      cabinet(2.955,2.99,.08,.601,3.955,4.825,navy);
      cabinet(2.955,2.99,.759,1.04,3.955,4.825,navy);
      for(const [a,b] of [[3.955,4.14],[4.64,4.825]])cabinet(2.955,2.99,.601,.759,a,b,navy);
      counterBox(4.92, 0.12, 5.86, 3.88, 0.21, 0.035, navy);
      // The staff side: cupboards below, returned tapes above.
      loose = window.GosterStoreCases.pile({ THREE, scene, own, texture, material, dice: paint.dice, light: coarsePointer.matches });
      const pick = paint.dice(77);
      for (let i = 0; i < 5; i++) {
        const x = 3.37 + i * 0.775;
        counterBox(x, 0.37, 4.642, 0.74, 0.6, 0.022, pale); counterBox(x, 0.37, 4.63, 0.66, 0.52, 0.008, cream);
        counterBox(x + (i % 2 ? -0.28 : 0.28), 0.57, 4.618, 0.02, 0.12, 0.02, steel);
        counterBox(x, 0.865, 4.646, 0.74, 0.3, 0.012, black); counterBox(x, 0.705, 4.6, 0.77, 0.02, 0.11, pale); counterBox(x - 0.3875, 0.865, 4.6, 0.02, 0.33, 0.11, pale);
        let at = x - 0.36;
        while (at < x + 0.3) {
          const thick = 0.029 + pick() * 0.003;
          // The spine faces the staff side.
          if (pick() > 0.1) loose.add(at + thick / 2, 0.716 + loose.H / 2, 3.606 + pick() * 0.006, { turn: Math.PI / 2, lean: 0 });
          at += thick;
        }
      }
      counterBox(4.92 + 1.9375, 0.865, 4.6, 0.02, 0.33, 0.11, pale);
      counterBox(4.92, 1.10, 5.25, 4.0, 0.12, 1.36, blue, 0, true);
      const grain = texture(2304,768,(ctx,w,h)=>window.GosterStoreCases.checkoutSurface(ctx,w,h,paint.maple));
      counterBox(4.92, 1.168, 5.25, 3.94, 0.028, 1.29, material('#6f5138', 0.4));
      counterSheet(4.92, 1.183, 5.25, 3.94, 1.29, material('#a7a4a0', 0.53, finishMap(grain,.82)), 0, -Math.PI / 2);
      counterBox(4.92, 0.99, 5.87, 3.88, 0.035, 0.018, yellow);
      counterTicket(5.25, 0.58, 5.868, 1.72, 0.54);
      counterPlaque('VIDEO RETURN', 3.55, 0.94, 5.892, 0.83, 0.12);
      box(5.0, 2.58, 7.725, 3.28, 0.38, 0.04, navy);
      for (const dx of [-1.45, 1.45]) box(5.0 + dx, 2.95, 7.725, 0.014, 0.4, 0.014, steel);
      plaque('PICK UP YOUR NIGHT', 5.0, 2.58, 7.70, 3.2, 0.30, Math.PI, true);
      plaque('THANK YOU', 5.0, 2.58, 7.75, 3.2, 0.30, 0, true);

      // Beige CRT, keyboard, scanner and neatly stacked tapes.
      // The operator sits behind the blue counter, facing the keypad.
      const tilt = Math.atan2(4.2-5.45,3.04-4.27);
      const terminalPaint=(ctx,w,h,record,cursor)=>{
        ctx.fillStyle = '#102a22';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#a4cc9c';
        ctx.font = 'bold 27px monospace';
        ctx.fillText('GOSTBUSTERS VIDEO', 30, 53);
        ctx.font = '23px monospace';
        const lines=record?['MEMBER  0911    DUE   0.00','OCT 31 1999   RENTAL', 'OCT 31 2026   RENTAL',record,'RETURN TO MENU']:['MEMBER SERVICES','','HAVE A GREAT NIGHT.','','READY'];
        if(cursor)lines[4]+='  _';
        lines.forEach((line, i) =>
          ctx.fillText(line, 30, 115 + i * 43),
        );
        ctx.fillStyle = '#05171155';
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      };
      const screenMap=texture(512,384,terminalPaint);
      let screenState='', expires=0, caret=false;
      terminal=(now,action)=>{
        const next=action==='register'?({call:'PHOTO   911 READY',print:'PAID   NOV 01 1999'}[outside?.river?.chapter]||'TWO OPEN RECORDS'):now<expires?screenState:'';
        if(action==='register')expires=now+19000;
        const visible=reducedMotion.matches || Math.floor(now/664)%2===0;
        if(next===screenState && (visible===caret||Math.hypot(camera.position.x-5.45,camera.position.z-4.27)>3.3))return;
        caret=visible;screenState=next;
        const canvas=screenMap.image;
        terminalPaint(canvas.getContext('2d'),canvas.width,canvas.height,next,caret);
        screenMap.needsUpdate=true;
      };
      window.GosterStoreCases.computer({ THREE, scene, own, texture, aged, screen: screenMap, x: 5.45, y: 1.183, z: 4.27, turn: tilt });
      window.GosterStoreCases.desk({ THREE, scene, own, texture, aged });
      // A shallow staff bin, with two returns tipped against its right wall.
      box(6.27,1.189,4.32,.39,.012,.288,navy);
      box(6.46,1.296,4.32,.011,.212,.288,navy);
      for(let i=0;i<9;i++){
        if(i>=7){
          loose.add(6.361+(i-7)*.038,1.293,4.323,{turn:Math.PI/2,lean:-.20});
          continue;
        }
        const y=1.209+i*.02845,x=6.193+.012*Math.sin(i*9);
        loose.add(x,y,4.338,{turn:.02*Math.cos(i*3),flat:true});
        box(x-.006,y,4.436,.052+.011*(i%4),i%2?.012:.018,.002,i===4?yellow:cream);
        box(x-.016,y+.002,4.4375,.024+.006*(i%3),.002,.001,navy);
      }

      // Directional sign, customer-facing tape return and movie-night candy.
      const angle = -1.02;
      box(4.3, 2.56, 4.35, 2.28, 0.47, 0.095, blue, angle);
      plaque('CHECKOUT', 4.3 + 0.055 * Math.sin(angle), 2.56, 4.35 + 0.055 * Math.cos(angle), 2.16, 0.39, angle, true);
      for (const d of [-0.86, 0.86])
        box(4.3 + d * Math.cos(angle), 3.04, 4.35 - d * Math.sin(angle), 0.015, 0.52, 0.015, steel);
      // A sprung inner gate keeps the slot in shadow. The shallow return
      // tray only comes forward once the gate has cleared the film tin.
      const chutePaint=aged('#242a30',.46,{metalness:.37},{scuff:.41,fine:.19});
      const pushMap=texture(512,128,(c,w,h)=>{
        c.fillStyle='#3a4040';c.fillRect(0,0,w,h);
        const rng=paint.dice(941);
        for(let i=0;i<190;i++){
          c.fillStyle=i%2?'#99998438':'#17191154';
          c.fillRect(w*rng(),h*rng(),1+23*rng(),.3+rng());
        }
        c.fillStyle='#d1cbad';c.font='bold 39px Arial';c.textAlign='center';
        c.fillText('P U S H',256,81);
        for(const x of [102,410]){
          c.beginPath();c.moveTo(x-14,72);c.lineTo(x,58);c.lineTo(x+14,72);
          c.strokeStyle='#d1cbad';c.lineWidth=4;c.stroke();
        }
      });
      const pushMetal=material('#ede9da',.59,{map:pushMap});
      const tinLabel=text=>material('#fef4d6',.69,{map:texture(256,256,(c,w,h)=>{
        c.clearRect(0,0,w,h);c.fillStyle='#c4bb99';
        c.beginPath();c.arc(128,128,112,0,Math.PI*2);c.fill();
        c.strokeStyle='#7c3831';c.lineWidth=5;c.stroke();
        c.translate(128,128);c.rotate(-.082);
        c.textAlign='center';c.fillStyle='#232731';c.font='italic bold 44px Georgia';
        c.fillText(text,0,14,183);c.font='bold 19px monospace';c.fillText('CEDAR RIVER',0,-47);
        c.fillStyle='#832b21';c.fillText('OCT  31',0,64);
      }),transparent:true,alphaTest:.52});
      const tag=tinLabel('TRE 911');
      const drop=(name,x,y,z,turn)=>{
        const side=turn!==0;
        const part=(u,v,d,w,h,l,m)=>box(x+(side?-d:u),y+v,z+(side?u:d),w,h,l,m,turn);
        // Rolled steel surround, countersunk corner fasteners, dark throat.
        for(const s of [-1,1]){
          part(0,s*.082,.009,.548,.025,.019,steel);
          part(0,s*.071,-.114,.50,.016,.254,chutePaint);
          part(s*.255,0,.009,.035,.144,.019,frame);
          part(s*.241,0,-.114,.016,.15,.254,chutePaint);
          part(s*.255,0,.020,.019,.123,.005,steel);
          for(const e of [-1,1]){
            part(s*.256,e*.077,.019,.012,.012,.004,black);
            part(s*.256,e*.077,.022,.008,.008,.003,frame);
            part(s*.256,e*.077,.024,.007,.0018,.001,black);
          }
        }
        part(0,0,-.244,.49,.15,.014,black);
        part(0,-.085,.059,.544,.013,.102,steel);
        part(0,-.094,.109,.542,.018,.006,frame);
        part(0,-.108,.104,.508,.009,.008,black);
        const assembly=new THREE.Group();
        assembly.name='Return '+name;assembly.position.set(x,y,z);
        assembly.rotation.y=turn;scene.add(assembly);
        const hinge=new THREE.Group(),tray=new THREE.Group();
        hinge.position.set(0,.056,-.023);assembly.add(hinge,tray);
        const mesh=(root,g,m,h,d)=>{
          const item=new THREE.Mesh(own(g),m);
          item.position.set(0,h,d);root.add(item);return item;
        };
        mesh(hinge,new THREE.BoxGeometry(.452,.107,.009),pushMetal,-.054,0);
        mesh(hinge,new THREE.BoxGeometry(.449,.008,.014),steel,-.108,0);
        mesh(hinge,new THREE.CylinderGeometry(.007,.007,.462,10),frame,0,0).rotation.z=Math.PI/2;
        mesh(tray,new THREE.BoxGeometry(.164,.006,.134),chutePaint,-.06,0);
        mesh(tray,new THREE.CylinderGeometry(.064,.064,.027,40),steel,-.043,0);
        mesh(tray,new THREE.CylinderGeometry(.066,.066,.008,40),frame,-.028,0);
        const decal=new THREE.CircleGeometry(.054,40),uv=decal.attributes.uv;
        for(let i=0;i<uv.count;i++)uv.setXY(i,.5+(uv.getX(i)-.5)*.872,.5+(uv.getY(i)-.5)*.872);
        mesh(tray,decal,tag,-.0234,0).rotation.x=-Math.PI/2;
        const travel=u=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
        return (t,still)=>{
          const raised=still?(t<2?1:0):travel(t/.18)*(1-travel((t-1.88)/.34));
          const slide=still?raised:travel((t-.24)/.39)*(1-travel((t-1.46)/.36));
          const rebound=still?0:Math.max(0,t-2.22);
          hinge.rotation.x=.13+1.301*raised+.094*Math.sin(28*rebound)*Math.exp(-8*rebound);
          tray.position.z=-.169+.199*slide;tray.visible=raised>0;
        };
      };
      const chutes={front:drop('front',3.55,.74,4.85,0),side:drop('side',2.955,.68,4.39,-Math.PI/2)};
      let pushed=-1,activeChute;
      chutes.front(0,false);chutes.side(0,false);
      returnSlot=(now,hit=false)=>{
        if(hit&&pushed<0){
          activeChute=chutes[outside?.river?.slotSide]||chutes.front;
          pushed=now;
        }
        if(pushed<0)return;
        const t=Math.max(0,(now-pushed)/1000);
        activeChute(t,reducedMotion.matches);
        if(t>(reducedMotion.matches?2:2.83)){activeChute(0,false);pushed=-1;}
        else again();
      };
      plaque('RETURNS', 2.938, 0.87, 4.39, 0.77, 0.15, -Math.PI / 2);
      plaque('BE KIND. REWIND.', 2.938, 0.36, 4.39, 0.72, 0.15, -Math.PI / 2, true);

      sheet(2.66, 0.008, 3.49, 1.04, 1.66, shadowMaterial, 0, -Math.PI / 2);
      box(2.76, 0.575, 3.49, 0.44, 1.15, 0.84, navy, 0, true);
      // The packs themselves come from store-goods.js.
      box(2.67, 1.275, 3.49, 0.08, 0.22, 0.92, blue);
      plaque('MOVIE NIGHT', 2.625, 1.275, 3.49, 0.87, 0.16, -Math.PI / 2);
      plaque('CANDY', 2.73, 0.74, 3.92, 0.38, 0.24, 0, true);
      // The application, cards and printer are built together in store-cases.
      for(const dx of [-1,1]){
        counterBox(4.92+dx*1.967,1.166,5.25,.009,.026,1.291,navy);
        counterBox(4.92,1.166,5.25+dx*.644,3.941,.026,.009,navy);
        counterBox(4.92,1.173,5.25+dx*.649,3.942,.003,.002,steel);
      }

      const clockMap = texture(256, 256, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#efeee2';
        ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#34404b'; ctx.lineWidth = 13; ctx.stroke();
        ctx.save(); ctx.translate(128, 128);
        for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = '#34404b'; ctx.fillRect(-3, -99, 6, 16); }
        ctx.strokeStyle = '#263341'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-31, 47); ctx.moveTo(0, 0); ctx.lineTo(78, 0); ctx.stroke();
        ctx.restore();
      });
      let shownMinute=-1;
      syncTime = hour=>{
        const minute=Math.floor(hour*60);
        if (minute===shownMinute) return;
        shownMinute=minute;
        const canvas=clockMap.image, ctx=canvas.getContext('2d');
        ctx.save();ctx.setTransform(canvas.width/256,0,0,canvas.height/256,0,0);
        ctx.translate(128,128);ctx.fillStyle='#efeee2';ctx.beginPath();ctx.arc(0,0,82,0,7);ctx.fill();
        for (const [a,len,width] of [[hour*Math.PI/6,56,8],[minute*Math.PI/30,79,5]]) {
          ctx.save();ctx.rotate(a);ctx.fillStyle='#243449';ctx.fillRect(-width/2,-len,width,len+10);ctx.restore();
        }
        ctx.fillStyle='#b02919';ctx.beginPath();ctx.arc(0,0,6,0,7);ctx.fill();ctx.restore();
        clockMap.needsUpdate=true;
      };
      const clock = new THREE.Mesh(own(new THREE.CircleGeometry(0.25, 40)), basic(clockMap, { transparent: true }));
      box(7.51,2.91,3.98,.68,.058,.072,steel);
      const rim=new THREE.Mesh(own(new THREE.CylinderGeometry(.255,.255,.059,40)),navy);
      rim.position.set(7.154,2.91,3.98);rim.rotation.z=Math.PI/2;scene.add(rim);
      clock.position.set(7.12, 2.91, 3.98); clock.rotation.y = -Math.PI / 2; scene.add(clock);

      // Glass front, aluminum mullions and the center-entry double doors.
      box(0, 3.15, 8.13, 15.65, 0.32, 0.18, cream, 0, true);
      for (const side of [-1, 1]) {
        box(side * 4.385, 0.08, 8.13, 6.87, 0.16, 0.18, pale);
        box(side * 4.385, 0.82, 8.1, 6.75, 0.045, 0.095, frame);
        box(side * 4.385, 2.93, 8.1, 6.75, 0.06, 0.095, frame);
        sheet(side * 4.35, 1.53, 8.12, 6.7, 2.93, glass, Math.PI);
      }
      for (const x of [-7.72, -5.15, -2.58, 2.58, 5.15, 7.72]) box(x, 1.56, 8.10, 0.062, 3.12, 0.095, frame);
      doors = window.GosterStoreDoors?.build({ THREE, scene, own, box, sheet, texture, glass, mats: { frame, black, steel } }) || null;
      const tubes = texture(512, 224, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.lineJoin = ctx.lineCap = 'round';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const bend = (color, wide, blur, draw) => { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = wide; draw(); };
        const ring = () => { ctx.beginPath(); ctx.roundRect(22, 22, w - 44, h - 44, 74); ctx.stroke(); };
        const word = () => ctx.strokeText('OPEN', w / 2, h * 0.53, w * 0.72);
        ctx.font = '700 118px Arial';
        bend('#2f7dff', 11, 26, ring); bend('#ff3a2c', 11, 26, word);
        bend('#d6e6ff', 4, 0, ring); bend('#ffe0d2', 4, 0, word);
      });
      sheet(-2.6, 2.28, 8.03, 0.78, 0.34, own(new THREE.MeshBasicMaterial({ map: tubes, transparent: true, depthWrite: false, color: new THREE.Color('#ffffff').multiplyScalar(1.5) })), Math.PI).renderOrder = 5;
      for (const x of [-2.9, -2.3]) box(x, 2.68, 8.03, 0.006, 0.46, 0.006, black);
      plaque('THANKS. SEE YOU SOON.', -4.0, 2.63, 8.015, 3.8, 0.28, Math.PI, true);
      const weather = window.GosterStorePlaza;
      if (weather) {
        outside = weather.build({ THREE, scene, own, box, sheet, texture, pictured, shadowMaterial, frontGlass: glass, light: coarsePointer.matches });
        shineOutside();
        const drops = own(new THREE.MeshBasicMaterial({ map: texture(2048, 1024, weather.rain), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        outside.glassRain = drops;
        drops.map.wrapS = THREE.RepeatWrapping;
        drops.map.repeat.set(1.35, 1);
        // Nothing runs down the doorway: the drops stop at its frame.
        for (const side of [-1, 1]) sheet(side * 4.36, 1.9, 8.135, 6.68, 2.1, drops, Math.PI).renderOrder = 4;
        const beside = sheet(7.835, 1.75, 5.92, 4.3, 2.1, drops, -Math.PI / 2);
        beside.renderOrder = 4;
      }
      const matMap = texture(1024, 484, (ctx, w, h) => {
        ctx.fillStyle = '#173963'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#d6b64e'; ctx.lineWidth = 9; ctx.strokeRect(22, 22, w - 44, h - 44);
        window.GosterStoreLogo.paint(ctx, w / 2, h * 0.43, w * 0.8, { flat: true, ink: '#d6b64e', club: false });
        ctx.fillStyle = '#d6b64e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 44px Arial'; ctx.fillText('MAKE IT A MOVIE NIGHT', w / 2, h * 0.82, w * 0.7);
      });
      sheet(0, 0.009, 7.12, 2.75, 1.3, basic(matMap), 0, -Math.PI / 2);

      buildFittings({ cream, gold, wall, slat, blue, navy, yellow, steel, rack, black, pale, white, red, glass, shadowMaterial });
      window.GosterStoreProps?.build({ THREE, scene, own, box, sheet, texture, pictured, basic, plaque, material, dice: paint.dice, loose,
        mats: { steel, black, blue, navy, yellow, red, cream, white, rack, pale, shadowMaterial } });
      loose.finish();
      window.GosterStoreGoods?.build({ THREE, scene, own, box, sheet, texture, pictured, basic, dice: paint.dice, mats: { steel, black, blue, navy, yellow, red, cream, white, rack, pale } });
      flushStrips();
      flushBatches();
    }

    // The things that made a Friday night there: sets hung from the ceiling,
    // framed posters, a bargain bin, security gates and a gumball machine.
    function buildFittings({ cream, gold, blue, navy, yellow, steel, rack, black, pale, white, red, glass, shadowMaterial }) {
      const random = paint.dice(1996);
      const leader = texture(1024, 192, paint.leader);
      leader.repeat.set(0.25, 1);
      const picture = own(new THREE.MeshBasicMaterial({ map: leader, color: new THREE.Color('#e9f2ff').multiplyScalar(1.12) }));
      countdown = leader;
      setPicture = picture;
      // Two sets back to back over the cross-aisle, and one by the window.
      for (const [x, z, angle] of [[0, 2.32, 0], [0, 1.66, Math.PI], [-6.85, 5.3, 2.3]]) {
        const at = (u, y, d) => [x + Math.cos(angle) * u + Math.sin(angle) * d, y, z - Math.sin(angle) * u + Math.cos(angle) * d];
        const part = (u, y, d, w, h, t, mat) => box(...at(u, y, d), w, h, t, mat, angle);
        part(0, 2.77, 0, 0.74, 0.58, 0.34, black);
        part(0, 2.76, -0.25, 0.5, 0.42, 0.2, black);
        part(0, 2.79, 0.175, 0.64, 0.45, 0.012, pale);
        part(0.27, 2.525, 0.18, 0.05, 0.018, 0.008, red);
        part(0, 2.465, -0.04, 0.84, 0.03, 0.56, steel);
        for (const u of [-0.4, 0.4]) part(u, 2.88, -0.05, 0.022, 0.86, 0.05, steel);
        sheet(...at(0, 2.79, 0.184), 0.57, 0.4, picture, angle);
      }

      // Film posters in lit frames. They are printed large, and can
      // be picked up like any case.
      [[5.0, 0], [6.05, 1], [7.1, 2]].forEach(([z, title]) => {
        box(-7.71, 1.55, z, 0.06, 1.24, 0.86, black);
        addCase(-7.675, 1.55, z, 0.76, 1.14, Math.PI / 2, 'posters', title, 0.02);
        slots[slots.length - 1].framed = true;
      });
      plaque('COMING SOON', -7.67, 2.36, 6.05, 2.9, 0.24, Math.PI / 2, true);

      // Bargain bin of ex-rental tapes.
      const bx = -3.7, bz = 4.35;
      sheet(bx, 0.007, bz, 1.7, 1.5, shadowMaterial, 0, -Math.PI / 2);
      box(bx, 0.07, bz, 1.04, 0.14, 0.82, navy);
      for (const dz of [-0.4, 0.4]) box(bx, 0.42, bz + dz, 1.1, 0.62, 0.025, blue);
      for (const dx of [-0.54, 0.54]) box(bx + dx, 0.42, bz, 0.025, 0.62, 0.82, blue);
      box(bx, 0.36, bz, 1.06, 0.42, 0.78, navy);
      for (const dz of [-0.41, 0.41]) box(bx, 0.735, bz + dz, 1.13, 0.025, 0.04, gold);
      for (const dx of [-0.55, 0.55]) box(bx + dx, 0.735, bz, 0.04, 0.025, 0.86, gold);
      // Loose sleeves, face up and every which way.
      for (let i = 0; i < 84; i++) loose.add(bx + (random() - 0.5) * 0.86, 0.586 + ((i * 37) % 84) * 0.0017, bz + (random() - 0.5) * 0.6, { turn: random() * 6.28, flat: true });
      for (const dx of [-0.46, 0.46]) box(bx + dx, 1.02, bz - 0.41, 0.022, 0.62, 0.022, steel);
      box(bx, 1.36, bz - 0.415, 1.12, 0.44, 0.03, yellow);
      plaque('EX-RENTAL TAPES', bx, 1.36, bz - 0.397, 1.08, 0.4, 0, false, '3 FOR $10');
      plaque('3 FOR $10', bx, 0.42, bz + 0.415, 0.9, 0.22, 0, true);

      window.GosterStoreProps?.display?.({THREE,scene,own,texture,paint,box,sheet,shadowMaterial});

      // Security gates stand on the tiles just inside the doors.
      for (const x of [-1.12, 1.12]) {
        box(x, 0.05, 7.0, 0.13, 0.1, 0.62, black);
        for (const dz of [-0.26, 0.26]) box(x, 0.8, 7.0 + dz, 0.055, 1.5, 0.06, pale);
        box(x, 1.55, 7.0, 0.055, 0.06, 0.58, pale);
        for (const y of [0.42, 0.8, 1.18]) box(x, y, 7.0, 0.03, 0.035, 0.48, pale);
        box(x, 0.8, 7.0, 0.012, 1.4, 0.47, glass);
      }

      // Gumball machine by the doors.
      const gx = -2.35, gz = 7.25;
      sheet(gx, 0.008, gz, 0.95, 0.95, shadowMaterial, 0, -Math.PI / 2);
      const solid = (geometry, y, mat) => {
        const mesh = new THREE.Mesh(own(geometry), mat);
        mesh.position.set(gx, y, gz);
        mesh.castShadow = mesh.receiveShadow = true;
        scene.add(mesh);
        return mesh;
      };
      solid(new THREE.CylinderGeometry(0.19, 0.23, 0.05, 24), 0.025, red);
      solid(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 12), 0.34, steel);
      solid(new THREE.CylinderGeometry(0.115, 0.17, 0.32, 20), 0.78, red);
      solid(new THREE.CylinderGeometry(0.1, 0.13, 0.05, 20), 1.33, red);
      box(gx, 0.78, gz + 0.145, 0.1, 0.12, 0.03, steel);
      const balls = own(new THREE.InstancedMesh(own(new THREE.SphereGeometry(0.023, 10, 8)), material('#ffffff', 0.22), 170));
      const shades = ['#e2362c', '#f5c31f', '#2f76d8', '#2aa35a', '#f4f1e6', '#f07a1f', '#c84a9a'].map((color) => new THREE.Color(color));
      const spot = new THREE.Matrix4();
      for (let i = 0; i < 170; i++) {
        const a = random() * 6.283, y = random() * 0.24, r = Math.sqrt(Math.max(0, 0.0324 - (y - 0.16) ** 2)) * Math.sqrt(random());
        spot.setPosition(gx + Math.cos(a) * r, 0.975 + y, gz + Math.sin(a) * r);
        balls.setMatrixAt(i, spot);
        balls.setColorAt(i, shades[i % shades.length]);
      }
      scene.add(balls);
      const globe = solid(new THREE.SphereGeometry(0.205, 28, 20), 1.13, own(new THREE.MeshStandardMaterial({
        color: '#dfe9f2', transparent: true, opacity: 0.16, roughness: 0.04, envMapIntensity: 3, depthWrite: false,
      })));
      globe.castShadow = globe.receiveShadow = false;

      // Wide mirrors watch the far corners.
      const mirror = own(new THREE.SphereGeometry(.563, 56, 24, 0, Math.PI * 2, 0, .65));
      mirror.rotateX(Math.PI / 2);
      const domes=[];
      const chrome = material('#ffffff', 0.03, { metalness: 1, envMapIntensity: 1.7 });
      for (const side of [-1, 1]) {
        const mesh = new THREE.Mesh(mirror, chrome);
        mesh.position.set(side*7.425,2.912,-7.45);
        mesh.lookAt(side*1.1,1.15,.2);
        mesh.translateZ(-.187);
        const band=new THREE.Mesh(own(new THREE.TorusGeometry(.341,.018,10,60)),black);
        band.position.copy(mesh.position);band.quaternion.copy(mesh.quaternion);
        band.translateZ(.447);scene.add(band);
        const backing=new THREE.Mesh(own(new THREE.CylinderGeometry(.343,.322,.066,56)),black);
        backing.quaternion.copy(band.quaternion);backing.position.copy(band.position);
        backing.translateZ(-.038);backing.rotateX(Math.PI/2);scene.add(backing);
        domes.push({mesh,band,backing,stamp:-Infinity});
        box(side*7.45,2.913,-7.64,.043,.042,.58,steel);
        box(side*7.45,2.813,-7.362,.043,.241,.043,steel);
        box(side*7.45,2.91,-7.886,.149,.189,.041,rack);
        scene.add(mesh);
      }

      // Capture the aisles from each bracket when it first comes into
      // reading range. The curved glass reflects this view as the eye moves.
      refreshDome=now=>{
        if(!walk.on||camera.position.z> -2)return;
        for(const d of domes){
          if(!mirrorSize){d.mesh.material=chrome;d.stamp=-Infinity;continue;}
          if(d.target && d.target.width!==mirrorSize){
            d.target.setSize(mirrorSize,mirrorSize);d.stamp=-Infinity;
          }
          if(d.mesh.position.distanceToSquared(camera.position)>24){d.lastSeen=null;continue;}
          // The entrance and counter face both domes. Recapture on a
          // crossing or gesture change, with a budget for the six faces.
          const visitors=outside?.river?.customers||[];
          let visible=hero?.pose||'idle';
          for(const n of visitors)if(n.next<0&&n.z<27.4&&Math.abs(n.x)<8)
            visible+='|'+n.id+'-'+Math.round(n.x*.66);
          const wagon=outside?.river?.state?.car;
          if(wagon&&Math.abs(wagon.x)<6)visible+='|'+Math.floor(wagon.x*.5);
          if(now-d.stamp<(d.lastSeen===visible?18000:coarsePointer.matches?1450:730))continue;
          d.lastSeen=visible;
          if(!d.target){
            d.target=own(new THREE.WebGLCubeRenderTarget(mirrorSize));
            d.probe=new THREE.CubeCamera(.105,29,d.target);
            d.probe.position.copy(d.band.position);
            d.probe.position.addScaledVector(d.mesh.getWorldDirection(new THREE.Vector3()),.13);
            d.glass=own(new THREE.MeshBasicMaterial({color:'#100e0d',envMap:d.target.texture,
              reflectivity:.83,combine:THREE.MixOperation}));
          }
          d.mesh.visible=d.band.visible=d.backing.visible=false;
          try{d.probe.update(renderer,scene);d.stamp=now;d.mesh.material=d.glass;}
          finally{d.mesh.visible=d.band.visible=d.backing.visible=true;}
          break;
        }
      };
      // Exit sign over the doors, seen on the way out.
      box(0, 3.06, 7.98, 0.62, 0.26, 0.06, rack);
      box(0,3.064,8.035,.603,.247,.082,cream);
      for(const sign of [-1,1]){
        box(sign*.302,3.06,7.967,.032,.251,.081,pale);
        for(const y of [2.981,3.138])box(sign*.302,y,7.924,.009,.009,.006,steel);
        box(sign*.209,3.249,8.031,.022,.14,.032,steel);
      }
      const scatter=texture(192,128,(c,w,h)=>{
        const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,h/2);
        g.addColorStop(0,'#ffbc64a6');g.addColorStop(1,'#ff935100');
        c.fillStyle=g;c.fillRect(0,0,w,h);
      });
      sheet(0,3.313,7.753,1.83,.781,basic(scatter,{transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}),0,Math.PI/2);
      const exit = texture(256, 104, (ctx, w, h) => {
        ctx.fillStyle = '#f3efe4'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#e02018'; ctx.font = '900 86px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('EXIT', w / 2, h * 0.55);
      });
      sheet(0, 3.06, 7.945, 0.56, 0.21, own(new THREE.MeshBasicMaterial({ map: exit, color: new THREE.Color('#ffffff').multiplyScalar(1.15) })), Math.PI);
      // A rewinder on the counter and a stack of returned tapes.
      // In front of the returns on the clear strip right of the film rack.
      const xw=6.294,zw=4.695;
      box(xw,1.222,zw,.319,.074,.209,black);
      box(xw,1.259,zw-.014,.287,.011,.156,rack);
      box(xw,1.265,zw-.015,.243,.008,.115,navy);
      const reel=own(new THREE.CylinderGeometry(.017,.017,.007,30));
      const ribbon=own(new THREE.CylinderGeometry(1,1,.005,48));
      const spoke=own(new THREE.BoxGeometry(.004,.002,.008));
      const spools=[];
      for(const sign of [-1,1]){
        const x=xw+.067*sign;
        const drum=new THREE.Mesh(ribbon,material('#422e24',.38));
        drum.position.set(x,1.271,zw-.017);scene.add(drum);
        const spool=new THREE.Mesh(reel,cream);spool.position.copy(drum.position);scene.add(spool);
        for(let i=0;i<6;i++){
          const arm=new THREE.Mesh(spoke,black),theta=i*Math.PI/3;
          arm.position.set(.011*Math.sin(theta),.004, .011*Math.cos(theta));arm.rotation.y=theta;spool.add(arm);
        }
        const band=new THREE.Mesh(own(new THREE.BoxGeometry(.003,.005,1)),black);scene.add(band);
        spools.push({drum,spool,band,sign});
        box(x,1.275,zw-.017,.009,.003,.009,rack);
        box(xw+.113*sign,1.267,zw-.089,.034,.013,.015,steel);
      }
      box(xw,1.271,zw-.066,.209,.005,.002,black);
      box(xw-.023,1.271,zw-.066,.028,.006,.003,red);
      let roll=-3890,direction=1;
      rewindDeck=(now,start=false)=>{
        if(start&&now-roll>3890){
          roll=now;direction=-direction;
          if(!reducedMotion.matches)sound?.street?.('spin',.4,1,xw,zw);
        }
        if(!start&&now-roll>4500)return;
        const linear=reducedMotion.matches?1:Math.min(1,(now-roll)/3890);
        const t=linear*linear*(3-2*linear);
        for(const {drum,spool,band,sign} of spools){
          const fraction=direction===sign?t:1-t;
          const r=Math.sqrt(.022**2+fraction*(.039**2-.022**2));
          drum.scale.set(r,1,r);
          spool.rotation.y=sign*(r-.022)*2400;
          const dx=.0375-r;
          band.position.set(drum.position.x+sign*(.0375+r)*.5,1.271,zw-.0415);
          band.rotation.y=-sign*Math.atan2(dx,.049);band.scale.z=Math.hypot(dx,.049);
        }
      };
      rewindDeck(0);
      box(xw,1.28,zw-.015,.255,.007,.122,material('#536373',.19,{transparent:true,opacity:.46,depthWrite:false}));
      box(xw+.053,1.245,zw+.109,.105,.019,.014,pale);
      box(xw-.119,1.244,zw+.106,.012,.007,.006,red);
      plaque('REWIND',xw-.045,1.225,zw+.106,.093,.024,0);
    }

    function poster(movie) {
      let value = '';
      try { value = window.GosterArtwork?.texture?.(movie) || options.getPoster?.(movie) || movie.poster || ''; } catch (_) { /* The printed title remains usable. */ }
      if (typeof window.gmApi === 'function' && /^\/artwork\/tt\d{7,10}\.jpg$/.test(value)) return value;
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
      } catch (_) { return ''; }
    }

    function stopImages() {
      clearTimeout(uploadTimer);
      uploadTimer = null;
      nearbyCovers = turnCover = null;
      imageJobs.length = 0;
      pendingCells.length = 0;
      for (const image of imageLoads) {
        image.onload = image.onerror = null;
        image.removeAttribute('src');
      }
      imageLoads.clear();
    }

    function disposeDynamic() {
      stopImages();
      stock.clear();
      coverMesh = null;
      placements = [];
      atlas = null;
      atlasContext = null;
      atlasDirty = false;
      for (const resource of dynamicResources) {
        resource.dispose();
        resources.delete(resource);
      }
      dynamicResources.clear();
    }

    function drawFallback(ctx, movie, x, y, w, h) {
      ctx.save();
      ctx.translate(x, y);
      // The store's own rental sleeve: a blue box with a yellow band, the title and
      // a genre sticker, like the plain cases every rental shop kept.
      const seed = [...movie.title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
      const tints = [['#1c4aa8', '#0b2465'], ['#173f95', '#081c52'], ['#2354b4', '#0e2a70']][seed % 3], mark = ['#e33a32', '#f07a1d', '#2f9e5b', '#8b4fc0', '#e2b51f', '#2a9db0'][(seed >>> 3) % 6];
      const shade = ctx.createLinearGradient(0, 0, w * 0.5, h);
      shade.addColorStop(0, tints[0]); shade.addColorStop(1, tints[1]);
      ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h);
      // Printed rays behind the title.
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
      ctx.fillStyle = '#ffffff0b'; ctx.translate(w * 0.5, h * 0.62);
      for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(h, -h * 0.09); ctx.lineTo(h, h * 0.09); ctx.fill(); }
      ctx.restore();
      // The ticket logo on top.
      const logo = window.GosterStoreLogo;
      if (logo?.paint && w > 70) { const wide = w * 0.8; logo.paint(ctx, w * 0.5, h * 0.125, wide, { flat: true }); }
      else { ctx.fillStyle = '#f5c322'; ctx.fillRect(w * 0.08, h * 0.05, w * 0.84, h * 0.12); ctx.fillStyle = '#12305f'; ctx.font = 'italic 900 ' + Math.round(w * 0.1) + 'px Arial'; ctx.textAlign = 'center'; ctx.fillText('GOSTBUSTERS', w * 0.5, h * 0.133, w * 0.78); ctx.textAlign = 'left'; }
      // Yellow band with the title on it.
      const words = String(movie.title).toUpperCase().split(/\s+/), lines = [];
      ctx.font = '900 ' + Math.round(w * 0.115) + 'px "Arial Narrow",Arial';
      for (const word of words) { const last = lines.at(-1), both = last ? last + ' ' + word : word; if (last && ctx.measureText(both).width < w * 0.82) lines[lines.length - 1] = both; else lines.push(word); }
      const shown = lines.slice(0, 5), step = h * 0.079, tall = shown.length * step + h * 0.07, top = h * 0.5 - tall / 2;
      ctx.fillStyle = '#071a4a'; ctx.fillRect(0, top + h * 0.012, w, tall);
      ctx.fillStyle = '#f5c322'; ctx.fillRect(0, top, w, tall);
      ctx.fillStyle = '#fff3c4'; ctx.fillRect(0, top, w, h * 0.008);
      ctx.fillStyle = '#0d2762'; ctx.textAlign = 'center';
      shown.forEach((line, i) => ctx.fillText(line, w * 0.5, top + h * 0.035 + step * (i + 0.78), w * 0.88));
      // Year, genre sticker and the rental label.
      ctx.fillStyle = '#f3ead0'; ctx.font = '700 ' + Math.round(w * 0.085) + 'px Arial'; ctx.fillText(String(movie.year), w * 0.5, top + tall + h * 0.075);
      ctx.fillStyle = mark; ctx.beginPath(); ctx.arc(w * 0.84, h * 0.86, w * 0.095, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(w * 0.075) + 'px Arial'; ctx.fillText(['2', '5', '1'][seed % 3] + 'D', w * 0.84, h * 0.878);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f4efe0'; ctx.fillRect(w * 0.07, h * 0.875, w * 0.5, h * 0.075);
      ctx.fillStyle = '#26354b';
      for (let i = 0; i < 26; i++) ctx.fillRect(w * 0.09 + i * w * 0.0175, h * 0.885, Math.max(0.7, w * (0.004 + (seed >> i % 16 & 1) * 0.005)), h * 0.04);
      ctx.restore();
    }

    function pumpImages(currentRevision) {
      if (destroyed || !active || !inViewport || document.hidden || currentRevision !== revision) return;
      while (imageLoads.size < (coarsePointer.matches ? MAX_IMAGE_LOADS : 8) && imageJobs.length) {
        const job = imageJobs.shift();
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.decoding = 'async';
        imageLoads.add(image);
        const finish = () => {
          imageLoads.delete(image);
          image.onload = image.onerror = null;
          image.removeAttribute('src');
          if (!destroyed && currentRevision === revision) pumpImages(currentRevision);
        };
        image.onload = () => {
          if (!destroyed && currentRevision === revision && atlasContext && image.naturalWidth && image.naturalHeight) {
            try {
              // The same jacket can stand on the bank and on its own shelf.
              for (const cell of cells) {
                if (cell.url !== job.url) continue;
                const [x, y, cellW, cellH] = cell.rect;
                const scale = Math.min((cellW - 4) / image.naturalWidth, (cellH - 4) / image.naturalHeight);
                const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
                atlasContext.fillStyle = '#162c45'; atlasContext.fillRect(x, y, cellW, cellH);
                atlasContext.imageSmoothingQuality = 'high';
                atlasContext.drawImage(image, x + (cellW - w) / 2, y + (cellH - h) / 2, w, h);
                cell.loaded = true;
                pendingCells.push(cell.rect);
              }
              uploadTimer ??= setTimeout(() => {
                uploadTimer = null;
                atlasDirty = true;
                invalidate();
              }, job.index < BANK ? 68 : 140);
            } catch (_) { /* A provider that blocks CORS keeps its printed title case. */ }
          }
          finish();
        };
        // The PC's saved jackets are already sized for these shelf prints.
        // Prefer them even when online, keeping the provider URL as the
        // atlas key so duplicate cases share their print and retry path.
        const saved = window.GosterOffline?.local(job.url) || window.GosterArtwork?.cachePath?.(job.movie);
        let retried = false;
        image.onerror = () => {
          if (retried) return finish();
          // A stale copy can be replaced online. If the PC's inventory
          // arrived during a failed remote load, give that new copy a turn.
          const next = saved ? !window.GosterOffline?.active() && job.url : window.GosterOffline?.local(job.url);
          if (!next || next === (saved || job.url)) return finish();
          retried = true;
          image.src = next;
        };
        image.src = saved || job.url;
      }
    }

    // Copy a few finished covers per frame instead of the whole sheet.
    // Covers go to a small holding texture first, and the graphics card copies them onto the
    // sheet. Writing to the sheet itself holds up a whole frame, because the card
    // is still reading it. The small sizes are rebuilt now and then.
    let loader = null;
    function openLoader(gl) {
      const width = Math.max(...cells.map(cell => cell.rect[2])), height = Math.max(...cells.map(cell => cell.rect[3]));
      loader = { width, height, texture: gl.createTexture(), from: gl.createFramebuffer(), to: gl.createFramebuffer() };
      renderer.state.bindTexture(gl.TEXTURE_2D, loader.texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.SRGB8_ALPHA8, width * 8, height);
    }
    function closeLoader() {
      if (!loader) return;
      const gl = renderer.getContext();
      gl.deleteTexture(loader.texture); gl.deleteFramebuffer(loader.from); gl.deleteFramebuffer(loader.to);
      loader = null;
    }
    const cellCanvas = document.createElement('canvas');
    let smallerAt = 0, smallerDue = false;
    function uploadCells(now) {
      const batch = pendingCells.splice(0, 8);
      const stored = renderer.properties.get(atlas).__webglTexture;
      if (stored && !atlas.needsUpdate && coarsePointer.matches) {
        const gl = renderer.getContext();
        renderer.state.activeTexture(gl.TEXTURE0);
        renderer.state.bindTexture(gl.TEXTURE_2D, stored);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        for (const [x, y, w, h] of batch) {
          cellCanvas.width = w; cellCanvas.height = h;
          cellCanvas.getContext('2d', { willReadFrequently: true }).drawImage(atlas.image, x, y, w, h, 0, 0, w, h);
          gl.texSubImage2D(gl.TEXTURE_2D, 0, x, atlas.image.height - y - h, gl.RGBA, gl.UNSIGNED_BYTE, cellCanvas);
          smallerDue = true;
        }
        if (smallerDue && now - smallerAt > 900) { gl.generateMipmap(gl.TEXTURE_2D); smallerAt = now; smallerDue = false; }
      } else if (stored && !atlas.needsUpdate) {
        const gl = renderer.getContext();
        renderer.state.activeTexture(gl.TEXTURE0);
        if (batch.length) {
          if (!loader) openLoader(gl);
          renderer.state.bindTexture(gl.TEXTURE_2D, loader.texture);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
          gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
          batch.forEach(([x, y, w, h], slot) => {
            cellCanvas.width = w; cellCanvas.height = h;
            cellCanvas.getContext('2d', { willReadFrequently: true }).drawImage(atlas.image, x, y, w, h, 0, 0, w, h);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, slot * loader.width, 0, gl.RGBA, gl.UNSIGNED_BYTE, cellCanvas);
          });
          renderer.state.disable(gl.SCISSOR_TEST);
          renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, loader.from);
          gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, loader.texture, 0);
          renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, loader.to);
          gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, stored, 0);
          batch.forEach(([x, y, w, h], slot) => {
            const left = slot * loader.width, low = atlas.image.height - y - h;
            gl.blitFramebuffer(left, 0, left + w, h, x, low, x + w, low + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
          });
          renderer.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
          renderer.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
          renderer.state.bindFramebuffer(gl.FRAMEBUFFER, null);
          smallerDue = true;
        }
        if (smallerDue && now - smallerAt > (walk.on || transition ? 900 : 250)) { renderer.state.bindTexture(gl.TEXTURE_2D, stored); gl.generateMipmap(gl.TEXTURE_2D); smallerAt = now; smallerDue = false; }
      } else if (batch.length) { atlas.needsUpdate = true; pendingCells.length = 0; }
      atlasDirty = pendingCells.length > 0 || smallerDue;
      if (pendingCells.length) invalidate();
      else if (smallerDue) setTimeout(invalidate, 300);
    }

    const keyOf = (movie) => String(movie.imdbId || movie.id || movie.title + ':' + movie.year);

    function update(movies, stockFloor) {
      if (destroyed) return;
      const next = shortlist(movies);
      if (stockFloor) floor = stockFloor;
      const around = floor || { staff: next };
      shelved = around;
      const room = Object.entries(around).map(([zone, list]) => zone + ':' + list.map(keyOf).join()).join('|');
      const signature = next.map((movie) => keyOf(movie) + ':' + movie.year + ':' + movie.title + ':' + poster(movie)).join('|');
      const sameRoom = atlas && room === floorSignature, sameShelf = signature === stockSignature;
      if (sameRoom && sameShelf) return;
      if (!sameShelf && (!next.length || selectedMovies[0]?.id !== next[0].id || bank * BANK >= next.length)) bank = 0;
      floorSignature = room;
      stockSignature = signature;
      selectedMovies = next;
      if (!sameRoom) stockRoom(around);
      stockBank();
    }

    // Fill every shelf once. Turning the middle shelf afterwards repaints only
    // its own covers, so the rest of the shop stays as it is.
    function stockRoom(around) {
      const currentRevision = ++revision;
      unhighlight();
      const printed = new Map(cells.filter((cell) => cell.loaded).map((cell) => [cell.url, cell.rect]));
      const before = atlas?.image;
      disposeDynamic();

      // Desktop graphics get sharper covers for close browsing.
      const limit = renderer.capabilities.maxTextureSize, sharp = !coarsePointer.matches && limit >= 4096;
      const cellW = sharp ? 252 : coarsePointer.matches ? 180 : Math.min(252, Math.floor(limit / 72) * 6), cellH = cellW * 1.5;
      const across = sharp ? 12 : 6, atlasWidth = cellW * across;
      const smallW = sharp ? 144 : cellW / 3, smallH = smallW * 1.5, columns = atlasWidth / smallW;
      const large = BANK + FRAMES, largeH = Math.ceil(large / across) * cellH;
      const most = Math.max(1, Math.min(sharp ? 42 : 48, Math.floor((limit - largeH) / smallH))) * columns;
      const at = (i) => i < large
        ? [(i % across) * cellW, Math.floor(i / across) * cellH, cellW, cellH]
        : [((i - large) % columns) * smallW, largeH + Math.floor((i - large) / columns) * smallH, smallW, smallH];

      // Smaller graphics memory carries fewer titles, spread over all shelves.
      const everything = Object.values(around).flat(), allowed = new Set();
      const fill = window.GosterStoreStock?.fill || ((list, places) => list.slice(0, places));
      const zones = new Map();
      for (const slot of slots) {
        slot.movie = null;
        if (slot.focusIndex !== null) continue;
        if (!zones.has(slot.zone)) zones.set(slot.zone, []);
        zones.get(slot.zone).push(slot);
      }
      // The new-release wall keeps spares for films that stand in its middle.
      const needs = (zone) => (zones.get(zone)?.length || 0) + (zone === 'new' ? BANK : 0);
      const lists = Object.entries(around).filter(([zone, list]) => zone !== 'posters' && list.length)
        .map(([zone, list]) => list.length > needs(zone) ? fill(list, needs(zone)) : list);
      for (let i = 0; i < MAX_CASES * 4 && allowed.size < most; i++) {
        for (const list of lists) if (i < list.length && allowed.size < most) allowed.add(keyOf(list[(i * 7919) % list.length]));
      }
      const index = new Map();
      let wall = null;
      const cellFor = (movie) => {
        const key = keyOf(movie);
        if (!index.has(key)) {
          index.set(key, cells.length);
          cells.push({ movie, url: poster(movie), rect: at(cells.length), loaded: false });
        }
        return index.get(key);
      };
      cells = Array.from({ length: large }, (_, i) => ({ movie: null, url: '', rect: at(i), loaded: false }));
      for (const [zone, places] of zones) {
        const framed = zone === 'posters';
        let list = around[zone]?.length ? around[zone] : everything;
        if (!framed) list = list.filter((movie) => allowed.has(keyOf(movie)));
        if (zone === 'new') { wall = { places, list }; list.forEach(cellFor); }
        places.sort((a, b) => a.order - b.order);
        const row = fill(list, places.length);
        places.forEach((slot, i) => {
          const movie = row[i];
          if (!movie) return;
          slot.movie = movie;
          if (framed) {
            slot.cell = BANK + i;
            Object.assign(cells[slot.cell], { movie, url: poster(movie) });
            return;
          }
          slot.cell = cellFor(movie);
        });
      }
      for (const slot of bankSlots) slot.cell = slot.focusIndex;
      const atlasHeight = largeH + Math.max(1, Math.ceil((cells.length - large) / columns)) * smallH;
      atlas = texture(atlasWidth, atlasHeight, (ctx) => {
        atlasContext = ctx;
        ctx.fillStyle = '#183759';
        ctx.fillRect(0, 0, atlasWidth, atlasHeight);
        for (const cell of cells) {
          if (!cell.movie) continue;
          const old = printed.get(cell.url);
          if (old && before) { ctx.drawImage(before, ...old, ...cell.rect); cell.loaded = old[2] >= cell.rect[2]; }
          else drawFallback(ctx, cell.movie, ...cell.rect);
        }
      }, true);

      placements = slots.filter((slot) => slot.focusIndex !== null || slot.movie);
      if (wall) wall.places = wall.places.filter((slot) => slot.movie);
      const count = placements.length;
      const bodies = own(new THREE.InstancedMesh(tray, caseBodyMaterial, count), true);
      // Plain rental boxes wait behind each cover, as they did on the shelf.
      const copies = own(new THREE.InstancedMesh(cube, rentalMaterial, count), true);
      const plastics = ['#e9e6da', '#1c4c9c', '#e9e6da', '#23262b', '#d8d4c5'].map((color) => new THREE.Color(color));
      const positions = new Float32Array(count * 12), normals = new Float32Array(count * 12), uv = new Float32Array(count * 8), indices = [];
      const print = (slot) => {
        const [cx, cy, cw, ch] = cells[slot.cell].rect;
        const u0 = (cx + 2) / atlasWidth, u1 = (cx + cw - 2) / atlasWidth;
        const v0 = 1 - (cy + ch - 2) / atlasHeight, v1 = 1 - (cy + 2) / atlasHeight;
        uv.set([u0, v0, u1, v0, u1, v1, u0, v1], slot.placement * 8);
      };
      placements.forEach((slot, i) => {
        slot.placement = i;
        const sin = Math.sin(slot.ry), cos = Math.cos(slot.ry);
        for (let k = 0; k < 4; k++) normals.set([sin, 0, cos], i * 12 + k * 3);
        print(slot);
        indices.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
        copies.setColorAt(i, plastics[(slot.order * 7 + i) % plastics.length]);
      });
      // Put a case on its shelf, or leave the place empty.
      const put = (slot, filled) => {
        const i = slot.placement, sin = Math.sin(slot.ry), cos = Math.cos(slot.ry), size = filled ? 1 : 0;
        transform.position.set(slot.x, slot.y, slot.z);
        transform.rotation.set(0, slot.ry, 0);
        transform.scale.set(slot.w * size, slot.h * size, slot.depth * size);
        transform.updateMatrix();
        bodies.setMatrixAt(i, transform.matrix);
        const fw = slot.w * 0.4725 * size, fh = slot.h * 0.474 * size, offset = slot.depth / 2;
        [[-fw, -fh], [fw, -fh], [fw, fh], [-fw, fh]].forEach(([x, y], k) => positions.set(
          [slot.x + cos * x + sin * offset, slot.y + y, slot.z - sin * x + cos * offset], i * 12 + k * 3));
        const depth = slot.depth * 0.9, back = slot.depth / 2 + depth / 2 + 0.006, copy = slot.framed ? 0 : size;
        transform.position.set(slot.x - sin * back, slot.y - 0.004, slot.z - cos * back);
        transform.scale.set((slot.w + 0.02) * copy, slot.h * 0.975 * copy, depth * copy);
        transform.updateMatrix();
        copies.setMatrixAt(i, transform.matrix);
      };
      placements.forEach((slot) => put(slot, true));
      for (const mesh of [copies, bodies]) {
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.computeBoundingBox();
        mesh.computeBoundingSphere();
        stock.add(mesh);
      }
      const geometry = own(new THREE.BufferGeometry(), true);
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      // Print under a clear sleeve: it catches the ceiling lights.
      coverMesh = new THREE.Mesh(geometry, own(new THREE.MeshStandardMaterial({
        map: atlas, emissive: '#ffffff', emissiveMap: atlas, emissiveIntensity: 0.36, roughness: 0.27, envMapIntensity: 0.85,
      }), true));
      coverMesh.name = 'GOSTBUSTERS real movie covers';
      coverMesh.receiveShadow = true;
      stock.add(coverMesh);

      const enqueue = (i, first = false) => {
        const cell = cells[i];
        if (!cell?.movie || !cell.url || cell.loaded || cell.asked) return;
        cell.asked = true;
        imageJobs[first ? 'unshift' : 'push']({ index: i, url: cell.url, movie: cell.movie });
      };
      turnCover = (slot, movie) => {
        const cell = cells[slot.cell], url = movie ? poster(movie) : '';
        slot.movie = movie;
        Object.assign(cell, { movie, url, loaded: false, asked: false });
        put(slot, Boolean(movie));
        if (!movie) return;
        // Start from the small print on its own shelf while the large one loads.
        const small = cells.find((other) => other !== cell && other.url === url && other.loaded);
        if (small) atlasContext.drawImage(atlas.image, ...small.rect, ...cell.rect);
        else drawFallback(atlasContext, movie, ...cell.rect);
        pendingCells.push(cell.rect);
      };
      turnCover.done = () => {
        // A film in the middle of the wall does not stand beside itself as well.
        if (wall) {
          const name = (movie) => String(movie.title).toLowerCase() + movie.year;
          const middle = new Set(bankSlots.filter((slot) => slot.movie).map((slot) => name(slot.movie)));
          const rest = wall.list.filter((movie) => !middle.has(name(movie)));
          const row = fill(rest, wall.places.length);
          wall.places.forEach((slot, i) => {
            if (row[i]) { slot.movie = row[i]; slot.cell = cellFor(row[i]); print(slot); }
            put(slot, Boolean(row[i]));
          });
          geometry.getAttribute('uv').needsUpdate = true;
        }
        for (const mesh of [copies, bodies]) mesh.instanceMatrix.needsUpdate = true;
        geometry.getAttribute('position').needsUpdate = true;
        // Covers of the shelf that just left no longer need to load.
        for (let i = imageJobs.length; i--;) if (imageJobs[i].index < BANK) imageJobs.splice(i, 1);
        for (let i = BANK; i--;) enqueue(i, true);
        for (let i = BANK; i < large; i++) enqueue(i);
        atlasDirty = true;
        renderer.shadowMap.needsUpdate = true;
        nearbyCovers?.();
      };
      nearbyCovers = () => {
        // Only ask for surrounding art visible in the chosen view. Priority
        // scales with projected size, so the nearby racks fill in first.
        if (!navigator.connection?.saveData) {
          const view = views[viewIndex], probe = camera.clone();
          if (view) {
            probe.position.set(...view.position);
            probe.lookAt(...view.target);
          }
          probe.updateMatrixWorld();
          const point = new THREE.Vector3(), ranking = new Map();
          for (const slot of placements) {
            if (slot.cell < large || cells[slot.cell].asked || cells[slot.cell].loaded) continue;
            const dx = probe.position.x - slot.x, dz = probe.position.z - slot.z;
            const facing = dx * Math.sin(slot.ry) + dz * Math.cos(slot.ry);
            if (facing <= 0) continue;
            point.set(slot.x, slot.y, slot.z).project(probe);
            if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || point.z > 1 || point.z < 0) continue;
            const size = (slot.w * slot.h * facing) / Math.hypot(dx, dz) ** 3;
            ranking.set(slot.cell, Math.max(size, ranking.get(slot.cell) || 0));
          }
          [...ranking]
            .sort((a, b) => b[1] - a[1])
            .slice(0, sharp ? 150 : 48)
            .reverse()
            .forEach(([i]) => enqueue(i, true));
          // Then every other case in the room, nearest first, so none keeps its stand-in.
          if (sharp) {
            const rest = new Map();
            for (const slot of placements) {
              const cell = cells[slot.cell];
              if (cell?.movie && !cell.asked && !cell.loaded) rest.set(slot.cell, Math.min(rest.get(slot.cell) ?? 1e9, Math.hypot(probe.position.x - slot.x, probe.position.z - slot.z)));
            }
            [...rest].sort((a, b) => a[1] - b[1]).forEach(([i]) => enqueue(i));
          }
        }
        pumpImages(currentRevision);
      };
      scene.updateMatrixWorld(true);
    }

    // The 24 reachable cases in the middle of the back wall.
    function stockBank() {
      unhighlight();
      layoutShelf();
      if (!turnCover) return;
      bankSlots.forEach((slot, i) => turnCover(slot, selectedMovies[bank * BANK + i] || null));
      turnCover.done();
      invalidate();
    }

    function listen(targetNode, name, handler, options) {
      targetNode.addEventListener(name, handler, options);
      listeners.push(() => targetNode.removeEventListener(name, handler, options));
    }

    let stirred = 0;
    function invalidate() {
      stirred = performance.now();
      again();
    }
    function again() {
      if (destroyed || !compiled || !active || !contextAvailable || !inViewport || document.hidden || frame) return;
      frame = requestAnimationFrame(render);
    }

    // Hand the maps to the graphics card a few at a time, and wait for each
    // batch without holding up the page. The first frame then has nothing to do.
    async function settle() {
      const gl = renderer.getContext();
      const fence = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const limit = performance.now() + 4000;
      do await new Promise(resolve => setTimeout(resolve, 12));
      while (!destroyed && contextAvailable && fence && performance.now() < limit && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED);
      if (fence && !destroyed) gl.deleteSync(fence);
    }
    const primed = new Set();
    async function prime(inView) {
      const maps = new Set(), seen = new THREE.Frustum();
      camera.updateMatrixWorld();
      scene.updateMatrixWorld();
      seen.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      scene.traverse(object => {
        if (inView && object.frustumCulled && object.geometry && !seen.intersectsObject(object)) return;
        for (const material of [object.material].flat()) if (material) {
          for (const value of [...Object.values(material), ...Object.values(material.uniforms || {}).map(uniform => uniform.value)])
            if (value?.isTexture && !value.isRenderTargetTexture && value.image && !primed.has(value)) maps.add(value);
        }
      });
      let pixels = 0;
      for (const map of maps) {
        if (destroyed || !contextAvailable) return;
        primed.add(map);
        renderer.initTexture(map);
        pixels += (map.image.width || 0) * (map.image.height || 0);
        if (pixels > 3e6) { pixels = 0; await settle(); }
      }
      await settle();
    }

    function samplePath(path, distance) {
      let remaining = distance;
      for (let i = 1; i < path.length; i++) {
        const length = path[i - 1].distanceTo(path[i]);
        if (remaining <= length || i === path.length - 1) {
          return camera.position.lerpVectors(path[i - 1], path[i], length ? Math.min(1, remaining / length) : 1);
        }
        remaining -= length;
      }
      return camera.position.copy(path[path.length - 1]);
    }

    let opening=null;
    function endOpening(browseOnly=false) {
      if (!opening?.running) return;
      opening.stop();
      // The film can park the wagon in the spot where replay started.
      // Return to the same clear arrival as the full film, even on a skip.
      visitPlaza();
      if (browseOnly) {
        leaveWalk();
        move(1);
        return;
      }
      const river = outside?.river;
      if (river && !river.chapter && !river.trail.active && !river.ending)
        caption(['Cedar River  /  October 31, 1999', 'A ticket under the red car’s wiper. My name on it. I hadn’t parked here yet.']);
    }
    function playOpening(first) {
      if (!outside?.river || !window.GosterOpening || !window.GosterCabin || speech.open) return;
      if (first) {
        if (reducedMotion.matches || !window.GosterStoreModels?.has('car-porsche')) return;
        try {
          if (localStorage.getItem('gm-drive-1999')) return;
          localStorage.setItem('gm-drive-1999','seen');
        } catch { return; }
      }
      zoomTo(1,true);stopInput();
      if (transition) finishTransition();
      if(document.pointerLockElement===canvas) {walk.quiet=true;document.exitPointerLock();}
      opening??=window.GosterOpening.build({THREE,scene,own,texture,light:coarsePointer.matches,
        element,shell,sound,river:outside.river,listen,skip:()=>endOpening(),browse:()=>endOpening(true)});
      opening.start();
      invalidate();
    }

    function render(now) {
      frame = 0;
      if (destroyed || !active || !contextAvailable || !inViewport || document.hidden) return;
      if (transition) {
        const progress = Math.min(1, (now - transition.start) / transition.duration);
        const eased = progress * progress * (3 - 2 * progress);
        samplePath(transition.path, transition.length * eased);
        target.lerpVectors(transition.fromTarget, transition.toTarget, eased);
        camera.lookAt(target);
        if (progress === 1) { transition = null; readAngles(); }
      }
      if (opening?.running) {
        const view=opening.shoot(now,camera.aspect);
        if (view) {
          outside.clock.value=(now/1000)%3600;
          outside.river.update(now,view.position,false,sound,outsideDay);
          outside.riverHour.value=outside.river.hour;
          outside.tenants?.update(now,view.position,false,sound,outside.river.customers);
          view.visible=false;
          outside.reflect?.(renderer,view.position);
          view.visible=true;
          if (atlasDirty && atlas) uploadCells(now);
          if (finish) finish.render(scene,view); else renderer.render(scene,view);
          invalidate();
          return;
        }
        endOpening();
      }
      const walking = moveThroughDoor(now) | step(now) | swing(now) | focusZoom(now);
      const lively = liven(now) | rainfall(now);
      if (walk.on && !transition) {
        const met = speech.open ? '' : heroAt(0, 0, HERO.reach) ? 'hero' : thingAt(0, 0, 5.2);
        highlight(speech.open || met ? null : pickAt(0, 0, CASE_REACH));
        notice(met);
        syncAction();
      }
      else if (pendingPointer && !transition) {
        const pending = pendingPointer;
        pendingPointer = null;
        const met = speech.open ? '' : heroAt(...screenPoint(pending), 9) ? 'hero' : thingAt(...screenPoint(pending), 9);
        highlight(met ? null : pick(pending));
        notice(met);
      }
      if (atlasDirty && atlas) uploadCells(now);
      if (countdown) countdown.offset.x = (Math.floor(now / 1000) % 4) / 4;
      refreshDome?.(now);returnSlot?.(now);rewindDeck?.(now);
      const reflecting = outside?.reflect?.(renderer,camera.position);
      if (finish) finish.render(scene, camera, speech.open ? camera.position.distanceTo(heroSpot.set(HERO.x, 1.5, HERO.z)) : 0);
      else renderer.render(scene, camera);
      if (reflecting) again();
      if (transition || walking) { pace(now); invalidate(); }
      else {
        governor.pause();
        // Rain or somebody alive is in view: half the usual frames are plenty,
        // and after two quiet minutes the room rests.
        if (lively && (speech.open || now - stirred < 120000)) { clearTimeout(idler); idler = setTimeout(again, 30 - Math.min(14, performance.now() - now)); }
      }
    }

    // --- Somebody at the counter -------------------------------------------
    const HERO = { x: 4.2, z: 3.04, turn: -0.82, reach: 3.7 };
    const speech = { open: false, text: '', from: 0, done: true, pick: 0, node: null, letter: '', aside: 0, heard: new Set() };
    const script = window.GosterStoreHero?.talk({ films: () => shelved, river: () => outside?.river?.chapter || '',
      memory: () => outside?.river?.memory() || 'reach', ending: () => outside?.river?.ending || '',
      recommended: () => outside?.river?.recommended,
      resolveRiver: ending => outside?.river?.resolve(ending,reducedMotion.matches,sound), told: heardBefore(), remember: (list) => { try { localStorage.setItem('gm-store-stories', JSON.stringify(list)); } catch { /* He tells them again next time. */ } } });
    function heardBefore() { try { const list = JSON.parse(localStorage.getItem('gm-store-stories')); return Array.isArray(list) ? list.filter((item) => typeof item === 'string').slice(0, 20) : []; } catch { return []; } }
    let hero = null, idler = 0, heroLast = 0;
    const heroBox = new THREE.Box3(new THREE.Vector3(HERO.x - 0.36, 0.2, HERO.z - 0.36), new THREE.Vector3(HERO.x + 0.36, 1.88, HERO.z + 0.36));
    const heroSpot = new THREE.Vector3();

    function screenPoint(event) {
      const rect = canvas.getBoundingClientRect();
      return [((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1];
    }
    function heroAt(x, y, reach) {
      if (!hero || !script) return false;
      pointer.set(x, y);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      if (!raycaster.ray.intersectBox(heroBox, heroSpot)) return false;
      const far = heroSpot.distanceTo(raycaster.ray.origin);
      return far <= reach && !occluders.some((bounds) => raycaster.ray.intersectBox(bounds, hitPoint) && hitPoint.distanceTo(raycaster.ray.origin) < far - 0.02);
    }
    let noticed = '', cabinView = null;
    let chair = null;
    const chairLens=()=>Math.min(145,Math.max(83,2*Math.atan(1.36/camera.aspect)*180/Math.PI));
    function settleChair(now){
      if(!chair?.moving)return;
      const t=reducedMotion.matches?1:THREE.MathUtils.clamp((now-chair.start)/510,0,1);
      const k=t*t*(3-2*t);
      camera.position.lerpVectors(chair.entry,chair.eye,k);
      camera.quaternion.slerpQuaternions(chair.rotation,chair.aim,k);
      camera.fov=chair.lens+(chairLens()-chair.lens)*k;
      camera.updateProjectionMatrix();readAngles();
      chair.moving=t<1;
    }
    function sitDown(id){
      const seat=outside.river.screenSeat(id);
      if(!seat||chair||!walk.on||camera.position.distanceTo(seat.eye)>2.1)return;
      stopInput();zoomTo(1,true);
      const entry=camera.position.clone(),rotation=camera.quaternion.clone();
      camera.position.copy(seat.eye);camera.lookAt(seat.target);
      chair={...seat,entry,rotation,lens:camera.fov,aim:camera.quaternion.clone(),start:performance.now(),moving:true};
      settleChair(chair.start);
      heading.firstElementChild.textContent='SIDE B';
      heading.lastElementChild.textContent=seat.name+'’s chair';
      notice('stand');syncAction();invalidate();
    }
    function standUp(){
      if(!chair)return;
      // Kit may have crossed the original spot. The apron in front of
      // either chair is clear of the table, guests and both screen feet.
      const {entry,eye,rotation,lens}=chair;
      const landing=[entry,...[-.72,-.89,-1.04].map(d=>new THREE.Vector3(eye.x,eye.y+EYE-1.205,eye.z+d))]
        .find(p=>free(p.x,p.z));
      if(!landing){caption(['A moment, please','Let the aisle clear.']);return;}
      stopInput();zoomTo(1,true);
      camera.position.copy(landing);camera.quaternion.copy(rotation);
      camera.fov=lens;camera.updateProjectionMatrix();
      chair=null;walk.place='';walk.near=null;
      readAngles();notice('');syncAction();invalidate();
    }
    let transfer=null;
    const smooth=(a,b,t)=>{
      const u=THREE.MathUtils.clamp((t-a)/(b-a),0,1);
      return u*u*(3-2*u);
    };
    function seatFor(info){
      const {x,z,angle,seat,track,belt,top,ground}=info;
      const c=Math.cos(angle),s=Math.sin(angle);
      const side=Math.sign((camera.position.x-x)*s+(camera.position.z-z)*c)||-1;
      const yaw=angle-Math.PI/2;
      const local=(u,y,w)=>new THREE.Vector3(x+c*u+s*w*side,ground+y,z-s*u+c*w*side);
      const eye=local(seat+.153,Math.min(top-.115,belt+.18+(info.eyeLift||0)),track);
      const rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.378,yaw+side*.116,0,'YXZ'));
      return {info,side,local,eye,yaw,seated:rotation,position:camera.position.clone(),
        rotation:camera.quaternion.clone(),near:camera.near};
    }
    function landing(view){
      const {position:at,info,side}=view;
      const {angle,x,z}=info,s=Math.sin(angle),c=Math.cos(angle);
      const clear=(a,b)=>!outside.river?.blocked(a,b)&&!outside.river?.occupied(a,b)&&free(a,b);
      if(clear(at.x,at.z))return at;
      for(let radius=.075;radius<=3.31;radius+=.075){
        const steps=Math.ceil(radius*55)+8;
        for(let j=0;j<steps;j++){
          const a=at.x+radius*Math.cos(j*2*Math.PI/steps),b=at.z+radius*Math.sin(j*2*Math.PI/steps);
          if(((a-x)*s+(b-z)*c)*side<1.05||!clear(a,b))continue;
          return new THREE.Vector3(a,at.y,b);
        }
      }
    }
    function swingSpace(view,door){
      const {local,info}=view;
      let safe=0;
      // Test the whole arc against adjacent cars, foot traffic and the
      // forecourt. Own parking bounds include an extra shoulder allowance.
      for(let i=1;i<=14;i++){
        const arc=i*.085;
        for(let d=.08;d<=door.nose-door.tail+.14;d+=.12){
          const q=local(door.nose-d*Math.cos(arc),.8,door.depth+d*Math.sin(arc));
          if(outside.river?.occupied(q.x,q.z)||outside.river?.blocked(q.x,q.z)||
            outside.cabins.some(v=>v!==info&&Math.abs((q.x-v.x)*Math.sin(v.angle)+(q.z-v.z)*Math.cos(v.angle))<1.09&&
              Math.abs((q.x-v.x)*Math.cos(v.angle)-(q.z-v.z)*Math.sin(v.angle))<2.54))return safe;
          if(door.depth+d*Math.sin(arc)>1.45&&!free(q.x,q.z))return safe;
        }
        safe=arc;
      }
      return safe;
    }
    function passDoor(info){
      if(transfer||!walk.on||!info)return;
      const leaving=!!cabinView,view=cabinView||seatFor(info);
      const at=leaving?landing(view):view.position;
      if(!at){caption(['Door blocked','Give them a second to pass.']);return;}
      const door=info.door?.(view.side),angle=door?swingSpace(view,door):0;
      if(door&&angle<.51){caption(['Door blocked','Wait for a gap or try the other side.']);return;}
      stopInput();loosen();zoomTo(1,true);
      sound?.street?.('latch',.83,1,camera.position.x,camera.position.z);
      if(reducedMotion.matches||!door){if(leaving)stepOut();else inspectCabin(view);return;}
      const {local,side,eye,yaw}=view;
      // Step clear of the trailing edge, duck below the rail while outside,
      // then cross the sill at seat height. Reverse through the same opening.
      const outsideEye=local(door.tail-.13,1.46,door.depth+Math.min(1.01,.31+angle*.63));
      const duck=local(info.seat+.09,eye.y-info.ground-.087,door.depth+.133);
      const path=new THREE.CatmullRomCurve3([at,outsideEye,duck,leaving?camera.position.clone():eye]);
      const glance=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.49,yaw+side*1.03,-.046*side,'YXZ'));
      const inside=leaving?camera.quaternion.clone():view.seated;
      transfer={start:performance.now(),angle,view,leaving,door,path,glance,inside};
      camera.near=.032;camera.updateProjectionMatrix();notice('');invalidate();
    }
    function cancelDoor(){
      if(!transfer)return;
      const {door,view,leaving,inside}=transfer;
      door.set(0);transfer=null;
      if(leaving){
        camera.position.copy(view.eye);camera.quaternion.copy(inside);
        camera.near=.036;camera.updateProjectionMatrix();readAngles();
      }else{
        camera.position.copy(view.position);camera.quaternion.copy(view.rotation);
        camera.near=view.near;camera.updateProjectionMatrix();readAngles();
      }
    }
    function moveThroughDoor(now){
      if(!transfer)return false;
      if(!walk.on||transition||opening?.running){cancelDoor();return false;}
      const {door,start,angle,view,leaving,path,glance,inside}=transfer;
      const time=Math.max(0,(now-start)/(leaving?1550:1690));
      const u=leaving?1-time:time;
      const openness=smooth(.085,.423,u)*(1-smooth(.773,.985,u));
      door.set(openness*angle);
      const travel=(smooth(.006,.343,u)+smooth(.28,.593,u)+smooth(.525,.862,u))/3;
      path.getPoint(travel,camera.position);
      camera.quaternion.copy(view.rotation).slerp(glance,smooth(.02,.356,u)).slerp(inside,smooth(.417,.87,u));
      if(time<1)return true;
      transfer=null;door.set(0);
      if(leaving)stepOut();else inspectCabin(view);
      sound?.street?.('door',.43,1,camera.position.x,camera.position.z);
      return true;
    }
    function inspectCabin(view){
      cabinView=view;
      const {info,side}=view;
      info.accessory?.(true);
      camera.near=.036;camera.updateProjectionMatrix();
      camera.position.copy(view.eye);
      walk.yaw=view.yaw;walk.pitch=0;turn(side*.116,-.378);
      heading.firstElementChild.textContent=info.title;
      heading.lastElementChild.textContent=side<0?'Driver’s seat':'Passenger seat';
      notice('step-out');syncAction();invalidate();
    }
    function stepOut(){
      if(!cabinView)return;
      stopInput();zoomTo(1,true);
      const at=landing(cabinView);
      if(!at){
        inspectCabin(cabinView);
        caption(['Door blocked','Give them a second to pass.']);return;
      }
      cabinView.info.accessory?.(false);
      camera.near=cabinView.near;camera.updateProjectionMatrix();
      camera.position.copy(at);camera.quaternion.copy(cabinView.rotation);
      cabinView=null;walk.place='';walk.near=null;
      readAngles();notice('');syncAction();invalidate();
    }
    const invites = { ...window.GosterCedarRiver?.prompts, hero: 'Talk to ' + window.GosterStoreHero?.NAME, set: 'Turn up the news' };
    function notice(value) {
      if (value === noticed && !['car','record','tower','soda','press','espresso','laundry','projector'].includes(value)) return;
      noticed = value;
      if (value) {
        const world=outside?.river;
        const message = world?.prompt?.(value) || (value==='step-out' ? 'Step outside' :
          value.startsWith('cabin-') ? 'Look inside  /  '+outside.cabins[Number(value.slice(6))].title :
          value==='soda' && world?.drink ? 'Select '+world.drink+'  /  $1.00' :
          value==='record' && world?.recommended ? 'Pick up '+world.recommended.title :
          value==='car' && world?.read ? 'Rewind the first night' :
          value==='car' && world?.ending ? 'Collect Gost’s staff pick' :
          value==='tower' && world?.trail.active ? 'Read the next clue' : outside?.tenants?.prompts[value] || invites[value]);
        if (message!==tooltip.textContent)tooltip.textContent=message;
        tooltip.hidden = false; canvas.style.cursor = 'pointer'; }
      tooltip.classList.toggle('is-person', Boolean(value));
      if (!value && !highlighted) { tooltip.hidden = true; canvas.style.cursor = ''; }
    }

    // His recorded voice, one clip after another. Without the files the line is only read.
    let voice = null;
    function voiced(text, movie) {
      voice?.stop(); voice = null;
      const actor = window.GosterStoreHero, store = window.GosterStoreModels;
      if (!sound?.on || !navigator.userActivation?.hasBeenActive || !actor) return;
      const available = parts => parts.length && parts.every(({ name }) => store?.has(name + '.ogg'));
      let parts = actor.recordings(text, movie);
      const legacy = !available(parts);
      if (legacy) {
        // Older installs can still play the lines they have, sentence by sentence.
        parts = actor.clips(text, movie).map(words => ({ name: actor.clip(words) }));
        if (!available(parts)) return;
      }
      const list = parts.map(({ name }) => {
        const item = new Audio('/lot/' + name + '.ogg');
        item.preload = 'auto';
        item.volume = 0.9;
        // The new dialogue and film titles share a voice and native rate.
        if (legacy) { item.preservesPitch = false; item.playbackRate = 0.94; }
        return item;
      });
      const mine = voice = {
        stop() {
          for (const item of list) { item.onended = null; item.onerror = null; item.pause(); }
          if (voice === mine) { voice = null; sound?.soften(false); }
        },
      };
      sound.soften(true);
      function next(i) {
        if (voice !== mine) return;
        if (i >= list.length) {
          mine.stop();
          finishLine();
          return;
        }
        const item = list[i];
        // Don't run the lips past the title during a pause between two takes.
        const offset = i ? movie?.title.length || 0 : 0;
        const limit = parts[i].title ? movie.title.length : text.length;
        const started = performance.now();
        if (!legacy) mine.position = () => {
          if (!Number.isFinite(item.duration) || !item.duration) return null;
          if (performance.now() - started > 2500 + 1000 * item.duration / item.playbackRate) return null;
          return Math.min(limit - 1, offset + Math.floor((limit - offset) * item.currentTime / item.duration));
        };
        item.onended = () => next(i + 1);
        item.onerror = () => mine.stop();
        item.play().catch(() => mine.stop());
      }
      // Missing metadata must never block the subtitles or the choices.
      const times = list.map(item => new Promise(resolve => {
        const ready = () => resolve(item.duration / item.playbackRate);
        if (item.duration) ready();
        else { item.onloadedmetadata = ready; item.onerror = () => resolve(0); }
      }));
      Promise.race([Promise.all(times), new Promise(done => setTimeout(done, 500))]).then(durations => {
        if (voice !== mine) return;
        const total = durations?.reduce((a, b) => a + b, 0);
        if (Number.isFinite(total) && total > 0.2 && !speech.done) {
          speech.rate = text.length / total;
          speech.from = performance.now();
          hero?.gesture(speech.pose, speech.from / 1000, Math.max(1.8, total + 0.4));
        }
        next(0);
      });
    }
    function say(text, pose, ask = [], movie = null) {
      clearTimeout(speech.ends);
      Object.assign(speech, { text, ask, from: performance.now(), done: false, pick: 0, letter: '', shown: -1, rate: 0, pose });
      talkText.textContent = '';
      talkHeard.textContent = text;
      shopLink.hidden = true;
      talkBox.scrollTop = 0;
      talkList.replaceChildren();
      talkBox.hidden = false;
      hero?.gesture(pose, speech.from / 1000, Math.max(1.8, text.length / 24 + 0.5));
      voiced(text, movie);
      if (reducedMotion.matches || !hero) finishLine();
      invalidate();
    }
    function finishLine() {
      if (speech.done) return;
      speech.done = true;
      speech.letter = '';
      talkText.textContent = speech.text;
      if (speech.open && speech.node?.shop) {
        if (!shopCode.hasAttribute('src')) shopCode.src = '/api/store-shop-qr';
        shopLink.hidden = false;
      }
      talkList.replaceChildren(...speech.ask.map(([label, next], i) => {
        const button = element('button', 'store-talk-choice');
        button.type = 'button';
        button.append(element('kbd', '', String(i + 1)), label);
        button.addEventListener('click', () => answer(i));
        button.addEventListener('pointerenter', () => point(i));
        return button;
      }));
      point(0);
      if (!speech.open || speech.node?.close) speech.ends = setTimeout(() => endTalk(), speech.open ? 1500 : 2600);
    }
    function point(i) {
      const count = talkList.children.length;
      if (!count) return;
      speech.pick = (i + count) % count;
      [...talkList.children].forEach((button, k) => button.classList.toggle('is-chosen', k === speech.pick));
    }
    function speak(key) {
      speech.node = script.go(key);
      say(speech.node.text, speech.node.pose, speech.node.ask, speech.node.movie);
    }
    function startTalk() {
      if (!script || speech.open || !hero) return;
      zoomTo(1, true);
      stopInput();
      speech.open = true;
      notice('');
      highlight(null);
      // The mouse comes free, so an answer can be pointed at and clicked.
      if (walk.locked || document.pointerLockElement === canvas) {
        walk.quiet = true;
        document.exitPointerLock();
      }
      talkBox.classList.remove('is-aside');
      shell.classList.add('is-talking');
      talkLeave.lastElementChild.textContent = walk.source === 'sense' ? '○' : walk.source === 'pad' ? 'B' : 'Esc';
      speech.began = performance.now();
      speak('hello');
    }
    function endTalk(resume = true) {
      clearTimeout(speech.ends);
      if (speech.node && !speech.node.close) voice?.stop();
      const spoken = speech.open;
      Object.assign(speech, { open: false, done: true, letter: '', node: null });
      shopLink.hidden = true;
      talkBox.hidden = true;
      shell.classList.remove('is-talking');
      // Back to looking around with the mouse.
      if (spoken && resume && walk.on && walk.quiet) lockPointer();
      invalidate();
    }
    function answer(i = speech.pick) {
      if (!speech.open) return;
      if (!speech.done) { finishLine(); invalidate(); return; }
      const choice = speech.ask[i];
      if (!choice) { if (speech.node?.close) endTalk(); return; }
      sound?.knockOn?.();
      if (story[choice[1]]) { const act = story[choice[1]]; endTalk(); act(); }
      else if (choice[1] === 'show') { const movie = speech.node.movie; endTalk(false); pickUp({ movie }); }
      else speak(choice[1]);
    }
    // --- The sets and the front door -----------------------------------------
    // Any set can be turned up for the local news.
    const SETS = [[0, 2.79, 2.32], [0, 2.79, 1.66], [-6.85, 2.79, 5.3]].map(([x, y, z]) => new THREE.Box3(new THREE.Vector3(x - 0.44, y - 0.36, z - 0.4), new THREE.Vector3(x + 0.44, y + 0.34, z + 0.4)));
    const story = {
      async news() {
        if (!window.GosterStoreNews || story.playing) return;
        story.playing = true;
        sense?.sync();
        zoomTo(1, true);
        stopInput();
        walk.quiet ||= walk.locked;
        if (document.pointerLockElement === canvas) document.exitPointerLock();
        sound?.soften(true);
        const seen = await window.GosterStoreNews.play({ sound: sound ? sound.on : true });
        story.playing = false;
        if (destroyed) return;
        sense?.sync();
        sound?.soften(false);
        if (seen && walk.on && walk.quiet) lockPointer();
      },
    };
    // The doors swing while somebody is near them, on either side.
    let doorLast = 0, doorWide = false, doorAway = false;
    function swing(now) {
      const dt = Math.min(0.05, (now - doorLast) / 1000); doorLast = now;
      if (!doors) return false;
      const { x, z } = camera.position, near = (walk.on || walk.paused) && Math.abs(x) < 2.1 && z > 6 && z < 10.6, want = near ? 1.45 : 0;
      // Coming in has its own bell, so this one waits until somebody has been further in.
      if (near && walk.on && !doorWide && doorAway) sound?.door();
      if (walk.on && !near) doorAway = true;
      doorWide = near;
      const left = want - doors.wide;
      if (Math.abs(left) < 0.004) { if (left) doors.wide = want; return false; }
      doors.wide = reducedMotion.matches ? want : doors.wide + left * (1 - Math.exp(-dt * 4.5));
      return true;
    }
    const offFloor=(x,z)=>z>8.3||Math.abs(x)>7.95||z< -7.97;
    const inMarket=(x,z)=>x>31.64 && x<42.48 && z> -1.46 && z<8.47;
    const inWash=(x,z)=>x>10.10&&x<25.90&&z< -15.63&&z> -24.72;
    function thingAt(x, y, reach) {
      if(transfer)return '';
      if(chair)return walk.on?'stand':'';
      if(cabinView)return walk.on?'step-out':'';
      pointer.set(x, y);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      // Browsing may open cases, the news or Gost, never spend a hidden clue.
      if (!walk.on && offFloor(camera.position.x,camera.position.z)) return '';
      if (camera.position.z>=27.4 && outside?.tenants?.current) return outside.river?.hit(raycaster.ray,2.48) || outside.tenants.hit(raycaster.ray,reach);
      if (offFloor(camera.position.x,camera.position.z) && outside?.river?.hit) {
        const windowTarget=walk.on && outside.windowAt?.(raycaster.ray);
        return windowTarget || outside.river.hit(raycaster.ray, Math.min(reach,3.7));
      }
      const fixture=walk.on && outside?.river?.hit?.(raycaster.ray,Math.min(3.7,reach));
      if (fixture) return fixture;
      if (!window.GosterStoreNews) return '';
      return SETS.some((set) => raycaster.ray.intersectBox(set, heroSpot) && heroSpot.distanceTo(raycaster.ray.origin) < reach) ? 'set' : '';
    }
    function use(thing = noticed) {
      if (!walk.on && thing!=='set' && thing!=='hero') return;
      if(transfer)return;
      if(chair)return standUp();
      if(thing==='seat0'||thing==='seat1')return sitDown(thing);
      if(thing==='step-out')return passDoor(cabinView?.info);
      if(thing?.startsWith('cabin-'))return passDoor(outside.cabins[Number(thing.slice(6))]);
      if (thing === 'hero') startTalk();
      else if (thing === 'set') story.news();
      else if (thing && outside?.river?.act) {
        zoomTo(1, true);
        if (thing==='record' && outside.river.recommended && !outside.river.trail.active) {
          pickUp({movie:outside.river.recommended});return;
        }
        if (thing==='tapes')rewindDeck?.(performance.now(),true);
        if (thing==='slot')returnSlot?.(performance.now(),true);
        if (thing==='espresso')outside.cafe?.ring?.(outside.river.hour);
        if (thing==='steam') outside.cafe?.steam();
        if (thing==='car' && outside.river.read) outside.tenants?.rewind();
        if(thing==='register')terminal?.(performance.now(),thing);
        const response=outside.tenants?.inspect(thing,sound,reducedMotion.matches) || outside.river.act(thing, reducedMotion.matches, sound, shelved);
        if (thing==='record' && outside.river.recommended && response[0]==='Side B') {
          pickUp({movie:outside.river.recommended});return;
        }
        // Save the evidence at the call, before the player can change the clock.
        if (thing==='phone' && outside.river.chapter==='call') outside.river.develop(renderer,outsideDay);
        const print=thing==='photo' ? outside.river.develop(renderer,outsideDay) : null;
        caption(response,print);
        invalidate();
      }
    }
    // A short remark from the counter. It never interrupts and asks nothing.
    function remark(place) {
      if (opening?.running || !hero || speech.open || zoom.target > 1 || !talkBox.hidden || speech.heard.has(place) || document.querySelector('dialog[open]')) return;
      const text = script?.aside(place);
      if (!text) return;
      speech.heard.add(place);
      talkBox.classList.add('is-aside');
      say(text, place === 'enter' ? 'wave' : 'point');
    }

    // Move him on, and say whether he needs more frames.
    function liven(now) {
      if (!hero) return false;
      const dt = Math.min(0.1, Math.max(0.001, (now - heroLast) / 1000));
      heroLast = now;
      if (!speech.done) {
        const count = voice?.position?.() ?? Math.floor((performance.now() - speech.from) / 1000 * (speech.rate || 27));
        if (count >= speech.text.length) finishLine();
        else if (count !== speech.shown) {
          speech.shown = count;
          talkText.textContent = speech.text.slice(0, count + 1);
          const letter = speech.text[count];
          if (/[aeiouy]/i.test(letter) && !/[aeiouy]/i.test(speech.letter || ' ') && !speech.rate) sound?.murmur?.(letter, speech.open ? 1 : 0.5);
          speech.letter = letter;
        }
      }
      const far = Math.hypot(camera.position.x - HERO.x, camera.position.z - HERO.z);
      if (speech.open && walk.on && far > 4.9) endTalk();
      const talking = !speech.done;
      hero.update(now / 1000, dt, { viewer: camera.position, engaged: speech.open, text:speech.text, cursor:speech.shown, letter: talking ? speech.letter || ' ' : '', still: reducedMotion.matches });
      if (talking) return true;
      if (reducedMotion.matches || far > 9) return false;
      heroSpot.set(HERO.x, 1.3, HERO.z).project(camera);
      return heroSpot.z < 1 && Math.abs(heroSpot.x) < 1.25 && Math.abs(heroSpot.y) < 1.6;
    }

    // Rain keeps falling while the windows are in view.
    const view = new THREE.Frustum(), lens = new THREE.Matrix4(), glance = new THREE.Vector3();
    function rainfall(now) {
      if (!outside) return false;
      const patio = walk.on && offFloor(camera.position.x,camera.position.z) && Boolean(outside.river?.update);
      if (almanac.hidden === patio) {
        almanac.hidden = !patio;
        shell.classList.toggle('is-riverside',patio);
        if (!patio) streetNote.hidden = true;
      }
      sound?.place(camera.position.x,camera.position.z,walk.on ? walk.yaw : camera.rotation.y,Boolean(cabinView));
      // Rebuild the private negative from the world when a resumed visitor
      // approaches the screen. The following update restores all live poses.
      if(patio && outside.river.needsPrint && Math.hypot(camera.position.x-22.4,camera.position.z-10.75)<11)
        outside.river.develop(renderer,outsideDay);
      const stamp = outside.river?.update?.(now, camera.position, reducedMotion.matches, sound, outsideDay);
      const clockText=outside.tenants?.current || (outside.cafe?.inside(camera.position.x,camera.position.z)?'Espresso hut':
        inMarket(camera.position.x,camera.position.z)?'Food Mart':inWash(camera.position.x,camera.position.z)?'Brown Bear':stamp);
      if (patio && clockText !== timeLabel.textContent) timeLabel.textContent = clockText;
      if (outside.river && outside.riverHour) {
        outside.riverHour.value=outside.river.hour;
        outside.tenants?.update(now,camera.position,reducedMotion.matches,sound,outside.river.customers);
        outside.cafe?.update(now,reducedMotion.matches);
        outside.market?.update(now,camera.position,reducedMotion.matches,sound,outside.river.checkout);
        syncTime?.(outside.river.hour);
        terminal?.(now);
      }
      if (outside.glassRain && outside.river) outside.glassRain.opacity = .14+.86*outside.river.wet;
      outside.clock.value = reducedMotion.matches ? 3 : (now / 1000) % 3600;
      // Keep encounters and the clock available without requiring camera motion.
      if (reducedMotion.matches) return patio;
      if (patio) return true;
      camera.getWorldDirection(glance);
      // From among the shelves the windows are in front only when facing them.
      if (glance.z < -0.35 && (glance.x < 0.5 || camera.position.z < 2)) return false;
      view.setFromProjectionMatrix(lens.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      return view.intersectsSphere(outside.sky);
    }

    // Expensive changes happen on Apply or a sustained frame-time change.
    // Only Auto is allowed to lower a device's selected resolution.
    let quality = 0, mirrorSize = 256;
    function refreshGraphics() {
      if (destroyed) return;
      const detail = plan();
      choice.step = quality = governor.step;
      mirrorSize = detail.reflections;
      const samples = Math.min(renderer.capabilities.maxSamples, detail.samples);
      if (!finish || finish.samples !== samples) {
        finish?.dispose();
        finish = window.GosterStoreFinish?.create(THREE, renderer, samples) || null;
      }
      finish?.lighting(detail.light);
      renderer.toneMappingExposure = detail.exposure / 100;
      if (keyLight) {
        const size = Math.min(detail.shadow, renderer.capabilities.maxTextureSize);
        const shadow = keyLight.shadow;
        if (shadow.mapSize.x !== size) {
          shadow.map?.dispose(); shadow.map = null;
          shadow.mapSize.set(size,size);
          renderer.shadowMap.needsUpdate = true;
        }
      }
      const limit = Math.min(detail.filter, renderer.capabilities.getMaxAnisotropy() || 1);
      if (limit !== filterLevel) {
        filterLevel = limit;
        // Avoid forcing re-uploads on unmodified atlases or dynamic screens.
        const adjust = map => {
          if (map?.isTexture && map.generateMipmaps && !map.isRenderTargetTexture &&
              !dynamicResources.has(map) && map.anisotropy !== limit) {
            map.anisotropy = limit;
            map.needsUpdate = true;
          }
        };
        for (const res of resources) adjust(res);
        scene.traverse(obj => {
          const m = obj.material;
          if (m) { adjust(m.map); adjust(m.normalMap); adjust(m.roughnessMap); }
        });
      }
      outside?.graphics?.(detail);
      resize();
      invalidate();
    }
    function pace(now) {
      if (choice.value.preset === 'Auto' && governor.tick(now)) refreshGraphics();
    }

    // --- Walking -----------------------------------------------------------
    // Eye-level movement through the real aisles. Fixtures are rectangles on
    // the floor, and the walker slides along them.
    const walk = { on: false, yaw: 0, pitch: 0, nudge: 0, vx: 0, vz: 0, stride: 0, last: 0, locked: false, quiet: false, place: '', near: null };
    const keys = new Set();
    const pad = { x: 0, y: 0, turn: 0, tilt: 0 };
    // Keep the one-hand input independent of the ordinary two-stick poller.
    const hand = { x: 0, y: 0, hurry: false, zoom: false };
    const thumb = { id: null, x: 0, y: 0 };
    const aim = { id: null, x: 0, y: 0 };
    let lastTap = null;
    let pinch = null;
    const zoom = { target: 1, start: 1, from: 0, trigger: false, wheel: 0 };
    const EYE = 1.62, REACH = 0.24, CASE_REACH = 3.4;
    const blocks = [
      ...[-5.1, -2.05, 2.05, 5.1].map((x) => [x - 0.57, x + 0.57, -4.6, 2.1]),
      [2.9, 7.1, 3.6, 4.95], [2.38, 3.0, 3.02, 3.95], [3.95, 4.45, 2.85, 3.6],
      [-4.27, -3.13, 3.9, 4.8], [-6.92, -5.996, 2.782, 3.426],
      ...(window.GosterStoreProps?.blocks || []),
      [-1.19, -1.05, 6.68, 7.32], [1.05, 1.19, 6.68, 7.32], [-2.6, -2.1, 7.0, 7.6],
    ].map(([a, b, c, d]) => [a - REACH, b + REACH, c - REACH, d + REACH]);
    // Keep a continuous path between the automatic doors and the service lane.
    const parkedCars = window.GosterStorePlaza?.blocks || [];
    const doorway=window.GosterStoreDoors;
    function outdoors(x,z) {
      if (outside?.river?.atScreen?.(x,z)) return false;
      if (x>=19.45 && x<42.79 && z> -1.67 && z<14.05 && (x<31.32||z<8.72))
        return Boolean(outside?.market?.allows(x,z));
      const kiosk=outside?.cafe?.allows(x,z);
      if (kiosk!=null) return kiosk;
      if (z>24 && outside?.river?.occupied(x,z,camera.position)) return false;
      if (z>=27.10 && z<45.69 && x> -16.25 && x<22.25) return Boolean(outside?.tenants?.allows(x,z));
      if (z>7.4 && z<=8.38 && Math.abs(x)<.62) return true;
      if (doorway&&!doorway.entryClear(x,z))return false;
      const path=window.GosterCedarRiver?.bounds(x,z) ?? (z>8.38 && z<18 && x>-5.6 && x<5.5);
      return path && !outside?.river?.blocked?.(x,z) && !parkedCars.some(([a,b,c,d])=>x>a && x<b && z>c && z<d);
    }
    const free = (x, z) => !outside?.river?.atStaff?.(x,z) &&
      (Math.abs(x) < (z < 4.3 ? 6.78 : 7.4) && z > -6.78 && z < 7.72 &&
      !blocks.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) || outdoors(x, z));

    function readAngles() {
      const look = new THREE.Vector3();
      camera.getWorldDirection(look);
      walk.yaw = Math.atan2(-look.x, -look.z);
      // A pickup faces exactly along the atan2 seam. Keep the angle on the
      // same turn as the seat before applying the window and headrest limits.
      if (cabinView) walk.yaw += Math.round((cabinView.yaw - walk.yaw) / (2 * Math.PI)) * 2 * Math.PI;
      walk.pitch = Math.asin(THREE.MathUtils.clamp(look.y, -1, 1));
    }

    function turn(yaw, pitch) {
      if(transfer||chair?.moving)return;
      walk.yaw += yaw;
      walk.pitch = THREE.MathUtils.clamp(walk.pitch + pitch, -1.15, 1.05);
      if(cabinView){
        const limit=cabinView.side<0?1.87:1.12;
        walk.yaw=THREE.MathUtils.clamp(walk.yaw,cabinView.yaw-limit,cabinView.yaw+2.99-limit);
        walk.pitch=THREE.MathUtils.clamp(walk.pitch,-.94,.21);
      }
      camera.rotation.set(walk.pitch, walk.yaw, 0, 'YXZ');
    }

    // Leave a fixed viewpoint without leaving the spot.
    function loosen() {
      if (transition) finishTransition();
      readAngles();
      if (viewIndex < 0) return;
      viewIndex = -1;
      viewButtons.forEach((button) => button.setAttribute('aria-pressed', 'false'));
      layoutShelf();
    }

    function hints() {
      shell.classList.toggle('touch-walk', walk.source === 'touch');
      shell.classList.toggle('swap-sticks', Boolean(preferences.swap));
      const input = walk.source === 'sense'
        ? [['Sense R', 'Aim'], ['Stick', 'Walk'], ['Hold stick + ↑↓', 'Strafe'], ['R2', 'Use'], ['Grip', 'Zoom'], ['×', 'Level'], ['Stick click', 'Controls'], ['○', 'Back']]
        : walk.source === 'pad'
        ? [['Left stick', 'Walk'], ['Right stick', 'Look'], ['A', 'Use'], ['RT', 'Hurry'], ['LT', 'Zoom'], ['Y', 'Controls'], ['B', 'Pause']]
        : walk.source === 'touch'
          ? [['Drag', 'Look'], ['Tap', 'Use'], ['Past ring', 'Hurry']]
          : [['W A S D', 'Walk'], ['Mouse', 'Look'], ['Click / E', 'Use'], ['Shift', 'Hurry'], ['Z', 'Zoom'], ['H', 'Controls'], ['Esc', 'Pause']];
      hint.replaceChildren(...input.map(([key, action]) => {
        const item = element('span');
        item.append(element('kbd', '', key), action);
        return item;
      }));
    }

    function source(mode) {
      if (mode === walk.source) return;
      walk.source = mode;
      hints();
      if (mode !== 'keys' && document.pointerLockElement === canvas) {
        walk.quiet = true;
        document.exitPointerLock();
      }
      if (mode !== 'touch') { resetStick(thumb, knob); resetStick(aim, lookHandle); }
    }

    // Change the optical field of view, keeping position, collision and
    // projection-based picking intact. Ease in log space for even magnification.
    function zoomTo(value, instant = false) {
      const target = THREE.MathUtils.clamp(value, 1, 6);
      if (target > 1 && (!walk.on || speech.open || story.playing || transition || document.querySelector('dialog[open]'))) return;
      if (target === zoom.target && (!instant || camera.zoom === target)) return;
      if (target > 1 && zoom.target === 1) {
        resetStick(thumb, knob);
        resetStick(aim, lookHandle);
        lastTap = null;
      }
      zoom.start = camera.zoom;
      zoom.target = target;
      zoom.from = performance.now();
      selection.visible = Boolean(highlighted && target === 1);
      shell.classList.toggle('is-inspecting', target > 1);
      zoomLabel.textContent = Number(target.toFixed(1)) + '×';
      zoomIn.disabled = target >= 6;
      zoomDone.textContent = walk.source === 'sense' ? 'Release grip' : walk.source === 'pad' ? 'B · Exit' : walk.locked ? 'Z · Exit' : 'Exit zoom';
      if (instant || reducedMotion.matches) focusZoom(zoom.from + 200);
      invalidate();
    }

    function zoomBy(delta) { zoomTo(Math.round((zoom.target + delta) * 10) / 10); }

    function focusZoom(now) {
      if (camera.zoom === zoom.target) return false;
      const t = reducedMotion.matches ? 1 : THREE.MathUtils.clamp((now - zoom.from) / 180, 0, 1);
      camera.zoom = t >= 1 ? zoom.target : zoom.start * (zoom.target / zoom.start) ** (t * t * (3 - 2 * t));
      camera.updateProjectionMatrix();
      return t < 1;
    }

    function configure() {
      if (!walk.on || speech.open || !options.configureWalk || document.querySelector('dialog[open]')) return;
      zoomTo(1, true);
      stopInput();
      if (document.pointerLockElement === canvas) { walk.quiet = true; document.exitPointerLock(); }
      options.configureWalk(walk.source, (spot) => {
        if (!walk.on || destroyed) return;
        hints();
        if (spot) visit(spot);
        if (walk.quiet && !opening?.running) lockPointer();
        invalidate();
      });
    }

    function visitPlaza() {
      cancelDoor();
      if(chair)standUp();
      if(cabinView)stepOut();
      loosen();
      camera.position.set(4.05, EYE-.108, 16.75);
      camera.lookAt(0,2.05,8);
      readAngles();
      walk.place = '';
      walk.near = null;
      const arc=outside?.river?.trail;
      if (arc?.active && !outside.river.ending) caption([arc.chapter+' / '+arc.title,outside.river.hint()]);
      else if (outside?.river?.ending && !outside.river.read) caption(['One last stop','The ticket under the wiper has changed.']);
      invalidate();
    }

    function visit(number) {
      cancelDoor();
      if(chair)standUp();
      if(cabinView)stepOut();
      zoomTo(1, true);
      stopInput();
      if (number === 6) playOpening(false);
      else if (number === 5) visitPlaza();
      else move(walk.spot = number - 1);
    }

    function face(around = false) {
      if (transition) finishTransition();
      turn(around ? Math.PI : 0, -walk.pitch);
      invalidate();
    }

    function syncAction() {
      const target = highlighted || noticed;
      if (target === walk.target) return;
      walk.target = target;
      const label = highlighted ? 'Pick up' : noticed === 'stand' ? 'Stand' : /^seat[01]$/.test(noticed) ? 'Sit' : noticed === 'hero' ? 'Talk' : noticed === 'set' ? 'Watch' : noticed ? 'Use' : 'Look';
      sight.classList.toggle('has-target', Boolean(target));
      look.classList.toggle('has-target', Boolean(target));
      look.setAttribute('aria-label', target ? label + ' · ' + tooltip.textContent : 'Look around. Drag to turn or tap to level the view.');
      lookHandle.textContent = label;
    }

    function lockPointer() {
      if (coarsePointer.matches || walk.source !== 'keys' || !canvas.requestPointerLock || document.querySelector('dialog[open]')) return;
      try { canvas.requestPointerLock()?.catch?.(() => {}); } catch (_) { /* Dragging still turns the view. */ }
    }

    // Coming into the store means walking in, unless somebody is already typing
    // or reading a card.
    function arrive() {
      if (arrived || !compiled) return;
      arrived = true;
      if (document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea,select')) return;
      explore.focus({ preventScroll: true });
      enterWalk(false);
      playOpening(true);
    }

    function enterWalk(pointerUsed) {
      if (walk.on || destroyed || !contextAvailable) return;
      loosen();
      walk.on = true;
      walk.paused = false;
      shell.classList.remove('is-paused');
      walk.source = window.gmPadActive?.() && !pointerUsed ? 'pad' : coarsePointer.matches ? 'touch' : 'keys';
      walk.vx = walk.vz = walk.last = 0;
      if (!cabinView && !free(camera.position.x, camera.position.z)) {
        // Step back from the shelf to the closest clear floor.
        let best = null;
        for (let r = 0.1; r < 2.4 && !best; r += 0.1) for (let a = 0; a < 6.28 && !best; a += 0.39) {
          const x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r;
          if (free(x, z)) best = [x, z];
        }
        if (best) { camera.position.x = best[0]; camera.position.z = best[1]; }
      }
      hints();
      shell.classList.add('is-walking');
      document.body.classList.add('store-walking');
      sense?.sync();
      stage.scrollIntoView({ block: 'start', behavior: 'instant' });
      lockPointer();
      status.textContent = 'Walking around the store. Use Pause to browse the shelves.';
      invalidate();
    }

    function leaveWalk() {
      cancelDoor();
      if(chair)standUp();
      if (!walk.on) return;
      opening?.stop();
      zoomTo(1, true);
      endTalk(false);
      walk.on = walk.locked = walk.quiet = false;
      sense?.sync();
      walk.paused = active && !destroyed;
      shell.classList.toggle('is-paused', walk.paused);
      stopInput();
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      shell.classList.remove('is-walking');
      document.body.classList.remove('store-walking');
      layoutShelf();
      unhighlight();
      notice('');
      syncAction();
      if (active) explore.focus({ preventScroll: true });
      status.textContent = 'Paused. Press W or click the floor to keep walking.';
    }

    function choose(movie) {
      sound?.lift();
      sound?.soften(true);
      options.onSelect?.(movie);
    }

    function pickUp(hit = highlighted) {
      if (!hit) { use(); return; }
      zoomTo(1, true);
      stopInput();
      walk.quiet ||= walk.locked;
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      choose(hit.movie);
    }

    const placeAt = (x, z) => outside?.cafe?.inside(x,z)?['ESPRESSO','Drive-through']:inWash(x,z)?['BROWN BEAR','Self service wash']:inMarket(x,z)?['CHEVRON','Food Mart']:x>19.45&&z<14.05&&z> -1.8&&x<31.64?['CHEVRON','Self service']:z>=27.4 && outside?.tenants?.current ? [outside.tenants.current, 'Cedar River Plaza'] : z>45.45||z< -7.97||Math.abs(x)>7.95&&z<8.3 ? ['DELIVERIES','Cedar River Plaza'] : z > 8.3 ? ['THE CAR PARK', 'Cedar River Plaza'] : z < -4.6 ? ['THE BACK WALL', 'New releases']
      : z < 2.1 ? (Math.abs(x) < 1.6 ? ['CENTER AISLE', 'Comedy & family'] : x < -5.1 ? ['LEFT WALL', 'Drama & the ’90s']
        : x > 5.1 ? ['RIGHT WALL', 'Horror & the 2000s'] : x < 0 ? ['AISLE 1', 'Action, sci-fi & fantasy'] : ['AISLE 2', 'Crime & suspense'])
        : x > 2 ? ['CHECKOUT', 'Be kind. Rewind.'] : x < -2.6 ? ['BARGAINS', 'Ex-rental, 3 for $10'] : ['THE FRONT', 'Inside GOSTBUSTERS.'];

    function step(now) {
      if (!walk.on || transition || transfer) { walk.last = now; return false; }
      if(chair?.moving){settleChair(now);walk.last=now;return true;}
      const dt = Math.min(0.05, Math.max(0, (now - (walk.last || now)) / 1000));
      walk.last = now;
      const held = (...names) => names.some((name) => keys.has(name));
      const ahead = Number(held('KeyW', 'ArrowUp')) - Number(held('KeyS', 'ArrowDown')) - pad.y - thumb.y + hand.y;
      const side = Number(held('KeyD')) - Number(held('KeyA')) + pad.x + thumb.x + hand.x;
      // A quick press makes one small, repeatable turn even when keydown and
      // keyup land between rendered frames. Holding the key accelerates into
      // a continuous pan. Mouse, stick and swipe remain fully analogue.
      const arrow = Number(held('ArrowLeft')) - Number(held('ArrowRight'));
      const nudge = THREE.MathUtils.clamp(walk.nudge, -dt, dt);
      walk.nudge -= nudge;
      const spin = (walk.nudge || nudge ? 0 : arrow) - pad.turn - aim.x;
      const tilt = Number(held('PageUp')) - Number(held('PageDown')) - pad.tilt - aim.y;
      if (spin || tilt || nudge) {
        const rate = preferences.speed / camera.zoom;
        turn((spin * dt * 2.1 + nudge * THREE.MathUtils.degToRad(40)) * rate, tilt * dt * rate * (preferences.invert ? -1.5 : 1.5));
      }
      if(cabinView||chair)return Boolean(spin || tilt || arrow || walk.nudge);
      const hurry = held('ShiftLeft', 'ShiftRight') || pad.hurry || thumb.hurry || hand.hurry;
      const speed = (zoom.target > 1 ? .66 : hurry ? 3.5 : 2.1) / Math.max(1, Math.hypot(ahead, side));
      const sin = Math.sin(walk.yaw), cos = Math.cos(walk.yaw), ease = 1 - Math.exp(-dt * 9);
      walk.vx += ((side * cos - ahead * sin) * speed - walk.vx) * ease;
      walk.vz += ((-side * sin - ahead * cos) * speed - walk.vz) * ease;
      const startX=camera.position.x,startZ=camera.position.z;
      if(doorway)doorway.slide(camera.position,walk.vx*dt,walk.vz*dt,free);
      else {
        if(free(startX+walk.vx*dt,startZ))camera.position.x+=walk.vx*dt;
        if(free(camera.position.x,startZ+walk.vz*dt))camera.position.z+=walk.vz*dt;
      }
      const {x,z}=camera.position;
      if(dt>0){
        if(Math.abs(x-startX)<1e-7)walk.vx=0;
        if(Math.abs(z-startZ)<1e-7)walk.vz=0;
      }
      const pace=dt?Math.hypot(x-startX,z-startZ)/dt:0;
      const strides = Math.floor(walk.stride * 8.4 / (Math.PI * 2));
      walk.stride += pace * dt;
      if (Math.floor(walk.stride * 8.4 / (Math.PI * 2)) !== strides) {
        const {x,z}=camera.position;
        sound?.step(offFloor(x,z) && !inMarket(x,z) && !outside?.tenants?.current && !outside?.cafe?.inside(x,z),pace);
      }
      // The door chime notices anybody who passes the gates.
      const offsite = camera.position.z > 7.05 || offFloor(camera.position.x,camera.position.z);
      if (offsite !== walk.outside) { if (walk.outside !== undefined && Math.abs(camera.position.x) < 1.1) sound?.door(); walk.outside = offsite; }
      const sway = reducedMotion.matches || preferences.steady || zoom.target > 1 ? 0 : Math.sin(walk.stride * 8.4) * 0.016 * Math.min(1, pace / 2);
      const inCafe=outside?.cafe?.inside(camera.position.x,camera.position.z);
      const ramp=x>10.1&&x<25.9&&z< -14.73&&z>= -15.63;
      const landing=window.GosterCedarRiver?.crossing?.(x,z);
      const deck=outside?.cafe?.deck?.(x,z);
      const level=landing!=null?landing:deck!=null?deck:inCafe?.102:inMarket(x,z)?.059:inWash(x,z)?.068:ramp?-.108+.174*Math.min(1,(-14.73-z)/.86):
        z>24.65&&z<45.42&&x> -15.98&&x<21.98?.104:
        (z>8.15&&z<9.99&&x> -16&&x<9.61)||(x>7.95&&x<9.61&&z> -7.77&&z<8.15)?0:
        offFloor(x,z)?-.108:0;
      const rise=EYE+sway+level-camera.position.y;
      camera.position.y += rise * Math.min(1, dt * 11);
      const [zone, name] = placeAt(camera.position.x, camera.position.z);
      if (walk.place !== zone) {
        walk.place = zone;
        heading.firstElementChild.textContent = zone;
        heading.lastElementChild.textContent = name;
        if (hero && speech.heard.has('enter') && camera.position.z<27.4) remark(zone);
      }
      // Ask for nearby artwork after a few steps or a clear turn.
      const near = walk.near;
      if (!near || now - near[3] > 450 && Math.hypot(near[0] - camera.position.x, near[1] - camera.position.z) + Math.abs(near[2] - walk.yaw) > 0.7) {
        walk.near = [camera.position.x, camera.position.z, walk.yaw, now];
        camera.updateMatrixWorld();
        nearbyCovers?.();
      }
      return Boolean(ahead || side || spin || tilt || arrow || walk.nudge) || pace > 0.01 || Math.abs(rise) > 0.02;
    }

    const walkKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'PageUp', 'PageDown']);
    listen(document, 'keydown', (event) => {
      if (!active || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || document.querySelector('dialog[open]')) return;
      if (document.activeElement?.matches('input,textarea,select,[contenteditable]')) return;
      if (opening?.running) {
        if(event.code==='Tab' || (event.code==='Enter'||event.code==='Space') && event.target.closest?.('.cedar-movie button'))return;
        if(event.code==='KeyM') switchSound();
        else endOpening();
        if(!/^(?:Digit|Numpad)[1-5]$/.test(event.code)){
          event.preventDefault();event.stopImmediatePropagation();return;
        }
      }
      if ((event.code === 'Enter' || event.code === 'Space') && document.activeElement?.matches('.store-walk-hud button,.store-talk button,.store-talk a')) return;
      if (speech.open) {
        const number = /^(?:Digit|Numpad)([1-4])$/.exec(event.code), go = { ArrowDown: 1, ArrowUp: -1 }[event.code];
        if (number) { if (!event.repeat) { if (speech.done) answer(Number(number[1]) - 1); else answer(); } }
        else if (go) point(speech.pick + go);
        else if (event.code === 'KeyE' || event.code === 'Enter' || event.code === 'Space') { if (!event.repeat) answer(); }
        else if (event.code === 'Escape' || event.code === 'Backspace') endTalk();
        else if (walk.on && walkKeys.has(event.code)) {
          // Walking off is a way to leave, like anywhere else.
          if (/^Key/.test(event.code) && !event.repeat && performance.now() - speech.began > 350) endTalk();
          keys.add(event.code);
        } else return;
        event.preventDefault();
        event.stopImmediatePropagation();
        invalidate();
        return;
      }
      if (!walk.on) {
        if (!/^Key[WASD]$/.test(event.code)) return;
        enterWalk(false);
      }
      const spot = /^(?:Digit|Numpad)([1-6])$/.exec(event.code);
      if (walkKeys.has(event.code)) {
        source('keys');
        if (!event.repeat && !keys.has(event.code)) {
          if (event.code === 'ArrowLeft') walk.nudge += .125;
          if (event.code === 'ArrowRight') walk.nudge -= .125;
        }
        keys.add(event.code);
      } else if (spot) { if (!event.repeat) visit(Number(spot[1])); }
      else if (event.code === 'KeyZ') { if (!event.repeat) zoomTo(zoom.target > 1 ? 1 : 3); }
      else if (['Equal', 'NumpadAdd', 'Minus', 'NumpadSubtract'].includes(event.code)) {
        zoomBy(event.code === 'Equal' || event.code === 'NumpadAdd' ? .5 : -.5);
      }
      else if (event.code === 'KeyF' || event.code === 'KeyQ') { if (!event.repeat) face(event.code === 'KeyQ'); }
      else if (event.code === 'KeyT' && !almanac.hidden) { if (!event.repeat) use('bench'); }
      else if (event.code === 'KeyH') { if (!event.repeat) configure(); }
      else if (event.code === 'Slash' && !event.shiftKey) { if (!event.repeat) { leaveWalk(); options.focusSearch?.(); } }
      else if (event.code === 'KeyE' || event.code === 'Enter' || event.code === 'Space') { if (!event.repeat) pickUp(); }
      else if (event.code === 'Escape' || event.code === 'Backspace') {
        if (!event.repeat) { if (zoom.target > 1) zoomTo(1); else if(chair)standUp(); else if(cabinView)passDoor(cabinView.info); else leaveWalk(); }
      }
      else if (event.code === 'KeyM') { if (!event.repeat) switchSound(); }
      else return;
      event.preventDefault();
      event.stopImmediatePropagation();
      invalidate();
    }, true);
    listen(document, 'keyup', (event) => { if (keys.delete(event.code)) invalidate(); }, true);
    listen(window, 'blur', () => {
      stopInput();
      if (document.pointerLockElement === canvas) { walk.quiet = true; document.exitPointerLock(); }
    });
    listen(document, 'pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      // The browser may answer late, when nobody is walking any more.
      if (locked && (opening?.running || !walk.on || !active || walk.source !== 'keys' || speech.open || document.querySelector('dialog[open]'))) { walk.locked = false; document.exitPointerLock(); return; }
      // Escape releases the mouse first, and that also means stop.
      // During a conversation it ends that first.
      if (!locked && walk.locked && walk.on && !walk.quiet) {
        if (speech.open) { endTalk(); walk.quiet = true; }
        else if (zoom.target > 1) zoomTo(1);
        else leaveWalk();
      }
      walk.locked = locked;
      if (locked) walk.quiet = false;
    });
    listen(document, 'close', (event) => {
      if (event.target.id !== 'storeFilmDialog') return;
      sound?.soften(false);
      sound?.shelve();
      if (!walk.on) return;
      if (walk.quiet) lockPointer();
      invalidate();
    }, true);
    listen(document, 'mousemove', (event) => {
      if (document.pointerLockElement !== canvas) return;
      const rate = preferences.speed / camera.zoom;
      turn(-event.movementX * 0.0021 * rate, event.movementY * (preferences.invert ? 0.0019 : -0.0019) * rate);
      invalidate();
    });

    // The same circular dead zone on both types of stick keeps diagonal
    // movement even. The camera has a gentler response near the centre.
    function radial(x, y, dead, power) {
      const distance = Math.hypot(x, y);
      const scale = distance > dead ? ((Math.min(distance, 1) - dead) / (1 - dead)) ** power / distance : 0;
      return [x * scale, y * scale];
    }
    function resetStick(state, handle) {
      if (state.id === null) return;
      Object.assign(state, { id: null, x: 0, y: 0, hurry: false });
      handle.style.transform = '';
      handle.parentElement.classList.remove('is-held', 'is-hurrying');
      if (state === thumb) handle.textContent = 'Move';
    }
    function stopInput() {
      keys.clear();
      pointerDown = pendingPointer = lastTap = pinch = null;
      walk.vx = walk.vz = walk.last = walk.nudge = 0;
      Object.assign(pad, { x: 0, y: 0, turn: 0, tilt: 0, choice: 0, hurry: false });
      hand.x = hand.y = 0;
      hand.hurry = false;
      resetStick(thumb, knob);
      resetStick(aim, lookHandle);
    }
    function interact() {
      if (!walk.on || speech.open || transition) return;
      if (highlighted || noticed) pickUp();
      else face();
    }
    function bindStick(node, handle, state) {
      const looking = state === aim;
      function drag(event) {
        if (state.id !== event.pointerId) return;
        const dx = event.clientX - state.cx, dy = event.clientY - state.cy;
        const length = Math.hypot(dx, dy);
        if (looking && length > 7) state.dragged = true;
        const reach = state.radius * 0.76;
        [state.x, state.y] = radial(dx / reach, dy / reach, looking ? 7 / reach : 0.12, looking ? 1.6 : 1.15);
        const scale = state.radius * 0.59 / Math.max(reach, length);
        handle.style.transform = 'translate(' + dx * scale + 'px,' + dy * scale + 'px)';
        // Release the sprint slightly inside its threshold to avoid flicker.
        if (!looking) {
          const hurry = length > state.radius * (state.hurry ? 0.96 : 1.12);
          if (state.hurry !== hurry) {
            state.hurry = hurry;
            node.classList.toggle('is-hurrying', hurry);
            handle.textContent = hurry ? 'Run' : 'Move';
          }
        }
        invalidate();
      }
      listen(node, 'pointerdown', event => {
        if (event.button !== 0 || state.id !== null || !walk.on || speech.open) return;
        event.preventDefault();
        source('touch');
        lastTap = null;
        const box = node.getBoundingClientRect();
        state.id = event.pointerId;
        state.radius = box.width / 2;
        state.dragged = false;
        state.cx = looking ? event.clientX : box.left + state.radius;
        state.cy = looking ? event.clientY : box.top + state.radius;
        node.setPointerCapture(event.pointerId);
        node.classList.add('is-held');
        drag(event);
      });
      listen(node, 'pointermove', drag);
      for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(node, name, event => {
        if (state.id !== event.pointerId) return;
        resetStick(state, handle);
        if (looking && name === 'pointerup' && !state.dragged) interact();
        invalidate();
      });
    }
    bindStick(stick, knob, thumb);
    bindStick(look, lookHandle, aim);
    // Keyboard and assistive-tech activation. Pointer taps were handled on up,
    // even when another finger was still walking and no click was generated.
    listen(look, 'click', event => { if (!event.detail) interact(); });
    listen(window, 'gamepaddisconnected', () => {
      stopInput();
      if (zoom.trigger) { zoom.trigger = false; zoomTo(1); }
      if (walk.on) source(coarsePointer.matches ? 'touch' : 'keys');
    });
    listen(window, 'resize', () => {
      if (thumb.id !== null || aim.id !== null || pointerDown?.touch) stopInput();
    });
    const controllerWalk = {
      get on() { return walk.on; },
      get zoom() { return camera.zoom; },
      get plaza() { return outside?.river?.state; },
      get shop() { return outside?.tenants?.current || ''; },
      get finds() { return outside?.tenants?.collected || 0; },
      get film() { return opening?.running ? opening.at : null; },
      get at() { return [camera.position.x, camera.position.z, walk.yaw]; },
      get heroOnScreen() {
        heroSpot.set(HERO.x, 1.35, HERO.z).project(camera);
        const rect = canvas.getBoundingClientRect();
        return hero && Math.abs(heroSpot.x) < 1 && Math.abs(heroSpot.y) < 1 ? [rect.left + (heroSpot.x + 1) * rect.width / 2, rect.top + (1 - heroSpot.y) * rect.height / 2] : null;
      },
      get door() { return doors ? doors.wide : 0; },
      // Picture points on the sheet of covers.
      get sheet() { return atlas ? atlas.image.width * atlas.image.height : 0; },
      // Where a set that can be turned up is on screen, for the tests.
      get setOnScreen() {
        const rect = canvas.getBoundingClientRect();
        for (const set of SETS) {
          set.getCenter(heroSpot);
          const near = heroSpot.distanceTo(camera.position) < 8.5;
          heroSpot.project(camera);
          if (near && Math.abs(heroSpot.x) < 0.95 && Math.abs(heroSpot.y) < 0.9 && heroSpot.z < 1) return [rect.left + (heroSpot.x + 1) * rect.width / 2, rect.top + (1 - heroSpot.y) * rect.height / 2];
        }
        return null;
      },
      get thing() { return noticed; },
      get hero() { return hero ? { pose: hero.pose, open: speech.open, done: speech.done, text: speech.text } : null; },
      // Read both sticks and the D-pad of a standard controller.
      drive(device) {
        if (opening?.running) return;
        const button = (index) => Number(Boolean(device?.buttons?.[index]?.pressed || device?.buttons?.[index]?.value > .5));
        const axis = (index) => Number(device?.axes?.[index]) || 0;
        [pad.x, pad.y] = radial(axis(0), axis(1), 0.16, 1.3);
        pad.hurry = button(7);
        const inspecting = Boolean(button(6));
        if (inspecting !== zoom.trigger) {
          zoom.trigger = inspecting;
          if (inspecting) source('pad');
          zoomTo(inspecting ? 3 : 1);
        }
        if (speech.open) {
          // The D-pad goes through the answers. The sticks still walk away.
          const go = Math.sign(button(13) - button(12) + button(15) - button(14));
          if (go && go !== pad.choice) { point(speech.pick + go); invalidate(); }
          pad.choice = go;
          if (Math.hypot(pad.x, pad.y) > 0.75) { speech.away = (speech.away || 0) + 1; if (speech.away > 8) { speech.away = 0; endTalk(); } } else speech.away = 0;
        } else {
          pad.x += button(15) - button(14);
          pad.y += button(13) - button(12);
        }
        [pad.turn, pad.tilt] = radial(axis(2), axis(3), 0.16, 1.5);
        if (pad.x || pad.y || pad.turn || pad.tilt) {
          source('pad');
          invalidate();
        }
      },
      act(action, device = 'pad') {
        if (opening?.running) {endOpening();return;}
        if (!walk.on) return false;
        source(device);
        if (action === 'select') { if (speech.open) answer(); else pickUp(); }
        else if (action === 'back') { if (speech.open) endTalk(); else if (zoom.target > 1) zoomTo(1); else if(chair)standUp(); else if(cabinView)passDoor(cabinView.info); else leaveWalk(); }
        else if (speech.open) return false;
        else if (action === 'search' || action === 'controls') configure();
        else if (action === 'bookmark') switchSound();
        else if (action === 'audio' || action === 'subtitles' || action === 'level') face(action === 'audio');
        else if (action === 'previousShelf' || action === 'nextShelf') {
          if (zoom.target > 1) { zoomBy(action === 'nextShelf' ? .5 : -.5); return true; }
          walk.spot = ((walk.spot ?? 0) + (action === 'nextShelf' ? 1 : views.length - 1)) % views.length;
          move(walk.spot);
        } else return false;
        return true;
      },
    };
    window.gmStoreWalk = controllerWalk;
    const sense = window.GosterSense?.attach({
      listen,
      walking: () => active && inViewport && walk.on && !story.playing && !destroyed && contextAvailable,
      talking: () => speech.open,
      apply({ first, x, y, dx, dy, step, action, hurry, zoom: inspect }) {
        if (first) shell.classList.add('sense-walk');
        const [side, forward] = radial(x, y, .17, 1.25);
        const moving = side || forward || hand.x || hand.y;
        if (first || moving || dx || dy || action || step || inspect !== hand.zoom) source('sense');
        if (opening?.running) {
          if (action) endOpening();
          return;
        }
        if (step) point(speech.pick + step);
        hand.x = side;
        hand.y = forward;
        hand.hurry = hurry;
        if (inspect !== hand.zoom) {
          hand.zoom = inspect;
          zoomTo(inspect ? 3 : 1);
        }
        if ((dx || dy) && !transition) {
          const rate = THREE.MathUtils.degToRad(preferences.speed / camera.zoom);
          turn(dx * 2.4 * rate, dy * 1.7 * rate * (preferences.invert ? -1 : 1));
        }
        if (action) controllerWalk.act(action, 'sense');
        if (first || moving || dx || dy || step || action) invalidate();
      },
      release() {
        shell.classList.remove('sense-walk');
        if (hand.x || hand.y) walk.vx = walk.vz = 0;
        hand.x = hand.y = 0;
        hand.hurry = false;
        if (hand.zoom) { hand.zoom = false; zoomTo(1, true); }
        if (walk.source === 'sense') source(window.gmPadActive?.() ? 'pad' : 'keys');
        invalidate();
      },
    });

    function resize() {
      if (destroyed) return;
      const bounds = stage.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 1) return;
      const width = Math.round(bounds.width), height = Math.round(bounds.height);
      const detail = plan();
      const dpr = graphics.ratio(detail, width, height, window.devicePixelRatio, renderer.capabilities.maxTextureSize);
      const signboard = stage.closest('.video-store')?.querySelector('.store-sign');
      if (signboard) clearance = Math.max(0, signboard.getBoundingClientRect().bottom - bounds.top);
      shell.style.setProperty('--clear', Math.round(clearance) + 'px');
      renderer.setDrawingBufferSize(width,height,dpr);
      finish?.setSize(canvas.width, canvas.height);
      choice.current = canvas.width + ' × ' + canvas.height + ' px · ' + filterLevel + '× filtering · ' +
        (finish ? (finish.samples ? finish.samples + '× MSAA' : 'MSAA off') + ' · ' + detail.light : 'Direct rendering') +
        (detail.preset === 'Auto' && quality ? ' · Auto reduced' : '');
      camera.aspect = width / height;
      if(chair)chair.lens=width<640?70:61;
      camera.fov = chair ? chairLens() : width < 640 ? 70 : 61;
      camera.updateProjectionMatrix();
      layoutShelf();
      if (viewIndex === 1) {
        finishTransition();
        camera.position.set(...views[1].position);
        target.set(...views[1].target);
        camera.lookAt(target);
      }
      invalidate();
    }

    function routeTo(end) {
      const start = camera.position.clone();
      const path = [start];
      // The four rack banks end at z=2.08. Crossing at z=2.8 leaves room for
      // endcaps and prevents a smooth camera move from passing through stock.
      const sideStart = Math.abs(start.x) > 1.25 && start.z < 2.75;
      const sideEnd = Math.abs(end.x) > 1.25 && end.z < 2.85;
      if (sideStart) path.push(new THREE.Vector3(start.x, start.y, 2.8));
      if ((sideStart || sideEnd) && Math.abs(start.x - end.x) > 0.8) {
        if (!sideStart && start.z < 2.75) path.push(new THREE.Vector3(start.x, start.y, 2.8));
        path.push(new THREE.Vector3(end.x, end.y, 2.8));
      }
      path.push(end);
      return path.filter((point, index) => !index || point.distanceTo(path[index - 1]) > 0.01);
    }

    // A preset is a cut when the camera would cross a wall, rack, or till.
    // Intersect each whole segment with the same padded boxes used on foot.
    function clearTrack(path) {
      const ray = new THREE.Ray(), box = new THREE.Box3(), hit = new THREE.Vector3();
      for (let i = 1; i < path.length; i++) {
        const start = path[i - 1], end = path[i];
        ray.origin.copy(start);
        ray.direction.subVectors(end, start).normalize();
        const limit = start.distanceToSquared(end);
        for (const [lo, hi, back, front] of blocks) {
          box.min.set(lo, 0, back);
          box.max.set(hi, 4, front);
          if (box.containsPoint(start) || ray.intersectBox(box, hit) && hit.distanceToSquared(start) <= limit) return false;
        }
      }
      return true;
    }

    function move(direction) {
      cancelDoor();
      if(chair)standUp();
      if(cabinView)stepOut();
      if (destroyed || !contextAvailable) return;
      let next = typeof direction === 'number' ? direction : direction === 'overview' ? 0 :
        viewIndex + (direction === 'left' ? -1 : 1);
      if (!Number.isFinite(next)) next = 0;
      next = ((Math.trunc(next) % views.length) + views.length) % views.length;
      const view = views[next];
      viewIndex = next;
      if (next === 3) loadClerk();
      nearbyCovers?.();
      layoutShelf();
      unhighlight();
      const destination = new THREE.Vector3(...view.position);
      const destinationTarget = new THREE.Vector3(...view.target);
      // A narrow window shows either the till or the person. Show the person.
      if (next === 3 && hero && camera.aspect < 0.9) destinationTarget.set(4.45, 1.12, 3.62);
      // Jump cuts from the street keep camera paths out of parked cars and
      // through-shop dividers. Only interpolate between points in the club.
      const path = reducedMotion.matches || !active || !inViewport || offFloor(camera.position.x, camera.position.z)
        ? null : routeTo(destination);
      if (!path || !clearTrack(path)) {
        transition = null;
        camera.position.copy(destination);
        target.copy(destinationTarget);
        camera.lookAt(target);
        readAngles();
      } else {
        const length = path.reduce((sum, point, index) => sum + (index ? point.distanceTo(path[index - 1]) : 0), 0);
        transition = {
          path, length, fromTarget: target.clone(), toTarget: destinationTarget,
          start: performance.now(), duration: Math.min(1450, 650 + length * 38),
        };
      }
      if (walk.on) {
        // Keep walking from the new spot, at standing height.
        viewIndex = -1;
        walk.vx = walk.vz = 0;
        destination.y = EYE;
        if (!transition) camera.position.y=EYE;
        if (transition) {
          transition.path[transition.path.length - 1].y = EYE;
          if (next === 1) transition.toTarget.y = 1.2;
        }
        invalidate();
        return;
      }
      viewButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === next)));
      status.textContent = view.label + '. Select a cover, or browse the cases below.';
      invalidate();
    }

    function pick(event) {
      if (destroyed || transition || !active || !coverMesh) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return pickAt(((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1, walk.on ? CASE_REACH : Infinity);
    }

    function pickAt(x, y, reach = Infinity) {
      if (!coverMesh) return null;
      pointer.set(x, y);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(coverMesh, false)[0];
      if (!hit || hit.faceIndex === undefined || hit.distance > reach) return null;
      // Simple solid bounds occlude the far shelves without ray-testing every
      // wire in every rack on each pointer movement.
      for (const bounds of occluders) {
        if (raycaster.ray.intersectBox(bounds, hitPoint) &&
          hitPoint.distanceTo(raycaster.ray.origin) < hit.distance - 0.015) return null;
      }
      const placementIndex = Math.floor(hit.faceIndex / 2);
      const slot = placements[placementIndex];
      const movie = slot?.movie;
      return movie ? { placementIndex, slot, movie } : null;
    }

    function highlight(hit) {
      if (highlighted?.placementIndex === hit?.placementIndex) return;
      highlighted = hit;
      selection.visible = Boolean(hit && zoom.target === 1);
      if (!hit) { tooltip.hidden = true; canvas.style.cursor = ''; return; }
      const slot = hit.slot;
      const offset = slot.depth / 2 + 0.005;
      selection.position.set(slot.x + Math.sin(slot.ry) * offset, slot.y, slot.z + Math.cos(slot.ry) * offset);
      selection.rotation.set(0, slot.ry, 0);
      selection.scale.set(slot.w, slot.h, 1);
      tooltip.textContent = String(hit.movie.title) + ' · ' + hit.movie.year;
      tooltip.hidden = false;
      canvas.style.cursor = 'pointer';
    }

    function unhighlight() {
      pendingPointer = null;
      highlighted = null;
      selection.visible = false;
      tooltip.hidden = true;
      canvas.style.cursor = '';
      invalidate();
    }

    function finishTransition() {
      if (!transition) return;
      camera.position.copy(transition.path[transition.path.length - 1]);
      target.copy(transition.toTarget);
      camera.lookAt(target);
      transition = null;
      readAngles();
    }

    // Retry a transient failure once when the viewer visits the counter
    // or comes back to the store. A missing private figure is optional.
    // Its lamp exists from the start: adding a light later rebuilds every program.
    const counterLamp = new THREE.PointLight('#ffe3c4', 0, 2.6);
    counterLamp.position.set(3.75, 2.4, 3.95);
    scene.add(counterLamp);
    let loadingClerk = false, clerkAttempts = 0;
    async function loadClerk() {
      if (clerk || destroyed || loadingClerk || clerkAttempts >= 2 || !window.gmApi || !window.gmClerk?.load) return;
      loadingClerk = true;
      clerkAttempts++;
      try {
        const group = await window.gmClerk.load(THREE);
        if (!group) return;
        if (destroyed) { group.userData.dispose?.(); return; }
        group.position.set(HERO.x, 0, HERO.z);
        group.rotation.y = HERO.turn;
        // His programs build in the background before he appears.
        await (finish ? finish.compile(group, camera, scene) : renderer.compileAsync(group, camera, scene));
        // His maps and then his parts arrive one at a time, so the room keeps moving.
        const parts = [group.userData.body, group.userData.head, group.userData.mouth].filter(Boolean);
        for (const part of parts) for (const map of [part.material.map, part.material.normalMap]) if (map && !destroyed && contextAvailable) { renderer.initTexture(map); await settle(); }
        if (destroyed) { group.userData.dispose?.(); return; }
        clerk = group;
        parts.forEach((part, i) => { part.visible = !i; if (i) setTimeout(() => { part.visible = true; invalidate(); }, i * 90); });
        hero = window.GosterStoreHero?.figure(THREE, group) || null;
        hero?.update(performance.now() / 1000, 1, { viewer: camera.position, still: true });
        scene.add(group);
        outside?.river?.dress?.(group,camera);
        setTimeout(() => remark('enter'), 900);
        counterLamp.intensity = 2.3;
        renderer.shadowMap.needsUpdate = true;
        invalidate();
      } catch {
        // Keep the room usable without a figure.
      } finally {
        loadingClerk = false;
      }
    }

    function destroy() {
      if (destroyed) return;
      sense?.dispose();
      leaveWalk();
      clearTimeout(noteTimer);
      choice.apply = null;
      if (window.gmStoreWalk === controllerWalk) delete window.gmStoreWalk;
      destroyed = true;
      sound?.destroy();
      revision++;
      cancelAnimationFrame(frame); frame = 0;
      clearTimeout(idler); clearTimeout(speech.ends);
      hero = null;
      transition = null; pendingPointer = null;
      stopImages();
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      for (const remove of listeners) remove();
      listeners.length = 0;
      for (const resource of resources) resource.dispose();
      clerk?.userData.dispose?.();
      resources.clear(); dynamicResources.clear();
      batches.clear(); occluders.length = 0; slots.length = 0;
      placements = []; selectedMovies = []; coverMesh = null; cells = [];
      atlasContext = null; atlas = null;
      scene.clear();
      finish?.dispose();
      environment?.dispose();
      dusk?.dispose();
      closeLoader();
      renderer.dispose();
      shell.remove();
      stage.classList.remove('is-three-ready');
    }

    listen(canvas, 'pointermove', event => {
      if (document.pointerLockElement === canvas) return;
      const down = pointerDown;
      if (pinch && down) {
        if (event.pointerId === pinch.id) { pinch.x = event.clientX; pinch.y = event.clientY; }
        else if (event.pointerId === down.id) { down.lastX = event.clientX; down.lastY = event.clientY; }
        else return;
        const span = Math.hypot(pinch.x - down.lastX, pinch.y - down.lastY);
        if (Math.abs(span - pinch.span) > 6 || pinch.moved) {
          pinch.moved = true;
          zoomTo(Math.round(pinch.zoom * span / pinch.span * 20) / 20, true);
        }
        return;
      }
      if (down && down.id === event.pointerId) {
        // Dragging turns the head. A short press still picks up a case.
        const dx = event.clientX - down.lastX, dy = event.clientY - down.lastY;
        if (!down.turning && Math.hypot(event.clientX - down.x, event.clientY - down.y) > 9) {
          down.turning = true;
          loosen();
          unhighlight();
          canvas.setPointerCapture?.(event.pointerId);
        }
        down.lastX = event.clientX; down.lastY = event.clientY;
        if (down.turning) {
          const scale = THREE.MathUtils.degToRad(camera.fov) / canvas.clientHeight * 1.25;
          const factor = down.touch && walk.on ? Math.min(0.005, Math.max(0.0024, scale * 1.3)) : scale;
          const rate = factor * (walk.on ? preferences.speed / camera.zoom : 1);
          // Stick, touch and captured mouse aim the view while walking.
          // Dragging the shelf in the browser still moves it under the hand.
          const direction = walk.on ? -1 : 1;
          turn(dx * rate * direction, down.touch && !walk.on ? 0 : dy * rate * direction * (walk.on && preferences.invert ? -1 : 1));
          invalidate();
        }
        return;
      }
      if (event.pointerType === 'touch' || transition || walk.on) return;
      pendingPointer = { clientX: event.clientX, clientY: event.clientY };
      invalidate();
    });
    listen(canvas, 'pointerleave', () => { if (!walk.on) unhighlight(); });
    listen(canvas, 'pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      const touch = event.pointerType === 'touch';
      if (touch && pointerDown?.touch && !pinch && walk.on && !speech.open) {
        const span = Math.hypot(event.clientX - pointerDown.lastX, event.clientY - pointerDown.lastY);
        pinch = { id: event.pointerId, x: event.clientX, y: event.clientY, span: Math.max(20, span), zoom: zoom.target };
        return;
      }
      if (pointerDown) return;
      if (walk.on && !speech.open) source(touch ? 'touch' : 'keys');
      pointerDown = { id: event.pointerId, touch, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY };
    });
    listen(canvas, 'pointerup', event => {
      const down = pointerDown;
      if (pinch && (pinch.id === event.pointerId || down?.id === event.pointerId)) { pointerDown = pinch = null; return; }
      if (down?.id !== event.pointerId) return;
      pointerDown = null;
      if (down.turning) { lastTap = null; nearbyCovers?.(); return; }
      // A click beside the box only finishes the line. Choosing is done on an answer.
      if (speech.open) { if (!speech.done || !speech.ask.length) answer(); return; }
      if (document.pointerLockElement === canvas) { pickUp(); return; }
      const at = screenPoint(event);
      const target = heroAt(...at, walk.on ? HERO.reach : 9) ? 'hero' : thingAt(...at, walk.on ? 5.2 : 9);
      if (target) { use(target); return; }
      const hit = pick(event);
      if (hit) { if (walk.on) pickUp(hit); else choose(hit.movie); }
      else if (walk.on && down.touch) {
        if (lastTap && event.timeStamp - lastTap.time < 350 && Math.hypot(down.x - lastTap.x, down.y - lastTap.y) < 32) {
          face(true); lastTap = null;
        } else lastTap = { x: down.x, y: down.y, time: event.timeStamp };
      } else if (walk.on) lockPointer();
      // Walking is what the room is for: after a pause, a click on the floor or a wall carries on.
      else if (walk.paused && event.pointerType !== 'touch') enterWalk(true);
    });
    for (const name of ['pointercancel', 'lostpointercapture']) listen(canvas, name, event => {
      if (pointerDown?.id === event.pointerId || pinch?.id === event.pointerId) pointerDown = pinch = null;
    });
    listen(shell, 'wheel', (event) => {
      if (walk.on && !speech.open && event.deltaY && !event.ctrlKey && !event.metaKey && !document.querySelector('dialog[open]')) {
        event.preventDefault();
        const delta = event.deltaY * (event.deltaMode ? 20 : 1);
        zoom.wheel += THREE.MathUtils.clamp(-delta * .005, -.5, .5);
        if (Math.abs(zoom.wheel) >= .095) {
          const amount = Math.round(zoom.wheel * 10) / 10;
          zoomBy(amount);
          zoom.wheel -= amount;
        }
        return;
      }
      if (!speech.open || !speech.done || !event.deltaY) return;
      event.preventDefault();
      if (event.timeStamp - (speech.wheel || 0) < 110) return;
      speech.wheel = event.timeStamp;
      point(speech.pick + Math.sign(event.deltaY));
    }, { passive: false });
    listen(document, 'visibilitychange', () => {
      if (document.hidden) { stopInput(); finishTransition(); cancelAnimationFrame(frame); frame = 0; }
      else { pumpImages(revision); invalidate(); }
    });
    listen(reducedMotion, 'change', () => {
      if (reducedMotion.matches) { finishTransition(); invalidate(); }
    });
    listen(canvas, 'webglcontextlost', event => {
      event.preventDefault();
      contextAvailable = false;
      layoutShelf();
      leaveWalk();
      finishTransition(); unhighlight();
      cancelAnimationFrame(frame); frame = 0;
      shell.classList.add('is-unavailable');
      heading.lastElementChild.textContent = 'The cases are ready below.';
      [...viewButtons, explore].forEach(button => { button.disabled = true; });
    });
    listen(canvas, 'webglcontextrestored', () => {
      contextAvailable = true;
      layoutShelf();
      shell.classList.remove('is-unavailable');
      heading.lastElementChild.textContent = 'Inside GOSTBUSTERS.';
      [...viewButtons, explore].forEach(button => { button.disabled = false; });
      if (atlas) atlas.needsUpdate = true;
      loader = null;
      buildEnvironment();
      renderer.shadowMap.needsUpdate = true;
      resize();
    });

    try {
      buildEnvironment();
      buildRoom();
      // Apply after the room and lights exist, before precompiling its shaders.
      choice.apply = () => { governor.restart(); refreshGraphics(); };
      filterLevel = 0;
      refreshGraphics();
      loadClerk();
      camera.position.set(...views[0].position);
      target.set(...views[0].target);
      camera.lookAt(target);
      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(stage);
        const signboard = stage.closest('.video-store')?.querySelector('.store-sign');
        if (signboard) resizeObserver.observe(signboard);
      } else listen(window, 'resize', resize);
      if (typeof IntersectionObserver === 'function') {
        visibilityObserver = new IntersectionObserver(entries => {
          inViewport = entries[0]?.isIntersecting !== false;
          sense?.sync();
          if (!inViewport) { finishTransition(); cancelAnimationFrame(frame); frame = 0; }
          else { pumpImages(revision); invalidate(); }
        }, { rootMargin: '80px' });
        visibilityObserver.observe(stage);
      }
      resize();
      update(options.movies);
      // Graphics programs build in the background, so the page stays usable.
      await Promise.all([finish ? finish.compile(scene, camera) : renderer.compileAsync(scene, camera), prime(true)]);
      if (!destroyed && contextAvailable) {
        if (finish) finish.render(scene, camera);
        else renderer.render(scene, camera);
        await settle();
      }
      if (destroyed) throw new Error('The store is no longer open.');
      compiled = true;
      stage.classList.add('is-three-ready');
      invalidate();
      // The car park and the far corners follow while the visitor looks around.
      const settleIn = async (group) => {
        shineOutside();
        await (finish ? finish.compile(group, camera, scene) : renderer.compileAsync(group, camera, scene));
        const maps = new Set();
        group.traverse((part) => { if (part.isMesh) for (const key of ['map', 'normalMap', 'roughnessMap']) if (part.material[key]) maps.add(part.material[key]); });
        for (const map of maps) if (!destroyed && contextAvailable) { renderer.initTexture(map); await settle(); }
        setTimeout(invalidate, 30);
      };
      const gone = () => destroyed;
      prime(false).catch(() => {}).then(() => window.GosterStoreProps?.dress?.({ THREE, scene, own }, settleIn, gone)).catch(() => {}).then(() => outside?.park?.(settleIn, gone)).catch(() => {});
    } catch (_) {
      destroy();
      throw new Error('The room is unavailable. The movie shelves are ready below.');
    }

    return {
      update,
      move,
      sale() { sound?.sale(); },
      setActive(value) {
        if (destroyed) return;
        active = Boolean(value);
        sound?.set(active);
        if (!active) {
          arrived = false;
          leaveWalk();
          finishTransition(); unhighlight();
          cancelAnimationFrame(frame); frame = 0;
        } else { loadClerk(); resize(); pumpImages(revision); invalidate(); arrive(); }
      },
      destroy,
    };
  }

  window.GosterStoreScene = Object.freeze({ mount });
})();
