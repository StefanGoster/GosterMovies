/* How things move in Alder Pass: Gost on foot, on his board and at the wheel.
   Numbers only, no drawing, so the same code runs in the tests. Every mover
   has a state p that the picture reads and a step that takes the controls:
   x and y are the stick (y is away from the camera), yaw is where the camera
   looks. */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.GosterMove = make(); })(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';
  const { abs, min, max, hypot, sin, cos, sign, PI } = Math, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }, turnTo = (a, b, most) => a + clamp(wrap(b - a), -most, most);
  const EDGE = 700, G = 16;

  // Questions about the world that every mover asks.
  function senses(land) {
    const S = land.solids;
    // The highest surface under a point that is not above a given height.
    function floor(x, z, most, pad = 0.12) {
      const out = { y: land.ground(x, z), item: null };
      for (const o of S.near(x, z)) {
        if (o.hold || o.ladder || o.low > most) continue;
        const [u, v] = S.local(o, x, z);
        if (abs(u) > o.hw + pad || abs(v) > o.hd + pad) continue;
        const h = S.top(o, v);
        if (h <= most && h > out.y) { out.y = h; out.item = o; }
      }
      out.kind = out.item ? out.item.kind : land.surface(x, z);
      return out;
    }
    // Is there anything between two heights within r of a point?
    function free(x, z, low, high, r = 0.26) {
      if (land.ground(x, z) > low + 0.45) return false;
      for (const o of S.near(x, z)) {
        if (o.hold || o.ladder || o.high <= low || o.low >= high) continue;
        const [u, v] = S.local(o, x, z), cu = clamp(u, -o.hw, o.hw), cv = clamp(v, -o.hd, o.hd);
        if (hypot(u - cu, v - cv) < r && S.top(o, cv) > low && S.under(o, cv) < high) return false;
      }
      return true;
    }
    // Move a point out of everything solid. Returns the last thing it met.
    function push(p, r, low, high) {
      let met = null;
      for (let pass = 0; pass < 3; pass++) {
        let moved = false;
        for (const o of S.near(p.x, p.z)) {
          if (o.hold || o.ladder || o.high <= low || o.low >= high) continue;
          const [u, v] = S.local(o, p.x, p.z), cu = clamp(u, -o.hw, o.hw), cv = clamp(v, -o.hd, o.hd), d = hypot(u - cu, v - cv);
          if (d >= r || S.top(o, cv) <= low || S.under(o, cv) >= high) continue;
          let nu, nv, by;
          if (d > 1e-5) { nu = (u - cu) / d; nv = (v - cv) / d; by = r - d; }
          else if (o.hw - abs(u) < o.hd - abs(v)) { nu = sign(u) || 1; nv = 0; by = o.hw - abs(u) + r; } else { nu = 0; nv = sign(v) || 1; by = o.hd - abs(v) + r; }
          const nx = nu * o.c + nv * o.s, nz = -nu * o.s + nv * o.c;
          p.x += nx * by; p.z += nz * by; met = { item: o, nx, nz, by }; moved = true;
        }
        if (!moved) break;
      }
      const far = hypot(p.x, p.z); if (far > EDGE) { p.x *= EDGE / far; p.z *= EDGE / far; }
      return met;
    }
    // An edge for the hands ahead, with its top between two heights. Walking
    // away from the wall is (nx, nz). stand says whether feet fit on top.
    function ledge(x, z, dx, dz, low, high, reach = 0.95, want = high) {
      let best = null;
      for (let ahead = 0.3; ahead <= reach + 0.01; ahead += 0.16) {
        const sx = x + dx * ahead, sz = z + dz * ahead;
        for (const o of S.near(sx, sz)) {
          if (o.ladder || o.high < low || o.low > high || (o.hd < 0.04 && o.hw < 0.04)) continue;
          const [u, v] = S.local(o, sx, sz);
          if (abs(u) > o.hw + 0.08 || abs(v) > o.hd + 0.08) continue;
          const top = S.top(o, clamp(v, -o.hd, o.hd));
          if (top < low || top > high) continue;
          const [pu, pv] = S.local(o, x, z), outU = abs(pu) - o.hw, outV = abs(pv) - o.hd;
          if (outU < -0.12 && outV < -0.12) continue;
          let nu = 0, nv = 0, eu = clamp(pu, -o.hw + 0.05, o.hw - 0.05), ev = clamp(pv, -o.hd + 0.05, o.hd - 0.05);
          if (outU > outV) { nu = sign(pu); eu = nu * o.hw; } else { nv = sign(pv); ev = nv * o.hd; }
          const nx = nu * o.c + nv * o.s, nz = -nu * o.s + nv * o.c;
          if (nx * dx + nz * dz > -0.35) continue;
          const [ex, ez] = S.world(o, eu, ev), y = S.top(o, ev);
          // Something right on top of the edge leaves no room for fingers.
          let covered = false;
          for (const q of S.near(ex, ez)) { if (q === o || q.ladder || q.high <= y + 0.03 || q.low >= y + 0.2) continue; const [a, b] = S.local(q, ex - nx * 0.04, ez - nz * 0.04); if (abs(a) < q.hw && abs(b) < q.hd && S.top(q, b) > y + 0.03 && S.under(q, b) < y + 0.2) { covered = true; break; } }
          if (covered) continue;
          const score = abs(y - want) + max(outU, outV) * 0.5 - (o.hold ? 0 : 0.1);
          if (!best || score < best.score) best = { item: o, y, nx, nz, x: ex, z: ez, score, far: max(0, outU, outV) };
        }
      }
      if (best) {
        for (const inside of [0.3, 0.5]) { const sx = best.x - best.nx * inside, sz = best.z - best.nz * inside, f = floor(sx, sz, best.y + 0.5, 0.02); if (f.y > best.y - 0.7 && free(sx, sz, f.y + 0.1, f.y + 1.65, 0.2)) { best.stand = { x: sx, y: f.y, z: sz }; break; } }
      }
      return best;
    }
    // A wall beside somebody, tall enough to run along.
    function wall(x, y, z, dx, dz) {
      for (const far of [0.35, 0.55, 0.75]) {
        const sx = x + dx * far, sz = z + dz * far;
        for (const o of S.near(sx, sz)) {
          if (o.hold || o.ladder || o.rise || o.y1 < y + 1.7 || o.y0 > y + 0.4) continue;
          const [u, v] = S.local(o, sx, sz);
          if (abs(u) > o.hw || abs(v) > o.hd || max(o.hw, o.hd) < 1) continue;
          const [pu, pv] = S.local(o, x, z), nu = abs(pu) - o.hw > abs(pv) - o.hd ? sign(pu) : 0, nv = nu ? 0 : sign(pv);
          return { item: o, nx: nu * o.c + nv * o.s, nz: -nu * o.s + nv * o.c, gap: max(abs(pu) - o.hw, abs(pv) - o.hd) };
        }
      }
      return null;
    }
    const slope = (x, z, e = 0.7) => [(land.ground(x + e, z) - land.ground(x - e, z)) / (2 * e), (land.ground(x, z + e) - land.ground(x, z - e)) / (2 * e)];
    return { floor, free, push, ledge, wall, slope, S };
  }

  // --- On foot --------------------------------------------------------------
  function walker(land, emit = () => {}) {
    const see = senses(land), { S } = see, R = 0.3;
    const p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, turn: 0, speed: 0, state: 'ground', t: 0, total: 0, kind: 'grass', step: 0, lean: 0, fall: 0, side: 0, hang: null, path: null, zip: null, ladder: null, safe: null, trick: 0 };
    let hold = 0, run = 0, stuck = 0, grace = 0, buffer = 0, safeIn = 0, top = 0, combo = 0;
    const go = (state, total = 0) => { p.state = state; p.t = 0; p.total = total; };
    function reset(x, y, z, turn = 0) { Object.assign(p, { x, y, z, turn, vx: 0, vy: 0, vz: 0, speed: 0, hang: null, path: null, zip: null, ladder: null, fall: 0, lean: 0 }); p.y = see.floor(x, z, y + 1).y; p.safe = { x, y: p.y, z, turn }; top = p.y; go('ground'); hold = 0.2; run = grace = buffer = combo = 0; }
    // Follow points with a given movement, then carry on as next.
    function follow(name, points, total, next, exit = 0) { go(name, total); p.path = { points: [{ x: p.x, y: p.y, z: p.z }, ...points], next, exit }; }
    const facing = () => [sin(p.turn), cos(p.turn)];
    function leave(vx, vy, vz, name = 'air') { p.vx = vx; p.vy = vy; p.vz = vz; top = p.y; hold = 0.28; p.hang = p.zip = p.ladder = null; go(name); }
    function grab(edge, quick) {
      const x = edge.x + edge.nx * 0.31, z = edge.z + edge.nz * 0.31, y = edge.y - 2.02;
      p.turn = Math.atan2(-edge.nx, -edge.nz); p.hang = edge; p.vx = p.vy = p.vz = 0; p.speed = 0; top = y;
      if (quick) { p.x = x; p.y = y; p.z = z; go('hang'); emit('grab', edge.item.kind); } else follow('reach', [{ x, y, z }], 0.16 + hypot(x - p.x, y - p.y, z - p.z) * 0.11, 'hang');
    }
    function mantle(edge, quick) {
      const s = edge.stand; p.turn = Math.atan2(-edge.nx, -edge.nz); p.hang = edge; p.climbFrom = p.y - s.y;
      follow('climb', [{ x: edge.x + edge.nx * 0.3, y: s.y - 1, z: edge.z + edge.nz * 0.3 }, { x: s.x, y: s.y, z: s.z }], quick ? 0.62 : 0.95, 'ground', quick ? 2.4 : 0.6); emit('climb', edge.item.kind);
    }
    // What to do with something in the way: over it, onto it, or up it.
    function obstacle(dx, dz, pressed) {
      const edge = see.ledge(p.x, p.z, dx, dz, p.y + 0.42, p.y + 3.15, pressed ? 1.05 : 0.5 + p.speed * 0.11, p.y + 1);
      if (!edge) return false;
      const h = edge.y - p.y, o = edge.item;
      if (h <= 1.35 && !o.hold) {
        // How deep is it, and what is behind it?
        const ax = -edge.nx, az = -edge.nz;
        for (let d = 0.5; d <= 2.1; d += 0.2) {
          const fx = edge.x + ax * d, fz = edge.z + az * d, f = see.floor(fx, fz, edge.y + 0.2, 0);
          if (f.y < edge.y - 0.35) { if (!see.free(fx + ax * 0.35, fz + az * 0.35, f.y + 0.4, edge.y + 1.1)) break; const s = max(4.4, p.speed); follow(h > 0.95 || p.speed < 3 ? 'vault' : 'hurdle', [{ x: edge.x + ax * d * 0.4, y: edge.y - (h > 0.95 ? 0.42 : 0.3), z: edge.z + az * d * 0.4 }, { x: fx + ax * 0.45, y: max(f.y, edge.y - 1.5), z: fz + az * 0.45 }], clamp((d + 1.5) / s, 0.42, 0.75), 'air', s); p.turn = Math.atan2(ax, az); emit('vault', o.kind); combo++; return true; }
        }
      }
      if (!pressed && h > 1.35) return false;
      if (h > 1.9 && !pressed) return false;
      if (edge.stand && h <= 1.9) { mantle(edge, h < 1.5 || p.speed > 3.5); return true; }
      if (h > 1.5) { grab(edge); return true; }
      return false;
    }
    function land_(f, input) {
      const fell = top - f.y, quick = p.speed > 2.6; p.y = f.y; p.vy = 0; p.fall = fell; p.kind = f.kind; run = 0;
      if (fell > 9.5 && !(input.crouch && fell < 13)) { emit('fell', fell); go('down', 1.1); p.vx = p.vz = 0; return; }
      if (fell > 2.3 && (quick || input.crouch)) { go('roll', 0.78); p.speed = max(p.speed, 4.2); emit('roll', f.kind); combo++; return; }
      if (fell > 3.4) { go('heavy', 0.75); p.speed *= 0.2; p.vx *= 0.2; p.vz *= 0.2; emit('land', f.kind, 1); return; }
      go('ground'); emit('land', f.kind, clamp(fell / 3)); p.squash = clamp(fell / 2.5);
    }
    function step(input, dt) {
      p.t += dt; hold = max(0, hold - dt); grace = max(0, grace - dt); buffer = input.jump ? 0.14 : max(0, buffer - dt); p.squash = max(0, (p.squash || 0) - dt * 4);
      const power = min(1, hypot(input.x, input.y)), way = input.yaw + Math.atan2(-input.x, input.y), dx = power > 0.12 ? sin(way) : 0, dz = power > 0.12 ? cos(way) : 0, along = power > 0.12 ? dx * -(p.hang?.nx || 0) + dz * -(p.hang?.nz || 0) : 0;
      const [fx, fz] = facing();
      if (p.path) {
        const { points, next, exit } = p.path, n = points.length - 1, t = clamp(p.t / p.total), at = min(n - 1, Math.floor(t * n)), k = t * n - at, a = points[at], b = points[at + 1], ky = at === 0 && n > 1 ? 1 - (1 - k) ** 1.7 : n > 1 ? k * k * 0.6 + k * 0.4 : smooth(k);
        p.x = lerp(a.x, b.x, k); p.y = lerp(a.y, b.y, ky); p.z = lerp(a.z, b.z, k);
        if (input.jump) buffer = 0.2;
        if (t >= 1) { p.path = null; top = p.y; if (next === 'hang') { go('hang'); emit('grab', p.hang.item.kind); } else { p.hang = null; p.speed = exit; p.vx = fx * exit; p.vz = fz * exit; p.vy = next === 'air' ? -1.5 : 0; go(next); grace = 0.12; } }
        return;
      }
      if (p.state === 'down') { if (p.t > p.total) { const s = p.safe; reset(s.x, s.y, s.z, s.turn); emit('back'); } return; }
      if (p.state === 'hang') {
        const edge = p.hang, sx = -edge.nz, sz = edge.nx, o = edge.item, want = power > 0.3 ? clamp(dx * sx + dz * sz, -1, 1) : 0;
        p.y = ease(p.y, edge.y - 2.02, 18, dt);
        if (input.crouchHit) { const below = see.ledge(p.x, p.z, -edge.nx, -edge.nz, edge.y - 2.6, edge.y - 0.6, 0.8, edge.y - 1.5); if (below) grab(below); else { leave(edge.nx * 0.6, 0, edge.nz * 0.6); hold = 0.5; emit('drop'); } return; }
        if (input.jump || (along > 0.75 && p.t > 0.3)) {
          if (input.jump && power > 0.3 && along < -0.3) { p.turn = Math.atan2(edge.nx, edge.nz); leave(dx * 4.6 + edge.nx * 1.2, 5.6, dz * 4.6 + edge.nz * 1.2); emit('jump', o.kind); return; }
          if (edge.stand && along > -0.3 && abs(want) < 0.7) { mantle(edge, false); return; }
          const above = see.ledge(p.x, p.z, -edge.nx, -edge.nz, edge.y + 0.35, edge.y + 2.4, 0.8, edge.y + 1.1);
          if (above && abs(want) < 0.7) { grab(above); emit('reach', o.kind); return; }
          if (input.jump && abs(want) > 0.5) {
            // A leap sideways to whatever edge is there.
            for (let far = 1; far < 3.1; far += 0.35) { const next = see.ledge(p.x + sx * sign(want) * far, p.z + sz * sign(want) * far, -edge.nx, -edge.nz, edge.y - 1.2, edge.y + 0.9, 0.9, edge.y); if (next && (next.item !== o || far > 1.3)) { grab(next); p.side = sign(want); emit('reach', o.kind); return; } }
          }
          if (input.jump && !above) { p.turn = Math.atan2(edge.nx, edge.nz); leave(edge.nx * 4.4 + sx * want * 2, 5.2, edge.nz * 4.4 + sz * want * 2); emit('jump', o.kind); return; }
        }
        p.side = abs(want) > 0.35 ? sign(want) : 0;
        if (p.side) {
          const by = p.side * 1.15 * dt, nx = p.x + sx * by, nz = p.z + sz * by, next = see.ledge(nx, nz, -edge.nx, -edge.nz, edge.y - 0.3, edge.y + 0.3, 0.8, edge.y);
          if (next && next.nx * edge.nx + next.nz * edge.nz > 0.9 && hypot(next.x - edge.x, next.z - edge.z) < 0.4) { const moved = abs((next.x - p.x) * sx + (next.z - p.z) * sz) < 0.09; p.hang = next; p.x = moved ? nx : p.x; p.z = moved ? nz : p.z; p.x = ease(p.x, p.x + (next.x + next.nx * 0.31 - p.x) * abs(next.nx), 14, dt); p.z = ease(p.z, p.z + (next.z + next.nz * 0.31 - p.z) * abs(next.nz), 14, dt); if (!moved) p.side = 0; p.step += abs(by); } else p.side = 0;
        }
        return;
      }
      if (p.state === 'ladder') {
        const o = p.ladder, up = input.y, v = input.crouch ? -4.6 : up > 0.2 ? 2.1 : up < -0.2 ? -2.3 : 0; p.y += v * dt; p.step += abs(v) * dt; p.side = sign(v);
        p.x = ease(p.x, o.x + o.s * 0.36, 14, dt); p.z = ease(p.z, o.z + o.c * 0.36, 14, dt); p.turn = turnTo(p.turn, Math.atan2(-o.s, -o.c), 9 * dt); top = p.y;
        if (input.jump) { p.turn = Math.atan2(o.s, o.c); leave(o.s * 3.4, 4, o.c * 3.4); emit('jump', 'metal'); return; }
        if (p.y > o.y1 - 1.1) { const ix = o.x - o.s * 0.45, iz = o.z - o.c * 0.45, f = see.floor(ix, iz, o.y1 + 0.6); p.ladder = null; if (f.y > o.y1 - 0.9) follow('climb', [{ x: o.x + o.s * 0.3, y: f.y - 1, z: o.z + o.c * 0.3 }, { x: ix, y: f.y, z: iz }], 0.8, 'ground', 0.4); else leave(0, 0, 0); p.hang = { x: o.x, z: o.z, y: f.y, nx: o.s, nz: o.c, item: o }; return; }
        const f = see.floor(p.x, p.z, p.y + 0.3); if (v < 0 && p.y <= f.y + 0.02) { p.y = f.y; p.ladder = null; go('ground'); hold = 0.5; }
        return;
      }
      if (p.state === 'zip') {
        const z = p.zip, drop = (z.a.y - z.b.y) / z.long; z.v = min(19, z.v + (drop * 13 - 0.35 - z.v * 0.02) * dt); z.s += z.v * dt; const k = z.s / z.long;
        p.x = lerp(z.a.x, z.b.x, k); p.z = lerp(z.a.z, z.b.z, k); p.y = lerp(z.a.y, z.b.y, k) - 2.12 - sin(k * PI) * min(1.1, z.long * 0.012); p.speed = z.v; top = p.y; p.turn = turnTo(p.turn, Math.atan2(z.b.x - z.a.x, z.b.z - z.a.z), 7 * dt);
        const f = see.floor(p.x, p.z, p.y + 0.8);
        if (input.jump || input.crouchHit || z.s > z.long - 1.1 || f.y > p.y) { const s = min(6.5, z.v * 0.62), wx = (z.b.x - z.a.x) / z.long, wz = (z.b.z - z.a.z) / z.long; p.y = max(p.y, f.y); leave(wx * s, input.jump ? 3.5 : 0.5, wz * s); emit('drop'); }
        return;
      }
      if (p.state === 'wallrun') {
        const w = see.wall(p.x, p.y, p.z, -p.wall.nx, -p.wall.nz), s = p.speed; p.vy -= 5.2 * dt; p.y += p.vy * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.step += s * dt; see.push(p, R, p.y + 0.4, p.y + 1.7);
        if (p.y > top) top = p.y;
        const f = see.floor(p.x, p.z, p.y + 0.35);
        if (input.jump) { const n = p.wall; leave(p.vx * 0.8 + n.nx * 4.4, 5.5, p.vz * 0.8 + n.nz * 4.4); p.turn = Math.atan2(p.vx, p.vz); emit('jump', n.item.kind); combo++; return; }
        if (f.y >= p.y) return land_(f, input);
        if (!w || p.t > 1.05 || power < 0.3) { leave(p.vx, min(p.vy, 0.5), p.vz); hold = 0.1; }
        return;
      }

      const onGround = ['ground', 'slide', 'roll', 'heavy'].includes(p.state);
      if (onGround) {
        let want = power < 0.12 ? 0 : power < 0.6 ? 1.9 : input.run ? 6.9 : 4.7; if (input.crouch && p.state === 'ground') want = min(want, 1.5);
        if (p.state === 'ground') {
          const brisk = want > p.speed ? 11 : 15;
          if (want) { const bend = wrap(way - p.turn); p.turn = turnTo(p.turn, way, (p.speed > 5.5 ? 5.2 : 10) * dt); if (abs(bend) > 2.2 && p.speed > 3) want = 0.5; p.lean = ease(p.lean, clamp(bend * p.speed * 0.06, -0.3, 0.3), 8, dt); } else p.lean = ease(p.lean, 0, 8, dt);
          p.speed += clamp(want - p.speed, -brisk * dt, brisk * dt);
        } else if (p.state === 'slide') {
          const [gx, gz] = see.slope(p.x, p.z), down = -(gx * fx + gz * fz); p.speed = max(0, p.speed + (down * 11 - 3.6) * dt); if (power > 0.2) p.turn = turnTo(p.turn, way, 1.3 * dt);
          if (p.speed < 1.4 || (p.t > 0.85 && !input.crouch)) { if (see.free(p.x, p.z, p.y + 0.5, p.y + 1.7)) go('ground'); else p.speed = max(p.speed, 1.6); }
        } else if (p.state === 'roll') { p.speed = ease(p.speed, want || 2, 2.5, dt); if (power > 0.2) p.turn = turnTo(p.turn, way, 3 * dt); if (p.t > p.total) go('ground'); }
        else { p.speed = ease(p.speed, 0, 10, dt); if (p.t > p.total) go('ground'); }
        if (input.crouchHit && p.state === 'ground' && p.speed > 3.4) { go('slide'); p.speed = max(p.speed, 6.4); emit('slide', p.kind); combo++; }
        let [mx, mz] = facing(), v = p.speed;
        const f0 = see.floor(p.x, p.z, p.y + 0.36);
        if (!f0.item) { const [gx, gz] = see.slope(p.x, p.z), up = gx * mx + gz * mz; if (up > 0.75) v *= clamp(1 - (up - 0.75) * 2.4, 0, 1); const steep = hypot(gx, gz); if (steep > 1.05) { p.x -= gx / steep * 3.4 * dt; p.z -= gz / steep * 3.4 * dt; } }
        p.vx = mx * v; p.vz = mz * v;
        const ox = p.x, oz = p.z; p.x += p.vx * dt; p.z += p.vz * dt;
        const tall = p.state === 'slide' || p.state === 'roll' ? 0.85 : 1.72, met = see.push(p, R, p.y + 0.36, p.y + tall);
        const real = hypot(p.x - ox, p.z - oz) / dt; if (met && real < p.speed) { if (p.speed > 5.5 && met.nx * mx + met.nz * mz < -0.85) emit('bump', met.item.kind); p.speed = max(real, p.speed - 22 * dt); }
        const f = see.floor(p.x, p.z, p.y + 0.36);
        if (f.y < p.y - (p.state === 'slide' ? 0.45 : 0.42)) { top = p.y; grace = 0.12; p.vy = 0; if (p.state !== 'roll') go('air'); else { go('air'); } p.ran = true; }
        else { p.y = f.y > p.y ? min(f.y, p.y + max(3.5, p.speed) * 1.2 * dt) : max(f.y, p.y - max(4, p.speed * 1.4) * dt); p.kind = f.kind; p.step += real * dt; top = p.y; }
        if (land.ground(p.x, p.z) < -1.15 && p.y < -1.1) { emit('splash'); go('down', 1.1); return; }
        if (p.state === 'ground') {
          safeIn -= dt; if (safeIn < 0) { safeIn = 0.7; if (see.free(p.x, p.z, p.y + 0.3, p.y + 1.6, 0.5) && p.y > 0.1 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => see.floor(p.x + a * 0.8, p.z + b * 0.8, p.y + 0.5).y > p.y - 0.6)) p.safe = { x: p.x, y: p.y, z: p.z, turn: p.turn }; }
          // Walking into a ladder starts the climb.
          if (power > 0.4 && !hold) for (const o of S.near(p.x, p.z)) if (o.ladder) { const [u, d] = S.local(o, p.x, p.z); if (abs(u) < 0.42 && d > 0 && d < 0.62 && p.y > o.y0 - 0.8 && p.y < o.y1 - 1.3 && -(dx * o.s + dz * o.c) > 0.55) { p.ladder = o; p.speed = 0; go('ladder'); emit('grab', 'metal'); return; } }
          if (buffer) { buffer = 0; const [hx, hz] = power > 0.2 ? [dx, dz] : facing(); if (!obstacle(hx, hz, true)) { const s = max(p.speed, 0); leave(mx * s, s > 5 ? 5.5 : 5.2, mz * s); hold = 0; p.ran = s > 4.2; emit('jump', p.kind); } return; }
          // Running, he gets over low things without being told. Walking, only after leaning on them.
          stuck = met && power > 0.5 && met.nx * dx + met.nz * dz < -0.5 ? stuck + dt : 0;
          if (power > 0.5 && ((input.run && p.speed > 4.4) || stuck > (input.run ? 0.1 : 1.2)) && obstacle(mx, mz, false)) { stuck = 0; return; }
        } else if (buffer && p.state === 'slide' && see.free(p.x, p.z, p.y + 0.5, p.y + 1.7)) { buffer = 0; leave(mx * p.speed, 5.3, mz * p.speed); p.ran = true; emit('jump', p.kind); }
        return;
      }

      // In the air.
      if (buffer && grace) { buffer = grace = 0; p.vy = 5.2; emit('jump', p.kind); }
      if (input.trick && p.state === 'air' && (p.vy > -3 || top - land.ground(p.x, p.z) > 3)) { go('flip', 0.82); emit('flip'); combo++; }
      if (p.state === 'flip' && p.t > p.total) go('air');
      p.vy -= G * dt; if (power > 0.12) { const s = hypot(p.vx, p.vz); p.vx += dx * 7 * dt; p.vz += dz * 7 * dt; const n = hypot(p.vx, p.vz), most = max(s, 3.4); if (n > most) { p.vx *= most / n; p.vz *= most / n; } }
      p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; top = max(top, p.y); p.speed = hypot(p.vx, p.vz); if (p.speed > 0.8) p.turn = turnTo(p.turn, Math.atan2(p.vx, p.vz), 7 * dt);
      const [ax, az] = facing(), met = see.push(p, R, p.y + 0.36, p.y + 1.72);
      if (met) { const into = p.vx * met.nx + p.vz * met.nz; if (into < 0) { p.vx -= met.nx * into; p.vz -= met.nz * into; } }
      if (p.vy > 0) for (const o of S.near(p.x, p.z)) { if (o.hold || o.ladder) continue; const [u, v] = S.local(o, p.x, p.z); if (abs(u) < o.hw && abs(v) < o.hd) { const under = S.under(o, v); if (under > p.y + 1.2 && under < p.y + 1.8) p.vy = 0; } }
      const f = see.floor(p.x, p.z, p.y + 0.36 + max(0, -p.vy * dt));
      if (p.vy <= 0 && p.y <= f.y + 0.01) return land_(f, input);
      if (land.ground(p.x, p.z) < -1 && p.y < -0.6) { emit('splash'); go('down', 1.1); return; }
      const [gx, gz] = power > 0.3 ? [dx, dz] : [ax, az];
      if (run < 1 && input.run && p.ran !== false && p.speed > 3.8 && p.t > 0.06 && p.vy > -3.5) for (const s of [1, -1]) {
        const hx = p.vx / p.speed, hz = p.vz / p.speed, w = see.wall(p.x, p.y, p.z, hz * s, -hx * s);
        if (!w || w.gap > 0.75) continue;
        const tx = -w.nz, tz = w.nx, d = hx * tx + hz * tz, v = max(5.6, p.speed); if (abs(d) < 0.74) continue;
        run++; p.wall = w; p.side = s; p.vx = tx * sign(d) * v; p.vz = tz * sign(d) * v; p.speed = v; p.vy = max(2.5, p.vy * 0.6); p.turn = Math.atan2(p.vx, p.vz); go('wallrun'); emit('wallrun', w.item.kind); combo++; return;
      }
      if (!hold && !input.crouch && p.vy < 4.2) {
        for (const o of S.near(p.x, p.z)) if (o.ladder) { const [u, d] = S.local(o, p.x, p.z); if (abs(u) < 0.45 && d > 0 && d < 0.75 && p.y > o.y0 - 1.5 && p.y < o.y1 - 1.4 && -(gx * o.s + gz * o.c) > 0.5) { p.ladder = o; p.speed = 0; go('ladder'); emit('grab', 'metal'); return; } }
        const edge = see.ledge(p.x, p.z, gx, gz, p.y + 0.4, p.y + 2.3, 0.82, p.y + 1.9);
        if (edge && (power > 0.3 || p.speed > 1.5)) { if (edge.stand && edge.y - p.y < 1.5 && edge.y - p.y > 0.4) { mantle(edge, true); return; } if (edge.y - p.y > 1.45 || !edge.stand) { if (edge.y - p.y > 1.2) { grab(edge, abs(edge.y - 2.02 - p.y) < 0.12 && edge.far < 0.4); return; } } }
      }
    }
    // The nearest cable that can be reached from here, and how far along.
    function cable() {
      let best = null;
      for (const c of land.cables) { const wx = c.b.x - c.a.x, wz = c.b.z - c.a.z, long = hypot(wx, wz), s = clamp(((p.x - c.a.x) * wx + (p.z - c.a.z) * wz) / long, 0, long * 0.9), k = s / long, d = hypot(p.x - lerp(c.a.x, c.b.x, k), p.z - lerp(c.a.z, c.b.z, k)), up = lerp(c.a.y, c.b.y, k) - p.y; if (d < 2 && up > 1 && up < 4.2 && (!best || d < best.d)) best = { a: c.a, b: c.b, long, s, d }; }
      return best;
    }
    function ride() { const c = cable(); if (!c) return false; p.zip = { ...c, v: max(3, p.speed) }; p.hang = p.path = p.ladder = null; go('zip'); emit('zip'); return true; }
    // Over the edge and onto the ladder below one's feet.
    function down() { for (const o of S.near(p.x, p.z)) if (o.ladder && abs(o.y1 - p.y) < 0.7 && hypot(o.x - p.x, o.z - p.z) < 1.25) { p.ladder = o; p.x = o.x + o.s * 0.36; p.z = o.z + o.c * 0.36; p.y = o.y1 - 1.25; p.turn = Math.atan2(-o.s, -o.c); p.speed = 0; go('ladder'); emit('grab', 'metal'); return true; } return false; }
    const below = () => S.near(p.x, p.z).some((o) => o.ladder && abs(o.y1 - p.y) < 0.7 && hypot(o.x - p.x, o.z - p.z) < 1.25);
    return { p, step, reset, cable, ride, down, below, see, get combo() { return combo; }, set combo(v) { combo = v; } };
  }

  // --- On the board ---------------------------------------------------------
  // Pull the stick down and flick it: the old trick of
  // skating games. Straight up is an ollie, to the sides the board flips.
  const TRICKS = { Ollie: 100, Kickflip: 320, Heelflip: 340, 'Pop shove-it': 260, '360 flip': 540 };
  function flick(fire) {
    let loaded = 0, side = 0, rest = 0, lock = false;
    return (x, y, dt) => {
      const r = hypot(x, y);
      if (lock) { if (r < 0.25) lock = false; return false; }
      if (!loaded) { if (y < -0.7) { loaded = 0.001; side = 0; } return false; }
      loaded += dt; if (abs(x) > 0.6 && y < 0.2 && abs(x) > abs(side)) side = x;
      if (r < 0.2) { rest += dt; if (rest > 0.09) loaded = rest = 0; return loaded > 0; }
      rest = 0;
      const scoop = abs(side) > 0.68, up = y > 0.5 && r > 0.72;
      if (up || (scoop && y > -0.36 && abs(x) > 0.77)) { fire(scoop && up && side * x < -0.16 ? '360 flip' : scoop ? 'Pop shove-it' : abs(x) < 0.33 ? 'Ollie' : x > 0 ? 'Kickflip' : 'Heelflip', clamp(loaded / 0.32)); loaded = 0; lock = true; return false; }
      return true;
    };
  }
  const ROLLS = { asphalt: 0.16, stone: 0.16, wood: 0.22, metal: 0.2, gravel: 1.9, grass: 4.2 };
  function board(land, emit = () => {}) {
    const see = senses(land), p = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vx: 0, vy: 0, vz: 0, state: 'roll', t: 0, push: 0, steer: 0, pitch: 0, roll: 0, crouch: 0, trick: '', spin: 0, grind: null, manual: 0, air: 0, kind: 'asphalt', score: 0, combo: 0, last: '' };
    let left = 0, hang = 0, top = 0, lock = 0;
    const sticks = flick((trick, load) => pop(trick, 4.9 + load * 1.1));
    const add = (name, value) => { p.combo++; p.score += value * p.combo; p.last = name; left = 2.4; emit('score', name); };
    function reset(x, y, z, yaw, speed = 0) { Object.assign(p, { x, y: see.floor(x, z, y + 0.8).y, z, yaw, speed, vx: 0, vy: 0, vz: 0, state: 'roll', t: 0, push: 0, steer: 0, pitch: 0, roll: 0, crouch: 0, trick: '', spin: 0, grind: null, manual: 0, air: 0, combo: 0, score: 0, last: '' }); left = hang = lock = 0; top = p.y; }
    function pop(trick, force) {
      if (p.state === 'air' || p.state === 'bail') return;
      const g = p.grind; p.grind = null; if (g) lock = 0.35; top = p.y; p.vx = sin(p.yaw) * p.speed; p.vz = cos(p.yaw) * p.speed; p.vy = force; p.state = 'air'; p.t = 0; p.trick = trick; p.spin = 0; emit('pop', p.kind); add(trick, TRICKS[trick] || 100);
    }
    function bail() { if (p.state === 'bail') return; p.state = 'bail'; p.t = 0; p.grind = null; p.combo = 0; p.score = 0; emit('bail'); }
    function step(input, dt) {
      p.t += dt; lock = max(0, lock - dt); if (left) { left = max(0, left - dt); if (!left && p.state === 'roll') { if (p.score > 100) emit('bank', p.score); p.combo = p.score = 0; } else if (!left) left = 0.3; }
      const ready = sticks(input.tx || 0, input.ty || 0, dt); p.crouch = ease(p.crouch, ready || input.jumpHeld || input.crouch ? 1 : 0, 10, dt);
      if (p.state === 'bail') { p.speed = ease(p.speed, 0, 2.6, dt); p.x += sin(p.yaw) * p.speed * dt; p.z += cos(p.yaw) * p.speed * dt; see.push(p, 0.35, p.y + 0.3, p.y + 1.4); p.y = see.floor(p.x, p.z, p.y + 0.4).y; return; }
      if (p.state === 'grind') {
        const g = p.grind, r = g.r, long = hypot(r.b.x - r.a.x, r.b.z - r.a.z); g.s += p.speed * g.way * dt; p.speed = max(0, p.speed + ((r.a.y - r.b.y) / long * g.way * 9 - 0.5) * dt); const k = clamp(g.s / long); p.x = lerp(r.a.x, r.b.x, k); p.y = lerp(r.a.y, r.b.y, k) + 0.02; p.z = lerp(r.a.z, r.b.z, k); p.yaw = turnTo(p.yaw, Math.atan2((r.b.x - r.a.x) * g.way, (r.b.z - r.a.z) * g.way), 8 * dt); g.time += dt; p.grindFor = g.time;
        if (input.jump) { g.time > 0.25 && add('50-50', Math.round(g.time * 160)); pop('Ollie', 4.4); return; }
        if (k <= 0 || k >= 1 || p.speed < 1) {
          const edge = k >= 1 ? r.b : r.a, next = land.rails.find((q) => q !== r && (hypot(q.a.x - edge.x, q.a.z - edge.z) < 0.5 || hypot(q.b.x - edge.x, q.b.z - edge.z) < 0.5));
          if (next && p.speed >= 1) { const from = hypot(next.a.x - edge.x, next.a.z - edge.z) < 0.5; g.r = next; g.way = from ? 1 : -1; g.s = from ? 0 : hypot(next.b.x - next.a.x, next.b.z - next.a.z); }
          else { g.time > 0.25 && add('50-50', Math.round(g.time * 160)); p.vx = sin(p.yaw) * p.speed; p.vz = cos(p.yaw) * p.speed; p.vy = 1.2; p.state = 'air'; p.t = 0; p.trick = ''; p.grind = null; lock = 0.4; top = p.y; }
        }
        return;
      }
      if (p.state === 'air') {
        p.vy -= G * 0.82 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.yaw -= input.x * 2.6 * dt; p.spin = min(1, p.spin + dt / 0.46); top = max(top, p.y); p.pitch = ease(p.pitch, clamp(-p.vy * 0.04, -0.3, 0.35), 8, dt); p.roll = ease(p.roll, 0, 8, dt);
        const met = see.push(p, 0.3, p.y + 0.3, p.y + 1.5); if (met && p.speed > 4) return bail();
        if (!lock && p.vy < 1) for (const r of land.rails) { const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, long = hypot(dx, dz), s = ((p.x - r.a.x) * dx + (p.z - r.a.z) * dz) / long; if (s < 0 || s > long) continue; const k = s / long, d = hypot(p.x - lerp(r.a.x, r.b.x, k), p.z - lerp(r.a.z, r.b.z, k)), up = p.y - lerp(r.a.y, r.b.y, k), along = (p.vx * dx + p.vz * dz) / long; if (d < 0.75 && up > -0.45 && up < 0.35 && abs(along) > 1.5) { p.grind = { r, s, way: sign(along), time: 0 }; p.speed = abs(along); p.state = 'grind'; p.t = 0; emit('grind'); return; } }
        const f = see.floor(p.x, p.z, p.y + 0.3 + max(0, -p.vy * dt));
        if (p.vy <= 0 && p.y <= f.y) {
          const fell = top - f.y, way = Math.atan2(p.vx, p.vz), off = abs(wrap(p.yaw - way)), v = hypot(p.vx, p.vz); p.y = f.y; p.kind = f.kind;
          if (p.spin < 0.82 && p.trick !== 'Ollie' && p.trick) return bail();
          if (fell > 7 || (v > 2.5 && abs(off - PI / 2) < 0.62)) return bail();
          if (off > PI / 2) { p.yaw = wrap(p.yaw); p.speed = -v; } else p.speed = v;
          if (p.speed < 0) { p.speed = v; p.yaw = way; } p.state = 'roll'; p.t = 0; p.vy = 0; p.trick = ''; p.squash = clamp(fell / 2, 0.2, 1); if (left) left = 2.4; emit('land', f.kind, clamp(fell / 3, 0.2));
        }
        return;
      }
      // Rolling: gravity pulls along the ground under the wheels.
      p.squash = max(0, (p.squash || 0) - dt * 4);
      const fx = sin(p.yaw), fz = cos(p.yaw), nose = see.floor(p.x + fx * 0.4, p.z + fz * 0.4, p.y + 0.4).y, tail = see.floor(p.x - fx * 0.4, p.z - fz * 0.4, p.y + 0.4).y, grade = clamp((nose - tail) / 0.8, -1.2, 1.2);
      const drag = ROLLS[p.kind] ?? 0.2, want = input.x; p.steer = ease(p.steer, want, 7, dt); p.yaw = wrap(p.yaw - p.steer * clamp(2.6 - abs(p.speed) * 0.11, 0.8, 2.6) * dt * clamp(abs(p.speed) / 1.6, 0.35, 1));
      p.speed += (-grade * 8.4 - sign(p.speed) * drag - p.speed * abs(p.speed) * 0.0042 * (p.crouch ? 0.6 : 1)) * dt; if (p.speed < 0) p.speed = min(0, p.speed + 5 * dt);
      p.push = max(0, p.push - dt); if (input.y > 0.35 && !p.push && p.speed < 7.4 && !p.crouch) { p.push = 0.95; emit('push'); } if (p.push > 0.45 && p.push < 0.75) p.speed += (p.kind === 'grass' ? 6.4 : 8) * dt;
      p.brake = input.y < -0.35; if (p.brake) { p.speed = max(0, p.speed - 6.5 * dt); if (p.speed > 2 && !hang) emit('skid'); } p.slide = input.crouch && p.speed > 4; if (p.slide) p.speed -= 2.4 * dt;
      const ox = p.x, oz = p.z; p.x += fx * p.speed * dt; p.z += fz * p.speed * dt; const met = see.push(p, 0.3, p.y + 0.22, p.y + 1.5);
      if (met) { const hard = -(fx * met.nx + fz * met.nz) * p.speed; if (hard > 5) return bail(); const real = hypot(p.x - ox, p.z - oz) / dt; p.speed = min(p.speed, real + 0.3); if (hard > 1) emit('bump', met.item.kind); }
      const f = see.floor(p.x, p.z, p.y + 0.24); p.kind = f.kind; p.vy = (f.y - p.y) / dt;
      if (f.y < p.y - 0.12 - abs(p.speed) * 0.02) { top = p.y; p.vx = fx * p.speed; p.vz = fz * p.speed; p.vy = clamp(grade * p.speed, -2, 4); p.state = 'air'; p.t = 0; p.trick = ''; p.spin = 1; }
      else p.y = f.y > p.y ? min(f.y, p.y + max(2, abs(p.speed)) * 1.3 * dt) : max(f.y, p.y - max(3, abs(p.speed) * 1.5) * dt);
      p.pitch = ease(p.pitch, -Math.atan(grade), 14, dt); p.roll = ease(p.roll, p.steer * 0.16, 8, dt);
      if (input.jump) pop('Ollie', 5.1); if (land.ground(p.x, p.z) < -0.6 && p.y < -0.5) emit('splash');
    }
    return { p, step, reset, bail, flipNow() { pop('Kickflip', 5.4); } };
  }

  // --- At the wheel ---------------------------------------------------------
  // Two axles, four wheels on the ground and rear tyres that can let go.
  const GRIP = { asphalt: 1, stone: 1, wood: 0.9, metal: 0.8, gravel: 0.72, grass: 0.55 };
  function car(land, emit = () => {}) {
    const see = senses(land), BASE = 2.46, TRACK = 1.5;
    const p = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vy: 0, vz: 0, spin: 0, speed: 0, steer: 0, gas: 0, brake: 0, hand: false, gear: 1, rpm: 0.15, slip: 0, pitch: 0, roll: 0, wheel: 0, kind: 'asphalt', air: 0, sway: 0, dive: 0, lights: true };
    let swayV = 0, diveV = 0;
    function reset(x, y, z, yaw) { Object.assign(p, { x, y: see.floor(x, z, y + 1).y, z, yaw, vx: 0, vy: 0, vz: 0, spin: 0, speed: 0, steer: 0, gas: 0, brake: 0, gear: 1, rpm: 0.15, slip: 0, pitch: 0, roll: 0, air: 0, sway: 0, dive: 0 }); swayV = diveV = 0; seat(1); }
    function seat(k) {
      const fx = sin(p.yaw), fz = cos(p.yaw), y = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => see.floor(p.x + fx * a * BASE / 2 + fz * b * TRACK / 2, p.z + fz * a * BASE / 2 - fx * b * TRACK / 2, p.y + 0.7, 0).y);
      const front = (y[0] + y[1]) / 2, rear = (y[2] + y[3]) / 2, one = (y[0] + y[2]) / 2, two = (y[1] + y[3]) / 2; p.pitch = lerp(p.pitch, -Math.atan((front - rear) / BASE), k); p.roll = lerp(p.roll, Math.atan((one - two) / TRACK), k); return (front + rear) / 2;
    }
    function step(input, dt) {
      const fx = sin(p.yaw), fz = cos(p.yaw); let u = p.vx * fx + p.vz * fz, v = p.vx * fz - p.vz * fx; // ahead, and to the left
      p.gas = ease(p.gas, input.gas || 0, 9, dt); p.brake = ease(p.brake, input.brake || 0, 14, dt); p.hand = Boolean(input.hand);
      p.steer = ease(p.steer, (input.x || 0) * (0.56 / (1 + (u / 17) ** 2) + 0.06), 8, dt);
      const back = u < 0.8 && p.brake > 0.1 && p.gas < 0.1, grip = GRIP[p.kind] ?? 0.7;
      if (p.air < 0.12) {
        const power = p.gas * 9.6 * grip * (1 - clamp(u / 54) ** 2) * (u < -0.5 ? 1.6 : 1), slow = back ? -p.brake * 4.6 * clamp(1 + u / 9) : -p.brake * 12.5 * grip * clamp(u * 2, -1, 1), roll = -u * (0.016 + (p.kind === 'grass' ? 0.16 : p.kind === 'gravel' ? 0.05 : 0)) - u * abs(u) * 0.0016 - (p.gas + p.brake < 0.1 ? clamp(u, -1, 1) * 0.9 : 0);
        const hill = Math.sin(p.pitch) * 9.6; u += (power + slow + roll + hill - (p.hand ? clamp(u, -1, 1) * 5 * grip : 0)) * dt;
        // Side forces at both axles from how far each slides.
        const a = 1.2, b = 1.26, quick = max(2.4, abs(u)), front = Math.atan2(v + p.spin * a, quick) + p.steer * (u < 0 ? -1 : 1), rear = Math.atan2(v - p.spin * b, quick), loose = p.hand ? 0.34 : 1 - p.gas * clamp(abs(p.slip) * 1.2, 0, 0.3);
        const most = 10.6 * grip, curve = (s, m) => -m * sin(1.5 * Math.atan(9 * s)), Ff = curve(front, most), Fr = curve(rear, most * 1.07 * loose);
        v += ((Ff + Fr) / 2 - p.spin * u) * dt; p.spin += (Ff * a - Fr * b) / 2 / 1.35 * dt; const calm = clamp(1 - abs(u) / 3); p.spin = lerp(p.spin, -u * Math.tan(p.steer) / BASE, calm * clamp(10 * dt)); v *= 1 - calm * clamp(8 * dt); p.spin *= 1 - 0.6 * dt; p.slip = clamp(rear * clamp(abs(u) / 5), -1.2, 1.2);
        swayV += (-(Ff + Fr) / 2 * 0.055 - p.sway * 90 - swayV * 11) * dt; diveV += ((power + slow) * 0.06 - p.dive * 90 - diveV * 11) * dt;
      } else { p.slip = 0; swayV += (-p.sway * 60 - swayV * 8) * dt; diveV += (-p.dive * 60 - diveV * 8) * dt; }
      p.sway += swayV * dt; p.dive += diveV * dt;
      p.yaw = wrap(p.yaw + p.spin * dt); p.vx = u * fx + v * fz; p.vz = u * fz - v * fx; p.x += p.vx * dt; p.z += p.vz * dt; p.speed = u; p.wheel += u / 0.33 * dt;
      // Three circles along the car meet walls, trees and other cars.
      for (const at of [1.45, 0, -1.45]) {
        const c = { x: p.x + sin(p.yaw) * at, z: p.z + cos(p.yaw) * at }, met = see.push(c, 0.84, p.y + 0.34, p.y + 1.2); if (!met) continue;
        p.x = c.x - sin(p.yaw) * at; p.z = c.z - cos(p.yaw) * at; const into = p.vx * met.nx + p.vz * met.nz; if (into < 0) { p.vx -= met.nx * into * 1.22; p.vz -= met.nz * into * 1.22; p.spin += (met.nx * cos(p.yaw) - met.nz * sin(p.yaw)) * at * into * -0.16; if (into < -2) { emit('crash', met.item.kind, clamp(-into / 14)); diveV -= into * 0.1; } }
      }
      const f = see.floor(p.x, p.z, p.y + 0.6, 0), goal = seat(clamp(dt * 14));
      if (p.y > goal + 0.07) { p.vy -= G * 0.8 * dt; p.y += p.vy * dt; p.air += dt; if (p.y <= goal) { if (p.vy < -3) { emit('thud', f.kind, clamp(-p.vy / 10)); diveV += p.vy * 0.12; } p.y = goal; p.vy = 0; p.air = 0; } }
      else { const vy = (goal - p.y) / dt; p.vy = clamp(lerp(p.vy, vy, clamp(dt * 20)), -6, 7); p.y = goal; p.air = 0; }
      p.kind = f.kind; const s = abs(u), tops = [0, 9, 17, 26, 36, 56]; let g = 1; while (g < 5 && s > tops[g] * (p.gear > g ? 0.82 : 1)) g++; if (g !== p.gear && u > 1) emit('gear', g); p.gear = u < -0.5 ? -1 : g;
      const base = p.gear < 0 ? s / 9 : s / tops[g]; p.rpm = ease(p.rpm, clamp(0.14 + base * 0.8 + p.gas * 0.08 + (p.hand || abs(p.slip) > 0.25 ? p.gas * 0.2 : 0)), 9, dt);
      if (land.ground(p.x, p.z) < -0.7 && p.y < -0.6) emit('splash');
    }
    return { p, step, reset };
  }

  return Object.freeze({ senses, walker, board, car, flick, TRICKS, wrap, turnTo, ease, clamp, lerp, smooth });
});
