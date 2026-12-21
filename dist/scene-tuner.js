/* A portable studio monitor. The tube is a curved mesh with a stationary
   phosphor raster. The film transfer rolls only while the selector moves. */
import * as T from './vendor/three.module.js';

const lime = '#ccff62';
const tau = Math.PI * 2;

function print(w, h, draw) {
  const paper = document.createElement('canvas');
  paper.width = w;
  paper.height = h;
  draw(paper.getContext('2d'), w, h);
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function mesh(parent, geometry, material, x, y, z) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function panel(parent, map, w, h, x, y, z) {
  return mesh(parent, new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
  }), x, y, z);
}

// Collapse the box subdivisions into quarter-round fillets along each edge.
function housing(parent, material, w, h, d, r, x, y, z) {
  const box = new T.BoxGeometry(w, h, d, 5, 5, 5);
  const {position, normal} = box.attributes;
  const half = new T.Vector3(w / 2, h / 2, d / 2);
  const p = new T.Vector3();
  const n = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i).divide(half);
    n.set(...p.toArray().map(v => Math.sign(v) * Math.max(0, Math.abs(v) - .21))).normalize();
    p.set(Math.sign(p.x)*(half.x-r), Math.sign(p.y)*(half.y-r), Math.sign(p.z)*(half.z-r));
    p.addScaledVector(n, r);
    position.setXYZ(i, p.x, p.y, p.z);
    normal.setXYZ(i, n.x, n.y, n.z);
  }
  return mesh(parent, box, material, x, y, z);
}

function brushed(c, w, h) {
  const g = c.createLinearGradient(0, 0, w, h * .25);
  for (const [pos, color] of [[0,'#aba99d'],[.27,'#eeefe5'],[.72,'#928f82'],[1,'#d5d3c7']])
    g.addColorStop(pos, color);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < h; i++) {
    c.fillStyle = Math.sin(i*4.13) > 0 ? '#fff6ea17' : '#111a1f17';
    c.fillRect((i * 79 % w) - w / 2, i, w, 1);
  }
}

function grille(c, w, h) {
  c.fillStyle = '#191a18';
  c.fillRect(0, 0, w, h);
  for (let x = 6; x < w; x += 12) {
    for (let y = 6; y < h; y += 12) {
      c.fillStyle = '#44453f';
      c.fillRect(x-4, y-3, 8, 9);
      c.fillStyle = '#030405';
      c.fillRect(x-4, y-4, 8, 8);
    }
  }
}

function labels(c, w, h) {
  c.fillStyle = '#171814';
  c.font = '900 58px Arial, sans-serif';
  c.fillText('GOSTER', 9, 70, 218);
  c.font = 'bold 22px "Courier New", monospace';
  c.fillText('STUDIO MONITOR', 12, 103);
  c.textAlign = 'right';
  c.fillText('AV–14', w-8, 59);
  for (let i = 0; i < 27; i++) c.fillRect(w-104+i*3.6, 74, i%3+1, 24);
}

function dialPlate(c, w, h) {
  c.fillStyle = '#bfc3b9';
  c.textAlign = 'center';
  c.font = 'bold 23px "Courier New", monospace';
  c.fillText('CHANNEL', w/2, 38);
  for (const [center, title] of [[338,'SELECT +'],[671,'SELECT −']]) {
    c.fillText(title, w/2, center + 144);
    c.save();
    c.translate(w/2, center);
    c.rotate(-2.35);
    for (let i = 0; i < 33; i++) {
      c.fillStyle = i % 8 === 0 ? lime : '#e7e9dc';
      c.fillRect(-2, -117, 4, i % 4 === 0 ? 19 : 9);
      c.rotate(4.7/32);
    }
    c.restore();
  }
}

function channel(c, number) {
  c.fillStyle = '#12150d';
  c.fillRect(0, 0, 256, 124);
  const code = String(number).padStart(2, '0');
  c.fillStyle = lime;
  c.shadowColor = '#adff1a';
  c.shadowBlur = 20;
  c.font = 'bold 112px "Courier New", monospace';
  c.textAlign = 'center';
  c.fillText(code, 128, 99);
  c.fillRect(221, 86, 10, 10);
  c.shadowBlur = 0;
  c.fillStyle = '#10160f48';
  for (let y = 2; y < 124; y+=4) c.fillRect(0, y, 256, 1);
}

function knob(parent, y, materials) {
  const dial = new T.Group();
  dial.position.set(2.05, y, .26);
  parent.add(dial);
  // Fluted grip, turned aluminum rim and an inset pointer.
  const grip = new T.CylinderGeometry(.317, .334, .26, 96);
  const p = grip.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const angle = Math.atan2(p.getX(i), p.getZ(i));
    if (Math.round(angle*96/tau) % 2) {
      p.setX(i, p.getX(i)*.945);
      p.setZ(i, p.getZ(i)*.945);
    }
  }
  grip.computeVertexNormals();
  mesh(dial, grip, materials.rubber, 0, 0, .14).rotation.x = Math.PI/2;
  mesh(dial, new T.CylinderGeometry(.237, .282, .04, 56), materials.silver, 0, 0, .29).rotation.x = Math.PI/2;
  mesh(dial, new T.CylinderGeometry(.217, .217, .02, 56), materials.graphite, 0, 0, .313).rotation.x = Math.PI/2;
  mesh(dial, new T.BoxGeometry(.037, .18, .016), materials.on, 0, .19, .325);
  return dial;
}

