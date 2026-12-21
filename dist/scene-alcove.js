// Alcove. Keep the lettering on the case itself as it clears the shelf.
import * as T from './vendor/three.module.js';
import { spinePrint } from './parallax-art.js';

function texture(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.anisotropy = 4;
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

function tile(c, w, h) {
  c.fillStyle = '#102a28';
  c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 128) for (let x = 0; x < w; x += 128) {
    const seed = Math.sin(x * 2.34 + y * 7.63);
    const range = c.createLinearGradient(x, y, x, y + 128);
    range.addColorStop(0, '#96b395');
    range.addColorStop(.03, '#286861');
    range.addColorStop(.5, '#1c5959');
    range.addColorStop(.96, '#205251');
    range.addColorStop(1, '#092931');
    c.fillStyle = range;
    c.beginPath();
    c.roundRect(x + 1, y + 1, 126, 126, 6);
    c.fill();
    c.fillStyle = 'rgba(3,35,33,' + (.17 + seed * .15) + ')';
    c.fill();
    c.strokeStyle = '#fff9c60d';
    c.lineWidth = 2;
    c.strokeRect(x + 4, y + 4, 120, 120);
  }
}

// Silk-cut walnut. Grain follows the long edge of the slab and turns
// over the bullnose at the front. Both planes use the same print.
function walnut(c, w, h) {
  c.fillStyle = '#89401c';
  c.fillRect(0, 0, w, h);
  let seed = 367;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 2100; ++i) {
    c.strokeStyle = rand() > .5 ? '#ffe6aa19' : '#230c021f';
    c.lineWidth = rand() * 1.65;
    const x = rand() * (w + 900) - 900;
    const y = rand() * h;
    c.beginPath();
    for (let j = x; j < x + 900; j += 36) {
      c.lineTo(j, y + 7 * Math.sin(.0037 * j + y * .076) + Math.cos(.021 * j + y * .15));
    }
    c.stroke();
  }
}

