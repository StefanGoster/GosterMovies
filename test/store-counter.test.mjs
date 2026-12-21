import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const hero = require('../dist/store-hero.js');
const { movies } = require('../dist/store-stock.js');

function shift(options = {}) {
  const talk = hero.talk({ films: () => ({}), hour: () => 19, random: () => 0, ...options });
  let node = talk.go('hello');
  return (...answers) => {
    for (const index of answers) {
      const choice = node.ask[index - 1];
      assert.ok(choice, 'Missing answer ' + index + ' to ' + node.text);
      node = talk.go(choice[1]);
    }
    return node;
  };
}

test('the card is earned through the red thread story, never shown on a sales request', () => {
  const direct = hero.talk({ films: () => ({}) });
  assert.ok(!direct.go('card').shop);
  const speak = shift();
  assert.ok(!speak(4, 2, 3).shop);
  assert.ok(!speak(1, 1, 1).shop);
  assert.ok(!speak(3).shop);
  const card = speak(1);
  assert.equal(card.shop, true);
  assert.match(card.text, /GOSTLUM/);
  assert.equal(card.ask.length, 2);
  assert.ok(!speak(1).shop, 'continue watching films without the card on screen');
});

test('a second kind answer unlocks a return visit, separate from the story count', () => {
  let saved;
  const before = ['storm', 'tape'];
  const speak = shift({ told: before, remember: keys => { saved = keys; } });
  assert.equal(speak(4, 2, 1, 1, 1, 1).shop, true);
  assert.deepEqual(before, ['storm', 'tape']);
  assert.ok(saved.includes('red-stitch'));
  assert.equal(shift({ told: saved })(4, 4).shop, true);
  const later = hero.talk({ films: () => ({}), told: saved, remember: keys => { saved = keys; } });
  assert.ok(!later.go('stories').ask.some(([, k]) => k === 'back'));
  later.go('copy');
  assert.ok(later.go('stories').ask.some(([, k]) => k === 'back'));
  assert.equal(shift({ told: saved })(4, 4).shop, true, 'remember new stories without losing the card');
});

test('a hard day can turn into a genre choice or company over tea', () => {
  const first = { title: 'The Matrix', year: 1999 };
  const laugh = { title: 'Clerks', year: 1994 };
  const comfort = { title: 'Good Will Hunting', year: 1997 };
  const films = () => ({ new: [first], comedy: [laugh], drama: [comfort] });
  assert.equal(shift({ films })(2, 4, 1).movie, laugh);
  assert.equal(shift({ films })(2, 4, 2).movie, comfort);
  assert.match(shift({ films })(2, 4, 3, 1, 1, 1).text, /Monday/);
});

test('title-specific pitches favour films that are present and never immediately repeat a choice', () => {
  const list = [{ title: 'A.I. Artificial Intelligence', year: 2001 }, { title: 'The Matrix', year: 1999 }];
  const clerk = hero.talk({ films: () => ({ scifi: list }), random: () => 0 });
  const found = clerk.go('mood:scifi');
  assert.equal(found.movie, list[1]);
  assert.ok(found.text.endsWith(hero.TAKES['The Matrix']));
  let last = found.movie;
  for (let i = 0; i < 10; i++) {
    const next = clerk.go('more:scifi');
    assert.ok(next.text.includes(next.movie.title));
    assert.notEqual(next.movie, last);
    last = next.movie;
  }
  assert.equal(clerk.go('mood:drama').ask.length, 3);
});

test('the developed print changes the next greeting, never the saved stories or card', () => {
  let chapter = '';
  const clerk = hero.talk({
    films: () => ({}), river: () => chapter, hour: () => 19,
    told: ['red-stitch', 'regular', 'tape', 'copy'],
    remember: () => assert.fail('Photographs are not stories or card progress'),
  });
  for (chapter of ['', 'ticket', 'call']) {
    assert.deepEqual(clerk.go('hello').ask, hero.NODES.hello.ask);
    for (const key of Object.keys(hero.PHOTO)) assert.deepEqual(clerk.go(key).ask, hero.NODES.hello.ask);
  }
  chapter = 'print';
  const greeting = clerk.go('hello');
  assert.deepEqual(greeting.ask.map(([, key]) => key), ['mood', 'fresh', 'photo', 'night']);
  const print = clerk.go(greeting.ask[2][1]);
  assert.match(print.text, /thumb/);
  assert.equal(clerk.go(print.ask[3][1]).ask[2][1], 'back');
  assert.equal(clerk.go('night').ask[3][1], 'card');
  assert.equal(clerk.go('card').shop, true);
  assert.equal(shift()().ask[2][1], 'stories', 'no shared menu mutation');
});

