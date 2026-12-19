/* The Long Signal: what happens, who says it, and what there is to do after.
   Words and places only. The game reads them, the voices are made from them,
   and the tests walk through them. Every person here is invented. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.GosterStory = make(); })(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';
  const WHO = { gost: 'Gost', walt: 'Walt, channel 4', alder: 'Mrs. Alder', tape: 'The tape', anchor: 'Dana Frost' };
  const LINES = {
    // Tomorrow's News
    'open-1': ['gost', 'So. Somebody dropped tomorrow’s news in my returns slot.'],
    'open-2': ['walt', 'Gost, you there? It’s Walt. Every channel in the valley just went to snow. All except one.'],
    'open-3': ['gost', 'Let me guess. The news.'],
    'open-4': ['walt', 'The news. And there is nobody at the station, kid. I can see it from here. It’s dark.'],
    'open-5': ['walt', 'First relay is on the old water tower, behind the fire house. Get some height. The roofs are the quick way.'],
    'roof-1': ['gost', 'Eleven years I’ve worked here. First time on the roof. Officially.'],
    'roof-2': ['walt', 'I can see you up there. Don’t look at me. Look at your feet.'],
    'tower-1': ['gost', 'Okay. Relay one is back on.'],
    'tower-2': ['tape', 'Good evening. Tonight, at nine fourteen, a man in a hood climbed the Alder Pass water tower.'],
    'tower-3': ['gost', 'Walt. What time is it?'],
    'tower-4': ['walt', 'Nine fourteen.'],
    'tower-5': ['gost', 'I was afraid you’d say that.'],
    'tower-6': ['tape', 'At nine thirty-two, he will leave Main Street in a red Porsche.'],
    // The Drive
    'car-1': ['gost', 'I could just walk. Prove it wrong.'],
    'car-2': ['walt', 'You could. It’s raining.'],
    'car-3': ['gost', 'Fine. Porsche it is.'],
    'drive-1': ['walt', 'There’s a cabin on the north shore. Mine, once. Look for the log book on the table.'],
    'drive-2': ['walt', 'I wrote it down, every time this happened.'],
    'drive-3': ['gost', 'Every time?'],
    'drive-4': ['walt', 'Just drive, kid.'],
    'book-1': ['gost', 'Nineteen eighty-seven. Ninety-four. Two thousand and one. Same storm. Same tape. Same night.'],
    'book-2': ['gost', 'And the last page isn’t Walt’s. That’s my handwriting.'],
    'book-3': ['gost', 'It says, get some sleep. The mill opens at dawn.'],
    // Sawdust
    'dawn-1': ['gost', 'Morning. Fog. And no coffee anywhere on this lake.'],
    'dawn-2': ['walt', 'Second relay is on the crane at the mill. West shore. Car, board or feet, your pick.'],
    'mill-1': ['gost', 'Nobody has cut a log here in ten years. So who left the lights on?'],
    'crane-1': ['walt', 'Music’s back! Oh, I know this one.'],
    'crane-2': ['tape', 'Good morning. The man in the hood has reached the mill. He is about to look down.'],
    'crane-3': ['gost', 'I was not going to look down.'],
    'crane-4': ['walt', 'There’s a cable from there to the barn roof. I’m not telling you to ride it.'],
    'crane-5': ['gost', 'You’re kind of telling me to ride it.'],
    'zip-1': ['gost', 'Again. I want to go again.'],
    'zip-2': ['alder', 'Hello? This is Mrs. Alder, on channel four. Is this the young man with the video store?'],
    'zip-3': ['alder', 'The wind took my whole collection, dear. Fifteen tapes. If you see one on a roof, it’s mine.'],
    // The Ridge
    'ridge-1': ['walt', 'Last one’s up on the ridge. Highest thing in the valley, and there’s a storm sitting on it. Naturally.'],
    'ridge-2': ['gost', 'If the news says I fall off this thing, I don’t want to know.'],
    'mast-1': ['gost', 'That’s the mast. That is a lot of mast.'],
    'last-1': ['gost', 'Walt, there’s a microphone up here. And a tape machine. It’s already recording.'],
    'last-2': ['walt', 'Then say something. That’s how it stops. Somebody has to read the news.'],
    'last-3': ['gost', 'Good evening. Tonight, at nine fourteen, a man in a hood climbed the Alder Pass water tower.'],
    'last-4': ['gost', 'Oh. That’s my voice. It was me the whole time.'],
    'last-5': ['walt', 'Took me three storms to work that out. You did it in one.'],
    // Be Kind, Rewind
    'home-1': ['gost', 'So this goes back in the slot. Yesterday.'],
    'home-2': ['walt', 'And be quick about it. After that the signal stays gone for good.'],
    'slot-1': ['gost', 'Be kind. Rewind.'],
    'slot-2': ['tape', 'And that was the news. Good night, Alder Pass.'],
    'slot-3': ['gost', 'Good night.'],
    'free-1': ['walt', 'Valley’s yours, kid. The roofs are dry, and Mrs. Alder still wants her tapes.'],
    // Along the way
    'wet-1': ['gost', 'I can’t swim. Nobody ever asks.'], 'wet-2': ['gost', 'Cold. Cold, cold, cold.'],
    'crash-1': ['gost', 'That’ll buff out.'], 'crash-2': ['gost', 'Sorry! Sorry.'],
    'fall-1': ['gost', 'Ow. Still got it.'], 'bail-1': ['gost', 'Nobody saw that.'], 'trick-1': ['gost', 'Please, did anybody see that?'],
    'wall-1': ['gost', 'Parkour.'], 'sleep-1': ['gost', 'Five more minutes.'],
    'tape-1': ['gost', 'Mrs. Alder, I’ve got one of yours.'], 'tape-2': ['alder', 'Oh, that one’s very good. Don’t tell me how it ends.'], 'tape-3': ['gost', 'Another one. These were due back in ninety-six.'],
    'tape-4': ['alder', 'You’re a treasure, dear. Mind the edge.'], 'tape-all': ['alder', 'All fifteen! Your late fees are waived, dear. Or mine are. I forget how it works.'],
    'gold-1': ['walt', 'Gold. Don’t let it go to your head.'], 'race-1': ['walt', 'Clock’s running, kid.'],
    // On the shop television
    'news-1': ['anchor', 'Good evening. I’m Dana Frost, and this is tomorrow’s news, tonight.'],
    'news-2': ['anchor', 'At nine fifteen this evening, every signal in Alder Pass went dark. Television. Telephones. All of it.'],
    'news-3': ['anchor', 'Three relays can bring it back. One on the water tower. One on the mill crane. And one on the ridge, in the storm.'],
    'news-4': ['anchor', 'The man who fixed them works in a video store. Witnesses describe a hood, a skateboard, and a red Porsche.'],
    'news-5': ['anchor', 'He was watching this bulletin at the time. He looked a little worried.'],
    'news-6': ['anchor', 'We asked him how he did it. He said the roofs are the quick'],
  };
  const CHAPTERS = ['Tomorrow’s News', 'The Drive', 'Sawdust', 'The Ridge', 'Be Kind, Rewind'];
  // need: near (stand there), use (press the button there), relay, car (get
  // in), zip (ride a cable), sleep, drop. at is x, z and a height when the
  // place is not the highest thing there. start is said first, then after.
  const STEPS = [
    { id: 'roof', ch: 0, mood: 'rain', goal: 'Get up on the GOSTBUSTERS roof', hint: 'Run at a wall and jump. Pipes, ledges and awnings all work.', need: 'near', at: [21, 340], high: true, r: 9, start: ['open-1', 'open-2', 'open-3', 'open-4', 'open-5'], after: ['roof-1', 'roof-2'] },
    { id: 'tower', ch: 0, goal: 'Switch on the water tower relay', hint: 'Cross the roofs to the fire house. Hold sprint to clear the gaps.', need: 'relay', relay: 0, start: [], after: ['tower-1', 'tower-2', 'tower-3', 'tower-4', 'tower-5', 'tower-6'] },
    { id: 'car', ch: 1, goal: 'Get down to the Porsche', hint: 'There is a cable on the tower platform.', need: 'car', start: ['car-1', 'car-2', 'car-3'], after: [] },
    { id: 'cabin', ch: 1, mood: 'dusk', goal: 'Drive around the lake to the cabin', need: 'near', at: [-52, -211], r: 15, start: ['drive-1', 'drive-2', 'drive-3', 'drive-4'], after: [] },
    { id: 'book', ch: 1, goal: 'Read the log book on the table', prompt: 'Read the log book', need: 'use', at: [-52.2, -223.7, 3.55], r: 1.9, start: [], after: ['book-1', 'book-2', 'book-3'] },
    { id: 'sleep', ch: 1, goal: 'Get some sleep', prompt: 'Sleep', need: 'sleep', at: [-54.2, -222.8, 3.55], r: 2.1, start: [], after: [] },
    { id: 'mill', ch: 2, mood: 'morning', goal: 'Get to Alder Mill on the west shore', hint: 'You have your board with you. Drop it anywhere.', need: 'near', at: [-340, 60], r: 34, start: ['dawn-1', 'dawn-2'], after: ['mill-1'] },
    { id: 'crane', ch: 2, goal: 'Climb the crane and switch on the relay', need: 'relay', relay: 1, start: [], after: ['crane-1', 'crane-2', 'crane-3', 'crane-4', 'crane-5'] },
    { id: 'zip', ch: 2, goal: 'Ride the cable to the barn', need: 'zip', start: [], after: ['zip-1', 'zip-2', 'zip-3'] },
    { id: 'ridge', ch: 3, mood: 'storm', goal: 'Get up the ridge road to the mast', hint: 'The road leaves the lake on the east side.', need: 'near', at: [424, -376], r: 24, start: ['ridge-1', 'ridge-2'], after: ['mast-1'] },
    { id: 'mast', ch: 3, goal: 'Climb the mast and switch on the last relay', need: 'relay', relay: 2, start: [], after: ['last-1', 'last-2', 'last-3', 'last-4', 'last-5'] },
    { id: 'slot', ch: 4, mood: 'night', goal: 'Put the tape back in the returns slot', prompt: 'Drop the tape', need: 'drop', at: [10.2, 344, 5.2], r: 2.6, clock: 420, start: ['home-1', 'home-2'], after: ['slot-1', 'slot-2', 'slot-3'] },
  ];
  // Timed runs, open after the story. Seconds for gold, silver and bronze.
  const RUNS = [
    { id: 'roofs', name: 'Over the rooftops', how: 'foot', from: [-12.2, 326.5, 5.2, 0], gates: [['roof', -17, 337], ['roof', -18, 354], ['roof', -20, 390], ['roof', -16, 418]], times: [75, 110, 170] },
    { id: 'hill', name: 'Ridge to lake', how: 'board', road: 'ridge', back: true, gates: [0.8, 0.6, 0.4, 0.2, 0.02], times: [105, 125, 160] },
    { id: 'lap', name: 'Around the lake', how: 'car', road: 'ring', gates: [0.2, 0.4, 0.6, 0.8, 0.995], times: [78, 95, 125] },
  ];
  const medal = (run, seconds) => ['gold', 'silver', 'bronze'][run.times.findIndex((t) => seconds <= t)] || '';

  // Where a player is in the story. It only ever moves forward.
  function begin() { return { v: 1, step: 0, tapes: [], best: {}, mood: 'rain', played: 0, done: false }; }
  function restore(text) {
    const fresh = begin(); let old; try { old = JSON.parse(text); } catch { return fresh; } if (!old || old.v !== 1) return fresh;
    const step = Math.round(Number(old.step)); if (step >= 0 && step <= STEPS.length) fresh.step = step; fresh.done = fresh.step === STEPS.length;
    if (Array.isArray(old.tapes)) fresh.tapes = [...new Set(old.tapes)].filter((i) => Number.isInteger(i) && i >= 0 && i < 15); for (const run of RUNS) if (old.best?.[run.id] > 0) fresh.best[run.id] = Number(old.best[run.id]);
    if (typeof old.mood === 'string') fresh.mood = old.mood; if (old.played > 0) fresh.played = Number(old.played); return fresh;
  }
  // Has this step happened? at is the player: x, y, z, how he travels, and what
  // he just did.
  function met(step, at, spot) {
    if (!step) return false; const here = spot && Math.hypot(at.x - spot.x, at.z - spot.z) < step.r && Math.abs(at.y - spot.y) < (step.need === 'near' && !step.high ? 30 : 2.4);
    if (step.need === 'near') return Boolean(here); if (step.need === 'car') return at.mode === 'car'; if (step.need === 'zip') return at.did === 'zip'; if (step.need === 'relay') return at.did === 'relay' + step.relay;
    return Boolean(here && at.did === 'use');
  }
  return Object.freeze({ WHO, LINES, CHAPTERS, STEPS, RUNS, medal, begin, restore, met });
});
