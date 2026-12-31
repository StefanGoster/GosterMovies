import * as T from './vendor/three.module.js';
import {featurePose,rail,bindings,librarySizes} from './feature-rail.js';
import {pane,opening,windowParts,windowProjection} from './room-layout.js';
import {resident,studioImage,mill} from './studio-light.js';
import {tones, plate, sunset, walnut, sheet, lightMap, rng} from './set-art.js';

export function texture(image) {
  const map=new T.CanvasTexture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}
const lit=(color,shine=32,extra={})=>new T.MeshPhongMaterial({color,shininess:shine,specular:0x55545c,...extra});
const flat=(color,map=null,other={})=>new T.MeshBasicMaterial({color,map,...other});
function place(parent,object,x=0,y=0,z=0) {
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}
function mesh(p,geo,mat,...pos) {return place(p,new T.Mesh(geo,mat),...pos);}
const box=(p,w,h,d,m,...xyz)=>mesh(p,new T.BoxGeometry(w,h,d),m,...xyz);
const panel=(p,w,h,m,...xyz)=>mesh(p,new T.PlaneGeometry(w,h),m,...xyz);
function soft(p,w,h,ink,x,y,z,shadow=false) {
  return panel(p,w,h,flat('#ffffff',texture(lightMap(ink,shadow)),{
    transparent:true,blending:shadow?T.NormalBlending:T.AdditiveBlending,depthWrite:false,
  }),x,y,z);
}
function strand(p,pts,color,width=.012){
  const path=new T.CatmullRomCurve3(pts.map(xyz=>new T.Vector3(...xyz)));
  return mesh(p,new T.TubeGeometry(path,28,width,5,false),lit(color));
}
function lights(scene,name) {
  const [, ,key,rim]=tones[name];
  place(scene,new T.HemisphereLight(0xfff3e5,0x81776b,1.58));
  const light=place(scene,new T.DirectionalLight(key,2.15),-2,5,3);
  place(scene,new T.DirectionalLight(rim,1.7),6,3,-4);
  return light;
}
// Weather is a single draw call. Particle motion uses a uniform clock. Setting
// reduced motion freezes it and the shared view stops asking for frames.
function atmosphere(scene,name) {
  const random=rng(218),rain=name==='kowloon',snow=name==='north';
  const count=rain?650:snow?245:118,geo=new T.BufferGeometry(),data=[];
  for(let i=0;i<count;i++) {
    const x=(random()-.5)*20,y=(random()-.5)*10,z=random()*3-4;
    data.push(x,y,z);
    if(rain)data.push(x-.025,y-.11-random()*.12,z);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
  const mat=new T.ShaderMaterial({
    uniforms:{clock:{value:0},speed:{value:rain?-5:snow?-.29:.036},ink:{value:new T.Color(tones[name][2])}},
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying float opacity;uniform float clock;uniform float speed;
      void main(){
        vec3 p=position;float a=fract(sin(p.z*135.6)*98.4);
        p.y=mod(p.y+clock*speed*(.62+.65*a)+5.,10.)-5.;
        if(speed> -1.)p.x+=.3*sin(clock*.6+a*45.)+p.y*.1;
        opacity=(.15+.45*a)*(1.-smoothstep(3.8,5.,abs(p.y)));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        gl_PointSize=1.+a*3.;
      }`,
    fragmentShader:`
      varying float opacity;uniform vec3 ink;
      void main(){
        float glow=${rain?'0.48':'1.-smoothstep(.08,.5,distance(gl_PointCoord,vec2(.5)))'};
        gl_FragColor=vec4(ink,opacity*glow);
        #include <colorspace_fragment>
      }`,
  });
  place(scene,rain?new T.LineSegments(geo,mat):new T.Points(geo,mat));
  return mat.uniforms.clock;
}
// The sash is a single instanced draw. Set the exterior well behind the
// wall and let the frame and horizon move at different speeds.
function readingWindow(scene,camera,film,refresh){
  const frame=place(scene,new T.Group()),parts=windowParts();
  const inks={wood:'#985634',iron:'#221814',dark:'#41281e',sash:'#563322',brass:'#eab469',blind:'#bc895e'};
  instanced(frame,new T.BoxGeometry(),lit('#ffe8ca',26),parts.length,(o,i)=>{
    const p=parts[i];
    o.scale.set(p.width,p.height,p.depth);o.rotation.set(p.tilt,0,0);
    o.position.set(p.cx-pane.x,p.cy-pane.y,p.cz-pane.z);
    return inks[p.finish];
  });
  place(scene,new T.HemisphereLight('#fff6de','#916343',1.4));
  place(scene,new T.DirectionalLight('#ffe2bc',1.55),-2,4,6);
  const ready=resident('reading.png');
  const far=panel(scene,1,1,flat('#fff0da',texture(ready||sunset())),0,0,-10.5);
  if(!ready){
    let active=true;
    far.material.addEventListener('dispose',()=>{active=false;});
    studioImage('reading.png').then(image=>{
      if(!image||!active)return;
      far.material.map.dispose();far.material.map.image=image;
      far.material.map.needsUpdate=true;
      refresh?.();
    });
  }
  return (width,x,y)=>{
    const p=windowProjection(width,film.position.x,film.position.y,camera.position.z,x,y);
    frame.position.set(p.cx,p.cy,-6);frame.scale.set(p.sx,p.sy,.58);
    far.position.set(p.skyX,p.skyY,-10.5);far.scale.set(p.skyW,p.skyH,1);
  };
}
export function environment({scene,camera,refresh},name,immersive=false) {
  const cutout=name==='reading'?opening:null;
  const film=panel(scene,1,1,flat('#ffffff',texture(plate(name,cutout)),{alphaTest:cutout?.45:0}),0,0,-6);
  const sash=cutout?readingWindow(scene,camera,film,refresh):null;
  const clock=atmosphere(scene,name);
  const c=sheet(512,256),g=c.createLinearGradient(0,0,512,0);
  const col=tones[name][0];
  g.addColorStop(0,col+(sash?'d6':'ef'));g.addColorStop(.26,col+(sash?'b8':'d7'));g.addColorStop(.58,col+'2a');g.addColorStop(1,col+'07');
  c.fillStyle=g;c.fillRect(0,0,512,256);
  const dim=panel(scene,1,1,flat('#ffffff',texture(c.canvas),{transparent:true,depthWrite:false}),0,0,-.5);
  dim.renderOrder=4;
  const shade=panel(scene,1,1,flat(col,null,{transparent:true,depthWrite:false}),0,0,-.36);
  shade.renderOrder=5;
  return ({aspect,x,y,time,shelf,scroll=0})=>{
    // Camera aligned layers have room to move even on an ultra-wide screen.
    const h=(camera.position.z+6)*2/3;
    const width=Math.max(h*16/9,aspect*h)*1.06;
    film.scale.set(width,width*9/16,1);
    film.position.x=-x*.12;film.position.y=y*.11+Math.min(1,scroll)*.06;
    if(sash){
      if(immersive)film.position.x+=Math.max(0,Math.min((width-aspect*h)*.5-.18,width*.338-aspect*h*.18));
      sash(width,x,y);
    }
    clock.value=time;
    dim.visible=!immersive&&aspect>.95&&!shelf;
    dim.scale.set(aspect*7.4,7.4,1);shade.scale.copy(dim.scale);
    shade.material.opacity=immersive?.045:shelf?.79:aspect<.95?.49:Math.min(.77,.05+scroll*.62);
  };
}
function spine(item,number,ink,paper) {
  // The foil trim follows the light along the binding.
  const c=sheet(112,1024);
  c.fillStyle=paper;c.fillRect(0,0,112,1024);
  c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
  c.font='700 36px Georgia';c.fillText(String(number).padStart(2,'0'),56,84,96);
  for(const y of [40,122,901,972])c.fillRect(19,y,74,1.5);
  c.font='bold 28px Consolas,monospace';c.fillText(item.year||'GM',56,938,83);
  c.translate(56,154);c.rotate(Math.PI/2);c.textAlign='left';
  c.font='600 48px Segoe UI, sans-serif';c.fillText(item.title,0,1,711);
  c.resetTransform();
  const bounce=c.createLinearGradient(0,0,0,1024);
  bounce.addColorStop(0,'#ffefc928');bounce.addColorStop(.31,'#0000');
  bounce.addColorStop(.8,'#30170009');bounce.addColorStop(.98,'#1c070867');bounce.addColorStop(1,'#000a');
  c.fillStyle=bounce;c.fillRect(0,0,112,1024);
  const reflection=c.createLinearGradient(0,0,112,0);
  for (const [offset,color] of [[0,'#0009'],[.05,'#fff4'],[.18,'#ffffff10'],[.7,'#0000'],[.91,'#52331840'],[1,'#000a']])reflection.addColorStop(offset,color);
  c.fillStyle=reflection;c.fillRect(0,0,112,1024);
  return texture(c.canvas);
}
// The same physical object can face out, reveal the printed binding, or sit
// between the other cases. The image remains in its original 2:3 ratio.
export function caseModel(parent,item,name,ordinal=item.index+1) {
  const g=place(parent,new T.Group()),number=item.index;
  g.userData.pick=number;
  const paper=name==='reading'||name==='dossier',photos=name==='dossier';
  const fabric=['#edb25d','#c37142','#f7dab0','#edb569','#d9915a','#ead0a4','#ecac83','#dba553'];
  const hue=paper?fabric[ordinal%fabric.length]:tones[name][ordinal%2+2];
  const edge=lit(paper?'#583629':'#261a10',60);
  const side=spine(item,ordinal,paper?'#361e0f':hue,paper?hue:'#291a10');
  box(g,2.07,3.09,.306,edge,0,0,-.01);
  const binding=panel(g,.302,3.067,flat('#ffffff',side),-1.037,0,-.01);
  binding.rotation.y=-Math.PI/2;
  const mat=flat('#fff',item.map);
  if(photos)box(g,2.18,3.35,.03,flat('#e9dfc8'),0,-.06,.143);
  panel(g,2,3,mat,0,0,.16);
  const reflection=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{tilt:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
      varying vec2 v; uniform float tilt;
      void main(){
        float d=abs(v.x+.56*v.y-.7-tilt*.62);
        float s=pow(max(0.,1.-d),10.)*.105;
        float rim=smoothstep(.485,.5,abs(v.x-.5));
        s+=.22*rim+.27*(1.-smoothstep(.0,.008,abs(v.x-.021)));
        gl_FragColor=vec4(.98,.98,1.,s);
      }`,
  });
  panel(g,2,3,reflection,0,0,.165).renderOrder=1;
  if(photos){
    mesh(g,new T.SphereGeometry(.085,14,10),lit('#cc3221',85),.08,1.507,.227);
  }
  return {g,mat,sheen:reflection.uniforms.tilt,binding};
}
function lamp(parent,x,top,z,scale,ceiling) {
  const g=place(parent,new T.Group(),x,top,z);
  const brass=lit('#c88c4b',76),black=lit('#131010',50);
  const neck=(ceiling-top)/scale-.38;
  mesh(g,new T.CylinderGeometry(.137,.109,neck,20),brass,0,.38+neck/2,0);
  const shade=new T.LatheGeometry([[.1,.41],[.24,.29],[.73,.035],[.79,-.005],[.795,-.055],[.77,-.061],[.75,-.03],[.1,.36]].map(([x,y])=>new T.Vector2(x,y)),54);
  black.side=T.DoubleSide;
  mesh(g,shade,black);
  mesh(g,new T.TorusGeometry(.786,.016,8,64),brass,0,-.052,0).rotation.x=Math.PI/2;
  mesh(g,new T.CircleGeometry(.776,54),flat('#ffe6b6',null,{side:T.DoubleSide}),0,-.058,0).rotation.x=Math.PI/2;
  mesh(g,new T.SphereGeometry(.14,18,10),flat('#ffffde'),0,-.032,0);
  soft(g,3.7,1.36,'#ffcb78',0,-.19,.1);
  place(g,new T.PointLight('#ffc36a',4.5,6),0,-.25,.3);
  g.scale.setScalar(scale);
  return g;
}
function foot(parent,ink,wood,w,y,z){
  const board=wood?lit('#fff3e3',16,{map:texture(walnut())}):lit('#2f2219',46);
  box(parent,w,.16,1.92,board,0,y,z);
  box(parent,w+.04,.05,1.98,lit(wood?'#a56e42':'#282434',43),0,y+.089,z);
  if(!wood)box(parent,w,.016,.017,flat(ink),0,y+.099,z+1);
  box(parent,w-.13,.08,1.82,board,0,y-.118,z);
  box(parent,w-.27,.04,1.79,board,0,y-.172,z);
  if(!wood)box(parent,w-.13,.018,.026,flat(ink),0,y-.045,z+.965);
}
function instanced(parent,geo,mat,count,pose){
  const batch=place(parent,new T.InstancedMesh(geo,mat,count));
  const dummy=new T.Object3D();
  for(let i=0;i<count;i++){
    const color=pose(dummy,i);
    dummy.updateMatrix();batch.setMatrixAt(i,dummy.matrix);
    if(color)batch.setColorAt(i,new T.Color(color));
  }
  return batch;
}
// Props share geometry and material per run. No shadow-map or postprocess
// pass is needed, even with hundreds of bulbs or many labelled cases.
// The shelf, end stiles and coving meet along their inside faces. A single
// instanced set of cloth bindings stands on the same deck as the cases.
function library(parent,wide,r,refresh){
  const a=librarySizes(wide);
  const {base,ceiling,post,depth,centre}=a;
  const maple=resident('walnut.jpg');
  const grain=texture(maple||walnut());
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  if(!maple){
    let live=true;
    grain.addEventListener('dispose',()=>{live=false;});
    studioImage('walnut.jpg').then(img=>{
      if(img&&live){
        // Immutable GPU storage has the dimensions of the procedural map.
        // Release it before switching to the larger veneer photograph.
        grain.dispose();grain.image=img;grain.needsUpdate=true;refresh?.();
      }
    });
  }
  const outer=lit('#d5a988',12,{map:grain});
  const surface=lit('#fff0ca',14,{map:grain});
  const back=lit('#754d37',6,{map:grain});
  const brass=lit('#e4b777',62),edge=lit('#52331b',13);
  const wood=(w,h,d,m,x,y,z)=>mill(box(parent,w,h,d,m,x,y,z),y*.203+.35+x*.031);
  const length=2*post+.436,mid=(base+ceiling)/2,height=ceiling-base;
  wood(length,.2,depth,surface,0,base-.1,centre);
  wood(length-.112,.074,depth-.096,outer,0,base-.237,centre);
  box(parent,length,.013,.008,brass,0,base-.052,rail.tip+.004);
  box(parent,length,.012,.008,edge,0,base-.161,rail.tip+.004);
  wood(length+.12,.208,depth+.056,outer,0,ceiling+.104,centre);
  wood(length+.21,.066,depth+.165,surface,0,ceiling+.241,centre);
  box(parent,length+.12,.016,.01,brass,0,ceiling+.135,rail.tip+.033);
  wood(2*post+.24,height,.11,back,0,mid,a.backCentre);
  for(const sign of [-1,1]){
    const x=sign*(post+.06);
    const postDepth=rail.tip-.14-a.wall;
    const stile=wood(height,.12,postDepth,outer,x,mid,a.wall+postDepth/2);
    stile.rotation.z=Math.PI/2;
    box(parent,.019,height,.01,brass,x,mid,rail.tip-.135);
    lamp(parent,sign*(wide?3.55:2.69),a.lampY,.343,a.lampScale,ceiling);
  }
  // Cloth grain, curved spines and fine foil stamps on the books beyond.
  const c=sheet(128,768),g=c.createLinearGradient(0,0,128,0);
  for(const [n,col] of [[0,'#684137'],[.06,'#956e52'],[.16,'#fff1dd'],[.44,'#ebcbaa'],[.86,'#b38f73'],[1,'#442720']])g.addColorStop(n,col);
  c.fillStyle=g;c.fillRect(0,0,128,768);
  for(let i=0;i<948;i++){
    c.fillStyle=r()>.5?'#170e081f':'#fff7c714';c.fillRect(r()*128,r()*768,1,2+r()*39);
  }
  for(const y of [24,35,93,103,563,573,696,728]){
    c.fillStyle='#4018099e';c.fillRect(0,y+3,128,6);
    c.fillStyle='#fff3b6';c.fillRect(0,y,128,3);
  }
  c.fillStyle='#fff5c9';c.textAlign='center';c.font='40px Georgia';c.fillText('✦',64,84);
  const colours=['#865034','#9e5531','#60312b','#755339','#405035','#4a372e','#944331'];
  instanced(parent,new T.BoxGeometry(),lit('#fff4de',7,{map:texture(c.canvas)}),a.n,(o,i)=>{
    const h=2.08+r()*1.15;
    o.scale.set(.229+r()*.023,h,bindings.front-bindings.back);
    o.position.set(a.first+i*bindings.pitch,base+h*.5,(bindings.back+bindings.front)*.5);
    return colours[i%colours.length];
  });
  const glow=soft(parent,5.1,.31,'#ffba59',0,ceiling-.08,.56);
  glow.material.opacity=.47;
}

// Evaluate three soft contact shadows directly on the bounded top face.
// The footprints follow the yaw and scale even during fast re-selection.
// One transparent pass stays inside the wood and requires no shadow map.
function contact(parent,name){
  const wood=name==='reading',rear=wood?rail.rear:-.99,front=rail.tip;
  const slots=Array.from({length:3},()=>new T.Vector4(100,0,1,0));
  const mesh=panel(parent,wood?7.936:7.94,front-rear,new T.ShaderMaterial({
    uniforms:{feet:{value:slots},centre:{value:(front+rear)/2},wood:{value:wood}},
    transparent:true,depthWrite:false,
    vertexShader:`
      uniform float centre;
      varying vec2 at;
      void main(){
        at=vec2(position.x,centre-position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec4 feet[3];
      uniform bool wood;
      varying vec2 at;
      void main(){
        float dark=0.;
        if(wood){
          dark=.68*smoothstep(.34,1.15,-at.y)+.6*smoothstep(3.05,3.78,abs(at.x));
        }
        for(int i=0;i<3;i++){
          vec2 pos=at-feet[i].xy;
          vec2 axis=feet[i].zw;
          vec2 local=vec2(dot(pos,axis),dot(pos,vec2(-axis.y,axis.x)));
          vec2 b=abs(local)-vec2(1.01,.146);
          float d=length(max(b,vec2(0.)));
          float value=.52*exp(-d*13.)+.41*exp(-d*3.4);
          dark=1.-(1.-dark)*(1.-value);
        }
        gl_FragColor=vec4(.048,.016,.006,clamp(dark,0.,.96));
      }`,
  }),0,rail.deck+.0018,(front+rear)/2);
  mesh.rotation.x=-Math.PI/2;
  return {
    reset(){for(const p of slots)p.x=100;},
    place(i,p){slots[i]?.set(p.cx,p.cz,Math.cos(p.yaw)/p.scale,-Math.sin(p.yaw)/p.scale);},
  };
}
export function furniture(parent,name,wide=false,refresh) {
  const [, ,ink,trim]=tones[name],r=rng(1581);
  const props=place(parent,new T.Group());
  const animations=[];
  const add=(fn)=>animations.push(fn);
  const floor=wide?-1.65:rail.deck-.114;
  const side=wide?5.08:3.81;
  const breadth=side*2+.32;
  if(name==='reading'){
    library(props,wide,r,refresh);
  } else if(name==='punchline'){
    foot(props,ink,false,breadth,floor,.03);
    const arch=place(props,new T.Group(),0,-.76,-1.36);
    const bezel=mesh(arch,new T.TorusGeometry(3.64,.185,12,96),lit('#bd7032',72));
    bezel.scale.x=side/3.64;
    const light=instanced(arch,new T.SphereGeometry(.082,10,7),flat('#fff1b0'),68,(o,i)=>{
      const a=Math.PI*2*i/68;o.position.set(side*Math.cos(a),3.64*Math.sin(a),.165);
    });
    add(t=>{light.material.color.setRGB(1,.85+.12*Math.cos(3.1*t),.5);});
    for(const k of [-1,1]){
      const xx=k*(side-.21);
      box(props,.48,.14,.57,lit('#573221'),xx,floor+.018,1.223);
      const group=place(props,new T.Group(),xx,floor+.268,1.289);
      // Short brass footlights and their cones of light.
      mesh(group,new T.CylinderGeometry(.19,.18,.36,24),lit('#553733'));
      mesh(group,new T.CylinderGeometry(.157,.157,.02,24),flat('#fff4d1'),0,.184,0);
      soft(group,.9,1.1,'#ffb453',0,.35,.04);
      const beam=mesh(group,new T.CylinderGeometry(.68,.12,4.2,18,1,true),flat('#ffdc86',null,{transparent:true,opacity:.046,depthWrite:false}),0,2.24,0);
      add(t=>{const a=k*(.23+.14*Math.sin(t*.62));beam.position.x=-2*Math.sin(a);beam.rotation.z=a;});
    }
  } else if(name==='kowloon'){
    foot(props,ink,false,breadth,floor,0);
    for(let i=0;i<5;i++){
      const k=i%2?1:-1, x=k*(side-.24-i*.11),z=-1-i*.7,m=flat(k>0?ink:trim);
      const rail=box(props,.047,7,.055,m,x,0,z);rail.rotation.z=-.22;
      soft(rail,1.6,8,k>0?ink:trim,0,0,-.1).material.opacity=.48;
      add(t=>{rail.position.y=.25*Math.sin(t*1.4+i);});
    }
    const bar=box(props,.56,.04,.045,flat('#ffffcd'),0,floor-.045,1);
    soft(bar,2.2,.44,'#ffd382',0,0,.01);
    add(t=>{bar.position.x=Math.sin(t)*side*.9;});
  } else if(name==='dossier'){
    if (wide) foot(props,ink,true,breadth,floor,-.22);
    const brass=lit('#db9661',72);
    for(let i=0;i<7;i++){
      const x=side*(i/3-1);
      const y=1.96+Math.cos(i*5)*.4;
      mesh(props,new T.SphereGeometry(.1,20,12),brass,x,y,-1.02);
      strand(props,[[x,y,-1.04],[x*.74,.4,-1.11],[Math.sin(i+1)*3.45,-1.92,-1.02]],'#d33a2f',.026);
    }
    const loupe=place(props,new T.Group(),side-.95,-1.27,wide?-1.2:1.52);
    mesh(loupe,new T.TorusGeometry(.4,.046,10,40),brass);
    mesh(loupe,new T.CircleGeometry(.37,40),flat('#ffba76',null,{transparent:true,opacity:.16}));
    mesh(loupe,new T.CylinderGeometry(.054,.076,.87,16),lit('#2c1611'),0,-.8,0);
    loupe.rotation.z=.91;
    add((t,x)=>{loupe.position.y=-1.24+.06*Math.cos(t)+.12*x;});
  } else if(name==='north'){
    const base=mesh(props,new T.CylinderGeometry(side*.94,side*.8,.29,11),lit('#babe82',76),0,floor-.24,0);
    base.scale.z=.41;
    instanced(props,new T.ConeGeometry(1,1,5,1),lit('#fff3c4',48),34,(o,i)=>{
      const h=r()*.89+.4;
      o.position.set(side*(i/17-1),floor-h*.5,-r()*.5);
      o.scale.set(.37,h,.39);o.rotation.set(.05,r(),Math.PI);
      return i%2?'#f9b77c':'#ab7044';
    });
    const band=place(props,new T.Group(),0,-.31,-3.45);
    for(let k=0;k<4;k++){
      const hoop=mesh(band,new T.TorusGeometry(3.15+k*.14,.017,6,88),flat(k%2?ink:trim));
      hoop.scale.y=.5+k*.03;hoop.rotation.set(.2,k*.14,k*.22-.31);
    }
    add((t,x)=>{band.rotation.z=.18*Math.sin(t*.35)+.11*x;});
  } else {
    const ring=place(props,new T.Group(),0,0,-5.1);
    ring.scale.set(1.36,1.16,.61);
    for(let i=0;i<3;i++){
      const orbit=mesh(ring,new T.TorusGeometry(3.7+i*.21,.023,9,90),lit(ink,96));
      orbit.rotation.set(1.05+i*.21,.55-i*.3,i*.3);
    }
    const pearls=instanced(ring,new T.SphereGeometry(1,18,11),lit('#fff0e6',100),17,(o,i)=>{
      const a=i*2.4;
      o.scale.setScalar(.061+r()**3*.37);o.position.set(Math.sin(a)*3.95,Math.cos(a)*2.44,r()*1.9);
      return i%2?ink:trim;
    });
    add((t,x)=>{ring.rotation.z=.3*Math.sin(t*.32)+.26*x;pearls.rotation.y=.15*Math.sin(t*.6);});
  }
  return (t,x,y)=>animations.forEach(fn=>fn(t,x,y));
}
export function studio(scene,name){
  const source=lights(scene,name);
  return (x,y)=>source.position.set(-2+x*4,5-y*2,4);
}
function showcase({scene,items,redraw},name){
  const illuminate=studio(scene,name);
  const root=place(scene,new T.Group());
  const update=furniture(root,name,false,redraw);
  const shade=['reading','kowloon','punchline'].includes(name)?contact(root,name):null;
  const prints=items.map(item=>caseModel(root,item,name));
  const n=items.length,lifts=new Float32Array(n);
  return ({aspect,cursor,x,y,hover,time,reduced,dt=16})=>{
    root.scale.setScalar(Math.min(1,aspect/1.52));
    root.rotation.set(.025+y*.032,-.07*x,.003*x);
    illuminate(x,y);update(time,x,y);
    shade?.reset();let slot=0;
    prints.forEach(({g,mat,sheen},i)=>{
      lifts[i]=reduced?0:T.MathUtils.lerp(lifts[i],i===hover?1:0,1-Math.exp(-dt/69));
      const p=featurePose(name,i,n,cursor,{x,raise:lifts[i],time,reduced});
      g.visible=p.visible;
      if(!p.visible)return;
      shade?.place(slot++,p);
      g.scale.setScalar(p.scale);
      g.position.set(p.cx,p.cy,p.cz);
      g.rotation.set(0,p.yaw,p.roll);
      mat.color.setScalar(.64+.36*p.focus);
      sheen.value=x+p.aim*.45;
    });
  };
}
export function stage(name) {
  return {environment:data=>environment(data,name),createScene:data=>showcase(data,name)};
}