function trim(c, w, h) {
  c.fillStyle = '#3a2419';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = c.fillStyle = '#f1ca84';
  c.lineWidth = 3;
  c.strokeRect(6, 6, w - 12, h - 12);
  c.font = 'bold 54px Georgia, serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('G O S T E R    /    C I N E M A', w / 2, h * .52, w * .8);
  for (const x of [39, w - 39]) {
    c.beginPath();
    c.arc(x, h / 2, 12, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = '#603f24';
    c.fillRect(x - 8, h / 2 - 2, 16, 4);
    c.fillStyle = '#f1ca84';
  }
}

// Folded leaf blades and three continuous trailing stems, in one draw.
function vine() {
  const positions = [], colors = [], indices = [];
  const put = (x, y, z, color, shade) => {
    positions.push(x, y, z);
    colors.push(color.r * shade, color.g * shade, color.b * shade);
  };
  for (let j = 0; j < 3; ++j) {
    const stem = new T.Color(0x7d9844);
    const steps = [11, 8, 13][j];
    const offset = positions.length / 3;
    for (let i = 0; i <= steps; i++) {
      const x = j * .49 + .12 * Math.cos(i * .87 + j);
      const y = 3.9 - .244 * i;
      const z = -.14 - .21 * j + Math.sin(i * .56) * .08;
      put(x, y, z, stem, .6);
      put(x + .023, y, z, stem, 1);
      const k = offset + i * 2;
      if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    for (let i = 1; i <= steps; ++i) {
      const k = offset + i * 2;
      const [x, y, z] = positions.slice(k * 3, k * 3 + 3);
      const a = .65 + .57 * Math.cos(i * 4.6 + j * 1.7);
      const s = (i % 2 ? 1 : -1) * (.45 + .1 * Math.sin(i * 1.8 + j));
      const blade = new T.Color().setHSL(.27 + .04 * Math.sin(i), .55, .33 + .083 * Math.cos(i * 3.8 + j), T.SRGBColorSpace);
      const first = positions.length / 3;
      for (let r = 0; r <= 8; r++) {
        const l = r / 8;
        const breadth = (.39 + .16 * Math.sin(i)) * Math.sqrt(Math.sin(l * Math.PI)) * (1 - l);
        for (const side of [-1, 0, 1]) {
          const dx = l * Math.sin(a) + side * breadth * Math.cos(a);
          const dy = l * Math.cos(a) - side * breadth * Math.sin(a);
          put(x + dx * s, y - dy * Math.abs(s), z + .14 * Math.sin(l * 2) - Math.abs(side) * breadth * .22, blade, side ? 1 + side * .6 : 1.4);
        }
        const p = first + r * 3;
        if (r) for (const n of [p, p + 1]) indices.push(n - 3, n - 2, n, n - 2, n + 1, n);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function createScene({ scene, camera, items }) {
  scene.background = new T.Color(0x0c2526);
  const mesh = (parent, geometry, material, x, y, z) => {
    const part = new T.Mesh(geometry, material);
    part.position.set(x, y, z);
    parent.add(part);
    return part;
  };
  const sheet = new T.PlaneGeometry();
  function plane(parent, w, h, mat, x, y, z) {
    const panel = mesh(parent, sheet, mat, x, y, z);
    panel.scale.set(w, h, 1);
    return panel;
  }
  const brass = new T.MeshPhongMaterial({color: 0xbd8241, specular: 0xffce80, shininess: 35});
  const dark = new T.MeshPhongMaterial({color: 0x261f1c, specular: 0x6d5140, shininess: 28});
  const halo = texture(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, '#fff');
    g.addColorStop(.35, '#ffffffad');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const shadow = opacity => new T.MeshBasicMaterial({map:halo,color:0x0b0906,transparent:true,depthWrite:false,opacity});
  const wall = texture(1024, 512, tile);
  wall.wrapS = wall.wrapT = T.RepeatWrapping;
  wall.repeat.set(2.5, 2.5);
  plane(scene, 20, 10, new T.MeshPhongMaterial({map:wall, specular:0x215057, shininess:26}), 0, 0, -2.2);
  scene.add(new T.HemisphereLight(0xe8fff8, 0xffc489, 1.05));
  const rim = new T.DirectionalLight(0x94edfc, 1.67);
  rim.position.set(5, 2, 1);
  scene.add(rim);
  const key = new T.DirectionalLight(0xfff4e9, 1.49);
  key.position.set(-2, 5, 6);
  scene.add(key);

  const wood = new T.MeshPhongMaterial({map:texture(1536, 384, walnut), specular:0x654324, shininess:24});
  const base = -1.69;
  plane(scene, 20, 3.58, wood, 0, base, -.5).rotation.x = -Math.PI / 2;
  plane(scene, 20, .31, wood, 0, base - .155, 1.29);
  mesh(scene, new T.CylinderGeometry(.046, .046, 20, 12), wood, 0, base - .046, 1.29).rotation.z = Math.PI / 2;
  plane(scene, 20, .023, brass, 0, base - .262, 1.294);
  plane(scene, 20, .11, dark, 0, base - .365, 1.26);
  plane(scene, 1.8, .225, new T.MeshBasicMaterial({map:texture(1024, 128, trim)}), 0, base - .136, 1.342);
  const edgeShade = new T.MeshBasicMaterial({
    map:texture(8, 128, c => {
      const falloff = c.createLinearGradient(0, 0, 0, 128);
      falloff.addColorStop(0, '#05030000');
      falloff.addColorStop(.5, '#05030022');
      falloff.addColorStop(1, '#050300db');
      c.fillStyle = falloff;
      c.fillRect(0,0,8,128);
    }), transparent:true, depthWrite:false, side:T.DoubleSide
  });
  plane(scene, 20, 3.2, edgeShade, 0, base + 1.6, -2.19);
  plane(scene, 20, 3.42, edgeShade, 0, base + .004, -.51).rotation.x = Math.PI / 2;
  plane(scene, 20, 4.5, edgeShade, 0, base - 2.25, -2.19).rotation.z = Math.PI;
  const support = new T.BoxGeometry(.14, .13, 3.5);
  const brace = new T.BoxGeometry(.12, .1, 3.6);
  const brackets = [-1,1].map(() => {
    const mount = new T.Group();
    scene.add(mount);
    mesh(mount, support, brass, 0, base - .411, -.48);
    mesh(mount, brace, brass, 0, base - 1.35, -.6).rotation.x = -.56;
    return mount;
  });

  const lamp = new T.Group();
  scene.add(lamp);
  const lathe = (profile, mat) => mesh(lamp, new T.LatheGeometry(profile.map(([r,h]) => new T.Vector2(r,h)), 48), mat, 0, 0, 0);
  const enamel = new T.MeshPhongMaterial({color:0xc34917,specular:0xffc896,shininess:38,side:T.DoubleSide});
  lathe([[.05,.72],[.15,.7],[.22,.62],[.25,.5],[.45,.35],[.68,.17],[.76,.09],[.78,.022],[.77,0]], enamel);
  lathe([[.03,2],[.03,.82],[.10,.81],[.10,.69],[.16,.68]], dark);
  lathe([[.17,.7],[.17,.65],[.18,.64]], brass);
  lathe([[.765,.066],[.79,.046],[.79,-.005],[.754,-.02],[.749,.015]], brass);
  const light = new T.MeshBasicMaterial({color:0xffecc2,side:T.DoubleSide});
  lathe([[.755,.014],[.75,-.017],[.49,-.095],[.16,-.131],[0,-.139]], light);
  const pool = new T.PointLight(0xffb658, 19, 7, 1.75);
  pool.position.y = -.26;
  lamp.add(pool);
  plane(lamp, 2.9, 1.23, new T.MeshBasicMaterial({
    color:0xffb258,map:halo,blending:T.AdditiveBlending,opacity:.46,transparent:true,depthWrite:false
  }), 0, -.09, .82);
  const leaves = mesh(scene, vine(), new T.MeshPhongMaterial({
    vertexColors:true, side:T.DoubleSide, specular:0x355224, shininess:25
  }), 0, 0, 0);

  const shell = new T.BoxGeometry(2.055, 3.06, .335, 5, 5, 5);
  const {position, normal} = shell.attributes;
  const p = new T.Vector3(), half = new T.Vector3(1.0275, 1.53, .1675);
  const n = new T.Vector3(), inset = half.clone().subScalar(.038);
  for (let i = 0; i < position.count; ++i) {
    p.fromBufferAttribute(position, i).divide(half);
    n.set(Math.sign(p.x), Math.sign(p.y), Math.sign(p.z));
    p.sub(n).multiplyScalar(1.25).add(n).normalize();
    // A five-segment grid has two middle rows at +/- 0.2. They share
    // the planar region. The outer vertices wrap around the corners.
    n.multiply(inset);
    n.addScaledVector(p, .038);
    position.setXYZ(i, n.x, n.y, n.z);
    normal.setXYZ(i, p.x, p.y, p.z);
  }
  const sleeve = new T.MeshPhongMaterial({color:0x272524, specular:0xe8d4ab, shininess:24});
  // Long highlights on the laminate travel opposite the viewer.
  const reflection = texture(256, 256, (c, w, h) => {
    const wash = c.createLinearGradient(0, h, w, h * .63);
    for (const [offset, alpha] of [[0,0],[.26,0],[.38,.13],[.39,.44],[.42,.18],[.56,.23],[.68,.56],[.69,.24],[.79,0],[1,0]])
      wash.addColorStop(offset, 'rgba(255,250,222,' + alpha + ')');
    c.fillStyle = wash;
    c.fillRect(0, 0, w, h);
  });
  reflection.wrapS = T.RepeatWrapping;
  reflection.repeat.x = .8;
  const film = new T.MeshBasicMaterial({
    map:reflection, transparent:true, blending:T.AdditiveBlending, depthWrite:false, opacity:.143
  });
  const cast = shadow(.96);
  const ambient = shadow(.62);
  const photos = items.map(({title, year, map}, i) => {
    const book = new T.Group();
    book.userData.pick = i;
    scene.add(book);
    mesh(book, shell, sleeve, 0, 0, 0);
    const gloss = new T.MeshPhongMaterial({map, specular:0x4e4a46, shininess:33});
    plane(book, 1.986, 2.99, gloss, 0, 0, .169);
    plane(book, 1.986, 2.99, film, 0, 0, .171);
    const spine = new T.CanvasTexture(spinePrint(title, year, i));
    spine.anisotropy = 4;
    spine.colorSpace = T.SRGBColorSpace;
    plane(book, .277, 2.98, new T.MeshPhongMaterial({map:spine, specular:0x4c4841}), -1.029, 0, 0).rotation.y = -Math.PI / 2;
    const contact = plane(scene, 2.96, 1.19, cast, 0, base + .006, 0);
    contact.rotation.x = -Math.PI / 2;
    const shade = plane(scene, 3.9, 5.2, ambient, 0, -.39, -2.18);
    return {book, contact, shade, gloss};
  });
  const count = photos.length;
  return function pose({aspect, x, y, cursor, hover, reduced}) {
    const width = 6 * aspect;
    const unit = T.MathUtils.clamp(width / 9.6, .47, 1);
    const travel = reduced ? 0 : 1;
    camera.position.set(.83 * x * travel, .19 + .44 * y * travel, 9);
    camera.lookAt(0, 0, 0);
    key.position.x = -2 + 3 * x * travel;
    lamp.position.set(-width * .314, 2.15, .55);
    lamp.scale.setScalar(.77);
    leaves.position.x = width * .387;
    brackets[0].position.x = -width * .342;
    brackets[1].position.x = width * .342;
    reflection.offset.x = travel * (.42 * x + .18 * y) + .075;

    // The selected case comes forward between its neighbours, while
    // the entire row keeps the same centre of mass as the user scrubs.
    let left = 0;
    for (let i = 0; i < count; ++i) {
      const item = photos[i];
      const d = Math.abs(T.MathUtils.euclideanModulo(i - cursor + count / 2, count) - count / 2);
      const weight = 1 - T.MathUtils.smoothstep(d, 0, 1);
      const focus = hover === i && !reduced ? 1 : 0;
      const scale = unit * (.91 + .165 * weight);
      const angle = .5 - .32 * weight + .065 * x * travel;
      const span = scale * (2.055 * Math.cos(angle) + .335 * Math.sin(angle));
      const z = -.46 + weight * 1.25 + focus * .08;
      item.book.scale.setScalar(scale);
      item.book.rotation.set(-.032 + weight * y * .045 * travel, angle, 0);
      item.book.position.set(left + span / 2, base + scale * 1.53 + weight * .175 + focus * .07, z);
      item.gloss.emissive.setScalar(.025 * focus);
      left += span + .11;
    }
    for (const {book, contact, shade} of photos) {
      book.position.x -= (left - .11) / 2;
      const {x: bx, z: bz} = book.position;
      contact.position.set(bx, base + .006, bz);
      contact.rotation.z = -book.rotation.y;
      contact.scale.set(2.94 * book.scale.x, 1.24 * book.scale.x, 1);
      shade.position.x = bx + .48;
    }
  };
}
