// The Long Signal without any graphics: the world, the ways to move and the story.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const Land = require('../dist/valley-land.js'), Move = require('../dist/valley-move.js'), Story = require('../dist/valley-story.js');
const land = Land.build(), see = Move.senses(land), STEP = 1 / 60;

function walk(at, script) {
  const seen = new Set(), heard = [], walker = Move.walker(land, (name) => heard.push(name));
  walker.reset(...at, 0);
  for (const [seconds, input] of script) for (let i = 0; i < seconds * 60; i++) {
    walker.step({ x: 0, y: 0, yaw: 0, run: false, crouch: false, ...input, jump: (i === 0 || input.again) && Boolean(input.jump), jumpHeld: Boolean(input.jump), crouchHit: i === 0 && Boolean(input.crouch) }, STEP);
    seen.add(walker.p.state);
  }
  return { p: walker.p, seen, heard, walker };
}

test('the world is whole, and every place, relay and tape can be stood at', () => {
  assert.ok(land.draw.every((d) => Number.isFinite(d.x + d.y + d.z + d.w + d.h + d.d + (d.turn || 0))));
  assert.equal(land.tapes.length, 15);
  assert.equal(land.relays.length, 3);
  for (const place of Object.values(Land.PLACES)) assert.ok(land.ground(place.x, place.z) > 0, place.name);
  for (const tape of land.tapes) assert.ok(tape.y - see.floor(tape.x, tape.z, tape.y + 0.6).y < 1.6, tape.title);
  for (const r of land.relays) {
    const x = r.x + Math.sin(r.turn) * 0.45, z = r.z + Math.cos(r.turn) * 0.45;
    assert.ok(Math.abs(see.floor(x, z, r.y + 0.4).y - r.y) < 0.6 && see.free(x, z, r.y + 0.4, r.y + 1.7), r.name);
  }
});