test('all photo responses are reachable by conversation and return to the counter or the lot', () => {
  const river = () => 'print';
  const talk = hero.talk({ films: () => ({}), river });
  const pending = [talk.go('hello').ask[2][1]], seen = new Set();
  while (pending.length) {
    const key = pending.pop();
    if (seen.has(key)) continue;
    seen.add(key);
    const node = talk.go(key);
    assert.ok(hero.POSES.includes(node.pose));
    assert.ok(node.ask.length > 0 && node.ask.length <= 4);
    assert.ok(node.ask.some(([, next]) => !Object.hasOwn(hero.PHOTO, next)), key);
    for (const [, next] of node.ask) {
      if (Object.hasOwn(hero.PHOTO, next)) pending.push(next);
      else assert.ok(next === 'pick' || next === 'river:choose' || Object.hasOwn(hero.NODES, next), next);
    }
  }
  assert.deepEqual(seen, new Set(Object.keys(hero.PHOTO)));
  assert.match(shift({ river })(3, 1, 1).text, /your mug/);
  assert.match(shift({ river })(3, 2, 1).text, /kettle/);
  assert.match(shift({ river })(3, 3, 1).text, /clapping/);
  assert.equal(shift({ river })(3, 3, 3).close, true);
});

test('a memory colours the call without deciding it for the player', () => {
  const routes = ['warn', 'stay', 'send', 'leave'];
  for (const [memory, clue] of [['watch', /ticket/], ['stay', /people/], ['reach', /rings/]]) {
    for (const [i, ending] of routes.entries()) {
      const calls = [];
      const speak = shift({ river: () => 'print', memory: () => memory, resolveRiver: value => calls.push(value) });
      const question = speak(3, 3, 4);
      assert.match(question.text, clue);
      assert.deepEqual(question.ask.map(([, key]) => key), routes.map(route => 'river:' + route));
      assert.deepEqual(calls, []);
      const answer = speak(i + 1);
      assert.deepEqual(calls, [ending]);
      assert.equal(answer.text, hero.RIVER[ending].say[0][0]);
      assert.ok(hero.POSES.includes(answer.pose));
      assert.ok(answer.ask.length <= 4);
      const note = speak(1);
      assert.match(note.text, /under the wiper of the Porsche/);
      assert.equal(note.close, true);
      assert.deepEqual(calls, [ending]);
    }
  }
});

test('the whole photo story is playable before a choice, and each mystery resolves just once', () => {
  let chapter = 'print', result = '';
  const calls = [];
  const options = { films: () => ({}), river: () => chapter, ending: () => result,
    resolveRiver: choice => { result = choice; calls.push(choice); }, told: ['red-stitch'] };
  const speak = shift(options);
  const mug = speak(3, 1, 2, 2, 1, 1);
  assert.match(mug.text, /your mug/);
  assert.equal(mug.ask[3][1], 'river:choose');
  const clerk = hero.talk(options);
  clerk.go('hello');
  clerk.go('river:send'); // Not a reply to a question.
  clerk.go('river:choose');
  clerk.go('stories'); // Walked away and opened a different subject.
  clerk.go('river:warn');
  chapter = 'call';
  clerk.go('river:choose');
  clerk.go('river:stay');
  assert.deepEqual(calls, []);
  chapter = 'print';
  clerk.go('river:choose');
  clerk.go('river:stay');
  clerk.go('river:send');
  clerk.go('hello');
  assert.equal(clerk.go('photoSafe').ask[3][1], 'river:receipt');
  assert.equal(shift(options)(3, 3, 4).close, true);
  assert.equal(shift(options)(4, 4).shop, true);
  assert.deepEqual(calls, ['stay']);
  result = ''; // Another print developed before reopening the counter.
  clerk.go('hello');
  assert.equal(clerk.go('photoSafe').ask[3][1], 'river:choose');
  clerk.go('river:choose');
  clerk.go('river:leave');
  assert.deepEqual(calls, ['stay', 'leave']);
});

test('a full take is used for each thought and old title recordings remain compatible', () => {
  const names = new Map();
  for (const [key, node] of Object.entries({ ...hero.NODES, ...hero.PHOTO, ...hero.RIVER })) {
    for (const [text] of node.say) {
      const parts = hero.recordings(text);
      assert.equal(parts.length, 1);
      const [{ name }] = parts;
      assert.match(name, /^h-[0-9a-f]{8}$/);
      assert.notEqual(name, hero.clip(text));
      assert.ok(!names.has(name) || names.get(name) === text, key);
      names.set(name, text);
    }
  }
  for (const movie of movies) {
    const shelf = movie.shelf;
    const node = hero.talk({ films: () => ({ [shelf]: [movie] }) }).go('mood:' + shelf);
    const [title, pitch] = hero.recordings(node.text, movie);
    assert.ok(title.title && title.name === hero.clip(movie.title));
    const lines = hero.TAKES[movie.title] ? [hero.TAKES[movie.title]] : hero.PITCHES[shelf];
    assert.ok(lines.some(text => hero.takeName(text) === pitch.name), movie.title);
  }
});

test('after collection, showing the print again lets the player open the earned film',()=>{
  const movie=movies.find(m=>m.title==='Contact');
  assert.ok(movie);
  const speak=shift({river:()=> 'print',ending:()=> 'send',recommended:()=>movie,
    resolveRiver:()=>assert.fail('must not replay the decision')});
  assert.match(speak(3,2).ask[3][0],/pick again/);
  const offer=speak(4);
  assert.equal(offer.movie,movie);
  assert.match(offer.text,/^Contact/);
  assert.doesNotMatch(offer.text,/Porsche|wiper/);
  assert.equal(offer.ask[0][1],'show');
});
