// Orbit. A dim planetary limb, a moving near orbit and four enamel-edged cases.
import * as T from './vendor/three.module.js';
import { spinePrint } from './parallax-art.js';

const tau = 2 * Math.PI;
const clamp = T.MathUtils.clamp;

// The distant sky is one opaque pass. Distances in the shader are expressed
// in frame heights so the moon stays round as the viewport changes.
function firmament(scene) {
  const gaze = new T.Vector2();
  const uniforms = { gaze: { value: gaze }, aspect: { value: 1 }, compact: { value: 0 } };
  const sky = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, .9999, 1.);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float aspect, compact;
      uniform vec2 gaze;
      float hash(vec2 p) {
        vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
        a += dot(a, a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float noise(vec2 p) {
        vec2 u = fract(p), i = floor(p);
        u = u*u*(3.-2.*u);
        return mix(mix(hash(i), hash(i+vec2(1,0)),u.x),
                   mix(hash(i+vec2(0,1)), hash(i+1.),u.x),u.y);
      }
      float clouds(vec2 p) {
        mat2 m = mat2(1.88,1.21,-1.21,1.88);
        return .48*noise(p)+.27*noise(m*p)+.16*noise(m*m*p)+.09*noise(m*m*m*p);
      }
      float stars(vec2 p, float pitch) {
        vec2 cell = floor(p*pitch);
        vec2 q = fract(p*pitch) - .22 - .56*vec2(hash(cell),hash(cell+12.));
        float d = length(q)/pitch;
        float r = hash(cell+1.84);
        return smoothstep(.70,1.,r)*exp(-d*d*230000.);
      }
      void main() {
        vec3 black = vec3(.016,.027,.067);
        vec2 uv = vUv + gaze*vec2(.008,.012);
        vec2 p = (uv-.5)*vec2(aspect,1.);
        float u = uv.x-.5;
        float h = p.y-.055+1.47*u*u;
        float light = exp(-abs(h)*6.5);
        float fog = clouds(vec2(p.x*1.5, p.y*3.+1.5*u*u));
        vec3 sky = black+vec3(.05,.105,.22)*fog*fog;
        sky += vec3(.07,.225,.53)*light*(.55+fog);
        sky += vec3(.54,.73,1.)*(stars(p,17.)+stars(p+gaze*.017,37.)*.53);

        // The far side of a rocky satellite catches the light of the dawn.
        vec2 q = p - vec2(-.385*aspect,.14+compact*.14) + gaze*.009;
        float radius = mix(.156,.081,compact);
        float moon = length(q)-radius;
        vec3 normal = vec3(q/radius,sqrt(max(.0,1.-dot(q,q)/(radius*radius))));
        float albedo = clouds(q*36.)*.63+clouds(q*137.)*.37;
        float day = max(0.,dot(normal,normalize(vec3(.88,-.51,-.49))));
        vec3 rock = vec3(.012,.022,.055)+vec3(.55,.77,1.)*day*(.45+albedo);
        sky = mix(rock,sky,smoothstep(-.0015,.0015,moon));
        sky += vec3(.21,.45,1.)*exp(-abs(moon)*90.)*(.12+day);

        // Foreshorten the cloud bands beneath the atmospheric line.
        float ocean = clouds(vec2(p.x*7.,sqrt(max(0.,-h))*26.));
        float land = noise(vec2(p.x*95.,h*385.));
        vec3 surface = black + vec3(.028,.098,.25)*(ocean*ocean+land*.15)*exp(-abs(h)*5.);
        surface += vec3(.07,.32,.85)*light*light*(.11+ocean*ocean);
        surface += vec3(.84,.73,.58)*smoothstep(.68,.86,ocean)*smoothstep(.78,.96,land)*light;
        vec3 color = mix(surface,sky,smoothstep(-.001,.001,h));
        color += vec3(.11,.4,.85)*exp(-abs(h)*45.)*(.5+fog);
        color += vec3(.62,.95,1.)*exp(-abs(h)*315.);
        vec2 sun = vec2((u-.095)*aspect,h);
        color += vec3(.5,.8,1.)*exp(-length(sun)*8.);
        color += vec3(.92,1.,1.)*exp(-length(sun*vec2(4.,125.)));
        color += (hash(gl_FragCoord.xy)-.5)*.017;
        color = mix(black,color,smoothstep(.0,.135,min(vUv.y,1.-vUv.y)));
        gl_FragColor = vec4(color,1.);
      }
    `,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.raycast = () => {};
  scene.add(sky);
  return (aspect, x, y, compact) => {
    gaze.set(x, y);
    uniforms.aspect.value = aspect;
    uniforms.compact.value = compact;
  };
}

// A pair of real inclined orbital tracks, each with its own satellite.
function path(scene, index) {
  const ring = new T.Group();
  const points = Array.from({ length: 192 }, (_, i) => {
    const a = tau*i/192;
    return new T.Vector3(Math.cos(a), Math.sin(a), Math.sin(a));
  });
  const line = new T.LineLoop(new T.BufferGeometry().setFromPoints(points),
    new T.LineBasicMaterial({ color: 0x93dbff, transparent: true, opacity: index ? .18 : .38 }));
  line.raycast = () => {};
  const beacon = new T.Mesh(new T.SphereGeometry(.044, 12, 10), new T.MeshBasicMaterial({color: 0xeeffff}));
  const aura = new T.Sprite(new T.SpriteMaterial({ transparent: true, depthWrite: false,
    blending: T.AdditiveBlending, map: glow(), color: 0x4dbaff }));
  aura.scale.setScalar(.8);
  beacon.add(aura);
  ring.add(line, beacon);
  scene.add(ring);
  ring.scale.setScalar(22/9);
  return (aspect, x, y, cursor, n) => {
    const rx = 2.79 * aspect, ry = index ? 1.84 : 2.27;
    const a = (index ? 1.03 : 3.79) + cursor*tau/Math.max(n,1);
    line.scale.set(rx,ry,-.67);
    beacon.position.set(rx*Math.cos(a),ry*Math.sin(a),-.67*Math.sin(a));
    ring.position.set(.25*x, .25+.14*y, -13);
    ring.rotation.z = ((index ? -.72 : .53)+.14*y)/aspect;
  };
}

function glow() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#fff');
  gradient.addColorStop(.15,'#fffa');
  gradient.addColorStop(.43,'#fff3');
  gradient.addColorStop(1,'#fff0');
  ctx.fillStyle = gradient;
  ctx.fillRect(0,0,128,128);
  return new T.CanvasTexture(c);
}

// The bevels pick up the two opposing rim lights. A transparent enamel
// layer adds a softbox reflection without baking the light into the artwork.
function sleeve(scene, {map, title, year, index}, geometry) {
  const group = new T.Group();
  group.userData.pick = index;
  scene.add(group);
  const binding = new T.MeshPhongMaterial({
    color: 0x263a57, specular: 0xb5e4ff, shininess: 18, emissive: 0x101627,
  });
  const book = new T.Mesh(geometry, binding);
  group.add(book);
  const side = new T.CanvasTexture(spinePrint(title, year, index));
  side.colorSpace = T.SRGBColorSpace;
  side.anisotropy = 4;
  for (const sign of [-1,1]) {
    const spine = new T.Mesh(new T.PlaneGeometry(.18,2.98),new T.MeshBasicMaterial({map: side}));
    spine.rotation.y = sign*Math.PI/2;
    spine.position.x = sign*1.031;
    group.add(spine);
  }
  const print = new T.Mesh(new T.PlaneGeometry(2,3), new T.MeshBasicMaterial({map}));
  print.position.z = .127;
  group.add(print);
  const sheen = new T.Mesh(new T.PlaneGeometry(2,3), new T.ShaderMaterial({
    uniforms: { offset: { value: 0 } },
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main(){
        vUv = uv;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float offset;
      void main(){
        float a = vUv.x - .46*vUv.y - offset;
        float highlight = .12*exp(-a*a*19.) + .085*exp(-abs(a-.08)*55.);
        vec2 q = min(vUv,1.-vUv)*vec2(2.,3.);
        float edge = min(q.x,q.y);
        gl_FragColor = vec4(.74,.90,1.,highlight+.39*exp(-edge*148.));
      }`,
  }));
  sheen.position.z = .129;
  group.add(sheen);
  return { group, print: print.material, binding, offset: sheen.material.uniforms.offset };
}

