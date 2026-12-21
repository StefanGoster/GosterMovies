// Mirage. Each print drifts from its own mooring to the water in front
// of the camera. The reflection is a second view of the same curved glass.
import * as T from './vendor/three.module.js';

const water = -1.66;
const clamp = T.MathUtils.clamp;

// Bake the distant sunlit ridges only when this scene opens. Walk the slopes
// front to back, keeping the visible part of each successive contour.
function mountains() {
  const width = 1280, height = 400;
  const data = new Uint8Array(4*width*height);
  let seed = 7543;
  const random = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296;
  const field = Float32Array.from({length: 65536},random);
  function noise(x,y) {
    const i = (Math.floor(x)+256*Math.floor(y)) & 65535;
    const u = x-Math.floor(x), v = y-Math.floor(y);
    return (1-v)*(field[i]*(1-u)+field[(i+1)&65535]*u)
      + v*(field[(i+256)&65535]*(1-u)+field[(i+257)&65535]*u);
  }
  const summit = (u, v) => {
    // A saddle with a gap in the middle where the lake recedes into mist.
    const m = Math.max(
      .85 - Math.abs(u-.142)*3.35 - Math.abs(v-.55)*1.32,
      .47 - Math.abs(u-.31)*2.45 - Math.abs(v-.81)*.65,
      .77 - Math.abs(u-.78)*3.12 - Math.abs(v-.64)*1.12,
      1.06 - Math.abs(u-.954)*4.72 - Math.abs(v-.52)*1.84,
      .43 - Math.abs(u-.61)*1.74 - Math.abs(v-1)*.9,
      .18 - Math.abs(v-.78)*.65
    );
    let x = u*18+v*.8, z = v*2, gain = .27, erode = 0;
    for(let i=0; i<6; i++) {
      erode += gain*(.43-Math.abs(2*noise(x,z)-1));
      gain *= .48; x *= 2.03; z *= 2.13;
    }
    return Math.min(.99,Math.max(0,m+erode));
  };
  const mask = new Int16Array(width);
  const ridge = new Float32Array(width+2);
  for(let row=0; row<=100; row++) {
    const depth = row/100;
    for (let i=0; i<ridge.length; i++) ridge[i]=summit((i-1)/width,depth);
    for (let i=0; i<width; i++) {
      const y = ridge[i+1], top = Math.floor(y*height);
      if (top<=mask[i]) continue;
      const slope = (ridge[i+2]-ridge[i])*82;
      const sun = clamp(.59+Math.atan(slope)*.46,0,1);
      const haze = clamp(.63-y*.69+depth*.28,0,1);
      for(let j=mask[i]; j<top; j++) {
        const k = 4*(j*width+i);
        const glint = 7*(random()-.5);
        data[k]=clamp(130+125*sun+(235-130-125*sun)*haze+glint,0,255);
        data[k+1]=clamp(166+82*sun+(242-166-82*sun)*haze+glint,0,255);
        data[k+2]=clamp(186+46*sun+(244-186-46*sun)*haze+glint,0,255);
        data[k+3]=255;
      }
      mask[i]=top;
    }
  }
  const map = new T.DataTexture(data,width,height);
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

const waves = `
  uniform vec2 gaze;
  uniform float turn;
  float hash(vec2 p) {
    vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
    a += dot(a, a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), u = fract(p);
    u = u*u*(3.-2.*u);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
  }
  float ripple(vec2 uv) {
    vec2 p = uv*vec2(14.,165.)+gaze*.6+vec2(turn,0.);
    return noise(p)*.66 + .34*noise(2.13*p)-.5;
  }
`;

function lake(scene, uniforms) {
  const landscape = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    uniforms, depthTest:false, depthWrite:false,
    vertexShader: `
      varying vec2 coord;
      void main() {
        coord = uv;
        gl_Position = vec4(position.xy,.999,1.);
      }`,
    fragmentShader: waves+`
      varying vec2 coord;
      uniform sampler2D peaks;
      uniform float ratio;
      uniform vec4 wake[4];
      void main() {
        float pool = step(coord.y,.5);
        float r = ripple(coord);
        float v = abs(coord.y-.5)*2.;
        float x = coord.x-.5+gaze.x*.016;
        vec2 uv = vec2(.5+x*.91,v*1.34+.013*gaze.y);
        uv += vec2(.052,.135)*r*v*pool;
        vec4 rock = texture2D(peaks,uv);
        vec3 sky = mix(vec3(.98,.98,.95),vec3(.55,.78,.91),sqrt(v));
        sky += vec3(1.,.78,.59)*.23*exp(-length((uv-vec2(.68,.62))*vec2(4.,1.)));
        float cloud = noise(uv*vec2(5.,16.))*.7 + noise(uv*vec2(12.,35.))*.3;
        sky += smoothstep(.49,.91,cloud)*vec3(.13,.09,.04);
        vec3 color = mix(sky,rock.rgb/max(rock.a,.001),rock.a);
        color = mix(color,vec3(.94,.97,.98),exp(-16.*v)*.88);
        if (pool>.5) {
          color = mix(color,vec3(.33,.62,.74),.10+.33*v);
          color += r*.11*v + smoothstep(.31,.46,r)*v*.29;
          for(int i=0;i<4;i++){
            vec2 q = (coord-wake[i].xy)*vec2(ratio,4.95)/wake[i].z;
            float d = length(q);
            color *= 1.-.31*exp(-d*d*2.1)*wake[i].w;
            color += .19*sin(42.*d+13.*r-4.*turn)*exp(-d*1.5)*wake[i].w;
          }
        }
        color += (hash(gl_FragCoord.xy)-.5)*.016;
        gl_FragColor = vec4(color,1.);
      }`,
  }));
  landscape.frustumCulled=false;
  landscape.renderOrder=-10;
  landscape.raycast=()=>{};
  scene.add(landscape);
}