const picture = `
  varying vec2 uv0;
  uniform sampler2D poster;
  uniform vec2 gaze;
  uniform float change, phase;

  float grain(vec2 p) { return fract(52.982 * fract(dot(p, vec2(.06711, .005838)))); }

  void main() {
    vec2 q = uv0 * 2. - 1.;
    vec2 d = max(abs(q) - vec2(.79,.75), 0.) * vec2(1.2, 1.);
    float edge = length(d) - .245;
    if (edge > 0.) discard;
    float r2 = dot(q, q);
    vec2 uv = q * (.49 + .018 * r2) + .5;
    // Coherent horizontal sync error and brief RGB offsets when changing channel.
    float line = floor(uv.y * 120.);
    float tear = exp(-abs(uv.y - phase)*48.);
    float shift = change * (tear * .13 + .014 * (grain(vec2(line, floor(phase*19.))) - .5));
    uv.x += shift;
    uv.y += change * .035 * sin(phase*12.);
    vec2 p = vec2((uv.x-.5)*1.84 + .5, uv.y);
    float split = .0016 + change * .018;
    vec3 signal = texture2D(poster, p).rgb;
    signal.r = texture2D(poster, p + vec2(split,0.)).r;
    signal.b = texture2D(poster, p - vec2(split,0.)).b;
    // Preserve the complete poster and fill the wider tube with diffused spill.
    float margin = smoothstep(.49, .508, abs(p.x-.5));
    if (margin > 0.) {
      vec2 b = vec2(uv.x, .22 + uv.y*.56);
      vec3 spill = texture2D(poster,b, 4.).rgb;
      signal = mix(signal, spill*.18 + vec3(.006,.019,.018), margin);
    }
    float raster = uv0.y * 107.;
    float lines = 1. - smoothstep(.48, 1.1, fwidth(raster));
    signal *= 1.06 + .155 * cos(raster * 6.283185) * lines;
    signal += vec3(grain(floor(uv0*vec2(480.,320.)) + floor(phase*28.))) * (.009 + .23*change*change);
    signal *= 1. - .23*r2;
    // Window reflected in the glass. Its sweep follows the eye rather than the raster.
    vec2 glass = q + gaze * vec2(.17,-.15);
    float beam = glass.x - .42*glass.y + .81 + .15*r2;
    float strip = smoothstep(.0,.04,beam) * (1.-smoothstep(.38,.41,beam));
    signal += vec3(.57,.84,.91) * strip * .115 * smoothstep(-.46,1.,glass.y);
    signal += vec3(.31,.48,.53) * pow(max(0., uv0.y), 8.) * .29;
    signal *= 1. - .73*smoothstep(-.074, -.001, edge);
    gl_FragColor = vec4(signal, 1.);
    #include <colorspace_fragment>
  }`;

