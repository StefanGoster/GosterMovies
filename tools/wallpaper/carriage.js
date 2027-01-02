import * as T from './vendor/three.module.js';
import {deskDefaults,readArrangement,slide} from './table-motion.js';
import {studioImage} from './studio-light.js';

// Distinct reflected sight line through the window, not a photograph of
// another carriage. Only the actual physical objects are present in this pass.
// A second, softer ghost is added in the glass shader for the second pane.
export function reflection(eye,things,base){
  const mirror=eye.clone(),at=new T.Vector3();
  const plane=-.018;
  function align(){
    mirror.position.copy(eye.position);
    mirror.position.z=2*plane-eye.position.z;
    at.set(0,0,-1).applyQuaternion(eye.quaternion);at.z=-at.z;
    mirror.lookAt(at.add(mirror.position));mirror.updateMatrixWorld();
    if(mirror.fov!==eye.fov){mirror.fov=eye.fov;mirror.updateProjectionMatrix();}
  }
  const buffer=new T.WebGLRenderTarget(864,486,{depthBuffer:true});
  const color=new T.Color();
  let last=-10;
  return {map:buffer.texture,update(renderer,time,move,show){
    if(!show){last=-10;return;}
    // Small reflections only change when the objects or lighting move.
    if(time>=last&&time-last<(move?1/32:1/12)&&!(time===last&&move))return;
    last=time;align();
    const target=renderer.getRenderTarget(),clear=renderer.autoClear,opacity=renderer.getClearAlpha();
    renderer.getClearColor(color);
    try{
      renderer.autoClear=false;renderer.setRenderTarget(buffer);
      renderer.setClearColor(0,0);renderer.clear();
      renderer.render(base,mirror);renderer.render(things,mirror);
    }finally{
      renderer.setRenderTarget(target);renderer.autoClear=clear;renderer.setClearColor(color,opacity);
    }
  },dispose(){buffer.dispose();}};
}

export async function veneers(){
  if(!window.gosterMaterials?.['walnut.jpg'])return [];
  const images=await Promise.all(['walnut.jpg','walnut-grain.jpg','walnut-finish.jpg'].map(name=>studioImage(name)));
  if(images.some(image=>!image))return [];
  return images.map(image=>{
    const t=new T.Texture(image);t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=8;t.needsUpdate=true;return t;
  });
}

