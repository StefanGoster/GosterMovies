import * as T from './vendor/three.module.js';
import {tones, plate, walnut, sheet, lightMap, rng} from './set-art.js';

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
export function environment({scene,camera},name,immersive=false) {
  const film=panel(scene,1,1,flat('#ffffff',texture(plate(name))),0,0,-6);
  const clock=atmosphere(scene,name);
  const c=sheet(512,256),g=c.createLinearGradient(0,0,512,0);
  const col=tones[name][0];
  g.addColorStop(0,col+'ef');g.addColorStop(.26,col+'d7');g.addColorStop(.58,col+'2a');g.addColorStop(1,col+'07');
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
  const edge=lit(paper?'#583629':'#191b27',60);
  const side=spine(item,ordinal,paper?'#361e0f':hue,paper?hue:'#151727');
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
  const shadow=soft(g,2.8,.24,'#000000',0,-1.525,-.1,true);
  shadow.rotation.x=-1.44;
  return {g,mat,shadow,sheen:reflection.uniforms.tilt,binding};
}
function lamp(parent,x,top,z,scale) {
  const g=place(parent,new T.Group(),x,top,z);
  const brass=lit('#c88c4b',76),black=lit('#131010',50);
  mesh(g,new T.CylinderGeometry(.021,.021,2.2,10),black,0,1.26,0);
  mesh(g,new T.CylinderGeometry(.122,.095,.45,20),brass,0,.48,0);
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
  const board=wood?lit('#fff3e3',16,{map:texture(walnut())}):lit('#242035',46);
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
export function furniture(parent,name,wide=false) {
  const [, ,ink,trim]=tones[name],r=rng(1581);
  const props=place(parent,new T.Group());
  const animations=[];
  const add=(fn)=>animations.push(fn);
  const floor=wide?-1.65:-2.12;
  const side=wide?5.08:3.81;
  const breadth=side*2+.32;
  if(name==='reading'){
    foot(props,ink,true,breadth,floor,0);
    const walnutMat=lit('#cda78b',12,{map:texture(walnut())});
    const back=box(props,breadth- .12,4.78,.14,lit('#4e2e20',5,{map:texture(walnut())}),0,floor+2.37,-1.65);
    back.rotation.z=0;
    for(const x of [-side,side]){
      const post=box(props,4.91,.12,2.04,walnutMat,x,floor+2.33,-.41);
      post.rotation.z=Math.PI*.5;
      box(props,.031,4.62,.04,lit('#bd9353'),x+.006,floor+2.3,.61);
    }
    foot(props,ink,true,breadth+.14,floor+4.73,-.39);
    // Rows of old paperbacks beyond the illuminated picks.
    instanced(props,new T.BoxGeometry(),lit('#bca181',8),wide?39:28,(o,i)=>{
      const h=1.92+r()*1.37;
      o.scale.set(.222+r()*.048,h,.48);
      o.position.set(-side+.22+i*.256,floor+.12+h*.5,-1.29);
      return ['#4b2521','#815139','#462624','#4d3526','#392f24','#252d28'][i%6];
    });
    instanced(props,new T.BoxGeometry(),lit('#bf8b51'),wide?78:56,(o,i)=>{
      o.position.set(-side+.22+Math.floor(i/2)*.256,floor+.48+(i%2)*.137,-1.039);
      o.scale.set(.207,.018,.01);
    });
    const pendant=lamp(props,wide?-3.55:-2.66,wide?2.37:2.27,.76,wide?.96:.76);
    // Keep this lamp above the actual cases, not in the selectable area.
    add(t=>{pendant.rotation.z=Math.sin(t*.63)*.019;});
    const pendant2=lamp(props,wide?3.55:2.66,wide?2.37:2.27,.76,.72);
    add(t=>{pendant2.rotation.z=-Math.sin(t*.55)*.016;});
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
      const group=place(props,new T.Group(),k*(side-.21),floor+.23,0);
      // Short brass footlights and their cones of light.
      mesh(group,new T.CylinderGeometry(.19,.18,.36,24),lit('#553733'));
      mesh(group,new T.CylinderGeometry(.157,.157,.02,24),flat('#fff4d1'),0,.184,0);
      soft(group,.9,1.1,'#ffb453',0,.35,.04);
      const beam=mesh(group,new T.CylinderGeometry(.68,.12,4.2,18,1,true),flat('#ffdc86',null,{transparent:true,opacity:.046,depthWrite:false}),0,2.24,0);
      add(t=>{const a=k*(.23+.14*Math.sin(t*.62));beam.position.x=-2*Math.sin(a);beam.rotation.z=a;});
    }
  } else if(name==='kowloon'){
    foot(props,ink,false,breadth,floor,-.2);
    for(let i=0;i<5;i++){
      const k=i%2?1:-1, x=k*(side-.24-i*.11),z=-1-i*.7,m=flat(k>0?ink:trim);
      const rail=box(props,.047,7,.055,m,x,0,z);rail.rotation.z=-.22;
      soft(rail,1.6,8,k>0?ink:trim,0,0,-.1).material.opacity=.48;
      add(t=>{rail.position.y=.25*Math.sin(t*1.4+i);});
    }
    const bar=box(props,.56,.04,.045,flat('#ffffcd'),0,floor-.045,1);
    soft(bar,2.2,.44,'#4df4ff',0,0,.01);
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
    const loupe=place(props,new T.Group(),side-.95,-1.27,wide?-1.2:1.08);
    mesh(loupe,new T.TorusGeometry(.4,.046,10,40),brass);
    mesh(loupe,new T.CircleGeometry(.37,40),flat('#8ed9f4',null,{transparent:true,opacity:.16}));
    mesh(loupe,new T.CylinderGeometry(.054,.076,.87,16),lit('#2c1611'),0,-.8,0);
    loupe.rotation.z=.91;
    add((t,x)=>{loupe.position.y=-1.24+.06*Math.cos(t)+.12*x;});
  } else if(name==='north'){
    const base=mesh(props,new T.CylinderGeometry(side*.94,side*.8,.29,11),lit('#7ccecb',76),0,floor-.24,0);
    base.scale.z=.41;
    instanced(props,new T.ConeGeometry(1,1,5,1),lit('#bbfaf7',48),34,(o,i)=>{
      const h=r()*.89+.4;
      o.position.set(side*(i/17-1),floor-h*.5,-r()*.5);
      o.scale.set(.37,h,.39);o.rotation.set(.05,r(),Math.PI);
      return i%2?'#91afda':'#449aab';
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
function showcase({scene,items},name){
  const illuminate=studio(scene,name);
  const root=place(scene,new T.Group());
  const update=furniture(root,name);
  const prints=items.map(item=>caseModel(root,item,name));
  const n=items.length;
  return ({aspect,cursor,x,y,hover,time,reduced})=>{
    root.scale.setScalar(Math.min(1,aspect/1.52));
    root.rotation.set(.025+y*.032,-.07*x,.003*x);
    illuminate(x,y);update(time,x,y);
    prints.forEach(({g,mat,sheen},i)=>{
      const a=(i-cursor)*2*Math.PI/n;
      const center=Math.max(0,Math.cos(a)),s=Math.sin(a),c=Math.cos(a);
      const h=i===hover&&!reduced?.09:0;
      const rear=c<-.01;
      const drift=reduced?0:Math.sin(.84*time+i*.91);
      const zoom=.93+center*.314+h*.47;
      g.scale.setScalar(zoom);
      let px=s*2.61,py=-.52+center*.46+h,pz=c*1.21-.36,roll=0,turn=-s*.57-.1;
      // Distinct mechanisms while leaving the selected print uninterrupted.
      if(name==='dossier'){roll=s*.12-.043+drift*.012;py+=s*.48+.22;turn*=.41;}
      if(name==='cirrus'){py+=.42*Math.sin(a*2)+drift*.17;roll=s*.16;turn*=.7;}
      if(name==='kowloon'){px*=1.05;turn*=1.18;py=-1.994+zoom*1.55+h;}
      if(name==='north'){py+=.12*drift;roll=s*.056;turn*=-.77;}
      if(name==='punchline'){roll=-s*.13;py=-1.994+zoom*1.55+h+.14*Math.abs(s);turn*=.83;}
      if(name==='reading'){py=-2.005+zoom*1.545+h;pz=.13+center*.46;turn=-s*.56+.09;}
      if(rear)pz-=1.88*Math.abs(c);
      g.visible=c>-.58;
      g.position.set(px,py,pz);
      g.rotation.set(.018+.055*y,turn+x*.094,roll);
      mat.color.setScalar(.64+.36*center);
      sheen.value=x+s*.45;
    });
  };
}
export function stage(name) {
  return {environment:data=>environment(data,name),createScene:data=>showcase(data,name)};
}
