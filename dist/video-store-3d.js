/* GOSTBUSTERS / VIDEO CLUB
   An optional, demand-rendered room around the accessible movie shelves.
   Retail references: Billboard/Retail Merchandiser, 11 Jan 2003, p. YV-8;
   Clark Isenhour's 8 Mar 2010 College Station Blockbuster property photographs.
   Geometry, carpet, labels and fixtures are original. Movie artwork stays remote.
   No game loop, downloaded cover collection, custom shaders or persistent state. */
(() => {
  'use strict';

  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
  const MAX_CASES = 24;
  const MAX_IMAGE_LOADS = 3;
  const MAX_FRAME_PIXELS = 3200000;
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
      const key = movie.imdbId || movie.id || String(movie.title) + ':' + year;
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
    const batches = new Map();
    const occluders = [];
    const slots = [];
    const imageJobs = [];
    const imageLoads = new Set();
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarsePointer = window.matchMedia('(pointer: coarse)');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(61, 1, 0.08, 65);
    const target = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const hitPoint = new THREE.Vector3();
    const transform = new THREE.Object3D();
    const stock = new THREE.Group();
    const cube = own(new THREE.BoxGeometry(1, 1, 1));
    const plane = own(new THREE.PlaneGeometry(1, 1));
    const caseBodyMaterial = material('#1b2027', 0.63);
    const selection = new THREE.Mesh(makeFrame(), own(new THREE.MeshBasicMaterial({
      color: '#ffdb54', toneMapped: false, side: THREE.DoubleSide, depthWrite: false,
    })));
    selection.visible = false;
    selection.renderOrder = 3;
    selection.raycast = () => {};
    scene.add(stock, selection);

    let destroyed = false;
    let active = true;
    let contextAvailable = true;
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
    let resizeObserver = null;
    let visibilityObserver = null;

    scene.background = new THREE.Color('#b8c9d8');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    const shell = element('div', 'store-scene');
    const canvas = renderer.domElement;
    canvas.className = 'store-scene-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.tabIndex = -1;
    const heading = element('div', 'store-scene-heading');
    heading.append(element('span', 'store-scene-kicker', 'WELCOME IN'), element('strong', '', 'Inside GOSTBUSTERS.'));
    const caption = element('p', 'store-scene-caption', 'Pick a cover to see the movie.');
    const hud = element('div', 'store-scene-hud');
    hud.append(heading, caption);
    const controls = element('div', 'store-scene-controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Look around the video store');
    const status = element('span', 'sr-only');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    const tooltip = element('div', 'store-scene-hover');
    tooltip.hidden = true;
    tooltip.setAttribute('aria-hidden', 'true');

    // All viewpoints stand in real, clear aisles at eye height. Camera travel
    // between the side aisle and the wall uses the front cross-aisle.
    const views = [
      { label: 'Entrance', position: [1.2, 1.76, 7.55], target: [0.5, 1.6, -6.5] },
      { label: 'New releases', position: [0, 1.72, -5.7], target: [-0.235, 1.515, -7.14] },
      { label: 'Aisles', position: [3.55, 1.74, 2.8], target: [3.55, 1.34, -3.65] },
      { label: 'Counter', position: [-0.15, 1.74, 3.0], target: [4.7, 1.38, 4.3] },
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
        first.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'center' });
      }
    });
    controls.append(browse);
    shell.append(canvas, hud, tooltip, controls, status);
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
        scene.add(mesh);
      }
      batches.clear();
    }

    function sheet(x, y, z, sx, sy, mat, ry = 0, rx = 0) {
      const mesh = new THREE.Mesh(plane, mat);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, ry, 0);
      mesh.scale.set(sx, sy, 1);
      scene.add(mesh);
      return mesh;
    }

    function texture(w, h, draw, dynamic = false) {
      const source = document.createElement('canvas');
      source.width = w;
      source.height = h;
      const context = source.getContext('2d');
      if (!context) throw new Error('The room texture could not be prepared.');
      draw(context, w, h);
      const result = own(new THREE.CanvasTexture(source), dynamic);
      result.colorSpace = THREE.SRGBColorSpace;
      result.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
      return result;
    }

    function basic(map, extras = {}) {
      return own(new THREE.MeshBasicMaterial({ map, toneMapped: false, ...extras }));
    }

    function label(text, width = 1024, height = 128, background = '#ffd23e', color = '#153b76', subtitle = '') {
      return texture(width, height, (ctx, w, h) => {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, w, h);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = color;
        ctx.font = '900 ' + Math.round(h * (subtitle ? 0.49 : 0.58)) + 'px Arial, sans-serif';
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

    function ticket(x, y, z, w, h, ry = 0) {
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, -0.5);
      shape.lineTo(0.5, -0.5);
      shape.lineTo(0.5, -0.2);
      shape.quadraticCurveTo(0.35, 0, 0.5, 0.2);
      shape.lineTo(0.5, 0.5);
      shape.lineTo(-0.5, 0.5);
      shape.lineTo(-0.5, 0.2);
      shape.quadraticCurveTo(-0.35, 0, -0.5, -0.2);
      shape.closePath();
      const geometry = own(new THREE.ShapeGeometry(shape, 8));
      const map = texture(1536, 384, (ctx, cw, ch) => {
        ctx.fillStyle = '#ffd346'; ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = '#123d7c'; ctx.fillRect(cw * 0.035, ch * 0.095, cw * 0.93, ch * 0.81);
        ctx.strokeStyle = '#ffd346'; ctx.lineWidth = 4;
        ctx.strokeRect(cw * 0.052, ch * 0.15, cw * 0.896, ch * 0.70);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffdc4d';
        ctx.font = '900 160px Arial, sans-serif';
        ctx.fillText('GOSTBUSTERS', cw / 2, ch * 0.43, cw * 0.79);
        ctx.font = '700 43px Arial, sans-serif';
        ctx.fillText('V I D E O   C L U B', cw / 2, ch * 0.735, cw * 0.59);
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
    }

    function addCase(x, y, z, w, h, ry, title, depth = 0.065) {
      slots.push({ x, y, z, w, h, ry, title: ((title % MAX_CASES) + MAX_CASES) % MAX_CASES, depth });
    }

    function buildRoom() {
      const cream = material('#e4e2d5', 0.89);
      const wall = material('#e9e8df', 0.95);
      const blue = material('#153f7e', 0.69);
      const navy = material('#142d51', 0.8);
      const yellow = material('#f2c744', 0.65);
      const steel = material('#a5acb0', 0.53, { metalness: 0.16 });
      const rack = material('#7a8288', 0.7, { metalness: 0.13 });
      const black = material('#202326', 0.57);
      const pale = material('#c6c8bf', 0.8);
      const white = material('#efefe7', 0.75);
      const fluorescent = own(new THREE.MeshBasicMaterial({ color: '#fffdef', toneMapped: false }));
      const glass = own(new THREE.MeshBasicMaterial({
        color: '#c8e1ef', transparent: true, opacity: 0.13, depthWrite: false,
        side: THREE.DoubleSide, toneMapped: false,
      }));

      // Blue commercial carpet, not an arcade pattern. A deterministic weave
      // and slight wear are baked once, so the shop has no idle animation.
      const carpet = texture(512, 512, (ctx, w, h) => {
        let seed = 2003;
        const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
        ctx.fillStyle = '#174679'; ctx.fillRect(0, 0, w, h);
        const shades = ['#12365f', '#35628c', '#456886', '#1a3959', '#648096'];
        for (let i = 0; i < 21000; i++) {
          ctx.globalAlpha = 0.16 + random() * 0.36;
          ctx.fillStyle = shades[i % shades.length];
          ctx.fillRect(random() * w, random() * h, 1 + random() * 1.8, 1 + random() * 2.8);
        }
        ctx.globalAlpha = 0.10;
        ctx.strokeStyle = '#9aabba'; ctx.lineWidth = 1;
        for (let y = 0; y < h; y += 5) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
        ctx.globalAlpha = 1;
      });
      carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
      carpet.repeat.set(7, 8);
      sheet(0, 0, 0.15, 15.6, 16.2, material('#ffffff', 1, { map: carpet }), 0, -Math.PI / 2);

      // Low suspended tile ceiling and a flush fluorescent grid are the room's
      // dominant light source. No point lights, dynamic shadows or bloom pass.
      const ceilingMap = texture(256, 256, (ctx, w, h) => {
        ctx.fillStyle = '#e4e4da'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#bbc0bb'; ctx.fillRect(0, 0, w, 4); ctx.fillRect(0, 0, 4, h);
        ctx.fillStyle = '#f4f4ed'; ctx.fillRect(4, 4, w - 4, 2); ctx.fillRect(4, 4, 2, h - 4);
        ctx.fillStyle = '#b7bab1'; ctx.globalAlpha = 0.38;
        for (let y = 10; y < h; y += 7) for (let x = 8; x < w; x += 9) {
          ctx.fillRect(x + ((x * y) % 5), y + ((x + y) % 3), 1, 1);
        }
        ctx.globalAlpha = 1;
      });
      ceilingMap.wrapS = ceilingMap.wrapT = THREE.RepeatWrapping;
      ceilingMap.repeat.set(13, 14);
      sheet(0, 3.32, 0.1, 15.65, 16.2, material('#ffffff', 1, { map: ceilingMap }), 0, Math.PI / 2);
      for (const x of [-5.5, -2.75, 0, 2.75, 5.5]) for (const z of [-6.1, -2.8, 0.5, 3.8, 6.6]) {
        box(x, 3.285, z, 1.72, 0.035, 0.69, steel);
        box(x, 3.26, z, 1.62, 0.018, 0.59, fluorescent);
        for (const d of [-0.17, 0.17]) box(x, 3.248, z + d, 1.64, 0.015, 0.014, pale);
      }
      scene.add(new THREE.HemisphereLight('#fffdf1', '#8794ac', 2.0));
      const overhead = new THREE.DirectionalLight('#fff9e6', 1.3);
      overhead.position.set(-1, 7, 1); scene.add(overhead);
      const daylight = new THREE.DirectionalLight('#d6e9ff', 0.65);
      daylight.position.set(-2, 3, 10); scene.add(daylight);

      box(0, 1.65, -7.83, 15.7, 3.3, 0.16, wall, 0, true);
      box(-7.83, 1.65, 0.16, 0.16, 3.3, 16.15, wall, 0, true);
      box(7.83, 1.65, 0.16, 0.16, 3.3, 16.15, wall, 0, true);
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
      plaque('ADVENTURE  /  MYSTERY  /  FAMILY', -7.615, 2.58, -1.6, 10.0, 0.28, Math.PI / 2);
      plaque('COMEDY  /  DRAMA  /  THRILLERS', 7.615, 2.58, -1.6, 10.0, 0.28, -Math.PI / 2);
      ticket(0, 2.91, -7.56, 3.7, 0.70);

      // Six rear bays, four rows, repeated rental copies. At the sides the same
      // slat-and-wire construction continues around the perimeter.
      for (let bay = 0; bay < 6; bay++) {
        const cx = -5.75 + bay * 2.3;
        box(cx, 1.24, -7.6, 2.22, 2.25, 0.08, navy, 0, true);
        box(cx, 0.10, -7.32, 2.27, 0.20, 0.56, blue);
        for (const edge of [-1.1, 1.1]) box(cx + edge, 1.25, -7.28, 0.045, 2.3, 0.48, rack);
        for (let column = 0; column < 14; column++) box(cx - 1.04 + column * 0.16, 1.25, -7.54, 0.012, 2.18, 0.012, steel);
        for (let row = 0; row < 4; row++) {
          const y = 0.25 + row * 0.51;
          box(cx, y, -7.30, 2.22, 0.035, 0.5, rack);
          box(cx, y + 0.055, -7.04, 2.22, 0.035, 0.018, steel);
          box(cx, y - 0.012, -7.04, 2.22, 0.043, 0.022, blue);
          for (let column = 0; column < 6; column++) {
            const globalColumn = bay * 6 + column;
            addCase(cx - 0.91 + column * 0.365, y + 0.245, -7.18, 0.313, 0.455, 0,
              Math.floor(globalColumn / 3) + (row % 2) * 12);
          }
        }
      }
      for (const side of [-1, 1]) for (let bay = 0; bay < 3; bay++) {
        const cz = -5.2 + bay * 3.55;
        const angle = side < 0 ? Math.PI / 2 : -Math.PI / 2;
        box(side * 7.6, 1.24, cz, 0.08, 2.25, 3.35, navy, 0, true);
        box(side * 7.33, 0.10, cz, 0.56, 0.20, 3.4, blue);
        for (const edge of [-1.66, 1.66]) box(side * 7.28, 1.24, cz + edge, 0.48, 2.3, 0.045, rack);
        for (let wire = 0; wire < 20; wire++) box(side * 7.54, 1.24, cz - 1.55 + wire * 0.16, 0.012, 2.18, 0.012, steel);
        for (let row = 0; row < 4; row++) {
          const y = 0.25 + row * 0.51;
          box(side * 7.3, y, cz, 0.50, 0.035, 3.34, rack);
          box(side * 7.04, y + 0.055, cz, 0.018, 0.035, 3.34, steel);
          box(side * 7.04, y - 0.012, cz, 0.022, 0.043, 3.34, blue);
          for (let column = 0; column < 9; column++) {
            addCase(side * 7.18, y + 0.245, cz - 1.47 + column * 0.3675,
              0.313, 0.455, angle, row * 8 + Math.floor(column / 2) + bay * 4 + (side > 0 ? 6 : 0));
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
      const genres = ['ACTION & ADVENTURE', 'STAFF PICKS', 'THRILLERS', 'COMEDY & CULT'];
      const centers = [-5.1, -2.05, 2.05, 5.1];
      centers.forEach((cx, index) => {
        const cz = -1.25;
        sheet(cx, 0.006, cz, 2.0, 7.4, shadowMaterial, 0, -Math.PI / 2);
        box(cx, 0.09, cz, 1.12, 0.18, 6.45, navy, 0, true);
        box(cx, 0.96, cz, 0.08, 1.68, 6.15, rack, 0, true);
        box(cx, 1.83, cz, 1.02, 0.075, 6.32, blue);
        for (const end of [-3.12, 3.12]) {
          for (const edge of [-0.5, 0.5]) box(cx + edge, 0.99, cz + end, 0.045, 1.83, 0.045, steel);
          box(cx, 1.8, cz + end, 1.06, 0.07, 0.055, navy);
        }
        for (const side of [-1, 1]) {
          for (let wire = 0; wire < 32; wire++) box(cx + side * 0.055, 0.99, cz - 2.98 + wire * 0.192, 0.012, 1.68, 0.012, steel);
          for (let row = 0; row < 4; row++) {
            const y = 0.20 + row * 0.385;
            box(cx + side * 0.28, y, cz, 0.49, 0.028, 6.18, rack);
            box(cx + side * 0.53, y + 0.038, cz, 0.016, 0.035, 6.18, steel);
            box(cx + side * 0.53, y - 0.012, cz, 0.02, 0.039, 6.18, blue);
            for (let column = 0; column < 24; column++) {
              addCase(cx + side * 0.445, y + 0.193, cz - 2.94 + column * 0.256,
                0.232, 0.344, side > 0 ? Math.PI / 2 : -Math.PI / 2,
                Math.floor(column / 3) + row * 8 + index * 3 + (side > 0 ? 0 : 12), 0.054);
            }
          }
        }
        for (const end of [-1, 1]) {
          const z = cz + end * 3.19;
          for (let row = 0; row < 4; row++) {
            const y = 0.20 + row * 0.385;
            box(cx, y, z, 1.08, 0.03, 0.24, rack);
            box(cx, y + 0.038, z + end * 0.13, 1.08, 0.03, 0.018, steel);
            for (let column = 0; column < 3; column++) {
              addCase(cx - 0.342 + column * 0.342, y + 0.193, z + end * 0.02,
                0.232, 0.344, end > 0 ? 0 : Math.PI, index * 6 + row * 3 + column, 0.054);
            }
          }
        }
        plaque(genres[index], cx, 2.02, cz + 3.33, 1.13, 0.25, 0, true);
      });

      // Flat hanging category cards and suspension rods, not neon signs.
      [['FIND A FAVORITE', -3.55], ['MAKE IT A DOUBLE', 3.55]].forEach(([text, x]) => {
        box(x, 2.62, -1.0, 2.15, 0.42, 0.055, yellow);
        for (const dx of [-0.75, 0.75]) box(x + dx, 2.99, -1.0, 0.014, 0.66, 0.014, steel);
        plaque(text, x, 2.62, -0.965, 2.08, 0.34);
      });

      // Keep the register inside the entrance view, with a clear cross-aisle
      // between its back edge and the gondola endcaps.
      const counterBox = (x, y, z, ...rest) => box(x, y, z - 1, ...rest);
      const counterSheet = (x, y, z, ...rest) => sheet(x, y, z - 1, ...rest);
      const counterPlaque = (text, x, y, z, ...rest) => plaque(text, x, y, z - 1, ...rest);
      const counterTicket = (x, y, z, ...rest) => ticket(x, y, z - 1, ...rest);
      // A small practical checkout area, visible from the entrance.
      counterSheet(4.85, 0.007, 5.25, 4.8, 2.4, shadowMaterial, 0, -Math.PI / 2);
      counterBox(4.92, 0.54, 5.25, 3.86, 1.08, 1.2, cream, 0, true);
      counterBox(4.92, 0.12, 5.86, 3.88, 0.21, 0.035, navy);
      counterBox(4.92, 1.10, 5.25, 4.0, 0.12, 1.36, blue, 0, true);
      counterBox(4.92, 1.168, 5.25, 3.94, 0.028, 1.29, white);
      counterBox(4.92, 0.99, 5.87, 3.88, 0.035, 0.018, yellow);
      counterTicket(5.25, 0.58, 5.868, 1.72, 0.54);
      counterBox(3.55, 0.74, 5.872, 0.72, 0.10, 0.025, black);
      counterPlaque('VIDEO RETURN', 3.55, 0.94, 5.892, 0.83, 0.12);
      counterBox(3.55, 0.66, 5.91, 0.76, 0.035, 0.1, steel);
      plaque('PICK UP YOUR NIGHT', 5.0, 2.58, 7.70, 3.2, 0.30, Math.PI, true);

      // Beige CRT, keyboard, scanner and neatly stacked tapes.
      counterBox(5.5, 1.22, 5.23, 0.63, 0.08, 0.53, pale);
      counterBox(5.5, 1.54, 5.16, 0.68, 0.56, 0.63, cream);
      counterBox(5.5, 1.55, 5.486, 0.58, 0.43, 0.03, black);
      const screenMap = texture(512, 384, (ctx, w, h) => {
        ctx.fillStyle = '#102a22'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#a4cc9c'; ctx.font = 'bold 27px monospace';
        ctx.fillText('GOSTBUSTERS VIDEO', 30, 53);
        ctx.font = '23px monospace';
        ['MEMBER SERVICES', '', 'HAVE A GREAT NIGHT.', '', 'READY  _'].forEach((line, i) => ctx.fillText(line, 30, 115 + i * 43));
        ctx.fillStyle = '#05171155';
        for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
      });
      counterSheet(5.5, 1.55, 5.506, 0.54, 0.39, basic(screenMap));
      counterBox(5.5, 1.203, 5.69, 0.68, 0.04, 0.23, pale);
      for (let row = 0; row < 3; row++) for (let k = 0; k < 11; k++) {
        counterBox(5.205 + k * 0.059, 1.23, 5.615 + row * 0.059, 0.045, 0.014, 0.042, cream);
      }
      counterBox(4.77, 1.225, 5.6, 0.2, 0.11, 0.3, black, -0.25);
      counterBox(4.77, 1.29, 5.6, 0.13, 0.02, 0.11, pale, -0.25);
      for (let i = 0; i < 4; i++) {
        counterBox(6.23, 1.225 + i * 0.061, 5.38, 0.23, 0.055, 0.38, black, 0.045 - i * 0.025);
        counterBox(6.23, 1.257 + i * 0.061, 5.38, 0.13, 0.005, 0.15, cream, 0.045 - i * 0.025);
      }
      counterBox(6.52, 1.28, 5.63, 0.18, 0.2, 0.13, blue);
      counterPlaque('BE KIND. REWIND.', 6.52, 1.29, 5.70, 0.17, 0.11);

      // Small concession rack at the service desk, stocked with generic snacks.
      counterBox(2.73, 0.57, 4.57, 0.50, 1.14, 0.54, navy, 0, true);
      const snackColors = [
        material('#c84d3d', 0.8), material('#ecd07a', 0.8), material('#dce0c1', 0.8),
      ];
      for (let row = 0; row < 3; row++) {
        counterBox(2.73, 0.27 + row * 0.31, 4.60, 0.60, 0.035, 0.65, steel);
        for (let i = 0; i < 3; i++) counterBox(2.54 + i * 0.19, 0.40 + row * 0.31, 4.77, 0.15, 0.22, 0.09, snackColors[(i + row) % 3]);
      }
      counterPlaque('MOVIE NIGHT', 2.73, 1.27, 4.88, 0.66, 0.19, 0, true);
      counterBox(2.73, 1.28, 4.80, 0.70, 0.24, 0.055, blue);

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
      const clock = new THREE.Mesh(own(new THREE.CircleGeometry(0.25, 40)), basic(clockMap, { transparent: true }));
      clock.position.set(7.72, 2.7, 4.5); clock.rotation.y = -Math.PI / 2; scene.add(clock);

      // Glass front, aluminum mullions, a real door, pavement and a quiet strip
      // of outside sky make the counter view feel connected to a real street.
      box(0, 3.15, 8.13, 15.65, 0.32, 0.18, cream, 0, true);
      box(0, 0.08, 8.13, 15.65, 0.16, 0.18, pale);
      for (const x of [-7.72, -5.15, -2.58, -0.85, 0.85, 2.58, 5.15, 7.72]) {
        box(x, 1.56, 8.10, 0.062, 3.12, 0.095, steel);
      }
      box(0, 2.93, 8.1, 15.5, 0.06, 0.095, steel);
      box(0, 0.82, 8.1, 15.5, 0.045, 0.095, steel);
      sheet(0, 1.53, 8.12, 15.4, 2.93, glass, Math.PI);
      for (const x of [-0.13, 0.13]) box(x, 1.1, 8.02, 0.032, 0.38, 0.07, steel);
      box(0, 1.52, 8.1, 0.04, 2.98, 0.09, steel);
      plaque('OPEN', -0.42, 1.92, 8.015, 0.48, 0.21, Math.PI, true);
      plaque('THANKS. SEE YOU SOON.', -4.0, 2.63, 8.015, 3.8, 0.28, Math.PI, true);
      const skyMap = texture(512, 256, (ctx, w, h) => {
        const gradient = ctx.createLinearGradient(0, 0, 0, h);
        gradient.addColorStop(0, '#94b6d0'); gradient.addColorStop(0.72, '#d5dee0'); gradient.addColorStop(1, '#bac1bb');
        ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#5f6e69';
        for (let i = 0; i < 14; i++) ctx.fillRect(i * 41 - 10, h - 15 - (i % 4) * 5, 48, 40);
      });
      sheet(0, 5.0, 19.8, 38, 12, basic(skyMap), Math.PI);
      const asphalt = material('#77818b', 1);
      const sidewalk = material('#c3c4bb', 1);
      box(0, -0.07, 9.05, 16, 0.13, 1.8, sidewalk);
      box(0, -0.17, 14.0, 33, 0.13, 8.2, asphalt);
      for (const x of [-6.4, -3.2, 0, 3.2, 6.4]) box(x, -0.095, 13.2, 0.075, 0.012, 3.9, white);
      for (const x of [-6.8, 6.8]) box(x, 0.39, 9.4, 0.15, 0.9, 0.15, yellow);
      const matMap = label('GOSTBUSTERS', 1024, 256, '#173963', '#d6b64e', 'MAKE IT A MOVIE NIGHT');
      sheet(0, 0.009, 7.12, 2.75, 1.3, basic(matMap), 0, -Math.PI / 2);

      flushBatches();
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
      imageJobs.length = 0;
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
      ctx.fillStyle = '#193e6b'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#efd05b'; ctx.fillRect(0, 0, w, h * 0.075);
      ctx.fillStyle = '#15366a'; ctx.font = '900 ' + Math.round(w * 0.065) + 'px Arial';
      ctx.fillText('GOSTBUSTERS', w * 0.08, h * 0.052, w * 0.84);
      ctx.fillStyle = '#f1ead7'; ctx.font = '700 ' + Math.round(w * 0.106) + 'px Arial';
      let line = '', row = 0;
      for (const word of String(movie.title).split(/\s+/)) {
        const proposed = line ? line + ' ' + word : word;
        if (ctx.measureText(proposed).width > w * 0.82 && line) {
          ctx.fillText(line, w * 0.09, h * 0.35 + row * h * 0.08, w * 0.82);
          row++; line = word;
          if (row >= 5) break;
        } else line = proposed;
      }
      if (row < 5) ctx.fillText(line, w * 0.09, h * 0.35 + row * h * 0.08, w * 0.82);
      ctx.fillStyle = '#b9c8d7'; ctx.font = Math.round(w * 0.072) + 'px Arial';
      ctx.fillText(String(movie.year), w * 0.09, h * 0.85);
      ctx.fillStyle = '#efeadb'; ctx.fillRect(w * 0.09, h * 0.91, w * 0.49, h * 0.045);
      ctx.fillStyle = '#26354b';
      for (let i = 0; i < 28; i++) ctx.fillRect(w * 0.105 + i * w * 0.016, h * 0.916, 1 + i % 2, h * 0.032);
      ctx.restore();
    }

    function pumpImages(currentRevision, cellW, cellH) {
      if (destroyed || currentRevision !== revision) return;
      while (imageLoads.size < MAX_IMAGE_LOADS && imageJobs.length) {
        const job = imageJobs.shift();
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.decoding = 'async';
        imageLoads.add(image);
        const finish = () => {
          imageLoads.delete(image);
          image.onload = image.onerror = null;
          image.removeAttribute('src');
          if (!destroyed && currentRevision === revision) pumpImages(currentRevision, cellW, cellH);
        };
        image.onload = () => {
          if (!destroyed && currentRevision === revision && atlasContext && image.naturalWidth && image.naturalHeight) {
            try {
              const x = (job.index % 6) * cellW;
              const y = Math.floor(job.index / 6) * cellH;
              const scale = Math.min((cellW - 4) / image.naturalWidth, (cellH - 4) / image.naturalHeight);
              const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
              atlasContext.fillStyle = '#162c45'; atlasContext.fillRect(x, y, cellW, cellH);
              atlasContext.drawImage(image, x + (cellW - w) / 2, y + (cellH - h) / 2, w, h);
              atlasDirty = true;
              invalidate();
            } catch (_) { /* A provider that blocks CORS keeps its printed title case. */ }
          }
          finish();
        };
        image.onerror = finish;
        image.src = job.url;
      }
    }

    function update(movies) {
      if (destroyed) return;
      const next = shortlist(movies);
      const signature = next.map(movie =>
        String(movie.imdbId || movie.id || movie.title) + ':' + movie.year + ':' + movie.title + ':' + poster(movie)
      ).join('|');
      if (signature === stockSignature) return;
      stockSignature = signature;
      revision++;
      const currentRevision = revision;
      unhighlight();
      disposeDynamic();
      selectedMovies = next;
      if (!next.length) { invalidate(); return; }

      // One bounded atlas and one cover mesh serve all repeated copies. Images
      // are decoded three at a time, painted into the atlas, then released.
      const cellW = Math.max(32, Math.min(320, Math.floor(renderer.capabilities.maxTextureSize / 12) * 2));
      const cellH = cellW * 1.5;
      atlas = texture(cellW * 6, cellH * 4, (ctx) => {
        atlasContext = ctx;
        ctx.fillStyle = '#183759'; ctx.fillRect(0, 0, cellW * 6, cellH * 4);
        next.forEach((movie, index) => drawFallback(ctx, movie,
          (index % 6) * cellW, Math.floor(index / 6) * cellH, cellW, cellH));
      }, true);
      placements = slots.filter(slot => slot.title < next.length);
      const bodies = own(new THREE.InstancedMesh(cube, caseBodyMaterial, placements.length), true);
      const positions = [], normals = [], uv = [], indices = [];
      placements.forEach((slot, index) => {
        transform.position.set(slot.x, slot.y, slot.z);
        transform.rotation.set(0, slot.ry, 0);
        transform.scale.set(slot.w, slot.h, slot.depth);
        transform.updateMatrix();
        bodies.setMatrixAt(index, transform.matrix);
        const sin = Math.sin(slot.ry), cos = Math.cos(slot.ry);
        const fw = slot.w * 0.945, fh = slot.h * 0.948, offset = slot.depth / 2 + 0.001;
        const cellX = slot.title % 6, cellY = Math.floor(slot.title / 6);
        const u0 = (cellX * cellW + 2) / (cellW * 6);
        const u1 = ((cellX + 1) * cellW - 2) / (cellW * 6);
        const v0 = 1 - ((cellY + 1) * cellH - 2) / (cellH * 4);
        const v1 = 1 - (cellY * cellH + 2) / (cellH * 4);
        [[-fw / 2, -fh / 2], [fw / 2, -fh / 2], [fw / 2, fh / 2], [-fw / 2, fh / 2]].forEach(([x, y]) => {
          positions.push(slot.x + cos * x + sin * offset, slot.y + y, slot.z - sin * x + cos * offset);
          normals.push(sin, 0, cos);
        });
        uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
        const base = index * 4;
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      });
      bodies.instanceMatrix.needsUpdate = true;
      bodies.computeBoundingBox(); bodies.computeBoundingSphere();
      stock.add(bodies);
      const geometry = own(new THREE.BufferGeometry(), true);
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(indices);
      geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      coverMesh = new THREE.Mesh(geometry, own(new THREE.MeshBasicMaterial({
        map: atlas, color: '#f4f1e9', toneMapped: false,
      }), true));
      coverMesh.name = 'GOSTBUSTERS real movie covers';
      stock.add(coverMesh);
      next.forEach((movie, index) => {
        const url = poster(movie);
        if (url) imageJobs.push({ index, url });
      });
      pumpImages(currentRevision, cellW, cellH);
      scene.updateMatrixWorld(true);
      invalidate();
    }

    function listen(targetNode, name, handler, options) {
      targetNode.addEventListener(name, handler, options);
      listeners.push(() => targetNode.removeEventListener(name, handler, options));
    }

    function invalidate() {
      if (destroyed || !active || !contextAvailable || !inViewport || document.hidden || frame) return;
      frame = requestAnimationFrame(render);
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

    function render(now) {
      frame = 0;
      if (destroyed || !active || !contextAvailable || !inViewport || document.hidden) return;
      if (transition) {
        const progress = Math.min(1, (now - transition.start) / transition.duration);
        const eased = progress * progress * (3 - 2 * progress);
        samplePath(transition.path, transition.length * eased);
        target.lerpVectors(transition.fromTarget, transition.toTarget, eased);
        camera.lookAt(target);
        if (progress === 1) transition = null;
      }
      if (pendingPointer && !transition) {
        const pending = pendingPointer;
        pendingPointer = null;
        highlight(pick(pending));
      }
      if (atlasDirty && atlas) { atlas.needsUpdate = true; atlasDirty = false; }
      renderer.render(scene, camera);
      if (transition) invalidate();
    }

    function resize() {
      if (destroyed) return;
      const bounds = stage.getBoundingClientRect();
      if (bounds.width < 1 || bounds.height < 1) return;
      const width = Math.round(bounds.width), height = Math.round(bounds.height);
      const dpr = Math.min(window.devicePixelRatio || 1, coarsePointer.matches ? 1.25 : 1.55,
        Math.sqrt(MAX_FRAME_PIXELS / Math.max(1, width * height)));
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = width < 640 ? 70 : 61;
      camera.updateProjectionMatrix();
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

    function move(direction) {
      if (destroyed || !contextAvailable) return;
      let next = typeof direction === 'number' ? direction : direction === 'overview' ? 0 :
        viewIndex + (direction === 'left' ? -1 : 1);
      if (!Number.isFinite(next)) next = 0;
      next = ((Math.trunc(next) % views.length) + views.length) % views.length;
      const view = views[next];
      viewIndex = next;
      unhighlight();
      const destination = new THREE.Vector3(...view.position);
      const destinationTarget = new THREE.Vector3(...view.target);
      if (reducedMotion.matches || !active || !inViewport) {
        transition = null;
        camera.position.copy(destination);
        target.copy(destinationTarget);
        camera.lookAt(target);
      } else {
        const path = routeTo(destination);
        const length = path.reduce((sum, point, index) => sum + (index ? point.distanceTo(path[index - 1]) : 0), 0);
        transition = {
          path, length, fromTarget: target.clone(), toTarget: destinationTarget,
          start: performance.now(), duration: Math.min(1450, 650 + length * 38),
        };
      }
      viewButtons.forEach((button, index) => button.setAttribute('aria-pressed', String(index === next)));
      status.textContent = view.label + '. Select a cover, or browse the cases below.';
      invalidate();
    }

    function pick(event) {
      if (destroyed || transition || !active || !coverMesh) return null;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1);
      camera.updateMatrixWorld();
      raycaster.setFromCamera(pointer, camera);
      const hit = raycaster.intersectObject(coverMesh, false)[0];
      if (!hit || hit.faceIndex === undefined) return null;
      // Simple solid bounds occlude the far shelves without ray-testing every
      // wire in every rack on each pointer movement.
      for (const bounds of occluders) {
        if (raycaster.ray.intersectBox(bounds, hitPoint) &&
          hitPoint.distanceTo(raycaster.ray.origin) < hit.distance - 0.015) return null;
      }
      const placementIndex = Math.floor(hit.faceIndex / 2);
      const slot = placements[placementIndex];
      const movie = slot && selectedMovies[slot.title];
      return movie ? { placementIndex, slot, movie } : null;
    }

    function highlight(hit) {
      if (highlighted?.placementIndex === hit?.placementIndex) return;
      highlighted = hit;
      selection.visible = Boolean(hit);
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
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      revision++;
      cancelAnimationFrame(frame); frame = 0;
      transition = null; pendingPointer = null;
      stopImages();
      resizeObserver?.disconnect();
      visibilityObserver?.disconnect();
      for (const remove of listeners) remove();
      listeners.length = 0;
      for (const resource of resources) resource.dispose();
      resources.clear(); dynamicResources.clear();
      batches.clear(); occluders.length = 0; slots.length = 0;
      placements = []; selectedMovies = []; coverMesh = null;
      atlasContext = null; atlas = null;
      scene.clear();
      renderer.dispose();
      shell.remove();
      stage.classList.remove('is-three-ready');
    }

    listen(canvas, 'pointermove', event => {
      if (event.pointerType === 'touch' || transition) return;
      pendingPointer = { clientX: event.clientX, clientY: event.clientY };
      invalidate();
    });
    listen(canvas, 'pointerleave', unhighlight);
    listen(canvas, 'pointerdown', event => {
      if (event.button !== undefined && event.button !== 0) return;
      pointerDown = { x: event.clientX, y: event.clientY };
    });
    listen(canvas, 'pointerup', event => {
      const down = pointerDown;
      pointerDown = null;
      if (!down || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 9) return;
      const hit = pick(event);
      if (hit) options.onSelect?.(hit.movie);
    });
    listen(canvas, 'pointercancel', () => { pointerDown = null; });
    listen(document, 'visibilitychange', () => {
      if (document.hidden) { finishTransition(); cancelAnimationFrame(frame); frame = 0; }
      else invalidate();
    });
    listen(reducedMotion, 'change', () => {
      if (reducedMotion.matches) { finishTransition(); invalidate(); }
    });
    listen(canvas, 'webglcontextlost', event => {
      event.preventDefault();
      contextAvailable = false;
      finishTransition(); unhighlight();
      cancelAnimationFrame(frame); frame = 0;
      shell.classList.add('is-unavailable');
      heading.lastElementChild.textContent = 'The cases are ready below.';
      caption.textContent = 'Browse the shelves to keep choosing.';
      viewButtons.forEach(button => { button.disabled = true; });
    });
    listen(canvas, 'webglcontextrestored', () => {
      contextAvailable = true;
      shell.classList.remove('is-unavailable');
      heading.lastElementChild.textContent = 'Inside GOSTBUSTERS.';
      caption.textContent = 'Pick a cover to see the movie.';
      viewButtons.forEach(button => { button.disabled = false; });
      if (atlas) atlas.needsUpdate = true;
      resize();
    });

    try {
      buildRoom();
      camera.position.set(...views[0].position);
      target.set(...views[0].target);
      camera.lookAt(target);
      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(stage);
      } else listen(window, 'resize', resize);
      if (typeof IntersectionObserver === 'function') {
        visibilityObserver = new IntersectionObserver(entries => {
          inViewport = entries[0]?.isIntersecting !== false;
          if (!inViewport) { finishTransition(); cancelAnimationFrame(frame); frame = 0; }
          else invalidate();
        }, { rootMargin: '80px' });
        visibilityObserver.observe(stage);
      }
      stage.classList.add('is-three-ready');
      resize();
      update(options.movies);
    } catch (_) {
      destroy();
      throw new Error('The room is unavailable. The movie shelves are ready below.');
    }

    return {
      update,
      move,
      setActive(value) {
        if (destroyed) return;
        active = Boolean(value);
        if (!active) {
          finishTransition(); unhighlight();
          cancelAnimationFrame(frame); frame = 0;
        } else { resize(); invalidate(); }
      },
      destroy,
    };
  }

  window.GosterStoreScene = Object.freeze({ mount });
})();
