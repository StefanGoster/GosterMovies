import test from 'node:test';
import assert from 'node:assert/strict';
import sense from '../dist/store-sense.js';

function controller() {
  const reader = sense.interpreter();
  let time = 0;
  return (buttons = 0, { yaw = 0, pitch = 0, y = 0, x = 0, dt = 11, talk = false } = {}) =>
    reader.read([yaw, pitch, x, y, buttons], time += dt, talk);
}

test('Sense starts neutral, never repeats Use and ignores a held click across reconnect', () => {
  const read = controller();
  const first = read(8, { y: 1, yaw: -55 });
  assert.equal(first.action, '');
  assert.equal(first.y, 0);
  assert.equal(first.dx, 0);
  read();
  assert.equal(read(8).action, 'select');
  assert.equal(read(8).action, '');
  assert.equal(read(8, { dt: 500 }).action, '');
  read();
  assert.equal(read(2).action, 'back');
  assert.equal(read(2).action, '');
});

test('Sense strafe works without a horizontal axis, ends without a step or opening Controls', () => {
  const read = controller();
  read();
  assert.equal(read(0, { y: 1 }).hurry, true);
  read();
  assert.equal(read(32, { y: -1 }).x, -1);
  assert.equal(read(32, { y: 1 }).y, 0);
  const end = read(0, { y: 1 });
  assert.equal(end.y, 0);
  assert.equal(end.action, '');
  read();
  assert.equal(read(0, { x: .8 }).x, .8);
  read(32);
  assert.equal(read().action, 'controls');
});

test('Sense reports relative calibrated angles. Cross can level or release the wrist', () => {
  const read = controller();
  read(0, { yaw: 179, pitch: -1 });
  const pass = read(0, { yaw: 181, pitch: 4 });
  assert.equal(pass.dx, 2);
  assert.equal(pass.dy, 5);
  read(1);
  assert.equal(read().action, 'level');
  read(1);
  assert.equal(read(1, { dt: 200, yaw: -40 }).dx, 0);
  assert.equal(read(0, { dt: 130, yaw: -42 }).action, '');
  assert.equal(read(0, { yaw: -40 }).dx, 2);
  assert.equal(read(4).zoom, true);
  assert.equal(read().zoom, false);
});

test('Sense conversation chooses a reply with no walking, camera drift or immediate repeat', () => {
  const read = controller();
  read();
  const pick = read(0, { talk: true, y: 1, yaw: 15 });
  assert.deepEqual([pick.y, pick.dx, pick.step], [0, 0, -1]);
  assert.equal(read(0, { talk: true, y: 1 }).step, 0);
  assert.equal(read(8, { talk: true, y: 1 }).action, 'select');
  assert.equal(read(0, { y: 1 }).y, 0);
  read();
  assert.equal(read(0, { y: .8 }).y, .8);
});
