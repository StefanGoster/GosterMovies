import * as T from './vendor/three.module.js';
import {RoundedBoxGeometry} from './rounded.js';
import {ease,scale} from './hero-marks.js';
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
export function props(scene,light,room){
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
  const iron=0x333134,gold=0xd19747,chalk=0xebdabe;
  const board=group();
  // Pressed maple with upturned ends. Keep the trucks parallel to the
  // deck. The replay contains the board's roll, pitch and yaw together.
  for(const [h,color] of [[.006,0x7d3429],[.019,0xb38559],[.026,0x171516]]){
    const s=new RoundedBoxGeometry(.214,.012,.831,6,.005);
    const p=s.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i),lip=Math.max(0,(Math.abs(z)-.249)/.18);
      p.setXYZ(i,p.getX(i)*Math.sqrt(Math.max(.01,1-ease(Math.abs(z),.313,.418)**2)),
        p.getY(i)+lip*.062+.008*Math.pow(p.getX(i)*9.2,2),z);
    }
    s.computeVertexNormals();mesh(board,s,color,0,h,0);
  }
  for(const z of [-.264,.264]){
    mesh(board,new RoundedBoxGeometry(.094,.043,.051,2,.012),iron,0,-.018,z);
    rod(board,V(-.108,-.044,z),V(.108,-.044,z),.012,.012,0xaba190);
    for(const side of [-1,1]){
      const x=side*.09;
      rod(board,V(x-.02,-.044,z),V(x+.02,-.044,z),.031,.031,chalk);
      rod(board,V(x-.022,-.044,z),V(x+.022,-.044,z),.013,.013,iron);
    }
  }
  const reel=group();
  rod(reel,V(0,-.13,0),V(0,.115,0),.019,.019,0x9a6334);
  rod(reel,V(0,.113,0),V(0,1.01,0),.012,.005,iron);
  for(const h of [-.118,.086,.269,.478,.695,.914,1.006])
    rod(reel,V(0,h,0),V(0,h+.019,0),h<.1?.021:.014,h<.1?.021:.014,gold);
  rod(reel,V(-.027,-.06,.047),V(.028,-.06,.047),.048,.048,gold);
  const line=rod(kit,V(),V(0,1,0),.00045,.00033,0xe9c797);
  const lure=group();
  mesh(lure,new T.SphereGeometry(.027,18,10),0xbe4724).scale.y=1.43;
  rod(lure,V(0,.03,0),V(0,.086,0),.008,.005,chalk);
  const bean=group();
  for(const x of [-1,1]){
    const m=mesh(bean,new T.SphereGeometry(.052,16,12),0x66321c,.021*x,0,.006*x);
    m.scale.set(.34,.7,1.11);m.rotation.y=x*.078;
  }
  const roll=group(),ash=new T.MeshBasicMaterial({color:0xf75822});
  rod(roll,V(),V(0,0,.146),.012,.014,0x8b5330);
  rod(roll,V(0,0,.143),V(0,0,.163),.014,.012,0x4c4341);
  rod(roll,V(0,0,.152),V(0,0,.159),.014,.013,ash);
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
  const tip=V(),end=V(),b=V(),a=V(),c=V(),dir=V();
  function hide(){
    for(const prop of kit.children)prop.visible=false;
  }
  hide();
  function photo(tex){
    poster.map?.dispose();poster.map=tex;poster.needsUpdate=true;
  }
  function fishing(grip,point,wave,t,s){
    reel.visible=line.visible=bean.visible=lure.visible=s>=.01;
    reel.scale.setScalar(scale*s);
    reel.position.copy(grip);
    dir.subVectors(point,grip);dir.y=0;dir.normalize();
    dir.y=.24+.079*Math.sin(t*2.31)+wave*.988;dir.normalize();
    if(s<.01)return dir;
    reel.quaternion.setFromUnitVectors(up,dir);
    tip.copy(grip).addScaledVector(dir,1.017*scale*s);
    end.copy(point);end.y+=.002+.001*Math.sin(t*7.12);
    end.lerp(b.copy(tip).addScaledVector(up,-.041*scale*7.6),wave);
    end.x+=wave*.006*Math.sin(t*7.4);
    end.lerp(tip,1-s);
    fit(line,tip,end);
    lure.scale.setScalar(scale*s);lure.position.copy(end);
    bean.scale.setScalar(scale*s*ease(wave,.04,.28));
    bean.position.copy(end);bean.position.y-=.008;bean.rotation.set(-.81,t*4.,.56);
    return dir;
  }
  function ember(grip,mouth,q,drag,exhale,t,s){
    if(s<.01)return;
    roll.visible=smoke.visible=true;
    roll.position.copy(grip).lerp(mouth,drag);
    roll.scale.setScalar(scale*s);roll.quaternion.copy(q);
    roll.rotateY(.28-.17*drag);roll.rotateX(-.15+.29*drag);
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
  return {kit,board,disc,smoke,hide,photo,fishing,ember,
    present(a,b,q,size){
      if(!poster.map||size<=.004)return;
      disc.visible=true;disc.position.copy(a).lerp(b,.5);disc.quaternion.copy(q);
      disc.scale.setScalar(scale*size);
    },
    dispose(){
      kit.removeFromParent();for(const m of parts)m.geometry.dispose();
      for(const mat of mats.values())mat.dispose();
      poster.map?.dispose();vapor.dispose();smokeMat.dispose();
    }
  };
}
