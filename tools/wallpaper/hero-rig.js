// A small private performance pack is supplied by the local desktop host.
// Geometry never goes to a browser URL. All joint math is pelvis-relative.
import * as T from './vendor/three.module.js';
const vec=()=>new T.Vector3();
const quat=()=>new T.Quaternion();
const check=v=>{if(!v)throw Error('Incomplete character');};
function array(Type,s,length){
  check(typeof s==='string'&&s.length>0&&s.length<=2600000);
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(s);
  else{
    const source=atob(s);bytes=new Uint8Array(source.length);
    for(let k=0;k<source.length;k++)bytes[k]=source.charCodeAt(k);
  }
  check(bytes.byteLength%Type.BYTES_PER_ELEMENT===0);
  const a=new Type(bytes.buffer);
  check((!length||a.length===length)&&(Type!==Float32Array||a.every(Number.isFinite)));
  return a;
}
export function motion(data){
  const {names,parents}=data;
  check(data.format===1&&Array.isArray(names)&&names.length<=84&&names.length===parents.length);
  const bones=[],byName=new Map(),stride=names.length*7;
  for(let i=0;i<names.length;i++){
    const b=new T.Bone(),parent=parents[i];
    b.name=names[i];bones.push(b);byName.set(b.name,b);
    check(Number.isInteger(parent)&&parent<i&&(i===0?parent===-1:parent>=0));
    if(i)bones[parent].add(b);
  }
  const root=bones[0];
  check(root.name==='Hips'&&byName.has('Head'));
  const pose=array(Float32Array,data.bind,stride),takes=new Map();
  for(const key of ['idle','slow','jump','flip','crouch','sprint','walk']){
    const values=array(Float32Array,data.takes[key]);
    check(values.length%stride===0&&values.length>=stride*10);
    takes.set(key,{values,frames:values.length/stride});
  }
  for(const [i,b] of bones.entries()){
    b.position.fromArray(pose,i*7);
    b.quaternion.fromArray(pose,i*7+3).normalize();
  }
  root.updateMatrixWorld(true);
  const skeleton=new T.Skeleton(bones);
  const get=name=>byName.get(name);
  const p0=vec(),p1=vec(),q0=quat(),q1=quat(),q2=quat(),q3=quat();
  const v0=vec(),v1=vec(),v2=vec(),v3=vec(),v4=vec(),v5=vec();
  function sample(key,frame,blend=1){
    if(!blend)return;
    const {values,frames}=takes.get(key);
    frame=T.MathUtils.clamp(frame,0,frames-1);
    const t=Math.floor(frame),k=t*stride,j=Math.min(t+1,frames-1)*stride;
    for(let i=0;i<bones.length;i++){
      const b=bones[i],a=k+i*7,d=j+i*7;
      if(i)b.position.lerp(p0.fromArray(values,a).lerp(p1.fromArray(values,d),frame-t),blend);
      else b.position.set(0,0,0);
      q0.fromArray(values,a+3).slerp(q1.fromArray(values,d+3),frame-t);
      b.quaternion.slerp(q0,blend);
    }
  }
  function point(name,out=vec()){
    return out.setFromMatrixPosition(get(name).matrixWorld);
  }
  function alignBone(b,child,destination,amount){
    const here=p0.setFromMatrixPosition(b.matrixWorld);
    const before=p1.setFromMatrixPosition(child.matrixWorld).sub(here);
    const after=v5.copy(destination).sub(here);
    if(before.lengthSq()<1e-8||after.lengthSq()<1e-8)return;
    q1.setFromRotationMatrix(b.parent.matrixWorld);
    q0.setFromUnitVectors(before.normalize(),after.normalize());
    q2.copy(q1).invert().multiply(q0).multiply(q1).multiply(b.quaternion);
    b.quaternion.slerp(q2,amount);
    b.updateMatrixWorld(true);
  }
  // Exact two-link solve. The pole picks which way the knee or elbow bends.
  function reach(side,leg,target,pole,amount=1,keepEnd=0){
    if(!amount)return;
    const a=get(side+(leg?'UpLeg':'Arm')),b=get(side+(leg?'Leg':'ForeArm')),c=get(side+(leg?'Foot':'Hand'));
    if(keepEnd)q3.setFromRotationMatrix(c.matrixWorld);
    v0.setFromMatrixPosition(a.matrixWorld);
    const l1=b.position.length(),l2=c.position.length();
    v1.copy(target).sub(v0);
    const d=T.MathUtils.clamp(v1.length(),Math.abs(l1-l2)+.0001,l1+l2-.0001);
    v1.normalize();
    const x=(d*d+l1*l1-l2*l2)/(2*d);
    v2.copy(pole).sub(v0);
    v2.addScaledVector(v1,-v2.dot(v1));
    if(v2.lengthSq()<.000001)v2.set(0,0,1);
    v2.setLength(Math.sqrt(Math.max(0,l1*l1-x*x)));
    v3.copy(v0).addScaledVector(v1,x).add(v2);
    v4.copy(v0).addScaledVector(v1,d);
    alignBone(a,b,v3,amount);
    alignBone(b,c,v4,amount);
    if(keepEnd){
      q2.setFromRotationMatrix(b.matrixWorld).invert().multiply(q3);
      c.quaternion.slerp(q2,keepEnd*amount);c.updateMatrixWorld(true);
    }
  }
  function rotate(name,ax=0,ay=0,az=0){
    const b=get(name);
    if(ax)b.rotateX(ax);
    if(ay)b.rotateY(ay);
    if(az)b.rotateZ(az);
  }
  // Rotate in the character basis, independent of skinning bone conventions.
  const euler=new T.Euler(0,0,0,'YXZ');
  function tilt(name,x=0,y=0,z=0){
    const b=get(name);
    q0.setFromEuler(euler.set(x,y,z,'YXZ'));
    if(b.parent){
      q1.setFromRotationMatrix(b.parent.matrixWorld);
      q0.premultiply(q2.copy(q1).invert()).multiply(q1);
    }
    b.quaternion.premultiply(q0);b.updateMatrixWorld(true);
  }
  return {skeleton,get,sample,point,alignBone,reach,rotate,tilt,
    refresh:()=>root.updateMatrixWorld(true),
    finish(){skeleton.dispose();root.clear();byName.clear();takes.clear();}};
}