// A varnished live slab. Shallow inlays follow the radius of each corner.
// The bevel is cut into the geometry so even the reflected edge has depth.
export function writingTable(add,base,vertex,uniforms,wood){
  const shape=new T.Shape(),w=.635,h=.258,R=.042;
  shape.moveTo(-w+R,-h);shape.lineTo(w-R,-h);
  shape.absarc(w-R,-h+R,R,-Math.PI/2,0,false);
  shape.lineTo(w,h-R);shape.absarc(w-R,h-R,R,0,Math.PI/2,false);
  shape.lineTo(-w+R,h);shape.absarc(-w+R,h-R,R,Math.PI/2,Math.PI,false);
  shape.lineTo(-w,-h+R);shape.absarc(-w+R,-h+R,R,Math.PI,1.5*Math.PI,false);
  shape.closePath();
  const slab=new T.ExtrudeGeometry(shape,{depth:.021,curveSegments:10,bevelEnabled:true,
    bevelThickness:.005,bevelSize:.005,bevelSegments:6}).rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({uniforms:{...uniforms,wood:{value:wood[0]},relief:{value:wood[1]},finish:{value:wood[2]}},
    defines:wood.length?{VENEER:1}:{},vertexShader:vertex,fragmentShader:polish});
  const panel=add(base,slab,material);
  panel.position.set(.178,.832,.301);
  return panel;
}
const polish=`
uniform sampler2D wood,relief,finish,illumination,cleanFloor;
uniform float sunSide,phase;
uniform vec4 room,hearth;
varying vec3 surfacePoint,normalM;
varying vec4 clipPoint;
float saturate(float v){return clamp(v,0.,1.);}
void main(){
  vec3 p=surfacePoint;
  vec2 u=vec2(p.x+.365,p.z-.043);
  vec2 v=clipPoint.xy/clipPoint.w*.5+.5;
  vec3 visibility=texture2D(illumination,v).rgb;
  vec3 normal=normalize(normalM);
  vec2 coords=u*vec2(.795,.86)+vec2(.044,.342);
  #ifdef VENEER
    vec3 albedo=texture2D(wood,coords).rgb;
    vec3 detail=texture2D(relief,coords).xyz-.5;
    float rough=texture2D(finish,coords).r;
    normal=normalize(normal+.061*vec3(detail.x,0.,-detail.y));
  #else
    vec3 albedo=texture2D(cleanFloor,vec2(.175+.635*u.x,.703-u.y*1.26)).rgb;
    float rough=.41;
  #endif
  vec2 a=abs(p.xz-vec2(.178,.301))-vec2(.593,.216);
  float edge=.042-(min(max(a.x,a.y),0.)+length(max(a,0.)));
  float top=smoothstep(.14,.98,normal.y);
  float outline=smoothstep(-.005,.001,edge);
  float line=min(abs(edge-.018)-.00118,abs(edge-.0227)-.00045);
  float px=max(.00008,fwidth(edge)*.54);
  float brass=(1.-smoothstep(-px,px,line))*top;
  float kerf=(1.-smoothstep(-px,px,line-.00078))*top;
  vec3 view=normalize(cameraPosition-p);
  vec3 r=reflect(-view,normal);
  float flare=exp(-8.*abs(r.x-.263*sunSide))*smoothstep(.36,.99,-r.z);
  float frost=1.-abs(dot(normal,view));
  float rim=pow(max(0.,frost),3.);
  float day=room.x*visibility.r*(1.-.34*room.z);
  float lamp=1.-.61*day;
  float leak=visibility.b;
  float pool=exp(-length((p.xz-vec2(.28,.13))*vec2(2.97,4.1)));
  float beam=.82+.18*sin(phase*9.+p.x*2.);
  float lit=(.47+.77*day*beam+.29*lamp*pool+.25*leak)*(1.-.35*visibility.g);
  vec3 stain=pow(max(vec3(.008),albedo),vec3(1.38,1.49,1.54))*vec3(.67,.59,.539);
  float tint=room.w;
  stain=mix(stain,stain*vec3(.56,.59,.7),max(0.,tint-1.));
  stain=mix(stain,albedo*vec3(.946,.855,.771),max(0.,1.-tint));
  vec3 paper=stain*(.42+.57*top+.19*outline);
  vec3 frame=vec3(.188,.099,.041)*(.45+.65*top);
  paper=mix(frame,paper,.32+.68*smoothstep(.002,.009,edge));
  paper*=1.-.68*kerf;
  paper=mix(paper,vec3(.77,.537,.286)*(.69+.31*beam),brass);
  vec3 highlight=vec3(1.,.747,.47);
  float clean=(.965-.44*rough);
  vec3 spec=highlight*(.15*rim+.083*flare*day+.029*lamp*pool)*clean;
  spec+=vec3(.19,.143,.098)*exp(-abs(r.z+.53)*11.)*day*clean;
  spec+=vec3(1.,.661,.34)*(brass*(.067+.32*flare*day)+.089*lamp*pool+leak*.16);
  spec+=vec3(.48,.336,.23)*(1.-top)*exp(-abs(normal.y-.787)*28.);
  // Image of the glowing bottle in a satin finish. A wider reflection
  // from the varnish sits underneath the crisp strip on the inlay.
  vec3 delta=hearth.xyz-p;
  float dist=length(delta.xz);
  float warmth=hearth.w/(1.+9.7*dist*dist);
  float band=pow(max(0.,dot(r,normalize(delta))),mix(510.,37.,rough));
  vec3 hue=vec3(1.,.403,.142);
  spec+=top*warmth*hue*(.065+(.81-.54*rough)*band+.126*brass);
  float touch=1.-smoothstep(.064,.078,dist);
  float glow=warmth*(.82+.05*sin(phase*20.-dist*7.));
  vec3 litWood=paper*lit+spec+glow*top*hue*(.73*albedo+.166);
  litWood*=1.-.68*touch*step(.001,hearth.w);
  gl_FragColor=vec4(litWood,1.);
}`;

