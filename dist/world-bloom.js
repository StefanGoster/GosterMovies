// Sculpted silk petals, golden anthers and a floating collector's edition.
import * as T from './vendor/three.module.js';

const tau=Math.PI*2;
const {clamp,euclideanModulo}=T.MathUtils;

// A folded surface with a rolled lip. The changing normal drives the
// highlights while radial striations stay fixed in the tissue.
function petal() {
  const geo=new T.PlaneGeometry(1,1,24,26);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i)*2-1,v=uv.getY(i);
    const width=.046+Math.pow(Math.sin(Math.PI*v),.61)*(.23+.483*v);
    const twist=(.15-.28*v)*u;
    position.setXYZ(i,u*width+.095*Math.sin(v*Math.PI),
      v-.07*u*u*Math.sin(Math.PI*v),
      twist+.21*u*u*v+.18*Math.sin(v*4.98)-.20*v+.025*Math.sin(u*14+v*2)*v+.095*Math.abs(u)*v);
  }
  geo.computeVertexNormals();
  return geo;
}

function silk(ambient=false) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    transparent:ambient,depthWrite:!ambient,forceSinglePass:true,
    uniforms:{shade:{value:ambient ? .29:1}},
    vertexShader:`
      varying vec2 uv0;
      varying vec3 nor,view;
      varying float phase;
      void main(){
        uv0=uv;
        vec4 p=instanceMatrix*vec4(position,1.);
        vec4 eye=modelViewMatrix*p;
        mat3 basis=mat3(instanceMatrix);
        vec3 d=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        nor=normalize(normalMatrix*basis*(normal/d));
        phase=fract(float(gl_InstanceID)*.618);
        view=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      varying vec2 uv0;
      varying vec3 nor,view;
      varying float phase;
      uniform float shade;
      void main(){
        vec3 n=normalize(nor),v=normalize(view);
        vec3 light=normalize(vec3(.8,1.4,1.1));
        float u=uv0.x*2.-1., t=uv0.y;
        float edge=pow(abs(u),9.);
        float rib=u*(1.+t*.3)+.022*sin(t*8.+4.*u);
        float vein=.023*sin(rib*139.)+.018*sin(rib*47.)+.029*sin(rib*21.);
        float diffuse=.28+.7*abs(dot(n,light));
        float pearl=pow(max(0.,abs(dot(n,normalize(light+v)))),17.);
        float rim=pow(1.-abs(dot(n,v)),2.1);
        float f=clamp(t*.74+phase*.3+.2*edge+vein-.16,0.,1.);
        vec3 dye=mix(vec3(.195,.02,.175),vec3(.96,.128,.41),smoothstep(.0,.66,f));
        dye=mix(dye,vec3(1.,.84,.75),smoothstep(.53,1.,f));
        vec3 c=dye*(diffuse+.14)+vec3(1.,.69,.53)*(.31*pearl+.43*rim+.19*edge);
        c+=vec3(.23,.12,.18)*smoothstep(.91,1.,t);
        gl_FragColor=vec4(c,shade);
      }
    `
  });
}