const skinVertex=`
#include <common>
#include <skinning_pars_vertex>
#include <morphtarget_pars_vertex>
attribute vec2 backArt;
#ifdef OCULAR
  uniform vec2 glance;
  vec3 sight(vec3 p){
    vec2 c=cos(glance),s=sin(glance);
    p.xz=mat2(c.x,-s.x,s.x,c.x)*p.xz;
    p.yz=mat2(c.y,-s.y,s.y,c.y)*p.yz;
    return p;
  }
#endif
#ifdef LIDS
  attribute vec4 lids;
  varying vec4 socket;
  varying float closure;
#endif
#ifdef PIGMENT
  attribute vec3 pigment;
  varying vec3 tissue;
#endif
#ifdef LINING
  attribute float lining;
#endif
#ifdef PRINT
  attribute float panel;
#endif
varying vec2 coord;
varying vec2 rear;
varying float plane;
varying vec3 N;
varying vec3 P;
varying vec3 localPos;
varying vec4 cp;
void main(){
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #ifdef OCULAR
    objectNormal=sight(objectNormal);
  #endif
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <morphtarget_vertex>
  #ifdef OCULAR
    // Spine's eye centres in the undeformed film rig. Turn the shell,
    // pupil well, iris and sclera together inside the stationary lids.
    vec3 centre=vec3(sign(position.x)*.03245,1.6464,.07285);
    transformed=centre+sight(transformed-centre);
  #endif
  #include <skinning_vertex>
  vec4 world=modelMatrix*vec4(transformed,1.);
  localPos=transformed;
  P=world.xyz;
  N=mat3(modelMatrix)*objectNormal;
  coord=uv;
  #ifdef LIDS
    socket=lids;
    closure=morphTargetInfluences[0];
  #endif
  #ifdef PIGMENT
    tissue=pigment*pigment;
  #endif
  rear=backArt;
  plane=0.;
  #ifdef PRINT
    plane=panel;
  #endif
  #ifdef LINING
    plane=lining;
  #endif
  cp=projectionMatrix*viewMatrix*world;
  gl_Position=cp;
}`;
const skinFragment=`
uniform vec3 colour;
#ifdef LIDS
  varying vec4 socket;
  varying float closure;
#endif
#ifdef PIGMENT
  varying vec3 tissue;
#endif
uniform float sideLight;
uniform sampler2D illumination;
uniform sampler2D weave;
uniform vec4 room,hearth;
uniform sampler2D facePrint;
uniform sampler2D backPrint;
varying vec2 coord;
varying vec2 rear;
varying float plane;
varying vec3 N;
varying vec3 P;
varying vec3 localPos;
varying vec4 cp;
vec3 ink(vec3 base,vec2 st,sampler2D page){
  vec4 t=texture2D(page,st);
  vec2 border=step(abs(st-.5),vec2(.4999));
  return mix(base,t.rgb,t.a*border.x*border.y);
}
void main(){
  vec3 light=texture2D(illumination,cp.xy/cp.w*.5+.5).rgb;
  vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
  vec3 eye=normalize(cameraPosition-P);
  vec3 sun=normalize(vec3(.48*sideLight,.83,-.62));
  vec3 key=normalize(vec3(-.29*sideLight,.79,.5));
  float lambert=clamp(.62+.38*dot(n,key),0.,1.);
  float grazing=1.-clamp(dot(n,eye),0.,1.);
  vec3 base=colour;
  #ifdef IMAGE
    base*=texture2D(weave,coord).rgb;
  #endif
  #ifdef LIDS
    // The original rig describes both rims in millimetres. Most of the
    // blink belongs to the upper lid. Seal the slit on the last frame.
    float band=socket.y-socket.z;
    float top=socket.y-socket.x;
    float bottom=socket.x-socket.z;
    float inner=min(top-.79*band*closure,bottom-.21*band*closure);
    float tissueMask=clamp((1.48+closure*1.8+min(top,bottom))*.92,0.,1.)*socket.w;
    if(closure<.902&&tissueMask*clamp(4.*inner,0.,1.)>.24)discard;
    // Skin covers the painted eye on the original face map as it shuts.
    float lid=smoothstep(-1.15,.06,min(top,bottom))*socket.w;
    base=mix(base,vec3(.427,.223,.15)*(.83-.18*exp(-abs(inner)*3.)),lid);
    base*=1.-.31*tissueMask*exp(-abs(inner)*4.4);
  #endif
  #ifdef PIGMENT
    base=tissue*.69;
  #endif
  #ifdef PRINT
    base=mix(base,ink(base,coord,facePrint),smoothstep(.24,.50,plane));
    base=mix(base,ink(base,rear,backPrint),smoothstep(.24,.50,-plane));
  #endif
  #ifdef LINING
    // The lips meet at rest. Interior rings darken away from the edge.
    base=mix(base,vec3(.056,.006,.007),smoothstep(0.,.54,plane));
    base*=1.-.83*smoothstep(.29,1.,plane);
  #endif
  // Broad warm bounce from the oak below, with a thin gold sun rim.
  vec3 fill=mix(vec3(.95,.66,.47),vec3(.83,.88,.98),.5+.5*n.y);
  vec3 gold=vec3(1.,.692,.39);
  float keySun=clamp(light.r*room.x*(1.-.41*room.z),0.,1.);
  float up=max(dot(n,sun),0.);
  float rim=pow(grazing,2.8)*(.05+up*.39*keySun);
  float sheen=pow(max(dot(normalize(key+eye),n),0.),24.)*.037;
  #ifdef SKIN
    base=mix(base,vec3(dot(base,vec3(.282,.555,.163))),.07);
    base*=1.-.29*smoothstep(.73,.85,localPos.y);
    rim*=.62;
    sheen*=1.28;
  #endif
  #ifdef CLOTH
    base=max(base,vec3(.008,.0075,.008));
    rim+=.025*pow(grazing,1.9);
    sheen*=.34;
  #endif
  vec3 c=base*(fill*(.31+.98*lambert)+gold*up*keySun*1.8);
  c+=(rim*gold+sheen*vec3(.93,.85,.71))*(.64+.36*keySun);
  c*=.62+.38*smoothstep(.858,.882,P.y);
  vec3 practical=hearth.xyz-P;
  vec3 bulb=normalize(practical);
  float bounce=hearth.w/(.68+3.2*dot(practical,practical));
  float outline=pow(grazing,1.82);
  c+=vec3(1.,.488,.176)*(base*.97*max(0.,dot(bulb,n))+.026*outline)*bounce;
  c+=vec3(1.,.721,.419)*.055*outline*(1.-room.x)*max(0.,n.y-n.x*.43);
  c=pow(max(c/(1.+.37*c),vec3(0.)),vec3(.45455));
  c*=mix(vec3(.95,.772,.608),vec3(1.),room.x)*mix(vec3(1.),vec3(.707,.632,.519),light.g);
  c+=light.b*vec3(.148,.08,.038);
  #ifdef CORNEA
    float catchLight=pow(max(dot(n,normalize(key+eye)),0.),360.);
    float reflected=pow(max(dot(n,normalize(sun+eye)),0.),110.)*keySun;
    gl_FragColor=vec4(1.,.923,.817,clamp(.022+grazing*.035+catchLight*.85+reflected*.25,0.,1.));
  #else
    gl_FragColor=vec4(c,1.);
  #endif
}`;
const palette={skin:0xffffff,hoodie:0x29282b,hood:0x2b292c,textile:0x252429,denim:0xffffff,
  fleece:0xffffff,sclera:0x9b8777,tear:0x9a5242,iris:0x523a26,pupil:0x0e0907,cornea:0xffffff,
  shoe:0xffffff,rubber:0x262629,tee:0xebdfc8,teeth:0xbaa695,tongue:0x672929};