// Bend the light from the inset print. Sample the surrounding peaks in
// the specular lobe, with sharp overhead glints on the polished outer rim.
function crystal(uniforms, item, mirrored) {
  return new T.ShaderMaterial({
    uniforms: {...uniforms, cover:{value:item?.map}, focus:{value:0}},
    defines: { MIRROR:mirrored?1:0, EMPTY:item?0:1 },
    vertexShader:`
      varying vec3 viewPos, n, center;
      varying vec4 clip;
      void main() {
        viewPos = (modelViewMatrix*vec4(position,1.)).xyz;
        center = modelViewMatrix[3].xyz;
        n = normalMatrix * normal;
        clip = projectionMatrix*vec4(viewPos,1.);
        #if MIRROR
          vec2 p = clip.xy/clip.w;
          clip.x += .004*clip.w*(sin(p.y*112.)+.72*sin(p.y*194.));
        #endif
        gl_Position = clip;
      }`,
    fragmentShader: waves+`
      uniform sampler2D cover, peaks;
      uniform float focus;
      varying vec3 viewPos,n,center;
      varying vec4 clip;
      void main() {
        vec3 direction = normalize(viewPos);
        vec3 normal = normalize(n);
        vec3 axis = normalize(center);
        vec3 right = normalize(cross(axis,vec3(0.,1.,0.)));
        vec3 up = cross(right,axis);
        vec2 uv = clip.xy/clip.w*.5+.5;
        float water = ripple(uv);
        vec2 q = vec2(dot(normal,right),dot(normal,up));
        #if MIRROR
          q.y *= -1.;
          q += vec2(.062,.22)*water;
          direction.y *= -1.;
          normal.y *= -1.;
          uv.y=1.-uv.y;
        #endif
        float facing = max(.0,-dot(normal,direction));
        float edge = 1.-facing;
        vec3 ray = reflect(direction,normal);
        vec2 panorama = vec2(.5+ray.x*.48,abs(ray.y)*1.7);
        vec4 mountain = texture2D(peaks,panorama);
        vec3 reflection = mix(vec3(.28,.56,.72),vec3(.89,.97,1.),abs(ray.y));
        reflection = mix(reflection,mountain.rgb,max(.0,mountain.a));
        // Invert the horizon in the lens outside the printed insert.
        vec2 bend = uv - 1.04*q;
        vec4 slope = texture2D(peaks,vec2(.5+.48*sin(bend.x*5.),abs(bend.y-.5)*2.));
        vec3 glass = mix(vec3(.33,.66,.79),vec3(.99,1.,1.),exp(-abs(bend.y-.5)*3.3));
        glass = mix(glass,slope.rgb,.87*slope.a);
        glass = mix(glass,vec3(.86,.97,1.),.18);
        #if !EMPTY
          vec2 film = q*(.93+.17*dot(q,q));
          film.x += .052*gaze.x+.07*q.y*gaze.x;
          film.y += .043*gaze.y+.042*q.x;
          vec2 st = film*vec2(1.,.66667)+.5;
          vec2 gap = min(st,1.-st)*vec2(1.,1.5);
          float margin = min(gap.x,gap.y);
          float aa = max(.001,fwidth(margin));
          vec3 poster = linearToOutputTexel(texture2D(cover,st)).rgb;
          glass *= 1.-.39*exp(-abs(margin+.014)*22.);
          glass = mix(glass,vec3(.97,.98,.93),smoothstep(-.022-aa,-.022+aa,margin));
          glass = mix(glass,poster,smoothstep(-aa,aa,margin));
        #endif
        float white = pow(max(0.,dot(ray,normalize(vec3(-.81,.53,-.38)))),80.);
        white += .73*pow(max(0.,dot(ray,normalize(vec3(.72,.41,-.51)))),110.);
        float band = exp(-abs(ray.y-.72)*16.)*smoothstep(.0,.7,-ray.x);
        glass = mix(glass,reflection,.05+.78*pow(edge,1.7));
        glass += vec3(1.,.98,.91)*(white*.96+.36*band+.43*exp(-abs(edge-.71)*26.));
        glass += vec3(.07,.15,.18)*focus*edge;
        glass *= (1.-smoothstep(.74,1.,edge)*.52);
        #if MIRROR
          glass = mix(glass,vec3(.68,.84,.87),.49+water*.42);
          gl_FragColor = vec4(glass,.74*smoothstep(.0,.38,facing));
        #else
          gl_FragColor = vec4(glass,1.);
        #endif
      }`,
    transparent:mirrored, depthWrite:!mirrored,
  });
}

