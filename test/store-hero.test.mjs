import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const hero = createRequire(import.meta.url)('../dist/store-hero.js');
const film = (title, year) => ({ title, year });
const shelves = Object.fromEntries([...Object.keys(hero.MOODS), 'new', 'staff'].map((zone, i) => [zone, [film(zone + ' one', 1994 + i), film(zone + ' two', 1995), film('Too old ' + zone, 1977)]]));

test('every answer leads somewhere, in a pose he has', () => {
  for (const [key, node] of Object.entries(hero.NODES)) {
    for (const [text, pose] of node.say) { assert.ok(text.trim() && hero.POSES.includes(pose), key); }
    if (node.next) assert.ok(hero.NODES[node.next], key);
  }
  const talk = hero.talk({ films: () => shelves, random: () => 0.42 }), seen = new Set(), queue = ['hello'];
  while (queue.length) {
    const key = queue.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    const said = talk.go(key);
    assert.ok(said.text && hero.POSES.includes(said.pose), key);
    assert.ok(said.close || (said.ask.length >= 2 && said.ask.length <= 4), key);
    for (const [label, next] of said.ask || []) { assert.ok(label.trim(), key); if (typeof next === 'string' && next !== 'see') queue.push(next); }
  }
  assert.ok(seen.size > 15);
});

test('he only offers films from the shelf and the era, and not the same one twice in a row', () => {
  const talk = hero.talk({ films: () => shelves });
  let last = '';
  for (let i = 0; i < 12; i++) {
    const { text, movie } = talk.go('mood:horror');
    assert.ok(/^horror (one|two)$/.test(movie.title) && text.includes(movie.title));
    if (i === 1) assert.notEqual(movie.title, last);
    last = movie.title;
  }
  assert.ok(hero.talk({ films: () => ({}) }).go('mood:horror').text, 'An empty shelf still gets an answer');
});

test('letters make the mouth shapes of the film head', () => {
  const [ah, oh, oo, m, f, rest] = ['a', 'o', 'u', 'M', 'v', ' '].map(hero.mouth);
  assert.ok(ah[0] > oh[0] && oh[0] > oo[0] && oo[1] > oh[1]);
  assert.ok(m[0] === 0 && m[3] === 1 && f[4] > 0.5 && rest[0] === 0);
  for (const shape of [...'abcdefghijklmnopqrstuvwxyz .,’0'].map(hero.mouth)) assert.ok(shape.length === 5 && shape.every((v) => v >= 0 && v <= 1));
});