function skinGeometry(g,part,jointCount){
  const xyz=array(Float32Array,part.pos),count=xyz.length/3;
  check(Number.isInteger(count)&&count<=59500&&xyz.every(x=>Math.abs(x)<12));
  function attr(name,Type,value,size,normalized=false){
    const a=array(Type,value,count*size);
    g.setAttribute(name,new T.BufferAttribute(a,size,normalized));
    return a;
  }
  g.setAttribute('position',new T.BufferAttribute(xyz,3));
  attr('normal',Int8Array,part.nrm,3,true);
  attr('uv',Float32Array,part.uv,2);
  if(part.lids){
    check(!!part.morph);
    const lids=array(Int16Array,part.lids,count*4);
    g.setAttribute('lids',new T.BufferAttribute(Float32Array.from(lids,n=>n/160),4));
  }
  if(part.tint)attr('pigment',Uint8Array,part.tint,3,true);
  if(part.lining)attr('lining',Uint8Array,part.lining,1,true);
  if(part.kind==='hoodie')attr('panel',Int8Array,part.panel,1,true);
  if(part.back)attr('backArt',Float32Array,part.back,2);
  else g.setAttribute('backArt',g.getAttribute('uv'));
  check(attr('skinIndex',Uint8Array,part.joints,4).every(x=>x<jointCount));
  attr('skinWeight',Uint8Array,part.weights,4,true);
  const index=array(Uint16Array,part.index);
  check(index.length%3===0&&index.every(i=>i<count));
  g.setIndex(new T.BufferAttribute(index,1));
  if(part.morph){
    g.morphTargetsRelative=true;
    g.morphAttributes.position=['blink','jaw','smile','brow','pucker'].map(name=>{
      const offset=array(Int16Array,part.morph[name],xyz.length);
      return new T.BufferAttribute(Float32Array.from(offset,v=>v*.00001),3);
    });
  }
}
async function texture(s){
  const raw=array(Uint8Array,s);
  const img=await createImageBitmap(new Blob([raw]),{imageOrientation:'flipY',
    colorSpaceConversion:'none',premultiplyAlpha:'none'});
  if(img.width>2048||img.height>2048){img.close();throw Error('Oversize map');}
  const t=new T.Texture(img);
  t.flipY=false;t.anisotropy=4;t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;
  return t;
}