const positionKey='carriage-objects-v1';
const bounds={camera:[.074,.080,.081],cup:[.074,.073,.074],ticket:[.096,.002,.053]};
const ids={cup:'takeTime',ticket:'boarding',camera:'camera'};
export function movable(camera,controls,wake){
  let layout;
  try{layout=readArrangement(JSON.parse(localStorage.getItem(positionKey)));}catch{layout=deskDefaults();}
  let drag,dirty=true;
  const surface=new T.Plane(new T.Vector3(0,1,0),-.858),ray=new T.Raycaster(),uv=new T.Vector2();
  const point=new T.Vector3();
  function intersect(e){
    ray.setFromCamera(uv.set(e.clientX*2/innerWidth-1,1-e.clientY*2/innerHeight),camera);
    return ray.ray.intersectPlane(surface,point);
  }
  function sync(){
    if(!controls)return;
    // Project the objects back into the input overlay. Only send on drop,
    // resize or reset. Native mouse capture stays put for the full drag.
    for(const [key,id] of Object.entries(ids)){
      const item=document.getElementById(id),p=layout[key];
      const [dx,dy,dz]=bounds[key];
      let left=1,top=1,right=0,bottom=0;
      for(const i of [-1,1])for(const j of [0,1])for(const k of [-1,1]){
        point.set(p.x+i*dx,.858+j*dy,p.z+k*dz).project(camera);
        const x=(1+point.x)*.5,y=(1-point.y)*.5;
        left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);
      }
      item.style.left=left*100+'%';item.style.width=(right-left)*100+'%';
      item.style.top=top*100+'%';item.style.height=(bottom-top)*100+'%';
      item.dataset.slide='';
    }
    controls.setArea();
  }
  function end(cancel=false){
    if(!drag)return;
    if(cancel)layout[drag.key]=drag.start;
    if(drag.moved&&!cancel){
      controls.motion.suppress=drag.key;
      const released=drag.key;
      setTimeout(()=>{if(controls.motion.suppress===released)controls.motion.suppress='';},0);
      try{localStorage.setItem(positionKey,JSON.stringify(layout));}catch{}
    }
    drag.node.removeAttribute('data-carry');
    drag=null;dirty=true;sync();wake();
  }
  if(controls){
    const opts={signal:controls.signal};
    for(const [key,id] of Object.entries(ids)){
      const node=document.getElementById(id);
      node.addEventListener('pointerdown',e=>{
        if(drag||e.button!==0||controls.motion[key]<1.15||!intersect(e))return;
        const p=layout[key];
        drag={node,key,id:e.pointerId,start:{...p},x:p.x-point.x,z:p.z-point.z,px:e.clientX,py:e.clientY,moved:false};
        if(e.isTrusted&&node.setPointerCapture)try{node.setPointerCapture(e.pointerId);}catch{}
      },opts);
      node.addEventListener('pointermove',e=>{
        if(!drag||drag.node!==node||e.pointerId!==drag.id||!intersect(e))return;
        if(!drag.moved&&Math.hypot(e.clientX-drag.px,e.clientY-drag.py)<9)return;
        drag.moved=true;node.dataset.carry='';
        if(slide(layout,key,point.x+drag.x,point.z+drag.z)){dirty=true;wake();}
      },opts);
      node.addEventListener('pointerup',e=>{if(e.pointerId===drag?.id)end();},opts);
      node.addEventListener('pointercancel',()=>end(true),opts);
    }
    window.addEventListener('resize',sync,opts);
    window.addEventListener('storage',event=>{
      if(event.key!==positionKey)return;
      end(true);
      try{layout=readArrangement(JSON.parse(event.newValue));}catch{layout=deskDefaults();}
      dirty=true;sync();wake();
    },opts);
    controls.signal.addEventListener('abort',()=>{
      for(const id of Object.values(ids)){
        const node=document.getElementById(id);if(!node)continue;
        for(const prop of ['left','width','top','height'])node.style[prop]='';
        delete node.dataset.slide;delete node.dataset.carry;
      }
    },{once:true});
    sync();
  }
  return {sync,get layout(){return layout;},get dragging(){return drag?.key;},change(){const before=dirty;dirty=false;return before;}};
}
