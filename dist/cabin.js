/* Seventy-two hours at the cabin: pack the trunk, drive up through the rain,
   then keep two people warm, fed and calm until the networks return. Every
   question has one answer that matches the survival guide. It runs from this
   PC alone. Scenery photographs, the Porsche and the figure are optional. */
(() => {
  'use strict';
  const THREE_URL = document.querySelector('script[data-pc-host]') ? '/vendor/three.module.js' : 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js';
  const NAME = 'GOST', BEST = 'gm-cabin-best', ROOM = 8;
  const el = (tag, name, text) => {
    const node = document.createElement(tag);
    if (name) node.className = name;
    if (text != null) node.textContent = text;
    if (tag === 'button') node.type = 'button';
    return node;
  };
  const clamp = (value, low = 0, high = 100) => Math.max(low, Math.min(high, value));
  const dice = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const shuffled = (list) => {
    const copy = [...list];
    for (let i = copy.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [copy[i], copy[j]] = [copy[j], copy[i]]; }
    return copy;
  };

  // --- What goes in the trunk -----------------------------------------------
  // Name, what it changes, and what is said about a poor choice at the end.
  const ITEMS = {
    water: ['Four jugs of water', { water: 12 }], cans: ['Canned food', { food: 9 }], opener: ['Hand can opener', {}], crank: ['Hand-crank radio', {}],
    aid: ['First aid kit', {}], bags: ['Two sleeping bags', { warmth: 10 }], alarm: ['Carbon monoxide alarm', {}], bank: ['Power bank', { charge: 30 }],
    light: ['Flashlight and batteries', { spirits: 5 }], clothes: ['Dry clothes', { warmth: 5 }], cash: ['Cash and a paper map', { spirits: 4 }], tapes: ['Three tapes from the store', { spirits: 10 }],
    heater: ['Electric space heater', {}, 'it needs a wall socket, and the sockets are dead.'], grill: ['Charcoal grill', {}, 'never use one indoors. Charcoal gives off carbon monoxide.'],
    pizza: ['Six frozen pizzas', {}, 'they thawed on the way up.'], tv: ['The big television', {}, 'it took half the trunk and needs the grid.'],
  };
  const ORDER = ['water', 'heater', 'cans', 'tapes', 'grill', 'crank', 'opener', 'pizza', 'aid', 'bags', 'tv', 'alarm', 'light', 'bank', 'clothes', 'cash'];

  // --- What happens ---------------------------------------------------------
  // Each question names its guide topic. The first answer is the right one
  // here. They are shuffled on screen.
  const EVENTS = [
    { topic: 'network', text: 'One bar, nine percent. My sister’s going to be worried. What do we do with it?', fact: 'Send one short text, then save the battery. A text needs less of the network than a call and can wait in line.', pose: 'think', answers: [
      ['Send one short text, then switch it off', '“Safe, at the cabin, back in three days.” Sent. A text can wait in line and slip through when a call can’t.', { spirits: 8 }],
      ['Call her and explain everything', 'It rang out twice and died. A text needs far less of the network.', { charge: -15, spirits: -6 }],
      ['Check what people are posting', 'Nothing loaded, and now it’s flat. Text first, scroll never.', { charge: -15, spirits: -6 }]] },
    { topic: 'food', text: 'The fridge up here quit at noon. That’s five hours, and I opened it twice. There’s chicken in it.', fact: 'Meat that has been in a dead fridge for more than four hours goes in the bin. Smell and taste do not show whether it is safe.', pose: 'shrug', answers: [
      ['Throw the chicken out', 'Right. Four hours is the limit for meat in a dead fridge. Cans tonight.', { spirits: 2 }],
      ['Smell it, and cook it if it seems fine', 'It smelled fine. Our stomachs disagreed all night. You can’t smell the bad kind.', { health: -18 }],
      ['Put it outside to keep cool', 'Something with teeth came for it. It was past four hours anyway.', { spirits: -5 }]] },
    { topic: 'warm', text: 'G-got soaked bringing in the wood. I’m f-fine. Where did I put the… the thing?', fact: 'Shivering, slurred speech and fumbling mean hypothermia. Dry clothes first, then warm the chest, neck and head. No alcohol.', pose: 'rest', answers: [
      ['Get him dry, wrap his chest and head, warm drink', 'Better. Okay. Slurring and fumbling, that’s the cold getting in. Dry first, then warm the middle.', { warmth: 4, spirits: 6 }],
      ['Rub his hands and give him whisky', 'That felt warm for a minute and made it worse. Alcohol lets the heat out. Warm the chest, not the hands.', { health: -14 }],
      ['Let him sleep it off', 'You had trouble waking me. Never let somebody drift off wet and confused.', { health: -20, spirits: -6 }]] },
    { topic: 'air', text: 'That’s Walt from next door. He wants to run his generator under our porch roof, out of the rain.', fact: 'A generator runs outside, at least twenty feet from doors, windows and vents, with the exhaust pointing away.', pose: 'point', answers: [
      ['Twenty feet from the house, exhaust facing away', 'He grumbled, then he did it. Twenty feet from every door, window and vent. It’s the thing you can’t smell that gets you.', { charge: 35, spirits: 4 }],
      ['On the porch, with the door shut', 'We both had a headache in ten minutes. It goes twenty feet away, now.', { health: -20, charge: 15 }],
      ['In the shed, with a window open', 'The shed filled right up. An open window is not enough. Outside, twenty feet.', { health: -10, charge: 15 }]] },
    { topic: 'water', text: 'Jugs are getting light. The creek’s right there, but it’s brown from the rain.', fact: 'Let cloudy water settle, strain it, then keep it at a rolling boil for one minute, or three above 6,500 feet.', pose: 'think', answers: [
      ['Let it settle, strain it, boil it for a minute', 'Rolling boil, one full minute. Three if we were above 6,500 feet. Tastes like pine. I’ll take it.', { water: 6, spirits: 3 }],
      ['Strain it through a shirt and drink', 'The shirt caught the leaves. It didn’t catch what made us sick.', { water: 4, health: -16 }],
      ['A good splash of bleach, then drink', 'Too much, and no waiting. It’s 8 drops a gallon, double if it’s cloudy, then thirty minutes.', { water: 3, health: -10 }]] },
    { topic: 'aid', text: 'Axe slipped. It’s my arm. It’s a lot of blood. Talk to me.', fact: 'Press hard on a bleeding wound and keep pressing. Add cloth on top if it soaks through.', pose: 'rest', answers: [
      ['Press hard with a clean cloth and don’t let up', 'It’s slowing. Don’t peek. If it soaks through, add more on top and keep pressing.', { spirits: 4 }],
      ['Keep lifting the cloth to check it', 'Every time you looked, it started again. Press and stay there.', { health: -14 }],
      ['Tie a belt around the arm', 'The belt just slipped. Pressure first. A real tourniquet if pressure can’t stop it, never a belt.', { health: -12 }]] },
    { topic: 'radio', text: 'Some guy on the walkie-talkie says the dam broke and everybody has to cross the bridge right now.', fact: 'Check who says so, when, and whether an official source agrees before you move or pass it on.', pose: 'open', answers: [
      ['Check the official bulletin before moving', 'Dam’s fine. The bridge isn’t. If we’d listened to him we’d be sitting in the river.', { spirits: 8 }],
      ['Go now, better safe than sorry', 'Half an hour in the rain to find the bridge closed. The dam was fine the whole time.', { warmth: -15, spirits: -8 }],
      ['Pass it on to everyone on the channel', 'Now forty people are scared of a dam that’s fine. Who says so, when, and does anybody official agree?', { spirits: -10 }]] },
    { topic: 'air', text: 'You got a headache too? Same. Kind of sick, too. The stove’s been pulling badly since the wind turned.', fact: 'Several people with the same headache may mean carbon monoxide. Get everybody outside first, then call for help.', pose: 'think', answers: [
      ['Both of us outside, now', 'Two people, same headache. That’s carbon monoxide until somebody proves it isn’t. Good call.', { health: 4 }],
      ['Crack a window and lie down', 'Lying down was the dangerous part. Out first. Then worry about why.', { health: -24 }],
      ['Drink some water and wait an hour', 'An hour’s too long. Two people with the same headache means get out.', { health: -24 }]] },
    { topic: 'go', text: 'Rain’s stopping, and the radio says the networks come back tomorrow. Old Mrs. Alder down the track lives alone. Nobody’s seen her light.', fact: 'Check on neighbors who live alone, and never drive through moving water.', pose: 'open', answers: [
      ['Walk over with soup and check on her', 'She was cold and cross, and she had a better radio than us. She says you can come back.', { spirits: 14, food: -1 }],
      ['Somebody official will do it', 'Somebody did, the next day. She was all right. I kept thinking about it, though.', { spirits: -10 }],
      ['Drive across the ford to save time', 'The engine died halfway in. A foot of moving water can carry off a small car. We walked back soaked.', { warmth: -20, health: -8 }]] },
  ];
  const PARTS = ['Morning', 'Afternoon', 'Night'];
  const ACTS = {
    stove: ['Feed the fire', 'Burns 1 wood'], axe: ['Split wood', 'Daylight only'], boil: ['Boil creek water', 'Adds 6 litres'], line: ['Fish the lake', 'Daylight only'],
    radio: ['Listen to the radio', 'Rules out a bad idea'], bunk: ['Rest', 'Health and nerves'], tape: ['Watch a tape', 'Uses 20 charge'],
  };

  // --- Sound ----------------------------------------------------------------
  function noises() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    let on = true;
    try { on = localStorage.getItem('gm-store-sound') !== 'off'; } catch { /* Sound stays on. */ }
    if (!Audio || !on) return { drive() {}, place() {}, hit() {}, good() {}, hush() {}, close() {} };
    const context = new Audio(), master = context.createGain();
    master.gain.value = 0.5;
    master.connect(context.destination);
    const buffer = context.createBuffer(1, context.sampleRate * 3, context.sampleRate), data = buffer.getChannelData(0), random = dice(77);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    const loop = (type, frequency, level) => {
      const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
      source.buffer = buffer; source.loop = true; filter.type = type; filter.frequency.value = frequency; gain.gain.value = level;
      source.connect(filter).connect(gain).connect(master);
      source.start();
      return { filter, gain };
    };
    const rain = loop('bandpass', 2600, 0.05), road = loop('lowpass', 240, 0), fire = loop('lowpass', 420, 0);
    // Roughly a flat six: three saws through a low filter.
    const motor = context.createGain(), soften = context.createBiquadFilter();
    soften.type = 'lowpass'; soften.frequency.value = 420; motor.gain.value = 0;
    soften.connect(motor).connect(master);
    const pipes = [1, 1.505, 2.01].map((ratio) => {
      const tone = context.createOscillator();
      tone.type = 'sawtooth'; tone.frequency.value = 60 * ratio;
      tone.connect(soften); tone.start();
      return [tone, ratio];
    });
    const blip = (from, to, length, level, type = 'sine') => {
      const tone = context.createOscillator(), gain = context.createGain(), now = context.currentTime;
      tone.type = type; tone.frequency.setValueAtTime(from, now); tone.frequency.exponentialRampToValueAtTime(to, now + length);
      gain.gain.setValueAtTime(level, now); gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
      tone.connect(gain).connect(master); tone.start(); tone.stop(now + length + 0.05);
    };
    let crackle;
    return {
      drive(speed) {
        const now = context.currentTime, gear = (speed % 11) / 11, pitch = speed < 1 ? 42 : 58 + gear * 62 + speed * 1.1;
        for (const [tone, ratio] of pipes) tone.frequency.setTargetAtTime(pitch * ratio, now, 0.07);
        soften.frequency.setTargetAtTime(280 + speed * 16, now, 0.1);
        motor.gain.setTargetAtTime(0.05 + speed * 0.0016, now, 0.1);
        road.gain.gain.setTargetAtTime(speed * 0.006, now, 0.2);
        rain.gain.gain.setTargetAtTime(0.06, now, 0.3);
      },
      place(inside) {
        const now = context.currentTime;
        motor.gain.setTargetAtTime(0, now, 0.2);
        road.gain.gain.setTargetAtTime(0, now, 0.2);
        rain.filter.frequency.setTargetAtTime(inside ? 700 : 2600, now, 0.3);
        rain.gain.gain.setTargetAtTime(inside ? 0.07 : 0.05, now, 0.3);
        fire.gain.gain.setTargetAtTime(inside ? 0.06 : 0, now, 0.6);
        clearInterval(crackle);
        if (inside) crackle = setInterval(() => { if (Math.random() < 0.5 && context.state === 'running') blip(900 + Math.random() * 2400, 300, 0.02 + Math.random() * 0.03, 0.03 + Math.random() * 0.04, 'triangle'); }, 140);
      },
      hit() { blip(120, 34, 0.35, 0.5, 'triangle'); blip(900, 120, 0.12, 0.12, 'square'); },
      good(right) { if (right) { blip(523, 523, 0.18, 0.08); setTimeout(() => { if (context.state === 'running') blip(784, 784, 0.3, 0.08); }, 110); } else blip(220, 150, 0.4, 0.1); },
      hush(value) { (value ? context.suspend() : context.resume()).catch(() => {}); },
      close() { clearInterval(crackle); context.close().catch(() => {}); },
    };
  }

  // --- Graphics -------------------------------------------------------------
  function studio(THREE, canvas, calm) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    const owned = new Set(), light = matchMedia('(pointer: coarse)').matches;
    const own = (item) => { owned.add(item); return item; };
    const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 600);
    const finishMap = (map, repeat) => {
      own(map);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      if (repeat) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(...repeat); }
      return map;
    };
    const texture = (w, h, draw, repeat) => {
      const sheet = el('canvas');
      sheet.width = w; sheet.height = h;
      draw(sheet.getContext('2d'), w, h);
      return finishMap(new THREE.CanvasTexture(sheet), repeat);
    };
    const photo = (name, repeat, w, h, draw) => {
      const image = window.GosterStoreModels?.picture(name);
      return image ? texture(image.width, image.height, (ctx) => ctx.drawImage(image, 0, 0), repeat) : texture(w, h, draw, repeat);
    };
    const matte = (color, extras = {}) => own(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extras }));
    const size = () => {
      const { clientWidth: w, clientHeight: h } = canvas;
      if (!w || !h) return;
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light ? 1.2 : 1.6, Math.sqrt(3.2e6 / (w * h))));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 76 : 58;
      camera.updateProjectionMatrix();
    };
    return { THREE, renderer, camera, own, texture, photo, matte, size, light, calm, dispose() { for (const item of owned) item.dispose?.(); renderer.dispose(); renderer.forceContextLoss(); } };
  }
  // A drawn fir for a PC without photographs.
  function fir(ctx, w, h) {
    const random = dice(9);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#20150f';
    ctx.fillRect(w * 0.48, h * 0.2, w * 0.04, h * 0.8);
    for (let y = 0.04; y < 0.93; y += 0.012) for (let i = 0; i < 9; i++) {
      const reach = y * w * 0.46 * (0.5 + random() * 0.5), side = random() < 0.5 ? -1 : 1;
      ctx.strokeStyle = random() < 0.5 ? '#22392b' : '#314f39'; ctx.lineWidth = 3 + random() * 4;
      ctx.beginPath(); ctx.moveTo(w / 2, h * y); ctx.lineTo(w / 2 + side * reach, h * (y + 0.03 + random() * 0.03)); ctx.stroke();
    }
  }
  function checks(ctx, w, h) {
    ctx.fillStyle = '#a32020'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0009'; ctx.fillRect(0, 0, w / 2, h); ctx.fillRect(0, 0, w, h / 2);
  }

  // The road: one long strip of bends through the firs.
  const LENGTH = 1560, FLOOD = 960;
  const bend = (s) => 30 * Math.sin(s / 150) + 13 * Math.sin(s / 63 + 1) - 13 * Math.sin(1);
  const rise = (s) => 5 * Math.sin(s / 190) + 1.6 * Math.sin(s / 71);
  const lean = (s) => (bend(s + 2) - bend(s - 2)) / 4;
  async function road(kit) {
    const { THREE, own, photo, texture, matte } = kit, scene = new THREE.Scene(), random = dice(1999);
    const haze = new THREE.Color('#2b3a4b');
    scene.background = haze;
    scene.fog = new THREE.FogExp2(haze, 0.0105);
    scene.add(new THREE.HemisphereLight('#8ba6c8', '#27302b', 2.1));
    const strip = (from, to, up, look, across, along) => {
      const spots = [], uvs = [], faces = [], step = 4, count = Math.ceil((LENGTH + 240) / step);
      for (let i = 0; i <= count; i++) {
        const s = i * step - 60;
        for (const [k, u] of [from, to].entries()) {
          spots.push(bend(s) + u, rise(s) + up - (Math.abs(u) > 12 ? 1.2 : 0), -s);
          uvs.push(across ? (k * Math.abs(to - from)) / across : k, s / along);
        }
        if (i < count) { const a = i * 2; faces.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const shape = own(new THREE.BufferGeometry());
      shape.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3));
      shape.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      shape.setIndex(faces);
      shape.computeVertexNormals();
      const mesh = new THREE.Mesh(shape, look);
      mesh.frustumCulled = false;
      scene.add(mesh);
    };
    const speckle = (base, dots, count, high) => (ctx, w, h) => {
      ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < count; i++) { ctx.fillStyle = dots[i % dots.length]; ctx.fillRect(random() * w, random() * h, 2, high); }
    };
    const grain = photo('road', [1, 1], 256, 256, speckle('#3c3f43', ['#2c2e31', '#4c5054', '#34373a'], 9000, 2));
    const moss = matte('#ffffff', { map: texture(256, 256, speckle('#1f2a1c', ['#2b3a25', '#171f16', '#33402a', '#3a3325'], 12000, 4), [1, 1]), roughness: 1 });
    strip(-70, -3.4, -0.06, moss, 4, 4);
    strip(3.4, 70, -0.06, moss, 4, 4);
    strip(-4.3, 4.3, 0, matte('#7f868f', { map: grain, roughness: 0.34, metalness: 0.12 }), 4, 4);
    const paint = matte('#d8d6cc', { roughness: 0.5, emissive: '#2a2925' }), gold = matte('#e0a72c', { roughness: 0.5, emissive: '#38270a' });
    for (const [a, b, look] of [[-3.62, -3.5, paint], [3.5, 3.62, paint], [-0.17, -0.07, gold], [0.07, 0.17, gold]]) strip(a, b, 0.02, look, 0, 4);

    // Firs, thick on both sides, as crossed cards.
    const place = new THREE.Object3D(), card = own(new THREE.PlaneGeometry(1, 1));
    card.translate(0, 0.5, 0);
    for (let kind = 0; kind < 4; kind++) {
      const map = photo('fir-' + kind, null, 256, 768, fir), wide = map.image.width / map.image.height, list = [];
      for (let i = 0; i < 330; i++) {
        const s = -40 + random() * (LENGTH + 170), side = random() < 0.5 ? -1 : 1, out = 8.5 + random() ** 1.6 * 46, high = 11 + random() * 15, turn = random() * 3;
        for (const extra of [0, Math.PI / 2]) {
          place.position.set(bend(s) + side * out, rise(s) - 1.3, -s);
          place.rotation.set(0, turn + extra, 0);
          place.scale.set(high * wide, high, 1);
          place.updateMatrix();
          list.push(place.matrix.clone());
        }
      }
      const mesh = own(new THREE.InstancedMesh(card, own(new THREE.MeshLambertMaterial({ map, color: '#c4ccd0', alphaTest: 0.45, side: THREE.DoubleSide })), list.length));
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.frustumCulled = false;
      scene.add(mesh);
    }
    // Posts with reflectors.
    const count = Math.floor(LENGTH / 24) * 2;
    const posts = own(new THREE.InstancedMesh(own(new THREE.BoxGeometry(0.1, 1, 0.1)), matte('#c9cbc8'), count));
    const dots = own(new THREE.InstancedMesh(own(new THREE.BoxGeometry(0.13, 0.13, 0.12)), own(new THREE.MeshBasicMaterial({ color: '#ffb84a' })), count));
    place.rotation.set(0, 0, 0); place.scale.set(1, 1, 1);
    for (let i = 0; i < count; i++) {
      const s = Math.floor(i / 2) * 24;
      place.position.set(bend(s) + (i % 2 ? 4.9 : -4.9), rise(s) + 0.42, -s); place.updateMatrix(); posts.setMatrixAt(i, place.matrix);
      place.position.y += 0.4; place.updateMatrix(); dots.setMatrixAt(i, place.matrix);
    }
    posts.frustumCulled = dots.frustumCulled = false;
    scene.add(posts, dots);
    // The sky follows the camera.
    const sky = photo('sky', [2, 1], 512, 256, (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2738'); g.addColorStop(1, '#41536a'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); });
    sky.wrapS = THREE.MirroredRepeatWrapping;
    const dome = new THREE.Mesh(own(new THREE.CylinderGeometry(380, 380, 330, 40, 1, true)), own(new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false, color: '#8fa1b8' })));
    scene.add(dome);

    // Things on the road.
    const bark = matte('#5b4433', { roughness: 1 }), stone = matte('#6e7274', { roughness: 0.95 });
    const trunk = own(new THREE.CylinderGeometry(0.2, 0.3, 3.4, 9)), rock = own(new THREE.DodecahedronGeometry(0.62, 1)), twig = own(new THREE.CylinderGeometry(0.03, 0.06, 1.6, 5));
    const hazards = [];
    let side = 1;
    for (let s = 190; s < LENGTH - 70; s += 66 + random() * 28) {
      if (Math.abs(s - FLOOD) < 80) continue;
      side = random() < 0.72 ? -side : side;
      const x = side * (1.85 + random() * 0.3), thing = new THREE.Group(), log = random() < 0.6;
      if (log) {
        const main = new THREE.Mesh(trunk, bark);
        main.rotation.set(0, 0.2, Math.PI / 2); main.position.y = 0.26;
        thing.add(main);
        for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(twig, bark); t.position.set(-1.3 + i * 0.65, 0.7, (random() - 0.5) * 0.5); t.rotation.set(random() - 0.5, 0, random() - 0.5); thing.add(t); }
      } else for (const [dx, k] of [[0, 1], [0.9, 0.6], [-0.7, 0.45]]) { const r = new THREE.Mesh(rock, stone); r.position.set(dx, 0.4 * k, dx * 0.4); r.rotation.set(random() * 3, random() * 3, 0); r.scale.setScalar(k); thing.add(r); }
      thing.position.set(bend(s) + x, rise(s), -s);
      scene.add(thing);
      hazards.push({ s, x, half: log ? 1.6 : 1.2, hit: false });
    }
    // Water over the road at the dip, with a sign before it.
    const water = new THREE.Mesh(own(new THREE.PlaneGeometry(60, 34)), matte('#31414d', { roughness: 0.06, metalness: 0.55, transparent: true, opacity: 0.94 }));
    water.rotation.x = -Math.PI / 2; water.position.set(bend(FLOOD), rise(FLOOD) + 0.34, -FLOOD);
    scene.add(water);
    const warning = texture(512, 512, (ctx, w, h) => {
      ctx.translate(w / 2, h / 2); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#f4b51e'; ctx.fillRect(-172, -172, 344, 344);
      ctx.strokeStyle = '#1a1406'; ctx.lineWidth = 9; ctx.strokeRect(-156, -156, 312, 312);
      ctx.rotate(-Math.PI / 4);
      ctx.fillStyle = '#1a1406'; ctx.textAlign = 'center'; ctx.font = '800 62px Arial';
      ['WATER', 'OVER', 'ROAD'].forEach((word, i) => ctx.fillText(word, 0, -34 + i * 64));
    });
    const sign = new THREE.Mesh(own(new THREE.PlaneGeometry(1.6, 1.6)), own(new THREE.MeshLambertMaterial({ transparent: true, side: THREE.DoubleSide, map: warning, emissive: '#ffffff', emissiveMap: warning, emissiveIntensity: 0.25 })));
    sign.position.set(bend(FLOOD - 30) + 5.3, rise(FLOOD - 30) + 2.1, -(FLOOD - 30));
    const pole = new THREE.Mesh(own(new THREE.BoxGeometry(0.08, 3, 0.08)), stone);
    pole.position.set(sign.position.x, sign.position.y - 1.4, sign.position.z - 0.06);
    scene.add(sign, pole);

    // Rain around the camera.
    const drops = kit.light ? 500 : 1300, lines = new Float32Array(drops * 6), seeds = Array.from({ length: drops }, () => [random() * 26 - 13, random() * 14, -random() * 30 + 3]);
    const shower = own(new THREE.BufferGeometry());
    shower.setAttribute('position', new THREE.BufferAttribute(lines, 3).setUsage(THREE.DynamicDrawUsage));
    const rain = new THREE.LineSegments(shower, own(new THREE.LineBasicMaterial({ color: '#b9cbe0', transparent: true, opacity: 0.28, fog: false })));
    rain.frustumCulled = false;
    scene.add(rain);

    // The car. Its nose points along +X in the file.
    const car = new THREE.Group(), body = new THREE.Group();
    car.add(body);
    let model = null;
    try { model = await window.GosterStoreModels?.model(THREE, 'car-porsche'); } catch { /* A drawn car stands in. */ }
    if (model) {
      own({ dispose: model.userData.dispose });
      const near = model.getObjectByName('near') || model;
      for (const look of model.userData.looks) { look.color.multiplyScalar(0.9); look.transparent = false; look.depthWrite = true; }
      near.rotation.y = Math.PI / 2;
      body.add(near);
    } else {
      const paintwork = matte('#b01822', { roughness: 0.25, metalness: 0.4 }), dark = matte('#0e1216', { roughness: 0.1 }), profile = new THREE.Shape();
      profile.moveTo(-2.15, 0.3); profile.lineTo(2.1, 0.3); profile.quadraticCurveTo(2.25, 0.62, 1.75, 0.72); profile.lineTo(0.95, 0.84);
      profile.quadraticCurveTo(0.25, 1.3, -0.35, 1.28); profile.quadraticCurveTo(-1.5, 1.1, -2.15, 0.78);
      const shape = own(new THREE.ExtrudeGeometry(profile, { depth: 1.6, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3, curveSegments: 12 }));
      shape.translate(0, 0, -0.8);
      const shell = new THREE.Mesh(shape, paintwork);
      shell.rotation.y = Math.PI / 2;
      const glass = new THREE.Mesh(own(new THREE.BoxGeometry(1.34, 0.3, 1.5)), dark);
      glass.position.set(0, 1.04, 0.1);
      body.add(shell, glass);
      const wheel = own(new THREE.CylinderGeometry(0.33, 0.33, 0.24, 24));
      wheel.rotateZ(Math.PI / 2);
      for (const x of [-0.82, 0.82]) for (const z of [-1.3, 1.3]) { const w = new THREE.Mesh(wheel, dark); w.position.set(x, 0.33, z); body.add(w); }
    }
    const brakes = new THREE.PointLight('#ff3a26', 2, 9), beam = new THREE.SpotLight('#ffe9c4', 1500, 130, 0.5, 0.75, 1.45);
    brakes.position.set(0, 0.8, 2.9);
    beam.position.set(0, 0.85, -2.2); beam.target.position.set(-0.6, -0.35, -22);
    body.add(brakes, beam, beam.target);
    scene.add(car);
    // Something for wet paint to reflect.
    const around = new THREE.PMREMGenerator(kit.renderer), little = new THREE.Scene();
    little.background = new THREE.Color('#34465c');
    const glow = new THREE.Mesh(own(new THREE.SphereGeometry(3)), own(new THREE.MeshBasicMaterial({ color: '#b9c9dc' })));
    glow.position.set(0, 12, -6);
    little.add(glow);
    const mirror = own(around.fromScene(little, 0.06));
    around.dispose();
    scene.environment = mirror.texture;
    scene.environmentIntensity = 0.55;

    return { scene, car, body, hazards, dome, brakes, rainfall(camera, speed, dt) {
      const slope = speed * 0.018;
      seeds.forEach((drop, i) => {
        drop[1] -= dt * 13; drop[2] += dt * speed * 0.9;
        if (drop[1] < -3) { drop[1] += 14; drop[0] = random() * 26 - 13; }
        if (drop[2] > 3) drop[2] -= 30;
        const x = camera.position.x + drop[0], y = camera.position.y + drop[1] - 3, z = camera.position.z + drop[2];
        lines.set([x, y, z, x, y + 0.42, z - slope], i * 6);
      });
      shower.attributes.position.needsUpdate = true;
    } };
  }

  // The cabin: one room with everything that matters in view.
  async function cabin(kit) {
    const { THREE, own, photo, texture, matte } = kit, scene = new THREE.Scene(), random = dice(1972);
    scene.background = new THREE.Color('#0a0c10');
    const logs = (u, v) => photo('log', [u, v], 512, 512, (ctx, w) => {
      for (let y = 0; y < 512; y += 64) { const g = ctx.createLinearGradient(0, y, 0, y + 64); g.addColorStop(0, '#5e4021'); g.addColorStop(0.4, '#a9783f'); g.addColorStop(1, '#3a2712'); ctx.fillStyle = g; ctx.fillRect(0, y, w, 64); }
    });
    const boards = photo('plank', [2.4, 1.9], 512, 512, (ctx, w, h) => { for (let i = 0; i < 6; i++) { ctx.fillStyle = ['#7a5630', '#6b4a28', '#835d35'][i % 3]; ctx.fillRect(i * 86, 0, 84, h); } });
    const wood = matte('#6d4a2a'), dark = matte('#2a1d12'), iron = matte('#26282b', { roughness: 0.55, metalness: 0.6 }), pale = matte('#d9d2c0'), tin = matte('#b9bdc0', { roughness: 0.35, metalness: 0.8 });
    const cube = own(new THREE.BoxGeometry(1, 1, 1));
    const add = (mesh, x, y, z) => { mesh.position.set(x, y, z); mesh.receiveShadow = true; scene.add(mesh); return mesh; };
    const box = (x, y, z, w, h, d, look, turn = 0) => { const mesh = add(new THREE.Mesh(cube, look), x, y, z); mesh.scale.set(w, h, d); mesh.rotation.y = turn; mesh.castShadow = true; return mesh; };
    const round = (x, y, z, r, h, look, top = r) => { const mesh = add(new THREE.Mesh(own(new THREE.CylinderGeometry(top, r, h, 24)), look), x, y, z); mesh.castShadow = true; return mesh; };
    const sheet = (x, y, z, w, h, look, rx = 0, ry = 0) => { const mesh = add(new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), look), x, y, z); mesh.rotation.set(rx, ry, 0); return mesh; };

    // The room, with a hole for the window.
    const back = matte('#a99a84', { map: logs(1.7, 1) });
    for (const [x0, x1, y0, y1] of [[-3.3, -1.15, 0, 2.75], [0.55, 3.3, 0, 2.75], [-1.15, 0.55, 0, 0.95], [-1.15, 0.55, 2.1, 2.75]]) {
      const wall = sheet((x0 + x1) / 2, (y0 + y1) / 2, -2.6, x1 - x0, y1 - y0, back), uv = wall.geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / 6.6, (y0 + uv.getY(i) * (y1 - y0)) / 2.75);
    }
    const sides = matte('#998b78', { map: logs(1.4, 1) });
    sheet(-3.3, 1.375, 0, 5.4, 2.75, sides, 0, Math.PI / 2);
    sheet(3.3, 1.375, 0, 5.4, 2.75, sides, 0, -Math.PI / 2);
    sheet(0, 0, 0, 6.6, 5.4, matte('#a3937c', { map: boards, roughness: 0.62 }), -Math.PI / 2);
    sheet(0, 2.75, 0, 6.6, 5.4, matte('#655a4c', { map: boards }), Math.PI / 2);
    for (const z of [-1.7, 0, 1.6]) box(0, 2.64, z, 6.6, 0.17, 0.19, wood);

    // Window
    const view = own(new THREE.MeshBasicMaterial({ map: photo('cabin-view', null, 512, 384, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5d7796'); g.addColorStop(0.5, '#2c4256'); g.addColorStop(1, '#101a22');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#0e1813';
      for (let i = 0; i < 60; i++) { const x = random() * w, t = 60 + random() * 120; ctx.beginPath(); ctx.moveTo(x, h * 0.62 - t); ctx.lineTo(x + 18, h * 0.62); ctx.lineTo(x - 18, h * 0.62); ctx.fill(); }
    }) }));
    sheet(-0.3, 1.52, -3.3, 3.4, 2.3, view);
    for (const [x, y, w, h] of [[-0.3, 0.92, 1.9, 0.09], [-0.3, 2.13, 1.9, 0.09], [-1.2, 1.52, 0.09, 1.28], [0.6, 1.52, 0.09, 1.28], [-0.3, 1.52, 0.045, 1.2], [-0.3, 1.52, 1.75, 0.045]]) box(x, y, -2.58, w, h, 0.11, wood);
    box(-0.3, 0.9, -2.46, 1.95, 0.04, 0.26, wood);
    const curtain = matte('#b5a9a5', { map: photo('plaid', [0.2, 1], 128, 128, checks) });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(-0.3 + s * (0.99 + i * 0.085), 1.5, -2.5 + (i % 2) * 0.045, 0.1, 1.38, 0.03, curtain, i % 2 ? 0.5 : -0.5);

    // Stove, pipe and firewood
    round(2.1, 0.62, -1.85, 0.36, 0.9, iron); round(2.1, 1.09, -1.85, 0.41, 0.05, iron); round(2.1, 1.95, -1.95, 0.075, 1.75, iron);
    for (const [x, z] of [[1.87, -1.6], [2.33, -1.6], [1.87, -2.1], [2.33, -2.1]]) round(x, 0.09, z, 0.03, 0.18, iron);
    box(2.1, 0.02, -1.85, 1.3, 0.05, 1.25, matte('#5c5f60', { map: photo('rock', [1, 1], 64, 64, (ctx) => { ctx.fillStyle = '#777'; ctx.fillRect(0, 0, 64, 64); }) }));
    const flames = own(new THREE.MeshBasicMaterial({ map: texture(128, 96, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h * 0.75, 4, w / 2, h * 0.6, 66);
      g.addColorStop(0, '#fff3b8'); g.addColorStop(0.35, '#ffac3c'); g.addColorStop(0.75, '#c2410c'); g.addColorStop(1, '#2b0d04');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.fillStyle = ctx.strokeStyle = '#1a1512';
      for (const x of [0.33, 0.66]) ctx.fillRect(w * x - 2, 0, 4, h);
      ctx.lineWidth = 9; ctx.strokeRect(0, 0, w, h);
    }) }));
    sheet(1.9, 0.64, -1.49, 0.36, 0.28, flames, 0, -0.5);
    round(2.04, 1.22, -1.8, 0.13, 0.2, tin, 0.1);
    const billet = own(new THREE.CylinderGeometry(0.075, 0.08, 0.5, 8)), ends = matte('#a5774a'), pile = [];
    for (let i = 0; i < 12; i++) {
      const mesh = add(new THREE.Mesh(billet, i % 3 ? ends : wood), 1.02 + (i % 4) * 0.165 + (Math.floor(i / 4) % 2) * 0.08, 0.09 + Math.floor(i / 4) * 0.145, -2.28);
      mesh.rotation.x = Math.PI / 2; mesh.castShadow = true;
      pile.push(mesh);
    }
    // Shelf with the stores
    for (const y of [0.55, 1.1, 1.65]) box(-2.45, y, -2.4, 1.35, 0.035, 0.34, wood);
    for (const x of [-3.1, -1.8]) box(x, 0.95, -2.4, 0.04, 1.9, 0.34, wood);
    const jugs = [], cans = [], plastic = matte('#9fc4d8', { transparent: true, opacity: 0.72, roughness: 0.2 }), labels = ['#b3372f', '#2f6e4a', '#d8a12c', '#37588c'].map((c) => matte(c, { roughness: 0.5 }));
    for (let i = 0; i < 6; i++) jugs.push(round(-2.97 + i * 0.205, 0.73, -2.4, 0.088, 0.3, plastic, 0.07));
    for (let i = 0; i < 18; i++) cans.push(round(-3.0 + (i % 9) * 0.135, (i < 9 ? 1.12 : 1.67) + 0.07, -2.38, 0.048, 0.13, labels[i % 4]));
    // Bunk
    box(-2.72, 0.32, 0.35, 1.05, 0.1, 2.1, wood);
    for (const z of [-0.65, 1.35]) box(-2.72, 0.42, z, 1.05, 0.75, 0.07, wood);
    box(-2.72, 0.47, 0.35, 1.0, 0.2, 2.0, pale);
    box(-2.7, 0.53, 0.62, 1.06, 0.14, 1.46, matte('#ffffff', { map: photo('plaid', [1, 1], 128, 128, checks), roughness: 1 }));
    box(-2.72, 0.62, -0.4, 0.7, 0.13, 0.36, pale);
    // Table with the radio, a map and the lantern
    box(-0.45, 0.74, -1.05, 1.5, 0.05, 0.78, wood);
    for (const x of [-1.1, 0.2]) for (const z of [-1.35, -0.75]) box(x, 0.36, z, 0.07, 0.72, 0.07, wood);
    box(-0.85, 0.88, -1.12, 0.36, 0.22, 0.13, matte('#8d2b24', { roughness: 0.45 }), 0.22);
    box(-0.8, 0.88, -1.05, 0.17, 0.14, 0.01, tin, 0.22);
    box(-0.72, 1.12, -1.17, 0.008, 0.34, 0.008, tin);
    sheet(-0.25, 0.77, -0.92, 0.5, 0.34, matte('#ffffff', { map: texture(256, 176, (ctx, w, h) => {
      ctx.fillStyle = '#d9d3b4'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#7d9a6a';
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.ellipse(w * 0.6, h * 0.4, 14 + i * 16, 8 + i * 12, 0.4, 0, 7); ctx.stroke(); }
      ctx.strokeStyle = '#b0382c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(10, h); ctx.bezierCurveTo(60, 60, 120, 150, 190, 40); ctx.stroke();
      ctx.strokeStyle = '#3d76a8'; ctx.beginPath(); ctx.moveTo(0, 50); ctx.bezierCurveTo(90, 90, 160, 90, w, 130); ctx.stroke();
    }) }), -Math.PI / 2).rotation.z = 0.15;
    round(0.12, 0.79, -1.15, 0.085, 0.05, iron); round(0.12, 1.02, -1.15, 0.08, 0.04, iron);
    round(0.12, 0.9, -1.15, 0.055, 0.18, own(new THREE.MeshBasicMaterial({ color: '#ffd590', transparent: true, opacity: 0.85 }))).castShadow = false;
    round(-0.62, 0.23, -0.2, 0.18, 0.46, wood, 0.2);
    // Door, and the small set with its tape player
    box(3.26, 1.02, 0.55, 0.07, 2.04, 0.95, dark);
    for (const z of [0.2, 0.55, 0.9]) box(3.22, 1.02, z, 0.03, 1.96, 0.3, wood);
    box(2.75, 0.3, -0.55, 0.62, 0.6, 0.6, wood, -0.6);
    box(2.72, 0.83, -0.55, 0.46, 0.42, 0.4, matte('#1c1d20', { roughness: 0.5 }), -0.95);
    const tube = own(new THREE.MeshBasicMaterial({ color: '#1a2430' }));
    sheet(2.545, 0.85, -0.427, 0.34, 0.27, tube, 0, -0.95);
    const woven = Boolean(window.GosterStoreModels?.picture('rug'));
    sheet(0.5, 0.012, 0.25, 2.7, 2.1, matte(woven ? '#d8d0c8' : '#7c3b2c', woven ? { map: photo('rug'), alphaTest: 0.5, roughness: 1 } : { roughness: 1 }), -Math.PI / 2);
    box(1.55, 0.42, -2.42, 0.035, 0.8, 0.035, ends).rotation.z = 0.18;
    box(1.48, 0.78, -2.42, 0.2, 0.1, 0.03, tin).rotation.z = 0.18;

    // Light
    const sky = new THREE.HemisphereLight('#7f9fc4', '#3a2a1c', 0.5), stove = new THREE.PointLight('#ffa565', 9, 8, 1.7), lantern = new THREE.PointLight('#ffdcb0', 7, 8, 1.6), outside = new THREE.SpotLight('#9dbbe0', 22, 9, 0.75, 0.8, 1.2);
    stove.position.set(1.6, 0.75, -1.1); lantern.position.set(0.14, 1.28, -1.05); outside.position.set(-0.3, 2.5, -4.2); outside.target.position.set(0.3, 0, 0.4);
    lantern.castShadow = !kit.light; lantern.shadow.mapSize.set(1024, 1024); lantern.shadow.bias = -0.004; lantern.shadow.radius = 5;
    kit.renderer.shadowMap.enabled = !kit.light; kit.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // A little light from behind the player, for faces.
    const fill = new THREE.PointLight('#ffe6cc', 4.5, 7, 1.4);
    fill.position.set(-0.4, 1.9, 1.5);
    scene.add(sky, stove, lantern, outside, outside.target, fill);

    // Company, when this PC has the figure.
    let friend = null;
    try {
      const group = await window.gmClerk?.load?.(THREE);
      if (group) {
        group.position.set(1.05, 0, -0.95); group.rotation.y = -0.1;
        own({ dispose: () => group.userData.dispose?.() });
        scene.add(group);
        friend = window.GosterStoreHero?.figure(THREE, group) || null;
      }
    } catch { /* The words are enough. */ }
    const at = { stove: [2.0, 1.28, -1.7], axe: [1.3, 0.42, -2.2], boil: [-2.5, 0.62, -2.2], line: [-0.3, 1.75, -2.5], radio: [-0.8, 1.2, -1.05], bunk: [-2.55, 0.85, 0.2], tape: [2.6, 1.1, -0.45] };
    return {
      scene, friend, at: Object.fromEntries(Object.entries(at).map(([name, spot]) => [name, new THREE.Vector3(...spot)])),
      show({ wood: left, water, food, part, warmth, tape }) {
        pile.forEach((item, i) => { item.visible = i < left * 2; });
        jugs.forEach((item, i) => { item.visible = i < Math.ceil(water / 4); });
        cans.forEach((item, i) => { item.visible = i < food; });
        const day = [1, 0.8, 0.1][part];
        view.color.setRGB(0.1 + day * 0.9, 0.13 + day * 0.87, 0.2 + day * 0.8);
        sky.intensity = 0.28 + day * 0.75; outside.intensity = day * 34;
        lantern.userData.base = part === 2 ? 9 : 4.5; stove.userData.base = 3 + warmth * 0.11;
        tube.color.set(tape ? '#9fc6ff' : '#1a2430');
      },
      flicker(time) {
        const wave = Math.sin(time * 11) * 0.1 + Math.sin(time * 23.7) * 0.07 + Math.sin(time * 5.3) * 0.08;
        stove.intensity = (stove.userData.base || 8) * (1 + wave);
        lantern.intensity = (lantern.userData.base || 6) * (1 + wave * 0.18);
        flames.color.setScalar(0.85 + wave * 0.7);
      },
    };
  }

  // --- The game -------------------------------------------------------------
  const METERS = [['health', 'Health'], ['warmth', 'Warmth'], ['spirits', 'Nerves'], ['charge', 'Charge']], STOCK = [['water', 'L water', 3], ['food', 'meals', 3], ['wood', 'wood', 1]];
  const guide = (tab, topic) => {
    window.GosterMoviesNavigation?.offline?.(tab, topic);
    setTimeout(() => document.querySelector('.offline-tabs [aria-selected=true]')?.focus({ preventScroll: true }), 60);
  };
  function apply(state, change) {
    for (const [name, by] of Object.entries(change)) state[name] = ['water', 'food', 'wood'].includes(name) ? Math.max(0, state[name] + by) : clamp(state[name] + by);
  }
  function begin(items) {
    const state = { turn: 0, health: 100, warmth: 66, spirits: 64, charge: 45, water: 8, food: 8, wood: 3, items, packed: new Set(items), answers: [], done: new Set() };
    for (const name of items) apply(state, ITEMS[name][1]);
    if (items.has('cans') && !items.has('opener')) state.food -= 5;
    return state;
  }
  // Why a job cannot be done now, or nothing.
  function blocked(state, name) {
    if (state.done.has(name)) return 'Done';
    if (state.turn % 3 === 2 && (name === 'axe' || name === 'line')) return 'Too dark';
    if (!state.wood && (name === 'stove' || name === 'boil')) return 'No wood';
    if (state.charge < 20 && name === 'tape') return 'No charge';
    return '';
  }
  function act(state, name) {
    state.done.add(name);
    if (name === 'stove') { apply(state, { wood: -1, warmth: 30 }); return 'That’s better. Dry wood on the left, always.'; }
    if (name === 'axe') { apply(state, { wood: 3, warmth: -4 }); return 'Three more. Stack them where they stay dry.'; }
    if (name === 'boil') { apply(state, { water: 6 }); return 'Rolling boil, one minute. Then it cools with the lid on.'; }
    if (name === 'line') { const caught = Math.random() < 0.8; apply(state, { food: caught ? 3 : 1, warmth: -5, spirits: 3 }); return caught ? 'Two trout. Cook them through.' : 'One small one. It counts.'; }
    if (name === 'radio') { state.hint = true; apply(state, { spirits: 6, ...(state.items.has('crank') ? {} : { charge: -8 }) }); return 'Official bulletin: stay put, boil your water, roads open Thursday.'; }
    if (name === 'bunk') { apply(state, { health: 10, spirits: 7, warmth: 3 }); return 'Go on. I’ll watch the stove.'; }
    apply(state, { charge: -20, spirits: 20 });
    state.tape = true;
    return 'Volume low, blanket on. Best seat in the county.';
  }
  // Time passes for two people. Returns what ran out.
  function pass(state) {
    const night = state.turn % 3 === 2, short = [];
    apply(state, { warmth: (night ? -24 : -13) + (state.items.has('bags') ? 6 : 0) + (state.items.has('clothes') ? 2 : 0), spirits: state.items.has('light') || !night ? -5 : -10 });
    if (state.water < 2.7) { apply(state, { health: -16, spirits: -6 }); short.push('water'); }
    if (state.food < 2) { apply(state, { health: -8, spirits: -8 }); short.push('food'); }
    apply(state, { water: -2.7, food: -2 });
    if (state.warmth < 30) { apply(state, { health: -13 }); short.push('warmth'); }
    if (state.spirits < 15) apply(state, { health: -6 });
    return short;
  }
  function judge(state, drive) {
    const right = state.answers.filter((item) => item.right).length, all = state.answers.length, lived = state.health > 0;
    const care = lived ? state.health * 0.2 + state.spirits * 0.1 : 0, wheel = drive ? Math.max(0, 10 - (state.dents || 0) * 3) : 10;
    const score = Math.round((right / Math.max(1, all)) * 60 + care + wheel);
    return { score, right, all, lived, rank: !lived ? 'Walt found you in time' : score >= 88 ? 'Mountain ready' : score >= 70 ? 'Good company' : score >= 50 ? 'You made it' : 'Cold, but home' };
  }

  let running = null;
  async function start({ drive = true } = {}) {
    if (running) return;
    const dialog = el('dialog', 'cabin'), canvas = el('canvas', 'cabin-view'), still = el('div', 'cabin-still'), hud = el('div', 'cabin-hud'), spots = el('div', 'cabin-spots');
    const talk = el('section', 'cabin-talk'), who = el('p', 'cabin-who', NAME), line = el('p', 'cabin-line'), heard = el('p', 'sr-only'), picks = el('div', 'cabin-picks');
    const panel = el('section', 'cabin-panel'), shade = el('div', 'cabin-shade'), leave = el('button', 'cabin-leave', 'Leave');
    dialog.id = 'cabinGame';
    dialog.tabIndex = -1;
    dialog.setAttribute('aria-label', 'Seventy-two hours at the cabin');
    heard.setAttribute('aria-live', 'polite');
    line.setAttribute('aria-hidden', 'true');
    shade.setAttribute('aria-hidden', 'true');
    talk.append(who, line, heard, picks);
    talk.hidden = panel.hidden = spots.hidden = true;
    dialog.append(canvas, still, spots, hud, talk, panel, leave, shade);
    document.body.append(dialog);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, control = new AbortController(), { signal } = control;
    const game = running = { dialog, phase: 'pack', state: null, paused: false };
    let kit = null, scene = null, frame = 0, last = 0, tick = () => {}, sound = null, ended = false, letter = '', hurry = null, typing = 0;
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const end = (next) => { if (!ended) { dialog.close(); next?.(); } };
    dialog.addEventListener('close', () => {
      ended = true;
      running = null;
      clearInterval(typing);
      control.abort();
      cancelAnimationFrame(frame);
      sound?.close();
      kit?.dispose();
      dialog.remove();
      if (holder?.isConnected && holder.querySelector('.cabin-card')) { mount(holder); setTimeout(() => { if (document.activeElement === document.body) holder.querySelector('#cabinDrive')?.focus({ preventScroll: true }); }, 60); }
    }, { once: true });
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); pause(); });
    leave.onclick = pause;
    dialog.showModal();
    sound = noises();

    function loop(now) {
      if (ended) return;
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      if (!kit || !scene || document.hidden || game.paused) return;
      tick(dt, now / 1000);
      kit.renderer.render(scene, kit.camera);
    }
    async function black(on) { shade.classList.toggle('is-dark', on); await wait(calm ? 30 : 520); }
    function picture(name) {
      const image = name && window.GosterStoreModels?.picture(name);
      still.replaceChildren();
      still.hidden = !name;
      if (image) { const copy = el('canvas'); copy.width = image.width; copy.height = image.height; copy.getContext('2d').drawImage(image, 0, 0); still.append(copy); }
    }
    function pause() {
      if (ended) return;
      const open = dialog.querySelector('.cabin-pause');
      if (open) { open.querySelector('button').click(); return; }
      if (game.phase === 'result') { end(); return; }
      game.paused = true;
      sound.hush(true);
      // The controller works the question, not the road, until it is answered.
      const driving = dialog.hasAttribute('data-driving');
      dialog.removeAttribute('data-driving');
      const held = document.activeElement, sheet = el('div', 'cabin-pause'), inner = el('div'), stay = el('button', 'button primary', 'Keep going'), go = el('button', 'button secondary', 'Leave the cabin');
      for (const item of dialog.children) item.inert = true;
      inner.append(el('h2', '', 'Leave now?'), el('p', '', 'This run is not saved.'), stay, go);
      sheet.append(inner);
      stay.onclick = () => { game.paused = false; dialog.toggleAttribute('data-driving', driving); sound.hush(false); for (const item of dialog.children) item.inert = false; sheet.remove(); last = 0; (held?.isConnected ? held : dialog).focus(); };
      go.onclick = () => end();
      dialog.append(sheet);
      stay.focus();
    }

    // Type a line out, then offer the answers. Choosing early finishes the line.
    function say(text, options = ['Go on'], pose = 'open') {
      return new Promise((resolve) => {
        hurry?.();
        clearInterval(typing);
        talk.hidden = false;
        talk.classList.toggle('is-chat', !options);
        who.textContent = NAME; heard.textContent = text; line.textContent = '';
        picks.replaceChildren();
        game.friend?.gesture(pose, performance.now() / 1000, Math.max(1.6, text.length / 26));
        let at = 0;
        const offer = () => {
          clearInterval(typing);
          letter = ''; hurry = null;
          line.textContent = text;
          if (!options) { resolve(); return; }
          picks.replaceChildren(...options.map((label, i) => { const pick = el('button', 'cabin-pick', label); pick.onclick = () => { talk.hidden = true; resolve(i); }; return pick; }));
          if (!game.paused) picks.firstElementChild.focus({ preventScroll: true });
        };
        if (calm) { offer(); return; }
        hurry = offer;
        typing = setInterval(() => {
          if (game.paused) return;
          letter = text[++at] || ' ';
          line.textContent = text.slice(0, at);
          if (at >= text.length) offer();
        }, 26);
      });
    }
    // A press anywhere finishes a line that has answers.
    dialog.addEventListener('pointerdown', (event) => { if (!event.target.closest('button')) hurry?.(); }, { signal });
    dialog.addEventListener('keydown', (event) => { if (hurry && !talk.classList.contains('is-chat') && (event.key === 'Enter' || event.key === ' ') && !event.target.closest('button')) { event.preventDefault(); hurry(); } }, { signal });

    // --- 1. Pack ---
    function pack() {
      return new Promise((resolve) => {
        const chosen = new Set(), hint = el('p', 'cabin-hint'), grid = el('div', 'cabin-trunk'), go = el('button', 'button primary', 'Close the trunk');
        hint.setAttribute('aria-live', 'polite');
        const tell = () => {
          const left = ROOM - chosen.size;
          hint.textContent = left ? 'Two people, three days. The trunk holds ' + ROOM + ' things. ' + left + ' to go.' : 'It’s full. Take something out to swap.';
          go.disabled = left > 0;
        };
        for (const name of ORDER) {
          const thing = el('button', 'cabin-thing', ITEMS[name][0]);
          thing.setAttribute('aria-pressed', 'false');
          thing.dataset.thing = name;
          thing.onclick = () => { if (chosen.has(name)) chosen.delete(name); else if (chosen.size < ROOM) chosen.add(name); thing.setAttribute('aria-pressed', String(chosen.has(name))); tell(); };
          grid.append(thing);
        }
        go.onclick = () => { panel.hidden = true; resolve(chosen); };
        tell();
        panel.className = 'cabin-panel is-pack';
        panel.hidden = false;
        panel.replaceChildren(el('h1', '', 'Pack the trunk'), hint, grid, go);
        grid.firstElementChild.focus();
      });
    }

    // --- 2. Drive ---
    async function journey(state) {
      const world = await road(kit);
      if (ended) return;
      scene = world.scene;
      kit.size();
      picture(null);
      const { camera } = kit, keys = new Set(), touch = { x: 0 }, me = { s: 0, x: 1.8, v: 0, speed: 0, shake: 0, dents: 0 };
      game.drive = me;
      const meter = el('div', 'cabin-road'), dial = el('b', '', '0'), left = el('span'), steer = el('div', 'cabin-steer');
      meter.append(dial, document.createTextNode(' km/h'), left);
      hud.replaceChildren(meter);
      for (const [name, way, text] of [['Steer left', -1, '◀'], ['Steer right', 1, '▶']]) {
        const pad = el('button', '', text);
        pad.setAttribute('aria-label', name);
        pad.tabIndex = -1;
        pad.onpointerdown = (event) => { pad.setPointerCapture(event.pointerId); touch.x = way; event.preventDefault(); };
        pad.onpointerup = pad.onpointercancel = () => { touch.x = 0; };
        steer.append(pad);
      }
      dialog.append(steer);
      const ways = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };
      const steering = () => dialog.hasAttribute('data-driving') && !game.paused;
      addEventListener('keydown', (event) => { if (steering() && ways[event.code]) { keys.add(ways[event.code]); event.preventDefault(); event.stopPropagation(); } }, { signal, capture: true });
      addEventListener('keyup', (event) => keys.delete(ways[event.code]), { signal, capture: true });
      const lines = [[30, 'Arrows or the left stick. Keep right, and watch for branches.'], [230, 'Phones are out, so no maps either. Good thing I know the way.'], [430, 'Gas pumps need power. I fill up at half a tank. Always.'], [640, 'See that? Not one light in the valley.'],
        [1090, 'If we get split up: cabin, then the grange hall, then my sister’s. Three places, written down.'], [1330, 'Nearly there. Smell that? Wood smoke. Walt’s home.']];
      let quiet, flooded = false, asked = false, finish;
      const chat = (text) => { clearTimeout(quiet); say(text, null); quiet = setTimeout(() => { if (talk.classList.contains('is-chat')) talk.hidden = true; }, 2600 + text.length * 48); };
      const done = new Promise((resolve) => { finish = resolve; }), target = new kit.THREE.Vector3();
      const aim = (dt) => {
        const s = me.s, back = s - 6.4 - me.speed * 0.045, k = dt ? 1 - Math.exp(-dt * 6) : 1;
        world.car.position.set(bend(s) + me.x, rise(s), -s);
        world.car.rotation.set(Math.atan((rise(s + 2) - rise(s - 2)) / 4), -Math.atan(lean(s)) - me.v * 0.03, 0, 'YXZ');
        world.body.rotation.z = -me.v * 0.008;
        camera.position.x += (bend(back) + me.x * 0.72 - camera.position.x) * k;
        camera.position.y += (rise(back) + 2.15 - camera.position.y) * k;
        camera.position.z = -back;
        if (me.shake > 0) {
          if (!calm) { camera.position.x += (Math.random() - 0.5) * me.shake * 0.25; camera.position.y += (Math.random() - 0.5) * me.shake * 0.2; }
          me.shake = Math.max(0, me.shake - dt * 2.4);
        }
        target.set(bend(s + 15) + me.x * 0.5, rise(s + 15) + 0.95, -(s + 15));
        camera.lookAt(target);
        world.dome.position.set(camera.position.x, 95, camera.position.z);
      };
      async function flood() {
        dialog.removeAttribute('data-driving');
        keys.clear();
        clearTimeout(quiet);
        const order = shuffled([0, 1]), labels = ['Turn around and take the ridge road', 'It looks shallow. Go through slowly'];
        const pick = order[await say('Water’s right across the road, and it’s moving. I can’t see the bottom.', order.map((i) => labels[i]), 'think')];
        if (ended) return;
        sound.good(pick === 0);
        state.answers.push({ topic: 'go', right: pick === 0, text: 'Water over the road: turn around. A foot of moving water can carry off a small car.' });
        if (pick === 0) await say('Good. Turn around, don’t drown. Costs us ten minutes.');
        else {
          apply(state, { warmth: -18, health: -10, spirits: -8 });
          const lost = ['bags', 'clothes', 'tapes', 'light'].find((name) => state.items.delete(name));
          await say('It lifted us. A foot of water can float a small car. We got out, but the trunk took water' + (lost ? ', and that was it for ' + ITEMS[lost][0].toLowerCase() + '.' : '.'));
        }
        if (ended) return;
        await black(true);
        Object.assign(me, { s: FLOOD + 46, x: 1.8, v: 0, speed: 9 });
        flooded = true;
        aim(0);
        dialog.setAttribute('data-driving', '');
        dialog.focus();
        await black(false);
      }
      tick = (dt) => {
        const device = [...(navigator.getGamepads?.() || [])].find((item) => item?.axes && item.connected !== false), axis = device?.axes[0] || 0, press = (i) => Number(Boolean(device?.buttons[i]?.pressed));
        const turn = !steering() ? 0 : clamp(Number(keys.has('right')) - Number(keys.has('left')) + touch.x + (Math.abs(axis) > 0.14 ? axis : 0) + press(15) - press(14), -1, 1);
        const push = keys.has('up') || press(7) ? 31 : keys.has('down') || press(6) ? 13 : 25;
        const stop = !flooded && me.s > FLOOD - 110, wide = Math.abs(me.x) > 3.5;
        const want = stop ? Math.max(0, (FLOOD - 26 - me.s) * 0.42) : wide ? 13 : push - me.dents * 2;
        me.speed += (want - me.speed) * (1 - Math.exp(-dt * (stop ? 3.4 : want < me.speed ? 2.2 : 0.7)));
        me.s += me.speed * dt;
        // The bend pulls the car outward, more when it goes faster.
        const curve = (lean(me.s + 3) - lean(me.s - 3)) / 6;
        me.v += (turn * (4.4 + me.speed * 0.13) - curve * me.speed * me.speed * 0.5 - me.v) * (1 - Math.exp(-dt * 6));
        me.x = clamp(me.x + me.v * dt * Math.min(1, me.speed / 8), -4.5, 4.5);
        for (const thing of world.hazards) if (!thing.hit && Math.abs(thing.s - me.s) < 2.3 && Math.abs(thing.x - me.x) < thing.half + 0.72) {
          thing.hit = true; me.dents = Math.min(3, me.dents + 1); me.speed *= 0.3; me.shake = 1;
          sound.hit();
          if (me.dents === 1) chat('Easy. That’s the bumper. Slow down for the bends.');
        }
        me.next = world.hazards.find((thing) => thing.s > me.s + 2) || null;
        world.brakes.intensity = stop || want < me.speed - 2 ? 12 : 2;
        while (lines.length && me.s > lines[0][0]) { const [, text] = lines.shift(); if (!stop) chat(text); }
        aim(dt);
        world.rainfall(camera, me.speed, calm ? dt * 0.4 : dt);
        sound.drive(me.speed);
        dial.textContent = String(Math.round(me.speed * 3.6));
        left.textContent = Math.max(0, (LENGTH - me.s) * 0.0127).toFixed(1) + ' km to the cabin';
        if (stop && me.speed < 0.6 && !asked) { asked = true; flood(); }
        if (me.s > LENGTH) finish();
      };
      aim(0);
      game.phase = 'drive';
      dialog.setAttribute('data-driving', '');
      dialog.focus();
      black(false);
      await done;
      dialog.removeAttribute('data-driving');
      steer.remove();
      clearTimeout(quiet);
      hurry?.();
      talk.hidden = true;
      state.dents = me.dents;
    }

    // --- 3. The cabin ---
    function gauges(state) {
      const top = el('div', 'cabin-time'), bars = el('div', 'cabin-bars'), stock = el('div', 'cabin-stock');
      top.append(el('b', '', 'Day ' + (Math.floor(state.turn / 3) + 1)), document.createTextNode(' ' + PARTS[state.turn % 3]));
      for (const [name, text] of METERS) {
        const bar = el('div', 'cabin-bar' + (state[name] < 30 ? ' is-low' : ''));
        bar.style.setProperty('--level', state[name] / 100);
        bar.append(el('span', '', text), el('i'));
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', text + ' ' + Math.round(state[name]) + ' of 100');
        bars.append(bar);
      }
      for (const [name, text, low] of STOCK) {
        const item = el('span', state[name] < low ? 'is-low' : '');
        item.append(el('b', '', String(Math.round(state[name]))), document.createTextNode(' ' + text));
        stock.append(item);
      }
      hud.replaceChildren(top, bars, stock);
    }
    async function stay(state) {
      const world = await cabin(kit);
      if (ended) return;
      scene = world.scene;
      game.friend = world.friend;
      kit.size();
      picture(null);
      const { camera } = kit, look = new kit.THREE.Vector3(0.15, 1.12, -2.2), want = look.clone(), drift = { x: 0, y: 0 }, point = new kit.THREE.Vector3(), buttons = new Map();
      game.phase = 'cabin';
      sound.place(true);
      dialog.addEventListener('pointermove', (event) => { drift.x = event.clientX / innerWidth - 0.5; drift.y = event.clientY / innerHeight - 0.5; }, { signal });
      camera.position.set(0.1, 1.56, 2.28);
      tick = (dt, time) => {
        const narrow = camera.aspect < 1, k = 1 - Math.exp(-dt * 3), sway = calm || buttons.size ? 0 : 1;
        camera.position.x += (drift.x * 0.35 * sway + 0.1 - camera.position.x) * k;
        camera.position.y += (1.56 - drift.y * 0.12 * sway - camera.position.y) * k;
        camera.position.z = narrow ? 2.5 : 2.28;
        want.set(0.1 + drift.x * 1.1 * sway, 1.1 - drift.y * 0.3 * sway, -2.2);
        look.lerp(want, k);
        camera.lookAt(look);
        if (!calm) world.flicker(time);
        world.friend?.update(time, Math.max(0.001, dt), { viewer: camera.position, engaged: !talk.hidden, letter, still: calm });
        camera.updateMatrixWorld();
        // On a phone the jobs are a plain list, so they need no places.
        if (!narrow) for (const [name, node] of buttons) {
          point.copy(world.at[name]).project(camera);
          node.style.left = ((clamp(point.x, -0.84, 0.84) + 1) * 50).toFixed(2) + '%';
          node.style.top = ((1 - clamp(point.y, -0.42, 0.62)) * 50).toFixed(2) + '%';
        }
      };
      const show = (part = state.turn % 3) => { gauges(state); world.show({ ...state, part }); };
      const choose = () => new Promise((resolve) => {
        buttons.clear();
        for (const [name, [title, note]] of Object.entries(ACTS)) {
          const why = blocked(state, name), node = el('button', 'cabin-spot');
          node.dataset.act = name;
          node.disabled = Boolean(why);
          node.append(el('b', '', title), el('span', '', why || note));
          node.onclick = () => { buttons.clear(); spots.hidden = true; resolve(name); };
          buttons.set(name, node);
        }
        spots.replaceChildren(...buttons.values());
        spots.hidden = false;
        spots.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
      });
      show();
      await black(false);
      await say((drive ? 'Home. Boots off.' : 'You made it.') + ' Three days, then the roads open. You take the big decisions, I’ll take the stove.', ['Let’s do it'], 'wave');
      for (state.turn = 0; state.turn < 9; state.turn++) {
        if (ended) return;
        state.tape = false;
        state.done = new Set();
        show();
        const event = EVENTS[state.turn], order = shuffled(state.hint ? [0, 1] : [0, 1, 2]);
        state.hint = false;
        const pick = order[await say(event.text, order.map((i) => event.answers[i][0]), event.pose)];
        if (ended) return;
        const [, reply, change] = event.answers[pick], softened = { ...change };
        const helped = change.health < 0 && ((event.topic === 'aid' && state.items.has('aid')) || (event.topic === 'air' && state.items.has('alarm')));
        if (helped) softened.health = Math.round(change.health / 2);
        apply(state, softened);
        sound.good(pick === 0);
        show();
        state.answers.push({ topic: event.topic, right: pick === 0, text: event.fact });
        await say(reply + (!helped ? '' : event.topic === 'aid' ? ' Good thing we packed the first aid kit.' : ' The alarm went off before it got bad.'), ['Go on'], pick === 0 ? 'nod' : 'shrug');
        for (let left = 2; left > 0; left--) {
          if (ended) return;
          talk.hidden = false;
          talk.classList.add('is-chat');
          who.textContent = PARTS[state.turn % 3];
          line.textContent = heard.textContent = left === 2 ? 'Time for two jobs before it changes.' : 'One more job.';
          picks.replaceChildren();
          const said = act(state, await choose());
          if (ended) return;
          show();
          await say(said, ['Go on'], 'nod');
        }
        if (ended) return;
        const short = pass(state);
        if (state.health <= 0) break;
        if (state.turn < 8) {
          await black(true);
          show((state.turn + 1) % 3);
          await wait(250);
          await black(false);
          if (short.length && !ended) await say(short.includes('water') ? 'We’re out of clean water. That comes before everything else.' : short.includes('food') ? 'Cupboard’s bare. Try the lake while it’s light.' : 'I can see my breath in here. Stove first.', ['Go on'], 'think');
        }
      }
      if (!ended) result(state);
    }
    function result(state) {
      const verdict = judge(state, drive), { score, right, all, lived, rank } = verdict, list = el('ul', 'cabin-lessons');
      game.phase = 'result';
      game.result = verdict;
      talk.hidden = spots.hidden = hud.hidden = true;
      let best = 0;
      try { best = Number(localStorage.getItem(BEST)) || 0; localStorage.setItem(BEST, String(Math.max(best, score))); } catch { /* Not kept. */ }
      for (const item of state.answers.filter((answer) => !answer.right)) {
        const row = el('li'), read = el('button', '', 'Read more');
        read.setAttribute('aria-label', 'Read more: ' + item.text.split('. ')[0]);
        read.onclick = () => end(() => guide('guide', item.topic));
        row.append(el('span', '', item.text), read);
        list.append(row);
      }
      for (const name of state.packed) if (ITEMS[name][2]) list.append(el('li', '', ITEMS[name][0] + ': ' + ITEMS[name][2]));
      for (const name of ['water', 'opener', 'crank', 'aid']) if (!state.packed.has(name)) list.append(el('li', '', 'Left behind: ' + ITEMS[name][0].toLowerCase() + '. Put it in your real kit first.'));
      const again = el('button', 'button primary', 'Play again'), read = el('button', 'button secondary', 'Open the survival guide'), films = el('button', 'button secondary', 'Watch a saved film'), actions = el('div', 'cabin-actions');
      again.onclick = () => end(() => start({ drive }));
      read.onclick = () => end(() => guide('guide'));
      films.onclick = () => end(() => guide('films'));
      actions.append(again, read, films);
      const how = (lived ? 'The networks are back and the road is open. ' : 'Walt saw no smoke and came to look. You are both all right. ') + right + ' of ' + all + ' decisions matched the guide.' + (best ? score > best ? ' Your best yet.' : ' Best: ' + best + '.' : '');
      panel.className = 'cabin-panel is-result';
      panel.hidden = false;
      panel.replaceChildren(el('p', 'cabin-score', score + ' of 100'), el('h1', '', rank), el('p', 'cabin-hint', how));
      if (list.children.length) panel.append(el('h2', '', 'For the real thing'), list);
      panel.append(actions);
      again.focus();
    }

    try {
      await window.GosterStoreModels?.prepare();
      if (ended) return;
      picture('cabin-out');
      const setup = import(THREE_URL).then((THREE) => {
        if (ended) return;
        kit = studio(THREE, canvas, calm);
        addEventListener('resize', kit.size, { signal });
        kit.size();
        frame = requestAnimationFrame(loop);
      });
      setup.catch(() => {});
      const state = game.state = begin(await pack());
      await black(true);
      await setup;
      if (drive) {
        await journey(state);
        if (ended) return;
        await black(true);
        scene = null;
        picture('cabin-out');
        sound.place(false);
        hud.replaceChildren();
        await black(false);
        await wait(calm ? 900 : 2600);
        if (ended) return;
        await black(true);
      }
      await stay(state);
    } catch (error) {
      if (ended) return;
      console.warn('The cabin could not open.', error);
      game.phase = 'result';
      talk.hidden = true;
      shade.classList.remove('is-dark');
      const back = el('button', 'button primary', 'Open the survival guide');
      back.onclick = () => end(() => guide('guide'));
      panel.className = 'cabin-panel';
      panel.hidden = false;
      panel.replaceChildren(el('h1', '', 'The road is closed'), el('p', 'cabin-hint', 'The 3D graphics did not start on this screen. The survival guide works without them.'), back);
      back.focus();
    }
  }

  // --- The card on the page -------------------------------------------------
  let holder = null;
  function mount(target) {
    holder = target;
    const card = el('section', 'cabin-card'), art = el('div', 'cabin-art'), copy = el('div', 'cabin-copy'), actions = el('div', 'cabin-actions');
    const go = el('button', 'button primary', 'Drive to the cabin'), direct = el('button', 'button secondary', 'Start at the cabin');
    go.id = 'cabinDrive'; direct.id = 'cabinStart';
    go.onclick = () => start({ drive: true });
    direct.onclick = () => start({ drive: false });
    actions.append(go, direct);
    let best = 0;
    try { best = Number(localStorage.getItem(BEST)) || 0; } catch { /* None yet. */ }
    copy.append(el('h2', '', 'Seventy-two hours'), el('p', '', 'The networks are down and ' + NAME + ' has a cabin past Alder Pass. Pack eight things, drive up through the rain, then make nine decisions that could come up in a real outage. The ones you miss come back as a list to read.'));
    if (best) copy.append(el('p', 'cabin-best', 'Best so far: ' + best + ' of 100'));
    copy.append(actions, el('p', 'offline-note', 'It also starts in the video store: turn up the news on one of the televisions.'),
      el('p', 'offline-note', 'Porsche 911 Carrera 4S model by Lionsharp Studios, based on work by Karol Miklas, CC BY-SA 4.0. Recoloured and simplified.'),
      el('p', 'offline-note', 'Other cars outside the store, CC BY 4.0, recoloured and simplified: Volvo 240 by Libau Media; BMW M3 and Lexus SC300 by Lexyc16; Crown Victoria taxi by 8sianDude; Subaru by alexdelker; Land Cruiser by Danila Davydov; Nissan pickup by Gabee; Honda Civic by tiedtke. Furnishings and brick by Poly Haven, CC0. Product photographs from Open Food Facts contributors, CC BY-SA.'));
    card.append(art, copy);
    target.replaceChildren(card);
    window.GosterStoreModels?.prepare().then(() => {
      const image = window.GosterStoreModels.picture('cabin-out');
      if (!image || !art.isConnected) return;
      const view = el('canvas');
      view.width = image.width; view.height = image.height;
      view.getContext('2d').drawImage(image, 0, 0);
      art.replaceChildren(view);
    });
  }
  window.GosterCabin = Object.freeze({ mount, start, EVENTS, ITEMS, ORDER, ACTS, rules: { begin, blocked, act, pass, judge, apply }, get now() { return running; } });
})();
