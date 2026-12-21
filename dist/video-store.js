(function (global) {
  'use strict';

  const BASE = 'https://v3-cinemeta.strem.io';
  const ERA = { first: 1990, last: 2012, coreFirst: 1995, coreLast: 2005 };
  const YEARS = [2000, 1999, 2001, 1998, 2002, 1997, 2003, 1996, 2004, 1995, 2005, 1994, 2006, 1993, 2007, 1992, 2008, 1991, 2009, 1990, 2010, 2011, 2012];
  const NEW_FROM = 2010;
  const AISLES = [['for-you', 'Staff picks'], ['new', 'New releases'], ['action', 'Action'], ['scifi', 'Sci-fi & fantasy'], ['comedy', 'Comedy'], ['family', 'Family'], ['drama', 'Drama'], ['suspense', 'Suspense'], ['crime', 'Crime'], ['horror', 'Horror'], ['discover', 'Find more films']];
  const NO_STOCK = { movies: [], shelf: movie => movie.shelf || 'suspense', byName: (a, b) => String(a.title).localeCompare(String(b.title)), plan: null };
  const ERA_SHELVES = [
    { id: 'all', label: 'All years', first: 1990, last: 2012 },
    { id: 'core', label: '1995–2005', first: 1995, last: 2005 },
    { id: 'early', label: '1990–1994', first: 1990, last: 1994 },
    { id: 'late', label: '2006–2012', first: 2006, last: 2012 }
  ];
  const STAFF_IDS = ['the-prestige-2006', 'national-treasure-2004', 'the-mummy-1999', 'the-game-1997', 'sneakers-1992', 'memento-2000', 'zodiac-2007', 'the-ninth-gate-1999', 'the-illusionist-2006', 'the-usual-suspects-1995', 'a-simple-plan-1998', 'red-rock-west-1993'];
  const instances = new WeakMap();
  const cache = new Map();

  function text(value, limit) {
    return typeof value === 'string' ? value.replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit || 2400) : '';
  }

  function https(value) {
    if (typeof value !== 'string' || value.length > 3000) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
    } catch (_) { return ''; }
  }

  function titleKey(value) {
    return text(value, 250).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  }

  // Gost's viewing notes belong to the jacket, never to a library entry.
  // A year keeps a remake from inheriting a clue written for a different film.
  const filmNotes = new Map([
    [2006, 'The Prestige', 'First time I watched the hands. Second time, the hats.'],
    [2004, 'National Treasure', 'A map on a piece of paper. See how they light it like gold.'],
    [1999, 'The Mummy', 'Watch the librarian with a ladder. I know this kind of shift.'],
    [1997, 'The Game', 'I kept checking where the camera stood. Who let it in?'],
    [1992, 'Sneakers', 'Close your eyes for the car ride. Can you find the way back?'],
    [2000, 'Memento', 'The first photograph tells you how to watch the whole film.'],
    [2007, 'Zodiac', 'I fear that basement more than anything they show in daylight.'],
    [1999, 'The Ninth Gate', 'Put the drawings side by side. I brought my reading glasses.'],
    [2006, 'The Illusionist', 'Look at the edges of the picture. Even the light feels old.'],
    [1995, 'The Usual Suspects', 'Watch who enjoys the lineup. A very expensive school photo.'],
    [1998, 'A Simple Plan', 'All that white snow. Where would you hide a thing?'],
    [1993, 'Red Rock West', 'Watch the face of a man deciding to keep the wrong name.'],
    [1995, 'Apollo 13', 'He covers the moon with his thumb. Try it on the way home.'],
    [1998, 'Good Will Hunting', 'On the park bench, see how long it takes to show both men.'],
    [1997, 'Contact', 'Listen as we leave Earth. You can hear the years going by.'],
    [1997, 'Gattaca', 'One eyelash. Imagine having to sweep that carefully.'],
    [1994, 'Speed', 'Listen to the engine. You’ll know the speed before you look.'],
    [1993, 'Groundhog Day', 'Same little street. Count how many people he learns to see.'],
    [1993, 'Sleepless in Seattle', 'Listen to her in the car. A radio can fill an empty seat.'],
    [1999, 'The Iron Giant', 'Look how gently those enormous fingers handle a little boy.'],
    [1990, 'Back to the Future Part III', 'A steam train as a clock. I was checking my own watch.'],
    [1995, 'Toy Story', 'Get down on the carpet. There, that’s the camera height.'],
    [1998, 'You’ve Got Mail', 'I miss that dial-up noise. It meant somebody had written.'],
    [1999, 'The Matrix', 'Look for green in the whites. Even a shirt can give you a clue.'],
    [2003, 'The Matrix Reloaded', 'Watch the key maker on the freeway. My kind of action hero.'],
    [1995, 'Heat', 'In the street, listen to the shots coming back off the buildings.'],
    [1993, 'Jurassic Park', 'I knew the dinosaurs worked when I saw the man take off his glasses.'],
    [1997, 'The Lost World: Jurassic Park', 'That sheet of glass. Suddenly you care about every crack.'],
    [2001, 'Jurassic Park III', 'A telephone rings and I want to leave the island.'],
    [1998, 'The Big Lebowski', 'Listen for words he borrows. Even the Dude takes notes.'],
    [1999, 'Fight Club', 'Look at the apartment when the prices come up. I felt accused.'],
    [1994, 'Pulp Fiction', 'Watch the two of them walk to the door. When does work begin?'],
    [1991, 'Terminator 2: Judgment Day', 'Look for the red roses. Even the gun gets an entrance.'],
    [2001, 'The Fast and the Furious', 'They shoot a gear change like a man drawing a pistol.'],
    [1999, 'The Blair Witch Project', 'When the camera points at the dirt, listen to the trees.'],
    [2001, 'The Lord of the Rings: The Fellowship of the Ring', 'Look at the size of the door when Gandalf visits for tea.'],
    [2002, 'The Lord of the Rings: The Two Towers', 'Listen for the rain on the helmets before the battle.'],
    [2003, 'The Lord of the Rings: The Return of the King', 'The beacons. All those mountains to send one word.'],
    [1995, 'Friday', 'Two chairs facing the street. Best seats in the neighbourhood.'],
    [2011, 'Drive', 'First getaway, count the times he chooses to stop.'],
    [1990, 'Home Alone', 'Watch how the furnace changes when the boy does.'],
    [2001, 'Shrek', 'Listen to the little pause before the donkey fills it.'],
    [2002, 'The Ring', 'My first viewing, I unplugged the telephone. Occupational hazard.'],
    [2006, 'The Descent', 'Notice who has the light. You can only see what they see.'],
    [1996, 'Scream', 'Keep one eye on the popcorn. It’s timing the whole conversation.'],
    [1990, 'Tremors', 'Watch the ground. They’ve made the floor of the cinema unsafe.'],
    [2003, '28 Days Later', 'An empty London costs nothing to imagine. Wait till you hear it.'],
    [2010, 'The Town', 'Watch how hard it is to have a private conversation in that town.'],
    [2010, 'Unstoppable', 'Watch how often they cut to a wheel. My palms were wet.'],
    [2010, 'Buried', 'One box, several colours of light. I counted them to keep calm.'],
    [2005, 'Red Eye', 'Notice when the armrest stops being a courtesy.'],
    [2001, 'The Score', 'Watch the hands at work. I wouldn’t trust mine after coffee.'],
    [1990, 'GoodFellas', 'Follow them through the kitchen. See who has to step aside.'],
    [1992, 'Reservoir Dogs', 'Listen to the breakfast argument. You already know the whole table.'],
    [2001, 'Snatch', 'Watch the cuts between countries. A whole flight in a blink.'],
    [1997, 'Jackie Brown', 'That airport walkway. She stands still and we’re already on her side.'],
    [2001, 'Training Day', 'Watch the passenger seat. It gets smaller every mile.'],
    [2006, 'Casino Royale', 'Look at the way each man gets through a wall.'],
    [2010, 'Inception', 'Listen to the song slow down. Music is the clock here.'],
    [2007, 'Ratatouille', 'When the critic takes a bite, watch the camera go home.'],
    [2003, 'Finding Nemo', 'Imagine the whole ocean between you and one little boy.'],
    [2003, 'Spirited Away', 'On the train, look at the people waiting by the tracks.'],
    [2003, 'Lost in Translation', 'Watch them sit on the bed. That little gap does a lot of work.'],
    [1994, 'The Shawshank Redemption', 'Look up at the loudspeaker with the men in the yard.'],
    [1994, 'Clerks', 'I’ve stood behind that counter. The customers are very accurate.'],
    [2004, 'Shaun of the Dead', 'Compare the two walks to the shop. Same route, small changes.'],
    [2008, 'The Dark Knight', 'First scene, count how many times the job changes hands.'],
    [2005, 'Batman Begins', 'Look at the city from the train. Then look from the alley.'],
    [1992, 'Batman Returns', 'The windows in that apartment tell you how the day went.'],
    [2012, 'Skyfall', 'In Shanghai, two shadows have a fight. I barely breathed.'],
    [1995, 'GoldenEye', 'A tank in a narrow street. Watch the man straighten his tie.'],
    [2002, 'Spider-Man', 'Listen to him try the web. Even a miracle needs instructions.'],
    [2004, 'Spider-Man 2', 'The train passengers. Keep watching their faces.'],
    [2008, 'Iron Man', 'The first suit sounds as heavy as it looks.'],
    [2000, 'Gladiator', 'Watch the hand over the wheat. That’s where he wants to be.'],
    [1991, 'Point Break', 'Watch a foot chase turn every back garden into a little stunt.'],
    [1995, 'Die Hard with a Vengeance', 'Try doing the maths while somebody shouts. I got nowhere.'],
    [1996, 'The Rock', 'The music takes the general seriously. So did I.'],
    [1997, 'Con Air', 'The little stuffed rabbit gets as much care as the plane.'],
    [1997, 'Face/Off', 'Look at the hands. An actor can borrow another man’s habits.'],
    [1998, 'Rush Hour', 'Watch how much talking Jackie does with his shoulders.'],
    [2011, 'Fast Five', 'A bank vault. Finally a passenger worse than my brother.'],
    [2003, 'Kill Bill: Vol. 1', 'Listen for the change in the music when the yellow suit arrives.'],
    [2004, 'Kill Bill: Vol. 2', 'The sound of a little wood creaking. I sat right up.'],
    [2001, 'Crouching Tiger, Hidden Dragon', 'Watch the bamboo bend. Even the trees have choreography.'],
    [2003, 'Master and Commander: The Far Side of the World', 'Listen to that hull. You know the ship before you know the men.'],
    [2012, 'The Raid: Redemption', 'Count the doors in a hallway. Every one costs him something.'],
    [2011, 'Warrior', 'Watch the father when nobody’s asking him to speak.'],
    [1997, 'The Fifth Element', 'There’s a whole city in the traffic outside one window.'],
    [2007, 'Children of Men', 'When things get ugly, notice how long the camera stays with you.'],
    [1996, '12 Monkeys', 'Listen for the airport. A sound can come back before a memory.'],
    [2001, 'A.I. Artificial Intelligence', 'Watch how long the boy can look at somebody without blinking.'],
    [2004, 'Eternal Sunshine of the Spotless Mind', 'Her hair is a calendar. I wish somebody had told me.'],
    [2009, 'Avatar', 'Look at the ground when they walk at night. It remembers a step.'],
    [2009, 'District 9', 'Notice when you stop waiting for the next interview.'],
    [2009, 'Moon', 'Look for the little things he’s made to pass the time.'],
    [1999, 'Galaxy Quest', 'Watch the fans. They’ve done all the homework.'],
    [1996, 'Independence Day', 'See how much warning a shadow gives a city.'],
    [1997, 'Men in Black', 'A room full of chairs. Watch who moves the table.'],
    [2012, 'The Avengers', 'See if you can follow the whole team through one moving shot.'],
    [1996, 'Twister', 'Watch the sky behind the people when they talk.'],
    [2008, 'WALL·E', 'Two little bits of glass and I can tell exactly how he feels.'],
    [2009, 'Up', 'Look at the armchairs. I needed a minute after that.'],
    [2004, 'The Incredibles', 'Watch the shoulders of a very big man in a very small cubicle.'],
    [1994, 'The Lion King', 'Watch who steps into whose paw print.'],
    [1993, 'The Nightmare Before Christmas', 'Count how many feelings he gets out of two empty eye sockets.'],
    [2001, 'Monsters, Inc.', 'I used to think a door was a simple thing.'],
    [1999, 'Toy Story 2', 'The man who repairs toys. I’d watch an hour of just his hands.'],
    [2010, 'Toy Story 3', 'The toys play the way a child remembers playing.'],
    [2002, 'Lilo & Stitch', 'Look at the family photos. A lot can fit in one little frame.'],
    [1996, 'Matilda', 'A girl alone with a stack of books. I knew that feeling.'],
    [1995, 'Jumanji', 'Hear the drums? Now imagine trying to sleep upstairs.'],
    [1993, 'The Sandlot', 'Look at the fence from the boys’ side. That’s a very tall story.'],
    [2010, 'How to Train Your Dragon', 'Watch the last inch between his hand and the dragon.'],
    [2000, 'The Emperor’s New Groove', 'The llama keeps interrupting his own film. A difficult customer.'],
    [1998, 'The Parent Trap', 'Watch how the girls exchange little habits along with the clothes.'],
    [1991, 'Beauty and the Beast', 'In the ballroom the camera gets a dance of its own.'],
    [1992, 'Aladdin', 'The carpet has no face. Tell me when you first see it sulk.'],
    [1994, 'The Mask', 'Watch the suit. Sometimes it gets to the joke before he does.'],
    [1994, 'Dumb and Dumber', 'It’s the confidence. My brother gives directions exactly like that.'],
    [2009, 'The Hangover', 'Study the hotel room. It’s practically a table of contents.'],
    [1992, 'My Cousin Vinny', 'I learned more about tyres here than I did from my mechanic.'],
    [2001, 'Legally Blonde', 'Watch who treats her interests as useless. Keep a little list.'],
    [2004, 'Mean Girls', 'Notice who gets to sit down without asking.'],
    [1995, 'Clueless', 'The computer picks her clothes. Mine can barely print a receipt.'],
    [2007, 'Superbad', 'Look past the party. Two friends are practising saying goodbye.'],
    [1999, 'Office Space', 'Listen for the stapler. An office has its own wildlife.'],
    [2003, 'Elf', 'Watch the size of the desks at the North Pole.'],
    [1993, 'Mrs. Doubtfire', 'Watch how he carries a tray. Even his elbows are acting.'],
    [2002, 'The Royal Tenenbaums', 'Read the little labels. Someone packed this family like a suitcase.'],
    [2006, 'Little Miss Sunshine', 'Watch how they get the van moving. That’s the family portrait.'],
    [2004, 'Napoleon Dynamite', 'Notice how much space they leave around him. Then comes the music.'],
    [2003, 'School of Rock', 'Watch him find a job for every kid in the room.'],
    [1993, 'Dazed and Confused', 'Count the little groups at the party. I can still place myself.'],
    [2001, 'O Brother, Where Art Thou?', 'Listen for the rhythm before anybody starts singing.'],
    [2007, 'Juno', 'Watch the chairs. One turns up where you least expect furniture.'],
    [1998, 'The Truman Show', 'Look for the strange camera angles. Ask who could be standing there.'],
    [1994, 'Forrest Gump', 'Watch what the feather does when the wind changes.'],
    [1998, 'Saving Private Ryan', 'When the sound goes thin, look at the captain’s face.'],
    [1994, 'Schindler’s List', 'Listen to the names being typed. Each key carries a life.'],
    [1999, 'The Green Mile', 'Watch how gently the big man holds something small.'],
    [1997, 'Titanic', 'Look at the stairs. Even the ship knows who has money.'],
    [2002, 'The Pianist', 'Watch the fingers when there’s no sound.'],
    [2011, 'Moneyball', 'Look at who gets to sit at the table when the scouts talk.'],
    [2010, 'The King’s Speech', 'See how far they put him from the middle of the picture.'],
    [2012, 'The Artist', 'I had to unwrap my sweets very slowly.'],
    [2004, 'The Notebook', 'Look at the hands holding the book. They have a story too.'],
    [1999, 'The Sixth Sense', 'Keep an eye on the red things. I’ll say no more.'],
    [2010, 'Black Swan', 'Watch the mirrors when she’s alone. I checked mine twice.'],
    [2002, 'One Hour Photo', 'Look at his flat. Then look at the colours in the photographs.'],
    [2011, 'Contagion', 'I started counting how often people touch their faces.'],
    [1991, 'The Silence of the Lambs', 'Notice who looks straight into the lens when they talk to her.'],
    [1995, 'Se7en', 'Listen to the rain. I wanted a dry pair of socks.'],
    [2006, 'The Departed', 'Watch for little crosses in the background.'],
    [1995, 'Casino', 'Watch how the money moves. Everybody has a pair of eyes on it.'],
    [2004, 'City of God', 'Follow the chicken. You get a whole neighbourhood in one chase.'],
    [2002, 'Road to Perdition', 'When the rain starts, listen for what the music covers.'],
    [1997, 'Donnie Brasco', 'Listen to his vowels when he comes home.'],
    [1991, 'Boyz n the Hood', 'Hear how much of the street reaches them inside the house.'],
    [2004, 'Saw', 'Look around that bathroom. The set is part of the puzzle.'],
    [2007, 'The Mist', 'Watch the supermarket crowd when somebody offers an explanation.'],
    [2008, 'The Strangers', 'Keep watching the doorway when the person in front stops talking.'],
    [2009, 'Paranormal Activity', 'At night I found myself watching the clock in the corner.'],
    [2000, 'Final Destination', 'Try to look at an ordinary household object calmly afterwards.'],
    [1992, 'Candyman', 'Count the mirrors. My bathroom light stayed on.'],
    [2012, 'The Cabin in the Woods', 'Those two men at work. I had a lot of questions for them.'],
    [2009, 'Zombieland', 'Read the rules quickly. Even the letters have to dodge things.'],
  ].map(([year, title, line]) => [year + ':' + titleKey(title), line]));
  const shelfNotes = {
    action: [
      'Watch the feet. You can tell who’s really tired.',
      'Try drawing the room before the fight. Can you still find the door?',
      'Listen for the first quiet second after the noise.',
      'Count how many cuts it takes to throw a punch.',
      'I like the fellow who has to clean up afterwards.',
      'Watch the eyes just before somebody moves.',
      'See if you can tell which way home is during the chase.',
      'When the music stops, I put the cup down.',
    ],
    comedy: [
      'Watch the poor soul who has to keep a straight face.',
      'Listen to the gap before the answer. That’s the expensive part.',
      'I always miss the next line. Leave the subtitles on.',
      'Watch the person at the back doing serious work.',
      'Notice who carries on talking when nobody’s listening.',
      'One joke will come back in a different coat. Keep an ear out.',
      'My favourite joke is usually somebody trying to leave.',
      'See who gets the laugh without moving a muscle.',
    ],
    drama: [
      'Watch the person hearing the news.',
      'Listen for the question they answer with a different question.',
      'I look at the hands when somebody says they’re fine.',
      'Who gets the last look before the scene changes?',
      'Notice the little errands people invent to stay in a room.',
      'I like the silences you can hear somebody thinking in.',
      'Keep an eye on the space between the chairs.',
      'See who starts a sentence twice. I do that with my father.',
    ],
    family: [
      'Let the youngest one pick a favourite. Ask again at the end.',
      'Look for the small fellow doing important work in the corner.',
      'I like to guess which tune the children will take home.',
      'Watch how big the grown-ups look from down there.',
      'See who gets to be brave while they’re still frightened.',
      'Listen for the sound that belongs to just one character.',
      'My nephew watches the background. He catches everything.',
      'Who gets the first good idea? I usually guess wrong.',
    ],
    horror: [
      'See how much of the room they leave empty. I keep checking it.',
      'Listen for the ordinary sound that suddenly goes missing.',
      'When they show you a doorway twice, keep an eye on it.',
      'I watch the corners. My brother watches through his fingers.',
      'A little light behind the television. Trust me.',
      'Notice how long they let you wait before cutting away.',
      'Try to remember where the exits are. I always do.',
      'Listen for a sound that comes from outside the picture.',
    ],
    crime: [
      'Watch who sits down first when there’s bad news.',
      'I count how many people know the secret. Bad for my nerves.',
      'See who orders for everybody at the table.',
      'Listen for the little change in how they say a name.',
      'Watch the person who has nothing to gain. Or so he says.',
      'Notice who can interrupt whom. Saves you an explanation.',
      'I always ask myself who has to go home and explain this.',
      'Watch the hands when the money comes up.',
    ],
    scifi: [
      'Look at the ordinary things. How do they open a door here?',
      'Who would have to repair this world? That’s the job I’d get.',
      'Listen for the hum that tells you where you are.',
      'I like the moment a very strange thing becomes routine.',
      'See what they keep from our world. Somebody had to choose.',
      'Watch the first person who takes the impossible for granted.',
      'Look for a rule they teach you without saying a word.',
      'I try to guess what a child here would be afraid of.',
    ],
    suspense: [
      'Notice when you learn something a second before they do.',
      'Look at what gets left just outside the frame.',
      'I count the seconds before somebody answers. Old habit.',
      'Watch the first face they cut to after a question.',
      'Who’s allowed to see the whole room? I like that seat.',
      'Listen for the first sound you hear twice.',
      'Change your mind as often as you like. I did.',
      'Notice when the camera starts waiting for somebody.',
    ],
    other: [
      'I like to remember the first picture when the last one comes.',
      'Watch who gets a close-up without saying a word.',
      'Try one scene with your eyes closed. Whose voice do you know?',
      'I stay for the music over the names. Somebody chose it.',
      'Look for the little thing they make time to show you twice.',
      'Notice the very first sound. Sometimes it’s the whole idea.',
      'I always ask who I’d want to sit beside on the bus.',
      'At the end, tell me which face you remember.',
    ],
  };

  // Draw without replacement on each shelf. A mounted store has its own
  // rotation. Checking metadata or saving a film must not change its note.
  function noteWriter(shop) {
    const decks = new Map();
    let lastKey, lastNote;
    return movie => {
      const key = movie.year + ':' + titleKey(movie.title);
      if (key === lastKey) return lastNote;
      lastKey = key;
      lastNote = filmNotes.get(key);
      if (!lastNote) {
        const shelf = shop.shelf(movie);
        const pool = Object.hasOwn(shelfNotes, shelf) ? shelfNotes[shelf] : shelfNotes.other;
        if (!decks.has(pool)) decks.set(pool, { left: [], previous: '' });
        const deck = decks.get(pool);
        if (!deck.left.length) deck.left = pool.slice();
        let i = Math.floor(Math.random() * deck.left.length);
        if (deck.left[i] === deck.previous) i = (i + 1) % deck.left.length;
        deck.previous = lastNote = deck.left.splice(i, 1)[0];
      }
      return lastNote;
    };
  }

  function eligible(movie) {
    return movie && (movie.type || 'movie') === 'movie' && Number.isInteger(movie.year) && movie.year >= ERA.first && movie.year <= ERA.last;
  }

  function inEra(movie, selectedEra) {
    const shelf = ERA_SHELVES.find(item => item.id === selectedEra);
    return Boolean(eligible(movie) && shelf && movie.year >= shelf.first && movie.year <= shelf.last);
  }

  function returnFocusTarget(opener, storeId, index, cases, fallback) {
    const usable = node => node && node.isConnected && !node.disabled && !node.hidden && typeof node.focus === 'function';
    if (usable(opener)) return opener;
    const available = Array.from(cases || []).filter(usable);
    const replacement = available.find(node => node.dataset && node.dataset.storeId === storeId);
    if (replacement) return replacement;
    if (available.length) return available[Math.min(Math.max(Number.isInteger(index) ? index : 0, 0), available.length - 1)];
    return usable(fallback) ? fallback : null;
  }

  function runtime(value) {
    if (Number.isInteger(value) && value > 0 && value <= 400) return value;
    if (typeof value !== 'string') return null;
    let match = value.match(/^\s*(\d{1,3})\s*(?:m|min|mins|minutes)\s*$/i);
    if (match) return runtime(Number(match[1]));
    match = value.match(/^\s*(\d{1,2})\s*h(?:ours?)?\s*(?:(\d{1,2})\s*(?:m|min|mins|minutes))?\s*$/i);
    return match ? runtime(Number(match[1]) * 60 + Number(match[2] || 0)) : null;
  }

  function normalize(raw, expectedType) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const imdbId = text(raw.imdbId || raw.imdb_id || raw.id, 30);
    if (!/^tt\d{7,10}$/.test(imdbId)) return null;
    const kind = raw.type || expectedType || 'movie';
    if (!['movie', 'series'].includes(kind)) return null;
    const title = text(raw.name || raw.title, 200);
    const yearText = String(raw.year || raw.releaseInfo || raw.released || '');
    const match = yearText.match(/^(\d{4})(?:\D|$)/);
    const year = match ? Number(match[1]) : NaN;
    const poster = https(raw.poster);
    if (!title || !Number.isInteger(year) || year < 1880 || year > 2200 || !poster) return null;
    const source = BASE + '/meta/' + kind + '/' + imdbId + '.json';
    const cast = Array.isArray(raw.cast) ? raw.cast.map(value => text(value, 100)).filter(Boolean).slice(0, 8) : [];
    const genres = Array.isArray(raw.genres) ? [...new Set(raw.genres.map(value => text(value, 50)).filter(Boolean))].slice(0, 12) : [];
    const movie = {
      id: 'imdb-' + imdbId, imdbId, type: kind, title, name: title, year, poster,
      description: text(raw.description), descriptionSource: source,
      cast, genres, recognition: genres.slice(0, 3), source, posterSource: source, added: true
    };
    const background = https(raw.background || raw.backdrop);
    if (background) { movie.background = background; movie.backdrop = background; }
    const minutes = runtime(raw.runtimeMinutes || raw.runtime);
    if (minutes && kind === 'movie') { movie.runtimeMinutes = minutes; movie.runtimeSource = source; }
    if (typeof raw.runtime === 'string') movie.runtime = text(raw.runtime, 60);
    return movie;
  }

  function supported(catalog, name) {
    return (catalog.extraSupported || []).includes(name) || (catalog.extra || []).some(extra => extra.name === name);
  }

  function catalogURL(catalog, extras) {
    if (!catalog || catalog.type !== 'movie' || !/^[a-zA-Z0-9_-]+$/.test(catalog.id)) throw new Error('This catalog is unavailable.');
    const parts = Object.entries(extras || {}).map(([name, value]) => {
      if (!supported(catalog, name)) throw new Error('The catalog does not support this filter.');
      return encodeURIComponent(name) + '=' + encodeURIComponent(String(value));
    });
    return BASE + '/catalog/movie/' + encodeURIComponent(catalog.id) + (parts.length ? '/' + parts.join('&') : '') + '.json';
  }

  function movieKey(movie) { return (movie.type || 'movie') + ':' + titleKey(movie.title || movie.name) + ':' + movie.year; }

  function inferredIMDb(movie) {
    const explicit = global.GosterCatalog?.imdbId(movie) || movie.imdbId || (/^imdb-(tt\d{7,10})$/.exec(movie.id || '') || [])[1];
    if (/^tt\d{7,10}$/.test(explicit || '')) return explicit;
    const meta = (global.GOSTER_DISCOVERY_DATA || {})[movie.id] || {};
    const match = /\/meta\/movie\/(tt\d{7,10})\.json$/.exec(meta.backdropSource || '');
    return match ? match[1] : null;
  }

  function mount(options) {
    options = options || {};
    const container = options.container;
    if (!container || typeof container.append !== 'function') throw new TypeError('A store container is required.');
    if (instances.has(container)) return instances.get(container);
    const doc = container.ownerDocument;
    // Well-known rentals stand beside the library. They join it only when taken home.
    const shop = global.GosterStoreStock || NO_STOCK;
    const noteFor = noteWriter(shop);
    let catalog = [];
    let byId = new Map(), byIMDb = new Map(), byTitle = new Map();
    let visible = false, destroyed = false, scene = null, scenePromise = null, sceneFailed = false;
    let sceneMovies = [], rows = [], shown = 24, aisle = 'for-you', searchMode = false, query = '', selectedEra = 'all';
    let receipt = null;
    let browseVersion = 0, browseController = null, detailController = null, detailVersion = 0;
    let remoteCursor = 0, remotePool = [], manifest = null, busy = false;
    let selected = null, opener = null, openerStoreId = null, openerIndex = 0, pendingSave = false, detailLoading = false, selectionBlocked = false;
    const confirmed = new Set();
    const unconfirmed = new Set();
    const confirmedInspo = new Set();
    const unconfirmedInspo = new Set();

    function el(tag, className, content) {
      const node = doc.createElement(tag);
      if (className) node.className = className;
      if (content !== undefined) node.textContent = content;
      return node;
    }
    function button(label, className, action) {
      const node = el('button', className, label);
      node.type = 'button';
      if (action) node.addEventListener('click', action);
      return node;
    }
    function state() { try { return typeof options.getState === 'function' ? options.getState() || {} : {}; } catch (_) { return {}; } }
    function setCatalog(next) {
      catalog = (Array.isArray(next) ? next : next && Array.isArray(next.movies) ? next.movies : []).filter(movie => movie && typeof movie.id === 'string');
      byId = new Map(catalog.map(movie => [movie.id, movie]));
      byIMDb = new Map(); byTitle = new Map();
      catalog.forEach(movie => { const id = inferredIMDb(movie); if (id) byIMDb.set(id, movie); byTitle.set(movieKey(movie), movie); });
    }
    function existing(movie) { return byId.get(movie.id) || (movie.imdbId && byIMDb.get(movie.imdbId)) || byTitle.get(movieKey(movie)) || null; }
    function canonical(movie) {
      const known = existing(movie);
      const result = known ? Object.assign({}, movie, known) : Object.assign({}, movie);
      result.type = result.type || 'movie';
      result.name = result.title;
      result.imdbId = (known && inferredIMDb(known)) || result.imdbId || inferredIMDb(result);
      const facts = (global.GOSTER_DISCOVERY_DATA || {})[result.id] || {};
      if (!result.runtimeMinutes && facts.runtimeMinutes) { result.runtimeMinutes = facts.runtimeMinutes; result.runtimeSource = facts.runtimeSource; }
      if (!result.background && facts.backdrop) { result.background = facts.backdrop; result.backdrop = facts.backdrop; }
      return result;
    }
    function poster(movie) {
      try { if (typeof options.getPoster === 'function') { const value = https(options.getPoster(movie)); if (value) return value; } } catch (_) { /* Use the source URL. */ }
      return https(movie.poster);
    }
    function isHome(movie) {
      if (unconfirmed.has(movieKey(movie))) return false;
      const known = existing(movie);
      return confirmed.has(movie.id) || confirmed.has(movie.imdbId) || Boolean(known && state()[known.id] && state()[known.id].watchlist);
    }
    function isInspo(movie) {
      if (unconfirmedInspo.has(movieKey(movie))) return false;
      const known = existing(movie);
      return confirmedInspo.has(movie.id) || confirmedInspo.has(movie.imdbId) || Boolean(known && state()[known.id] && state()[known.id].inspo);
    }
    function genreMatch(movie, value) {
      if (['for-you', 'discover'].includes(value)) return true;
      return value === 'new' ? movie.year >= NEW_FROM : shop.shelf(movie) === value;
    }
    function sorted(values, allEras) {
      const seen = new Set();
      const seenIds = new Set();
      const saved = state();
      const unique = values.map(canonical).filter(movie => {
        if (!allEras && !searchMode && aisle === 'discover' && saved[movie.id]?.status === 'watched') return false;
        if (!eligible(movie) || (!allEras && !inEra(movie, selectedEra)) || !https(movie.poster) || seen.has(movieKey(movie)) || seenIds.has(movie.imdbId || movie.id)) return false;
        seenIds.add(movie.imdbId || movie.id);
        seen.add(movieKey(movie)); return true;
      });
      return unique.sort((a, b) => {
        const coreA = a.year >= ERA.coreFirst && a.year <= ERA.coreLast ? 0 : 1;
        const coreB = b.year >= ERA.coreFirst && b.year <= ERA.coreLast ? 0 : 1;
        if (coreA !== coreB) return coreA - coreB;
        const watchedA = saved[a.id] && saved[a.id].status === 'watched' ? 1 : 0;
        const watchedB = saved[b.id] && saved[b.id].status === 'watched' ? 1 : 0;
        if (!searchMode && watchedA !== watchedB) return watchedA - watchedB;
        const rankA = STAFF_IDS.indexOf(a.id), rankB = STAFF_IDS.indexOf(b.id);
        return (rankA < 0 ? 100 : rankA) - (rankB < 0 ? 100 : rankB);
      });
    }

    // Genre shelves run from A to Z. Staff picks keep their own order.
    function shelfRows() {
      const own = aisle === 'discover' ? [] : aisle === 'for-you' ? catalog : catalog.concat(shop.movies);
      const found = sorted(own.concat(remotePool).filter(movie => eligible(movie) && genreMatch(movie, aisle)));
      return ['for-you', 'discover'].includes(aisle) ? found : found.sort(shop.byName);
    }
    // The whole floor, whichever aisle is open.
    let floor = null, floorKey = '';
    function shopFloor() {
      if (!shop.plan) return null;
      const all = sorted(catalog.concat(shop.movies), true);
      const key = all.map(movie => movie.id).sort().join();
      if (key !== floorKey) {
        floorKey = key;
        const ready = all.map(movie => Object.assign({}, movie, { poster: poster(movie) }));
        const known = new Set(catalog.map(movie => movie.id));
        floor = shop.plan(ready, ready.filter(movie => known.has(movie.id)));
      }
      return floor;
    }

    const root = el('section', 'video-store');
    root.setAttribute('aria-label', 'GOSTBUSTERS video store');
    const header = el('header', 'store-header');
    const brand = el('div', 'store-brand');
    const heading = el('h1', 'store-title', 'GOSTBUSTERS');
    brand.append(heading, el('span', 'store-brand-subtitle', 'VIDEO CLUB'));
    if (typeof options.logoUrl === 'string') {
      try {
        const base = new URL(doc.baseURI);
        const url = new URL(options.logoUrl, base);
        if (['https:', 'http:'].includes(url.protocol) && url.origin === base.origin && !url.username && !url.password) {
          const logo = el('img', 'store-brand-image'); logo.alt = ''; logo.hidden = true; logo.decoding = 'async';
          logo.addEventListener('load', () => { logo.hidden = false; brand.classList.add('has-logo'); });
          logo.addEventListener('error', () => { logo.hidden = true; brand.classList.remove('has-logo'); });
          logo.src = url.href; brand.prepend(logo);
        }
      } catch (_) { /* The original ticket lettering remains available. */ }
    }
    header.append(brand);
    const counter = el('div', 'store-counter');
    const controls = el('form', 'store-controls');
    const label = el('label', 'sr-only', 'Search the video store'); label.htmlFor = 'storeSearch';
    const input = el('input', 'store-search'); input.id = 'storeSearch'; input.type = 'search'; input.maxLength = 120; input.placeholder = 'What are we watching tonight?'; input.autocomplete = 'off';
    const searchButton = button('Search', 'store-search-button'); searchButton.id = 'storeSearchButton'; searchButton.type = 'submit';
    controls.append(label, input, searchButton);
    counter.append(controls);
    global.GmLucky?.mount({ counter, options: () => sorted([...catalog, ...remotePool], true), state, open: openDetail });
    const filters = el('div', 'store-filter-board');
    const aisles = el('nav', 'store-aisles'); aisles.setAttribute('aria-label', 'Video store aisles');
    const aisleButtons = new Map();
    AISLES.forEach(([value, name]) => { const node = button(name, 'store-aisle', () => chooseAisle(value)); node.dataset.storeAisle = value; node.setAttribute('aria-pressed', String(value === aisle)); aisleButtons.set(value, node); aisles.append(node); });
    const eras = el('nav', 'store-year-shelves'); eras.setAttribute('aria-label', 'Choose a year shelf');
    const eraButtons = new Map();
    ERA_SHELVES.forEach(item => {
      const node = button(item.label, 'store-year', () => chooseEra(item.id));
      node.dataset.storeEra = item.id; node.setAttribute('aria-pressed', String(item.id === selectedEra));
      eraButtons.set(item.id, node); eras.append(node);
    });
    filters.append(aisles, eras);
    const shelfInfo = el('div', 'store-floor-header');
    const status = el('p', 'store-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const caseCount = el('span', 'store-case-count'); caseCount.setAttribute('aria-hidden', 'true');
    shelfInfo.append(status, caseCount);
    const room = el('div', 'store-room');
    const stage = el('div', 'store-scene-stage'); stage.setAttribute('aria-label', 'Explore the video store shelves');
    const shelves = el('div', 'store-shelves');
    room.append(stage, shelves);
    const more = button('Browse another shelf', 'store-load-more', () => loadMore());
    const discoverMore = button('Find more films from this era', 'store-discover-more', () => discover());
    const footer = el('div', 'store-footer'); footer.append(more, discoverMore);
    // The room fills the window. Search and aisles sit on it as a shop sign.
    const front = el('div', 'store-front');
    const sign = el('div', 'store-sign');
    // On a phone the search field waits behind this button.
    const finder = el('button', 'store-search-toggle'); finder.type = 'button';
    finder.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
    const openSearch = (open) => {
      sign.classList.toggle('is-searching', open);
      finder.setAttribute('aria-expanded', String(open));
      finder.setAttribute('aria-label', open ? 'Back to the aisles' : 'Search the video store');
      if (open) input.focus();
    };
    openSearch(false);
    finder.addEventListener('click', () => openSearch(!sign.classList.contains('is-searching')));
    sign.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || !sign.classList.contains('is-searching') || !finder.offsetParent) return;
      event.stopPropagation(); openSearch(false); finder.focus();
    });
    sign.append(finder, header, counter, filters);
    front.append(sign, shelfInfo);
    root.append(front, room, footer); container.append(root);

    // Preferences stay on this device, independent of the movie library.
    const walkSettings = { speed: 1, swap: false, invert: false, steady: false };
    const speeds = [0.7, 1, 1.35, 1.7];
    try {
      const saved = JSON.parse(global.localStorage.getItem('gm-store-controls'));
      if (speeds.includes(saved?.speed)) walkSettings.speed = saved.speed;
      for (const key of ['swap', 'invert', 'steady']) walkSettings[key] = saved?.[key] === true;
    } catch (_) { /* Storage may be disabled. */ }
    const sheet = el('dialog', 'store-control-sheet');
    sheet.setAttribute('aria-labelledby', 'storeControlTitle');
    const title = el('h2', '', 'Walking controls'); title.id = 'storeControlTitle';
    const sheetHead = el('header');
    const done = button('Done', '', () => sheet.close());
    sheetHead.append(title, done);
    const directions = el('p');
    const steering = el('div', 'store-control-options');
    const settings = [
      ['speed', 'Look speed', () => Math.round(walkSettings.speed * 100) + '%'],
      ['swap', 'Move stick', () => walkSettings.swap ? 'Right' : 'Left'],
      ['invert', 'Invert vertical look', () => walkSettings.invert ? 'On' : 'Off'],
      ['steady', 'Steady camera', () => walkSettings.steady ? 'On' : 'Off']
    ];
    for (const [key, label, value] of settings) {
      const item = button(label, '', () => {
        walkSettings[key] = key === 'speed' ? speeds[(speeds.indexOf(walkSettings.speed) + 1) % speeds.length] : !walkSettings[key];
        update();
        try { global.localStorage.setItem('gm-store-controls', JSON.stringify(walkSettings)); } catch (_) { /* Session only. */ }
      });
      const state = el('strong');
      const update = () => {
        state.textContent = value();
        if (key === 'invert' || key === 'steady') item.setAttribute('aria-pressed', String(walkSettings[key]));
      };
      item.dataset.control = key;
      item.append(state);
      update(); steering.append(item);
    }
    const places = el('div', 'store-control-places');
    places.setAttribute('role', 'group'); places.setAttribute('aria-label', 'Go to a spot');
    ['Entrance', 'New releases', 'Aisles', 'Counter', 'Outside', 'Opening film'].forEach((name, index) => {
      places.append(button(name, '', () => sheet.close(String(index + 1))));
    });
    sheet.append(sheetHead, directions, places, steering);
    const graphics = global.GosterGraphics?.mount({sheet, title, directions, places, steering, button, el});
    root.append(sheet);
    function configureWalk(source, resume) {
      if (sheet.open || !visible || destroyed) return;
      directions.textContent = source === 'sense'
        ? 'Right Sense · Turn your wrist to look. Hold × to reposition your hand, or tap it to level. Push the stick to walk, all the way to hurry. Press the stick in and tilt up to step right or down to step left. R2 interacts. Hold the grip to zoom. Choose replies with the stick and R2. Circle goes back or pauses. Click the stick for this menu, then point and squeeze R2 to click.'
        : source === 'touch'
        ? 'Push Move past the ring to hurry. Drag the view or Look to turn. Tap Look to level. Tap a case or the lit button to interact. Double-tap empty space to turn around. Pinch or tap Zoom for a closer look.'
        : source === 'pad'
          ? 'Walk and look with the sticks. Hold RT to hurry or LT to zoom. LB and RB change spots or adjust zoom. Click the left stick to turn around or the right to level. A interacts, X toggles sound, Y opens controls and B pauses.'
          : 'Walk with WASD and look with the mouse or arrows. Page Up and Page Down tilt. Shift hurries, E interacts, F levels and Q turns around. Zoom with Z, the wheel or + and −. Use 1–4 for spots, 5 for outside, T to wait outside, 6 for the opening film, / for search, M for sound, H for controls and Esc to pause.';
      sheet.returnValue = '';
      sheet.addEventListener('close', () => resume(Number(sheet.returnValue)), { once: true });
      sheet.showModal(); done.focus();
    }

    const dialog = el('dialog', 'dialog store-detail'); dialog.id = 'storeFilmDialog'; dialog.setAttribute('aria-labelledby', 'storeFilmTitle');
    const close = button('Close', 'store-detail-close', () => closeDetail()); close.setAttribute('aria-label', 'Close film details');
    const layout = el('div', 'store-detail-layout');
    const detailPoster = el('img', 'store-detail-poster'); detailPoster.alt = ''; detailPoster.decoding = 'async';
    const detailSleeve = el('div', 'store-detail-sleeve');
    detailSleeve.append(el('span', 'store-detail-format', 'GOSTBUSTERS · MOVIE NIGHT'), detailPoster);
    const body = el('div', 'store-detail-body');
    const detailTitle = el('h2'); detailTitle.id = 'storeFilmTitle';
    const detailMeta = el('p', 'store-detail-meta');
    const note = el('p', 'store-staff-note');
    const noteText = el('span');
    note.append(el('strong', '', 'Gost'), noteText);
    const detailDescription = el('p', 'store-detail-description');
    const detailCast = el('p', 'store-detail-cast');
    const actions = el('div', 'store-detail-actions');
    const takeHome = button('Take home', 'button primary store-take-home', () => saveSelected());
    const inspo = button('Save for Inspo', 'button secondary store-inspo', () => saveInspo());
    const source = el('a', 'store-source', 'Title source'); source.target = '_blank'; source.rel = 'noopener noreferrer';
    const detailStatus = el('p', 'store-detail-status'); detailStatus.setAttribute('role', 'status'); detailStatus.setAttribute('aria-live', 'polite');
    const receiptCard = el('div', 'store-receipt'); receiptCard.hidden = true;
    const receiptTitle = el('strong', 'store-receipt-title');
    const receiptText = el('span', 'store-receipt-text');
    receiptCard.append(el('span', 'store-receipt-label', 'GOSTBUSTERS · YOUR PICK'), receiptTitle, receiptText, button('Back to the shelves', 'store-receipt-back', () => closeDetail()));
    actions.append(takeHome, inspo); body.append(el('p', 'store-detail-eyebrow', 'READ THE BACK'), detailTitle, detailMeta, note, detailDescription, detailCast, actions, detailStatus, receiptCard, source);
    layout.append(detailSleeve, body); dialog.append(close, layout); doc.body.append(dialog);

    async function json(url, signal) {
      const stored = cache.get(url);
      if (stored && Date.now() - stored.time < 300000) return stored.data;
      const controller = new AbortController();
      const abort = () => controller.abort();
      if (signal) { if (signal.aborted) controller.abort(); else signal.addEventListener('abort', abort, { once: true }); }
      const timeout = setTimeout(abort, 18000);
      try {
        const response = await global.fetch(url, { signal: controller.signal, mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' } });
        if (!response.ok) throw new Error('The catalog is temporarily unavailable. Please try again.');
        const data = await response.json();
        if (!data || typeof data !== 'object') throw new Error('The catalog returned an invalid response.');
        cache.set(url, { time: Date.now(), data });
        if (cache.size > 48) cache.delete(cache.keys().next().value);
        return data;
      } finally { clearTimeout(timeout); if (signal) signal.removeEventListener('abort', abort); }
    }
    async function getManifest(signal) {
      if (!manifest) {
        const value = await json(BASE + '/manifest.json', signal);
        if (!Array.isArray(value.catalogs)) throw new Error('The catalog is unavailable.');
        manifest = value;
      }
      return manifest;
    }
    function metas(data) { return Array.isArray(data.metas) ? data.metas.map(value => normalize(value, 'movie')).filter(movie => eligible(movie)) : []; }
    function setBusy(value, message) { busy = value; root.setAttribute('aria-busy', String(value)); more.disabled = value; discoverMore.disabled = value; if (message !== undefined) status.textContent = message; }
    function beginBrowse(message) { if (browseController) browseController.abort(); browseController = new AbortController(); const version = ++browseVersion; setBusy(true, message); return { version, signal: browseController.signal }; }

    function updateScene() {
      // The room pages independent banks of cases. The accessible grid still
      // creates only the visible shelf buttons, deferring additional images.
      sceneMovies = rows.slice(0, 240).map(movie => Object.assign({}, movie, { poster: poster(movie) }));
      if (!visible || destroyed || sceneFailed) return;
      if (scene) { try { scene.update(sceneMovies, shopFloor()); if (scene.setActive) scene.setActive(true); } catch (_) { sceneFailed = true; stage.hidden = true; root.classList.add('no-room'); } return; }
      if (scenePromise || !global.GosterStoreScene || typeof global.GosterStoreScene.mount !== 'function') return;
      scenePromise = Promise.resolve().then(() => global.GosterStoreScene.mount(stage, {
        movies: sceneMovies, floor: shopFloor(), onSelect: movie => openDetail(movie), getPoster: poster,
        walkSettings, graphics, configureWalk, focusSearch: api.focusSearch
      })).then(value => {
        if (!value || typeof value.update !== 'function') throw new Error('Scene unavailable');
        if (destroyed) { value.destroy(); return; }
        scene = value; scene.update(sceneMovies, shopFloor()); if (scene.setActive) scene.setActive(visible);
      }).catch(() => { if (!destroyed) { sceneFailed = true; stage.hidden = true; root.classList.add('no-room'); } }).finally(() => { scenePromise = null; });
    }

    function render() {
      if (destroyed) return;
      const focusedId = doc.activeElement && shelves.contains(doc.activeElement) ? doc.activeElement.dataset.storeId : null;
      shelves.replaceChildren();
      aisleButtons.forEach((node, value) => node.setAttribute('aria-pressed', String(!searchMode && value === aisle)));
      eraButtons.forEach((node, value) => node.setAttribute('aria-pressed', String(value === selectedEra)));
      root.dataset.era = selectedEra;
      caseCount.textContent = rows.length + (rows.length === 1 ? ' case on this shelf' : ' cases on these shelves');
      const selectedRows = rows.slice(0, shown);
      for (let index = 0; index < selectedRows.length; index += 8) {
        const shelf = el('section', 'store-shelf');
        const heading = searchMode ? 'Your search' : aisle === 'discover' ? 'From the back catalogue' : AISLES.find(item => item[0] === aisle)[1];
        const shelfLabel = el('div', 'store-shelf-heading');
        const range = String(index + 1).padStart(2, '0') + '—' + String(Math.min(index + 8, selectedRows.length)).padStart(2, '0');
        shelfLabel.append(el('h3', 'store-shelf-title', heading), el('span', 'store-shelf-range', range));
        shelf.append(shelfLabel);
        const cases = el('div', 'store-cases');
        selectedRows.slice(index, index + 8).forEach(movie => {
          const card = button('', 'store-case', () => openDetail(movie, card));
          card.dataset.storeId = movie.id; card.setAttribute('aria-label', movie.title + ', ' + movie.year + ', view details');
          const jacket = el('span', 'store-case-jacket');
          const format = el('span', 'store-case-format', 'MOVIE'); format.setAttribute('aria-hidden', 'true');
          const image = el('img', 'store-cover'); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async'; image.referrerPolicy = 'no-referrer';
          const url = poster(movie); if (url) image.src = url;
          image.addEventListener('error', () => {
            if (global.GosterArtwork?.retryCached?.(image, movie)) return;
            image.hidden = true; card.classList.add('store-cover-missing');
          });
          jacket.append(format, image);
          const label = el('span', 'store-case-label');
          label.append(el('span', 'store-case-title', movie.title), el('span', 'store-case-meta', String(movie.year)));
          card.append(jacket, label);
          const entry = state()[movie.id];
          const badge = isHome(movie) ? 'Taken home' : entry && entry.status === 'watched' ? 'Watched' : entry && entry.status === 'possible' ? 'Possibly watched' : '';
          if (badge) jacket.append(el('span', 'store-library-badge', badge));
          cases.append(card);
        });
        shelf.append(cases); shelves.append(shelf);
      }
      if (!selectedRows.length && !busy) shelves.append(el('p', 'store-empty', searchMode ? 'No matching films on this year shelf. Try All years or another title.' : 'This shelf is empty. Try another aisle or find more films from these years.'));
      more.hidden = rows.length <= shown && (searchMode || remoteCursor >= activeYears().length || aisle !== 'discover');
      discoverMore.hidden = searchMode || remoteCursor >= activeYears().length;
      if (focusedId) {
        const replacement = Array.from(shelves.querySelectorAll('.store-case')).find(node => node.dataset.storeId === focusedId);
        if (replacement) replacement.focus({ preventScroll: true });
      }
      updateScene();
    }

    function activeYears() { return YEARS.filter(year => inEra({ type: 'movie', year }, selectedEra)); }
    function eraLabel() { const value = ERA_SHELVES.find(item => item.id === selectedEra); return value.first + '–' + value.last; }
    function chooseEra(value) {
      if (!ERA_SHELVES.some(item => item.id === value) || value === selectedEra) return;
      selectedEra = value; remoteCursor = 0; shown = 24;
      if (browseController) browseController.abort(); ++browseVersion; setBusy(false);
      if (searchMode && input.value.trim()) { search(); return; }
      rows = shelfRows();
      status.textContent = 'Browsing ' + eraLabel() + '. Pick a case that takes you back.';
      render(); if (aisle === 'discover' && !rows.length) discover();
    }
    function chooseAisle(value) {
      aisle = value; searchMode = false; query = ''; input.value = ''; shown = 24;
      if (browseController) browseController.abort(); ++browseVersion; setBusy(false);
      rows = shelfRows();
      status.textContent = value === 'discover' ? 'More films from the same era, ready to take home.' : 'Pick up a case. Read the back. Make it a movie night.';
      render(); if (value === 'discover' && !remotePool.length) discover();
    }

    async function discover() {
      const request = beginBrowse('Checking another shelf from ' + eraLabel() + '…');
      const genre = aisle;
      try {
        const info = await getManifest(request.signal);
        const yearCatalog = info.catalogs.find(value => value.type === 'movie' && value.id === 'year' && supported(value, 'genre'));
        if (!yearCatalog) throw new Error('This catalog does not offer the requested era.');
        const allowedYears = new Set((yearCatalog.genres || ((yearCatalog.extra || []).find(extra => extra.name === 'genre') || {}).options || []).map(String));
        const years = activeYears().slice(remoteCursor, remoteCursor + 2).filter(year => allowedYears.has(String(year)));
        if (!years.length) { status.textContent = 'You have reached the end of this era’s shelves.'; remoteCursor = activeYears().length; return; }
        const results = await Promise.all(years.map(year => json(catalogURL(yearCatalog, { genre: year }), request.signal)));
        if (destroyed || request.version !== browseVersion) return;
        remoteCursor += 2; remotePool = sorted(remotePool.concat(...results.map(metas)), true);
        searchMode = false;
        if (genre === 'for-you') aisle = 'discover';
        rows = shelfRows();
        shown = Math.max(shown, 24);
        status.textContent = rows.length ? 'Real films from the era. Take one home to add it to your library.' : 'No matching films on this shelf. Try the next shelf.';
      } catch (error) {
        if (!destroyed && request.version === browseVersion) status.textContent = error.name === 'AbortError' ? 'The catalog took too long. Try this shelf again.' : text(error.message, 200);
      } finally { if (!destroyed && request.version === browseVersion) { setBusy(false); render(); } }
    }

    async function search() {
      const value = input.value.trim().slice(0, 120);
      if (!value) { chooseAisle('for-you'); return; }
      query = value; searchMode = true; shown = 24;
      const request = beginBrowse('Looking for “' + value + '”…');
      const local = catalog.concat(shop.movies).filter(movie => eligible(movie) && titleKey(movie.title).includes(titleKey(value)));
      rows = sorted(local); render();
      try {
        const info = await getManifest(request.signal);
        const searchCatalog = info.catalogs.find(item => item.type === 'movie' && supported(item, 'search'));
        if (!searchCatalog) throw new Error('Search is temporarily unavailable.');
        const results = await json(catalogURL(searchCatalog, { search: value }), request.signal);
        if (destroyed || request.version !== browseVersion) return;
        rows = sorted(local.concat(metas(results)));
        status.textContent = rows.length + (rows.length === 1 ? ' film' : ' films') + ' from ' + eraLabel() + ' found for “' + value + '”.';
      } catch (error) {
        if (!destroyed && request.version === browseVersion) status.textContent = rows.length ? 'Showing matches from your curated collection. Online search is unavailable right now.' : error.name === 'AbortError' ? 'Search took too long. Please try again.' : text(error.message, 200);
      } finally { if (!destroyed && request.version === browseVersion) { setBusy(false); render(); } }
    }

    function loadMore() { if (shown < rows.length) { shown += 24; render(); } else if (!searchMode) discover(); }
    function paintDetail(movie, message) {
      selected = canonical(movie);
      detailTitle.textContent = selected.title;
      const bits = [selected.year, selected.runtimeMinutes ? selected.runtimeMinutes + ' min' : '', (selected.genres || []).slice(0, 3).join(' · ')].filter(Boolean);
      detailMeta.textContent = bits.join(' · ');
      noteText.textContent = noteFor(selected);
      detailDescription.textContent = selected.description || 'A story summary is not available for this title yet.';
      detailCast.textContent = Array.isArray(selected.cast) && selected.cast.length ? selected.cast.slice(0, 5).join(' · ') : '';
      detailCast.hidden = Boolean(options.showExtras) || !detailCast.textContent;
      delete detailPoster.dataset.kept;
      const image = poster(selected); detailPoster.hidden = !image; if (image) detailPoster.src = image;
      const sourceURL = https(selected.source || selected.descriptionSource); source.hidden = !sourceURL; if (sourceURL) source.href = sourceURL;
      takeHome.textContent = isHome(selected) ? 'In your library' : 'Take home';
      takeHome.disabled = pendingSave || detailLoading || selectionBlocked || isHome(selected) || !eligible(selected) || typeof options.onTakeHome !== 'function';
      inspo.hidden = typeof options.onInspo !== 'function';
      inspo.textContent = isInspo(selected) ? 'Saved for Inspo' : 'Save for Inspo';
      inspo.disabled = pendingSave || detailLoading || selectionBlocked || isInspo(selected) || !eligible(selected);
      detailStatus.textContent = message || (isHome(selected) ? 'Saved for your next movie night.' : 'Adds the title to your library and saves it for later.');
      const savedReceipt = receipt && receipt.key === movieKey(selected);
      receiptCard.hidden = !savedReceipt;
      if (savedReceipt) {
        receiptTitle.textContent = selected.title;
        receiptText.textContent = receipt.kind === 'inspo' ? 'Saved for Inspo. Make it part of your next idea.' : 'Taken home. Saved for your next movie night.';
      }
    }
    async function openDetail(movie, sourceNode) {
      if (destroyed || !eligible(movie)) return;
      if (detailController) detailController.abort(); detailController = new AbortController();
      const version = ++detailVersion; opener = sourceNode || doc.activeElement; pendingSave = false; detailLoading = true; selectionBlocked = false; receipt = null;
      openerStoreId = opener && opener.dataset && opener.dataset.storeId || movie.id;
      openerIndex = Array.from(shelves.querySelectorAll('.store-case')).indexOf(opener);
      paintDetail(movie, 'Checking the title details…');
      if (!dialog.open) { if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', ''); }
      options.showExtras?.(selected, dialog, title => openDetail(title, opener));
      dialog.scrollTop = 0;
      close.focus();
      try {
        let candidate = canonical(movie);
        if (!candidate.imdbId) {
          const info = await getManifest(detailController.signal);
          const searchCatalog = info.catalogs.find(item => item.type === 'movie' && supported(item, 'search'));
          if (searchCatalog) {
            const data = await json(catalogURL(searchCatalog, { search: candidate.title }), detailController.signal);
            const matches = metas(data).filter(item => movieKey(item) === movieKey(candidate));
            if (matches.length === 1) candidate = canonical(matches[0]);
          }
        }
        if (candidate.imdbId) {
          const data = await json(BASE + '/meta/movie/' + candidate.imdbId + '.json', detailController.signal);
          const full = normalize(data.meta, 'movie');
          if (!full || full.imdbId !== candidate.imdbId || !eligible(full)) {
            const error = new Error('This title could not be confirmed within the store’s 1990–2012 collection.');
            error.blockTitle = true; throw error;
          }
          candidate = canonical(Object.assign({}, full, { id: candidate.id }));
        }
        if (!destroyed && version === detailVersion && dialog.open) { detailLoading = false; paintDetail(candidate); }
      } catch (error) {
        if (!destroyed && version === detailVersion && dialog.open) {
          detailLoading = false; selectionBlocked = Boolean(error.blockTitle);
          paintDetail(movie, selectionBlocked ? error.message : error.name === 'AbortError' ? 'Details took too long. The available title information is shown.' : 'The available title information is shown. Extra details are unavailable right now.');
        }
      }
    }
    function closeDetail() {
      if (detailController) detailController.abort(); ++detailVersion;
      if (dialog.open && typeof dialog.close === 'function') dialog.close(); else { dialog.removeAttribute('open'); restoreDetailFocus(); }
    }
    function restoreDetailFocus() {
      if (!visible || destroyed) return;
      const target = returnFocusTarget(opener, selected && selected.id || openerStoreId, openerIndex, shelves.querySelectorAll('.store-case'), input);
      if (target) target.focus({ preventScroll: true });
    }
    async function saveSelected() {
      if (!selected || pendingSave || detailLoading || selectionBlocked || !eligible(selected) || typeof options.onTakeHome !== 'function') return;
      const movie = selected; const version = detailVersion;
      unconfirmed.add(movieKey(movie));
      pendingSave = true; takeHome.disabled = true; inspo.disabled = true; takeHome.textContent = 'Taking home…'; detailStatus.textContent = 'Adding this title to your library…';
      try {
        const result = await options.onTakeHome(Object.assign({}, movie, { poster: poster(movie) || movie.poster, shelf: undefined, stock: undefined }));
        if (!result || result.success !== true || result.saved !== true || !result.entry || typeof result.entry.id !== 'string') throw new Error(result?.message || 'The title was not saved. Please try again.');
        const entry = result.entry;
        setCatalog(catalog.filter(item => item.id !== entry.id).concat(entry));
        unconfirmed.delete(movieKey(movie));
        confirmed.add(entry.id); if (movie.imdbId) confirmed.add(movie.imdbId);
        receipt = { key: movieKey(Object.assign({}, movie, entry)), kind: 'home' };
        if (scene && scene.sale) scene.sale();
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(Object.assign({}, movie, entry), 'In your library. Ready for your next movie night.'); }
        render();
      } catch (error) {
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(movie, text(error.message, 220) || 'The title was not saved. Please try again.'); }
      } finally { if (version === detailVersion) pendingSave = false; }
    }
    async function saveInspo() {
      if (!selected || pendingSave || detailLoading || selectionBlocked || !eligible(selected) || typeof options.onInspo !== 'function') return;
      const movie = selected; const version = detailVersion;
      unconfirmedInspo.add(movieKey(movie)); pendingSave = true;
      takeHome.disabled = true; inspo.disabled = true; inspo.textContent = 'Saving inspiration…'; detailStatus.textContent = 'Adding this title to your inspiration…';
      try {
        const result = await options.onInspo(Object.assign({}, movie, { poster: poster(movie) || movie.poster, shelf: undefined, stock: undefined }));
        if (!result || result.success !== true || result.saved !== true || !result.entry || typeof result.entry.id !== 'string') throw new Error(result?.message || 'The inspiration was not saved. Please try again.');
        const entry = result.entry;
        setCatalog(catalog.filter(item => item.id !== entry.id).concat(entry));
        unconfirmedInspo.delete(movieKey(movie)); confirmedInspo.add(entry.id); if (movie.imdbId) confirmedInspo.add(movie.imdbId);
        receipt = { key: movieKey(Object.assign({}, movie, entry)), kind: 'inspo' };
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(Object.assign({}, movie, entry), 'Saved for Inspo. Add a note or tags in your Inspo collection.'); }
        render();
      } catch (error) {
        if (!destroyed && version === detailVersion && dialog.open) { pendingSave = false; paintDetail(movie, text(error.message, 220) || 'The inspiration was not saved. Please try again.'); }
      } finally { if (version === detailVersion) pendingSave = false; }
    }
    controls.addEventListener('submit', event => { event.preventDefault(); search(); });
    dialog.addEventListener('close', () => { if (detailController) detailController.abort(); ++detailVersion; restoreDetailFocus(); });
    detailPoster.addEventListener('error', () => {
      if (!global.GosterArtwork?.retryCached?.(detailPoster, selected)) detailPoster.hidden = true;
    });

    const api = {
      show(nextCatalog) {
        if (destroyed) return;
        if (Array.isArray(nextCatalog) || nextCatalog && Array.isArray(nextCatalog.movies)) api.refresh(nextCatalog);
        visible = true; root.hidden = false; if (scene && scene.setActive) scene.setActive(true);
        global.requestAnimationFrame ? global.requestAnimationFrame(updateScene) : updateScene();
      },
      hide() { visible = false; root.hidden = true; if (sheet.open) sheet.close(); closeDetail(); if (scene && scene.setActive) scene.setActive(false); },
      refresh(nextCatalog) {
        if (destroyed) return;
        if (nextCatalog) setCatalog(nextCatalog);
        if (!searchMode) rows = shelfRows();
        else rows = sorted(rows);
        render(); if (selected && dialog.open) paintDetail(selected);
      },
      focusSearch() { if (finder.offsetParent) openSearch(true); else input.focus(); },
      destroy() {
        destroyed = true; ++browseVersion; ++detailVersion;
        if (browseController) browseController.abort(); if (detailController) detailController.abort();
        if (scene && scene.destroy) scene.destroy(); closeDetail(); dialog.remove(); root.remove(); instances.delete(container);
      }
    };
    setCatalog(options.catalog); rows = shelfRows(); status.textContent = 'Pick up a case. Read the back. Make it a movie night.'; render(); root.hidden = true;
    instances.set(container, api); return api;
  }

  const publicAPI = { mount };
  global.GosterVideoStore = publicAPI;
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount, normalize, eligible, inEra, returnFocusTarget, runtime, catalogURL, titleKey, ERA, ERA_SHELVES };
})(typeof window !== 'undefined' ? window : globalThis);
