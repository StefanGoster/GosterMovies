/* Optional private static figure. The PC host supplies a single indexed
   GLB primitive and one embedded JPEG. No third-party loader, URI fetches,
   rig, animation or executable scene metadata. */
(() => {
  'use strict';

  const limit = 8 * 1024 * 1024;

  function check(valid) {
    if (!valid) throw new Error('The optional store figure is unavailable.');
  }

  function parse(bytes) {
    const header = new DataView(bytes);
    const u32 = (at) => header.getUint32(at, true);
    check(bytes.byteLength >= 28 && bytes.byteLength <= limit);
    check(u32(0) === 0x46546c67 && u32(4) === 2 && u32(8) === bytes.byteLength);
    const size = u32(12);
    const offset = size + 28;
    check(size <= 16384 && offset <= bytes.byteLength && u32(16) === 0x4e4f534a);
    check(u32(offset - 4) === 0x004e4942 && u32(offset - 8) === bytes.byteLength - offset);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
    check(doc.asset.version === '2.0' && doc.buffers.length === 1 && !doc.buffers[0].uri);
    check(doc.meshes.length === 1 && doc.meshes[0].primitives.length === 1);
    const primitive = doc.meshes[0].primitives[0];
    const { POSITION, NORMAL, TEXCOORD_0 } = primitive.attributes;

    function view(id) {
      const item = doc.bufferViews[id];
      const start = item.byteOffset ?? 0;
      const length = item.byteLength;
      check(item.buffer === 0 && !item.byteStride);
      check(Number.isSafeInteger(start) && start >= 0 && Number.isSafeInteger(length) && length > 0);
      check(offset + start + length <= bytes.byteLength);
      return new Uint8Array(bytes, offset + start, length);
    }

    function array(id, type, width) {
      const accessor = doc.accessors[id];
      check(!accessor.byteOffset && accessor.type === type && !accessor.sparse);
      const kind = accessor.componentType;
      const ArrayType = width === 1 ? (kind === 5123 ? Uint16Array : Uint32Array) : Float32Array;
      check(width === 1 ? kind === 5123 || kind === 5125 : kind === 5126);
      const data = view(accessor.bufferView);
      const count = accessor.count * width;
      check(count * ArrayType.BYTES_PER_ELEMENT === data.byteLength);
      return new ArrayType(bytes, data.byteOffset, count);
    }

    const position = array(POSITION, 'VEC3', 3);
    const normal = array(NORMAL, 'VEC3', 3);
    const uv = array(TEXCOORD_0, 'VEC2', 2);
    const index = array(primitive.indices, 'SCALAR', 1);
    check(normal.length === position.length && uv.length * 3 === position.length * 2);
    check(index.length % 3 === 0 && index.every((i) => i < position.length / 3));
    const image = doc.images[0];
    check(doc.images.length === 1 && !image.uri && image.mimeType === 'image/jpeg');
    const blob = new Blob([view(image.bufferView)], { type: 'image/jpeg' });
    return { position, normal, uv, index, blob };
  }

  async function decode(blob) {
    try {
      return await createImageBitmap(blob, { colorSpaceConversion: 'none' });
    } catch {
      // WebKit versions without ImageBitmap options can still decode the
      // embedded JPEG. Use a data URL to stay within the host's image policy.
      const reader = new FileReader();
      const image = new Image();
      image.src = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      await image.decode();
      return image;
    }
  }

  async function load(THREE) {
    if (!window.gmApi || (location.protocol !== 'https:' && location.hostname !== '127.0.0.1')) return null;
    const response = await fetch('/clerk.glb', {
      mode: 'same-origin',
      credentials: 'same-origin',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(30000),
    });
    check(response.ok && Number(response.headers.get('Content-Length')) <= limit);
    const data = parse(await response.arrayBuffer());
    const bitmap = await decode(data.blob);
    let texture, geometry, material;
    const dispose = () => {
      geometry?.dispose();
      material?.dispose();
      texture?.dispose();
      bitmap.close?.();
    };
    try {
      check(bitmap.width <= 4096 && bitmap.height <= 4096);
      texture = new THREE.Texture(bitmap);
      texture.flipY = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 2;
      texture.needsUpdate = true;
      geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(data.normal, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(data.uv, 2));
      geometry.setIndex(new THREE.BufferAttribute(data.index, 1));
      material = new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.85,
        metalness: 0,
        side: THREE.DoubleSide,
      });
      const group = new THREE.Group();
      group.add(new THREE.Mesh(geometry, material));
      group.userData.dispose = dispose;
      return group;
    } catch (error) {
      dispose();
      throw error;
    }
  }

  window.gmClerk = { load };
})();
