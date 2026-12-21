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

  // Paint ambient occlusion into the same UVs as the maple laminate, so
  // each stationary object stays grounded even on the phone shadow map.
  function checkoutSurface(ctx,w,h,base){
    base(ctx,w,h);
    let seed=417;
    const random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
    ctx.save();
    ctx.scale(w/3.94,h/1.29);
    ctx.translate(-2.95,-3.605);
    ctx.fillStyle='#32271731';ctx.fillRect(2.95,3.605,3.94,1.29);
    // The finish is rubbed across the grain where the staff slide tapes.
    const edge=ctx.createLinearGradient(0,3.605,0,4.895);
    for(const [t,color] of [[0,'#26140485'],[.011,'#ffe9aa34'],[.18,'#54260f0d'],[.8,'#eddab313'],[.99,'#ffe0a932'],[1,'#201101ba']])edge.addColorStop(t,color);
    ctx.fillStyle=edge;ctx.fillRect(2.95,3.605,3.94,1.29);
    for(let n=0;n<6200;n++){
      const x=2.95+random()*3.94,z=3.605+random()*1.29;
      ctx.strokeStyle=n%3?'#411d0e26':'#ffe7bb3b';ctx.lineWidth=.0006+random()*.0013;
      ctx.beginPath();ctx.moveTo(x,z);
      ctx.lineTo(x+.004+random()**4*.112,z+(random()-.5)*(n%23?.002:.088));ctx.stroke();
    }
    for(const [x,z] of [[3.285,4.676],[4.185,4.327],[4.256,3.965]]){
      for(let i=0;i<38;i++){
        ctx.beginPath();ctx.arc(x,z,.034+random()*.004,random()*4,4+random()*2.28);
        ctx.strokeStyle=i%3?'#461e0810':'#ffecbd0f';ctx.lineWidth=.0008;ctx.stroke();
      }
    }
    function contact(x,z,width,depth,angle=0){
      ctx.save();ctx.translate(x,z);ctx.rotate(-angle);
      for(let i=10;i>0;i--){
        const spread=.0011*i**1.54;
        ctx.fillStyle=i<4?'#1e100b38':'#29110b12';
        ctx.beginPath();ctx.roundRect(-width/2-spread,-depth/2-spread,width+2*spread,depth+2*spread,spread+.004);ctx.fill();
      }
      ctx.restore();
    }
    const tilt=Math.atan2(-1.25,-1.23);
    contact(5.45,4.27,.531,.427,tilt);
    contact(5.45+.3526*Math.sin(tilt),4.27+.3526*Math.cos(tilt),.483,.145,tilt);
    contact(3.49,4.18,.228,.239,-1.05);
    contact(3.565,4.591,.17,.216,-1.265);
    contact(3.537,4.758,.004,.126,-1.28);
    contact(4.3,4.68,.633,.171);
    contact(5.98,4.12,.188,.19,-.25);contact(6.62,4.15,.169,.183,.3);
    contact(6.27,4.32,.388,.285);contact(4.95,4.641,.461,.291);
    contact(5.72,4.76,.654,.089);contact(5.28,4.78,.145,.055,-.12);
    ctx.restore();
  }

  // One small vertex-colour batch per machine for seams, switches and
  // vents. All moulded details follow the pitch of their parent.
  function inlays(T,own,group){
    const vertices=[],normals=[],colors=[],indices=[];
    const primitive=new T.BoxGeometry(),matrix=new T.Matrix4(),normal=new T.Matrix3();
    const point=new T.Vector3(),color=new T.Color(),turn=new T.Euler();
    function part(tint,x,y,z,w,h,d,rx=0,ry=0,rz=0){
      turn.set(rx,ry,rz);matrix.makeRotationFromEuler(turn);matrix.scale(point.set(w,h,d));matrix.setPosition(x,y,z);
      normal.getNormalMatrix(matrix);color.set(tint);
      const first=vertices.length/3;
      for(let i=0;i<primitive.attributes.position.count;i++){
        point.fromBufferAttribute(primitive.attributes.position,i).applyMatrix4(matrix);vertices.push(point.x,point.y,point.z);
        point.fromBufferAttribute(primitive.attributes.normal,i).applyNormalMatrix(normal);normals.push(point.x,point.y,point.z);
        colors.push(color.r,color.g,color.b);
      }
      for(const id of primitive.index.array)indices.push(id+first);
    }
    function finish(){
      primitive.dispose();
      const geo=own(new T.BufferGeometry());
      for(const [name,values] of [['position',vertices],['normal',normals],['color',colors]])geo.setAttribute(name,new T.Float32BufferAttribute(values,3));
      geo.setIndex(indices);
      const mesh=new T.Mesh(geo,own(new T.MeshStandardMaterial({vertexColors:true,roughness:.58,metalness:.068})));
      group.add(mesh);
    }
    return {part,finish};
  }

  function inventory(ctx,w,h,title,id){
    ctx.fillStyle='#dbd2b4';ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#393837';ctx.fillRect(0,0,w,h*.3);
    ctx.fillStyle='#efe7d3';ctx.font='900 '+Math.round(h*.2)+'px Arial';
    ctx.fillText(title,w*.04,h*.226,w*.9);
    ctx.fillStyle='#232428';
    for(let i=0;i<92;i++){
      ctx.fillRect(w*(.046+i*.0098),h*.365,w*(i%5===1?.008:i%3===1?.0025:.005),h*.34);
    }
    ctx.font='bold '+Math.round(h*.182)+'px monospace';ctx.fillText(id,w*.045,h*.92,w*.9);
  }

  // The beige computer at the checkout: a moulded monitor with a curved tube,
  // its swivel foot, the case under it and a keyboard with lettered keys.
  function computer({ THREE, scene, own, texture, aged, screen, x, y, z, turn }) {
    const group = new THREE.Group();
    group.position.set(x, y, z); group.rotation.y = turn;
    const shell = aged('#ccc2a6', 0.62, {}, { fine: 0.05, broad: 0.22, scuff: 0.12, scale: 5 }), dark = aged('#b3a98d', 0.66, {}, { fine: 0.05, broad: 0.2, scuff: 0.12, scale: 5 }), inside = own(new THREE.MeshStandardMaterial({ color: '#161817', roughness: 0.5 }));
    const put = (geometry, mat, px = 0, py = 0, pz = 0, rx = 0) => { const mesh = new THREE.Mesh(own(geometry), mat); mesh.position.set(px, py, pz); mesh.rotation.x = rx; mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); return mesh; };
    const bevel = (depth, size = 0.008) => ({ depth, bevelEnabled: true, bevelThickness: size, bevelSize: size, bevelSegments: 3, curveSegments: 6 });
    const slab = (w,h,d,r,mat,px,py,pz,rx) => {
      const b=Math.min(.006,h*.23,d*.23,w*.23);
      return put(new THREE.ExtrudeGeometry(plate(THREE,w-2*b,h-2*b,Math.min(r,(Math.min(h,w)-2*b)*.48)),bevel(d-2*b,b)).translate(0,0,-d/2+b),mat,px,py,pz,rx);
    };
    // Case, with a drive slot, a button and a lamp.
    slab(0.62, 0.11, 0.5, 0.012, shell, 0, 0.056, 0).receiveShadow=false;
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
    hang(put(new THREE.ExtrudeGeometry(plate(THREE, 0.6, 0.48, 0.03, [0.476, 0.356, 0.028]), bevel(0.12, 0.012)).translate(0, 0, 0.1), shell)).receiveShadow=false;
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
    // Narrow intake slots break up the moulded rear shell. Match their
    // depth to the four-sided taper so the vents never float off its side.
    const trim=inlays(THREE,own,tube),casing=inlays(THREE,own,group);
    const graphite='#39372e',shade='#675e4d',edging='#c7bca0';
    for(let i=0;i<10;i++){
      const z=.042-i*.022;
      trim.part(shade,0,.2268+(z-.1)*.258,z,.261,.0027,.008,-.252);
      trim.part(graphite,0,.2277+(z-.1)*.258,z,.253,.0022,.004,-.252);
    }
    for(const side of [-1,1]){
      for(let j=0;j<12;j++){
        const z=.054-j*.021;
        trim.part(shade,side*(.2951+(z-.1)*.335),.023,z,.004,.143,.006,0,side*.324);
        trim.part(graphite,side*(.2967+(z-.1)*.335),.022,z,.003,.137,.003,0,side*.324);
      }
      for(const y of [-.108,.108])trim.part(shade,.151*side,y,-.241,.009,.009,.003);
      for(let i=0;i<15;i++)casing.part(shade,side*.3102,.063,.071-i*.018,.002,.041,.006);
      casing.part(shade,side*.3101,.054,.194,.001,.088,.002);
      casing.part('#262621',side*.212,.002,-.13,.082,.004,.055);
    }
    for(let i=0;i<11;i++)trim.part(shade,-.077,.081-i*.016,-.241,.129,.006,.003);
    trim.part('#b5aa92',.082,.015,-.241,.133,.126,.006);
    trim.part('#25261f',-.081,-.098,-.242,.082,.023,.009);
    trim.part('#383532',.019,-.202,.232,.138,.021,.003);
    for(let j=0;j<4;j++)trim.part(j===3?'#bbae91':'#a99f87',-.027+j*.031,-.202,.235,.022,.013,.006);
    for(let j=0;j<4;j++)trim.part(graphite,-.027+j*.031,-.202,.239,.008,.0012,.001);
    trim.part(graphite,.066,-.202,.239,.0012,.008,.001);
    casing.part(shade,0,.028,.2504,.598,.001,.001);
    casing.part('#918875',.169,.064,.2508,.192,.06,.002);
    casing.part(edging,.169,.064,.252,.19,.057,.002);
    casing.part('#656350',.223,.046,.254,.026,.006,.003);
    casing.part('#4a4a3d',-.137,.063,.251,.072,.044,.002);
    for(let i=0;i<10;i++)casing.part(graphite,-.067+.009*i,.062,.251,.003,.04,.002);
    casing.part(shade,-.054,.076,-.251,.386,.035,.003);
    casing.part('#424037',.176,.064,-.251,.137,.079,.004);
    for(let i=0;i<6;i++)casing.part('#151513',.176,.037+i*.011,-.253,.114,.004,.004);
    trim.finish();casing.finish();
    const label=(w,h,draw)=>own(new THREE.MeshStandardMaterial({map:texture(w,h,draw),roughness:.67}));
    const serial=label(384,176,(c,w,h)=>inventory(c,w,h,'CEDAR VIDEO  /  CRT 17','S/N  CR-0911-97   120 V'));
    const service=hang(put(new THREE.PlaneGeometry(.104,.049),serial,.081,.021,-.245));
    service.rotation.y=Math.PI;service.castShadow=false;
    const unit=label(320,140,(c,w,h)=>inventory(c,w,h,'STORE EQUIPMENT','UNIT  02    •    486 DX'));
    put(new THREE.PlaneGeometry(.068,.037),unit,-.137,.063,.2525).castShadow=false;
    const wire=(group_,pts,thick,mat)=>{
      const curve=new THREE.CatmullRomCurve3(pts.map(v=>new THREE.Vector3(...v)));
      const strand=new THREE.Mesh(own(new THREE.TubeGeometry(curve,25,thick,6)),mat);
      group_.add(strand);
    };
    wire(group,[[-.081,.298,-.24],[-.08,.272,-.283],[-.099,.174,-.282],[-.062,.142,-.292],[-.045,.078,-.281],[-.045,.078,-.251]],.006,inside);
    wire(group,[[-.16,.029,.328],[-.204,.017,.302],[-.281,.012,.312],[-.341,.009,.231],[-.347,.009,-.19],[-.292,.014,-.281],[-.15,.073,-.25]],.0037,dark);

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
    const slab = (group, w, h, d, r, mat, x, y, z, rx) => { const edge = Math.min(0.005, h * 0.25, d * 0.25, w * .25); return put(group, new THREE.ExtrudeGeometry(plate(THREE, w - edge * 2, h - edge * 2, Math.min(r, h * 0.45 - edge * 0.9)), { depth: d - edge * 2, bevelEnabled: true, bevelThickness: edge, bevelSize: edge, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -d / 2 + edge), mat, x, y, z, rx); };

    const printer = at(3.49,1.183,4.18,-1.05);
    printer.name='Counter receipt printer';
    const plastic=aged('#a8a186',.64,{}, {fine:.055,broad:.095,scuff:.052,scale:8});
    slab(printer,.229,.022,.237,.009,ink,0,.014,0);
    slab(printer,.24,.074,.25,.014,beige,0,.057,0);
    slab(printer,.238,.004,.246,.002,ink,0,.093,0);
    slab(printer,.24,.019,.25,.007,plastic,0,.103,0);
    slab(printer,.202,.045,.149,.015,beige,0,.13,-.035);
    slab(printer,.155,.007,.021,.002,ink,0,.113,.061);
    const detail=inlays(THREE,own,printer);
    for(let j=0;j<14;j++)for(const side of [-1,1])detail.part('#544d3e',side*.1202,.063,-.099+j*.009,.002,.027,.0036);
    for(const x of [-.089,.089])for(const z of [-.097,.097])detail.part('#241d1a',x,.003,z,.025,.006,.024);
    detail.part('#c7c2b4',0,.117,.071,.149,.003,.002);
    detail.part('#2d2c28',0,.119,.061,.091,.006,.009);
    for(let i=0;i<37;i++)detail.part('#aaa392',-.07+i*.0039,.118,.072,.0019,.0016,.0027,0,0,.65);
    detail.part('#4d4a40',.088,.113,.085,.032,.001,.059);
    detail.part('#9e947f',.088,.116,.099,.023,.005,.017);
    for(const side of [-1,1])detail.part('#716a55',side*.079,.1528,-.034,.002,.001,.121);
    detail.part('#9a8c77',0,.1526,-.074,.145,.001,.003);
    detail.finish();
    slab(printer,.012,.003,.005,.001,red,.088,.116,.068);
    const ident=texture(512,124,(ctx,w,h)=>inventory(ctx,w,h,'GOSTBUSTERS   •   VIDEO CLUB','R-232   RENTAL    NO.  09'));
    put(printer,new THREE.PlaneGeometry(.097,.027),own(new THREE.MeshStandardMaterial({map:ident,roughness:.51})),-.041,.059,.1258).castShadow=false;
    const receipt=texture(320,768,(ctx,w,h)=>{
      ctx.fillStyle='#e9dfc4';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#333533';ctx.textAlign='center';
      ctx.font='900 34px Arial';ctx.fillText('GOSTBUSTERS',w/2,63);
      ctx.font='bold 17px monospace';ctx.fillText('CEDAR RIVER  /  VIDEO CLUB',w/2,90);
      ctx.font='bold 18px monospace';
      ['10/31/99      11:58 PM','-----------------------','RENTAL #0911    REG 02','2 NEW RELEASE      5.98','1 POPCORN          1.99','1 RED VINES        1.50','-----------------------','TOTAL              9.47','CASH              10.00','CHANGE             0.53','','DUE FRIDAY BEFORE NOON','BE KIND. REWIND.'].forEach((line,i)=>ctx.fillText(line,w/2,132+i*31));
      for(let j=0;j<86;j++)ctx.fillRect(38+j*2.8,542,j%3===1?2:.9,69);
      ctx.fillText('0 0 9 1 1   1 0 3 1',w/2,643);
      ctx.fillStyle='#80663525';for(let j=0;j<h;j+=4)ctx.fillRect(0,j,w,1);
      ctx.fillStyle='#a4412745';ctx.fillRect(3,0,5,h);
    });
    const strip=new THREE.PlaneGeometry(.081,.185,16,28),sp=strip.getAttribute('position');
    for(let i=0;i<sp.count;i++){
      const t=(sp.getY(i)+.0925)/.185, bend=t*1.31,x=sp.getX(i)/.041;
      sp.setY(i,Math.sin(bend)*.14+(t>.999&&i%2?.0008:0));
      sp.setZ(i,-(1-Math.cos(bend))*.115+x*x*.003*t);
    }
    strip.computeVertexNormals();
    put(printer,strip,own(new THREE.MeshStandardMaterial({map:receipt,color:0xb2b2af,roughness:.9,side:THREE.DoubleSide})),0,.117,.061);

    // A paper application rests under the spring clip. The two PVC cards
    // have the thickness of real cards, with the smaller copy number on top.
    const board=at(3.565,1.183,4.591,-1.265);
    board.name='Membership application';
    const steel=own(new THREE.MeshStandardMaterial({color:'#aca99d',roughness:.35,metalness:.68}));
    slab(board,.177,.008,.226,.003,aged('#59452e',.62,{}, {fine:.08,broad:.1,scuff:.05,scale:6}),0,.004,0);
    const form=texture(512,672,(ctx,w,h)=>{
      ctx.fillStyle='#eee3c4';ctx.fillRect(0,0,w,h);
      ctx.fillStyle='#143a66';ctx.fillRect(19,59,474,69);
      ctx.fillStyle='#ffcd40';ctx.textAlign='center';ctx.font='italic 900 38px Arial';ctx.fillText('GOSTBUSTERS VIDEO',256,106);
      ctx.fillStyle='#123550';ctx.font='900 27px Arial';ctx.fillText('NEW MEMBER APPLICATION',256,169);
      ctx.textAlign='left';ctx.font='bold 17px Arial';
      ['NAME','ADDRESS','CITY  /  ZIP','HOME PHONE','MEMBER SIGNATURE'].forEach((s,i)=>{
        ctx.fillText(s,33,211+i*72);ctx.fillRect(33,251+i*72,446,2);
      });
      ctx.font='bold 15px monospace';ctx.fillText('PLEASE SHOW PHOTO ID AT THE COUNTER',33,574);
      ctx.fillStyle='#a32720';ctx.fillRect(29,601,451,3);
      ctx.font='bold 19px monospace';ctx.fillText('CEDAR RIVER    /    CLUB NO. 0911',33,637);
    });
    const stack=own(new THREE.MeshStandardMaterial({color:'#e2d6b7',roughness:.9}));
    slab(board,.158,.003,.207,.001,stack,0,.0095,.002);
    put(board,new THREE.PlaneGeometry(.158,.207),own(new THREE.MeshStandardMaterial({map:form,color:0xaaa9a4,roughness:.88})),0,.0113,.002,-Math.PI/2);
    slab(board,.084,.004,.019,.001,steel,0,.014,-.093);
    slab(board,.073,.005,.006,.001,ink,0,.016,-.085);
    for(const side of [-1,1])put(board,new THREE.CylinderGeometry(.003,.003,.002,12),ink,side*.035,.016,-.094);
    for(let j=0;j<2;j++){
      const graphic=texture(420,264,(ctx,w,h)=>{
        ctx.fillStyle=j?'#103572':'#d39a26';ctx.fillRect(0,0,w,h);
        ctx.strokeStyle='#f9c94b';ctx.lineWidth=4;ctx.strokeRect(10,10,w-20,h-20);
        ctx.fillStyle='#ffcc38';ctx.font='italic 900 43px Arial';ctx.textAlign='center';ctx.fillText('GOSTBUSTERS',210,67);
        ctx.fillStyle='#fff6d8';ctx.font='bold 22px Arial';ctx.fillText('VIDEO CLUB     •     MEMBER',210,102);
        ctx.fillRect(30,123,360,77);ctx.fillStyle='#151a19';
        for(let n=0;n<90;n++)ctx.fillRect(43+n*3.7,131,n%3===2?1.3:2.9,60);
        ctx.fillStyle='#fff5d7';ctx.font='bold 24px monospace';ctx.fillText('0911  1031  199'+(8+j),210,235);
      });
      const plastic=at(3.406+.016*j,1.183+.0012*j,4.609+.018*j,-1.344+.22*j);
      const skin=own(new THREE.MeshStandardMaterial({map:graphic,color:0xb9b9b6,roughness:.38}));
      slab(plastic,.086,.001,.054,.0002,stack,0,.0005,0);
      put(plastic,new THREE.PlaneGeometry(.086,.054),skin,0,.00109,0,-Math.PI/2);
    }
    const pen=at(3.537,1.188,4.758,-1.28);
    put(pen,new THREE.CylinderGeometry(.0046,.0046,.112,16),ink,0,0,0,Math.PI/2);
    put(pen,new THREE.CylinderGeometry(.001,.0046,.017,14),steel,0,0,.0645,Math.PI/2);
    put(pen,new THREE.CylinderGeometry(.0054,.0054,.032,16),plastic,0,0,-.048,Math.PI/2);
    slab(pen,.0035,.0015,.032,.0005,steel,0,.0055,-.044);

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
    const tent = at(5.28, 1.183, 4.78, -0.12), paper = own(new THREE.MeshStandardMaterial({ map: card, roughness: 0.8, side: THREE.DoubleSide }));
    tent.name='Rewind tent card';
    const half=.085/2;
    for(const s of [1,-1]){
      const side=put(tent,new THREE.PlaneGeometry(.15,half*2),paper,0,half*Math.cos(.36),s*half*Math.sin(.36));
      side.rotation.set(-.36*s,s<0?Math.PI:0,0);
    }
  }

  window.GosterStoreCases = Object.freeze({ pile, computer, desk, cover, checkoutSurface, TITLES });
})();
