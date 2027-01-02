import * as T from './vendor/three.module.js';
import {RoundedBoxGeometry} from './rounded.js';
import {tackle} from './hero-rod.js';
import {scale} from './hero-marks.js';
const V=(...a)=>new T.Vector3(...a);
const up=V(0,1,0),axis=V(0,0,1);
function pigment(base,illumination,room){
  return new T.ShaderMaterial({uniforms:{tint:{value:new T.Color(base)},illumination,room},vertexShader:`
    varying vec3 n;varying vec4 screen;
    void main(){
      n=normalize(normalMatrix*normal);
      screen=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_Position=screen;
    }`,fragmentShader:`
    uniform vec3 tint;uniform sampler2D illumination;uniform vec4 room;
    varying vec3 n;varying vec4 screen;
    void main(){
      vec3 f=normalize(n);
      vec3 l=texture2D(illumination,screen.xy/screen.w*.5+.5).rgb;
      float light=room.x*l.r;
      float high=max(dot(f,vec3(.44,.72,.537)),0.);
      vec3 c=tint*(vec3(.49,.332,.227)+vec3(.67,.632,.601)*(.33+light*.71)*max(f.y+.43,.0));
      c+=vec3(.123,.095,.066)*pow(high,26.);
      c*=.62+.38*room.x;
      c+=l.b*vec3(.073,.04,.015);
      gl_FragColor=vec4(pow(c,vec3(.4545)),1.);
    }`});
}
export function props(scene,light,room,board,fittings){
  const kit=new T.Group(),mats=new Map(),parts=[];
  scene.add(kit);
  function group(parent=kit){
    const g=new T.Group();parent.add(g);return g;
  }
  function mesh(parent,geometry,color,x=0,y=0,z=0){
    if(!mats.has(color))mats.set(color,typeof color==='number'?pigment(color,light,room):color);
    const m=new T.Mesh(geometry,mats.get(color));
    m.position.set(x,y,z);parts.push(m);parent.add(m);return m;
  }
  function rod(parent,start,end,a,b,color){
    const t=mesh(parent,new T.CylinderGeometry(b,a,1,10),color);
    fit(t,start,end);return t;
  }
  const scratch=V();
  function fit(o,a,b){
    o.position.copy(a).lerp(b,.5);
    scratch.subVectors(b,a);o.scale.y=Math.max(.00001,scratch.length());
    o.quaternion.setFromUnitVectors(up,scratch.normalize());
  }
  if(board)kit.add(board);
  const angling=tackle(kit,mesh,light,room,fittings);
  const roll=group(),ash=new T.MeshBasicMaterial({color:0xf75822});
  rod(roll,V(),V(0,0,.146),.0082,.0101,0x8b5330);
  rod(roll,V(0,0,.143),V(0,0,.163),.0101,.0092,0x4c4341);
  rod(roll,V(0,0,.152),V(0,0,.159),.0102,.0099,ash);
  const vapor=new T.BufferGeometry(),vaporData=new T.BufferAttribute(new Float32Array(48*3),3);
  vapor.setAttribute('position',vaporData);
  vapor.setAttribute('phase',new T.Float32BufferAttribute(Array.from({length:48},(_,i)=>i/48),1));
  const smokeMat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0}},vertexShader:`
    uniform float t;attribute float phase;varying float a;
    void main(){
      float u=fract(t+phase);
      a=.18*(1.-u)*smoothstep(.0,.08,u);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp((4.+u*29.)/gl_Position.w,1.,65.);
    }`,fragmentShader:`varying float a;void main(){vec2 uv=gl_PointCoord-.5;
      gl_FragColor=vec4(.901,.858,.79,a*exp(-19.*dot(uv,uv)));}`});
  const smoke=new T.Points(vapor,smokeMat);smoke.frustumCulled=false;kit.add(smoke);
  const disc=group();
  mesh(disc,new RoundedBoxGeometry(.365,.532,.044,3,.012),0x18161b);
  const poster=new T.MeshBasicMaterial({color:0xffffff});
  mesh(disc,new T.PlaneGeometry(.342,.51),poster,0,0,.023);
  const a=V(),c=V();
  function hide(){
    angling.water.set(0,0,0,0);
    for(const prop of kit.children)prop.visible=false;
  }
  hide();
  function photo(tex){
    poster.map?.dispose();poster.map=tex;poster.needsUpdate=true;
  }
  function ember(grip,mouth,q,drag,exhale,t,s){
    if(s<.01)return;
    roll.visible=smoke.visible=true;
    roll.position.copy(grip);
    roll.scale.setScalar(scale);roll.quaternion.copy(q);
    ash.color.setRGB(.41+.57*drag,.087+.27*drag,.018);
    a.copy(axis).multiplyScalar(.164*scale).applyQuaternion(roll.quaternion).add(roll.position);
    smokeMat.uniforms.t.value=t*.623;
    for(let i=0;i<48;i++){
      const u=(t*.623+i/48)%1,flow=i%4===0?exhale:0;
      c.copy(a).lerp(mouth,flow);
      const d=.002+.009*u*u;
      vaporData.setXYZ(i,c.x+d*(Math.sin(9*u+t*2)+.52*Math.sin(i*26))-.033*u*u,
        c.y+.088*u,c.z+u*(flow*.067+.011*Math.cos(i*19)));
    }
    vaporData.needsUpdate=true;
  }
  return {kit,board,disc,smoke,hide,photo,angling,fishing:angling.fishing,ember,
    present(a,b,q,size){
      if(!poster.map||size<=.004)return;
      disc.visible=true;disc.position.copy(a).lerp(b,.5);disc.quaternion.copy(q);
      disc.scale.setScalar(scale*size);
    },
    dispose(){
      angling.dispose();board?.dispose();kit.removeFromParent();for(const m of parts)m.geometry.dispose();
      for(const mat of mats.values())mat.dispose();
      poster.map?.dispose();vapor.dispose();smokeMat.dispose();
    }
  };
}
