/* Gost on his feet: plays recorded movement on the figure's joints, blends
   between movements, places hands and feet, and moves the face. The figure
   and the movements are private files. Without them a plain drawn figure
   walks with simple drawn movement. */
(() => {
  'use strict';
  const JOINTS = ['hips', 'spine', 'spine2', 'spine3', 'chest', 'neck', 'head', 'clavicleL', 'armL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'toeL', 'clavicleR', 'armR', 'foreR', 'handR', 'thighR', 'shinR', 'footR', 'toeR'];
  const N = JOINTS.length, PLACES = { hips: [0, 0.905, -0.014], spine: [0, 0.99, -0.025], spine2: [0, 1.12, -0.025], spine3: [0, 1.27, -0.025], chest: [0, 1.4, -0.025], neck: [0, 1.512, -0.026], head: [0, 1.563, -0.026],
    clavicle: [0.04, 1.45, -0.03], arm: [0.182, 1.445, -0.025], fore: [0.264, 1.2, -0.022], hand: [0.36, 0.98, 0.06], thigh: [0.094, 0.925, -0.014], shin: [0.13, 0.518, 0], foot: [0.168, 0.129, 0.006], toe: [0.172, 0.041, 0.155] };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  // The file: "GMMV", the length of a JSON head, the head, then 16-bit turns
  // and hip places, 24 pictures a second.
  function read(bytes) {
    const view = new DataView(bytes), size = view.getUint32(4, true);
    if (view.getUint32(0, true) !== 0x564d4d47 || size > 16384) throw new Error('These movements are unavailable.');
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 8, size))), clips = {};
    if (head.joints.join() !== JOINTS.join()) throw new Error('These movements are for another figure.');
    for (const [name, item] of Object.entries(head.clips)) {
      const at = 8 + size + item.at;
      clips[name] = { ...item, seconds: item.frames / head.fps, turns: new Int16Array(bytes.slice(at, at + item.frames * N * 8)), hips: new Int16Array(bytes.slice(at + item.frames * N * 8, at + item.frames * (N * 8 + 6))) };
    }
    return clips;
  }
  // Drawn movement for a PC without the recordings.
  function drawn() {
    const clips = {}, make = (name, frames, loop, speed, pose) => {
      const turns = new Int16Array(frames * N * 4), hips = new Int16Array(frames * 3);
      for (let f = 0; f < frames; f++) {
        const p = f / frames, put = pose(p), at = put.at || [0, 0, 0];
        for (let j = 0; j < N; j++) {
          const [x, y, z] = put[JOINTS[j]] || [0, 0, 0], cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
          turns.set([cx * cy * cz - sx * sy * sz, sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz].map((v) => Math.round(v * 32767)), (f * N + j) * 4);
        }
        hips.set(at.map((v) => Math.round(v * 1000)), f * 3);
      }
      clips[name] = { frames, loop, speed, seconds: frames / 24, turns, hips };
    };
    const gait = (reach, knee, arms, lean) => (p) => {
      const a = p * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      return { at: [0, Math.abs(c) * 0.03 - 0.03, 0], chest: [lean, -s * 0.1, 0], thighL: [-s * reach, 0, 0], thighR: [s * reach, 0, 0], shinL: [knee * (0.25 + Math.max(0, c)), 0, 0], shinR: [knee * (0.25 + Math.max(0, -c)), 0, 0], armL: [s * arms, 0, -0.2], armR: [-s * arms, 0, 0.2], foreL: [-arms, 0, 0], foreR: [-arms, 0, 0] };
    };
    const still = (pose) => () => pose, ball = { at: [0, -0.35, 0], thighL: [-1.7, 0, 0], thighR: [-1.6, 0, 0], shinL: [1.9, 0, 0], shinR: [1.9, 0, 0], chest: [0.5, 0, 0], foreL: [-1.2, 0, 0], foreR: [-1.2, 0, 0] };
    const up = { armL: [-2.8, 0, 0], armR: [-2.8, 0, 0], thighL: [-0.4, 0, 0], thighR: [-0.2, 0, 0], shinL: [0.8, 0, 0], shinR: [0.5, 0, 0] };
    make('idle', 24, true, 0, (p) => ({ chest: [Math.sin(p * Math.PI * 2) * 0.012, 0, 0], armL: [0, 0, -0.16], armR: [0, 0, 0.16], foreL: [-0.2, 0, 0], foreR: [-0.2, 0, 0] }));
    make('walk', 24, true, 1.6, gait(0.45, 0.5, 0.35, 0.04)); make('stroll', 28, true, 1, gait(0.32, 0.4, 0.25, 0.02)); make('run', 16, true, 4.7, gait(0.85, 1.3, 0.8, 0.22));
    make('jump', 30, false, 0, still({ ...ball, at: [0, 0, 0], thighL: [-0.9, 0, 0], thighR: [0.3, 0, 0], shinL: [1.1, 0, 0], shinR: [0.6, 0, 0], armL: [-0.8, 0, -0.5], armR: [-0.8, 0, 0.5] }));
    for (const name of ['roll', 'rollalt', 'flip']) make(name, 30, false, 5, (p) => ({ ...ball, hips: [p * Math.PI * 2, 0, 0], at: [0, name === 'flip' ? 0 : -0.45, 0] }));
    make('slide', 60, false, 4, still({ at: [0, -0.62, 0], hips: [-0.9, 0, 0], thighL: [-0.5, 0, 0], thighR: [-0.9, 0, 0], shinR: [1.2, 0, 0], armL: [0.6, 0, -0.5] })); make('slideby', 30, false, 4, still({ at: [0, -0.6, 0], hips: [-0.9, 0, 0], thighR: [-0.9, 0, 0], shinR: [1.2, 0, 0] }));
    make('climb', 30, false, 0, (p) => ({ ...up, armL: [-2.8 + p * 2.6, 0, 0], armR: [-2.8 + p * 2.6, 0, 0], at: [0, p * 1.95, p * 0.56] }));
    for (const name of ['hang', 'shimmyL', 'shimmyR', 'catch', 'hop', 'drop']) make(name, 24, name !== 'catch' && name !== 'hop' && name !== 'drop', 1, (p) => ({ ...up, thighL: [-0.4 + Math.sin(p * Math.PI * 2) * 0.15, 0, 0] }));
    make('rise', 24, false, 0, (p) => ({ at: [0, -0.4 * (1 - p), 0], thighL: [-1.2 * (1 - p), 0, 0], thighR: [-1.2 * (1 - p), 0, 0], shinL: [1.8 * (1 - p), 0, 0], shinR: [1.8 * (1 - p), 0, 0], chest: [0.4 * (1 - p), 0, 0] }));
    return clips;
  }

  function mannequin(THREE) {
    const group = new THREE.Group(), bones = {}, cloth = new THREE.MeshStandardMaterial({ color: 0x1d2024, roughness: 0.9 }), skin = new THREE.MeshStandardMaterial({ color: 0x8a5a42, roughness: 0.7 }), owned = [cloth, skin];
    const place = (name) => { const base = PLACES[name] || PLACES[name.slice(0, -1)]; return PLACES[name] ? base : [base[0] * (name.endsWith('L') ? 1 : -1), base[1], base[2]]; };
    const parent = { hips: 'root', spine: 'hips', spine2: 'spine', spine3: 'spine2', chest: 'spine3', neck: 'chest', head: 'neck', clavicle: 'chest', arm: 'clavicle', fore: 'arm', hand: 'fore', thigh: 'hips', shin: 'thigh', foot: 'shin', toe: 'foot' };
    const root = bones.root = new THREE.Bone();
    group.add(root);
    for (const name of JOINTS) {
      const bone = bones[name] = new THREE.Bone(), from = parent[name] || parent[name.slice(0, -1)] + (['hips', 'chest'].includes(parent[name.slice(0, -1)]) ? '' : name.at(-1)), here = place(name), there = from === 'root' ? [0, 0, 0] : place(from);
      bone.name = name; bone.position.set(here[0] - there[0], here[1] - there[1], here[2] - there[2]); bones[from].add(bone);
    }
    const rod = (from, to, r, material) => {
      const a = new THREE.Vector3(...place(from)), b = new THREE.Vector3(...place(to)).sub(a), shape = new THREE.CapsuleGeometry(r, Math.max(0.01, b.length() - r), 4, 10), mesh = new THREE.Mesh(shape, material);
      mesh.position.copy(b).multiplyScalar(0.5); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.normalize()); mesh.castShadow = true; bones[from].add(mesh); owned.push(shape);
    };
    rod('hips', 'spine2', 0.15, cloth); rod('spine2', 'chest', 0.17, cloth);
    for (const s of 'LR') { rod('thigh' + s, 'shin' + s, 0.085, cloth); rod('shin' + s, 'foot' + s, 0.065, cloth); rod('foot' + s, 'toe' + s, 0.05, skin); rod('arm' + s, 'fore' + s, 0.055, cloth); rod('fore' + s, 'hand' + s, 0.045, cloth); rod('clavicle' + s, 'arm' + s, 0.06, cloth); }
    const ball = new THREE.SphereGeometry(0.12, 20, 14), face = new THREE.Mesh(ball, skin); face.position.y = 0.13; face.castShadow = true; bones.head.add(face); owned.push(ball);
    group.userData = { bones, head: null, mouth: null, eyes: null, dispose: () => owned.forEach((item) => item.dispose()) };
    return group;
  }

  async function load(THREE) {
    let group = null, clips = null;
    try { group = await window.gmClerk?.load(THREE); } catch { /* The drawn figure is used. */ }
    // An older private figure has no legs to walk on.
    if (group && !group.userData.bones.thighL) { group.userData.dispose(); group = null; }
    try { const file = await window.GosterStoreModels?.bytes?.('moves.bin'); if (file) clips = read(file); } catch (error) { console.warn(error.message); }
    return body(THREE, group || mannequin(THREE), clips || drawn());
  }

  function body(THREE, group, clips) {
    const { bones, eyes, head, mouth } = group.userData, list = JOINTS.map((name) => bones[name]), home = bones.hips.position.clone();
    const now = new Float32Array(N * 4 + 3), from = new Float32Array(N * 4 + 3), part = new Float32Array(N * 4 + 3);
    let key = '', blend = 1, pace = 8, curl = 0.32, wantCurl = 0.32, blink = 2, look = { x: 0, y: 0 }, talk = [0, 0, 0, 0, 0], letter = '';
    const fingers = Object.entries(bones).map(([name, bone]) => { const found = /^(thumb|index|middle|ring|small)([123])([LR])$/.exec(name); return found && [bone, found[1] === 'thumb', found[3] === 'L' ? 1 : -1, { thumb: 0.3, index: 0.85, middle: 1, ring: 1.05, small: 1.1 }[found[1]] * (found[2] === '1' ? 0.9 : 1.2)]; }).filter(Boolean);

    function sample(name, at, out) {
      const clip = clips[name] || clips.idle, f = clip.loop ? ((at % 1) + 1) % 1 * clip.frames : clamp(at) * (clip.frames - 1), a = Math.floor(f), t = f - a, b = clip.loop ? (a + 1) % clip.frames : Math.min(clip.frames - 1, a + 1);
      for (let j = 0; j < N; j++) {
        const i = (a * N + j) * 4, k = (b * N + j) * 4, T = clip.turns, dot = T[i] * T[k] + T[i + 1] * T[k + 1] + T[i + 2] * T[k + 2] + T[i + 3] * T[k + 3] < 0 ? -1 : 1;
        for (let c = 0; c < 4; c++) out[j * 4 + c] = (T[i + c] * (1 - t) + T[k + c] * dot * t) / 32767;
      }
      for (let c = 0; c < 3; c++) out[N * 4 + c] = (clip.hips[a * 3 + c] * (1 - t) + clip.hips[b * 3 + c] * t) / 1000;
    }
    // Add one set of turns to another, each joint the short way round.
    function mix(into, more, t) {
      for (let j = 0; j < N; j++) {
        const i = j * 4, sign = into[i] * more[i] + into[i + 1] * more[i + 1] + into[i + 2] * more[i + 2] + into[i + 3] * more[i + 3] < 0 ? -1 : 1;
        for (let c = 0; c < 4; c++) into[i + c] += (more[i + c] * sign - into[i + c]) * t;
      }
      for (let c = 0; c < 3; c++) into[N * 4 + c] += (more[N * 4 + c] - into[N * 4 + c]) * t;
    }
    // name is a new movement when it differs from the last one. Layers are
    // [clip, place from 0 to 1, weight].
    function pose(name, layers, { fade = 0.16, hips = 1 } = {}, dt = 0.016) {
      if (name !== key) { from.set(now); blend = key ? 0 : 1; pace = 1 / Math.max(0.001, fade); key = name; }
      let total = 0;
      for (const [clip, at, weight] of layers) { if (weight <= 0.001) continue; total += weight; sample(clip, at, total === weight ? now : part); if (total !== weight) mix(now, part, weight / total); }
      for (let c = 0; c < 3; c++) now[N * 4 + c] *= hips;
      if (blend < 1) {
        blend = Math.min(1, blend + dt * pace);
        const t = blend * blend * (3 - 2 * blend);
        part.set(from); mix(part, now, t); now.set(part);
      }
      for (let j = 0; j < N; j++) list[j].quaternion.set(now[j * 4 + 1], now[j * 4 + 2], now[j * 4 + 3], now[j * 4]).normalize();
      bones.hips.position.set(home.x + now[N * 4], home.y + now[N * 4 + 1], home.z + now[N * 4 + 2]);
      curl += (wantCurl - curl) * (1 - Math.exp(-dt * 14));
      for (const [bone, thumb, side, deep] of fingers) bone.rotation.set(thumb ? 0.05 : 0, thumb ? -side * deep * curl : 0, thumb ? 0 : -side * deep * curl);
    }
    const turnBy = new THREE.Quaternion(), axis = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Quaternion(), p = new THREE.Quaternion();
    // Lean or twist a joint in its own space after the movement is set.
    function add(name, x, y = 0, z = 0) { bones[name].quaternion.multiply(turnBy.setFromEuler(new THREE.Euler(x, y, z))); }
    function swing(bone, fromWay, toWay) {
      turnBy.setFromUnitVectors(fromWay.normalize(), toWay.normalize());
      bone.getWorldQuaternion(q); bone.parent.getWorldQuaternion(p);
      bone.quaternion.copy(p.invert().multiply(turnBy.multiply(q))); bone.updateWorldMatrix(false, true);
    }
    // Put a hand or a foot on a place in the world. pole says where the elbow
    // or the knee points.
    function reach(limb, side, target, pole, weight = 1) {
      const [top, mid, end] = limb === 'arm' ? ['arm', 'fore', 'hand'] : ['thigh', 'shin', 'foot'], A = bones[top + side], B = bones[mid + side], C = bones[end + side];
      A.updateWorldMatrix(true, true);
      A.getWorldPosition(a); B.getWorldPosition(b); C.getWorldPosition(c);
      const goal = d.copy(c).lerp(target, weight), one = a.distanceTo(b), two = b.distanceTo(c), far = clamp(a.distanceTo(goal), Math.abs(one - two) + 0.01, one + two - 0.002);
      const way = goal.clone().sub(a).normalize(), bendTo = axis.copy(pole).addScaledVector(way, -pole.dot(way)).normalize(), along = (one * one - two * two + far * far) / (2 * far), out = Math.sqrt(Math.max(0, one * one - along * along));
      const knee = a.clone().addScaledVector(way, along).addScaledVector(bendTo, out);
      swing(A, b.clone().sub(a), knee.clone().sub(a));
      B.getWorldPosition(b); C.getWorldPosition(c);
      swing(B, c.clone().sub(b), e.copy(a).addScaledVector(way, far).sub(b));
    }
    const set = (name, value) => { for (const mesh of [head, mouth]) { const i = mesh?.morphTargetDictionary?.[name]; if (i !== undefined) mesh.morphTargetInfluences[i] = value; } };
    function face(dt, time, { x = 0, y = 0, smile = 0.08, effort = 0 } = {}) {
      const k = 1 - Math.exp(-dt * 6);
      look.x += (clamp(x, -1.1, 1.1) - look.x) * k; look.y += (clamp(y, -0.5, 0.5) - look.y) * k;
      add('neck', look.y * 0.35, look.x * 0.35); add('head', look.y * 0.55, look.x * 0.55);
      if (!head) return;
      const want = letter ? window.GosterStoreHero.mouth(letter) : [effort * 0.35, 0, smile, effort * 0.3, 0];
      for (let i = 0; i < 5; i++) talk[i] += (want[i] - talk[i]) * (1 - Math.exp(-dt * 20));
      blink -= dt; if (blink < -0.16) blink = 1.6 + Math.random() * 3.4;
      const shut = Math.max(blink < 0 ? Math.sin(Math.min(1, -blink / 0.16) * Math.PI) : 0, effort * 0.3);
      set('jaw', talk[0]); set('pucker', talk[1]); set('smile', talk[2] * 0.5); set('press', talk[3] * 0.8); set('tuck', talk[4]); set('lower', talk[0] * 0.25); set('upper', talk[0] * 0.18); set('corners', 0.12 + talk[2] * 0.2); set('blink', shut); set('knit', effort * 0.7); set('brows', letter ? 0.15 + 0.2 * Math.max(0, Math.sin(time * 2.7)) : 0);
      eyes.blink.value = shut; eyes.gaze.value[0] = clamp((x - look.x) * 1.4, -0.8, 0.8); eyes.gaze.value[1] = clamp((look.y - y) * 1.2, -0.7, 0.5);
    }
    return { group, bones, clips, pose, add, reach, face, say: (next) => { letter = next; }, grip: (value) => { wantCurl = value; }, get curl() { return curl; }, dispose: () => group.userData.dispose?.() };
  }
  window.GosterBody = Object.freeze({ load, read, drawn, JOINTS });
})();