// Arrange the far stop off axis to keep the fourth title visible behind
// the nearest two. The return leg sweeps across behind the other sleeves.
function orbitStops(n, compact) {
  const flank = .414 + .086*compact;
  const left = [-flank, .22, -3.93], right = [flank, .08, -3.93];
  const front = [0, .045, 0];
  if (n === 4) return [front,right,[.782+compact*.044,.44,-8],left];
  if (n === 3) return [front,right,left];
  if (n === 2) return [front,right];
  return [front];
}

export function createScene({scene,items}) {
  const sky = firmament(scene);
  const tracks = [path(scene,0),path(scene,1)];
  const key = new T.DirectionalLight(0xe8fcff, 3);
  const rim = new T.DirectionalLight(0x5d93ff, 5);
  rim.position.set(-3,4,-1);
  scene.add(key,rim,new T.AmbientLight(0x7599cf,1.3));

  const outline = new T.Shape();
  outline.moveTo(-1,-1.5);
  outline.lineTo(1,-1.5); outline.lineTo(1,1.5); outline.lineTo(-1,1.5); outline.closePath();
  const geometry = new T.ExtrudeGeometry(outline, {
    depth:.19, bevelThickness:.03, bevelSize:.03, bevelSegments:3,
  }).translate(0,0,-.095);
  const sleeves = items.map(item => sleeve(scene, item, geometry));
  const n = sleeves.length;
  return function pose({aspect,x,y,cursor,active,hover,reduced}) {
    if (reduced) { cursor=active; x=y=0; }
    const compact = clamp((3.15-aspect)/1.76,0,1);
    const stops = orbitStops(n,compact);
    sky(aspect,x,y,compact);
    key.position.set(4+x*7,4+y*4,4);
    tracks.forEach(update => update(aspect,x,y,cursor,n));
    sleeves.forEach(({group,print,binding,offset},i) => {
      const slot = T.MathUtils.euclideanModulo(i-cursor,n);
      const first = Math.floor(slot);
      const t = slot-first, sweep = Math.sin(Math.PI*t);
      const from = stops[first], to = stops[(first+1)%n];
      const back = first === n-2;
      const z = T.MathUtils.lerp(from[2],to[2],t) - (back ? 3*sweep : 0);
      const d = 1-z/9;
      const front = Math.max(0,1+z/3.93);
      const fx = T.MathUtils.lerp(from[0],to[0],t);
      const flyover = back ? .74 : n === 2 ? -.47 : 0;
      const fy = T.MathUtils.lerp(from[1],to[1],t) + flyover*sweep;
      const picked = hover === i;
      group.position.set(fx*3*aspect*d+x*(.17-.65*front)*(1-.46*compact),
        fy*d + y*(.15-.42*front), z);
      group.rotation.set(.045-.12*y, .19*front - fx*(1.58-.5*compact)+.2*x,
        .016 + fx*.16 + x*.03);
      const scale = (1.47 - .26*compact) * Math.min(1,aspect/1.34);
      group.scale.setScalar(scale*(1-.37*compact*(1-front))*(1+z*.016));
      print.color.setScalar(picked ? 1 : clamp(1+z*.073,.27,1));
      binding.emissive.setHex(picked ? 0x589fc7 : 0x101627);
      offset.value = -.16 + x*.57 + y*.22 + fx*.75;
    });
  };
}
