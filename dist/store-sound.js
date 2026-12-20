/* What the shop sounds like. Everything is made here from oscillators and
   noise: three short original tunes for the ceiling speakers, tube hum, air
   handling, rain on the front glass, footsteps, plastic cases and the till.
   Nothing is downloaded, and nothing plays before the first click or key. */
(() => {
  'use strict';

  const KEY = 'gm-store-sound';
  const RATE = 22050;

  function dice(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }
  const pitch = (note) => 440 * 2 ** ((note - 69) / 12);

  // Chords are MIDI notes. A melody row holds [beat, note, length] for 4 bars.
  const TUNES = [
    { // Soft rock for a Friday evening.
      tempo: 96, swing: 0.02, bass: [38, 37, 35, 43, 40, 42, 43, 45],
      chords: [[62, 66, 69, 73], [61, 64, 69, 71], [62, 66, 69, 71], [62, 66, 67, 71], [62, 64, 67, 71], [61, 64, 66, 69], [62, 66, 67, 71], [62, 64, 67, 69]],
      melody: [[0, 78, 1.5], [1.5, 76, 0.5], [2, 74, 1.5], [4, 76, 2], [6.5, 73, 0.5], [7, 69, 1], [8, 74, 1.5], [9.5, 76, 0.5], [10, 78, 2], [12.5, 79, 0.5], [13, 78, 0.5], [13.5, 76, 0.5], [14, 74, 2]],
      kick: [0, 2.5, 4, 6.5], snare: [2, 6], straight: true,
    },
    { // Slow groove with a lazy off-beat.
      tempo: 84, swing: 0.09, bass: [41, 41, 46, 46, 39, 39, 44, 48],
      chords: [[60, 63, 68, 70], [60, 63, 68, 72], [61, 65, 68, 72], [61, 65, 68, 70], [58, 61, 67, 70], [58, 63, 67, 70], [60, 63, 67, 72], [58, 60, 64, 70]],
      melody: [[0.5, 72, 0.5], [1, 75, 1], [2.5, 72, 0.5], [3, 70, 1], [5, 68, 2], [8.5, 72, 0.5], [9, 73, 1], [10.5, 72, 0.5], [11, 70, 1.5], [13, 67, 0.5], [13.5, 68, 2]],
      kick: [0, 1.75, 4.5, 5.75], snare: [2, 6], straight: false,
    },
    { // Bright instrumental, the sort that played between announcements.
      tempo: 108, swing: 0, bass: [36, 43, 45, 41, 36, 43, 41, 43],
      chords: [[64, 67, 71, 74], [62, 67, 71, 74], [60, 64, 69, 71], [60, 65, 69, 72], [64, 67, 72, 74], [62, 67, 69, 74], [60, 65, 67, 69], [62, 65, 67, 71]],
      melody: [[0, 79, 1], [1, 76, 0.5], [1.5, 79, 1], [3, 83, 1], [4, 81, 1.5], [6, 79, 1], [7, 74, 1], [8, 76, 1], [9, 72, 0.5], [9.5, 76, 1], [11, 79, 1], [12, 77, 1.5], [14, 76, 0.5], [14.5, 74, 1.5]],
      kick: [0, 3, 4, 7], snare: [2, 6], straight: true,
    },
  ];

  function noise(context, seconds, seed) {
    const random = dice(seed), buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    return buffer;
  }
  function filter(context, type, frequency, q = 0.7) {
    const node = context.createBiquadFilter();
    node.type = type; node.frequency.value = frequency; node.Q.value = q;
    return node;
  }

  // Print one tune to a mono tape buffer, so playing it costs nothing.
  async function record(tune, index) {
    const beat = 60 / tune.tempo, bars = 16, seconds = bars * 4 * beat + 2.5;
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const tape = new Offline(1, Math.ceil(seconds * RATE), RATE);
    const bus = tape.createGain(), hiss = noise(tape, 1, 41 + index);
    const squash = tape.createDynamicsCompressor();
    bus.connect(squash); squash.connect(tape.destination);
    const voice = (from, length, peak, attack, to = bus) => {
      const gain = tape.createGain();
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.linearRampToValueAtTime(peak, from + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
      gain.connect(to);
      return gain;
    };
    const tone = (type, frequency, from, length, to) => {
      const osc = tape.createOscillator();
      osc.type = type; osc.frequency.value = frequency; osc.connect(to);
      osc.start(from); osc.stop(from + length);
      return osc;
    };
    // Electric piano: a sine whose edge fades quickly.
    const keys = (note, from, length, loud) => {
      const gain = voice(from, length + 0.5, loud, 0.006), osc = tone('sine', pitch(note), from, length + 0.5, gain);
      const edge = tape.createGain();
      edge.gain.setValueAtTime(pitch(note) * 1.4, from);
      edge.gain.exponentialRampToValueAtTime(1, from + 0.5);
      edge.connect(osc.frequency);
      tone('sine', pitch(note) * 2, from, length + 0.5, edge);
    };
    const lead = (note, from, length) => {
      const soft = filter(tape, 'lowpass', 1500, 1.2), gain = voice(from, length + 0.16, 0.085, 0.04, soft);
      soft.connect(bus);
      for (const cents of [-6, 6]) {
        const osc = tone('sawtooth', pitch(note), from, length + 0.2, gain), sway = tape.createGain();
        osc.detune.value = cents; sway.gain.value = 9; sway.connect(osc.detune);
        tone('sine', 5.2, from + 0.12, length, sway);
      }
    };
    const hit = (from, length, loud, type, frequency) => {
      const source = tape.createBufferSource(), shape = filter(tape, type, frequency);
      source.buffer = hiss; source.loop = true; source.connect(shape);
      shape.connect(voice(from, length, loud, 0.001));
      source.start(from, (from * 7.31) % 0.8); source.stop(from + length);
    };
    for (let bar = 0; bar < bars; bar++) {
      const start = bar * 4 * beat, half = bar % 8, chord = tune.chords[half], last = bar === bars - 1;
      const at = (position) => start + position * beat + (position % 1 ? tune.swing * beat : 0);
      const comp = tune.straight ? [[0, 1.4], [1.5, 0.9], [3, 0.9]] : [[0, 1.8], [2.5, 1.3]];
      for (const [position, length] of last ? [[0, 4]] : comp) chord.forEach((note, i) => keys(note, at(position) + i * 0.008, length * beat, 0.055));
      const root = tune.bass[half];
      for (const [position, step] of last ? [[0, 0]] : [[0, 0], [1.5, 0], [2, 7], [3.5, 12]]) {
        const gain = voice(at(position), beat * 0.9, 0.2, 0.008);
        tone('triangle', pitch(root + step - (root + step > 50 ? 12 : 0)), at(position), beat, gain);
      }
      if (last) continue;
      for (const position of tune.kick) if (position >= (bar % 2) * 4 && position < (bar % 2) * 4 + 4) {
        const from = at(position - (bar % 2) * 4), osc = tone('sine', 120, from, 0.22, voice(from, 0.22, 0.34, 0.002));
        osc.frequency.exponentialRampToValueAtTime(44, from + 0.12);
      }
      for (const position of [1, 3]) { hit(at(position), 0.2, 0.15, 'bandpass', 1900); tone('triangle', 190, at(position), 0.12, voice(at(position), 0.12, 0.1, 0.001)); }
      for (let i = 0; i < 8; i++) hit(at(i / 2), i % 2 ? 0.07 : 0.035, i % 2 ? 0.035 : 0.05, 'highpass', 6500);
    }
    // The tune comes in with bar five and rests before the end.
    for (const part of [1, 3]) for (const [position, note, length] of tune.melody) {
      const from = (part * 16 + position) * beat;
      if (from + length * beat < (bars - 1) * 4 * beat) lead(note, from, length * beat);
    }
    return tape.startRendering();
  }

  function create() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    const listeners = [];
    let humidity = 1;
    let context = null, out = null, room = null, rain = null, speakers = null, hiss = null;
    let on = true, active = false, busy = 0, current = null, turn = 0, stopped = false, sleeper = 0, ringer = 0, hush = false, trailer = null;
    const tapes = [];
    try { on = localStorage.getItem(KEY) !== 'off'; } catch (_) { /* Sound is on for this visit. */ }

    const listen = (target, name, handler) => { target.addEventListener(name, handler, true); listeners.push(() => target.removeEventListener(name, handler, true)); };
    const embedded = () => Boolean(hush && document.querySelector('dialog[open] iframe'));
    const wanted = () => on && active && !busy && !document.hidden && !stopped && !embedded();

    function build() {
      context = new Audio({ latencyHint: 'playback' });
      out = context.createGain(); out.gain.value = 0;
      const guard = context.createDynamicsCompressor();
      guard.threshold.value = -14;
      out.connect(guard); guard.connect(context.destination);
      hiss = noise(context, 2.7, 99);
      // A short tail for a carpeted box with a low ceiling.
      const tail = noise(context, 0.5, 12), data = tail.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] *= (1 - i / data.length) ** 4 * 0.5;
      room = context.createConvolver(); room.buffer = tail;
      const wet = context.createGain(); wet.gain.value = 0.35;
      room.connect(wet); wet.connect(out);
      // Small ceiling speakers pass neither bass nor sparkle.
      speakers = context.createGain(); speakers.gain.value = 0.6;
      const thin = filter(context, 'highpass', 260), dull = filter(context, 'lowpass', 3300);
      speakers.connect(thin); thin.connect(dull); dull.connect(out); dull.connect(room);
      const bed = (type, frequency, loud, q) => {
        const source = context.createBufferSource(), shape = filter(context, type, frequency, q), gain = context.createGain();
        source.buffer = hiss; source.loop = true; gain.gain.value = loud;
        source.connect(shape); shape.connect(gain); gain.connect(out);
        source.start(0, Math.random() * 2);
        return gain;
      };
      bed('lowpass', 210, 0.1);
      bed('bandpass', 620, 0.009, 0.5);
      rain = bed('bandpass', 3400, 0.003, 0.35);
      for (const [frequency, loud] of [[120, 0.006], [240, 0.0035], [360, 0.0018]]) {
        const osc = context.createOscillator(), gain = context.createGain();
        osc.frequency.value = frequency; gain.gain.value = loud;
        osc.connect(gain); gain.connect(out); osc.start();
      }
    }

    // One plastic or paper knock: a burst of noise through one resonance.
    function knock(frequency, length, loud, { type = 'bandpass', q = 1.2, after = 0 } = {}) {
      if (!wanted() || context?.state !== 'running') return;
      const from = context.currentTime + after, source = context.createBufferSource(), shape = filter(context, type, frequency, q), gain = context.createGain();
      source.buffer = hiss; gain.gain.setValueAtTime(loud, from); gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
      source.connect(shape); shape.connect(gain); gain.connect(out); gain.connect(room);
      source.start(from, Math.random() * 2); source.stop(from + length);
    }
    function bell(frequency, length, loud, after = 0, type = 'sine') {
      if (!wanted() || context?.state !== 'running') return;
      const from = context.currentTime + after, osc = context.createOscillator(), gain = context.createGain();
      osc.type = type; osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, from); gain.gain.linearRampToValueAtTime(loud, from + 0.005); gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
      osc.connect(gain); gain.connect(out); gain.connect(room);
      osc.start(from); osc.stop(from + length);
    }

    // Both the current track and the pre-roll keep a promise in the
    // cache. Only a resolved AudioBuffer can be connected to a source.
    let preRoll;
    function tapeAt(index) {
      return tapes[index] ??= record(TUNES[index],index).catch(()=>{
        tapes[index]=null;
        return null;
      });
    }
    async function play() {
      if (current || !wanted() || context?.state !== 'running') return;
      const index = turn % TUNES.length;
      current = 'waiting';
      const buffer = await tapeAt(index);
      if (!buffer || !wanted() || context?.state !== 'running') { current = null; return; }
      const source = context.createBufferSource();
      source.buffer = buffer; source.connect(speakers);
      source.onended = () => { if (current === source) { current = null; turn++; play(); } };
      source.start();
      current = source;
      // Have the next one ready before this one ends.
      const next = (index + 1) % TUNES.length;
      clearTimeout(preRoll);
      preRoll = setTimeout(() => { if (!stopped) tapeAt(next); }, 8000);
    }

    // A desk phone rings twice, now and then, somewhere by the till.
    function phone() {
      clearTimeout(ringer);
      ringer = setTimeout(() => {
        for (const after of [0, 2.4]) for (let i = 0; i < 14; i++) bell(i % 2 ? 1180 : 950, 0.07, 0.011, after + i * 0.055);
        phone();
      }, 70000 + Math.random() * 90000);
    }

    async function settle() {
      clearTimeout(sleeper);
      if (stopped || !Audio) return;
      if (!wanted()) {
        if (!context) return;
        out.gain.cancelScheduledValues(context.currentTime);
        out.gain.setTargetAtTime(0, context.currentTime, 0.06);
        clearTimeout(ringer);
        sleeper = setTimeout(() => { if (!wanted() && context?.state === 'running') context.suspend().catch(() => {}); }, 400);
        return;
      }
      // Browsers hold sound back until somebody has clicked or pressed a key.
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      const first = !context;
      try {
        if (first) build();
        if (context.state !== 'running') await context.resume();
      } catch (_) { return; }
      if (!wanted() || context?.state !== 'running') return;
      out.gain.cancelScheduledValues(context.currentTime);
      out.gain.setTargetAtTime(hush ? 0.3 : 0.85, context.currentTime, 0.25);
      if (first) door();
      phone();
      play();
    }

    function door() { bell(1318.5, 0.9, 0.06); bell(1046.5, 1.3, 0.06, 0.34); }

    if (Audio) {
      for (const name of ['pointerup', 'keydown', 'touchend']) listen(document, name, () => { if (wanted() && context?.state !== 'running') settle(); });
      listen(document, 'visibilitychange', settle);
      // Trailers and films have the room to themselves.
      const films = new Set();
      const watch = (event) => {
        if (!(event.target instanceof HTMLMediaElement) || event.target.muted) return;
        films[event.type === 'playing' ? 'add' : 'delete'](event.target);
        busy = [...films].filter((film) => film.isConnected).length;
        settle();
      };
      for (const name of ['playing', 'pause', 'ended', 'emptied']) listen(document, name, watch);
    }

    return {
      get on() { return on; },
      get state() { return context ? context.state : 'none'; },
      get playing() { return Boolean(current && current !== 'waiting' && wanted()); },
      available: Boolean(Audio),
      set(value) { active = Boolean(value); settle(); },
      toggle() {
        on = !on;
        try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (_) { /* Applies to this visit. */ }
        settle();
        return on;
      },
      // Quieter while somebody reads the back of a case.
      soften(value) {
        hush = value;
        trailer?.disconnect();
        trailer = null;
        // A trailer from another site plays inside a frame of the same card.
        if (value && Audio) { trailer = new MutationObserver(settle); trailer.observe(document.body, { childList: true, subtree: true }); }
        settle();
      },
      // Rain is loudest with your nose on the glass.
      place(x, z) {
        if (!rain || context.state !== 'running') return;
        const near = Math.max(0, 1 - Math.min(Math.max(0, 7.9 - z), Math.hypot(Math.max(0, 7.6 - x), Math.max(0, 3.8 - z))) / 6);
        const shelter = z>27.3 ? .095+.64*Math.exp(-(z-27.3)*2.4) : z>24.9 ? .72 : 1;
        rain.gain.setTargetAtTime((0.003 + near * near * 0.04)*humidity*shelter, context.currentTime, 0.3);
      },
      rainfall(x,z,wet) { humidity=wet; this.place(x,z); },
      street(kind,level=1,rate=1) {
        if (!wanted() || context?.state!=='running') return;
        if (kind==='engine' || kind==='brake') {
          // A low four-cylinder note and the hiss of the tyres. Crossfade the
          // pitch between throttle samples so distant cars do not pulse.
          const start=context.currentTime, source=context.createBufferSource(), exhaust=filter(context,'lowpass',280,1);
          source.buffer=hiss;
          const gain=context.createGain();
          gain.gain.setValueAtTime(0,start);
          gain.gain.linearRampToValueAtTime(.11*level,start+.29);
          gain.gain.setValueAtTime(.11*level,start+.83);
          gain.gain.linearRampToValueAtTime(0,start+1.16);
          source.connect(exhaust);exhaust.connect(gain);gain.connect(out);
          source.start(start);source.stop(start+1.17);
          const osc=context.createOscillator(), motor=context.createGain();
          osc.type='triangle';
          osc.frequency.setValueAtTime(73*rate,start);
          osc.frequency.linearRampToValueAtTime((kind==='brake'?57:78)*rate,start+1);
          motor.gain.value=.22;osc.connect(motor);motor.connect(gain);
          osc.start(start);osc.stop(start+1.17);
        } else if (kind==='spin') {
          for(let j=0;j<10;j++) {
            const after=.08+j*.383;
            knock(123,.34,.16,{type:'lowpass',after});knock(432,.14,.062,{after:after+.09});
          }
          bell(786,.77,.024,3.93);
        } else if (kind==='print') {
          knock(3670,.05,.084);knock(110,.14,.27,{after:.066});
          knock(422,1.16,.093,{after:.19,q:4});knock(2670,.22,.041,{after:1.22});
        } else if (kind==='breaker') {
          knock(370,.15,.27);knock(2350,.082,.12,{after:.045});bell(59,1.03,.029,.07);
        } else if (kind==='door') {
          knock(236,.21,.81*level,{type:'lowpass'});knock(1460,.09,.15*level,{after:.036});
        } else if (kind==='ring') {
          for (const t of [0,2.2]) for(let i=0;i<10;i++) bell(i%2?1350:1020,.138,.028*level,t+i*.074);
        } else if (kind==='horn') {
          for(const hz of [116,174,232])bell(hz,3.6,.012*level,.1);
        } else if (kind==='gull') {
          knock(550,2.4,.067*level,{q:.62});knock(780,1.9,.04*level,{after:1.4,q:2});
        } else if (kind==='echo') {
          for (const t of [.18,1.51]) { bell(1318.5,.62,.028,t);bell(1046.5,1,.027,t+.24); }
          knock(160,3.5,.09,{type:'lowpass',after:1.61});
        } else if (kind==='receiver') {
          knock(910,.1,.086);bell(425,1.6,.018,.23);bell(350,1.6,.015,.23);
        } else if (kind==='service') {
          bell(1532,1.3,.041);bell(2040,.8,.024);
        } else if (kind==='can') {
          knock(340,.16,.25);knock(1270,.08,.1,{after:.15});knock(6200,1.72,.034,{after:.34});
        } else if (kind==='tune') {
          knock(1650,.61,.023);
          [293.66,440,493.88,369.99].forEach((hz,i)=>bell(hz,.71,.022,.17+i*.24,'triangle'));
        }
      },
      step(hard) {
        if (hard) { knock(1500, 0.035, 0.09, { q: 0.8 }); knock(190, 0.07, 0.2, { type: 'lowpass' }); }
        else { knock(260, 0.1, 0.17, { type: 'lowpass' }); knock(900, 0.07, 0.012, { q: 0.5 }); }
      },
      lift() { knock(2900, 0.03, 0.12); knock(1500, 0.05, 0.1, { after: 0.05 }); knock(4200, 0.12, 0.022, { after: 0.07, q: 0.5 }); },
      shelve() { knock(1300, 0.05, 0.13); knock(420, 0.08, 0.17, { after: 0.015 }); knock(2600, 0.025, 0.07, { after: 0.09 }); },
      // Speech without words: a low buzz through two resonances of the vowel.
      murmur(letter, loud = 1) {
        if (!wanted() || context?.state !== 'running') return;
        const [first, second] = { a: [730, 1150], e: [530, 1750], i: [330, 2100], y: [330, 1950], o: [520, 900], u: [350, 820] }[letter.toLowerCase()] || [500, 1300];
        const from = context.currentTime, length = 0.1 + Math.random() * 0.05, osc = context.createOscillator(), gain = context.createGain();
        osc.type = 'sawtooth';
        const pitch = 92 + Math.random() * 22;
        osc.frequency.setValueAtTime(pitch * 1.05, from); osc.frequency.linearRampToValueAtTime(pitch * 0.94, from + length);
        gain.gain.setValueAtTime(0.0001, from); gain.gain.linearRampToValueAtTime(0.075 * loud, from + 0.022); gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
        for (const [frequency, q] of [[first, 5], [second, 8]]) { const shape = filter(context, 'bandpass', frequency, q); osc.connect(shape); shape.connect(gain); }
        gain.connect(out); gain.connect(room);
        osc.start(from); osc.stop(from + length + 0.02);
      },
      knockOn() { knock(2100, 0.03, 0.05); },
      slide() { for (let i = 0; i < 5; i++) knock(1500 + i * 190, 0.035, 0.05, { after: i * 0.045 }); },
      // The scanner, then the dot-matrix receipt.
      sale() { bell(1960, 0.11, 0.05, 0, 'square'); for (let row = 0; row < 3; row++) for (let i = 0; i < 16; i++) knock(2500, 0.012, 0.05, { after: 0.4 + row * 0.42 + i * 0.019, q: 3 }); },
      door,
      destroy() {
        stopped = true; active = false; clearTimeout(preRoll);
        trailer?.disconnect();
        clearTimeout(sleeper); clearTimeout(ringer);
        listeners.forEach((off) => off());
        context?.close().catch(() => {});
        context = null; current = null; tapes.length = 0;
      },
    };
  }

  window.GosterStoreSound = Object.freeze({ create, record: (index) => record(TUNES[index], index), tunes: TUNES.length });
})();
