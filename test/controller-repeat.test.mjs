import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { createRepeater } = createRequire(import.meta.url)('../dist/tv.js');

test('a held direction repeats after a pause and then steadily', () => {
  const repeater = createRepeater();
  const moves = [];
  for (let now = 1000; now <= 1600; now += 20) if (repeater.next('down', now)) moves.push(now - 1000);
  assert.deepEqual(moves, [0, 280, 400, 520]);
});

test('a page stall during a short press does not count as holding', () => {
  const repeater = createRepeater();
  assert.equal(repeater.next('down', 1000), true);
  assert.equal(repeater.next('down', 2100), false);
  assert.equal(repeater.next(null, 2116), false);
  assert.equal(repeater.next('down', 2500), true);
  // Still held after the stall, the direction carries on.
  assert.equal(repeater.next('down', 3600), false);
  assert.equal(repeater.next('down', 3700), false);
  assert.equal(repeater.next('down', 3730), true);
});
