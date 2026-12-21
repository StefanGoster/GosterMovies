import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as THREE from 'three';

// All shop scripts share one browser global. A separate contextified
// global per file can crash V8 during repeated cross-realm geometry builds.
const window = vm.createContext(vm.constants.DONT_CONTEXTIFY);
window.window = window;
for (const name of ['coffee','workshops','dining','tenants']) {
  const path = new URL('../dist/cedar-' + name + '.js', import.meta.url);
  vm.runInContext(readFileSync(path, 'utf8'), window, {filename:name+'.js'});
}

function build(light = false) {
  const scene = new THREE.Scene(), scores = [], cues = [];
  const fixture = {
    own: v => v, THREE, scene, light, materials: {}, riverHour: { value: 14 }, sun: { value: 1 },
    texture(w,h) {
      const map = new THREE.Texture();
      if (w === 480 && h === 640) scores.push(map);
      return map;
    }
  };
  const noop = () => {};
  const shops = window.GosterTenants.build(fixture);
  const hut = window.GosterCoffee.build({ ...fixture, shown: () => ({}), board: noop,
    facing: noop, quad: noop, frame: () => ({ at: (...p) => p, box: noop,
      end: noop, wall: noop, slope: noop, along: [1,0,0], out: [0,0,1] }) });
  const sound = {street: name => cues.push(name), slide: noop, door: noop};
  let time = 0;
  const advance = (x, seconds, still = false, customers = []) => {
    for(let k = 0; k < Math.round(seconds * 50); k++) {
      time += 20;
      shops.update(time, { x, z: 34 }, still, sound, customers);
      hut.update(time, still);
    }
  };
  return { hut, advance, cues, scores, node: name => scene.getObjectByName(name),
    use: (name, still = false) => shops.inspect(name, sound, still) };
}

test('reach controls the dryer and forward lean of the first record, then both settle', () => {
  const {node, advance} = build();
  const start = node('Third dryer start'), sleeve = node('First record sleeve');
  const front = () => sleeve.localToWorld(new THREE.Vector3(0, .304, 0));
  advance(2,.1);
  const first = front(), out = start.position.x;
  const customers = [1,2].map(id => ({id, next: -1, inspectReach: 1}));
  advance(2,.6,false,customers);
  assert.ok(Math.abs(first.z - front().z - .066) < .002);
  assert.ok(Math.abs(front().x - 5.3155) < .002);
  assert.ok(Math.abs(start.position.x - out - .004) < 1e-6);
  advance(2,.8);
  assert.ok(first.distanceTo(front()) < .0001);
  assert.equal(start.position.x,out);
  advance(2,.4,true,customers);
  assert.equal(start.position.x,out);
  assert.ok(first.distanceTo(front()) < .0001);
});

test('arm clears the groove before the pressing lifts, turns over and returns', () => {
  const {node, advance, use} = build(true);
  const record = node('Tower test pressing'), arm = node('Tower tonearm');
  advance(6,.1);
  const start = record.position.y;
  const angle = arm.rotation.y;
  advance(6,2);
  assert.ok(arm.rotation.y < angle);
  use('acetate');
  advance(6,.5);
  assert.equal(record.position.y,start);
  advance(6,.68);
  assert.ok(Math.abs(arm.rotation.y) < .03);
  assert.ok(record.position.y > start + .2);
  advance(6,1.2);
  assert.equal(record.rotation.x, Math.PI);
  assert.equal(record.position.y, start);
  advance(6,44);
  const stop = record.children[0].rotation.z;
  advance(6,2);
  assert.ok(Math.abs(arm.rotation.y) < .03);
  assert.equal(record.children[0].rotation.z, stop);
});

test('ticket, reflected sock, leaderboard and carbon copy react at their own stations', () => {
  const {advance,node,scores,use} = build();
  advance(18,.1);
  const score = scores.find(s => s.repeat.y === .25);
  assert.equal(score.offset.y, .75);
  advance(12,.2);
  advance(18,.1);
  assert.equal(score.offset.y,.5);
  use('arcade');
  advance(18,.1);
  assert.equal(score.offset.y,0);
  const carbon = node('Order 27 carbon');
  use('order27');
  advance(12,.8);
  assert.ok(carbon.rotation.x < .4);
  advance(12,6.5);
  assert.ok(carbon.rotation.x > 1.4);
  const a=node('1999 stub'), b=node('2026 stub');
  advance(0,.1);
  const separation = a.position.distanceTo(b.position);
  use('fold');use('cycle');
  advance(0,1.3);
  assert.ok(a.position.distanceTo(b.position) < separation*.5);
  assert.ok(Math.abs(node('03 red sock').rotation.z) > .01);
  assert.equal(node('Reflected sock').rotation.z,-node('03 red sock').rotation.z);
});

test('two portrait exposures, distinct contact prints and a 4 by 6 inch paper feed', () => {
  const {advance,cues,node,use} = build(true);
  const flash = node('Passport strobe'), first = node('Passport proof 1'), last = node('Passport proof 2');
  advance(-6,.1);use('portrait');
  for (const [duration,expected] of [[.2,true],[.3,false],[.52,true],[.8,false]]) {
    advance(-6,duration);
    assert.equal(flash.visible,expected);
  }
  assert.equal(cues.filter(c=>c==='shutter').length,2);
  advance(-6,.18);
  assert.ok(first.visible && !last.visible);
  advance(-6,.36);
  assert.ok(last.visible);
  assert.notEqual(first.material.map,last.material.map);
  use('portrait',true);advance(-6,.1,true);
  assert.ok(first.visible && last.visible && !flash.visible);
  const print=node('Frame 06 matte'), settings=print.geometry.parameters;
  assert.equal(settings.width,.1524);
  assert.equal(settings.height,.1016);
  const target=print.position.z;
  use('minilab');
  advance(-6,.25);
  assert.ok(print.position.z > target + .16);
  advance(-6,1.28);
  assert.equal(print.position.z,target);
});

test('the dark stream precedes rising crema and the hopper turns only after hours', () => {
  const {advance,hut,node} = build(true);
  advance(14,.1);
  const beans=node('Roasted beans'),grounds=node('Doser level'), start=beans.instanceMatrix.array.slice();
  const cup=node('Left crema'),flow=node('Extraction');
  assert.ok(!cup.visible && !flow.visible);
  hut.ring(10);hut.steam();
  advance(14,.53);
  assert.ok(cup.visible && flow.visible);
  const low=cup.position.y;
  assert.deepEqual(beans.instanceMatrix.array, start);
  assert.ok(!grounds.visible);
  hut.ring(23);
  advance(14,1.35);
  assert.ok(grounds.visible && grounds.scale.y > .02);
  assert.notDeepEqual(beans.instanceMatrix.array,start);
  assert.ok(cup.position.y > low + .01);
  advance(14,2.2);
  assert.ok(cup.visible && !flow.visible);
  assert.ok(Math.abs(cup.position.y - 1.148) < .00001);
});
