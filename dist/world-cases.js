// A shared 3D jacket, spine, prismatic disc and contact shadow. Reuse the
// same geometry for every visible title, with a small cache of label textures.
import * as T from './vendor/three.module.js';
import {collectionPrint} from './parallax-art.js';

function sheet(w,h) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  return c.getContext('2d');
}
function texture(c) {
  const t=new T.CanvasTexture(c.canvas);
  t.colorSpace=T.SRGBColorSpace;
  t.anisotropy=4;
  return t;
}

function jacket(title,year,plate,large,image) {
  const w=large?600:384;
  const c=sheet(w,w*1.5);
  c.imageSmoothingQuality='high';
  c.drawImage(collectionPrint(title,year,plate,image),0,0,w,w*1.5);
  // The moulded seam and the thin translucent lip catch the same key light.
  const shine=c.createLinearGradient(0,0,w,0);
  for (const [stop,ink] of [[0,'#0b0c1288'],[.014,'#fff6'],[.035,'#0007'],[.044,'#fff4'],[.073,'#fff0'],[.98,'#0000'],[1,'#0006']])
    shine.addColorStop(stop,ink);
  c.fillStyle=shine; c.fillRect(0,0,w,w*1.5);
  const b=sheet(576,56);
  b.fillStyle='#181b22'; b.fillRect(0,0,576,56);
  b.fillStyle='#fff'; b.textBaseline='middle'; b.font='bold 28px Arial';
  b.fillText(title,24,28,437); b.font='24px monospace'; b.fillText(year,485,28,82);
  return {front:texture(c),side:texture(b),title,year};
}
const hash=s=>Array.from(s).reduce((a,b)=>(a*31+b.codePointAt(0))>>>0,0);

