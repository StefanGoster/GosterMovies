/* The small things that date the shop: a drinks cooler, an arcade cabinet,
   a trolley of returned tapes, cards on the shelf edges, cardboard hanging
   from the ceiling and paper taped to the glass. Brand names are lettered in
   plain type, without anybody's logo. */
(() => {
  'use strict';

  function centred(ctx, text, x, y, font, color, wide) {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y, wide);
  }

  function cooler(random) {
    return (ctx, w, h) => {
      const light = ctx.createLinearGradient(0, 0, w, 0);
      light.addColorStop(0, '#f4faff'); light.addColorStop(0.5, '#b9c9d4'); light.addColorStop(1, '#f4faff');
      ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
      const kinds = [['#c8141c', '#f9f5ee', 'Coca-Cola'], ['#1c4fa8', '#f4f4f4', 'PEPSI'], ['#1f8f4a', '#f6f3d8', 'Sprite'], ['#e8701a', '#16407f', 'FANTA'], ['#6d1a24', '#f6e9e0', 'Dr Pepper'], ['#b7dc2f', '#c4261c', 'Mtn Dew'], ['#dfeaf2', '#b3261e', 'EVIAN']];
      for (let row = 0; row < 5; row++) {
        const floor = h * (0.19 + row * 0.2), tall = h * 0.158;
        ctx.fillStyle = '#4b565e'; ctx.fillRect(0, floor, w, h * 0.011);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0, floor, w, 3);
        for (let i = 0; i < 8; i++) {
          const [color, ink, name] = kinds[(row * 2 + Math.floor(i / 2)) % kinds.length], wide = w / 8.4, x = w * 0.02 + i * (w / 8.15), y = floor - tall;
          const body = ctx.createLinearGradient(x, 0, x + wide, 0);
          body.addColorStop(0, '#00000090'); body.addColorStop(0.25, '#ffffff66'); body.addColorStop(0.45, '#ffffff00'); body.addColorStop(1, '#000000a8');
          for (const fill of [color, body]) {
            ctx.fillStyle = fill; ctx.beginPath();
            if (row < 3) { ctx.moveTo(x + wide * 0.36, y); ctx.lineTo(x + wide * 0.64, y); ctx.bezierCurveTo(x + wide * 0.66, y + tall * 0.3, x + wide, y + tall * 0.3, x + wide * 0.97, y + tall * 0.5); ctx.lineTo(x + wide * 0.97, floor); ctx.lineTo(x + wide * 0.03, floor); ctx.lineTo(x + wide * 0.03, y + tall * 0.5); ctx.bezierCurveTo(x, y + tall * 0.3, x + wide * 0.34, y + tall * 0.3, x + wide * 0.36, y); }
            else ctx.roundRect(x + wide * 0.04, y + tall * 0.18, wide * 0.92, tall * 0.82, 5);
            ctx.fill();
          }
          ctx.fillStyle = ink; ctx.fillRect(x + wide * 0.05, floor - tall * 0.46, wide * 0.9, tall * 0.24);
          centred(ctx, name, x + wide / 2, floor - tall * 0.34, '900 ' + tall * 0.17 + 'px Arial', color, wide * 0.84);
          if (random() > 0.86) { ctx.fillStyle = '#22303ad0'; ctx.fillRect(x, y, wide, tall); }
        }
      }
      // Cold glass: a slanted reflection and a little mist at the bottom.
      const glass = ctx.createLinearGradient(0, 0, w, h * 0.6);
      glass.addColorStop(0, '#ffffff42'); glass.addColorStop(0.3, '#ffffff0a'); glass.addColorStop(0.42, '#ffffff30'); glass.addColorStop(0.5, '#ffffff06');
      ctx.fillStyle = glass; ctx.fillRect(0, 0, w, h);
      const mist = ctx.createLinearGradient(0, h * 0.86, 0, h);
      mist.addColorStop(0, '#ffffff00'); mist.addColorStop(1, '#eef6fb8c');
      ctx.fillStyle = mist; ctx.fillRect(0, h * 0.86, w, h * 0.14);
    };
  }

  // A fixed shooter in the manner of the early eighties.
  function game(random) {
    return (ctx, w, h) => {
      ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 70; i++) { ctx.fillStyle = ['#ffffff', '#6fa8ff', '#ff9a7a'][i % 3]; ctx.fillRect(random() * w, random() * h, 2, 2); }
      const sprite = (rows, x, y, size, color) => { ctx.fillStyle = color; rows.forEach((row, j) => [...row].forEach((dot, i) => { if (dot === '#') ctx.fillRect(x + i * size, y + j * size, size, size); })); };
      const moth = ['#.....#', '##.#.##', '#######', '.##.##.', '..###..', '.#...#.'], ship = ['...#...', '...#...', '.#.#.#.', '.#####.', '#######', '##.#.##'];
      for (let row = 0; row < 4; row++) for (let i = 0; i < 6; i++) if (random() > 0.12) sprite(moth, w * (0.09 + i * 0.143), h * (0.2 + row * 0.11), w * 0.0135, ['#ff5a4a', '#ffc53a', '#4fe08a', '#59b8ff'][row]);
      sprite(ship, w * 0.46, h * 0.83, w * 0.015, '#f2f4ff');
      ctx.fillStyle = '#fff2a0'; ctx.fillRect(w * 0.51, h * 0.69, 4, 16); ctx.fillRect(w * 0.32, h * 0.72, 4, 12);
      centred(ctx, '1UP', w * 0.16, h * 0.05, '700 ' + h * 0.045 + 'px monospace', '#ff5a4a'); centred(ctx, '04200', w * 0.16, h * 0.1, '700 ' + h * 0.05 + 'px monospace', '#ffffff');
      centred(ctx, 'HIGH SCORE', w * 0.62, h * 0.05, '700 ' + h * 0.045 + 'px monospace', '#ff5a4a'); centred(ctx, '38650', w * 0.62, h * 0.1, '700 ' + h * 0.05 + 'px monospace', '#ffffff');
      centred(ctx, 'INSERT COIN', w / 2, h * 0.955, '700 ' + h * 0.05 + 'px monospace', '#ffe25a');
      ctx.fillStyle = '#00000052'; for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1.6);
      const bulge = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.75);
      bulge.addColorStop(0, '#0000'); bulge.addColorStop(1, '#000000a0'); ctx.fillStyle = bulge; ctx.fillRect(0, 0, w, h);
    };
  }

  function build({ THREE, scene, own, box, sheet, texture, pictured, basic, plaque, material, mats, dice }) {
    const random = dice(88), { steel, black, blue, navy, yellow, red, cream, white, rack, pale, shadowMaterial } = mats;
    const lit = (map, strength = 1.1) => own(new THREE.MeshBasicMaterial({ map, color: new THREE.Color('#ffffff').multiplyScalar(strength) }));
    const turnX = (mesh, angle) => { mesh.rotation.order = 'YXZ'; mesh.rotation.x = angle; return mesh; };

    // Drinks cooler against the left wall, next to the film posters.
    const cz = 4.1, cx = -7.36;
    sheet(cx + 0.2, 0.008, cz, 1.3, 1.1, shadowMaterial, 0, -Math.PI / 2);
    box(cx, 1.02, cz, 0.66, 1.94, 0.72, white, 0, true);
    box(cx, 0.05, cz, 0.62, 0.1, 0.68, black);
    sheet(cx + 0.334, 0.98, cz, 0.6, 1.5, lit(pictured('cooler', 512, 1280, cooler(random)), window.GosterStoreModels?.picture('cooler') ? 0.94 : 1.06), Math.PI / 2);
    for (const dz of [-0.32, 0.32]) box(cx + 0.35, 0.98, cz + dz, 0.035, 1.56, 0.045, steel);
    for (const y of [0.2, 1.76]) box(cx + 0.35, y, cz, 0.035, 0.045, 0.685, steel);
    box(cx + 0.385, 1.0, cz + 0.28, 0.03, 0.42, 0.026, black);
    sheet(cx + 0.334, 1.885, cz, 0.68, 0.19, lit(texture(512, 144, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#e0242b'); g.addColorStop(1, '#a50f16'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      centred(ctx, 'Coca-Cola', w / 2, h * 0.54, 'italic 700 104px Georgia', '#fbf7f2', w * 0.9);
    }), 1.2), Math.PI / 2);
    for (let i = 0; i < 6; i++) box(cx + 0.332, 0.135, cz - 0.25 + i * 0.1, 0.008, 0.05, 0.06, black);

    // Arcade cabinet by the front window, playing to nobody.
    const ax = 3.62, az = 7.9, profile = new THREE.Shape();
    [[0, 0], [0.72, 0], [0.72, 0.82], [0.84, 0.93], [0.83, 0.97], [0.58, 1.07], [0.47, 1.5], [0.66, 1.66], [0.66, 1.9], [0, 1.9]].forEach(([d, y], i) => profile[i ? 'lineTo' : 'moveTo'](d, y));
    const art = pictured('galaga-side', 256, 512, (ctx, w, h) => {
      ctx.fillStyle = '#16182e'; ctx.fillRect(0, 0, w, h);
      ['#e2452f', '#f0a42a', '#f2d74a', '#39a6a0'].forEach((color, i) => { ctx.strokeStyle = color; ctx.lineWidth = 17; ctx.beginPath(); ctx.moveTo(-20, h * 0.62 + i * 25); ctx.bezierCurveTo(w * 0.5, h * 0.6 + i * 25, w * 0.35, h * 0.2 + i * 25, w + 20, h * 0.08 + i * 25); ctx.stroke(); });
      ctx.save(); ctx.translate(w * 0.42, h * 0.8); ctx.rotate(-0.12); centred(ctx, 'GALAGA', 0, 0, 'italic 900 54px Arial', '#f7eed2', 190); centred(ctx, 'MIDWAY', 0, 46, '900 26px Arial', '#f0a42a'); ctx.restore();
    });
    art.wrapS = art.wrapT = THREE.RepeatWrapping; art.repeat.set(1.15, 0.525);
    const cabinet = own(new THREE.ExtrudeGeometry(profile, { depth: 0.62, bevelEnabled: false }));
    cabinet.translate(0, 0, -0.31); cabinet.rotateY(Math.PI / 2);
    // Both sides read from left to right.
    const sides = cabinet.getAttribute('normal'), print = cabinet.getAttribute('uv');
    for (let i = 0; i < print.count; i++) if (sides.getX(i) < -0.9) print.setX(i, 0.72 - print.getX(i));
    const shellMesh = new THREE.Mesh(cabinet, [material('#ffffff', 0.5, { map: art }), material('#1a1b22', 0.5)]);
    shellMesh.position.set(ax, 0, az); shellMesh.castShadow = shellMesh.receiveShadow = true;
    scene.add(shellMesh);
    sheet(ax, 0.008, az - 0.4, 1.1, 1.3, shadowMaterial, 0, -Math.PI / 2);
    turnX(sheet(ax, 1.287, az - 0.534, 0.5, 0.4, lit(texture(448, 384, game(random)), 1.25), Math.PI), -0.25);
    sheet(ax, 1.78, az - 0.664, 0.56, 0.19, lit(pictured('galaga-top', 512, 176, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a1c5e'); g.addColorStop(1, '#c23a2c'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 12; ctx.strokeStyle = '#1b1030'; ctx.font = 'italic 900 88px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeText('GALAGA', w / 2, h * 0.54, w * 0.92);
      centred(ctx, 'GALAGA', w / 2, h * 0.54, 'italic 900 88px Arial', '#ffd94a', w * 0.92);
    }), 1.4), Math.PI);
    box(ax - 0.14, 1.07, az - 0.7, 0.018, 0.11, 0.018, steel); box(ax - 0.14, 1.135, az - 0.7, 0.045, 0.045, 0.045, red);
    for (const [dx, color] of [[0.05, red], [0.13, yellow], [0.21, blue]]) box(ax + dx, 1.032, az - 0.7, 0.038, 0.03, 0.038, color);
    box(ax, 0.48, az - 0.724, 0.3, 0.34, 0.012, black); for (const dx of [-0.07, 0.07]) { box(ax + dx, 0.54, az - 0.734, 0.055, 0.09, 0.012, steel); box(ax + dx, 0.54, az - 0.742, 0.008, 0.045, 0.008, red); }

    // A trolley of returns waits at the end of an aisle.
    const tx = -3.62, tz = -5.12;
    sheet(tx, 0.008, tz, 1.3, 0.95, shadowMaterial, 0, -Math.PI / 2);
    for (const dx of [-0.41, 0.41]) for (const dz of [-0.19, 0.19]) { box(tx + dx, 0.52, tz + dz, 0.025, 0.9, 0.025, steel); box(tx + dx, 0.035, tz + dz, 0.03, 0.07, 0.06, black); }
    for (const dz of [-0.19, 0.19]) box(tx + 0.47, 0.95, tz + dz, 0.13, 0.022, 0.022, steel);
    box(tx + 0.535, 0.95, tz, 0.028, 0.028, 0.42, blue);
    const spines = [cream, blue, black, red, navy, yellow, white, pale];
    for (const y of [0.22, 0.62]) {
      box(tx, y, tz, 0.84, 0.022, 0.4, rack);
      for (const dz of [-0.205, 0.205]) box(tx, y + 0.045, tz + dz, 0.84, 0.07, 0.01, steel);
      for (let i = 0; i < 24; i++) {
        if (random() > 0.9) continue;
        const tall = 0.19 + random() * 0.012, shade = spines[Math.floor(random() * 8)], x = tx - 0.385 + i * 0.0335;
        box(x, y + 0.012 + tall / 2, tz + (random() - 0.5) * 0.02, 0.029, tall, 0.2 + random() * 0.1, shade);
      }
    }
    for (let i = 0; i < 5; i++) box(tx - 0.2 + (i % 2) * 0.02, 0.97 + i * 0.033, tz, 0.2, 0.03, 0.115, spines[(i * 3) % 8], random() * 0.5);
    box(tx, 0.945, tz, 0.84, 0.022, 0.4, rack);
    box(tx, 0.44, tz + 0.203, 0.44, 0.12, 0.014, navy);
    plaque('RETURNS', tx, 0.44, tz + 0.213, 0.42, 0.1, 0, true);

    // Desk phone, counter mat, pens and a membership card holder.
    const top = 1.184;
    box(6.62, top + 0.03, 4.15, 0.2, 0.06, 0.22, cream, 0.3); box(6.56, top + 0.085, 4.17, 0.055, 0.05, 0.23, pale, 0.3);
    for (let row = 0; row < 4; row++) for (let i = 0; i < 3; i++) box(6.66 + i * 0.028 * 0.95 + row * 0.008, top + 0.064, 4.115 + row * 0.027 - i * 0.008, 0.018, 0.008, 0.016, white, 0.3);
    box(4.1, top + 0.045, 4.62, 0.07, 0.09, 0.07, navy, 0.2);
    for (let i = 0; i < 5; i++) box(4.085 + (i % 3) * 0.016, top + 0.12, 4.61 + (i % 2) * 0.018, 0.007, 0.09, 0.007, [red, blue, black, yellow, blue][i], i);
    box(4.95, top + 0.004, 4.6, 0.46, 0.006, 0.24, black);

    // Blank tapes, film and popcorn for the way home, in a stepped wire stand.
    const stock = [['tdk', 'TDK', '#e8e6de', '#c22a2a'], ['maxell', 'maxell', '#15161a', '#d8b04a'], ['film', 'Kodak', '#f2b61c', '#c8201c'], ['popcorn', 'POPCORN', '#c8242a', '#fff3cf']].map(([photo, name, back, ink]) =>
      basic(pictured('box-' + photo, 128, 160, (ctx, w, h) => { ctx.fillStyle = back; ctx.fillRect(0, 0, w, h); centred(ctx, name, w / 2, h * 0.36, '900 34px Arial', ink, w * 0.86); centred(ctx, photo === 'popcorn' ? 'BUTTER' : photo === 'film' ? 'GOLD 200' : 'T-120', w / 2, h * 0.68, '700 22px Arial', ink); })));
    for (let step = 0; step < 2; step++) {
      const y = top + step * 0.13, z = 4.76 - step * 0.1;
      box(5.72, y + 0.006, z, 0.66, 0.012, 0.1, steel); box(5.72, y + 0.03, z + 0.052, 0.66, 0.008, 0.006, steel);
      for (let i = 0; i < 6; i++) {
        const kind = step ? (i < 3 ? 0 : 1) : (i < 3 ? 2 : 3), x = 5.72 - 0.27 + i * 0.108;
        box(x, y + 0.077, z, 0.098, 0.13, 0.07, [cream, black, yellow, red][kind]);
        sheet(x, y + 0.077, z + 0.0362, 0.098, 0.13, stock[kind]);
      }
    }

    // Cards along the shelf edges, printed in one sheet of four.
    const cards = texture(512, 160, (ctx, w, h) => {
      [['NEW!', '#e0322a', '#fff6d8', 'JUST IN'], ['STAFF', '#ffd23e', '#14386f', 'PICK'], ['2 FOR 1', '#1f7a4d', '#fff6d8', 'TUESDAYS'], ['RENT ME', '#f4f0e2', '#b3231c', '99¢']].forEach(([a, back, ink, b], i) => {
        const x = (w / 4) * i, s = w / 4;
        ctx.fillStyle = back; ctx.fillRect(x, 0, s, h); ctx.strokeStyle = ink; ctx.lineWidth = 5; ctx.strokeRect(x + 7, 7, s - 14, h - 14);
        centred(ctx, a, x + s / 2, h * 0.38, 'italic 900 44px Arial', ink, s * 0.8); centred(ctx, b, x + s / 2, h * 0.7, '900 30px Arial', ink, s * 0.78);
      });
    });
    const position = [], normal = [], uv = [], index = [];
    const card = (x, y, z, angle, kind) => {
      const s = Math.sin(angle), c = Math.cos(angle), base = position.length / 3;
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { position.push(x + c * (u - 0.5) * 0.094, y + (v - 0.5) * 0.118, z - s * (u - 0.5) * 0.094); normal.push(s, 0, c); uv.push((kind + u) / 4, v); }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    for (const rackX of [-5.1, -2.05, 2.05, 5.1]) for (const side of [-1, 1]) for (let i = 0; i < 5; i++)
      card(rackX + side * 0.553, 0.2 + (1 + Math.floor(random() * 3)) * 0.385 - 0.072, -1.25 - 2.7 + i * 1.2 + random() * 0.7, side * Math.PI / 2, Math.floor(random() * 4));
    for (let i = 0; i < 12; i++) { const x = -6.5 + i * 1.14 + random() * 0.4; if (Math.abs(x) > 1.6) card(x, 0.25 + (1 + (i % 3)) * 0.51 - 0.08, -7.012, 0, i % 3 === 1 ? 1 : 0); }
    for (const side of [-1, 1]) for (let i = 0; i < 7; i++) card(side * 7.012, 0.25 + (1 + (i % 3)) * 0.51 - 0.08, -6.4 + i * 1.4, -side * Math.PI / 2, (i + 2) % 4);
    const geometry = own(new THREE.BufferGeometry());
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const talkers = new THREE.Mesh(geometry, material('#ffffff', 0.6, { map: cards }));
    talkers.receiveShadow = true;
    scene.add(talkers);

    // Cardboard stars turn slowly on fishing line.
    const star = (line, sub, back, ink) => texture(320, 320, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.beginPath();
      for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832, r = i % 2 ? 126 : 155; ctx[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
      ctx.closePath(); ctx.fillStyle = back; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = ink; ctx.stroke();
      ctx.translate(w / 2, h / 2); ctx.rotate(-0.1); centred(ctx, line, 0, -18, 'italic 900 62px Arial', ink, 220); centred(ctx, sub, 0, 46, '900 34px Arial', ink, 200);
    });
    const stars = [star('2 FOR 1', 'TUESDAYS', '#ffd23e', '#b3231c'), star('FREE', 'MEMBERSHIP', '#d8352b', '#fff6d8'), star('5 DAY', 'RENTALS', '#f7f2e2', '#16407f')]
      .map((map) => own(new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.8, })));
    [[-3.55, 1.2, 0], [3.55, 1.2, 1], [-1.9, 5.8, 1], [-6.3, -0.4, 1], [6.3, -0.4, 0], [1.9, 5.8, 2]].forEach(([x, z, kind], i) => {
      box(x, 3.08, z, 0.004, 0.48, 0.004, steel);
      // Two printed sheets back to back, so both sides read.
      const turn = [0.3, -0.35, 0.2, 1.2, -1.25, 0.4][i];
      for (const back of [0, Math.PI]) sheet(x + Math.sin(turn + back) * 0.003, 2.62, z + Math.cos(turn + back) * 0.003, 0.46, 0.46, stars[kind], turn + back).castShadow = false;
    });

    // Paper taped to the inside of the front glass.
    const paper = (back, draw) => basic(texture(256, 332, (ctx, w, h) => { ctx.fillStyle = back; ctx.fillRect(0, 0, w, h); draw(ctx, w, h); ctx.fillStyle = '#e9e2c0b0'; ctx.fillRect(w * 0.4, 0, w * 0.2, 16); }), { color: '#c9c6bd' });
    const lines = (ctx, w, y, count, color) => { ctx.fillStyle = color; for (let i = 0; i < count; i++) ctx.fillRect(w * 0.14, y + i * 15, w * (i % 3 === 2 ? 0.5 : 0.72), 5); };
    const notices = [
      paper('#efe9d4', (ctx, w, h) => { centred(ctx, 'LOST CAT', w / 2, 48, '900 44px Arial', '#1d1f24', w * 0.86); ctx.fillStyle = '#8b8378'; ctx.fillRect(w * 0.2, 80, w * 0.6, 120); ctx.fillStyle = '#2e2a28'; ctx.beginPath(); ctx.ellipse(w / 2, 158, 40, 34, 0, 0, 7); ctx.fill(); for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(w / 2 + d * 36, 146); ctx.lineTo(w / 2 + d * 33, 98); ctx.lineTo(w / 2 + d * 8, 128); ctx.fill(); } centred(ctx, 'ANSWERS TO BISCUIT', w / 2, 226, '700 20px Arial', '#1d1f24', w * 0.84); lines(ctx, w, 250, 4, '#5f5c57'); }),
      paper('#f0c53a', (ctx, w, h) => { centred(ctx, 'OPEN MIC', w / 2, 60, 'italic 900 50px Arial', '#7d1d1a', w * 0.86); centred(ctx, 'THURSDAYS', w / 2, 112, '900 32px Arial', '#26211c'); ctx.save(); ctx.translate(w * 0.5, 196); ctx.rotate(0.6); ctx.fillStyle = '#7d1d1a'; ctx.beginPath(); ctx.ellipse(0, 20, 34, 42, 0, 0, 7); ctx.fill(); ctx.fillRect(-6, -78, 12, 80); ctx.restore(); centred(ctx, 'AT THE GRANGE HALL', w / 2, 290, '700 22px Arial', '#26211c', w * 0.84); }),
      paper('#e8eef2', (ctx, w, h) => { ctx.fillStyle = '#1b4c93'; ctx.fillRect(0, 0, w, 92); centred(ctx, 'JOIN TODAY', w / 2, 48, '900 40px Arial', '#ffd94a', w * 0.86); centred(ctx, 'NO DEPOSIT', w / 2, 128, '900 34px Arial', '#1b4c93', w * 0.84); lines(ctx, w, 166, 8, '#73808d'); }),
    ];
    [[-5.75, 1.45, 0], [-5.42, 1.5, 2], [-1.9, 1.5, 1], [4.75, 1.52, 0], [2.05, 1.46, 2], [5.6, 1.5, 1]].forEach(([x, y, kind], i) =>
      sheet(x, y, 8.04, 0.27, 0.35, notices[kind], Math.PI).rotation.z = (i % 2 ? 1 : -1) * 0.03);
  }

  window.GosterStoreProps = Object.freeze({ build,
    // Floor space that nobody can walk through.
    blocks: [[-7.75, -7.0, 3.72, 4.48], [3.28, 3.96, 7.02, 7.95], [-4.08, -3.03, -5.36, -4.88]] });
})();
