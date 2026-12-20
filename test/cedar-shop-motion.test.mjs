import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

const window = {};
for (const part of ['dining', 'workshops', 'tenants', 'coffee']) {
  const source = readFileSync(new URL('../dist/cedar-' + part + '.js', import.meta.url), 'utf8');
  vm.runInNewContext(source, { window });
}

const empty = () => {};
const fixtures = {
  THREE, own: value => value, texture: () => new THREE.Texture(),
  materials: {}, riverHour: { value: 13 }, sun: { value: 1 }
};

test('the top delivery lid opens, holds the message and closes at its original hinge', () => {
  const scene = new THREE.Scene();
  const shops = window.GosterTenants.build({ ...fixtures, scene, light: true });
  const lid = scene.getObjectByName('Delivery box lid');
  const origin = lid.position.clone();
  const guest = { x: 18.1, z: 42.53 };
  const advance = (ticks, still = false) => {
    for (let n = 0; n < ticks; n++) shops.update(ms += 50, guest, still);
    return lid.rotation.x;
  };
  let ms = 0;
  assert.ok(shops.allows(guest.x, guest.z));
  assert.equal(advance(1), 0);
  assert.match(shops.inspect('piebox', null, false)[1], /Knock twice/);
  const halfway = advance(5);
  assert.ok(halfway > .25 && halfway < Math.PI / 2);
  assert.ok(advance(8) > Math.PI / 2);
  const note = lid.children.at(-1);
  assert.ok(note.getWorldDirection(new THREE.Vector3()).z < -.9, 'inside faces the player');
  assert.equal(advance(110), 0);
  assert.ok(lid.position.equals(origin));
  shops.inspect('piebox', null, true);
  assert.ok(advance(1, true) > Math.PI / 2);
  assert.equal(advance(110, true), 0);
});

test('the wash turns with the sock, drops within the drum and leaves the number readable', () => {
  const scene = new THREE.Scene();
  const shops = window.GosterTenants.build({ ...fixtures, scene, light: false });
  const load = scene.getObjectByName('03 laundry').geometry.getAttribute('position');
  const sock = scene.getObjectByName('03 red sock');
  const customer = { x: -.15, z: 37.3 };
  const start = load.array.slice();
  shops.update(0, customer, false);
  shops.inspect('cycle', null, false);
  let high = -Infinity, peak = 0;
  for (let i = 1; i <= 240; i++) {
    shops.update(i * 1000 / 60, customer, false);
    for (let n = 0; n < load.count; n++) {
      const x = load.getX(n), y = load.getY(n);
      peak = Math.max(peak, x * x + y * y);
      high = Math.max(high, y);
    }
  }
  assert.ok(peak < .236 ** 2, 'nothing penetrates the metal cylinder');
  assert.ok(high > .18, 'the load reaches the upper part of the basket');
  assert.ok(Math.abs(sock.rotation.z + 6 * Math.PI) < 1e-5);
  assert.deepEqual(load.array, start, 'the load settles at the bottom');
  shops.inspect('cycle', null, true);
  shops.update(4050, customer, true);
  assert.deepEqual(load.array, start);
  assert.ok(Math.abs(sock.rotation.z + 6 * Math.PI) < 1e-5);
});

test('the espresso bell springs back, pressure releases and the interior route evaporates', () => {
  const scene = new THREE.Scene();
  const shop = window.GosterCoffee.build({
    ...fixtures, scene, quad: empty, facing: empty, board: empty, shown: () => ({}),
    frame: () => ({
      at: (...p) => p, along: [1, 0, 0], out: [0, 0, 1],
      wall: empty, end: empty, box: empty, slope: empty
    })
  });
  const bell = scene.getObjectByName('Hatch bell plunger');
  const hand = scene.getObjectByName('Left pressure needle');
  const map = scene.getObjectByName('Map to pump 03');
  const back = scene.getObjectByName('Outer condensation');
  const home = bell.position.y, idle = hand.rotation.z;
  shop.update(0, false);
  shop.ring();
  shop.steam();
  shop.update(60, false);
  assert.ok(home - bell.position.y > .015);
  for (let i = 120; i <= 900; i += 60) shop.update(i, false);
  assert.ok(Math.abs(hand.rotation.z) < .2);
  assert.ok(Math.abs(bell.position.y - home) < 1e-5);
  assert.ok(map.visible && back.visible);
  assert.equal(map.material.side, THREE.FrontSide);
  assert.equal(back.material.side, THREE.BackSide);
  assert.notEqual(map.material.map, back.material.map);
  for (let i = 960; i <= 22500; i += 60) shop.update(i, false);
  assert.equal(hand.rotation.z, idle);
  assert.ok(!map.visible && !back.visible);
  shop.ring();
  shop.update(22560, true);
  assert.equal(bell.position.y, home);
});

test('each checkout tape reconciles its sale, cash and change with the amount on the till', () => {
  for (const [i, price] of [[0, 299], [1, 329], [2, 1199], [4, 795], [5, 99]]) {
    const strings = [];
    const print = (w, h, draw) => {
      draw({
        fillRect: empty, fillText: text => strings.push(text),
        createLinearGradient: () => ({ addColorStop: empty })
      });
      return { userData: {} };
    };
    window.GosterDining.till({ box: empty, face: empty, quad: empty, materials: {}, print, i }, 0, 0, 0);
    const cents = s => Math.round(Number(s.trim().split(/\s+/).at(-1)) * 100);
    const cash = strings.findIndex(s => /^CASH\s/.test(s));
    assert.ok(strings.includes('911 RIVER RD'));
    assert.ok(strings.includes((price / 100).toFixed(2)));
    assert.equal(cents(strings[cash - 1]), price);
    assert.equal(cents(strings[cash]) - cents(strings[cash + 1]), price);
  }
});
