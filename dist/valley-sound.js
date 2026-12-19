/* Everything there is to hear in Alder Pass. Weather, engine, wheels and wind
   are made here. Footsteps, knocks, music and voices are private files on this
   PC, and the game also works without them. */
(() => {
  'use strict';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  // Which footsteps and knocks belong to a surface.
  const STEPS = { asphalt: 'concrete', stone: 'concrete', brick: 'concrete', wall: 'concrete', roof: 'concrete', grass: 'grass', gravel: 'grass', sand: 'grass', wood: 'wood', metal: 'metal', rail: 'metal', grate: 'metal', car: 'metal' };

  function create({ volume = 0.8, music = 0.6, voice = 1 } = {}) {
    const Audio = window.AudioContext || window.webkitAudioContext; let context = null, over = false;
    try { context = Audio ? new Audio({ latencyHint: 'interactive' }) : null; } catch { /* Silent. */ }
    const levels = { volume, music, voice }, buffers = new Map(), nodes = {};
    if (!context) return { levels, wake() {}, frame() {}, play() {}, step() {}, ui() {}, say: async () => 0, level: () => 0, hush() {}, song() {}, set() {}, pause() {}, stop() {}, get context() { return null; } };
    const gain = (value, to) => { const node = context.createGain(); node.gain.value = value; if (to) node.connect(to); return node; }, filter = (type, frequency, Q, to) => { const node = context.createBiquadFilter(); node.type = type; node.frequency.value = frequency; node.Q.value = Q; node.connect(to); return node; };
    const limit = context.createDynamicsCompressor(); limit.threshold.value = -9; limit.ratio.value = 8; limit.connect(context.destination);
    const master = gain(0, limit), world = gain(1, master), songs = gain(music, master), voices = gain(voice, master), buttons = gain(0.5, master);
    // A short made-up room gives knocks and thunder some valley.
    const tail = context.createBuffer(2, context.sampleRate * 2.4, context.sampleRate); for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; } const hall = context.createConvolver(); hall.buffer = tail; hall.connect(gain(0.16, world)); const send = gain(0.5, hall);
    const hiss = context.createBuffer(2, context.sampleRate * 4, context.sampleRate); for (let c = 0; c < 2; c++) { const d = hiss.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const noise = (to, rate = 1) => { const node = context.createBufferSource(); node.buffer = hiss; node.loop = true; node.playbackRate.value = rate; node.connect(to); node.start(0, Math.random() * 3); return node; };
    const bed = (name, rate, ...chain) => { const out = nodes[name] = gain(0, world); let to = out; for (const [type, frequency, Q] of chain.reverse()) to = filter(type, frequency, Q, to); nodes[name + 'Tone'] = to; noise(to, rate); };
    bed('rain', 1, ['highpass', 900, 0.4], ['lowpass', 6800, 0.3]); bed('drum', 0.5, ['bandpass', 420, 0.5]); bed('wind', 0.5, ['bandpass', 320, 0.9], ['lowpass', 700, 0.4]); bed('rush', 0.8, ['highpass', 500, 0.4], ['lowpass', 2600, 0.5]); bed('lake', 0.35, ['lowpass', 380, 0.6]);
    bed('roll', 0.7, ['bandpass', 560, 0.8]); bed('grain', 1.2, ['bandpass', 2300, 1.4]); bed('skid', 1, ['bandpass', 980, 5]); bed('scrape', 1.1, ['bandpass', 3400, 3.2]); bed('fire', 0.4, ['lowpass', 520, 0.7]); bed('road', 0.5, ['lowpass', 300, 0.6]);
    // A flat six from a handful of waves and a crooked curve.
    const engine = nodes.engine = gain(0, world), bite = context.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.4 + 0.35 * x * x); } bite.curve = curve; const pipe = filter('lowpass', 900, 1.1, engine); bite.connect(pipe);
    const waves = [[0.5, 'sawtooth', 0.32], [1, 'sawtooth', 0.4], [1.5, 'triangle', 0.42], [2, 'square', 0.12], [3.01, 'sawtooth', 0.12]].map(([times, type, level]) => { const node = context.createOscillator(); node.type = type; node.connect(gain(level, bite)); node.start(); return [node, times]; }); const breath = gain(0.2, bite); noise(filter('bandpass', 700, 0.8, breath), 0.7);

    async function load(name) { if (!buffers.has(name)) buffers.set(name, (async () => { const bytes = await window.GosterStoreModels?.bytes?.(name + '.ogg').catch(() => null); if (!bytes) return null; try { return await context.decodeAudioData(bytes.slice(0)); } catch { return null; } })()); return buffers.get(name); }
    // Knocks that have no file are a short filtered burst.
    function knock(tone, length, level, pan = 0, to = world) { const t = context.currentTime, node = context.createBufferSource(), g = context.createGain(), f = context.createBiquadFilter(), p = context.createStereoPanner(); node.buffer = hiss; f.type = 'bandpass'; f.frequency.value = tone; f.Q.value = 0.9; g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length); p.pan.value = pan; node.connect(f).connect(g).connect(p).connect(to); node.start(t, Math.random() * 3); node.stop(t + length + 0.02); }
    function tone(frequency, length, level, { to = buttons, type = 'sine', end = frequency, at = 0 } = {}) { const t = context.currentTime + at, node = context.createOscillator(), g = context.createGain(); node.type = type; node.frequency.setValueAtTime(frequency, t); node.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + length); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + length); node.connect(g).connect(to); node.start(t); node.stop(t + length + 0.03); }
    function play(name, { level = 1, rate = 1, pan = 0, count = 5, echo = 0 } = {}) {
      if (over || context.state !== 'running') return; const full = count ? name + '-' + Math.floor(Math.random() * count) : name;
      load(full).then((buffer) => { if (over) return; if (!buffer) return knock(/metal|clank|tin/.test(name) ? 2100 : /wood/.test(name) ? 420 : 900, /clank/.test(name) ? 0.3 : 0.09, 0.4 * level, pan); const node = context.createBufferSource(), g = gain(level, world), p = context.createStereoPanner(); node.buffer = buffer; node.playbackRate.value = rate * (0.94 + Math.random() * 0.12); p.pan.value = clamp(pan, -1, 1); node.connect(p).connect(g); if (echo) g.connect(send); node.start(); });
    }
    function step(kind, level = 0.4, pan = 0) { const name = STEPS[kind] || 'concrete'; if (name === 'metal') play('k-tin', { level: level * 0.5, rate: 0.75, pan }); play('k-' + (name === 'metal' ? 'concrete' : name), { level: level * (name === 'grass' ? 0.9 : 1), pan }); if (wetness > 0.4 && name !== 'wood') knock(3000, 0.07, level * 0.12 * wetness, pan); }
    const EVENTS = {
      jump: () => knock(700, 0.12, 0.12), land: (kind, hard = 0.3) => { step(kind, 0.5 + hard * 0.7); if (hard > 0.5) knock(140, 0.22, 0.7 * hard); }, roll: (kind) => { step(kind, 0.8); knock(260, 0.4, 0.35); }, slide: () => { knock(1500, 0.7, 0.22); }, vault: (kind) => { step(kind, 0.7); knock(900, 0.16, 0.16); }, grab: (kind) => { step(kind === 'metal' ? 'metal' : 'stone', 0.6); knock(240, 0.1, 0.35); }, climb: () => knock(620, 0.3, 0.14), reach: () => knock(820, 0.14, 0.14), bump: () => knock(150, 0.16, 0.6), wallrun: (kind) => step(kind, 0.7),
      flip: () => knock(1200, 0.35, 0.12), zip: () => play('k-clank', { level: 0.5, echo: 1 }), drop: () => knock(500, 0.12, 0.2), splash: () => { knock(700, 0.9, 0.8); knock(2600, 0.7, 0.4); }, fell: () => { knock(110, 0.4, 1); step('grass', 1); },
      pop: () => { play('k-tap', { level: 0.9, rate: 1.3 }); knock(1900, 0.06, 0.4); }, push: () => step('asphalt', 0.4), grind: () => play('k-metal', { level: 0.6, rate: 1.2 }), bail: () => { knock(180, 0.3, 0.8); play('k-tap', { level: 0.8, rate: 0.8 }); }, skid: () => {},
      gear: () => knock(420, 0.08, 0.2), crash: (kind, hard = 0.5) => { play('k-clank', { level: 0.5 + hard, rate: 0.7, echo: 1 }); knock(120, 0.35, hard); }, thud: (kind, hard = 0.5) => knock(90, 0.28, hard),
      door: () => { knock(190, 0.13, 0.7); play('k-tap', { level: 0.5, rate: 0.7 }); }, relay: () => { play('k-clank', { level: 0.7, echo: 1 }); tone(90, 1.6, 0.25, { type: 'sawtooth', end: 220 }); tone(880, 0.7, 0.07, { at: 0.5 }); tone(1320, 0.9, 0.06, { at: 0.7 }); }, tape: () => { play('k-tap', { level: 0.7 }); tone(660, 0.12, 0.12); tone(990, 0.24, 0.12, { at: 0.1 }); }, gate: () => { tone(720, 0.1, 0.13); tone(1080, 0.2, 0.12, { at: 0.07 }); }, board: () => play('k-tap', { level: 0.8, rate: 0.9 }), gold: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 0.1, { at: i * 0.1, type: 'triangle' })), thunder: () => { knock(70, 4.2, 1.5, Math.random() - 0.5, send); knock(120, 1.6, 0.8, 0, send); knock(60, 3.5, 0.9); },
    };
    const event = (name, ...more) => { if (!over && context.state === 'running') EVENTS[name]?.(...more); };
    const ui = (name) => { if (context.state !== 'running') return; if (name === 'move') tone(520, 0.05, 0.1, { type: 'triangle' }); else if (name === 'pick') { tone(420, 0.06, 0.16, { type: 'triangle' }); tone(760, 0.12, 0.12, { type: 'triangle', at: 0.04 }); } else if (name === 'back') tone(430, 0.09, 0.13, { type: 'triangle', end: 280 }); else if (name === 'new') { tone(392, 0.2, 0.1, { type: 'triangle' }); tone(587, 0.4, 0.1, { type: 'triangle', at: 0.12 }); } };

    // --- Voices. One at a time, and the mouth reads how loud it is. ---
    const meter = context.createAnalyser(); meter.fftSize = 512; const wave = new Float32Array(512); let speaker = null;
    voices.connect(meter);
    async function say(id) {
      hush(); const buffer = await load('s-' + id); if (!buffer || over) return 0; const node = context.createBufferSource(); node.buffer = buffer; node.connect(voices); node.start(); speaker = node; node.onended = () => { if (speaker === node) speaker = null; }; return buffer.duration;
    }
    function hush() { try { speaker?.stop(); } catch { /* Over already. */ } speaker = null; }
    function level() { if (!speaker) return 0; meter.getFloatTimeDomainData(wave); let sum = 0; for (const v of wave) sum += v * v; return clamp(Math.sqrt(sum / 512) * 6); }

    // --- Music: on the menu and from the car radio ---
    let song = null, wanted = ''; const through = filter('lowpass', 18000, 0.5, songs);
    async function play_(name) { if (name === wanted) return; wanted = name; const old = song; song = null; if (old) { old.g.gain.setTargetAtTime(0, context.currentTime, 0.4); setTimeout(() => { try { old.node.stop(); } catch { /* Over. */ } }, 2000); } if (!name) return; const buffer = await load(name); if (!buffer || over || wanted !== name) return; const node = context.createBufferSource(), g = gain(0, through); node.buffer = buffer; node.loop = true; node.connect(g); g.gain.setTargetAtTime(1, context.currentTime, 0.5); node.start(); song = { node, g }; }

    let wetness = 1, next = { bird: 2, thunder: 9, crack: 0 }, t = 0;
    const ease = (name, value, time = 0.12) => nodes[name].gain.setTargetAtTime(value, context.currentTime, time);
    // Once a picture: what the weather, the engine and the wheels are doing.
    function frame(s, dt) {
      if (over || context.state !== 'running') return; t += dt; wetness = s.wet; const inside = s.inside ? 0.35 : 1, car = s.mode === 'car', board = s.mode === 'board', talk = speaker ? 0.55 : 1, high = clamp((s.y - 20) / 120);
      ease('rain', s.rain * 0.055 * (car ? 0.5 : 1) * inside * talk, 0.5); ease('drum', s.rain * (s.inside || car ? 0.22 : 0.02), 0.3); ease('wind', (0.05 + s.storm * 0.28 + high * 0.22) * (0.65 + 0.35 * Math.sin(t * 0.37) + 0.2 * Math.sin(t * 1.13)) * inside * (car ? 0.4 : 1) * talk, 0.4); nodes.windTone.frequency.setTargetAtTime(260 + 170 * Math.sin(t * 0.23) + s.storm * 160, context.currentTime, 0.5);
      ease('rush', clamp((s.speed - 5) / 26) ** 1.4 * (car ? 0.2 : 0.3)); ease('lake', clamp(1 - s.shore / 40) * 0.16 * inside * (0.7 + 0.3 * Math.sin(t * 0.8)), 0.4); ease('fire', s.fire * 0.2, 0.3);
      const hard = ['asphalt', 'stone', 'wood', 'metal'].includes(s.kind); ease('roll', board && s.wheels ? clamp(s.speed / 11) * (hard ? 0.5 : 0.2) : 0, 0.05); nodes.rollTone.frequency.setTargetAtTime(330 + s.speed * 55, context.currentTime, 0.1); ease('grain', board && s.wheels ? clamp(s.speed / 12) * 0.06 : 0, 0.05); ease('scrape', s.grind ? 0.26 : 0, 0.03);
      ease('skid', car && hard ? clamp((Math.abs(s.slip) - 0.16) * 2.4) * clamp(s.speed / 8) * 0.34 * (1 - s.wet * 0.45) : board && s.slide ? 0.2 : 0, 0.05); ease('road', car ? clamp(s.speed / 30) * (hard ? 0.4 : 0.9) : 0);
      engine.gain.setTargetAtTime(car ? 0.13 + s.gas * 0.17 + s.rpm * 0.06 : 0, context.currentTime, car ? 0.06 : 0.25); const f = 30 + s.rpm * 168; for (const [node, times] of waves) node.frequency.setTargetAtTime(f * times, context.currentTime, 0.035); pipe.frequency.setTargetAtTime(340 + s.rpm * 1500 + s.gas * 1500, context.currentTime, 0.05); breath.gain.setTargetAtTime(0.1 + s.gas * 0.4, context.currentTime, 0.08);
      through.frequency.setTargetAtTime(s.menu ? 18000 : car ? 6500 : 900, context.currentTime, 0.2); songs.gain.setTargetAtTime(levels.music * (s.menu ? 0.8 : car ? 0.6 : 0.25) * (speaker ? 0.4 : 1), context.currentTime, 0.25);
      next.bird -= dt; if (next.bird < 0) { next.bird = 1.4 + Math.random() * 5; const pan = Math.random() * 1.6 - 0.8, to = context.createStereoPanner(); to.pan.value = pan; to.connect(world); if (s.birds && !s.inside) { const base = 2400 + Math.random() * 1900; for (let i = 0; i < 2 + Math.random() * 4; i++) tone(base * (1 + Math.random() * 0.2), 0.08 + Math.random() * 0.07, 0.018, { to, end: base * (0.8 + Math.random() * 0.5), at: i * 0.13 }); } else if (s.crickets && !s.inside) for (let i = 0; i < 9; i++) tone(4300, 0.03, 0.006, { to, at: i * 0.065 }); }
      next.thunder -= dt; if (next.thunder < 0) { next.thunder = 11 + Math.random() * 16; if (s.storm > 0.5) { s.flash?.(); setTimeout(() => event('thunder'), 500 + Math.random() * 1300); } }
      if (s.fire > 0.05 && Math.random() < dt * 9 * s.fire) knock(1800 + Math.random() * 2200, 0.02 + Math.random() * 0.03, 0.3 * s.fire);
    }
    master.gain.setTargetAtTime(volume, context.currentTime, 0.6);
    return {
      levels, frame, play, step, event, ui, say, hush, level, song: play_, horn() { if (context.state === 'running') for (const f of [392, 494]) tone(f, 0.4, 0.05, { to: world, type: 'sawtooth' }); }, load, get context() { return context; },
      wake() { if (!over && context.state === 'suspended') context.resume().catch(() => {}); },
      set(name, value) { levels[name] = value; if (name === 'volume') master.gain.setTargetAtTime(value, context.currentTime, 0.05); if (name === 'voice') voices.gain.value = value; },
      pause(on) { world.gain.setTargetAtTime(on ? 0.25 : 1, context.currentTime, 0.2); }, stop() { if (over) return; over = true; context.close().catch(() => {}); },
    };
  }
  window.GosterValleySound = Object.freeze({ create });
})();
