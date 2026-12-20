/* Optional private store figure with joints and face shapes. The PC host
   supplies one GLB: body, head and mouth, a joint list and five JPEGs.
   No third-party loader, URI fetches or executable scene metadata. */
(() => {
  'use strict';

  const limit = 24 * 1024 * 1024;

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
    check(size <= 32768 && offset <= bytes.byteLength && u32(16) === 0x4e4f534a);
    check(u32(offset - 4) === 0x004e4942 && u32(offset - 8) === bytes.byteLength - offset);
    const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, size)));
    check(doc.asset.version === '2.0' && doc.buffers.length === 1 && !doc.buffers[0].uri);

    function view(id) {
      const item = doc.bufferViews[id];
      const start = item.byteOffset ?? 0;
      const length = item.byteLength;
      check(item.buffer === 0 && !item.byteStride);
      check(Number.isSafeInteger(start) && start >= 0 && Number.isSafeInteger(length) && length > 0);
      check(offset + start + length <= bytes.byteLength);
      return new Uint8Array(bytes, offset + start, length);
    }

    const kinds = { 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
    function array(id, width, ...allowed) {
      const accessor = doc.accessors[id];
      check(!accessor.byteOffset && !accessor.sparse && allowed.includes(accessor.componentType));
      check(accessor.type === (width === 1 ? 'SCALAR' : 'VEC' + width));
      const Type = kinds[accessor.componentType], data = view(accessor.bufferView), count = accessor.count * width;
      check(count * Type.BYTES_PER_ELEMENT === data.byteLength);
      return new Type(bytes, data.byteOffset, count);
    }

    const joints = doc.extras.joints;
    check(Array.isArray(joints) && joints.length > 1 && joints.length <= 96);
    joints.forEach((joint, i) => check(/^[a-zA-Z0-9]{1,24}$/.test(joint.name) && joint.at.length === 3 && joint.at.every(Number.isFinite) &&
      Number.isInteger(joint.parent) && joint.parent < i && (i === 0) === (joint.parent < 0)));
    check(doc.meshes.length === 3);
    const parts = doc.meshes.map((mesh) => {
      check(mesh.primitives.length === 1);
      const { attributes: a, indices, targets = [], extras } = mesh.primitives[0];
      const part = {
        position: array(a.POSITION, 3, 5126), normal: array(a.NORMAL, 3, 5122), uv: a.TEXCOORD_0 === undefined ? null : array(a.TEXCOORD_0, 2, 5126),
        more: [['color', a.COLOR_0], ['eyeAt', a._EYE], ['eyeLids', a._LIDS]].filter(([, id]) => id !== undefined).map(([name, id]) => [name, array(id, 3, 5126)]),
        joints: array(a.JOINTS_0, 4, 5121), weights: array(a.WEIGHTS_0, 4, 5121), index: array(indices, 1, 5123, 5125),
      };
      const count = part.position.length / 3;
      // A shape lists the vertices that move. They come first.
      part.shapes = targets.map((target, i) => {
        const steps = array(target.POSITION, 3, 5122), scale = extras.scale[i] / 32767, position = new Float32Array(count * 3);
        check(steps.length <= position.length && scale > 0 && scale < 0.1);
        for (let k = 0; k < steps.length; k++) position[k] = steps[k] * scale;
        return { name: String(extras.targetNames[i]), position };
      });
      check(part.normal.length === count * 3 && (!part.uv || part.uv.length === count * 2) && part.more.every(([, data]) => data.length === count * 3) && part.joints.length === count * 4 && part.weights.length === count * 4);
      check(part.index.length % 3 === 0 && part.index.every((i) => i < count) && part.joints.every((i) => i < joints.length));
      check(part.shapes.length <= 24);
      return part;
    });
    check(doc.images.length === 5 && doc.images.every((image) => !image.uri && image.mimeType === 'image/jpeg'));
    const blobs = doc.images.map((image) => new Blob([view(image.bufferView)], { type: 'image/jpeg' }));
    return { joints, parts, blobs };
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

  // His pictures are made for a computer. A phone draws them black when they do
  // not fit its memory, so there each one is reduced as soon as it is decoded.
  function reduced(image, most) {
    const scale = most / Math.max(image.width, image.height);
    if (scale >= 1) return image;
    const small = document.createElement('canvas');
    small.width = Math.round(image.width * scale); small.height = Math.round(image.height * scale);
    const context = small.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, small.width, small.height);
    image.close?.();
    return small;
  }

  // Three colours of slightly worn ink on the 16.1 sweatshirt. A single
  // mipmapped sheet holds the chest screen and the smaller sleeve numbers.
  function staffScreen() {
    const sheet = document.createElement('canvas');
    sheet.width = 1024; sheet.height = 768;
    const ctx = sheet.getContext('2d');
    const cream = '#ffefca', gold = '#f9b443', rust = '#b44d22';
    function letters(text, x, y, width, height, ink, lean = 0) {
      ctx.save();
      ctx.font = '900 120px "Arial Black", Arial, sans-serif';
      const m = ctx.measureText(text);
      ctx.translate(x, y);
      ctx.transform(1, 0, -lean, 1, 0, 0);
      ctx.scale(width / m.width, height / (m.actualBoundingBoxAscent || 87));
      ctx.fillStyle = ctx.strokeStyle = ink;
      ctx.lineWidth = 2.75;
      ctx.strokeText(text, 0, 0);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    // A tape label in three passes. Keep the middle line tall enough to
    // read from the customer's side of the till.
    letters('GOSTLUM', 185, 120, 548, 94, gold, .12);
    letters('×', 754, 120, 72, 80, gold);
    for (const x of [49, 863]) {
      ctx.fillStyle = gold;
      ctx.fillRect(x, 56, 106, 16);
      ctx.fillRect(x, 86, 106, 9);
    }
    letters('GOSTBUSTERS', 29, 364, 929, 196, rust, .17);
    letters('GOSTBUSTERS', 29, 352, 929, 196, cream, .17);
    ctx.fillStyle = gold;
    ctx.fillRect(50, 405, 917, 9);
    letters('STAFF', 49, 555, 348, 102, gold);
    letters('1999', 708, 555, 256, 102, gold);
    // The two reels of a spare cassette, punched out of a single block.
    ctx.fillStyle = cream;
    ctx.fillRect(452, 450, 200, 106);
    ctx.globalCompositeOperation = 'destination-out';
    for (const x of [503, 601]) {
      ctx.beginPath(); ctx.arc(x, 494, 26, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillRect(481, 537, 142, 20);
    ctx.fillRect(535, 482, 34, 24);
    ctx.globalCompositeOperation = 'source-over';
    letters('99', 400, 739, 213, 120, cream, .11);
    // Fixed wear stays with the fibres across frames and on every device.
    let seed = 1999;
    const noise = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9600; i++) {
      ctx.globalAlpha = .16 + noise() * .65;
      ctx.fillRect(noise() * 1024, noise() * 768, 1 + noise() ** 4 * 10, 1 + noise() * 2);
    }
    return sheet;
  }

  function uniform(material, screen) {
    material.onBeforeCompile = shader => {
      shader.uniforms.staffInk = { value: screen };
      // Bind-space coordinates make the print follow each weighted vertex.
      // The existing normal map continues through the ink and folds.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vJersey;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvJersey = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D staffInk; varying vec3 vJersey;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          vec3 p = vJersey;
          // The front and back share the same screen. The back sits lower,
          // below the hood. No ink crosses the hand, skin or trouser charts.
          bool front = p.z > 0.0;
          vec2 stamp = vec2(.5 + (front ? p.x : -p.x) / .344, ((front ? 1.444 : 1.373) - p.y) / .258);
          if (vMapUv.y < .5 && p.y > 1.07 && max(abs(p.x), abs(p.z)) < .55) {
            // Borrow adjacent unprinted jersey over the original, smaller
            // chest mark. The base atlas and its other looks stay intact.
            vec2 old = abs(vMapUv - vec2(.1604, .1116));
            if (p.z > .04 && old.x < .034 && old.y < .014) {
              float keep = smoothstep(.0, .005, min(.034 - old.x, .014 - old.y));
              diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv + vec2(0., .024)).rgb, keep);
            }
            float fibre = clamp(.68 + dot(diffuseColor.rgb, vec3(4.0)), .69, 1.15);
            diffuseColor.rgb *= vec3(.84, .98, 1.16);
            if (abs(p.z) > .042 && stamp.x >= 0.0 && stamp.x <= 1.0 && stamp.y >= 0.0 && stamp.y < .77) {
              vec4 ink = texture2D(staffInk, stamp);
              diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb * fibre, ink.a);
            }
            if (vMapUv.x > .65 && abs(p.x) > .20) {
              vec2 arm = vec2(abs(p.x) - .183, 1.445 - p.y);
              float along = dot(arm, vec2(.49, .87));
              float across = dot(arm, vec2(.87, -.49));
              float edge = max(.0004, fwidth(along));
              float wide = 1.0 - smoothstep(.008 - edge, .008 + edge, abs(along - .186));
              float pin = 1.0 - smoothstep(.003 - edge, .003 + edge, abs(along - .204));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .39, .058) * fibre, max(wide, pin));
              if (p.z > -.003 && abs(across) < .062 && along > .096 && along < .172) {
                vec4 mark = texture2D(staffInk, vec2(.5 + sign(p.x) * across * 2.35, .885 + (along - .134) * 2.92));
                diffuseColor.rgb = mix(diffuseColor.rgb, mark.rgb * fibre, mark.a);
              }
            }
          }
        }`);
    };
    material.customProgramCacheKey = () => 'GOSTBUSTERS staff 1999';
  }

  // The film's eyes are drawn on the face: lids, whites and iris follow the
  // blink and gaze controls. This is the same drawing for the room.
  function drawEyes(material, iris) {
    const eyes = { blink: { value: 0 }, gaze: { value: [0, 0] }, iris: { value: iris } };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { eyeBlink: eyes.blink, eyeGaze: eyes.gaze, eyeIris: eyes.iris });
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 eyeAt, eyeLids;\nvarying vec3 vEyeAt, vEyeLids;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEyeAt = eyeAt; vEyeLids = eyeLids;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        uniform float eyeBlink; uniform vec2 eyeGaze; uniform sampler2D eyeIris;
        varying vec3 vEyeAt, vEyeLids; float eyeWet;`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float open = vEyeLids.x - vEyeLids.y, follow = open * max(-eyeGaze.y, 0.0) * (1.0 - eyeBlink);
          float under = vEyeLids.x - (open * 0.79 * eyeBlink + follow * 0.3) - vEyeAt.y;
          float over = vEyeAt.y - (vEyeLids.y + open * 0.21 * eyeBlink - follow * 0.1);
          float seen = clamp(under * 4.0, 0.0, 1.0) * clamp(over * 4.0, 0.0, 1.0);
          float edge = max(vEyeAt.y - vEyeLids.x, vEyeLids.y - vEyeAt.y);
          float here = vEyeLids.z * clamp((1.48 + eyeBlink * 1.8 - edge) * 0.92, 0.0, 1.0);
          vec3 lid = mix(vec3(0.32, 0.147, 0.087), vec3(0.274, 0.117, 0.075), clamp((vEyeAt.y + 4.0) * 0.11, 0.0, 1.0));
          lid = mix(lid, vec3(0.027, 0.009, 0.006), clamp((0.67 - abs(under + 0.16)) * 1.95, 0.0, 1.0));
          vec2 spot = vec2(0.5) + vec2(vEyeAt.x - eyeGaze.x * 4.4, vEyeAt.y - 1.42 - eyeGaze.y * 2.4) * 0.0192;
          vec3 ball = texture2D(eyeIris, vec2(spot.x, 1.0 - spot.y)).rgb * mix(vec3(1.0), mix(vec3(0.27, 0.22, 0.22), vec3(0.97, 0.96, 0.97), clamp(under * 0.27, 0.0, 1.0)), 0.74);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(lid, ball, seen), here);
          eyeWet = here * seen;
        }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.15, eyeWet);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, eyeWet));');
    };
    material.customProgramCacheKey = () => 'store figure eyes';
    return eyes;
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
    const used = [];
    const dispose = () => { for (const item of used.splice(0)) { item.dispose?.(); item.close?.(); } };
    try {
      const images = [];
      if (window.matchMedia('(pointer: coarse)').matches) for (const [i, blob] of data.blobs.entries()) images.push(reduced(await decode(blob), i % 2 ? 512 : 1024));
      else images.push(...await Promise.all(data.blobs.map(decode)));
      used.push(...images);
      check(images.every((image) => image.width <= 4096 && image.height <= 4096));
      const map = (image, space) => {
        const texture = new THREE.Texture(image);
        texture.flipY = false;
        texture.colorSpace = space;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        used.push(texture);
        return texture;
      };
      const [cloth, weave, skin, pores, iris] = images.map((image, i) => map(image, i % 2 ? THREE.NoColorSpace : THREE.SRGBColorSpace));
      const bones = data.joints.map((joint) => {
        const bone = new THREE.Bone(), from = data.joints[joint.parent]?.at || [0, 0, 0];
        bone.name = joint.name;
        bone.position.set(...joint.at.map((value, i) => value - from[i]));
        return bone;
      });
      data.joints.forEach((joint, i) => { if (i) bones[joint.parent].add(bones[i]); });
      const group = new THREE.Group();
      group.add(bones[0]);
      group.updateMatrixWorld(true);
      const skeleton = new THREE.Skeleton(bones);
      used.push(skeleton);
      const materials = [
        new THREE.MeshStandardMaterial({ map: cloth, normalMap: weave, roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ map: skin, color: new THREE.Color(1, 1.07, 1.2), normalMap: pores, normalScale: new THREE.Vector2(1, -1), roughness: 0.56 }),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3 }),
      ];
      uniform(materials[0], map(staffScreen(), THREE.SRGBColorSpace));
      const eyes = drawEyes(materials[1], iris);
      const [body, head, mouth] = data.parts.map((part, i) => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(part.position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(part.normal, 3, true));
        if (part.uv) geometry.setAttribute('uv', new THREE.BufferAttribute(part.uv, 2));
        for (const [name, values] of part.more) geometry.setAttribute(name, new THREE.BufferAttribute(values, 3));
        geometry.setAttribute('skinIndex', new THREE.BufferAttribute(part.joints, 4));
        geometry.setAttribute('skinWeight', new THREE.BufferAttribute(part.weights, 4, true));
        geometry.setIndex(new THREE.BufferAttribute(part.index, 1));
        if (part.shapes.length) {
          geometry.morphTargetsRelative = true;
          geometry.morphAttributes.position = part.shapes.map((shape) => Object.assign(new THREE.BufferAttribute(shape.position, 3), { name: shape.name }));
        }
        const material = materials[i];
        used.push(geometry, material);
        const mesh = new THREE.SkinnedMesh(geometry, material);
        mesh.bind(skeleton, new THREE.Matrix4());
        mesh.castShadow = mesh.receiveShadow = i < 2;
        mesh.frustumCulled = false;
        group.add(mesh);
        return mesh;
      });
      group.userData = { dispose, body, head, mouth, eyes, bones: Object.fromEntries(bones.map((bone) => [bone.name, bone])) };
      return group;
    } catch (error) {
      dispose();
      throw error;
    }
  }

  window.gmClerk = { load };
})();
