/* Loose rental cases and the checkout computer for GOSTBUSTERS. Every tape that
   is not on a shelf gets a printed sleeve from one drawn sheet, and all of them
   are one mesh. The titles are films from the store's own stock. */
(() => {
  'use strict';

  // Eight columns by four rows. A cell holds the front and, beside it, the spine.
  const COLUMNS = 8, ROWS = 4, FRONT = 0.8;
  const W = 0.108, H = 0.192, D = 0.028;
  const TITLES = ['Twister', 'Speed', 'Heat', 'Jumanji', 'Fargo', 'Seven', 'Signs', 'Gladiator', 'The Matrix', 'Scream', 'Casino', 'The Game', 'Contact', 'Ronin', 'Memento', 'Insomnia',
    'Titanic', 'Armageddon', 'The Mummy', 'Men in Black', 'Clueless', 'The Ring', 'Cast Away', 'Dark City', 'Face/Off', 'Space Jam', 'Outbreak', 'Con Air', 'The Rock', 'Zodiac', 'Blow', 'Spy Game'];
  const INKS = [['#1c4aa8', '#0b2465', '#f5c322'], ['#f5c322', '#d99a10', '#12306b'], ['#a51f24', '#4d0a10', '#fff0d0'], ['#15171c', '#2b2f3a', '#f5c322'], ['#f1ead8', '#cfc4a8', '#a51f24'], ['#1c6f5a', '#08352c', '#ffe9b5'], ['#55307f', '#25113f', '#ffd24d'], ['#d9631c', '#7c2c08', '#fff4dd']];

  function cover(ctx, i, x, y, w, h, dice) {
    const random = dice(900 + i), [top, low, ink] = INKS[(i * 5 + (i >> 3)) % INKS.length], title = TITLES[i % TITLES.length].toUpperCase();
    const front = w * FRONT, spine = w - front, shade = ctx.createLinearGradient(0, y, 0, y + h);
    shade.addColorStop(0, top); shade.addColorStop(1, low);
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = shade; ctx.fillRect(x, y, w, h);
    // One simple picture per sleeve: a sun, a skyline, rays, hills or a road.
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, front, h); ctx.clip();
    ctx.translate(x + front / 2, y + h * 0.42);
    ctx.globalAlpha = 0.55; ctx.fillStyle = ink;
    const kind = i % 5;
    if (kind === 0) { ctx.beginPath(); ctx.arc(0, 0, front * 0.3, 0, 7); ctx.fill(); ctx.fillStyle = low; for (let k = 0; k < 5; k++) ctx.fillRect(-front / 2, front * (0.02 + k * 0.06), front, front * 0.018); }
    if (kind === 1) for (let k = 0; k < 11; k++) { const tall = h * (0.08 + random() * 0.22); ctx.fillRect(-front / 2 + k * front / 11, h * 0.14 - tall, front / 11 - 1.5, tall + h * 0.1); }
    if (kind === 2) for (let k = 0; k < 14; k++) { ctx.rotate(Math.PI / 7); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(h, -h * 0.05); ctx.lineTo(h, h * 0.05); ctx.fill(); }
    if (kind === 3) for (let k = 0; k < 3; k++) { ctx.globalAlpha = 0.22 + k * 0.16; ctx.beginPath(); ctx.moveTo(-front / 2, h * 0.2); for (let s = 0; s <= 8; s++) ctx.lineTo(-front / 2 + s * front / 8, h * (-0.1 + k * 0.08) - random() * h * 0.1); ctx.lineTo(front / 2, h * 0.2); ctx.fill(); }
    if (kind === 4) { ctx.beginPath(); ctx.moveTo(-front * 0.4, h * 0.2); ctx.lineTo(-front * 0.03, -h * 0.12); ctx.lineTo(front * 0.03, -h * 0.12); ctx.lineTo(front * 0.4, h * 0.2); ctx.fill(); ctx.beginPath(); ctx.arc(front * 0.2, -h * 0.17, front * 0.09, 0, 7); ctx.fill(); }
    ctx.restore();
    // The store's own band, the title, the genre dot and the rental label.
    const logo = window.GosterStoreLogo;
    ctx.fillStyle = '#12306b'; ctx.fillRect(x, y, front, h * 0.13);
    ctx.fillStyle = '#f5c322'; ctx.fillRect(x, y + h * 0.13, front, h * 0.012);
    if (logo?.paint) logo.paint(ctx, x + front / 2, y + h * 0.066, front * 0.82, { flat: true });
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink;
    const words = title.split(' '), lines = words.length > 2 ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : title.length > 9 ? words : [title];
    lines.forEach((line, k) => {
      let px = h * 0.12;
      ctx.font = '900 ' + px + 'px "Arial Narrow",Arial';
      px = Math.min(px, px * front * 0.88 / ctx.measureText(line).width);
      ctx.font = '900 ' + px + 'px "Arial Narrow",Arial';
      ctx.fillText(line, x + front / 2, y + h * (0.7 + k * 0.1));
    });
    ctx.fillStyle = '#f6f1e2'; ctx.fillRect(x + front * 0.07, y + h * 0.89, front * 0.52, h * 0.075);
    ctx.fillStyle = '#26354b'; for (let k = 0; k < 18; k++) ctx.fillRect(x + front * (0.1 + k * 0.025), y + h * 0.9, front * (random() > 0.5 ? 0.014 : 0.007), h * 0.04);
    ctx.fillStyle = INKS[(i * 3 + 2) % INKS.length][0]; ctx.beginPath(); ctx.arc(x + front * 0.84, y + h * 0.925, front * 0.075, 0, 7); ctx.fill();
    // The spine: title along it and a label at the foot.
    ctx.fillStyle = '#00000042'; ctx.fillRect(x + front, y, spine * 0.07, h); ctx.fillRect(x + w - spine * 0.07, y, spine * 0.07, h);
    ctx.fillStyle = '#12306b'; ctx.fillRect(x + front, y, spine, h * 0.09);
    ctx.fillStyle = '#f5c322'; ctx.fillRect(x + front, y + h * 0.09, spine, h * 0.012);
    ctx.save();
    ctx.translate(x + front + spine / 2, y + h * 0.44); ctx.rotate(Math.PI / 2);
    let px = spine * 0.62;
    ctx.font = '900 ' + px + 'px "Arial Narrow",Arial'; px = Math.min(px, px * h * 0.6 / ctx.measureText(title).width);
    ctx.font = '900 ' + px + 'px "Arial Narrow",Arial'; ctx.fillStyle = ink; ctx.fillText(title, 0, 0);
    ctx.restore();
    ctx.fillStyle = '#f6f1e2'; ctx.fillRect(x + front + spine * 0.1, y + h * 0.84, spine * 0.8, h * 0.11);
    ctx.fillStyle = '#a51f24'; ctx.font = '900 ' + spine * 0.42 + 'px Arial'; ctx.fillText(String.fromCharCode(65 + (i * 7) % 26), x + front + spine / 2, y + h * 0.898);
    // Rubbed corners and a soft shine, as on a sleeve that has been out a hundred times.
    const gloss = ctx.createLinearGradient(x, y, x + front, y + h);
    gloss.addColorStop(0, '#ffffff2e'); gloss.addColorStop(0.35, '#ffffff00'); gloss.addColorStop(1, '#00000030');
    ctx.fillStyle = gloss; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#efe7d466'; ctx.lineWidth = Math.max(1, w * 0.008); ctx.strokeRect(x + 0.5, y + 0.5, front - 1, h - 1);
    ctx.restore();
  }

  // A pile that grows while the room is built and becomes one mesh at the end.
  function pile({ THREE, scene, own, texture, material, dice, light }) {
    const spots = [], random = dice(4021);
    const add = (x, y, z, { turn = 0, lean = 0, flat = false, sleeve = Math.floor(random() * COLUMNS * ROWS) } = {}) => spots.push([x, y, z, turn, lean, flat, sleeve]);
    const finish = () => {
      if (!spots.length) return;
      const size = light ? 1024 : 2048;
      const map = texture(size, size, (ctx, w, h) => { for (let i = 0; i < COLUMNS * ROWS; i++) cover(ctx, i, (i % COLUMNS) * (w / COLUMNS), Math.floor(i / COLUMNS) * (h / ROWS), w / COLUMNS, h / ROWS, dice); });
      const unit = new THREE.BoxGeometry(W, H, D), base = unit.getAttribute('position'), normals = unit.getAttribute('normal'), order = unit.getIndex();
      const count = base.count, positions = new Float32Array(spots.length * count * 3), facing = new Float32Array(spots.length * count * 3), uvs = new Float32Array(spots.length * count * 2), index = new Uint32Array(spots.length * order.count);
      const spot = new THREE.Object3D(), v = new THREE.Vector3(), n = new THREE.Matrix3();
      spot.rotation.order = 'YXZ';
      spots.forEach(([x, y, z, turn, lean, flat, sleeve], s) => {
        spot.position.set(x, y, z); spot.rotation.set(flat ? -Math.PI / 2 : 0, turn, lean); spot.updateMatrix(); n.getNormalMatrix(spot.matrix);
        const left = (sleeve % COLUMNS) / COLUMNS, top = 1 - Math.floor(sleeve / COLUMNS) / ROWS, wide = 1 / COLUMNS, tall = 1 / ROWS;
        for (let i = 0; i < count; i++) {
          const at = s * count + i, bx = base.getX(i), by = base.getY(i), bz = base.getZ(i), nx = normals.getX(i), nz = normals.getZ(i), ny = normals.getY(i);
          v.set(bx, by, bz).applyMatrix4(spot.matrix).toArray(positions, at * 3);
          v.set(nx, ny, nz).applyMatrix3(n).normalize().toArray(facing, at * 3);
          // Front and back carry the cover, both long edges the spine, the ends its plain colour.
          let u = nx ? FRONT + (bz * nx < 0 ? 1 : 0) * (1 - FRONT) : ((nz < 0 ? -bx : bx) / W + 0.5) * FRONT, t = by / H + 0.5;
          if (ny) { u = FRONT * (0.02 + 0.02 * (bx / W + 0.5)); t = 0.5; }
          uvs[at * 2] = left + (0.004 + u * 0.992) * wide; uvs[at * 2 + 1] = top - tall + (0.004 + t * 0.992) * tall;
        }
        for (let i = 0; i < order.count; i++) index[s * order.count + i] = order.getX(i) + s * count;
      });
      unit.dispose();
      const geometry = own(new THREE.BufferGeometry());
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(facing, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geometry.setIndex(new THREE.BufferAttribute(index, 1));
      const mesh = new THREE.Mesh(geometry, material('#ffffff', 0.34, { map, envMapIntensity: 0.7 }));
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    };
    return { add, finish, W, H, D };
  }

  // A rounded plate with an optional window cut into it.
  function plate(THREE, w, h, r, hole) {
    const round = (path, width, height, radius) => {
      const x = -width / 2, y = -height / 2;
      path.moveTo(x + radius, y); path.lineTo(x + width - radius, y); path.quadraticCurveTo(x + width, y, x + width, y + radius);
      path.lineTo(x + width, y + height - radius); path.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
      path.lineTo(x + radius, y + height); path.quadraticCurveTo(x, y + height, x, y + height - radius); path.lineTo(x, y + radius); path.quadraticCurveTo(x, y, x + radius, y);
      return path;
    };
    const shape = round(new THREE.Shape(), w, h, r);
    if (hole) shape.holes.push(round(new THREE.Path(), hole[0], hole[1], hole[2]));
    return shape;
  }

  // The beige computer at the checkout: a moulded monitor with a curved tube,
  // its swivel foot, the case under it and a keyboard with lettered keys.
  function computer({ THREE, scene, own, texture, aged, screen, x, y, z, turn }) {
    const group = new THREE.Group();
    group.position.set(x, y, z); group.rotation.y = turn;
    const shell = aged('#ccc2a6', 0.62, {}, { fine: 0.05, broad: 0.22, scuff: 0.12, scale: 5 }), dark = aged('#b3a98d', 0.66, {}, { fine: 0.05, broad: 0.2, scuff: 0.12, scale: 5 }), inside = own(new THREE.MeshStandardMaterial({ color: '#161817', roughness: 0.5 }));
    const put = (geometry, mat, px = 0, py = 0, pz = 0, rx = 0) => { const mesh = new THREE.Mesh(own(geometry), mat); mesh.position.set(px, py, pz); mesh.rotation.x = rx; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
    const bevel = (depth, size = 0.008) => ({ depth, bevelEnabled: true, bevelThickness: size, bevelSize: size, bevelSegments: 3, curveSegments: 6 });
    const slab = (w, h, d, r, mat, px, py, pz, rx) => put(new THREE.ExtrudeGeometry(plate(THREE, w - 0.012, h - 0.012, r), bevel(d - 0.012, 0.006)).translate(0, 0, -d / 2 + 0.006), mat, px, py, pz, rx);
    // Case, with a drive slot, a button and a lamp.
    slab(0.62, 0.11, 0.5, 0.012, shell, 0, 0.056, 0);
    group.scale.setScalar(0.86);
    slab(0.15, 0.028, 0.01, 0.004, dark, 0.17, 0.066, 0.25); slab(0.12, 0.006, 0.012, 0.002, inside, 0.17, 0.066, 0.252);
    slab(0.03, 0.02, 0.014, 0.004, dark, -0.25, 0.06, 0.25);
    const lamp = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#7dff8c').multiplyScalar(1.6) }));
    slab(0.014, 0.007, 0.014, 0.002, lamp, -0.21, 0.06, 0.25);
    // Foot and monitor.
    put(new THREE.CylinderGeometry(0.1, 0.135, 0.045, 28), dark, 0, 0.134, -0.01);
    const tube = new THREE.Group();
    tube.position.set(0, 0.405, 0); tube.rotation.x = -0.05; group.add(tube);
    const hang = (mesh) => { group.remove(mesh); tube.add(mesh); return mesh; };
    hang(put(new THREE.ExtrudeGeometry(plate(THREE, 0.6, 0.48, 0.03, [0.476, 0.356, 0.028]), bevel(0.12, 0.012)).translate(0, 0, 0.1), shell));
    // A slanted inner edge down to the glass.
    const rim = new THREE.CylinderGeometry(0.34, 0.318, 0.04, 4, 1, true).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1, 0.75, 1);
    hang(put(rim, inside, 0, 0, 0.205)).material.side = THREE.DoubleSide;
    const glass = new THREE.PlaneGeometry(0.474, 0.354, 20, 16), at = glass.getAttribute('position');
    for (let i = 0; i < at.count; i++) at.setZ(i, 0.017 * (1 - (at.getX(i) / 0.3) ** 2 - (at.getY(i) / 0.24) ** 2));
    glass.computeVertexNormals();
    hang(put(glass, own(new THREE.MeshPhysicalMaterial({ color: '#0a0d0c', roughness: 0.09, envMapIntensity: 1.1, emissive: '#ffffff', emissiveMap: screen, emissiveIntensity: 1.05 })), 0, 0, 0.19));
    // The back narrows behind the tube, with vents on top.
    const back = new THREE.CylinderGeometry(0.4, 0.245, 0.34, 4, 1).rotateY(Math.PI / 4).rotateX(Math.PI / 2).scale(1.04, 0.8, 1).toNonIndexed();
    back.computeVertexNormals();
    hang(put(back, shell, 0, 0, -0.07));
    for (let i = 0; i < 9; i++) hang(slab(0.26, 0.004, 0.008, 0.001, inside, 0, 0.216 - i * 0.0075, 0.03 - i * 0.022, 0)).rotation.x = -0.32;
    hang(slab(0.05, 0.012, 0.008, 0.004, dark, 0.2, -0.212, 0.232)); hang(slab(0.012, 0.005, 0.01, 0.001, lamp, 0.155, -0.212, 0.233));
    const badge = texture(256, 48, (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#4c4a42'; ctx.font = '700 30px Arial'; ctx.textBaseline = 'middle'; ctx.fillText('GOSTBUSTERS', 4, h / 2, w - 8); });
    hang(put(new THREE.PlaneGeometry(0.1, 0.018), own(new THREE.MeshStandardMaterial({ map: badge, transparent: true, roughness: 0.6 })), -0.215, -0.212, 0.2335)).castShadow = false;
    // Keyboard.
    const deck = new THREE.Group();
    deck.position.set(0, 0.018, 0.41); deck.rotation.x = 0.07; group.add(deck);
    const lay = (mesh) => { group.remove(mesh); deck.add(mesh); return mesh; };
    lay(put(new THREE.ExtrudeGeometry(plate(THREE, 0.56, 0.18, 0.012), bevel(0.014, 0.005)).rotateX(-Math.PI / 2), shell));
    const rows = ['ESC F1 F2 F3 F4 F5 F6 F7 F8 F9 F10', '1 2 3 4 5 6 7 8 9 0 -', 'Q W E R T Y U I O P [', 'A S D F G H J K L ; ↵', 'Z X C V B N M , . / ⇧'], keys = [];
    rows.forEach((row, r) => row.split(' ').forEach((key, k) => keys.push([key, -0.252 + k * 0.0365 + (r > 1 ? (r - 1) * 0.006 : 0), -0.066 + r * 0.0285, 0.033])));
    keys.push(['', -0.06, 0.0765, 0.2]);
    for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) keys.push([['NUM', '/', '*', '7', '8', '9', '4', '5', '6', '1', '2', '3', '0', '.', '↵'][r * 3 + k], 0.172 + k * 0.0365, -0.066 + r * 0.0285, 0.033]);
    const printed = texture(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#ded6be'; ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#3a3a36';
      keys.forEach(([key], i) => { const x0 = (i % 12) * w / 12, y0 = Math.floor(i / 12) * h / 6; ctx.font = '700 ' + (key.length > 1 ? 24 : 38) + 'px Arial'; ctx.fillText(key, x0 + w / 24, y0 + h / 13); });
    });
    const cap = new THREE.BoxGeometry(1, 1, 1), cp = cap.getAttribute('position'), uv = cap.getAttribute('uv'), nn = cap.getAttribute('normal'), P = [], N = [], U = [], I = [];
    keys.forEach(([, kx, kz, wide], i) => {
      const first = P.length / 3;
      for (let j = 0; j < cp.count; j++) {
        const top = cp.getY(j) > 0, shrink = top ? 0.8 : 1;
        P.push(kx + cp.getX(j) * (wide - (top ? 0.0055 : 0)), (top ? 0.0105 : 0), kz + cp.getZ(j) * 0.026 * shrink);
        N.push(nn.getX(j), nn.getY(j), nn.getZ(j));
        const face = nn.getY(j) > 0;
        U.push(((i % 12) + (face ? 0.04 + uv.getX(j) * 0.92 : 0.02)) / 12, 1 - (Math.floor(i / 12) + (face ? 0.96 - uv.getY(j) * 0.92 : 0.98)) / 6);
      }
      const order = cap.getIndex();
      for (let j = 0; j < order.count; j++) I.push(first + order.getX(j));
    });
    cap.dispose();
    const all = new THREE.BufferGeometry();
    all.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); all.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); all.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); all.setIndex(I);
    lay(put(all, own(new THREE.MeshStandardMaterial({ map: printed, roughness: 0.55 })), 0, 0.019, 0));
    scene.add(group);
    return group;
  }

  // The smaller machines beside it: receipt printer, desk phone and tape scanner.
  function desk({ THREE, scene, own, texture, aged }) {
    const beige = aged('#c4baa0', 0.62, {}, { fine: 0.05, broad: 0.2, scuff: 0.12, scale: 5 }), ink = aged('#1d1f22', 0.42, {}, { fine: 0.1, scuff: 0.2, scale: 5 }), red = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3b30').multiplyScalar(1.5) }));
    const at = (x, y, z, turn) => { const group = new THREE.Group(); group.position.set(x, y, z); group.rotation.y = turn; scene.add(group); return group; };
    const put = (group, geometry, mat, x = 0, y = 0, z = 0, rx = 0) => { const mesh = new THREE.Mesh(own(geometry), mat); mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
    const slab = (group, w, h, d, r, mat, x, y, z, rx) => { const edge = Math.min(0.005, h * 0.25, d * 0.25); return put(group, new THREE.ExtrudeGeometry(plate(THREE, w - edge * 2, h - edge * 2, Math.min(r, h * 0.45 - edge * 0.9)), { depth: d - edge * 2, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -d / 2 + edge), mat, x, y, z, rx); };

    const printer = at(3.49, 1.183, 4.18, 0.22);
    slab(printer, 0.24, 0.1, 0.25, 0.02, beige, 0, 0.05, 0);
    slab(printer, 0.2, 0.05, 0.15, 0.018, beige, 0, 0.118, -0.035);
    slab(printer, 0.15, 0.006, 0.02, 0.002, ink, 0, 0.101, 0.062); slab(printer, 0.018, 0.004, 0.009, 0.001, red, 0.085, 0.102, 0.1);
    const receipt = texture(128, 320, (ctx, w, h) => {
      ctx.fillStyle = '#efeadb'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#33343a'; ctx.textAlign = 'center';
      ctx.font = '900 16px Arial'; ctx.fillText('GOSTBUSTERS', w / 2, 34); ctx.font = '11px monospace';
      ['VIDEO CLUB', '----------------', '2 NEW RELEASE', '1 POPCORN', '1 RED VINES', '----------------', 'TOTAL   9.47', '', 'DUE FRIDAY', 'BEFORE NOON', '', 'BE KIND. REWIND.'].forEach((line, i) => ctx.fillText(line, w / 2, 62 + i * 17));
    });
    const strip = new THREE.PlaneGeometry(0.078, 0.19, 1, 14), sp = strip.getAttribute('position');
    for (let i = 0; i < sp.count; i++) { const t = (sp.getY(i) + 0.095) / 0.19, bend = t * 1.5; sp.setY(i, Math.sin(bend) * 0.12); sp.setZ(i, -(1 - Math.cos(bend)) * 0.1); }
    strip.computeVertexNormals();
    put(printer, strip, own(new THREE.MeshStandardMaterial({ map: receipt, roughness: 0.9, side: THREE.DoubleSide })), 0, 0.102, 0.062);

    const phone = at(6.62, 1.183, 4.15, 0.3);
    slab(phone, 0.19, 0.035, 0.21, 0.014, beige, 0, 0.026, 0, 0.14);
    const keys = new THREE.Group(); keys.position.set(0.035, 0.044, 0.012); keys.rotation.x = 0.14; phone.add(keys);
    const pad = texture(192, 256, (ctx, w, h) => {
      ctx.fillStyle = '#b9ae92'; ctx.fillRect(0, 0, w, h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      '123456789*0#'.split('').forEach((key, i) => { const x = 8 + (i % 3) * 61, y = 8 + Math.floor(i / 3) * 61; ctx.fillStyle = '#00000038'; ctx.fillRect(x + 3, y + 4, 52, 50); ctx.fillStyle = '#efe9d8'; ctx.beginPath(); ctx.roundRect(x, y, 52, 48, 8); ctx.fill(); ctx.fillStyle = '#33343a'; ctx.font = '900 28px Arial'; ctx.fillText(key, x + 26, y + 25); });
    });
    const face = new THREE.Mesh(own(new THREE.PlaneGeometry(0.088, 0.117).rotateX(-Math.PI / 2)), own(new THREE.MeshStandardMaterial({ map: pad, roughness: 0.6 })));
    keys.add(face);
    put(phone, new THREE.CapsuleGeometry(0.0155, 0.13, 5, 14).rotateX(Math.PI / 2), beige, -0.06, 0.075, 0, 0.14);
    for (const z of [-0.073, 0.073]) put(phone, new THREE.CylinderGeometry(0.026, 0.022, 0.03, 18), beige, -0.06, 0.064 - z * 0.14, z, 0.14);
    const turns = []; for (let i = 0; i <= 150; i++) { const t = i / 150, a = t * Math.PI * 34; turns.push(new THREE.Vector3(-0.075 - Math.sin(t * Math.PI) * 0.07 + Math.cos(a) * 0.0055, 0.009 + Math.sin(a) * 0.0055, 0.1 - t * 0.19)); }
    put(phone, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(turns), 300, 0.0015, 4), beige);

    const scanner = at(5.98, 1.183, 4.12, -0.25);
    slab(scanner, 0.19, 0.07, 0.2, 0.014, ink, 0, 0.035, 0);
    const window_ = slab(scanner, 0.13, 0.11, 0.004, 0.008, own(new THREE.MeshPhysicalMaterial({ color: '#14060a', roughness: 0.08, emissive: '#ff2a1c', emissiveIntensity: 0.12 })), 0, 0.072, 0, -Math.PI / 2);
    window_.castShadow = false;
    for (const [w, h] of [[0.1, 0.0025], [0.0025, 0.08]]) slab(scanner, w, 0.0008, h, 0.0004, red, 0, 0.0752, 0);
    // A small folded card instead of a box in the way of the candy.
    const card = texture(256, 128, (ctx, w, h) => { ctx.fillStyle = '#f5c322'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#12306b'; ctx.lineWidth = 7; ctx.strokeRect(9, 9, w - 18, h - 18); ctx.fillStyle = '#12306b'; ctx.textAlign = 'center'; ctx.font = 'italic 900 40px Arial'; ctx.fillText('BE KIND.', w / 2, 58); ctx.fillText('REWIND.', w / 2, 100); });
    const tent = at(5.28, 1.184, 4.78, -0.12), paper = own(new THREE.MeshStandardMaterial({ map: card, roughness: 0.8, side: THREE.DoubleSide }));
    for (const s of [1, -1]) { const side = put(tent, new THREE.PlaneGeometry(0.15, 0.085), paper, 0, 0.04, s * 0.016, -0.36 * s); if (s < 0) side.rotation.set(-0.36, Math.PI, 0); }
  }

  window.GosterStoreCases = Object.freeze({ pile, computer, desk, cover, TITLES });
})();
