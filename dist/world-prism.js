// Cut glass, split light. Analytic softbox reflections and spectral edges
// approximate a studio light rig without additional scene captures.
import * as T from './vendor/three.module.js';

const tau=2*Math.PI;
const {euclideanModulo,smoothstep}=T.MathUtils;
const spectrum=`
  vec3 spectrum(float v){
    return .57+.43*cos(6.2831853*(v+vec3(.02,.68,.39)));
  }
`;

function opticalGlass(ambient=false) {
  return new T.ShaderMaterial({
    uniforms:{power:{value:ambient ? .27:1}},
    transparent:ambient,depthWrite:!ambient,
    vertexShader:`
      varying vec3 direction, norm, local;
      void main(){
        vec4 p=vec4(position,1.);
        vec3 n=normal;
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
          mat3 m=mat3(instanceMatrix);
          n=m*(n/vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2])));
        #endif
        local=p.xyz;
        vec4 e=modelViewMatrix*p;
        norm=normalMatrix*n;
        direction=e.xyz;
        gl_Position=projectionMatrix*e;
      }
    `,
    fragmentShader:`
      varying vec3 direction, norm, local;
      uniform float power;
      ${spectrum}
      void main(){
        vec3 n=normalize(norm),d=normalize(direction);
        vec3 r=reflect(d,n);
        float fresnel=pow(1.-abs(dot(d,n)),3.);
        float angle=dot(r,vec3(.55,.82,.21))+.079*local.y;
        float field=dot(r,vec3(.32,-.1,.72))+local.x*.093;
        vec3 fringe=spectrum(field*2.7+angle*.76+fresnel*.6);
        vec3 c=vec3(.044,.061,.105)+vec3(.11,.13,.17)*(.7+.6*r.x+.85*r.y);
        c+=vec3(.63,.72,.8)*(.7*pow(max(0.,r.y),18.)+.42*pow(max(0.,-r.z),30.));
        c+=fringe*(.63*exp(-abs(angle-.25)*12.)+fresnel*.88+.25*smoothstep(.2,.85,field));
        c+=.53*exp(-abs(angle-.31)*86.)+.45*exp(-abs(field+.4)*47.)+.32*exp(-abs(angle+.54)*32.);
        c+=vec3(.48,.68,.84)*pow(max(0.,cos(field*21.)),18.)*.42;
        gl_FragColor=vec4(c,power);
      }
    `,
  });
}

function triangle(radius,depth,frame=false) {
  const points=r=>[new T.Vector2(-r*.94,-r*.51),new T.Vector2(r*.94,-r*.51),new T.Vector2(0,r)].map(v=>v.clone());
  const shape=new T.Shape(points(radius));
  if(frame)shape.holes.push(new T.Path(points(radius*.83).reverse()));
  return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:.037,
    bevelThickness:.039,bevelSegments:2}).translate(0,0,-depth*.5);
}

// A small spectral fan has distinct faces so it can be viewed edge-on.
function beam(colorSplit,environment=false) {
  const shape=new T.PlaneGeometry(1,1,1,1);
  const position=shape.attributes.position;
  for(let i=0;i<4;i++){
    const u=shape.attributes.uv.getX(i),v=shape.attributes.uv.getY(i)-.5;
    position.setXYZ(i,u,v*(colorSplit?u+.023:.086),0);
  }
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{split:{value:colorSplit},amount:{value:environment ? .19:.86}},
    vertexShader:`
      varying vec2 uv0;
      void main(){
        uv0=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 uv0;
      uniform bool split;
      uniform float amount;
      ${spectrum}
      void main(){
        float v=uv0.y, u=uv0.x;
        float film=min(v,1.-v);
        vec3 c=split?pow(spectrum(v*.81),vec3(2.1)):vec3(.96,.97,1.);
        c+=.27*exp(-film*80.);
        c+=vec3(.63)*exp(-7.*u);
        float alpha=split?(.41+.47*pow(abs(sin(42.*v)),7.)+.17*cos(v*91.)):
                           (.07+.87*exp(-abs(v-.5)*19.));
        gl_FragColor=vec4(c,alpha*smoothstep(.0,.08,film)*(1.-smoothstep(.51,1.,u))*amount);
      }
    `
  });
  return new T.Mesh(shape,mat);
}

