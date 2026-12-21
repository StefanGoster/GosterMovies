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

  // A folded floor display. The printed, die-cut face keeps its photographic
  // artwork, with scored sides, fluted back board and a weighted foot.
  function display({THREE,scene,own,texture,paint,box,sheet,shadowMaterial}){
    const ox=-6.43,oz=3.087,angle=.67,c=Math.cos(angle),s=Math.sin(angle);
    const frame=new THREE.Group();frame.position.set(ox,0,oz);frame.rotation.y=angle;scene.add(frame);
    frame.name='Friday night end display';
    const base=texture(1024,1640,(ctx,w,h)=>paint.popcorn(ctx,w,h,window.GosterStoreModels?.picture('popcorn'),false));
    const print=own(new THREE.MeshStandardMaterial({map:base,alphaTest:.5,roughness:.6,color:'#e9dfd0'}));
    const put=(geo,mat,u,y,d)=>{
      const mesh=new THREE.Mesh(own(geo),mat);
      mesh.position.set(u,y,d);mesh.castShadow=mesh.receiveShadow=true;frame.add(mesh);return mesh;
    };
    const kraft=own(new THREE.MeshStandardMaterial({color:'#ae8351',roughness:.91}));
    const sidePrint=own(new THREE.MeshStandardMaterial({color:'#b82825',roughness:.63}));
    const trim=own(new THREE.MeshStandardMaterial({color:'#172e50',roughness:.63}));
    const panel=(x,y,z,w,h,d,m,turn=0)=>box(ox+x*c+z*s,y,oz-x*s+z*c,w,h,d,m,angle+turn);
    // A cut silhouette with measurable thickness. Keep a visible edge
    // around the uneven top and across the reverse of the artwork.
    const cut=new THREE.Shape();cut.moveTo(-.374,.042);cut.lineTo(.374,.042);
    cut.lineTo(.51,1.344);cut.lineTo(.447,1.344);
    for(let i=0;i<=70;i++){
      const a=Math.PI*i/70,ripple=.975+.033*Math.sin(i*1.937)+.024*Math.cos(i*.655);
      cut.lineTo(.442*ripple*Math.cos(a),1.346+.384*ripple*Math.sin(a));
    }
    cut.lineTo(-.51,1.344);cut.closePath();
    const stock=new THREE.ExtrudeGeometry(cut,{depth:.006,bevelEnabled:false});
    put(stock,kraft,0,0,-.003);
    const face=new THREE.ShapeGeometry(cut),uv=face.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.5+uv.getX(i)/1.14,(uv.getY(i)-.022)/1.84);
    put(face,print,0,0,.0036);

    // Locking fins support the sheet in place of an impossible upright
    // paper edge. Both folded tabs tuck into the floor plinth.
    for(const side of [-1,1]){
      const shape=new THREE.Shape();
      shape.moveTo(.003,.036);shape.lineTo(.003,1.374);shape.lineTo(.047,1.374);
      shape.lineTo(.274,.135);shape.lineTo(.274,.036);shape.closePath();
      const fin=new THREE.ExtrudeGeometry(shape,{depth:.01,bevelEnabled:false});
      fin.rotateY(Math.PI/2);put(fin,kraft,side*.237,0,0);
      panel(side*.249,.678,-.021,.049,1.21,.032,kraft);
      panel(side*.223,.125,-.172,.037,.192,.061,kraft);
      // Pressed red return on each long edge of the carton.
      const fold=put(new THREE.BoxGeometry(.009,1.302,.042),sidePrint,side*.442,.688,-.017);
      fold.rotation.z=-side*.103;
    }
    panel(0,.027,-.07,.821,.048,.453,trim);
    panel(0,.054,-.07,.803,.011,.44,kraft);
    panel(0,.064,.008,.764,.02,.032,trim);
    const seed=paint.dice(618);
    const offer=texture(768,280,(ctx,w,h)=>{
      ctx.fillStyle='#143464';ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#e7b133';ctx.lineWidth=7;ctx.strokeRect(14,14,w-28,h-28);
      centred(ctx,'FRIDAY NIGHT',w/2,95,'italic 900 84px Arial','#ffd24d',w*.908);
      centred(ctx,'STARTS HERE',w/2,207,'900 57px Arial','#fff6de',w*.78);
      for(let i=0;i<1700;i++){
        ctx.fillStyle=i%2?'#361b081c':'#f1d9ba18';ctx.fillRect(seed()*w,seed()*h,1,seed()*2);
      }
    });
    const mount=put(new THREE.BoxGeometry(.909,.359,.019),trim,0,.722,.014);
    mount.rotation.z=.07;
    const label=put(new THREE.PlaneGeometry(.907,.354),own(new THREE.MeshStandardMaterial({map:offer,roughness:.47})),0,.722,.024);
    label.rotation.z=.07;
    sheet(ox-.048,.009,oz-.049,1.34,1.04,shadowMaterial,0,-Math.PI/2);
  }

  function build({ THREE, scene, own, box, sheet, texture, pictured, basic, plaque, material, mats, dice, loose }) {
    stationery({THREE,scene,own,texture});
    const random = dice(88), { steel, black, blue, navy, yellow, red, cream, white, rack, pale, shadowMaterial } = mats;
    const lit = (map, strength = 1.1) => own(new THREE.MeshBasicMaterial({ map, color: new THREE.Color('#ffffff').multiplyScalar(strength) }));
    const turnX = (mesh, angle) => { mesh.rotation.order = 'YXZ'; mesh.rotation.x = angle; return mesh; };

    // The cooler stands on rubber levelling pads. Side access screws,
    // panel reveals, vent slats, magnetic seals and a latch are dimensional.
    const cz=4.1,cx=-7.36;
    const enamel=material('#bcb8ad',.484,{metalness:.24});
    const gasket=material('#262529',.79);
    const crimson=material('#a1141d',.43,{metalness:.08});
    sheet(cx+.092,.009,cz,1.35,1.26,shadowMaterial,0,-Math.PI/2);
    box(cx,.047,cz,.64,.072,.699,gasket);
    for(const d of [-1,1])for(const u of [-1,1])box(cx+u*.246,.014,cz+d*.297,.091,.028,.067,black);
    for(const d of [-1,1]){
      box(cx,1.014,cz+d*.362,.655,1.92,.008,crimson);
      for(const x of [-.301,.306])box(cx+x,1.021,cz+d*.367,.01,1.928,.004,enamel);
      box(cx+.331,.985,cz+d*.326,.028,1.586,.068,gasket);
      box(cx+.353,.985,cz+d*.324,.039,1.582,.043,enamel);
      box(cx+.374,.985,cz+d*.307,.006,1.512,.005,steel);
      box(cx+.357,1.883,cz+d*.349,.031,.207,.015,gasket);
      box(cx+ d*.309,1.984,cz,.041,.012,.724,steel);
      for(const y of [.178,1.785])box(cx,y,cz+d*.367,.61,.004,.003,gasket);
    }
    for(const y of [.197,1.767]){
      box(cx+.338,y,cz,.025,.052,.708,gasket);
      box(cx+.358,y,cz,.035,.041,.689,enamel);
      for(const d of [-1,1])box(cx+.376,y,cz+d*.318,.004,.009,.009,black);
    }
    // Return both ends of the handle into the door, with a real grip gap.
    for(const side of [-1,1]){
      box(cx+.397,1+side*.193,cz+.294,.072,.035,.039,gasket);
      box(cx+.367,.983+side*.614,cz-.35,.049,.102,.025,steel);
      box(cx+.37,.983+side*.614,cz-.369,.028,.069,.019,enamel);
    }
    box(cx+.426,1,cz+.294,.034,.412,.031,gasket);
    box(cx+.444,1,cz+.294,.003,.346,.022,black);
    for(let i=0;i<21;i++)box(cx+.408,.844+i*.0156,cz+.294,.003,.002,.024,black);
    const pull=texture(80,320,(c,w,h)=>{
      c.fillStyle='#24272a';c.fillRect(0,0,w,h);
      for(const [i,k] of [...'PULL'].entries())centred(c,k,40,46+i*74,'bold 52px Arial','#e3dfcc');
    });
    sheet(cx+.446,1,cz+.294,.021,.093,lit(pull,.86),Math.PI/2);
    box(cx+.34,1.88,cz,.024,.213,.699,gasket);
    sheet(cx+.353,1.884,cz,.677,.181,lit(texture(704,192,(ctx,w,h)=>{
      const g=ctx.createLinearGradient(0,0,0,h);
      for(const [t,c] of [[0,'#8c0d14'],[.17,'#c81822'],[.66,'#d81e27'],[1,'#86101d']])g.addColorStop(t,c);
      ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
      ctx.save();ctx.rotate(-.045);
      centred(ctx,'Coca-Cola',356,101,'italic 900 120px Georgia','#fff7df',550);
      ctx.restore();
      ctx.beginPath();ctx.moveTo(0,142);ctx.bezierCurveTo(268,48,406,257,704,98);
      ctx.bezierCurveTo(459,268,200,66,0,174);ctx.closePath();ctx.fillStyle='#f8f2df';ctx.fill();
      centred(ctx,'®',621,93,'bold 20px Arial','#efdfc6');
      const seed=dice(42);for(let i=0;i<2150;i++){ctx.fillStyle=i%2?'#31141018':'#f1d7a11f';ctx.fillRect(seed()*w,seed()*h,seed()*1.5,1)}
    }),1.04),Math.PI/2);
    // A faded side-panel advertisement and condenser access door.
    const sidePrint=material('#ece0d7',.41,{map:texture(384,1024,(c,w,h)=>{
      const g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,'#991019');g.addColorStop(.42,'#c51d23');g.addColorStop(1,'#8d0f1a');
      c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle='#ede4cc';
      c.beginPath();c.moveTo(0,719);c.bezierCurveTo(90,515,240,791,384,479);c.bezierCurveTo(211,899,115,598,0,849);c.fill();
      centred(c,'ICE COLD',w/2,126,'italic 900 62px Arial','#f5ebd8',313);
      centred(c,'Coca-Cola',w/2,219,'italic 900 65px Georgia','#faf1df',327);
      centred(c,'TAKE ONE HOME',w/2,915,'bold 34px Arial','#f1dbbe',324);
      const seed=dice(27);for(let i=0;i<5000;i++){c.fillStyle=i%2?'#f8dfaa2b':'#100b0817';c.fillRect(w*seed(),h*seed(),seed()*1.6,seed()*2)}
    })});
    for(const d of [-1,1])sheet(cx,.979,cz+.367*d,.599,1.582,sidePrint,d>0?0:Math.PI);
    box(cx+.334,.13,cz,.012,.103,.682,enamel);
    box(cx+.342,.13,cz-.055,.008,.082,.527,gasket);
    for(let j=0;j<7;j++)box(cx+.347,.094+j*.012,cz-.055,.012,.004,.523,steel);
    for(const dz of [-.261,-.055,.148])box(cx+.345,.13,cz+dz,.004,.079,.006,enamel);
    box(cx+.344,.128,cz+.269,.006,.054,.087,gasket);
    const thermo=texture(224,114,(c,w,h)=>{
      c.fillStyle='#18221f';c.fillRect(0,0,w,h);centred(c,'37°F',110,57,'bold 70px monospace','#9fe8b1');
    });
    sheet(cx+.348,.129,cz+.269,.077,.045,lit(thermo,.9),Math.PI/2);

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
    for (const y of [0.22, 0.62]) {
      box(tx, y, tz, 0.84, 0.022, 0.4, rack);
      for (const dz of [-0.205, 0.205]) box(tx, y + 0.045, tz + dz, 0.84, 0.07, 0.01, steel);
      for (let i = 0; i < 24; i++) {
        if (random() > 0.9) continue;
        // Two deep, with the spines to both sides.
        const x = tx - 0.385 + i * 0.0335;
        for (const side of [-1, 1]) loose.add(x, y + 0.011 + loose.H / 2, tz + side * (0.066 + random() * 0.008), { turn: side * Math.PI / -2 });
      }
    }
    for (let i = 0; i < 6; i++) loose.add(tx - 0.2 + (i % 2) * 0.012, 0.971 + i * 0.0285, tz, { turn: 1.4 + random() * 0.4, flat: true });
    for (let i = 0; i < 3; i++) loose.add(tx + 0.16, 0.971 + i * 0.0285, tz + 0.02, { turn: 0.2 - i * 0.15, flat: true });
    box(tx, 0.945, tz, 0.84, 0.022, 0.4, rack);
    box(tx, 0.44, tz + 0.203, 0.44, 0.12, 0.014, navy);
    plaque('RETURNS', tx, 0.44, tz + 0.213, 0.42, 0.1, 0, true);

    const top = 1.184;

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

  // Build this set with the counter, including when no local scans exist.
  // All dimensions are relative to the laminate, not the optional models.
  function stationery({THREE:T,scene,own,texture}){
    const desk=new T.Group();
    desk.name='Counter stationery';desk.position.set(5.135,1.187,4.727);scene.add(desk);
    const mat=(color,roughness=.62,metalness=0,extra={})=>own(new T.MeshStandardMaterial({color,roughness,metalness,...extra}));
    const put=(parent,geo,m,x,y,z)=>{
      const p=new T.Mesh(own(geo),m);
      p.position.set(x,y,z);p.castShadow=p.receiveShadow=true;parent.add(p);return p;
    };
    const brass=mat('#c4a65e',.34,.69),steel=mat('#c3bcb3',.33,.68),ink=mat('#1a2542',.36);
    const paper=mat('#e5d6ad',.88),black=mat('#272722',.72);
    const grain=texture(512,256,(c,w,h)=>{
      c.fillStyle='#393a36';c.fillRect(0,0,w,h);
      c.lineWidth=2;c.strokeStyle='#1d1e1b';c.strokeRect(5,5,w-10,h-10);
      for(let j=0;j<19600;j++){
        c.fillStyle=j%3?'#e5d19d14':'#07090248';c.fillRect(j*57.3%w,j*j*1.537%h,1.7,1.2);
      }
    });
    put(desk,new T.BoxGeometry(.466,.004,.296),mat('#bab6af',.83,0,{map:grain,bumpMap:grain,bumpScale:.00023}),
      -.185,-.002,-.086).name='Writing mat';
    const contact=(parent,x,y,z,w,d,round=false)=>{
      const map=texture(256,256,(c,w,h)=>{
        c.fillStyle='#281907';c.shadowColor='#281907';
        for(const blur of [30,10,4]){
          c.shadowBlur=blur;c.beginPath();
          if(round)c.arc(w/2,h/2,69,0,2*Math.PI);
          else c.rect(29,29,198,198);
          c.fill();
        }
      });
      const p=put(parent,new T.PlaneGeometry(w,d),own(new T.MeshBasicMaterial({
        map,transparent:true,depthWrite:false,opacity:.60})),x,y,z);
      p.rotation.x=-Math.PI/2;p.castShadow=false;
      return p;
    };
    contact(desk,0,.00023,0,.135,.135,true);
    const enamel=texture(768,256,(c,w,h)=>{
      c.fillStyle='#152e52';c.fillRect(0,0,w,h);
      for(let i=0;i<10000;i++){
        c.fillStyle=i%2?'#fff4d112':'#110e1b22';c.fillRect(i*77.1%w,i*i*1.73%h,1.8,.94);
      }
      for(const y of [148,152,189]){c.fillStyle='#d5aa56';c.fillRect(0,y,w,1.6);}
    });
    const profile=[[0,0],[.033,0],[.035,.0005],[.037,.002],[.038,.005],[.039,.091],[.039,.094],[.038,.096],[.037,.096],[.036,.095],[.036,.093],[.035,.007],[.033,.005],[0,.005]];
    const shell=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64);
    const tones=[];
    for(let i=0;i<shell.attributes.position.count;i++){
      const j=i%profile.length,k=j===13?.10:j>=11?.17:j===10?.7:1;
      tones.push(k,k,k);
    }
    shell.setAttribute('color',new T.Float32BufferAttribute(tones,3));
    put(desk,shell,mat('#ffffff',.41,.16,{map:enamel,vertexColors:true,bumpMap:enamel,bumpScale:.00035}),0,0,0).name='Pencil cup';
    put(desk,new T.TorusGeometry(.03765,.00183,12,64),steel,0,.095,0).rotation.x=Math.PI/2;
    const wood=mat('#d0a16b',.84),rubber=mat('#cd7060',.9);
    const shaft=(group,from,to,r,m,r2=r,sides=20)=>
      put(group,new T.CylinderGeometry(r2,r,to-from,sides),m,0,(from+to)/2,0);
    // Put each point on the inner floor, then solve the slant for the
    // outer face of the barrel tangent to the inside of the rolled lip.
    for(const [name,angle,foot,length,color] of [
      ['No. 2 pencil',.44,.008,.179,'#e4a12c'],['HB pencil',2.63,.014,.16,'#315748'],['Ballpoint',4.46,.009,.151,'#dbb675']
    ]){
      const pen=new T.Group(),ball=name==='Ballpoint',r=ball?.0046:.004;
      pen.name=name;desk.add(pen);
      pen.position.set(foot*Math.cos(angle),.005,foot*Math.sin(angle));
      const tilt=Math.atan2(.03582-foot,.09)-Math.asin(r/Math.hypot(.03582-foot,.09));
      pen.rotation.set(0,-angle,-tilt,'YXZ');
      const paint=mat(color,.46);
      if(ball){
        shaft(pen,0,.016,0,steel,r);
        shaft(pen,.016,length-.044,r,paint);
        shaft(pen,length-.044,length-.003,.0055,ink,.005);
        shaft(pen,length-.003,length,.0045,steel,.004);
        put(pen,new T.BoxGeometry(.0024,.033,.0012),ink,0,length-.021,.0058);
      }else{
        shaft(pen,0,.0036,0,black,.001);
        shaft(pen,.0036,.016,.001,wood,r,6);
        const body=shaft(pen,.016,length-.02,r,paint,r,6);
        body.material.flatShading=true;body.rotation.y=Math.PI/2;
        shaft(pen,length-.02,length-.007,.00413,brass);
        for(const d of [.009,.011,.016,.018])shaft(pen,length-d,length-d+.00052,.00432,steel);
        shaft(pen,length-.007,length,.00382,rubber,.00357);
      }
    }
    const pad=new T.Group();desk.add(pad);pad.position.set(-.193,0,-.083);pad.rotation.y=.107;
    contact(pad,0,.0002,0,.254,.293).name='Writing pad contact';
    put(pad,new T.BoxGeometry(.198,.004,.228),black,0,.002,0);
    put(pad,new T.BoxGeometry(.178,.006,.206),paper,0,.007,.004);
    const rules=texture(512,608,(c,w,h)=>{
      c.fillStyle='#fff7dc';c.fillRect(0,0,w,h);
      c.fillStyle='#97acb6';for(let j=84;j<h;j+=25)c.fillRect(0,j,w,1);
      c.fillStyle='#db9c86';c.fillRect(62,0,1,h);
      c.fillStyle='#495269';c.font='italic 31px Georgia';c.fillText('Friday holds',78,72);
    });
    put(pad,new T.PlaneGeometry(.178,.206),mat('#c4bdaa',.88,0,{map:rules}),0,.0101,.004).rotation.x=-Math.PI/2;
    const loose=new T.Group();pad.add(loose);loose.position.set(.007,.0101+.0053,.025);
    loose.rotation.set(0,-.63,Math.PI/2,'YXZ');
    shaft(loose,-.069,-.054,.00045,steel,.0053);
    shaft(loose,-.054,.03,.0053,mat('#c69339',.43));shaft(loose,.03,.067,.0053,ink);
    put(loose,new T.BoxGeometry(.0016,.033,.003),brass,.0056,.048,0);
    const trace=new T.Group();trace.rotation.y=-.63;trace.position.set(.007,.01029,.025);pad.add(trace);
    contact(trace,0,0,0,.152,.015);
    return desk;
  }

  // Scanned furnishings (Poly Haven, CC0) that this PC may have. They arrive
  // after the room is open, and nothing is missing without them.
  const TOP = 1.184, HALF = Math.PI / 2;
  const SPOTS = [
    ['boombox', -7.4, 1.99, 4.1, HALF], ['wet', -1.75, 0.004, 6.45, 0.5], ['plant', -7.2, 0, 7.55, 0.4, 1.15], ['plant', 7.25, 0, 7.5, 2.2, 1.05], ['succulent', 3.2, TOP, 3.8, 0.6, 0.8],
    ['extinguisher', -7.63, 0.72, 7.75, HALF], ['alarm', -7.725, 1.5, 7.75, HALF, 1.15], ['camera', -7.55, 3.02, -5.76, 1.04], ['camera', 7.5, 2.95, 2.75, -2.3], ['clock', 7.71, 2.77, 3.4, -HALF, 1.5],
    ['stool', 5.75, 0, 2.95, 0.3], ['carton', 7.15, 0, 2.75, 0.12], ['carton', 7.2, 0.335, 2.78, -0.2, 0.92], ['crate', 6.6, 0, 2.62, 1.6], ['carton', -4.6, 0, -5.2, 0.2, 0.9],
    ['stapler', 4.72, TOP, 4.4, 0.5], ['notes', 4.62, TOP, 4.25, 0.3],
  ];
  async function dress({ THREE, scene, own }, ready, gone) {
    const group = await window.GosterStoreModels?.arrange(THREE, 'props-in', SPOTS, own);
    if (!group || gone()) return;
    // Optional scans have different origins. Measure the base in each
    // prop's own heading and add a contact only when that scan is here.
    const contact=scene.getObjectByName('Writing pad contact');
    for(const name of ['stapler','notes']){
      const holder=group.getObjectByName(name)?.parent;
      if(!holder||!contact)continue;
      const yaw=holder.rotation.y;
      holder.rotation.y=0;
      const bounds=new THREE.Box3().setFromObject(holder,true);
      holder.rotation.y=yaw;
      if(bounds.isEmpty())continue;
      const size=bounds.getSize(new THREE.Vector3()),centre=bounds.getCenter(new THREE.Vector3());
      centre.sub(holder.position);
      holder.position.y+=1.183-bounds.min.y;
      const shade=contact.clone();
      shade.name=name+' contact';shade.scale.set(size.x*1.19/.254,size.z*1.22/.293,1);
      shade.position.set(centre.x,1.1832-holder.position.y,centre.z);
      holder.add(shade);
    }
    await ready(group);
    if (!gone()) scene.add(group);
  }

  window.GosterStoreProps = Object.freeze({ build, display, dress, stationery,
    // Floor space that nobody can walk through.
    blocks: [[-7.75, -7.0, 3.72, 4.48], [3.28, 3.96, 7.02, 7.95], [-4.85, -3.03, -5.45, -4.88], [-1.95, -1.55, 6.27, 6.63], [-7.75, -6.85, 7.2, 8.05], [6.9, 7.75, 7.15, 8.05]] });
})();
