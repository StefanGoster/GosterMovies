// Measurements in Hero's metres. The rod points along local +Z, with a
// spinning reel below the seat and the crank on the angler's left.
import * as T from './vendor/three.module.js';
import {scale,ease} from './hero-marks.js';
const vec=(...p)=>new T.Vector3(...p),up=vec(0,1,0);
const tau=Math.PI*2,length=1.23;
const guides=[
  [.319,.044,.023],[.571,.032,.016],[.776,.024,.0115],
  [.935,.018,.008],[1.057,.014,.0065],[1.151,.011,.0055],[length,.008,.0045]
];
const steel=0xbcb4a5,wire=0x696c72,graphite=0x353840,garnet=0x78261b,brass=0xdea351;
function packed(s,Type){
  if(typeof s!=='string'||s.length<4||s.length>180000)throw Error('Reel data');
  const b=Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),x=>x.charCodeAt(0));
  return new Type(b.buffer);
}
function reelPart(m){
  const pos=packed(m.p,Int16Array),normal=packed(m.n,Int8Array),finish=packed(m.c,Uint8Array);
  const index=packed(m.i,Uint16Array),n=pos.length/3;
  if(!Number.isInteger(n)||n>16000||normal.length!==pos.length||finish.length!==4*n||
     index.length%3!==0||index.some(j=>j>=n))throw Error('Reel geometry');
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(Float32Array.from(pos,v=>v*.088/14900),3));
  g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  g.setAttribute('finish',new T.BufferAttribute(finish,4,true));
  g.setIndex(new T.BufferAttribute(index,1));
  return g;
}
// One static buffer for all the turnings, bindings and guides. Store the
// cork separately in the finish channel so the high frequency grain can
// drop out smoothly at normal viewing distance.
function hardware(){
  const points=[],colors=[],normals=[],indices=[],rgb=new T.Color();
  function merge(g,color,rough=.4){
    const {position:p,normal:n}=g.attributes,base=points.length/3;
    rgb.setHex(color).convertLinearToSRGB();
    for(let i=0;i<p.count;i++){
      points.push(p.getX(i),p.getY(i),p.getZ(i));
      normals.push(n.getX(i),n.getY(i),n.getZ(i));
      colors.push(rgb.r,rgb.g,rgb.b,rough);
    }
    for(const i of g.index.array)indices.push(base+i);
    g.dispose();
  }
  function bar(a,b,r1,r2,color,rough=.38,steps=12,open=false){
    const dir=vec().subVectors(b,a),q=new T.Quaternion().setFromUnitVectors(up,dir.clone().normalize());
    const g=new T.CylinderGeometry(r2,r1,dir.length(),steps,1,open).applyQuaternion(q);
    merge(g.translate(...a.lerp(b,.5).toArray()),color,rough);
  }
  function axial(z,u,r,r2,color,rough=.4){bar(vec(0,0,z),vec(0,0,u),r,r2,color,rough,20);}
  function profile(list,color,rough){
    const g=new T.LatheGeometry(list.map(([z,r])=>new T.Vector2(r,z)),24).rotateX(Math.PI/2);
    merge(g,color,rough);
  }
  const cork=0xd8a56b;
  profile([[-.337,.0001],[-.335,.012],[-.329,.018],[-.32,.018],[-.314,.016]],graphite,.59);
  profile([[-.314,.016],[-.306,.018],[-.281,.0165],[-.263,.014],[-.254,.011],[-.251,.007]],cork,1.31);
  axial(-.253,-.157,.008,.007,graphite);
  profile([[-.159,.007],[-.153,.012],[-.138,.014],[-.105,.015],[-.063,.017],[-.047,.015]],cork,1.31);
  axial(-.049,.029,.014,.0125,graphite);
  for(let i=0;i<10;i++)axial(-.036+i*.0027,-.035+i*.0027,.0145,.0145,wire);
  profile([[.019,.013],[.026,.015],[.041,.017],[.076,.016],[.092,.013],[.098,.007]],cork,1.31);
  for(const z of [-.316,-.254,-.158,-.052,.015,.093]){
    const r=z<-.3?.018:z<-.056?.010:.015;
    axial(z,z+.0045,r,r,brass,.2);
  }
  // Tapered foot and curved stem between the grip and the reel housing.
  bar(vec(0,-.013,-.037),vec(0,-.013,.025),.0055,.006,wire);
  bar(vec(0,-.012,.002),vec(0,-.036,-.018),.006,.005,steel);
  bar(vec(0,-.036,-.018),vec(0,-.07,-.012),.005,.009,graphite);
  const radius=z=>.0077-.0058*(z-.09)/(length-.09);
  for(let j=0;j<48;j++){
    const a=.096+(length-.096)*j/48,b=.096+(length-.096)*(j+1)/48;
    bar(vec(0,0,a),vec(0,0,b),radius(a),radius(b),0x303c3b,.3,14,true);
  }
  for(const [z,h,r] of guides){
    const base=z-.03,sz=radius(z)+.001;
    axial(base,z+.001,sz+.0005,sz,garnet);
    axial(base,base+.004,sz+.001,sz+.001,brass,.21);
    axial(z-.006,z-.003,sz+.0008,sz+.0008,steel,.18);
    const section=.00165;
    merge(new T.TorusGeometry(r,section,7,24).translate(0,-h,z),steel,.22);
    merge(new T.TorusGeometry(r-section,.001,6,24).translate(0,-h,z),graphite,.3);
    for(const s of [-1,1])
      bar(vec(0,-sz,z-.026),vec(s*.66*r,-h+.75*r,z),.0019,.00125,wire);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  g.setAttribute('finish',new T.Float32BufferAttribute(colors,4));g.setIndex(indices);
  return g;
}
function finish(illumination,room,bend){
  return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{illumination,room,bend},
  vertexShader:`
    attribute vec4 finish;
    uniform vec2 bend;
    varying vec3 norm,v,part;varying vec4 tone,clip;
    void main(){
      vec3 p=position,n=normal;
      float t=max(0.,(p.z-.142)/1.088);
      p.xy+=bend*t*t*(.39+.61*t);
      n.z-=dot(n.xy,bend)*t*(.78+1.83*t)/1.088;
      norm=normalMatrix*n;tone=finish;part=position;
      vec4 view=modelViewMatrix*vec4(p,1.);
      v=-view.xyz;clip=projectionMatrix*view;gl_Position=clip;
    }`,
  fragmentShader:`
    uniform sampler2D illumination;uniform vec4 room;
    varying vec3 norm,v,part;varying vec4 tone,clip;
    float random(vec2 p){return fract(sin(dot(p,vec2(23.547,76.31)))*1234.65);}
    void main(){
      vec3 n=normalize(norm)*(gl_FrontFacing?1.:-1.);
      vec3 sun=texture2D(illumination,.5+.5*clip.xy/clip.w).rgb;
      vec3 view=normalize(v),r=reflect(-view,n);
      float rough=clamp(tone.a,.16,.93);
      vec3 pigment=pow(tone.rgb,vec3(2.2));
      float grain=part.z*97.,aa=fwidth(grain);
      if(tone.a>1.){
        float ring=(1.-smoothstep(.0,.08,abs(fract(grain)-.5)))*(1.-smoothstep(.2,.8,aa));
        float pore=random(floor(vec2(part.x+part.y,part.z)*vec2(137.,572.)));
        pigment*=1.-.29*ring-.37*step(.824,pore)*(1.-smoothstep(.024,.29,aa));
      }
      float sky=max(0.,dot(n,normalize(vec3(-.52,.74,.34))));
      float lip=pow(1.-max(0.,dot(n,view)),3.);
      float glass=pow(max(0.,dot(r,normalize(vec3(-.37,.58,.73)))),mix(94.,5.,rough));
      float glint=smoothstep(.91,1.,abs(r.y))*.32+.52*glass+.15*lip;
      float warm=room.x*(.6+.52*sun.x)+.45*sun.b;
      vec3 c=pigment*(vec3(.29,.24,.21)+vec3(1.,.89,.74)*(.23+.87*sky)*(.28+warm));
      c+=vec3(1.,.92,.82)*(1.-rough)*glint*(.32+.98*warm);
      gl_FragColor=vec4(pow(c,vec3(.454545)),1.);
    }`});
}
const phase=(t,a,b,c,d)=>ease(t,a,b)*(1-ease(t,c,d));
export function casting(t){
  const u=t%8.18;
  const dip=phase(u,1.88,2.63,3.19,3.84);
  const hook=phase(u,3.22,3.86,4.82,5.71);
  const wave=phase(u,3.28,4.66,5.53,7.18);
  const spin=2*ease(u,1.18,2.44)+3*ease(u,3.1,5.3)+ease(u,6.24,7.9);
  const bite=phase(u,2.17,2.89,3.23,3.82)*(.54+.46*Math.sin(21.5*u));
  const tip=.067+.041*Math.sin(t*2.16)+.037*dip+.14*hook+.084*bite-.053*wave;
  const pitch=.257+.64*wave+.195*hook-.092*dip+.056*Math.sin(t*1.42);
  return {u,dip,hook,wave,spin,tension:tip,bite,pitch};
}
export function tackle(kit,mesh,light,room,pack){
  const rod=new T.Group(),catching=new T.Group();kit.add(rod,catching);
  const bend={value:new T.Vector2()},metal=finish(light,room,bend);
  mesh(rod,hardware(),metal);
  let crank,bail,reel=[];
  if(pack?.version===1&&pack.parts?.length===3){
    try{for(const p of pack.parts)reel.push(reelPart(p));}
    catch{for(const g of reel)g.dispose();reel=[];}
  }
  if(reel.length===3){
    crank=mesh(rod,reel[0],metal,.0623,-.079,.005);
    bail=mesh(rod,reel[1],metal,-.0001,-.074,.0314);
    mesh(rod,reel[2],metal,0,-.079,.005);
  }
  const cast=new T.BufferGeometry();
  const strands=new T.BufferAttribute(new Float32Array(3*(guides.length+10)),3).setUsage(T.DynamicDrawUsage);
  cast.setAttribute('position',strands);
  const mono=new T.LineBasicMaterial({color:0xd6d8ce,transparent:true,opacity:.64,depthWrite:false});
  const thread=new T.Line(cast,mono);thread.frustumCulled=false;kit.add(thread);
  // Balanced float with a painted tip, eye, leader and a coffee bean.
  const float=new T.Group();catching.add(float);
  mesh(float,new T.SphereGeometry(.017,18,14),0x963325).scale.y=1.7;
  mesh(float,new T.CylinderGeometry(.015,.017,.009,20),0xffe2a1,0,.009);
  mesh(float,new T.CylinderGeometry(.003,.004,.049,12),0xf5cc79,0,.038);
  mesh(float,new T.CylinderGeometry(.0034,.0033,.018,12),0xee4831,0,.065);
  mesh(float,new T.TorusGeometry(.003,.0011,6,12),steel,0,.077);
  mesh(float,new T.CylinderGeometry(.0011,.0011,.065,8),steel,0,-.049);
  const bean=new T.Group();catching.add(bean);
  mesh(bean,new T.TorusGeometry(.012,.0018,6,16,Math.PI*1.61),steel,0,.007);
  for(const x of [-1,1]){
    const seed=mesh(bean,new T.SphereGeometry(.046,18,12),0x6c371d,.016*x,-.026,.004*x);
    seed.scale.set(.332,.69,1.11);seed.rotation.y=.106*x;
  }
  const a=vec(),c=vec(),tip=vec(),pivot=vec(),side=vec(),lineStart=vec();
  const winding=vec(),grip=vec(),along=vec(),water=new T.Vector4();
  const marks={grip,winding,along,water,reel:!!crank};
  const localToWorld=p=>p.multiplyScalar(scale).applyQuaternion(rod.quaternion).add(rod.position);
  const add=(i,p)=>strands.setXYZ(i,p.x,p.y,p.z);
  function fishing(base,target,state,t,s){
    const {u,wave,spin,tension,bite,pitch}=state;
    const theta=tau*spin;
    const weight=ease(s,.012,.49),show=s>.008;
    rod.visible=thread.visible=catching.visible=show;
    const yaw=Math.atan2(target.x-base.x,target.z-base.z)+.027*Math.cos(2.2*t);
    rod.quaternion.setFromEuler(orientation.set(-pitch-.79*(1-s),yaw,.057*Math.sin(1.92*t),'YXZ'));
    rod.position.copy(base);
    rod.scale.setScalar(scale*weight);
    bend.value.set(.014*Math.sin(3.2*t)+bite*.018,-tension);
    if(crank){
      crank.rotation.x=theta;bail.rotation.z=-5*theta;
      winding.set(.035,-.071,-.037).applyQuaternion(crank.quaternion).add(crank.position);
      localToWorld(winding);
      lineStart.set(-.033,.031,.042).applyQuaternion(bail.quaternion).add(bail.position);
    }else{
      localToWorld(winding.set(0,0,-.087));lineStart.set(0,0,.093);
    }
    localToWorld(grip.set(0,0,.043));
    along.set(0,0,1).applyQuaternion(rod.quaternion);
    if(!show){water.set(0,0,0,0);return marks;}
    let j=0;
    add(j++,localToWorld(lineStart.multiplyScalar(weight)));
    for(const [z,h] of guides){
      const f=(z-.142)/1.088,d=f*f*(.39+.61*f);
      tip.set(bend.value.x*d,bend.value.y*d-h,z).multiplyScalar(weight);
      add(j++,localToWorld(tip));
    }
    pivot.copy(target);
    pivot.y+=.0007*Math.sin(7.21*t)-.0026*bite;
    const pull=ease(wave,.01,.89);
    side.set(Math.cos(yaw),0,-Math.sin(yaw));
    const swing=.012*Math.sin(7.94*t)*(.36+.64*Math.cos(1.84*t));
    pivot.lerp(a.copy(tip).addScaledVector(up,-.036+.005*wave).addScaledVector(side,swing),pull);
    pivot.lerp(tip,1-s);
    catching.position.copy(pivot);catching.scale.setScalar(scale*weight);
    float.rotation.z=(.16*Math.sin(t*5.7)+.42*bite)*(1-pull);
    bean.position.y=-.081;bean.rotation.set(-.53+Math.cos(t*5.8)*.18,1.19*t,.31);
    bean.visible=wave>.054;
    a.set(0,.08,0).applyQuaternion(float.quaternion).multiplyScalar(scale*weight).add(pivot);
    for(let i=1;i<=9;i++){
      const f=i/9;
      const sag=f*(1-f)*(.012-.009*bite)*(1-.66*wave)*s;
      c.lerpVectors(tip,a,f).addScaledVector(side,sag*.44);
      c.y-=sag;add(j++,c);
    }
    strands.needsUpdate=true;
    const ripple=(.27+.66*bite+.71*phase(u,3.2,3.56,3.72,4.8)+.6*phase(u,6.59,7.11,7.24,8.18))*s;
    water.set(target.x,target.z,t,ripple*(1-.9*ease(wave,.19,.95)));
    return marks;
  }
  const orientation=new T.Euler(0,0,0,'YXZ');
  return {rod,thread,catching,crank,bail,water,fishing,dispose(){cast.dispose();mono.dispose();}};
}