export function shelves(redraw) {
  const cache=new Map();
  function forget(key) {
    const entry=cache.get(key);
    entry.cancel?.();
    entry.front?.dispose(); entry.side?.dispose();
    cache.delete(key);
  }
  function label(el,large) {
    const card=el.closest('.movie-card,.tonight-card,.catalog-card,#catalogPreview') || el;
    const img=el.matches('img')?el:el.querySelector('img');
    const source=img?.currentSrc||img?.src||'';
    const title=card.querySelector('.poster-fallback strong,.movie-title')?.textContent ||
      card.querySelector('strong,h2,h3')?.textContent || el.textContent;
    const year=card.querySelector('.poster-fallback span,.movie-year')?.textContent ||
      card.querySelector('.catalog-caption,span')?.textContent?.match(/\d{4}/)?.[0] || '';
    const id=(img?.dataset.artId || card.dataset.movieId || title)+'|'+year+'|'+source+'|'+large;
    let entry=cache.get(id);
    if (entry) {
      cache.delete(id); cache.set(id,entry);
      return entry;
    }
    // Keep real HTML artwork showing while the GPU copy loads. A denied
    // cross-origin read must never replace a working poster with a mockup.
    entry={index:hash(title)};
    cache.set(id,entry);
    if (cache.size>48) forget(cache.keys().next().value);
    const fill=image=>{
      Object.assign(entry,jacket(title,year,entry.index,large,image));
      entry.photographic=Boolean(image);
      redraw();
    };
    const key=img?.dataset.artId || card.dataset.movieId || el.closest('[data-movie-id]')?.dataset.movieId;
    if (img?.naturalWidth && (new URL(source,document.baseURI).origin===location.origin || source.startsWith('data:'))) fill(img);
    else entry.cancel=window.GosterArtwork.jacket(key,img,fill,()=>{
      if (!img || (img.complete && !img.naturalWidth)) fill();
    });
    return entry;
  }

  const scene=new T.Scene(), camera=new T.PerspectiveCamera(36.87,1,.05,60);
  camera.position.z=9;
  const g=new T.Group(); scene.add(g);
  const sleeve=new T.Group();g.add(sleeve);
  const edge=new T.MeshPhongMaterial({color:0x333944,shininess:32});
  const box=new T.Mesh(new T.BoxGeometry(3.66,5.46,.39),edge);
  sleeve.add(box);
  const front=new T.Mesh(new T.PlaneGeometry(3.59,5.385),new T.MeshBasicMaterial());
  front.position.z=.199; sleeve.add(front);
  const spine=new T.Mesh(new T.PlaneGeometry(5.36,.365),new T.MeshBasicMaterial());
  spine.rotation.order='YXZ'; spine.rotation.y=-Math.PI/2; spine.rotation.z=-Math.PI/2;
  spine.position.x=-1.836; sleeve.add(spine);
  const light=new T.DirectionalLight(0xffffff,2.3);
  scene.add(light,new T.AmbientLight(0xffffff,1.2));
  const units={t:{value:0},accent:{value:new T.Color()}};
  const disc=new T.Mesh(new T.RingGeometry(.23,1.7,80),new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:units,
    vertexShader:`varying vec2 p;void main(){ p=position.xy/1.7; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 p;uniform float t;uniform vec3 accent;
      void main(){
        float a=atan(p.y,p.x)+t,r=length(p);
        vec3 tint=.5+.5*cos(10.*a+3.*r+vec3(0.,2.1,4.2));
        vec3 foil=mix(vec3(.34+.22*sin(6.*a)),tint,pow(abs(sin(2.*a)),6.)*.85);
        foil+=.29*pow(abs(cos(a*4.)),24.)+.038*sin(240.*r);
        if (r<.32) foil=mix(vec3(.025),accent,.6*smoothstep(.23,.32,r));
        if (r>.97) foil=vec3(.9);
        gl_FragColor=vec4(foil,1.);
        #include <colorspace_fragment>
      }`
  }));
  g.add(disc);
  const gloss=new T.Mesh(front.geometry,new T.ShaderMaterial({
    uniforms:units,transparent:true,depthWrite:false,
    vertexShader:`varying vec2 q;void main(){ q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 q;uniform float t;uniform vec3 accent;
      void main(){
        float p=q.x+.42*q.y-.67-.62*sin(t);
        gl_FragColor=vec4(mix(accent,vec3(1.),.69),.15*exp(-p*p*16.)+.15*smoothstep(.976,1.,q.y));
        #include <colorspace_fragment>
      }`
  }));
  gloss.position.z=.203;sleeve.add(gloss);
  const border=new T.Mesh(new T.PlaneGeometry(3.64,5.45),new T.MeshBasicMaterial());
  border.position.z=.197;sleeve.add(border);
  const silk=new T.Mesh(new T.PlaneGeometry(3.42,5.13,22,26),new T.ShaderMaterial({
    uniforms:{...units,cover:{value:null},clock:{value:0},fold:{value:0}},
    vertexShader:`uniform float clock,fold;varying vec2 q;varying float shine;
      void main(){
        q=uv;
        vec3 p=position;
        float a=p.x*1.38+p.y*.93+clock;
        p.z=.32*sin(a);
        p.x+=.14*sin(a*1.4);
        shine=.65+.22*cos(a);
        if(fold>.5){
          float crease=(uv.x+.23*uv.y-.63);
          p=position;
          p.z=.52-.94*abs(crease);
          shine=crease>0.?1.:.59;
        }
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec2 q;varying float shine;uniform sampler2D cover;uniform vec3 accent;
      void main(){
        vec3 ink=texture2D(cover,q).rgb;
        ink=ink*shine+.06*shine*accent;
        if(min(min(q.x,1.-q.x),min(q.y,1.-q.y))<.006)ink=accent;
        gl_FragColor=vec4(ink,1.);
        #include <colorspace_fragment>
      }`
  }));
  g.add(silk);
  const shade=sheet(128,64);
  shade.scale(2,1);
  const shadowInk=shade.createRadialGradient(32,32,0,32,32,32);
  shadowInk.addColorStop(0,'#000c');shadowInk.addColorStop(1,'#0000');
  shade.fillStyle=shadowInk;shade.fillRect(0,0,64,64);
  const shadow=new T.Mesh(new T.PlaneGeometry(4.9,.56),new T.MeshBasicMaterial({map:texture(shade),transparent:true,depthWrite:false}));
  shadow.position.set(0,-2.69,-.4);scene.add(shadow);
  const flat=new T.Color('#30323a');
  const last=new WeakMap();
  function paint(renderer,node,aspect,s,large) {
    const art=label(node,large);
    node.toggleAttribute('data-poster-texture', Boolean(art?.photographic));
    if (!art?.front) return false;
    const {name,time,x,y,scroll,accent,reduced,focus,dt}=s;
    const phase=art.index%119;
    const lift=reduced?0:T.MathUtils.lerp(last.get(node)||0,focus?1:0,1-Math.exp(-dt/95));
    last.set(node,lift);
    camera.aspect=aspect;
    camera.updateProjectionMatrix();
    const wave=reduced?0:Math.sin(time*.97+phase+scroll*.64);
    // Keep the entire original poster readable even in the disc and vinyl
    // themes. Their moving disc peeks out behind the jacket on selection.
    const sleeveOnly = !large && (name==='drift'||name==='motor');
    const angle=name==='fold' ? .22:.15;
    const sway=name==='ripple'||name==='polaroid'||name==='bloom';
    const open=large ? .63 : lift*(sleeveOnly ? .44 : .21);
    const scale=(large ? .77 : .93-.04*open)*Math.min(1,aspect*1.57);
    g.scale.setScalar(scale);
    g.rotation.set(.014-y*.052,(angle+.105*x+.045*wave)*(1-lift*.85),sway ? .038*Math.sin(phase)+.026*wave:-.014*wave);
    g.position.set(-open*.29,.038*wave+.05*lift,0);
    if(name==='metro')g.rotation.z=0;
    disc.rotation.set(0,-.1*open,.4*wave);
    disc.position.set(1.72*open,.1+open*.46,-.29);
    disc.visible=open>.025;
    silk.visible=!large&&(name==='ripple'||name==='fold');
    silk.material.uniforms.cover.value=art.front;
    silk.material.uniforms.clock.value=time+phase;
    silk.material.uniforms.fold.value=Number(name==='fold');
    sleeve.visible=!silk.visible;
    const photo=name==='polaroid';
    const matte=photo||name==='metro'||name==='vault'||name==='prism'||name==='drive'||name==='bloom';
    const scalePrint=photo ? .902:matte ? .952:1;
    border.visible=matte;
    border.material.color.copy(accent);
    if(photo)border.material.color.set('#fff2de');
    else if(name==='vault')border.material.color.multiplyScalar(.51);
    else if(name==='metro')border.material.color.set('#181c21');
    front.scale.set(scalePrint,photo ? .824:scalePrint,1);
    front.position.y=photo ? .24:0;
    gloss.scale.copy(front.scale);
    gloss.position.y=front.position.y;
    box.scale.z=photo ? .1:1;
    box.position.z=photo ? .175:0;
    spine.visible=!photo;
    units.t.value=x*1.52+phase*.72+.36*wave+lift*2;
    units.accent.value.copy(accent);
    edge.color.copy(flat).lerp(accent,large ? .51:.18+lift*.37);
    light.position.set(2+x*5,4+y*4,5);
    front.material.map=art.front; spine.material.map=art.side;
    renderer.render(scene,camera);
    return true;
  }
  function dispose() {
    for (const key of cache.keys()) forget(key);
    shadow.material.map.dispose();
    const meshes=[box,front,spine,disc,gloss,shadow,border,silk];
    for(const geo of new Set(meshes.map(mesh=>mesh.geometry)))geo.dispose();
    for(const mat of new Set(meshes.map(mesh=>mesh.material)))mat.dispose();
  }
  return {paint,dispose};
}
