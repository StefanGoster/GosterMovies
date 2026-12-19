/* Alder Pass as a picture: ground, roads, forest, town, water, weather and
   light, made from the numbers in valley-land.js. Photographs and models are
   private files on this PC. Without them every surface is drawn instead. */
(() => {
  'use strict';
  const { SIZE, clamp, lerp, smooth, dice, fbm } = window.GosterLand;
  const PI = Math.PI;

  // Time of day and weather. sun is where the bright part of the sky stands:
  // [share of the picture, height above the horizon], heading is where to turn it.
  const MOODS = {
    rain: { sky: 'rain', sun: [0.582, 0.9], heading: 2.2, light: 0xcfdcec, power: 0.9, sky2: 0.62, fog: 0x7d8a96, thick: 0.0026, wet: 1, rain: 1, lamps: 1, glow: 1, tree: 0.62, print: [0.96, 1, 1.05], expose: 1 },
    dusk: { sky: 'dusk', sun: [0.604, 0.16], heading: -1.9, light: 0xffb070, power: 2.6, sky2: 0.7, fog: 0x9a8794, thick: 0.0018, wet: 0.45, rain: 0, lamps: 1, glow: 1, tree: 0.6, print: [1.05, 0.99, 0.97], expose: 0.95 },
    night: { sky: 'night', sun: [0.558, 0.62], heading: 2.6, light: 0x9db8e6, power: 0.9, sky2: 0.13, fog: 0x1c2633, thick: 0.003, wet: 0.8, rain: 0, lamps: 1, glow: 1, tree: 0.15, print: [0.9, 1, 1.14], expose: 1.12 },
    storm: { sky: 'night', sun: [0.558, 0.62], heading: 2.6, light: 0x93abd0, power: 0.5, sky2: 0.14, fog: 0x18202b, thick: 0.0042, wet: 1, rain: 1.6, lamps: 1, glow: 1, tree: 0.12, print: [0.88, 1, 1.15], expose: 1.15 },
    morning: { sky: 'morning', sun: [0.619, 0.5], heading: -1.2, light: 0xffe6c8, power: 1.5, sky2: 0.85, fog: 0xb3bcc2, thick: 0.0052, wet: 0.5, rain: 0, lamps: 0.35, glow: 0.6, tree: 0.8, print: [1, 1, 1], expose: 1 },
    day: { sky: 'day', sun: [0.595, 0.78], heading: 0.9, light: 0xfff0d8, power: 3.4, sky2: 0.8, fog: 0xa9bccb, thick: 0.0013, wet: 0, rain: 0, lamps: 0, glow: 0.25, tree: 0.95, print: [1.02, 1, 0.97], expose: 0.92 },
  };
  // Picture, metres it covers, plain color without it, roughness.
  const LOOKS = {
    paving: ['v-paving', 2.2, 0x8d8b84, 0.85], tarmac: ['v-asphalt', 4, 0x4a4b4c, 0.95], stone: ['v-concrete', 3, 0xa8a49a, 0.9], slab: ['v-slab', 3, 0x8f8d88, 0.9], siding: ['v-cladding', 2.4, 0xb9b4a8, 0.8, [1.5, 1.5, 1.5]], cladding: ['v-cladding', 3, 0xa9a398, 0.85],
    shingle: ['v-shingle', 2.6, 0x5c5752, 0.9], brick: ['v-brick', 1.5, 0x7c4a3c, 0.9, [0.92, 0.9, 0.9]], brick2: ['v-brick2', 1.6, 0x8a5f4c, 0.9, [1.1, 0.98, 0.9]], brick3: ['v-brick3', 1.9, 0x6e4a3e, 0.9, [0.62, 0.78, 0.85]], plaster: ['v-plaster', 3.4, 0xcac2b2, 0.9, [1.35, 1.38, 1.5]], tar: ['v-tar', 4, 0x3a3a3c, 0.95],
    planks: ['v-planks', 1.6, 0x86704f, 0.85, [1.4, 1.35, 1.3]], deck: ['v-deck', 1.8, 0x7c6a52, 0.85, [0.5, 0.72, 0.95]], logs: ['v-siding', 2.4, 0x6a4c34, 0.85, [1.1, 1.12, 1.02]], tin: ['v-tin', 2.6, 0x8a7c70, 0.7, [1.5, 1.7, 1.7]], dirt: ['v-gravel', 4, 0x77705f, 1, [0.5, 0.48, 0.45]], shutter: ['v-shutter', 3, 0x9a9a98, 0.6],
    painted: ['', 1, 0xffffff, 0.48], canvas: ['', 1, 0xffffff, 0.9], metal: ['', 1, 0x8c9092, 0.55], belt: ['', 1, 0x2a2c2d, 0.9], relay: ['', 1, 0x8e9a90, 0.5], plaid: ['plaid', 1.4, 0x7a2a22, 1], black: ['', 1, 0x020202, 1],
  };

  const noiseGLSL = `
    float vh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vh(i), vh(i + vec2(1.0, 0.0)), f.x), mix(vh(i + vec2(0.0, 1.0)), vh(i + vec2(1.0, 1.0)), f.x), f.y); }`;

  function create(THREE, renderer, land, { light = false, models = window.GosterStoreModels } = {}) {
    const scene = new THREE.Scene(), owned = [], own = (item) => { owned.push(item); return item; };
    const U = { time: { value: 0 }, wet: { value: 1 }, rainy: { value: 1 }, sunWay: { value: new THREE.Vector3(0, 1, 0) }, sunTint: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, thick: { value: 0.002 }, glow: { value: 1 }, wind: { value: 1 }, skyMap: { value: null }, skyGain: { value: 1 }, skyTurn: { value: 0 }, skyReal: { value: 0 }, treeGain: { value: new THREE.Color(1, 1, 1) } };
    const look = { name: '', mood: MOODS.rain };
    scene.fog = new THREE.FogExp2(0x7d8a96, 0.0026);
    let finished = false;

    // --- Pictures ---
    const plain = (color, rough = 0.9) => {
      const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'), c = new THREE.Color(color).getStyle(); canvas.width = canvas.height = 64; ctx.fillStyle = c; ctx.fillRect(0, 0, 64, 64);
      const random = dice(color + 7); for (let i = 0; i < 500; i++) { ctx.fillStyle = random() > 0.5 ? '#ffffff10' : '#00000018'; ctx.fillRect(random() * 64, random() * 64, 1 + random() * 3, 1 + random() * 3); }
      return canvas;
    };
    const setUp = (map, color) => { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = light ? 2 : 8; if (color) map.colorSpace = THREE.SRGBColorSpace; return own(map); };
    const loads = [];
    // Returns a texture at once. The photograph replaces the drawing when it
    // has been read.
    function photo(name, color, stand, { edge = false } = {}) {
      const map = setUp(new THREE.CanvasTexture(color ? plain(stand) : flat()), color);
      if (edge) map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
      if (name) loads.push(async () => {
        const bytes = await models?.bytes?.(name + '.webp').catch(() => null); if (!bytes || finished) return;
        const blob = new Blob([bytes], { type: 'image/webp' }), options = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
        let image = await createImageBitmap(blob, options);
        if (light && image.width > 512) { const small = await createImageBitmap(image, { resizeWidth: image.width >> 1, resizeHeight: image.height >> 1 }); image.close(); image = small; }
        if (finished) return image.close();
        map.dispose(); map.image = image; map.source = new THREE.Source(image); map.flipY = false; map.needsUpdate = true; map.userData.real = true; own({ dispose: () => image.close() });
      });
      return map;
    }
    function flat() { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 4; const ctx = canvas.getContext('2d'); ctx.fillStyle = 'rgb(128,128,220)'; ctx.fillRect(0, 0, 4, 4); return canvas; }

    // --- Weather on every surface -----------------------------------------
    // Rain darkens and polishes what faces up, large soft stains hide the
    // repeat of a photograph, and mist lies thicker near the lake.
    const hazeGLSL = `
      {
        vec3 ray = vWhere - cameraPosition; float far = length(ray); vec3 way = ray / max(far, 0.001);
        float low = exp(-max(0.0, min(vWhere.y, cameraPosition.y)) * 0.016) * 0.75 + 0.5;
        float veil = 1.0 - exp(-pow(far * thick * low, 1.35));
        vec3 air = haze * (1.0 + 0.5 * pow(max(0.0, dot(way, sunWay)), 6.0) * sunTint);
        if (skyReal > 0.5) { float up = max(way.y, 0.05); vec3 c = pow(textureLod(skyMap, vec2(fract((atan(way.x, way.z) + skyTurn) / 6.2831853), 1.0 - acos(up) / 3.14159265 * 2048.0 / 1100.0), 6.0).rgb, vec3(2.2)); air = mix(air, min(c / max(vec3(0.004), 1.0 - c), vec3(2.0)) * skyGain, 0.8); }
        gl_FragColor.rgb = mix(gl_FragColor.rgb, air, veil);
      }`;
    function dress(material, { stains = 0.3, wet = 1, up = true, extra } = {}) {
      material.onBeforeCompile = (shader) => {
        for (const key of ['time', 'wet', 'sunWay', 'sunTint', 'haze', 'thick', 'glow', 'wind', 'skyMap', 'skyGain', 'skyTurn', 'skyReal']) shader.uniforms[key] = U[key];
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere;\nvarying vec3 vFacing;').replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 spot = vec4(transformed, 1.0); vec3 face = objectNormal;
          #ifdef USE_INSTANCING
            spot = instanceMatrix * spot; face = mat3(instanceMatrix) * face;
          #endif
          vWhere = (modelMatrix * spot).xyz; vFacing = normalize(mat3(modelMatrix) * face); }`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere;\nvarying vec3 vFacing;\nuniform float time, wet, thick, glow, skyGain, skyTurn, skyReal;\nuniform sampler2D skyMap;\nuniform vec3 sunWay, sunTint, haze;' + noiseGLSL)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            { vec2 spread = abs(vFacing.y) > 0.6 ? vWhere.xz : vec2(vWhere.x + vWhere.z, vWhere.y); float stain = vn(spread * 0.23) * 0.6 + vn(spread * 1.7) * 0.4;
              diffuseColor.rgb *= 1.0 + (stain - 0.5) * ${stains.toFixed(2)};
              float soak = wet * ${wet.toFixed(2)} * (${up ? 'mix(0.35, 1.0, smoothstep(0.3, 0.9, vFacing.y))' : '0.5'}); diffuseColor.rgb *= 1.0 - 0.34 * soak;
              roughnessFactor = mix(roughnessFactor, ${up ? 'mix(0.34, 0.07, smoothstep(0.46, 0.7, vn(vWhere.xz * 0.31) * 0.7 + stain * 0.3) * smoothstep(0.85, 0.98, vFacing.y))' : '0.36'}, soak * 0.82); }`)
          .replace('#include <fog_fragment>', hazeGLSL);
        if (!up) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
        extra?.(shader);
      };
      material.customProgramCacheKey = () => 'valley' + stains + wet + up + (extra ? extra.toString().length + (extra.key || '') : '');
      return material;
    }

    // --- Sky and light ---
    const skyMaps = {};
    const skyMaterial = own(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { skyMap: U.skyMap, gain: U.skyGain, turn: U.skyTurn, haze: U.haze, sunWay: U.sunWay, sunTint: U.sunTint, real: U.skyReal, mist: { value: 0.5 } },
      vertexShader: 'varying vec3 way; void main() { way = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `uniform sampler2D skyMap; uniform float gain, turn, real, mist; uniform vec3 haze, sunWay, sunTint; varying vec3 way;
        void main() { vec3 d = normalize(way); float up = max(d.y, 0.004); vec2 at = vec2(fract((atan(d.x, d.z) + turn) / 6.2831853), 1.0 - acos(clamp(up, -1.0, 1.0)) / 3.14159265 * 2048.0 / 1100.0);
          vec3 c; if (real > 0.5) { c = pow(textureLod(skyMap, at, 0.0).rgb, vec3(2.2)); c = min(c / max(vec3(0.004), 1.0 - c), vec3(14.0)) * gain; }
          else { c = mix(haze, haze * vec3(0.5, 0.62, 0.85), smoothstep(0.0, 0.7, d.y)) + sunTint * pow(max(0.0, dot(d, sunWay)), 60.0); }
          c = mix(c, haze * (1.0 + 0.5 * pow(max(0.0, dot(d, sunWay)), 6.0) * sunTint), exp(-max(d.y, 0.0) * mix(16.0, 4.0, mist)) * 0.96);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    const dome = new THREE.Mesh(own(new THREE.SphereGeometry(10, 48, 24)), skyMaterial); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
    const sun = new THREE.DirectionalLight(0xffffff, 2); sun.castShadow = !light; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 10, far: 260 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3; scene.add(sun, sun.target);
    const fill = new THREE.HemisphereLight(0xffffff, 0x3a3f35, 0.4); scene.add(fill);
    const maker = new THREE.PMREMGenerator(renderer), airScene = new THREE.Scene(), airDome = new THREE.Mesh(dome.geometry, skyMaterial); airScene.add(airDome);
    const airs = new Map(); let airTarget = null;

    // --- Ground ---
    const pics = {}, pair = (key, name, color) => { pics[key] = photo(name, true, color); pics[key + 'N'] = photo(name && name + '-n', false); };
    pair('floor', 'v-floor', 0x4a3f2c); pair('grass', 'v-shore', 0x4d5a30); pair('cliff', 'v-moss', 0x6f6d68); pair('gravel', 'v-gravel', 0x77705f);
    const earth = own(new THREE.MeshStandardMaterial({ roughness: 1 }));
    const ground = (shader) => {
      Object.assign(shader.uniforms, { floorMap: { value: pics.floor }, floorNormal: { value: pics.floorN }, grassMap: { value: pics.grass }, grassNormal: { value: pics.grassN }, cliffMap: { value: pics.cliff }, cliffNormal: { value: pics.cliffN }, gravelMap: { value: pics.gravel } });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float trail;\nvarying float vTrail;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTrail = trail;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D floorMap, floorNormal, grassMap, grassNormal, cliffMap, cliffNormal, gravelMap;\nvarying float vTrail;\nvec3 bump; float shiny;')
        .replace('#include <map_fragment>', `{
          vec2 w = vWhere.xz; vec3 N = normalize(vFacing); float far = smoothstep(25.0, 130.0, distance(vWhere, cameraPosition));
          float n1 = vn(w * 0.13), n2 = vn(w * 0.031 + 9.0), steep = 1.0 - N.y;
          float rock = smoothstep(0.2, 0.36, steep + (n1 - 0.5) * 0.14), shore = smoothstep(1.9, 0.5, vWhere.y + (n1 - 0.5) * 1.2), grass = smoothstep(0.42, 0.6, n2 + (n1 - 0.5) * 0.5 + vTrail * 0.3), stones = max(shore, smoothstep(0.82, 0.98, vTrail + (n1 - 0.5) * 0.3));
          vec3 a = mix(texture2D(floorMap, w / 2.7).rgb, texture2D(floorMap, w.yx / 13.0).rgb, 0.25 + 0.55 * far), b = mix(texture2D(grassMap, w / 2.3).rgb, texture2D(grassMap, w.yx / 11.0).rgb, 0.25 + 0.55 * far), g = texture2D(gravelMap, w / 3.2).rgb;
          vec3 s = N.x * N.x > N.z * N.z ? texture2D(cliffMap, vWhere.zy / 5.0).rgb : texture2D(cliffMap, vWhere.xy / 5.0).rgb; s = mix(s, texture2D(cliffMap, (w + vWhere.y) / 23.0).rgb, 0.4);
          vec3 c = mix(a * vec3(0.74, 0.72, 0.66), b * vec3(0.92, 0.86, 0.9), grass); c = mix(c, g * mix(vec3(0.36, 0.35, 0.33), vec3(0.6), shore), stones); c = mix(c, mix(s, s * vec3(0.72, 0.86, 0.58), smoothstep(0.5, 0.75, n1 + N.y * 0.3)), rock);
          c *= 0.78 + 0.44 * vn(w * 0.011); diffuseColor.rgb *= c;
          vec3 na = texture2D(floorNormal, w / 2.7).rgb, nb = texture2D(grassNormal, w / 2.3).rgb, ns = texture2D(cliffNormal, (N.x * N.x > N.z * N.z ? vWhere.zy : vWhere.xy) / 5.0).rgb;
          bump = mix(mix(na, nb, grass), ns, rock); shiny = mix(0.96, 0.8, rock); bump.xy = (bump.xy * 2.0 - 1.0) * (1.0 - far * 0.8);
        }`).replace('#include <normal_fragment_maps>', '{ vec3 n = normalize(vFacing); n = normalize(n + vec3(bump.x, 0.0, -bump.y) * 0.85); normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); }')
        .replace('float roughnessFactor = roughness;', 'float roughnessFactor = shiny;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = shiny;');
    };
    ground.key = 'earth';
    dress(earth, { stains: 0, wet: 0.7, extra: ground });
    const tiles = [];
    function terrain() {
      const { heights, GRID, STEP, HALF, roadFar } = land, CELLS = 64, normal = new Float32Array(GRID * GRID * 3);
      for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
        const k = (a, b) => heights[clamp(b, 0, GRID - 1) * GRID + clamp(a, 0, GRID - 1)], x = k(i - 1, j) - k(i + 1, j), z = k(i, j - 1) - k(i, j + 1), y = STEP * 2, l = Math.hypot(x, y, z);
        normal.set([x / l, y / l, z / l], (j * GRID + i) * 3);
      }
      const indexes = new Map();
      for (const step of [1, 2, 4]) {
        const n = CELLS / step, side = n + 1, list = [];
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * side + i, b = a + 1, c = a + side, d = c + 1; list.push(a, c, b, b, c, d); }
        // A skirt hides the seam between tiles of different detail.
        const rim = []; for (let i = 0; i < n; i++) rim.push([i, i + 1]); for (let i = 0; i < n; i++) rim.push([i * side + n, (i + 1) * side + n]); for (let i = n; i > 0; i--) rim.push([n * side + i, n * side + i - 1]); for (let i = n; i > 0; i--) rim.push([i * side, (i - 1) * side]);
        rim.forEach(([a, b], k) => { const p = side * side + k * 2; list.push(a, b, p, b, p + 1, p); });
        indexes.set(step, { index: new THREE.BufferAttribute(new Uint16Array(list), 1), rim, side });
      }
      for (let tj = 0; tj < (GRID - 1) / CELLS; tj++) for (let ti = 0; ti < (GRID - 1) / CELLS; ti++) {
        const steps = [1, 2, 4].map((step) => {
          const { index, rim, side } = indexes.get(step), count = side * side + rim.length * 2, pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), trail = new Float32Array(count);
          const put = (to, i, j, drop) => { const at = (tj * CELLS + j * step) * GRID + ti * CELLS + i * step; pos.set([(ti * CELLS + i * step) * STEP - HALF, heights[at] - drop, (tj * CELLS + j * step) * STEP - HALF], to * 3); nor.set(normal.subarray(at * 3, at * 3 + 3), to * 3); trail[to] = clamp(1 - (roadFar[at] - 4) / 9); };
          for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) put(j * side + i, i, j, 0);
          rim.forEach(([a, b], k) => { put(side * side + k * 2, a % side, Math.floor(a / side), 6); put(side * side + k * 2 + 1, b % side, Math.floor(b / side), 6); });
          const shape = own(new THREE.BufferGeometry()); shape.setAttribute('position', new THREE.BufferAttribute(pos, 3)); shape.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); shape.setAttribute('trail', new THREE.BufferAttribute(trail, 1)); shape.setIndex(index); shape.computeBoundingSphere(); return shape;
        });
        const mesh = new THREE.Mesh(steps[2], earth); mesh.receiveShadow = true; scene.add(mesh); tiles.push({ mesh, steps, x: (ti + 0.5) * CELLS * STEP - HALF, z: (tj + 0.5) * CELLS * STEP - HALF });
      }
    }

    // --- Roads ---
    const roadMap = photo('v-asphalt', true, 0x3c3d3e), roadNormal = photo('v-asphalt-n', false);
    function roads() {
      land.roads.forEach((road, r) => {
        const w = road.half, shape = [[-w - 2.6, -0.6], [-w - 0.7, 0], [-w, 0], [-w * 0.5, 0.025], [0, 0.05], [w * 0.5, 0.025], [w, 0], [w + 0.7, 0], [w + 2.6, -0.6]], n = shape.length, pos = [], uv = [], list = [];
        road.line.forEach((p, i) => { for (const [u, y] of shape) { pos.push(p.x - p.tz * u, p.y + y, p.z + p.tx * u); uv.push(u, p.s); } if (i) for (let k = 0; k < n - 1; k++) { const a = (i - 1) * n + k, b = a + 1, c = a + n, d = c + 1; list.push(a, b, c, b, d, c); } });
        const geometry = own(new THREE.BufferGeometry()); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setIndex(list); geometry.computeVertexNormals();
        const material = own(new THREE.MeshStandardMaterial({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 - r, polygonOffsetUnits: -1 - r }));
        const paint = (shader) => {
          Object.assign(shader.uniforms, { roadMap: { value: roadMap }, roadNormal: { value: roadNormal }, gravelMap: { value: pics.gravel }, halfWide: { value: w }, street: { value: road.name === 'street' ? 1 : 0 }, rainy: U.rainy });
          shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = uv;');
          shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D roadMap, roadNormal, gravelMap; uniform float halfWide, street, rainy; varying vec2 vLane; vec2 bump; float pool;')
            .replace('#include <map_fragment>', `{
              vec2 w = vWhere.xz; float u = vLane.x, side = abs(u), near = 1.0 - smoothstep(20.0, 90.0, distance(vWhere, cameraPosition));
              vec3 tar = mix(texture2D(roadMap, w / 3.6).rgb, texture2D(roadMap, w.yx / 15.0).rgb, 0.4) * vec3(0.66, 0.68, 0.72);
              tar *= 1.0 - 0.2 * (exp(-pow(side - 0.95, 2.0) * 7.0) + exp(-pow(side - 2.55, 2.0) * 7.0)); // darker where tyres go
              float crack = smoothstep(0.035, 0.0, abs(vn(w * 0.55) - 0.5)) * smoothstep(0.45, 0.7, vn(w * 0.07)); tar *= 1.0 - crack * 0.45;
              float worn = 0.35 + 0.65 * smoothstep(0.25, 0.6, vn(w * 2.3) * 0.6 + vn(w * 0.3) * 0.4), px = fwidth(u) + 0.004;
              float white = 1.0 - smoothstep(0.055, 0.055 + px, abs(side - (halfWide - 0.28))), gold = 1.0 - smoothstep(0.05, 0.05 + px, abs(side - 0.13));
              if (street > 0.5) { white = (1.0 - smoothstep(0.05, 0.05 + px, abs(side - (halfWide - 2.35)))) * step(0.5, fract(vLane.y / 6.0)); float walk = step(abs(abs(vLane.y - 112.0) - 60.0), 1.5) * step(0.5, fract(u / 1.1)); white = max(white, walk); gold *= 1.0 - step(abs(abs(vLane.y - 112.0) - 60.0), 2.2); }
              tar = mix(tar, vec3(0.62, 0.62, 0.6), white * worn * 0.85); tar = mix(tar, vec3(0.62, 0.42, 0.08), gold * worn * 0.85);
              vec3 loose = texture2D(gravelMap, w / 3.0).rgb * vec3(0.36, 0.35, 0.33); float edge = smoothstep(halfWide - 0.05, halfWide + 0.14, side + (vn(w * 1.9) - 0.5) * 0.34);
              diffuseColor.rgb *= mix(tar, loose, street > 0.5 ? 0.0 : edge); bump = (texture2D(roadNormal, w / 3.6).rg * 2.0 - 1.0) * near;
              pool = smoothstep(0.55, 0.7, vn(w * 0.21) * 0.65 + vn(w * 0.9) * 0.35) * (1.0 - edge) * wet;
            }`).replace('#include <normal_fragment_maps>', `{ vec2 ring = vec2(0.0); if (rainy > 0.1 && pool > 0.02) for (int k = 0; k < 2; k++) { vec2 q = vWhere.xz * (2.3 + float(k)) + float(k) * 7.7, c = floor(q), f = fract(q) - 0.5; float t = fract(time * 1.3 + vh(c)), d = length(f - (vec2(vh(c + 3.0), vh(c + 5.0)) - 0.5) * 0.4); ring += normalize(f + 0.001) * sin((d - t * 0.5) * 46.0) * smoothstep(0.1, 0.0, abs(d - t * 0.5)) * (1.0 - t); }
              vec3 n = normalize(vFacing + vec3(bump.x, 0.0, -bump.y) * 0.5 * (1.0 - pool) + vec3(ring.x, 0.0, ring.y) * 0.16 * pool); normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = 0.92;')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.04, pool); diffuseColor.rgb *= 1.0 - 0.35 * pool;');
        };
        paint.key = 'road';
        dress(material, { stains: 0.25, extra: (shader) => { paint(shader); } });
        const key = material.customProgramCacheKey; material.customProgramCacheKey = () => key() + 'road';
        const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; scene.add(mesh);
      });
    }

    // --- Water ---
    function lake() {
      const step = 6, x0 = -290, z0 = -230, nx = 74, nz = 72, pos = [], deep = [], list = [];
      for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * step, z = z0 + j * step; pos.push(x, 0, z); deep.push(-land.grid(x, z)); if (i < nx && j < nz) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if ([a, b, c, d].length) list.push(a, c, b, b, c, d); } }
      const wetter = list.length / 3, keep = []; for (let t = 0; t < wetter; t++) { const tri = list.slice(t * 3, t * 3 + 3); if (tri.some((i) => deep[i] > -0.4)) keep.push(...tri); }
      const geometry = own(new THREE.BufferGeometry()); geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geometry.setAttribute('deep', new THREE.Float32BufferAttribute(deep, 1)); geometry.setIndex(keep);
      const material = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { time: U.time, sunWay: U.sunWay, sunTint: U.sunTint, haze: U.haze, thick: U.thick, skyMap: U.skyMap, gain: U.skyGain, turn: U.skyTurn, rainy: U.rainy, real: skyMaterial.uniforms.real },
        vertexShader: 'attribute float deep; varying float vDeep; varying vec3 vWhere; void main() { vDeep = deep; vWhere = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform sampler2D skyMap; uniform float time, thick, gain, turn, rainy, real; uniform vec3 sunWay, sunTint, haze; varying float vDeep; varying vec3 vWhere; ${noiseGLSL}
          vec3 sky(vec3 d) { float up = max(d.y, 0.01); vec2 at = vec2(fract((atan(d.x, d.z) + turn) / 6.2831853), 1.0 - acos(up) / 3.14159265 * 2048.0 / 1100.0); vec3 c = pow(textureLod(skyMap, at, 2.0).rgb, vec3(2.2)); c = min(c / max(vec3(0.004), 1.0 - c), vec3(9.0)) * gain; return mix(real > 0.5 ? c : haze, haze, exp(-up * 9.0)); }
          void main() {
            vec3 ray = vWhere - cameraPosition; float far = length(ray); vec3 v = ray / far; vec2 w = vWhere.xz; float soft = 1.0 / (1.0 + far * 0.035);
            vec2 n = vec2(0.0); float a = 0.11; vec2 q = w * 0.35; for (int i = 0; i < 4; i++) { float e = 0.12, t = time * (0.5 + float(i) * 0.22); vec2 p = q + vec2(t, t * 0.6) * (i % 2 == 0 ? 1.0 : -1.0); float h = vn(p); n += vec2(vn(p + vec2(e, 0.0)) - h, vn(p + vec2(0.0, e)) - h) / e * a; q = q * 2.1 + 3.7; a *= 0.62; }
            vec3 N = normalize(vec3(-n.x * soft, 1.0, -n.y * soft)), r = reflect(v, N); r.y = abs(r.y);
            float near = pow(1.0 - max(0.0, dot(-v, N)), 5.0) * 0.96 + 0.03;
            // The wooded shore stands upside down in the water.
            float bank = 0.1 + 0.09 * vn(vec2(atan(r.x, r.z) * 9.0, 1.0)) + 0.05 * vn(vec2(atan(r.x, r.z) * 60.0, 4.0)); vec3 mirror = mix(haze * vec3(0.2, 0.27, 0.25), sky(r), smoothstep(bank - 0.02, bank + 0.02, r.y));
            vec3 body = mix(haze * vec3(0.16, 0.2, 0.15), haze * vec3(0.03, 0.065, 0.07), smoothstep(0.2, 3.5, vDeep));
            vec3 c = mix(body, mirror, near) + sunTint * pow(max(0.0, dot(r, sunWay)), 260.0) * 3.0;
            float foam = smoothstep(0.34, 0.0, vDeep + (vn(w * 1.4 + time * 0.2) - 0.5) * 0.36) * 0.28; c = mix(c, haze * 0.9, foam);
            if (rainy > 0.1 && far < 40.0) { vec2 k = w * 1.9, i2 = floor(k), f = fract(k) - 0.5; float t = fract(time * 1.1 + vh(i2)), d = length(f); c += haze * smoothstep(0.05, 0.0, abs(d - t * 0.45)) * (1.0 - t) * 0.35; }
            c = mix(c, haze, 1.0 - exp(-pow(far * thick * 1.25, 1.35)));
            gl_FragColor = vec4(c, clamp(smoothstep(-0.1, 1.1, vDeep) * 0.75 + near * 0.6 + foam, 0.0, 1.0));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` }));
      const mesh = new THREE.Mesh(geometry, material); mesh.renderOrder = 2; scene.add(mesh);
    }

    // --- Buildings -------------------------------------------------------
    // Boxes with the same material in the same part of the map become one
    // mesh. Pictures lie on them in metres.
    const faces = [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], tint = new THREE.Color();
    class Pile { constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.list = []; }
      quad(a, b, c, d, n, uv, color) { const at = this.pos.length / 3; this.pos.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { this.nor.push(...n); this.col.push(color.r, color.g, color.b); } this.uv.push(...uv); this.list.push(at, at + 1, at + 2, at, at + 2, at + 3); }
      box({ x, y, z, w, h, d, turn = 0, rise = 0 }, size, color, skip = 0) {
        const c = Math.cos(turn), s = Math.sin(turn), put = (u, v, t) => [x + u * c + v * s, y + t + rise * (v / d + 0.5), z - u * s + v * c], a = w / 2, b = d / 2, k = 1 / size, long = Math.hypot(d, rise), tilt = rise / d, tl = Math.hypot(1, tilt);
        const side = (p, q, n, span, from) => { const A = put(...p, 0), B = put(...q, 0), C = put(...q, h), D = put(...p, h); this.quad(A, B, C, D, n, [from * k, A[1] * k, (from + span) * k, B[1] * k, (from + span) * k, C[1] * k, from * k, D[1] * k], color); };
        side([-a, b], [a, b], [s, 0, c], w, x + z); side([a, -b], [-a, -b], [-s, 0, -c], w, x - z); side([a, b], [a, -b], [c, 0, -s], d, z + 0.5); side([-a, -b], [-a, b], [-c, 0, s], d, z + x);
        const up = [-tilt * s / tl, 1 / tl, -tilt * c / tl], A = put(-a, b, h), B = put(a, b, h), C = put(a, -b, h), D = put(-a, -b, h), o = (x + z) * k; this.quad(A, B, C, D, up, [o, o, o + w * k, o, o + w * k, o + long * k, o, o + long * k], color);
        if (y > 2.2 || rise) this.quad(put(-a, -b, 0), put(a, -b, 0), put(a, b, 0), put(-a, b, 0), up.map((v) => -v), [o, o, o + w * k, o, o + w * k, o + long * k, o, o + long * k], color);
      }
      gable({ x, y, z, w, h, d, turn }, size, color) { const c = Math.cos(turn), s = Math.sin(turn), k = 1 / size; for (const e of [1, -1]) { const put = (v, t) => [x + e * w / 2 * c + v * s, y + t, z - e * w / 2 * s + v * c], at = this.pos.length / 3; for (const [v, t] of e > 0 ? [[d / 2, 0], [-d / 2, 0], [0, h]] : [[-d / 2, 0], [d / 2, 0], [0, h]]) { this.pos.push(...put(v, t)); this.nor.push(e * c, 0, -e * s); this.col.push(color.r, color.g, color.b); this.uv.push(v * k, (y + t) * k); } this.list.push(at, at + 1, at + 2); for (let i = 0; i < 3; i++) { this.pos.push(this.pos[(at + i) * 3] - e * c * 0.14, this.pos[(at + i) * 3 + 1], this.pos[(at + i) * 3 + 2] + e * s * 0.14); this.nor.push(-e * c, 0, e * s); this.col.push(color.r, color.g, color.b); this.uv.push(this.uv[(at + i) * 2], this.uv[(at + i) * 2 + 1]); } this.list.push(at + 3, at + 5, at + 4); } } // and the inside
      tube(points, r, sides, color, size = 1, cap = false) { // round bars, posts and logs
        const ring = []; let long = 0; points.forEach((p, i) => { const q = points[Math.min(points.length - 1, i + 1)], o = points[Math.max(0, i - 1)], way = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), a = new THREE.Vector3(Math.abs(way.y) > 0.9 ? 1 : 0, Math.abs(way.y) > 0.9 ? 0 : 1, 0).cross(way).normalize(), b = way.clone().cross(a); if (i) long += Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]); ring.push(this.pos.length / 3);
          for (let k = 0; k <= sides; k++) { const t = k / sides * PI * 2, n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t)), R = Array.isArray(r) ? r[i] : r; this.pos.push(p[0] + n.x * R, p[1] + n.y * R, p[2] + n.z * R); this.nor.push(n.x, n.y, n.z); this.uv.push(k / sides * Math.max(1, Math.round(6.28 * R / size)), long / size); this.col.push(color.r, color.g, color.b); } });
        for (let i = 1; i < points.length; i++) for (let k = 0; k < sides; k++) { const a = ring[i - 1] + k, b = a + 1, c = ring[i] + k, d = c + 1; this.list.push(a, b, c, b, d, c); }
        if (cap) for (const end of [0, points.length - 1]) { const p = points[end], at = this.pos.length / 3, q = points[end ? end - 1 : 1], n = new THREE.Vector3(p[0] - q[0], p[1] - q[1], p[2] - q[2]).normalize(), first = ring[end]; this.pos.push(...p); this.nor.push(n.x, n.y, n.z); this.uv.push(0.5, 0.5); this.col.push(1.5, 1.2, 0.9); for (let k = 0; k <= sides; k++) { this.pos.push(...this.pos.slice((first + k) * 3, (first + k) * 3 + 3)); this.nor.push(n.x, n.y, n.z); this.uv.push(0.5, 0.5); this.col.push(1.5, 1.2, 0.9); if (k < sides) this.list.push(...(end ? [at, at + 1 + k, at + 2 + k] : [at, at + 2 + k, at + 1 + k])); } }
      }
      mesh(material, extra) { const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); for (const [name, data, size] of extra || []) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size)); g.setIndex(this.list); g.computeBoundingSphere(); const mesh = new THREE.Mesh(g, material); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh; }
    }
    const skins = {}, skin = (name) => skins[name] ??= (() => {
      const [file, , color, rough] = LOOKS[name] || LOOKS.metal;
      const material = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: ['metal', 'relay'].includes(name) ? 0.35 : 0, color: file ? 0xffffff : color }));
      if (LOOKS[name]?.[4]) material.color.setRGB(...LOOKS[name][4]);
      if (file) { material.map = photo(file, true, color); if (file !== 'plaid') { material.normalMap = photo(file + '-n', false); material.normalMap.userData.packed = true; } }
      return dress(material, { stains: file ? 0.34 : 0.22, extra: file && file !== 'plaid' ? (shader) => { // the blue part of the map is roughness
        shader.fragmentShader = shader.fragmentShader.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz; mapN.xy = mapN.xy * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));')
          .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz; mapN.xy = mapN.xy * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * (0.45 + 0.6 * texture2D(normalMap, vNormalMapUv).b);\n#include <roughnessmap_fragment>'.replace('#include <roughnessmap_fragment>', ''));
      } : undefined });
    })();
    // An open grating that light falls through.
    const grid = setUp((() => { const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); canvas.width = canvas.height = 64; ctx.fillStyle = '#fff'; for (let i = 0; i < 64; i += 16) { ctx.fillRect(i, 0, 5, 64); } ctx.fillRect(0, 0, 64, 5); return new THREE.CanvasTexture(canvas); })(), true);
    const grating = own(new THREE.MeshStandardMaterial({ vertexColors: true, map: grid, alphaTest: 0.4, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide, color: 0xd6dad8 })); dress(grating, { stains: 0.2 });

    function town() {
      const piles = new Map(), pile = (name, x, z) => { const key = name + '|' + Math.floor(x / 160) + '|' + Math.floor(z / 160); if (!piles.has(key)) piles.set(key, new Pile()); return piles.get(key); }, steel = new THREE.Color(0.5, 0.52, 0.53);
      const windows = { pile: new Pile(), lit: [] }, glass = new Map(), bulbs = new Pile(), white = new THREE.Color(1, 1, 1);
      const plateQuad = (to, d, out) => { const c = Math.cos(d.turn), s = Math.sin(d.turn), put = (u, t) => [d.x + u * c + s * out, d.y + t, d.z - u * s + c * out]; to.quad(put(-d.w / 2, 0), put(d.w / 2, 0), put(d.w / 2, d.h), put(-d.w / 2, d.h), [s, 0, c], [0, 0, 1, 0, 1, 1, 0, 1], white); };
      for (const d of land.draw) {
        const base = LOOKS[d.look], size = base?.[1] || 1, c = Math.cos(d.turn), s = Math.sin(d.turn), put = (u, t, v) => [d.x + u * c + v * s, d.y + t, d.z - u * s + v * c]; tint.set(0xffffff); if (d.tint !== undefined) tint.set(d.tint); if (d.look === 'metal' && d.tint !== undefined) tint.multiplyScalar(1.9);
        if (d.look === 'void') continue;
        if (d.look === 'window') { const m = pile('painted', d.x, d.z), trim = new THREE.Color(0.5, 0.48, 0.43), edge = (u, t, w, h, o) => { const [x, y, z] = put(u, t, o / 2); m.box({ x, y, z, w, h, d: o, turn: d.turn }, 1, trim); }; edge(0, -0.1, d.w + 0.26, 0.1, 0.2); edge(0, d.h, d.w + 0.22, 0.14, 0.13); for (const e of [-1, 1]) edge(e * (d.w / 2 + 0.05), 0, 0.1, d.h, 0.1); plateQuad(windows.pile, d, 0.035); for (let i = 0; i < 4; i++) windows.lit.push(d.lit || 0, d.w, d.h, (d.x * 7.3 + d.z * 3.1 + d.y) % 10); }
        else if (d.look === 'shopglass') { if (!glass.has(d.inside)) glass.set(d.inside, { pile: new Pile(), room: [] }); const g = glass.get(d.inside); plateQuad(g.pile, d, 0.03); for (let i = 0; i < 4; i++) g.room.push(d.w, d.h); }
        else if (d.look === 'bulb') bulbs.quad(put(-d.w / 2, 0, d.d / 2), put(-d.w / 2, 0, -d.d / 2), put(d.w / 2, 0, -d.d / 2), put(d.w / 2, 0, d.d / 2), [0, -1, 0], [0, 0, 1, 0, 1, 1, 0, 1], d.cool ? new THREE.Color(5, 5.6, 6) : new THREE.Color(7, 4.6, 2.2));
        else if (d.look === 'ladder') { tint.set(d.tint).multiplyScalar(1.5); const m = pile('metal', d.x, d.z); for (const u of [-0.23, 0.23]) m.tube([put(u, 0, 0), put(u, d.h + 0.25, 0)], 0.022, 6, tint); for (let y = 0.2; y < d.h; y += 0.3) m.tube([put(-0.23, y, 0), put(0.23, y, 0)], 0.015, 5, tint); }
        else if (d.ladder === 'pipe') pile('metal', d.x, d.z).tube([put(0, 0, 0), put(0, d.h, 0)], 0.065, 8, tint);
        else if (d.look === 'stair') { const n = Math.round(Math.abs(d.rise) / 0.22), m = pile('metal', d.x, d.z); tint.set(d.tint).multiplyScalar(1.5); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, [x, y, z] = put(0, d.rise * t + (d.rise > 0 ? -0.02 : 0.02), (t - 0.5) * d.d); m.box({ x, y, z, w: d.w, h: 0.04, d: d.d / n * 1.05, turn: d.turn }, 1, tint); } for (const u of [-d.w / 2, d.w / 2]) { const [x, , z] = put(u, 0, 0); m.box({ x, y: d.y - 0.08, z, w: 0.04, h: 0.2, d: d.d, turn: d.turn, rise: d.rise }, 1, tint); } }
        else if (d.kind === 'rail' && d.h > 0.5) { const long = Math.max(d.w, d.d), flip = d.d > d.w, at = (u, t) => flip ? put(0, t, u) : put(u, t, 0), m = pile('metal', d.x, d.z), n = Math.max(1, Math.round(long / 1.3)); for (const [t, r] of [[d.h, 0.028], [d.h * 0.52, 0.016], [0.08, 0.016]]) m.tube([at(-long / 2, t), at(long / 2, t)], r, 6, tint); for (let i = 0; i <= n; i++) m.tube([at(-long / 2 + long * i / n, 0), at(-long / 2 + long * i / n, d.h)], 0.02, 6, tint); }
        else if (d.kind === 'grate' && d.look === 'metal') { pile('grating', d.x, d.z).box({ ...d, y: d.y + d.h - 0.04, h: 0.04 }, 0.36, tint); if (Math.max(d.w, d.d) > 2) { const m = pile('metal', d.x, d.z); for (const e of [-1, 1]) { const [x, , z] = put(d.w > d.d ? 0 : e * d.w / 2, 0, d.w > d.d ? e * d.d / 2 : 0); m.box({ x, y: d.y, z, w: d.w > d.d ? d.w : 0.05, h: d.h, d: d.w > d.d ? 0.05 : d.d, turn: d.turn }, 1, tint); } } }
        else if (d.look === 'log') { const lie = d.d > 1; pile('bark', d.x, d.z).tube(lie ? [put(0, d.h / 2, -d.d / 2), put(0, d.h / 2, d.d / 2)] : d.w > 1.5 ? [put(-d.w / 2, 0.08, 0), put(d.w / 2, 0.08, 0)] : [put(0, 0, 0), put(0, d.h, 0)], (lie ? d.h : Math.min(d.w, d.d)) / 2 * 1.02, 12, white, 1.2, true); }
        else if (d.look === 'logs' && d.w < 0.3 && d.d < 0.3) pile('bark', d.x, d.z).tube([put(0, 0, 0), put(0, d.h, 0)], d.w / 2, 9, white, 1.2, true);
        else if (d.look === 'guard') { const m = pile('metal', d.x, d.z), shade = new THREE.Color(1.5, 1.52, 1.5); for (const [t, o] of [[0.03, 0.03], [0.1, -0.02], [0.16, 0.02], [0.22, -0.02], [0.29, 0.03]]) m.box({ x: d.x + c * o, y: d.y + t - 0.035, z: d.z - s * o, w: 0.03, h: 0.075, d: d.d, turn: d.turn, rise: d.rise }, 1, shade); }
        else if (d.look === 'tank') { const m = pile('deck', d.x, d.z), r = d.w / 2, wood = new THREE.Color(0.75, 0.72, 0.7); m.tube([[d.x, d.y, d.z], [d.x, d.y + d.h - 1.4, d.z]], r, 28, wood, 2.2); pile('tin', d.x, d.z).tube([[d.x, d.y + d.h - 1.4, d.z], [d.x, d.y + d.h + 0.3, d.z]], [r + 0.35, 0.05], 28, white, 3); for (let y = 0.3; y < d.h - 1.5; y += 0.8) pile('metal', d.x, d.z).tube([[d.x, d.y + y, d.z], [d.x, d.y + y + 0.06, d.z]], r + 0.03, 28, steel); }
        else if (d.look === 'silo') { pile('tin', d.x, d.z).tube([[d.x, d.y, d.z], [d.x, d.y + d.h - 2, d.z]], d.w / 2, 32, white, 3); pile('tin', d.x, d.z).tube([[d.x, d.y + d.h - 2, d.z], [d.x, d.y + d.h, d.z]], [d.w / 2 + 0.2, 1.6], 32, white, 3); pile('metal', d.x, d.z).tube([[d.x, d.y + d.h - 0.01, d.z], [d.x, d.y + d.h, d.z]], 1.65, 20, steel, 1, true); }
        else if (d.look === 'dish') { const m = pile('metal', d.x, d.z), pts = [0, 0.12, 0.3, 0.6].map((v) => put(0, 1, v - 0.5)); m.tube(pts, [0.1, 0.55, 0.85, 1], 20, new THREE.Color(1.6, 1.6, 1.55)); m.tube([...pts].reverse(), [0.99, 0.84, 0.54, 0.09], 20, new THREE.Color(1.2, 1.2, 1.2)); }
        else if (d.look === 'tv') { const m = pile('painted', d.x, d.z); m.box({ ...d, w: d.w, h: d.h, d: d.d }, 1, new THREE.Color(0.06, 0.06, 0.065)); }
        else if (d.gable) pile(d.look, d.x, d.z).gable(d, size, tint);
        else pile(d.look, d.x, d.z).box(d, size, tint);
      }
      // Cables and power lines.
      const line = (a, b, sag, r = 0.018) => { const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([lerp(a.x, b.x, t), lerp(a.y, b.y, t) - Math.sin(t * PI) * sag, lerp(a.z, b.z, t)]); } pile('metal', (a.x + b.x) / 2, (a.z + b.z) / 2).tube(pts, r, 5, new THREE.Color(0.16, 0.16, 0.17)); };
      for (const cable of land.cables) line(cable.a, cable.b, Math.min(1.1, Math.hypot(cable.a.x - cable.b.x, cable.a.z - cable.b.z) * 0.012), 0.024);
      land.poles.forEach((p, i, all) => { const q = all[(i + 1) % all.length]; if (Math.hypot(p.x - q.x, p.z - q.z) > 70) return; for (const u of [-0.95, 0, 0.95]) line({ x: p.x + Math.cos(p.turn) * u, y: p.y, z: p.z - Math.sin(p.turn) * u }, { x: q.x + Math.cos(q.turn) * u, y: q.y, z: q.z - Math.sin(q.turn) * u }, 1.1); });
      skins.bark = dress(own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: photo('v-bark', true, 0x5a4636), normalMap: photo('v-bark-n', false) })), { stains: 0.3 }); skins.grating = grating;
      for (const [key, item] of piles) item.mesh(skin(key.split('|')[0]));
      panes(windows, glass);
      const lampMaterial = own(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true, side: THREE.DoubleSide })); bulbs.mesh(lampMaterial).castShadow = false; lamps.bulbs = lampMaterial;
    }
    const lamps = {};

    // Windows upstairs: frames, curtains and a warm room when somebody is in.
    function panes(windows, glass) {
      const material = own(new THREE.MeshStandardMaterial({ roughness: 0.12, metalness: 0, color: 0xffffff }));
      const draw = (shader) => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 pane;\nvarying vec4 vPane; varying vec2 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = pane; vAt = uv;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPane; varying vec2 vAt; float frame; vec3 room;').replace('#include <map_fragment>', `{
            vec2 m = vAt * vPane.yz, e = min(m, vPane.yz - m); float px = fwidth(m.x) + 0.002;
            frame = 1.0 - smoothstep(0.06, 0.06 + px, min(e.x, e.y)); frame = max(frame, 1.0 - smoothstep(0.02, 0.02 + px, abs(m.x - vPane.y * 0.5))); frame = max(frame, 1.0 - smoothstep(0.02, 0.02 + px, abs(m.y - vPane.z * 0.52)));
            float folds = 0.75 + 0.25 * sin(m.x * 60.0 + sin(m.x * 17.0) * 2.0), open = 0.16 + 0.2 * vh(vec2(vPane.w, 2.0)), curtain = smoothstep(open + 0.02, open, min(vAt.x, 1.0 - vAt.x));
            vec3 tone = mix(vec3(1.0, 0.5, 0.19), vec3(0.75, 0.85, 1.0), step(0.86, vh(vec2(vPane.w, 5.0)))); room = tone * vPane.x * mix(0.55 + 0.5 * vAt.y, 0.8 * folds, curtain);
            diffuseColor.rgb = mix(mix(vec3(0.018, 0.022, 0.026), vec3(0.3, 0.28, 0.25) * folds, curtain * 0.35), vec3(0.42, 0.4, 0.36), frame); }`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.06, 0.7, frame);\n').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += room * (1.0 - frame) * glow * 0.8;');
      };
      draw.key = 'pane'; dress(material, { stains: 0, extra: draw }); windows.pile.mesh(material, [['pane', windows.lit, 4]]).castShadow = false;
      for (const [inside, { pile, room }] of glass) {
        const picture = photo(inside === 'store' ? 'v-in-store' : inside, true, inside === 'in-market' ? 0xc9c4b4 : 0x8a5a30, { edge: true }), front = own(new THREE.MeshStandardMaterial({ roughness: 0.05, color: 0x0a0c0e }));
        // The room stands three metres behind the glass and moves with the eye.
        const depth = (shader) => {
          shader.uniforms.inside = { value: picture };
          shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 room;\nvarying vec2 vRoom, vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoom = room; vAt = uv;');
          shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D inside; varying vec2 vRoom, vAt;').replace('#include <emissivemap_fragment>', `{
            vec3 n = normalize(vFacing), side = vec3(n.z, 0.0, -n.x), ray = normalize(vWhere - cameraPosition); vec3 r = vec3(dot(ray, side), ray.y, max(0.05, -dot(ray, n)));
            vec2 size = vec2(vRoom.x, vRoom.y * 1.25), p = (vAt - vec2(0.5, 0.45)) * vRoom; float t = 3.2 / r.z; vec2 wall = (size * 0.5 * sign(r.xy) - p) / (r.xy + sign(r.xy) * 1e-4); float hit = min(t, min(wall.x, wall.y)), k = clamp(hit / t, 0.0, 1.0); vec2 q = (p + r.xy * hit) / size;
            vec3 c = texture2D(inside, clamp(q * mix(0.86, 1.0, k) + 0.5, 0.01, 0.99)).rgb * (k > 0.999 ? 1.0 : 0.35 + 0.5 * k); totalEmissiveRadiance += c * (0.35 + 0.75 * glow); }`);
        };
        depth.key = 'shop'; dress(front, { stains: 0, wet: 0, extra: depth }); pile.mesh(front, [['room', room, 2]]).castShadow = false;
      }
    }

    // --- Signs: all lettering on one sheet ---
    function signs() {
      const W = 2048, H = light ? 2048 : 4096, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); canvas.width = W; canvas.height = H;
      const FONTS = { bold: '700 {}px "Arial Narrow", Arial, sans-serif', heavy: 'italic 900 {}px "Arial Black", Arial, sans-serif', wide: '800 {}px Georgia, "Times New Roman", serif', board: '800 {}px "Arial Narrow", Impact, sans-serif' };
      let x = 0, y = 0, row = 0; const solid = { pile: new Pile(), glow: [] }, neon = new Pile(), white = new THREE.Color(1, 1, 1);
      const list = [...land.signs].sort((a, b) => Number(Boolean(b.tall)) - Number(Boolean(a.tall)));
      for (const item of list) {
        const px = item.tall ? 900 / item.h : Math.min(150 / item.h, 1200 / item.w), w = Math.ceil(item.w * px), h = Math.ceil(item.h * px);
        if (x + w > W) { x = 0; y += row + 4; row = 0; } if (y + h > H) break; row = Math.max(row, h);
        ctx.save(); ctx.translate(x, y); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
        if (item.back !== undefined) { ctx.fillStyle = typeof item.back === 'number' ? '#' + item.back.toString(16).padStart(6, '0') : item.back; ctx.fillRect(0, 0, w, h); const shade = ctx.createLinearGradient(0, 0, 0, h); shade.addColorStop(0, '#ffffff18'); shade.addColorStop(1, '#00000030'); ctx.fillStyle = shade; ctx.fillRect(0, 0, w, h); }
        if (item.stripe) { ctx.fillStyle = item.stripe; ctx.fillRect(0, h * 0.82, w, h * 0.1); }
        ctx.fillStyle = item.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const font = (n) => FONTS[item.font || 'bold'].replace('{}', n);
        if (item.tall) { const each = h / item.text.length, n = Math.min(each * 0.95, w * 1.05); ctx.font = font(n); [...item.text].forEach((letter, i) => ctx.fillText(letter, w / 2, each * (i + 0.5))); }
        else { let n = h * (item.stripe ? 0.66 : 0.74); ctx.font = font(n); const wide = ctx.measureText(item.text).width; if (wide > w * 0.94) { n *= w * 0.94 / wide; ctx.font = font(n); } if (item.neon) { ctx.shadowColor = item.ink; ctx.shadowBlur = h * 0.12; ctx.lineWidth = h * 0.035; ctx.strokeStyle = item.ink; ctx.strokeText(item.text, w / 2, h * 0.54); ctx.globalAlpha = 0.3; } ctx.fillText(item.text, w / 2, h * (item.stripe ? 0.46 : 0.54)); }
        ctx.restore();
        const c = Math.cos(item.turn), s = Math.sin(item.turn), put = (u, t) => [item.x + u * c + s * 0.012, item.y + t, item.z - u * s + c * 0.012], uv = [x / W, 1 - (y + h) / H, (x + w) / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H, x / W, 1 - y / H], to = item.neon ? neon : solid.pile;
        to.quad(put(-item.w / 2, -item.h / 2), put(item.w / 2, -item.h / 2), put(item.w / 2, item.h / 2), put(-item.w / 2, item.h / 2), [s, 0, c], uv, white); if (!item.neon) for (let i = 0; i < 4; i++) solid.glow.push(item.glow || 0); x += w + 4;
      }
      const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const material = own(new THREE.MeshStandardMaterial({ map, roughness: 0.45 })), shine = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float shine;\nvarying float vShine;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShine = shine;'); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShine;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vShine * glow * 0.9;'); };
      shine.key = 'sign'; dress(material, { stains: 0.15, extra: shine }); solid.pile.mesh(material, [['shine', solid.glow, 1]]).castShadow = false;
      const tubes = own(new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: new THREE.Color(1.9, 1.5, 1.5) })); neon.mesh(tubes).castShadow = false;
    }

    // --- The forest -------------------------------------------------------
    // Firs near by are stems with photographed boughs. Far ones are cards.
    const boughMap = photo('v-bough', true, 0x2f4a2a, { edge: true }), forest = { near: [], mid: [], far: [], at: new THREE.Vector3(1e9, 0, 0) };
    function fir(seed, count, wide) {
      const random = dice(seed), pos = [], nor = [], uv = [], col = [], list = [], slim = [0.2, 0.155, 0.18][seed % 3], bare = [0.08, 0.26, 0.14][seed % 3];
      for (let n = 0; n < count; n++) {
        const h = bare + (1 - bare) * ((n + random() * 0.8) / count) ** 0.82 * 0.975, angle = n * 2.39996 + random() * 0.7, reach = (slim * (1 - h) ** 0.86 + 0.03) * (0.75 + random() * 0.5), lift = lerp(-0.15, 0.55, h) + (random() - 0.5) * 0.2, c = Math.cos(angle), s = Math.sin(angle), w = reach * wide, at = pos.length / 3, roll = (random() - 0.5) * 0.9;
        for (let i = 0; i <= 3; i++) { const t = i / 3, out = reach * t, y = h + reach * (lift * t - 0.75 * t * t); for (const e of [-1, 1]) { const side = e * w * 0.5, hang = -Math.abs(side) * 0.35 + side * roll * 0.5; pos.push(c * out - s * side, y + hang, s * out + c * side); const n2 = new THREE.Vector3(c * (0.35 + t * 0.6), 0.75, s * (0.35 + t * 0.6)).normalize(); nor.push(n2.x, n2.y, n2.z); uv.push(t, e * 0.5 + 0.5); const dark = (0.42 + 0.58 * t) * (0.7 + 0.3 * h); col.push(dark, dark, dark); } if (i < 3) { const a = at + i * 2; list.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      }
      const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(list); return g;
    }
    function woods() {
      const sway = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, wind;').replace('#include <begin_vertex>', `#include <begin_vertex>
          { float phase = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z; transformed.xz += vec2(sin(time * 1.1 + phase), cos(time * 0.9 + phase)) * position.y * position.y * 0.006 * wind; transformed.y += sin(time * 2.3 + phase + position.x * 60.0) * 0.0016 * wind * length(position.xz) * 12.0; }`); };
      sway.key = 'fir';
      const needles = own(new THREE.MeshStandardMaterial({ map: boughMap, alphaTest: 0.34, side: THREE.DoubleSide, vertexColors: true, roughness: 0.85 })), stem = own(new THREE.CylinderGeometry(0.0008, 0.0185, 1, 8, 3, true)); stem.translate(0, 0.5, 0);
      dress(needles, { stains: 0.2, up: false, extra: sway });
      needles.shadowSide = THREE.DoubleSide;
      const kinds = [5, 6, 7], cards = ['fir-0', 'fir-1', 'fir-2'], most = { near: light ? 60 : 330, mid: light ? 220 : 1500 };
      kinds.forEach((seed, kind) => {
        for (const [set, count, wide] of [['near', light ? 80 : 210, 0.78], ['mid', light ? 34 : 74, 1.12]]) {
          const boughs = own(new THREE.InstancedMesh(fir(seed, count, wide), needles, most[set])), trunk = own(new THREE.InstancedMesh(stem, skins.bark, most[set]));
          for (const mesh of [boughs, trunk]) { mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = set === 'near'; mesh.receiveShadow = set === 'near'; scene.add(mesh); } boughs.setColorAt(0, new THREE.Color(1, 1, 1)); forest[set].push({ boughs, trunk });
        }
        const map = photo(cards[kind], true, 0x2c4228, { edge: true }), shape = own(new THREE.PlaneGeometry(1, 1)); shape.translate(0, 0.5, 0);
        const paper = own(new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: map }, gain: U.treeGain, haze: U.haze, thick: U.thick, sunWay: U.sunWay, sunTint: U.sunTint, skyMap: U.skyMap, skyGain: U.skyGain, skyTurn: U.skyTurn, skyReal: U.skyReal },
          vertexShader: 'varying vec2 vAt; varying vec3 vWhere; varying float vTone; void main() { vAt = uv; vec3 base = instanceMatrix[3].xyz; vec2 size = vec2(instanceMatrix[0].x, instanceMatrix[1].y); vTone = instanceMatrix[2].z; vec3 to = cameraPosition - base; vec3 side = normalize(vec3(to.z, 0.0, -to.x)); vWhere = base + side * position.x * size.x * (vTone > 1.0 ? -1.0 : 1.0) + vec3(0.0, position.y * size.y, 0.0); gl_Position = projectionMatrix * viewMatrix * vec4(vWhere, 1.0); }',
          fragmentShader: `uniform sampler2D map, skyMap; uniform vec3 gain, haze, sunWay, sunTint; uniform float thick, skyGain, skyTurn, skyReal; varying vec2 vAt; varying vec3 vWhere; varying float vTone;
            void main() { vec4 c = texture2D(map, vAt); if (c.a < 0.42) discard; gl_FragColor = vec4(c.rgb * gain * vTone * (0.62 + 0.5 * vAt.y), 1.0); ${hazeGLSL}
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }` }));
        const far = own(new THREE.InstancedMesh(shape, paper, land.trees.length)); far.count = 0; far.frustumCulled = false; scene.add(far); forest.far.push(far);
      });
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), shade = new THREE.Color();
    function plant(camera) {
      const { x, z } = camera.position; if (Math.hypot(x - forest.at.x, z - forest.at.z) < 7) return; forest.at.copy(camera.position);
      const near = light ? 34 : 62, mid = light ? 90 : 190, counts = { near: [0, 0, 0], mid: [0, 0, 0], far: [0, 0, 0] };
      for (const t of land.trees) {
        const d = Math.hypot(t.x - x, t.z - z), set = d < near ? 'near' : d < mid ? 'mid' : 'far', i = counts[set][t.kind];
        if (set !== 'far' && i < forest[set][t.kind].boughs.instanceMatrix.count) { const s = t.tall; M.compose(P.set(t.x, t.y, t.z), Q.setFromAxisAngle(UP, t.turn), S.set(s, s, s)); const { boughs, trunk } = forest[set][t.kind]; boughs.setMatrixAt(i, M); trunk.setMatrixAt(i, M); const v = 0.78 + (t.turn * 13 % 1) * 0.42; boughs.setColorAt(i, shade.setRGB(v * (0.9 + (t.turn * 7 % 1) * 0.22), v, v * 0.94)); counts[set][t.kind]++; }
        else { const k = counts.far[t.kind]++, wide = t.tall * [0.44, 0.46, 0.43][t.kind], tone = 0.78 + (t.turn * 13 % 1) * 0.42; M.makeScale(wide, t.tall * 1.02, tone); M.setPosition(t.x, t.y - 0.3, t.z); forest.far[t.kind].setMatrixAt(k, M); }
      }
      for (let k = 0; k < 3; k++) { for (const set of ['near', 'mid']) for (const mesh of Object.values(forest[set][k])) { mesh.count = counts[set][k]; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } forest.far[k].count = counts.far[k]; forest.far[k].instanceMatrix.needsUpdate = true; }
    }

    // Grass, ferns and bushes exist only around the camera. Their places come
    // from the ground itself, so they are the same on every visit.
    const tuftMap = photo('v-tufts', true, 0x4d6a30, { edge: true }), carpet = { at: new THREE.Vector3(1e9, 0, 0), plants: [] };
    function meadow() {
      const pos = [], uv = [], nor = [], list = []; for (const a of [0.2, 1.25, 2.3]) { const at = pos.length / 3, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5; pos.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); uv.push(0, 0.01, 1, 0.01, 1, 0.94, 0, 0.94); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); list.push(at, at + 1, at + 2, at, at + 2, at + 3); }
      const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(list);
      const m = own(new THREE.MeshStandardMaterial({ map: tuftMap, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9, color: new THREE.Color(1.5, 1.5, 1.15) }));
      const blow = (shader) => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float time, wind;\nvarying float vRoot;').replace('#include <uv_vertex>', '#include <uv_vertex>\n{ float pick = floor(fract(instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 5.1) * 2.0); vMapUv.x = (vMapUv.x * 0.97 + 0.015 + pick) * 0.25; }').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoot = position.y; { float f = time * 1.7 + instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.3; transformed.xz += vec2(sin(f), cos(f * 0.8)) * position.y * 0.09 * wind; }'); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRoot;').replace('#include <alphatest_fragment>', 'diffuseColor.rgb *= 0.7 + 0.4 * vRoot;\n#include <alphatest_fragment>'); };
      blow.key = 'tuft'; dress(m, { stains: 0.5, up: false, extra: blow });
      carpet.grass = own(new THREE.InstancedMesh(g, m, light ? 1400 : 7000)); carpet.grass.count = 0; carpet.grass.frustumCulled = false; carpet.grass.receiveShadow = true; scene.add(carpet.grass);
    }
    const pick = (i, j, k) => { const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return h - Math.floor(h); };
    function sprout(camera) {
      const { x, z } = camera.position; if (Math.hypot(x - carpet.at.x, z - carpet.at.z) < 3) return; carpet.at.copy(camera.position);
      const { GRID, STEP, HALF, roadFar, natural } = land, road = (a, b) => roadFar[clamp(Math.round((b + HALF) / STEP), 0, GRID - 1) * GRID + clamp(Math.round((a + HALF) / STEP), 0, GRID - 1)], yard = (a, b) => (Math.abs(a) < 62 && b > 306 && b < 540) || (Math.abs(a + 368) < 48 && Math.abs(b - 34) < 67) || (Math.abs(a - 62) < 28 && Math.abs(b - 248) < 28) || (Math.abs(a + 52) < 5.2 && Math.abs(b + 221) < 6.6) || (Math.abs(a - 428) < 18 && Math.abs(b + 384) < 18);
      const cell = light ? 1.3 : 0.82, R = light ? 22 : 33, n = Math.ceil(R / cell), ci = Math.floor(x / cell), cj = Math.floor(z / cell); let count = 0;
      for (let j = cj - n; j <= cj + n; j++) for (let i = ci - n; i <= ci + n; i++) {
        const a = (i + pick(i, j, 1)) * cell, b = (j + pick(i, j, 2)) * cell, d = Math.hypot(a - x, b - z); if (d > R || count >= carpet.grass.instanceMatrix.count) continue;
        const thick = fbm(a / 21 + 3, b / 21, 2); if (pick(i, j, 3) > clamp((thick - 0.3) * 2.6) * (d > R * 0.7 ? 0.5 : 1)) continue; if (road(a, b) < 6.4 || yard(a, b)) continue; const y = land.grid(a, b); if (y < 0.9) continue;
        const s = (0.16 + pick(i, j, 4) * 0.28) * (0.6 + thick * 0.8); M.compose(P.set(a, y - 0.03, b), Q.setFromAxisAngle(UP, pick(i, j, 5) * 6.28), S.set(s * 1.5, s * 1.25, s * 1.5)); carpet.grass.setMatrixAt(count++, M);
      }
      carpet.grass.count = count; carpet.grass.instanceMatrix.needsUpdate = true;
      if (!carpet.plants.length) return; const C = 3.1, F = light ? 30 : 58, m = Math.ceil(F / C), pi = Math.floor(x / C), pj = Math.floor(z / C), counts = carpet.plants.map(() => 0);
      for (let j = pj - m; j <= pj + m; j++) for (let i = pi - m; i <= pi + m; i++) {
        const a = (i + pick(i, j, 11)) * C, b = (j + pick(i, j, 12)) * C; if (Math.hypot(a - x, b - z) > F) continue; const thick = fbm(a / 34 + 8, b / 34 + 4, 2); if (pick(i, j, 13) > (thick - 0.28) * 2.4 || road(a, b) < 8 || yard(a, b)) continue; const y = land.grid(a, b); if (y < 1) continue;
        const which = Math.floor(pick(i, j, 14) * 1.6 * carpet.plants.length) % carpet.plants.length, item = carpet.plants[which], k = counts[which]; if (k >= item.mesh[0].instanceMatrix.count) continue; counts[which]++; const s = item.size * (0.7 + pick(i, j, 15) * 0.7); M.compose(P.set(a, y - 0.04, b), Q.setFromAxisAngle(UP, pick(i, j, 16) * 6.28), S.set(s, s, s)); for (const mesh of item.mesh) mesh.setMatrixAt(k, M);
      }
      carpet.plants.forEach((item, i) => { for (const mesh of item.mesh) { mesh.count = counts[i]; mesh.instanceMatrix.needsUpdate = true; } });
    }
    // One named part of a model as [shape, material] pairs.
    function parts(model, name) { const node = model.getObjectByName(name), out = []; node?.traverse((item) => { if (item.isMesh) out.push([item.geometry, item.material]); }); return out; }
    async function nature() {
      const plants = await models?.model?.(THREE, 'v-plants').catch(() => null), rocks = await models?.model?.(THREE, 'v-rocks').catch(() => null); if (finished) { plants?.userData.dispose(); rocks?.userData.dispose(); return; }
      if (plants) { own({ dispose: plants.userData.dispose }); const done = new Set(); for (const [name, size] of [['fern', 1.15], ['bush', 1.9], ['fern2', 1.5], ['bush2', 2.1]]) { const mesh = parts(plants, name).map(([g, m]) => { if (!done.has(m)) { done.add(m); m.side = THREE.DoubleSide; m.alphaTest = 0.35; m.metalness = 0; m.metalnessMap = null; dress(m, { stains: 0.3, up: false }); } const item = own(new THREE.InstancedMesh(g, m, 260)); item.count = 0; item.frustumCulled = false; item.castShadow = item.receiveShadow = true; scene.add(item); return item; }); if (mesh.length) carpet.plants.push({ mesh, size }); } carpet.at.x = 1e9; }
      const places = new Map(); for (const r of land.rocks) { if (!places.has(r.name)) places.set(r.name, []); places.get(r.name).push(r); }
      const done = new Set(), drawn = rocks ? null : own(new THREE.IcosahedronGeometry(0.75, 2)); if (rocks) own({ dispose: rocks.userData.dispose });
      for (const [name, list] of places) for (const [g, m] of rocks ? parts(rocks, name) : [[drawn, skin('stone')]]) { if (rocks && !done.has(m)) { done.add(m); m.metalness = 0; m.metalnessMap = null; dress(m, { stains: 0.3 }); } const mesh = own(new THREE.InstancedMesh(g, m, list.length)); list.forEach((r, i) => { M.compose(P.set(r.x, r.y, r.z), Q.setFromAxisAngle(UP, r.turn), S.set(r.size, r.size, r.size)); mesh.setMatrixAt(i, M); }); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); }
      const street = land.props.length ? await models?.model?.(THREE, 'v-street').catch(() => null) : null; if (street && !finished) { own({ dispose: street.userData.dispose }); for (const p of land.props) for (const [g, m] of parts(street, p.name)) { const mesh = new THREE.Mesh(g, m); mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = p.turn; mesh.scale.setScalar(p.size); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); } }
    }

    // --- Cars ---
    const garage = new Map(), HUBS = { pickup: 0.38, cruiser: 0.39, caravan: 0.33, porsche: 0.34 };
    function model(name) { if (!garage.has(name)) garage.set(name, (async () => { const item = await models?.model?.(THREE, 'car-' + name).catch(() => null); if (!item) return null; own({ dispose: item.userData.dispose }); for (const m of item.userData.looks) { m.envMapIntensity = 1.1; m.transparent = false; m.depthWrite = true; } return item; })()); return garage.get(name); }
    function plainCar(color) { const group = new THREE.Group(), body = own(new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 })), dark = own(new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.3 })); for (const [w, h, d, x, y, m] of [[4.2, 0.55, 1.74, 0, 0.62, body], [2, 0.5, 1.5, -0.2, 1.12, dark]]) { const mesh = new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), m); mesh.position.set(x, y, 0); mesh.castShadow = true; group.add(mesh); } for (const x of [1.25, -1.25]) for (const z of [0.78, -0.78]) { const mesh = new THREE.Mesh(own(new THREE.CylinderGeometry(0.32, 0.32, 0.2, 18)), dark); mesh.rotation.x = PI / 2; mesh.position.set(x, 0.32, z); group.add(mesh); } return group; }
    // A car as a group with its nose along +z, so it turns like its driver.
    async function car(name, color, near = true) {
      const source = await model(name), holder = new THREE.Group(), inner = new THREE.Group(); inner.rotation.y = -PI / 2; holder.add(inner); if (finished) return holder;
      if (!source) inner.add(plainCar(color ?? 0x8c1d1a)); else {
        const paints = new Map(); for (const part of near ? ['near', 'far'] : ['far']) { const node = source.getObjectByName(part)?.clone(); if (!node) continue; node.position.set(0, 0, 0); node.traverse((item) => { if (!item.isMesh) return; item.castShadow = part === 'near' || !near; item.receiveShadow = true; if (!paints.has(item.material)) { const m = own(item.material.clone()); if (name === 'porsche') m.color.multiplyScalar(0.72); else if (m.name === 'paint') m.color.multiply(new THREE.Color(color)); else m.color.multiplyScalar(0.75); paints.set(item.material, m); } item.material = paints.get(item.material); }); node.name = part; inner.add(node); }
        const well = new THREE.Mesh(own(new THREE.BoxGeometry(3.3, 0.4, 1.1)), own(new THREE.MeshBasicMaterial({ color: 0x040506 }))); well.position.y = 0.43; inner.add(well);
      }
      // The wheels are part of the body, so the corner near each hub is turned in the shader.
      if (source) { const near = inner.getObjectByName('near') || inner.getObjectByName('far'), spin = { value: 0 }, steer = { value: 0 }, sums = [0, 0, 0, 0], hub = { value: new THREE.Vector4(1.25, -1.25, HUBS[name] || 0.33, 0) }; near?.traverse((item) => { const p = item.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) if (p.getY(i) < 0.04) { const x = p.getX(i), k = x > 0 ? 0 : 2; sums[k] += x; sums[k + 1]++; } }); if (sums[1] && sums[3]) { hub.value.x = sums[0] / sums[1]; hub.value.y = sums[2] / sums[3]; }
        const turned = new Set(); near?.traverse((item) => { const m = item.material; if (!item.isMesh || turned.has(m)) return; turned.add(m); m.onBeforeCompile = (shader) => { Object.assign(shader.uniforms, { spin, steer, hub }); shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
          uniform float spin, steer; uniform vec4 hub;
          float corner(vec3 p, out vec3 c) { c = vec3(p.x > 0.0 ? hub.x : hub.y, hub.z, sign(p.z) * 0.74); return step(length(p.xy - c.xy), hub.z * 1.015) * step(0.5, abs(p.z)); }
          vec3 rolled(vec3 v, bool front) { float a = cos(spin), b = sin(spin); v.xy = vec2(v.x * a + v.y * b, v.y * a - v.x * b); if (front) { a = cos(steer); b = sin(steer); v.xz = vec2(v.x * a + v.z * b, v.z * a - v.x * b); } return v; }`).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 hubAt; float wheel = corner(position, hubAt); if (wheel > 0.5) objectNormal = rolled(objectNormal, position.x > 0.0);').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (wheel > 0.5) transformed = hubAt + rolled(position - hubAt, position.x > 0.0);'); }; m.customProgramCacheKey = () => 'wheels'; });
        holder.userData.roll = (angle, way) => { spin.value = angle % (PI * 2); steer.value = way * 0.9; };
      }
      holder.userData.far = (d) => { const a = inner.getObjectByName('near'), b = inner.getObjectByName('far'); if (a && b) { a.visible = d < 45; b.visible = !a.visible; } holder.visible = d < 420; };
      return holder;
    }
    const parked = [];
    async function park() { for (const item of land.cars) { if (finished) return; const group = await car(item.name, item.color); group.position.set(item.x, item.y, item.z); group.rotation.y = item.turn + PI / 2; scene.add(group); parked.push(group); } }

    // --- Lamps: a few real lights move to wherever the camera is ---
    const pool = [], halo = {};
    function lampPool() {
      for (let i = 0; i < (light ? 4 : 9); i++) { const item = new THREE.PointLight(0xffffff, 0, 10, 1.7); item.position.y = -50; scene.add(item); pool.push({ item, source: null, gain: 0 }); }
      const n = land.lights.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n); land.lights.forEach((l, i) => { pos.set([l.x, l.y, l.z], i * 3); shade.set(l.color); col.set([shade.r, shade.g, shade.b], i * 3); size[i] = 0.5 + Math.sqrt(l.power) * 0.42; });
      const g = own(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
      halo.material = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 1 }, tall: { value: 800 }, thick: U.thick }, vertexShader: 'attribute vec3 color; attribute float size; uniform float power, tall, thick; varying vec3 tint; void main() { vec4 p = viewMatrix * vec4(position, 1.0); float far = -p.z; tint = color * power * exp(-far * thick * 0.7) * smoothstep(0.6, 4.0, far); gl_Position = projectionMatrix * p; gl_PointSize = clamp(size * tall * 1.5 / far, 3.0, 420.0); }', fragmentShader: 'varying vec3 tint; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = dot(q, q); if (d > 1.0) discard; float a = pow(1.0 - sqrt(d), 2.6); gl_FragColor = vec4(tint * a * 0.55, a); }' }));
      const points = new THREE.Points(g, halo.material); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);
    }
    function shineNear(camera, dt, all) {
      const { x, y, z } = camera.position, best = land.lights.map((l) => { const d = Math.hypot(l.x - x, l.y - y, l.z - z); return [d - l.far * 0.5, l]; }).filter(([d]) => d < 70).sort((a, b) => a[0] - b[0]).slice(0, pool.length).map((a) => a[1]);
      for (const slot of pool) if (slot.source && !best.includes(slot.source)) { slot.gain = Math.max(0, slot.gain - dt * 3); if (!slot.gain) slot.source = null; }
      for (const l of best) if (!pool.some((s) => s.source === l)) { const slot = pool.find((s) => !s.source); if (!slot) break; slot.source = l; slot.gain = 0; slot.item.position.set(l.x, l.y, l.z); slot.item.color.set(l.color); slot.item.distance = l.far * 1.4; }
      for (const slot of pool) { if (slot.source && best.includes(slot.source)) slot.gain = Math.min(1, slot.gain + dt * 3); slot.item.intensity = slot.source ? slot.source.power * 1.7 * slot.gain * all : 0; }
    }

    // --- Rain ---
    const shower = {};
    function rain() {
      const n = light ? 700 : 2600, g = own(new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const seed = new Float32Array(n * 3), random = dice(31); for (let i = 0; i < n * 3; i++) seed[i] = random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 3)); g.instanceCount = n;
      shower.material = own(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time, haze: U.haze, power: { value: 1 }, drift: { value: new THREE.Vector3() } }, vertexShader: 'attribute vec3 seed; uniform float time; uniform vec3 drift; varying float a; void main() { vec3 box = vec3(26.0, 17.0, 26.0); vec3 p = seed * box; p.y -= time * (13.0 + seed.x * 4.0); p.x += time * 1.1; p = mod(p - cameraPosition, box) - box * 0.5; vec3 base = p + cameraPosition; vec3 dir = normalize(vec3(0.085, -1.0, 0.0) + drift); vec3 side = normalize(cross(dir, base - cameraPosition)); float far = length(p); vec3 at = base - dir * position.y * (0.28 + seed.z * 0.25) + side * position.x * (0.0016 + far * 0.00045); a = (1.0 - position.y) * 0.8 * smoothstep(0.7, 2.0, far) * smoothstep(13.0, 8.0, far); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }', fragmentShader: 'uniform vec3 haze; uniform float power; varying float a; void main() { gl_FragColor = vec4(haze * 1.5 + 0.06, a * 0.32 * power); }' }));
      const mesh = new THREE.Mesh(g, shower.material); mesh.frustumCulled = false; mesh.renderOrder = 6; scene.add(mesh); shower.mesh = mesh;
    }

    // --- Putting it together ---
    terrain(); roads(); lake(); town(); signs(); woods(); meadow(); lampPool(); rain();
    for (const name of ['rain', 'dusk', 'night', 'morning', 'day']) skyMaps[name] = null;
    async function skyFor(name) {
      if (skyMaps[name]) return skyMaps[name]; const bytes = await models?.bytes?.('v-sky-' + name + '.webp').catch(() => null); if (!bytes || finished) return null;
      let image = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { imageOrientation: 'flipY', colorSpaceConversion: 'none', ...(light ? { resizeWidth: 2048, resizeHeight: 550 } : {}) }); const map = own(new THREE.Texture(image)); own({ dispose: () => image.close() }); map.flipY = false; map.wrapS = THREE.RepeatWrapping; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true; const low = document.createElement('canvas'), ctx = low.getContext('2d', { willReadFrequently: true }); low.width = 64; low.height = 4; ctx.drawImage(image, 0, image.height * 0.12, image.width, image.height * 0.1, 0, 0, 64, 4); const px = ctx.getImageData(0, 0, 64, 4).data, sum = [0, 0, 0]; for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) { const c = (px[i + k] / 255) ** 2.2; sum[k] += Math.min(3, c / Math.max(0.004, 1 - c)) / 256; } map.userData.air = new THREE.Color(...sum); return skyMaps[name] = map;
    }
    const blank = setUp(new THREE.CanvasTexture(flat()), false);
    let mood = null;
    async function setMood(name) {
      const next = MOODS[name], map = await skyFor(next.sky); if (finished) return;
      mood = look.mood = next; look.name = name; U.skyMap.value = map || blank; skyMaterial.uniforms.real.value = map ? 1 : 0; U.skyGain.value = next.sky2; const az = next.heading, up = next.sun[1];
      U.skyTurn.value = next.sun[0] * PI * 2 - az; U.sunWay.value.set(Math.sin(az) * Math.cos(up), Math.sin(up), Math.cos(az) * Math.cos(up)); U.sunTint.value.set(next.light); U.haze.value.set(next.fog); if (map?.userData.air) U.haze.value.lerp(shade.copy(map.userData.air).multiplyScalar(next.sky2), 0.8); U.thick.value = next.thick; U.wet.value = next.wet; U.rainy.value = next.rain; U.glow.value = next.glow; U.wind.value = name === 'storm' ? 2.6 : next.rain ? 1.4 : 0.8; U.treeGain.value.set(next.light).lerp(new THREE.Color(1, 1, 1), 0.5).multiplyScalar(next.tree); skyMaterial.uniforms.mist.value = clamp(next.thick * 260);
      scene.fog.color.copy(U.haze.value); scene.fog.density = next.thick * 0.8; sun.color.set(next.light); sun.intensity = next.power; fill.color.set(next.fog).lerp(new THREE.Color(1, 1, 1), 0.3); fill.intensity = Math.max(next.sky2 < 0.3 ? 0.9 : 0.1, next.sky2 * 0.55); shower.mesh.visible = next.rain > 0; shower.material.uniforms.power.value = next.rain; halo.material.uniforms.power.value = next.lamps; lamps.bulbs.color.setScalar(next.lamps ? 1 : 0.12);
      if (!airs.has(name)) { const target = maker.fromScene(airScene, 0, 0.1, 100); airs.set(name, target); own(target); } airTarget = airs.get(name); scene.environment = airTarget.texture; scene.environmentIntensity = next.sky === 'night' ? 0.75 : 0.95;
    }
    // Everything the first picture needs, then the rest in the background.
    async function ready(progress = () => {}) {
      let done = 0; const work = loads.splice(0), total = work.length + 2, queue = work.slice(), lane = async () => { while (queue.length) { await queue.shift()().catch(() => {}); progress(++done / total); } };
      await Promise.all([lane(), lane(), lane(), lane(), lane(), lane(), nature().then(() => progress(++done / total), () => progress(++done / total))]);
      for (const map of Object.values(pics)) renderer.initTexture(map); park().catch(() => {}); progress(1);
    }
    const eye = new THREE.Vector3(), lastEye = new THREE.Vector3();
    function update(dt, camera, focus) {
      U.time.value += dt; camera.getWorldPosition(eye); dome.position.copy(eye);
      for (const t of tiles) { const d = Math.max(Math.abs(t.x - eye.x), Math.abs(t.z - eye.z)) - 96, want = t.steps[d < (light ? 20 : 70) ? 0 : d < 260 ? 1 : 2]; if (t.mesh.geometry !== want) t.mesh.geometry = want; }
      plant(camera); sprout(camera); shineNear(camera, dt, mood?.lamps ?? 1); halo.material.uniforms.tall.value = renderer.domElement.height / Math.tan(camera.fov * PI / 360) / 2;
      const step = 92 / 2048; sun.target.position.set(Math.round(focus.x / step) * step, focus.y, Math.round(focus.z / step) * step); sun.position.copy(sun.target.position).addScaledVector(U.sunWay.value, 130); for (const group of parked) group.userData.far(Math.hypot(group.position.x - eye.x, group.position.z - eye.z)); shower.material.uniforms.drift.value.copy(eye).sub(lastEye).multiplyScalar(dt > 0 ? -0.055 / Math.max(dt, 0.004) : 0).clampLength(0, 1.3); lastEye.copy(eye);
    }
    function dispose() { finished = true; maker.dispose(); for (const item of owned.reverse()) item.dispose?.(); scene.environment = null; }
    return { scene, uniforms: U, look, sun, dress, own, car, skin, Pile, photo, ready, setMood, update, dispose, MOODS };
  }

  // --- The finish: contact shading, light bloom, speed blur and a print ---
  function finish(THREE, renderer, { light = false } = {}) {
    if (light || !renderer.extensions.has('EXT_color_buffer_float')) return null;
    const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), plane = new THREE.PlaneGeometry(2, 2), quad = new THREE.Mesh(plane), half = { type: THREE.HalfFloatType, depthBuffer: false }; quad.frustumCulled = false;
    const picture = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); picture.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    const shade = new THREE.WebGLRenderTarget(4, 4, half), glows = [0, 1, 2, 3].map(() => [new THREE.WebGLRenderTarget(4, 4, half), new THREE.WebGLRenderTarget(4, 4, half)]);
    const make = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({ vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), ...more });
    const contact = make(`uniform sampler2D depthMap; uniform mat4 unproject; uniform vec2 texel; uniform float lens, aspect; varying vec2 vUv;
      vec3 at(vec2 uv) { vec4 p = unproject * vec4(vec3(uv, textureLod(depthMap, uv, 0.0).x) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() { vec3 p = at(vUv); float far = -p.z; if (far > 160.0) { gl_FragColor = vec4(1.0); return; }
        vec3 l = p - at(vUv - vec2(texel.x, 0.0)), r = at(vUv + vec2(texel.x, 0.0)) - p, b = p - at(vUv - vec2(0.0, texel.y)), t = at(vUv + vec2(0.0, texel.y)) - p, n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
        float turn = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), sum = 0.0, wide = 0.7 + far * 0.02;
        for (int i = 0; i < 14; i++) { float s = (float(i) + 0.5) / 14.0, reach = mix(0.06, 1.0, s * s) * wide, a = turn + float(i) * 2.39996; vec3 v = at(vUv + vec2(cos(a) / aspect, sin(a)) * reach * lens * 0.5 / far) - p; float d2 = dot(v, v); sum += max(0.0, dot(v, n) - 0.01 - 0.003 * far) * max(0.0, 1.0 - d2 / (wide * wide)) / (sqrt(d2) + 0.04); }
        gl_FragColor = vec4(clamp(1.0 - sum / 14.0 * 2.1, 0.0, 1.0), clamp(far / 160.0, 0.0, 1.0), 0.0, 1.0); }`, { depthMap: picture.depthTexture, unproject: new THREE.Matrix4(), texel: new THREE.Vector2(), lens: 1, aspect: 1 });
    const glow = make(`uniform sampler2D source; uniform vec2 direction; uniform float cut; varying vec2 vUv;
      void main() { vec3 sum = vec3(0.0); float total = 0.0; for (int i = -5; i <= 5; i++) { float w = exp(-float(i * i) / 10.0); vec3 c = min(textureLod(source, vUv + direction * float(i), 0.0).rgb, vec3(9.0)); if (cut > 0.0) c *= smoothstep(cut, cut + 0.9, max(c.r, max(c.g, c.b))); sum += c * w; total += w; } gl_FragColor = vec4(sum / total, 1.0); }`, { source: null, direction: new THREE.Vector2(), cut: 0 });
    const print = make(`uniform sampler2D picture, shade, g0, g1, g2, g3; uniform vec2 texel; uniform vec3 tone; uniform float seed, rush, hurt, fade, old, time; varying vec2 vUv;
      void main() { vec2 uv = vUv, q = uv - 0.5; float r2 = dot(q, q);
        if (old > 0.0) { float line = floor(uv.y * 240.0); uv.x += (fract(sin(line * 12.9 + floor(time * 24.0)) * 43758.5) - 0.5) * 0.004 * old + sin(uv.y * 9.0 + time * 3.0) * 0.0012 * old; }
        vec3 c = texture2D(picture, uv).rgb; vec2 here = texture2D(shade, uv).rg;
        if (rush > 0.01) { vec3 sum = c; float n = 1.0; float k = rush * smoothstep(0.03, 0.3, r2); for (int i = 1; i < 9; i++) { vec2 at = uv - q * float(i) / 9.0 * 0.075 * k; float w = smoothstep(0.008, 0.02, texture2D(shade, at).g) ; sum += min(texture2D(picture, at).rgb, vec3(6.0)) * w; n += w; } c = sum / n; }
        float ao = 0.0, total = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec2 s = textureLod(shade, uv + (vec2(float(x), float(y)) + 0.5) * texel, 0.0).rg; float w = exp(-abs(s.g - here.g) * 900.0) + 0.0001; ao += s.r * w; total += w; } ao /= total;
        float lit = max(c.r, max(c.g, c.b)); c *= mix(vec3(1.0), mix(vec3(0.2, 0.2, 0.22), vec3(1.0), ao), (1.0 - smoothstep(0.9, 1.6, lit)) * (1.0 - smoothstep(0.35, 0.95, here.g)));
        c += (texture2D(g0, uv).rgb * 0.3 + texture2D(g1, uv).rgb * 0.26 + texture2D(g2, uv).rgb * 0.22 + texture2D(g3, uv).rgb * 0.2) * vec3(1.0, 0.93, 0.88) * 0.6;
        c *= (1.0 - r2 * 0.62) * tone; c = mix(c, vec3(dot(c, vec3(0.3, 0.6, 0.1))) * vec3(1.1, 0.55, 0.5), hurt * smoothstep(0.05, 0.5, r2));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 g = gl_FragColor.rgb; g = mix(g, g * g * (3.0 - 2.0 * g), 0.22); float l = dot(g, vec3(0.3, 0.59, 0.11)); g = mix(vec3(l), g, 1.08); g = mix(g, g * vec3(0.93, 1.0, 1.04), (1.0 - l) * 0.35);
        if (old > 0.0) { g *= 1.0 - 0.12 * old * step(0.5, fract(uv.y * 240.0)); g += (fract(sin(dot(floor(uv * vec2(320.0, 240.0)) + floor(time * 24.0), vec2(12.98, 78.23))) * 43758.5) - 0.5) * 0.12 * old; }
        float noise = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453); gl_FragColor.rgb = (g + (noise - 0.5) * 0.026) * (1.0 - fade); }`, { picture: picture.texture, shade: shade.texture, g0: glows[0][0].texture, g1: glows[1][0].texture, g2: glows[2][0].texture, g3: glows[3][0].texture, texel: new THREE.Vector2(), tone: new THREE.Vector3(1, 1, 1), seed: 0, rush: 0, hurt: 0, fade: 0, old: 0, time: 0 }, { toneMapped: true });
    const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quad, flat); };
    return {
      set: print.uniforms, target: picture,
      setSize(w, h) { w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); if (picture.width === w && picture.height === h) return; picture.setSize(w, h); shade.setSize(w >> 1, h >> 1); glows.forEach((pair, i) => pair.forEach((t) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))))); },
      render(scene, camera) {
        renderer.setRenderTarget(picture); renderer.render(scene, camera);
        const c = contact.uniforms; c.unproject.value.copy(camera.projectionMatrixInverse); c.texel.value.set(1 / picture.width, 1 / picture.height); c.lens.value = camera.projectionMatrix.elements[5]; c.aspect.value = camera.aspect; pass(contact, shade);
        let from = picture; glows.forEach(([a, b], i) => { glow.uniforms.source.value = from.texture; glow.uniforms.cut.value = i ? 0 : 1.05; glow.uniforms.direction.value.set(1.2 / a.width, 0); pass(glow, b); glow.uniforms.source.value = b.texture; glow.uniforms.cut.value = 0; glow.uniforms.direction.value.set(0, 1.2 / a.height); pass(glow, a); from = a; });
        print.uniforms.texel.value.set(1 / shade.width, 1 / shade.height); print.uniforms.seed.value = (print.uniforms.seed.value + 17.3) % 911; pass(print, null);
      },
      dispose() { picture.depthTexture.dispose(); for (const t of [picture, shade, ...glows.flat()]) t.dispose(); for (const m of [contact, glow, print]) m.dispose(); plane.dispose(); },
    };
  }
  window.GosterValley = Object.freeze({ create, finish, MOODS });
})();
