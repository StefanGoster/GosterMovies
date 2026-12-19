/* How Gost looks while he moves: which recorded movement plays in which state,
   where his hands and feet really go, and the board under them. */
(() => {
  'use strict';
  const { clamp, lerp, ease, smooth, wrap } = window.GosterMove, { sin, cos, PI, abs, max, min, floor } = Math;

  // A board: deck with lifted ends, trucks and wheels. Nose along +z.
  function plank(THREE, own) {
    const deck = own(new THREE.BoxGeometry(0.205, 0.013, 0.81, 6, 1, 32)), at = deck.attributes.position;
    for (let i = 0; i < at.count; i++) { let x = at.getX(i), y = at.getY(i), z = at.getZ(i); const end = max(0, abs(z) - 0.285) / 0.12; y += 0.034 * end ** 1.6 + x * x * 0.55; if (abs(z) > 0.305) x *= Math.sqrt(max(0.02, 1 - ((abs(z) - 0.305) / 0.1015) ** 2)); at.setXYZ(i, x, y, z); }
    deck.computeVertexNormals(); const art = document.createElement('canvas'), ctx = art.getContext('2d'); art.width = 256; art.height = 1024; ctx.fillStyle = '#17171a'; ctx.fillRect(0, 0, 256, 1024); ctx.fillStyle = '#ed2136'; ctx.save(); ctx.translate(128, 512); ctx.rotate(-PI / 2); ctx.font = 'italic 900 250px "Arial Black",Arial,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('GOST', 0, 8, 900); ctx.restore(); ctx.strokeStyle = '#f4f1e8'; ctx.lineWidth = 6; ctx.setLineDash([26, 16]); ctx.strokeRect(22, 60, 212, 904);
    const picture = own(new THREE.CanvasTexture(art)); picture.colorSpace = THREE.SRGBColorSpace; const grip = own(new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.98 })), wood = own(new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.7 })), under = own(new THREE.MeshStandardMaterial({ map: picture, roughness: 0.5 })), steel = own(new THREE.MeshStandardMaterial({ color: 0xa9adb2, metalness: 0.8, roughness: 0.35 })), soft = own(new THREE.MeshStandardMaterial({ color: 0xf1ead8, roughness: 0.6 }));
    const board = new THREE.Group(), top = new THREE.Mesh(deck, [wood, wood, grip, under, wood, wood]); top.position.y = 0.099; board.add(top); const bar = own(new THREE.CylinderGeometry(0.009, 0.009, 0.14, 10)), round = own(new THREE.CylinderGeometry(0.027, 0.027, 0.033, 18)), block = own(new THREE.BoxGeometry(0.05, 0.05, 0.07)); board.userData.wheels = [];
    for (const z of [0.215, -0.215]) { const truck = new THREE.Mesh(block, steel), axle = new THREE.Mesh(bar, steel); truck.position.set(0, 0.066, z); axle.rotation.z = PI / 2; axle.position.set(0, 0.04, z); board.add(truck, axle); for (const x of [-0.082, 0.082]) { const wheel = new THREE.Mesh(round, soft); wheel.rotation.z = PI / 2; wheel.position.set(x, 0.027, z); board.add(wheel); board.userData.wheels.push(wheel); } }
    board.traverse((item) => { if (item.isMesh) item.castShadow = true; }); return board;
  }

  function create(THREE, body, see, scene, own) {
    const { group, bones } = body, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), pole = V(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), Y = V(0, 1, 0); scene.add(group); group.rotation.order = 'YXZ'; const board = plank(THREE, own); board.rotation.order = 'YXZ'; scene.add(board);
    const clip = body.clips, long = (name) => max(0.3, clip[name].speed * clip[name].seconds); let cycle = 0, time = 0, tilt = 0, settle = 0, height = 0, pushed = 0, onBack = null;
    const holder = new THREE.Group(); holder.position.set(0, -0.15, -0.1); holder.rotation.set(0.04, Math.PI, -0.3); bones.chest.add(holder);
    function carry(on) { if (on === onBack && board.parent) return; onBack = on; scene.add(board); board.position.set(0, 0, 0); board.visible = !on; }
    const flat = (side, turn, lift = 0) => { const foot = bones['foot' + side]; foot.parent.getWorldQuaternion(Q).invert(); foot.quaternion.copy(Q.multiply(R.setFromEuler(new THREE.Euler(lift, turn, 0, 'YXZ')))); foot.updateWorldMatrix(false, true); };
    const ahead = (turn, x, y, z, to) => to.set(x * cos(turn) + z * sin(turn), y, -x * sin(turn) + z * cos(turn));

    function walk(p, dt, { calm = false, look = [0, 0], effort = 0 } = {}) {
      time += dt; let hips = 1, lift = 0, want = 0, pitch = 0; const s = p.speed, k = p.total ? clamp(p.t / p.total) : 0, at = (n) => time / clip[n].seconds; body.grip(0.32);
      if (p.state === 'ground') {
        settle = max(settle, p.squash || 0); settle = max(0, settle - dt * 3.2); const deep = settle * 0.75;
        if (s < 0.12) { body.pose('idle', [['idle', at('idle'), 1], ['rise', 1 - settle * 0.8, deep]], { fade: 0.22 }, dt); }
        else if (s < 2.9) { const w = clamp((s - 0.4) / 0.8), n = s < 1.25 ? 'stroll' : 'walk'; cycle += s * dt / long(n) * (s < 1 ? 1.25 : 1); body.pose(n, [[n, cycle, max(0.25, w)], ['idle', at('idle'), 1 - max(0.25, w)], ['rise', 1 - settle * 0.8, deep]], { fade: 0.2 }, dt); }
        else { cycle += s * dt / (long('run') * max(1, (s / 4.7) ** 0.55)); body.pose('run', [['run', cycle, 1], ['rise', 1 - settle * 0.8, deep * 0.8]], { fade: 0.18 }, dt); pitch = clamp((s - 4.6) / 2.4) * 0.12; body.grip(0.75); }
        want = -p.lean * 0.8;
      } else if (p.state === 'air' || p.state === 'hurdle' || p.state === 'vault') {
        const over = p.state !== 'air', place = over ? lerp(0.3, 0.62, k) : p.vy > 1.2 ? clamp(0.16 + p.t * 0.6, 0.16, 0.42) : clamp(0.5 - p.vy * 0.018, 0.42, 0.7); body.pose(over ? 'over' : 'air', [['jump', place, 1]], { fade: over ? 0.1 : 0.14, hips: 0 }, dt);
        const free = !over && p.vy < -5 ? clamp((-p.vy - 5) / 6) : 0.25; body.add('armL', 0, 0, 0.5 * free + 0.2); body.add('armR', 0, 0, -0.5 * free - 0.2); if (free > 0.3 && !calm) { body.add('armL', sin(time * 11) * 0.4 * free); body.add('armR', -sin(time * 11) * 0.4 * free); } if (over) { pitch = 0.22; if (p.state === 'vault') want = 0.28; }
      } else if (p.state === 'flip') { body.pose('flip', [['flip', k, 1]], { fade: 0.08, hips: 1 }, dt); lift = 0.15 * sin(k * PI); }
      else if (p.state === 'roll') body.pose('roll', [['roll', 0.15 + 0.85 * k, 1]], { fade: 0.1 }, dt);
      else if (p.state === 'slide') { body.pose('slide', [['slide', clamp(0.1 + p.t * 1.1, 0, 0.5), 1]], { fade: 0.16 }, dt); }
      else if (p.state === 'heavy') body.pose('heavy', [['rise', k * 0.9, 1]], { fade: 0.08 }, dt);
      else if (p.state === 'down') body.pose('down', [['rise', clamp(0.35 - k), 1]], { fade: 0.25 }, dt);
      else if (p.state === 'reach') { body.pose('reach', [['hang', 0.1, 1]], { fade: 0.12, hips: 0 }, dt); lift = 0.1 * k; body.grip(0.7); }
      else if (p.state === 'hang') { const n = p.side > 0 ? 'shimmyL' : p.side < 0 ? 'shimmyR' : 'hang'; body.pose(n, [[n, p.side ? p.step / 0.7 : at('hang') * 0.6, 1]], { fade: 0.2, hips: 0 }, dt); lift = 0.1; body.grip(1); }
      else if (p.state === 'climb') { body.pose('climb', [['climb', clamp(0.12 + k * 0.92), 1]], { fade: 0.14, hips: 0 }, dt); lift = 0.1 * (1 - k); body.grip(1 - k * 0.6); }
      else if (p.state === 'ladder' || p.state === 'zip') { body.pose(p.state, [['hang', p.state === 'zip' ? at('hang') : 0.1, 1]], { fade: 0.18, hips: 0 }, dt); body.grip(1.05); if (p.state === 'zip') { pitch = clamp(p.speed * 0.02, 0, 0.35); body.add('thighL', -0.35 + sin(time * 2.1) * 0.1); body.add('thighR', -0.15 + sin(time * 1.7) * 0.1); } }
      else if (p.state === 'wallrun') { cycle += s * dt / (long('run') * 1.1); body.pose('run', [['run', cycle, 1]], { fade: 0.12 }, dt); want = p.side * 0.46; body.grip(0.5); }
      tilt = ease(tilt, want, 12, dt); height = ease(height, lift, 14, dt); group.position.set(p.x, p.y + height, p.z); group.rotation.set(pitch, p.turn, tilt); if (p.state === 'wallrun' || abs(tilt) > 0.2) { const o = sin(tilt) * 0.5; group.position.x += cos(p.turn) * o; group.position.z -= sin(p.turn) * o; }
      group.updateMatrixWorld(true);

      const edge = p.hang;
      if (edge && ['reach', 'hang', 'climb'].includes(p.state)) {
        const hold = p.state === 'climb' ? 1 - smooth((k - 0.42) / 0.25) : p.state === 'reach' ? smooth(k * 1.4) : 1, sx = cos(p.turn), sz = -sin(p.turn), along = (p.x - edge.x) * sx + (p.z - edge.z) * sz;
        for (const [side, n] of [['L', 1], ['R', -1]]) { const out = n * 0.2 + along + (p.side ? sin(p.step * 9) * 0.07 * (n === p.side ? 1 : -1) : 0); a.set(edge.x + sx * out + edge.nx * 0.035, edge.y - 0.005, edge.z + sz * out + edge.nz * 0.035); if (hold > 0.01) body.reach('arm', side, a, pole.set(sx * n * 0.8 + edge.nx * 0.3, -0.9, sz * n * 0.8 + edge.nz * 0.3).normalize(), hold); }
        if (p.state !== 'climb' && !see.free(p.x - edge.nx * 0.35, p.z - edge.nz * 0.35, p.y + 0.2, p.y + 0.7, 0.1)) for (const [side, n] of [['L', 1], ['R', -1]]) { a.set(p.x + sx * n * 0.13 - edge.nx * 0.16, p.y + height + (n > 0 ? 0.42 : 0.24) + (p.side ? sin(p.step * 9 + n) * 0.06 : 0), p.z + sz * n * 0.13 - edge.nz * 0.16); body.reach('leg', side, a, pole.set(edge.nx + sx * n * 0.4, 0.5, edge.nz + sz * n * 0.4).normalize(), 0.9); flat(side, p.turn, -0.75); }
      }
      if (p.state === 'ladder' && p.ladder) {
        const o = p.ladder, sx = o.c, sz = -o.s, pipe = o.ladder === 'pipe', grip = (off, base) => { const u = (p.y + base + off) / 0.6; return (floor(u) + smooth(clamp((u - floor(u)) * 1.9))) * 0.6 - off; };
        for (const [side, n] of [['L', -1], ['R', 1]]) { const w = pipe ? 0.05 : 0.19; a.set(o.x + sx * n * w + o.s * 0.05, min(o.y1 + 0.2, grip(n > 0 ? 0 : 0.3, 1.5)), o.z + sz * n * w + o.c * 0.05); body.reach('arm', side, a, pole.set(sx * n, -0.8, sz * n).normalize()); a.set(o.x + sx * n * (pipe ? 0.12 : 0.13) + o.s * 0.13, grip(n > 0 ? 0.3 : 0, 0.12) + 0.13, o.z + sz * n * (pipe ? 0.12 : 0.13) + o.c * 0.13); body.reach('leg', side, a, pole.set(o.s + sx * n * 0.5, 0.3, o.c + sz * n * 0.5).normalize()); flat(side, p.turn, pipe ? -0.5 : 0.05); }
      }
      if (p.state === 'zip') for (const [side, n] of [['L', 1], ['R', -1]]) { ahead(p.turn, 0, 0, n * 0.11, a); a.add(b.set(p.x, p.y + 2.13, p.z)); body.reach('arm', side, a, pole.set(cos(p.turn) * n, -0.4, -sin(p.turn) * n).normalize()); }
      if (p.state === 'wallrun' && p.wall) { const side = p.side > 0 ? 'L' : 'R'; a.set(p.x - p.wall.nx * (p.wall.gap - 0.03), p.y + 1.35, p.z - p.wall.nz * (p.wall.gap - 0.03)); a.x += sin(p.turn) * 0.25; a.z += cos(p.turn) * 0.25; body.reach('arm', side, a, pole.set(0, -1, 0), 0.85); }
      if (p.state === 'vault' && edge === null && p.path) { const m = p.path.points[1]; ahead(p.turn, 0.16, 0, 0.05, a); a.add(b.set(m.x, m.y + 0.42, m.z)); body.reach('arm', 'L', a, pole.set(cos(p.turn), 0.2, -sin(p.turn)).normalize(), sin(k * PI) ** 0.6); }
      // Standing still, both feet find the step, curb or slope under them.
      if (p.state === 'ground' && s < 0.25 && settle < 0.1) { const spots = ['L', 'R'].map((side) => { bones['foot' + side].getWorldPosition(a); return see.floor(a.x, a.z, p.y + 0.35, 0).y - p.y; }), low = clamp(min(...spots), -0.32, 0); if (spots.some((y) => abs(y) > 0.015 && abs(y) < 0.33)) { group.position.y += low; group.updateMatrixWorld(true); ['L', 'R'].forEach((side, i) => { bones['foot' + side].getWorldPosition(a); a.y += clamp(spots[i], -0.32, 0.3) - low; ahead(p.turn, side === 'L' ? 0.2 : -0.2, 0.1, 1, pole); body.reach('leg', side, a, pole.normalize()); flat(side, p.turn + (side === 'L' ? 0.15 : -0.15)); }); } }
      if (!['roll', 'flip', 'down'].includes(p.state)) body.face(dt, time, { x: look[0], y: look[1], effort });
    }

    function ride(p, dt, { look = [0, 0] } = {}) {
      time += dt; const air = p.state === 'air', grind = p.state === 'grind', push = p.push > 0 ? 1 - p.push / 0.95 : 1, going = p.push > 0 ? sin(clamp(push * 1.25) * PI) : 0; pushed = ease(pushed, going, 16, dt); const low = 0.13 + p.crouch * 0.2 + (p.squash || 0) * 0.22 + (grind ? 0.12 : 0) + clamp(abs(p.speed) / 14) * 0.1 + abs(p.steer) * 0.03 - pushed * 0.02 - (air ? 0.02 : 0), deck = 0.108;
      if (p.state === 'bail') { board.position.x += sin(p.yaw) * p.speed * 0.6 * dt; board.position.z += cos(p.yaw) * p.speed * 0.6 * dt; board.position.y = see.floor(board.position.x, board.position.z, p.y + 1).y; board.rotation.z = ease(board.rotation.z, PI * 0.9, 5, dt); const k = clamp(p.t / 1.25); body.pose('bail', k < 0.55 ? [['roll', 0.2 + k * 1.4, 1]] : [['rise', (k - 0.55) / 0.5, 1]], { fade: 0.12 }, dt); group.position.set(p.x, p.y, p.z); group.rotation.set(0, p.yaw, 0); group.updateMatrixWorld(true); return; }
      const kind = p.trick, spin = p.spin, flips = kind === 'Kickflip' || kind === '360 flip' ? 1 : kind === 'Heelflip' ? -1 : 0, turns = kind === 'Pop shove-it' ? 1 : kind === '360 flip' ? 2 : 0, loose = air && (flips || turns) && spin < 1 ? sin(spin * PI) : 0;
      board.position.set(p.x, p.y + (air ? 0.02 + loose * 0.1 : 0), p.z); board.rotation.set(p.pitch - (air && !loose ? clamp(p.vy * 0.09, -0.2, 0.5) : 0), p.yaw + (air ? turns * PI * smooth(spin) : 0), -p.roll + flips * PI * 2 * (air ? smooth(spin) : 0)); for (const wheel of board.userData.wheels) wheel.rotation.x += p.speed * dt / 0.027 % 6.283;
      const open = -PI / 2 + pushed * 0.95 + (p.slide ? 0.35 : 0), turn = p.yaw + open; body.pose('ride', [['idle', time / clip.idle.seconds, 1]], { fade: 0.2, hips: 0 }, dt); tilt = ease(tilt, p.steer * 0.26, 8, dt);
      group.position.set(p.x, p.y + deck - low + (air ? loose * 0.18 + 0.03 : 0), p.z); group.rotation.set(0, turn, 0); ahead(p.yaw, 0, 0, 1, a); group.quaternion.premultiply(Q.setFromAxisAngle(a, -tilt)); const wide = 0.25 + clamp(abs(p.speed) / 16) * 0.35 + (air || grind ? 0.55 : 0) + p.crouch * 0.1;
      body.add('spine', 0.1 + low * 0.75 - pushed * 0.05); body.add('spine3', low * 0.4, 0.28 * (1 - pushed)); body.add('armL', -0.12 - pushed * 0.3, 0, wide + sin(time * 2.2) * 0.04); body.add('armR', 0.15 + pushed * 0.5, 0, -wide - sin(time * 2.6) * 0.04); body.add('foreL', -0.35); body.add('foreR', -0.45); body.grip(0.4); group.updateMatrixWorld(true);
      const rise = air ? loose * 0.2 : 0, foot = (side, along, yaw_, extra = 0) => { ahead(p.yaw, side === 'L' ? 0.015 : 0.02, 0, along, a); a.y = p.y + deck + 0.125 + extra + rise + (air ? 0.02 : 0) - Math.sin(p.pitch) * along; a.x += p.x; a.z += p.z; ahead(p.yaw, -1, 0.15, along > 0 ? 0.75 : -0.55, pole); body.reach('leg', side, a, pole.normalize()); flat(side, p.yaw + yaw_, p.pitch * 0.3); };
      foot('L', 0.2, lerp(-1.25, -0.35, pushed));
      if (pushed < 0.04) foot('R', -0.25, -1.5); else { const k = push, sweep = k < 0.25 ? lerp(-0.2, 0.34, smooth(k / 0.25)) : k < 0.58 ? lerp(0.34, -0.52, (k - 0.25) / 0.33) : lerp(-0.52, -0.25, smooth((k - 0.58) / 0.42)), out = -0.23 * pushed, y = k > 0.2 && k < 0.6 ? 0 : deck * (1 - pushed) + 0.1 * (k < 0.2 || k > 0.6 ? pushed : 0); ahead(p.yaw, out, 0, sweep, a); a.x += p.x; a.z += p.z; a.y = p.y + 0.125 + y; ahead(p.yaw, -0.25, 0, 1, pole); body.reach('leg', 'R', a, pole.normalize()); flat('R', p.yaw - 0.3 - (1 - pushed), k > 0.45 && k < 0.7 ? 0.5 : 0); }
      body.face(dt, time, { x: clamp(wrap(p.yaw - turn), -1, 1.05) + look[0] * 0.2, y: 0.05, effort: p.crouch * 0.3 });
    }
    function place(x, y, z, turn) { group.position.set(x, y, z); group.rotation.set(0, turn, 0); }
    // Lying in bed.
    function rest(x, y, z, turn, dt) { time += dt; body.pose('rest', [['idle', time / clip.idle.seconds * 0.5, 1]], { hips: 0 }, dt); group.position.set(x, y, z); group.rotation.set(-PI / 2, turn, 0); group.updateMatrixWorld(true); }
    carry(true); return { group, board, walk, ride, carry, place, rest, holder };
  }
  window.GosterPose = Object.freeze({ create, plank });
})();