export async function actor(data,light,sun,room={value:new T.Vector4(1,0,0,1)}){
  const {parts,images}=data;
  const rig=motion(data.rig);
  const root=new T.Group(),textures=new Map(),materials=new Map(),meshes=new Map();
  const glance=new T.Vector2();
  let face;
  function dispose(){
    root.removeFromParent();
    for(const m of materials.values())m.dispose();
    for(const t of textures.values()){t.image.close();t.dispose();}
    for(const m of meshes.values())m.geometry.dispose();
    rig.finish();
  }
  try{
    check(parts.length<38&&parts.length>=5&&parts.some(p=>p.name==='head_high'));
    const maps=images.fabric?['head','hands','fabric']:['head','cap','pants','foot','hands','back','chest'];
    for(const name of maps){
      textures.set(name,await texture(images[name]));
    }
    for(const part of parts){
      const {name,kind,texture:key}=part;
      const weave=textures.get(key),id=kind+':'+key;
      check(Object.hasOwn(palette,kind)&&!meshes.has(name)&&(!key||weave));
      if(!materials.has(id)){
        const defines={};
        if(weave)defines.IMAGE=1;
        if(kind==='hoodie')defines.PRINT=1;
        if(kind==='skin')defines.SKIN=1;
        if(part.lining)defines.LINING=1;
        if(part.lids)defines.LIDS=1;
        if(part.tint)defines.PIGMENT=1;
        if(kind==='cornea')defines.CORNEA=1;
        if(['cornea','iris','sclera','pupil'].includes(kind))defines.OCULAR=1;
        if(['hoodie','textile','denim','hood','fleece'].includes(kind))defines.CLOTH=1;
        const shell=kind==='cornea';
        const m=new T.ShaderMaterial({side:shell?T.FrontSide:T.DoubleSide,transparent:shell,depthWrite:!shell,vertexShader:skinVertex,fragmentShader:skinFragment,
          defines,uniforms:{room,glance:{value:glance},hearth:room.hearth||{value:new T.Vector4(0,0,0,0)},illumination:light,sideLight:sun,colour:{value:new T.Color(key?0xffffff:palette[kind])},
            weave:{value:weave||null},facePrint:{value:textures.get('chest')},backPrint:{value:textures.get('back')}}});
        materials.set(id,m);
      }
      const g=new T.BufferGeometry();
      skinGeometry(g,part,rig.skeleton.bones.length);
      const mesh=new T.SkinnedMesh(g,materials.get(id));
      mesh.name=name;mesh.frustumCulled=false;
      mesh.bindMode=T.DetachedBindMode;
      mesh.bind(rig.skeleton,new T.Matrix4());
      root.add(mesh);meshes.set(name,mesh);
      if(name==='head_high'&&part.morph)face=mesh.morphTargetInfluences;
    }
    check(face?.length===5);
    // Teeth, tongue and lips share one set of speech controls.
    for(const mesh of meshes.values()){
      if(mesh.morphTargetInfluences)mesh.morphTargetInfluences=face;
    }
    async function dress(source,current){
      const fresh=await texture(source);
      if(!current()){fresh.image.close();fresh.dispose();return false;}
      const old=textures.get('fabric');
      for(const m of materials.values())if(m.uniforms.weave.value===old)m.uniforms.weave.value=fresh;
      textures.set('fabric',fresh);old.image.close();old.dispose();
      return true;
    }
    return {rig,root,meshes,face,glance,dispose,dress:images.fabric?dress:undefined};
  }catch(e){dispose();throw e;}
}
