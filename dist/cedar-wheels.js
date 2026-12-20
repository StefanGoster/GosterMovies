// Wheels in both local Volvo 240 meshes share a material with trim.
// Keep its original tyre, rim, hub, UVs and tread as a single moving piece.
(() => {
  'use strict';

  // Metres in the GLB. The hubs are concentric at this height even where
  // simplification has moved individual tread vertices a few millimetres.
  const radius = .31522, front = 1.43372, rear = -1.18324;
  const wheelbase = front - rear;
  const axles = [
    [front, -.68098, 438, 1845], [front, .67678, 438, 1825],
    [rear, -.68098, 427, 1796], [rear, .67678, 432, 1759],
  ];

  function fit({ THREE, model, own }) {
    const trim = model?.children.find(node => node.isMesh && node.material.name === 'parts');
    const source = trim?.geometry;
    const position = source?.attributes.position, faces = source?.index?.array;
    // A different model should keep its wheels, even if it cannot animate.
    const near = position?.count === 13601 && faces?.length === 14854 * 3;
    if (!near && (position?.count !== 3321 || faces?.length !== 3234 * 3)) return () => {};
    const pieces = axles.map(() => []), fixed = [];
    const belongs = new Int8Array(position.count).fill(-1);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      if (Math.abs(z) < .56 || Math.abs(z) > .8) continue;
      const wheel = (x > 0 ? 0 : 2) + (z > 0 ? 1 : 0);
      if (Math.hypot(x - axles[wheel][0], y - radius) < .323) belongs[i] = wheel;
    }
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i], b = faces[i + 1], c = faces[i + 2], which = belongs[a];
      if (which !== belongs[b] || which !== belongs[c]) return () => {};
      (pieces[which] || fixed).push(a, b, c);
    }
    if (pieces.some((indices, i) => indices.length !== axles[i][near ? 3 : 2] * 3)) return () => {};

    // Only the index buffers are new. The moving clone can reuse the immutable
    // vertex attributes without moving any vertices on parked or mirrored cars.
    function subset(indices) {
      const geometry = own(new THREE.BufferGeometry());
      for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
      geometry.setIndex(indices);
      return geometry;
    }
    trim.geometry = subset(fixed);
    // The GLB is open on the inboard faces. Turning exposes the tread and
    // space behind the stamped hub. Back the existing rubber from inside.
    const core = own(new THREE.CylinderGeometry(.306, .306, .152, near ? 40 : 20));
    const rubber = own(new THREE.MeshStandardMaterial({ color: '#141517', roughness: .94 }));
    const wheels = axles.map(([x, z], i) => {
      const pivot = new THREE.Group();
      pivot.name = 'VolvoWheel' + i;
      pivot.position.set(x, radius, z);
      const tyre = new THREE.Mesh(subset(pieces[i]), trim.material);
      tyre.position.copy(pivot.position).negate();
      tyre.castShadow = trim.castShadow;
      tyre.receiveShadow = trim.receiveShadow;
      const fill = new THREE.Mesh(core, rubber);
      fill.rotation.x = Math.PI / 2;
      pivot.add(tyre, fill);
      model.add(pivot);
      return { pivot, z, front: x === front, length: 0 };
    });
    // The static display cars have a dark underbody behind their open arches.
    const liner=own(new THREE.BoxGeometry(.89,.53,1.02));
    const hollow=own(new THREE.MeshBasicMaterial({color:'#070809'}));
    for(const x of [front,rear]){
      const well=new THREE.Mesh(liner,hollow);
      well.position.set(x,.516,0);
      model.add(well);
    }

    // The route measures distance at the rear axle centre. Integrate the
    // different inner and outer paths and steer each front wheel tangent to
    // its own turning circle. Reversing naturally unwinds the roll.
    let previous, mirror;
    const driver=window.GosterMotors?.fitDriver(model);
    function update(distance, steer = 0, route = 0, live = false) {
      driver?.(route,mirror,live);
      const delta = distance - (previous ?? 0);
      const tangent = Math.tan(Math.max(-.55, Math.min(.55, steer)));
      for (const wheel of wheels) {
        const side = 1 + wheel.z * tangent / wheelbase;
        wheel.length += delta * (wheel.front ? Math.hypot(side, tangent) : side);
        const yaw = wheel.front ? Math.atan2(tangent, side) : 0;
        wheel.pivot.rotation.set(0, yaw, -wheel.length / radius, 'YXZ');
        wheel.mirror?.quaternion.copy(wheel.pivot.quaternion);
      }
      previous = distance;
    }
    update.mirror = reflected => {
      for (const wheel of wheels) wheel.mirror = reflected?.getObjectByName(wheel.pivot.name);
      if(driver&&reflected) mirror={driver:reflected.getObjectByName('Driver at wheel'),hinge:reflected.getObjectByName('Left front hinge')};
    };
    return update;
  }
  window.GosterAxles = Object.freeze({ fit });
})();
