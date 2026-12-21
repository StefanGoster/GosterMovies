// Marquee. One rain-soaked moment outside a repertory cinema. The camera
// dollies towards the selected light box. Nothing needs to run while idle.
import * as T from './vendor/three.module.js';

function plate(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  paint(canvas.getContext('2d'), w, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function gradient(c, x, y, w, h, colors) {
  const ramp = c.createLinearGradient(x, y, w, h);
  colors.forEach((color, i) => ramp.addColorStop(i / (colors.length - 1), color));
  return ramp;
}

function neon(c, color, draw) {
  c.save();
  c.shadowColor = color;
  for (const blur of [30, 12, 3]) {
    c.shadowBlur = blur;
    draw();
  }
  c.restore();
}

function type(c, line, size, center, y, spacing) {
  c.font = 'bold ' + size + 'px Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  [...line].forEach((letter, i) => {
    const x = center + (i - (line.length - 1) / 2) * spacing;
    if (size > 100) c.strokeText(letter, x, y, spacing * .88);
    else c.fillText(letter, x, y, spacing);
  });
}

function sign(c, w, h) {
  c.fillStyle = gradient(c,0,0,0,h,['#1b0b17','#a3112e','#55101c','#320612','#7c0e14']);
  c.fillRect(0,0,w,h);
  c.fillStyle = '#f68042';
  for (const y of [12, 55, 201, 244]) c.fillRect(0, y, w, 3);
  c.fillStyle = '#fff6be';
  c.strokeStyle = '#fff8d4';
  c.lineWidth = 5;
  neon(c, '#ff6f0c', () => {
    for (let x = 23; x < w; x += 42) for (const y of [34,224]) {
      c.beginPath(); c.ellipse(x,y,4.3,7,0,0,Math.PI*2); c.fill();
    }
  });
  neon(c, '#ff353d', () => {
    type(c, 'GOSTER', 160, w/2, 140, 125);
    for (const side of [-1,1]) {
      const edge = w/2 + side * 434;
      for (let i = -1; i <= 1; ++i) {
        const n = 50 + Math.abs(i) * 56;
        c.fillRect(edge + n * side,126 + i * 29,side * (w/2 - 445 - n),5);
      }
      c.beginPath();
      for (let i=0; i<8; i++) {
        const a = Math.PI*i/4;
        c.lineTo(edge + Math.cos(a)*(i%2 ? 8 : 29),128 + Math.sin(a)*(i%2 ? 10 : 51));
      }
      c.closePath(); c.fill();
    }
  });
}

function foyer(c,w,h) {
  c.fillStyle = gradient(c,0,0,0,h,['#d2733f','#551a0f','#41111b','#07090c']);
  c.fillRect(0,0,w,h);
  c.fillStyle = '#fff5ca';
  neon(c, '#ff8b32', () => type(c,'CINEMA',52,w/2,76,62));
  for(let i=0;i<4;i++) {
    const x=i*128;
    c.fillStyle = '#140e14';
    c.fillRect(x,142,127,620);
    c.fillStyle = gradient(c,0,0,0,h,['#b1652d','#f4b261','#9b4625','#511321','#2b0f16','#0d0c11']);
    c.fillRect(x+9,155,110,531);
    c.fillStyle = '#18091270';
    for(let j=0;j<8;j++) c.fillRect(x+12+j*13,230,5,400);
    c.strokeStyle='#9c6c3a'; c.lineWidth=3; c.strokeRect(x+6,149,116,610);
    c.fillStyle = '#2d1d14'; c.fillRect(x,460,128,26);
    c.fillStyle = '#ffde97'; c.fillRect(x+19,460,90,4);
    c.fillRect(x+(i%2?22:99),408,7,120);
  }
}

function city(c,w,h) {
  let seed = 516;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  c.fillStyle = gradient(c,0,0,0,h,['#01091a','#121b38','#3a3d59','#112239']);
  c.fillRect(0,0,w,h);
  for(let pass=0;pass<3;pass++) {
    for(let x=0;x<w;) {
      const size = 55 + ~~(rand()*120);
      const top = (pass + rand()) * h * .25;
      c.fillStyle = ['#182644','#121a35','#0c1423'][pass];
      c.fillRect(x,top,size,h);
      c.fillRect(x+15,top-14,size*.33,14);
      c.fillRect(x+20,top-45,2,45);
      for(let i=x+6;i<x+size-12;i+=13) for(let j=top+7;j<h;j+=23){
        c.fillStyle = rand()<.28 ? (rand()<.55?'#ffb774':'#8cb8ca') : '#20304a';
        c.globalAlpha = .2 + rand()*.7;
        c.fillRect(i,j,7,12);
      }
      c.globalAlpha = 1;
      x += size + 4;
    }
  }
  c.fillStyle = gradient(c,0,h*.31,0,h*.87,['#00112d30','#15305d74','#071326']);
  c.fillRect(0,0,w,h);
  for(let i=0; i<58; ++i) {
    const x=rand()*w, y=h*.705+rand()*27;
    c.fillStyle = rand() > .45 ? '#69bfff' : '#ff8f68';
    const spill = c.createRadialGradient(x,y,1,x,y,17);
    spill.addColorStop(0,c.fillStyle);
    spill.addColorStop(.1,c.fillStyle+'7c');
    spill.addColorStop(1,c.fillStyle+'00');
    c.fillStyle=spill;
    c.fillRect(x-17,y-17,34,34);
  }
}