function tube(parent, map) {
  const surface = new T.PlaneGeometry(4, 3.16, 46, 36);
  const p = surface.attributes.position;
  for (let i = 0; i < p.count; i++) {
    p.setZ(i, .25 - .042*p.getX(i)**2 - .045*p.getY(i)**2);
  }
  const uniforms = {
    poster: {value: map}, gaze: {value: new T.Vector2()},
    change: {value: 0}, phase: {value: 0},
  };
  const material = new T.ShaderMaterial({
    uniforms, fragmentShader: picture,
    vertexShader: `
      varying vec2 uv0;
      void main(){
        uv0 = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
  });
  return mesh(parent, surface, material, -.64, .28, .397);
}

function shadow() {
  const map = print(256, 256, c => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, '#000');
    g.addColorStop(.5, '#000b');
    g.addColorStop(1, '#0000');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
  return new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
  }));
}

export function createScene({scene, items}) {
  const cabinet = new T.Group();
  const floor = shadow();
  const key = new T.DirectionalLight(0xfffaf0, 2.28);
  const rim = new T.DirectionalLight(0xcfff89, 3.46);
  key.position.set(-2, 5, 4);
  rim.position.set(4, 3, -5);
  scene.add(cabinet, floor, key, rim, new T.HemisphereLight(0xe3f8ff, 0xaca691, 1.27));
  const rubber = new T.MeshPhongMaterial({color: 0x101314, specular: 0x353530, shininess: 24});
  const graphite = new T.MeshPhongMaterial({color: 0x383937, specular: 0x999990, shininess: 28});
  const silver = new T.MeshPhongMaterial({color: 0xc3bfb3, specular: 0xf4f3df, shininess: 45});
  const on = new T.MeshBasicMaterial({color: lime});
  const satin = new T.MeshPhongMaterial({map: print(768, 768, brushed), specular: 0x686b60, shininess: 20});

  // Deep two-part casing, carry handle, feet and ventilation.
  const box = (material, ...args) => housing(cabinet, material, ...args);
  box(graphite, 5.82, 4.12, 2.75, .17, 0, 0, -1.51);
  box(rubber, 5.88, 4.18, .2, .07, 0, 0, -.24);
  box(satin, 5.94, 4.22, .34, .081, 0, 0, -.03);
  for (const side of [-1, 1]) {
    box(rubber, .78, .18, .9, .055, 2.16*side, -2.16, -.61);
    box(silver, .25, .38, .32, .053, side*1.14, 2.17, -1.1);
  }
  box(rubber, 2.57, .22, .39, .09, 0, 2.39, -1.1);
  const ventilation = print(460, 280, (c, w, h) => {
    for (let i = 0; i < 18; i++) {
      c.fillStyle = '#738068';
      c.fillRect(i*25, 3, 16, h-5);
      c.fillStyle = '#0b0c0c';
      c.fillRect(i*25, 1, 15, h-7);
    }
  });
  for (const y of [1.08, -1.13]) {
    panel(cabinet, ventilation, 1.68, .92, 2.916, y, -1.52).rotation.y = Math.PI/2;
  }
  panel(cabinet, ventilation, 1.06, 1.54, -2.04, 2.065, -1.56).rotation.x = -Math.PI/2;
  panel(cabinet, ventilation, 1.06, 1.54, 2.04, 2.065, -1.56).rotation.x = -Math.PI/2;

  // Aluminum fascia with a recessed graphite escutcheon around the tube.
  box(graphite, 4.35, 3.49, .21, .09, -.64, .28, .222);
  box(rubber, 4.14, 3.30, .15, .07, -.64, .28, .278);
  const glass = tube(cabinet, items[0].map);
  const {poster, gaze, change, phase} = glass.material.uniforms;
  panel(cabinet, print(768, 128, labels), 4.18, .61, -.64, -1.76, .145);

  // Channel strip and controls. The dial needles and the recessed presets
  // indicate the same channel as the four accessible buttons on the page.
  box(rubber, 1.22, 3.93, .13, .06, 2.22, 0, .193);
  const plate = new T.Group();
  plate.position.x = .17;
  cabinet.add(plate);
  panel(plate, print(320, 880, dialPlate), 1.11, 3.01, 2.05, .435, .262);
  const readout = print(256, 124, c => channel(c, 1));
  box(graphite, .88, .46, .079, .024, 2.22, 1.53, .277);
  panel(cabinet, readout, .81, .391, 2.22, 1.53, .317);
  const a = knob(plate, .783, {rubber, silver, graphite, on});
  const b = knob(plate, -.36, {rubber, silver, graphite, on});
  panel(cabinet, print(240, 216, grille), 1.03, .92, 2.22, -1.407, .261);
  const switches = items.map(({index}) => {
    const x = -.79 + index*.48;
    box(rubber, .455, .39, .077, .036, x, -1.77, .165);
    const button = new T.Group();
    button.userData.pick = index;
    button.position.set(x, -1.77, .25);
    cabinet.add(button);
    const cap = housing(button, graphite, .41, .33, .14, .045, 0, 0, 0);
    const number = print(112, 92, c => {
      c.font = 'bold 62px "Courier New", monospace';
      c.textAlign = 'center';
      c.fillStyle = '#fff';
      c.fillText(index+1, 56, 63);
    });
    const digit = panel(button, number, .372, .302, 0, 0, .071);
    return {button, cap, digit};
  });

  let previous = 0;
  return function pose({aspect, x, y, cursor, active, hover, reduced}) {
    if (reduced) x = y = 0;
    const count = items.length;
    const selected = ((Math.round(cursor) % count) + count) % count;
    const size = Math.min(1.03, aspect / 1.22);
    cabinet.scale.setScalar(size);
    cabinet.rotation.set(.165 - .065*y, -.493 + .115*x, -.008 + .012*x);
    cabinet.position.set(-.39*size, .06, 0);
    floor.scale.set(8.27*size, 1.09*size, 1);
    floor.position.set(.07, -2.75*size, -1.8);
    key.position.set(-2 + x*2, 5 - y, 4);
    glass.userData.pick = active;
    a.userData.pick = (active+1) % count;
    b.userData.pick = (active+count-1) % count;
    a.rotation.z = 1.57 - cursor * tau/count;
    b.rotation.z = -1.57 + cursor * tau/count;
    poster.value = items[selected].map;
    gaze.value.set(x, y);
    phase.value = reduced ? 0 : cursor - Math.floor(cursor);
    change.value = Math.sin(phase.value * Math.PI) ** 4;
    if (previous !== selected) {
      channel(readout.image.getContext('2d'), selected + 1);
      readout.needsUpdate = true;
      previous = selected;
    }
    switches.forEach(({button, cap, digit}, i) => {
      button.position.z = i === selected ? .234 : .282;
      cap.material = i === selected ? on : i === hover && !reduced ? silver : graphite;
      digit.material.color.set(i === selected || cap.material === silver ? 0x151812 : 0xe2e5de);
    });
  };
}