function particles(scene,num) {
  const geo=new T.BufferGeometry();
  const verts=[];
  for(let i=0;i<num;i++){
    const a=i*2.4,r=1.6+Math.sin(i*3.61)*1.2;
    verts.push(r*1.82*Math.cos(a),r*Math.sin(a),Math.cos(i*2)*1.2);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  const flecks=new T.Points(geo,new T.PointsMaterial({
    size:.017,color:0xffdcac,transparent:true,opacity:.82,depthWrite:false,blending:T.AdditiveBlending
  }));
  scene.add(flecks);
  return flecks;
}

function stamens(root) {
  const verts=[];
  const tips=new T.InstancedMesh(new T.SphereGeometry(1,10,6),
    new T.MeshPhongMaterial({color:0xffb043,emissive:0x855331,specular:0xffffbc}),46);
  const m=new T.Matrix4();
  for(let i=0;i<tips.count;i++){
    const a=tau*i/tips.count,r=2+.24*Math.sin(i*37.78);
    const p=new T.Vector3(Math.cos(a)*r*1.15,Math.sin(a)*r*.78,.9+.22*Math.sin(a*5));
    const q=new T.Vector3(p.x*.3,p.y*.3,-1);
    const curve=new T.QuadraticBezierCurve3(q,new T.Vector3(.66*p.x-p.y*.29,.76*p.y+p.x*.16,.11),p);
    const arc=curve.getPoints(16);
    for(let j=1;j<arc.length;j++)verts.push(...arc[j-1].toArray(),...arc[j].toArray());
    m.makeRotationZ(a).scale(new T.Vector3(.063,.025,.031)).setPosition(p);
    tips.setMatrixAt(i,m);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  root.add(tips,new T.LineSegments(geo,new T.LineBasicMaterial({color:0xffce85})));
}

function cameo(item) {
  const root=new T.Group();
  root.userData.pick=item.index;
  const outline=new T.Shape();
  outline.moveTo(-1,-1.5);outline.lineTo(1,-1.5);outline.lineTo(1,1.5);outline.lineTo(-1,1.5);outline.closePath();
  const gold=new T.MeshPhongMaterial({color:0xdf9d5a,specular:0xfffaf2,shininess:12});
  root.add(new T.Mesh(new T.ExtrudeGeometry(outline,{depth:.135,bevelSize:.044,bevelThickness:.033,bevelSegments:3}),gold));
  const matte=new T.Mesh(new T.PlaneGeometry(2,3),new T.MeshBasicMaterial({color:0x371327}));
  matte.position.z=.17;
  const print=new T.Mesh(new T.PlaneGeometry(1.93,2.91),new T.MeshBasicMaterial({map:item.map}));
  print.position.z=.173;
  root.add(print,matte);
  return {root,print};
}

export function createScene({scene,items}) {
  const blossom=new T.Group();
  const rosette=new T.Group();
  blossom.add(rosette);
  const petals=new T.InstancedMesh(petal(),silk(),38);
  const light=new T.DirectionalLight(0xffeddf,3.2);
  light.position.set(2,3,4);scene.add(new T.AmbientLight(0xf7bcae,1.48),light,blossom);
  const pollen=particles(rosette,188);
  rosette.add(petals);
  stamens(rosette);
  const covers=items.map(cameo);
  covers.forEach(o=>scene.add(o.root));
  const pivot=new T.Object3D();
  petals.frustumCulled=false;
  return ({aspect,x,y,time=0,cursor,active,reduced,hover})=>{
    if(reduced){x=y=time=0;cursor=active;}
    const size=Math.min(1,aspect/1.49);
    const phase=cursor*tau/items.length;
    const lift=Math.sin(cursor*Math.PI)**2;
    const sway=.044*Math.sin(time*.64);
    blossom.position.set(.09*x,.058*y+.05*Math.sin(time*.79),-1.07);
    blossom.rotation.set(-y*.09,.115*x,sway);
    rosette.rotation.z=phase;
    blossom.scale.set(size*1.29,.806,.78);
    pollen.rotation.z=time*.054;
    pollen.position.z=.59;
    let index=0;
    for(const [n,start,len,w,z,base] of [[16,.27,3.54,1.55,-1.36,.34],[13,.44,2.57,1.32,-.73,.51],[9,.71,1.82,1.22,-.25,.71]]){
      for(let j=0;j<n;j++){
        const a=tau*j/n+start;
        const tilt=base+.09*Math.sin(j*12.16)+.092*Math.cos(time*.87+j*2.39)+lift*.36;
        pivot.rotation.set(tilt,.33+.11*Math.sin(j*.94+time*.3),a,'ZXY');
        pivot.scale.set(w,len+.15*Math.sin(j*1.68),len*.88);
        pivot.position.set(-Math.sin(a)*.33,Math.cos(a)*.33,z);
        pivot.updateMatrix();
        petals.setMatrixAt(index++,pivot.matrix);
      }
    }
    petals.instanceMatrix.needsUpdate=true;
    light.position.x=x*3+2;
    covers.forEach(({root,print},i)=>{
      const q=euclideanModulo(i-cursor+items.length/2,items.length)-items.length/2;
      const level=clamp(1-Math.abs(q),0,1);
      const rise=1-T.MathUtils.smoothstep(Math.abs(q),1.02,1.64);
      const angle=q*1.23;
      const z=1.14+.4*level;
      root.visible=rise>.001;
      root.position.set(Math.sin(angle)*2.53*size-x*(.1+.21*level),-.29+level*.35+.073*Math.sin(time*.94+i)-y*.18,z);
      root.rotation.set(-.05-.1*y,-q*.32+.18*x,-q*.29+.046+sway);
      root.scale.setScalar((.56+.463*level+(hover===i ? .037:0))*rise*(1-.36*(1-size)));
      print.material.color.setScalar(.81+.19*level);
    });
  };
}

export function environment({scene}) {
  const petals=new T.InstancedMesh(petal(),silk(true),30);
  petals.frustumCulled=false;
  scene.add(petals);
  const pollen=particles(scene,244);
  const filaments=[];
  for(let i=0;i<10;i++){
    const curve=new T.CubicBezierCurve3(new T.Vector3(-5,-2+i*.071,-.4),
      new T.Vector3(-1,-6+.18*i,2),new T.Vector3(1,5-.18*i,-4),new T.Vector3(5,1+i*.127,1));
    const points=curve.getPoints(95);
    for(let j=1;j<points.length;j++)filaments.push(...points[j-1].toArray(),...points[j].toArray());
  }
  const ribbon=new T.BufferGeometry();
  ribbon.setAttribute('position',new T.Float32BufferAttribute(filaments,3));
  const lace=new T.LineSegments(ribbon,new T.LineBasicMaterial({color:0xf8b585,transparent:true,opacity:.145,depthWrite:false}));
  scene.add(lace);
  const pivot=new T.Object3D();
  return ({aspect,x,y,time=0,scroll=0,reduced})=>{
    if(reduced){x=y=time=scroll=0;}
    lace.scale.x=aspect;lace.rotation.z=.06*Math.sin(time*.21+scroll*.63);lace.position.y=.13*y;
    pollen.rotation.z=.014*time+scroll*.11;
    pollen.scale.set(aspect,1.25,1);
    pollen.position.set(.17*x,.26*y,0);
    for(let i=0;i<petals.count;i++){
      const t=1.62*i+time*.41;
      const z=Math.sin(i*2.48)*2.8;
      const d=1-z/9;
      const h=4-euclideanModulo(i*3.47+time*.091-scroll*(1+z*.18),8);
      const side=i%2===0?-1:1;
      const size=(i%7===0?1.44:.24+.20*Math.cos(i*1.44));
      pivot.position.set(d*(side*aspect*(2.11+.94*Math.sin(i*1.21))+.31*Math.cos(t)+x*z*.088),
        h*d+y*.085*z,z);
      pivot.rotation.set(t*.67,Math.sin(t),t*.52);
      pivot.scale.set(size*.66,size,size);
      pivot.updateMatrix();petals.setMatrixAt(i,pivot.matrix);
    }
    petals.instanceMatrix.needsUpdate=true;
  };
}
