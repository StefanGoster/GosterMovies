/* Optional private scenery for the store: photographs and models that live on
   this PC in .runtime/lot and never in Git. Without them every surface falls
   back to the drawing made in the browser. */
(() => {
  'use strict';

  const pictures = new Map(), most = 24 * 1024 * 1024;
  let names = null, waiting = null;

  async function bitmap(blob) {
    try { return await createImageBitmap(blob, { colorSpaceConversion: 'none' }); }
    catch { return createImageBitmap(blob); }
  }
  async function fetched(name) {
    const response = await fetch('/lot/' + name, { credentials: 'same-origin' });
    if (!response.ok) throw new Error('This scenery is unavailable.');
    return response;
  }
  // Which files this PC has. An empty list is normal.
  async function list() {
    if (names) return names;
    try { names = new Set(await (await fetched('')).json()); } catch { names = new Set(); }
    return names;
  }
  // Photographs are decoded before the room is built. The wait is bounded.
  function prepare(wait = 2500) {
    waiting ??= (async () => {
      const photos = [...await list()].filter((name) => name.endsWith('.webp') && !name.startsWith('v-')); // v- belongs to the valley, which loads its own
      await Promise.all(photos.map(async (name) => {
        try { pictures.set(name.slice(0, -5), await bitmap(await (await fetched(name)).blob())); } catch { /* Its drawing is used. */ }
      }));
    })();
    return Promise.race([waiting, new Promise((resolve) => setTimeout(resolve, wait))]);
  }

  const kinds = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

  // One self-contained GLB: meshes, flat node placement and embedded pictures.
  function parse(bytes) {
    const check = (valid) => { if (!valid) throw new Error('This model is unavailable.'); };
    const head = new DataView(bytes), u32 = (at) => head.getUint32(at, true);
    check(bytes.byteLength > 28 && bytes.byteLength <= most && u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === bytes.byteLength);
    const size = u32(12), start = size + 28;
    check(size <= 1 << 20 && start <= bytes.byteLength && u32(16) === 0x4e4f534a && u32(start - 4) === 0x004e4942);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
    check(doc.buffers.length === 1 && !doc.buffers[0].uri && (doc.images || []).every((image) => !image.uri));
    const view = (id) => {
      const item = doc.bufferViews[id], from = item.byteOffset ?? 0;
      check(!item.byteStride && Number.isSafeInteger(from) && from >= 0 && item.byteLength > 0 && start + from + item.byteLength <= bytes.byteLength);
      return [start + from, item.byteLength];
    };
    const array = (id) => {
      const item = doc.accessors[id], Type = kinds[item.componentType], [from, length] = view(item.bufferView), at = item.byteOffset ?? 0, count = item.count * widths[item.type];
      check(Type && !item.sparse && count > 0 && at + count * Type.BYTES_PER_ELEMENT <= length);
      return { data: new Type(bytes.slice(from + at, from + at + count * Type.BYTES_PER_ELEMENT)), width: widths[item.type], normalized: Boolean(item.normalized) };
    };
    return { doc, array, picture: (id) => { const [from, length] = view(doc.images[id].bufferView); return new Blob([new Uint8Array(bytes, from, length)], { type: doc.images[id].mimeType }); } };
  }

  async function model(THREE, name) {
    if (!(await list()).has(name + '.glb')) return null;
    const { doc, array, picture } = parse(await (await fetched(name + '.glb')).arrayBuffer());
    const owned = [], images = await Promise.all((doc.images || []).map((_, i) => bitmap(picture(i))));
    const map = (info, color) => {
      if (!info) return null;
      const source = doc.textures[info.index], image = images[source.source ?? source.extensions?.EXT_texture_webp?.source];
      const made = new THREE.Texture(image);
      made.flipY = false; made.wrapS = made.wrapT = THREE.RepeatWrapping; made.anisotropy = 4; made.needsUpdate = true;
      if (color) made.colorSpace = THREE.SRGBColorSpace;
      owned.push(made);
      return made;
    };
    const looks = (doc.materials || [{}]).map((item) => {
      const base = item.pbrMetallicRoughness || {}, [r, g, b, a] = base.baseColorFactor || [1, 1, 1, 1], rough = map(base.metallicRoughnessTexture);
      const look = new THREE.MeshStandardMaterial({
        map: map(base.baseColorTexture, true), normalMap: map(item.normalTexture), roughnessMap: rough, metalnessMap: rough,
        roughness: base.roughnessFactor ?? 1, metalness: base.metallicFactor ?? 1, side: item.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      });
      look.color.setRGB(r, g, b);
      if (item.alphaMode === 'MASK') look.alphaTest = item.alphaCutoff ?? 0.5;
      else if (item.alphaMode === 'BLEND') { look.transparent = true; look.opacity = a; look.depthWrite = false; }
      look.name = item.name || '';
      owned.push(look);
      return look;
    });
    const group = new THREE.Group(), slots = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv', COLOR_0: 'color' };
    const shapes = doc.meshes.map((mesh) => mesh.primitives.map((part) => {
      const geometry = new THREE.BufferGeometry();
      for (const [from, to] of Object.entries(slots)) if (part.attributes[from] !== undefined) { const { data, width, normalized } = array(part.attributes[from]); geometry.setAttribute(to, new THREE.BufferAttribute(data, width, normalized)); }
      if (part.indices !== undefined) geometry.setIndex(new THREE.BufferAttribute(array(part.indices).data, 1));
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      owned.push(geometry);
      return [geometry, looks[part.material ?? 0]];
    }));
    const place = (id, parent) => {
      const node = doc.nodes[id], at = new THREE.Group();
      at.name = node.name || '';
      if (node.matrix) at.applyMatrix4(new THREE.Matrix4().fromArray(node.matrix));
      if (node.translation) at.position.fromArray(node.translation);
      if (node.rotation) at.quaternion.fromArray(node.rotation);
      if (node.scale) at.scale.fromArray(node.scale);
      for (const [geometry, look] of shapes[node.mesh] || []) at.add(new THREE.Mesh(geometry, look));
      parent.add(at);
      for (const child of node.children || []) place(child, at);
    };
    for (const id of doc.scenes[doc.scene ?? 0].nodes) place(id, group);
    group.userData.looks = looks;
    group.userData.dispose = () => { for (const item of owned) item.dispose(); for (const image of images) image.close?.(); };
    return group;
  }

  // Copies of the named parts of one model, each at [name, x, y, z, turn,
  // size, lean]. With a mirror height they also stand upside down below it.
  async function arrange(THREE, name, spots, own, { mirror = null, tint = null } = {}) {
    const source = await model(THREE, name).catch(() => null);
    if (!source) return null;
    own({ dispose: source.userData.dispose });
    if (tint) for (const look of source.userData.looks) look.color.multiply(tint);
    const group = new THREE.Group();
    for (const [part, x, y, z, turn = 0, size = 1, lean = 0] of spots) {
      const node = source.getObjectByName(part);
      if (!node) continue;
      for (const flip of mirror === null || y < mirror ? [1] : [1, -1]) {
        const copy = new THREE.Group(), inner = node.clone();
        inner.position.set(0, 0, 0);
        inner.rotation.set(0, 0, 0);
        copy.add(inner);
        copy.rotation.order = 'YXZ';
        copy.rotation.set(lean * flip, turn, 0);
        copy.scale.set(size, size * flip, size);
        copy.position.set(x, flip > 0 ? y : 2 * mirror - y, z);
        copy.traverse((item) => { if (item.isMesh) item.castShadow = item.receiveShadow = flip > 0; });
        group.add(copy);
      }
    }
    return group;
  }

  // One other private file, such as movements or a voice.
  const bytes = async (name) => (await list()).has(name) ? (await fetched(name)).arrayBuffer() : null;

  window.GosterStoreModels = Object.freeze({ list, arrange, prepare, model, bytes, picture: (name) => pictures.get(name) || null, has: (name) => Boolean(names?.has(name + '.glb') || names?.has(name) || pictures.has(name)) });
})();
