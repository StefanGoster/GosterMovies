/* Local store radio, optional weather loops and surface-dependent footsteps.
   Sound starts only with user activation and an active, unmuted store. */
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

    const samples = new Map(), beds = new Map(), weather = ['rain', 'drizzle', 'roof', 'wind'];
    const shoes = ['carpet', 'concrete', 'grass', 'wood'];
    const clips = ['count',...weather, ...shoes.flatMap(name => [0,1,2].map(i => name+'-'+i))];
    const ear = { x:0, z:0, yaw:0, cabin:false };
    let audio, loading, lastMix = -1, shoe = 'carpet', splash = 0, heel = 1, lastTake = -1;
    let compressorUntil = -1;
    let carX, carZ, cached = null;
    function roadNoise(){
      if(audio.rolling)return;
      const src=context.createBufferSource(),tire=filter(context,'bandpass',1190,.49);
      src.buffer=hiss;src.loop=true;
      audio.rolling=context.createGain();audio.rolling.gain.value=0;
      src.connect(tire);tire.connect(audio.rolling);audio.rolling.connect(audio.car);src.start();
    }
    function carPosition(x,z){
      carX=x; carZ=z;
      move(audio.car.pan,bearing(x,z),.14);
    }
    const clamp = x => Math.max(0, Math.min(1, x));
    const near = (x,z) => Math.hypot(x-ear.x,z-ear.z);
    // The player's right vector is (+cos(yaw), -sin(yaw)) in the lot.
    function bearing(x,z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
      return .82*((x-ear.x)*Math.cos(ear.yaw)-(z-ear.z)*Math.sin(ear.yaw))/Math.max(1.2,near(x,z));
    }
    function panTo(to, side=0) {
      if(!context.createStereoPanner)return to;
      const node=context.createStereoPanner();
      node.pan.value=side;node.connect(to);
      return node;
    }
    const move = (param,value,lag=.12) => param?.setTargetAtTime(value,context.currentTime,lag);
    function face(node,x,z){move(node.pan,bearing(x,z),.055);}
    function trim(node,value,lag){move(node.gain,value,lag);}
    // GOSTLUM Weather 1.2.0 and Kenney Impact Sounds 1.0 (CC0) live in
    // the optional lot. Pictures, controls and first sound never await them.
    function startWeather() {
      if (!wanted() || context?.state!=='running') return;
      for(const name of weather){
        const buffer=samples.get(name);
        if(!buffer||beds.has(name))continue;
        const gain=context.createGain();gain.gain.value=0;
        gain.connect(name==='roof'?out:audio.open);
        // A short offset between the sides keeps the rain wide, including
        // when listening through the driver's window.
        const wide=name==='rain'||name==='roof';
        for(const lateral of wide?[-.68,.68]:[name==='wind'?-.29:.37]){
          const loop=context.createBufferSource();loop.buffer=buffer;loop.loop=true;
          loop.playbackRate.value=name==='wind'?.91:name==='drizzle'?1.07:1;
          loop.connect(panTo(gain,lateral));
          loop.start(0,lateral>0?buffer.duration*.427:0);
        }
        beds.set(name,gain);lastMix=-1;
      }
    }
    async function loadLot() {
      const found=await window.GosterStoreModels?.list?.();
      if(!found||stopped)return;
      // Only two in flight. Unsupported Vorbis or an absent asset leaves
      // the original Web Audio voice in place.
      const pending=clips.filter(key=>found.has('river-'+key+'.ogg'));
      async function read(){
        while(pending.length && !stopped){
          const key=pending.shift();
          try{
            const response=await fetch('/lot/river-'+key+'.ogg',{credentials:'same-origin'});
            if(!response.ok)continue;
            const bytes=await response.arrayBuffer();
            if(stopped||bytes.byteLength>300000)continue;
            const buffer=await context.decodeAudioData(bytes);
            if(stopped)return;
            samples.set(key,buffer);
            if(weather.includes(key)){startWeather();mix();}
          }catch(_){ /* Optional layer. */ }
        }
      }
      await Promise.all([read(),read()]);
    }
    const overlap=(x,left,right,edge=.65)=>clamp(.5+Math.min(x-left,right-x)/edge);
    function mix(force=false){
      if(!audio || !wanted() || context?.state!=='running')return;
      const now=context.currentTime;
      if(!force && now-lastMix<.067)return;
      lastMix=now;
      const {x,z,yaw,cabin}=ear;
      // A stationary listener needs no new automation. Resume the coolers
      // after the gap, even if the player stays put to listen.
      const mutedCooler=now<compressorUntil;
      if(!force && cached && cached.x===x && cached.z===z && cached.yaw===yaw &&
         cached.cabin===cabin && cached.wet===humidity && cached.loops===beds.size && cached.silent===mutedCooler)return;
      cached={x,z,yaw,cabin,wet:humidity,loops:beds.size,silent:mutedCooler};
      move(audio.car.pan,bearing(carX,carZ),.075);
      const box=(a,b,c,d)=>overlap(x,a,b)*overlap(z,c,d);
      const main=box(-7.72,7.72,-7.7,7.91),strip=box(-15.9,21.9,27.4,45.36);
      const mart=box(31.64,42.4,-1.38,8.36);
      const coffee=overlap(z-13.2,-1.45,1.45)*overlap(16.5-x,-1.03,1.03);
      const wash=box(10.1,25.9,-24.72,-15.63);
      const shelter=Math.max(box(-16,22,24.65,27.53),box(-8,8,7.8,9.67),box(23.8,31.2,-2,9),wash);
      const alley=Math.max(box(-20,25,45.25,49.5),box(-20,-15.9,26,46),box(-13,12,-13,-7.7),box(21.9,26,26,46));
      const inside=Math.max(main,strip,mart,coffee);
      const glass=Math.max(main*clamp((z-4.7)/3.3),strip*clamp((31-z)/3.7),mart*clamp((35-x)/3.4),coffee*.7);
      const wet=clamp((humidity-.1)/.9), exposure=cabin?.31:1-.91*inside+.27*glass;
      const air=exposure*(1-.5*shelter);
      // Compacted soil at the playable forest margins. Keep the service
      // lane and middle of the crosswalk on the concrete samples.
      const verge=x< -16.01&&z<24.21||x< -19.31&&z>24.36||z>48.83;
      shoe=main>.5&&z<6?'carpet':coffee>.5?'wood':verge?'grass':'concrete';
      splash=wet*(1-inside)*(1-shelter);
      move(audio.open.frequency,cabin?620:12000-11100*inside-3800*shelter*(1-inside),.085);
      trim(audio.road,cabin?.29:1-.76*inside);
      trim(audio.vent,cabin?.18:.28+.64*inside+.28*alley);
      trim(audio.wet,cabin?.05:.09+.25*inside+.24*alley+.32*wash+.1*shelter);
      // The original music stays in the shop. Only a doorway-sized patch
      // leaks across the sidewalk, falling away behind the building.
      const leak=clamp(1-near(0,8)/10)**2*(1-main);
      trim(speakers,main*.57+leak*(cabin?.021:.18),.17);
      move(audio.dull.frequency,760+main*2540);
      move(audio.music.pan,main*.25*bearing(-3.4,1.9)+(1-main)*bearing(0,8));
      const downpour=wet*wet;
      trim(rain,(beds.has('rain')?.003:.041)*wet*air,.31);
      for(const [name,node] of beds){
        const level=name==='rain'?(.016*wet+.043*downpour)*air:
          name==='drizzle'?.044*wet*(1-.72*wet)*air:
          name==='roof'?wet*(cabin?.045:.038*shelter+.006*inside+.009*glass):
          (.012+.013*wet+.018*alley)*exposure;
        trim(node,level,.22);
      }
      const strength=(sx,sz,range)=>clamp(1-near(sx,sz)/range)**1.6;
      // Freezer, unbalanced drum, wash pump and the service fan stay put
      // in world space. Closed walls cut off their higher frequencies.
      const cool=strength(41.8,3.5,9.8)*mart*(mutedCooler?0:1);
      const drum=strength(-.15,38.36,13.1)*strip*overlap(x,-3.3,3);
      const fan=Math.max(strength(17.4,-19.5,9.5)*wash,strength(5.3,46.1,11)*alley,strength(-5,-8.3,10)*alley);
      face(audio.coolPan,41.8,3.5);face(audio.drumPan,-.15,38.36);
      face(audio.fanPan,wash?17.4:z>25?5.3:-5,wash?-19.5:z>25?46.1:-8.3);
      trim(audio.cool,cool,.09);trim(audio.drum,drum);trim(audio.fan,fan);
      face(audio.phone,-3.3,27.1);
      trim(audio.deskGain,main+.14*leak);
      face(audio.desk,3.85,5.3);
    }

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
      const bus=(to=out,value=0)=>{
        const gain=context.createGain();gain.gain.value=value;gain.connect(to);return gain;
      };
      const open=filter(context,'lowpass',10000);
      open.connect(out);
      const road=bus(open,1), vent=bus(out,.7), music=panTo(out),deskGain=bus();
      const coolPan=panTo(out), drumPan=panTo(out), fanPan=panTo(open);
      const cool=bus(coolPan), drum=bus(drumPan),fan=bus(fanPan);
      audio={open,road,vent,music,wet,dull,cool,drum,fan,coolPan,drumPan,fanPan,
        phone:panTo(road),car:panTo(road),desk:panTo(deskGain),deskGain};
      speakers.connect(thin); thin.connect(dull); dull.connect(music); dull.connect(room);
      const bed = (type, frequency, loud, q, to=vent) => {
        const source = context.createBufferSource(), shape = filter(context, type, frequency, q), gain = bus(to,loud);
        source.buffer = hiss; source.loop = true;
        source.connect(shape); shape.connect(gain);
        source.start(0, Math.random() * 2);
        return gain;
      };
      bed('lowpass',210,.088);
      bed('bandpass',620,.008,.5);
      rain=bed('bandpass',3400,.003,.35,open);
      for(const [frequency,loud,to] of [[120,.004,vent],[240,.002,vent],[360,.001,vent],[58.4,.017,cool],[116.9,.005,cool]]){
        const osc=context.createOscillator();
        osc.frequency.value=frequency;
        osc.connect(bus(to,loud));osc.start();
      }
      bed('bandpass',383,.044,.9,cool);
      bed('lowpass',202,.16,.76,fan);
      bed('bandpass',853,.037,1.68,fan);
      const roll=bed('bandpass',139,.17,.9,drum);
      bed('lowpass',380,.09,.74,drum);
      const eccentric=context.createOscillator();
      eccentric.frequency.value=1.16;
      eccentric.connect(bus(roll.gain,.081));eccentric.start();
    }

    // One plastic or paper knock: a burst of noise through one resonance.
    function knock(frequency, length, loud, { type = 'bandpass', q = 1.2, after = 0, to=out } = {}) {
      if (!wanted() || context?.state !== 'running') return;
      const from = context.currentTime + after, source = context.createBufferSource(), shape = filter(context, type, frequency, q), gain = context.createGain();
      source.buffer = hiss; gain.gain.setValueAtTime(loud, from); gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
      source.connect(shape); shape.connect(gain); gain.connect(to); if(to===out)gain.connect(room);
      source.start(from, Math.random() * 2); source.stop(from + length);
    }
    function bell(frequency, length, loud, after = 0, type = 'sine', to=out) {
      if (!wanted() || context?.state !== 'running') return;
      const from = context.currentTime + after, osc = context.createOscillator(), gain = context.createGain();
      osc.type = type; osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, from); gain.gain.linearRampToValueAtTime(loud, from + 0.005); gain.gain.exponentialRampToValueAtTime(0.0001, from + length);
      osc.connect(gain); gain.connect(to); if(to===out)gain.connect(room);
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
        for (const after of [0, 2.4]) for (let i = 0; i < 14; i++) bell(i % 2 ? 1180 : 950, 0.07, 0.011, after + i * 0.055, 'sine', audio.desk);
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
      startWeather();mix(true);
      loading ??= loadLot().catch(()=>{});
      if(first&&Math.abs(ear.x)<7.8&&ear.z<8.3&&ear.z>-7.8)door();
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
      place(x,z,yaw=ear.yaw,cabin=ear.cabin,cameraCut=false) {
        const changed=cabin!==ear.cabin;
        ear.x=x;ear.z=z;ear.yaw=yaw;ear.cabin=cabin;
        mix(changed);
        if(changed&&!cameraCut){
          // Catch, gasket and a soft thump as the window seals.
          knock(1420,.074,.091);
          knock(cabin?158:244,.31,cabin?.49:.29,{type:'lowpass',after:.067});
          knock(698,.087,.048,{after:.094});
        }
      },
      rainfall(x,z,wet) { humidity=wet; ear.x=x;ear.z=z;mix(true); },
      traffic(x,z,speed){
        if(!wanted()||context?.state!=='running')return;
        if(!Number.isFinite(x)){if(audio.rolling)trim(audio.rolling,0,.08);return;}
        carPosition(x,z);
        roadNoise();
        trim(audio.rolling,.024*Math.sqrt(clamp(speed/9))*clamp(1-near(x,z)/16),.052);
      },
      pressure(x,z,level) {
        if(!wanted()||context?.state!=='running')return;
        const amount=clamp(1-near(x,z)/11);
        if(!amount&&!audio.jet)return;
        if(!audio.jet){
          const src=context.createBufferSource();
          const nozzle=filter(context,'bandpass',3560,.54);
          src.buffer=hiss;src.loop=true;
          const gain=context.createGain();gain.gain.value=0;
          const pan=panTo(audio.road);
          src.connect(nozzle);nozzle.connect(gain);gain.connect(pan);
          src.start();audio.jet={pan,gain,at:-1,amount:0};
        }
        const jet=audio.jet;
        if(context.currentTime-jet.at<.06||(!amount&&!jet.amount))return;
        jet.at=context.currentTime;jet.amount=amount;
        face(jet.pan,x,z);
        trim(jet.gain,.087*amount*amount*level,.055);
      },
      street(kind,level=1,rate=1,x,z) {
        if (!wanted() || context?.state!=='running') return;
        if (kind==='engine' || kind==='brake') {
          // Filtered exhaust and the four-cylinder firing note. Crossfade the
          // pitch between throttle samples so distant cars do not pulse.
          const start=context.currentTime, source=context.createBufferSource(), exhaust=filter(context,'lowpass',280,1);
          source.buffer=hiss;
          const gain=context.createGain();
          gain.gain.setValueAtTime(0,start);
          gain.gain.linearRampToValueAtTime(.11*level,start+.29);
          gain.gain.setValueAtTime(.11*level,start+.83);
          gain.gain.linearRampToValueAtTime(0,start+1.16);
          if(Number.isFinite(x))carPosition(x,z);
          source.connect(exhaust);exhaust.connect(gain);gain.connect(audio.car);
          source.start(start);source.stop(start+1.17);
          const osc=context.createOscillator(), motor=context.createGain();
          osc.type='triangle';
          osc.frequency.setValueAtTime(73*rate,start);
          osc.frequency.linearRampToValueAtTime((kind==='brake'?57:78)*rate,start+1);
          motor.gain.value=.22;osc.connect(motor);motor.connect(gain);
          osc.start(start);osc.stop(start+1.17);
        } else if(kind==='downshift'){
          const start=context.currentTime,osc=context.createOscillator(),amp=context.createGain();
          osc.type='triangle';osc.frequency.setValueAtTime(68,start);
          osc.frequency.exponentialRampToValueAtTime(102,start+.24);
          osc.frequency.exponentialRampToValueAtTime(74,start+.76);
          amp.gain.setValueAtTime(0,start);amp.gain.linearRampToValueAtTime(.042,start+.19);
          amp.gain.linearRampToValueAtTime(0,start+.77);
          osc.connect(amp);amp.connect(audio.car);osc.start();osc.stop(start+.79);
        } else if(kind==='shutter'||kind==='relay'){
          const to=panTo(out,bearing(x,z));
          knock(1820,.033,.098*level,{to,q:.92});knock(411,.044,.136*level,{after:.016,to});
          if(kind==='shutter'){knock(3530,.084,.126*level,{after:.032,to});knock(708,.06,.084*level,{after:.104,to});}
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
        } else if(kind==='latch'){
          carPosition(x,z);
          const to=audio.car;
          knock(2370,.045,.137*level,{to});
          knock(680,.094,.32*level,{after:.034,to});
          knock(174,.16,.35*level,{after:.076,type:'lowpass',to});
        } else if (kind==='door') {
          carPosition(x,z);
          const to=audio.car;
          knock(236,.21,.81*level,{type:'lowpass',to});knock(1460,.09,.15*level,{after:.036,to});
        } else if (kind==='ring') {
          for (const t of [0,2.2]) for(let i=0;i<10;i++) bell(i%2?1350:1020,.138,.028*level,t+i*.074,'sine',audio.phone);
        } else if (kind==='horn') {
          const channel=panTo(audio.road,bearing(56,18));
          for(const hz of [116,174,232])bell(hz,3.6,.012*level,.1,'sine',channel);
        } else if (kind==='gull') {
          const to=panTo(audio.road,bearing(-24,31));
          knock(550,2.4,.067*level,{q:.62,to});knock(780,1.9,.04*level,{after:1.4,q:2,to});
        } else if (kind==='echo') {
          if(near(41.8,3.5)<3.6){
            compressorUntil=context.currentTime+3;
            mix(true);
          }
          const count=samples.get('count');
          if(count){
            const src=context.createBufferSource(),through=filter(context,'lowpass',1310,.83);
            src.buffer=count;src.connect(through);
            const gain=context.createGain();gain.gain.value=.53;through.connect(gain);
            gain.connect(panTo(out,bearing(41.8,3.5)));src.start();
          }else for(const after of [0,.82,1.63,2.44])knock(163,.19,.07,{after});
          bell(1318.5,.47,.021,2.98);bell(1046.5,.63,.023,3.15);
        } else if (kind==='receiver') {
          knock(910,.1,.086);bell(425,1.6,.018,.23);bell(350,1.6,.015,.23);
        } else if (kind==='service') {
          bell(1532,1.3,.041);bell(2040,.8,.024);
        } else if (kind==='coin'||kind==='gum'){
          const to=panTo(out,bearing(x,z)),gum=kind==='gum';
          knock(1540,.083,.107*level,{to});
          bell(2350,.127,.028*level,.052,'sine',to);
          if(gum){
            for(let i=0;i<6;i++)knock(760+i*94,.052,.074*level,{after:.095+.074*i,to});
            knock(448,.13,.146*level,{after:.633,q:1.6,to});
            knock(371,.066,.064*level,{after:.739,to});
          }else{
            knock(730,.12,.127*level,{after:.086,to});
            bell(3120,.124,.034*level,.23,'sine',to);
            bell(2530,.092,.021*level,.321,'sine',to);
          }
        } else if(kind==='steam'||kind==='grinder'){
          const to=panTo(out,bearing(x,z));
          if(kind==='steam'){
            knock(865,.073,.135*level,{to});
            knock(4760,1.81,.102*level,{type:'highpass',after:.071,to});
            knock(2860,1.14,.087*level,{after:.27,q:.52,to});
            bell(1810,.212,.031*level,.953,'sine',to);
          }else{
            for(const f of [104,208,416])bell(f,.92,.026*level,.32,'triangle',to);
            knock(691,1.28,.12*level,{after:.26,q:.55,to});
          }
        } else if (kind==='can') {
          knock(340,.16,.25);knock(1270,.08,.1,{after:.15});knock(6200,1.72,.034,{after:.34});
        } else if (kind==='tune') {
          knock(1650,.61,.023);
          [293.66,440,493.88,369.99].forEach((hz,i)=>bell(hz,.71,.022,.17+i*.24,'triangle'));
        }
      },
      step(hard,pace=2.1) {
        if(!wanted()||context?.state!=='running'||ear.cabin)return;
        const running=clamp((pace-1.3)/2.2);
        heel=-heel;
        const take=lastTake<0?0:(lastTake+1+(Math.random()<.5?1:0))%3;
        lastTake=take;
        const clip=samples.get(shoe+'-'+take);
        if(clip){
          const source=context.createBufferSource(),gain=context.createGain();
          source.buffer=clip;
          source.playbackRate.value=.91+.083*running+.081*Math.random();
          gain.gain.value=(shoe==='carpet'?.103:shoe==='grass'?.16:.145)*(.79+.42*running);
          source.connect(gain);gain.connect(panTo(out,heel*.13));gain.connect(room);
          source.start();
          knock(147,.092,.074+.065*running,{type:'lowpass',after:.022});
        } else if (hard||shoe==='concrete') {
          knock(1500,.035,.09,{q:.8});knock(190,.07,.2,{type:'lowpass'});
        } else {
          knock(260,.1,.17,{type:'lowpass'});knock(900,.07,.012,{q:.5});
        }
        if(splash>.1&&shoe==='concrete')knock(2500+Math.random()*1000,.09+.052*running,.029*splash,{after:.062,q:.6});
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
        beds.clear();samples.clear();audio=null;
      },
    };
  }

  window.GosterStoreSound = Object.freeze({ create, record: (index) => record(TUNES[index], index), tunes: TUNES.length });
})();
