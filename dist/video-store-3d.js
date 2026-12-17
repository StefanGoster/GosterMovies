/* GOSTBUSTERS: an optional room around the accessible video shelves.
   Three.js is fetched only when the store opens. No movie images are bundled.
   The canvas is a pointer enhancement; every title remains a normal DOM button. */
(() => {
  'use strict';

  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
  const MAX_CASES = 24;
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
      if (!movie || !movie.title || !Number.isInteger(year) || year < 1990 || year > 2010) return false;
      const key = movie.imdbId || movie.id || `${movie.title}:${year}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, MAX_CASES);
  }

  async function mount(stage, options = {}) {
    if (!stage || typeof stage.append !== 'function') throw new Error('A store stage is required.');
    const THREE = await loadThree();
    if (!stage.isConnected) throw new Error('The store is no longer open.');

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    } catch (_) {
      throw new Error('The room is unavailable. The movie shelves are ready below.');
    }

    const resources = new Set();
    const dynamicResources = new Set();
    const listeners = [];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(49, 1, 0.12, 70);
    const lookAt = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const loader = new THREE.TextureLoader().setCrossOrigin('anonymous');
    const cube = own(new THREE.BoxGeometry(1, 1, 1));
    const plane = own(new THREE.PlaneGeometry(1, 1));
    const stock = new THREE.Group();
    const pickable = [];
    const caseGroups = [];
    let destroyed = false;
    let active = true;
    let inViewport = true;
    let frame = 0;
    let transition = null;
    let viewIndex = 0;
    let revision = 0;
    let stockSignature = '';
    let highlighted = null;
    let pointerDown = null;
    let width = 1;
    let height = 1;

    scene.background = new THREE.Color('#171c28');
    scene.fog = new THREE.Fog('#20232c', 16, 34);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarsePointer.matches ? 1.25 : 1.6));

    const shell = element('div', 'store-scene');
    const canvas = renderer.domElement;
    canvas.className = 'store-scene-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.tabIndex = -1;
    const heading = element('div', 'store-scene-heading');
    heading.append(element('span', 'store-scene-kicker', 'THE DOOR IS OPEN'), element('strong', '', 'Friday night, again.'));
    const caption = element('p', 'store-scene-caption', 'Pick a cover. Take a little time.');
    const hud = element('div', 'store-scene-hud');
    hud.append(heading, caption);
    const controls = element('div', 'store-scene-controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Look around the video store');
    const viewButtons = [];
    const status = element('span', 'sr-only');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const tooltip = element('div', 'store-scene-hover');
    tooltip.hidden = true;
    tooltip.setAttribute('aria-hidden', 'true');

    const views = [
      { label: 'Shop floor', position: [5.1, 2.65, 8.1], target: [-0.5, 1.6, -2.5] },
      { label: 'Left shelf', position: [-3.7, 1.83, -0.1], target: [-3.1, 1.58, -5.5] },
      { label: 'Right shelf', position: [3.8, 1.83, -0.1], target: [3.0, 1.58, -5.5] },
    ];
    for (const [index, view] of views.entries()) {
      const control = element('button', 'store-camera-button', view.label);
      control.type = 'button';
      control.dataset.storeCamera = String(index);
      control.setAttribute('aria-pressed', String(index === 0));
      listen(control, 'click', () => move(index));
      controls.append(control);
      viewButtons.push(control);
    }
    const browse = element('button', 'store-camera-button store-browse-cases', 'Browse the cases');
    browse.type = 'button';
    listen(browse, 'click', () => {
      const first = stage.closest('.store-room')?.querySelector('.store-case:not([disabled])');
      if (first) {
        first.focus({ preventScroll: true });
        first.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'center' });
      }
    });
    controls.append(browse);
    shell.append(canvas, hud, tooltip, controls, status);
    stage.append(shell);
    stage.classList.add('is-three-ready');

    function own(resource, dynamic = false) {
      resources.add(resource);
      if (dynamic) dynamicResources.add(resource);
      return resource;
    }

    function material(color, roughness = 0.8, extras = {}) {
      return own(new THREE.MeshStandardMaterial({ color, roughness, ...extras }));
    }

    function box(x, y, z, sx, sy, sz, mat, parent = scene) {
      const mesh = new THREE.Mesh(cube, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      parent.add(mesh);
      return mesh;
    }

    function sheet(x, y, z, sx, sy, mat, parent = scene) {
      const mesh = new THREE.Mesh(plane, mat);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, 1);
      parent.add(mesh);
      return mesh;
    }

    function canvasTexture(w, h, draw, dynamic = false) {
      const source = document.createElement('canvas');
      source.width = w;
      source.height = h;
      const context = source.getContext('2d');
      if (!context) throw new Error('The room texture could not be prepared.');
      draw(context, w, h);
      const texture = own(new THREE.CanvasTexture(source), dynamic);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
      return texture;
    }

    function sign(text, subtitle, w, h, color = '#efcf77', background = '#12396c') {
      return canvasTexture(w, h, (ctx, cw, ch) => {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, cw, ch);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, ch / 55);
        ctx.strokeRect(cw * 0.025, ch * 0.09, cw * 0.95, ch * 0.82);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.font = `900 ${Math.round(ch * (subtitle ? 0.42 : 0.40))}px Arial, sans-serif`;
        ctx.fillText(text, cw / 2, ch * (subtitle ? 0.43 : 0.51), cw * 0.88);
        if (subtitle) {
          ctx.font = `600 ${Math.round(ch * 0.105)}px Arial, sans-serif`;
          ctx.fillStyle = '#ddd8bf';
          ctx.fillText(subtitle, cw / 2, ch * 0.76, cw * 0.8);
        }
      });
    }

    const wall = material('#b6b29f', 0.96);
    const blue = material('#133867', 0.64);
    const darkBlue = material('#0c233f', 0.84);
    const trim = material('#c9ac58', 0.65);
    const shelfMaterial = material('#454b4b', 0.75);
    const black = material('#15181c', 0.5);
    const plastic = material('#343837', 0.48);
    const cream = material('#a6a18b', 0.8);
    const metal = material('#929895', 0.54, { metalness: 0.22 });
    const fluorescent = own(new THREE.MeshBasicMaterial({ color: '#fff4cd' }));

    // A worn, patterned carpet and acoustic ceiling establish the room without
    // shipping texture files or keeping an idle animation loop running.
    const carpet = canvasTexture(512, 512, (ctx, cw, ch) => {
      let seed = 2000;
      const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
      ctx.fillStyle = '#263342';
      ctx.fillRect(0, 0, cw, ch);
      const shades = ['#374148', '#242d3c', '#4b3544', '#6c5b4a', '#535f61'];
      for (let i = 0; i < 19000; i++) {
        ctx.fillStyle = shades[i % shades.length];
        ctx.globalAlpha = 0.18 + random() * 0.25;
        ctx.fillRect(random() * cw, random() * ch, 1 + random() * 2, 1 + random() * 2);
      }
      ctx.globalAlpha = 0.22;
      for (let y = -10; y < ch + 60; y += 92) for (let x = -10; x < cw + 80; x += 92) {
        ctx.save();
        ctx.translate(x + (Math.floor(y / 92) % 2) * 40, y);
        ctx.rotate(-0.5);
        ctx.strokeStyle = '#a7896b';
        ctx.lineWidth = 5;
        ctx.strokeRect(-16, -16, 32, 32);
        ctx.fillStyle = '#75506a';
        ctx.fillRect(-6, -6, 12, 12);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    });
    carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
    carpet.repeat.set(6, 7);
    const floor = sheet(0, 0, 0, 15, 18, material('#ffffff', 1, { map: carpet }));
    floor.rotation.x = -Math.PI / 2;
    box(0, 2.2, -6.6, 15, 4.4, 0.15, wall);
    box(-7.45, 2.2, 0.4, 0.15, 4.4, 14.2, wall);
    box(7.45, 2.2, 0.4, 0.15, 4.4, 14.2, wall);
    box(0, 0.6, -6.48, 14.8, 1.2, 0.1, darkBlue);
    box(-7.34, 0.6, 0.4, 0.1, 1.2, 14.2, darkBlue);
    box(7.34, 0.6, 0.4, 0.1, 1.2, 14.2, darkBlue);
    box(0, 1.27, -6.37, 14.8, 0.075, 0.04, trim);
    box(-7.24, 1.27, 0.4, 0.04, 0.075, 14.2, trim);
    box(7.24, 1.27, 0.4, 0.04, 0.075, 14.2, trim);
    box(0, 3.18, -6.4, 14.85, 0.19, 0.12, blue);

    const ceilingTexture = canvasTexture(512, 512, (ctx, cw, ch) => {
      ctx.fillStyle = '#bcbaa9';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#8a8d84';
      ctx.lineWidth = 5;
      ctx.strokeRect(1, 1, cw - 2, ch - 2);
      ctx.fillStyle = '#a19f92';
      for (let y = 12; y < ch; y += 16) for (let x = 9; x < cw; x += 13) ctx.fillRect(x, y, 1.5, 1.5);
    });
    ceilingTexture.wrapS = ceilingTexture.wrapT = THREE.RepeatWrapping;
    ceilingTexture.repeat.set(10, 10);
    const ceiling = sheet(0, 4.42, -0.5, 15, 16, material('#ffffff', 1, { map: ceilingTexture }));
    ceiling.rotation.x = Math.PI / 2;
    for (const x of [-4.2, 0, 4.2]) for (const z of [-4.1, 0.3, 4.7]) {
      box(x, 4.32, z, 1.9, 0.13, 0.52, metal);
      box(x, 4.24, z - 0.12, 1.73, 0.025, 0.10, fluorescent);
      box(x, 4.24, z + 0.12, 1.73, 0.025, 0.10, fluorescent);
    }
    scene.add(new THREE.HemisphereLight('#e9edec', '#66615a', 2.15));
    const broadLight = new THREE.DirectionalLight('#fff1cf', 2.2);
    broadLight.position.set(2, 6, 5);
    scene.add(broadLight);
    const windowLight = new THREE.DirectionalLight('#a4bad4', 0.75);
    windowLight.position.set(-4, 2.8, 6);
    scene.add(windowLight);
    const backLight = new THREE.PointLight('#ffe3a0', 13, 11, 2);
    backLight.position.set(0, 3.7, -4.2);
    scene.add(backLight);

    const brand = sign('GOSTBUSTERS', 'YOUR NIGHT STARTS HERE', 1536, 320);
    box(0, 3.68, -6.22, 5.25, 0.94, 0.18, blue);
    sheet(0, 3.68, -6.12, 5.05, 0.87, own(new THREE.MeshBasicMaterial({ map: brand, toneMapped: false })));

    // The display wall holds the exact titles in the current aisle. The smaller
    // background spines are plain props, never fake selectable movie records.
    const shelfCenters = [-4.25, 0, 4.25];
    for (const [unit, x] of shelfCenters.entries()) {
      box(x, 1.49, -5.99, 3.82, 2.77, 0.20, darkBlue);
      for (const side of [-1.87, 1.87]) box(x + side, 1.49, -5.65, 0.075, 2.77, 0.77, shelfMaterial);
      for (const y of [0.41, 1.51, 2.61]) {
        box(x, y, -5.65, 3.8, 0.09, 0.78, shelfMaterial);
        box(x, y + 0.015, -5.235, 3.8, 0.15, 0.04, blue);
        box(x, y + 0.07, -5.209, 3.74, 0.022, 0.015, trim);
      }
      box(x, 0.18, -5.6, 3.82, 0.36, 0.78, blue);
      const title = ['THE GOOD STUFF', 'A LITTLE DISCOVERY', 'ONE MORE NIGHT'][unit];
      const label = sign(title, '', 768, 96);
      sheet(x, 2.88, -5.81, 3.35, 0.29, own(new THREE.MeshBasicMaterial({ map: label, toneMapped: false })));
    }

    const spinePalette = ['#233c53', '#53523f', '#533c3e', '#696358', '#25282a', '#6a563e', '#3d5450', '#4f505f'];
    const spineMaterial = own(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.73 }));
    const spines = own(new THREE.InstancedMesh(cube, spineMaterial, 192));
    const temp = new THREE.Object3D();
    let instance = 0;
    for (const x of shelfCenters) for (const y of [0.9, 2]) for (let i = 0; i < 25; i++) {
      temp.position.set(x - 1.69 + i * 0.14, y, -5.85);
      temp.rotation.set(0, 0, (i % 7 === 0 ? -0.03 : 0));
      temp.scale.set(0.12, 0.78 + (i % 4) * 0.025, 0.23);
      temp.updateMatrix();
      spines.setMatrixAt(instance, temp.matrix);
      spines.setColorAt(instance, new THREE.Color(spinePalette[i % spinePalette.length]));
      instance++;
    }
    // Two low gondolas make a real aisle and leave a clear sightline to the wall.
    for (const x of [-3.0, 2.65]) {
      box(x, 0.58, -0.9, 1.32, 1.16, 3.1, blue);
      box(x, 1.18, -0.9, 1.42, 0.08, 3.2, shelfMaterial);
      box(x, 0.08, -0.9, 1.48, 0.16, 3.35, darkBlue);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) {
        temp.position.set(x - 0.49 + i * 0.16, 1.58, -1.95 + row * 0.94);
        temp.rotation.set(-0.16, 0, 0);
        temp.scale.set(0.135, 0.71, 0.27);
        temp.updateMatrix();
        spines.setMatrixAt(instance, temp.matrix);
        spines.setColorAt(instance, new THREE.Color(spinePalette[(row * 3 + i) % spinePalette.length]));
        instance++;
      }
      const aisleLabel = sign(x < 0 ? 'STAFF PICKS' : 'LATE NIGHTS', 'STAY A LITTLE LONGER', 512, 160);
      sheet(x, 0.72, 0.675, 1.06, 0.37, own(new THREE.MeshBasicMaterial({ map: aisleLabel, toneMapped: false })));
      box(x, 1.08, 0.69, 1.25, 0.045, 0.025, trim);
    }
    spines.count = instance;
    spines.instanceMatrix.needsUpdate = true;
    if (spines.instanceColor) spines.instanceColor.needsUpdate = true;
    scene.add(spines);

    // Laminate counter, boxy CRT, returns slot and a clock belong to the period.
    box(5.1, 0.72, 3.2, 3.15, 1.44, 1.32, cream);
    box(5.1, 1.47, 3.2, 3.28, 0.12, 1.46, plastic);
    box(5.1, 0.17, 3.92, 3.14, 0.20, 0.02, darkBlue);
    const counterBadge = sign('BE KIND.', 'REWIND.', 512, 240);
    sheet(5.1, 0.82, 3.875, 1.35, 0.63, own(new THREE.MeshBasicMaterial({ map: counterBadge, toneMapped: false })));
    const crt = new THREE.Group();
    crt.position.set(5.45, 1.54, 3.2);
    crt.rotation.y = -0.32;
    scene.add(crt);
    box(0, 0.04, 0, 0.76, 0.08, 0.6, cream, crt);
    box(0, 0.38, -0.10, 0.76, 0.62, 0.68, cream, crt);
    box(0, 0.4, 0.25, 0.65, 0.49, 0.04, black, crt);
    const screen = canvasTexture(512, 384, (ctx, cw, ch) => {
      ctx.fillStyle = '#051a16';
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = '#83b888';
      ctx.font = 'bold 25px monospace';
      ctx.fillText('GOSTBUSTERS VIDEO', 40, 73);
      ctx.font = '22px monospace';
      ctx.fillText('GOOD EVENING.', 40, 137);
      ctx.fillText('ANYTHING CATCH', 40, 203);
      ctx.fillText('YOUR EYE?', 40, 236);
      ctx.fillRect(40, 287, 12, 24);
      ctx.fillStyle = '#00120f66';
      for (let y = 0; y < ch; y += 4) ctx.fillRect(0, y, cw, 1);
    });
    sheet(0, 0.4, 0.276, 0.58, 0.43, own(new THREE.MeshBasicMaterial({ map: screen, toneMapped: false })), crt);
    box(-0.03, 0.035, 0.63, 0.71, 0.05, 0.24, cream, crt);
    for (let row = 0; row < 3; row++) for (let k = 0; k < 10; k++) box(-0.29 + k * 0.062, 0.066, 0.54 + row * 0.066, 0.046, 0.012, 0.043, plastic, crt);
    for (let i = 0; i < 3; i++) {
      const cassette = box(4.15, 1.59 + i * 0.085, 3.16, 0.40, 0.074, 0.66, black);
      cassette.rotation.y = 0.04 - i * 0.08;
      box(4.15, 1.633 + i * 0.085, 3.16, 0.24, 0.008, 0.22, cream);
    }
    box(-5.55, 0.68, 3.2, 1.2, 1.36, 0.86, blue);
    box(-5.55, 1.39, 3.2, 1.3, 0.09, 0.95, plastic);
    box(-5.55, 1.12, 3.64, 0.83, 0.12, 0.025, black);
    const returns = sign('RETURNS', 'SEE YOU NEXT FRIDAY', 512, 220);
    sheet(-5.55, 0.70, 3.64, 1.00, 0.43, own(new THREE.MeshBasicMaterial({ map: returns, toneMapped: false })));
    const clockFace = canvasTexture(256, 256, (ctx, cw, ch) => {
      ctx.fillStyle = '#d2cfb8';
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = '#393f3c';
      ctx.lineWidth = 12;
      ctx.beginPath(); ctx.arc(cw / 2, ch / 2, 116, 0, Math.PI * 2); ctx.stroke();
      ctx.save(); ctx.translate(128, 128);
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        ctx.fillStyle = '#3b403b'; ctx.fillRect(-3, -96, 6, 15);
      }
      ctx.strokeStyle = '#363d39'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-38, 47); ctx.moveTo(0, 0); ctx.lineTo(75, 0); ctx.stroke();
      ctx.restore();
    });
    const round = own(new THREE.CircleGeometry(0.38, 48));
    const clockMesh = new THREE.Mesh(round, own(new THREE.MeshBasicMaterial({ map: clockFace, toneMapped: false })));
    clockMesh.position.set(-5.95, 3.72, -6.35);
    scene.add(clockMesh);
    scene.add(stock);

    function fallbackCover(movie) {
      return canvasTexture(256, 384, (ctx, cw, ch) => {
        ctx.fillStyle = '#1e3452'; ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#cbb77b'; ctx.fillRect(14, 14, cw - 28, 2);
        ctx.font = 'bold 14px Arial'; ctx.fillText('GOSTBUSTERS', 22, 42);
        ctx.fillStyle = '#ede5cf'; ctx.font = 'bold 30px Arial';
        const words = String(movie.title).split(/\s+/);
        let line = ''; let y = 145; let lines = 0;
        for (const word of words) {
          const proposed = line ? `${line} ${word}` : word;
          if (ctx.measureText(proposed).width > cw - 44 && line) {
            ctx.fillText(line, 22, y, cw - 44); y += 36; lines++;
            line = word;
            if (lines >= 4) break;
          } else line = proposed;
        }
        if (lines < 4) ctx.fillText(line, 22, y, cw - 44);
        ctx.fillStyle = '#b9b9ae'; ctx.font = '19px Arial'; ctx.fillText(String(movie.year), 22, ch - 40);
      }, true);
    }

    function poster(movie) {
      let value = '';
      try { value = window.GosterArtwork?.texture?.(movie) || options.getPoster?.(movie) || movie.poster || ''; } catch (_) { /* Title cases still work. */ }
      if (typeof window.gmApi === 'function' && /^\/artwork\/tt\d{7,10}\.jpg$/.test(value)) return value;
      try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
      } catch (_) { return ''; }
    }

    function disposeDynamic() {
      stock.clear();
      pickable.length = 0;
      caseGroups.length = 0;
      for (const resource of dynamicResources) {
        resource.dispose();
        resources.delete(resource);
      }
      dynamicResources.clear();
    }

    function update(movies) {
      if (destroyed) return;
      const selected = shortlist(movies);
      const signature = selected.map(movie => `${movie.imdbId || movie.id || movie.title}:${poster(movie)}`).join('|');
      if (signature === stockSignature) return;
      stockSignature = signature;
      revision++;
      const currentRevision = revision;
      unhighlight();
      disposeDynamic();
      for (const [index, movie] of selected.entries()) {
        const unit = Math.floor(index / 8);
        const slot = index % 8;
        const column = slot % 4;
        const row = Math.floor(slot / 4);
        const group = new THREE.Group();
        group.position.set(shelfCenters[unit] - 1.29 + column * 0.86, 0.947 + row * 1.1, -5.35);
        group.userData.movie = movie;
        group.userData.homeZ = group.position.z;
        stock.add(group);
        caseGroups.push(group);
        const caseMat = own(new THREE.MeshStandardMaterial({ color: '#11151b', roughness: 0.46 }), true);
        box(0, 0, 0, 0.61, 0.95, 0.15, caseMat, group);
        const fallback = fallbackCover(movie);
        const frontMat = own(new THREE.MeshBasicMaterial({ map: fallback, toneMapped: false }), true);
        const cover = sheet(0.015, 0, 0.078, 0.565, 0.87, frontMat, group);
        cover.userData.caseGroup = group;
        pickable.push(cover);
        const url = poster(movie);
        if (url) {
          let remoteTexture;
          remoteTexture = loader.load(url, texture => {
            if (destroyed || currentRevision !== revision) {
              texture.dispose();
              resources.delete(texture);
              dynamicResources.delete(texture);
              return;
            }
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
            frontMat.map = texture;
            frontMat.needsUpdate = true;
            invalidate();
          }, undefined, () => {
            if (remoteTexture) {
              remoteTexture.dispose();
              resources.delete(remoteTexture);
              dynamicResources.delete(remoteTexture);
            }
          });
          own(remoteTexture, true);
        }
      }
      scene.updateMatrixWorld(true);
      invalidate();
    }

    function listen(target, name, handler, options) {
      target.addEventListener(name, handler, options);
      listeners.push(() => target.removeEventListener(name, handler, options));
    }

    function invalidate() {
      if (destroyed || !active || !inViewport || document.hidden || frame) return;
      frame = requestAnimationFrame(render);
    }

    function render(now) {
      frame = 0;
      if (destroyed || !active || !inViewport || document.hidden) return;
      if (transition) {
        const progress = Math.min(1, (now - transition.start) / transition.duration);
        const t = progress * progress * (3 - 2 * progress);
        camera.position.lerpVectors(transition.fromPosition, transition.toPosition, t);
        lookAt.lerpVectors(transition.fromTarget, transition.toTarget, t);
        camera.lookAt(lookAt);
        if (progress === 1) transition = null;
      }
      renderer.render(scene, camera);
      if (transition) invalidate();
    }

    function resize() {
      if (destroyed) return;
      const bounds = stage.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 1) return;
      width = Math.round(bounds.width);
      height = Math.round(bounds.height);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < 600 ? 61 : 49;
      camera.updateProjectionMatrix();
      invalidate();
    }

    function move(direction) {
      if (destroyed) return;
      let next = typeof direction === 'number' ? direction : direction === 'overview' ? 0 : viewIndex + (direction === 'left' ? -1 : 1);
      next = ((Math.trunc(next) % views.length) + views.length) % views.length;
      const view = views[next];
      viewIndex = next;
      unhighlight();
      const targetPosition = new THREE.Vector3(...view.position);
      const targetLook = new THREE.Vector3(...view.target);
      if (reducedMotion.matches) {
        transition = null;
        camera.position.copy(targetPosition);
        lookAt.copy(targetLook);
        camera.lookAt(lookAt);
      } else {
        transition = {
          fromPosition: camera.position.clone(), toPosition: targetPosition,
          fromTarget: lookAt.clone(), toTarget: targetLook,
          start: performance.now(), duration: 680,
        };
      }
      viewButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === next)));
      status.textContent = `${view.label}. Select a cover, or browse the cases below.`;
      invalidate();
    }

    function pick(event) {
      if (destroyed || transition || !active) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      // Shelves and the counter occlude covers just as they do in the picture;
      // clicking a foreground prop must not pick a movie through it.
      return raycaster.intersectObjects(scene.children, true)[0]?.object.userData.caseGroup || null;
    }

    function unhighlight() {
      if (highlighted) {
        highlighted.position.z = highlighted.userData.homeZ;
        highlighted.rotation.y = 0;
        highlighted = null;
      }
      tooltip.hidden = true;
      canvas.style.cursor = '';
      invalidate();
    }

    listen(canvas, 'pointermove', event => {
      if (event.pointerType === 'touch') return;
      const group = pick(event);
      if (group === highlighted) return;
      unhighlight();
      if (!group) return;
      highlighted = group;
      group.position.z = group.userData.homeZ + 0.12;
      group.rotation.y = -0.035;
      tooltip.textContent = `${group.userData.movie.title} · ${group.userData.movie.year}`;
      tooltip.hidden = false;
      canvas.style.cursor = 'pointer';
      invalidate();
    });
    listen(canvas, 'pointerleave', unhighlight);
    listen(canvas, 'pointerdown', event => { pointerDown = { x: event.clientX, y: event.clientY }; });
    listen(canvas, 'pointerup', event => {
      if (!pointerDown || Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 9) return;
      pointerDown = null;
      const group = pick(event);
      if (group) options.onSelect?.(group.userData.movie);
    });
    listen(canvas, 'pointercancel', () => { pointerDown = null; });
    listen(document, 'visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else invalidate();
    });
    listen(reducedMotion, 'change', () => {
      if (reducedMotion.matches && transition) {
        camera.position.copy(transition.toPosition);
        lookAt.copy(transition.toTarget);
        camera.lookAt(lookAt);
        transition = null;
        invalidate();
      }
    });
    listen(canvas, 'webglcontextlost', event => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      frame = 0;
      active = false;
      shell.classList.add('is-unavailable');
      heading.lastElementChild.textContent = 'The cases are ready below.';
      caption.textContent = 'Browse the shelves to keep choosing.';
      viewButtons.forEach(button => { button.disabled = true; });
    });
    listen(canvas, 'webglcontextrestored', () => {
      active = true;
      shell.classList.remove('is-unavailable');
      heading.lastElementChild.textContent = 'Friday night, again.';
      caption.textContent = 'Pick a cover. Take a little time.';
      viewButtons.forEach(button => { button.disabled = false; });
      resize();
    });

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(stage);
    const visibilityObserver = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
      inViewport = entries[0]?.isIntersecting !== false;
      if (!inViewport) { cancelAnimationFrame(frame); frame = 0; }
      else invalidate();
    }, { rootMargin: '80px' }) : null;
    visibilityObserver?.observe(stage);
    camera.position.set(...views[0].position);
    lookAt.set(...views[0].target);
    camera.lookAt(lookAt);
    resize();
    update(options.movies);

    return {
      update,
      move,
      setActive(value) {
        if (destroyed) return;
        active = Boolean(value);
        if (!active) { cancelAnimationFrame(frame); frame = 0; unhighlight(); }
        else { resize(); invalidate(); }
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        revision++;
        cancelAnimationFrame(frame);
        frame = 0;
        transition = null;
        resizeObserver.disconnect();
        visibilityObserver?.disconnect();
        for (const remove of listeners) remove();
        listeners.length = 0;
        for (const resource of resources) resource.dispose();
        resources.clear();
        dynamicResources.clear();
        scene.clear();
        renderer.dispose();
        shell.remove();
        stage.classList.remove('is-three-ready');
      },
    };
  }

  window.GosterStoreScene = Object.freeze({ mount });
})();
