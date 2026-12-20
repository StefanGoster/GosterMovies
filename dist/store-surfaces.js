/* Painted surfaces for the GOSTBUSTERS room. Every map is drawn here from a
   fixed seed: carpet, entry tile, ceiling board, shelf labels and wear. The
   shading adds that wear in world space, so one small map covers every rail,
   shelf and wall without stretching. */
(() => {
  'use strict';

  // Warm ceiling lamps down each aisle. Every lit surface in the room works out
  // the nearest lamps itself, so the pools cost no real lights or shadow maps.
  const LAMPS = { x: [-6.55, -3.58, 0, 3.58, 6.55], z0: -6.9, dz: 1.62, rows: 9, y: 3.2 };
  function lamps(THREE, strength) {
    const chunk = THREE.ShaderChunk, mark = '/* shop lamps */';
    if (chunk.lights_fragment_end.includes(mark)) return;
    chunk.lights_fragment_end += `
    ${mark}
    #ifdef STANDARD
    {
      vec3 at = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
      vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
      vec3 eye = normalize(cameraPosition - at);
      if (abs(at.x) < 7.9 && at.z > -7.9 && at.z < 8.06 && at.y < 3.4) {
        // The aisle a surface looks into. Racks stand at 2.05 and 5.1, so no
        // face may sit on a boundary: it would flicker between two lamps.
        float side = at.x + up.x * 0.3;
        float lane = abs(side) < 2.05 ? 0.0 : (abs(side) < 5.1 ? 3.58 : 6.55) * sign(side);
        float row = floor((at.z + 6.9) / 1.62);
        vec3 pool = vec3(0.0), gleam = vec3(0.0);
        float gloss = 2.0 / max(0.004, pow(roughnessFactor, 4.0)) ;
        for (int i = -1; i <= 2; i++) {
          float z = -6.9 + clamp(row + float(i), 0.0, 8.0) * 1.62;
          if (row + float(i) < 0.0 || row + float(i) > 8.0) continue;
          vec3 to = vec3(lane, 3.2, z) - at;
          float d2 = dot(to, to);
          vec3 l = to / sqrt(d2);
          // A wide, soft cone: bright below, gone on the ceiling.
          float cone = 0.3 * smoothstep(0.16, 0.8, l.y) + 0.7 * smoothstep(0.5, 0.985, l.y);
          float light = cone / (1.9 + d2 * 0.5);
          pool += max(0.0, dot(up, l) * 0.86 + 0.14) * light;
          vec3 h = normalize(l + eye);
          gleam += pow(max(0.0, dot(up, h)), min(gloss, 900.0)) * light * (1.0 - roughnessFactor) * (1.0 - roughnessFactor) * step(0.0, dot(up, l));
        }
        vec3 warm = vec3(1.0, 0.735, 0.46);
        reflectedLight.directDiffuse += min(material.diffuseColor, vec3(0.72)) * warm * pool * ${strength.toFixed(3)};
        reflectedLight.directSpecular += warm * gleam * 0.4;
      } else {
        // Outside: lamp posts, and warm light from the shop's own windows and
        // from the stores across the lot. Things below ground are reflections.
        float flip = at.y < -0.108 ? -1.0 : 1.0;
        at.y = -0.108 + abs(at.y + 0.108);
        up.y *= flip;
        eye.y *= flip;
        vec3 shine = vec3(0.0), spark = vec3(0.0);
        float sharpness = min(700.0, 2.0 / max(0.003, pow(roughnessFactor, 4.0)));
        for (int i = 0; i < 4; i++) {
          vec2 post = i == 0 ? vec2(-8.18, 10.51) : i == 1 ? vec2(10.9, 11.26) : i == 2 ? vec2(12.4, 8.2) : vec2(-14.5, 12.5);
          vec3 to = vec3(post.x, 6.4, post.y) - at;
          float d2 = dot(to, to);
          vec3 l = to / sqrt(d2);
          float light = smoothstep(0.3, 0.9, l.y) * 26.0 / (6.0 + d2);
          shine += vec3(1.0, 0.76, 0.47) * max(0.0, dot(up, l)) * light;
          spark += vec3(1.0, 0.8, 0.55) * pow(max(0.0, dot(up, normalize(l + eye))), sharpness) * light;
        }
        for (int i = 0; i < 3; i++) {
          vec3 pane = i == 0 ? vec3(clamp(at.x, -7.4, 7.4), 1.7, 8.0) : i == 1 ? vec3(7.9, 1.75, clamp(at.z, 4.0, 7.8)) : vec3(clamp(at.x, -15.0, 18.0), 1.9, 25.4);
          vec3 to = pane - at;
          float d2 = dot(to, to), front = i == 0 ? step(8.0, at.z) : i == 1 ? step(7.9, at.x) : step(at.z, 25.4);
          vec3 l = to / sqrt(d2 + 0.0001);
          shine += (i == 2 ? vec3(0.95, 0.86, 0.66) : vec3(1.0, 0.72, 0.42)) * max(0.0, dot(up, l) * 0.85 + 0.15) * front * 3.4 / (2.4 + d2 * 0.55);
        }
        // Under the canopy across the lot hang twelve lamps, 3.15 metres apart.
        if (at.z > 23.6 && at.z < 27.5 && at.y < 3.1 && at.x > -16.5 && at.x < 22.5) {
          float near = clamp(floor((at.x - 3.0) / 3.15), -6.0, 5.0);
          for (int i = -1; i <= 1; i++) {
            float k = near + float(i);
            if (k < -6.0 || k > 5.0) continue;
            vec3 to = vec3(3.0 + (k + 0.5) * 3.15, 2.96, 26.2) - at;
            float d2 = dot(to, to);
            vec3 l = to / sqrt(d2);
            float light = (0.25 + 0.75 * smoothstep(0.1, 0.8, l.y)) * 5.2 / (0.9 + d2 * 0.75);
            shine += vec3(1.0, 0.8, 0.52) * max(0.0, dot(up, l) * 0.72 + 0.28) * light;
            spark += vec3(1.0, 0.82, 0.56) * pow(max(0.0, dot(up, normalize(l + eye))), sharpness) * light * 0.7;
          }
        } else if (at.z >= 27.5 && at.z < 28.8 && at.y < 2.9 && abs(at.x - 3.0) < 18.9) shine += vec3(0.95, 0.88, 0.74) * (0.45 + 0.55 * max(0.0, up.y) + 0.25 * max(0.0, -up.z));
        reflectedLight.directDiffuse += material.diffuseColor * shine * 0.42;
        reflectedLight.directSpecular += spark * (1.0 - roughnessFactor) * 0.35;
      }
    }
    #endif
`;
  }

  // Laminate with a maple print, as on most shop counters of the time.
  function maple(ctx, w, h) {
    const random = dice(61);
    ctx.fillStyle = '#b07d4c'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) {
      const y = random() * h, tall = 0.5 + random() * 2.4, sway = random() * 9, at = random() * 6;
      ctx.globalAlpha = 0.05 + random() * 0.13; ctx.strokeStyle = random() > 0.5 ? '#7d4f28' : '#d6a671'; ctx.lineWidth = tall;
      ctx.beginPath();
      for (let x = -20; x <= w + 20; x += 32) ctx.lineTo(x, y + Math.sin(x / w * Math.PI * 2 + at) * sway);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function dice(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }

  // Draw a mark again across each edge, so a repeated map has no seams.
  function wrapped(ctx, x, y, reach, w, h, draw) {
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      if (x + dx < -reach || x + dx > w + reach || y + dy < -reach || y + dy > h + reach) continue;
      ctx.save();
      ctx.translate(x + dx, y + dy);
      draw();
      ctx.restore();
    }
  }

  // Red: fine speckle. Green: scratches. Blue: broad, soft blotches.
  function wear(ctx, w, h) {
    const random = dice(77);
    const data = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      data.data[i * 4] = 96 + random() * 64;
      data.data[i * 4 + 1] = 0;
      data.data[i * 4 + 2] = 128;
      data.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 150; i++) {
      const length = 12 + random() * 110, angle = (random() - 0.5) * (i % 5 ? 0.7 : 3), light = Math.round(50 + random() * 170);
      wrapped(ctx, random() * w, random() * h, 130, w, h, () => {
        ctx.rotate(angle);
        ctx.fillStyle = 'rgb(0,' + light + ',0)';
        ctx.fillRect(0, 0, length, 0.6 + random());
      });
    }
    for (let i = 0; i < 46; i++) {
      const size = 30 + random() * 105, dark = i % 2;
      ctx.globalCompositeOperation = dark ? 'multiply' : 'lighter';
      wrapped(ctx, random() * w, random() * h, size, w, h, () => {
        const blot = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
        blot.addColorStop(0, dark ? 'rgb(255,255,178)' : 'rgb(0,0,46)');
        blot.addColorStop(1, dark ? 'rgb(255,255,255)' : 'rgb(0,0,0)');
        ctx.fillStyle = blot;
        ctx.fillRect(-size, -size, size * 2, size * 2);
      });
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Hard-wearing nineties contract carpet: navy loop pile and small confetti.
  function carpet(ctx, w, h) {
    const random = dice(2003);
    ctx.fillStyle = '#2b3d60';
    ctx.fillRect(0, 0, w, h);
    const pile = ['#1f2d4a', '#394f78', '#48608a', '#1a2640', '#31456c'];
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
      ctx.globalAlpha = 0.28 + random() * 0.5;
      ctx.fillStyle = pile[Math.floor(random() * pile.length)];
      ctx.fillRect(x + random() * 1.4, y + random() * 1.4, 3.4, 2.8);
    }
    const flecks = ['#e3b23a', '#c4483f', '#4fa4b4', '#8fa9cf', '#e3b23a', '#6f8cbc'];
    for (let i = 0; i < 260; i++) {
      const size = 5 + random() * 7, shape = i % 4;
      ctx.globalAlpha = 0.34 + random() * 0.3;
      ctx.fillStyle = ctx.strokeStyle = flecks[i % flecks.length];
      ctx.lineWidth = 3;
      const angle = random() * Math.PI * 2;
      wrapped(ctx, random() * w, random() * h, 20, w, h, () => {
        ctx.rotate(angle);
        ctx.beginPath();
        if (shape === 0) ctx.fillRect(-size, -1.6, size * 2, 3.2);
        else if (shape === 1) { ctx.moveTo(-size * 0.7, size * 0.6); ctx.lineTo(0, -size * 0.7); ctx.lineTo(size * 0.7, size * 0.6); ctx.fill(); }
        else if (shape === 2) { ctx.arc(0, 0, size * 0.8, 0.2, 2.6); ctx.stroke(); }
        else { ctx.moveTo(-size, 0); ctx.lineTo(-size * 0.3, -4); ctx.lineTo(size * 0.3, 3); ctx.lineTo(size, -1); ctx.stroke(); }
      });
    }
    // Loops over the flecks keep them woven instead of printed.
    for (let i = 0; i < 26000; i++) {
      ctx.globalAlpha = 0.12 + random() * 0.24;
      ctx.fillStyle = random() > 0.55 ? '#0f1d3a' : '#5674a6';
      ctx.fillRect(random() * w, random() * h, 1.6, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // Four square vinyl tiles inside the doors, with marbling and grout dirt.
  function vinyl(ctx, w, h) {
    const random = dice(404), half = w / 2;
    for (const [x, y, color, vein] of [
      [0, 0, '#e2dfd2', '#b7b4a6'], [half, 0, '#2b5292', '#1d3d72'], [0, half, '#2b5292', '#466fae'], [half, half, '#e2dfd2', '#c3bfb0'],
    ]) {
      ctx.save();
      ctx.beginPath(); ctx.rect(x, y, half, half); ctx.clip();
      ctx.fillStyle = color; ctx.fillRect(x, y, half, half);
      for (let i = 0; i < 150; i++) {
        ctx.globalAlpha = 0.1 + random() * 0.26;
        ctx.fillStyle = vein;
        ctx.save();
        ctx.translate(x + random() * half, y + random() * half);
        ctx.rotate(-0.6 + random() * 0.5);
        ctx.fillRect(0, 0, 6 + random() * 40, 1 + random() * 3.5);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#4c5157';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, w, h);
    ctx.beginPath(); ctx.moveTo(half, 0); ctx.lineTo(half, h); ctx.moveTo(0, half); ctx.lineTo(w, half); ctx.stroke();
  }

  // Two by two mineral boards in a painted grid.
  function ceiling(ctx, w, h) {
    const random = dice(31), half = w / 2;
    ctx.fillStyle = '#eceae0'; ctx.fillRect(0, 0, w, h);
    for (const [x, y, tint] of [[0, 0, '#efede3'], [half, 0, '#e9e7dc'], [0, half, '#eae8de'], [half, half, '#f0eee5']]) {
      ctx.fillStyle = tint; ctx.fillRect(x, y, half, half);
    }
    for (let i = 0; i < 3400; i++) {
      ctx.globalAlpha = 0.16 + random() * 0.36;
      ctx.fillStyle = '#7d7c73';
      const x = random() * w, y = random() * h;
      if (i % 5) ctx.fillRect(x, y, 1 + random() * 1.8, 1 + random() * 1.8);
      else {
        ctx.save(); ctx.translate(x, y); ctx.rotate(random() * 3);
        ctx.fillRect(0, 0, 4 + random() * 9, 1.4); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    for (const line of [0, half]) {
      ctx.fillStyle = '#8f9189'; ctx.fillRect(0, line, w, 9); ctx.fillRect(line, 0, 9, h);
      ctx.fillStyle = '#fbfaf4'; ctx.fillRect(0, line + 2, w, 5); ctx.fillRect(line + 2, 0, 5, h);
    }
  }

  // Prismatic lens over four tubes. The tubes show through as brighter bars.
  function troffer(ctx, w, h) {
    const random = dice(9);
    ctx.fillStyle = '#dfe3da'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {
      const y = h * (0.14 + i * 0.24);
      const tube = ctx.createLinearGradient(0, y - h * 0.11, 0, y + h * 0.11);
      tube.addColorStop(0, '#ffffff00'); tube.addColorStop(0.5, '#ffffff'); tube.addColorStop(1, '#ffffff00');
      ctx.fillStyle = tube; ctx.fillRect(w * 0.02, y - h * 0.11, w * 0.96, h * 0.22);
    }
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) {
      ctx.globalAlpha = 0.05 + random() * 0.07;
      ctx.fillStyle = (x / 6 + y / 6) % 2 ? '#66706a' : '#ffffff';
      ctx.fillRect(x, y, 5, 5);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#a9aea7'; ctx.lineWidth = 8; ctx.strokeRect(0, 0, w, h);
  }

  // Shelf-edge channel with printed price tickets and a few yellow talkers.
  function priceStrip(ctx, w, h) {
    const random = dice(1208);
    const channel = ctx.createLinearGradient(0, 0, 0, h);
    channel.addColorStop(0, '#7fa3df'); channel.addColorStop(0.12, '#1d4c9b'); channel.addColorStop(0.85, '#173f85'); channel.addColorStop(1, '#0d2a5d');
    ctx.fillStyle = channel; ctx.fillRect(0, 0, w, h);
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i++) {
      const x = (i + 0.16 + random() * 0.16) * (w / 6), yellow = i % 3 === 1, tag = w / 10;
      ctx.fillStyle = yellow ? '#ffd02e' : '#f6f4ea'; ctx.fillRect(x, h * 0.14, tag, h * 0.72);
      ctx.fillStyle = '#152f5c';
      ctx.font = '900 ' + h * 0.4 + 'px Arial';
      ctx.fillText(yellow ? '2-DAY' : ['5-DAY', '99¢', 'VHS', 'DVD'][i % 4], x + tag * 0.07, h * 0.5, tag * 0.5);
      for (let bar = 0; bar < 11; bar++) ctx.fillRect(x + tag * (0.63 + bar * 0.029), h * 0.26, 1 + (bar * 7) % 3, h * 0.48);
    }
  }

  // Film countdown leader in four frames, side by side, for the ceiling sets.
  function leader(ctx, w, h) {
    const size = w / 4;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(size * i, 0);
      ctx.beginPath(); ctx.rect(0, 0, size, h); ctx.clip();
      ctx.fillStyle = '#9fa69d'; ctx.fillRect(0, 0, size, h);
      ctx.fillStyle = '#7c847d';
      ctx.beginPath(); ctx.moveTo(size / 2, h / 2); ctx.arc(size / 2, h / 2, size, -Math.PI / 2, -Math.PI / 2 + 1 + i * 1.5); ctx.fill();
      ctx.strokeStyle = '#20282a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(size, h / 2); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, h); ctx.stroke();
      ctx.strokeStyle = '#eef0e4'; ctx.lineWidth = 6;
      for (const radius of [0.36, 0.42]) { ctx.beginPath(); ctx.arc(size / 2, h / 2, h * radius, 0, 7); ctx.stroke(); }
      ctx.fillStyle = '#171d20'; ctx.font = '900 ' + h * 0.56 + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(5 - i), size / 2, h * 0.53);
      ctx.fillStyle = '#0a12101f';
      for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, size, 1.5);
      ctx.restore();
    }
  }

  // A die-cut popcorn bucket for the cardboard display by the window.
  function popcorn(ctx, w, h, photo) {
    const random = dice(55), k = w / 512;
    ctx.clearRect(0, 0, w, h);
    const top = h * 0.275, bottom = h * 0.99, wide = w * 0.45, narrow = w * 0.33;
    // A heap with an uneven edge. The kernels are a photograph when there is one.
    const heap = [];
    for (let i = 0; i < 260; i++) {
      const t = Math.sqrt(random()), a = random() * Math.PI;
      heap.push([w / 2 + Math.cos(a) * t * w * 0.41, top + 14 * k - Math.sin(a) * t * h * 0.215, (9 + random() * 13) * k]);
    }
    const mound = () => { ctx.beginPath(); ctx.ellipse(w / 2, top + 14 * k, w * 0.36, h * 0.18, 0, Math.PI, 0); for (const [x, y, r] of heap) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); } };
    if (photo) {
      ctx.save(); mound(); ctx.clip(); ctx.filter = 'brightness(1.75) saturate(0.82)';
      for (const [x, y] of [[0, 0], [0.5, 0], [0, 0.5], [0.5, 0.5]]) ctx.drawImage(photo, x * w, y * w, w * 0.502, w * 0.502);
      ctx.filter = 'none';
      const deep = ctx.createRadialGradient(w * 0.44, h * 0.1, w * 0.1, w / 2, h * 0.24, w * 0.5);
      deep.addColorStop(0, '#fff3c030'); deep.addColorStop(0.5, '#00000000'); deep.addColorStop(1, '#3a1a0060');
      ctx.fillStyle = deep; ctx.fillRect(0, 0, w, h * 0.4); ctx.restore();
    } else for (const [x, y, r] of heap.sort((a, b) => a[1] - b[1])) {
      for (const [dx, dy, s] of [[-0.5, 0.1, 0.7], [0.5, 0.15, 0.72], [0, -0.45, 0.75], [0.1, 0.45, 0.6]]) {
        const g = ctx.createRadialGradient(x + (dx - 0.2) * r, y + (dy - 0.3) * r, 0, x + dx * r, y + dy * r, r * s * 1.3);
        g.addColorStop(0, '#fffdf0'); g.addColorStop(0.6, '#fbe3a0'); g.addColorStop(1, '#c98e35');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + dx * r, y + dy * r, r * s, 0, 7); ctx.fill();
      }
    }
    // The tub: folded card with a cut edge.
    const edge = (t) => top + Math.abs(Math.sin(t * Math.PI * 5)) * -11 * k + 8 * k;
    ctx.save(); ctx.beginPath(); ctx.moveTo(w / 2 - wide, edge(0));
    for (let i = 1; i <= 90; i++) ctx.lineTo(w / 2 - wide + (i / 90) * 2 * wide, edge(i / 90));
    ctx.lineTo(w / 2 + narrow, bottom); ctx.lineTo(w / 2 - narrow, bottom); ctx.closePath(); ctx.clip();
    ctx.fillStyle = '#f7efdd'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 11; i += 2) {
      const a = -1 + (i * 2) / 11, b = -1 + ((i + 1) * 2) / 11;
      ctx.fillStyle = '#c4231f'; ctx.beginPath();
      ctx.moveTo(w / 2 + a * wide, top - 20 * k); ctx.lineTo(w / 2 + b * wide, top - 20 * k);
      ctx.lineTo(w / 2 + b * narrow, bottom); ctx.lineTo(w / 2 + a * narrow, bottom); ctx.fill();
    }
    const round = ctx.createLinearGradient(w / 2 - wide, 0, w / 2 + wide, 0);
    for (const [at, color] of [[0, '#2a0c0899'], [0.16, '#2a0c0830'], [0.34, '#ffffff30'], [0.46, '#ffffff00'], [0.8, '#2a0c0838'], [1, '#2a0c08b0']]) round.addColorStop(at, color);
    ctx.fillStyle = round; ctx.fillRect(0, 0, w, h);
    const under = ctx.createLinearGradient(0, top - 10 * k, 0, top + 46 * k); under.addColorStop(0, '#2a0c0866'); under.addColorStop(1, '#2a0c0800');
    ctx.fillStyle = under; ctx.fillRect(0, top - 20 * k, w, 70 * k);
    ctx.restore();
    ctx.save();
    ctx.translate(w / 2, h * 0.62); ctx.rotate(-0.07);
    ctx.shadowColor = '#1a0a06a0'; ctx.shadowBlur = 16 * k; ctx.shadowOffsetY = 6 * k;
    ctx.fillStyle = '#153f86'; ctx.fillRect(-w * 0.4, -h * 0.1, w * 0.8, h * 0.2); ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#ffd02e'; ctx.lineWidth = 6 * k; ctx.strokeRect(-w * 0.385, -h * 0.091, w * 0.77, h * 0.182);
    ctx.fillStyle = '#ffd02e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 ' + h * 0.07 + 'px Arial'; ctx.fillText('FRIDAY NIGHT', 0, -h * 0.034, w * 0.71);
    ctx.fillStyle = '#fff6e0'; ctx.font = '900 ' + h * 0.048 + 'px Arial'; ctx.fillText('STARTS HERE', 0, h * 0.043, w * 0.64);
    ctx.restore();
  }

  /* Add wear, slatwall grooves and pools of ceiling light to a standard
     material. Lamps hang every 2.75 by 3.3 metres, so the pools follow them. */
  function age(material, map, { fine = 0.1, broad = 0.1, scuff = 0.2, scale = 1.7, slats = 0, grunge = 0.25 } = {}) {
    // Amounts are uniforms, so all of these materials share one program.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.shopWear = { value: map };
      shader.uniforms.shopAmount = { value: [fine, broad, scuff, scale] };
      shader.uniforms.shopLook = { value: [grunge, slats] };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vShop;\nvarying vec3 vShopNormal;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vec4 shopPoint = vec4(transformed, 1.0);
          vec3 shopNormal = objectNormal;
          #ifdef USE_INSTANCING
            shopPoint = instanceMatrix * shopPoint;
            shopNormal = mat3(instanceMatrix) * shopNormal;
          #endif
          vShop = (modelMatrix * shopPoint).xyz;
          vShopNormal = mat3(modelMatrix) * shopNormal;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D shopWear;\nuniform vec4 shopAmount;\nuniform vec2 shopLook;\nvarying vec3 vShop;\nvarying vec3 vShopNormal;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 shopAxis = abs(normalize(vShopNormal));
          float shopFlat = step(0.6, shopAxis.y);
          vec2 shopUv = shopFlat > 0.5 ? vShop.xz : shopAxis.x > shopAxis.z ? vShop.zy : vShop.xy;
          vec3 shopNear = texture2D(shopWear, shopUv * shopAmount.w).rgb;
          vec3 shopWide = texture2D(shopWear, shopUv * 0.21 + 0.37).rgb;
          float shopLow = (1.0 - shopFlat) * smoothstep(0.55, 0.0, vShop.y);
          diffuseColor.rgb *= 1.0 + (shopNear.r - 0.5) * shopAmount.x + (shopWide.b - 0.5) * shopAmount.y;
          diffuseColor.rgb *= 1.0 - shopNear.g * shopAmount.z * (0.35 + shopLow) - shopLow * shopLook.x * (0.5 + shopWide.b);
          float shopRows = vShop.y / max(shopLook.y, 0.01);
          float shopGroove = fract(shopRows);
          float shopSoft = clamp(fwidth(shopRows) * 1.2, 0.02, 0.5);
          // Far grooves melt into an even tone instead of shimmering.
          float shopCut = mix(smoothstep(0.16 + shopSoft, 0.16 - shopSoft, shopGroove), 0.16, smoothstep(0.3, 0.8, fwidth(shopRows)));
          diffuseColor.rgb *= 1.0 - (1.0 - shopFlat) * shopCut * 0.46 * step(0.001, shopLook.y);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + shopNear.g * 0.22 + (shopWide.b - 0.5) * 0.3, 0.06, 1.0);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (vShop.z < 8.1 && abs(vShop.x) < 7.9) {
            float shopRise = smoothstep(0.0, 3.2, vShop.y);
            float shopPool = cos(vShop.x * 2.28479) + cos((vShop.z - 0.5) * 1.90400);
            float shopLamp = (1.0 + shopPool * mix(0.04, 0.13, shopRise)) * mix(0.9, 1.04, shopRise);
            reflectedLight.directDiffuse *= shopLamp;
            reflectedLight.indirectDiffuse *= shopLamp;
          }`);
    };
    material.customProgramCacheKey = () => 'shop-wear';
    return material;
  }

  window.GosterStoreSurfaces = Object.freeze({
    age, dice, maple, lamps, LAMPS, wear, carpet, vinyl, ceiling, troffer, priceStrip, leader, popcorn,
  });
})();