test('every ladder goes from its foot to its top', () => {
  const ladders = land.solids.list.filter((o) => o.ladder);
  assert.ok(ladders.length > 10);
  for (const o of ladders) {
    const walker = Move.walker(land, () => {}), yaw = Math.atan2(-o.s, -o.c);
    walker.reset(o.x + o.s * 0.4, o.y0 + 0.2, o.z + o.c * 0.4, 0);
    let i = 0;
    for (; i < 1500 && !(walker.p.state === 'ground' && walker.p.y > o.y1 - 1); i++) walker.step({ x: 0, y: 1, yaw, run: false }, STEP);
    assert.ok(i < 1500, `${o.ladder} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
  }
});

test('every cable carries a rider to somewhere solid', () => {
  for (const { a, b } of land.cables) {
    // From the floor below its upper end, just behind the edge.
    const walker = Move.walker(land, () => {}), long = Math.hypot(b.x - a.x, b.z - a.z), x = a.x - (b.x - a.x) / long * 0.6, z = a.z - (b.z - a.z) / long * 0.6;
    walker.reset(x, see.floor(x, z, a.y - 1).y, z, 0);
    for (let k = 0; k < 20; k++) walker.step({ x: 0, y: 0, yaw: 0 }, STEP);
    assert.ok(walker.ride(), 'the cable can be taken');
    let i = 0;
    do walker.step({ x: 0, y: 0, yaw: 0 }, STEP); while (walker.p.state === 'zip' && ++i < 1800);
    for (let k = 0; k < 120; k++) walker.step({ x: 0, y: 0, yaw: 0 }, STEP);
    assert.ok(i < 1800 && ['ground', 'hang'].includes(walker.p.state) && Math.hypot(walker.p.x - b.x, walker.p.z - b.z) < 8, `${walker.p.state} ${walker.p.x.toFixed(1)}, ${walker.p.z.toFixed(1)}`);
  }
});

test('parkour: a wall run, a climb, a gap between roofs and a slide', () => {
  const side = walk([-25, 5.2, 342], [[0.9, { y: 1, yaw: Math.PI / 2, run: true }], [1.4, { y: 1, yaw: Math.PI / 2 + 0.22, run: true, jump: true }]]);
  assert.ok(side.seen.has('wallrun'));
  const front = walk([7, 5.2, 331], [[0.5, {}], [6, { y: 1, yaw: Math.PI / 2, jump: true, again: true }]]);
  assert.ok(front.heard.includes('grab') || front.seen.has('hang') || front.seen.has('climb'));
  assert.ok(front.p.y > 8, 'the roof of the store');
  const gap = walk([-17, 12.4, 337], [[0.2, {}], [1.2, { y: 1, yaw: 0, run: true }], [2, { y: 1, yaw: 0, run: true, jump: true }]]);
  assert.ok(gap.seen.has('air') && gap.p.y > 8, 'landed on the next roof');
  assert.ok(walk([0, 5, 360], [[1, { y: 1, run: true }], [0.5, { y: 1, run: true, crouch: true }]]).seen.has('slide'));
  assert.ok(walk([-40, 0.4, -150], [[6, { y: 1, run: true }]]).heard.includes('splash'));
});

function drive(kind, road, from, to, pace) {
  const line = land.roads[road].line, it = Move[kind](land, () => {}), way = Math.sign(to - from);
  it.reset(line[from].x, line[from].y, line[from].z, Math.atan2(line[from].tx * way, line[from].tz * way));
  let i = from, time = 0, wide = 0;
  for (; i !== to && time < 200; time += STEP) {
    const p = it.p, reach = kind === 'car' ? 6 + Math.abs(p.speed) * 0.45 : 4 + p.speed * 0.35;
    while (i !== to && Math.hypot(line[i].x - p.x, line[i].z - p.z) < reach) i += way;
    const off = Move.wrap(Math.atan2(line[i].x - p.x, line[i].z - p.z) - p.yaw), aim = pace / (1 + Math.abs(off) * 3);
    it.step({ x: Move.clamp(-off * 2.4, -1, 1), y: p.speed < aim ? 1 : p.speed > aim + 3 ? -1 : 0, gas: p.speed < aim ? 1 : 0, brake: p.speed > aim + 2 ? 0.7 : 0 }, STEP);
    wide = Math.max(wide, land.onRoad(p.x, p.z)?.d ?? 99);
  }
  return { time, wide };
}
test('the Porsche climbs the ridge and the board comes down it', () => {
  const up = drive('car', 1, 2, 385, 16), down = drive('board', 1, 385, 4, 11);
  assert.ok(up.time < 120 && up.wide < 6, JSON.stringify(up));
  assert.ok(down.time < 160 && down.wide < 8, JSON.stringify(down));
});

test('the story hangs together, and a save survives nonsense', () => {
  assert.ok(Story.STEPS.length > 8);
  for (const step of Story.STEPS) {
    assert.ok(Story.CHAPTERS[step.ch], step.id);
    for (const id of step.start || []) assert.ok(Story.LINES[id], id);
  }
  for (const [id, [who, text]] of Object.entries(Story.LINES)) assert.ok(Story.WHO[who] && text, id);
  for (const run of Story.RUNS) {
    assert.ok(run.times.every((t, i) => !i || t > run.times[i - 1]));
    assert.deepEqual(run.times.map((t) => Story.medal(run, t)), ['gold', 'silver', 'bronze']);
    assert.equal(Story.medal(run, run.times[2] + 1), '');
  }
  for (const text of ['', 'null', '{', '{"v":9}', '[]']) assert.deepEqual(Story.restore(text), Story.begin());
  const back = Story.restore(JSON.stringify({ ...Story.begin(), step: 4, tapes: [1, 1, 3, 99, 'x'], best: { nothing: 5 } }));
  assert.equal(back.step, 4);
  assert.deepEqual(back.tapes, [1, 3]);
  assert.deepEqual(back.best, {});
});