function splinters(root,count,ambient) {
  const mesh=new T.InstancedMesh(triangle(.45,.49),opticalGlass(ambient),count);
  mesh.frustumCulled=false;
  root.add(mesh);
  const pivot=new T.Object3D();
  return (aspect,x,y,scroll,time)=>{
    for(let j=0;j<count;j++){
      const az=j*2.4,side=j%2?1:-1;
      const f=j*.84+time*.18;
      const orbit=ambient?1.98+.99*Math.sin(az):1.78+.28*Math.sin(az);
      const height=ambient?4-euclideanModulo(j*7.713-scroll*1.04,8):
        (j%4<2?-1:1)*(1.44+.64*Math.cos(j*1.9));
      const z=ambient?1.56*Math.cos(j*.87):-1.75+.68*Math.cos(j*.87);
      const scale=ambient ? .77+.79*Math.sin(j*2.37)**2:.46+.64*Math.sin(j*1.41)**2;
      pivot.position.set((side*orbit*aspect+.135*Math.sin(f)+z*x*.118)*(1-z/9),
        (height+.137*Math.sin(f)+z*y*.073)*(1-z/9),z);
      pivot.rotation.set(.38*Math.cos(f)+y*.43,f+.3*x,az+time*.09+scroll*.13);
      pivot.scale.set(scale,scale*(j%3===1?1.33:.76),scale*.38);
      pivot.updateMatrix();
      mesh.setMatrixAt(j,pivot.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  };
}

function flare(scene){
  const mesh=new T.Mesh(new T.PlaneGeometry(1.65,1.65),new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 uv0;
      void main(){
        uv0=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 uv0;
      void main(){
        vec2 p=abs(uv0-.5);
        float rays=exp(-p.x*113.-p.y*15.)+exp(-p.y*170.-p.x*8.);
        float glow=exp(-length(p)*12.)+exp(-length(p)*44.);
        gl_FragColor=vec4(.75,.9,1.,glow+rays);
      }`
  }));
  mesh.renderOrder=4;
  scene.add(mesh);
  return mesh;
}

function mount(parent,item,glass) {
  const root=new T.Group();
  root.userData.pick=item.index;
  const shape=new T.Shape();
  shape.moveTo(-1.035,-1.535);shape.lineTo(1.035,-1.535);shape.lineTo(1.035,1.535);shape.lineTo(-1.035,1.535);
  shape.closePath();
  root.add(new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.136,bevelThickness:.050,bevelSize:.064,bevelSegments:3}),glass));
  const bezel=new T.Mesh(new T.PlaneGeometry(2.055,3.055),new T.MeshBasicMaterial({color:0xcbd7f1}));
  bezel.position.z=.19;
  const print=new T.Mesh(new T.PlaneGeometry(2,3),new T.MeshBasicMaterial({map:item.map}));
  print.position.z=.193;
  root.add(bezel,print);
  parent.add(root);
  return {root,print};
}

export function createScene({scene,items}) {
  const glass=opticalGlass();
  const canopy=new T.Group();scene.add(canopy);
  const frame=triangle(2.86,.39,true);
  const gates=[];
  for(let i=0;i<3;i++){
    const gate=new T.Mesh(frame,glass);
    const seam=new T.LineSegments(new T.EdgesGeometry(frame,40),
      new T.LineBasicMaterial({color:i===1?0xb5ebff:0xe3e8ff,transparent:true,opacity:.52}));
    gate.add(seam);
    canopy.add(gate);
    gates.push(gate);
  }
  const incoming=beam(false), outgoing=beam(true);
  scene.add(incoming,outgoing);
  const star=flare(scene),spark=flare(scene);
  const shards=splinters(scene,9,false);
  const covers=items.map(item=>mount(scene,item,glass));
  return ({aspect,x,y,time=0,cursor,active,hover,reduced})=>{
    if(reduced){time=x=y=0;cursor=active;}
    const size=Math.min(aspect/1.53,1);
    const angle=cursor*tau/items.length;
    const shimmer=Math.sin(time*.64)*.037;
    canopy.scale.set(size*1.29,1.05,.86);
    canopy.position.set(.12*x,.16*y-.12,-1.27);
    canopy.rotation.set(-y*.11,x*.24,shimmer);
    gates.forEach((gate,i)=>{
      gate.rotation.set(.16*Math.sin(i*2+angle)+.11*y,.2*Math.sin(time*.43+i*1.721)+.23*x,
        [.07,.43,.89][i]+Math.sin(angle)*.31);
      gate.position.z=-i*.61;
    });
    incoming.position.set(-1.13*size,.6,-.81);
    incoming.rotation.z=Math.PI+.2+y*.19+shimmer;
    incoming.scale.set(2.44*aspect,3.25,1);
    outgoing.position.set(1.04*size,.36,-.73);
    outgoing.rotation.z=-.16+y*.19+shimmer;
    outgoing.scale.set(2.56*aspect,3.53,1);
    shards(aspect,x,y,0,time);
    star.position.set(1.56*size,.31+y*.08,-.33);
    spark.position.set(-1.96*size,1.38+.1*x,-.49);
    spark.scale.setScalar(.74+.22*Math.sin(time*.72+angle));
    covers.forEach(({root,print},i)=>{
      const q=euclideanModulo(i-cursor+items.length/2,items.length)-items.length/2;
      const front=1-smoothstep(Math.abs(q),0,1),lift=1-smoothstep(Math.abs(q),1,1.7);
      root.visible=lift>.001;
      root.scale.setScalar((.55+.67*front)*(i===hover?1.03:1)*lift*(.71+.29*size));
      root.position.set(2.68*size*Math.sin(q*1.33)-x*(.19+front*.18),
        -q*.92+.092*Math.sin(i+time*.8)-.14*y,.37+front*.55);
      root.rotation.set(-.11*y,.16-q*.44+.19*x,-.068-.11*q+.026*y);
      print.material.color.setScalar(.79+.21*front);
    });
  };
}

export function environment({scene}) {
  const shards=splinters(scene,26,true);
  const apertures=Array.from({length:3},(_,i)=>{
    const s=beam(i!==2,true);scene.add(s);return s;
  });
  return ({aspect,x,y,scroll=0,time=0,reduced})=>{
    if(reduced)time=x=y=scroll=0;
    shards(aspect,x,y,scroll,time);
    apertures.forEach((mesh,i)=>{
      const side=i===0?-1:1;
      mesh.position.set(side*3.15*aspect+.2*x,(i===0?1:-1)+.25*y+Math.sin(i*4+scroll*.57),-1.67);
      mesh.rotation.z=(side===-1?-.32:Math.PI-.24)+.19*Math.sin(i*1.25+time*.13+scroll*.21);
      mesh.scale.set(7.14*aspect,i===1?2.2:1.45,1);
    });
  };
}
