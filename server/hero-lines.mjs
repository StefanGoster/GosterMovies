// Cues and sources for short conversations. Only these authored lines are
// eligible for a pre-rendered local voice take.
import {moveLines} from './hero-moves.mjs';
const stories=[
  ['change','quote','“Nothing is so painful to the human mind as a great and sudden change.” Mary Shelley. What if the next shot stays completely still while the sound changes?',
    'Mary Shelley · Frankenstein','https://www.gutenberg.org/files/84/84-h/84-h.htm','creative_technology'],
  ['six','fact','Saturn has a six-sided jet stream around its north pole. Imagine a camera slowly rising through that storm until the shape finally makes sense.',
    'NASA · Saturn','https://science.nasa.gov/saturn/facts/','science_engineering'],
  ['simplify','quote','“Simplify, simplify.” Thoreau wrote that twice. I’d try muting one layer of a scene and see what suddenly has room to breathe.',
    'Henry David Thoreau · Walden','https://www.gutenberg.org/files/205/205-h/205-h.htm','creative_technology'],
  ['ocean','fact','Sunlight can reach about a kilometre underwater in the right conditions. That whole stretch between the bright water and the dark has a name. The twilight zone.',
    'NOAA · Light in the ocean','https://oceanservice.noaa.gov/facts/light_travel.html','science_engineering'],
  ['rain','fact','When rain hits a porous surface, tiny bubbles can pop and throw a mist into the air. That detail would look wild in a close-up of wet concrete.',
    'MIT · Rainfall research','https://news.mit.edu/2015/rainfall-can-release-aerosols-0114','creative_technology'],
  ['hamlet','quote','“The readiness is all.” That’s Hamlet. I keep thinking about the half second before a skater jumps, when the knees tell you what’s about to happen.',
    'William Shakespeare · Hamlet, Act V','https://www.gutenberg.org/files/100/100-h/100-h.htm','media_and_game_dev'],
  ['venus','fact','Venus goes around the Sun faster than it spins once. Imagine celebrating a birthday before you finish a single turn.',
    'NASA · Venus','https://science.nasa.gov/venus/facts/','science_engineering']
];
const ideas=[
  ['espresso','fish','I just caught a coffee bean. Dinner is on me.'],
  ['hazard','fish','If I pull a second cup out of this one, we’ve got a business.'],
  ['skater','skate','I’ve got one good kickflip in me. Keep an eye on the back foot.'],
  ['ride','skate','Hear me out. A whole chase sequence from the height of a skateboard wheel.'],
  ['chair','seat','I’m sitting on the only camera that could get a decent picture of me.'],
  ['jump','hop','How many takes before this stops being a stunt and starts being my commute?'],
  ['under','push','I’ll do the push-ups. You can count the ones that actually look convincing.'],
  ['bridge','seat','Tiny experiment. Play the same shot twice, and change only the sound before the cut. I bet the second one feels like a memory.'],
  ['night','stand','What if a city lost power one building at a time, and every dark window became a frame of animation?'],
  ['reflection','seat','There’s a whole other film hiding in a window reflection. Who would you put in the seat behind us?'],
  ['letter','stand','A train ticket with tomorrow’s date is pretty normal. One stamped yesterday in a city you’ve never been to is a story.'],
  ['beat','push','Got a shot you can’t fix? Try watching the first and last frame side by side. Sometimes the problem is where you start.'],
  ['lens','seat','I wonder how long we could sell the whole journey with just the light moving across this table.'],
  ['dive','fish','I saw something move in the coffee. Either the fish are biting or I’ve had enough.'],
  ['short','stand','What if you had to explain your favorite movie with one object from the last scene?'],
  ['timer','stand','Pick the problem that’s been stealing five minutes every day. What would happen if we gave it ten minutes right now?'],
  ['model','seat','I’ve got a theory. The fastest way to make something miniature look huge is to put the camera where a person’s eyes would be.'],
  ['later','hop','I’m going to try something. If anyone asks, this is rehearsal.'],
  ['bench','stand','If the train stopped right here and the doors opened for sixty seconds, what would you grab?'],
  ['shadow','seat','Watch the shadow of the cup. That tiny shift in light does a lot of the acting for us.']
];
export const cues=Object.freeze([
  ...moveLines,
  ...stories.map(([id,kind,text,source,url,topic])=>({id,kind,text,source,url,topic,pose:'seat'})),
  ...ideas.map(([id,pose,text])=>({id,pose,text,kind:'thought',topic:['skate','hop'].includes(pose)?'media_and_game_dev':'creative_technology'}))
].map(item=>Object.freeze(item)));