export function createScene({scene,items}) {
  const gaze = new T.Vector2();
  const wake = Array.from({length:4},()=>new T.Vector4(0,0,1,0));
  const uniforms = { gaze:{value:gaze}, ratio:{value:1}, peaks:{value:mountains()}, turn:{value:0}, wake:{value:wake} };
  lake(scene,uniforms);
  const sphere = new T.SphereGeometry(1,64,40);
  const bubbles = items.map(item => {
    const orb = new T.Mesh(sphere,crystal(uniforms,item,false));
    const mirror = new T.Mesh(sphere,crystal(uniforms,item,true));
    orb.userData.pick=item.index;
    mirror.raycast=()=>{};
    scene.add(orb,mirror);
    return {orb,mirror};
  });
  const beads = crystal(uniforms,null,false);
  const spray = [[.39,.152,.031],[.711,.29,.019],[.683,.69,.026],[.22,.41,.024],[.927,.418,.039]];
  const clear = new T.SphereGeometry(1,24,16);
  const droplets = spray.map(() => {
    const drop = new T.Mesh(clear,beads);
    drop.raycast=()=>{};
    scene.add(drop);
    return drop;
  });
  const anchors = [[.838,.53,.117],[.17,.245,.12],[.825,.183,.097],[.135,.55,.092]];
  return function pose({aspect,x,y,cursor,active,hover,reduced}) {
    if (reduced) {x=y=0;cursor=active;}
    uniforms.ratio.value=aspect;
    const phase=cursor*2*Math.PI/Math.max(1,items.length);
    uniforms.turn.value=Math.sin(phase)*.67;
    gaze.set(x,y);
    const width=6*aspect;
    const fit=Math.min(1,aspect/1.4);
    bubbles.forEach(({orb,mirror},i) => {
      const distance=Math.abs(T.MathUtils.euclideanModulo(i-cursor+items.length/2,items.length)-items.length/2);
      const a=1-clamp(distance,0,1), t=a*a*(3-2*a);
      const [u,v,r]=anchors[i];
      const d=1+(1-t)*(.35+i*.082);
      const radius=(r+(.312-r)*t)*6*d*fit;
      const cx=(u-.5)*width*(1-t)+x*(.087*t-.074);
      const cy=(.5-v)*6*(1-t)+.36*t+Math.sin(Math.PI*t)*(v>.5?-.16:.27)+y*(.091*t-.048);
      wake[i].set(.5+cx/width,.5+water/(6*d),radius/(6*d),clamp(1.-.53*(cy*d-radius-water),0,1));
      orb.position.set(cx*d,cy*d,9-9*d);
      orb.scale.setScalar(radius);
      orb.material.uniforms.focus.value=hover===i ? 1:0;
      mirror.position.copy(orb.position);
      mirror.position.y=2*water-orb.position.y;
      mirror.scale.copy(orb.scale);
    });
    droplets.forEach((drop,i) => {
      const [u,v,r]=spray[i], d=2.25+.26*(i%3-1);
      drop.position.set((u-.5)*width*d+.31*x,(.5-v)*6*d+.28*y+.24*Math.sin(phase+i),9-9*d);
      drop.scale.setScalar(r*6*d*fit);
    });
  };
}
