// A floating box set. Ink, anodised outer edge and rainbow diffraction
// are separate layers of the same printing. Cut the centre in the shader
// so taps through the small spindle hole still select the intended disc.
import * as T from './vendor/three.module.js';

const tau = Math.PI * 2;
const colors = ['#8bffda','#ffdca7','#ffc6f0','#a3ceff'];

function ink(item) {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.translate(512,512);
  ctx.textAlign = 'center';
  const accent = colors[item.index % colors.length];
  ctx.fillStyle = accent;
  ctx.save();
  for (let i=0;i<128;i++) {
    ctx.fillRect(-1.5,-450,3,i%8 ? 5 : 19);
    ctx.rotate(tau/128);
  }
  ctx.restore();
  function pathText(text, r, offset, delta) {
    ctx.save();
    ctx.rotate(offset - (text.length-1)*delta/2);
    for (const s of text) {
      ctx.fillText(s,0,-r);
      ctx.rotate(delta);
    }
    ctx.restore();
  }
  ctx.font = 'bold 22px Consolas, monospace';
  pathText('G O S T E R   / /   S T U D I O   E D I T I O N',417,0,.036);
  ctx.font = 'bold 17px Consolas, monospace';
  pathText('GM   •   DVD VIDEO     /     '+item.year+'     /     GEMSTONE SERIES',420,Math.PI,.031);
  ctx.fillStyle='#e1faf7';
  ctx.font='bold 35px Arial, sans-serif';
  ctx.fillText('DVD', -286,-1);
  ctx.font='bold 16px Consolas, monospace';
  ctx.fillText('V I D E O', -286,20);
  ctx.font='bold 53px Arial, sans-serif';
  ctx.fillText('0'+(item.index+1), 289,17);
  ctx.save();
  ctx.rotate(-.53);
  ctx.fillStyle = accent;
  for(let i=0;i<37;i++) {
    ctx.fillRect(-.5,173,1+(i*13)%3,18);
    ctx.rotate(.029);
  }
  ctx.restore();
  ctx.font='bold 22px Consolas, monospace';
  ctx.fillText(item.year,0,309,180);
  ctx.fillRect(-117,301,45,2);
  ctx.fillRect(72,301,45,2);
  let text=item.title.toUpperCase();
  let size=106;
  const set = () => { ctx.font='900 '+size+'px Arial, sans-serif'; };
  set();
  while(size>47 && ctx.measureText(text).width>624) { size-=2; set(); }
  let lines=[text];
  if(ctx.measureText(text).width>730) {
    const spaces=Array.from(text.matchAll(/ /g),s=>s.index);
    const half=spaces.sort((a,b)=>Math.abs(a-text.length/2)-Math.abs(b-text.length/2))[0];
    if(half) lines=[text.slice(0,half), text.slice(half+1)];
  }
  ctx.fillStyle='#fbffff';
  ctx.textBaseline='middle';
  ctx.shadowColor='#001721';
  ctx.shadowBlur=15;
  lines.forEach((s,i)=>ctx.fillText(s,0,-267+(i-(lines.length-1)/2)*53, i===0 && lines.length===2 ? 470 : 615));
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

const vertexShader=`
  varying vec2 v;
  void main(){
    v=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const spectrum=`
  vec3 foil(vec2 p,float r,float light) {
    float a=atan(p.y,p.x)+light+.08*r;
    vec3 spec=.5+.5*cos(13.*a+3.5*r+vec3(1.,3.,5.));
    float lobe=pow(abs(cos(a+.54)),6.);
    float studio=.28+.20*sin(3.*a)+.13*cos(6.*a+.84);
    vec3 chrome=vec3(.49,.92,1.)*abs(studio)+.04;
    chrome+=pow(abs(sin(a)),34.)*.5+pow(abs(sin(a-1.17)),133.)*.9;
    return mix(chrome,spec*1.25,lobe);
  }
`;
const discFragment=`
  varying vec2 v;
  uniform sampler2D inkMap, image;
  uniform float light, level;
  ${spectrum}
  void main() {
    vec2 p=v*2.-1.;
    float r=length(p);
    vec3 silver=foil(p,r,light);
    vec3 printRGB=texture2D(image,vec2(.5+.32*p.x,.53+.188*p.y)).rgb;
    vec4 stamp=texture2D(inkMap,v);
    float band=.37+.63*smoothstep(.02,.56,-p.y);
    float taper=1.-.74*smoothstep(.04,.47,p.y);
    vec3 rgb=printRGB*band*taper+vec3(.002,.022,.034);
    rgb+=silver*(.18+.25*smoothstep(.31,.94,r));
    rgb*=1.-.34*smoothstep(.4,.56,p.y);
    rgb=mix(rgb,silver,smoothstep(.87,.91,r));
    rgb+=.16*exp(-abs(v.x-.75-.39*v.y-.46*sin(light))*26.);
    float aa=fwidth(r);
    rgb*=1.+.045*sin(680.*r)*(1.-smoothstep(.005,.013,aa));
    if(r<.39) rgb=vec3(.013,.028,.04)+silver*.08;
    if(r<.328) rgb=silver*.57;
    if(r<.26 || r>.984) rgb=silver*.12;
    if(abs(r-.263)<.005 || abs(r-.966)<.004) rgb*=.1;
    if(abs(r-.234)<.006 || abs(r-.312)<.003 || abs(r-.988)<.003 || r<.139) rgb+=silver*.5+.16;
    if(r<.125) discard;
    rgb=mix(rgb,stamp.rgb,stamp.a);
    gl_FragColor=vec4(rgb*level,1.);
    #include <colorspace_fragment>
  }
`;

export function createScene({scene,items}) {
  const plate=new T.CircleGeometry(1,160);
  const thread=new T.TorusGeometry(.998,.009,6,160);
  const bevel=new T.MeshPhongMaterial({color:0xb7fffa,shininess:42,specular:0xfefcfb});
  const lamp=new T.DirectionalLight(0xa9ffff,2.1);
  scene.add(lamp,new T.AmbientLight(0x77aaff,1.1));
  const discs=items.map(item=>{
    const material=new T.ShaderMaterial({
      uniforms:{inkMap:{value:ink(item)},image:{value:item.map},light:{value:0},level:{value:1}},
      vertexShader,fragmentShader:discFragment,side:T.DoubleSide
    });
    const mesh=new T.Mesh(plate,material);
    mesh.add(new T.Mesh(thread,bevel));
    mesh.userData.pick=item.index;
    scene.add(mesh);
    return mesh;
  });
  // Project the stops to screen space first. Each disc can then travel in Z
  // without hitting a frame edge, including during a swipe on a narrow phone.
  const stops=[[-.085,-.04,.4,2.19,.22,.39,-.125],[.63,.38,-3.4,1.22,-.11,-.8,.36],
    [.525,-.57,-5.9,.81,.72,-.62,-.24],[-.655,.31,-3.9,1.19,-.32,.95,.36]];
  return ({aspect,x,y,cursor,active,hover,time=0,reduced})=>{
    if(reduced) { cursor=active; time=x=y=0; }
    lamp.position.set(3+x*4,4+y*3,3);
    const compact=T.MathUtils.clamp((1.64-aspect)*2,0,1);
    discs.forEach((mesh,i)=>{
      const slot=T.MathUtils.euclideanModulo(i-cursor,items.length);
      const index=Math.floor(slot),t=slot-index;
      const from=stops[index],to=stops[(index+1)%items.length];
      const f=k=>T.MathUtils.lerp(from[k],to[k],t);
      const arc=Math.sin(t*Math.PI);
      const lift=Math.sin(time*.8+2.6*i);
      const z=f(2)+.08*lift-(index===2?5:0)*arc;
      const d=1-z/9;
      const near=Math.max(0,1+z*.23);
      const r=f(3)*(1-.12*compact)*(1-(index===2 ? .28:.09)*arc);
      const dy= index===2?-.68: index===0? .31 : index===3?-.24:0;
      mesh.position.set((f(0)*aspect*3*(1-.06*compact)+x*(.1-.34*near)+.035*lift)*d,
        (f(1)*3+dy*arc+.08*lift+y*(.08-.22*near))*d,z);
      mesh.scale.setScalar(r*d);
      mesh.rotation.set(f(4)-.16*y+.055*lift,f(5)+.21*x+.08*Math.cos(time*.43+i),
        f(6)+cursor*tau+.06*Math.sin(time*.64+i)+.06*x);
      mesh.material.uniforms.light.value=.46*x+.19*y+.12*Math.sin(time*.71)+i*.72+mesh.rotation.z;
      mesh.material.uniforms.level.value=i===hover?1.22:.67+.33*near;
    });
  };
}

export function environment({scene}) {
  const shared=new T.RingGeometry(.19,1,144);
  const rings=Array.from({length:4},(_,i)=>{
    const mat=new T.ShaderMaterial({
      transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{light:{value:i}},
      vertexShader,fragmentShader:`
      varying vec2 v;
      uniform float light;
      ${spectrum}
      void main(){
        vec2 p=2.*v-1.;
        float r=length(p);
        float lines=.64+.36*sin(r*215.);
        vec3 rgb=foil(p,r,light)*vec3(.68,.98,1.);
        float ink=.1*lines+.23*exp(-abs(r-.993)*330.)+.18*exp(-abs(r-.244)*350.);
        gl_FragColor=vec4(rgb,ink);
        #include <colorspace_fragment>
      }`
    });
    const plate=new T.Mesh(shared,mat);
    scene.add(plate);
    return plate;
  });
  const stars=new T.BufferGeometry();
  const xyz=[];
  for(let i=0;i<420;i++) xyz.push(13*Math.sin(i*481),8*Math.cos(i*31),-7+5*Math.sin(i*16));
  stars.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  const dust=new T.Points(stars,new T.PointsMaterial({size:.026,color:0x99ffde,transparent:true,opacity:.39,depthWrite:false}));
  scene.add(dust);
  return ({aspect,x,y,scroll=0,time=0,reduced})=>{
    if(reduced) time=scroll=x=y=0;
    rings.forEach((m,i)=>{
      const side=i%2?1:-1;
      const a=.2+time*.06+scroll*.42;
      const d=1+i*.19;
      m.scale.setScalar((i<2?3.85:1.32)*d);
      m.position.set((aspect*3*side+(i<2 ? .47:-1.26)*side+x*.28)*d,
        ((i<2?2.1:-1.87)*side+Math.sin(a+i)*.79+y*.24)*d,9*(1-d));
      m.rotation.set(.53+.22*Math.cos(a+i),-side*.74,.6*a);
      m.material.uniforms.light.value=a+i+x*.24;
    });
    dust.position.set(x*.61,Math.sin(.64*scroll)*2+y*.46,-1.2);
    dust.rotation.z=time*.002;
  };
}
