/* The lot outside GOSTBUSTERS: a wet evening in a small Pacific Northwest
   town. Cedar shingles, timber posts and river rock, an espresso hut, a fuel
   stop, firs and a snow-covered volcano. Brands of the time are lettered in
   plain type and their usual colours, without anybody's logo.
   Everything is drawn from fixed seeds. A second, upside-down copy of the lot
   lies under the asphalt, which lets it through where it is wet. */
(() => {
  'use strict';

  const GROUND = -0.108;
  // The paved lot (west, south, east, north) and the road out (middle, half width).
  const PAVED = [-16.7, -20.2, 35.5, 34.2], ROAD = [17.5, 3.4];
  // Match the signed distances of the asphalt shader. A single z cutoff
  // misses trees at the side loading lane, the wash extension and the bend.
  function vergeGap(x,z,highway){
    const outside=(a,b,c,d)=>Math.max(a-x,x-c,b-z,z-d);
    return Math.min(outside(...PAVED),outside(-20.02,24.36,27.42,49.54),
      outside(30.42,-4.28,45.86,11.24),outside(10.1,-24.75,25.9,-15.59),
      Math.max(PAVED[2]-x,Math.abs(highway.offset(x,z))-ROAD[1]));
  }
  const FOG = '#76869a';

  function dice(seed) {
    return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  }

  // --- Painted maps --------------------------------------------------------
  function mix(a, b, t, alpha = 1) {
    const p = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const x = p(a), y = p(b);
    return 'rgba(' + x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',') + ',' + alpha + ')';
  }

  // One painted fir: a trunk and drooping whorls that widen toward the ground.
  function fir(ctx, x, base, height, random, dark, light, lean = 0) {
    const width = height * (0.16 + random() * 0.03);
    ctx.strokeStyle = dark;
    ctx.lineCap = 'round';
    ctx.lineWidth = height * 0.014;
    ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + lean, base - height); ctx.stroke();
    const whorls = 46;
    for (let i = 0; i < whorls; i++) {
      const t = (i + 0.3) / whorls, y = base - height * (1 - t * 0.94);
      const reach = width * Math.pow(t, 0.82) * (0.7 + random() * 0.45);
      const cx = x + lean * (1 - t);
      for (let k = 0; k < 10; k++) {
        const side = k % 2 ? 1 : -1, length = reach * (0.35 + random() * 0.7), drop = length * (0.3 + random() * 0.4);
        ctx.strokeStyle = random() > 0.66 ? light : dark;
        ctx.lineWidth = height * (0.004 + random() * 0.006);
        ctx.beginPath();
        ctx.moveTo(cx, y);
        ctx.quadraticCurveTo(cx + side * length * 0.6, y + drop * 0.2, cx + side * length, y + drop);
        ctx.stroke();
        // Hanging needles give the ragged outline.
        for (let n = 0; n < 8; n++) {
          const s = 0.2 + random() * 0.8;
          ctx.lineWidth = height * 0.0035;
          ctx.beginPath();
          ctx.moveTo(cx + side * length * s, y + drop * s * s);
          ctx.lineTo(cx + side * length * (s + 0.04), y + drop * s * s + height * (0.01 + random() * 0.022));
          ctx.stroke();
        }
      }
    }
  }

  function sky(ctx, w, h) {
    const random = dice(1980);
    const air = ctx.createLinearGradient(0, 0, 0, h);
    air.addColorStop(0, '#4b5b70'); air.addColorStop(0.36, '#6b7c90'); air.addColorStop(0.62, '#98a1ad');
    air.addColorStop(0.74, '#c9ab9b'); air.addColorStop(0.82, '#dcb08c'); air.addColorStop(1, '#8b93a0');
    ctx.fillStyle = air; ctx.fillRect(0, 0, w, h);
    // Broken stratus, lit from below by the last light.
    for (let i = 0; i < 1500; i++) {
      const y = Math.pow(random(), 0.8) * h * 0.74, low = y / h, size = (40 + random() * 250) * (0.7 + low * 0.5) * (w / 4096), x = random() * w;
      const tone = random();
      const pair = tone > 0.55 ? ['#66778c', '#9a9ca6'] : tone > 0.22 ? ['#3f4e62', '#6f7c8f'] : ['#8c9bad', '#f0c8aa'];
      ctx.save();
      ctx.translate(x, y); ctx.scale(1, 0.2 + random() * 0.24);
      const puff = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
      puff.addColorStop(0, mix(...pair, low, 0.3)); puff.addColorStop(1, mix(...pair, low, 0));
      ctx.fillStyle = puff; ctx.fillRect(-size, -size, size * 2, size * 2);
      ctx.restore();
    }
    // The volcano stands alone above the foothills.
    const peak = w * 0.43, top = h * 0.43, foot = h * 0.82, half = w * 0.098;
    const outline = [[-1, 1], [-0.72, 0.8], [-0.46, 0.52], [-0.27, 0.27], [-0.13, 0.09], [-0.06, 0.02], [0.03, 0], [0.09, 0.035], [0.16, 0.13], [0.31, 0.33], [0.5, 0.57], [0.75, 0.82], [1, 1]];
    const trace = () => { ctx.beginPath(); outline.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](peak + x * half, top + y * (foot - top))); ctx.closePath(); };
    const snow = ctx.createLinearGradient(peak - half * 0.5, 0, peak + half * 0.6, 0);
    snow.addColorStop(0, '#e6c8ba'); snow.addColorStop(0.45, '#c3bfc9'); snow.addColorStop(1, '#7f8ca3');
    trace(); ctx.fillStyle = snow; ctx.fill();
    ctx.save(); trace(); ctx.clip();
    for (let ridge = 0; ridge < 34; ridge++) {
      const lean = (ridge / 33) * 2 - 1 + (random() - 0.5) * 0.08, start = random() * 0.16;
      let x = peak + lean * half * start, y = top + start * (foot - top);
      for (let k = 0; k < 26 && y < foot; k++) {
        const step = (foot - top) / 24, nx = x + lean * half / 24 + (random() - 0.5) * half * 0.03, t = (y - top) / (foot - top), wide = half * (0.012 + t * 0.05);
        // The lee side of every ridge is in shade, and rock shows low down.
        ctx.fillStyle = mix('#8c99b0', '#4c5a70', t, 0.16 + t * 0.4);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, y + step); ctx.lineTo(nx + wide * (1 + random()), y + step); ctx.lineTo(x + wide, y); ctx.fill();
        ctx.fillStyle = 'rgba(255,236,224,' + 0.2 * (1 - t) + ')';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, y + step); ctx.lineTo(nx - wide * 0.8, y + step); ctx.lineTo(x - wide * 0.5, y); ctx.fill();
        for (let n = 0; n < t * 7; n++) {
          const rx = nx + (random() - 0.5) * wide * 6, ry = y + random() * step, size = wide * (0.1 + random() * 0.35);
          ctx.fillStyle = mix('#66748a', '#3e4b5e', random(), 0.5); ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx + lean * size * 2 + size, ry + size * 3); ctx.lineTo(rx + lean * size * 2 - size * 0.3, ry + size * 2.2); ctx.fill();
        }
        x = nx; y += step;
      }
    }
    const haze = ctx.createLinearGradient(0, top, 0, foot);
    haze.addColorStop(0.2, '#a9a3a900'); haze.addColorStop(0.95, '#b9a9a6');
    ctx.fillStyle = haze; ctx.fillRect(peak - half, top, half * 2, foot - top);
    ctx.restore();
    // Four ridges of timber, with mist lying in the valleys between them.
    ['#8d97a5', '#6d7c8c', '#4d5f6b', '#2f434a'].forEach((color, layer) => {
      const at = h * (0.735 + layer * 0.045);
      const ridge = (x) => at + Math.sin(x * 0.0031 + layer * 2.1) * h * 0.028 + Math.sin(x * 0.0093 + layer) * h * 0.011;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w + 6; x += 6) ctx.lineTo(x, ridge(x));
      ctx.lineTo(w, h); ctx.fill();
      for (let x = 0; x < w; x += 3 + layer * 2.2) {
        const size = (5 + layer * 7) * (0.55 + random());
        ctx.beginPath(); ctx.moveTo(x, ridge(x) + 3); ctx.lineTo(x + size * 0.17, ridge(x) - size); ctx.lineTo(x + size * 0.34, ridge(x) + 3); ctx.fill();
      }
      const mist = ctx.createLinearGradient(0, at, 0, at + h * 0.075);
      mist.addColorStop(0, '#b3b9c000'); mist.addColorStop(1, layer < 3 ? '#b3b9c0b0' : FOG);
      ctx.fillStyle = mist; ctx.fillRect(0, at, w, h * 0.076);
    });
    ctx.fillStyle = FOG; ctx.fillRect(0, h * 0.945, w, h * 0.06);
  }

  function shingles(ctx, w, h) {
    const random = dice(64), rows = 8, tall = h / rows;
    ctx.fillStyle = '#4a3b30'; ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < rows; row++) {
      for (let x = -20; x < w;) {
        const wide = 20 + random() * 34, shade = random();
        const color = mix('#5a4636', shade > 0.8 ? '#8d8072' : '#7a5f48', random());
        ctx.fillStyle = color; ctx.fillRect(x, row * tall, wide - 2, tall - 3 + random() * 2);
        ctx.fillStyle = '#1c140f88'; ctx.fillRect(x + wide - 2, row * tall, 2, tall);
        ctx.globalAlpha = 0.16;
        for (let i = 0; i < 6; i++) { ctx.fillStyle = random() > 0.5 ? '#231a14' : '#b39a80'; ctx.fillRect(x + random() * wide, row * tall, 1, tall); }
        ctx.globalAlpha = 1;
        x += wide;
      }
      const drop = ctx.createLinearGradient(0, row * tall, 0, row * tall + tall * 0.3);
      drop.addColorStop(0, '#0b0806b0'); drop.addColorStop(1, '#0b080600');
      ctx.fillStyle = drop; ctx.fillRect(0, row * tall, w, tall * 0.3);
    }
    for (let i = 0; i < 190; i++) {
      const size = 2 + random() * 9;
      ctx.fillStyle = random() > 0.4 ? '#56663a66' : '#75824d55';
      ctx.beginPath(); ctx.ellipse(random() * w, Math.ceil(random() * rows) * tall - random() * 8, size * 1.6, size * 0.6, 0, 0, 7); ctx.fill();
    }
  }

  function cedar(ctx, w, h) {
    const random = dice(17), boards = 8, wide = w / boards;
    for (let i = 0; i < boards; i++) {
      ctx.fillStyle = mix('#6b4a33', '#93694a', random()); ctx.fillRect(i * wide, 0, wide, h);
      for (let k = 0; k < 60; k++) {
        ctx.fillStyle = random() > 0.5 ? '#2d1c1230' : '#d6a77b22';
        ctx.fillRect(i * wide + random() * wide, random() * h, 1 + random(), 30 + random() * h * 0.6);
      }
      ctx.fillStyle = '#1b110bcc'; ctx.fillRect(i * wide, 0, 3, h);
      ctx.fillStyle = '#ffffff16'; ctx.fillRect(i * wide + 3, 0, 2, h);
    }
  }

  function rock(ctx, w, h) {
    const random = dice(88);
    ctx.fillStyle = '#3b3a38'; ctx.fillRect(0, 0, w, h);
    const tones = ['#7d7a74', '#918b80', '#676a6d', '#a09a8e', '#70685d', '#85888a'];
    for (let i = 0; i < 420; i++) {
      const x = random() * w, y = random() * h, a = 12 + random() * 24, b = a * (0.55 + random() * 0.35), turn = random() * 3, tone = tones[i % 6];
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx < -a || x + dx > w + a || y + dy < -a || y + dy > h + a) continue;
        ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(turn);
        ctx.fillStyle = '#1e1d1c'; ctx.beginPath(); ctx.ellipse(1, 3, a + 2, b + 2, 0, 0, 7); ctx.fill();
        const lit = ctx.createRadialGradient(-a * 0.3, -b * 0.4, 1, 0, 0, a);
        lit.addColorStop(0, mix(tone, '#ffffff', 0.22)); lit.addColorStop(1, mix(tone, '#15140f', 0.42));
        ctx.fillStyle = lit; ctx.beginPath(); ctx.ellipse(0, 0, a, b, 0, 0, 7); ctx.fill();
        ctx.restore();
      }
    }
  }

  function concrete(ctx, w, h) {
    const random = dice(5);
    ctx.fillStyle = '#86857f'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16000; i++) {
      ctx.fillStyle = random() > 0.5 ? '#5d5d5a2e' : '#b5b3ab2e';
      ctx.fillRect(random() * w, random() * h, 1 + random() * 2, 1 + random() * 2);
    }
    for (let i = 0; i < 26; i++) {
      const x = random() * w, y = random() * h, r = 10 + random() * 70;
      const stain = ctx.createRadialGradient(x, y, 0, x, y, r);
      stain.addColorStop(0, '#3c3f4340'); stain.addColorStop(1, '#3c3f4300');
      ctx.fillStyle = stain; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    ctx.fillStyle = '#33343688'; ctx.fillRect(0, 0, w, 4); ctx.fillRect(0, 0, 4, h);
  }

  function asphalt(ctx, w, h) {
    const random = dice(101);
    ctx.fillStyle = '#34373b'; ctx.fillRect(0, 0, w, h);
    const stones = ['#23262a', '#454a4f', '#5a5f63', '#2b2e32', '#3b3f44', '#6d7072'];
    for (let i = 0; i < 52000; i++) {
      ctx.globalAlpha = 0.25 + random() * 0.55;
      ctx.fillStyle = stones[Math.floor(random() * 6)];
      const size = 1 + random() * 2.6;
      ctx.fillRect(random() * w, random() * h, size, size);
    }
    ctx.globalAlpha = 1;
  }

  // Paint, patches and cracks over the whole lot. Alpha is coverage.
  function lot(ctx, w, h, size) {
    const random = dice(415);
    const X = (x) => ((x - size.x0) / size.w) * w, Z = (z) => ((z - size.z0) / size.d) * h, m = w / size.w;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = random() > 0.5 ? '#1f222680' : '#4b4f5270';
      ctx.fillRect(X(-18 + random() * 40), Z(9 + random() * 14), (1 + random() * 3.5) * m, (0.8 + random() * 2) * m);
    }
    const line = (x0, z0, x1, z1, wide = 0.1, color = '#d9d6c8') => {
      ctx.strokeStyle = color; ctx.lineWidth = wide * m; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(X(x0), Z(z0)); ctx.lineTo(X(x1), Z(z1)); ctx.stroke();
    };
    // Nose-in stalls on the video store side. Parallel stalls facing
    // west at the shops leave a clear lane for the wagon's reverse arc.
    const faded='#e4decad9', amber='#d99d39df';
    for(let i=-4;i<=3;i++)line(i*2.75,10.15,i*2.75,15.48,.094,faded);
    for(const x of [-9.52,-3.04,5.49,11.96,18.43]){
      line(x,21.56,x,24.39,.092,faded);
      if(x!==-3.04&&x!==18.43)line(x,21.56,x+6.47,21.56,.085,faded);
    }
    for(let i=-2;i<=2;i++)line(9.77,i*2.75,15.06,i*2.75,.093,faded);
    for(const z of [26.57,29.32])line(22.91,z,28.56,z,.094,faded);
    line(22.91,26.57,22.91,29.32,.094,faded);
    line(-15.92,10.08,3.19,10.08,.115,'#a03726');
    line(5.67,10.08,9.46,10.08,.115,'#a03726');
    // Clear walkway between the shops, beyond the tape-return posts.
    for(let i=0;i<18;i++){
      const z=10.41+i*.812;
      line(3.64,z,5.22,z,.331,'#cecab69c');
    }
    for(let i=0;i<7;i++)line(-2.9+i*.63,22.02,-1.61+i*.63,24.44,.092,amber);
    line(-3.04,21.56,2.55,21.56,.11,amber);
    // The one-way coffee queue fits between the planter and west counter.
    // Keep the bypass and the striped landing clear of the through lane.
    for(const x of [11.79,14.56])line(x,10.56,x,15.58,.076,amber);
    line(11.79,10.56,11.63,9.81,.076,amber);
    line(14.56,10.56,14.89,9.81,.076,amber);
    line(11.84,14.47,14.49,14.47,.137,faded);
    for(let i=0;i<4;i++)line(18.43,13.92+i*.47,19.14,13.21+i*.47,.087,amber);
    line(18.43,15.48,19.14,14.77,.076,amber);
    line(19.14,13.21,19.14,14.77,.076,amber);
    for(const [x,z,turn] of [[-5.8,17.04,Math.PI],[8.03,19.56,0],[23.41,16.76,Math.PI],[17.72,3.42,Math.PI/2],[13.18,11.88,Math.PI/2]]){
      ctx.save();ctx.translate(X(x),Z(z));ctx.rotate(turn);ctx.scale(m,m);ctx.fillStyle=faded;
      ctx.fillRect(-1.22,-.081,1.5,.162);ctx.beginPath();ctx.moveTo(.24,-.382);
      ctx.lineTo(1.07,0);ctx.lineTo(.24,.382);ctx.fill();ctx.restore();
    }
    for(const x of [10.5,15.5,20.5,25.5])line(x,-15.96,x,-10.12,.121,amber);
    for(const x of [13,18,23]){
      ctx.save();ctx.translate(X(x),Z(-12.35));ctx.font='bold '+(.83*m)+'px Arial';
      ctx.textAlign='center';ctx.fillStyle=faded;ctx.fillText('0'+Math.round((x-9.2)/4.2),0,0);ctx.restore();
      line(x-1.45,-14.35,x+1.45,-14.35,.136,faded);
    }
    window.GosterCedarService.paint({ctx,X,Z,m,line,amber,faded});
    // Tyres have worn the paint.
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 5200; i++) { ctx.globalAlpha = 0.3 + random() * 0.6; ctx.fillRect(random() * w, random() * h, 1 + random() * 5, 1 + random() * 3); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 34; i++) {
      let x = random() * w, y = random() * h, turn = random() * 6.3;
      ctx.strokeStyle = '#121417'; ctx.lineWidth = 1 + random() * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 18; k++) { turn += (random() - 0.5) * 1.1; x += Math.cos(turn) * 13; y += Math.sin(turn) * 13; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // Oil blooms outwards from a cluster of drips. Small variations in
    // alignment and wheel path keep the empty stalls from repeating.
    for(const row of [0,1])for(let i=-4;i<=2;i++){
      if((row&&i!==-3&&i!==1&&i!==2)||(!row&&i===1))continue;
      const cx=(row?(i===-3?-6.3:i===1?8.72:15.22):2.75*(i+.5))+random()*.42-.21;
      if(random()>.26){
        const x=X(cx+random()*.37-.185), y=Z((row?22.4:11.65)+random()*.85-.425);
        const r=(.1+.33*random())*m;
        for(let k=0;k<55;k++){
          const a=random()*Math.PI*2,t=r*random()**1.7;
          ctx.globalAlpha=.08+.21*random();
          ctx.fillStyle=k%4?'#171415':'#32312d';
          ctx.beginPath();
          ctx.ellipse(x+Math.cos(a)*t*.83,y+Math.sin(a)*t*1.23,.66+r*.27*random(),.45+r*.315*random(),a,0,Math.PI*2);
          ctx.fill();
        }
      }
      if(row)continue;
      const turn=random()>.5?-1:1,end=15.4,start=11.7;
      for(const side of [-1,1]){
        const x=cx+side*.782;
        for(let k=0;k<9;k++){
          const d=x+(k-4)*.021;
          ctx.globalAlpha=.016+.065*random();
          ctx.lineWidth=(.014+.023*random())*m;ctx.strokeStyle='#0d100e';
          ctx.beginPath();ctx.moveTo(X(d),Z(start+random()*.83-.415));
          ctx.bezierCurveTo(X(d),Z(end),X(d+.12*turn),Z(17.67),X(d+turn*3.71),Z(17.21+side*.781));
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  // White is standing water, dark is merely damp.
  // Needles, leaves and moss on the forest floor.
  function litter(ctx, w, h) {
    const random = dice(612);
    ctx.fillStyle = '#2c2c20'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      ctx.save(); ctx.translate(random() * w, random() * h); ctx.rotate(random() * 7);
      ctx.globalAlpha = 0.25 + random() * 0.5; ctx.fillStyle = ['#4a4a2a', '#5a4528', '#2f3b22', '#6b5a38', '#1b1c14'][Math.floor(random() * 5)];
      ctx.fillRect(0, 0, 3 + random() * 9, 1 + random() * 2.4); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function water(ctx, w, h) {
    const random = dice(212);
    ctx.fillStyle = '#1c1c1c'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 260; i++) {
      const r = 14 + random() * 74, level = Math.round(18 + random() * 46), x = random() * w, y = random() * h, flat = 0.55 + random() * 0.4;
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx < -r * 1.5 || x + dx > w + r * 1.5 || y + dy < -r || y + dy > h + r) continue;
        ctx.save(); ctx.translate(x + dx, y + dy); ctx.scale(1.5, flat);
        const pool = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
        pool.addColorStop(0, 'rgb(' + [level, level, level] + ')'); pool.addColorStop(1, 'rgb(0,0,0)');
        ctx.fillStyle = pool; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // Shop interiors in one-point perspective, seen through the front glass.
  function interior(kind, wall, seed) {
    return (ctx, w, h) => {
      const random = dice(seed), l = w * 0.2, r = w * 0.8, t = h * 0.27, b = h * 0.74;
      const plane = (points, color) => { ctx.fillStyle = color; ctx.beginPath(); points.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y)); ctx.fill(); };
      const fill = (color, x, y, wide, tall) => { ctx.fillStyle = color; ctx.fillRect(x, y, wide, tall); };
      plane([[0, 0], [w, 0], [r, t], [l, t]], '#efe9d6');
      plane([[0, h], [w, h], [r, b], [l, b]], kind === 'laundry' ? '#a7aea8' : '#7c6551');
      plane([[0, 0], [l, t], [l, b], [0, h]], mix(wall, '#3a2d22', 0.35));
      plane([[w, 0], [r, t], [r, b], [w, h]], mix(wall, '#3a2d22', 0.28));
      fill(wall, l, t, r - l, b - t);
      for (const s of [0.16, 0.5, 0.84]) for (const u of [0.28, 0.72]) {
        const x = w * (0.5 + (u - 0.5) * (1.45 - s * 0.75)), wide = w * (0.17 - s * 0.07);
        fill('#fffdf0', x - wide / 2, t * s - 3, wide, Math.max(3, (1 - s) * 15));
      }
      if (kind === 'food') {
        fill('#2b2522', w * 0.27, h * 0.31, w * 0.46, h * 0.13);
        for (let k = 0; k < 5; k++) {
          fill(['#d8843a', '#b9412f', '#e0b35a', '#7a9a4a', '#c8663a'][k], w * (0.285 + k * 0.09), h * 0.325, w * 0.034, h * 0.045);
          for (let j = 0; j < 3; j++) fill('#f5ecd2', w * (0.285 + k * 0.09), h * (0.385 + j * 0.016), w * (0.05 + random() * 0.02), 2.4);
        }
        fill('#8d2f25', w * 0.26, h * 0.56, w * 0.48, h * 0.18);
        fill('#d9c9a4', w * 0.25, h * 0.545, w * 0.5, h * 0.022);
        fill('#cfd6d6', w * 0.34, h * 0.48, w * 0.06, h * 0.065); fill('#cfd6d6', w * 0.6, h * 0.49, w * 0.04, h * 0.055);
        for (const x of [0.1, 0.36, 0.66, 0.92]) {
          fill('#4b2f20', w * (x - 0.07), h * 0.83, w * 0.14, h * 0.025); fill('#4b2f20', w * (x - 0.008), h * 0.84, w * 0.016, h * 0.16);
          for (const d of [-0.085, 0.085]) fill('#a3322a', w * (x + d - 0.018), h * 0.76, w * 0.036, h * 0.2);
          fill('#e8e0cc', w * (x - 0.01), h * 0.795, w * 0.01, h * 0.036);
        }
      } else if (kind === 'records') {
        const ink = ['#c8463a', '#e0a83a', '#3a7fa8', '#24252b', '#7b4a8d', '#4c8a5a', '#e6ddc8', '#d06a9a'], pick = () => ink[Math.floor(random() * 8)];
        for (let row = 0; row < 3; row++) for (let k = 0; k < 13; k++) fill(pick(), l + ((r - l) * (k + 0.1)) / 13, t + (b - t) * (0.06 + row * 0.21), (r - l) / 16, (b - t) * 0.17);
        for (let row = 0; row < 3; row++) {
          const y = h * (0.69 + row * 0.11), grow = 1 + row * 0.34;
          for (let k = 0; k < 24; k++) fill(pick(), w * 0.5 + (k - 12) * w * 0.03 * grow, y - h * 0.04 * grow, w * 0.026 * grow, h * 0.05 * grow);
          fill('#6f4c31', w * 0.5 - w * 0.37 * grow, y, w * 0.74 * grow, h * 0.05 * grow);
        }
      } else if (kind === 'laundry') {
        for (let row = 0; row < 2; row++) for (let k = 0; k < 9; k++) {
          const x = l + ((r - l) * (k + 0.5)) / 9, y = t + (b - t) * (0.3 + row * 0.42), s = (r - l) / 20;
          fill('#e9ece8', x - s * 0.92, y - s * 1.15, s * 1.84, s * 2.3);
          ctx.fillStyle = '#39434a'; ctx.beginPath(); ctx.arc(x, y + s * 0.15, s * 0.62, 0, 7); ctx.fill();
          ctx.strokeStyle = '#aab4b6'; ctx.lineWidth = 3; ctx.stroke(); fill('#c8463a', x + s * 0.3, y - s * 0.95, 5, 5);
        }
        for (let k = 0; k < 6; k++) { fill('#dd8a2e', w * (0.2 + k * 0.105), h * 0.83, w * 0.085, h * 0.028); fill('#dd8a2e', w * (0.2 + k * 0.105), h * 0.76, w * 0.085, h * 0.05); }
      } else if (kind === 'photo') {
        fill('#f5c21e', l, t, r - l, (b - t) * 0.16);
        ctx.fillStyle = '#b3261e'; ctx.font = '900 ' + h * 0.05 + 'px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('KODAK FILM', w / 2, t + (b - t) * 0.08, w * 0.5);
        for (let k = 0; k < 40; k++) fill(mix('#36566e', '#d9a66c', random()), l + ((r - l) * ((k % 10) + 0.14)) / 10, t + (b - t) * (0.22 + Math.floor(k / 10) * 0.12), (r - l) / 13, (b - t) * 0.09);
        fill('#d7d2c4', w * 0.24, h * 0.64, w * 0.52, h * 0.15); fill('#2e4a6b', w * 0.24, h * 0.76, w * 0.52, h * 0.05);
      } else {
        for (let k = 0; k < 5; k++) for (let row = 0; row < 5; row++) {
          const x = w * (0.23 + k * 0.116), y = h * (0.33 + row * 0.085);
          fill('#5d5145', x, y + h * 0.052, w * 0.105, h * 0.008);
          for (let n = 0; n < 9; n++) {
            const tall = h * (0.02 + random() * 0.03);
            fill(['#a83a2c', '#d8a73c', '#46617a', '#6b7d4b', '#d8d0bd'][Math.floor(random() * 5)], x + (n * w * 0.105) / 9, y + h * 0.052 - tall, w * 0.009, tall);
          }
        }
        fill('#6a4a33', w * 0.08, h * 0.74, w * 0.3, h * 0.14); fill('#2f5f48', w * 0.62, h * 0.72, w * 0.26, h * 0.17);
      }
      // Somebody is always in there.
      for (let k = 0; k < 2; k++) {
        const x = w * (0.3 + random() * 0.42), y = h * (0.66 + random() * 0.07), s = h * 0.15;
        ctx.fillStyle = ['#2d3c4c', '#7c3a34', '#5d6b4a'][Math.floor(random() * 3)]; ctx.beginPath(); ctx.ellipse(x, y + s * 0.55, s * 0.28, s * 0.6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#8c6650'; ctx.beginPath(); ctx.arc(x, y - s * 0.16, s * 0.15, 0, 7); ctx.fill();
        ctx.fillStyle = '#2a211c'; ctx.beginPath(); ctx.arc(x, y - s * 0.21, s * 0.155, Math.PI, 0); ctx.fill();
      }
      // Posters and hours on the glass, then the sky in the panes.
      for (const [x, y, s] of [[0.03, 0.42, 0.1], [0.145, 0.46, 0.075], [0.87, 0.4, 0.1]]) {
        fill(['#e8e1cd', '#e5c34a', '#d65a42'][Math.floor(random() * 3)], w * x, h * y, w * s, h * s * 2.6);
        for (let k = 0; k < 5; k++) fill('#2c3a52', w * (x + s * 0.12), h * (y + s * (0.3 + k * 0.42)), w * s * (0.4 + random() * 0.35), h * s * 0.16);
      }
      const glass = ctx.createLinearGradient(0, 0, w * 0.5, h);
      glass.addColorStop(0, '#9fb2c655'); glass.addColorStop(0.42, '#9fb2c612'); glass.addColorStop(0.5, '#9fb2c634'); glass.addColorStop(0.62, '#9fb2c608');
      fill(glass, 0, 0, w, h);
    };
  }

  // Lit channel letters on clear ground.
  // Two sale posters for each of the six shops, side by side.
  function posters(ctx, w, h) {
    const random = dice(404), cw = w / 6, ch = h / 2;
    [[['#b3201a', '#ffe9b8', 'LARGE', '$9.99', '2 TOPPINGS', 'Dine in or carry out'], ['#1f5c3a', '#fff3cf', 'LUNCH', 'BUFFET', '11 TO 2', 'All you care to eat $4.99']],
      [['#0f6b45', '#ffd23e', 'CRISP', 'BURRITO', '$1.99', 'Made fresh all day'], ['#e2571e', '#fff3cf', 'MEXI', 'FRIES', '99¢', 'Ask for extra dip']],
      [['#ffd400', '#c4161c', 'CDs', '$11.99', '3 FOR $30', 'New releases every Tuesday'], ['#141a3a', '#ff5aa8', 'MIDNIGHT', 'SALE', 'MONDAY', 'Doors open 11:30 pm']],
      [['#1d4fa0', '#ffffff', 'WASH', '75¢', 'DRY 25¢', 'Ten minutes a quarter'], ['#f1efe4', '#b3201a', 'LAST', 'WASH', '9 PM', 'Please empty your pockets']],
      [['#ffc400', '#b3140f', 'DOUBLE', 'PRINTS', 'FREE', 'With every roll this week'], ['#ffffff', '#c4161c', 'PASSPORT', 'PHOTOS', '$6.95', 'Ready while you wait']],
      [['#c4161c', '#ffffff', 'KEYS', 'CUT', '99¢', 'While you shop'], ['#f3ead2', '#1f5c3a', 'STORM', 'READY', 'SALE', 'Lamps, tarps, batteries']]].forEach((pair, i) => pair.forEach(([back, ink, a, b, c, under], row) => {
      ctx.save(); ctx.translate(i * cw, row * ch); ctx.beginPath(); ctx.rect(0, 0, cw, ch); ctx.clip();
      ctx.fillStyle = back; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = ink; ctx.lineWidth = 7; ctx.strokeRect(13, 13, cw - 26, ch - 26); ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      [a, b, c].forEach((line, k) => { let size = 150; do { size -= 4; ctx.font = (row ? '900 ' : 'italic 900 ') + size + 'px Arial Black, Arial'; } while (ctx.measureText(line).width > cw - 54 || size > 112); ctx.fillText(line, cw / 2, ch * (0.2 + k * 0.235)); });
      ctx.font = '700 17px Arial'; ctx.fillText(under, cw / 2, ch * 0.88, cw - 50);
      // Paper creases and curling tape.
      ctx.globalAlpha = 0.09; ctx.fillStyle = '#000'; for (let k = 0; k < 5; k++) ctx.fillRect(random() * cw, 0, 1.5, ch); ctx.fillRect(0, ch / 2, cw, 2); ctx.globalAlpha = 0.5; ctx.fillStyle = '#efe6c4'; ctx.fillRect(0, 0, 44, 18); ctx.fillRect(cw - 44, 0, 44, 18); ctx.restore();
    }));
  }

  // OPEN in bent glass tube, with the glow it throws on the pane.
  function neon(ctx, w, h) {
    ctx.clearRect(0, 0, w, h); ctx.lineJoin = ctx.lineCap = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 118px Arial Rounded MT Bold, Arial';
    for (const [color, line, blur] of [['#ff2a1e', 15, 34], ['#ff4c3a', 9, 12], ['#ffd9cf', 3.4, 0]]) { ctx.shadowColor = '#ff2a1e'; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = line; ctx.strokeText('OPEN', w / 2, h / 2 + 6); }
    for (const [color, line, blur] of [['#2a7bff', 13, 30], ['#5fa4ff', 8, 10], ['#e4f0ff', 3, 0]]) { ctx.shadowColor = '#2a7bff'; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = line; ctx.beginPath(); ctx.roundRect(24, 24, w - 48, h - 48, 46); ctx.stroke(); }
    ctx.shadowBlur = 0;
  }

  // What stands in each shop window, built from simple shapes.
  function dress(shop, i, u, l, r, { redSeat, oak, ink, cloth, mustard, teal, chromed, plaster, glow }) {
    const random = dice(800 + i), put = (x, y, d, w, h, t, mat) => shop.box(x, y, d, w, h, t, mat);
    const table = (x, d, top, size = 0.72) => { put(x, 0.76, d, size, 0.035, 0.62, top); put(x, 0.74, d, size - 0.02, 0.02, 0.6, ink); put(x, 0.43, d, 0.07, 0.62, 0.07, chromed); put(x, 0.125, d, 0.4, 0.03, 0.36, ink); };
    if (i === 0) for (const x of [l + 0.85, r - 2.15, r - 0.75]) {
      table(x, -0.62, cloth); for (const e of [-1, 1]) if (Math.abs(x + e * 0.62 - u) < 3.05) { put(x + e * 0.6, 0.36, -0.62, 0.36, 0.16, 0.95, redSeat); put(x + e * 0.75, 0.78, -0.62, 0.1, 1.0, 0.95, redSeat); put(x + e * 0.75, 1.3, -0.62, 0.12, 0.05, 0.97, oak); }
      put(x - 0.14, 0.83, -0.8, 0.05, 0.11, 0.05, redSeat); put(x - 0.06, 0.82, -0.8, 0.045, 0.09, 0.045, cloth); put(x + 0.12, 0.86, -0.78, 0.07, 0.17, 0.07, glow('#7a1a12', 0.1, 0.5));
      // A stained glass lamp over the table.
      put(x, 2.5, -0.62, 0.012, 0.7, 0.012, ink); for (let k = 0; k < 5; k++) put(x, 2.13 - k * 0.035, -0.62, 0.14 + k * 0.075, 0.034, 0.14 + k * 0.075, k % 2 ? mustard : glow('#b3201a', 0.3, 1.1));
    }
    if (i === 1) { for (const x of [l + 1.0, r - 2.1, r - 0.95]) { table(x, -0.66, mustard, 0.8); put(x - 0.2, 0.81, -0.75, 0.1, 0.09, 0.07, ink); put(x + 0.16, 0.79, -0.6, 0.3, 0.015, 0.22, teal); put(x + 0.2, 0.84, -0.66, 0.07, 0.1, 0.07, cloth); for (const e of [-1, 1]) { put(x + e * 0.56, 0.47, -0.66, 0.36, 0.04, 0.38, teal); put(x + e * 0.73, 0.8, -0.66, 0.03, 0.4, 0.38, teal); put(x + e * 0.56, 0.28, -0.66, 0.05, 0.36, 0.05, chromed); } } }
    if (i === 2) for (const [x, w] of [[l + 0.85, 1.2], [r - 1.5, 2.5]]) {
      put(x, 0.5, -0.7, w, 0.8, 0.62, oak); put(x, 0.91, -0.7, w + 0.04, 0.03, 0.66, ink);
      // Sleeves leaning in the bins, with a divider card now and then.
      const inks = ['#b3201a', '#1d4fa0', '#e2b21f', '#f1efe4', '#22252b', '#5a2a7a', '#1f6b46', '#d9702a'].map((c) => glow(c, 0.5, 0.35));
      for (let k = 0; k * 0.34 < w - 0.3; k++) for (let n = 0; n < 11; n++) put(x - w / 2 + 0.2 + k * 0.34, 1.0 + (n % 5 !== 3 ? 0 : 0.045) + random() * 0.015, -0.46 - n * 0.048, 0.3, 0.28, 0.011, n % 5 !== 3 ? inks[Math.floor(random() * 8)] : plaster);
    }
    if (i === 3) { for (const x of [l + 0.55, l + 1.05, r - 2.6]) { put(x, 0.78, -0.16, 0.2, 0.26, 0.09, glow(['#e2571e', '#1d4fa0', '#e2b21f'][Math.round(Math.abs(x * 7)) % 3], 0.5, 0.4)); } put(r - 1.5, 0.82, -0.75, 1.7, 0.05, 0.6, cloth); for (const e of [-0.75, 0.75]) put(r - 1.5 + e, 0.46, -0.75, 0.05, 0.7, 0.5, chromed); for (let k = 0; k < 5; k++) put(r - 2.0, 0.87 + k * 0.05, -0.75, 0.42 - k * 0.02, 0.045, 0.32, [teal, cloth, redSeat, plaster, mustard][k]); }
    if (i === 4) { for (const [x, w] of [[l + 0.85, 1.2], [r - 1.6, 2.4]]) { put(x, 0.5, -0.6, w, 0.76, 0.5, cloth); put(x, 0.9, -0.6, w + 0.03, 0.03, 0.54, mustard); for (let k = 0; k * 0.15 < w - 0.25; k++) { const at = x - w / 2 + 0.14 + k * 0.15; put(at, 0.965, -0.42, 0.1, 0.1, 0.045, k % 3 ? mustard : redSeat); if (k % 2) put(at, 1.065, -0.42, 0.1, 0.1, 0.045, k % 3 ? redSeat : mustard); } } }
    if (i === 5) { for (const x of [r - 2.4, r - 1.5]) { for (const y of [0.5, 1.05, 1.6]) { put(x, y, -0.95, 0.86, 0.03, 0.4, ink); for (let k = 0; k < 5; k++) put(x - 0.33 + k * 0.165, y + 0.115, -0.9, 0.14, 0.2, 0.14, [chromed, redSeat, chromed, teal, mustard][(k + Math.round(y * 4)) % 5]); } for (const e of [-0.42, 0.42]) put(x + e, 0.98, -0.95, 0.03, 1.75, 0.4, chromed); } }
  }

  function letters(text, color, style = '900') {
    return (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      let size = h * 0.62;
      ctx.font = style + ' ' + size + 'px Arial';
      size *= Math.min(1, (w * 0.9) / ctx.measureText(text).width);
      ctx.font = style + ' ' + size + 'px Arial';
      ctx.shadowColor = color; ctx.shadowBlur = h * 0.16;
      ctx.strokeStyle = '#1a1512'; ctx.lineWidth = size * 0.13; ctx.strokeText(text, w / 2, h * 0.53);
      ctx.shadowBlur = 0;
      ctx.fillStyle = color; ctx.fillText(text, w / 2, h * 0.53);
      ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = size * 0.022; ctx.strokeText(text, w / 2, h * 0.53);
    };
  }

  // Drops and trails on the outside of the front glass.
  function rain(ctx, w, h) {
    const random = dice(72);
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      const x = random() * w, y = random() * h, r = 0.8 + Math.pow(random(), 5) * 6;
      ctx.fillStyle = 'rgba(20,30,44,0.26)'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.2, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(236,244,255,0.42)'; ctx.beginPath(); ctx.ellipse(x - r * 0.15, y + r * 0.45, r * 0.6, r * 0.4, 0, 0, 7); ctx.fill();
    }
    for (let i = 0; i < 20; i++) {
      let x = random() * w;
      const y = random() * h * 0.7, length = 40 + random() * 190;
      ctx.strokeStyle = 'rgba(226,238,252,0.07)'; ctx.lineWidth = 2 + random() * 3;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 1; k < 8; k++) { x += (random() - 0.5) * 5; ctx.lineTo(x, y + (length * k) / 8); }
      ctx.stroke();
    }
  }

  // --- Building ------------------------------------------------------------
  // What wet paint and glass outside reflect: dusk above, dark trees, the row of
  // lit stores on one side and this shop on the other.
  function surroundings(piece, inside, dome) {
    // With the photographed dusk only the lights of the strip are added.
    if (!dome) {
    piece(0, 0, 0, 60, 40, 60, '#2c3a4d', 1, inside);
    piece(0, 14, 0, 58, 8, 58, '#64788f', 0.9);
    piece(0, -9, 0, 58, 8, 58, '#0d1218', 1);
    for (const [x, z, w, d] of [[0, 29, 58, 1], [29, 0, 1, 58], [-29, 0, 1, 58]]) piece(x, 2, z, w, 7, d, '#101a1a', 1);
    } else piece(0, -9, 0, 58, 8, 58, '#12171d', 1);
    for (let i = -3; i <= 3; i++) { piece(i * 4.6, 0.4, 14, 3.6, 1.9, 0.2, '#ffe0ac', 2.6); piece(i * 4.6, 2.2, 13.8, 2.6, 0.45, 0.2, ['#ff5a48', '#ffb04a', '#66b4ff'][(i + 3) % 3], 3); }
    piece(0, 0.6, -12, 17, 2.6, 0.2, '#ffc987', 2.4);
    for (const [x, z] of [[-6, 4], [6, 4], [12, -5]]) piece(x, 9, z, 1.6, 0.2, 0.7, '#ffd8a0', 30);
  }

  function build({ THREE, scene, own, box, sheet, texture, pictured, shadowMaterial, frontGlass, light }) {
    const random = dice(1999), clock = { value: 0 }, shiny = [], models = window.GosterStoreModels;
    scene.fog = new THREE.FogExp2(FOG, 0.0125);
    const riverHour = {value:18.35};
    const sun = { value: 0.2 }, duskLight = { value: 0.5 }, showers = { value: 1 }, haze = { value: scene.fog.color };
    const traffic = { value: new THREE.Vector4(100, 100, 0, 0) };
    const finishes = new Map();
    // Look back at the actual storefronts. Capture one face per frame into a
    // spare cubemap and swap only when all six faces are ready. Never sample
    // a render target while writing to it. Keep the PMREM sky for broad light.
    const reflections = { map: {value:null}, strength:{value:0}, sun, showers, flow:{value:0} };
    const reflectors = [];
    let probeSize = light ? 128 : 384;
    const crowns = [];
    function graphics(detail) {
      if(probeSize!==detail.reflections) {
        probeSize=detail.reflections;
        resetProbe();
        reflections.map.value=null;
        for (const target of [writing,ready]) target?.setSize(probeSize||1,probeSize||1);
      }
      ground.uniforms.wet.value=mirrored&&probeSize?1:0;
      // Keep every trunk and primary bough at the same world position.
      for (const [shape,ends] of crowns) shape.setDrawRange(0,ends[detail.forest]);
    }
    let probe, writing, ready, side=0, lastSun=-2, lastRim=-2, lastPass=-1;
    function reflect(renderer,eye) {
      if (!probeSize || !reflectors.length || eye.z<6 || !renderer.capabilities.isWebGL2) return false;
      const complete = side===0 && Math.abs(sun.value-lastSun)<.18 && Math.abs(duskLight.value-lastRim)<.24;
      if (complete || renderer.info.render.frame===lastPass) return false;
      if (!probe) {
        const target=()=>own(new THREE.WebGLCubeRenderTarget(probeSize,{
          generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter,depthBuffer:true
        }));
        writing=target(); ready=target();
        probe=new THREE.CubeCamera(.1,85,writing);
        probe.position.set(1.4,1.06,16.8);
        probe.coordinateSystem=renderer.coordinateSystem;
        probe.updateCoordinateSystem();
        probe.updateMatrixWorld(true);
      }
      const saved=renderer.getRenderTarget();
      const active=reflectors.filter(o=>o.visible);
      try {
        for (const o of active) o.visible=false;
        writing.texture.generateMipmaps=side===5;
        renderer.setRenderTarget(writing,side);
        renderer.render(scene,probe.children[side]);
        if (++side===6) {
          [ready,writing]=[writing,ready];
          reflections.map.value=ready.texture;
          reflections.strength.value=1;
          side=0;lastSun=sun.value;lastRim=duskLight.value;
        }
      } finally {
        renderer.setRenderTarget(saved);
        for (const o of active) o.visible=true;
      }
      lastPass=renderer.info.render.frame;
      return side!==0;
    }
    function resetProbe() { lastSun=-2; side=0;reflections.strength.value=0; }
    function weathered(material) {
      finishes.set(material, material.color.clone());
      return material;
    }
    const mirrored = !light;
    showers.retained={value:1};

    // The shop's lights reach the lot as well, so paint is mixed for dusk.
    const tint = new THREE.Color('#5f6d80');
    const solid = (color, roughness = 0.86, extras = {}) => weathered(own(new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiply(tint), roughness, envMapIntensity: 0.16, ...extras,
    })));
    const stuff = window.GosterStoreMaterials;
    let grain = null, sawn = null;
    // The same, with the grain and dirt of a real surface.
    const made = (kind, color, roughness, extras, more) => {
      if (light && kind==='metal') return solid(color, roughness, extras);
      if (!grain) { grain = pictured('grains', 512, 512, stuff.grains); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.colorSpace = THREE.NoColorSpace; }
      if(kind==='timber'&&models?.picture('plank')){
        if(!sawn){sawn=pictured('plank');sawn.wrapS=sawn.wrapT=THREE.RepeatWrapping;}
        more={...more,wood:sawn};
      }
      return stuff.weathered(THREE, solid(color, roughness, { envMapIntensity: 0.45, ...extras }), grain, kind, more);
    };
    const tiled = (w, h, draw) => { const map = texture(w, h, draw); map.wrapS = map.wrapT = THREE.RepeatWrapping; return map; };
    const repeated = (map) => { map.wrapS = map.wrapT = THREE.RepeatWrapping; return map; };
    const lit = (color, strength) => own(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength) }));
    const shown = (map, strength = 1, extras = {}) => own(new THREE.MeshBasicMaterial({ map, color: new THREE.Color('#ffffff').multiplyScalar(strength), ...extras }));
    const built = (draw, color, roughness = 0.95, name = '') => {
      const photo = models?.picture(name), map = photo ? repeated(pictured(name)) : tiled(512, 512, draw);
      map.anisotropy=light?2:6;
      const material=weathered(own(new THREE.MeshStandardMaterial({ map, color: photo ? '#8f9cad' : color, roughness, envMapIntensity: 0.12 })));
      if(!light) Object.assign(material,stuff.relief(THREE,own,map,
        name==='roof'?2.2:name==='cedar'?1.85:name==='rock'?1.5:1.25));
      return material;
    };
    // A lit room behind glass. The photograph is spread over the walls of a
    // shallow box, so it shifts the way a real room does as you walk past.
    const room = (photo, along, out, size, strength) => own(new THREE.ShaderMaterial({
      uniforms: { photo: { value: photo }, along: { value: new THREE.Vector3(...along) }, front: { value: new THREE.Vector3(...out) }, size: { value: new THREE.Vector3(...size) }, haze, sun },
      vertexShader: 'varying vec3 vWorld; varying vec2 vSpot; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vWorld = p.xyz; vSpot = uv; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform sampler2D photo; uniform float sun; uniform vec3 along, front, size, haze; varying vec3 vWorld; varying vec2 vSpot;
        void main() {
          vec3 ray = vWorld - cameraPosition;
          if (vWorld.y < ${GROUND.toFixed(3)}) ray.y = -ray.y;
          vec3 way = vec3(dot(ray, along), ray.y, max(0.001, -dot(ray, front)));
          vec2 spot = (vSpot - 0.5) * size.xy, side = (sign(way.xy) * size.xy * 0.5 - spot) / (way.xy + sign(way.xy) * 1e-4);
          float reach = min(size.z / way.z, min(side.x, side.y));
          vec3 hit = vec3(spot, 0.0) + way * reach;
          vec2 from = vec2(0.5, 0.56), aim = from + (hit.xy - (from - 0.5) * size.xy) * (7.0 / (7.0 + hit.z)) / size.xy;
          vec3 color = texture2D(photo, clamp(aim, 0.004, 0.996)).rgb * ${strength.toFixed(2)};
          float far = length(ray);
          gl_FragColor = vec4(mix(color * (1.0 - 0.35 * sun), haze, (1.0 - exp(-pow(far * 0.0125, 2.0))) * 0.6), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));

    const timber = made('timber', '#7d583d', 0.8), beam = made('timber', '#65472f', 0.8), metal = made('metal', '#7d858a', 0.42, { metalness: 0.5, envMapIntensity: 0.6 }), dark = made('metal', '#262a2f', 0.5, {}, { rust: 0.12 });
    const white = made('metal', '#d9d8d0', 0.5), green = made('metal', '#1f5a43', 0.45), red = made('metal', '#a8332a', 0.45), blue = made('metal', '#2a568c', 0.42), curb = made('concrete', '#a3a39c', 0.86);
    const yellow = made('metal', '#e0b02c', 0.45, {}, { rust: 0.6 }), bark = made('timber', '#4a3a2e', 0.95);
    const plain = solid('#7a4f2e', 0.6), alloy0 = solid('#9aa0a6', 0.35, { envMapIntensity: 0.8 });
    const warm = lit('#ffe3b0', 1.35), cool = lit('#eef6ff', 1.4), head = solid('#e8e6dc', 0.15, { envMapIntensity: 0.9 }), tail = lit('#6b1712', 1), amber = solid('#e07a1c', 0.3);
    const stone = built(rock, '#5f6d80', 0.95, 'rock'), roof = built(shingles, '#7d8a9b', 0.95, 'roof'), plank = built(cedar, '#a08d84', 0.9, 'cedar'), slab = built(concrete, '#79869a', 0.7, 'slab');

    // A box and its reflection.
    const both = (x, y, z, w, h, d, mat, ry = 0) => {
      box(x, y, z, w, h, d, mat, ry);
      if (mirrored) box(x, 2 * GROUND - y, z, w, h, d, mat, ry);
    };
    // A round post and its reflection.
    const tube = (x, y, z, low, high, tall, mat, tile = 0) => {
      const shape = own(new THREE.CylinderGeometry(high, low, tall, 20)), at = shape.getAttribute('uv');
      if (tile) for (let i = 0; i < at.count; i++) at.setXY(i, at.getX(i) * tile, at.getY(i) * tall / 1.6);
      for (const flip of mirrored ? [1, -1] : [1]) {
        const mesh = new THREE.Mesh(shape, mat);
        mesh.position.set(x, flip > 0 ? y + tall / 2 : 2 * GROUND - y - tall / 2, z);
        mesh.castShadow = mesh.receiveShadow = flip > 0;
        scene.add(mesh);
      }
    };
    // Textured faces, measured in metres and drawn once per material.
    const faces = new Map();
    const whole = [[0, 0], [1, 0], [1, 1], [0, 1]];
    function quad(points, uv, mat, reflect = mirrored) {
      let list = faces.get(mat);
      if (!list) faces.set(mat, (list = { position: [], uv: [], index: [] }));
      const add = (corners, order) => {
        const base = list.position.length / 3;
        corners.forEach((p, i) => { list.position.push(...p); list.uv.push(...uv[i]); });
        list.index.push(...order.map((i) => base + i));
      };
      add(points, [0, 1, 2, 0, 2, 3]);
      if (reflect) add(points.map(([x, y, z]) => [x, 2 * GROUND - y, z]), [0, 2, 1, 0, 3, 2]);
    }
    // The same, wound so that it faces the given direction.
    const edgeA = new THREE.Vector3(), edgeB = new THREE.Vector3(), way = new THREE.Vector3();
    function facing(points, uv, mat, direction, reflect) {
      const [a, b, , d] = points;
      edgeA.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      edgeB.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
      if (edgeA.cross(edgeB).dot(way.set(...direction)) < 0) { points = points.slice().reverse(); uv = uv.slice().reverse(); }
      quad(points, uv, mat, reflect);
    }
    function flush() {
      for (const [mat, list] of faces) {
        const geometry = own(new THREE.BufferGeometry());
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.position, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(list.uv, 2));
        geometry.setIndex(list.index);
        geometry.computeVertexNormals();
        const mesh = new THREE.Mesh(geometry, mat);
        if (mat.transparent) mesh.renderOrder = 1;
        scene.add(mesh);
      }
    }
    // u runs along a front, d stands out from it toward the viewer.
    function frame(ox, oz, angle) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const at = (u, y, d) => [ox + u * c + d * s, y, oz - u * s + d * c];
      const out = [s, 0, c], along = [c, 0, -s];
      return {
        at, out, along,
        box: (u, y, d, w, h, t, mat) => both(...at(u, y, d), w, h, t, mat, angle),
        wall: (u0, y0, u1, y1, d, mat, tile) => facing([at(u0, y0, d), at(u1, y0, d), at(u1, y1, d), at(u0, y1, d)],
          tile ? [[u0 / tile, y0 / tile], [u1 / tile, y0 / tile], [u1 / tile, y1 / tile], [u0 / tile, y1 / tile]] : whole, mat, out),
        end: (u, y0, y1, d0, d1, mat, tile, sign) => facing([at(u, y0, d0), at(u, y0, d1), at(u, y1, d1), at(u, y1, d0)],
          [[d0 / tile, y0 / tile], [d1 / tile, y0 / tile], [d1 / tile, y1 / tile], [d0 / tile, y1 / tile]], mat, along.map((v) => v * sign)),
        slope: (u0, u1, y0, d0, y1, d1, mat, tile) => {
          const rise = Math.hypot(y1 - y0, d1 - d0) / tile;
          facing([at(u0, y0, d0), at(u1, y0, d0), at(u1, y1, d1), at(u0, y1, d1)], [[u0 / tile, 0], [u1 / tile, 0], [u1 / tile, rise], [u0 / tile, rise]], mat, [0, 1, 0]);
        },
        peak: (u0, u1, y0, top, d, mat, tile) => {
          const m = (u0 + u1) / 2;
          facing([at(u0, y0, d), at(u1, y0, d), at(m, top, d), at(m - 0.001, top, d)], [[u0 / tile, 0], [u1 / tile, 0], [m / tile, (top - y0) / tile], [m / tile, (top - y0) / tile]], mat, out);
        },
      };
    }
    const sign = (text, color, w = 1024, h = 160, style) => shown(texture(w, h, letters(text, color, style)), 1.25, { transparent: true, depthWrite: false });
    // A lit sign as large as fits the board, in its own proportions.
    const board = (place, name, text, color, u, y, wide, tall, d, w, h) => {
      const photo = models?.picture('sign-' + name);
      if (!photo) return place.wall(u - wide / 2, y - tall / 2, u + wide / 2, y + tall / 2, d, sign(text, color, w, h));
      const fit = Math.min(wide / photo.width, (tall * 1.12) / photo.height), a = (photo.width * fit) / 2, b = (photo.height * fit) / 2;
      place.wall(u - a, y - b, u + a, y + b, d, shown(pictured('sign-' + name), 1.18, { transparent: true, depthWrite: false }));
    };
    const behindGlass = (place, name, u0, y0, u1, y1, d, w, h, draw, strength) => {
      const photo = models?.picture('in-' + name);
      place.wall(u0, y0, u1, y1, d, photo ? room(pictured('in-' + name), place.along, place.out, [u1 - u0, y1 - y0, 3.6], strength) : shown(texture(w, h, draw), strength));
    };

    // Sky all the way round. The picture covers the street side, then runs
    // back, mirrored and drawn together, behind the shop until it meets itself.
    const dome = own(new THREE.CylinderGeometry(66, 66, 68, 72, 1, true, (-105 * Math.PI) / 180, 2 * Math.PI));
    const around = (shape) => { const at = shape.getAttribute('uv'); for (let i = 0; i < at.count; i++) { const turn = at.getX(i) * 360; at.setX(i, turn <= 240 ? turn / 240 : 1 + (turn - 240) / 120); } return at; };
    around(dome);
    const heaven = pictured('sky', light ? 2048 : 4096, light ? 512 : 1024, sky);
    // The clouds carry on overhead, mirrored.
    heaven.wrapS = heaven.wrapT = THREE.MirroredRepeatWrapping;
    heaven.repeat.set(1, 1.5);
    const air = shown(heaven, 0.92, { side: THREE.BackSide, fog: false });
    // Seal the cone at the top. The sky shader blends onto a planar cloud
    // projection across the cap, including the reflection.
    const lid = own(new THREE.CylinderGeometry(0, 66, 26, 72, 1, true, (-105 * Math.PI) / 180, 2 * Math.PI));
    const row = around(lid);
    for (let i = 0; i < row.count; i++) row.setY(i, 1 - 0.32 * row.getY(i));
    const over = new THREE.Mesh(lid, air);
    over.scale.set(1.28,1,1.28);
    over.position.set(9,76.9,7);
    scene.add(over);
    for (const flip of mirrored ? [1, -1] : [1]) {
      const mesh = new THREE.Mesh(dome, air);
      mesh.position.set(9,flip>0?30:2*GROUND-30,7);
      mesh.scale.set(1.28,flip,1.28);
      scene.add(mesh);
    }

    const highway=window.GosterCedarRiver.road;
    const real = models?.has('car-volvo');
    const service=window.GosterCedarService;
    const parked = [
      [1.42, 12.95, Math.PI / 2, 'porsche'], [-4.12, 13.15, Math.PI / 2, 'volvo240', '#6b1a1c'], [6.9, 13.05, Math.PI / 2, 'bmw', '#39506e'], [-9.6, 13.3, -Math.PI / 2, 'pickup', '#35524a'],
      [12.3, 1.38, 0, 'cruiser'], [12.4, -4.1, Math.PI, 'volvo240', '#c9bda2'], [8.72, 22.94, Math.PI, 'taxi'], [15.22, 22.91, Math.PI, 'lexus', '#2c4a40'],
      [-6.3, 22.95, Math.PI, 'bmw', '#b9bdc2'], [25.84, 27.96, 0, 'civic', '#8f979f'], [23.9, 3.5, -Math.PI / 2, 'pickup','#b7996e'],
      ...service.parked,
    ].filter(() => real);
    // The same roof survey clips falling streaks and the ripples below them.
    // Include the awning over the shared sidewalk and the wash apron lip.
    const canopies=[
      [3.58,-8.83,3.22,.88,3.22],[0,.74,8.16,8.97,4.48],[3,35.03,19.11,10.67,4.41],
      [18,-20.5,7.88,4.26,4.17],[27.56,3.5,3.74,5.55,4.76],
      [37.2,3.49,5.63,5.17,3.91]
    ];
    const f=n=>n.toFixed(3);
    const shelterGL=canopies.map(([x,z,w,d])=>
      `roof=min(roof,max(abs(vWorld.x-(${f(x)}))-${f(w)},abs(vWorld.z-(${f(z)}))-${f(d)}));`
    ).join('\n');
    // Soft, stationary contact shadows at a fixed world scale. These also
    // cover nearby surfaces that are outside the depth buffer.
    // Signed distances keep thin feet crisp while leaving broad soft edges.
    const density=light?14:26, sw=density*68, sh=density*76;
    const transmission=new Uint8Array(sw*sh).fill(255);
    let heights;
    const shadeAt=(x,z,width,depth,penumbra,strength,angle=0,radius=0)=>{
      const c=Math.cos(angle),s=Math.sin(angle),hw=width*.5,hd=depth*.5;
      const rx=Math.abs(c)*hw+Math.abs(s)*hd+penumbra*2.2,rz=Math.abs(c)*hd+Math.abs(s)*hw+penumbra*2.2;
      const endX=Math.min(sw,Math.ceil((20+x+rx)*density)),endZ=Math.min(sh,Math.ceil((25+z+rz)*density));
      const startX=Math.max(0,Math.floor((20+x-rx)*density));
      for(let j=Math.max(0,Math.floor((25+z-rz)*density));j<endZ;j++){
        const v=(j+.5)/density-25-z;
        for(let i=startX;i<endX;i++){
          const u=(i+.5)/density-20-x;
          const a=Math.max(0,Math.abs(u*c-v*s)-hw+radius),b=Math.max(0,Math.abs(u*s+v*c)-hd+radius);
          const d=Math.max(0,Math.sqrt(a*a+b*b)-radius)/penumbra;
          const k=j*sw+i;
          transmission[k]=Math.round(transmission[k]*(1-strength*Math.exp(-d*d)));
          if(heights)heights[2*k]=transmission[k];
        }
      }
    };
    const contact=(x,z,w,d,a=0,r=0)=>{
      shadeAt(x,z,w,d,.057,.71,a,r);
      shadeAt(x,z,w,d,.285,.4,a,r);
    };
    for(const [x,z,a,name] of parked){
      const long=name==='pickup'?5:name==='porsche'?4.32:4.64;
      shadeAt(x,z,long-.4,1.62,.59,.48,a,.41);
      shadeAt(x,z,long-.29,1.55,.23,.66,a,.22);
      for(const side of [-1,1])for(const end of [-1,1]){
        const u=(long*.30+.025)*end,v=.775*side;
        shadeAt(x+u*Math.cos(a)+v*Math.sin(a),z+v*Math.cos(a)-u*Math.sin(a),.47,.216,.122,.93,a,.095);
      }
    }
    // Both arcades, including gaps where rain reaches the ground.
    for(const [x,z,w,d] of [[3,36.5,37.99,17.99],[18,-20.5,15.72,8.4],[0,-.2,15.96,15.66],[37.17,3.5,10.86,10.03]]){
      shadeAt(x,z,w,d,.128,.69);
      shadeAt(x,z,w,d,1.12,.51);
    }
    for(const u of [-5.19,3.75,10.05,16.35])contact(u,45.68,1.2,.41);
    for(const [x,z] of [[22.25,31.41],[-16.24,35.61],[42.68,4.45],[-8.26,-5.12]])contact(x,z,.64,.52);
    shadeAt(3,27.66,37.9,.64,.53,.77);
    shadeAt(3,27.15,37.88,1.66,1.36,.4);
    shadeAt(-6.23,24.73,19.58,.105,.15,.59);
    shadeAt(13.89,24.73,16.56,.105,.15,.59);
    shadeAt(-.06,7.98,16.02,.48,.5,.76);
    shadeAt(7.8,.21,.42,15.8,.58,.7);
    shadeAt(-.13,8.26,15.91,.57,1.58,.38);
    shadeAt(-6.4,9.975,19.2,.042,.113,.51);
    shadeAt(7.64,9.975,4.02,.042,.113,.51);
    for(let i=0;i<=6;i++)contact(-15.9+i*6.3,25.25,.634,.637);
    for(let i=-4;i<=2;i++)if(i!==1)contact(i*2.75+1.37,10.75,1.71,.2);
    for(const x of [-1.6,1.6])contact(x,9.7,.25,.25,0,.125);
    for(let i=0;i<3;i++){
      const x=-6.7+i*.56;
      contact(x,9.2,.352,.352);shadeAt(x,9.18,.462,.42,.385,.4);
      contact(-4.1+(i-1)*.74,8.64,.066,.507);
    }
    shadeAt(-4.1,8.62,1.69,.54,.36,.51);
    for(const x of [8.37,-7.82]){
      shadeAt(x,26.69,1.26,.55,.315,.48);
      for(const d of [-.505,.505])for(const z of [26.94,26.505])contact(x+d,z,.06,.06);
    }
    contact(5.32,26.95,.957,.717);
    contact(-14.9,26.9,1.5,.75);
    contact(-2.55,8.75,.56,.56,0,.27);
    contact(6.04,9.62,.34,.34,0,.17);
    if(models?.has('props-out'))for(const x of [4.3,6.6]){
      // The board spans the gap between four timber feet. Only the feet
      // touch the walk, leaving a softer band underneath the box.
      shadeAt(x,8.62,1.21,.411,.21,.67);
      for(const dx of [-.553,.553])for(const dz of [-.164,.164])
        contact(x+dx,8.62+dz,.15,.143,0,.016);
    }
    for(const x of [2.38,1.96])contact(x,26.98,.3,.3,0,.145);
    for(const [x,z] of [[-8.18, 10.51],[10.9, 11.26],[11.22,8.2],[-14.5,12.5]])contact(x,z,.6,.6,0,.29);
    for(const d of [-1,1])contact(-11.4+d*.844,18.6+d*.487,.72,.67,2.62);
    contact(16.5,13.4,3.61,4.81,0);
    for(const z of [.2,6.8])contact(27.48,z,1.38,3.37,0,.3);
    shadeAt(32.2,3.5,1.15,9.28,.69,.66);
    contact(36.7,3.5,11.6,9.99);
    for(const [x,z] of [[-13.4,12.6],[10.9,12.8],[-13.4,21.2],[20.4,21.2]]){
      contact(x,z,1.51,5);
      shadeAt(x,z,1.43,5,.81,.49,0,.41);
    }
    shadeAt(-16.84,10,.53,40,.83,.57);
    shadeAt(35.62,3.9,.52,19.46,.65,.48);
    contact(16.5,13.4,3.76,4.96,0,.18);
    shadeAt(27.49,3.5,4.48,9.72,2.17,.42);
    // Rain pushes loose alder leaves into the lips of the curb and the
    // sheltered side of the wheel stops. Curl the blades around a midrib.
    {
      const coords=[],tones=[],rng=dice(843);
      const colors=['#a37231','#a24e1d','#b39139','#77623c','#626128','#70402c'].map(hex=>new THREE.Color(hex));
      function blade(x,z,y){
        const theta=rng()*6.28, size=.043+.061*rng(), c=Math.cos(theta)*size,s=Math.sin(theta)*size;
        const paint=colors[Math.floor(rng()*colors.length)],bend=.06+rng()*.145;
        const point=(u,v,h)=>[x+c*u-s*v,y+size*h+.003,z+s*u+c*v];
        const face=(a,b,d,f)=>{
          coords.push(...a,...b,...d);
          for(let j=0;j<3;j++)tones.push(paint.r*f,paint.g*f,paint.b*f);
        };
        const tip=point(.59,0,bend),joint=point(-.4,0,.013),stem=point(0,.027,.02);
        for(const side of [-1,1]){
          const a=point(-.19,side*.253,bend*.5),b=point(.23,side*.17,.004);
          face(joint,a,stem,.82+.11*side);
          face(a,b,stem,.95+.23*side);
          face(b,tip,stem,1.14+.17*side);
        }
        face(point(-.55,-.024,0),point(-.56,.015,0),stem,.42);
        shadeAt(x,z,size*.74,size*.36,.029,.45,-theta,.012);
      }
      const drift=(x,z,y,n,wide,depth)=>{
        for(let i=0;i<(light?Math.ceil(n*.34):n);i++)blade(x+(rng()-.5)*wide,z+depth*(rng()-.5),y);
      };
      for(let i=-5;i<=2;i++){
        const x=i*2.75+1.37;
        drift(x,10.54,GROUND,5,1.79,.29);
        drift(x,10.18,GROUND,6+Math.floor(rng()*10),2.74,.31);
        drift(x,9.72,-.004,3,2.74,.28);
      }
      for(let i=0;i<6;i++){
        const x=-15.9+i*6.3;
        drift(x+1.65,24.39,GROUND,15,3.85,.33);
        drift(x+.58,25.14,.104,6,.36,.83);
      }
      for(const x of [-14.3,-12.49,9.99,11.84])drift(x,12.83,GROUND,26,.29,4.66);
      for(const z of [-6.93,-.91,1.28,7.69])drift(-15.21,z,GROUND,22,2.66,.347);
      drift(-8.32,2.05,GROUND,23,.479,3.78);drift(-10.17,-15.98,GROUND,32,6.18,.36);
      drift(-4.22,-15.15,GROUND,13,1.64,1.25);drift(-1.18,-8.637,GROUND,17,2.26,1.38);
      for(const [x,z] of [[-13.4,12.6],[10.9,12.8],[-13.4,21.2],[20.4,21.2]])drift(x,z,.077,82,1.17,4.63);
      const leaves=own(new THREE.BufferGeometry());
      leaves.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      leaves.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
      leaves.computeVertexNormals();
      const curled=solid('#ebce9c',.57,{side:THREE.DoubleSide,vertexColors:true,envMapIntensity:.29});
      scene.add(new THREE.Mesh(leaves,curled));
    }

    // A low resolution plan of the eaves, poles and vehicle roofs. Sample
    // along the sun direction for soft overcast shadows without rendering
    // another copy of the scene each frame. Mobile keeps contact only.
    heights=light?null:new Uint8Array(sw*sh*2);
    if(heights){
      for(let k=0;k<sw*sh;k++)heights[2*k]=transmission[k];
      const block=(x,z,w,d,y,r=0)=>{
        const x0=Math.max(0,Math.floor((x+20-w/2)*density)),x1=Math.min(sw,Math.ceil((x+20+w/2)*density));
        const z0=Math.max(0,Math.floor((z+25-d/2)*density)),z1=Math.min(sh,Math.ceil((z+25+d/2)*density));
        for(let j=z0;j<z1;j++){
          const v=Math.max(0,Math.abs((j+.5)/density-25-z)-d/2+r);
          for(let i=x0;i<x1;i++){
            const u=Math.max(0,Math.abs((i+.5)/density-20-x)-w/2+r);
            if(u*u+v*v>r*r)continue;
            const k=(j*sw+i)*2+1;
            heights[k]=Math.max(heights[k],Math.round(y*40));
          }
        }
      };
      block(0,.18,15.93,16.05,4.69);
      block(3.58,-8.83,6.44,1.76,3.22);
      block(-10.13,-17.18,7.21,2.55,1.54);
      for(const [x,z] of service.lamps)block(x,z,.23,.23,6.31);
      block(3,35.4,38,20.85,4.34);
      block(18,-20.5,15.8,8.5,4.18);
      block(27.5,3.5,7.43,11,5.09);
      block(37.15,3.5,11.31,10,3.61);
      block(16.5,13.2,2.21,3.12,3.15,.84);
      for(const [x,z,a,name] of parked){
        const h=name==='pickup'?1.72:name==='porsche'?1.27:1.41;
        const w=name==='pickup'?5:name==='porsche'?4.32:4.64;
        const along=Math.abs(Math.cos(a))>.5;
        block(x,z,along?w:1.79,along?1.79:w,.83,.35);
        block(x,z,along?2.39:1.53,along?1.53:2.39,h,.38);
      }
      for(const [x,z] of [[-8.18, 10.51],[10.9, 11.26],[11.22,8.2],[-14.5,12.5]])block(x,z,.23,.23,6.31);
    }
    const footprint=own(new THREE.DataTexture(heights||transmission,sw,sh,heights?THREE.RGFormat:THREE.RedFormat));
    footprint.magFilter=THREE.LinearFilter;footprint.minFilter=THREE.LinearMipmapLinearFilter;
    footprint.generateMipmaps=true;footprint.needsUpdate=true;
    // Warm grit in the pores, darker joints at the splash line and
    // sheltered mortar below the cap. Geometry supplies the broad relief.
    stone.bumpMap=stone.map;
    stone.bumpScale=light?.0016:.0027;
    stone.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 pier;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\npier=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.uniforms.stoneRain=showers;
      shader.fragmentShader='varying vec3 pier;uniform float stoneRain;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          #include <map_fragment>
          float foot=abs(pier.y);
          float flood=1.-smoothstep(.115,.38,foot+.047*diffuseColor.r);
          float shadeCap=smoothstep(.86,.96,foot);
          float patina=smoothstep(.045,.29,diffuseColor.g);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.052,.049,.042),.21*(1.-patina));
          diffuseColor.rgb*=vec3(.94,.975,.99)*(.94-.35*shadeCap);
          diffuseColor.rgb*=mix(vec3(1.),vec3(.54,.63,.46),flood*(.72+.28*stoneRain));
        `)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor-=.35*flood*stoneRain+.07*patina;');
    };
    // The walkway has a dry band at the glass, a darker wet lip and
    // individual poured slabs. The supporting posts interrupt the spill.
    slab.customProgramCacheKey=()=> 'poured-sidewalk';
    slab.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{streetMask:{value:footprint},sun,showers,duskLight});
      shader.vertexShader='varying vec3 worldTile;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nworldTile=(modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader='varying vec3 worldTile;uniform sampler2D streetMask;uniform float sun,showers,duskLight;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          // Choose a different area of the scan at each actual saw cut.
          // Use continuous gradients so mip selection survives the cut.
          vec2 tile=floor((worldTile.xz+vec2(.47,-.05))/vec2(1.575,1.416));
          vec2 offset=fract(tile*mat2(.371,.823,.127,.479));
          vec2 st=worldTile.xz*.422;
          vec4 coat=textureGrad(map,st+offset,dFdx(st),dFdy(st));
          vec4 tooth=texture2D(map,worldTile.zx*1.02+.331);
          float salt=fract(dot(offset,vec2(2.179,11.512)));
          diffuseColor*=mix(coat,tooth,.22)*(.905+.15*salt);
          diffuseColor.g=mix(diffuseColor.g,diffuseColor.r,.093);
          diffuseColor.b=mix(diffuseColor.b,diffuseColor.r,.17);
        `)
        .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+tooth.g*.22-.134*showers,.25,.92);')
        .replace('#include <opaque_fragment>',`
        vec2 p=worldTile.xz;
        if(worldTile.y<.12 && worldTile.y>-.014){
          float ao=texture2D(streetMask,(p+vec2(20.,25.))/vec2(68.,76.)).r;
          float edge=p.y>20.?p.y-24.65:9.96-p.y;
          float film=(1.-smoothstep(.05,1.45,edge+.48*(diffuseColor.r-.28)))*showers;
          vec2 d=vec2(mod(p.x+1.646,3.15)-1.575,p.y>20.?p.y-26.2:p.y-8.16);
          vec2 seams=abs(fract((p+vec2(.47,-.05))/vec2(1.575,1.416))-.5);
          vec2 gap=(.5-seams)*vec2(1.575,1.416);
          float joint=1.-smoothstep(.002,.008+min(.02,fwidth(p.x)*.52),min(gap.x,gap.y));
          float down=exp(-dot(d,d)*1.09)*(1.-sun*.9);
          vec3 lamp=vec3(1.,.712,.427)*down;
          vec3 sky=mix(vec3(.48,.59,.71),vec3(.86,.90,.94),sun);
          outgoingLight*=mix(sky+lamp,vec3(.41,.49,.54)+lamp,film*.72);
          outgoingLight+=film*(vec3(.024,.038,.053)+lamp*.13)*(.36+.64*sun);
          float lip=1.-smoothstep(.003,.011+min(.034,fwidth(p.x)),min(gap.x,gap.y));
          outgoingLight*=mix(.12,1.,ao)*(1.-.65*joint+.127*lip);
          outgoingLight*=1.-.19*film*(1.-smoothstep(.0,.075,edge));
        }
        #include <opaque_fragment>`);
    };

    // Wet asphalt. It thins where water stands and where the view is low.
    const depth = tiled(1024, 1024, water);
    depth.colorSpace = THREE.NoColorSpace;
    // Optional CC0 Worn Asphalt roughness (polyhaven.com/a/worn_asphalt).
    const pavement = models?.picture('pavement') ? repeated(pictured('pavement')) : depth;
    pavement.colorSpace = THREE.NoColorSpace;
    const size = { x0: -20, z0: -17, w: 56, d: 47 };
    const ground = own(new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        tile: { value: models?.picture('asphalt') ? repeated(pictured('asphalt')) : tiled(1024, 1024, asphalt) },
        lot: { value: texture(light ? 2048 : 4096, light ? 1719 : 3438, (ctx, w, h) => lot(ctx, w, h, size)) },
        soil: { value: models?.picture('forest') ? repeated(pictured('forest')) : tiled(512, 512, litter) }, verge: { value: models?.picture('grass') ? repeated(pictured('grass')) : tiled(512, 512, litter) },
        paved: { value: new THREE.Vector4(...PAVED) }, road: { value: new THREE.Vector2(...ROAD) },
        standing:showers.retained,lotTime:riverHour,streetMask:{value:footprint},pavement: { value: pavement }, water: { value: depth }, haze, sun, showers, duskLight, traffic, wet: { value: mirrored ? 1 : 0 }, photo: { value: models?.picture('asphalt') ? 1 : 0 }, clock,
        size: { value: new THREE.Vector4(size.x0, size.z0, size.w, size.d) },
      },
      vertexShader: 'varying vec3 vWorld; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vWorld = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `
        uniform sampler2D tile, lot, water, soil, verge;
        uniform vec4 paved;
        uniform vec2 road;
        uniform vec3 haze;
        uniform vec4 size;
        uniform sampler2D pavement, streetMask;
        uniform float wet, clock, photo, sun, showers, standing, duskLight, lotTime; uniform vec4 traffic;
        // Rings from falling drops, in two sizes of cell.
        float rings(vec2 p, float pace) {
          vec2 cell = floor(p), f = fract(p) - 0.5;
          float a = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5), b = fract(a * 57.3);
          float t = fract(clock * pace + a), r = length(f - (vec2(b, fract(b * 91.7)) - 0.5) * 0.5);
          return sin((r - t * 0.4) * 58.0) * smoothstep(0.07, 0.0, abs(r - t * 0.4)) * (1.0 - t);
        }
        varying vec3 vWorld;
        void main() {
          vec3 view = cameraPosition - vWorld;
          float far = length(view);
          float low = pow(1.0 - clamp(view.y / far, 0.0, 1.0), 4.0);
          // Two sizes of the same stone, so neither its scale nor its repeat shows.
          // Offset only the paving channels. Paint, puddles and curbs remain
          // locked to the survey. Limit the travel at grazing angles.
          vec2 gravel=vWorld.xz;
          float closeRoad=1.-smoothstep(1.8,6.1,far);
          ${light?'':`
          float bed=texture2D(pavement,vWorld.xz*.71).r;
          vec2 sight=view.xz/max(.43*far,abs(view.y));
          gravel+=sight*(bed-.51)*.0042*closeRoad;
          `}
          vec3 grain = mix(texture2D(tile, gravel * 0.72).rgb, texture2D(tile, gravel.yx * 0.51 + 0.37).rgb, 0.37);
          grain = mix(vec3(0.05, 0.055, 0.062), grain, photo > 0.5 ? mix(0.62, 0.3, smoothstep(5.0, 22.0, far)) : 1.0);
          // The large pattern is an average of the gravel. Magnifying
          // individual stones looks like holes in the pavement.
          vec3 broad = textureLod(tile, vWorld.xz * .036, 4.3).rgb;
          vec2 uvStone = mat2(.92,.38,-.38,.92) * gravel;
          float rough = texture2D(pavement,uvStone*.14).r;
          float grit = texture2D(pavement,uvStone*.54).r*.67+rough*.33;
          float pebbles = clamp((grit - .57)*2.2,-.47,.47);
          float basin = texture2D(water,vWorld.xz*.058).r*.73 + texture2D(water,uvStone*.115+.29).r*.27;
          vec2 spot = (vWorld.xz - size.xy) / size.zw;
          vec4 mark = texture2D(lot, vec2(spot.x, 1.0 - spot.y));
          if (spot.x < 0.01 || spot.x > 0.99 || spot.y < 0.01 || spot.y > 0.99) mark = vec4(0.0);
          // Metres beyond the curb: the lot, or the road that leaves it.
          vec2 past = max(paved.xy - vWorld.xz, vWorld.xz - paved.zw);
          const float bend=${highway.start.toFixed(3)}, radius=${highway.radius.toFixed(3)};
          float offset=vWorld.z-road.x;
          if(vWorld.x>bend) offset=radius-length(vec2(vWorld.x-bend,min(0.,offset-radius)));
          float shoulder=abs(offset)-road.y;
          float beyond=min(max(past.x,past.y),max(shoulder,paved.z-vWorld.x));
          vec2 lane=abs(vWorld.xz-vec2(3.7,36.95))-vec2(23.72,12.59);
          vec2 delivery=abs(vWorld.xz-vec2(38.14,3.48))-vec2(7.72,7.76);
          beyond=min(beyond,min(max(lane.x,lane.y),max(delivery.x,delivery.y)));
          float earth = step(0.0, beyond);
          float roof=max(abs(vWorld.x-16.5)-1.53,abs(vWorld.z-13.2)-1.76);
          ${shelterGL}
          float openAir=smoothstep(-.38,.13,roof+pebbles*.16);
          float rainfall=smoothstep(.103,.92,showers)*(.12+.88*openAir);
          // Break up the film of water at stone scale, retaining deeper dark
          // pools only in depressions. Derivatives keep far grit from crawling.
          vec2 fineUv=uvStone*.91;
          vec2 cut=texture2D(tile,fineUv).rg;
          float detail=1.-smoothstep(.008,.043,length(fwidth(uvStone)));
          float chip=clamp((cut.r-grain.r)*4.2+pebbles*.83,-.71,.79)*detail;
          float ridge=basin+(rough-.54)*.225-pebbles*.076-chip*.124;
          float residue=smoothstep(.103,.92,standing)*(.13+.87*openAir);
          float pool=(1.-earth)*smoothstep(.355,.659,ridge+.048*residue)*(.09+.91*residue);
          float slick=smoothstep(.16,.315,ridge)*(.31+.69*rainfall);
          // A double yellow line down the road.
          float aa=min(.114,.48*fwidth(offset));
          float line = (1.-smoothstep(.04-aa,.056+aa,abs(abs(offset)-.11)))*step(paved.z-1.,vWorld.x);
          float carriage=smoothstep(34.,37.,vWorld.x);
          float run=abs(abs(offset)-1.63);
          float paths=1.-smoothstep(.12,.41,abs(run-.735)+pebbles*.075);
          float gutter=carriage*(1.-smoothstep(.09,.55,abs(shoulder)+pebbles*.13));
          float vergeLine=1.-smoothstep(.012,.036+aa,abs(shoulder+.264+pebbles*.012));
          mark = mix(mark, vec4(0.75, 0.5, 0.08, 1.0), line * 0.8);
          // Repaired tar and lane paint age with the same underlying stone.
          float worn=clamp(.776+.55*pebbles+.263*chip+1.37*(rough-.56),.106,.984);
          worn*=.81+.19*smoothstep(.18,.56,basin+pebbles*.23);
          vec2 crossing=abs(vWorld.xz-vec2(4.4,17.53));
          float wear=1.-smoothstep(.13,.39,abs(crossing.y-.82)+pebbles*.15);
          if(crossing.x<.88 && crossing.y<3.68)worn*=clamp(.88-.56*wear+pebbles*.37,.07,1.);
          worn*=1.-.29*carriage*(.41+pebbles);
          vec3 mineral=mix(grain,vec3(.054,.052,.051),.164);
          float binder=texture2D(tile,uvStone*.064+.32).r;
          float fines=texture2D(pavement,vWorld.xz*.067).r;
          mineral*=clamp(.53+binder*1.3+(fines-.49)*1.31,.42,.94);
          mineral*=vec3(1.06,1.,.934);
          mineral*=1.-carriage*(.16+.14*paths)-gutter*(.37+.21*vergeLine);
          mineral+=vec3(.032,.025,.014)*gutter*max(0.,pebbles*3.);
          vec3 color=mix(mineral,mark.rgb*(.39+grain.r*1.01),mark.a*worn);
          color*=vec3(1.41,1.46,1.5)*clamp(.84+broad.r*1.18,.78,1.16);
          color*=1.-.25*slick-.41*pool;
          if (earth > 0.5) {
            vec3 leaves = mix(texture2D(soil, vWorld.xz * 0.43).rgb, texture2D(soil, vWorld.zx * 0.27 + 0.4).rgb, 0.4), turf = mix(texture2D(verge, vWorld.xz * 0.71).rgb, texture2D(verge, vWorld.zx * 0.39).rgb, 0.4);
            color = mix(turf * vec3(0.17, 0.27, 0.16), leaves * vec3(0.2, 0.25, 0.22), smoothstep(0.5, 1.9, beyond + (broad.g - 0.06) * 14.0)) * (0.55 + 0.45 * smoothstep(0.0, 0.35, beyond));
          }
          color*=clamp(1.+(pebbles*.62+chip*.89)*(1.-earth)*(1.-.68*pool),.36,1.91);
          if(earth>.5){
            float seam=1.-smoothstep(.05,.66,beyond-.51*pebbles);
            color=mix(color,grain*vec3(.47,.39,.28),.56*seam);
            color*=.59+.46*smoothstep(.18,.52,basin+rough*.18);
          }
          float fresnel=pow(1.-clamp(view.y/far,.0,1.),3.);
          float glaze=mix(.014+fresnel*.095,.161+fresnel*.497,pool);
          float mirror=(1.-earth)*wet*glaze*(.38+.62*slick);
          color=mix(color,haze*.39,(1.-wet)*(.037+pool*.092+fresnel*.13));
          float drop = far < 22.0 && earth < 0.5 ? (rings(vWorld.xz * 2.1, 1.1) + rings(vWorld.xz * 3.4 + 7.3, 1.45)) * (0.3 + pool * 0.7) * smoothstep(22.0, 8.0, far) : 0.0;
          drop*=rainfall*openAir;
          mirror*=.61+.39*openAir;
          mirror *= clamp(.86 - pebbles * .83 + .19 * pool, .36, 1.2);
          mirror=clamp((mirror+drop*.16)*(.46+.54*rainfall),0.,.83);
          // Sodium lamps reflected in the damp aggregate. Break highlights
          // into short streaks with the roughness scan, strongest at grazing incidence.
          vec3 highlights=vec3(0.);
          vec2 slope=(vec2(texture2D(pavement,fineUv+vec2(.002,0.)).r,
            texture2D(pavement,fineUv+vec2(0.,.002)).r)-texture2D(pavement,fineUv).rr);
          vec3 ray=reflect(-view/far,normalize(vec3(slope.x*.47*detail,1.,slope.y*.47*detail)));
          vec3 lamp = vec3(0.0);
          for (int i = 0; i < 4; i++) {
            vec2 post = i == 0 ? vec2(-8.18, 10.51) : i == 1 ? vec2(10.9, 11.26) : i == 2 ? vec2(11.22, 8.2) : vec2(-14.5, 12.5);
            float d = length(vWorld.xz - post);
            vec3 bulb=vec3(1.,.67,.345);
            lamp+=bulb*exp(-d*d/17.);
            vec3 toLight=normalize(vec3(post.x-vWorld.x,6.61,post.y-vWorld.z));
            float incidence=max(dot(ray,toLight),0.);
            float spread=mix(41.,119.,pool);
            highlights+=bulb*pow(incidence,spread)*(.094+.38*pool);
          }
          if(vWorld.x < 7. && vWorld.z < 8.) {
            vec2 back = vWorld.xz-vec2(-5.71,-16.62);
            vec2 west = vWorld.xz-vec2(-15.88,.34);
            vec2 dock = vWorld.xz-vec2(3.58,-9.02);
            lamp += vec3(1.,.67,.345)*(exp(-dot(back,back)/22.)+exp(-dot(west,west)/19.))
                  + vec3(.71,.87,1.)*.69*exp(-dot(dock,dock)/9.);
          }
          vec2 near = vec2(clamp(vWorld.x, -7.4, 7.4), 9.0) - vWorld.xz, row = vec2(clamp(vWorld.x, -15.0, 18.0), 24.6) - vWorld.xz;
          lamp += vec3(1.0, 0.7, 0.4) * 0.85 / (1.0 + dot(near, near) * 0.22) * step(8.0, vWorld.z) + vec3(0.95, 0.84, 0.62) * 0.7 / (1.0 + dot(row, row) * 0.2);
          // Cool skylight and the shop's long canopy shadow. Wet lanes catch moving headlights.
          float shade = smoothstep(9.2, 11.1, vWorld.z) + smoothstep(7.2, 9.0, abs(vWorld.x));
          float skyLight = .35 + sun * (1.19 + min(shade, 1.0) * 1.12);
          color *= vec3(0.84, 0.96, 1.13) * skyLight + vec3(0.65, 0.26, 0.05) * duskLight;
          lamp *= 1.01 - sun * .83;
          vec2 station=max(abs(vWorld.xz-vec2(27.5,3.5))-vec2(2.25,4.12),0.);
          float canopy=exp(-dot(station,station)*.43);
          lamp+=vec3(.49,.67,.79)*canopy*(1.07-sun*.61);
          vec2 path = vWorld.xz - traffic.xy;
          float ahead = dot(path,traffic.zw);
          float curbScatter=1.-smoothstep(-.15,.035,beyond)*.928;
          curbScatter*=1.-.88*smoothstep(.05,.91,beyond);
          float sideRay = dot(path,vec2(-traffic.w,traffic.z));
          vec2 beam = vec2((ahead - 4.2) * .24, (abs(sideRay) - .66) * .88);
          lamp += vec3(1.,.86,.64) * exp(-dot(beam,beam)) * curbScatter * (1.95 - sun) * smoothstep(1.8,2.6,ahead)*smoothstep(.85,1.,dot(traffic.zw,traffic.zw));
          color+=(color*1.87+.009)*lamp+max(0.,drop)*(.015+lamp*.06);
          float scatter=clamp(.37+.95*pebbles+2.6*(grain.r-.09)+drop*.27,.06,1.);
          color+=highlights*(1.-sun*.95)*scatter*(.17+.83*slick)*(1.-earth);
          color+=vec3(.043,.065,.11)*sun*(.1+fresnel)*scatter*slick*(1.-earth);
          vec2 shadowUv=(vWorld.xz+vec2(20.,25.))/vec2(68.,76.);
          float contact=texture2D(streetMask,clamp(shadowUv,.001,.999)).r;
          ${light?'':`
          if(sun>.012 && far<34. && earth<.5){
            float angle=(lotTime-6.)*.2617994;
            vec2 stepPlan=vec2(cos(angle),.42)/max(.29,.12+.61*sin(angle))/vec2(68.,76.);
            float cloud=0.;
            for(int i=0;i<8;i++){
              float h=.21+.27*float(i)+.048*float(i*i);
              vec2 uv=shadowUv+h*stepPlan;
              float blocker=textureLod(streetMask,uv,2.42+.49*float(i)).g*6.375;
              cloud=max(cloud,smoothstep(-.22,.73,blocker-h));
            }
            color*=1.-cloud*sun*vec3(.33,.30,.24)*(1.-smoothstep(23.,34.,far));
          }`}

          color*=.097+.903*contact;
          mirror*=.16+.84*contact;
          float fog = 1.0 - exp(-pow(far * (.011 + .010*showers + .005*duskLight), 2.0));
          gl_FragColor = vec4(mix(color, haze, fog), 1.0 - clamp(mirror, 0.0, 0.9) * (1.0 - fog));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    const floor = new THREE.Mesh(own(new THREE.PlaneGeometry(162, 162)), ground);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(10, GROUND, -2);
    floor.renderOrder = -1;
    scene.add(floor);

    // Pavement around the shop, with a painted curb and wheel stops.
    const top = (x0, z0, x1, z1, y, mat, tile) => facing([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]],
      [[x0 / tile, z1 / tile], [x1 / tile, z1 / tile], [x1 / tile, z0 / tile], [x0 / tile, z0 / tile]], mat, [0, 1, 0], false);
    // Match both lowered curb faces to the camera height profile. Triangular
    // flares preserve a flat strip alongside the ramp and the nearest post.
    function landing(north){
      const edge=north?24.65:9.96, back=north?27.48:8.15, y=north?.104:-.004;
      const lo=north?-16.2:-16,hi=north?22.2:9.6;
      const head=north?25.98:9.04, a=north?3.48:3.19,b=5.65;
      const patch=points=>facing(points,points.map(([x,,z])=>[x/1.8,z/1.8]),slab,[0,1,0],false);
      for(const [u,v] of [[lo,a],[b,hi]]){
        box((u+v)/2,(GROUND+y-.006)/2,(edge+back)/2,v-u,y-GROUND-.006,Math.abs(edge-back),curb);
        top(u,Math.min(edge,back),v,Math.max(edge,back),y,slab,1.8);
        if(!north)box((u+v)/2,-.052,9.97,v-u,.1,.05,red);
      }
      top(a,Math.min(head,back),b,Math.max(head,back),y,slab,1.8);
      const low=GROUND+.007;
      patch([[3.64,low,edge],[5.22,low,edge],[5.22,y,head],[3.64,y,head]]);
      for(const [outside,inside] of [[a,3.64],[b,5.22]]){
        patch([[outside,y,edge],[inside,low,edge],[inside,y,head],[outside,y,head]]);
        const front=[[outside,GROUND,edge],[inside,GROUND,edge],[inside,low,edge],[outside,y,edge]];
        facing(front,whole,curb,[0,0,north?-1:1],false);
      }
      const sign=north?1:-1, rise=(y-low)/Math.abs(head-edge);
      // Coarse transverse grooves catch the light across the leading edge.
      for(let j=0;j<12;j++){
        const p=.041+j*.033;
        box(4.43,low+p*rise+.002,edge+sign*p,1.48,.003,.009,j%4?curb:metal);
      }
    }
    landing(false);
    box(8.75, -0.074, 0.2, 1.7, 0.13, 15.9, curb);
    top(7.95, -7.7, 9.6, 8.15, -0.004, slab, 1.8);
    const stop = made('concrete', '#e6e4da', 0.82), edged = made('concrete', '#f0c02c', 0.7);
    for (let i = -4; i <= 2; i++) {
      if(i===1) continue;
      const x = i * 2.75 + 1.37;
      both(x, -0.05, 10.75, 1.7, 0.11, 0.19, stop); both(x, 0.015, 10.75, 1.66, 0.03, 0.13, stop);
      for (const e of [-1, 1]) { both(x + e * 0.79, -0.049, 10.75, 0.14, 0.114, 0.195, edged); box(x + e * 0.55, 0.032, 10.75, 0.028, 0.008, 0.028, dark); }
    }
    for (const x of [-1.6, 1.6]) { tube(x, GROUND, 9.7, 0.085, 0.085, 0.98, yellow);
      // A filled steel post: domed cap and two worn reflective bands.
      const cap = new THREE.Mesh(own(new THREE.SphereGeometry(0.085, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)), yellow); cap.position.set(x, GROUND + 0.98, 9.7); cap.scale.y = 0.45; scene.add(cap);
      for (const y of [0.52, 0.68]) tube(x, y, 9.7, 0.0865, 0.0865, 0.06, white);
      tube(x, GROUND, 9.7, 0.13, 0.1, 0.03, curb);
    }

    // Beside the doors: newspaper boxes and a bin.
    [['#2a568c', 'THE SEATTLE TIMES'], ['#a8332a', 'AUTO TRADER'], ['#d9a52a', 'SEATTLE WEEKLY']].forEach(([color, text], i) => {
      const x = -6.7 + i * 0.56;
      const paper = i ? null : models?.picture('paper');
      box(x, 0.24, 9.2, 0.08, 0.5, 0.08, dark); box(x, 0.8, 9.2, 0.46, 0.62, 0.4, solid(color, 0.45));
      const face = shown(texture(192, 240, (ctx, w, h) => {
        ctx.fillStyle = color; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d8d5c8'; ctx.fillRect(16, 60, w - 32, h - 84);
        ctx.fillStyle = '#23262b'; for (let k = 0; k < 11; k++) ctx.fillRect(26, 118 + k * 9, (k % 3 ? 0.72 : 0.6) * (w - 52), 3);
        ctx.fillStyle = '#58636b'; ctx.fillRect(26, 72, w - 52, 38); ctx.fillStyle = '#f4efe0'; ctx.font = '900 22px Arial'; ctx.textAlign = 'center'; ctx.fillText(text, w / 2, 38, w - 20);
        if (paper) ctx.drawImage(paper, 0, 0, paper.width, paper.height * 0.72, 16, 60, w - 32, h - 84);
        ctx.strokeStyle = '#10141a90'; ctx.lineWidth = 6; ctx.strokeRect(16, 60, w - 32, h - 84);
        ctx.fillStyle = '#ffffff1c'; ctx.beginPath(); ctx.moveTo(30, h - 24); ctx.lineTo(96, 60); ctx.lineTo(136, 60); ctx.lineTo(70, h - 24); ctx.fill();
      }), 0.62);
      for (const e of [-1, 1]) facing([[x - 0.2 * e, 0.55, 9.2 + e * 0.206], [x + 0.2 * e, 0.55, 9.2 + e * 0.206], [x + 0.2 * e, 1.07, 9.2 + e * 0.206], [x - 0.2 * e, 1.07, 9.2 + e * 0.206]], whole, face, [0, 0, e], false);
      box(x, 1.16, 9.2, 0.14, 0.1, 0.2, dark); box(x, 0.02, 9.2, 0.34, 0.03, 0.34, dark); box(x, 0.525, 9.412, 0.16, 0.02, 0.03, alloy0);
    });
    // A slatted bench against the glass.
    const slat=solid('#f2dcc0',.39,{map:texture(1024,128,(c,w,h)=>{
      const rand=dice(124);
      c.fillStyle='#834f28';c.fillRect(0,0,w,h);
      for(let n=0;n<4500;n++){
        c.fillStyle=n%3?'#391a0d19':'#e0a26724';c.fillRect(rand()*w,rand()*h,rand()*152,rand()*2);
      }
      const wear=c.createRadialGradient(510,64,0,510,64,357);
      wear.addColorStop(0,'#e7b37465');wear.addColorStop(1,'#bc844500');c.fillStyle=wear;c.fillRect(0,0,w,h);
      for(let j=0;j<280;j++){c.fillStyle='#d0a87880';c.fillRect(rand()*w,rand()**3*7,rand()*26,rand()*2);}
    })});
    for(let k=0;k<5;k++)both(-4.1,.42,8.5+k*.085,1.7,.03,.07,k===4?slat:plain);
    for (let k = 0; k < 3; k++) both(-4.1, 0.56 + k * 0.11, 8.455 - k * 0.018, 1.7, 0.08, 0.028, plain);
    for (const e of [-1, 0, 1]) {
      const x = -4.1 + e * 0.74;
      both(x, 0.395, 8.67, 0.05, 0.03, 0.42, dark); both(x, 0.19, 8.84, 0.05, 0.4, 0.05, dark); both(x, 0.4, 8.425, 0.05, 0.82, 0.04, dark); both(x, 0.005, 8.64, 0.06, 0.02, 0.5, dark);
      if (e) { both(x, 0.62, 8.63, 0.06, 0.03, 0.42, dark); both(x, 0.51, 8.83, 0.04, 0.22, 0.04, dark); }
    }

    // --- The strip across the lot ---
    const strip = frame(3, 27.4, Math.PI), units = [
      ['PIZZA HUT', '#ff4a38', 'food', '#c9a26a', 'pizza'], ['TACO TIME', '#ffb03a', 'food', '#b9b08c', 'taco'], ['TOWER RECORDS', '#ffd21f', 'records', '#8c8aa0', 'records'],
      ['MAYTAG LAUNDRY', '#7fb4ff', 'laundry', '#c8d2c8', 'laundry'], ['KODAK 1 HOUR PHOTO', '#ffc21a', 'photo', '#cfc9b6', 'photo'], ['ACE HARDWARE', '#ff5048', 'goods', '#b79f7a', 'hardware'],
    ];
    const wide = 6.3, reach = (units.length * wide) / 2;
    // Retail floor and the shared rear wall. Depth is measured into the strip.
    const DEEP = 17.96;
    strip.box(0, 2.1, -(DEEP + .04), reach * 2, 4.4, .1, dark);
    strip.box(0, 3.62, -DEEP / 2, reach * 2, 1.4, DEEP, dark);
    strip.box(0, 0.02, -DEEP / 2, reach * 2, 0.16, DEEP, dark);
    const inner = (color, roughness = 0.6, part = 0.42, extras = {}) => solid(color, roughness, { emissive: new THREE.Color(color).multiplyScalar(part), ...extras });
    const plaster = inner('#d8ceb4', 0.9, 0.5), chromed = inner('#c9ced2', 0.25, 0.16, { metalness: 0.8, envMapIntensity: 0.9 }), redSeat = inner('#a3201c', 0.45, 0.3), oak = inner('#8a5a33', 0.5, 0.3), ink = inner('#1b1d21', 0.5, 0.2), cloth = inner('#e9e2d2', 0.8, 0.45), mustard = inner('#d99b1f', 0.5, 0.35), teal = inner('#1d6a63', 0.5, 0.35);
    const window_ = own(new THREE.MeshStandardMaterial({ color: '#0b1014', roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, envMapIntensity: 2.4 }));
    shiny.push(window_);
    const tenants = window.GosterShops.build({ THREE, scene, ground:GROUND, light, clock, own, texture, sun, riverHour, strip, models, pictured, units, reach, wide, deep: DEEP, quad, shown, interior, neon,
      materials: { metal, dark, alloy0, warm, beam, timber, ink, cloth, chromed, oak, redSeat, mustard, plaster, teal, curb, stone, plank, window_ } });
    // Share the car paint probe. Correct for where a ray leaves the lot,
    // so a sign stays across the road when you walk past a pane.
    function shopGlass(mat, arcade) {
      if (!mat) return;
      const before=mat.onBeforeCompile, key=mat.customProgramCacheKey();
      mat.customProgramCacheKey=()=>key+'-plaza-pane-'+arcade;
      mat.onBeforeCompile=(shader, renderer)=>{
        before.call(mat,shader,renderer);
        Object.assign(shader.uniforms,{shopCapture:reflections.map,shopReady:reflections.strength,shopSky:sun,shopRain:showers});
        const vary='varying vec3 paneWorld, paneNormal;\n';
        shader.vertexShader=vary+shader.vertexShader.replace('#include <project_vertex>',
          '#include <project_vertex>\npaneWorld=(modelMatrix*vec4(transformed,1.)).xyz; paneNormal=mat3(modelMatrix)*normal;');
        shader.fragmentShader=vary+'uniform samplerCube shopCapture; uniform float shopReady, shopSky, shopRain;\n'+
          shader.fragmentShader.replace('#include <opaque_fragment>',`
          vec3 eyePane=cameraPosition-paneWorld;
          vec3 captureAt=vec3(1.4,1.06,16.8);
          bool sidePane=paneWorld.x>7.8 && paneWorld.z<8.1;
          bool exterior=${arcade?'eyePane.z<0.':'sidePane ? eyePane.x>0. : eyePane.z>0. && paneWorld.z>8.'};
          if(shopReady>.5 && exterior && paneWorld.y>0. && distance(cameraPosition,captureAt)>.03){
            vec3 viewPane=normalize(eyePane);
            vec3 paneN=normalize(paneNormal);
            vec3 ray=reflect(-viewPane,paneN);
            float angle=clamp(abs(dot(viewPane,paneN)),0.,1.);
            float grazes=pow(1.-angle,4.);
            vec3 edge=mix(vec3(-17.8,-.105,3.6),vec3(29.,13.,27.4),step(vec3(0.),ray));
            if(ray.z<0. && !sidePane)edge.z=8.12;
            vec3 ranges=abs(edge-paneWorld)/max(abs(ray),vec3(.0001));
            float travel=min(min(ranges.x,ranges.y),ranges.z);
            vec3 lookup=mix(normalize(paneWorld+ray*travel-captureAt),ray,smoothstep(.22,.72,ray.y));
            float across=sidePane?paneWorld.z:paneWorld.x;
            float ripple=sin(across*7.2+sin(paneWorld.y*3.5))+sin(across*43.);
            float silt=1.-smoothstep(${arcade?'.67,1.':'.05,.4'},paneWorld.y);
            lookup.y+=ripple*(.0015+.001*shopRain);
            vec3 reflected=textureLod(shopCapture,lookup,.62+.67*silt+.55*smoothstep(3.,15.,length(eyePane))).rgb;
            float strength=.082+.088*shopSky+.035*shopRain+.57*grazes;
            float alpha=max(diffuseColor.a,strength);
            vec3 dust=vec3(.088,.099,.094)*silt*(.79+.18*ripple);
            outgoingLight=mix(outgoingLight,reflected*vec3(.92,1.,.98),min(.975,strength/alpha))+dust;
            diffuseColor.a=alpha;
          }
          #include <opaque_fragment>`);
      };
    }
    shopGlass(frontGlass,false);
    shopGlass(window_,true);
    landing(true);
    units.forEach(([name, color, kind, wall, photo], i) => {
      const u = -reach + (i + 0.5) * wide, l = u - wide / 2, r = u + wide / 2;
      const bay = (wide - 0.2) / 4, door = l + 0.1 + 1.5 * bay;
      for (const [a, b] of [[l, door - bay / 2], [door + bay / 2, r]]) { strip.wall(a, 0.1, b, 0.62, 0.02, stone, 1.5); strip.box((a + b) / 2, 0.36, -0.08, b - a, 0.54, 0.1, plaster); strip.box((a + b) / 2, 0.635, -0.12, b - a, 0.03, 0.26, oak); }
      strip.box(l + 0.03, 1.5, -DEEP / 2, 0.1, 2.9, DEEP, plaster); strip.box(r - 0.03, 1.5, -DEEP / 2, 0.1, 2.9, DEEP, plaster); strip.box(u, 2.9, -DEEP / 2, wide, 0.05, DEEP, plaster);
      strip.wall(l, 2.75, r, 3.1, 0.03, plank, 2);
      for (const [a,b] of [[l+.1,door-bay/2],[door+bay/2,r-.1]]) strip.wall(a,.665,b,2.75,.03,window_);
      strip.wall(door-bay/2,2.2,door+bay/2,2.75,.03,window_);
      for (let k = 0; k <= 4; k++) strip.box(l + 0.1 + k * bay, 1.43, 0.05, 0.07, 2.66, 0.1, dark);
      for (const y of [2.2, 2.74]) strip.box(u, y, 0.056, wide - 0.15, 0.06, 0.1, dark);
      for (const [a, b] of [[l + 0.08, door - bay / 2], [door + bay / 2, r - 0.08]]) strip.box((a + b) / 2, 0.65, 0.056, b - a, 0.06, 0.1, dark);
      strip.box(door,.115,.1,1.4,.02,.2,alloy0);
      strip.box(door,2.168,.113,1.46,.102,.136,dark);
      for (const e of [-1, 1]) strip.box(door + e * 0.71, 1.43, 0.05, 0.1, 2.66, 0.08, dark);
      const gabled = i === 1 || i === 4;
      if (!window.GosterShops) board(strip, photo, name, color, u, 3.82, 4.1, 0.8, 2.57);
      if (gabled) {
        strip.peak(u - 3.079, u + 3.079, 4.022, 6.051, 2.46, plank, 2);
        // The camera can see up under the entire eave. Skin both slopes
        // below the tiles, close the bargeboards and run the fascia back.
        for(const e of [-1,1]){
          const low=u+3.1*e;
          facing([strip.at(low,4.012,2.752),strip.at(low,4.012,-1.5),
            strip.at(u,6.052,-1.5),strip.at(u,6.052,2.752)],
            [[0,0],[2.5,0],[2.5,2.2],[0,2.2]],plank,[0,-1,0]);
          strip.box(u+3.077*e,4.068,.625,.062,.129,4.27,timber);
          strip.box(u+3.082*e,4.127,.625,.076,.022,4.28,dark);
          strip.box(u+2.951*e,3.691,2.378,.102,.861,.163,timber);
          facing([strip.at(u+2.997*e,3.16,2.46),strip.at(u+2.997*e,3.16,1.49),
            strip.at(u+2.997*e,4.076,1.49),strip.at(u+2.997*e,4.076,2.46)],whole,plank,[-e,0,0]);
        }
        strip.box(u,4.072,2.375,6.02,.162,.176,timber);
        strip.box(u,3.656,2.294,5.988,.777,.225,plank);
        strip.box(u,3.285,2.383,6.031,.139,.194,dark);
        for (const e of [-1, 1]) facing([strip.at(u + e * 3.1, 4.12, 2.75), strip.at(u + e * 3.1, 4.12, -1.5), strip.at(u, 6.16, -1.5), strip.at(u, 6.16, 2.75)], [[0, 0], [2.5, 0], [2.5, 2.2], [0, 2.2]], roof, [0, 1, 0]);
      }
      // Walkway lights, then a timber post on river rock.
      for (const d of [-1.62, 1.62]) strip.box(u + d, 2.99, 1.2, 0.359, 0.047, 0.357, warm);
    });
    facing([strip.at(-reach, 3.02, 0), strip.at(reach, 3.02, 0), strip.at(reach, 3.02, 2.4), strip.at(-reach, 3.02, 2.4)], [[0, 0], [19, 0], [19, 1.2], [0, 1.2]], plank, [0, -1, 0]);
    strip.box(0, 3.14, 2.3, reach * 2 + 0.3, 0.26, 0.14, beam);
    strip.slope(-reach - 0.2, reach + 0.2, 3.26, 2.45, 4.95, 0.75, roof, 1.7);
    strip.box(0, 4.98, 0.7, reach * 2 + 0.5, 0.1, 0.24, dark);
    // The tiled canopy turns back into a low, gravel-surfaced membrane.
    // Cap the valleys, end returns and rear faces of the two false gables.
    strip.slope(-reach-.2,reach+.2,4.95,.75,4.32,-.84,roof,1.7);
    for(const sign of [-1,1]){
      const x=sign*(reach+.155);
      // Level cedar siding with the rake trim following the two pitches.
      const rake=(z0,y0,z1,y1)=>{
        const cap=(a,b)=>facing([strip.at(x,a,z0),strip.at(x,b,z1),strip.at(x,y1,z1),strip.at(x,y0,z0)],
          [[z0/1.46,a/1.46],[z1/1.46,b/1.46],[z1/1.46,y1/1.46],[z0/1.46,y0/1.46]],plank,[-sign,0,0]);
        cap(3.05,3.05);
        const edge=x+sign*.055;
        facing([strip.at(edge,y0-.105,z0),strip.at(edge,y1-.105,z1),strip.at(edge,y1+.02,z1),strip.at(edge,y0+.02,z0)],whole,beam,[-sign,0,0]);
        facing([strip.at(x,y0-.105,z0),strip.at(x,y1-.105,z1),strip.at(edge,y1-.105,z1),strip.at(edge,y0-.105,z0)],whole,beam,[0,-1,0]);
      };
      rake(2.45,3.26,.75,4.95);rake(.75,4.95,-.84,4.32);
    }
    // Open folded gutter. Drain into vertical leaders at the two end piers.
    const channel=solid('#514e48',.47,{metalness:.42});
    for(const side of [-1,1]){
      const down=side*(reach-.085);
      strip.box(down,1.525,2.28,.083,2.82,.079,channel);
      strip.box(down,2.949,2.393,.083,.083,.298,channel);
      strip.box(down,3.047,2.503,.084,.188,.083,channel);
      strip.box(down,.107,2.363,.087,.088,.251,channel);
      for(const y of [.21,.69,1.92,2.76])strip.box(down,y,2.28,.106,.031,.103,metal);
      for(const u of [side*(reach+.192),side*(reach-6.2)])strip.box(u,3.203,2.491,.017,.111,.144,channel);
      const centre=side*(reach-3.004);
      strip.box(centre,3.154,2.491,6.393,.019,.143,channel);
      for(const d of [2.422,2.56])strip.box(centre,3.202,d,6.393,.1,.015,channel);
      strip.box(centre,3.254,2.564,6.4,.017,.021,metal);
      for(let j=0;j<8;j++)strip.box(side*(reach-j*.85),3.223,2.47,.029,.022,.203,channel);
    }
    for(const u of [-9.45,9.45]){
      facing([strip.at(u-3.1,4.12,-1.49),strip.at(u+3.1,4.12,-1.49),
              strip.at(u,6.16,-1.49),strip.at(u-.001,6.16,-1.49)],
              [[0,0],[3,0],[1.5,1],[1.5,1]],plank,[0,0,1]);
      strip.box(u,6.164,.624,.105,.088,4.28,dark);
      for(const sign of [-1,1]){
        const p=strip.at(u+3.1*sign,4.12,2.749),q=strip.at(u,6.16,2.749);
        facing([p,q,[q[0],6.033,q[2]],[p[0],3.993,p[2]]],[[0,0],[2,0],[2,.086],[0,.086]],timber,[0,0,-1]);
      }
    }
    // Continuous gutters below the signs. The outlets run against the
    // back of the posts, clear of the doors and the pedestrian path.
    strip.box(0,3.198,2.534,2*reach+.28,.134,.123,dark);
    strip.box(0,3.254,2.604,2*reach+.31,.023,.029,metal);
    for(let i=0;i<=12;i++)strip.box(-reach+wide*i/2,3.198,2.548,.036,.152,.147,metal);
    for(const u of [-reach,-6.3,6.3,reach]){
      strip.box(u+.151,3.107,2.346,.078,.073,.448,metal);
      strip.box(u+.151,2.03,2.162,.078,2.146,.076,metal);
      for(const y of [1.16,1.93,2.73])strip.box(u+.146,y,2.162,.106,.035,.102,dark);
    }
    const compressors=[[-12.63,35,4.33],[5.85,31.8,4.33],[17.48,38.72,4.33],[38.53,4.61,3.615],
      [-3.2,-1.5,3.405],[3.6,-3.4,3.405]];
    const flues=[[20.3,33.2],[12.52,33.3],[-.16,41.32]];
    const racks=[[U(1,5.2),-2.6],[U(3,2.2),-2.9]];
    const vents=[[.5,-5.5],[5.8,.6],[-6,3],[15.5,-21.6],[20.5,-21.6]];
    // Paint roofing felt in metres. Joints are staggered on adjacent rolls.
    // Bake contact darkening and runoff into the surface, including on mobile.
    function deck(x0,x1,z0,z1,y){
      const w=x1-x0,d=z1-z0,x=(x0+x1)/2,z=(z0+z1)/2;
      const felt=texture(Math.round(w*42),Math.round(d*42),(ctx,W,H)=>{
        const rng=dice(13269);
        for(let j=0;j<d;j++)for(let i=-1;i<w/6;i++){
          const u=(i*6+(j%2)*3)*42,v=j*42;
          const base=77+Math.floor(10*rng());
          ctx.fillStyle='rgb('+base+','+(base+2)+','+(base+4)+')';ctx.fillRect(u,v,253,43);
          ctx.fillStyle='#131714a6';ctx.fillRect(u,v,1,42);ctx.fillRect(u,v,252,1.4);
          ctx.fillStyle='#ccccba87';ctx.fillRect(u,v+1.6,252,.85);
          for(let n=0;n<16;n++){
            ctx.fillStyle='#3836303f';ctx.fillRect(u+rng()*197,v+2+38*rng(),2+rng()*42,.35+rng()*1.5);
          }
        }
        for(let i=0;i<W*H*.105;i++){
          ctx.fillStyle=rng()<.49?'#20232363':'#c5c6be51';ctx.fillRect(rng()*W,rng()*H,rng()*2+.5,rng()*1.5+.5);
        }
        function contact(X,Z,a,b){
          if(X<x0||X>x1||Z<z0||Z>z1)return;
          ctx.save();
          for(const blur of [36,10]){
            ctx.shadowColor='#100f0dd6';ctx.shadowBlur=blur;ctx.fillStyle='#1e201f';
            ctx.fillRect((X-x0-a/2)*42,(Z-z0-b/2)*42,a*42,b*42);
          }
          ctx.restore();
        }
        for(const [X,Z] of compressors){contact(X,Z,1.88,1.38);contact(X+1.61,Z,1.46,.61);}
        for(const [X,Z] of flues)contact(X,Z,.89,.89);
        for(const [X,Z] of vents)contact(X,Z,.54,.54);
        if(!light)for(const [u,v] of racks){const [X,,Z]=strip.at(u,0,v);contact(X,Z,2.08,.71);}
        ctx.shadowColor='#121010f0';ctx.shadowBlur=22;ctx.strokeStyle='#262626';ctx.lineWidth=7;ctx.strokeRect(0,0,W,H);
      });
      const membrane=own(new THREE.MeshStandardMaterial({map:felt,roughness:.77,color:0xb0b6be}));
      facing([[x0,y,z0],[x1,y,z0],[x1,y,z1],[x0,y,z1]],[[0,1],[1,1],[1,0],[0,0]],membrane,[0,1,0],false);
      for(const edge of [x0,x1]){
        both(edge,y+.089,z,.126,.216,d,metal);
        both(edge,y+.197,z,.16,.027,d+.14,dark);
        for(let j=z0+.2;j<z1;j+=2.4)both(edge,y+.21,j,.177,.028,.054,metal);
      }
      for(const edge of [z0,z1]){
        both(x,y+.082,edge,w,.192,.126,metal);
        both(x,y+.19,edge,w+.14,.027,.155,dark);
        for(let j=x0+.2;j<x1;j+=2.4)both(j,y+.206,edge,.054,.028,.174,metal);
      }
    }
    deck(-15.89,21.89,27.59,45.32,4.328);
    deck(31.28,42.46,-1.44,8.44,3.612);
    // Separate the outside skin from the one-sided suspended ceiling.
    both(0,3.357,.124,15.82,.072,16.042,metal);
    deck(-7.914,7.914,-7.915,8.148,3.403);
    deck(10.14,25.86,-24.69,-16.31,4.187);
    for(const [x,z] of vents){
      const y=z<-15?4.187:3.403;
      both(x,y+.037,z,.505,.08,.505,dark);
      tube(x,y+.066,z,.143,.097,.147,metal);
      tube(x,y+.205,z,.094,.094,.484,alloy0);
      tube(x,y+.683,z,.137,.137,.096,dark);
      tube(x,y+.775,z,.205,.129,.081,metal);
    }
    // Steel service curbs, condensers with horizontal louvres, exhaust
    // stacks and rain caps. Different duct runs serve the two kitchens.
    for(const [x,z,y] of compressors){
      both(x,y+.096,z,1.83,.206,1.31,dark);
      both(x,y+.592,z,1.94,.87,1.43,alloy0);
      both(x,y+1.049,z,2.012,.07,1.51,metal);
      for(const sign of [-1,1]){
        both(x-.31,y+.61,z+sign*.72,1.163,.648,.028,ink);
        for(let k=0;k<9;k++)both(x-.31,y+.346+k*.067,z+sign*.747,1.166,.025,.052,metal);
        both(x+.584,y+.632,z+sign*.72,.509,.708,.043,metal);
      }
      if(!light){
        tube(x-.348,y+1.084,z,.491,.489,.032,dark);
        for(let j=-4;j<=4;j++)both(x-.348+j*.099,y+1.124,z,.016,.012,Math.sqrt(.98**2-4*(j*.099)**2),metal);
      }
      both(x+1.649,y+.49,z,1.396,.461,.646,metal);
      both(x+2.11,y+.248,z,.461,.484,.641,metal);
      for(const a of [1.15,1.74,2.313])both(x+a,y+.492,z,.035,.495,.676,alloy0);
    }
    if(!light)for(const [u,v] of racks){
      // Two split systems with mounting bars and a riser for the line set.
      strip.box(u,4.397,v,2.11,.143,.742,dark);
      for(const s of [-1,1]){
        strip.box(u+s*.751,4.608,v,.069,.337,.584,metal);
        strip.box(u,4.79,v+s*.182,2.07,.052,.064,metal);
      }
      strip.box(u,4.703,v-.205,.084,.568,.129,metal);
    }
    for(const [x,z] of flues){
      both(x,4.396,z,.872,.137,.871,dark);
      tube(x,4.458,z,.264,.182,.841,metal);
      tube(x,5.286,z,.235,.235,.145,dark);
      tube(x,5.421,z,.358,.154,.129,metal);
    }
    // A pay phone, gumball machines and the ice chest.
    const phone = -reach + 4 * wide, gum = -reach + 3 * wide + 0.62, ice = reach - 1.0, steel = inner('#a9b1b6', 0.3, 0.12, { metalness: 0.5, envMapIntensity: 0.8 });
    strip.box(phone, 1.42, 0.12, 0.5, 0.95, 0.2, steel); strip.box(phone, 1.96, 0.26, 0.56, 0.16, 0.5, blue); for (const e of [-1, 1]) strip.box(phone + e * 0.27, 1.5, 0.26, 0.025, 0.8, 0.46, metal);
    strip.box(phone, 1.46, 0.25, 0.28, 0.46, 0.1, chromed); for (let k = 0; k < 12; k++) strip.box(phone + 0.035 + (k % 3) * 0.036, 1.54 - Math.floor(k / 3) * 0.036, 0.305, 0.024, 0.024, 0.012, white);
    strip.box(phone, 1.06, 0.24, 0.42, 0.06, 0.24, ink);
    strip.wall(phone - 0.25, 1.89, phone + 0.25, 2.03, 0.514, shown(texture(256, 72, (ctx, w, h) => { ctx.fillStyle = '#1c4f9c'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#ffffff'; ctx.font = '900 46px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('PHONE', w / 2, h / 2 + 3); }), 1.15));
    const vending=window.GosterCedarProps.vending({
      T:THREE, scene, own, texture, strip, quad, shown, inner, pictured, light, reflections,
      gum, ice, vend:-reach+2.4*wide+1.46, metal, chromed, blue, dark, ink, white
    });

    // Today's special, in chalk on the board outside the second shop.
    if (models?.has('shops') && !light) {
      const c = Math.cos(0.25), s = Math.sin(0.25), on = (a, y, d) => strip.at(-reach + wide + 4.83 + a * c + d * s, y, 0.75 - a * s + d * c);
      quad([on(-0.24, 0.3, 0.232), on(0.24, 0.3, 0.232), on(0.24, 1.0, 0.098), on(-0.24, 1.0, 0.098)], whole, shown(texture(256, 360, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h); ctx.textAlign = 'center'; ctx.globalAlpha = 0.9; ctx.font = '700 46px Segoe Print, Comic Sans MS, cursive';
        [['TODAY', '#ffffff', 50], ['Taco', '#ffd23e', 118], ['Plate', '#ffd23e', 168], ['$3.49', '#ff8f7a', 238], ['+ soup', '#bfe3c0', 300], ['of the day', '#bfe3c0', 342]].forEach(([line, color, y]) => { ctx.fillStyle = color; ctx.fillText(line, w / 2, y, w - 16); });
      }), 0.62, { transparent: true, depthWrite: false }), false);
    }

    // Benches under the arcade.
    for (const u of [-5.37, 10.82]) {
      for (let k = 0; k < 5; k++) strip.box(u, 0.55, 0.56 + 0.094 * k, 1.24, 0.047, 0.085, timber);
      for (let k = 0; k < 3; k++) strip.box(u, 0.75 + k * 0.104, 0.5, 1.24, 0.091, 0.047, timber);
      for (const e of [-0.505, 0.505]) {
        strip.box(u + e, 0.52, 0.46, 0.047, 0.844, 0.041, dark);
        strip.box(u + e, 0.321, 0.895, 0.046, 0.442, 0.046, dark);
        strip.box(u + e, 0.51, 0.7, 0.062, 0.05, 0.539, dark);
      }
    }

    // --- Espresso hut: no town up here is without one ---
    const cafe=window.GosterCoffee.build({THREE,scene,own,texture,shown,board,frame,quad,facing,plank,roof,timber,curb,warm,dark,metal,ink,cloth,chromed,teal,green,riverHour,clock});

    // --- Fuel stop beyond the side window ---
    const fuel = frame(27.5, 3.5, -Math.PI / 2);
    window.GosterMarket.forecourt({T:THREE,own,texture,shown,fuel,board,quad,scene,white,blue,red,metal,dark,curb,chromed,yellow});
    const market=window.GosterMarket.build({frame,quad,shown,own,texture,scene,THREE,metal,dark,cloth,blue,red,ink,chromed,teal,white,warm,curb,sign});
    // Its price sign, at prices nobody has seen since.
    const price = frame(18.2, 8.7, -2.0);
    for (const u of [-0.85, 0.85]) price.box(u, 1.6, 0, 0.14, 3.4, 0.14, metal);
    price.box(0, 4.0, 0, 2.1, 2.3, 0.3, blue);
    const priceFace=shown(texture(384, 432, (ctx, w, h) => {
      ctx.fillStyle = '#123f86'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#c8232c'; ctx.fillRect(0, 82, w, 8); ctx.fillStyle = '#f4f1e2'; ctx.textAlign = 'center'; ctx.font = '900 58px Arial'; ctx.fillText('CHEVRON', w / 2, 66, w * 0.88);
      [['REGULAR', '1.19'], ['PLUS', '1.29'], ['SUPREME', '1.37']].forEach(([grade, cost], k) => {
        const y = 96 + k * 108;
        ctx.fillStyle = '#f4f1e2'; ctx.fillRect(18, y, w - 36, 94); ctx.fillStyle = '#1c2420'; ctx.textAlign = 'left';
        ctx.font = '900 29px Arial'; ctx.fillText(grade, 30, y + 58, 130); ctx.font = '900 76px Arial'; ctx.fillText(cost, 172, y + 74, 146); ctx.font = '900 30px Arial'; ctx.fillText('9', 326, y + 38);
      });
    }),1.02);
    for(const side of [price,frame(18.2,8.7,Math.PI-2)])
      side.wall(-.98,2.9,.98,5.1,.16,priceFace);
    for(const u of [-.85,.85]){
      price.box(u,.04,0,.415,.29,.415,curb);
      price.box(u,.204,0,.283,.041,.283,metal);
      for(const x of [-.105,.105])for(const z of [-.105,.105])
        price.box(u+x,.238,z,.035,.047,.035,alloy0);
      const [x,,z]=price.at(u,GROUND,0);
      sheet(x,GROUND+.005,z,1.31,1.31,shadowMaterial,0,-Math.PI/2).renderOrder=1;
    }

    // Double-sided road directory. The painted inserts share a single texture,
    // and all of the rails and post hardware join the existing box batches.
    {
      const pylon = frame(-11.4, 18.6, 2.62);
      const other = frame(-11.4, 18.6, 2.62 + Math.PI);
      const high = 5.30, low = 1.80;
      const directory = texture(1200, 1400, ctx => {
        if (window.GosterCedarProps?.directoryFace) return window.GosterCedarProps.directoryFace(ctx, models);
        // Remain readable if the helper was absent from a cached page.
        ctx.fillStyle = '#e8dfca'; ctx.fillRect(0, 0, 1200, 1400);
        ctx.fillStyle = '#23483b'; ctx.textAlign = 'center'; ctx.font = 'bold 93px Georgia';
        for (const [y, text] of [[130, 'CEDAR RIVER PLAZA'], [675, 'PIZZA HUT       TACO TIME'], [850, 'TOWER RECORDS'],
          [992, 'MAYTAG LAUNDRY'], [1145, 'KODAK 1 HOUR PHOTO'], [1333, 'ACE HARDWARE']]) ctx.fillText(text, 600, y, 1120);
        window.GosterStoreLogo.paint(ctx, 600, 380, 980);
      });
      const inserts = own(new THREE.MeshStandardMaterial({
        color: '#636970', map: directory, roughness: 0.37, envMapIntensity: 0.34,
        emissive: '#fff4e4', emissiveMap: directory,
      }));
      // Light the actual letters through the diffuser. Fade the fluorescent
      // backlights in daylight, leaving a faint reflection on the acrylic.
      inserts.onBeforeCompile = shader => {
        shader.uniforms.plazaDay = sun;
        shader.fragmentShader = 'uniform float plazaDay;\n' + shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n' +
          'float tubeFalloff = 1.0 - 0.13 * pow(abs(vMapUv.x * 2.0 - 1.0), 5.0);\n' +
          'totalEmissiveRadiance *= mix(1.28 * tubeFalloff, 0.39, plazaDay);'
        );
      };
      shiny.push(inserts);
      pylon.box(0, 3.55, 0, 3.15, 3.67, 0.42, beam);
      pylon.box(0, 1.74, 0, 3.24, 0.095, 0.51, dark);
      pylon.box(0, 1.80, 0, 3.22, 0.035, 0.52, metal);
      const address=shown(texture(896,128,(c,w,h)=>{
        c.fillStyle='#243e4c';c.fillRect(0,0,w,h);c.strokeStyle='#ede7cd';c.lineWidth=4;c.strokeRect(7,7,w-14,h-14);
        c.fillStyle='#eee7d4';c.font='900 91px Arial';c.textAlign='center';c.fillText('911  RIVER  RD',448,98,750);
        const rand=dice(911);
        for(let i=0;i<950;i++){c.fillStyle=i%3?'#2b23153b':'#d6c79829';c.fillRect(rand()*w,rand()*h,rand()*10,rand()*4);}
      }),.62);
      for (const side of [pylon, other]) {
        // Separate the enamel plate and the lip above it at grazing angles.
        side.box(0,1.578,.254,1.346,.199,.049,metal);
        for(const edge of [-1,1])side.box(edge*.47,1.694,.198,.045,.192,.086,dark);
        side.wall(-.65,1.491,.65,1.665,.282,address);
        for(const sign of [-1,1])side.box(.608*sign,1.578,.285,.021,.021,.007,alloy0);
        side.wall(-1.50, low, 1.50, high, 0.218, inserts);
        for (const n of [0, 215, 545, 740, 890, 1040, 1190, 1400]) {
          const y = high - n / 400;
          side.box(0, y, 0.228, 3.055, 0.036, 0.042, dark);
          side.box(0, y + 0.011, 0.251, 3.055, 0.007, 0.008, metal);
        }
        side.box(-0.36, high - 642.5 / 400, 0.229, 0.037, 0.48, 0.041, dark);
        for (const s of [-1, 1]) {
          side.box(1.524 * s, 3.55, 0.225, 0.069, 3.59, 0.07, dark);
          side.box(1.551 * s, 3.55, 0.261, 0.014, 3.56, 0.01, metal);
          for (const y of [1.84, 2.72, 3.61, 4.47, 5.26]) side.box(1.517 * s, y, 0.266, 0.021, 0.021, 0.015, alloy0);
        }
        // Both slopes seat on a solid soffit and cedar bargeboards.
        side.slope(-1.83, 1.83, 5.42, 0.59, 5.94, 0, roof, 1.7);
        side.box(0, 5.367, 0.56, 3.66, 0.108, 0.068, beam);
        side.box(0, 5.422, 0.588, 3.68, 0.024, 0.024, metal);
        side.box(0, 5.314, 0.55, 3.66, 0.022, 0.095, dark);
        for (const u of [-1.52, -0.76, 0, 0.76, 1.52]) side.box(u, 5.31, 0.39, 0.095, 0.095, 0.31, timber);
      }
      pylon.box(0, 5.38, 0, 3.65, 0.08, 1.10, timber);
      pylon.box(0, 5.94, 0, 3.71, 0.052, 0.085, dark);
      for (const s of [-1, 1]) {
        const gable = frame(-11.4 + 1.826 * s * pylon.along[0], 18.6 + 1.826 * s * pylon.along[2], 2.62 + s * Math.PI / 2);
        gable.peak(-0.59, 0.59, 5.42, 5.94, 0, plank, 1.1);
        for (const u of [-0.18, -0.09, 0, 0.09, 0.18]) gable.box(u, 5.57, 0.006, 0.035, 0.18 - Math.abs(u) * 0.48, 0.015, dark);
      }

      // Footings run all the way round. Collars, through bolts, a conduit
      // and isolator box stay visible at pedestrian eye height.
      const litter = shown(texture(384, 384, ctx => {
        const r = dice(1031);
        // Rain carries leaf fragments and grit against the upstream corners.
        ctx.shadowColor = '#110e0be6'; ctx.shadowBlur = 17;
        ctx.fillStyle = '#100d08d0'; ctx.fillRect(99, 99, 186, 186);
        ctx.shadowBlur = 0;
        for (let k = 0; k < 1050; k++) {
          const a = r() * Math.PI * 2;
          const d = 94 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) + 51 * Math.pow(r(), 3);
          ctx.fillStyle = k % 9 ? '#26180d78' : '#8554229d';
          ctx.fillRect(192 + Math.sin(a) * d, 192 + Math.cos(a) * d, r() * 3 + 1, r() * 2 + 1);
        }
        for (let k = 0; k < 23; k++) {
          ctx.save();
          ctx.translate(64 + r() * 228, 277 + r() * 54);
          ctx.rotate(r() * 6.28);
          const n = 0.35 + 0.75 * r(); ctx.scale(n, n);
          ctx.fillStyle = ['#643115', '#884518', '#5e4225', '#836126'][k % 4];
          ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(-9, 1); ctx.lineTo(-5, 1); ctx.lineTo(-6, -6);
          ctx.lineTo(-3, -4); ctx.lineTo(0, -11); ctx.lineTo(3, -4); ctx.lineTo(7, -6); ctx.lineTo(5, 1);
          ctx.lineTo(9, 1); ctx.fill();
          ctx.fillStyle = '#362212'; ctx.fillRect(-0.5, -6, 1, 18);
          ctx.restore();
        }
      }), 0.84, { transparent: true, depthWrite: false });
      for (const u of [-1.3, 1.3]) {
        pylon.box(u, 1.48, 0, 0.34, 0.73, 0.34, timber);
        pylon.box(u, GROUND + 0.08, 0, 0.86, 0.16, 0.86, curb);
        pylon.box(u, 0.074, 0, 0.79, 0.052, 0.79, dark);
        for (const s of [-1, 1]) {
          pylon.end(u + s * 0.36, 0.1, 1.1, -0.36, 0.36, stone, 1.5, s);
          const side = s < 0 ? other : pylon;
          side.wall(s * u - 0.36, 0.1, s * u + 0.36, 1.1, 0.36, stone, u < 0 ? 1.50 : 1.36);
          for (const y of [1.24, 1.62]) {
            side.box(s * u, y, 0.181, 0.32, 0.09, 0.026, dark);
            for (const a of [-0.105, 0.105]) side.box(s * u + a, y, 0.202, 0.035, 0.035, 0.017, metal);
          }
        }
        pylon.box(u, 1.125, 0, 0.81, 0.085, 0.81, curb);
        pylon.box(u, 1.175, 0, 0.44, 0.025, 0.44, metal);
        pylon.box(u, 1.24, 0, 0.363, 0.11, 0.363, dark);
        const y = GROUND + 0.006;
        const patch = [[-0.9, 0.9], [0.9, 0.9], [0.9, -0.9], [-0.9, -0.9]];
        if (u > 0) patch.push(patch.shift());
        facing(patch.map(([x, z]) => pylon.at(u + x, y, z)), whole, litter, [0, 1, 0], false);
      }
      pylon.box(-1.109, 1.44, 0, 0.031, 0.57, 0.031, metal);
      pylon.box(-1.3, 1.433, 0.215, 0.227, 0.25, 0.097, metal);
      pylon.box(-1.3, 1.433, 0.267, 0.203, 0.219, 0.014, alloy0);
      pylon.box(-1.225, 1.43, 0.279, 0.018, 0.063, 0.026, dark);
      pylon.box(-1.32, 1.45, 0.277, 0.13, 0.059, 0.01, yellow);
      for (let k = 0; k < 3; k++) pylon.box(-1.32, 1.462 - k * 0.013, 0.284, 0.087, 0.006, 0.006, dark);
    }

    // --- Lights, poles and wires ---
    const halo = shown(texture(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#fff0cf'); g.addColorStop(0.1, '#ffd79a90'); g.addColorStop(0.35, '#ffc27a20'); g.addColorStop(1, '#ffb06000');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    }), 1, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    for (const [x, z] of [[-8.18, 10.51], [10.9, 11.26], [11.22, 8.2], [-14.5, 12.5], ...service.lamps]) {
      tube(x, GROUND, z, 0.3, 0.27, 0.8, curb);
      both(x,.707,z,.314,.032,.314,metal);
      for(const dx of [-.12,.12])for(const dz of [-.12,.12])
        both(x+dx,.743,z+dz,.039,.053,.039,alloy0);
      tube(x, 0.69, z, 0.15, 0.15, 0.05, dark); tube(x, 0.72, z, 0.085, 0.055, 5.9, dark); both(x, 6.6, z, 1.5, 0.07, 0.08, dark);
      for (const e of [-1, 1]) { both(x + e * 0.75, 6.56, z, 0.5, 0.16, 0.34, dark); both(x + e * 0.75, 6.46, z, 0.42, 0.06, 0.28, warm); }
      for (const y of mirrored ? [6.4, 2 * GROUND - 6.4] : [6.4]) sheet(x, y, z - 0.2, 3.6, 2.4, halo, Math.atan2(-x, 4 - z)).renderOrder = 2;
    }
    // The lamps show in the wet air under them.
    const airlight = own(new THREE.ShaderMaterial({
      uniforms: { sun,showers },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vAt, vOut, vWorld; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = position; vOut = mat3(modelMatrix) * normal; vWorld = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `uniform float sun,showers; varying vec3 vAt, vOut, vWorld;
        void main() {
          float rim = abs(dot(normalize(vOut), normalize(cameraPosition - vWorld)));
          float down = clamp(0.5 - vAt.y / 6.2, 0.0, 1.0);
          gl_FragColor = vec4(vec3(1.0, 0.76, 0.46) * pow(rim, 2.4) * pow(1.0 - down, 1.7) * (.014+.122*showers) * (1.0 - sun), 1.0);
        }`,
    }));
    const cone = own(new THREE.CylinderGeometry(0.16, 2.5, 6.2, 40, 1, true));
    for (const [x, z] of [[-8.18, 10.51], [10.9, 11.26], [11.22, 8.2], [-14.5, 12.5], ...service.lamps]) for (const e of [-0.75, 0.75]) {
      const mesh = new THREE.Mesh(cone, airlight);
      mesh.position.set(x + e, 3.32, z); mesh.renderOrder = 3;
      scene.add(mesh);
    }
    // Rain falls on the graphics card: every streak only needs the time.
    const streaks=light?1780:6800,fall=new Float32Array(streaks*6),tip=new Float32Array(streaks*2);
    const stopHeight=new Float32Array(streaks*2),drizzle=dice(26867);
    const covers=canopies.concat(parked.map(([x,z,a,name])=>{
      const along=Math.abs(Math.cos(a))>.5, truck=name==='pickup'||name==='cruiser';
      return [x,z,along?2.47:1.04,along?1.04:2.47,truck?1.83:1.46];
    }));
    for(let i=0;i<streaks;i++){
      let x,z;
      if(i<streaks*.15){
        const p=highway.at(34+drizzle()*48,drizzle()*11-5.5);
        x=p.x;z=p.z;
      }else if(i<streaks*.44){
        x=-17+drizzle()*49;z=8+drizzle()*19;
      }else{
        x=-21+drizzle()*67;z=-23+drizzle()*74;
      }
      let stop=GROUND;
      for(const [cx,cz,w,d,h] of covers)
        if(Math.abs(x+.022*h-cx)<w+.03*h&&Math.abs(z-cz)<d+.04)stop=Math.max(stop,h);
      if(Math.abs(x-16.5)<1.53&&Math.abs(z-13.2)<1.76)stop=Math.max(stop,3.22);
      const phase=drizzle();
      fall.set([x,phase,z,x,phase,z],i*6);
      stopHeight[2*i]=stopHeight[2*i+1]=stop;
      tip[2*i+1]=1;
    }
    const shower = own(new THREE.BufferGeometry());
    shower.setAttribute('position', new THREE.BufferAttribute(fall, 3));
    shower.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
    shower.setAttribute('impact',new THREE.BufferAttribute(stopHeight,1));
    shower.computeBoundingSphere();
    shower.boundingSphere.radius+=10;
    const wetAir = new THREE.LineSegments(shower, own(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { clock, showers, traffic },
      vertexShader: `uniform float clock, showers; uniform vec4 traffic;
        attribute float tip,impact; varying vec4 vTint;
        void main() {
          float seed=fract(position.x*7.31+position.z*3.7);
          float pace=7.4+seed*3.34;
          float y=fract(position.y-clock*pace/9.)*9.-.108;
          float len=(.093+.227*seed)*(.62+.38*showers);
          vec2 diff=position.xz-traffic.xy;
          vec2 axis=traffic.zw;
          bool wagon=abs(dot(diff,axis))<2.61 && abs(dot(diff,vec2(-axis.y,axis.x)))<1.09;
          float floorY=wagon?max(impact,1.49):impact;
          float height=max(floorY,y+tip*len);
          // Gusts bend the tops of the streaks around their surveyed impacts.
          float gust=sin(clock*.77-position.x*.083-position.z*.051)+.46*sin(clock*1.51-position.z*.102);
          vec2 drift=vec2(.031+.017*seed,.011)+vec2(.035,.021)*gust*showers;
          vec3 p=vec3(position.x,height,position.z);
          p.xz+=max(0.,height-floorY)*drift;
          float lamp = 0.0;
          for (int i = 0; i < 4; i++) {
            vec2 post = i == 0 ? vec2(-8.18, 10.51) : i == 1 ? vec2(10.9, 11.26) : i == 2 ? vec2(11.22, 8.2) : vec2(-14.5, 12.5);
            lamp += exp(-dot(p.xz - post, p.xz - post) / 7.0) * step(p.y, 6.6);
          }
          vec4 seen = viewMatrix * vec4(p, 1.0);
          float far = -seen.z;
          vTint = vec4(mix(vec3(0.46, 0.55, 0.66), vec3(1.0, 0.8, 0.54), min(1.0, lamp)), smoothstep(.105,.96,showers)*(.122+lamp*.296)*smoothstep(seed*.718,seed*.718+.177,showers)*(1.-smoothstep(6.,26.,far))*smoothstep(.19,.84,far)*(1.-tip*.81));
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: 'varying vec4 vTint; void main() { gl_FragColor = vTint; }',
    })));
    wetAir.renderOrder = 4;
    scene.add(wetAir);
    const spill = shown(texture(64, 64, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffe2b4'); g.addColorStop(0.35, '#ffe2b470'); g.addColorStop(1, '#ffe2b400');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'destination-in';
      const across = ctx.createLinearGradient(0, 0, w, 0); across.addColorStop(0, '#0000'); across.addColorStop(0.18, '#000'); across.addColorStop(0.82, '#000'); across.addColorStop(1, '#0000');
      ctx.fillStyle = across; ctx.fillRect(0, 0, w, h);
    }), 0.2, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    const glow = (x, z, w, d, turn, y) => { const pool = sheet(x, y, z, w, d, spill, 0, -Math.PI / 2); pool.rotation.z = turn; pool.renderOrder = 1; };
    glow(0, 9.05, 18, 1.75, 0, 0.001); glow(0, 12, 19, 4, 0, GROUND + 0.006);
    glow(3, 23.3, reach * 2, 2.6, Math.PI, GROUND + 0.006); glow(8.75, 5.9, 5, 1.7, Math.PI / 2, 0.002);
    // Crossarms are perpendicular to the run. Continue both terminal spans
    // into the forest, well beyond the last roofs and the playable views.
    const wires = [], poles = [-57, -41, -25, -9, 7, 23, 39, 55, 65.5, 81.5];
    for (const x of poles) {
      both(x, 4.6, 46.22, 0.26, 9.6, 0.26, bark); both(x, 8.7, 46.22, 0.13, 0.13, 2.3, bark); both(x, 7.9, 46.22, 0.12, 0.12, 1.7, bark);
      for (const e of [-1, -0.4, 0.4, 1]) both(x, 8.84, 46.22 + e, 0.07, 0.16, 0.07, metal);
      both(x + 0.33, 7.2, 46.02, 0.42, 0.75, 0.42, metal);
      both(x,7.28,46.17,.65,.091,.12,dark);
    }
    for (let i = 1; i < poles.length; i++) for (const [e, y] of [[-1, 8.9], [-0.4, 8.9], [0.4, 8.9], [1, 8.9], [0, 6.9]]) for (let k = 0; k < 14; k++) for (const s of [k / 14, (k + 1) / 14])
      wires.push(poles[i - 1] + (poles[i] - poles[i - 1]) * s, y - Math.sin(s * Math.PI) * 0.75, 46.22 + e);
    const wire = own(new THREE.BufferGeometry());
    wire.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3));
    scene.add(new THREE.LineSegments(wire, own(new THREE.LineBasicMaterial({ color: '#20272e' }))));

    // --- Behind the shop: a coin-op car wash and the cedar fence ---
    const wash = frame(18, -16.5, 0);
    // Existing Poly Haven surfaces and fixtures share the same local metres
    // as the public paths. The pack is optional on installations without art.
    const equipment=[];
    // Batched light falloff, occlusion and shadows on the actual mounting
    // planes. The bulb stays recessed in the cage of the scanned fixture.
    const lampGlow=shown(texture(128,128,(c)=>{
      const g=c.createRadialGradient(64,52,0,64,52,62);
      g.addColorStop(0,'#ffedbffa');g.addColorStop(.17,'#ffdb9a78');
      g.addColorStop(.53,'#ffcf801b');g.addColorStop(1,'#ffbb5500');
      c.fillStyle=g;c.fillRect(0,0,128,128);
    }),.59,{transparent:true,blending:THREE.AdditiveBlending,depthWrite:false});
    lampGlow.onBeforeCompile=s=>{
      s.uniforms.daylight=sun;
      s.fragmentShader='uniform float daylight;\n'+s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight*=1.-.92*daylight;\n#include <opaque_fragment>');
    };
    function furnish(base,part,u,y,d,scale=1){
      if(part==='shutter'){
        // Clear the base course. The original CC0 door is 1.08 m wide.
        const half=.54*scale;
        d=Math.max(.096,d);
        for(const s of [-1,1]){
          base.box(u+s*(half+.019),y+1.18*scale,d+.011,.055,2.36*scale,.134,metal);
          base.box(u+s*(half+.057),y+1.18*scale,.033,.071,2.36*scale,.062,dark);
        }
        base.box(u,y+.034,d+.039,2*half,.066,.132,dark);
        base.box(u,y+.009,d+.13,2*half+.11,.02,.242,metal);
      }
      if(part==='bulkhead'){
        base.wall(u-.94,y-1.36,u+.94,y+.89,d-.012,lampGlow);
        base.wall(u-.18,y-.231,u+.18,y+.228,d+.145*scale,lampGlow);
      }
      const [x,,z]=base.at(u,y,d);
      equipment.push([part,x,y,z,Math.atan2(base.out[0],base.out[2]),scale]);
    }
    function scan(name,alt,color,roughness,normal){
      if(!models?.picture(name))return alt;
      const map=repeated(pictured(name)),normalMap=normal&&models.picture(normal)&&!light?repeated(pictured(normal)):null;
      if(normalMap)normalMap.colorSpace=THREE.NoColorSpace;
      return own(new THREE.MeshStandardMaterial({map,color,normalMap,roughness,
        normalScale:new THREE.Vector2(.63,.63),envMapIntensity:.28}));
    }
    const blockwork=scan('wall-brick',stone,0xc0bdb3,.84,'wall-brick-n');
    const waterline=scan('wall-brick',stone,0x445465,.73,'wall-brick-n');
    // Sample a second, much larger projection of the same masonry. Gravity
    // stretches the runoff vertically. Splashback is strongest at the foot.
    for(const wall of [blockwork,waterline])if(wall!==stone){
      wall.customProgramCacheKey=()=>'rain-on-blockwork-v1';
      wall.onBeforeCompile=shader=>{
        shader.uniforms.storm=showers;
        shader.vertexShader='varying vec3 exterior;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nexterior=position;');
        shader.fragmentShader='uniform float storm;varying vec3 exterior;\n'+shader.fragmentShader
        .replace('#include <map_fragment>',`
          #include <map_fragment>
          float u=exterior.x+exterior.z;
          float y=exterior.y;
          float longRun=texture2D(map,vec2(u*.203,y*.042+.17)).r;
          float trickle=texture2D(map,vec2(u*.791,y*.071)).g;
          float cap=1.-smoothstep(.0,1.21,4.-y-longRun);
          float kick=1.-smoothstep(.0,.47,y-.54*trickle);
          float damp=clamp(.63*cap+.91*kick+.39*trickle+.28*longRun,.0,1.);
          diffuseColor.rgb*=mix(vec3(1.06),vec3(.38,.47,.43),damp*(.56+.44*storm));
          diffuseColor.rgb*=1.-.36*exp(-abs(y-.626)*18.);
        `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor-=.23*damp*storm;');
      };
    }
    const distressed=scan('bay-concrete',slab,0xa9adb0,.78,'bay-concrete-n');
    const aggregate=scan('chipstone',slab,0x999eaa,.44);
    // Edge damp and a soapy film follow the physical drains and wheel paths.
    // Keep the floor non-reflecting at the wall where the brush is stowed.
    if(aggregate!==slab)aggregate.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec3 washPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwashPoint=position;');
      shader.fragmentShader='varying vec3 washPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        float x=abs(mod(washPoint.x-10.5,5.)-2.5), d=-washPoint.z-16.5;
        float edge=smoothstep(.02,.63,min(2.29-x,7.86-d));
        float channel=length(vec2(max(x-.24,0.),max(abs(d-3.66)-2.59,0.)));
        float film=1.-smoothstep(.1,1.57,channel+diffuseColor.g*.96+.14*sin(d*4.+x*7.));
        float track=1.-smoothstep(.07,.21,abs(x-.771+.043*sin(d*2.)));
        diffuseColor.rgb*=mix(vec3(.68,.76,.86),vec3(.26,.351,.48),film)*(.38+.62*edge)*(1.-.21*track);
        float sediment=1.-smoothstep(.0,.147,channel+.055*sin(d*11.)*diffuseColor.g);
        diffuseColor.rgb*=1.-.56*sediment;
        float suds=exp(-abs(channel-.24-.074*sin(d*6.+washPoint.x)) * 23.);
        diffuseColor.rgb+=vec3(.77,.88,1.)*(.011*film+.037*suds*smoothstep(.021,.175,diffuseColor.g));
      `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.69,.18,film);');
    };
    const steelBlue=made('metal','#20466b',.48);
    const plaque=(title,small,accent='#1b4166')=>shown(texture(512,192,(c,w,h)=>{
      c.fillStyle='#ddd9c7';c.fillRect(0,0,w,h);c.fillStyle=accent;c.fillRect(7,7,498,178);
      c.fillStyle='#f6f2d9';c.textAlign='center';c.font='900 71px Arial';c.fillText(title,256,86,462);
      c.font='bold 43px Arial';c.fillText(small,256,154,455);
      for(const x of [20,492])for(const y of [20,172]){c.fillStyle='#ada894';c.beginPath();c.arc(x,y,5,0,7);c.fill();}
    }),.71);
    // End piers, rowlock courses and a coping cap close the whole strip.
    // Coordinates of the service exits match the interior elevations.
    const receiptDoor=plaque('KODAK  /  NIGHT DROP','2 PRINTS     10·31·99','#693419');
    const exit=plaque('KEEP CLEAR','DELIVERIES ONLY','#79332a');
    function serviceWall(base,w,h,exits,cap=metal){
      base.wall(-w/2,-.12,w/2,.62,.003,waterline,2.32);
      base.wall(-w/2,.62,w/2,h-.28,.003,blockwork,2.32);
      base.box(0,.635,.03,w,.068,.094,cap);
      base.box(0,h-.204,.035,w+.051,.273,.128,cap);
      base.box(0,h-.081,.062,w+.104,.07,.161,dark);
      for(let n=0,count=Math.round(w/6.18);n<=count;n++){
        let u=(n/count-.5)*(w-.2);
        const blocked=[...exits,...(base===rearBay?[-12,-3.65,5.54,-7.22]:base===martEnd?[-.95,2.14]:[])];
        if(blocked.some(slot=>Math.abs(slot-u)<.87))continue;
        const [x,,z]=base.at(u,GROUND,.093);
        base.box(u,.011,.086,.126,.213,.161,metal);
        base.box(u,-.046,.174,.131,.091,.126,dark);
        sheet(x,GROUND+.005,z,.7,.59,shadowMaterial,0,-Math.PI/2).renderOrder=1;
        base.wall(u-.197,-.108,u+.174,h-.19,.008,shadowMaterial);
        base.box(u,h*.5,.037,.138,h-.104,.098,metal);
        base.box(u,h*.5,.089,.088,h-.142,.032,cap);
        for(const y of [.5,1.8,3.18])base.box(u,y,.096,.17,.039,.055,metal);
      }
      for(const u of exits){
        base.box(u,1.158,.04,1.176,2.367,.081,dark);
        base.box(u,1.169,.087,1.032,2.205,.051,alloy0);
        base.box(u,.232,.121,1.016,.246,.021,metal);
        base.box(u+.399,1.11,.144,.085,.199,.066,chromed);
        base.box(u+.342,1.121,.19,.183,.037,.036,metal);
        base.box(u,.013,.162,1.17,.204,.39,curb);
        base.box(u,2.395,.283,1.54,.073,.622,cap);
        base.box(u,2.356,.462,.74,.029,.105,warm);
        base.wall(u-.251,1.492,u+.251,1.68,.12,exit);
        const [x,,z]=base.at(u,0,1.37);
        const angle=Math.atan2(base.out[0],base.out[2]);
        glow(x,z,2.31,2.61,angle,GROUND+.004);
        base.wall(u-1.14,.045,u+1.14,2.379,.117,spill);
        base.wall(u-.632,.085,u+.632,.721,.116,shadowMaterial);
        for(const dx of [-.563,.563])base.wall(u+dx-.128,.029,u+dx+.128,2.338,.012,shadowMaterial);
      }
    }
    const rearBay=frame(3,45.474,0),pizzaEnd=frame(21.953,36.44,Math.PI/2),
      hardwareEnd=frame(-15.953,36.44,-Math.PI/2),martEnd=frame(42.56,3.5,Math.PI/2);
    serviceWall(rearBay,37.91,4.34,[-8.19,.75,7.05,13.35]);
    serviceWall(pizzaEnd,18.13,4.34,[]);
    serviceWall(hardwareEnd,18.13,4.34,[6.99]);
    serviceWall(martEnd,10.05,3.65,[],steelBlue);
    for(const end of [pizzaEnd,hardwareEnd]){
      for(const u of [-6,0,6])furnish(end,'bulkhead',u,3.23,.058,.83);
    }
    // Corner flashing hides the junction of the side soffit and parapet.
    for(const e of [-1,1]){
      strip.box(e*(reach+.123),3.071,1.17,.168,.138,2.535,beam);
      strip.box(e*(reach+.116),3.899,-.195,.157,.864,.447,plank);
    }
    for(const u of [-14,-10,-4,3,9.8,16.4])furnish(rearBay,'bulkhead',u,2.91,.044,.86);
    for(const u of [-12,-3.65,5.25])furnish(rearBay,'shutter',u,GROUND,.038,1.14);
    furnish(rearBay,'handcart',-.28,GROUND,.19);
    furnish(rearBay,'crate',8.88,GROUND,.31);
    furnish(rearBay,'crate',8.88,GROUND+.337,.32,.84);
    furnish(rearBay,'sack',-14.97,GROUND,.32,1.15);
    furnish(rearBay,'sack',-14.37,GROUND,.396,.91);
    furnish(rearBay,'utility',-13.83,GROUND,.29);
    furnish(hardwareEnd,'utility',-.83,GROUND,.292,1.18);
    furnish(pizzaEnd,'utility',5.03,GROUND,.292,1.14);
    furnish(martEnd,'shutter',-.95,GROUND,.05,1.22);
    furnish(martEnd,'bulkhead',-.95,3.04,.033);
    furnish(martEnd,'power',2.14,1.42,.071);
    rearBay.box(-7.22,1.51,.054,.744,.353,.094,metal);
    rearBay.wall(-7.573,1.368,-6.867,1.652,.109,receiptDoor);
    rearBay.box(-7.22,1.181,.061,.561,.254,.122,metal);
    rearBay.box(-7.22,1.181,.128,.495,.111,.021,dark);
    rearBay.box(-7.22,1.252,.157,.545,.027,.092,alloy0);
    rearBay.box(-7.22,1.121,.163,.494,.024,.086,metal);
    rearBay.box(-7.266,1.144,.183,.232,.009,.115,cloth);
    const stub=shown(texture(384,176,c=>{
      c.fillStyle='#f0e4c2';c.fillRect(0,0,384,176);c.fillStyle='#574e41';c.font='bold 22px monospace';
      c.fillText('NIGHT DROP    COPY  02',12,36);
      c.fillText('FRAMES  2     TRE  911',12,75);
      c.strokeStyle='#365078';c.lineWidth=5;
      for(const x of [16,137]){
        c.beginPath();c.moveTo(x,133);c.bezierCurveTo(x+75,97,x+41,85,x+33,146);
        c.quadraticCurveTo(x+46,104,x+94,124);c.stroke();
      }
      c.beginPath();c.moveTo(267,126);c.lineTo(352,126);c.lineTo(328,108);c.moveTo(352,126);c.lineTo(328,145);c.stroke();
    }),.76);
    rearBay.wall(-7.386,.89,-7.146,1.145,.243,stub);
    for(const x of [-7.463,-6.977])rearBay.box(x,1.08,.126,.014,.014,.011,chromed);
    // Keep a single service station behind the video shop, clear of the ramp.
    const dock=frame(0,-7.948,Math.PI);
    furnish(dock,'shutter',-4.71,GROUND,.059,1.12);
    furnish(dock,'handcart',-3.35,GROUND,.185,1.01);
    furnish(dock,'crate',-2.54,GROUND,.369);
    furnish(dock,'crate',-1.84,GROUND,.325,.71);
    furnish(dock,'bulkhead',-4.71,2.88,.057,.77);
    furnish(frame(-7.947,0,-Math.PI/2),'utility',-5.12,GROUND,.315);
    for(const [x,z,w,d] of [[2.6,-8.41,2.12,.93],[-8.25,-5.14,.56,.64],[2.74,45.9,.64,.78],[11.8,45.86,.82,.44],[-11.6,45.85,1.84,.62]]){
      sheet(x,GROUND+.008,z,w+1.28,d+1.29,shadowMaterial,0,-Math.PI/2).renderOrder=1;
    }

    const receiving=service.yard({T:THREE,scene,ground:GROUND,frame,both,tube,contact,shown,texture,furnish,plaque,glow,sheet,shadowMaterial,
      dark,metal,alloy0,steelBlue,blue,green,white,red,yellow,ink,timber,beam,plank,curb,warm,cool,cloth,chromed,showers});
    // Three 5 m centres, 4.58 m clear of the walls, with 7.86 m of usable depth.
    wash.box(0,-.049,-3.57,15.8,.224,9.06,curb);
    wash.box(0,1.6,-7.991,15.5,3.29,.236,metal);
    wash.box(0,3.6,-4,15.6,.92,8.3,metal);
    wash.wall(-7.8,3.15,7.8,4.06,.155,distressed,2.9);
    wash.box(0,3.23,.2,15.64,.12,.06,steelBlue);
    wash.box(0,4.12,-4,15.8,.12,8.5,dark);
    board(wash,'wash','BROWN BEAR CAR WASH','#ffcf70',0,3.665,7.2,.75,.213,1024,112);
    facing([[10.1,GROUND,-14.73],[25.9,GROUND,-14.73],[25.9,.066,-15.59],[10.1,.066,-15.59]],whole,distressed,[0,1,0]);
    for(const u of [-7.5,-2.5,2.5,7.5]){
      wash.box(u,1.603,-4,.42,3.12,8,steelBlue);
      wash.box(u,.475,.024,.46,.824,.116,steelBlue);
      wash.wall(u-.208,.88,u+.208,3.15,.009,blockwork,1.74);
      for(const e of [-1,1]){
        for(const [a,b,m] of [[.063,.515,waterline],[.515,1.34,blockwork],[1.34,1.534,waterline],[1.534,3.16,blockwork]])
          wash.end(u+e*.216,a,b,-8,.014,m,2.02,e);
      }
    }
    const bayControl=plaque('WASH  /  $1.50','INSERT  6  QUARTERS');
    const dialFace=shown(texture(384,256,c=>{
      c.fillStyle='#e4decb';c.fillRect(0,0,384,256);
      c.textAlign='center';c.font='bold 25px Arial';c.fillStyle='#222d36';
      c.fillText('OFF',192,35);
      for(const [x,y,t] of [[64,79,'SOAP'],[311,79,'RINSE'],[311,216,'WAX'],[64,216,'PREWASH']]){
        c.fillText(t,x,y);c.fillRect(192+(x-192)*.69,y,5,12);
      }
      c.fillRect(190,45,5,18);
    }),.59);
    const hoseMat=solid('#212529',.54);
    const lines=[];
    for(const [i,u] of [-5,0,5].entries()){
      const x=18+u;
      top(x-2.48,-24.36,x+2.48,-15.57,.067,aggregate,2.26);
      // Slotted steel grate with two carrier rails.
      wash.box(u,.07,-3.66,.57,.009,5.18,ink);
      for(let j=-26;j<=26;j++)wash.box(u,.078,-3.66+j*.098,.549,.012,.046,metal);
      for(const s of [-1,1]){
        wash.box(u+s*.275,.079,-3.66,.033,.021,5.21,alloy0);
        wash.box(u+s*1.68,3.057,-3.91,.091,.075,6.27,metal);
        wash.box(u+s*1.68,3.014,-3.91,.074,.026,6.25,cool);
      }
      for(const [a,b,m] of [[.067,.53,waterline],[.53,1.34,blockwork],[1.34,1.534,waterline],[1.534,3.16,blockwork]])
        wash.wall(u-2.3,a,u+2.3,b,-7.856,m,2.02);
      wash.box(u,3.09,-7.767,4.564,.076,.145,metal);
      wash.box(u,1.41,-7.794,1.072,.981,.098,metal);
      wash.wall(u-.502,1.023,u+.502,1.84,-7.737,shown(texture(512,400,(c,w,h)=>{
        c.fillStyle='#efeadd';c.fillRect(0,0,w,h);c.fillStyle='#204a70';c.fillRect(0,0,w,122);
        c.fillStyle='#fff4d6';c.font='900 86px Arial';c.textAlign='center';c.fillText('BAY   0'+(i+1),256,92);
        c.font='bold 38px Arial';c.fillStyle='#19304b';
        ['PRE-SOAK   /   SOAP','HIGH PRESSURE RINSE','WAX   /   SPOT FREE'].forEach((line,j)=>c.fillText(line,256,181+56*j,471));
        c.fillStyle='#b3382e';c.fillRect(0,316,512,84);c.fillStyle='#fff8d6';c.fillText('NO ENGINE WASHING',256,370,476);
      }),.57));
      furnish(wash,'bulkhead',u,2.269,-7.853,.89);
      furnish(wash,'hose',u+1.08,1.39,-7.85,1.23);
      wash.box(u+1.53,1.91,-7.774,.031,1.75,.031,metal);
      wash.box(u+1.443,1.06,-7.775,.205,.031,.036,metal);
      wash.box(u+1.364,1.109,-7.738,.057,.13,.091,chromed);
      wash.box(u+1.364,1.187,-7.74,.132,.023,.04,red);
      wash.box(u+1.276,1.039,-7.731,.163,.034,.035,hoseMat);
      const pay=frame(x-2.278,-18.23,Math.PI/2);
      pay.box(0,1.37,.079,.515,.907,.187,alloy0);
      pay.wall(-.229,1.56,.229,1.736,.181,bayControl);
      pay.box(0,1.32,.177,.41,.411,.026,dark);
      pay.box(-.091,1.377,.209,.122,.189,.041,chromed);
      pay.box(-.091,1.39,.231,.014,.082,.012,ink);
      pay.box(.107,1.423,.206,.095,.089,.061,red);
      pay.box(.079,1.222,.214,.179,.052,.061,metal);
      pay.box(0,1.035,.191,.339,.131,.036,ink);
      pay.box(.376,1.397,.066,.265,.241,.137,metal);
      pay.wall(.255,1.317,.497,1.478,.138,dialFace);
      pay.box(.376,1.392,.166,.057,.061,.055,ink);
      pay.box(.376,1.399,.196,.017,.049,.008,alloy0);
      pay.box(.376,1.602,.061,.027,.181,.03,metal);
      pay.box(0,.977,.229,.371,.034,.125,chromed);
      if(i===1){
        pay.box(.061,1.044,.217,.11,.073,.008,cloth);
        pay.box(.06,1.012,.235,.094,.006,.04,cloth);
        const coin=new THREE.Mesh(own(new THREE.CylinderGeometry(.0122,.0122,.002,32)),chromed);
        coin.rotation.z=Math.PI/2;coin.position.set(...pay.at(.06,1.046,.224));scene.add(coin);
        pay.box(.059,1.055,.228,.035,.009,.002,own(new THREE.MeshStandardMaterial({
          transparent:true,opacity:.33,color:'#ebdbab',roughness:.16,depthWrite:false
        })));
      }
      // Ceiling swivel, flexible pressure line and the stowed wand.
      wash.box(u,2.988,-2.845,.12,.37,.12,metal);
      glow(x,-19.96,4.58,9.06,0,.093);
      // Bay three takes its wand off the wall when the customer is present.
      wash.box(u+2.16,1.17,-1.92,.261,.173,.18,metal);
      for(const d of [-1.986,-1.849])wash.box(u+2.16,1.294,d,.14,.137,.021,metal);
      if(i===2)continue;
      wash.box(u+.772,2.819,-2.845,1.631,.058,.057,chromed);
      const path=[[1.55,2.82,-2.845],[1.74,2.76,-2.845],[1.97,1.96,-2.8],[2.03,.41,-2.62],[2.05,.31,-2.16],[2.09,1.13,-1.91],[2.127,1.37,-1.921]];
      const curve=new THREE.CatmullRomCurve3(path.map(([a,y,b])=>new THREE.Vector3(...wash.at(u+a,y,b))));
      const tubeGeo=new THREE.TubeGeometry(curve,36,.021,7,false);
      for(const j of tubeGeo.index.array){const p=tubeGeo.attributes.position;lines.push(p.getX(j),p.getY(j),p.getZ(j));}
      tubeGeo.dispose();
      wash.box(u+2.13,1.42,-1.92,.085,.29,.092,ink);
      wash.box(u+2.13,1.369,-2.013,.039,.035,.181,ink);
      wash.box(u+2.13,1.437,-2.113,.038,.144,.027,ink);
      wash.box(u+2.13,1.456,-2.041,.028,.097,.025,red);
      wash.box(u+2.135,1.544,-2.05,.102,.081,.343,steelBlue);
      wash.box(u+2.132,1.545,-2.535,.038,.039,.766,chromed);
      wash.box(u+2.13,1.55,-2.916,.061,.069,.114,dark);
    }
    const hoses=own(new THREE.BufferGeometry());
    hoses.setAttribute('position',new THREE.Float32BufferAttribute(lines,3));hoses.computeVertexNormals();
    scene.add(new THREE.Mesh(hoses,hoseMat));
    // Alternating wash customers share a single pressure lance.
    const washCycle=(()=>{
      const V=THREE.Vector3,wx=24.54,wz=-17.66;
      const rig=new THREE.Group(),wand=new THREE.Group();
      rig.name='Brown Bear bay 03';wand.name='Pressure lance';
      scene.add(rig);rig.add(wand);
      const boxGeo=own(new THREE.BoxGeometry(1,1,1));
      const round=own(new THREE.CylinderGeometry(1,1,1,16));
      const part=(geo,mat,x,y,z,width,height,depth)=>{
        const m=new THREE.Mesh(geo,mat);
        m.position.set(x,y,z);m.scale.set(width,height,depth);wand.add(m);return m;
      };
      // Two rubber grips, recessed trigger and brass quick couplers.
      part(boxGeo,steelBlue,0,0,.023,.058,.068,.215);
      part(round,hoseMat,0,-.061,0,.023,.168,.023).rotation.x=.21;
      part(boxGeo,red,0,-.061,.046,.014,.045,.012).rotation.x=.26;
      part(boxGeo,ink,0,-.086,.053,.014,.009,.061);
      part(boxGeo,ink,0,-.06,.079,.014,.061,.009);
      part(round,alloy0,0,-.152,-.019,.018,.043,.018).rotation.x=.21;
      for(const [z,d,r,mat] of [[.346,.49,.011,chromed],[.204,.169,.024,ink],
        [.133,.016,.026,alloy0],[.285,.013,.024,steelBlue],[.589,.046,.017,alloy0],[.616,.025,.019,hoseMat]]){
        part(round,mat,0,0,z,r,d,r).rotation.x=Math.PI/2;
      }
      // One continuous hose. Update only its ring positions as the operator
      // changes grip, keeping the ceiling swivel and the jack constrained.
      wash.box(5.82,2.819,-2.845,1.696,.058,.057,chromed);
      const pts=[[24.64,2.821,-19.345],[24.96,2.66,-19.29],[25.1,2.16,-19.09],
        [25.08,.54,-18.821],[24.94,.26,-18.423],[24.52,.59,-18.18],[24.26,1.1,-18.04]].map(v=>new V(...v));
      const curve=new THREE.CatmullRomCurve3(pts);
      const tube=own(new THREE.TubeGeometry(curve,36,.015,7,false));
      const line=new THREE.Mesh(tube,hoseMat);line.frustumCulled=false;rig.add(line);
      const hp=tube.attributes.position,hn=tube.attributes.normal;
      hp.setUsage(THREE.DynamicDrawUsage);hn.setUsage(THREE.DynamicDrawUsage);
      const axis=new V(),right=new V(),up=new V(),p=new V();
      function hose(){
        pts[6].set(0,-.169,-.021).applyMatrix4(wand.matrix);
        pts[5].copy(pts[6]);pts[5].x+=.095;pts[5].y-=.44;
        for(let i=0;i<=36;i++){
          curve.getPoint(i/36,p);curve.getTangent(i/36,axis);
          if(!i)right.set(0,0,1);
          up.crossVectors(axis,right).normalize();right.crossVectors(up,axis).normalize();
          for(let j=0;j<=7;j++){
            const a=j*2*Math.PI/7,c=-Math.cos(a),s=Math.sin(a),k=i*8+j;
            const x=c*right.x+s*up.x,y=c*right.y+s*up.y,z=c*right.z+s*up.z;
            hn.setXYZ(k,x,y,z);hp.setXYZ(k,p.x+.015*x,p.y+.015*y,p.z+.015*z);
          }
        }
        hp.needsUpdate=hn.needsUpdate=true;
      }
      wand.position.set(25.13,1.51,-18.47);wand.rotation.y=Math.PI;
      wand.updateMatrix();hose();
      const seed=dice(970),count=light?584:1392;
      const drops=Array.from({length:count},()=>[seed(),seed()-.5,seed()-.5,seed()]);
      const spray=own(new THREE.BufferGeometry());
      const pos=new THREE.Float32BufferAttribute(new Float32Array(3*count),3);
      pos.setUsage(THREE.DynamicDrawUsage);spray.setAttribute('position',pos);
      const mist=own(new THREE.PointsMaterial({size:.016,transparent:true,opacity:.32,
        color:'#eef6ff',depthWrite:false,sizeAttenuation:true}));
      mist.onBeforeCompile=s=>{
        s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
          'diffuseColor.a*=1.-smoothstep(.12,.50,length(gl_PointCoord-.5));\n#include <opaque_fragment>');
      };
      const sprayCloud=new THREE.Points(spray,mist);
      sprayCloud.frustumCulled=false;sprayCloud.visible=false;sprayCloud.name='Bay 03 rinse';rig.add(sprayCloud);
      const tip=new V(),dir=new V(),hit=new V(),ray=new THREE.Raycaster();
      const gesture={L:[0,0,0],R:[0,0,0],yaw:0,pitch:0,pressure:0};
      const left=new V(),rightGrip=new V();
      const cycle=service.wash({T:THREE,own,rig,sheet,shadowMaterial,texture,shown,frame,dark});
      let last=-10,depth=1;
      return {
        blocked(x,z){return receiving.blocked(x,z)||cycle.blocked(x,z);},
        install:cycle.install,
        tick(cast,seconds,still,eye,sound){
          receiving.run(cast,seconds,still,eye);
          const stage=cycle.tick(cast,seconds,still,eye);
          if(!stage)return;
          const {t,pressure,soap,rest,targets}=stage;
          const distance=Math.hypot(eye.x-wx,eye.z-wz);
          const pan=(.182*Math.sin(t*1.23)+.058*Math.sin(t*2.17))*(1-rest)-.41*rest;
          const yaw=-2.452+pan;
          const pitch=.272+.097*(1-THREE.MathUtils.smoothstep(stage.phase,8.4,9.65))*(1-rest)+.083*Math.sin(t*1.72+.65)+.055*(1-pressure)+.54*rest;
          wand.rotation.set(pitch,yaw,.067*Math.cos(1.34*t),'YXZ');
          wand.position.set(wx-.16+.041*Math.sin(1.33*t),1.335+.081*Math.sin(t*1.067),wz-.233);
          wand.updateMatrix();
          left.set(.008,-.015,.207).applyMatrix4(wand.matrix).toArray(gesture.L);
          rightGrip.set(-.011,-.064,0).applyMatrix4(wand.matrix).toArray(gesture.R);
          gesture.yaw=pan;gesture.pitch=pitch;gesture.pressure=pressure;
          cast.person(3,wx,.068,wz,-2.452,0,0,false,.993,t,0,-1,0,
            {slot:'rinse',costume:15,fabric:['#154947','#333e4b','#45352d','#fbdbc1'],wand:gesture,still});
          sprayCloud.visible=distance<18&&pressure>.02;
          sound?.pressure?.(wx,wz,pressure);
          if(distance>23){last=-10;return;}
          hose();
          if(!sprayCloud.visible){last=-10;return;}
          tip.set(0,0,.629).applyMatrix4(wand.matrix);
          dir.set(0,0,1).applyQuaternion(wand.quaternion);
          // Clip the jet against the actual windshield, hood or front fender.
          // Sample at 12 Hz, then ease the impact to avoid visible stepping.
          if(t<last||t-last>.081){
            rig.updateMatrixWorld(true);
            ray.set(tip,dir);ray.far=Math.min(4,(tip.y-.076)/-dir.y);
            const impact=ray.intersectObjects(targets,false)[0];
            depth=impact?.distance??ray.far;
            if(t<last||t-last>.39)gesture.range=depth;
            last=t;
          }
          gesture.range+=(depth-gesture.range)*.58;
          hit.copy(tip).addScaledVector(dir,gesture.range);
          right.set(Math.cos(yaw),0,-Math.sin(yaw));
          for(let i=0;i<count;i++){
            const d=drops[i],jet=i<count*.53;
            if(jet){
              const u=(t*6.14+d[0])%1;
              p.copy(tip).lerp(hit,u).addScaledVector(right,d[1]*(.004+.137*u));
              p.y+=d[2]*(.005+.056*u);
            }else{
              const u=(t*(1.63+d[3])+d[0])%1;
              p.copy(hit).addScaledVector(dir,-u*(.112+.38*d[3]));
              p.x+=d[1]*(.107+.59*u);p.z+=d[2]*(.126+.63*u);
              p.y+=u*(.16+d[3]*.69)-1.13*u*u;
            }
            pos.setXYZ(i,p.x,Math.max(.074,p.y),p.z);
          }
          pos.needsUpdate=true;mist.opacity=(soap?.67:.34)*pressure;
          mist.color.set(soap?'#fff8e0':'#d5edff');mist.size=soap?.029:.016;
        }
      };
    })();
    for (const [x0, x1] of [[8.6, 10.2], [25.8, 41]]) {
      const fence = frame(0, -18.4, 0);
      fence.wall(x0, -0.1, x1, 1.82, 0, plank, 1.6); fence.box((x0 + x1) / 2, 1.85, 0, x1 - x0, 0.06, 0.16, timber);
      for (let x = x0; x <= x1; x += 2.2) fence.box(x, 0.92, 0.07, 0.12, 2, 0.1, timber);
    }

    // --- The shop's own front, seen from the car park ---
    const face = frame(0, 8.22, 0);
    const cobalt=made('metal','#12346e',.46,{emissive:new THREE.Color('#071e4d'),emissiveIntensity:.7},{rust:.04});
    const goldRail=made('metal','#f2b91f',.39,{emissive:new THREE.Color('#694809'),emissiveIntensity:.55},{rust:.032});
    face.box(0,4,-.15,15.9,1.4,.34,cobalt);
    // Folded drip rails, cover strips and the return into the soffit.
    for (const y of [3.33,4.71]) {
      face.box(0,y,-.1,16,.09,.46,goldRail);
      face.box(0,y-.05,.111,16,.016,.045,metal);
      face.box(0,y-.062,.028,15.9,.012,.032,dark);
    }
    for(let i=-4;i<=4;i++){
      const u=1.973*i;
      face.box(u,4.01,.022,.022,1.27,.009,dark);
      face.box(u+.016,4.01,.029,.018,1.27,.013,cobalt);
      for(const y of [3.44,4.595])face.box(u+.019,y,.039,.014,.014,.009,metal);
    }
    for(const e of [-1,1]){
      face.box(e*4.375,.165,-.039,6.85,.023,.089,metal);
      face.box(e*4.375,.18,-.071,6.85,.013,.039,dark);
      for(const y of [.82,2.93]){
        face.box(e*4.38,y,-.089,6.76,.072,.019,dark);
        face.box(e*4.38,y,-.063,6.76,.044,.013,metal);
      }
      for(const l of [2.58,5.15,7.72]){
        face.box(e*l,1.568,-.087,.085,2.815,.02,dark);
        face.box(e*l,1.568,-.063,.051,2.815,.024,metal);
        for(const y of [.24,.758,.884,2.867])face.box(e*l,y,-.05,.013,.013,.01,alloy0);
      }
    }
    // Extrude the same die line used to print the sign. Keep the serrations,
    // ticket punch and bevel aligned even from the far end of the sidewalk.
    const outline=window.GosterStoreLogo.outline;
    const die=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x*5.9*.98,y*1.97*.98)));
    const shell=own(new THREE.ExtrudeGeometry(die,{depth:.157,bevelEnabled:true,bevelThickness:.008,bevelSize:.032,bevelSegments:3}));
    const casing=made('metal','#324359',.37,{metalness:.48,envMapIntensity:.85});
    const housing=new THREE.Mesh(shell,casing);
    housing.position.set(0,4.105,8.25);
    housing.rotation.z=.03;
    housing.receiveShadow=true;housing.castShadow=true;
    scene.add(housing);
    const acrylic=shown(texture(1536,512,(ctx,w,h)=>{
      ctx.clearRect(0,0,w,h);
      window.GosterStoreLogo.paint(ctx,w/2,h/2,w*.98,{tilt:-.03});
      ctx.globalCompositeOperation='source-atop';
      const dust=dice(828), wash=ctx.createLinearGradient(0,12,0,h);
      wash.addColorStop(0,'rgba(3,12,18,.26)');wash.addColorStop(.22,'rgba(0,0,8,.01)');
      wash.addColorStop(.77,'rgba(25,17,5,.02)');wash.addColorStop(1,'rgba(22,12,4,.33)');
      ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
      for(let i=0;i<380;i++){
        const x=dust()*w;
        ctx.fillStyle='rgba(37,25,13,'+(.02+.065*dust())+')';
        ctx.fillRect(x,0,1+dust()*3,dust()**3*119+48-.03*(x-w/2));
      }
      for(let i=0;i<9900;i++){
        ctx.fillStyle=dust()<.5?'#58351a27':'#fffce51a';
        ctx.fillRect(dust()*w,dust()*h,1.6*dust(),1.6);
      }
      ctx.globalCompositeOperation='source-over';
    }),1,{transparent:true,alphaTest:.28});
    acrylic.onBeforeCompile=shader=>{
      shader.uniforms.signDay=sun;
      shader.fragmentShader='uniform float signDay;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float tube=.5+.5*cos((vMapUv.y-.5-.047*(vMapUv.x-.5))*29.);
        float ink=smoothstep(.34,.82,outgoingLight.r);
        outgoingLight*=mix(.83+.13*tube+.54*ink,1.04+.04*tube,signDay);
        #include <opaque_fragment>`);
    };
    face.wall(-2.95,3.12,2.95,5.09,.2,acrylic);
    for (const u of [-6.5, 6.5]) face.wall(u - 1.05, 3.62, u + 1.05, 4.4, 0.04, shown(texture(512, 190, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#fff3cf'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '800 100px Arial'; ctx.fillText(u < 0 ? 'VIDEO' : 'GAMES', w / 2, h * 0.36); ctx.font = '700 52px Arial'; ctx.fillText(u < 0 ? 'OPEN TILL MIDNIGHT' : '3 DAYS  2 NIGHTS', w / 2, h * 0.82, w - 20);
    }), 1.05, { transparent: true }));

    // Painted brick on the three plain sides, two colours with a stripe.
    const relief = models?.picture('wall-brick-n') ? repeated(pictured('wall-brick-n')) : null;
    if (relief) relief.colorSpace = THREE.NoColorSpace;
    const courses = (ctx, w, h) => {
      ctx.fillStyle = '#b9b2a6'; ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) {
        const tone = 205 + random() * 34; ctx.fillStyle = 'rgb(' + tone + ',' + (tone - 4) + ',' + (tone - 12) + ')';
        ctx.fillRect((x + (y % 2) / 2) * w / 8 + 2, y * h / 16 + 2, w / 8 - 4, h / 16 - 4);
      }
    };
    const skin = models?.picture('wall-brick') ? repeated(pictured('wall-brick')) : tiled(512, 512, courses);
    const coat = (color, roughness) => own(new THREE.MeshStandardMaterial({ map: skin, normalMap: relief, color, roughness, envMapIntensity: 0.14 }));
    const cream = coat('#ccd2d6', 0.8), navy = coat('#2b4f96', 0.6), trim = solid('#f2b91f', 0.45, { emissive: new THREE.Color('#7a5408'), emissiveIntensity: 0.7 }), pipe = solid('#a39274', 0.6);
    const pool = shown(texture(256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      for (let y = 0; y < h; y++) {
        const t = y / h, wide = w * (0.07 + t * 0.4), power = Math.pow(1 - t, 1.5) * Math.min(1, t * 16) * 0.55, g = ctx.createLinearGradient(w / 2 - wide, 0, w / 2 + wide, 0);
        g.addColorStop(0, 'rgba(255,196,120,0)'); g.addColorStop(0.5, 'rgba(255,206,140,' + power + ')'); g.addColorStop(1, 'rgba(255,196,120,0)');
        ctx.fillStyle = g; ctx.fillRect(w / 2 - wide, y, wide * 2, 1);
      }
    }), 1, { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
    const sides = [frame(7.925, 0, Math.PI / 2), frame(-7.925, 0, -Math.PI / 2), frame(0, -7.925, Math.PI)];
    sides.forEach((side, i) => {
      const [u0, u1] = [[-3.72, 7.93], [-7.93, 8.2], [-7.93, 7.93]][i];
      side.wall(u0, GROUND, u1, 1.0, 0, navy, 2.1); side.wall(u0, 1.0, u1, 3.32, 0, cream, 2.1);
      side.box((u0 + u1) / 2, 1.0, 0.015, u1 - u0, 0.07, 0.05, trim);
      side.box((u0 + u1) / 2, 3.34, -0.02, u1 - u0 + 0.1, 0.12, 0.34, solid('#12346e', 0.5));
      for (const u of [[-1.9, 3.5, 6.6], [-5.2, 0, 6.6], [-5.2, 0, 5.2]][i]) {
        side.box(u, 2.62, 0.09, 0.3, 0.2, 0.16, dark); side.box(u, 2.51, 0.1, 0.24, 0.03, 0.12, warm);
        side.wall(u - 1.5, 0.1, u + 1.5, 2.56, 0.03, pool);
      }
      for (const u of [[-3.3, 7.7], [-2.7, 7.7], [-2.7, 2.7]][i]) {
        side.box(u, 1.62, 0.07, 0.1, 3.4, 0.08, pipe);
        for (const y of [0.5, 1.7, 2.9]) side.box(u, y, 0.06, 0.17, 0.035, 0.11, pipe);
      }
    });
    // Round the side: the staff door, the meter and a mural of the week.
    const yard = sides[0], steelDoor = solid('#4d5d70', 0.45, { envMapIntensity: 0.4 });
    yard.box(4.6, 1.03, 0.02, 1.1, 2.2, 0.07, dark); yard.box(4.6, 1.02, 0.05, 0.96, 2.1, 0.05, steelDoor);
    yard.box(4.96, 1.02, 0.1, 0.05, 0.16, 0.06, metal); yard.box(4.6, 0.12, 0.08, 0.94, 0.22, 0.01, metal); yard.box(4.6, -0.03, 0.4, 1.3, 0.07, 0.7, curb);
    yard.wall(4.3, 1.45, 4.9, 1.68, 0.08, shown(texture(384, 148, (ctx, w, h) => {
      ctx.fillStyle = '#e9e2cf'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#a8231c'; ctx.lineWidth = 10; ctx.strokeRect(9, 9, w - 18, h - 18);
      ctx.fillStyle = '#a8231c'; ctx.textAlign = 'center'; ctx.font = '900 50px Arial'; ctx.fillText('STAFF ONLY', w / 2, 70, w - 50); ctx.fillStyle = '#23262b'; ctx.font = '700 30px Arial'; ctx.fillText('Deliveries ring bell', w / 2, 114, w - 50);
    }), 0.5));
    yard.box(5.75, 1.45, 0.09, 0.4, 0.55, 0.16, metal); yard.box(5.75, 1.52, 0.18, 0.2, 0.2, 0.04, dark); yard.box(5.75, 0.55, 0.06, 0.05, 1.3, 0.05, metal); yard.box(5.75, 2.5, 0.06, 0.05, 1.6, 0.05, metal);
    const banner = (under) => texture(1024, 300, (ctx, w, h) => {
      ctx.fillStyle = '#12346e'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 12; ctx.strokeRect(16, 16, w - 32, h - 32);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; window.GosterStoreLogo.paint(ctx, w / 2, h * 0.4, 690, { flat: true, club: false });
      ctx.fillStyle = '#fff3cf'; ctx.font = '800 54px Arial'; ctx.fillText(under, w / 2, h * 0.76, w - 110);
    });
    yard.wall(-0.6, 1.5, 2.9, 2.5, 0.05, shown(banner('NEW MOVIES EVERY TUESDAY'), 0.62)); sides[1].wall(1.2, 1.4, 5.4, 2.6, 0.05, shown(banner('BE KIND. REWIND.'), 0.62));
    // Tie the sign casing into the roof on steel brackets.
    for(let x=-7;x<=7;x+=2){
      both(x,4.024,7.83,.072,1.243,.163,metal);
      both(x,3.472,7.61,.161,.107,.552,dark);
    }
    // Lamps on arms wash the sign.
    for (let k = 0; k < 7; k++) {
      const u = -6.6 + k * 2.2;
      if (Math.abs(u) < 3.1) continue; // the ticket has its own light
      face.box(u, 4.95, 0.22, 0.035, 0.035, 0.7, dark); face.box(u, 4.86, -0.1, 0.035, 0.22, 0.035, dark); face.box(u, 4.9, 0.56, 0.26, 0.11, 0.2, dark); face.box(u, 4.84, 0.55, 0.2, 0.02, 0.14, warm);
      face.wall(u - 1.25, 3.36, u + 1.25, 4.72, 0.06, pool);
    }
    // Sheets taped inside the glass. From the shop the print shows through, reversed.
    [[3.62, 1.5, '#c4231f', ['2 FOR 1', 'TUESDAYS'], 'All movies. All day.'], [6.18, 1.55, '#12346e', ['NEW', 'RELEASES'], 'Guaranteed in stock'], [6.9, 1.55, '#1f6b46', ['NOW', 'HIRING'], 'Ask at the counter'], [-7.1, 1.75, '#12346e', ['MEMBERS', 'RENT FREE'], 'On your birthday']].forEach(([x, y, color, words, under]) => {
      const map = texture(384, 560, (ctx, w, h) => {
        ctx.fillStyle = '#f3ead2'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = color; ctx.fillRect(18, 18, w - 36, h * 0.66); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd84a'; words.forEach((word, i) => { ctx.font = 'italic 900 104px Arial Black, Arial'; ctx.fillText(word, w / 2, 130 + i * 128, w - 66); });
        window.GosterStoreLogo.paint(ctx, w / 2, h * 0.79, w - 70, { flat: true, club: false, ink: color }); ctx.textAlign = 'center'; ctx.fillStyle = '#23262b'; ctx.font = '700 36px Arial'; ctx.fillText(under, w / 2, h * 0.9, w - 60);
        ctx.fillStyle = '#e8e0c490'; for (const at of [0, w - 64]) ctx.fillRect(at, 0, 64, 26);
      });
      for (const [z, strength, e] of [[8.112, 0.85, 1], [8.108, 0.5, -1]]) facing([[x - 0.31, y - 0.45, z], [x + 0.31, y - 0.45, z], [x + 0.31, y + 0.45, z], [x - 0.31, y + 0.45, z]], whole, shown(map, strength), [0, 0, e], false);
    });

    // --- Trees ---
    // Only the distant understory uses folded clumps.
    const place = new THREE.Object3D();
    const grove = (map, color) => ({ wide: map.image.width / map.image.height, list: [], tints: [], mat: own(new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, color: { value: new THREE.Color(color) }, haze, clock, sun, showers }, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 shade; uniform float clock,showers; varying vec2 vSpot; varying vec3 vWorld, vShade;
        void main() {
          vec3 foot = instanceMatrix[3].xyz;
          float tall = instanceMatrix[1].y;
          float t=position.y;
          float across=dot(foot.xz,vec2(.93,.36));
          float gust=.68+.32*sin(.71*clock-.31*across);
          float wind=sin(.98*clock-.45*across)+.37*sin(1.97*clock+t*4.2-.83*across);
          float sway=wind*(.0035+.004*showers)*t*t*abs(tall)*gust;
          vWorld=(instanceMatrix*vec4(position,1.)).xyz;
          vWorld.xz+=vec2(.96,.29)*sway;
          vSpot = vec2(shade.z > 0.0 ? uv.x : 1.0 - uv.x, uv.y); vShade = shade;
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        }`,
      fragmentShader: `uniform sampler2D map; uniform float sun,showers; uniform vec3 color, haze; varying vec2 vSpot; varying vec3 vWorld, vShade;
        void main() {
          vec4 leaf = texture2D(map, vSpot);
          // Keep the cover of fine needles at every distance, with a soft edge.
          vec2 fine = fwidth(vSpot * vec2(textureSize(map, 0)));
          float cover = leaf.a * (1.0 + max(0.0, log2(max(fine.x, fine.y))) * 0.22);
          cover = clamp((cover - 0.42) / max(fwidth(cover), 0.06) + 0.5, 0.0, 1.0);
          if (cover < 0.5) discard;
          vec3 tone = leaf.rgb * color * vShade.x * mix(0.45, 1.0, smoothstep(0.0, 0.35, vSpot.y)) * mix(0.6, 1.0, smoothstep(0.35, 0.95, leaf.a));
          // The lot lamps reach the nearest branches.
          float warm = 0.0;
          for (int i = 0; i < 4; i++) {
            vec2 post = i == 0 ? vec2(-8.18, 10.51) : i == 1 ? vec2(10.9, 11.26) : i == 2 ? vec2(11.22, 8.2) : vec2(-14.5, 12.5);
            vec3 to = vWorld - vec3(post.x, 6.5, post.y);
            warm += exp(-dot(to, to) / 70.0);
          }
          tone *= vec3(.55 + 3.2 * sun) + vec3(1.0, 0.68, 0.36) * warm * (1.7 - sun);
          float far = length(vWorld - cameraPosition);
          float footFade=smoothstep(.012,.145,vSpot.y);
          float lower=1.-smoothstep(.55,6.2,abs(vWorld.y));
          float air=.0125+.007*showers+.009*showers*lower;
          tone*=mix(.43,1.,footFade)*mix(vec3(.91,.96,.99),vec3(1.04,1.,.91),smoothstep(.81,1.14,vShade.x));
          gl_FragColor=vec4(mix(tone,haze,(1.-exp(-pow(far*air,2.)))*vShade.y),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })) });
    const understory=[[],[],[]],brushShade=[];
    const stones=light||!models?.has('edge-rocks')?[]:EDGE['edge-rocks'].filter(([part])=>part==='boulder');
    for(const [,x,,z,a,size] of stones)brushShade.push([x,z,2.73*size,a+Math.PI/2]);
    // Tight, low planting at the exposed end of the grass median.
    // Keep roots and wind-driven fronds outside the face of the stone.
    if(stones.length)for(const [x,z,size,type] of [
      [36.16,11.62,.42,0],[36.49,11.53,.21,1],[36.05,12.92,.36,1],[36.05,12.51,.22,0],
      [37.63,11.76,.47,1],[37.47,11.64,.34,0],[36.78,13.46,.48,0],[37.28,13.5,.61,2],
      [36.12,21.82,.56,2],[36.03,22.32,.31,0],[37.26,23.6,.55,1],[37.65,23.58,.36,0]
    ]){
      const a=x*11+z*3;
      if(vergeGap(x,z,highway)<size*.83)continue;
      understory[type].push([x,z,size,a]);
      brushShade.push([x,z,size*1.57,a]);
    }
    const plant = (bed, x, z, tall, wide = tall * bed.wide, deep = 1) => {
      const gap=vergeGap(x,z,highway);
      const tone = 0.72 + random() * 0.42, side = random() < 0.5 ? -1 : 1;
      const angle=x*12.77+z*4.69+tall;
      if(bed.scrub&&gap<4.25){
        // Close range salal, sword ferns and young firs have individual
        // leaf geometry. Vary the azimuth, shape and size at each root.
        if(gap<.32)return;
        const size=Math.min(tall*1.2,gap*1.16,1.88);
        if(stones.some(([,sx,,sz,,scale])=>Math.hypot(x-sx,z-sz)<scale*.93+size*.81))return;
        const type=Math.abs(Math.floor(x*11+z*7))%3;
        understory[type].push([x,z,size,angle]);
        brushShade.push([x,z,size*1.57,angle]);
        return;
      }
      if(gap<wide*.52+.13)return;
      for(const flip of mirrored ? [1,-1] : [1]){
        place.position.set(x,GROUND-.057*flip,z);
        place.rotation.set(0,angle,0);place.scale.set(wide,tall*flip,wide);place.updateMatrix();
        bed.list.push(place.matrix.clone());bed.tints.push(tone,deep,side);
      }
    };
    const settle = beds=>beds.forEach(({mat,list,tints,scrub})=>{
      // Rotations are baked on the ground. Vary crown width, depth,
      // curvature and droop across interlocking, noncoplanar branches.
      const shape=own(new THREE.BufferGeometry()),xyz=[],indices=[],uv=[];
      const wings=light?2:3,rows=light?3:5,cols=4;
      for(let i=0;i<wings;i++){
        const a=i*Math.PI/wings,c=Math.cos(a),s=Math.sin(a);
        for(let j=0;j<=rows;j++)for(let k=0;k<=cols;k++){
          const h=j/rows,q=k/cols-.5,taper=1-.112*i;
          const x=q*taper+.024*h*Math.sin(7*h+i*4);
          const z=q*q*(1-h*.53)*(.49+.25*Math.sin(4*i+7*h))+.036*h*Math.sin(6*h+2*i);
          xyz.push(c*x-s*z,h*(1-.049*i-.11*q*q),s*x+c*z);
          uv.push(k/cols,h);
          const u=xyz.length/3-1;
          if(j&&k)indices.push(u-cols-2,u-1,u,u-cols-2,u,u-cols-1);
        }
      }
      shape.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      shape.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));shape.setIndex(indices);
      shape.setAttribute('shade',new THREE.InstancedBufferAttribute(new Float32Array(tints),3));
      const mesh=own(new THREE.InstancedMesh(shape,mat,list.length));
      mesh.name='Woodland thickets';
      list.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
      scene.add(mesh);
    });
    // Trunks and radial boughs even at the skyline. The far stands share
    // a coarser mesh, without crossed photographs or camera-facing planes.
    const firBark = models?.picture('fir-bark') ? repeated(pictured('fir-bark')) : tiled(256,512,(ctx,w,h)=>{
      const rand=dice(628);
      ctx.fillStyle='#423731';ctx.fillRect(0,0,w,h);
      for (let i=0;i<4100;i++) {
        const x=rand()*w,y=rand()*h,len=(i<370?178:40)*rand()+3,thick=(i<370?11:3)*rand()+.65;
        ctx.strokeStyle=['#221e1b','#746359','#a39278','#342721','#1a1714','#5c5345'][i%6];
        ctx.lineWidth=thick;ctx.globalAlpha=.12+rand()*.6;
        ctx.beginPath();ctx.moveTo(x,y);
        for(let j=1;j<=7;j++)ctx.lineTo(x+len*.032*Math.sin(j*.56+x)+rand()*thick*.46,y+len*j/7);
        ctx.stroke();
      }
      ctx.globalAlpha=1;
    });
    const sprays=texture(512,1024,(ctx,w,h)=>{
      const rand=dice(4019);
      ctx.clearRect(0,0,w,h);
      ctx.scale(w/512,h/1024);
      function twig(x,y,u,v,width,col){
        ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
      }
      // Needles are painted in small, alternating fans. The last year's
      // needles sit under lighter, freshly emerged tips.
      function fan(x,y,u,v,size) {
        const dx=u-x,dy=v-y,r=Math.hypot(dx,dy),steps=Math.ceil(r*.42);
        twig(x,y,u,v,2.4,'#4d492e');
        for(let k=0;k<4;k++){
          ctx.beginPath();
          ctx.lineWidth=1.1+rand()*.93;
          ctx.strokeStyle=['#1b372d','#294c39',rand()<.4?'#577644':'#466645','#718857'][k];
          for(let j=0;j<steps;j++){
            const t=rand(),a=rand()<.5?-1:1,l=(.34+rand()*.66)*size*(1-.32*t),q=rand()*.59+.45;
            const px=x+t*dx,py=y+t*dy;
            ctx.moveTo(px,py);ctx.lineTo(px+(dx*q-dy*a)*l/r,py+(dy*q+dx*a)*l/r);
          }
          ctx.stroke();
        }
      }
      twig(256,1023,256,69,11,'#5b452d');
      for(let i=0;i<30;i++){
        const t=i/30,a=i%2?1:-1,y=1020-t*877,span=(.73+rand()*.27)*(203-138*t*t);
        const run=span*(.49+rand()*.44);
        twig(256,y,256+a*span,y-run,5,'#4b4331');
        for(let j=1;j<=6;j++){
          const s=j/7,b=j%2?1:-1,x=256+a*span*s,py=y-run*s;
          fan(x,py,x+a*(16+rand()*43)*b,py-17-rand()*64,11+rand()*9);
        }
        fan(256,y,256+a*span,y-run,21);
      }
      fan(256,155,256,31,21);
      // Use the same photographed needles as the middle distance for
      // broken patches of light and deep shade on each bough.
      const photo=models?.picture('fir-0');
      if(photo){
        ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.49;
        ctx.drawImage(photo,photo.width*.22,photo.height*.34,photo.width*.55,photo.height*.35,0,0,512,1024);
        ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
      }
    });
    const conifer=own(new THREE.ShaderMaterial({
      side:THREE.DoubleSide,
      uniforms:{bark:{value:firBark},sprays:{value:sprays},sun,showers,haze,clock},
      vertexShader:`attribute vec3 tissue; uniform float clock,showers,sun;
        varying vec2 spot; varying vec3 world,shade; varying float tip;
        void main(){
          vec3 foot=instanceMatrix[3].xyz;
          vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
          float h=max(position.y,0.);
          float across=dot(foot.xz,vec2(.93,.36));
          float gust=.68+.32*sin(.71*clock-.31*across);
          float wind=sin(.98*clock-.45*across)+.37*sin(1.97*clock+h*4.2-.83*across);
          float movement=(.0035+.004*showers)*gust;
          float flutter=tissue.y*movement*sin(3.26*clock-dot(p.xz,vec2(2.29,.85))+h*22.);
          p.xz+=vec2(.96,.29)*(wind*h*h*movement+.34*flutter)*abs(instanceMatrix[1].y);
          p.y+=flutter*instanceMatrix[1].y*.67;
          float lamp=exp(-distance(foot.xz,vec2(-14.5,12.5))*.27)+exp(-distance(foot.xz,vec2(19.,22.))*.31);
          vec3 glow=vec3(.15,.19,.29)+vec3(.68,.8,.91)*sun+vec3(.75,.42,.18)*lamp*(1.-sun);
          shade=glow*tissue.x*(.95+.15*sin(foot.z+foot.x));
          tip=tissue.z;world=p;spot=uv;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
        }`,
      fragmentShader:`uniform sampler2D bark,sprays; uniform vec3 haze; uniform float showers;
        varying vec2 spot; varying vec3 world,shade; varying float tip;
        void main(){
          vec3 value;
          if(tip>0.){
            vec4 leaf=texture2D(sprays,spot);
            // Do not leave fractional coverage in an opaque HDR buffer.
            if(leaf.a<.36)discard;
            value=leaf.rgb*mix(.63,1.,smoothstep(.36,.78,leaf.a))*mix(vec3(.66,.89,1.12),vec3(1.14,1.04,.85),tip);
          }else{
            value=texture2D(bark,spot).rgb*mix(vec3(.4,.83,.52),vec3(1.),smoothstep(.03,.64,abs(world.y)));
          }
          float far=length(world-cameraPosition);
          gl_FragColor=vec4(mix(value*shade,haze,1.-exp(-pow(far*(.0125+.008*showers),2.))),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    const stands = [[],[],[],[],[],[]];
    const floorShade=[];
    function spruce(kind,list){
      if(!list.length)return;
      const young=kind<2, distant=kind>=4, r=dice(6103+kind*701),ta=2*Math.PI;
      const xyz=[],st=[],tissue=[],index=[];
      const vertex=(x,y,z,u,v,value,flex=0,tip=0)=>{
        xyz.push(x,y,z);st.push(u,v);tissue.push(value,flex,tip);
        return xyz.length/3-1;
      };
      function quad(a,b,c,d){index.push(a,b,d,b,c,d);}
      const side=distant?5:young?14:(light?6:10),base=young?.015:kind===2?.019:.013;
      const bow=y=>.013*Math.sin(4.9*y)*y;
      const knots=Array.from({length:side},()=>r()*.15+.93);
      const rings=[[-.019,1.94],[.007,1.68],[.028,1.25],[.076,1.08],[.19,.93],[.44,.74],[.68,.48],[.88,.26],[1,.038]];
      rings.forEach(([y,radius],j)=>{
        for(let i=0;i<=side;i++){
          const a=ta*i/side,k=knots[i%side];
          const f=radius*base*k*(1+(j<3?.17*Math.cos(a*5):0));
          const shade=(.58+.22*Math.sin(a)+.25*Math.cos(a)+.13*k)*(j<2?.48:1);
          const n=vertex(f*Math.sin(a)+bow(y),y,f*Math.cos(a),i/side,y*6.3,shade);
          if(j&&i)quad(n-1,n,n-side-1,n-side-2);
        }
      });
      // Exposed flared roots, and the grey broken-off spurs below the crown.
      const stub=(a,y,up,len,thick)=>{
        for(let i=0;i<4;i++){
          const f=i/3,w=thick*(1-.94*f),l=len*f;
          for(let k=0;k<=4;k++){
            const b=k*ta/4,d=w*Math.cos(b);
            const n=vertex(bow(y)+l*Math.sin(a)+d*Math.cos(a),y+up*f+w*Math.sin(b)-.004*Math.sin(f*3),l*Math.cos(a)-d*Math.sin(a),k/4,f,.54+.26*Math.sin(b));
            if(i&&k)quad(n-1,n,n-5,n-6);
          }
        }
      };
      if(!distant)for(let i=0;i<(light?4:7);i++)stub(i*2.4+r()*.4,.009,-.018,.03+.037*r(),base*.79);
      const skirt=young?.16:kind===2?.24:.17;
      if(!distant)for(let i=0;i<(young?4:8);i++)stub(i*2.4+r(),skirt*(.48+.53*r()),r()*.041-.024,.029+r()*.046,.0028+r()*.0018);
      const primary=distant?(kind===4?10:8):young?16:(light?10:14);
      const whorls=primary+4,steps=distant?1:young?5:(light?2:3),width=young?4:2;
      const ends=[];
      let az=r()*ta;
      for(let j=0;j<whorls;j++){
        if(j>=primary)ends.push(index.length);
        const layer=j<primary ? j/primary : (.8+(j-primary)*.185)%1,level=skirt+(1-Math.pow(1-layer,1.24))*(1-skirt);
        const count=Math.round((distant?6:young?8:light?6:8)-2*layer);
        const span=(distant?(kind===4?.243:.215):young?.214:kind===2?.211:.174)*(1.065-Math.pow(layer,1.79))*(j===0?.73:1);
        az+=2.28+r();
        for(let k=0;k<count;k++){
          const a=az+ta*(k+.43*r())/count,dx=Math.sin(a),dz=Math.cos(a);
          const len=span*(.76+r()*.38),y=level+(r()-.5)*.049;
          const tip=.26+.63*r(),shine=(.73+.59*r())*(.77+layer*.54);
          const tilt=.013*layer+len*(.44*r()-.395),twist=(r()-.5)*.51,curve=(r()-.5)*.22;
          // The branch pins to the wood. The outer twigs and folded wings
          // have their own gust weight while the inner ridge hardly flexes.
          for(let s=0;s<=steps;s++){
            const t=s/steps,l=len*t;
            const ridge=y+tilt*t+len*(kind===3?.14:.09)*t*t-len*.067*Math.sin(t*3.7+a);
            for(let i=0;i<=width;i++){
              const q=i*2/width-1,d=q*len*(distant?.38+.13*t:.14+.226*Math.sin(1.72*t));
              const offset=d+l*t*curve;
              const high=ridge-Math.abs(d)*(.73+.33*(kind%2)+.27*Math.sin(10*t+a+q))+twist*d;
              const bright=(.42+.86*t)*shine*(1-.16*Math.abs(q))*(.79+.24*Math.sin(a+11*t+q*3.1));
              const n=vertex(bow(y)+dx*l+dz*offset,high,dz*l-dx*offset,i/width,t,bright,t*t*(.68+.23*Math.abs(q)),tip);
              if(i&&s)quad(n-1,n,n-width-1,n-width-2);
            }
          }
        }
      }
      ends.push(index.length);
      // Include the upright leader at every setting.
      const start=index.length;
      for(let k=0;k<3;k++){
        const a=k*Math.PI/3,n=vertex(bow(.953)-.015*Math.sin(a),.953,-.015*Math.cos(a),0,0,.71,0,.6);
        vertex(bow(.953)+.015*Math.sin(a),.953,.015*Math.cos(a),1,0,.71,0,.6);
        vertex(bow(1)+.014*Math.sin(a),1.012,.014*Math.cos(a),1,1,1.29,.04,.9);
        vertex(bow(1)-.014*Math.sin(a),1.012,-.014*Math.cos(a),0,1,1.29,.04,.9);
        quad(n,n+1,n+2,n+3);
      }
      const shape=own(new THREE.BufferGeometry());
      shape.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
      shape.setAttribute('uv',new THREE.Float32BufferAttribute(st,2));
      shape.setAttribute('tissue',new THREE.Float32BufferAttribute(tissue,3));
      const leader=index.splice(start);
      index.splice(ends[0],0,...leader);
      shape.setIndex(index);
      crowns.push([shape,ends.map(n=>n+leader.length)]);
      // Preserve the exact island reflection. The broken outer puddles
      // only need a silhouette for the forest.
      const reflect=young&&mirrored;
      const mesh=own(new THREE.InstancedMesh(shape,conifer,reflect?list.length*2:list.length));
      mesh.name=distant?'Distant firs':young?'Island spruce':'Forest edge firs';
      let count=0;
      // Fit each stand's actual crown to the verge, including low branches
      // that can reach farther than the root when seen from curb height.
      let reach=0;
      for(let j=0;j<xyz.length;j+=3)reach=Math.max(reach,Math.hypot(xyz[j],xyz[j+2]));
      list.forEach(([x,z,h,spin])=>{
        const y=young?.057:GROUND-.013;
        const width=h*(.88+.23*r());
        const wide=young?width:Math.min(width,(vergeGap(x,z,highway)-.17)/reach);
        if(!young&&!distant)floorShade.push([x,z,h]);
        for(const flip of reflect?[1,-1]:[1]){
          place.position.set(x,flip===1?y:GROUND*2-y,z);
          place.rotation.set(0,spin,0);place.scale.set(wide,h*flip,wide);place.updateMatrix();
          mesh.setMatrixAt(count++,place.matrix);
        }
      });
      scene.add(mesh);
    }
    const tree = (x,z,height,fringe=false) => {
      const shape=random();
      const island=typeof fringe==='number';
      const gap=vergeGap(x,z,highway);
      if(!island&&gap<Math.max(.96,height*.163))return;
      if(!island&&gap<6.4)fringe=true;
      if(!fringe) {
        const turn=random(), variant=random();
        stands[gap<13?4:5].push([x,z,height*(.97+variant*.06),(turn+shape)*6.283]);
        return;
      }
      const species=random()<.48?2:3;
      stands[island?fringe-1:species].push([x,z,height,random()*6.283]);
    };
    // Rows along an edge. Neighbours step forward and back by turns.
    const rows = (from, to, gap, depths, low, high, at) => depths.forEach((depth, r) => {
      for (let u = from + (r % 2) * gap * 0.5, i = 0; u <= to; u += gap, i++) at(u + (random() - 0.5) * gap * 0.45, depth + (i % 2 ? 0.75 : -0.75) + (random() - 0.5) * 0.5, low + random() * (high - low) + r * 0.8);
    });
    rows(-21, 49, 3.1, light ? [1.6, 8] : [1.6, 5, 8.6, 13, 18], 9, 16, (u, d, h) => tree(PAVED[0] - d - (u>23?4.25:0),u,h,d<3.1));
    rows(-38, 48, 3.1, light ? [2.2, 9] : [2.2, 5.6, 9.4, 14], 9, 17, (u, d, h) => { if (Math.abs(u - ROAD[0]) > ROAD[1] + 1.6 + d * 0.1) tree(PAVED[2] + d + (u>-6 && u<12?10:0),u,h,d<3.55); });
    // Frame the far shoulder. No billboard, root or crown in a travel lane.
    for(let i=0;i<47;i++)tree(51+random()*29,1.5+i*.95,10+random()*10);
    for(let i=0;i<31;i++)tree(79+random()*6,i*1.41,14+random()*8);
    for(const side of [-1,1])for(let i=0;i<13;i++){
      const p=highway.at(53+2.71*i,side*(5.91+random()*1.84));
      tree(p.x,p.z,9+random()*6,i%2===0);
    }
    rows(-38, 62, 3.2, light ? [2.4, 10] : [2.4, 6, 10, 15], 9, 17, (u, d, h) => tree(u,PAVED[1]-d-(u>7&&u<28?4.95:0),h,d<3.6&&u>-18&&u<37));
    // Across the street side a gap is left for the mountain.
    rows(-40, 62, 3.2, light ? [2, 9] : [2, 5.6, 9.6, 14, 19], 10, 17, (u, d, h) => { if (u < -11 || u > 0.5) tree(u, PAVED[3] + d + (u>-22 && u<29?15.45:0),h,d<3.25&&u>-20&&u<38); else if (d > 6) tree(u, PAVED[3] + d + (u>-22 && u<29?15.45:0),h*.34); });
    tree(-13.4,13.6,4.2,1);tree(20.4,20.4,4.8,2);
    const edgeSeed=dice(4092);
    for(let x=40;x<63;x+=3.7){
      const h=9+edgeSeed()*6;
      const z=23.1+edgeSeed()*2;
      tree(x,z,h,true);
      if(x>47)tree(x,11.9-edgeSeed()*1.8,h*.85,true);
    }
    stands.forEach((list,k)=>spruce(k,list));
    const duff=own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1,1)),shadowMaterial,floorShade.length));
    duff.name='Pine duff shade';
    floorShade.forEach(([x,z,h],i)=>{
      place.position.set(x,GROUND+.003,z);place.rotation.set(-Math.PI/2,0,i);
      place.scale.set(h*.36,h*.31,1);place.updateMatrix();duff.setMatrixAt(i,place.matrix);
    });
    scene.add(duff);
    // Small broken needles and twigs form a thin ring at the base of the
    // nearest trees. They use the same wind-sheltered contact plane as litter.
    const scatter=dice(3611),needles=[];
    for(const [x,z,h] of floorShade){
      if(x< -24||x>65||z>54||z< -25)continue;
      for(let i=0;i<(light?26:77);i++){
        const a=scatter()*6.283,r=h*(.016+.093*scatter()),u=x+Math.sin(a)*r,v=z+Math.cos(a)*r;
        const angle=scatter()*6.28,len=.016+.064*scatter(),dx=Math.cos(angle)*len,dz=Math.sin(angle)*len;
        const y=GROUND+.006+scatter()*.003;
        needles.push(u,v,y,dx,dz);
      }
    }
    const flecks=own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1,1)),plain,needles.length/5));
    for(let j=0;j<needles.length;j+=5){
      const u=needles[j],v=needles[j+1],dx=needles[j+3],dz=needles[j+4];
      place.position.set(u,needles[j+2],v);place.rotation.set(-Math.PI/2,0,-Math.atan2(dz,dx));
      place.scale.set(Math.hypot(dx,dz),.003+.003*scatter(),1);place.updateMatrix();
      flecks.setMatrixAt(j/5,place.matrix);
    }
    scene.add(flecks);
    // Ferns and young shrubs close the foot of the forest.
    if (models?.picture('bush-0')) {
      const brush = [0, 1].map((k) => grove(pictured('bush-' + k, 640, 480, () => {}), '#56635f'));
      for(const bed of brush)bed.scrub=true;
      const tuft = (x,z) => {
        const tall=.32+random()*random()*1.63;
        const opening=.5+.5*Math.sin(z*1.15+x*1.8);
        if(opening<.16 && tall<1.04)return;
        plant(brush[random()<.58?0:1],x,z,tall,tall*(1.11+random()*.94));
      };
      for(let i=0;i<145;i++){
        const x=-23+random()*56,z=50.18+random()*6.21;
        tuft(x,z);
        if(i%4===0)plant(brush[i%3===0?0:1],x,z+2,1.8+random()*1.4,3.79);
      }
      rows(-20, 35, 1.15, [0.95, 2.4, 4.2], 0, 1, (u, d) => tuft(PAVED[0]-d-(u>23?4.25:0),u)); rows(-19, 34, 1.5, [1.1, 3], 0, 1, (u, d) => { if (Math.abs(u - ROAD[0]) > ROAD[1] + 0.8) tuft(PAVED[2] + d + (u>-6 && u<12?10:0), u); }); rows(-16, 35, 1.6, [1.1, 3], 0, 1, (u, d) => tuft(u,PAVED[1]-d-(u>7&&u<28?4.95:0)));
      // Break up the silhouette at the bend, where the road disappears.
      for(let i=0;i<116;i++){
        const z=i>=72?27+edgeSeed()*5:i%2?21.65+edgeSeed()*4.6:12.85-edgeSeed()*3.18;
        const x=i%2?38+edgeSeed()*26:46+edgeSeed()*18;
        const bed=brush[i%3?0:1],h=i>=72?2.2+edgeSeed()*1.6:.54+edgeSeed()*1.58;
        plant(bed,x,z,h,h*1.48);
      }
      for(const dir of [-1,1])for(let i=0;i<62;i++){
        const p=highway.at(45+edgeSeed()*42,dir*(4.5+edgeSeed()*3.83));
        tuft(p.x,p.z);
      }
      // Understorey inside the turn screens the far side of the road.
      for(let i=0;i<38;i++)plant(brush[i%2],56+edgeSeed()*8,24.2+edgeSeed()*13,1.3+edgeSeed()*2.7,3.12);
      settle(brush);
    }
    // A poured curb where the asphalt ends.
    const [west,south,east,north]=PAVED;
    const kerb=(x,z,w,d)=>{
      const long=w>d, count=Math.ceil(Math.max(w,d)/2.35);
      const span=Math.max(w,d)/count;
      for(let i=0;i<count;i++){
        const along=(i+.5-count*.5)*span;
        both(x+(long?along:0),GROUND+.06,z+(long?0:along),long?span-.012:w,.13,long?d:span-.012,curb);
      }
    };
    kerb(west,2.08,.16,44.56);
    kerb(-3.02,south,27.04,.16);kerb(29.935,south,10.97,.16);
    kerb(-20,36.95,.16,25.18);kerb(3.7,49.54,47.4,.16);kerb(27.4,41.87,.16,15.34);
    kerb(45.86,3.48,.16,15.68);kerb(40.6,11.24,10.36,.16);kerb(40.6,-4.28,10.36,.16);
    kerb(east,-12.24,.16,15.76);kerb(east,12.71,.16,2.78); kerb(east, (north + ROAD[0] + ROAD[1]) / 2, 0.16, north - ROAD[0] - ROAD[1]);
    const amberReflector=lit('#ec9b38',.39);
    amberReflector.customProgramCacheKey=()=>'river-retro-1';
    amberReflector.onBeforeCompile=s=>{
      s.uniforms.crBeam=traffic;s.uniforms.crSun=sun;
      s.vertexShader='varying vec3 bollard;\n'+s.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        bollard=(vec4(mvPosition.xyz,1.)*viewMatrix).xyz+cameraPosition;`);
      s.fragmentShader='varying vec3 bollard; uniform vec4 crBeam; uniform float crSun;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 ray=bollard.xz-crBeam.xy;
        float d=max(.01,length(ray));
        float incidence=dot(ray/d,crBeam.zw);
        vec3 eye=normalize(cameraPosition-bollard);
        float alignment=max(dot(eye,normalize(vec3(-ray.x,.12,-ray.y))),0.);
        float litPost=smoothstep(.82,.974,incidence)*step(.92,dot(crBeam.zw,crBeam.zw))*(1.-smoothstep(11.,30.,d));
        outgoingLight*=.46+crSun*.9+litPost*(.54+14.*pow(alignment,26.));
        #include <opaque_fragment>`);
    };
    for(const e of [-1,1]){
      const offset=e*ROAD[1];
      kerb((east+highway.start)*.5,ROAD[0]+offset,highway.start-east,.16);
      const end=highway.start+(highway.radius-offset)*Math.PI*.5;
      let prev=highway.at(highway.start,offset);
      for(let i=1;i<=30;i++){
        const s=highway.start+(end-highway.start)*i/30;
        const p=highway.at(s,offset);
        const length=Math.hypot(p.x-prev.x,p.z-prev.z);
        both((p.x+prev.x)*.5,GROUND+.06,(p.z+prev.z)*.5,length+.006,.13,.16,curb,-(p.a+prev.a)*.5);
        prev=p;
      }
      kerb(prev.x,prev.z+14,.16,28);
      for(let i=0;i<7;i++){
        const post=highway.at(48.5+4.55*i,e*3.82),turn=post.a;
        const pole=frame(post.x,post.z,-turn);
        pole.box(0,.275,0,.057,.769,.107,white);
        pole.box(0,.508,0,.061,.154,.11,dark);
        pole.box(-.032,.51,0,.007,.098,.067,amberReflector);
        pole.box(.032,.51,0,.007,.098,.067,amberReflector);
      }
    }
    const limit=frame(54.2,13.24,-1.39);
    limit.box(0,.64,-.063,.075,1.51,.075,metal);
    limit.box(0,1.45,0,.692,.558,.047,metal);
    limit.wall(-.331,1.187,.331,1.713,.026,plaque('PEDESTRIANS','END OF WALK','#384132'));
    // Wind travels along the lot instead of animating every pot in phase.
    // The base of each blade remains attached, and the boxes are sheltered.
    function foliage(mat,scanned=false){
      mat.customProgramCacheKey=()=>scanned?'cedar-scan': 'cedar-fronds';
      mat.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,{groveTime:clock,groveRain:showers});
        shader.vertexShader='uniform float groveTime,groveRain; varying float leafSky;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          mat4 basis=modelMatrix;
          #ifdef USE_INSTANCING
            basis*=instanceMatrix;
          #endif
          vec3 w=(basis*vec4(position,1.)).xyz;
          float h=max(0.,position.y*length(basis[1].xyz));
          float flex=smoothstep(.025,.55,h);
          leafSky=.28+.72*smoothstep(.01,.51,h);
          float rain=groveRain;
          float shelter=(w.z<9.2 && w.x>2.8 && w.x<8.) ? .44 : 1.;
          float across=dot(w.xz,vec2(.93,.36));
          float gust=.55+.45*sin(.71*groveTime-.31*across);
          float lag=1.97*groveTime-.83*across+h*2.;
          float breeze=flex*shelter*(.016+.029*rain)*gust;
          vec2 move=vec2(.78,.4)*(.56+sin(lag))+.28*vec2(sin(1.82*lag+w.z),cos(lag*1.53));
          vec3 offset=vec3(move.x,-.24*length(move)+.13*sin(lag*2.+w.x),move.y)*breeze;
          transformed+=transpose(mat3(basis))*offset/vec3(dot(basis[0].xyz,basis[0].xyz),
            dot(basis[1].xyz,basis[1].xyz),dot(basis[2].xyz,basis[2].xyz));
        `);
        shader.fragmentShader='uniform float groveRain; varying float leafSky;\n'+shader.fragmentShader
          .replace('#include <color_fragment>', `
            #include <color_fragment>
            diffuseColor.rgb*=leafSky;
            ${scanned?'':`
              // Broken sun and reflected light through overlapping branches.
              float rib=abs(fract(vMapUv.x*2.)-.5);
              float tooth=sin(39.*vMapUv.y-5.*rib+sin(vMapUv.y*13.));
              float mottled=sin(71.*vMapUv.y+2.*tooth)*sin(106.*vMapUv.x+3.*tooth);
              float sunfleck=.5+.5*sin(vMapUv.y*13.+17.*leafSky+1.6*tooth);
              diffuseColor.rgb*=.84+.13*tooth+.12*mottled+.29*sunfleck;
              diffuseColor.rgb+=vec3(.027,.046,.009)*leafSky*pow(max(0.,1.-rib*37.),2.);
            `}
          `)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor-.225*groveRain*leafSky,.35,.94);');
      };
      return mat;
    }
    function swayScans(group){
      const looks=new Map();
      for(const root of group.children){
        const plant=root.children[0];
        if(!plant||!['fern','fern2','shrub','bush','bush2'].includes(plant.name))continue;
        root.traverse(node=>{
          if(!node.isMesh)return;
          const m=node.material;
          if(!looks.has(m)){
            const live=foliage(own(m.clone()),true);
            live.color.multiplyScalar(1.28);
            live.envMapIntensity=.27;
            looks.set(m,live);
          }
          node.material=looks.get(m);
        });
      }
    }
    // A single locally drawn sheet. Left half is a sword fern. Right half is
    // the surface of one salal leaf with pairs of fine lateral veins.
    const foliageMap=texture(768,1024,(c,w,h)=>{
      const rng=dice(704);
      c.translate(192,h);c.scale(1,-1);
      const stroke=(a,b,d,e,size,color)=>{
        c.beginPath();c.moveTo(a,b);c.lineTo(d,e);
        c.lineWidth=size;c.strokeStyle=color;c.stroke();
      };
      for(let i=0;i<34;i++){
        const t=i/34;
        stroke(0,t*h,0,(t+.031)*h,10-8*t,'#998149');
        if(i<4)continue;
        for(const side of [-1,1]){
          c.save();c.scale(side,1);
          const y=t*h+rng()*8, width=(155+20*rng())*Math.pow(Math.sin(t*Math.PI),.76);
          const rise=42+32*t+12*rng();
          c.beginPath();c.moveTo(0,y-9);
          c.bezierCurveTo(23,y+12,width*.86,y+rise-31,width,y+rise);
          c.quadraticCurveTo(width*.87,y+rise+6,3,y+18);
          c.lineTo(0,y+33);c.closePath();
          const g=c.createLinearGradient(0,y,width,y+rise);
          g.addColorStop(0,'#526934');g.addColorStop(.4,rng()>.25?'#728e49':'#667f38');
          g.addColorStop(1,rng()<.07?'#af7130':'#90a75c');
          c.fillStyle=g;c.fill();c.clip();
          stroke(0,y+1,width,y+rise-3,1.8,'#9ca466');
          for(let j=0;j<20;j++){
            const x=width*rng();
            stroke(x,y-2+rise*x/width,x+12,y+23+rise*x/width,1,'#36462c66');
          }
          c.restore();
        }
      }
      c.translate(384,0);
      c.beginPath(); c.moveTo(0,0);
      c.bezierCurveTo(-206,137,-295,536,0,1024);
      c.bezierCurveTo(236,635,232,173,0,0);c.closePath();
      c.clip();
      const g=c.createLinearGradient(0,0,0,h);
      g.addColorStop(0,'#9a934f');g.addColorStop(.35,'#cccdb6');g.addColorStop(.83,'#f4ffff');g.addColorStop(1,'#cfb24c');
      c.fillStyle=g;c.fillRect(-192,0,384,h);
      for(const side of [-1,1]){
        c.save();c.scale(side,1);
        for(let i=0;i<10;i++){
          const r=34+i*94+rng()*28;
          c.strokeStyle='#627732a1';c.lineWidth=5;
          c.beginPath();c.moveTo(0,r);c.quadraticCurveTo(140,r+75,192,r+219);c.stroke();
          for(let j=0;j<13;j++)stroke(0,r+j*6,192,r+105+j*9,1,'#6979562c');
        }
        c.restore();
      }
      stroke(0,0,0,h,11,'#c6b678');
      for(let i=0;i<6700;i++){
        const x=rng()*382-191,y=rng()*h;
        c.fillStyle=i%7?'#27351714':'#abb45439';c.fillRect(x,y,1+rng()*2,1+rng()*5);
      }
      for(let i=0;i<63;i++){
        const x=rng()*316-158,y=rng()*920+20,size=1+Math.pow(rng(),4)*11;
        c.beginPath();c.ellipse(x,y,size,size*1.35,0,0,Math.PI*2);
        c.fillStyle='#29451e55';c.fill();
        c.beginPath();c.ellipse(x-size*.36,y+size*.53,size*.54,size*.28,.1,0,Math.PI*2);
        c.fillStyle='#ffffffab';c.fill();
      }
      for(let i=0;i<18;i++){
        c.fillStyle='#60321181';c.beginPath();
        c.arc((rng()<.5?-1:1)*(123+rng()*55),rng()*h,2+rng()*8,0,Math.PI*2);c.fill();
      }
    });
    const frondMat=foliage(solid('#eff5e9',.67,{vertexColors:true,map:foliageMap,side:THREE.DoubleSide,
      alphaTest:light ? .51:.42,envMapIntensity:.17}));
    // Curved, cupped blades grow from actual branches, with extra height
    // toward the back. Each bed can be culled as one draw.
    function plantBed(x,y,z,pots=false,wild=false,clump=-1){
      const rng=dice(Math.round((x+100)*399+(z+10)*857));
      const coords=[],tones=[],st=[],faces=[];
      function blade(px,py,pz,angle,len,lift,arc,radius,tone,fern=false,stem=false){
        const c=Math.cos(angle),s=Math.sin(angle);
        const turn=stem?0:rng()-.5, fold=fern ? .21 : .34;
        const rows=stem?1:fern?(light||wild||len<.32?5:9):(light||wild?2:3);
        const cols=stem?1:2;
        for(let j=0;j<=rows;j++){
          const t=j/rows, high=py+lift*t+arc*t*(1.-t);
          const w=radius;
          for(let k=0;k<=cols;k++){
            const edge=2*k/cols-1, along=t*len;
            coords.push(px+c*along-s*w*edge,high+w*(Math.abs(edge)*fold+turn*edge*t),pz+s*along+c*w*edge);
            const bright=(.58+.42*t)*(1+.24*edge);
            tones.push(tone.r*bright,tone.g*bright,tone.b*bright);
            st.push((fern?.25:.75)+edge*(stem?.006:.238),stem?.45:.005+.99*t);
            if(k&&j){
              const a=coords.length/3-1, b=a-cols-1;
              faces.push(b-1,b,a,a,a-1,b-1);
            }
          }
        }
      }
      const white=new THREE.Color(1,1,1),twig=new THREE.Color('#7f6134');
      function sword(px,pz,scale){
        const count=light||wild?12:18;
        for(let i=0;i<count;i++){
          const t=i/count, a=i*2.399+rng()*.62;
          const span=scale*(.26+.41*t)*(.84+.27*rng());
          blade(px,0,pz,a,span,scale*(.64-.59*t)*(.82+.3*rng()),scale*(.19+.85*t),
            scale*(.082+.057*rng()),rng()<.09?new THREE.Color('#e9af73'):white,true);
        }
      }
      const shades=['#436434','#43874b','#467638','#699039','#39734b','#6a9742','#405d33','#ad6e2f'].map(v=>new THREE.Color(v));
      function salal(px,pz,scale){
        const count=wild?8:light?7:13;
        for(let i=0;i<count;i++){
          const t=i/count,a=i*2.399+rng()*.55;
          const r=scale*(.05+.36*t), h=scale*(.69-.53*t)*(.7+.46*rng());
          blade(px,0,pz,a,r,h,0,.003*scale,twig,false,true);
          const leaves=light||wild?7:10;
          for(let j=0;j<leaves;j++){
            const p=.19+.81*j/(leaves-1),angle=a+(j%2?-1:1)*(.84+rng()*.78);
            const l=scale*(.133+.084*rng());
            const color=shades[Math.floor(rng()*(p<.6?8:7))];
            blade(px+Math.cos(a)*p*r,p*h,pz+Math.sin(a)*p*r,angle,l,l*(.88*rng()-.43),l*(.37+rng()*.86),l*.39,color);
          }
        }
      }
      if(clump>=0){
        if(clump!==1)sword(0,0,1.06);
        if(clump!==0)salal(.023,.044,clump===1?1.26:.94);
        if(clump===1)sword(-.237,.061,.43);
      }else if(pots){
        salal(x<5?-.43:.33,.018,.53);
        sword(x<5?.034:-.42,.073,.465);
        sword(x<5?.441:.148,-.087,.385);
      }else{
        const n=wild?18:10;
        for(let i=0;i<n;i++){
          const px=(i%2?-.23:.23)+(rng()-.5)*.17;
          const pz=(wild?8:4.12)*(i/(n-1)-.5)+.14*(rng()-.5);
          const size=(.77+.48*rng())*(wild?.86:1);
          // Leave a clear maintenance collar around the light standard.
          if(!wild&&x===10.9&&Math.abs(z+pz-11.26)<.87){
            if(Math.abs(z+pz-11.26)>.45)sword(px,pz,.255);
            continue;
          }
          if(i%5===2||i%5===4)sword(px,pz,size);
          else salal(px,pz,size);
          if(!wild){
            sword(-px,pz,.58);
            if(!light)sword(-px*1.68,pz+.14,.36);
          }
        }
      }
      const geo=own(new THREE.BufferGeometry());
      geo.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
      geo.setAttribute('color',new THREE.Float32BufferAttribute(tones,3));
      geo.setAttribute('uv',new THREE.Float32BufferAttribute(st,2));
      geo.setIndex(faces);geo.computeVertexNormals();
      if(clump>=0)return geo;
      const mesh=new THREE.Mesh(geo,frondMat);
      mesh.position.set(x,y,z); mesh.name='Salal and sword fern';scene.add(mesh);
    }
    const mulch=models?.picture('forest')?own(new THREE.MeshStandardMaterial({
      map:repeated(pictured('forest')),color:'#463a30',roughness:.9,envMapIntensity:.09
    })):bark;
    if(mulch!==bark)mulch.onBeforeCompile=shader=>{
      shader.vertexShader='varying vec2 soilPoint;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\n soilPoint=position.xz;');
      shader.fragmentShader='varying vec2 soilPoint;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`
          #include <color_fragment>
          // The central root ball stays wet while the outside edge dries.
          vec2 p=soilPoint;
          float dx=min(abs(p.x+13.4),min(abs(p.x-10.9),abs(p.x-20.4)));
          float shade=smoothstep(.22,.62,dx+.09*sin(12.*p.y));
          diffuseColor.rgb*=p.y<9. ? .52:mix(.23,1.,shade);
        `);
    };
    for(const [x,z] of [[-13.4,12.6],[10.9,12.8],[-13.4,21.2],[20.4,21.2]]){
      both(x,-.02,z,1.5,.18,5,curb);
      top(x-.61,z-2.36,x+.61,z+2.36,.076,mulch,.91);
      if(x===10.9)brushShade.push([x,11.26,1.14,0,.079]);
      plantBed(x,.075,z);
    }
    for(const x of [4.3,6.6]){
      if(models?.has('props-out')){
        top(x-.551,8.455,x+.551,8.785,.387,mulch,.71);
        plantBed(x,.384,8.62,true);
      }
    }
    if(!light)for(const z of [9.7,18.3])plantBed(-17.13,GROUND-.04,z,false,true);
    // Clusters are instanced, with shadows rooted in the soil even where
    // individual tips move under gusts. The same meshes work in clay.
    understory.forEach((list,i)=>{
      if(!list.length)return;
      const geometry=plantBed(2+i,0,1,false,true,i);
      const batch=own(new THREE.InstancedMesh(geometry,frondMat,list.length));
      batch.name='Forest understory';
      list.forEach(([x,z,size,a],n)=>{
        place.position.set(x,GROUND-.024,z);place.rotation.set(0,a,0);
        place.scale.set(size,size*(.93+.154*Math.sin(a)),size);place.updateMatrix();
        batch.setMatrixAt(n,place.matrix);
      });
      scene.add(batch);
    });
    if(brushShade.length){
      const base=own(new THREE.InstancedMesh(own(new THREE.PlaneGeometry(1,1)),shadowMaterial,brushShade.length));
      base.name='Scrub contact shadows';
      brushShade.forEach(([x,z,size,a,y=GROUND+.004],i)=>{
        place.position.set(x,y,z);place.rotation.set(-Math.PI/2,0,a);
        place.scale.set(size,size*.79,1);place.updateMatrix();base.setMatrixAt(i,place.matrix);
      });
      scene.add(base);
    }

    // --- Parked cars of the time: a sedan, a wagon, a boxy 4x4 and a pickup ---
    const kinds = {
      sedan: { belt: 0.9, nose: 0.74, tail: 0.86, roof: 1.4, rear: -1.5, back: -0.95, fore: 0.35, base: 1.12, length: 4.5, wheel: 0.31 },
      wagon: { belt: 0.92, nose: 0.76, tail: 0.92, roof: 1.5, rear: -2.12, back: -1.86, fore: 0.35, base: 1.12, length: 4.6, wheel: 0.32, rails: true },
      wheeler: { belt: 1.1, nose: 1.02, tail: 1.1, roof: 1.76, rear: -2.06, back: -1.95, fore: 0.42, base: 0.92, length: 4.3, wheel: 0.38, rails: true },
      pickup: { belt: 1.02, nose: 0.95, tail: 1.0, roof: 1.68, rear: -0.52, back: -0.4, fore: 0.62, base: 1.2, length: 5.1, wheel: 0.38, bed: true },
    };
    const pane = own(new THREE.MeshStandardMaterial({ color: '#0d141b', roughness: 0.06, envMapIntensity: 1.15 }));
    shiny.push(pane);
    const rubber = solid('#1a1c1f', 0.9), alloy = solid('#e4e9ec', 0.24, { metalness: 0.85, envMapIntensity: 0.9 });
    shiny.push(alloy);
    const shapes = {};
    // Shade across gentle edges and keep the hard ones.
    function softened(geometry) {
      const spot = geometry.getAttribute('position'), count = spot.count, sides = [], shared = new Map();
      const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      for (let i = 0; i < count; i += 3) {
        a.fromBufferAttribute(spot, i); b.fromBufferAttribute(spot, i + 1).sub(a); c.fromBufferAttribute(spot, i + 2).sub(a);
        const face = new THREE.Vector3().crossVectors(b, c), area = face.length();
        face.normalize();
        for (let k = 0; k < 3; k++) {
          const key = [spot.getX(i + k), spot.getY(i + k), spot.getZ(i + k)].map((v) => Math.round(v * 2000)).join();
          if (!shared.has(key)) shared.set(key, []);
          shared.get(key).push([face, area]);
          sides.push([key, face]);
        }
      }
      const normals = new Float32Array(count * 3);
      sides.forEach(([key, face], i) => {
        a.set(0, 0, 0);
        for (const [other, area] of shared.get(key)) if (other.dot(face) > 0.72) a.addScaledVector(other, area);
        a.normalize().toArray(normals, i * 3);
      });
      geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
      return geometry;
    }
    for (const [name, k] of Object.entries(kinds)) {
      const half = k.length / 2, axle = half - 0.88, arch = k.wheel + 0.07;
      const lower = new THREE.Shape();
      lower.moveTo(-half, 0.3);
      for (const [u, y] of [[-half + 0.02, k.tail], [k.rear, k.belt], [k.base, k.belt], [half - 0.12, k.nose], [half, k.nose - 0.16], [half, 0.3]]) lower.lineTo(u, y);
      lower.lineTo(axle + arch, 0.3); lower.absarc(axle, k.wheel, arch, 0, Math.PI, false); lower.lineTo(axle - arch, 0.3);
      lower.lineTo(-axle + arch, 0.3); lower.absarc(-axle, k.wheel, arch, 0, Math.PI, false); lower.lineTo(-axle - arch, 0.3);
      lower.closePath();
      const upper = new THREE.Shape();
      upper.moveTo(k.rear, k.belt - 0.02); upper.lineTo(k.back, k.roof); upper.lineTo(k.fore, k.roof); upper.lineTo(k.base, k.belt - 0.02); upper.closePath();
      const solidOf = (shape, deep, bevel, lean) => {
        const geometry = own(new THREE.ExtrudeGeometry(shape, { depth: deep, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 16 }));
        geometry.translate(0, 0, -deep / 2);
        const spot = geometry.getAttribute('position');
        for (let i = 0; i < spot.count; i++) spot.setZ(i, spot.getZ(i) * lean(spot.getX(i), spot.getY(i)));
        return softened(geometry);
      };
      // The nose and tail narrow a little, and the cabin leans inward.
      shapes[name] = [
        solidOf(lower, 1.56, 0.07, (u, y) => 1 - Math.pow(Math.abs(u) / half, 6) * 0.07 - Math.max(0, y - 0.55) * 0.05),
        solidOf(upper, 1.3, 0.055, (u, y) => 1 - Math.max(0, y - k.belt) * 0.2),
      ];
    }
    const tyre = own(new THREE.CylinderGeometry(1, 1, 0.2, 36)), hub = own(new THREE.CylinderGeometry(0.62, 0.56, 0.21, 28));
    tyre.rotateX(Math.PI / 2); hub.rotateX(Math.PI / 2);
    const wheels = [];
    const plates = ['482 KTR', '917 HBD', '355 NWX'].map((number) => shown(texture(192, 80, (ctx, w, h) => {
      ctx.fillStyle = '#e9eef0'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#9fb6cc'; ctx.beginPath(); ctx.moveTo(w * 0.2, h); ctx.lineTo(w * 0.5, h * 0.34); ctx.lineTo(w * 0.8, h); ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#b3261e'; ctx.font = '900 17px Arial'; ctx.fillText('WASHINGTON', w / 2, 19);
      ctx.fillStyle = '#1c3f7c'; ctx.font = '900 42px Arial'; ctx.fillText(number, w / 2, 62, w * 0.9);
    }), 0.5));
    const badges = Object.fromEntries([['sedan', 'HONDA'], ['wagon', 'VOLVO'], ['wheeler', 'JEEP'], ['pickup', 'FORD']].map(([name, text]) => [name, shown(texture(256, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h); ctx.font = '900 54px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#d5dadd'; ctx.fillText(text, w / 2, h * 0.54, w * 0.94);
    }), 0.6, { transparent: true, depthWrite: false })]));
    const cars = [
      ...service.parked.map(([x,z,a,n,c])=>[x,z,a,n==='volvo240'?'wagon':n==='pickup'?n:'sedan',c]),
      [1.42, 12.9, Math.PI / 2, 'wagon', '#852523'], [-4.12, 12.95, Math.PI / 2, 'sedan', '#c9ccc9'], [-9.6, 12.8, -Math.PI / 2, 'pickup', '#7c2b26'],
      [12.3, 1.38, 0, 'wheeler', '#27364a'], [12.4, -4.1, Math.PI, 'sedan', '#8a3436'], [8.72, 22.94, Math.PI, 'wheeler', '#a98e5c'],
      [15.22, 22.91, Math.PI, 'sedan', '#31506b'], [-6.3, 22.95, Math.PI, 'wagon', '#8d9296'], [23.9, 3.5, Math.PI / 2, 'pickup', '#c8c6bc'], [25.84,27.96,0,'sedan','#8f979f'], [6.9,13.05,Math.PI/2,'sedan','#39506e'],
    ];
    // Full models live on this PC. The drawn cars stand in for them elsewhere.
    for (const [x, z, angle, kind, color] of real ? [] : cars) {
      const k = kinds[kind], half = k.length / 2, axle = half - 0.88, c = Math.cos(angle), s = Math.sin(angle);
      const at = (u, y, d) => [x + c * u + s * d, y + GROUND, z - s * u + c * d];
      const paint = solid(color, 0.17, { metalness: 0.5, envMapIntensity: 1.35 });
      // Wet paint mirrors the row of stores, so it keeps its own colour.
      paint.color.set(color).lerp(new THREE.Color('#1b2430'), 0.42);
      shiny.push(paint);
      for (const geometry of shapes[kind]) for (const flip of mirrored ? [1, -1] : [1]) {
        const mesh = new THREE.Mesh(geometry, paint);
        mesh.position.set(x, GROUND, z); mesh.rotation.y = angle; mesh.scale.y = flip;
        scene.add(mesh);
      }
      const shade = sheet(x, GROUND + 0.004, z, k.length + 1.3, 2.9, shadowMaterial, 0, -Math.PI / 2);
      shade.rotation.z = angle; shade.renderOrder = 1;
      const part = (u, y, d, w, h, t, mat) => both(...at(u, y, d), w, h, t, mat, angle);
      // Glass sits just proud of the painted pillars.
      const slant = (y, front) => { const t = (y - k.belt) / (k.roof - k.belt); return front ? k.base + (k.fore - k.base) * t : k.rear + (k.back - k.rear) * t; };
      const y0 = k.belt + 0.05, y1 = k.roof - 0.07, post = k.bed ? null : (k.fore + k.back) / 2 + 0.1;
      for (const e of [-1, 1]) {
        const outward = [s * e, 0, c * e], panes = post === null
          ? [[slant(y0, false) + 0.1, slant(y0, true) - 0.1, slant(y1, true) - 0.07, slant(y1, false) + 0.08]]
          : [[slant(y0, false) + 0.12, post - 0.04, post - 0.04, slant(y1, false) + 0.1], [post + 0.04, slant(y0, true) - 0.1, slant(y1, true) - 0.07, post + 0.04]];
        const low = e * 0.706 * (1 - 0.05 * 0.2) + e * 0.006, high = e * 0.706 * (1 - (y1 - k.belt) * 0.2) + e * 0.006;
        for (const [a, b, f, g] of panes) facing([at(a, y0, low), at(b, y0, low), at(f, y1, high), at(g, y1, high)], whole, pane, outward);
        part(0, 0.52, e * 0.856, k.length - 0.5, 0.05, 0.02, rubber); part(0, 0.3, e * 0.83, k.length - 2.5, 0.1, 0.06, rubber);
        for (const u of [post ?? 0.1, k.base - 0.12, ...(k.bed ? [] : [k.rear + 0.34])]) part(u, (k.belt + 0.36) / 2 + 0.03, e * 0.852, 0.012, k.belt - 0.42, 0.006, rubber);
        for (const u of k.bed ? [0] : [post - 0.22, post + 0.78]) part(u, k.belt - 0.13, e * 0.862, 0.17, 0.035, 0.025, rubber);
        part(k.base - 0.22, k.belt + 0.1, e * 0.93, 0.12, 0.14, 0.2, rubber);
        if (k.rails) part((k.back + k.fore) / 2, k.roof + 0.09, e * 0.58, k.fore - k.back - 0.2, 0.035, 0.04, rubber);
        part(half + 0.052, k.nose - 0.2, e * 0.55, 0.05, 0.12, 0.3, head); part(half + 0.05, k.nose - 0.2, e * 0.745, 0.06, 0.11, 0.07, amber); part(-half - 0.05, k.tail - 0.2, e * 0.63, 0.05, k.rails || k.bed ? 0.3 : 0.15, k.bed ? 0.14 : 0.24, tail);
        for (const end of [-1, 1]) wheels.push([at(end * axle, k.wheel, e * 0.76), angle, k.wheel]);
      }
      for (const front of [true, false]) {
        const e = front ? 1 : -1, a = slant(y0, front) + e * 0.068, b = slant(y1, front) + e * 0.068;
        facing([at(a, y0, 0.6), at(a, y0, -0.6), at(b, y1, -0.52), at(b, y1, 0.52)], whole, pane, [c * e, 0, -s * e]);
        part(e * (half + 0.02), 0.43, 0, 0.14, 0.17, 1.72, rubber);
      }
      part(half + 0.052, k.nose - 0.2, 0, 0.04, 0.12, 0.76, rubber); for (const y of [0.17, 0.2, 0.23]) part(half + 0.066, k.nose - y, 0, 0.03, 0.008, 0.74, alloy); part(-half - 0.1, 0.5, 0, 0.02, 0.13, 0.31, white);
      const behind = [-c, 0, s], panel = (u, y, d, wide, tall, mat) => facing([at(u, y - tall / 2, d + wide / 2), at(u, y - tall / 2, d - wide / 2), at(u, y + tall / 2, d - wide / 2), at(u, y + tall / 2, d + wide / 2)], whole, mat, behind);
      panel(-half - 0.114, 0.5, 0, 0.3, 0.12, plates[Math.abs(Math.round(x * 7 + z)) % plates.length]);
      panel(-half - 0.078, k.tail - (k.bed ? 0.3 : 0.12), kind === 'wheeler' ? 0.42 : 0, k.bed ? 0.8 : 0.3, k.bed ? 0.2 : 0.075, badges[kind]);
      if (k.bed) { part((-half + k.rear) / 2, k.belt + 0.07, 0, k.rear + half - 0.2, 0.02, 1.4, rubber); part(k.rear - 0.35, k.belt + 0.2, 0, 0.5, 0.26, 1.35, alloy); }
      if (kind === 'wheeler') part(-half - 0.11, 0.86, 0.1, 0.18, 0.6, 0.6, rubber);
    }
    if (wheels.length) for (const [geometry, mat] of [[tyre, rubber], [hub, alloy]]) {
      const mesh = own(new THREE.InstancedMesh(geometry, mat, wheels.length));
      wheels.forEach(([position, angle, radius], i) => { place.position.set(...position); place.rotation.set(0, angle, 0); place.scale.set(radius, radius, 1); place.updateMatrix(); mesh.setMatrixAt(i, place.matrix); });
      scene.add(mesh);
    }
    flush();
    const consequence = window.GosterCedarProps?.build({ THREE, scene, own, texture, light });
    const river = window.GosterCedarRiver?.create({ THREE, scene, own, texture, light, air, warm, halo, spill,
      sun, duskLight, showers, traffic, finishes, shiny, real, clock, shapes, cars:reflectors, pool, consequence, vending, washCycle, flow:reflections.flow, ground: GROUND });
    const cabins=[];
    // Pick the driver's or passenger's side glass at arm's length. The
    // windscreen, rear window and distant views retain the story actions.
    function windowAt({origin:o,direction:v}){
      for(let i=0;i<cabins.length;i++){
        const {x,z,angle,seat,dash,belt,top,track}=cabins[i];
        const c=Math.cos(angle),s=Math.sin(angle);
        const dx=o.x-x,dz=o.z-z,side=dx*s+dz*c,speed=v.x*s+v.z*c;
        if(Math.abs(side)<.9 || Math.abs(side)>2.5 || Math.sign(side)*speed>-.39)continue;
        const t=(Math.sign(side)*track*1.83-side)/speed;
        if(t>1.92 || t<.05)continue;
        const u=(dx+t*v.x)*c-(dz+t*v.z)*s,y=o.y+t*v.y-GROUND;
        if(u>seat-.026&&u<dash-.066&&y>belt+.015&&y<top-.07)return 'cabin-'+i;
      }
      return '';
    }
    // Cars drive in one kind at a time, after the room is open.
    async function park(ready, gone) {
      // Real lamp glass and number plates, shaped to each body.
      const glass = await models.model(THREE, 'lamps').catch(() => null);
      if (gone()) { glass?.userData.dispose(); return; }
      if (glass) own({ dispose: glass.userData.dispose });
      const lamp = glass && own(new THREE.MeshStandardMaterial({ map: glass.userData.looks[0].map, color: '#a9b3be', emissiveMap: glass.userData.looks[0].map, emissive: new THREE.Color('#ffffff').multiplyScalar(0.16), roughness: 0.07, envMapIntensity: 0.9 }));
      const burning = glass && own(new THREE.MeshStandardMaterial({ map: glass.userData.looks[1].map, emissiveMap: glass.userData.looks[1].map, emissive: new THREE.Color('#fff0da').multiplyScalar(4.2), color: '#3a3d42', roughness: 0.07, envMapIntensity: 0.6 }));
      if (glass) {
        const parking=own(lamp.clone());
        parking.color.set('#9b9592');parking.emissive.set('#e89147');
        parking.userData.parking=true;glass.userData.parkLamp=parking;
        shiny.push(lamp, burning, parking);
        // These two rectangular meshes sit over the Swedish plate blanks,
        // at different heights on the front valance and boot.
        for (const id of ['volvo240','volvo240-far']) glass.getObjectByName(id)?.traverse(part=>{
          if (!part.isMesh) return;
          part.geometry=own(part.geometry.clone());
          const p=part.geometry.attributes.position;
          for (let i=0;i<p.count;i++) {
            const nose=p.getX(i)>0;
            p.setY(i,p.getY(i)+(nose?-.095:.09));
            if(!nose)p.setX(i,-2.327);
          }
          p.needsUpdate=true;
        });
      }
      const wells = own(new THREE.BoxGeometry(1, 1, 1)), hollow = own(new THREE.MeshBasicMaterial({ color: '#040506' }));
      // A continuous cast iron seat under each scanned valve cover. The
      // lowest recessed detail is 42 mm above the scan origin.
      if(models.has('props-out')){
        const ring=own(new THREE.CylinderGeometry(.355,.366,.028,48));
        const rim=made('metal','#463f39',.83,{metalness:.44});
        for(const [x,z] of [[-1.35,16.6],[9.9,16.2]]){
          const foot=new THREE.Mesh(ring,rim);
          foot.position.set(x,GROUND-.01,z);scene.add(foot);
        }
      }
      const street = await models.arrange?.(THREE, 'props-out', SPOTS, own, { mirror: mirrored ? GROUND : null, tint: new THREE.Color('#8d99a8') });
      if (street && !gone()) { swayScans(street); await ready(street); if (!gone()) scene.add(street); }
      // Scanned stock in the windows, and what is put out on the walkway.
      const goods = light ? null : await models.arrange?.(THREE, 'shops', SHOPS.map(([part, u, y, d, turn = 0, size = 1]) => { const [x, , z] = strip.at(u, 0, d); return [part, x, y, z, Math.PI + turn, size]; }), own, { tint: new THREE.Color('#9aa4ae') });
      if (goods) {
        const bright = new Map();
        goods.children.forEach((item, i) => { if (SHOPS[i][3] < 0 && SHOPS[i][2]<3) item.traverse((part) => {
          if (!part.isMesh) return;
          if (!bright.has(part.material)) { const look = own(part.material.clone()); look.emissiveMap = look.map; look.emissive = new THREE.Color('#fff0d8').multiplyScalar(0.42); look.envMapIntensity = 0.4; bright.set(part.material, look); }
          part.material = bright.get(part.material);
        }); });
        if (gone()) return;
        await ready(goods); if (gone()) return; scene.add(goods);
      }
      if(models.has('backlot')){
        const fittings=await models.arrange(THREE,'backlot',equipment,own);
        if(gone())return;
        if(fittings){
          for(const mat of fittings.userData.looks||[])mat.envMapIntensity=.63;
          await ready(fittings);if(gone())return;
          scene.add(fittings);
        }
      }
      // Boulders, a stump and real ferns along the edge of the forest.
      if (!light) for (const name of ['edge-rocks', 'edge-plants']) {
        const found = await models.arrange?.(THREE, name, EDGE[name], own, { tint: new THREE.Color('#69747c') });
        if (gone()) return;
        if (!found) continue;
        if(name==='edge-plants')swayScans(found);
        else for(const copy of found.children){
          const stone=copy.getObjectByName('boulder');
          if(!stone)continue;
          stone.traverse(mesh=>{
            if(!mesh.isMesh)return;
            // Vary the silhouette in local stone space. Equal coordinates
            // at the scan's UV seams always move together.
            const g=mesh.geometry=own(mesh.geometry.clone());
            g.computeBoundingBox();
            const center=g.boundingBox.getCenter(new THREE.Vector3());
            const size=g.boundingBox.getSize(new THREE.Vector3());
            const seed=copy.position.x*1.713+copy.position.z*5.68;
            const p=g.getAttribute('position'),v=[];
            for(let i=0;i<p.count;i++){
              const x=(p.getX(i)-center.x)/size.x,y=(p.getY(i)-center.y)/size.y+.5;
              const z=(p.getZ(i)-center.z)/size.z;
              const vein=Math.cos(x*7.1+z*4.8+seed), fleck=Math.sin(17*z+9*y+seed);
              const peak=.82+.19*Math.cos(seed)+.21*vein+.046*fleck;
              const dry=THREE.MathUtils.smoothstep(y+.066*vein,.13,.57);
              const moss=dry*THREE.MathUtils.smoothstep(vein+.47*fleck,.24,1.31);
              p.setXYZ(i,p.getX(i)+size.x*y*(.1*Math.sin(seed)+.045*vein),
                g.boundingBox.min.y+size.y*y*peak,p.getZ(i)+size.z*y*.08*Math.cos(6*x+seed));
              v.push(.57+.48*dry,.54+.45*dry+.17*moss,.52+.5*dry-.16*moss);
            }
            g.setAttribute('color',new THREE.Float32BufferAttribute(v,3));
            g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere();
            const mat=mesh.material=own(mesh.material.clone());
            const tint=Math.sin(copy.position.z*4.27);
            mat.vertexColors=true;
            mat.color.setRGB(.32+.07*tint,.45+.04*tint,.65-.09*tint);
          });
        }
        await ready(found); if (gone()) return; scene.add(found);
      }
      const motors = window.GosterMotors?.create({THREE,own,texture,light,reflections,models});
      for (const name of new Set(parked.map((car) => car[3]))) {
        const model = await models.model(THREE, 'car-' + name).catch(() => null);
        if (!model) continue;
        await motors?.prepare?.(name);
        if (gone()) { model.userData.dispose(); return; }
        own({ dispose: model.userData.dispose });
        const [near, far] = ['near', 'far'].map((part) => model.getObjectByName(part));
        if(name==='cruiser'){
          // This scan has open edges around both rear quarters and above the
          // wheel arches. Use the existing vertices, normals and paint atlas.
          near.traverse(part=>{
            const g=part.geometry,p=g?.attributes.position;
            if(!g?.index||p.count!==47419||Math.abs(p.getX(21669)+.749)>.003)return;
            const repaired=own(g.clone());
            repaired.setIndex([...g.index.array,
              21669,21670,21650, 21670,21673,21674, 21674,21673,21675,
              21675,21673,21677, 21677,21673,21679, 21679,21673,21720,
              21716,21682,21681, 21717,21681,21720,
              21681,21682,21680, 21681,21680,21679, 21681,21679,21720,
              28125,28137,28128, 28137,28077,28128,
              28029,28030,28031, 28028,28030,28029, 28028,28034,28030,
              28030,28034,28033, 28031,28030,28032,
              // The two front fenders have opposite winding.
              28481,28484,28485, 28477,28478,28439, 28439,28478,28438,
              27535,27538,27539, 27527,27526,27537, 27526,27525,27537]);
            part.geometry=repaired;
          });
        }
        const paints = new Map(), group = new THREE.Group(), size = new THREE.Box3().setFromObject(far).getSize(new THREE.Vector3());
        const painted = (color) => {
          if (!paints.has(color)) paints.set(color, new Map(model.userData.looks.map((look) => {
            // Only the panels take the color of this car.
            const coat = look.name === 'paint', paint = own(stuff.body(THREE, look, { color: coat && name !== 'porsche' ? color : null, tone: name === 'porsche' ? 0.66 : 0.72, gloss: !light && (coat || look.name.startsWith('main_frame')), wet: !light, reflections }));
            paint.envMapIntensity = 1.1;
            shiny.push(paint);
            return [look, paint];
          })));
          return paints.get(color);
        };
        if((name==='civic'||name==='bmw')&&river){
          const car=near.clone();
          const lights=glass?.getObjectByName(name)?.clone();
          car.traverse(part=>{
            if(!part.isMesh)return;
            if(lights&&['license','plate_letters.001'].includes(part.material.name))part.visible=false;
            part.material=painted(name==='civic'?'#86382b':'#476f7f').get(part.material);
          });
          if(lights){
            lights.traverse(m=>{if(m.isMesh)m.material=lamp;});
            motors?.plateFor(lights,name,name==='civic'?22.83:28.1,false);
            car.add(lights);
          }
          motors?.fit(car,name);
          washCycle.install(car,name);
        }
        if (name === 'volvo240' && river) {
          // One moving sedan. Preserve its shaped wheel islands, so the
          // moving driver and the parked cars agree at the same distance.
          const car = near.clone();
          car.traverse(part => {
            if (!part.isMesh) return;
            if (part.material.name==='plate_letters.001' && glass) part.visible=false;
            part.material=painted('#3e5856').get(part.material);
          });
          const lamps=glass?.getObjectByName('volvo240')?.clone();
          if (lamps) {
            lamps.traverse(part=>{ if(part.isMesh) part.material=lamp; });
            motors?.plateFor(lamps,name,0,true);
            car.add(lamps);
          }
          motors?.fit(car,name,true);
          river.vehicle(car, size.x);
        }
        // A reflected door is cut lazily on the same side of the low shell.
        // Reflecting Y leaves both its local hinge and signed yaw unchanged.
        let opposite;
        for (const [x, z, angle, , color = '#ffffff'] of parked.filter((car) => car[3] === name)) for (const flip of mirrored ? [1, -1] : [1]) {
          if(flip>0)opposite=null;
          // In the phone renderer, the parked cars use their low mesh on
          // the other side of the road. Swap the whole shell and matching
          // light inserts together, with hysteresis as the viewer walks.
          const adaptive=light && (name==='bmw'||name==='volvo240'||name==='pickup'||name==='lexus'||name==='civic'||name==='taxi');
          const lod=adaptive?new THREE.LOD():null;
          if(lod){
            lod.position.set(x,GROUND,z);
            group.add(lod);
          }
          for(const detail of adaptive?[true,false]:[flip>0&&(!light||name==='porsche')]){
            const container=adaptive?new THREE.Group():group;
            if(lod)lod.addLevel(container,detail?0:5.35,.12);
            const copy = (detail ? near : far).clone();
            const frontPlate = glass?.getObjectByName(detail ? name : name + '-far');
            copy.traverse((part) => {
              if (!part.isMesh) return;
              if (frontPlate && ['license','plate_letters.001'].includes(part.material.name)) part.visible = false;
              part.material = painted(color).get(part.material);
            });
            if(name==='cruiser'){
              // Wheel centres from the rim circles of car-cruiser.glb. The
              // recovery board and spare tilt together about the local Z axis.
              // The crown of the tyre is at .37592 m, the lugs at .392 m.
              // Fit just under the original sidewalls and keep the hub open.
              const rubber=own(new THREE.MeshStandardMaterial({color:'#242326',roughness:.823,envMapIntensity:.45}));
              const profile=[
                [.214,-.128],[.261,-.145],[.307,-.160],[.353,-.148],
                [.368,-.121],[.373,-.079],[.373,.079],[.368,.121],
                [.353,.148],[.307,.160],[.261,.145],[.214,.128],[.214,-.128]
              ];
              const skin=own(new THREE.LatheGeometry(profile.map(q=>new THREE.Vector2(...q)),detail?48:32));
              const tyres=own(new THREE.InstancedMesh(skin,rubber,5));
              tyres.name='Cruiser tyre casings';
              const mount=new THREE.Matrix4();let k=0;
              for(const axle of [-.953422,1.712045])for(const side of [-1,1]){
                mount.makeRotationX(Math.PI/2).setPosition(axle,.391869,side*.792593);
                tyres.setMatrixAt(k++,mount);
              }
              mount.makeRotationZ(1.081899).setPosition(-2.019294,1.381056,.313792);
              tyres.setMatrixAt(k,mount);
              copy.add(tyres);
              // Removing the floating black proxy under this SUV exposes
              // its original suspension. Seal the wheel tubs behind it, and
              // reinstate the missing centres of the two recovery cans.
              // Batch the inserts so the five wheels still cost two draws.
              const xyz=[],normals=[],indices=[],colors=[];
              const place=(g,x,y,z,tint,rx=0,ry=0,rz=0)=>{
                g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z);
                const base=xyz.length/3,c=new THREE.Color(tint);
                xyz.push(...g.attributes.position.array);
                normals.push(...g.attributes.normal.array);
                for(let i=0;i<g.attributes.position.count;i++)colors.push(c.r,c.g,c.b);
                if(g.index)for(const n of g.index.array)indices.push(base+n);
                else for(let j=base;j<xyz.length/3;j++)indices.push(j);
                g.dispose();
              };
              for(const axle of [-.953422,1.712045])for(const side of [-1,1]){
                const radius=axle<0?.502:.521;
                const tub=new THREE.LatheGeometry([
                  [.186,.477],[.389,.504],[.459,.586],[radius,.661],[radius+.022,.769]
                ].map(([r,d])=>new THREE.Vector2(r,d)),22,.256,Math.PI-.512);
                place(tub,axle,.392,0,0x282526,side*Math.PI/2,0,Math.PI/2);
                const disc=(r,d,w,mat)=>place(new THREE.CylinderGeometry(r,r,w,32),axle,.39187,side*d,mat,Math.PI/2);
                disc(.152,.761,.022,0x514d49);
                // Stop short of the imported lug nuts and polished hub.
                disc(.101,.773,.022,0x292827);
                place(new THREE.BoxGeometry(.073,.12,.046),axle+.106,.39187,side*.777,0x383534);
                // The welded near panel now covers this opening. Retain a
                // recessed backing for the simplified distant shell only.
                if(axle<0&&!detail)place(new THREE.BoxGeometry(.243,.138,.044),-1.532,.832,side*.747,0x736256,-.111*side);
              }
              for(const [x,paint] of [[-2.0823,0x1c2641],[-1.988,0x861f1d]]){
                const rect=new THREE.Shape();
                rect.moveTo(-.133,1.007);rect.lineTo(.133,1.007);
                rect.lineTo(.133,1.359);rect.lineTo(.1,1.394);rect.lineTo(-.093,1.394);
                rect.lineTo(-.133,1.357);rect.closePath();
                place(new THREE.ExtrudeGeometry(rect,{depth:.077,bevelThickness:.006,bevelSize:.006,bevelSegments:2}),
                  x+.0385,0,-.31379,paint,0,-Math.PI/2);
              }
              for(const y of [1.098,1.343]){
                place(new THREE.BoxGeometry(.216,.026,.303),-2.035,y,-.31379,0x343130);
                place(new THREE.BoxGeometry(.007,.034,.061),-2.147,y,-.31379,0x857c72);
                place(new THREE.BoxGeometry(.005,.017,.046),-2.151,y,-.31379,0x342f29);
              }
              const backing=own(new THREE.BufferGeometry());
              for(const [key,list] of Object.entries({position:xyz,normal:normals,color:colors}))
                backing.setAttribute(key,new THREE.Float32BufferAttribute(list,3));
              backing.setIndex(indices);
              const insert=new THREE.Mesh(backing,own(new THREE.MeshStandardMaterial({
                vertexColors:true,side:THREE.DoubleSide,roughness:.753,metalness:.22
              })));
              insert.name='Cruiser wheel tubs and recovery rack';copy.add(insert);
            }
            if(!adaptive)copy.position.set(x, GROUND, z);
            copy.rotation.y = angle; copy.scale.y = flip;
            container.add(copy);
            if (flip > 0) {
              const info=motors?.fit(copy,name);
              if(detail && info){
                const forSide=window.GosterAxles?.doors?.(THREE,own,copy,info);
                const pair=opposite={info};
                cabins.push({...info,x,z,angle,ground:GROUND,door:side=>{
                  const leaf=forSide?.(side),reflection=pair.forSide?.(side);
                  if(!leaf||!reflection)return leaf;
                  return {...leaf,set(turn){leaf.set(turn);reflection.set(turn);}};
                }});
              }
            }else if(opposite)opposite.forSide=window.GosterAxles?.doors?.(THREE,own,copy,opposite.info);
            if (name === 'porsche' && flip > 0) river?.ticket(window.GosterWindshield?.build({ THREE, scene, own, texture, light, car: copy }));
            const front = frontPlate;
            if (front) {
              const fitted = front.clone();
              fitted.traverse((part) => { if (part.isMesh) part.material = name==='taxi'?glass.userData.parkLamp:LIT.includes(name)?burning:lamp; });
              if (flip>0) motors?.plateFor(fitted,name,x,false);
              fitted.position.copy(copy.position); fitted.rotation.copy(copy.rotation); fitted.scale.copy(copy.scale);
              container.add(fitted);
            }
          }
          // Detailed models already have curved liners. The distant cars
          // still need an opaque backing, but it must not cross a seat.
          if(name==='cruiser' || (flip>0 && motors))continue;
          const well = new THREE.Mesh(wells, hollow);
          well.position.set(x, flip > 0 ? GROUND + 0.43 : GROUND - 0.43, z); well.rotation.y = angle; well.scale.set(size.x * 0.8, 0.4, Math.min(size.z, 1.8) * 0.62);
          group.add(well);
        }
        await ready(group);
        if (gone()) return;
        reflectors.push(group);
        scene.add(group);
      }
    }
    return { tenants, market, cafe, cabins, windowAt, clock, shiny, sky: shower.boundingSphere, park, river, reflect, resetProbe, graphics, riverHour };
  }

  // Along the strip, height, out from the glass (inside is negative), turn, size.
  const U = (shop, from) => -18.9 + shop * 6.3 + from;
  const SHOPS = [
    ['patio', U(0, 4.9), .1, 1.15, 1.57], ['chalk', U(1, 4.83), .1, .75, .25, .75],
    ['potted', U(1, .42), .11, .51, 1, .83],
    ['radio', U(2, .85), .95, -.38, 0, .8],
    ['chair', U(3, .62), .112, -.68, .15], ['chair', U(3, 1.24), .112, -.68, -.12],
    ['basket', U(3, 4.6), .112, -.61, .3, .62], ['container', U(3, 5.25), .112, -.42, .2, .6],
    ['camera', U(4, 4.19), .915, -.54, .4, 1.3],
    ['video', U(4, 4.76), .915, -.56, .3, 2], ['camera', U(4, 5.36), .915, -.58, -.5, 1.2],
    ['ladder', U(5, .55), .112, -.83, .3], ['chest', U(5, 1.14), .112, -.51, .1, .8],
    ['tools', U(5, 5.4), .112, -.61, .2, .75], ['generator', U(5, 4.97), .1, .55, .15],
    ['truck', U(5, .75), .1, .5, .2, .95], ['tyre', U(5, 3.95), .1, .4, .4],
    ['cement', U(5, 4.12), .1, 1, 1.5, .9], ['cement', U(5, 4.12), .26, 1.02, 1.62, .9], ['cement', U(5, 4.1), .42, .98, 1.45, .9],
    ['broom', U(5, 5.75), .1, .22, .1, 1], ['hose', U(5,.2),1,.12,0,.9],
    ['aircon', U(1, 5.2), 4.3, -2.6], ['aircon', U(3, 2.2), 4.3, -2.9], ['cart', U(0, 0.9), 0.1, 1.6, 0, 0.0001],
  ];
  const W = PAVED[0], FLOOR = GROUND - 0.03;
  const EDGE = {
    // The open-bottom moss scans also had gaps on their shoulders. Reuse
    // the closed scan on a different bedding plane for each outcrop.
    'edge-rocks': [
      ['boulder', W - 1.6,FLOOR-.32,9.4,.4,1.03,-.27],
      ['boulder', W - .95,FLOOR-.29,11.6,2.2,.61,.23],
      ['boulder', W - 1.2,FLOOR-.21,16.2,1.2,.7],
      ['stump', W - 1.9,FLOOR-.05,13.4,.5,.95],
      ['trunk', W - 1.4,FLOOR+.02,18.9,1.9,1.25],
      ['boulder', W - 1.1,FLOOR-.19,21.8,4.3,.63,-.23],
      ['sticks', W - .7,FLOOR,7.2,.9,1],
      ['boulder', W - 2.2,FLOOR-.35,4.6,2.6,1.08,.34],
      ['boulder',36.8,FLOOR-.29,12.4,.3,.9],
      ['boulder',37.2,FLOOR-.34,22.6,1.3,1.04,-.31]
    ],
    'edge-plants': [['fern', W - 0.6, FLOOR, 10.4, 0.3, 1.1], ['fern2', W - 0.5, FLOOR, 12.5, 1.4, 1.3], ['fern', W - 0.9, FLOOR, 14.6, 2.4, 1.25], ['fern2', W - 0.6, FLOOR, 15.3, 0.8, 1.2], ['fern', W - 0.7, FLOOR, 17.6, 4.1, 1], ['fern', W - 0.8, FLOOR, 20.4, 5.2, 1.2], ['fern2', W - 0.5, FLOOR, 8.3, 3.3, 1.3], ['fern', W - 0.8, FLOOR, 6.1, 1.9, 1.15], ['bush', W - 0.45, FLOOR, 11.2, 0.6, 1.5], ['bush2', W - 0.5, FLOOR, 16.6, 0.2, 1.6], ['bush', W - 0.5, FLOOR, 19.4, 2.2, 1.4]],
  };

  // Somebody has just pulled in, and the taxi waits.
  const LIT = ['lexus'];

  // Scanned street furniture (Poly Haven, CC0), when this PC has it.
  const WALK = -0.009;
  const SPOTS = [
    ['can', -2.55, WALK, 8.75, 0.4], ['hydrant', 6.04, WALK, 9.62, 0.2], ['manhole', -1.35, GROUND - 0.041, 16.6, 0.3], ['manhole', 9.9, GROUND - 0.041, 16.2, 1.1],
    ['planter', 4.3, WALK, 8.62, 0], ['planter', 6.6, WALK, 8.62, 0], ['fern', 4.1, 0.33, 8.62, 0.4, 0.85], ['fern', 4.6, 0.33, 8.6, 2.1, 0.75], ['fern', 6.4, 0.33, 8.62, 1.2, 0.85], ['shrub', 6.6, 0.36, 8.64, 0.2, 1.7], ['shrub', 4.0, 0.36, 8.6, 0.1, 1.5],
    ['carton', 8.35, WALK, -1.2, 0.2], ['carton', 8.4, 0.33, -1.15, -0.3, 0.9], ['crate', 8.4, WALK, -1.95, 0.6], ['bag', 8.4, WALK, -2.6, 0.4, 1.2], ['bag', 8.45, WALK, -3.15, 1.9, 1.1],
  ];

  window.GosterStorePlaza = Object.freeze({ build, vergeGap, blocks: [[-5.2, -2.2, 8.2, 9.1], [-7.1, -5.2, 8.9, 9.5], [3.5, 7.4, 8.2, 9.0]], rain, surroundings });
})();
