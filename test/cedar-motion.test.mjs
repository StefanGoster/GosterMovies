import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as THREE from 'three';

const hero = createRequire(import.meta.url)('../dist/store-hero.js');

// Joint-only stand-in. Neither the model nor a browser is required.
function clerk() {
  const group = new THREE.Group(), bones = {};
  function bone(name, parent, x, y, z) {
    const b = new THREE.Bone();
    b.position.set(x, y, z);
    (bones[parent] || group).add(b);
    bones[name] = b;
  }
  bone('hips', '', 0, .905, -.014);
  let root = 'hips';
  for (const name of ['spine', 'spine2', 'spine3', 'chest', 'neck', 'head']) {
    bone(name, root, 0, .11, 0);
    root = name;
  }
  for (const [side, sign] of [['L', 1], ['R', -1]]) {
    bone('thigh' + side, 'hips', .094 * sign, .02, 0);
    bone('shin' + side, 'thigh' + side, .036 * sign, -.4073, .0107);
    bone('foot' + side, 'shin' + side, .0402 * sign, -.3883, .0088);
    for (const name of ['clavicle','arm','fore','hand']) bone(name + side, 'chest', 0, 0, 0);
  }
  const face = { morphTargetDictionary: {} };
  group.userData = { bones, eyes: { blink: {}, gaze: { value: [0, 0] } }, head: face, mouth: face };
  const figure = hero.figure(THREE, group);
  function frame(i, angle, still = false) {
    const viewer = new THREE.Vector3(2 * Math.sin(angle), 1.5, 2 * Math.cos(angle));
    figure.update(i / 60, 1 / 60, { viewer, engaged: true, still });
    return ['L', 'R'].map(side => bones['foot' + side].getWorldPosition(new THREE.Vector3()));
  }
  return { frame, group, bones };
}

test('small glances turn the chest, wider turns transfer weight to the supporting leg', () => {
  const { frame, group, bones } = clerk();
  let last = frame(0, 0);
  for (let i = 1; i < 120; i++) frame(i, .34);
  assert.equal(group.rotation.y, 0);
  assert.ok(bones.chest.rotation.y > .04);
  let peak = 0;
  for (let i = 120; i < 380; i++) {
    const p = frame(i, i < 227 ? 1.35 : -1.35);
    if (i === 126) {
      assert.equal(group.rotation.y, 0);
      assert.ok(bones.spine.rotation.z > .012);
    }
    if (i === 220) assert.ok(group.rotation.y > .6);
    peak = Math.max(peak, p[0].y, p[1].y);
    assert.ok(Math.min(...p.map((v, k) => v.distanceTo(last[k]))) < .001);
    last = p;
  }
  assert.ok(peak > .145 && peak < .159);
  assert.ok(group.rotation.y < -.6);
});

test('reduced motion does not step toward the viewer', () => {
  const { frame, group } = clerk();
  const first = frame(0, 0, true);
  for (let i = 1; i < 120; i++) {
    const feet = frame(i, Math.sin(i / 12) * 1.5, true);
    assert.equal(group.rotation.y, 0);
    assert.ok(feet.every((v, k) => v.distanceTo(first[k]) < 1e-8));
  }
});
