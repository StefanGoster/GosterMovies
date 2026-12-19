/* The night shift at GOSTBUSTERS: a figure that breathes, looks at whoever
   comes by, talks with its hands and knows the shelves. The lines, the choices
   and the film picks are plain data, so they run without any graphics. */
(function (root, factory) {
  var made = factory();
  if (typeof module === 'object' && module.exports) module.exports = made;
  else root.GosterStoreHero = made;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const NAME = 'GOST';

  // --- What he says ---------------------------------------------------------
  // {film} {year} are filled from the shelves. A pose name picks the gesture.
  const MOODS = {
    action: ['Something loud', ['{film}. Turn it up until the neighbours learn the plot.', 'Easy. {film}, {year}. Nobody in it ever just takes the stairs.', '{film}. Popcorn first, because you will not pause it.']],
    horror: ['Scare me', ['{film}. Take the long way home after. Or don’t.', '{film}, {year}. I watched it alone in here once. Once.', 'You want {film}. Keep one light on. No shame in it.']],
    comedy: ['I need a laugh', ['{film}. Three people returned it late and none of them were sorry.', '{film}, {year}. Best with somebody who laughs too loud.', '{film}. It still gets me, and I’ve heard it through that wall two hundred times.']],
    scifi: ['Get me off this planet', ['{film}, {year}. Sit close to the screen.', '{film}. Don’t ask me to explain the ending. Just go.', 'That’d be {film}. The case doesn’t do it justice.']],
    suspense: ['Keep me guessing', ['{film}. Don’t read the back of the case. It says too much.', '{film}, {year}. You’ll think you’ve got it. You won’t.', '{film}. Phones off for this one.']],
    crime: ['Something with a heist', ['{film}. Somebody always gets greedy.', '{film}, {year}. Nice suits. Bad decisions.', '{film}. Watch the quiet one.']],
    drama: ['Something that stays with me', ['{film}. Bring it back when you’re ready. I’ll waive the fee.', '{film}, {year}. Gets quiet in the room at the end. You’ll see.', '{film}. People never say much when they return it. That’s how you know.']],
    family: ['Something for everybody', ['{film}. The little ones know every word. So do I.', '{film}, {year}. Grown-ups pretend it’s for the kids.', '{film}. Nobody has ever fallen asleep during that one.']],
  };
  // A few he has opinions about, by title.
  const TAKES = {
    'The Matrix': 'You’ll look at your phone differently after.',
    'Heat': 'Three hours. The coffee scene alone is worth the two dollars.',
    'Jurassic Park': 'Still the best sound a glass of water ever made.',
    'The Big Lebowski': 'We had a rug in the back once. Really tied the room together.',
    'Fight Club': 'I’m not supposed to talk about it.',
    'Se7en': 'You already know about the box. Watch it anyway.',
    'Pulp Fiction': 'Play it in any order. It’s fine.',
    'Terminator 2: Judgment Day': 'The sequel that never needed an excuse.',
    'The Fast and the Furious': 'Every copy comes back with the parking lot scene worn out.',
    'Groundhog Day': 'I’ve rented this one out today. And today. And today.',
    'The Blair Witch Project': 'The lot out there gets quiet around midnight. Just saying.',
    'The Lord of the Rings: The Fellowship of the Ring': 'Clear your weekend. There are two more.',
    'Friday': 'It’s Friday somewhere in this store. Always.',
    'Drive': 'Barely says a word. I respect it.',
    'Home Alone': 'Best security system on these shelves.',
    'Shrek': 'This tape has been through things.',
    'Memento': 'You should rent it. Did I say that already?',
    'Office Space': 'I keep it behind the counter for Mondays.',
  };
  const NODES = {
    hello: {
      say: [['Hey. Welcome to GOSTBUSTERS. What are we watching tonight?', 'open'], ['Back again. Good. What do you need?', 'nod'], ['Take your time. The rain’s not going anywhere.', 'shrug']],
      ask: [['Pick me something good', 'mood'], ['What just came in?', 'fresh'], ['What’s your favourite?', 'pick'], ['How’s the night going?', 'night']],
    },
    again: {
      say: [['What else?', 'nod'], ['Anything else you’re after?', 'open'], ['I’m here till two. Ask me things.', 'shrug']],
      ask: [['Pick me something good', 'mood'], ['What just came in?', 'fresh'], ['Tell me about this place', 'place'], ['I’m good. Thanks', 'bye']],
    },
    mood: { say: [['Alright. What kind of night is it?', 'think'], ['Give me a mood. I’ll do the rest.', 'open']], moods: true },
    night: {
      say: [['Slow. Rain keeps them home, then they all come in at nine wanting the same tape.', 'shrug'], ['Somebody returned an empty case. Third one this week. I know who it is.', 'think'], ['Some kid beat my score on the Galaga. I’m being very mature about it.', 'point']],
      ask: [['Who returns an empty case?', 'empty'], ['Anything on the news?', 'tv'], ['Got any candy?', 'candy'], ['What’s out there?', 'lot']],
    },
    empty: { say: [['Same guy. Every time. I put a note in it last week. He rented the note.', 'shrug']], next: 'again' },
    candy: { say: [['Skittles, Twizzlers, Junior Mints, M&M’s. All on the rack there. Coke’s in the cooler.', 'point'], ['Junior Mints go with everything. That’s not an opinion.', 'nod']], next: 'again' },
    lot: { say: [['Pizza Hut’s open late, Tower has the new CDs, and there’s an espresso hut if you’re driving home.', 'point'], ['Mountain’s behind those clouds. Comes out about twice a year.', 'think']], next: 'again' },
    // The bulletin, the offer and the car. 'news', 'out' and 'drive' are acts of the room.
    tv: { say: [['It’s been on all night with the sound down. Turn it up if you want.', 'point']], ask: [['Turn it up', 'news'], ['Pick me something good', 'mood'], ['I’m good. Thanks', 'bye']] },
    warned: {
      say: [['Okay. That was tomorrow’s news. And that was me in it. The relay’s on the water tower, and it’s nine fourteen. You coming?', 'think']],
      ask: [['Let’s go', 'leave'], ['What about the store?', 'lockup'], ['You’re on the news?', 'bad'], ['Not tonight', 'stay']],
    },
    lockup: { say: [['It’s a video store in a blackout. Nobody’s stealing the drama section.', 'shrug']], ask: [['Let’s go', 'leave'], ['You’re on the news?', 'bad'], ['Not tonight', 'stay']] },
    bad: { say: [['Apparently I fix it. I’d like to know how before it happens.', 'open']], ask: [['Let’s go', 'leave'], ['What about the store?', 'lockup'], ['Not tonight', 'stay']] },
    leave: { say: [['Good. Meet me out front by the red Porsche. Bring your knees. There’s climbing.', 'point']], ask: [['Right behind you', 'out'], ['Start right away', 'drive']] },
    ready: { say: [['Roofs first. The car’s for later.', 'wave'], ['You’re getting rained on. Ready?', 'open']], ask: [['Let’s do this', 'drive'], ['One second', 'stay']] },
    stay: { say: [['Suit yourself. The offer stands.', 'nod']], close: true },
    place: {
      say: [['Same carpet since ninety-one. Eight aisles of it, A to Z. New stuff on the back wall, staff picks on the ends.', 'point'], ['People come in for one film and leave with three. That’s the whole business.', 'open']],
      ask: [['Where do I find horror?', 'where'], ['Is that Galaga any good?', 'arcade'], ['What’s on your hoodie?', 'hoodie'], ['Pick me something good', 'mood']],
    },
    where: { say: [['Right side, all the way over. Suspense faces it, so you can warm up first.', 'point']], next: 'again' },
    arcade: { say: [['Best quarter you’ll spend tonight. Stay off the left edge.', 'nod']], next: 'again' },
    hoodie: { say: [['This? GOSTLUM. Red thread’s the tell. They don’t sell it here.', 'chest']], next: 'again' },
    bye: { say: [['Be kind. Rewind.', 'wave'], ['See you. Drive slow, it’s wet out.', 'wave'], ['Later. Bring it back by Friday. Or Saturday. Whatever.', 'wave']], close: true },
  };
  // Said across the room, once per visit, with no choices.
  const ASIDES = {
    enter: ['Hey. Come on in.', 'Evening. Mind the wet floor.', 'Welcome to GOSTBUSTERS.'],
    'THE BACK WALL': ['New releases. Top row goes first, always.'],
    'LEFT WALL': ['That whole wall is the nineties. Take a breath.'],
    'RIGHT WALL': ['Horror’s down there. Don’t go alone.'],
    'AISLE 1': ['Action and sci-fi. Good aisle.'],
    'AISLE 2': ['Crime on one side, suspense on the other. Pick a lane.'],
    'CENTER AISLE': ['Comedy on your left. You look like you could use it.'],
    BARGAINS: ['Three for ten. Some of them even work.'],
  };

  const era = (movie) => movie && movie.year >= 1990 && movie.year <= 2012;
  function talk({ films, random = Math.random }) {
    const said = new Map(), shown = new Set();
    // Every variant comes by once before one repeats.
    const turn = (key, list) => {
      let left = said.get(key);
      if (!left || !left.length) left = list.map((_, i) => i).filter((i) => list.length < 2 || i !== said.get(key + '!'));
      const i = left.splice(Math.floor(random() * left.length), 1)[0];
      said.set(key, left);
      said.set(key + '!', i);
      return list[i];
    };
    const film = (zone) => {
      const list = (films()[zone] || []).filter(era);
      const fresh = list.filter((movie) => !shown.has(movie.title + movie.year));
      const pool = fresh.length ? fresh : list;
      const movie = pool[Math.floor(random() * pool.length)];
      if (movie) shown.add(movie.title + movie.year);
      return movie || null;
    };
    const offer = (zone, text, pose) => {
      const movie = film(zone);
      if (!movie) return { text: 'Somebody cleaned me out. Try the back wall.', pose: 'shrug', ask: [['What else have you got?', 'mood']] };
      const line = text.replace('{film}', movie.title).replace('{year}', String(movie.year));
      return { text: TAKES[movie.title] ? line.split('. ')[0].replace(/[.,]?$/, '. ') + TAKES[movie.title] : line, pose, movie,
        ask: [['Let me see it', 'show'], ['Another one', 'more:' + zone], ['Different mood', 'mood'], ['I’m good. Thanks', 'bye']] };
    };
    let met = false;
    function go(key) {
      if (key === 'hello') { const first = !met; met = true; if (!first) { const [text, pose] = turn('hello', NODES.hello.say.slice(1)); return { text, pose, ask: NODES.hello.ask }; } const [text, pose] = NODES.hello.say[0]; return { text, pose, ask: NODES.hello.ask }; }
      if (key === 'fresh') return offer('new', turn('fresh', ['{film}. Came in this week. {year}, back wall, if nobody beat you to it.', '{film}, {year}. Two copies left last time I looked.', '{film}. The sticker’s still wet.']), 'point');
      if (key === 'pick') return offer('staff', turn('pick', ['Tonight? {film}, {year}. Ask me tomorrow and I’ll lie.', '{film}. I’ve got it on the staff shelf with my name on it.', 'Has to be {film}. Fight me.']), 'chest');
      const zone = /^(?:mood|more):(\w+)$/.exec(key)?.[1];
      if (zone === 'new' || zone === 'staff') return go(zone === 'new' ? 'fresh' : 'pick');
      if (zone && MOODS[zone]) return offer(zone, turn('m' + zone, MOODS[zone][1]), turn('mp', ['open', 'nod', 'point']));
      const node = NODES[key] || NODES.again;
      const [text, pose] = turn(key, node.say);
      if (node.moods) {
        // Four moods at a time, and a way to the others.
        const names = turn('moods', [['action', 'horror', 'comedy'], ['scifi', 'suspense', 'family'], ['crime', 'drama', 'comedy']]);
        return { text, pose, ask: [...names.map((name) => [MOODS[name][0], 'mood:' + name]), ['Something else', 'mood']] };
      }
      return { text, pose, close: Boolean(node.close), ask: node.ask || (node.close ? [] : NODES[node.next || 'again'].ask) };
    }
    return { go, aside: (place) => ASIDES[place] ? turn('a' + place, ASIDES[place]) : '' };
  }

  // --- His recorded voice ---
  // A line is put together from short recordings, so any film on the shelves
  // can be named: [what comes before] [title] [year] [the rest]. A recording's
  // file name is made from its words.
  function clip(words) { let h = 0x811c9dc5; for (const c of words.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0; return 'h-' + h.toString(16).padStart(8, '0'); }
  function clips(text, movie) {
    let line = text;
    if (movie) { const both = movie.title + ', ' + movie.year; line = line.includes(both) ? line.replace(both, '\u0001\u0002') : line.replace(movie.title, '\u0001').replace(String(movie.year), '\u0002'); }
    const out = []; for (const sentence of line.match(/[^.!?]+(?:[.!?]+(?!\S)|$)/g) || []) for (const part of sentence.split(/([\u0001\u0002])/)) {
      const words = part === '\u0001' ? movie.title : part === '\u0002' ? String(movie.year) : part.replace(/^[\s,.]+/, '').trim(); if (/[\p{L}\p{N}]/u.test(words)) out.push(words);
    } return out;
  }

  // How a mouth looks for a letter: jaw, pucker, smile, pressed, lip tucked
  // under the teeth. The measures come with the film head.
  function mouth(letter) {
    const c = letter.toLowerCase();
    if ('aà'.includes(c)) return [0.85, 0, 0.1, 0, 0];
    if (c === 'e') return [0.5, 0, 0.3, 0, 0];
    if ('iy'.includes(c)) return [0.3, 0, 0.42, 0, 0];
    if (c === 'o') return [0.6, 0.5, 0, 0, 0];
    if ('uw'.includes(c)) return [0.16, 0.8, 0, 0, 0];
    if ('mbp'.includes(c)) return [0, 0.05, 0, 1, 0];
    if ('fv'.includes(c)) return [0.05, 0, 0.05, 0, 0.8];
    if (/[a-z0-9]/.test(c)) return [0.28, 0.05, 0.12, 0, 0];
    return [0, 0, 0, 0.1, 0];
  }

  // --- How he moves ---------------------------------------------------------
  // Turns per joint in radians. At rest every joint is parallel to the room:
  // x tips forward, y turns, z leans. Right is mirrored from left.
  const arm = (side, upper, fore, hand = [0, 0, 0], shrug = 0) => ({
    ['clavicle' + side]: [0, 0, shrug], ['arm' + side]: upper, ['fore' + side]: fore, ['hand' + side]: hand,
  });
  const mirror = ([x, y, z]) => [x, -y, -z];
  const both = (upper, fore, hand, shrug = 0) => ({ ...arm('L', upper, fore, hand, shrug), ...arm('R', mirror(upper), mirror(fore), mirror(hand || [0, 0, 0]), -shrug) });
  const REST = { ...both([0.06, 0, -0.27], [-0.2, 0.1, -0.2], [0.05, 0, -0.04]), spine: [0.01, 0, 0.012], chest: [0.02, 0, -0.012], neck: [0.03, 0, 0], head: [0, 0, 0] };
  const POSES = {
    rest: {},
    open: both([-0.16, 0, -0.24], [-1.05, 0.3, -0.34], [-0.1, 0.5, 0.15], 0.03),
    shrug: { ...both([-0.1, 0, -0.2], [-1.15, 0.45, -0.12], [-0.15, 0.7, 0.25], 0.13), head: [0.02, 0, 0.12] },
    nod: { ...arm('R', [-0.1, 0, 0.26], [-0.85, -0.2, 0.4]), head: [0.1, 0, 0] },
    think: { ...arm('R', [-0.4, 0, 0.3], [-2.05, 0, 0.92], [-0.25, 0, 0.1]), ...arm('L', [-0.2, 0, -0.3], [-1.3, 0, -1.25]), head: [0.04, 0.06, -0.09] },
    point: { ...arm('L', [-0.5, 0.2, 0.28], [-0.75, 0.25, 0.1], [0, 0, 0.05]), chest: [0.02, 0.1, -0.02] },
    chest: { ...arm('R', [-0.12, 0, 0.24], [-1.55, 0, 1.2], [0, 0, 0.1]), head: [0.1, 0, 0] },
    wave: { ...arm('R', [-0.5, 0, -0.55], [-1.75, 0, -0.35], [0.1, 0, 0]), head: [0, 0, 0.07] },
  };

  function figure(THREE, group) {
    const { bones, eyes } = group.userData, faces = [group.userData.head, group.userData.mouth];
    const now = {}, want = {}, mood = { jaw: 0, round: 0, smile: 0, press: 0, tuck: 0 };
    for (const name of Object.keys(bones)) now[name] = [...(REST[name] || [0, 0, 0])];
    // Loose fingers, never a flat palm.
    for (const name of Object.keys(bones)) {
      const found = /^(thumb|index|middle|ring|small)([123])([LR])$/.exec(name);
      if (!found) continue;
      const s = found[3] === 'L' ? 1 : -1, deep = { thumb: 0.1, index: 0.2, middle: 0.27, ring: 0.32, small: 0.36 }[found[1]] * (found[2] === '1' ? 0.8 : 1.15);
      now[name] = found[1] === 'thumb' ? [0.05, -s * deep, 0] : [0, 0, -s * deep];
    }
    const home = { x: group.position.x, z: group.position.z, turn: group.rotation.y };
    let pose = 'rest', poseEnds = 0, blink = 2, glance = 0, glanceEnds = 0, lively = 1, turned = home.turn, lookX = 0, lookY = 0;
    const eye = new THREE.Vector3();
    const set = (name, value) => { for (const mesh of faces) { const i = mesh.morphTargetDictionary[name]; if (i !== undefined) mesh.morphTargetInfluences[i] = value; } };

    function update(time, dt, { viewer, engaged, letter = '', still = false }) {
      const k = (speed) => 1 - Math.exp(-dt * speed);
      if (pose !== 'rest' && time > poseEnds && !letter) pose = 'rest';
      // Turn the feet a little and leave the rest to the neck and the eyes.
      const dx = viewer.x - home.x, dz = viewer.z - home.z, far = Math.hypot(dx, dz);
      const facing = Math.atan2(dx, dz), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      const interested = engaged || far < 4.6;
      const body = interested ? home.turn + Math.max(-0.75, Math.min(0.75, wrap(facing - home.turn) * 0.7)) : home.turn;
      turned += wrap(body - turned) * k(still ? 60 : 2.4);
      group.rotation.y = turned;
      if (time > glanceEnds) { glance = engaged ? (Math.random() - 0.5) * 0.12 : (Math.random() - 0.5) * 0.9; glanceEnds = time + 1.6 + Math.random() * 3.4; }
      const aimX = interested ? Math.max(-0.95, Math.min(0.95, wrap(facing - turned))) + (engaged ? glance : 0) : glance;
      const aimY = interested ? Math.max(-0.35, Math.min(0.35, Math.atan2(1.66 - viewer.y, Math.max(0.6, far)))) : 0.06;
      lookX += (aimX - lookX) * k(5); lookY += (aimY - lookY) * k(5);
      const live = still ? 0 : 1, breath = Math.sin(time * 1.45) * live, drift = Math.sin(time * 0.43) * live, sway = Math.sin(time * 0.61 + 1.3) * live;
      for (const name of Object.keys(now)) {
        const goal = want[name] ||= [0, 0, 0], from = POSES[pose][name] || REST[name];
        if (!from) continue;
        goal[0] = from[0]; goal[1] = from[1]; goal[2] = from[2];
      }
      const beat = letter && !still ? Math.sin(time * 5.1) * 0.5 + Math.sin(time * 3.3 + 1) * 0.5 : 0;
      want.spine[2] += sway * 0.012; want.spine2[0] = breath * 0.006; want.spine3[0] = breath * 0.008; want.chest[2] -= sway * 0.014; want.chest[0] -= breath * 0.008;
      want.neck[0] += lookY * 0.35; want.neck[1] += lookX * 0.32; want.head[0] += lookY * 0.5 + beat * 0.022 - breath * 0.004; want.head[1] += lookX * 0.55 + drift * 0.03; want.head[2] += drift * 0.015 - beat * 0.012;
      want.clavicleL[2] += breath * 0.01; want.clavicleR[2] -= breath * 0.01;
      want.foreL[0] += (pose === 'rest' ? drift * 0.02 : beat * 0.1); want.foreR[0] += (pose === 'rest' ? -drift * 0.02 : pose === 'wave' ? 0 : beat * 0.1);
      if (pose === 'wave' && !still) want.foreR[2] += Math.sin(time * 8.2) * 0.24;
      if (pose === 'nod' && !still) want.head[0] += Math.max(0, Math.sin(time * 5.4)) * 0.09;
      const ease = k(still ? 60 : 6.5);
      for (const [name, value] of Object.entries(now)) {
        const goal = want[name];
        if (goal) for (let i = 0; i < 3; i++) value[i] += (goal[i] - value[i]) * ease;
        bones[name].rotation.set(value[0], value[1], value[2]);
      }
      // Face
      const [jaw, round, smile, press, tuck] = letter ? mouth(letter) : [0, 0, engaged ? 0.12 : 0.04, 0, 0];
      mood.jaw += (jaw - mood.jaw) * k(20); mood.round += (round - mood.round) * k(16); mood.smile += (smile - mood.smile) * k(12); mood.press += (press - mood.press) * k(24); mood.tuck += (tuck - mood.tuck) * k(22);
      blink -= dt;
      if (blink < -0.16) blink = 1.8 + Math.random() * 3.6;
      const shut = blink < 0 && !still ? Math.sin(Math.min(1, -blink / 0.16) * Math.PI) : 0;
      set('blink', shut); eyes.blink.value = shut;
      set('jaw', mood.jaw); set('pucker', mood.round); set('press', mood.press * 0.8); set('tuck', mood.tuck); set('smile', mood.smile * 0.5);
      set('corners', (engaged ? 0.25 : 0.1) + mood.smile * 0.2); set('lower', mood.jaw * 0.25); set('upper', mood.jaw * 0.18);
      set('brows', Math.max(0, beat) * 0.35 + (pose === 'open' || pose === 'shrug' ? 0.3 : 0)); set('knit', pose === 'think' ? 0.4 : 0);
      // The eyes arrive before the head does.
      eyes.gaze.value[0] = Math.max(-0.8, Math.min(0.8, (aimX - lookX) * 1.2 + glance * 0.5));
      eyes.gaze.value[1] = Math.max(-0.7, Math.min(0.5, (lookY - aimY) * 1.2 - lookY * 0.25));
      lively = interested ? 1 : 0.5;
    }
    return {
      update,
      gesture(name, time, seconds = 2.6) { if (POSES[name]) { pose = name; poseEnds = time + seconds; } },
      get pose() { return pose; },
      get eye() { return bones.head.getWorldPosition(eye).setY(eye.y + 0.13); },
      get lively() { return lively; },
      position: home,
    };
  }

  return Object.freeze({ NAME, talk, clip, clips, mouth, figure, MOODS: Object.freeze(MOODS), NODES: Object.freeze(NODES), ASIDES: Object.freeze(ASIDES), POSES: Object.freeze(Object.keys(POSES)) });
});