// Reflect the sign and posters in the street from the current eye point.
// Ripples are fixed in world space to stay registered as the viewer moves.
function street(items, billboard) {
  const water = plate(256,256,(c,w,h) => {
    let seed = 703;
    const data = c.createImageData(w,h);
    for (let i=0; i<data.data.length; i+=4) {
      for (let j=0; j<3; ++j) data.data[i+j] = (seed=seed*16807%2147483647)%256;
      data.data[i+3]=255;
    }
    c.putImageData(data,0,0);
  });
  water.wrapS = water.wrapT = T.RepeatWrapping;
  water.colorSpace = T.NoColorSpace;
  water.anisotropy = 1;
  const frames = Array.from({length:4}, () => new T.Vector4(0,0,-1,0));
  const shader = new T.ShaderMaterial({
    uniforms:{
      frames:{value:frames}, signMap:{value:billboard}, noiseMap:{value:water},
      span:{value:12},
      ...Object.fromEntries(items.map(({map},i)=>['poster'+i,{value:map}]))
    },
    vertexShader:`
      varying vec3 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 world;
      uniform sampler2D signMap, noiseMap;
      uniform vec4 frames[4];
      uniform float span;
      ${items.map((_,i)=>'uniform sampler2D poster'+i+';').join('\n')}
      void main(){
        vec3 grain=texture2D(noiseMap,world.xz*vec2(.31,.58)).rgb;
        vec3 pool=texture2D(noiseMap,world.xz*vec2(.04,.067)).rgb;
        vec2 slope=(world.xy-cameraPosition.xy)/(cameraPosition.z-world.z);
        slope.y *= -1.;
        slope+=(grain.xy-.5)*vec2(.098,.58)+(pool.xy-.5)*vec2(.052,.18);
        vec2 p=world.xy+slope*world.z;
        vec3 light=vec3(.012,.019,.034);
        float edge=abs(p.x)-span*.5;
        light += vec3(.85,.048,.011)*exp(-4.*abs(edge+.25));
        light += vec3(.67,.18,.035)*exp(-abs(p.x)*.93);
        light += vec3(.16,.34,.86)*exp(-2.8*abs(edge-1.55));
        light += vec3(1.35,.74,.28)*exp(-7.*abs(edge-.84));
        ${items.map((_,i)=>`{
          vec4 f=frames[${i}];
          vec2 uv=(p-slope*f.w-f.xy)/vec2(f.z,f.z*1.5)+.5;
          float d=max(abs(uv.x-.5),abs(uv.y-.5));
          if (d<.5) light+=texture2D(poster${i},uv).rgb;
          light+=vec3(.8,.46,.11)*exp(-20.*abs(d-.555));
        }`).join('')}
        vec2 face=(p-slope*1.06-vec2(0.,2.))/vec2(span,1.19)+.5;
        if(max(abs(face.x-.5),abs(face.y-.5))<.5) light=texture2D(signMap,face).rgb*1.65;
        vec3 color=vec3(.005,.01,.023)+light*(.07+grain.z*.33)*(.25+pool.b*.8);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  return shader;
}

export function createScene({scene, camera, items}) {
  scene.background = new T.Color(0x10182d);
  const panel = new T.PlaneGeometry(), cube = new T.BoxGeometry();
  const ink = new T.MeshBasicMaterial({color:0x160f19});
  const copper = new T.MeshPhongMaterial({color:0xc37940, specular:0xffbe79, shininess:14});
  const wine = new T.MeshPhongMaterial({color:0x7a1023, specular:0xff4235});
  const bulb = new T.MeshBasicMaterial({color:0xffefc1});
  const red = new T.MeshBasicMaterial({color:0xff3b33});
  const backdrop = new T.MeshBasicMaterial({map:plate(2048,512,city)});
  const bloom = plate(128,128, c => {
    const ramp = c.createRadialGradient(64,64,0,64,64,64);
    ramp.addColorStop(0,'#ffffffe0'); ramp.addColorStop(.25,'#ffffff73'); ramp.addColorStop(1,'#ffffff00');
    c.fillStyle = ramp; c.fillRect(0,0,128,128);
  });
  const glow = (color,opacity) => new T.MeshBasicMaterial({
    map:bloom, color, opacity, blending:T.AdditiveBlending, depthWrite:false, transparent:true
  });
  const amber = glow(0xff762a, .56);
  const ruby = glow(0xe7162b,.57);
  const put = (parent, geo, mat, w, h, d, x, y, z) => {
    const m = new T.Mesh(geo, mat);
    m.scale.set(w,h,d);
    m.position.set(x,y,z);
    parent.add(m);
    return m;
  };
  const box = (parent, mat, ...args) => put(parent,cube,mat,...args);
  const face = (parent, mat, w,h,x,y,z) => put(parent,panel,mat,w,h,1,x,y,z);
  scene.add(new T.HemisphereLight(0xffc59d,0x935160,1.64));
  const key = new T.DirectionalLight(0xffdec2,2.35);
  key.position.set(-2,4,4);
  scene.add(key);
  const base = -1.85;
  backdrop.map.wrapS = T.MirroredRepeatWrapping;
  backdrop.map.repeat.x = 2;
  face(scene, backdrop, 98, 12.25, 0, 1.47, -11);
  const theatre = new T.Group();
  scene.add(theatre);
  const billboard = plate(1536,256,sign);
  const pavement = street(items, billboard);
  face(scene,pavement,70,40,0,base,1).rotation.x = -Math.PI/2;

  const tile = plate(1024,512,(c,w,h) => {
    c.fillStyle = gradient(c,0,0,0,h,['#621022','#27101d','#171017','#060c1e']);
    c.fillRect(0,0,w,h);
    for(let x=0; x<w; x+=32) {
      c.fillStyle='#f2877725'; c.fillRect(x,0,2,h);
      c.fillStyle='#0a000480'; c.fillRect(x+3,0,3,h);
    }
    c.fillStyle='#ff9168';
    for(const y of [22,28,490,496]) c.fillRect(0,y,w,2);
  });
  box(theatre, new T.MeshBasicMaterial({map:tile}),12.6,5,.52,0,base+2.5,-.4);
  box(theatre, ink,12.96,.22,1.34,0,base+.11,.39);
  box(theatre, copper,12.96,.025,.06,0,base+.215,1.06);
  box(theatre, wine,12.68,.21,1.62,0,2.54,.52);
  box(theatre, ink,13.1,1.15,1.32,0,1.97,.45);
  face(theatre,new T.MeshBasicMaterial({map:billboard}),13,1.14,0,1.97,1.117);
  box(theatre,copper,13.22,.067,1.58,0,1.39,.51);
  box(theatre,red,13.04,.047,.11,0,2.58,1.358);
  face(theatre,ruby,17,1.57,0,2,1.39);
  face(theatre,amber,16,1.12,0,1.34,1.4);
  const doors = new T.Group();
  theatre.add(doors);
  face(doors,new T.MeshBasicMaterial({map:plate(512,768,foyer)}),2.25,3,0,-.14,.04);
  box(doors, wine,1.8,.045,1.03,0,base+.234,.57);
  for(const side of [-1,1]) {
    box(doors,copper,.072,3,.33,side*1.13,-.14,.13);
    box(doors,bulb,.027,2.84,.035,side*1.13,-.14,.31);
    face(doors,amber,.58,4.3,side*1.13,-.14,.33);
    const post = new T.LatheGeometry([[0,0],[.13,0],[.13,.024],[.05,.06],[.027,.09],[.027,.61],[.05,.65],[.056,.68],[.041,.726],[0,.741]].map(([r,v])=>new T.Vector2(r,v)),16);
    put(doors,post,copper,1,1,1,side*.84,base+.25,.888);
    put(doors,post,copper,1,1,1,side*.84,base+.25,.147);
    const hook = new T.QuadraticBezierCurve3(new T.Vector3(0,0,0),new T.Vector3(0,-.37,.36),new T.Vector3(0,0,.73));
    put(doors, new T.TubeGeometry(hook,12,.026,8,false), wine,1,1,1,side*.84,base+.88,.149);
    box(theatre, wine,.38,3.17,.7,side*6.07,-.185,.19);
    for (const x of [-.13,.13]) box(theatre, red,.034,3.07,.055,side*6.07+x,-.185,.56);
    face(theatre,ruby,.9,4.86,side*6.07,-.25,.61);
  }

  // Freeze the long and short streaks at different depths.
  const rain = [];
  let seed=7918;
  const rand=() => (seed=seed*16807%2147483647)/2147483647;
  for(let i=0; i<860; i++) {
    const x = (rand()-.5)*22, y=base+rand()*5.6, z=rand()*4+1.38;
    const len=.028+rand()*.12;
    rain.push(x,y,z,x+.23*len,y+len,z);
  }
  const drops = new T.BufferGeometry();
  drops.setAttribute('position',new T.Float32BufferAttribute(rain,3));
  scene.add(new T.LineSegments(drops,new T.LineBasicMaterial({color:0xc6d9ff,transparent:true,opacity:.159,depthWrite:false})));

  const outer = [-1,1].map(side=>{
    const tower = new T.Group();
    scene.add(tower);
    const arch = (profile,mat) => put(tower,new T.LatheGeometry(profile.map(([r,v])=>new T.Vector2(r,v)),20),mat,1,1,1,0,0,0);
    arch([[.25,base],[.25,-1.79],[.16,-1.73],[.10,-1.29],[.121,-1.24],[.08,-1.18],[.042,1.30],[.115,1.37],[.125,1.43]],ink);
    arch([[.13,1.42],[.22,1.82],[.21,1.84]],bulb);
    arch([[.128,-1.29],[.128,-1.26],[.143,-1.233],[.143,-1.216]],copper);
    arch([[.119,1.39],[.138,1.42],[.138,1.45]],copper);
    arch([[.265,1.816],[.267,1.84],[.227,1.87],[.081,2],[.021,2.16],[0,2.164]],ink);
    for(const k of [-1,1]) box(tower,ink,.017,.397,.015,k*.103,1.627,.168).rotation.z=-k*.17;
    face(tower,amber,2.02,2.2,0,1.62,.28);
    return {tower, side};
  });
  const cases = items.map(({map,index})=>{
    const frame=new T.Group();
    frame.userData.pick = index;
    scene.add(frame);
    box(frame, ink,1.96,2.87,.21,0,0,.09);
    box(frame, copper,1.91,2.82,.12,0,0,.179);
    const trim = new T.MeshBasicMaterial({color:0xffc46b});
    box(frame, trim,1.82,2.73,.044,0,0,.24);
    const glass = new T.MeshBasicMaterial({map});
    face(frame,glass,1.768,2.655,0,0,.266);
    box(frame,ink,1.15,.098,.27,0,1.436,.221);
    face(frame,bulb,1.07,.037,0,1.406,.36);
    face(frame,amber,2.34,.6,0,1.406,.37);
    return {frame,trim,glass};
  });
  return ({aspect,x,y,cursor,hover,reduced}) => {
    const unit = T.MathUtils.clamp(aspect/2.28,.4,1);
    const room = T.MathUtils.smoothstep(aspect,1.42,2.15);
    const foyerWidth = items.length % 2 ? 0 : room;
    const size = unit*(1.26-.26*room);
    const span = unit * 13;
    const distance = .93*foyerWidth;
    const px = reduced ? 0 : x, py = reduced ? 0 : y;
    theatre.scale.x = unit;
    doors.scale.x = foyerWidth;
    doors.visible = foyerWidth > .12;
    for(const {tower,side} of outer) {
      tower.position.set(side*(span*.5+.81),0,.86);
      tower.visible = aspect >= 2.73;
    }
    pavement.uniforms.span.value = span;
    let focal = 0;
    const count = items.length;
    for(const [i,{frame,trim,glass}] of cases.entries()){
      const shift = i-(count-1)/2;
      const cx = (shift*2.47+Math.sign(shift)*distance)*size;
      const d = Math.abs(T.MathUtils.euclideanModulo(cursor-i+count/2,count)-count/2);
      const weight = 1 - T.MathUtils.smoothstep(d,0,1);
      const on = hover===i && !reduced ? 1 : 0;
      const zoom = size*(.855+.143*weight+.026*on);
      focal += cx*weight;
      frame.scale.setScalar(zoom);
      frame.position.set(cx,-.135,.05 + weight*.68 + on*.064);
      frame.rotation.y = -.034*cx*weight + .024*px;
      trim.color.setHex(0xffe498).multiplyScalar(.19 + weight*.92 + on*.45);
      glass.color.setScalar(.66+.34*weight+.17*on);
      pavement.uniforms.frames.value[i].set(cx,-.135,zoom*1.77,frame.position.z+.265*zoom);
    }
    const focus = T.MathUtils.smoothstep(aspect,1.85,2.89);
    camera.position.set(focal*(.12+focus*.44) + px*.85, .39+py*.42,9.64);
    camera.lookAt(focal*(.063+focus*.214),0,0);
    key.position.x = px*3 - 2;
  };
}
