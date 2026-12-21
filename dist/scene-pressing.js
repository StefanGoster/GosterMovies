/* A display pressing. The artwork stays in its jacket as a moving reflection
   reveals the next print. The label rotates with the disc, the light does not. */
import * as T from './vendor/three.module.js';

const turn = 2 * Math.PI;

function print(width, height) {
  const paper = document.createElement('canvas');
  paper.width = width;
  paper.height = height;
  const map = new T.CanvasTexture(paper);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function label(map, item) {
  const c = map.image.getContext('2d');
  c.clearRect(0, 0, 1024, 1024);
  c.save();
  c.translate(512, 512);
  const ring = (radius, width, color) => {
    c.beginPath();
    c.arc(0, 0, radius, 0, turn);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const ink = '#16181a';
  ring(144, 38, '#ff5523');
  ring(123, 3, ink);
  ring(173, 2, ink);
  ring(473, 2, ink);
  ring(480, 1, ink);
  // Screen-printed registration marks around the hub and a pressed matrix code.
  c.fillStyle = ink;
  for (let i = 0; i < 96; i++) {
    c.fillRect(-1, 128, 2, i % 8 === 0 ? 23 : 9);
    c.rotate(turn / 96);
  }
  c.save();
  c.rotate(.35);
  for (let i = 0; i < 110; i++) {
    c.fillRect(90, 0, i % 2 ? 18 : 23, 1 + i * 37 % 3);
    c.rotate(-.036);
  }
  c.restore();
  const arc = (text, radius, start, step) => {
    c.save();
    c.rotate(start);
    for (const char of text) {
      c.fillText(char, 0, -radius);
      c.rotate(step);
    }
    c.restore();
  };
  const code = String(item.index + 1).padStart(2, '0');
  c.textAlign = 'center';
  c.font = 'bold 23px "Courier New", monospace';
  arc('G O S T E R   /   M O V I E S   +   N° ' + code, 439, -.45, .043);
  c.font = 'bold 19px "Courier New", monospace';
  arc(item.title.toUpperCase().slice(0, 42) + '   /   ' + item.year, 181, .78, .076);
  c.font = '900 75px Arial, sans-serif';
  c.fillText('GM', 310, 12);
  c.fillRect(260, 25, 100, 5);
  c.font = 'bold 25px "Courier New", monospace';
  c.fillText('DISC  ' + code, 310, 57);
  c.restore();
  map.needsUpdate = true;
}

function binding(map, item) {
  const c = map.image.getContext('2d');
  c.save();
  c.translate(60, 600);
  c.rotate(Math.PI / 2);
  c.fillStyle = '#1a1b1c';
  c.fillRect(-600, -60, 1200, 120);
  c.fillStyle = '#ff5320';
  c.fillRect(-600, -60, 175, 120);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#121212';
  c.font = '900 66px Arial, sans-serif';
  c.fillText('GM', -512, 2);
  c.fillStyle = '#fff7e9';
  c.font = 'bold 54px Arial, sans-serif';
  c.fillText(item.title.toUpperCase(), 0, 3, 748);
  c.font = 'bold 43px "Courier New", monospace';
  c.fillText(item.year, 493, 2, 141);
  c.restore();
  map.needsUpdate = true;
}

const vertexShader = `
  varying vec2 coord;
  void main() {
    coord = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

// The diffraction fans are evaluated in the stationary frame of the light.
// The narrow circular tracks fade to silver below one pixel per groove.
const silver = `
  varying vec2 coord;
  uniform sampler2D lettering;
  uniform float angle;
  uniform vec2 light;
  void main() {
    vec2 point = coord * 2. - 1.;
    float r = length(point);
    float phi = atan(point.y, point.x) + angle;
    float a = phi + light.x * .47 + light.y * .28 + r * .075;
    float fan = sin(a * 2. - .75);
    float glow = pow(max(0., fan), 3.);
    float studio = .51 + .28 * cos(a * 3. - .4) + .14 * sin(a * 5. + 1.6) + .09 * cos(r * 8.);
    vec3 rgb = vec3(.92,.95,1.) * studio;
    rgb += vec3(.39, .38, .36) * pow(abs(cos(a+.42)), 65.);
    rgb += vec3(.53, .54, .59) * pow(abs(sin(a-.28)), 240.);
    vec3 rainbow = .5 + .5 * cos(a*10. + r*2.9 + vec3(.8, 2.9, 5.));
    rgb = mix(rgb, .065 + rainbow * 1.08, .86 * glow);
    rgb += vec3(.14, .09, .04) * pow(max(0., -fan), 2.);
    float tracks = sin(437. * r) * .029 + cos(r * 744.) * .017;
    rgb *= 1. + tracks * (1. - smoothstep(.005, .018, fwidth(r)));
    if (r < .335 || r > .952) rgb = vec3(studio * .67 + .10);
    if (r < .229) rgb = vec3(.65 + .3 * studio);
    if (r < .161 || r > .984) rgb = vec3(.18 * studio);
    if (abs(r - .225) < .006 || abs(r - .324) < .003 || abs(r - .971) < .004) rgb *= .38;
    if (abs(r - .185) < .004 || abs(r - .981) < .003) rgb += .65;
    vec4 stamp = texture2D(lettering, coord);
    rgb = mix(rgb, stamp.rgb, stamp.a);
    // Falloff from the edge of the sleeve in front of the pressing.
    float x = r * cos(phi);
    rgb *= .32 + .68 * smoothstep(-.5, .19, x);
    gl_FragColor = vec4(rgb, 1.);
    #include <colorspace_fragment>
  }`;

const laminate = `
  varying vec2 coord;
  uniform sampler2D front, nextPrint;
  uniform float blend;
  uniform vec2 light;
  void main() {
    vec2 uv = coord;
    float cut = uv.x + blend - 1.;
    vec3 rgb = mix(texture2D(front, vec2(uv.x + blend, uv.y)).rgb,
                   texture2D(nextPrint, vec2(cut, uv.y)).rgb, smoothstep(-.002, .002, cut));
    float stripe = uv.x - .31*uv.y - .19 + light.x*.53 - light.y*.19;
    float beam = .103 * exp(-stripe*stripe*39.) + .25 * exp(-cut*cut*420.) * sin(blend*3.14159);
    float fold = .026 * exp(-abs(uv.x-.019)*220.);
    rgb += vec3(.86, .94, 1.) * (beam + fold + .009*uv.y);
    rgb *= .72 + .28 * smoothstep(0., .023, uv.x);
    gl_FragColor = vec4(rgb, 1.);
    #include <colorspace_fragment>
  }`;

function jacketBody(width, height) {
  const edge = .05, x = width/2-edge, y = height/2-edge;
  const path = new T.Shape();
  path.moveTo(-x, -y);
  path.lineTo(x, -y);
  path.lineTo(x, y);
  path.lineTo(-x, y);
  path.closePath();
  const geometry = new T.ExtrudeGeometry(path, {
    depth: .33, bevelSize: edge, bevelThickness: edge, bevelSegments: 5,
  });
  geometry.center();
  return new T.Mesh(geometry, new T.MeshPhongMaterial({
    color: 0x23242a, shininess: 35, specular: 0xacaeaf,
  }));
}

function ground() {
  const map = print(256, 256);
  const c = map.image.getContext('2d');
  const gradient = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  gradient.addColorStop(0, '#24180eff');
  gradient.addColorStop(.39, '#3220149c');
  gradient.addColorStop(1, '#4f3e2200');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 256, 256);
  return new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({
    map, transparent: true, depthWrite: false,
  }));
}

export function createScene({ scene, items }) {
  const assembly = new T.Group();
  const jacket = new T.Group();
  const disc = new T.Group();
  assembly.add(jacket, disc);
  const key = new T.DirectionalLight(0xfff7e9, 2.3);
  key.position.set(-4, 5, 3);
  scene.add(assembly, key, new T.HemisphereLight(0xffffff, 0xdbc6af, 1.63));
  const light = { value: new T.Vector2() };
  const front = new T.ShaderMaterial({
    uniforms: {
      front: { value: items[0].map }, nextPrint: { value: items[0].map },
      blend: { value: 0 }, light,
    },
    vertexShader, fragmentShader: laminate,
  });
  const face = new T.Mesh(new T.PlaneGeometry(2.98, 4.47), front);
  face.position.z = .217;
  const spine = print(120, 1200);
  const edge = new T.Mesh(new T.PlaneGeometry(.335, 4.47), new T.MeshBasicMaterial({ map: spine }));
  edge.position.x = -1.547;
  edge.rotation.y = -Math.PI/2;
  jacket.add(jacketBody(3.09, 4.58), face, edge);
  const lettering = print(1024, 1024);
  const optical = new T.ShaderMaterial({
    uniforms: { lettering: {value: lettering}, angle: {value: 0}, light },
    vertexShader, fragmentShader: silver,
  });
  // RingGeometry uses the outer radius for UV normalization, leaving a true bore.
  const radius = 2.06, hole = radius * .124;
  const rim = new T.MeshPhongMaterial({ color: 0xb4bac2, shininess: 50, specular: 0xffffff });
  disc.add(
    new T.Mesh(new T.RingGeometry(hole, radius, 160), optical),
    new T.Mesh(new T.TorusGeometry(radius, .022, 8, 160), rim),
    new T.Mesh(new T.TorusGeometry(hole, .018, 8, 72), rim),
  );
  const shadow = ground();
  const contact = shadow.clone();
  contact.material = shadow.material.clone();
  scene.add(shadow, contact);

  let stamped;
  return function pose({ aspect, x, y, cursor, active, reduced }) {
    const count = items.length;
    const fraction = cursor - Math.floor(cursor);
    const index = ((Math.floor(cursor) % count) + count) % count;
    const next = (index + 1) % count;
    const now = fraction < .5 ? index : next;
    if (now !== stamped) {
      binding(spine, items[now]);
      label(lettering, items[now]);
      stamped = now;
    }
    const slide = reduced ? 0 : Math.sin(fraction * Math.PI) ** 2;
    const scale = Math.min(1, aspect / 1.24);
    if (reduced) x = y = 0;
    light.value.set(x, y);
    key.position.x = -4 + 2*x;
    assembly.scale.setScalar(scale);
    assembly.position.y = .07;
    jacket.userData.pick = active;
    jacket.position.set(-1.11 + .06*x, .045*slide, .085*slide);
    jacket.rotation.set(-.055 - .065*y, .45 + .12*x + .14*slide, .055 + .018*x - .055*slide);
    front.uniforms.front.value = items[index].map;
    front.uniforms.nextPrint.value = items[next].map;
    front.uniforms.blend.value = fraction;
    disc.userData.pick = (active + 1) % count;
    // Behind the back right corner of the jacket at its maximum tilt.
    disc.position.set(1.23 - .58*slide + .09*x, .03 - .07*y, -1.32);
    disc.rotation.set(-.035-.045*y, -.14+.07*x, turn*cursor-.11+.21*x+.1*y);
    optical.uniforms.angle.value = disc.rotation.z;
    // Keep the two elliptical shadows on the floor when the objects lift.
    shadow.position.set(0, -2.55*scale, -1.1);
    shadow.scale.set(7.7*scale, .83*scale, 1);
    shadow.material.opacity = .23 - .08*slide;
    contact.position.set(-1.4*scale, -2.5*scale, -.91);
    contact.scale.set(4.6*scale, .34*scale, 1);
    contact.material.opacity = .46 - .19*slide;
  };
}
